// OR27: (1) the progress line of a private read does not say "on this device"; (2) the recipe lookup is split into batches of at most 8 names, at most 3 at a time.
import { describe, expect, it } from 'vitest';
import { runCheck, RECIPE_BATCH_SIZE, RECIPE_PARALLEL, type CloudEngine, type DeviceEngine } from '../src/pipeline';
import type { AllergyList } from '../src/core/core';

const LIST: AllergyList = { allergens: ['peanut'], custom: ['dragonfruit'] };
const names = (n: number) => Array.from({ length: n }, (_, i) => `Dish ${String.fromCharCode(65 + (i % 26))}${i}`);
const menuJson = (ns: string[]) => JSON.stringify({ language: 'en', dishes: ns.map((n) => ({ name: n, nameEnglish: n, ingredients: [] })) });
const recipeJson = (ns: string[]) => JSON.stringify({ dishes: ns.map((n) => ({ name: n, confident: true, ingredients: [{ name: 'rice', level: 'common' }], ratings: [{ allergen: 'peanut', rating: 'never', why: 'none' }] })) });
const namesIn = (prompt: string): string[] => JSON.parse(prompt.slice(prompt.indexOf('Dishes:\n') + 8)).map((d: { name: string }) => d.name);

describe('OR27 reading label', () => {
  async function messages(opts: object, text = false) {
    const seen: string[] = [];
    const ns = names(3);
    const device: DeviceEngine = { async readMenu(_i, onPartial) { onPartial?.(menuJson(ns)); return menuJson(ns); } };
    await runCheck({ imageDataUrl: 'x', list: LIST, device, ...(text ? { textMenu: { language: 'en', dishes: ns.map((n) => ({ name: n, ingredients: [] })) } } : {}), ...opts, onUpdate: (s) => seen.push(s.message) });
    return seen;
  }
  it('uses the label the caller passes, with the "dishes read so far" suffix', async () => {
    const label = 'Blurring people on this device, then reading the menu in the cloud...';
    const seen = await messages({ readingLabel: label });
    expect(seen[0]).toBe(label);
    expect(seen.some((m) => m.startsWith(label) && m.includes('dish(es) read so far'))).toBe(true);
    expect(seen.some((m) => m.includes('Reading the menu on this device'))).toBe(false);
  });
  it('keeps the old wording by default and for a typed menu', async () => {
    const seen = await messages({});
    expect(seen[0]).toBe('Reading the menu on this device...');
    expect(seen.some((m) => m === 'Reading the menu on this device... 3 dish(es) read so far')).toBe(true);
    expect((await messages({ readingLabel: 'X...' }, true))[0]).toBe('Reading the typed menu on this device...');
  });
});

describe('OR27 recipe batches', () => {
  function setup(n: number, behave: (dishes: string[], call: number) => Promise<string>) {
    const ns = names(n);
    const device: DeviceEngine = { async readMenu() { return menuJson(ns); } };
    const sent: string[][] = [];
    const prompts: string[] = [];
    let active = 0, maxActive = 0, call = 0;
    const cloud: CloudEngine = { async recipes(payload) {
      const mine = namesIn(payload.prompt);
      sent.push(mine); prompts.push(payload.prompt);
      active++; maxActive = Math.max(maxActive, active);
      try { return await behave(mine, ++call); } finally { active--; }
    } };
    return { ns, device, cloud, sent, prompts, max: () => maxActive };
  }
  it('18 names: 3 batches (8, 8, 2), all answered, nothing but dish names in the request', async () => {
    const t = setup(18, async (d) => { await new Promise((r) => setTimeout(r, 5)); return recipeJson(d); });
    const s = await runCheck({ imageDataUrl: 'x', list: LIST, device: t.device, cloud: t.cloud });
    expect(RECIPE_BATCH_SIZE).toBe(8); expect(RECIPE_PARALLEL).toBe(3);
    expect(t.sent.map((x) => x.length).sort((a, b) => b - a)).toEqual([8, 8, 2]);
    expect(s.recipeStep).toMatchObject({ lookedUp: 18, batches: 3, failedBatches: 0, answeredBy: 'cloud' });
    expect(s.cloudLog.length).toBe(3);
    expect(s.dishes.every((d) => d.recipeFrom === 'cloud' && d.decision?.mark !== 'ask')).toBe(true);
    for (const p of t.prompts) expect(p).not.toMatch(/dragonfruit|staff said|my list/i);
  });
  it('at most 3 requests run at a time (5 batches)', async () => {
    const t = setup(40, async (d) => { await new Promise((r) => setTimeout(r, 15)); return recipeJson(d); });
    const s = await runCheck({ imageDataUrl: 'x', list: LIST, device: t.device, cloud: t.cloud });
    expect(t.sent.length).toBe(5);
    expect(t.max()).toBe(3);
    expect(s.recipeStep.batches).toBe(5);
  });
  it('a batch that fails twice makes only its own dishes Ask the kitchen; the others keep their recipes', async () => {
    const t = setup(18, async (d) => { if (d.includes('Dish A0')) throw new Error('boom'); return recipeJson(d); });
    const s = await runCheck({ imageDataUrl: 'x', list: LIST, device: t.device, cloud: t.cloud });
    // first batch (8 dishes) tried twice, the other two once each
    expect(t.sent.length).toBe(4);
    const failed = s.dishes.filter((d) => d.recipeFrom !== 'cloud');
    expect(failed.length).toBe(8);
    expect(failed.every((d) => d.decision?.mark === 'ask')).toBe(true);
    expect(s.dishes.filter((d) => d.recipeFrom === 'cloud').length).toBe(10);
    expect(s.recipeStep).toMatchObject({ batches: 3, failedBatches: 1, answeredBy: 'cloud' });
    expect(s.cloudLog.filter((e) => e.outcome === 'failed').length).toBe(2);
    expect(s.warnings.length).toBe(1);
  });
  it('a batch that times out gets its own retry and its log entries are closed', async () => {
    const t = setup(10, async (d, call) => (d.includes('Dish A0') && call <= 2 ? new Promise<string>(() => {}) : recipeJson(d)));
    const s = await runCheck({ imageDataUrl: 'x', list: LIST, device: t.device, cloud: t.cloud, cloudTimeoutMs: 30 });
    expect(s.dishes.every((d) => d.recipeFrom === 'cloud')).toBe(true);
    expect(s.cloudLog.some((e) => e.outcome === 'failed' && /timed out|timeout/i.test(e.error ?? ''))).toBe(true);
    expect(s.events.length).toBeGreaterThanOrEqual(1);
  });
  it('the cache keeps working: cached dishes are not sent and only the rest is batched', async () => {
    const t = setup(12, async (d) => recipeJson(d));
    const cached = new Map<number, any>();
    for (let i = 0; i < 4; i++) cached.set(i, { name: t.ns[i], confident: true, ingredients: [], ratings: [{ allergen: 'peanut', rating: 'never', why: 'x' }] });
    const saved: string[] = [];
    const cache = { lookup: async () => cached, save: async (d: { name: string }) => { saved.push(d.name); } };
    const s = await runCheck({ imageDataUrl: 'x', list: LIST, device: t.device, cloud: t.cloud, cache });
    expect(t.sent.flat().length).toBe(8);
    expect(t.sent.flat().some((n) => t.ns.slice(0, 4).includes(n))).toBe(false);
    expect(s.recipeStep).toMatchObject({ fromCache: 4, lookedUp: 8 });
    expect(saved.length).toBe(8);
  });
});
