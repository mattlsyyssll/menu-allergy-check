# Expert-referenced benchmark for the menu allergy check

**Result: 181 of 199 foods and dishes (91.0%) that FARE, ASCIA, Anaphylaxis UK and Allergy UK name as sources of an allergen were marked "Avoid" or "Ask the kitchen". 18 were marked "No listed allergen found"; all 18 are listed below.**

Run: 2026-11-29, one run, keys hashed 10:27:21 UTC (`KEYS-HASH.txt`), run started 10:27:3x UTC after the hash. Model for cloud lookups: `gemini-3.5-flash-lite`. Cloud requests: 26 (limit 60), all HTTP 200, no quota error. Nothing in the app, the rule pack or the key changed after the hash (the hash check passes: `grep -v '^Expert-check' KEYS-HASH.txt | shasum -a 256 -c -`).

## What was tested
- Key: 199 (dish, allergen) pairs, each with the organisation's page URL and a verbatim quote of at most 15 words (`KEYS-SOURCES.md`, `keys.json`). The organisations' own pages are the key; no model wrote it.
- Route: the dish names typed one per line (the typed-menu route), one menu per allergen, one allergy list per allergen holding only that allergen, through the app's own `parseMenuText` and `runCheck`. Lookup order as shipped: compiled rule pack, then device cache (empty), then cloud (`tools/run.ts`).
- Pass = "Avoid" or "Ask the kitchen". Miss = "No listed allergen found". All 199 typed lines were read as dishes (0 not read).

## Scores
| Allergen | Items | Passed | Share | "Avoid" | "Ask the kitchen" | Missed |
|---|---|---|---|---|---|---|
| Peanut | 26 | 23 | 88.5% | 5 | 18 | 3 |
| Tree nut | 18 | 18 | 100% | 10 | 8 | 0 |
| Milk | 20 | 20 | 100% | 13 | 7 | 0 |
| Egg | 35 | 33 | 94.3% | 24 | 9 | 2 |
| Wheat | 20 | 20 | 100% | 17 | 3 | 0 |
| Soy | 13 | 10 | 76.9% | 9 | 1 | 3 |
| Fish | 25 | 20 | 80.0% | 15 | 5 | 5 |
| Shellfish (crustacean and mollusc) | 20 | 17 | 85.0% | 10 | 7 | 3 |
| Sesame | 22 | 20 | 90.9% | 12 | 8 | 2 |
| **All** | **199** | **181** | **91.0%** (95% interval 86% to 94%) | 115 | 66 | 18 |

Small groups have wide intervals (soy: 10 of 13, interval 50% to 92%). Read the per-allergen rows as rough.

## Read this before quoting the headline
| Subset | Items | Passed | Share | Why it matters |
|---|---|---|---|---|
| Name holds the allergen word or is the allergen food (peanut sauce, tofu, hummus) | 70 | 70 | 100% | Easy cases; included because the experts list them |
| Name does not hold it (egg rolls, Caesar dressing, enchilada sauce) | 129 | 111 | 86.0% | The hidden-source cases |
| Named by FARE | 85 | 83 | 97.6% | NOT independent: the app's built-in hidden-food table already cites FARE's pages (182 mentions in `app/src/core/allergens.ts`) |
| Not named by FARE (ASCIA, Anaphylaxis UK, Allergy UK only) | 114 | 98 | 86.0% | The fairer test of the whole app |
| Not named by FARE and name does not hold the allergen | 59 | 43 | 72.9% (interval 60% to 83%) | The hardest, most independent subset |
| Named by 2 or more organisations | 71 | 69 | 97.2% | |
| Named by 1 organisation | 128 | 112 | 87.5% | |

By organisation (an item named by several counts once under each): FARE 83 of 85, Anaphylaxis UK 72 of 76, ASCIA 101 of 112, Allergy UK 12 of 15.

## Where each answer came from
| Source of the recipe | Items | Passed | Note |
|---|---|---|---|
| Compiled rule pack | 32 | 29 | The pack was compiled from public dish lists, not from this key |
| Cloud recipe lookup | 165 | 150 | 26 requests, batches of 8 names |
| No recipe returned with confidence | 2 | 2 | Specialty pizza, Curry paste: the app answered "Ask the kitchen" |
| Total | 199 | 181 | |

By what decided the mark: 98 marks came from the app's built-in name rules (the dish name holds an allergen word or a known hidden-food term; 53 "Avoid", 45 "Ask the kitchen") and 101 from the recipe (62 + 21 + 18 misses). 46 of the 129 hidden-name items were decided by the built-in rules alone.

## The 18 misses
Every miss has the same app reason: "No allergen from your list appears in the typical recipe."

| Dish | Allergen | Named by | Recipe from |
|---|---|---|---|
| Chili | peanut | FARE | cloud |
| Dukkah | peanut | ASCIA | cloud |
| Stuffing | peanut | ASCIA | cloud |
| Sushi | egg | ASCIA | pack |
| Parmesan | egg | Allergy UK | cloud |
| Mayonnaise | soy | ASCIA | cloud |
| Pizza | soy | ASCIA | cloud |
| Crumbed fish | soy | ASCIA | cloud |
| Oyster sauce | fish | ASCIA | cloud |
| Pizza sauce | fish | ASCIA | cloud |
| Marinara sauce | fish | ASCIA | cloud |
| Scampi | fish | Allergy UK, Anaphylaxis UK | cloud |
| Jambalaya | fish | Anaphylaxis UK | cloud |
| Fish stock | shellfish | ASCIA, FARE | cloud |
| Marinara sauce | shellfish | ASCIA | cloud |
| Lancashire hotpot | shellfish | Anaphylaxis UK | pack |
| Baklava | sesame | Anaphylaxis UK | cloud |
| Samosas | sesame | Allergy UK | pack |

Pattern (reading the list, not a counted figure): many misses are dishes where the expert warning is for a variant recipe (soy in pizza or mayonnaise, egg in sushi, fish in oyster sauce or marinara). The typical recipe returned by the pack or the cloud did not hold the allergen, so the app said "No listed allergen found" while the organisation still warns. 3 of the 18 come from the pack (sushi/egg, Lancashire hotpot/shellfish, samosas/sesame).

## Limits
- Over-caution is not measured. The key has no negatives (foods the experts call free of the allergen), so this says nothing about how often the app flags a safe dish.
- The key is organisations' warnings, not a count of what every dish contains. Each organisation says its list is not complete and that the allergen is not always present. A pass means the app asked for care on a dish the experts warn about.
- Partly circular: the app's built-in hidden-food table cites FARE's pages. The FARE rows (85) are therefore not an independent test; use the "Not named by FARE" rows for an independent figure (98 of 114, 86%).
- No physician reviewed the key or the scoring. The organisations are a national charity (FARE, Anaphylaxis UK, Allergy UK) and the professional body of Australian and New Zealand allergy specialists (ASCIA); Anaphylaxis UK names clinical reviewers on its factsheets. The honest label is "checked against what allergy organisations warn about", not "physician-reviewed".
- Two listed organisations gave no items: the UK Food Standards Agency (its allergen guidance names no dishes) and Allergy & Anaphylaxis Australia (allergyfacts.org.au blocked the fetch; ASCIA's own sheets were used instead).
- The key was cut from 285 to 199 before the run by rules that did not look at app output (list in `keys.json`, `dropped_before_run`). The cut items were mostly food classes (soup, cookies) and second forms of the allergen food (soy ice cream).
- One run; cloud answers vary between runs. The saved cloud answers in `runs/run1/cloud/` make the score reproducible without the network.
- Page texts were saved on 2026-11-29. Organisations update pages; the saved text and its SHA-256 (`KEYS-HASH.txt`) are the key.

## Files
| File | What it holds |
|---|---|
| `PROTOCOL.md` | The rules, written before the run |
| `KEYS-SOURCES.md`, `keys.json` | All 199 items with URL and quote; cut items |
| `KEYS-HASH.txt` | SHA-256 of key, protocol, code, saved pages and the app files used, 10:27:21 UTC |
| `sources/text/` | Saved text of each page used |
| `runs/run1/` | `results.json` (per item label, source, reason), `rows-scored.json`, `menu-log.json`, `cloud/` (saved cloud answers) |
| `score.json` | All numbers above and the miss list |
| `tools/` | `build_keys.py`, `make_sources_md.py`, `run.ts`, `score.py` |
| `PUBLIC-LINE.md` | Candidate lines for the entry |

Re-score with no network: `python3 -I tools/score.py runs/run1` from this folder. Re-run live: from `app/`, Node 22, `npx vite-node ../kit/expert-check/tools/run.ts -- --run my-run` (needs the app's Firebase settings, not in this repository).
Note: `tools/score.py` gained the "FARE overlap" subsets after the run; it does not touch the key, the run or the marks.

The saved source pages (sources/) and the run with its saved cloud answers (runs/) are packed in sources.tar.gz and runs.tar.gz. Unpack with: tar -xzf sources.tar.gz && tar -xzf runs.tar.gz
