// Sık yenen besinlerin ortalama değerleri ve asistanın kalori tahminini denetleyen hesap.
// Model yalnızca besini ve miktarı anlar; toplamı burası hesaplar. DOM ve Firestore yok.
import { foldText } from "./utils.js";

const num = (v) => Number(v) || 0;
const round1 = (n) => Math.round(n * 10) / 10;

// [adlar (| ile), kcal, protein, karbonhidrat, yağ (100 g/ml), birimlerin gramı]. "tek": birim söylenmediğinde bir tanesi; yoksa modelin gramı kullanılır.
const ROWS = [
    // Alkollü içecekler: kalorinin çoğu alkolden gelir, makrolar toplamı tutmaz
    ['bira|efes|efes pilsen|efes malt|efes bira|tuborg|tuborg gold|tuborg bira|bomonti|bomonti filtresiz|filtresiz bira|fici bira|sise bira|kutu bira|lager bira|lager|pilsner', 43, 0.5, 3.6, 0, { tek: 500, sise: 500, kutu: 500, bardak: 400 }],
    ['alkolsuz bira', 25, 0.3, 5.5, 0, { tek: 330, sise: 330, kutu: 330, bardak: 330 }],
    ['sarap|kirmizi sarap|beyaz sarap|roze sarap|roze', 84, 0.1, 2.6, 0, { tek: 150, kadeh: 150, bardak: 150, sise: 750 }],
    ['raki|yeni raki', 250, 0, 0, 0, { tek: 50, kadeh: 50, duble: 80, bardak: 80 }],
    ['viski|votka|cin|rom|tekila|konyak', 235, 0, 0, 0, { tek: 40, shot: 40, kadeh: 40, duble: 80 }],
    // Alkolsüz içecekler
    ['kola|coca cola|pepsi', 42, 0, 10.6, 0, { tek: 330, kutu: 330, bardak: 250, sise: 250 }],
    ['sekersiz kola|kola zero|coca cola zero|cola zero|diyet kola|light kola|pepsi max', 0.4, 0, 0, 0, { tek: 330, kutu: 330, bardak: 250, sise: 250 }],
    ['gazoz|fanta|sprite', 40, 0, 10, 0, { tek: 330, kutu: 330, bardak: 250, sise: 250 }],
    ['ayran', 35, 1.8, 2.5, 1.8, { tek: 200, bardak: 200, sise: 300 }],
    ['sut|tam yagli sut|inek sutu', 61, 3.2, 4.7, 3.3, { tek: 200, bardak: 200, kutu: 200 }],
    ['yarim yagli sut|light sut|az yagli sut', 47, 3.2, 4.8, 1.6, { tek: 200, bardak: 200, kutu: 200 }],
    ['kefir', 60, 3.3, 4.5, 3.3, { tek: 250, bardak: 200, sise: 250 }],
    ['portakal suyu|taze portakal suyu|meyve suyu|elma suyu', 46, 0.5, 10.6, 0.1, { tek: 200, bardak: 200, kutu: 200 }],
    ['cay|sade cay|sekersiz cay|demli cay|yesil cay|bitki cayi', 1, 0, 0.2, 0, { tek: 100, bardak: 100, fincan: 200, kupa: 250 }],
    ['kahve|sade kahve|filtre kahve|americano|sutsuz kahve', 2, 0.2, 0, 0, { tek: 200, bardak: 200, fincan: 200, kupa: 250 }],
    ['turk kahvesi|sade turk kahvesi|espresso', 5, 0.3, 0.7, 0.1, { tek: 65, fincan: 65 }],
    ['latte|sutlu kahve|cappuccino|kapucino', 45, 2.6, 3.8, 2.2, { tek: 300, bardak: 300, fincan: 200, kupa: 300 }],
    // Kahvaltı
    ['yumurta|haslanmis yumurta|tavuk yumurtasi|rafadan yumurta', 155, 12.6, 1.1, 10.6, { tek: 50 }],
    ['sahanda yumurta|yagda yumurta|kizarmis yumurta', 196, 13.6, 0.8, 14.8, { tek: 50 }],
    ['omlet|sade omlet', 170, 11, 1, 13.5, { tek: 120, porsiyon: 120, tabak: 120 }],
    ['menemen', 95, 5, 4, 6.8, { tek: 200, porsiyon: 200, tabak: 200 }],
    ['ekmek|beyaz ekmek|somun ekmek', 265, 9, 49, 3.2, { dilim: 30, butun: 250 }],
    ['tam bugday ekmegi|tam bugday ekmek|kepekli ekmek|cavdar ekmegi|esmer ekmek', 247, 11, 42, 3.4, { tek: 30, dilim: 30, butun: 350 }],
    ['simit|susamli simit', 310, 9.5, 56, 6, { tek: 110 }],
    ['pogaca|sade pogaca|peynirli pogaca', 370, 8, 42, 19, { tek: 80 }],
    ['acma', 370, 8, 48, 16, { tek: 90 }],
    ['kruvasan|sade kruvasan', 406, 8.2, 45.8, 21, { tek: 60 }],
    ['borek|su boregi|peynirli borek|kol boregi|ispanakli borek', 280, 9, 28, 14.5, { tek: 150, dilim: 150, porsiyon: 200 }],
    ['beyaz peynir|peynir|ezine peyniri', 270, 16, 2, 22, { tek: 30, dilim: 30, kibrit: 30 }],
    ['kasar|kasar peyniri|taze kasar', 350, 25, 2, 27, { tek: 20, dilim: 20 }],
    ['zeytin|siyah zeytin|yesil zeytin', 160, 1.2, 5, 15.5, { tek: 4 }],
    ['bal', 304, 0.3, 82, 0, { tek: 20, 'yemek kasigi': 20, 'tatli kasigi': 10, 'cay kasigi': 7 }],
    ['recel', 260, 0.4, 65, 0.1, { tek: 20, 'yemek kasigi': 20, 'tatli kasigi': 10, 'cay kasigi': 7 }],
    ['tereyagi|tereyag', 717, 0.9, 0.1, 81, { tek: 10, 'yemek kasigi': 14, 'tatli kasigi': 10, 'cay kasigi': 5 }],
    ['zeytinyagi|sivi yag|aycicek yagi', 884, 0, 0, 100, { tek: 14, 'yemek kasigi': 14, 'tatli kasigi': 7, 'cay kasigi': 4.5 }],
    ['fistik ezmesi|yer fistigi ezmesi', 595, 25, 20, 50, { tek: 16, 'yemek kasigi': 16, 'tatli kasigi': 10 }],
    ['yulaf|yulaf ezmesi', 375, 13, 60, 7, { 'yemek kasigi': 10, bardak: 90 }],
    ['sucuk', 430, 21, 2, 38, { tek: 10, dilim: 10 }],
    ['yogurt|sade yogurt|tam yagli yogurt', 61, 3.5, 4.7, 3.3, { tek: 200, kase: 200, 'yemek kasigi': 25, bardak: 200 }],
    ['suzme yogurt', 97, 9, 4, 5, { tek: 150, kase: 150, 'yemek kasigi': 25 }],
    // Ana yemek ve yan yemek (pişmiş)
    ['pilav|pirinc pilavi|sade pilav', 165, 2.7, 29, 4, { tek: 180, tabak: 180, porsiyon: 180, 'yemek kasigi': 20, kase: 180 }],
    ['bulgur pilavi|bulgur', 125, 3.5, 21, 3.3, { tek: 180, tabak: 180, porsiyon: 180, 'yemek kasigi': 20, kase: 180 }],
    ['makarna|haslanmis makarna|sade makarna|spagetti', 158, 5.8, 31, 0.9, { tek: 220, tabak: 220, porsiyon: 220, kase: 200 }],
    ['tavuk gogsu|izgara tavuk|izgara tavuk gogsu|haslanmis tavuk|haslanmis tavuk gogsu|tavuk gogus', 165, 31, 0, 3.6, { tek: 150, porsiyon: 150, tabak: 150 }],
    ['tavuk but|izgara tavuk but', 209, 26, 0, 10.9, { tek: 100, porsiyon: 150 }],
    ['kofte|izgara kofte', 240, 18, 6, 16, { tek: 30, porsiyon: 150, tabak: 150 }],
    ['biftek|izgara biftek|bonfile|izgara et', 217, 27, 0, 12, { tek: 150, porsiyon: 150 }],
    ['somon|izgara somon', 206, 22, 0, 12.4, { tek: 150, porsiyon: 150, dilim: 150 }],
    ['ton baligi|suzulmus ton baligi', 190, 26, 0, 9.5, { tek: 100, kutu: 100, konserve: 100 }],
    ['doner|et doner', 230, 19, 3, 16, { porsiyon: 150, tek: 150 }],
    ['tavuk doner', 175, 21, 3, 9, { porsiyon: 150, tek: 150 }],
    ['tavuk durum|tavuk doner durum', 200, 12.5, 21, 7.5, { tek: 250 }],
    ['et durum|doner durum|et doner durum', 235, 12, 21, 11.5, { tek: 250 }],
    ['adana kebap|adana|urfa kebap|urfa', 250, 17, 2, 19.5, { tek: 150, porsiyon: 150 }],
    ['iskender|iskender kebap', 185, 10.5, 10, 11.5, { tek: 400, porsiyon: 400, tabak: 400 }],
    ['lahmacun', 215, 9, 28, 7.5, { tek: 140 }],
    ['pide|kiymali pide|kasarli pide|kusbasili pide', 255, 11.5, 31, 9.5, { tek: 300, porsiyon: 300 }],
    ['pizza|karisik pizza|margarita pizza|sucuklu pizza', 266, 11, 33, 10, { dilim: 107 }],
    ['hamburger', 254, 13, 24, 11.5, { tek: 200 }],
    ['cheeseburger|cizburger', 263, 13.5, 24, 12.5, { tek: 200 }],
    ['patates kizartmasi|patates cips kizartma|patates kizartma', 312, 3.4, 41, 15, { tek: 120, porsiyon: 120, tabak: 150 }],
    ['cig kofte', 170, 5, 32, 2.8, { tek: 20, porsiyon: 200 }],
    ['cig kofte durum', 185, 5.5, 34, 3, { tek: 250 }],
    ['manti|yogurtlu manti', 170, 7.5, 21, 6, { tek: 300, porsiyon: 300, tabak: 300 }],
    ['kuru fasulye|nohut yemegi|etsiz kuru fasulye', 115, 6, 15.5, 3.3, { tek: 220, tabak: 220, porsiyon: 220, kase: 220 }],
    ['mercimek corbasi|ezogelin corbasi|ezogelin', 58, 3, 8, 1.6, { tek: 250, kase: 250, tabak: 250, porsiyon: 250 }],
    ['tavuk corbasi|sehriye corbasi|domates corbasi|yayla corbasi', 45, 2, 5.5, 1.7, { tek: 250, kase: 250, tabak: 250, porsiyon: 250 }],
    ['salata|yesil salata|coban salata|mevsim salata', 45, 1, 4, 2.8, { tek: 200, tabak: 200, kase: 200, porsiyon: 200 }],
    ['patates|haslanmis patates', 87, 1.9, 20, 0.1, { tek: 150 }],
    // Meyve, sebze
    ['elma', 52, 0.3, 13.8, 0.2, { tek: 180, dilim: 25 }],
    ['muz', 89, 1.1, 22.8, 0.3, { tek: 120 }],
    ['portakal', 47, 0.9, 11.8, 0.1, { tek: 180, dilim: 18 }],
    ['mandalina', 53, 0.8, 13.3, 0.3, { tek: 80 }],
    ['armut', 57, 0.4, 15.2, 0.1, { tek: 180 }],
    ['karpuz', 30, 0.6, 7.6, 0.2, { tek: 280, dilim: 280 }],
    ['cilek', 32, 0.7, 7.7, 0.3, { tek: 15, kase: 150 }],
    ['uzum', 69, 0.7, 18, 0.2, { kase: 150, salkim: 200 }],
    ['kivi', 61, 1.1, 14.7, 0.5, { tek: 75 }],
    ['avokado', 160, 2, 8.5, 14.7, { tek: 150 }],
    ['kuru kayisi', 241, 3.4, 63, 0.5, { tek: 8 }],
    ['hurma', 280, 2, 75, 0.2, { tek: 8 }],
    ['domates', 18, 0.9, 3.9, 0.2, { tek: 120, dilim: 20 }],
    ['salatalik', 15, 0.7, 3.6, 0.1, { tek: 100 }],
    // Kuruyemiş, tatlı, atıştırmalık
    ['badem|cig badem', 579, 21, 21.5, 50, { tek: 1.2, avuc: 30 }],
    ['ceviz|ceviz ici', 654, 15, 13.7, 65, { tek: 8, avuc: 30 }],
    ['findik', 628, 15, 16.7, 61, { tek: 1.2, avuc: 30 }],
    ['yer fistigi|fistik', 585, 24, 21, 50, { avuc: 30 }],
    ['antep fistigi', 560, 20, 27, 45, { avuc: 30 }],
    ['kuruyemis|karisik kuruyemis', 600, 19, 22, 51, { avuc: 30, kase: 60 }],
    ['cekirdek|aycekirdegi', 584, 21, 20, 51, { avuc: 30 }],
    ['cips|patates cipsi', 536, 6.5, 52, 34, { kase: 30 }],
    ['cikolata|sutlu cikolata', 535, 7.6, 59, 30, { kare: 5 }],
    ['bitter cikolata', 580, 8, 45, 41, { kare: 5 }],
    ['baklava|cevizli baklava|fistikli baklava', 430, 6, 50, 23, { tek: 40, dilim: 40, porsiyon: 160 }],
    ['kunefe', 340, 8, 40, 17, { tek: 200, porsiyon: 200 }],
    ['sutlac|firin sutlac', 130, 3.5, 22, 3, { tek: 200, kase: 200, porsiyon: 200 }],
    ['dondurma', 207, 3.5, 24, 11, { tek: 60, top: 60, porsiyon: 120 }],
    ['seker|toz seker', 400, 0, 100, 0, { kup: 3, 'cay kasigi': 4, 'tatli kasigi': 7, 'yemek kasigi': 12 }]
];
export const FOODS = ROWS.map(([names, kcal, protein, carbs, fat, units]) => ({ names: names.split('|'), kcal, protein, carbs, fat, units }));

const UNITS = ['yemek kasigi', 'tatli kasigi', 'cay kasigi', 'dilim', 'bardak', 'fincan', 'kupa', 'kadeh', 'duble', 'shot', 'sise', 'kutu', 'konserve', 'kase', 'tabak', 'porsiyon', 'avuc', 'kare', 'kup', 'top', 'salkim', 'kibrit'];
const WORDS = { yarim: 0.5, ceyrek: 0.25, bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10 };
const MASS = { kg: 1000, kilo: 1000, kilogram: 1000, gram: 1, gr: 1, g: 1, ml: 1, mililitre: 1, cl: 10, santilitre: 10, litre: 1000, lt: 1000, l: 1000 };
const plain = (s) => foldText(s).replace(/['’`"]/g, '').replace(/\s+/g, ' ');

/** 'iki', '2 dilim', "2 tane 33'lük", 'yarım litre' -> { count, unit, grams, sized }. grams yalnızca ağırlık ya da hacim söylendiyse dolar. */
export function parseAmount(text) {
    let t = ` ${plain(text)} `;
    t = t.replace(/(\d),(\d)/g, '$1.$2').replace(/ (on )?(yarim|ceyrek|bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on)(?= )/g, (_, ten, w) => ` ${(ten ? 10 : 0) + WORDS[w]}`)
        .replace(/(\d+(?:\.\d+)?) bucuk/g, (_, n) => String(Number(n) + 0.5));
    let each = 0, sizeWord = false;
    t = t.replace(/(\d+(?:\.\d+)?) ?(kilogram|kilo|kg|gram|gr|mililitre|ml|santilitre|cl|litre|lt|l|g)(?:l[iu]k)?(?= |[,.;)])/, (_, n, u) => { each = Number(n) * MASS[u]; return ' '; });
    if (!each) t = t.replace(/(\d+) ?l[iu]k(?= |[,.;)])/, (_, n) => { each = Number(n) <= 100 ? Number(n) * 10 : Number(n); sizeWord = true; return ' '; });      // 33'lük, 50'lik: santilitre
    const n = /\d+(?:\.\d+)?/.exec(t), count = n ? Number(n[0]) : null;
    return { count, unit: UNITS.find(u => t.includes(` ${u}`)) || null, grams: each ? each * (count || 1) : 0, each, sizeWord, sized: /\b(kucuk|buyuk|mini|az|ince|kalin|dev)\b/.test(t) };
}

const FILLER = new Set(['adet', 'tane', 'boy', 'kucuk', 'orta', 'buyuk', 'mini', 'bir', 'ince', 'kalin', 'az', ...Object.keys(WORDS), ...Object.keys(MASS)]);
const nameTokens = (name) => plain(name).replace(/\([^)]*\)/g, ' ').replace(/\d+(?:[.,]\d+)?\s*(?:l[iu]k|kg|gr|g|ml|cl|lt|l)?(?=\s|$)/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);
const same = (a, b) => a === b || (b.length > 2 && a.startsWith(b) && /^(s?[iu]|y[iu]|l[ae]r[iu]?)$/.test(a.slice(b.length)));
const isName = (tokens, name) => { const n = name.split(' '); return n.length === tokens.length && n.every((w, i) => same(tokens[i], w)); };
/** Yalnızca adı tam tutan besini bulur: 'iki bira' olur, 'tavuklu salata' salata sayılmaz. */
export function findFood(name) {
    const all = nameTokens(name), units = new Set(UNITS.flatMap(u => u.split(' ')));
    const tries = [all, all.filter(w => !FILLER.has(w)), all.filter(w => !FILLER.has(w) && !units.has(w))];
    for (const tokens of tries) { const food = tokens.length && FOODS.find(f => f.names.some(n => isName(tokens, n))); if (food) return food; }
    return null;
}

const bare = (name) => nameTokens(name).filter(w => !FILLER.has(w)).join(' ');
/** İki ad aynı besin mi: tabloda aynı satır ya da miktarsız aynı ad */
export const sameFood = (a, b) => { const [x, y] = [findFood(a), findFood(b)]; return x || y ? x === y : Boolean(bare(a)) && bare(a) === bare(b); };
/** Kullanıcının kendi porsiyonu varsa miktarın gramı, yoksa 0. portions: [{ name, unit, grams }] */
export function ownGrams(portions, name, amount) {
    if (amount.grams || amount.sized) return 0;             // ağırlık ya da 'büyük', 'küçük' söylendiyse o geçer
    const mine = portions.filter(p => sameFood(p.name, name)), count = amount.count ?? 1, unit = amount.unit === 'porsiyon' ? null : amount.unit;
    if (!unit && count < 1 && findFood(name)?.units.butun) return 0;       // 'yarım ekmek' dilim değildir
    const hit = mine.find(p => p.unit === (unit || 'tek')) || (!unit && mine.length === 1 ? mine[0] : null);
    return hit ? num(hit.grams) * count : 0;
}
/** Düzeltmeden öğrenilecek ölçü: "33'lük" gibi boy her zaman, düz gram yalnızca 'hep böyle' dendiyse */
export function portionFrom(amountText, usual = false) {
    const said = parseAmount(amountText || '');
    return said.each >= 1 && said.each <= 3000 && (said.sizeWord || usual) ? { unit: said.unit || 'tek', grams: Math.round(said.each) } : null;
}

const ACT = /\b(yedim|yedik|yemistim|yemis|ictim|ictik|icmistim|atistirdim|kac kalori|kalorisi)/;
const NOISE = /\b(bugun|dun|simdi|az once|sabah|ogle|oglen|ogleyin|aksam|gece|ogun|ogunde|kahvaltida|kahvalti|yemekte|yemeginde|yemegi|aksamki|sonra|biraz|bir de|ayrica|toplam|sadece|yedim|yedik|yemistim|yemis|ictim|ictik|icmistim|atistirdim|kac kalori|kalorisi|kalori|ne kadar|var|eder|yapar|ekle|kaydet)\b/g;
/** Yenen besinlerden tabloda olmayan var mı; böyle mesajlarda tahmini güçlü model yapar */
export function hasUnknownFood(text) {
    const t = plain(text);
    if (!ACT.test(t)) return false;
    return t.split(/,|;|\+|\.\s|\bve\b|\bile\b|\byaninda\b/).map(s => s.replace(NOISE, ' ').trim()).filter(s => bare(s).length > 2 && !/^(su|suyu|suyum|her zamanki.*|ayni.*|hic.*|bir sey.*|ne|ilac.*|hap.*|vitamin.*|\w*mi|\w*mu)$/.test(bare(s)))
        .some(s => !findFood(s));
}

/** Miktarın gramı. trustGrams: fotoğrafta ölçüyü model görmüştür. portions: kullanıcının kendi ölçüleri. */
export function gramsFor(food, amount, modelGrams = 0, trustGrams = false, portions = []) {
    if (amount.grams) return amount.grams;
    if (trustGrams && modelGrams > 0) return modelGrams;
    const own = ownGrams(portions, food.names[0], amount);
    if (own) return own;
    const { units } = food, count = amount.count ?? 1;
    const one = amount.unit ? units[amount.unit] ?? (amount.unit === 'porsiyon' ? units.tek : undefined) : count < 1 && units.butun ? units.butun : units.tek;
    if (!one || (amount.count === null && !amount.unit && modelGrams > 0)) return modelGrams > 0 ? modelGrams : (one || units.tek || 100) * count;
    const usual = one * count;
    return amount.sized && modelGrams >= usual * 0.4 && modelGrams <= usual * 2.5 ? modelGrams : usual;      // 'küçük', 'büyük' derken modelin gramı makulse kalır
}

export function valuesOf(food, grams) {
    const of = (v) => round1(v * grams / 100);
    return { grams: Math.round(grams * 10) / 10, kcal: Math.round(food.kcal * grams / 100), protein: of(food.protein), carbs: of(food.carbs), fat: of(food.fat) };
}
const ALCOHOL = /\b(bira|sarap|raki|viski|votka|cin|rom|tekila|likor|kokteyl|konyak|sampanya|margarita|mojito)/;
/** Tabloda olmayan besin: kalori makroların verdiğinden belirgin az olamaz (protein ve karbonhidrat 4, yağ 9 kcal/g). */
export function saneKcal({ kcal, protein, carbs, fat }) {
    const least = num(protein) * 4 + num(carbs) * 4 + num(fat) * 9;
    return num(kcal) < least * 0.8 ? Math.round(least) : Math.round(num(kcal));
}

/**
 * addCalorieLog değerlerini denetler, düzeltilmiş kopyayı döndürür. Değer kullanıcıdan, etiketten ya da kayıttan geldiyse dokunmaz.
 * sources: bu sohbette gerçekten dayanağı olan kaynaklar; model tahminine 'kayit' derse geçmez.
 */
export function checkFoodArgs(args, { sources = [], photo = false, portions = [] } = {}) {
    const a = { ...args };
    delete a._note;
    if (sources.includes(a.source)) return a;
    const text = String(a.amountText || ''), food = findFood(a.foodName), said = parseAmount(text || a.foodName || '');
    // search_foods sonucu kullanıldıysa kullanıcının kendi besininin 100 g değeri tablodan önce gelir
    const looked = a.source === 'kayit' && sources.includes('arama') && num(a.kcalPer100) > 0;
    if (food && looked) said.grams = gramsFor(food, said, num(a.grams), photo, portions);
    else if (food) {
        const own = !photo && ownGrams(portions, food.names[0], said) > 0, grams = gramsFor(food, said, num(a.grams), photo, portions), v = valuesOf(food, grams);
        if (!(v.kcal > 0)) v.kcal = 1;      // sade çay gibi içecekler de kaydedilebilsin
        const assumed = !said.grams && !photo && Boolean(food.units.tek || said.unit);
        return { ...a, ...v, ...(assumed ? { _note: `Miktar ${Math.round(grams)} g/ml ${own ? '(kullanıcının kayıtlı porsiyonu)' : 'kabul edildi; bunu tek cümlede söyle'}.` } : {}) };
    }
    if (!food && !photo) said.grams ||= ownGrams(portions, a.foodName || '', said);
    if (said.grams) {
        // Söylenen ağırlık modelin yazdığından farklıysa bütün değerler oranlanır
        const k = num(a.grams) > 0 ? said.grams / num(a.grams) : 1;
        if (Math.abs(k - 1) > 0.02) for (const key of ['kcal', 'protein', 'carbs', 'fat']) if (a[key] !== undefined) a[key] = round1(num(a[key]) * k);
        a.grams = said.grams;
    }
    const per = num(a.kcalPer100);
    if (per > 0 && per <= 900 && num(a.grams) > 0) a.kcal = per * num(a.grams) / 100;
    a.kcal = ALCOHOL.test(plain(a.foodName)) ? Math.round(num(a.kcal)) : saneKcal(a);
    return a;
}

/** Kayıtlı öğünün düzeltilmiş alanları. _told: kaloriyi kullanıcı söyledi */
export function correctedLog(log, a, portions = []) {
    const name = String(a.newName || log.name || 'Öğün').trim().slice(0, 120), old = { kcal: num(log.kcal), protein: num(log.protein), karb: num(log.karb ?? log.carbs), yag: num(log.yag ?? log.fat), amount: num(log.amount) || 100 };
    const said = parseAmount(a.amountText || ''), food = findFood(name), told = a._told && num(a.kcal) > 0;
    // Kaydın kendi 100 g değeri makulse (ör. etiketten) korunur, değilse tablo geçer
    const density = old.kcal / old.amount * 100;
    const known = food && !(num(a.kcalPer100) > 0) && (name !== log.name || Math.abs(density - food.kcal) > food.kcal * 0.25);
    const grams = said.grams || (a.amountText ? ownGrams(portions, name, said) || (food ? gramsFor(food, said, num(a.grams)) : num(a.grams)) : num(a.grams)) || old.amount;
    const k = grams / old.amount, scaled = Object.fromEntries(['protein', 'karb', 'yag'].map(m => [m, round1(old[m] * k)]));
    if (told) return { name, ...scaled, kcal: Math.round(num(a.kcal)), amount: Math.round(grams) };
    if (known) { const v = valuesOf(food, grams); return { name, kcal: v.kcal, protein: v.protein, karb: v.carbs, yag: v.fat, amount: Math.round(grams) }; }
    const per = num(a.kcalPer100) > 0 && num(a.kcalPer100) <= 900 ? num(a.kcalPer100) : density;
    return { name, ...scaled, kcal: Math.round(per * grams / 100), amount: Math.round(grams) };
}

/** Kalorisi miktarına, makrolarına ya da olağan boya uymayan kayıtlar: [{ log, why }] */
export function suspectLogs(logs) {
    return logs.map(log => {
        const kcal = num(log.kcal), grams = num(log.amount), food = findFood(log.name || '');
        const macros = Math.round(num(log.protein) * 4 + num(log.karb ?? log.carbs) * 4 + num(log.yag ?? log.fat) * 9);
        if (!kcal || !grams) return null;
        if (food) {
            const right = Math.round(food.kcal * grams / 100);
            if (Math.abs(kcal - right) > Math.max(40, right * 0.25)) return { log, why: `${grams} g için yaklaşık ${right} kcal olmalı` };
            if (food.units.tek >= 150 && grams < food.units.tek * 0.5) return { log, why: `miktar küçük görünüyor, bir tanesi genelde ${food.units.tek} g/ml` };
            return null;
        }
        if (kcal > grams * 9.2) return { log, why: `${grams} g bu kadar kalori içeremez` };
        if (kcal < macros * 0.75 && macros - kcal > 40) return { log, why: `makroları ${macros} kcal ediyor` };
        return null;
    }).filter(Boolean);
}

/** Sohbette hangi kaynakların dayanağı var: kalori yazan kullanıcı, gönderilmiş fotoğraf, okunmuş kayıt */
export function provenSources(messages) {
    const recent = messages.slice(-8), out = [];
    const users = recent.filter(m => m.role === 'user' && !m.parts?.some(p => p.functionResponse));
    if (users.slice(-2).some(m => m.parts.some(p => /\d/.test(p.text || '') && /kalori|kcal|\bcal\b/.test(foldText(p.text))))) out.push('kullanici', 'etiket');
    if (users.some(m => m.parts.some(p => p.inline_data))) out.push('etiket');
    const read = recent.flatMap(m => m.parts || []).map(p => p.functionResponse?.name);
    if (read.some(n => ['get_usual_meals', 'get_meal_plan', 'get_day_details'].includes(n))) out.push('kayit');
    if (read.includes('search_foods')) out.push('arama');
    return out;
}

/** search_foods için: ortak değerler ve miktar verildiyse hazır toplam */
export function referenceRows(queryText, amountText = '', portions = []) {
    const words = nameTokens(queryText).filter(w => !FILLER.has(w)), exact = findFood(queryText);
    const list = [...new Set([exact, ...FOODS.filter(f => words.length && f.names.some(n => words.every(w => n.split(' ').some(x => same(w, x)))))].filter(Boolean))].slice(0, 6);
    const rows = list.map(f => `${f.names[0]}: ${f.kcal} kcal, P${f.protein} K${f.carbs} Y${f.fat} (ortalama)`);
    const amount = parseAmount(amountText || queryText);
    if (exact && (amount.count !== null || amount.grams || amount.unit)) {
        const v = valuesOf(exact, gramsFor(exact, amount, 0, false, portions));
        rows.unshift(`İSTENEN MİKTAR ${v.grams} g/ml = ${v.kcal} kcal, P${v.protein} K${v.carbs} Y${v.fat}`);
    }
    return rows;
}
