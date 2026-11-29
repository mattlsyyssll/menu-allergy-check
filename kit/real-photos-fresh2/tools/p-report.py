# OR18: after the set 3 runs: P-RESULT.md and FINAL-LINE-OR18.txt in P/runs (or $PRUNS). Reads score-P.json (v2-score.py P), v1-P.json, img1-P.json.
import json, os
K = '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/'
PR = os.environ.get('PRUNS', K + 'real-photos-fresh3/runs/')
keys = json.load(open(K + 'real-photos-fresh3/keys.json'))['menus']
sc = json.load(open(PR + 'score-P.json'))
def cost(u): return (u.get('promptTokenCount', 0) * 0.30 + (u.get('candidatesTokenCount', 0) + u.get('thoughtsTokenCount', 0)) * 2.50) / 1e6
v1 = json.load(open(PR + 'v1-P.json')); im = json.load(open(PR + 'img1-P.json'))
c1 = sum(cost(x['usage']) for x in v1.values()) / max(len(v1), 1); c2 = c1 + sum(cost(x['usage']) for x in im.values()) / max(len(im), 1)
s1 = sum(x['ms'] for x in v1.values()) / max(len(v1), 1) / 1000; s2 = s1 + sum(x['ms'] for x in im.values()) / max(len(im), 1) / 1000
def tot(name): t = sc[name]['tot']; return t['tolerant'], t['strict'], t['total']
rows = {}
for lab, name in [('v1 raw', 'v1orig__raw'), ('v1 local', 'v1orig__local'), ('v1 raw+strip', 'v1orig__strip'), ('v1 local+strip', 'v1orig__localstrip'), ('v2 merged, no de-dup', 'v1orig_img1__raw'), ('v2 local', 'v1orig_img1__local'), ('v2 raw+strip', 'v1orig_img1__strip'), ('v2 local+strip', 'v1orig_img1__localstrip')]:
    rows[lab] = tot(name)
L = ['# Set P (fresh3): one run of v1 and one run of v2 on the frozen keys', '', f'Keys hashed before any read (KEYS-HASHES.txt); v2 fixed in V2-CHOICE.md (hashed in V2-CHOICE-HASH.txt) before any lite read of P. {sum(r[2] for r in [rows["v1 raw"]])} certain dishes.', '', '| Route (scoring) | tolerant | strict | US$/menu | s/menu (sequential) |', '|---|---|---|---|---|']
for lab, (t, s, n) in rows.items():
    two = lab.startswith('v2'); L.append(f'| {lab} | {t}/{n} = {100*t/n:.1f}% | {s}/{n} = {100*s/n:.1f}% | {c2 if two else c1:.4f} | {s2 if two else s1:.1f} |')
L += ['', '"local" = the read passes through the app\'s own localClean (as in the app); "raw" = names as returned; "strip" = the general suffix rule of V2-CHOICE.md (not part of the claim). v2 = v1 read + image-only read, merged.', '', '## Per photo (local scoring)', '', '| Photo | Language | Certain | v1 tolerant | v2 tolerant |', '|---|---|---|---|---|']
a = {r['id']: r for r in sc['v1orig__local']['rates']}; b = {r['id']: r for r in sc['v1orig_img1__local']['rates']}
for i in keys: L.append(f"| {i} | {keys[i]['language']} | {a[i]['total']} | {a[i]['tolerant']} | {b[i]['tolerant']} |")
t2, s2_, n2 = rows['v2 local']; t1, _, _ = rows['v1 local']
claim = t2 / n2 >= 0.90
L += ['', f'v2 local on P: {100*t2/n2:.1f}% -> claim 90%+: {"yes" if claim else "no"}.']
open(PR + 'P-RESULT.md', 'w').write('\n'.join(L))
fl = f"OR18: flash plan 16 calls, restarted y; v2 v1 read + image-only read merged; R/F/G v1 208/251=82.9% 409/435=94.0% 215/252=85.3% v2 221/251=88.0% 415/435=95.4% 224/252=88.9% (app scoring); set 3 {n2} dishes, hashed before y v1 {100*t1/n2:.1f}% v2 {100*t2/n2:.1f}%; cost v2 US${c2:.4f}/menu; claim 90%+ {'y' if claim else 'n'}; tests TESTS"
open(PR + 'FINAL-LINE-OR18.txt', 'w').write(fl + '\n'); print('\n'.join(L)); print(fl)
