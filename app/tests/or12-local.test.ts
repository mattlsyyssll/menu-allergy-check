// OR12: the local text step (flag local=1). Examples are lines the device model really produced on the DEVELOPMENT photos R01 to R14
// (kit/runs/saved/real-or4-*.json, OR4-DIAGNOSIS.md). No held-out photo content.
import { describe, expect, it } from 'vitest';
import { localClean, sameDishLocal, splitFused, titleCaseCut } from '../src/localStep';
import { withLocalStep, menuToJson } from '../src/reading';
import { parseMenuJson, type MenuDish } from '../src/core/core';

const d = (name: string, ing: string[] = [], nameEnglish?: string): MenuDish => ({ name, ingredients: ing, ...(nameEnglish !== undefined ? { nameEnglish } : {}) });

describe('splitting a title fused with its description (R08, R09, R10 lines)', () => {
  it.each([
    ['Chicken Satay Grilled chicken skewers (n)', 'Chicken Satay', 'Grilled chicken skewers'],
    ['*Thai Spring Rolls Mini vegetable spring rolls (g)', '*Thai Spring Rolls', 'Mini vegetable spring rolls'],
    ['Duck Ga-prao Roasted duck stir fried with basil, onion and red chillies', 'Duck Ga-prao', 'Roasted duck stir fried with basil'],
    ['*Red Curry Beancurd Beancurd in red curry with vegetables & coconut milk', '*Red Curry Beancurd', 'Beancurd in red curry with vegetables'],
    ['Chicken Masaman Curry Chicken in masaman curry with potatoes & coconut milk. (n)', 'Chicken Masaman Curry', 'Chicken in masaman curry with potatoes'],
    ['Pork Ga-prao stir fried with sweet basil, onion and red chillies', 'Pork Ga-prao', 'stir fried with sweet basil'],
    ['CORNISH 8oz SIRLOIN Steak served with Mushrooms, Grilled Tomatoes, Onion Rings and chunky Fries', 'CORNISH 8oz SIRLOIN Steak', 'with Mushrooms'],
    ['MON SOLE grilled, w Colcannon Potatoes and Salsa Verde', 'MON SOLE grilled', 'Colcannon Potatoes'],
  ])('%s', (line, title, firstItem) => {
    const f = splitFused(d(line));
    expect(f.split).toBe(true);
    expect(f.dish.name).toBe(title);
    expect(f.dish.ingredients.some((i) => i.startsWith(firstItem.split(',')[0]))).toBe(true);
    expect(f.dish.ingredientsEnglish).toHaveLength(f.dish.ingredients.length);
  });
  it('keeps the allergen mark as an ingredient word and the old ingredients after the new ones', () => {
    const f = splitFused(d('Chicken Satay Grilled chicken skewers (n)', ['peanut sauce']));
    expect(f.dish.ingredients).toEqual(['Grilled chicken skewers', '(n)', 'peanut sauce']);
  });
  it('the English name follows when it equals the fused name', () => {
    const f = splitFused(d('Chicken Satay Grilled chicken skewers (n)', [], 'Chicken Satay Grilled chicken skewers (n)'));
    expect(f.dish.nameEnglish).toBe('Chicken Satay');
  });
  it.each([
    'Mofongo con Octopus y Ensalada (Ajillo o Salsa)',
    'Pechuga de Pollo al Ajillo (Criolla ó a la Plancha)',
    'Taco con Carnes, Jueyes, Camarones o Langosta',
    'Yellow Curry with rice (Porkchop, Beef, Chicken)',
    'Arepas Rellenas de Pulpo, Carrucho ó Camarones',
    'Grilled Chicken Salad with lemon dressing and croutons',
    'Pad Thai', 'Fish & Chips', 'Set Menu 12', '紅燒豬軟骨飯', 'Mac & Cheese - Large',
  ])('leaves an ordinary title alone: %s', (line) => {
    const f = splitFused(d(line));
    expect(f.dish).toEqual(d(line));
    expect(f.split || f.priceStripped).toBe(false);
  });
  it('a dash or a colon after a short title splits; the description becomes ingredients', () => {
    const f = splitFused(d('Hot & Sour Soup - spicy broth with tofu, bamboo shoots and mushrooms'));
    expect(f.dish.name).toBe('Hot & Sour Soup');
    expect(f.dish.ingredients[0]).toBe('spicy broth with tofu');
    expect(splitFused(d('紅燒豬軟骨飯：豬軟骨、白飯、青菜、醬汁')).dish.name).toBe('紅燒豬軟骨飯');
  });
  it('a price ends the name; a price in the middle splits title and description', () => {
    expect(splitFused(d('Pad Thai 12.50')).dish.name).toBe('Pad Thai');
    expect(splitFused(d('Pad Thai $12')).dish.name).toBe('Pad Thai');
    expect(splitFused(d('Pad Thai 12.50 Rice noodles, egg, tofu')).dish).toMatchObject({ name: 'Pad Thai', ingredients: ['Rice noodles', 'egg', 'tofu'] });
    expect(splitFused(d('Pad Thai 12.50 Rice noodles, egg, tofu')).price).toBe('12.50');
    expect(splitFused(d('Combo 12')).dish.name).toBe('Combo 12');
  });
  it('titleCaseCut needs a lowercase run of 3 words and never fires on "with"', () => {
    expect(titleCaseCut('Chicken Satay Grilled chicken skewers (n)')).toBeDefined();
    expect(titleCaseCut('Pad Thai Noodles with chicken and egg and sauce')).toBeUndefined();
    expect(titleCaseCut('Grilled Chicken Salad with lemon dressing')).toBeUndefined();
  });
});

describe('de-duplication', () => {
  it('equal after normalising, or ratio >= 0.9, and same price when both have one', () => {
    expect(sameDishLocal({ name: 'Sausage Roll' }, { name: 'sausage  roll' })).toBe(true);
    expect(sameDishLocal({ name: 'Crème brûlée aux zestes' }, { name: 'Creme brulee aux zeste' })).toBe(true);
    expect(sameDishLocal({ name: 'Sausage Roll', price: '4.50' }, { name: 'Sausage Roll', price: '5.50' })).toBe(false);
    expect(sameDishLocal({ name: 'Sausage Roll', price: '4.50' }, { name: 'Sausage Roll' })).toBe(true);
    expect(sameDishLocal({ name: 'Pad Thai' }, { name: 'Pad See Ew' })).toBe(false);
  });
  it('R07 repeats: "Sausage Roll" three times becomes one; the first position and the longer name win', () => {
    const m = localClean({ language: 'en', dishes: [d('Sausage Roll'), d('Sausage & Chips'), d('Sausage Roll'), d('Sausage & Chips'), d('Sausage  Roll '), d('Sausage and Chips with beans')] });
    expect(m.menu.dishes.map((x) => x.name.replace(/\s+/g, ' ').trim())).toEqual(['Sausage Roll', 'Sausage & Chips', 'Sausage and Chips with beans']);
    expect(m.menu.dishes.filter((x) => /sausage roll/i.test(x.name))).toHaveLength(1);
    expect(m.stats.deduped).toBeGreaterThanOrEqual(3);
  });
  it('the same name at two prices stays twice (small and large)', () => {
    const m = localClean({ language: 'en', dishes: [d('House Salad 6.50'), d('House Salad 9.50'), d('House Salad 6.50')] });
    expect(m.menu.dishes).toHaveLength(2);
  });
  it('a copy without ingredients takes them from the other copy', () => {
    const m = localClean({ language: 'en', dishes: [d('Pad Thai'), d('Pad Thai', ['egg'])] });
    expect(m.menu.dishes).toHaveLength(1);
    expect(m.menu.dishes[0].ingredients).toEqual(['egg']);
  });
});

describe('headings', () => {
  it('drops a heading-shaped line without ingredients; keeps one that has words under it', () => {
    const m = localClean({ language: 'en', dishes: [d('Starters'), d('Soup of the day'), d('小吃与甜品'), d('Desserts', ['cake', 'ice cream']), d('Specials:'), d('Pad Thai')] });
    expect(m.menu.dishes.map((x) => x.name)).toEqual(['Soup of the day', 'Desserts', 'Pad Thai']);
    expect(m.stats.headings).toBe(3);
  });
  it('never returns an empty menu', () => {
    const m = localClean({ language: 'en', dishes: [d('Starters'), d('Desserts')] });
    expect(m.menu.dishes).toHaveLength(2);
  });
});

describe('the wrapper', () => {
  const raw = JSON.stringify({ language: 'en', dishes: [{ name: 'Chicken Satay Grilled chicken skewers (n)', nameEnglish: 'Chicken Satay Grilled chicken skewers (n)', ingredients: [{ text: 'peanut sauce', english: 'peanut sauce' }] }, { name: 'Starters', ingredients: [] }] });
  it('cleans the reply and reports raw and counts; a reply that is not a menu passes unchanged', async () => {
    let seen: unknown;
    const e = withLocalStep({ readMenu: async () => raw }, (r, st) => { seen = [r, st]; });
    const out = parseMenuJson(await e.readMenu('x'));
    expect(out.dishes.map((x) => x.name)).toEqual(['Chicken Satay']);
    expect(out.dishes[0].ingredients).toContain('Grilled chicken skewers');
    expect(out.dishes[0].ingredients).toContain('peanut sauce');
    expect((seen as [string, { split: number; headings: number }])[0]).toBe(raw);
    expect((seen as [string, { split: number; headings: number }])[1]).toMatchObject({ split: 1, headings: 1 });
    expect(await withLocalStep({ readMenu: async () => 'not json' }).readMenu('x')).toBe('not json');
  });
  it('round trip through menuToJson keeps the shape the pipeline reads', () => {
    const m = localClean({ language: 'en', dishes: [d('Pad Thai', ['egg'])] }).menu;
    expect(parseMenuJson(menuToJson(m)).dishes[0].ingredients).toEqual(['egg']);
  });
});

describe('ordinary titles that the first rules split wrongly on the development replies', () => {
  it.each(['Olives Kalamata et fromage feta', 'Panna Cotta à la mousse au chocolat', 'Pistache - Fraise - Framboise', 'Grilled Eggplant 烤茄子', '30.00 - 35.00 - 40.00'])('%s', (line) => {
    expect(splitFused(d(line)).dish.name).toBe(line);
  });
});
