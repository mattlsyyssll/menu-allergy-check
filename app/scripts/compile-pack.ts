// W4: compile the public rule pack (public/rules/pack-v1.json).
// For each dish name in scripts/pack-src/names-v1.json, ask the cloud model for the dish's typical recipe and its 19 allergen ratings, with the
// app's own request: the same model (gemini-3.5-flash-lite), the same instruction text (CLOUD_INSTRUCTION through buildCloudPayload), the same reply
// shape (see src/ai.ts getCloudModel) and the same batch size (RECIPE_BATCH_SIZE). So an entry is what a live lookup of that dish returns.
// Each entry stores the model, the hash of the instruction text and the date. Nothing about any person is sent: dish names only.
//
// Run from the app folder (Node 22): npx vite-node scripts/compile-pack.ts -- [--limit N] [--conc 2] [--resume] [--out public/rules/pack-v1.json]
// Needs .env.local / .env.development.local with the Firebase project settings and the App Check debug token (same as the referee runner;
// never printed). Free tier only. A quota error (HTTP 429) that stays after three waits stops the run, writes what is done (partial: true) and exits 2.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Schema } from 'firebase/ai';
import { buildCloudPayload, CLOUD_ALLERGEN_IDS, parseRecipesJson, type CloudRecipe } from '../src/core/core';
import { RECIPE_BATCH_SIZE } from '../src/pipeline';
import { encodeRecipe, normaliseDishKey, promptHash, PACK_VERSION, type PackEntry, type PackFile } from '../src/recipeCache';

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(here, '..');
const args = process.argv.slice(2);
const arg = (k: string, d?: string) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const MODEL = arg('model') || 'gemini-3.5-flash-lite';
const LIMIT = Number(arg('limit', '0')) || Infinity;
const CONC = Number(arg('conc', '2'));
const OUT = path.resolve(APP, arg('out', 'public/rules/pack-v1.json')!);
const NAMES = path.resolve(APP, arg('names', 'scripts/pack-src/names-v1.json')!);
const RESUME = args.includes('--resume');
const TIMEOUT = 90_000;

const env: Record<string, string> = {};
for (const f of ['.env.local', '.env.development.local']) {
  const p = path.join(APP, f);
  if (!fs.existsSync(p)) continue;
  for (const l of fs.readFileSync(p, 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
}
const P = env.VITE_FIREBASE_PROJECT_ID, K = env.VITE_FIREBASE_API_KEY, AID = env.VITE_FIREBASE_APP_ID, DBG = env.VITE_APPCHECK_DEBUG_TOKEN;
if (!P || !K || !AID || !DBG) { console.error('Firebase settings missing in .env.local (not printed)'); process.exit(1); }
let token = ''; let tokenAt = 0;
async function appCheck(): Promise<string> {
  if (token && Date.now() - tokenAt < 20 * 60_000) return token;
  const r = await fetch(`https://firebaseappcheck.googleapis.com/v1/projects/${P}/apps/${AID}:exchangeDebugToken?key=${K}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ debugToken: DBG }) });
  const j = await r.json() as { token?: string };
  if (!j.token) throw new Error(`App Check exchange failed (${r.status})`);
  token = j.token; tokenAt = Date.now();
  return token;
}
// The same reply schema as getCloudModel() in src/ai.ts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Sch = Schema as any;
const RECIPE_SCHEMA: unknown = Sch.object({
  properties: {
    dishes: Sch.array({
      items: Sch.object({
        properties: {
          name: Sch.string(),
          confident: Sch.boolean(),
          ratings: Sch.array({ items: Sch.object({ properties: { allergen: Sch.enumString({ enum: [...CLOUD_ALLERGEN_IDS] }), rating: Sch.enumString({ enum: ['usually', 'often', 'rarely', 'unknown'] }), why: Sch.string() } }) }),
          ingredients: Sch.array({ items: Sch.object({ properties: { name: Sch.string(), level: Sch.enumString({ enum: ['essential', 'common', 'possible'] }) } }) }),
        },
      }),
    }),
  },
}).toJSON();

class QuotaError extends Error {}
async function generate(text: string): Promise<string> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const r = await fetch(`https://firebasevertexai.googleapis.com/v1beta/projects/${P}/models/${MODEL}:generateContent`, {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': K, 'X-Firebase-AppCheck': await appCheck(), 'x-goog-api-client': 'gl-js/ fire/13.3.0' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text }] }], generationConfig: { responseMimeType: 'application/json', responseSchema: RECIPE_SCHEMA } }),
    });
    const j = await r.json() as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[]; error?: { message?: string } };
    if (r.status === 429) throw new QuotaError(`cloud 429: ${(j.error?.message ?? '').slice(0, 120)}`);
    if (!r.ok) throw new Error(`cloud ${r.status}: ${(j.error?.message ?? '').slice(0, 120)}`);
    const out = (j.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
    if (!out) throw new Error('cloud reply had no text');
    return out;
  } finally { clearTimeout(t); }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface NameRow { english: string; native: string | null; cuisine: string; source: string }
const names = (JSON.parse(fs.readFileSync(NAMES, 'utf8')) as { dishes: NameRow[] }).dishes;
const hash = await promptHash();
const today = new Date().toISOString().slice(0, 10);
const entries = new Map<string, PackEntry>(); // by normalised English name
if (RESUME && fs.existsSync(OUT)) {
  const old = JSON.parse(fs.readFileSync(OUT, 'utf8')) as PackFile;
  if (old.promptHash === hash) for (const e of old.entries) entries.set(normaliseDishKey(e.n[0]), e);
  else console.log('existing pack has another prompt hash: starting again');
}
const skipped: string[] = [];
// Fixed hash order, not cuisine order, so a run that stops early (quota) still holds a mix of cuisines.
const order = (n: NameRow) => createHash('sha1').update(n.english + 'order-v1').digest('hex');
const todo = names.filter((n) => !entries.has(normaliseDishKey(n.english))).sort((a, b) => order(a).localeCompare(order(b))).slice(0, LIMIT);
const groups: NameRow[][] = [];
for (let k = 0; k < todo.length; k += RECIPE_BATCH_SIZE) groups.push(todo.slice(k, k + RECIPE_BATCH_SIZE));
console.log(`model ${MODEL} prompt ${hash} dishes ${names.length} todo ${todo.length} batches ${groups.length} conc ${CONC} resume-from ${entries.size}`);

let stopped = false; let failedBatches = 0; let calls = 0;
function write(partial: boolean) {
  const list = [...entries.values()].sort((a, b) => (a.c ?? '').localeCompare(b.c ?? '') || a.n[0].localeCompare(b.n[0]));
  const f: PackFile = { version: PACK_VERSION, format: 'menu-rule-pack', model: MODEL, promptHash: hash, compiledAt: new Date().toISOString(), partial, count: list.length, entries: list };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT + '.tmp', JSON.stringify(f)); fs.renameSync(OUT + '.tmp', OUT);
}
function recipeFor(row: NameRow, sent: string, recipes: CloudRecipe[], idx: number, same: boolean): CloudRecipe | undefined {
  const want = normaliseDishKey(sent);
  return recipes.find((r) => normaliseDishKey(r.name) === want) ?? (same ? recipes[idx] : undefined);
}
async function runBatch(rows: NameRow[]) {
  const payload = buildCloudPayload(rows.map((r) => (r.native ? { name: r.native, nameEnglish: r.english } : { name: r.english })));
  let raw = '';
  for (let attempt = 0; attempt < 4 && !stopped; attempt++) {
    try { calls++; raw = await generate(payload.prompt); break; }
    catch (e) {
      if (e instanceof QuotaError) { if (attempt === 3) { stopped = true; console.log('QUOTA: ' + (e as Error).message); return; } await sleep(20_000 * (attempt + 1)); }
      else if (attempt === 3) { failedBatches++; console.log('batch failed: ' + (e as Error).message); return; }
      else await sleep(3000);
    }
  }
  if (!raw) return;
  let recipes: CloudRecipe[];
  try { recipes = parseRecipesJson(raw); } catch (e) { failedBatches++; console.log('unreadable reply: ' + (e as Error).message); return; }
  rows.forEach((row, i) => {
    const sent = payload.dishes[i]?.name ?? row.english;
    const r = recipeFor(row, sent, recipes, i, recipes.length === payload.dishes.length);
    if (!r || !r.confident || r.ingredients.length === 0) { skipped.push(row.english); return; }
    const n = [row.english, ...(row.native ? [row.native] : [])];
    entries.set(normaliseDishKey(row.english), { n, c: row.cuisine, r: encodeRecipe(r), m: MODEL, p: hash, t: today });
  });
}
let next = 0; let done = 0;
await Promise.all(Array.from({ length: Math.min(CONC, groups.length) }, async () => {
  while (next < groups.length && !stopped) {
    const g = groups[next++];
    await runBatch(g);
    done++;
    if (done % 5 === 0) { write(true); console.log(`batches ${done}/${groups.length} entries ${entries.size} skipped ${skipped.length} calls ${calls}`); }
  }
}));
const complete = !stopped && failedBatches === 0 && entries.size + skipped.length >= names.length - 0;
write(!complete);
fs.writeFileSync(OUT.replace(/\.json$/, '.skipped.txt'), skipped.join('\n') + '\n');
console.log(`done: entries ${entries.size} skipped (model not confident) ${skipped.length} failed batches ${failedBatches} calls ${calls} partial ${!complete}`);
process.exit(stopped ? 2 : 0);
