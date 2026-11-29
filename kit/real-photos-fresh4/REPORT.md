# OR28 set 4 (Q01-Q12): one run of the shipped photo path, 2026-11-28

**Claim (exact):** On a new, untouched set of 12 real restaurant menu photos (248 certain dishes, keys hashed before any read), the shipped private photo path (runCheck -> privateReadDevice, blur + device OCR + two gemini-3.5-flash-lite reads, run in Node with only the HTTP transport and canvas as harness) read **239/248 = 96.4% tolerant and 229/248 = 92.3% strict**.

Route: frozen hash `11c7ed3f...46bacb8` (route-hash.sh); re-run before the run, same value; re-run after, same value. Settings: blur_image_text_cloud, prompt v2, flash-lite, escalation off. 24 lite requests, 0 retries, 0 errors, 0 fallbacks, no change to anything after the run.
Harness: see PROTOCOL.md (shipped: runCheck, privateReadDevice, boundary, request builders, bundle OCR/blur, parseMenuJson cap 150, scorer; harness: Node canvas, engine wiring copied from main.ts, REST transport; off: recipe step, Nano).

| Photo | Lang | tolerant | strict | keys | dishes returned | persons/faces blurred | lines dropped | cloud s | US$ |
|---|---|---|---|---|---|---|---|---|---|
| Q01 | en | 35 | 34 | 35 | 35 | 0/0 | 0 | 6.2 | 0.0072 |
| Q02 | en | 6 | 6 | 6 | 11 | 2/0 | 0 | 19.8 | 0.0026 |
| Q03 | en | 19 | 16 | 19 | 40 | 1/3 | 3 | 4.4 | 0.0050 |
| Q04 | zh | 42 | 42 | 43 | 47 | 0/10 | 1 | 7.3 | 0.0075 |
| Q05 | zh | 53 | 53 | 54 | 62 | 0/0 | 0 | 6.3 | 0.0086 |
| Q06 | zh | 36 | 34 | 36 | 56 | 0/0 | 0 | 8.1 | 0.0083 |
| Q07 | ja | 9 | 8 | 11 | 21 | 0/0 | 0 | 5.4 | 0.0032 |
| Q08 | ja | 3 | 3 | 3 | 5 | 3/2 | 0 | 5.0 | 0.0016 |
| Q09 | it | 12 | 12 | 12 | 88 | 0/0 | 0 | 8.7 | 0.0112 |
| Q10 | it | 13 | 13 | 15 | 16 | 0/0 | 0 | 5.6 | 0.0037 |
| Q11 | it | 3 | 3 | 3 | 5 | 0/0 | 0 | 5.6 | 0.0020 |
| Q12 | en | 8 | 5 | 11 | 29 | 6/13 | 5 | 8.6 | 0.0035 |
| **Total** | | **239 (96.4%)** | **229 (92.3%)** | 248 | | | 9 on 3 photos | | |

Per-photo average: tolerant 94.8%, strict 89.7%.
Per language group (Q12 counted as English; Q04-Q06 zh; Q09 with Italian): en 68/71 tolerant, 61/71 strict; zh 131/133, 129/133; ja 12/14, 11/14; it 28/30, 28/30.
Q04 without the 35-topping grid (8 set rows): 8/8 tolerant, 8/8 strict. Whole set without the grid: tolerant 205/213 = 96.2%, strict 195/213 = 91.5%.
Cost per menu US$0.0054 (counted tokens, prices Unverified); cloud time 7.6 s per menu (longer of the two parallel requests; Q02 19.8 s is one slow request).
Boundary: 9 lines dropped on 3 photos (Q03 3, Q04 1, Q12 5). Dishes lost to it: not measured in this run.

Caveats: Q02, Q08, Q11 are very short menus (3 to 6 dishes). Q09 has an unreadable small typed sheet outside the key; Q09 returned 88 dishes against 12 keyed (extras are not penalised by the scorer). Face blur fired 10 times on Q04 (food photos) and 13 on Q12. Q12 is the weakest photo (small captions; 8 of 11 tolerant). Escalation list not computed (not required in Part 2). Files: e2e/e2e-run.json, e2e/e2e-score.json, e2e/extra.json, e2e/run.log, route-files-at-run.txt.
