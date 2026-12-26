// Market verisi: GitHub Actions'ın (scripts/market) günde iki kez topladığı kampanyalar ve fiyatlar. Hesaba bir şey yazmaz.
import { db } from "./firebase-config.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { formatLocalDateYMD } from "./utils.js";
import { findProducts } from "./market-match.js";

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

/** Ana ekran kutusu: listedeki kaç ürün kampanyada */
export async function updateMarketBox(uid) {
    const el = document.getElementById('dashboard-market-sub');
    if (!el || !uid) return;
    const [{ deals }, snap] = await Promise.all([loadDeals(), getDocs(collection(db, "users", uid, "shoppingList"))]);
    if (localStorage.getItem('uid') !== uid) return;
    const names = snap.docs.map(d => d.data()).filter(i => !i.done).map(titleOf);
    const onSale = names.filter(name => isOnSale(name, deals));
    el.textContent = onSale.length
        ? `Listendeki ${onSale.length === 1 ? onSale[0] : `${onSale.length} ürün`} kampanyada`
        : `${deals.length.toLocaleString('tr-TR')} kampanyalı ürün`;
}
