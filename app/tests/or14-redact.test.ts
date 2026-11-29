// OR14: the person blur on this device (src/redact.ts): the detector output decoding, the blur itself, and the pieces that decide what may be sent.
import { describe, expect, it } from 'vitest';
import { blurBoxes, blurRadius, boxDetail, boxDifference, decodePersons, detectorInput, detectorSize, outsideBoxesUnchanged, type Box } from '../src/redact';

/** A busy RGBA picture (a fine checker plus a gradient), the opposite of a flat patch: a blur changes it a lot. */
function busy(W: number, H: number): Uint8ClampedArray {
  const a = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; const c = (x + y) % 2 ? 230 : 20; a[o] = c; a[o + 1] = (x * 3) % 256; a[o + 2] = (y * 5) % 256; a[o + 3] = 255; }
  return a;
}

describe('OR14 blur of the person boxes', () => {
  it('the pixels inside each box change a lot and lose their detail; every pixel outside is identical', () => {
    const W = 200, H = 160; const before = busy(W, H); const after = new Uint8ClampedArray(before);
    const boxes: Box[] = [{ left: 20, top: 30, width: 60, height: 90 }, { left: 120, top: 10, width: 70, height: 50 }];
    blurBoxes(after, W, H, boxes);
    for (const b of boxes) {
      expect(boxDifference(before, after, W, b)).toBeGreaterThan(20);
      expect(boxDetail(after, W, b)).toBeLessThan(boxDetail(before, W, b) / 8);
    }
    expect(outsideBoxesUnchanged(before, after, W, H, boxes)).toBe(true);
    expect(after.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true); // alpha untouched
  });
  it('no box: the picture is not changed at all', () => {
    const before = busy(64, 64); const after = new Uint8ClampedArray(before);
    blurBoxes(after, 64, 64, []);
    expect(Array.from(after)).toEqual(Array.from(before));
  });
  it('a box that reaches over the edge is cut to the picture and does not throw', () => {
    const W = 50, H = 40; const before = busy(W, H); const after = new Uint8ClampedArray(before);
    blurBoxes(after, W, H, [{ left: 30, top: 20, width: 100, height: 100 }, { left: -5, top: -5, width: 20, height: 20 }]);
    expect(boxDifference(before, after, W, { left: 30, top: 20, width: 20, height: 20 })).toBeGreaterThan(10);
  });
  it('the blur is as strong as the OR13 measurement: radius 12 pixels or more, a sixth of the shorter side for large boxes', () => {
    expect(blurRadius({ left: 0, top: 0, width: 30, height: 40 })).toBe(12);
    expect(blurRadius({ left: 0, top: 0, width: 600, height: 900 })).toBe(100);
  });
});

describe('OR14 detector input and output', () => {
  it('the size of the small picture fits 640 x 640 and keeps the shape; the input is RGB planes with grey 114 padding', () => {
    const d = detectorSize(1920, 1440);
    expect(d).toMatchObject({ w: 640, h: 480 });
    expect(detectorSize(1440, 1920)).toMatchObject({ w: 480, h: 640 });
    const small = new Uint8ClampedArray(2 * 2 * 4); small.set([10, 20, 30, 255, 40, 50, 60, 255, 70, 80, 90, 255, 100, 110, 120, 255]);
    const inp = detectorInput(small, 2, 2);
    expect(inp).toHaveLength(3 * 640 * 640);
    expect([inp[0], inp[1], inp[640], inp[640 * 640], inp[2 * 640 * 640]]).toEqual([10, 40, 70, 20, 30]);
    expect(inp[5]).toBe(114);
    expect(() => detectorInput(new Uint8ClampedArray(4), 700, 1)).toThrow();
  });
  it('decodePersons: only the person class above the threshold, overlapping boxes merged, scaled back to the picture', () => {
    const out = new Float32Array(8400 * 85);
    const put = (i: number, cx: number, cy: number, w: number, h: number, obj: number, cls: number, p: number) => {
      const o = i * 85; out[o] = cx; out[o + 1] = cy; out[o + 2] = w; out[o + 3] = h; out[o + 4] = obj; out[o + 5 + cls] = p;
    };
    // stride 8 grid 80 x 80: cell (10, 10) has index 10 * 80 + 10. centre offset 0.5 cells, width exp(ln 5) cells = 5 * 8 px = 40 px.
    put(10 * 80 + 10, 0.5, 0.5, Math.log(5), Math.log(10), 0.9, 0, 0.9); // a person
    put(10 * 80 + 11, 0.5, 0.5, Math.log(5), Math.log(10), 0.8, 0, 0.8); // the same person, a neighbour cell (merged by overlap)
    put(40 * 80 + 40, 0.5, 0.5, Math.log(5), Math.log(5), 0.9, 56, 0.9); // a chair (class 56): ignored
    put(60 * 80 + 60, 0.5, 0.5, Math.log(5), Math.log(5), 0.2, 0, 0.3); // a person under the threshold (0.06): ignored
    const boxes = decodePersons(out, 0.5, 1280, 960);
    expect(boxes).toHaveLength(1);
    // centre (10.5 * 8, 10.5 * 8) = (84, 84) in the small picture; box 40 x 80 -> left 64, top 44 -> scaled by 1 / 0.5
    expect(boxes[0]).toEqual({ left: 128, top: 88, width: 80, height: 160 });
  });
  it('no detection gives no box', () => { expect(decodePersons(new Float32Array(8400 * 85), 1, 100, 100)).toEqual([]); });
});
