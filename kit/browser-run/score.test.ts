// Scores a browser run with the set-4 scorer (scripts/real-score.ts, unchanged) and compares it with the Node-harness run.
// run from build/app: npx vitest run --config ../kit/browser-run/vitest.config.ts   (env BR_RUN = desktop-run.json | phone-run.json, BR_OUT = output name)
import fs from 'node:fs'; import path from 'node:path'; import { it } from 'vitest';
import { matchDishes, type Keys } from '../../app/scripts/real-score';
const here = path.resolve(process.cwd(), '../kit/browser-run'); const set = path.resolve(here, '../real-photos-fresh4');
it('score', () => {
  const runFile = process.env.BR_RUN || 'desktop-run.json'; const outName = process.env.BR_OUT || 'desktop-score.json';
  const keys = JSON.parse(fs.readFileSync(path.join(set, 'keys.json'), 'utf8')) as Keys;
  const br = JSON.parse(fs.readFileSync(path.join(here, runFile), 'utf8')); const e2e = JSON.parse(fs.readFileSync(path.join(set, 'e2e/e2e-run.json'), 'utf8'));
  const rows = (names: string[]) => names.map((dish) => ({ dish, label: '', decider: '', reason: '' }));
  const per: any[] = []; const tot = { total: 0, br_tol: 0, br_str: 0, e2e_tol: 0, e2e_str: 0 }; const byLang: Record<string, any> = {};
  for (const id of Object.keys(br)) {
    const mk = keys.menus[id]; if (!mk || !br[id].dishes) continue;
    const certain = mk.dishes.filter((d) => !d.uncertain);
    const hit = (names: string[], m: 'strict' | 'tolerant') => new Set(matchDishes(mk.dishes, rows(names), m).pairs.filter((p) => p.read && !p.key.uncertain).map((p) => p.key.name));
    const bT = hit(br[id].dishes, 'tolerant'), bS = hit(br[id].dishes, 'strict'), eT = hit(e2e[id].final.dishes, 'tolerant'), eS = hit(e2e[id].final.dishes, 'strict');
    const onlyB = [...bT].filter((k) => !eT.has(k)), onlyE = [...eT].filter((k) => !bT.has(k));
    const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const bn = new Set<string>(br[id].dishes.map(norm)), en = new Set<string>(e2e[id].final.dishes.map(norm));
    per.push({ id, language: mk.language, total: certain.length, browser: { tolerant: bT.size, strict: bS.size, dishes: br[id].dishes.length }, harness: { tolerant: eT.size, strict: eS.size, dishes: e2e[id].final.dishes.length }, keyDishesOnlyBrowser: onlyB, keyDishesOnlyHarness: onlyE, sameKeyDishesTolerant: !onlyB.length && !onlyE.length, sameDishListExact: bn.size === en.size && [...bn].every((x) => en.has(x)), listsOnlyBrowser: [...bn].filter((x) => !en.has(x)), listsOnlyHarness: [...en].filter((x) => !bn.has(x)) });
    tot.total += certain.length; tot.br_tol += bT.size; tot.br_str += bS.size; tot.e2e_tol += eT.size; tot.e2e_str += eS.size;
    const L = (byLang[mk.language.split(/[-+]/)[0]] ??= { total: 0, br_tol: 0, br_str: 0, e2e_tol: 0, e2e_str: 0 }); L.total += certain.length; L.br_tol += bT.size; L.br_str += bS.size; L.e2e_tol += eT.size; L.e2e_str += eS.size;
  }
  fs.writeFileSync(path.join(here, outName), JSON.stringify({ run: runFile, tot, byLang, per }, null, 1));
  console.log(JSON.stringify(tot), 'diff photos', per.filter((p) => !p.sameKeyDishesTolerant).map((p) => p.id).join(','));
});
