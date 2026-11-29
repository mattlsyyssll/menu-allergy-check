// OR10: guided capture. A local check of a photo BEFORE the on-device model reads it: too small, too dark, or too blurry.
// It runs on this device on a small copy of the photo (long side 640 px), uses no model and sends nothing. It only advises: the
// parent can press "Use it anyway". Pure functions on brightness values so the rule can be tested and calibrated in Node.
//
// Measures (all on the small copy):
//   size      the original photo's long and short side, in pixels
//   bright    the 99th percentile of brightness (0 to 255): a dark photo has no bright area at all. The mean is not used,
//             because a menu printed light on dark has a low mean but a bright 99th percentile.
//   sharp     variance of the Laplacian (4-neighbour) of brightness: the standard blur measure. Low = blurry.
// Thresholds were set on the real photo sets of this project so that no photo the reader read well gets a warning
// (scripts/or10-calibrate.ts, scripts/or10-calibration.md). A synthetic image test is in tests/or10-guided.test.ts.

/** The longest side of the small copy that is measured. */
export const MEASURE_SIDE = 640;

export interface PhotoThresholds {
  /** Below this long side (pixels) the photo is too small. */
  minLong: number;
  /** Below this short side (pixels) the photo is too small. */
  minShort: number;
  /** Below this 99th-percentile brightness the photo is too dark. */
  minBright: number;
  /** Below this Laplacian variance the photo is too blurry. */
  minSharp: number;
}

export const PHOTO_THRESHOLDS: PhotoThresholds = { minLong: 700, minShort: 360, minBright: 140, minSharp: 300 };

export interface PhotoMetrics { longSide: number; shortSide: number; bright99: number; sharp: number }
export type PhotoProblem = 'small' | 'dark' | 'blurry';
export interface PhotoWarning { problem: PhotoProblem; line: string }

/** The one plain line shown for each problem. */
export const PHOTO_LINE: Record<PhotoProblem, string> = {
  small: 'The photo is small: step closer or use the full-size camera photo, menu filling the frame.',
  dark: 'The photo looks dark: retake near a light, menu filling the frame.',
  blurry: 'The photo looks blurry: hold the phone still, tap the menu to focus, menu filling the frame.',
};

/** Percentile p (0 to 1) of 8-bit values. */
export function percentile(gray: Uint8Array | Uint8ClampedArray, p: number): number {
  if (gray.length === 0) return 0;
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const target = Math.ceil(gray.length * p);
  let acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= target) return v; }
  return 255;
}

/** Variance of the 4-neighbour Laplacian over the inside of the image. 0 for an image under 3 px in either direction. */
export function laplacianVariance(gray: Uint8Array | Uint8ClampedArray, width: number, height: number): number {
  if (width < 3 || height < 3) return 0;
  let n = 0, sum = 0, sumSq = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const v = gray[i - 1] + gray[i + 1] + gray[i - width] + gray[i + width] - 4 * gray[i];
      sum += v; sumSq += v * v; n++;
    }
  }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

/** Measure a small copy of a photo. `origW` and `origH` are the photo's own size before any shrinking. */
export function measurePhoto(gray: Uint8Array | Uint8ClampedArray, w: number, h: number, origW: number, origH: number): PhotoMetrics {
  return { longSide: Math.max(origW, origH), shortSide: Math.min(origW, origH), bright99: percentile(gray, 0.99), sharp: laplacianVariance(gray, w, h) };
}

/** The one problem to show, or null. A photo that is too small is named first (the other two are not reliable on a tiny copy), then dark, then blurry. */
export function photoWarning(m: PhotoMetrics, t: PhotoThresholds = PHOTO_THRESHOLDS): PhotoWarning | null {
  if (m.longSide < t.minLong || m.shortSide < t.minShort) return { problem: 'small', line: PHOTO_LINE.small };
  // A dark photo is also low in detail, so brightness is judged before sharpness.
  if (m.bright99 < t.minBright) return { problem: 'dark', line: PHOTO_LINE.dark };
  if (m.sharp < t.minSharp) return { problem: 'blurry', line: PHOTO_LINE.blurry };
  return null;
}

/** Size of the small copy: long side at most MEASURE_SIDE, never enlarged. */
export function measureSize(w: number, h: number): { w: number; h: number } {
  const s = Math.min(1, MEASURE_SIDE / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

/** Brightness (0 to 255) of RGBA pixels, the same weights as src/coverage.ts users. */
export function rgbaToGray(rgba: Uint8ClampedArray | Uint8Array): Uint8Array {
  const g = new Uint8Array(rgba.length >> 2);
  for (let i = 0; i < g.length; i++) g[i] = (rgba[i * 4] * 299 + rgba[i * 4 + 1] * 587 + rgba[i * 4 + 2] * 114) / 1000;
  return g;
}

/**
 * Browser side: decode the file (the photo's rotation tag applied), draw a small copy, measure it, return the warning or null.
 * Any failure to decode or draw returns null: the check never blocks a photo it cannot measure.
 */
export async function checkPhotoFile(file: Blob, t: PhotoThresholds = PHOTO_THRESHOLDS): Promise<{ metrics: PhotoMetrics; warning: PhotoWarning | null } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    try {
      const { w, h } = measureSize(bitmap.width, bitmap.height);
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bitmap, 0, 0, w, h);
      const gray = rgbaToGray(ctx.getImageData(0, 0, w, h).data);
      const metrics = measurePhoto(gray, w, h, bitmap.width, bitmap.height);
      return { metrics, warning: photoWarning(metrics, t) };
    } finally { bitmap.close(); }
  } catch { return null; }
}
