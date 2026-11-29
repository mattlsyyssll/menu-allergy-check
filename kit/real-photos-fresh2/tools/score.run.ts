// OR13 scorer: PV_FILES=name=path=set[=mode],... PV_OUT=file.json  (run from app/: npx vitest run --config ../kit/real-photos-private/tools/vitest.config.ts score)
// path = JSON {id:{text?:string, dishes?:string[], lang?, ms?}}; mode 'text' (default when text exists) parses text with the app's src/menuText.ts parser; 'names' uses dishes as given.
import fs from 'node:fs'; import path from 'node:path'; import { it } from 'vitest';
import { matchDishes, readRates, type Keys, type RunCase } from '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/../app/scripts/real-score';
import { parseMenuText } from '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/../app/src/menuText';
import { cleanOcrText } from '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/../app/src/privateRead';
import { localClean } from '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/../app/src/localStep';
const KIT = '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit';
const keysOf = { dev: JSON.parse(fs.readFileSync(path.join(KIT, 'real-photos/keys.json'), 'utf8')) as Keys, held: JSON.parse(fs.readFileSync(path.join(KIT, 'real-photos-heldout/keys.json'), 'utf8')) as Keys, fresh: JSON.parse(fs.readFileSync(path.join(KIT, 'real-photos-fresh2/' + (process.env.PV_KEYS ?? 'keys.json')), 'utf8')) as Keys };
const langOf = (l: string) => (l.startsWith('zh') ? 'zh' : l.split('+')[0]);
it('score', () => {
  const out: Record<string, unknown> = {};
  for (const spec of process.env.PV_FILES!.split(',')) {
    const [name, file, set, mode] = spec.split('=');
    const keys = keysOf[set as 'dev' | 'held' | 'fresh'];
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, { text?: string; dishes?: string[]; ms?: number; readMs?: number; seconds?: number }>;
    const cases: Record<string, RunCase> = {}; const extra: Record<string, number> = {};
    for (const id of Object.keys(keys.menus)) {
      const r = raw[id];
      let names: string[] = [];
      if (r) { const pm = parseMenuText(process.env.PV_RAW ? (r.text ?? '') : cleanOcrText(r.text ?? '')); names = (mode === 'names' || (!r.text && r.dishes)) ? (r.dishes ?? []) : (process.env.PV_LOCAL ? localClean(pm).menu.dishes : pm.dishes).map((d) => d.name); }
      extra[id] = names.length;
      cases[id] = { status: r ? 'ok' : 'error', seconds: r ? (r.seconds ?? (r.readMs ?? r.ms ?? 0) / 1000) : 0, profiles: { P: names.map((dish) => ({ dish, label: '', decider: '', reason: '' })) } };
    }
    const rates = readRates(keys, { cases });
    let rowsAll = 0, rowsMatched = 0;
    for (const [id, mk] of Object.entries(keys.menus)) { const rows = cases[id].profiles.P; const { pairs } = matchDishes(mk.dishes, rows, 'tolerant'); rowsAll += rows.length; rowsMatched += pairs.filter((p) => p.read).length; }
    const perLang: Record<string, { total: number; strict: number; tolerant: number }> = {};
    for (const r of rates) { const l = langOf(keys.menus[r.id].language); const a = (perLang[l] ??= { total: 0, strict: 0, tolerant: 0 }); a.total += r.total; a.strict += r.strict; a.tolerant += r.tolerant; }
    const tot = rates.reduce((a, r) => ({ total: a.total + r.total, strict: a.strict + r.strict, tolerant: a.tolerant + r.tolerant }), { total: 0, strict: 0, tolerant: 0 });
    const secs = Object.values(cases).map((c) => c.seconds ?? 0);
    out[name] = { set, tot, rowsAll, rowsMatched, rates, perLang, rowsRead: extra, secPerPhoto: secs.reduce((a, b) => a + b, 0) / Math.max(1, secs.length) };
    fs.writeFileSync(file.replace(/\.json$/, '.dishes.json'), JSON.stringify(Object.fromEntries(Object.entries(cases).map(([k, v]) => [k, v.profiles.P.map((x) => x.dish)])), null, 1));
    console.log(name, set, `rows ${rowsAll} matched-to-key ${rowsMatched}`, `${tot.tolerant}/${tot.total} tol ${(100 * tot.tolerant / tot.total).toFixed(1)}%  strict ${(100 * tot.strict / tot.total).toFixed(1)}%`, JSON.stringify(perLang));
  }
  fs.writeFileSync(process.env.PV_OUT!, JSON.stringify(out, null, 1));
});
