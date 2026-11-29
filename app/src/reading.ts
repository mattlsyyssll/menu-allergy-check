// Reading settings for a menu photo (OR4, 2026-11-25). Everything here is pure (no canvas, no model), so it is unit-tested.
//
// Why: build 9c shrinks every photo to 1280 px on its long side and reads it in ONE device call. On 14 real photos that read
// 41.4% of the dish names (about 99% on synthetic menus). Real photos are larger, with smaller print, columns and clutter.
// The settings below are switched by address flags (runner page /run.html and, in the test copy only, the app page):
//
//   &maxpx=2048        longest side of what the model gets (default 1280). Each tile is shrunk to this, not the whole photo.
//   &tiles=2           split into 2 parts along the longer side; 2x2 = 2 columns by 2 rows; auto = 2 parts when the photo
//                      is more than 1.3 times maxpx on its long side, else 1. Default 1 (no split).
//   &overlap=0.15      share of a part that overlaps its neighbour (default 0.15), so a dish on a seam is seen whole once.
//   &contrast=1        stretch the brightness range of each part (chalkboards, glare, grey photos). Default 0.
//   &prompt=v2         read prompt v2: dish title only (not the description), keep Traditional characters, no repeats. Default base.
//   &schema=lite       reply without ingredient lists (shorter reply, faster). Reading-rate test only: printed ingredients are lost.
//   &tilems=60000      time allowed for ONE part, per attempt (default 90000). A part gets one retry (&tileretries=1).
//
// OR12 flags (all default off):
//   &late=keep         an answer that arrives after its time is kept while the whole read's budget lasts (default drop).
//   &latems=120000     extra time after the last attempt for late answers (default 120000).
//   &local=1           the local text step after the read (src/localStep.ts): split a title fused with its description, remove a
//                      price from a name, drop repeats and heading-shaped lines.
//   &tiles=auto2       read the photo once; a menu with 15 or more dishes (or no answer in time) is read again as 2 strips along
//                      the longer side and the strips' answer is used. A shorter menu keeps the first read (no extra call).
//
// With no flags the behaviour is exactly build 9c. The app's own defaults are the one constant APP_DEFAULT_FLAGS below.

import { parseMenuJson, type MenuDish, type ReadMenu } from './core/core';
import { withTimeoutRetry, type AttemptEvent, type DeviceEngine, type LateOptions } from './pipeline';
import { localClean, type LocalStats } from './localStep';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Grid { cols: number; rows: number }
export type TilesSetting = Grid | 'auto' | 'auto2';
export interface ReadConfig {
  maxpx: number;
  tiles: TilesSetting;
  overlap: number;
  contrast: boolean;
  prompt: 'base' | 'v2';
  schema: 'full' | 'lite';
  tileMs: number;
  tileRetries: number;
  /** OR12: keep a late answer (see withTimeoutRetry). */
  late: 'drop' | 'keep';
  lateMs: number;
  /** OR12: the local text step. */
  local: boolean;
}

/** Build 9c: one part, 1280 px, base prompt, full schema, late answers dropped, no local step. A test keeps this literal. */
export const BUILD_9C_READ_CONFIG: ReadConfig = { maxpx: 1280, tiles: { cols: 1, rows: 1 }, overlap: 0.15, contrast: false, prompt: 'base', schema: 'full', tileMs: 90_000, tileRetries: 1, late: 'drop', lateMs: 120_000, local: false };

/**
 * THE ONE CONSTANT (OR12). The app's reading defaults, as address flags in one string. '' = build 9c (today's build).
 * To make a measured variant the default, set this string to its flags, for example 'prompt=v2&schema=lite&maxpx=1920&late=keep&local=1',
 * then `npm run build`. A test (tests/or12-defaults.test.ts) shows that '' equals BUILD_9C_READ_CONFIG.
 */
export const APP_DEFAULT_FLAGS = 'prompt=v2&schema=lite&maxpx=1920&late=keep&local=1&tiles=2';

const num = (v: string | null, lo: number, hi: number, d: number) => {
  if (v === null || v.trim() === '') return d;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

/** Settings from an address query string over a base config (e.g. "?maxpx=2048&tiles=2"). Unknown or bad values keep the base value. */
export function parseReadConfigOver(base: ReadConfig, search: string): ReadConfig {
  const p = new URLSearchParams(search);
  const c: ReadConfig = { ...base, tiles: typeof base.tiles === 'object' ? { ...base.tiles } : base.tiles };
  c.maxpx = Math.round(num(p.get('maxpx'), 400, 4096, c.maxpx));
  c.overlap = num(p.get('overlap'), 0, 0.5, c.overlap);
  if (p.has('contrast')) c.contrast = p.get('contrast') === '1';
  if (p.has('prompt')) c.prompt = p.get('prompt') === 'v2' ? 'v2' : 'base';
  if (p.has('schema')) c.schema = p.get('schema') === 'lite' ? 'lite' : 'full';
  if (p.has('late')) c.late = p.get('late') === 'keep' ? 'keep' : 'drop';
  if (p.has('local')) c.local = p.get('local') === '1';
  c.lateMs = Math.round(num(p.get('latems'), 0, 600_000, c.lateMs));
  c.tileMs = Math.round(num(p.get('tilems'), 5_000, 300_000, c.tileMs));
  c.tileRetries = Math.round(num(p.get('tileretries'), 0, 3, c.tileRetries));
  const t = (p.get('tiles') ?? '').trim().toLowerCase();
  if (t === 'auto') c.tiles = 'auto';
  else if (t === 'auto2') c.tiles = 'auto2';
  else if (/^\d+x\d+$/.test(t)) {
    const [a, b] = t.split('x').map(Number);
    c.tiles = { cols: Math.min(4, Math.max(1, a)), rows: Math.min(4, Math.max(1, b)) };
  } else if (/^\d+$/.test(t)) c.tiles = { cols: -Math.min(6, Math.max(1, Number(t))), rows: 0 }; // negative cols = "N strips along the longer side", resolved by the photo shape
  return c;
}

/** The app's defaults: build 9c with APP_DEFAULT_FLAGS on top. */
export const DEFAULT_READ_CONFIG: ReadConfig = parseReadConfigOver(BUILD_9C_READ_CONFIG, APP_DEFAULT_FLAGS);

/** Settings from an address query string over build 9c (run records stay comparable: no flags = build 9c). The app itself uses DEFAULT_READ_CONFIG. */
export function parseReadConfig(search: string): ReadConfig { return parseReadConfigOver(BUILD_9C_READ_CONFIG, search); }

/** A short, exact description of the settings, written into every run file. */
export function describeReadConfig(c: ReadConfig): string {
  const t = c.tiles === 'auto' || c.tiles === 'auto2' ? c.tiles : c.tiles.rows === 0 ? `${-c.tiles.cols} strips along the longer side` : `${c.tiles.cols}x${c.tiles.rows}`;
  return `maxpx=${c.maxpx} tiles=${t} overlap=${c.overlap} contrast=${c.contrast ? 1 : 0} prompt=${c.prompt} schema=${c.schema} tilems=${c.tileMs} tileretries=${c.tileRetries} late=${c.late} latems=${c.lateMs} local=${c.local ? 1 : 0}`;
}

/** True when the settings equal build 9c (one part, 1280 px, base prompt, full schema). */
export function isBaseline(c: ReadConfig): boolean {
  const g = resolveGrid(c, 1920, 1080);
  return c.maxpx === 1280 && g.cols === 1 && g.rows === 1 && !c.contrast && c.prompt === 'base' && c.schema === 'full' && c.tiles !== 'auto' && c.tiles !== 'auto2';
}

/** Columns and rows for a photo of this size. */
export function resolveGrid(c: ReadConfig, w: number, h: number): Grid {
  if (c.tiles === 'auto2') return w >= h ? { cols: 2, rows: 1 } : { cols: 1, rows: 2 };
  if (c.tiles === 'auto') {
    const long = Math.max(w, h);
    if (long <= c.maxpx * 1.3) return { cols: 1, rows: 1 };
    return w >= h ? { cols: 2, rows: 1 } : { cols: 1, rows: 2 };
  }
  if (c.tiles.rows === 0) {
    const n = -c.tiles.cols;
    return w >= h ? { cols: n, rows: 1 } : { cols: 1, rows: n };
  }
  return c.tiles;
}

/** Parts of a w x h photo in reading order (left to right, then top to bottom). Neighbours share `overlap` of a cell. Integer pixels. */
export function planTiles(w: number, h: number, c: ReadConfig): Rect[] {
  const { cols, rows } = resolveGrid(c, w, h);
  const cw = w / cols, ch = h / rows;
  const ox = (c.overlap * cw) / 2, oy = (c.overlap * ch) / 2;
  const out: Rect[] = [];
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const x0 = Math.max(0, Math.round(q * cw - (q > 0 ? ox : 0)));
    const x1 = Math.min(w, Math.round((q + 1) * cw + (q < cols - 1 ? ox : 0)));
    const y0 = Math.max(0, Math.round(r * ch - (r > 0 ? oy : 0)));
    const y1 = Math.min(h, Math.round((r + 1) * ch + (r < rows - 1 ? oy : 0)));
    out.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  }
  return out;
}

/** Output size of a part: its longer side at most `maxpx`, never enlarged. */
export function fitSize(w: number, h: number, maxpx: number): { w: number; h: number } {
  const s = Math.min(1, maxpx / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

/**
 * Stretch the brightness range (RGBA bytes, in place): the 1st and 99th percentile of luminance become 0 and 255.
 * A flat or already full-range image is left alone. Returns true when it changed the pixels.
 */
export function autoLevels(rgba: Uint8ClampedArray | Uint8Array): boolean {
  const hist = new Uint32Array(256);
  let n = 0;
  for (let i = 0; i < rgba.length; i += 4) { hist[Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2])]++; n++; }
  if (!n) return false;
  const at = (q: number) => { let a = 0; for (let v = 0; v < 256; v++) { a += hist[v]; if (a >= q * n) return v; } return 255; };
  const lo = at(0.01), hi = at(0.99);
  if (hi - lo < 24 || (lo <= 2 && hi >= 253)) return false;
  const k = 255 / (hi - lo);
  for (let i = 0; i < rgba.length; i += 4) for (let j = 0; j < 3; j++) rgba[i + j] = (rgba[i + j] - lo) * k;
  return true;
}

// ---------- merge of the parts ----------

const norm = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
function lev(a: string, b: string): number {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
const hasCjk = (s: string) => /[぀-ヿ㐀-鿿가-힯]/.test(s);

/** Same dish seen twice at a seam: equal after normalising, a near copy (ratio 0.85), or a cut-off name inside the full name. */
export function sameDish(a: string, b: string, allowCut: boolean): boolean {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const long = Math.max(x.length, y.length), short = Math.min(x.length, y.length);
  if (1 - lev(x, y) / long >= 0.85) return true;
  const minLen = hasCjk(x + y) ? 3 : 5;
  return allowCut && short >= minLen && short / long >= 0.6 && (x.includes(y) || y.includes(x));
}

export interface TilePart { rect: Rect; menu: ReadMenu }
export interface Merged { language: string; dishes: MenuDish[]; dropped: number }

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Vertical neighbours (same columns, different rows) share a seam where dishes sit at the end of one part and the start of the next. */
const vertical = (a: Rect, b: Rect) => Math.abs(a.x - b.x) < Math.min(a.w, b.w) * 0.5;

/**
 * Merge the dishes of several parts of one photo, in part order. A dish of a later part is dropped when it is the same dish as one
 * of an EARLIER part that overlaps it. For vertical neighbours only the last dishes of the earlier part and the first dishes of
 * the later one are compared (the seam); the same name far from the seam is a different dish. The longer name (more text) is kept.
 * Repeated names inside one part, or in parts that do not overlap, are kept as read.
 */
export function mergeTiles(parts: TilePart[]): Merged {
  const out: { dish: MenuDish; part: number; idx: number }[] = [];
  let dropped = 0;
  parts.forEach((p, pi) => {
    const n = p.menu.dishes.length;
    p.menu.dishes.forEach((d, di) => {
      let dup = -1;
      for (let k = 0; k < out.length && dup < 0; k++) {
        const o = out[k];
        if (o.part === pi || !overlaps(parts[o.part].rect, p.rect)) continue;
        const vert = vertical(parts[o.part].rect, p.rect);
        if (vert) {
          const win = (len: number) => Math.max(3, Math.ceil(len * 0.35));
          const oLen = parts[o.part].menu.dishes.length;
          if (!(o.idx >= oLen - win(oLen) && di < win(n))) continue;
        }
        if (sameDish(o.dish.name, d.name, true)) dup = k;
      }
      if (dup >= 0) {
        dropped++;
        const o = out[dup];
        const better = d.name.length > o.dish.name.length || (d.ingredients.length > o.dish.ingredients.length && d.name.length >= o.dish.name.length * 0.9);
        if (better) out[dup] = { dish: d, part: o.part, idx: o.idx };
        else if (!o.dish.ingredients.length && d.ingredients.length) out[dup] = { dish: { ...o.dish, ingredients: d.ingredients, ingredientsEnglish: d.ingredientsEnglish }, part: o.part, idx: o.idx };
        return;
      }
      out.push({ dish: d, part: pi, idx: di });
    });
  });
  const votes = new Map<string, number>();
  for (const p of parts) if (p.menu.language) votes.set(p.menu.language, (votes.get(p.menu.language) ?? 0) + p.menu.dishes.length);
  const language = [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  return { language, dishes: out.map((o) => o.dish), dropped };
}

/** The same JSON shape the device model returns, so the pipeline reads a merged result like a single read. */
export function menuToJson(m: { language: string; dishes: MenuDish[] }): string {
  return JSON.stringify({
    language: m.language,
    dishes: m.dishes.map((d) => ({
      name: d.name, nameEnglish: d.nameEnglish ?? d.name,
      ingredients: d.ingredients.map((t, i) => ({ text: t, english: d.ingredientsEnglish?.[i] || t })),
    })),
  });
}

// ---------- reading the parts ----------

export interface ReadPart { rect: Rect; dataUrl: string }
export interface TileLog { index: number; rect: Rect; seconds: number; dishes: number; text?: string; error?: string; attempts: AttemptEvent[] }
export interface TiledOptions {
  tileMs?: number;
  tileRetries?: number;
  /** Called after each part (answer or failure). The batch runner stores it. */
  onTile?: (t: TileLog) => void;
  /** OR12: keep a part's answer that arrives after its time (flag late=keep). */
  late?: LateOptions;
}

/**
 * A device engine that reads each part of a photo with its own timeout and retry and returns ONE merged answer.
 * The photo argument of readMenu is ignored when there are several parts. A part that fails twice is skipped and reported through
 * `opts.note` (the pipeline shows it as a warning: dishes from that part are missing). All parts failing throws.
 * Privacy: only the injected device engine ever sees a part, and that engine refuses to run without Gemini Nano (requireNano).
 */
export function makeTiledDevice(inner: DeviceEngine, parts: ReadPart[], o: TiledOptions = {}): DeviceEngine {
  const tileMs = o.tileMs ?? DEFAULT_READ_CONFIG.tileMs;
  const retries = o.tileRetries ?? DEFAULT_READ_CONFIG.tileRetries;
  return {
    async readMenu(imageDataUrl, onPartial, opts) {
      if (parts.length <= 1) return inner.readMenu(parts[0]?.dataUrl ?? imageDataUrl, onPartial, opts);
      const done: TilePart[] = [];
      const failed: number[] = [];
      let lastError: Error | undefined;
      for (let i = 0; i < parts.length; i++) {
        const events: AttemptEvent[] = [];
        const t0 = Date.now();
        try {
          const text = await withTimeoutRetry('device', async () => {
            const raw = await inner.readMenu(parts[i].dataUrl, undefined, opts);
            parseMenuJson(raw); // a reply that is not a menu counts as a failed attempt
            return raw;
          }, tileMs, retries, events, o.late);
          const menu = parseMenuJson(text);
          done.push({ rect: parts[i].rect, menu });
          o.onTile?.({ index: i, rect: parts[i].rect, seconds: (Date.now() - t0) / 1000, dishes: menu.dishes.length, text, attempts: events });
          if (onPartial) { const m = mergeTiles(done); onPartial(menuToJson(m)); }
        } catch (e) {
          lastError = e as Error;
          failed.push(i);
          o.onTile?.({ index: i, rect: parts[i].rect, seconds: (Date.now() - t0) / 1000, dishes: 0, error: (e as Error).message, attempts: events });
        }
      }
      if (!done.length) throw lastError ?? new Error('No part of the photo could be read');
      if (failed.length) opts?.note?.(`Part ${failed.map((i) => i + 1).join(', ')} of ${parts.length} of the photo could not be read in time, so dishes in that part of the photo are missing. Check the menu again or take a closer photo of that part.`);
      return menuToJson(mergeTiles(done));
    },
  };
}

// ---------- OR12: adaptive parts (tiles=auto2) and the local text step (local=1) ----------

export interface AdaptiveOptions extends TiledOptions {
  /** A first read with this many dishes or more is read again in strips (default 15). */
  longMenuDishes?: number;
  /** Called once with what the first read showed: its dish count (undefined = no usable answer) and whether strips follow. */
  onFirst?: (info: { dishes: number | undefined; strips: boolean; seconds: number; error?: string }) => void;
}

/**
 * tiles=auto2. Read the whole photo once (the same call as build 9c, with its own time limit and no retry). A menu with fewer than
 * `longMenuDishes` dishes keeps that answer: no extra call. A menu with that many dishes or more, or a first read that gave no
 * answer in time, is read again as the strips and the strips' merged answer is used; if every strip fails the first answer is kept
 * (when there is one). Chosen over a separate quick pass because a quick pass costs one more call on EVERY menu; this costs one more
 * call only on long menus, which are the ones the strips help (OR4-DIAGNOSIS: 56 of 77 unread dishes sit in three long menus).
 */
export function makeAdaptiveDevice(inner: DeviceEngine, strips: ReadPart[], o: AdaptiveOptions = {}): DeviceEngine {
  const limit = o.longMenuDishes ?? 15;
  const tileMs = o.tileMs ?? DEFAULT_READ_CONFIG.tileMs;
  return {
    async readMenu(imageDataUrl, onPartial, opts) {
      if (strips.length < 2) return inner.readMenu(imageDataUrl, onPartial, opts);
      const events: AttemptEvent[] = [];
      const t0 = Date.now();
      let first: string | undefined;
      let count: number | undefined;
      let firstError: Error | undefined;
      try {
        first = await withTimeoutRetry('device', async () => { const raw = await inner.readMenu(imageDataUrl, onPartial, opts); parseMenuJson(raw); return raw; }, tileMs, 0, events, o.late);
        count = parseMenuJson(first).dishes.length;
      } catch (e) { firstError = e as Error; }
      const seconds = (Date.now() - t0) / 1000;
      const strip = first === undefined || (count ?? 0) >= limit;
      o.onFirst?.({ dishes: count, strips: strip, seconds, error: firstError?.message });
      if (!strip) return first as string;
      try {
        return await makeTiledDevice(inner, strips, o).readMenu(imageDataUrl, undefined, opts);
      } catch (e) {
        if (first !== undefined) return first;
        throw firstError ?? e;
      }
    },
  };
}

/** local=1: the reply of any reader goes through the local text step (src/localStep.ts). A reply that is not a menu passes unchanged. */
export function withLocalStep(inner: DeviceEngine, onClean?: (raw: string, stats: LocalStats) => void): DeviceEngine {
  return {
    async readMenu(imageDataUrl, onPartial, opts) {
      const raw = await inner.readMenu(imageDataUrl, onPartial, opts);
      try {
        const { menu, stats } = localClean(parseMenuJson(raw));
        onClean?.(raw, stats);
        return menuToJson(menu);
      } catch { return raw; }
    },
  };
}

/** The late-answer option for runCheck (undefined = drop, as in build 9c). */
export function lateOf(c: ReadConfig, onLate?: LateOptions['onLate']): LateOptions | undefined {
  return c.late === 'keep' ? { keep: true, graceMs: c.lateMs, onLate } : undefined;
}

/** The device reader for the current settings: one call, parts, or adaptive parts, then the local step when asked. */
export function buildReader(inner: DeviceEngine, c: ReadConfig, whole: ReadPart[], o: AdaptiveOptions & { onClean?: (raw: string, stats: LocalStats) => void } = {}): DeviceEngine {
  const late = lateOf(c, o.late?.onLate);
  const opt: AdaptiveOptions = { ...o, tileMs: c.tileMs, tileRetries: c.tileRetries, late };
  const base = c.tiles === 'auto2' ? makeAdaptiveDevice(inner, whole, opt) : whole.length > 1 ? makeTiledDevice(inner, whole, opt) : inner;
  return c.local ? withLocalStep(base, o.onClean) : base;
}
