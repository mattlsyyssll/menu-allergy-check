// @vitest-environment happy-dom
// W9: the staff reader on the page. A typed menu, a stubbed built-in model (LanguageModel), a stubbed network.
// Checks: the suggestion only pre-marks a button; nothing is recorded without the tap; the label never moves; the staff text reaches
// only LanguageModel.prompt (0 requests during the read, and no staff text in any request); the unavailable model path; the receipt.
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
const REPLY = (names: string[]) => JSON.stringify({ dishes: names.map((n) => ({ name: n, confident: true,
  ingredients: [{ name: 'special house sauce', level: 'common' }], ratings: [{ allergen: 'peanut', rating: 'often', why: 'the sauce' }] })) });
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
async function until(f: () => boolean, ms = 8000) { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timeout waiting for the page'); await tick(10); } }
const done = () => /Done\./.test($('progressText').textContent ?? '');
const dishLi = (name: string) => [...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === name) as HTMLElement;
const btn = (root: ParentNode, text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLButtonElement | undefined;
const mark = (name: string) => dishLi(name).querySelector('.badge')!.textContent;

let netBodies: string[]; let prompts: string[]; let nano: 'available' | 'none' | 'downloadable'; let said: (p: string) => unknown;
beforeEach(async () => {
  netBodies = []; prompts = []; nano = 'available'; rc.values = {};
  said = () => ({ answer: 'unclear', quote: '' });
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
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: REPLY(names) }] } }] }), { status: 200 });
  }));
  Object.defineProperty(window, 'scrollTo', { value: () => {}, configurable: true });
  window.confirm = () => true;
});
afterEach(() => { delete (globalThis as any).LanguageModel; vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function open() {
  if (nano !== 'none') {
    (globalThis as any).LanguageModel = {
      availability: async () => nano,
      create: async () => ({ prompt: async (t: string) => { prompts.push(t); return JSON.stringify(said(t)); }, destroy: () => {} }),
    };
  }
  await import('../src/main');
  await tick(100);
  const c = $('al-peanut') as HTMLInputElement; c.checked = true; c.dispatchEvent(new Event('change'));
  const ta = $('menuText') as HTMLTextAreaElement; ta.value = 'Pad Thai'; ta.dispatchEvent(new Event('input'));
  ($('runText') as HTMLButtonElement).click();
  await until(done); await tick(60);
  btn(dishLi('Pad Thai'), 'Talk to the kitchen about this dish')!.click();
  await tick(30);
}
const box = () => dishLi('Pad Thai').querySelector('.kitchen .staffRead') as HTMLElement;
const type = (text: string) => { const ta = box().querySelector('textarea')!; ta.value = text; ta.dispatchEvent(new Event('input')); };
async function read(text: string) { type(text); btn(box(), 'Read it on this phone')!.click(); await until(() => !!dishLi('Pad Thai').querySelector('.kitchen .staffSuggest')); }

describe('W9: the staff reader on the page', () => {
  it('shows the box with its label and button next to the answer buttons', async () => {
    await open();
    expect(box().textContent).toContain('What did the staff say? (type it or paste it, any language)');
    expect(btn(box(), 'Read it on this phone')).toBeTruthy();
    expect(btn(box(), 'Read it on this phone')!.disabled).toBe(false);
    expect(box().previousElementSibling?.classList.contains('answers')).toBe(true);
    expect(btn(dishLi('Pad Thai'), 'Contains it')).toBeTruthy();
    expect([...box().querySelectorAll('button')].find((b) => b.classList.contains('mic'))!.hidden).toBe(true); // no on-device speech here
  });

  it('a read pre-marks the suggested button and shows "Suggested from"; nothing is recorded; the label does not move', async () => {
    said = () => ({ answer: 'not_used', quote: 'No peanuts' });
    await open();
    const before = mark('Pad Thai');
    const fetchesBefore = (globalThis.fetch as any).mock.calls.length;
    await read('No peanuts in the sauce, only soy and sugar.');
    expect((globalThis.fetch as any).mock.calls.length).toBe(fetchesBefore); // 0 requests during the read
    const li = dishLi('Pad Thai');
    expect(li.querySelector('.staffSuggest .suggestedFrom')!.textContent).toBe('Suggested from: "No peanuts"');
    const suggested = [...li.querySelectorAll('.kitchen .answers button.suggested')];
    expect(suggested.map((b) => b.textContent)).toEqual(['Staff say it is not used']);
    expect(suggested[0].getAttribute('aria-pressed')).toBe('false');
    expect(li.querySelector('.round')!.textContent).toBe('Asked 0 of 1'); // nothing recorded
    expect(li.querySelector('.kitchen .staff')!.textContent).toContain('Not asked yet.');
    expect(li.querySelector('.convSummary')!.textContent).toMatch(/none answered yet/);
    expect(mark('Pad Thai')).toBe(before);
    // the staff text is still in the box (kept in memory only, so the parent can read it again)
    expect((box().querySelector('textarea') as HTMLTextAreaElement).value).toBe('No peanuts in the sauce, only soy and sugar.');
  });

  it('tapping the suggested button records it, drops the staff text, and still never changes the label', async () => {
    said = () => ({ answer: 'not_used', quote: 'No peanuts' });
    await open();
    const before = mark('Pad Thai');
    await read('No peanuts in the sauce.');
    btn(dishLi('Pad Thai').querySelector('.kitchen')!, 'Staff say it is not used')!.click();
    const li = dishLi('Pad Thai');
    expect(li.querySelector('.round')!.textContent).toBe('Asked 1 of 1');
    expect(li.querySelector('.kitchen .staff')!.textContent).toContain('Staff say it is not used');
    expect(mark('Pad Thai')).toBe(before);
    expect(mark('Pad Thai')).toBe('Ask the kitchen');
    expect(li.querySelector('.staffSuggest')).toBeNull();
    expect((box().querySelector('textarea') as HTMLTextAreaElement).value).toBe('');
    const line = $('leftPanel').querySelector('li.staffReader')!.textContent!;
    expect(line).toContain('1 reply read by the on-device model; 1 suggestion shown (1 confirmed by your tap, 0 changed by you)');
    expect(line).not.toContain('No peanuts');
  });

  it('tapping a different button records that one (the parent decides); the count says changed', async () => {
    said = () => ({ answer: 'not_used', quote: 'No peanuts' });
    await open();
    await read('No peanuts in the sauce.');
    btn(dishLi('Pad Thai').querySelector('.kitchen')!, 'Contains it')!.click();
    expect(dishLi('Pad Thai').querySelector('.kitchen .staff')!.textContent).toContain('Staff say it contains it');
    expect($('leftPanel').querySelector('li.staffReader')!.textContent).toContain('(0 confirmed by your tap, 1 changed by you)');
  });

  it('a quote that is not in the staff text is discarded: no button is pre-marked and the box says so', async () => {
    said = () => ({ answer: 'not_used', quote: 'there is no peanut at all' });
    await open();
    await read('We use soy sauce and sugar.');
    const li = dishLi('Pad Thai');
    expect(li.querySelector('.kitchen .answers button.suggested')).toBeNull();
    expect(li.querySelector('.staffSuggest')!.textContent).toContain('Could not read a clear answer');
    expect(li.querySelector('.staffSuggest')!.textContent).toContain('thrown away because its quote was not in the staff');
    expect(li.querySelector('.round')!.textContent).toBe('Asked 0 of 1');
    expect($('leftPanel').querySelector('li.staffReader')!.textContent).toContain('1 discarded because the quote was not in the staff\'s words');
  });

  it('a hedged reply cannot become "not used": the cannot-confirm button is pre-marked', async () => {
    said = () => ({ answer: 'not_used', quote: 'No peanuts' });
    await open();
    await read('No peanuts, I think, but not sure about the oil.');
    const marked = [...dishLi('Pad Thai').querySelectorAll('.kitchen .answers button.suggested')].map((b) => b.textContent);
    expect(marked).toEqual(['Kitchen cannot confirm']);
    expect(dishLi('Pad Thai').querySelector('.suggestedFrom')!.textContent).toMatch(/^Suggested from: "/);
  });

  it('privacy: the model gets the staff text and the question; no cloud request holds it; nothing is stored; the saved card and summary have only the answer', async () => {
    said = () => ({ answer: 'contains', quote: 'peanut paste' });
    await open();
    const secret = 'Yes, Zorbaxine peanut paste in the sauce.';
    const before = (globalThis.fetch as any).mock.calls.length;
    await read(secret);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain(secret); expect(prompts[0]).toContain('Pad Thai'); expect(prompts[0]).toContain('Peanut');
    expect((globalThis.fetch as any).mock.calls.length).toBe(before);
    for (const b of netBodies) expect(b).not.toMatch(/Zorbaxine|Suggested from|Read it on this phone/);
    btn(dishLi('Pad Thai').querySelector('.kitchen')!, 'Contains it')!.click();
    await tick(40);
    for (let i = 0; i < localStorage.length; i++) expect(localStorage.getItem(localStorage.key(i)!)).not.toContain('Zorbaxine');
    for (const d of await indexedDB.databases()) expect(d.name ?? '').not.toMatch(/Zorbaxine/);
    expect(document.body.textContent).not.toContain('Zorbaxine');
  });

  it('the model is not ready: the box says so, the read button is off, no model call is made, and the answer buttons work as before', async () => {
    nano = 'downloadable';
    await open();
    await tick(60);
    const b = box();
    expect(b.textContent).toContain('built-in model is not ready here (status: downloadable)');
    expect(btn(b, 'Read it on this phone')!.disabled).toBe(true);
    expect(prompts).toHaveLength(0);
    btn(dishLi('Pad Thai').querySelector('.kitchen')!, 'Kitchen cannot confirm')!.click();
    expect(dishLi('Pad Thai').querySelector('.round')!.textContent).toBe('Asked 1 of 1');
    expect(mark('Pad Thai')).toBe('Ask the kitchen');
    expect($('leftPanel').querySelector('li.staffReader')!.textContent).toMatch(/^Staff reader: not available here \(status: downloadable\)/);
  });

  it('no LanguageModel API at all: same', async () => {
    nano = 'none';
    await open(); await tick(60);
    expect(box().textContent).toContain('this browser has no built-in model API');
    expect(btn(box(), 'Read it on this phone')!.disabled).toBe(true);
    btn(dishLi('Pad Thai').querySelector('.kitchen')!, 'Contains it')!.click();
    expect(dishLi('Pad Thai').querySelector('.kitchen .staff')!.textContent).toContain('Staff say it contains it');
  });

  it('an empty box makes no model call', async () => {
    await open();
    btn(box(), 'Read it on this phone')!.click(); await tick(40);
    expect(prompts).toHaveLength(0);
    expect(box().textContent).toContain('Type or paste what the staff said first.');
  });

  it('Remote Config staff_reader=false hides the box and the receipt line', async () => {
    rc.values = { staff_reader: 'false' };
    await open();
    expect(dishLi('Pad Thai').querySelector('.staffRead')).toBeNull();
    expect($('leftPanel').querySelector('li.staffReader')).toBeNull();
  });
});
