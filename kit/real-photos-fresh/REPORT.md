# OR15: a clean fresh-set measurement, a face blur, lite first with flash escalation

**Status 2026-11-27 08:55 UTC: the lite part of the fresh run is done and clean (85.8% tolerant on 325 dishes, US$0.0041 per menu). The flash part (escalation of 4 photos) is NOT done: the free flash quota of the day is used up (HTTP 429, "requests per day limit exceeded on Free Tier") and resets about 08:00 UTC on 2026-11-28. A detached script, `tools/flash-day.sh`, waits for that time, runs the 4 escalation calls and the 6 missing development calls (10 of 20), scores everything and writes `runs/FLASH-DAY-RESULT.md` with the final one-line result. No 90% claim is allowed today.**

Owner's target (DECISIONS row 160): "it needs to be like 90%+ and with low costs and still private, this is the point of hackathon".

## 1. What was done (all fixed in PROTOCOL.md before the fresh run)
| Step | Result |
|---|---|
| Fresh set | 12 new photos F01-F12 from Wikimedia Commons (CC0, CC BY, CC BY-SA; URL, author, licence, date in SOURCES.md). 325 certain dishes. Keys and photos hashed (`KEYS-HASHES.txt`, 2026-11-27 08:40 UTC) before any model read. Languages: Japanese 28 dishes, English 73, Chinese 157 (Simplified F03, F11; Traditional F08), Spanish 34, Italian 17, French 16. Kinds: printed pages, wall boards, two handwritten (F04, F12), one letter board (F10). |
| Face detector | YuNet (MIT, 0.23 MB) in `app/src/redact.ts` + `ocr-engine.js` bundle: 640 px windows over the 2560 px copy, threshold 0.5, boxes 35% larger. Section 2. |
| Escalation rule | Chosen on development only: escalate to flash when the lite read has fewer than **k = 9.5 dishes per 1000 characters** of recognised text, fewer than 3 dishes, or failed. Section 3. |
| Fresh run | Lite on all 12 done (one run). Flash on the 4 escalated photos waits for quota. Section 4. |
| App | Rule wired behind `private_read_escalate` (default off, mode `blur_image_text_cloud` only). Section 6. |

## 2. Faces: found and missed
Counted from the photo notes of OR13/OR14 and the detector boxes, with the blurred result looked at for R07 and R12.
| Photo | Unblurred before (OR14) | Now |
|---|---|---|
| R07 | 3 faces of 10 to 20 px | 3 found and blurred (centres (1447, 875), (1488, 873), (1700, 481) inside boxes; the blurred crop was looked at) plus 2 extra boxes (one on a shelf) |
| R12 | 1 face about 40 px behind glass, right edge | 1 found and blurred (box 80 x 104 px; crop looked at) |
| H01 | back of a head | **not found** (no face to see; the person detector also finds nothing) |
| Total | 5 unblurred | **4 found, 1 missed** |

- Threshold 0.5 chosen on development: at 0.6 R12 is missed (its best score is 0.54); at 0.3 R06 gets 35 boxes. At 0.5 the other development photos get extra boxes on text or a statue: R01 1, R03 1, R06 2 more, R11 1, R14 4 (12 to 16 px). Held-out: H08 1, H09 10 (a crowd). Fresh set: 0 face boxes.
- Cost of the extra boxes: lite on development with faces blurred 203 of 251 = 80.9% against 207 = 82.5% with persons only (OR14 run e1b). Difference -4 dishes, the size of run-to-run noise (2 to 3 points). Files `runs/l5-dev.json`, `faces-dev-0.5.json`.
- Person detector false box on a fresh photo: F09 (a menu page held open) gets one person box (588, 727, 338 x 595 px) over part of the left page. The threshold 0.12 comes from OR13 and was not changed. This box hides dish text and is one reason F09 reads badly (section 5).
- Time: faces add 0.4 s per menu in Node (windows 9 to 21 per photo); in the browser: Unverified.

## 3. Escalation rule (development R01-R14 only)
Details, table of all 14 photos and the k grid: PROTOCOL.md. Summary:
| Route on development | Read | Cost per menu |
|---|---|---|
| Lite only (run e1b) | 207 of 251 = 82.5% | US$0.0025 |
| Flash only | measured on 8 of 14 photos: 91.1% (lite 90.2% on the same 8) | US$0.0260 |
| Rule k = 9.5 | escalates R04, R09, R11 (3 of 14 = 21%): read 82.9% with flash measured on R04 only (R09, R11 flash call pending); the three photos hold 23 of the 44 lite misses | US$0.0082 estimated (flash cost of R09, R11 estimated as 11.9 x lite) |
- Not caught: R14 (lite 22 of 34, 14.2 dishes per 1000 characters). The signal cannot see it.
- The first signal in the brief (lite dishes against the OCR dish-like lines) was tried and dropped: R14 reads 1.16 and the perfect R03 reads 0.20, so it points the wrong way. Cause: the OCR text holds three noisy views of each line.
- Caveats: 14 photos; one threshold fitted to them; flash gain on development is measured only on R04 (+1 dish of 9).

## 4. The fresh run (one run, no change after the first result)
Lite on 12 photos (`runs/lite-fresh.json`, score `runs/score-lite-fresh.json`):
| | Read |
|---|---|
| Tolerant | **279 of 325 = 85.8%** |
| Strict | 266 of 325 = 81.8% |
| Cost per menu | US$0.0041 (US$0.0017 to 0.0145; the 165-dish F11 is 0.0145) |
| Time per menu | text recognition 9.5 s + blur 0.7 s (Node) + cloud 5.6 s = about 16 s |
Per language (tolerant): Japanese 28 of 28, Chinese 145 of 157, Spanish 32 of 34, Italian 17 of 17, English 46 of 73, French 11 of 16.
Escalation set by the rule: F02 (7.0 dishes per 1000 characters), F06 (4.9), F09 (9.3), F12 (7.1). F02 read 21 of 21, F06 24 of 25, F12 13 of 14: the rule escalates three photos that lite read almost completely (cost without gain). Flash can add at most 1 + 1 + 1 dishes there and the F09 case below.
Result with flash on those 4: **pending** (`runs/FLASH-DAY-RESULT.md` after 2026-11-28 08:05 UTC). Bound: 279 of 325 (85.8%) if flash adds nothing; at most 301 of 325 (92.6%) if flash reads everything in F02, F06, F09, F12 (F09 holds 20 of the 22 possible gains).
Flash calls planned: 4 fresh + 6 development = 10 of the 20 per day.

## 5. Honest caveats
- **F09 reads 0 of 20 by the scorer; this is a key defect, not a read defect.** The photo is a bilingual page. The keys of F09 are the English names (no Japanese alternates, as R10 has); lite returned the Japanese names (`日替り丼`, `鰻丼` ...) and the English translations in its `nameEnglish` field. The keys were frozen before the run, so the headline keeps 0 of 20. Post-hoc (not clean, chosen after seeing the result): scoring F09 by `nameEnglish` gives lite alone 298 of 325 = 91.7% (`runs/score-posthoc.json`). Do not publish the post-hoc figure as the clean one.
- Sample: 12 photos, 325 dishes, one run, one scorer family. A 95% range on 325 dishes is about plus or minus 3.5 points around the observed rate. Keys were written by one reader (the build model) from the photos; 36 dishes marked uncertain (F04, F05, F06, F09, F10, F11) are not counted.
- Key style effects visible in the lite misses: F07 12 of 18 (the key names "Benedict", "Royal", "Harissa" while lite reads "BENEDICT - Ham / spinach"), F10 11 of 16 (key names carry a section word, "Hot Dog Classic", "Menu Salade", that lite does not copy), F01-F03 near perfect. Strict is 4 points below tolerant.
- Fresh set faces: no photo shows a clear face (hands in F02 and F07, one head at the edge of F11), so the face blur was not exercised by the fresh run. Faces are measured on R07, R12, H09 (section 2).
- Flash gain on development rests on 8 photos.

## 6. App (behind flags; nothing deployed, no Remote Config change)
- `private_read_escalate` (boolean, default false) in `settings.ts`, template `remoteconfig.template.json` (not published). Only used in mode `blur_image_text_cloud`.
- `privateRead.ts`: `escalationReason()` (pure rule), second request to `gemini-3.5-flash` with the SAME blurred photo and text (never the original); if the first request fails the larger model is tried; if the larger one fails or sends junk the first read is kept; if both fail the on-device rules split the text. "What left this device" says when a second send happened and why.
- Faces: `redact.ts` (`faceWindows`, `faceInput`, `decodeFaces`, `mergeFaces`), `ocr-engine.js` rebuilt, `public/ocr/yunet.onnx` (0.23 MB). If YuNet cannot start, the person blur still runs.
- Tests: `tests/or15-faces-escalate.test.ts` 13 (windows, input order, decoding, merging, real YuNet on R07, R12, R05, rule table, settings, escalation wiring including the privacy check that neither request holds the original photo, flag-off identity). Full suite and build: see BUILD-NOTES Round 23.
- Turn on (not done): `private_read_mode` = `blur_image_text_cloud` and `private_read_escalate` = `true`; deploy with `public/ocr/`. Undo: set the key to false.
- Expected cost with the rule (development k = 9.5: 21% escalated): about US$0.008 per menu against US$0.026 flash-only; on the fresh set 4 of 12 escalated (33%): about US$0.012 per menu once flash is run (estimate: 4 flash reads at about US$0.026 plus lite for all).

## 7. The page claim
Allowed only if `runs/FLASH-DAY-RESULT.md` shows a fresh route rate of 90.0% or more. Exact line in that case (n = the dishes, X = the measured rate): "On 12 menu photos it had never seen, the app read X% of the 325 dishes (one run), with the people in the photo blurred on the phone first and the allergy list never sent." Today: not allowed (85.8% lite).

## 8. Files, undo
`kit/real-photos-fresh/` (this folder): keys.json, KEYS-HASHES.txt, SOURCES.md, PROTOCOL.md, REPORT.md, menus/, runs/ (lite-fresh, ocr-fresh, l5-dev, faces-*), tools/ (run.sh, combine.py, flash-day.sh, final-line.py, ana.py, score.run.ts). `kit/ocr-cache/tools/faces2.mjs`, `kit/ocr-cache/prep/*-blur2-2560`, `*-2560`. App: `src/redact.ts`, `src/privateRead.ts`, `src/ai.ts`, `src/settings.ts`, `src/main.ts`, `remoteconfig.template.json`, `public/ocr/yunet.onnx`, `public/ocr/ocr-engine.js`, test `or15-faces-escalate`. Undo: leave `private_read_escalate` false; delete the files above.

## Addendum 2026-11-27 ~09:15 UTC (main session): key quality, same lite run rescored

| Key file | Made | Certain dishes | Lite read (tolerant) | Strict |
|---|---|---|---|---|
| keys.json | before the run (frozen, hashed 08:40 UTC) | 325 | 279 (85.8%) | 81.8% |
| keys-audited.json | after the run, by a helper blind to model reads (AUDIT.md) | 433 | 407 (94.0%) | 87.8% |
| keys-reconciled.json | audited + Codex (GPT-6) independent image check, blind to reads (CODEX-KEY-CHECK.md) | 435 | 408 (93.8%) | 88.0% |

- Why the keys changed: the frozen keys missed about half of F11's printed dishes, keyed F09 (Japanese + English menu) in English only, and had about 10 misspellings. Codex confirmed 415 of 439 audited entries exactly; most of its 20 "wrong" are accent marks only.
- Per-photo average on reconciled-style keys: 94.4% (audited); without F11 (37% of dishes): 94.9%.
- Caveat: the key fixes came after this run existed (blind to it). Set 2 (real-photos-fresh2, OR17) checks keys with two readers BEFORE any run, to remove that doubt.
- Scorer change: app/scripts/real-score.ts accepts `alt` as a list; F/tools/score.run.ts reads PV_KEYS (default keys.json).
