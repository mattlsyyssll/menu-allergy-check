# OR12 development results (R01-R14, 251 certain dishes, tolerant scorer)

| Run | Flags | Tolerant | Strict | Report |
|---|---|---|---|---|
| base | build 9c defaults | 73/251 (29.1%) | | REPORT-or12-base.md |
| C1 | prompt=v2 schema=lite maxpx=1920 late=keep | 101/251 (40.2%) | | REPORT-or12-c1.md |
| C2 | C1 + local=1 | 104/251 (41.4%) | 71/251 (28.3%) | REPORT-or12-c2.md |
| C3 | C2 + tiles=auto2 | 126/251 (50.2%) | 90/251 (35.9%) | REPORT-or12-c3.md |
| C4 | C2 + tiles=2 | 134/251 (53.4%) | 98/251 (39.0%) | REPORT-or12-c4.md |
| C5 | C3 + contrast=1 | 128/251 (51.0%) | 98/251 (39.0%) | REPORT-or12-c5.md |

Choice (OR12-CHOICE.md, rule fixed before runs): C4. C1 rejected on label safety (-7.2 points). Held-out H01-H10 run once with C4 flags started 09:55 UTC (save held-or12-chosen).

Held-out H01-H10, run once (C4 flags): tolerant 79/147 (53.7%) vs build 9c 71/147 (48.3%); strict 38.1% vs 32.0%; flagged of needing a flag 79.2% vs 73.0%; 0 errors; 0 image-like requests. OR12-HELD-TOTALS.md.
Pending (main session, after OR18 releases build/app): set APP_DEFAULT_FLAGS in src/reading.ts to C4 flags per OR12-PLAN.md "Making the chosen config the app default"; schema=lite stops reading printed ingredient lists from the photo, so the page wording must say so.
