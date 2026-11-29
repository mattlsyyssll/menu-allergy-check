// OR38 (W5): shared test vectors. ONE function, `runVector`, turns a vector (a menu as typed text OR as the reply of the on-device reader, an optional
// recorded cloud recipe reply, and an allergy list) into the marks and reasons the app gives, by running the app's own pipeline (src/pipeline.ts) with
// recorded engines. No model, no network, no clock. The same function runs in Node (tests/or38-vectors.test.ts) and inside the built page in a browser
// (tests/e2e/vectors.spec.ts calls `window.menuCheckVectors.run`), and both must give the same marks and reasons as tests/vectors/vectors-v1.json.
// Other implementations (another platform, another language) can read the same file: each case lists its input and the expected output.
import { parseMenuText } from './menuText';
import { runCheck } from './pipeline';
import type { AllergyList } from './core/core';

export interface Vector {
  id: string;
  /** What the case checks, in one line. */
  note: string;
  list: AllergyList;
  /** The menu as typed or pasted text (the typed-menu route). Exactly one of menuText and deviceReply is set. */
  menuText?: string;
  /** The menu as the on-device reader returned it (JSON text; the photo route). */
  deviceReply?: string;
  /** A recorded cloud recipe reply (JSON text). Absent = the cloud step is off (offline). */
  cloudReply?: string;
  /** true = the cloud step fails (error) instead of answering. */
  cloudFails?: boolean;
  expect?: VectorResult;
}

export interface VectorFinding { mark: string; kind: string; allergen: string; reason: string }
export interface VectorDish { name: string; mark: string; findings: VectorFinding[] }
export interface VectorResult { dishes: VectorDish[] }

/** Runs one vector through the app's own pipeline and returns the marks and reasons per dish, in menu order. */
export async function runVector(v: Vector): Promise<VectorResult> {
  const cloud = v.cloudFails ? { async recipes(): Promise<string> { throw new Error('vector: cloud fails'); } }
    : v.cloudReply !== undefined ? { async recipes(): Promise<string> { return v.cloudReply!; } } : undefined;
  const device = { async readMenu(): Promise<string> { return v.deviceReply ?? '{"dishes":[]}'; } };
  const s = await runCheck({
    imageDataUrl: 'vector', list: v.list, device, cloud, recipeBatchSize: 60, retries: 0, deviceTimeoutMs: 20_000, cloudTimeoutMs: 20_000,
    ...(v.menuText !== undefined ? { textMenu: parseMenuText(v.menuText) } : {}),
  });
  return {
    dishes: s.dishes.map((r) => ({
      name: r.dish.name,
      mark: r.decision?.mark ?? 'pending',
      findings: (r.decision?.findings ?? []).map((f) => ({ mark: f.mark, kind: f.kind, allergen: f.allergen, reason: f.reason })),
    })),
  };
}
