// OR12: the choice rule as code (fixed in kit/real-photos/OR12-PLAN.md before any run). Pure functions, no network.
//  - read rates (strict, tolerant) on the certain key dishes, from scripts/real-score.ts;
//  - label safety: of the matched dishes whose key name needs a flag (the app's name-only rules say Ask or Avoid), the share the app
//    flagged (Ask or Avoid), pooled over the four lists. Same definition as kit/real-photos-cloud/REPORT.md "Flagged of needing a flag".
import { allergenIdsFromName, firstPass, mergeMarks, MARK_LABEL, type AllergyList, type MenuDish } from '../src/core/core';
import { matchDishes, readRates, type Keys, type Profiles, type RunCase } from '../scripts/real-score';
import { localClean } from '../src/localStep';
import { parseMenuJson } from '../src/core/core';

export interface RunFile { cases: Record<string, RunCase & { deviceReads?: string[]; timeouts?: number; attempts?: { kind: string }[] }>; readConfig?: string }
export interface Metrics { label: string; certain: number; strict: number; tolerant: number; matched: number; needFlag: number; flagged: number; flaggedPct: number; menusWithError: number; timeouts: number; seconds: number; imageLikeCloud: number }

const listOf = (allergens: string[]): AllergyList => {
  const ids = new Set<string>(); for (const n of allergens) for (const id of allergenIdsFromName(n)) ids.add(id);
  return { allergens: [...ids] as AllergyList['allergens'], custom: [] };
};
const LANG: Record<string, string> = { fr: 'fr', es: 'es', en: 'en', it: 'it' };
const langOf = (l: string) => (l.startsWith('zh') ? 'zh' : LANG[l.split('+')[0]] ?? 'en');
const rank = (l: string) => (l === MARK_LABEL.avoid ? 2 : l === MARK_LABEL.ask ? 1 : 0);

export function metrics(label: string, keys: Keys, run: RunFile, prof: Profiles): Metrics {
  const rates = readRates(keys, run);
  const sum = (k: 'total' | 'strict' | 'tolerant') => rates.reduce((a, r) => a + r[k], 0);
  let matched = 0, needFlag = 0, flagged = 0;
  for (const [id, mk] of Object.entries(keys.menus)) {
    const rc = run.cases[id];
    const pids = rc ? Object.keys(rc.profiles) : [];
    const rows = rc && pids.length ? rc.profiles[pids[0]] : [];
    const { pairs } = matchDishes(mk.dishes, rows);
    for (const pid of pids) {
      const list = listOf(prof.profiles[pid].allergens);
      for (const p of pairs) {
        if (!p.read || p.key.uncertain) continue;
        const idx = rows.indexOf(p.read);
        const row = idx >= 0 && rc.profiles[pid][idx]?.dish === p.read.dish ? rc.profiles[pid][idx] : rc.profiles[pid].find((r) => r.dish === p.read!.dish);
        if (!row) continue;
        const d: MenuDish = { name: p.key.name, nameEnglish: Array.isArray(p.key.alt) ? p.key.alt[0] : p.key.alt, ingredients: [], ingredientsEnglish: [] };
        const keyLabel = MARK_LABEL[mergeMarks(firstPass(d, list, langOf(mk.language))).mark];
        matched++;
        if (rank(keyLabel) > 0) { needFlag++; if (rank(row.label) > 0) flagged++; }
      }
    }
  }
  const cases = Object.values(run.cases);
  const imageLikeCloud = cases.reduce((a, c) => a + ((c as unknown as { cloudRequests?: { privacyFlags?: string[] }[] }).cloudRequests ?? []).filter((r) => (r.privacyFlags ?? []).includes('image-like data')).length, 0);
  return {
    label, certain: sum('total'), strict: sum('strict'), tolerant: sum('tolerant'), matched, needFlag, flagged, flaggedPct: needFlag ? (100 * flagged) / needFlag : 0,
    menusWithError: cases.filter((c) => c.status === 'error').length,
    timeouts: cases.reduce((a, c) => a + (c.timeouts ?? 0), 0), seconds: cases.reduce((a, c) => a + (c.seconds ?? 0), 0), imageLikeCloud,
  };
}

export interface Verdict { ok: boolean; reasons: string[] }
/** The fixed choice rule: label safety (flagged of needing a flag) must not drop more than 3 points against the baseline; no image-like cloud data; no more menus with error than the baseline. */
export function passesSafety(base: Metrics, cand: Metrics): Verdict {
  const reasons: string[] = [];
  if (base.flaggedPct - cand.flaggedPct > 3) reasons.push(`flagged of needing a flag fell ${(base.flaggedPct - cand.flaggedPct).toFixed(1)} points (limit 3.0)`);
  if (cand.imageLikeCloud > 0) reasons.push(`${cand.imageLikeCloud} cloud request(s) with image-like data`);
  if (cand.menusWithError > base.menusWithError) reasons.push(`more menus with error than the baseline (${cand.menusWithError} vs ${base.menusWithError})`);
  return { ok: reasons.length === 0, reasons };
}

/** Best tolerant read rate among candidates that pass the safety check. Tie within 1 dish: higher strict, fewer timeouts, less time. */
export function choose(base: Metrics, cands: Metrics[]): { chosen?: Metrics; table: { m: Metrics; verdict: Verdict }[] } {
  const table = cands.map((m) => ({ m, verdict: passesSafety(base, m) }));
  const ok = table.filter((t) => t.verdict.ok).map((t) => t.m);
  ok.sort((a, b) => (Math.abs(b.tolerant - a.tolerant) > 1 ? b.tolerant - a.tolerant : b.strict - a.strict || a.timeouts - b.timeouts || a.seconds - b.seconds));
  // Rule 4 of the plan: a candidate that does not beat the baseline's tolerant read rate is not chosen.
  return { chosen: ok[0] && ok[0].tolerant > base.tolerant ? ok[0] : undefined, table };
}

/**
 * Offline replay of the local step on the raw device replies of a saved run (no model, no browser). Gives the tolerant and strict
 * read rates the SAME replies would have had with local=1. Labels are not replayed (the cloud lookup is a separate call).
 * Per menu the longest saved reply is used (the pipeline keeps the longer of a first read and a re-read).
 */
export function replayLocalReadRates(keys: Keys, run: RunFile): { before: { strict: number; tolerant: number }; after: { strict: number; tolerant: number }; stats: { split: number; priceStripped: number; deduped: number; headings: number } } {
  const stats = { split: 0, priceStripped: 0, deduped: 0, headings: 0 };
  const mk = (clean: boolean): { cases: Record<string, RunCase> } => {
    const cases: Record<string, RunCase> = {};
    for (const id of Object.keys(keys.menus)) {
      const reads = (run.cases[id]?.deviceReads ?? []).map((t) => { try { return parseMenuJson(t); } catch { return undefined; } }).filter((m): m is NonNullable<typeof m> => !!m);
      reads.sort((a, b) => b.dishes.length - a.dishes.length);
      let m = reads[0];
      if (m && clean) { const r = localClean(m); m = r.menu; for (const k of Object.keys(stats) as (keyof typeof stats)[]) stats[k] += r.stats[k]; }
      cases[id] = { status: m ? 'ok' : 'error', profiles: { P: (m?.dishes ?? []).map((d) => ({ dish: d.name, label: '', decider: '', reason: '' })) } };
    }
    return { cases };
  };
  const rate = (r: { cases: Record<string, RunCase> }) => { const x = readRates(keys, r); return { strict: x.reduce((a, y) => a + y.strict, 0), tolerant: x.reduce((a, y) => a + y.tolerant, 0) }; };
  const before = rate(mk(false));
  const after = rate(mk(true));
  return { before, after, stats };
}
