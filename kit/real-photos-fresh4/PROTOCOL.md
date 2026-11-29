# OR28 set 4 (Q01 to Q12): protocol, fixed before any read of these photos

Owner's stated approach (brief BRIEF-OR28-SET4.md): "a genuinely untouched confirmation: new photos and keys first, route frozen by hash, then one run through the real shipped path". Nothing below departs from it.

## Order (each step is fixed before the next starts)
1. 12 new photos (SOURCES.md). None in any earlier set (title check and file hash check).
2. Keys written from the photos by a person-style read (keys-draft.json), checked by Codex on the images (CODEX-KEY-CHECK.md), reconciled (RECONCILE.md), final keys.json, hashed (KEYS-HASHES.txt). No model read, no OCR run, no blur run on any Q photo up to here.
3. Runner written and dry-run on one earlier set-3 photo (P01) only.
4. The main session freezes build/app and sends `route frozen: <hash>`. Only then Part 2 starts.
5. Part 2: ONE run of the 12 photos (24 lite requests). Score. Report. No change to the route, keys, runner, scorer or protocol after the run starts. If a result looks wrong, it is reported, not fixed.

## Route (filled by the main session at freeze)
- Route = the state of `build/app` at freeze time. `build/app` is not a git repository, so the route hash is a file hash.
- `route-hash.sh` in this folder prints one sha256 over the sha256 of every route file (src/**, public/ocr/**, remoteconfig.template.json, scripts/real-score.ts, scripts/zhfold.ts, package.json, package-lock.json). Run it with a path argument to also save the per-file list.
- Route hash given by the main session: `________` (Part 2 start records it, plus the output of route-hash.sh at that moment; if the two differ in format, both are recorded and the file list is compared).
- Value of the hash today (before freeze, informational only, not the route): see the end of this file.
- Settings of the run (what the app does with Remote Config defaults and the private-read flags): mode `blur_image_text_cloud`, prompt `v2` (second request, same blurred photo, no text, sent at the same time), model `gemini-3.5-flash-lite`, escalation off. These are the OR26 settings; `E2E_PROMPT=v2` is the runner default. Any other value must be written here by the main session before the run.

## What runs (shipped code vs harness)
| Part | Source | Status |
|---|---|---|
| `runCheck` (device read step, timeouts, short-read re-read, `parseMenuJson` with the device's `maxDishes` = 150, dish list) | `src/pipeline.ts`, `src/core/core.ts` | shipped, imported unchanged |
| `privateReadDevice` (OCR with line boxes, blur, boundary, two requests, merge, local fallbacks, escalation rule) | `src/privateRead.ts` | shipped, imported unchanged |
| Boundary `blurProblem`, `textProblem`, `dropLinesInBlurBoxes` | `src/privateBoundary.ts` (called inside privateReadDevice) | shipped |
| Request builders `blurImageTextParts`, `blurImageOnlyParts` (prompts) | `src/ai.ts` | shipped |
| Photo copies: 1280 px copy for the run, 2560 px copy for OCR and blur (`fileToDataUrl`) | `src/image.ts` | shipped code; canvas is the Node `@napi-rs/canvas` (browser canvas in the app) |
| Person and face blur, OCR, line boxes | `public/ocr/ocr-engine.js` + onnx models | shipped bundle, run in Node with onnxruntime (WASM in the browser) |
| Wiring of the three engines (OcrEngine, Redactor, imageStructurer, second, photoFor, offline) | copied line by line from `privateDevice()` in `src/main.ts` | harness copy, same arguments |
| Transport of the two cloud requests | Firebase AI Logic REST `generateContent`, App Check debug token, response schema built with the SDK `Schema` class (same definition as OCR_TEXT_SCHEMA) | harness (the app uses the SDK `getGenerativeModel`) |
| Cloud recipe lookup after the dish list (`cloud` option of runCheck) | | OFF (`cloud: undefined`). It is a separate cloud step that adds requests and does not change the dish list. It is not part of the 24 requests |
| On-device Gemini Nano fallback | | absent in Node (`fallback` undefined). If the cloud step fails, the plain text rules answer, as the app does without Nano |
| Allergy list | | empty list (the dish reading does not use it) |
| Scoring | `scripts/real-score.ts` `readRates`, `matchDishes` | shipped scorer, used as OR17 to OR26 |

Run command (Node 22, from `build/app`):
`npx vitest run --config ../kit/real-photos-fresh4/e2e/vitest.config.ts`
Defaults: set = this folder, output = `e2e/e2e-run.json` and `e2e/e2e-score.json`. Resumable: a photo already saved is not called again (a retry after a crash does not double the calls; it is not a second run).

## Scoring (both always reported)
Metric definitions are the ones fixed on 2026-11-25 in `scripts/real-score.ts` and not changed: one-to-one matching of key dishes to read dishes, greedy best first.
- strict: dish name equals the key name (or one of its `alt` names) after normalising accents, case, punctuation, spaces. No fuzziness.
- tolerant: same normalising plus Traditional to Simplified folding, then character similarity of at least 0.8 (1 minus edit distance over the longer length).
- Rates are over certain key dishes only; entries marked `uncertain` are counted apart.
- Reported: per photo, per language group, total, per-photo average; cost per menu (counted tokens, prices Unverified, same formula as OR26); cloud seconds per menu; lines dropped by the boundary; persons and faces blurred; which photos the k=9.5 escalation rule would send to the larger model (recorded, no flash call).
- The one-line claim names: the set (new 12 photos, N certain dishes), both scores, the harness description (shipped path in Node, transport only is a stand-in).

## Rules
No edits to build/app, other sets' keys or earlier reports. Lite free tier only. No deploys, no Remote Config changes, no browser tools. Secrets are never printed.

Route hash value on 2026-11-28 before freeze (informational; the main session sends the frozen one): `11c7ed3fb61d4be420c1c7434b96ded1aef948baefb9bbfb3414a6d4c46bacb8`
