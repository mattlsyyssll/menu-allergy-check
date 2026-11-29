// OR10: handover to the other parent. On step 4 the parent can send a short text to the other parent's phone: the dishes to ask
// about, the question for each (in the menu's language, and in the parent's language when it differs), what the staff said so
// far, and then the waiter card text. The text is built here on the device. It goes out through the phone's own share sheet
// (Web Share API) or onto the clipboard; this app sends it nowhere and imports no network code.
//
// What it holds about the allergy list: the card text (which already names the whole list, because the card is what the waiter
// reads) and, for each dish, the allergens that dish raised a question about. Nothing else is added.

import { LANGUAGES, MARK_LABEL, type AllergyList, type LangCode } from './core/core';
import { ANSWER_LABEL, TOPIC_LABEL, kitchenTopics, questionText, roundOf, type KitchenLog } from './kitchen';
import type { DishResult } from './pipeline';
import { cardText, type CardInput } from './card';

export interface HandoverDish {
  name: string;
  markLabel: string;
  questions: { menuText: string; parentText?: string }[];
  /** What the staff said, as the parent recorded it. */
  staff: string[];
  /** "Asked 2 of 3"; only when at least one answer was recorded. */
  round?: string;
}

/** At most this many dishes are written out; the rest are counted. */
export const HANDOVER_MAX_DISHES = 40;

/** The dishes marked "Ask the kitchen" or "Avoid", with their questions and the recorded staff answers. */
export function handoverDishes(results: DishResult[], list: AllergyList, menuLang: LangCode, parentLang: LangCode, log: KitchenLog): HandoverDish[] {
  const out: HandoverDish[] = [];
  for (const r of results) {
    if (!r.decision || r.decision.mark === 'no_listed') continue;
    const topics = kitchenTopics(r.dish, r.decision, r.recipe, list);
    out.push({
      name: r.dish.name,
      markLabel: MARK_LABEL[r.decision.mark],
      questions: topics.map((t) => ({
        menuText: questionText(t, menuLang, list),
        ...(parentLang !== menuLang ? { parentText: questionText(t, parentLang, list) } : {}),
      })),
      ...(topics.some((t) => log.get(t.key)) ? { round: roundOf(topics, log).text } : {}),
      staff: topics.flatMap((t) => { const a = log.get(t.key); return a ? [`${TOPIC_LABEL[t.topic]}, ${t.allergenLabel.toLowerCase()}: ${ANSWER_LABEL[a].toLowerCase()}`] : []; }),
    });
  }
  return out;
}

export interface HandoverInput {
  childName: string;
  /** What the parent typed for the restaurant; may be empty. */
  restaurant: string;
  dishes: HandoverDish[];
  card: CardInput;
}

/** The text to send. */
export function handoverText(i: HandoverInput): string {
  const lang = (c: LangCode) => LANGUAGES.find((l) => l.code === c)?.name ?? c;
  const head = `Allergy check for ${i.childName}${i.restaurant.trim() ? ` at ${i.restaurant.trim()}` : ''}`;
  const lines: string[] = [head, ''];
  if (i.dishes.length === 0) {
    lines.push('No dish was marked "Ask the kitchen" or "Avoid" on this menu. The marks are not a guarantee: always ask the kitchen.');
  } else {
    lines.push('Dishes to ask about:');
    for (const d of i.dishes.slice(0, HANDOVER_MAX_DISHES)) {
      lines.push(`- ${d.name}: ${d.markLabel}`);
      for (const q of d.questions) {
        lines.push(`  Ask (${lang(i.card.menuLang)}): ${q.menuText}`);
        if (q.parentText) lines.push(`  Ask (${lang(i.card.parentLang)}): ${q.parentText}`);
      }
      if (d.round) lines.push(`  ${d.round} questions.`);
      for (const s of d.staff) lines.push(`  Staff said (recorded by the parent, not checked by the app): ${s}`);
    }
    if (i.dishes.length > HANDOVER_MAX_DISHES) lines.push(`... and ${i.dishes.length - HANDOVER_MAX_DISHES} more dishes. They are named on the card below.`);
  }
  lines.push('', '--- The waiter card ---', '', cardText(i.card).trimEnd());
  return lines.join('\n') + '\n';
}

export type HandoverMethod = 'share' | 'copy';

/** Web Share where the browser has it; otherwise the clipboard. */
export function handoverMethod(nav: { share?: unknown }): HandoverMethod {
  return typeof nav.share === 'function' ? 'share' : 'copy';
}

export const HANDOVER_LABEL: Record<HandoverMethod, string> = {
  share: 'Send to the other parent',
  copy: 'Copy for the other parent',
};
