// Migros Sanal Market: bütün ürünler ve Migroskop kampanyası
import { getJson, inBatches } from "./http.mjs";

const BASE = "https://www.migros.com.tr/rest/";
const MIGROSKOP = "migroskop-urunleri-dt-3";
// Gıda, temizlik ve günlük ihtiyaç dışındaki bölümler fiyat karşılaştırmasına girmez
const SKIP = /elektronik|kitap|cicek|kesfet|ekstra|gurmepack|-p?[dt]tt?-\d+$/;

const page = (screen, n) => getJson(`${BASE}search/screens/${screen}?sayfa=${n}`).then(r => r.data.searchInfo);

async function screenProducts(screen) {
    const first = await page(screen, 1);
    const rest = await inBatches(Array.from({ length: Math.max(0, first.pageCount - 1) }, (_, i) => i + 2), 4, n => page(screen, n));
    return [first, ...rest].flatMap(p => p.storeProductInfos);
}

const usable = (p) => p.status === "IN_SALE" && p.shownPrice > 0;
const common = (p) => ({ t: p.name.trim(), b: p.brand?.name || "", c: p.category?.name || "", f: isFresh(p) ? 1 : undefined });
const isFresh = (p) => p.categoryAscendants?.some(c => c.prettyName.startsWith("meyve-sebze"));

export async function collect() {
    const tree = (await getJson(`${BASE}categories`)).data;
    const screens = tree.map(c => c.data.prettyName).filter(name => !SKIP.test(name));
    const seen = new Map();
    for (const screen of screens) for (const p of await screenProducts(screen)) if (usable(p)) seen.set(p.id, p);
    const deals = (await screenProducts(MIGROSKOP)).filter(usable);
    return {
        prices: [...seen.values()].map(p => ({ ...common(p), p: p.shownPrice / 100, u: Number(p.sku) })),
        deals: [...new Map(deals.map(p => [p.id, p])).values()].map(p => ({
            ...common(p), id: `migros-${p.sku}`, p: p.shownPrice / 100, o: p.regularPrice > p.shownPrice ? p.regularPrice / 100 : undefined,
            i: p.images?.[0]?.urls?.PRODUCT_LIST, u: `https://www.migros.com.tr/${p.prettyName}`, k: "Migroskop", n: p.crmDiscountTags?.[0]?.tag
        }))
    };
}
