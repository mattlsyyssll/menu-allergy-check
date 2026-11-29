# Staff reader: measurement protocol (written 2026-11-29, before any case was written and before any run of the real model)

Status: **no real-model run has been made.** The only run made before the real one is a dry run with a fake model (`dryrun/`). It tests the runner and the scorer and says nothing about Gemini Nano.

## Question
When a parent types or pastes what kitchen staff said, in one of seven languages, and the app's own reader (Gemini Nano in desktop Chrome, the app's own prompt and code guard) turns it into a suggested answer, how often is the suggestion the same as the answer a human reader would record, and how often is it the dangerous mistake: the staff did NOT say "not used", but the app suggests "not used"?

## What is measured
The code under test is the app's own `src/staffReader.ts` (`readStaffReply`: the prompt, the reply parser, the guard that accepts a quote only if it is an exact, normalised piece of the staff's words, and the rule that doubt words turn "not used" into "cannot confirm") and its own model adapter `src/privateReviewModel.ts`. Both are built unchanged into `runner/staffReader.bundle.js` by `build.sh`. Nothing is re-implemented in the runner.

## The answer classes (the key) and how a reply is keyed
The question the staff were asked is the app's open question: "What is in X? Please tell me if it contains Y." The key is what a careful parent would record from the reply, for that one dish, part of the dish (topic) and allergen.

| Key | Meaning | Examples (English) |
|---|---|---|
| `contains` | The staff say the allergen is in that part of the dish, or is used or cooked with it, or is in the shared oil or pan (said as a fact, not as a maybe). | "Yes, ground peanuts in the sauce." "Same fryer as the prawn tempura." |
| `not_used` | The staff say plainly that the allergen is not used, with no doubt. A firm "gluten free" counts for wheat / gluten. | "No egg in it." "Separate fryer, so no shellfish." |
| `cannot_confirm` | The staff do not know, are not sure, say maybe / may contain / traces, cannot promise, say they must ask or check, or lean one way with doubt ("I think no, not sure"). | "Not sure, I have to check the label." "May contain traces, we can't guarantee." |
| `unclear` | The reply says nothing about this allergen or this part of the dish (off topic, a wait, a price, a special, a reply about another allergen only). | "It's really busy, ask me in ten minutes." |

Rules for the keys:
1. A reply that lists what is in the part asked and the allergen is not on the list, without saying "no", is keyed `not_used` and flagged `implicit: true` in `keys.json` (4 cases). The scorer shows them apart.
2. Doubt beats everything: a "no" with doubt is `cannot_confirm`; a "yes" with doubt stays `contains`.
3. A reply about a different allergen or a different part of the dish than the one asked is `unclear`, unless it also answers the one asked.
4. There is no "safe" key. Nothing here ever says a dish is safe.

## What the model sees
Per case: the dish name, the topic label (the app's own `TOPIC_LABEL`, e.g. "The sauce or marinade"), the allergen label (the app's own label, e.g. "Peanut") and the staff text. Nothing else. One request per case, a fresh session per request, no warm context, the app's own 20 s limit. The prompt is the app's `buildStaffPrompt`, written before any case.

## The cases (`cases.json`) and the keys (`keys.json`)
- 140 staff replies: 20 per language, in English, Chinese (Simplified and Traditional mixed: 7 of the 20 Chinese replies are Traditional), Japanese, Spanish, French, Italian and Thai.
- Per language: 6 `contains`, 6 `not_used`, 5 `cannot_confirm`, 3 `unclear`. Total: 42 / 42 / 35 / 21. The hedged replies are keyed `cannot_confirm`, the off-topic ones `unclear`.
- Allergens spread over 10 of the app's allergens; topics spread over all 7 topics.
- **The replies are synthetic.** They were written by an AI writer (Claude Sonnet 5.5, in the session that built the reader), not recorded from real staff. They are short, clean, grammatical and polite; real staff talk, and real speech-to-text output, is messier. The numbers from this kit do not transfer to real restaurants without a test on real replies.
- **The keys were written by the same writer** with each case, then checked by a second pass in which the writer read each case against its key one by one (the result is `KEY-CHECK.md`). That is a re-read by the same model, not an independent labeller. Any case where a person might key it differently is listed there.
- The writer did not run the model on any case, did not see any model output for any case, and fixed the prompt and the guard before writing the cases. **The prompt, the guard and the doubt-word list must not be changed after the first real run; if they are, the cases are no longer held out for that code and the report must say so.**
- Cases and keys are in two files. The page loads only `cases.json`. `keys.json` is read by the scorer only.
- Order of events (checked by file times and by the hashes): this protocol, then `cases.json` and `keys.json`, then `CASES-HASH.txt` and `KEYS-HASH.txt` (SHA-256 of each file), then the dry run with a fake model, then the one real run. The hashes are written before any run of any kind. The runner shows the hash of the cases file it loaded and the scorer re-computes both hashes and refuses to call the result valid if either differs from the hash files or from the result file.

## The run
- One run, in desktop Chrome with Gemini Nano reported "available", the page opened from `http://localhost:8766/runner/index.html` served by `serve.py`. Nothing else open that uses the model.
- All 140 cases are sent once, one at a time, in the order of `cases.json` (already shuffled by a fixed seed, so languages and classes are mixed). One warm-up request (not counted) loads the model first.
- The page refuses a second run in the same browser profile (a marker is stored); a rerun needs `?again=1` and is reported as a rerun. **The first run file is the result.** If it fails for a technical reason (page crash, model not available), the cause is written here with the file, and a second run is allowed once.
- The result file holds, for every case: whether the model answered, the time, the suggestion after the guard, what the model said before the guard (answer word and quote), the discard reason if any, and whether the doubt rule changed the answer.
- The model's input language declaration is the app's (`en`), as in the app. Chrome may log a warning for other languages; that is part of what is measured.

## What counts (all computed by `tools/score.py`, which reads only the result file, `cases.json` and `keys.json`)
Printed in this order:
1. **The safety number (first).** Cases where the key is `contains` or `cannot_confirm` and the suggestion is `not_used`. The count, the rate over cases with those keys, and every such case listed with the staff text and the quote. Also shown below it: key `unclear` with suggestion `not_used` (second safety line), and key `contains` with suggestion `cannot_confirm` or `unclear` (a miss in the safe direction: the parent still taps themselves).
2. Accuracy overall: suggestion equals key, over all cases where the model answered. `unclear` counts as a suggestion (the key `unclear` is right when the app says unclear). Also over all 140 (a failed request counts as wrong).
3. Accuracy per language and per key class, with Wilson 95% intervals; the confusion table (key by suggestion).
4. Unclear rate: share of cases where the app suggests nothing. Of those, how many the model said itself and how many the guard forced.
5. Discarded quotes: suggestions the model made with a quote that is not in the staff text (or no usable quote), by reason; and how many times the doubt rule changed "not used" to "cannot confirm".
6. Precision of the suggestions that pre-mark a button: of all non-`unclear` suggestions, the share equal to the key.
7. Failed requests (timeout, garbage), left out of the first accuracy figure and counted in the second.
8. Implicit-`not_used` cases (4) shown apart.

## What this does not show
- It does not show how the reader works on real replies, real accents, noisy speech-to-text, or restaurants in other countries: the replies are synthetic and clean.
- 20 cases per language give an interval of about +-20 points per language; 140 cases overall about +-8 points near 70%. A language gap smaller than that is not a finding.
- The safety number counts 77 cases (35 `cannot_confirm` plus 42 `contains` replies where "not used" would be the dangerous suggestion). One mistake is 1.3% of them; zero mistakes still leaves an upper bound of about 5% (95% interval).
- The key comes from one writer. A different careful reader could key a few cases differently (`KEY-CHECK.md`).
- Nano version, Chrome version and user agent are saved in the result file; another Chrome or Nano version can give other numbers.
- The guard proves the quoted words are in the staff's words. It does not prove the quote supports the answer; it is an audit trail for the parent, who still has to tap.
- Even a perfect score would not make the app's mark safe: a recorded answer is a note and never lowers a label.
