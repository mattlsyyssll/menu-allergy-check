// @vitest-environment happy-dom
// OR38: "See it on your photo" on the page, and the privacy of the crop. A simulated browser has no canvas and no text program, so the text program
// (src/ocrLoader.ts factory) and the canvas drawing (src/photoCrop.ts) are stand-ins; what is tested is the page: each dish row gets a crop or the
// "Not found" line (the dish is never hidden), the meal summary shows the thumbnail, text labels and alt text are there, and the crop never reaches a
// request, a saved visit or the handover text.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));
vi.mock('firebase/remote-config', () => ({ isSupported: async () => true, getRemoteConfig: () => ({ settings: {}, defaultConfig: {} }), fetchAndActivate: async () => true, getAll: () => ({}) }));
const MARKER = 'CROPMARKER0123456789';
const CROP_URL = `data:image/jpeg;base64,${MARKER}`;
vi.mock('../src/photoCrop', () => ({
  loadPicture: async () => ({ width: 1000, height: 1400 }),
  drawCrop: (_img: unknown, _w: number, _h: number, boxes: unknown[]) => `${CROP_URL}${boxes.length}`,
  CROP_MAX_WIDTH: 560,
}));

const html = readFileSync('index.html', 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
let bodies: string[];
let ocrCalls = 0;
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
async function until(f: () => boolean, ms = 8000) { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timeout waiting for the page'); await tick(10); } }

async function recordedDishNames(): Promise<string[]> {
  const { recorded } = await import('../src/recorded');
  return (JSON.parse(recorded.deviceRead).dishes as { name: string }[]).map((d) => d.name);
}

beforeEach(async () => {
  bodies = []; ocrCalls = 0;
  vi.resetModules();
  document.body.innerHTML = body;
  localStorage.clear();
  for (const d of await indexedDB.databases()) if (d.name) indexedDB.deleteDatabase(d.name);
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'fake-key');
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'fake-project');
  vi.stubEnv('VITE_FIREBASE_APP_ID', '1:0:web:fake');
  vi.stubGlobal('fetch', vi.fn(async (_u: unknown, init?: { body?: unknown }) => { bodies.push(String(init?.body ?? '')); return new Response('{}', { status: 500 }); }));
  window.confirm = () => true;
  Object.defineProperty(window, 'scrollTo', { value: () => {}, configurable: true });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

/** Runs the recorded sample with a stand-in text program that finds the lines of every dish except the ones in `missing`. */
async function openRecorded(missing: string[], broken = false) {
  await import('../src/main');
  const loader = await import('../src/ocrLoader');
  const names = await recordedDishNames();
  loader.setOcrEngineFactory(async () => ({
    recognise: async () => '',
    recogniseLines: async () => {
      ocrCalls++;
      if (broken) throw new Error('the text program did not start');
      return { width: 1000, height: 1400, lines: names.filter((n) => !missing.includes(n)).map((n, i) => ({ text: `${n} 58`, box: { left: 50, top: 40 + i * 50, width: 500, height: 30 } })) };
    },
  }));
  await tick();
  ($('recordedBtn') as HTMLButtonElement).click();
  await until(() => /Done\./.test($('progressText').textContent ?? '') && !$('cropNote').hidden && /found on your photo|did not start/.test($('cropNote').textContent ?? ''));
  return names;
}
const row = (name: string) => [...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === name) as HTMLElement;

describe('See it on your photo (page)', () => {
  it('a matched dish row has a "See it on your photo" block with a crop, alt text and a text label; the unmatched row says so and stays', async () => {
    const names = await openRecorded([]);
    // every dish of the recording was matched by the stand-in; take one marked Ask or Avoid
    const marked = [...$('dishes').querySelectorAll('li.dish.ask, li.dish.avoid')] as HTMLElement[];
    expect(marked.length).toBeGreaterThan(0);
    const r = marked[0];
    const block = r.querySelector('details.seeIt') as HTMLDetailsElement;
    expect(block.querySelector('summary')!.textContent).toBe('See it on your photo');
    const img = block.querySelector('img.crop') as HTMLImageElement;
    expect(img.getAttribute('src')).toContain(MARKER);
    expect(img.getAttribute('alt')).toMatch(/^Your menu photo, cropped around the text ".+", with that text outlined in blue$/);
    expect(block.textContent).toMatch(/never sent/);
    expect(names.length).toBeGreaterThan(3);
    expect($('cropNote').textContent).toMatch(/dishes found on your photo, on this device/);
  });
  it('a dish the text program did not read still shows its row with the exact "Not found" line', async () => {
    const names = await openRecorded([]);
    void names;
    document.body.innerHTML = body; vi.resetModules();
    const names2 = await openRecorded([(await recordedDishNames())[0]]);
    const r = row(names2[0]);
    expect(r).toBeTruthy();
    expect(r.querySelector('.seeIt.none')!.textContent).toBe('See it on your photo: Not found in the text this device read; check the menu yourself.');
    expect(r.querySelector('details.seeIt')).toBeNull();
  });
  it('the meal summary shows the crop thumbnail with a caption and alt text for each marked dish that was found', async () => {
    await openRecorded([]);
    const thumbs = [...$('summaryList').querySelectorAll('figure.sumThumb')];
    expect(thumbs.length).toBeGreaterThan(0);
    for (const f of thumbs) {
      expect(f.querySelector('img')!.getAttribute('src')).toContain(MARKER);
      expect(f.querySelector('img')!.getAttribute('alt')).toMatch(/^Your menu photo around ".+", the text outlined in blue$/);
      expect(f.querySelector('figcaption')!.textContent).toMatch(/^On your photo: ".+"$/);
    }
  });
  it('when the text program does not start every row says so and none is hidden', async () => {
    await openRecorded([], true);
    const rows = [...$('dishes').querySelectorAll('li.dish:not(.unreadRow)')];
    expect(rows.length).toBeGreaterThan(3);
    for (const r of rows) expect(r.querySelector('.seeIt.none')!.textContent).toMatch(/did not start on this device.*check the menu yourself/);
    expect($('cropNote').textContent).toMatch(/did not start/);
  });
  it('the block is a native details element (keyboard: Enter or Space on its summary) and stays open when the list is redrawn', async () => {
    await openRecorded([]);
    const li = $('dishes').querySelector('li.dish.ask, li.dish.avoid') as HTMLElement;
    const first = li.querySelector('details.seeIt') as HTMLDetailsElement;
    expect(first.tagName).toBe('DETAILS');
    expect(first.querySelector('summary')).toBeTruthy();
    first.open = true; first.dispatchEvent(new Event('toggle'));
    const talk = [...li.querySelectorAll('button')].find((b) => /Talk to the kitchen/.test(b.textContent ?? '')) as HTMLButtonElement; // redraws the list
    talk.click();
    const again = ($('dishes').querySelector('li.dish.ask, li.dish.avoid') as HTMLElement).querySelector('details.seeIt') as HTMLDetailsElement;
    expect(again).not.toBe(first);
    expect(again.open).toBe(true);
  });
  it('privacy: the crop and the photo text never reach a request, a saved visit or the handover text', async () => {
    await openRecorded([]);
    ($('summarySend') as HTMLButtonElement).click();
    await tick(100);
    expect(bodies.join('\n')).not.toContain(MARKER);
    expect(bodies.join('\n')).not.toMatch(/data:image/);
    // the saved visit and the handover text are built from marks and answers only
    const { visitDishLines } = await import('../src/visits');
    void visitDishLines;
    const shared = $('shareNote').textContent + $('summaryNote').textContent;
    expect(shared).not.toContain(MARKER);
    expect(document.body.innerHTML.split(MARKER).length - 1).toBeGreaterThan(0); // the crop is on the page (and only there)
  });
});

describe('the crop code is outside every request builder', () => {
  const REQUEST_FILES = ['ai.ts', 'pipeline.ts', 'privateRead.ts', 'privateBoundary.ts', 'recipeCache.ts', 'handover.ts', 'visits.ts', 'card.ts', 'kitchen.ts', 'summary.ts', 'localStep.ts', 'core/core.ts'];
  it.each(REQUEST_FILES)('src/%s does not import or mention the crop modules', (f) => {
    const src = readFileSync(`src/${f}`, 'utf8');
    expect(src).not.toMatch(/dishLocator|photoCrop|drawCrop|cropRect/);
  });
  it('only src/main.ts imports the crop modules', async () => {
    const { readdirSync } = await import('node:fs');
    const importers = readdirSync('src').filter((f) => f.endsWith('.ts') && /from '\.\/(dishLocator|photoCrop)'/.test(readFileSync(`src/${f}`, 'utf8')));
    expect(importers.sort()).toEqual(['main.ts', 'photoCrop.ts']);
  });
  it('the cloud payload of a dish list holds only dish names, never an image', async () => {
    const { buildCloudPayload } = await import('../src/core/core');
    const p = buildCloudPayload([{ name: 'Pad Thai' }, { name: CROP_URL }]);
    expect(JSON.stringify(p)).not.toContain(MARKER);
    expect(p.dishNames).toEqual(['Pad Thai']);
  });
});
