// marketfiyati.org.tr (TÜBİTAK): aynı ürünün A101, BİM, Migros ve ŞOK fiyatları tek kayıtta gelir.
// Fiyatlar şubelere göre verildiği için İstanbul'da birbirine yakın üçer şubenin en düşüğü alınır.
import { getJson, inBatches } from "./http.mjs";

const BASE = "https://api.marketfiyati.org.tr/api/";
const PLACE = { latitude: 41.0082, longitude: 28.9784, distance: 5 };
const STORES = ["a101", "bim", "migros", "sok"];
const DEPOTS_PER_STORE = 3;
const SIZE = 25;            // sunucu daha fazlasını vermiyor
const FRESH = "Meyve ve Sebze";

const post = (path, body) => getJson(BASE + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export async function collect() {
    const near = await post("v2/nearest", PLACE);
    const depots = STORES.flatMap(store => near.filter(d => d.marketName === store).slice(0, DEPOTS_PER_STORE).map(d => d.id));
    const categories = (await getJson(`${BASE}v1/info/categories`)).content.map(c => c.name);
    const page = (keywords, pages) => post("v2/searchByCategories", { menuCategory: true, keywords, pages, size: SIZE, depots, ...PLACE });
    const first = await inBatches(categories, 3, name => page(name, 0));
    const jobs = categories.flatMap((name, i) => Array.from({ length: Math.max(0, Math.ceil(first[i].numberOfFound / SIZE) - 1) }, (_, n) => [name, n + 1]));
    const rest = await inBatches(jobs, 5, ([name, n]) => page(name, n));

    const products = new Map([...first, ...rest].flatMap(r => r.content).map(x => [x.id, x]));
    return {
        deals: [],
        prices: [...products.values()].flatMap(x => x.productDepotInfoList.filter(o => STORES.includes(o.marketAdi) && o.price > 0).map(o => ({
            t: x.title.trim(), b: x.brand || "", c: x.main_category || "", f: x.menu_category === FRESH ? 1 : undefined, m: o.marketAdi, p: o.price, g: x.id
        })))
    };
}
