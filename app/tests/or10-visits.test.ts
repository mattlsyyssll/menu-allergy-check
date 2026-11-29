// OR10: saved visits on this device. Build from a run, save, open, erase, the "Last time" lookup (display only), and what a visit may hold.
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { runCheck } from '../src/pipeline';
import { recorded, recordedEngines } from '../src/recorded';
import { KitchenLog, kitchenTopics } from '../src/kitchen';
import {
  VISIT_DB, VISIT_MAX, VisitBook, buildVisit, deleteVisitDatabase, idbVisitStore, lastTimeFor, lastTimeLine, memoryVisitStore, strictestAnswer, visitDishLines, visitTitle,
  type SavedVisit,
} from '../src/visits';

const LIST = recorded.list;
async function recordedRun() {
  const { device, cloud } = recordedEngines(recorded);
  return runCheck({ imageDataUrl: recorded.image, list: LIST, device, cloud });
}
const dish = (s: Awaited<ReturnType<typeof recordedRun>>, n: string) => s.dishes.find((d) => d.dish.name === n)!;
function answerAll(s: Awaited<ReturnType<typeof recordedRun>>, name: string, a: 'contains' | 'not_used' | 'cannot_confirm', log: KitchenLog) {
  const r = dish(s, name);
  for (const t of kitchenTopics(r.dish, r.decision, r.recipe, LIST)) log.set(t.key, a);
}
const visit = (over: Partial<SavedVisit> & { id: string }): SavedVisit => ({
  savedAt: '2026-11-20T12:00:00.000Z', date: '2026-11-20', restaurant: 'Lotus Kitchen', menuLang: 'zh', listId: 'p1',
  dishes: [{ name: 'Pad Thai', mark: 'ask', answers: [{ topic: 'sauce', answer: 'not_used' }] }], ...over,
});

describe('building a visit from a run', () => {
  it('keeps restaurant, date, language, every checked dish with its mark, and the staff answers by topic', async () => {
    const s = await recordedRun();
    const log = new KitchenLog();
    answerAll(s, '臭豆腐', 'not_used', log);
    const v = buildVisit({ id: 'v1', restaurant: '  Night Market  ', menuLang: 'zh', listId: 'p1', results: s.dishes, list: LIST, log, now: new Date(2026, 10, 20, 9, 0) });
    expect(v.restaurant).toBe('Night Market');
    expect(v.date).toBe('2026-11-20');
    expect(v.menuLang).toBe('zh');
    expect(v.dishes).toHaveLength(s.dishes.filter((d) => d.decision).length);
    const tofu = v.dishes.find((d) => d.name === '臭豆腐')!;
    expect(tofu.mark).toBe('ask');
    expect(tofu.answers).toEqual([{ topic: 'sauce', answer: 'not_used' }]);
    expect(v.dishes.find((d) => d.name === '豆花')!.mark).toBe('avoid');
    expect(v.dishes.find((d) => d.name === '滷肉飯')!.answers).toEqual([]);
  });

  it('never copies the allergy list: only the list id; no allergen name, no custom word, no allergen id on an answer', async () => {
    const s = await recordedRun();
    const log = new KitchenLog();
    answerAll(s, '臭豆腐', 'contains', log);
    answerAll(s, '豆花', 'cannot_confirm', log);
    const list = { allergens: LIST.allergens, custom: ['zzcustomword'] };
    const v = buildVisit({ id: 'v1', restaurant: 'Zebra Bistro', menuLang: 'zh', listId: 'p7', results: s.dishes, list, log });
    expect(v.listId).toBe('p7');
    // dish names are printed on the menu (one is "Peanut Drizzled Ice Cream"); every other field must carry nothing from the list
    const json = JSON.stringify({ ...v, dishes: v.dishes.map((d) => ({ ...d, name: '', nameEnglish: '' })) });
    expect(json).not.toMatch(/peanut|花生|zzcustomword|allergens|custom/i);
    expect(Object.keys(v).sort()).toEqual(['date', 'dishes', 'id', 'listId', 'menuLang', 'restaurant', 'savedAt']);
    for (const d of v.dishes) for (const a of d.answers) expect(Object.keys(a).sort()).toEqual(['answer', 'topic']);
  });
});

describe('strictest answer and the saved-visit lines', () => {
  it('contains beats cannot confirm beats not used; none gives null; there is no "safe"', () => {
    expect(strictestAnswer([{ topic: 'sauce', answer: 'not_used' }, { topic: 'stock', answer: 'contains' }])).toBe('contains');
    expect(strictestAnswer([{ topic: 'sauce', answer: 'not_used' }, { topic: 'stock', answer: 'cannot_confirm' }])).toBe('cannot_confirm');
    expect(strictestAnswer([{ topic: 'sauce', answer: 'not_used' }])).toBe('not_used');
    expect(strictestAnswer([])).toBeNull();
  });
  it('the title and the read-only lines are plain words', () => {
    const v = visit({ id: 'a' });
    expect(visitTitle(v)).toBe('Lotus Kitchen, 2026-11-20: 1 dish, 1 with a kitchen answer');
    expect(visitTitle(visit({ id: 'b', restaurant: '' }))).toMatch(/^Restaurant not named, /);
    expect(visitDishLines(v.dishes[0])).toEqual(['The sauce or marinade: staff say it is not used']);
  });
});

describe('"Last time" lookup (display only)', () => {
  const visits = [
    visit({ id: 'old', savedAt: '2026-10-01T10:00:00.000Z', date: '2026-10-01', restaurant: 'Lotus Kitchen', dishes: [{ name: 'Pad Thai', mark: 'ask', answers: [{ topic: 'sauce', answer: 'contains' }] }] }),
    visit({ id: 'new', savedAt: '2026-11-20T10:00:00.000Z', date: '2026-11-20', restaurant: 'Lotus Kitchen', dishes: [{ name: 'Pad Thai', mark: 'ask', answers: [{ topic: 'sauce', answer: 'not_used' }] }, { name: 'Satay', mark: 'ask', answers: [] }] }),
    visit({ id: 'other', savedAt: '2026-11-22T10:00:00.000Z', date: '2026-11-22', restaurant: 'Blue Door', dishes: [{ name: 'Pad Thai', mark: 'ask', answers: [{ topic: 'stock', answer: 'cannot_confirm' }] }] }),
  ];
  it('a named restaurant matches only that restaurant, and the newest visit wins', () => {
    expect(lastTimeFor(visits, { name: 'pad  THAI!' }, 'lotus kitchen')).toEqual({ restaurant: 'Lotus Kitchen', date: '2026-11-20', answer: 'not_used' });
    expect(lastTimeFor(visits, { name: 'Pad Thai' }, 'Blue Door')).toEqual({ restaurant: 'Blue Door', date: '2026-11-22', answer: 'cannot_confirm' });
    expect(lastTimeFor(visits, { name: 'Pad Thai' }, 'Nowhere Cafe')).toBeNull();
  });
  it('with no restaurant named, any visit counts (the newest)', () => {
    expect(lastTimeFor(visits, { name: 'Pad Thai' }, '')?.restaurant).toBe('Blue Door');
  });
  it('a dish with no recorded answer at the visit has no line; the English name also matches', () => {
    expect(lastTimeFor(visits, { name: 'Satay' }, '')).toBeNull();
    expect(lastTimeFor(visits, { name: 'ผัดไทย', nameEnglish: 'Pad Thai' }, 'Lotus Kitchen')?.answer).toBe('not_used');
    expect(lastTimeFor([], { name: 'Pad Thai' }, '')).toBeNull();
    expect(lastTimeFor(visits, { name: '' }, '')).toBeNull();
  });
  it('the line names place and date and says the mark is unchanged', () => {
    const line = lastTimeLine({ restaurant: 'Lotus Kitchen', date: '2026-11-20', answer: 'not_used' });
    expect(line).toBe('Last time (Lotus Kitchen, 2026-11-20): the kitchen said it is not used. Your note from then, not checked by the app; the mark above is unchanged.');
    expect(lastTimeLine({ restaurant: '', date: '2026-11-20', answer: 'contains' })).toMatch(/^Last time \(a saved visit, 2026-11-20\): the kitchen said it contains/);
  });
  it('the lookup is a pure read: it changes neither the visits nor any mark', async () => {
    const before = JSON.stringify(visits);
    const s = await recordedRun();
    const marks = s.dishes.map((d) => d.decision?.mark);
    for (const d of s.dishes) lastTimeFor(visits, d.dish, '');
    expect(JSON.stringify(visits)).toBe(before);
    expect(s.dishes.map((d) => d.decision?.mark)).toEqual(marks);
    // and a second run (a new check) gets the same marks with a visit book full of answers
    const again = await recordedRun();
    expect(again.dishes.map((d) => d.decision?.mark)).toEqual(marks);
  });
});

describe('the visit book', () => {
  it('save, list newest first, open one, delete one, erase all', async () => {
    const book = new VisitBook(memoryVisitStore());
    expect(await book.save(visit({ id: 'a', savedAt: '2026-11-01T00:00:00.000Z' }))).toBe(true);
    await book.save(visit({ id: 'b', savedAt: '2026-11-05T00:00:00.000Z' }));
    expect((await book.list()).map((v) => v.id)).toEqual(['b', 'a']);
    await book.save(visit({ id: 'a', savedAt: '2026-11-01T00:00:00.000Z', restaurant: 'Changed' })); // the same id replaces
    const listed = await book.list();
    expect(listed).toHaveLength(2);
    expect(listed.find((v) => v.id === 'a')!.restaurant).toBe('Changed');
    await book.remove('b');
    expect((await book.list()).map((v) => v.id)).toEqual(['a']);
    await book.clear();
    expect(await book.list()).toEqual([]);
  });
  it('keeps at most VISIT_MAX visits, the oldest go first', async () => {
    const book = new VisitBook(memoryVisitStore(), 3);
    for (let i = 1; i <= 5; i++) await book.save(visit({ id: `v${i}`, savedAt: `2026-11-0${i}T00:00:00.000Z` }));
    expect((await book.list()).map((v) => v.id)).toEqual(['v5', 'v4', 'v3']);
    expect(VISIT_MAX).toBe(100);
  });
  it('a failing store makes the book act as empty and say so, never throw', async () => {
    const bad = { put: async () => { throw new Error('x'); }, all: async () => { throw new Error('x'); }, remove: async () => { throw new Error('x'); }, clear: async () => { throw new Error('x'); } };
    const book = new VisitBook(bad);
    expect(await book.save(visit({ id: 'a' }))).toBe(false);
    expect(await book.list()).toEqual([]);
    expect(book.unavailable).toBe(true);
  });
  it('IndexedDB: a visit survives a new connection; deleting the database erases it', async () => {
    const book = new VisitBook(idbVisitStore());
    await book.save(visit({ id: 'a' }));
    book.close();
    const again = new VisitBook(idbVisitStore());
    expect((await again.list()).map((v) => v.id)).toEqual(['a']);
    again.close();
    expect((await indexedDB.databases()).map((d) => d.name)).toContain(VISIT_DB);
    await deleteVisitDatabase();
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain(VISIT_DB);
    const empty = new VisitBook(idbVisitStore());
    expect(await empty.list()).toEqual([]);
    empty.close();
  });
});
