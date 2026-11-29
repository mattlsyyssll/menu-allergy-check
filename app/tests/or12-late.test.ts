// OR12: late=keep (an answer after its time is kept while the whole read's budget lasts), tiles=auto2, the one defaults constant.
import { describe, expect, it, vi } from 'vitest';
import { withTimeoutRetry, runCheck, type AttemptEvent, type DeviceEngine } from '../src/pipeline';
import { APP_DEFAULT_FLAGS, BUILD_9C_READ_CONFIG, DEFAULT_READ_CONFIG, buildReader, describeReadConfig, isBaseline, lateOf, makeAdaptiveDevice, makeTiledDevice, parseReadConfig, parseReadConfigOver, planTiles, resolveGrid, type ReadPart } from '../src/reading';
import { parseMenuJson } from '../src/core/core';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A fake model: call k (1-based) answers after delays[k-1] ms with answers[k-1]. */
function slow(delays: number[], answers: string[] = delays.map((_, i) => `A${i + 1}`)) {
  let calls = 0;
  const fn = async () => { const k = calls++; await sleep(delays[Math.min(k, delays.length - 1)]); return answers[Math.min(k, answers.length - 1)]; };
  return { fn, calls: () => calls };
}

describe('late=keep (fake slow model, real timers, small times)', () => {
  it('default (drop): an answer after the time is thrown away, as in build 9c', async () => {
    const m = slow([120, 120]);
    const ev: AttemptEvent[] = [];
    await expect(withTimeoutRetry('device', m.fn, 50, 1, ev)).rejects.toThrow(/timed out/);
    expect(ev.map((e) => e.kind)).toEqual(['timeout', 'timeout']);
  });
  it('keep: the first attempt answers at 75 ms, after its 50 ms and while attempt 2 still runs: kept', async () => {
    const m = slow([75, 400]);
    const ev: AttemptEvent[] = [];
    const late: number[] = [];
    const r = await withTimeoutRetry('device', m.fn, 50, 1, ev, { keep: true, graceMs: 200, onLate: (a) => late.push(a) });
    expect(r).toBe('A1');
    expect(late).toEqual([1]);
    expect(ev.map((e) => e.kind)).toEqual(['timeout']);
    expect(m.calls()).toBe(2);
  });
  it('keep: with 400 ms for attempt 2, attempt 1 answering at 160 ms (inside the grace time) is kept', async () => {
    const m = slow([160, 400]);
    const r = await withTimeoutRetry('device', m.fn, 50, 1, [], { keep: true, graceMs: 200 });
    expect(r).toBe('A1');
  });
  it('keep: an answer after the whole budget (attempts + grace) is not kept', async () => {
    const m = slow([600, 600]);
    const ev: AttemptEvent[] = [];
    await expect(withTimeoutRetry('device', m.fn, 50, 1, ev, { keep: true, graceMs: 100 })).rejects.toThrow(/timed out/);
    expect(ev.filter((e) => e.kind === 'timeout')).toHaveLength(2);
  });
  it('keep: a failed attempt still retries at once; success on the retry is returned', async () => {
    let n = 0;
    const r = await withTimeoutRetry('device', async () => { if (n++ === 0) throw new Error('boom'); return 'ok'; }, 100, 1, [], { keep: true, graceMs: 50 });
    expect(r).toBe('ok');
  });
  it('keep: attempts that all fail end with the last error, without waiting for the grace time', async () => {
    const t0 = Date.now();
    await expect(withTimeoutRetry('device', async () => { throw new Error('bad'); }, 100, 1, [], { keep: true, graceMs: 2000 })).rejects.toThrow('bad');
    expect(Date.now() - t0).toBeLessThan(500);
  });
  it('keep: only the newest attempt may stream partial text', async () => {
    const seen: boolean[] = [];
    let k = 0;
    await withTimeoutRetry('device', async (isCurrent) => { const me = ++k; await sleep(me === 1 ? 90 : 10); seen.push(isCurrent()); return `A${me}`; }, 40, 1, [], { keep: true, graceMs: 100 });
    expect(seen[0]).toBe(true); // attempt 2 answered first (10 ms) and was current
  });
  it('through runCheck: a first read that finishes after the device time gives the dishes, not an error', async () => {
    const reply = JSON.stringify({ language: 'en', dishes: Array.from({ length: 5 }, (_, i) => ({ name: `Dish ${i + 1}`, nameEnglish: `Dish ${i + 1}`, ingredients: [] })) });
    const device: DeviceEngine = { readMenu: async () => { await sleep(130); return reply; } };
    const base = { imageDataUrl: 'data:image/jpeg;base64,AAAA', list: { allergens: [], custom: [] }, device, deviceTimeoutMs: 50, retries: 0 };
    const off = await runCheck({ ...base });
    expect(off.stage).toBe('error');
    const on = await runCheck({ ...base, late: lateOf({ ...DEFAULT_READ_CONFIG, late: 'keep', lateMs: 300 }) });
    expect(on.stage).not.toBe('error');
    expect(on.dishes).toHaveLength(5);
  });
  it('tiled: a part that answers late is kept', async () => {
    const parts: ReadPart[] = [{ rect: { x: 0, y: 0, w: 10, h: 10 }, dataUrl: 'a' }, { rect: { x: 0, y: 10, w: 10, h: 10 }, dataUrl: 'b' }];
    const json = (n: string) => JSON.stringify({ language: 'en', dishes: [{ name: n, ingredients: [] }] });
    const inner: DeviceEngine = { readMenu: async (img) => { await sleep(img === 'a' ? 120 : 5); return json(img === 'a' ? 'Alpha' : 'Beta'); } };
    const drop = await makeTiledDevice(inner, parts, { tileMs: 50, tileRetries: 0 }).readMenu('x');
    expect(parseMenuJson(drop).dishes.map((d) => d.name)).toEqual(['Beta']);
    const keep = await makeTiledDevice(inner, parts, { tileMs: 50, tileRetries: 0, late: { keep: true, graceMs: 200 } }).readMenu('x');
    expect(parseMenuJson(keep).dishes.map((d) => d.name)).toEqual(['Alpha', 'Beta']);
  });
});

describe('tiles=auto2', () => {
  const strips: ReadPart[] = [{ rect: { x: 0, y: 0, w: 10, h: 6 }, dataUrl: 's1' }, { rect: { x: 0, y: 4, w: 10, h: 6 }, dataUrl: 's2' }];
  const names = (n: number, p: string) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`);
  const json = (ns: string[]) => JSON.stringify({ language: 'en', dishes: ns.map((name) => ({ name, ingredients: [] })) });
  const make = (whole: string[] | Error, s1: string[], s2: string[]) => {
    const calls: string[] = [];
    const inner: DeviceEngine = { readMenu: async (img) => {
      calls.push(img);
      if (img === 'whole') { if (whole instanceof Error) throw whole; return json(whole); }
      return json(img === 's1' ? s1 : s2);
    } };
    return { inner, calls };
  };
  it('parses and plans: 2 strips along the longer side, whatever the size', () => {
    const c = parseReadConfig('?tiles=auto2');
    expect(c.tiles).toBe('auto2');
    expect(resolveGrid(c, 1000, 800)).toEqual({ cols: 2, rows: 1 });
    expect(resolveGrid(c, 800, 1000)).toEqual({ cols: 1, rows: 2 });
    expect(planTiles(800, 1000, c)).toHaveLength(2);
    expect(isBaseline(c)).toBe(false);
  });
  it('a menu with fewer than 15 dishes keeps the first read: one call', async () => {
    const m = make(names(14, 'W'), ['x'], ['y']);
    const out = await makeAdaptiveDevice(m.inner, strips).readMenu('whole');
    expect(parseMenuJson(out).dishes).toHaveLength(14);
    expect(m.calls).toEqual(['whole']);
  });
  it('15 or more dishes: the strips are read and merged, the first answer is not used', async () => {
    const m = make(names(15, 'W'), names(12, 'S'), names(12, 'T'));
    const seen: unknown[] = [];
    const out = await makeAdaptiveDevice(m.inner, strips, { onFirst: (i) => seen.push(i) }).readMenu('whole');
    expect(parseMenuJson(out).dishes.map((d) => d.name)).toEqual([...names(12, 'S'), ...names(12, 'T')]);
    expect(m.calls).toEqual(['whole', 's1', 's2']);
    expect(seen[0]).toMatchObject({ dishes: 15, strips: true });
  });
  it('no usable first answer: strips; all strips fail with a first answer: the first answer; nothing at all: an error', async () => {
    const a = make(new Error('timeout'), names(3, 'S'), names(3, 'T'));
    expect(parseMenuJson(await makeAdaptiveDevice(a.inner, strips, { tileRetries: 0 }).readMenu('whole')).dishes).toHaveLength(6);
    const inner: DeviceEngine = { readMenu: async (img) => { if (img === 'whole') return json(names(20, 'W')); throw new Error('strip failed'); } };
    expect(parseMenuJson(await makeAdaptiveDevice(inner, strips, { tileRetries: 0 }).readMenu('whole')).dishes).toHaveLength(20);
    const dead: DeviceEngine = { readMenu: async () => { throw new Error('dead'); } };
    await expect(makeAdaptiveDevice(dead, strips, { tileRetries: 0 }).readMenu('whole')).rejects.toThrow();
  });
  it('buildReader with local=1 cleans the merged answer; with the flags off it is the plain engine', async () => {
    const inner: DeviceEngine = { readMenu: async () => JSON.stringify({ language: 'en', dishes: [{ name: 'Starters', ingredients: [] }, { name: 'Pad Thai 12.50', ingredients: [] }] }) };
    expect(buildReader(inner, BUILD_9C_READ_CONFIG, [])).toBe(inner);
    const out = parseMenuJson(await buildReader(inner, parseReadConfig('?local=1'), []).readMenu('x'));
    expect(out.dishes.map((d) => d.name)).toEqual(['Pad Thai']);
  });
});

describe('one constant for the app defaults', () => {
  it('the defaults are OR12 C4 (chosen 2026-11-27 by OR12-CHOICE.md; held-out 53.7% vs 48.3%); undo = set APP_DEFAULT_FLAGS to an empty string', () => {
    expect(APP_DEFAULT_FLAGS).toBe('prompt=v2&schema=lite&maxpx=1920&late=keep&local=1&tiles=2');
    expect(DEFAULT_READ_CONFIG).toEqual(parseReadConfigOver(BUILD_9C_READ_CONFIG, 'prompt=v2&schema=lite&maxpx=1920&late=keep&local=1&tiles=2'));
    expect(DEFAULT_READ_CONFIG.tiles).toEqual({ cols: -2, rows: 0 });
    expect(isBaseline(DEFAULT_READ_CONFIG)).toBe(false);
    expect(isBaseline(BUILD_9C_READ_CONFIG)).toBe(true);
  });
  it('flags set over the defaults; a string of flags as the constant would give the chosen config', () => {
    const c = parseReadConfigOver(BUILD_9C_READ_CONFIG, 'prompt=v2&schema=lite&maxpx=1920&late=keep&local=1&tiles=auto2');
    expect(c).toMatchObject({ prompt: 'v2', schema: 'lite', maxpx: 1920, late: 'keep', local: true, tiles: 'auto2' });
    expect(describeReadConfig(c)).toContain('late=keep');
    expect(describeReadConfig(c)).toContain('local=1');
    expect(parseReadConfig('?late=keep&latems=5000')).toMatchObject({ late: 'keep', lateMs: 5000 });
    expect(parseReadConfig('?late=zz').late).toBe('drop');
  });
  it('the app page takes the constant, never the address, in the published build', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/const READ = import\.meta\.env\.DEV && .*\? parseReadConfig\(location\.search\) : DEFAULT_READ_CONFIG;/);
  });
});
