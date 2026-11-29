// OR6: the bytes that really leave through the Firebase AI SDK are identical for four different private lists (A to D),
// and the kitchen conversation adds no request. Only the network (fetch) is stubbed; the real SDK builds the request body.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AllergyList } from '../src/core/core';

vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));

const LISTS: AllergyList[] = [
  { allergens: ['peanut'], custom: [] },
  { allergens: ['tree_nut', 'sesame'], custom: [] },
  { allergens: ['milk', 'egg', 'wheat', 'soy'], custom: ['dragonfruit'] },
  { allergens: ['fish', 'crustacean', 'mollusc'], custom: [] },
];
const DEVICE_JSON = JSON.stringify({ language: 'zh', dishes: [
  { name: '臭豆腐', nameEnglish: 'Stinky Tofu', ingredients: [] }, { name: '豆花', nameEnglish: 'Tofu Pudding', ingredients: [{ text: '花生', english: 'peanut' }] },
  { name: '滷肉飯', nameEnglish: 'Braised Pork Rice', ingredients: [] } ] });
const CLOUD_JSON = JSON.stringify({ dishes: [{ name: '臭豆腐', confident: true, ingredients: [{ name: 'chili sauce', level: 'common' }], ratings: [{ allergen: 'peanut', rating: 'often', why: 'chili sauce can hold ground peanuts' }] }] });

let bodies: string[];

beforeEach(() => {
  bodies = [];
  vi.resetModules();
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'fake-key');
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'fake-project');
  vi.stubEnv('VITE_FIREBASE_APP_ID', '1:0:web:fake');
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: { body?: unknown }) => {
    if (String(url).startsWith('data:')) return new Response('');
    bodies.push(String(init?.body ?? ''));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: CLOUD_JSON }] } }] }), { status: 200 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('the request body on the wire', () => {
  it('is byte-identical for lists A to D, and the conversation adds no request', async () => {
    const { cloudEngine } = await import('../src/ai');
    const { runCheck } = await import('../src/pipeline');
    const { kitchenTopics, questionText, KitchenLog } = await import('../src/kitchen');
    expect(cloudEngine).toBeDefined();
    const device = { async readMenu() { return DEVICE_JSON; } };
    const finals = [];
    for (const list of LISTS) {
      const s = await runCheck({ imageDataUrl: 'x', list, device, cloud: cloudEngine, retries: 0 });
      finals.push({ s, list });
    }
    // Four lists, four requests, one body.
    expect(bodies).toHaveLength(4);
    if (finals[0].s.cloudLog[0].outcome === 'failed') console.log('cloud step failed in the stub:', finals[0].s.cloudLog[0].error);
    expect(new Set(bodies.map((b) => Buffer.from(b, 'utf8').toString('hex'))).size).toBe(1);
    expect(bodies[0]).toContain('臭豆腐');
    expect(bodies[0]).not.toMatch(/dragonfruit|Staff say|staff said/i);
    // Now use the conversation on every list: questions made, answers recorded. No new request.
    for (const { s, list } of finals) {
      const log = new KitchenLog();
      for (const r of s.dishes) for (const t of kitchenTopics(r.dish, r.decision, r.recipe, list)) { questionText(t, 'zh', list); log.set(t.key, 'contains'); }
    }
    expect(bodies).toHaveLength(4);
  });
});
