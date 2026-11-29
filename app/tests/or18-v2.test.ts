// OR18: private_read_prompt = v2 (default v1). v2 = the v1 request (blurred photo + recognised text) plus a second request with the SAME blurred photo and NO text, merged.
// Checked here: the flag, flag-off identity with OR14/OR15, the second request carries only the blurred photo and the fixed instruction, the merge, the failure cases, the privacy line.
import { describe, expect, it, vi } from 'vitest';
import { BLUR_IMAGE_ONLY_PROMPT, blurImageOnlyParts } from '../src/ai';
import { mergeReplies, privateReadDevice, privateReadLine, type PrivateReadStats } from '../src/privateRead';
import { localClean } from '../src/localStep';
import { defaultSettings, sanitiseSettings, SETTING_KEYS } from '../src/settings';
import { parseMenuJson } from '../src/core/core';
import { blurOk, withLines } from './or23-lib';

const IMG = 'data:image/jpeg;base64,AAAA', BLURRED = 'data:image/jpeg;base64,QkxVUlJFRA==';
const TEXT = Array.from({ length: 60 }, (_, i) => `Item number ${i} with grilled chicken and rice ${i}.50`).join('\n');
const rep = (names: string[]) => JSON.stringify({ language: 'en', dishes: names.map((n) => ({ name: n, nameEnglish: n })) });
function rig(first: () => Promise<string>, second?: () => Promise<string>) {
  const recognise = vi.fn(async (_u: string) => TEXT);
  const redact = vi.fn(async (_u: string) => blurOk(BLURRED, 0, 0));
  const one = vi.fn(async (_t: string, _i: string) => first());
  const two = vi.fn(async (_i: string) => (second ?? (async () => rep([])))());
  const stats: PrivateReadStats[] = [];
  const dev = privateReadDevice('blur_image_text_cloud', withLines(recognise), undefined, (s) => stats.push(s), undefined, { redactor: { redact }, imageStructurer: { structure: one }, photoFor: async (u) => u + '#big', ...(second ? { second: { structure: two } } : {}) });
  return { dev, one, two, stats };
}

describe('OR18 the setting', () => {
  it('private_read_prompt: default v1; v2 and v1 accepted (case and space ignored); junk keeps the default', () => {
    expect(defaultSettings().privateReadPrompt).toBe('v1');
    expect(sanitiseSettings({ [SETTING_KEYS.privateReadPrompt]: ' V2 ' }, defaultSettings()).privateReadPrompt).toBe('v2');
    expect(sanitiseSettings({ [SETTING_KEYS.privateReadPrompt]: 'v3' }, defaultSettings()).privateReadPrompt).toBe('v1');
    expect(sanitiseSettings({ [SETTING_KEYS.privateReadPrompt]: 'v2' }, { ...defaultSettings(), privateReadPrompt: 'v2' }).privateReadPrompt).toBe('v2');
    expect(SETTING_KEYS.privateReadPrompt).toBe('private_read_prompt');
  });
});

describe('OR18 the second request (privacy)', () => {
  it('carries the fixed instruction and the BLURRED photo only: no recognised text, no original photo', () => {
    const parts = blurImageOnlyParts(BLURRED);
    expect(parts).toHaveLength(2); expect(parts[0]).toBe(BLUR_IMAGE_ONLY_PROMPT);
    expect(parts[1]).toEqual({ type: 'inlineData', inlineData: { data: 'QkxVUlJFRA==', mimeType: 'image/jpeg' } });
    expect(BLUR_IMAGE_ONLY_PROMPT).not.toMatch(/OCR|text lines|allerg|name of the child/i);
    expect(() => blurImageOnlyParts('data:text/plain;base64,AAAA')).toThrow();
  });
});

describe('OR18 flag off (no second given): identical to OR14/OR15', () => {
  it('one request; the second is never made; the answer is the first answer; the stats say no second read', async () => {
    const r = rig(async () => rep(['A', 'B', 'C']));
    expect(parseMenuJson(await r.dev.readMenu(IMG)).dishes.map((d) => d.name)).toEqual(['A', 'B', 'C']);
    expect(r.one).toHaveBeenCalledTimes(1); expect(r.one.mock.calls[0]).toEqual([TEXT, BLURRED]);
    expect(r.stats.at(-1)!.secondReadSent).toBeUndefined();
    expect(privateReadLine(r.stats.at(-1)!, 'blur_image_text_cloud', 'm', 'c')).not.toContain('second request');
  });
});

describe('OR18 flag v2', () => {
  it('two requests: the first with text and blurred photo, the second with the blurred photo only; the replies are merged and the repeat is dropped; nothing of the original photo is in either', async () => {
    const r = rig(async () => rep(['Pad Thai', 'Massaman Curry']), async () => rep(['pad thai', 'Chow Mien']));
    const merged = parseMenuJson(await r.dev.readMenu(IMG));
    expect(r.one.mock.calls).toEqual([[TEXT, BLURRED]]); expect(r.two.mock.calls).toEqual([[BLURRED]]);
    expect(JSON.stringify([r.one.mock.calls, r.two.mock.calls])).not.toContain('AAAA');
    expect(merged.dishes.map((d) => d.name)).toEqual(['Pad Thai', 'Massaman Curry', 'Chow Mien']); // the reader of the reply already drops the repeat
    expect(localClean(merged).menu.dishes.map((d) => d.name)).toEqual(['Pad Thai', 'Massaman Curry', 'Chow Mien']);
    const last = r.stats.at(-1)!; expect(last.secondReadSent).toBe(true);
    expect(privateReadLine(last, 'blur_image_text_cloud', 'm', 'c')).toContain('sent twice to the cloud model to read the dish names, once with the menu text recognised on this device and once alone');
  });
  it('the second request fails: the first answer is used', async () => {
    const r = rig(async () => rep(['A', 'B']), async () => { throw new Error('429'); });
    expect(parseMenuJson(await r.dev.readMenu(IMG)).dishes.map((d) => d.name)).toEqual(['A', 'B']);
  });
  it('the first request fails: the second answer is used and no error is kept', async () => {
    const r = rig(async () => { throw new Error('503'); }, async () => rep(['X', 'Y']));
    expect(parseMenuJson(await r.dev.readMenu(IMG)).dishes.map((d) => d.name)).toEqual(['X', 'Y']);
    expect(r.stats.at(-1)!.error).toBeUndefined(); expect(r.stats.at(-1)!.fellBackToLocal).toBe(false);
  });
  it('both fail: the plain rules split the recognised text on this device', async () => {
    const r = rig(async () => { throw new Error('503'); }, async () => { throw new Error('429'); });
    expect(parseMenuJson(await r.dev.readMenu(IMG)).dishes.length).toBeGreaterThan(0);
    expect(r.stats.at(-1)).toMatchObject({ fellBackToLocal: true });
  });
  it('mergeReplies: skips junk and undefined; undefined when nothing is readable; keeps the first language', () => {
    expect(mergeReplies(undefined, 'junk')).toBeUndefined();
    expect(mergeReplies('{"language":"ja","dishes":[{"name":"a"}]}', '{"language":"en","dishes":[{"name":"b"}]}')).toBe('{"language":"ja","dishes":[{"name":"a"},{"name":"b"}]}');
    expect(mergeReplies('{"dishes":"x"}', rep(['z']))).toBe(JSON.stringify({ language: 'en', dishes: [{ name: 'z', nameEnglish: 'z' }] }));
  });
});
