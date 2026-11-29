// OR38: "See it on your photo". The matcher is pure: lines of recognised text with their boxes in, the best line(s) for a dish name out.
import { describe, expect, it } from 'vitest';
import { MATCH_MIN, cropRect, fold, locateDish, nameScore, unionBox } from '../src/dishLocator';
import type { OcrLines } from '../src/privateBoundary';

const line = (text: string, top: number, left = 100, width = 400, height = 30) => ({ text, box: { left, top, width, height } });
const pic = (...lines: ReturnType<typeof line>[]): OcrLines => ({ width: 1000, height: 1400, lines });

describe('dish locator', () => {
  it('folds case, accents, spaces and punctuation', () => {
    expect(fold('Crème  Brûlée!')).toBe('cremebrulee');
    expect(fold('宫保 鸡丁')).toBe('宫保鸡丁');
  });
  it('finds the exact line and returns its box', () => {
    const m = locateDish({ name: 'Green Curry' }, pic(line('Pad Thai 12.00', 100), line('Green Curry 14.00', 160), line('Spring Rolls 8.00', 220)));
    expect(m?.lineIndexes).toEqual([1]);
    expect(m?.boxes[0].top).toBe(160);
    expect(m?.score).toBeGreaterThanOrEqual(MATCH_MIN);
  });
  it('tolerates one or two wrong letters from the text program', () => {
    const m = locateDish({ name: 'Spaghetti alle vongole' }, pic(line('Spaghetti alle vongoie', 300)));
    expect(m?.lineIndexes).toEqual([0]);
  });
  it('matches the native script and uses the English name when the printed name is not found', () => {
    expect(locateDish({ name: '宫保鸡丁', nameEnglish: 'Kung Pao Chicken' }, pic(line('宫保鸡丁 38', 100)))?.via).toBe('name');
    expect(locateDish({ name: '宫保鸡丁', nameEnglish: 'Kung Pao Chicken' }, pic(line('Kung Pao Chicken  38', 100)))?.via).toBe('english');
  });
  it('joins two stacked lines for a name that wraps, and not two lines far apart', () => {
    const wrap = locateDish({ name: 'Grilled Chicken with Lemon Herb Sauce' }, pic(line('Grilled Chicken with', 100), line('Lemon Herb Sauce', 135)));
    expect(wrap?.lineIndexes).toEqual([0, 1]);
    const far = locateDish({ name: 'Grilled Chicken with Lemon Herb Sauce' }, pic(line('Grilled Chicken with', 100), line('Lemon Herb Sauce', 900)));
    expect(far?.lineIndexes.length ?? 1).toBe(1);
  });
  it('returns null when no line is near, and for no lines at all', () => {
    expect(locateDish({ name: 'Tiramisu' }, pic(line('Pad Thai 12.00', 100), line('Green Curry 14.00', 160)))).toBeNull();
    expect(locateDish({ name: 'Tiramisu' }, undefined)).toBeNull();
    expect(locateDish({ name: 'Tiramisu' }, pic())).toBeNull();
  });
  it('a one or two character name must appear as written', () => {
    expect(nameScore('豆卜', '豆卜 12')).toBe(1);
    expect(nameScore('豆卜', '豆腐 12')).toBe(0);
  });
  it('a line much longer than the name does not match by chance', () => {
    expect(nameScore('Rice', 'Steamed jasmine rice served with seasonal vegetables and a choice of house sauce')).toBeLessThan(MATCH_MIN + 0.3);
    expect(locateDish({ name: 'Beef Noodle Soup' }, pic(line('Our kitchen uses fresh local produce every single day and never frozen fish or meat', 100)))).toBeNull();
  });
  it('the crop is inside the picture, holds the box, and is wide enough to read around a short name', () => {
    const b = { left: 900, top: 10, width: 90, height: 24 };
    const r = cropRect(b, 1000, 1400);
    expect(r.x).toBeGreaterThanOrEqual(0); expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.x + r.w).toBeLessThanOrEqual(1000); expect(r.y + r.h).toBeLessThanOrEqual(1400);
    expect(r.x).toBeLessThanOrEqual(b.left); expect(r.x + r.w).toBeGreaterThanOrEqual(b.left + b.width);
    expect(r.y).toBeLessThanOrEqual(b.top); expect(r.y + r.h).toBeGreaterThanOrEqual(b.top + b.height);
    expect(r.w).toBeGreaterThanOrEqual(24 * 12 - 1);
  });
  it('unionBox covers every box', () => {
    expect(unionBox([{ left: 10, top: 10, width: 50, height: 10 }, { left: 20, top: 30, width: 100, height: 10 }])).toEqual({ left: 10, top: 10, width: 110, height: 30 });
  });
});

describe('Traditional and Simplified Chinese compare equal', () => {
  it('a Traditional dish name finds the Simplified text of the same dish', () => {
    expect(fold('單拼小鍋米線')).toBe(fold('单拼小锅米线'));
    const m = locateDish({ name: '雙拼小鍋米線' }, pic(line('单拼小锅米线 One dish HK$41', 100), line('双拼小锅米线 Two dishes HK$47', 160)));
    expect(m?.lineIndexes).toEqual([1]);
  });
});

describe('a row of several dishes side by side', () => {
  it('finds a specific name inside a long line, but not a short common word', () => {
    expect(nameScore('PIGS IN BLANKETS', 'SICILIAN OLIVES 5 VG GF PIGS IN BLANKETS 8')).toBeGreaterThanOrEqual(MATCH_MIN);
    expect(nameScore('單拼小鍋米線', '單拼小锅米線One dish HK$41 單拼捞米線Onedish')).toBeGreaterThanOrEqual(MATCH_MIN);
    expect(nameScore('Rice', 'Steamed jasmine rice served with seasonal vegetables and a choice of house sauce')).toBeLessThan(MATCH_MIN);
  });
});
