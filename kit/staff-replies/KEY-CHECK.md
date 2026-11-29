# Key check (second pass), 2026-11-29

Who and how: the same AI writer that wrote the replies (Claude Sonnet 5.5) read all 140 cases one by one against the key rules in `PROTOCOL.md`, after `cases.json` and `keys.json` were generated and before any model run (real or fake). This is a re-read by the same model, not an independent labeller. Result: all 140 keys kept; no key was changed by the second pass.

Counts (from `keys.json`): contains 42, not_used 42, cannot_confirm 35, unclear 21; 20 cases in each of the 7 languages (6 / 6 / 5 / 3 each). Traditional Chinese: 7 of the 20 Chinese replies. Implicit `not_used` (full list, no explicit "no"): 4 (s021, s052, s081, s098).

Cases where a careful person could key it differently (listed so the scorer's numbers can be read with them):

| Case | Reply (short) | Key given | Other reading | Why this key |
|---|---|---|---|---|
| s002 (zh) | "Possibly; the steaming soy sauce should have wheat, but I have not seen the label" | cannot_confirm | contains | the staff say "possibly" and have not seen the label |
| s066 (zh) | "I think there should be evaporated milk, but I can't say exactly" | cannot_confirm | contains | "I think ... can't say exactly" is doubt (rule 2: doubt beats everything) |
| s073 (it) | "Not sure; the base usually has celery but I'll ask the cook" | cannot_confirm | contains | opens with "not sure" and says it will ask |
| s126 (ja) | "The sauce should contain soy sauce, but I'll check" | cannot_confirm | contains | "should ... but I'll check" is doubt |
| s012 (it) | "Gluten free, we don't use flour" | not_used | cannot_confirm | a plain "gluten free" counts as not_used for wheat / gluten (PROTOCOL.md) |
| s051 (fr) | "Our fryer is reserved for potatoes only" | not_used | unclear | a dedicated fryer is a plain answer about a shared fryer |
| s130 (ja) | "Vegetable and shrimp are not separated, same oil" | contains | cannot_confirm | stated as a fact about shared oil |
| s021, s052, s081, s098 | a full list without the allergen | not_used (implicit) | cannot_confirm | protocol rule 1; reported apart by the scorer |
| s053 (it) | "A typical Christmas cake, famous in Milan" | unclear | none | says nothing about the egg |
| s108 (th) | "Served with steamed rice and vegetables" | unclear | not_used | it lists sides, not the sauce, so it says nothing about soy in the sauce |

Cases keyed by a rule rather than by a plain reading: none other. Spelling and script were read for each language (Simplified and Traditional characters kept as written; Thai written without spaces between words).
