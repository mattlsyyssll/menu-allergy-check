// OR38: the shared test vectors (tests/vectors/vectors-v1.json) run in Node through the app's own pipeline. The same file runs in a real browser on the
// built page in tests/e2e/vectors.spec.ts; both must give the same marks and reasons as the file.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runVector, type Vector } from '../src/vectors';

const file = JSON.parse(readFileSync(new URL('./vectors/vectors-v1.json', import.meta.url), 'utf8')) as { version: number; cases: Vector[] };

describe('shared test vectors v1 (Node)', () => {
  it('the file holds at least 40 cases with unique ids and an expected result each', () => {
    expect(file.version).toBe(1);
    expect(file.cases.length).toBeGreaterThanOrEqual(40);
    expect(new Set(file.cases.map((c) => c.id)).size).toBe(file.cases.length);
    for (const c of file.cases) expect(c.expect?.dishes.length, c.id).toBeGreaterThan(0);
  });
  it('every mark and every kind of finding the rules can give is covered', () => {
    const marks = new Set<string>(), kinds = new Set<string>();
    for (const c of file.cases) for (const d of c.expect!.dishes) { marks.add(d.mark); for (const f of d.findings) kinds.add(f.kind); }
    expect([...marks].sort()).toEqual(['ask', 'avoid', 'no_listed']);
    for (const k of ['listed', 'hidden', 'rated', 'typical', 'unplaced', 'untranslated', 'variable', 'placed']) expect(kinds.has(k), k).toBe(true);
  });
  it('covers the typed route, the photo route with and without a cloud reply, and a failing cloud', () => {
    expect(file.cases.some((c) => c.menuText !== undefined)).toBe(true);
    expect(file.cases.some((c) => c.deviceReply !== undefined && c.cloudReply === undefined && !c.cloudFails)).toBe(true);
    expect(file.cases.some((c) => c.cloudReply !== undefined)).toBe(true);
    expect(file.cases.some((c) => c.cloudFails)).toBe(true);
  });
  for (const c of file.cases) {
    it(`${c.id}: ${c.note}`, async () => {
      expect(await runVector(c)).toEqual(c.expect);
    });
  }
});
