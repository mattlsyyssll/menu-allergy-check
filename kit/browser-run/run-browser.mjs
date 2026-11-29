// W2 runner: drives the app page like a parent in a real Chromium (Playwright) and saves dish list, marks, receipt per photo.
// usage: node run-browser.mjs <base-url> <out.json> <desktop|phone> <ids comma list> [headed]
// Paths are relative to this file. Playwright is loaded from the local npx cache (no new download). The App Check debug token is read from the app's .env.local and never printed.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(process.env.PW_MODULES || './node_modules/');
const { chromium } = require('playwright');
const [base, outRel, form, idsArg, headedArg] = process.argv.slice(2);
const out = path.resolve(here, outRel); const ids = idsArg.split(',');
const SET = path.resolve(here, process.env.W2_SET || '../real-photos-fresh4'); // set folder holding menus/ (default: set 4)
const envText = ['.env.local', '.env.development.local'].map((f) => { try { return fs.readFileSync(path.resolve(here, '../../app/' + f), 'utf8'); } catch { return ''; } }).join('\n');
const dbg = (envText.match(/^VITE_APPCHECK_DEBUG_TOKEN=(.*)$/m) || [])[1]?.replace(/^["']|["']$/g, '');
const useDebug = !/^https:\/\/menu-allergy-check\.vercel\.app/.test(base) && !!dbg; // only on localhost: reCAPTCHA does not run there
const LIST = ['al-peanut', 'al-sesame', 'al-crustacean', 'al-mollusc']; // peanut + sesame + shellfish (the protocol has no list; the harness used an empty one)
const res = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
const browser = await chromium.launch({ headless: !headedArg });
const bver = browser.version();
for (const id of ids) {
  if (res[id]?.dishes) continue;
  const ctx = await browser.newContext(form === 'phone'
    ? { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
    : { viewport: { width: 1280, height: 900 } });
  if (useDebug) await ctx.addInitScript((t) => { self.FIREBASE_APPCHECK_DEBUG_TOKEN = t; }, dbg);
  const p = await ctx.newPage();
  const rec = { id, form, browser: bver, base, requests: [], consoleErrors: [] };
  p.on('console', (m) => { if (m.type() === 'error') rec.consoleErrors.push(m.text().slice(0, 160)); });
  p.on('request', (r) => { const u = new URL(r.url()); if (!['localhost', 'menu-allergy-check.vercel.app'].includes(u.hostname) && r.method() === 'POST') rec.requests.push(u.hostname + u.pathname.replace(/\/projects\/[^/]+/, '/projects/P').slice(0, 80)); });
  try {
    const t0 = Date.now();
    await p.goto(base, { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    for (const a of LIST) { await p.locator('#' + a).check(); }
    await p.locator('#next1').click();
    await p.locator('#photo').setInputFiles(path.join(SET, 'menus', id + '.jpg'));
    await p.waitForFunction(() => !document.getElementById('preview').hidden || !document.getElementById('photoWarn').hidden, null, { timeout: 60000 });
    if (await p.locator('#photoWarn').isVisible()) { rec.photoWarn = (await p.locator('#photoWarnLine').textContent()); await p.locator('#photoUse').click(); }
    await p.waitForFunction(() => !document.getElementById('run').disabled, null, { timeout: 30000 });
    const t1 = Date.now();
    await p.locator('#run').click();
    await p.waitForFunction(() => !document.getElementById('next3').disabled, null, { timeout: 420000, polling: 1000 });
    rec.readMs = Date.now() - t1; rec.totalMs = Date.now() - t0;
    await p.waitForTimeout(1500);
    rec.dishes = await p.$$eval('#dishes > li.dish:not(.unreadRow)', (els) => els.map((e) => e.querySelector('h3')?.textContent || ''));
    rec.marks = await p.$$eval('#dishes > li.dish:not(.unreadRow)', (els) => els.map((e) => (e.querySelector('.badge')?.textContent || '').trim()));
    rec.unreadNotice = await p.$eval('#unreadNotice', (e) => e.hidden ? '' : e.textContent.replace(/\s+/g, ' ').slice(0, 300));
    rec.receipt = await p.$eval('#leftPanel', (e) => e.innerText.replace(/\n+/g, '\n').slice(0, 6000));
    const m = rec.receipt.match(/(\d+) person box|(no person found)/); rec.personBoxes = m ? (m[1] ? +m[1] : 0) : null;
    const f = rec.receipt.match(/(\d+) face box/); rec.faceBoxes = f ? +f[1] : 0;
    rec.progressText = await p.$eval('#progressText', (e) => e.textContent);
    console.log(id, form, 'dishes', rec.dishes.length, 'person', rec.personBoxes, 'face', rec.faceBoxes, 'ms', rec.readMs, 'reqs', rec.requests.length);
  } catch (e) {
    rec.error = String(e.message).slice(0, 300);
    rec.progressText = await p.$eval('#progressText', (x) => x.textContent).catch(() => null);
    rec.receipt = await p.$eval('#leftPanel', (x) => x.innerText.slice(0, 3000)).catch(() => null);
    await p.screenshot({ path: path.resolve(here, `error-${form}-${id}.png`) }).catch(() => {});
    console.log(id, form, 'ERROR', rec.error);
  }
  res[id] = rec; fs.writeFileSync(out, JSON.stringify(res, null, 1));
  await ctx.close();
  if (rec.error && /quota|429|DAILY/i.test(rec.error + (rec.progressText || ''))) break;
}
await browser.close();
