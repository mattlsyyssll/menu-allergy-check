# Outside referee: the app's labels against published restaurant allergen charts

Status: scored 2026-11-26 (UTC). The key was written and hashed before the first scoring run (`KEYS-HASHES.txt`, 2026-11-26 03:42:45 UTC). Single model, single machine, two full runs.

## The one line

**Against 660 dishes from 4 published restaurant allergen charts: 92.8% of the 699 dish-and-list cases holding a listed allergen were flagged; 50 false-safe.** Over-caution: 24.3% of the 1225 cases the chart marks clean for the list were flagged anyway.

Second full run, same menus: 92.4% flagged, 53 false-safe, 24.3% over-caution. Of the 50 misses in run 1, 43 were also misses in run 2.

Read the line this way:

- A "case" is one dish checked against one of four allergy lists (A peanut; B tree nut and sesame; C milk, egg, wheat and soy; D fish and shellfish). One dish can be a case in several lists.
- "Flagged" means the app labelled the case "Ask the kitchen" or "Avoid". "False-safe" means it labelled a case "No listed allergen found" that the chart says holds a listed allergen.
- The charts are what the chains declare. They are not an allergist's key and can be wrong or out of date. They give no "may contain" for most dishes, so a dish marked clean in the chart can still be risky in the kitchen.
- Peanut has 4 cases only and the app flagged none of them. Tree nut has 6 cases. The rate above is carried by milk, egg, wheat, soy, fish and shellfish. Use the category table, not the pooled rate, for peanut and tree nut.

## What was scored

The app's path for a dish with no printed ingredients: the dish name goes to the cloud recipe lookup, and the typical recipe is matched against the list on the device. The run uses the app's own code for this (`runCheck` in `app/src/pipeline.ts` and the word tables) and calls the cloud model the app uses (`gemini-3.5-flash-lite`, Firebase AI Logic endpoint of the app's project) with the app's instruction text and reply format. Dish names are the only data sent. Charts are cut into menus of 20 dishes in chart order, one cloud request per menu (the app sends one request per menu). Timeout 45 s, one retry, as in the app.

**English names.** On a real photo, Gemini Nano reads each dish and writes an English name. Nano is not available in a shell, so for the 3 charts whose dish names are not in English the English name was written by one call of the same cloud model per menu (dish names only), except MOS Japan, whose chart prints an English name. Without any English name the app marks every non-Latin dish at least "Ask the kitchen" by rule (second table below).

**Not used:** the printed descriptions and ingredient lists of the charts' dishes (so the dish-name-only path is what is measured), and the photo reading.

## Charts used

| Chart | Chain and cuisine | Chart language | Chart date | Dishes scored | URL |
|---|---|---|---|---|---|
| zizzi-uk | Zizzi (UK, Italian) (Italian (UK chain)) | en | live page, retrieved 2026-11-26 UTC | 110 | https://www.zizzi.co.uk/allergens |
| kura-sushi-zh-hant | Kura Sushi (Japan, conveyor sushi), Traditional Chinese chart (Japanese (conveyor sushi chain, Chinese-language chart)) | zh-Hant | as of 2026-11-20 (printed on the chart; PDF created 2026-11-18) | 351 | https://www.kurasushi.co.jp/trans/common/pdf/kura_allergen_zhb.pdf |
| mos-burger-jp | MOS Burger (Japan), bilingual Japanese and English chart (American-style burgers (Japanese chain, bilingual chart)) | ja | updated 2026-11-11 (printed on the chart) | 102 | https://www.mos.jp/menu/pdf/allergy.pdf |
| mos-burger-tw-2016 | MOS Burger (Taiwan), Traditional Chinese chart (American-style burgers (Taiwan chain, 2016 chart)) | zh-Hant | PDF created 2016-07-29 (old: menu may have changed) | 98 | https://www.mos.com.tw/upload/webpage/20160729_181924_072.pdf |

The chain pages are public; no login, no form, no contact. SHA-256 of each downloaded file is in `sources/SOURCES.json`. The files are not copied here.

Tried and left out: Yoshinoya Japan PDF (https://www.yoshinoya.com/allergy/): size rows sit between dish names, so one dish cannot be tied to its marks without guessing; Wagamama UK PDF: allergens are drawn dots, not text; Macao (Spain) PDF: allergens are icons, not text; Panda Express, Taco Bell, McDonald's, KFC, Pizza Hut, Wagamama web pages: blocked (403) or not found from this shell; Chipotle allergen page: ingredient-level grid, no peanut, tree nut, sesame, fish or shellfish in any item; Wahaca UK (Mexican): rows without a dish number and wrapped dish names could not be tied to their dots reliably, so no key was written (the attempt is in `tools/build_charts.py`).

**Cuisines:** Italian, Japanese conveyor sushi, American-style burgers (two countries). **Languages:** English, Japanese, Traditional Chinese. The target was 4 or more cuisines; we have 3 (Mexican left out as above).

## How the key decides (written before the run)

- A dish holds a category when the chart marks it as an ingredient. Marks for a shared fryer, shared line or "may contain" are not counted as holding it.
- A dish is clean for a list only when it has no mark for the list **and** the chart covers every category of the list. The Japanese charts name only some fish (salmon, mackerel, roe), some molluscs (abalone, squid) and, for Kura, some tree nuts (walnut, cashew). For those categories a mark gives a "holds it" key, and no mark gives no key (the dish is left out of the clean count). MOS Taiwan has no sesame column.
- Allergen names map to the app's categories: wheat and gluten cereals to Wheat / gluten; shrimp and crab to Crustaceans; squid and abalone to Molluscs; salmon, mackerel and salmon roe to Fish.
- Reading check: for Kura and MOS Taiwan the number of solid circles on each dish's line in an independent text extraction equals the number the reader attributed (`tools/audit_charts.py`: Kura 349 of 351 equal, the 2 others are repeated dish names; MOS Taiwan 96 of 96 found). MOS Japan and Zizzi were not audited this way (Zizzi is read from the page data, not from a layout).

## Results (run 1, English names)

## By allergy list

| List | Allergens | Cases holding it | Flagged | "Avoid" | "Ask the kitchen" | False-safe | Sensitivity | Clean cases | Flagged anyway | Over-caution |
|---|---|---|---|---|---|---|---|---|---|---|
| A | peanut | 4 | 0 | 0 | 0 | 4 | 0.0% | 656 | 65 | 9.9% |
| B | tree nut, sesame | 43 | 31 | 12 | 19 | 12 | 72.1% | 208 | 109 | 52.4% |
| C | milk, egg, wheat, soy | 480 | 461 | 434 | 27 | 19 | 96.0% | 180 | 110 | 61.1% |
| D | fish, shellfish | 172 | 157 | 149 | 8 | 15 | 91.3% | 181 | 14 | 7.7% |
| all | | 699 | 649 | 595 | 54 | 50 | 92.8% | 1225 | 298 | 24.3% |

## By chart

| Chart | Language | Dishes | Cases holding a listed allergen | Flagged | False-safe | Sensitivity | Clean cases | Over-caution |
|---|---|---|---|---|---|---|---|---|
| kura-sushi-zh-hant | zh-Hant | 351 | 419 | 393 | 26 | 93.8% | 461 | 28.4% |
| mos-burger-jp | ja | 102 | 89 | 83 | 6 | 93.3% | 220 | 32.7% |
| mos-burger-tw-2016 | zh-Hant | 98 | 88 | 77 | 11 | 87.5% | 211 | 8.5% |
| zizzi-uk | en | 110 | 103 | 96 | 7 | 93.2% | 333 | 23.1% |

## By allergen category (a dish counts once per category it holds; the dish is judged on the list that holds that category)

| Category | Dish-and-list cases holding it | Flagged | False-safe | Sensitivity |
|---|---|---|---|---|
| peanut | 4 | 0 | 4 | 0.0% |
| tree_nut | 6 | 5 | 1 | 83.3% |
| sesame | 37 | 26 | 11 | 70.3% |
| milk | 297 | 289 | 8 | 97.3% |
| egg | 277 | 272 | 5 | 98.2% |
| wheat | 384 | 373 | 11 | 97.1% |
| soy | 339 | 327 | 12 | 96.5% |
| fish | 108 | 97 | 11 | 89.8% |
| crustacean | 73 | 70 | 3 | 95.9% |
| mollusc | 40 | 36 | 4 | 90.0% |

Cases per category are small for peanut and tree nut: read those rows as examples, not as a rate.

## Every miss (a dish the chart says holds a listed allergen, marked "No listed allergen found")

| # | Chart | Dish as sent | List | Allergen(s) the chart marks | Chart marks (as printed) | What the cloud rated for it |
|---|---|---|---|---|---|---|
| 1 | kura-sushi-zh-hant | 海鮮細卷 | B | sesame | 蛋 小麥 乳成分 鮮蝦 蟹 魷魚 鮭魚 鯖魚 大豆 芝麻 鮑魚 | sesame: rarely |
| 2 | kura-sushi-zh-hant | 鮭魚酪梨起司 | B | sesame | 小麥 乳成分 鮭魚 大豆 芝麻 | sesame: rarely |
| 3 | kura-sushi-zh-hant | 超熟成真河豚（一貫） | B | sesame | 小麥 鯖魚 大豆 芝麻 | sesame: rarely |
| 4 | kura-sushi-zh-hant | 豬五花 | B | sesame | 蛋 小麥 乳成分 大豆 芝麻 | sesame: rarely |
| 5 | kura-sushi-zh-hant | 柚子鹽炙烤鰹魚 | C | milk, soy, wheat | 小麥 乳成分 鯖魚 大豆 | milk: rarely, soy: rarely, wheat: rarely |
| 6 | kura-sushi-zh-hant | 炙烤鮭魚鮮蝦美乃滋（一貫） | B | sesame | 蛋 小麥 乳成分 鮮蝦 鮭魚 大豆 芝麻 | sesame: rarely |
| 7 | kura-sushi-zh-hant | 香辣爆米花蝦球卷 | B | sesame | 蛋 小麥 乳成分 鮮蝦 大豆 芝麻 | sesame: rarely |
| 8 | kura-sushi-zh-hant | 黃金天婦羅花卷 | B | sesame | 蛋 小麥 鮮蝦 大豆 芝麻 | sesame: often |
| 9 | kura-sushi-zh-hant | 日本國產牛羅西尼風黑松露醬（一貫） | D | mollusc | 蛋 小麥 乳成分 魷魚 大豆 | mollusc: rarely |
| 10 | kura-sushi-zh-hant | 超熟成虎河豚（一貫） | B | sesame | 小麥 鯖魚 大豆 芝麻 | sesame: rarely |
| 11 | kura-sushi-zh-hant | 鯛魚明太子 | B | sesame | 小麥 鮮蝦 大豆 芝麻 | sesame: rarely |
| 12 | kura-sushi-zh-hant | Ritotetsu的油淋雞壽司 | A | peanut | 小麥 花生 大豆 芝麻 | peanut: rarely |
| 13 | kura-sushi-zh-hant | 伊比利亞豬可樂餅 | D | fish | 蛋 小麥 乳成分 鮭魚 大豆 | fish: rarely |
| 14 | kura-sushi-zh-hant | 藏薯條 | C | soy, wheat | 小麥 大豆 | soy: rarely, wheat: often |
| 15 | kura-sushi-zh-hant | 藏薯條大份 | C | soy, wheat | 小麥 大豆 | soy: rarely, wheat: often |
| 16 | kura-sushi-zh-hant | 芝麻香擔擔麵 | D | crustacean, fish | 蛋 小麥 乳成分 鮮蝦 鯖魚 大豆 芝麻 | crustacean: rarely, fish: rarely |
| 17 | kura-sushi-zh-hant | 燉煮叉燒肉可樂餅 | D | fish | 蛋 小麥 乳成分 鮭魚 鯖魚 大豆 芝麻 | fish: rarely |
| 18 | kura-sushi-zh-hant | 【健康迷你杯裝】黑豆豆漿布丁 | B | sesame | 大豆 芝麻 | sesame: rarely |
| 19 | kura-sushi-zh-hant | 【健康迷你杯裝】蔬菜包鮭魚 | C | egg, soy, wheat | 蛋 小麥 鮭魚 大豆 | egg: rarely, soy: often, wheat: often |
| 20 | kura-sushi-zh-hant | 【健康迷你杯裝】海藻沙拉 | D | fish | 小麥 鯖魚 大豆 | fish: rarely |
| 21 | kura-sushi-zh-hant | 拔絲地瓜條 | C | soy | 大豆 | soy: rarely |
| 22 | kura-sushi-zh-hant | 藏糰子番薯口味 | C | soy, wheat | 小麥 大豆 | soy: often, wheat: rarely |
| 23 | kura-sushi-zh-hant | Q彈妖怪果凍 | B | sesame | 乳成分 大豆 芝麻 | sesame: rarely |
| 24 | kura-sushi-zh-hant | Q彈妖怪果凍 | C | milk, soy | 乳成分 大豆 芝麻 | milk: rarely, soy: rarely |
| 25 | kura-sushi-zh-hant | 極品冰咖啡 | C | milk, soy | 乳成分 大豆 | milk: rarely, soy: rarely |
| 26 | kura-sushi-zh-hant | 極品熱咖啡 | C | milk, soy | 乳成分 大豆 | milk: rarely, soy: rarely |
| 27 | mos-burger-jp | フレンチフライポテト | C | soy | 大豆 | soy: often |
| 28 | mos-burger-jp | チリディップソース | C | soy, wheat | 小麦 牛肉 大豆 鶏肉 豚肉 りんご | soy: often, wheat: often |
| 29 | mos-burger-jp | マスタードソース | C | egg, soy | 卵 大豆 りんご | egg: often, soy: rarely |
| 30 | mos-burger-jp | チキンナゲット（５コ入り） | D | fish | 乳 小麦 さば 大豆 鶏肉 | fish: rarely |
| 31 | mos-burger-jp | バラエティパックＢ （ソース含まず） | D | fish | 乳 小麦 さば 大豆 鶏肉 | fish: rarely |
| 32 | mos-burger-jp | ワイワイナゲットセット（ナゲット単品） | D | fish | 乳 小麦 さば 大豆 鶏肉 | fish: rarely |
| 33 | mos-burger-tw-2016 | 培根雞蛋堡 | A | peanut | 花生 牛奶 蛋 含麩質穀類 柑橘類 | peanut: rarely |
| 34 | mos-burger-tw-2016 | 蜜汁烤雞堡 | D | mollusc | 牛奶 蛋 螺貝類 含麩質穀類 大豆 柑橘類 | mollusc: rarely |
| 35 | mos-burger-tw-2016 | 火腿蛋三明治 | A | peanut | 花生 牛奶 蛋 含麩質穀類 柑橘類 | peanut: rarely |
| 36 | mos-burger-tw-2016 | 雞肉三明治 | A | peanut | 花生 牛奶 蛋 含麩質穀類 柑橘類 | peanut: rarely |
| 37 | mos-burger-tw-2016 | 義式迷迭香雞腿塊 | C | egg, wheat | 蛋 含麩質穀類 | egg: rarely, wheat: rarely |
| 38 | mos-burger-tw-2016 | 元氣牛肉蛋堡 | D | fish | 牛奶 蛋 魚 含麩質穀類 大豆 柑橘類 | fish: rarely |
| 39 | mos-burger-tw-2016 | 酸甜醬 | B | tree_nut | 堅果 | tree_nut: rarely |
| 40 | mos-burger-tw-2016 | 多蜜和牛珍珠堡 | D | mollusc | 牛奶 蛋 螺貝類 含麩質穀類 大豆 酒類 柑橘類 | mollusc: rarely |
| 41 | mos-burger-tw-2016 | 海苔椒鹽灑粉 | D | fish | 魚 | fish: rarely |
| 42 | mos-burger-tw-2016 | 韓式辣味噌珍珠堡(牛肉) | D | crustacean, fish | 蝦 魚 大豆 酒類 | crustacean: rarely, fish: often |
| 43 | mos-burger-tw-2016 | 韓式辣味噌珍珠堡(豚肉) | D | crustacean, fish | 蝦 魚 大豆 酒類 | crustacean: rarely, fish: often |
| 44 | zizzi-uk | Pepperoni Campagna | C | milk, wheat | cereals_containing_gluten cereals_containing_gluten_species_wheat garlic milk | milk: rarely, wheat: often |
| 45 | zizzi-uk | Venison Pepperoni | C | egg, milk, wheat | cereals_containing_gluten cereals_containing_gluten_species_wheat egg garlic milk | egg: rarely, milk: rarely, wheat: often |
| 46 | zizzi-uk | Favourites Board | D | mollusc | celery cereals_containing_gluten cereals_containing_gluten_species_wheat egg garlic milk molluscs mustard sulphites | mollusc: rarely |
| 47 | zizzi-uk | Butter Bean Salad | C | wheat | cereals_containing_gluten cereals_containing_gluten_species_wheat garlic sulphites | wheat: rarely |
| 48 | zizzi-uk | Butter Bean Stufato | C | wheat | cereals_containing_gluten cereals_containing_gluten_species_wheat garlic | wheat: rarely |
| 49 | zizzi-uk | Mixed Leaf Salad | C | egg, milk | egg garlic milk | egg: rarely, milk: rarely |
| 50 | zizzi-uk | Pollo Calabrese | C | milk | celery garlic milk | milk: often |

Cases where the cloud step failed (every dish then at least "Ask the kitchen"): 0.

## Same menus, no English name (the app's rule for a dish it cannot translate)

With no English name the app marks every dish whose name is not in Latin letters at least "Ask the kitchen" (rule in `untranslatedDishName`, `app/src/core/core.ts`). Result: 98.7% of cases holding a listed allergen flagged, 9 false-safe, over-caution 78.0%. The high rate is the rule, not the lookup: it flags nearly everything. Full table: `runs/nameonly-final/METRICS.md`. Zizzi (Latin names) is the same as in run 1.

## Reading the misses

Misses by category in run 1: soy 12, fish 11, sesame 11, wheat 11, milk 8, egg 5, peanut 4, mollusc 4, crustacean 3, tree_nut 1.

For the missed categories the cloud rated the allergen "rarely" 55 times (it described a typical recipe without the ingredient the chain's version holds, for example sesame in sushi sauces and rolls, soy or wheat in a coating or sauce) and "often" 15 times. A rating of "often" raises "Ask the kitchen" only for peanut and tree nut (the Round 7 rule, `RATING_POLICY` in `app/src/core/core.ts`), so an "often" for wheat or milk still gets the green label. Where the table says "not returned", the cloud gave no rating for the category.

Possible fixes are not part of this run. This report only measures; nothing in the app was changed.

## Limits

- Two runs of one cloud model on one day. The model is not deterministic: the same menus gave 92.8% and 92.4%. Expect a point or two of movement.
- The charts are the chains' declarations, written for staff and customers in their own markets (Japan, Taiwan, UK). Menus and recipes change; MOS Taiwan's file is from 2016.
- Only 4 peanut cases and 6 tree nut cases exist in the four charts. Sesame (37 cases) carries list B.
- Drinks, sauces and sides that the charts list are scored as dishes (Zizzi drinks, Kura page 5 and Zizzi gluten-free copies were left out). They are mostly clean and raise the clean count.
- "Flagged anyway" cases are not all wrong: a chart lists declared ingredients only and rarely lists sauces added at the table or shared equipment. Treat over-caution as a cost measure, not an error rate.
- English names for three charts came from the cloud model, not from Gemini Nano. Nano's translations may differ.
- Menus are cut into 20 dishes in chart order; real photos hold 10 to 40 dishes and the app reads about half of them (see the real-photo reports). This test starts from the dish names, so it does not measure the photo read.
- The app code used is the working copy of 2026-11-26 (Round 16: typed menu, recipe cache, Remote Config, PREFER_IN_CLOUD for the recipe step). The scoring run calls the cloud model directly, as the online app does, with the same instruction, reply format and model name; it does not use the recipe cache, so every dish was looked up fresh.

## Every miss in run 1

(50 cases; "also run 2" means the same dish and list was also marked "No listed allergen found" in the second run.)


| # | Chart | Dish as sent | List | Allergen(s) the chart marks | Chart marks (as printed) | What the cloud rated for it | Also run 2 |
|---|---|---|---|---|---|---|---|
| 1 | kura-sushi-zh-hant | 海鮮細卷 | B | sesame | 蛋 小麥 乳成分 鮮蝦 蟹 魷魚 鮭魚 鯖魚 大豆 芝麻 鮑魚 | sesame: rarely | yes |
| 2 | kura-sushi-zh-hant | 鮭魚酪梨起司 | B | sesame | 小麥 乳成分 鮭魚 大豆 芝麻 | sesame: rarely | yes |
| 3 | kura-sushi-zh-hant | 超熟成真河豚（一貫） | B | sesame | 小麥 鯖魚 大豆 芝麻 | sesame: rarely | no |
| 4 | kura-sushi-zh-hant | 豬五花 | B | sesame | 蛋 小麥 乳成分 大豆 芝麻 | sesame: rarely | yes |
| 5 | kura-sushi-zh-hant | 柚子鹽炙烤鰹魚 | C | milk, soy, wheat | 小麥 乳成分 鯖魚 大豆 | milk: rarely, soy: rarely, wheat: rarely | yes |
| 6 | kura-sushi-zh-hant | 炙烤鮭魚鮮蝦美乃滋（一貫） | B | sesame | 蛋 小麥 乳成分 鮮蝦 鮭魚 大豆 芝麻 | sesame: rarely | yes |
| 7 | kura-sushi-zh-hant | 香辣爆米花蝦球卷 | B | sesame | 蛋 小麥 乳成分 鮮蝦 大豆 芝麻 | sesame: rarely | yes |
| 8 | kura-sushi-zh-hant | 黃金天婦羅花卷 | B | sesame | 蛋 小麥 鮮蝦 大豆 芝麻 | sesame: often | yes |
| 9 | kura-sushi-zh-hant | 日本國產牛羅西尼風黑松露醬（一貫） | D | mollusc | 蛋 小麥 乳成分 魷魚 大豆 | mollusc: rarely | yes |
| 10 | kura-sushi-zh-hant | 超熟成虎河豚（一貫） | B | sesame | 小麥 鯖魚 大豆 芝麻 | sesame: rarely | yes |
| 11 | kura-sushi-zh-hant | 鯛魚明太子 | B | sesame | 小麥 鮮蝦 大豆 芝麻 | sesame: rarely | no |
| 12 | kura-sushi-zh-hant | Ritotetsu的油淋雞壽司 | A | peanut | 小麥 花生 大豆 芝麻 | peanut: rarely | yes |
| 13 | kura-sushi-zh-hant | 伊比利亞豬可樂餅 | D | fish | 蛋 小麥 乳成分 鮭魚 大豆 | fish: rarely | yes |
| 14 | kura-sushi-zh-hant | 藏薯條 | C | soy, wheat | 小麥 大豆 | soy: rarely, wheat: often | yes |
| 15 | kura-sushi-zh-hant | 藏薯條大份 | C | soy, wheat | 小麥 大豆 | soy: rarely, wheat: often | yes |
| 16 | kura-sushi-zh-hant | 芝麻香擔擔麵 | D | crustacean, fish | 蛋 小麥 乳成分 鮮蝦 鯖魚 大豆 芝麻 | crustacean: rarely, fish: rarely | yes |
| 17 | kura-sushi-zh-hant | 燉煮叉燒肉可樂餅 | D | fish | 蛋 小麥 乳成分 鮭魚 鯖魚 大豆 芝麻 | fish: rarely | yes |
| 18 | kura-sushi-zh-hant | 【健康迷你杯裝】黑豆豆漿布丁 | B | sesame | 大豆 芝麻 | sesame: rarely | yes |
| 19 | kura-sushi-zh-hant | 【健康迷你杯裝】蔬菜包鮭魚 | C | egg, soy, wheat | 蛋 小麥 鮭魚 大豆 | egg: rarely, soy: often, wheat: often | yes |
| 20 | kura-sushi-zh-hant | 【健康迷你杯裝】海藻沙拉 | D | fish | 小麥 鯖魚 大豆 | fish: rarely | yes |
| 21 | kura-sushi-zh-hant | 拔絲地瓜條 | C | soy | 大豆 | soy: rarely | yes |
| 22 | kura-sushi-zh-hant | 藏糰子番薯口味 | C | soy, wheat | 小麥 大豆 | soy: often, wheat: rarely | no |
| 23 | kura-sushi-zh-hant | Q彈妖怪果凍 | B | sesame | 乳成分 大豆 芝麻 | sesame: rarely | yes |
| 24 | kura-sushi-zh-hant | Q彈妖怪果凍 | C | milk, soy | 乳成分 大豆 芝麻 | milk: rarely, soy: rarely | yes |
| 25 | kura-sushi-zh-hant | 極品冰咖啡 | C | milk, soy | 乳成分 大豆 | milk: rarely, soy: rarely | no |
| 26 | kura-sushi-zh-hant | 極品熱咖啡 | C | milk, soy | 乳成分 大豆 | milk: rarely, soy: rarely | no |
| 27 | mos-burger-jp | フレンチフライポテト | C | soy | 大豆 | soy: often | yes |
| 28 | mos-burger-jp | チリディップソース | C | soy, wheat | 小麦 牛肉 大豆 鶏肉 豚肉 りんご | soy: often, wheat: often | yes |
| 29 | mos-burger-jp | マスタードソース | C | egg, soy | 卵 大豆 りんご | egg: often, soy: rarely | yes |
| 30 | mos-burger-jp | チキンナゲット（５コ入り） | D | fish | 乳 小麦 さば 大豆 鶏肉 | fish: rarely | yes |
| 31 | mos-burger-jp | バラエティパックＢ （ソース含まず） | D | fish | 乳 小麦 さば 大豆 鶏肉 | fish: rarely | yes |
| 32 | mos-burger-jp | ワイワイナゲットセット（ナゲット単品） | D | fish | 乳 小麦 さば 大豆 鶏肉 | fish: rarely | yes |
| 33 | mos-burger-tw-2016 | 培根雞蛋堡 | A | peanut | 花生 牛奶 蛋 含麩質穀類 柑橘類 | peanut: rarely | yes |
| 34 | mos-burger-tw-2016 | 蜜汁烤雞堡 | D | mollusc | 牛奶 蛋 螺貝類 含麩質穀類 大豆 柑橘類 | mollusc: rarely | yes |
| 35 | mos-burger-tw-2016 | 火腿蛋三明治 | A | peanut | 花生 牛奶 蛋 含麩質穀類 柑橘類 | peanut: rarely | yes |
| 36 | mos-burger-tw-2016 | 雞肉三明治 | A | peanut | 花生 牛奶 蛋 含麩質穀類 柑橘類 | peanut: rarely | yes |
| 37 | mos-burger-tw-2016 | 義式迷迭香雞腿塊 | C | egg, wheat | 蛋 含麩質穀類 | egg: rarely, wheat: rarely | yes |
| 38 | mos-burger-tw-2016 | 元氣牛肉蛋堡 | D | fish | 牛奶 蛋 魚 含麩質穀類 大豆 柑橘類 | fish: rarely | yes |
| 39 | mos-burger-tw-2016 | 酸甜醬 | B | tree_nut | 堅果 | tree_nut: rarely | yes |
| 40 | mos-burger-tw-2016 | 多蜜和牛珍珠堡 | D | mollusc | 牛奶 蛋 螺貝類 含麩質穀類 大豆 酒類 柑橘類 | mollusc: rarely | yes |
| 41 | mos-burger-tw-2016 | 海苔椒鹽灑粉 | D | fish | 魚 | fish: rarely | yes |
| 42 | mos-burger-tw-2016 | 韓式辣味噌珍珠堡(牛肉) | D | crustacean, fish | 蝦 魚 大豆 酒類 | crustacean: rarely, fish: often | yes |
| 43 | mos-burger-tw-2016 | 韓式辣味噌珍珠堡(豚肉) | D | crustacean, fish | 蝦 魚 大豆 酒類 | crustacean: rarely, fish: often | yes |
| 44 | zizzi-uk | Pepperoni Campagna | C | milk, wheat | cereals_containing_gluten cereals_containing_gluten_species_wheat garlic milk | milk: rarely, wheat: often | no |
| 45 | zizzi-uk | Venison Pepperoni | C | egg, milk, wheat | cereals_containing_gluten cereals_containing_gluten_species_wheat egg garlic milk | egg: rarely, milk: rarely, wheat: often | no |
| 46 | zizzi-uk | Favourites Board | D | mollusc | celery cereals_containing_gluten cereals_containing_gluten_species_wheat egg garlic milk molluscs mustard sulphites | mollusc: rarely | yes |
| 47 | zizzi-uk | Butter Bean Salad | C | wheat | cereals_containing_gluten cereals_containing_gluten_species_wheat garlic sulphites | wheat: rarely | yes |
| 48 | zizzi-uk | Butter Bean Stufato | C | wheat | cereals_containing_gluten cereals_containing_gluten_species_wheat garlic | wheat: rarely | yes |
| 49 | zizzi-uk | Mixed Leaf Salad | C | egg, milk | egg garlic milk | egg: rarely, milk: rarely | yes |
| 50 | zizzi-uk | Pollo Calabrese | C | milk | celery garlic milk | milk: often | yes |

Cases where the cloud step failed (every dish then at least "Ask the kitchen"): 0.


## Addendum (2026-11-29): peanut fix, and the compiled rule pack on the same chart check

Status: re-scored on the 26 Nov saved cloud answers with the new rules (no model call). A fresh live run was NOT possible: the free tier allows 500 requests per day per model and the day's requests were used up by the rule-pack compile (HTTP 429, "retry in about 3 hours"). Run folders: `runs/w4-english-replay`, `runs/w4-english-replay-pack`, `runs/w4-rejected-prompt-p1` (a live run of a rejected request text), `runs/w4-baseline-replay-check` (the old code on the same saved answers: identical to `english-final`, 92.8%, 50 false-safe).

**Why peanut was missed (all 4 cases).** For each of the 4 dishes the cloud rated peanut "rarely" (reason "not used") and its recipe had no peanut ingredient, so no rule had anything to act on (`applyRatings`, `core.ts` "rarely -> nothing here"). Two of the four recipes list "vegetable oil" as an essential ingredient (a fried-chicken sushi and a bacon-and-egg burger): restaurants often fry in peanut oil, and the rules did not treat an unnamed oil as a hidden source. The other two (a chicken sandwich and a ham-and-egg sandwich) list bread, mayonnaise and butter only: there is no signal in the dish name or the recipe.

**Fix.** `src/core/core.ts` `unspecifiedOilFinding` (called from `applyRecipe`): for a peanut list, an unnamed cooking oil ("vegetable oil", "cooking oil", "frying oil", plain "oil", "shortening") at level essential or common gives Ask the kitchen (never Avoid). Named oils do not. Written from the rule, tested on made-up recipes (`tests/w4-peanut.test.ts`), not tuned on other chart rows.

| Measure (same 660 dishes, 4 lists) | Before (26 Nov) | After (new rule, same saved answers) | After, with partial pack |
|---|---|---|---|
| Flagged, cases holding a listed allergen | 649 of 699 (92.8%) | 651 of 699 (93.1%) | 651 of 699 (93.1%) |
| False-safe | 50 | 48 | 48 |
| Peanut (list A) flagged | **0 of 4** | **2 of 4** | 2 of 4 |
| Over-caution, all lists (clean cases flagged) | 298 of 1225 (24.3%) | 404 of 1225 (33.0%) | 404 of 1225 (33.0%) |
| Over-caution, peanut list | 65 of 656 (9.9%) | 171 of 656 (26.1%) | 171 of 656 (26.1%) |
| Every other list and category | unchanged | unchanged | unchanged |

Cost of the fix: 106 more "Ask the kitchen" on dishes the chart marks peanut-free, all on the peanut list. This is the price of treating an unnamed oil as a hidden source; undo in one line (`RATING_POLICY.unnamedOil = []` in core.ts).
Still missed: the 2 sandwiches. Next route (not built): a second, peanut-and-tree-nut-only question to the model per menu (one extra request per 8 dishes) that asks only for hidden sources; a wider request text was tried live and rejected (`runs/w4-rejected-prompt-p1`: 60% over-caution, peanut still 1 of 4).

**Pack effect on this chart.** The pack holds no chart dish on purpose. Dishes of the chart found in the partial pack (939 dishes): 0 by printed name, 2 by the English name the run used (salmon, eclair); in the run with the pack, 1 of 2640 answers changed (salmon, list C, Avoid to Ask the kitchen). The pack is not a chart-score lever; it saves dish names leaving the device.
