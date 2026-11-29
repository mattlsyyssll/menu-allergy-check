// OR4: reading settings, tiling, merge and de-duplication, per-part timeout, privacy of the new read variants.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { autoLevels, DEFAULT_READ_CONFIG, BUILD_9C_READ_CONFIG, describeReadConfig, fitSize, isBaseline, makeTiledDevice, mergeTiles, menuToJson, parseReadConfig, planTiles, resolveGrid, sameDish, type ReadPart, type Rect } from '../src/reading';
import { parseMenuJson, type MenuDish } from '../src/core/core';
import { runCheck, type DeviceEngine } from '../src/pipeline';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));
const cfg = (q: string) => parseReadConfig(q);
const dish = (name: string, ing: string[] = []): MenuDish => ({ name, ingredients: ing });
const part = (rect: Rect, names: string[], language = 'en') => ({ rect, menu: { language, dishes: names.map((n) => dish(n)) } });
const json = (names: string[], language = 'en') => JSON.stringify({ language, dishes: names.map((name) => ({ name, nameEnglish: name, ingredients: [] })) });

describe('flags', () => {
  it('no flags = build 9c', () => {
    const c = cfg('');
    expect(c).toEqual(BUILD_9C_READ_CONFIG);
    expect(isBaseline(c)).toBe(true);
    expect(describeReadConfig(c)).toContain('maxpx=1280 tiles=1x1');
  });
  it('reads every flag', () => {
    const c = cfg('?maxpx=2048&tiles=2x2&overlap=0.2&contrast=1&prompt=v2&schema=lite&tilems=60000&tileretries=0');
    expect(c).toMatchObject({ maxpx: 2048, tiles: { cols: 2, rows: 2 }, overlap: 0.2, contrast: true, prompt: 'v2', schema: 'lite', tileMs: 60000, tileRetries: 0 });
    expect(isBaseline(c)).toBe(false);
  });
  it('bad values fall back to the default or are clamped', () => {
    const c = cfg('?maxpx=abc&tiles=zz&overlap=9&prompt=x&schema=y&tilems=1&tileretries=-5');
    expect(c).toMatchObject({ maxpx: 1280, tiles: { cols: 1, rows: 1 }, overlap: 0.5, prompt: 'base', schema: 'full', tileMs: 5000, tileRetries: 0 });
    expect(cfg('?maxpx=99999').maxpx).toBe(4096);
  });
  it('tiles=N means N strips along the longer side; auto splits only a photo longer than 1.3 x maxpx', () => {
    const c = cfg('?tiles=2');
    expect(resolveGrid(c, 1920, 1440)).toEqual({ cols: 2, rows: 1 });
    expect(resolveGrid(c, 1920, 2560)).toEqual({ cols: 1, rows: 2 });
    const a = cfg('?tiles=auto');
    expect(resolveGrid(a, 1600, 1200)).toEqual({ cols: 1, rows: 1 });
    expect(resolveGrid(a, 1920, 1440)).toEqual({ cols: 2, rows: 1 });
    expect(resolveGrid(a, 1200, 2560)).toEqual({ cols: 1, rows: 2 });
    expect(isBaseline(a)).toBe(false);
  });
  it('maxpx=1280 with 1x1 is baseline; maxpx alone is not', () => {
    expect(isBaseline(cfg('?maxpx=1280&tiles=1'))).toBe(true);
    expect(isBaseline(cfg('?maxpx=1600'))).toBe(false);
  });
});

describe('tiling', () => {
  it('2 strips of a tall photo: cover everything, overlap 15% of a cell, in reading order, integers', () => {
    const r = planTiles(1920, 2560, cfg('?tiles=2'));
    expect(r).toHaveLength(2);
    expect(r[0]).toEqual({ x: 0, y: 0, w: 1920, h: Math.round(1280 + 0.075 * 1280) });
    expect(r[1].y).toBe(Math.round(1280 - 0.075 * 1280));
    expect(r[1].y + r[1].h).toBe(2560);
    expect(r[0].y + r[0].h - r[1].y).toBe(Math.round(0.15 * 1280)); // shared band
    for (const t of r) for (const v of Object.values(t)) expect(Number.isInteger(v)).toBe(true);
  });
  it('2x2 gives 4 parts, row by row, that together cover the photo', () => {
    const r = planTiles(1000, 800, cfg('?tiles=2x2&overlap=0.2'));
    expect(r).toHaveLength(4);
    expect(r[0].x).toBe(0); expect(r[1].x).toBeLessThan(500); expect(r[2].y).toBeLessThan(400);
    const cover = new Set<string>();
    for (let x = 0; x < 1000; x += 10) for (let y = 0; y < 800; y += 10) if (r.some((t) => x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h)) cover.add(`${x},${y}`);
    expect(cover.size).toBe(100 * 80);
  });
  it('1x1 is the whole photo; zero overlap cuts cleanly', () => {
    expect(planTiles(500, 300, cfg(''))).toEqual([{ x: 0, y: 0, w: 500, h: 300 }]);
    const r = planTiles(1000, 400, cfg('?tiles=2&overlap=0'));
    expect(r).toEqual([{ x: 0, y: 0, w: 500, h: 400 }, { x: 500, y: 0, w: 500, h: 400 }]);
  });
  it('fitSize shrinks the longer side to maxpx and never enlarges', () => {
    expect(fitSize(1920, 1100, 1280)).toEqual({ w: 1280, h: 733 });
    expect(fitSize(600, 400, 1280)).toEqual({ w: 600, h: 400 });
  });
  it('tiles raise the pixels per text line: a 1920x2560 photo in 2 parts is read at 1280 wide, not 960', () => {
    const t = planTiles(1920, 2560, cfg('?tiles=2'))[0];
    expect(fitSize(t.w, t.h, 1280).w / t.w).toBeCloseTo(0.667, 2);
    expect(fitSize(1920, 2560, 1280).w / 1920).toBeCloseTo(0.5, 2);
  });
});

describe('contrast stretch', () => {
  it('stretches a grey range to the full range', () => {
    const px = new Uint8ClampedArray(4 * 100);
    for (let i = 0; i < 100; i++) { const v = i < 50 ? 100 : 160; px.set([v, v, v, 255], i * 4); }
    expect(autoLevels(px)).toBe(true);
    expect(px[0]).toBe(0);
    expect(px[4 * 99]).toBe(255);
    expect(px[3]).toBe(255); // alpha untouched
  });
  it('leaves a flat or already full-range image alone', () => {
    const flat = new Uint8ClampedArray(4 * 10).fill(120);
    expect(autoLevels(flat)).toBe(false);
    const full = new Uint8ClampedArray(4 * 100);
    for (let i = 0; i < 100; i++) { const v = i < 50 ? 0 : 255; full.set([v, v, v, 255], i * 4); }
    expect(autoLevels(full)).toBe(false);
  });
});

describe('merge and de-duplication', () => {
  const top: Rect = { x: 0, y: 0, w: 100, h: 55 }, bottom: Rect = { x: 0, y: 45, w: 100, h: 55 };
  it('same dish at the seam is kept once', () => {
    const m = mergeTiles([part(top, ['Soup', 'Pad Thai', 'Green Curry']), part(bottom, ['Green Curry', 'Fried Rice', 'Satay'])]);
    expect(m.dishes.map((d) => d.name)).toEqual(['Soup', 'Pad Thai', 'Green Curry', 'Fried Rice', 'Satay']);
    expect(m.dropped).toBe(1);
  });
  it('accents, case, punctuation do not matter; the longer (uncut) name is kept', () => {
    const m = mergeTiles([part(top, ['Entree', 'Lasagnes au']), part(bottom, ['LASAGNES AU FOUR', 'Tiramisu'])]);
    expect(m.dishes.map((d) => d.name)).toEqual(['Entree', 'LASAGNES AU FOUR', 'Tiramisu']);
    expect(sameDish('Crème brûlée', 'creme brulee', false)).toBe(true);
  });
  it('the same name far from the seam is a different dish and stays', () => {
    const first = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'Sausage Roll'];
    const second = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'Sausage Roll'];
    // "Sausage Roll" is the LAST dish of the second part: not in the first part's last 35% before the seam? it is in the first part's window, but the second part's window is its FIRST dishes
    const m = mergeTiles([part(top, ['Sausage Roll', ...first.slice(0, 9)]), part(bottom, second)]);
    expect(m.dishes.filter((d) => d.name === 'Sausage Roll')).toHaveLength(2);
    expect(m.dropped).toBe(0);
  });
  it('repeated names inside one part, and in parts that do not overlap, are kept as read', () => {
    const left: Rect = { x: 0, y: 0, w: 40, h: 100 }, right: Rect = { x: 60, y: 0, w: 40, h: 100 };
    const m = mergeTiles([part(left, ['Rice', 'Rice']), part(right, ['Rice'])]);
    expect(m.dishes).toHaveLength(3);
  });
  it('side-by-side parts that overlap compare all dishes (a column seam has no line order)', () => {
    const l: Rect = { x: 0, y: 0, w: 55, h: 100 }, r: Rect = { x: 45, y: 0, w: 55, h: 100 };
    const m = mergeTiles([part(l, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'Mango Sticky Rice']), part(r, ['Mango Sticky Rice', 'X'])]);
    expect(m.dishes.filter((d) => d.name === 'Mango Sticky Rice')).toHaveLength(1);
  });
  it('a short word inside a longer different dish is not a duplicate; distinct dishes survive', () => {
    expect(sameDish('Rice', 'Fried Rice with egg', true)).toBe(false);
    expect(sameDish('Sausage & Chips', '2 Sausage & Chips', true)).toBe(true); // at a seam only; far from it the window rule keeps both
    const m = mergeTiles([part(top, ['Cannelloni', 'Mousse au chocolat']), part(bottom, ['Panna cotta', 'Glaces artisanales'])]);
    expect(m.dishes).toHaveLength(4);
  });
  it('keeps printed ingredients and the language with most dishes', () => {
    const a = { rect: top, menu: { language: 'fr', dishes: [dish('Salade', ['feta'])] } };
    const b = { rect: bottom, menu: { language: 'en', dishes: [dish('Soup'), dish('Cake'), dish('Salade')] } };
    const m = mergeTiles([a, b]);
    expect(m.language).toBe('en');
    expect(m.dishes.find((d) => d.name === 'Salade')?.ingredients).toEqual(['feta']);
  });
  it('menuToJson gives a reply the pipeline parses back to the same dishes', () => {
    const m = mergeTiles([part(top, ['A', 'B']), part(bottom, ['C'])]);
    const back = parseMenuJson(menuToJson(m));
    expect(back.dishes.map((d) => d.name)).toEqual(['A', 'B', 'C']);
  });
});

describe('reading in parts (device engine with per-part timeout)', () => {
  const parts: ReadPart[] = [
    { rect: { x: 0, y: 0, w: 100, h: 55 }, dataUrl: 'data:image/jpeg;base64,AAAA' },
    { rect: { x: 0, y: 45, w: 100, h: 55 }, dataUrl: 'data:image/jpeg;base64,BBBB' },
    { rect: { x: 0, y: 90, w: 100, h: 55 }, dataUrl: 'data:image/jpeg;base64,CCCC' },
  ];
  const answers: Record<string, string> = { AAAA: json(['One', 'Two', 'Three']), BBBB: json(['Three', 'Four']), CCCC: json(['Five']) };
  const key = (u: string) => u.split(',')[1];

  it('reads each part once, in order, and returns one merged answer', async () => {
    const seen: string[] = [];
    const inner: DeviceEngine = { async readMenu(u) { seen.push(key(u)); return answers[key(u)]; } };
    const tiles: number[] = [];
    const dev = makeTiledDevice(inner, parts, { onTile: (t) => tiles.push(t.dishes) });
    const text = await dev.readMenu('ignored');
    expect(seen).toEqual(['AAAA', 'BBBB', 'CCCC']);
    expect(parseMenuJson(text).dishes.map((d) => d.name)).toEqual(['One', 'Two', 'Three', 'Four', 'Five']);
    expect(tiles).toEqual([3, 2, 1]);
  });
  it('a part that never answers times out on its own, is retried, then skipped and reported; the others still count', async () => {
    let bCalls = 0;
    const inner: DeviceEngine = { async readMenu(u) { if (key(u) === 'BBBB') { bCalls++; return new Promise<string>(() => {}); } return answers[key(u)]; } };
    const notes: string[] = [];
    const logs: { error?: string; attempts: { kind: string }[] }[] = [];
    const dev = makeTiledDevice(inner, parts, { tileMs: 30, tileRetries: 1, onTile: (t) => logs.push(t) });
    const text = await dev.readMenu('x', undefined, { note: (m) => notes.push(m) });
    expect(bCalls).toBe(2);
    expect(parseMenuJson(text).dishes.map((d) => d.name)).toEqual(['One', 'Two', 'Three', 'Five']);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/Part 2 of 3/);
    expect(logs[1].error).toMatch(/timed out/);
    expect(logs[1].attempts.map((a) => a.kind)).toEqual(['timeout', 'timeout']);
  });
  it('a first failure that the retry fixes loses nothing', async () => {
    let n = 0;
    const inner: DeviceEngine = { async readMenu(u) { if (key(u) === 'AAAA' && n++ === 0) throw new Error('boom'); return answers[key(u)]; } };
    const notes: string[] = [];
    const text = await makeTiledDevice(inner, parts, { tileRetries: 1 }).readMenu('x', undefined, { note: (m) => notes.push(m) });
    expect(parseMenuJson(text).dishes).toHaveLength(5);
    expect(notes).toEqual([]);
  });
  it('a reply that is not a menu counts as a failed attempt; all parts failing throws', async () => {
    const inner: DeviceEngine = { async readMenu() { return 'not json at all'; } };
    await expect(makeTiledDevice(inner, parts, { tileRetries: 0 }).readMenu('x')).rejects.toThrow();
  });
  it('previews: onPartial gets the merged dishes after each part', async () => {
    const inner: DeviceEngine = { async readMenu(u) { return answers[key(u)]; } };
    const seen: number[] = [];
    await makeTiledDevice(inner, parts).readMenu('x', (t) => seen.push(parseMenuJson(t).dishes.length));
    expect(seen).toEqual([3, 4, 5]);
  });
  it('one part (or none) is the plain single read of the given photo', async () => {
    const calls: string[] = [];
    const inner: DeviceEngine = { async readMenu(u) { calls.push(u); return json(['Solo']); } };
    await makeTiledDevice(inner, []).readMenu('data:image/jpeg;base64,WHOLE');
    expect(calls).toEqual(['data:image/jpeg;base64,WHOLE']);
  });
  it('inside the pipeline: a skipped part becomes a visible warning, the merged dishes are checked, no cloud call is made for the photo', async () => {
    const inner: DeviceEngine = { async readMenu(u) { if (key(u) === 'CCCC') throw new Error('gone'); return answers[key(u)]; } };
    const dev = makeTiledDevice(inner, parts, { tileRetries: 0 });
    const s = await runCheck({ imageDataUrl: 'data:image/jpeg;base64,AAAA', list: { allergens: ['peanut'], custom: [] }, device: dev, deviceTimeoutMs: 5000, deviceRetries: 0 });
    expect(s.stage).toBe('done');
    expect(s.dishes.map((d) => d.dish.name)).toEqual(['One', 'Two', 'Three', 'Four']);
    expect(s.warnings.join(' ')).toMatch(/Part 3 of 3/);
  });
});

// ---- privacy: the new read variants never send a photo to the cloud ----
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
describe('read variants and the cloud', () => {
  let fetchCalls: string[]; let deviceCalls = 0; const prompts: string[] = [];
  beforeEach(() => {
    fetchCalls = []; deviceCalls = 0; prompts.length = 0; vi.resetModules();
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'fake-key'); vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'fake-project'); vi.stubEnv('VITE_FIREBASE_APP_ID', '1:0:web:fake');
    vi.stubGlobal('self', globalThis);
    const realFetch = globalThis.fetch;
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
    vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: unknown) => {
      if (String(url).startsWith('data:')) return realFetch(url as string, init as RequestInit);
      fetchCalls.push(String(url));
      return new Response('{}', { status: 200 });
    }));
  });
  afterEach(() => { delete (globalThis as any).LanguageModel; vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  const variants = [{ prompt: 'v2', schema: 'full' }, { prompt: 'base', schema: 'lite' }, { prompt: 'v2', schema: 'lite' }] as const;
  it.each(variants)('Nano absent, variant %o: zero cloud calls, zero device calls', async (v) => {
    delete (globalThis as any).LanguageModel;
    const { deviceEngineFor } = await import('../src/ai');
    await expect(deviceEngineFor(v).readMenu(PHOTO)).rejects.toThrow(/Gemini Nano|built-in model/i);
    expect(fetchCalls).toEqual([]); expect(deviceCalls).toBe(0);
  });
  it.each(variants)('Nano available, variant %o: the photo is read on the device with the variant prompt; zero cloud calls', async (v) => {
    (globalThis as any).LanguageModel = {
      availability: async () => 'available',
      create: async () => ({ prompt: async (p: unknown) => { deviceCalls++; prompts.push(JSON.stringify(p)); return json(['Pad Thai']); }, promptStreaming: () => new ReadableStream(), destroy() {} }),
    };
    const { deviceEngineFor } = await import('../src/ai');
    const out = await deviceEngineFor(v).readMenu(PHOTO);
    expect(JSON.parse(out).dishes[0].name).toBe('Pad Thai');
    expect(deviceCalls).toBe(1);
    expect(fetchCalls).toEqual([]);
    expect(prompts.join('')).toContain(v.prompt === 'v2' || v.schema === 'lite' ? 'dish title only' : 'exactly as printed, in the original language and script. ');
  });
});

describe('fresh held-out real set (keys written before any run)', () => {
  it('has 10 menus H01-H10, licences named, keys and photos match KEYS-HASHES.txt', async () => {
    const fs = await import('node:fs'); const path = await import('node:path'); const crypto = await import('node:crypto');
    const dir = path.resolve(__dirname, '../../kit/real-photos-heldout');
    const keys = JSON.parse(fs.readFileSync(path.join(dir, 'keys.json'), 'utf8')).menus as Record<string, { source: { author: string; licence: string; page: string }; dishes: unknown[] }>;
    expect(Object.keys(keys)).toEqual(Array.from({ length: 10 }, (_, i) => `H${String(i + 1).padStart(2, '0')}`));
    for (const m of Object.values(keys)) { expect(m.source.author.length).toBeGreaterThan(1); expect(m.source.licence).toMatch(/^CC/); expect(m.source.page).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/); expect(m.dishes.length).toBeGreaterThan(3); }
    const lines = fs.readFileSync(path.join(dir, 'KEYS-HASHES.txt'), 'utf8').split('\n').filter((l) => /^[0-9a-f]{64} /.test(l));
    expect(lines).toHaveLength(11);
    for (const l of lines) { const [h, f] = [l.slice(0, 64), l.slice(66)]; expect(crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex')).toBe(h); }
    const rIds = Object.keys(JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../kit/real-photos/keys.json'), 'utf8')).menus);
    const rPages = new Set(rIds.map((id) => JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../kit/real-photos/keys.json'), 'utf8')).menus[id].source.page));
    for (const m of Object.values(keys)) expect(rPages.has(m.source.page)).toBe(false);
  });
});
