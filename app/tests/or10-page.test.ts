// @vitest-environment happy-dom
// OR10: the page in a simulated browser: save a visit, open it, see "Last time" on a later check (mark unchanged), nothing from a visit
// in any cloud request, erase everything, and the handover button (share sheet, or copy when there is none).
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));
vi.mock('firebase/remote-config', () => ({ isSupported: async () => true, getRemoteConfig: () => ({ settings: {}, defaultConfig: {} }), fetchAndActivate: async () => true, getAll: () => ({}) }));

const html = readFileSync('index.html', 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
const REPLY = (names: string[]) => JSON.stringify({ dishes: names.map((n) => ({ name: n, confident: true,
  ingredients: [{ name: 'coconut milk', level: 'common' }], ratings: [{ allergen: 'peanut', rating: 'often', why: 'garnish' }] })) });
let bodies: string[];
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
async function until(f: () => boolean, ms = 8000) { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timeout waiting for the page'); await tick(10); } }
const done = () => /Done\./.test($('progressText').textContent ?? '');
const buttonByText = (root: ParentNode, t: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement | undefined;

beforeEach(async () => {
  bodies = [];
  vi.resetModules();
  document.body.innerHTML = body;
  localStorage.clear();
  for (const d of await indexedDB.databases()) if (d.name) indexedDB.deleteDatabase(d.name);
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'fake-key');
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'fake-project');
  vi.stubEnv('VITE_FIREBASE_APP_ID', '1:0:web:fake');
  vi.stubGlobal('fetch', vi.fn(async (_url: unknown, init?: { body?: unknown }) => {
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
  const peanut = $('al-peanut') as HTMLInputElement;
  peanut.checked = true;
  peanut.dispatchEvent(new Event('change'));
}
function type(id: string, v: string) { const el = $(id) as HTMLInputElement | HTMLTextAreaElement; el.value = v; el.dispatchEvent(new Event('input')); }
async function check(menu: string) {
  type('menuText', menu);
  ($('runText') as HTMLButtonElement).click();
  await until(done);
}
/** Open the kitchen conversation of a dish and record "Staff say it is not used". */
function answerKitchen(dishName: string, label = 'Staff say it is not used') {
  const li = [...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === dishName)!;
  buttonByText(li, 'Talk to the kitchen about this dish')!.click();
  const li2 = [...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === dishName)!;
  buttonByText(li2, label)!.click();
}
const badgeOf = (dishName: string) => [...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === dishName)!.querySelector('.badge')!.textContent;

describe('saved visits on the page', () => {
  it('save after a check, open it from step 1 read-only, then "Last time" shows next to the mark on a new check; the mark is unchanged', async () => {
    await openPage();
    expect($('visitSave').hidden).toBe(true);
    type('restaurant', 'Lotus Kitchen');
    await check('Pad Thai\nGreen Curry');
    const markBefore = badgeOf('Pad Thai');
    expect(markBefore).toBe('Ask the kitchen');
    expect($('dishes').querySelector('.lastTime')).toBeNull();
    answerKitchen('Pad Thai');
    ($('next3') as HTMLButtonElement).click();
    expect($('visitSave').hidden).toBe(false);
    expect(($('visitName') as HTMLInputElement).value).toBe('Lotus Kitchen'); // carried over from step 2
    ($('visitSaveBtn') as HTMLButtonElement).click();
    await until(() => /^Saved: Lotus Kitchen, /.test($('visitSaved').textContent ?? ''));
    expect($('visitSaved').textContent).toMatch(/1 with a kitchen answer/);
    expect($('visitSaved').textContent).toMatch(/On this device only|on this device only/i);

    // press save again: the same visit is updated, not added
    ($('visitSaveBtn') as HTMLButtonElement).click();
    await tick(60);
    expect($('visitList').querySelectorAll('li')).toHaveLength(1);

    // step 1 lists it and opens it read-only
    ($('another') as HTMLButtonElement).click();
    (document.querySelector('#stepList button[data-step="1"]') as HTMLButtonElement).click();
    expect($('visitList').textContent).toMatch(/Lotus Kitchen, \d{4}-\d{2}-\d{2}: 2 dishes, 1 with a kitchen answer/);
    buttonByText($('visitList'), 'Open')!.click();
    expect($('visitView').hidden).toBe(false);
    expect($('visitView').textContent).toMatch(/Pad Thai/);
    expect($('visitView').textContent).toMatch(/Ask the kitchen/);
    expect($('visitView').textContent).toMatch(/The sauce or marinade|The garnish, topping or side|Anything in the dish|The dish itself/);
    expect($('visitView').textContent).toMatch(/staff say it is not used/i);
    expect($('visitView').querySelectorAll('input, textarea, select')).toHaveLength(0); // read only
    buttonByText($('visitView'), 'Close this visit')!.click();
    expect($('visitView').hidden).toBe(true);

    // a new check with the same dish at the same restaurant
    await check('pad thai\nSatay');
    const li = [...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === 'pad thai')!;
    expect(li.querySelector('.lastTime')?.textContent).toMatch(/^Last time \(Lotus Kitchen, \d{4}-\d{2}-\d{2}\): the kitchen said it is not used\. /);
    expect(badgeOf('pad thai')).toBe(markBefore); // same mark with and without the visit
    const satay = [...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === 'Satay')!;
    expect(satay.querySelector('.lastTime')).toBeNull();

    // another restaurant: no line
    type('restaurant', 'Blue Door');
    expect([...$('dishes').querySelectorAll('.lastTime')]).toHaveLength(0);
    type('restaurant', '');
    expect($('dishes').querySelectorAll('.lastTime')).toHaveLength(1); // unnamed: any visit
  });

  it('nothing from a visit (restaurant, answers, dish notes) is in any cloud request', async () => {
    await openPage();
    type('restaurant', 'Zebra Bistro Unique');
    await check('Pad Thai');
    answerKitchen('Pad Thai');
    ($('next3') as HTMLButtonElement).click();
    ($('visitSaveBtn') as HTMLButtonElement).click();
    await until(() => /^Saved:/.test($('visitSaved').textContent ?? ''));
    ($('another') as HTMLButtonElement).click();
    await check('Green Curry\nPad Thai');
    expect(bodies.length).toBeGreaterThan(0);
    for (const b of bodies) {
      expect(b).not.toMatch(/Zebra|Bistro|Staff say|Last time|kitchen said|cannot confirm|savedAt|listId|menuLang|visit/i);
    }
    expect($('leftPanel').textContent).toMatch(/Your saved visits .*: never sent\. 1 saved on this device/);
  });

  it('delete one visit, then erase everything removes the visits database', async () => {
    await openPage();
    await check('Pad Thai');
    ($('next3') as HTMLButtonElement).click();
    ($('visitSaveBtn') as HTMLButtonElement).click();
    await until(() => /^Saved:/.test($('visitSaved').textContent ?? ''));
    const visits = await import('../src/visits');
    expect((await indexedDB.databases()).map((d) => d.name)).toContain(visits.VISIT_DB);
    // delete
    buttonByText($('visitList'), 'Delete')!.click();
    await until(() => $('visitList').querySelectorAll('li').length === 0);
    expect($('visitsHint').textContent).toMatch(/No saved visit yet/);
    // save again, then erase everything
    ($('visitSaveBtn') as HTMLButtonElement).click();
    await until(() => $('visitList').querySelectorAll('li').length === 1);
    const reload = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...window.location, reload, search: '' }, configurable: true });
    ($('eraseAll') as HTMLButtonElement).click();
    await until(() => reload.mock.calls.length > 0);
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain(visits.VISIT_DB);
    expect(localStorage.length).toBe(0);
  });

  it('a recording offers no "Save this visit" and shows no "Last time" line', async () => {
    await openPage();
    ($('recordedBtn') as HTMLButtonElement).click();
    await until(done, 8000);
    ($('next3') as HTMLButtonElement).click();
    expect($('visitSave').hidden).toBe(true);
    expect($('dishes').querySelectorAll('.lastTime')).toHaveLength(0);
  });
});

describe('handover to the other parent', () => {
  it('with Web Share: the button opens the share sheet with the dishes, the questions and the card', async () => {
    const share = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    try {
      await openPage();
      expect($('cardShare').textContent).toBe('Send to the other parent');
      expect($('cardShare').hidden).toBe(false);
      await check('Pad Thai');
      ($('next3') as HTMLButtonElement).click();
      ($('cardShare') as HTMLButtonElement).click();
      await until(() => share.mock.calls.length > 0);
      const arg = (share.mock.calls[0] as unknown as [{ title: string; text: string }])[0];
      expect(arg.text).toMatch(/^Allergy check for /);
      expect(arg.text).toContain('Dishes to ask about:');
      expect(arg.text).toContain('- Pad Thai: Ask the kitchen');
      expect(arg.text).toMatch(/Ask \(English\): .*"Pad Thai"/);
      expect(arg.text).toContain('--- The waiter card ---');
      await until(() => /share sheet/.test($('shareNote').textContent ?? ''));
    } finally { delete (navigator as unknown as Record<string, unknown>).share; }
  });

  it('without Web Share: the same button copies the same text', async () => {
    delete (navigator as unknown as Record<string, unknown>).share;
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await openPage();
    expect($('cardShare').textContent).toBe('Copy for the other parent');
    await check('Pad Thai');
    ($('next3') as HTMLButtonElement).click();
    ($('cardShare') as HTMLButtonElement).click();
    await until(() => writeText.mock.calls.length > 0);
    const text = (writeText.mock.calls[0] as unknown as [string])[0];
    expect(text).toContain('- Pad Thai: Ask the kitchen');
    expect($('shareNote').textContent).toMatch(/Copied/);
    expect(bodies.every((b) => !b.includes('Allergy check for'))).toBe(true);
  });

  it('from the list alone (no menu) the text is the card', async () => {
    delete (navigator as unknown as Record<string, unknown>).share;
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await openPage();
    ($('goCard') as HTMLButtonElement).click();
    ($('cardShare') as HTMLButtonElement).click();
    await until(() => writeText.mock.calls.length > 0);
    const text = (writeText.mock.calls[0] as unknown as [string])[0];
    expect(text).toMatch(/No dish was marked/);
    expect(text).toContain('--- The waiter card ---');
  });
});
