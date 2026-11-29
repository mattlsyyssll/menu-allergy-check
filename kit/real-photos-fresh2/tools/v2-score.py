# OR18: score candidate combinations on the three used sets (R dev, F reconciled keys, G) and pool. usage: python3 -I v2-score.py [P]  (P = also score set 3 for the chosen candidates given via env CAND)
import json, os, subprocess, sys, re
K = '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/'
O = K + 'real-photos-fresh2/tools/v2runs/'
APP = K + '../app'
orig = {'R': K + 'real-photos-fresh/runs/l5-dev.json', 'F': K + 'real-photos-fresh/runs/lite-fresh.json', 'G': K + 'real-photos-fresh2/runs/lite-fresh2.json'}
setname = {'R': 'dev', 'F': 'fresh', 'G': 'fresh2', 'P': 'fresh3'}
PR = os.environ.get('PRUNS', K + 'real-photos-fresh3/runs/')
def f(name, s):
    if s == 'P': return PR + f"{'v1' if name == 'v1orig' else name}-P.json"
    return orig[s] if name == 'v1orig' else O + f'{name}-{s}.json'
# candidate = list of read files merged in order
CANDS = {
 'v1orig': ['v1orig'], 'v1rerun': ['v1'], 'p1': ['p1'], 'img1': ['img1'], 'ocr1': ['ocr1'], 'half1': ['half1'],
 'p1+img1': ['p1', 'img1'], 'p1+ocr1': ['p1', 'ocr1'], 'p1+img1+ocr1': ['p1', 'img1', 'ocr1'],
 'v1orig+img1': ['v1orig', 'img1'], 'v1orig+ocr1': ['v1orig', 'ocr1'],
 'half1+p1': ['half1', 'p1'], 'half1+p1+ocr1': ['half1', 'p1', 'ocr1'], 'half1+p1+img1': ['half1', 'p1', 'img1'],
}
if os.environ.get('CAND'): CANDS = {c: CANDS[c] if c in CANDS else c.split('+') for c in os.environ['CAND'].split(',')}
sets = ['P'] if len(sys.argv) > 1 and sys.argv[1] == 'P' else ['R', 'F', 'G']
MODES = ['', 'dedup', 'dedupstrip', 'strip', 'local', 'localstrip']
def cost(u):
    return (u.get('promptTokenCount', 0) * 0.30 + (u.get('candidatesTokenCount', 0) + u.get('thoughtsTokenCount', 0)) * 2.50) / 1e6
res = {}
for s in sets:
    specs = []; ok = {}
    for c, parts in CANDS.items():
        fs_ = [f(p, s) for p in parts]
        if not all(os.path.exists(x) for x in fs_): continue
        ok[c] = fs_
        for m in MODES: specs.append(f"{c.replace('+','_')}__{m or 'raw'}={'+'.join(fs_)}={setname[s]}={m}")
    out = (PR if s == 'P' else O) + f'score-{s}.json'
    env = dict(os.environ, PV_FILES=','.join(specs), PV_OUT=out, PATH='/Users/matthewlee/.nvm/versions/node/v22.23.4/bin:' + os.environ['PATH'])
    r = subprocess.run(['npx', 'vitest', 'run', '--config', '../kit/real-photos-fresh/tools/vitest2.config.ts', 'score2'], cwd=APP, env=env, capture_output=True, text=True)
    if not os.path.exists(out): print(r.stdout[-1500:], r.stderr[-1500:]); continue
    d = json.load(open(out))
    for c, fs_ in ok.items():
        cs = 0; n = 0; ms = 0
        for x in fs_:
            j = json.load(open(x)); cs += sum(cost(v.get('usage', {})) for v in j.values()); ms += sum(v.get('ms', 0) for v in j.values()); n = len(j)
        for m in MODES:
            t = d[f"{c.replace('+','_')}__{m or 'raw'}"]
            res.setdefault((c, m or 'raw'), {})[s] = dict(tol=t['tot']['tolerant'], strict=t['tot']['strict'], total=t['tot']['total'], cost=cs / max(n, 1), s=ms / max(n, 1) / 1000, perphoto=sum(r['tolerant'] / max(r['total'], 1) for r in t['rates']) / len(t['rates']))
print('| candidate | mode | ' + ' | '.join(f'{s} tol' for s in sets) + ' | pooled tol | pooled strict | per-photo avg | US$/menu | s/menu |'); print('|---|---|' + '---|' * (len(sets) + 5))
for (c, m), v in res.items():
    if len(v) < len(sets): continue
    T = sum(x['tol'] for x in v.values()); N = sum(x['total'] for x in v.values()); S = sum(x['strict'] for x in v.values())
    n_ph = {'R': 14, 'F': 12, 'G': 12, 'P': 12}; ph = sum(v[s]['perphoto'] * n_ph[s] for s in sets) / sum(n_ph[s] for s in sets)
    cst = sum(v[s]['cost'] * n_ph[s] for s in sets) / sum(n_ph[s] for s in sets); sec = sum(v[s]['s'] * n_ph[s] for s in sets) / sum(n_ph[s] for s in sets)
    print(f'| {c} | {m} | ' + ' | '.join(f"{v[s]['tol']}/{v[s]['total']} {100*v[s]['tol']/v[s]['total']:.1f}%" for s in sets) + f' | {T}/{N} {100*T/N:.1f}% | {S}/{N} {100*S/N:.1f}% | {100*ph:.1f}% | {cst:.4f} | {sec:.1f} |')
json.dump({f'{c}|{m}': v for (c, m), v in res.items()}, open((PR + 'results-P.json') if sets == ['P'] else (O + 'results.json'), 'w'), indent=1)
