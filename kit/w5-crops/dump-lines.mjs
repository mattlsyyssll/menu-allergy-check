// W5 debug: prints the text lines the shipped on-device text program reads from a set-4 photo, in Chromium. usage: node dump-lines.mjs <base> <id>
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.resolve(here, '../../app/package.json'))('@playwright/test');
const [base, id] = process.argv.slice(2);
const b = await chromium.launch(); const p = await (await b.newContext()).newPage();
await p.goto(base);
const b64 = fs.readFileSync(path.resolve(here, '../real-photos-fresh4/menus', id + '.jpg')).toString('base64');
const out = await p.evaluate(async (b64) => {
  const blob = await (await fetch('data:image/jpeg;base64,' + b64)).blob();
  const bm = await createImageBitmap(blob); const k = Math.min(1, 2560 / Math.max(bm.width, bm.height));
  const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
  const m = await import('/ocr/ocr-engine.js'); const e = await m.createOcrEngine(location.origin + '/ocr/');
  const t0 = Date.now(); const r = await e.recogniseLines(c.toDataURL('image/jpeg', 0.85));
  return { w: r.width, h: r.height, ms: Date.now() - t0, lines: r.lines.map((l) => l.text) };
}, b64);
console.log(out.w, out.h, out.ms, out.lines.length); console.log(out.lines.join('\n'));
await b.close();
