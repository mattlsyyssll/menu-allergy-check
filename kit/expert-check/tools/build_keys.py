"""Build keys.json from the organisations' own pages. Python 3 only, no network.
Usage: python3 -I tools/build_keys.py   (run from kit/expert-check)
Every item = (dish as typed on a menu, allergen list, supporting source(s)). Each source row has a verbatim quote (<=15 words)
that is checked against the saved page text in sources/text/. A quote that is not found stops the build.
Dish names are the organisations' own food names (spelling corrected where the source has a typo, e.g. Carponata -> Caponata)."""
import json, re, os, sys, hashlib

SRC = {
 # key: (organisation, document, url, file)
 'fare-peanut': ('FARE', 'Peanut allergy: Other Possible Sources of Peanut', 'https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut'),
 'fare-tree-nut': ('FARE', 'Tree nut allergy', 'https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/tree-nut'),
 'fare-milk': ('FARE', 'Milk allergy: Other Possible Sources of Milk', 'https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/milk'),
 'fare-egg': ('FARE', 'Egg allergy: eggs are sometimes found in', 'https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg'),
 'fare-wheat': ('FARE', 'Wheat allergy: Some Unexpected Sources of Wheat', 'https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/wheat'),
 'fare-soy': ('FARE', 'Soy allergy: Some unexpected sources of soy', 'https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/soy'),
 'fare-fish': ('FARE', 'Fish allergy: Some Unexpected Sources of Fish', 'https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/fish'),
 'fare-shellfish': ('FARE', 'Shellfish allergy: shellfish are sometimes found in', 'https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/shellfish'),
 'fare-sesame': ('FARE', 'Sesame allergy: Foods That May Contain Sesame', 'https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame'),
 'ascia-peanut': ('ASCIA', 'Dietary Guide - Peanut Allergy (2023)', 'https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Peanut_2023.pdf'),
 'ascia-treenut': ('ASCIA', 'Dietary Guide - Tree Nut Allergy (2023)', 'https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Tree_Nut_Alllergy_2023.pdf'),
 'ascia-milk': ('ASCIA', "Dietary Guide - Cow's Milk Protein (Dairy) Allergy (2023)", 'https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Cows_Milk_Allergy_2023.pdf'),
 'ascia-egg': ('ASCIA', 'Dietary Guide - Egg Allergy (2023)', 'https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Egg_Allergy_2023.pdf'),
 'ascia-wheat': ('ASCIA', 'Dietary Guide - Wheat Allergy (2023)', 'https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Wheat_Alllergy_2023.pdf'),
 'ascia-soy': ('ASCIA', 'Dietary Guide - Soy Allergy (2023)', 'https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Soy_Allergy_2023.pdf'),
 'ascia-fish': ('ASCIA', 'Dietary Guide - Fish Allergy (2023)', 'https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Fish_Allergy_2023.pdf'),
 'ascia-shellfish': ('ASCIA', 'Dietary Guide - Shellfish Allergy (2023)', 'https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Shellfish_Alllergy_2023.pdf'),
 'ascia-sesame': ('ASCIA', 'Dietary Guide - Sesame Allergy (2023)', 'https://www.allergy.org.au/images/pc/ASCIA_PC_Dietary_Guide_Sesame_Allergy_2023.pdf'),
 'anaph-pnt': ('Anaphylaxis UK', 'Peanut allergy and tree nut allergy factsheet (V12, 2023, reviewed 2026)', 'https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Peanuts-and-tree-nuts-V12.pdf'),
 'anaph-egg': ('Anaphylaxis UK', 'Egg allergy factsheet (V11, 2026)', 'https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Egg_allergy_V11.pdf'),
 'anaph-fish': ('Anaphylaxis UK', 'Fish allergy factsheet (V13)', 'https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Fish_Allergy_Factsheet-V13.pdf'),
 'anaph-shell': ('Anaphylaxis UK', 'Shellfish allergy factsheet (V6)', 'https://www.anaphylaxis.org.uk/wp-content/uploads/2026/07/Shellfish-V6.pdf'),
 'anaph-sesame': ('Anaphylaxis UK', 'Sesame allergy factsheet (V6)', 'https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Sesame-allergy-V6.pdf'),
 'anaph-soya': ('Anaphylaxis UK', 'Soya allergy factsheet (V8, Oct 2025)', 'https://www.anaphylaxis.org.uk/wp-content/uploads/2022/10/Soya-V8-Oct-25-neffy-update.pdf'),
 'auk-egg': ('Allergy UK', 'Egg Allergy Factsheet v13 (Dec 2025)', 'https://www.allergyuk.org/wp-content/uploads/2021/07/Egg-Allergy-Factsheet-v13-221225.pdf'),
 'auk-fish': ('Allergy UK', 'Fish and Shellfish Allergy factsheet', 'https://www.allergyuk.org/wp-content/uploads/2021/09/Fish-and-Shellfish-Allergy.pdf'),
 'auk-sesame': ('Allergy UK', 'Sesame Allergy and Other Seeds v4.5', 'https://www.allergyuk.org/wp-content/uploads/2026/07/Sesame-Allergy-and-Other-Seeds-v4.5.pdf'),
}

# allergen -> list of rows: dish | source key | quote [| source key | quote ...]
DATA = {
'peanut': """
Satay|ascia-peanut|Satay|anaph-pnt|satay sauce
Peanut sauce|ascia-peanut|Peanut sauce
Peanut brittle|ascia-peanut|Peanut brittle
Chili|fare-peanut|Chili
Egg rolls|fare-peanut|Egg rolls
Enchilada sauce|fare-peanut|Enchilada sauce
Granola|fare-peanut|Granola|anaph-pnt|muesli and granola
Marzipan|fare-peanut|Marzipan|ascia-peanut|Marzipan|anaph-pnt|marzipan and praline
Nougat|fare-peanut|Nougat|ascia-peanut|Nougat
Pancakes|fare-peanut|Pancakes
Pesto|fare-peanut|chili sauce, hot sauce, pesto, gravy, mole sauce and salad dressing|ascia-peanut|Pesto|anaph-pnt|pesto sauce
Chili sauce|fare-peanut|chili sauce, hot sauce, pesto, gravy, mole sauce and salad dressing
Hot sauce|fare-peanut|chili sauce, hot sauce, pesto, gravy, mole sauce and salad dressing
Gravy|fare-peanut|chili sauce, hot sauce, pesto, gravy, mole sauce and salad dressing|ascia-peanut|Gravy
Mole sauce|fare-peanut|chili sauce, hot sauce, pesto, gravy, mole sauce and salad dressing
Salad dressing|fare-peanut|chili sauce, hot sauce, pesto, gravy, mole sauce and salad dressing|anaph-pnt|salads and dressings
Trail mix|fare-peanut|Trail mix|ascia-peanut|trail mix
Specialty pizza|fare-peanut|Specialty pizzas
Ice cream|fare-peanut|Ice creams|ascia-peanut|Ice cream|anaph-pnt|ice cream and desserts
Pudding|fare-peanut|Sweets such as pudding, cookies, baked goods, pies and hot chocolate
Cookies|fare-peanut|Sweets such as pudding, cookies, baked goods, pies and hot chocolate
Hot chocolate|fare-peanut|Sweets such as pudding, cookies, baked goods, pies and hot chocolate
Rocky road|ascia-peanut|Rocky road
Dukkah|ascia-peanut|Dukkah
Curry paste|ascia-peanut|Curry paste
Stuffing|ascia-peanut|Stuffing
Praline|ascia-peanut|Praline|anaph-pnt|marzipan and praline
Pasta sauce|ascia-peanut|Pasta sauces
Soup|ascia-peanut|Soup
Nut roast|anaph-pnt|vegetarian dishes such as nut loaf and nut roast
Peanut shoots|anaph-pnt|Peanut shoots
Chocolate spread|ascia-peanut|Chocolate spreads/paste
""",
'tree_nut': """
Pesto|fare-tree-nut|Pesto (often includes pine puts or walnuts)|ascia-treenut|Pesto|anaph-pnt|pesto sauce
Marzipan|fare-tree-nut|Marzipan/almond paste|ascia-treenut|Marzipan|anaph-pnt|marzipan and praline
Praline|fare-tree-nut|Praline|ascia-treenut|Pralines|anaph-pnt|marzipan and praline
Gianduja|fare-tree-nut|Gianduja (a chocolate-hazelnut spread or mixture)
Mortadella|fare-tree-nut|some cold cuts, such as mortadella
Barbecue sauce|fare-tree-nut|barbeque sauces
Flavored coffee|fare-tree-nut|flavored coffee|ascia-treenut|Flavoured coffees, drinks
Energy bars|fare-tree-nut|energy bars
Frozen dessert|fare-tree-nut|frozen desserts|ascia-treenut|Frozen desserts
Nougat|ascia-treenut|Nougat
Macaroons|ascia-treenut|Macaroons
Caponata|ascia-treenut|Carponata
Dukkah|ascia-treenut|Dukkah
Turkish delight|ascia-treenut|Turkish delight
Fudge|ascia-treenut|Fudge
Ice cream|ascia-treenut|Ice cream|anaph-pnt|ice cream and desserts
Trail mix|ascia-treenut|Dried fruit mixes, trail mix
Chocolate spread|ascia-treenut|Chocolate spreads
Stuffing|ascia-treenut|Stuffing
Salad dressing|ascia-treenut|Salads, salad dressings|anaph-pnt|salads and dressings
Nut roast|anaph-pnt|vegetarian dishes such as nut loaf and nut roast
Granola|anaph-pnt|muesli and granola
Cashew butter|fare-tree-nut|Nut butters (e.g., cashew butter)
Almond milk|fare-tree-nut|Nut milk (e.g., almond milk, cashew milk)
""",
'milk': """
Grilled steak|fare-milk|Many restaurants put butter on grilled steaks to add extra flavor.
Caramel candy|fare-milk|Caramel candies
Chocolate|fare-milk|Chocolate|ascia-milk|Chocolate
Hot dog|fare-milk|Luncheon meat, hot dogs and sausages, which may use the milk protein casein
Sausage|fare-milk|Luncheon meat, hot dogs and sausages, which may use the milk protein casein
Margarine|fare-milk|Margarine|ascia-milk|Margarine
Nougat|fare-milk|Nougat|ascia-milk|Nougat
Sherbet|fare-milk|Sherbert
Tuna fish|fare-milk|Tuna fish, as some brands contain casein
Pancakes|fare-milk|Breakfast foods (e.g. cereals, pancakes, waffles)
Waffles|fare-milk|Breakfast foods (e.g. cereals, pancakes, waffles)
Smoothie|fare-milk|Some specialty beverages (e.g. smoothies, lattes) made with milk substitutes
Latte|fare-milk|Some specialty beverages (e.g. smoothies, lattes) made with milk substitutes
Pretzels|fare-milk|Snack foods (e.g. chips, crackers, pretzels)
Ice cream|ascia-milk|Ice cream
Custard|ascia-milk|Custard
Butter|ascia-milk|Butter
Cheese|ascia-milk|Cheese
Yoghurt|ascia-milk|Yoghurt
Sour cream|ascia-milk|Sour cream
Ghee|ascia-milk|Ghee
Buttermilk|ascia-milk|Buttermilk
Kefir|ascia-milk|Kefir
Cottage cheese|ascia-milk|Cottage cheese
Butterscotch dessert|ascia-milk|Caramel or butterscotch desserts
Gravy|ascia-milk|Gravy
Salad dressing|ascia-milk|Salad dressings
Pasta sauce|ascia-milk|Pasta sauces
Canned spaghetti|ascia-milk|Canned spaghetti
Mashed potatoes|ascia-milk|Instant mashed potatoes
Soup|ascia-milk|Soups
Protein shake|ascia-milk|Protein shakes
Drinking chocolate|ascia-milk|Drinking Chocolate
Icing|ascia-milk|Icing
Cocktail|ascia-milk|Alcoholic cocktails (some)
""",
'egg': """
Hollandaise|fare-egg|Hollandaise|ascia-egg|Sauces (e.g. hollandaise)|anaph-egg|Hollandaise
Marshmallows|fare-egg|Marshmallows|auk-egg|Marshmallow
Nougat|fare-egg|Nougat|ascia-egg|Nougat
Marzipan|fare-egg|Marzipan|auk-egg|marzipan
Souffle|fare-egg|Souffle|ascia-egg|Soufflé
Pretzels|fare-egg|Pretzels (sometimes covered in egg wash before they are dipped in salt)
Custard|fare-egg|Ice cream, custard, sorbet|ascia-egg|Custards|anaph-egg|custard, crème brûlée
Ice cream|fare-egg|Ice cream, custard, sorbet|ascia-egg|Ice cream, frozen desserts|anaph-egg|some ice creams
Sorbet|fare-egg|Ice cream, custard, sorbet
Salad dressing|fare-egg|Salad dressings
Pasta|fare-egg|Pasta
Tortillas|fare-egg|Tortillas
Pancakes|fare-egg|Breakfast foods (e.g. pancakes, waffles)|ascia-egg|Pancakes, pikelets
Waffles|fare-egg|Breakfast foods (e.g. pancakes, waffles)|ascia-egg|Waffles
Buttercream|fare-egg|Cake decorations or fillings (e.g. buttercream, frosting, mousse)
Frosting|fare-egg|Cake decorations or fillings (e.g. buttercream, frosting, mousse)
Mousse|fare-egg|Cake decorations or fillings (e.g. buttercream, frosting, mousse)|ascia-egg|Mousse|anaph-egg|mousse
Meringue|ascia-egg|Meringue|anaph-egg|hard meringue
Mayonnaise|ascia-egg|Mayonnaise on salad|anaph-egg|Mayonnaise, dressings, coleslaw
Quiche|ascia-egg|Quiche|anaph-egg|quiche
Frittata|ascia-egg|Frittata|anaph-egg|frittata
Fritters|ascia-egg|Fritters
Omelette|ascia-egg|Omelette|anaph-egg|omelette
French toast|ascia-egg|French toast|anaph-egg|French toast
Egg noodles|ascia-egg|Egg noodles
Fried rice|ascia-egg|Fried rice|anaph-egg|egg fried rice
Eggnog|ascia-egg|Egg nog / egg flip|anaph-egg|eggnog, advocaat
Pavlova|ascia-egg|Pavlova
Lemon butter|ascia-egg|Lemon butter
Croissant|ascia-egg|Croissants|anaph-egg|brioche, croissants, enriched breads
Naan|ascia-egg|naan
Muffins|ascia-egg|Muffins
Eclairs|ascia-egg|chocolate eclairs
Cream puffs|ascia-egg|cream puffs
Schnitzel|ascia-egg|Prepared meats (e.g. schnitzel)
Consomme|ascia-egg|Prepared soups, consommés
Sushi|ascia-egg|Sushi (tuna, crab or mayonnaise)
Quorn|ascia-egg|Quorn|auk-egg|Traditional QuornTM contains egg white
Cocktail|ascia-egg|Alcoholic cocktails (e.g. sour)|anaph-egg|cocktails with egg white
Mock cream|ascia-egg|Mock or butter cream
Yorkshire pudding|anaph-egg|Yorkshire puddings
Eggs Benedict|anaph-egg|eggs Benedict
Carbonara|anaph-egg|sauces like carbonara
Coleslaw|anaph-egg|Mayonnaise, dressings, coleslaw
Royal icing|anaph-egg|royal icing
Steak tartare|anaph-egg|steak tartare
Fish fingers|anaph-egg|breaded items (fish fingers, nuggets)
Chicken nuggets|anaph-egg|breaded items (fish fingers, nuggets)
Sausage roll|anaph-egg|pastries (pies, sausage rolls)|auk-egg|Sausage roll
Brioche|auk-egg|brioche, croissant, buns and scones often do
Scones|auk-egg|brioche, croissant, buns and scones often do
Parmesan|auk-egg|Pecorino, Parmesan or Manchego
Grana Padano|auk-egg|certain Grana Padano
Pecorino|auk-egg|Pecorino, Parmesan or Manchego
Manchego|auk-egg|Pecorino, Parmesan or Manchego
""",
'wheat': """
Soy sauce|ascia-wheat|Soy sauce|fare-wheat|Soy sauce
Surimi|ascia-wheat|Surimi|fare-wheat|Surimi
Imitation crab meat|fare-wheat|Imitation crab meat
Marinara sauce|fare-wheat|Marinara sauce
Salad dressing|fare-wheat|Salad dressings
Sausage|fare-wheat|Sausages|ascia-wheat|Processed meats
Hot dog|fare-wheat|Hot dogs
Turkey patties|fare-wheat|Turkey patties
Potato chips|fare-wheat|Potato chips
Rice cakes|fare-wheat|Rice cakes
Ice cream|fare-wheat|Ice cream
Soup|fare-wheat|Soups|ascia-wheat|Soups
Beer|fare-wheat|Beer|ascia-wheat|Beer
Couscous|ascia-wheat|Couscous
Bulgur|ascia-wheat|Bulgar
Tabouleh|ascia-wheat|Tabouleh
Seitan|ascia-wheat|Seitan
Semolina|ascia-wheat|Semolina
Matzoh|ascia-wheat|Matzoh
Pasta|ascia-wheat|Pasta/noodles
Noodles|ascia-wheat|Pasta/noodles
Pancakes|ascia-wheat|Pancakes/waffles
Waffles|ascia-wheat|Pancakes/waffles
Donuts|ascia-wheat|Donuts
Breadcrumbs|ascia-wheat|Breadcrumbs
Mustard|ascia-wheat|Mustard
Ice cream cone|ascia-wheat|Ice cream cones
Pastry|ascia-wheat|Pastry/tarts
Tarts|ascia-wheat|Pastry/tarts
Muffins|ascia-wheat|Cakes/muffins
Liquorice|ascia-wheat|Liquorice
Stock cube|ascia-wheat|Stock cubes
Gravy|ascia-wheat|Sauces/gravy mixes
""",
'soy': """
Tofu|ascia-soy|Tofu|anaph-soya|Tofu, also known as soya bean curd
Miso|ascia-soy|Miso|anaph-soya|miso
Edamame|ascia-soy|Edamame|anaph-soya|Edamame beans
Tempeh|ascia-soy|Tempeh|fare-soy|Tempeh
Teriyaki|ascia-soy|Teriyaki
Tamari|ascia-soy|Tamari
Soy sauce|ascia-soy|Soy sauce|anaph-soya|Soya sauce
Bean curd|ascia-soy|Bean curd
Soy milk|ascia-soy|Soy milk|anaph-soya|Soya milk
Soy ice cream|ascia-soy|Soy ice cream
Soy yoghurt|ascia-soy|Soy yoghurt
Soy cheese|ascia-soy|Soy cheeses
Soy bean paste|ascia-soy|Soy bean paste
Mayonnaise|ascia-soy|Mayonnaise type dressings
Chocolate nut spread|ascia-soy|Chocolate nut spread
Taco shells|ascia-soy|Taco shells
Pizza|ascia-soy|Pizza
Gelato|ascia-soy|Gelato/sorbet
Crumbed fish|ascia-soy|Crumbed meats and fish
Deli salad|ascia-soy|Deli salads
Stock cube|ascia-soy|Stock cubes
Sausage|fare-soy|Sausages
Canned tuna|fare-soy|Canned tuna and meat
Vegetable broth|fare-soy|Vegetable broth
""",
'fish': """
Caesar salad|fare-fish|Caesar salad and Caesar dressing|ascia-fish|Caesar salad (anchovies)|anaph-fish|Caesar salad and Caesar dressings sometimes contain anchovies.|auk-fish|Anchovy (fish) may be present in
Caesar dressing|fare-fish|Caesar salad and Caesar dressing|anaph-fish|Caesar salad and Caesar dressings sometimes contain anchovies.
Worcestershire sauce|fare-fish|Worcestershire sauce|ascia-fish|Worcestershire sauce (anchovies)|anaph-fish|Worcestershire Sauce contains anchovies.
Barbecue sauce|fare-fish|Barbecue sauce
Bouillabaisse|fare-fish|Bouillabaisse|ascia-fish|Bouillabaisse|anaph-fish|Bouillabaisse
Caponata|fare-fish|Caponata, a Sicilian eggplant relish
Surimi|fare-fish|Imitation or artificial fish or shellfish (e.g., surimi|ascia-fish|Surimi
Kimchi|fare-fish|kimchi made with fish sauce|anaph-fish|Kimchi is often made with fish sauce.
Fish sauce|ascia-fish|Fish sauce|anaph-fish|Fish sauce is often used in multicultural cuisines
Oyster sauce|ascia-fish|Oyster sauce
Antipasto|ascia-fish|Antipasto
Pizza sauce|ascia-fish|Pizza sauce (anchovies)
Pasta sauce|ascia-fish|Pasta sauces (anchovies/fish)
Marinara sauce|ascia-fish|Marinara or Pescatore sauce
Sashimi|ascia-fish|Sashimi
Sushi|ascia-fish|Sushi|anaph-fish|Sushi is a Japanese dish often made with fish and seafood.
Fish stock|ascia-fish|Fish stock
Fish paste|ascia-fish|Canned spreads (fish paste)
Salad dressing|ascia-fish|Salad dressings (anchovies)
Scampi|anaph-fish|Scampi is sometimes made with white fish instead of shellfish.|auk-fish|scampi, fish fingers or seafood sticks
Crab sticks|anaph-fish|Crab sticks or seafood sticks
Kedgeree|anaph-fish|Kedgeree
Paella|anaph-fish|Paella|auk-fish|Rice dishes such as paella, fried rice
Jambalaya|anaph-fish|Jambalaya
Frito misto|anaph-fish|Frito misto
Etouffee|anaph-fish|Etouffee
Fish fingers|auk-fish|scampi, fish fingers or seafood sticks
Taramasalata|auk-fish|taramasalata
Seafood chowder|auk-fish|seafood chowder or bouillabaisse
Caviar|auk-fish|salmon and caviar
""",
'shellfish': """
Bouillabaisse|fare-shellfish|Bouillabaisse|ascia-shellfish|Bouillabaisse|anaph-shell|Bouillabaisse
Cuttlefish ink|fare-shellfish|Cuttlefish ink|ascia-shellfish|Cuttlefish ink
Fish stock|fare-shellfish|Fish stock|ascia-shellfish|Fish stock
Fish sauce|fare-shellfish|Fish stock or fish sauce (sometimes made from krill)|ascia-shellfish|Fish sauce|anaph-shell|Fish sauce is commonly used in the UK
Surimi|fare-shellfish|Surimi
Calamari|ascia-shellfish|Calamari
Scampi|anaph-shell|Scampi is the name given to a small type of lobster
Prawn crackers|ascia-shellfish|Prawn crackers, prawn chips
Oyster sauce|ascia-shellfish|Oyster sauce|anaph-shell|Oyster sauce is used to add flavour to some savoury dishes
Squid ink|ascia-shellfish|Squid ink
Marinara sauce|ascia-shellfish|Marinara or Pescatore sauce
Asian soup|ascia-shellfish|Asian soups and dishes
Stir fry|anaph-shell|Stir fries can contain traces of prawns.
Lancashire hotpot|anaph-shell|Lancashire hotpot traditionally contained oysters
Kedgeree|anaph-shell|Kedgeree
Paella|anaph-shell|Paella
Gumbo|anaph-shell|Gumbo
Jambalaya|anaph-shell|Jambalaya
Fritto misto|anaph-shell|Fritto Misto
Etouffee|anaph-shell|Etouffee
Prawn fried rice|auk-fish|such as prawn fried rice
Seafood chowder|auk-fish|seafood chowder or bouillabaisse
""",
'sesame': """
Hummus|fare-sesame|Hummus|ascia-sesame|Hummus|anaph-sesame|Hummus – hummus is usually made with tahini
Baba ghanoush|fare-sesame|Dipping sauces (such as baba ghanoush, hummus and tahini sauce)
Tahini sauce|fare-sesame|Dipping sauces (such as baba ghanoush, hummus and tahini sauce)
Falafel|fare-sesame|Falafel
Goma-dofu|fare-sesame|Goma-dofu (Japanese dessert)
Pasteli|fare-sesame|Pasteli (Greek dessert)|ascia-sesame|Pasteli
Halvah|fare-sesame|Halvah|ascia-sesame|Halvah|anaph-sesame|Halvah – a Middle Eastern confectionary
Sushi|fare-sesame|Sushi|ascia-sesame|Sushi
Tempeh|fare-sesame|Tempeh
Turkish cake|fare-sesame|Turkish cake
Veggie burger|fare-sesame|Vegetarian burgers|anaph-sesame|Veggie burgers
Bagel|fare-sesame|Baked goods (such as bagels, bread, breadsticks, hamburger buns and rolls)|anaph-sesame|Burger buns, bagels and some breads
Hamburger bun|fare-sesame|Baked goods (such as bagels, bread, breadsticks, hamburger buns and rolls)
Breadsticks|fare-sesame|Baked goods (such as bagels, bread, breadsticks, hamburger buns and rolls)|anaph-sesame|Breadsticks
Bread crumbs|fare-sesame|Bread crumbs
Granola|fare-sesame|Cereals (such as granola and muesli)
Muesli|fare-sesame|Cereals (such as granola and muesli)
Pita chips|fare-sesame|Chips (such as bagel chips, pita chips and tortilla chips)
Melba toast|fare-sesame|Crackers (such as melba toast and sesame snap bars)
Sesame snap bar|fare-sesame|Crackers (such as melba toast and sesame snap bars)|anaph-sesame|Sesame snaps/bars
Stir fry|fare-sesame|Flavored rice, noodles, risotto, shish kebabs, stews and stir fry|anaph-sesame|Stir-fry oils and stir-fry vegetables
Risotto|fare-sesame|Flavored rice, noodles, risotto, shish kebabs, stews and stir fry
Shish kebab|fare-sesame|Flavored rice, noodles, risotto, shish kebabs, stews and stir fry
Tahini|ascia-sesame|Tahini|anaph-sesame|Tahini – a paste used in Middle Eastern cooking
Gomasio|ascia-sesame|Gomasio/sesame salt|anaph-sesame|Gomashio
Furikake|anaph-sesame|Furikake
Baklava|anaph-sesame|Backlava – a layered sweet pastry often made with nuts and seeds
Samosas|auk-sesame|samosas
Chutney|auk-sesame|chutneys
Rice cakes|auk-sesame|rice cakes
""",
}

OBVIOUS = {  # the allergen's own word is in the dish name (or the dish is the allergen food itself): reported as a separate subset
 'peanut': r'peanut|groundnut|satay', 'tree_nut': r'nut|almond|walnut|cashew|hazelnut|pistachio|pecan|marzipan|praline|gianduja|macaroons',
 'milk': r'milk|dairy|cheese|butter|cream|yoghurt|yogurt|ghee|kefir|custard|latte', 'egg': r'egg|omelette|meringue|frittata|quiche|mayonnaise|eggnog',
 'wheat': r'wheat|bread|pasta|noodle|couscous|bulgur|semolina|pancake|waffle|donut|pastry|tart|muffin|cone|seitan|matzoh|tabouleh',
 'soy': r'soy|soya|tofu|miso|edamame|tempeh|tamari|bean curd|teriyaki', 'fish': r'fish|anchov|salmon|tuna|sashimi|caviar|surimi|crab stick',
 'shellfish': r'prawn|calamari|shrimp|oyster|squid|scampi|crab|lobster|seafood|cuttlefish', 'sesame': r'sesame|tahini|hummus|halvah|gomasio|goma|pasteli|furikake',
}

def norm(s):
    s = s.replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"')
    return re.sub(r'\s+', ' ', s).lower()

here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
texts = {k: norm(open(os.path.join(here, 'sources/text', k + '.txt'), encoding='utf8').read()) for k in SRC}
items = []; bad = []
for allergen, block in DATA.items():
    seen = set()
    for line in block.strip().split('\n'):
        f = line.split('|')
        dish = f[0].strip(); rest = f[1:]
        assert len(rest) % 2 == 0, line
        srcs = []
        for i in range(0, len(rest), 2):
            k, q = rest[i].strip(), rest[i + 1].strip()
            if k not in SRC: bad.append(('nosrc', line)); continue
            if len(q.split()) > 15: bad.append(('long', q))
            if norm(q) not in texts[k]: bad.append(('quote-not-found', k, q))
            org, doc, url = SRC[k]
            srcs.append({'org': org, 'doc': doc, 'url': url, 'quote': q})
        if (dish.lower()) in seen: bad.append(('dup', allergen, dish))
        seen.add(dish.lower())
        obv = bool(re.search(OBVIOUS[allergen], dish.lower()))
        items.append({'id': f'{allergen}:{dish}', 'dish': dish, 'allergen': allergen, 'obvious_name': obv, 'sources': srcs})
if bad:
    for b in bad: print('PROBLEM', b)
    sys.exit(1)

# Pruning decided before any app run, to reach the 120-200 target: (a) the expert's wording is a food class, not a dish (soup, cookies, pasta sauce ...);
# (b) the dish name is the allergen food itself in a second form (soy ice cream, buttermilk ...); (c) a few weakest duplicates. Nothing is dropped because of how the app marks it.
DROP = {
 'peanut': ['Soup','Pudding','Cookies','Hot chocolate','Pasta sauce','Chocolate spread'],
 'tree_nut': ['Frozen dessert','Energy bars','Stuffing','Chocolate spread','Salad dressing','Granola'],
 'milk': ['Caramel candy','Chocolate','Margarine','Pretzels','Soup','Protein shake','Drinking chocolate','Icing','Cocktail','Pasta sauce','Salad dressing','Buttermilk','Kefir','Cottage cheese','Ghee'],
 'egg': ['Pretzels','Tortillas','Pasta','Salad dressing','Frosting','Mock cream','Muffins','Cocktail','Consomme','Quorn','Scones','Royal icing','Pecorino','Manchego','Egg noodles','Fritters','Lemon butter','Naan','Eclairs','Cream puffs'],
 'wheat': ['Salad dressing','Sausage','Turkey patties','Potato chips','Rice cakes','Ice cream','Soup','Stock cube','Gravy','Liquorice','Noodles','Matzoh','Mustard'],
 'soy': ['Soy ice cream','Soy yoghurt','Soy cheese','Soy bean paste','Taco shells','Deli salad','Stock cube','Vegetable broth','Sausage','Bean curd','Gelato'],
 'fish': ['Fish paste','Salad dressing','Pasta sauce','Fish stock','Fish fingers'],
 'shellfish': ['Asian soup','Stir fry'],
 'sesame': ['Bread crumbs','Muesli','Risotto','Shish kebab','Chutney','Rice cakes','Tempeh','Turkish cake'],
}
dropped = [it['id'] for it in items if it['dish'] in DROP.get(it['allergen'], [])]
missing = [f'{a}:{d}' for a, ds in DROP.items() for d in ds if f'{a}:{d}' not in {i["id"] for i in items}]
assert not missing, missing
items = [it for it in items if it['id'] not in set(dropped)]
for i, it in enumerate(items, 1): it['n'] = i
out = {'purpose': 'Expert-referenced benchmark: foods and dishes that national allergy organisations name as containing or commonly containing an allergen. Key = the organisation statement; pass = the app marks the dish Avoid or Ask the kitchen for a list holding only that allergen.',
       'lists': {a: ([a] if a != 'shellfish' else ['shellfish']) for a in DATA},
       'sources': {k: {'org': v[0], 'doc': v[1], 'url': v[2], 'text_file': f'sources/text/{k}.txt', 'text_sha256': hashlib.sha256(open(os.path.join(here, 'sources/text', k + '.txt'), 'rb').read()).hexdigest()} for k, v in SRC.items()},
       'dropped_before_run': dropped, 'items': items}
json.dump(out, open(os.path.join(here, 'keys.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
from collections import Counter
c = Counter(i['allergen'] for i in items)
print('items', len(items), dict(c), 'source rows', sum(len(i['sources']) for i in items), 'obvious', sum(i['obvious_name'] for i in items))
print('orgs', sorted({s['org'] for i in items for s in i['sources']}))
