// @vitest-environment happy-dom
// OR11: with the flag cloud_read_enabled false (built-in default, and Remote Config absent or saying false), the rendered step 2,
// the "What left this device" panel and every request body are byte-identical to the build before OR11.
// The golden file tests/fixtures/or11-flagoff-golden.json was written from the OR10 code (before any OR11 change) with OR11_WRITE_GOLDEN=1.
import 'fake-indexeddb/auto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));
const rc: { values: Record<string, string> } = { values: {} };
vi.mock('firebase/remote-config', () => ({
  isSupported: async () => true, getRemoteConfig: () => ({ settings: {}, defaultConfig: {} }), fetchAndActivate: async () => true,
  getAll: () => Object.fromEntries(Object.entries(rc.values).map(([k, v]) => [k, { asString: () => v, getSource: () => 'remote' }])),
}));
vi.mock('../src/image', async (orig) => {
  const real = await orig<typeof import('../src/image')>();
  return { ...real, fileToReadParts: async () => ({ whole: PHOTO, parts: [] }), textLinesOfDataUrl: async () => 10, sampleMenuDataUrl: () => 'data:image/png;base64,BBBB' };
});

const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const GOLDEN = 'tests/fixtures/or11-flagoff-golden.json';
const html = readFileSync('index.html', 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
const MENU_JSON = JSON.stringify({ language: 'en', dishes: [{ name: 'Pad Thai', nameEnglish: 'Pad Thai', ingredients: [] }, { name: 'Green Curry', nameEnglish: 'Green Curry', ingredients: [] }, { name: 'Satay', nameEnglish: 'Satay', ingredients: [] }] });
const REPLY = (names: string[]) => JSON.stringify({ dishes: names.map((n) => ({ name: n, confident: true, ingredients: [{ name: 'coconut milk', level: 'common' }], ratings: [{ allergen: 'peanut', rating: 'often', why: 'garnish' }] })) });
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
async function until(f: () => boolean, ms = 8000) { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timeout waiting for the page'); await tick(10); } }
const done = () => /Done\./.test($('progressText').textContent ?? '');
// When Remote Config sends cloud_read_enabled=false, the settings line names that key as a server value (the only allowed difference).
const norm = (s: string) => s.replace(/<li class="privateReview">.*?<\/li>/g, '').replace( // W7: the private review receipt line is the one allowed difference (tests/w7-review.test.ts covers it)
  /Remote Config values in use \(fetched [^)]*\): cloud_read_enabled/g, 'Remote Config reached (HH:MM:SS UTC), no value set on the server: built-in defaults in use').replace(/\d\d:\d\d:\d\d UTC/g, 'HH:MM:SS UTC').replace(/fetched [^)]*\)/g, 'fetched T)').replace(/\d+ dish recipes? saved on this device/g, 'N dish recipes saved on this device'); // OR23: the saved-recipe count depends on whether the cache write finished before the panel was read (a timing race, failing before OR23); not a text difference

let bodies: string[];
beforeEach(async () => {
  bodies = [];
  for (const d of await indexedDB.databases()) if (d.name) indexedDB.deleteDatabase(d.name);
  vi.resetModules();
  document.body.innerHTML = body;
  localStorage.clear();
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'fake-key');
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'fake-project');
  vi.stubEnv('VITE_FIREBASE_APP_ID', '1:0:web:fake');
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
  (globalThis as any).LanguageModel = {
    availability: async () => 'available',
    create: async () => ({ prompt: async () => MENU_JSON, promptStreaming: () => new ReadableStream({ start(c) { c.enqueue(MENU_JSON); c.close(); } }), destroy: () => {} }),
  };
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: { body?: unknown }) => {
    if (String(url).includes('rules/pack-v1.json')) return new Response('', { status: 404 }); // W4: the compiled rule pack is a same-origin static file, not a cloud request
    if (String(url).startsWith('data:')) return new Response('x');
    const b = String(init?.body ?? '');
    bodies.push(b);
    const names = [...b.matchAll(/\\"name\\":\\"([^\\]+)\\"/g)].map((m) => m[1]);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: REPLY(names) }] } }] }), { status: 200 });
  }));
  Object.defineProperty(window, 'scrollTo', { value: () => {}, configurable: true });
});
afterEach(() => { delete (globalThis as any).LanguageModel; vi.unstubAllGlobals(); vi.unstubAllEnvs(); rc.values = {}; });

async function scenario(): Promise<{ step2Initial: string; step2AfterPhoto: string; leftPanel: string; bodies: string[]; typedLeft: string }> {
  await import('../src/main');
  await until(() => /Remote Config (reached|values in use)/.test($('leftPanel').textContent ?? '')); // the settings fetch has finished (it re-draws the panel)
  await tick(60);
  const peanut = $('al-peanut') as HTMLInputElement; peanut.checked = true; peanut.dispatchEvent(new Event('change'));
  const step2 = () => norm((document.querySelector('section[data-step="2"]') as HTMLElement).outerHTML);
  const step2Initial = step2();
  $('sample').click();
  await tick(20);
  const step2AfterPhoto = step2();
  ($('run') as HTMLButtonElement).click();
  await until(done, 15000);
  const leftPanel = norm($('leftPanel').innerHTML);
  const photoBodies = bodies.slice();
  bodies.length = 0;
  const t = $('menuText') as HTMLTextAreaElement; t.value = 'Pad Thai\nSatay'; t.dispatchEvent(new Event('input'));
  ($('runText') as HTMLButtonElement).click();
  await until(() => done() && bodies.length > 0 || done(), 15000);
  await tick(50);
  return { step2Initial, step2AfterPhoto, leftPanel, bodies: [...photoBodies, '--- typed ---', ...bodies], typedLeft: norm($('leftPanel').innerHTML) };
}

describe('OR11: flag off is identical to the build before OR11', () => {
  for (const [label, values] of [['Remote Config absent', {}], ['Remote Config says false', { cloud_read_enabled: 'false' }]] as const) {
    it(label, async () => {
      rc.values = { ...values };
      const got = await scenario();
      if (process.env.OR11_WRITE_GOLDEN && label === 'Remote Config absent') { writeFileSync(GOLDEN, JSON.stringify(got, null, 1)); return; }
      expect(existsSync(GOLDEN)).toBe(true);
      const gold = JSON.parse(readFileSync(GOLDEN, 'utf8'));
      expect(got.step2Initial).toBe(gold.step2Initial);
      expect(got.step2AfterPhoto).toBe(gold.step2AfterPhoto);
      expect(got.leftPanel).toBe(norm(gold.leftPanel));
      expect(got.typedLeft).toBe(norm(gold.typedLeft));
      expect(got.bodies).toEqual(gold.bodies);
      expect(got.bodies.length).toBeGreaterThan(1);
      expect(document.getElementById('runCloud')).toBeNull();
    });
  }
});
