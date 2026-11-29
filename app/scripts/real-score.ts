// Scores a runner JSON (menus R01..R14, real photographed menus) against kit/real-photos/keys.json.
//  1. Dish-name read rate: key dish names found among the names the device read (certain dishes; uncertain ones apart).
//  2. Labels: for each matched dish and list, the label the app gave (read + cloud) against the label the app's own
//     name-only rules give to the KEY's dish name (no cloud). It shows where a misread or a cloud answer changed a label.
//     There is NO allergist key: this is not a safety accuracy figure.
// Used by tests/real-score.test.ts (REAL_RUN=<run.json> REAL_OUT=<report.md> npx vitest run tests/real-score.test.ts).
import { foldZh } from './zhfold';
import { allergenIdsFromName, firstPass, mergeMarks, MARK_LABEL, type AllergyList, type MenuDish } from '../src/core/core';

export interface KeyDish { name: string; alt?: string | string[]; uncertain?: boolean }
const altsOf = (k: KeyDish): string[] => (k.alt == null ? [] : Array.isArray(k.alt) ? k.alt : [k.alt]);
export interface Keys { menus: Record<string, { language: string; photo: string; source: { title: string }; dishes: KeyDish[] }> }
export interface Row { dish: string; label: string; decider: string; reason: string }
export interface RunCase { status: string; error?: string; seconds?: number; profiles: Record<string, Row[]> }
export interface Profiles { profiles: Record<string, { allergens: string[]; name: string }> }

const strip = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function lev(a: string, b: string): number {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
/** 0..1 similarity; CJK compares by characters. Containment of a whole name counts as a match when it is at least 60% of the longer one. */
export function sim(a: string, b: string): number {
  const x = strip(a).replace(/\s/g, ''), y = strip(b).replace(/\s/g, '');
  if (!x || !y) return 0;
  if (x === y) return 1;
  const long = Math.max(x.length, y.length), short = Math.min(x.length, y.length);
  if ((x.includes(y) || y.includes(x)) && short / long >= 0.6) return 0.9;
  return 1 - lev(x, y) / long;
}
export const MATCH_MIN = 0.72;

export interface Pair { key: KeyDish; read: Row | null; score: number }

// ---- Read-rate metrics (OR4, 2026-11-25). Fixed BEFORE any tolerant result was computed or looked at. ----
//  strict   : the dish name equals the key name after normalising (accents, case, punctuation, spaces). No fuzziness.
//  tolerant : same normalising, plus Traditional -> Simplified folding for Chinese, then character ratio
//             1 - edit distance / longer length >= TOLERANT_MIN (0.8). No "contains" shortcut.
//  legacy   : the build 9c scorer (similarity 0.72, a contained whole name of 60% or more counts). It gave 104 of 251 (41.4%).
// Matching is one-to-one for all three. Both of strict and tolerant are reported next to legacy, always.
export const TOLERANT_MIN = 0.8;
const compact = (s: string) => foldZh(strip(s)).replace(/\s/g, '');
export function simTol(a: string, b: string): number {
  const x = compact(a), y = compact(b);
  if (!x || !y) return 0;
  return x === y ? 1 : 1 - lev(x, y) / Math.max(x.length, y.length);
}
const strictSim = (a: string, b: string) => (strip(a).replace(/\s/g, '') === strip(b).replace(/\s/g, '') && strip(a) ? 1 : 0);
export type Metric = 'strict' | 'tolerant' | 'legacy';
const METRIC: Record<Metric, { f: (a: string, b: string) => number; min: number }> = {
  strict: { f: strictSim, min: 1 },
  tolerant: { f: simTol, min: TOLERANT_MIN },
  legacy: { f: sim, min: MATCH_MIN },
};

/** Greedy best-first one-to-one match of key dishes to read dishes. */
export function matchDishes(keys: KeyDish[], rows: Row[], metric: Metric = 'legacy'): { pairs: Pair[]; extra: Row[] } {
  const { f, min } = METRIC[metric];
  const cand: { k: number; r: number; s: number }[] = [];
  keys.forEach((k, ki) => rows.forEach((r, ri) => {
    const s = Math.max(f(k.name, r.dish), ...altsOf(k).map((a) => f(a, r.dish)));
    if (s >= min) cand.push({ k: ki, r: ri, s });
  }));
  cand.sort((a, b) => b.s - a.s);
  const kUsed = new Set<number>(), rUsed = new Set<number>(), pairs: Pair[] = keys.map((key) => ({ key, read: null, score: 0 }));
  for (const c of cand) if (!kUsed.has(c.k) && !rUsed.has(c.r)) { kUsed.add(c.k); rUsed.add(c.r); pairs[c.k] = { key: keys[c.k], read: rows[c.r], score: c.s }; }
  return { pairs, extra: rows.filter((_, i) => !rUsed.has(i)) };
}

/** Certain-dish counts per menu for the three metrics, from the first list's rows. */
export function readRates(keys: Keys, run: { cases: Record<string, RunCase> }): { id: string; total: number; strict: number; tolerant: number; legacy: number }[] {
  return Object.entries(keys.menus).map(([id, mk]) => {
    const rc = run.cases[id];
    const pids = rc ? Object.keys(rc.profiles) : [];
    const rows = rc && pids.length ? rc.profiles[pids[0]] : [];
    // All key dishes (uncertain too) compete for the read dishes, as in the first report; only certain dishes are counted.
    const n = (m: Metric) => matchDishes(mk.dishes, rows, m).pairs.filter((p) => p.read && !p.key.uncertain).length;
    return { id, total: mk.dishes.filter((d) => !d.uncertain).length, strict: n('strict'), tolerant: n('tolerant'), legacy: n('legacy') };
  });
}

const listOf = (allergens: string[]): AllergyList => {
  const ids = new Set<string>(); for (const n of allergens) for (const id of allergenIdsFromName(n)) ids.add(id);
  return { allergens: [...ids] as AllergyList['allergens'], custom: [] };
};
const LANG: Record<string, string> = { fr: 'fr', es: 'es', en: 'en', it: 'it' };
const langOf = (l: string) => (l.startsWith('zh') ? 'zh' : LANG[l.split('+')[0]] ?? 'en');

export function score(keys: Keys, run: { cases: Record<string, RunCase> }, prof: Profiles): string {
  const out: string[] = [];
  let C = 0, Cm = 0, U = 0, Um = 0, X = 0;
  const per: string[] = [], missed: string[] = [], labelRows: string[] = [];
  const agg: Record<string, Record<string, number>> = {};
  for (const [id, mk] of Object.entries(keys.menus)) {
    const rc = run.cases[id];
    const pids = rc ? Object.keys(rc.profiles) : [];
    const rows = rc && pids.length ? rc.profiles[pids[0]] : [];
    const { pairs, extra } = matchDishes(mk.dishes, rows);
    const cert = pairs.filter((p) => !p.key.uncertain), unc = pairs.filter((p) => p.key.uncertain);
    const cm = cert.filter((p) => p.read).length, um = unc.filter((p) => p.read).length;
    C += cert.length; Cm += cm; U += unc.length; Um += um; X += extra.length;
    per.push(`| ${id} | ${mk.language} | ${rc?.status ?? 'not run'} | ${cm} of ${cert.length} | ${um} of ${unc.length} | ${extra.length} |`);
    for (const p of pairs) if (!p.read) missed.push(`- ${id}${p.key.uncertain ? ' (uncertain)' : ''}: ${p.key.name}`);
    for (const e of extra) missed.push(`- ${id} extra read (not in key): ${e.dish}`);
    for (const pid of pids) {
      const list = listOf(prof.profiles[pid].allergens);
      for (const p of pairs) {
        if (!p.read || p.key.uncertain) continue;
        // Same dish position in this list's rows (lists share one read, so row order is the same); never fall back to another list's label.
        const idx = rows.indexOf(p.read!);
        const row = idx >= 0 && rc.profiles[pid][idx]?.dish === p.read!.dish ? rc.profiles[pid][idx] : rc.profiles[pid].find((r) => r.dish === p.read!.dish);
        if (!row) { const a0 = (agg[pid] ??= {}); a0['no result'] = (a0['no result'] ?? 0) + 1; continue; } // e.g. a menu whose device read failed for this list
        const d: MenuDish = { name: p.key.name, nameEnglish: altsOf(p.key)[0], ingredients: [], ingredientsEnglish: [] };
        const keyMark = mergeMarks(firstPass(d, list, langOf(mk.language))).mark;
        const keyLabel = MARK_LABEL[keyMark];
        const rank = (l: string) => (l === MARK_LABEL.avoid ? 2 : l === MARK_LABEL.ask ? 1 : 0);
        const rel = row.label === keyLabel ? 'same' : rank(row.label) > rank(keyLabel) ? 'app stricter' : 'app weaker';
        const a = (agg[pid] ??= {}); a[rel] = (a[rel] ?? 0) + 1; a[`app: ${row.label}`] = (a[`app: ${row.label}`] ?? 0) + 1;
        if (rel === 'app weaker') labelRows.push(`- ${id} ${pid} "${p.key.name}": key-name rules say ${keyLabel}; app said ${row.label} (read as "${row.dish}", decided by ${row.decider}: ${row.reason.slice(0, 110)})`);
      }
    }
  }
  const rates = readRates(keys, run);
  const sum = (k: 'total' | 'strict' | 'tolerant' | 'legacy') => rates.reduce((a, r) => a + r[k], 0);
  const pct = (a: number, b: number) => (b ? `${(100 * a / b).toFixed(1)}%` : 'n/a');
  out.push('## Both read rates (certain key dishes; always report both)', '', `Strict (normalised text equal): **${sum('strict')} of ${sum('total')} (${pct(sum('strict'), sum('total'))})**.`, `Tolerant (normalised, Traditional folded to Simplified, character ratio at or above ${TOLERANT_MIN}): **${sum('tolerant')} of ${sum('total')} (${pct(sum('tolerant'), sum('total'))})**.`, `Build 9c scorer (similarity ${MATCH_MIN}, contained name counts; the figure in the first report): **${sum('legacy')} of ${sum('total')} (${pct(sum('legacy'), sum('total'))})**.`, '', '| Menu | Certain dishes | Strict | Tolerant | Build 9c scorer |', '|---|---|---|---|---|', ...rates.map((r) => `| ${r.id} | ${r.total} | ${r.strict} | ${r.tolerant} | ${r.legacy} |`), '');
  out.push('## Dish-name read rate (build 9c scorer)', '', `Certain key dishes found among the dishes the device read: **${Cm} of ${C} (${pct(Cm, C)})**.`, `Uncertain key dishes (partly hidden or cut off) found: ${Um} of ${U}. Dishes read that are not in the key (extra, headings, drinks, duplicates): ${X}.`, '',
    '| Menu | Language | Status | Certain found | Uncertain found | Extra read |', '|---|---|---|---|---|---|', ...per, '', '### Not found and extra', '', ...(missed.length ? missed : ['none']), '');
  out.push('## Labels (matched certain dishes only)', '', 'Reference = the label the app\'s own name-only rules give to the key\'s dish name (no cloud step). It is not an allergist key.', '', '| List | Matched dish answers | same | app stricter | app weaker |', '|---|---|---|---|---|');
  for (const [pid, a] of Object.entries(agg)) {
    const n = (a['same'] ?? 0) + (a['app stricter'] ?? 0) + (a['app weaker'] ?? 0);
    out.push(`| ${pid} ${prof.profiles[pid].name} | ${n} | ${a['same'] ?? 0} | ${a['app stricter'] ?? 0} | ${a['app weaker'] ?? 0} |`);
  }
  out.push('', '| List | Avoid | Ask the kitchen | No listed allergen found | No result (read failed) |', '|---|---|---|---|---|');
  for (const [pid, a] of Object.entries(agg)) out.push(`| ${pid} | ${a['app: Avoid'] ?? 0} | ${a['app: Ask the kitchen'] ?? 0} | ${a['app: No listed allergen found'] ?? 0} | ${a['no result'] ?? 0} |`);
  out.push('', '### Every case where the app label is weaker than the key-name rules (publish all)', '', ...(labelRows.length ? labelRows : ['none']));
  return out.join('\n');
}
