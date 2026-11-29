// W7: private on-device review. Guard (accepted and discarded quotes, several scripts), never clears, never leaves the device,
// timeout keeps the rule marks, receipt line. The page test at the end runs the real page with a stubbed LanguageModel.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { runCheck, type CheckState, type DeviceEngine } from '../src/pipeline';
import { checkSuggestion, foldText, parseReview, privateReviewLine, reviewDishes, emptyStats, type ReviewModel } from '../src/privateReview';
import type { AllergyList, CloudRecipe, MenuDish } from '../src/core/core';

const dish = (name: string, extra: Partial<MenuDish> = {}): MenuDish => ({ name, ingredients: [], ...extra });
const recipe = (...names: string[]): CloudRecipe => ({ name: 'x', confident: true, ingredients: names.map((n) => ({ name: n, level: 'common' as const })) });
const L = (...allergens: AllergyList['allergens']): AllergyList => ({ allergens, custom: [] });
const sug = (allergen: string, quote: string) => ({ raise: true, allergen, quote, why: 'because' });

describe('W7 guard: accepted quotes', () => {
  it('English quote from the recipe that the word tables know', () => {
    const g = checkSuggestion(sug('wheat', 'panko breadcrumbs'), L('wheat'), dish('Chicken Katsu'), recipe('chicken', 'panko breadcrumbs'));
    expect(g).toMatchObject({ ok: true, allergen: 'Wheat / gluten', where: 'recipe' });
  });
  it('normalises case, spaces and full-width letters on both sides', () => {
    expect(checkSuggestion(sug('wheat', 'PANKO    Breadcrumbs'), L('wheat'), dish('Katsu'), recipe('panko breadcrumbs')).ok).toBe(true);
    expect(checkSuggestion(sug('wheat', 'panko breadcrumbs'), L('wheat'), dish('Katsu'), recipe('ｐａｎｋｏ　ｂｒｅａｄｃｒｕｍｂｓ')).ok).toBe(true);
    expect(foldText('炸 蝦')).toBe('炸蝦');
  });
  it('an ingredient that the recipe lists, with no table entry for it, is accepted for an allergen on the list', () => {
    const g = checkSuggestion(sug('egg', 'special house sauce'), L('egg'), dish('Roast Duck'), recipe('duck', 'special house sauce'));
    expect(g).toMatchObject({ ok: true, via: 'recipe-ingredient', where: 'recipe' });
  });
  it('Chinese: the quote is a piece of the printed dish name (word table)', () => {
    const g = checkSuggestion(sug('crustacean', '蝦'), L('crustacean'), dish('炸蝦天婦羅'), undefined);
    expect(g).toMatchObject({ ok: true, via: 'table', where: 'menu' });
  });
  it('Chinese with spaces the model added', () => {
    expect(checkSuggestion(sug('crustacean', '炸 蝦'), L('crustacean'), dish('炸蝦天婦羅')).ok).toBe(true);
  });
  it('Japanese: the quote is a piece of the printed dish name (word table)', () => {
    expect(checkSuggestion(sug('crustacean', '海老'), L('crustacean'), dish('海老フライ'))).toMatchObject({ ok: true, via: 'table' });
  });
  it('the allergen may be named by its label or id; a custom item works', () => {
    expect(checkSuggestion(sug('Wheat / gluten', 'panko'), L('wheat'), dish('Katsu'), recipe('panko')).ok).toBe(true);
    expect(checkSuggestion(sug('kiwi', 'kiwi coulis'), { allergens: [], custom: ['kiwi'] }, dish('Pavlova'), recipe('kiwi coulis')).ok).toBe(true);
  });
});

describe('W7 guard: discarded suggestions', () => {
  const cases: [string, ReturnType<typeof checkSuggestion>][] = [
    ['quote not on the menu or recipe (English)', checkSuggestion(sug('egg', 'mayonnaise'), L('egg'), dish('Roast Duck'), recipe('duck', 'salt'))],
    ['quote translated, so not on the menu (Chinese dish, English quote)', checkSuggestion(sug('crustacean', 'shrimp'), L('crustacean'), dish('炸蝦天婦羅'))],
    ['quote from another dish (Japanese)', checkSuggestion(sug('crustacean', '海老'), L('crustacean'), dish('鶏の唐揚げ'))],
    ['allergen not on the list', checkSuggestion(sug('peanut', 'panko'), L('wheat'), dish('Katsu'), recipe('panko'))],
    ['allergen "none"', checkSuggestion(sug('none', 'panko'), L('wheat'), dish('Katsu'), recipe('panko'))],
    ['empty quote', checkSuggestion(sug('wheat', ''), L('wheat'), dish('Katsu'), recipe('panko'))],
    ['quote of one or two Latin letters', checkSuggestion(sug('wheat', 'ra'), L('wheat'), dish('Katsu'), recipe('panko', 'ramen'))],
    ['quote on the menu but it matches no table entry and is no recipe ingredient', checkSuggestion(sug('egg', 'Mystery'), L('egg'), dish('Mystery Bowl'), recipe('rice'))],
    ['no quote field', checkSuggestion({ raise: true, allergen: 'egg' }, L('egg'), dish('x'))],
  ];
  it.each(cases)('%s', (_n, g) => { expect(g.ok).toBe(false); });
  it('the reasons are counted by kind', () => {
    expect(cases.map(([, g]) => (g.ok ? 'ok' : g.why))).toEqual(['quote_not_in_text', 'quote_not_in_text', 'quote_not_in_text', 'allergen_not_on_list', 'allergen_not_on_list', 'no_quote', 'no_quote', 'quote_not_matching', 'no_quote']);
  });
});

const fakeModel = (answer: (prompt: string) => string): ReviewModel & { prompts: string[] } => {
  const prompts: string[] = [];
  return { prompts, async prompt(t) { prompts.push(t); return answer(t); } };
};
const results = (...r: object[]) => JSON.stringify({ results: r });

describe('W7 review run', () => {
  it('parses a reply with fences and strings', () => {
    expect(parseReview('```json\n{"results":[{"dish":"1","raise":"true","allergen":"egg","quote":"x","why":"y"}]}\n```')).toEqual([{ dish: 1, sug: { dish: '1', raise: true, allergen: 'egg', quote: 'x', why: 'y' } }]);
    expect(parseReview('not json')).toBeNull();
  });
  it('batches, keeps accepted raises, counts discards, never raises a dish the guard refused', async () => {
    const items = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ index: i, dish: dish(`Zed${i}`), recipe: recipe(i === 1 ? 'special house sauce' : 'rice') }));
    const m = fakeModel((p) => results(
      ...(p.includes('"Zed1"') ? [{ dish: 2, raise: true, allergen: 'egg', quote: 'special house sauce', why: 'sauce' }] : []),
      ...(p.includes('"Zed5"') ? [{ dish: 1, raise: true, allergen: 'egg', quote: 'invented words', why: 'guess' }] : [])));
    const out = await reviewDishes(m, items, L('egg'), { batch: 5 });
    expect(m.prompts).toHaveLength(2);
    expect(out.stats).toMatchObject({ eligible: 7, checked: 7, raised: 1, discarded: 1, unreviewed: 0, calls: 2 });
    expect(out.raises.get(1)?.[0]).toMatchObject({ mark: 'ask', allergen: 'Egg', reason: 'On-device review (private): "special house sauce" may contain Egg' });
    expect(out.raises.has(5)).toBe(false);
  });
  it('a request that fails or answers with garbage leaves its dishes unreviewed', async () => {
    const items = [0, 1].map((i) => ({ index: i, dish: dish(`Dish ${i}`) }));
    const out = await reviewDishes(fakeModel(() => 'garbage'), items, L('egg'));
    expect(out.stats).toMatchObject({ checked: 0, unreviewed: 2, failedCalls: 1, raised: 0 });
    const out2 = await reviewDishes({ prompt: async () => { throw new Error('boom'); } }, items, L('egg'));
    expect(out2.stats).toMatchObject({ checked: 0, unreviewed: 2, failedCalls: 1 });
  });
  it('a model that never answers: the review ends at the time limit and keeps no raise', async () => {
    const hang: ReviewModel = { prompt: (_t, _s, { signal }) => new Promise((_r, rej) => signal.addEventListener('abort', () => rej(new Error('aborted')))) };
    const t0 = Date.now();
    const out = await reviewDishes(hang, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => ({ index: i, dish: dish(`D${i}`) })), L('egg'), { batch: 2, callMs: 40, totalMs: 100 });
    expect(Date.now() - t0).toBeLessThan(600);
    expect(out.raises.size).toBe(0);
    expect(out.stats.timedOut).toBe(true);
    expect(out.stats.unreviewed).toBe(12);
  });
  it('an empty list reviews nothing', async () => {
    const m = fakeModel(() => results());
    const out = await reviewDishes(m, [{ index: 0, dish: dish('x') }], L());
    expect(m.prompts).toHaveLength(0);
    expect(out.stats.unreviewed).toBe(1);
  });
  it('the prompt carries the list and the dish text, and the schema limits the allergen to the list', async () => {
    const m = fakeModel(() => results());
    await reviewDishes(m, [{ index: 0, dish: dish('Roast Duck', { ingredients: ['duck'] }), recipe: recipe('orange glaze') }], L('egg', 'sesame'));
    expect(m.prompts[0]).toContain('egg (Egg); sesame (Sesame)');
    expect(m.prompts[0]).toContain('"Roast Duck"');
    expect(m.prompts[0]).toContain('"orange glaze"');
  });
});

// ---------- pipeline: never clears, only dishes at "No listed allergen found" are sent ----------
const textDevice = (dishes: MenuDish[]): DeviceEngine => ({ async readMenu() { return JSON.stringify({ language: 'en', dishes: dishes.map((d) => ({ name: d.name, nameEnglish: d.name, ingredients: d.ingredients })) }); } });
const cloudFor = (rec: Record<string, { ingredients: string[]; egg?: string }>) => ({ async recipes(payload: { dishNames: string[] }) {
  return JSON.stringify({ dishes: payload.dishNames.map((n) => ({ name: n, confident: true, ingredients: (rec[n]?.ingredients ?? ['rice']).map((x) => ({ name: x, level: 'common' })), ratings: [{ allergen: 'egg', rating: rec[n]?.egg ?? 'rarely', why: 'x' }] })) });
} });
const menu = [dish('Plain Rice'), dish('Roast Duck'), dish('Egg Noodles', { ingredients: ['egg noodles'] }), dish('Mystery Pot')];
const cloud = cloudFor({ 'Roast Duck': { ingredients: ['duck', 'special house sauce'] }, 'Mystery Pot': { ingredients: ['stew'], egg: 'unknown' } });
const run = (model: ReviewModel | null, extra: object = {}) => runCheck({ imageDataUrl: 'data:image/png;base64,AAAA', list: L('egg'), device: textDevice(menu), cloud: cloud as never, ...extra,
  review: { enabled: true, getModel: async () => ({ model, note: model ? 'available' : 'status: unavailable' }), ...(extra as { review?: object }).review } });

describe('W7 pipeline', () => {
  it('with no review option the marks are the rule marks', async () => {
    const s = await runCheck({ imageDataUrl: 'data:image/png;base64,AAAA', list: L('egg'), device: textDevice(menu), cloud: cloud as never });
    expect(s.dishes.map((d) => d.decision!.mark)).toEqual(['no_listed', 'no_listed', 'avoid', 'ask']);
    expect(s.review).toBeUndefined();
  });
  it('raises a no_listed dish to ask with the quote; sends only no_listed dishes; avoid and ask are untouched', async () => {
    const m = fakeModel(() => results({ dish: 2, raise: true, allergen: 'egg', quote: 'special house sauce', why: 'sauce' }, { dish: 1, raise: true, allergen: 'egg', quote: 'a made up phrase', why: 'no' }));
    const s = await run(m);
    expect(s.dishes.map((d) => d.decision!.mark)).toEqual(['no_listed', 'ask', 'avoid', 'ask']);
    expect(s.dishes[1].decision!.findings.some((f) => f.reason === 'On-device review (private): "special house sauce" may contain Egg')).toBe(true);
    expect(m.prompts).toHaveLength(1);
    expect(m.prompts[0]).toContain('"Plain Rice"'); expect(m.prompts[0]).toContain('"Roast Duck"');
    expect(m.prompts[0]).not.toContain('Egg Noodles'); expect(m.prompts[0]).not.toContain('Mystery Pot');
    expect(s.review).toMatchObject({ eligible: 2, checked: 2, raised: 1 });
  });
  it('a quote that is not on the menu or recipe is discarded and counted', async () => {
    const s = await run(fakeModel(() => results({ dish: 1, raise: true, allergen: 'egg', quote: 'a made up phrase', why: 'x' })));
    expect(s.dishes[0].decision!.mark).toBe('no_listed');
    expect(s.review).toMatchObject({ raised: 0, discarded: 1 });
  });
  it('the review never lowers a mark: every mark after is at least as strict as before, whatever the model says', async () => {
    const rank = { no_listed: 0, ask: 1, avoid: 2 } as const;
    const before = await runCheck({ imageDataUrl: 'data:image/png;base64,AAAA', list: L('egg'), device: textDevice(menu), cloud: cloud as never });
    for (const answer of [results(), results({ dish: 1, raise: false, allergen: 'none', quote: '', why: 'safe' }), 'garbage', results({ dish: 3, raise: false, allergen: 'none', quote: '', why: 'clear it' })]) {
      const after = await run(fakeModel(() => answer));
      after.dishes.forEach((d, i) => expect(rank[d.decision!.mark]).toBeGreaterThanOrEqual(rank[before.dishes[i].decision!.mark]));
    }
    const src = readFileSync('src/privateReview.ts', 'utf8');
    expect(src).not.toMatch(/mark:\s*'no_listed'/);
  });
  it('no model: skipped, marks stand, the receipt says so', async () => {
    const s = await run(null);
    expect(s.review).toMatchObject({ skipped: 'no_model' });
    expect(s.dishes.map((d) => d.decision!.mark)).toEqual(['no_listed', 'no_listed', 'avoid', 'ask']);
    expect(privateReviewLine(s.review!)).toMatch(/^Private review: skipped, no on-device model is ready here \(status: unavailable\)/);
  });
  it('setting off: the model is never asked for', async () => {
    const getModel = vi.fn(async () => ({ model: fakeModel(() => results()), note: '' }));
    const s = await runCheck({ imageDataUrl: 'data:image/png;base64,AAAA', list: L('egg'), device: textDevice(menu), cloud: cloud as never, review: { enabled: false, getModel } });
    expect(getModel).not.toHaveBeenCalled();
    expect(s.review?.skipped).toBe('off');
    expect(privateReviewLine(s.review!)).toContain('off');
  });
  it('timeout: a model that never answers keeps the rule marks and the page waits no longer than the limit', async () => {
    const hang: ReviewModel = { prompt: (_t, _s, { signal }) => new Promise((_r, rej) => signal.addEventListener('abort', () => rej(new Error('aborted')))) };
    const t0 = Date.now();
    const s = await run(hang, { review: { callMs: 50, totalMs: 120 } });
    expect(Date.now() - t0).toBeLessThan(1500);
    expect(s.stage).toBe('done');
    expect(s.dishes.map((d) => d.decision!.mark)).toEqual(['no_listed', 'no_listed', 'avoid', 'ask']);
    expect(s.review).toMatchObject({ timedOut: true, raised: 0, unreviewed: 2 });
    expect(privateReviewLine(s.review!)).toMatch(/2 dishes not reviewed \(time limit 0\.1 s\): the rule marks stand/);
  });
  it('while it runs the reviewed rows show as checking (no mark yet), then the final mark', async () => {
    const seen: string[] = [];
    let release!: () => void; const gate = new Promise<void>((r) => { release = r; });
    const m: ReviewModel = { prompt: async () => { await gate; return results(); } };
    const p = run(m, { onUpdate: (s: CheckState) => seen.push(s.dishes.map((d) => d.decision?.mark ?? 'wait').join(',')) });
    await new Promise((r) => setTimeout(r, 30));
    expect(seen.at(-1)).toBe('wait,wait,avoid,ask');
    release();
    const s = await p;
    expect(s.dishes.map((d) => d.decision!.mark)).toEqual(['no_listed', 'no_listed', 'avoid', 'ask']);
  });
});

describe('W7 receipt line', () => {
  it('uses the stated words', () => {
    const st = { ...emptyStats(), eligible: 12, checked: 10, raised: 2, discarded: 3, unreviewed: 2, timedOut: true, limitSeconds: 45 };
    expect(privateReviewLine(st)).toBe('Private review: 10 dishes checked by the on-device model with your list on this device; 2 raised to Ask the kitchen; 3 suggestions discarded because the quote was not on the menu or recipe or did not fit your list. 2 dishes not reviewed (time limit 45 s): the rule marks stand. Nothing was sent.');
  });
});

// ---------- privacy: the review sends nothing over any network ----------
describe('W7 privacy: zero requests', () => {
  it('the source files have no network code and no cloud SDK', () => {
    for (const f of ['src/privateReview.ts', 'src/privateReviewModel.ts']) {
      const code = readFileSync(f, 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
      expect(code).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|from 'firebase|import\('firebase|getAI|InferenceMode/);
    }
  });
  it('with fetch stubbed, a full review through the real adapter makes zero requests; the list reaches only LanguageModel.prompt', async () => {
    const calls: string[] = [];
    const prompts: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: unknown) => { calls.push(String(u)); return new Response('{}'); }));
    const XHR = vi.fn(); vi.stubGlobal('XMLHttpRequest', XHR);
    const beacon = vi.fn(() => true); vi.stubGlobal('navigator', { ...(globalThis.navigator ?? {}), sendBeacon: beacon });
    (globalThis as any).LanguageModel = {
      availability: async () => 'available',
      create: async () => ({ prompt: async (t: string) => { prompts.push(t); return results({ dish: 1, raise: true, allergen: 'egg', quote: 'special house sauce', why: 'x' }); }, destroy: () => {} }),
    };
    try {
      const { getOnDeviceReviewModel } = await import('../src/privateReviewModel');
      const { model, note } = await getOnDeviceReviewModel();
      expect(note).toBe('available');
      const out = await reviewDishes(model!, [{ index: 0, dish: dish('Roast Duck'), recipe: recipe('special house sauce') }], L('egg'));
      expect(out.stats.raised).toBe(1);
      expect(prompts).toHaveLength(1);
      expect(prompts[0]).toContain('egg (Egg)');
      expect(calls).toEqual([]);
      expect(XHR).not.toHaveBeenCalled();
      expect(beacon).not.toHaveBeenCalled();
    } finally { delete (globalThis as any).LanguageModel; vi.unstubAllGlobals(); }
  });
  it.each(['unavailable', 'downloadable', 'downloading'])('Nano status "%s": no model, no download started, zero requests', async (status) => {
    const calls: string[] = []; const created = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async (u: unknown) => { calls.push(String(u)); return new Response('{}'); }));
    (globalThis as any).LanguageModel = { availability: async () => status, create: created };
    try {
      const { getOnDeviceReviewModel } = await import('../src/privateReviewModel');
      const r = await getOnDeviceReviewModel();
      expect(r.model).toBeNull();
      expect(r.note).toContain(status);
      expect(created).not.toHaveBeenCalled();
      expect(calls).toEqual([]);
    } finally { delete (globalThis as any).LanguageModel; vi.unstubAllGlobals(); }
  });
  it('no LanguageModel at all: no model, zero requests', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: unknown) => { calls.push(String(u)); return new Response('{}'); }));
    delete (globalThis as any).LanguageModel;
    try {
      const { getOnDeviceReviewModel } = await import('../src/privateReviewModel');
      expect((await getOnDeviceReviewModel()).model).toBeNull();
      expect(calls).toEqual([]);
    } finally { vi.unstubAllGlobals(); }
  });
});
