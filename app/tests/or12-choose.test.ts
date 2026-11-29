// OR12: the choice and replay tools. Unit tests always run. With OR12_RUNS (comma list of saved run files, the FIRST is the baseline) the
// test also writes a comparison and the choice to OR12_OUT. With OR12_REPLAY=<run.json> it prints the offline replay of the local step.
//   cd app; OR12_RUNS=../kit/runs/saved/real-or4-base.json,../kit/runs/saved/real-or12-c1.json,... OR12_OUT=../kit/real-photos/OR12-CHOICE.md npx vitest run tests/or12-choose.test.ts
//   cd app; OR12_REPLAY=../kit/runs/saved/real-or4-base.json OR12_OUT=../kit/real-photos/OR12-REPLAY-LOCAL.md npx vitest run tests/or12-choose.test.ts
// Held-out: add OR12_KEYS=../kit/real-photos-heldout/keys.json and run it ONCE on the chosen run only (OR12_RUNS = baseline,chosen).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Keys, Profiles } from '../scripts/real-score';
import { choose, metrics, passesSafety, replayLocalReadRates, type Metrics, type RunFile } from './or12-choose-lib';

const kit = path.resolve(__dirname, '../../kit');
const keysPath = process.env.OR12_KEYS ? path.resolve(process.env.OR12_KEYS) : path.join(kit, 'real-photos/keys.json');
const prof = JSON.parse(fs.readFileSync(path.join(kit, 'profiles.json'), 'utf8')) as Profiles;
const M = (label: string, tolerant: number, flaggedPct: number, extra: Partial<Metrics> = {}): Metrics => ({ label, certain: 251, strict: tolerant - 20, tolerant, matched: 400, needFlag: 100, flagged: flaggedPct, flaggedPct, menusWithError: 0, timeouts: 3, seconds: 1000, imageLikeCloud: 0, ...extra });

describe('choice rule', () => {
  const base = M('base', 94, 60);
  it('safety: a drop of more than 3 points rejects; exactly 3 passes', () => {
    expect(passesSafety(base, M('x', 120, 56.9)).ok).toBe(false);
    expect(passesSafety(base, M('x', 120, 57)).ok).toBe(true);
    expect(passesSafety(base, M('x', 120, 70)).ok).toBe(true);
  });
  it('rejects image-like cloud data and more menus with error than the baseline', () => {
    expect(passesSafety(base, M('x', 120, 60, { imageLikeCloud: 1 })).ok).toBe(false);
    expect(passesSafety(base, M('x', 120, 60, { menusWithError: 1 })).ok).toBe(false);
    expect(passesSafety({ ...base, menusWithError: 1 }, M('x', 120, 60, { menusWithError: 1 })).ok).toBe(true);
  });
  it('picks the best tolerant rate among those that pass; a tie within 1 dish goes to strict, then timeouts, then time', () => {
    const c1 = M('C1', 110, 60), c2 = M('C2', 130, 50), c3 = M('C3', 125, 60, { strict: 110 }), c4 = M('C4', 124, 60, { strict: 105 });
    expect(choose(base, [c1, c2, c3, c4]).chosen?.label).toBe('C3');
    expect(choose(base, [c2]).chosen).toBeUndefined();
    expect(choose(base, [M('same', 94, 60), M('worse', 80, 60)]).chosen).toBeUndefined();
    const t1 = M('T1', 125, 60, { strict: 100, timeouts: 4 }), t2 = M('T2', 124, 60, { strict: 100, timeouts: 2 });
    expect(choose(base, [t1, t2]).chosen?.label).toBe('T2');
  });
});

describe('local step replay on saved replies (development photos, no model)', () => {
  const dev = path.join(kit, 'runs/saved/real-or4-base.json');
  it.skipIf(!fs.existsSync(dev))('never makes the read rate worse on the baseline replies of R01 to R14 and reports the counts', () => {
    const keys = JSON.parse(fs.readFileSync(path.join(kit, 'real-photos/keys.json'), 'utf8')) as Keys;
    const r = replayLocalReadRates(keys, JSON.parse(fs.readFileSync(dev, 'utf8')) as RunFile);
    expect(r.before.tolerant).toBeGreaterThan(50);
    expect(r.after.tolerant).toBeGreaterThanOrEqual(r.before.tolerant);
  });
});

const runs = (process.env.OR12_RUNS ?? '').split(',').filter(Boolean);
describe.skipIf(!runs.length)('choice from saved runs (env OR12_RUNS)', () => {
  it('writes the table and the choice', () => {
    const keys = JSON.parse(fs.readFileSync(keysPath, 'utf8')) as Keys;
    const ms = runs.map((f) => metrics(path.basename(f, '.json'), keys, JSON.parse(fs.readFileSync(path.resolve(f), 'utf8')) as RunFile, prof));
    const [base, ...cands] = ms;
    const { chosen, table } = choose(base, cands);
    const pct = (a: number, b: number) => (b ? `${(100 * a / b).toFixed(1)}%` : 'n/a');
    const line = (m: Metrics, v?: string) => `| ${m.label} | ${m.strict} (${pct(m.strict, m.certain)}) | ${m.tolerant} (${pct(m.tolerant, m.certain)}) | ${m.flagged} of ${m.needFlag} (${m.flaggedPct.toFixed(1)}%) | ${m.menusWithError} | ${m.timeouts} | ${Math.round(m.seconds)} | ${m.imageLikeCloud} | ${v ?? 'baseline'} |`;
    const out = ['# OR12 choice (made by tests/or12-choose.test.ts, rule fixed in OR12-PLAN.md)', '',
      '| Run | Strict | Tolerant | Flagged of needing a flag | Menus with error | Timeouts | Seconds | Cloud requests with image-like data | Safety check |', '|---|---|---|---|---|---|---|---|---|',
      line(base), ...table.map((t) => line(t.m, t.verdict.ok ? 'pass' : `REJECT: ${t.verdict.reasons.join('; ')}`)), '',
      chosen ? `Chosen: **${chosen.label}** (tolerant ${chosen.tolerant} of ${chosen.certain}).` : 'Chosen: none passes the safety check; the app keeps build 9c.'].join('\n');
    if (process.env.OR12_OUT) fs.writeFileSync(path.resolve(process.env.OR12_OUT), out + '\n');
    expect(ms.length).toBeGreaterThan(0);
  });
});

describe.skipIf(!process.env.OR12_REPLAY)('replay of the local step on a saved run (env OR12_REPLAY)', () => {
  it('writes the before and after read rates', () => {
    const keys = JSON.parse(fs.readFileSync(keysPath, 'utf8')) as Keys;
    const r = replayLocalReadRates(keys, JSON.parse(fs.readFileSync(path.resolve(process.env.OR12_REPLAY!), 'utf8')) as RunFile);
    const out = `# OR12 replay of local=1 on saved replies (no model)\n\nSource: ${process.env.OR12_REPLAY}\n\n| | Strict | Tolerant |\n|---|---|---|\n| as read | ${r.before.strict} | ${r.before.tolerant} |\n| after the local step | ${r.after.strict} | ${r.after.tolerant} |\n\nChanges made: ${JSON.stringify(r.stats)}\n`;
    if (process.env.OR12_OUT) fs.writeFileSync(path.resolve(process.env.OR12_OUT), out);
    console.log(out);
    expect(r.after.tolerant).toBeGreaterThanOrEqual(0);
  });
});
