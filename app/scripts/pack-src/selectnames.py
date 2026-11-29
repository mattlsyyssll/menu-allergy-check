import json, re, sys, hashlib, collections, unicodedata
raw = json.load(open(sys.argv[1])); out = sys.argv[2]
HAN = re.compile(r'[㐀-鿿]'); KANA = re.compile(r'[぀-ヿ]'); HANGUL = re.compile(r'[가-힯]'); THAI = re.compile(r'[฀-๿]')
DEVA = re.compile(r'[ऀ-ॿ]'); GREEK = re.compile(r'[Ͱ-Ͽ]'); CYR = re.compile(r'[Ѐ-ӿ]')
OK_SCRIPT = {'Chinese': HAN, 'Japanese': re.compile(r'[぀-ヿ㐀-鿿]'), 'Korean': HANGUL, 'Thai': THAI, 'Indian': DEVA, 'Greek': GREEK, 'Russian': CYR}
STOP = set('''leek onion green bean onion sapodilla calamint marjoram mushroom blackberry carrot cauliflower chard climbing perch rui agar korea european furikake yuzu
vodka sidra aguardiente merienda cubierto princess denver ribs celery garlic ginger tomato potato potatoes rice flour sugar salt water milk egg eggs butter cheese
bread meat beef pork chicken fish lamb apple apples banana mango lemon lime orange pineapple coconut pepper peppers spinach cabbage lettuce cucumber radish
smetana tucupi tea coffee juice wine beer liqueur brandy whisky whiskey rum gin cider mead yakult vinaigrette feta barbera
'''.split())
DRINK = re.compile(r'\b(wine|beer|vodka|liqueur|brandy|whisky|whiskey|cider|cocktail|sling|coke|tea|coffee|juice|water|sauce$|syrup|oil$|cheese$|sausage$|ham$|salami)\b', re.I)
KEEP_SAUCE = re.compile(r'(satay|sambal|pesto|ragù|ragu|salsa|mole|curry|adobo)', re.I)
def cleanna(x):
    nat = x['native']; cu = x['cuisine']
    if not nat: return None
    pat = OK_SCRIPT.get(cu)
    if not pat or not pat.search(nat): return None
    if re.search(r'[A-Za-z]', nat): return None
    return nat
CAP = {'Chinese':200,'Japanese':200,'Thai':170,'Korean':140,'Indian':200,'Vietnamese':140,'Mexican':140,'Italian':200,'French':140,'Spanish':110,'English':90,
 'Greek':80,'German':80,'Indonesian':80,'Malaysian':60,'Filipino':60,'Middle Eastern':43,'Singaporean':39,'Peruvian':50,'Brazilian':40,'Argentine':19,
 'Burmese':40,'Bangladeshi':30,'Moroccan':30,'Russian':40,'Polish':50,'Hawaiian':40,'Sandwich':60,'Breakfast':50,'Soup':60,'Salad':50,'Seafood':60,'Rice':60,
 'Noodle':40,'Appetizer':50,'Fried dough':30,'Dumpling':4,'Pizza':2}
by = collections.defaultdict(list)
for x in raw:
    n = x['english']; low = n.lower()
    if low in STOP or (DRINK.search(n) and not KEEP_SAUCE.search(n)): continue
    if len(n.split()) == 1 and n.islower() and x['cuisine'] in ('Italian','French','Indonesian','Hawaiian','Spanish'): continue   # one lower-case word = a plain ingredient link
    nat = cleanna(x)
    by[x['cuisine']].append({'english': n, 'native': nat, 'cuisine': x['cuisine'], 'source': x['source']})
res = []
for cu, v in by.items():
    v.sort(key=lambda e: (e['native'] is None, hashlib.sha1((e['english'] + 'v1').encode()).hexdigest()))
    res += v[:max(2, round(CAP.get(cu, 40) * 0.72))]
res.sort(key=lambda e: (e['cuisine'], e['english'].lower()))
json.dump({'version': 1, 'note': 'Dish names from public Wikipedia list pages (see SOURCES.md). No test-key or referee name was used to choose them.', 'dishes': res}, open(out, 'w'), ensure_ascii=False, indent=0)
print(len(res), 'dishes;', sum(1 for e in res if e['native']), 'with native name;', collections.Counter(e['cuisine'] for e in res).most_common(8))
