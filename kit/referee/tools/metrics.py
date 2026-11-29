"""Score a referee run against the key. Python 3 only, no network.  Usage: python3 -I tools/metrics.py RUN_DIR [--md OUT.md] [--json OUT.json]
Rules are in make_keys.py (positive = the chart marks a category of the list; clean = no mark and every category of the list fully covered by that chart)."""
import json, sys, os, math, collections
run = sys.argv[1]
ref = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
keys = json.load(open(os.path.join(ref, 'keys.json'), encoding='utf8'))
res = json.load(open(os.path.join(run, 'results.json'), encoding='utf8'))
LISTS = keys['lists']
LISTNAME = {'A': 'peanut', 'B': 'tree nut, sesame', 'C': 'milk, egg, wheat, soy', 'D': 'fish, shellfish'}
LC = {'A': ['peanut'], 'B': ['tree_nut', 'sesame'], 'C': ['milk', 'egg', 'wheat', 'soy'], 'D': ['fish', 'crustacean', 'mollusc']}
K = {(d['menu'], d['name']): d for d in keys['dishes']}
def wilson(k, n, z=1.96):
    if n == 0: return (0, 0)
    p = k / n; d = 1 + z * z / n; c = p + z * z / (2 * n); h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return ((c - h) / d, (c + h) / d)
def cloud_ratings(menu):
    f = os.path.join(run, 'cloud', menu + '.json')
    if not os.path.exists(f): return {}
    try: j = json.loads(json.load(open(f, encoding='utf8'))['raw'])
    except Exception: return {}
    return {x.get('name'): {r['allergen']: r['rating'] for r in x.get('ratings', [])} for x in j.get('dishes', [])}
CR = {}
cases = []
for r in res['rows']:
    k = K.get((r['menu'], r['name']))
    if not k: continue
    ch = keys['charts'][r['chart']]
    cats = set(k['cats']); lc = set(LC[r['list']])
    hit = sorted(cats & lc)
    covered_full = lc <= set(ch['cats_full'])
    kind = 'pos' if hit else ('clean' if covered_full else 'unknown')
    cases.append({**r, 'kind': kind, 'hit': hit, 'detail': k['detail']})
def tally(cs):
    pos = [c for c in cs if c['kind'] == 'pos']; cl = [c for c in cs if c['kind'] == 'clean']
    fl = [c for c in pos if c['label'] != 'no_listed']; fs = [c for c in pos if c['label'] == 'no_listed']
    ov = [c for c in cl if c['label'] != 'no_listed']
    return {'pos': len(pos), 'flagged': len(fl), 'avoid': sum(c['label'] == 'avoid' for c in pos), 'ask': sum(c['label'] == 'ask' for c in pos), 'false_safe': len(fs),
            'clean': len(cl), 'over': len(ov), 'fs_rows': fs}
def pct(a, b): return f'{100 * a / b:.1f}%' if b else 'n/a'
out = []; W = out.append
allc = tally(cases)
dishes = len({(c['menu'], c['name']) for c in cases})
lo, hi = wilson(allc['flagged'], allc['pos'])
summary = {'dishes': dishes, 'charts': len(keys['charts']), 'cases': len(cases), 'pos': allc['pos'], 'flagged': allc['flagged'], 'sens': allc['flagged'] / max(1, allc['pos']), 'sens_ci95': [lo, hi],
           'false_safe': allc['false_safe'], 'clean': allc['clean'], 'over': allc['over'], 'over_rate': allc['over'] / max(1, allc['clean']), 'avoid': allc['avoid'], 'ask': allc['ask'],
           'cloud_failed_cases': sum(c['cloudFailed'] for c in cases)}
W(f"Run `{os.path.basename(run.rstrip('/'))}`: variant {res['variant']}, model {res['model']}, finished {res['finished']}, {res['seconds']} s.\n")
W('## Headline\n')
W(f"Against {dishes} dishes from {len(keys['charts'])} published restaurant allergen charts (four allergy lists, {len(cases)} dish-and-list answers): "
  f"{pct(allc['flagged'], allc['pos'])} of the {allc['pos']} dish-and-list cases holding a listed allergen were flagged (\"Ask the kitchen\" or \"Avoid\"; 95% interval {100*lo:.0f}% to {100*hi:.0f}%); {allc['false_safe']} false-safe. "
  f"Of the {allc['clean']} cases the chart marks clean for the list, {pct(allc['over'], allc['clean'])} were flagged anyway (over-caution).\n")
W('## By allergy list\n')
W('| List | Allergens | Cases holding it | Flagged | "Avoid" | "Ask the kitchen" | False-safe | Sensitivity | Clean cases | Flagged anyway | Over-caution |\n|---|---|---|---|---|---|---|---|---|---|---|')
for L in 'ABCD':
    t = tally([c for c in cases if c['list'] == L])
    W(f"| {L} | {LISTNAME[L]} | {t['pos']} | {t['flagged']} | {t['avoid']} | {t['ask']} | {t['false_safe']} | {pct(t['flagged'], t['pos'])} | {t['clean']} | {t['over']} | {pct(t['over'], t['clean'])} |")
W(f"| all | | {allc['pos']} | {allc['flagged']} | {allc['avoid']} | {allc['ask']} | {allc['false_safe']} | {pct(allc['flagged'], allc['pos'])} | {allc['clean']} | {allc['over']} | {pct(allc['over'], allc['clean'])} |\n")
W('## By chart\n')
W('| Chart | Language | Dishes | Cases holding a listed allergen | Flagged | False-safe | Sensitivity | Clean cases | Over-caution |\n|---|---|---|---|---|---|---|---|---|')
for ch, meta in keys['charts'].items():
    t = tally([c for c in cases if c['chart'] == ch])
    W(f"| {ch} | {meta.get('language', '')} | {sum(1 for d in keys['dishes'] if d['chart'] == ch)} | {t['pos']} | {t['flagged']} | {t['false_safe']} | {pct(t['flagged'], t['pos'])} | {t['clean']} | {pct(t['over'], t['clean'])} |")
W('\n## By allergen category (a dish counts once per category it holds; the dish is judged on the list that holds that category)\n')
W('| Category | Dish-and-list cases holding it | Flagged | False-safe | Sensitivity |\n|---|---|---|---|---|')
for cat in ['peanut', 'tree_nut', 'sesame', 'milk', 'egg', 'wheat', 'soy', 'fish', 'crustacean', 'mollusc']:
    cs = [c for c in cases if c['kind'] == 'pos' and cat in c['hit']]
    fl = sum(c['label'] != 'no_listed' for c in cs)
    W(f"| {cat} | {len(cs)} | {fl} | {len(cs) - fl} | {pct(fl, len(cs))} |")
W('\nCases per category are small for peanut and tree nut: read those rows as examples, not as a rate.\n')
W('## Every miss (a dish the chart says holds a listed allergen, marked "No listed allergen found")\n')
if not allc['fs_rows']: W('None.\n')
else:
    W('| # | Chart | Dish as sent | List | Allergen(s) the chart marks | Chart marks (as printed) | What the cloud rated for it |\n|---|---|---|---|---|---|---|')
    for i, c in enumerate(sorted(allc['fs_rows'], key=lambda c: (c['chart'], c['menu'], c['list'], c['name'])), 1):
        cr = CR.setdefault(c['menu'], cloud_ratings(c['menu'])).get(c['name'], {})
        said = ', '.join(f"{a}: {cr.get(a, 'not returned')}" for a in c['hit'])
        W(f"| {i} | {c['chart']} | {c['name']} | {c['list']} | {', '.join(c['hit'])} | {' '.join(c['detail'])} | {said} |")
W('')
W(f"Cases where the cloud step failed (every dish then at least \"Ask the kitchen\"): {summary['cloud_failed_cases']}.\n")
txt = '\n'.join(out)
if '--md' in sys.argv: open(sys.argv[sys.argv.index('--md') + 1], 'w', encoding='utf8').write(txt)
if '--json' in sys.argv: json.dump(summary, open(sys.argv[sys.argv.index('--json') + 1], 'w'), indent=1)
print(txt)
