import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '..');
const swSource = readFileSync(path.join(root, 'public/sw.js'), 'utf8');

type Handler = (e: unknown) => void;
function loadWorker(cached: Record<string, string> = {}, networkDown = false) {
  const handlers: Record<string, Handler> = {};
  const store = new Map(Object.entries(cached));
  const fetched: string[] = [];
  const cache = {
    add: async (u: string) => { store.set(u, 'x'); },
    put: async (r: string | { url: string }) => { store.set(typeof r === 'string' ? r : new URL(r.url).pathname, 'x'); },
  };
  const ctx = {
    self: {
      location: { origin: 'https://app.example' },
      addEventListener: (n: string, f: Handler) => { handlers[n] = f; },
      skipWaiting: async () => undefined,
      clients: { claim: async () => undefined },
    },
    caches: {
      open: async () => cache,
      keys: async () => [],
      delete: async () => true,
      match: async (r: { url: string } | string) => { const k = typeof r === 'string' ? r : new URL(r.url).pathname; return store.has(k) ? { cached: k } : undefined; },
    },
    fetch: async (r: unknown) => { if (networkDown) throw new Error('offline'); fetched.push(typeof r === 'string' ? r : (r as { url: string }).url); return { ok: true, text: async () => '<script src="/assets/a.js"></script><link href="/assets/a.css">', clone() { return this; } }; },
    URL, Response: { error: () => ({ error: true }) }, Promise,
  };
  vm.runInNewContext(swSource, ctx);
  return { handlers, store, fetched };
}

function fetchEvent(url: string, method = 'GET', mode = 'cors') {
  let responded = false;
  let result: Promise<unknown> | undefined;
  const e = { request: { url, method, mode }, respondWith: (p: Promise<unknown>) => { responded = true; result = p; } };
  return { e, get responded() { return responded; }, get result() { return result; } };
}

describe('service worker (offline shell)', () => {
  it('never handles a request to another origin (cloud model calls stay untouched)', () => {
    const w = loadWorker();
    for (const u of [
      'https://firebasevertexai.googleapis.com/v1beta/projects/p/models/m:generateContent',
      'https://content-firebaseappcheck.googleapis.com/v1/x',
      'https://www.google.com/recaptcha/enterprise.js',
    ]) {
      const ev = fetchEvent(u);
      w.handlers.fetch(ev.e);
      expect(ev.responded).toBe(false);
    }
  });
  it('never handles a non-GET request, even to its own origin', () => {
    const w = loadWorker();
    const ev = fetchEvent('https://app.example/kit-save', 'POST');
    w.handlers.fetch(ev.e);
    expect(ev.responded).toBe(false);
  });
  it('answers its own files from the saved copy, with no network call', async () => {
    const w = loadWorker({ '/assets/a.js': 'x' });
    const ev = fetchEvent('https://app.example/assets/a.js');
    w.handlers.fetch(ev.e);
    expect(ev.responded).toBe(true);
    expect(await ev.result).toEqual({ cached: '/assets/a.js' });
    expect(w.fetched).toEqual([]);
  });
  it('opens the saved page when a page load fails (no network)', async () => {
    const w = loadWorker({ '/': 'x' }, true);
    const ev = fetchEvent('https://app.example/', 'GET', 'navigate');
    w.handlers.fetch(ev.e);
    expect(ev.responded).toBe(true);
    expect(await ev.result).toEqual({ cached: '/' });
  });
  it('a missing file with no network gives an error response, not a cloud call', async () => {
    const w = loadWorker({}, true);
    const ev = fetchEvent('https://app.example/assets/none.js');
    w.handlers.fetch(ev.e);
    expect(await ev.result).toEqual({ error: true });
  });
  it('on install saves the page, its icons and its hashed script and style files', async () => {
    const w = loadWorker();
    let waited: Promise<unknown> | undefined;
    w.handlers.install({ waitUntil: (p: Promise<unknown>) => { waited = p; } });
    await waited;
    for (const u of ['/', '/manifest.webmanifest', '/icon.svg', '/recorded/m56-menu.jpg', '/recorded/r12-menu.jpg', '/assets/a.js', '/assets/a.css']) expect(w.store.has(u)).toBe(true);
  });
});

describe('install files', () => {
  it('manifest is installable: name, start page, standalone, 192 and 512 icons', () => {
    const m = JSON.parse(readFileSync(path.join(root, 'public/manifest.webmanifest'), 'utf8'));
    expect(m.name).toBeTruthy();
    expect(m.start_url).toBe('/');
    expect(m.display).toBe('standalone');
    const sizes = m.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    for (const i of m.icons) expect(() => readFileSync(path.join(root, 'public', i.src))).not.toThrow();
  });
  it('page links the manifest, has a phone viewport and the four step cards', () => {
    const html = readFileSync(path.join(root, 'index.html'), 'utf8');
    expect(html).toContain('rel="manifest"');
    expect(html).toContain('width=device-width');
    for (const n of [1, 2, 3, 4]) expect(html).toContain(`data-step="${n}"`);
  });
});

describe('page and script agree (no browser here, so ids are checked from the text)', () => {
  it('every element id the script looks up exists in index.html', () => {
    const html = readFileSync(path.join(root, 'index.html'), 'utf8');
    const ts = readFileSync(path.join(root, 'src/main.ts'), 'utf8');
    const ids = new Set<string>();
    for (const m of ts.matchAll(/\$(?:<[^>]+>)?\('([A-Za-z0-9_-]+)'\)/g)) ids.add(m[1]);
    const missing = [...ids].filter((id) => !id.startsWith('al-') && !html.includes(`id="${id}"`));
    expect(missing).toEqual([]);
    expect(ids.size).toBeGreaterThan(25);
  });
});
