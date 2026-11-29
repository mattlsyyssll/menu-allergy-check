# OR12 choice (made by tests/or12-choose.test.ts, rule fixed in OR12-PLAN.md)

| Run | Strict | Tolerant | Flagged of needing a flag | Menus with error | Timeouts | Seconds | Cloud requests with image-like data | Safety check |
|---|---|---|---|---|---|---|---|---|
| real-or12-base | 46 (18.3%) | 73 (29.1%) | 194 of 360 (53.9%) | 1 | 11 | 1758 | 0 | baseline |
| real-or12-c1 | 70 (27.9%) | 101 (40.2%) | 224 of 480 (46.7%) | 0 | 5 | 915 | 0 | REJECT: flagged of needing a flag fell 7.2 points (limit 3.0) |
| real-or12-c2 | 71 (28.3%) | 104 (41.4%) | 362 of 495 (73.1%) | 0 | 7 | 1242 | 0 | pass |
| real-or12-c3 | 90 (35.9%) | 126 (50.2%) | 354 of 596 (59.4%) | 0 | 0 | 1123 | 0 | pass |
| real-or12-c4 | 98 (39.0%) | 134 (53.4%) | 359 of 604 (59.4%) | 0 | 2 | 696 | 0 | pass |
| real-or12-c5 | 98 (39.0%) | 128 (51.0%) | 393 of 608 (64.6%) | 0 | 2 | 1544 | 0 | pass |

Chosen: **real-or12-c4** (tolerant 134 of 251).
