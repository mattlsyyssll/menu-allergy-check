// Firebase AI Logic hybrid inference wrapper.
//  - ONLY_ON_DEVICE for everything that touches the photo or the allergy list. The mode alone is NOT enough:
//    when the browser has no LanguageModel, the SDK builds no on-device adapter and sends the request to the cloud
//    (checked in @firebase/ai 3.1.0: chromeAdapterFactory, then callCloudOrDevice with no adapter). So the photo path
//    first checks that Gemini Nano is available (requireNano) and only then builds the model or touches the photo.
//  - PREFER_IN_CLOUD for the dish-names-only recipe lookup (OR7a): the cloud model answers; if the cloud cannot be reached
//    (offline, network error) the SDK falls back to the on-device model with the same text. The request holds dish names only,
//    the same for every user. The mode that answered is returned with the text and shown in "What left this device".
//  - Firebase Remote Config (OR7a) can change the recipe model name, the recipe cache switch and the notice ratio without a
//    redeploy. Built-in defaults (src/settings.ts) are used when it is unreachable or not set up.
// The Firebase config comes from VITE_FIREBASE_* env vars. With no config the on-device path
// still runs (placeholder app, never used for network) and the cloud step is off.

import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, InferenceSource, Schema, type GenerativeModel } from 'firebase/ai';
import { fetchAndActivate, getAll, getRemoteConfig, isSupported as remoteConfigSupported } from 'firebase/remote-config';
import { CLOUD_ALLERGEN_IDS, type CloudPayload } from './core/core';
import type { CloudEngine, DeviceEngine, RecipeReply } from './pipeline';
import { DEFAULT_NOTICE_RATIO, SETTING_KEYS, getSettings, sanitiseSettings, setSettings, type AppSettings } from './settings';

/** The inference mode of each step, as named in the Firebase AI Logic SDK. Shown on the page in "What left this device". */
export const PHOTO_MODE = 'ONLY_ON_DEVICE';
export const RECIPE_MODE = 'PREFER_IN_CLOUD';
/** OR11: the mode of the cloud read of the menu photo (only after the parent taps "Read with the cloud"). */
export const CLOUD_READ_MODE = 'ONLY_IN_CLOUD';

const env = import.meta.env;
const cfg = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};

export const cloudConfigured = Boolean(cfg.apiKey && cfg.projectId && cfg.appId);
// Dev only: ?model=NAME on the page overrides the cloud model, to compare models on the same requests.
const devModel = env.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('model') : null;
/** The built-in default recipe model (build setting or the fixed default). The model in use is `activeRecipeModel()`. */
export const CLOUD_MODEL = devModel || (env.VITE_CLOUD_MODEL as string | undefined) || 'gemini-3.5-flash-lite';
/** The recipe model now: the dev address override, else Remote Config, else the built-in default (all in src/settings.ts). */
export const activeRecipeModel = (): string => devModel || getSettings().recipeModel;

const MENU_PROMPT =
  'Read this restaurant menu photo. Reply with JSON only. ' +
  '"language": the menu\'s main language as a two-letter ISO 639-1 code (en, zh, ja, ko, th, vi, es, fr, it, de, pt...). ' +
  '"dishes": every dish on the menu, in reading order, from every section and column. ' +
  'A section heading (such as Starters, Snacks and Desserts, Drinks) is not a dish: list each dish under it as its own dish. ' +
  '"name": the dish name exactly as printed, in the original language and script. ' +
  '"nameEnglish": an English translation of the dish name (copy the name if it is already English). ' +
  '"ingredients": only the ingredients printed on the menu for that dish, as separate items; use an empty list if none are printed. ' +
  'For each ingredient, "text" is the ingredient exactly as printed and "english" is its English translation ' +
  '(copy it if it is already English). Never leave "english" empty. Do not guess or add ingredients.';

/**
 * Prompt v2 (OR4, switched by &prompt=v2; default stays the text above). Changes, each from a miss in the real-photo run of build 9c:
 *  - the name is the dish title only (a read line "Chicken Satay Grilled chicken skewers (n)" never matched the dish "Chicken Satay");
 *  - Traditional Chinese stays Traditional (R13 and R14 came back as Simplified);
 *  - each dish once, only what is visible, nothing invented (R07 and R14 repeated dishes and made some up);
 *  - tables: number and price columns are not part of the name.
 */
const MENU_PROMPT_V2 =
  'Read this restaurant menu photo. Reply with JSON only. ' +
  '"language": the menu\'s main language as a two-letter ISO 639-1 code (en, zh, ja, ko, th, vi, es, fr, it, de, pt...). ' +
  '"dishes": every dish you can see on the menu, in reading order, from every section and column. List each dish once. ' +
  'The photo may show only part of a menu: list only dishes you can read, and never invent a dish. ' +
  'A section heading (such as Starters, Snacks and Desserts, Drinks) is not a dish: list each dish under it as its own dish. ' +
  '"name": the dish title only, exactly as printed, in the original language and script, without its description, number or price. ' +
  'Keep Traditional Chinese characters as printed; do not change them to Simplified. ' +
  '"nameEnglish": an English translation of the dish name (copy the name if it is already English). ' +
  '"ingredients": only the ingredients printed on the menu for that dish (its description), as separate items; use an empty list if none are printed. ' +
  'For each ingredient, "text" is the ingredient exactly as printed and "english" is its English translation ' +
  '(copy it if it is already English). Never leave "english" empty. Do not guess or add ingredients.';

const MENU_PROMPT_LITE =
  'Read this restaurant menu photo. Reply with JSON only. ' +
  '"language": the menu\'s main language as a two-letter ISO 639-1 code (en, zh, ja, ko, th, vi, es, fr, it, de, pt...). ' +
  '"dishes": every dish you can see on the menu, in reading order, from every section and column. List each dish once. Never invent a dish. ' +
  'A section heading is not a dish. "name": the dish title only, exactly as printed, in the original language and script, without description, number or price. ' +
  'Keep Traditional Chinese characters as printed. "nameEnglish": an English translation of the dish name (copy the name if it is already English).';

const MENU_SCHEMA = {
  type: 'object',
  properties: {
    language: { type: 'string' },
    dishes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          nameEnglish: { type: 'string' },
          ingredients: {
            type: 'array',
            items: {
              type: 'object',
              properties: { text: { type: 'string' }, english: { type: 'string' } },
              required: ['text', 'english'],
            },
          },
        },
        required: ['name', 'nameEnglish', 'ingredients'],
      },
    },
  },
  required: ['language', 'dishes'],
};

const MENU_SCHEMA_LITE = {
  type: 'object',
  properties: {
    language: { type: 'string' },
    dishes: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, nameEnglish: { type: 'string' } }, required: ['name', 'nameEnglish'] } },
  },
  required: ['language', 'dishes'],
};

/** Which read prompt and reply shape the device uses (switched by src/reading.ts flags; the default is build 9c). */
export interface ReadVariant { prompt: 'base' | 'v2'; schema: 'full' | 'lite' }
export const BASE_VARIANT: ReadVariant = { prompt: 'base', schema: 'full' };
const promptOf = (v: ReadVariant) => (v.schema === 'lite' ? MENU_PROMPT_LITE : v.prompt === 'v2' ? MENU_PROMPT_V2 : MENU_PROMPT);

const CREATE_OPTIONS = {
  expectedInputs: [{ type: 'text' as const, languages: ['en'] }, { type: 'image' as const }],
  expectedOutputs: [{ type: 'text' as const, languages: ['en'] }],
};

// App Check guards the cloud model against abuse (enforced for Firebase AI Logic).
// Live site: Fraud Defense (reCAPTCHA Enterprise) site key in VITE_RECAPTCHA_V3_KEY.
// Local development: the App Check debug provider; register the token it prints in the Firebase console.
function startAppCheck(a: FirebaseApp) {
  const siteKey = import.meta.env.VITE_RECAPTCHA_V3_KEY as string | undefined;
  // localhost is not a reCAPTCHA domain, so the dev server always uses the registered debug token.
  if (import.meta.env.DEV) {
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      (import.meta.env.VITE_APPCHECK_DEBUG_TOKEN as string | undefined) || true;
  }
  initializeAppCheck(a, {
    provider: new ReCaptchaEnterpriseProvider(siteKey || 'debug-only'),
    isTokenAutoRefreshEnabled: true,
  });
}

let app: FirebaseApp | undefined;
function getApp(): FirebaseApp {
  if (!app) {
    app = initializeApp(cloudConfigured
      ? cfg
      // Placeholder so the SDK can run on-device only. ONLY_ON_DEVICE never sends a network request.
      : { apiKey: 'local-only', projectId: 'local-only', appId: '1:0:web:local' });
    if (cloudConfigured) startAppCheck(app);
  }
  return app;
}

type LanguageModelApi = { availability(o?: unknown): Promise<string> };
const languageModel = () => (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel;

/** Thrown before any model is built or any photo is passed on, when Gemini Nano is not ready on this device. */
export class NanoUnavailableError extends Error {
  constructor(detail: string) {
    super(`The menu photo is read only by the on-device model (Gemini Nano in desktop Chrome), and it is not ready here (${detail}). ` +
      'The photo was not read and nothing was sent anywhere.');
    this.name = 'NanoUnavailableError';
  }
}

/**
 * Privacy guard for the photo path. Passes only when Gemini Nano reports "available". Run it BEFORE building the
 * hybrid model and before the photo goes into any generate call: a check after the call cannot undo a cloud request.
 */
export async function requireNano(): Promise<void> {
  const LM = languageModel();
  if (!LM) throw new NanoUnavailableError('this browser has no built-in model API');
  let status: string;
  try { status = await LM.availability(CREATE_OPTIONS); } catch { throw new NanoUnavailableError('the browser could not report its status'); }
  if (status !== 'available') throw new NanoUnavailableError(`status: ${status}`);
}

let menuModel: GenerativeModel | undefined;
let menuModelLite: GenerativeModel | undefined;
const cloudModels = new Map<string, GenerativeModel>();

function deviceModel(schema: object): GenerativeModel {
  const ai = getAI(getApp(), { backend: new GoogleAIBackend() });
  return getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: { createOptions: CREATE_OPTIONS, promptOptions: { responseConstraint: schema } },
  });
}

function getMenuModel(v: ReadVariant = BASE_VARIANT) { return v.schema === 'lite' ? (menuModelLite ??= deviceModel(MENU_SCHEMA_LITE)) : (menuModel ??= deviceModel(MENU_SCHEMA)); }
// The recipe reply shape. The same shape is given to the cloud model (Schema) and, as a JSON schema, to the on-device
// fallback (responseConstraint). Dish names go in the prompt; nothing else does.
const RATING_ENUM = ['usually', 'often', 'rarely', 'unknown'];
const LEVEL_ENUM = ['essential', 'common', 'possible'];
const RECIPE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    dishes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          confident: { type: 'boolean' },
          ratings: { type: 'array', items: { type: 'object', properties: { allergen: { type: 'string', enum: [...CLOUD_ALLERGEN_IDS] }, rating: { type: 'string', enum: RATING_ENUM }, why: { type: 'string' } }, required: ['allergen', 'rating', 'why'] } },
          ingredients: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, level: { type: 'string', enum: LEVEL_ENUM } }, required: ['name', 'level'] } },
        },
        required: ['name', 'confident', 'ratings', 'ingredients'],
      },
    },
  },
  required: ['dishes'],
};
const RECIPE_CREATE_OPTIONS = {
  expectedInputs: [{ type: 'text' as const, languages: ['en'] }],
  expectedOutputs: [{ type: 'text' as const, languages: ['en'] }],
};

/** The recipe model: PREFER_IN_CLOUD, one model object per model name (Remote Config may change the name). */
function getCloudModel(): GenerativeModel | undefined {
  if (!cloudConfigured) return undefined;
  const name = activeRecipeModel();
  let m = cloudModels.get(name);
  if (!m) {
    const ai = getAI(getApp(), { backend: new GoogleAIBackend() });
    m = getGenerativeModel(ai, {
      mode: InferenceMode.PREFER_IN_CLOUD,
      // The on-device fallback gets the same text-only prompt (dish names). It never gets a photo or the list.
      onDeviceParams: { createOptions: RECIPE_CREATE_OPTIONS, promptOptions: { responseConstraint: RECIPE_JSON_SCHEMA } },
      inCloudParams: {
        model: name,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: Schema.object({
            properties: {
              dishes: Schema.array({
                items: Schema.object({
                  properties: {
                    name: Schema.string(),
                    confident: Schema.boolean(),
                    // Rating for ALL allergen categories (fixed list, same for every user).
                    ratings: Schema.array({
                      items: Schema.object({
                        properties: {
                          allergen: Schema.enumString({ enum: [...CLOUD_ALLERGEN_IDS] }),
                          rating: Schema.enumString({ enum: RATING_ENUM }),
                          why: Schema.string(),
                        },
                      }),
                    }),
                    ingredients: Schema.array({
                      items: Schema.object({
                        properties: {
                          name: Schema.string(),
                          level: Schema.enumString({ enum: LEVEL_ENUM }),
                        },
                      }),
                    }),
                  },
                }),
              }),
            },
          }),
        },
      },
    });
    cloudModels.set(name, m);
  }
  return m;
}

// ---------- OR11: cloud read of the menu photo, only when the parent taps "Read with the cloud" ----------
/**
 * The request parts of a cloud read: the read instruction and the photo. NOTHING else: no allergy list, no child's name, no staff answer,
 * no saved visit, no restaurant name. Same image preparation as src/image.ts (the data URL comes from there) and the same instruction
 * and reply shape as the on-device read (promptOf(BASE_VARIANT), MENU_SCHEMA).
 */
export function cloudReadParts(imageDataUrl: string): [string, { type: 'inlineData'; inlineData: { data: string; mimeType: string } }] {
  const m = imageDataUrl.match(/^data:(image\/(?:jpeg|png));base64,(.+)$/);
  if (!m) throw new Error('Photo must be JPEG or PNG');
  return [promptOf(BASE_VARIANT), { type: 'inlineData', inlineData: { data: m[2], mimeType: m[1] } }];
}

const MENU_SCHEMA_CLOUD = () => Schema.object({
  properties: {
    language: Schema.string(),
    dishes: Schema.array({
      items: Schema.object({
        properties: {
          name: Schema.string(),
          nameEnglish: Schema.string(),
          ingredients: Schema.array({ items: Schema.object({ properties: { text: Schema.string(), english: Schema.string() } }) }),
        },
      }),
    }),
  },
});

const cloudReadModels = new Map<string, GenerativeModel>();
function getCloudReadModel(): GenerativeModel {
  const name = activeRecipeModel(); // the cloud model already used for the recipe lookup (Remote Config recipe_model)
  let m = cloudReadModels.get(name);
  if (!m) {
    const ai = getAI(getApp(), { backend: new GoogleAIBackend() });
    m = getGenerativeModel(ai, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: { model: name, generationConfig: { responseMimeType: 'application/json', responseSchema: MENU_SCHEMA_CLOUD() } },
    });
    cloudReadModels.set(name, m);
  }
  return m;
}

/** The cloud reader, as a DeviceEngine so the same pipeline, parser and labels run. Undefined when no Firebase config is present. */
export const cloudReadEngine: DeviceEngine | undefined = cloudConfigured
  ? {
      async readMenu(imageDataUrl) {
        const parts = cloudReadParts(imageDataUrl);
        const result = await getCloudReadModel().generateContent(parts);
        if (result.response.inferenceSource === InferenceSource.ON_DEVICE) throw new Error('Reply came from the device model, not the cloud');
        const text = result.response.text();
        if (!text) throw new Error('The cloud model sent no text');
        return text;
      },
    }
  : undefined;

// ---------- OR13: menu TEXT recognised on this device, sent to the cloud model to find the dish names (the photo never leaves) ----------
export const OCR_TEXT_MODE = 'ONLY_IN_CLOUD';
/** Same instruction as measured in kit/real-photos-private (tools/cloud.mjs TEXT_PROMPT). The text is the menu's own printed words, as an OCR program on this device recognised them. */
export const OCR_TEXT_PROMPT = 'Below is text that an on-device OCR program recognised from a photo of a restaurant menu. It has errors: broken or merged lines, wrong letters, noise, prices, headings, shop details. Reply with JSON only. "language": the menu\'s main language as a two-letter ISO 639-1 code (en, zh, ja, ko, th, vi, es, fr, it, de, pt...). "dishes": every dish name that the text shows, in the order of the text. List each dish once. Where the OCR obviously misspelled a dish name, give the name as the menu most likely prints it; never invent a dish that the text does not show. A section heading is not a dish; drinks are not dishes. "name": the dish title only, in the original language and script, without description, number or price. Keep Traditional Chinese characters as printed. "nameEnglish": an English translation of the dish name (copy the name if it is already English).\n\nOCR TEXT:\n';
export const MAX_OCR_TEXT_CHARS = 8000;

/** The request text of the OCR step: the instruction and the recognised menu text. NOTHING else: no photo, no allergy list, no child's name, no staff answer, no saved visit. */
export function ocrTextParts(ocrText: string): [string] {
  return [OCR_TEXT_PROMPT + ocrText.slice(0, MAX_OCR_TEXT_CHARS)];
}

const OCR_TEXT_SCHEMA = () => Schema.object({
  properties: {
    language: Schema.string(),
    dishes: Schema.array({ items: Schema.object({ properties: { name: Schema.string(), nameEnglish: Schema.string() } }) }),
  },
});

const ocrTextModels = new Map<string, GenerativeModel>();
function getOcrTextModel(): GenerativeModel {
  const name = activeRecipeModel();
  let m = ocrTextModels.get(name);
  if (!m) {
    const ai = getAI(getApp(), { backend: new GoogleAIBackend() });
    m = getGenerativeModel(ai, { mode: InferenceMode.ONLY_IN_CLOUD, inCloudParams: { model: name, generationConfig: { responseMimeType: 'application/json', responseSchema: OCR_TEXT_SCHEMA() } } });
    ocrTextModels.set(name, m);
  }
  return m;
}

/** Structures recognised menu text into dish names with the cloud model. Undefined when no Firebase config is present. */
export const ocrTextEngine: { structure(ocrText: string): Promise<string> } | undefined = cloudConfigured
  ? {
      async structure(ocrText) {
        await withTimeout(settingsReady, 2500).catch(() => undefined);
        const result = await getOcrTextModel().generateContent(ocrTextParts(ocrText));
        if (result.response.inferenceSource === InferenceSource.ON_DEVICE) throw new Error('Reply came from the device model, not the cloud');
        const text = result.response.text();
        if (!text) throw new Error('The cloud model sent no text');
        return text;
      },
    }
  : undefined;

// ---------- OR14: person-blurred photo AND the menu text recognised on this device, sent together to the cloud model ----------
export const BLUR_IMAGE_TEXT_MODE = 'ONLY_IN_CLOUD';
/** Same instruction as measured in kit/real-photos-private (tools/cloud2.mjs E1V2, runs e1b/e2b/e3b). Version 1 said "drinks are not dishes" and lost a cafe menu; this one does not. */
export const BLUR_IMAGE_TEXT_PROMPT = 'Read this restaurant menu photo. Below are the text lines that an on-device OCR program read from it. The lines have errors: broken or merged lines, wrong letters, noise, prices, headings, shop details. List the dishes, using the image to resolve unclear or missing lines. Reply with JSON only. "language": the menu\'s main language as a two-letter ISO 639-1 code (en, zh, ja, ko, th, vi, es, fr, it, de, pt...). "dishes": every dish on the menu, in reading order, from every section and column. List each dish once. Never invent a dish. A section heading is not a dish. "name": the dish title only, exactly as printed, in the original language and script, without description, number or price. Keep Traditional Chinese characters as printed. "nameEnglish": an English translation of the dish name (copy the name if it is already English).\n\nOCR TEXT LINES:\n';

/**
 * The request parts of the OR14 read: the instruction with the recognised menu text, and the photo AFTER the people in it were blurred on this device.
 * NOTHING else: no allergy list, no child's name, no staff answer, no saved visit, no restaurant name.
 */
export function blurImageTextParts(ocrText: string, blurredImageDataUrl: string): [string, { type: 'inlineData'; inlineData: { data: string; mimeType: string } }] {
  const m = blurredImageDataUrl.match(/^data:(image\/(?:jpeg|png));base64,(.+)$/);
  if (!m) throw new Error('Photo must be JPEG or PNG');
  return [BLUR_IMAGE_TEXT_PROMPT + ocrText.slice(0, MAX_OCR_TEXT_CHARS), { type: 'inlineData', inlineData: { data: m[2], mimeType: m[1] } }];
}

/**
 * OR18 (private_read_prompt = v2): the second request of the v2 read. The SAME blurred photo, NO recognised text. Same instruction as measured in
 * kit/real-photos-fresh2/tools/lite2.mjs variant img1 (pooled R+F+G: v1 + this read, merged, 91.7% vs 88.7% for v1 alone, US$0.0059 vs 0.0032 per menu).
 */
export const BLUR_IMAGE_ONLY_PROMPT = 'Read this restaurant menu photo. Reply with JSON only. "language": the menu\'s main language as a two-letter ISO 639-1 code (en, zh, ja, ko, th, vi, es, fr, it, de, pt...). "dishes": every dish you can see on the menu, in reading order, from every section and column. List each dish once. Never invent a dish. A section heading is not a dish. One dish name per entry. Do not append side choices, sizes or prices to a name (for example "rice / spaghetti" or "small / large" after the dish). Keep each printed name once, in its own language. If a dish is printed in two languages, give the first one printed as "name" and the other printed one as "nameEnglish". "name": the dish title only, exactly as printed, in the original language and script, without description, number or price. Keep Traditional Chinese characters as printed. "nameEnglish": the other printed name of the dish if it is printed in two languages; otherwise an English translation of the dish name (copy the name if it is already English).';
/** The request parts of the v2 second read: the instruction and the photo AFTER the people in it were blurred on this device. Nothing else (no text, no allergy list, no name, no staff answer). */
export function blurImageOnlyParts(blurredImageDataUrl: string): [string, { type: 'inlineData'; inlineData: { data: string; mimeType: string } }] {
  const m = blurredImageDataUrl.match(/^data:(image\/(?:jpeg|png));base64,(.+)$/);
  if (!m) throw new Error('Photo must be JPEG or PNG');
  return [BLUR_IMAGE_ONLY_PROMPT, { type: 'inlineData', inlineData: { data: m[2], mimeType: m[1] } }];
}

const blurImageTextModels = new Map<string, GenerativeModel>();
/** The model of the blurred-photo read: Remote Config private_read_model when set, else the recipe model. */
export const blurReadModel = (): string => devModel || getSettings().privateReadModel || getSettings().recipeModel;
/** OR15: the larger model of the escalation read (private_read_escalate). Measured: flash 91.8% held-out vs lite 83.7%, about 10 times the cost per read. */
export const ESCALATE_MODEL = 'gemini-3.5-flash';
function getBlurImageTextModel(model?: string): GenerativeModel {
  const name = model ?? blurReadModel();
  let m = blurImageTextModels.get(name);
  if (!m) {
    const ai = getAI(getApp(), { backend: new GoogleAIBackend() });
    m = getGenerativeModel(ai, { mode: InferenceMode.ONLY_IN_CLOUD, inCloudParams: { model: name, generationConfig: { responseMimeType: 'application/json', responseSchema: OCR_TEXT_SCHEMA() } } });
    blurImageTextModels.set(name, m);
  }
  return m;
}

/** Reads the dish names from the blurred photo and the recognised text in ONE request (no retry: the photo is sent once). Undefined when no Firebase config is present. */
export const blurImageTextEngine: { structure(ocrText: string, blurredImageDataUrl: string, model?: string): Promise<string> } | undefined = cloudConfigured
  ? {
      async structure(ocrText, blurredImageDataUrl, model) {
        await withTimeout(settingsReady, 2500).catch(() => undefined);
        const result = await getBlurImageTextModel(model).generateContent(blurImageTextParts(ocrText, blurredImageDataUrl));
        if (result.response.inferenceSource === InferenceSource.ON_DEVICE) throw new Error('Reply came from the device model, not the cloud');
        const text = result.response.text();
        if (!text) throw new Error('The cloud model sent no text');
        return text;
      },
    }
  : undefined;

/** OR18: the second request of the v2 read (blurred photo, no text). Same model as the first read. Undefined when no Firebase config is present. */
export const blurImageOnlyEngine: { structure(blurredImageDataUrl: string, model?: string): Promise<string> } | undefined = cloudConfigured
  ? {
      async structure(blurredImageDataUrl, model) {
        await withTimeout(settingsReady, 2500).catch(() => undefined);
        const result = await getBlurImageTextModel(model).generateContent(blurImageOnlyParts(blurredImageDataUrl));
        if (result.response.inferenceSource === InferenceSource.ON_DEVICE) throw new Error('Reply came from the device model, not the cloud');
        const text = result.response.text();
        if (!text) throw new Error('The cloud model sent no text');
        return text;
      },
    }
  : undefined;

// ---------- Remote Config (OR7a) ----------
let settingsReady: Promise<unknown> = Promise.resolve();
let remoteStarted = false;
const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> => new Promise<T>((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
  p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

/**
 * Fetch the app settings from Firebase Remote Config, once per page load, in the background. Never throws and never blocks:
 * with no Firebase config, no browser support, no network, no template on the server or a timeout, the built-in defaults stay.
 * Minimum fetch interval 5 minutes, so a change made in the console shows up on a reload within minutes.
 */
export function startRemoteSettings(): Promise<AppSettings> {
  if (remoteStarted || !cloudConfigured) return Promise.resolve(getSettings());
  remoteStarted = true;
  const work = (async () => {
    const base = getSettings();
    try {
      if (!(await remoteConfigSupported())) { setSettings({ ...base, note: 'Remote Config is not supported in this browser: built-in defaults in use' }); return; }
      const rc = getRemoteConfig(getApp());
      rc.settings.minimumFetchIntervalMillis = 5 * 60 * 1000;
      rc.settings.fetchTimeoutMillis = 6000;
      rc.defaultConfig = {
        [SETTING_KEYS.recipeModel]: base.recipeModel,
        [SETTING_KEYS.recipeCacheEnabled]: String(base.recipeCacheEnabled),
        [SETTING_KEYS.noticeRatio]: String(DEFAULT_NOTICE_RATIO),
        [SETTING_KEYS.cloudReadEnabled]: String(base.cloudReadEnabled),
        [SETTING_KEYS.privateReadMode]: base.privateReadMode,
        [SETTING_KEYS.privateReadModel]: base.privateReadModel,
        [SETTING_KEYS.privateReadEscalate]: String(base.privateReadEscalate),
        [SETTING_KEYS.privateReadPrompt]: base.privateReadPrompt,
      };
      await withTimeout(fetchAndActivate(rc), 8000);
      const values = getAll(rc);
      const raw: Record<string, unknown> = {};
      const remote: string[] = [];
      for (const [k, v] of Object.entries(values)) { raw[k] = v.asString(); if (v.getSource() === 'remote') remote.push(k); }
      setSettings(sanitiseSettings(raw, base, remote, new Date().toISOString().slice(11, 19) + ' UTC'));
    } catch (e) {
      setSettings({ ...base, source: 'defaults', note: `Remote Config could not be reached (${(e as Error).message.slice(0, 80)}): built-in defaults in use` });
    }
  })();
  settingsReady = work;
  return work.then(() => getSettings());
}

// Timeouts and the one retry live in src/pipeline.ts (withTimeoutRetry): device read 90 s, cloud 45 s.

export type DeviceStatus = 'unsupported' | 'downloadable' | 'downloading' | 'available' | 'ready' | 'error';

/** What the browser says about the built-in model (before any download). */
export async function deviceAvailability(): Promise<DeviceStatus> {
  const LM = languageModel();
  if (!LM) return 'unsupported';
  try {
    const a = await LM.availability(CREATE_OPTIONS);
    return a === 'unavailable' ? 'unsupported' : (a as DeviceStatus);
  } catch { return 'error'; }
}

/** Warm the on-device model. Needs a user gesture the first time the model must download. */
export async function warmDevice(onProgress?: (fraction: number) => void): Promise<void> {
  if (!languageModel()) throw new NanoUnavailableError('this browser has no built-in model API');
  await getMenuModel().initializeDeviceModel(onProgress);
}

/** The on-device reader for one read variant. Every variant checks Gemini Nano first (requireNano): the photo never goes to the cloud. */
export function deviceEngineFor(variant: ReadVariant): DeviceEngine {
  return {
  async readMenu(imageDataUrl, onPartial) {
    const m = imageDataUrl.match(/^data:(image\/(?:jpeg|png));base64,(.+)$/);
    if (!m) throw new Error('Photo must be JPEG or PNG');
    const parts = [promptOf(variant), { type: 'inlineData' as const, inlineData: { data: m[2], mimeType: m[1] } }];
    const run = async (): Promise<string> => {
      await requireNano(); // before getMenuModel(variant) and before the photo is used: no cloud request can be built for it
      if (!onPartial) {
        const result = await getMenuModel(variant).generateContent(parts);
        if (result.response.inferenceSource !== InferenceSource.ON_DEVICE) throw new Error('Reply did not come from the device model');
        return result.response.text();
      }
      // Streamed: the screen shows finished dishes while the model is still writing.
      const streamed = await getMenuModel(variant).generateContentStream(parts);
      let text = '';
      for await (const chunk of streamed.stream) {
        text += chunk.text();
        onPartial(text);
      }
      const final = await streamed.response;
      if (final.inferenceSource !== InferenceSource.ON_DEVICE) throw new Error('Reply did not come from the device model');
      return final.text() || text;
    };
    return run();
  },
  };
}

export const deviceEngine: DeviceEngine = deviceEngineFor(BASE_VARIANT);

/** Undefined when no Firebase config is present ("cloud step off"). */
export const cloudEngine: CloudEngine | undefined = cloudConfigured
  ? {
      async recipes(payload: CloudPayload): Promise<RecipeReply> {
        // Give a Remote Config fetch that is already running a moment to finish, so the first lookup uses the server's model name.
        await withTimeout(settingsReady, 2500).catch(() => undefined);
        const model = getCloudModel()!;
        const result = await model.generateContent(payload.prompt);
        const src = result.response.inferenceSource;
        if (src === InferenceSource.IN_CLOUD) return { text: result.response.text(), source: 'cloud' };
        // PREFER_IN_CLOUD: the cloud could not be reached, the on-device model answered the same dish-names-only text.
        if (src === InferenceSource.ON_DEVICE) return { text: result.response.text(), source: 'device' };
        throw new Error('Reply did not say which model answered');
      },
    }
  : undefined;
