import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { matchDishes, readRates, score, sim, simTol, TOLERANT_MIN, type Keys, type Profiles, type RunCase } from '../scripts/real-score';

const kit = path.resolve(__dirname, '../../kit');
const keys = JSON.parse(fs.readFileSync(process.env.REAL_KEYS || path.join(kit, 'real-photos/keys.json'), 'utf8')) as Keys;
const prof = JSON.parse(fs.readFileSync(path.join(kit, 'profiles.json'), 'utf8')) as Profiles;

/** A fake run: every key dish read exactly (or via drop/garble hooks), every list answered "No listed allergen found". */
function fake(read: (n: string, i: number) => string | null): { cases: Record<string, RunCase> } {
  const cases: Record<string, RunCase> = {};
  for (const [id, m] of Object.entries(keys.menus)) {
    const rows = m.dishes.map((d, i) => read(d.name, i)).filter((x): x is string => x !== null).map((dish) => ({ dish, label: 'No listed allergen found', decider: 'device', reason: 'x' }));
    cases[id] = { status: 'ok', profiles: Object.fromEntries(Object.keys(prof.profiles).map((p) => [p, rows])) };
  }
  return { cases };
}

describe('read-rate metrics (strict, tolerant, build 9c scorer)', () => {
  const k = { menus: { X: { language: 'zh', photo: '', source: { title: '' }, dishes: [{ name: '紅燒豬軟骨飯' }, { name: 'Crème brûlée aux zestes' }, { name: 'Lasagnes au four' }, { name: 'Fish & chips' }] } } } as Keys;
  const run = (names: string[]) => ({ cases: { X: { status: 'ok', profiles: { P: names.map((dish) => ({ dish, label: '', decider: '', reason: '' })) } } } });
  it('the tolerant threshold is fixed at 0.8', () => { expect(TOLERANT_MIN).toBe(0.8); });
  it('Simplified for Traditional, missing accents and one wrong character count as tolerant, not as strict', () => {
    const r = readRates(k, run(['红烧猪软骨饭', 'Creme brulee aux zestes', 'Lasagnes au fou', 'Salade']))[0];
    expect(r.tolerant).toBe(3);
    expect(r.strict).toBe(1); // only the accent-free name equals after normalising
    expect(simTol('涼瓜火腩飯', '涼瓜火腩反')).toBeGreaterThanOrEqual(0.8);
  });
  it('a part of a name is not tolerant (no contains shortcut); other dishes never match', () => {
    expect(simTol('Lasagnes au four', 'Lasagne')).toBeLessThan(0.8);
    expect(simTol('Fish & chips', 'Salade César')).toBeLessThan(0.5);
  });
  it('tolerant is never below strict, and matching is one-to-one', () => {
    const r = readRates(k, run(['Fish & chips', 'Fish and chips', 'Lasagnes au four']))[0];
    expect(r.strict).toBe(2);
    expect(r.tolerant).toBeGreaterThanOrEqual(r.strict);
    expect(r.tolerant).toBeLessThanOrEqual(3);
  });
});

describe('real-photo scorer (self-test with fake runs)', () => {
  it.skipIf(!!process.env.REAL_KEYS)('keys: 14 menus, every dish named', () => {
    expect(Object.keys(keys.menus)).toHaveLength(14);
    for (const m of Object.values(keys.menus)) expect(m.dishes.every((d) => d.name.length > 1)).toBe(true);
  });
  it('similarity tolerates small misreads and rejects other dishes', () => {
    expect(sim('Tagliatelles aux cepes', 'Tagliatelles aux cèpes')).toBeGreaterThan(0.9);
    expect(sim('涼瓜火腩飯', '涼瓜火腩反')).toBeGreaterThanOrEqual(0.72);
    expect(sim('Fish & chips', 'Salade César')).toBeLessThan(0.5);
  });
  it('one-to-one matching', () => {
    const { pairs, extra } = matchDishes([{ name: 'Pad Thai' }, { name: 'Pad Thai with chicken' }], [{ dish: 'Pad Thai with chicken', label: '', decider: '', reason: '' }]);
    expect(pairs.filter((p) => p.read)).toHaveLength(1);
    expect(extra).toHaveLength(0);
  });
  it('perfect read scores 100% of certain dishes; dropping every second dish scores about half', () => {
    const perfect = score(keys, fake((n) => n), prof);
    expect(perfect).toMatch(/\*\*(\d+) of \1 \(100\.0%\)\*\*/);
    const half = score(keys, fake((n, i) => (i % 2 ? null : n)), prof);
    const m = half.match(/\*\*(\d+) of (\d+) \((\d+\.\d)%\)\*\*/)!;
    expect(Number(m[3])).toBeGreaterThan(35); expect(Number(m[3])).toBeLessThan(65);
  });
});

const RUN = process.env.REAL_RUN;
describe.runIf(!!RUN)('score a real run', () => {
  it('writes the report', () => {
    const run = JSON.parse(fs.readFileSync(RUN!, 'utf8'));
    const rep = score(keys, run, prof);
    fs.writeFileSync(process.env.REAL_OUT || path.join(kit, 'real-photos/REPORT.md'), rep);
    expect(rep.length).toBeGreaterThan(100);
  });
});

// Compare several saved runs in one table: REAL_RUNS=a.json,b.json REAL_OUT=compare.md [REAL_KEYS=...] npx vitest run tests/real-score.test.ts
describe.runIf(!!process.env.REAL_RUNS)('compare runs', () => {
  it('writes the comparison', () => {
    const files = process.env.REAL_RUNS!.split(',').filter(Boolean);
    const rows = files.map((f) => {
      const run = JSON.parse(fs.readFileSync(f, 'utf8'));
      const r = readRates(keys, run);
      const t = (k: 'total' | 'strict' | 'tolerant' | 'legacy') => r.reduce((a, x) => a + x[k], 0);
      const cases = Object.values(run.cases) as { status: string; seconds?: number; timeouts?: number; cloudRequests?: { privacyFlags?: string[] }[] }[];
      const weaker = (score(keys, run, prof).match(/^- \S+ PROFILE-\S+ "/gm) ?? []).length;
      const flags = cases.reduce((a, c) => a + (c.cloudRequests ?? []).filter((q) => q.privacyFlags?.includes('image-like data')).length, 0);
      const pct = (a: number) => `${a} (${(100 * a / t('total')).toFixed(1)}%)`;
      return `| ${path.basename(f)} | ${run.readConfig ?? 'build 9c (no flags)'} | ${t('total')} | ${pct(t('strict'))} | ${pct(t('tolerant'))} | ${pct(t('legacy'))} | ${cases.filter((c) => c.status !== 'ok').length} | ${cases.reduce((a, c) => a + (c.timeouts ?? 0), 0)} | ${Math.round(cases.reduce((a, c) => a + (c.seconds ?? 0), 0))} | ${weaker} | ${flags} |`;
    });
    const md = ['| Run | Reading settings | Certain dishes | Strict | Tolerant | Build 9c scorer | Menus with error | Timeouts | Seconds | "App weaker" label cases | Cloud requests with image-like data (must be 0) |', '|---|---|---|---|---|---|---|---|---|---|---|', ...rows].join('\n');
    fs.writeFileSync(process.env.REAL_OUT || path.join(kit, 'real-photos/OR4-COMPARE.md'), md + '\n');
    expect(rows.length).toBe(files.length);
  });
});
