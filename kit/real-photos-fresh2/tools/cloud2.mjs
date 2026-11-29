// OR13 cloud step (R2 text-only, R3 redacted image). Same Firebase AI Logic REST endpoint and App Check debug token as OR9 (kit/real-photos-cloud/tools/cloudread.run.ts); settings read from app/.env.local, never printed.
// OR14 variant: mode 'both' = person-blurred image + on-device OCR lines in ONE request. usage: node cloud2.mjs <both|image> <model> <outname> <image-dir> <out-json> <ocr-json|-> [ids]. PROMPT=e1|lite (default e1).
import fs from 'node:fs'; import path from 'node:path';
const APP = '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/../app';
const [mode, MODEL, name, input, outFile, ocrFile, only] = process.argv.slice(2);
const env = {};
for (const f of ['.env.local', '.env.development.local']) { const p = path.join(APP, f); if (!fs.existsSync(p)) continue; for (const l of fs.readFileSync(p, 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); } }
const P = env.VITE_FIREBASE_PROJECT_ID, K = env.VITE_FIREBASE_API_KEY, A = env.VITE_FIREBASE_APP_ID, DT = env.VITE_APPCHECK_DEBUG_TOKEN;
let token = '', tokenAt = 0;
async function appCheck() { if (token && Date.now() - tokenAt < 20 * 60000) return token; const r = await fetch(`https://firebaseappcheck.googleapis.com/v1/projects/${P}/apps/${A}:exchangeDebugToken?key=${K}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ debugToken: DT }) }); const j = await r.json(); if (!j.token) throw new Error('App Check exchange failed ' + r.status); token = j.token; tokenAt = Date.now(); return token; }
const SCHEMA = { type: 'OBJECT', properties: { language: { type: 'STRING' }, dishes: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, nameEnglish: { type: 'STRING' } }, required: ['name'] } } }, required: ['dishes'] };
const LITE = 'Read this restaurant menu photo. Reply with JSON only. "language": the menu\'s main language as a two-letter ISO 639-1 code (en, zh, ja, ko, th, vi, es, fr, it, de, pt...). "dishes": every dish you can see on the menu, in reading order, from every section and column. List each dish once. Never invent a dish. A section heading is not a dish. "name": the dish title only, exactly as printed, in the original language and script, without description, number or price. Keep Traditional Chinese characters as printed. "nameEnglish": an English translation of the dish name (copy the name if it is already English).';
const E1V1 = 'Read this restaurant menu photo. Below are the text lines that an on-device OCR program read from it. The lines have errors: broken or merged lines, wrong letters, noise, prices, headings, shop details. List the dishes, using the image to resolve unclear or missing lines. Reply with JSON only. "language": the menu\'s main language as a two-letter ISO 639-1 code (en, zh, ja, ko, th, vi, es, fr, it, de, pt...). "dishes": every dish on the menu, in reading order, from every section and column. List each dish once. Never invent a dish. A section heading is not a dish; drinks are not dishes. "name": the dish title only, exactly as printed, in the original language and script, without description, number or price. Keep Traditional Chinese characters as printed. "nameEnglish": an English translation of the dish name (copy the name if it is already English).\n\nOCR TEXT LINES:\n';
const E1V2 = E1V1.replace(' A section heading is not a dish; drinks are not dishes.', ' A section heading is not a dish.');
const E1 = process.env.PROMPT === 'v1' ? E1V1 : E1V2; // v1 (OR14 first runs e1/e2/e3) said "drinks are not dishes" and lost a cafe menu; v2 (e1b/e2b/e3b) does not
const BASE = process.env.PROMPT === 'lite' ? LITE : null;
const TEXT_PROMPT = 'Below is text that an on-device OCR program recognised from a photo of a restaurant menu. It has errors: broken or merged lines, wrong letters, noise, prices, headings, shop details. Reply with JSON only. "language": the menu\'s main language as a two-letter ISO 639-1 code (en, zh, ja, ko, th, vi, es, fr, it, de, pt...). "dishes": every dish name that the text shows, in the order of the text. List each dish once. Where the OCR obviously misspelled a dish name, give the name as the menu most likely prints it; never invent a dish that the text does not show. A section heading is not a dish; drinks are not dishes. "name": the dish title only, in the original language and script, without description, number or price. Keep Traditional Chinese characters as printed. "nameEnglish": an English translation of the dish name (copy the name if it is already English).\n\nOCR TEXT:\n';
async function call(parts) {
  for (let i = 1; i <= 6; i++) {
    const t0 = Date.now();
    const r = await fetch(`https://firebasevertexai.googleapis.com/v1beta/projects/${P}/models/${MODEL}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': K, 'X-Firebase-AppCheck': await appCheck(), 'x-goog-api-client': 'gl-js/ fire/13.3.0' }, body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA } }) });
    const j = await r.json(); const ms = Date.now() - t0;
    if (r.ok) { const text = (j.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join(''); if (!text) throw new Error('no text'); return { text, usage: j.usageMetadata ?? {}, ms }; }
    const msg = (j.error?.message ?? '').replace(/\s+/g, ' ').slice(0, 200);
    if (/per day/i.test(msg)) throw new Error('DAILY LIMIT ' + msg);
    if (![429, 500, 503].includes(r.status)) throw new Error(`cloud ${r.status} ${msg}`);
    console.log('retry', r.status, i); await new Promise((x) => setTimeout(x, 15000 * i));
  }
  throw new Error('gave up');
}
const res = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
const ocr = mode === 'both' ? JSON.parse(fs.readFileSync(ocrFile, 'utf8')) : null;
const ids = fs.readdirSync(input).filter((f) => f.endsWith('.jpg')).map((f) => f.replace('.jpg', '')).sort();
for (const id of ids) {
  if (only && !only.split(',').includes(id)) continue; if (res[id]) continue;
  const img = { inlineData: { mimeType: 'image/jpeg', data: fs.readFileSync(path.join(input, id + '.jpg')).toString('base64') } };
  const parts = mode === 'both' ? [{ text: E1 + (ocr[id].text ?? '') }, img] : [{ text: LITE }, img];
  try { const r = await call(parts); const j = JSON.parse(r.text); res[id] = { dishes: (j.dishes ?? []).map((d) => d.name), english: (j.dishes ?? []).map((d) => d.nameEnglish), language: j.language, ms: r.ms, usage: r.usage, imageBytes: img.inlineData.data.length * 3 / 4 | 0, textChars: mode === 'both' ? (ocr[id].text ?? '').length : 0 }; console.log(name, id, 'dishes', res[id].dishes.length, 'ms', r.ms, 'tok', r.usage.promptTokenCount, r.usage.candidatesTokenCount); }
  catch (e) { console.log(name, id, 'ERROR', e.message.slice(0, 200)); if (/DAILY/.test(e.message)) break; }
  fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
}
