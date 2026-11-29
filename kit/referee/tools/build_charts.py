"""Build the referee dish lists from five published allergen charts (Python 3, poppler `pdftotext` needed).
Usage: python3 -I tools/build_charts.py SRC_DIR OUT_DIR
SRC_DIR holds the downloaded files named in sources/SOURCES.json (zizzi.html, kura_zhb.pdf, mosjp.pdf, wahaca.pdf).
Writes OUT_DIR/<chart>.json: {chart, language, cuisine, cats_full, cats_positive_only, dishes:[{name, english?, cats:[app category ids], detail:[chart labels]}]}.
A dish "contains" a category only where the chart marks the allergen as an ingredient (Kura/Mos: the ingredient mark; Wahaca: a dot, black or pink;
Zizzi: the allergen list). Cross-contact marks (triangles, shared fryer, may contain) are NOT counted as contains.
"""
import json, re, subprocess, sys, os, hashlib

def bbox(pdf):
    out = subprocess.run(['pdftotext', '-bbox', pdf, '-'], capture_output=True, text=True, errors='ignore').stdout
    pages = []
    for p in out.split('<page ')[1:]:
        pages.append([(float(a), float(b), float(c), float(d), w.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"').replace('&#39;', "'"))
                      for a, b, c, d, w in re.findall(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)</word>', p)])
    return pages

def cluster_rows(ws, tol=3):
    rows = []
    for w in sorted(ws, key=lambda w: (w[1], w[0])):
        if rows and abs(rows[-1][0] - w[1]) <= tol: rows[-1][1].append(w)
        else: rows.append([w[1], [w]])
    return rows

# ---------- Zizzi (the page embeds its menu as data) ----------
def zizzi(src):
    t = open(os.path.join(src, 'zizzi.html'), encoding='utf8', errors='ignore').read()
    s = ''.join(json.loads('"' + m + '"') for m in re.findall(r'self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)', t))
    i = s.find('"menuSections":')
    arr, _ = json.JSONDecoder().raw_decode(s[i + len('"menuSections":'):])
    items = []
    def walk(sec, path):
        for it in sec.get('items', []): items.append((path + [sec['title']], it))
        for c in sec.get('children', []): walk(c, path + [sec['title']])
    for sec in arr: walk(sec, [])
    out, seen = [], set()
    for path, it in items:
        if path[0] in ('Drinks',) or (path[0] == 'Bambini' and 'Drinks' in path): continue
        if path[0].startswith('Non-Gluten'): continue  # duplicates of other dishes with the gluten removed
        name = it['name'].strip()
        if name.lower() in seen: continue
        seen.add(name.lower())
        keys = it.get('dietary', {}).get('allergens', [])
        cats = set()
        for k in keys:
            if k.startswith('cereals_containing_gluten'): cats.add('wheat')
            elif k == 'milk': cats.add('milk')
            elif k == 'egg': cats.add('egg')
            elif k == 'soya': cats.add('soy')
            elif k == 'fish': cats.add('fish')
            elif k == 'crustaceans': cats.add('crustacean')
            elif k == 'molluscs': cats.add('mollusc')
            elif k in ('peanuts', 'peanut'): cats.add('peanut')
            elif k.startswith('tree_nut') or k in ('nuts',): cats.add('tree_nut')
            elif k.startswith('sesame'): cats.add('sesame')
            elif k == 'celery': cats.add('celery')
            elif k == 'mustard': cats.add('mustard')
            elif k == 'sulphites': cats.add('sulphites')
            elif k == 'lupin': cats.add('lupin')
        out.append({'name': name, 'section': ' > '.join(path), 'cats': sorted(cats), 'detail': keys})
    return {'chart': 'zizzi-uk', 'language': 'en', 'cuisine': 'Italian (UK chain)', 'dishes': out,
            'cats_full': ['peanut', 'tree_nut', 'milk', 'egg', 'wheat', 'soy', 'fish', 'crustacean', 'mollusc', 'sesame'], 'cats_positive_only': []}

# ---------- Kura Sushi, Traditional Chinese chart ----------
KURA = {'蛋': 'egg', '小麥': 'wheat', '乳成分': 'milk', '花生': 'peanut', '蕎麥': 'buckwheat', '鮮蝦': 'crustacean', '蟹': 'crustacean', '胡桃': 'tree_nut',
        '魷魚': 'mollusc', '鮭魚卵': 'fish', '鮭魚': 'fish', '鯖魚': 'fish', '大豆': 'soy', '芝麻': 'sesame', '鮑魚': 'mollusc', '腰果': 'tree_nut',
        '奇異果': 'kiwi', '香蕉': 'banana', '桃': 'peach'}
def kura(src):
    out, seen = [], set()
    for pi, ws in enumerate(bbox(os.path.join(src, 'kura_zhb.pdf'))):
        ticks = [w for w in ws if w[4] in '●▲']
        if not ticks or pi == 4: continue  # page 5 = sauces, condiments and add-ons: not dishes
        fy = min(t[1] for t in ticks)
        hd = [w for w in ws if len(w[4]) == 1 and w[4] not in '●▲' and fy - 90 < w[1] < fy - 4]
        cols = []
        for w in sorted(hd, key=lambda w: (w[0] + w[2]) / 2):
            xc = (w[0] + w[2]) / 2
            if cols and abs(cols[-1]['x'] - xc) <= 3: cols[-1]['c'].append(w)
            else: cols.append({'x': xc, 'c': [w]})
        heads = [{'x': c['x'], 'label': ''.join(ch[4] for ch in sorted(c['c'], key=lambda w: w[1]))} for c in cols]
        for y, rw in cluster_rows([w for w in ws if w[1] >= fy - 6]):
            name = ''.join(w[4] for w in sorted(rw, key=lambda w: w[0]) if w[2] <= 600 and w[4] not in '●▲')
            has_num = any(re.fullmatch(r'[\d,.]+', w[4]) and w[0] > 595 for w in rw)
            if not name or not has_num or name.startswith('※'): continue
            det, cats = [], set()
            for w in rw:
                if w[4] == '●':
                    xc = (w[0] + w[2]) / 2
                    h = min(heads, key=lambda h: abs(h['x'] - xc))
                    if h['label'] in KURA: det.append(h['label']); cats.add(KURA[h['label']])
            if name in seen: continue
            seen.add(name)
            out.append({'name': name, 'cats': sorted(cats), 'detail': det})
    return {'chart': 'kura-sushi-zh-hant', 'language': 'zh-Hant', 'cuisine': 'Japanese (conveyor sushi chain, Chinese-language chart)', 'dishes': out,
            'cats_full': ['peanut', 'milk', 'egg', 'wheat', 'soy', 'sesame', 'crustacean'], 'cats_positive_only': ['tree_nut', 'fish', 'mollusc']}

# ---------- MOS Burger Japan (bilingual names) ----------
MOS_COLS = [('卵', 378, 'egg'), ('乳', 409, 'milk'), ('小麦', 440, 'wheat'), ('えび', 472, 'crustacean'), ('かに', 503, 'crustacean'), ('そば', 534, 'buckwheat'),
            ('落花生', 565, 'peanut'), ('くるみ', 596, 'tree_nut'), ('アーモンド', 628, 'tree_nut'), ('あわび', 659, 'mollusc'), ('いか', 690, 'mollusc'),
            ('いくら', 721, 'fish'), ('オレンジ', 752, None), ('カシューナッツ', 784, 'tree_nut'), ('キウイ', 815, 'kiwi'), ('牛肉', 846, None), ('ごま', 877, 'sesame'),
            ('さけ', 908, 'fish'), ('さば', 940, 'fish'), ('大豆', 971, 'soy'), ('鶏肉', 1002, None), ('バナナ', 1033, 'banana'), ('豚肉', 1064, None),
            ('マカダミアナッツ', 1096, 'tree_nut'), ('もも', 1127, 'peach'), ('やまいも', 1158, None), ('りんご', 1189, None), ('ゼラチン', 1220, None), ('魚介類', 1252, 'fish')]
def mos(src):
    out, seen = [], set()
    for pi, ws in enumerate(bbox(os.path.join(src, 'mosjp.pdf'))):
        sy = [w for w in ws if w[4] in '●△－◇▽' and w[1] > 500 - 0 and w[0] > 370]
        for y, rw in cluster_rows([w for w in ws if w[1] > 140], tol=4):
            sym = [w for w in rw if w[4] in '●△－◇▽' and w[0] > 370]
            if len(sym) < 25: continue
            nm = ' '.join(w[4] for w in sorted(rw, key=lambda w: w[0]) if w[2] < 372).strip()
            if not nm: continue
            det, cats = [], set()
            for w in sym:
                if w[4] != '●': continue
                xc = (w[0] + w[2]) / 2
                lab, x, cat = min(MOS_COLS, key=lambda c: abs(c[1] + 5.5 - xc))
                det.append(lab)
                if cat: cats.add(cat)
            ja, _, en = nm.partition('／')
            ja, en = ja.strip(), en.strip()
            key = ja
            if key in seen: continue
            seen.add(key)
            d = {'name': ja, 'cats': sorted(cats), 'detail': det}
            if en: d['english'] = en
            out.append(d)
    return {'chart': 'mos-burger-jp', 'language': 'ja', 'cuisine': 'American-style burgers (Japanese chain, bilingual chart)', 'dishes': out,
            'cats_full': ['peanut', 'tree_nut', 'milk', 'egg', 'wheat', 'soy', 'sesame', 'crustacean'], 'cats_positive_only': ['fish', 'mollusc']}

# ---------- Wahaca UK (Mexican), summer 2026 front-of-house guide ----------
WAH_COLS = {'CRUSTACEANS': 'crustacean', 'EGGS': 'egg', 'FISH': 'fish', 'LUPIN': 'lupin', 'MILK': 'milk', 'MOLLUSCS': 'mollusc', 'MUSTARD': 'mustard', 'NUTS': 'tree_nut',
            'PEANUTS': 'peanut', 'SESAME': 'sesame', 'SOYA': 'soy', 'SULPHITES': 'sulphites', 'GLUTEN': 'wheat', 'CELERY': 'celery'}
def wahaca(src):
    out, seen = [], set()
    for pi, ws in enumerate(bbox(os.path.join(src, 'wahaca.pdf'))):
        heads = [((w[0] + w[2]) / 2, w[4]) for w in ws if w[4] in WAH_COLS and (w[3] - w[1]) > 14 and (w[2] - w[0]) < 14]
        if not heads: continue
        top = max(w[3] for w in ws if w[4] in WAH_COLS and (w[3] - w[1]) > 14 and (w[2] - w[0]) < 14)
        marks = [w for w in ws if w[1] > top and (w[4].startswith('\u25cf') or w[4] == '\u2713' or (re.fullmatch(r'\d{4}', w[4]) and w[0] < 40))]
        if not marks: continue
        # one centre per dish row: marks (ticks, dots, plu numbers) that share a vertical centre
        ys = sorted((w[1] + w[3]) / 2 for w in marks)
        centres = []
        for y in ys:
            if centres and y - centres[-1][-1] <= 6: centres[-1].append(y)
            else: centres.append([y])
        centres = [sum(c) / len(c) for c in centres]
        blocks = [{'y': c, 'name': [], 'det': set()} for c in centres]
        for w in ws:
            if w[1] <= top: continue
            yc = (w[1] + w[3]) / 2
            b = min(blocks, key=lambda b: abs(b['y'] - yc))
            if w[4].startswith('\u25cf') and w[0] > 295:
                xc = (w[0] + w[2]) / 2
                hx, hl = min(heads, key=lambda h: abs(h[0] - xc))
                if abs(hx - xc) <= 8: b['det'].add(hl)
            elif 40 < w[0] < 240 and w[4] not in ('*', '\u2713') and not re.fullmatch(r'[A-Z&/ ]{5,}', w[4]) and abs(b['y'] - yc) < 24:
                b['name'].append(w)
        for b in blocks:
            nm = ' '.join(w[4] for w in sorted(b['name'], key=lambda w: (round(w[1] / 6), w[0]))).strip()
            nm = re.sub(r'\s+', ' ', nm).replace('&apos;', "'")
            if not nm or nm.lower() in seen: continue
            seen.add(nm.lower())
            det = sorted(b['det'])
            out.append({'name': nm, 'cats': sorted({WAH_COLS[d] for d in det}), 'detail': det})
    return {'chart': 'wahaca-uk', 'language': 'en', 'cuisine': 'Mexican (UK chain)', 'dishes': out,
            'cats_full': ['peanut', 'tree_nut', 'milk', 'egg', 'wheat', 'soy', 'fish', 'crustacean', 'mollusc', 'sesame'], 'cats_positive_only': []}

# ---------- MOS Burger Taiwan (Traditional Chinese), document dated 2016-07-29 ----------
MOSTW = [('蝦', 178, 'crustacean'), ('蟹', 201, 'crustacean'), ('芒果', 225, None), ('花生', 248, 'peanut'), ('牛奶', 272, 'milk'), ('蛋', 295, 'egg'), ('魚', 319, 'fish'),
         ('頭足類', 342, 'mollusc'), ('螺貝類', 366, 'mollusc'), ('堅果', 389, 'tree_nut'), ('含麩質穀類', 413, 'wheat'), ('大豆', 436, 'soy'), ('酒類', 460, None),
         ('奇異果', 484, 'kiwi'), ('柑橘類', 507, None), ('香蕉', 531, 'banana')]
def mostw(src):
    out, seen = [], set()
    for pi, ws in enumerate(bbox(os.path.join(src, 'mostw.pdf'))):
        for y, rw in cluster_rows([w for w in ws if w[1] > 25], tol=4):
            sym = [w for w in rw if w[4] and all(ch in '●△▽－' for ch in w[4]) and w[0] > 170]
            if len(sym) < 16: continue
            nm = ''.join(w[4] for w in sorted(rw, key=lambda w: w[0]) if 45 < w[0] < 140 and w[4] not in ('常態', '期限限定', '季節限定', '限定'))
            if not nm or nm in seen: continue
            seen.add(nm)
            det, cats = [], set()
            for w in sym:
                if '●' not in w[4]: continue
                xc = (w[0] + w[2]) / 2
                lab, x, cat = min(MOSTW, key=lambda c: abs(c[1] - xc))
                det.append(lab)
                if cat: cats.add(cat)
            out.append({'name': nm, 'cats': sorted(cats), 'detail': det})
    return {'chart': 'mos-burger-tw-2016', 'language': 'zh-Hant', 'cuisine': 'American-style burgers (Taiwan chain, 2016 chart)', 'dishes': out,
            'cats_full': ['peanut', 'tree_nut', 'milk', 'egg', 'wheat', 'soy', 'fish', 'crustacean', 'mollusc'], 'cats_positive_only': []}

if __name__ == '__main__':
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    for fn in (zizzi, kura, mos, mostw, wahaca):
        d = fn(src)
        json.dump(d, open(os.path.join(out, d['chart'] + '.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        print(d['chart'], len(d['dishes']))
