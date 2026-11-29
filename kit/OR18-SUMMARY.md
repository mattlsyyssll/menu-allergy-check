# OR18 summary (2026-11-27)

**Result: v2 (v1 read + image-only read, merged) lifts the lite route from 88.7% to 91.7% on the 38 used photos (938 dishes) at US$0.0059 per menu. The clean third-set measurement is NOT done: the free lite quota ran out; it runs by script at 08:10 UTC on 2026-11-28. No 90% page claim today.**

| Route and scoring | R (14 photos) | F (12) | G (12) | Pooled R+F+G | Strict pooled | Per-photo avg | US$/menu | s/menu |
|---|---|---|---|---|---|---|---|---|
| v1 raw (earlier convention) | 203/251 = 80.9% | 408/435 = 93.8% | 225/252 = 89.3% | 836/938 = 89.1% | 784 = 83.6% | 88.6% | 0.0032 | 5.0 |
| v1 local (as in the app) | 208/251 = 82.9% | 409/435 = 94.0% | 215/252 = 85.3% | 832/938 = 88.7% | 778 = 82.9% | 88.2% | 0.0032 | 5.0 |
| v2 local (chosen) | 221/251 = 88.0% | 415/435 = 95.4% | 224/252 = 88.9% | 860/938 = 91.7% | 814 = 86.8% | 92.4% | 0.0059 | 10.1 (5 if the two requests run together) |
| v2 reads merged, no de-dup | 223/251 = 88.8% | 416/435 = 95.6% | 235/252 = 93.3% | 874/938 = 93.2% | 836 = 89.1% | 94.2% | 0.0059 | 10.1 |
| v1 local + strip rule | 208/251 | 409/435 | 228/252 | 845/938 = 90.1% | 791 = 84.3% | 89.6% | 0.0032 | 5.0 |
| v2 local + strip rule | 221/251 | 415/435 | 237/252 | 873/938 = 93.1% | 827 = 88.2% | 93.8% | 0.0059 | 10.1 |

Other candidates (pooled, local): prompt rules alone 87.3%; image only 88.2% (US$0.0027); OCR lines only 70.8% (raw); two halves 86.7% (US$0.0043); v1 + OCR-only 91.3% (0.0058); three reads 91.9% (0.0083); halves + image + v1 91.8% (0.0102, over the limit). Full table: `real-photos-fresh3/V2-CHOICE.md`.

## Set 3 (P01-P12, 199 dishes)
Keys written, checked by Codex (197 of 214 confirmed), reconciled and hashed at 09:42:55 UTC; v2 fixed and hashed at 10:19:22 UTC; before any lite read. Lite runs: v1 done on P01 and P02 only, then HTTP 429 (daily quota). Script `real-photos-fresh2/tools/p-day.sh` (pid in `pgrep -f p-day.sh`) finishes v1 and the image-only read at 08:10 UTC 2026-11-28 and writes `real-photos-fresh3/runs/P-RESULT.md` and `FINAL-LINE-OR18.txt`.

## Flash plan 2026-11-28
`real-photos-fresh/tools/flash-day.sh` (running, nohup, pid 40441): after 08:05 UTC, 16 flash calls: G01-G12 with the v1 request and F02 F06 F09 F12; scores and writes `real-photos-fresh/runs/FLASH-DAY2-RESULT.md`. Dry run passed.

## Claim
Not yet. If v2 on P is at least 90.0% tolerant (local scoring), the line is in `real-photos-fresh3/REPORT.md` section 4. Gap today: the clean number does not exist yet; on used sets v2 is 91.7% but selected on those sets. The k=9.5 escalation does not help (it flags G02, G03, G05, which lite read in full).

## Caveats
- v2 was chosen on R, F, G: selected numbers. Only P is clean for v2.
- The control "v1 read twice" did not finish (quota). OCR-only alone is 70.8% yet adds +2.6 points in a merge, so a second, different read adds the gain.
- Lite noise run to run is 2 to 3 points; the gain is positive on all three sets (R +13, F +6, G +9 dishes, local).
- The app's local step costs v1 4 points on G (it splits and de-dups); both conventions are shown.
