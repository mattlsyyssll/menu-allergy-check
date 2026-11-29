// OR10: the text for the other parent. Pure builder; the share sheet and the clipboard are the page's job (tests/or10-page.test.ts).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runCheck } from '../src/pipeline';
import { recorded, recordedEngines } from '../src/recorded';
import { KitchenLog, kitchenTopics } from '../src/kitchen';
import { HANDOVER_LABEL, HANDOVER_MAX_DISHES, handoverDishes, handoverMethod, handoverText } from '../src/handover';
import { allergenName } from '../src/core/core';
import { ALLERGENS } from '../src/core/allergens';
import { cardText } from '../src/card';

const LIST = { allergens: [...recorded.list.allergens, 'egg' as const], custom: ['kiwi'] };
async function run() {
  const { device, cloud } = recordedEngines(recorded);
  return runCheck({ imageDataUrl: recorded.image, list: recorded.list, device, cloud });
}

describe('handover text', () => {
  it('holds the dishes to ask about, the questions in the menu language and the parent language, staff answers, then the card', async () => {
    const s = await run();
    const log = new KitchenLog();
    const tofu = s.dishes.find((d) => d.dish.name === '臭豆腐')!;
    for (const t of kitchenTopics(tofu.dish, tofu.decision, tofu.recipe, recorded.list)) log.set(t.key, 'not_used');
    const dishes = handoverDishes(s.dishes, recorded.list, 'zh', 'en', log);
    const card = { childName: 'Ana', list: recorded.list, menuLang: 'zh' as const, parentLang: 'en' as const, flagged: dishes.map((d) => d.name) };
    const text = handoverText({ childName: 'Ana', restaurant: 'Night Market', dishes, card });
    expect(text.split('\n')[0]).toBe('Allergy check for Ana at Night Market');
    expect(text).toContain('Dishes to ask about:');
    expect(text).toContain('- 臭豆腐: Ask the kitchen');
    expect(text).toContain('- 豆花: Avoid');
    expect(text).toContain('Ask (中文): “臭豆腐”的酱汁或腌料里有什么？请告诉我里面有没有花生。');
    expect(text).toMatch(/Ask \(English\): What is in the sauce or marinade of "臭豆腐"\? Please tell me if it contains peanuts\./);
    expect(text).toMatch(/Staff said \(recorded by the parent, not checked by the app\): The sauce or marinade, peanut: staff say it is not used/);
    expect(text).toContain('--- The waiter card ---');
    expect(text).toContain(cardText(card).trimEnd());
    expect(dishes.some((d) => d.name === '滷肉飯')).toBe(false); // a "No listed allergen found" dish is not listed
  });

  it('with one language there is one question line per question', async () => {
    const s = await run();
    const dishes = handoverDishes(s.dishes, recorded.list, 'en', 'en', new KitchenLog());
    const text = handoverText({ childName: 'Ana', restaurant: '', dishes, card: { childName: 'Ana', list: recorded.list, menuLang: 'en', parentLang: 'en', flagged: [] } });
    expect(text.split('\n')[0]).toBe('Allergy check for Ana');
    expect(text.match(/Ask \(/g)?.length).toBe(dishes.reduce((n, d) => n + d.questions.length, 0));
    expect(text).not.toMatch(/Ask \(English\).*\n\s+Ask \(English\)/);
  });

  it('says so when no dish needs a question', () => {
    const text = handoverText({ childName: 'Ana', restaurant: '', dishes: [], card: { childName: 'Ana', list: recorded.list, menuLang: 'en', parentLang: 'en', flagged: [] } });
    expect(text).toMatch(/No dish was marked "Ask the kitchen" or "Avoid"/);
    expect(text).toContain('--- The waiter card ---');
  });

  it('names an allergen outside the card only if the dish raised a question about it (the list part is the card\'s own)', async () => {
    const s = await run();
    const dishes = handoverDishes(s.dishes, recorded.list, 'en', 'en', new KitchenLog());
    const card = { childName: 'Ana', list: recorded.list, menuLang: 'en' as const, parentLang: 'en' as const, flagged: dishes.map((d) => d.name) };
    const text = handoverText({ childName: 'Ana', restaurant: '', dishes, card });
    const before = text.slice(0, text.indexOf('--- The waiter card ---'));
    const cardPart = text.slice(text.indexOf('--- The waiter card ---'));
    const names = ALLERGENS.map((a) => allergenName('en', a.id).toLowerCase());
    const onList = new Set(recorded.list.allergens.map((id) => allergenName('en', id).toLowerCase()));
    // every allergen name before the card is on the saved list (and so also on the card)
    for (const n of names) if (before.toLowerCase().includes(n) && !onList.has(n)) throw new Error(`${n} appears in the questions but is not on the list`);
    for (const n of onList) expect(cardPart.toLowerCase()).toContain(n);
    // an allergen that is not on the list is in neither part (the extra list in this file has egg and kiwi; the run used the recorded list)
    expect(text.toLowerCase()).not.toContain('kiwi');
    expect(LIST.custom).toEqual(['kiwi']);
  });

  it('caps the dishes written out', () => {
    const many = Array.from({ length: HANDOVER_MAX_DISHES + 5 }, (_, i) => ({ name: `Dish ${i}`, markLabel: 'Ask the kitchen', questions: [], staff: [] }));
    const text = handoverText({ childName: 'Ana', restaurant: '', dishes: many, card: { childName: 'Ana', list: recorded.list, menuLang: 'en', parentLang: 'en', flagged: [] } });
    expect(text).toContain(`- Dish ${HANDOVER_MAX_DISHES - 1}:`);
    expect(text).not.toContain(`- Dish ${HANDOVER_MAX_DISHES}:`);
    expect(text).toContain('... and 5 more dishes.');
  });
});

describe('share or copy', () => {
  it('Web Share where the browser has it, the clipboard where it does not', () => {
    expect(handoverMethod({ share: () => Promise.resolve() })).toBe('share');
    expect(handoverMethod({})).toBe('copy');
    expect(handoverMethod({ share: undefined })).toBe('copy');
    expect(HANDOVER_LABEL.share).toBe('Send to the other parent');
    expect(HANDOVER_LABEL.copy).toBe('Copy for the other parent');
  });
  it('the module has no network code', () => {
    const src = readFileSync('src/handover.ts', 'utf8');
    expect(src).not.toMatch(/from '\.\/(ai|pipeline-cloud)'|firebase|fetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
  });
});
