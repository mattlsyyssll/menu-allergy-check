// OR10: saved visits, on this device only. After a check the parent can press "Save this visit". The visit keeps: the restaurant
// name (typed by the parent, optional), the date, the menu language, each dish with its mark, and the staff answers the parent
// recorded for that dish. Later checks use it in one way: a dish already answered at a saved visit shows a "Last time" line next to
// its mark. The line never changes the mark.
//
// Privacy, by construction: this file imports no network code and no model. A visit holds the id of the allergy list it was
// made with and nothing else about the list: no allergen name, no custom word. A staff answer is stored as its topic (sauce,
// stock, ...) and the answer, without the allergen it was about. Visits live in their own IndexedDB database
// ("menu-check-saved-visits"); "Erase everything" deletes it. Nothing here is put into any cloud request.

import { MARK_LABEL, type AllergyList, type LangCode, type Mark } from './core/core';
import { ANSWER_LABEL, TOPIC_LABEL, kitchenTopics, type Answer, type KitchenLog, type Topic } from './kitchen';
import type { DishResult } from './pipeline';
import { normaliseDishKey } from './recipeCache';

export const VISIT_DB = 'menu-check-saved-visits';
export const VISIT_STORE = 'visits';
/** At most this many visits are kept; the oldest go first. */
export const VISIT_MAX = 100;

export interface VisitAnswer { topic: Topic; answer: Answer }
export interface VisitDish { name: string; nameEnglish?: string; mark: Mark; answers: VisitAnswer[] }
export interface SavedVisit {
  id: string;
  /** ISO time of saving. */
  savedAt: string;
  /** The date shown to the parent, in their own time zone, YYYY-MM-DD. */
  date: string;
  /** What the parent typed; empty when they typed nothing. */
  restaurant: string;
  menuLang: LangCode;
  /** The id of the allergy list (a profile id such as "p1"). Never the list itself. */
  listId: string;
  dishes: VisitDish[];
}

/** The staff answers the parent recorded for one dish: topic and answer only. */
export function visitAnswers(r: DishResult, list: AllergyList, log: KitchenLog): VisitAnswer[] {
  if (!r.decision || r.decision.mark === 'no_listed') return [];
  const out: VisitAnswer[] = [];
  for (const t of kitchenTopics(r.dish, r.decision, r.recipe, list)) {
    const answer = log.get(t.key);
    if (answer && !out.some((o) => o.topic === t.topic && o.answer === answer)) out.push({ topic: t.topic, answer });
  }
  return out;
}

export function localDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export interface BuildVisitInput {
  id: string;
  restaurant: string;
  menuLang: LangCode;
  listId: string;
  results: DishResult[];
  list: AllergyList;
  log: KitchenLog;
  now?: Date;
}

/** A visit from the results on screen. Dishes still being checked are left out. */
export function buildVisit(i: BuildVisitInput): SavedVisit {
  const now = i.now ?? new Date();
  const dishes: VisitDish[] = [];
  for (const r of i.results) {
    if (!r.decision) continue;
    dishes.push({
      name: r.dish.name,
      ...(r.dish.nameEnglish ? { nameEnglish: r.dish.nameEnglish } : {}),
      mark: r.decision.mark,
      answers: visitAnswers(r, i.list, i.log),
    });
  }
  return { id: i.id, savedAt: now.toISOString(), date: localDate(now), restaurant: i.restaurant.trim().slice(0, 60), menuLang: i.menuLang, listId: i.listId, dishes };
}

/** The strictest answer: "contains" over "cannot confirm" over "not used". There is no "safe". */
export function strictestAnswer(answers: VisitAnswer[]): Answer | null {
  if (answers.some((a) => a.answer === 'contains')) return 'contains';
  if (answers.some((a) => a.answer === 'cannot_confirm')) return 'cannot_confirm';
  if (answers.some((a) => a.answer === 'not_used')) return 'not_used';
  return null;
}

export interface LastTime { restaurant: string; date: string; answer: Answer }

const restaurantKey = (s: string) => normaliseDishKey(s);

/**
 * The most recent saved visit that has an answer for this dish. A dish matches by its printed name or its English name, after
 * normalising (case, accents, punctuation, width). When the parent has named the restaurant now, only visits to the same
 * restaurant count; when not, any visit counts.
 */
export function lastTimeFor(visits: SavedVisit[], dish: { name: string; nameEnglish?: string }, restaurant: string): LastTime | null {
  const want = new Set([dish.name, dish.nameEnglish ?? ''].map(normaliseDishKey).filter(Boolean));
  if (want.size === 0) return null;
  const place = restaurantKey(restaurant);
  let best: SavedVisit | null = null;
  let bestAnswer: Answer | null = null;
  for (const v of visits) {
    if (place && restaurantKey(v.restaurant) !== place) continue;
    if (best && v.savedAt <= best.savedAt) continue;
    for (const d of v.dishes) {
      const keys = [d.name, d.nameEnglish ?? ''].map(normaliseDishKey).filter(Boolean);
      if (!keys.some((k) => want.has(k))) continue;
      const a = strictestAnswer(d.answers);
      if (a) { best = v; bestAnswer = a; break; }
    }
  }
  return best && bestAnswer ? { restaurant: best.restaurant, date: best.date, answer: bestAnswer } : null;
}

const SAID: Record<Answer, string> = {
  contains: 'it contains an item you asked about',
  not_used: 'it is not used',
  cannot_confirm: 'they could not confirm',
};

/** "Last time (Lotus Kitchen, 2026-11-20): the kitchen said it is not used. ..." Shown next to the mark; the mark itself is not changed. */
export function lastTimeLine(l: LastTime): string {
  return `Last time (${l.restaurant || 'a saved visit'}, ${l.date}): the kitchen said ${SAID[l.answer]}. Your note from then, not checked by the app; the mark above is unchanged.`;
}

/** One line for the "Past visits" list. */
export function visitTitle(v: SavedVisit): string {
  const asked = v.dishes.filter((d) => d.answers.length > 0).length;
  return `${v.restaurant || 'Restaurant not named'}, ${v.date}: ${v.dishes.length} dish${v.dishes.length === 1 ? '' : 'es'}, ${asked} with a kitchen answer`;
}

/** The answers of one saved dish as plain words, for the read-only view. */
export function visitDishLines(d: VisitDish): string[] {
  return d.answers.map((a) => `${TOPIC_LABEL[a.topic]}: ${ANSWER_LABEL[a.answer].toLowerCase()}`);
}

export const visitMarkLabel = (m: Mark) => MARK_LABEL[m];

// ---------- storage ----------

export interface VisitStore {
  put(v: SavedVisit): Promise<void>;
  all(): Promise<SavedVisit[]>;
  remove(ids: string[]): Promise<void>;
  clear(): Promise<void>;
  close?(): void;
}

export function memoryVisitStore(): VisitStore {
  const m = new Map<string, SavedVisit>();
  return {
    async put(v) { m.set(v.id, structuredClone(v)); },
    async all() { return [...m.values()].map((v) => structuredClone(v)); },
    async remove(ids) { ids.forEach((k) => m.delete(k)); },
    async clear() { m.clear(); },
  };
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
}

export function idbVisitStore(idb: IDBFactory | null = typeof indexedDB === 'undefined' ? null : indexedDB): VisitStore {
  let opened: Promise<IDBDatabase> | undefined;
  const open = () => {
    if (!idb) return Promise.reject(new Error('no IndexedDB in this browser'));
    return (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const r = idb.open(VISIT_DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(VISIT_STORE, { keyPath: 'id' }); };
      r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); resolve(r.result); };
      r.onerror = () => reject(r.error);
    }));
  };
  const tx = async (mode: IDBTransactionMode) => (await open()).transaction(VISIT_STORE, mode).objectStore(VISIT_STORE);
  return {
    async put(v) { await req((await tx('readwrite')).put(v)); },
    async all() { return (await req((await tx('readonly')).getAll())) as SavedVisit[]; },
    async remove(ids) { const s = await tx('readwrite'); for (const k of ids) await req(s.delete(k)); },
    async clear() { await req((await tx('readwrite')).clear()); },
    close() { void opened?.then((db) => db.close(), () => undefined); opened = undefined; },
  };
}

/** Erase the whole visits database (used by "Erase everything saved on this device"). */
export async function deleteVisitDatabase(idb: IDBFactory | null = typeof indexedDB === 'undefined' ? null : indexedDB): Promise<void> {
  if (!idb) return;
  await new Promise<void>((resolve) => {
    const r = idb.deleteDatabase(VISIT_DB);
    r.onsuccess = () => resolve();
    r.onerror = () => resolve();
    r.onblocked = () => resolve();
  });
}

export class VisitBook {
  /** Set when the store failed (for example private browsing without IndexedDB): the book then acts as empty. */
  unavailable = false;
  constructor(private store: VisitStore, private max = VISIT_MAX) {}

  /** Saved visits, newest first. */
  async list(): Promise<SavedVisit[]> {
    try { return (await this.store.all()).sort((a, b) => (a.savedAt < b.savedAt ? 1 : a.savedAt > b.savedAt ? -1 : 0)); }
    catch { this.unavailable = true; return []; }
  }

  /** Save a visit (the same id replaces the earlier copy). Returns false when the browser would not store it. */
  async save(v: SavedVisit): Promise<boolean> {
    try {
      await this.store.put(v);
      const all = await this.store.all();
      if (all.length > this.max) {
        all.sort((a, b) => (a.savedAt < b.savedAt ? -1 : 1));
        await this.store.remove(all.slice(0, all.length - this.max).map((x) => x.id));
      }
      return true;
    } catch { this.unavailable = true; return false; }
  }

  async remove(id: string): Promise<void> { try { await this.store.remove([id]); } catch { this.unavailable = true; } }
  async clear(): Promise<void> { try { await this.store.clear(); } catch { this.unavailable = true; } }
  close(): void { try { this.store.close?.(); } catch { /* nothing to close */ } }
}
