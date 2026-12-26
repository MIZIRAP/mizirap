// Nonogram motoru: ipucu sayıları ve satır satır mantıkla çözme. Ekrana ve veriye dokunmaz.
// Kare değerleri: 0 bilinmiyor, 1 dolu, 2 boş.

export function cluesOf(line) {
    const out = [];
    let run = 0;
    for (const v of [...line, 0]) {
        if (v === 1) run++;
        else if (run) { out.push(run); run = 0; }
    }
    return out;
}

export const rowOf = (n, r) => Array.from({ length: n }, (_, c) => r * n + c);
export const colOf = (n, c) => Array.from({ length: n }, (_, r) => r * n + c);

// Sayılara uyan bütün dizilişlerde aynı kalan kareler; uyan diziliş yoksa null
export function solveLine(clues, line) {
    const n = line.length;
    const canFill = Array(n).fill(false), canEmpty = Array(n).fill(false);
    const memo = new Map();
    const fits = (at, k) => {
        if (k === clues.length) {
            for (let i = at; i < n; i++) if (line[i] === 1) return false;
            for (let i = at; i < n; i++) canEmpty[i] = true;
            return true;
        }
        if (at >= n) return false;
        const key = at * 32 + k;
        if (memo.has(key)) return memo.get(key);
        let ok = false;
        if (line[at] !== 1 && fits(at + 1, k)) { canEmpty[at] = true; ok = true; }
        const end = at + clues[k];
        if (end <= n && line[end] !== 1) {
            let free = true;
            for (let i = at; i < end; i++) if (line[i] === 2) free = false;
            if (free && fits(end + 1, k + 1)) {
                for (let i = at; i < end; i++) canFill[i] = true;
                if (end < n) canEmpty[end] = true;
                ok = true;
            }
        }
        memo.set(key, ok);
        return ok;
    };
    if (!fits(0, 0)) return null;
    return line.map((v, i) => canFill[i] && canEmpty[i] ? 0 : canFill[i] ? 1 : 2);
}

// Bilinen karelerden mantıkla çıkan ilk kare: { cell, value, line } ya da null
export function nextCell(n, rows, cols, cells) {
    const lines = [...rows.map((c, r) => [c, rowOf(n, r)]), ...cols.map((c, k) => [c, colOf(n, k)])];
    let best = null;
    for (const [clues, line] of lines) {
        const known = line.map(i => cells[i]);
        const solved = solveLine(clues, known);
        if (!solved) continue;
        const fresh = line.filter((_, k) => !known[k] && solved[k]);
        if (fresh.length && (!best || fresh.length > best.fresh.length)) best = { fresh, line, solved };
    }
    if (!best) return null;
    // Önce dolu kareyi göster, boş kare daha az şey anlatır
    const cell = best.fresh.find(i => best.solved[best.line.indexOf(i)] === 1) ?? best.fresh[0];
    return { cell, value: best.solved[best.line.indexOf(cell)], line: best.line };
}

export function isSolvable(n, picture) {
    const rows = Array.from({ length: n }, (_, r) => cluesOf(rowOf(n, r).map(i => picture[i])));
    const cols = Array.from({ length: n }, (_, c) => cluesOf(colOf(n, c).map(i => picture[i])));
    const cells = Array(n * n).fill(0);
    for (;;) {
        let changed = false;
        for (const [clues, line] of [...rows.map((c, r) => [c, rowOf(n, r)]), ...cols.map((c, k) => [c, colOf(n, k)])]) {
            const solved = solveLine(clues, line.map(i => cells[i]));
            line.forEach((i, k) => { if (!cells[i] && solved[k]) { cells[i] = solved[k]; changed = true; } });
        }
        if (!cells.includes(0)) return true;
        if (!changed) return false;
    }
}
