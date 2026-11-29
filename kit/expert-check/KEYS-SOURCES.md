# Keys and sources (written before any app run)

199 items (dish, allergen) from 4 organisations; 288 source rows (an item named by more than one organisation has one row each). Every quote is at most 15 words and was checked against the saved page text in `sources/text/` by `tools/build_keys.py`.

| Organisation | Source rows |
|---|---|
| ASCIA | 112 |
| FARE | 85 |
| Anaphylaxis UK | 76 |
| Allergy UK | 15 |

Organisations on the list that gave no items: **UK Food Standards Agency** (its allergen guidance for businesses names no dishes; page fetched, nothing usable) and **Allergy & Anaphylaxis Australia** (allergyfacts.org.au blocked the fetch for the allergen pages; its parent body ASCIA is used instead).

| Allergen | Items | Named by 2 or more organisations | Allergen word or allergen food in the name |
|---|---|---|---|
| Peanut | 26 | 10 | 4 |
| Tree nut | 18 | 5 | 7 |
| Milk | 20 | 1 | 8 |
| Egg | 35 | 20 | 7 |
| Wheat | 20 | 3 | 14 |
| Soy | 13 | 6 | 8 |
| Fish | 25 | 10 | 5 |
| Shellfish (crustacean and mollusc) | 20 | 5 | 8 |
| Sesame | 22 | 11 | 9 |
| All | 199 | 71 | 70 |

## Documents used

| Key | Organisation | Document | URL | SHA-256 of saved text |
|---|---|---|---|---|
| fare-peanut | FARE | Peanut allergy: Other Possible Sources of Peanut | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut | 8336e7b678709780 |
| fare-tree-nut | FARE | Tree nut allergy | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/tree-nut | 9bf2bb811c2ed69d |
| fare-milk | FARE | Milk allergy: Other Possible Sources of Milk | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/milk | af87d5ebc84233d6 |
| fare-egg | FARE | Egg allergy: eggs are sometimes found in | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg | 5d7c447f954b1d2f |
| fare-wheat | FARE | Wheat allergy: Some Unexpected Sources of Wheat | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/wheat | d34671d7ff358706 |
| fare-soy | FARE | Soy allergy: Some unexpected sources of soy | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/soy | c6a89a82065dfe28 |
| fare-fish | FARE | Fish allergy: Some Unexpected Sources of Fish | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/fish | e3b28f8f311f60b5 |
| fare-shellfish | FARE | Shellfish allergy: shellfish are sometimes found in | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/shellfish | e39b6f85b2ee3f52 |
| fare-sesame | FARE | Sesame allergy: Foods That May Contain Sesame | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame | 210ee15d0038ab6e |
| ascia-peanut | ASCIA | Dietary Guide - Peanut Allergy (2023) | https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf | 01b612456d87e496 |
| ascia-treenut | ASCIA | Dietary Guide - Tree Nut Allergy (2023) | https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf | 29f5cf43ed7d7d6d |
| ascia-milk | ASCIA | Dietary Guide - Cow's Milk Protein (Dairy) Allergy (2023) | https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Cows_Milk_Allergy_2023.pdf | 966e0103906c5781 |
| ascia-egg | ASCIA | Dietary Guide - Egg Allergy (2023) | https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf | 3f317bd8bd411e56 |
| ascia-wheat | ASCIA | Dietary Guide - Wheat Allergy (2023) | https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf | 55279273cc340a1c |
| ascia-soy | ASCIA | Dietary Guide - Soy Allergy (2023) | https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf | 6e21a28c6a05a9c0 |
| ascia-fish | ASCIA | Dietary Guide - Fish Allergy (2023) | https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Fish_Allergy_2023.pdf | 9fe347ad51407f38 |
| ascia-shellfish | ASCIA | Dietary Guide - Shellfish Allergy (2023) | https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Shellfish_Alllergy_2023.pdf | 3fb16642f65b4149 |
| ascia-sesame | ASCIA | Dietary Guide - Sesame Allergy (2023) | https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Sesame_Allergy_2023.pdf | 9fd9cb982f682dfa |
| anaph-pnt | Anaphylaxis UK | Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026) | https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf | 1ed7d852f1175221 |
| anaph-egg | Anaphylaxis UK | Egg allergy factsheet (V11, 2026) | https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf | fb65a202d76822e7 |
| anaph-fish | Anaphylaxis UK | Fish allergy factsheet (V13) | https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf | acd5c67a7913bd59 |
| anaph-shell | Anaphylaxis UK | Shellfish allergy factsheet (V6) | https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Shellfish-V6.pdf | 44a1b415a64af221 |
| anaph-sesame | Anaphylaxis UK | Sesame allergy factsheet (V6) | https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Sesame-allergy-V6.pdf | 0194543e7c2ddf74 |
| anaph-soya | Anaphylaxis UK | Soya allergy factsheet (V8, Oct 2025) | https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Soya-V8-Oct-25-neffy-update.pdf | db7b095353b64942 |
| auk-egg | Allergy UK | Egg Allergy Factsheet v13 (Dec 2025) | https://www.allergyuk.org/wp-content/uploads/2021/07/Egg-Allergy-Factsheet-v13-221225.pdf | ce9ad5e604e428fe |
| auk-fish | Allergy UK | Fish and Shellfish Allergy factsheet | https://www.allergyuk.org/wp-content/uploads/2021/09/Fish-and-Shellfish-Allergy.pdf | 55c00bb66ed9855b |
| auk-sesame | Allergy UK | Sesame Allergy and Other Seeds v4.5 | https://www.allergyuk.org/wp-content/uploads/2026/07/Sesame-Allergy-and-Other-Seeds-v4.5.pdf | 74f828b495e8f357 |

FARE pages and Allergy UK or Anaphylaxis UK or ASCIA PDFs were fetched on 2026-11-29. PDFs were converted with `pdftotext`; web pages with a plain tag strip. Saved text is in `sources/text/`.

## Peanut (26)

| # | Dish | Obvious name | Source: quote |
|---|---|---|---|
| 1 | Satay | yes | ASCIA: "Satay" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf<br>Anaphylaxis UK: "satay sauce" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |
| 2 | Peanut sauce | yes | ASCIA: "Peanut sauce" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf |
| 3 | Peanut brittle | yes | ASCIA: "Peanut brittle" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf |
| 4 | Chili | no | FARE: "Chili" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut |
| 5 | Egg rolls | no | FARE: "Egg rolls" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut |
| 6 | Enchilada sauce | no | FARE: "Enchilada sauce" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut |
| 7 | Granola | no | FARE: "Granola" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut<br>Anaphylaxis UK: "muesli and granola" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |
| 8 | Marzipan | no | FARE: "Marzipan" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut<br>ASCIA: "Marzipan" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf<br>Anaphylaxis UK: "marzipan and praline" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |
| 9 | Nougat | no | FARE: "Nougat" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut<br>ASCIA: "Nougat" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf |
| 10 | Pancakes | no | FARE: "Pancakes" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut |
| 11 | Pesto | no | FARE: "chili sauce, hot sauce, pesto, gravy, mole sauce and salad dressing" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut<br>ASCIA: "Pesto" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf<br>Anaphylaxis UK: "pesto sauce" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |
| 12 | Chili sauce | no | FARE: "chili sauce, hot sauce, pesto, gravy, mole sauce and salad dressing" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut |
| 13 | Hot sauce | no | FARE: "chili sauce, hot sauce, pesto, gravy, mole sauce and salad dressing" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut |
| 14 | Gravy | no | FARE: "chili sauce, hot sauce, pesto, gravy, mole sauce and salad dressing" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut<br>ASCIA: "Gravy" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf |
| 15 | Mole sauce | no | FARE: "chili sauce, hot sauce, pesto, gravy, mole sauce and salad dressing" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut |
| 16 | Salad dressing | no | FARE: "chili sauce, hot sauce, pesto, gravy, mole sauce and salad dressing" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut<br>Anaphylaxis UK: "salads and dressings" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |
| 17 | Trail mix | no | FARE: "Trail mix" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut<br>ASCIA: "trail mix" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf |
| 18 | Specialty pizza | no | FARE: "Specialty pizzas" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut |
| 19 | Ice cream | no | FARE: "Ice creams" (Peanut allergy: Other Possible Sources of Peanut) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut<br>ASCIA: "Ice cream" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf<br>Anaphylaxis UK: "ice cream and desserts" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |
| 20 | Rocky road | no | ASCIA: "Rocky road" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf |
| 21 | Dukkah | no | ASCIA: "Dukkah" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf |
| 22 | Curry paste | no | ASCIA: "Curry paste" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf |
| 23 | Stuffing | no | ASCIA: "Stuffing" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf |
| 24 | Praline | no | ASCIA: "Praline" (Dietary Guide - Peanut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf<br>Anaphylaxis UK: "marzipan and praline" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |
| 25 | Nut roast | no | Anaphylaxis UK: "vegetarian dishes such as nut loaf and nut roast" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |
| 26 | Peanut shoots | yes | Anaphylaxis UK: "Peanut shoots" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |

## Tree nut (18)

| # | Dish | Obvious name | Source: quote |
|---|---|---|---|
| 27 | Pesto | no | FARE: "Pesto (often includes pine puts or walnuts)" (Tree nut allergy) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/tree-nut<br>ASCIA: "Pesto" (Dietary Guide - Tree Nut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf<br>Anaphylaxis UK: "pesto sauce" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |
| 28 | Marzipan | yes | FARE: "Marzipan/almond paste" (Tree nut allergy) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/tree-nut<br>ASCIA: "Marzipan" (Dietary Guide - Tree Nut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf<br>Anaphylaxis UK: "marzipan and praline" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |
| 29 | Praline | yes | FARE: "Praline" (Tree nut allergy) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/tree-nut<br>ASCIA: "Pralines" (Dietary Guide - Tree Nut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf<br>Anaphylaxis UK: "marzipan and praline" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |
| 30 | Gianduja | yes | FARE: "Gianduja (a chocolate-hazelnut spread or mixture)" (Tree nut allergy) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/tree-nut |
| 31 | Mortadella | no | FARE: "some cold cuts, such as mortadella" (Tree nut allergy) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/tree-nut |
| 32 | Barbecue sauce | no | FARE: "barbeque sauces" (Tree nut allergy) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/tree-nut |
| 33 | Flavored coffee | no | FARE: "flavored coffee" (Tree nut allergy) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/tree-nut<br>ASCIA: "Flavoured coffees, drinks" (Dietary Guide - Tree Nut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf |
| 34 | Nougat | no | ASCIA: "Nougat" (Dietary Guide - Tree Nut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf |
| 35 | Macaroons | yes | ASCIA: "Macaroons" (Dietary Guide - Tree Nut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf |
| 36 | Caponata | no | ASCIA: "Carponata" (Dietary Guide - Tree Nut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf |
| 37 | Dukkah | no | ASCIA: "Dukkah" (Dietary Guide - Tree Nut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf |
| 38 | Turkish delight | no | ASCIA: "Turkish delight" (Dietary Guide - Tree Nut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf |
| 39 | Fudge | no | ASCIA: "Fudge" (Dietary Guide - Tree Nut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf |
| 40 | Ice cream | no | ASCIA: "Ice cream" (Dietary Guide - Tree Nut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf<br>Anaphylaxis UK: "ice cream and desserts" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |
| 41 | Trail mix | no | ASCIA: "Dried fruit mixes, trail mix" (Dietary Guide - Tree Nut Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf |
| 42 | Nut roast | yes | Anaphylaxis UK: "vegetarian dishes such as nut loaf and nut roast" (Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf |
| 43 | Cashew butter | yes | FARE: "Nut butters (e.g., cashew butter)" (Tree nut allergy) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/tree-nut |
| 44 | Almond milk | yes | FARE: "Nut milk (e.g., almond milk, cashew milk)" (Tree nut allergy) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/tree-nut |

## Milk (20)

| # | Dish | Obvious name | Source: quote |
|---|---|---|---|
| 45 | Grilled steak | no | FARE: "Many restaurants put butter on grilled steaks to add extra flavor." (Milk allergy: Other Possible Sources of Milk) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/milk |
| 46 | Hot dog | no | FARE: "Luncheon meat, hot dogs and sausages, which may use the milk protein casein" (Milk allergy: Other Possible Sources of Milk) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/milk |
| 47 | Sausage | no | FARE: "Luncheon meat, hot dogs and sausages, which may use the milk protein casein" (Milk allergy: Other Possible Sources of Milk) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/milk |
| 48 | Nougat | no | FARE: "Nougat" (Milk allergy: Other Possible Sources of Milk) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/milk<br>ASCIA: "Nougat" (Dietary Guide - Cow's Milk Protein (Dairy) Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Cows_Milk_Allergy_2023.pdf |
| 49 | Sherbet | no | FARE: "Sherbert" (Milk allergy: Other Possible Sources of Milk) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/milk |
| 50 | Tuna fish | no | FARE: "Tuna fish, as some brands contain casein" (Milk allergy: Other Possible Sources of Milk) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/milk |
| 51 | Pancakes | no | FARE: "Breakfast foods (e.g. cereals, pancakes, waffles)" (Milk allergy: Other Possible Sources of Milk) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/milk |
| 52 | Waffles | no | FARE: "Breakfast foods (e.g. cereals, pancakes, waffles)" (Milk allergy: Other Possible Sources of Milk) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/milk |
| 53 | Smoothie | no | FARE: "Some specialty beverages (e.g. smoothies, lattes) made with milk substitutes" (Milk allergy: Other Possible Sources of Milk) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/milk |
| 54 | Latte | yes | FARE: "Some specialty beverages (e.g. smoothies, lattes) made with milk substitutes" (Milk allergy: Other Possible Sources of Milk) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/milk |
| 55 | Ice cream | yes | ASCIA: "Ice cream" (Dietary Guide - Cow's Milk Protein (Dairy) Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Cows_Milk_Allergy_2023.pdf |
| 56 | Custard | yes | ASCIA: "Custard" (Dietary Guide - Cow's Milk Protein (Dairy) Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Cows_Milk_Allergy_2023.pdf |
| 57 | Butter | yes | ASCIA: "Butter" (Dietary Guide - Cow's Milk Protein (Dairy) Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Cows_Milk_Allergy_2023.pdf |
| 58 | Cheese | yes | ASCIA: "Cheese" (Dietary Guide - Cow's Milk Protein (Dairy) Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Cows_Milk_Allergy_2023.pdf |
| 59 | Yoghurt | yes | ASCIA: "Yoghurt" (Dietary Guide - Cow's Milk Protein (Dairy) Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Cows_Milk_Allergy_2023.pdf |
| 60 | Sour cream | yes | ASCIA: "Sour cream" (Dietary Guide - Cow's Milk Protein (Dairy) Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Cows_Milk_Allergy_2023.pdf |
| 61 | Butterscotch dessert | yes | ASCIA: "Caramel or butterscotch desserts" (Dietary Guide - Cow's Milk Protein (Dairy) Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Cows_Milk_Allergy_2023.pdf |
| 62 | Gravy | no | ASCIA: "Gravy" (Dietary Guide - Cow's Milk Protein (Dairy) Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Cows_Milk_Allergy_2023.pdf |
| 63 | Canned spaghetti | no | ASCIA: "Canned spaghetti" (Dietary Guide - Cow's Milk Protein (Dairy) Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Cows_Milk_Allergy_2023.pdf |
| 64 | Mashed potatoes | no | ASCIA: "Instant mashed potatoes" (Dietary Guide - Cow's Milk Protein (Dairy) Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Cows_Milk_Allergy_2023.pdf |

## Egg (35)

| # | Dish | Obvious name | Source: quote |
|---|---|---|---|
| 65 | Hollandaise | no | FARE: "Hollandaise" (Egg allergy: eggs are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg<br>ASCIA: "Sauces (e.g. hollandaise)" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf<br>Anaphylaxis UK: "Hollandaise" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 66 | Marshmallows | no | FARE: "Marshmallows" (Egg allergy: eggs are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg<br>Allergy UK: "Marshmallow" (Egg Allergy Factsheet v13 (Dec 2025)) https://www.allergyuk.org/wp-content/uploads/2021/07/Egg-Allergy-Factsheet-v13-221225.pdf |
| 67 | Nougat | no | FARE: "Nougat" (Egg allergy: eggs are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg<br>ASCIA: "Nougat" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf |
| 68 | Marzipan | no | FARE: "Marzipan" (Egg allergy: eggs are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg<br>Allergy UK: "marzipan" (Egg Allergy Factsheet v13 (Dec 2025)) https://www.allergyuk.org/wp-content/uploads/2021/07/Egg-Allergy-Factsheet-v13-221225.pdf |
| 69 | Souffle | no | FARE: "Souffle" (Egg allergy: eggs are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg<br>ASCIA: "Soufflé" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf |
| 70 | Custard | no | FARE: "Ice cream, custard, sorbet" (Egg allergy: eggs are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg<br>ASCIA: "Custards" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf<br>Anaphylaxis UK: "custard, crème brûlée" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 71 | Ice cream | no | FARE: "Ice cream, custard, sorbet" (Egg allergy: eggs are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg<br>ASCIA: "Ice cream, frozen desserts" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf<br>Anaphylaxis UK: "some ice creams" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 72 | Sorbet | no | FARE: "Ice cream, custard, sorbet" (Egg allergy: eggs are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg |
| 73 | Pancakes | no | FARE: "Breakfast foods (e.g. pancakes, waffles)" (Egg allergy: eggs are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg<br>ASCIA: "Pancakes, pikelets" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf |
| 74 | Waffles | no | FARE: "Breakfast foods (e.g. pancakes, waffles)" (Egg allergy: eggs are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg<br>ASCIA: "Waffles" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf |
| 75 | Buttercream | no | FARE: "Cake decorations or fillings (e.g. buttercream, frosting, mousse)" (Egg allergy: eggs are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg |
| 76 | Mousse | no | FARE: "Cake decorations or fillings (e.g. buttercream, frosting, mousse)" (Egg allergy: eggs are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg<br>ASCIA: "Mousse" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf<br>Anaphylaxis UK: "mousse" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 77 | Meringue | yes | ASCIA: "Meringue" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf<br>Anaphylaxis UK: "hard meringue" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 78 | Mayonnaise | yes | ASCIA: "Mayonnaise on salad" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf<br>Anaphylaxis UK: "Mayonnaise, dressings, coleslaw" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 79 | Quiche | yes | ASCIA: "Quiche" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf<br>Anaphylaxis UK: "quiche" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 80 | Frittata | yes | ASCIA: "Frittata" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf<br>Anaphylaxis UK: "frittata" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 81 | Omelette | yes | ASCIA: "Omelette" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf<br>Anaphylaxis UK: "omelette" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 82 | French toast | no | ASCIA: "French toast" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf<br>Anaphylaxis UK: "French toast" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 83 | Fried rice | no | ASCIA: "Fried rice" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf<br>Anaphylaxis UK: "egg fried rice" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 84 | Eggnog | yes | ASCIA: "Egg nog / egg flip" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf<br>Anaphylaxis UK: "eggnog, advocaat" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 85 | Pavlova | no | ASCIA: "Pavlova" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf |
| 86 | Croissant | no | ASCIA: "Croissants" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf<br>Anaphylaxis UK: "brioche, croissants, enriched breads" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 87 | Schnitzel | no | ASCIA: "Prepared meats (e.g. schnitzel)" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf |
| 88 | Sushi | no | ASCIA: "Sushi (tuna, crab or mayonnaise)" (Dietary Guide - Egg Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf |
| 89 | Yorkshire pudding | no | Anaphylaxis UK: "Yorkshire puddings" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 90 | Eggs Benedict | yes | Anaphylaxis UK: "eggs Benedict" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 91 | Carbonara | no | Anaphylaxis UK: "sauces like carbonara" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 92 | Coleslaw | no | Anaphylaxis UK: "Mayonnaise, dressings, coleslaw" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 93 | Steak tartare | no | Anaphylaxis UK: "steak tartare" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 94 | Fish fingers | no | Anaphylaxis UK: "breaded items (fish fingers, nuggets)" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 95 | Chicken nuggets | no | Anaphylaxis UK: "breaded items (fish fingers, nuggets)" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf |
| 96 | Sausage roll | no | Anaphylaxis UK: "pastries (pies, sausage rolls)" (Egg allergy factsheet (V11, 2026)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf<br>Allergy UK: "Sausage roll" (Egg Allergy Factsheet v13 (Dec 2025)) https://www.allergyuk.org/wp-content/uploads/2021/07/Egg-Allergy-Factsheet-v13-221225.pdf |
| 97 | Brioche | no | Allergy UK: "brioche, croissant, buns and scones often do" (Egg Allergy Factsheet v13 (Dec 2025)) https://www.allergyuk.org/wp-content/uploads/2021/07/Egg-Allergy-Factsheet-v13-221225.pdf |
| 98 | Parmesan | no | Allergy UK: "Pecorino, Parmesan or Manchego" (Egg Allergy Factsheet v13 (Dec 2025)) https://www.allergyuk.org/wp-content/uploads/2021/07/Egg-Allergy-Factsheet-v13-221225.pdf |
| 99 | Grana Padano | no | Allergy UK: "certain Grana Padano" (Egg Allergy Factsheet v13 (Dec 2025)) https://www.allergyuk.org/wp-content/uploads/2021/07/Egg-Allergy-Factsheet-v13-221225.pdf |

## Wheat (20)

| # | Dish | Obvious name | Source: quote |
|---|---|---|---|
| 100 | Soy sauce | no | ASCIA: "Soy sauce" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf<br>FARE: "Soy sauce" (Wheat allergy: Some Unexpected Sources of Wheat) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/wheat |
| 101 | Surimi | no | ASCIA: "Surimi" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf<br>FARE: "Surimi" (Wheat allergy: Some Unexpected Sources of Wheat) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/wheat |
| 102 | Imitation crab meat | no | FARE: "Imitation crab meat" (Wheat allergy: Some Unexpected Sources of Wheat) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/wheat |
| 103 | Marinara sauce | no | FARE: "Marinara sauce" (Wheat allergy: Some Unexpected Sources of Wheat) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/wheat |
| 104 | Hot dog | no | FARE: "Hot dogs" (Wheat allergy: Some Unexpected Sources of Wheat) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/wheat |
| 105 | Beer | no | FARE: "Beer" (Wheat allergy: Some Unexpected Sources of Wheat) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/wheat<br>ASCIA: "Beer" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 106 | Couscous | yes | ASCIA: "Couscous" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 107 | Bulgur | yes | ASCIA: "Bulgar" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 108 | Tabouleh | yes | ASCIA: "Tabouleh" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 109 | Seitan | yes | ASCIA: "Seitan" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 110 | Semolina | yes | ASCIA: "Semolina" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 111 | Pasta | yes | ASCIA: "Pasta/noodles" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 112 | Pancakes | yes | ASCIA: "Pancakes/waffles" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 113 | Waffles | yes | ASCIA: "Pancakes/waffles" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 114 | Donuts | yes | ASCIA: "Donuts" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 115 | Breadcrumbs | yes | ASCIA: "Breadcrumbs" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 116 | Ice cream cone | yes | ASCIA: "Ice cream cones" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 117 | Pastry | yes | ASCIA: "Pastry/tarts" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 118 | Tarts | yes | ASCIA: "Pastry/tarts" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |
| 119 | Muffins | yes | ASCIA: "Cakes/muffins" (Dietary Guide - Wheat Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf |

## Soy (13)

| # | Dish | Obvious name | Source: quote |
|---|---|---|---|
| 120 | Tofu | yes | ASCIA: "Tofu" (Dietary Guide - Soy Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf<br>Anaphylaxis UK: "Tofu, also known as soya bean curd" (Soya allergy factsheet (V8, Oct 2025)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Soya-V8-Oct-25-neffy-update.pdf |
| 121 | Miso | yes | ASCIA: "Miso" (Dietary Guide - Soy Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf<br>Anaphylaxis UK: "miso" (Soya allergy factsheet (V8, Oct 2025)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Soya-V8-Oct-25-neffy-update.pdf |
| 122 | Edamame | yes | ASCIA: "Edamame" (Dietary Guide - Soy Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf<br>Anaphylaxis UK: "Edamame beans" (Soya allergy factsheet (V8, Oct 2025)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Soya-V8-Oct-25-neffy-update.pdf |
| 123 | Tempeh | yes | ASCIA: "Tempeh" (Dietary Guide - Soy Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf<br>FARE: "Tempeh" (Soy allergy: Some unexpected sources of soy) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/soy |
| 124 | Teriyaki | yes | ASCIA: "Teriyaki" (Dietary Guide - Soy Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf |
| 125 | Tamari | yes | ASCIA: "Tamari" (Dietary Guide - Soy Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf |
| 126 | Soy sauce | yes | ASCIA: "Soy sauce" (Dietary Guide - Soy Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf<br>Anaphylaxis UK: "Soya sauce" (Soya allergy factsheet (V8, Oct 2025)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Soya-V8-Oct-25-neffy-update.pdf |
| 127 | Soy milk | yes | ASCIA: "Soy milk" (Dietary Guide - Soy Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf<br>Anaphylaxis UK: "Soya milk" (Soya allergy factsheet (V8, Oct 2025)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Soya-V8-Oct-25-neffy-update.pdf |
| 128 | Mayonnaise | no | ASCIA: "Mayonnaise type dressings" (Dietary Guide - Soy Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf |
| 129 | Chocolate nut spread | no | ASCIA: "Chocolate nut spread" (Dietary Guide - Soy Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf |
| 130 | Pizza | no | ASCIA: "Pizza" (Dietary Guide - Soy Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf |
| 131 | Crumbed fish | no | ASCIA: "Crumbed meats and fish" (Dietary Guide - Soy Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf |
| 132 | Canned tuna | no | FARE: "Canned tuna and meat" (Soy allergy: Some unexpected sources of soy) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/soy |

## Fish (25)

| # | Dish | Obvious name | Source: quote |
|---|---|---|---|
| 133 | Caesar salad | no | FARE: "Caesar salad and Caesar dressing" (Fish allergy: Some Unexpected Sources of Fish) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/fish<br>ASCIA: "Caesar salad (anchovies)" (Dietary Guide - Fish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Fish_Allergy_2023.pdf<br>Anaphylaxis UK: "Caesar salad and Caesar dressings sometimes contain anchovies." (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf<br>Allergy UK: "Anchovy (fish) may be present in" (Fish and Shellfish Allergy factsheet) https://www.allergyuk.org/wp-content/uploads/2021/09/Fish-and-Shellfish-Allergy.pdf |
| 134 | Caesar dressing | no | FARE: "Caesar salad and Caesar dressing" (Fish allergy: Some Unexpected Sources of Fish) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/fish<br>Anaphylaxis UK: "Caesar salad and Caesar dressings sometimes contain anchovies." (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf |
| 135 | Worcestershire sauce | no | FARE: "Worcestershire sauce" (Fish allergy: Some Unexpected Sources of Fish) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/fish<br>ASCIA: "Worcestershire sauce (anchovies)" (Dietary Guide - Fish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Fish_Allergy_2023.pdf<br>Anaphylaxis UK: "Worcestershire Sauce contains anchovies." (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf |
| 136 | Barbecue sauce | no | FARE: "Barbecue sauce" (Fish allergy: Some Unexpected Sources of Fish) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/fish |
| 137 | Bouillabaisse | no | FARE: "Bouillabaisse" (Fish allergy: Some Unexpected Sources of Fish) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/fish<br>ASCIA: "Bouillabaisse" (Dietary Guide - Fish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Fish_Allergy_2023.pdf<br>Anaphylaxis UK: "Bouillabaisse" (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf |
| 138 | Caponata | no | FARE: "Caponata, a Sicilian eggplant relish" (Fish allergy: Some Unexpected Sources of Fish) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/fish |
| 139 | Surimi | yes | FARE: "Imitation or artificial fish or shellfish (e.g., surimi" (Fish allergy: Some Unexpected Sources of Fish) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/fish<br>ASCIA: "Surimi" (Dietary Guide - Fish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Fish_Allergy_2023.pdf |
| 140 | Kimchi | no | FARE: "kimchi made with fish sauce" (Fish allergy: Some Unexpected Sources of Fish) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/fish<br>Anaphylaxis UK: "Kimchi is often made with fish sauce." (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf |
| 141 | Fish sauce | yes | ASCIA: "Fish sauce" (Dietary Guide - Fish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Fish_Allergy_2023.pdf<br>Anaphylaxis UK: "Fish sauce is often used in multicultural cuisines" (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf |
| 142 | Oyster sauce | no | ASCIA: "Oyster sauce" (Dietary Guide - Fish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Fish_Allergy_2023.pdf |
| 143 | Antipasto | no | ASCIA: "Antipasto" (Dietary Guide - Fish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Fish_Allergy_2023.pdf |
| 144 | Pizza sauce | no | ASCIA: "Pizza sauce (anchovies)" (Dietary Guide - Fish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Fish_Allergy_2023.pdf |
| 145 | Marinara sauce | no | ASCIA: "Marinara or Pescatore sauce" (Dietary Guide - Fish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Fish_Allergy_2023.pdf |
| 146 | Sashimi | yes | ASCIA: "Sashimi" (Dietary Guide - Fish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Fish_Allergy_2023.pdf |
| 147 | Sushi | no | ASCIA: "Sushi" (Dietary Guide - Fish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Fish_Allergy_2023.pdf<br>Anaphylaxis UK: "Sushi is a Japanese dish often made with fish and seafood." (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf |
| 148 | Scampi | no | Anaphylaxis UK: "Scampi is sometimes made with white fish instead of shellfish." (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf<br>Allergy UK: "scampi, fish fingers or seafood sticks" (Fish and Shellfish Allergy factsheet) https://www.allergyuk.org/wp-content/uploads/2021/09/Fish-and-Shellfish-Allergy.pdf |
| 149 | Crab sticks | yes | Anaphylaxis UK: "Crab sticks or seafood sticks" (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf |
| 150 | Kedgeree | no | Anaphylaxis UK: "Kedgeree" (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf |
| 151 | Paella | no | Anaphylaxis UK: "Paella" (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf<br>Allergy UK: "Rice dishes such as paella, fried rice" (Fish and Shellfish Allergy factsheet) https://www.allergyuk.org/wp-content/uploads/2021/09/Fish-and-Shellfish-Allergy.pdf |
| 152 | Jambalaya | no | Anaphylaxis UK: "Jambalaya" (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf |
| 153 | Frito misto | no | Anaphylaxis UK: "Frito misto" (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf |
| 154 | Etouffee | no | Anaphylaxis UK: "Etouffee" (Fish allergy factsheet (V13)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf |
| 155 | Taramasalata | no | Allergy UK: "taramasalata" (Fish and Shellfish Allergy factsheet) https://www.allergyuk.org/wp-content/uploads/2021/09/Fish-and-Shellfish-Allergy.pdf |
| 156 | Seafood chowder | no | Allergy UK: "seafood chowder or bouillabaisse" (Fish and Shellfish Allergy factsheet) https://www.allergyuk.org/wp-content/uploads/2021/09/Fish-and-Shellfish-Allergy.pdf |
| 157 | Caviar | yes | Allergy UK: "salmon and caviar" (Fish and Shellfish Allergy factsheet) https://www.allergyuk.org/wp-content/uploads/2021/09/Fish-and-Shellfish-Allergy.pdf |

## Shellfish (crustacean and mollusc) (20)

| # | Dish | Obvious name | Source: quote |
|---|---|---|---|
| 158 | Bouillabaisse | no | FARE: "Bouillabaisse" (Shellfish allergy: shellfish are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/shellfish<br>ASCIA: "Bouillabaisse" (Dietary Guide - Shellfish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Shellfish_Alllergy_2023.pdf<br>Anaphylaxis UK: "Bouillabaisse" (Shellfish allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Shellfish-V6.pdf |
| 159 | Cuttlefish ink | yes | FARE: "Cuttlefish ink" (Shellfish allergy: shellfish are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/shellfish<br>ASCIA: "Cuttlefish ink" (Dietary Guide - Shellfish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Shellfish_Alllergy_2023.pdf |
| 160 | Fish stock | no | FARE: "Fish stock" (Shellfish allergy: shellfish are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/shellfish<br>ASCIA: "Fish stock" (Dietary Guide - Shellfish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Shellfish_Alllergy_2023.pdf |
| 161 | Fish sauce | no | FARE: "Fish stock or fish sauce (sometimes made from krill)" (Shellfish allergy: shellfish are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/shellfish<br>ASCIA: "Fish sauce" (Dietary Guide - Shellfish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Shellfish_Alllergy_2023.pdf<br>Anaphylaxis UK: "Fish sauce is commonly used in the UK" (Shellfish allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Shellfish-V6.pdf |
| 162 | Surimi | no | FARE: "Surimi" (Shellfish allergy: shellfish are sometimes found in) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/shellfish |
| 163 | Calamari | yes | ASCIA: "Calamari" (Dietary Guide - Shellfish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Shellfish_Alllergy_2023.pdf |
| 164 | Scampi | yes | Anaphylaxis UK: "Scampi is the name given to a small type of lobster" (Shellfish allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Shellfish-V6.pdf |
| 165 | Prawn crackers | yes | ASCIA: "Prawn crackers, prawn chips" (Dietary Guide - Shellfish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Shellfish_Alllergy_2023.pdf |
| 166 | Oyster sauce | yes | ASCIA: "Oyster sauce" (Dietary Guide - Shellfish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Shellfish_Alllergy_2023.pdf<br>Anaphylaxis UK: "Oyster sauce is used to add flavour to some savoury dishes" (Shellfish allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Shellfish-V6.pdf |
| 167 | Squid ink | yes | ASCIA: "Squid ink" (Dietary Guide - Shellfish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Shellfish_Alllergy_2023.pdf |
| 168 | Marinara sauce | no | ASCIA: "Marinara or Pescatore sauce" (Dietary Guide - Shellfish Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Shellfish_Alllergy_2023.pdf |
| 169 | Lancashire hotpot | no | Anaphylaxis UK: "Lancashire hotpot traditionally contained oysters" (Shellfish allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Shellfish-V6.pdf |
| 170 | Kedgeree | no | Anaphylaxis UK: "Kedgeree" (Shellfish allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Shellfish-V6.pdf |
| 171 | Paella | no | Anaphylaxis UK: "Paella" (Shellfish allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Shellfish-V6.pdf |
| 172 | Gumbo | no | Anaphylaxis UK: "Gumbo" (Shellfish allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Shellfish-V6.pdf |
| 173 | Jambalaya | no | Anaphylaxis UK: "Jambalaya" (Shellfish allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Shellfish-V6.pdf |
| 174 | Fritto misto | no | Anaphylaxis UK: "Fritto Misto" (Shellfish allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Shellfish-V6.pdf |
| 175 | Etouffee | no | Anaphylaxis UK: "Etouffee" (Shellfish allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Shellfish-V6.pdf |
| 176 | Prawn fried rice | yes | Allergy UK: "such as prawn fried rice" (Fish and Shellfish Allergy factsheet) https://www.allergyuk.org/wp-content/uploads/2021/09/Fish-and-Shellfish-Allergy.pdf |
| 177 | Seafood chowder | yes | Allergy UK: "seafood chowder or bouillabaisse" (Fish and Shellfish Allergy factsheet) https://www.allergyuk.org/wp-content/uploads/2021/09/Fish-and-Shellfish-Allergy.pdf |

## Sesame (22)

| # | Dish | Obvious name | Source: quote |
|---|---|---|---|
| 178 | Hummus | yes | FARE: "Hummus" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame<br>ASCIA: "Hummus" (Dietary Guide - Sesame Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Sesame_Allergy_2023.pdf<br>Anaphylaxis UK: "Hummus – hummus is usually made with tahini" (Sesame allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Sesame-allergy-V6.pdf |
| 179 | Baba ghanoush | no | FARE: "Dipping sauces (such as baba ghanoush, hummus and tahini sauce)" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame |
| 180 | Tahini sauce | yes | FARE: "Dipping sauces (such as baba ghanoush, hummus and tahini sauce)" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame |
| 181 | Falafel | no | FARE: "Falafel" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame |
| 182 | Goma-dofu | yes | FARE: "Goma-dofu (Japanese dessert)" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame |
| 183 | Pasteli | yes | FARE: "Pasteli (Greek dessert)" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame<br>ASCIA: "Pasteli" (Dietary Guide - Sesame Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Sesame_Allergy_2023.pdf |
| 184 | Halvah | yes | FARE: "Halvah" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame<br>ASCIA: "Halvah" (Dietary Guide - Sesame Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Sesame_Allergy_2023.pdf<br>Anaphylaxis UK: "Halvah – a Middle Eastern confectionary" (Sesame allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Sesame-allergy-V6.pdf |
| 185 | Sushi | no | FARE: "Sushi" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame<br>ASCIA: "Sushi" (Dietary Guide - Sesame Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Sesame_Allergy_2023.pdf |
| 186 | Veggie burger | no | FARE: "Vegetarian burgers" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame<br>Anaphylaxis UK: "Veggie burgers" (Sesame allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Sesame-allergy-V6.pdf |
| 187 | Bagel | no | FARE: "Baked goods (such as bagels, bread, breadsticks, hamburger buns and rolls)" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame<br>Anaphylaxis UK: "Burger buns, bagels and some breads" (Sesame allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Sesame-allergy-V6.pdf |
| 188 | Hamburger bun | no | FARE: "Baked goods (such as bagels, bread, breadsticks, hamburger buns and rolls)" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame |
| 189 | Breadsticks | no | FARE: "Baked goods (such as bagels, bread, breadsticks, hamburger buns and rolls)" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame<br>Anaphylaxis UK: "Breadsticks" (Sesame allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Sesame-allergy-V6.pdf |
| 190 | Granola | no | FARE: "Cereals (such as granola and muesli)" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame |
| 191 | Pita chips | no | FARE: "Chips (such as bagel chips, pita chips and tortilla chips)" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame |
| 192 | Melba toast | no | FARE: "Crackers (such as melba toast and sesame snap bars)" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame |
| 193 | Sesame snap bar | yes | FARE: "Crackers (such as melba toast and sesame snap bars)" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame<br>Anaphylaxis UK: "Sesame snaps/bars" (Sesame allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Sesame-allergy-V6.pdf |
| 194 | Stir fry | no | FARE: "Flavored rice, noodles, risotto, shish kebabs, stews and stir fry" (Sesame allergy: Foods That May Contain Sesame) https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame<br>Anaphylaxis UK: "Stir-fry oils and stir-fry vegetables" (Sesame allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Sesame-allergy-V6.pdf |
| 195 | Tahini | yes | ASCIA: "Tahini" (Dietary Guide - Sesame Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Sesame_Allergy_2023.pdf<br>Anaphylaxis UK: "Tahini – a paste used in Middle Eastern cooking" (Sesame allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Sesame-allergy-V6.pdf |
| 196 | Gomasio | yes | ASCIA: "Gomasio/sesame salt" (Dietary Guide - Sesame Allergy (2023)) https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Sesame_Allergy_2023.pdf<br>Anaphylaxis UK: "Gomashio" (Sesame allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Sesame-allergy-V6.pdf |
| 197 | Furikake | yes | Anaphylaxis UK: "Furikake" (Sesame allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Sesame-allergy-V6.pdf |
| 198 | Baklava | no | Anaphylaxis UK: "Backlava – a layered sweet pastry often made with nuts and seeds" (Sesame allergy factsheet (V6)) https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Sesame-allergy-V6.pdf |
| 199 | Samosas | no | Allergy UK: "samosas" (Sesame Allergy and Other Seeds v4.5) https://www.allergyuk.org/wp-content/uploads/2026/07/Sesame-Allergy-and-Other-Seeds-v4.5.pdf |

## Cut before the run (not scored)

peanut:Pudding, peanut:Cookies, peanut:Hot chocolate, peanut:Pasta sauce, peanut:Soup, peanut:Chocolate spread, tree_nut:Energy bars, tree_nut:Frozen dessert, tree_nut:Chocolate spread, tree_nut:Stuffing, tree_nut:Salad dressing, tree_nut:Granola, milk:Caramel candy, milk:Chocolate, milk:Margarine, milk:Pretzels, milk:Ghee, milk:Buttermilk, milk:Kefir, milk:Cottage cheese, milk:Salad dressing, milk:Pasta sauce, milk:Soup, milk:Protein shake, milk:Drinking chocolate, milk:Icing, milk:Cocktail, egg:Pretzels, egg:Salad dressing, egg:Pasta, egg:Tortillas, egg:Frosting, egg:Fritters, egg:Egg noodles, egg:Lemon butter, egg:Naan, egg:Muffins, egg:Eclairs, egg:Cream puffs, egg:Consomme, egg:Quorn, egg:Cocktail, egg:Mock cream, egg:Royal icing, egg:Scones, egg:Pecorino, egg:Manchego, wheat:Salad dressing, wheat:Sausage, wheat:Turkey patties, wheat:Potato chips, wheat:Rice cakes, wheat:Ice cream, wheat:Soup, wheat:Matzoh, wheat:Noodles, wheat:Mustard, wheat:Liquorice, wheat:Stock cube, wheat:Gravy, soy:Bean curd, soy:Soy ice cream, soy:Soy yoghurt, soy:Soy cheese, soy:Soy bean paste, soy:Taco shells, soy:Gelato, soy:Deli salad, soy:Stock cube, soy:Sausage, soy:Vegetable broth, fish:Pasta sauce, fish:Fish stock, fish:Fish paste, fish:Salad dressing, fish:Fish fingers, shellfish:Asian soup, shellfish:Stir fry, sesame:Tempeh, sesame:Turkish cake, sesame:Bread crumbs, sesame:Muesli, sesame:Risotto, sesame:Shish kebab, sesame:Chutney, sesame:Rice cakes
