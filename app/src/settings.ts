// OR7a: app settings that Firebase Remote Config can change without a redeploy.
// Pure logic (no Firebase import). Every value has a safe default that is used when Remote Config is unreachable, not set up,
// or sends something invalid. The fetch itself lives in src/ai.ts (startRemoteSettings).
//
// Parameters (the names to create in the Firebase console, see BUILD-NOTES Round 16):
//   recipe_model          string   the cloud model for the dish-names-only recipe lookup
//   recipe_cache_enabled  boolean  the public recipe cache on this device (on / off)
//   notice_ratio          number   the "some dishes may not have been read" threshold (text lines per explained line)
//   cloud_read_enabled    boolean  OR11: show the button "Read with the cloud" (the menu photo is sent when the parent taps it). Default false.
//   private_review        boolean  W7: the private on-device review (Gemini Nano, with the child's list, never sent): may raise a dish from "No listed allergen found" to "Ask the kitchen", only with a quote that code checks. Default false since the 2026-11-29 measurement (kit/private-review/results/score.md: 7 of 48 misses caught for the right allergen, 13.6% false alarms with unrelated quotes); it runs only when switched on and an on-device model is ready.
//   staff_reader          boolean  W9: the staff reader in the kitchen dialog (on-device model, only when the parent presses the button; the parent taps to record). Default true; false hides the box.
//   private_read_mode     string   OR13: how the menu photo is read without the photo leaving the device: off | ocr | ocr_text_cloud | blur_image_text_cloud. Default off.

export const SETTING_KEYS = { recipeModel: 'recipe_model', recipeCacheEnabled: 'recipe_cache_enabled', noticeRatio: 'notice_ratio', cloudReadEnabled: 'cloud_read_enabled', privateReadMode: 'private_read_mode', privateReadModel: 'private_read_model', privateReadEscalate: 'private_read_escalate', privateReadPrompt: 'private_read_prompt', privateReview: 'private_review', staffReader: 'staff_reader' } as const;

/** OR14 adds blur_image_text_cloud: the photo with the people in it blurred on this device, plus the text recognised on this device, are sent once to the cloud model. */
export type PrivateReadMode = 'off' | 'ocr' | 'ocr_text_cloud' | 'blur_image_text_cloud';
/** OR18: v1 = one request (blurred photo + recognised text), as measured in OR15-OR17. v2 = v1 plus a second request with the SAME blurred photo and no text; the two replies are merged. Only in mode blur_image_text_cloud. */
export type PrivateReadPrompt = 'v1' | 'v2';
export const PRIVATE_READ_PROMPTS: readonly PrivateReadPrompt[] = ['v1', 'v2'];
export const PRIVATE_READ_MODES: readonly PrivateReadMode[] = ['off', 'ocr', 'ocr_text_cloud', 'blur_image_text_cloud'];

//   private_read_model    string   OR14: the cloud model that reads the blurred photo plus text in mode blur_image_text_cloud. Empty (default) = the recipe model. Measured: lite 83.7% held-out, flash 91.8% (kit/real-photos-private/REPORT-OR14.md).

export const DEFAULT_RECIPE_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_NOTICE_RATIO = 1.4;

export interface AppSettings {
  recipeModel: string;
  recipeCacheEnabled: boolean;
  noticeRatio: number;
  /** OR11: the cloud read button is offered. Built-in default false; only a Remote Config value true turns it on. */
  cloudReadEnabled: boolean;
  /** OR13: private read of the photo. 'off' (built-in default) = no change. 'ocr' = text recognised on this device, split into dishes on this device. 'ocr_text_cloud' = the same recognised text, without the photo, is sent to the cloud model to find the dish names. 'blur_image_text_cloud' (OR14) = that text plus the photo with the people in it blurred on this device are sent once to the cloud model. */
  privateReadMode: PrivateReadMode;
  /** OR14: the cloud model of mode blur_image_text_cloud. '' (built-in default) = use the recipe model. */
  privateReadModel: string;
  /** OR15: in mode blur_image_text_cloud, when the first (small model) read looks incomplete, send the same blurred photo and text a second time to the larger model. Built-in default false. */
  privateReadEscalate: boolean;
  /** OR18: private_read_prompt. 'v1' (built-in default) = one request. 'v2' = a second request with the same blurred photo and no text, merged with the first (US$0.006 instead of US$0.003 per menu, measured). */
  privateReadPrompt: PrivateReadPrompt;
  /** W7: private_review. true (built-in default) = the private on-device review runs when Gemini Nano is ready; false = it never runs. It can only raise a mark. */
  privateReview: boolean;
  /** W9: staff_reader. true (built-in default) = the kitchen dialog offers a text box and "Read it on this phone" (the on-device model turns what the staff said into a suggested answer; the parent must tap to record it). It runs only when the parent presses the button and an on-device model is ready; false = the box is not shown. */
  staffReader: boolean;
  /** 'defaults' = built-in values; 'remote' = at least one value came from Remote Config. */
  source: 'defaults' | 'remote';
  /** Plain words for "What left this device": why the defaults are in use, or when the remote values were fetched. */
  note: string;
}

export function defaultSettings(env: { VITE_CLOUD_MODEL?: string } = {}): AppSettings {
  const model = (env.VITE_CLOUD_MODEL ?? '').trim();
  return {
    recipeModel: isValidModel(model) ? model : DEFAULT_RECIPE_MODEL,
    recipeCacheEnabled: true,
    noticeRatio: DEFAULT_NOTICE_RATIO,
    cloudReadEnabled: false,
    privateReadMode: 'off',
    privateReadModel: '',
    privateReadEscalate: false,
    privateReadPrompt: 'v1',
    privateReview: false,
    staffReader: true,
    source: 'defaults',
    note: 'Remote Config not fetched: built-in defaults in use',
  };
}

/** A model name the app accepts from outside: a Gemini model id, letters, digits, dots and dashes only. */
export function isValidModel(v: unknown): v is string {
  return typeof v === 'string' && /^gemini-[a-z0-9][a-z0-9.-]{1,58}$/.test(v.trim());
}

function parseBool(v: unknown): boolean | undefined {
  if (typeof v === 'boolean') return v;
  if (typeof v !== 'string') return undefined;
  const t = v.trim().toLowerCase();
  if (['true', '1', 'on', 'yes'].includes(t)) return true;
  if (['false', '0', 'off', 'no'].includes(t)) return false;
  return undefined;
}

function parseRatio(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 1 && n <= 3 ? Math.round(n * 100) / 100 : undefined;
}

/**
 * Settings from raw Remote Config values. A missing or invalid value keeps the default for that one setting.
 * `remoteKeys` lists the keys whose value really came from the server (not from the built-in defaults).
 */
export function sanitiseSettings(raw: Record<string, unknown>, base: AppSettings, remoteKeys: string[] = [], when = ''): AppSettings {
  const out: AppSettings = { ...base };
  const model = typeof raw[SETTING_KEYS.recipeModel] === 'string' ? (raw[SETTING_KEYS.recipeModel] as string).trim() : '';
  if (isValidModel(model)) out.recipeModel = model;
  const cache = parseBool(raw[SETTING_KEYS.recipeCacheEnabled]);
  if (cache !== undefined) out.recipeCacheEnabled = cache;
  const ratio = parseRatio(raw[SETTING_KEYS.noticeRatio]);
  if (ratio !== undefined) out.noticeRatio = ratio;
  const cloudRead = parseBool(raw[SETTING_KEYS.cloudReadEnabled]);
  if (cloudRead !== undefined) out.cloudReadEnabled = cloudRead;
  const pm = typeof raw[SETTING_KEYS.privateReadMode] === 'string' ? (raw[SETTING_KEYS.privateReadMode] as string).trim().toLowerCase() : '';
  if ((PRIVATE_READ_MODES as readonly string[]).includes(pm)) out.privateReadMode = pm as PrivateReadMode;
  const prm = typeof raw[SETTING_KEYS.privateReadModel] === 'string' ? (raw[SETTING_KEYS.privateReadModel] as string).trim() : '';
  if (isValidModel(prm)) out.privateReadModel = prm;
  const esc = parseBool(raw[SETTING_KEYS.privateReadEscalate]);
  if (esc !== undefined) out.privateReadEscalate = esc;
  const pp = typeof raw[SETTING_KEYS.privateReadPrompt] === 'string' ? (raw[SETTING_KEYS.privateReadPrompt] as string).trim().toLowerCase() : '';
  if ((PRIVATE_READ_PROMPTS as readonly string[]).includes(pp)) out.privateReadPrompt = pp as PrivateReadPrompt;
  const pr = parseBool(raw[SETTING_KEYS.privateReview]);
  if (pr !== undefined) out.privateReview = pr;
  const sr = parseBool(raw[SETTING_KEYS.staffReader]);
  if (sr !== undefined) out.staffReader = sr;
  const fromServer = remoteKeys.filter((k) => Object.values(SETTING_KEYS).includes(k as never));
  out.source = fromServer.length ? 'remote' : 'defaults';
  out.note = fromServer.length
    ? `Remote Config values in use${when ? ` (fetched ${when})` : ''}: ${fromServer.join(', ')}`
    : `Remote Config reached${when ? ` (${when})` : ''}, no value set on the server: built-in defaults in use`;
  return out;
}

let current: AppSettings = defaultSettings(import.meta.env as { VITE_CLOUD_MODEL?: string });
const listeners = new Set<(s: AppSettings) => void>();

export const getSettings = (): AppSettings => current;
export function setSettings(s: AppSettings): void { current = s; listeners.forEach((f) => f(s)); }
export function onSettings(f: (s: AppSettings) => void): () => void { listeners.add(f); return () => listeners.delete(f); }
/** For tests: back to the built-in defaults. */
export function resetSettings(env: { VITE_CLOUD_MODEL?: string } = import.meta.env as { VITE_CLOUD_MODEL?: string }): void { setSettings(defaultSettings(env)); }
