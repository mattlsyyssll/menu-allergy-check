"""Cross-check the chart reading: for each dish the key holds, count the solid circles on the dish's own text line in `pdftotext -layout` output
(an independent line grouping) and compare with the circles the key reader attributed to that row (mapped columns plus the columns that are not allergens of the app).
Usage: python3 -I tools/audit_charts.py SRC_DIR   Prints per chart: dishes found in the text, exact matches, mismatches."""
import json, re, subprocess, sys, os
src = sys.argv[1]; ref = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ref, 'tools'))
import importlib.util
spec = importlib.util.spec_from_file_location('bc', os.path.join(ref, 'tools', 'build_charts.py')); bc = importlib.util.module_from_spec(spec); spec.loader.exec_module(bc)
def layout(pdf): return subprocess.run(['pdftotext', '-layout', os.path.join(src, pdf), '-'], capture_output=True, text=True, errors='ignore').stdout.split('\n')
def total_marks(pdf, name_max, sym='●', xmin=0):
    """all circle words per row (any column), keyed by the row's name"""
    out = {}
    for ws in bc.bbox(os.path.join(src, pdf)):
        for y, rw in bc.cluster_rows([w for w in ws if w[1] > 20], tol=4):
            nm = ''.join(w[4] for w in sorted(rw, key=lambda w: w[0]) if w[2] <= name_max and w[4] not in '●▲△▽－◇')
            out.setdefault(nm, []).append(sum(1 for w in rw if w[4] == sym and w[0] > xmin))
    return out
for chart, pdf, name_max, xmin in (('kura-sushi-zh-hant', 'kura_zhb.pdf', 600, 600), ('mos-burger-tw-2016', 'mostw.pdf', 140, 170)):
    keyd = json.load(open(os.path.join(ref, 'charts', chart + '.json'), encoding='utf8'))['dishes']
    lines = layout(pdf); tm = total_marks(pdf, name_max, xmin=xmin)
    found = ok = bad = 0; ex = []
    for d in keyd:
        nm = d['name']
        ls = [l for l in lines if re.sub(r'\s+', '', l).startswith(nm) and l.count('●') + l.count('△') + l.count('▽') + l.count('－') + l.count('▲') > 0]
        if not ls: continue
        found += 1
        n_text = ls[0].count('●')
        n_bbox = (tm.get(nm) or [None])[0]
        if n_bbox == n_text: ok += 1
        else: bad += 1; ex.append((nm, n_text, n_bbox))
    print(chart, 'dishes', len(keyd), 'found in layout text', found, 'same circle count', ok, 'different', bad, ex[:5])
