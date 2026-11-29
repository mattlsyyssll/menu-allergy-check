"""Merge run directories into one: python3 -I tools/merge_runs.py OUT_DIR RUN_DIR[:menu,menu] ...
A menu given after a run's colon is taken from that run; later arguments override earlier ones for the same menu. Used to replace one menu whose cloud call timed out twice
(app behaviour: every dish Ask the kitchen) with the same menu run again, with both runs kept on disk."""
import json, sys, os, shutil
out = sys.argv[1]; os.makedirs(os.path.join(out, 'cloud'), exist_ok=True)
rows = {}; meta = None
for spec in sys.argv[2:]:
    d, _, ms = spec.partition(':')
    r = json.load(open(os.path.join(d, 'results.json'), encoding='utf8'))
    meta = meta or r
    only = set(ms.split(',')) if ms else None
    for x in r['rows']:
        if only is None or x['menu'] in only: rows.setdefault(x['menu'], {})[(x['list'], x['name'])] = x
    if only:
        for m in only:
            for x in [k for k in rows if k == m]: pass
    # a menu taken from this run replaces the same menu from earlier runs
    seen = {x['menu'] for x in r['rows'] if only is None or x['menu'] in only}
    for m in list(rows):
        if m in seen:
            rows[m] = {(x['list'], x['name']): x for x in r['rows'] if x['menu'] == m}
    cdir = os.path.join(d, 'cloud')
    for f in os.listdir(cdir):
        if only is None or f.split('.')[0] in only or any(f.startswith(m) for m in only): shutil.copy(os.path.join(cdir, f), os.path.join(out, 'cloud', f))
flat = [x for m in rows.values() for x in m.values()]
json.dump({**{k: v for k, v in meta.items() if k != 'rows'}, 'rows': flat, 'merged_from': sys.argv[2:]}, open(os.path.join(out, 'results.json'), 'w', encoding='utf8'))
print(len(flat), 'rows', len(rows), 'menus')
