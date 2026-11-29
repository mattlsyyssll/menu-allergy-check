// Referee scoring run. Uses the app's own code: runCheck from app/src/pipeline.ts (with a stand-in for the on-device photo read that
// hands over the dish names exactly as printed in the chart) and the cloud recipe lookup with the same prompt, the same reply schema
// and the same model (gemini-3.5-flash-lite) through the Firebase AI Logic endpoint of the app's Firebase project.
// Run (from the app folder, Node 22): npx vite-node ../kit/referee/tools/score.ts -- --variant english --run run1 [--menus id,id] [--timeout 45000] [--conc 3]
//   --variant english : the dish's English name is sent too (chart's own English if printed, else a cloud translation of the name: Gemini Nano is not available in a shell)
//   --variant nameonly: the name as printed, no English name (the app then marks every non-Latin dish at least Ask the kitchen)
// A saved cloud answer in runs/<run>/cloud/<menu>-<list-independent>.json is reused (replay, no network). Dish names are the only data sent.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Schema } from 'firebase/ai';
import { runCheck, type CloudEngine, type DeviceEngine } from '../../../app/src/pipeline';
import { allergenIdsFromName, CLOUD_ALLERGEN_IDS, buildCloudPayload, type AllergyList, type CloudPayload } from '../../../app/src/core/core';

const here = path.dirname(fileURLToPath(import.meta.url));
const REF = path.resolve(here, '..');
const APP = path.resolve(REF, '../../app');
const args = process.argv.slice(2);
const arg = (k: string, d?: string) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const VARIANT = arg('variant', 'english')!;
const RUN = arg('run', 'run1')!;
const TIMEOUT = Number(arg('timeout', '45000'));
const CONC = Number(arg('conc', '3'));
const ONLY = arg('menus')?.split(',');
const MODEL = arg('model') || 'gemini-3.5-flash-lite';
const RUNDIR = path.join(REF, 'runs', RUN);
fs.mkdirSync(path.join(RUNDIR, 'cloud'), { recursive: true });

// ---- Firebase project settings (never printed) ----
const env: Record<string, string> = {};
for (const f of ['.env.local', '.env.development.local']) {
  const p = path.join(APP, f);
  if (!fs.existsSync(p)) continue;
  for (const l of fs.readFileSync(p, 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
}
const P = env.VITE_FIREBASE_PROJECT_ID, K = env.VITE_FIREBASE_API_KEY, A = env.VITE_FIREBASE_APP_ID, D = env.VITE_APPCHECK_DEBUG_TOKEN;
let token = ''; let tokenAt = 0;
async function appCheck(): Promise<string> {
  if (token && Date.now() - tokenAt < 20 * 60_000) return token;
  const r = await fetch(`https://firebaseappcheck.googleapis.com/v1/projects/${P}/apps/${A}:exchangeDebugToken?key=${K}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ debugToken: D }) });
  const j = await r.json() as { token?: string };
  if (!j.token) throw new Error(`App Check exchange failed (${r.status})`);
  token = j.token; tokenAt = Date.now();
  return token;
}
// Same reply schema as getCloudModel() in app/src/ai.ts.
const RECIPE_SCHEMA = Schema.object({
  properties: {
    dishes: Schema.array({
      items: Schema.object({
        properties: {
          name: Schema.string(),
          confident: Schema.boolean(),
          ratings: Schema.array({ items: Schema.object({ properties: { allergen: Schema.enumString({ enum: [...CLOUD_ALLERGEN_IDS] }), rating: Schema.enumString({ enum: ['usually', 'often', 'rarely', 'unknown'] }), why: Schema.string() } }) }),
          ingredients: Schema.array({ items: Schema.object({ properties: { name: Schema.string(), level: Schema.enumString({ enum: ['essential', 'common', 'possible'] }) } }) }),
        },
      }),
    }),
  },
}).toJSON();
async function generate(text: string, schema: unknown, ms: number): Promise<string> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`https://firebasevertexai.googleapis.com/v1beta/projects/${P}/models/${MODEL}:generateContent`, {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': K, 'X-Firebase-AppCheck': await appCheck(), 'x-goog-api-client': 'gl-js/ fire/13.3.0' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text }] }], generationConfig: { responseMimeType: 'application/json', responseSchema: schema } }),
    });
    const j = await r.json() as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[]; error?: { message?: string } };
    if (!r.ok) throw new Error(`cloud ${r.status}: ${(j.error?.message ?? '').slice(0, 160)}`);
    const out = (j.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
    if (!out) throw new Error('cloud reply had no text');
    return out;
  } finally { clearTimeout(t); }
}

// ---- inputs ----
interface MenuDef { id: string; chart: string; language: string; dishes: { name: string; english?: string }[] }
interface KeyRow { menu: string; chart: string; name: string; cats: string[] }
const menus: MenuDef[] = JSON.parse(fs.readFileSync(path.join(REF, 'menus.json'), 'utf8')).menus;
const keys = JSON.parse(fs.readFileSync(path.join(REF, 'keys.json'), 'utf8')) as { lists: Record<string, string[]>; charts: Record<string, { cats_full: string[]; cats_positive_only: string[] }>; dishes: KeyRow[] };
const LISTS: Record<string, AllergyList> = {};
for (const [id, names] of Object.entries(keys.lists)) {
  const ids = new Set<string>();
  // The kit's list D is fish + shellfish; the app list holds crustaceans and molluscs for "shellfish".
  for (const n of names) for (const a of allergenIdsFromName(n)) ids.add(a);
  LISTS[id] = { allergens: [...ids] as AllergyList['allergens'], custom: [] };
}
const kitLists = JSON.parse(fs.readFileSync(path.join(REF, '../profiles.json'), 'utf8')).profiles as Record<string, { allergens: string[] }>;
// The four lists are the kit's PROFILE-A to D, built the way the kit runner builds them.
{ const map: Record<string, string> = { A: 'PROFILE-A', B: 'PROFILE-B', C: 'PROFILE-C', D: 'PROFILE-D' };
  for (const [L, pid] of Object.entries(map)) { const ids = new Set<string>(); for (const n of kitLists[pid].allergens) for (const a of allergenIdsFromName(n)) ids.add(a); LISTS[L] = { allergens: [...ids] as AllergyList['allergens'], custom: [] }; } }

// ---- English names ----
async function englishNames(m: MenuDef): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const need: string[] = [];
  for (const d of m.dishes) { if (d.english) out[d.name] = d.english; else if (/[A-Za-z]{3,}/.test(d.name) && !/\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}/u.test(d.name)) out[d.name] = d.name; else need.push(d.name); }
  if (!need.length) return out;
  const f = path.join(RUNDIR, 'cloud', `${m.id}.translate.json`);
  let raw: string;
  if (fs.existsSync(f)) raw = fs.readFileSync(f, 'utf8');
  else {
    const prompt = 'Translate each restaurant dish name into English. Reply with JSON only: {"names":[{"name": the name exactly as given, "english": the English name}]}. Dish names: ' + JSON.stringify(need);
    const schema = Schema.object({ properties: { names: Schema.array({ items: Schema.object({ properties: { name: Schema.string(), english: Schema.string() } }) }) } }).toJSON();
    raw = await generate(prompt, schema, 90_000);
    fs.writeFileSync(f, raw);
  }
  const arr = (JSON.parse(raw).names ?? []) as { name: string; english: string }[];
  for (const n of need) out[n] = arr.find((x) => x.name === n)?.english || arr[need.indexOf(n)]?.english || '';
  return out;
}

// ---- one menu: four lists through the app's own runCheck ----
interface Row { menu: string; chart: string; list: string; name: string; label: string; decider: string; reason: string; cloudFailed: boolean }
async function runMenu(m: MenuDef): Promise<{ rows: Row[]; log: unknown }> {
  const en = VARIANT === 'english' ? await englishNames(m) : {};
  const device: DeviceEngine = { async readMenu() {
    return JSON.stringify({ language: m.language.slice(0, 2), dishes: m.dishes.map((d) => ({ name: d.name, nameEnglish: VARIANT === 'english' ? (en[d.name] || d.name) : d.name, ingredients: [] })) });
  } };
  // In the nameonly variant the dish carries no English name: use the printed name for both fields, as the app does for a Latin-script name.
  const cacheFile = path.join(RUNDIR, 'cloud', `${m.id}.json`);
  let memo: { raw?: string; err?: Error } = {};
  if (fs.existsSync(cacheFile)) memo = { raw: JSON.parse(fs.readFileSync(cacheFile, 'utf8')).raw };
  const sent: CloudPayload[] = [];
  const cloud: CloudEngine = { async recipes(payload) {
    if (memo.raw) return memo.raw;
    if (memo.err) throw memo.err;
    sent.push(payload);
    try { const raw = await generate(payload.prompt, RECIPE_SCHEMA, TIMEOUT + 15_000); memo.raw = raw; fs.writeFileSync(cacheFile, JSON.stringify({ model: MODEL, at: new Date().toISOString(), prompt: payload.prompt, raw }, null, 1)); return raw; }
    catch (e) { throw e as Error; }
  } };
  const rows: Row[] = []; const lists: unknown[] = [];
  for (const [L, list] of Object.entries(LISTS)) {
    let st = await runCheck({ imageDataUrl: 'data:image/png;base64,AAAA', list, device, cloud, cloudTimeoutMs: TIMEOUT, retries: 1 });
    if (!memo.raw && !memo.err && st.cloudLog.every((c) => c.outcome === 'failed')) memo.err = new Error(st.cloudLog.at(-1)?.error ?? 'cloud failed');
    const failed = st.warnings.some((w) => w.startsWith('The cloud recipe step failed'));
    lists.push({ list: L, warnings: st.warnings, events: st.events, cloudLog: st.cloudLog.map((c) => ({ attempt: c.attempt, outcome: c.outcome, error: c.error })) });
    for (const r of st.dishes) {
      const mark = r.decision?.mark ?? 'ask';
      const top = r.decision?.findings.find((f) => f.mark === mark);
      rows.push({ menu: m.id, chart: m.chart, list: L, name: r.dish.name, label: mark, decider: r.decision?.source ?? '', reason: (top?.reason ?? '').slice(0, 200), cloudFailed: failed });
    }
    if (!memo.raw && !memo.err) break;
  }
  return { rows, log: { menu: m.id, variant: VARIANT, lists } };
}

async function main() {
  const todo = menus.filter((m) => !ONLY || ONLY.includes(m.id));
  console.log(`run ${RUN} variant ${VARIANT} model ${MODEL} menus ${todo.length} timeout ${TIMEOUT}`);
  const all: Row[] = []; const logs: unknown[] = []; let next = 0; const t0 = Date.now();
  await Promise.all(Array.from({ length: CONC }, async () => {
    while (next < todo.length) {
      const m = todo[next++]; const s = Date.now();
      try { const { rows, log } = await runMenu(m); all.push(...rows); logs.push(log); console.log(`${m.id} ${m.dishes.length} dishes ${Math.round((Date.now() - s) / 1000)}s cloudFailed=${rows.some((r) => r.cloudFailed)}`); }
      catch (e) { console.log(`${m.id} ERROR ${(e as Error).message}`); logs.push({ menu: m.id, error: (e as Error).message }); }
    }
  }));
  fs.writeFileSync(path.join(RUNDIR, 'results.json'), JSON.stringify({ run: RUN, variant: VARIANT, model: MODEL, timeoutMs: TIMEOUT, finished: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), rows: all }, null, 0));
  fs.writeFileSync(path.join(RUNDIR, 'run-log.json'), JSON.stringify(logs, null, 1));
  console.log('done', all.length, 'rows', Math.round((Date.now() - t0) / 1000), 's');
}
main().catch((e) => { console.error(e); process.exit(1); });
