// Photo helpers: shrink a photo to a JPEG data URL the on-device model can take
// (the on-device image limit is small), and draw a sample menu for trying the app.

import { estimateTextLines } from './coverage';
import { autoLevels, fitSize, isBaseline, planTiles, type ReadConfig, type ReadPart } from './reading';

export async function fileToDataUrl(file: Blob, maxSide = 1280): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

/** One region of a decoded photo as a JPEG data URL, its longer side at most `maxpx` (never enlarged), optionally brightness-stretched. */
function regionToDataUrl(bitmap: ImageBitmap, r: { x: number; y: number; w: number; h: number }, maxpx: number, contrast: boolean): string {
  const size = fitSize(r.w, r.h, maxpx);
  const canvas = document.createElement('canvas');
  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext('2d', { willReadFrequently: contrast })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size.w, size.h);
  ctx.drawImage(bitmap, r.x, r.y, r.w, r.h, 0, 0, size.w, size.h);
  if (contrast) {
    const img = ctx.getImageData(0, 0, size.w, size.h);
    if (autoLevels(img.data)) ctx.putImageData(img, 0, 0);
  }
  return canvas.toDataURL('image/jpeg', 0.85);
}

/**
 * The photo as the reader wants it (OR4): `whole` is the single data URL (the same as fileToDataUrl when the settings are
 * build 9c), `parts` the tiles to read one by one (one part = the whole photo). Decoding applies the photo's rotation tag.
 */
export async function fileToReadParts(file: Blob, cfg: ReadConfig): Promise<{ whole: string; parts: ReadPart[] }> {
  if (isBaseline(cfg)) { const whole = await fileToDataUrl(file, cfg.maxpx); return { whole, parts: [] }; }
  const bitmap = await createImageBitmap(file);
  try {
    const full = { x: 0, y: 0, w: bitmap.width, h: bitmap.height };
    const whole = regionToDataUrl(bitmap, full, cfg.maxpx, cfg.contrast);
    const rects = planTiles(bitmap.width, bitmap.height, cfg);
    const parts: ReadPart[] = rects.length > 1 ? rects.map((rect) => ({ rect, dataUrl: regionToDataUrl(bitmap, rect, cfg.maxpx, cfg.contrast) })) : [];
    return { whole, parts };
  } finally { bitmap.close(); }
}

export const SAMPLE_DISHES: { name: string; ingredients: string }[] = [
  { name: 'Pad Thai', ingredients: 'rice noodles, egg, tofu, bean sprouts, crushed peanuts' },
  { name: 'Green Papaya Salad', ingredients: 'green papaya, lime, chili, tomato, long beans' },
  { name: 'Chicken Satay', ingredients: 'grilled chicken skewers, cucumber relish' },
  { name: 'Grilled Salmon', ingredients: 'salmon, steamed rice, bok choy' },
  { name: 'Khao Soi', ingredients: '' },
  { name: 'Mango Sticky Rice', ingredients: 'mango, sticky rice, coconut milk' },
];

export function sampleMenuDataUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 560;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, 900, 560);
  ctx.fillStyle = '#222';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('Lotus Kitchen - Dinner Menu', 40, 56);
  let y = 112;
  for (const d of SAMPLE_DISHES) {
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText(d.name, 40, y);
    if (d.ingredients) {
      ctx.font = '20px Georgia, serif';
      ctx.fillText(d.ingredients, 40, y + 26);
    }
    y += 76;
  }
  return canvas.toDataURL('image/png');
}

/**
 * Rough count of text lines in a photo (OR6, unread-dish notice). Runs on the device: the photo is drawn to a canvas at the same
 * size the reader gets (1280 px long side), turned to brightness values and counted by src/coverage.ts. Returns undefined when
 * the browser cannot decode the photo (the notice then rests on the other signals only).
 */
export async function textLinesOfDataUrl(url: string): Promise<number | undefined> {
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, w, h).data;
    const gray = new Uint8Array(w * h);
    for (let i = 0; i < gray.length; i++) gray[i] = (rgba[i * 4] * 299 + rgba[i * 4 + 1] * 587 + rgba[i * 4 + 2] * 114) / 1000;
    return estimateTextLines({ data: gray, width: w, height: h });
  } catch { return undefined; }
}
