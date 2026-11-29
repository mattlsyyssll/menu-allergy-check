import re, os, json, sys, unicodedata, collections
W = sys.argv[1]
CUIS = {
 'List_of_Chinese_dishes':'Chinese','List_of_Chinese_desserts':'Chinese','Dim_sum':'Chinese',
 'List_of_Japanese_dishes':'Japanese','List_of_Japanese_desserts_and_sweets':'Japanese',
 'List_of_Thai_dishes':'Thai','List_of_Thai_desserts_and_snacks':'Thai',
 'List_of_Italian_foods_and_drinks':'Italian','List_of_Italian_desserts_and_pastries':'Italian','List_of_pasta':'Italian',
 'List_of_French_dishes':'French','List_of_French_desserts':'French',
 'List_of_Spanish_dishes':'Spanish','List_of_Spanish_desserts':'Spanish','List_of_tapas':'Spanish',
 'List_of_Korean_dishes':'Korean','List_of_Korean_desserts':'Korean',
 'List_of_Indian_dishes':'Indian','List_of_Indian_sweets_and_desserts':'Indian',
 'List_of_Vietnamese_dishes':'Vietnamese','List_of_Mexican_dishes':'Mexican',
 'List_of_English_dishes':'English','List_of_Greek_dishes':'Greek','List_of_German_dishes':'German',
 'List_of_Indonesian_dishes':'Indonesian','List_of_Malaysian_dishes':'Malaysian','List_of_Singaporean_dishes':'Singaporean',
 'List_of_Middle_Eastern_dishes':'Middle Eastern','List_of_Philippine_dishes':'Filipino',
 'List_of_Brazilian_dishes':'Brazilian','List_of_Peruvian_dishes':'Peruvian','List_of_Russian_dishes':'Russian',
 'List_of_Polish_dishes':'Polish','List_of_Moroccan_dishes':'Moroccan','List_of_Argentine_dishes':'Argentine',
 'List_of_Burmese_dishes':'Burmese','List_of_Bangladeshi_dishes':'Bangladeshi','List_of_Hawaiian_dishes':'Hawaiian',
 'List_of_sandwiches':'Sandwich','List_of_breakfast_foods':'Breakfast','List_of_soups':'Soup','List_of_salads':'Salad',
 'List_of_noodle_dishes':'Noodle','List_of_dumplings':'Dumpling','List_of_rice_dishes':'Rice','List_of_seafood_dishes':'Seafood',
 'List_of_pizza_varieties_by_country':'Pizza','List_of_fried_dough_foods':'Fried dough',"List_of_hors_d'oeuvre":'Appetizer',
}
NATIVE = re.compile(r'[぀-ヿ㐀-鿿가-힯฀-๿ऀ-ॿ؀-ۿЀ-ӿͰ-Ͽ]+(?:[぀-ヿ㐀-鿿가-힯฀-๿ऀ-ॿ؀-ۿЀ-ӿͰ-Ͽ・ー]|\s(?=[぀-ヿ㐀-鿿가-힯฀-๿ऀ-ॿ؀-ۿЀ-ӿͰ-Ͽ]))*')
LINK = re.compile(r'\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]')
BAD = re.compile(r'^(?:list of|category:|file:|image:|template:|wikipedia:|help:|portal:)|cuisine$|^cuisine of|restaurant|^history of|food$|^drink|^beverage|\bchain\b|\bculture\b', re.I)
def clean(s):
    s = re.sub(r'\{\{[^{}]*\}\}', '', s); s = re.sub(r"'''?", '', s); s = re.sub(r'<[^>]+>', '', s)
    s = re.sub(r'\s*\([^)]*\)\s*', ' ', s).strip(' ,;:-–—')
    return re.sub(r'\s+', ' ', s)
def first_link(text):
    for m in LINK.finditer(text):
        tgt, disp = m.group(1).strip(), (m.group(2) or '').strip()
        if ':' in tgt: continue
        name = clean(disp or tgt)
        if name and not BAD.search(name) and 2 <= len(name) <= 48 and len(name.split()) <= 6: return name, tgt
    return None
def native_of(text):
    t = re.sub(r'\[\[[^\]]*\]\]', ' ', text)
    t = re.sub(r'\{\{(?:lang|nihongo|zh|ja|ko|th|hi|transl|cjk)[^{}]*\}\}', lambda m: m.group(0), t)
    for m in NATIVE.finditer(t):
        n = m.group(0).strip()
        if 1 <= len(n) <= 24: return n
    return None
out = collections.OrderedDict()
def add(name, native, cuis, src):
    key = re.sub(r'[^a-z0-9]+', '', unicodedata.normalize('NFKD', name).lower())
    if len(key) < 3: return
    if key in out: 
        if native and not out[key].get('native'): out[key]['native'] = native
        return
    out[key] = {'english': name, 'native': native, 'cuisine': cuis, 'source': src}
for fn in sorted(os.listdir(W)):
    base = fn[:-5]
    if base not in CUIS: continue
    cuis = CUIS[base]; txt = open(os.path.join(W, fn), encoding='utf8').read()
    n0 = len(out); src = 'en.wikipedia.org/wiki/' + base
    row = []
    lines = txt.split('\n')
    def flush():
        if not row: return
        joined = ' '.join(row); cell = row[0]
        fl = first_link(cell) or first_link(joined)
        # first cell may be the native/transliteration only; use first link anywhere
        if fl: add(fl[0], native_of(joined), cuis, src)
        row.clear()
    inline_table = False
    for ln in lines:
        s = ln.strip()
        if s.startswith('{|'): inline_table = True; row.clear(); continue
        if s.startswith('|}'): flush(); inline_table = False; continue
        if inline_table:
            if s.startswith('|-'): flush(); continue
            if s.startswith('!'): continue
            if s.startswith('|'): row.append(s.lstrip('|')); continue
            if row: row.append(s)
            continue
        m = re.match(r'^\*+\s*(.*)', s)
        if m and not s.startswith('**') or (m and s.startswith('**')):
            body = m.group(1)
            fl = first_link(body)
            if fl:
                # take the native script only from the first line item itself
                add(fl[0], native_of(body), cuis, src)
    print(f'{base}: +{len(out)-n0}', file=sys.stderr)
json.dump(list(out.values()), open(sys.argv[2], 'w'), ensure_ascii=False, indent=0)
print(len(out), 'dishes;', sum(1 for v in out.values() if v['native']), 'with native name', file=sys.stderr)
