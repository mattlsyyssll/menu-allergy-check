// OR18 scorer: PV_FILES=name=file1+file2=set[=local|strip|localstrip],...  PV_OUT=out.json. Sets: dev (R), fresh (F, keys-reconciled), fresh2 (G), fresh3 (P).
// Files are {id:{dishes:[...]}}; several files for one name are concatenated in order, then (mode local*) de-duplicated with the app's localClean (src/localStep.ts).
// mode with 'strip': a trailing run of slash-separated short options after a space is cut from every name (one general rule, see STRIP).
import fs from 'node:fs'; import path from 'node:path'; import { it } from 'vitest';
import { matchDishes, readRates, type Keys, type RunCase } from '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/app/scripts/real-score';
import { localClean, sameDishLocal } from '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/app/src/localStep';
const KIT = '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit';
const keyFile: Record<string, string> = { dev: 'real-photos/keys.json', fresh: 'real-photos-fresh/keys-reconciled.json', fresh2: 'real-photos-fresh2/keys.json', fresh3: 'real-photos-fresh3/keys.json' };
const langOf = (l: string) => (l.startsWith('zh') ? 'zh' : l.split('+')[0]);
// STRIP: a space, then two or more options of at most 6 characters each joined by / or ／, at the end of the name ("飯／意粉", "small/large")
const STRIP = /\s+[^\s／/]{1,6}(?:[／/][^\s／/]{1,6})+\s*$/;
it('score', () => {
  const out: Record<string, unknown> = {};
  for (const spec of process.env.PV_FILES!.split(',')) {
    const [name, files, set, mode = ''] = spec.split('=');
    const keys = JSON.parse(fs.readFileSync(path.join(KIT, keyFile[set]), 'utf8')) as Keys;
    const raws = files.split('+').map((f) => JSON.parse(fs.readFileSync(f, 'utf8')) as Record<string, { dishes?: string[]; ms?: number; usage?: unknown }>);
    const cases: Record<string, RunCase> = {}; const extra: Record<string, number> = {};
    for (const id of Object.keys(keys.menus)) {
      const have = raws.filter((r) => r[id]); let names: string[] = [];
      for (const r of have) names.push(...(r[id].dishes ?? []));
      if (mode.includes('strip')) names = names.map((n) => n.replace(STRIP, ''));
      if (mode.includes('dedup')) { const kept: string[] = []; for (const n of names) if (!kept.some((k) => sameDishLocal({ name: k }, { name: n }))) kept.push(n); names = kept; }
      if (mode.includes('local') && names.length) names = localClean({ language: 'xx', dishes: names.map((n) => ({ name: n, ingredients: [], ingredientsEnglish: [] })) } as never).menu.dishes.map((d) => d.name);
      extra[id] = names.length;
      cases[id] = { status: have.length ? 'ok' : 'error', seconds: have.reduce((a, r) => a + (r[id].ms ?? 0), 0) / 1000, profiles: { P: names.map((dish) => ({ dish, label: '', decider: '', reason: '' })) } };
    }
    const rates = readRates(keys, { cases });
    const perLang: Record<string, { total: number; strict: number; tolerant: number }> = {};
    for (const r of rates) { const l = langOf(keys.menus[r.id].language); const a = (perLang[l] ??= { total: 0, strict: 0, tolerant: 0 }); a.total += r.total; a.strict += r.strict; a.tolerant += r.tolerant; }
    const tot = rates.reduce((a, r) => ({ total: a.total + r.total, strict: a.strict + r.strict, tolerant: a.tolerant + r.tolerant }), { total: 0, strict: 0, tolerant: 0 });
    const secs = Object.values(cases).map((c) => c.seconds ?? 0);
    out[name] = { set, mode, tot, rates, perLang, rowsRead: extra, secPerPhoto: secs.reduce((a, b) => a + b, 0) / Math.max(1, secs.length) };
    fs.writeFileSync(process.env.PV_OUT!.replace(/\.json$/, '') + '.' + name + '.dishes.json', JSON.stringify(Object.fromEntries(Object.entries(cases).map(([k, v]) => [k, v.profiles.P.map((x) => x.dish)])), null, 1));
    console.log('SCORE', name, set, mode, `${tot.tolerant}/${tot.total} tol ${(100 * tot.tolerant / tot.total).toFixed(1)}% strict ${(100 * tot.strict / tot.total).toFixed(1)}%`);
  }
  fs.writeFileSync(process.env.PV_OUT!, JSON.stringify(out, null, 1));
});
