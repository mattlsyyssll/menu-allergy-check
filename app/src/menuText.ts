// OR7a: the typed or pasted menu (second input route). Pure rules, no model, no network, no storage.
// The parent types dish names or pastes the menu text copied from a website. This file turns the text into the same
// `ReadMenu` the photo read produces, so the same cloud recipe lookup (dish names only), the same labelling and the same
// kitchen conversation run on it. The photo route is unchanged.
//
// What one line becomes (rules, in this order):
//   - blank lines, section headings ("Starters", "DESSERTS:", "小吃与甜品"), web addresses and phone numbers are skipped;
//   - a leading bullet or number ("1.", "12)", "A3.", "-", "•") is removed;
//   - a trailing price is removed when it carries a currency sign, has decimals, or follows dot leaders or a tab or two spaces
//     ("Chicken 65" keeps its 65);
//   - text after " - ", " – ", " — " or ": " (or in brackets) is the dish's printed description: it stays as printed ingredients,
//     split at commas and semicolons, so a printed "peanuts" still marks the dish;
//   - "宫保鸡丁 / Kung Pao Chicken" and "宫保鸡丁 (Kung Pao Chicken)" give the dish its English name;
//   - a line longer than 120 characters is prose, not a dish: skipped and counted;
//   - one single line with commas and no description separator ("Pad Thai, Green Curry, Mango Sticky Rice") is one dish per comma.
// At most 60 dishes (the same limit as the photo read). Notes tell the parent what was skipped.

import { hasNonLatinLetters, isSectionHeading, type MenuDish, type ReadMenu } from './core/core';

export const MAX_MENU_TEXT_CHARS = 8000;
export const MAX_TEXT_DISHES = 60;
const MAX_LINE = 120;

export interface ParsedMenuText extends ReadMenu {
  /** Plain-words notes for the parent: what was skipped or cut. */
  notes: string[];
}

const BULLET = /^\s*(?:[-•*·▪●○◦–—‣>]+|\(?\d{1,3}[.)、:：]|[A-Za-z]\d{0,2}[.)])\s+/;
const BULLET_NUMBER_ONLY = /^\s*\d{1,3}[.)、]\s*(?=\S)/;
const CURRENCY_END = /(?:(?:HK\$|US\$|CA\$|C\$|RMB|CNY|HKD|USD|CAD|EUR|GBP|[$£€¥￥])\s*\d+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?\s*(?:元|円|块|塊|蚊|฿|[$£€¥￥]|HKD|RMB|USD|CAD))\s*$/i;
const LEADER_END = /(?:\.{2,}|…+|\t+|\s{2,}|·{2,})\s*\d+(?:[.,]\d{1,2})?\s*$/;
const DECIMAL_END = /\s\d+[.,]\d{2}\s*$/;
const URLISH = /(?:https?:\/\/|www\.|@[a-z0-9-]+\.[a-z]{2,}|\.(?:com|net|org|hk|ca|cn)\b)/i;
const PHONEISH = /^\+?[\d\s().-]{7,}$/;

function stripPrice(s: string): string {
  let t = s;
  for (let i = 0; i < 2; i++) {
    const before = t;
    t = t.replace(CURRENCY_END, '').replace(LEADER_END, '').replace(DECIMAL_END, '');
    t = t.replace(/[\s.…·:：-]+$/u, '');
    if (t === before) break;
  }
  return t;
}

function splitList(s: string): string[] {
  return s.split(/[,;、，；]/).map((x) => x.replace(/^\s*(?:with|and|served with|topped with)\s+/i, '').trim()).filter((x) => x && x.length <= 60);
}

/** A rough guess of the menu language from the dish names: script first, then a few common Latin-script words. */
export function guessMenuLanguage(names: string[]): string {
  const text = names.join(' ');
  if (/[぀-ヿ]/.test(text)) return 'ja';
  if (/[가-힯]/.test(text)) return 'ko';
  if (/[฀-๿]/.test(text)) return 'th';
  if (/[一-鿿]/.test(text)) return 'zh';
  const words = text.toLowerCase().normalize('NFC').split(/[^\p{L}]+/u).filter(Boolean);
  const SETS: Record<string, string[]> = {
    es: ['de', 'con', 'el', 'la', 'los', 'las', 'pollo', 'arroz', 'queso', 'ensalada', 'carne', 'frito', 'del', 'al', 'y'],
    fr: ['de', 'du', 'des', 'aux', 'au', 'le', 'la', 'les', 'poulet', 'fromage', 'salade', 'sauce', 'et', 'tarte', 'frites'],
    it: ['di', 'con', 'alla', 'al', 'il', 'la', 'pollo', 'formaggio', 'insalata', 'pasta', 'spaghetti', 'risotto', 'e', 'della'],
    en: ['the', 'with', 'and', 'chicken', 'beef', 'pork', 'rice', 'noodles', 'salad', 'soup', 'fried', 'grilled', 'cheese', 'sauce', 'cake', 'fish'],
  };
  let best = ''; let bestScore = 0; let second = 0;
  for (const [lang, set] of Object.entries(SETS)) {
    const score = words.filter((w) => set.includes(w)).length;
    if (score > bestScore) { second = bestScore; bestScore = score; best = lang; } else if (score > second) second = score;
  }
  if (/[ñ¿¡]/.test(text) && bestScore - second < 2 && (SETS.es.some((w) => words.includes(w)))) return 'es';
  return bestScore >= 1 && bestScore > second ? best : '';
}

function oneLine(raw: string): { name: string; english?: string; description: string[] } | null {
  let t = raw.replace(/ /g, ' ').replace(/[ \t]+$/g, '');
  if (!t.trim()) return null;
  t = stripPrice(t.replace(BULLET, '').replace(BULLET_NUMBER_ONLY, '')).trim();
  if (!t) return null;
  let description: string[] = [];
  let english: string | undefined;
  // Brackets: a Latin-only bracket after a non-Latin name is its English name; any other bracket is the description.
  const br = t.match(/^(.*?)\s*[(（]([^()（）]{1,100})[)）]\s*(.*)$/);
  if (br && br[1]) {
    const inside = br[2].trim();
    const rest = br[3].trim();
    if (hasNonLatinLetters(br[1]) && !hasNonLatinLetters(inside) && /[A-Za-z]{3,}/.test(inside)) { english = inside; t = `${br[1]} ${rest}`.trim(); }
    else { description = splitList(inside); t = `${br[1]} ${rest}`.trim(); }
  }
  const sep = t.match(/^(.+?)(?:\s+[-–—]\s+|\s*[:：]\s+)(.+)$/);
  if (sep && sep[1].trim()) { t = sep[1].trim(); description = [...description, ...splitList(sep[2])]; }
  const slash = t.match(/^(.+?)\s*[/|]\s*(.+)$/);
  if (slash && hasNonLatinLetters(slash[1]) && !hasNonLatinLetters(slash[2]) && /[A-Za-z]{3,}/.test(slash[2])) { t = slash[1].trim(); english = english ?? slash[2].trim(); }
  const name = t.replace(/\s+/g, ' ').replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();
  if (!name || name.length > 100) return null;
  return { name, english, description };
}

/** Turn typed or pasted menu text into dishes. Never throws; an empty result has a note saying why. */
export function parseMenuText(raw: string): ParsedMenuText {
  const notes: string[] = [];
  let text = (raw ?? '').normalize('NFC');
  if (text.length > MAX_MENU_TEXT_CHARS) { text = text.slice(0, MAX_MENU_TEXT_CHARS); notes.push(`The text was cut at ${MAX_MENU_TEXT_CHARS} characters.`); }
  let lines = text.split(/\r?\n/);
  const nonBlank = lines.filter((l) => l.trim());
  // One single line of names separated by commas: one dish per name.
  if (nonBlank.length === 1 && !/\s[-–—]\s|[:：]\s|[(（]/.test(nonBlank[0]) && (nonBlank[0].match(/[,;、，；]/g) ?? []).length >= 1) {
    lines = nonBlank[0].split(/[,;、，；]/);
  }
  const dishes: MenuDish[] = [];
  let skippedLong = 0;
  let skippedOther = 0;
  let cut = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.length > MAX_LINE) { skippedLong++; continue; }
    if (URLISH.test(trimmed) || PHONEISH.test(trimmed) || !/\p{L}/u.test(trimmed)) { skippedOther++; continue; }
    const one = oneLine(line);
    if (!one) { skippedOther++; continue; }
    const looksHeading = isSectionHeading({ name: one.name, nameEnglish: one.english, ingredients: [] }) || (/[:：]\s*$/.test(trimmed) && one.description.length === 0);
    if (looksHeading) { skippedOther++; continue; }
    if (dishes.some((d) => d.name.toLowerCase() === one.name.toLowerCase())) continue;
    if (dishes.length >= MAX_TEXT_DISHES) { cut = true; break; }
    const dish: MenuDish = { name: one.name, ingredients: one.description };
    if (one.english) dish.nameEnglish = one.english;
    dishes.push(dish);
  }
  if (cut) notes.push(`Only the first ${MAX_TEXT_DISHES} dishes were used. Check the rest in a second run.`);
  if (skippedLong) notes.push(`${skippedLong} long line${skippedLong === 1 ? ' was' : 's were'} skipped (more than ${MAX_LINE} characters: this looks like a paragraph, not a dish).`);
  if (skippedOther) notes.push(`${skippedOther} line${skippedOther === 1 ? ' was' : 's were'} skipped (section headings, web addresses, phone numbers or lines with no letters).`);
  if (dishes.length === 0) notes.push('No dish names were found. Type one dish per line.');
  return { language: guessMenuLanguage(dishes.map((d) => d.nameEnglish ?? d.name)), dishes, notes };
}
