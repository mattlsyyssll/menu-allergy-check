// B1 (owner review): the photo must never reach a cloud request. The real Firebase AI SDK is used;
// only the browser's LanguageModel and the network (fetch) are stubbed. Counts every device and cloud call.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const MENU_JSON = JSON.stringify({ language: 'en', dishes: [{ name: 'Pad Thai', nameEnglish: 'Pad Thai', ingredients: [] }] });

// Cloud IS configured here (fake keys), so a leaked photo request would really be sent to the stubbed fetch.
vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));

let fetchCalls: string[];
let deviceCalls = 0;

function stubLanguageModel(availability: string) {
  (globalThis as any).LanguageModel = {
    availability: async () => availability,
    create: async () => ({
      prompt: async () => { deviceCalls++; return MENU_JSON; },
      promptStreaming: () => { deviceCalls++; return new ReadableStream({ start(c) { c.enqueue(MENU_JSON); c.close(); } }); },
      destroy: () => {},
    }),
  };
}

beforeEach(() => {
  fetchCalls = [];
  deviceCalls = 0;
  vi.resetModules();
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'fake-key');
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'fake-project');
  vi.stubEnv('VITE_FIREBASE_APP_ID', '1:0:web:fake');
  vi.stubGlobal('self', globalThis);
  const realFetch = globalThis.fetch;
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: unknown) => {
    // The SDK reads the photo's data URL through fetch(); that is local, not a network request.
    if (String(url).startsWith('data:')) return realFetch(url as string, init as RequestInit);
    fetchCalls.push(String(url));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: MENU_JSON }] } }] }), { status: 200 });
  }));
});
afterEach(() => { delete (globalThis as any).LanguageModel; vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('B1: photo path and the cloud', () => {
  it('Nano absent: zero cloud calls and zero device calls, a clear error', async () => {
    delete (globalThis as any).LanguageModel;
    const { deviceEngine } = await import('../src/ai');
    await expect(deviceEngine.readMenu(PHOTO)).rejects.toThrow(/Gemini Nano|built-in model/i);
    await expect(deviceEngine.readMenu(PHOTO, () => {})).rejects.toThrow(/Gemini Nano|built-in model/i);
    expect(fetchCalls).toEqual([]);
    expect(deviceCalls).toBe(0);
  });

  it.each(['unavailable', 'downloadable', 'downloading'])('Nano reports "%s": zero cloud calls, zero device calls', async (state) => {
    stubLanguageModel(state);
    const { deviceEngine } = await import('../src/ai');
    await expect(deviceEngine.readMenu(PHOTO)).rejects.toThrow();
    expect(fetchCalls).toEqual([]);
    expect(deviceCalls).toBe(0);
  });

  it('Nano available: one device call, zero cloud calls', async () => {
    stubLanguageModel('available');
    const { deviceEngine } = await import('../src/ai');
    const text = await deviceEngine.readMenu(PHOTO);
    expect(text).toContain('Pad Thai');
    expect(deviceCalls).toBe(1);
    expect(fetchCalls).toEqual([]);
  });

  it('Nano available, streamed read: one device call, zero cloud calls', async () => {
    stubLanguageModel('available');
    const { deviceEngine } = await import('../src/ai');
    const text = await deviceEngine.readMenu(PHOTO, () => {});
    expect(text).toContain('Pad Thai');
    expect(deviceCalls).toBe(1);
    expect(fetchCalls).toEqual([]);
  });

  it('documents the SDK defect the guard exists for: ONLY_ON_DEVICE with no LanguageModel still sends one cloud request', async () => {
    delete (globalThis as any).LanguageModel;
    const { initializeApp } = await import('firebase/app');
    const { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } = await import('firebase/ai');
    const app = initializeApp({ apiKey: 'fake-key', projectId: 'fake-project', appId: '1:0:web:raw' }, 'raw-sdk-check');
    const model = getGenerativeModel(getAI(app, { backend: new GoogleAIBackend() }), {
      mode: InferenceMode.ONLY_ON_DEVICE, onDeviceParams: {}, inCloudParams: { model: 'gemini-3.5-flash-lite' },
    } as never);
    await model.generateContent(['x', { type: 'inlineData', inlineData: { data: PHOTO.split(',')[1], mimeType: 'image/jpeg' } } as never]).catch(() => {});
    // If a later SDK version fixes this, the guard stays and this expectation can become 0.
    expect(fetchCalls.length).toBe(1);
  });
});

// OR10: saved visits, the "Last time" lines and the handover text must never reach a cloud request.
describe('OR10: saved visits stay on the device', () => {
  const VISIT_WORDS = /Zebra Bistro|Staff say|Last time|kitchen said|savedAt|listId|menuLang|cannot confirm/i;

  it('a full check with saved visits in the book: no visit data in any cloud payload, and visits.ts and handover.ts import no network code', async () => {
    const REPLY = JSON.stringify({ dishes: [{ name: 'Pad Thai', confident: true, ingredients: [{ name: 'peanut', level: 'common' }], ratings: [{ allergen: 'peanut', rating: 'often', why: 'garnish' }] }] });
    const bodies: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: unknown, init?: { body?: unknown }) => {
      bodies.push(String(init?.body ?? ''));
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: REPLY }] } }] }), { status: 200 });
    }));
    const { cloudEngine } = await import('../src/ai');
    const { runCheck } = await import('../src/pipeline');
    const { VisitBook, memoryVisitStore, lastTimeFor } = await import('../src/visits');
    const book = new VisitBook(memoryVisitStore());
    await book.save({ id: 'v1', savedAt: '2026-11-20T10:00:00.000Z', date: '2026-11-20', restaurant: 'Zebra Bistro', menuLang: 'en', listId: 'p1',
      dishes: [{ name: 'Pad Thai', mark: 'ask', answers: [{ topic: 'sauce', answer: 'not_used' }] }] });
    const visits = await book.list();
    const textMenu = { language: 'en', dishes: [{ name: 'Pad Thai', nameEnglish: 'Pad Thai', ingredients: [] }] } as never;
    const final = await runCheck({ imageDataUrl: '', textMenu, list: { allergens: ['peanut'], custom: [] }, device: { async readMenu() { throw new Error('no photo'); } }, cloud: cloudEngine });
    // the "Last time" lookup runs on the finished result, on the device
    expect(lastTimeFor(visits, final.dishes[0].dish, 'Zebra Bistro')?.answer).toBe('not_used');
    expect(bodies.length).toBeGreaterThan(0);
    for (const b of bodies) expect(b).not.toMatch(VISIT_WORDS);
    const fs = await import('node:fs');
    for (const f of ['src/visits.ts', 'src/handover.ts', 'src/photoCheck.ts']) {
      const src = fs.readFileSync(f, 'utf8');
      expect(src).not.toMatch(/from '\.\/ai'|firebase|\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|LanguageModel/);
    }
  });
});

// OR11: the cloud read of the menu photo (only after the parent taps "Read with the cloud"). The request holds the read instruction and the photo.
describe('OR11: the cloud read payload holds no list item, no name, no answer', () => {
  it('cloudReadEngine sends exactly one request: instruction text + photo; the engine takes no list, name or answer', async () => {
    const bodies: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: { body?: unknown }) => {
      if (String(url).startsWith('data:')) return new Response('x');
      bodies.push(String(init?.body ?? ''));
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: MENU_JSON }] } }] }), { status: 200 });
    }));
    delete (globalThis as any).LanguageModel; // a phone: no on-device model
    const ai = await import('../src/ai');
    expect(ai.cloudReadEngine!.readMenu.length).toBeLessThanOrEqual(1); // readMenu(image) only: the engine cannot be handed a list, a name or an answer
    const text = await ai.cloudReadEngine!.readMenu(PHOTO);
    expect(text).toContain('Pad Thai');
    expect(bodies).toHaveLength(1);
    const parts = JSON.parse(bodies[0]).contents[0].parts;
    expect(parts).toHaveLength(2);
    expect(Object.keys(parts[0])).toEqual(['text']);
    expect(Object.keys(parts[1])).toEqual(['inlineData']);
    // nothing of a parent is in the request: no allergen list wording, no name field, no staff answer wording
    expect(bodies[0]).not.toMatch(/allerg(y|en) list|childName|Staff say|not_used|"custom"/i);
    expect(ai.cloudReadParts(PHOTO)).toHaveLength(2);
    expect(() => ai.cloudReadParts('not a photo')).toThrow();
  });
  it('the on-device photo path still never builds a cloud request (Nano absent: zero fetch)', async () => {
    delete (globalThis as any).LanguageModel;
    const { deviceEngine } = await import('../src/ai');
    await expect(deviceEngine.readMenu(PHOTO)).rejects.toThrow();
    expect(fetchCalls).toEqual([]);
  });
});
