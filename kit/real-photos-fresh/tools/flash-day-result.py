# OR18: after flash-day.sh: flash vs lite on G01-G12 (frozen keys) and on F02 F06 F09 F12 (keys-reconciled). Writes runs/FLASH-DAY2-RESULT.md.
import json
K = '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/'
def load(p):
    try: return json.load(open(p))
    except Exception: return {}
def cost(u, m):
    pi, po = (0.30, 2.50) if m == 'lite' else (1.50, 9.0)
    return (u.get('promptTokenCount', 0) * pi + (u.get('candidatesTokenCount', 0) + u.get('thoughtsTokenCount', 0)) * po) / 1e6
out = ['# OR18 flash day result (2026-11-28)', '']
for label, sflash, slite, fl in [('Set 2 G01-G12, frozen keys', 'real-photos-fresh2/runs/score-flash-fresh2.json', 'real-photos-fresh2/runs/score-lite-fresh2.json', 'real-photos-fresh2/runs/flash-fresh2.json'), ('Set 1 F02 F06 F09 F12, keys-reconciled', 'real-photos-fresh/runs/score-flash-fresh-reconciled.json', 'real-photos-fresh/runs/score-lite-fresh-keys-reconciled.json', 'real-photos-fresh/runs/flash-fresh.json')]:
    a = load(K + sflash); b = load(K + slite); f = load(K + fl)
    out.append('## ' + label); out.append('| Photo | Certain | Flash tolerant | Flash strict | Lite tolerant | Flash cost US$ |'); out.append('|---|---|---|---|---|---|')
    fa = list(a.values())[0]['rates'] if a else []; lb = {r['id']: r for r in (list(b.values())[0]['rates'] if b else [])}
    tt = ft = lt = 0
    for r in fa:
        if r['id'] not in f: continue
        lr = lb.get(r['id'], {}); tt += r['total']; ft += r['tolerant']; lt += lr.get('tolerant', 0)
        out.append(f"| {r['id']} | {r['total']} | {r['tolerant']} | {r['strict']} | {lr.get('tolerant', '')} | {cost(f[r['id']]['usage'], 'flash'):.4f} |")
    out.append(f"| Total | {tt} | {ft} ({100*ft/max(tt,1):.1f}%) | | {lt} ({100*lt/max(tt,1):.1f}%) | |"); out.append('')
open(K + 'real-photos-fresh/runs/FLASH-DAY2-RESULT.md', 'w').write('\n'.join(out))
print('\n'.join(out))
