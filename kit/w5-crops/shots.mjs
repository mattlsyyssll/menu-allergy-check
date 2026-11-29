// W5: gallery screenshots of "See it on your photo": the recorded real-photo run (bundled photo, recorded replies) with the shipped text program, 375x812 touch, network blocked.
// usage: node shots.mjs <base-url> <out-dir> [recordedBtn|recordedRealBtn]
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.resolve(here, '../../app/package.json'))('@playwright/test');
const [base, outDir, btn = 'recordedRealBtn'] = process.argv.slice(2);
const b = await chromium.launch();
for (const [form, ctxOpt] of [['375', { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }], ['desktop', { viewport: { width: 1100, height: 900 } }]]) {
  const ctx = await b.newContext(ctxOpt); const tried = [];
  await ctx.route('**/*', (r) => { const u = new URL(r.request().url()); if (['127.0.0.1', 'localhost'].includes(u.hostname) || ['data:', 'blob:'].includes(u.protocol)) return r.continue(); tried.push(u.hostname); return r.abort(); });
  const p = await ctx.newPage();
  await p.goto(base, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
  await p.locator('#al-peanut').check(); await p.locator('#next1').click();
  await p.locator('#' + btn).click();
  await p.waitForFunction(() => /found on your photo|did not start/.test(document.getElementById('cropNote').textContent || ''), null, { timeout: 240000, polling: 500 });
  await p.waitForTimeout(500);
  console.log(form, await p.$eval('#cropNote', (e) => e.textContent), 'external tried:', tried.length);
  // the first marked dish that has a crop: open its block and shoot the dish row
  const li = p.locator('#dishes li.dish.avoid:has(details.seeIt), #dishes li.dish.ask:has(details.seeIt)').first();
  await li.locator('details.seeIt summary').click();
  await li.scrollIntoViewIfNeeded();
  await li.screenshot({ path: path.resolve(outDir, `see-it-on-photo-${form}.png`) });
  // a dish row with no match, if any, for the "Not found" line
  const none = p.locator('#dishes li.dish:has(.seeIt.none)').first();
  if (await none.count()) await none.screenshot({ path: path.resolve(outDir, `see-it-not-found-${form}.png`) });
  await p.locator('#next3').click(); await p.waitForTimeout(400);
  const card = p.locator('#summaryCard'); await card.scrollIntoViewIfNeeded();
  await card.screenshot({ path: path.resolve(outDir, `summary-thumbnails-${form}.png`) });
  console.log(form, 'overflow px', await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
  await ctx.close();
}
await b.close();
