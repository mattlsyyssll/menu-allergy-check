// OR38 (W5): draws the crop of the parent's own photo around the matched text, with the matched text outlined. Runs on this device with a canvas.
// The result is a data URL held in memory by the page only. No request builder, the saved visit and the handover text never receive it.
import { cropRect, unionBox } from './dishLocator';
import type { Box } from './redact';

export const CROP_MAX_WIDTH = 560;

/** Decode a data URL into an element the canvas can draw. */
export function loadPicture(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('The photo could not be opened for the crop'));
    im.src = dataUrl;
  });
}

/**
 * The crop as a JPEG data URL. `boxes` are on a picture of `linesW` x `linesH` pixels (the picture the text lines were read from); the
 * source image may have another size of the same picture, so the boxes are scaled.
 */
export function drawCrop(img: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number }, linesW: number, linesH: number, boxes: Box[]): string {
  const sw = img.naturalWidth || img.width, sh = img.naturalHeight || img.height;
  const kx = sw / linesW, ky = sh / linesH;
  const scaled = boxes.map((b) => ({ left: b.left * kx, top: b.top * ky, width: b.width * kx, height: b.height * ky }));
  const r = cropRect(unionBox(scaled), sw, sh);
  const k = Math.min(1, CROP_MAX_WIDTH / r.w);
  const cw = Math.max(1, Math.round(r.w * k)), ch = Math.max(1, Math.round(r.h * k));
  const canvas = document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, cw, ch);
  // Outline: a white band under a blue band, so it shows on dark and on light paper. Shape, not colour alone: a rectangle around the text.
  for (const b of scaled) {
    const x = (b.left - r.x) * k - 3, y = (b.top - r.y) * k - 3, w = b.width * k + 6, h = b.height * k + 6;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = '#0b57d0'; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
  }
  return canvas.toDataURL('image/jpeg', 0.85);
}
