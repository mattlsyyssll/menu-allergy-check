// OR7a item 1: the typed or pasted menu route. The text is parsed on the device by plain rules; then the same recipe lookup
// (dish names only), labelling and kitchen conversation run. No photo, no model, no storage here.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { guessMenuLanguage, parseMenuText, MAX_TEXT_DISHES } from '../src/menuText';
import { runCheck, type CloudEngine, type DeviceEngine } from '../src/pipeline';
import { buildCloudPayload, type AllergyList } from '../src/core/core';
import { kitchenTopics, questionText } from '../src/kitchen';

const names = (t: string) => parseMenuText(t).dishes.map((d) => d.name);

describe('parseMenuText: what a line becomes', () => {
  it('one dish per line; blank lines skipped', () => {
    expect(names('Pad Thai\n\nGreen Curry\n  \nMango Sticky Rice')).toEqual(['Pad Thai', 'Green Curry', 'Mango Sticky Rice']);
  });
  it('removes bullets and numbers', () => {
    expect(names('1. Spring Rolls\n2) Fried Rice\n- Wonton Soup\n• Chow Mein\nA3. Egg Tart')).toEqual(['Spring Rolls', 'Fried Rice', 'Wonton Soup', 'Chow Mein', 'Egg Tart']);
  });
  it('removes prices that carry a sign, decimals or dot leaders, but keeps a number that is part of the name', () => {
    expect(names('Spring Rolls ........ 6.50\nPad Thai $14\nSoup 8.50\nChicken 65\nPizza 4 Formaggi\nLaksa  12\n宫保鸡丁 ¥38\n燒鵝 88元')).toEqual(
      ['Spring Rolls', 'Pad Thai', 'Soup', 'Chicken 65', 'Pizza 4 Formaggi', 'Laksa', '宫保鸡丁', '燒鵝']);
  });
  it('keeps a printed description as printed ingredients, so a printed peanut still counts', () => {
    const d = parseMenuText('Pad Thai - rice noodles, egg, peanuts $14\nGreen Curry: coconut milk; chicken\nSatay (grilled chicken, peanut sauce)').dishes;
    expect(d[0]).toMatchObject({ name: 'Pad Thai', ingredients: ['rice noodles', 'egg', 'peanuts'] });
    expect(d[1]).toMatchObject({ name: 'Green Curry', ingredients: ['coconut milk', 'chicken'] });
    expect(d[2]).toMatchObject({ name: 'Satay', ingredients: ['grilled chicken', 'peanut sauce'] });
  });
  it('gives a non-Latin dish its English name from "/" or a bracket', () => {
    const d = parseMenuText('宫保鸡丁 / Kung Pao Chicken\n麻婆豆腐 (Mapo Tofu)\n小籠包').dishes;
    expect(d[0]).toMatchObject({ name: '宫保鸡丁', nameEnglish: 'Kung Pao Chicken', ingredients: [] });
    expect(d[1]).toMatchObject({ name: '麻婆豆腐', nameEnglish: 'Mapo Tofu', ingredients: [] });
    expect(d[2].nameEnglish).toBeUndefined();
  });
  it('skips section headings, web addresses, phone numbers and lines with no letters, and counts them', () => {
    const p = parseMenuText('STARTERS\nDesserts:\nSpring Rolls\nwww.example.com/menu\norders@example.com\n(604) 555-1234\n----\n12.50\n小吃与甜品');
    expect(p.dishes.map((d) => d.name)).toEqual(['Spring Rolls']);
    expect(p.notes.join(' ')).toMatch(/\d+ lines were skipped/);
  });
  it('skips a paragraph and says so', () => {
    const p = parseMenuText(`Pad Thai\n${'We source every ingredient from local farms. '.repeat(5)}\nGreen Curry`);
    expect(p.dishes.map((d) => d.name)).toEqual(['Pad Thai', 'Green Curry']);
    expect(p.notes.join(' ')).toMatch(/long line was skipped/);
  });
  it('one single line of comma-separated names is one dish per name; a described single line stays one dish', () => {
    expect(names('Pad Thai, Green Curry, Mango Sticky Rice')).toEqual(['Pad Thai', 'Green Curry', 'Mango Sticky Rice']);
    expect(names('Pad Thai - rice noodles, egg, peanuts')).toEqual(['Pad Thai']);
  });
  it('drops repeats (any case), caps at 60 dishes and says so', () => {
    expect(names('Pad Thai\npad thai\nPAD THAI')).toEqual(['Pad Thai']);
    const many = Array.from({ length: 70 }, (_, i) => `Dish number ${i}x`).join('\n');
    const p = parseMenuText(many);
    expect(p.dishes).toHaveLength(MAX_TEXT_DISHES);
    expect(p.notes.join(' ')).toMatch(/first 60 dishes/);
  });
  it('empty text: no dishes and a plain note; never throws', () => {
    for (const t of ['', '   \n  ', '...', '\u0000\u0001']) {
      const p = parseMenuText(t);
      expect(p.dishes).toEqual([]);
      expect(p.notes.join(' ')).toMatch(/No dish names/);
    }
    expect(() => parseMenuText(undefined as unknown as string)).not.toThrow();
  });
  it('guesses the menu language from script or common words, and leaves it empty when unsure', () => {
    expect(guessMenuLanguage(['宫保鸡丁'])).toBe('zh');
    expect(guessMenuLanguage(['ラーメン', '餃子'])).toBe('ja');
    expect(guessMenuLanguage(['김치찌개'])).toBe('ko');
    expect(guessMenuLanguage(['ผัดไทย'])).toBe('th');
    expect(guessMenuLanguage(['Pollo con arroz', 'Queso fundido', 'Ensalada de la casa'])).toBe('es');
    expect(guessMenuLanguage(['Grilled chicken with rice', 'Fish and chips'])).toBe('en');
    expect(guessMenuLanguage(['Zxqv'])).toBe('');
  });
});

// ---------- the pipeline on typed text ----------
const NO_PHOTO: DeviceEngine = { async readMenu() { throw new Error('the photo device must never run on typed text'); } };
const REPLY = JSON.stringify({ dishes: [
  { name: 'Pad Thai', confident: true, ingredients: [{ name: 'peanuts', level: 'common' }, { name: 'fish sauce', level: 'essential' }],
    ratings: [{ allergen: 'peanut', rating: 'often', why: 'garnish' }] },
  { name: 'Green Curry', confident: true, ingredients: [{ name: 'coconut milk', level: 'essential' }], ratings: [{ allergen: 'peanut', rating: 'rarely', why: '' }] },
] });
function cloudSpy(reply = REPLY) {
  const calls: string[] = [];
  const cloud: CloudEngine = { async recipes(p) { calls.push(p.prompt); return reply; } };
  return { cloud, calls };
}
const PEANUT: AllergyList = { allergens: ['peanut'], custom: [] };

describe('typed menu through the pipeline', () => {
  it('never calls the photo device; same cloud lookup with dish names only; labels from the same rules', async () => {
    const { cloud, calls } = cloudSpy();
    const menu = parseMenuText('Pad Thai\nGreen Curry - coconut milk, chicken');
    const s = await runCheck({ imageDataUrl: '', textMenu: menu, list: PEANUT, device: NO_PHOTO, cloud });
    expect(s.stage).toBe('done');
    expect(s.input).toBe('text');
    expect(calls).toHaveLength(1);
    // The request is exactly what buildCloudPayload makes from the dish names: no list, no ingredients, no text.
    expect(calls[0]).toBe(buildCloudPayload([{ name: 'Pad Thai' }, { name: 'Green Curry' }]).prompt);
    expect(calls[0]).not.toMatch(/coconut milk|chicken|peanut allergy/i);
    const by = (n: string) => s.dishes.find((d) => d.dish.name === n)!;
    expect(by('Pad Thai').decision?.mark).toBe('ask');
    expect(by('Green Curry').decision?.mark).toBe('no_listed');
    expect(s.cloudLog).toHaveLength(1);
    expect(s.recipeStep).toEqual({ fromCache: 0, lookedUp: 2, answeredBy: 'cloud' });
  });
  it('a printed allergen in the typed description is Avoid, whatever the cloud says', async () => {
    const { cloud } = cloudSpy();
    const s = await runCheck({ imageDataUrl: '', textMenu: parseMenuText('Pad Thai - rice noodles, egg, peanuts'), list: PEANUT, device: NO_PHOTO, cloud });
    expect(s.dishes[0].decision?.mark).toBe('avoid');
  });
  it('the cloud request is the same for four different lists', async () => {
    const lists: AllergyList[] = [PEANUT, { allergens: ['milk', 'egg'], custom: ['kiwi'] }, { allergens: ['fish'], custom: [] }, { allergens: ['sesame', 'soy'], custom: ['mustard'] }];
    const bodies = new Set<string>();
    for (const list of lists) {
      const { cloud, calls } = cloudSpy();
      await runCheck({ imageDataUrl: '', textMenu: parseMenuText('Pad Thai\nGreen Curry'), list, device: NO_PHOTO, cloud });
      bodies.add(calls[0]);
    }
    expect(bodies.size).toBe(1);
  });
  it('no cloud: a dish with no printed ingredients is Ask the kitchen; a described dish with nothing listed is not cleared by a recipe', async () => {
    const s = await runCheck({ imageDataUrl: '', textMenu: parseMenuText('Pad Thai\nGreen Curry - coconut milk, chicken'), list: PEANUT, device: NO_PHOTO });
    expect(s.dishes[0].decision?.mark).toBe('ask');
    expect(s.dishes[1].decision?.mark).toBe('no_listed');
    expect(s.cloudLog).toEqual([]);
  });
  it('the kitchen conversation runs on a typed dish', async () => {
    const { cloud } = cloudSpy();
    const s = await runCheck({ imageDataUrl: '', textMenu: parseMenuText('Pad Thai'), list: PEANUT, device: NO_PHOTO, cloud });
    const r = s.dishes[0];
    const t = kitchenTopics(r.dish, r.decision, r.recipe, PEANUT);
    expect(t.length).toBeGreaterThan(0);
    expect(questionText(t[0], 'th', PEANUT)).toContain('Pad Thai');
  });
  it('an empty text is an error with a plain message, and nothing is sent', async () => {
    const { cloud, calls } = cloudSpy();
    const s = await runCheck({ imageDataUrl: '', textMenu: parseMenuText('   '), list: PEANUT, device: NO_PHOTO, cloud });
    expect(s.stage).toBe('error');
    expect(s.error).toMatch(/No dishes found in the text/);
    expect(calls).toHaveLength(0);
  });
  it('a short typed menu (1 or 2 dishes) is not treated as a short photo read', async () => {
    const { cloud } = cloudSpy();
    const s = await runCheck({ imageDataUrl: '', textMenu: parseMenuText('Pad Thai'), list: PEANUT, device: NO_PHOTO, cloud });
    expect(s.readFlags.shortRead).toBe(false);
    expect(s.warnings).toEqual([]);
  });
});

describe('source rules for the typed route', () => {
  it('menuText.ts has no network, storage or model import', () => {
    const src = readFileSync(new URL('../src/menuText.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/fetch\(|localStorage|indexedDB|firebase|LanguageModel|from '\.\/ai'/);
  });
  it('the page offers the route, labelled as a second way in, and the photo route is still there', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).toContain('id="menuText"');
    expect(html).toContain('id="runText"');
    expect(html).toMatch(/second way in/i);
    expect(html).toContain('id="photo"');
    expect(html).toContain('id="run"');
  });
});
