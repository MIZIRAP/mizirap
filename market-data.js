// Market verisi. Hesaba bir şey yazmaz, yalnızca bellekte tutar. İki kaynağı vardır:
// 1) GitHub Actions'ın (scripts/market) günde iki kez topladığı kampanyalar ve Migros fiyatları,
// 2) marketfiyati.org.tr (TÜBİTAK): dört marketin raf fiyatı, ürün sorulduğunda canlı alınır.
import { db } from "./firebase-config.js";
import { collection, doc, getDoc, getDocs, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { foldText, formatLocalDateYMD } from "./utils.js";
import { compareStores, findProducts, keyOf, prepareMatch, prepareSearch, productKey, searchText } from "./market-match.js";

const BASE = "https://raw.githubusercontent.com/MIZIRAP/mizirap/market-data/";
const FRESH_MS = 30 * 60_000;
export const STORES = { a101: 'A101', bim: 'BİM', migros: 'Migros', sok: 'ŞOK' };

const cache = {};
function load(name) {
    const hit = cache[name];
    if (hit && Date.now() - hit.at < FRESH_MS) return hit.data;
    const data = fetch(`${BASE}${name}.json`).then(res => {
        if (!res.ok) throw new Error(`${name}.json ${res.status}`);
        return res.json();
    });
    const entry = cache[name] = { at: Date.now(), data };
    data.catch(() => { if (cache[name] === entry) delete cache[name]; });
    return data;
}
export const loadPrices = () => load('prices');
const ready = new WeakMap();
/** 15 bin ürünü aramaya hazırlar; ekran açılınca başlar, arama bitmesini bekler */
export function searchReady(items) {
    if (!ready.has(items)) ready.set(items, prepareSearch(items));
    return ready.get(items);
}
const matched = new WeakMap();
const matchReady = (items) => searchReady(items).then(() => {
    if (!matched.has(items)) matched.set(items, prepareMatch(items));
    return matched.get(items);
});
/** Süresi geçmiş kampanyalar gösterilmez */
export const loadDeals = async () => {
    const data = await load('deals');
    const today = formatLocalDateYMD();
    return { ...data, deals: data.deals.filter(d => !d.e || d.e >= today) };
};

export const titleOf = (item) => String(item.title || item.name || '');
export const dealsFor = (query, deals) => findProducts(query, deals);
/** Bugün geçerli kampanyası var mı; ileri tarihli broşürler sayılmaz */
export const isOnSale = (query, deals) => dealsFor(query, deals).some(d => !d.s || d.s <= formatLocalDateYMD());

// ---------- Canlı raf fiyatları ----------
const API = "https://api.marketfiyati.org.tr/api/v2/";
// Fiyatlar şubeye bağlıdır; seçilen yere yakın üçer şubenin en düşüğü alınır. Yer seçilmediyse İstanbul merkezi.
// Kayıt: users/{uid}/settings/market { label, latitude, longitude }; konum yaklaşık (1 km) tutulur
const DEFAULT_PLACE = { label: 'İstanbul (Fatih)', latitude: 41.0082, longitude: 28.9784 };
const NEAR_KM = 5, FAR_KM = 20;
const PLACE_SEARCH = 'https://harita.marketfiyati.org.tr/Service/api/v1/AutoSuggestion/Search?words=';
let place = null, placePromise = null, distance = NEAR_KM;
const placeDoc = (uid) => doc(db, "users", uid, "settings", "market");
const validPlace = (p) => Number.isFinite(p?.latitude) && Number.isFinite(p?.longitude) ? { label: String(p.label || 'Seçtiğin yer').slice(0, 80), latitude: p.latitude, longitude: p.longitude } : null;
/** Fiyatların alındığı yer: { label, latitude, longitude, chosen } */
export function loadPlace(uid = localStorage.getItem('uid')) {
    placePromise ||= getDoc(placeDoc(uid)).then(s => validPlace(s.data())).then(p => place = p ? { ...p, chosen: true } : DEFAULT_PLACE);
    placePromise.catch(() => { placePromise = null; });
    return placePromise;
}
export const placeKey = (uid) => loadPlace(uid).then(p => `${p.latitude},${p.longitude}`);
/** Yeri değiştirir; null varsayılana döner. Eski yerin fiyatları bellekten silinir. */
export async function savePlace(uid, next) {
    const round = (n) => Math.round(n * 100) / 100;
    const p = next && validPlace(next);
    if (next && !p) throw new Error('Konum geçersiz.');
    await setDoc(placeDoc(uid), p ? { label: p.label, latitude: round(p.latitude), longitude: round(p.longitude) } : { label: null, latitude: null, longitude: null });
    placePromise = depots = null;
    [live, offers, shelves].forEach(m => m.clear());
    return loadPlace(uid);
}
/** Semt, mahalle ya da ilçe adı arar: [{ label, latitude, longitude }] */
export async function searchPlaces(words) {
    const res = await fetch(PLACE_SEARCH + encodeURIComponent(words.trim()), { signal: AbortSignal.timeout(12_000) });
    if (!res.ok) throw new Error(`places ${res.status}`);
    const rows = ((await res.json()) || []).map(x => ({ area: [x[5], x[6]].filter(Boolean).join(', '), label: [x[4], x[5], x[6]].filter(Boolean).join(', '), latitude: Number(x[8]), longitude: Number(x[7]) }))
        .filter(r => r.label && r.latitude && r.longitude);
    // Servis sokak adlarında da arar: "Kadıköy" için Sancaktepe'deki "Eski Kadıköy Yolu" gelir. Adında geçenler yeterlidir.
    const asked = foldText(words).split(/[\s,]+/).filter(Boolean);
    const carries = (text) => asked.every(w => foldText(text).split(/[\s,]+/).some(t => t.startsWith(w)));
    const named = rows.filter(r => carries(r.label));
    // İlçe adı yazıldıysa ilçenin kendisi tek seçenek olarak başta durur (bulunan noktaların ortası)
    const middle = (list, key) => list.map(r => r[key]).sort((a, b) => a - b)[Math.floor(list.length / 2)];
    const areas = [...new Set(named.filter(r => carries(r.area)).map(r => r.area))].map(area => {
        const inside = rows.filter(r => r.area === area);
        return { label: area, latitude: middle(inside, 'latitude'), longitude: middle(inside, 'longitude') };
    });
    const list = named.length ? [...areas, ...named] : rows;
    return [...new Map(list.map(({ label, latitude, longitude }) => [label, { label, latitude, longitude }])).values()].slice(0, 12);
}
const here = () => ({ latitude: (place || DEFAULT_PLACE).latitude, longitude: (place || DEFAULT_PLACE).longitude, distance });
const DEPOTS_PER_STORE = 3;
const PAGE_SIZE = 25;       // sunucu daha fazlasını vermiyor
const PAGES = 3;
const AT_ONCE = 3;
const live = new Map();     // sorgu -> { at, items: Promise }
const offers = new Map();   // liste adı -> { at, list }
let depots = null;

const post = async (path, body) => {
    const res = await fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(12_000) });
    if (!res.ok) throw new Error(`${path} ${res.status}`);
    return res.json();
};
function loadDepots() {
    const near = (km) => { distance = km; return post('nearest', here()); };
    const missing = (all) => Object.keys(STORES).some(s => !all.some(d => d.marketName === s));
    depots ||= loadPlace().catch(() => DEFAULT_PLACE).then(() => near(NEAR_KM)).then(all => missing(all) ? near(FAR_KM) : all).then(all => {
        const ids = Object.keys(STORES).flatMap(s => all.filter(d => d.marketName === s).slice(0, DEPOTS_PER_STORE).map(d => d.id));
        if (!ids.length) throw new Error('Yakında market şubesi yok');
        return ids;
    });
    depots.catch(() => { depots = null; });
    return depots;
}

// Migros ürün sayfasının adresi ürün numarasının onaltılık yazımıdır; ad kısmı ne olursa olsun açılır
const PAGES_OF = {
    migros: (id) => `https://www.migros.com.tr/urun-p-${Number(id).toString(16)}`,
    sok: (path) => `https://www.sokmarket.com.tr/${path}`,
    bim: (path) => `https://www.bim.com.tr/${path}`
};
const SEARCH_OF = {
    migros: 'https://www.migros.com.tr/arama?q=',
    sok: 'https://www.sokmarket.com.tr/arama?q=',
    a101: 'https://www.a101.com.tr/arama?kurumsal=1&k='
};
/** Ürünün marketteki sayfası; bilinmiyorsa marketin araması (tam adla aranınca ürün ilk sırada çıkar). BİM'in raf ürünleri sitesinde yoktur: null */
export function storeUrl(store, item) {
    const page = item.u?.[store];
    if (page) return PAGES_OF[store](page);
    return SEARCH_OF[store] ? SEARCH_OF[store] + encodeURIComponent(item.t) : null;
}

function toItem(x) {
    const p = {};
    x.productDepotInfoList.forEach(o => { if (STORES[o.marketAdi] && o.price > 0) p[o.marketAdi] = Math.min(o.price, p[o.marketAdi] ?? Infinity); });
    const sku = p.migros && x.imageUrl?.match(/\/migros(?:images)?\/(\d{6,8})\./)?.[1];
    return { ...(sku && { u: { migros: Number(sku) } }), t: x.title.trim(), b: x.brand || '', c: x.main_category || '', f: x.menu_category === 'Meyve ve Sebze' ? 1 : undefined, i: x.imageUrl, p };
}

const readItems = (r) => (r.content || []).map(toItem).filter(i => Object.keys(i.p).length);

/** Dört marketin canlı fiyatları. Servise ulaşılamazsa hata verir. */
export function liveProducts(query) {
    const key = searchText(query).toLocaleLowerCase('tr-TR');
    const hit = live.get(key);
    if (hit && Date.now() - hit.at < FRESH_MS) return hit.items;
    const items = loadDepots().then(async ids => {
        const page = (n) => post('search', { keywords: key, pages: n, size: PAGE_SIZE, depots: ids, ...here() });
        const first = await page(0);
        const more = Math.min(PAGES, Math.ceil((first.numberOfFound || 0) / PAGE_SIZE)) - 1;
        const rest = await Promise.all(Array.from({ length: Math.max(0, more) }, (_, i) => page(i + 1)));
        return [first, ...rest].flatMap(readItems);
    });
    live.set(key, { at: Date.now(), items });
    items.catch(() => live.delete(key));
    return items;
}

// ---------- Kategoriler ----------
let categories = null;
/** [{ name, parts: [alt kategori] }] */
export function loadCategories() {
    categories ||= fetch('https://api.marketfiyati.org.tr/api/v1/info/categories', { signal: AbortSignal.timeout(12_000) })
        .then(res => { if (!res.ok) throw new Error(`categories ${res.status}`); return res.json(); })
        .then(d => d.content.map(c => ({ name: c.name, parts: c.subcategories })));
    categories.catch(() => { categories = null; });
    return categories;
}

const shelves = new Map();  // alt kategori -> { at, items, page, done, loading }
/** Alt kategorinin şu ana kadar yüklenen ürünleri: { items, done } */
export function shelfOf(part) {
    let s = shelves.get(part);
    if (!s || Date.now() - s.at > FRESH_MS) shelves.set(part, s = { at: Date.now(), items: [], page: 0, done: false, loading: null });
    return s;
}
/** Sıradaki sayfayı ekler. Aynı anda iki kez çağrılırsa tek istek gider. */
export function loadShelf(part) {
    const s = shelfOf(part);
    if (s.done) return Promise.resolve(s);
    s.loading ||= loadDepots()
        .then(ids => post('searchByCategories', { menuCategory: false, keywords: part, pages: s.page, size: PAGE_SIZE, depots: ids, ...here() }))
        .then(r => {
            s.page++;
            s.done = s.page * PAGE_SIZE >= (r.numberOfFound || 0);
            // Birden çok markette satılanlar önce gelir; yüklenmiş satırların yeri değişmez
            s.items.push(...readItems(r).sort((a, b) => Object.keys(b.p).length - Object.keys(a.p).length));
            return s;
        }).finally(() => { s.loading = null; });
    return s.loading;
}

// A101 fırsatları için taranan kategoriler
export const SCAN_PAGES = 8;
export const SCAN = ['Kahve', 'Peynir', 'Çamaşır Temizlik Ürünleri', 'Çikolata', 'Çay ve Bitki Çayları', 'Yoğurt', 'Bisküvi ve Kraker', 'Saç Bakım', 'Kahvaltılık Gevrek Bar ve Granola', 'Sıvı Yağlar',
    'Bulaşık Temizlik Ürünleri', 'Tıraş Ürünleri', 'Süt', 'Bakliyat', 'Tuvalet Kağıtları', 'Kek', 'Cilt Bakımı', 'Gazlı İçecekler', 'Şarküteri', 'Mantı Makarna ve Erişte', 'Ağız Bakım', 'Kuruyemiş ve Kuru Meyve', 'Meyve', 'Sebze'];
const CHEAPER = 0.9;        // en az %10 ucuz olan fırsat sayılır
/** Marketin öbürlerinden belirgin ucuz sattığı ürünler: [{ item, price, other, store }] */
export const bargainsOf = (store, items) => items.flatMap(item => {
    const rivals = Object.entries(item.p).filter(([s]) => s !== store).sort((a, b) => a[1] - b[1]);
    return item.p[store] && rivals.length && item.p[store] <= rivals[0][1] * CHEAPER ? [{ item, price: item.p[store], store: rivals[0][0], other: rivals[0][1] }] : [];
});

/** Toplanmış fiyatlarla canlı olanlar tek listede; aynı ürün tek satır olur */
export function mergeItems(stored, fresh) {
    if (!fresh.length) return stored;
    const rows = new Map(fresh.map(i => [productKey(i.t, i.b), { ...i, p: { ...i.p } }]));
    const rest = stored.filter(i => {
        const row = rows.get(keyOf(i));
        if (!row) return true;
        if (i.u) row.u = { ...row.u, ...i.u };
        Object.entries(i.p).forEach(([s, price]) => { row.p[s] = Math.min(price, row.p[s] ?? Infinity); });
        return false;
    });
    return [...rows.values(), ...rest];
}

/** Listedeki adın market teklifleri: hazırsa sonuç, değilse undefined */
export const offersFor = (name) => offers.get(name)?.list;

/** Adların tekliflerini getirir; her üç üründe bir `onStep` çağrılır. Canlı servis yanıt vermezse toplanmış fiyatlar kullanılır. */
export async function fetchOffers(names, onStep = () => {}) {
    const waiting = names.filter(n => !(Date.now() - offers.get(n)?.at < FRESH_MS));
    if (!waiting.length) return;
    const { items } = await loadPrices();
    await matchReady(items);
    for (let i = 0; i < waiting.length; i += AT_ONCE) {
        await Promise.all(waiting.slice(i, i + AT_ONCE).map(async name => {
            const fresh = await liveProducts(name).catch(err => { console.warn('Canlı fiyat alınamadı:', err); return null; });
            // Canlı yanıt gelmediyse bir dakika sonra yeniden sorulur
            offers.set(name, { at: fresh ? Date.now() : Date.now() - FRESH_MS + 60_000, live: Boolean(fresh), list: compareStores(name, mergeItems(items, fresh || [])) });
        }));
        onStep();
    }
}
export const isLive = (name) => Boolean(offers.get(name)?.live);

const BOX_MS = 6 * 3600_000;
/** Ana ekran kutusu: listedeki kaç ürün kampanyada */
export async function updateMarketBox(uid) {
    const el = document.getElementById('dashboard-market-sub');
    if (!el || !uid) return;
    const snap = await getDocs(collection(db, "users", uid, "shoppingList"));
    const names = snap.docs.map(d => d.data()).filter(i => !i.done).map(titleOf);
    // Kampanya dosyası büyüktür; liste aynıysa her açılışta yeniden indirilmez
    const key = `miz_market_box_${uid}`, sign = names.join('|');
    const show = (text) => { if (localStorage.getItem('uid') === uid) el.textContent = text; };
    let old = null;
    try { old = JSON.parse(localStorage.getItem(key)); } catch {}
    if (old?.sign === sign && old.day === formatLocalDateYMD() && Date.now() - old.at < BOX_MS) {
        show(old.text);
        return names;
    }
    const { deals } = await loadDeals();
    if (names.length) await prepareMatch(deals);
    const onSale = names.filter(name => isOnSale(name, deals));
    const text = onSale.length
        ? `Listendeki ${onSale.length === 1 ? onSale[0] : `${onSale.length} ürün`} kampanyada`
        : `${deals.length.toLocaleString('tr-TR')} kampanyalı ürün`;
    show(text);
    try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), day: formatLocalDateYMD(), sign, text })); } catch {}
    return names;
}
