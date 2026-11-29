// W5: contact sheets of the crops (found dishes only) for the by-eye check. usage: node make-sheets.mjs  -> sheets/sheet-<n>.png and sheets/index.json
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.resolve(here, '../../app/package.json'))('@playwright/test');
const res = JSON.parse(fs.readFileSync(path.resolve(here, 'results-desktop.json'), 'utf8'));
const prev = process.env.PREV ? JSON.parse(fs.readFileSync(path.resolve(here, process.env.PREV), 'utf8')) : null;
const items = []; for (const [id, r] of Object.entries(res)) r.rows.forEach((x, i) => { if (x.found && !(prev && prev[id]?.rows[i]?.found && prev[id].rows[i].text === x.text)) items.push({ id, i, name: x.name, text: x.text, file: x.file }); });
fs.mkdirSync(path.resolve(here, process.env.OUT || 'sheets'), { recursive: true });
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1180, height: 800 } });
const per = 10, index = [];
for (let s = 0; s * per < items.length; s++) {
  const part = items.slice(s * per, (s + 1) * per);
  const cells = part.map((x, k) => { const n = s * per + k + 1; index.push({ n, ...x, sheet: s + 1 }); return `<div style="width:570px;border:1px solid #999;padding:4px;margin:4px;display:inline-block;vertical-align:top;font:14px sans-serif"><b>#${n} ${x.id}</b> dish: <b>${x.name.replace(/</g, '&lt;')}</b><br><img style="width:560px" src="data:image/jpeg;base64,${fs.readFileSync(path.resolve(here, x.file)).toString('base64')}"></div>`; }).join('');
  await p.setContent(`<body style="margin:0">${cells}</body>`);
  await p.screenshot({ path: path.resolve(here, `${process.env.OUT || 'sheets'}/sheet-${s + 1}.png`), fullPage: true });
}
fs.writeFileSync(path.resolve(here, `${process.env.OUT || 'sheets'}/index.json`), JSON.stringify(index, null, 1));
console.log(items.length, 'crops', Math.ceil(items.length / per), process.env.OUT || 'sheets');
await b.close();
