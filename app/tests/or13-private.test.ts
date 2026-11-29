// OR13: private read of the menu photo (flag private_read_mode: off | ocr | ocr_text_cloud). Pure parts: settings, parser on OCR text, the reader, the request text.
import { describe, expect, it, vi } from 'vitest';
import { defaultSettings, sanitiseSettings, SETTING_KEYS } from '../src/settings';
import { menuJsonFromOcrText, privateReadDevice, privateReadLine, type PrivateReadStats } from '../src/privateRead';
import { parseMenuJson } from '../src/core/core';
import { MAX_OCR_TEXT_CHARS, OCR_TEXT_PROMPT, ocrTextParts } from '../src/ai';

// Lines as an OCR program returns them for a printed menu: headings, prices, a phone number, a description, broken characters.
const OCR = ['STARTERS', '1. Spring Rolls 6.50', 'Chicken Satay - grilled chicken skewers, peanut sauce 9.90', 'Tom Yum Soup ........ 8.00', 'MAINS', 'Pad Thai $12.50', 'Green Curry  13.00', 'Tel: 604 555 0199', 'www.example.com', '|| .. ~~'].join('\n');

describe('OR13 settings: private_read_mode', () => {
  it('built-in default is off', () => { expect(defaultSettings().privateReadMode).toBe('off'); });
  it('only off, ocr and ocr_text_cloud are accepted; anything else keeps the default', () => {
    const base = defaultSettings();
    for (const v of ['ocr', 'ocr_text_cloud', 'off', ' OCR ', 'Ocr_Text_Cloud']) {
      expect(sanitiseSettings({ [SETTING_KEYS.privateReadMode]: v }, base).privateReadMode).toBe(v.trim().toLowerCase());
    }
    for (const v of ['cloud', 'true', '', 'ocr_cloud', 5, null, undefined]) expect(sanitiseSettings({ [SETTING_KEYS.privateReadMode]: v }, base).privateReadMode).toBe('off');
    expect(sanitiseSettings({}, base).privateReadMode).toBe('off');
  });
  it('an invalid server value does not switch an already set mode back on by accident', () => {
    const base = { ...defaultSettings(), privateReadMode: 'ocr' as const };
    expect(sanitiseSettings({ [SETTING_KEYS.privateReadMode]: 'nonsense' }, base).privateReadMode).toBe('ocr');
  });
});

describe('OR13 parser on OCR text (rules of src/menuText.ts, on this device)', () => {
  it('finds the dishes, drops headings, prices, phone number, web address and noise; keeps the printed description as ingredients', () => {
    const { json, dishes } = menuJsonFromOcrText(OCR);
    const menu = parseMenuJson(json);
    expect(dishes).toBe(5);
    expect(menu.dishes.map((d) => d.name)).toEqual(['Spring Rolls', 'Chicken Satay', 'Tom Yum Soup', 'Pad Thai', 'Green Curry']);
    expect(menu.dishes[1].ingredients.join(' ')).toMatch(/peanut sauce/);
    expect(menu.language).toBe('en');
  });
  it('empty or noise-only text gives no dish and never throws', () => {
    expect(menuJsonFromOcrText('').dishes).toBe(0);
    expect(menuJsonFromOcrText('|| .. ~~\n12 34').dishes).toBe(0);
    expect(parseMenuJson(menuJsonFromOcrText('').json).dishes).toEqual([]);
  });
  it('Chinese lines keep their script', () => {
    const menu = parseMenuJson(menuJsonFromOcrText('宫保鸡丁 38\n麻婆豆腐 28\n清炒时蔬 22').json);
    expect(menu.dishes.map((d) => d.name)).toEqual(['宫保鸡丁', '麻婆豆腐', '清炒时蔬']);
    expect(menu.language).toBe('zh');
  });
});

describe('OR13 the request of ocr_text_cloud holds the recognised text and nothing else', () => {
  it('one text part: the instruction and the text; no image, no list, no name', () => {
    const parts = ocrTextParts(OCR);
    expect(parts).toHaveLength(1);
    expect(typeof parts[0]).toBe('string');
    expect(parts[0].startsWith(OCR_TEXT_PROMPT)).toBe(true);
    expect(parts[0].endsWith(OCR)).toBe(true);
    expect(parts[0]).not.toMatch(/data:image|inlineData|base64/);
  });
  it('the text is cut at the limit', () => {
    expect(ocrTextParts('x'.repeat(MAX_OCR_TEXT_CHARS + 500))[0].length).toBe(OCR_TEXT_PROMPT.length + MAX_OCR_TEXT_CHARS);
  });
});

const IMG = 'data:image/jpeg;base64,AAAA';
function engines(text: string, reply?: () => Promise<string>) {
  const recognise = vi.fn(async (_u: string) => text);
  const structure = vi.fn(reply ?? (async (_t: string) => JSON.stringify({ language: 'en', dishes: [{ name: 'Cloud Dish', nameEnglish: 'Cloud Dish' }] })));
  const stats: PrivateReadStats[] = [];
  return { recognise, structure, stats, onStats: (s: PrivateReadStats) => stats.push(s) };
}

describe('OR13 the private reader', () => {
  it('mode ocr: the photo goes to the text program only; the cloud step is never called; the dishes come from the rules', async () => {
    const e = engines(OCR);
    const dev = privateReadDevice('ocr', { recognise: e.recognise }, { structure: e.structure }, e.onStats);
    const menu = parseMenuJson(await dev.readMenu(IMG));
    expect(e.recognise).toHaveBeenCalledWith(IMG);
    expect(e.structure).not.toHaveBeenCalled();
    expect(menu.dishes.map((d) => d.name)).toContain('Pad Thai');
    const last = e.stats.at(-1)!;
    expect(last.textSent).toBe(false);
    expect(privateReadLine(last, 'ocr', 'gemini-x', 'ONLY_IN_CLOUD')).toMatch(/Nothing was sent/);
  });
  it('mode ocr_text_cloud: the cloud step gets exactly the recognised text (no photo)', async () => {
    const e = engines(OCR);
    const dev = privateReadDevice('ocr_text_cloud', { recognise: e.recognise }, { structure: e.structure }, e.onStats);
    const menu = parseMenuJson(await dev.readMenu(IMG));
    expect(e.structure).toHaveBeenCalledTimes(1);
    expect(e.structure.mock.calls[0]).toEqual([OCR]);
    expect(JSON.stringify(e.structure.mock.calls)).not.toContain('data:image');
    expect(menu.dishes.map((d) => d.name)).toEqual(['Cloud Dish']);
    const line = privateReadLine(e.stats.at(-1)!, 'ocr_text_cloud', 'gemini-3.5-flash-lite', 'ONLY_IN_CLOUD');
    expect(line).toContain('Menu text (recognised on this device');
    expect(line).toContain('sent to the cloud model (ONLY_IN_CLOUD, gemini-3.5-flash-lite) to find the dish names');
    expect(line).toContain('The photo, the allergy list, the name and the staff answers: never sent');
  });
  it('the cloud step fails: the rules split the same text and nothing more is sent', async () => {
    const e = engines(OCR, async () => { throw new Error('cloud 503'); });
    const dev = privateReadDevice('ocr_text_cloud', { recognise: e.recognise }, { structure: e.structure }, e.onStats);
    const menu = parseMenuJson(await dev.readMenu(IMG));
    expect(e.structure).toHaveBeenCalledTimes(1);
    expect(menu.dishes.map((d) => d.name)).toContain('Green Curry');
    const last = e.stats.at(-1)!;
    expect(last.fellBackToLocal).toBe(true);
    expect(privateReadLine(last, 'ocr_text_cloud', 'm', 'ONLY_IN_CLOUD')).toMatch(/cloud step failed, so the dishes were split out on this device/);
  });
  it('almost no recognised text: nothing is sent to the cloud', async () => {
    const e = engines('|| ~');
    const dev = privateReadDevice('ocr_text_cloud', { recognise: e.recognise }, { structure: e.structure }, e.onStats);
    await dev.readMenu(IMG);
    expect(e.structure).not.toHaveBeenCalled();
  });
  it('no cloud engine (cloud step off): the rules split the text', async () => {
    const e = engines(OCR);
    const menu = parseMenuJson(await privateReadDevice('ocr_text_cloud', { recognise: e.recognise }, undefined, e.onStats).readMenu(IMG));
    expect(menu.dishes.length).toBe(5);
  });
  it('a second read asked by the pipeline gets the first answer back (one text pass, one cloud request)', async () => {
    const e = engines(OCR);
    const dev = privateReadDevice('ocr_text_cloud', { recognise: e.recognise }, { structure: e.structure }, e.onStats);
    const a = await dev.readMenu(IMG); const b = await dev.readMenu(IMG);
    expect(a).toBe(b);
    expect(e.recognise).toHaveBeenCalledTimes(1);
    expect(e.structure).toHaveBeenCalledTimes(1);
  });
  it('the text program cannot start: the on-device model reads the photo when there is one; else a plain message with the typed route', async () => {
    const bad = { recognise: vi.fn(async () => { throw new Error('model files missing'); }) };
    const structure = vi.fn(async () => '{}');
    const fb = { readMenu: vi.fn(async () => JSON.stringify({ language: 'en', dishes: [{ name: 'Device Dish' }] })) };
    const stats: PrivateReadStats[] = [];
    const withFb = privateReadDevice('ocr_text_cloud', bad, { structure }, (s) => stats.push(s), fb);
    expect(parseMenuJson(await withFb.readMenu(IMG)).dishes[0].name).toBe('Device Dish');
    expect(structure).not.toHaveBeenCalled();
    expect(privateReadLine(stats.at(-1)!, 'ocr_text_cloud', 'm', 'ONLY_IN_CLOUD')).toMatch(/on-device model read the photo\. Nothing was sent/);
    await expect(privateReadDevice('ocr', bad, undefined, () => {}).readMenu(IMG)).rejects.toThrow(/Type or paste the menu in step 2 instead/);
  });
  it('mode off has no line', () => { expect(privateReadLine(undefined, 'off', 'm', 'c')).toBe(''); });
});
