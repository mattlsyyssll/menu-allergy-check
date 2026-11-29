// OR14: blur the people in a menu photo ON THIS DEVICE before the photo is sent anywhere (mode blur_image_text_cloud).
// Pure pixel logic only (no canvas, no model runtime), so it is tested in Node. The browser part (canvas, the person detector run) is in
// kit/ocr-cache/bundle/entry.js and calls these functions. Detector: YOLOX-s (Apache-2.0), class "person", threshold 0.12 (as in the OR13 R3 measurement).
// What is blurred: every person box the detector finds (a face or hand inside a person box is covered). Faces of 10 to 40 px and a back of a head were NOT found in
// the measurement (kit/real-photos-private/REPORT.md section 6), so "people blurred" means "the people the detector found".

export interface Box { left: number; top: number; width: number; height: number }

export const DETECTOR_SIZE = 640;
export const PERSON_THRESHOLD = 0.12;
export const NMS_IOU = 0.5;

/** The detector input from a RGBA picture already scaled to fit inside 640 x 640: RGB, values 0..255, planes first, grey 114 padding at the right and bottom (as OR13 R3). */
export function detectorInput(smallRgba: ArrayLike<number>, w: number, h: number): Float32Array {
  const S = DETECTOR_SIZE;
  if (w > S || h > S) throw new Error('detector input must fit inside 640 x 640');
  const inp = new Float32Array(3 * S * S).fill(114);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) inp[c * S * S + y * S + x] = smallRgba[(y * w + x) * 4 + c];
  return inp;
}

/** Size of the picture that goes into the detector for an image of W x H, and the scale from the small picture back to the image. */
export function detectorSize(W: number, H: number): { w: number; h: number; scale: number } {
  const scale = Math.min(DETECTOR_SIZE / W, DETECTOR_SIZE / H);
  return { w: Math.max(1, Math.round(W * scale)), h: Math.max(1, Math.round(H * scale)), scale };
}

const iou = (a: number[], b: number[]) => {
  const x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]), x2 = Math.min(a[0] + a[2], b[0] + b[2]), y2 = Math.min(a[1] + a[3], b[1] + b[3]);
  const i = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return i / (a[2] * a[3] + b[2] * b[3] - i);
};

/** Person boxes (in image pixels) from the raw YOLOX output [8400 x 85] (box 4, objectness 1, 80 classes). */
export function decodePersons(out: ArrayLike<number>, scale: number, W: number, H: number, conf = PERSON_THRESHOLD): Box[] {
  const S = DETECTOR_SIZE;
  const cands: { s: number; b: number[] }[] = [];
  let i = 0;
  for (const stride of [8, 16, 32]) {
    const n = S / stride;
    for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++, i++) {
      const o = i * 85;
      if (out[o + 4] * out[o + 5] < conf) continue;
      let best = 0, bi = 0;
      for (let k = 0; k < 80; k++) { const v = out[o + 4] * out[o + 5 + k]; if (v > best) { best = v; bi = k; } }
      if (bi !== 0 || best < conf) continue;
      const cx = (out[o] + gx) * stride, cy = (out[o + 1] + gy) * stride, w = Math.exp(out[o + 2]) * stride, h = Math.exp(out[o + 3]) * stride;
      cands.push({ s: best, b: [(cx - w / 2) / scale, (cy - h / 2) / scale, w / scale, h / scale] });
    }
  }
  cands.sort((a, b) => b.s - a.s);
  const keep: number[][] = [];
  for (const c of cands) if (keep.every((k) => iou(k, c.b) < NMS_IOU)) keep.push(c.b);
  const boxes: Box[] = [];
  for (const b of keep) {
    const left = Math.max(0, Math.round(b[0])), top = Math.max(0, Math.round(b[1]));
    const width = Math.min(W - left, Math.round(b[2])), height = Math.min(H - top, Math.round(b[3]));
    if (width >= 8 && height >= 8) boxes.push({ left, top, width, height });
  }
  return boxes;
}

/** One pass of a box blur along a line of pixels inside a region (edge pixels repeat). */
function blurLine(src: Uint8ClampedArray, dst: Uint8ClampedArray, start: number, step: number, n: number, r: number): void {
  for (let c = 0; c < 3; c++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += src[start + Math.min(n - 1, Math.max(0, k)) * step + c];
    for (let p = 0; p < n; p++) {
      dst[start + p * step + c] = Math.round(sum / (2 * r + 1));
      sum += src[start + Math.min(n - 1, p + r + 1) * step + c] - src[start + Math.max(0, p - r) * step + c];
    }
  }
}

/** The blur strength of a box (as the OR13 measurement: sigma = max(12, shorter side / 6) pixels, made with three box passes of that radius). */
export function blurRadius(box: Box): number { return Math.round(Math.max(12, Math.min(box.width, box.height) / 6)); }

/** Blur each box of an RGBA picture in place. Pixels outside the boxes are not touched. The alpha channel is left as it is. */
export function blurBoxes(rgba: Uint8ClampedArray, W: number, H: number, boxes: Box[]): void {
  for (const b of boxes) {
    const left = Math.max(0, b.left), top = Math.max(0, b.top), w = Math.min(W - left, b.width), h = Math.min(H - top, b.height);
    if (w < 1 || h < 1) continue;
    const r = blurRadius(b);
    const tile = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) tile.set(rgba.subarray(((top + y) * W + left) * 4, ((top + y) * W + left + w) * 4), y * w * 4);
    const tmp = new Uint8ClampedArray(tile.length);
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < h; y++) blurLine(tile, tmp, y * w * 4, 4, w, r);
      for (let x = 0; x < w; x++) blurLine(tmp, tile, x * 4, w * 4, h, r);
    }
    for (let y = 0; y < h; y++) rgba.set(tile.subarray(y * w * 4, (y * w + w) * 4), ((top + y) * W + left) * 4);
  }
}

/** True when the pixels inside every box differ from the original and nothing outside the boxes changed. For tests and for the on-device check before sending. */
export function outsideBoxesUnchanged(before: Uint8ClampedArray, after: Uint8ClampedArray, W: number, H: number, boxes: Box[]): boolean {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (boxes.some((b) => x >= b.left && x < b.left + b.width && y >= b.top && y < b.top + b.height)) continue;
    const o = (y * W + x) * 4;
    if (before[o] !== after[o] || before[o + 1] !== after[o + 1] || before[o + 2] !== after[o + 2]) return false;
  }
  return true;
}

/** Mean absolute difference per colour value inside a box between two pictures (0 = identical). A blurred box of a busy picture is far from 0. */
export function boxDifference(before: Uint8ClampedArray, after: Uint8ClampedArray, W: number, box: Box): number {
  let sum = 0, n = 0;
  for (let y = box.top; y < box.top + box.height; y++) for (let x = box.left; x < box.left + box.width; x++) {
    const o = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) { sum += Math.abs(before[o + c] - after[o + c]); n++; }
  }
  return n ? sum / n : 0;
}

/** Local variation inside a box (mean absolute step between horizontal neighbours). A blurred box has a small value. */
export function boxDetail(rgba: Uint8ClampedArray, W: number, box: Box): number {
  let sum = 0, n = 0;
  for (let y = box.top; y < box.top + box.height; y++) for (let x = box.left; x < box.left + box.width - 1; x++) {
    const o = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) { sum += Math.abs(rgba[o + c] - rgba[o + 4 + c]); n++; }
  }
  return n ? sum / n : 0;
}

// ---- OR15: face detector (YuNet, MIT, opencv_zoo face_detection_yunet_2023mar.onnx, 0.23 MB) ----
// The person detector misses faces of 10 to 40 px and the back of a head. YuNet has a FIXED 640 x 640 input, so the picture is cut into windows:
// one window with the whole picture scaled down (large faces) and 640 x 640 windows at the picture's own scale, 480 px apart (small faces).
// A face box is made 35% larger on each side before it is blurred (hair, ears, chin).
export const FACE_SIZE = 640;
export const FACE_STEP = 480;
export const FACE_THRESHOLD = 0.5;
export const FACE_PAD = 0.35;

export interface FaceWindow { x: number; y: number; w: number; h: number; scale: number }

/** The windows to run the face detector on, for a picture of W x H. Each window is cut at (x, y) with size w x h (in picture pixels) and scaled by `scale` to fit 640 x 640. */
export function faceWindows(W: number, H: number): FaceWindow[] {
  const out: FaceWindow[] = [];
  if (W > FACE_SIZE || H > FACE_SIZE) out.push({ x: 0, y: 0, w: W, h: H, scale: Math.min(FACE_SIZE / W, FACE_SIZE / H) });
  const xs: number[] = [], ys: number[] = [];
  for (let x = 0; x + FACE_SIZE < W; x += FACE_STEP) xs.push(x);
  xs.push(Math.max(0, W - FACE_SIZE));
  for (let y = 0; y + FACE_SIZE < H; y += FACE_STEP) ys.push(y);
  ys.push(Math.max(0, H - FACE_SIZE));
  for (const y of [...new Set(ys)]) for (const x of [...new Set(xs)]) out.push({ x, y, w: Math.min(FACE_SIZE, W), h: Math.min(FACE_SIZE, H), scale: 1 });
  return out;
}

/** Detector input from an RGBA window picture of w x h (both at most 640): BGR planes first, values 0..255, black padding at the right and bottom (as OpenCV YuNet). */
export function faceInput(rgba: ArrayLike<number>, w: number, h: number): Float32Array {
  const S = FACE_SIZE;
  if (w > S || h > S) throw new Error('face window must fit inside 640 x 640');
  const inp = new Float32Array(3 * S * S);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) inp[c * S * S + y * S + x] = rgba[(y * w + x) * 4 + (2 - c)];
  return inp;
}

export interface FaceOutputs { cls: ArrayLike<number>[]; obj: ArrayLike<number>[]; bbox: ArrayLike<number>[] } // one entry per stride 8, 16, 32

/** Face boxes (picture pixels, score) from the YuNet outputs of one window. */
export function decodeFaces(o: FaceOutputs, win: FaceWindow, conf = FACE_THRESHOLD): { box: Box; score: number }[] {
  const res: { box: number[]; score: number }[] = [];
  [8, 16, 32].forEach((stride, si) => {
    const n = FACE_SIZE / stride;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const i = r * n + c;
      const cl = Math.min(1, Math.max(0, o.cls[si][i])), ob = Math.min(1, Math.max(0, o.obj[si][i]));
      const s = Math.sqrt(cl * ob);
      if (s < conf) continue;
      const b = o.bbox[si];
      const cx = (c + b[i * 4]) * stride, cy = (r + b[i * 4 + 1]) * stride, w = Math.exp(b[i * 4 + 2]) * stride, h = Math.exp(b[i * 4 + 3]) * stride;
      res.push({ score: s, box: [win.x + (cx - w / 2) / win.scale, win.y + (cy - h / 2) / win.scale, w / win.scale, h / win.scale] });
    }
  });
  return res.map((r) => ({ box: { left: r.box[0], top: r.box[1], width: r.box[2], height: r.box[3] }, score: r.score }));
}

/** Merge the face boxes of all windows (overlap above 0.4 = same face), make each 35% larger, cut to the picture. Boxes under 6 px are dropped. */
export function mergeFaces(found: { box: Box; score: number }[], W: number, H: number): Box[] {
  const sorted = [...found].sort((a, b) => b.score - a.score);
  const keep: { box: Box; score: number }[] = [];
  for (const f of sorted) {
    const a = [f.box.left, f.box.top, f.box.width, f.box.height];
    if (keep.every((k) => iou([k.box.left, k.box.top, k.box.width, k.box.height], a) < 0.4)) keep.push(f);
  }
  const boxes: Box[] = [];
  for (const { box } of keep) {
    if (box.width < 6 || box.height < 6) continue;
    const px = box.width * FACE_PAD, py = box.height * FACE_PAD;
    const left = Math.max(0, Math.round(box.left - px)), top = Math.max(0, Math.round(box.top - py));
    const right = Math.min(W, Math.round(box.left + box.width + px)), bottom = Math.min(H, Math.round(box.top + box.height + py));
    if (right - left >= 6 && bottom - top >= 6) boxes.push({ left, top, width: right - left, height: bottom - top });
  }
  return boxes;
}

/** All boxes to blur: the person boxes and the face boxes. */
export function allBlurBoxes(persons: Box[], faces: Box[]): Box[] { return [...persons, ...faces]; }
