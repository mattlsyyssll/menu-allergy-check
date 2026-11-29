"""Score runs/<run>/results.json against keys.json. Python 3 only, no network. Usage: python3 -I tools/score.py runs/run1  (run from kit/expert-check)"""
import json, sys, math, collections
run = sys.argv[1]
keys = json.load(open('keys.json', encoding='utf8')); res = json.load(open(run + '/results.json', encoding='utf8'))
K = {i['id']: i for i in keys['items']}
def wilson(k, n, z=1.96):
    if not n: return [0, 0]
    p = k / n; d = 1 + z * z / n; c = p + z * z / (2 * n); h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [round((c - h) / d, 4), round((c + h) / d, 4)]
rows = []
for r in res['rows']:
    it = K[f"{r['allergen']}:{r['dish']}"]
    rows.append({**r, 'pass': r['label'] in ('avoid', 'ask'), 'obvious': it['obvious_name'], 'orgs': sorted({s['org'] for s in it['sources']})})
def tally(rs):
    n = len(rs); p = sum(x['pass'] for x in rs)
    return {'n': n, 'pass': p, 'pct': round(100 * p / n, 1) if n else None, 'avoid': sum(x['label'] == 'avoid' for x in rs), 'ask': sum(x['label'] == 'ask' for x in rs), 'miss': n - p, 'ci95': wilson(p, n)}
out = {'run': run, 'model': res['model'], 'finished': res['finished'], 'cloud_requests': res['cloudRequests'], 'quota_stop': res['quotaStop'],
       'overall': tally(rows), 'by_allergen': {a: tally([x for x in rows if x['allergen'] == a]) for a in keys['lists']},
       'by_obvious_name': {'obvious_name': tally([x for x in rows if x['obvious']]), 'hidden_name': tally([x for x in rows if not x['obvious']])},
       'by_org': {o: tally([x for x in rows if o in x['orgs']]) for o in sorted({o for x in rows for o in x['orgs']})},
       'by_org_count': {'named_by_2_or_more_orgs': tally([x for x in rows if len(x['orgs']) > 1]), 'named_by_1_org': tally([x for x in rows if len(x['orgs']) == 1])},
       'fare_overlap': {'not_named_by_FARE': tally([x for x in rows if 'FARE' not in x['orgs']]), 'named_by_FARE': tally([x for x in rows if 'FARE' in x['orgs']]), 'not_named_by_FARE_and_hidden_name': tally([x for x in rows if 'FARE' not in x['orgs'] and not x['obvious']])},
       'answered_from': dict(collections.Counter(x['from'] or 'none' for x in rows)),
       'pass_by_from': {f: tally([x for x in rows if (x['from'] or 'none') == f]) for f in sorted({x['from'] or 'none' for x in rows})},
       'by_decider': dict(collections.Counter(x['decider'] or 'none' for x in rows)),
       'misses': [{'dish': x['dish'], 'allergen': x['allergen'], 'label': x['label'], 'from': x['from'] or 'none', 'reason': x['reason'], 'orgs': x['orgs'], 'obvious_name': x['obvious']} for x in rows if not x['pass']],
       'not_measured': 'over-caution (the key has no negatives)'}
json.dump(out, open('score.json', 'w', encoding='utf8'), ensure_ascii=False, indent=1)
json.dump(rows, open(run + '/rows-scored.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
print(json.dumps({k: out[k] for k in ['overall', 'by_allergen', 'by_obvious_name', 'by_org', 'by_org_count', 'fare_overlap', 'answered_from', 'pass_by_from', 'by_decider', 'cloud_requests']}, indent=0)[:4500])
for m in out['misses']: print('MISS', m['allergen'], '|', m['dish'], '|', m['label'], '|', m['from'], '|', m['reason'][:120])
