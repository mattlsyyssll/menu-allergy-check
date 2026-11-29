# Design: what runs where

## The privacy rule
- The allergy list stays on the device (browser `localStorage`). It is never sent.
- The menu photo is read on the device. It is never sent.
- The only data that leaves the device is the dish names on the menu (printed name and English name), in ONE lookup per menu (retried once if needed; every attempt is logged), plus a fixed instruction text. The fixed text is the same for every user and names all 19 allergen categories, so the request cannot reveal which ones one user picked.
- The "What left this device" panel shows the exact request text.
- No analytics, no accounts, no server of our own.

## On device versus cloud
| Step | Where | Firebase AI Logic mode | Sees |
|---|---|---|---|
| Read the photo: dish names, English names, printed ingredients | Device (Chrome built-in model) | `ONLY_ON_DEVICE` | Photo |
| Typed or pasted menu text to dishes (OR7a) | Device (plain code, no model) | none | The typed text |
| Look up saved recipes by dish name (OR7a) | Device (IndexedDB) | none | Dish names; holds public recipes only |
| Match printed text against the saved list and the hidden-sources tables (11 languages) | Device (plain code, no model) | none | Printed text, saved list |
| Rate every dish for all 19 allergen categories (`usually`, `often`, `rarely`, `unknown`) and list a typical recipe | Cloud (Gemini); the on-device model if the cloud cannot be reached | `PREFER_IN_CLOUD` | Fixed instruction and the dish names the cache does not have; nothing else |
| Read only the saved list's allergens from the cloud answer; merge the marks | Device (plain code) | none | Cloud answer, saved list |
| Waiter question | Device, fixed reviewed templates, no model | none | Final marks |

No `PREFER_*` mode is used for the photo: it could send the photo to the cloud without the app deciding. `PREFER_IN_CLOUD` is used only on the recipe step, whose request holds dish names and a fixed instruction and never a photo or the list, so a fallback to the device or to the cloud changes where those same words are read, not what is sent. A reply from the on-device model on the recipe step is marked as such (`RecipeReply.source`), can raise a label and never clears a dish. `ONLY_ON_DEVICE` alone does not protect the photo: when the browser has no `LanguageModel`, the SDK (checked in `@firebase/ai` 3.1.0) builds no on-device adapter and sends the request to the cloud. So `requireNano()` in `src/ai.ts` checks, before the model is built and before the photo is passed on, that Gemini Nano reports `available`; if not, the photo step stops with a message and nothing is sent. `tests/b1-privacy.test.ts` stubs the SDK's browser build and the network and counts calls: zero cloud calls on the photo path when Nano is missing, one device call when it is present. The on-device photo step shows an error on failure and never falls back to the cloud. Each reply is checked through `inferenceSource`, so the "decided on this device / by the cloud" chip comes from the SDK.

## The three labels
There are exactly three, and none says "safe":
- **No listed allergen found**
- **Ask the kitchen**
- **Avoid**

How a dish gets its label:
- An allergen printed on the menu gives **Avoid**.
- A hidden-sources table hit (dishes, sauces and the named foods on FARE's "may contain" lists), a cloud rating of `unknown` or no rating, or a rating of `often` for peanut or tree nuts, gives **Ask the kitchen**. For other allergens a rating of `often` counts only through an ingredient in the cloud's recipe list.
- A line that looks like a menu section heading ("Snacks and Desserts", "Salades et soupes") is at least **Ask the kitchen**: the photo read may have merged several dishes under it.
- A cloud rating of `usually` gives **Avoid**. If the menu prints ingredients and neither the printed words nor the table point to that allergen, it gives **Ask the kitchen**.
- Dishes whose name says they vary ("of the day", "del giorno", "du jour", "special", "chef's", "seasonal", "house" and the same ideas in other languages) are at least **Ask the kitchen**.
- The stricter mark wins across printed text, tables, recipe and rating. A cloud answer never lowers a mark set from the menu text.
- Cloud step off or failed: every dish that is not already **Avoid** is **Ask the kitchen** when the cloud failed, and a dish with no printed ingredients is **Ask the kitchen** when the cloud is off.

## Kitchen conversation (OR6)
`src/kitchen.ts` (pure, no network or storage imports; a test scans the source). From a dish's decision, its cloud recipe (kept on the dish result) and the saved list it builds topics: sauce, stock, batter, garnish, shared, the dish itself, or the whole list when nothing is known. Each has the evidence (components, reasons), a strength, and a question made from translated templates in the seven card languages. Staff answers live in an in-memory `KitchenLog` for the results on screen and go into the saved card file only as a separate block. The cloud request is still built by `buildCloudPayload` from dish names only; tests show it is byte-identical across four lists and with the conversation in use.

## Typed or pasted menu (OR7a)
`src/menuText.ts` (pure; a test scans the source for network, storage and model imports). Rules per line: skip headings, web addresses, phone numbers and lines with no letters; remove bullets, numbers and prices that carry a currency sign, decimals or dot leaders; keep text after a dash, colon or in brackets as printed ingredients; take an English name from `name / English` or `name (English)` on a non-Latin line; skip lines over 120 characters; one single comma-separated line is one dish per name; at most 60 dishes. `runCheck` takes it as `textMenu` and skips the photo read. The page shows what was found and skipped before the check.

## Public recipe cache (OR7a)
`src/recipeCache.ts`. Key: the dish name with case, accents, punctuation and width folded; the English name is a second key. Value: the public recipe only (`publicRecipe` copies a fixed set of fields). Only confident recipes from a cloud answer are saved (never an on-device fallback answer). Entries older than 90 days are ignored, the newest 600 are kept, and "Erase everything" clears the store and deletes the database. The pipeline reads the cache first, sends only the missing dish names, and marks each dish `recipeFrom` = cache, cloud or device. The label is always computed from the parent's list on the device. With the cache off (Remote Config `recipe_cache_enabled` = false) every dish name goes to the lookup as before.

## Remote Config (OR7a)
`src/settings.ts` (pure defaults and validation) and `startRemoteSettings` in `src/ai.ts`. Parameters: `recipe_model`, `recipe_cache_enabled`, `notice_ratio`. Fetched once per page load in the background (timeout 8 s, minimum interval 5 minutes); the first recipe lookup waits at most 2.5 s for it. Each value is validated alone; an invalid or missing value keeps its default. Nothing starts Remote Config except the page.

## Saved visits, handover and the photo check (OR10)
- **Saved visits** (`src/visits.ts`): "Save this visit" on step 4 stores the restaurant name (typed, optional), the date, the menu language, each dish with its mark and the staff answers (topic and answer, no allergen). It stores the id of the allergy list, never the list. IndexedDB database `menu-check-saved-visits`, at most 100 visits, deleted by "Erase everything". A later check looks each dish up by its folded name (and English name) among saved dishes that have an answer; with a restaurant typed, only that restaurant counts. The result is a "Last time" line next to the mark. The mark is computed first, from the list, and the lookup cannot change it. No network code in the module; `tests/b1-privacy.test.ts` checks that no visit data is in a cloud payload.
- **Handover** (`src/handover.ts`): a pure text builder (dishes to ask about, the question for each in the menu and parent language, recorded staff answers, then the card text). The page hands it to `navigator.share` when the browser has it; otherwise the same button copies it. The text carries no allergen beyond what the card names.
- **Photo check** (`src/photoCheck.ts`): before a chosen photo is read, a small copy (long side 640 px) is measured on the device: original size, 99th-percentile brightness and variance of the Laplacian. One plain line and "Retake" / "Use it anyway" appear for the first problem found (small, then dark, then blurry). A photo the browser cannot measure is never blocked. Thresholds and how they were set: `scripts/or10-calibration.md`.

## Unread dishes (OR6)
`src/coverage.ts`: `assessCoverage` says "Some dishes may not have been read" when a part of the photo failed, the read stopped, a short read stayed short, or the photo's text-line estimate (`estimateTextLines`, computed on the device from the photo's brightness) is far above the dishes read. The list ends with a "No label" row; an unread dish has no row of its own and never a green mark.

## Results belong to their list and photo
Changing the allergy list or the photo, or starting a new run, clears the results on screen, and a run that is still going stops writing to the screen (`src/binding.ts`). The waiter question uses the list the results were made from.

## Recorded sample
For a browser without Gemini Nano. `src/recorded.ts` replays one stored real run (build 9, menu M56 of set 5, 2026-11-15) through the same pipeline with stored engine answers. Nothing is sent. The banner on screen says it is a recording and names the source of each step.

## Timeouts and retries
- Device read of the photo: 90 s, one retry (2 attempts). A reply that is not valid JSON is retried too.
- Cloud lookup: 45 s per attempt (90 s when the on-device model is ready, because it may answer after a failed cloud attempt), retried once if needed (2 attempts). Each attempt gets its own entry in the "What left this device" panel.
- A photo read that returns fewer than 3 dishes is read once more with a fresh call; the longer list is kept, and a warning shows if it is still short.
- Final cloud failure: every dish not already **Avoid** becomes **Ask the kitchen**, and the screen says the cloud recipe step failed.
- Final device failure: dishes already seen while the model was writing become **Ask the kitchen** with a message. If none were seen, the screen shows the error.
- Limit: a hung on-device call cannot be cancelled from JavaScript, so an abandoned call may keep running in Chrome while the retry starts.

## Files
- `src/core/`: pure functions (allergen tables, matching, merge, cloud payload, waiter question). Fully unit-tested.
- `src/pipeline.ts`: the step order. It talks to two small engine interfaces, so tests use fakes.
- `src/ai.ts`: the Firebase AI Logic wrapper.
- `src/visits.ts`, `src/handover.ts`, `src/photoCheck.ts`: saved visits, the text for the other parent, the photo check. Pure or IndexedDB only; no network code.
- `src/runner/run.ts`, `run.html`, `scripts/kit-dev.ts`: a dev-only batch runner that runs the test kit's menus. It serves only the menus and the allergy lists from `../kit`, never the answer keys.
