import { ALLERGENS } from './core/allergens';
import {
  LANGUAGES, MARK_LABEL, normalizeLang,
  type AllergyList, type LangCode, type Mark,
} from './core/core';
import { CLOUD_READ_MODE, PHOTO_MODE, RECIPE_MODE, activeRecipeModel, cloudConfigured, cloudEngine, cloudReadEngine, deviceAvailability, deviceEngineFor, OCR_TEXT_MODE, ocrTextEngine, blurImageTextEngine, blurImageOnlyEngine, blurReadModel, ESCALATE_MODEL, startRemoteSettings, warmDevice, type DeviceStatus } from './ai';
import { PHOTO_SENT_ONCE_LINE, PHOTO_SENT_TWICE_LINE, privateReadDevice, privateReadLine, type PrivateReadStats } from './privateRead';
import { BLUR_PROMISE, type OcrLines } from './privateBoundary';
import { locateDish } from './dishLocator';
import { drawCrop, loadPicture } from './photoCrop';
import { runVector } from './vectors';
import { SOURCE_LABEL_CLOUD, SOURCE_LABEL_CLOUD_RECORDED, SOURCE_LABEL_DEVICE, SOURCE_LABEL_DEVICE_RECORDED, recipeSourceLabel, recipeStepLines } from './sourceLabels';
import { sharedRulesOnFirebase } from './sharedRules';
import { loadOcrEngine, loadRedactor } from './ocrLoader';
import type { PrivateReadMode } from './settings';
import { parseMenuText, MAX_MENU_TEXT_CHARS } from './menuText';
import { createRecipeCache, deleteRecipeDatabase, idbStore, memoryStore } from './recipeCache';
import { getSettings, onSettings } from './settings';
import { checkPhotoFile } from './photoCheck';
import { VisitBook, buildVisit, deleteVisitDatabase, idbVisitStore, lastTimeFor, lastTimeLine, memoryVisitStore, visitDishLines, visitMarkLabel, visitTitle, type SavedVisit } from './visits';
import { summaryDishes } from './summary';
import { HANDOVER_LABEL, handoverDishes, handoverMethod, handoverText } from './handover';
import { fileToDataUrl, fileToReadParts, sampleMenuDataUrl, textLinesOfDataUrl } from './image';
import { buildReader, DEFAULT_READ_CONFIG, lateOf, parseReadConfig, type ReadPart } from './reading';
import { privateReviewLine } from './privateReview';
import { getOnDeviceReviewModel } from './privateReviewModel';
import { StaffReaderState, readStaffReply, staffReaderLine, MAX_STAFF_CHARS, type Suggestion } from './staffReader';
import { listenOnDevice, onDeviceSpeechAvailable, type Listening } from './staffVoice';
import { runCheck, type CheckState, type DeviceEngine, type DishResult } from './pipeline';
import { assessCoverage, UNREAD_DETAIL, UNREAD_NOTICE, UNREAD_ROW } from './coverage';
import { groupReasons } from './reasonView';
import {
  ANSWER_LABEL, ANSWER_NOTE, KitchenLog, TOPIC_LABEL, dishConversationSummary, inferenceLines, kitchenCardLines, kitchenTopics, nextQuestion, questionText, roundOf, type Answer, type KitchenTopic,
} from './kitchen';
import { ResultBinding } from './binding';
import { recorded as recordedTest, recordedReal, recordedEngines, recordedSteps, type RecordedRun } from './recorded';

/** The recording on screen (the rendered test menu, or the real photo). */
let recorded: RecordedRun = recordedTest;
import { STEPS, canEnter, nextStep, progressLabel, progressPercent, type StepId } from './steps';
import {
  OLD_LIST_KEY, PROFILES_KEY, activeProfile, addProfile, loadStore, removeActive, renameActive, saveStore, setActive, toList, updateActiveList, type ProfileStore,
} from './profiles';
import { SPEECH_LANG, cardBlocks, cardFileName, cardText, type CardInput } from './card';

// ---------- tiny DOM helper ----------
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v; else el.setAttribute(k, v);
  }
  for (const k of kids) el.append(k);
  return el;
}

// ---------- saved lists (browser only): one per child ----------
const LANG_KEY = 'parent-lang-v1';
const LARGE_KEY = 'large-text-v1';

// An older single list ("allergy-list-v1") becomes the first child. migrateList turns an old "Shellfish" item into
// Crustaceans + Molluscs (the safer side).
let store: ProfileStore = loadStore(localStorage);
let list: AllergyList = toList(activeProfile(store));

function saveList() {
  const custom = $<HTMLInputElement>('custom').value.split(/[,;、，]/).map((s) => s.trim()).filter(Boolean).slice(0, 10);
  const allergens = ALLERGENS.filter((a) => $<HTMLInputElement>(`al-${a.id}`).checked).map((a) => a.id);
  list = { allergens, custom };
  store = updateActiveList(store, list);
  saveStore(localStorage, store);
  $('saved').textContent = allergens.length + custom.length
    ? 'Saved on this device only. It is never uploaded.'
    : 'Pick at least one allergen.';
  refreshRunButton();
  refreshSteps();
  // Results belong to the list they were made from (owner review B4).
  if (!recordedShown && binding.isStale(list, runKey)) clearResults('Your allergy list changed, so the earlier results were cleared. Check the menu again.');
  if (step === 4) renderWaiter();
}

/** Put the active child's list into the form (used at start and when the child changes). */
function showActiveChild() {
  const p = activeProfile(store);
  list = toList(p);
  for (const a of ALLERGENS) $<HTMLInputElement>(`al-${a.id}`).checked = list.allergens.includes(a.id);
  $<HTMLInputElement>('custom').value = list.custom.join(', ');
  $<HTMLInputElement>('childName').value = p.name;
  const sel = $<HTMLSelectElement>('child');
  sel.replaceChildren(...store.profiles.map((x) => h('option', { value: x.id }, x.name)));
  sel.value = p.id;
  $('removeChild').textContent = store.profiles.length > 1 ? 'Remove this child' : 'Clear this list';
  saveList();
}

function renderAllergens() {
  const box = $('allergens');
  for (const a of ALLERGENS) {
    const input = h('input', { type: 'checkbox', id: `al-${a.id}` });
    input.checked = list.allergens.includes(a.id);
    input.addEventListener('change', saveList);
    box.append(h('label', {}, input, h('span', {}, a.label, h('small', { class: 'covers' }, ` (${a.covers})`))));
  }
  $<HTMLInputElement>('custom').addEventListener('input', saveList);
}

function renderLangSelect(sel: HTMLSelectElement, value: LangCode) {
  for (const l of LANGUAGES) sel.append(h('option', { value: l.code }, l.name));
  sel.value = value;
}

// ---------- status chips ----------
let deviceStatus: DeviceStatus = 'unsupported';
let warmPct = -1;
let online = navigator.onLine;

function renderChips() {
  const chips = $('chips');
  chips.replaceChildren();
  const dev: [string, string] =
    deviceStatus === 'ready' ? ['good', 'On-device model: ready'] :
    warmPct >= 0 && warmPct < 1 ? ['warn', `On-device model: preparing ${Math.round(warmPct * 100)}%`] :
    deviceStatus === 'unsupported' ? ['warn', 'On-device model: not available in this browser (needs desktop Chrome with the built-in Gemini Nano model). The recorded sample below still works'] :
    deviceStatus === 'error' ? ['warn', 'On-device model: could not start. Tap anywhere to retry'] :
    ['warn', 'On-device model: tap anywhere to prepare it'];
  chips.append(h('span', { class: `chip ${dev[0]}` }, dev[1]));
  chips.append(h('span', { class: `chip ${cloudConfigured && online ? 'good' : 'off'}` },
    !cloudConfigured ? 'Cloud recipe lookup: off (no Firebase config). Dishes without printed ingredients get Ask the kitchen'
      : online ? 'Cloud recipe lookup: on (dish names only; if the cloud cannot be reached, the on-device model answers)'
        : deviceStatus === 'ready' ? 'Cloud recipe lookup: offline, the on-device model can answer; saved recipes are used first'
          : 'Cloud recipe lookup: paused (offline); saved recipes are still used'));
  chips.append(h('span', { class: 'chip' }, online ? 'Online' : 'Offline: on-device part still works'));
}

async function warm() {
  if (deviceStatus === 'ready' || deviceStatus === 'unsupported') return;
  try {
    warmPct = 0;
    renderChips();
    await warmDevice((f) => { warmPct = f; renderChips(); });
    deviceStatus = 'ready';
    warmPct = 1;
  } catch {
    deviceStatus = 'error'; // usually "needs a user tap to download"; the pointerdown listener retries
    warmPct = -1;
  }
  renderChips();
  refreshRunButton();
}

// ---------- photo + run ----------
let imageDataUrl = '';
let running = false;
/** The input the results on screen were made from: the photo, or the typed menu text (OR7a). Used to tell when results are stale. */
let runKey = '';
/** Which route made the results on screen. */
let resultKind: 'photo' | 'text' = 'photo';
/** OR11: who read the photo of the results on screen. 'cloud' only after the parent pressed "Read with the cloud". */
let resultReader: 'device' | 'cloud' = 'device';
/** OR11: the photo was sent to the cloud model in the run on screen (true as soon as the request is made, also when it failed). */
let cloudReadSent = false;
/** OR11: the cloud read failed and the on-device model read the photo instead. */
let cloudReadFellBack = false;
/** OR13: how the photo of the results on screen was read: 'off' = the on-device model; 'ocr' or 'ocr_text_cloud' = private read (src/privateRead.ts). */
let resultPrivate: PrivateReadMode = 'off';
/** OR13: what the private read of the run on screen did (text size, whether the recognised text was sent). */
let privateStats: PrivateReadStats | undefined;
/** The public recipe cache on this device (IndexedDB; memory only when the browser has none). It holds recipes for dish names, nothing else. */
const recipeCache = createRecipeCache(typeof indexedDB === 'undefined' ? memoryStore() : idbStore(), { shared: import.meta.env.VITE_SHARED_RULES === '1' ? sharedRulesOnFirebase({ write: import.meta.env.VITE_SHARED_RULES_WRITE !== '0' }) : undefined });
let cacheCount = 0;
/** Saved visits on this device (OR10). IndexedDB; memory only when the browser has none. Never sent anywhere. */
const visitBook = new VisitBook(typeof indexedDB === 'undefined' ? memoryVisitStore() : idbVisitStore());
let savedVisits: SavedVisit[] = [];
/** The id of the visit saved from the results on screen, so a second press of "Save this visit" updates it instead of adding another. */
let currentVisitId = '';

function refreshCacheCount() { void recipeCache.count().then((n) => { cacheCount = n; renderLeftPanel(lastState); }); }
/** The typed menu, parsed on this device as the parent types. */
let parsedText = parseMenuText('');
const binding = new ResultBinding();
/** The list the results on screen were made from (not always the saved list: the recording has its own). */
let resultList: AllergyList = list;
let recordedShown = false;
/** Rough text-line count of the photo on screen (src/coverage.ts); undefined until the photo is measured. */
let photoLines: number | undefined;
/** What the kitchen staff said, recorded on this device for the results on screen. Never sent anywhere. */
const kitchenLog = new KitchenLog();
/** The dishes whose kitchen conversation is open. */
const openDishes = new Set<string>();

// ---------- "See it on your photo" (OR38) ----------
/** One dish's place on the parent's own photo. The crop is a data URL kept in this page only: never in a request, a saved visit or the handover text. */
interface CropInfo { status: 'found' | 'none' | 'unavailable'; url?: string; text?: string }
const crops = new Map<number, CropInfo>();
const openCrops = new Set<number>();
let cropStarted = false;
let cropRun = 0;
/** The text lines the private read already got from the photo (same 2560 px copy), so the photo is not read twice. */
let privateLinesSeen: { file: Blob | null; lines: OcrLines } | undefined;
const NOT_FOUND_LINE = 'Not found in the text this device read; check the menu yourself.';
const NO_TEXT_PROGRAM_LINE = 'The text program did not start on this device, so the dish could not be found on the photo; check the menu yourself.';

function refreshRunButton() {
  const hasList = list.allergens.length + list.custom.length > 0;
  const cloudBtn = document.getElementById('runCloud') as HTMLButtonElement | null;
  // OR11 (flag on only): without an on-device model the cloud button is the only live photo button.
  const noDeviceModel = !!cloudBtn && deviceStatus === 'unsupported';
  $<HTMLButtonElement>('run').disabled = !(hasList && imageDataUrl) || running || noDeviceModel;
  if (cloudBtn) cloudBtn.disabled = !(hasList && imageDataUrl) || running || !online;
  $<HTMLButtonElement>('runText').disabled = !(hasList && parsedText.dishes.length > 0) || running;
  $('runHint').textContent = recordedShown ? 'Showing a recorded run, not a live one. To check your own menu, add a photo and save your list.'
    : !hasList ? 'Save your allergy list first.' : !imageDataUrl ? 'Add a menu photo.' : '';
}

// ---------- cloud read (OR11) ----------
const CLOUD_READ_LABEL = 'Read with the cloud (more dishes; the photo is sent)';
const CLOUD_READ_HINT = 'Pressing this sends the menu photo, and only the photo, once to the cloud model to read the dish names. Your allergy list, your child\'s name and the staff answers are never sent.';

/** The cloud read button exists only while the Remote Config flag cloud_read_enabled is true (built-in default false) and the cloud is set up. */
function syncCloudReadButton() {
  const want = getSettings().cloudReadEnabled && !!cloudReadEngine;
  const have = document.getElementById('runCloud');
  if (want && !have) {
    const btn = h('button', { id: 'runCloud', class: 'btn ghost', type: 'button' }, CLOUD_READ_LABEL);
    btn.disabled = true;
    btn.addEventListener('click', () => { void run('photo', 'cloud'); });
    const hint = h('p', { class: 'hint', id: 'runCloudHint' }, CLOUD_READ_HINT);
    $('run').after(btn, hint);
  } else if (!want && have) {
    have.remove();
    document.getElementById('runCloudHint')?.remove();
  }
  refreshRunButton();
}

/**
 * The reader for a cloud read: the photo goes to the cloud model ONCE (a short-read re-read gets the first answer back, it never sends the
 * photo again). If the cloud read fails: the on-device model reads the photo when it is ready, else a plain message points to the typed route.
 */
function cloudReadDevice(): DeviceEngine {
  let first: Promise<string> | undefined;
  return {
    async readMenu(img, onPartial, opts) {
      if (first) return first.catch(() => deviceEngineFor({ prompt: READ.prompt, schema: READ.schema }).readMenu(img, onPartial, opts));
      cloudReadSent = true;
      first = (async () => {
        try { return await cloudReadEngine!.readMenu(img); }
        catch (e) {
          if (deviceStatus === 'ready') {
            cloudReadFellBack = true;
            return deviceEngineFor({ prompt: READ.prompt, schema: READ.schema }).readMenu(img, onPartial, opts);
          }
          throw new Error(`${(e as Error).message.slice(0, 120)}. Nothing was read. Type or paste the menu in step 2 instead`);
        }
      })();
      return first;
    },
  };
}

/**
 * OR13: the reader of the private read. The photo goes only to the text program on this device. In mode ocr_text_cloud the recognised text
 * (never the photo) goes to the cloud model. If the text program cannot start, the on-device model reads the photo when it is ready.
 */
function privateDevice(mode: Exclude<PrivateReadMode, 'off'>): DeviceEngine {
  return privateReadDevice(
    mode,
    {
      recognise: async (img) => (await loadOcrEngine()).recognise(photoFile ? await fileToDataUrl(photoFile, OCR_MAX_SIDE).catch(() => img) : img),
      // OR23: lines with their places on the photo (same 2560 px copy as the blur). Absent in an old text program: then nothing is sent (src/privateBoundary.ts).
      recogniseLines: async (img) => {
        const e = await loadOcrEngine();
        if (!e.recogniseLines) throw new Error('The text program gives no line positions');
        const seen = await e.recogniseLines(photoFile ? await fileToDataUrl(photoFile, OCR_MAX_SIDE).catch(() => img) : img);
        privateLinesSeen = { file: photoFile, lines: seen }; // OR38: kept in memory so "See it on your photo" does not read the photo a second time
        return seen;
      },
    },
    ocrTextEngine,
    (st) => { privateStats = st; if (running) renderLeftPanel(lastState); },
    // OR20: the same on-device Gemini Nano reader as private_read_mode off (default read config). Used if the text program cannot start, and when the cloud step fails or the phone is offline. Not ready: the plain text rules are the last step.
    deviceStatus === 'ready' ? buildReader(deviceEngineFor({ prompt: READ.prompt, schema: READ.schema }), READ, readParts) : undefined,
    // OR14: only in mode blur_image_text_cloud. The people in the photo are blurred on this device (the 2560 px copy) before the photo goes anywhere.
    mode === 'blur_image_text_cloud'
      ? { redactor: { redact: async (img) => (await loadRedactor()).redact(img) }, imageStructurer: blurImageTextEngine, photoFor: async (img) => (photoFile ? await fileToDataUrl(photoFile, OCR_MAX_SIDE).catch(() => img) : img), second: getSettings().privateReadPrompt === 'v2' && blurImageOnlyEngine ? { structure: (i) => blurImageOnlyEngine!.structure(i) } : undefined, escalate: getSettings().privateReadEscalate && blurImageTextEngine ? { structure: (t, i) => blurImageTextEngine!.structure(t, i, ESCALATE_MODEL), model: ESCALATE_MODEL } : undefined }
      : undefined,
    { offline: () => navigator.onLine === false },
  );
}

/**
 * How a photo is read (OR4). The published app uses the build 9c settings (one part, 1280 px). The test copy (dev server) takes
 * the same address flags as the batch runner (&maxpx= &tiles= &contrast= &prompt= &schema=, see src/reading.ts), so a variant can be tried by hand.
 * To make a variant the app's default after the A/B, change DEFAULT_READ_CONFIG in src/reading.ts (one line).
 */
const READ = import.meta.env.DEV && /(^|[?&])(maxpx|tiles|prompt|schema|late|local|contrast|overlap|tilems|tileretries|latems)=/.test(location.search) ? parseReadConfig(location.search) : DEFAULT_READ_CONFIG;
/** Parts of the current photo when it is read in several parts (empty = one read of the whole photo). */
let readParts: ReadPart[] = [];

/** OR13: the chosen photo file, kept in memory only so the text program can read a larger copy (2560 px) than the 1280 px copy of the on-device model. Never stored or sent. */
let photoFile: Blob | null = null;
const OCR_MAX_SIDE = 2560;

function setImage(url: string, parts: ReadPart[] = [], file: Blob | null = null) {
  photoFile = file;
  readParts = parts;
  if (url !== imageDataUrl && (recordedShown || (binding.hasResults && resultKind === 'photo'))) clearResults('The photo changed, so the earlier results were cleared. Check the menu again.');
  imageDataUrl = url;
  hidePhotoWarning();
  photoLines = undefined;
  void textLinesOfDataUrl(url).then((n) => { if (imageDataUrl === url) { photoLines = n; if (lastState?.stage === 'done') renderState(lastState); } });
  const p = $<HTMLImageElement>('preview');
  p.src = url;
  p.hidden = false;
  refreshRunButton();
}

// ---------- results ----------
let lastState: CheckState | null = null;

function renderState(s: CheckState) {
  lastState = s;
  const progress = $('progress');
  progress.hidden = false;
  const done = s.dishes.filter((d) => d.state === 'done').length;
  const total = s.dishes.length;
  const pct = s.stage === 'reading' ? 5 : s.stage === 'done' ? 100 : 10 + (total ? (done / total) * 85 : 0);
  $('barFill').style.width = `${pct}%`;
  $('progressText').textContent = s.message;

  if (s.dishes.length) {
    $('resultsCard').hidden = false;
    const ul = $('dishes');
    ul.replaceChildren();
    for (const r of s.dishes) {
      const d = r.decision;
      const li = h('li', { class: `dish ${d ? d.mark : 'pending'}` }, h('h3', {}, r.dish.name));
      if (r.dish.ingredients.length) li.append(h('p', { class: 'ing' }, `Menu lists: ${r.dish.ingredients.join(', ')}`));
      if (d) {
        li.append(h('span', { class: `badge ${d.mark}` }, MARK_LABEL[d.mark]));
        if (s.stage === 'done') { const seeIt = renderSeeIt(s.dishes.indexOf(r)); if (seeIt) li.append(seeIt); }
        // OR10: an answer the kitchen gave at a saved visit. Shown next to the mark; it never changes the mark.
        if (!recordedShown) {
          const last = lastTimeFor(savedVisits, r.dish, $<HTMLInputElement>('restaurant').value);
          if (last) li.append(h('p', { class: 'lastTime' }, lastTimeLine(last)));
        }
        if (r.recipeFrom) {
          li.append(h('span', { class: `src recipeFrom ${r.recipeFrom}` }, recordedShown && r.recipeFrom === 'cloud'
            ? 'Recipe: from the recording'
            : r.recipeFrom === 'device'
              ? 'Recipe: looked up now by the on-device model (the cloud could not be reached; it can raise a label, never clear one)'
              : r.recipeFrom === 'cloud' ? 'Recipe: looked up now by the cloud model'
              : r.recipeFrom === 'cache' ? 'Recipe: from cache (saved on this device from an earlier lookup of this dish name)'
              : 'Recipe: ' + recipeSourceLabel(r.recipeFrom)));
        }
        li.append(h('span', { class: `src ${d.source}` }, d.source === 'cloud'
          ? (recordedShown ? SOURCE_LABEL_CLOUD_RECORDED : SOURCE_LABEL_CLOUD)
          : (recordedShown ? SOURCE_LABEL_DEVICE_RECORDED : SOURCE_LABEL_DEVICE)));
        const reasons = h('ul');
        for (const g of groupReasons(d.findings)) {
          const item = h('li', {}, g.main);
          if (g.more.length) {
            const more = h('details', { class: 'moreWhy' }, h('summary', {}, `${g.more.length} more ${g.more.length === 1 ? 'reason' : 'reasons'}`));
            const sub = h('ul');
            for (const m of g.more) sub.append(h('li', {}, m));
            more.append(sub);
            item.append(more);
          }
          reasons.append(item);
        }
        li.append(reasons);
        if (s.stage === 'done' && d.mark !== 'no_listed') li.append(renderKitchen(r));
      } else {
        li.append(h('span', { class: 'src' }, r.state === 'checking' ? 'Checking...' : 'Waiting'));
      }
      ul.append(li);
    }
    if (s.stage === 'done') {
      // An unread dish never gets a label, so the list says so in its own row (OR6, owner review B1).
      const verdict = assessCoverage(s, s.input === 'text' ? undefined : photoLines, getSettings().noticeRatio);
      if (verdict.incomplete) {
        ul.append(h('li', { class: 'dish unreadRow' }, h('h3', {}, UNREAD_ROW.title),
          h('span', { class: 'badge' }, UNREAD_ROW.badge), h('p', { class: 'hint' }, UNREAD_DETAIL)));
      }
      renderUnreadNotice(verdict);
    } else renderUnreadNotice(null);
  }
  renderLeftPanel(s);
  $<HTMLButtonElement>('next3').disabled = s.stage !== 'done';
  if (s.stage === 'done') { renderWaiter(); void locateOnPhoto(s); }
}

/** The "See it on your photo" block of one dish row. A dish with no match still shows its row; the block says so. */
function renderSeeIt(i: number): HTMLElement | null {
  const c = crops.get(i);
  if (!c) return null;
  if (c.status === 'found') {
    const box = h('details', { class: 'seeIt' }, h('summary', {}, 'See it on your photo'));
    box.open = openCrops.has(i);
    box.addEventListener('toggle', () => { if (box.open) openCrops.add(i); else openCrops.delete(i); });
    box.append(
      h('img', { class: 'crop', src: c.url!, alt: `Your menu photo, cropped around the text "${c.text}", with that text outlined in blue` }),
      h('p', { class: 'hint' }, `Text this device read here: "${c.text}". The outline is where it is on your photo. Cropped on this device; never sent.`));
    return box;
  }
  return h('p', { class: 'seeIt none hint' }, h('b', {}, 'See it on your photo: '), c.status === 'none' ? NOT_FOUND_LINE : NO_TEXT_PROGRAM_LINE);
}

/** After the marks are done: finds each dish on the parent's own photo, on this device, and cuts the crops. Nothing here makes a request. */
async function locateOnPhoto(s: CheckState) {
  if (s.input !== 'photo' || cropStarted || s.dishes.length === 0) return;
  // The text program is loaded only by the private read (flag off: it is never loaded, a settled promise). So a live run gets crops when the private read already gave the
  // lines; the recorded sample may load it, because the parent asked to see a recording and nothing is sent.
  if (!recordedShown && !(privateLinesSeen && privateLinesSeen.file === photoFile)) return;
  cropStarted = true;
  const stamp = ++cropRun;
  const note = $('cropNote');
  note.hidden = false;
  note.textContent = 'Finding each dish on your photo, on this device. The photo and the crops are never sent.';
  const found = new Map<number, CropInfo>();
  try {
    const src = recordedShown ? recorded.image : photoFile ? await fileToDataUrl(photoFile, OCR_MAX_SIDE).catch(() => imageDataUrl) : imageDataUrl;
    let lines: OcrLines | undefined = !recordedShown && privateLinesSeen && privateLinesSeen.file === photoFile ? privateLinesSeen.lines : undefined;
    if (!lines) {
      const e = await loadOcrEngine();
      if (!e.recogniseLines) throw new Error('no line positions');
      lines = await e.recogniseLines(src);
    }
    const img = await loadPicture(src);
    s.dishes.forEach((r, i) => {
      const m = locateDish(r.dish, lines);
      found.set(i, m ? { status: 'found', url: drawCrop(img, lines!.width, lines!.height, m.boxes), text: m.text } : { status: 'none' });
    });
  } catch {
    s.dishes.forEach((_r, i) => found.set(i, { status: 'unavailable' }));
  }
  if (stamp !== cropRun) return; // the results were cleared or replaced meanwhile
  for (const [i, c] of found) crops.set(i, c);
  const n = [...found.values()].filter((c) => c.status === 'found').length;
  note.textContent = [...found.values()].every((c) => c.status === 'unavailable') ? NO_TEXT_PROGRAM_LINE
    : `${n} of ${found.size} dishes found on your photo, on this device. Open "See it on your photo" on a dish to check the read. The photo and the crops are never sent.`;
  if (lastState) renderState(lastState);
}

function renderUnreadNotice(verdict: { incomplete: boolean; reasons: string[] } | null) {
  const box = $('unreadNotice');
  box.hidden = !verdict?.incomplete;
  if (!verdict?.incomplete) return;
  $('unreadHead').textContent = UNREAD_NOTICE;
  $('unreadWhy').textContent = `${verdict.reasons.join(' ')} ${UNREAD_DETAIL}`;
  // A recording replays stored answers, so "read again" only makes sense for a live photo.
  $('readAgain').hidden = recordedShown || resultKind === 'text';
}

// ---------- kitchen conversation (OR6) ----------
function kitchenLang(): LangCode { return ($<HTMLSelectElement>('menuLang').value || 'en') as LangCode; }

// ---------- the staff reader (W9) ----------
// The parent types or pastes what the staff said; the on-device model (LanguageModel, never the cloud) suggests one answer with a quote
// that code has checked against the staff's words. The suggestion only pre-marks a button; nothing is recorded until the parent taps.
const staff = new StaffReaderState();
/** The on-device model's state, checked once when the box is first shown. null = not checked yet. */
let staffModel: Awaited<ReturnType<typeof getOnDeviceReviewModel>> | null = null;
let staffModelChecking = false;
/** On-device speech per menu language: true = available now. Missing = not checked yet. */
const voiceOk = new Map<LangCode, boolean>();
let listening: Listening | null = null;

function checkStaffModel() {
  if (staffModel || staffModelChecking) return;
  staffModelChecking = true;
  void getOnDeviceReviewModel().then((r) => {
    staffModel = r; staffModelChecking = false;
    staff.stats.unavailable = r.model ? undefined : r.note;
    // Only a not-ready model changes what is on screen; a ready one needs no redraw (the parent may already be typing).
    if (!r.model && lastState) renderState(lastState);
  });
}

/** Record an answer the parent tapped. The staff text and the suggestion for this question are dropped here. */
function recordAnswer(t: KitchenTopic, a: Answer) {
  staff.confirm(t.key, a);
  kitchenLog.set(t.key, a);
}

/** Pre-mark the button the app suggests (a look only; it records nothing and is not a pressed state). */
function markSuggested(b: HTMLButtonElement, t: KitchenTopic, a: Answer) {
  const sg = staff.suggestion(t.key);
  if (sg && sg.answer === a) {
    b.classList.add('suggested');
    b.setAttribute('data-suggested', 'true');
    b.setAttribute('aria-label', `${b.getAttribute('aria-label') ?? ANSWER_LABEL[a]} (suggested from the staff's words; tap to record)`);
  }
}

function suggestionLines(sg: Suggestion): HTMLElement {
  const box = h('div', { class: 'staffSuggest', role: 'status' });
  if (sg.answer !== 'unclear') {
    box.append(h('p', { class: 'suggestedFrom' }, `Suggested from: "${sg.quote}"`));
    box.append(h('p', { class: 'hint' }, `${sg.hedged ? 'The reply sounded unsure, so the suggestion is "Kitchen cannot confirm". ' : ''}The marked button is only a suggestion: "${ANSWER_LABEL[sg.answer]}". Nothing is recorded until you tap a button.`));
  } else {
    box.append(h('p', { class: 'suggestedFrom' }, 'Could not read a clear answer from these words. Tap the button that fits what you heard.'));
    if (sg.discarded === 'quote_not_in_text' || sg.discarded === 'no_quote') box.append(h('p', { class: 'hint' }, 'The model\'s answer was thrown away because its quote was not in the staff\'s words.'));
  }
  return box;
}

/** The text box and the "Read it on this phone" button for one question. null when the setting is off. */
function staffReaderBox(t: KitchenTopic, dishName: string): HTMLElement | null {
  if (!getSettings().staffReader) return null;
  staff.stats.shown = true;
  checkStaffModel();
  const lang = kitchenLang();
  const notReady = staffModel && !staffModel.model ? staffModel.note : '';
  const box = h('div', { class: 'staffRead', role: 'group', 'aria-label': `What the staff said about ${dishName}` });
  const ta = h('textarea', { rows: '3', maxlength: String(MAX_STAFF_CHARS), autocomplete: 'off', spellcheck: 'false', 'aria-label': `What did the staff say about ${dishName}? Type it or paste it, any language`, placeholder: 'e.g. "No peanuts in the sauce, only soy and sugar."' });
  ta.value = staff.draft(t.key);
  ta.addEventListener('input', () => staff.setDraft(t.key, ta.value));
  box.append(h('label', { class: 'staffLabel' }, h('span', {}, 'What did the staff say? (type it or paste it, any language)'), ta));
  const note = h('p', { class: 'hint staffNote', 'aria-live': 'polite' });
  const read = h('button', { type: 'button', class: 'btn', 'aria-label': `Read the staff reply about ${dishName} on this phone` }, 'Read it on this phone');
  const mic = h('button', { type: 'button', class: 'btn ghost mic', hidden: '', 'aria-label': 'Speak the staff reply into the box, recognised on this phone' }, 'Speak it (on this phone)');
  const row = h('div', { class: 'staffButtons' }, read, mic);
  box.append(row, note);
  if (notReady) {
    read.disabled = true;
    note.textContent = `This phone's built-in model is not ready here (${notReady}), so it cannot read a reply. Use the three answer buttons as before.`;
  } else {
    const sg = staff.suggestion(t.key);
    const err = staff.error(t.key);
    if (err) note.textContent = err === 'timeout' ? 'The model took too long. Try again, or use the answer buttons.' : 'The model could not read this. Use the answer buttons.';
    if (sg) box.append(suggestionLines(sg));
  }
  const readNow = async () => {
    const text = ta.value;
    staff.setDraft(t.key, text);
    if (!text.trim()) { note.textContent = 'Type or paste what the staff said first.'; return; }
    if (text.length > MAX_STAFF_CHARS) { note.textContent = `That is too long (more than ${MAX_STAFF_CHARS} characters). Keep the part about this dish.`; return; }
    read.disabled = true; note.textContent = 'Reading on this phone...';
    const m = staffModel?.model ? staffModel : await getOnDeviceReviewModel();
    staffModel = m;
    if (!m.model) {
      staff.stats.unavailable = m.note;
      if (lastState) renderState(lastState);
      return;
    }
    staff.stats.unavailable = undefined;
    staff.setBusy(t.key, true);
    const res = await readStaffReply(m.model, { dish: dishName, topicLabel: TOPIC_LABEL[t.topic], allergen: t.allergenLabel }, text);
    staff.setBusy(t.key, false);
    staff.take(t.key, res);
    if (lastState) renderState(lastState);
  };
  read.addEventListener('click', () => { void readNow(); });
  // Optional voice: shown only if this browser can recognise the menu's language on the device (no cloud speech, nothing downloaded).
  const showMic = () => { mic.hidden = false; };
  const known = voiceOk.get(lang);
  if (known) showMic();
  else if (known === undefined) void onDeviceSpeechAvailable(lang).then((ok) => { voiceOk.set(lang, ok); if (ok && mic.isConnected) showMic(); });
  mic.addEventListener('click', async () => {
    if (listening) { listening.stop(); return; }
    mic.textContent = 'Listening... tap to stop';
    const l = await listenOnDevice(lang, (text) => { ta.value = `${ta.value} ${text}`.trim().slice(0, MAX_STAFF_CHARS); staff.setDraft(t.key, ta.value); },
      (why) => { listening = null; mic.textContent = 'Speak it (on this phone)'; if (why && why !== 'no-speech' && why !== 'aborted') note.textContent = `Speech was not recognised on this phone (${why}). Type it instead.`; });
    if (!l) { mic.textContent = 'Speak it (on this phone)'; mic.hidden = true; voiceOk.set(lang, false); note.textContent = 'This browser cannot recognise speech on the phone itself, so the microphone is off. Type or paste instead.'; return; }
    listening = l;
  });
  return box;
}

function renderKitchen(r: DishResult): HTMLElement {
  const wrap = h('div', { class: 'talk' });
  const topics = kitchenTopics(r.dish, r.decision, r.recipe, resultList);
  if (topics.length === 0) return wrap;
  const key = r.dish.name;
  const open = openDishes.has(key);
  const toggle = h('button', { type: 'button', class: 'btn', 'aria-expanded': String(open) }, open ? 'Close the kitchen conversation' : 'Talk to the kitchen about this dish');
  toggle.addEventListener('click', () => { if (openDishes.has(key)) openDishes.delete(key); else openDishes.add(key); if (lastState) renderState(lastState); });
  wrap.append(toggle);
  const summary = dishConversationSummary(topics, kitchenLog);
  const round = roundOf(topics, kitchenLog);
  wrap.append(h('p', { class: 'round', 'aria-label': `${round.text} questions for ${key}` }, round.text));
  if (summary) wrap.append(h('p', { class: 'convSummary' }, summary));
  // OR36: the follow-up loop. After an answer that does not settle the dish, the NEXT question is on the dish itself:
  // one tap shows it full screen to the waiter, one tap records the reply. An answer is a note; it never changes the mark.
  const nq = round.asked > 0 ? nextQuestion(topics, kitchenLog) : null;
  if (nq) wrap.append(renderFollowUp(r.dish.name, nq.topic, nq.again, round.text));
  else if (round.asked > 0) wrap.append(h('p', { class: 'followDone' }, 'Every question for this dish has a staff answer. The mark above is unchanged: it is the app\'s label, not the staff\'s.'));
  if (!open) return wrap;
  const panel = h('div', { class: 'kitchen' });
  const menuLang = kitchenLang();
  const parentLang = $<HTMLSelectElement>('parentLang').value as LangCode;
  const langs = new Map(LANGUAGES.map((l) => [l.code, l.name]));
  for (const t of topics) {
    panel.append(h('p', { class: 'qhead' }, `${TOPIC_LABEL[t.topic]}: ${t.allergenLabel}`));
    const infer = h('div', { class: 'infer' }, h('b', {}, 'What the typical recipe suggests (an inference, not this kitchen)'));
    const ul = h('ul');
    for (const line of inferenceLines(t)) ul.append(h('li', {}, line));
    infer.append(ul);
    panel.append(infer);
    const ask = h('div', { class: 'ask' }, h('span', { lang: menuLang }, questionText(t, menuLang, resultList)));
    if (parentLang !== menuLang) ask.append(h('small', { lang: parentLang }, `${langs.get(parentLang)}: ${questionText(t, parentLang, resultList)}`));
    panel.append(h('b', { class: 'hint' }, `Ask the kitchen (${langs.get(menuLang)}):`), ask);
    const answers = h('div', { class: 'answers' });
    for (const a of ['contains', 'not_used', 'cannot_confirm'] as Answer[]) {
      const b = h('button', { type: 'button', class: 'btn ghost', 'aria-pressed': String(kitchenLog.get(t.key) === a) }, ANSWER_LABEL[a]);
      markSuggested(b, t, a);
      b.addEventListener('click', () => { recordAnswer(t, a); if (lastState) renderState(lastState); });
      answers.append(b);
    }
    panel.append(answers);
    const reader = staffReaderBox(t, key);
    if (reader) panel.append(reader);
    const got = kitchenLog.get(t.key);
    panel.append(h('div', { class: 'staff' }, h('b', {}, 'What the staff said (your note, kept apart from the recipe)'), got ? ANSWER_NOTE[got] : 'Not asked yet.'));
  }
  const next = lastState?.dishes.filter((d) => d.decision && d.decision.mark !== 'no_listed' && d.dish.name !== key && kitchenTopics(d.dish, d.decision, d.recipe, resultList).length)
    .find((d) => !openDishes.has(d.dish.name));
  if (next) {
    const nb = h('button', { type: 'button', class: 'btn' }, `Next dish: ${next.dish.name}`);
    nb.addEventListener('click', () => { openDishes.delete(key); openDishes.add(next.dish.name); if (lastState) renderState(lastState); });
    panel.append(nb);
  }
  wrap.append(panel);
  return wrap;
}

/** The next question for a dish: shown in the menu's language (and the parent's), with full screen and the three reply buttons. */
function renderFollowUp(dishName: string, t: KitchenTopic, again: boolean, roundText: string): HTMLElement {
  const menuLang = kitchenLang();
  const parentLang = $<HTMLSelectElement>('parentLang').value as LangCode;
  const langs = new Map(LANGUAGES.map((l) => [l.code, l.name]));
  const box = h('div', { class: 'followUp', role: 'group', 'aria-label': `Next question for ${dishName}` });
  box.append(h('p', { class: 'followHead' }, again ? `Ask again (${roundText}): the kitchen could not confirm` : `Next question to ask (${roundText})`));
  const ask = h('div', { class: 'ask' }, h('span', { lang: menuLang }, questionText(t, menuLang, resultList)));
  if (parentLang !== menuLang) ask.append(h('small', { lang: parentLang }, `${langs.get(parentLang)}: ${questionText(t, parentLang, resultList)}`));
  box.append(ask);
  const full = h('button', { type: 'button', class: 'btn primary', 'aria-label': `Show the next question for ${dishName} full screen to the waiter` }, 'Show this question to the waiter');
  full.addEventListener('click', () => openQuestionFull(dishName, t));
  box.append(full, replyButtons(t, `for ${dishName}`));
  const reader = staffReaderBox(t, dishName);
  if (reader) box.append(reader);
  return box;
}

/** The three reply buttons for one question. Pressing the pressed one again clears it (KitchenLog.set). */
function replyButtons(t: KitchenTopic, forWhat: string): HTMLElement {
  const answers = h('div', { class: 'answers' });
  for (const a of ['contains', 'not_used', 'cannot_confirm'] as Answer[]) {
    const b = h('button', { type: 'button', class: 'btn ghost', 'aria-pressed': String(kitchenLog.get(t.key) === a), 'aria-label': `Record the reply ${forWhat}: ${ANSWER_LABEL[a]}` }, ANSWER_LABEL[a]);
    markSuggested(b, t, a);
    b.addEventListener('click', () => { recordAnswer(t, a); closeQuestionFull(); if (lastState) renderState(lastState); });
    answers.append(b);
  }
  return answers;
}

/** The question full screen, large, in the menu's language, for the waiter to read. */
function openQuestionFull(dishName: string, t: KitchenTopic) {
  const menuLang = kitchenLang();
  const parentLang = $<HTMLSelectElement>('parentLang').value as LangCode;
  const box = $('qFull');
  $('qFullDish').textContent = dishName;
  const menuEl = $('qFullMenu');
  menuEl.textContent = questionText(t, menuLang, resultList);
  menuEl.setAttribute('lang', menuLang);
  const parentEl = $('qFullParent');
  parentEl.textContent = parentLang !== menuLang ? questionText(t, parentLang, resultList) : '';
  parentEl.setAttribute('lang', parentLang);
  parentEl.hidden = parentLang === menuLang;
  const ans = $('qFullAnswers');
  ans.replaceChildren(replyButtons(t, `for ${dishName}`));
  box.hidden = false;
  document.body.classList.add('qfull');
  $('qFullClose').focus();
}
function closeQuestionFull() { $('qFull').hidden = true; document.body.classList.remove('qfull'); }

// ---------- end-of-visit summary (OR36) ----------
function stampEl(st: { kind: string; label: string; glyph: string }): HTMLElement {
  return h('span', { class: `stamp ${st.kind}` }, h('span', { 'aria-hidden': 'true' }, `${st.glyph} `), st.label);
}

function renderSummary() {
  const card = $('summaryCard');
  const fromMenu = !!lastState && lastState.stage === 'done';
  card.hidden = !fromMenu;
  if (!fromMenu) return;
  const dishes = summaryDishes(lastState!.dishes, resultList, kitchenLang(), $<HTMLSelectElement>('parentLang').value as LangCode, kitchenLog);
  const box = $('summaryList');
  box.replaceChildren();
  $('summaryIntro').textContent = dishes.length === 0
    ? 'No dish was marked "Ask the kitchen" or "Avoid" on this menu. The marks are not a guarantee: always ask the kitchen.'
    : `${dishes.length} dish${dishes.length === 1 ? '' : 'es'} to watch. The first stamp is the app's label and a staff answer never lowers it. The second stamp is what the staff said, as you recorded it. The app did not check it.`;
  for (const d of dishes) {
    const li = h('li', { class: `sumDish ${d.mark}` });
    li.append(h('h3', {}, d.name), h('div', { class: 'stamps' }, stampEl(d.markStamp), stampEl(d.staffStamp)), h('p', { class: 'round' }, d.round));
    // OR38: the crop of the parent's own photo (on this device only) next to the dish.
    const ci = lastState!.dishes.findIndex((r) => r.dish.name === d.name);
    const c = crops.get(ci);
    if (c?.status === 'found') li.append(h('figure', { class: 'sumThumb' }, h('img', { src: c.url!, alt: `Your menu photo around "${c.text}", the text outlined in blue` }), h('figcaption', { class: 'hint' }, `On your photo: "${c.text}"`)));
    else if (c) li.append(h('p', { class: 'hint sumThumbNone' }, `On your photo: ${c.status === 'none' ? NOT_FOUND_LINE : NO_TEXT_PROGRAM_LINE}`));
    if (d.asked.length === 0) li.append(h('p', { class: 'sumNone' }, 'No question asked yet.'));
    for (const a of d.asked) {
      li.append(h('div', { class: 'sumQ' },
        h('p', { class: 'sumTopic' }, a.topic),
        h('p', {}, h('b', {}, 'Question asked: '), a.question),
        ...(a.parentQuestion ? [h('p', { class: 'hint' }, a.parentQuestion)] : []),
        h('p', {}, h('b', {}, 'Staff answer: '), a.answer)));
    }
    if (d.next) li.append(h('p', { class: 'sumNext' }, h('b', {}, d.next.again ? 'Still to ask again: ' : 'Still to ask: '), d.next.question));
    box.append(li);
  }
  $('summarySend').textContent = HANDOVER_LABEL[handoverMethod(navigator)];
  $('summarySave').hidden = recordedShown;
}

function renderLeftPanel(s: CheckState | null) {
  const p = $('leftPanel');
  p.replaceChildren();
  p.append(h('ul', { class: 'never' },
    h('li', {}, 'Your allergy list: never sent'),
    h('li', {}, resultPrivate === 'blur_image_text_cloud' && privateStats?.imageSent && s?.input === 'photo'
      ? (privateStats.secondReadSent ? PHOTO_SENT_TWICE_LINE : PHOTO_SENT_ONCE_LINE)
      : resultReader === 'cloud' && cloudReadSent && s?.input === 'photo'
      ? 'Your menu photo: sent once to the cloud model to read the dish names (you pressed Read with the cloud)'
      : !s?.input && cloudConfigured && getSettings().privateReadMode === 'blur_image_text_cloud'
      ? 'Your menu photo: not sent yet. When you press "Check this menu", people and faces are blurred on this device first; then the blurred photo goes to the cloud model to read the dish names'
      : 'Your menu photo: never sent. The photo check (size, light, focus) runs on this device and uses no model'),
    ...(resultPrivate === 'blur_image_text_cloud' && s?.input === 'photo' ? [h('li', {}, BLUR_PROMISE)] : []),
    h('li', {}, `Your saved visits (restaurant name, date, dishes, marks, what the staff said): never sent. ${savedVisits.length} saved on this device`),
    h('li', {}, 'The text for the other parent: made on this device and handed to your phone\'s share sheet or the clipboard; this app sends it nowhere'),
    h('li', {}, 'The typed or pasted menu text: never sent (only the dish names in it go to the lookup below)'),
    h('li', {}, 'Dish names (printed name and English name) that the recipe cache on this device does not already hold: sent to the cloud model in lookups of at most 8 names (up to 3 at a time, each retried once if needed), to look up typical recipes. Shown below')));
  // The mode of each step (OR7a). Names are the Firebase AI Logic inference modes.
  const st = s?.recipeStep;
  const model = activeRecipeModel();
  const photoLine = s?.input === 'text'
    ? 'Menu reading: typed text, split into dishes on this device by plain rules. No model ran and nothing was sent.'
    : resultPrivate !== 'off' && s?.input === 'photo'
    ? privateReadLine(privateStats, resultPrivate, resultPrivate === 'blur_image_text_cloud' ? blurReadModel() : model, OCR_TEXT_MODE, getSettings().privateReadPrompt === 'v2' && !!blurImageOnlyEngine)
    : resultReader === 'cloud' && cloudReadSent
    ? `Menu photo read: ${CLOUD_READ_MODE}, by ${model}, because you pressed Read with the cloud. Only the photo and the read instruction were sent: no allergy list, no name, no staff answer.${cloudReadFellBack ? ' The cloud read failed, so the on-device model read the photo instead.' : ''}`
    : !s?.input && cloudConfigured && getSettings().privateReadMode === 'blur_image_text_cloud'
    ? privateReadLine(undefined, 'blur_image_text_cloud', blurReadModel(), OCR_TEXT_MODE, getSettings().privateReadPrompt === 'v2' && !!blurImageOnlyEngine)
    : `Menu photo read: ${PHOTO_MODE}. The photo is read by the on-device model only. If that model is not ready, the photo is not read and nothing is sent.`;
  const used = !st ? 'No lookup yet.'
    : [
      ...recipeStepLines(st),
      st.lookedUp ? `${st.lookedUp} dish name${st.lookedUp === 1 ? '' : 's'} looked up now${st.batches ? ` in ${st.batches} request${st.batches === 1 ? '' : 's'}${st.failedBatches ? ` (${st.failedBatches} got no answer)` : ''}` : ''}${st.answeredBy === 'device' ? ' by the on-device model (the cloud could not be reached)' : st.answeredBy === 'cloud' ? ` by the cloud model (${recordedShown ? 'as recorded' : model})` : ' (no answer)'}.` : '',
      !st.fromCache && !st.fromPack && !st.sharedAsked && !st.lookedUp ? 'No dish name was sent in this run.' : '',
    ].filter(Boolean).join(' ');
  const cfg = getSettings();
  p.append(h('ul', { class: 'modes' },
    h('li', {}, photoLine),
    h('li', {}, `Recipe lookup: ${RECIPE_MODE}. Dish names go to ${cloudConfigured ? model : 'no cloud model (cloud step off)'}; if the cloud cannot be reached, the on-device model answers the same text. This run: ${used}`),
    ...(s?.review ? [h('li', { class: 'privateReview' }, privateReviewLine(s.review))] : []),
    ...(getSettings().staffReader && (staff.stats.shown || staff.stats.reads) ? [h('li', { class: 'staffReader' }, staffReaderLine(staff.stats))] : []),
    h('li', {}, `Recipe cache: ${cfg.recipeCacheEnabled ? 'on' : 'off (switched off by a setting)'}; ${cacheCount} dish recipe${cacheCount === 1 ? '' : 's'} saved on this device. Only public recipes are saved, never your list, photo, typed text or staff answers.`),
    h('li', {}, `App settings (Remote Config): ${cfg.note}. Values now: recipe model ${cfg.recipeModel}, cache ${cfg.recipeCacheEnabled ? 'on' : 'off'}, notice ratio ${cfg.noticeRatio}${cfg.cloudReadEnabled ? ', cloud read on' : ''}${cfg.privateReadMode !== 'off' ? `, private read ${cfg.privateReadMode}${cfg.privateReadMode === 'blur_image_text_cloud' ? ` (model ${blurReadModel()})` : ''}` : ''}.`),
    h('li', {}, cloudConfigured ? 'The settings request to Firebase carries only the app\'s random Firebase installation id. It carries no dish, list, photo or text.' : 'No settings request is made (no Firebase config).')));
  if (recordedShown) p.append(h('p', { class: 'hint' }, `This is a recording. This page sent nothing. The text below is what the real run sent on ${recorded.recordedAt.slice(0, 10)}.`));
  const log = s?.cloudLog ?? [];
  if (log.length === 0) {
    p.append(h('p', {}, !cloudConfigured ? 'Nothing has left this device. The cloud recipe lookup is off.' : s?.stage === 'done' ? 'No dish names left this device for the recipe lookup in this run (every recipe was already saved on this device).' : 'No dish names have left this device for the recipe lookup yet.'));
    return;
  }
  for (const e of log) {
    p.append(h('p', {}, `${recordedShown ? 'Recorded: ' : ''}${e.at.slice(11, 19)} UTC, attempt ${e.attempt}, ${e.outcome}${e.answeredBy === 'device' ? ' (answered by the on-device model)' : ''}${e.error ? `: ${e.error}` : ''}. Dish names sent: ${e.dishNames.join('; ')}`));
    p.append(h('p', { class: 'hint' }, 'Exact text sent to the cloud model:'));
    p.append(h('pre', {}, e.prompt));
  }
}

/** The card input now: the active list, or the list of the run on screen, plus the dishes that need a question. */
function cardInput(): CardInput {
  const onScreen = !!lastState && lastState.stage === 'done';
  const menuSel = $<HTMLSelectElement>('menuLang');
  const flagged = onScreen ? lastState!.dishes.filter((d) => d.decision && d.decision.mark !== 'no_listed').map((d) => d.dish.name) : [];
  return {
    childName: recordedShown && onScreen ? `the recorded list (${recorded.listName})` : activeProfile(store).name,
    list: onScreen ? resultList : list,
    menuLang: menuSel.value as LangCode,
    parentLang: $<HTMLSelectElement>('parentLang').value as LangCode,
    flagged,
    kitchenLines: kitchenCardLinesNow(),
  };
}

/** The staff answers recorded so far, for the saved card (kept apart from the recipe inference). */
function kitchenCardLinesNow(): string[] {
  if (!lastState || lastState.stage !== 'done') return [];
  const items: { topic: KitchenTopic; answer: Answer }[] = [];
  for (const r of lastState.dishes) {
    if (!r.decision || r.decision.mark === 'no_listed') continue;
    for (const t of kitchenTopics(r.dish, r.decision, r.recipe, resultList)) {
      const answer = kitchenLog.get(t.key);
      if (answer) items.push({ topic: t, answer });
    }
  }
  return kitchenCardLines(items);
}

function renderWaiter() {
  const menuSel = $<HTMLSelectElement>('menuLang');
  const detected = lastState?.stage === 'done' ? normalizeLang(lastState.language) : null;
  if (detected && menuSel.dataset.auto !== 'done') { menuSel.value = detected; menuSel.dataset.auto = 'done'; }
  const c = cardInput();
  const fromMenu = !!lastState && lastState.stage === 'done';
  $('cardDone').textContent = fromMenu ? 'Done: your card is ready. Show it to the waiter, or send it to the other parent.' : 'Your card is ready. Show it to the waiter, or send it to the other parent.';
  $('cardTitle').textContent = `Allergy card: ${c.childName}`;
  $('cardHint').textContent = fromMenu
    ? 'Show this to the waiter. It names the dishes marked "Ask the kitchen" or "Avoid" on this menu.'
    : 'This card is made from the saved list alone, so it needs no menu photo and no network. Pick the language of the restaurant.';
  const box = $('waiter');
  box.replaceChildren();
  cardBlocks(c).forEach((b, i) => {
    box.append(h('div', { class: `waiterBox${i === 0 ? ' big' : ''}` }, h('h3', {}, i === 0 ? `Show this to the waiter (${b.langName})` : `Your language (${b.langName})`), h('p', { lang: b.lang }, b.text)));
  });
  if (fromMenu && !detected) box.append(h('p', { class: 'hint noprint' }, 'The menu language was not recognised. Pick it above.'));
  renderSummary();
  // OR10: saving a visit needs a live check on screen (a recording has nothing of yours to keep).
  $('visitSave').hidden = !(fromMenu && !recordedShown);
  if (fromMenu && !recordedShown && !$<HTMLInputElement>('visitName').value) $<HTMLInputElement>('visitName').value = $<HTMLInputElement>('restaurant').value;
}

// ---------- one step at a time ----------
let step: StepId = 1;
const hasResults = () => !$('resultsCard').hidden;

function refreshSteps() {
  const ctx = { hasList: list.allergens.length + list.custom.length > 0, hasResults: hasResults() };
  document.querySelectorAll<HTMLElement>('main > .card[data-step]').forEach((el) => {
    el.classList.toggle('off', Number(el.dataset.step) !== step);
  });
  document.querySelectorAll<HTMLButtonElement>('#stepList button').forEach((b) => {
    const id = Number(b.dataset.step) as StepId;
    b.disabled = !canEnter(id, ctx);
    if (id === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  $('stepLabel').textContent = progressLabel(step);
  $('stepFill').style.width = `${progressPercent(step)}%`;
  $<HTMLButtonElement>('next1').disabled = !ctx.hasList;
  $<HTMLButtonElement>('goCard').disabled = !ctx.hasList;
}

function goStep(id: StepId) {
  const ctx = { hasList: list.allergens.length + list.custom.length > 0, hasResults: hasResults() };
  if (!canEnter(id, ctx)) return;
  step = id;
  if (id === 4) renderWaiter();
  document.body.classList.remove('showcard');
  refreshSteps();
  window.scrollTo({ top: 0 });
}

function renderStepper() {
  const ol = $('stepList');
  for (const st of STEPS) {
    const b = h('button', { type: 'button', 'data-step': String(st.id) }, `${st.id}. ${st.short}`);
    b.addEventListener('click', () => goStep(st.id));
    ol.append(h('li', {}, b));
  }
}

function saveCardFile() {
  const blob = new Blob([cardText(cardInput())], { type: 'text/plain;charset=utf-8' });
  const a = h('a', { href: URL.createObjectURL(blob), download: cardFileName(cardInput().childName) });
  document.body.append(a);
  a.click();
  a.remove();
}

function registerShell() {
  const note = $('installNote');
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) {
    note.textContent = 'Offline use is switched on in the published app, not in this test copy.';
    return;
  }
  navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(() => {
    note.textContent = 'This app is saved on this device: it opens with no network.';
  }).catch(() => { note.textContent = 'This browser did not allow saving the app for offline use.'; });
}

/** Remove the results on screen (they belong to an older list, photo or run) and stop any run from writing to the screen. */
function clearResults(note = '') {
  binding.invalidate();
  recordedShown = false;
  runKey = '';
  resultKind = 'photo';
  resultReader = 'device';
  cloudReadSent = false;
  cloudReadFellBack = false;
  resultPrivate = 'off';
  privateStats = undefined;
  $('inputNote').hidden = true;
  $('inputNote').textContent = '';
  lastState = null;
  crops.clear(); openCrops.clear(); cropStarted = false; cropRun++; privateLinesSeen = undefined;
  $('cropNote').hidden = true; $('cropNote').textContent = '';
  kitchenLog.clear();
  staff.clear();
  openDishes.clear();
  currentVisitId = '';
  $('visitSaved').textContent = VISIT_SAVE_NOTE;
  $('shareNote').textContent = '';
  $('unreadNotice').hidden = true;
  $('resultsCard').hidden = true;
  $('progress').hidden = true;
  $('dishes').replaceChildren();
  $('recBanner').hidden = true;
  $('recBanner').replaceChildren();
  $<HTMLSelectElement>('menuLang').dataset.auto = '';
  renderLeftPanel(null);
  $('staleNote').textContent = note;
  $('staleNote').hidden = !note;
  refreshSteps();
  if (step === 3 || step === 4) goStep(2);
}

/** The result step opens as soon as a run starts, so the parent sees the progress there. */
function openResultsShell() {
  $('resultsCard').hidden = false;
  $('progress').hidden = false;
  $<HTMLButtonElement>('next3').disabled = true;
  goStep(3);
}

/** The photo route (`kind` 'photo') or the typed menu route (`kind` 'text'). Both end in the same checks, labels and kitchen conversation. */
async function run(kind: 'photo' | 'text' = 'photo', reader: 'device' | 'cloud' = 'device') {
  if (running) return;
  running = true;
  refreshRunButton();
  clearResults(); // a new run never shows the previous dishes
  const runList = list;
  const text = $<HTMLTextAreaElement>('menuText').value;
  const runImage = kind === 'text' ? `text:${text}` : imageDataUrl;
  const runParts = kind === 'text' ? [] : readParts;
  resultKind = kind;
  resultReader = kind === 'photo' ? reader : 'device';
  // OR13: the private read is used for a photo read by the device route, only while the Remote Config value private_read_mode is ocr or ocr_text_cloud.
  const pmode: PrivateReadMode = kind === 'photo' && reader === 'device' ? getSettings().privateReadMode : 'off';
  resultPrivate = pmode;
  runKey = runImage;
  resultList = runList;
  const id = binding.begin(runList, runImage);
  openResultsShell();
  const note = $('inputNote');
  note.textContent = kind === 'text' ? ['Typed menu: ' + parsedText.dishes.length + ' dish' + (parsedText.dishes.length === 1 ? '' : 'es') + ' found on this device.', ...parsedText.notes].join(' ') : '';
  note.hidden = kind !== 'text';
  const show = (s: CheckState) => { if (binding.accepts(id, runList, runImage)) renderState(s); };
  // The photo route never runs on a typed menu: this engine fails loudly if it is ever called.
  const noPhotoDevice: DeviceEngine = { async readMenu() { throw new Error('No photo on the typed menu route'); } };
  try {
    const final = await runCheck({
      imageDataUrl: kind === 'text' ? '' : runImage, list: runList,
      ...(kind === 'text' ? { textMenu: parsedText } : {}),
      ...(kind === 'photo' && reader === 'cloud' ? { reader: 'cloud' as const } : {}),
      // OR27: the private read sends the blurred photo and the text to the cloud, so the progress line must not say "on this device".
      ...(kind === 'photo' && reader === 'device' && pmode === 'blur_image_text_cloud' ? { readingLabel: 'Blurring people on this device, then reading the menu in the cloud...' } : {}),
      device: kind === 'text' ? noPhotoDevice : reader === 'cloud' ? cloudReadDevice() : pmode !== 'off' ? privateDevice(pmode) : buildReader(deviceEngineFor({ prompt: READ.prompt, schema: READ.schema }), READ, runParts),
      ...(kind === 'photo' && reader !== 'cloud' && pmode === 'off' && runParts.length > 1 ? { deviceTimeoutMs: 3_600_000, deviceRetries: 0 } : {}),
      // OR13: the text program may need to load first (about 39 MB, once): one long try, no second pass.
      ...(pmode !== 'off' ? { deviceTimeoutMs: 300_000, deviceRetries: 0 } : {}),
      // OR12 (flag late=keep, default off): a late answer of the one-call read is kept while the whole budget lasts.
      ...(kind === 'photo' && reader !== 'cloud' && pmode === 'off' && lateOf(READ) ? { late: lateOf(READ) } : {}),
      // A cloud read is tried once: a retry would send the photo again.
      ...(kind === 'photo' && reader === 'cloud' ? { deviceRetries: 0 } : {}),
      // Offline with the on-device model ready: the recipe step (PREFER_IN_CLOUD) may still answer from that model.
      cloud: online || deviceStatus === 'ready' ? cloudEngine : undefined,
      cloudTimeoutMs: deviceStatus === 'ready' ? 90_000 : undefined,
      cache: getSettings().recipeCacheEnabled ? recipeCache : undefined,
      recipeModel: activeRecipeModel(),
      // W7: the private on-device review (setting private_review, default on; runs only when Gemini Nano is ready; the list never leaves the device).
      review: { enabled: getSettings().privateReview, getModel: getOnDeviceReviewModel },
      onUpdate: show,
    });
    show(final);
    if (reader === 'cloud' && cloudReadFellBack && binding.accepts(id, runList, runImage)) {
      note.textContent = 'The cloud read did not work, so the on-device model read the photo. The photo was sent to the cloud once.';
      note.hidden = false;
    }
    refreshCacheCount();
  } finally {
    running = false;
    refreshRunButton();
  }
}

/** The recorded sample: replays one stored real run through the same pipeline. No model, no network. */
async function runRecorded(which: RecordedRun = recordedTest) {
  if (running) return;
  recorded = which;
  running = true;
  refreshRunButton();
  clearResults();
  recordedShown = true;
  resultKind = 'photo';
  resultList = recorded.list;
  const id = binding.begin(recorded.list, recorded.image);
  openResultsShell();
  const p = $<HTMLImageElement>('preview');
  p.src = recorded.image;
  p.hidden = false;
  renderRecordedBanner();
  photoLines = undefined;
  const measured = textLinesOfDataUrl(recorded.image).then((n) => { if (recordedShown) { photoLines = n; if (lastState?.stage === 'done') renderState(lastState); } });
  await measured;
  const { device, cloud } = recordedEngines(recorded);
  try {
    const final = await runCheck({
      imageDataUrl: recorded.image, list: recorded.list, device, cloud, recipeBatchSize: 60, // the recording holds one request
      onUpdate: (s) => { if (binding.accepts(id, recorded.list, recorded.image)) renderState(s); },
    });
    if (binding.accepts(id, recorded.list, recorded.image)) renderState(final);
  } finally {
    running = false;
    refreshRunButton();
  }
}

function renderRecordedBanner() {
  const b = $('recBanner');
  b.replaceChildren();
  b.hidden = false;
  b.append(h('h2', {}, 'Recording, not a live run'));
  b.append(h('p', {}, `This replays one real run of the app (${recorded.build}, ${recorded.recordedAt.slice(0, 10)}): ${recorded.title}. It needs no model and sends nothing. ${recorded.imageNote}`));
  b.append(h('p', {}, `Allergy list used in the recording: ${recorded.listName} (the recording's list, not yours).`));
  const ul = h('ul');
  for (const st of recordedSteps(recorded)) ul.append(h('li', {}, h('strong', {}, `${st.step}: `), st.source));
  b.append(ul);
  b.append(h('p', { class: 'hint' }, 'For a live run on your own menu photo, open this page in desktop Chrome with the built-in Gemini Nano model.'));
}

// ---------- guided capture (OR10) ----------
/** A photo the check warned about, waiting for "Use it anyway" or "Retake". It is not set as the menu photo until the parent decides. */
let pendingPhoto: { whole: string; parts: ReadPart[]; file?: Blob } | null = null;

function hidePhotoWarning() {
  pendingPhoto = null;
  $('photoWarn').hidden = true;
}

async function onPhotoChosen(f: File) {
  hidePhotoWarning();
  try {
    const r = await fileToReadParts(f, READ);
    const check = await checkPhotoFile(f);
    if (check?.warning) {
      pendingPhoto = { ...r, file: f };
      $('photoWarnLine').textContent = check.warning.line;
      $('photoWarn').hidden = false;
      $('photoRetake').focus();
      return;
    }
    setImage(r.whole, r.parts, f);
  } catch { $('runHint').textContent = 'Could not open that photo. Try a JPEG or PNG.'; }
}

// ---------- saved visits (OR10) ----------
const VISIT_SAVE_NOTE = 'Saved on this device only: the restaurant name, the date, each dish with its mark and what the staff said. Not your allergy list. Never sent.';

function refreshVisits() {
  void visitBook.list().then((v) => { savedVisits = v; renderVisits(); renderLeftPanel(lastState); if (lastState && lastState.stage === 'done') renderState(lastState); });
}

function renderVisits() {
  const ul = $('visitList');
  ul.replaceChildren();
  $('visitsHint').textContent = visitBook.unavailable ? 'This browser would not keep visits (private mode?). Everything else works.'
    : savedVisits.length ? 'Open one to read it. A dish you already asked about shows "Last time" next to its mark on a new check.'
      : 'No saved visit yet. After a check, step 4 has "Save this visit".';
  for (const v of savedVisits) {
    const open = h('button', { type: 'button', class: 'btn ghost' }, 'Open');
    open.setAttribute('aria-label', `Open the visit: ${visitTitle(v)}`);
    open.addEventListener('click', () => showVisit(v));
    const del = h('button', { type: 'button', class: 'btn ghost' }, 'Delete');
    del.setAttribute('aria-label', `Delete the visit: ${visitTitle(v)}`);
    del.addEventListener('click', () => {
      if (!window.confirm('Delete this saved visit from this device?')) return;
      void visitBook.remove(v.id).then(() => { $('visitView').hidden = true; refreshVisits(); });
    });
    ul.append(h('li', {}, h('span', {}, visitTitle(v)), open, del));
  }
}

/** A saved visit, read-only. */
function showVisit(v: SavedVisit) {
  const box = $('visitView');
  box.replaceChildren();
  box.append(h('h4', {}, `${v.restaurant || 'Restaurant not named'}, ${v.date}`));
  box.append(h('p', { class: 'hint' }, 'Read only. The marks are the ones shown on that day. What the staff said is your own note, not checked by the app.'));
  const ul = h('ul');
  for (const d of v.dishes) {
    const li = h('li', {}, h('strong', {}, d.name), ' ', h('span', { class: 'vmark' }, visitMarkLabel(d.mark)));
    const lines = visitDishLines(d);
    if (lines.length) { const sub = h('ul'); for (const l of lines) sub.append(h('li', {}, l)); li.append(sub); }
    ul.append(li);
  }
  box.append(ul);
  const close = h('button', { type: 'button', class: 'btn ghost' }, 'Close this visit');
  close.addEventListener('click', () => { box.hidden = true; });
  box.append(close);
  box.hidden = false;
  box.focus();
}

async function saveVisit(noteId = 'visitSaved') {
  if (!lastState || lastState.stage !== 'done' || recordedShown) return;
  if (!currentVisitId) currentVisitId = `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const visit = buildVisit({
    id: currentVisitId, restaurant: $<HTMLInputElement>('visitName').value, menuLang: kitchenLang(), listId: activeProfile(store).id,
    results: lastState.dishes, list: resultList, log: kitchenLog,
  });
  const ok = await visitBook.save(visit);
  $(noteId).textContent = ok ? `Saved: ${visitTitle(visit)}. It is on this device only. Open it from "Past visits" on step 1.` : 'This browser would not keep the visit (private mode?).';
  refreshVisits();
}

// ---------- handover to the other parent (OR10) ----------
async function sendToOtherParent(noteId = 'shareNote') {
  const input = cardInput();
  const onScreen = !!lastState && lastState.stage === 'done';
  const text = handoverText({
    childName: input.childName,
    restaurant: onScreen && !recordedShown ? $<HTMLInputElement>('visitName').value || $<HTMLInputElement>('restaurant').value : '',
    dishes: onScreen ? handoverDishes(lastState!.dishes, resultList, input.menuLang, input.parentLang, kitchenLog) : [],
    card: input,
  });
  const note = $(noteId);
  if (handoverMethod(navigator) === 'share') {
    try { await navigator.share({ title: 'Allergy check', text }); note.textContent = 'Sent through your phone\'s share sheet. This app sent nothing.'; }
    catch (e) { note.textContent = (e as Error)?.name === 'AbortError' ? 'Sharing was cancelled.' : 'Sharing did not work here. Press "Copy" and paste the text into a message.'; }
    return;
  }
  try { await navigator.clipboard.writeText(text); note.textContent = 'Copied. Paste it into a message to the other parent.'; }
  catch { note.textContent = 'This browser would not copy. Use "Save as a file" and send the file.'; }
}

// ---------- typed or pasted menu (OR7a) ----------
function onMenuTextInput() {
  const text = $<HTMLTextAreaElement>('menuText').value;
  parsedText = parseMenuText(text);
  const names = parsedText.dishes.slice(0, 8).map((d) => d.name).join('; ');
  $('textHint').textContent = text.trim() === '' ? ''
    : parsedText.dishes.length
      ? `${parsedText.dishes.length} dish${parsedText.dishes.length === 1 ? '' : 'es'} found on this device: ${names}${parsedText.dishes.length > 8 ? '; ...' : ''}. ${parsedText.notes.join(' ')}`
      : parsedText.notes.join(' ');
  // Results made from other text are stale (same rule as a changed photo).
  if (resultKind === 'text' && binding.hasResults && runKey !== `text:${text}`) clearResults('The menu text changed, so the earlier results were cleared. Check the menu again.');
  refreshRunButton();
}

// ---------- start ----------
function init() {
  renderAllergens();
  renderLangSelect($('menuLang') as HTMLSelectElement, 'en');
  $('menuLang').addEventListener('change', () => { renderWaiter(); if (lastState?.stage === 'done') renderState(lastState); });
  const savedLang = localStorage.getItem(LANG_KEY) as LangCode | null;
  renderLangSelect($('parentLang') as HTMLSelectElement, savedLang && LANGUAGES.some((l) => l.code === savedLang) ? savedLang : (normalizeLang(navigator.language) ?? 'en'));
  $('parentLang').addEventListener('change', () => {
    localStorage.setItem(LANG_KEY, ($('parentLang') as HTMLSelectElement).value);
    renderWaiter();
  });
  $<HTMLInputElement>('photo').addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    if (f) await onPhotoChosen(f);
    input.value = ''; // the same file can be chosen again after "Retake"
  });
  $('photoUse').addEventListener('click', () => { if (pendingPhoto) { const p = pendingPhoto; setImage(p.whole, p.parts, p.file ?? null); } });
  $('photoRetake').addEventListener('click', () => { hidePhotoWarning(); $<HTMLInputElement>('photo').click(); });
  $('restaurant').addEventListener('input', () => { if (lastState && !recordedShown) renderState(lastState); });
  $('visitSaveBtn').addEventListener('click', () => { void saveVisit(); });
  $('summarySend').addEventListener('click', () => { void sendToOtherParent('summaryNote'); });
  $('summarySave').addEventListener('click', () => { void saveVisit('summaryNote'); });
  $('qFullClose').addEventListener('click', closeQuestionFull);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('qFull').hidden) closeQuestionFull(); });
  $('sample').addEventListener('click', () => setImage(sampleMenuDataUrl()));
  $('recordedBtn').addEventListener('click', () => { void runRecorded(recordedTest); });
  $('recordedRealBtn').addEventListener('click', () => { void runRecorded(recordedReal); });
  $('run').addEventListener('click', () => { void run('photo'); });
  $('runText').addEventListener('click', () => { void run('text'); });
  $('readAgain').addEventListener('click', () => { if (!recordedShown) void run(resultKind, resultReader); });
  $('menuText').addEventListener('input', onMenuTextInput);
  onSettings(() => { syncCloudReadButton(); renderChips(); renderLeftPanel(lastState); if (lastState) renderState(lastState); });
  window.addEventListener('online', () => { online = true; renderChips(); });
  window.addEventListener('offline', () => { online = false; renderChips(); });

  renderStepper();
  $('child').addEventListener('change', () => { store = setActive(store, ($('child') as HTMLSelectElement).value); saveStore(localStorage, store); showActiveChild(); });
  $('childName').addEventListener('input', () => {
    store = renameActive(store, ($('childName') as HTMLInputElement).value);
    saveStore(localStorage, store);
    const opt = ($('child') as HTMLSelectElement).selectedOptions[0];
    if (opt) opt.textContent = activeProfile(store).name;
  });
  $('addChild').addEventListener('click', () => { store = addProfile(store, ''); saveStore(localStorage, store); showActiveChild(); $('childName').focus(); });
  $('removeChild').addEventListener('click', () => {
    if (!window.confirm(`Remove the saved list of ${activeProfile(store).name} from this device?`)) return;
    store = removeActive(store); saveStore(localStorage, store); showActiveChild();
  });
  $('next1').addEventListener('click', () => goStep(2));
  $('goCard').addEventListener('click', () => goStep(4));
  $('next3').addEventListener('click', () => goStep(nextStep(3, { hasList: true, hasResults: true })));
  document.querySelectorAll<HTMLButtonElement>('button.back').forEach((b) => b.addEventListener('click', () => goStep(Number(b.dataset.back) as StepId)));
  $('another').addEventListener('click', () => { clearResults(); goStep(2); });
  $('cardFull').addEventListener('click', () => document.body.classList.add('showcard'));
  $('cardClose').addEventListener('click', () => document.body.classList.remove('showcard'));
  $('cardPrint').addEventListener('click', () => window.print());
  $('cardSave').addEventListener('click', saveCardFile);
  $('cardCopy').addEventListener('click', () => {
    void navigator.clipboard?.writeText(cardText(cardInput()));
    $('cardCopy').textContent = 'Copied';
    setTimeout(() => { $('cardCopy').textContent = 'Copy'; }, 2000);
  });

  const large = $<HTMLInputElement>('largeText');
  large.checked = localStorage.getItem(LARGE_KEY) === '1';
  document.body.classList.toggle('large', large.checked);
  large.addEventListener('change', () => { localStorage.setItem(LARGE_KEY, large.checked ? '1' : '0'); document.body.classList.toggle('large', large.checked); });
  // OR10: the handover button is always there. With Web Share it opens the share sheet; without it, it copies the same text.
  $('cardShare').textContent = HANDOVER_LABEL[handoverMethod(navigator)];
  $('cardShare').addEventListener('click', () => { void sendToOtherParent(); });
  if ('speechSynthesis' in window) {
    $('cardSpeak').hidden = false;
    $('cardSpeak').addEventListener('click', () => {
      window.speechSynthesis.cancel();
      const first = cardBlocks(cardInput())[0];
      const u = new SpeechSynthesisUtterance(first.text);
      u.lang = SPEECH_LANG[first.lang];
      window.speechSynthesis.speak(u);
    });
  }
  $('eraseAll').addEventListener('click', () => {
    if (!window.confirm('Erase every saved list, setting, saved recipe and saved visit of this app from this device?')) return;
    for (const k of [PROFILES_KEY, OLD_LIST_KEY, LANG_KEY, LARGE_KEY]) localStorage.removeItem(k);
    // The public recipe cache goes too (OR7a), then the page reloads empty.
    void Promise.all([
      recipeCache.clear().then(() => { recipeCache.close(); return deleteRecipeDatabase(); }),
      visitBook.clear().then(() => { visitBook.close(); return deleteVisitDatabase(); }), // OR10: the saved visits go too
    ]).catch(() => undefined).finally(() => location.reload());
  });

  $<HTMLTextAreaElement>('menuText').maxLength = MAX_MENU_TEXT_CHARS;
  showActiveChild();
  refreshSteps();
  renderChips();
  refreshCacheCount();
  refreshVisits();
  renderLeftPanel(null);
  registerShell();
  // Remote Config (OR7a): fetched once in the background; built-in defaults stay if it cannot be reached.
  syncCloudReadButton();
  void startRemoteSettings();

  // Warm the on-device model on page open; retry on the first tap if Chrome needs a gesture.
  void deviceAvailability().then((a) => {
    deviceStatus = a;
    renderChips();
    refreshRunButton();
    if (a !== 'unsupported') void warm();
  });
  window.addEventListener('pointerdown', () => { if (deviceStatus !== 'ready' && deviceStatus !== 'unsupported' && warmPct < 0) void warm(); }, { once: false });
}

init();
// OR38: the shared test vectors run through the built page (tests/e2e/vectors.spec.ts). Read-only: a pure function, no state, no network.
(globalThis as { menuCheckVectors?: unknown }).menuCheckVectors = { run: runVector };
export type { Mark };
