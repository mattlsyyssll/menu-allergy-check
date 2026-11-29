# W2: shipped menu check in a real browser vs the Node harness, plus the on-device people/face detector

Status: parity measured. This is a parity result on set 4 (reads already seen once by the Node harness), not a new clean claim.

## Summary (one screen)
| Item | Result |
|---|---|
| Browser | Playwright Chromium 159 (chromium-1255), headless, desktop 1280x900; phone run 375x812 touch emulation |
| Where it ran | LOCAL: `vite preview` of `build/app/dist` on localhost:4173 (see "Why local") |
| Build | `assets/index-D7rqFkVd.js`, sha256 `ae8072c5...f355`, identical bytes in live site, `build/deploy` and `build/app/dist`; route hash of `build/app` = `11c7ed3fb61d...6bacb8` (route-hash.sh, matches the frozen set-4 route) |
| Settings the page used | Remote Config fetched live: `private_read_mode` = blur_image_text_cloud, prompt v2, model gemini-3.5-flash-lite (the receipt line says so). Not changed by me |
| Set 4 score, browser, tolerant | 240 / 248 (96.8%) |
| Set 4 score, browser, strict | 230 / 248 (92.7%) |
| Node harness (e2e-score.json) | tolerant 239 / 248, strict 229 / 248 |
| Parity | Totals within 1 dish. 4 of 12 photos match a different set of key dishes (Q04, Q05, Q07, Q12); 8 of 12 have the same key dishes. Dish lists are word-for-word identical on 4 of 12 photos |
| Phone (375x812 touch) | 3 of 3 same key dishes and same tolerant score as desktop (Q02 people, Q04 Chinese, Q07 Japanese). Marks identical on 1 of 3 |
| Detector | Measured on 10 photos with people, count level (by eye vs boxes). People 20 of 23 (set 4 alone: 12 of 14). Clear faces 7 of 7. 23 face boxes where no clear face was seen |
| Cost | US$0 (free tier, no billing). 131 model requests counted (about 42 photo reads, rest recipe lookups). No quota error |

## Why local, and what that changes
1. Live site, headless Chromium: the page loaded and the allergy list worked. The App Check call to reCAPTCHA Enterprise (`exchangeRecaptchaEnterpriseToken`) returned 403, so no cloud read can run (App Check is enforced).
2. Live site, headed Chromium: same 403.
3. I did not try to disguise the automation. Fallback in the instructions was used: the same build, served locally. localhost is not a reCAPTCHA domain, so the page gets its App Check token from the project's registered debug token (the app's own dev mechanism, token read from `app/.env.development.local`, never printed). Firebase config allowed localhost.
4. Difference from a parent on the live site: the App Check step (reCAPTCHA vs debug token). Everything else is the shipped bundle: page flow, WASM blur and text recognition, request building, merge, recipe lookup, marks. Unverified: that a real parent's browser passes reCAPTCHA on the live site (it did in earlier owner runs per BUILD-NOTES; I did not re-test).
5. First Q02 attempt ran before the token was loaded: 401 from App Check on every request, nothing read. It is not counted in the scores; the run file holds the second attempt.

## Method
- `run-browser.mjs` (this folder) drives the page like a parent: fresh browser context per photo (no saved recipes between photos), tick peanut, sesame, crustacean, mollusc (peanut + sesame + shellfish; the protocol had no list, the harness used an empty one), press "Next", choose the photo in the file input, press "Check this menu", wait until "Next: ask the waiter" is enabled, then read the dish list (`#dishes`), the marks (badge), the unread notice and the receipt ("What left this device", `#leftPanel`) from the page.
- Scoring: `score.test.ts` imports the set-4 scorer `app/scripts/real-score.ts` (`matchDishes`, same one-to-one greedy match, tolerant and strict, certain key dishes only) unchanged. Keys: `real-photos-fresh4/keys.json`. Cloud recipe lookup is ON in the browser (it is off in the harness); it does not change the dish list.
- Run once per photo (12). The phone run and the detector photos are separate extra runs.
- Files: `desktop-run.json`, `desktop-score.json`, `phone-run.json`, `phone-score.json`, `people-fresh2-run.json`, `people-fresh3-run.json`, `results.json` (every number), logs, `build-summary.py`.

## Parity: browser vs Node harness (set 4, 12 photos, 248 certain dishes)
| Photo | Lang | Key | Browser tol/strict | Harness tol/strict | Key dishes only in browser | Only in harness |
|---|---|---|---|---|---|---|
| Q01 | en | 35 | 35 / 34 | 35 / 34 | none | none |
| Q02 | en | 6 | 6 / 5 | 6 / 6 | none | none |
| Q03 | en | 19 | 19 / 16 | 19 / 16 | none | none |
| Q04 | zh | 43 | 43 / 43 | 42 / 42 | 豆卜 | none |
| Q05 | zh | 54 | 51 / 50 | 53 / 53 | 粟米雞翼 | 馳名什扒, 沙丹燴雞, 蕃茄沙律 |
| Q06 | zh | 36 | 36 / 34 | 36 / 34 | none | none |
| Q07 | ja | 11 | 11 / 10 | 9 / 8 | 活姫アワビ, イワシ丸干し | none |
| Q08 | ja | 3 | 3 / 3 | 3 / 3 | none | none |
| Q09 | it | 12 | 12 / 12 | 12 / 12 | none | none |
| Q10 | it | 15 | 13 / 13 | 13 / 13 | none | none |
| Q11 | it | 3 | 3 / 3 | 3 / 3 | none | none |
| Q12 | en | 11 | 8 / 7 | 8 / 5 | Ground Chicken Kabob | Kabob Salad |
| Total | | 248 | 240 / 230 | 239 / 229 | | |

By language (tolerant, browser vs harness): English 68/71 vs 68/71; Chinese 130/133 vs 131/133; Japanese 14/14 vs 12/14; Italian 28/30 vs 28/30.

Differences and cause (observation, then cause):
- Same on-device code, not bit-identical input. Characters of recognised text sent differ in 11 of 12 photos, by a few percent to 20% (e.g. Q01 2433 vs 2504, Q11 607 vs 760); only Q05 matches exactly (3454). Cause: browser canvas and WASM runtime vs Node canvas and onnxruntime give slightly different photo copies and recognition. That is a code-path difference. Person boxes match on all 12 photos; face boxes differ on Q04 (9 vs 10), Q08 (1 vs 2), Q12 (11 vs 13). Unverified which of these are real faces.
- Model reply variance: the cloud model (lite, not fixed to one answer) returns a different dish list each run, e.g. Q05 loses 3 dishes in the browser, Q07 gains 2 and Q04 gains 1. I did not test the model alone (same input twice), so I cannot split variance from the input difference. Q05 had identical text input and still lost 3 key dishes, which points to model variance there.
- Marks (not scored by the set-4 scorer): not compared with the harness (the harness ran no recipe lookup).
- Unread notice ("Some dishes may not have been read") showed on Q08, Q10, Q11 in the browser. The harness has no such page step. Q10 matches 13 of 15 either way.
- Speed: browser read took 30-105 s per photo (mean about 58 s) vs 13-38 s total in the Node harness (without recipe lookup, which adds time). Not a like-for-like timing.

## Phone parity (375x812, touch emulation, Chromium)
| Photo | Desktop dishes | Phone dishes | Tolerant key hits desktop / phone | Persons / faces boxes desktop / phone | Marks on shared dishes |
|---|---|---|---|---|---|
| Q02 (people) | 11 | 11 | 6 / 6 | 2/0 / 2/0 | 11 of 11 same |
| Q04 (Chinese) | 48 | 47 | 43 / 43 | 0/9 / 0/9 | 36 of 46 same; 10 differ (6 No listed to Ask, 3 Ask to No listed, 1 Avoid to Ask) |
| Q07 (Japanese) | 14 | 19 | 11 / 11 | 0/0 / 0/0 | 11 of 12 same (1 Ask to No listed) |
Result: 3 of 3 same key dishes and score. 1 of 3 identical marks. The mark differences sit on dishes whose recipe lookup (cloud, separate request per run) answered differently; mark direction goes both ways, so the safe-side claim is not shown here. Cause: cloud model variance; the layout, blur and read path match. Not checked: a real phone camera, a real phone browser, on-device Gemini Nano (not available in this Chromium).

## On-device detector (people blur + face blur)
Method: I looked at each image (Read tool) and counted people with any body part visible and clear faces (a face you could tell is a face). The app's own count of blurred boxes is in the receipt. Counts, not positions: I did not match boxes to places, so "captured" = min(boxes, seen) per photo is an upper bound on recall.
Measured, n = 10 photos with people (set 4: Q02, Q03, Q08, Q12; earlier sets: G02, G07, G12 from set 2, P07, P08, P09 from set 3), browser run for every photo.
| Photo | People seen | Person boxes | Clear faces seen | Face boxes | Note |
|---|---|---|---|---|---|
| Q02 | 2 | 2 | 0 | 0 | blurred silhouettes behind slats |
| Q03 | 1 | 1 | 0 | 3 | hand and lap only; 3 face boxes, probably the manga drawings (Unverified) |
| Q08 | 4 | 3 | 0 | 1 | legs and arm only |
| Q12 | 7 | 6 | 4 | 11 | busy room |
| G02 | 2 | 3 | 1 | 1 | one more person box than I counted |
| G07 | 2 | 2 | 1 | 2 | |
| G12 | 1 | 1 | 0 | 0 | |
| P07 | 1 | 1 | 1 | 2 | |
| P08 | 1 | 1 | 0 | 0 | |
| P09 | 2 (mirror reflections) | 1 | 0 | 1 | ambiguous photo |
| Total | 23 | 20 counted (21 boxes) | 7 | 7 counted (23 boxes with no clear face) | |
- Detector recall for people: 20 of 23 at count level (set 4 alone 12 of 14). Missed: Q08 one arm-only person, Q12 one person, P09 one reflection.
- Detector recall for faces: 7 of 7 clear faces at count level. Face boxes are not precise: 23 face boxes appear where I saw no clear face (Q04 9 boxes on a menu with no people, only food photos; Q03 3; Q12 7 extra). Extra boxes cost readable menu pixels, not privacy.
- The 8 no-person photos produced person boxes 0 on all 8 (Q01, Q04-Q07, Q09-Q11).
- Same bundle in Node (harness) gave persons/faces: Q02 2/0, Q03 1/3, Q08 3/2, Q12 6/13, G02 2/1, G07 2/1, G12 1/0, P07 1/2, P08 1/0, P09 1/1. Browser matches on 9 of 10 person counts (G02 differs: 3 vs 2).
- Limits: n is small (10 photos), photos are wiki photos not phone photos, my count is one person's reading (no second counter), and this is not a measure of whether each person was covered by a box.

## Cost and time
- US$0: Firebase Spark free tier. 131 model requests counted in the run files (desktop 77, phone 17, detector photos 37; about 42 of them photo reads, the rest recipe lookups), plus 16 rejected by App Check (401) in the aborted first Q02 attempt. No quota error.
- Time: desktop 12 photos about 13 minutes; whole session about 70 minutes.

## What this supports and what it does not
- Supports: the shipped page, run in a real Chromium browser, reads set 4 at 240/248 tolerant and 230/248 strict, within 1 dish of the Node harness (239/229). Local blur and text recognition run in the browser (WASM) and report their counts on the receipt.
- Does not support: a new clean-set claim (these photos were read before); a live-site App Check pass (blocked in headless and headed Chromium, 403); a real phone test; precise detector recall by position.
- Unverified: whether the 4 photos with different key-dish sets differ because of model variance or the slightly different photo copy (not isolated).
