// W4: the shared public table of recipes, in Cloud Firestore (a Firebase service of the same project as the cloud model).
// What it is: one document per dish name (collection publicRecipes, document id = the normalised dish name, see normaliseDishKey)
// holding the public recipe the cloud model returned for that dish, and nothing else. Every user's app can read it. An app that
// gets a fresh recipe from the cloud model adds it when the dish is not in the table yet. A document can be created once and never
// changed or deleted (firestore.rules). It never holds an allergy list, a photo, menu text, a person's name or anything the kitchen said.
//
// What leaves the device when the table is used: the normalised dish name, as the document id of a read, for a dish that neither the
// compiled pack nor this device's saved recipes had. Writes send that name and its public recipe. Nothing else.
//
// Safety rules, because anyone could write a wrong entry:
//  - an entry is used only if its fields are exactly the expected ones, its version and its instruction-text hash are the current ones,
//    and it decodes to a recipe (otherwise it counts as no entry);
//  - the pipeline lets a shared recipe RAISE a mark but never clear one: if the recipe finds nothing from the parent's list, the dish is
//    looked up fresh instead (src/pipeline.ts). So a bad entry can add an "Ask the kitchen" and can never produce "No listed allergen found";
//  - if Firestore is off, not enabled, slow or refuses, the table is switched off for the rest of the session and the app works as before.

import { decodeRecipe, encodeRecipe, promptHash, publicRecipe, type PackRecipe } from './recipeCache';
import type { CloudRecipe } from './core/core';

export const SHARED_COLLECTION = 'publicRecipes';
export const SHARED_VERSION = 1;
/** Longest recipe text a shared document may hold (also enforced in firestore.rules). */
export const SHARED_MAX_RECIPE_CHARS = 6000;
export const SHARED_MAX_KEY_CHARS = 100;

/** The document, exactly these fields (plus the server's `createdAt`, written by Firestore, not by the app). */
export interface SharedDoc { dishKey: string; name: string; confident: boolean; recipeJson: string; model: string; promptHash: string; version: number }
export const SHARED_FIELDS: readonly string[] = ['dishKey', 'name', 'confident', 'recipeJson', 'model', 'promptHash', 'version', 'createdAt'];

export interface SharedStore {
  get(dishKey: string): Promise<Record<string, unknown> | undefined>;
  /** Create the document; false when it already exists or the rules refuse. Never updates. */
  create(dishKey: string, doc: SharedDoc): Promise<boolean>;
}

function validDoc(key: string, d: Record<string, unknown> | undefined, want: string): CloudRecipe | undefined {
  if (!d) return undefined;
  for (const k of Object.keys(d)) if (!SHARED_FIELDS.includes(k)) return undefined;
  if (d.dishKey !== key || d.version !== SHARED_VERSION || d.promptHash !== want || d.confident !== true) return undefined;
  if (typeof d.recipeJson !== 'string' || d.recipeJson.length > SHARED_MAX_RECIPE_CHARS) return undefined;
  try {
    const r = decodeRecipe(JSON.parse(d.recipeJson) as PackRecipe);
    return r && r.confident ? r : undefined;
  } catch { return undefined; }
}

export class SharedRules {
  /** Set after the first failure: the table is not asked again in this session. */
  down = false;
  /** Why it went down (for the receipt and the tests). */
  problem = '';
  constructor(private store: SharedStore, private opts: { read?: boolean; write?: boolean; timeoutMs?: number; hash?: () => Promise<string> } = {}) {}
  canRead(): boolean { return !this.down && this.opts.read !== false; }
  canWrite(): boolean { return !this.down && this.opts.write !== false; }
  private fail(e: unknown) { this.down = true; this.problem = (e as Error)?.message ?? String(e); }
  private withTimeout<T>(p: Promise<T>): Promise<T> {
    const ms = this.opts.timeoutMs ?? 4000;
    return new Promise<T>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('shared table timed out')), ms);
      p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
    });
  }
  private async hash(): Promise<string> { return (this.opts.hash ?? promptHash)(); }

  /** The shared recipe for this dish key, or undefined (no entry, a refused or broken entry, or the table is down). */
  async get(key: string): Promise<CloudRecipe | undefined> {
    if (!this.canRead() || !key || key.length > SHARED_MAX_KEY_CHARS) return undefined;
    try {
      const d = await this.withTimeout(this.store.get(key));
      return validDoc(key, d, await this.hash());
    } catch (e) { this.fail(e); return undefined; }
  }

  /** Offer a fresh confident recipe. True if the table accepted it as a new entry. An existing entry is left alone. */
  async put(key: string, recipe: CloudRecipe, model?: string): Promise<boolean> {
    if (!this.canWrite() || !key || key.length > SHARED_MAX_KEY_CHARS || !recipe.confident) return false;
    const pr = publicRecipe(recipe);
    const recipeJson = JSON.stringify(encodeRecipe(pr));
    if (recipeJson.length > SHARED_MAX_RECIPE_CHARS) return false;
    const doc: SharedDoc = { dishKey: key, name: pr.name.slice(0, 100), confident: true, recipeJson, model: (model ?? '').slice(0, 60), promptHash: await this.hash(), version: SHARED_VERSION };
    try { return await this.withTimeout(this.store.create(key, doc)); }
    catch (e) { this.fail(e); return false; }
  }
}

/**
 * The Firestore store. The Firebase app is the one the cloud model already started (same project, same App Check); this file does not
 * start an app. `firebase/firestore` is loaded only when the table is first used. No Firebase project or no Firestore database: every call fails
 * and SharedRules switches itself off.
 */
export function firestoreStore(): SharedStore {
  let opened: Promise<{ fs: typeof import('firebase/firestore'); db: import('firebase/firestore').Firestore }> | undefined;
  const open = () => (opened ??= (async () => {
    const { getApps } = await import('firebase/app');
    const app = getApps()[0];
    if (!app || app.options.projectId === 'local-only') throw new Error('no Firebase project is set up');
    const fs = await import('firebase/firestore');
    return { fs, db: fs.getFirestore(app) };
  })());
  return {
    async get(key) {
      const { fs, db } = await open();
      const snap = await fs.getDoc(fs.doc(db, SHARED_COLLECTION, key));
      return snap.exists() ? (snap.data() as Record<string, unknown>) : undefined;
    },
    async create(key, d) {
      const { fs, db } = await open();
      try { await fs.setDoc(fs.doc(db, SHARED_COLLECTION, key), { ...d, createdAt: fs.serverTimestamp() }); return true; }
      catch (e) {
        // The rules refuse a second write to a key that exists (permission-denied): not a failure of the table.
        if ((e as { code?: string }).code === 'permission-denied') return false;
        throw e;
      }
    },
  };
}

/** The shared table on Firebase, read and write on unless a flag says otherwise. */
export function sharedRulesOnFirebase(opts: { read?: boolean; write?: boolean } = {}): SharedRules {
  return new SharedRules(firestoreStore(), opts);
}
