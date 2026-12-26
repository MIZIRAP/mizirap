// BİM aktüel broşürleri (yalnızca broşürde olanlar; raf fiyatları marketfiyati.mjs'den gelir)
import { parseSize } from "../../market-match.js";
import { foldText } from "../../utils.js";
import { decode, getText, inBatches } from "./http.mjs";

const SITE = "https://www.bim.com.tr";
const LIST = "/Categories/100/aktuel-urunler.aspx";
const KEEP_DAYS = 14;       // bitiş günü yazmayan broşür bu kadar gösterilir
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const DAY = 86_400_000;
const ymd = (time) => new Date(time).toISOString().slice(0, 10);

/** "26 Aralık-01 Ocak", "01-31 Aralık", "30 Aralık Çarşamba". Yıl yazmadığından bugüne en yakın yıl alınır. */
export function readDates(label, now = Date.now()) {
    const parts = [...label.matchAll(/(\d{1,2})(?:\s+(\p{L}+))?/gu)].map(m => ({ day: Number(m[1]), month: MONTHS.indexOf(m[2]) }));
    if (!parts.length || parts.at(-1).month < 0) return null;
    const last = parts.at(-1);
    const near = ({ day, month }) => {
        const year = new Date(now).getUTCFullYear();
        return [year - 1, year, year + 1].map(y => Date.UTC(y, month < 0 ? last.month : month, day)).sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0];
    };
    return { s: ymd(near(parts[0])), e: parts.length > 1 ? ymd(near(last)) : undefined };
}

const text = (html) => decode((html || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const pick = (html, re) => text(html.match(re)?.[1]);
const money = (value) => Number(value.replace(/[^\d,]/g, "").replace(",", ".")) || 0;

export function readProducts(html) {
    return html.split('class="product col').slice(1).map(card => {
        const brand = pick(card, /<h2 class="subTitle">([\s\S]*?)<\/h2>/);
        const size = pick(card, /<div class="gramajadet">([\s\S]*?)<\/div>/).replace(/^•\s*/, "");
        const name = pick(card, /<h2 class="title">([\s\S]*?)<\/h2>/);
        const whole = pick(card, /<a class="gButton triangle"[\s\S]*?quantify">([\s\S]*?)<\/div>/);
        const cents = pick(card, /<a class="gButton triangle"[\s\S]*?class="number">([\s\S]*?)<\/span>/);
        const path = card.match(/href="(\/aktuel-urunler\/[^"]+)"/)?.[1];
        const p = money(`${whole.replace(/,\s*$/, "")},${cents || "00"}`);
        const o = money(pick(card, /strikethrough"[\s\S]*?quantify">([\s\S]*?)<\/div>/));
        return {
            id: `bim-${card.match(/data-id="(\d+)"/)?.[1] || path}`, t: [foldText(name).startsWith(foldText(brand)) ? "" : brand, name, parseSize(size) && !parseSize(name) ? size : ""].filter(Boolean).join(" "), b: brand, c: "",
            p, o: o > p ? o : undefined, i: card.match(/src="(https:\/\/[^"]+)"/)?.[1], u: path && SITE + path
        };
    }).filter(d => d.p > 0 && d.u);
}

export async function collect() {
    const home = await getText(SITE + LIST);
    const links = new Map([...home.matchAll(/AktuelTarihKey=(\d+)"[^>]*>([\s\S]*?)<\/a>/g)].map(m => [m[1], text(m[2])]).filter(([, label]) => /\d/.test(label)));
    const today = ymd(Date.now()), oldest = ymd(Date.now() - KEEP_DAYS * DAY);
    const brochures = [...links].map(([key, label]) => ({ key, dates: readDates(label) })).filter(({ dates }) => dates && (dates.e ? dates.e >= today : dates.s >= oldest));
    const pages = await inBatches(brochures, 2, ({ key }) => getText(`${SITE}${LIST}?top=1&Bim_AktuelTarihKey=${key}`));
    return { prices: [], deals: pages.flatMap((html, i) => readProducts(html).map(d => ({ ...d, ...brochures[i].dates, k: "BİM Aktüel" }))) };
}
