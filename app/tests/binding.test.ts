import { describe, expect, it } from 'vitest';
import { ResultBinding, listKey } from '../src/binding';

const A = { allergens: ['peanut', 'sesame'], custom: ['Kiwi'] } as never;
const A2 = { allergens: ['sesame', 'peanut'], custom: ['kiwi '] } as never;
const B = { allergens: ['peanut'], custom: [] } as never;

describe('B4: results bound to list and photo', () => {
  it('same list in another order is the same key', () => expect(listKey(A)).toBe(listKey(A2)));
  it('different list is a different key', () => expect(listKey(A)).not.toBe(listKey(B)));

  it('accepts the run for the same list and photo', () => {
    const b = new ResultBinding();
    const id = b.begin(A, 'photo1');
    expect(b.accepts(id, A2, 'photo1')).toBe(true);
    expect(b.isStale(A2, 'photo1')).toBe(false);
  });
  it('a changed list makes results stale and stops the running run', () => {
    const b = new ResultBinding();
    const id = b.begin(A, 'photo1');
    expect(b.isStale(B, 'photo1')).toBe(true);
    expect(b.accepts(id, B, 'photo1')).toBe(false);
  });
  it('a changed photo makes results stale', () => {
    const b = new ResultBinding();
    const id = b.begin(A, 'photo1');
    expect(b.isStale(A, 'photo2')).toBe(true);
    expect(b.accepts(id, A, 'photo2')).toBe(false);
  });
  it('a new run makes the old run stale', () => {
    const b = new ResultBinding();
    const first = b.begin(A, 'photo1');
    const second = b.begin(A, 'photo1');
    expect(b.accepts(first, A, 'photo1')).toBe(false);
    expect(b.accepts(second, A, 'photo1')).toBe(true);
  });
  it('invalidate forgets the results and stops the run', () => {
    const b = new ResultBinding();
    const id = b.begin(A, 'photo1');
    b.invalidate();
    expect(b.hasResults).toBe(false);
    expect(b.accepts(id, A, 'photo1')).toBe(false);
    expect(b.isStale(B, 'x')).toBe(false);
  });
});
