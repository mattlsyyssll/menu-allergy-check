// OR7a: the public recipe cache. A dish name -> typical recipe table kept on the device (IndexedDB) after a cloud lookup.
// What it holds: only the public recipe the cloud model returned for a dish name (ingredients with levels, the allergen ratings
// with their reasons). It never holds the allergy list, the photo, the typed menu text, or anything the kitchen staff said:
// `publicRecipe` copies a fixed set of fields, and `save` takes a dish name and a recipe, nothing else.
// A later check of a menu that has the same dish (same name after normalising) reads the recipe here and does not send that
// dish name to the cloud again. The label is still decided on the device, from the parent's own list, every time.
//
// W4: the lookup order for a dish is  compiled rule pack (read-only file shipped with the app, nothing leaves the device)
//   -> this device's saved recipes -> the shared public table (Cloud Firestore, src/sharedRules.ts) -> the cloud model.
// The pack and the shared table hold the same kind of record as the device cache (a public recipe for a dish name). They never
// hold anything about a person. `RecipeCache.lookupFrom` says which source answered each dish.

import type { AllergenId } from './core/allergens';
import { CLOUD_INSTRUCTION, type AllergenRating, type CloudRecipe, type MenuDish, type RatingLevel, type RecipeLevel } from './core/core';
import type { SharedRules } from './sharedRules';

export const CACHE_DB = 'menu-check-public-recipes';
export const CACHE_STORE = 'recipes';
/** A cached recipe older than this is ignored (and replaced by the next lookup). */
export const CACHE_TTL_MS = 90 * 24 * 3600 * 1000;
/** At most this many dishes are kept; the oldest go first. */
export const CACHE_MAX = 600;

export interface StoredRecipe { key: string; recipe: CloudRecipe; at: number; model?: string }

/** Where a saved recipe for a dish came from. 'cache' = saved on this device. */
export type RecipeSource = 'pack' | 'cache' | 'shared';
export interface SourcedRecipe { recipe: CloudRecipe; from: RecipeSource }

export interface RecipeStore {
  get(key: string): Promise<StoredRecipe | undefined>;
  put(entry: StoredRecipe): Promise<void>;
  all(): Promise<StoredRecipe[]>;
  remove(keys: string[]): Promise<void>;
  clear(): Promise<void>;
  /** Close the database connection (before the database is deleted). */
  close?(): void;
}

/** The key of a dish: lower case, accents and width folded, no punctuation or spacing. "Pad Thai!" and "pad  thai" are one key. */
export function normaliseDishKey(name: string): string {
  return (name ?? '').normalize('NFKC').normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Copy of a recipe with only the public fields. Anything else on the object is dropped. */
export function publicRecipe(r: CloudRecipe): CloudRecipe {
  const out: CloudRecipe = {
    name: String(r.name),
    confident: r.confident === true,
    ingredients: (r.ingredients ?? []).map((i) => ({ name: String(i.name), level: i.level as RecipeLevel })),
  };
  if (r.ratings) {
    const ratings: Partial<Record<AllergenId, AllergenRating>> = {};
    for (const [id, v] of Object.entries(r.ratings)) {
      if (v) ratings[id as AllergenId] = { level: v.level as RatingLevel, why: String(v.why ?? '') };
    }
    out.ratings = ratings;
  }
  return out;
}

export class RecipeCache {
  /** Set when the store failed (for example private browsing without IndexedDB): the cache then acts as empty. */
  unavailable = false;
  constructor(private store: RecipeStore, private opts: { ttlMs?: number; max?: number; now?: () => number; pack?: CompiledPack; shared?: SharedRules } = {}) {}
  private now() { return (this.opts.now ?? Date.now)(); }

  /** Cached recipes for these dishes, by index in `dishes`. A dish is a hit by its printed name or its English name. */
  async lookup(dishes: MenuDish[]): Promise<Map<number, CloudRecipe>> {
    const hits = new Map<number, CloudRecipe>();
    const ttl = this.opts.ttlMs ?? CACHE_TTL_MS;
    for (let i = 0; i < dishes.length; i++) {
      const d = dishes[i];
      for (const n of [d.name, d.nameEnglish]) {
        const key = normaliseDishKey(n ?? '');
        if (!key) continue;
        let e: StoredRecipe | undefined;
        try { e = await this.store.get(key); } catch { this.unavailable = true; return hits; }
        if (e && e.recipe?.confident && this.now() - e.at <= ttl) { hits.set(i, { ...publicRecipe(e.recipe), name: d.name }); break; }
      }
    }
    return hits;
  }

  /**
   * W4: recipes for these dishes from every saved source, in this order for each dish: compiled rule pack, this device's saved
   * recipes, the shared public table. `sharedAsked` = how many dish keys were asked of the shared table (the only one of the three
   * that sends anything: the normalised dish name, no list, no photo). A dish that none has is absent from `hits`.
   */
  async lookupFrom(dishes: MenuDish[]): Promise<{ hits: Map<number, SourcedRecipe>; sharedAsked: number }> {
    const hits = new Map<number, SourcedRecipe>();
    const keysOf = (d: MenuDish) => [d.name, d.nameEnglish].map((n) => normaliseDishKey(n ?? '')).filter(Boolean);
    const pack = this.opts.pack ? await this.opts.pack.ready() : undefined;
    if (pack) {
      dishes.forEach((d, i) => {
        for (const k of keysOf(d)) { const r = pack.get(k); if (r) { hits.set(i, { recipe: { ...r, name: d.name }, from: 'pack' }); break; } }
      });
    }
    const rest = dishes.map((d, i) => ({ d, i })).filter((x) => !hits.has(x.i));
    const local = await this.lookup(rest.map((x) => x.d));
    local.forEach((recipe, j) => hits.set(rest[j].i, { recipe, from: 'cache' }));
    let sharedAsked = 0;
    const shared = this.opts.shared;
    if (shared?.canRead()) {
      const miss = rest.filter((_, j) => !local.has(j));
      const found = await Promise.all(miss.map(async ({ d }) => {
        for (const k of keysOf(d)) { sharedAsked++; const r = await shared.get(k); if (r) return r; }
        return undefined;
      }));
      found.forEach((r, j) => { if (r) hits.set(miss[j].i, { recipe: { ...r, name: miss[j].d.name }, from: 'shared' }); });
    }
    return { hits, sharedAsked };
  }

  /** Keep a confident recipe under the dish's printed name and its English name. Errors are swallowed: a cache must never break a check. */
  async save(dish: MenuDish, recipe: CloudRecipe, model?: string): Promise<void | { sharedWritten: number }> {
    if (!recipe.confident) return;
    const entry = (key: string): StoredRecipe => ({ key, recipe: publicRecipe(recipe), at: this.now(), ...(model ? { model } : {}) });
    try {
      for (const n of [dish.name, dish.nameEnglish]) {
        const key = normaliseDishKey(n ?? '');
        if (key) await this.store.put(entry(key));
      }
      await this.trim();
    } catch { this.unavailable = true; }
    // A fresh cloud recipe is also offered to the shared public table (create only; the table refuses a key that exists).
    // Returns nothing when there is no shared table, so the device-only behaviour is the old one.
    let sharedWritten = 0;
    const shared = this.opts.shared;
    if (!shared) return;
    if (shared.canWrite()) {
      for (const n of [dish.name, dish.nameEnglish]) {
        const key = normaliseDishKey(n ?? '');
        if (key && await shared.put(key, publicRecipe(recipe), model)) sharedWritten++;
      }
    }
    return { sharedWritten };
  }

  private async trim(): Promise<void> {
    const max = this.opts.max ?? CACHE_MAX;
    const all = await this.store.all();
    if (all.length <= max) return;
    all.sort((a, b) => a.at - b.at);
    await this.store.remove(all.slice(0, all.length - max).map((e) => e.key));
  }

  async count(): Promise<number> { try { return (await this.store.all()).length; } catch { this.unavailable = true; return 0; } }
  async clear(): Promise<void> { try { await this.store.clear(); } catch { this.unavailable = true; } }
  close(): void { try { this.store.close?.(); } catch { /* nothing to close */ } }
}

/** A cache in memory only (tests, and browsers with no IndexedDB). */
export function memoryStore(): RecipeStore {
  const m = new Map<string, StoredRecipe>();
  return {
    async get(k) { const e = m.get(k); return e ? structuredClone(e) : undefined; },
    async put(e) { m.set(e.key, structuredClone(e)); },
    async all() { return [...m.values()].map((e) => structuredClone(e)); },
    async remove(keys) { keys.forEach((k) => m.delete(k)); },
    async clear() { m.clear(); },
  };
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
}

/** The IndexedDB store. Opens the database on first use. */
export function idbStore(idb: IDBFactory | null = typeof indexedDB === 'undefined' ? null : indexedDB): RecipeStore {
  let opened: Promise<IDBDatabase> | undefined;
  const open = () => {
    if (!idb) return Promise.reject(new Error('no IndexedDB in this browser'));
    return (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const r = idb.open(CACHE_DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(CACHE_STORE, { keyPath: 'key' }); };
      r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); resolve(r.result); };
      r.onerror = () => reject(r.error);
    }));
  };
  const tx = async (mode: IDBTransactionMode) => (await open()).transaction(CACHE_STORE, mode).objectStore(CACHE_STORE);
  return {
    async get(k) { return (await req((await tx('readonly')).get(k))) as StoredRecipe | undefined; },
    async put(e) { await req((await tx('readwrite')).put(e)); },
    async all() { return (await req((await tx('readonly')).getAll())) as StoredRecipe[]; },
    async remove(keys) { const s = await tx('readwrite'); for (const k of keys) await req(s.delete(k)); },
    async clear() { await req((await tx('readwrite')).clear()); },
    close() { void opened?.then((db) => db.close(), () => undefined); opened = undefined; },
  };
}

/** Erase the whole database (used by "Erase everything saved on this device"). */
export async function deleteRecipeDatabase(idb: IDBFactory | null = typeof indexedDB === 'undefined' ? null : indexedDB): Promise<void> {
  if (!idb) return;
  await new Promise<void>((resolve) => {
    const r = idb.deleteDatabase(CACHE_DB);
    r.onsuccess = () => resolve();
    r.onerror = () => resolve();
    r.onblocked = () => resolve();
  });
}

// ---------- W4: the compiled public rule pack ----------
// A static, versioned file (public/rules/pack-v1.json) made by scripts/compile-pack.ts: for about two thousand common dishes, the
// recipe and the 19 allergen ratings that the cloud model returned for the app's own recipe request (same model, same instruction text).
// It is read-only and ships with the app. A dish found here is never sent anywhere. The mark is still decided on the device, from the
// parent's list, by the same fixed rules as for a fresh lookup.

export const PACK_VERSION = 1;
export const PACK_PATH = 'rules/pack-v1.json';
/** The pack file refuses to load when it holds more than this many entries or a recipe bigger than the caps below (a damaged file is ignored). */
const PACK_MAX_ENTRIES = 6000;

/** SHA-256 (first 16 hex characters) of the words the app sends to the cloud model. A pack or shared entry made with other words is not used. */
export async function promptHash(text: string = CLOUD_INSTRUCTION): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const subtle = (globalThis as { crypto?: { subtle?: SubtleCrypto } }).crypto?.subtle;
  if (subtle) {
    const d = new Uint8Array(await subtle.digest('SHA-256', bytes));
    return [...d].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
  }
  let h = 2166136261; // no WebCrypto: FNV-1a, enough to tell two instruction texts apart
  for (const b of bytes) { h ^= b; h = Math.imul(h, 16777619) >>> 0; }
  return 'fnv' + h.toString(16).padStart(8, '0');
}

const LEVEL_CODE: Record<RecipeLevel, 'e' | 'c' | 'p'> = { essential: 'e', common: 'c', possible: 'p' };
const CODE_LEVEL: Record<string, RecipeLevel> = { e: 'essential', c: 'common', p: 'possible' };
const RATING_CODE: Record<RatingLevel, 'u' | 'o' | 'r' | 'k'> = { usually: 'u', often: 'o', rarely: 'r', unknown: 'k' };
const CODE_RATING: Record<string, RatingLevel> = { u: 'usually', o: 'often', r: 'rarely', k: 'unknown' };

/** A recipe in the pack's short form: ingredients as [name, level code]; ratings as "r" (rarely, no reason kept) or [level code, reason]. */
export interface PackRecipe { name: string; i: [string, 'e' | 'c' | 'p'][]; g: Record<string, 'r' | ['u' | 'o' | 'k', string]> }
export interface PackEntry {
  /** The dish names this entry answers to (printed name and English name). */
  n: string[];
  /** Cuisine group of the public list the name came from. */
  c?: string;
  r: PackRecipe;
  /** Model that made the recipe, hash of the instruction text it was asked with, and the date. */
  m: string; p: string; t: string;
}
export interface PackFile {
  version: number; format: 'menu-rule-pack'; model: string; promptHash: string; compiledAt: string;
  /** True when the compile stopped early (a quota error); the file holds only the dishes finished. */
  partial: boolean; count: number; entries: PackEntry[];
}

export function encodeRecipe(r: CloudRecipe): PackRecipe {
  const p = publicRecipe(r);
  const g: PackRecipe['g'] = {};
  for (const [id, v] of Object.entries(p.ratings ?? {})) {
    if (!v) continue;
    g[id] = v.level === 'rarely' ? 'r' : [RATING_CODE[v.level] as 'u' | 'o' | 'k', v.why.slice(0, 160)];
  }
  return { name: p.name, i: p.ingredients.map((x) => [x.name, LEVEL_CODE[x.level]]), g };
}

export function decodeRecipe(p: PackRecipe): CloudRecipe | undefined {
  if (!p || typeof p.name !== 'string' || !Array.isArray(p.i) || !p.g || typeof p.g !== 'object') return undefined;
  if (p.i.length > 80) return undefined;
  const ratings: Partial<Record<AllergenId, AllergenRating>> = {};
  for (const [id, v] of Object.entries(p.g)) {
    if (v === 'r') ratings[id as AllergenId] = { level: 'rarely', why: '' };
    else if (Array.isArray(v) && CODE_RATING[v[0]]) ratings[id as AllergenId] = { level: CODE_RATING[v[0]], why: String(v[1] ?? '').slice(0, 160) };
  }
  const ingredients = p.i.flatMap((x) => (Array.isArray(x) && typeof x[0] === 'string' && CODE_LEVEL[x[1]]) ? [{ name: x[0].slice(0, 60), level: CODE_LEVEL[x[1]] }] : []);
  return { name: p.name.slice(0, 100), confident: true, ingredients, ratings };
}

/** The pack on the device: loaded once, kept in memory, keyed like the cache. Any problem (no file, wrong version, other instruction text) = no pack. */
export class CompiledPack {
  private loading?: Promise<Map<string, CloudRecipe> | undefined>;
  /** Number of dishes with an entry, once loaded. */
  size = 0;
  /** Why no pack is in use (for the receipt and the tests); empty when it is. */
  problem = '';
  constructor(private load: () => Promise<unknown>) {}
  ready(): Promise<Map<string, CloudRecipe> | undefined> { return (this.loading ??= this.build()); }
  private async build(): Promise<Map<string, CloudRecipe> | undefined> {
    try {
      const f = (await this.load()) as PackFile | undefined;
      if (!f || f.version !== PACK_VERSION || f.format !== 'menu-rule-pack' || !Array.isArray(f.entries)) { this.problem = 'not a rule pack of this version'; return undefined; }
      if (f.entries.length > PACK_MAX_ENTRIES) { this.problem = 'pack too large'; return undefined; }
      const want = await promptHash();
      if (f.promptHash !== want) { this.problem = 'pack was made with other request words'; return undefined; }
      const m = new Map<string, CloudRecipe>();
      for (const e of f.entries) {
        if (!e || e.p !== want || !Array.isArray(e.n)) continue;
        const r = decodeRecipe(e.r);
        if (!r) continue;
        for (const n of e.n) { const k = normaliseDishKey(String(n)); if (k && !m.has(k)) m.set(k, r); }
      }
      this.size = f.entries.length;
      return m;
    } catch (e) { this.problem = `could not load (${(e as Error).message ?? e})`; return undefined; }
  }
}

/** The pack file from the app's own address. A slow or missing file is not an error: the app then works without the pack. */
export function packFromUrl(url: string, fetchFn: typeof fetch | undefined = typeof fetch === 'undefined' ? undefined : fetch, timeoutMs = 8000): CompiledPack {
  return new CompiledPack(async () => {
    if (!fetchFn) throw new Error('no fetch');
    const ctl = typeof AbortController === 'undefined' ? undefined : new AbortController();
    const t = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : undefined;
    try {
      const r = await fetchFn(url, ctl ? { signal: ctl.signal } : undefined);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } finally { if (t) clearTimeout(t); }
  });
}

/** The cache the app uses: device store + compiled pack + (optional) shared public table. */
export function createRecipeCache(store: RecipeStore, opts: { pack?: CompiledPack | false; shared?: SharedRules } = {}): RecipeCache {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const pack = opts.pack === false ? undefined : (opts.pack ?? packFromUrl(`${base}${PACK_PATH}`));
  return new RecipeCache(store, { pack, shared: opts.shared });
}
