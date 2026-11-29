# Menu allergy check for a parent

[![checks](https://github.com/mattlsyyssll/menu-allergy-check/actions/workflows/check.yml/badge.svg)](https://github.com/mattlsyyssll/menu-allergy-check/actions/workflows/check.yml)

The menu is public. The child's allergy list, the child's name and the staff's answers never leave the device. Faces and people are blurred on this device before the photo is sent, and text found on them is removed. If the blur cannot run, nothing is sent. The blur can miss a person it does not detect. With no internet nothing is sent: where the browser has Gemini Nano it reads the photo on the device, and where it does not, plain rules split the recognised text. This is hybrid AI, split by data.

The private read finds 239 of 248 dishes (96.4%) with tolerant matching and 229 of 248 (92.3%) with strict matching, on 12 new real menu photos, with the route frozen before any photo was read. The score counts keyed dishes found. Extra rows (duplicates, translations, drinks, sides) are not counted against it. It was measured with a Node harness running the shipped photo path (runCheck and privateReadDevice) with only the HTTP transport and the canvas as harness; browser loading was exercised in a separate real-browser run, listed with the results. Earlier regression runs after changes to the app are listed with the results. 81 automated tests in 11 files check the requests the app sends: none carries an allergy-list item, a name or a staff answer, and a photo goes out only after the blur. The answer keys were fixed before the app read the photos; the photos, keys and scorer are in the public test kit.

One loop for a parent: list, photo, marks with reasons, an open question for the waiter in the kitchen's language, the staff answer noted, the next question when the kitchen cannot confirm, one summary of the meal, a saved visit shown next time.


## Results first
| Test | Photos | Dishes | Read, tolerant matching | Read, strict matching | Cost per menu |
|---|---|---|---|---|---|
| **Set 4: clean test.** New photos, route frozen by hash before any read, private read (two merged reads) | 12 | 248 | 239 (96.4%) | 229 (92.3%) | about US$0.005 (estimated at list prices, price table unverified) |
| Set 3: regression run after changes to the app | 12 | 199 | 184 (92.5%) | 168 (84.4%) | about US$0.005 (estimated at list prices, price table unverified) |
| Set 2: regression run after changes to the app | 12 | 252 | 235 (93.3%) | 217 (86.1%) | about US$0.005 (estimated at list prices, price table unverified) |
| On-device-only mode (desktop Chrome with Gemini Nano; nothing of the photo sent; cloud recipe step on) | 10 | 147 | 79 (54%) | 56 (38%) | photo reading: none (on device); recipe lookup: cloud |
| Restaurant allergen charts, 4 chains, dish names only | 660 dishes | 699 cases with a listed allergen | 651 marked "Ask the kitchen" or "Avoid" (93.1%); peanut 2 of 4 | n/a | n/a |
| See it on your photo: crop of the parent's own photo for each dish, made on the device (photos used to build it, not held-out) | 3 | 97 | 69 crops found; 67 show the dish (checked by eye) | n/a | n/a |
| Shared test vectors, run in Node and in the built page in Chromium (desktop and 375 by 812 touch window) | n/a | 47 vectors | Node: 50 tests pass; browser: 4 checks pass | n/a | n/a |

Set 4 (clean test): 239 of 248 dishes (96.4%) with tolerant matching and 229 of 248 (92.3%) with strict matching, on 12 new photos, route frozen before any read (route hash 11c7ed3fb61d4be420c1c7434b96ded1aef948baefb9bbfb3414a6d4c46bacb8). Node harness running the shipped photo path (runCheck and privateReadDevice) with only the HTTP transport and the canvas as harness; browser loading was exercised in a separate real-browser run, listed with the results. Run date 2026-11-28. Set 3 (regression run after changes, not a clean test): 184 of 199 dishes (92.5%) with tolerant matching and 168 of 199 (84.4%) with strict matching, on 12 photos; build of 2026-11-28 (the route hash was not recorded for this run). Node harness running the shipped code with the Firebase REST transport; browser loading not exercised. Set 2 (regression run after changes, not a clean test): 235 of 252 dishes (93.3%) with tolerant matching and 217 of 252 (86.1%) with strict matching, on 12 photos; build of 2026-11-28 (the route hash was not recorded for this run). Node harness running the shipped code with the Firebase REST transport; browser loading not exercised.

Real browser, set 4: the shipped page was driven in headless Chromium 159.0.8154.6 (desktop-size window; served locally, with the project's App Check debug token for the App Check step) on the same photos: 12 photos finished, 240 of 248 dishes found with tolerant matching (96.8%) and 230 with strict matching, against 239 and 229 for the Node harness; the same keyed dishes were found on 8 of 12 photos (the cloud model's replies differ a little from run to run). Page bundle run: index-D7rqFkVd.js (sha256 ae8072c5...), route hash 11c7ed3f.... Phone-size window (375 by 812 with touch emulation in the same Chromium, not a physical phone), set 4: only 3 of 12 photos were run; on those, 60 of 60 dishes found with tolerant matching, against 57 for the Node harness; the same keyed dishes were found on 1 of 3 photos. People detector (the blur), measured at count level on 10 photos that hold people (people counted by eye, boxes read from the receipt, boxes not matched to positions): 20 of 23 people found (12 of 14 on the set 4 photos), 7 of 7 clear faces, and 23 face boxes where no clear face was seen. The runner, the raw browser output and the comparison are in `kit/browser-run/`.

Answer keys were fixed and hashed before each run. Tolerant matching counts a dish as read when its name equals the key name after folding accents, case, punctuation and Traditional to Simplified Chinese, or is at least 0.8 similar (character edit distance). Strict matching needs the names to be equal after folding accents, case, punctuation and spaces only: no Traditional to Simplified folding and no similarity. Both accept the key's listed alternative names. Both are always shown.

### What the headline counts: extra rows
The score counts keyed dishes found. Extra rows (duplicates, translations, drinks, sides) are not counted against it. The headline is a recovery rate of keyed dishes. It is not the share of returned rows that are real dishes.

Measured (set 4, saved output, tolerant one-to-one matching with the same scorer): 415 rows returned; 239 matched a certain keyed dish and 15 an uncertain keyed dish; 161 matched no keyed dish. A row that matches no keyed dish is not necessarily invented.

Estimated (an outside reviewer, a second AI, compared the unmatched rows with the answer keys and the photographs; the ranges are a judgement, not a measurement; unmatched rows that repeat one real food are counted as occurrences):

| Photo | Rows returned (Measured) | Unmatched rows (Measured) | Estimated: dish names not supported by the photo | Estimated: what the rest are |
|---|---|---|---|---|
| Q06 | 56 | 12 | 1 to 4 | Mostly fish-name fragments, duplicates and corrupted readings. |
| Q07 | 21 | 10 | 0 to 2 | Mostly names with quantities, clipped neighbouring-board text and duplicates. |
| Q09 (small typed sheet, the hardest photo) | 88 | 76 | 0 to 33 | 33 readings of the small sheet were not adjudicated because the original is hard to read; 36 rows are duplicates, translations or headings; 7 are visible salad and potato sides. Real food rows among the unmatched: 7 to 40 (linked to the range on the left, not independent). |
| Q12 | 29 | 17 | 6 to 10 | Mostly corrupted or duplicate names and uncertain alternative names. |
| The other eight photos | n/a | n/a | approximately 0 | Duplicates, translations, drinks, headings, sides and real extras (rice, extra sauce) that the key leaves out. |

Not published as a precision figure: a narrower number needs a legible original or an adjudicated transcription of the small sheet.

Checked against the restaurants' own published allergen charts (4 chains, 660 dishes; the cloud answers saved on 2026-11-26, scored with the app's rules of 2026-11-29): where a chart lists an allergen on the child's list, the app flagged the dish "Ask the kitchen" or "Avoid" in 93.1% of cases (651 of 699; 649 with the earlier rules), with 48 marked "No listed allergen found"; peanut: 2 of 4 cases (0 with the earlier rules). The check measures the dish-name lookup, not photo reading. The on-device-only figure is for desktop Chrome with Gemini Nano, not for a phone.

Reports with every run and every miss: [set 4, the clean test, with its protocol, route hash, runner and raw replies](kit/real-photos-fresh4/REPORT.md), [set 3](kit/real-photos-fresh3/REPORT.md), [set 2](kit/real-photos-fresh2/REPORT.md), the score files in the `e2e` folder of each set, [on-device-only mode](kit/real-photos-heldout/OR12-HELD-TOTALS.md), [charts, with the peanut rule added](kit/referee/REPORT.md), [See it on your photo, crop by crop](kit/w5-crops/README.md), [all five rendered-menu tests](kit/HELD-OUT-RESULTS.md). Answer keys and their hashes are in each folder (`keys.json`, `KEYS-HASHES.txt`).

## For judges: a two-minute path
| Step | Do this | What you see |
|---|---|---|
| 1 | Open https://menu-allergy-check.vercel.app in any browser. Press "Next: menu photo", then "See a recorded run on a real photo (no model needed)". | A stored run on a real menu photograph, labelled as a recording. Every dish has one of three labels and a reason. |
| 2 | On the same screen choose a menu photo (or press "Try a sample menu") and press "Check this menu". | The live path: the people in the photo are blurred on the device, the blurred photo goes to the cloud model twice (once with its text, once alone), the labels are made on the device by fixed rules. |
| 3 | Open "What left this device". | The "What left this device" panel shows the exact text sent for the recipe lookups (the dish names). For the photo read it shows the mode, the model that answered, how many people and faces were blurred, how many text lines found on blurred people were removed, how many characters of recognised text were sent, and that the photo was sent twice. It does not print the recognised text itself. The allergy list is never sent. |
| 4 | Open a dish marked "Ask the kitchen" or "Avoid", press "Talk to the kitchen about this dish". | What is uncertain, one question in the waiter's language with yours underneath, and buttons to record what the staff said. |
| 5 | Type-a-menu route: use "Or type or paste the menu", type dish names one per line, press "Check this typed menu". | The same labels and kitchen questions, in any phone browser. |
| 6 | Open a dish marked "Ask the kitchen", press "Talk to the kitchen about this dish", tap "Kitchen cannot confirm". | The next question for the dish, with "Show this question to the waiter" and the round counter. The mark does not change. |
| 7 | Press "Next: ask the waiter". | "Your check for this meal": every dish with its mark, the question asked and the staff answer, and "Send to the other parent" and "Save this visit". |
| 8 | After a check, tap "Staff say it is not used", press "Next: ask the waiter" and "Save this visit". Check the same dish again. | "Last time (...): the kitchen said it is not used" next to the dish, and the same mark. |
| 9 | After a photo check, open "See it on your photo" under a dish. The recorded run on a real photo works too. | The part of your own photo the dish was read from, the matched text outlined and the text the device read beside it. A dish the device did not find says "Not found in the text this device read; check the menu yourself." and stays in the list. The crop is cut on the device and is never sent. The measured figures and every crop are in `kit/w5-crops/`. |
| 10 | Run the shared test vectors. In `app/`: `npm ci`, `npx vitest run tests/or38-vectors.test.ts` (Node), then `npm run build` and `npm run test:e2e` (the built page in Chromium, desktop and 375 by 812 touch window; needs `npx playwright install chromium` once). | Every vector in `app/tests/vectors/vectors-v1.json` gives the same marks and reason texts in both. The GitHub checks badge runs the same commands. |
| 11 | Open `app/public/rules/pack-v1.json`, or check a menu and open "What left this device". | Compiled rule pack: 2038 dishes compiled once by the same cloud model (gemini-3.5-flash-lite) and the same request the app sends for a live recipe lookup, and shipped as a versioned public file (`app/public/rules/pack-v1.json`). The device looks a dish up in the pack first, so those dish names never leave it. The app ignores a pack made with other request words. On a check, dishes found in the pack show "Recipe: compiled rule pack", and the panel counts them as dishes whose names were not sent. |

## See it work: one meal, start to finish

| | |
|---|---|
| <img src="docs/screens/5-allergy-list.png" width="420" alt="Step one: the parent ticks the child's allergens; the list is saved only in this browser."> | **List.** Tick the child's allergens once. The list stays in this browser. |
| <img src="docs/screens/1-labels-with-reasons.png" width="420" alt="Step three: every dish gets Avoid, Ask the kitchen or No listed allergen found, with the reason and where the recipe came from."> | **Marks with reasons.** Every dish gets a mark and the reason behind it, set on the device by fixed rules. |
| <img src="docs/screens/3d-see-it-on-your-photo.png" width="420" alt="See it on your photo: the dish row shows the crop of the parent's own photo where the dish name was read, outlined."> | **See it on your photo.** Each dish shows where it was read on the parent's own photo, cropped on the device. |
| <img src="docs/screens/3-waiter-question.png" width="420" alt="Step four: the waiter card in the menu's language with the open question for each uncertain dish."> | **Ask the waiter.** One open question per uncertain dish, in the kitchen's language. |
| <img src="docs/screens/3b-follow-up-question.png" width="420" alt="Follow-up: after Kitchen cannot confirm, the next question appears with Show this question to the waiter and reply buttons."> | **Follow up.** When the kitchen cannot confirm, the next question is ready; the answer is recorded and never lowers a mark. |
| <img src="docs/screens/3c-meal-summary.png" width="420" alt="Your check for this meal: each dish with its mark stamp, the staff stamp, the question asked and the answer."> | **Meal summary.** Every dish, its mark, the question and the staff answer, ready to send to the other parent or save. |
| <img src="docs/screens/4-what-left-this-device.png" width="420" alt="What left this device: the receipt of exactly what was sent, with the blur counts."> | **Receipt.** What left the device, in plain words. |

## What it does
A parent photographs a restaurant menu, often in a language they do not read. The app marks every dish it reads against the child's allergy list and ends with a card to show, print or save: the question to ask the waiter, in the menu's language and the parent's language. For each dish marked "Ask the kitchen" or "Avoid" it builds a short kitchen conversation, asks again when the kitchen cannot confirm, and ends with one summary of the meal. Four steps, one screen each: list, photo, result, ask the waiter. The parent can save the visit on the device, send the card to the other parent, and get a plain warning before a dark, blurry or small photo is read. It installs as an app, saves a list for each child (up to 8), and has a large-text switch.

## How the work is split between device and cloud
| Step | Where | Firebase AI Logic mode |
|---|---|---|
| Blur the faces and people in the photo (YOLOX-s, YuNet) | Device | none |
| Recognise the text on the photo | Device | none |
| Read the dish names from the blurred photo and the text | Cloud model (`gemini-3.5-flash-lite`) | `ONLY_IN_CLOUD` |
| Read the dish names with nothing sent (on-device-only mode) | Device (Gemini Nano) | `ONLY_ON_DEVICE` |
| Look up the typical recipe for each dish name (saved on the device and reused) | Cloud; Gemini Nano if the cloud cannot be reached | `PREFER_IN_CLOUD` |
| Match the child's list, make the labels, the kitchen conversation and the card (same dish and same list give the same marks; the model does not pick a label) | Device, plain code | none |

The app sends the blurred photo with the text recognised on the device, and sends the same blurred photo a second time with no text. The two answers are merged on the device and repeats are removed. Cost: an estimated token cost of about US$0.005 per menu for the two photo reads (tokens counted in the run, estimated at list prices; price table unverified, see the protocol; not an invoice); the recipe lookup costs extra and its answers are saved on the device; about 7.6 s of cloud time per menu for the two photo reads (the longer of the two requests, which run together; not the whole time the app takes).

## Privacy rule
- Your allergy list never leaves this device. Faces and people are blurred on this device before the photo is sent, and text found on them is removed. If the blur cannot run, nothing is sent. The blur can miss a person it does not detect.
- The blur runs before anything is sent. If it cannot run, nothing is sent: Gemini Nano, then plain text rules, read the menu on the device.
- The allergy list, the child's name and the staff answers are never part of any request. The request is the same for every user. 81 automated tests in 11 files check the requests the app sends: none carries an allergy-list item, a name or a staff answer, and a photo goes out only after the blur (`app/tests/b1-privacy.test.ts` and the `or11-*`, `or14-*`, `or15-*`, `or18-*` and `or20-*` test files). The whole app suite, run 2026-11-28: 1011 tests pass in 59 files (6 skipped; 0 of the privacy tests skipped). In a fresh checkout of this repository some privacy tests are skipped because they need local model files that are not published.
- The "What left this device" panel shows the exact text sent for the recipe lookups (the dish names). For the photo read it shows the mode, the model that answered, how many people and faces were blurred, how many text lines found on blurred people were removed, how many characters of recognised text were sent, and that the photo was sent twice. It does not print the recognised text itself.
- The on-device-only mode sends nothing of the photo. Dish names still go to the recipe lookup.
- The typed or pasted menu text stays on the device; only the dish names in it go to the lookup. Saved recipes hold only public recipes for dish names and are deleted by "Erase everything". Saved visits stay in this browser and hold the id of the list, not the list.
- Remote Config settings come from Firebase; the request carries only the app's random installation id.
- No analytics, no accounts, no server of our own.
- How the work is split between device and cloud: `app/DESIGN.md`.

## Settings from Remote Config
Remote Config sets the read mode (`private_read_mode`), the cloud model that reads the blurred photo (`private_read_model`), one read or two merged reads (`private_read_prompt`), the recipe model, the saved-recipes switch, and the threshold of the "Some dishes may not have been read" notice. Each has a built-in default that is used when Remote Config cannot be reached or a value is invalid, and the panel shows which values are in use.

## Limitations
The full path has not been tried on a physical phone yet. The blur can miss a person it does not detect. The on-device-only figure is for desktop Chrome with Gemini Nano with the cloud recipe step on, not a disconnected journey and not a phone. A dish the read misses gets no label. The app shows "Some dishes may not have been read — check the rest with the kitchen" in the cases listed under "When the read may be incomplete", and does not fire on every poor read, so no notice does not mean the read is complete. The waiter questions are our own translations, not yet reviewed by native speakers. The marks are not a guarantee: always ask the kitchen. The restaurant-chart check shows a cost. The rule added for peanut (an unnamed cooking oil in the typical recipe gives "Ask the kitchen" for a peanut list) raised the share of dish-and-list cases that the chart marks clean but the app flagged anyway from 24.3% to 33.0% (404 of 1225), and on the peanut list from 9.9% to 26.1% (171 of 656). The extra flags are "Ask the kitchen", never "Avoid". Peanut has only 4 cases in the charts, so read them as examples, not a rate; the peanut cases with no signal in the dish name or the recipe are still missed.

## Three labels
Every dish gets one of three labels, so the parent knows what to ask before ordering: **No listed allergen found**, **Ask the kitchen**, **Avoid**. Each label shows its reason: the word on the menu, the typical recipe, or the hidden source.

Evidence check on every cloud rating: when the cloud says a dish usually contains an allergen but the printed ingredients do not show it, the device marks it 'Ask the kitchen', not 'Avoid'. The rule is `applyRatings` in `app/src/core/core.ts`; the test is in `app/tests/round4.test.ts`.


## Kitchen conversation
For a dish marked "Ask the kitchen" or "Avoid", "Talk to the kitchen about this dish" opens a short, dish-specific conversation built from evidence the app already holds: the ingredient components and per-allergen reasons in the cloud's recipe for the dish name, the words printed on the menu and the hidden-source table.
1. **What is uncertain.** The sauce or marinade, the stock or broth, the batter, breading or dough, the garnish or topping, a shared fryer, pan or wok, or the dish itself. If nothing is known about the dish, one question covers the whole list.
2. **One question in the waiter's language,** with the parent's language underneath. The questions are translated templates kept in `app/src/kitchen.ts` for the seven card languages (English, Chinese, Spanish, French, Italian, Japanese, Thai): our own translations, not yet reviewed by native speakers. Nothing is translated in the cloud.
3. **What the staff said,** recorded on this device: "Contains it", "Staff say it is not used" or "Kitchen cannot confirm". Answers are kept in memory for the results on screen, are cleared with them, and go into the saved card file only as a separate block.
4. **Next question.** After a recorded answer the dish shows the next question: a topic never asked first (strongest evidence first), then a topic the kitchen could not confirm, asked again. The counter reads like "Asked 2 of 3". "Show this question to the waiter" opens it full screen with the three reply buttons, so one tap records the answer. All questions are open ("What is in the sauce of this dish? Please tell me if it contains the allergen"): they begin with a question word and do not name the allergen as a yes or no (`app/tests/or36-guard.test.ts`, every language and topic).
5. **Inference and answers stay apart.** The recipe evidence is shown in one box labelled as an inference ("not this kitchen"), the staff answers in another. An answer never changes a label, and the app never shows a verified "safe".
6. **Next dish** opens the next question.
7. **Your check for this meal.** On step 4, above the waiter card, one summary lists every dish marked "Ask the kitchen" or "Avoid": the app's mark as one stamp, what the staff said as a second stamp ("Staff confirmed: none of your list", "Staff: contains", "Staff: cannot confirm" or "Not asked yet"), the question asked, the answer and the round. The staff stamp never replaces the mark: an "Avoid" stays "Avoid" after "none of your list". "Send to the other parent" and "Save this visit" sit under it (`app/src/summary.ts`, `app/tests/or36-loop.test.ts`, `app/tests/or36-page.test.ts`).

Real example (recorded run of a rendered test menu, list: peanut): the cloud's recipe for stinky tofu (臭豆腐) lists chili sauce as a common ingredient, and the app's table notes that some chili sauces hold ground peanuts. The dish is "Ask the kitchen"; the conversation names the sauce and asks in Chinese: “臭豆腐”的酱汁或腌料里有什么？请告诉我里面有没有花生。 The recording does not store a staff reply: the parent taps the answer.

Privacy is tested: the cloud request is byte-identical for four different private lists, with and without the conversation, and the kitchen code contains no network or storage call (`app/tests/or6-kitchen.test.ts`, `app/tests/or6-wire.test.ts`).


## Saved visits (on this device only)
On step 4, "Save this visit" keeps the restaurant name (typed, optional), the date, the menu language, each dish with its mark and the staff answers the parent recorded. "Past visits" on step 1 lists the saved visits and opens one read-only. On a later check, a dish that already has a staff answer at a saved visit shows "Last time (Lotus Kitchen, 2026-11-20): the kitchen said it is not used" next to its mark. With a restaurant named, only visits to that restaurant count; with none, any visit counts. The line is the parent's own earlier note: it never changes the mark. A visit holds the id of the allergy list and nothing else about it, and an answer is stored as its topic and its answer, without the allergen. Visits are kept in their own IndexedDB database on the device (at most 100) and "Erase everything" deletes it. `app/tests/or10-visits.test.ts`, `app/tests/or10-page.test.ts` and `app/tests/b1-privacy.test.ts` check save, open, delete, erase, the "Last time" line, the unchanged mark and that no visit data is in any cloud request. Tested in a simulated browser.


## Handover to the other parent
"Send to the other parent" on step 4 opens the phone's share sheet (Web Share) with one text: the dishes marked "Ask the kitchen" or "Avoid", the question for each in the menu's language and the parent's language, what the staff said so far, and the waiter card text. Where the browser has no share sheet, the same button reads "Copy for the other parent" and puts the same text on the clipboard. The text names only the allergens the card already names. The card has no picture, so the text is all that is shared. `app/src/handover.ts` is pure and has no network code (`app/tests/or10-handover.test.ts`). Tested with a stand-in share sheet and clipboard.


## Photo check before reading
When a photo is chosen, the device measures a small copy of it with no model and sends nothing: too small, too dark or too blurry. A problem shows one line with "Retake" and "Use it anyway". The thresholds were set so that no real photo the reader read well gets a warning, and made-up darkening and blurring of the kit's real photos is warned (`app/scripts/or10-calibration.md`). Not tested: phone-camera photos in dim light.

## Type or paste the menu (a second way in)
On step 2, a box under the photo buttons is labelled "Or type or paste the menu". The parent types dish names, one per line, or pastes the menu text copied from the restaurant's website. This device splits the text into dishes with plain rules (no model): it drops bullets, numbers, prices, section headings, web addresses and phone numbers, keeps a description after a dash or colon as printed ingredients, and takes an English name from a line such as "宫保鸡丁 / Kung Pao Chicken". The page shows how many dishes it found and how many lines it skipped. Then the same steps run as for a photo: dish names only go to the cloud for typical recipes, and the labels and the kitchen conversation are made on the device from the list. It works in any phone browser and needs no on-device model. The photo route is unchanged. A dish name in Chinese, Japanese or another script with no English name on its line stays "Ask the kitchen", because the app cannot translate it on the device. Tested in a simulated browser with the real Firebase AI SDK and a stand-in network.


## Compiled rule pack and saved recipes
Where a dish's public recipe comes from, in this order: the compiled rule pack, then the recipes saved on this device, then the cloud model. Only a dish that neither the pack nor this device holds goes to the cloud (its name only), and the answer is saved on the device. The "What left this device" panel counts the dishes answered from each source.

Compiled rule pack: 2038 dishes compiled once by the same cloud model (gemini-3.5-flash-lite) and the same request the app sends for a live recipe lookup, and shipped as a versioned public file (`app/public/rules/pack-v1.json`). The device looks a dish up in the pack first, so those dish names never leave it. The app ignores a pack made with other request words. How it was made: `app/scripts/compile-pack.ts` sends dish names from public lists (`app/public/rules/SOURCES.md` names the sources; no name came from a test key) to the same cloud model with the same request text through the app's own request builder, and writes each answer with the model, the request hash and the date. The pack holds only public recipes: no list, no photo, no user text.

After a lookup that went to the cloud, the app keeps the public recipe for each dish name on the device (IndexedDB). It holds only the recipe the cloud model returned, never the list, the photo, the typed text or what the staff said. Each dish says "Recipe: compiled rule pack", "Recipe: saved on this device" or "Recipe: looked up now". The label is still decided on the device from the parent's own list every time. A recipe is reused for 90 days and then asked for again; at most 600 are kept, and "Erase everything" deletes them.

## Recipe step modes
The recipe lookup uses `InferenceMode.PREFER_IN_CLOUD`: the cloud model answers; if the cloud cannot be reached, the SDK asks the on-device model the same text (the same dish names and fixed instruction either way). An on-device recipe can raise a label but never clear a dish, because the small model is not reliable enough for that. The "What left this device" panel shows the mode of each step and which model answered. Tested with the real SDK, a stand-in network and a stand-in on-device model; not yet seen with real Gemini Nano.


## When the read may be incomplete
The read can miss dishes without any error. The app shows "Some dishes may not have been read — check the rest with the kitchen." with a "Read again" button when a part of the photo could not be read, the read stopped early, only a few dishes were found, or the photo holds far more lines of text than dishes were read. An unread dish never gets a label, and never a green one. The notice does not fire on every poor read, so no notice does not mean the read is complete (`app/tests/or6-coverage.test.ts`).

## See it on your photo
See it on your photo: each dish shows the part of the parent's own photo it was read from, cropped on this device and never sent. Measured on 3 photos used to build it, not held-out photos: a crop was found for 69 of 97 dishes, and 67 of the 69 crops show the dish (every crop checked by eye); a dish with no match says so and stays on the list (0 of 14 found on the Japanese photo, which the on-device text program reads poorly).

Under each dish, "See it on your photo" opens a crop of the parent's own photo with the matched text outlined and the text the device read beside it. The matching rule is in `app/src/dishLocator.ts` (a fuzzy match of the dish name, native and English, against the text lines the device read, with a Traditional to Simplified Chinese fold in `app/src/zhFold.ts`), the crop in `app/src/photoCrop.ts`. Known limit: in two-column menus the outline covers the whole row, so the neighbouring dish is outlined too. The crop is held in the page only: it is not in any request, not in a saved visit and not in the handover text (`app/tests/or38-page.test.ts`, `app/tests/or38-locator.test.ts`). The run, every crop and the contact sheets used for the check by eye are in `kit/w5-crops/`.

## Shared test vectors
47 cross-platform test vectors (one shared file, `app/tests/vectors/vectors-v1.json`: an allergy list, a typed menu or a recorded photo read, and the exact marks and reason texts expected) give the same marks and reasons in Node (50 tests pass in the Node test file), in desktop Chromium and in an emulated 375 by 812 touch window on the built page (4 browser checks pass, 0 fail: two checks in each of the two window sizes), with no request to another site. The public checks run them on every change. The reason texts are exact: a wording change in a rule file fails both runs until the vectors are regenerated on purpose (`npm run vectors:regen`).

## Run it yourself
Needs Node 22.12 or newer. The text, blur and model files (`app/public/ocr/`) are too big for the GitHub web upload, so they are not stored in this repository. `npm run fetch-assets` downloads each one from the live site and checks its SHA-256 against the value pinned in `app/scripts/fetch-ocr-assets.mjs`. Their upstream sources and licences are in `app/scripts/NOTICE.txt`.
```
git clone https://github.com/mattlsyyssll/menu-allergy-check.git
cd menu-allergy-check/app
npm ci
npm run fetch-assets
cp .env.example .env.local   # optional: add Firebase config to turn the cloud step on
npm run dev                  # http://localhost:5173
npm test
npm run build
npx playwright install chromium   # once
npm run test:e2e                  # the shared vectors on the built page, desktop and 375 by 812 touch window
```
With no Firebase config the app runs the on-device part only and shows "Cloud step: off". Firebase setup is in `app/README.md`. No Firebase config is stored in this repository.

## Run the test kit scorer (no model)
Needs Python 3 only. It runs offline.
```
cd kit
python3 -I tests/run_tests.py                       # last line: KIT TESTS PASS (37 run, 0 failed, 0 errors, 0 skipped)
python3 -I scripts/testkit/keys.py verify kit.json  # first line: keys verify: ok
python3 -I scripts/testkit/freeze.py check kit.json # first line: freeze check ok: every frozen file and key matches its hash
python3 -I scripts/metrics.py kit.json --out /tmp/m.md && diff /tmp/m.md scores/METRICS.md
```
No output from `diff` means the output equals the saved scores. All commands are in `kit/README.md`. GitHub runs them on every change.

## Folders
| Folder | What it holds |
|---|---|
| `app/` | The web app: source, tests, build files. |
| `kit/` | Menus, answer keys and hashes, saved runs and scores, scorer, five sets of rendered menus the app had not seen, and the real-photo sets (`kit/real-photos/`, `kit/real-photos-heldout/`, `kit/real-photos-fresh/`, `kit/real-photos-fresh2/`, `kit/real-photos-fresh3/`, `kit/real-photos-fresh4/`) with every run. |

## License
MIT, see `LICENSE`.
