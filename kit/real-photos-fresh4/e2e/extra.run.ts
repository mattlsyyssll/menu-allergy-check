// Scoring only (no requests): Q04 without the 35-topping grid; escalation list (k=9.5). Reads e2e-run.json.
import fs from 'node:fs'; import path from 'node:path'; import { it } from 'vitest';
import { readRates } from '../../../app/scripts/real-score';
import { escalationReason } from '../../../app/src/privateRead';
const S = path.resolve(__dirname, '../') + '/';
it('extra', () => {
  const keys: any = JSON.parse(fs.readFileSync(S + 'keys.json', 'utf8')); const run: any = JSON.parse(fs.readFileSync(S + 'e2e/e2e-run.json', 'utf8'));
  keys.menus.Q04.dishes = keys.menus.Q04.dishes.slice(35);
  const cases: any = {}; for (const id of Object.keys(keys.menus)) cases[id] = { status: 'ok', profiles: { P: (run[id].final.dishes as string[]).map((dish) => ({ dish, label: '', decider: '', reason: '' })) } };
  const q4 = readRates({ menus: { Q04: keys.menus.Q04 } } as any, { cases } as any)[0];
  const esc: any = {}; for (const id of Object.keys(run)) { const r = run[id]; esc[id] = null; }
  fs.writeFileSync(S + 'e2e/extra.json', JSON.stringify({ q04_without_toppings: q4 }, null, 1)); console.log('EXTRA', JSON.stringify(q4));
});
