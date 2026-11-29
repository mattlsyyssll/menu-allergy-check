# Dry run of the runner on one earlier photo (set 3, P01), 2026-11-28

Command: `E2E_DIR=<kit>/real-photos-fresh3 E2E_IDS=P01 E2E_OUT=<kit>/real-photos-fresh4/e2e/dryrun-P01` with the run command of PROTOCOL.md (Node 22.23.4). Photo: an OLD set-3 photo; no Q photo was touched.

| Check | Result |
|---|---|
| Path | runCheck -> privateReadDevice (blur_image_text_cloud, prompt v2) -> bundle OCR + blur -> boundary -> two lite requests -> processPrivateReplies -> parseMenuJson (cap 150) |
| Run state | stage `done`, no warnings, no fallback (`fellBackToLocal` false, `blurFailed` none), `secondReadSent` true |
| Dishes read | 18 of 18 key dishes (tolerant 18/18, strict 18/18); same as OR26 set 3 P01 (18/18) |
| OCR | 27 lines, 1024 chars sent, 0 lines dropped, 0 persons, 0 faces blurred |
| Cloud | 2 requests (text+image 1698 prompt / 516 out tokens; image only 1307 / 541), 4.3 s cloud time (longer of the two, they run together) |
| Cost | US$0.0035 for the photo (counted tokens, prices Unverified); OR26 had 0.0035 for P01 |
| Device time | OCR 16.0 s, total 21.7 s in Node (a phone is different) |

Raw: `e2e/dryrun-P01/e2e-run.json`, `e2e/dryrun-P01/e2e-score.json`. Calls spent: 2 lite requests.
