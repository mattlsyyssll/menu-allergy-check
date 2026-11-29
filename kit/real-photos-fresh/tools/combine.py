# OR15: the chosen route on the fresh set = lite read; the photos that the rule escalates take the flash read instead. Writes runs/route-fresh.json (for the scorer) and runs/route-fresh-summary.json.
import json, sys
R = '/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/real-photos-fresh/runs/'
O = json.load(open(R + 'ocr-fresh.json')); L = json.load(open(R + 'lite-fresh.json'))
try: F = json.load(open(R + 'flash-fresh.json'))
except Exception: F = {}
K = 9.5
def cost(u, m):
    pi, po = (0.30, 2.50) if m == 'lite' else (1.50, 9.0)
    return (u.get('promptTokenCount', 0) * pi + (u.get('candidatesTokenCount', 0) + u.get('thoughtsTokenCount', 0)) * po) / 1e6
route = {}; rows = []
for i in sorted(L):
    ch = min(len(O[i]['text']), 8000); n = len(L[i]['dishes'])
    esc = n < 3 or (ch >= 300 and n / (ch / 1000) < K)
    use = F[i] if (esc and i in F) else L[i]
    route[i] = use
    c = cost(L[i]['usage'], 'lite') + (cost(F[i]['usage'], 'flash') if esc and i in F else 0)
    ms = L[i]['ms'] + (F[i]['ms'] if esc and i in F else 0)
    rows.append(dict(id=i, escalated=esc, flash_done=(i in F), cost=c, ms=ms))
json.dump(route, open(R + 'route-fresh.json', 'w'), ensure_ascii=False)
json.dump(dict(k=K, rows=rows, flash_calls=sum(1 for r in rows if r['escalated'] and r['flash_done']), escalated=[r['id'] for r in rows if r['escalated']], avg_cost=sum(r['cost'] for r in rows) / len(rows), avg_s=sum(r['ms'] for r in rows) / len(rows) / 1000), open(R + 'route-fresh-summary.json', 'w'), indent=1)
print(json.dumps(json.load(open(R + 'route-fresh-summary.json'))))
