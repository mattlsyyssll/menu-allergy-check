// OR18 lite route v2 candidates. usage: node lite2.mjs <variant> <outFile> <imgDir> <ocrJson> [ids]
// variants: v1 (unchanged route, rerun for noise) | p1 (v1 + prompt rules) | img1 (image only, rules) | ocr1 (OCR text only, rules) | half1 (two halves of the 2560 px photo, each with the OCR lines, rules)
// Same endpoint, model gemini-3.5-flash-lite, same schema and settings handling as cloud2.mjs (settings read from app/.env.local, never printed).
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire('/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/ocr-cache/package.json'); const sharp = require('sharp');
const APP = '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/app';
const [VARIANT, outFile, input, ocrFile, only] = process.argv.slice(2); const MODEL = 'gemini-3.5-flash-lite';
const env = {};
for (const f of ['.env.local', '.env.development.local']) { const p = path.join(APP, f); if (!fs.existsSync(p)) continue; for (const l of fs.readFileSync(p, 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); } }
const P = env.VITE_FIREBASE_PROJECT_ID, K = env.VITE_FIREBASE_API_KEY, A = env.VITE_FIREBASE_APP_ID, DT = env.VITE_APPCHECK_DEBUG_TOKEN;
let token = '', tokenAt = 0;
async function appCheck() { if (token && Date.now() - tokenAt < 20 * 60000) return token; const r = await fetch(`https://firebaseappcheck.googleapis.com/v1/projects/${P}/apps/${A}:exchangeDebugToken?key=${K}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ debugToken: DT }) }); const j = await r.json(); if (!j.token) throw new Error('App Check exchange failed ' + r.status); token = j.token; tokenAt = Date.now(); return token; }
const SCHEMA = { type: 'OBJECT', properties: { language: { type: 'STRING' }, dishes: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, nameEnglish: { type: 'STRING' } }, required: ['name'] } } }, required: ['dishes'] };
const E1V2 = 'Read this restaurant menu photo. Below are the text lines that an on-device OCR program read from it. The lines have errors: broken or merged lines, wrong letters, noise, prices, headings, shop details. List the dishes, using the image to resolve unclear or missing lines. Reply with JSON only. "language": the menu\'s main language as a two-letter ISO 639-1 code (en, zh, ja, ko, th, vi, es, fr, it, de, pt...). "dishes": every dish on the menu, in reading order, from every section and column. List each dish once. Never invent a dish. A section heading is not a dish. "name": the dish title only, exactly as printed, in the original language and script, without description, number or price. Keep Traditional Chinese characters as printed. "nameEnglish": an English translation of the dish name (copy the name if it is already English).\n\nOCR TEXT LINES:\n';
const RULES = ' One dish name per entry. Do not append side choices, sizes or prices to a name (for example "rice / spaghetti" or "small / large" after the dish). Keep each printed name once, in its own language. If a dish is printed in two languages, give the first one printed as "name" and the other printed one as "nameEnglish".';
const E1P1 = E1V2.replace('List each dish once.', 'List each dish once.' + RULES).replace('"nameEnglish": an English translation of the dish name (copy the name if it is already English).', '"nameEnglish": the other printed name of the dish if it is printed in two languages; otherwise an English translation of the dish name (copy the name if it is already English).');
const IMG1 = 'Read this restaurant menu photo. Reply with JSON only. "language": the menu\'s main language as a two-letter ISO 639-1 code (en, zh, ja, ko, th, vi, es, fr, it, de, pt...). "dishes": every dish you can see on the menu, in reading order, from every section and column. List each dish once. Never invent a dish. A section heading is not a dish.' + RULES + ' "name": the dish title only, exactly as printed, in the original language and script, without description, number or price. Keep Traditional Chinese characters as printed. "nameEnglish": the other printed name of the dish if it is printed in two languages; otherwise an English translation of the dish name (copy the name if it is already English).';
const OCR1 = 'Below is text that an on-device OCR program recognised from a photo of a restaurant menu. It has errors: broken or merged lines, wrong letters, noise, prices, headings, shop details. Reply with JSON only. "language": the menu\'s main language as a two-letter ISO 639-1 code (en, zh, ja, ko, th, vi, es, fr, it, de, pt...). "dishes": every dish name that the text shows, in the order of the text. List each dish once.' + RULES + ' Where the OCR obviously misspelled a dish name, give the name as the menu most likely prints it; never invent a dish that the text does not show. A section heading is not a dish. "name": the dish title only, in the original language and script, without description, number or price. Keep Traditional Chinese characters as printed. "nameEnglish": the other printed name of the dish if it is printed in two languages; otherwise an English translation of the dish name (copy the name if it is already English).\n\nOCR TEXT:\n';
const HALF = (which) => E1P1.replace('Read this restaurant menu photo.', `This image is the ${which} of a restaurant menu photo (the two halves overlap a little). List only the dishes whose names are visible in this half.`).replace('OCR TEXT LINES:', 'OCR TEXT LINES (of the whole photo; use only the lines that belong to this half):');
async function call(parts) {
  for (let i = 1; i <= 6; i++) {
    const t0 = Date.now();
    const r = await fetch(`https://firebasevertexai.googleapis.com/v1beta/projects/${P}/models/${MODEL}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': K, 'X-Firebase-AppCheck': await appCheck(), 'x-goog-api-client': 'gl-js/ fire/13.3.0' }, body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA } }) });
    const j = await r.json(); const ms = Date.now() - t0;
    if (r.ok) { const text = (j.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join(''); if (!text) throw new Error('no text'); return { text, usage: j.usageMetadata ?? {}, ms }; }
    const msg = (j.error?.message ?? '').replace(/\s+/g, ' ').slice(0, 900);
    if (/per day/i.test(msg)) throw new Error('DAILY LIMIT ' + msg);
    if (![429, 500, 503].includes(r.status)) throw new Error(`cloud ${r.status} ${msg}`);
    console.log('retry', r.status, i, msg); await new Promise((x) => setTimeout(x, 15000 * i));
  }
  throw new Error('gave up');
}
const b64 = (buf) => ({ inlineData: { mimeType: 'image/jpeg', data: buf.toString('base64') } });
async function halves(file) {
  const im = sharp(file); const { width: W, height: H } = await im.metadata(); const ov = 0.08; const out = [];
  if (H >= W) { const h = Math.round(H * (0.5 + ov)); out.push(['top half', await sharp(file).extract({ left: 0, top: 0, width: W, height: h }).jpeg({ quality: 85 }).toBuffer()], ['bottom half', await sharp(file).extract({ left: 0, top: H - h, width: W, height: h }).jpeg({ quality: 85 }).toBuffer()]); }
  else { const w = Math.round(W * (0.5 + ov)); out.push(['left half', await sharp(file).extract({ left: 0, top: 0, width: w, height: H }).jpeg({ quality: 85 }).toBuffer()], ['right half', await sharp(file).extract({ left: W - w, top: 0, width: w, height: H }).jpeg({ quality: 85 }).toBuffer()]); }
  return out;
}
const res = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
const ocr = JSON.parse(fs.readFileSync(ocrFile, 'utf8'));
const ids = fs.readdirSync(input).filter((f) => f.endsWith('.jpg')).map((f) => f.replace('.jpg', '')).sort();
const E1 = E1V2;
for (const id of ids) {
  if (only && !only.split(',').includes(id)) continue; if (res[id]) continue;
  const file = path.join(input, id + '.jpg'); const img = b64(fs.readFileSync(file)); const txt = ocr[id].text ?? '';
  try {
    const calls = [];
    if (VARIANT === 'v1') calls.push([{ text: E1 + txt }, img]);
    else if (VARIANT === 'p1') calls.push([{ text: E1P1 + txt }, img]);
    else if (VARIANT === 'img1') calls.push([{ text: IMG1 }, img]);
    else if (VARIANT === 'ocr1') calls.push([{ text: OCR1 + txt }]);
    else if (VARIANT === 'half1') for (const [w, buf] of await halves(file)) calls.push([{ text: HALF(w) + txt }, b64(buf)]);
    else throw new Error('unknown variant');
    const dishes = [], english = [], usage = { promptTokenCount: 0, candidatesTokenCount: 0, thoughtsTokenCount: 0 }; let ms = 0;
    for (const parts of calls) { const r = await call(parts); const j = JSON.parse(r.text); for (const d of j.dishes ?? []) { dishes.push(d.name); english.push(d.nameEnglish); } for (const k of Object.keys(usage)) usage[k] += r.usage[k] ?? 0; ms += r.ms; }
    res[id] = { dishes, english, ms, usage, calls: calls.length };
    console.log(VARIANT, id, 'dishes', dishes.length, 'ms', ms, 'tok', usage.promptTokenCount, usage.candidatesTokenCount);
  } catch (e) { console.log(VARIANT, id, 'ERROR', e.message.slice(0, 200)); if (/DAILY/.test(e.message)) break; }
  fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
}
