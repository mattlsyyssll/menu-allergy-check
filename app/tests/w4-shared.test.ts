// W4: the shared public table (Cloud Firestore), tested with a fake store, plus a check that firestore.rules says what the code expects.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { AllergyList, CloudRecipe, MenuDish } from '../src/core/core';
import { runCheck, type CloudEngine, type DeviceEngine } from '../src/pipeline';
import { RecipeCache, encodeRecipe, memoryStore, normaliseDishKey, promptHash } from '../src/recipeCache';
import { SHARED_FIELDS, SHARED_MAX_RECIPE_CHARS, SHARED_VERSION, SharedRules, type SharedDoc, type SharedStore } from '../src/sharedRules';

const PEANUT: AllergyList = { allergens: ['peanut'], custom: [] };
const dish = (name: string): MenuDish => ({ name, ingredients: [] });
const clean: CloudRecipe = { name: 'Plain rice', confident: true, ingredients: [{ name: 'rice', level: 'essential' }],
  ratings: { peanut: { level: 'rarely', why: '' } } };
const risky: CloudRecipe = { name: 'Nutty thing', confident: true, ingredients: [{ name: 'peanut sauce', level: 'common' }],
  ratings: { peanut: { level: 'often', why: 'peanut sauce' } } };

/** A fake store that behaves like the rules: create once, no update, no delete. Documents are plain objects. */
function fakeStore(opts: { fail?: 'get' | 'create' | 'hang'; docs?: Record<string, Record<string, unknown>> } = {}) {
  const docs = new Map<string, Record<string, unknown>>(Object.entries(opts.docs ?? {}));
  const calls = { get: [] as string[], create: [] as string[] };
  const store: SharedStore = {
    async get(k) {
      calls.get.push(k);
      if (opts.fail === 'hang') return new Promise(() => undefined);
      if (opts.fail === 'get') throw new Error('Firestore is not enabled');
      return docs.get(k);
    },
    async create(k, d) {
      calls.create.push(k);
      if (opts.fail === 'create') throw new Error('offline');
      if (docs.has(k)) return false; // the rules refuse a second write
      docs.set(k, { ...d, createdAt: 'server-time' });
      return true;
    },
  };
  return { store, docs, calls };
}
async function docFor(key: string, r: CloudRecipe, over: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  return { dishKey: key, name: r.name, confident: true, recipeJson: JSON.stringify(encodeRecipe(r)), model: 'm', promptHash: await promptHash(), version: SHARED_VERSION, createdAt: 'x', ...over };
}

describe('W4 shared table: write once, read back', () => {
  it('a fresh recipe is created under its key; a second write to the same key is refused and leaves the first untouched', async () => {
    const f = fakeStore();
    const t = new SharedRules(f.store);
    expect(await t.put('plainrice', clean, 'gemini-3.5-flash-lite')).toBe(true);
    expect(await t.put('plainrice', risky, 'other')).toBe(false);
    const stored = f.docs.get('plainrice')!;
    expect(JSON.parse(stored.recipeJson as string).name).toBe('Plain rice');
    expect(t.down).toBe(false);
  });
  it('the document has exactly the allowed fields, and nothing about a person', async () => {
    const f = fakeStore();
    await new SharedRules(f.store).put('plainrice', { ...clean, extra: 'my daughter has a peanut allergy' } as CloudRecipe, 'm');
    const keys = Object.keys(f.docs.get('plainrice')!).sort();
    expect(keys).toEqual([...SHARED_FIELDS].sort());
    expect(JSON.stringify(f.docs.get('plainrice'))).not.toMatch(/daughter|allerg/i);
  });
  it('a recipe the model was not confident about is not written; an oversized one is not written', async () => {
    const f = fakeStore();
    const t = new SharedRules(f.store);
    expect(await t.put('x', { ...clean, confident: false })).toBe(false);
    const why = 'y'.repeat(160);
    const huge: CloudRecipe = { ...clean, ingredients: Array.from({ length: 60 }, (_, i) => ({ name: 'ingredient number ' + 'x'.repeat(40) + i, level: 'common' as const })),
      ratings: Object.fromEntries(['peanut', 'tree_nut', 'milk', 'egg', 'wheat', 'soy', 'fish', 'crustacean', 'mollusc', 'sesame', 'celery', 'mustard', 'lupin', 'sulphites', 'buckwheat', 'kiwi', 'banana', 'peach', 'corn'].map((id) => [id, { level: 'usually' as const, why }])) };
    expect(JSON.stringify(encodeRecipe(huge)).length).toBeGreaterThan(SHARED_MAX_RECIPE_CHARS);
    expect(await t.put('huge', huge)).toBe(false);
    expect(f.calls.create).toEqual([]);
  });
  it('the write flag off means no write; the read flag off means no read', async () => {
    const f = fakeStore({ docs: { plainrice: await docFor('plainrice', clean) } });
    const noWrite = new SharedRules(f.store, { write: false });
    expect(await noWrite.put('other', clean)).toBe(false);
    expect((await noWrite.get('plainrice'))?.name).toBe('Plain rice');
    const noRead = new SharedRules(f.store, { read: false });
    expect(noRead.canRead()).toBe(false);
    expect(await noRead.get('plainrice')).toBeUndefined();
  });
});

describe('W4 shared table: a bad entry is not used', () => {
  it.each([
    ['an extra field', { owner: 'someone' }],
    ['another version', { version: 2 }],
    ['request words that are not the current ones', { promptHash: 'aaaaaaaaaaaaaaaa' }],
    ['a key that does not match', { dishKey: 'other' }],
    ['confident false', { confident: false }],
    ['a recipe text that is not a recipe', { recipeJson: '{"x":1}' }],
    ['a recipe text that is not JSON', { recipeJson: 'hello' }],
    ['an oversized recipe text', { recipeJson: ' '.repeat(SHARED_MAX_RECIPE_CHARS + 1) }],
  ])('%s: counts as no entry', async (_n, over) => {
    const f = fakeStore({ docs: { plainrice: await docFor('plainrice', clean, over) } });
    expect(await new SharedRules(f.store).get('plainrice')).toBeUndefined();
  });
  it('a good entry is read', async () => {
    const f = fakeStore({ docs: { plainrice: await docFor('plainrice', clean) } });
    const r = await new SharedRules(f.store).get('plainrice');
    expect(r?.confident).toBe(true);
    expect(r?.ingredients[0].name).toBe('rice');
  });
});

describe('W4 shared table: fail safe', () => {
  it('Firestore not enabled: the table switches itself off after the first failure and asks no more', async () => {
    const f = fakeStore({ fail: 'get' });
    const t = new SharedRules(f.store);
    expect(await t.get('a')).toBeUndefined();
    expect(t.down).toBe(true);
    expect(t.problem).toContain('not enabled');
    expect(await t.get('b')).toBeUndefined();
    expect(await t.put('b', clean)).toBe(false);
    expect(f.calls.get).toEqual(['a']);
    expect(f.calls.create).toEqual([]);
  });
  it('a store that never answers times out and switches the table off', async () => {
    const t = new SharedRules(fakeStore({ fail: 'hang' }).store, { timeoutMs: 20 });
    expect(await t.get('a')).toBeUndefined();
    expect(t.down).toBe(true);
  });
  it('a failing write does not break the check', async () => {
    const cache = new RecipeCache(memoryStore(), { shared: new SharedRules(fakeStore({ fail: 'create' }).store) });
    await expect(cache.save(dish('Plain rice'), clean)).resolves.toEqual({ sharedWritten: 0 });
  });
  it('through the whole check, an unreachable table gives exactly the marks and requests the app gave before', async () => {
    const device: DeviceEngine = { async readMenu() { throw new Error('no photo'); } };
    const run = async (cache: RecipeCache) => {
      const seen: string[][] = [];
      const cloud: CloudEngine = { async recipes(p) { seen.push(p.dishNames); return JSON.stringify({ dishes: p.dishes.map((d) => ({ name: d.name, confident: true, ingredients: [{ name: 'rice', level: 'essential' }], ratings: [{ allergen: 'peanut', rating: 'rarely', why: '' }] })) }); } };
      const st = await runCheck({ imageDataUrl: '', textMenu: { language: 'en', dishes: [dish('Plain rice'), dish('Congee')] }, list: PEANUT, device, cloud, cache, retries: 0 });
      return { seen, marks: st.dishes.map((d) => d.decision?.mark), from: st.dishes.map((d) => d.recipeFrom) };
    };
    const before = await run(new RecipeCache(memoryStore()));
    const after = await run(new RecipeCache(memoryStore(), { shared: new SharedRules(fakeStore({ fail: 'get' }).store) }));
    expect(after).toEqual(before);
  });
});

describe('W4 shared table: it can raise a mark and never clear one', () => {
  const device: DeviceEngine = { async readMenu() { throw new Error('no photo'); } };
  const cloudSaying = (r: CloudRecipe, seen: string[][]): CloudEngine => ({ async recipes(p) {
    seen.push(p.dishNames);
    return JSON.stringify({ dishes: p.dishes.map((d) => ({ name: d.name, confident: r.confident, ingredients: r.ingredients, ratings: Object.entries(r.ratings ?? {}).map(([allergen, v]) => ({ allergen, rating: v.level, why: v.why })) })) });
  } });
  const cacheWith = async (name: string, r: CloudRecipe) => new RecipeCache(memoryStore(), { shared: new SharedRules(fakeStore({ docs: { [normaliseDishKey(name)]: await docFor(normaliseDishKey(name), r) } }).store) });

  it('a shared recipe that finds peanut raises Ask the kitchen with no cloud request, and is named "shared public table"', async () => {
    const seen: string[][] = [];
    const st = await runCheck({ imageDataUrl: '', textMenu: { language: 'en', dishes: [dish('Nutty Thing')] }, list: PEANUT, device, cloud: cloudSaying(clean, seen), cache: await cacheWith('Nutty Thing', risky), retries: 0 });
    expect(seen).toHaveLength(0);
    expect(st.dishes[0].decision?.mark).toBe('ask');
    expect(st.dishes[0].recipeFrom).toBe('shared');
    expect(st.recipeStep.fromShared).toBe(1);
    expect(st.recipeStep.sharedAsked).toBe(1);
  });
  it('a shared recipe that says clean is NOT used on its own: the dish is looked up fresh, and the fresh answer decides', async () => {
    const seen: string[][] = [];
    const st = await runCheck({ imageDataUrl: '', textMenu: { language: 'en', dishes: [dish('Nutty Thing')] }, list: PEANUT, device, cloud: cloudSaying(risky, seen), cache: await cacheWith('Nutty Thing', clean), retries: 0 });
    expect(seen).toEqual([['Nutty Thing']]);
    expect(st.dishes[0].decision?.mark).toBe('ask');   // the fresh lookup found peanut sauce; the bad shared entry did not hide it
    expect(st.dishes[0].recipeFrom).toBe('cloud');
  });
  it('shared says clean and the cloud step is off: the dish is Ask the kitchen, never No listed allergen found', async () => {
    const st = await runCheck({ imageDataUrl: '', textMenu: { language: 'en', dishes: [dish('Nutty Thing')] }, list: PEANUT, device, cache: await cacheWith('Nutty Thing', clean), retries: 0 });
    expect(st.dishes[0].decision?.mark).toBe('ask');
  });
  it('shared says clean and the fresh lookup agrees: the fresh lookup gives the "no listed" mark, and the entry stays as it was', async () => {
    const seen: string[][] = [];
    const st = await runCheck({ imageDataUrl: '', textMenu: { language: 'en', dishes: [dish('Plain rice')] }, list: PEANUT, device, cloud: cloudSaying(clean, seen), cache: await cacheWith('Plain rice', clean), retries: 0 });
    expect(st.dishes[0].decision?.mark).toBe('no_listed');
    expect(st.dishes[0].recipeFrom).toBe('cloud');
  });
  it('a fresh confident lookup is offered to the table (counted in the receipt); the same dish the next time is not written again', async () => {
    const f = fakeStore();
    const cache = new RecipeCache(memoryStore(), { shared: new SharedRules(f.store) });
    const seen: string[][] = [];
    const st = await runCheck({ imageDataUrl: '', textMenu: { language: 'en', dishes: [dish('Plain rice')] }, list: PEANUT, device, cloud: cloudSaying(clean, seen), cache, retries: 0 });
    expect(st.recipeStep.sharedWritten).toBe(1);
    expect(f.docs.has('plainrice')).toBe(true);
    const again = await new SharedRules(f.store).put('plainrice', clean);
    expect(again).toBe(false);
  });
  it('the pack is first: a dish in the pack never reaches the shared table', async () => {
    const f = fakeStore();
    const hash = await promptHash();
    const { CompiledPack } = await import('../src/recipeCache');
    const pack = new CompiledPack(async () => ({ version: 1, format: 'menu-rule-pack', model: 'm', promptHash: hash, compiledAt: '', partial: false, count: 1, entries: [{ n: ['Plain rice'], r: encodeRecipe(clean), m: 'm', p: hash, t: '2026-11-29' }] }));
    const cache = new RecipeCache(memoryStore(), { pack, shared: new SharedRules(f.store) });
    const st = await runCheck({ imageDataUrl: '', textMenu: { language: 'en', dishes: [dish('Plain rice')] }, list: PEANUT, device, cache, retries: 0 });
    expect(f.calls.get).toEqual([]);
    expect(st.dishes[0].recipeFrom).toBe('pack');
  });
});

describe('W4 firestore.rules: what the rules file says matches what the code writes', () => {
  const rules = fs.readFileSync(path.resolve(__dirname, '../firestore.rules'), 'utf8');
  it('only the collection publicRecipes is open; create only; no update, no delete, no listing; the rest is closed', () => {
    expect(rules).toMatch(/match \/publicRecipes\/\{dishKey\}/);
    expect(rules).toMatch(/allow get: if true;/);
    expect(rules).toMatch(/allow list: if false;/);
    expect(rules).toMatch(/allow update, delete: if false;/);
    expect(rules).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
    expect(rules.match(/allow create/g)).toHaveLength(1);
    expect(rules).not.toMatch(/allow (write|read)[^;]*if true/);
  });
  it('the allowed and required field lists equal the fields the code writes', () => {
    const list = (re: RegExp) => [...(rules.match(re)?.[1] ?? '').matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
    expect(list(/hasOnly\(\[([^\]]*)\]\)/)).toEqual([...SHARED_FIELDS].sort());
    expect(list(/hasAll\(\[([^\]]*)\]\)/)).toEqual([...SHARED_FIELDS].sort());
  });
  it('the limits equal the code limits; the server writes the time; the version is the code version', () => {
    expect(rules).toContain(`recipeJson.size() <= ${SHARED_MAX_RECIPE_CHARS}`);
    expect(rules).toContain('dishKey.size() <= 100');
    expect(rules).toContain('createdAt == request.time');
    expect(rules).toContain(`version == ${SHARED_VERSION}`);
    expect(rules).toContain('dishKey == dishKey');
  });
});
