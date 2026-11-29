// W7: private on-device review. After the fixed rules have set the marks, the on-device model (Gemini Nano) reads each dish that the
// rules marked "No listed allergen found" together with the child's allergy list, and may RAISE it to "Ask the kitchen".
// The list goes into the prompt and the prompt goes only to the browser's built-in model: this file has no network code, and the
// adapter (src/privateReviewModel.ts) calls the browser's LanguageModel directly, never the Firebase SDK, so no cloud fallback exists.
//
// Verified evidence. The model must quote words. Code accepts a raise only when ALL of these hold (checkSuggestion):
//   1. the allergen is on the child's list (an id or label of the list, or a custom item);
//   2. the quote is an exact piece of the dish's menu text (name, English name, printed ingredients) or of the recipe's ingredient names,
//      after the same normalisation on both sides (Unicode width NFKC, lower case, spaces collapsed, spaces between CJK characters removed);
//   3. the quote matches that allergen by the app's own word tables (direct words or hidden sources, all languages), or names an
//      ingredient the recipe lists (the quote is that ingredient, or whole words of it).
// A suggestion that fails any test is discarded and counted. An accepted raise only ADDS an "Ask the kitchen" finding: this module
// has no way to lower or clear a mark (the pipeline only calls it for dishes at "No listed allergen found", and mergeMarks keeps the
// strictest mark).
import { ALLERGEN_BY_ID, type AllergenId } from './core/allergens';
import { allergenIdsFromName, checkHidden, checkListed, extractJson, termMatches, type AllergyList, type CloudRecipe, type Finding, type MenuDish } from './core/core';

/** Dishes in one model request (the on-device model has a small context). */
export const REVIEW_BATCH = 5;
/** Longest wait for one request, and for the whole review: after this the page keeps the rule marks. */
export const REVIEW_CALL_MS = 15_000;
export const REVIEW_TOTAL_MS = 45_000;
export const REVIEW_REASON_PREFIX = 'On-device review (private)';

/** The on-device model as this module sees it: text in, text out, can be cancelled. No other capability. */
export interface ReviewModel {
  prompt(text: string, schema: object, o: { signal: AbortSignal }): Promise<string>;
}
export interface ReviewOption {
  /** false = the setting private_review is off. */
  enabled: boolean;
  /** Resolves to the model when an on-device model is ready; model null (with the plain reason in note) when not. */
  getModel: () => Promise<{ model: ReviewModel | null; note: string }>;
  batch?: number; callMs?: number; totalMs?: number;
}
export interface ReviewItem { index: number; dish: MenuDish; recipe?: CloudRecipe }

export type DiscardReason = 'no_quote' | 'allergen_not_on_list' | 'quote_not_in_text' | 'quote_not_matching';
export interface ReviewStats {
  /** Why nothing ran: the setting is off, or no on-device model is ready. Absent when the review ran. */
  skipped?: 'off' | 'no_model';
  note?: string;
  /** Dishes at "No listed allergen found" that were up for review. */
  eligible: number;
  /** Dishes in a request that the model answered (valid JSON). */
  checked: number;
  /** Dishes raised to "Ask the kitchen". */
  raised: number;
  /** Suggestions the guard threw away (all reasons). */
  discarded: number;
  discards: Record<DiscardReason, number>;
  /** Dishes the model did not get to (time limit, a failed request). Their rule marks stand. */
  unreviewed: number;
  calls: number; failedCalls: number;
  /** The time limits in force, in seconds, and what the review took. */
  limitSeconds: number; seconds: number;
  timedOut: boolean;
}
export const emptyStats = (): ReviewStats => ({ eligible: 0, checked: 0, raised: 0, discarded: 0, discards: { no_quote: 0, allergen_not_on_list: 0, quote_not_in_text: 0, quote_not_matching: 0 }, unreviewed: 0, calls: 0, failedCalls: 0, limitSeconds: 0, seconds: 0, timedOut: false });

// ---------- normalisation ----------

const CJK = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\p{Script=Thai}';
const CJK_GAP = new RegExp(`([${CJK}])\\s+(?=[${CJK}])`, 'gu');
/** Same text on both sides of a quote test: width-folded (full-width letters and digits to plain), lower case, spaces collapsed, no space between two CJK characters. */
export function foldText(s: string): string {
  return String(s ?? '').normalize('NFKC').toLowerCase().replace(/[​-‍﻿]/g, '').replace(/\s+/g, ' ').trim().replace(CJK_GAP, '$1');
}
const isLatinWord = (s: string) => /^[a-z0-9' -]+$/.test(s);

// ---------- the guard ----------

export interface RawSuggestion { raise?: unknown; allergen?: unknown; quote?: unknown; why?: unknown }
export type GuardResult =
  | { ok: true; allergen: string; quote: string; where: 'menu' | 'recipe'; via: 'table' | 'recipe-ingredient' }
  | { ok: false; why: DiscardReason };

/** The texts a quote may come from. */
export function menuTexts(dish: MenuDish): string[] {
  return [dish.name, dish.nameEnglish ?? '', ...dish.ingredients, ...(dish.ingredientsEnglish ?? [])].filter((t) => t && t.trim());
}
export function recipeTexts(recipe: CloudRecipe | undefined): string[] { return (recipe?.ingredients ?? []).map((i) => i.name).filter((t) => t && t.trim()); }

/** The allergen the model named, if it is on the list: its label (as shown) or id, or a custom item. */
function resolveAllergen(raw: unknown, list: AllergyList): { label: string; id?: AllergenId; custom?: string } | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const f = foldText(raw);
  for (const id of list.allergens) {
    const def = ALLERGEN_BY_ID[id];
    if (!def) continue;
    if (f === foldText(id) || f === foldText(def.label) || f === foldText(id.replace(/_/g, ' '))) return { label: def.label, id };
  }
  try { for (const id of allergenIdsFromName(raw)) if (list.allergens.includes(id)) return { label: ALLERGEN_BY_ID[id].label, id }; } catch { /* not an allergen name */ }
  for (const c of list.custom) if (foldText(c) === f) return { label: c, custom: c };
  return null;
}

/** Does the quote match this allergen by the app's own tables? (The same tables the rules use, in every language they cover.) */
function tableMatch(quote: string, a: { id?: AllergenId; custom?: string }): boolean {
  if (a.custom) return termMatches(quote, a.custom);
  if (!a.id) return false;
  const one: MenuDish = { name: '', ingredients: [quote] };
  const l: AllergyList = { allergens: [a.id], custom: [] };
  return checkListed(one, l).length > 0 || checkHidden(one, l).length > 0;
}

/** Does the quote name an ingredient of the typical recipe: it is that ingredient, or whole words of it? */
function namesRecipeIngredient(quote: string, recipe: CloudRecipe | undefined): boolean {
  const q = foldText(quote);
  return recipeTexts(recipe).some((name) => {
    const n = foldText(name);
    return n === q || (q.length >= 3 && termMatches(n, q));
  });
}

export function checkSuggestion(s: RawSuggestion, list: AllergyList, dish: MenuDish, recipe?: CloudRecipe): GuardResult {
  if (typeof s.quote !== 'string') return { ok: false, why: 'no_quote' };
  const quote = s.quote.trim();
  const q = foldText(quote);
  // A Latin quote needs 3 letters (a one-letter or two-letter quote is in every text); a CJK or Thai quote may be one character.
  if (!q || q.length > 120 || (isLatinWord(q) && q.length < 3)) return { ok: false, why: 'no_quote' };
  const a = resolveAllergen(s.allergen, list);
  if (!a) return { ok: false, why: 'allergen_not_on_list' };
  const inMenu = menuTexts(dish).some((t) => foldText(t).includes(q));
  const inRecipe = recipeTexts(recipe).some((t) => foldText(t).includes(q));
  if (!inMenu && !inRecipe) return { ok: false, why: 'quote_not_in_text' };
  const via = tableMatch(quote, a) ? 'table' as const : namesRecipeIngredient(quote, recipe) ? 'recipe-ingredient' as const : null;
  if (!via) return { ok: false, why: 'quote_not_matching' };
  return { ok: true, allergen: a.label, quote, where: inMenu ? 'menu' : 'recipe', via };
}

export function reviewFinding(allergen: string, quote: string): Finding {
  return { mark: 'ask', kind: 'hidden', allergen, source: 'device', reason: `${REVIEW_REASON_PREFIX}: "${quote}" may contain ${allergen}` };
}

// ---------- the request ----------

const listLine = (list: AllergyList) =>
  [...list.allergens.map((id) => `${id} (${ALLERGEN_BY_ID[id]?.label ?? id})`), ...list.custom.map((c) => `${c} (custom)`)].join('; ');

export function reviewSchema(list: AllergyList): object {
  return {
    type: 'object',
    properties: {
      results: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            dish: { type: 'integer' },
            raise: { type: 'boolean' },
            allergen: { type: 'string', enum: ['none', ...list.allergens, ...list.custom] },
            quote: { type: 'string' },
            why: { type: 'string' },
          },
          required: ['dish', 'raise', 'allergen', 'quote', 'why'],
        },
      },
    },
    required: ['results'],
  };
}

const q = (s: string) => JSON.stringify(s);
export function dishBlock(n: number, dish: MenuDish, recipe?: CloudRecipe): string {
  const lines = [`Dish ${n}: name ${q(dish.name)}`];
  if (dish.nameEnglish && dish.nameEnglish !== dish.name) lines.push(`  English name: ${q(dish.nameEnglish)}`);
  const printed = [...dish.ingredients, ...(dish.ingredientsEnglish ?? []).filter(Boolean)];
  lines.push(`  Printed on the menu: ${printed.length ? printed.map(q).join(', ') : 'nothing but the name'}`);
  const rec = recipeTexts(recipe).slice(0, 40);
  lines.push(`  Typical recipe (public, not from the menu): ${rec.length ? rec.map(q).join(', ') : 'not available'}`);
  return lines.join('\n');
}

export function buildReviewPrompt(list: AllergyList, items: ReviewItem[]): string {
  return [
    'You help a parent check restaurant dishes for a child with food allergies. A rule check found nothing from the child\'s list in these dishes. Look again for something the rules missed.',
    `The child's allergy list: ${listLine(list)}.`,
    'For each dish below, decide whether the menu text or the typical recipe shows a real chance of an allergen from the list.',
    'Raise a dish only if you can copy words from the menu text or from the recipe ingredients that show the allergen. Copy the quote exactly, in the same language and script, character for character. Do not translate it. Do not quote words that are not written under that dish. If you cannot quote, set raise to false, allergen to "none" and quote to "".',
    'Never say a dish is safe. Only raise or do not raise.',
    'Reply with JSON only: {"results":[{"dish":number,"raise":boolean,"allergen":id from the list or "none","quote":exact words,"why":short reason}]}. One entry for every dish; add a second entry for a dish only if two list allergens apply.',
    '',
    ...items.map((it, k) => dishBlock(k + 1, it.dish, it.recipe)),
  ].join('\n');
}

/** Parse the model text into entries. Anything unreadable gives null (the batch is then not counted as checked). */
export function parseReview(text: string): { dish: number; sug: RawSuggestion }[] | null {
  let v: unknown;
  try { v = extractJson(text); } catch { return null; }
  const arr = Array.isArray(v) ? v : (v && typeof v === 'object' && Array.isArray((v as { results?: unknown }).results)) ? (v as { results: unknown[] }).results : null;
  if (!arr) return null;
  const out: { dish: number; sug: RawSuggestion }[] = [];
  for (const e of arr) {
    if (!e || typeof e !== 'object') continue;
    const o = e as Record<string, unknown>;
    const dish = typeof o.dish === 'number' ? o.dish : typeof o.dish === 'string' ? Number(o.dish) : NaN;
    if (!Number.isInteger(dish)) continue;
    const raise = o.raise === true || (typeof o.raise === 'string' && o.raise.trim().toLowerCase() === 'true');
    out.push({ dish, sug: { ...o, raise } });
  }
  return out;
}

// ---------- the run ----------

const withTimeout = <T>(run: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> => new Promise<T>((resolve, reject) => {
  const ctl = new AbortController();
  const t = setTimeout(() => { ctl.abort(); reject(new Error(`timed out after ${ms} ms`)); }, Math.max(1, ms));
  run(ctl.signal).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

export interface ReviewOutcome { raises: Map<number, Finding[]>; stats: ReviewStats; /** The `index` of every dish that was in a request the model answered. */ checkedIndexes: number[]; /** Each accepted raise with its evidence, for the runner and for tests. */ accepted: { index: number; allergen: string; quote: string; where: string; via: string; why: string }[]; /** Each discard, for the runner. */ rejected: { index: number; why: DiscardReason; allergen: string; quote: string }[] }

/**
 * Review the given dishes (all at "No listed allergen found") with the on-device model, in requests of `batch` dishes, one after
 * the other, with a limit per request and for the whole review. Never throws. Returns only findings that PASSED the guard.
 */
export async function reviewDishes(model: ReviewModel, items: ReviewItem[], list: AllergyList, o: { batch?: number; callMs?: number; totalMs?: number; now?: () => number; /** For the measurement runner: one call per request made, with the exact text and the reply. */ trace?: (e: { indexes: number[]; prompt: string; reply?: string; error?: string; ms: number }) => void } = {}): Promise<ReviewOutcome> {
  const now = o.now ?? Date.now;
  const batch = Math.max(1, o.batch ?? REVIEW_BATCH);
  const callMs = o.callMs ?? REVIEW_CALL_MS;
  const totalMs = o.totalMs ?? REVIEW_TOTAL_MS;
  const stats = emptyStats();
  stats.eligible = items.length;
  stats.limitSeconds = Math.round(totalMs / 100) / 10;
  const raises = new Map<number, Finding[]>();
  const accepted: ReviewOutcome['accepted'] = [];
  const rejected: ReviewOutcome['rejected'] = [];
  const checkedIndexes: number[] = [];
  const t0 = now();
  if (!list.allergens.length && !list.custom.length) { stats.unreviewed = items.length; return { raises, stats, checkedIndexes, accepted, rejected }; }
  const schema = reviewSchema(list);
  let checked = 0;
  for (let k = 0; k < items.length; k += batch) {
    const group = items.slice(k, k + batch);
    const left = totalMs - (now() - t0);
    if (left <= 0) { stats.timedOut = true; break; }
    stats.calls++;
    let text: string;
    const prompt = buildReviewPrompt(list, group);
    const c0 = now();
    try {
      text = await withTimeout((signal) => model.prompt(prompt, schema, { signal }), Math.min(callMs, left));
      o.trace?.({ indexes: group.map((g) => g.index), prompt, reply: text, ms: now() - c0 });
    } catch (e) {
      o.trace?.({ indexes: group.map((g) => g.index), prompt, error: (e as Error).message, ms: now() - c0 });
      stats.failedCalls++;
      if (/timed out/.test((e as Error).message)) stats.timedOut = true;
      continue;
    }
    const parsed = parseReview(text);
    if (!parsed) { stats.failedCalls++; continue; }
    checked += group.length;
    checkedIndexes.push(...group.map((g) => g.index));
    for (const { dish: n, sug } of parsed) {
      const it = group[n - 1];
      if (!it || sug.raise !== true) continue;
      const g = checkSuggestion(sug, list, it.dish, it.recipe);
      if (!g.ok) {
        stats.discarded++; stats.discards[g.why]++;
        rejected.push({ index: it.index, why: g.why, allergen: String(sug.allergen ?? ''), quote: String(sug.quote ?? '') });
        continue;
      }
      const have = raises.get(it.index) ?? [];
      if (have.some((f) => f.allergen === g.allergen)) continue;
      have.push(reviewFinding(g.allergen, g.quote));
      raises.set(it.index, have);
      accepted.push({ index: it.index, allergen: g.allergen, quote: g.quote, where: g.where, via: g.via, why: typeof sug.why === 'string' ? sug.why.slice(0, 200) : '' });
    }
  }
  stats.checked = checked;
  stats.raised = raises.size;
  stats.unreviewed = Math.max(0, items.length - checked);
  stats.seconds = Math.round((now() - t0) / 100) / 10;
  return { raises, stats, checkedIndexes, accepted, rejected };
}

/** The receipt line ("What left this device"): counts only, no dish name. */
export function privateReviewLine(st: ReviewStats): string {
  if (st.skipped === 'off') return 'Private review: off (switched off by the app setting private_review). The rule marks stand.';
  if (st.skipped === 'no_model') return `Private review: skipped, no on-device model is ready here${st.note ? ` (${st.note})` : ''}. The rule marks stand. Nothing was sent.`;
  if (!st.eligible) return 'Private review: no dish needed it (no dish was at "No listed allergen found"). Nothing was sent.';
  const n = (k: number) => `${k} dish${k === 1 ? '' : 'es'}`;
  return `Private review: ${n(st.checked)} checked by the on-device model with your list on this device; ${st.raised} raised to Ask the kitchen; ${st.discarded} suggestion${st.discarded === 1 ? '' : 's'} discarded because the quote was not on the menu or recipe or did not fit your list.`
    + (st.unreviewed ? ` ${n(st.unreviewed)} not reviewed${st.timedOut ? ` (time limit ${st.limitSeconds} s)` : ''}: the rule marks stand.` : '')
    + ' Nothing was sent.';
}
