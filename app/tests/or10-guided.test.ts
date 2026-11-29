// OR10: guided capture. The local photo check (size, light, focus) on synthetic images, so the rule is tested without a browser.
// The thresholds themselves were set on the real photos (scripts/or10-calibrate.ts, scripts/or10-calibration.md).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MEASURE_SIDE, PHOTO_LINE, PHOTO_THRESHOLDS, laplacianVariance, measurePhoto, measureSize, percentile, photoWarning, rgbaToGray,
} from '../src/photoCheck';

const W = 640, H = 480;
/** A paper menu: light background, rows of dark "words" (random blocks), made with a fixed seed. */
function menu(opts: { paper?: number; ink?: number } = {}): Uint8Array {
  const paper = opts.paper ?? 225, ink = opts.ink ?? 30;
  const g = new Uint8Array(W * H).fill(paper);
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  for (let row = 0; row < 22; row++) {
    const y0 = 20 + row * 20;
    for (let x = 20; x < W - 20;) {
      const w = 6 + Math.floor(rnd() * 28);
      if (rnd() < 0.8) for (let y = y0; y < y0 + 10; y++) for (let x2 = x; x2 < Math.min(x + w, W - 20); x2++) g[y * W + x2] = ink;
      x += w + 6;
    }
  }
  return g;
}
function blur(g: Uint8Array, passes: number): Uint8Array {
  let a = g;
  for (let p = 0; p < passes; p++) {
    const b = new Uint8Array(a.length);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = 0, n = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const yy = y + dy, xx = x + dx;
        if (yy >= 0 && yy < H && xx >= 0 && xx < W) { s += a[yy * W + xx]; n++; }
      }
      b[y * W + x] = s / n;
    }
    a = b;
  }
  return a;
}
const scale = (g: Uint8Array, f: number) => g.map((v) => v * f);
const measure = (g: Uint8Array, ow = 1920, oh = 1440) => measurePhoto(g, W, H, ow, oh);

describe('the measures', () => {
  it('percentile of 8-bit values', () => {
    expect(percentile(new Uint8Array([10, 20, 30, 40]), 0.99)).toBe(40);
    expect(percentile(new Uint8Array(100).fill(7), 0.99)).toBe(7);
    expect(percentile(new Uint8Array(0), 0.99)).toBe(0);
  });
  it('Laplacian variance: flat 0, noisy or sharp high, tiny image 0', () => {
    expect(laplacianVariance(new Uint8Array(100).fill(128), 10, 10)).toBe(0);
    expect(laplacianVariance(new Uint8Array(4), 2, 2)).toBe(0);
    expect(laplacianVariance(menu(), W, H)).toBeGreaterThan(laplacianVariance(blur(menu(), 1), W, H));
  });
  it('rgbaToGray uses the same weights as the rest of the app', () => {
    expect([...rgbaToGray(new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]))]).toEqual([76, 149, 29, 255]);
  });
  it('the small copy is at most 640 px on its long side and never enlarged', () => {
    expect(measureSize(1920, 1440)).toEqual({ w: 640, h: 480 });
    expect(measureSize(1440, 1920)).toEqual({ w: 480, h: 640 });
    expect(measureSize(500, 300)).toEqual({ w: 500, h: 300 });
    expect(MEASURE_SIDE).toBe(640);
  });
});

describe('the warning (synthetic images)', () => {
  it('a bright, sharp menu gets no warning', () => {
    expect(photoWarning(measure(menu()))).toBeNull();
  });
  it('too small: by long side or short side, named before anything else', () => {
    expect(photoWarning(measure(menu(), 600, 450))?.problem).toBe('small');
    expect(photoWarning(measure(menu(), 1920, 300))?.problem).toBe('small');
    expect(photoWarning(measure(scale(menu(), 0.2), 600, 450))?.problem).toBe('small');
  });
  it('too dark: a menu photographed in dim light', () => {
    const w = photoWarning(measure(scale(menu(), 0.4)));
    expect(w?.problem).toBe('dark');
    expect(w?.line).toBe('The photo looks dark: retake near a light, menu filling the frame.');
  });
  it('too blurry: the same menu out of focus', () => {
    const w = photoWarning(measure(blur(menu(), 3)));
    expect(w?.problem).toBe('blurry');
    expect(w?.line).toMatch(/^The photo looks blurry: /);
  });
  it('a menu printed light on dark (low mean, bright text) is not called dark', () => {
    const m = measure(menu({ paper: 20, ink: 235 }));
    expect(m.bright99).toBeGreaterThanOrEqual(PHOTO_THRESHOLDS.minBright);
    expect(photoWarning(m)).toBeNull();
  });
  it('a dark and blurry photo gets the dark line first (one line only)', () => {
    expect(photoWarning(measure(scale(blur(menu(), 3), 0.4)))?.problem).toBe('dark');
  });
  it('every problem has one plain line that says what to do', () => {
    for (const k of ['small', 'dark', 'blurry'] as const) {
      expect(PHOTO_LINE[k]).toMatch(/menu filling the frame\.$/);
      expect(PHOTO_LINE[k].split('\n')).toHaveLength(1);
    }
  });
  it('thresholds can be overridden (used by the calibration script)', () => {
    expect(photoWarning(measure(menu()), { ...PHOTO_THRESHOLDS, minSharp: 1e9 })?.problem).toBe('blurry');
  });
});

describe('what the page does with the check', () => {
  const html = readFileSync('index.html', 'utf8');
  it('the page has the two buttons and the line', () => {
    expect(html).toMatch(/id="photoUse"[^>]*>Use it anyway</);
    expect(html).toMatch(/id="photoRetake"[^>]*>Retake</);
    expect(html).toMatch(/id="photoWarnLine"/);
  });
  it('the check module has no network code and no model', () => {
    const src = readFileSync('src/photoCheck.ts', 'utf8');
    expect(src).not.toMatch(/from '\.\/ai'|firebase|fetch\(|XMLHttpRequest|sendBeacon|LanguageModel/);
  });
});
