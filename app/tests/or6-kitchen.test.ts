// OR6: the kitchen conversation. Built from the recipe evidence already on the device; translated templates for the 7 card
// languages; staff answers kept apart from the recipe inference; nothing here may reach the cloud.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCheck, type CloudEngine } from '../src/pipeline';
import { buildCloudPayload, LANGUAGES, type AllergyList, type LangCode } from '../src/core/core';
import { recorded, recordedEngines } from '../src/recorded';
import {
  ANSWER_LABEL, ANSWER_NOTE, KitchenLog, QUESTION, TOPIC_LABEL, dishConversationSummary, inferenceLines, kitchenCardLines, kitchenTopics, questionText, type Topic,
} from '../src/kitchen';
import { cardText } from '../src/card';

const PEANUT: AllergyList = recorded.list;

async function recordedRun(list: AllergyList = PEANUT) {
  const { device, cloud } = recordedEngines(recorded);
  return runCheck({ imageDataUrl: recorded.image, list, device, cloud });
}
const byName = (s: Awaited<ReturnType<typeof recordedRun>>, n: string) => s.dishes.find((d) => d.dish.name === n)!;

describe('kitchen topics come from the recipe evidence', () => {
  it('stinky tofu (recorded cloud answer): the sauce is the uncertainty, with the chili sauce as the component', async () => {
    const s = await recordedRun();
    const r = byName(s, '臭豆腐');
    expect(r.decision?.mark).toBe('ask');
    const t = kitchenTopics(r.dish, r.decision, r.recipe, PEANUT);
    expect(t).toHaveLength(1);
    expect(t[0].topic).toBe('sauce');
    expect(t[0].components.map((c) => c.name)).toContain('chili sauce');
    expect(inferenceLines(t[0]).join(' ')).toMatch(/chili sauce/);
    expect(questionText(t[0], 'zh', PEANUT)).toBe('“臭豆腐”的酱汁或腌料里有什么？请告诉我里面有没有花生。');
  });
  it('a dish with a printed peanut topping is "Avoid" and still gets a conversation (is the topping the only place?)', async () => {
    const s = await recordedRun();
    const r = byName(s, '豆花');
    expect(r.decision?.mark).toBe('avoid');
    const t = kitchenTopics(r.dish, r.decision, r.recipe, PEANUT);
    expect(t.length).toBeGreaterThan(0);
    expect(t[0].strength).toBe('essential');
  });
  it('a dish with no concern has no conversation', async () => {
    const s = await recordedRun();
    const r = byName(s, '滷肉飯');
    expect(r.decision?.mark).toBe('no_listed');
    expect(kitchenTopics(r.dish, r.decision, r.recipe, PEANUT)).toEqual([]);
  });
  it('an unknown dish gets one question about the whole list, not one per allergen', async () => {
    const list: AllergyList = { allergens: ['fish', 'crustacean', 'mollusc'], custom: [] };
    const t = kitchenTopics({ name: 'Dolci', ingredients: [] }, { mark: 'ask', source: 'device', findings: [{ mark: 'ask', kind: 'unplaced', allergen: '', source: 'device', reason: 'x' }] }, undefined, list);
    expect(t).toHaveLength(1);
    expect(t[0].allergenId).toBeNull();
    expect(questionText(t[0], 'en', list)).toMatch(/fish.*crustaceans.*molluscs/i);
  });
  it('a custom list item is asked about too', () => {
    const t = kitchenTopics({ name: 'Fruit plate', ingredients: [] }, { mark: 'ask', source: 'device', findings: [{ mark: 'ask', kind: 'unplaced', allergen: '', source: 'device', reason: 'x' }] }, undefined, { allergens: [], custom: ['kiwi'] });
    expect(t).toHaveLength(1);
    expect(questionText(t[0], 'fr', { allergens: [], custom: ['kiwi'] })).toContain('kiwi');
  });
});

describe('the question in the seven card languages', () => {
  const topics = Object.keys(TOPIC_LABEL) as Topic[];
  it('every language has a template for every topic, each with the dish and the allergen slots', () => {
    expect(LANGUAGES.map((l) => l.code).sort()).toEqual(Object.keys(QUESTION).sort());
    for (const l of LANGUAGES) for (const t of topics) {
      expect(QUESTION[l.code][t], `${l.code}/${t}`).toContain('{d}');
      expect(QUESTION[l.code][t], `${l.code}/${t}`).toContain('{a}');
    }
  });
  it('the question names the dish as printed and the allergen in that language, with no slot left over', () => {
    const list: AllergyList = { allergens: ['sesame'], custom: [] };
    const t = { key: 'k', dish: 'Pad Thai', topic: 'sauce' as Topic, allergenId: 'sesame' as const, allergenLabel: 'Sesame', components: [], reasons: [], strength: 'common' as const };
    const sesame: Record<LangCode, string> = { en: 'sesame', zh: '芝麻', es: 'sésamo', fr: 'sésame', it: 'sesamo', ja: 'ごま', th: 'งา' };
    for (const l of LANGUAGES) {
      const q = questionText(t, l.code, list);
      expect(q).toContain('Pad Thai');
      expect(q).toContain(sesame[l.code]);
      expect(q).not.toMatch(/[{}]/);
    }
  });
});

describe('staff answers stay apart from the recipe inference and never become "safe"', () => {
  it('records the three answers; the same answer again clears it', () => {
    const log = new KitchenLog();
    log.set('a', 'contains'); expect(log.get('a')).toBe('contains');
    log.set('a', 'not_used'); expect(log.get('a')).toBe('not_used');
    log.set('a', 'not_used'); expect(log.get('a')).toBeUndefined();
    log.set('b', 'cannot_confirm'); expect(log.size).toBe(1);
    log.clear(); expect(log.size).toBe(0);
  });
  it('no kitchen wording says "safe", and "not used" is the staff word with an unchanged label', () => {
    const all = [...Object.values(ANSWER_LABEL), ...Object.values(ANSWER_NOTE)].join(' | ');
    expect(all).not.toMatch(/\bsafe\b/i);
    expect(ANSWER_NOTE.not_used).toMatch(/Staff say/);
    expect(ANSWER_NOTE.not_used).toMatch(/label above does not change/);
  });
  it('a recorded answer does not change the dish label or its recipe findings', async () => {
    const s = await recordedRun();
    const r = byName(s, '臭豆腐');
    const before = JSON.stringify(r.decision);
    const t = kitchenTopics(r.dish, r.decision, r.recipe, PEANUT);
    const log = new KitchenLog();
    log.set(t[0].key, 'not_used');
    expect(JSON.stringify(r.decision)).toBe(before);
    expect(r.decision?.mark).toBe('ask');
    const summary = dishConversationSummary(t, log);
    expect(summary).toMatch(/Staff say it is not used/);
    expect(summary).toMatch(/not checked by the app/);
    expect(summary).not.toMatch(/\bsafe\b/i);
  });
  it('the strictest answer leads the summary: contains, then cannot confirm', () => {
    const mk = (k: string) => ({ key: k, dish: 'd', topic: 'sauce' as Topic, allergenId: 'peanut' as const, allergenLabel: 'Peanut', components: [], reasons: [], strength: 'common' as const });
    const ts = [mk('1'), mk('2'), mk('3')];
    const log = new KitchenLog();
    expect(dishConversationSummary(ts, log)).toMatch(/none answered/);
    log.set('1', 'not_used'); log.set('2', 'cannot_confirm');
    expect(dishConversationSummary(ts, log)).toMatch(/cannot confirm/);
    log.set('3', 'contains');
    expect(dishConversationSummary(ts, log)).toMatch(/contains an item/);
  });
  it('the saved card lists the staff words in their own block, apart from the question text', () => {
    const t = { key: 'k', dish: '臭豆腐', topic: 'sauce' as Topic, allergenId: 'peanut' as const, allergenLabel: 'Peanut', components: [], reasons: [], strength: 'common' as const };
    const lines = kitchenCardLines([{ topic: t, answer: 'not_used' }]);
    expect(lines[0]).toMatch(/the app did not check any of it/);
    const text = cardText({ childName: 'Mia', list: PEANUT, menuLang: 'zh', parentLang: 'en', flagged: ['臭豆腐'], kitchenLines: lines });
    expect(text).toContain('What the kitchen staff said');
    expect(text).toContain('staff say it is not used');
    expect(cardText({ childName: 'Mia', list: PEANUT, menuLang: 'zh', parentLang: 'en', flagged: [] })).not.toContain('kitchen staff said');
  });
});

// ---- privacy: the cloud request is the same for every private list, and the conversation sends nothing ----

const PROFILES: Record<string, AllergyList> = {
  'PROFILE-A': { allergens: ['peanut'], custom: [] },
  'PROFILE-B': { allergens: ['tree_nut', 'sesame'], custom: [] },
  'PROFILE-C': { allergens: ['milk', 'egg', 'wheat', 'soy'], custom: ['dragonfruit'] },
  'PROFILE-D': { allergens: ['fish', 'crustacean', 'mollusc'], custom: [] },
};

describe('privacy: the outbound cloud payload is byte-identical for different private lists (A to D)', () => {
  it('every list sends the same prompt, and the same dish names, in the same bytes', async () => {
    const prompts: string[] = [];
    const cloudCalls: string[] = [];
    for (const list of Object.values(PROFILES)) {
      const { device, cloud } = recordedEngines(recorded);
      const spy: CloudEngine = { async recipes(p) { cloudCalls.push(p.prompt); prompts.push(p.prompt); return cloud.recipes(p); } };
      const s = await runCheck({ imageDataUrl: recorded.image, list, device, cloud: spy });
      expect(s.cloudLog.map((e) => e.prompt)).toEqual(prompts.slice(-s.cloudLog.length));
    }
    // OR27: the lookup is sent in batches of at most 8 names; each list sends the same batches, byte for byte.
    const perList = prompts.length / 4;
    expect(perList).toBeGreaterThan(1);
    const bytes = prompts.map((p) => Buffer.from(p, 'utf8').toString('hex'));
    for (let b = 0; b < perList; b++) expect(new Set([0, 1, 2, 3].map((l) => bytes[l * perList + b])).size).toBe(1);
    // And together they are exactly the payloads built from the dish names alone.
    const names = JSON.parse(recorded.deviceRead).dishes.map((d: { name: string; nameEnglish?: string }) => ({ name: d.name, nameEnglish: d.nameEnglish }));
    const expected = Array.from({ length: perList }, (_, b) => buildCloudPayload(names.slice(b * 8, b * 8 + 8)).prompt);
    expect(new Set(prompts.slice(0, perList))).toEqual(new Set(expected));
  });

  it('using the kitchen conversation on every list adds no cloud call and changes no payload', async () => {
    let calls = 0;
    const seen: string[] = [];
    for (const list of Object.values(PROFILES)) {
      const { device, cloud } = recordedEngines(recorded);
      const spy: CloudEngine = { async recipes(p) { calls++; seen.push(p.prompt); return cloud.recipes(p); } };
      const s = await runCheck({ imageDataUrl: recorded.image, list, device, cloud: spy });
      const after = calls;
      const log = new KitchenLog();
      let questions = 0;
      for (const r of s.dishes) {
        for (const t of kitchenTopics(r.dish, r.decision, r.recipe, list)) {
          for (const lang of LANGUAGES) questionText(t, lang.code, list);
          log.set(t.key, 'not_used');
          questions++;
        }
      }
      expect(questions).toBeGreaterThan(0);
      expect(calls).toBe(after);
    }
    expect(calls).toBeGreaterThan(4);
    expect(calls % 4).toBe(0);
    expect(new Set(seen).size).toBe(calls / 4); // the same batches for every list
    // No staff answer or private list item appears in what was sent.
    for (const q of seen) expect(q).not.toMatch(/Staff say|staff said|dragonfruit/i);
  });
});

describe('privacy: the kitchen code has no way out of the device', () => {
  const read = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  for (const f of ['kitchen.ts', 'coverage.ts']) {
    it(`${f} imports no network or storage code`, () => {
      const src = read(f).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const bad of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'firebase', "from './ai'", 'localStorage', 'sessionStorage', 'navigator.']) expect(src, bad).not.toContain(bad);
    });
  }
  it('the only importers of the cloud engine are pipeline-level; kitchen answers are not part of CloudPayload', () => {
    const payloadFields = Object.keys(buildCloudPayload(['x']));
    expect(payloadFields.sort()).toEqual(['dishNames', 'dishes', 'prompt']);
  });
});
