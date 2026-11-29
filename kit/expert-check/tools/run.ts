// Expert-referenced benchmark run. One run, nothing tuned. Uses the app's own code as shipped:
//   parseMenuText (typed-menu route) -> runCheck with the compiled rule pack first (pack -> device cache -> cloud), then the cloud recipe lookup
//   (same prompt from buildCloudPayload, same reply schema, same model, same Firebase AI Logic REST path as kit/referee/tools/score.ts).
// One menu per allergen (the dish names typed one per line), one allergy list per allergen (that allergen only).
// Run from the app folder, Node 22:  npx vite-node ../kit/expert-check/tools/run.ts -- --run run1 [--cap 55] [--only peanut,milk]
// Cloud answers are saved in runs/<run>/cloud/ (key = hash of the dish names sent) and reused on a replay (no network). Dish names are the only data sent.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Schema } from 'firebase/ai';
import { runCheck, type CloudEngine, type DeviceEngine } from '../../../app/src/pipeline';
import { CompiledPack, RecipeCache, memoryStore } from '../../../app/src/recipeCache';
import { parseMenuText } from '../../../app/src/menuText';
import { allergenIdsFromName, CLOUD_ALLERGEN_IDS, type AllergyList } from '../../../app/src/core/core';

const here = path.dirname(fileURLToPath(import.meta.url));
const EC = path.resolve(here, '..');
const APP = path.resolve(EC, '../../app');
const PACK = path.join(APP, 'public/rules/pack-v1.json');
const args = process.argv.slice(2);
const arg = (k: string, d?: string) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const RUN = arg('run', 'run1')!;
const CAP = Number(arg('cap', '55'));
const ONLY = arg('only')?.split(',');
const MODEL = arg('model') || 'gemini-3.5-flash-lite';
const TIMEOUT = 45000;
const RUNDIR = path.join(EC, 'runs', RUN);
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
// Same reply schema as getCloudModel() in app/src/ai.ts (copied from kit/referee/tools/score.ts).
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
let requests = 0; let quotaStop = ''; const requestLog: { at: string; status: string; names: number }[] = [];
async function generate(text: string, schema: unknown, ms: number, nNames: number): Promise<string> {
  if (requests >= CAP) throw new Error(`request cap ${CAP} reached`);
  requests++;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`https://firebasevertexai.googleapis.com/v1beta/projects/${P}/models/${MODEL}:generateContent`, {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': K, 'X-Firebase-AppCheck': await appCheck(), 'x-goog-api-client': 'gl-js/ fire/13.3.0' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text }] }], generationConfig: { responseMimeType: 'application/json', responseSchema: schema } }),
    });
    const j = await r.json() as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[]; error?: { message?: string } };
    requestLog.push({ at: new Date().toISOString(), status: String(r.status), names: nNames });
    if (!r.ok) {
      if (r.status === 429 || /quota|exhausted/i.test(j.error?.message ?? '')) quotaStop = `cloud ${r.status}: ${(j.error?.message ?? '').slice(0, 160)}`;
      throw new Error(`cloud ${r.status}: ${(j.error?.message ?? '').slice(0, 160)}`);
    }
    const out = (j.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
    if (!out) throw new Error('cloud reply had no text');
    return out;
  } finally { clearTimeout(t); }
}

class PackOnly extends RecipeCache { async save() { return undefined; } } // nothing is saved: each menu sees the shipped pack only

interface KeyItem { id: string; dish: string; allergen: string }
const keys = JSON.parse(fs.readFileSync(path.join(EC, 'keys.json'), 'utf8')) as { lists: Record<string, string[]>; items: KeyItem[] };
interface Row { allergen: string; dish: string; typed: string; label: string; from: string; decider: string; reason: string; cloudFailed: boolean }

async function main() {
  const rows: Row[] = []; const menuLog: unknown[] = []; const t0 = Date.now();
  const allergens = Object.keys(keys.lists).filter((a) => !ONLY || ONLY.includes(a));
  console.log(`run ${RUN} model ${MODEL} menus ${allergens.length} cap ${CAP}`);
  for (const a of allergens) {
    if (quotaStop) { console.log('stopped: quota'); break; }
    const items = keys.items.filter((i) => i.allergen === a);
    const parsed = parseMenuText(items.map((i) => i.dish).join('\n'));
    const ids = new Set<string>(); for (const n of keys.lists[a]) for (const x of allergenIdsFromName(n)) ids.add(x);
    const list: AllergyList = { allergens: [...ids] as AllergyList['allergens'], custom: [] };
    const device: DeviceEngine = { async readMenu() { throw new Error('typed route: no device read'); } };
    const cloud: CloudEngine = { async recipes(payload) {
      const key = crypto.createHash('sha256').update(payload.dishNames.join('|')).digest('hex').slice(0, 16);
      const f = path.join(RUNDIR, 'cloud', `${a}-${key}.json`);
      if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8')).raw;
      const raw = await generate(payload.prompt, RECIPE_SCHEMA, TIMEOUT + 15_000, payload.dishNames.length);
      fs.writeFileSync(f, JSON.stringify({ model: MODEL, at: new Date().toISOString(), dishNames: payload.dishNames, prompt: payload.prompt, raw }, null, 1));
      return raw;
    } };
    const cache = new PackOnly(memoryStore(), { pack: new CompiledPack(async () => JSON.parse(fs.readFileSync(PACK, 'utf8'))) });
    const st = await runCheck({ imageDataUrl: 'data:image/png;base64,AAAA', textMenu: parsed, list, device, cloud, cache, cloudTimeoutMs: TIMEOUT, retries: 1 });
    const failed = st.warnings.some((w) => w.startsWith('The cloud recipe step failed'));
    menuLog.push({ allergen: a, typed: items.length, parsed: parsed.dishes.length, notes: parsed.notes, warnings: st.warnings, recipeStep: st.recipeStep, events: st.events, cloudLog: st.cloudLog.map((c) => ({ attempt: c.attempt, outcome: c.outcome, error: c.error, names: c.dishNames?.length })) });
    const byName = new Map(st.dishes.map((r) => [r.dish.name.toLowerCase(), r] as const));
    for (const it of items) {
      const r = byName.get(it.dish.toLowerCase());
      if (!r) { rows.push({ allergen: a, dish: it.dish, typed: it.dish, label: 'not_read', from: '', decider: '', reason: 'the typed-menu reader did not return this line as a dish', cloudFailed: failed }); continue; }
      const mark = r.decision?.mark ?? 'ask';
      const top = r.decision?.findings.find((f) => f.mark === mark);
      rows.push({ allergen: a, dish: it.dish, typed: r.dish.name, label: mark, from: r.recipeFrom ?? '', decider: r.decision?.source ?? '', reason: (top?.reason ?? '').slice(0, 220), cloudFailed: failed });
    }
    console.log(`${a}: ${items.length} typed, ${parsed.dishes.length} read, requests so far ${requests}, cloudFailed=${failed}`);
  }
  fs.writeFileSync(path.join(RUNDIR, 'results.json'), JSON.stringify({ run: RUN, model: MODEL, finished: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), cloudRequests: requests, requestLog, quotaStop, rows }, null, 0));
  fs.writeFileSync(path.join(RUNDIR, 'menu-log.json'), JSON.stringify(menuLog, null, 1));
  console.log('done', rows.length, 'rows; cloud requests', requests, quotaStop ? 'QUOTA: ' + quotaStop : '');
}
main().catch((e) => { console.error(e); process.exit(1); });
