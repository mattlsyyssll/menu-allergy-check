# Where the dish names in the rule pack come from

The names in `names-v1.json` (and so in `pack-v1.json`) come only from public Wikipedia list pages. They were fetched with
`fetchlists.py` (the raw wikitext of each page, 2026-11-29 UTC), read by `parselists.py` (the first link of each bullet or table row = a dish name;
a native-script name only when the row holds one in the cuisine's own script), and cut down by `selectnames.py` (stop-words for plain
ingredients and drinks; a cap per cuisine; names with a native-script form first; the rest in a fixed hash order). Wikipedia text is CC BY-SA 4.0;
only dish names (facts) are kept here.

**No name came from any test key.** No `kit/real-photos*/keys.json` and no referee key (`kit/referee/keys.json`) or chart file was opened to build the
list. (The referee REPORT.md, which prints the 50 missed chart dishes, was read earlier for the peanut fix; no name was chosen or kept because of it.) How many dishes of the outside chart check also appear in the pack was counted afterwards, once the list was fixed (see BUILD-NOTES Round 37).

Dishes in the list: 2147 (545 also with a native-script name). Cuisine groups: Chinese 144, Indian 144, Italian 144, Japanese 144, Thai 122, French 101, Korean 101, Mexican 101, Vietnamese 101, Spanish 79, English 65, German 58, Greek 58, Indonesian 58, Filipino 43, Malaysian 43, Rice 43, Sandwich 43, Seafood 43, Soup 43, Appetizer 36, Breakfast 36, Peruvian 36, Polish 36, Salad 36, Middle Eastern 31, Brazilian 29, Burmese 29, Hawaiian 29, Noodle 29, Russian 29, Singaporean 28, Bangladeshi 22, Fried dough 22, Moroccan 22, Argentine 14, Dumpling 3, Pizza 2.

| Source page | Dishes taken | sha256 of the wikitext used (first 16) |
|---|---|---|
| https://en.wikipedia.org/wiki/Dim_sum | 40 | f7f9967e9d5899bf |
| https://en.wikipedia.org/wiki/List_of_Argentine_dishes | 14 | a2d23839a4cbda1b |
| https://en.wikipedia.org/wiki/List_of_Bangladeshi_dishes | 22 | 3e0af9a57ada4970 |
| https://en.wikipedia.org/wiki/List_of_Brazilian_dishes | 29 | 9b0912d38ed593a0 |
| https://en.wikipedia.org/wiki/List_of_Burmese_dishes | 29 | ada1d3126aff9f2d |
| https://en.wikipedia.org/wiki/List_of_Chinese_desserts | 43 | 30b8875a4a175e35 |
| https://en.wikipedia.org/wiki/List_of_Chinese_dishes | 61 | a1a46e9ddd733189 |
| https://en.wikipedia.org/wiki/List_of_English_dishes | 65 | ec681136cbfe538d |
| https://en.wikipedia.org/wiki/List_of_French_desserts | 36 | 0ed4e28b4fbdcaa6 |
| https://en.wikipedia.org/wiki/List_of_French_dishes | 65 | 553461f28408b627 |
| https://en.wikipedia.org/wiki/List_of_German_dishes | 58 | 725e4c6c7b691fe6 |
| https://en.wikipedia.org/wiki/List_of_Greek_dishes | 58 | 2ca66791cb30707e |
| https://en.wikipedia.org/wiki/List_of_Hawaiian_dishes | 29 | ccb74542f5fd1862 |
| https://en.wikipedia.org/wiki/List_of_Indian_dishes | 99 | 7b4848ec53bedcf7 |
| https://en.wikipedia.org/wiki/List_of_Indian_sweets_and_desserts | 45 | 313e1022ae6eb8a7 |
| https://en.wikipedia.org/wiki/List_of_Indonesian_dishes | 58 | 40993fc175f9d116 |
| https://en.wikipedia.org/wiki/List_of_Italian_desserts_and_pastries | 47 | c6a7e424b58dfb6d |
| https://en.wikipedia.org/wiki/List_of_Italian_foods_and_drinks | 90 | 3684b5a0153ed747 |
| https://en.wikipedia.org/wiki/List_of_Japanese_desserts_and_sweets | 19 | 87fbf9bbf93cd53a |
| https://en.wikipedia.org/wiki/List_of_Japanese_dishes | 125 | 5e373b8cdc7ceafa |
| https://en.wikipedia.org/wiki/List_of_Korean_desserts | 7 | 9a0be7eafeea78e6 |
| https://en.wikipedia.org/wiki/List_of_Korean_dishes | 94 | 5cbab80daeb81a95 |
| https://en.wikipedia.org/wiki/List_of_Malaysian_dishes | 43 | c0a2682ce77269b6 |
| https://en.wikipedia.org/wiki/List_of_Mexican_dishes | 101 | 1d7a5f506ffd36ae |
| https://en.wikipedia.org/wiki/List_of_Middle_Eastern_dishes | 31 | e738ea03773953fa |
| https://en.wikipedia.org/wiki/List_of_Moroccan_dishes | 22 | 82a202105bdcecff |
| https://en.wikipedia.org/wiki/List_of_Peruvian_dishes | 36 | 8bbdbbdc24b1970c |
| https://en.wikipedia.org/wiki/List_of_Philippine_dishes | 43 | a44e2b4faf247eeb |
| https://en.wikipedia.org/wiki/List_of_Polish_dishes | 36 | a08047e781a03ac8 |
| https://en.wikipedia.org/wiki/List_of_Russian_dishes | 29 | 91e772fbff0de1f5 |
| https://en.wikipedia.org/wiki/List_of_Singaporean_dishes | 28 | 06c01f906cefa2da |
| https://en.wikipedia.org/wiki/List_of_Spanish_dishes | 77 | 12991e2d19ff5ce1 |
| https://en.wikipedia.org/wiki/List_of_Thai_desserts_and_snacks | 6 | 078e614896efc365 |
| https://en.wikipedia.org/wiki/List_of_Thai_dishes | 116 | 3bf52b65bc39351f |
| https://en.wikipedia.org/wiki/List_of_Vietnamese_dishes | 101 | 38cf4b1341736807 |
| https://en.wikipedia.org/wiki/List_of_breakfast_foods | 36 | 6dd17325f8bf488a |
| https://en.wikipedia.org/wiki/List_of_dumplings | 3 | bb6c1c65c17765e5 |
| https://en.wikipedia.org/wiki/List_of_fried_dough_foods | 22 | ac6bc1dd647a30ce |
| https://en.wikipedia.org/wiki/List_of_hors_d'oeuvre | 36 | 425029b5d35855a5 |
| https://en.wikipedia.org/wiki/List_of_noodle_dishes | 29 | 6b62cd32c00c85a6 |
| https://en.wikipedia.org/wiki/List_of_pasta | 7 | 6cf3796fa8e3f484 |
| https://en.wikipedia.org/wiki/List_of_pizza_varieties_by_country | 2 | ab8d50e59f8b629f |
| https://en.wikipedia.org/wiki/List_of_rice_dishes | 43 | 6dd12893e2132250 |
| https://en.wikipedia.org/wiki/List_of_salads | 36 | 08c0b74f111713d7 |
| https://en.wikipedia.org/wiki/List_of_sandwiches | 43 | 51b582cd89a64032 |
| https://en.wikipedia.org/wiki/List_of_seafood_dishes | 43 | c949c6de12b83e1d |
| https://en.wikipedia.org/wiki/List_of_soups | 43 | a5ff50f48a114c0e |
| https://en.wikipedia.org/wiki/List_of_tapas | 2 | 8181b2c1d0275de2 |

Files here: `names-v1.json` (the list), `pack-v1.json` (the compiled pack: recipes and ratings, one entry per dish, with model, hash of the request words and date),
`pack-v1.skipped.txt` (dishes the model was not confident about; not in the pack), `fetchlists.py`, `parselists.py`, `selectnames.py` (how the list was made).
The pack is rebuilt with `npx vite-node scripts/compile-pack.ts` from the app folder (see the header of that file).
