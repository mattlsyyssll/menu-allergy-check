import { describe, expect, it } from 'vitest';
import { groupReasons } from '../src/reasonView';
import type { Finding } from '../src/core/core';

const f = (allergen: string, kind: Finding['kind'], reason: string): Finding => ({ mark: 'avoid', kind, allergen, reason, source: 'cloud' } as Finding);

describe('one line per allergen on a dish card', () => {
  it('Pad Thai: three allergens, nine reasons -> three lines, strongest first, rest folded', () => {
    const g = groupReasons([
      f('Peanut', 'hidden', 'Peanut may be hidden: pad thai is usually topped with crushed peanuts.'),
      f('Fish', 'hidden', 'Fish may be hidden: pad thai sauce contains fish sauce.'),
      f('Crustaceans', 'hidden', 'Crustaceans may be hidden: pad thai often has dried shrimp.'),
      f('Peanut', 'rated', 'Peanut: this dish usually contains it (Crushed peanuts are a standard garnish).'),
      f('Fish', 'rated', 'Fish: this dish usually contains it (Fish sauce is fundamental to pad thai sauce).'),
      f('Fish', 'typical', 'Fish: fish sauce is an essential part of a typical recipe for this dish.'),
      f('Crustaceans', 'typical', 'Crustaceans: shrimp is commonly in this dish (a typical recipe, not the menu).'),
      f('Peanut', 'typical', 'Peanut: peanut is an essential part of a typical recipe for this dish.'),
    ]);
    expect(g.map((x) => x.allergen)).toEqual(['Peanut', 'Fish', 'Crustaceans']);
    expect(g[0].main).toMatch(/^Peanut: peanut is an essential part/);
    expect(g[0].more).toHaveLength(2);
    expect(g.reduce((n, x) => n + 1 + x.more.length, 0)).toBe(8); // nothing dropped
  });
  it('a printed ingredient wins over a hint; findings without an allergen stay separate; exact repeats collapse', () => {
    const g = groupReasons([
      f('Milk', 'hidden', 'Milk may be hidden: x.'),
      f('Milk', 'listed', 'Milk is listed on the menu ("cream" in the ingredients).'),
      f('', 'unplaced', 'A.'),
      f('', 'unplaced', 'B.'),
      f('Milk', 'hidden', 'Milk may be hidden: x.'),
    ]);
    expect(g).toHaveLength(3);
    expect(g[0].main).toMatch(/listed on the menu/);
    expect(g[0].more).toEqual(['Milk may be hidden: x.']);
  });
  it('an Avoid-level reason leads over an Ask-level one of a stronger kind', () => {
    const ask = { ...f('Crustaceans', 'typical', 'Crustaceans may be hidden: some fish sauce blends contain shrimp.'), mark: 'ask' } as Finding;
    const avoid = f('Crustaceans', 'typical', 'Crustaceans: shrimp is commonly in this dish (a typical recipe, not the menu).');
    expect(groupReasons([ask, avoid])[0].main).toMatch(/shrimp is commonly/);
  });
  it('same level and kind: the plain statement leads over the hint', () => {
    const a = { ...f('Crustaceans', 'typical', 'Crustaceans may be hidden: fish sauce blends (found in a typical recipe: fish sauce).'), mark: 'ask' } as Finding;
    const b = { ...f('Crustaceans', 'typical', 'Crustaceans: shrimp is commonly in this dish (a typical recipe, not the menu).'), mark: 'ask' } as Finding;
    expect(groupReasons([a, b])[0].main).toMatch(/^Crustaceans: shrimp/);
  });
});
