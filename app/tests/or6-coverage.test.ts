// OR6 (owner review B1): the unread-dish notice. The signals are the read itself (failed part, short read) and a rough
// text-line count of the photo. An unread dish never gets a label, and certainly not a green one.
import { describe, expect, it } from 'vitest';
import { assessCoverage, estimateTextLines, explainedLines, UNREAD_DETAIL, UNREAD_NOTICE, UNREAD_ROW, LINES_FLOOR, LINES_PER_DISH_RATIO } from '../src/coverage';
import { runCheck, type DeviceEngine } from '../src/pipeline';
import { MARK_LABEL } from '../src/core/core';
import { makeTiledDevice } from '../src/reading';

/** A white image with `bands` rows of dark "text" (alternating pixels) in each half, evenly spaced. */
function textImage(w: number, h: number, bandsLeft: number, bandsRight: number) {
  const data = new Uint8Array(w * h).fill(255);
  const paint = (x0: number, x1: number, n: number) => {
    const pitch = Math.floor(h / (n + 1));
    for (let i = 1; i <= n; i++) {
      const y0 = i * pitch - 4;
      for (let y = y0; y < y0 + 8; y++) for (let x = x0 + 10; x < x1 - 10; x++) data[y * w + x] = ((x >> 1) + y) % 2 === 0 ? 0 : 255;
    }
  };
  paint(0, Math.floor(w / 2), bandsLeft);
  paint(Math.floor(w / 2), w, bandsRight);
  return { data, width: w, height: h };
}

describe('estimateTextLines', () => {
  it('a blank photo has no lines', () => expect(estimateTextLines({ data: new Uint8Array(400 * 400).fill(255), width: 400, height: 400 })).toBe(0));
  it('counts bands of text in each half and adds them', () => {
    expect(estimateTextLines(textImage(800, 800, 5, 0))).toBe(5);
    expect(estimateTextLines(textImage(800, 800, 6, 4))).toBe(10);
    expect(estimateTextLines(textImage(800, 800, 12, 12))).toBe(24);
  });
});

describe('assessCoverage', () => {
  const flags = { shortRead: false, partsFailed: false, deviceFailed: false };
  const dishes = (n: number) => Array.from({ length: n }, (_, i) => ({ dish: { name: `d${i}`, ingredients: [] }, decision: null, state: 'done' as const }));

  it('is quiet when nothing points to a gap', () => {
    expect(assessCoverage({ dishes: dishes(10), readFlags: flags }, 12).incomplete).toBe(false);
    expect(assessCoverage({ dishes: dishes(10), readFlags: flags }).incomplete).toBe(false);
  });
  it('fires when a part of the photo failed, the read stopped, or the read was very short', () => {
    expect(assessCoverage({ dishes: dishes(9), readFlags: { ...flags, partsFailed: true } }).reasons.join(' ')).toMatch(/part of the photo/);
    expect(assessCoverage({ dishes: dishes(3), readFlags: { ...flags, deviceFailed: true } }).incomplete).toBe(true);
    expect(assessCoverage({ dishes: dishes(2), readFlags: { ...flags, shortRead: true } }).reasons.join(' ')).toMatch(/Only 2 dishes found/);
  });
  it('fires when the photo holds far more lines of text than dishes were read, and not at the boundary below it', () => {
    const n = 5;
    const edge = LINES_PER_DISH_RATIO * (1 + n) + LINES_FLOOR; // dishes() has no printed ingredients: heading + one name line each
    expect(assessCoverage({ dishes: dishes(n), readFlags: flags }, Math.ceil(edge)).incomplete).toBe(true);
    expect(assessCoverage({ dishes: dishes(n), readFlags: flags }, Math.floor(edge) - 1).incomplete).toBe(false);
    expect(assessCoverage({ dishes: dishes(1), readFlags: flags }, 5).incomplete).toBe(false); // under 6 lines: too few to say
  });
  it('the app sample menu (14 lines, 6 dishes, 5 with printed ingredients) does not fire: a description line is not a dish', () => {
    const sample = Array.from({ length: 6 }, (_, i) => ({ dish: { name: `d${i}`, ingredients: i === 4 ? [] : ['x'] }, decision: null, state: 'done' as const }));
    expect(explainedLines(sample)).toBe(12);
    expect(assessCoverage({ dishes: sample, readFlags: flags }, 14).incomplete).toBe(false);
    // The old rule (1.3 lines per dish + 2) fired on the same read.
    expect(14 >= 1.3 * 6 + 2).toBe(true);
  });
  it('the notice says what the owner review asked for, and the unread row is not a mark', () => {
    expect(UNREAD_NOTICE).toBe('Some dishes may not have been read — check the rest with the kitchen.');
    expect(UNREAD_DETAIL).toMatch(/no label/);
    expect(Object.values(MARK_LABEL)).not.toContain(UNREAD_ROW.badge);
    expect(UNREAD_ROW.badge).toBe('No label');
  });
});

describe('the read feeds the flags', () => {
  const dev = (json: unknown): DeviceEngine => ({ async readMenu() { return JSON.stringify(json); } });
  const one = { language: 'en', dishes: [{ name: 'Pad Thai', ingredients: [] }] };

  it('a one-dish read sets shortRead, and an unread dish has no row at all (so no green label)', async () => {
    const s = await runCheck({ imageDataUrl: 'x', list: { allergens: ['peanut'], custom: [] }, device: dev(one), retries: 0 });
    expect(s.readFlags.shortRead).toBe(true);
    expect(s.dishes.map((d) => d.dish.name)).toEqual(['Pad Thai']);
    expect(assessCoverage(s).incomplete).toBe(true);
    // The one dish that was read has no printed ingredients and no cloud step: it is "Ask the kitchen", never green.
    expect(s.dishes[0].decision?.mark).toBe('ask');
  });
  it('a failed part of a tiled read sets partsFailed', async () => {
    const many = { language: 'en', dishes: ['A', 'B', 'C', 'D'].map((name) => ({ name, ingredients: [] })) };
    let call = 0;
    const inner: DeviceEngine = { async readMenu() { call++; if (call <= 2) throw new Error('part broke'); return JSON.stringify(many); } };
    const rect = { x: 0, y: 0, w: 10, h: 10 };
    const tiled = makeTiledDevice(inner, [{ rect, dataUrl: 'a' }, { rect: { ...rect, y: 10 }, dataUrl: 'b' }], { tileMs: 1000, tileRetries: 1 });
    const s = await runCheck({ imageDataUrl: 'x', list: { allergens: ['peanut'], custom: [] }, device: tiled, deviceRetries: 0, retries: 0 });
    expect(s.readFlags.partsFailed).toBe(true);
    expect(assessCoverage(s).incomplete).toBe(true);
  });
  it('a complete read raises no flag', async () => {
    const many = { language: 'en', dishes: ['A', 'B', 'C', 'D'].map((name) => ({ name, ingredients: ['rice'] })) };
    const s = await runCheck({ imageDataUrl: 'x', list: { allergens: ['peanut'], custom: [] }, device: dev(many) });
    expect(s.readFlags).toEqual({ shortRead: false, partsFailed: false, deviceFailed: false });
  });
});

/**
 * Calibration on the 21 real photos that have a key and a read result (kit/real-photos R01-R12, kit/real-photos-heldout H01-H07, H09, H10;
 * H08 has no read report). Read = saved runs real-or4-base.json and held-or4-base.json; lines = estimateTextLines at 1280 px (Python replica,
 * bicubic resize); ing = read dishes that came with printed ingredients; found/key = certain key dishes found (build 9c scorer).
 * Low recall = fewer than 60% of the key's certain dishes found. Measured by scripts/or6b-calibrate.ts (BUILD-NOTES Round 14b).
 */
const CAL: Record<string, { lines: number; read: number; ing: number; found: number; key: number }> = {
  R01: { lines: 6, read: 4, ing: 4, found: 3, key: 3 }, R02: { lines: 29, read: 11, ing: 11, found: 5, key: 14 }, R03: { lines: 24, read: 11, ing: 11, found: 2, key: 12 },
  R04: { lines: 28, read: 14, ing: 6, found: 6, key: 9 }, R05: { lines: 25, read: 9, ing: 5, found: 4, key: 4 }, R06: { lines: 59, read: 29, ing: 29, found: 24, key: 29 },
  R07: { lines: 12, read: 22, ing: 9, found: 2, key: 21 }, R08: { lines: 52, read: 11, ing: 10, found: 7, key: 14 }, R09: { lines: 24, read: 7, ing: 7, found: 0, key: 4 },
  R10: { lines: 37, read: 36, ing: 14, found: 17, key: 31 }, R11: { lines: 67, read: 39, ing: 39, found: 19, key: 45 }, R12: { lines: 16, read: 26, ing: 0, found: 16, key: 22 },
  H01: { lines: 27, read: 38, ing: 0, found: 27, key: 31 }, H02: { lines: 33, read: 8, ing: 7, found: 3, key: 8 }, H03: { lines: 26, read: 6, ing: 6, found: 5, key: 5 },
  H04: { lines: 22, read: 8, ing: 8, found: 6, key: 6 }, H05: { lines: 17, read: 4, ing: 4, found: 0, key: 2 }, H06: { lines: 10, read: 24, ing: 0, found: 10, key: 27 },
  H07: { lines: 27, read: 9, ing: 9, found: 3, key: 11 }, H09: { lines: 9, read: 18, ing: 18, found: 6, key: 14 }, H10: { lines: 23, read: 50, ing: 29, found: 21, key: 32 },
};
describe('calibration on real photos (the notice is a caution, not a count)', () => {
  const fires = (c: { lines: number; read: number; ing: number }) => assessCoverage({ dishes: Array.from({ length: c.read }, (_, i) => ({ dish: { name: 'x', ingredients: i < c.ing ? ['y'] : [] }, decision: null, state: 'done' as const })), readFlags: { shortRead: false, partsFailed: false, deviceFailed: false } }, c.lines).incomplete;
  const low = Object.values(CAL).filter((c) => c.found / c.key < 0.6);
  it('flags 4 of the 12 photos where the read found under 60% of the dishes (was 8 of 12 before round 14b)', () => {
    expect(low.length).toBe(12);
    expect(low.filter(fires).length).toBe(4);
  });
  it('fires on 2 of the 9 photos where the read found 60% or more (was 5 of 9 before round 14b)', () => {
    const rest = Object.values(CAL).filter((c) => c.found / c.key >= 0.6);
    expect(rest.length).toBe(9);
    expect(rest.filter(fires).length).toBe(2);
  });
});
