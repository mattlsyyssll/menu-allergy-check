import { describe, expect, it } from 'vitest';
import { STEPS, canEnter, nextStep, prevStep, progressLabel, progressPercent } from '../src/steps';
import {
  DEFAULT_NAME, MAX_PROFILES, OLD_LIST_KEY, PROFILES_KEY, activeProfile, addProfile, loadStore, removeActive, renameActive,
  saveStore, setActive, toList, updateActiveList,
} from '../src/profiles';
import { SPEECH_LANG, cardBlocks, cardFileName, cardText } from '../src/card';

function memory(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m };
}

describe('four steps', () => {
  it('has the four steps in order', () => {
    expect(STEPS.map((s) => s.short)).toEqual(['List', 'Photo', 'Result', 'Waiter']);
  });
  it('opens a step only when its input exists', () => {
    expect(canEnter(1, { hasList: false, hasResults: false })).toBe(true);
    expect(canEnter(2, { hasList: false, hasResults: false })).toBe(false);
    expect(canEnter(2, { hasList: true, hasResults: false })).toBe(true);
    expect(canEnter(3, { hasList: true, hasResults: false })).toBe(false);
    expect(canEnter(3, { hasList: true, hasResults: true })).toBe(true);
  });
  it('step 4 (the waiter card) opens from the list alone', () => {
    expect(canEnter(4, { hasList: true, hasResults: false })).toBe(true);
    expect(canEnter(4, { hasList: false, hasResults: true })).toBe(false);
  });
  it('next skips a step that cannot open and stays at the end', () => {
    expect(nextStep(2, { hasList: true, hasResults: false })).toBe(4);
    expect(nextStep(2, { hasList: true, hasResults: true })).toBe(3);
    expect(nextStep(4, { hasList: true, hasResults: true })).toBe(4);
    expect(prevStep(1)).toBe(1);
    expect(prevStep(3)).toBe(2);
  });
  it('shows progress', () => {
    expect(progressLabel(2)).toBe('Step 2 of 4: Menu photo');
    expect([1, 2, 3, 4].map((s) => progressPercent(s as 1 | 2 | 3 | 4))).toEqual([25, 50, 75, 100]);
  });
});

describe('saved lists for more than one child', () => {
  it('starts with one empty child', () => {
    const s = loadStore(memory());
    expect(s.profiles).toHaveLength(1);
    expect(activeProfile(s).name).toBe(DEFAULT_NAME);
    expect(toList(activeProfile(s))).toEqual({ allergens: [], custom: [] });
  });
  it('turns the list saved by older builds into the first child', () => {
    const s = loadStore(memory({ [OLD_LIST_KEY]: JSON.stringify({ allergens: ['peanut', 'shellfish'], custom: ['kiwi'] }) }));
    expect(activeProfile(s).allergens).toEqual(['peanut', 'crustacean', 'mollusc']);
    expect(activeProfile(s).custom).toEqual(['kiwi']);
  });
  it('keeps two children apart and survives a reload', () => {
    const mem = memory();
    let s = loadStore(mem);
    s = updateActiveList(renameActive(s, 'Mia'), { allergens: ['peanut'], custom: [] });
    s = addProfile(s, 'Leo');
    s = updateActiveList(s, { allergens: ['milk', 'egg'], custom: ['kiwi'] });
    saveStore(mem, s);
    const back = loadStore(mem);
    expect(back.profiles.map((p) => p.name)).toEqual(['Mia', 'Leo']);
    expect(activeProfile(back).allergens).toEqual(['milk', 'egg']);
    const mia = setActive(back, back.profiles[0].id);
    expect(toList(activeProfile(mia))).toEqual({ allergens: ['peanut'], custom: [] });
  });
  it('removes a child, and clears (does not delete) the last one', () => {
    let s = addProfile(loadStore(memory()), 'Leo');
    s = removeActive(s);
    expect(s.profiles).toHaveLength(1);
    s = updateActiveList(s, { allergens: ['soy'], custom: [] });
    s = removeActive(s);
    expect(s.profiles).toHaveLength(1);
    expect(activeProfile(s).allergens).toEqual([]);
  });
  it('limits the number of children and ignores a bad saved value', () => {
    let s = loadStore(memory());
    for (let i = 0; i < 20; i++) s = addProfile(s, `K${i}`);
    expect(s.profiles).toHaveLength(MAX_PROFILES);
    const bad = loadStore(memory({ [PROFILES_KEY]: '{not json' }));
    expect(bad.profiles).toHaveLength(1);
  });
  it('ids stay unique after a removal', () => {
    let s = addProfile(addProfile(loadStore(memory()), 'B'), 'C');
    s = setActive(s, s.profiles[1].id);
    s = removeActive(s);
    s = addProfile(s, 'D');
    expect(new Set(s.profiles.map((p) => p.id)).size).toBe(s.profiles.length);
  });
});

describe('waiter card', () => {
  const base = { childName: 'Mia', list: { allergens: ['peanut' as const], custom: ['kiwi'] }, menuLang: 'es' as const, parentLang: 'en' as const, flagged: ['Pad Thai'] };
  it('has the menu language first and the parent language second', () => {
    const b = cardBlocks(base);
    expect(b.map((x) => x.lang)).toEqual(['es', 'en']);
    expect(b[0].text).toMatch(/cacahuetes/);
    expect(b[0].text).toContain('kiwi');
    expect(b[0].text).toContain('"Pad Thai"');
    expect(b[1].text).toMatch(/peanuts/);
  });
  it('has one block when both languages are the same', () => {
    expect(cardBlocks({ ...base, menuLang: 'en' })).toHaveLength(1);
  });
  it('works from the list alone (no menu, no dishes)', () => {
    const b = cardBlocks({ ...base, flagged: [] });
    expect(b[0].text).toMatch(/cacahuetes/);
    expect(b[0].text).not.toContain('Pad Thai');
  });
  it('makes a text file for every one of the 7 languages', () => {
    for (const lang of ['en', 'zh', 'es', 'fr', 'it', 'ja', 'th'] as const) {
      const t = cardText({ ...base, menuLang: lang, parentLang: 'en' });
      expect(t).toContain('Allergy card for Mia');
      expect(t.length).toBeGreaterThan(80);
    }
  });
  it('has a speech language for each card language', () => {
    expect(Object.keys(SPEECH_LANG).sort()).toEqual(['en', 'es', 'fr', 'it', 'ja', 'th', 'zh']);
    expect(SPEECH_LANG.zh).toBe('zh-CN');
  });
  it('builds a safe file name', () => {
    expect(cardFileName('Mia R.')).toBe('allergy-card-mia-r.txt');
    expect(cardFileName('???')).toBe('allergy-card-child.txt');
    expect(cardFileName('小明')).toBe('allergy-card-小明.txt');
  });
});
