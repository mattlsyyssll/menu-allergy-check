// OR7a item 3: the public recipe cache. Dish name -> recipe, on the device. Never the list, photo, typed text or staff answers.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CACHE_DB, CACHE_TTL_MS, RecipeCache, deleteRecipeDatabase, idbStore, memoryStore, normaliseDishKey, publicRecipe } from '../src/recipeCache';
import { runCheck, type CloudEngine, type DeviceEngine } from '../src/pipeline';
import { parseMenuText } from '../src/menuText';
import { buildCloudPayload, type AllergyList, type CloudRecipe, type MenuDish } from '../src/core/core';
import { KitchenLog } from '../src/kitchen';

const NO_PHOTO: DeviceEngine = { async readMenu() { throw new Error('no photo'); } };
const PEANUT: AllergyList = { allergens: ['peanut'], custom: ['dragonfruit'] };
const recipeOf = (name: string, extra: Partial<CloudRecipe> = {}): CloudRecipe => ({
  name, confident: true, ingredients: [{ name: 'peanuts', level: 'common' }], ratings: { peanut: { level: 'often', why: 'garnish' } }, ...extra });
const replyFor = (names: string[]) => JSON.stringify({ dishes: names.map((n) => ({ name: n, confident: true,
  ingredients: [{ name: 'peanuts', level: 'common' }], ratings: [{ allergen: 'peanut', rating: 'often', why: 'garnish' }, { allergen: 'milk', rating: 'rarely', why: '' }] })) });
function engine() {
  const calls: { prompt: string; names: string[] }[] = [];
  const cloud: CloudEngine = { async recipes(p) { calls.push({ prompt: p.prompt, names: p.dishes.map((d) => d.name) }); return replyFor(p.dishes.map((d) => d.name)); } };
  return { cloud, calls };
}

describe('normaliseDishKey', () => {
  it('folds case, spacing, accents, punctuation and width', () => {
    expect(normaliseDishKey('Pad  Thai!')).toBe(normaliseDishKey('pad thai'));
    expect(normaliseDishKey('Crème Brûlée')).toBe(normaliseDishKey('creme brulee'));
    expect(normaliseDishKey('ＰＡＤ　ＴＨＡＩ')).toBe(normaliseDishKey('Pad Thai'));
    expect(normaliseDishKey('宫保鸡丁')).toBe('宫保鸡丁');
    expect(normaliseDishKey('!!!')).toBe('');
  });
});

describe('RecipeCache (memory store)', () => {
  it('a saved recipe is a hit for the same dish under another spelling, and comes back under the new printed name', async () => {
    const c = new RecipeCache(memoryStore());
    await c.save({ name: 'Pad Thai', ingredients: [] }, recipeOf('Pad Thai'), 'gemini-x');
    const hits = await c.lookup([{ name: 'Green Curry', ingredients: [] }, { name: 'PAD  THAI.', ingredients: [] }]);
    expect([...hits.keys()]).toEqual([1]);
    expect(hits.get(1)!.name).toBe('PAD  THAI.');
    expect(hits.get(1)!.ratings!.peanut!.level).toBe('often');
  });
  it('is found by the English name too', async () => {
    const c = new RecipeCache(memoryStore());
    await c.save({ name: '宫保鸡丁', nameEnglish: 'Kung Pao Chicken', ingredients: [] }, recipeOf('宫保鸡丁'));
    expect((await c.lookup([{ name: 'Kung Pao Chicken', ingredients: [] }])).size).toBe(1);
    expect((await c.lookup([{ name: '宫保鸡丁', ingredients: [] }])).size).toBe(1);
  });
  it('does not keep a recipe the cloud was not confident about', async () => {
    const c = new RecipeCache(memoryStore());
    await c.save({ name: 'Mystery', ingredients: [] }, recipeOf('Mystery', { confident: false }));
    expect(await c.count()).toBe(0);
  });
  it('ignores a recipe older than the time limit', async () => {
    let t = 1_000_000;
    const c = new RecipeCache(memoryStore(), { now: () => t });
    await c.save({ name: 'Pad Thai', ingredients: [] }, recipeOf('Pad Thai'));
    t += CACHE_TTL_MS - 1;
    expect((await c.lookup([{ name: 'Pad Thai', ingredients: [] }])).size).toBe(1);
    t += 2;
    expect((await c.lookup([{ name: 'Pad Thai', ingredients: [] }])).size).toBe(0);
  });
  it('keeps at most `max` dishes, oldest first out', async () => {
    let t = 0;
    const c = new RecipeCache(memoryStore(), { max: 3, now: () => ++t });
    for (const n of ['aaa', 'bbb', 'ccc', 'ddd', 'eee']) await c.save({ name: n, ingredients: [] }, recipeOf(n));
    expect(await c.count()).toBe(3);
    expect((await c.lookup([{ name: 'aaa', ingredients: [] }])).size).toBe(0);
    expect((await c.lookup([{ name: 'eee', ingredients: [] }])).size).toBe(1);
  });
  it('clear erases everything', async () => {
    const c = new RecipeCache(memoryStore());
    await c.save({ name: 'Pad Thai', ingredients: [] }, recipeOf('Pad Thai'));
    await c.clear();
    expect(await c.count()).toBe(0);
  });
  it('a failing store is a miss, never an error', async () => {
    const bad = { ...memoryStore(), get: async () => { throw new Error('boom'); }, put: async () => { throw new Error('boom'); }, all: async () => { throw new Error('boom'); } };
    const c = new RecipeCache(bad);
    await expect(c.save({ name: 'x', ingredients: [] }, recipeOf('x'))).resolves.toBeUndefined();
    expect((await c.lookup([{ name: 'x', ingredients: [] }])).size).toBe(0);
    expect(c.unavailable).toBe(true);
  });
  it('publicRecipe copies a fixed set of fields: anything else on the object is dropped', () => {
    const dirty = { ...recipeOf('Pad Thai'), list: ['peanut'], photo: 'data:image/jpeg;base64,AAAA', staff: 'contains' } as unknown as CloudRecipe;
    const clean = JSON.stringify(publicRecipe(dirty));
    expect(clean).not.toMatch(/photo|staff|"list"|data:image/);
  });
});

describe('RecipeCache (IndexedDB store)', () => {
  it('saves, reads back, survives a new cache object on the same database, and clears', async () => {
    const idb = new IDBFactory();
    const a = new RecipeCache(idbStore(idb));
    await a.save({ name: 'Pad Thai', ingredients: [] }, recipeOf('Pad Thai'));
    const b = new RecipeCache(idbStore(idb));
    expect((await b.lookup([{ name: 'pad thai', ingredients: [] }])).size).toBe(1);
    expect(await b.count()).toBe(1);
    await b.clear();
    expect(await a.count()).toBe(0);
  });
  it('deleteRecipeDatabase removes the database', async () => {
    const idb = new IDBFactory();
    const c = new RecipeCache(idbStore(idb));
    await c.save({ name: 'Pad Thai', ingredients: [] }, recipeOf('Pad Thai'));
    c.close();
    await new Promise((r) => setTimeout(r, 10));
    await deleteRecipeDatabase(idb);
    const names = (await idb.databases()).map((d) => d.name);
    expect(names).not.toContain(CACHE_DB);
  });
  it('with no IndexedDB in the browser the store fails and the cache acts as empty', async () => {
    const c = new RecipeCache(idbStore(null));
    await c.save({ name: 'x', ingredients: [] }, recipeOf('x'));
    expect((await c.lookup([{ name: 'x', ingredients: [] }])).size).toBe(0);
  });
});

describe('the pipeline with the cache', () => {
  const run = (text: string, cache: RecipeCache | undefined, cloud: CloudEngine | undefined, list = PEANUT) =>
    runCheck({ imageDataUrl: '', textMenu: parseMenuText(text), list, device: NO_PHOTO, cloud, cache, recipeModel: 'gemini-x' });

  it('first menu: looked up now, saved; second menu with the same dishes: from cache, no cloud request at all', async () => {
    const cache = new RecipeCache(memoryStore());
    const { cloud, calls } = engine();
    const first = await run('Pad Thai\nGreen Curry', cache, cloud);
    expect(calls).toHaveLength(1);
    expect(first.dishes.map((d) => d.recipeFrom)).toEqual(['cloud', 'cloud']);
    expect(first.recipeStep).toEqual({ fromCache: 0, lookedUp: 2, answeredBy: 'cloud' });
    expect(await cache.count()).toBe(2);
    const second = await run('green curry\npad thai', cache, cloud);
    expect(calls).toHaveLength(1);
    expect(second.cloudLog).toEqual([]);
    expect(second.dishes.map((d) => d.recipeFrom)).toEqual(['cache', 'cache']);
    expect(second.recipeStep).toEqual({ fromCache: 2, lookedUp: 0, answeredBy: null });
  });
  it('a mixed menu sends only the dishes the cache does not have; the request is the normal payload of those names', async () => {
    const cache = new RecipeCache(memoryStore());
    const { cloud, calls } = engine();
    await run('Pad Thai', cache, cloud);
    const s = await run('Pad Thai\nTom Yum\nSatay', cache, cloud);
    expect(calls).toHaveLength(2);
    expect(calls[1].names).toEqual(['Tom Yum', 'Satay']);
    expect(calls[1].prompt).toBe(buildCloudPayload([{ name: 'Tom Yum' }, { name: 'Satay' }]).prompt);
    expect(s.dishes.map((d) => d.recipeFrom)).toEqual(['cache', 'cloud', 'cloud']);
    expect(s.recipeStep).toEqual({ fromCache: 1, lookedUp: 2, answeredBy: 'cloud' });
  });
  it('a cached recipe gives the same label as a fresh one, from the parent\'s own list', async () => {
    const cache = new RecipeCache(memoryStore());
    const { cloud } = engine();
    const fresh = await run('Pad Thai', cache, cloud);
    const cached = await run('Pad Thai', cache, cloud);
    expect(cached.dishes[0].decision?.mark).toBe(fresh.dishes[0].decision?.mark);
    expect(cached.dishes[0].decision?.mark).toBe('ask');
    // A different list reads the same cached recipe and gets its own label.
    const other = await run('Pad Thai', cache, cloud, { allergens: ['milk'], custom: [] });
    expect(other.dishes[0].recipeFrom).toBe('cache');
    expect(other.dishes[0].decision?.mark).toBe('no_listed');
  });
  it('the cache works with no cloud at all (offline): cached dishes get their recipe, the others Ask the kitchen', async () => {
    const cache = new RecipeCache(memoryStore());
    await run('Pad Thai', cache, engine().cloud);
    const s = await run('Pad Thai\nTom Yum', cache, undefined);
    expect(s.dishes[0].recipeFrom).toBe('cache');
    expect(s.dishes[0].decision?.mark).toBe('ask');
    expect(s.dishes[1].recipeFrom).toBeUndefined();
    expect(s.dishes[1].decision?.mark).toBe('ask');
    expect(s.cloudLog).toEqual([]);
  });
  it('cache off (undefined): every dish goes to the cloud every time, as before', async () => {
    const { cloud, calls } = engine();
    await run('Pad Thai', undefined, cloud);
    await run('Pad Thai', undefined, cloud);
    expect(calls).toHaveLength(2);
  });
  it('a failed cloud lookup stores nothing and still marks the uncached dishes Ask the kitchen', async () => {
    const cache = new RecipeCache(memoryStore());
    const failing: CloudEngine = { async recipes() { throw new Error('down'); } };
    const s = await runCheck({ imageDataUrl: '', textMenu: parseMenuText('Pad Thai'), list: PEANUT, device: NO_PHOTO, cloud: failing, cache, retries: 0 });
    expect(s.dishes[0].decision?.mark).toBe('ask');
    expect(await cache.count()).toBe(0);
  });
  it('the cache holds only the public recipe: after a run with a private list, a kitchen answer and a photo, nothing of them is stored', async () => {
    const store = memoryStore();
    const cache = new RecipeCache(store);
    const { cloud } = engine();
    const photoDevice: DeviceEngine = { async readMenu() { return JSON.stringify({ language: 'en', dishes: [{ name: 'Pad Thai', nameEnglish: 'Pad Thai', ingredients: [{ text: 'dragonfruit', english: 'dragonfruit' }] }] }); } };
    const s = await runCheck({ imageDataUrl: 'data:image/jpeg;base64,SECRETPHOTOBYTES', list: PEANUT, device: photoDevice, cloud, cache });
    new KitchenLog().set('x', 'contains');
    const dump = JSON.stringify(await store.all());
    expect(dump).not.toMatch(/dragonfruit|SECRETPHOTOBYTES|data:image|staff|contains the allergen/i);
    expect(dump).toMatch(/peanuts/); // the public recipe itself is there
    expect(s.dishes[0].recipeFrom).toBe('cloud');
  });
  it('the photo route also fills and uses the cache', async () => {
    const cache = new RecipeCache(memoryStore());
    const { cloud, calls } = engine();
    const photoDevice: DeviceEngine = { async readMenu() { return JSON.stringify({ language: 'en', dishes: [
      { name: 'Pad Thai', nameEnglish: 'Pad Thai', ingredients: [] }, { name: 'Green Curry', nameEnglish: 'Green Curry', ingredients: [] }, { name: 'Satay', nameEnglish: 'Satay', ingredients: [] }] }); } };
    await runCheck({ imageDataUrl: 'data:image/jpeg;base64,AAAA', list: PEANUT, device: photoDevice, cloud, cache });
    const again = await runCheck({ imageDataUrl: 'data:image/jpeg;base64,AAAA', list: PEANUT, device: photoDevice, cloud, cache });
    expect(calls).toHaveLength(1);
    expect(again.dishes.every((d) => d.recipeFrom === 'cache')).toBe(true);
  });
});

describe('source rules for the cache', () => {
  it('recipeCache.ts imports no model or Firebase code and takes no list, photo or staff answer', () => {
    const src = readFileSync(new URL('../src/recipeCache.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/from 'firebase|from '\.\/ai'|from '\.\/kitchen'|AllergyList|imageDataUrl/);
  });
  it('"Erase everything" clears the cache and deletes its database (main.ts)', () => {
    const src = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/recipeCache\.clear\(\)\.then\(\(\) => \{ recipeCache\.close\(\); return deleteRecipeDatabase\(\); \}\)/);
  });
});
