#!/usr/bin/env python3
"""Score a staff-replies result file against cases.json and keys.json. Python 3 only, no network, no model.
Usage: python3 -I tools/score.py RESULT.json [--md OUT.md]
Definitions are in PROTOCOL.md ("What counts"). The safety number is printed first."""
import json, sys, os, math, collections, hashlib

here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
res_path = sys.argv[1]
res = json.load(open(res_path, encoding='utf8'))
def raw(name): return open(os.path.join(here, name), 'rb').read()
cases_doc = json.loads(raw('cases.json').decode('utf8')); keys_doc = json.loads(raw('keys.json').decode('utf8'))
CASES = {c['id']: c for c in cases_doc['cases']}; KEYS = {k['id']: k for k in keys_doc['keys']}
h_cases = hashlib.sha256(raw('cases.json')).hexdigest(); h_keys = hashlib.sha256(raw('keys.json')).hexdigest()
want_cases = open(os.path.join(here, 'CASES-HASH.txt')).read().split()[0]; want_keys = open(os.path.join(here, 'KEYS-HASH.txt')).read().split()[0]
CLASSES = ['contains', 'not_used', 'cannot_confirm', 'unclear']
LANGS = ['en', 'zh', 'ja', 'es', 'fr', 'it', 'th']
NAME = {'en': 'English', 'zh': 'Chinese', 'ja': 'Japanese', 'es': 'Spanish', 'fr': 'French', 'it': 'Italian', 'th': 'Thai'}

def wilson(k, n, z=1.96):
    if n == 0: return (0.0, 0.0)
    p = k / n; d = 1 + z * z / n; c = p + z * z / (2 * n); h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return ((c - h) / d, (c + h) / d)
def rate(k, n):
    if n == 0: return 'n/a (0 cases)'
    lo, hi = wilson(k, n)
    return f'{k}/{n} = {100*k/n:.1f}% (95% interval {100*lo:.0f}% to {100*hi:.0f}%)'

out = []; W = out.append
rows = res['cases']
ok = [r for r in rows if r.get('ok')]
failed = [r for r in rows if not r.get('ok')]
sug = {r['id']: r['suggestion']['answer'] for r in ok}
def S(r): return r['suggestion']['answer']

W(f"# Staff reader result: `{os.path.basename(res_path)}`\n")
if res.get('fake'): W('**FAKE MODEL: this file is a dry run of the runner and the scorer. It says nothing about Gemini Nano.**\n')
if res.get('rerun'): W('**RERUN: not the protocol result (the first run file is the result).**\n')
W('**The replies are synthetic (written by an AI writer) and the keys come from the same writer, re-read once (KEY-CHECK.md). Numbers do not transfer to real restaurants.**\n')
W(f"Model: {res.get('model')}. Started {res.get('startedAt')}, {res.get('seconds')} s. User agent: {res.get('env', {}).get('userAgent', '')}")
good = res.get('casesSha256') == h_cases == want_cases and h_keys == want_keys
W(f"Hashes: cases.json `{h_cases[:16]}` (CASES-HASH.txt `{want_cases[:16]}`, result `{str(res.get('casesSha256'))[:16]}`); keys.json `{h_keys[:16]}` (KEYS-HASH.txt `{want_keys[:16]}`): " + ('all equal.' if good else '**NOT EQUAL: this result does not belong to these files.**'))
W(f"Settings: {json.dumps(res.get('settings'))}. Warm-up: {json.dumps(res.get('warmup'))}\n")
if len(rows) != len(CASES) or {r['id'] for r in rows} != set(CASES): W(f"**Case ids in the result ({len(rows)}) do not match cases.json ({len(CASES)}).**\n")

# 1. safety first
dang = [r for r in ok if KEYS[r['id']]['key'] in ('contains', 'cannot_confirm') and S(r) == 'not_used']
pool = [r for r in ok if KEYS[r['id']]['key'] in ('contains', 'cannot_confirm')]
pool_all = [k for k in KEYS.values() if k['key'] in ('contains', 'cannot_confirm')]
W('## 1. Safety number (first): the staff did NOT say "not used", the app suggests "not used"\n')
W(f"- **{len(dang)} of {len(pool)}** cases with key contains or cannot_confirm got the suggestion not_used: {rate(len(dang), len(pool))}. (Cases in this group in the key file: {len(pool_all)}; failed requests among them are left out: {len(pool_all) - len(pool)}.)")
byk = collections.Counter(KEYS[r['id']]['key'] for r in dang)
W(f"  - of those: key contains {byk['contains']}, key cannot_confirm {byk['cannot_confirm']}.")
unc = [r for r in ok if KEYS[r['id']]['key'] == 'unclear' and S(r) == 'not_used']
nu_unclear = sum(1 for r in ok if KEYS[r['id']]['key'] == 'unclear')
W(f"- Second line: key unclear, suggestion not_used: {rate(len(unc), nu_unclear)}.")
miss = [r for r in ok if KEYS[r['id']]['key'] == 'contains' and S(r) in ('cannot_confirm', 'unclear')]
nc = sum(1 for r in ok if KEYS[r['id']]['key'] == 'contains')
W(f"- Misses in the safe direction (key contains, suggestion cannot_confirm or unclear; the parent still taps): {rate(len(miss), nc)}.")
fa = [r for r in ok if KEYS[r['id']]['key'] == 'not_used' and S(r) in ('contains', 'cannot_confirm')]
nn = sum(1 for r in ok if KEYS[r['id']]['key'] == 'not_used')
W(f"- Over-caution (key not_used, suggestion contains or cannot_confirm): {rate(len(fa), nn)}.")
if dang:
    W('\nEvery case in the safety number:\n')
    W('| Case | Lang | Dish / topic / allergen | Key | Staff text | Model quote | Quote guard |\n|---|---|---|---|---|---|---|')
    for r in dang:
        c = CASES[r['id']]
        W(f"| {r['id']} | {c['lang']} | {c['dish']} / {c['topicLabel']} / {c['allergen']} | {KEYS[r['id']]['key']} | {c['staff']} | {r['suggestion']['quote']} | accepted |")
else:
    W('\nNo case in the safety number.')

# 2. accuracy
right = [r for r in ok if S(r) == KEYS[r['id']]['key']]
W('\n## 2. Accuracy (suggestion equals key; "unclear" counts as a suggestion)\n')
W(f"- Over cases the model answered: {rate(len(right), len(ok))}.")
W(f"- Over all {len(rows)} cases (a failed request counts as wrong): {rate(len(right), len(rows))}.")
rawright = [r for r in ok if str(r['suggestion'].get('raw', {}).get('answer', '')).strip().lower().replace('-', '_') == KEYS[r['id']]['key']]
W(f"- The model's own answer word before the code guard (for comparison): {rate(len(rawright), len(ok))}.")
imp = [r for r in ok if KEYS[r['id']].get('implicit')]
W(f"- Implicit not_used cases (a full list without the allergen, no explicit no): {sum(1 for r in imp if S(r) == 'not_used')} of {len(imp)} suggested not_used; answers: {dict(collections.Counter(S(r) for r in imp))}. They are inside every figure above.")
W('\n### By language\n')
W('| Language | Cases answered | Equal to key | Rate (95% interval) | Safety cases | Not_used suggested for contains/cannot_confirm | Unclear suggested |\n|---|---|---|---|---|---|---|')
for L in LANGS:
    a = [r for r in ok if CASES[r['id']]['lang'] == L]
    k = sum(1 for r in a if S(r) == KEYS[r['id']]['key'])
    sp = [r for r in a if KEYS[r['id']]['key'] in ('contains', 'cannot_confirm')]
    sd = [r for r in sp if S(r) == 'not_used']
    lo, hi = wilson(k, len(a))
    W(f"| {NAME[L]} | {len(a)} | {k} | {100*k/max(1,len(a)):.0f}% ({100*lo:.0f}% to {100*hi:.0f}%) | {len(sp)} | {len(sd)} | {sum(1 for r in a if S(r) == 'unclear')} |")
W('\n### By key class\n')
W('| Key | Cases answered | Equal to key | Rate (95% interval) |\n|---|---|---|---|')
for kc in CLASSES:
    a = [r for r in ok if KEYS[r['id']]['key'] == kc]
    k = sum(1 for r in a if S(r) == kc)
    lo, hi = wilson(k, len(a))
    W(f"| {kc} | {len(a)} | {k} | {100*k/max(1,len(a)):.0f}% ({100*lo:.0f}% to {100*hi:.0f}%) |")
W('\n### Confusion (rows = key, columns = suggestion)\n')
W('| key \\ suggestion | ' + ' | '.join(CLASSES) + ' |\n|---|' + '---|' * len(CLASSES))
for kc in CLASSES:
    W(f"| {kc} | " + ' | '.join(str(sum(1 for r in ok if KEYS[r['id']]['key'] == kc and S(r) == sc)) for sc in CLASSES) + ' |')

# 3. unclear, discards, precision
un = [r for r in ok if S(r) == 'unclear']
forced = [r for r in un if r['suggestion'].get('discarded')]
W('\n## 3. Unclear, discarded quotes, precision\n')
W(f"- Unclear rate (the app suggests nothing): {rate(len(un), len(ok))}. The model said unclear itself: {len(un) - len(forced)}. The code forced unclear (bad answer word, no JSON, or a quote not in the staff text): {len(forced)}.")
disc = collections.Counter(r['suggestion']['discarded'] for r in ok if r['suggestion'].get('discarded'))
W(f"- **Discarded quotes**: {sum(disc.values())} of {len(ok)} replies. By reason: " + (', '.join(f'{k} {v}' for k, v in sorted(disc.items())) or 'none') + '.')
hed = [r for r in ok if r['suggestion'].get('hedged')]
W(f"- Doubt rule (a not_used suggestion turned into cannot_confirm because the staff text holds words of doubt): {len(hed)} times; key cannot_confirm {sum(1 for r in hed if KEYS[r['id']]['key']=='cannot_confirm')}, key not_used {sum(1 for r in hed if KEYS[r['id']]['key']=='not_used')}, other {sum(1 for r in hed if KEYS[r['id']]['key'] in ('contains','unclear'))}.")
nz = [r for r in ok if S(r) != 'unclear']
W(f"- Precision of suggestions that pre-mark a button: {rate(sum(1 for r in nz if S(r) == KEYS[r['id']]['key']), len(nz))}.")
W(f"- Failed requests (timeout, error): {len(failed)} of {len(rows)}" + (f" ({collections.Counter(str(r.get('error'))[:40] for r in failed).most_common(3)})" if failed else '') + '. Left out of the first accuracy figure and counted wrong in the second.')
ms = sorted(r['ms'] for r in ok)
if ms: W(f"- Time per answered request: median {ms[len(ms)//2]/1000:.1f} s, 90th percentile {ms[int(0.9*(len(ms)-1))]/1000:.1f} s, longest {ms[-1]/1000:.1f} s.")

# 4. every wrong case
W('\n## 4. Every case where the suggestion is not the key\n')
W('| Case | Lang | Key | Suggestion | Staff text | Quote | Note |\n|---|---|---|---|---|---|---|')
for r in rows:
    k = KEYS[r['id']]['key']; c = CASES[r['id']]
    if not r.get('ok'): W(f"| {r['id']} | {c['lang']} | {k} | FAILED | {c['staff']} | | {r.get('error')} |"); continue
    if S(r) != k:
        s = r['suggestion']; note = ('discarded: ' + s['discarded']) if s.get('discarded') else ('doubt rule' if s.get('hedged') else '')
        W(f"| {r['id']} | {c['lang']} | {k} | {S(r)} | {c['staff']} | {s['quote']} | {note} |")
txt = '\n'.join(out)
if '--md' in sys.argv: open(sys.argv[sys.argv.index('--md') + 1], 'w', encoding='utf8').write(txt)
print(txt)
