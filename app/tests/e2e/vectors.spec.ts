// OR38: the SAME shared vectors (tests/vectors/vectors-v1.json) run through the BUILT page (dist/) in Chromium, network blocked. The page exposes the
// read-only pure function `menuCheckVectors.run` (src/main.ts), which calls the app's own pipeline. The marks, kinds and reasons must equal the file,
// which tests/or38-vectors.test.ts checks in Node, so Node and the browser agree. Runs on a desktop viewport and on a 375x812 touch phone viewport.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { blockNetwork } from './net';

const file = JSON.parse(readFileSync(new URL('../vectors/vectors-v1.json', import.meta.url), 'utf8')) as { cases: { id: string; expect: unknown }[] };

test('the built page gives the same marks and reasons as the vectors file', async ({ page }) => {
  const tried = await blockNetwork(page);
  await page.goto('/');
  await page.waitForFunction(() => !!(globalThis as { menuCheckVectors?: unknown }).menuCheckVectors);
  const triedAtStart = tried.length; // a local build with Firebase keys tries its own start-up calls (blocked); the vectors must try none
  const results = await page.evaluate(async (cases) => {
    const api = (globalThis as unknown as { menuCheckVectors: { run(v: unknown): Promise<unknown> } }).menuCheckVectors;
    const out: Record<string, unknown> = {};
    for (const { expect: _e, ...input } of cases as { id: string; expect: unknown }[]) out[input.id] = await api.run(input);
    return out;
  }, file.cases);
  const different = file.cases.filter((c) => JSON.stringify(results[c.id]) !== JSON.stringify(c.expect)).map((c) => c.id);
  expect(different).toEqual([]);
  expect(Object.keys(results).length).toBe(file.cases.length);
  expect(file.cases.length).toBeGreaterThanOrEqual(40);
  expect(tried.slice(triedAtStart)).toEqual([]);
});

test('the page works at this size: no sideways scroll, the allergy list step is reachable by tap and keyboard', async ({ page }) => {
  await blockNetwork(page);
  await page.goto('/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.locator('#al-peanut').check();
  await page.locator('#next1').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#photo')).toBeAttached();
});
