# LATEST MEASUREMENT (read this first; the history below is kept unchanged)

**Newest numbers for set 3:** 184 of 199 dishes (92.5%) with tolerant matching and 168 of 199 (84.4%) with strict matching, from one run of the photo read path in a Node harness running the shipped code with the Firebase REST transport (browser loading not exercised). Files: `e2e/REPORT.md`, `e2e/e2e-score.json`, `e2e/e2e-run.json` (raw replies); the portable runner is `e2e/e2e.run.ts`. This is a regression run after changes to the app, not a clean test.

**The clean test is set 4:** 239 of 248 dishes (96.4%) tolerant, 229 of 248 (92.3%) strict, on 12 new photos with the route frozen by hash before any read: [kit/real-photos-fresh4/REPORT.md](../real-photos-fresh4/REPORT.md).

The sections below are the history of how this set was built. Their status lines ("runs are NOT done", "No 90% claim is allowed today", the single-read results) describe the state on the day they were written and are superseded by the numbers above.

---

# OR18: set 3 (P01-P12) and the lite route v2

**Status 2026-11-27 ~10:35 UTC: set 3 is built and its keys are frozen and hashed; v2 is chosen on the used sets and frozen; the set 3 lite runs are NOT done: the free lite quota of the day is used up (HTTP 429 "exceeded your current quota", daily). A detached script runs them after the reset (2026-11-28 08:10 UTC) and writes `runs/P-RESULT.md` and `runs/FINAL-LINE-OR18.txt`. No 90% claim is allowed today.**

Owner's target (DECISIONS row 160): "it needs to be like 90%+ and with low costs and still private, this is the point of hackathon".

## 1. Order (all done in this sequence, 2026-11-27 UTC)
| Step | When | File |
|---|---|---|
| 12 photos chosen from Wikimedia Commons (licences in SOURCES.md); none in R, H, F, G | before 09:20 | menus/, SOURCES.md |
| My keys written from the photos (own viewing with crops) | before 09:35 | keys-draft.json |
| Codex (GPT-6, `codex exec`, read-only, images + keys-to-check.md, prompt on stdin): checked 214, confirmed 197, wrong 15, not-a-dish 2, missing 45 | ~09:40 | CODEX-KEY-CHECK.md |
| Reconciled (199 certain dishes) and hashed | 09:42:55 | RECONCILE.md, keys.json, KEYS-HASHES.txt |
| First model read of P (on-device blur + OCR; no cloud) | after 09:43 | prep/, runs/ocr-fresh3.json |
| v2 chosen on R, F, G only; hashed | 10:19:22 | V2-CHOICE.md, V2-CHOICE-HASH.txt |
| First lite call on P (v1: P01, P02 only; then quota) | after 10:19 | runs/v1-P.json |

## 2. Set 3
199 certain dishes (17 uncertain not counted): Italian P01 (18), P02 (11, Italian names with English text); English/Vietnamese P03 (36); Traditional Chinese + Japanese order sheet P04 (15); English chalkboards P05 (30), P06 (14), P11 (10); Traditional Chinese P07 (8), P08 (22, vertical calligraphy plaques), P09 (9), P10 (11); German/Spanish pizza board P12 (15). People visible: P07 (a woman), P08 (a girl from behind), P09 (a man behind glass); hands in P06. Detector boxes: persons P06 1, P07 1, P08 1, P09 2; faces P07 2, P09 1, P10 2, P11 1 (P10 and P11 show no person: false hits, Unverified).
Key caveats: Codex confirmed 197 of 214 entries (92.1%); disputes and the 42 protein-variant rows of P03 decided in RECONCILE.md; P08 is low resolution, 8 uncertain plaques; the P04 key uses the Chinese-side spelling (燒) with the Japanese spelling (焼) as alt.

## 3. Lite route v2 (chosen on used sets only) — see V2-CHOICE.md
v2 = the unchanged v1 request (blurred image + OCR lines) + a second request with the same blurred image and no OCR lines, merged and de-duplicated by the app's own local step. Pooled R+F+G (938 certain dishes), app scoring ("local"): v1 832 = 88.7%, v2 860 = 91.7%; reads as returned ("raw"): v1 836 = 89.1%, v2 (no de-dup) 874 = 93.2%; with the general suffix-strip rule: v1 845 = 90.1%, v2 873 = 93.1% (local). Cost US$0.0032 -> 0.0059 per menu. Per set (local): R 208 -> 221 of 251, F 409 -> 415 of 435, G 215 -> 224 of 252.
Caveats: v2 was chosen on R, F, G, so its numbers there are selected, not clean; only set 3 is clean for v2. The control "v1 read twice" (is the gain just a second sample?) was started and stopped by the quota; image-only alone scores the same as v1 (88.2% vs 88.7% local), the OCR-only read is far worse (70.8% raw) and still adds +2.6 points in a merge, so a second, different read is what adds. Run-to-run noise on lite is 2 to 3 points (OR15), the same size as the gain on one set; the gain is positive on all three sets. Prompt-rule change alone (candidate 1) did not help (87.3% local) and did not stop the "飯／意粉" suffix; the halves candidate did not help (86.7%).

## 4. Set 3 results
Pending (see Status). When the script has run: `runs/P-RESULT.md` has v1 and v2 on the frozen keys (tolerant, strict, per photo, cost, seconds), and `runs/FINAL-LINE-OR18.txt` the one-line result. The page claim line is allowed only if v2 on P is at least 90.0% tolerant (local scoring); then the line is: "On 12 menu photos the creator never tuned on (199 dishes), the private read finds X of 199 dishes (Y%); the photo is blurred on the phone first; cost about US$0.006 per menu", with X and Y from P-RESULT.md.
