// OR20: when the cloud read fails or the phone is offline, the on-device Gemini Nano read comes next; the plain text rules are last.
import { describe, expect, it, vi } from 'vitest';
import { privateReadDevice, privateReadLine, type PrivateReadStats } from '../src/privateRead';
import { parseMenuJson } from '../src/core/core';
import type { DeviceEngine } from '../src/pipeline';
import { blurOk, withLines } from './or23-lib';

const OCR = ['STARTERS', '1. Spring Rolls 6.50', 'Chicken Satay - grilled chicken skewers 9.90', 'Pad Thai $12.50', 'Green Curry  13.00'].join('\n');
const IMG = 'data:image/jpeg;base64,AAAA';
const BLURRED = 'data:image/jpeg;base64,QkxVUlJFRA==';
const NANO_JSON = JSON.stringify({ language: 'en', dishes: [{ name: 'Nano Dish', nameEnglish: 'Nano Dish', ingredients: [] }] });
const names = (json: string) => parseMenuJson(json).dishes.map((d) => d.name);

function rig(o: { mode?: 'blur_image_text_cloud' | 'ocr_text_cloud'; cloud?: () => Promise<string>; nano?: 'ok' | 'fail' | 'none'; offline?: boolean } = {}) {
  const mode = o.mode ?? 'blur_image_text_cloud';
  const requests: string[] = [];
  const stats: PrivateReadStats[] = [];
  const cloud = vi.fn(async (t: string, img?: string) => { requests.push(JSON.stringify({ t, img })); return o.cloud ? o.cloud() : NANO_JSON.replace('Nano', 'Cloud'); });
  const textCloud = vi.fn(async (t: string) => { requests.push(JSON.stringify({ t })); return o.cloud ? o.cloud() : NANO_JSON.replace('Nano', 'Cloud'); });
  const nanoCalls: string[] = [];
  const nano: DeviceEngine | undefined = o.nano === 'none' ? undefined : { async readMenu(img) { nanoCalls.push(img); if (o.nano === 'fail') throw new Error('nano broke'); return NANO_JSON; } };
  const redact = vi.fn(async () => blurOk(BLURRED, 1));
  const dev = privateReadDevice(mode, withLines(async () => OCR), { structure: textCloud }, (s) => stats.push({ ...s }), nano,
    mode === 'blur_image_text_cloud' ? { redactor: { redact }, imageStructurer: { structure: cloud }, photoFor: async (u) => u } : undefined,
    { offline: () => !!o.offline });
  return { dev, requests, stats, nanoCalls, cloud, textCloud, redact };
}

describe('OR20 fallback order', () => {
  it('cloud error -> Nano reads the photo on the device; the original photo goes only to Nano; nothing is sent after the failure', async () => {
    const r = rig({ cloud: async () => { throw new Error('429 quota'); } });
    expect(names(await r.dev.readMenu(IMG))).toEqual(['Nano Dish']);
    expect(r.cloud).toHaveBeenCalledTimes(1);
    expect(r.nanoCalls).toEqual([IMG]);
    expect(r.requests.join('')).not.toContain('AAAA'); // the unblurred photo is in no request
    const last = r.stats[r.stats.length - 1];
    expect(last.fellBackToNano).toBe(true); expect(last.fellBackToLocal).toBe(false);
  });
  it('text-cloud mode: cloud error -> Nano', async () => {
    const r = rig({ mode: 'ocr_text_cloud', cloud: async () => { throw new Error('timeout'); } });
    expect(names(await r.dev.readMenu(IMG))).toEqual(['Nano Dish']);
    expect(r.requests.join('')).not.toContain('AAAA');
  });
  it('offline: no request at all (no blur, no cloud), Nano reads', async () => {
    const r = rig({ offline: true });
    expect(names(await r.dev.readMenu(IMG))).toEqual(['Nano Dish']);
    expect(r.cloud).not.toHaveBeenCalled(); expect(r.textCloud).not.toHaveBeenCalled(); expect(r.redact).not.toHaveBeenCalled();
    expect(r.requests).toEqual([]);
    const last = r.stats[r.stats.length - 1];
    expect(last.offline).toBe(true); expect(last.imageSent).toBeUndefined(); expect(last.textSent).toBe(false);
    expect(privateReadLine(last, 'blur_image_text_cloud', 'm', 'c')).toBe('No internet: the menu was read on this phone. Nothing was sent.');
  });
  it('Nano unavailable -> the text rules split the OCR text', async () => {
    const r = rig({ nano: 'none', cloud: async () => { throw new Error('down'); } });
    const out = names(await r.dev.readMenu(IMG));
    expect(out).toContain('Pad Thai'); expect(out).not.toContain('Nano Dish');
    const last = r.stats[r.stats.length - 1];
    expect(last.fellBackToLocal).toBe(true); expect(last.fellBackToNano).toBeUndefined();
  });
  it('Nano fails -> the text rules; offline and Nano unavailable -> text rules, no request', async () => {
    const a = rig({ nano: 'fail', cloud: async () => { throw new Error('down'); } });
    expect(names(await a.dev.readMenu(IMG))).toContain('Pad Thai');
    const b = rig({ nano: 'none', offline: true });
    expect(names(await b.dev.readMenu(IMG))).toContain('Pad Thai');
    expect(b.requests).toEqual([]);
    expect(privateReadLine(b.stats[b.stats.length - 1], 'blur_image_text_cloud', 'm', 'c')).toMatch(/^No internet: .* Nothing was sent\.$/);
  });
  it('cloud works -> Nano is never called (flag-on happy path unchanged)', async () => {
    const r = rig();
    expect(names(await r.dev.readMenu(IMG))).toEqual(['Cloud Dish']);
    expect(r.nanoCalls).toEqual([]);
  });
});

describe('OR20 privacy', () => {
  it('no allergy list, name or staff answer is in any request; the line says only what left', async () => {
    const r = rig({ cloud: async () => { throw new Error('429'); } });
    await r.dev.readMenu(IMG);
    const all = r.requests.join('');
    for (const w of ['peanut', 'allerg', 'Alex', 'staff']) expect(all).not.toContain(w);
    const line = privateReadLine(r.stats[r.stats.length - 1], 'blur_image_text_cloud', 'm', 'c');
    expect(line).toMatch(/sent once to the cloud model.*The cloud step failed/);
    expect(line).toMatch(/on-device model/);
  });
  it('text-cloud failure then Nano: line says the photo was never sent', async () => {
    const r = rig({ mode: 'ocr_text_cloud', cloud: async () => { throw new Error('x'); } });
    await r.dev.readMenu(IMG);
    const line = privateReadLine(r.stats[r.stats.length - 1], 'ocr_text_cloud', 'm', 'c');
    expect(line).toMatch(/never sent/); expect(line).not.toMatch(/blurred photo was sent/);
  });
});
