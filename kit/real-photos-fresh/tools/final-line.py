# OR15: after flash-day.sh: numbers for REPORT.md and the one-line result. Reads runs/ only. Writes runs/FLASH-DAY-RESULT.md.
import json, sys
sys.path.insert(0, '.')
from ana import run, cost, R as PR
FR = '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/real-photos-fresh/runs/'
S = json.load(open(FR + 'score-route-fresh.json'))['route']; Lt = json.load(open(FR + 'score-lite-fresh.json'))['lite']; Sm = json.load(open(FR + 'route-fresh-summary.json'))
rows = run('dev', 'e1b-dev.json', 'e3b-dev.json', 'score-e1b-dev.json', 'score-e3b-dev.json', 'ocr-e1-dev.json')
O = json.load(open(PR + 'ocr-e1-dev.json'))
for r in rows: r['chars'] = min(len(O[r['id']]['text']), 8000); r['esc'] = r['lite_n'] < 3 or r['lite_n'] / (r['chars'] / 1000) < 9.5
tot = sum(r['total'] for r in rows); have = all(r['flash_tol'] is not None for r in rows if r['esc'])
rule_read = sum((r['flash_tol'] if r['esc'] and r['flash_tol'] is not None else r['lite_tol']) for r in rows)
rule_cost = sum(r['lite_cost'] + (r['flash_cost'] if r['esc'] and r['flash_cost'] else 0) for r in rows) / len(rows)
allflash = all(r['flash_tol'] is not None for r in rows)
out = []
out.append(f"Fresh lite only: {Lt['tot']['tolerant']}/{Lt['tot']['total']} tolerant, {Lt['tot']['strict']} strict")
out.append(f"Fresh route (lite + flash escalation): {S['tot']['tolerant']}/{S['tot']['total']} = {100*S['tot']['tolerant']/S['tot']['total']:.1f}% tolerant, {100*S['tot']['strict']/S['tot']['total']:.1f}% strict; per language {json.dumps(S['perLang'])}")
out.append(f"Escalated {len(Sm['escalated'])} of 12 ({', '.join(Sm['escalated'])}), flash calls done {Sm['flash_calls']}, avg cost per menu US${Sm['avg_cost']:.4f}, avg time {Sm['avg_s']:.1f} s of cloud time")
out.append(f"Development rule k=9.5: read {rule_read}/{tot} = {100*rule_read/tot:.1f}% ({'all escalated photos measured with flash' if have else 'flash missing for some escalated photos; flash=lite assumed'}), avg cost US${rule_cost:.4f}; lite-only {sum(r['lite_tol'] for r in rows)}/{tot}; flash on all 14 measured: {allflash}")
if allflash: out.append(f"Flash-only dev: {sum(r['flash_tol'] for r in rows)}/{tot} = {100*sum(r['flash_tol'] for r in rows)/tot:.1f}%, avg cost US${sum(r['flash_cost'] for r in rows)/14:.4f}")
rate = S['tot']['tolerant'] / S['tot']['total']
line = f"OR15: fresh set 12 photos, hashed before runs yes; faces 4 found/1 missed; rule k=9.5, dev cost US${rule_cost:.4f}/menu; fresh read lite {100*Lt['tot']['tolerant']/Lt['tot']['total']:.1f}%, escalated {100*rate:.1f}%, cost US${Sm['avg_cost']:.4f}/menu, flash calls {Sm['flash_calls']}; claim 90%+ {'y' if rate >= 0.9 else 'n'}"
out.append(line)
open(FR + 'FLASH-DAY-RESULT.md', 'w').write('\n\n'.join(out) + '\n'); print('\n'.join(out))
