// @vitest-environment happy-dom
// W7: the page with the private review. A typed menu, a stubbed built-in model (LanguageModel), a stubbed network.
// The review raises one dish with a quote that is on the recipe, discards one invented quote; the allergy list reaches only the model.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));
const rc: { values: Record<string, string> } = { values: {} };
vi.mock('firebase/remote-config', () => ({
  isSupported: async () => true, getRemoteConfig: () => ({ settings: {}, defaultConfig: {} }), fetchAndActivate: async () => true,
  getAll: () => Object.fromEntries(Object.entries(rc.values).map(([k, v]) => [k, { asString: () => v, getSource: () => 'remote' }])),
}));
const html = readFileSync('index.html', 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
const RECIPES = (names: string[]) => JSON.stringify({ dishes: names.map((n) => ({ name: n, confident: true,
  ingredients: [{ name: n === 'Roast Duck' ? 'special house sauce' : 'rice', level: 'common' }], ratings: [{ allergen: 'egg', rating: 'rarely', why: 'x' }] })) });
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
async function until(f: () => boolean, ms = 8000) { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timeout waiting for the page'); await tick(10); } }
const done = () => /Done\.|Could not read/.test($('progressText').textContent ?? '');
const setVal = (id: string, v: string) => { const el = $(id) as HTMLInputElement; el.value = v; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); };

let netBodies: string[]; let modelPrompts: string[]; let nano: 'available' | 'none';
beforeEach(async () => {
  netBodies = []; modelPrompts = []; nano = 'available'; rc.values = {};
  vi.resetModules();
  document.body.innerHTML = body;
  localStorage.clear();
  for (const d of await indexedDB.databases()) if (d.name) indexedDB.deleteDatabase(d.name);
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'fake-key'); vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'fake-project'); vi.stubEnv('VITE_FIREBASE_APP_ID', '1:0:web:fake');
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: { body?: unknown }) => {
    if (String(url).startsWith('data:')) return new Response('x');
    const b = String(init?.body ?? ''); netBodies.push(b);
    const names = [...b.matchAll(/\\"name\\":\\"([^\\]+)\\"/g)].map((m) => m[1]);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: RECIPES(names) }] } }] }), { status: 200 });
  }));
  Object.defineProperty(window, 'scrollTo', { value: () => {}, configurable: true });
  window.confirm = () => true;
});
afterEach(() => { delete (globalThis as any).LanguageModel; vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function open() {
  if (nano === 'available') {
    (globalThis as any).LanguageModel = {
      availability: async () => 'available',
      create: async () => ({
        prompt: async (t: string) => { modelPrompts.push(t); return JSON.stringify({ results: [
          { dish: 2, raise: true, allergen: 'egg', quote: 'special house sauce', why: 'sauce may hold egg' },
          { dish: 1, raise: true, allergen: 'egg', quote: 'a quote that is not there', why: 'guess' }] }); },
        destroy: () => {},
      }),
    };
  }
  await import('../src/main');
  await tick(150);
  const egg = $('al-egg') as HTMLInputElement; egg.checked = true; egg.dispatchEvent(new Event('change'));
  setVal('custom', 'Zorbaxine'); setVal('childName', 'Quillfeather');
  setVal('menuText', 'Plain Rice\nRoast Duck');
  ($('runText') as HTMLButtonElement).click();
  await until(done, 15000); await tick(60);
}
const card = (name: string) => [...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === name)!;

describe('W7: the page', () => {
  it('raises Roast Duck with the quote, keeps Plain Rice, and the receipt says what the review did; nothing of the list leaves', async () => {
    rc.values = { private_review: 'true' }; // off by default since the 2026-11-29 measurement; switched on here
    await open();
    expect(card('Roast Duck').querySelector('.badge')?.textContent).toBe('Ask the kitchen');
    expect(card('Roast Duck').textContent).toContain('On-device review (private): "special house sauce" may contain Egg');
    expect(card('Plain Rice').querySelector('.badge')?.textContent).toBe('No listed allergen found');
    expect(modelPrompts).toHaveLength(1);
    expect(modelPrompts[0]).toContain('egg (Egg)');
    const line = $('leftPanel').querySelector('li.privateReview')?.textContent ?? '';
    expect(line).toBe('Private review: 2 dishes checked by the on-device model with your list on this device; 1 raised to Ask the kitchen; 1 suggestion discarded because the quote was not on the menu or recipe or did not fit your list. Nothing was sent.');
    expect(netBodies.length).toBeGreaterThan(0); // the recipe lookup (dish names only)
    for (const b of netBodies) for (const w of ['Zorbaxine', 'Quillfeather', 'special house sauce', 'Printed on the menu', 'a quote that is not there', "child's allergy list"]) expect(b).not.toContain(w);
  });
  it('no on-device model: no review, marks as the rules set them, the receipt says so', async () => {
    nano = 'none';
    rc.values = { private_review: 'true' };
    await open();
    expect(card('Roast Duck').querySelector('.badge')?.textContent).toBe('No listed allergen found');
    expect($('leftPanel').querySelector('li.privateReview')?.textContent).toMatch(/^Private review: skipped, no on-device model is ready here \(this browser has no built-in model API\)\. The rule marks stand\. Nothing was sent\.$/);
  });
  it('Remote Config private_review=false: the model is never asked and the receipt says off', async () => {
    rc.values = { private_review: 'false' };
    await open();
    expect(modelPrompts).toHaveLength(0);
    expect(card('Roast Duck').querySelector('.badge')?.textContent).toBe('No listed allergen found');
    expect($('leftPanel').querySelector('li.privateReview')?.textContent).toContain('Private review: off');
  });
});
