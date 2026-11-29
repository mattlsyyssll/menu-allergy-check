import * as api from './staffReader.bundle.js';
import { runCases } from './runlogic.js';

const $ = (id) => document.getElementById(id);
const log = (m) => { $('log').textContent += m + '\n'; $('log').scrollTop = 1e9; };
const sha256 = async (text) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const params = new URLSearchParams(location.search);
const again = params.has('again');
// The same options as the app's adapter (src/privateReviewModel.ts), used here only to read the availability.
const OPTIONS = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };

let cases, casesHash, keysHash, last;
async function init() {
  const text = await (await fetch('../cases.json', { cache: 'no-store' })).text();
  casesHash = await sha256(text);
  const data = JSON.parse(text); cases = data.cases;
  let want = '';
  try { want = (await (await fetch('../CASES-HASH.txt', { cache: 'no-store' })).text()).split(/\s+/)[0]; } catch { /* none */ }
  try { keysHash = (await (await fetch('../KEYS-HASH.txt', { cache: 'no-store' })).text()).split(/\s+/)[0]; } catch { keysHash = ''; }
  $('hash').innerHTML = `${casesHash.slice(0, 16)}... <span class="${want === casesHash ? 'ok' : 'bad'}">${want === casesHash ? 'equals CASES-HASH.txt (the file written before any run)' : 'DOES NOT equal CASES-HASH.txt'}</span>`;
  $('keyhash').textContent = keysHash ? `${keysHash.slice(0, 16)}... (from KEYS-HASH.txt; keys.json itself is not fetched by this page)` : 'KEYS-HASH.txt missing';
  const langs = {}; for (const c of cases) langs[c.lang] = (langs[c.lang] || 0) + 1;
  $('counts').textContent = `${cases.length} replies (${Object.entries(langs).map(([k, v]) => `${k} ${v}`).join(', ')}); synthetic, written by an AI writer`;
  const LM = globalThis.LanguageModel;
  let status = 'no LanguageModel API in this browser';
  if (LM) { try { status = await LM.availability(OPTIONS); } catch (e) { status = 'error: ' + e.message; } }
  $('avail').innerHTML = `<span class="${status === 'available' ? 'ok' : 'bad'}">${status}</span>`;
  const marker = 'staff-replies-run-' + casesHash.slice(0, 12);
  const doneBefore = localStorage.getItem(marker);
  if (status === 'downloadable' || status === 'downloading') $('download').hidden = false;
  if (doneBefore && !again) { $('note').textContent = `A run was already made in this browser profile (${doneBefore}). The protocol allows one. To run again on purpose add ?again=1 to the address; that result is a rerun, not the result.`; return; }
  if (status === 'available' && want === casesHash && keysHash) $('start').disabled = false;
  if (again) $('note').textContent = 'RERUN (?again=1): this file is marked as a rerun.';
  $('download').onclick = async () => {
    $('download').disabled = true;
    try { const s = await LM.create({ ...OPTIONS, monitor(m) { m.addEventListener('downloadprogress', (e) => { $('avail').textContent = `downloading ${Math.round(e.loaded * 100)}%`; }); } }); s.destroy?.(); location.reload(); }
    catch (e) { log('download failed: ' + e.message); $('download').disabled = false; }
  };
  $('start').onclick = start;
  $('save').onclick = () => save(last);
  window.__marker = marker;
}

async function start() {
  $('start').disabled = true;
  const { model, note } = await api.getOnDeviceReviewModel();
  if (!model) { $('progress').textContent = 'model not ready: ' + note; log('model not ready: ' + note); return; }
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  let mp = null;
  try { mp = await globalThis.LanguageModel.params?.(); } catch { /* none */ }
  const run = await runCases({
    cases, api, model, warmup: true,
    onProgress: (p) => { $('progress').textContent = `${p.done} of ${p.total} replies read; last ${Math.round(p.last.ms)} ms${p.last.ok ? '' : ', ERROR ' + p.last.error}`; },
  });
  last = {
    protocol: 'staff-replies-v1', rerun: again, model: 'Gemini Nano (Chrome built-in LanguageModel)', fake: false,
    casesSha256: casesHash, keysSha256Expected: keysHash, startedAt, finishedAt: new Date().toISOString(), seconds: Math.round((performance.now() - t0) / 100) / 10,
    env: { userAgent: navigator.userAgent, modelParams: mp ? JSON.parse(JSON.stringify(mp)) : null, languageModel: 'available' },
    ...run,
  };
  localStorage.setItem(window.__marker, startedAt);
  $('progress').textContent = `done in ${last.seconds} s: ${last.cases.length} replies`;
  $('save').disabled = false;
  await save(last);
}

async function save(result) {
  if (!result) return;
  const body = JSON.stringify(result);
  try {
    const r = await fetch('../save', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    if (r.ok) { $('saved').innerHTML = `<span class="ok">written by serve.py: ${(await r.text()).trim()}</span>`; return; }
    throw new Error('HTTP ' + r.status);
  } catch (e) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
    a.download = `staff-replies-result-${result.startedAt.replace(/[:.]/g, '-')}.json`;
    document.body.append(a); a.click(); a.remove();
    $('saved').innerHTML = `<span class="bad">serve.py did not take it (${e.message}); the file was downloaded instead</span>`;
  }
}
init().catch((e) => { log('init failed: ' + e.message); });
