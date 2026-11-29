// OR11 step 4: the app's own cloud read path (request builder in src/ai.ts, the real Firebase AI SDK, runCheck) replays the saved raw replies of OR9
// (kit/real-photos-cloud/runs/lite-*/raw) and must reproduce OR9's lite read rates (held-out 119 of 147 = 81.0%, development 172 of 251 = 68.5%).
// The request it builds must also equal the one OR9 measured: same read instruction text and same reply shape (JSON schema).
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Schema } from 'firebase/ai';
import { readRates, type Keys, type RunCase } from '../scripts/real-score';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));

const KIT = path.resolve(process.cwd(), '../kit');
const have = fs.existsSync(path.join(KIT, 'real-photos-cloud/runs/lite-held/raw'));
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

let current = ''; let setName = 'held';
let bodies: { url: string; body: any }[];
beforeEach(() => {
  bodies = [];
  vi.resetModules();
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'fake-key');
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'fake-project');
  vi.stubEnv('VITE_FIREBASE_APP_ID', '1:0:web:fake');
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: { body?: unknown }) => {
    bodies.push({ url: String(url), body: JSON.parse(String(init?.body ?? '{}')) });
    const raw = JSON.parse(fs.readFileSync(path.join(KIT, `real-photos-cloud/runs/lite-${setName}/raw/${current}.read.json`), 'utf8')) as { text: string };
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: raw.text }] } }] }), { status: 200 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function replay(set: 'held' | 'dev') {
  setName = set;
  const keys = JSON.parse(fs.readFileSync(path.join(KIT, set === 'held' ? 'real-photos-heldout/keys.json' : 'real-photos/keys.json'), 'utf8')) as Keys;
  const { cloudReadEngine } = await import('../src/ai');
  const { runCheck } = await import('../src/pipeline');
  const cases: Record<string, RunCase> = {};
  for (const id of Object.keys(keys.menus)) {
    current = id;
    const st = await runCheck({ imageDataUrl: PHOTO, list: { allergens: ['peanut'], custom: [] }, device: cloudReadEngine!, reader: 'cloud', retries: 0 });
    cases[id] = { status: st.stage === 'done' ? 'ok' : 'error', profiles: { P: st.dishes.map((r) => ({ dish: r.dish.name, label: '', decider: '', reason: '' })) } };
  }
  const rates = readRates(keys, { cases });
  return { total: rates.reduce((a, r) => a + r.total, 0), tolerant: rates.reduce((a, r) => a + r.tolerant, 0), strict: rates.reduce((a, r) => a + r.strict, 0), keys };
}

describe.skipIf(!have)('OR11: the app path reproduces the OR9 lite read rates', () => {
  it('held-out photos: 119 of 147 (81.0%) tolerant, strict 109, same as OR9', async () => {
    const r = await replay('held');
    expect(r.total).toBe(147);
    expect(r.tolerant).toBe(119);
    expect(r.strict).toBe(109);
    expect(Math.round((r.tolerant / r.total) * 1000) / 10).toBe(81.0);
    fs.mkdirSync('scripts', { recursive: true });
  });
  it('development photos: 172 of 251 (68.5%) tolerant, strict 146, same as OR9', async () => {
    const r = await replay('dev');
    expect(r.total).toBe(251);
    expect(r.tolerant).toBe(172);
    expect(r.strict).toBe(146);
  });
  it('the request equals the one OR9 measured: same instruction text, same reply schema, the photo, nothing else', async () => {
    current = 'H01'; setName = 'held';
    const { cloudReadEngine, CLOUD_READ_MODE } = await import('../src/ai');
    await cloudReadEngine!.readMenu(PHOTO);
    expect(CLOUD_READ_MODE).toBe('ONLY_IN_CLOUD');
    expect(bodies).toHaveLength(1);
    expect(bodies[0].url).toMatch(/models\/gemini-3\.5-flash-lite:generateContent$/);
    const b = bodies[0].body;
    // OR9 (kit/real-photos-cloud/tools/cloudread.run.ts): prompt cut from src/ai.ts, schema built with Schema.object(...).toJSON()
    const src = fs.readFileSync('src/ai.ts', 'utf8');
    const PROMPT = new Function('return ' + src.match(/const MENU_PROMPT =\n([\s\S]*?);\n\n/)![1])() as string;
    const S: any = Schema;
    const OR9_SCHEMA = S.object({ properties: { language: S.string(), dishes: S.array({ items: S.object({ properties: { name: S.string(), nameEnglish: S.string(), ingredients: S.array({ items: S.object({ properties: { text: S.string(), english: S.string() } }) }) } }) }) } }).toJSON();
    expect(b.contents).toHaveLength(1);
    expect(b.contents[0].parts).toHaveLength(2);
    expect(b.contents[0].parts[0]).toEqual({ text: PROMPT });
    expect(Object.keys(b.contents[0].parts[1])).toEqual(['inlineData']);
    expect(b.contents[0].parts[1].inlineData).toEqual({ mimeType: 'image/jpeg', data: PHOTO.split(',')[1] });
    expect(b.generationConfig.responseMimeType).toBe('application/json');
    expect(b.generationConfig.responseSchema).toEqual(OR9_SCHEMA);
    // the SDK adds an empty safetySettings list; nothing else is in the body
    expect(Object.keys(b).sort()).toEqual(['contents', 'generationConfig', 'safetySettings']);
    expect(b.safetySettings).toEqual([]);
  });
});
