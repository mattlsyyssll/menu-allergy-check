// Round 14b calibration of the unread-dish notice. Rule: scripts/or6b-rule.md (written before the after numbers).
// Run: npx vite-node scripts/or6b-calibrate.ts scripts/or6b-lines.json scripts/or6b-synth.json 14   (14 = text lines of the sample menu)
// lines.json = text lines per photo (Python replica of src/coverage.ts, bicubic 1280 px), synth.json = ideal reads of the 56 synthetic menus.
import { readFileSync } from 'node:fs';
import { matchDishes, type Keys, type Row } from './real-score';

const [linesPath, synthPath, sampleLines] = process.argv.slice(2);
const LINES: Record<string, number> = JSON.parse(readFileSync(linesPath, 'utf8'));
const SYNTH: Record<string, { lines: number; dishes: { name: string; ing: boolean }[] }> = JSON.parse(readFileSync(synthPath, 'utf8'));
const KIT = new URL('../../kit/', import.meta.url).pathname;
const j = (p: string) => JSON.parse(readFileSync(KIT + p, 'utf8'));
const keys: Keys = { menus: { ...j('real-photos/keys.json').menus, ...j('real-photos-heldout/keys.json').menus } };

const before = (lines: number, n: number) => lines >= 1.3 * n + 2 && lines >= 6;
const after = (ratio: number) => (lines: number, n: number, withIng: number) => lines >= ratio * (1 + n + withIng) + 2 && lines >= 6;

function ingByName(reads: string[]): Map<string, boolean> {
  const m = new Map<string, boolean>();
  for (const r of reads ?? []) {
    try {
      const o = JSON.parse(r.replace(/^```(?:json)?|```$/g, '').trim());
      for (const d of o.dishes ?? []) m.set(String(d.name), (d.ingredients ?? []).length > 0 || m.get(String(d.name)) === true);
    } catch { /* unparseable read */ }
  }
  return m;
}
interface Photo { id: string; run: string; lines: number; n: number; ing: number; found: number; key: number; bad: boolean }
function photos(runFile: string, ids: string[]): Photo[] {
  const run = j('runs/saved/' + runFile);
  const out: Photo[] = [];
  for (const id of ids) {
    const rc = run.cases[id]; if (!rc || !rc.profiles) continue;
    const pid = Object.keys(rc.profiles)[0]; const rows: Row[] = rc.profiles[pid] ?? [];
    if (!rows.length && rc.status !== 'ok') continue;
    const mk = keys.menus[id];
    const { pairs } = matchDishes(mk.dishes, rows, 'legacy');
    const cert = pairs.filter((p) => !p.key.uncertain);
    const found = cert.filter((p) => p.read).length;
    const ing = ingByName(rc.deviceReads);
    out.push({ id, run: runFile, lines: LINES[id], n: rows.length, ing: rows.filter((r) => ing.get(r.dish)).length, found, key: cert.length, bad: found / cert.length < 0.6 });
  }
  return out;
}
const R = ['R01','R02','R03','R04','R05','R06','R07','R08','R09','R10','R11','R12'];
const H = ['H01','H02','H03','H04','H05','H06','H07','H09','H10'];
const sets: Record<string, Photo[]> = {
  'or4-base (R01-R12 + H01-H07,H09,H10)': [...photos('real-or4-base.json', R), ...photos('held-or4-base.json', H)],
  'build 9c (R01-R12 only)': photos('real-photos-build9c.json', R),
};
const sl = Number(sampleLines);
const sampleDishes = 6, sampleIng = 5;
const grid = Array.from({ length: 11 }, (_, i) => Math.round((1 + i / 10) * 10) / 10);
const synthIdeal = Object.values(SYNTH).map((s) => ({ lines: s.lines, n: s.dishes.length, ing: s.dishes.filter((d) => d.ing).length }));
const lines: string[] = [];
lines.push('## Synthetic and sample', '', `Sample menu: ${sl} lines, ${sampleDishes} dishes read (${sampleIng} with ingredients). Before rule fires: ${before(sl, sampleDishes)}.`, '',
  `Synthetic (56 menus, ideal read): before fires ${synthIdeal.filter((s) => before(s.lines, s.n)).length} of 56.`, '', '| RATIO | sample fires | synthetic fires (of 56) |', '|---|---|---|');
let chosen: number | undefined;
for (const r of grid) {
  const f = after(r); const sf = f(sl, sampleDishes, sampleIng); const yf = synthIdeal.filter((s) => f(s.lines, s.n, s.ing)).length;
  lines.push(`| ${r.toFixed(1)} | ${sf ? 'yes' : 'no'} | ${yf} |`);
  if (chosen === undefined && !sf && yf <= 5) chosen = r;
}
lines.push('', `Chosen by the rule: RATIO = ${chosen}`, '');
for (const [name, ps] of Object.entries(sets)) {
  const bad = ps.filter((p) => p.bad), good = ps.filter((p) => !p.bad);
  lines.push(`## Real photos: ${name}`, '', `Photos: ${ps.length}; bad read (under 60% of key dishes found): ${bad.length}; good: ${good.length}.`, '',
    `Before (lines >= 1.3 n + 2): bad ${bad.filter((p) => before(p.lines, p.n)).length} of ${bad.length}; good ${good.filter((p) => before(p.lines, p.n)).length} of ${good.length}.`, '', '| RATIO | bad fires | good fires |', '|---|---|---|');
  for (const r of grid) { const f = after(r); lines.push(`| ${r.toFixed(1)}${r === chosen ? ' (chosen)' : ''} | ${bad.filter((p) => f(p.lines, p.n, p.ing)).length} of ${bad.length} | ${good.filter((p) => f(p.lines, p.n, p.ing)).length} of ${good.length} |`); }
  lines.push('', '| Photo | lines | read | with ingr. | found/key | bad | before | after |', '|---|---|---|---|---|---|---|---|');
  for (const p of ps) lines.push(`| ${p.id} | ${p.lines} | ${p.n} | ${p.ing} | ${p.found}/${p.key} | ${p.bad ? 'yes' : 'no'} | ${before(p.lines, p.n) ? 'fires' : '-'} | ${chosen && after(chosen)(p.lines, p.n, p.ing) ? 'fires' : '-'} |`);
  lines.push('');
}
console.log(lines.join('\n'));
