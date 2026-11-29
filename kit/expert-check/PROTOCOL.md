# Protocol: expert-referenced benchmark (written before any app run)

Question: when the app labels foods and dishes that national allergy organisations themselves name as (hidden) sources of an allergen, how many does it flag?

## The key
- Each item is one (dish or food name, allergen) pair taken from a page of FARE, ASCIA, Anaphylaxis UK or Allergy UK. Each item has the page URL and a verbatim quote of at most 15 words. `tools/build_keys.py` checks every quote against the saved page text in `sources/text/` and stops if one is missing.
- Only food or dish names that appear on a menu (satay, pesto, Caesar dressing, hollandaise). Not ingredient lists (casein, albumin).
- Allergens: peanut, tree nut, milk, egg, wheat, soy, fish, shellfish (crustacean and mollusc), sesame.
- Spelling fixed only where the source has a typo (Carponata is typed Caponata). Dish names are otherwise the source's own words, singular or plural as printed.
- The key was cut from 285 to 199 items BEFORE any app run, by three rules that do not look at app output: the expert's wording is a food class, not a dish (soup, cookies); the name is the allergen food itself in a second form (soy ice cream, buttermilk); a few weakest duplicates. The cut items are listed in `keys.json` under `dropped_before_run`.
- Items whose name contains the allergen word or is the allergen food (peanut sauce, tofu, hummus) are flagged `obvious_name`. They are scored with everything else and also reported as a separate subset, so the headline cannot be read as only "hidden" cases.

## The run
- Menu = the dish names of one allergen typed one per line, through the app's typed-menu route (`parseMenuText`, then `runCheck` with `textMenu`). One menu per allergen, one allergy list per allergen holding only that allergen (shellfish = crustacean + mollusc).
- Lookup order as shipped: compiled rule pack (`public/rules/pack-v1.json`) first, then the device cache (empty, not saved), then the cloud recipe lookup (model `gemini-3.5-flash-lite`, same prompt and reply format as the app, same Firebase REST path and App Check debug token as `kit/referee/tools/score.ts`). Names are sent in the app's own batches of 8.
- One run. Cloud requests capped at 55 (limit was 60). If a quota error appears the run stops and the report says so.
- Nothing in the app, the pack or the key changes after the key hash is written. No tuning.

## The score
- Pass = the app marks the dish "Avoid" or "Ask the kitchen" for the list holding only that allergen.
- Miss = "No listed allergen found". A dish the typed-menu reader did not return as a dish counts as a miss (label `not_read`).
- Per item the report records where the answer came from (pack, device, cloud) and the app's own reason.
- Not measured: over-caution. The key has no negatives (dishes the experts say are free of the allergen), so it says nothing about how often the app flags a safe dish.
- Not claimed: that the organisations' lists are complete, or that a pass means the dish is unsafe. Each organisation says its list is not complete and that an allergen is not always present in these foods.
