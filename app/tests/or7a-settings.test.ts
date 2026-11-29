// OR7a item 2 (settings) and the page wiring: safe defaults, per-value validation, the notice ratio, and what the page shows.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_NOTICE_RATIO, DEFAULT_RECIPE_MODEL, SETTING_KEYS, defaultSettings, isValidModel, sanitiseSettings } from '../src/settings';
import { assessCoverage, explainedLines } from '../src/coverage';

const base = defaultSettings({});

describe('settings defaults and validation', () => {
  it('built-in defaults', () => {
    expect(base).toMatchObject({ recipeModel: DEFAULT_RECIPE_MODEL, recipeCacheEnabled: true, noticeRatio: DEFAULT_NOTICE_RATIO, source: 'defaults' });
  });
  it('the build setting VITE_CLOUD_MODEL is the default model when valid, else the fixed default', () => {
    expect(defaultSettings({ VITE_CLOUD_MODEL: 'gemini-2.5-flash' }).recipeModel).toBe('gemini-2.5-flash');
    expect(defaultSettings({ VITE_CLOUD_MODEL: 'not a model' }).recipeModel).toBe(DEFAULT_RECIPE_MODEL);
    expect(defaultSettings({ VITE_CLOUD_MODEL: '' }).recipeModel).toBe(DEFAULT_RECIPE_MODEL);
  });
  it('model names: Gemini ids only', () => {
    for (const ok of ['gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-9-test']) expect(isValidModel(ok)).toBe(true);
    for (const bad of ['', 'gpt-4', 'gemini-', 'gemini-x y', 'gemini-../x', 'gemini-' + 'a'.repeat(80), 42, null]) expect(isValidModel(bad)).toBe(false);
  });
  it('each value is validated alone: a good one is kept when its neighbours are bad', () => {
    const s = sanitiseSettings({ [SETTING_KEYS.recipeModel]: 'gemini-9-test', [SETTING_KEYS.recipeCacheEnabled]: 'banana', [SETTING_KEYS.noticeRatio]: '99' }, base, [SETTING_KEYS.recipeModel]);
    expect(s.recipeModel).toBe('gemini-9-test');
    expect(s.recipeCacheEnabled).toBe(true);
    expect(s.noticeRatio).toBe(1.4);
    expect(s.source).toBe('remote');
  });
  it('booleans and ratios from strings', () => {
    for (const [v, want] of [['true', true], ['TRUE', true], ['1', true], ['false', false], ['off', false], ['0', false]] as const)
      expect(sanitiseSettings({ [SETTING_KEYS.recipeCacheEnabled]: v }, base, ['recipe_cache_enabled']).recipeCacheEnabled).toBe(want);
    expect(sanitiseSettings({ [SETTING_KEYS.noticeRatio]: '1.234' }, base, ['notice_ratio']).noticeRatio).toBe(1.23);
    expect(sanitiseSettings({ [SETTING_KEYS.noticeRatio]: '0.5' }, base, ['notice_ratio']).noticeRatio).toBe(1.4);
    expect(sanitiseSettings({ [SETTING_KEYS.noticeRatio]: '' }, base, ['notice_ratio']).noticeRatio).toBe(1.4);
  });
  it('with no remote key the source stays "defaults"', () => {
    expect(sanitiseSettings({ recipe_model: 'gemini-x1' }, base, []).source).toBe('defaults');
  });
  it('an unknown key from the server is ignored', () => {
    const s = sanitiseSettings({ surprise: 'x' }, base, ['surprise']);
    expect(s.source).toBe('defaults');
    expect(s).toMatchObject({ recipeModel: base.recipeModel });
  });
});

describe('the notice ratio setting reaches the notice rule', () => {
  const dishes = Array.from({ length: 6 }, (_, i) => ({ dish: { name: `d${i}`, ingredients: [] as string[] }, decision: null, state: 'done' as const }));
  const flags = { shortRead: false, partsFailed: false, deviceFailed: false };
  const lines = Math.ceil(1.5 * explainedLines(dishes) + 2); // fires at ratio 1.4, not at 2.0
  it('default ratio 1.4 fires, a ratio of 2.0 from Remote Config stays quiet, same photo', () => {
    expect(assessCoverage({ dishes, readFlags: flags }, lines).incomplete).toBe(true);
    expect(assessCoverage({ dishes, readFlags: flags }, lines, 2.0).incomplete).toBe(false);
  });
});

describe('what the page shows (source scan of main.ts and index.html)', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  it('"What left this device" names the mode of each step and the settings in use', () => {
    expect(main).toContain('PHOTO_MODE');
    expect(main).toContain('RECIPE_MODE');
    expect(main).toMatch(/App settings \(Remote Config\)/);
    expect(main).toMatch(/Recipe cache:/);
  });
  it('each dish shows "from cache" or "looked up now"', () => {
    expect(main).toMatch(/Recipe: from cache/);
    expect(main).toMatch(/Recipe: looked up now by the cloud model/);
  });
  it('the notice uses the setting, the run uses the cache setting and the active model', () => {
    expect(main).toMatch(/assessCoverage\(s, [^)]*getSettings\(\)\.noticeRatio\)/);
    expect(main).toMatch(/cache: getSettings\(\)\.recipeCacheEnabled \? recipeCache : undefined/);
    expect(main).toMatch(/recipeModel: activeRecipeModel\(\)/);
  });
  it('Remote Config starts once from the page, not from the library code', () => {
    expect(main).toMatch(/void startRemoteSettings\(\)/);
    const ai = readFileSync(new URL('../src/ai.ts', import.meta.url), 'utf8');
    expect(ai.match(/(?<!function )startRemoteSettings\(\)/g)?.length ?? 0).toBe(0);
  });
  it('the photo engines still go through requireNano and the photo model is ONLY_ON_DEVICE', () => {
    const ai = readFileSync(new URL('../src/ai.ts', import.meta.url), 'utf8');
    expect(ai).toMatch(/mode: InferenceMode\.ONLY_ON_DEVICE/);
    expect(ai).toMatch(/await requireNano\(\);/);
    expect(ai).toMatch(/mode: InferenceMode\.PREFER_IN_CLOUD/);
    // OR11: the one ONLY_IN_CLOUD model is the cloud read, built only by getCloudReadModel (used by the engine behind the "Read with the cloud" button).
    // OR13: the second ONLY_IN_CLOUD model is the text step of ocr_text_cloud, built only by getOcrTextModel; its request is ocrTextParts (the recognised text, no photo).
    // OR14: the third is the blurred-photo-plus-text step of blur_image_text_cloud, built only by getBlurImageTextModel; its request is blurImageTextParts (blurred photo and recognised text, nothing else).
    expect(ai.match(/mode: InferenceMode\.ONLY_IN_CLOUD/g)?.length ?? 0).toBe(3);
    expect(ai).toMatch(/function getBlurImageTextModel[\s\S]*?mode: InferenceMode\.ONLY_IN_CLOUD/);
    expect(ai).toMatch(/getBlurImageTextModel\(model\)\.generateContent\(blurImageTextParts\(ocrText, blurredImageDataUrl\)\)/);
    expect(ai).toMatch(/function getCloudReadModel[\s\S]*?mode: InferenceMode\.ONLY_IN_CLOUD/);
    expect(ai).toMatch(/function getOcrTextModel[\s\S]*?mode: InferenceMode\.ONLY_IN_CLOUD/);
    expect(ai).toMatch(/getOcrTextModel\(\)\.generateContent\(ocrTextParts\(ocrText\)\)/);
    // the on-device photo reader never uses it
    expect(ai.slice(ai.indexOf('export function deviceEngineFor'), ai.indexOf('export const deviceEngine:'))).not.toMatch(/ONLY_IN_CLOUD|getCloudReadModel|cloudReadEngine/);
  });
  it('the table on the page says the typed route works on a phone', () => {
    expect(html).toMatch(/Type or paste a menu[^<]*<\/td><td>Works<\/td>/);
  });
});
