// OR13: loads the on-device text recognition program (public/ocr/, about 39 MB) only when private_read_mode is on and a photo is read.
// Nothing here makes a network request to another origin: the files are this site's own (served and, once fetched, kept by the browser).
import type { OcrEngine, Redactor } from './privateRead';

export const OCR_BASE = '/ocr/';
type Factory = () => Promise<OcrEngine>;
let factory: Factory | undefined;
let engine: Promise<OcrEngine> | undefined;

/** For tests: use another engine than the real one. */
export function setOcrEngineFactory(f: Factory | undefined): void { factory = f; engine = undefined; }

async function realEngine(): Promise<OcrEngine> {
  const base = new URL(OCR_BASE, location.href).href;
  const mod = (await import(/* @vite-ignore */ base + 'ocr-engine.js')) as { createOcrEngine(base: string): Promise<OcrEngine> };
  return mod.createOcrEngine(base);
}

export function loadOcrEngine(): Promise<OcrEngine> {
  if (!engine) {
    engine = (factory ?? realEngine)();
    engine.catch(() => { engine = undefined; }); // a failed start can be tried again on the next photo
  }
  return engine;
}

// OR14: the person blur (YOLOX-s, public/ocr/yolox_s.onnx, 36 MB) is loaded only in mode blur_image_text_cloud, from the same bundle.
type RedactorFactory = () => Promise<Redactor>;
let redactorFactory: RedactorFactory | undefined;
let redactor: Promise<Redactor> | undefined;

/** For tests: use another blur than the real one. */
export function setRedactorFactory(f: RedactorFactory | undefined): void { redactorFactory = f; redactor = undefined; }

async function realRedactor(): Promise<Redactor> {
  const base = new URL(OCR_BASE, location.href).href;
  const mod = (await import(/* @vite-ignore */ base + 'ocr-engine.js')) as { createRedactor(base: string): Promise<Redactor> };
  return mod.createRedactor(base);
}

export function loadRedactor(): Promise<Redactor> {
  if (!redactor) {
    redactor = (redactorFactory ?? realRedactor)();
    redactor.catch(() => { redactor = undefined; });
  }
  return redactor;
}
