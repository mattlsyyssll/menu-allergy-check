// @vitest-environment happy-dom
// OR11: the page with the flag cloud_read_enabled true. The button, the one photo request, what that request holds, the "What left this device" line,
// the fallbacks (on-device read, or the typed route with a plain message) and the photo never sent twice.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));
const rc: { values: Record<string, string> } = { values: { cloud_read_enabled: 'true' } };
vi.mock('firebase/remote-config', () => ({
  isSupported: async () => true, getRemoteConfig: () => ({ settings: {}, defaultConfig: {} }), fetchAndActivate: async () => true,
  getAll: () => Object.fromEntries(Object.entries(rc.values).map(([k, v]) => [k, { asString: () => v, getSource: () => 'remote' }])),
}));
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
vi.mock('../src/image', async (orig) => {
  const real = await orig<typeof import('../src/image')>();
  return { ...real, fileToReadParts: async () => ({ whole: PHOTO, parts: [] }), textLinesOfDataUrl: async () => 3, sampleMenuDataUrl: () => PHOTO };
});

const html = readFileSync('index.html', 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
const MENU = (names: string[]) => JSON.stringify({ language: 'en', dishes: names.map((n) => ({ name: n, nameEnglish: n, ingredients: [] })) });
const RECIPES = (names: string[]) => JSON.stringify({ dishes: names.map((n) => ({ name: n, confident: true, ingredients: [{ name: 'coconut milk', level: 'common' }], ratings: [{ allergen: 'peanut', rating: 'often', why: 'garnish' }] })) });
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
async function until(f: () => boolean, ms = 8000) { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timeout waiting for the page'); await tick(10); } }
const done = () => /Done\.|Could not read/.test($('progressText').textContent ?? '');
const buttonByText = (root: ParentNode, t: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement | undefined;
const SECRETS = ['Zorbaxine', 'Quillfeather', 'Zebra Bistro', 'Staff say', 'not_used', 'peanut'];

let reads: string[]; let lookups: string[];
let readReply: { status: number; names: string[] };
let nano: 'none' | 'available';
beforeEach(async () => {
  reads = []; lookups = [];
  readReply = { status: 200, names: ['Pad Thai', 'Green Curry', 'Satay', 'Spring Rolls', 'Mango Rice'] };
  nano = 'none';
  vi.resetModules();
  document.body.innerHTML = body;
  localStorage.clear();
  for (const d of await indexedDB.databases()) if (d.name) indexedDB.deleteDatabase(d.name);
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'fake-key');
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'fake-project');
  vi.stubEnv('VITE_FIREBASE_APP_ID', '1:0:web:fake');
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: { body?: unknown }) => {
    if (String(url).startsWith('data:')) return new Response('x');
    const b = String(init?.body ?? '');
    if (b.includes('inlineData')) {
      reads.push(b);
      if (readReply.status !== 200) return new Response(JSON.stringify({ error: { message: 'busy' } }), { status: readReply.status });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: MENU(readReply.names) }] } }] }), { status: 200 });
    }
    lookups.push(b);
    const names = [...b.matchAll(/\\"name\\":\\"([^\\]+)\\"/g)].map((m) => m[1]);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: RECIPES(names) }] } }] }), { status: 200 });
  }));
  Object.defineProperty(window, 'scrollTo', { value: () => {}, configurable: true });
  window.confirm = () => true;
});
afterEach(() => { delete (globalThis as any).LanguageModel; vi.unstubAllGlobals(); vi.unstubAllEnvs(); rc.values = { cloud_read_enabled: 'true' }; });

async function openPage() {
  if (nano === 'available') {
    (globalThis as any).LanguageModel = {
      availability: async () => 'available',
      create: async () => ({ prompt: async () => MENU(['Device Dish One', 'Device Dish Two', 'Device Dish Three']), promptStreaming: () => new ReadableStream({ start(c) { c.enqueue(MENU(['Device Dish One', 'Device Dish Two', 'Device Dish Three'])); c.close(); } }), destroy: () => {} }),
    };
  }
  await import('../src/main');
  await tick(150);
  const peanut = $('al-peanut') as HTMLInputElement; peanut.checked = true; peanut.dispatchEvent(new Event('change'));
}
const setVal = (id: string, v: string) => { const el = $(id) as HTMLInputElement; el.value = v; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); };

describe('OR11: the button', () => {
  it('flag true: a second button sits under "Check this menu", with the exact label and the plain hint', async () => {
    await openPage();
    const btn = $('runCloud') as HTMLButtonElement;
    expect(btn).toBeTruthy();
    expect(btn.textContent).toBe('Read with the cloud (more dishes; the photo is sent)');
    expect($('run').nextElementSibling).toBe(btn);
    expect($('runCloudHint').textContent).toMatch(/sends the menu photo, and only the photo, once/);
    expect(btn.disabled).toBe(true); // no photo yet
    $('sample').click(); await tick(20);
    expect(btn.disabled).toBe(false);
  });
  it('flag absent or false: no button', async () => {
    rc.values = {};
    await openPage();
    expect(document.getElementById('runCloud')).toBeNull();
    expect(document.getElementById('runCloudHint')).toBeNull();
  });
  it('phone without the on-device model: "Check this menu" is off and the cloud button is the live photo button', async () => {
    await openPage();
    $('sample').click(); await tick(20);
    expect(($('run') as HTMLButtonElement).disabled).toBe(true);
    expect(($('runCloud') as HTMLButtonElement).disabled).toBe(false);
  });
  it('with the on-device model ready both buttons are live', async () => {
    nano = 'available';
    await openPage(); await tick(100);
    $('sample').click(); await tick(20);
    expect(($('run') as HTMLButtonElement).disabled).toBe(false);
    expect(($('runCloud') as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('OR11: a tap sends the photo once and nothing of the parent', () => {
  it('one read request with the photo; it holds no list item, no name, no restaurant, no staff answer; the panel says exactly what left', async () => {
    await openPage();
    setVal('custom', 'Zorbaxine'); setVal('childName', 'Quillfeather'); setVal('restaurant', 'Zebra Bistro');
    // a typed check first, a staff answer recorded and a visit saved: this is the private data that must stay out of the read request
    setVal('menuText', 'Pad Thai\nSatay');
    ($('runText') as HTMLButtonElement).click();
    await until(done);
    expect(reads).toHaveLength(0);
    const li = [...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === 'Pad Thai')!;
    buttonByText(li, 'Talk to the kitchen about this dish')!.click();
    buttonByText([...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === 'Pad Thai')!, 'Staff say it is not used')!.click();
    ($('next3') as HTMLButtonElement).click();
    ($('visitSaveBtn') as HTMLButtonElement).click();
    await tick(80);
    ($('another') as HTMLButtonElement).click();
    $('sample').click(); await tick(20);
    ($('runCloud') as HTMLButtonElement).click();
    await until(done);
    await tick(50);
    expect(reads).toHaveLength(1);
    const b = reads[0];
    expect(b).toContain('"inlineData"');
    for (const w of SECRETS) expect(b).not.toContain(w);
    expect(JSON.parse(b).contents[0].parts).toHaveLength(2);
    // the recipe lookup after it is the same dish-names-only request as before
    for (const l of lookups) for (const w of ['Zorbaxine', 'Quillfeather', 'Zebra Bistro', 'Staff say', 'not_used']) expect(l).not.toContain(w);
    const panel = $('leftPanel').textContent ?? '';
    expect(panel).toContain('Your menu photo: sent once to the cloud model to read the dish names (you pressed Read with the cloud)');
    expect(panel).not.toContain('Your menu photo: never sent');
    expect(panel).toContain('ONLY_IN_CLOUD');
    expect(panel).toContain('Your allergy list: never sent');
    expect($('dishes').querySelectorAll('li.dish').length).toBe(5);
  });

  it('after "Another menu" and a typed check, the panel says the photo was never sent again', async () => {
    await openPage();
    $('sample').click(); await tick(20);
    ($('runCloud') as HTMLButtonElement).click(); await until(done);
    ($('another') as HTMLButtonElement).click();
    setVal('menuText', 'Pad Thai\nSatay'); ($('runText') as HTMLButtonElement).click(); await until(done);
    expect($('leftPanel').textContent).toContain('Your menu photo: never sent');
    expect(reads).toHaveLength(1);
  });

  it('a short read (one dish) never sends the photo a second time', async () => {
    readReply = { status: 200, names: ['Pad Thai'] };
    await openPage();
    $('sample').click(); await tick(20);
    ($('runCloud') as HTMLButtonElement).click(); await until(done); await tick(100);
    expect(reads).toHaveLength(1);
    expect($('progressText').textContent).toMatch(/Done\./);
  });

  it('"Check this menu" with the on-device model sends no photo and leaves the line "never sent"', async () => {
    nano = 'available';
    await openPage(); await tick(150);
    $('sample').click(); await tick(20);
    ($('run') as HTMLButtonElement).click(); await until(done);
    expect(reads).toHaveLength(0);
    expect($('leftPanel').textContent).toContain('Your menu photo: never sent');
    expect($('leftPanel').textContent).not.toContain('sent once to the cloud model');
  });
});

describe('OR11: a failed cloud read', () => {
  it('no on-device model: a plain message that points to the typed route; one request only', async () => {
    readReply = { status: 503, names: [] };
    await openPage();
    $('sample').click(); await tick(20);
    ($('runCloud') as HTMLButtonElement).click(); await until(done);
    expect($('progressText').textContent).toMatch(/Could not read the menu photo with the cloud/);
    expect($('progressText').textContent).toMatch(/Type or paste the menu in step 2 instead/);
    expect(reads).toHaveLength(1);
    expect($('leftPanel').textContent).toContain('sent once to the cloud model');
  });
  it('on-device model ready: it reads the photo instead and the page says so', async () => {
    nano = 'available';
    readReply = { status: 503, names: [] };
    await openPage(); await tick(150);
    $('sample').click(); await tick(20);
    ($('runCloud') as HTMLButtonElement).click(); await until(done); await tick(100);
    expect(reads).toHaveLength(1);
    expect($('inputNote').hidden).toBe(false);
    expect($('inputNote').textContent).toMatch(/cloud read did not work, so the on-device model read the photo/);
    expect([...$('dishes').querySelectorAll('li.dish h3')].map((x) => x.textContent)).toContain('Device Dish One');
    expect($('leftPanel').textContent).toMatch(/sent once to the cloud model/);
    expect($('leftPanel').textContent).toMatch(/failed, so the on-device model read the photo instead/);
  });
});
