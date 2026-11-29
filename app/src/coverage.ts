// Unread-dish recovery (OR6, owner review B1). The device read can miss dishes without any error: on 21 real photos the app
// found about 44% of the printed dish names, and a missed dish is simply absent from the list. Absent is not safe.
//
// This file decides when the app says "Some dishes may not have been read" and estimates, from the photo, how many text lines
// the menu holds. It never claims to know which dishes were missed, and an unread dish never gets a label.
//
// The text-line estimate is a rough signal and is described that way: it counts bands of text in the photo (rows where many
// pixels change brightness over a short distance) in each half of the photo.
// Round 14b: a dish with a printed description takes two lines (name and description), so the lines the read explains are counted from
// the read's own structure (scripts/or6b-rule.md, BUILD-NOTES Round 14b). Measured on the 21 real photos with key counts
// (tests/or6-coverage.test.ts): it flags 4 of the 12 photos where the read found under 60% of the dishes and 2 of the 9 others,
// and it stays quiet on the app's own sample menu and on 53 of 56 synthetic menus read in full. The notice is a caution, not a
// count of missing dishes.

import type { CheckState } from './pipeline';

export const UNREAD_NOTICE = 'Some dishes may not have been read — check the rest with the kitchen.';
export const UNREAD_DETAIL = 'The app reads a menu photo on this device and cannot tell which dishes it missed. A dish that is not listed below has no label, because the app did not check it: ask the kitchen about it.';
/** The row shown after the read dishes when the notice is up. It is never one of the three marks and never green. */
export const UNREAD_ROW = { title: 'Dishes the app did not read', badge: 'No label' } as const;

/** Brightness values 0..255, row by row. */
export interface GrayImage { data: ArrayLike<number>; width: number; height: number }

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.min(sorted.length - 1, lo + 1);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** Count bands of text in a vertical strip of the image (x from x0 to x1). */
function bandsInStrip(img: GrayImage, x0: number, x1: number): number {
  const { data, width, height } = img;
  const dist = 3;
  const edge: number[] = new Array(height).fill(0);
  const w = x1 - x0;
  if (w <= dist || height < 8) return 0;
  for (let y = 0; y < height; y++) {
    let c = 0;
    const row = y * width;
    for (let x = x0; x < x1 - dist; x++) if (Math.abs(data[row + x + dist] - data[row + x]) > 40) c++;
    edge[y] = c / (w - dist);
  }
  const k = Math.max(3, Math.floor(height / 220));
  const sm: number[] = new Array(height).fill(0);
  // Same-size moving average, centred (matches numpy.convolve(..., mode='same') with a flat window).
  const half = Math.floor(k / 2);
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let j = 0; j < k; j++) {
      const idx = y + j - (k - 1 - half);
      if (idx >= 0 && idx < height) sum += edge[idx];
    }
    sm[y] = sum / k;
  }
  const th = Math.max(0.02, 0.3 * percentile([...sm].sort((a, b) => a - b), 0.9));
  const gap = Math.max(1, Math.floor(height / 300));
  const minH = Math.max(2, Math.floor(height / 250));
  const runs: [number, number][] = [];
  let y = 0;
  while (y < height) {
    if (sm[y] > th) {
      let j = y;
      while (j < height && sm[j] > th) j++;
      runs.push([y, j]);
      y = j;
    } else y++;
  }
  const merged: [number, number][] = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last && r[0] - last[1] <= gap) last[1] = r[1]; else merged.push([r[0], r[1]]);
  }
  return merged.filter(([a, b]) => b - a >= minH).length;
}

/** Rough count of text lines in a menu photo: bands of text summed over the left and right half. */
export function estimateTextLines(img: GrayImage): number {
  const half = Math.floor(img.width / 2);
  return bandsInStrip(img, 0, half) + bandsInStrip(img, half, img.width);
}

export interface CoverageVerdict {
  /** True when the notice and the "read again" button are shown. */
  incomplete: boolean;
  /** Why, in plain words (shown under the notice). */
  reasons: string[];
}

/**
 * The notice fires when the photo holds this many times the lines the read explains, plus a floor. Lines the read explains =
 * one for the heading, one per read dish (its name) and one more per read dish that has printed ingredients (its description).
 * Chosen by the rule in scripts/or6b-rule.md: the smallest ratio at which the sample menu stays quiet and at most 10% of the
 * 56 synthetic menus fire when read in full.
 */
export const LINES_PER_DISH_RATIO = 1.4;
export const LINES_FLOOR = 2;
export const LINES_HEADING = 1;

/** Lines of text the read explains: heading, a name line per dish, a description line per dish that has printed ingredients. */
export function explainedLines(dishes: { dish: { ingredients?: unknown[] } }[]): number {
  return LINES_HEADING + dishes.length + dishes.filter((d) => (d.dish.ingredients?.length ?? 0) > 0).length;
}

/**
 * Decide from what the read shows. Signals: a part of the photo could not be read; the device read failed after some dishes were seen;
 * a very short read; or far more text lines in the photo than the read explains. `textLines` is undefined when no photo estimate exists. `ratio` defaults to the built-in value; Remote Config may change it (src/settings.ts, OR7a).
 */
export function assessCoverage(state: Pick<CheckState, 'dishes' | 'readFlags'>, textLines?: number, ratio: number = LINES_PER_DISH_RATIO): CoverageVerdict {
  const reasons: string[] = [];
  const n = state.dishes.length;
  if (state.readFlags.partsFailed) reasons.push('A part of the photo could not be read.');
  if (state.readFlags.deviceFailed) reasons.push('The read stopped before the end of the menu.');
  if (state.readFlags.shortRead) reasons.push(`Only ${n} dish${n === 1 ? '' : 'es'} found.`);
  if (typeof textLines === 'number' && textLines >= ratio * explainedLines(state.dishes) + LINES_FLOOR && textLines >= 6) {
    reasons.push(`The photo holds about ${textLines} lines of text, and ${n} dish${n === 1 ? ' was' : 'es were'} read.`);
  }
  return { incomplete: reasons.length > 0, reasons };
}
