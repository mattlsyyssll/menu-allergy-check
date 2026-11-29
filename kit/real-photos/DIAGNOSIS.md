# Diagnosis of the real-photo run (build 9c, 14 photos)

Source: `kit/runs/saved/real-photos-build9c.json` (deviceReads, attempts, per-list rows) and `keys.json`. Made by `scripts/real-diagnose.ts` (`npx vitest run tests/real-diagnose.test.ts` with `REAL_RUN`, `DIAG_OUT`, `DIAG_SIZES`). Everything below is counted from the saved run. What is a guess is marked "Unverified".

## Result in one block

Baseline on R01 to R14 (certain key dishes, 251): strict 55 (21.9%), tolerant 85 (33.9%, threshold 0.8 set before looking), build 9c scorer 104 (41.4%). 166 certain dishes are missed under the tolerant metric; each got one cause:

| Cause | Missed dishes | Where it concentrates |
|---|---|---|
| not read at all (no read name within ratio 0.5; skipped or replaced) | 77 | R14 26, R11 20, R07 10: 56 of 77 are in three long menus |
| characters misread (best ratio 0.5 to below 0.8) | 66 | R11 15, R10 11, R07 9, R02 6, R03 6, R12 6, R06 5 |
| name merged with description or next dish | 23 | R08 11, R06 5 |
| device timeout, no usable read | 0 (see below) | R08 and R14 |

Top 3 causes: (1) dishes never read, 77, mostly long menus of 28 to 45 dishes; (2) characters misread, 66, in handwriting, angle and small print; (3) name merged with its description, 23, prompt behaviour ("name exactly as printed" returns the whole line).

## Cause by cause

1. Long menus (omission and repetition). Menus with 21 or more certain dishes (R06, R07, R10, R11, R12, R14) hold 182 of 251 certain dishes and give 64 found (35%); the other 69 dishes give 21 found (30%). Not-read misses are 60 of 77 in those six menus. R07's raw read had 38 names (28 after the app drops same-name repeats), with repeats ("Sausage Roll" 3 times, "Sausage & Chips" 3 times) and the drinks board; R14 returned 59 names, 55 of them extra. One call with all dishes makes the model repeat, skip or invent. Tiling cuts each call to fewer dishes.
2. Small print after downsizing: Unverified. Proxy (image pixels per key dish at 1280 px): the six menus under 50,000 px per dish find 64 of 182 (35%); the rest find 21 of 69 (30%). The proxy does not separate them, so this run does not show that size alone is the cause. Facts that matter: the kit files are already shrunk to 1920 px by Commons; the originals are 2.5 to 4 times larger (R07 8160x6144, R08 6144x8160, R10 4080x3060, R14 4032x3024; column "Original px" below). A phone photo reaches the app at 3000 to 4000 px and is cut to 1280, a scale of 0.3 to 0.4. The kit run used scale 0.5 to 0.67, so the real app probably loses more than this run shows. The only way to test this is the A/B in RUNS.md.
3. Handwriting, glare, angle: the misread group. R02 (sun and shadow) read "ASSiETTE DU TARSAEIAU", R03 (angle) "Riz d'Hibernelle" for "Nids d'hirondelle", R13 (colour chalk) "黑板牛似板反" for "黑椒牛仔粒飯". Chalk or handwritten photos (R01 to R04, R07, R09, R12, R13) find 32 of 94 (34%); printed ones 53 of 157 (34%). No difference by type; the misread cause is spread over both.
4. Columns and order. R14 has two tables side by side with number and price columns; the second read gave 58 names of which most are fragments ("羊上", "蛇", "花", "肉"). R06 has Spanish and English columns, and 25 of 29 were read, so two columns alone do not break it. Tiling by column halves is the test.
5. Script. R13 and R14 came back in Simplified characters for Traditional menus (反 for 飯, 猪 for 豬). The tolerant metric folds Simplified to Traditional so this is counted as a read; the app's later steps get Simplified text, which may change the label rules and the cloud lookup. Prompt v2 asks to keep Traditional.
6. Timeouts. R08: both attempts hit 90 s; a read of 20 dishes (5,124 characters) arrived later, so the status was "error" while the data existed (names include descriptions: 11 merged misses). R14: first read of 88 names (10,603 characters) arrived after the first 90 s timeout and was thrown away; the retry got 58 garbled names. Output length is the cost: a reply with ingredient lists and English names for 20 to 88 dishes takes more than 90 s on this Mac. Per-part timeouts and shorter replies (`schema=lite`) address it.
7. Prompt behaviour: name field merges the description (R08 11, R06 5, R09 2: 23 misses), and the model reads the drinks board as dishes (R07). Prompt v2 asks for the dish title only.
8. Key limits. The key lists food dishes only; R07 key has the food board but the model also read the drinks board (several extra names that are real menu items). Extra reads (198 in total) are not all errors.

## Per photo

Tolerant match: character ratio at or above 0.8 after normalising and folding Traditional to Simplified. Each missed certain key dish gets exactly one cause (first rule that fits):

- timeout: the menu hit a device timeout (90 s, twice): the whole read was lost or late
- script: Chinese read as Simplified for a Traditional menu and the characters also differ
- merged: a read line holds the key name plus other text (description or the next dish)
- misread: a read name is close (character ratio 0.5 to below 0.8): characters misread
- not-read: no read name is close (best ratio below 0.5): the dish was skipped or replaced

| Menu | Photo | Stored px | Scale to 1280 | Original px | Certain | Found (tolerant) | Missed: timeout | script | merged | misread | not read | Extra reads | Dishes read | Image px per key dish (at 1280) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| R01 | chalkboard, one board, 4 dishes, handwriting | 1920x2399 | 0.53 | 2888x3608 | 3 | 3 | 0 | 0 | 0 | 0 | 0 | 1 | 4 | 327817 |
| R02 | A-frame chalkboard, street, sun and shadow | 1920x2560 | 0.50 | 3024x4032 | 14 | 5 | 0 | 0 | 1 | 6 | 2 | 10 | 15 | 87771 |
| R03 | two wall chalkboards photographed at an angle | 1920x2560 | 0.50 | 2592x3456 | 12 | 1 | 0 | 0 | 0 | 6 | 5 | 10 | 11 | 94523 |
| R04 | large chalkboard, French with Vietnamese dish names, colour chalk | 1920x2590 | 0.49 | 2510x3386 | 9 | 6 | 0 | 0 | 1 | 0 | 2 | 9 | 15 | 134952 |
| R05 | laminated menu card photographed at a slant, page cut off at the left and bottom | 1200x1600 | 0.80 | 1200x1600 | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 2 | 8 | 153600 |
| R06 | printed board, Spanish left column and English right column, glare on the left | 1920x2560 | 0.50 | 2448x3264 | 29 | 19 | 0 | 0 | 5 | 5 | 0 | 9 | 28 | 42372 |
| R07 | wide shot of two ceiling-hung chalkboards behind a counter; text small and far away | 1920x1446 | 0.67 | 8160x6144 | 21 | 2 | 0 | 0 | 0 | 9 | 10 | 25 | 28 | 44069 |
| R08 | printed menu page held in a hand, plastic sleeve, 4 set menus | 1920x2550 | 0.50 | 6144x8160 | 14 | 1 | 0 | 0 | 11 | 0 | 2 | 12 | 13 | 88116 |
| R09 | chalkboard with flowers hiding the start of the first lines | 814x1200 | 1.00 | 814x1200 | 4 | 0 | 0 | 0 | 2 | 0 | 2 | 7 | 7 | 139543 |
| R10 | large printed board, Chinese and English lines, photos, a statue hides the lower right | 1920x1440 | 0.67 | 4080x3060 | 31 | 16 | 0 | 0 | 1 | 11 | 3 | 13 | 31 | 33211 |
| R11 | two scanned menu pages, French with English at the right edge (cut off on the left page) | 1920x1931 | 0.66 | 3933x3955 | 45 | 9 | 0 | 0 | 1 | 15 | 20 | 21 | 30 | 36201 |
| R12 | wall chalkboard, handwriting, dialect names, a person visible at the right | 1920x2550 | 0.50 | 3072x4080 | 22 | 14 | 0 | 0 | 1 | 6 | 1 | 11 | 26 | 49345 |
| R13 | two wall chalkboards, colour chalk handwriting, variant character 反 for 飯 | 1920x1394 | 0.67 | 3427x2489 | 9 | 1 | 0 | 0 | 0 | 4 | 4 | 13 | 14 | 118955 |
| R14 | printed paper menu on a dark counter next to chopsticks, two tables with prices | 1920x1440 | 0.67 | 4032x3024 | 34 | 4 | 0 | 0 | 0 | 4 | 26 | 55 | 59 | 35109 |
