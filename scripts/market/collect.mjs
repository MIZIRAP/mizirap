// Market fiyatlarını ve kampanyalarını toplar, uygulamanın okuduğu iki dosyayı yazar: deals.json ve prices.json.
// Çalıştırma: node scripts/market/collect.mjs <çıktı klasörü> [önceki verinin klasörü]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { productKey } from "../../market-match.js";
import * as bim from "./bim.mjs";
import * as marketfiyati from "./marketfiyati.mjs";
import * as migros from "./migros.mjs";
import * as sok from "./sok.mjs";

const ALL = ["a101", "bim", "migros", "sok"];
// deals / prices: kaynağın hangi marketlerin neyini verdiği. İlk sıradaki kaynağın ürün adları kullanılır.
const SOURCES = [
    { name: "marketfiyati", run: marketfiyati.collect, prices: ALL, deals: [] },
    { name: "migros", run: migros.collect, prices: ["migros"], deals: ["migros"] },
    { name: "bim", run: bim.collect, prices: [], deals: ["bim"] },
    { name: "sok", run: sok.collect, prices: [], deals: ["sok"] }
];
const DROP = 0.95;          // A101: en az %5 düşen fiyat kampanya sayılır
const DROP_DAYS = 14;

const [outDir, oldDir = process.argv[2]] = process.argv.slice(2);
if (!outDir) throw new Error("Çıktı klasörü verilmedi");
const readOld = (name) => readFile(path.join(oldDir, name), "utf8").then(JSON.parse).catch(() => null);
const now = new Date().toISOString(), today = now.slice(0, 10);
const oldDeals = await readOld("deals.json"), oldPrices = await readOld("prices.json");

const deals = [], prices = new Map(), byGroup = new Map();
const failed = { deals: new Set(), prices: new Set() };

// g: kaynağın kendi ürün kimliği. Aynı kimlik ya da aynı marka+ad+ölçü tek satırda birleşir.
function addPrice({ t, b, c, f, g }, store, price) {
    const key = productKey(t, b);
    const row = (g && byGroup.get(g)) || prices.get(key) || { t, c, f, p: {} };
    if (g) byGroup.set(g, row);
    if (!prices.has(key)) prices.set(key, row);
    row.p[store] = Math.min(price, row.p[store] ?? Infinity);
}

const results = await Promise.all(SOURCES.map(async source => {
    try {
        const found = await source.run();
        if (!found.deals.length && !found.prices.length) throw new Error("hiç ürün gelmedi");
        console.log(`${source.name}: ${found.deals.length} kampanya, ${found.prices.length} fiyat`);
        return found;
    } catch (err) {
        console.error(`::warning::${source.name} alınamadı: ${err.message}${err.cause ? ` (${err.cause.code || err.cause.message})` : ""}`);
        source.deals.forEach(s => failed.deals.add(s));
        source.prices.forEach(s => failed.prices.add(s));
        return null;
    }
}));
if (!results.some(Boolean)) throw new Error("Hiçbir kaynaktan veri alınamadı, eski dosyalar korunuyor");

results.forEach((found, i) => {
    if (!found) return;
    found.prices.forEach(x => addPrice(x, x.m || SOURCES[i].name, x.p));
    found.deals.forEach(d => {
        deals.push({ ...d, m: SOURCES[i].name });
        // Yalnızca broşürde olan ürünler de karşılaştırmaya girer; henüz başlamamış kampanyalar girmez
        if (!d.s || d.s <= today) addPrice(d, SOURCES[i].name, d.p);
    });
});
// Yanıt vermeyen kaynağın son bilinen verisi kalır, uygulama tarihini gösterir
oldDeals?.deals.filter(d => failed.deals.has(d.m)).forEach(d => deals.push(d));
oldPrices?.items.forEach(({ p, ...info }) => Object.keys(p).filter(s => failed.prices.has(s)).forEach(s => {
    const row = prices.get(productKey(info.t));
    if (!row?.p[s]) addPrice(info, s, p[s]);
}));

// A101 kampanya listesi otomatik okunamıyor; bunun yerine fiyatı düşen ürünler bulunur
if (!failed.prices.has("a101")) {
    const before = new Map((oldPrices?.items || []).filter(i => i.p.a101).map(i => [i.t, i.p.a101]));
    const running = new Map((oldDeals?.deals || []).filter(d => d.m === "a101").map(d => [d.t, d]));
    const oldest = new Date(Date.now() - DROP_DAYS * 86_400_000).toISOString().slice(0, 10);
    for (const row of new Set(prices.values())) {
        const price = row.p.a101, last = running.get(row.t);
        if (!price) continue;
        if (price <= before.get(row.t) * DROP) deals.push({ id: `a101-${productKey(row.t)}`, t: row.t, b: "", c: row.c, f: row.f, m: "a101", p: price, o: before.get(row.t), s: today, k: "Fiyatı düştü" });
        else if (last && last.s >= oldest && price <= last.o * DROP) deals.push({ ...last, p: price });
    }
} else oldDeals?.deals.filter(d => d.m === "a101").forEach(d => deals.push(d));

const items = [...new Set(prices.values())];
const stores = Object.fromEntries(ALL.map(s => {
    const ok = !failed.deals.has(s) && !failed.prices.has(s);
    return [s, { ok, at: ok ? now : oldDeals?.stores?.[s]?.at || null, deals: deals.filter(d => d.m === s).length, prices: items.filter(i => i.p[s]).length }];
}));
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "deals.json"), JSON.stringify({ at: now, stores, deals }));
await writeFile(path.join(outDir, "prices.json"), JSON.stringify({ at: now, stores, items }));
console.log(stores, `${items.length} ürün, ${items.filter(i => Object.keys(i.p).length > 1).length} tanesi birden çok markette`);
