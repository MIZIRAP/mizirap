// Sudoku motoru: üretme, mantıkla çözme ve açıklamalı ipucu. Ekrana ve veriye dokunmaz.
// Üretilen her sudoku yalnızca mantıkla, tahmin gerekmeden çözülür; bu aynı zamanda tek çözümü olduğunu gösterir.

const ROWS = Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => r * 9 + c));
const COLS = Array.from({ length: 9 }, (_, c) => Array.from({ length: 9 }, (_, r) => r * 9 + c));
const BOXES = Array.from({ length: 9 }, (_, b) => Array.from({ length: 9 }, (_, i) => (Math.floor(b / 3) * 3 + Math.floor(i / 3)) * 9 + (b % 3) * 3 + i % 3));
export const UNITS = [...ROWS, ...COLS, ...BOXES];
const SCAN = [...BOXES, ...ROWS, ...COLS];      // göz önce kutuya bakar
export const UNITS_OF = Array.from({ length: 81 }, (_, i) => UNITS.filter(u => u.includes(i)));
export const PEERS = UNITS_OF.map((units, i) => [...new Set(units.flat())].filter(p => p !== i));

const ALL = 0x1ff;
const bit = (d) => 1 << (d - 1);
const BITS = Array.from({ length: 512 }, (_, m) => m.toString(2).replace(/0/g, '').length);
const digitsOf = (mask) => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(d => mask & bit(d));
const unitName = (u) => { const i = UNITS.indexOf(u); return i < 9 ? 'satır' : i < 18 ? 'sütun' : 'kutu'; };

// clues: en az kaç ipucu kalsın, grade: çözmek için gereken en zor yöntem (1 tekli, 2 ikili ve kilitli aday, 3 üçlü ve X kanadı)
export const SUDOKU_LEVELS = {
    kolay: { name: 'Kolay', about: 'Yarısı dolu başlar', clues: 42, grade: 1 },
    orta: { name: 'Orta', about: '32 rakamla başlar', clues: 32, grade: 1 },
    zor: { name: 'Zor', about: 'Az rakam, daha çok düşünme', clues: 27, grade: 2 },
    uzman: { name: 'Uzman', about: 'En az rakamla başlar', clues: 21, grade: 3 }
};

// Aynı tohum aynı diziyi verir (mulberry32)
export function seededRandom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function shuffle(list, random) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

function candidatesOf(grid) {
    return grid.map((v, i) => v ? 0 : PEERS[i].reduce((mask, p) => grid[p] ? mask & ~bit(grid[p]) : mask, ALL));
}

function fullGrid(random) {
    const grid = Array(81).fill(0);
    const fill = () => {
        const cand = candidatesOf(grid);
        let best = -1;
        for (let i = 0; i < 81; i++) if (!grid[i] && (best < 0 || BITS[cand[i]] < BITS[cand[best]])) best = i;
        if (best < 0) return true;
        for (const d of shuffle(digitsOf(cand[best]), random)) {
            grid[best] = d;
            if (fill()) return true;
        }
        grid[best] = 0;
        return false;
    };
    fill();
    return grid;
}

// Yerleştirilebilecek bir rakam: { cell, digit, unit }
function findSingle(grid, cand) {
    for (const unit of SCAN) {
        let once = 0, more = 0;
        for (const i of unit) { more |= once & cand[i]; once |= cand[i]; }
        const lone = once & ~more;
        if (lone) {
            const cell = unit.find(i => cand[i] & lone);
            return { cell, digit: digitsOf(cand[cell] & lone)[0], unit };
        }
    }
    const cell = cand.findIndex(m => BITS[m] === 1);
    return cell < 0 ? null : { cell, digit: digitsOf(cand[cell])[0], unit: null };
}

function strike(cand, cells, mask) {
    let changed = false;
    cells.forEach(i => { if (cand[i] & mask) { cand[i] &= ~mask; changed = true; } });
    return changed;
}

function* combos(list, size, from = 0) {
    if (!size) { yield []; return; }
    for (let i = from; i <= list.length - size; i++) for (const rest of combos(list, size - 1, i + 1)) yield [list[i], ...rest];
}

// Aday eleyen bir adım uygular ve ne yaptığını anlatır; bulamazsa null
function eliminate(cand, grade) {
    if (grade < 2) return null;
    // Kilitli aday: bir birimdeki rakamın bütün yerleri başka bir birimin de içinde
    for (const unit of UNITS) {
        for (let d = 1; d <= 9; d++) {
            const places = unit.filter(i => cand[i] & bit(d));
            if (places.length < 2 || places.length > 3) continue;
            for (const other of UNITS_OF[places[0]]) {
                if (other === unit || !places.every(i => other.includes(i))) continue;
                if (strike(cand, other.filter(i => !places.includes(i)), bit(d))) {
                    return { grade: 2, cells: places, text: `İşaretli karelere bak: bu ${unitName(unit)} içinde ${d} yalnızca oraya gelebilir. Demek ki aynı ${unitName(other)} üzerindeki öteki karelerde ${d} olamaz.` };
                }
            }
        }
    }
    for (const size of grade >= 3 ? [2, 3] : [2]) {
        const word = size === 2 ? 'iki' : 'üç';
        for (const unit of UNITS) {
            const open = unit.filter(i => cand[i]);
            if (open.length <= size) continue;
            // Açık küme: iki karede yalnızca aynı iki aday
            for (const cells of combos(open.filter(i => BITS[cand[i]] <= size), size)) {
                const mask = cells.reduce((m, i) => m | cand[i], 0);
                if (BITS[mask] === size && strike(cand, open.filter(i => !cells.includes(i)), mask)) {
                    return { grade: size, cells, text: `İşaretli ${word} kareyi ${digitsOf(mask).join(', ')} paylaşıyor. Aynı ${unitName(unit)} üzerindeki öteki karelerde bu rakamlar olamaz.` };
                }
            }
            // Gizli küme: iki rakam yalnızca aynı iki kareye sığıyor
            const spots = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(d => { const n = open.filter(i => cand[i] & bit(d)).length; return n > 1 && n <= size; });
            for (const digits of combos(spots, size)) {
                const mask = digits.reduce((m, d) => m | bit(d), 0);
                const cells = open.filter(i => cand[i] & mask);
                if (cells.length === size && strike(cand, cells, ALL & ~mask)) {
                    return { grade: size, cells, text: `Bu ${unitName(unit)} içinde ${digits.join(', ')} yalnızca işaretli ${word} kareye sığıyor. O karelerde başka rakam olamaz.` };
                }
            }
        }
    }
    if (grade < 3) return null;
    // X kanadı: bir rakam iki satırda aynı iki sütuna sıkışmış (ya da tersi)
    for (const [lines, crosses] of [[ROWS, COLS], [COLS, ROWS]]) {
        for (let d = 1; d <= 9; d++) {
            const pairs = lines.map(line => line.map((i, k) => cand[i] & bit(d) ? k : -1).filter(k => k >= 0));
            for (const [a, b] of combos([0, 1, 2, 3, 4, 5, 6, 7, 8].filter(n => pairs[n].length === 2), 2)) {
                if (pairs[a].join() !== pairs[b].join()) continue;
                const cells = pairs[a].flatMap(k => [lines[a][k], lines[b][k]]);
                if (strike(cand, pairs[a].flatMap(k => crosses[k]).filter(i => !cells.includes(i)), bit(d))) {
                    return { grade: 3, cells, text: `${d} rakamı iki ${unitName(lines[a])} içinde de yalnızca işaretli köşelere gelebilir. Köşelerden geçen iki ${unitName(crosses[0])} üzerindeki öteki karelerde ${d} olamaz.` };
                }
            }
        }
    }
    return null;
}

function place(grid, cand, cell, digit) {
    grid[cell] = digit;
    cand[cell] = 0;
    PEERS[cell].forEach(p => { cand[p] &= ~bit(digit); });
}

// Mantıkla sonuna kadar çözer. Çözülemezse null, çözülürse gereken en zor yöntem döner
export function gradeOf(start, maxGrade = 3) {
    const grid = [...start];
    const cand = candidatesOf(grid);
    let left = grid.filter(v => !v).length;
    let hardest = 1;
    while (left) {
        const single = findSingle(grid, cand);
        if (single) { place(grid, cand, single.cell, single.digit); left--; continue; }
        const step = eliminate(cand, maxGrade);
        if (!step) return null;
        hardest = Math.max(hardest, step.grade);
    }
    return hardest;
}

// Sıradaki rakamı nedeniyle verir: { cell, digit, cells, text }. grid'deki rakamların hepsi doğru olmalı
export function nextHint(start) {
    const grid = [...start];
    const cand = candidatesOf(grid);
    let last = null;
    for (;;) {
        const single = findSingle(grid, cand);
        if (single) {
            const { cell, digit, unit } = single;
            const why = unit ? `Bu ${unitName(unit)} içinde ${digit} yalnızca seçili kareye gelebilir.` : `Seçili kareye ${digit} dışında rakam kalmıyor.`;
            return { cell, digit, cells: last ? last.cells : (unit || []), text: last ? `${last.text} Böylece: ${why.charAt(0).toLocaleLowerCase('tr-TR')}${why.slice(1)}` : why };
        }
        last = eliminate(cand, 3);
        if (!last) return null;
    }
}

// { given, solution }: 81 rakamlık diziler, given'da boş kare 0
export function createSudoku(level, seed = Math.floor(Math.random() * 2 ** 32)) {
    const { clues, grade } = SUDOKU_LEVELS[level];
    const random = seededRandom(seed);
    let best = null, bestGrade = 0;
    for (let attempt = 0; attempt < 40 && bestGrade < grade; attempt++) {
        const solution = fullGrid(random);
        const given = [...solution];
        let left = 81;
        const dig = (cells, cap) => {
            if (left <= clues) return;
            const kept = cells.filter(i => given[i]);
            kept.forEach(i => { given[i] = 0; });
            if (gradeOf(given, cap) === null) kept.forEach(i => { given[i] = solution[i]; });
            else left -= kept.length;
        };
        // İpuçları ortaya göre bakışık durur; en zorda bakışıklık bozulup kalan fazlalar tek tek alınır
        shuffle([...Array(41).keys()], random).forEach(i => dig([...new Set([i, 80 - i])], Math.min(grade, 2)));
        if (grade === 3) shuffle([...Array(81).keys()], random).forEach(i => dig([i], 3));
        const got = gradeOf(given, grade);
        if (got > bestGrade) { best = { given, solution }; bestGrade = got; }
    }
    return best;
}
