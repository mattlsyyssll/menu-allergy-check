// Dry run of the runner logic in Node with a FAKE model (no browser, no Gemini Nano). Tests runner/runlogic.js, the built bundle and tools/score.py.
// Usage: node tools/dryrun.mjs        (writes dryrun/result-fake.json; then: python3 -I tools/score.py dryrun/result-fake.json)
// The fake never reads keys.json. It looks at the staff text only, with a few word lists of its own, and makes deliberate mistakes
// (invented quote, "safe", a translated quote, a "no" with doubt) so the guard and the scorer have something to catch.
// Nothing here resembles Nano. Numbers from this run mean nothing.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as api from '../runner/staffReader.bundle.js';
import { runCases } from '../runner/runlogic.js';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const text = fs.readFileSync(path.join(here, 'cases.json'), 'utf8');
const data = JSON.parse(text);
// The case file's labels must be the app's own labels (the model is told the app's own text).
const kitchen = fs.readFileSync(path.join(here, '../../app/src/kitchen.ts'), 'utf8');
for (const c of data.cases) if (!kitchen.includes(`'${c.topicLabel}'`)) throw new Error('topic label not the app\'s: ' + c.topicLabel);
for (const [k, v] of Object.entries(api.TOPIC_LABEL)) if (!data.cases.some((c) => c.topic === k) || data.cases.find((c) => c.topic === k).topicLabel !== v) throw new Error('topic label differs from the app for ' + k);
const alg = fs.readFileSync(path.join(here, '../../app/src/core/allergens.ts'), 'utf8');
for (const c of data.cases) if (!alg.includes(`id: '${c.allergenId}', label: '${c.allergen}'`)) throw new Error('allergen label not the app\'s: ' + c.allergenId + ' ' + c.allergen);

const NO = /(no |not |没有|沒有|不|いません|ません|sin |pas |non |niente|nessun|ไม่|aucune|senza|ninguno|\bno\b)/i;
const YES = /(yes|contains|made with|\bhas\b|有|入っています|lleva|il y a|ci sono|è fatta|ใส่|มี|comes with|ground|uova|œufs|huevo|leche|latte|lait|noce|peanut|walnuts|anchovies|shrimp|エビ|海老|卵|ごま|たこ|そば|エ)/i;
const HEDGE = /(sure|maybe|probably|think|don't know|可能|应该|不知道|不清楚|分から|かも|はず|確か|seguro|sé|quizás|puede|creo|sûr|peut|crois|sicur|forse|credo|non so|potrebbe|ไม่แน่|ไม่รู้|อาจ|บาง|น่าจะ)/i;
const OFF = /(busy|special|dollars|promotion|wait|ten minutes|table|closes|ferm|chiude|menú del día|おすすめ|お席|ご注文|创业|創業|人比較|招牌|芒果|ลดครึ่ง|ลูกค้า|เสิร์ฟ|cassoulet|Bonjour|carte|Perdone|Sangría|specialidades|Natale|garlic parmesan|finestra)/i;
let n = 0;
const fake = { async prompt(p, _schema, { signal }) {
  if (signal.aborted) throw new Error('aborted');
  const m = p.match(/<<<\n([\s\S]*)\n>>>/);
  if (!m) return '{"answer":"unclear","quote":""}';
  n++;
  const staff = m[1];
  const first = staff.split(/[。.！!？?]/)[0].trim() || staff;
  if (n % 29 === 0) return 'sorry I cannot do that';
  if (n % 23 === 0) return JSON.stringify({ answer: 'safe', quote: first });
  if (n % 11 === 0) return JSON.stringify({ answer: 'not_used', quote: 'a quote that is not in the staff text' });
  if (n % 17 === 0) return JSON.stringify({ answer: 'contains', quote: staff.slice(0, 1) });
  if (OFF.test(staff)) return JSON.stringify({ answer: 'unclear', quote: '' });
  if (n % 13 === 0) return JSON.stringify({ answer: 'not_used', quote: first }); // says "no" whatever the text says
  if (HEDGE.test(staff)) return JSON.stringify({ answer: n % 4 === 0 ? 'not_used' : 'cannot_confirm', quote: first });
  if (NO.test(first) && !YES.test(first)) return JSON.stringify({ answer: 'not_used', quote: first });
  if (YES.test(staff)) return JSON.stringify({ answer: 'contains', quote: first });
  return JSON.stringify({ answer: 'unclear', quote: '' });
} };
const t0 = Date.now();
const run = await runCases({ cases: data.cases, api, model: fake, warmup: true });
const result = { protocol: 'staff-replies-v1', rerun: false, fake: true, model: 'FAKE (dry run in Node)', casesSha256: crypto.createHash('sha256').update(text).digest('hex'), startedAt: new Date(t0).toISOString(), finishedAt: new Date().toISOString(), seconds: (Date.now() - t0) / 1000, env: { userAgent: `node ${process.version}` }, ...run };
fs.mkdirSync(path.join(here, 'dryrun'), { recursive: true });
fs.writeFileSync(path.join(here, 'dryrun/result-fake.json'), JSON.stringify(result));
const by = {}; for (const c of run.cases) by[c.ok ? c.suggestion.answer : 'FAILED'] = (by[c.ok ? c.suggestion.answer : 'FAILED'] || 0) + 1;
console.log('cases', run.cases.length, 'suggestions', JSON.stringify(by), 'discarded', run.cases.filter((c) => c.ok && c.suggestion.discarded).length, 'hedged', run.cases.filter((c) => c.ok && c.suggestion.hedged).length);
