// @vitest-environment happy-dom
// OR7a: the page itself (index.html + src/main.ts) in a simulated browser: the typed menu route end to end, the cache between two
// runs, the per-step modes in "What left this device", and "Erase everything" clearing the cache. Real Firebase AI SDK, fetch stubbed.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));
// Remote Config is covered in tests/or7a-wire.test.ts; here it is a server with nothing set, so the page runs on defaults.
vi.mock('firebase/remote-config', () => ({ isSupported: async () => true, getRemoteConfig: () => ({ settings: {}, defaultConfig: {} }), fetchAndActivate: async () => true, getAll: () => ({}) }));

const html = readFileSync('index.html', 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
const REPLY = (names: string[]) => JSON.stringify({ dishes: names.map((n) => ({ name: n, confident: true,
  ingredients: [{ name: 'coconut milk', level: 'common' }], ratings: [{ allergen: 'peanut', rating: 'often', why: 'garnish' }] })) });
let bodies: string[];
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
async function until(f: () => boolean, ms = 8000) { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timeout waiting for the page'); await tick(10); } }

beforeEach(async () => {
  bodies = [];
  vi.resetModules();
  document.body.innerHTML = body;
  localStorage.clear();
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'fake-key');
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'fake-project');
  vi.stubEnv('VITE_FIREBASE_APP_ID', '1:0:web:fake');
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: { body?: unknown }) => {
    if (String(url).includes('rules/pack-v1.json')) return new Response('', { status: 404 }); // W4: the compiled rule pack is a same-origin static file, not a cloud request
    const b = String(init?.body ?? '');
    bodies.push(b);
    const names = [...b.matchAll(/\\"name\\":\\"([^\\]+)\\"/g)].map((m) => m[1]);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: REPLY(names) }] } }] }), { status: 200 });
  }));
  window.confirm = () => true;
  Object.defineProperty(window, 'scrollTo', { value: () => {}, configurable: true });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function openPage() {
  await import('../src/main');
  await tick();
  // save a list: tick peanut
  const peanut = $('al-peanut') as HTMLInputElement;
  peanut.checked = true;
  peanut.dispatchEvent(new Event('change'));
}
function typeMenu(text: string) {
  const ta = $('menuText') as HTMLTextAreaElement;
  ta.value = text;
  ta.dispatchEvent(new Event('input'));
}

describe('typed menu on the page', () => {
  it('the second way in is on step 2; the run button waits for a list and some text; the hint shows what was found', async () => {
    await openPage();
    expect($('textRoute').textContent).toMatch(/second way in/i);
    expect(($('runText') as HTMLButtonElement).disabled).toBe(true);
    typeMenu('Pad Thai\nGreen Curry - coconut milk\nwww.example.com');
    expect(($('runText') as HTMLButtonElement).disabled).toBe(false);
    expect($('textHint').textContent).toMatch(/2 dishes found on this device: Pad Thai; Green Curry/);
    expect($('textHint').textContent).toMatch(/1 line was skipped/);
    typeMenu('');
    expect(($('runText') as HTMLButtonElement).disabled).toBe(true);
  });

  it('check, then check again with the same dishes: first "looked up now", then "from cache" with no request; modes are shown', async () => {
    await openPage();
    typeMenu('Pad Thai\nGreen Curry');
    ($('runText') as HTMLButtonElement).click();
    await until(() => /Done\./.test($('progressText').textContent ?? ''));
    expect(bodies).toHaveLength(1);
    expect($('dishes').textContent).toMatch(/Recipe: looked up now by the cloud model/);
    expect($('dishes').textContent).not.toMatch(/from cache/);
    expect($('inputNote').textContent).toMatch(/Typed menu: 2 dishes found/);
    expect($('leftPanel').textContent).toMatch(/Menu reading: typed text/);
    expect($('leftPanel').textContent).toMatch(/Recipe lookup: PREFER_IN_CLOUD/);
    expect($('leftPanel').textContent).toMatch(/2 dish names looked up now by the cloud model/);
    expect($('leftPanel').textContent).toMatch(/App settings \(Remote Config\): Remote Config reached .*no value set on the server: built-in defaults in use/);
    // the dish names, not the list, are in the request
    expect(bodies[0]).toContain('Pad Thai');
    expect(bodies[0]).not.toMatch(/peanut allergy|"allergens"/i);

    // second check of the same dishes
    ($('another') as HTMLButtonElement).click();
    typeMenu('green curry\npad thai');
    ($('runText') as HTMLButtonElement).click();
    await until(() => /Done\./.test($('progressText').textContent ?? ''));
    expect(bodies).toHaveLength(1); // no new request
    expect($('dishes').textContent).toMatch(/Recipe: from cache/);
    expect($('dishes').textContent).not.toMatch(/looked up now/);
    expect($('leftPanel').textContent).toMatch(/2 dishes from the cache on this device \(names not sent\)/);
    expect($('leftPanel').textContent).toMatch(/No dish names left this device for the recipe lookup in this run/);
    expect($('leftPanel').textContent).toMatch(/2 dish recipes saved on this device/);
    // the labels come from the parent's own list: peanut "often" -> Ask the kitchen
    expect($('dishes').textContent).toMatch(/Ask the kitchen/);
  });

  it('editing the text after a check clears the results', async () => {
    await openPage();
    typeMenu('Pad Thai');
    ($('runText') as HTMLButtonElement).click();
    await until(() => /Done\./.test($('progressText').textContent ?? ''));
    expect(($('resultsCard') as HTMLElement).hidden).toBe(false);
    typeMenu('Pad Thai\nSatay');
    expect(($('resultsCard') as HTMLElement).hidden).toBe(true);
    expect($('staleNote').textContent).toMatch(/menu text changed/);
  });

  it('"Erase everything" empties the recipe cache and its database', async () => {
    await openPage();
    typeMenu('Pad Thai');
    ($('runText') as HTMLButtonElement).click();
    await until(() => /Done\./.test($('progressText').textContent ?? ''));
    const cache = await import('../src/recipeCache');
    const dbs = async () => (await indexedDB.databases()).map((d) => d.name);
    expect(await dbs()).toContain(cache.CACHE_DB);
    const reload = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...window.location, reload, search: '' }, configurable: true });
    ($('eraseAll') as HTMLButtonElement).click();
    await until(() => reload.mock.calls.length > 0);
    expect(await dbs()).not.toContain(cache.CACHE_DB);
    expect(localStorage.length).toBe(0);
  });

  it('the recorded run still works, labels its recipes as from the recording and sends nothing', async () => {
    await openPage();
    ($('recordedBtn') as HTMLButtonElement).click();
    await until(() => /Done\./.test($('progressText').textContent ?? ''), 8000);
    expect(bodies).toHaveLength(0);
    expect($('dishes').textContent).toMatch(/Recipe: from the recording/);
    expect($('leftPanel').textContent).toMatch(/This is a recording/);
  });

  it('the photo route is still on the page: its Check button waits for a photo and nothing is sent', async () => {
    await openPage();
    const hint = $('runHint');
    expect(($('run') as HTMLButtonElement).disabled).toBe(true);
    expect(hint.textContent).toMatch(/Add a menu photo/);
    expect(bodies).toHaveLength(0);
  });
});
