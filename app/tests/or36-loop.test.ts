// OR36: the follow-up loop, the round counter, the staff stamp and the end-of-visit summary (logic only; the page is in or36-page.test.ts).
import { describe, expect, it } from 'vitest';
import type { AllergyList, CloudRecipe, Decision, MenuDish } from '../src/core/core';
import { KitchenLog, kitchenTopics, nextQuestion, roundOf, settles, staffStatus } from '../src/kitchen';
import { STAFF_STAMP, markStamp, summaryDishes } from '../src/summary';
import { handoverDishes, handoverText } from '../src/handover';
import type { DishResult } from '../src/pipeline';
import { applyRecipe, firstPass, mergeMarks } from '../src/core/core';
const decideDish = (d: MenuDish, l: AllergyList, r: CloudRecipe | undefined) => mergeMarks([...firstPass(d, l), ...applyRecipe(r, l, 'cloud', d)]);

const LIST: AllergyList = { allergens: ['peanut', 'milk', 'egg'], custom: [] };
const DISH: MenuDish = { name: 'Pad Thai', ingredients: [] };
const RECIPE: CloudRecipe = {
  name: 'Pad Thai', confident: true, ingredients: [],
  ratings: {
    peanut: { level: 'usually', why: 'the sauce usually has peanut' },
    milk: { level: 'often', why: 'a topping of cream' },
    egg: { level: 'often', why: 'the batter has egg' },
  },
} as unknown as CloudRecipe;

function result(): DishResult {
  const decision = decideDish(DISH, LIST, RECIPE) as Decision;
  return { dish: DISH, decision, recipe: RECIPE, state: 'done' } as unknown as DishResult;
}
const topics = () => { const r = result(); return kitchenTopics(r.dish, r.decision, r.recipe, LIST); };

describe('the next question', () => {
  it('has 3 topics for the test dish', () => { expect(topics()).toHaveLength(3); });
  it('before any answer, the next question is the strongest topic and the round is 0 of 3', () => {
    const t = topics(); const log = new KitchenLog();
    expect(nextQuestion(t, log)?.topic.key).toBe(t[0].key);
    expect(roundOf(t, log).text).toBe('Asked 0 of 3');
  });
  it('a "contains" answer that leaves another topic open moves to the next topic', () => {
    const t = topics(); const log = new KitchenLog();
    log.set(t[0].key, 'contains');
    const n = nextQuestion(t, log)!;
    expect(n.topic.key).toBe(t[1].key); expect(n.again).toBe(false);
    expect(roundOf(t, log).text).toBe('Asked 1 of 3');
  });
  it('"cannot confirm" is not settled: with nothing fresh left, the same question is asked again', () => {
    const t = topics(); const log = new KitchenLog();
    t.forEach((x) => log.set(x.key, 'not_used'));
    expect(nextQuestion(t, log)).toBeNull();
    log.set(t[1].key, 'cannot_confirm'); // replaces "not used"
    const n = nextQuestion(t, log)!;
    expect(n.topic.key).toBe(t[1].key); expect(n.again).toBe(true);
    expect(roundOf(t, log).text).toBe('Asked 3 of 3');
    expect(settles('cannot_confirm')).toBe(false); expect(settles('not_used')).toBe(true); expect(settles('contains')).toBe(true);
  });
  it('a fresh question comes before an again question', () => {
    const t = topics(); const log = new KitchenLog();
    log.set(t[0].key, 'cannot_confirm');
    expect(nextQuestion(t, log)?.topic.key).toBe(t[1].key);
  });
  it('the staff status never says safe and takes the strictest answer', () => {
    const t = topics(); const log = new KitchenLog();
    expect(staffStatus(t, log)).toBe('not_asked');
    t.forEach((x) => log.set(x.key, 'not_used'));
    expect(staffStatus(t, log)).toBe('none_of_list');
    log.set(t[2].key, 'cannot_confirm'); expect(staffStatus(t, log)).toBe('cannot_confirm');
    log.set(t[0].key, 'contains'); expect(staffStatus(t, log)).toBe('contains');
    log.clear(); log.set(t[0].key, 'not_used'); expect(staffStatus(t, log)).toBe('partly');
    for (const s of Object.values(STAFF_STAMP)) expect(s.label).not.toMatch(/\bsafe\b/i);
  });
});

describe('an answer can never lower a label (new path)', () => {
  it('the mark and the mark stamp are identical after every possible answer on every topic, through the follow-up path', () => {
    const before = result();
    const markBefore = before.decision!.mark;
    const log = new KitchenLog();
    const t = topics();
    for (const a of ['not_used', 'contains', 'cannot_confirm'] as const) {
      t.forEach((x) => log.set(x.key, a)); // sets or toggles; either way a recorded state
      const after = result();
      expect(after.decision!.mark).toBe(markBefore);
      const dishes = summaryDishes([after], LIST, 'en', 'en', log);
      expect(dishes).toHaveLength(1);
      expect(dishes[0].markStamp).toEqual(markStamp(markBefore as 'ask' | 'avoid'));
    }
  });
  it('an Avoid dish keeps the Avoid stamp when the staff say none of the list', () => {
    const avoid = { dish: { name: 'Peanut noodles', ingredients: ['peanut sauce'] }, decision: decideDish({ name: 'Peanut noodles', ingredients: ['peanut sauce'] }, { allergens: ['peanut'], custom: [] }, undefined) as Decision, state: 'done' } as unknown as DishResult;
    expect(avoid.decision!.mark).toBe('avoid');
    const list: AllergyList = { allergens: ['peanut'], custom: [] };
    const log = new KitchenLog();
    kitchenTopics(avoid.dish, avoid.decision, undefined, list).forEach((x) => log.set(x.key, 'not_used'));
    const s = summaryDishes([avoid], list, 'en', 'en', log)[0];
    expect(s.markStamp.label).toBe('Avoid');
    expect(s.staffStamp.label).toBe('Staff confirmed: none of your list');
  });
});

describe('the summary', () => {
  it('lists only Avoid and Ask dishes, with question, answer and round; the next question is the one still open', () => {
    const t = topics(); const log = new KitchenLog();
    log.set(t[0].key, 'contains');
    const clear: DishResult = { dish: { name: 'Plain rice', ingredients: [] }, decision: { mark: 'no_listed', findings: [] } as unknown as Decision, state: 'done' } as unknown as DishResult;
    const s = summaryDishes([clear, result()], LIST, 'en', 'zh', log);
    expect(s.map((d) => d.name)).toEqual(['Pad Thai']);
    expect(s[0].round).toBe('Asked 1 of 3');
    expect(s[0].asked).toHaveLength(1);
    expect(s[0].asked[0].question).toMatch(/^What /);
    expect(s[0].asked[0].parentQuestion).toMatch(/什么/);
    expect(s[0].asked[0].answer).toBe('Contains it');
    expect(s[0].staffStamp.label).toBe('Staff: contains');
    expect(s[0].next?.question).toMatch(/^What /);
  });
  it('the handover text carries the round count after an answer', () => {
    const t = topics(); const log = new KitchenLog();
    log.set(t[0].key, 'not_used');
    const dishes = handoverDishes([result()], LIST, 'en', 'en', log);
    expect(dishes[0].round).toBe('Asked 1 of 3');
    const txt = handoverText({ childName: 'Ana', restaurant: '', dishes, card: { childName: 'Ana', list: LIST, menuLang: 'en', parentLang: 'en', flagged: ['Pad Thai'], kitchenLines: [] } as never });
    expect(txt).toContain('Asked 1 of 3 questions.');
  });
});
