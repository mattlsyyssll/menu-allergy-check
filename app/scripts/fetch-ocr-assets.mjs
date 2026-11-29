// Downloads the text-recognition, blur and model files that are too big for the GitHub web upload,
// from the live site, and checks each one against a pinned SHA-256. Usage: npm run fetch-assets
// Files go to public/ocr/. A file that already exists with the right hash is kept. Any mismatch stops with exit code 1.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const BASE = process.env.OCR_ASSET_BASE || 'https://menu-allergy-check.vercel.app/ocr/';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'ocr');
const FILES = {
  'NOTICE.txt': '7b8427fef6009db2f90225a8bfb47e88ce3671006f1c3dadfbd33bc587a18f05',
  'det.onnx': '30a86f5731181461d08021402766601e4302a9b9b9666be8aff402696339cdff',
  'keys.txt': '28b2362ad4ab2dc38769aa72feb535e3a9ddb3fd2a7585a05920e6393b1dc7f7',
  'ocr-engine.js': '3104d8dc7628474ea89f3f6faa11be413abf1bf5563167cd7eeec5404e81fb1b',
  'ort-wasm-simd-threaded.jsep.mjs': '7838b4b2e77d6f1a739cd0de800e7f18a089328b365e6af4d416a88a94fd7fd3',
  'ort-wasm-simd-threaded.jsep.wasm': '5ab8361783822d02a57d1e97cf2514bceb451a628f2b29ae0d7b6e618201ff8f',
  'ort-wasm-simd-threaded.mjs': '30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3',
  'ort-wasm-simd-threaded.wasm': '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d',
  'rec.onnx': '06b3e6af6c59a1ba5d53790ed8c2e4b2de389870b6cf5a97f349f3412cb269c0',
  'yolox_s.onnx': 'c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063',
  'yunet.onnx': '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4',
};
const sha = (b) => createHash('sha256').update(b).digest('hex');
await mkdir(OUT, { recursive: true });
let bad = 0;
for (const [name, want] of Object.entries(FILES)) {
  const dest = path.join(OUT, name);
  const have = await readFile(dest).catch(() => null);
  if (have && sha(have) === want) { console.log('ok (kept)  ', name); continue; }
  const res = await fetch(BASE + name);
  if (!res.ok) { console.error('FAILED', name, 'HTTP', res.status); bad++; continue; }
  const buf = Buffer.from(await res.arrayBuffer());
  const got = sha(buf);
  if (got !== want) { console.error('HASH MISMATCH', name, 'expected', want, 'got', got); bad++; continue; }
  await writeFile(dest, buf);
  console.log('ok (fetched)', name, buf.length, 'bytes');
}
if (bad) { console.error(bad, 'file(s) failed'); process.exit(1); }
console.log('all', Object.keys(FILES).length, 'files match their pinned hashes');
