// OR24: the private read's dish cap (150; the on-device Nano read keeps 60) and the shipped text/blur bundle (line boxes, face status).
import fs from 'node:fs'; import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PRIVATE_MAX_DISHES, parseMenuJson } from '../src/core/core';
import { privateReadDevice, processPrivateReplies } from '../src/privateRead';
import { blurOk, withLines } from './or23-lib';

const rep = (names: string[]) => JSON.stringify({ language: 'en', dishes: names.map((name) => ({ name, nameEnglish: name })) });
const many = (n: number) => Array.from({ length: n }, (_, i) => `Dish ${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}x`);
const IMG = 'data:image/jpeg;base64,AAAA';

describe('OR24: dish cap of the private read', () => {
  it('the cap is 150 for the private read and 60 by default', () => {
    expect(PRIVATE_MAX_DISHES).toBe(150);
    const json = processPrivateReplies([rep(many(100))]).json;
    expect(parseMenuJson(json).dishes).toHaveLength(60);
    expect(parseMenuJson(json, PRIVATE_MAX_DISHES).dishes).toHaveLength(100);
    expect(parseMenuJson(processPrivateReplies([rep(many(200))]).json, PRIVATE_MAX_DISHES).dishes).toHaveLength(150);
  });
  it('the private device announces 150; after the on-device Nano answered it announces nothing (60 stays)', async () => {
    const ok = privateReadDevice('blur_image_text_cloud', withLines(async () => 'Pad Thai 12.50\nSatay 9.00\nGreen Curry 14.00'), undefined, () => {}, undefined,
      { redactor: { redact: async () => blurOk(IMG) }, imageStructurer: { structure: async () => rep(many(90)) }, photoFor: async (u) => u });
    const out = await ok.readMenu(IMG);
    expect(ok.maxDishes).toBe(150);
    expect(parseMenuJson(out, ok.maxDishes).dishes).toHaveLength(90);
    const nano = { async readMenu() { return rep(many(90)); } };
    const bad = privateReadDevice('blur_image_text_cloud', withLines(async () => 'Pad Thai 12.50\nSatay 9.00\nGreen Curry 14.00'), undefined, () => {}, nano,
      { redactor: { redact: async () => { throw new Error('no blur'); } }, imageStructurer: { structure: async () => rep(many(5)) }, photoFor: async (u) => u });
    const out2 = await bad.readMenu(IMG);
    expect(bad.maxDishes).toBeUndefined();
    expect(parseMenuJson(out2, bad.maxDishes).dishes).toHaveLength(60);
  });
});

describe('OR24: the shipped bundle public/ocr/ocr-engine.js', () => {
  const file = path.resolve(import.meta.dirname, '../public/ocr/ocr-engine.js');
  it('holds the line-box reader and the face status report (checked by name; the run with real models is scripts/or24-bundle-smoke.mjs)', () => {
    const src = fs.readFileSync(file, 'utf8');
    expect(src).toContain('recogniseLines');
    expect(src).toContain('faceModelRan');
    expect(src).toContain('createRedactor');
    expect(src).toContain('createOcrEngine');
  });
  it('the runtime files for the browser are beside it', () => {
    for (const f of ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm', 'yunet.onnx', 'yolox_s.onnx', 'det.onnx', 'rec.onnx', 'keys.txt'])
      expect(fs.existsSync(path.resolve(path.dirname(file), f)), f).toBe(true);
  });
});
