"""Write the referee key and the menu split from the chart lists. Run BEFORE any scoring run, then hash (tools/hash_keys.sh).
Usage: python3 -I tools/make_keys.py CHARTS_DIR REFEREE_DIR
Menu split: each chart's dishes in chart order, chunks of 20 (a real menu photo holds 10 to 40 dishes), ids <chart>-NN. No random choice, no tuning.
Key rules (decided before any run):
 - contains(list, dish)  = the chart marks at least one category of the list for the dish.
 - clean(list, dish)     = the dish has no mark for the list AND every category of the list is fully covered by that chart.
   A category the chart covers only for the items it names (cats_positive_only, e.g. Japanese charts list salmon and mackerel but not tuna for fish)
   gives a positive key when marked and NO key when unmarked: such a dish is left out of the clean count for that list.
"""
import json, sys, os, glob
charts, out = sys.argv[1], sys.argv[2]
LISTS = {'A': ['peanut'], 'B': ['tree_nut', 'sesame'], 'C': ['milk', 'egg', 'wheat', 'soy'], 'D': ['fish', 'crustacean', 'mollusc']}
os.makedirs(os.path.join(out, 'charts'), exist_ok=True)
keys, menus = {'lists': LISTS, 'charts': {}, 'dishes': []}, []
EXCLUDE_PREFIX = ('※',)
for f in sorted(glob.glob(os.path.join(charts, '*.json'))):
    d = json.load(open(f, encoding='utf8'))
    if d['chart'] == 'wahaca-uk': continue  # withheld: column and row reading not reliable enough for a key (see REPORT.md)
    dishes = [x for x in d['dishes'] if not x['name'].startswith(EXCLUDE_PREFIX) and len(x['name']) >= 2]
    json.dump(d | {'dishes': dishes}, open(os.path.join(out, 'charts', d['chart'] + '.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    keys['charts'][d['chart']] = {'language': d['language'], 'cuisine': d['cuisine'], 'cats_full': d['cats_full'], 'cats_positive_only': d['cats_positive_only'], 'dishes': len(dishes)}
    for i in range(0, len(dishes), 20):
        mid = f"{d['chart']}-{i // 20 + 1:02d}"
        chunk = dishes[i:i + 20]
        menus.append({'id': mid, 'chart': d['chart'], 'language': d['language'], 'dishes': [({'name': x['name']} | ({'english': x['english']} if x.get('english') else {})) for x in chunk]})
        for x in chunk:
            row = {'menu': mid, 'chart': d['chart'], 'name': x['name'], 'cats': x['cats'], 'detail': x['detail']}
            if x.get('english'): row['english'] = x['english']
            keys['dishes'].append(row)
json.dump(keys, open(os.path.join(out, 'keys.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
json.dump({'note': 'Dish names exactly as printed in the chart (plus the chart\'s own English name where it prints one). Nothing else is sent to the app path.', 'menus': menus}, open(os.path.join(out, 'menus.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print(len(menus), 'menus', len(keys['dishes']), 'dishes')
# positives per list
for L, cs in LISTS.items():
    pos = {}
    for r in keys['dishes']:
        if set(r['cats']) & set(cs): pos[r['chart']] = pos.get(r['chart'], 0) + 1
    print(L, cs, pos, sum(pos.values()))
