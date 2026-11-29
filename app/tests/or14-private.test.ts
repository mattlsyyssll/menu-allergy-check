// OR14: blur_image_text_cloud. Pure parts: settings, the request, the reader (order: blur first, photo sent once, blur failure sends no photo), the exact "What left this device" words.
import { describe, expect, it, vi } from 'vitest';
import { defaultSettings, sanitiseSettings, SETTING_KEYS } from '../src/settings';
import { BLUR_SENT_LINE, privateReadDevice, privateReadLine, type PrivateReadStats } from '../src/privateRead';
import { parseMenuJson } from '../src/core/core';
import { BLUR_IMAGE_TEXT_PROMPT, MAX_OCR_TEXT_CHARS, blurImageTextParts } from '../src/ai';
import { blurOk, withLines } from './or23-lib';

const OCR = ['STARTERS', '1. Spring Rolls 6.50', 'Chicken Satay - grilled chicken skewers 9.90', 'Pad Thai $12.50', 'Green Curry  13.00', 'Tel: 604 555 0199'].join('\n');
const IMG = 'data:image/jpeg;base64,AAAA';
const BLURRED = 'data:image/jpeg;base64,QkxVUlJFRA==';

describe('OR14 settings', () => {
  it('blur_image_text_cloud is accepted from Remote Config; the built-in default stays off; invalid values keep the default', () => {
    expect(defaultSettings().privateReadMode).toBe('off');
    expect(sanitiseSettings({ [SETTING_KEYS.privateReadMode]: ' Blur_Image_Text_Cloud ' }, defaultSettings()).privateReadMode).toBe('blur_image_text_cloud');
    for (const v of ['blur', 'blur_image', 'image_text_cloud', 'photo_cloud']) expect(sanitiseSettings({ [SETTING_KEYS.privateReadMode]: v }, defaultSettings()).privateReadMode).toBe('off');
  });
});

describe('OR14 settings: private_read_model', () => {
  it('default is empty (use the recipe model); a valid model id is taken; an invalid one is ignored', () => {
    expect(defaultSettings().privateReadModel).toBe('');
    expect(sanitiseSettings({ [SETTING_KEYS.privateReadModel]: ' gemini-3.5-flash ' }, defaultSettings()).privateReadModel).toBe('gemini-3.5-flash');
    for (const v of ['gpt-5', 'gemini 3', '', 7, null]) expect(sanitiseSettings({ [SETTING_KEYS.privateReadModel]: v }, defaultSettings()).privateReadModel).toBe('');
  });
});

describe('OR14 the request holds the blurred photo and the recognised text and nothing else', () => {
  it('two parts: the instruction with the text, and the photo given to it (the blurred one); no list, name, restaurant or staff answer', () => {
    const parts = blurImageTextParts(OCR, BLURRED);
    expect(parts).toHaveLength(2);
    expect(parts[0].startsWith(BLUR_IMAGE_TEXT_PROMPT)).toBe(true);
    expect(parts[0].endsWith(OCR)).toBe(true);
    expect(parts[1]).toEqual({ type: 'inlineData', inlineData: { data: 'QkxVUlJFRA==', mimeType: 'image/jpeg' } });
    expect(JSON.stringify(parts)).not.toContain('AAAA'); // the unblurred photo's bytes are not in the request
  });
  it('the instruction does not say drinks are not dishes (version 1 lost a cafe menu)', () => { expect(BLUR_IMAGE_TEXT_PROMPT).not.toMatch(/drinks are not dishes/); });
  it('the text is cut at the limit; a non-image string is refused', () => {
    expect(blurImageTextParts('x'.repeat(MAX_OCR_TEXT_CHARS + 900), BLURRED)[0].length).toBe(BLUR_IMAGE_TEXT_PROMPT.length + MAX_OCR_TEXT_CHARS);
    expect(() => blurImageTextParts(OCR, 'data:text/plain;base64,AAAA')).toThrow(/JPEG or PNG/);
  });
});

function rig(opts: { redact?: () => Promise<ReturnType<typeof blurOk>>; cloud?: () => Promise<string>; text?: string } = {}) {
  const order: string[] = [];
  const recognise = vi.fn(async (_u: string) => { order.push('ocr'); return opts.text ?? OCR; });
  const redact = vi.fn(async (_u: string) => { order.push('blur'); return opts.redact ? opts.redact() : blurOk(BLURRED, 2); });
  const imageStructure = vi.fn(async (_t: string, _i: string) => { order.push('cloud'); return opts.cloud ? opts.cloud() : JSON.stringify({ language: 'en', dishes: [{ name: 'Cloud Dish', nameEnglish: 'Cloud Dish' }] }); });
  const textStructure = vi.fn(async (_t: string) => { order.push('textcloud'); return JSON.stringify({ language: 'en', dishes: [{ name: 'Text Dish', nameEnglish: 'Text Dish' }] }); });
  const stats: PrivateReadStats[] = [];
  const photoFor = vi.fn(async (u: string) => u + '#big');
  const dev = privateReadDevice('blur_image_text_cloud', withLines(recognise), { structure: textStructure }, (s) => stats.push(s), undefined, { redactor: { redact }, imageStructurer: { structure: imageStructure }, photoFor });
  return { dev, order, recognise, redact, imageStructure, textStructure, stats, photoFor };
}

describe('OR14 the reader', () => {
  it('order: text recognised, people blurred, only then the cloud; the cloud gets the blurred photo, never the original', async () => {
    const r = rig();
    const menu = parseMenuJson(await r.dev.readMenu(IMG));
    expect(r.order).toEqual(['ocr', 'blur', 'cloud']);
    expect(r.photoFor).toHaveBeenCalledWith(IMG);
    expect(r.redact).toHaveBeenCalledWith(IMG + '#big'); // the blur gets the large copy; the cloud step gets what the blur returned
    expect(r.imageStructure).toHaveBeenCalledTimes(1);
    expect(r.imageStructure.mock.calls[0]).toEqual([OCR, BLURRED]);
    expect(JSON.stringify(r.imageStructure.mock.calls)).not.toContain(IMG);
    expect(r.textStructure).not.toHaveBeenCalled();
    expect(menu.dishes.map((d) => d.name)).toEqual(['Cloud Dish']);
    const last = r.stats.at(-1)!;
    expect(last).toMatchObject({ imageSent: true, textSent: true, personsBlurred: 2 });
  });
  it('the blur fails: NOTHING is sent (no photo, no text); the plain rules read the text on this device and the line says so', async () => {
    const r = rig({ redact: async () => { throw new Error('blur model missing'); } });
    const menu = parseMenuJson(await r.dev.readMenu(IMG));
    expect(r.imageStructure).not.toHaveBeenCalled();
    expect(r.textStructure).not.toHaveBeenCalled();
    expect(menu.dishes.map((d) => d.name)).toContain('Pad Thai');
    const last = r.stats.at(-1)!;
    expect(last.imageSent).toBeFalsy(); expect(last.textSent).toBe(false); expect(last.blurFailed).toBe(true);
    const line = privateReadLine(last, 'blur_image_text_cloud', 'm', 'ONLY_IN_CLOUD');
    expect(line).toContain('so nothing was sent: no photo and no text');
  });
  it('the blurred cloud read fails: no second send; the rules split the same text on this device', async () => {
    const r = rig({ cloud: async () => { throw new Error('cloud 503'); } });
    const menu = parseMenuJson(await r.dev.readMenu(IMG));
    expect(r.imageStructure).toHaveBeenCalledTimes(1);
    expect(r.textStructure).not.toHaveBeenCalled();
    expect(menu.dishes.map((d) => d.name)).toContain('Pad Thai');
    expect(privateReadLine(r.stats.at(-1)!, 'blur_image_text_cloud', 'm', 'ONLY_IN_CLOUD')).toMatch(/cloud step failed, so the dishes were split out on this device/);
  });
  it('almost no recognised text: nothing is blurred or sent', async () => {
    const r = rig({ text: '|| ~' });
    await r.dev.readMenu(IMG);
    expect(r.redact).not.toHaveBeenCalled(); expect(r.imageStructure).not.toHaveBeenCalled(); expect(r.textStructure).not.toHaveBeenCalled();
  });
  it('a second read asked by the pipeline gets the first answer back: one blur, one send', async () => {
    const r = rig();
    const a = await r.dev.readMenu(IMG); const b = await r.dev.readMenu(IMG);
    expect(a).toBe(b);
    expect(r.redact).toHaveBeenCalledTimes(1); expect(r.imageStructure).toHaveBeenCalledTimes(1);
  });
  it('the other modes never blur and never send a photo', async () => {
    for (const mode of ['ocr', 'ocr_text_cloud'] as const) {
      const recognise = vi.fn(async () => OCR); const redact = vi.fn(async () => blurOk(BLURRED, 0)); const imageStructure = vi.fn(async () => '{}');
      const structure = vi.fn(async () => JSON.stringify({ language: 'en', dishes: [{ name: 'T', nameEnglish: 'T' }] }));
      await privateReadDevice(mode, withLines(recognise), { structure }, () => {}, undefined, { redactor: { redact }, imageStructurer: { structure: imageStructure }, photoFor: async (u) => u }).readMenu(IMG);
      expect(redact).not.toHaveBeenCalled(); expect(imageStructure).not.toHaveBeenCalled();
    }
  });
});

describe('OR14 what left this device', () => {
  it('the exact words of the brief come first', () => {
    expect(BLUR_SENT_LINE).toBe('The menu photo with people blurred on this device, and the menu text recognised on this device: sent once to the cloud model to read the dish names. Your allergy list: never sent.');
    const s: PrivateReadStats = { mode: 'blur_image_text_cloud', ocrChars: 812, ocrLines: 40, ocrMs: 1, textSent: true, imageSent: true, personsBlurred: 3, fellBackToLocal: false };
    const line = privateReadLine(s, 'blur_image_text_cloud', 'gemini-3.5-flash-lite', 'ONLY_IN_CLOUD');
    expect(line.startsWith(BLUR_SENT_LINE)).toBe(true);
    expect(line).toContain('3 person boxes blurred'); expect(line).toContain('812 characters of text');
    expect(privateReadLine({ ...s, personsBlurred: 0 }, 'blur_image_text_cloud', 'm', 'c')).toContain('no person found to blur');
  });
  it('before a run, the line states the plan in the same words', () => {
    expect(privateReadLine(undefined, 'blur_image_text_cloud', 'm', 'c').startsWith(BLUR_SENT_LINE)).toBe(true);
  });
});
