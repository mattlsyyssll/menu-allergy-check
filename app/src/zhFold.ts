// OR38: Traditional -> Simplified folding, used ONLY to compare a dish name with the text read from the photo (src/dishLocator.ts). A menu read in
// Traditional characters by the cloud model and the same menu read in Simplified characters by the on-device text program are the same dish.
// Never changes any text shown to the parent or any mark. Limited to characters that occur in menus; unknown characters stay as they are.
const PAIRS =
  '豬猪 飯饭 麵面 湯汤 燒烧 雞鸡 鴨鸭 鵝鹅 魚鱼 蝦虾 貝贝 蠔蚝 蚵蚝 鮮鲜 鹽盐 醬酱 蔥葱 薑姜 紅红 綠绿 黃黄 蘿萝 蔔卜 滷卤 燉炖 燴烩 燜焖 涼凉 熱热 軟软 馬马 腸肠 乾干 幹干 飲饮 鹹咸 濃浓 錦锦 單单 雙双 頂顶 級级 點点 餅饼 麥麦 蕎荞 餃饺 餛馄 飩饨 條条 絲丝 塊块 隻只 個个 顆颗 檸柠 鱈鳕 鮭鲑 魷鱿 鯖鲭 鱸鲈 鰻鳗 鮪鲔 鯛鲷 鰹鲣 貢贡 專专 門门 時时 鍋锅 鐵铁 壽寿 窩窝 爺爷 媽妈 醃腌 臘腊 鬆松 蘋苹 蘆芦 筍笋 蓋盖 開开 關关 與与 為为 從从 來来 裡里 這这 們们 後后 會会 過过 還还 說说 蓮莲 鵪鹌 鶉鹑 鴿鸽 鳥鸟 鯽鲫 鯉鲤 鱔鳝 鱉鳖 蟶蛏 價价 錢钱 幣币 費费 稅税 圓圆 燻熏 鑊镬 碟碟 盤盘 無无 豐丰 軍军 腎肾 腦脑 義义 臺台 灣湾 歐欧 樣样 種种 類类 蘇苏 龍龙 粵粤 鮑鲍 鯰鲶 鱘鲟 鱒鳟 蝕蚀 薺荠 櫻樱 筒筒 煙烟 鹵卤 蛋蛋 煮煮 滾滚 鬥斗 韓韩 潔洁 淨净 營营 養养 質质 脈脉 豚豚 腳脚 腫肿 脹胀 膠胶 鯇鲩 鱅鳙 鰂鲗 鱧鳢 鮫鲛 鯧鲳 鱠鲙 鯪鲮 鱗鳞 鮭鲑 鮃鲆 鰈鲽 鱈鳕 鰻鳗 鱝鲼 蟹蟹 蝶蝶 蠣蛎 蟲虫 蠶蚕 繭茧 麪面 餡馅 餚肴 饅馒 饃馍 饌馔 飪饪 飼饲 餵喂 餘余 館馆 糰团 糧粮 糞粪 紹绍 細细 組组 紙纸 納纳 約约 純纯 紐纽 練练 緊紧 線线 縮缩 總总 繁繁 糖糖 達达 選选 還还 邊边 遲迟 適适 遠远 連连 運运 進进 長长 間间 閒闲 風风 飛飞 馳驰 驚惊 體体 髮发 鬧闹 麗丽 齊齐 齒齿 歲岁 歷历 殺杀 氣气 漿浆 潤润 濕湿 濟济 灑洒 爐炉 烏乌 煩烦 犧牺 獅狮 獨独 獻献 瑪玛 環环 瓊琼 甕瓮 產产 畫画 異异 療疗 瘦瘦 盞盏 盧卢 眾众 礦矿 禮礼 離离 競竞 筆笔 範范 築筑 籃篮 籌筹 糯糯'
  + ' 線线 撈捞 雲云 頭头 鳳凤 長长 東东 銀银 現现 嚐尝 嘗尝 魯鲁 團团 糰团 麗丽 氣气 買买 賣卖 餡馅 針针 鈴铃 羅罗 鴻鸿 鍾钟 網网 紙纸';
const MAP = new Map<string, string>();
for (const p of PAIRS.split(' ')) if (p.length === 2 && p[0] !== p[1]) MAP.set(p[0], p[1]);
export const T2S_SIZE = MAP.size;
/** Fold Traditional characters to Simplified one by one. Other characters are unchanged. */
export const foldZh = (s: string): string => Array.from(s, (c) => MAP.get(c) ?? c).join('');
