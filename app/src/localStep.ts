// OR12: the local text step. No model, no network: plain rules on the dishes the device model has already read.
// Switched by the address flag &local=1 (default off, see src/reading.ts). With the flag off nothing here runs.
//
// What it fixes (counted in kit/real-photos/OR4-DIAGNOSIS.md, development photos R01 to R14 only):
//  1. A dish title fused with its description ("name merged with description": 23 missed dishes). The line is split at the first
//     description cue: a dash or colon after a short title, "with" / "w" / "served" / "topped", a comma in a long line, or a price.
//     The description becomes ingredient words (printed text, so the label rules still see them). A trailing price is removed from the name.
//  2. The same dish read twice (parts of one photo, or a model that repeats a line): equal after normalising, or text ratio >= 0.9,
//     and the same price when both have one. The first position is kept; the longer name wins.
//  3. Heading-shaped lines that are not dishes (the existing section-heading rule of src/core/core.ts, or a line ending in a colon),
//     only when the line carries no ingredients (a heading with words under it stays and is marked Ask the kitchen by the app).

import { isSectionHeading, type MenuDish, type ReadMenu } from './core/core';

export interface LocalStats { split: number; priceStripped: number; deduped: number; headings: number }

const CURRENCY = String.raw`(?:HK\$|US\$|CA\$|C\$|[$£€¥])`;
const hasCjk = (s: string) => /[぀-ヿ㐀-鿿가-힯]/.test(s);
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);

/** A price at the end of a name: needs a currency mark or two decimals (a bare "12" can be part of a name, e.g. "Set 12"). */
const TRAILING_PRICE = new RegExp(String.raw`\s*(?:\.{2,}\s*|[-–—]\s*)?(${CURRENCY}\s?\d{1,4}(?:[.,]\d{1,2})?|\d{1,4}[.,]\d{2}|\d{1,4}\s?(?:元|円|HKD|RMB))\s*$`, 'i');
/** A price in the middle of a line, followed by the description. */
const MID_PRICE = new RegExp(String.raw`^(.{3,}?)\s+(${CURRENCY}\s?\d{1,4}(?:[.,]\d{1,2})?|\d{1,4}[.,]\d{2})\s+(\S.{7,})$`, 'i');

const priceKey = (p: string) => p.replace(/[^\d.,]/g, '').replace(',', '.');

/** Cues that start a description, English only ("con", "avec" and the like are ordinary title words, so they are not cues). "w" must stand alone. */
const STRONG_CUE = /\s(?:served|topped|on a bed of|comes with|accompanied by)\s/i;
const WEAK_CUE = /\s(?:with|w\/|w)\s/i;
/** A trailing allergen or diet mark such as "(n)" or "(g)": kept as an ingredient word when a line is split. */
const MARK = /\s*\(([a-z]{1,2})\)\.?\s*$/i;
const CONNECTORS = new Set(['with', 'and', 'or', 'of', 'in', 'on', 'at', 'for', 'et', 'ou', 'à', 'a', 'au', 'aux', 'de', 'du', 'des', 'la', 'le', 'les', 'en', 'con', 'y', 'o', 'al', 'del', 'e', 'di', 'da', 'alla', 'mit', 'und', 'oder']);
const isCap = (w: string) => /^[^\p{L}\p{N}]*[\p{Lu}\p{N}]/u.test(w);
const isWordy = (w: string) => /\p{L}/u.test(w);
const DASH_CUE = /\s[-–—]\s|:\s|：\s*/;

interface Split { title: string; rest: string }

function cut(s: string, at: number, len: number): Split { return { title: s.slice(0, at).trim().replace(/[,;:\-–—]+$/, '').trim(), rest: s.slice(at + len).trim() } }

/**
 * Title Case words, then a run of lowercase words to the end (the description, 3 words or more counting the capitalised word that moves into it). The title is every capitalised word before the run;
 * with 3 or more of them the last one starts the description ("Chicken Satay | Grilled chicken skewers"). Not used when a lowercase
 * connector sits inside the capitalised part, or when the run starts with "with" (then the whole line is an ordinary title).
 */
export function titleCaseCut(name: string): Split | undefined {
  if (hasCjk(name) || name.length < 28) return undefined;
  const m = MARK.exec(name);
  const body = (m ? name.slice(0, m.index) : name).replace(/[.\s]+$/, '');
  const w = words(body);
  let r = 0;
  while (r < w.length && isCap(w[r])) r++;
  if (r < 2 || r >= w.length) return undefined;
  const run = w.slice(r);
  if (run.length + (r >= 3 ? 1 : 0) < 3 || run.some((x) => isWordy(x) && isCap(x))) return undefined;
  if (/^with$/i.test(run[0])) return undefined;
  // A title with 2 capitalised words followed by a connector is an ordinary title in any language ("Olives Kalamata et fromage feta").
  if (r < 3 && CONNECTORS.has(run[0].toLowerCase())) return undefined;
  const t = r >= 3 ? r - 1 : r;
  return { title: w.slice(0, t).join(' '), rest: w.slice(t).join(' ') + (m ? ` (${m[1]})` : '') };  // the mark goes with the description
}

/** Where a fused line should be cut, or undefined. Order: dash/colon, with-words, comma in a long line. */
function findCut(name: string): Split | undefined {
  const cjk = hasCjk(name);
  // A name in two scripts ("Grilled Eggplant 烤茄子") is a bilingual title, not a title and a description.
  if (cjk && /[A-Za-z]{3,}/.test(name)) return undefined;
  // Two dashes or colons = a list of choices ("Pistache - Fraise - Framboise"), not a title and a description.
  const dash = (name.match(new RegExp(DASH_CUE.source, 'g')) ?? []).length === 1 ? DASH_CUE.exec(name) : null;
  if (dash) {
    const s = cut(name, dash.index, dash[0].length);
    const okTitle = cjk ? s.title.length >= 2 && s.title.length <= 12 : words(s.title).length >= 1 && words(s.title).length <= 6;
    const okRest = cjk ? s.rest.length >= 6 : s.rest.length >= 12 || words(s.rest).length >= 3;
    if (okTitle && okRest) return s;
  }
  if (cjk) {
    if (name.length >= 14) {
      const m = /[\s，、,]/.exec(name);
      if (m && m.index >= 2 && m.index <= 12 && name.length - m.index - 1 >= 6) return cut(name, m.index, 1);
    }
    return undefined;
  }
  // Title Case title followed by a lowercase description with no mark between them ("Chicken Satay Grilled chicken skewers").
  const tc = titleCaseCut(name);
  if (tc) return tc;
  if (name.length >= 30) {
    const strong = STRONG_CUE.exec(name);
    if (strong) {
      const s = cut(name, strong.index, strong[0].length);
      if (words(s.title).length >= 2 && words(s.title).length <= 9 && s.rest.length >= 6) return s;
    }
    // "with" is also an ordinary title word, so it counts only in a long line with a list of 2 or more after it and no choices in brackets; "w" and "w/" are abbreviations and need 1.
    const w = WEAK_CUE.exec(name);
    if (w && name.length >= 40) {
      const s = cut(name, w.index, w[0].length);
      if (words(s.title).length >= 2 && words(s.title).length <= 9 && s.rest.length >= 6 && !/[()]/.test(s.rest) && (s.rest.match(/,|\s&\s|\band\b/g) ?? []).length >= (/^\s*with\s*$/i.test(w[0]) ? 2 : 1)) return s;
    }
    const c = name.indexOf(',');
    if (c > 0 && name.length >= 45) {
      const s = cut(name, c, 1);
      if (words(s.title).length >= 3 && words(s.title).length <= 9 && s.rest.length >= 8 && !/[()]/.test(s.rest) && (s.rest.match(/,|\s&\s|\band\b/g) ?? []).length >= 2) return s;
    }
  }
  return undefined;
}

const items = (rest: string) => rest.split(/[,;、，；]|\s&\s|\s\+\s/).map((t) => t.replace(/^\s*(?:and|y|et|und)\s+/i, '').replace(/^[(\s]+|[)\s.]+$/g, '').trim()).filter((t) => t.length >= 2);

export interface Fused { dish: MenuDish; price?: string; split: boolean; priceStripped: boolean }

/** Split one dish whose name holds a description or a price. A dish that shows none of the cues is returned unchanged. */
export function splitFused(d: MenuDish): Fused {
  let name = d.name.replace(/\s+/g, ' ').trim();
  let price: string | undefined;
  let rest = '';
  let split = false, priceStripped = false;
  const mid = MID_PRICE.exec(name);
  if (mid) { name = mid[1].trim(); price = priceKey(mid[2]); rest = mid[3].trim(); split = true; priceStripped = true; }
  else {
    const tp = TRAILING_PRICE.exec(name);
    if (tp && tp.index >= 3 && /\p{L}{2}/u.test(name.slice(0, tp.index))) { price = priceKey(tp[1]); name = name.slice(0, tp.index).trim(); priceStripped = true; }
  }
  if (!rest) {
    const c = findCut(name);
    if (c) { name = c.title; rest = c.rest; split = true; }
  }
  // A price may also close the description ("Pad Thai - rice noodles, egg 12.50").
  if (rest) { const tp = TRAILING_PRICE.exec(rest); if (tp) { price ??= priceKey(tp[1]); rest = rest.slice(0, tp.index).trim(); priceStripped = true; } }
  if (!split && !priceStripped) return { dish: d, split: false, priceStripped: false };
  const mk = MARK.exec(rest);
  const added = items(mk ? rest.slice(0, mk.index) : rest);
  if (mk && added.length) added.push(`(${mk[1].toLowerCase()})`);
  const out: MenuDish = { ...d, name };
  if (d.nameEnglish !== undefined) {
    const same = d.nameEnglish.replace(/\s+/g, ' ').trim() === d.name.replace(/\s+/g, ' ').trim();
    out.nameEnglish = same ? name : splitFused({ ...d, name: d.nameEnglish, nameEnglish: undefined, ingredients: [] }).dish.name;
  }
  if (added.length) {
    const had = d.ingredientsEnglish ?? d.ingredients.map(() => '');
    out.ingredients = [...added, ...d.ingredients];
    out.ingredientsEnglish = [...added.map(() => ''), ...had];
  }
  return { dish: out, price, split, priceStripped };
}

const norm = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
function lev(a: string, b: string): number {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
/** Same dish for the de-duplication: equal after normalising or text ratio >= 0.9; both prices equal when both are known. */
export function sameDishLocal(a: { name: string; price?: string }, b: { name: string; price?: string }): boolean {
  if (a.price && b.price && a.price !== b.price) return false;
  const x = norm(a.name), y = norm(b.name);
  if (!x || !y) return false;
  if (x === y) return true;
  return 1 - lev(x, y) / Math.max(x.length, y.length) >= 0.9;
}

const isHeadingLine = (d: MenuDish) => d.ingredients.length === 0 && (isSectionHeading(d) || /[:：]\s*$/.test(d.name.trim()));

/** The whole local step on one read. Returns the input unchanged when it would leave no dish. */
export function localClean(menu: ReadMenu): { menu: ReadMenu; stats: LocalStats } {
  const stats: LocalStats = { split: 0, priceStripped: 0, deduped: 0, headings: 0 };
  const kept: { dish: MenuDish; price?: string }[] = [];
  for (const d of menu.dishes) {
    if (isHeadingLine(d)) { stats.headings++; continue; }
    const f = splitFused(d);
    if (f.split) stats.split++;
    if (f.priceStripped) stats.priceStripped++;
    const cur = { dish: f.dish, price: f.price };
    const at = kept.findIndex((k) => sameDishLocal({ name: k.dish.name, price: k.price }, { name: cur.dish.name, price: cur.price }));
    if (at >= 0) {
      stats.deduped++;
      const o = kept[at];
      const better = norm(cur.dish.name).length > norm(o.dish.name).length;
      const merged: MenuDish = better ? { ...cur.dish } : { ...o.dish };
      if (!merged.ingredients.length) { const other = better ? o.dish : cur.dish; if (other.ingredients.length) { merged.ingredients = other.ingredients; merged.ingredientsEnglish = other.ingredientsEnglish; } }
      kept[at] = { dish: merged, price: o.price ?? cur.price };
      continue;
    }
    kept.push(cur);
  }
  if (!kept.length) return { menu, stats: { split: 0, priceStripped: 0, deduped: 0, headings: 0 } };
  return { menu: { language: menu.language, dishes: kept.map((k) => k.dish) }, stats };
}
