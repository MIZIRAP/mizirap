// Solitaire (Klondike) motoru: dağıtım, kurallar ve kazanılabilir el bulma. Ekrana ve veriye dokunmaz.
// Kart 0-51: takım = kart / 13 (maça, kupa, sinek, karo), değer = kart % 13 (0 as, 12 papaz).
import { shuffle } from "./sudoku.js";

export const suitOf = (c) => Math.floor(c / 13);
export const rankOf = (c) => c % 13;
const red = (c) => suitOf(c) % 2;

// tab: her sütunda down kapalı, up açık kartlar (son kart en üstte). found: takım başına toplanan kart sayısı
export function dealCards(deck, draw) {
    const left = [...deck];
    const tab = Array.from({ length: 7 }, (_, i) => { const cards = left.splice(0, i + 1); return { down: cards.slice(0, -1), up: cards.slice(-1) }; });
    return { draw, stock: left, waste: [], found: [0, 0, 0, 0], tab, moves: 0 };
}

export const copyState = (s) => ({ ...s, stock: [...s.stock], waste: [...s.waste], found: [...s.found], tab: s.tab.map(t => ({ down: [...t.down], up: [...t.up] })) });

// Kaynak: 'w' açılan deste, 'f0'-'f3' toplanan, 't0'-'t6' sütun. Alınacak kartlar, alınamıyorsa null
export function cardsFrom(s, from, count = 1) {
    const i = Number(from[1]);
    if (from === 'w') return s.waste.length ? [s.waste.at(-1)] : null;
    if (from[0] === 'f') return s.found[i] ? [i * 13 + s.found[i] - 1] : null;
    return count <= s.tab[i].up.length ? s.tab[i].up.slice(-count) : null;
}

export function canDrop(s, cards, to) {
    if (!cards) return false;
    const i = Number(to[1]), card = cards[0];
    if (to[0] === 'f') return cards.length === 1 && suitOf(card) === i && s.found[i] === rankOf(card);
    const top = s.tab[i].up.at(-1);
    return top === undefined ? rankOf(card) === 12 : red(top) !== red(card) && rankOf(top) === rankOf(card) + 1;
}

export function moveCards(s, from, count, to) {
    const cards = cardsFrom(s, from, count);
    if (from === to || !canDrop(s, cards, to)) return false;
    const i = Number(from[1]);
    if (from === 'w') s.waste.pop();
    else if (from[0] === 'f') s.found[i]--;
    else {
        const t = s.tab[i];
        t.up.splice(-count);
        if (!t.up.length && t.down.length) t.up.push(t.down.pop());
    }
    if (to[0] === 'f') s.found[Number(to[1])]++;
    else s.tab[Number(to[1])].up.push(...cards);
    s.moves++;
    return true;
}

export function drawStock(s) {
    if (!s.stock.length && !s.waste.length) return false;
    if (s.stock.length) s.waste.push(...s.stock.splice(-s.draw).reverse());
    else s.stock = s.waste.splice(0).reverse();
    s.moves++;
    return true;
}

export const isWon = (s) => s.found.every(n => n === 13);
export const canCollect = (s) => !s.stock.length && !s.waste.length && s.tab.every(t => !t.down.length) && !isWon(s);

// İşe yarayan hamleler, iyiden kötüye: [kaynak, sayı, hedef]
export function goodMoves(s) {
    const out = [];
    const tops = ['w', ...s.tab.map((_, i) => `t${i}`)];
    for (const from of tops) {
        const cards = cardsFrom(s, from, 1);
        if (!cards) continue;
        const suit = suitOf(cards[0]), rank = rankOf(cards[0]);
        if (!canDrop(s, cards, `f${suit}`)) continue;
        // Karşı renkler geride kalmadıysa toplamak güvenlidir
        const others = [0, 1, 2, 3].filter(k => k % 2 !== suit % 2).map(k => s.found[k]);
        const opens = from !== 'w' && s.tab[Number(from[1])].up.length === 1 && s.tab[Number(from[1])].down.length > 0;
        out.push([rank <= Math.min(...others) + 1 ? 0 : opens ? 1 : 4, from, 1, `f${suit}`]);
    }
    s.tab.forEach((t, i) => {
        if (!t.up.length) return;
        for (let j = 0; j < 7; j++) {
            if (j === i || !canDrop(s, t.up, `t${j}`)) continue;
            if (!t.down.length && !s.tab[j].up.length) continue;      // papazı boştan boşa taşımak
            out.push([t.down.length ? 2 - t.down.length / 10 : 5, `t${i}`, t.up.length, `t${j}`]);
            if (!s.tab[j].up.length) break;
        }
    });
    const card = cardsFrom(s, 'w');
    if (card) for (let j = 0; j < 7; j++) if (canDrop(s, card, `t${j}`)) { out.push([3, 'w', 1, `t${j}`]); break; }
    return out.sort((a, b) => a[0] - b[0]).map(m => m.slice(1));
}

function playout(start, random) {
    const s = copyState(start);
    let idle = 0;
    for (let step = 0; step < 600; step++) {
        if (isWon(s) || canCollect(s)) return true;
        const moves = goodMoves(s);
        if (moves.length && !(random() < 0.06 && idle < 3)) {
            const pick = moves[random() < 0.85 ? 0 : Math.floor(random() * moves.length)];
            // Yalnızca ilerleten hamle sayacı sıfırlar; ileri geri taşıma sonsuza gitmesin
            const before = s.found.reduce((a, b) => a + b) + s.tab.reduce((n, t) => n - t.down.length, 0) - s.waste.length - s.stock.length;
            moveCards(s, ...pick);
            const after = s.found.reduce((a, b) => a + b) + s.tab.reduce((n, t) => n - t.down.length, 0) - s.waste.length - s.stock.length;
            if (after > before) { idle = 0; continue; }
        }
        if (!drawStock(s) || ++idle > 40) return false;
    }
    return false;
}

// Kazanılabildiği denenmiş bir el dağıtır
export function createSolitaire(draw, random = Math.random) {
    for (;;) {
        const start = dealCards(shuffle([...Array(52).keys()], random), draw);
        for (let n = 0; n < 6; n++) if (playout(start, random)) return start;
    }
}
