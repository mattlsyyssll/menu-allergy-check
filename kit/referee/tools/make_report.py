"""Assemble REPORT.md from the saved runs. Python 3 only: python3 -I tools/make_report.py"""
import json, os, re, subprocess, collections, sys
ref = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def load(r): return json.load(open(os.path.join(ref, 'runs', r, 'summary.json')))
def md(r): return open(os.path.join(ref, 'runs', r, 'METRICS.md'), encoding='utf8').read()
def rows(r): return json.load(open(os.path.join(ref, 'runs', r, 'results.json'), encoding='utf8'))['rows']
keys = json.load(open(os.path.join(ref, 'keys.json'), encoding='utf8'))
src = json.load(open(os.path.join(ref, 'sources', 'SOURCES.json'), encoding='utf8'))
e1, e2, no = load('english-final'), load('english-2'), load('nameonly-final')
K = {(d['menu'], d['name']): d for d in keys['dishes']}
LC = {'A': {'peanut'}, 'B': {'tree_nut', 'sesame'}, 'C': {'milk', 'egg', 'wheat', 'soy'}, 'D': {'fish', 'crustacean', 'mollusc'}}
def misses(r):
    s = set()
    for x in rows(r):
        k = K.get((x['menu'], x['name']))
        if k and set(k['cats']) & LC[x['list']] and x['label'] == 'no_listed': s.add((x['menu'], x['list'], x['name']))
    return s
m1, m2 = misses('english-final'), misses('english-2')
bycat = collections.Counter()
for (menu, L, name) in m1:
    for c in set(K[(menu, name)]['cats']) & LC[L]: bycat[c] += 1
pct = lambda s: f"{100 * s['sens']:.1f}%"
def line(s, n_dishes=None):
    return (f"Against {s['dishes']} dishes from {s['charts']} published restaurant allergen charts: {pct(s)} of the {s['pos']} dish-and-list cases holding a listed allergen were flagged; "
            f"{s['false_safe']} false-safe.")
T = []; W = T.append
W('# Outside referee: the app\'s labels against published restaurant allergen charts\n')
W('Status: scored 2026-11-26 (UTC). The key was written and hashed before the first scoring run (`KEYS-HASHES.txt`, 2026-11-26 03:42:45 UTC). Single model, single machine, two full runs.\n')
W('## The one line\n')
W(f"**{line(e1)}** Over-caution: {100 * e1['over_rate']:.1f}% of the {e1['clean']} cases the chart marks clean for the list were flagged anyway.\n")
W(f"Second full run, same menus: {pct(e2)} flagged, {e2['false_safe']} false-safe, {100 * e2['over_rate']:.1f}% over-caution. Of the {len(m1)} misses in run 1, {len(m1 & m2)} were also misses in run 2.\n")
W('Read the line this way:\n')
W('- A "case" is one dish checked against one of four allergy lists (A peanut; B tree nut and sesame; C milk, egg, wheat and soy; D fish and shellfish). One dish can be a case in several lists.')
W('- "Flagged" means the app labelled the case "Ask the kitchen" or "Avoid". "False-safe" means it labelled a case "No listed allergen found" that the chart says holds a listed allergen.')
W('- The charts are what the chains declare. They are not an allergist\'s key and can be wrong or out of date. They give no "may contain" for most dishes, so a dish marked clean in the chart can still be risky in the kitchen.')
W(f"- Peanut has {e1['pos'] and 4} cases only and the app flagged none of them. Tree nut has 6 cases. The rate above is carried by milk, egg, wheat, soy, fish and shellfish. Use the category table, not the pooled rate, for peanut and tree nut.\n")
W('## What was scored\n')
W('The app\'s path for a dish with no printed ingredients: the dish name goes to the cloud recipe lookup, and the typical recipe is matched against the list on the device. The run uses the app\'s own code for this (`runCheck` in `app/src/pipeline.ts` and the word tables) and calls the cloud model the app uses (`gemini-3.5-flash-lite`, Firebase AI Logic endpoint of the app\'s project) with the app\'s instruction text and reply format. Dish names are the only data sent. Charts are cut into menus of 20 dishes in chart order, one cloud request per menu (the app sends one request per menu). Timeout 45 s, one retry, as in the app.\n')
W('**English names.** On a real photo, Gemini Nano reads each dish and writes an English name. Nano is not available in a shell, so for the 3 charts whose dish names are not in English the English name was written by one call of the same cloud model per menu (dish names only), except MOS Japan, whose chart prints an English name. Without any English name the app marks every non-Latin dish at least "Ask the kitchen" by rule (second table below).\n')
W('**Not used:** the printed descriptions and ingredient lists of the charts\' dishes (so the dish-name-only path is what is measured), and the photo reading.\n')
W('## Charts used\n')
W('| Chart | Chain and cuisine | Chart language | Chart date | Dishes scored | URL |\n|---|---|---|---|---|---|')
for s in src['sources']:
    if 'WITHHELD' in s['chart']: continue
    n = keys['charts'][s['chart']]['dishes']
    W(f"| {s['chart']} | {s['chain']} ({keys['charts'][s['chart']]['cuisine']}) | {s['language']} | {s['document_date']} | {n} | {s['url']} |")
W('\nThe chain pages are public; no login, no form, no contact. SHA-256 of each downloaded file is in `sources/SOURCES.json`. The files are not copied here.\n')
W('Tried and left out: ' + '; '.join(src['tried_and_not_usable']) + f"; Wahaca UK (Mexican): rows without a dish number and wrapped dish names could not be tied to their dots reliably, so no key was written (the attempt is in `tools/build_charts.py`).\n")
W('**Cuisines:** Italian, Japanese conveyor sushi, American-style burgers (two countries). **Languages:** English, Japanese, Traditional Chinese. The target was 4 or more cuisines; we have 3 (Mexican left out as above).\n')
W('## How the key decides (written before the run)\n')
W('- A dish holds a category when the chart marks it as an ingredient. Marks for a shared fryer, shared line or "may contain" are not counted as holding it.')
W('- A dish is clean for a list only when it has no mark for the list **and** the chart covers every category of the list. The Japanese charts name only some fish (salmon, mackerel, roe), some molluscs (abalone, squid) and, for Kura, some tree nuts (walnut, cashew). For those categories a mark gives a "holds it" key, and no mark gives no key (the dish is left out of the clean count). MOS Taiwan has no sesame column.')
W('- Allergen names map to the app\'s categories: wheat and gluten cereals to Wheat / gluten; shrimp and crab to Crustaceans; squid and abalone to Molluscs; salmon, mackerel and salmon roe to Fish.')
W('- Reading check: for Kura and MOS Taiwan the number of solid circles on each dish\'s line in an independent text extraction equals the number the reader attributed (`tools/audit_charts.py`: Kura 349 of 351 equal, the 2 others are repeated dish names; MOS Taiwan 96 of 96 found). MOS Japan and Zizzi were not audited this way (Zizzi is read from the page data, not from a layout).\n')
W('## Results (run 1, English names)\n')
body = md('english-final').split('## By allergy list', 1)[1]
W('## By allergy list' + body)
W('## Same menus, no English name (the app\'s rule for a dish it cannot translate)\n')
W(f"With no English name the app marks every dish whose name is not in Latin letters at least \"Ask the kitchen\" (rule in `untranslatedDishName`, `app/src/core/core.ts`). Result: {100 * no['sens']:.1f}% of cases holding a listed allergen flagged, {no['false_safe']} false-safe, over-caution {100 * no['over_rate']:.1f}%. The high rate is the rule, not the lookup: it flags nearly everything. Full table: `runs/nameonly-final/METRICS.md`. Zizzi (Latin names) is the same as in run 1.\n")
W('## Reading the misses\n')
W(f"Misses by category in run 1: " + ', '.join(f"{c} {n}" for c, n in bycat.most_common()) + '.\n')
rar = oft = 0
for x in re.findall(r'\| (?:[a-z-]+0*\w*) \| .*? \| [A-D] \| .*? \| .*? \| (.*?) \|', md('english-final').split('## Every miss', 1)[1]):
    for part in x.split(', '):
        rar += part.endswith(': rarely'); oft += part.endswith(': often')
W(f"For the missed categories the cloud rated the allergen \"rarely\" {rar} times (it described a typical recipe without the ingredient the chain's version holds, for example sesame in sushi sauces and rolls, soy or wheat in a coating or sauce) and \"often\" {oft} times. A rating of \"often\" raises \"Ask the kitchen\" only for peanut and tree nut (the Round 7 rule, `RATING_POLICY` in `app/src/core/core.ts`), so an \"often\" for wheat or milk still gets the green label. Where the table says \"not returned\", the cloud gave no rating for the category.\n")
W('Possible fixes are not part of this run. This report only measures; nothing in the app was changed.\n')
W('## Limits\n')
for t in [
  'Two runs of one cloud model on one day. The model is not deterministic: the same menus gave 92.8% and 92.4%. Expect a point or two of movement.',
  'The charts are the chains\' declarations, written for staff and customers in their own markets (Japan, Taiwan, UK). Menus and recipes change; MOS Taiwan\'s file is from 2016.',
  'Only 4 peanut cases and 6 tree nut cases exist in the four charts. Sesame (37 cases) carries list B.',
  'Drinks, sauces and sides that the charts list are scored as dishes (Zizzi drinks, Kura page 5 and Zizzi gluten-free copies were left out). They are mostly clean and raise the clean count.',
  '"Flagged anyway" cases are not all wrong: a chart lists declared ingredients only and rarely lists sauces added at the table or shared equipment. Treat over-caution as a cost measure, not an error rate.',
  'English names for three charts came from the cloud model, not from Gemini Nano. Nano\'s translations may differ.',
  'Menus are cut into 20 dishes in chart order; real photos hold 10 to 40 dishes and the app reads about half of them (see the real-photo reports). This test starts from the dish names, so it does not measure the photo read.',
  'The app code used is the working copy of 2026-11-26 (Round 16: typed menu, recipe cache, Remote Config, PREFER_IN_CLOUD for the recipe step). The scoring run calls the cloud model directly, as the online app does, with the same instruction, reply format and model name; it does not use the recipe cache, so every dish was looked up fresh.',
]: W('- ' + t)
W('\n## Every miss in run 1\n')
mt = md('english-final').split('## Every miss', 1)[1]
W('(' + str(len(m1)) + ' cases; "also run 2" means the same dish and list was also marked "No listed allergen found" in the second run.)\n')
# append the stable flag
lines = mt.split('\n')
out = []
for ln in lines[1:]:
    mm = re.match(r'^\| (\d+) \| (\S+) \| (.*?) \| ([A-D]) \| ', ln)
    if mm and not ln.startswith('| #'):
        name, L = mm.group(3), mm.group(4)
        stable = any(n == name and l == L for (_, l, n) in m2)
        ln = ln + (' yes |' if stable else ' no |')
    elif ln.startswith('| # |'): ln = ln + ' Also run 2 |'
    elif ln.startswith('|---') and out and out[-1].startswith('| # |'): ln = ln + '---|'
    out.append(ln)
W('\n'.join(out))
open(os.path.join(ref, 'REPORT.md'), 'w', encoding='utf8').write('\n'.join(T) + '\n')
print(len(T), 'blocks;', len(m1), len(m2), len(m1 & m2))
