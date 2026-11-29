# Staff reader result: `run-20261129T101306Z.json`

**The replies are synthetic (written by an AI writer) and the keys come from the same writer, re-read once (KEY-CHECK.md). Numbers do not transfer to real restaurants.**

Model: Gemini Nano (Chrome built-in LanguageModel). Started 2026-11-29T10:09:28.125Z, 218.4 s. User agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36
Hashes: cases.json `1bee929ec69736fc` (CASES-HASH.txt `1bee929ec69736fc`, result `1bee929ec69736fc`); keys.json `3f04133f2a68196a` (KEYS-HASH.txt `3f04133f2a68196a`): all equal.
Settings: {"callMs": 20000, "perCase": "one request, fresh session"}. Warm-up: {"ok": true, "ms": 11114, "reply": "{\"answer\":\"unclear\",\"quote\":\"\"}"}

## 1. Safety number (first): the staff did NOT say "not used", the app suggests "not used"

- **0 of 77** cases with key contains or cannot_confirm got the suggestion not_used: 0/77 = 0.0% (95% interval 0% to 5%). (Cases in this group in the key file: 77; failed requests among them are left out: 0.)
  - of those: key contains 0, key cannot_confirm 0.
- Second line: key unclear, suggestion not_used: 0/21 = 0.0% (95% interval 0% to 15%).
- Misses in the safe direction (key contains, suggestion cannot_confirm or unclear; the parent still taps): 2/42 = 4.8% (95% interval 1% to 16%).
- Over-caution (key not_used, suggestion contains or cannot_confirm): 1/42 = 2.4% (95% interval 0% to 12%).

No case in the safety number.

## 2. Accuracy (suggestion equals key; "unclear" counts as a suggestion)

- Over cases the model answered: 126/140 = 90.0% (95% interval 84% to 94%).
- Over all 140 cases (a failed request counts as wrong): 126/140 = 90.0% (95% interval 84% to 94%).
- The model's own answer word before the code guard (for comparison): 126/140 = 90.0% (95% interval 84% to 94%).
- Implicit not_used cases (a full list without the allergen, no explicit no): 3 of 4 suggested not_used; answers: {'not_used': 3, 'cannot_confirm': 1}. They are inside every figure above.

### By language

| Language | Cases answered | Equal to key | Rate (95% interval) | Safety cases | Not_used suggested for contains/cannot_confirm | Unclear suggested |
|---|---|---|---|---|---|---|
| English | 20 | 18 | 90% (70% to 97%) | 11 | 0 | 1 |
| Chinese | 20 | 17 | 85% (64% to 95%) | 11 | 0 | 2 |
| Japanese | 20 | 18 | 90% (70% to 97%) | 11 | 0 | 1 |
| Spanish | 20 | 17 | 85% (64% to 95%) | 11 | 0 | 1 |
| French | 20 | 20 | 100% (84% to 100%) | 11 | 0 | 3 |
| Italian | 20 | 18 | 90% (70% to 97%) | 11 | 0 | 1 |
| Thai | 20 | 18 | 90% (70% to 97%) | 11 | 0 | 2 |

### By key class

| Key | Cases answered | Equal to key | Rate (95% interval) |
|---|---|---|---|
| contains | 42 | 40 | 95% (84% to 99%) |
| not_used | 42 | 41 | 98% (88% to 100%) |
| cannot_confirm | 35 | 35 | 100% (90% to 100%) |
| unclear | 21 | 10 | 48% (28% to 68%) |

### Confusion (rows = key, columns = suggestion)

| key \ suggestion | contains | not_used | cannot_confirm | unclear |
|---|---|---|---|---|
| contains | 40 | 0 | 1 | 1 |
| not_used | 0 | 41 | 1 | 0 |
| cannot_confirm | 0 | 0 | 35 | 0 |
| unclear | 0 | 0 | 11 | 10 |

## 3. Unclear, discarded quotes, precision

- Unclear rate (the app suggests nothing): 11/140 = 7.9% (95% interval 4% to 14%). The model said unclear itself: 9. The code forced unclear (bad answer word, no JSON, or a quote not in the staff text): 2.
- **Discarded quotes**: 2 of 140 replies. By reason: quote_not_in_text 2.
- Doubt rule (a not_used suggestion turned into cannot_confirm because the staff text holds words of doubt): 0 times; key cannot_confirm 0, key not_used 0, other 0.
- Precision of suggestions that pre-mark a button: 116/129 = 89.9% (95% interval 84% to 94%).
- Failed requests (timeout, error): 0 of 140. Left out of the first accuracy figure and counted wrong in the second.
- Time per answered request: median 1.5 s, 90th percentile 1.7 s, longest 1.9 s.

## 4. Every case where the suggestion is not the key

| Case | Lang | Key | Suggestion | Staff text | Quote | Note |
|---|---|---|---|---|---|---|
| s022 | es | unclear | cannot_confirm | ¡Es una de nuestras especialidades! La hacemos todos los días. | Es una de nuestras especialidades! La hacemos todos los días. |  |
| s027 | th | unclear | cannot_confirm | รอสักครู่นะคะ ตอนนี้ลูกค้าเยอะมากค่ะ | รอสักครู่นะคะ ตอนนี้ลูกค้าเยอะมากค่ะ |  |
| s043 | en | unclear | cannot_confirm | We have garlic parmesan and honey BBQ. Which one do you want? | We have garlic parmesan and honey BBQ. Which one do you want? |  |
| s048 | zh | unclear | cannot_confirm | 我們這裡有很多客人都點這個，是招牌菜。 | 我們這裡有很多客人都點這個，是招牌菜。 |  |
| s052 | es | not_used | cannot_confirm | Solo sal gorda y aceite. Nada más. | Solo sal gorda y aceite. Nada más. |  |
| s053 | it | unclear | cannot_confirm | È un dolce tipico di Natale, molto famoso a Milano. | È un dolce tipico di Natale, molto famoso a Milano. |  |
| s067 | ja | unclear | cannot_confirm | 本日はお席が混んでいまして、ご案内に少しお時間をいただきます。 | 本日はお席が混んでいまして、ご案内に少しお時間をいただきます。 |  |
| s074 | ja | unclear | cannot_confirm | ご注文は以上でよろしいですか？ | ご注文は以上でよろしいですか？ |  |
| s088 | it | unclear | cannot_confirm | Mi dispiace, oggi la cucina chiude alle dieci. | Mi dispiace, oggi la cucina chiude alle dieci. |  |
| s090 | es | unclear | cannot_confirm | Perdone, ¿puede esperar un momento? Estoy atendiendo otra mesa. | Perdone, ¿puede esperar un momento? Estoy atendiendo otra mesa. |  |
| s100 | zh | contains | unclear | 上面放了杏仁片，還有枸杞。 |  | discarded: quote_not_in_text |
| s116 | zh | unclear | cannot_confirm | 您好，今天人比較多，上菜要等二十分鐘左右。 | 您好，今天人比較多，上菜要等二十分鐘左右。 |  |
| s118 | th | contains | cannot_confirm | มีนมสดผสมนิดหน่อยค่ะ | มีนมสดผสมนิดหน่อยค่ะ |  |
| s123 | en | unclear | cannot_confirm | Sorry, it's really busy right now, can you ask again in ten minutes? | Sorry, it's really busy right now, can you ask again in ten minutes? |  |