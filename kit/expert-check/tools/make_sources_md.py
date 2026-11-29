"""Write KEYS-SOURCES.md from keys.json. Python 3 only. Run from kit/expert-check."""
import json, collections
k = json.load(open('keys.json', encoding='utf8'))
NAMES = {'peanut': 'Peanut', 'tree_nut': 'Tree nut', 'milk': 'Milk', 'egg': 'Egg', 'wheat': 'Wheat', 'soy': 'Soy', 'fish': 'Fish', 'shellfish': 'Shellfish (crustacean and mollusc)', 'sesame': 'Sesame'}
items = k['items']
orgs = collections.Counter(s['org'] for i in items for s in i['sources'])
o = []; w = o.append
w('# Keys and sources (written before any app run)\n')
w(f"{len(items)} items (dish, allergen) from {len(orgs)} organisations; {sum(orgs.values())} source rows (an item named by more than one organisation has one row each). Every quote is at most 15 words and was checked against the saved page text in `sources/text/` by `tools/build_keys.py`.\n")
w('| Organisation | Source rows |\n|---|---|')
for a, n in orgs.most_common(): w(f'| {a} | {n} |')
w('\nOrganisations on the list that gave no items: **UK Food Standards Agency** (its allergen guidance for businesses names no dishes; page fetched, nothing usable) and **Allergy & Anaphylaxis Australia** (allergyfacts.org.au blocked the fetch for the allergen pages; its parent body ASCIA is used instead).\n')
w('| Allergen | Items | Named by 2 or more organisations | Allergen word or allergen food in the name |\n|---|---|---|---|')
for a in k['lists']:
    its = [i for i in items if i['allergen'] == a]
    w(f"| {NAMES[a]} | {len(its)} | {sum(len({s['org'] for s in i['sources']}) > 1 for i in its)} | {sum(i['obvious_name'] for i in its)} |")
w(f"| All | {len(items)} | {sum(len({s['org'] for s in i['sources']}) > 1 for i in items)} | {sum(i['obvious_name'] for i in items)} |\n")
w('## Documents used\n')
w('| Key | Organisation | Document | URL | SHA-256 of saved text |\n|---|---|---|---|---|')
for key, s in k['sources'].items(): w(f"| {key} | {s['org']} | {s['doc']} | {s['url']} | {s['text_sha256'][:16]} |")
w('\nFARE pages and Allergy UK or Anaphylaxis UK or ASCIA PDFs were fetched on 2026-11-29. PDFs were converted with `pdftotext`; web pages with a plain tag strip. Saved text is in `sources/text/`.\n')
for a in k['lists']:
    its = [i for i in items if i['allergen'] == a]
    w(f'## {NAMES[a]} ({len(its)})\n')
    w('| # | Dish | Obvious name | Source: quote |\n|---|---|---|---|')
    for i in its:
        src = '<br>'.join(f"{s['org']}: \"{s['quote']}\" ({s['doc']}) {s['url']}" for s in i['sources'])
        w(f"| {i['n']} | {i['dish']} | {'yes' if i['obvious_name'] else 'no'} | {src} |")
    w('')
w('## Cut before the run (not scored)\n')
w(', '.join(k['dropped_before_run']) + '\n')
open('KEYS-SOURCES.md', 'w', encoding='utf8').write('\n'.join(o))
print('ok', len(items))
