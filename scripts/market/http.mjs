const UA = "Mozilla/5.0 (compatible; market-fiyat-toplayici/1.0)";
const wait = (ms) => new Promise(r => setTimeout(r, ms));

export async function getText(url, options = {}) {
    for (let attempt = 1; ; attempt++) {
        try {
            const res = await fetch(url, { ...options, headers: { "user-agent": UA, "accept-language": "tr-TR,tr", ...options.headers }, signal: AbortSignal.timeout(25_000) });
            if (!res.ok) throw Object.assign(new Error(`${res.status} ${url}`), { status: res.status });
            return await res.text();
        } catch (err) {
            // 403/404 yinelenince düzelmez
            if (attempt === 3 || (err.status >= 400 && err.status < 500 && err.status !== 429)) throw err;
            await wait(1500 * attempt);
        }
    }
}
export const getJson = async (url, options) => JSON.parse(await getText(url, options));

/** Siteyi yormamak için işleri aynı anda en çok `size` tane, aralarında kısa boşlukla çalıştırır */
export async function inBatches(list, size, run) {
    const out = [];
    for (let i = 0; i < list.length; i += size) {
        out.push(...await Promise.all(list.slice(i, i + size).map(run)));
        await wait(150);
    }
    return out;
}

const ENTITIES = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
export const decode = (html) => html.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) =>
    dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : ENTITIES[name.toLowerCase()] ?? all);
