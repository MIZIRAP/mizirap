// Market fiyatlarını ve kampanyalarını toplar, uygulamanın okuduğu iki dosyayı yazar: deals.json ve prices.json.
// Raf fiyatlarını uygulama marketfiyati.org.tr'den kendisi sorar (market-data.js); o servis GitHub sunucularının bağlantısını kapatıyor.
// Çalıştırma: node scripts/market/collect.mjs <çıktı klasörü> [önceki verinin klasörü]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { productKey } from "../../market-match.js";
import * as bim from "./bim.mjs";
import * as migros from "./migros.mjs";
import * as sok from "./sok.mjs";

const SOURCES = { migros, bim, sok };

const [outDir, oldDir = process.argv[2]] = process.argv.slice(2);
if (!outDir) throw new Error("Çıktı klasörü verilmedi");
const readOld = (name) => readFile(path.join(oldDir, name), "utf8").then(JSON.parse).catch(() => null);
const now = new Date().toISOString(), today = now.slice(0, 10);
const oldDeals = await readOld("deals.json"), oldPrices = await readOld("prices.json");

const deals = [], prices = new Map(), stores = {};
// Aynı marka+ad+ölçü tek satırda birleşir. `link` ürünün sayfasıdır: Migros'ta ürün numarası, öbürlerinde sitedeki yol (storeUrl okur)
function addPrice({ t, b, c, f }, store, price, link) {
    const key = productKey(t, b);
    const row = prices.get(key) || { t, c, f, p: {} };
    if (link && !(row.p[store] <= price)) row.u = { ...row.u, [store]: link };
    row.p[store] = Math.min(price, row.p[store] ?? Infinity);
    prices.set(key, row);
}

const names = Object.keys(SOURCES);
const results = await Promise.all(names.map(async store => {
    try {
        const found = await SOURCES[store].collect();
        if (!found.deals.length) throw new Error("hiç kampanya gelmedi");
        return found;
    } catch (err) {
        console.error(`::warning::${store} alınamadı: ${err.message}${err.cause ? ` (${err.cause.code || err.cause.message})` : ""}`);
        return null;
    }
}));
if (!results.some(Boolean)) throw new Error("Hiçbir marketten veri alınamadı, eski dosyalar korunuyor");

names.forEach((store, i) => {
    const found = results[i];
    if (found) {
        found.prices.forEach(x => addPrice(x, store, x.p, x.u));
        found.deals.forEach(d => {
            deals.push({ ...d, m: store });
            // Yalnızca broşürde olan ürünler de karşılaştırmaya girer; henüz başlamamış kampanyalar girmez
            if (!d.s || d.s <= today) addPrice(d, store, d.p, store === 'migros' ? Number(d.id.split('-')[1]) : d.u?.replace(/^https:\/\/[^/]+\//, ''));
        });
    } else {
        // Yanıt vermeyen marketin son bilinen verisi kalır, uygulama tarihini gösterir
        oldDeals?.deals.filter(d => d.m === store).forEach(d => deals.push(d));
        oldPrices?.items.filter(x => x.p[store]).forEach(({ p, ...info }) => addPrice(info, store, p[store], info.u?.[store]));
    }
    stores[store] = { ok: Boolean(found), at: found ? now : oldDeals?.stores?.[store]?.at || null, deals: deals.filter(d => d.m === store).length };
});

const items = [...prices.values()];
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "deals.json"), JSON.stringify({ at: now, stores, deals }));
await writeFile(path.join(outDir, "prices.json"), JSON.stringify({ at: now, stores, items }));
console.log(stores, `${items.length} ürün`);
