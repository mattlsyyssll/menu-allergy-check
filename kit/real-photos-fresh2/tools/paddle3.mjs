// Measures the app's own variant code (bundle/variants.js) in Node on the photos the app would read (prep/<set>: 1280 px, JPEG 85, as src/image.ts makes them). usage: node paddle3.mjs <dev|held> <prepdir> <out.json>
import Ocr from '@gutenye/ocr-node'; import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path';
import { makeVariants, unionLines } from '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/ocr-cache/bundle/variants.js';
const [set, prep, out] = process.argv.slice(2);
const ids = fs.readdirSync(prep).filter((f) => f.endsWith('.jpg')).map((f) => f.replace('.jpg', '')).sort();
const ocr = await Ocr.create(); const res = {};
for (const id of ids) {
  const t0 = Date.now(); const { data, info } = await sharp(path.join(prep, id + '.jpg')).ensureAlpha(1).raw().toBuffer({ resolveWithObject: true });
  const readings = [];
  for (const v of makeVariants(data, info.width, info.height)) readings.push((await ocr.detect({ data: new Uint8Array(v.data), width: v.width, height: v.height })).texts.map((t) => t.text));
  const lines = unionLines(readings); res[id] = { text: lines.join('\n'), readMs: Date.now() - t0 }; console.log(id, lines.length, Date.now() - t0);
}
fs.writeFileSync(out, JSON.stringify(res));
