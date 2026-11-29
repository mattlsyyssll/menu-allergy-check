// W4: the compiled rule pack (read-only file) and the lookup order on the device: pack -> saved on this device -> shared table -> cloud model.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CLOUD_INSTRUCTION, type AllergyList, type CloudRecipe, type MenuDish } from '../src/core/core';
import { runCheck, type CloudEngine, type DeviceEngine } from '../src/pipeline';
import { CompiledPack, PACK_VERSION, RecipeCache, createRecipeCache, decodeRecipe, encodeRecipe, memoryStore, normaliseDishKey, packFromUrl, promptHash, type PackFile } from '../src/recipeCache';
import { recipeSourceLabel, recipeStepLines } from '../src/sourceLabels';

const MILK: AllergyList = { allergens: ['milk'], custom: [] };
const sample: CloudRecipe = {
  name: 'Pad Thai', confident: true,
  ingredients: [{ name: 'rice noodles', level: 'essential' }, { name: 'peanuts', level: 'common' }, { name: 'fish sauce', level: 'possible' }],
  ratings: { peanut: { level: 'usually', why: 'topped with crushed peanuts' }, milk: { level: 'rarely', why: '' }, fish: { level: 'often', why: 'fish sauce' }, egg: { level: 'unknown', why: 'varies' } },
};
async function packFile(over: Partial<PackFile> = {}, entryOver: Record<string, unknown> = {}): Promise<PackFile> {
  const hash = await promptHash();
  return { version: PACK_VERSION, format: 'menu-rule-pack', model: 'm', promptHash: hash, compiledAt: '2026-11-29T00:00:00Z', partial: false, count: 1,
    entries: [{ n: ['Pad Thai', 'ผัดไทย'], c: 'Thai', r: encodeRecipe(sample), m: 'm', p: hash, t: '2026-11-29', ...entryOver }], ...over } as PackFile;
}
const dish = (name: string, nameEnglish?: string): MenuDish => ({ name, ...(nameEnglish ? { nameEnglish } : {}), ingredients: [] });

describe('W4 pack: format', () => {
  it('encode then decode gives the same recipe (ratings with reasons kept, "rarely" kept without a reason)', () => {
    const back = decodeRecipe(encodeRecipe(sample))!;
    expect(back.ingredients).toEqual(sample.ingredients);
    expect(back.ratings?.peanut).toEqual({ level: 'usually', why: 'topped with crushed peanuts' });
    expect(back.ratings?.milk).toEqual({ level: 'rarely', why: '' });
    expect(back.ratings?.egg?.level).toBe('unknown');
    expect(back.confident).toBe(true);
  });
  it('the shipped file, if present, is valid, made with the current request words, and says whether it is partial', async () => {
    const f = path.resolve(__dirname, '../public/rules/pack-v1.json');
    if (!fs.existsSync(f)) return;
    const pack = JSON.parse(fs.readFileSync(f, 'utf8')) as PackFile;
    expect(pack.version).toBe(PACK_VERSION);
    expect(pack.format).toBe('menu-rule-pack');
    expect(pack.promptHash).toBe(await promptHash());
    expect(pack.model).toBe('gemini-3.5-flash-lite');
    expect(typeof pack.partial).toBe('boolean');
    expect(pack.count).toBe(pack.entries.length);
    for (const e of pack.entries) {
      expect(e.p).toBe(pack.promptHash); expect(e.m).toBe(pack.model); expect(e.t).toMatch(/^\d{4}-\d\d-\d\d$/);
      expect(e.n.length).toBeGreaterThan(0);
      expect(decodeRecipe(e.r)?.confident).toBe(true);
    }
    const loaded = new CompiledPack(async () => pack);
    expect((await loaded.ready())?.size).toBeGreaterThan(0);
  });
  it('the request-words hash is stable and differs for other words', async () => {
    expect(await promptHash()).toBe(await promptHash(CLOUD_INSTRUCTION));
    expect(await promptHash()).not.toBe(await promptHash(CLOUD_INSTRUCTION + ' extra'));
    expect(await promptHash()).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('W4 pack: loading is fail-safe', () => {
  it('loads and answers by the English name and by the native name, with the key normalised like the cache', async () => {
    const p = new CompiledPack(async () => packFile());
    const m = (await p.ready())!;
    expect(m.get(normaliseDishKey('PAD  thai!'))?.name).toBe('Pad Thai');
    expect(m.get(normaliseDishKey('ผัดไทย'))?.ingredients).toHaveLength(3);
  });
  it.each([
    ['a wrong version', { version: 2 }],
    ['request words that are not the current ones', { promptHash: '0000000000000000' }],
    ['a wrong format', { format: 'other' }],
  ])('%s: no pack is used', async (_n, over) => {
    const p = new CompiledPack(async () => packFile(over as Partial<PackFile>));
    expect(await p.ready()).toBeUndefined();
    expect(p.problem).not.toBe('');
  });
  it('an entry made with other request words is skipped', async () => {
    const p = new CompiledPack(async () => packFile({}, { p: 'deadbeefdeadbeef' }));
    expect((await p.ready())?.size).toBe(0);
  });
  it('a missing, unreadable or throwing file means no pack, and never throws', async () => {
    expect(await new CompiledPack(async () => { throw new Error('HTTP 404'); }).ready()).toBeUndefined();
    expect(await new CompiledPack(async () => 'not a pack').ready()).toBeUndefined();
    const f = vi.fn(async () => new Response('x', { status: 404 }));
    expect(await packFromUrl('/rules/pack-v1.json', f as unknown as typeof fetch).ready()).toBeUndefined();
  });
  it('a damaged recipe in the file is skipped, the others stay', async () => {
    const good = (await packFile()).entries[0];
    const bad = { ...good, n: ['Broken'], r: { name: 5, i: 'x', g: null } };
    const p = new CompiledPack(async () => ({ ...(await packFile()), entries: [bad, good] }));
    const m = (await p.ready())!;
    expect(m.has(normaliseDishKey('Broken'))).toBe(false);
    expect(m.has(normaliseDishKey('Pad Thai'))).toBe(true);
  });
});

describe('W4 lookup order: pack -> this device -> shared table', () => {
  const recipeB: CloudRecipe = { ...sample, name: 'Saved', ingredients: [{ name: 'saved only', level: 'essential' }] };
  it('pack answers first, then saved on this device; the shared table is asked only for what neither had', async () => {
    const store = memoryStore();
    const shared = { canRead: () => true, canWrite: () => false, get: vi.fn(async () => undefined), put: vi.fn(async () => false) };
    const cache = new RecipeCache(store, { pack: new CompiledPack(async () => packFile()), shared: shared as never });
    await cache.save(dish('Mystery Stew'), recipeB);
    const { hits, sharedAsked } = await cache.lookupFrom([dish('pad thai'), dish('Mystery Stew'), dish('Unknown Dish')]);
    expect(hits.get(0)?.from).toBe('pack');
    expect(hits.get(1)?.from).toBe('cache');
    expect(hits.has(2)).toBe(false);
    expect(sharedAsked).toBe(1);
    expect(shared.get).toHaveBeenCalledTimes(1);
    expect(shared.get).toHaveBeenCalledWith(normaliseDishKey('Unknown Dish'));
  });
  it('a pack hit overrides a saved recipe of the same key (the pack is first) and keeps the printed name', async () => {
    const cache = new RecipeCache(memoryStore(), { pack: new CompiledPack(async () => packFile()) });
    await cache.save(dish('Pad Thai'), recipeB);
    const { hits } = await cache.lookupFrom([dish('ผัดไทย')]);
    expect(hits.get(0)?.from).toBe('pack');
    expect(hits.get(0)?.recipe.name).toBe('ผัดไทย');
  });
  it('a dish is found by its English name when the printed name is not in the pack', async () => {
    const cache = new RecipeCache(memoryStore(), { pack: new CompiledPack(async () => packFile()) });
    const { hits } = await cache.lookupFrom([dish('パッタイ', 'Pad Thai')]);
    expect(hits.get(0)?.from).toBe('pack');
  });
  it('with no pack and no shared table it behaves like the old lookup', async () => {
    const cache = new RecipeCache(memoryStore());
    await cache.save(dish('Soup'), recipeB);
    const a = await cache.lookup([dish('Soup'), dish('Other')]);
    const b = (await cache.lookupFrom([dish('Soup'), dish('Other')])).hits;
    expect([...b.keys()]).toEqual([...a.keys()]);
    expect(createRecipeCache(memoryStore(), { pack: false })).toBeInstanceOf(RecipeCache);
  });
});

describe('W4 pipeline: pack hits send nothing, and the source is named', () => {
  const device: DeviceEngine = { async readMenu() { throw new Error('no photo'); } };
  function cloudOf(names: string[], seen: string[][]): CloudEngine {
    return { async recipes(p) {
      seen.push(p.dishNames);
      return JSON.stringify({ dishes: p.dishes.map((d) => ({ name: d.name, confident: true, ingredients: [{ name: 'water', level: 'essential' }], ratings: [] })) });
    } };
  }
  it('a menu whose dishes are all in the pack makes no cloud request; the marks come from the pack recipe on this device', async () => {
    const seen: string[][] = [];
    const cache = new RecipeCache(memoryStore(), { pack: new CompiledPack(async () => packFile()) });
    const st = await runCheck({ imageDataUrl: '', textMenu: { language: 'en', dishes: [dish('Pad Thai')] }, list: { allergens: ['peanut'], custom: [] }, device, cloud: cloudOf([], seen), cache, retries: 0 });
    expect(seen).toHaveLength(0);
    expect(st.cloudLog).toHaveLength(0);
    expect(st.recipeStep.fromPack).toBe(1);
    expect(st.recipeStep.lookedUp).toBe(0);
    expect(st.dishes[0].recipeFrom).toBe('pack');
    expect(st.dishes[0].decision?.mark).toBe('avoid'); // pack says peanut "usually"; the device rules turn it into Avoid for this list
    expect(recipeSourceLabel(st.dishes[0].recipeFrom)).toBe('compiled rule pack');
  });
  it('only dishes the pack lacks are sent; fewer names leave the device than without the pack', async () => {
    const withPack: string[][] = []; const without: string[][] = [];
    const menu = { language: 'en', dishes: [dish('Pad Thai'), dish('Zzyzx Surprise')] };
    const mk = (pack?: CompiledPack) => new RecipeCache(memoryStore(), { pack });
    const a = await runCheck({ imageDataUrl: '', textMenu: menu, list: MILK, device, cloud: cloudOf([], withPack), cache: mk(new CompiledPack(async () => packFile())), retries: 0 });
    const b = await runCheck({ imageDataUrl: '', textMenu: menu, list: MILK, device, cloud: cloudOf([], without), cache: mk(), retries: 0 });
    expect(withPack.flat()).toEqual(['Zzyzx Surprise']);
    expect(without.flat()).toEqual(['Pad Thai', 'Zzyzx Surprise']);
    expect(a.recipeStep.fromPack).toBe(1);
    expect(a.dishes[1].recipeFrom).toBe('cloud');
  });
  it('the same pack recipe gives the same mark as a fresh lookup of that recipe would (the pack is data, the rules are the same)', async () => {
    const reply = JSON.stringify({ dishes: [{ name: 'Pad Thai', confident: true, ingredients: sample.ingredients, ratings: Object.entries(sample.ratings!).map(([allergen, r]) => ({ allergen, rating: r.level, why: r.why })) }] });
    const live: CloudEngine = { async recipes() { return reply; } };
    for (const list of [{ allergens: ['peanut'], custom: [] }, { allergens: ['fish', 'egg'], custom: [] }, MILK] as AllergyList[]) {
      const a = await runCheck({ imageDataUrl: '', textMenu: { language: 'en', dishes: [dish('Pad Thai')] }, list, device, cloud: live, retries: 0 });
      const b = await runCheck({ imageDataUrl: '', textMenu: { language: 'en', dishes: [dish('Pad Thai')] }, list, device, cache: new RecipeCache(memoryStore(), { pack: new CompiledPack(async () => packFile()) }), retries: 0 });
      expect(b.dishes[0].decision?.mark).toBe(a.dishes[0].decision?.mark);
    }
  });
  it('receipt counts: pack and saved-on-device dishes are named separately; no dish name is in them', () => {
    const lines = recipeStepLines({ fromCache: 2, fromPack: 3, lookedUp: 1, sharedAsked: 1, fromShared: 0, sharedWritten: 1 });
    expect(lines.join(' ')).toContain('3 dishes from the compiled rule pack');
    expect(lines.join(' ')).toContain('2 dishes from the cache on this device');
    expect(lines.join(' ')).toContain('1 dish name asked of the shared public table');
    expect(lines.join(' ')).toContain('1 new dish recipe added');
  });
  it('the four source names are the ones the brief fixes', () => {
    expect(['pack', 'cache', 'shared', 'cloud'].map((k) => recipeSourceLabel(k as 'pack'))).toEqual(['compiled rule pack', 'saved on this device', 'shared public table', 'looked up now']);
  });
});
