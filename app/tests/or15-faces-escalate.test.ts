// OR15: (1) the face detector decoding and the face blur in src/redact.ts, on synthetic data and on real photos with known small faces (R07, R12);
// (2) the escalation rule and its wiring behind private_read_escalate (default off): the second request carries the SAME blurred photo and text, never the original.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { FACE_PAD, FACE_SIZE, blurBoxes, boxDetail, decodeFaces, detectorSize, faceInput, faceWindows, mergeFaces, outsideBoxesUnchanged, type Box } from '../src/redact';
import { ESCALATE_DISHES_PER_1000_CHARS, escalationReason, privateReadDevice, privateReadLine, type PrivateReadStats } from '../src/privateRead';
import { defaultSettings, sanitiseSettings, SETTING_KEYS } from '../src/settings';
import { parseMenuJson } from '../src/core/core';
import { blurOk, withLines } from './or23-lib';

describe('OR15 face windows and input', () => {
  it('a small picture is one window; a large one has the whole picture scaled down plus windows at its own scale that cover every pixel', () => {
    expect(faceWindows(400, 300)).toEqual([{ x: 0, y: 0, w: 400, h: 300, scale: 1 }]);
    const W = 1920, H = 2560; const wins = faceWindows(W, H);
    expect(wins[0]).toMatchObject({ x: 0, y: 0, w: W, h: H }); expect(wins[0].scale).toBeCloseTo(0.25);
    const own = wins.slice(1);
    expect(own.every((w) => w.scale === 1 && w.w === FACE_SIZE && w.h === FACE_SIZE && w.x + w.w <= W && w.y + w.h <= H)).toBe(true);
    for (const [px, py] of [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1], [1000, 1300], [641, 641]]) expect(own.some((w) => px >= w.x && px < w.x + w.w && py >= w.y && py < w.y + w.h)).toBe(true);
  });
  it('the input is BGR planes (OpenCV order), 0..255, black padding; a window larger than 640 is refused', () => {
    const rgba = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]); // two pixels
    const inp = faceInput(rgba, 2, 1);
    expect([inp[0], inp[1]]).toEqual([30, 60]); // plane 0 = blue
    expect([inp[FACE_SIZE * FACE_SIZE], inp[2 * FACE_SIZE * FACE_SIZE]]).toEqual([20, 10]); // green, red
    expect(inp[2]).toBe(0);
    expect(() => faceInput(new Uint8ClampedArray(4), 700, 1)).toThrow();
  });
});

describe('OR15 face decoding and merging', () => {
  const mk = () => ({ cls: [new Float32Array(6400), new Float32Array(1600), new Float32Array(400)], obj: [new Float32Array(6400), new Float32Array(1600), new Float32Array(400)], bbox: [new Float32Array(6400 * 4), new Float32Array(1600 * 4), new Float32Array(400 * 4)] });
  it('a cell above the threshold gives a box in picture pixels (window offset and scale applied); a cell below gives none', () => {
    const o = mk(); const i = 10 * 80 + 20; // stride 8, row 10, column 20
    o.cls[0][i] = 0.9; o.obj[0][i] = 0.9; o.bbox[0].set([0.5, 0.5, Math.log(2), Math.log(3)], i * 4); // width 2 cells = 16 px, height 24 px, centre (20.5, 10.5) cells
    o.cls[0][i + 1] = 0.3; o.obj[0][i + 1] = 0.3;
    const f = decodeFaces(o, { x: 100, y: 200, w: 640, h: 640, scale: 0.5 });
    expect(f).toHaveLength(1);
    expect(f[0].score).toBeCloseTo(0.9);
    expect(f[0].box.width).toBeCloseTo(32); expect(f[0].box.height).toBeCloseTo(48);
    expect(f[0].box.left).toBeCloseTo(100 + (20.5 * 8 - 8) / 0.5); expect(f[0].box.top).toBeCloseTo(200 + (10.5 * 8 - 12) / 0.5);
  });
  it('the same face seen in two windows becomes one box, made 35% larger on each side and cut to the picture; a speck under 6 px is dropped', () => {
    const a = { box: { left: 100, top: 100, width: 20, height: 20 }, score: 0.9 }, b = { box: { left: 102, top: 101, width: 20, height: 20 }, score: 0.6 };
    const out = mergeFaces([b, a, { box: { left: 500, top: 500, width: 4, height: 4 }, score: 0.9 }, { box: { left: 0, top: 0, width: 20, height: 20 }, score: 0.7 }], 1000, 1000);
    expect(out).toHaveLength(2);
    const grown = out.find((x) => x.left > 50)!;
    expect(grown).toEqual({ left: Math.round(100 - 20 * FACE_PAD), top: Math.round(100 - 20 * FACE_PAD), width: Math.round(120 + 20 * FACE_PAD) - Math.round(100 - 20 * FACE_PAD), height: Math.round(120 + 20 * FACE_PAD) - Math.round(100 - 20 * FACE_PAD) });
    expect(out.find((x) => x.left === 0)!.top).toBe(0);
  });
});

const KIT = new URL('../../kit/', import.meta.url).pathname;
const have = existsSync(KIT + 'ocr-cache/models/yunet.onnx') && existsSync(KIT + 'ocr-cache/prep/dev-2560/R07.jpg') && existsSync(KIT + 'ocr-cache/prep/dev-2560/R12.jpg');
describe.skipIf(!have)('OR15 the real face detector on photos with known small faces', () => {
  it('R07 (three faces of 10 to 20 px) and R12 (one face about 40 px behind glass, on the right): found and blurred; every pixel outside the boxes is unchanged', async () => {
    const req = createRequire(KIT + 'ocr-cache/package.json');
    const ort = req('onnxruntime-node'); const sharp = req('sharp');
    const sess = await ort.InferenceSession.create(KIT + 'ocr-cache/models/yunet.onnx');
    const run = async (path: string) => {
      const big = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const W = big.info.width, H = big.info.height;
      const found: ReturnType<typeof decodeFaces> = [];
      for (const win of faceWindows(W, H)) {
        const w = Math.min(win.w, W - win.x), h = Math.min(win.h, H - win.y); const tw = Math.max(1, Math.round(w * win.scale)), th = Math.max(1, Math.round(h * win.scale));
        const raw = await sharp(path).extract({ left: win.x, top: win.y, width: w, height: h }).resize(tw, th).ensureAlpha().raw().toBuffer();
        const o = await sess.run({ input: new ort.Tensor('float32', faceInput(raw, tw, th), [1, 3, FACE_SIZE, FACE_SIZE]) });
        found.push(...decodeFaces({ cls: [o.cls_8.data, o.cls_16.data, o.cls_32.data], obj: [o.obj_8.data, o.obj_16.data, o.obj_32.data], bbox: [o.bbox_8.data, o.bbox_16.data, o.bbox_32.data] }, win));
      }
      const faces = mergeFaces(found, W, H);
      const before = new Uint8ClampedArray(big.data); const after = new Uint8ClampedArray(big.data); blurBoxes(after, W, H, faces);
      return { faces, before, after, W, H };
    };
    const r07 = await run(KIT + 'ocr-cache/prep/dev-2560/R07.jpg');
    const near = (b: Box, x: number, y: number) => x >= b.left && x <= b.left + b.width && y >= b.top && y <= b.top + b.height;
    // the three small faces (centres measured on the photo): two seated people at about (1447, 875) and (1488, 873), one at about (1700, 481)
    for (const [x, y] of [[1447, 875], [1488, 873], [1700, 481]]) expect(r07.faces.some((b) => near(b, x, y))).toBe(true);
    const r12 = await run(KIT + 'ocr-cache/prep/dev-2560/R12.jpg');
    expect(r12.faces.some((b) => near(b, 1817, 1124))).toBe(true);
    for (const r of [r07, r12]) {
      expect(outsideBoxesUnchanged(r.before, r.after, r.W, r.H, r.faces)).toBe(true);
      for (const b of r.faces) expect(boxDetail(r.after, r.W, b)).toBeLessThan(boxDetail(r.before, r.W, b));
    }
    // photos without any face (a chalkboard with no one in front): R05 gives none at the app threshold
    const r05 = await run(KIT + 'ocr-cache/prep/dev-2560/R05.jpg');
    expect(r05.faces).toEqual([]);
  });
  it('the window size of the person detector is unchanged (OR14)', () => { expect(detectorSize(1920, 1440)).toMatchObject({ w: 640, h: 480 }); });
});

const reply = (n: number) => JSON.stringify({ language: 'en', dishes: Array.from({ length: n }, (_, i) => ({ name: `Dish ${i}`, nameEnglish: `Dish ${i}` })) });
describe('OR15 the escalation rule', () => {
  it('error and short reads escalate; a read with enough dishes for the text does not; a sparse read of a long text does; short texts are not judged', () => {
    const text = 'x'.repeat(2000);
    expect(escalationReason(text, undefined)).toBe('error');
    expect(escalationReason(text, 'not json')).toBe('error');
    expect(escalationReason(text, JSON.stringify({ language: 'en' }))).toBe('error');
    expect(escalationReason(text, reply(2))).toBe('short');
    expect(escalationReason(text, reply(25))).toBeNull();           // 12.5 per 1000 characters
    expect(escalationReason(text, reply(15))).toBe('sparse');        // 7.5 per 1000
    expect(escalationReason('x'.repeat(250), reply(3))).toBeNull();  // too little text to judge
    expect(escalationReason(text, reply(19), ESCALATE_DISHES_PER_1000_CHARS)).toBeNull(); // exactly 9.5 per 1000 is kept
    expect(escalationReason(text, reply(18))).toBe('sparse');
    expect(escalationReason('x'.repeat(20000), reply(60))).toBe('sparse'); // text counted up to the 8000 characters that are sent: 7.5 per 1000
  });
});

describe('OR15 settings', () => {
  it('private_read_escalate: default off; true/false from Remote Config; junk keeps the default', () => {
    expect(defaultSettings().privateReadEscalate).toBe(false);
    expect(sanitiseSettings({ [SETTING_KEYS.privateReadEscalate]: 'true' }, defaultSettings()).privateReadEscalate).toBe(true);
    expect(sanitiseSettings({ [SETTING_KEYS.privateReadEscalate]: 'maybe' }, defaultSettings()).privateReadEscalate).toBe(false);
  });
});

const IMG = 'data:image/jpeg;base64,AAAA', BLURRED = 'data:image/jpeg;base64,QkxVUlJFRA==';
const LONG = Array.from({ length: 60 }, (_, i) => `Item number ${i} with grilled chicken and rice ${i}.50`).join('\n'); // about 3000 characters
function rig(first: () => Promise<string>, second?: () => Promise<string>, withEscalate = true) {
  const order: string[] = [];
  const recognise = vi.fn(async (_u: string) => { order.push('ocr'); return LONG; });
  const redact = vi.fn(async (_u: string) => { order.push('blur'); return blurOk(BLURRED, 1, 2); });
  const small = vi.fn(async (_t: string, _i: string) => { order.push('small'); return first(); });
  const large = vi.fn(async (_t: string, _i: string) => { order.push('large'); return (second ?? (async () => reply(30)))(); });
  const stats: PrivateReadStats[] = [];
  const dev = privateReadDevice('blur_image_text_cloud', withLines(recognise), undefined, (s) => stats.push(s), undefined, { redactor: { redact }, imageStructurer: { structure: small }, photoFor: async (u) => u + '#big', escalate: withEscalate ? { structure: large, model: 'gemini-3.5-flash' } : undefined });
  return { dev, order, small, large, stats, redact };
}

describe('OR15 the escalation in the reader', () => {
  it('a sparse first read: the SAME blurred photo and text go a second time to the larger model; its reply is used; privacy: the original photo is in neither request', async () => {
    const r = rig(async () => reply(10));
    const menu = parseMenuJson(await r.dev.readMenu(IMG));
    expect(r.order).toEqual(['ocr', 'blur', 'small', 'large']);
    expect(r.large.mock.calls[0]).toEqual([LONG, BLURRED]); expect(r.small.mock.calls[0]).toEqual([LONG, BLURRED]);
    expect(JSON.stringify([r.small.mock.calls, r.large.mock.calls])).not.toContain('AAAA');
    expect(menu.dishes).toHaveLength(30);
    const last = r.stats.at(-1)!; expect(last.escalated).toEqual({ model: 'gemini-3.5-flash', reason: 'sparse' }); expect(last.facesBlurred).toBe(2);
    const line = privateReadLine(last, 'blur_image_text_cloud', 'gemini-3.5-flash-lite', 'ONLY_IN_CLOUD');
    expect(line).toContain('2 face boxes blurred'); expect(line).toContain('sent a second time to a larger model (gemini-3.5-flash)'); expect(line).toContain('Still no allergy list, name or staff answer');
  });
  it('a complete first read is kept: one request, no second send', async () => {
    const r = rig(async () => reply(40));
    expect(parseMenuJson(await r.dev.readMenu(IMG)).dishes).toHaveLength(40);
    expect(r.large).not.toHaveBeenCalled(); expect(r.stats.at(-1)!.escalated).toBeUndefined();
  });
  it('the first request fails: the larger model is tried; if that fails too the rules split the text on this device', async () => {
    const ok = rig(async () => { throw new Error('cloud 503'); });
    expect(parseMenuJson(await ok.dev.readMenu(IMG)).dishes).toHaveLength(30); expect(ok.stats.at(-1)!.escalated?.reason).toBe('error');
    const bad = rig(async () => { throw new Error('cloud 503'); }, async () => { throw new Error('cloud 429'); });
    expect(parseMenuJson(await bad.dev.readMenu(IMG)).dishes.length).toBeGreaterThan(0);
    expect(bad.stats.at(-1)).toMatchObject({ fellBackToLocal: true });
  });
  it('the larger model fails or sends junk: the first read is kept', async () => {
    const r = rig(async () => reply(10), async () => { throw new Error('quota'); });
    expect(parseMenuJson(await r.dev.readMenu(IMG)).dishes).toHaveLength(10);
    const j = rig(async () => reply(10), async () => 'junk');
    expect(parseMenuJson(await j.dev.readMenu(IMG)).dishes).toHaveLength(10);
  });
  it('flag off (no escalate given): identical to OR14: one request even for a sparse read, and an error falls back to the rules', async () => {
    const r = rig(async () => reply(10), undefined, false);
    expect(parseMenuJson(await r.dev.readMenu(IMG)).dishes).toHaveLength(10);
    expect(r.large).not.toHaveBeenCalled(); expect(r.small).toHaveBeenCalledTimes(1);
    const e = rig(async () => { throw new Error('cloud 503'); }, undefined, false);
    await e.dev.readMenu(IMG);
    expect(e.large).not.toHaveBeenCalled(); expect(e.stats.at(-1)).toMatchObject({ fellBackToLocal: true });
    expect(privateReadLine({ ...e.stats.at(-1)!, escalated: undefined }, 'blur_image_text_cloud', 'm', 'c')).not.toContain('second time');
  });
});
