# LATEST MEASUREMENT (read this first; the history below is kept unchanged)

**Newest numbers for set 2:** 235 of 252 dishes (93.3%) with tolerant matching and 217 of 252 (86.1%) with strict matching, from one run of the photo read path in a Node harness running the shipped code with the Firebase REST transport (browser loading not exercised). Files: `e2e/REPORT.md`, `e2e/e2e-score.json`, `e2e/e2e-run.json` (raw replies); set 2 was run with the set 3 runner (`../real-photos-fresh3/e2e/e2e.run.ts`) pointed at this folder with `E2E_DIR`. This is a regression run after changes to the app, not a clean test.

**The clean test is set 4:** 239 of 248 dishes (96.4%) tolerant, 229 of 248 (92.3%) strict, on 12 new photos with the route frozen by hash before any read: [kit/real-photos-fresh4/REPORT.md](../real-photos-fresh4/REPORT.md).

The sections below are the history of how this set was built. Their status lines ("runs are NOT done", "No 90% claim is allowed today", the single-read results) describe the state on the day they were written and are superseded by the numbers above.

---

# OR17: fresh set 2 (G01-G12), keys checked by two readers before the run, one lite run

**Result: lite alone reads 225 of 252 certain dishes = 89.3% tolerant (strict 82.9%), per-photo average 86.8% tolerant (81.4% strict), US$0.0030 per menu, about 11 s per menu. Keys were hashed before any read. Flash was not called (quota); 3 photos are on the escalation list.**

## Order (all done in this sequence)
| Step | When (UTC, 2026-11-27) | File |
|---|---|---|
| 12 photos chosen (licences in SOURCES.md) | before 09:00 | menus/, SOURCES.md |
| My keys written from the photos (251 certain) | before 09:15 | keys-draft.json |
| Codex (GPT-6, `codex exec`, read-only, images + keys-to-check.md on stdin prompt): checked 274, confirmed 255, problems 19, missing 23 | ~09:20 | CODEX-KEY-CHECK.md |
| Reconciled (252 certain) and hashed | 09:25:33 | RECONCILE.md, keys.json, KEYS-HASHES.txt |
| First model read of any G photo (OCR, then lite) | after 09:25 | runs/ |
No route, prompt, threshold or key change after the hash. No call failed; no repeat.

## Route (unchanged from F's lite run)
Original -> 2560 px copy -> person blur (YOLOX-s, 0.12) + face blur (YuNet 0.5, windows, boxes 35% larger) -> blurred 2560 px photo; device OCR (PP-OCRv4, three views, `paddle3.mjs`) on the 2560 px copy -> ONE request `gemini-3.5-flash-lite`, prompt v2, photo + OCR lines. Check at $0 before the run: the same `paddle3.mjs` call reproduces F05's OCR text byte for byte; the same `faces2.mjs` copy reproduces F05's blurred image byte for byte. Copies in tools/ (paths changed only): faces2.mjs, paddle3.mjs, cloud2.mjs, score.run.ts, vitest.config.ts, combine.py. Scorer: F's `score.run.ts` semantics, tolerant and strict, certain dishes only, `alt` lists honoured, against G/keys.json.

## Read rates (certain dishes)
| Photo | Language | Certain | Tolerant | Strict | Tolerant % | Rows read | Dishes per 1000 chars | Escalate (k = 9.5) | Cost US$ |
|---|---|---|---|---|---|---|---|---|---|
| G01 | en | 19 | 19 | 19 | 100.0 | 31 | 17.1 | no | 0.0033 |
| G02 | en | 17 | 17 | 17 | 100.0 | 17 | 9.4 | **yes** | 0.0019 |
| G03 | en | 53 | 53 | 45 | 100.0 | 53 | 8.3 | **yes** | 0.0049 |
| G04 | zh-Hans | 24 | 23 | 22 | 95.8 | 27 | 41.3 | no | 0.0028 |
| G05 | zh-Hans | 12 | 12 | 12 | 100.0 | 13 | 9.0 | **yes** | 0.0018 |
| G06 | zh-Hant+en | 25 | 11 | 11 | 44.0 | 27 | 12.1 | no | 0.0034 |
| G07 | ja | 17 | 17 | 16 | 100.0 | 23 | 121.1 | no | 0.0023 |
| G08 | ja | 20 | 17 | 17 | 85.0 | 25 | 27.6 | no | 0.0027 |
| G09 | fr | 25 | 25 | 25 | 100.0 | 75 | 10.0 | no | 0.0064 |
| G10 | es | 5 | 3 | 3 | 60.0 | 5 | 15.1 | no | 0.0009 |
| G11 | es | 8 | 6 | 4 | 75.0 | 12 | 20.8 | no | 0.0014 |
| G12 | ja | 27 | 22 | 18 | 81.5 | 37 | 63.7 | no | 0.0037 |
| **Total** | | **252** | **225 (89.3%)** | **209 (82.9%)** | | 345 | | 3 of 12 | **avg 0.0030** |

| Language | Certain | Tolerant | Strict |
|---|---|---|---|
| English (G01-G03) | 89 | 89 (100%) | 81 |
| Chinese (G04-G06) | 61 | 46 (75.4%) | 45 |
| Japanese (G07, G08, G12) | 64 | 56 (87.5%) | 51 |
| French (G09) | 25 | 25 (100%) | 25 |
| Spanish (G10, G11) | 13 | 9 (69.2%) | 7 |
Per-photo average (each photo weighs the same): tolerant 86.8%, strict 81.4%. Without G06: tolerant 214 of 227 = 94.3%.
Handwriting vs print: handwritten or chalk photos G01, G04, G07, G08, G10, G11, G12 read 107 of 120 certain dishes (89.2%); printed photos G02, G03, G05, G06, G09 read 118 of 132 (89.4%).

## Cost and time (counted tokens, prices Unverified)
Prices used (the same as F's report): input US$0.30 and output US$2.50 per million tokens for lite. Average US$0.0030 per menu (US$0.0009 to 0.0064). Time per menu: OCR 5.7 s + blur 0.5 s (Node) + cloud 4.9 s = about 11.1 s. Flash was not called, so the cost of the full route (lite + flash on 3 photos) is not measured; estimate with F's 11.9 x lite on 3 of 12: about US$0.0030 + 3/12 x 0.0185 = US$0.0076 per menu (Unverified).

## Faces and people blurred (boxes from the detectors; I did not view each blurred photo)
| Photo | Person boxes | Face boxes | What the photo shows |
|---|---|---|---|
| G01 | 0 | 0 | no person |
| G02 | 3 | 1 | two staff members (one face, one back) |
| G03 | 2 | 1 | a hand and a lap; extra boxes likely false |
| G06 | 1 | 2 | a person at the left edge; face boxes likely false (Unverified) |
| G07 | 2 | 2 | two staff members |
| G09 | 1 | 1 | a hand |
| G10 | 0 | 1 | no person; face box is a false hit on the chalkboard (Unverified) |
| G11 | 0 | 2 | no person; two false hits (bottle, board) (Unverified) |
| G12 | 1 | 0 | a head from behind (person box found, no face) |
| G04, G05, G08 | 0 | 0 | no person (G08: fingers at the edge) |
Face and person detectors found the people in G02, G07 and G12. False boxes on G10 and G11 cost nothing visible in the read (they hit no text, Unverified: not compared pixel by pixel).

## Escalation (rule k = 9.5, unchanged)
List: G02, G03, G05 (written to runs/flash-todo.txt for the main session; no flash call today). Lite read all three in full (17/17, 53/53, 12/12), so flash cannot add anything there on these keys: the rule spends flash on 3 photos with no gain. The lite misses sit in G06 (14), G08 (3), G12 (5), G10 (2), G11 (2) and G04 (1): none of them is below 9.5 dishes per 1000 characters, so the rule does not catch them. Bound for the route with flash: 225 of 252 (89.3%) if flash adds nothing; flash cannot lift it above 89.3% unless it reads dishes the rule did not select (it only sees G02, G03, G05).

## Caveats (one line each)
- G06 is 14 of the 27 misses: the key has the Chinese name, the model appended the choices printed on the same line ("紅酒焗牛脷 飯／意粉"); a key-style effect like F07 and F10, not a missed dish. Reported as is; no re-scoring.
- G10 "Sopa de tornillo de atún y queso" / "Chiles chipotle rellenos": the model moved the words "de atún y queso" to the soup line, a read error on one handwritten board.
- G11 (photo rotated about 50 degrees) lost "Ensalada gulas" (read as "ENSALADA GURMET"); 4 of 8 strict.
- G12 and G04 are dense handwriting: keys carry 10 and 3 uncertain dishes (not counted); the counted dishes are the clearer ones, which favours the read rate.
- G09 repeats seven names in three sections; the model returned 75 rows (it also listed drinks), all 25 key dishes found; rows beyond the key are not penalised by this scorer.
- Keys: written by me, checked by one non-Claude reader (Codex, images only, blind to model reads), disputes decided by me with crops (RECONCILE.md). Codex confirmed 255 of 274 entries (93.1%); I accepted its spelling findings, its drink finding on G05 and G09 (G09 Milkshake set uncertain) and most missing-dish findings; I did not add the four Classic Dishes price options on G03, and the two crossed-out G06 items became uncertain instead of certain (exact counts per photo in RECONCILE.md).
- Sample: 12 photos, 252 certain dishes, one run, one scorer; the 95% range on 252 dishes is about plus or minus 4 points. Run-to-run noise on lite is 2 to 3 points (F run, OR15).
- Spanish/French/Italian slot: no Italian photo found in free search (2 Spanish, 1 French); photo spread: English 3, Chinese 3, Japanese 3 (one more than asked), Spanish 2, French 1.
- Handwriting split counts G01 (clear chalkboard) as handwritten; the two classes read the same within noise.
