// @vitest-environment happy-dom
// OR13: the page with the flag private_read_mode ocr or ocr_text_cloud. The photo goes only to the text program on this device (a stub here); what the cloud request holds;
// the "What left this device" lines; the fallbacks; flag off = the text program is never loaded.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));
const rc: { values: Record<string, string> } = { values: { private_read_mode: 'ocr_text_cloud' } };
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

let reads: string[]; let lookups: string[]; let textReqs: string[];
let textReply: { status: number; names: string[] };
let ocrCalls: string[]; let ocrFail: boolean;
const OCR_TEXT = 'STARTERS\nSpring Rolls 6.50\nChicken Satay - grilled chicken skewers 9.90\nPad Thai $12.50\nGreen Curry 13.00\nMango Sticky Rice 7.00';
let nano: 'none' | 'available';
beforeEach(async () => {
  reads = []; lookups = []; textReqs = []; ocrCalls = []; ocrFail = false;
  textReply = { status: 200, names: ['Pad Thai', 'Green Curry', 'Satay', 'Spring Rolls', 'Mango Rice'] };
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
    if (b.includes('inlineData')) { reads.push(b); return new Response(JSON.stringify({ error: { message: 'no photo may be sent' } }), { status: 500 }); }
    if (b.includes('OCR TEXT:')) {
      textReqs.push(b);
      if (textReply.status !== 200) return new Response(JSON.stringify({ error: { message: 'busy' } }), { status: textReply.status });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: MENU(textReply.names) }] } }] }), { status: 200 });
    }
    lookups.push(b);
    const names = [...b.matchAll(/\\"name\\":\\"([^\\]+)\\"/g)].map((m) => m[1]);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: RECIPES(names) }] } }] }), { status: 200 });
  }));
  Object.defineProperty(window, 'scrollTo', { value: () => {}, configurable: true });
  window.confirm = () => true;
});
afterEach(() => { delete (globalThis as any).LanguageModel; vi.unstubAllGlobals(); vi.unstubAllEnvs(); rc.values = { private_read_mode: 'ocr_text_cloud' }; });

async function openPage() {
  if (nano === 'available') {
    (globalThis as any).LanguageModel = {
      availability: async () => 'available',
      create: async () => ({ prompt: async () => MENU(['Device Dish One', 'Device Dish Two', 'Device Dish Three']), promptStreaming: () => new ReadableStream({ start(c) { c.enqueue(MENU(['Device Dish One', 'Device Dish Two', 'Device Dish Three'])); c.close(); } }), destroy: () => {} }),
    };
  }
  const loader = await import('../src/ocrLoader');
  loader.setOcrEngineFactory(async () => ({ recognise: async (u: string) => { ocrCalls.push(u); if (ocrFail) throw new Error('model files missing'); return OCR_TEXT; } }));
  await import('../src/main');
  await tick(150);
  const peanut = $('al-peanut') as HTMLInputElement; peanut.checked = true; peanut.dispatchEvent(new Event('change'));
}
const setVal = (id: string, v: string) => { const el = $(id) as HTMLInputElement; el.value = v; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); };


describe('OR13: ocr_text_cloud', () => {
  it('the photo goes to the text program only; the one cloud request holds the recognised text and no photo, list, name, restaurant or staff answer; the panel says exactly what left', async () => {
    await openPage();
    setVal('custom', 'Zorbaxine'); setVal('childName', 'Quillfeather'); setVal('restaurant', 'Zebra Bistro');
    setVal('menuText', 'Pad Thai\nSatay');
    ($('runText') as HTMLButtonElement).click(); await until(done);
    const li = [...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === 'Pad Thai')!;
    buttonByText(li, 'Talk to the kitchen about this dish')!.click();
    buttonByText([...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === 'Pad Thai')!, 'Staff say it is not used')!.click();
    ($('next3') as HTMLButtonElement).click(); ($('visitSaveBtn') as HTMLButtonElement).click(); await tick(80);
    ($('another') as HTMLButtonElement).click();
    expect(ocrCalls).toHaveLength(0); expect(textReqs).toHaveLength(0);
    $('sample').click(); await tick(20);
    expect(($('run') as HTMLButtonElement).disabled).toBe(false); // no on-device model needed
    ($('run') as HTMLButtonElement).click(); await until(done); await tick(50);
    expect(ocrCalls).toHaveLength(1);
    expect(ocrCalls[0]).toMatch(/^data:image\//); // the photo reached the text program on this device
    expect(reads).toHaveLength(0); // no request carried image data
    expect(textReqs).toHaveLength(1);
    const b = textReqs[0];
    expect(b).toContain(OCR_TEXT.split('\n')[1]);
    expect(b).not.toMatch(/inlineData|base64|data:image/);
    for (const w of SECRETS) expect(b).not.toContain(w);
    expect(JSON.parse(b).contents[0].parts).toHaveLength(1);
    for (const l of lookups) for (const w of ['Zorbaxine', 'Quillfeather', 'Zebra Bistro', 'Staff say', 'not_used', 'OCR TEXT', 'Spring Rolls 6.50']) expect(l).not.toContain(w);
    const panel = $('leftPanel').textContent ?? '';
    expect(panel).toContain('Your allergy list: never sent');
    expect(panel).toContain('Your menu photo: never sent');
    expect(panel).toContain('Menu text (recognised on this device');
    expect(panel).toContain('sent to the cloud model (ONLY_IN_CLOUD, gemini-3.5-flash-lite) to find the dish names');
    expect(panel).toContain('The photo, the allergy list, the name and the staff answers: never sent');
    expect(panel).toContain('private read ocr_text_cloud');
    expect($('dishes').querySelectorAll('li.dish').length).toBe(5);
  });
  it('the cloud step fails: the dishes are split out on this device from the same text, the photo is not sent, the panel says so', async () => {
    textReply = { status: 503, names: [] };
    await openPage();
    $('sample').click(); await tick(20);
    ($('run') as HTMLButtonElement).click(); await until(done, 20000); await tick(50);
    expect(reads).toHaveLength(0);
    expect(textReqs.length).toBeGreaterThanOrEqual(1);
    expect([...$('dishes').querySelectorAll('li.dish h3')].map((x) => x.textContent)).toContain('Pad Thai');
    expect($('leftPanel').textContent).toMatch(/cloud step failed, so the dishes were split out on this device/);
  });
});

describe('OR13: ocr (nothing sent for the read)', () => {
  it('no cloud read request at all; the dishes come from the on-device rules; the panel says nothing was sent', async () => {
    rc.values = { private_read_mode: 'ocr' };
    await openPage();
    $('sample').click(); await tick(20);
    ($('run') as HTMLButtonElement).click(); await until(done); await tick(50);
    expect(ocrCalls).toHaveLength(1);
    expect(reads).toHaveLength(0); expect(textReqs).toHaveLength(0);
    expect([...$('dishes').querySelectorAll('li.dish h3')].map((x) => x.textContent)).toEqual(['Spring Rolls', 'Chicken Satay', 'Pad Thai', 'Green Curry', 'Mango Sticky Rice']);
    const panel = $('leftPanel').textContent ?? '';
    expect(panel).toContain('Its text was recognised on this device');
    expect(panel).toContain('split out on this device by plain rules. Nothing was sent.');
    expect(panel).not.toContain('Menu text (recognised on this device');
  });
  it('the text program cannot start and there is no on-device model: a plain message with the typed route, nothing sent', async () => {
    rc.values = { private_read_mode: 'ocr' };
    ocrFail = true;
    await openPage();
    $('sample').click(); await tick(20);
    ($('run') as HTMLButtonElement).click(); await until(done, 20000);
    expect($('progressText').textContent).toMatch(/could not be read on this device/);
    expect($('progressText').textContent).toMatch(/Type or paste the menu in step 2 instead/);
    expect(reads).toHaveLength(0); expect(textReqs).toHaveLength(0);
  });
  it('the text program cannot start and the on-device model is ready: it reads the photo, nothing is sent', async () => {
    rc.values = { private_read_mode: 'ocr' };
    ocrFail = true; nano = 'available';
    await openPage(); await tick(150);
    $('sample').click(); await tick(20);
    ($('run') as HTMLButtonElement).click(); await until(done, 20000); await tick(100);
    expect([...$('dishes').querySelectorAll('li.dish h3')].map((x) => x.textContent)).toContain('Device Dish One');
    expect($('leftPanel').textContent).toMatch(/text program could not start on this device, so the on-device model read the photo\. Nothing was sent/);
    expect(reads).toHaveLength(0); expect(textReqs).toHaveLength(0);
  });
});

describe('OR13: flag off', () => {
  it('flag absent or off: the text program is never loaded, no text request, the panel has no private-read line', async () => {
    for (const v of [{}, { private_read_mode: 'off' }, { private_read_mode: 'banana' }]) {
      rc.values = v as Record<string, string>; nano = 'available';
      vi.resetModules(); document.body.innerHTML = body;
      await openPage(); await tick(150);
      $('sample').click(); await tick(20);
      ($('run') as HTMLButtonElement).click(); await until(done); await tick(50);
      expect(ocrCalls).toHaveLength(0); expect(textReqs).toHaveLength(0);
      expect($('leftPanel').textContent).not.toMatch(/recognised on this device|private read/);
      expect($('leftPanel').textContent).toContain('Menu photo read: ONLY_ON_DEVICE');
      expect([...$('dishes').querySelectorAll('li.dish h3')].map((x) => x.textContent)).toContain('Device Dish One');
    }
  });
  it('a recorded run and a typed run are not touched by the flag', async () => {
    await openPage();
    setVal('menuText', 'Pad Thai\nSatay'); ($('runText') as HTMLButtonElement).click(); await until(done);
    expect(ocrCalls).toHaveLength(0); expect(textReqs).toHaveLength(0);
    expect($('leftPanel').textContent).not.toMatch(/recognised on this device/);
  });
});
