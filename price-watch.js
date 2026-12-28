// Fiyat takibi: alışveriş listesindeki ürünlerin en uygun canlı fiyatına günde bir kez bakar, ucuzlayanı haber verir.
// Kayıt: users/{uid}/settings/priceWatch { day, place, items: { ad: { ref, base } }, drops: [{ name, store, title, price, pct, day }] }
// ref karşılaştırılan fiyattır (birim fiyat, yoksa etiket); fiyat yükselince yükselir, ucuzlama haber verilince iner.
import { db } from "./firebase-config.js";
import { collection, doc, getDoc, getDocs, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { formatLocalDateYMD, formatMoney } from "./utils.js";
import { compareStores } from "./market-match.js";
import { STORES, liveProducts, placeKey, titleOf } from "./market-data.js";

const MAX_NAMES = 20;
const AT_ONCE = 2;
const DROP = 0.95;          // en az %5 ucuzlama haber sayılır
const KEEP_DAYS = 3;
const watchDoc = (uid) => doc(db, "users", uid, "settings", "priceWatch");
let running = null;

const openNames = async (uid) => [...new Set((await getDocs(collection(db, "users", uid, "shoppingList"))).docs.map(d => d.data()).filter(i => !i.done).map(titleOf).filter(Boolean))];
const isFresh = (drop, today) => (new Date(today) - new Date(drop.day)) / 86_400_000 < KEEP_DAYS;

/** Kayıttan bugün gösterilecek ucuzlamalar; listeden çıkan ürün gösterilmez */
export const activeDrops = (data, names, today = formatLocalDateYMD()) => (data?.drops || []).filter(d => isFresh(d, today) && names.includes(d.name)).sort((a, b) => b.pct - a.pct);
export const dropText = (d) => `${d.name} %${d.pct} ucuzladı: ${STORES[d.store] || d.store} ${formatMoney(d.price)}`;

/** Bir ürünün eski kaydı ve bugünkü teklifinden yeni kayıt ve varsa ucuzlama */
export function compareWithRef(old, offer, name, day) {
    const value = offer.unit ? offer.unit.value : offer.price, base = offer.unit?.base || '';
    if (!old || old.base !== base || value > old.ref) return { item: { ref: value, base } };
    if (value > old.ref * DROP) return { item: old };
    return { item: { ref: value, base }, drop: { name, store: offer.store, title: offer.item.t, price: offer.price, pct: Math.round((1 - value / old.ref) * 100), day } };
}

async function look(uid, knownNames = null) {
    const today = formatLocalDateYMD();
    const names = Array.isArray(knownNames) ? [...new Set(knownNames.filter(Boolean))] : await openNames(uid);
    if (!names.length) return { drops: [], fresh: false };
    const [snap, place] = await Promise.all([getDoc(watchDoc(uid)), placeKey(uid)]);
    const data = snap.data() || {};
    const samePlace = data.place === place;
    const wanted = names.slice(0, MAX_NAMES);
    const waiting = samePlace && data.day === today ? wanted.filter(n => !data.items?.[n]) : wanted;
    if (!waiting.length) return { drops: activeDrops(data, names), fresh: false };

    // Listeden çıkan ürünlerin kaydı düşer; konum değiştiyse fiyatlar kıyaslanamaz, baştan başlanır
    const items = Object.fromEntries(Object.entries(samePlace ? data.items || {} : {}).filter(([n]) => names.includes(n)));
    let drops = samePlace ? (data.drops || []).filter(d => isFresh(d, today) && names.includes(d.name)) : [];
    let answered = 0, fresh = false;
    for (let i = 0; i < waiting.length; i += AT_ONCE) {
        await Promise.all(waiting.slice(i, i + AT_ONCE).map(async name => {
            const found = await liveProducts(name).catch(() => null);
            if (!found) return;
            answered++;
            const offer = compareStores(name, found)[0];
            if (!offer) return;
            const { item, drop } = compareWithRef(items[name], offer, name, today);
            items[name] = item;
            if (drop) { drops = [...drops.filter(d => d.name !== name), drop]; fresh = true; }
        }));
    }
    // Servis hiç yanıt vermediyse gün işaretlenmez, sonraki açılışta yeniden denenir
    if (!answered) return { drops: activeDrops(data, names), fresh: false };
    const next = { day: today, place, items, drops };
    await setDoc(watchDoc(uid), next);
    return { drops: activeDrops(next, names), fresh };
}

/** Bugünün fiyatlarına bakar (gün içinde yalnızca yeni eklenen ürünlere): { drops, fresh } */
export function checkPrices(uid, knownNames = null) {
    running ||= look(uid, knownNames).finally(() => { running = null; });
    return running;
}

/** Ana ekran: ucuzlayan varsa Market kutusunda yazar */
export async function showDrops(uid, knownNames = null) {
    const { drops, fresh } = await checkPrices(uid, knownNames);
    if (localStorage.getItem('uid') !== uid || !drops.length) return;
    const el = document.getElementById('dashboard-market-sub');
    if (el) el.textContent = drops.length > 1 ? `${drops[0].name} ve ${drops.length - 1} ürün daha ucuzladı` : dropText(drops[0]);
    if (fresh) document.dispatchEvent(new CustomEvent('mizirap:summaryChanged'));
}
