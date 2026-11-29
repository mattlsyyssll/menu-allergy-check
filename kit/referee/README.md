# Outside referee: the app's labels against published restaurant allergen charts

Restaurant chains publish a chart that says which of their dishes hold which allergens. This folder scores the app's dish-name-only path against four of those charts. The charts were not written by us and not by the app. Read `REPORT.md` first.

| File or folder | What it holds |
|---|---|
| `REPORT.md` | The numbers, the method, the limits and every missed dish |
| `sources/SOURCES.json` | URL, date and SHA-256 of each chart, and the charts we tried and could not use |
| `charts/` | The dishes read from each chart (name, allergens marked, the chart's own marks) |
| `keys.json`, `menus.json` | The key (dish to allergen categories, which categories each chart covers) and the split of dishes into menus of 20 |
| `KEYS-HASHES.txt` | SHA-256 of the key, the split and the reading code, written before the first scoring run |
| `tools/` | `build_charts.py` (read the charts), `make_keys.py` (write the key), `score.ts` (the run), `merge_runs.py`, `metrics.py` (the score) |
| `runs.tar.gz` | Every run: saved cloud answers, per-dish labels, summaries (unpack first: `tar -xzf runs.tar.gz`) |
| `runs-w4.tar.gz` | The re-score of 2026-11-29 on the same saved answers with the new peanut rule (`w4-english-replay`), the same with the compiled rule pack (`w4-english-replay-pack`), the old rules on the same answers as a check (`w4-baseline-replay-check`) and a rejected request text tried live (`w4-rejected-prompt-p1`). Unpack: `tar -xzf runs-w4.tar.gz` (adds `runs/w4-*`) |

## Re-score with no model and no network
Needs Python 3 only.
```
cd kit/referee
grep -v '^Referee' KEYS-HASHES.txt | shasum -a 256 -c -   # the key is the one written before the run (first line is the dated header)
tar -xzf runs.tar.gz
python3 -I tools/metrics.py runs/english-final
tar -xzf runs-w4.tar.gz
python3 -I tools/metrics.py runs/w4-english-replay   # 651 of 699 flagged, peanut 2 of 4 (the rules of 2026-11-29 on the same saved answers)
```

## Re-run the live lookup
Needs Node 22.12 or newer and the app's Firebase settings (`app/.env.local`, not in this repository). Run from `app/`:
```
npx vite-node ../kit/referee/tools/score.ts -- --variant english --run my-run
```
The run builds each menu from dish names only, runs the app's own `runCheck` for the four allergy lists, and calls the same cloud model (`gemini-3.5-flash-lite`) with the same instruction and reply format as the app. A saved cloud answer in `runs/<run>/cloud/` is reused instead of a new call.

## Re-read the charts
Needs Python 3 and `pdftotext` (poppler). Download the files named in `sources/SOURCES.json`, then `python3 -I tools/build_charts.py DOWNLOAD_DIR OUT_DIR` and `python3 -I tools/make_keys.py OUT_DIR .`.
