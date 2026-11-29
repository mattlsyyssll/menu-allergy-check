// The kitchen conversation (OR6). For a dish marked "Ask the kitchen" or "Avoid", the app turns the evidence it already has
// (the cloud recipe's ingredient components and its per-allergen reasons, plus the menu text) into a few specific questions:
// it names what is uncertain (sauce, stock, batter, garnish, shared fryer or preparation), shows ONE question in the
// waiter's language, and lets the parent record what the staff said.
//
// Privacy, by construction: this file imports no network code and no model. The questions are made on the device from
// translated templates kept in this file (7 card languages). Nothing here is ever sent to the cloud: not the saved list,
// not the questions, not the staff answers. The cloud request is built elsewhere from dish names only (core.ts buildCloudPayload).
//
// Honesty, by construction: the recipe evidence ("inference") and the staff answers ("what the staff said") are two separate
// things on screen and in the saved card. An answer never changes a label and never produces a "safe".

import { ALLERGEN_BY_ID, type AllergenId } from './core/allergens';
import { allergenName, checkHidden, checkListed, type AllergyList, type CloudRecipe, type Decision, type LangCode, type MenuDish, type RecipeLevel } from './core/core';

/** What is uncertain about the dish. */
export type Topic = 'sauce' | 'stock' | 'batter' | 'garnish' | 'shared' | 'ingredient' | 'general';
export const TOPIC_LABEL: Record<Topic, string> = {
  sauce: 'The sauce or marinade',
  stock: 'The stock or broth',
  batter: 'The batter, breading or dough',
  garnish: 'The garnish, topping or side',
  shared: 'A shared fryer, pan or wok',
  ingredient: 'The dish itself',
  general: 'Anything in the dish',
};

/** The three things a parent can record. There is no "safe". */
export type Answer = 'contains' | 'not_used' | 'cannot_confirm';
export const ANSWER_LABEL: Record<Answer, string> = {
  contains: 'Contains it',
  not_used: 'Staff say it is not used',
  cannot_confirm: 'Kitchen cannot confirm',
};
/** How a recorded answer is described on screen: always as the staff's word, never as a check by the app. */
export const ANSWER_NOTE: Record<Answer, string> = {
  contains: 'Staff say it contains it. Your note; the app did not check it.',
  not_used: 'Staff say it is not used. Their word, recorded by you. The app did not check it, and the label above does not change.',
  cannot_confirm: 'The kitchen cannot confirm. Treat this dish as unknown.',
};

// Open-question rule (OR36). A question shown to staff must be OPEN, not leading. "Leading" means the wording suggests the
// answer or can be answered with a bare yes/no: "Does the sauce contain peanut?". The rule, checked for every language and every
// topic by openQuestionProblems() and tests/or36-loop.test.ts:
//   1. The question part (the first sentence, up to its question mark) opens with an interrogative word of the language
//      (What / Which / How, Qué, Qu'y, Cosa, 什么, 何, อะไร ...), so staff must describe what is in the dish.
//   2. The question part does not name the allergen. The allergen appears only in the request after it ("Please tell me if it
//      contains {a}"), so the staff are asked for the whole answer and then to flag the item. They are never offered a yes/no.
//   3. The question part has no tag or yes/no marker ("right?", "or not", 吗, ですよね, ไหม ...).
// Both {d} (the dish) and {a} (the allergen) must appear in every template.
export const QUESTION: Record<LangCode, Record<Topic, string>> = {
  en: {
    sauce: 'What is in the sauce or marinade of "{d}"? Please tell me if it contains {a}.',
    stock: 'What is the stock or broth of "{d}" made with? Please tell me if it contains {a}.',
    batter: 'What is in the batter, breading or dough of "{d}"? Please tell me if it contains {a}.',
    garnish: 'What is in the garnish, topping or side of "{d}"? Please tell me if it contains {a}.',
    shared: 'What else is cooked in the fryer, pan or wok used for "{d}"? Please tell me if any of it contains {a}.',
    ingredient: 'What is in "{d}"? Please tell me if any part of it contains {a}.',
    general: 'What is in "{d}", including the sauce, oil, stock and garnish? Please tell me if any of it contains {a}.',
  },
  zh: {
    sauce: '“{d}”的酱汁或腌料里有什么？请告诉我里面有没有{a}。',
    stock: '“{d}”的汤底或高汤是用什么做的？请告诉我里面有没有{a}。',
    batter: '“{d}”的面糊、裹粉或面团里有什么？请告诉我里面有没有{a}。',
    garnish: '“{d}”的配菜、配料或装饰里有什么？请告诉我里面有没有{a}。',
    shared: '做“{d}”用的油炸锅、平底锅或炒锅还会煮什么？请告诉我有没有含{a}的食物。',
    ingredient: '“{d}”里有什么？请告诉我任何部分有没有{a}。',
    general: '“{d}”里有什么，包括酱汁、食用油、汤底和配料？请告诉我有没有{a}。',
  },
  es: {
    sauce: '¿Qué lleva la salsa o el adobo de "{d}"? Por favor, dígame si lleva {a}.',
    stock: '¿Con qué se hace el caldo de "{d}"? Por favor, dígame si lleva {a}.',
    batter: '¿Qué lleva el rebozado, el empanado o la masa de "{d}"? Por favor, dígame si lleva {a}.',
    garnish: '¿Qué lleva la guarnición o lo que va por encima de "{d}"? Por favor, dígame si lleva {a}.',
    shared: '¿Qué más se cocina en la freidora, sartén o wok que se usa para "{d}"? Por favor, dígame si algo lleva {a}.',
    ingredient: '¿Qué lleva "{d}"? Por favor, dígame si alguna parte lleva {a}.',
    general: '¿Qué lleva "{d}", incluidos la salsa, el aceite, el caldo y la guarnición? Por favor, dígame si algo lleva {a}.',
  },
  fr: {
    sauce: 'Qu\'y a-t-il dans la sauce ou la marinade de « {d} » ? Dites-moi s\'il y a {a}.',
    stock: 'Avec quoi le bouillon ou le fond de « {d} » est-il préparé ? Dites-moi s\'il contient {a}.',
    batter: 'Qu\'y a-t-il dans la pâte à frire, la panure ou la pâte de « {d} » ? Dites-moi si elle contient {a}.',
    garnish: 'Qu\'y a-t-il dans la garniture ou ce qui est dessus dans « {d} » ? Dites-moi si elle contient {a}.',
    shared: 'Qu\'est-ce qui est cuit d\'autre dans la friteuse, la poêle ou le wok utilisé pour « {d} » ? Dites-moi si l\'un d\'eux contient {a}.',
    ingredient: 'Qu\'y a-t-il dans « {d} » ? Dites-moi si une partie contient {a}.',
    general: 'Qu\'y a-t-il dans « {d} », y compris la sauce, l\'huile, le bouillon et la garniture ? Dites-moi si l\'un d\'eux contient {a}.',
  },
  it: {
    sauce: 'Cosa c\'è nella salsa o nella marinatura di "{d}"? Mi dica se contiene {a}.',
    stock: 'Con cosa è fatto il brodo di "{d}"? Mi dica se contiene {a}.',
    batter: 'Cosa c\'è nella pastella, nella panatura o nell\'impasto di "{d}"? Mi dica se contiene {a}.',
    garnish: 'Cosa c\'è nella guarnizione o nel condimento sopra "{d}"? Mi dica se contiene {a}.',
    shared: 'Cos\'altro si cuoce nella friggitrice, padella o wok usati per "{d}"? Mi dica se qualcosa contiene {a}.',
    ingredient: 'Cosa c\'è in "{d}"? Mi dica se qualche parte contiene {a}.',
    general: 'Cosa c\'è in "{d}", comprese salsa, olio, brodo e guarnizione? Mi dica se qualcosa contiene {a}.',
  },
  ja: {
    sauce: '「{d}」のソースやたれには何が入っていますか？{a}が入っていれば教えてください。',
    stock: '「{d}」のだしやスープは何で作られていますか？{a}が入っていれば教えてください。',
    batter: '「{d}」の衣、パン粉、生地には何が入っていますか？{a}が入っていれば教えてください。',
    garnish: '「{d}」の付け合わせやトッピングには何が入っていますか？{a}が入っていれば教えてください。',
    shared: '「{d}」に使うフライヤー、フライパン、中華鍋では、ほかに何を調理しますか？{a}を含むものがあれば教えてください。',
    ingredient: '「{d}」には何が入っていますか？どの部分でも{a}が入っていれば教えてください。',
    general: '「{d}」には、ソース、油、だし、トッピングも含めて何が入っていますか？{a}が入っていれば教えてください。',
  },
  th: {
    sauce: 'ซอสหรือเครื่องหมักของ "{d}" มีอะไรบ้าง ถ้ามี{a}ช่วยบอกด้วย',
    stock: 'น้ำซุปของ "{d}" ทำจากอะไร ถ้ามี{a}ช่วยบอกด้วย',
    batter: 'แป้งชุบ เกล็ดขนมปัง หรือแป้งของ "{d}" มีอะไรบ้าง ถ้ามี{a}ช่วยบอกด้วย',
    garnish: 'เครื่องเคียงหรือท็อปปิ้งของ "{d}" มีอะไรบ้าง ถ้ามี{a}ช่วยบอกด้วย',
    shared: 'หม้อทอด กระทะ หรือกระทะจีนที่ใช้ทำ "{d}" ใช้ทำอาหารอะไรอีกบ้าง ถ้ามีอาหารที่มี{a}ช่วยบอกด้วย',
    ingredient: '"{d}" มีอะไรบ้าง ถ้าส่วนใดมี{a}ช่วยบอกด้วย',
    general: '"{d}" มีอะไรบ้าง รวมถึงซอส น้ำมัน น้ำซุป และเครื่องเคียง ถ้ามี{a}ช่วยบอกด้วย',
  },
};

/** How the question part of a template must open (or, for languages without a fixed word order, what it must contain). */
const OPEN_WORD: Record<LangCode, RegExp> = {
  en: /^(what|which|how)\b/i,
  es: /^¿(qué|con qué|cuál|cuáles|cómo|de qué)(?![\p{L}])/iu,
  fr: /^(qu['\u2019]|avec quoi|quel|quelle|quels|quelles|comment|de quoi)/i,
  it: /^(cosa|con cosa|cos['\u2019]altro|che cosa|quale|quali|come)\b/i,
  zh: /什么|哪/,
  ja: /何|どんな|どの/,
  th: /อะไร/,
};
/** Tags and yes/no markers that make a question leading, per language. */
const LEADING_MARK: Record<LangCode, RegExp> = {
  en: /\b(yes|no|right|correct|isn't it|doesn't it|or not|just|only|surely|any)\b/i,
  es: /\b(verdad|cierto|o no|sólo|solo)\b|¿no\b/i,
  fr: /n['\u2019]est-ce pas|\bhein\b|\bou non\b|\bseulement\b/i,
  it: /\bvero\b|\bgiusto\b|\bo no\b|\bsolo\b/i,
  zh: /吗|吧|是不是|对不对|只有/,
  ja: /ですよね|でしょう|ではないですか|だけ/,
  th: /ไหม|หรือไม่|หรือเปล่า|ใช่ไหม|เท่านั้น/,
};

/** The question part of a template: up to its first question mark (or, in Thai, up to "ถ้า" that starts the request). */
function questionPart(lang: LangCode, template: string): string {
  const m = /[?？]/.exec(template);
  if (m) return template.slice(0, m.index + 1);
  if (lang === 'th') { const i = template.indexOf('ถ้า'); return i > 0 ? template.slice(0, i) : template; }
  return template;
}

/** The ways a question template breaks the open-question rule above. Empty = the template is open. */
export function openQuestionProblems(lang: LangCode, template: string): string[] {
  const out: string[] = [];
  if (!template.includes('{d}')) out.push('does not name the dish ({d})');
  if (!template.includes('{a}')) out.push('does not name the allergen ({a})');
  const q = questionPart(lang, template);
  if (!OPEN_WORD[lang].test(q)) out.push('the question part does not open with an interrogative word');
  if (q.includes('{a}')) out.push('the question part names the allergen (leading)');
  if (LEADING_MARK[lang].test(q)) out.push('the question part has a yes/no or tag marker (leading)');
  return out;
}

export interface Component { name: string; level: RecipeLevel | 'printed' }

/** One question about one dish: what is uncertain, the evidence behind it, and the question in a language. */
export interface KitchenTopic {
  /** Stable key for recording an answer: dish, allergen, topic. */
  key: string;
  dish: string;
  topic: Topic;
  /** The allergen asked about; null for the "anything in the dish" question about the whole list. */
  allergenId: AllergenId | null;
  /** English name of what is asked about (the list item, or the whole list). */
  allergenLabel: string;
  /** Ingredient components from the recipe lookup or the menu text that point to this allergen. */
  components: Component[];
  /** The reasons the recipe lookup and the rules gave, in plain words (the inference). */
  reasons: string[];
  /** How strong the evidence is, strongest first when sorting. */
  strength: 'essential' | 'usually' | 'common' | 'often' | 'possible' | 'unknown';
}

const STRENGTH_ORDER: KitchenTopic['strength'][] = ['essential', 'usually', 'common', 'often', 'possible', 'unknown'];

const TOPIC_WORDS: [Topic, RegExp][] = [
  ['stock', /\b(stock|broth|bouillon|dashi|consomm|bone broth|soup base|fumet)/i],
  ['batter', /\b(batter|breading|breaded|bread ?crumbs?|panko|tempura|dough|pastry|wrapper|flour|crust|coating|coated|fried in|deep[- ]fried|dumpling skin)/i],
  ['sauce', /\b(sauce|marinade|marinated|glaze|dressing|gravy|paste|dip|mayo|mayonnaise|aioli|pesto|curry|seasoning|ketchup|vinaigrette|condiment|relish|chutney|jus)\b/i],
  ['garnish', /\b(garnish|topping|topped|sprinkle|sprinkled|crushed|toasted|drizzle|drizzled|side|served with|on the side|crumble|shaved)/i],
  ['shared', /\b(fryer|shared|cross[- ]contact|cross[- ]contamination|same oil|wok|griddle|grill)/i],
];

function classify(texts: string[]): Topic | null {
  for (const [topic, re] of TOPIC_WORDS) if (texts.some((t) => re.test(t))) return topic;
  return null;
}

const sortKey = (s: KitchenTopic['strength']) => STRENGTH_ORDER.indexOf(s);

/**
 * The questions for one dish, strongest evidence first. Only for a dish marked "Ask the kitchen" or "Avoid"; a dish with no
 * concern has no conversation. Everything is computed from data already on the device: the saved list, the menu text and the
 * recipe the cloud lookup returned for the dish name.
 */
export function kitchenTopics(dish: MenuDish, decision: Decision | null, recipe: CloudRecipe | undefined, list: AllergyList, max = 4): KitchenTopic[] {
  if (!decision || decision.mark === 'no_listed') return [];
  const out: KitchenTopic[] = [];
  for (const id of list.allergens) {
    const def = ALLERGEN_BY_ID[id];
    if (!def) continue;
    const one: AllergyList = { allergens: [id], custom: [] };
    const components: Component[] = [];
    const reasons: string[] = [];
    const best: { v: KitchenTopic['strength'] | null } = { v: null };
    const raise = (s: KitchenTopic['strength']) => { if (best.v === null || sortKey(s) < sortKey(best.v)) best.v = s; };
    // Menu text hits (printed ingredients and hidden-source words).
    for (const f of [...checkListed(dish, one), ...checkHidden(dish, one)]) {
      reasons.push(f.reason);
      raise(f.mark === 'avoid' ? 'essential' : 'possible');
    }
    for (const ing of dish.ingredients) {
      const probe: MenuDish = { name: '', ingredients: [ing] };
      if (checkListed(probe, one).length || checkHidden(probe, one).length) components.push({ name: ing, level: 'printed' });
    }
    // Recipe evidence from the cloud lookup.
    if (recipe) {
      for (const ing of recipe.ingredients) {
        const probe: MenuDish = { name: '', ingredients: [ing.name] };
        if (checkListed(probe, one).length || checkHidden(probe, one).length) {
          components.push({ name: ing.name, level: ing.level });
          raise(ing.level);
        }
      }
      const r = recipe.ratings?.[id];
      if (r && r.level !== 'rarely') {
        if (r.why) reasons.push(`${r.level === 'usually' ? 'A typical version usually contains it' : r.level === 'often' ? 'Common versions contain it' : 'The lookup could not say'}: ${r.why}`);
        raise(r.level === 'usually' ? 'usually' : r.level === 'often' ? 'often' : 'unknown');
      }
    } else if (best.v === null && decision.findings.some((f) => f.kind === 'unplaced' || f.kind === 'variable' || f.kind === 'untranslated')) {
      raise('unknown');
    }
    const strength = best.v;
    if (strength === null) continue;
    const texts = [...components.map((c) => c.name), ...reasons];
    let topic = classify(texts);
    if (!topic) topic = components.some((c) => c.level === 'essential' || c.level === 'printed') ? 'ingredient' : 'general';
    out.push({ key: topicKey(dish.name, id, topic), dish: dish.name, topic, allergenId: id, allergenLabel: def.label, components, reasons, strength });
  }
  // Custom list items (free text), a dish with no allergen-specific evidence, or a dish where nothing is known for every
  // allergen: one question about the whole list instead of one identical "anything in the dish" question per allergen.
  if ((out.length === 0 || (out.length > 1 && out.every((t) => t.topic === 'general' && t.strength === 'unknown'))) && (list.allergens.length || list.custom.length)) {
    out.length = 0;
    const names = [...list.allergens.map((id) => ALLERGEN_BY_ID[id]?.label ?? id), ...list.custom];
    out.push({
      key: topicKey(dish.name, null, 'general'), dish: dish.name, topic: 'general', allergenId: null, allergenLabel: names.join(', '),
      components: [], reasons: decision.findings.filter((f) => f.mark !== 'no_listed').map((f) => f.reason).slice(0, 3), strength: 'unknown',
    });
  }
  out.sort((a, b) => sortKey(a.strength) - sortKey(b.strength));
  return out.slice(0, max);
}

export const topicKey = (dish: string, allergen: AllergenId | null, topic: Topic) => `${dish.normalize('NFC').toLowerCase()}::${allergen ?? '*'}::${topic}`;

/** What the recipe evidence says, in plain words, labelled as an inference. Never a verdict. */
export function inferenceLines(t: KitchenTopic): string[] {
  const lines: string[] = [];
  if (t.components.length) {
    const named = t.components.map((c) => c.level === 'printed' ? `${c.name} (printed on the menu)` : `${c.name} (${c.level})`).join(', ');
    lines.push(`Ingredients that point to ${t.allergenLabel.toLowerCase()}: ${named}.`);
  }
  for (const r of t.reasons.slice(0, 2)) lines.push(r);
  if (lines.length === 0) lines.push('No recipe evidence for this allergen. The dish is unknown, so the question covers everything in it.');
  return lines;
}

/** The question in one language, from the translated templates. Uses the dish name as printed on the menu. */
export function questionText(t: KitchenTopic, lang: LangCode, list: AllergyList): string {
  const joiner = lang === 'zh' || lang === 'ja' ? '、' : ', ';
  const names = t.allergenId
    ? allergenName(lang, t.allergenId)
    : [...list.allergens.map((id) => allergenName(lang, id)), ...list.custom].join(joiner);
  return QUESTION[lang][t.topic].replace('{d}', t.dish).replace('{a}', names);
}

/** Answers recorded on this device for the results on screen. In memory only: they are cleared with the results and never leave the device. */
export class KitchenLog {
  private answers = new Map<string, Answer>();
  get(key: string): Answer | undefined { return this.answers.get(key); }
  /** Setting the same answer again clears it. */
  set(key: string, a: Answer): void { if (this.answers.get(key) === a) this.answers.delete(key); else this.answers.set(key, a); }
  clear(): void { this.answers.clear(); }
  get size(): number { return this.answers.size; }
  entries(): [string, Answer][] { return [...this.answers.entries()]; }
}

/** One line for a dish: how many of its questions have an answer, and the strictest answer so far. Never says safe. */
export function dishConversationSummary(topics: KitchenTopic[], log: KitchenLog): string {
  if (topics.length === 0) return '';
  const answers = topics.map((t) => log.get(t.key));
  const done = answers.filter(Boolean).length;
  if (done === 0) return `${topics.length} question${topics.length === 1 ? '' : 's'} for the kitchen, none answered yet.`;
  if (answers.includes('contains')) return `Staff say it contains an item from your list (${done} of ${topics.length} answered).`;
  if (answers.includes('cannot_confirm')) return `The kitchen cannot confirm (${done} of ${topics.length} answered). Treat the dish as unknown.`;
  return `Staff say it is not used (${done} of ${topics.length} answered). Their word, not checked by the app.`;
}

/** The recorded answers as text for the saved card: staff's words only, kept apart from the recipe inference. */
export function kitchenCardLines(items: { topic: KitchenTopic; answer: Answer }[]): string[] {
  if (items.length === 0) return [];
  const lines = ['What the kitchen staff said (recorded by the parent on this device; the app did not check any of it):'];
  for (const { topic, answer } of items) lines.push(`- ${topic.dish}, ${TOPIC_LABEL[topic.topic].toLowerCase()}, ${topic.allergenLabel.toLowerCase()}: ${ANSWER_LABEL[answer].toLowerCase()}.`);
  return lines;
}

// ---------- the follow-up loop (OR36) ----------

/** The round count for one dish: how many of its questions have a recorded staff answer. "Asked 2 of 3". */
export interface Round { asked: number; total: number; text: string }
export function roundOf(topics: KitchenTopic[], log: KitchenLog): Round {
  const asked = topics.filter((t) => log.get(t.key) !== undefined).length;
  return { asked, total: topics.length, text: `Asked ${asked} of ${topics.length}` };
}

/** An answer settles its own question only when the staff gave a word: they say it contains it, or it is not used. */
export const settles = (a: Answer | undefined): boolean => a === 'contains' || a === 'not_used';

/**
 * The next question to ask for a dish, or null when every question has a settling answer.
 * Order: a question never asked first (strongest evidence first, as kitchenTopics sorts them), then a question the kitchen
 * could not confirm, asked again (`again: true`). A recorded answer is only a note: this function reads the log and never
 * touches a label, so an answer cannot lower one.
 */
export function nextQuestion(topics: KitchenTopic[], log: KitchenLog): { topic: KitchenTopic; again: boolean } | null {
  const fresh = topics.find((t) => log.get(t.key) === undefined);
  if (fresh) return { topic: fresh, again: false };
  const again = topics.find((t) => log.get(t.key) === 'cannot_confirm');
  return again ? { topic: again, again: true } : null;
}

/** What the staff have said about the dish so far, strictest first. Never "safe". */
export type StaffStatus = 'not_asked' | 'contains' | 'cannot_confirm' | 'none_of_list' | 'partly';
export function staffStatus(topics: KitchenTopic[], log: KitchenLog): StaffStatus {
  const answers = topics.map((t) => log.get(t.key));
  if (answers.every((a) => a === undefined)) return 'not_asked';
  if (answers.includes('contains')) return 'contains';
  if (answers.includes('cannot_confirm')) return 'cannot_confirm';
  if (answers.every((a) => a === 'not_used')) return 'none_of_list';
  return 'partly';
}
