# OR26: full shipped private path, one run per set, no tuning

Run once on set 3 (P01-P12, 199 certain dishes) and once on set 2 (G01-G12, 252). 48 lite requests (24 photos x 2 reads), lite free tier, model gemini-3.5-flash-lite (the app default). Tool: `kit/real-photos-fresh3/e2e/e2e.run.ts` (vitest, node 22). Raw: `e2e-run.json`, `e2e-score.json` in each set's e2e folder.

## Path run (all imported, none copied)
- `src/image.ts` fileToDataUrl at 2560 px (the app's photoFor copy)
- `public/ocr/ocr-engine.js` bundle: createRedactor (person and face blur) and recogniseLines (OCR with boxes)
- `src/privateBoundary.ts`: blurProblem, textProblem, dropLinesInBlurBoxes
- `src/ai.ts`: blurImageTextParts (blurred photo + kept text) and blurImageOnlyParts (blurred photo only), sent at the same time
- `src/privateRead.ts` processPrivateReplies, then `src/core/core.ts` parseMenuJson with PRIVATE_MAX_DISHES (150)
- Scored with `scripts/real-score.ts` readRates on the frozen keys.json of each set.

Transport only is not the shipped SDK: the requests go to the same Firebase AI Logic REST endpoint with the same App Check debug-token exchange as `fresh2/tools/lite2.mjs`; the response schema is built with the SDK's own Schema class (same definition as OCR_TEXT_SCHEMA in src/ai.ts). No retries were needed (no retry line printed on set 2; set 3 log not kept for retries, all 12 photos returned).

## Result
| Set | tolerant | strict | OR24 replay (older OCR text, no boundary) | boundary lines dropped | US$/menu | cloud s/menu |
|---|---|---|---|---|---|---|
| Set 3, 12 photos | **184/199 = 92.5%** | 168/199 = 84.4% | 187/199 = 94.0% (strict 179 = 89.9%) | 0 (0 photos) | 0.0052 | 5.3 |
| Set 2, 12 photos | **235/252 = 93.3%** | 217/252 = 86.1% | 224/252 = 88.9% | 12 (2 photos: G02 11, G07 1) | 0.0054 | 5.2 |

Lines dropped in total: 12 lines on 2 photos of 24. Dishes lost to the boundary: 0 measured.

How "dishes lost to the boundary" was measured (no extra calls): for every frozen key dish, check whether its name (or alternate name) appears in, or is tolerant-similar (0.8) to, a line the boundary dropped. Result: 0 key dishes sit in a dropped line on either set (columns below). So the boundary cost no dish on these 24 photos. The G07 loss seen in the earlier live check did not repeat: G07 read 17/17 here; the live check read differently because model output varies between runs.

Set 3 difference from OR24 replay (184 vs 187 tolerant, 168 vs 179 strict): the boundary dropped no line on set 3, so the boundary is not the cause. The new run reads fresh OCR and new model replies; the earlier replay reused older saved replies. Strict fell mostly on P06 (5/14) and P04 (2/15 tolerant 4). Cause beyond that unknown: it is model reply variation or the OCR text difference; the next test would be repeat runs of the same photos (not done, brief says one run per set).

## Set 3 per photo
| Photo | tolerant | strict | keys | text lines | dropped by boundary | key dishes in dropped lines | persons / faces blurred | cloud s | US$ |
|---|---|---|---|---|---|---|---|---|---|
| P01 | 18 | 18 | 18 | 27 | 0 | 0 | 0 / 0 | 5.8 | 0.0035 |
| P02 | 11 | 11 | 11 | 55 | 0 | 0 | 0 / 0 | 5.1 | 0.0035 |
| P03 | 35 | 32 | 36 | 137 | 0 | 0 | 0 / 0 | 6.4 | 0.0121 |
| P04 | 4 | 2 | 15 | 82 | 0 | 0 | 0 / 0 | 7.0 | 0.0045 |
| P05 | 29 | 29 | 30 | 124 | 0 | 0 | 0 / 0 | 7.6 | 0.0119 |
| P06 | 14 | 5 | 14 | 65 | 0 | 0 | 1 / 0 | 3.5 | 0.0036 |
| P07 | 8 | 7 | 8 | 18 | 0 | 0 | 1 / 2 | 1.9 | 0.0022 |
| P08 | 20 | 20 | 22 | 16 | 0 | 0 | 1 / 0 | 5.4 | 0.0059 |
| P09 | 9 | 8 | 9 | 7 | 0 | 0 | 1 / 1 | 5.1 | 0.0025 |
| P10 | 11 | 11 | 11 | 31 | 0 | 0 | 0 / 1 | 5.5 | 0.0029 |
| P11 | 10 | 10 | 10 | 43 | 0 | 0 | 0 / 1 | 4.1 | 0.0025 |
| P12 | 15 | 15 | 15 | 32 | 0 | 0 | 0 / 0 | 6.3 | 0.0071 |

## Set 2 per photo
| Photo | tolerant | strict | keys | text lines | dropped by boundary | key dishes in dropped lines | persons / faces blurred | cloud s | US$ |
|---|---|---|---|---|---|---|---|---|---|
| G01 | 19 | 19 | 19 | 32 | 0 | 0 | 0 / 0 | 5.5 | 0.0064 |
| G02 | 17 | 17 | 17 | 56 | 11 | 0 | 2 / 1 | 3.9 | 0.0038 |
| G03 | 53 | 45 | 53 | 100 | 0 | 0 | 2 / 1 | 6.2 | 0.0095 |
| G04 | 23 | 21 | 24 | 38 | 0 | 0 | 0 / 0 | 4.9 | 0.0054 |
| G05 | 12 | 12 | 12 | 65 | 0 | 0 | 0 / 0 | 4.3 | 0.0032 |
| G06 | 25 | 25 | 25 | 63 | 0 | 0 | 1 / 2 | 5.7 | 0.0060 |
| G07 | 17 | 17 | 17 | 24 | 1 | 0 | 2 / 1 | 4.3 | 0.0043 |
| G08 | 20 | 19 | 20 | 55 | 0 | 0 | 0 / 0 | 7.4 | 0.0050 |
| G09 | 13 | 13 | 25 | 124 | 0 | 0 | 1 / 1 | 5.5 | 0.0097 |
| G10 | 5 | 5 | 5 | 24 | 0 | 0 | 0 / 1 | 3.7 | 0.0018 |
| G11 | 7 | 6 | 8 | 14 | 0 | 0 | 0 / 2 | 4.4 | 0.0029 |
| G12 | 24 | 18 | 27 | 13 | 0 | 0 | 1 / 0 | 6.7 | 0.0069 |

No tuning, no edits to build/app, keys, saved replies or earlier reports.
