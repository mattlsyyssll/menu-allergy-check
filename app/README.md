# Menu allergy check for a parent

Know what to ask the kitchen, in its own language, while your child's allergy list stays on your device.

A parent photographs a restaurant menu, often in a language they do not read. The app marks every dish against the child's allergy list and writes the question to ask the waiter, in the menu's language and the parent's language.

The allergy list and the photo stay on the device. Only the dish names on the menu are sent to a cloud model, to look up typical recipes.

Supported setup: desktop Chrome with the built-in Gemini Nano model. Tested on menus in English, Spanish, French, Italian and Chinese. A browser without Gemini Nano cannot read a photo; it can open a recorded sample (see below). On a phone today, the saved lists, the waiter card, the recorded samples and the typed or pasted menu work; the live photo read does not.

Measured on real menu photos (build 9c reading): 37.5% of dish names read on 14 development photos and 48.3% on 10 held-out photos (tolerant match; strict 25.9% and 32.0%). See the root `README.md` and `../kit/real-photos*/`.

## What you get

- Four steps, one screen each, with a progress bar and Back on every step: list, photo, result, ask the waiter.
- A kitchen conversation for each dish marked Ask the kitchen or Avoid: what is uncertain (sauce, stock, batter, garnish, shared fryer or preparation), one question in the waiter's language (seven card languages, translated templates kept on the device), and a record of what the staff said ("Contains it", "Staff say it is not used", "Kitchen cannot confirm"). The recipe inference and the staff answers are shown apart, and the app never shows a verified "safe". Nothing from it leaves the device.
- A notice "Some dishes may not have been read — check the rest with the kitchen" with a Read again button, when the read shows a gap. An unread dish never gets a label.
- Saved lists for up to 8 children, switched in one tap (an older single list becomes the first child).
- A finished output: the waiter card, in the menu's language with the parent's language underneath, shown full screen, printed, saved as a file, copied, read aloud with the device's voice, or sent through the phone's share sheet where offered. It can also be made from the saved list alone, with no menu and no network. Seven languages.
- Installable (manifest and a service worker that touches only the app's own files, never cloud calls); after one visit it opens with no network. Tested on 2026-11-25 in desktop Chrome with a fresh profile, served from a local copy of the build: after one visit and with the network switched off, the page reloaded, the saved list and the waiter card worked, both recorded runs opened with their images, and Chrome reported no install problems. Not tested: Add to Home Screen on a phone, and the photo read with no network. Without a network the cloud lookup is skipped and every dish not already Avoid is marked Ask the kitchen.
- A large-text switch, a confirmation before a list is removed, and an Erase everything button.
- A saved allergy list (19 items: the US 9, the EU 14 with shellfish split into crustaceans and molluscs, plus buckwheat, kiwi, banana, peach and corn, and your own words), kept in this browser only.
- A menu photo (camera, file, or a built-in sample menu).
- A second way in (OR7a): "Or type or paste the menu" on step 2. The parent types dish names or pastes menu text from a website; the device splits it into dishes with plain rules (`src/menuText.ts`, no model, no network), then the same recipe lookup (dish names only), labelling and kitchen conversation run. It works in any phone browser. The photo route is unchanged.
- A public recipe cache (OR7a): after a lookup the recipe for each dish name is kept on the device (IndexedDB, `src/recipeCache.ts`). Each dish says "Recipe: from cache" or "Recipe: looked up now". It holds only public recipes, never the list, photo, typed text or staff answers; "Erase everything" deletes it.
- Remote Config (OR7a): the recipe model name, the cache switch and the notice threshold can change without a redeploy (`src/settings.ts`, `remoteconfig.template.json`); built-in defaults apply when Remote Config is unreachable.
- Two recorded samples, each replaying one stored real run (the menu image, the text Gemini Nano returned, the text the cloud model returned) in any browser, with no model and no network: menu M56 of held-out set 5 (build 9, run of 2026-11-15, a rendered test menu), and a real photograph of an Italian chalkboard (build 9c reading, photo author and licence named on screen). Each is labelled on screen as a recording. The labels are computed on the spot from the two stored answers by the app's own rules.
- Results are tied to the photo and the allergy list they were made from. Changing either, or starting a new run, clears the old results.
- One mark per dish. There are exactly three labels, and none says "safe":
  - **No listed allergen found**
  - **Ask the kitchen**
  - **Avoid**
- A chip on each dish showing which model decided it: this device or the cloud model.
- A "What left this device" panel with the exact text sent to the cloud, the mode of each step (`ONLY_ON_DEVICE` for the photo, `PREFER_IN_CLOUD` for the recipes) and which model answered, the recipe cache state, the settings in use, and a reminder that the list, photo and typed text are never sent.
- A waiter question in the menu's language and in the parent's language (English, Chinese, Spanish, French, Italian, Japanese, Thai).

## How the check works

1. On device: the built-in Chrome model reads the photo (ONE call) and returns dish names, English names and the ingredients printed on the menu. On the typed route, plain rules split the typed text into the same shape (no model).
2. On device: each dish is checked against the saved list and the hidden-sources table, using the printed text only.
   - An allergen printed on the menu gives **Avoid**.
   - A hit in the hidden-sources table (satay, papaya salad, mole, pesto, soy sauce, hoisin, oyster sauce, fish sauce, batter, pastry, mayonnaise and so on, for every item on the list) gives **Ask the kitchen**.
3. Cloud: first the recipe cache on the device is read; ONE request with the dish names (printed name and English name) the cache does not have, plus a fixed instruction, goes to a Gemini model (with an empty cache, all dish names). The instruction is the same for every user and names all 19 allergen categories. For each dish the model returns a typical recipe and a rating for each category: usually, often, rarely or unknown.
4. On device: only the allergens on the saved list are read from the answer. **usually** gives **Avoid**. **unknown**, no rating, a table hit, or **often** for peanut or tree nuts gives **Ask the kitchen**; for other allergens **often** counts only through an ingredient in the recipe.
5. Final label = the stricter of step 2 and step 4 (Avoid, then Ask the kitchen, then No listed allergen found). A cloud answer can never lower a mark set from the menu text.
6. Offline, cloud off or cloud failed: only steps 1 and 2 run, plus the saved recipes for dishes the cache has. With the on-device model ready and the network down, the on-device model answers the recipe step (it can raise a label, never clear a dish). A dish with no printed ingredients and no saved recipe gets **Ask the kitchen**. A dish the cloud does not know gets **Ask the kitchen** if it has no printed ingredients.
7. The waiter question is built from fixed, reviewed templates, not generated by a model, so the wording cannot drift.

See `DESIGN.md` for the on-device and cloud split, the privacy rule, the labels and the timeouts.

## How Firebase AI Logic hybrid inference is used

The app uses the `firebase/ai` SDK (`getAI`, `getGenerativeModel`, `InferenceMode`) and picks the mode by what the step may see:

| Step | Mode | Why |
|---|---|---|
| Read the menu photo | `ONLY_ON_DEVICE`, after a Gemini Nano check | The photo must never reach the cloud. The mode alone is not enough: with no on-device model the SDK (checked in version 3.1.0) sends the request to the cloud. The app therefore checks that Gemini Nano is available before it builds the model or touches the photo, and shows an error otherwise. `tests/b1-privacy.test.ts` counts the calls. |
| Typical recipes for the dish names the cache does not have (one lookup per menu, retried once if needed) | `PREFER_IN_CLOUD` | Needs broader knowledge of recipes, so the cloud answers first. If the cloud cannot be reached, the SDK asks the on-device model the same dish-names-only text; that answer can raise a label but never clear a dish. Receives dish names only; the match against the list happens on the device. The model name comes from Remote Config (default `gemini-3.5-flash-lite`). The photo path never uses this model. |

On-device calls pass a JSON schema as `onDeviceParams.promptOptions.responseConstraint`, and each reply is checked through `response.inferenceSource` so the "decided on device / by cloud" chip comes from the SDK, not from a guess. The on-device model is warmed with `initializeDeviceModel` when the page opens (Chrome may need one tap the first time it downloads the model).

## Run it

Needs Node 22.12 or newer, and desktop Chrome with the built-in model (Prompt API with image input) for the on-device part.

```bash
npm install
cp .env.example .env.local   # optional: fill in Firebase config to turn the cloud step on
npm run dev                  # http://localhost:5173
npm test                     # unit tests (vitest)
npm run build                # type check and production build
```

With no Firebase config the app still runs the on-device part and shows "Cloud step: off". Dishes with no printed ingredients are then marked **Ask the kitchen**.

### Firebase setup (cloud step)

1. Firebase console: create a project and register a web app. Copy its config into `.env.local` (`VITE_FIREBASE_*`).
2. Console > AI Services > AI Logic > Get started > choose **Gemini Developer API** (free tier).
3. Console > App Check > APIs: set AI Logic to **Unenforced** for local use, or register an App Check debug token.

`VITE_CLOUD_MODEL` sets the built-in default cloud model (`gemini-3.5-flash-lite`).

### Remote Config (optional)

The app reads three parameters (`recipe_model` string, `recipe_cache_enabled` boolean, `notice_ratio` number; see `remoteconfig.template.json`). Console > Run > Remote Config > add the three parameters > Publish changes. Also allow the web API key for the "Firebase Remote Config API" and "Firebase Installations API" if the key is restricted. With nothing published, or when Remote Config cannot be reached, the built-in defaults apply and the page says so. Fetch interval: 5 minutes.

## Code layout

- `src/core/allergens.ts`: the 19 allergens, direct words and hidden sources in English plus ten more languages (`multilingual.ts`).
- `src/core/core.ts`: pure functions. Parse model JSON, apply the table, merge marks, build the cloud payload, write the waiter question.
- `src/pipeline.ts`: the step order. Talks to two small engine interfaces, so it is tested with fakes.
- `src/ai.ts`: the Firebase AI Logic wrapper, with the Gemini Nano check that runs before any photo is used, the `PREFER_IN_CLOUD` recipe model and the Remote Config fetch.
- `src/menuText.ts`: the typed or pasted menu to dishes (pure rules).
- `src/recipeCache.ts`: the public recipe cache (IndexedDB store, memory store for tests).
- `src/settings.ts`: app settings, defaults and validation (pure).
- `src/binding.ts`, `src/recorded.ts`: results tied to their list and photo; the recorded samples.
- `src/steps.ts`, `src/profiles.ts`, `src/card.ts`: the four steps, saved lists for several children, the waiter card.
- `src/visits.ts`: saved visits on the device (IndexedDB), the "Last time" lookup. `src/handover.ts`: the text for the other parent (share sheet or copy). `src/photoCheck.ts`: the local size, light and focus check before a photo is read. No network code in any of the three. `scripts/or10-calibration.md` shows how the photo thresholds were set.
- `src/reading.ts`: switchable reading settings (parts, size, prompt) set in the address, for the real-photo tests. The published app uses the default, which is build 9c reading.
- `public/sw.js`, `public/manifest.webmanifest`: install and offline use for the app's own files.
- `src/runner/run.ts`, `run.html`, `scripts/`: dev-only batch runner for the test kit in `../kit`.
- `src/main.ts`, `src/image.ts`, `src/style.css`, `index.html`: the interface.
- `tests/`: unit tests, including that the cloud payload never holds the allergy list or image data.

## Privacy statement

- The allergy list is stored in this browser (`localStorage`) and is never uploaded.
- The menu photo is read on the device and is never uploaded.
- The typed or pasted menu text stays on the device; only the dish names in it go to the lookup. Saved recipes are public recipes for dish names only, kept in IndexedDB and deleted by "Erase everything". The Remote Config request carries only the app's random Firebase installation id.
- The only data sent to the cloud is the dish names on the menu (printed and English) that the recipe cache does not already hold, in one lookup per menu, retried once if needed (each attempt is logged separately). The exact text is shown in the "What left this device" panel. The request is the same for every allergy list, so it cannot reveal the list.
- Saved visits (restaurant name, date, dishes with marks, staff answers by topic) stay in this browser (IndexedDB), hold the id of the allergy list and not the list, and are never put into a cloud request. "Erase everything" deletes them. The text for the other parent and the photo check (size, light, focus) are made on the device; the share sheet or the clipboard carries the text.
- No analytics, no accounts, no server of our own.

## Limits

Marks come from menu text, a built-in table and model guesses. They are not a guarantee. On real photos the app reads about half the dish names; a dish it did not read gets no mark. A hidden-sources table cannot cover every kitchen. Always ask the kitchen, and carry prescribed medicine.

## Licence

MIT. See `LICENSE`.
