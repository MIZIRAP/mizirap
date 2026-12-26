// Mayın tarlası motoru: tahmin gerektirmeyen tahta üretir, mantıkla çözer. Ekrana ve veriye dokunmaz.
import { seededRandom, shuffle } from "./sudoku.js";

export const MINES_LEVELS = {
    kolay: { name: 'Kolay', size: [9, 9, 10] },
    orta: { name: 'Orta', size: [9, 12, 18] },
    zor: { name: 'Zor', size: [9, 14, 25] }
};

const cache = new Map();
export function neighborsOf(w, h) {
    const key = `${w}x${h}`;
    if (!cache.has(key)) {
        cache.set(key, Array.from({ length: w * h }, (_, i) => {
            const x = i % w, y = Math.floor(i / w), out = [];
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx, ny = y + dy;
                if ((dx || dy) && nx >= 0 && ny >= 0 && nx < w && ny < h) out.push(ny * w + nx);
            }
            return out;
        }));
    }
    return cache.get(key);
}

export function countsOf(w, h, mines) {
    const set = new Set(mines);
    return neighborsOf(w, h).map(list => list.filter(i => set.has(i)).length);
}

// Kareyi, sıfırsa çevresindeki boş alanı da açar; yeni açılanları döndürür
export function reveal(w, h, counts, open, start, blocked = new Set()) {
    const near = neighborsOf(w, h);
    const fresh = [];
    const queue = [start];
    while (queue.length) {
        const i = queue.pop();
        if (open.has(i) || blocked.has(i)) continue;
        open.add(i);
        fresh.push(i);
        if (counts[i] === 0) queue.push(...near[i]);
    }
    return fresh;
}

// Açık sayılardan kesin çıkan güvenli kareler ve mayınlar. known: yeri zaten bilinen mayınlar
export function deduce(w, h, total, counts, open, known) {
    const near = neighborsOf(w, h);
    const mines = new Set(known);
    for (;;) {
        const rules = [];
        const seen = new Set();
        for (const i of open) {
            const cells = near[i].filter(n => !open.has(n) && !mines.has(n));
            if (!cells.length) continue;
            const need = counts[i] - near[i].filter(n => mines.has(n)).length;
            if (need === 0) return { safe: cells, mines };
            const key = cells.join();
            if (!seen.has(key)) { seen.add(key); rules.push({ cells, need }); }
        }
        let found = rules.find(r => r.need === r.cells.length)?.cells;
        // İki sayının farkı: A'nın fazladan mayınları ancak B'nin görmediği karelere sığıyorsa oralar mayın, B'nin geri kalanı boş
        for (let a = 0; a < rules.length && !found; a++) {
            for (let b = 0; b < rules.length && !found; b++) {
                if (a === b) continue;
                const A = rules[a], B = rules[b];
                if (!A.cells.some(c => B.cells.includes(c))) continue;
                const onlyA = A.cells.filter(c => !B.cells.includes(c));
                if (A.need - B.need !== onlyA.length) continue;
                const onlyB = B.cells.filter(c => !A.cells.includes(c));
                if (onlyB.length) return { safe: onlyB, mines };
                if (onlyA.length) found = onlyA;
            }
        }
        if (!found) break;
        found.forEach(c => mines.add(c));
    }
    if (mines.size === total) {
        const safe = near.map((_, i) => i).filter(i => !open.has(i) && !mines.has(i));
        return { safe, mines };
    }
    return { safe: [], mines };
}

function solvable(w, h, mines, first) {
    const counts = countsOf(w, h, mines);
    const open = new Set();
    let known = new Set();
    reveal(w, h, counts, open, first);
    while (open.size < w * h - mines.length) {
        const step = deduce(w, h, mines.length, counts, open, known);
        if (!step.safe.length) return false;
        known = step.mines;
        step.safe.forEach(i => reveal(w, h, counts, open, i));
    }
    return true;
}

// İlk dokunulan kare ve çevresi hep boştur. Çok sık tahtada uygun dizilim çıkmazsa bir mayın eksiltilir
export function layMines([w, h, total], first, seed = Math.floor(Math.random() * 2 ** 32)) {
    const random = seededRandom(seed);
    const keep = new Set([first, ...neighborsOf(w, h)[first]]);
    const free = Array.from({ length: w * h }, (_, i) => i).filter(i => !keep.has(i));
    for (let count = total; ; count--) {
        for (let attempt = 0; attempt < 400; attempt++) {
            const mines = shuffle(free, random).slice(0, count);
            if (solvable(w, h, mines, first)) return mines;
        }
    }
}
