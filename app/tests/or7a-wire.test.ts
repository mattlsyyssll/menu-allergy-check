// OR7a item 2: Remote Config and PREFER_IN_CLOUD, through the real Firebase AI SDK with only the network (fetch) and the
// browser's LanguageModel stubbed. Proves: the recipe request body is identical for lists A to D; the photo path never reaches
// the cloud; the on-device fallback answers when the cloud is unreachable; Remote Config changes the model name in the request
// and falls back to defaults when it fails.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AllergyList } from '../src/core/core';

const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const LISTS: AllergyList[] = [
  { allergens: ['peanut'], custom: [] },
  { allergens: ['tree_nut', 'sesame'], custom: [] },
  { allergens: ['milk', 'egg', 'wheat', 'soy'], custom: ['dragonfruit'] },
  { allergens: ['fish', 'crustacean', 'mollusc'], custom: [] },
];
const DISHES = ['Pad Thai', 'Green Curry', 'Satay'];
const recipeJson = (peanut: string) => JSON.stringify({ dishes: DISHES.map((n) => ({ name: n, confident: true,
  ingredients: [{ name: 'coconut milk', level: 'common' }], ratings: [{ allergen: 'peanut', rating: peanut, why: 'x' }] })) });
const MENU_JSON = JSON.stringify({ language: 'en', dishes: DISHES.map((n) => ({ name: n, nameEnglish: n, ingredients: [] })) });

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));

let calls: { url: string; body: string }[];
let deviceCalls: { kind: 'prompt'; input: unknown }[];
let cloudMode: 'ok' | 'down';

function stubLanguageModel(availability = 'available', reply = recipeJson('often')) {
  (globalThis as any).LanguageModel = {
    availability: async () => availability,
    create: async () => ({
      prompt: async (input: unknown) => { deviceCalls.push({ kind: 'prompt', input }); return JSON.stringify(input).includes('Read this restaurant menu') ? MENU_JSON : reply; },
      promptStreaming: (input: unknown) => { deviceCalls.push({ kind: 'prompt', input }); return new ReadableStream({ start(c) { c.enqueue(MENU_JSON); c.close(); } }); },
      destroy: () => {},
    }),
  };
}

beforeEach(() => {
  calls = []; deviceCalls = []; cloudMode = 'ok';
  vi.resetModules();
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'fake-key');
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'fake-project');
  vi.stubEnv('VITE_FIREBASE_APP_ID', '1:0:web:fake');
  vi.stubGlobal('self', globalThis);
  const realFetch = globalThis.fetch;
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: { body?: unknown }) => {
    if (String(url).startsWith('data:')) return realFetch(url as string, init as RequestInit);
    calls.push({ url: String(url), body: String(init?.body ?? '') });
    if (cloudMode === 'down') throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: recipeJson('often') }] } }] }), { status: 200 });
  }));
});
afterEach(() => { delete (globalThis as any).LanguageModel; vi.doUnmock('firebase/remote-config'); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const textMenu = { language: 'en', dishes: DISHES.map((n) => ({ name: n, ingredients: [] as string[] })) };
const NO_PHOTO = { async readMenu(): Promise<string> { throw new Error('no photo'); } };

describe('recipe step: PREFER_IN_CLOUD through the real SDK', () => {
  it('the request body and URL are byte-identical for lists A to D (dish names only), and the model is the default', async () => {
    const { cloudEngine, RECIPE_MODE, activeRecipeModel } = await import('../src/ai');
    const { runCheck } = await import('../src/pipeline');
    expect(RECIPE_MODE).toBe('PREFER_IN_CLOUD');
    for (const list of LISTS) {
      const s = await runCheck({ imageDataUrl: '', textMenu, list, device: NO_PHOTO, cloud: cloudEngine, retries: 0 });
      expect(s.cloudLog[0].outcome).toBe('answered');
      expect(s.cloudLog[0].answeredBy).toBe('cloud');
    }
    expect(calls).toHaveLength(4);
    expect(new Set(calls.map((c) => Buffer.from(c.body, 'utf8').toString('hex'))).size).toBe(1);
    expect(new Set(calls.map((c) => c.url)).size).toBe(1);
    expect(calls[0].url).toContain(`models/${activeRecipeModel()}`);
    expect(calls[0].body).toContain('Pad Thai');
    expect(calls[0].body).not.toMatch(/dragonfruit|SECRET|data:image|base64/i);
  });

  it('the same body leaves for a typed menu and for a photo menu with the same dish names', async () => {
    stubLanguageModel('available');
    const { cloudEngine, deviceEngineFor } = await import('../src/ai');
    const { runCheck } = await import('../src/pipeline');
    await runCheck({ imageDataUrl: '', textMenu, list: LISTS[0], device: NO_PHOTO, cloud: cloudEngine, retries: 0 });
    await runCheck({ imageDataUrl: PHOTO, list: LISTS[0], device: deviceEngineFor({ prompt: 'base', schema: 'full' }), cloud: cloudEngine, retries: 0 });
    expect(calls).toHaveLength(2);
    expect(calls[0].body).toBe(calls[1].body);
  });

  it('cloud unreachable and the on-device model ready: the on-device model answers the same text; the label can only be raised', async () => {
    cloudMode = 'down';
    stubLanguageModel('available', recipeJson('usually'));
    const { cloudEngine } = await import('../src/ai');
    const { runCheck } = await import('../src/pipeline');
    const s = await runCheck({ imageDataUrl: '', textMenu, list: LISTS[0], device: NO_PHOTO, cloud: cloudEngine, retries: 0 });
    expect(deviceCalls).toHaveLength(1);
    const sent = JSON.stringify(deviceCalls[0].input);
    expect(sent).toContain('Pad Thai');
    expect(sent).not.toMatch(/dragonfruit|data:image|base64/);
    expect(s.cloudLog[0].answeredBy).toBe('device');
    expect(s.recipeStep.answeredBy).toBe('device');
    expect(s.dishes.every((d) => d.recipeFrom === 'device')).toBe(true);
    expect(s.dishes.every((d) => d.decision?.mark === 'avoid')).toBe(true);
  });

  it('on-device fallback that says "rarely" cannot clear a dish: it stays Ask the kitchen', async () => {
    cloudMode = 'down';
    stubLanguageModel('available', recipeJson('rarely'));
    const { cloudEngine } = await import('../src/ai');
    const { runCheck } = await import('../src/pipeline');
    const s = await runCheck({ imageDataUrl: '', textMenu, list: LISTS[0], device: NO_PHOTO, cloud: cloudEngine, retries: 0 });
    expect(s.dishes.every((d) => d.decision?.mark === 'ask')).toBe(true);
  });

  it('cloud unreachable and no on-device model: the step fails, every dish is Ask the kitchen, nothing else is sent', async () => {
    cloudMode = 'down';
    const { cloudEngine } = await import('../src/ai');
    const { runCheck } = await import('../src/pipeline');
    const s = await runCheck({ imageDataUrl: '', textMenu, list: LISTS[0], device: NO_PHOTO, cloud: cloudEngine, retries: 0 });
    expect(s.dishes.every((d) => d.decision?.mark === 'ask')).toBe(true);
    expect(s.cloudLog[0].outcome).toBe('failed');
    expect(deviceCalls).toHaveLength(0);
  });
});

describe('photo step: still ONLY_ON_DEVICE with the guard', () => {
  it('PHOTO_MODE is ONLY_ON_DEVICE', async () => {
    const { PHOTO_MODE } = await import('../src/ai');
    expect(PHOTO_MODE).toBe('ONLY_ON_DEVICE');
  });
  it('Nano absent, cloud configured, full run on a photo: the photo is not read, zero requests leave, no photo bytes anywhere', async () => {
    const { cloudEngine, deviceEngineFor } = await import('../src/ai');
    const { runCheck } = await import('../src/pipeline');
    const s = await runCheck({ imageDataUrl: PHOTO, list: LISTS[0], device: deviceEngineFor({ prompt: 'base', schema: 'full' }), cloud: cloudEngine, retries: 0 });
    expect(s.stage).toBe('error');
    expect(calls).toEqual([]);
    expect(deviceCalls).toEqual([]);
  });
  it('Nano available, full run on a photo: the photo goes to the device only; the one cloud request holds no photo bytes', async () => {
    stubLanguageModel('available');
    const { cloudEngine, deviceEngineFor } = await import('../src/ai');
    const { runCheck } = await import('../src/pipeline');
    const s = await runCheck({ imageDataUrl: PHOTO, list: LISTS[2], device: deviceEngineFor({ prompt: 'base', schema: 'full' }), cloud: cloudEngine, retries: 0 });
    expect(s.stage).toBe('done');
    expect(calls).toHaveLength(1);
    expect(calls[0].body).not.toContain(PHOTO.split(',')[1].slice(0, 40));
    expect(calls[0].body).not.toMatch(/inlineData|dragonfruit/);
  });
  it('Nano reports "downloadable" or "downloading": the photo is not read and no cloud request is made', async () => {
    for (const st of ['downloadable', 'downloading', 'unavailable']) {
      calls = [];
      stubLanguageModel(st);
      const { deviceEngineFor } = await import('../src/ai');
      await expect(deviceEngineFor({ prompt: 'base', schema: 'full' }).readMenu(PHOTO)).rejects.toThrow();
      expect(calls).toEqual([]);
    }
  });
});

describe('Remote Config', () => {
  function mockRemote(opts: { supported?: boolean; fetch?: 'ok' | 'fail' | 'hang'; values?: Record<string, { v: string; src: 'remote' | 'default' }> }) {
    const values = opts.values ?? {};
    vi.doMock('firebase/remote-config', () => ({
      isSupported: async () => opts.supported ?? true,
      getRemoteConfig: () => ({ settings: {}, defaultConfig: {} }),
      fetchAndActivate: () => (opts.fetch === 'fail' ? Promise.reject(new Error('fetch failed')) : opts.fetch === 'hang' ? new Promise(() => {}) : Promise.resolve(true)),
      getAll: () => Object.fromEntries(Object.entries(values).map(([k, x]) => [k, { asString: () => x.v, getSource: () => x.src }])),
    }));
  }
  const lookup = async () => {
    const { cloudEngine } = await import('../src/ai');
    const { runCheck } = await import('../src/pipeline');
    await runCheck({ imageDataUrl: '', textMenu, list: LISTS[0], device: NO_PHOTO, cloud: cloudEngine, retries: 0 });
  };

  it('a value set on the server changes the model in the next recipe request, with no redeploy', async () => {
    mockRemote({ values: { recipe_model: { v: 'gemini-9-test', src: 'remote' }, recipe_cache_enabled: { v: 'false', src: 'remote' }, notice_ratio: { v: '1.8', src: 'remote' } } });
    const ai = await import('../src/ai');
    const settings = await import('../src/settings');
    const got = await ai.startRemoteSettings();
    expect(got).toMatchObject({ source: 'remote', recipeModel: 'gemini-9-test', recipeCacheEnabled: false, noticeRatio: 1.8 });
    expect(settings.getSettings().recipeModel).toBe('gemini-9-test');
    await lookup();
    expect(calls[0].url).toContain('models/gemini-9-test');
  });
  it('Remote Config unreachable: defaults, and the recipe lookup still works with the default model', async () => {
    mockRemote({ fetch: 'fail' });
    const ai = await import('../src/ai');
    const got = await ai.startRemoteSettings();
    expect(got.source).toBe('defaults');
    expect(got.note).toMatch(/could not be reached/);
    expect(got.recipeCacheEnabled).toBe(true);
    expect(got.noticeRatio).toBe(1.4);
    await lookup();
    expect(calls[0].url).toContain(`models/${ai.CLOUD_MODEL}`);
  });
  it('browser without Remote Config support: defaults', async () => {
    mockRemote({ supported: false });
    const ai = await import('../src/ai');
    const got = await ai.startRemoteSettings();
    expect(got.source).toBe('defaults');
    expect(got.note).toMatch(/not supported/);
  });
  it('a server with no value set (everything from the built-in defaults): defaults, said plainly', async () => {
    mockRemote({ values: { recipe_model: { v: 'gemini-3.5-flash-lite', src: 'default' }, notice_ratio: { v: '1.4', src: 'default' } } });
    const ai = await import('../src/ai');
    const got = await ai.startRemoteSettings();
    expect(got.source).toBe('defaults');
    expect(got.note).toMatch(/no value set on the server/);
  });
  it('invalid server values (a model name with spaces or a path, a ratio of 50, "maybe") are ignored one by one', async () => {
    mockRemote({ values: { recipe_model: { v: 'evil/../model name', src: 'remote' }, recipe_cache_enabled: { v: 'maybe', src: 'remote' }, notice_ratio: { v: '50', src: 'remote' } } });
    const ai = await import('../src/ai');
    const got = await ai.startRemoteSettings();
    expect(got).toMatchObject({ recipeModel: ai.CLOUD_MODEL, recipeCacheEnabled: true, noticeRatio: 1.4 });
  });
  it('a Remote Config fetch that never answers does not block the lookup for long', async () => {
    mockRemote({ fetch: 'hang' });
    const ai = await import('../src/ai');
    void ai.startRemoteSettings();
    const t0 = Date.now();
    await lookup();
    expect(Date.now() - t0).toBeLessThan(4500);
    expect(calls[0].url).toContain(`models/${ai.CLOUD_MODEL}`);
  }, 10_000);
  it('Remote Config is not started by importing the app code or by a lookup (no request of its own)', async () => {
    await lookup();
    expect(calls.every((c) => /generateContent/.test(c.url))).toBe(true);
  });
});
