// OR28: one run of the SHIPPED photo path in Node: runCheck (src/pipeline.ts) -> privateReadDevice (src/privateRead.ts, mode blur_image_text_cloud)
// with the real bundle redactor + OCR (public/ocr/ocr-engine.js), the real boundary (src/privateBoundary.ts), the real request builders (src/ai.ts),
// the real fileToDataUrl (src/image.ts) and the real parseMenuJson inside runCheck. Only the HTTP transport (Firebase AI Logic REST endpoint) and the
// Node canvas shims live here. Same wiring as privateDevice() in src/main.ts (copied line by line, see PROTOCOL.md "shipped vs harness").
// env: E2E_DIR   absolute path of a set folder holding menus/ and keys.json            (default: this set, real-photos-fresh4)
//      E2E_OUT   absolute output folder                                                  (default: <E2E_DIR>/e2e)
//      E2E_IDS   optional comma list of photo ids, e.g. P01                              (default: all ids of keys.json)
//      E2E_PROMPT  v1 | v2                                                               (default v2: second request, photo only, as OR26)
// Resumable: a photo already saved in the output file is not called again. Secrets are read from app/.env.local and never printed.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { it } from 'vitest';
import { readRates, matchDishes, simTol, type Keys } from '../../../app/scripts/real-score';
import { privateReadDevice, escalationReason, type PrivateReadStats, type OcrEngine, type Redactor } from '../../../app/src/privateRead';
import { runCheck, type CheckState } from '../../../app/src/pipeline';
import { blurImageTextParts, blurImageOnlyParts } from '../../../app/src/ai';
import { fileToDataUrl } from '../../../app/src/image';
import { Schema } from '@firebase/ai';
const D = path.resolve(__dirname, '../../..'); const APP = D + '/app', KIT = D + '/kit';
const OCR_MAX_SIDE = 2560; // same constant as src/main.ts
const req = createRequire(fs.existsSync(KIT + '/ocr-cache/package.json') ? KIT + '/ocr-cache/package.json' : APP + '/package.json') /* needs @napi-rs/canvas: npm i --no-save @napi-rs/canvas in app/ */; const cv = req('@napi-rs/canvas');
class NodeImage extends cv.Image { set src(v: any) { super.src = typeof v === 'string' && v.startsWith('data:') ? Buffer.from(v.slice(v.indexOf(',') + 1), 'base64') : v; } get src() { return super.src; } decode() { return Promise.resolve(); } get naturalWidth() { return this.width; } get naturalHeight() { return this.height; } }
const g: any = globalThis;
g.Image = NodeImage; g.ImageData = cv.ImageData; g.__dirname = '/'; g.__filename = '/x.js'; g.require = req;
g.document = { createElement: (t: string) => { if (t !== 'canvas') throw new Error(t); const c = cv.createCanvas(1, 1); const td = c.toDataURL.bind(c); c.toDataURL = (type: string, q: number) => td(type, Math.round((q ?? 0.92) * 100)); return c; } };
g.createImageBitmap = async (blob: any) => { const img = await cv.loadImage(Buffer.from(await blob.arrayBuffer())); (img as any).close = () => {}; return img; };
const ocrDir = APP + '/public/ocr/';
const realFetch = g.fetch;
g.fetch = async (u: any, o: any) => { const s = String(u); if (s.startsWith(ocrDir) || s.startsWith('file://')) { const p = s.startsWith('file://') ? new URL(s).pathname : s; return new Response(fs.readFileSync(p), { status: 200, headers: { 'content-type': p.endsWith('.txt') ? 'text/plain' : 'application/octet-stream' } }); } return realFetch(u, o); };
const env: Record<string, string> = {};
for (const f of ['.env.local', '.env.development.local']) { const p = path.join(APP, f); if (!fs.existsSync(p)) continue; for (const l of fs.readFileSync(p, 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); } }
const P = env.VITE_FIREBASE_PROJECT_ID, K = env.VITE_FIREBASE_API_KEY, A = env.VITE_FIREBASE_APP_ID, DT = env.VITE_APPCHECK_DEBUG_TOKEN;
const MODEL = 'gemini-3.5-flash-lite'; // the app default (blurReadModel with no Remote Config override)
let token = '', tokenAt = 0;
async function appCheck() { if (token && Date.now() - tokenAt < 20 * 60000) return token; const r = await realFetch(`https://firebaseappcheck.googleapis.com/v1/projects/${P}/apps/${A}:exchangeDebugToken?key=${K}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ debugToken: DT }) }); const j: any = await r.json(); if (!j.token) throw new Error('App Check exchange failed ' + r.status); token = j.token; tokenAt = Date.now(); return token; }
// the same response schema the app builds (OCR_TEXT_SCHEMA in src/ai.ts) through the SDK's own Schema class
const SCHEMA = Schema.object({ properties: { language: Schema.string(), dishes: Schema.array({ items: Schema.object({ properties: { name: Schema.string(), nameEnglish: Schema.string() } }) }) } }).toJSON();
// transport: one generateContent request. The calls of the current photo are logged here (usage, ms, text sent), never the photo.
const log: { usage: any; ms: number; kind: 'text+image' | 'image'; sentText?: string }[] = [];
async function call(parts: any[]) {
  const rest = parts.map((p) => typeof p === 'string' ? { text: p } : { inlineData: p.inlineData });
  for (let i = 1; i <= 6; i++) {
    const t0 = Date.now();
    const r = await realFetch(`https://firebasevertexai.googleapis.com/v1beta/projects/${P}/models/${MODEL}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': K, 'X-Firebase-AppCheck': await appCheck(), 'x-goog-api-client': 'gl-js/ fire/13.3.0' }, body: JSON.stringify({ contents: [{ role: 'user', parts: rest }], generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA } }) });
    const j: any = await r.json(); const ms = Date.now() - t0;
    if (r.ok) { const text = (j.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join(''); if (!text) throw new Error('The cloud model sent no text'); return { text, usage: j.usageMetadata ?? {}, ms }; }
    const msg = (j.error?.message ?? '').replace(/\s+/g, ' ').slice(0, 300);
    if (/per day|quota/i.test(msg) && r.status === 429 && /day/i.test(msg)) throw new Error('DAILY LIMIT ' + msg);
    if (![429, 500, 503].includes(r.status)) throw new Error(`cloud ${r.status} ${msg}`);
    console.log('retry', r.status, i, msg.slice(0, 120)); await new Promise((x) => setTimeout(x, 15000 * i));
  }
  throw new Error('gave up');
}
const set = process.env.E2E_DIR || KIT + '/real-photos-fresh4';
const outDir = process.env.E2E_OUT || path.join(set, 'e2e');
const PROMPT = (process.env.E2E_PROMPT || 'v2') as 'v1' | 'v2';
it('e2e', async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'e2e-run.json');
  const keys = JSON.parse(fs.readFileSync(path.join(set, 'keys.json'), 'utf8')) as Keys;
  const ids = (process.env.E2E_IDS ? process.env.E2E_IDS.split(',') : Object.keys(keys.menus));
  const mod = await import(/* @vite-ignore */ pathToFileURL(ocrDir + 'ocr-engine.js').href);
  const red = await mod.createRedactor(ocrDir); const eng = await mod.createOcrEngine(ocrDir);
  const res: Record<string, any> = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
  for (const id of ids) {
    if (res[id]?.final) continue;
    const rec: any = {}; log.length = 0;
    try {
      const photoFile = new Blob([fs.readFileSync(path.join(set, 'menus', id + '.jpg'))]); // the chosen file, as photoFile in src/main.ts
      const imageDataUrl = await fileToDataUrl(photoFile); // setImage(): the 1280 px copy the app keeps
      let stats: PrivateReadStats | undefined;
      // privateDevice(mode) of src/main.ts, copied line by line; only the three engines are the Node bundle / transport
      const ocr: OcrEngine = {
        recognise: async (img) => eng.recognise(await fileToDataUrl(photoFile, OCR_MAX_SIDE).catch(() => img)),
        recogniseLines: async (img) => eng.recogniseLines(await fileToDataUrl(photoFile, OCR_MAX_SIDE).catch(() => img)),
      };
      const redactor: Redactor = { redact: async (img) => red.redact(img) };
      const imageStructurer = { async structure(text: string, blurred: string) { const r = await call(blurImageTextParts(text, blurred)); log.push({ usage: r.usage, ms: r.ms, kind: 'text+image', sentText: text }); return r.text; } };
      const second = PROMPT === 'v2' ? { async structure(blurred: string) { const r = await call(blurImageOnlyParts(blurred)); log.push({ usage: r.usage, ms: r.ms, kind: 'image' }); return r.text; } } : undefined;
      const device = privateReadDevice('blur_image_text_cloud', ocr, undefined, (s) => { stats = s; }, undefined,
        { redactor, imageStructurer, photoFor: async (img) => await fileToDataUrl(photoFile, OCR_MAX_SIDE).catch(() => img), second, escalate: undefined },
        { offline: () => false });
      const t0 = Date.now();
      // runCheck options as in runMain() of src/main.ts for a photo read in private mode; cloud recipe step off (it would add requests; not part of the dish reading)
      const final: CheckState = await runCheck({ imageDataUrl, list: { allergens: [], custom: [] }, device, cloud: undefined, deviceTimeoutMs: 300_000, deviceRetries: 0, readingLabel: 'Blurring people on this device, then reading the menu in the cloud...' });
      rec.totalMs = Date.now() - t0;
      const sentText = log.find((l) => l.kind === 'text+image')?.sentText ?? '';
      rec.final = { stage: final.stage, error: final.error, warnings: final.warnings, readFlags: final.readFlags, dishes: final.dishes.map((d) => d.dish.name) };
      rec.stats = stats; rec.calls = log.map((l) => ({ kind: l.kind, ms: l.ms, usage: l.usage }));
      rec.cloudMs = Math.max(0, ...log.map((l) => l.ms));
      rec.sentChars = sentText.length;
      console.log(id, final.stage, 'dishes', final.dishes.length, 'persons', stats?.personsBlurred, 'faces', stats?.facesBlurred, 'dropped', stats?.ocrLinesDropped, 'calls', log.length, 'ms', rec.totalMs);
    } catch (e: any) { rec.error = String(e.message).slice(0, 300); console.log(id, 'ERROR', rec.error); if (/DAILY/.test(rec.error)) { res[id] = rec; fs.writeFileSync(outFile, JSON.stringify(res, null, 1)); break; } }
    res[id] = rec; fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
  }
  // scoring: tolerant AND strict, per photo (scripts/real-score.ts readRates)
  const toCase = (names: string[]) => ({ status: 'ok', profiles: { P: names.map((dish) => ({ dish, label: '', decider: '', reason: '' })) } });
  const cases: Record<string, any> = {}; const usedIds = ids.filter((i) => keys.menus[i]);
  const cost = (u: any) => ((u.promptTokenCount ?? 0) * 0.30 + ((u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0)) * 2.50) / 1e6; // prices Unverified (same as OR26)
  for (const id of usedIds) cases[id] = toCase(res[id]?.final?.dishes ?? []);
  const sub: Keys = { menus: Object.fromEntries(usedIds.map((i) => [i, keys.menus[i]])) } as Keys;
  const rates = readRates(sub, { cases } as any);
  const perPhoto: any[] = [];
  for (const rt of rates) {
    const rec = res[rt.id] ?? {};
    perPhoto.push({ id: rt.id, language: keys.menus[rt.id].language, total: rt.total, tolerant: rt.tolerant, strict: rt.strict, uncertainTotal: (rt as any).uncertainTotal, dishesFinal: rec.final?.dishes?.length, stage: rec.final?.stage, persons: rec.stats?.personsBlurred, faces: rec.stats?.facesBlurred, ocrLines: rec.stats?.ocrLines, linesDropped: rec.stats?.ocrLinesDropped, charsSent: rec.sentChars, cloudMs: rec.cloudMs, totalMs: rec.totalMs, usd: rec.calls ? rec.calls.reduce((a: number, c: any) => a + cost(c.usage), 0) : null, fellBack: rec.stats ? { local: rec.stats.fellBackToLocal, nano: rec.stats.fellBackToNano, blurFailed: rec.stats.blurFailed } : null, error: rec.error ?? rec.final?.error });
  }
  const tot = rates.reduce((a, r) => ({ total: a.total + r.total, strict: a.strict + r.strict, tolerant: a.tolerant + r.tolerant }), { total: 0, strict: 0, tolerant: 0 });
  const done = perPhoto.filter((p) => p.usd !== null);
  const summary = { set, prompt: PROMPT, tot, linesDropped: perPhoto.reduce((a, p) => a + (p.linesDropped ?? 0), 0), usdPerMenu: done.length ? done.reduce((a, p) => a + p.usd, 0) / done.length : null, cloudSecPerMenu: done.length ? done.reduce((a, p) => a + p.cloudMs, 0) / done.length / 1000 : null, errors: perPhoto.filter((p) => p.error).map((p) => p.id), perPhoto };
  fs.writeFileSync(path.join(outDir, 'e2e-score.json'), JSON.stringify(summary, null, 1));
  console.log('E2E', path.basename(set), `tol ${tot.tolerant}/${tot.total} strict ${tot.strict}/${tot.total}`, 'dropped', summary.linesDropped, 'usd/menu', summary.usdPerMenu?.toFixed(4), 'errors', summary.errors.join(','));
});
