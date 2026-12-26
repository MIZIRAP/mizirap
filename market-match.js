// Market ürün eşleştirme: listedeki "2 kg domates" ile marketteki "Domates Salkım Kg" ürününü bulur, birim fiyatları karşılaştırır.
// DOM'suz ve veri okumaz; veri toplayıcı da (scripts/market) bunu kullanır.
import { foldText } from "./utils.js";

const UNITS = { kg: ['kg', 1], g: ['kg', 0.001], gr: ['kg', 0.001], gram: ['kg', 0.001], l: ['L', 1], lt: ['L', 1], litre: ['L', 1], ml: ['L', 0.001], cl: ['L', 0.01] };
const COUNTS = 'adet|tane|paket|kutu|sise|rulo|yaprak|lu|li';
const NUM = '(\\d+(?:[.,]\\d+)?)';
const MULTI = new RegExp(`(\\d+)\\s*[x*]\\s*${NUM}\\s*(kg|gram|gr|g|litre|lt|l|ml|cl)\\b`);
const SINGLE = new RegExp(`${NUM}\\s*(kg|gram|gr|g|litre|lt|l|ml|cl)\\b`);
const COUNT = new RegExp(`(?:(\\d+)\\s*x\\s*)?(\\d+)\\s*'?\\s*(?:${COUNTS})\\b`);
const SIZES = new RegExp(`(?:\\d+\\s*[x*]\\s*)?${NUM}\\s*'?\\s*(?:kg|gram|gr|g|litre|lt|l|ml|cl|${COUNTS})\\b|%\\s*${NUM}`, 'g');
const NOISE = new Set(['ve', 'ile', 'veya', 'kg', 'adet', 'tane', 'paket', 'kutu', 'sise', 'pet', 'cam', 'teneke', 'avantajli', 'ekonomik', 'boy', 'x', 'no']);
// Aynı ürünün marketlerdeki farklı adı
const ALIAS = { pilic: 'tavuk', spagetti: 'makarna', tuvaletkagidi: 'tuvalet' };

const clean = (text) => foldText(text).replace(/[’`´]/g, "'");
const number = (text) => Number(String(text).replace(',', '.'));

/** Addaki ambalaj miktarı: { base: 'kg' | 'L' | 'adet', amount } ya da null */
export function parseSize(name) {
    const text = clean(name);
    // "30'lu (53-63 G)": ambalaj 30 adettir, ayraç içi yalnızca başka ölçü yoksa kullanılır
    const outside = text.replace(/\([^)]*\)/g, ' ');
    return readSize(outside) || (outside !== text ? readSize(text) : null);
}
function readSize(text) {
    let m = text.match(MULTI);
    if (m) return { base: UNITS[m[3]][0], amount: round(Number(m[1]) * number(m[2]) * UNITS[m[3]][1]) };
    m = text.match(SINGLE);
    if (m && number(m[1]) > 0) return { base: UNITS[m[2]][0], amount: round(number(m[1]) * UNITS[m[2]][1]) };
    if (/\bkg\b/.test(text)) return { base: 'kg', amount: 1 };
    m = text.match(COUNT);
    if (m && Number(m[2]) > 0) return { base: 'adet', amount: (Number(m[1]) || 1) * Number(m[2]) };
    return null;
}
const round = (n) => Math.round(n * 1e5) / 1e5;

// "Peyniri", "ekmekler", "kolası" gibi ekleri atar. İki tarafa da uygulandığından kökün sözlükte olması gerekmez.
function stem(word) {
    let w = word;
    for (let i = 0; i < 2; i++) {
        if (w.length >= 6 && /l[ea]r$/.test(w)) w = w.slice(0, -3);
        else if (w.length >= 6 && /[aeiou]s[iu]$/.test(w)) w = w.slice(0, -2);
        else if (w.length >= 4 && /[^aeiou][iu]$/.test(w)) w = soften(w.slice(0, -1));
    }
    return ALIAS[w] || w;
}
const HARD = { g: 'k', b: 'p', d: 't' };
const soften = (w) => HARD[w.at(-1)] && /[aeiou].$/.test(w) ? w.slice(0, -1) + HARD[w.at(-1)] : w;

export function words(text) {
    return clean(text).replace(/\([^)]*\)/g, ' ').replace(SIZES, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
        .filter(w => w && !/^\d+$/.test(w) && !NOISE.has(w)).map(stem);
}

/** Aynı markanın aynı boy ürünü her markette aynı anahtarı alır */
export function productKey(name, brand = '') {
    const size = parseSize(name);
    return `${[...new Set([...words(brand), ...words(name)])].sort().join(' ')}|${size ? `${size.amount}${size.base}` : ''}`;
}

/** Arama için hazırlanmış ürün. Türkçede ürünün türü son sözcüktür: "Sütlü Çikolata" çikolatadır, süt değil. */
function prepare(item) {
    if (item._w) return item;
    const title = words(item.t), category = words(item.c || '');
    Object.defineProperty(item, '_w', { value: { title: new Set(title), all: new Set([...title, ...category]), category: new Set(category), heads: new Set([title.at(-1), category.at(-1)]), size: parseSize(item.t) } });
    return item;
}

// Sorguda yazmıyorsa başka bir ürünü anlatan sözcükler: "tuvalet kağıdı" ıslak mendil değildir
const OTHER = ['islak', 'sicak', 'bebek', 'oyuncak', 'bildircin', 'beyazlatici', 'doner'].map(stem);
const USUAL = 0.08;
const _sizes = new WeakMap();
function categorySizes(items) {
    if (!_sizes.has(items)) {
        const count = {};
        items.forEach(item => { count[item.c] = (count[item.c] || 0) + 1; });
        _sizes.set(items, count);
    }
    return _sizes.get(items);
}

/** Sorgunun bütün sözcüklerini taşıyan ve türü tutan ürünler */
export function findProducts(query, items) {
    const wanted = [...new Set(words(query))];
    if (!wanted.length) return [];
    const avoid = OTHER.filter(o => !wanted.includes(o));
    const has = (item, set) => wanted.every(q => prepare(item)._w[set].has(q));
    const wrong = (item) => avoid.some(o => item._w.title.has(o));
    const inTitle = items.filter(item => has(item, 'title') && !wrong(item));
    // Meyve sebzede tür başta da yazar: "Elma Granny Smith Kg". Tezgâhta varsa elmalı ürünlere bakılmaz.
    // "Şeker Lahana" tek başına şekeri meyve sebze yapmaz: o türden paketli ürün çok fazlaysa kural uygulanmaz.
    const ofKind = (item) => wanted.some(q => item._w.category.has(q));
    const fresh = inTitle.filter(item => item.f && (wanted.includes('yer') || !item._w.title.has('yer')));
    if (fresh.length && inTitle.filter(item => !item.f && ofKind(item)).length <= fresh.length * 10) return fresh;
    const isKind = (item) => wanted.some(q => item._w.heads.has(q));
    // "Vanilya Sütü" adlı duş jeli süt değildir: o kategoride süt adlı ürün enderdir
    const named = inTitle.filter(isKind);
    const total = categorySizes(items), hits = {};
    named.forEach(item => { hits[item.c] = (hits[item.c] || 0) + 1; });
    const share = (c) => hits[c] / (total[c] >= 30 ? total[c] : named.length);     // az ürünlü kategoride oran yanıltır
    const fits = named.filter(item => !item.c || ofKind(item) || share(item.c) >= USUAL);
    if (fits.length) return fits;
    // Adında geçmiyor ama kategorisi tutuyor: "kahve" için "Nescafe Gold"
    const byCategory = items.filter(item => has(item, 'all') && isKind(item) && !wrong(item));
    return byCategory.length ? byCategory : inTitle;
}

/** Elle arama: sözcüklerin baş harfleri yeterlidir, tür aranmaz */
export function searchProducts(query, items) {
    const parts = clean(query).split(/\s+/).filter(Boolean);
    if (!parts.length) return items;
    return items.filter(item => {
        const text = item._s ?? Object.defineProperty(item, '_s', { value: ` ${clean(`${item.t} ${item.c || ''}`)}` })._s;
        return parts.every(p => text.includes(` ${p}`));
    });
}

/** Fiyat servisine sorulacak ad: "2 kg domates (yerli)" → "domates" */
export const searchText = (name) => name.replace(/\([^)]*\)/g, ' ').replace(/\d+(?:[.,]\d+)?\s*(?:kg|gr?|gram|l|lt|litre|ml|cl|adet|tane|paket|kutu|şişe)(?![\p{L}])/giu, ' ').replace(/\s+/g, ' ').trim() || name;

export function unitPrice(name, price) {
    const size = parseSize(name);
    return size?.amount ? { base: size.base, value: price / size.amount } : null;
}

/**
 * Listedeki bir ürün için her marketin en uygun seçeneği, ucuzdan pahalıya.
 * Ambalajlar farklı olduğundan karşılaştırma birim fiyatla yapılır; birimi çoğunluktan farklı olanlar dışarıda kalır.
 */
export function compareStores(query, items) {
    const offers = findProducts(query, items).flatMap(item => Object.entries(item.p).map(([store, price]) => ({ store, price, item, unit: unitPrice(item.t, price) })));
    if (!offers.length) return [];
    const tally = {};
    offers.forEach(o => { const b = o.unit?.base || ''; tally[b] = (tally[b] || 0) + 1; });
    const base = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0];
    const cost = (o) => o.unit ? o.unit.value : o.price;
    // Listede "Süt 1 L" yazıyorsa markette 1 L'lik varken başka boy önerilmez
    const size = parseSize(query);
    const fits = (o) => Boolean(size && o.item._w.size?.base === size.base && o.item._w.size.amount === size.amount);
    const better = (a, b) => fits(a) !== fits(b) ? fits(a) : cost(a) < cost(b);
    const best = new Map();
    offers.filter(o => (o.unit?.base || '') === base).forEach(o => {
        if (!best.has(o.store) || better(o, best.get(o.store))) best.set(o.store, o);
    });
    return [...best.values()].sort((a, b) => cost(a) - cost(b));
}
