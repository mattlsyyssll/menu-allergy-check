// The check, step by step. Depends only on two small engine interfaces so it can be tested
// with fakes (no browser, no Firebase). Privacy rule enforced here: the cloud engine only ever
// receives a CloudPayload (dish names), never the allergy list or the image.
//
// Round 4: the cloud also rates every dish for ALL allergen categories (fixed list, same request for every user);
// the device reads only the user's allergens from that rating. Every device and cloud call has a timeout and one retry.
//
// Design (changed after the first measured run: 34 false-safe labels, 0 cloud requests):
//   1. device reads the photo and the ingredients printed on the menu;
//   2. device marks each dish from the printed text (list + hidden-source tables);
//   3. cloud: requests of at most 8 dish names (printed and English), at most 3 at a time, asking for each dish's typical recipe
//      (sauces, batters, doughs, garnishes, common variants), each ingredient marked essential/common/possible;
//   4. the recipe is matched ON THE DEVICE against the list + tables; final label = the stricter of 2 and 4;
//   5. offline or cloud failure: device-only path; a dish with no printed ingredients is "Ask the kitchen".

import {
  applyRecipe, buildCloudPayload, firstPass, isPlaced, mergeMarks, parseMenuJson, parsePartialMenu, parseRecipesJson, unknownRecipeFinding,
  type AllergyList, type CloudPayload, type CloudRecipe, type Decision, type Finding, type MenuDish, type ReadMenu,
} from './core/core';
import { emptyStats, reviewDishes, type ReviewOption, type ReviewStats } from './privateReview';

export interface DeviceEngine {
  /**
   * Read the menu photo (data URL) in ONE device call. Returns the raw model text (JSON).
   * `onPartial` receives the reply so far while the model is still writing, so the screen can
   * show finished dishes early.
   */
  readMenu(imageDataUrl: string, onPartial?: (textSoFar: string) => void, opts?: { fresh?: boolean; note?: (message: string) => void }): Promise<string>;
  /** OR24: the final dish list cap for what this engine returned (read after readMenu). Absent = the default 60. The private read sets 150. */
  readonly maxDishes?: number;
}
/** Where the answer to the recipe lookup came from. 'device' = the cloud was unreachable and the on-device model answered (PREFER_IN_CLOUD fallback). */
export interface RecipeReply { text: string; source: 'cloud' | 'device' }
export interface CloudEngine {
  /** Typical recipes for the dishes of a menu. Receives only the cloud payload (dish names). Returns raw model text (JSON), or the text with its source. */
  recipes(payload: CloudPayload): Promise<string | RecipeReply>;
}
/** The public recipe cache as the pipeline sees it (src/recipeCache.ts). It holds recipes for dish names, nothing about the list. */
export interface RecipeCacheLike {
  lookup(dishes: MenuDish[]): Promise<Map<number, CloudRecipe>>;
  /** W4: the same lookup across the compiled pack, this device's saved recipes and the shared public table, saying which one answered each dish. */
  lookupFrom?(dishes: MenuDish[]): Promise<{ hits: Map<number, { recipe: CloudRecipe; from: 'pack' | 'cache' | 'shared' }>; sharedAsked: number }>;
  /** Keeps the recipe on this device; may also offer it to the shared public table (the count of shared documents created is returned). */
  save(dish: MenuDish, recipe: CloudRecipe, model?: string): Promise<void | { sharedWritten: number }>;
}

export interface DishResult {
  dish: MenuDish;
  decision: Decision | null; // null while still being checked
  state: 'waiting' | 'checking' | 'done';
  /** The cloud's typical recipe for this dish (ingredient components and per-allergen reasons), kept on the device for the kitchen conversation. */
  recipe?: CloudRecipe;
  /** Where that recipe came from in this run: the cache on this device, a cloud lookup now, or the on-device fallback answer. */
  recipeFrom?: 'pack' | 'cache' | 'shared' | 'cloud' | 'device';
}

export interface CloudLogEntry {
  at: string;
  dishNames: string[];
  /** The exact text sent. */
  prompt: string;
  /** 1 = first try, 2 = the retry. Every attempt that goes out has its own entry. */
  attempt: number;
  outcome: 'sent' | 'answered' | 'failed';
  error?: string;
  /** Who answered: the cloud model, or the on-device model after the cloud could not be reached (PREFER_IN_CLOUD). */
  answeredBy?: 'cloud' | 'device';
}

/** What the recipe step did in this run (shown in "What left this device"). */
export interface RecipeStepInfo {
  /** Dishes whose recipe came from the cache on this device (their names were not sent). */
  fromCache: number;
  /** W4: dishes whose recipe came from the compiled rule pack on this device (their names were not sent). */
  fromPack?: number;
  /** W4: dishes whose recipe came from the shared public table and raised a mark (only the normalised dish name was asked of the table). */
  fromShared?: number;
  /** W4: dish keys asked of the shared public table in this run (it is asked only for dishes the pack and this device did not have). */
  sharedAsked?: number;
  /** W4: documents this run added to the shared public table (dish name and public recipe, nothing else). */
  sharedWritten?: number;
  /** Dishes whose names went into a lookup in this run. */
  lookedUp: number;
  /** Who answered the lookup; null when no lookup was made or no batch got an answer. 'device' if any batch was answered by the on-device model. */
  answeredBy: 'cloud' | 'device' | null;
  /** OR27: how many requests (batches of at most RECIPE_BATCH_SIZE dish names) the lookup was split into. Set only when there was more than one. */
  batches?: number;
  /** OR27: batches that got no usable answer (their dishes are Ask the kitchen). */
  failedBatches?: number;
}

/** One failed or timed-out attempt of a device or cloud call. */
export interface AttemptEvent {
  step: 'device' | 'cloud';
  /** 1 = first try, 2 = the retry. */
  attempt: number;
  kind: 'timeout' | 'error';
  seconds: number;
  message: string;
}

/**
 * A read with fewer dishes than this is read once more and the longer list is kept. Round 5 evidence: the device model
 * once returned valid JSON with 1 dish for a 10-dish menu (9.7 s, no error, no timeout); every other dish was silently
 * missing from the result. 1 or 2 dishes is a plausible menu only rarely, and a second read costs one more device call.
 */
export const MIN_PLAUSIBLE_DISHES = 3;

/** Longest wait for one attempt. A hung call must never freeze the screen. */
export const DEVICE_TIMEOUT_MS = 90_000;
export const CLOUD_TIMEOUT_MS = 45_000;
/** OR27: the recipe lookup is split into requests of at most this many dish names, at most RECIPE_PARALLEL at a time. */
export const RECIPE_BATCH_SIZE = 8;
export const RECIPE_PARALLEL = 3;

export interface CheckState {
  stage: 'reading' | 'checking' | 'cloud' | 'done' | 'error';
  message: string;
  language: string;
  dishes: DishResult[];
  cloudLog: CloudLogEntry[];
  /** Every failed or timed-out attempt (the batch runner records these). */
  events: AttemptEvent[];
  /** Plain messages for the parent, e.g. "the cloud step timed out: every dish is Ask the kitchen". */
  warnings: string[];
  /** 'photo' = read from a menu photo; 'text' = typed or pasted menu text (OR7a). */
  input: 'photo' | 'text';
  recipeStep: RecipeStepInfo;
  /** What the read itself shows about completeness (OR6): read by src/coverage.ts to decide whether to say "some dishes may not have been read". */
  readFlags: { shortRead: boolean; partsFailed: boolean; deviceFailed: boolean };
  /** W7: what the private on-device review did (absent when the run had no review option). Counts only. */
  review?: ReviewStats;
  error?: string;
}

export interface RunOptions {
  /** The photo (data URL). Ignored when `textMenu` is given. */
  imageDataUrl: string;
  /** OR7a: a menu typed or pasted by the parent, already parsed on the device (src/menuText.ts). No photo read happens. */
  textMenu?: ReadMenu;
  /** OR7a: the public recipe cache on this device; undefined = off. */
  cache?: RecipeCacheLike;
  /** OR11: who reads the photo. Default 'device'. 'cloud' only changes the wording of the progress and error messages (the engine is `device`). */
  reader?: 'device' | 'cloud';
  /** OR27: the progress words while the photo is read (default: "Reading the menu on this device..."). The private read passes its own, because the dish names are read in the cloud. A typed menu keeps its own words. */
  readingLabel?: string;
  /** OR27: dish names per recipe request (default RECIPE_BATCH_SIZE). The recorded sample replay passes 60 so it shows its one recorded request. */
  recipeBatchSize?: number;
  /** Name of the cloud model, stored beside cached recipes. */
  recipeModel?: string;
  list: AllergyList;
  device: DeviceEngine;
  /** Undefined means the cloud step is off. */
  cloud?: CloudEngine;
  onUpdate?: (s: CheckState) => void;
  /** Overrides for tests. Defaults: device 90 s, cloud 45 s, one retry. */
  deviceTimeoutMs?: number;
  cloudTimeoutMs?: number;
  retries?: number;
  /** Retries of the whole device read (default = `retries`). A photo read in parts retries each part itself, so it passes 0. */
  deviceRetries?: number;
  /** W7: the private on-device review after the marks are set. It can raise "No listed allergen found" to "Ask the kitchen" and nothing else. Absent = no review. */
  review?: ReviewOption;
  /** OR12 (flag late=keep, default off): keep an answer that arrives after its time while the whole read's budget lasts. */
  late?: LateOptions;
}

/**
 * Run `fn` with a timeout; on a timeout or an error try once more (`retries`). The last failure is thrown.
 * A late answer from a timed-out attempt is ignored.
 */
export async function withTimeoutRetry<T>(
  step: 'device' | 'cloud', fn: (isCurrent: () => boolean) => Promise<T>, ms: number, retries: number, events: AttemptEvent[], late?: LateOptions,
): Promise<T> {
  if (late?.keep) return withLateKeep(step, fn, ms, retries, events, late);
  let last: Error = new Error('no attempt made');
  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    const t0 = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let live = true;
    try {
      return await Promise.race([
        fn(() => live),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new TimeoutError(step, ms)), ms); }),
      ]);
    } catch (e) {
      last = e as Error;
      events.push({ step, attempt, kind: e instanceof TimeoutError ? 'timeout' : 'error', seconds: Math.round((Date.now() - t0) / 100) / 10, message: last.message });
    } finally {
      live = false;
      if (timer) clearTimeout(timer);
    }
  }
  throw last;
}

/**
 * OR12 (flag late=keep, default off): an attempt that is past its time is not thrown away. It keeps running while the next attempt
 * starts, and the first answer of ANY attempt that arrives before the whole read's budget ends is the result. The whole budget is
 * `ms` x (retries + 1) plus `graceMs` (time given to the last attempts to finish). A timeout still gets an event, so the run file
 * shows it; a kept late answer is a success and is reported through `onLate`.
 */
export interface LateOptions { keep: boolean; graceMs: number; onLate?: (attempt: number, seconds: number) => void }

async function withLateKeep<T>(
  step: 'device' | 'cloud', fn: (isCurrent: () => boolean) => Promise<T>, ms: number, retries: number, events: AttemptEvent[], late: LateOptions,
): Promise<T> {
  const graceMs = late.graceMs;
  type Settled = { ok: true; v: T; attempt: number } | { ok: false; err: Error; attempt: number };
  const start = Date.now();
  const budgetEnd = start + ms * (retries + 1) + Math.max(0, graceMs);
  let live = true;
  let current = 0;
  const open = new Map<number, Promise<Settled>>();
  const t0s = new Map<number, number>();
  let last: Error = new Error('no attempt made');
  const sleep = (d: number) => { let id: ReturnType<typeof setTimeout> | undefined; const p = new Promise<'timer'>((r) => { id = setTimeout(() => r('timer'), Math.max(0, d)); }); return { p, cancel: () => id && clearTimeout(id) }; };
  /** Wait until an open attempt settles or `until` passes. Failed attempts are recorded and dropped. */
  const wait = async (until: number, watch: number): Promise<Extract<Settled, { ok: true }> | 'timer' | 'current-failed'> => {
    for (;;) {
      if (!open.size) return 'timer';
      const t = sleep(until - Date.now());
      try {
        const r = await Promise.race([...open.values(), t.p]);
        if (r === 'timer') return 'timer';
        open.delete(r.attempt);
        if (r.ok) return r;
        last = r.err;
        events.push({ step, attempt: r.attempt, kind: r.err instanceof TimeoutError ? 'timeout' : 'error', seconds: Math.round((Date.now() - (t0s.get(r.attempt) ?? start)) / 100) / 10, message: r.err.message });
        if (r.attempt === watch) return 'current-failed';
      } finally { t.cancel(); }
    }
  };
  try {
    for (let attempt = 1; attempt <= retries + 1; attempt++) {
      current = attempt;
      t0s.set(attempt, Date.now());
      open.set(attempt, (async (): Promise<Settled> => {
        try { return { ok: true, v: await fn(() => live && current === attempt), attempt }; } catch (e) { return { ok: false, err: e as Error, attempt }; }
      })());
      const r = await wait(Math.min(budgetEnd, Date.now() + ms), attempt);
      if (typeof r === 'object') { if (r.attempt !== attempt) late.onLate?.(r.attempt, (Date.now() - (t0s.get(r.attempt) ?? start)) / 1000); return r.v; }
      if (r === 'timer') {
        const e = new TimeoutError(step, ms);
        last = e;
        events.push({ step, attempt, kind: 'timeout', seconds: Math.round((Date.now() - (t0s.get(attempt) ?? start)) / 100) / 10, message: e.message });
      }
    }
    // Every attempt has had its time. Attempts that are still running get the rest of the budget.
    const r = await wait(budgetEnd, -1);
    if (typeof r === 'object') { late.onLate?.(r.attempt, (Date.now() - (t0s.get(r.attempt) ?? start)) / 1000); return r.v; }
    throw last;
  } finally { live = false; }
}

class TimeoutError extends Error {
  constructor(step: string, ms: number) { super(`The ${step} step timed out after ${Math.round(ms / 1000)} s`); }
}

const foldName = (a: string) => a.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
const sameName = (a: string, b: string) => foldName(a) === foldName(b);
/** Looser match for the cloud's copy of a name: accents, case, punctuation and spacing do not matter. */
const looseName = (a: string) => a.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The cloud recipe for a dish: matched by the printed name first, then the English name, then the same two ignoring accents and punctuation. */
function recipeFor(dish: MenuDish, recipes: CloudRecipe[]): CloudRecipe | undefined {
  const exact = recipes.find((r) => sameName(r.name, dish.name)) ?? (dish.nameEnglish ? recipes.find((r) => sameName(r.name, dish.nameEnglish!)) : undefined);
  if (exact) return exact;
  const names = [dish.name, dish.nameEnglish].filter((n): n is string => !!n).map(looseName).filter(Boolean);
  return recipes.find((r) => names.includes(looseName(r.name)));
}

export async function runCheck(opts: RunOptions): Promise<CheckState> {
  const { imageDataUrl, list, device, cloud, onUpdate } = opts;
  const readingLabel = opts.readingLabel ?? 'Reading the menu on this device...';
  const state: CheckState = { stage: 'reading', message: opts.textMenu ? 'Reading the typed menu on this device...' : opts.reader === 'cloud' ? 'Reading the menu photo with the cloud model...' : readingLabel, language: '', input: opts.textMenu ? 'text' : 'photo', recipeStep: { fromCache: 0, lookedUp: 0, answeredBy: null }, dishes: [], cloudLog: [], events: [], warnings: [], readFlags: { shortRead: false, partsFailed: false, deviceFailed: false } };
  const deviceMs = opts.deviceTimeoutMs ?? DEVICE_TIMEOUT_MS;
  const cloudMs = opts.cloudTimeoutMs ?? CLOUD_TIMEOUT_MS;
  const retries = opts.retries ?? 1;
  const deviceRetries = opts.deviceRetries ?? retries;
  // A part of the photo that could not be read is told to the parent as a warning (see src/reading.ts makeTiledDevice).
  const note = (m: string) => { state.readFlags.partsFailed = true; if (!state.warnings.includes(m)) state.warnings.push(m); };
  const emit = () => onUpdate?.(structuredClone(state));
  emit();

  // 1. On device, ONE call: read every dish and its printed ingredients (with English translations).
  //    Early previews show a dish only when it is already "Avoid" from the menu text (that mark cannot be lowered later).
  const onPartial = (text: string, isCurrent: () => boolean = () => true) => {
    if (!isCurrent()) return;
    let part;
    try { part = parsePartialMenu(text); } catch { return; }
    let changed = false;
    for (const dish of part.dishes) {
      if (state.dishes.some((r) => sameName(r.dish.name, dish.name))) continue;
      const d = mergeMarks(firstPass(dish, list, part.language));
      const r: DishResult = { dish, decision: null, state: 'checking' };
      if (d.mark === 'avoid') { r.decision = d; r.state = 'done'; }
      state.dishes.push(r);
      changed = true;
    }
    if (changed) {
      state.message = `${readingLabel} ${state.dishes.length} dish(es) read so far`;
      emit();
    }
  };
  let menu: ReadMenu;
  if (opts.textMenu) {
    // Typed or pasted text: already parsed on the device by plain rules. No photo, no model.
    menu = opts.textMenu;
  } else try {
    menu = await withTimeoutRetry('device', async (isCurrent) =>
      parseMenuJson(await device.readMenu(imageDataUrl, (t) => onPartial(t, isCurrent), { note }), device.maxDishes), deviceMs, deviceRetries, state.events, opts.late);
  } catch (e) {
    const timedOut = state.events.some((x) => x.step === 'device' && x.kind === 'timeout');
    const msg = opts.reader === 'cloud'
      ? `Could not read the menu photo with the cloud${timedOut ? ' (the cloud model did not answer in time)' : ''}: ${(e as Error).message}`
      : `Could not read the menu on this device after ${state.events.filter((x) => x.step === 'device').length} tries${timedOut ? ' (the device model did not answer in time)' : ''}: ${(e as Error).message}`;
    state.warnings.push(msg);
    state.readFlags.deviceFailed = true;
    state.error = msg;
    state.message = msg;
    if (state.dishes.length > 0) {
      // Some dishes were already seen while the model was writing: none can be trusted, so each is "Ask the kitchen".
      for (const r of state.dishes) {
        r.decision = mergeMarks([...(r.decision?.findings ?? []), unknownRecipeFinding('device',
          `The menu reading failed or timed out, so this dish was not checked. Ask the kitchen. (${(e as Error).message})`)]);
        r.state = 'done';
      }
      state.stage = 'done';
      state.message = `${msg}. The dishes seen so far are all marked Ask the kitchen.`;
    } else {
      state.stage = 'error';
    }
    emit();
    return state;
  }
  if (!opts.textMenu && menu.dishes.length < MIN_PLAUSIBLE_DISHES) {
    // Short read: ask the device once more (no streaming, no retry) and keep the longer list. A failed re-read keeps the first.
    try {
      const again = await withTimeoutRetry('device', async () => parseMenuJson(await device.readMenu(imageDataUrl, undefined, { fresh: true, note }), device.maxDishes), deviceMs, 0, state.events);
      if (again.dishes.length > menu.dishes.length) menu = again;
    } catch { /* keep the first read; the event is recorded in state.events */ }
    if (menu.dishes.length > 0 && menu.dishes.length < MIN_PLAUSIBLE_DISHES) {
      state.readFlags.shortRead = true;
      state.warnings.push(`Only ${menu.dishes.length} dish(es) were read from this photo. If the menu has more, some are missing: try a closer, sharper photo.`);
    }
  }
  state.language = menu.language;
  if (menu.dishes.length === 0) {
    state.dishes = [];
    state.stage = 'error';
    state.error = opts.textMenu ? 'No dishes found in the text. Type one dish per line.' : 'No dishes found in the photo. Try a closer, sharper photo of the menu text.';
    state.message = state.error;
    emit();
    return state;
  }

  // 2. On device: first pass for every dish against the saved list and the word tables (printed text only).
  //    The final read is the one that counts: marks are recomputed from it (the streamed ones were early previews).
  state.stage = 'checking';
  state.message = `Checking ${menu.dishes.length} dishes on this device...`;
  const findings: Finding[][] = [];
  state.dishes = menu.dishes.map((dish) => ({ dish, decision: null, state: 'checking' as const }));
  for (const r of state.dishes) {
    const f = firstPass(r.dish, list, menu.language);
    findings.push(f);
    const d = f.length ? mergeMarks(f) : null;
    if (d?.mark === 'avoid') { r.decision = d; r.state = 'done'; } // printed allergen: final whatever the cloud says
  }
  emit();

  // 3. Recipes. First the public recipe cache on this device (dish name -> recipe, no list inside); then cloud requests (batches
  //    of at most 8 names, 3 at a time) with the dish names the cache did not have. Nothing else leaves the device.
  const fromCache = new Map<number, CloudRecipe>();
  const hitFrom = new Map<number, 'pack' | 'cache' | 'shared'>();
  if (opts.cache) {
    try {
      if (opts.cache.lookupFrom) {
        const { hits, sharedAsked } = await opts.cache.lookupFrom(menu.dishes);
        if (sharedAsked) state.recipeStep.sharedAsked = sharedAsked;
        for (const [i, h] of hits) {
          // A shared recipe can raise a mark and never clear one: if it finds nothing from the list, the dish is looked up fresh instead.
          if (h.from === 'shared' && applyRecipe(h.recipe, list, 'cloud', menu.dishes[i]).every((f) => f.mark === 'no_listed')) continue;
          fromCache.set(i, h.recipe); hitFrom.set(i, h.from);
        }
      } else {
        for (const [i, r] of await opts.cache.lookup(menu.dishes)) { fromCache.set(i, r); hitFrom.set(i, 'cache'); }
      }
    } catch { /* a broken cache is a miss */ }
  }
  const missing = menu.dishes.map((d, i) => ({ d, i })).filter((x) => !fromCache.has(x.i));
  const countFrom = (w: 'pack' | 'cache' | 'shared') => [...hitFrom.values()].filter((x) => x === w).length;
  state.recipeStep.fromCache = countFrom('cache');
  if (countFrom('pack')) state.recipeStep.fromPack = countFrom('pack');
  if (countFrom('shared')) state.recipeStep.fromShared = countFrom('shared');
  // OR27: the names are sent in batches of at most RECIPE_BATCH_SIZE, at most RECIPE_PARALLEL requests at a time. Each batch has its
  // own timeout and retry; a failed batch makes only its own dishes "Ask the kitchen".
  interface BatchResult { recipes?: CloudRecipe[]; source: 'cloud' | 'device'; failure?: string }
  const batchOfDish = new Map<number, BatchResult>();
  if (cloud && missing.length > 0) {
    state.stage = 'cloud';
    const batchSize = Math.max(1, opts.recipeBatchSize ?? RECIPE_BATCH_SIZE);
    const groups: { d: MenuDish; i: number }[][] = [];
    for (let k = 0; k < missing.length; k += batchSize) groups.push(missing.slice(k, k + batchSize));
    state.recipeStep.lookedUp = missing.length;
    if (groups.length > 1) { state.recipeStep.batches = groups.length; state.recipeStep.failedBatches = 0; } // one request = the old single lookup, nothing to count
    state.message = `Sending ${missing.length} dish name(s) to the cloud model for typical recipes${groups.length > 1 ? ` in ${groups.length} requests` : ''}...${fromCache.size ? ` (${fromCache.size} came from the cache on this device)` : ''}`;
    emit();
    const results: BatchResult[] = [];
    const runBatch = async (group: { d: MenuDish; i: number }[]) => {
      const payload = buildCloudPayload(group.map(({ d }) => ({ name: d.name, nameEnglish: d.nameEnglish })));
      const res: BatchResult = { source: 'cloud' };
      const mine: CloudLogEntry[] = [];
      const events: AttemptEvent[] = [];
      try {
        // One lookup, retried once if needed. Each attempt that is sent gets its own log entry.
        res.recipes = await withTimeoutRetry('cloud', async (isCurrent) => {
          const entry: CloudLogEntry = { at: new Date().toISOString(), dishNames: payload.dishNames, prompt: payload.prompt, attempt: mine.length + 1, outcome: 'sent' };
          mine.push(entry);
          state.cloudLog.push(entry);
          emit();
          try {
            const reply = await cloud.recipes(payload);
            const text = typeof reply === 'string' ? reply : reply.text;
            const source = typeof reply === 'string' ? 'cloud' : reply.source;
            const r = parseRecipesJson(text);
            if (isCurrent()) { entry.outcome = 'answered'; entry.answeredBy = source; res.source = source; }
            return r;
          } catch (e) {
            if (isCurrent()) { entry.outcome = 'failed'; entry.error = (e as Error).message; }
            throw e;
          }
        }, cloudMs, retries, events);
      } catch (e) {
        res.failure = (e as Error).message;
        if (state.recipeStep.failedBatches !== undefined) state.recipeStep.failedBatches++;
        state.warnings.push(`The cloud recipe step failed for ${group.length} dish${group.length === 1 ? '' : 'es'} (${res.failure}). Those dishes that are not already Avoid are marked Ask the kitchen.`);
      }
      // A timed-out attempt never reports back: close its entry from this batch's attempt events.
      for (const entry of mine) {
        if (entry.outcome !== 'sent') continue;
        const ev = events.find((x) => x.attempt === entry.attempt);
        entry.outcome = 'failed';
        entry.error = ev?.message ?? 'no answer';
      }
      state.events.push(...events);
      for (const { i } of group) batchOfDish.set(i, res);
      results.push(res);
      emit();
    };
    let next = 0;
    const worker = async () => { while (next < groups.length) await runBatch(groups[next++]); };
    await Promise.all(Array.from({ length: Math.min(RECIPE_PARALLEL, groups.length) }, worker));
    const answered = results.filter((r) => r.recipes);
    state.recipeStep.answeredBy = answered.length ? (answered.some((r) => r.source === 'device') ? 'device' : 'cloud') : null;
  }

  // 4. Final label per dish = the stricter of the printed-text findings and the recipe findings.
  for (let i = 0; i < state.dishes.length; i++) {
    const r = state.dishes[i];
    const printed = isPlaced(r.dish, findings[i]);
    const cached = fromCache.get(i);
    const batch = batchOfDish.get(i);
    const recipes = batch?.recipes;
    const lookedUpNow = !cached && !!cloud && !!recipes;
    if (cached) {
      // A recipe kept on this device from an earlier lookup of this dish name: used exactly like a fresh cloud recipe.
      findings[i].push(...applyRecipe(cached, list, 'cloud', r.dish));
      r.recipe = cached;
      r.recipeFrom = hitFrom.get(i) ?? 'cache';
    } else if (lookedUpNow && recipes) {
      const recipe = recipeFor(r.dish, recipes);
      if (batch?.source === 'device') {
        // The cloud was unreachable and the small on-device model answered. Its recipe can raise a label, never clear one:
        // only findings that are not "No listed allergen found" are kept, and a dish with nothing placed stays Ask the kitchen.
        const raised = recipe?.confident ? applyRecipe(recipe, list, 'device', r.dish).filter((f) => f.mark !== 'no_listed') : [];
        findings[i].push(...raised);
        if (recipe?.confident) { r.recipe = recipe; r.recipeFrom = 'device'; }
        if (!printed && !raised.length) findings[i].push(unknownRecipeFinding('device',
          'The cloud could not be reached and the small on-device model is not reliable enough to clear a dish. Ask the kitchen what is in it.'));
      } else {
        if (recipe?.confident) {
          findings[i].push(...applyRecipe(recipe, list, 'cloud', r.dish));
          r.recipe = recipe;
          r.recipeFrom = 'cloud';
          if (opts.cache) {
            try {
              const saved = await opts.cache.save(r.dish, recipe, opts.recipeModel);
              if (saved && saved.sharedWritten) state.recipeStep.sharedWritten = (state.recipeStep.sharedWritten ?? 0) + saved.sharedWritten;
            } catch { /* a broken cache is not an error */ }
          }
        } else findings[i].push(unknownRecipeFinding('cloud',
          printed ? 'The cloud lookup could not work out the typical recipe of this dish, and a printed ingredient list may be incomplete. Ask the kitchen what is in it.' : undefined));
        // The cloud step was on but gave no usable recipe: the dish is at least "Ask the kitchen",
        // even with printed ingredients (a printed list can leave out sauces and garnishes).
      }
    } else if (cloud && missing.length > 0) {
      // The cloud step was on but failed or timed out: nothing backs up the printed text, so every dish is at least Ask.
      findings[i].push(unknownRecipeFinding('device',
        `The cloud step failed (${batch?.failure ?? 'no answer'}). ${printed ? 'A printed ingredient list can leave out sauces and garnishes.' : 'The menu does not say what is in this dish.'} Ask the kitchen.`));
    } else if (!printed) {
      findings[i].push(unknownRecipeFinding('device', 'The menu does not say what is in this dish, and the cloud recipe step is not available (off or offline). Ask the kitchen.'));
    }
    r.decision = mergeMarks(findings[i]);
    r.state = 'done';
  }

  // 5. W7: private on-device review. Only dishes at "No listed allergen found"; the result can only ADD an "Ask the kitchen" finding.
  //    While it runs those rows show "Checking..." (at most the review's total time limit), then the marks are final.
  if (opts.review) await privateReviewStep(state, opts.review, list, emit);
  emit();

  state.stage = 'done';
  state.message = `Done. ${state.dishes.length} dishes checked.${state.warnings.length ? ' ' + state.warnings.join(' ') : ''}`;
  emit();
  return state;
}

/** W7: run the private review on the dishes marked "No listed allergen found". Never throws; on any failure the rule marks stay. */
async function privateReviewStep(state: CheckState, option: ReviewOption, list: AllergyList, emit: () => void): Promise<void> {
  const stats = emptyStats();
  state.review = stats;
  if (!option.enabled) { stats.skipped = 'off'; return; }
  let model;
  try { ({ model } = await option.getModel().then((m) => { stats.note = m.note; return m; })); } catch { model = null; stats.note = 'the model check failed'; }
  if (!model) { stats.skipped = 'no_model'; return; }
  const idx = state.dishes.map((r, i) => (r.decision?.mark === 'no_listed' ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) return;
  const held = new Map<number, DishResult['decision']>();
  for (const i of idx) { held.set(i, state.dishes[i].decision); state.dishes[i].decision = null; state.dishes[i].state = 'checking'; }
  state.stage = 'checking';
  state.message = `Private review of ${idx.length} dish${idx.length === 1 ? '' : 'es'} by the on-device model (your list stays on this device)...`;
  emit();
  try {
    const out = await reviewDishes(model, idx.map((i) => ({ index: i, dish: state.dishes[i].dish, recipe: state.dishes[i].recipe })), list,
      { batch: option.batch, callMs: option.callMs, totalMs: option.totalMs });
    state.review = { ...out.stats, note: stats.note };
    for (const [i, extra] of out.raises) {
      const before = held.get(i);
      if (before) held.set(i, mergeMarks([...before.findings, ...extra]));
    }
  } catch { /* the rule marks stay */ } finally {
    for (const i of idx) { state.dishes[i].decision = held.get(i) ?? null; state.dishes[i].state = 'done'; }
  }
}
