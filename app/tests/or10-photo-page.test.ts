// @vitest-environment happy-dom
// OR10: guided capture on the page. The photo check and the photo decoder are stand-ins (a simulated browser has no camera or canvas):
// what is tested is the page flow. A warned photo is not set as the menu photo until "Use it anyway"; "Retake" opens the picker again.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));
vi.mock('firebase/remote-config', () => ({ isSupported: async () => true, getRemoteConfig: () => ({ settings: {}, defaultConfig: {} }), fetchAndActivate: async () => true, getAll: () => ({}) }));
const verdict: { warning: { problem: string; line: string } | null | 'none' } = { warning: null };
vi.mock('../src/photoCheck', async (orig) => {
  const real = await orig<typeof import('../src/photoCheck')>();
  return { ...real, checkPhotoFile: async () => (verdict.warning === 'none' ? null : { metrics: { longSide: 1, shortSide: 1, bright99: 1, sharp: 1 }, warning: verdict.warning }) };
});
vi.mock('../src/image', async (orig) => {
  const real = await orig<typeof import('../src/image')>();
  return { ...real, fileToReadParts: async () => ({ whole: 'data:image/jpeg;base64,AAAA', parts: [] }), textLinesOfDataUrl: async () => 10, sampleMenuDataUrl: () => 'data:image/png;base64,BBBB' };
});

const html = readFileSync('index.html', 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
async function until(f: () => boolean, ms = 4000) { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timeout waiting for the page'); await tick(10); } }

beforeEach(async () => {
  vi.resetModules();
  document.body.innerHTML = body;
  localStorage.clear();
  vi.stubEnv('VITE_FIREBASE_API_KEY', '');
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('no network in this test'); }));
  Object.defineProperty(window, 'scrollTo', { value: () => {}, configurable: true });
  await import('../src/main');
  await tick();
  const peanut = $('al-peanut') as HTMLInputElement;
  peanut.checked = true;
  peanut.dispatchEvent(new Event('change'));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

function choose() {
  const input = $('photo') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [new File(['x'], 'menu.jpg', { type: 'image/jpeg' })], configurable: true });
  input.dispatchEvent(new Event('change'));
}

describe('guided capture on the page', () => {
  it('a photo with no problem goes straight to the preview', async () => {
    verdict.warning = null;
    choose();
    await until(() => !($('preview') as HTMLImageElement).hidden);
    expect($('photoWarn').hidden).toBe(true);
    expect(($('run') as HTMLButtonElement).disabled).toBe(false);
  });

  it('a warned photo shows one line with "Use it anyway" and "Retake", and is not the menu photo yet', async () => {
    verdict.warning = { problem: 'dark', line: 'The photo looks dark: retake near a light, menu filling the frame.' };
    choose();
    await until(() => !$('photoWarn').hidden);
    expect($('photoWarnLine').textContent).toBe('The photo looks dark: retake near a light, menu filling the frame.');
    expect(($('preview') as HTMLImageElement).hidden).toBe(true);
    expect(($('run') as HTMLButtonElement).disabled).toBe(true);
    expect($('photoWarn').textContent).toMatch(/No model read the photo and nothing was sent/);

    $('photoUse').click();
    expect($('photoWarn').hidden).toBe(true);
    expect(($('preview') as HTMLImageElement).hidden).toBe(false);
    expect(($('run') as HTMLButtonElement).disabled).toBe(false);
  });

  it('"Retake" hides the line and opens the picker again; the photo is not set', async () => {
    verdict.warning = { problem: 'blurry', line: 'The photo looks blurry: hold the phone still, tap the menu to focus, menu filling the frame.' };
    choose();
    await until(() => !$('photoWarn').hidden);
    const opened = vi.fn();
    ($('photo') as HTMLInputElement).click = opened;
    $('photoRetake').click();
    expect(opened).toHaveBeenCalledTimes(1);
    expect($('photoWarn').hidden).toBe(true);
    expect(($('preview') as HTMLImageElement).hidden).toBe(true);
    expect(($('run') as HTMLButtonElement).disabled).toBe(true);
  });

  it('a photo the check cannot measure is never blocked', async () => {
    verdict.warning = 'none';
    choose();
    await until(() => !($('preview') as HTMLImageElement).hidden);
    expect($('photoWarn').hidden).toBe(true);
  });

  it('the sample menu button is not checked: no warning appears', async () => {
    verdict.warning = { problem: 'dark', line: 'x' };
    $('sample').click();
    expect($('photoWarn').hidden).toBe(true);
  });
});
