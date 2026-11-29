// OR38 (W5): "See it on your photo". Pure functions that find, among the text lines the on-device text program read from the parent's own
// photo, the line or two lines that best match a dish name. No model, no network, no storage. The photo itself and the crop never leave
// this device (src/photoCrop.ts draws the crop; nothing in this file or that one is imported by any code that builds a request).
//
// Match rule (fixed before measuring):
//   - text is folded: Unicode NFKC, Traditional Chinese characters to Simplified (src/zhFold.ts), lower case, accents removed, only letters and digits kept (spaces and punctuation dropped, so Chinese,
//     Japanese and spaced Latin names compare alike);
//   - the score of a dish name against a line is the Dice score of the two character-pair sets (whole line). A name that is specific enough (3 or more
//     characters in Chinese, Japanese or Korean, 6 or more otherwise) is also compared with every stretch of the line about its own length (x 0.95), so a
//     price, a description or the next dish in a two-column row does not hide it. A shorter name uses 0.9 x the share of its pairs found in the line, only
//     while the line has at most 4 times as many pairs as the name;
//   - a name of 1 or 2 characters must appear inside the line as written (score 1 or 0);
//   - candidates are every single line and every pair of lines that are one above the other (a name that wraps onto two lines);
//     a pair must beat the best single line by more than 0.05;
//   - both the printed name and the English name are tried; the better score wins;
//   - below MATCH_MIN (0.62) there is no match: the row then says so and the dish is never hidden.
import type { OcrLine, OcrLines } from './privateBoundary';
import { foldZh } from './zhFold';
import type { Box } from './redact';

export const MATCH_MIN = 0.62;

export function fold(s: string): string {
  return foldZh(s.normalize('NFKC')).toLowerCase().normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}]+/gu, '');
}

function pairs(t: string): Map<string, number> {
  const m = new Map<string, number>();
  const chars = [...t];
  for (let i = 0; i + 1 < chars.length; i++) { const k = chars[i] + chars[i + 1]; m.set(k, (m.get(k) ?? 0) + 1); }
  return m;
}

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/u;
const dice = (pa: Map<string, number>, na: number, pb: Map<string, number>, nb: number): number => {
  let inter = 0;
  for (const [k, n] of pa) inter += Math.min(n, pb.get(k) ?? 0);
  return (2 * inter) / (na + nb);
};

/** Score 0 to 1 of how well `candidate` shows the dish name `name` (both raw text). */
export function nameScore(name: string, candidate: string): number {
  const a = fold(name), b = fold(candidate);
  if (!a || !b) return 0;
  const ca = [...a], cb = [...b];
  const la = ca.length, lb = cb.length;
  if (la <= 2) return b.includes(a) ? 1 : 0;
  if (lb < 2) return 0;
  const pa = pairs(a), na = la - 1;
  const whole = dice(pa, na, pairs(b), lb - 1);
  let best = whole;
  // A line with a price or a description after the name, or a row of several dishes side by side: compare the name with every stretch of the line of
  // about its own length. Only for names long enough to be specific (3 or more characters in Chinese, Japanese or Korean, 6 or more otherwise).
  const specific = CJK.test(a) ? la >= 3 : la >= 6;
  if (specific && lb > la + 1) {
    for (const w of [la, la + 2]) {
      for (let i = 0; i + w <= lb; i++) { const part = cb.slice(i, i + w).join(''); best = Math.max(best, 0.95 * dice(pa, na, pairs(part), w - 1)); }
    }
  } else if (lb - 1 <= 4 * na) {
    let inter = 0; const pb = pairs(b);
    for (const [k, n] of pa) inter += Math.min(n, pb.get(k) ?? 0);
    best = Math.max(best, 0.9 * (inter / na));
  }
  return best;
}

export interface DishMatch {
  /** 0 to 1. */
  score: number;
  /** Index of each matched line in the lines list (one or two). */
  lineIndexes: number[];
  /** The text of the matched line(s), as the device read it. */
  text: string;
  /** Box of each matched line, on the picture the lines were read from. */
  boxes: Box[];
  /** Which name matched: the printed name or the English name. */
  via: 'name' | 'english';
}

function stacked(a: OcrLine, b: OcrLine): boolean {
  const gap = b.box.top - (a.box.top + a.box.height);
  const overlap = Math.min(a.box.left + a.box.width, b.box.left + b.box.width) - Math.max(a.box.left, b.box.left);
  return gap < 1.5 * a.box.height && gap > -0.5 * a.box.height && overlap > 0;
}

/** The best line (or two stacked lines) for the dish, or null when none reaches MATCH_MIN. */
export function locateDish(dish: { name: string; nameEnglish?: string }, picture: OcrLines | undefined): DishMatch | null {
  if (!picture || !picture.lines.length) return null;
  const names: { text: string; via: 'name' | 'english' }[] = [{ text: dish.name, via: 'name' }];
  if (dish.nameEnglish && fold(dish.nameEnglish) !== fold(dish.name)) names.push({ text: dish.nameEnglish, via: 'english' });
  let best: DishMatch | null = null;
  const consider = (idx: number[], text: string, boxes: Box[], single: boolean) => {
    for (const n of names) {
      const s = nameScore(n.text, text);
      if (s < MATCH_MIN) continue;
      if (!best || s > best.score + (single ? 0 : 0.05)) best = { score: s, lineIndexes: idx, text, boxes, via: n.via };
    }
  };
  const L = picture.lines;
  for (let i = 0; i < L.length; i++) consider([i], L[i].text, [L[i].box], true);
  for (let i = 0; i + 1 < L.length; i++) if (stacked(L[i], L[i + 1])) consider([i, i + 1], `${L[i].text} ${L[i + 1].text}`, [L[i].box, L[i + 1].box], false);
  return best;
}

export function unionBox(boxes: Box[]): Box {
  const l = Math.min(...boxes.map((b) => b.left)), t = Math.min(...boxes.map((b) => b.top));
  const r = Math.max(...boxes.map((b) => b.left + b.width)), b = Math.max(...boxes.map((x) => x.top + x.height));
  return { left: l, top: t, width: r - l, height: b - t };
}

/** The region of the picture to show: the matched text with room around it, kept inside the picture. */
export function cropRect(box: Box, pictureW: number, pictureH: number): { x: number; y: number; w: number; h: number } {
  const padX = Math.max(box.width * 0.25, box.height * 1.2);
  const padY = box.height * 1.6;
  let w = Math.max(box.width + 2 * padX, box.height * 12);
  let h = box.height + 2 * padY;
  w = Math.min(w, pictureW); h = Math.min(h, pictureH);
  let x = box.left + box.width / 2 - w / 2;
  let y = box.top + box.height / 2 - h / 2;
  x = Math.max(0, Math.min(x, pictureW - w));
  y = Math.max(0, Math.min(y, pictureH - h));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}
