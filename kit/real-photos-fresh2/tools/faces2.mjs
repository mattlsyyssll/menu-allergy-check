// OR15: person (YOLOX-s) + face (YuNet, windows) blur of the 2560 px copy, using the SAME pure functions as the app (app/src/redact.ts).
// usage: node faces2.mjs <dev|held|fresh> [faceConf]   -> prep/<set>-blur2-2560/*.jpg and prep/<set>-2560/*.jpg (fresh only), runs report faces-<set>.json
import * as ort from 'onnxruntime-node'; import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path';
import { detectorInput, detectorSize, decodePersons, faceWindows, faceInput, decodeFaces, mergeFaces, blurBoxes, FACE_SIZE, DETECTOR_SIZE } from '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/../app/src/redact.ts';
const KIT = '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit'; const MOD = KIT + '/ocr-cache/models'; const GG = process.env.GDIR ?? '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/real-photos-fresh2'; const PREP = process.env.GPREP ?? (GG + '/prep');
const [set, confArg] = process.argv.slice(2); const FC = Number(confArg || 0.6);
const INDIR = process.env.GIN ?? (GG + '/menus');
const yolo = await ort.InferenceSession.create(path.join(MOD, 'yolox_s.onnx'));
const yunet = await ort.InferenceSession.create(path.join(MOD, 'yunet.onnx'));
const outDir = path.join(PREP, `${set}-blur2-2560`); fs.mkdirSync(outDir, { recursive: true }); fs.mkdirSync(path.join(PREP, `${set}-2560`), { recursive: true });
const report = {};
for (const f of fs.readdirSync(INDIR).filter((x) => x.endsWith('.jpg')).sort()) {
  const id = f.replace('.jpg', ''); const t0 = Date.now();
  const big = await sharp(path.join(INDIR, f)).rotate().resize(2560, 2560, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
  fs.writeFileSync(path.join(PREP, `${set}-2560`, f), big);
  const { data, info } = await sharp(big).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const W = info.width, H = info.height;
  const px = new Uint8ClampedArray(data);
  // persons
  const d = detectorSize(W, H);
  const sm = await sharp(big).resize(d.w, d.h).ensureAlpha().raw().toBuffer();
  const po = await yolo.run({ [yolo.inputNames[0]]: new ort.Tensor('float32', detectorInput(sm, d.w, d.h), [1, 3, DETECTOR_SIZE, DETECTOR_SIZE]) });
  const persons = decodePersons(po[yolo.outputNames[0]].data, d.scale, W, H);
  const t1 = Date.now();
  // faces
  const found = [];
  for (const win of faceWindows(W, H)) {
    const w = Math.min(win.w, W - win.x), h = Math.min(win.h, H - win.y);
    const tw = Math.max(1, Math.round(w * win.scale)), th = Math.max(1, Math.round(h * win.scale));
    const raw = await sharp(big).extract({ left: win.x, top: win.y, width: w, height: h }).resize(tw, th).ensureAlpha().raw().toBuffer();
    const o = await yunet.run({ input: new ort.Tensor('float32', faceInput(raw, tw, th), [1, 3, FACE_SIZE, FACE_SIZE]) });
    found.push(...decodeFaces({ cls: [o.cls_8.data, o.cls_16.data, o.cls_32.data], obj: [o.obj_8.data, o.obj_16.data, o.obj_32.data], bbox: [o.bbox_8.data, o.bbox_16.data, o.bbox_32.data] }, win, FC));
  }
  const faces = mergeFaces(found, W, H);
  blurBoxes(px, W, H, [...persons, ...faces]);
  await sharp(Buffer.from(px.buffer), { raw: { width: W, height: H, channels: 4 } }).removeAlpha().jpeg({ quality: 85 }).toFile(path.join(outDir, f));
  report[id] = { W, H, persons, faces, scores: found.map((x) => +x.score.toFixed(2)).sort((a, b) => b - a).slice(0, 12), ms_persons: t1 - t0, ms_faces: Date.now() - t1 };
  console.log(id, W + 'x' + H, 'persons', persons.length, 'faces', faces.length, 'windows', faceWindows(W, H).length, 'ms', Date.now() - t1);
}
fs.writeFileSync(path.join(GG, `faces-${set}.json`), JSON.stringify(report, null, 1));
