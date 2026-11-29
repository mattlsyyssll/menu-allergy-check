// W9: optional voice for the staff reader. A microphone button may fill the staff-text box, only when the browser can recognise
// speech ON THE DEVICE for the menu's language (SpeechRecognition with processLocally, availability "available"). Otherwise the
// button is hidden. There is no cloud speech: a browser whose speech recognition may go to a server is never used (Chrome's default
// recognition sends audio to a server, so without the on-device mode this module returns null and nothing is started).
// No network code here. Nothing is downloaded: a language pack that is only "downloadable" counts as not available.
import type { LangCode } from './core/core';

export const SPEECH_TAG: Record<LangCode, string> = { en: 'en-US', zh: 'zh-CN', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', ja: 'ja-JP', th: 'th-TH' };

interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean; processLocally?: boolean; maxAlternatives?: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort?(): void;
}
interface RecognitionCtor { new (): Recognition; available?: (o: { langs: string[]; processLocally: boolean }) => Promise<string>; prototype: object }

const ctorOf = (g: object): RecognitionCtor | undefined => {
  const w = g as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** True only when this browser reports on-device recognition of the language as available right now. */
export async function onDeviceSpeechAvailable(lang: LangCode, g: object = globalThis): Promise<boolean> {
  const C = ctorOf(g);
  if (!C || typeof C.available !== 'function' || !('processLocally' in C.prototype)) return false;
  try { return (await C.available({ langs: [SPEECH_TAG[lang]], processLocally: true })) === 'available'; } catch { return false; }
}

export interface Listening { stop(): void }

/**
 * Listen once, on the device, and hand back the words. Returns null (and starts nothing) when on-device recognition is not
 * available, and never falls back to anything else. `onText` gets the final text; `onEnd` runs when listening has ended.
 */
export async function listenOnDevice(lang: LangCode, onText: (t: string) => void, onEnd: (why?: string) => void, g: object = globalThis): Promise<Listening | null> {
  if (!(await onDeviceSpeechAvailable(lang, g))) return null;
  const C = ctorOf(g)!;
  const rec = new C();
  rec.lang = SPEECH_TAG[lang]; rec.continuous = false; rec.interimResults = false; rec.maxAlternatives = 1;
  rec.processLocally = true;
  // If the browser did not keep the on-device switch, do not start.
  if (rec.processLocally !== true) return null;
  let why: string | undefined;
  rec.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0]?.transcript ?? ''; if (t.trim()) onText(t.trim()); };
  rec.onerror = (e) => { why = e.error; };
  rec.onend = () => onEnd(why);
  try { rec.start(); } catch (e) { onEnd(String((e as Error)?.message ?? e)); return null; }
  return { stop: () => { try { rec.stop(); } catch { /* already stopped */ } } };
}
