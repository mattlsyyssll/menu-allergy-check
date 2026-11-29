// OR26: one fresh run of the SHIPPED private path (bundle blur + OCR line boxes + OR23 boundary + two lite reads + processPrivateReplies + parseMenuJson cap 150) on one set.
// env: E2E_SET=fresh3|fresh2. Imports shipped code; only the HTTP transport (Firebase AI Logic REST endpoint, as fresh2/tools/lite2.mjs) and the node canvas shims live here.
// Resumable: a photo already saved in the output file is not called again. Secrets are read from app/.env.local and never printed.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { it } from 'vitest';
import { readRates, matchDishes, simTol, type Keys, type RunCase } from '../../../app/scripts/real-score';
import { processPrivateReplies } from '../../../app/src/privateRead';
import { parseMenuJson, PRIVATE_MAX_DISHES } from '../../../app/src/core/core';
import { blurProblem, textProblem, dropLinesInBlurBoxes } from '../../../app/src/privateBoundary';
import { blurImageTextParts, blurImageOnlyParts } from '../../../app/src/ai';
import { fileToDataUrl } from '../../../app/src/image';
import { Schema } from '@firebase/ai';
const D = path.resolve(__dirname, '../../..'); const APP = D + '/app', KIT = D + '/kit';
const req = createRequire(fs.existsSync(KIT + '/ocr-cache/package.json') ? KIT + '/ocr-cache/package.json' : APP + '/package.json') /* needs @napi-rs/canvas: npm i --no-save @napi-rs/canvas in app/ */; const cv = req('@napi-rs/canvas');
class NodeImage extends cv.Image { set src(v: any) { super.src = typeof v === 'string' && v.startsWith('data:') ? Buffer.from(v.slice(v.indexOf(',') + 1), 'base64') : v; } get src() { return super.src; } decode() { return Promise.resolve(); } get naturalWidth() { return this.width; } get naturalHeight() { return this.height; } }
const g: any = globalThis;
g.Image = NodeImage; g.ImageData = cv.ImageData; g.__dirname = '/'; g.__filename = '/x.js'; g.require = req;
g.document = { createElement: (t: string) => { if (t !== 'canvas') throw new Error(t); const c = cv.createCanvas(1, 1); const td = c.toDataURL.bind(c); c.toDataURL = (type: string, q: number) => td(type, Math.round((q ?? 0.92) * 100)); return c; } };
// createImageBitmap for the shipped fileToDataUrl: a Blob that carries the file bytes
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
type Parts = [string, { type: 'inlineData'; inlineData: { data: string; mimeType: string } }] | [string];
async function call(parts: any[]) {
  const rest = parts.map((p) => typeof p === 'string' ? { text: p } : { inlineData: p.inlineData });
  for (let i = 1; i <= 6; i++) {
    const t0 = Date.now();
    const r = await realFetch(`https://firebasevertexai.googleapis.com/v1beta/projects/${P}/models/${MODEL}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': K, 'X-Firebase-AppCheck': await appCheck(), 'x-goog-api-client': 'gl-js/ fire/13.3.0' }, body: JSON.stringify({ contents: [{ role: 'user', parts: rest }], generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA } }) });
    const j: any = await r.json(); const ms = Date.now() - t0;
    if (r.ok) { const text = (j.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join(''); if (!text) throw new Error('no text'); return { text, usage: j.usageMetadata ?? {}, ms }; }
    const msg = (j.error?.message ?? '').replace(/\s+/g, ' ').slice(0, 300);
    if (/per day|quota/i.test(msg) && r.status === 429 && /day/i.test(msg)) throw new Error('DAILY LIMIT ' + msg);
    if (![429, 500, 503].includes(r.status)) throw new Error(`cloud ${r.status} ${msg}`);
    console.log('retry', r.status, i, msg.slice(0, 120)); await new Promise((x) => setTimeout(x, 15000 * i));
  }
  throw new Error('gave up');
}
const norm = (s: string) => s.toLowerCase().replace(/[\s\p{P}\p{S}\d]/gu, '');
it('e2e', async () => {
  const set = process.env.E2E_SET!; const dir = set === 'fresh3' ? 'real-photos-fresh3' : 'real-photos-fresh2';
  const outDir = path.join(KIT, dir, 'e2e'); const outFile = path.join(outDir, 'e2e-run.json');
  const keys = JSON.parse(fs.readFileSync(path.join(KIT, dir, 'keys.json'), 'utf8')) as Keys;
  const mod = await import(/* @vite-ignore */ pathToFileURL(ocrDir + 'ocr-engine.js').href);
  const red = await mod.createRedactor(ocrDir); const eng = await mod.createOcrEngine(ocrDir);
  const res: Record<string, any> = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
  for (const id of Object.keys(keys.menus)) {
    if (res[id]?.replies) continue;
    const file = path.join(KIT, dir, 'menus', id + '.jpg');
    const rec: any = {};
    try {
      const blob = new Blob([fs.readFileSync(file)]);
      const t0 = Date.now();
      const img = await fileToDataUrl(blob, 2560); // the shipped photoFor copy (2560 px, JPEG 0.85)
      const r = await red.redact(img); const placed = await eng.recogniseLines(img);
      rec.deviceMs = Date.now() - t0;
      const bp = blurProblem(r); if (bp) throw new Error('blurProblem: ' + bp);
      const tp = textProblem(placed, r); if (tp) throw new Error('textProblem: ' + tp);
      const cut = dropLinesInBlurBoxes(placed.lines, [...r.boxes, ...r.faceBoxes]);
      const sentText = cut.kept.map((l: any) => l.text).join('\n'); const allText = placed.lines.map((l: any) => l.text).join('\n');
      const droppedLines = placed.lines.filter((l: any) => !cut.kept.includes(l)).map((l: any) => l.text);
      Object.assign(rec, { persons: r.persons, faces: r.faces, lines: placed.lines.length, dropped: cut.dropped, droppedLines, charsAll: allText.length, charsSent: sentText.length, sentText, allText });
      const t1 = Date.now();
      const [one, two] = await Promise.all([call(blurImageTextParts(sentText, r.dataUrl)), call(blurImageOnlyParts(r.dataUrl))]);
      rec.cloudMs = Date.now() - t1; rec.usage = [one.usage, two.usage]; rec.replies = [one.text, two.text];
      console.log(id, 'lines', rec.lines, 'dropped', rec.dropped, 'cloudMs', rec.cloudMs);
    } catch (e: any) { rec.error = String(e.message).slice(0, 300); console.log(id, 'ERROR', rec.error); if (/DAILY/.test(rec.error)) { res[id] = rec; fs.writeFileSync(outFile, JSON.stringify(res, null, 1)); break; } }
    res[id] = rec; fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
  }
  // scoring
  const toCase = (names: string[]): RunCase => ({ status: 'ok', profiles: { P: names.map((dish) => ({ dish, label: '', decider: '', reason: '' })) } });
  const cases: Record<string, RunCase> = {}; const perPhoto: any[] = [];
  const cost = (u: any) => ((u.promptTokenCount ?? 0) * 0.30 + ((u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0)) * 2.50) / 1e6;
  for (const id of Object.keys(keys.menus)) {
    const rec = res[id] ?? {}; let names: string[] = [];
    if (rec.replies) { const pr = processPrivateReplies(rec.replies); names = parseMenuJson(pr.json, PRIVATE_MAX_DISHES).dishes.map((d: any) => d.name); }
    cases[id] = toCase(names);
  }
  const rates = readRates(keys, { cases });
  for (const rt of rates) {
    const rec = res[rt.id] ?? {}; const names = cases[rt.id].profiles.P.map((x) => x.dish);
    // key dishes that sit in a dropped line (similar text), and are not matched in the final list
    const dd = (rec.droppedLines ?? []) as string[]; const lostKey: string[] = [];
    const m = matchDishes(keys.menus[rt.id].dishes, cases[rt.id].profiles.P, 'tolerant');
    for (const p of m.pairs) { const alts = [p.key.name, ...(Array.isArray(p.key.alt) ? p.key.alt : p.key.alt ? [p.key.alt] : [])]; const inDropped = dd.some((l) => alts.some((a) => { const na = norm(a), nl = norm(l); return na.length >= 2 && (nl.includes(na) || simTol(a, l) >= 0.8); })); if (inDropped) lostKey.push((p.read ? 'matched:' : 'MISSED:') + p.key.name); }
    perPhoto.push({ id: rt.id, total: rt.total, tolerant: rt.tolerant, strict: rt.strict, lines: rec.lines, dropped: rec.dropped, charsAll: rec.charsAll, charsSent: rec.charsSent, persons: rec.persons, faces: rec.faces, dishesFinal: names.length, droppedKeyDishes: lostKey, cloudMs: rec.cloudMs, usd: rec.usage ? rec.usage.reduce((a: number, u: any) => a + cost(u), 0) : null, error: rec.error });
  }
  const tot = rates.reduce((a, r) => ({ total: a.total + r.total, strict: a.strict + r.strict, tolerant: a.tolerant + r.tolerant }), { total: 0, strict: 0, tolerant: 0 });
  const done = perPhoto.filter((p) => p.usd !== null);
  const summary = { set, tot, linesDropped: perPhoto.reduce((a, p) => a + (p.dropped ?? 0), 0), photosWithDrops: perPhoto.filter((p) => p.dropped > 0).length, missedKeyDishesInDroppedLines: perPhoto.reduce((a, p) => a + p.droppedKeyDishes.filter((x: string) => x.startsWith('MISSED')).length, 0), usdPerMenu: done.length ? done.reduce((a, p) => a + p.usd, 0) / done.length : null, cloudSecPerMenu: done.length ? done.reduce((a, p) => a + p.cloudMs, 0) / done.length / 1000 : null, errors: perPhoto.filter((p) => p.error).map((p) => p.id), perPhoto };
  fs.writeFileSync(path.join(outDir, 'e2e-score.json'), JSON.stringify(summary, null, 1));
  console.log('E2E', set, `tol ${tot.tolerant}/${tot.total} strict ${tot.strict}/${tot.total}`, 'dropped', summary.linesDropped, 'photos', summary.photosWithDrops, 'missed-in-dropped', summary.missedKeyDishesInDroppedLines, 'usd/menu', summary.usdPerMenu?.toFixed(4), 'errors', summary.errors.join(','));
});
