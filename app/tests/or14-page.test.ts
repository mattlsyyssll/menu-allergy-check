// @vitest-environment happy-dom
// OR14: the page with the flag private_read_mode blur_image_text_cloud (copy of the or13-page rig). The photo goes only to the text program on this device (a stub here); what the cloud request holds;
// the "What left this device" lines; the fallbacks; flag off = the text program is never loaded.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blurOk, withLines } from './or23-lib';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));
const rc: { values: Record<string, string> } = { values: { private_read_mode: 'blur_image_text_cloud' } };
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

let reads: string[]; let lookups: string[]; let textReqs: string[]; let urls: string[]; let textOnly: string[]; let blurCalls: string[]; let blurFail: boolean; const BLURRED = 'data:image/jpeg;base64,QkxVUlJFRA==';
let textReply: { status: number; names: string[] };
let ocrCalls: string[]; let ocrFail: boolean;
const OCR_TEXT = 'STARTERS\nSpring Rolls 6.50\nChicken Satay - grilled chicken skewers 9.90\nPad Thai $12.50\nGreen Curry 13.00\nMango Sticky Rice 7.00';
let nano: 'none' | 'available';
beforeEach(async () => {
  reads = []; lookups = []; textReqs = []; ocrCalls = []; ocrFail = false; blurCalls = []; textOnly = []; urls = []; blurFail = false;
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
    const b = String(init?.body ?? ''); urls.push(String(url));
    if (b.includes('OCR TEXT LINES:')) {
      textReqs.push(b);
      if (textReply.status !== 200) return new Response(JSON.stringify({ error: { message: 'busy' } }), { status: textReply.status });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: MENU(textReply.names) }] } }] }), { status: 200 });
    }
    if (b.includes('inlineData')) { reads.push(b); return new Response(JSON.stringify({ error: { message: 'no other photo request may be made' } }), { status: 500 }); }
    if (b.includes('OCR TEXT:')) { textOnly.push(b); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: MENU(textReply.names) }] } }] }), { status: 200 }); }
    lookups.push(b);
    const names = [...b.matchAll(/\\"name\\":\\"([^\\]+)\\"/g)].map((m) => m[1]);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: RECIPES(names) }] } }] }), { status: 200 });
  }));
  Object.defineProperty(window, 'scrollTo', { value: () => {}, configurable: true });
  window.confirm = () => true;
});
afterEach(() => { delete (globalThis as any).LanguageModel; vi.unstubAllGlobals(); vi.unstubAllEnvs(); rc.values = { private_read_mode: 'blur_image_text_cloud' }; });

async function openPage() {
  if (nano === 'available') {
    (globalThis as any).LanguageModel = {
      availability: async () => 'available',
      create: async () => ({ prompt: async () => MENU(['Device Dish One', 'Device Dish Two', 'Device Dish Three']), promptStreaming: () => new ReadableStream({ start(c) { c.enqueue(MENU(['Device Dish One', 'Device Dish Two', 'Device Dish Three'])); c.close(); } }), destroy: () => {} }),
    };
  }
  const loader = await import('../src/ocrLoader');
  loader.setOcrEngineFactory(async () => withLines(async (u: string) => { ocrCalls.push(u); if (ocrFail) throw new Error('model files missing'); return OCR_TEXT; }));
  loader.setRedactorFactory(async () => ({ redact: async (u: string) => { blurCalls.push(u); if (blurFail) throw new Error('blur model missing'); return blurOk(BLURRED, 2); } }));
  await import('../src/main');
  await tick(150);
  const peanut = $('al-peanut') as HTMLInputElement; peanut.checked = true; peanut.dispatchEvent(new Event('change'));
}
const setVal = (id: string, v: string) => { const el = $(id) as HTMLInputElement; el.value = v; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); };


describe('OR14: blur_image_text_cloud', () => {
  it('the people are blurred on this device first; the ONE cloud request holds the blurred photo and the text and no list, name, restaurant or staff answer; the panel says exactly what left', async () => {
    await openPage();
    setVal('custom', 'Zorbaxine'); setVal('childName', 'Quillfeather'); setVal('restaurant', 'Zebra Bistro');
    setVal('menuText', 'Pad Thai\nSatay');
    ($('runText') as HTMLButtonElement).click(); await until(done);
    buttonByText([...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === 'Pad Thai')!, 'Talk to the kitchen about this dish')!.click();
    buttonByText([...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === 'Pad Thai')!, 'Staff say it is not used')!.click();
    ($('next3') as HTMLButtonElement).click(); ($('visitSaveBtn') as HTMLButtonElement).click(); await tick(80);
    ($('another') as HTMLButtonElement).click();
    expect(ocrCalls).toHaveLength(0); expect(blurCalls).toHaveLength(0); expect(textReqs).toHaveLength(0); // typed route: nothing runs
    $('sample').click(); await tick(20);
    ($('run') as HTMLButtonElement).click(); await until(done); await tick(50);
    expect(ocrCalls).toHaveLength(1);
    expect(blurCalls).toHaveLength(1);
    expect(blurCalls[0]).toMatch(/^data:image\//); // the original photo reached the blur on this device
    expect(reads).toHaveLength(0); // no other request carried image data
    expect(textReqs).toHaveLength(1);
    const b = textReqs[0];
    expect(b).toContain(OCR_TEXT.split('\n')[1]);
    expect(b).toContain('QkxVUlJFRA=='); // the image in the request is the blurred picture
    expect(b).not.toContain(PHOTO.split(',')[1]); // not the original
    for (const w of SECRETS) expect(b).not.toContain(w);
    const parts = JSON.parse(b).contents[0].parts;
    expect(parts).toHaveLength(2);
    expect(Object.keys(parts[1])).toEqual(['inlineData']);
    for (const l of lookups) for (const w of ['Zorbaxine', 'Quillfeather', 'Zebra Bistro', 'Staff say', 'not_used', 'OCR TEXT', 'Spring Rolls 6.50', 'QkxVUlJFRA']) expect(l).not.toContain(w);
    const panel = $('leftPanel').textContent ?? '';
    expect(panel).toContain('Your allergy list: never sent');
    expect(panel).toContain('The menu photo with people blurred on this device, and the menu text recognised on this device: sent once to the cloud model to read the dish names. Your allergy list: never sent.');
    expect(panel).toContain('2 person boxes blurred');
    expect(panel).toContain('Your menu photo: sent once to the cloud model, only after the people in it were blurred on this device');
    expect(panel).toContain('private read blur_image_text_cloud');
    expect($('dishes').querySelectorAll('li.dish').length).toBe(5);
  });
  it('the blur cannot run: nothing is sent, not the photo and not the text', async () => {
    blurFail = true;
    await openPage();
    $('sample').click(); await tick(20);
    ($('run') as HTMLButtonElement).click(); await until(done, 20000); await tick(50);
    expect(blurCalls).toHaveLength(1);
    expect(reads).toHaveLength(0);
    expect(textReqs).toHaveLength(0); // the image step was not made
    expect(textOnly).toHaveLength(0); // OR23: the text-only step was not made either
    expect($('leftPanel').textContent).toContain('so nothing was sent: no photo and no text');
    expect($('leftPanel').textContent).not.toContain('Your menu photo: sent once');
  });
  it('the cloud step fails: the photo was sent once, not again; the dishes are split out on this device', async () => {
    textReply = { status: 503, names: [] };
    await openPage();
    $('sample').click(); await tick(20);
    ($('run') as HTMLButtonElement).click(); await until(done, 20000); await tick(50);
    expect(textReqs).toHaveLength(1); // no retry: a retry would send the photo again
    expect([...$('dishes').querySelectorAll('li.dish h3')].map((x) => x.textContent)).toContain('Pad Thai');
    expect($('leftPanel').textContent).toMatch(/cloud step failed, so the dishes were split out on this device/);
  });
});

describe('OR14: model of the blurred read', () => {
  it('private_read_model flash: the one request goes to that model and the panel names it; empty: the recipe model', async () => {
    rc.values = { private_read_mode: 'blur_image_text_cloud', private_read_model: 'gemini-3.5-flash' };
    await openPage();
    $('sample').click(); await tick(20);
    ($('run') as HTMLButtonElement).click(); await until(done); await tick(50);
    expect(urls.filter((u) => u.includes('models/gemini-3.5-flash:'))).toHaveLength(1);
    expect($('leftPanel').textContent).toContain('ONLY_IN_CLOUD, gemini-3.5-flash.)');
  });
});

describe('OR14: flag off and other modes', () => {
  it('flag off: neither the text program nor the blur is loaded, no request holds a photo, the page equals the earlier build', async () => {
    for (const v of [{}, { private_read_mode: 'off' }, { private_read_mode: 'banana' }]) {
      rc.values = v as Record<string, string>; nano = 'available';
      vi.resetModules(); document.body.innerHTML = body;
      await openPage(); await tick(150);
      $('sample').click(); await tick(20);
      ($('run') as HTMLButtonElement).click(); await until(done); await tick(50);
      expect(ocrCalls).toHaveLength(0); expect(blurCalls).toHaveLength(0); expect(textReqs).toHaveLength(0); expect(reads).toHaveLength(0);
      expect($('leftPanel').textContent).not.toMatch(/recognised on this device|private read|blurred/);
      expect($('leftPanel').textContent).toContain('Menu photo read: ONLY_ON_DEVICE');
    }
  });
  it('mode ocr_text_cloud still sends no photo and never loads the blur', async () => {
    rc.values = { private_read_mode: 'ocr_text_cloud' };
    await openPage();
    $('sample').click(); await tick(20);
    ($('run') as HTMLButtonElement).click(); await until(done); await tick(50);
    expect(ocrCalls).toHaveLength(1); expect(blurCalls).toHaveLength(0); expect(reads).toHaveLength(0); expect(textReqs).toHaveLength(0); expect(textOnly).toHaveLength(1);
  });
});
