// İp Çözme'nin mantığı (DOM'suz, fiziksiz). İpler üstte sırayla çubuğa bağlıdır; alt uçlar yan yana yerlere takılır.
// Bir uç taşınınca aradaki iplerin ÖNÜNDEN geçer. Durum, üstten alta doğru kesişmelerin listesidir:
// word: [önden geçen ip, arkadan geçen ip, yön (+1 sağa, -1 sola)]. slots[ip] = alt yerin numarası, -1 toplanmış.
//
// Bir ipin gerçekten kurtulup kurtulmadığı örgü kuramıyla kesin hesaplanır (Artin gösterimi): her kesişme, serbest grubun
// üreteçlerini dönüştürür; ip hiçbir ipe dolanmıyorsa kendi üreteci ve solundakilerin çarpımı değişmeden kalır.

/** Üstteki sıra ip numarasıdır; alttaki sıra yerlere göredir */
export const liveOf = (slots) => slots.map((s, id) => [s, id]).filter(([s]) => s >= 0).map(([, id]) => id);
export const orderOf = (slots) => liveOf(slots).sort((a, b) => slots[a] - slots[b]);

/** Yan yana (ya da araya yalnızca ilgisiz kesişme giren) gidip gelmeler silinir */
export function tidy(word) {
    const out = [];
    word.forEach(c => {
        for (let k = out.length - 1; k >= 0; k--) {
            const p = out[k];
            if (p[0] === c[0] && p[1] === c[1] && p[2] === -c[2]) { out.splice(k, 1); return; }
            if (p.includes(c[0], 0) && (p[0] === c[0] || p[1] === c[0]) || p[0] === c[1] || p[1] === c[1]) break;
        }
        out.push(c);
    });
    return out;
}

/** Ucu boş yere taşır: yeni { slots, word } */
export function moveEnd({ slots, word }, id, to) {
    const from = slots[id], dir = to > from ? 1 : -1;
    const passed = liveOf(slots).filter(o => o !== id && (slots[o] - from) * dir > 0 && (to - slots[o]) * dir > 0).sort((a, b) => (slots[a] - slots[b]) * dir);
    const next = [...slots];
    next[id] = to;
    return { slots: next, word: tidy([...word, ...passed.map(o => [id, o, dir])]) };
}

// Üreteç k: +(k+1), tersi -(k+1). Sözcükler kısaltılmış tutulur.
const push = (out, g) => { if (out.length && out[out.length - 1] === -g) out.pop(); else out.push(g); };
function images(live, word) {
    let img = live.map((_, k) => [k + 1]);
    const at = new Map(live.map((id, k) => [id, k]));
    for (const [over, under, dir] of word) {
        // Yan yana iki ip yer değiştirir; soldaki önden geçerse bir dönüşüm, sağdaki önden geçerse tersi
        const i = Math.min(at.get(over), at.get(under)) + 1, j = i + 1;
        const swap = dir > 0 ? { [i]: [i, j, -i], [j]: [i] } : { [i]: [j], [j]: [-j, i, j] };
        img = img.map(w => {
            const out = [];
            for (const g of w) {
                const s = swap[Math.abs(g)];
                if (!s) push(out, g);
                else if (g > 0) for (const h of s) push(out, h);
                else for (let k = s.length - 1; k >= 0; k--) push(out, -s[k]);
            }
            return out;
        });
        const p = at.get(over);
        at.set(over, at.get(under));
        at.set(under, p);
    }
    return { img, at };
}
/** Hiçbir ipe dolanmayan ipler */
export function freeRopes({ slots, word }) {
    const live = liveOf(slots), { img, at } = images(live, word), left = [];
    const free = [];
    live.forEach((id, k) => {
        if (at.get(id) === k && img[k].length === 1 && img[k][0] === k + 1 && left.length === k && left.every((g, n) => g === n + 1)) free.push(id);
        img[k].forEach(g => push(left, g));
    });
    return free;
}
export function removeRopes({ slots, word }, ids) {
    return { slots: slots.map((s, id) => ids.includes(id) ? -1 : s), word: tidy(word.filter(c => !ids.includes(c[0]) && !ids.includes(c[1]))) };
}
/** Kurtulan kalmayana kadar toplar */
export function collectAll(state) {
    for (let free; (free = freeRopes(state)).length;) state = removeRopes(state, free);
    return state;
}
export const emptySlots = ({ slots }, count) => Array.from({ length: count }, (_, i) => i).filter(i => !slots.includes(i));
export const keyOf = (state) => { const live = liveOf(state.slots); return `${state.slots.join()}#${images(live, state.word).img.map(w => w.join('.')).join('|')}`; };
export const isDone = ({ slots }) => slots.every(s => s < 0);

/**
 * En kısa çözüm: [[ip, yer], ...]. `limit` durum bakıldıktan sonra bulunamazsa null; `depth` bilinen en kısa uzunluk sınırını verir.
 */
export function solve(start, count, limit = 20000) {
    const seen = new Set([keyOf(start)]);
    let layer = [{ state: start, path: [] }], looked = 0, depth = 0;
    if (isDone(start)) return { path: [], depth: 0 };
    while (layer.length) {
        const next = [];
        for (const { state, path } of layer) {
            const last = path.at(-1)?.[0];
            for (const id of liveOf(state.slots)) {
                if (id === last) continue;          // aynı ucu iki kez taşımak tek taşımadır
                for (const to of emptySlots(state, count)) {
                    const after = collectAll(moveEnd(state, id, to)), way = [...path, [id, to]];
                    if (isDone(after)) return { path: way, depth: way.length };
                    if (++looked > limit) return { path: null, depth: depth + 1 };
                    const key = keyOf(after);
                    if (!seen.has(key)) { seen.add(key); next.push({ state: after, path: way }); }
                }
            }
        }
        layer = next;
        depth++;
    }
    return { path: null, depth };
}

/**
 * Hızlı çözüm arama: her adımda en umutlu `width` durum tutulur. En kısayı garanti etmez ama telefonda da anında biter.
 * `rest` arada ekrana nefes verir.
 */
export async function findPath(start, count, { width = 60, maxDepth = 40, rest = async () => {} } = {}) {
    if (isDone(start)) return [];
    const seen = new Set([keyOf(start)]);
    let layer = [{ state: start, path: null }];
    const walk = (node) => { const out = []; for (let n = node; n?.move; n = n.path) out.unshift(n.move); return out; };
    for (let depth = 0; depth < maxDepth && layer.length; depth++) {
        const next = [];
        for (let n = 0; n < layer.length; n++) {
            const node = layer[n];
            for (const id of liveOf(node.state.slots)) for (const to of emptySlots(node.state, count)) {
                if (node.move?.[0] === id) continue;
                const state = collectAll(moveEnd(node.state, id, to)), child = { state, move: [id, to], path: node };
                if (isDone(state)) return walk(child);
                const live = liveOf(state.slots), { img } = images(live, state.word), key = `${state.slots.join()}#${img.map(w => w.join('.')).join('|')}`;
                if (seen.has(key)) continue;
                seen.add(key);
                child.cost = live.length * 6 + state.word.length + img.reduce((sum, w) => sum + Math.log2(w.length), 0) * 1.5;
                next.push(child);
            }
            if (n % 12 === 11) await rest();
        }
        layer = next.sort((a, b) => a.cost - b.cost).slice(0, width);
    }
    return null;
}
