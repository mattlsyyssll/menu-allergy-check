// OR23 (B4): the enforceable privacy boundary of the private read. Pure functions, no model, no network.
//  1. OCR text that lies inside a blurred person or face box is dropped before anything is sent (badges, shirts, name tags).
//  2. The blur result is accepted only if BOTH the person model and the face model ran and every box is known; otherwise nothing is sent.
import type { Box } from './redact';

/** One line of recognised text with its place on the photo (pixels of the same picture that was blurred). */
export interface OcrLine { text: string; box: Box }
/** The recognised lines of one photo and the size of the picture they were read from. */
export interface OcrLines { width: number; height: number; lines: OcrLine[] }

/** The exact promise shown to the person using the app (page, README and app use this one text). */
export const BLUR_PROMISE = 'Faces and people are blurred on this device before the photo is sent, and text found on them is removed. If the blur cannot run, nothing is sent. The blur can miss a person it does not detect.';

/** Share of the line box (0 to 1) that lies inside the union of the blurred boxes. Exact (no sampling). */
export function coveredShare(line: Box, blurred: Box[]): number {
  const area = line.width * line.height;
  if (!(area > 0)) return 0;
  const l = line.left, r = line.left + line.width, t = line.top, b = line.top + line.height;
  const rects = blurred.map((x) => ({ l: Math.max(l, x.left), r: Math.min(r, x.left + x.width), t: Math.max(t, x.top), b: Math.min(b, x.top + x.height) })).filter((x) => x.r > x.l && x.b > x.t);
  if (!rects.length) return 0;
  const xs = [...new Set(rects.flatMap((x) => [x.l, x.r]))].sort((p, q) => p - q);
  let covered = 0;
  for (let i = 0; i + 1 < xs.length; i++) {
    const x0 = xs[i], x1 = xs[i + 1];
    const spans = rects.filter((x) => x.l <= x0 && x.r >= x1).map((x) => [x.t, x.b] as const).sort((p, q) => p[0] - q[0]);
    let top = -Infinity, h = 0;
    for (const [s, e] of spans) { const from = Math.max(s, top); if (e > from) h += e - from; top = Math.max(top, e); }
    covered += h * (x1 - x0);
  }
  return covered / area;
}

/** A line is dropped when MORE than half of its box lies inside the blurred boxes. */
export const DROP_OVERLAP = 0.5;

/** Keep the lines outside the blurred boxes; count the lines dropped. */
export function dropLinesInBlurBoxes(lines: OcrLine[], blurred: Box[]): { kept: OcrLine[]; dropped: number } {
  const kept: OcrLine[] = [];
  for (const ln of lines) if (!(coveredShare(ln.box, blurred) > DROP_OVERLAP)) kept.push(ln);
  return { kept, dropped: lines.length - kept.length };
}

/** What the redactor must report for its result to be trusted. */
export interface BlurReport { dataUrl: string; persons: number; faces?: number; boxes?: Box[]; faceBoxes?: Box[]; faceModelRan?: boolean; width?: number; height?: number }

/** The blur result is usable only when the person model and the face model both ran, every blurred box is listed, and the picture size is known. Returns the reason when not. */
export function blurProblem(r: BlurReport | undefined): string | undefined {
  if (!r || typeof r.dataUrl !== 'string' || !r.dataUrl) return 'the blur gave no picture';
  if (r.faceModelRan !== true) return 'the face model did not run';
  if (!Array.isArray(r.boxes)) return 'the person boxes are unknown';
  if (!Array.isArray(r.faceBoxes)) return 'the face boxes are unknown';
  if (!(r.width && r.height)) return 'the picture size is unknown';
  return undefined;
}

/** The text lines and the blur must describe the same picture size. Returns the reason when not. */
export function textProblem(t: OcrLines | undefined, r: BlurReport): string | undefined {
  if (!t || !Array.isArray(t.lines)) return 'the text lines have no places on the photo, so text on people cannot be removed';
  if (t.width !== r.width || t.height !== r.height) return 'the text lines and the blur are not on the same picture size';
  return undefined;
}
