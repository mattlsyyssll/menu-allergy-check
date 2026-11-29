// OR36: the open-question guard. Every question template, in every language and for every topic, must be open (not leading).
// The rule is written in the comment above QUESTION in src/kitchen.ts.
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../src/core/core';
import { QUESTION, openQuestionProblems, type Topic } from '../src/kitchen';

const TOPICS: Topic[] = ['sauce', 'stock', 'batter', 'garnish', 'shared', 'ingredient', 'general'];

describe('open questions only', () => {
  it('the template table covers every language and topic', () => {
    for (const l of LANGUAGES) for (const t of TOPICS) expect(QUESTION[l.code][t], `${l.code}/${t}`).toBeTruthy();
  });
  for (const l of LANGUAGES) {
    for (const t of TOPICS) {
      it(`${l.code}/${t} is an open question that does not name the allergen in the question part`, () => {
        expect(openQuestionProblems(l.code, QUESTION[l.code][t])).toEqual([]);
      });
    }
  }
  it('the guard rejects leading yes/no wording (the old templates)', () => {
    const bad: [Parameters<typeof openQuestionProblems>[0], string][] = [
      ['en', 'Does the sauce or marinade of "{d}" contain {a}?'],
      ['en', 'Is the stock of "{d}" made with {a}, right?'],
      ['en', 'What is in "{d}", right?'],
      ['en', 'What is in "{d}" with {a}?'],
      ['zh', '“{d}”的酱汁或腌料里有{a}吗？'],
      ['zh', '“{d}”的酱汁里有什么吗？请告诉我{a}。'],
      ['es', '¿La salsa de "{d}" lleva {a}?'],
      ['fr', 'La sauce de « {d} » contient-elle {a} ?'],
      ['it', 'La salsa di "{d}" contiene {a}?'],
      ['ja', '「{d}」のソースに{a}は入っていますか？'],
      ['th', 'ซอสของ "{d}" มี{a}หรือไม่'],
    ];
    for (const [lang, tpl] of bad) expect(openQuestionProblems(lang, tpl).length, `${lang}: ${tpl}`).toBeGreaterThan(0);
  });
  it('a template without the dish or the allergen is rejected', () => {
    expect(openQuestionProblems('en', 'What is in the sauce? Please tell me if it contains {a}.')).toContain('does not name the dish ({d})');
    expect(openQuestionProblems('en', 'What is in "{d}"?')).toContain('does not name the allergen ({a})');
  });
});
