// @vitest-environment happy-dom
// OR36: the page: the follow-up loop on a dish, the full-screen question, the round counter, the label that never moves, and the
// end-of-visit summary with its send and save buttons. Real Firebase AI SDK, fetch stubbed, no cloud call.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));
vi.mock('firebase/remote-config', () => ({ isSupported: async () => true, getRemoteConfig: () => ({ settings: {}, defaultConfig: {} }), fetchAndActivate: async () => true, getAll: () => ({}) }));

const html = readFileSync('index.html', 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
// Three uncertain topics for a dish: a sauce (peanut), a topping (milk) and a batter (egg).
const REPLY = (names: string[]) => JSON.stringify({ dishes: names.map((n) => ({ name: n, confident: true,
  ingredients: [{ name: 'coconut milk', level: 'common' }],
  ratings: [{ allergen: 'peanut', rating: 'often', why: 'the sauce' }, { allergen: 'milk', rating: 'often', why: 'a cream topping' }, { allergen: 'egg', rating: 'often', why: 'the batter' }] })) });
let bodies: string[];
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
async function until(f: () => boolean, ms = 8000) { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timeout waiting for the page'); await tick(10); } }
const done = () => /Done\./.test($('progressText').textContent ?? '');
const dishLi = (name: string) => [...$('dishes').querySelectorAll('li.dish')].find((x) => x.querySelector('h3')?.textContent === name) as HTMLElement;
const btn = (root: ParentNode, text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLButtonElement | undefined;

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

async function openAndCheck() {
  await import('../src/main');
  await tick();
  for (const id of ['peanut', 'milk', 'egg']) { const c = $(`al-${id}`) as HTMLInputElement; c.checked = true; c.dispatchEvent(new Event('change')); }
  const ta = $('menuText') as HTMLTextAreaElement;
  ta.value = 'Pad Thai\nGreen Curry'; ta.dispatchEvent(new Event('input'));
  ($('runText') as HTMLButtonElement).click();
  await until(done);
}
const mark = (name: string) => dishLi(name).querySelector('.badge')!.textContent;

describe('the follow-up loop on the page', () => {
  it('after "cannot confirm" the dish shows the next question, "Asked 1 of 3", full screen and one-tap reply; the mark never moves', async () => {
    await openAndCheck();
    expect(mark('Pad Thai')).toBe('Ask the kitchen');
    expect(dishLi('Pad Thai').querySelector('.round')!.textContent).toBe('Asked 0 of 3');
    expect(dishLi('Pad Thai').querySelector('.followUp')).toBeNull(); // nothing answered yet: the normal panel is the first round
    btn(dishLi('Pad Thai'), 'Talk to the kitchen about this dish')!.click();
    btn(dishLi('Pad Thai'), 'Kitchen cannot confirm')!.click();
    const li = dishLi('Pad Thai');
    expect(li.querySelector('.round')!.textContent).toBe('Asked 1 of 3');
    const fu = li.querySelector('.followUp') as HTMLElement;
    expect(fu).toBeTruthy();
    expect(fu.textContent).toMatch(/Next question to ask \(Asked 1 of 3\)/);
    expect(fu.querySelector('.ask')!.textContent).toMatch(/^What /);
    expect(mark('Pad Thai')).toBe('Ask the kitchen');
    // accessible names
    const full = fu.querySelector('button.primary') as HTMLButtonElement;
    expect(full.getAttribute('aria-label')).toMatch(/Show the next question for Pad Thai full screen/);
    expect([...fu.querySelectorAll('.answers button')].every((b) => /^Record the reply for Pad Thai: /.test(b.getAttribute('aria-label') ?? ''))).toBe(true);
    // one tap: full screen for the waiter
    full.click();
    expect($('qFull').hidden).toBe(false);
    expect($('qFullMenu').textContent).toMatch(/^What /);
    expect($('qFullClose').textContent).toBe('Close full screen');
    // one tap on the reply (from the full screen): recorded, full screen closes, round advances, mark unchanged
    btn($('qFullAnswers'), 'Staff say it is not used')!.click();
    expect($('qFull').hidden).toBe(true);
    expect(dishLi('Pad Thai').querySelector('.round')!.textContent).toBe('Asked 2 of 3');
    expect(mark('Pad Thai')).toBe('Ask the kitchen');
    expect(dishLi('Green Curry').querySelector('.round')!.textContent).toBe('Asked 0 of 3');
  });

  it('every answer on every question leaves the mark at "Ask the kitchen"; when all are answered the loop ends', async () => {
    await openAndCheck();
    btn(dishLi('Pad Thai'), 'Talk to the kitchen about this dish')!.click();
    for (let i = 0; i < 3; i++) {
      const fu = dishLi('Pad Thai').querySelector('.followUp') as HTMLElement | null;
      const target = fu ?? dishLi('Pad Thai');
      btn(target, 'Staff say it is not used')!.click();
      expect(mark('Pad Thai')).toBe('Ask the kitchen');
    }
    expect(dishLi('Pad Thai').querySelector('.round')!.textContent).toBe('Asked 3 of 3');
    expect(dishLi('Pad Thai').querySelector('.followUp')).toBeNull();
    expect(dishLi('Pad Thai').querySelector('.followDone')!.textContent).toMatch(/The mark above is unchanged/);
  });

  it('the follow-up question is open wording and no question or answer is in any cloud request', async () => {
    await openAndCheck();
    btn(dishLi('Pad Thai'), 'Talk to the kitchen about this dish')!.click();
    btn(dishLi('Pad Thai'), 'Contains it')!.click();
    const q = dishLi('Pad Thai').querySelector('.followUp .ask')!.textContent!;
    expect(q).not.toMatch(/^(Does|Is|Do|Are) /);
    for (const b of bodies) expect(b).not.toMatch(/Please tell me|Contains it|Asked \d of/);
  });
});

describe('the end-of-visit summary on the page', () => {
  it('lists each flagged dish with a mark stamp, a staff stamp, the question, the answer and the round; text labels, accessible buttons', async () => {
    await openAndCheck();
    expect(($('summaryCard') as HTMLElement).hidden).toBe(false);
    expect($('sSum').textContent).toMatch(/Your check for this meal/);
    btn(dishLi('Pad Thai'), 'Talk to the kitchen about this dish')!.click();
    btn(dishLi('Pad Thai'), 'Contains it')!.click();
    ($('next3') as HTMLButtonElement).click();
    const items = [...$('summaryList').querySelectorAll('li.sumDish')];
    expect(items.map((x) => x.querySelector('h3')!.textContent)).toEqual(['Pad Thai', 'Green Curry']);
    const pad = items[0];
    const stamps = [...pad.querySelectorAll('.stamp')].map((x) => x.textContent!.replace(/^\S+\s/, ''));
    expect(stamps).toEqual(['Ask the kitchen', 'Staff: contains']);
    expect(pad.querySelector('.round')!.textContent).toBe('Asked 1 of 3');
    expect(pad.textContent).toMatch(/Question asked: What /);
    expect(pad.textContent).toMatch(/Staff answer: Contains it/);
    expect(pad.textContent).toMatch(/Still to ask: What /);
    const green = [...items[1].querySelectorAll('.stamp')].map((x) => x.textContent!.replace(/^\S+\s/, ''));
    expect(green).toEqual(['Ask the kitchen', 'Not asked yet']);
    expect($('summarySend').getAttribute('aria-label')).toBe('Send this check to the other parent');
    expect($('summarySave').getAttribute('aria-label')).toBe('Save this visit on this device');
  });

  it('"none of your list" is shown as the staff stamp only; an all-answered Ask dish keeps its Ask the kitchen stamp', async () => {
    await openAndCheck();
    btn(dishLi('Green Curry'), 'Talk to the kitchen about this dish')!.click();
    for (let i = 0; i < 3; i++) btn((dishLi('Green Curry').querySelector('.followUp') as HTMLElement | null) ?? dishLi('Green Curry'), 'Staff say it is not used')!.click();
    const stamps = [...[...$('summaryList').querySelectorAll('li.sumDish')].find((x) => x.querySelector('h3')!.textContent === 'Green Curry')!.querySelectorAll('.stamp')].map((x) => x.textContent!.replace(/^\S+\s/, ''));
    expect(stamps).toEqual(['Ask the kitchen', 'Staff confirmed: none of your list']);
    expect($('summaryList').textContent).not.toMatch(/\bsafe\b/i);
  });

  it('the send button copies the check with the round count; the save button saves the visit', async () => {
    await openAndCheck();
    const write = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    btn(dishLi('Pad Thai'), 'Talk to the kitchen about this dish')!.click();
    btn(dishLi('Pad Thai'), 'Kitchen cannot confirm')!.click();
    ($('summarySend') as HTMLButtonElement).click();
    await until(() => write.mock.calls.length > 0);
    expect((write.mock.calls[0] as unknown as string[])[0]).toContain('Asked 1 of 3 questions.');
    expect($('summaryNote').textContent).toMatch(/Copied|Sent/);
    ($('summarySave') as HTMLButtonElement).click();
    await until(() => /Saved:/.test($('summaryNote').textContent ?? ''));
    expect($('visitList').textContent).toMatch(/2 dishes, 1 with a kitchen answer/);
  });

  it('a recorded run has a summary but no save button', async () => {
    await import('../src/main');
    await tick();
    ($('recordedBtn') as HTMLButtonElement).click();
    await until(done, 8000);
    expect(($('summaryCard') as HTMLElement).hidden).toBe(false);
    expect(($('summarySave') as HTMLButtonElement).hidden).toBe(true);
  });
});
