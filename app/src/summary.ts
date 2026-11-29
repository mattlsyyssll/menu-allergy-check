// OR36: "Your check for this meal". The end-of-visit summary: every dish marked "Avoid" or "Ask the kitchen", each with ONE stamp
// for the mark and ONE stamp for what the staff said, the question asked, the staff answer and the round count.
//
// Two separate things, never merged: the MARK is set on this device from the menu and the recipe lookup; it is never lowered by a
// staff answer (so an "Avoid" dish keeps its "Avoid" stamp even when the staff say it is not used). The STAFF stamp is the
// parent's note of what the staff said. The words "Staff confirmed: none of your list" are the staff's word recorded by the
// parent, not a check by the app. Text labels and a glyph carry every stamp; colour is never the only signal.
//
// Privacy: built on the device from the results and the kitchen log. Imports no network code. Nothing here is sent anywhere
// except through the existing handover share (src/handover.ts) when the parent presses the button.

import { MARK_LABEL, type AllergyList, type LangCode, type Mark } from './core/core';
import { ANSWER_LABEL, TOPIC_LABEL, kitchenTopics, nextQuestion, questionText, roundOf, staffStatus, type KitchenLog, type StaffStatus } from './kitchen';
import type { DishResult } from './pipeline';

export interface Stamp { kind: string; label: string; glyph: string }

/** The mark stamp: the label of the dish, never lowered by an answer. */
export function markStamp(mark: Mark): Stamp {
  return mark === 'avoid' ? { kind: 'avoid', label: MARK_LABEL.avoid, glyph: '✖' } : { kind: 'ask', label: MARK_LABEL.ask, glyph: '?' };
}

/** The staff stamp: what the staff said, as the parent recorded it. */
export const STAFF_STAMP: Record<StaffStatus, Stamp> = {
  not_asked: { kind: 'not_asked', label: 'Not asked yet', glyph: '…' },
  contains: { kind: 'staff_contains', label: 'Staff: contains', glyph: '✖' },
  cannot_confirm: { kind: 'staff_unsure', label: 'Staff: cannot confirm', glyph: '?' },
  none_of_list: { kind: 'staff_none', label: 'Staff confirmed: none of your list', glyph: '✓' },
  partly: { kind: 'partly', label: 'Staff: some questions still open', glyph: '…' },
};

export interface SummaryAsked { topic: string; question: string; parentQuestion?: string; answer: string }
export interface SummaryDish {
  name: string;
  mark: Mark;
  markStamp: Stamp;
  staffStamp: Stamp;
  /** "Asked 2 of 3" */
  round: string;
  asked: SummaryAsked[];
  /** The question still to ask (in the menu's language), if any. */
  next?: { question: string; again: boolean };
}

/** The dishes marked "Avoid" first, then "Ask the kitchen", in menu order inside each group. */
export function summaryDishes(results: DishResult[], list: AllergyList, menuLang: LangCode, parentLang: LangCode, log: KitchenLog): SummaryDish[] {
  const out: SummaryDish[] = [];
  for (const r of results) {
    if (!r.decision || r.decision.mark === 'no_listed') continue;
    const topics = kitchenTopics(r.dish, r.decision, r.recipe, list);
    const asked: SummaryAsked[] = [];
    for (const t of topics) {
      const a = log.get(t.key);
      if (!a) continue;
      asked.push({
        topic: `${TOPIC_LABEL[t.topic]}: ${t.allergenLabel}`,
        question: questionText(t, menuLang, list),
        ...(parentLang !== menuLang ? { parentQuestion: questionText(t, parentLang, list) } : {}),
        answer: ANSWER_LABEL[a],
      });
    }
    const n = nextQuestion(topics, log);
    out.push({
      name: r.dish.name,
      mark: r.decision.mark,
      markStamp: markStamp(r.decision.mark),
      staffStamp: STAFF_STAMP[topics.length ? staffStatus(topics, log) : 'not_asked'],
      round: roundOf(topics, log).text,
      asked,
      ...(n ? { next: { question: questionText(n.topic, menuLang, list), again: n.again } } : {}),
    });
  }
  return [...out.filter((d) => d.mark === 'avoid'), ...out.filter((d) => d.mark === 'ask')];
}
