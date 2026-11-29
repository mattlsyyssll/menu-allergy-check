# OR15 protocol (written 2026-11-27 before any read run on F01-F12)

Owner's target (DECISIONS row 160): "it needs to be like 90%+ and with low costs and still private, this is the point of hackathon".

## Fixed before the fresh run
- Photos: F01-F12 (SOURCES.md). Keys: keys.json, hashed with the 12 photos in KEYS-HASHES.txt at 2026-11-27 08:40 UTC, before any model read of these photos. The keys were written from the photos by looking at them; no model output of F01-F12 was seen.
- Scorer: `app/scripts/real-score.ts`, tolerant and strict, certain dishes only (uncertain dishes are not counted), same as R and H sets.
- Route: on-device text recognition (PP-OCRv4, three views, 2560 px copy; `kit/ocr-cache/tools/paddle3.mjs`, which reproduces ocr-e1-dev.json byte for byte on R01) -> blur of persons (YOLOX-s, threshold 0.12) and faces (YuNet, threshold 0.5, windows of 640 px, boxes 35% larger) on the 2560 px copy (`kit/ocr-cache/tools/faces2.mjs`, same functions as `app/src/redact.ts`) -> ONE request with the blurred photo and the OCR lines, prompt v2 (`tools/cloud2.mjs`, PROMPT default) -> lite model `gemini-3.5-flash-lite`.
- Escalation rule (chosen on development R01-R14 only, see below): after the lite read, escalate to `gemini-3.5-flash` (same blurred photo, same text) when ANY of: the lite call failed or its reply is not valid; the lite read has fewer than 3 dishes; the lite read has fewer than **k = 9.5 dishes per 1000 characters** of recognised text (text under 300 characters is not judged; text counted up to 8000 characters). Nothing else decides. The same rule is `escalationReason()` in `app/src/privateRead.ts`.
- One run. No prompt, rule, threshold or key change after the first fresh result is seen. A failed call (rate limit, network) is repeated unchanged; the repeat is reported.
- Order: lite on all 12 (500 per day on the free tier); the escalation set follows from the rule and the lite replies; flash calls for the escalation set only, on a quota day (limit 20 per day on the free tier; resets about 08:00 UTC). As of 2026-11-27 08:50 UTC the flash quota of the day is used up (HTTP 429, "generate content requests per day limit exceeded on Free Tier", model gemini-3.6-flash alias of gemini-3.5-flash): the flash part of the fresh run waits for 2026-11-28 08:00 UTC. Plan for that day, at most 20 calls: escalation set of the fresh run (at most 12; the rule is expected to escalate about 3), then the six missing development flash calls R08, R09, R11, R12, R13, R14 (R09 and R11 first, they are in the rule's escalation set on development).
- Claim: only if the fresh-set rate of the chosen route (lite with flash escalation, all 12 photos) is at least 90.0% tolerant. The exact line is in REPORT.md in that case only.

## How k was chosen (development R01-R14 only)
Signal: dishes read by lite per 1000 characters of recognised text (lite run e1b, 2560 px blurred photos, prompt v2; OCR text of `ocr-e1-dev.json`). Lite alone reads 207 of 251 certain dishes (82.5%), cost US$0.0025 per menu. Flash is measured on 8 of 14 photos only (R01-R07, R10: 112 of 123 = 91.1%, lite 111 of 123 on the same 8; flash average US$0.026 per menu, 11.9 times lite).

| Photo | Certain dishes | Lite read | Lite misses | Dishes per 1000 chars | Flash read (measured) |
|---|---|---|---|---|---|
| R01 | 3 | 3 | 0 | 13.1 | 3 |
| R02 | 14 | 12 | 2 | 13.3 | 12 |
| R03 | 12 | 12 | 0 | 10.7 | 12 |
| R04 | 9 | 5 | 4 | 8.6 | 6 |
| R05 | 4 | 4 | 0 | 12.6 | 3 |
| R06 | 29 | 25 | 4 | 11.2 | 25 |
| R07 | 21 | 20 | 1 | 17.6 | 21 |
| R08 | 14 | 14 | 0 | 17.1 | not measured |
| R09 | 4 | 3 | 1 | 7.8 | not measured |
| R10 | 31 | 30 | 1 | 14.3 | 30 |
| R11 | 45 | 27 | 18 | 7.8 | not measured |
| R12 | 22 | 22 | 0 | 30.8 | not measured |
| R13 | 9 | 8 | 1 | 45.2 | not measured |
| R14 | 34 | 22 | 12 | 14.2 | not measured |

| k (dishes per 1000 chars) | Photos escalated | Lite misses inside them (of 44) | Average cost per menu (flash cost of unmeasured photos estimated as 11.9 x lite) |
|---|---|---|---|
| 7 | none | 0 | US$0.0025 |
| 8 | R09, R11 | 19 | US$0.0072 |
| **9.5 (chosen)** | R04, R09, R11 | 23 | **US$0.0082** |
| 11 | R03, R04, R09, R11 | 23 | US$0.0097 |
| 13 | R03, R04, R05, R06, R09, R11 | 27 | US$0.0136 |
| 15 | 10 of 14 | 42 | US$0.0232 |

Reason: 9.5 is the largest k that adds no photo without a lite miss (11 adds R03, which lite read in full). It catches three of the four photos with the worst lite read (R04, R11 and R09) at 21% escalation. It does NOT catch R14 (dense Chinese table, lite 22 of 34, 14.2 dishes per 1000 chars): the signal cannot see it. Caveats: 14 photos, one threshold fitted to them (overfit risk); the ratio of read dishes to OCR dish-like lines named in the brief was tried first and does not separate (R14 1.16 and R03 0.20 point the wrong way), so it was dropped; flash gain on development is measured only on R04 (+1 dish).
