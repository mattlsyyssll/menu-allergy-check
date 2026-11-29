// OR14: the real person detector (YOLOX-s) on real menu photos, through src/redact.ts. Skipped when the measurement kit (kit/ocr-cache, kit/real-photos*) is absent (the published repo).
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blurBoxes, boxDetail, decodePersons, detectorInput, detectorSize, outsideBoxesUnchanged } from '../src/redact';

const KIT = new URL('../../kit/', import.meta.url).pathname;
const have = existsSync(KIT + 'ocr-cache/models/yolox_s.onnx') && existsSync(KIT + 'ocr-cache/prep/dev-2560/R06.jpg') && existsSync(KIT + 'ocr-cache/prep/held-2560/H09.jpg');

describe.skipIf(!have)('OR14 the detector and the blur on real photos', () => {
  it('R06 (one person at the edge), H09 (a crowd) and R05 (nobody): boxes found, the people are blurred, nothing else changes', async () => {
    const req = createRequire(KIT + 'ocr-cache/package.json');
    const ort = req('onnxruntime-node'); const sharp = req('sharp');
    const sess = await ort.InferenceSession.create(KIT + 'ocr-cache/models/yolox_s.onnx');
    const run = async (path: string) => {
      const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const d = detectorSize(info.width, info.height);
      const small = await sharp(path).resize(d.w, d.h).ensureAlpha().raw().toBuffer();
      const out = await sess.run({ [sess.inputNames[0]]: new ort.Tensor('float32', detectorInput(small, d.w, d.h), [1, 3, 640, 640]) });
      const boxes = decodePersons(out[sess.outputNames[0]].data, d.scale, info.width, info.height);
      const before = new Uint8ClampedArray(data); const after = new Uint8ClampedArray(data);
      blurBoxes(after, info.width, info.height, boxes);
      return { boxes, before, after, W: info.width, H: info.height };
    };
    const r06 = await run(KIT + 'ocr-cache/prep/dev-2560/R06.jpg');
    expect(r06.boxes.length).toBeGreaterThanOrEqual(1);
    const h09 = await run(KIT + 'ocr-cache/prep/held-2560/H09.jpg');
    expect(h09.boxes.length).toBeGreaterThanOrEqual(8);
    for (const r of [r06, h09]) {
      expect(outsideBoxesUnchanged(r.before, r.after, r.W, r.H, r.boxes)).toBe(true);
      const big = r.boxes.filter((b) => b.width > 24 && b.height > 24);
      expect(big.length).toBeGreaterThan(0);
      for (const b of big) expect(boxDetail(r.after, r.W, b)).toBeLessThan(boxDetail(r.before, r.W, b));
    }
    const r05 = await run(KIT + 'ocr-cache/prep/dev-2560/R05.jpg');
    expect(r05.boxes).toEqual([]);
    expect(Array.from(r05.after)).toEqual(Array.from(r05.before));
  }, 120000);
});
