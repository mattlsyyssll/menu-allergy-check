// OR13: private read of the menu photo. The photo is read on this device by an OCR program (text recognition, no model that sees the photo
// leaves the device). Two modes, switched by the Remote Config value private_read_mode (built-in default 'off'):
//   ocr            the recognised text is split into dishes on this device by the plain rules of src/menuText.ts. Nothing is sent.
//   blur_image_text_cloud (OR14) the people in the photo are blurred on this device, then the blurred photo AND the recognised text are sent ONCE to the cloud model; if the blur fails the photo is NOT sent (text only, as ocr_text_cloud).
//   ocr_text_cloud the recognised menu TEXT (no photo, no allergy list, no name) is sent to the cloud model to find the dish names;
//                  if that fails, the same on-device rules split the text (nothing more is sent).
// Measured in kit/real-photos-private/REPORT.md. The OCR program itself is loaded only when the mode is on (src/ocrLoader.ts).

import type { DeviceEngine } from './pipeline';
import { parseMenuText } from './menuText';
import { localClean, type LocalStats } from './localStep';
import { menuToJson } from './reading';
import { extractJson, PRIVATE_MAX_DISHES, type MenuDish, type ReadMenu } from './core/core';
import { blurProblem, dropLinesInBlurBoxes, textProblem, type BlurReport, type OcrLines } from './privateBoundary';
import type { PrivateReadMode } from './settings';

/** Text recognition on this device: the photo (data URL) in, the recognised text lines (one per line) out. */
export interface OcrEngine {
  recognise(imageDataUrl: string): Promise<string>;
  /** OR23: the same lines, each with its box on the photo, and the picture size. Needed by the blur mode so that text on blurred people can be removed. */
  recogniseLines?(imageDataUrl: string): Promise<OcrLines>;
}
/** The cloud step of ocr_text_cloud: recognised menu text in, the reply JSON text out. */
export interface TextStructurer { structure(ocrText: string): Promise<string> }
/** OR14: blur the people in a photo on this device. The result is a new picture (data URL) and how many person boxes were blurred. */
export interface Redactor { redact(imageDataUrl: string): Promise<BlurReport> }
/** OR14: the cloud step of blur_image_text_cloud: recognised text and the BLURRED photo in, the reply JSON text out. */
export interface ImageTextStructurer { structure(ocrText: string, blurredImageDataUrl: string): Promise<string> }

/** OR15: why the first read counts as incomplete. sparse = few dishes for the amount of text found on the photo; short = fewer than 3 dishes; error = the first cloud request failed or its reply could not be read. */
export type EscalateReason = 'sparse' | 'short' | 'error';
/** OR15: the rule, chosen on the development photos R01 to R14 only (kit/real-photos-fresh/PROTOCOL.md): escalate when the first read has fewer than this many dishes per 1000 characters of recognised text. */
export const ESCALATE_DISHES_PER_1000_CHARS = 9.5;
/** Texts shorter than this are too short to judge (no escalation by the sparse rule). */
export const ESCALATE_MIN_CHARS = 300;
/** OR15: does the first read look incomplete? Null = keep it. Pure rule, no model. */
export function escalationReason(ocrText: string, replyJson: string | undefined, k = ESCALATE_DISHES_PER_1000_CHARS): EscalateReason | null {
  if (replyJson === undefined) return 'error';
  let n: number;
  try { const j = JSON.parse(replyJson) as { dishes?: unknown }; if (!Array.isArray(j.dishes)) return 'error'; n = j.dishes.length; } catch { return 'error'; }
  if (n < 3) return 'short';
  const chars = Math.min(ocrText.length, 8000);
  return chars >= ESCALATE_MIN_CHARS && n / (chars / 1000) < k ? 'sparse' : null;
}

/** What happened in one private read, for "What left this device". */
export interface PrivateReadStats {
  mode: PrivateReadMode;
  ocrChars: number;
  ocrLines: number;
  ocrMs: number;
  /** The recognised text was sent to the cloud model (true as soon as the request is made, also when it failed). */
  textSent: boolean;
  /** OR14: the photo, with the people in it blurred, was sent to the cloud model (true as soon as the request is made, also when it failed). */
  imageSent?: boolean;
  /** OR14: person boxes blurred on this device before the photo was sent. */
  personsBlurred?: number;
  /** OR15: face boxes blurred on this device (small faces the person detector misses). */
  facesBlurred?: number;
  /** OR15: the first read looked incomplete, so the same blurred photo and text were sent a second time to the larger model (why: sparse, short or error). */
  escalated?: { model: string; reason: EscalateReason };
  /** OR18 (private_read_prompt = v2): a second request with the same blurred photo and no text was made (true as soon as it is made, also when it failed). */
  secondReadSent?: boolean;
  /** OR14/OR23: the blur (person model, face model or the place of the text lines) could not run, so the photo and its text were NOT sent. */
  blurFailed?: boolean;
  /** OR23: text lines found inside blurred person or face boxes and removed before anything was sent. */
  ocrLinesDropped?: number;
  /** OR23: characters of recognised text that were sent (after the lines inside blurred boxes were removed). */
  ocrCharsSent?: number;
  /** The cloud step failed and the on-device rules split the text instead. */
  fellBackToLocal: boolean;
  /** OR20: the phone had no internet when the read started, so no cloud request was made. */
  offline?: boolean;
  /** OR20: the cloud step failed (or the phone was offline) and the on-device Gemini Nano model read the photo instead. The photo never left this device. */
  fellBackToNano?: boolean;
  /** The text program did not start and the on-device model read the photo instead (the photo still never left this device). */
  fellBackToDeviceModel?: boolean;
  error?: string;
}

const CONTACT_LINE = /^\s*(?:tel|telephone|phone|fax|call|address|addr|opening hours?|電話|电话|地址|營業時間|营业时间)\b/i;
const CJK_END_NUMBER = /([\u3040-\u30ff\u3400-\u9fff])[\s.·:：]*\d{1,4}\s*$/u;
/** Rules for text that an OCR program recognised (typed text has none of these): contact lines out; a bare price after a Chinese or Japanese name out. */
export function cleanOcrText(ocrText: string): string {
  return ocrText.split(/\r?\n/).filter((l) => !CONTACT_LINE.test(l)).map((l) => l.replace(CJK_END_NUMBER, '$1')).join('\n');
}

/** OR18: merge the replies of the two reads of private_read_prompt v2: the dishes of the first reply, then those of the second. The app's local step (src/localStep.ts, run on every read in src/reading.ts) removes the repeats. A reply that cannot be read is skipped. Undefined when neither can be read. */
export function mergeReplies(...replies: (string | undefined)[]): string | undefined {
  let language: string | undefined; const dishes: unknown[] = []; let any = false;
  for (const r of replies) {
    if (r === undefined) continue;
    try { const j = JSON.parse(r) as { language?: unknown; dishes?: unknown }; if (!Array.isArray(j.dishes)) continue; any = true; if (language === undefined && typeof j.language === 'string') language = j.language; dishes.push(...j.dishes); } catch { /* skip */ }
  }
  return any ? JSON.stringify({ language: language ?? 'en', dishes }) : undefined;
}

/** OR23 (B1): the result of the one shared read-processing function. */
export interface MenuResult {
  /** At least one reply could be read. When false the caller falls back to the on-device route. */
  ok: boolean;
  /** The cleaned menu, every dish kept (no dish-count or 100-character limit here: those apply at the end, in parseMenuJson; the private read's cap is 150 dishes, OR24). */
  menu: ReadMenu;
  /** The same menu in the reply shape the pipeline reads (parseMenuJson), which applies the app limits last. */
  json: string;
  /** What the local step did (split, price stripped, repeats removed, headings removed). */
  stats: LocalStats;
  /** How many replies could be read. */
  readable: number;
}

/**
 * OR23 (B1): THE read-processing function of the private read, used by the app (privateReadDevice) AND by the measurement tool
 * (kit/real-photos-fresh3/replay and fresh2/replay). It does what the set-3 scorer did ("v2 local"): merge the replies read by read,
 * then the app's localClean, then the final dish list. Every dish is kept until the final list: the 150-dish (OR24; was 60) and 100-character limits of
 * parseMenuJson are NOT applied here, they are applied by the pipeline after this function, on the cleaned list.
 */
export function processPrivateReplies(replies: (string | undefined)[]): MenuResult {
  let language: string | undefined; const dishes: MenuDish[] = []; let readable = 0;
  for (const r of replies) {
    if (typeof r !== 'string') continue;
    try {
      const data = extractJson(r) as Record<string, unknown> | unknown[];
      const obj = (Array.isArray(data) ? { dishes: data } : data) as { language?: unknown; dishes?: unknown };
      if (!Array.isArray(obj.dishes)) continue;
      readable++;
      if (language === undefined && typeof obj.language === 'string' && obj.language.trim()) language = obj.language.trim().toLowerCase();
      for (const d of obj.dishes) {
        if (!d || typeof d !== 'object') continue;
        const rec = d as Record<string, unknown>;
        const name = typeof rec.name === 'string' ? rec.name : typeof rec.dish === 'string' ? rec.dish : '';
        if (!name.trim()) continue;
        const en = rec.nameEnglish ?? rec.name_english ?? rec.english;
        dishes.push({ name, ...(typeof en === 'string' && en.trim() ? { nameEnglish: en } : {}), ingredients: [], ingredientsEnglish: [] });
      }
    } catch { /* an unreadable reply is skipped */ }
  }
  const merged: ReadMenu = { language: language ?? 'en', dishes };
  const { menu, stats } = localClean(merged);
  return { ok: readable > 0, menu, json: menuToJson(menu), stats, readable };
}

/** The reply shape of the photo read, made from OCR text by the on-device rules (mode ocr, and the fallback of ocr_text_cloud). */
export function menuJsonFromOcrText(ocrText: string): { json: string; dishes: number } {
  const parsed = parseMenuText(cleanOcrText(ocrText));
  // OR12's local step (split a fused line, strip a price, de-duplicate): measured on OCR text, R1 development 13.9% -> 24.3%, held-out 10.9% -> 13.6%.
  const cleaned = localClean({ language: parsed.language, dishes: parsed.dishes }).menu;
  const dishes = cleaned.dishes.map((d) => ({
    name: d.name,
    nameEnglish: d.nameEnglish ?? d.name,
    ingredients: d.ingredients.map((t) => ({ text: t, english: t })),
  }));
  return { json: JSON.stringify({ language: parsed.language, dishes }), dishes: dishes.length };
}

/**
 * The device engine of a private read. The photo goes only to `ocr` (on this device). One OCR pass per run: a re-read asked by the pipeline gets the first answer back.
 * `structurer` is used only in mode ocr_text_cloud and only ever receives the recognised text.
 */
export function privateReadDevice(mode: Exclude<PrivateReadMode, 'off'>, ocr: OcrEngine, structurer: TextStructurer | undefined, onStats: (s: PrivateReadStats) => void, fallback?: DeviceEngine, blur?: { redactor: Redactor; imageStructurer: ImageTextStructurer | undefined; /** the photo to blur and send (a larger copy than the on-device model's, same picture) */ photoFor(fallbackUrl: string): Promise<string>; /** OR15: only when private_read_escalate is on. The larger model that gets the SAME blurred photo and text a second time when the first read looks incomplete. */ escalate?: { structure(ocrText: string, blurredImageDataUrl: string): Promise<string>; model: string; k?: number }; /** OR18: only when private_read_prompt is v2. A second request with the SAME blurred photo and NO text; its reply is merged with the first. */ second?: { structure(blurredImageDataUrl: string): Promise<string> } }, opts20?: { /** OR20: true when the phone has no internet. Checked once, before any cloud request. */ offline?: () => boolean }): DeviceEngine {
  let first: Promise<string> | undefined;
  const stats: PrivateReadStats = { mode, ocrChars: 0, ocrLines: 0, ocrMs: 0, textSent: false, fellBackToLocal: false };
  return {
    // OR24: the final list of the private read holds up to 150 dishes; when the on-device Gemini Nano answered instead, its own 60 stays.
    get maxDishes() { return stats.fellBackToNano ? undefined : PRIVATE_MAX_DISHES; },
    async readMenu(imageDataUrl, onPartial, opts) {
      if (first) return first;
      first = (async () => {
        const t0 = Date.now();
        let text: string;
        // OR23: in the blur mode the lines come with their places on the photo, so that text lying on a blurred person can be removed.
        let placed: OcrLines | undefined;
        try {
          if (mode === 'blur_image_text_cloud' && ocr.recogniseLines) { placed = await ocr.recogniseLines(imageDataUrl); text = placed.lines.map((l) => l.text).join('\n'); }
          else text = await ocr.recognise(imageDataUrl);
        }
        catch (e) {
          stats.error = (e as Error).message.slice(0, 160);
          // The text program did not start: the on-device model (the photo still never leaves this device) reads the photo when it is ready.
          if (fallback) { stats.fellBackToDeviceModel = true; onStats({ ...stats }); return fallback.readMenu(imageDataUrl, onPartial, opts); }
          onStats({ ...stats }); throw new Error(`The text on the photo could not be read on this device (${stats.error}). Type or paste the menu in step 2 instead`);
        }
        stats.ocrMs = Date.now() - t0;
        stats.ocrChars = text.length;
        stats.ocrLines = text.split('\n').filter((l) => l.trim()).length;
        onStats({ ...stats });
        // OR20: when the cloud step fails or the phone is offline: the on-device Gemini Nano model reads the photo (nothing is sent); if that fails or is not available, the plain text rules split the OCR text.
        const degrade = async (): Promise<string> => {
          if (fallback) {
            try { const r = await fallback.readMenu(imageDataUrl, onPartial, opts); stats.fellBackToNano = true; stats.fellBackToLocal = false; onStats({ ...stats }); return r; }
            catch (e) { stats.error = (e as Error).message.slice(0, 160); }
          }
          stats.fellBackToLocal = true; onStats({ ...stats }); return menuJsonFromOcrText(text).json;
        };
        const cloudMode = mode === 'ocr_text_cloud' || mode === 'blur_image_text_cloud';
        if (cloudMode && opts20?.offline?.()) { stats.offline = true; onStats({ ...stats }); return degrade(); }
        if (mode === 'blur_image_text_cloud' && blur?.imageStructurer && text.trim().length >= 12) {
          // OR23 (B4), fail closed. The photo is blurred on this device FIRST by the person model AND the face model; the recognised text lines that lie
          // inside a blurred box are removed. If any of that cannot run, NOTHING is sent (no photo, no text): the on-device model, then the plain text rules, read the photo.
          let blurred: string | undefined; let sentText = '';
          try {
            const r = await blur.redactor.redact(await blur.photoFor(imageDataUrl));
            const bp = blurProblem(r); if (bp) throw new Error(bp);
            const tp = textProblem(placed, r); if (tp) throw new Error(tp);
            const cut = dropLinesInBlurBoxes(placed!.lines, [...r.boxes!, ...r.faceBoxes!]);
            sentText = cut.kept.map((l) => l.text).join('\n');
            stats.personsBlurred = r.persons; if (r.faces !== undefined) stats.facesBlurred = r.faces;
            stats.ocrLinesDropped = cut.dropped; stats.ocrCharsSent = sentText.length;
            blurred = r.dataUrl;
          } catch (e) { stats.blurFailed = true; stats.error = (e as Error).message.slice(0, 160); onStats({ ...stats }); return degrade(); }
          stats.textSent = true; stats.imageSent = true; onStats({ ...stats });
          let one: string | undefined; let two: string | undefined;
          // OR18 (v2): the second request, same blurred photo, no text, runs at the same time as the first.
          let secondReply: Promise<string | undefined> | undefined;
          if (blur.second) { stats.secondReadSent = true; onStats({ ...stats }); secondReply = blur.second.structure(blurred).catch(() => undefined); }
          try { one = await blur.imageStructurer.structure(sentText, blurred); }
          catch (e) { stats.error = (e as Error).message.slice(0, 160); if (!blur.escalate && !secondReply) { return degrade(); } }
          if (secondReply) {
            two = await secondReply;
            if (processPrivateReplies([one, two]).ok) stats.error = undefined;
            else if (one === undefined && !blur.escalate) return degrade();
          }
          // OR15: escalation (flag private_read_escalate, default off). Same blurred photo, same text, larger model; the first read is kept if the second fails.
          const forCheck = secondReply ? mergeReplies(one, two) : one;
          const why = blur.escalate ? escalationReason(sentText, forCheck, blur.escalate.k) : null;
          if (blur.escalate && why) {
            stats.escalated = { model: blur.escalate.model, reason: why }; onStats({ ...stats });
            try { const bigger = await blur.escalate.structure(sentText, blurred); if (escalationReason(sentText, bigger, 0) !== 'error') { stats.error = undefined; const res = processPrivateReplies([bigger]); if (res.ok) return res.json; } }
            catch (e) { stats.error = (e as Error).message.slice(0, 160); }
          }
          // B1: ONE shared function (also used by the measurement tool) merges the replies and runs the local step; the pipeline applies the app limits after it.
          const res = processPrivateReplies([one, two]);
          if (res.ok) return res.json;
          return degrade();
        }
        // OR23: the blur mode never sends text on its own (text that could not be checked against the blur boxes stays on this device).
        if (mode === 'blur_image_text_cloud') return menuJsonFromOcrText(text).json;
        if (mode === 'ocr_text_cloud' && structurer && text.trim().length >= 12) {
          stats.textSent = true;
          onStats({ ...stats });
          try { const reply = await structurer.structure(text); const res = processPrivateReplies([reply]); return res.ok ? res.json : reply; }
          catch (e) { stats.error = (e as Error).message.slice(0, 160); onStats({ ...stats }); return degrade(); }
        }
        return menuJsonFromOcrText(text).json;
      })();
      return first;
    },
  };
}

/** OR14: the exact words of "What left this device" when the blurred photo and the text were sent. */
export const BLUR_SENT_LINE = 'The menu photo with people blurred on this device, and the menu text recognised on this device: sent once to the cloud model to read the dish names. Your allergy list: never sent.';

/** OR23 (B5): the same words when private_read_prompt is v2: the blurred photo is sent twice (two reads). */
export const BLUR_SENT_LINE_TWICE = 'The menu photo with people blurred on this device: sent twice to the cloud model to read the dish names, once with the menu text recognised on this device and once alone. Your allergy list: never sent.';
/** OR23 (B5): the top line of the receipt when the blurred photo is sent twice (two reads). */
export const PHOTO_SENT_TWICE_LINE = 'Your menu photo: blurred on this device, then sent twice to the cloud model, once with the recognised text and once alone (details below)';
/** OR23 (B5): the top line of the receipt when the blurred photo is sent once. */
export const PHOTO_SENT_ONCE_LINE = 'Your menu photo: sent once to the cloud model, only after the people in it were blurred on this device (details below)';

/** The "What left this device" line for a private read (plain words, exact). `twice` = private_read_prompt is v2 (known before the read). */
export function privateReadLine(s: PrivateReadStats | undefined, mode: PrivateReadMode, model: string, cloudMode: string, twice = false): string {
  if (mode === 'off') return '';
  if (!s && mode === 'blur_image_text_cloud') return `${twice ? BLUR_SENT_LINE_TWICE : BLUR_SENT_LINE} (Before the read: the people in the photo are blurred on this device first; ${cloudMode}, ${model}.)`;
  if (!s) return mode === 'ocr'
    ? 'Menu photo read: text recognised on this device. Nothing is sent.'
    : `Menu photo read: text recognised on this device. Only that menu text (never the photo) is sent to the cloud model (${cloudMode}, ${model}) to find the dish names.`;
  if (s.mode === 'blur_image_text_cloud' && s.imageSent) {
    const people = s.personsBlurred ? `${s.personsBlurred} person box${s.personsBlurred === 1 ? '' : 'es'} blurred` : 'no person found to blur';
    const faces = s.facesBlurred ? `, ${s.facesBlurred} face box${s.facesBlurred === 1 ? '' : 'es'} blurred` : '';
    const removed = s.ocrLinesDropped ? `; ${s.ocrLinesDropped} text line${s.ocrLinesDropped === 1 ? '' : 's'} found on blurred people removed` : '';
    const detail = `(${people}${faces}${removed}; ${s.ocrCharsSent ?? s.ocrChars} characters of text; ${cloudMode}, ${model}.)`;
    const twiceNote = s.secondReadSent ? ' The second request carried the same blurred photo and no text; the two answers were merged. Still no allergy list, name or staff answer.' : '';
    const again = s.escalated ? ` The first read looked incomplete (${s.escalated.reason}), so the same blurred photo and the same text were sent a second time to a larger model (${s.escalated.model}). Still no allergy list, name or staff answer.` : '';
    return `${s.secondReadSent ? BLUR_SENT_LINE_TWICE : BLUR_SENT_LINE} ${detail}${twiceNote}${again}${s.fellBackToNano ? ' The cloud step failed, so the on-device model then read the photo on this phone (nothing more was sent).' : s.fellBackToLocal ? ' The cloud step failed, so the dishes were split out on this device.' : ''}`;
  }
  if (s.blurFailed && !s.imageSent) return `The blur or the text check could not run (${s.error ?? 'cause unknown'}), so nothing was sent: no photo and no text. ${s.fellBackToNano ? 'The on-device model read the menu on this phone.' : 'The dishes were split out on this device by plain rules.'}`;
  if (s.fellBackToNano && !s.imageSent) return s.offline ? 'No internet: the menu was read on this phone. Nothing was sent.' : `The cloud read failed: the menu was read on this phone by the on-device model. The photo, the allergy list, the name and the staff answers: never sent.${s.textSent ? ' Only the recognised menu text was sent before the cloud step failed.' : ''}`;
  if (s.offline) return 'No internet: the menu text was recognised and split into dishes on this phone by plain rules. Nothing was sent.';
  if (s.fellBackToDeviceModel) return 'Menu photo: never sent. The text program could not start on this device, so the on-device model read the photo. Nothing was sent.';
  const blurNote = '';
  const base = `Menu photo: never sent.${blurNote} Its text was recognised on this device (${s.ocrLines} line${s.ocrLines === 1 ? '' : 's'}).`;
  if (s.mode === 'ocr' || !s.textSent) return `${base} The dishes were split out on this device by plain rules. Nothing was sent.${s.error && s.mode === 'ocr_text_cloud' ? ' (Too little text was found to send.)' : ''}`;
  return s.fellBackToLocal
    ? `${base} Menu text (recognised on this device, ${s.ocrChars} characters): sent to the cloud model (${cloudMode}, ${model}) to find the dish names; the cloud step failed, so the dishes were split out on this device. No photo, allergy list, name or staff answer was sent.`
    : `${base} Menu text (recognised on this device, ${s.ocrChars} characters): sent to the cloud model (${cloudMode}, ${model}) to find the dish names. The photo, the allergy list, the name and the staff answers: never sent.`;
}
