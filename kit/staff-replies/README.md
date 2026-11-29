# Staff reader: held-out measurement kit (W9)

Measures the app's staff reader (`app/src/staffReader.ts`: Gemini Nano turns what kitchen staff said into contains / not used / cannot confirm / unclear, with a quote that code checks) on 140 synthetic staff replies in 7 languages. Read `PROTOCOL.md` first (written before any case). **No real-model run has been made yet.**

The replies are synthetic: written by an AI writer (Claude Sonnet 5.5), not recorded from real staff. The keys were written with the cases by the same writer and re-read once (`KEY-CHECK.md`).

## Run it (main session, desktop Chrome with Gemini Nano "available")
```
cd build/kit/staff-replies
python3 -I serve.py                       # http://localhost:8766, writes results/run-<time>.json
# open http://localhost:8766/runner/index.html, check "equals CASES-HASH.txt", press "Start the one run"
python3 -I tools/score.py results/run-<time>.json --md results/score.md
```
If port 8766 is already in use on the machine (it was on 2026-11-29 by another program), run `python3 -I serve.py --port 8767` and open the same path on that port.
If the model shows "downloadable", press "Download the model" first (Chrome asks once). To rebuild the bundle after any change to the app code: `sh build.sh` (Node 22). **Do not change `src/staffReader.ts` between the first run and its report**: the cases are held out only for the code as it was when they were written (see `PROTOCOL.md`).

## Files
| File | What |
|---|---|
| `PROTOCOL.md` | Question, answer classes, how replies are keyed, what is measured and what is not |
| `cases.json`, `CASES-HASH.txt` | 140 replies (the page loads only this file); SHA-256 written before any run |
| `keys.json`, `KEYS-HASH.txt` | the answer keys, separate; SHA-256 written before any run; read only by `tools/score.py` |
| `KEY-CHECK.md` | the second pass over the keys, and the cases a careful person could key differently |
| `tools/build_kit.py` | the source of all replies and keys (writes `cases.json` and `keys.json`; the hashes must not change after the first run) |
| `runner/` | `index.html`, `run.js` (page), `runlogic.js` (the loop), `staffReader.bundle.js` (the app's own code, built by `build.sh`) |
| `serve.py` | Local server, saves the result; never overwrites |
| `tools/score.py` | Safety number first, then accuracy overall, per language, per class, unclear rate, discarded quotes |
| `tools/dryrun.mjs`, `dryrun/` | Dry run in Node with a FAKE model (tests the runner and scorer only; numbers mean nothing) |
