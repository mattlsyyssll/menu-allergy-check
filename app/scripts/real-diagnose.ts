// OR4 diagnosis of a saved real-photo run: why each certain key dish was not found (tolerant match), per menu.
// Reads the run's deviceReads (every device answer, including answers that arrived after a timeout) and the keys.
// Usage (vitest): REAL_RUN=<run.json> DIAG_OUT=<file.md> DIAG_SIZES=<json: id -> [stored w, h, original w, h]> npx vitest run tests/real-diagnose.test.ts
import { foldZh } from './zhfold';
import { simTol, matchDishes, TOLERANT_MIN, type Keys, type Row, type RunCase } from './real-score';

interface RunCaseX extends RunCase { deviceReads?: string[]; attempts?: { step: string; kind: string; seconds: number }[]; timeouts?: number }
export type Cause = 'timeout' | 'script' | 'merged' | 'misread' | 'not-read';
export const CAUSE_TEXT: Record<Cause, string> = {
  timeout: 'the menu hit a device timeout (90 s, twice): the whole read was lost or late',
  script: 'Chinese read as Simplified for a Traditional menu and the characters also differ',
  merged: 'a read line holds the key name plus other text (description or the next dish)',
  misread: 'a read name is close (character ratio 0.5 to below 0.8): characters misread',
  'not-read': 'no read name is close (best ratio below 0.5): the dish was skipped or replaced',
};
const hasTrad = (s: string) => foldZh(s) !== s;
const names = (txt: string): string[] => { try { const j = JSON.parse(txt) as { dishes?: { name?: string }[] }; return (j.dishes ?? []).map((d) => String(d.name ?? '')).filter(Boolean); } catch { return []; } };

export function classify(key: string, read: string[], menuTimedOut: boolean, keyIsTrad: boolean): { cause: Cause; best: number; bestName: string } {
  let best = 0, bestName = '';
  for (const r of read) { const s = simTol(key, r); if (s > best) { best = s; bestName = r; } }
  const k = foldZh(key).replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
  const merged = read.some((r) => { const x = foldZh(r).replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase(); return k.length >= 3 && x.length >= k.length * 1.4 && simContained(k, x); });
  let cause: Cause;
  if (menuTimedOut) cause = 'timeout';
  else if (merged) cause = 'merged';
  else if (best >= 0.5) cause = keyIsTrad && read.length > 0 && !read.some(hasTrad) && /[㐀-鿿]/.test(key) ? 'script' : 'misread';
  else cause = 'not-read';
  return { cause, best, bestName };
}
/** True when most of the key's characters appear in order inside x (a key name hidden in a longer line). */
function simContained(k: string, x: string): boolean {
  let i = 0; for (const c of x) if (i < k.length && c === k[i]) i++;
  return i >= Math.ceil(k.length * 0.8);
}

export interface Diag { id: string; photo: string; stored: string; scale: string; certain: number; found: number; counts: Record<Cause, number>; extra: number; reads: number; lateGain: number; px: number }

export function diagnose(keys: Keys, run: { cases: Record<string, RunCaseX> }, sizes: Record<string, number[]>): { md: string; diag: Diag[]; totals: Record<Cause, number> } {
  const totals: Record<Cause, number> = { timeout: 0, script: 0, merged: 0, misread: 0, 'not-read': 0 };
  const diag: Diag[] = []; const lines: string[] = [];
  for (const [id, mk] of Object.entries(keys.menus)) {
    const rc = run.cases[id];
    const pids = rc ? Object.keys(rc.profiles) : [];
    const rows: Row[] = rc && pids.length ? rc.profiles[pids[0]] : [];
    const timedOut = (rc?.timeouts ?? 0) > 0 && (rc?.attempts ?? []).some((a) => a.step === 'device' && a.kind === 'timeout');
    const { pairs, extra } = matchDishes(mk.dishes, rows, 'tolerant');
    const cert = pairs.filter((p) => !p.key.uncertain);
    const all = [...new Set((rc?.deviceReads ?? []).flatMap(names))];
    const lateRows: Row[] = all.map((dish) => ({ dish, label: '', decider: '', reason: '' }));
    const late = matchDishes(mk.dishes, lateRows, 'tolerant').pairs.filter((p) => p.read && !p.key.uncertain).length;
    const found = cert.filter((p) => p.read).length;
    const keyIsTrad = mk.dishes.some((d) => hasTrad(d.name));
    const counts: Record<Cause, number> = { timeout: 0, script: 0, merged: 0, misread: 0, 'not-read': 0 };
    const readNames = rows.map((r) => r.dish);
    // A menu whose device read never completed in time has no rows: every miss is "timeout".
    // (A menu with a timeout but a later usable read, like R14, is classified from the rows it did get; "late gain" shows the lost answers.)
    for (const p of cert) if (!p.read) {
      const cause = timedOut && readNames.length === 0 ? 'timeout' : classify(p.key.name, readNames, false, keyIsTrad).cause;
      counts[cause]++; totals[cause]++;
    }
    const sz = sizes[id] ?? [];
    const [sw, sh, ow, oh] = sz;
    const long = Math.max(sw ?? 0, sh ?? 0) || 1;
    const scale = Math.min(1, 1280 / long);
    diag.push({ id, photo: mk.photo, stored: sw ? `${sw}x${sh}` : '?', scale: `${scale.toFixed(2)}`, certain: cert.length, found, counts, extra: extra.length, reads: readNames.length, lateGain: late - found, px: Math.round((long * scale * (Math.min(sw ?? 0, sh ?? 0) || 1) * scale) / Math.max(1, mk.dishes.length)) });
    void ow; void oh;
  }
  lines.push('| Menu | Photo | Stored px | Scale to 1280 | Original px | Certain | Found (tolerant) | Missed: timeout | script | merged | misread | not read | Extra reads | Dishes read | Image px per key dish (at 1280) |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const d of diag) {
    const sz = sizes[d.id] ?? [];
    lines.push(`| ${d.id} | ${d.photo} | ${d.stored} | ${d.scale} | ${sz[2] ? `${sz[2]}x${sz[3]}` : 'not fetched'} | ${d.certain} | ${d.found} | ${d.counts.timeout} | ${d.counts.script} | ${d.counts.merged} | ${d.counts.misread} | ${d['counts']['not-read']} | ${d.extra} | ${d.reads} | ${d.px} |`);
  }
  const md = [`Tolerant match: character ratio at or above ${TOLERANT_MIN} after normalising and folding Traditional to Simplified. Each missed certain key dish gets exactly one cause (first rule that fits):`, '', ...Object.entries(CAUSE_TEXT).map(([c, t]) => `- ${c}: ${t}`), '', ...lines].join('\n');
  return { md, diag, totals };
}
