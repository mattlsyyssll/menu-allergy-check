// OR23 helpers for the tests of the private read: text lines with places on the photo, and a blur report that passes the boundary.
import type { OcrEngine } from '../src/privateRead';
import type { OcrLines } from '../src/privateBoundary';
import type { Box } from '../src/redact';

export const PIC_W = 1000, PIC_H = 2000;
/** One box per line, stacked down the left half of the picture (left 0..500), 15 px high, 20 px apart. */
export function linesOf(text: string, width = PIC_W, height = PIC_H): OcrLines {
  return { width, height, lines: text.split('\n').map((t, i) => ({ text: t, box: { left: 0, top: i * 20, width: 500, height: 15 } })) };
}
/** An OCR engine for tests: `recognise` as given, and the same text with places. */
export const withLines = (recognise: (u: string) => Promise<string>): OcrEngine => ({ recognise, recogniseLines: async (u) => linesOf(await recognise(u)) });
/** A blur report as a working redactor gives it: person and face model ran. */
export const blurOk = (dataUrl: string, persons = 0, faces = 0, boxes: Box[] = [], faceBoxes: Box[] = []) => ({ dataUrl, persons, faces, boxes, faceBoxes, faceModelRan: true, width: PIC_W, height: PIC_H });
