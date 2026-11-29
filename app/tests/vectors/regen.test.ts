// OR38: regenerates tests/vectors/vectors-v1.json from vectors-src.ts. Skipped unless VECTORS_REGEN=1 (the normal test is tests/or38-vectors.test.ts).
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runVector } from '../../src/vectors';
import { CASES } from './vectors-src';

describe.skipIf(!process.env.VECTORS_REGEN)('regenerate the shared vectors', () => {
  it('every hand mark equals the app mark, then the file is written', async () => {
    const out = [];
    const bad: string[] = [];
    for (const { hand, ...v } of CASES) {
      const res = await runVector(v);
      const marks = res.dishes.map((d) => d.mark);
      if (JSON.stringify(marks) !== JSON.stringify(hand)) bad.push(`${v.id}: hand ${hand.join(',')} app ${marks.join(',')}`);
      out.push({ ...v, expect: res });
    }
    expect(bad).toEqual([]);
    writeFileSync(new URL('./vectors-v1.json', import.meta.url), JSON.stringify({ version: 1, about: 'Shared test vectors of the menu allergy check. Each case: an allergy list, a menu (typed text OR the on-device reader reply) and optionally a recorded cloud recipe reply; expect = the dishes with their mark and every finding (mark, kind, allergen, reason). Run by tests/or38-vectors.test.ts (Node) and tests/e2e/vectors.spec.ts (built page, Chromium).', cases: out }, null, 1) + '\n');
  });
});
