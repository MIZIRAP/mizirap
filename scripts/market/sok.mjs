// ŞOK "Haftanın Fırsatları" (raf fiyatları marketfiyati.mjs'den gelir)
import { getText, inBatches } from "./http.mjs";

const SITE = "https://www.sokmarket.com.tr/";
const PAGE = `${SITE}indirimli-urunler-cms-pl1`;

// Sayfanın verisi Next.js'in <script> parçalarında, kaçışlı metin olarak durur
const payload = (html) => [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map(m => JSON.parse(m[1])).join("");

function readArray(text, key) {
    const from = text.indexOf(`"${key}":[`);
    if (from < 0) return [];
    let depth = 0, quoted = false;
    for (let i = text.indexOf("[", from); i < text.length; i++) {
        const ch = text[i];
        if (quoted) { if (ch === "\\") i++; else if (ch === '"') quoted = false; }
        else if (ch === '"') quoted = true;
        else if (ch === "[") depth++;
        else if (ch === "]" && --depth === 0) return JSON.parse(text.slice(text.indexOf("[", from), i + 1));
    }
    return [];
}

export function readPage(html) {
    const text = payload(html);
    const pages = Number(text.match(/"totalPages":(\d+)/)?.[1]) || 1;
    const deals = readArray(text, "results").filter(r => r.hasStock && r.prices?.discounted?.value > 0).map(({ product, prices, sku }) => {
        const image = product.images?.[0];
        const p = prices.discounted.value, o = prices.original?.value;
        return {
            id: `sok-${product.id}`, t: product.name.trim(), b: product.brand?.name || "", c: sku?.breadCrumbs?.at(-1)?.label || "", f: sku?.breadCrumbs?.some(x => x.code.startsWith("meyve")) ? 1 : undefined, p, o: o > p ? o : undefined,
            i: image && `${image.host}/cdn-cgi/image/width=216,height=216,fit=pad,quality=80,format=webp/${image.path}`, u: SITE + product.path, k: "Haftanın Fırsatları"
        };
    });
    return { pages, deals };
}

export async function collect() {
    const first = readPage(await getText(PAGE));
    const rest = await inBatches(Array.from({ length: first.pages - 1 }, (_, i) => i + 2), 3, async n => readPage(await getText(`${PAGE}?page=${n}`)));
    return { prices: [], deals: [...new Map([first, ...rest].flatMap(p => p.deals).map(d => [d.id, d])).values()] };
}
