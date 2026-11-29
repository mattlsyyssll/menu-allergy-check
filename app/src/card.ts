// The waiter card: what the parent takes to the table. Text in the menu's language, plus the parent's language.
// Pure functions so the output can be tested. Shown full screen, printed, saved as a text file, or copied.

import { buildWaiterQuestion, LANGUAGES, type AllergyList, type LangCode } from './core/core';

export interface CardInput {
  childName: string;
  list: AllergyList;
  menuLang: LangCode;
  parentLang: LangCode;
  /** Dishes marked "Ask the kitchen" or "Avoid" (empty when the card is made from the list alone). */
  flagged: string[];
  /** What the kitchen staff said, as recorded by the parent (OR6). Kept apart from the question text; empty when nothing was recorded. */
  kitchenLines?: string[];
}

export interface CardBlock { langName: string; lang: LangCode; text: string; }

/** Language tags for the browser's own speech voices (read aloud runs on the device, not in the cloud). */
export const SPEECH_LANG: Record<LangCode, string> = { en: 'en-US', zh: 'zh-CN', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', ja: 'ja-JP', th: 'th-TH' };

export function langName(code: LangCode): string {
  return LANGUAGES.find((l) => l.code === code)?.name ?? code;
}

/** One block for the menu language, and a second one for the parent's language when it differs. */
export function cardBlocks(c: CardInput): CardBlock[] {
  const blocks: CardBlock[] = [{ lang: c.menuLang, langName: langName(c.menuLang), text: buildWaiterQuestion(c.list, c.menuLang, c.flagged) }];
  if (c.parentLang !== c.menuLang) blocks.push({ lang: c.parentLang, langName: langName(c.parentLang), text: buildWaiterQuestion(c.list, c.parentLang, c.flagged) });
  return blocks;
}

/** Plain text for "Save" and "Copy". */
export function cardText(c: CardInput): string {
  const lines = cardBlocks(c).map((b) => `[${b.langName}]\n${b.text}`);
  const kitchen = c.kitchenLines?.length ? `\n\n${c.kitchenLines.join('\n')}` : '';
  return `Allergy card for ${c.childName}\n\n${lines.join('\n\n')}${kitchen}\n\nMade by Menu allergy check. A reminder, not medical advice: always ask the kitchen.\n`;
}

export function cardFileName(childName: string): string {
  const slug = childName.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'child';
  return `allergy-card-${slug}.txt`;
}
