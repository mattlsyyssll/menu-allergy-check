// W5: measures "See it on your photo" in a real Chromium on the built page (dist/), network blocked, no cloud call.
// The dish list of each photo is the one the real browser run of set 4 returned (kit/browser-run/desktop-run.json), handed to the page through a stand-in
// on-device model (window.LanguageModel) so the page's own flow runs: photo chosen, "Check this menu", marks, then the on-device text program finds each dish
// and cuts the crops. Output: results.json (per dish: found or not, the matched text, the crop file), crops/<photo>-<n>.jpg.
// usage: node run-crops.mjs <base-url> <phone|desktop> <ids comma list>
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.resolve(here, '../../app/package.json'));
const { chromium } = require('@playwright/test');
const [base, form, idsArg] = process.argv.slice(2);
const ids = idsArg.split(',');
const runs = JSON.parse(fs.readFileSync(path.resolve(here, '../browser-run/desktop-run.json'), 'utf8'));
const outFile = path.resolve(here, `results-${form}.json`);
const res = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
fs.mkdirSync(path.resolve(here, 'crops'), { recursive: true });
const browser = await chromium.launch({ headless: true });
for (const id of ids) {
  const ctx = await browser.newContext(form === 'phone' ? { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 900 } });
  const dishes = runs[id].dishes;
  await ctx.addInitScript((names) => {
    const reply = JSON.stringify({ language: 'en', dishes: names.map((n) => ({ name: n, ingredients: [] })) });
    globalThis.LanguageModel = { availability: async () => 'available', create: async () => ({ prompt: async () => reply, promptStreaming: () => new ReadableStream({ start(c) { c.enqueue(reply); c.close(); } }), destroy() {} }) };
  }, dishes);
  const tried = [];
  await ctx.route('**/*', (r) => { const u = new URL(r.request().url()); if (['127.0.0.1', 'localhost'].includes(u.hostname) || ['data:', 'blob:'].includes(u.protocol)) return r.continue(); tried.push(u.hostname); return r.abort(); });
  const p = await ctx.newPage();
  const rec = { id, form, dishesReturned: dishes.length, externalRequestsTried: 0 };
  try {
    const t0 = Date.now();
    await p.goto(base, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    await p.locator('#al-peanut').check(); await p.locator('#next1').click();
    await p.locator('#photo').setInputFiles(path.resolve(here, '../real-photos-fresh4/menus', id + '.jpg'));
    await p.waitForFunction(() => !document.getElementById('preview').hidden || !document.getElementById('photoWarn').hidden, null, { timeout: 60000 });
    if (await p.locator('#photoWarn').isVisible()) await p.locator('#photoUse').click();
    await p.waitForFunction(() => !document.getElementById('run').disabled, null, { timeout: 30000 });
    await p.locator('#run').click();
    await p.waitForFunction(() => !document.getElementById('next3').disabled, null, { timeout: 120000, polling: 500 });
    const t1 = Date.now();
    await p.waitForFunction(() => /found on your photo|did not start/.test(document.getElementById('cropNote').textContent || ''), null, { timeout: 240000, polling: 500 });
    rec.locateMs = Date.now() - t1;
    rec.cropNote = await p.$eval('#cropNote', (e) => e.textContent);
    rec.rows = await p.$$eval('#dishes > li.dish:not(.unreadRow)', (els) => els.map((e) => ({
      name: e.querySelector('h3')?.textContent || '',
      mark: (e.querySelector('.badge')?.textContent || '').trim(),
      found: !!e.querySelector('details.seeIt'),
      note: e.querySelector('.seeIt.none')?.textContent || '',
      text: e.querySelector('details.seeIt .hint')?.textContent.match(/read here: "(.*)"\. The outline/)?.[1] ?? '',
      src: e.querySelector('details.seeIt img.crop')?.getAttribute('src') || '',
    })));
    rec.rows.forEach((r, i) => { if (r.src) { const f = `crops/${id}-${i}.jpg`; fs.writeFileSync(path.resolve(here, f), Buffer.from(r.src.split(',')[1], 'base64')); r.file = f; } delete r.src; });
    rec.found = rec.rows.filter((r) => r.found).length;
    rec.noOverflow = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    console.log(id, form, 'dishes', rec.rows.length, 'found', rec.found, 'locateMs', rec.locateMs);
    if (id === ids[0]) await p.screenshot({ path: path.resolve(here, `shot-${form}-${id}.png`), fullPage: false });
  } catch (e) { rec.error = String(e.message).slice(0, 300); console.log(id, 'ERROR', rec.error); await p.screenshot({ path: path.resolve(here, `error-${form}-${id}.png`) }).catch(() => {}); }
  rec.externalRequestsTried = tried.length; rec.externalHosts = [...new Set(tried)];
  res[id] = rec; fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
  await ctx.close();
}
await browser.close();
