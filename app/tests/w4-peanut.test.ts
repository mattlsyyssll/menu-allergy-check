// W4 peanut root fix: a typical recipe that lists only an unnamed cooking oil gives "Ask the kitchen" for a PEANUT list, never "Avoid",
// never "No listed allergen found". Cases are made up here; no row of the outside allergen-chart check was used.
import { describe, expect, it } from 'vitest';
import { applyRecipe, mergeMarks, RATING_POLICY, UNSPECIFIED_OIL, unspecifiedOilFinding, type AllergyList, type CloudRecipe } from '../src/core/core';

const PEANUT: AllergyList = { allergens: ['peanut'], custom: [] };
const MILK: AllergyList = { allergens: ['milk', 'egg'], custom: [] };
const rating = (peanut: 'rarely' | 'often' = 'rarely') => ({ peanut: { level: peanut, why: 'not used' } });
const recipe = (...ing: [string, 'essential' | 'common' | 'possible'][]): CloudRecipe => ({
  name: 'Test dish', confident: true, ratings: rating(), ingredients: ing.map(([name, level]) => ({ name, level })),
});

describe('W4 peanut: unnamed cooking oil in a typical recipe', () => {
  it.each(['vegetable oil', 'Vegetable Oil', 'cooking oil', 'frying oil', 'oil', 'neutral oil', 'refined vegetable oil', 'oil for deep frying', 'shortening', 'frying fat', 'oil (for frying)'])(
    '"%s" counts as an unnamed oil', (name) => { expect(UNSPECIFIED_OIL.test(name)).toBe(true); });
  it.each(['olive oil', 'sesame oil', 'canola oil', 'sunflower oil', 'rice bran oil', 'corn oil', 'peanut oil', 'chili oil', 'oil-cured olives', 'toil', 'soil', 'butter', 'coconut oil'])(
    '"%s" does not', (name) => { expect(UNSPECIFIED_OIL.test(name)).toBe(false); });

  it('peanut list + vegetable oil (essential or common): Ask the kitchen, from the device rules, with a reason that names the oil', () => {
    for (const level of ['essential', 'common'] as const) {
      const f = unspecifiedOilFinding(recipe(['chicken', 'essential'], ['vegetable oil', level]), PEANUT, 'cloud');
      expect(f).toHaveLength(1);
      expect(f[0].mark).toBe('ask');
      expect(f[0].allergen).toBe('Peanut');
      expect(f[0].reason).toContain('"vegetable oil"');
      expect(f[0].reason).toMatch(/peanut oil/i);
    }
  });
  it('the whole decision is Ask the kitchen (not Avoid, not No listed allergen found) although the cloud rated peanut "rarely"', () => {
    const d = mergeMarks(applyRecipe(recipe(['bread', 'essential'], ['cooking oil', 'common']), PEANUT, 'cloud'));
    expect(d.mark).toBe('ask');
  });
  it('a level "possible" oil does not raise it', () => {
    expect(unspecifiedOilFinding(recipe(['vegetable oil', 'possible']), PEANUT, 'cloud')).toEqual([]);
  });
  it('a named oil leaves the dish clean for a peanut list', () => {
    const d = mergeMarks(applyRecipe(recipe(['bread', 'essential'], ['olive oil', 'common']), PEANUT, 'cloud'));
    expect(d.mark).toBe('no_listed');
  });
  it('lists without peanut are unchanged (the rule is peanut only)', () => {
    expect(unspecifiedOilFinding(recipe(['vegetable oil', 'essential']), MILK, 'cloud')).toEqual([]);
    const r = { ...recipe(['rice', 'essential'], ['vegetable oil', 'essential']), ratings: { milk: { level: 'rarely' as const, why: '' }, egg: { level: 'rarely' as const, why: '' } } };
    expect(mergeMarks(applyRecipe(r, MILK, 'cloud')).mark).toBe('no_listed');
  });
  it('an explicit peanut ingredient still gives Avoid', () => {
    expect(mergeMarks(applyRecipe(recipe(['peanut oil', 'essential']), PEANUT, 'cloud')).mark).toBe('avoid');
  });
  it('a recipe the cloud was not confident about is still Ask the kitchen, not changed', () => {
    expect(applyRecipe({ ...recipe(['vegetable oil', 'essential']), confident: false }, PEANUT, 'cloud').map((f) => f.kind)).toEqual(['unplaced']);
  });
  it('the policy switch turns the rule off (undo in one line)', () => {
    const before = RATING_POLICY.unnamedOil;
    try {
      RATING_POLICY.unnamedOil = [];
      expect(unspecifiedOilFinding(recipe(['vegetable oil', 'essential']), PEANUT, 'cloud')).toEqual([]);
      expect(mergeMarks(applyRecipe(recipe(['bread', 'essential'], ['vegetable oil', 'essential']), PEANUT, 'cloud')).mark).toBe('no_listed');
    } finally { RATING_POLICY.unnamedOil = before; }
    expect(RATING_POLICY.unnamedOil).toEqual(['peanut']);
  });
});
