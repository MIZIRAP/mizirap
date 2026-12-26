// Market fiyatlarını ve kampanyalarını toplar, uygulamanın okuduğu iki dosyayı yazar: deals.json ve prices.json.
// Çalıştırma: node scripts/market/collect.mjs <çıktı klasörü> [eski verinin klasörü]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { productKey } from "../../market-match.js";
import * as migros from "./migros.mjs";

const SOURCES = { migros };
const [outDir, oldDir] = process.argv.slice(2);
if (!outDir) throw new Error("Çıktı klasörü verilmedi");

const readOld = (name) => readFile(path.join(oldDir || outDir, name), "utf8").then(JSON.parse).catch(() => null);
const now = new Date().toISOString();
const oldDeals = await readOld("deals.json"), oldPrices = await readOld("prices.json");

const deals = [], prices = new Map(), stores = {};
const addPrice = (key, info, store, price) => {
    const row = prices.get(key) || { ...info, p: {} };
    row.p[store] = Math.min(price, row.p[store] ?? Infinity);
    prices.set(key, row);
};

for (const [store, source] of Object.entries(SOURCES)) {
    try {
        const found = await source.collect();
        if (!found.deals.length && !found.prices.length) throw new Error("hiç ürün gelmedi");
        found.deals.forEach(d => deals.push({ ...d, m: store }));
        // Yalnızca broşürde olan ürünler de karşılaştırmaya girer; henüz başlamamış kampanyalar girmez
        found.deals.filter(d => !d.s || d.s <= now.slice(0, 10)).forEach(({ t, b, c, f, p }) => addPrice(productKey(t, b), { t, c, f }, store, p));
        found.prices.forEach(({ t, b, c, f, p }) => addPrice(productKey(t, b), { t, c, f }, store, p));
        stores[store] = { ok: true, at: now, deals: found.deals.length, prices: found.prices.length };
    } catch (err) {
        // Kaynak yanıt vermezse o marketin son bilinen verisi kalır, uygulama tarihini gösterir
        console.error(`${store} alınamadı:`, err.message);
        const last = oldDeals?.stores?.[store];
        oldDeals?.deals.filter(d => d.m === store).forEach(d => deals.push(d));
        oldPrices?.items.filter(i => i.p[store]).forEach(({ p, ...info }) => addPrice(productKey(info.t), info, store, p[store]));
        stores[store] = { ok: false, at: last?.at || null, deals: 0, prices: 0 };
    }
}

if (!Object.values(stores).some(s => s.ok)) throw new Error("Hiçbir marketten veri alınamadı, eski dosyalar korunuyor");
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "deals.json"), JSON.stringify({ at: now, stores, deals }));
await writeFile(path.join(outDir, "prices.json"), JSON.stringify({ at: now, stores, items: [...prices.values()] }));
console.log(stores, `${deals.length} kampanya, ${prices.size} ürün`);
