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

// Bir ürün adı anahtar, arama ve eşleştirme için üst üste çözülür; son sonuç akılda tutulur
function rememberLast(fn) {
    let key = null, value = null;
    return (text) => { if (text !== key) { value = fn(text); key = text; } return value; };
}
const clean = rememberLast((text) => foldText(text).replace(/[’`´]/g, "'"));
const number = (text) => Number(String(text).replace(',', '.'));

/** Addaki ambalaj miktarı: { base: 'kg' | 'L' | 'adet', amount } ya da null */
export const parseSize = rememberLast((name) => {
    const text = clean(name);
    // "30'lu (53-63 G)": ambalaj 30 adettir, ayraç içi yalnızca başka ölçü yoksa kullanılır
    const outside = text.replace(/\([^)]*\)/g, ' ');
    return readSize(outside) || (outside !== text ? readSize(text) : null);
});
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
const stems = new Map();
function stem(word) {
    if (!stems.has(word)) stems.set(word, findStem(word));
    return stems.get(word);
}
function findStem(word) {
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

/** Dönen dizi paylaşılır, değiştirilmez */
export const words = rememberLast((text) => {
    return clean(text).replace(/\([^)]*\)/g, ' ').replace(SIZES, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
        .filter(w => w && !/^\d+$/.test(w) && !NOISE.has(w)).map(stem);
});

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

// ---------- Elle arama ----------
// "Yağ" ile "yağı", "su" ile "suyu" aynı sözcük sayılır
const SHORT = { suy: 'su', suyu: 'su', unu: 'un', eti: 'et', cayi: 'cay', bali: 'bal' };
const norm = (w) => SHORT[w] || soften(w);
// Aranmadığı hâlde adda geçerse ürünü sade olanın arkasına atar
const FLAVOUR = /(aroma|kakao|cikolata|cilek|muz|meyve|vanilya|karamel|orman)l[iu]$/;

function look(item) {
    if (item._q) return item._q;
    const list = words(item.t).map(norm);
    const value = { list, set: new Set(list), head: list.at(-1), text: ` ${clean(item.t)}`, shelf: new Set(words(item.c || '').map(norm)), size: parseSize(item.t), flavour: clean(item.t).split(/\s+/).some(w => FLAVOUR.test(w)) };
    Object.defineProperty(item, '_q', { value });
    return value;
}

async function inSlices(items, work, slice = 8) {
    for (let i = 0; i < items.length;) {
        const end = performance.now() + slice;
        while (i < items.length && performance.now() < end) work(items[i++]);
        await new Promise(done => setTimeout(done));
    }
}
/** Ürünleri aramaya önden, ekranı kilitlemeden hazırlar */
export const prepareSearch = (items) => inSlices(items, item => { keyOf(item); look(item); });
/** Aynısı findProducts için */
export const prepareMatch = (items) => inSlices(items, prepare);
/** Toplanmış ürünün anahtarı, bir kez hesaplanır */
export const keyOf = (item) => item._k ?? Object.defineProperty(item, '_k', { value: productKey(item.t) })._k;

/**
 * Elle arama. Önce aranan ürünün kendisi, sonra adında geçenler gelir. Rafı uyup adında geçmeyenler ayrı döner:
 * raf adları birleşiktir, "Mantı Makarna ve Erişte" rafındaki her ürün mantı değildir.
 * @returns {{ main: object[], shelf: object[], score: Map<object, number> }}
 */
export function searchProducts(query, items) {
    const parts = clean(query).replace(/[^a-z0-9%.,]+/g, ' ').trim().split(' ').filter(Boolean);
    const score = new Map();
    if (!parts.length) return { main: items, shelf: [], score };
    const wanted = words(query).map(norm), size = parseSize(query), numbered = parts.some(p => /\d/.test(p));     // "7 up"
    if (!wanted.length) return { main: items.filter(i => parts.every(p => look(i).text.includes(` ${p}`))), shelf: [], score };   // "%100" gibi
    // Ayrı bir ürünü anlatan sözcükler, raflardan öğrenilir: makarna, sos, çorba, cips...
    const kinds = new Set(items.flatMap(i => [...look(i).shelf]));
    // Tam sözcük, "zeytinyağı" içindeki "yağ" gibi birleşik ya da yazmayı bitirmemiş kullanıcı için baş harfler
    const fit = (q, l) => l.set.has(q) ? 3 : q.length > 2 && l.list.some(w => w.length > q.length && w.endsWith(q)) && l.shelf.has(q) ? 2 : l.text.includes(` ${q}`) || l.list.some(w => w.startsWith(q)) ? 1 : 0;
    const main = [], loose = [], shelf = [];
    for (const item of items) {
        const l = look(item), fits = wanted.map(q => fit(q, l)), least = Math.min(...fits);
        if (!least) {
            if (wanted.every((q, i) => fits[i] || [...l.shelf].some(w => q.length > 2 ? w.startsWith(q) : w === q))) shelf.push(item);
            continue;
        }
        const whole = least > 1;
        const isHead = wanted.some(q => whole ? l.head === q || (q.length > 2 && l.head?.endsWith(q)) : l.head?.startsWith(q));
        const onShelf = wanted.some(q => whole ? l.shelf.has(q) : [...l.shelf].some(w => w.startsWith(q)));
        // Rafın tek adı buysa ("Su") birleşik raflardan ("Limon Suyu") öndedir
        score.set(item, (item.f && !l.shelf.has('su') ? 4 : 0) + (isHead ? 3 : kinds.has(l.head) ? -2 : 0) + (onShelf ? 2 : 0) + (onShelf && l.shelf.size === 1 ? 1 : 0)
            + (size && l.size?.base === size.base && l.size.amount === size.amount ? 3 : 0) + (numbered && parts.every(p => l.text.includes(` ${p}`)) ? 3 : 0) - (l.flavour ? 1 : 0));
        (whole ? main : loose).push(item);
    }
    const rank = (a, b) => score.get(b) - score.get(a);
    // Yalnızca baş harfi tutanlar ("mantı" için "mantar"), yeterince tam eşleşen varken gösterilmez
    return main.length ? { main: main.sort(rank), shelf: [...(main.length < 3 ? loose.sort(rank) : []), ...shelf], score } : { main: loose.sort(rank), shelf, score };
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
