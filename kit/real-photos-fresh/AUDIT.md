# OR16 audit of fresh-set keys F01-F12 (image against key only)

Blind: yes. I did not open, list or grep K/runs/, K/tools/, K/REPORT.md, K/PROTOCOL.md, ../real-photos-private/, ../real-photos-cloud/, ../runs/, any *.dishes.json or score file, or the fresh scorer. I did not run the scorer. Opened only: K/menus/, K/keys.json, K/SOURCES.md, ../real-photos/keys.json, ../real-photos/SOURCES.md.

Output: keys-audited.json (sha256 in KEYS-AUDITED-HASHES.txt). keys.json is unchanged.

## Main session must do
- The scorer must match `alt`. `alt` is a list of strings (the earlier R06/R10 keys used a single string). One dish counts once if the model matches the name or any alt. I did not open or edit the scorer.
- Decide how the scorer treats accent and case differences. I did not change names for accent-only or case-only differences (all-caps boards drop accents: Chèvre/CHEVRE, Végétarien/VÉGETARIEN, croque béchamel/BECHAMEL) and did not change spacing-only differences (F08 prints "SausageBun", "Ham&EggBun"). If the scorer does not normalise these, those lines can score as misses.
- Several F11 sub-lines print "面/粉" or "面/河粉/米粉"; I kept the key convention of one name per line (first variant, e.g. 酸菜面).

## Summary by photo
Kinds: sp = wrong spelling (name changed to printed), nd = not a dish, nr = not readable, add = added (new dish, or uncertain dish moved to certain because it is fully readable), alt = entries given an alt list.

| Photo | Certain before | Certain after | sp | nd | nr | add | alt |
|---|---|---|---|---|---|---|---|
| F01 | 28 | 28 | 0 | 0 | 0 | 0 | 0 |
| F02 | 21 | 21 | 0 | 0 | 0 | 0 | 0 |
| F03 | 57 | 59 | 0 | 0 | 0 | 2 | 0 |
| F04 | 9 | 13 | 5 | 0 | 0 | 4 | 0 |
| F05 | 17 | 18 | 0 | 0 | 0 | 1 | 0 |
| F06 | 25 | 33 | 0 | 0 | 0 | 8 | 0 |
| F07 | 18 | 27 | 0 | 0 | 0 | 9 | 0 |
| F08 | 16 | 16 | 0 | 0 | 0 | 0 | 16 |
| F09 | 20 | 22 | 0 | 0 | 0 | 2 | 21 |
| F10 | 16 | 23 | 5 | 1 | 0 | 7 | 4 |
| F11 | 84 | 159 | 0 | 0 | 0 | 75 | 0 |
| F12 | 14 | 14 | 0 | 0 | 0 | 0 | 0 |
| Total | 325 | 433 | 10 | 1 | 0 | 108 | 41 |

The sp count includes four F04 and one F10 entries that were also moved from uncertain to certain (they are counted once in sp and once in add). Certain after = before - nr - nd(certain only) + add. The one nd (F10) was an uncertain entry, so it does not change the certain count. Uncertain entries left: F06 3, F10 3.

## Changes (one line each)
F01: all 28 ok. The small example table at top right repeats まぐろ/玉子/いか and is not extra dishes. 巻物 is a heading.
F02: all 21 ok.
F03
- add 蕌头炒肉, 蕌头炒腊肉: printed at the bottom of the right column, readable. The first character is printed as 蕌 (a variant of 藠); a model may output 藠头. Alt not added because 藠 is not printed.
- All 57 other keyed lines ok.
F04 (handwritten board; printed abbreviation psdo)
- sp "Jamón c/espárragos" -> "Jamon c/esparragos": board has no accents.
- sp+add "Ceviche de pescado" -> "Ceviche de psdo": fully readable, printed abbreviation. Moved to certain.
- sp+add "Tiradito de pescado" -> "Tiradito de psdo": same reason.
- sp+add "Pescado a la menier" -> "Psdo a la menier": same reason.
- sp+add "Fettuccini + pechuga en salsa de champiñones" -> "Fettuccini + pechuga en s/ champiñones": board prints "s/". Moved to certain.
- Can't tell from here: whether the scorer should accept the expansion "pescado" for "psdo". I added no alt because the expansion is not printed.
F05: add (uncertain to certain) "Dessert della casa": fully readable line. Other 17 ok.
F06: moved to certain (fully readable, not cut off): Consomé oriental mixto, Steak de pollo a las brasas, Tacos de hongos al ajillo, Pochole Panamá, Asado a la plaza de res o pollo, Tostadas de res, pollo o pierna, Tacos dorados, Chilaquiles oaxaqueños. Left uncertain (cut at the right edge): Enchiladas mexicanas, suizas o verdes; Sopes de res, de pollo o de asado; Chilaquiles rojos, suizos o verdes. Other 25 ok.
F07: add sides and kids lines, readable: Sourdough / Preserves; Smoked back bacon / Butchers sausage / Paprika Beans; Fried / Poached egg; Scrambled egg; Halloumi / Smashed avo; Smoked salmon; Scrambled egg on toast; Pancake // bacon, maple; Pancake // yoghurt, berry compote & honey. Sides are grouped the way the board groups them (like R07 "Peas / Mushy Peas"). Other 18 ok.
F08: the menu prints every item in Traditional Chinese and English. alt (Chinese printed for the same dish): Chicken Pie 雞批; Sausage Bun 腸仔包; Ham & Egg Bun 腿蛋包; Pineapple Bun with Butter 鮮油菠蘿; Sweet Bun with Butter 鮮油甜餐包; Egg Tart 蛋撻; Muffin 合桃杯; Walnut slice 合桃片; Raisin slice 提子片; Swiss roll 卷蛋; Coconut tart 椰撻; Cup-cake 紙包蛋糕; Pineapple Bun 菠蘿包; Sweet Bun 甜餐包; Coconut Bun 雞尾包; Raisin Bun 提子包. Drinks (milk tea, coffee) left out per the earlier rule. The pairing follows the order of the slash lists on the photo.
F09: the menu prints Japanese under every English name. alt added to all 20 certain entries and to Macarons (21 alt entries): Daily Set Lunch 日替り弁丼; Chef Special Sushi Platter おすすめ寿司セット; Seafood Sashimi Rice Bowl 刺身海鮮丼; Unagi Don 鰻丼; Katsu Curry Chicken Breast Rice Bowl カレーかつ鳥丼; Teriyaki Rice Bowl 照り焼き鳥丼; Omakase おまかせ; Chef Special Sushi Set おすすめ寿司セット; Sushi Meal Set 寿司セット; Unagi Sushi Set 鰻セット; Maki Set 巻物セット; Assorted Prawn Sushi Set 海老すしセット; Assorted Salmon Sushi Set 鮭寿司セット; Nigiri Platter 一人前すしセット（大盛り）; Kids' Meal 子供寿司セット; Salmon Sashimi Nigiri サーモン握り; Amaebi Sashimi Nigiri 甘海老握り; New York Cheese Cake チーズケーキ; Dorayaki どら焼き; Ice Cream Mochi アイスもち; Macarons マカロン. Note: Chef Special Sushi Platter and Chef Special Sushi Set share the same printed Japanese; a model that outputs おすすめ寿司セット once can match only one of them in a one-to-one scorer.
- add (uncertain to certain) Mixed Fish Platter: English name readable despite glare (Japanese part is cut, so no alt). Macarons: name readable, price covered by glare.
- Ramune Drinks, Soft Drinks are drinks, left out.
F10 (letter boards)
- sp "Hot Dog Classic" -> "Classic"; "Hot Dog Authentique" -> "Authentique"; "Hot Dog Gratiné" -> "Gratiné": the board prints "HOT DOG·BOISSON·DESSERT OU CAFÉ" as the heading and the three names on separate lines. Each keeps the old name as alt.
- sp "Croque jambon, emmental, champignons, béchamel" -> "Croque jambon, emmental, béchamel": the board prints no champignons for the ham croque (it prints "JAMBOM, EMMENTAL, BECHAMEL"). Alt "Jambom, emmental, bechamel" (printed typo).
- sp+add "Galette 3 fromages, emmental, crème, chèvre, cheddar" -> "... cheddar, pomme de terre": the line continues "POMME DE TERRE 9€" on the next row.
- nd "Galette pomme de terre" (uncertain): it is the end of the 3 fromages galette line, not a separate dish. Removed.
- add (uncertain to certain, fully readable): Galette poulet, emmental, crème, champignon; Galette jambon sec, chèvre, miel, noix, crème; Croque poulet, emmental, champignons, béchamel; Croque lardon, pomme de terre, fromage de Savoie, béchamel; Crêpe sucre; Croissant.
- Left uncertain: Crêpe confiture and Crêpe caramel, nutella (the board prints one line "CREPE CONFITURE, CARAMEL,NUTELLA", so the split is unclear and the right edge is hidden by a plant); Pain au chocolat (end hidden by a leaf).
- Not added: the two "Formule dejeuner" lines (right edge hidden); drinks boards.
F11 (six panels, checked at 2x zoom)
- add (uncertain to certain, fully readable): 香肠炒鸡蛋, 炒脱骨肉, 鱼香肉丝面, 党参猪心面, 香辣鸡杂汤面, 爽口云吞+飘香拌面, 炸酱面+牛腩.
- add (printed, missing from key), by panel:
  - 营养套餐/炖汤+云吞: 鸽子汤云吞.
  - 营养粉面类: 榨菜肉丝面, 西红柿鸡蛋干盖浇面, 鸽子面.
  - 现炒盖浇饭: 青椒炒肉, 土豆炒肉丝, 香干炒肉丝, 黄瓜炒肉, 洋葱炒肉丝, 腐竹炒肉丝, 香辣鸡杂, 香菇滑鸡, 苦瓜炒肉, 青椒牛腩.
  - 炸酱系列: 炸酱面+煎蛋, 炸酱面+鸡腿, 炸酱面+排骨汤.
  - 招牌套餐系列: 爽口云吞+蒸饺, 爽口云吞+小笼包, 一品蒸饺+乌鸡汤, 飘香拌面+排骨汤, 一品蒸饺+排骨汤, 飘香拌面+乌鸡汤, 排骨汤+鸡蛋炒米粉, 爽口云吞+蛋炒饭, 爽口云吞+炸酱面.
  - 卤水小食 (17 small side lines): 豆干, 热狗, 煎蛋, 卤狮子头, 酸菜, 咸鸭蛋, 卤蛋, 酸辣鸭翅, 酸辣鸭掌, 鸭胗, 卤鸡腿, 卤鸭腿, 花生米, 大排, 拌生菜, 拌时蔬, 牛腩 (printed with wide letter spacing).
  - 热炒类 (20): 酸菜鸡蛋炒饭, 鸡蛋炒饭, 鸡蛋炒鸳鸯粉, 鸡蛋火腿炒面, 鸡蛋火腿炒米粉, 鸡蛋火腿炒饭, 鸡蛋火腿炒河粉, 老干妈鸡蛋炒饭, 鸡蛋肉丝炒米粉, 鸡蛋肉丝炒面, 鸡蛋肉丝炒河粉, 鸡蛋肉丝炒饭, 鸡蛋肉丝炒鸳鸯粉, 牛腩鸡蛋炒饭, 鸡腿鸡蛋炒饭, 牛腩鸡蛋炒河粉, 鸡蛋牛腩炒面, 鸭腿鸡蛋炒河粉, 鸭腿鸡蛋炒米粉, 鸭腿鸡蛋炒饭.
  - 清凉糖水 (sweet soups, treated as dishes, not drinks): 木瓜银耳, 绿豆汤, 红豆汤, 黑米粥, 莲子花生汤.
- All 84 earlier certain lines ok.
- Effect: the key grows from 91 lines (84 certain) to 159 certain lines. The old key covered about half of what is printed, so a read rate measured against it was wrong; rescore against keys-audited.json only.
F12: all 14 ok (checked line by line; the second board at the left edge is cut off and not keyed).

## Unverified
- Characters with unusual variants (F03 蕌, F11 鸭胗) were read at 2 to 3x zoom; a native reader should confirm.
- Accent, case and spacing handling in the scorer (see above).
