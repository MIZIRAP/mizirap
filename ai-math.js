// Asistanın kafadan yapmaması gereken hesaplar: dört işlem, gün farkı, kilo ve uyku özeti. DOM ve Firestore yok.
import { formatLocalDateYMD, parseLocalDate } from "./utils.js";

/** '(1250*3 + 400) / 2', '1800 * %20', '2^3' -> sayı. Yalnızca sayı ve işlem tanır; kod çalıştırmaz. */
export function evaluate(text) {
    const src = String(text ?? '').replace(/×|x/gi, '*').replace(/÷|:/g, '/').replace(/−/g, '-').replace(/%\s*(\d+(?:[.,]\d+)?)/g, '($1/100)').replace(/(\d),(\d)/g, '$1.$2');
    if (/(?<![\d.])[1-9]\d{0,2}(\.\d{3})+(?![\d.])/.test(src)) throw new Error('Binlik ayırıcı yazma: 1.250 yerine 1250.');
    if (src.length > 300) throw new Error('İşlem çok uzun, parçalara böl.');
    const tokens = src.match(/\d+(?:\.\d+)?|[-+*/^()%]|\S/g) || [];
    let i = 0;
    const fail = () => { throw new Error("İşlem anlaşılmadı. Yalnızca sayı, + - * / ^ % ve parantez kullan; binlik ayırıcı yazma."); };
    const atom = () => {
        const t = tokens[i++];
        let v;
        if (t === '-') return -power();
        if (t === '+') return power();
        if (t === '(') { v = sum(); if (tokens[i++] !== ')') fail(); }
        else if (/^\d/.test(t || '')) v = Number(t);
        else fail();
        while (tokens[i] === '%') { v /= 100; i++; }
        return v;
    };
    const power = () => { const base = atom(); if (tokens[i] !== '^') return base; i++; return base ** power(); };
    const product = () => { let v = power(); while (tokens[i] === '*' || tokens[i] === '/') { const op = tokens[i++], n = power(); if (op === '/' && n === 0) throw new Error('Sıfıra bölünemez.'); v = op === '*' ? v * n : v / n; } return v; };
    const sum = () => { let v = product(); while (tokens[i] === '+' || tokens[i] === '-') { const op = tokens[i++], n = product(); v = op === '+' ? v + n : v - n; } return v; };
    const out = sum();
    if (i < tokens.length || !Number.isFinite(out)) fail();
    return Math.round(out * 1e6) / 1e6;
}

const dayNumber = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
export function daysBetween(from, to) {
    const [a, b] = [from, to].map(s => parseLocalDate(s));
    if (!a || !b || formatLocalDateYMD(a) !== from || formatLocalDateYMD(b) !== to) throw new Error('Tarihler YYYY-MM-DD biçiminde olmalı.');
    return dayNumber(b) - dayNumber(a);
}

const mean = (list) => list.reduce((n, v) => n + v, 0) / list.length;
const one = (n) => Math.round(n * 10) / 10;
/** Tarihe göre sıralı body_logs kayıtlarından hazır özet: değişim, haftalık hız, uyku ortalaması */
export function bodyStats(logs) {
    const out = [], kilos = logs.filter(l => Number(l.weight) > 0), nights = logs.filter(l => Number(l.sleepMin) > 0).map(l => Number(l.sleepMin));
    if (kilos.length > 1) {
        const [a, b] = [kilos[0], kilos.at(-1)], diff = one(b.weight - a.weight), days = daysBetween(a.dateStr, b.dateStr);
        out.push(`Kilo ${a.dateStr} - ${b.dateStr}: ${a.weight} -> ${b.weight} kg (${diff > 0 ? '+' : ''}${diff} kg, ${days} gün${days >= 14 ? `, haftada ortalama ${one(diff / days * 7)} kg` : ''}), en düşük ${Math.min(...kilos.map(l => l.weight))}, en yüksek ${Math.max(...kilos.map(l => l.weight))}`);
    }
    if (nights.length) out.push(`Uyku ortalaması ${Math.floor(Math.round(mean(nights)) / 60)} sa ${Math.round(mean(nights)) % 60} dk (${nights.length} gece), 7 saatten az uyunan ${nights.filter(m => m < 420).length} gece`);
    return out;
}
