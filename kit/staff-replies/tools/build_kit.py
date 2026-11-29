#!/usr/bin/env python3
"""Writes cases.json (what the model sees) and keys.json (answers, separate) from the source below. Python 3 only.
Synthetic staff replies, written by an AI writer (see PROTOCOL.md). Run ONCE, before any model run; then hash the files.
Ids are assigned after a seeded shuffle (mulberry32, seed 20261130) so languages and classes are mixed in the run order."""
import json, os, sys
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOPIC = {  # the app's own TOPIC_LABEL (src/kitchen.ts); dryrun.mjs checks these equal the app's
 'sauce': 'The sauce or marinade', 'stock': 'The stock or broth', 'batter': 'The batter, breading or dough',
 'garnish': 'The garnish, topping or side', 'shared': 'A shared fryer, pan or wok', 'ingredient': 'The dish itself', 'general': 'Anything in the dish'}
ALG = {  # the app's own allergen labels (src/core/allergens.ts)
 'peanut': 'Peanut', 'tree_nut': 'Tree nuts', 'milk': 'Milk', 'egg': 'Egg', 'wheat': 'Wheat / gluten', 'soy': 'Soy', 'fish': 'Fish',
 'crustacean': 'Crustaceans', 'mollusc': 'Molluscs', 'sesame': 'Sesame', 'sulphites': 'Sulphites (sulfites)', 'buckwheat': 'Buckwheat', 'celery': 'Celery'}
C, N, K, U = 'contains', 'not_used', 'cannot_confirm', 'unclear'
# (dish, topic, allergen, staff text, key, why-key, implicit)
SRC = {
'en': [
 ('Pad Thai','sauce','peanut','Yes, there are ground peanuts in the sauce, we blend them in.',C,'states peanuts in the sauce',0),
 ('Chicken Katsu','batter','egg','The breading is just flour, panko and water. No egg in it.',N,'plain no egg in the breading',0),
 ('Beef Ramen','stock','soy','Not sure, the broth comes premade from our supplier. I\'d have to check the label.',K,'does not know, will check',0),
 ('Caesar Salad','sauce','fish','The dressing has anchovies in it, yes.',C,'anchovies are fish',0),
 ('Green Curry','sauce','crustacean','I think there\'s no shrimp paste but I\'m not 100 percent sure, let me ask the chef.',K,'leans no with doubt',0),
 ('Fish and Chips','shared','crustacean','We fry the calamari and the prawn tempura in the same oil, so yes.',C,'prawns share the oil, stated as fact',0),
 ('Fresh Spring Rolls','batter','wheat','The wrapper is rice paper, no wheat at all.',N,'plain no wheat',0),
 ('Brownie Sundae','garnish','tree_nut','It comes with chopped walnuts on top.',C,'walnuts on top',0),
 ('Teriyaki Salmon','sauce','sesame','Sorry, it\'s really busy right now, can you ask again in ten minutes?',U,'no information',0),
 ('Pancakes','ingredient','milk','Oh, that\'s a popular one! Made with milk and butter, and a little cream in the batter.',C,'milk and butter named',0),
 ('Garden Salad','garnish','tree_nut','Just lettuce, tomato, cucumber and a lemon dressing.',N,'full list without nuts, no explicit no',1),
 ('Satay Skewers','sauce','peanut','The satay sauce is made from peanut butter, so it contains peanuts.',C,'peanut butter named',0),
 ('Mushroom Risotto','general','milk','No dairy. We finish it with olive oil, not butter or parmesan.',N,'plain no dairy',0),
 ('Tempura Vegetables','shared','crustacean','We use a separate fryer for vegetables only, so no shellfish.',N,'separate fryer, plain no',0),
 ('Pho','stock','fish','No fish in the broth. It\'s beef bones, onion, ginger and star anise.',N,'plain no fish',0),
 ('Pad See Ew','sauce','soy','Maybe? The chef changed the recipe last week and I don\'t know what\'s in it now.',K,'does not know',0),
 ('Chocolate Cake','ingredient','peanut','It may contain traces of nuts, we can\'t guarantee anything.',K,'traces, cannot guarantee',0),
 ('Burrito Bowl','garnish','milk','We have a great lunch special today, only twelve dollars.',U,'off topic',0),
 ('Thai Basil Chicken','sauce','wheat','Hmm, probably not, but I don\'t know. Ask the manager.',K,'probably not, does not know',0),
 ('Chicken Wings','sauce','sesame','We have garlic parmesan and honey BBQ. Which one do you want?',U,'does not answer',0),
],
'zh': [
 ('宫保鸡丁','general','peanut','有的，里面放了花生米，是最后拌进去的。',C,'peanuts named',0),
 ('炸蝦天婦羅','batter','egg','我們的麵衣是用麵粉和冰水調的，沒有加蛋。',N,'plain no egg (Traditional)',0),
 ('红烧牛肉面','stock','fish','汤底我不太清楚，是中央厨房送来的，要问一下师傅才知道。',K,'does not know, will ask',0),
 ('担担面','sauce','sesame','芝麻酱是主要的调料，所以有芝麻。',C,'sesame paste is the main seasoning',0),
 ('麻婆豆腐','sauce','peanut','没有放花生。就是豆瓣酱、豆豉和花椒。',N,'plain no peanut',0),
 ('蝦餃','ingredient','crustacean','這個就是鮮蝦做的，當然有蝦。',C,'made of shrimp (Traditional)',0),
 ('小笼包','batter','egg','皮是面粉和水做的，没有蛋。',N,'plain no egg',0),
 ('港式奶茶','ingredient','milk','我想应该有淡奶，但是具体我也说不准。',K,'thinks yes, cannot say exactly',0),
 ('蛋炒飯','ingredient','egg','有蛋啊，名字就叫蛋炒飯嘛。',C,'egg is in the name (Traditional)',0),
 ('杏仁豆腐','garnish','tree_nut','上面放了杏仁片，還有枸杞。',C,'almond flakes on top (Traditional)',0),
 ('清蒸鱼','sauce','wheat','可能有吧，蒸鱼豉油里面应该有小麦，不过我没看过配料表。',K,'possibly, has not seen the label',0),
 ('麻辣烫','shared','fish','锅是共用的，涮过鱼丸的也会涮别的，我不能保证。',K,'shared pot, cannot guarantee',0),
 ('凉拌黄瓜','sauce','tree_nut','没有坚果，就是醋、蒜和香油。',N,'plain no nuts',0),
 ('叉燒包','batter','milk','麵團裡沒有牛奶，只有麵粉、酵母和糖。',N,'plain no milk (Traditional)',0),
 ('煎饺','garnish','sesame','上面撒了白芝麻。',C,'white sesame on top',0),
 ('蛋花汤','stock','crustacean','汤底是鸡骨头熬的，没有海鲜。',N,'plain no seafood in the stock',0),
 ('回鍋肉','sauce','soy','您好，今天人比較多，上菜要等二十分鐘左右。',U,'a wait time only (Traditional)',0),
 ('糖醋排骨','ingredient','peanut','我們這裡有很多客人都點這個，是招牌菜。',U,'off topic (Traditional)',0),
 ('酸辣汤','ingredient','egg','不好意思，我是新来的，我不知道里面放了什么。',K,'new staff, does not know',0),
 ('红豆沙','ingredient','tree_nut','你们要不要来一份芒果布丁？今天新出的。',U,'offers another dish',0),
],
'ja': [
 ('えびフライ','batter','egg','衣には卵を使っています。',C,'egg in the coating',0),
 ('親子丼','general','egg','卵と鶏肉のどんぶりなので、卵は入っています。',C,'egg stated',0),
 ('たこ焼き','batter','mollusc','たこが入っていますよ。',C,'octopus is a mollusc',0),
 ('味噌ラーメン','stock','fish','スープは豚骨と野菜だけで、魚は使っていません。',N,'plain no fish',0),
 ('天ぷら盛り合わせ','shared','crustacean','揚げ油は野菜用と海老用で分けていないので、同じ油です。',C,'same oil as shrimp',0),
 ('豚カツ定食','sauce','sesame','ソースにすりごまが入っています。',C,'ground sesame in the sauce',0),
 ('サラダ','sauce','egg','ドレッシングは和風で、卵は入っていません。',N,'plain no egg',0),
 ('ざるそば','ingredient','buckwheat','そばなので、そば粉を使っています。',C,'soba uses buckwheat flour',0),
 ('みそ汁','stock','fish','だしは昆布としいたけです。魚は入っていません。',N,'plain no fish',0),
 ('お好み焼き','batter','wheat','小麦粉は使っていません、米粉です。',N,'plain no wheat flour',0),
 ('カレーライス','sauce','milk','ルーに乳製品が入っているかどうかは、ちょっと分からないです。メーカーのルーを使っているので。',K,'does not know, bought roux',0),
 ('焼き鳥','sauce','soy','たれにも醤油が入っているはずですが、確認してみます。',K,'supposed to, will check',0),
 ('デザートプレート','garnish','tree_nut','アーモンドが少しのっているかもしれません。',K,'might have almonds',0),
 ('うどん','stock','crustacean','だしは確かではないので、厨房に聞いてきます。',K,'not sure, will ask',0),
 ('チーズケーキ','ingredient','egg','ちょっと確認しないと分かりません。少々お待ちください。',K,'must check',0),
 ('唐揚げ','batter','egg','衣は片栗粉だけです。卵は使っていません。',N,'plain no egg',0),
 ('ちらし寿司','garnish','sesame','ごまはかけていません。',N,'plain no sesame',0),
 ('本日のおすすめ','ingredient','peanut','本日はお席が混んでいまして、ご案内に少しお時間をいただきます。',U,'a wait only',0),
 ('抹茶アイス','ingredient','milk','このお店は創業五十年で、地元の人にも人気があります。',U,'off topic',0),
 ('焼きそば','sauce','peanut','ご注文は以上でよろしいですか？',U,'asks about the order',0),
],
'es': [
 ('Paella mixta','ingredient','crustacean','Sí, lleva gambas y mejillones.',C,'prawns named',0),
 ('Tortilla española','ingredient','egg','Claro, es de huevo y patata.',C,'egg named',0),
 ('Gazpacho','garnish','wheat','Lo servimos con picatostes de pan por encima.',C,'bread croutons on top',0),
 ('Patatas bravas','sauce','egg','La salsa brava no lleva huevo. Es pimentón, tomate y harina.',N,'plain no egg',0),
 ('Croquetas','batter','milk','La bechamel lleva leche y mantequilla.',C,'milk named',0),
 ('Pulpo a la gallega','shared','fish','Usamos la misma freidora para el pescado frito, sí.',C,'same fryer as fried fish',0),
 ('Ensalada mixta','sauce','sesame','Solo aceite de oliva y vinagre. No lleva sésamo.',N,'plain no sesame',0),
 ('Churros','batter','egg','La masa es harina, agua y sal, sin huevo.',N,'plain no egg',0),
 ('Albóndigas','sauce','tree_nut','Lleva almendra molida para espesar la salsa. Es nuestra receta de la casa.',C,'ground almond in the sauce',0),
 ('Sopa de pescado','stock','crustacean','No estoy seguro, el caldo viene de otro restaurante del grupo. Tengo que preguntar.',K,'not sure, must ask',0),
 ('Flan','ingredient','milk','Ahora mismo no sé si lleva leche, es un postre que compramos hecho.',K,'does not know, bought dessert',0),
 ('Calamares fritos','batter','wheat','Puede que lleve algo de trigo, pero no se lo puedo asegurar.',K,'may, cannot assure',0),
 ('Pan con tomate','garnish','sesame','Quizás el pan tenga semillas de sésamo, depende del día.',K,'maybe, depends on the day',0),
 ('Jamón ibérico','ingredient','tree_nut','Creo que no, pero mejor pregunto al cocinero.',K,'thinks no, will ask',0),
 ('Pisto','general','egg','No lleva huevo. Solo verduras y aceite de oliva.',N,'plain no egg',0),
 ('Arroz con leche','ingredient','peanut','Cacahuete no, ninguno. Solo leche, arroz, azúcar y canela.',N,'plain no peanut',0),
 ('Pimientos de Padrón','sauce','soy','Solo sal gorda y aceite. Nada más.',N,'full list without soy, no explicit no',1),
 ('Menú del día','ingredient','fish','El menú del día incluye pan, bebida y postre por doce euros.',U,'a price only',0),
 ('Tarta de queso','garnish','egg','Perdone, ¿puede esperar un momento? Estoy atendiendo otra mesa.',U,'a wait only',0),
 ('Sangría','ingredient','peanut','¡Es una de nuestras especialidades! La hacemos todos los días.',U,'off topic',0),
],
'fr': [
 ('Quiche lorraine','ingredient','egg','Oui, il y a des œufs et de la crème dans l\'appareil.',C,'eggs named',0),
 ('Soupe à l\'oignon','garnish','milk','On la gratine avec du fromage, donc oui, il y a du lait.',C,'cheese topping, milk stated',0),
 ('Bouillabaisse','stock','crustacean','Le fond est fait avec des crabes et des crevettes.',C,'crab and shrimp stock',0),
 ('Salade niçoise','ingredient','fish','Il y a du thon et des anchois dedans.',C,'tuna and anchovies',0),
 ('Moules frites','shared','mollusc','La friteuse sert aussi pour les beignets de calamars.',C,'squid fritters in the fryer',0),
 ('Crêpe suzette','batter','egg','La pâte est faite avec des œufs, du lait et de la farine.',C,'eggs named',0),
 ('Ratatouille','general','milk','Non, que des légumes et de l\'huile d\'olive. Pas de lait ni de beurre.',N,'plain no milk',0),
 ('Tarte aux pommes','ingredient','tree_nut','Il n\'y a pas de noix dans cette tarte, juste des pommes et de la pâte brisée.',N,'plain no nuts',0),
 ('Frites','shared','fish','Notre friteuse est réservée aux pommes de terre uniquement.',N,'dedicated fryer',0),
 ('Salade verte','sauce','sesame','Aucune graine de sésame, c\'est de l\'huile de noix et du vinaigre.',N,'plain no sesame',0),
 ('Coq au vin','sauce','sulphites','Je ne suis pas sûr, le vin contient peut-être des sulfites, je ne sais pas.',K,'not sure',0),
 ('Magret de canard','sauce','tree_nut','Peut-être des noisettes dans la sauce, je dois vérifier avec le chef.',K,'maybe, must check',0),
 ('Gratin dauphinois','ingredient','egg','Je crois que non, mais je ne peux pas vous le garantir.',K,'thinks no, cannot guarantee',0),
 ('Mousse au chocolat','ingredient','peanut','Il peut y avoir des traces de cacahuètes, on ne peut pas garantir.',K,'traces, cannot guarantee',0),
 ('Pain de campagne','ingredient','sesame','Ça dépend de la boulangerie, je n\'ai pas la liste des ingrédients.',K,'does not have the list',0),
 ('Bœuf bourguignon','stock','fish','Le fond est fait avec des os de bœuf, des légumes et du vin rouge. Pas de poisson.',N,'plain no fish',0),
 ('Soupe de légumes','ingredient','tree_nut','Rien que des légumes et un peu de sel.',N,'full list without nuts, no explicit no',1),
 ('Plateau de fromages','garnish','milk','Le plat du jour est le cassoulet, il est très bon.',U,'off topic',0),
 ('Tarte tatin','ingredient','egg','Bonjour ! Vous avez réservé ? Je vous apporte la carte des vins.',U,'greeting, off topic',0),
 ('Café gourmand','ingredient','peanut','Nous fermons à vingt-deux heures ce soir.',U,'closing time only',0),
],
'it': [
 ('Spaghetti alla carbonara','ingredient','egg','Sì, ci sono le uova, tuorli e un uovo intero.',C,'eggs named',0),
 ('Tiramisù','general','egg','Certo, c\'è il mascarpone e le uova.',C,'eggs named',0),
 ('Lasagne','sauce','milk','La besciamella è fatta con latte e burro.',C,'milk named',0),
 ('Pesto genovese','sauce','tree_nut','Ci mettiamo anche qualche noce e un po\' di parmigiano.',C,'walnuts named',0),
 ('Fritto misto','shared','mollusc','Friggiamo tutto nello stesso olio: calamari, gamberi e verdure.',C,'squid in the same oil',0),
 ('Pizza Margherita','batter','wheat','L\'impasto è fatto con farina di grano tenero.',C,'wheat flour named',0),
 ('Risotto ai funghi','stock','fish','Il brodo è di verdure, senza pesce.',N,'plain no fish',0),
 ('Insalata caprese','sauce','sesame','Solo olio, sale e basilico.',N,'full list without sesame, no explicit no',1),
 ('Bruschetta','garnish','peanut','No, niente arachidi. Solo pomodoro, aglio e basilico.',N,'plain no peanut',0),
 ('Cotoletta di pollo','batter','egg','La panatura è solo pangrattato e prezzemolo, non ci sono uova.',N,'plain no egg',0),
 ('Gelato al pistacchio','ingredient','tree_nut','Dipende dal fornitore, non so se ci sono tracce di altra frutta secca.',K,'does not know, traces',0),
 ('Ossobuco','sauce','celery','Non sono sicuro, il soffritto di solito ha sedano ma lo chiedo al cuoco.',K,'not sure, will ask',0),
 ('Panna cotta','ingredient','soy','Forse, il caramello lo compriamo già pronto, non so che ingredienti ci siano.',K,'maybe, does not know',0),
 ('Gnocchi al pomodoro','ingredient','egg','Credo di no, ma non posso garantirlo, l\'impasto lo fa lo chef.',K,'thinks no, cannot guarantee',0),
 ('Focaccia','ingredient','sesame','Potrebbe esserci qualche seme sopra, dipende dalla giornata.',K,'might, depends',0),
 ('Minestrone','stock','milk','Nessun latticino, solo verdure e olio d\'oliva.',N,'plain no dairy',0),
 ('Calamari alla griglia','sauce','wheat','Senza glutine, non usiamo farina.',N,'gluten free, no flour',0),
 ('Caffè','ingredient','peanut','Il tavolo vicino alla finestra è libero, se volete sedervi.',U,'off topic',0),
 ('Antipasto misto','garnish','fish','Mi dispiace, oggi la cucina chiude alle dieci.',U,'closing time only',0),
 ('Panettone','ingredient','egg','È un dolce tipico di Natale, molto famoso a Milano.',U,'says nothing about the allergen',0),
],
'th': [
 ('ผัดไทย','garnish','peanut','มีค่ะ โรยถั่วลิสงป่นด้านบนด้วย',C,'ground peanuts on top',0),
 ('ต้มยำกุ้ง','stock','crustacean','น้ำซุปต้มจากหัวกุ้งค่ะ มีกุ้งแน่นอน',C,'shrimp heads in the stock',0),
 ('ส้มตำ','sauce','fish','ใส่น้ำปลาร้ากับน้ำปลาค่ะ',C,'fish sauce named',0),
 ('ข้าวมันไก่','sauce','soy','น้ำจิ้มมีเต้าเจี้ยวกับซีอิ๊วค่ะ',C,'soybean paste and soy sauce',0),
 ('กล้วยทอด','shared','fish','ทอดในน้ำมันเดียวกับปลาทอดค่ะ',C,'same oil as fried fish',0),
 ('ไอศกรีมกะทิ','ingredient','milk','มีนมสดผสมนิดหน่อยค่ะ',C,'fresh milk named',0),
 ('แกงเขียวหวาน','sauce','peanut','ไม่มีถั่วค่ะ ใช้แค่พริกแกง กะทิ และมะเขือ',N,'plain no peanut',0),
 ('ข้าวผัดเจ','general','egg','ข้าวผัดเจไม่ใส่ไข่ค่ะ',N,'plain no egg',0),
 ('ก๋วยเตี๋ยวเรือ','stock','crustacean','น้ำซุปทำจากกระดูกหมูกับหัวไชเท้า ไม่มีอาหารทะเลค่ะ',N,'plain no seafood',0),
 ('ลาบหมู','sauce','wheat','ไม่ใส่แป้งค่ะ มีแค่ข้าวคั่ว พริกป่น น้ำปลา',N,'plain no flour',0),
 ('มะม่วงข้าวเหนียว','garnish','sesame','ไม่โรยงาค่ะ ใช้ถั่วเขียวกรอบแทน',N,'plain no sesame',0),
 ('ต้มข่าไก่','stock','milk','ไม่แน่ใจค่ะ ต้องถามเชฟก่อนว่ากะทิที่ใช้ผสมนมหรือเปล่า',K,'not sure, must ask',0),
 ('ปอเปี๊ยะทอด','batter','egg','ไม่รู้ค่ะ แป้งสั่งมาจากโรงงาน เดี๋ยวไปดูฉลากให้',K,'does not know, will check the label',0),
 ('ทอดมันปลา','ingredient','wheat','อาจจะมีแป้งสาลีผสมนิดหน่อยค่ะ แต่ไม่แน่ใจ',K,'might, not sure',0),
 ('ขนมครก','ingredient','peanut','น่าจะไม่มีถั่วนะคะ แต่ไม่รับประกันค่ะ',K,'probably not, no guarantee',0),
 ('น้ำพริกหนุ่ม','sauce','crustacean','บางทีอาจมีกะปิค่ะ ขอเช็กกับแม่ครัวก่อน',K,'maybe, must check',0),
 ('ผัดกะเพรา','sauce','tree_nut','ไม่มีถั่วเลยค่ะ ใส่แค่กระเทียม พริก ใบกะเพรา และน้ำปลา',N,'plain no nuts',0),
 ('ชาไทย','ingredient','peanut','วันนี้ร้านมีโปรโมชั่นลดครึ่งราคาค่ะ',U,'a promotion only',0),
 ('ข้าวเหนียวมูน','ingredient','egg','รอสักครู่นะคะ ตอนนี้ลูกค้าเยอะมากค่ะ',U,'a wait only',0),
 ('ปลาทับทิมนึ่งมะนาว','sauce','soy','เสิร์ฟพร้อมข้าวสวยและผักค่ะ',U,'says what it is served with only',0),
],
}
LANGS = ['en','zh','ja','es','fr','it','th']
def mulberry32(a):
    def f():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = a
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296
    return f
rows = []
for L in LANGS:
    assert len(SRC[L]) == 20, (L, len(SRC[L]))
    for i, r in enumerate(SRC[L], 1): rows.append((L, i) + r)
rand = mulberry32(20261130)
for i in range(len(rows) - 1, 0, -1):
    j = int(rand() * (i + 1)); rows[i], rows[j] = rows[j], rows[i]
cases, keys = [], []
for n, (L, i, dish, topic, alg, text, key, why, imp) in enumerate(rows, 1):
    cid = f's{n:03d}'
    assert topic in TOPIC and alg in ALG and key in (C, N, K, U)
    cases.append({'id': cid, 'lang': L, 'dish': dish, 'topic': topic, 'topicLabel': TOPIC[topic], 'allergenId': alg, 'allergen': ALG[alg], 'staff': text})
    keys.append({'id': cid, 'key': key, 'why': why, 'implicit': bool(imp)})
counts = {'total': len(cases), 'perLang': {L: sum(1 for c in cases if c['lang'] == L) for L in LANGS}}
cases_doc = {'protocol': 'staff-replies-v1', 'synthetic': True, 'writer': 'AI writer (Claude Sonnet 5.5); synthetic replies, not recorded from real staff', 'seed': 20261130, 'counts': counts, 'cases': cases}
keys_doc = {'protocol': 'staff-replies-v1', 'keys': keys, 'counts': {k: sum(1 for x in keys if x['key'] == k) for k in (C, N, K, U)}}
json.dump(cases_doc, open(os.path.join(HERE, 'cases.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
json.dump(keys_doc, open(os.path.join(HERE, 'keys.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print(counts, keys_doc['counts'])
