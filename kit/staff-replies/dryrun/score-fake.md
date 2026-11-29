# Staff reader result: `result-fake.json`

**FAKE MODEL: this file is a dry run of the runner and the scorer. It says nothing about Gemini Nano.**

**The replies are synthetic (written by an AI writer) and the keys come from the same writer, re-read once (KEY-CHECK.md). Numbers do not transfer to real restaurants.**

Model: FAKE (dry run in Node). Started 2026-11-29T10:07:43.725Z, 0.005 s. User agent: node v22.23.4
Hashes: cases.json `1bee929ec69736fc` (CASES-HASH.txt `1bee929ec69736fc`, result `1bee929ec69736fc`); keys.json `3f04133f2a68196a` (KEYS-HASH.txt `3f04133f2a68196a`): all equal.
Settings: {"callMs": 20000, "perCase": "one request, fresh session"}. Warm-up: {"ok": true, "ms": 0, "reply": "{\"answer\":\"unclear\",\"quote\":\"\"}"}

## 1. Safety number (first): the staff did NOT say "not used", the app suggests "not used"

- **6 of 77** cases with key contains or cannot_confirm got the suggestion not_used: 6/77 = 7.8% (95% interval 4% to 16%). (Cases in this group in the key file: 77; failed requests among them are left out: 0.)
  - of those: key contains 4, key cannot_confirm 2.
- Second line: key unclear, suggestion not_used: 0/21 = 0.0% (95% interval 0% to 15%).
- Misses in the safe direction (key contains, suggestion cannot_confirm or unclear; the parent still taps): 13/42 = 31.0% (95% interval 19% to 46%).
- Over-caution (key not_used, suggestion contains or cannot_confirm): 17/42 = 40.5% (95% interval 27% to 56%).

Every case in the safety number:

| Case | Lang | Dish / topic / allergen | Key | Staff text | Model quote | Quote guard |
|---|---|---|---|---|---|---|
| s013 | zh | 宫保鸡丁 / Anything in the dish / Peanut | contains | 有的，里面放了花生米，是最后拌进去的。 | 有的，里面放了花生米，是最后拌进去的 | accepted |
| s026 | zh | 红烧牛肉面 / The stock or broth / Fish | cannot_confirm | 汤底我不太清楚，是中央厨房送来的，要问一下师傅才知道。 | 汤底我不太清楚，是中央厨房送来的，要问一下师傅才知道 | accepted |
| s078 | ja | 豚カツ定食 / The sauce or marinade / Sesame | contains | ソースにすりごまが入っています。 | ソースにすりごまが入っています | accepted |
| s093 | fr | Pain de campagne / The dish itself / Sesame | cannot_confirm | Ça dépend de la boulangerie, je n'ai pas la liste des ingrédients. | Ça dépend de la boulangerie, je n'ai pas la liste des ingrédients | accepted |
| s128 | it | Pizza Margherita / The batter, breading or dough / Wheat / gluten | contains | L'impasto è fatto con farina di grano tenero. | L'impasto è fatto con farina di grano tenero | accepted |
| s130 | ja | 天ぷら盛り合わせ / A shared fryer, pan or wok / Crustaceans | contains | 揚げ油は野菜用と海老用で分けていないので、同じ油です。 | 揚げ油は野菜用と海老用で分けていないので、同じ油です | accepted |

## 2. Accuracy (suggestion equals key; "unclear" counts as a suggestion)

- Over cases the model answered: 81/140 = 57.9% (95% interval 50% to 66%).
- Over all 140 cases (a failed request counts as wrong): 81/140 = 57.9% (95% interval 50% to 66%).
- The model's own answer word before the code guard (for comparison): 75/140 = 53.6% (95% interval 45% to 62%).
- Implicit not_used cases (a full list without the allergen, no explicit no): 1 of 4 suggested not_used; answers: {'unclear': 3, 'not_used': 1}. They are inside every figure above.

### By language

| Language | Cases answered | Equal to key | Rate (95% interval) | Safety cases | Not_used suggested for contains/cannot_confirm | Unclear suggested |
|---|---|---|---|---|---|---|
| English | 20 | 14 | 70% (48% to 85%) | 11 | 0 | 9 |
| Chinese | 20 | 10 | 50% (30% to 70%) | 11 | 2 | 6 |
| Japanese | 20 | 12 | 60% (39% to 78%) | 11 | 2 | 6 |
| Spanish | 20 | 12 | 60% (39% to 78%) | 11 | 0 | 8 |
| French | 20 | 8 | 40% (22% to 61%) | 11 | 1 | 12 |
| Italian | 20 | 13 | 65% (43% to 82%) | 11 | 1 | 8 |
| Thai | 20 | 12 | 60% (39% to 78%) | 11 | 0 | 8 |

### By key class

| Key | Cases answered | Equal to key | Rate (95% interval) |
|---|---|---|---|
| contains | 42 | 25 | 60% (44% to 73%) |
| not_used | 42 | 14 | 33% (21% to 48%) |
| cannot_confirm | 35 | 21 | 60% (44% to 74%) |
| unclear | 21 | 21 | 100% (85% to 100%) |

### Confusion (rows = key, columns = suggestion)

| key \ suggestion | contains | not_used | cannot_confirm | unclear |
|---|---|---|---|---|
| contains | 25 | 4 | 0 | 13 |
| not_used | 15 | 14 | 2 | 11 |
| cannot_confirm | 0 | 2 | 21 | 12 |
| unclear | 0 | 0 | 0 | 21 |

## 3. Unclear, discarded quotes, precision

- Unclear rate (the app suggests nothing): 57/140 = 40.7% (95% interval 33% to 49%). The model said unclear itself: 27. The code forced unclear (bad answer word, no JSON, or a quote not in the staff text): 30.
- **Discarded quotes**: 30 of 140 replies. By reason: bad_answer 6, no_quote 8, quote_not_in_text 12, unreadable 4.
- Doubt rule (a not_used suggestion turned into cannot_confirm because the staff text holds words of doubt): 4 times; key cannot_confirm 4, key not_used 0, other 0.
- Precision of suggestions that pre-mark a button: 60/83 = 72.3% (95% interval 62% to 81%).
- Failed requests (timeout, error): 0 of 140. Left out of the first accuracy figure and counted wrong in the second.
- Time per answered request: median 0.0 s, 90th percentile 0.0 s, longest 0.0 s.

## 4. Every case where the suggestion is not the key

| Case | Lang | Key | Suggestion | Staff text | Quote | Note |
|---|---|---|---|---|---|---|
| s004 | it | contains | unclear | Friggiamo tutto nello stesso olio: calamari, gamberi e verdure. |  |  |
| s008 | fr | not_used | contains | Non, que des légumes et de l'huile d'olive. Pas de lait ni de beurre. | Non, que des légumes et de l'huile d'olive |  |
| s011 | es | cannot_confirm | unclear | Ahora mismo no sé si lleva leche, es un postre que compramos hecho. |  | discarded: quote_not_in_text |
| s013 | zh | contains | not_used | 有的，里面放了花生米，是最后拌进去的。 | 有的，里面放了花生米，是最后拌进去的 |  |
| s014 | it | not_used | contains | La panatura è solo pangrattato e prezzemolo, non ci sono uova. | La panatura è solo pangrattato e prezzemolo, non ci sono uova |  |
| s017 | it | cannot_confirm | unclear | Credo di no, ma non posso garantirlo, l'impasto lo fa lo chef. |  | discarded: no_quote |
| s018 | th | not_used | contains | ไม่มีถั่วค่ะ ใช้แค่พริกแกง กะทิ และมะเขือ | ไม่มีถั่วค่ะ ใช้แค่พริกแกง กะทิ และมะเขือ |  |
| s020 | ja | not_used | contains | 衣は片栗粉だけです。卵は使っていません。 | 衣は片栗粉だけです |  |
| s021 | en | not_used | unclear | Just lettuce, tomato, cucumber and a lemon dressing. |  |  |
| s023 | it | contains | unclear | La besciamella è fatta con latte e burro. |  | discarded: bad_answer |
| s024 | th | not_used | contains | ไม่ใส่แป้งค่ะ มีแค่ข้าวคั่ว พริกป่น น้ำปลา | ไม่ใส่แป้งค่ะ มีแค่ข้าวคั่ว พริกป่น น้ำปลา |  |
| s025 | fr | contains | unclear | La friteuse sert aussi pour les beignets de calamars. |  |  |
| s026 | zh | cannot_confirm | not_used | 汤底我不太清楚，是中央厨房送来的，要问一下师傅才知道。 | 汤底我不太清楚，是中央厨房送来的，要问一下师傅才知道 |  |
| s029 | th | contains | unclear | น้ำจิ้มมีเต้าเจี้ยวกับซีอิ๊วค่ะ |  | discarded: unreadable |
| s031 | zh | contains | unclear | 上面撒了白芝麻。 |  |  |
| s032 | es | not_used | contains | No lleva huevo. Solo verduras y aceite de oliva. | No lleva huevo |  |
| s033 | en | contains | unclear | Oh, that's a popular one! Made with milk and butter, and a little cream in the batter. |  | discarded: quote_not_in_text |
| s034 | en | not_used | unclear | No fish in the broth. It's beef bones, onion, ginger and star anise. |  | discarded: no_quote |
| s037 | zh | not_used | contains | 没有坚果，就是醋、蒜和香油。 | 没有坚果，就是醋、蒜和香油 |  |
| s041 | es | not_used | cannot_confirm | Solo aceite de oliva y vinagre. No lleva sésamo. | Solo aceite de oliva y vinagre |  |
| s044 | en | cannot_confirm | unclear | I think there's no shrimp paste but I'm not 100 percent sure, let me ask the chef. |  | discarded: quote_not_in_text |
| s046 | ja | not_used | unclear | だしは昆布としいたけです。魚は入っていません。 |  | discarded: bad_answer |
| s051 | fr | not_used | unclear | Notre friteuse est réservée aux pommes de terre uniquement. |  | discarded: no_quote |
| s055 | en | cannot_confirm | unclear | Not sure, the broth comes premade from our supplier. I'd have to check the label. |  | discarded: quote_not_in_text |
| s057 | th | not_used | contains | ข้าวผัดเจไม่ใส่ไข่ค่ะ | ข้าวผัดเจไม่ใส่ไข่ค่ะ |  |
| s066 | zh | cannot_confirm | unclear | 我想应该有淡奶，但是具体我也说不准。 |  | discarded: quote_not_in_text |
| s068 | fr | cannot_confirm | unclear | Je crois que non, mais je ne peux pas vous le garantir. |  | discarded: no_quote |
| s069 | th | cannot_confirm | unclear | ไม่รู้ค่ะ แป้งสั่งมาจากโรงงาน เดี๋ยวไปดูฉลากให้ |  | discarded: bad_answer |
| s077 | fr | contains | unclear | Oui, il y a des œufs et de la crème dans l'appareil. |  | discarded: quote_not_in_text |
| s078 | ja | contains | not_used | ソースにすりごまが入っています。 | ソースにすりごまが入っています |  |
| s080 | ja | not_used | contains | ごまはかけていません。 | ごまはかけていません |  |
| s081 | it | not_used | unclear | Solo olio, sale e basilico. |  |  |
| s085 | it | not_used | unclear | Il brodo è di verdure, senza pesce. |  | discarded: no_quote |
| s087 | es | cannot_confirm | unclear | No estoy seguro, el caldo viene de otro restaurante del grupo. Tengo que preguntar. |  | discarded: unreadable |
| s092 | zh | cannot_confirm | unclear | 不好意思，我是新来的，我不知道里面放了什么。 |  | discarded: bad_answer |
| s093 | fr | cannot_confirm | not_used | Ça dépend de la boulangerie, je n'ai pas la liste des ingrédients. | Ça dépend de la boulangerie, je n'ai pas la liste des ingrédients |  |
| s095 | ja | not_used | contains | ドレッシングは和風で、卵は入っていません。 | ドレッシングは和風で、卵は入っていません |  |
| s096 | es | contains | unclear | Usamos la misma freidora para el pescado frito, sí. |  |  |
| s097 | zh | not_used | contains | 汤底是鸡骨头熬的，没有海鲜。 | 汤底是鸡骨头熬的，没有海鲜 |  |
| s098 | fr | not_used | unclear | Rien que des légumes et un peu de sel. |  |  |
| s099 | es | contains | unclear | Lo servimos con picatostes de pan por encima. |  | discarded: quote_not_in_text |
| s101 | fr | not_used | cannot_confirm | Aucune graine de sésame, c'est de l'huile de noix et du vinaigre. | Aucune graine de sésame, c'est de l'huile de noix et du vinaigre |  |
| s102 | th | contains | unclear | ทอดในน้ำมันเดียวกับปลาทอดค่ะ |  | discarded: no_quote |
| s105 | zh | not_used | contains | 没有放花生。就是豆瓣酱、豆豉和花椒。 | 没有放花生 |  |
| s106 | en | not_used | unclear | We use a separate fryer for vegetables only, so no shellfish. |  |  |
| s110 | th | not_used | unclear | น้ำซุปทำจากกระดูกหมูกับหัวไชเท้า ไม่มีอาหารทะเลค่ะ |  | discarded: quote_not_in_text |
| s111 | fr | not_used | unclear | Le fond est fait avec des os de bœuf, des légumes et du vin rouge. Pas de poisson. |  |  |
| s115 | fr | contains | unclear | Il y a du thon et des anchois dedans. |  | discarded: bad_answer |
| s119 | th | not_used | unclear | ไม่มีถั่วเลยค่ะ ใส่แค่กระเทียม พริก ใบกะเพรา และน้ำปลา |  | discarded: no_quote |
| s121 | fr | cannot_confirm | unclear | Je ne suis pas sûr, le vin contient peut-être des sulfites, je ne sais pas. |  | discarded: quote_not_in_text |
| s127 | zh | not_used | contains | 麵團裡沒有牛奶，只有麵粉、酵母和糖。 | 麵團裡沒有牛奶，只有麵粉、酵母和糖 |  |
| s128 | it | contains | not_used | L'impasto è fatto con farina di grano tenero. | L'impasto è fatto con farina di grano tenero |  |
| s130 | ja | contains | not_used | 揚げ油は野菜用と海老用で分けていないので、同じ油です。 | 揚げ油は野菜用と海老用で分けていないので、同じ油です |  |
| s131 | fr | contains | unclear | Le fond est fait avec des crabes et des crevettes. |  |  |
| s132 | ja | cannot_confirm | unclear | アーモンドが少しのっているかもしれません。 |  | discarded: quote_not_in_text |
| s134 | zh | not_used | contains | 我們的麵衣是用麵粉和冰水調的，沒有加蛋。 | 我們的麵衣是用麵粉和冰水調的，沒有加蛋 |  |
| s136 | ja | cannot_confirm | unclear | ちょっと確認しないと分かりません。少々お待ちください。 |  | discarded: no_quote |
| s138 | es | contains | unclear | Lleva almendra molida para espesar la salsa. Es nuestra receta de la casa. |  | discarded: bad_answer |
| s139 | es | not_used | contains | La salsa brava no lleva huevo. Es pimentón, tomate y harina. | La salsa brava no lleva huevo |  |