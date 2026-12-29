// Otobüs Durağı kuralları, durum yönetimi, bölüm kodlama ve çözücü (DOM ve three.js yok).
// Oyun, tarayıcı testleri, birim testleri ve bölüm üretici (scripts/bus-tune.mjs) ortak kullanır.

export const STATE_VERSION = 1;
export const COLORS = ['#2F86EE', '#FF7A1F', '#1FB57F', '#FFC414', '#FF6FB0', '#8453F0', '#F0383F', '#12B5C9'];
export const COLOR_NAMES = ['mavi', 'turuncu', 'yeşil', 'sarı', 'pembe', 'mor', 'kırmızı', 'turkuaz'];
export const MARKS = ['●', '▲', '■', '◆', '✚', '◐', '✖', '★'];
export const DIRS = { U: [0, -1], R: [1, 0], D: [0, 1], L: [-1, 0] };
export const SEATS_BY_LEN = { 2: 4, 3: 6, 4: 8 };
const MAX_UNDO = 40;

const MIRROR_DIR = { U: 'U', D: 'D', L: 'R', R: 'L' };
const cloneStops = (stops) => stops.map(s => (s ? { ...s } : null));

/** Otobüsün kapladığı ızgara kareleri ([sütun, satır]) */
export function busCells(bus) {
    const horiz = bus.dir === 'L' || bus.dir === 'R';
    const cells = [];
    for (let i = 0; i < bus.len; i++) cells.push([bus.c + (horiz ? i : 0), bus.r + (horiz ? 0 : i)]);
    return cells;
}

/** Otobüsün burnunun (hareket yönündeki en ön) bulunduğu kare */
export function busFront(bus) {
    if (bus.dir === 'R') return [bus.c + bus.len - 1, bus.r];
    if (bus.dir === 'D') return [bus.c, bus.r + bus.len - 1];
    return [bus.c, bus.r];
}

/** Kısa metin biçimindeki bölümü çözer. mirror=true yatay ayna görüntüsü üretir. */
export function decodeLevel(code, { mirror = false, colorShift = 0 } = {}) {
    const [head, busPart, queuePart] = String(code || '').trim().split('|');
    const [cols, rows, stops] = head.split(',').map(Number);
    const rawBuses = busPart ? busPart.split(',') : [];
    const buses = rawBuses.map((tok, id) => {
        const c0 = parseInt(tok[0], 36), r0 = parseInt(tok[1], 36);
        const len = Number(tok[2]), dir0 = tok[3], col0 = parseInt(tok[4], 36);
        const hidden = tok[5] === 'h';
        const horiz = dir0 === 'L' || dir0 === 'R';
        const c = mirror ? cols - (horiz ? c0 + len : c0 + 1) : c0;
        const dir = mirror ? MIRROR_DIR[dir0] : dir0;
        const color = (col0 + colorShift) % COLORS.length;
        return { id, c, r: r0, len, dir, color, cap: SEATS_BY_LEN[len], hidden, out: false };
    });
    const queue = [...(queuePart || '')].map(ch => (parseInt(ch, 36) + colorShift) % COLORS.length);
    return { cols, rows, stops, buses, queue };
}

/** Bölümü kısa metin biçimine çevirir (scripts/bus-tune.mjs kullanır) */
export function encodeLevel({ cols, rows, stops, buses, queue }) {
    const busStr = buses.map(b => `${b.c.toString(36)}${b.r.toString(36)}${b.len}${b.dir}${b.color.toString(36)}${b.hidden ? 'h' : ''}`).join(',');
    const qStr = queue.map(c => c.toString(36)).join('');
    return `${cols},${rows},${stops}|${busStr}|${qStr}`;
}

/** Otopark doluluk tablosu (her karede oradaki otobüsün id'si, boşsa -1) */
export function buildOccupancy(cols, rows, buses) {
    const grid = new Int16Array(cols * rows).fill(-1);
    for (const b of buses) {
        if (b.out) continue;
        for (const [c, r] of busCells(b)) grid[r * cols + c] = b.id;
    }
    return grid;
}

/** Otobüsün ok yönünde otopark dışına çıkıp çıkamayacağını kontrol eder */
export function checkExit(state, busId, grid = null) {
    const bus = state.buses[busId];
    if (!bus || bus.out) return { clear: false, blockerId: -1, steps: 0 };
    const occ = grid || buildOccupancy(state.cols, state.rows, state.buses);
    const [dc, dr] = DIRS[bus.dir];
    let [c, r] = busFront(bus);
    let steps = 0;
    while (true) {
        c += dc; r += dr;
        if (c < 0 || c >= state.cols || r < 0 || r >= state.rows) {
            return { clear: true, blockerId: -1, steps };
        }
        const hit = occ[r * state.cols + c];
        if (hit >= 0) return { clear: false, blockerId: hit, steps };
        steps++;
    }
}

/** Önü açılan gizli otobüslerin renklerini kalıcı olarak açar; yeni açılanların id'lerini döndürür */
export function revealOpenBuses(state) {
    const occ = buildOccupancy(state.cols, state.rows, state.buses);
    const opened = [];
    for (const b of state.buses) {
        if (b.out || !b.hidden || state.revealed[b.id]) continue;
        if (checkExit(state, b.id, occ).clear) {
            state.revealed[b.id] = 1;
            opened.push(b.id);
        }
    }
    return opened;
}

export const isBusHidden = (state, bus) => Boolean(bus && bus.hidden && !state.revealed[bus.id]);

/** Yeni bölüm başlangıç durumu (düz JSON) */
export function createBusState(level, section = 1) {
    const buses = level.buses.map(b => ({ ...b, out: false }));
    const revealed = buses.map(b => (b.hidden ? 0 : 1));
    const state = {
        v: STATE_VERSION,
        section,
        cols: level.cols,
        rows: level.rows,
        baseStops: level.stops,
        extra: false,
        buses,
        stops: Array(level.stops).fill(null),
        queue: level.queue.slice(),
        queueIdx: 0,
        seq: 0,
        moves: 0,
        helps: 0,
        revealed,
        paidHint: null,
        undo: []
    };
    revealOpenBuses(state);
    return state;
}

export function cloneBusState(s) {
    return {
        ...s,
        buses: s.buses.map(b => ({ ...b })),
        stops: cloneStops(s.stops),
        queue: s.queue.slice(),
        revealed: s.revealed.slice(),
        paidHint: s.paidHint ? { ...s.paidHint } : null,
        undo: s.undo ? s.undo.map(u => ({ ...u, out: u.out.slice(), stops: cloneStops(u.stops) })) : []
    };
}

/** Sıranın önündeki uygun yolcuları duraktaki otobüslere bindirir; dolan otobüs kalkar */
export function boardPassengers(state) {
    const boarded = [];
    const departed = [];
    while (state.queueIdx < state.queue.length) {
        const color = state.queue[state.queueIdx];
        let bestIdx = -1, bestSeq = Infinity;
        for (let i = 0; i < state.stops.length; i++) {
            const st = state.stops[i];
            if (st && st.color === color && st.filled < st.cap && st.seq < bestSeq) {
                bestSeq = st.seq;
                bestIdx = i;
            }
        }
        if (bestIdx < 0) break;
        const st = state.stops[bestIdx];
        st.filled++;
        boarded.push({ passengerIdx: state.queueIdx, color, stopIdx: bestIdx, busId: st.id, seat: st.filled, cap: st.cap });
        state.queueIdx++;
        if (st.filled >= st.cap) {
            departed.push({ stopIdx: bestIdx, busId: st.id, color: st.color });
            state.stops[bestIdx] = null;
        }
    }
    return { boarded, departed };
}

/** Oyuncu bir otobüse dokunduğunda kuralı uygular */
export function tapBus(state, busId) {
    const bus = state.buses[busId];
    if (!bus || bus.out) return { ok: false, reason: 'gone' };
    const exit = checkExit(state, busId);
    if (!exit.clear) {
        return { ok: false, reason: 'blocked', blockerId: exit.blockerId, steps: exit.steps };
    }
    const stopIdx = state.stops.indexOf(null);
    if (stopIdx < 0) {
        return { ok: false, reason: 'full' };
    }

    const next = cloneBusState(state);
    next.undo.push({
        out: state.buses.map(b => (b.out ? 1 : 0)),
        stops: cloneStops(state.stops),
        queueIdx: state.queueIdx,
        seq: state.seq,
        moves: state.moves
    });
    if (next.undo.length > MAX_UNDO) next.undo.shift();

    const moved = next.buses[busId];
    moved.out = true;
    next.revealed[busId] = 1;
    next.seq++;
    next.moves++;
    next.paidHint = null;
    next.stops[stopIdx] = { id: moved.id, color: moved.color, cap: moved.cap, filled: 0, len: moved.len, seq: next.seq };

    const newlyRevealed = revealOpenBuses(next);
    const { boarded, departed } = boardPassengers(next);
    return { ok: true, state: next, bus: moved, stopIdx, steps: exit.steps, boarded, departed, revealed: newlyRevealed };
}

/** Ek durak açar (bölüm başına 1 kez, ücretsiz ama yardım sayılır) */
export function addExtraStop(state) {
    if (state.extra) return { ok: false, state };
    const next = cloneBusState(state);
    next.extra = true;
    next.stops.push(null);
    next.helps++;
    next.paidHint = null;
    return { ok: true, state: next };
}

/** Son otobüs hamlesini binen yolcularla birlikte geri alır; açılan renkler ve ek durak kalır */
export function undoBus(state) {
    if (!state.undo || !state.undo.length) return { ok: false, state };
    const next = cloneBusState(state);
    const snap = next.undo.pop();
    next.buses.forEach((b, i) => { b.out = Boolean(snap.out[i]); });
    const targetLen = next.baseStops + (next.extra ? 1 : 0);
    next.stops = cloneStops(snap.stops);
    while (next.stops.length < targetLen) next.stops.push(null);
    next.queueIdx = snap.queueIdx;
    next.seq = snap.seq;
    next.moves = snap.moves;
    next.helps++;
    next.paidHint = null;
    revealOpenBuses(next);
    return { ok: true, state: next };
}

/** Bölümü başa sarar; açılan renkler, ek durak ve kullanılan yardım sayısı korunur */
export function restartBus(state, level) {
    const fresh = createBusState(level, state.section);
    fresh.extra = Boolean(state.extra);
    if (fresh.extra) fresh.stops.push(null);
    fresh.revealed = state.revealed.map((v, i) => (v || fresh.revealed[i] ? 1 : 0));
    fresh.helps = state.helps;
    return fresh;
}

/** Bölümün güncel durumu (kazanma / sıkışma / kurtarma hakkı) */
export function gameStatus(state) {
    const remainingPassengers = Math.max(0, state.queue.length - state.queueIdx);
    const remainingBuses = state.buses.reduce((n, b) => n + (b.out ? 0 : 1), 0);
    if (remainingPassengers === 0) {
        return { over: true, won: true, stuck: false, canRescue: false, remainingPassengers: 0, remainingBuses };
    }
    const hasEmptyStop = state.stops.includes(null);
    const frontColor = state.queue[state.queueIdx];
    const canBoard = state.stops.some(st => st && st.color === frontColor && st.filled < st.cap);
    const occ = buildOccupancy(state.cols, state.rows, state.buses);
    const hasExitable = state.buses.some(b => !b.out && checkExit(state, b.id, occ).clear);
    const stuck = !canBoard && (!hasEmptyStop || !hasExitable);
    const canRescue = Boolean((state.undo && state.undo.length > 0) || !state.extra);
    return { over: stuck && !canRescue, won: false, stuck, canRescue, remainingPassengers, remainingBuses };
}

/** Yardımsız 3, 1-2 yardım 2, daha fazlası 1 yıldız */
export const starsFor = (state) => (state.helps === 0 ? 3 : state.helps <= 2 ? 2 : 1);

/** Her rengin toplam yolcu sayısı o renkteki toplam koltuk sayısına eşit mi? */
export function validateParity(level) {
    const seats = new Map(), pax = new Map();
    for (const b of level.buses) seats.set(b.color, (seats.get(b.color) || 0) + b.cap);
    for (const c of level.queue) pax.set(c, (pax.get(c) || 0) + 1);
    if (seats.size !== pax.size) return false;
    for (const [c, n] of seats) if (pax.get(c) !== n) return false;
    return true;
}

/** Çözüm arama için hafif durum anahtarı */
export function solverKey(state) {
    let outBits = '';
    for (const b of state.buses) outBits += b.out ? '1' : '0';
    const stopTag = state.stops
        .filter(Boolean)
        .sort((a, b) => a.seq - b.seq)
        .map(st => `${st.color}:${st.cap - st.filled}`)
        .join(',');
    return `${outBits}|${state.queueIdx}|${stopTag}`;
}

/** Mevcut durumdan çözüme götüren otobüs sırasını bulur (yoksa null) */
export function solveBus(startState, { limit = 18000 } = {}) {
    const initStatus = gameStatus(startState);
    if (initStatus.won) return [];
    if (initStatus.stuck) return null;

    const visited = new Set();
    const { cols, rows, buses, queue } = startState;
    const stopCount = startState.stops.length;

    // Hafif temsil: { out: Uint8Array, stops: array, q: number, seq: number }
    const startNode = {
        out: Uint8Array.from(buses, b => (b.out ? 1 : 0)),
        stops: cloneStops(startState.stops),
        q: startState.queueIdx,
        seq: startState.seq
    };

    const keyOf = (node) => {
        let bits = 0, hi = 0;
        for (let i = 0; i < node.out.length; i++) {
            if (node.out[i]) {
                if (i < 30) bits |= (1 << i);
                else hi |= (1 << (i - 30));
            }
        }
        const st = node.stops.filter(Boolean).sort((a, b) => a.seq - b.seq).map(s => `${s.color}:${s.cap - s.filled}`);
        return `${bits}.${hi}|${node.q}|${st.join(',')}`;
    };

    const occBuf = new Int16Array(cols * rows);
    const fillOcc = (out) => {
        occBuf.fill(-1);
        for (let i = 0; i < buses.length; i++) {
            if (out[i]) continue;
            const b = buses[i];
            const horiz = b.dir === 'L' || b.dir === 'R';
            for (let k = 0; k < b.len; k++) {
                const cc = b.c + (horiz ? k : 0), rr = b.r + (horiz ? 0 : k);
                occBuf[rr * cols + cc] = i;
            }
        }
    };
    const isClear = (i) => {
        const b = buses[i];
        const [dc, dr] = DIRS[b.dir];
        let [c, r] = busFront(b);
        while (true) {
            c += dc; r += dr;
            if (c < 0 || c >= cols || r < 0 || r >= rows) return true;
            if (occBuf[r * cols + c] >= 0) return false;
        }
    };
    const stepNode = (node, busId) => {
        const freeSlot = node.stops.indexOf(null);
        if (freeSlot < 0) return null;
        const out = node.out.slice();
        out[busId] = 1;
        const stops = cloneStops(node.stops);
        const b = buses[busId];
        let seq = node.seq + 1;
        stops[freeSlot] = { id: busId, color: b.color, cap: b.cap, filled: 0, len: b.len, seq };
        let q = node.q;
        while (q < queue.length) {
            const color = queue[q];
            let bestIdx = -1, bestSeq = Infinity;
            for (let i = 0; i < stopCount; i++) {
                const st = stops[i];
                if (st && st.color === color && st.filled < st.cap && st.seq < bestSeq) {
                    bestSeq = st.seq;
                    bestIdx = i;
                }
            }
            if (bestIdx < 0) break;
            const st = stops[bestIdx];
            st.filled++;
            q++;
            if (st.filled >= st.cap) stops[bestIdx] = null;
        }
        return { out, stops, q, seq };
    };

    // Öncelikli derinlik araması (yığın + renk yakınlığı sıralaması)
    let expanded = 0;
    const path = [];

    function dfs(node) {
        if (node.q >= queue.length) return true;
        if (expanded >= limit) return false;
        const k = keyOf(node);
        if (visited.has(k)) return false;
        visited.add(k);
        expanded++;

        const emptyCount = node.stops.reduce((n, s) => n + (s ? 0 : 1), 0);
        if (emptyCount === 0) return false;

        fillOcc(node.out);
        const candidates = [];
        const lookColors = new Map();
        const maxLook = Math.min(queue.length, node.q + 14);
        for (let qi = node.q; qi < maxLook; qi++) {
            const col = queue[qi];
            if (!lookColors.has(col)) lookColors.set(col, qi - node.q);
        }

        // Hangi otobüsler sıranın başındaki renklerden ama önü tek bir otobüsle kapalı?
        const unblocks = new Uint8Array(buses.length);
        for (let i = 0; i < buses.length; i++) {
            if (node.out[i]) continue;
            const d = lookColors.has(buses[i].color) ? lookColors.get(buses[i].color) : 99;
            if (d > 6) continue;
            const [dc, dr] = DIRS[buses[i].dir];
            let [c, r] = busFront(buses[i]);
            let firstHit = -1;
            while (true) {
                c += dc; r += dr;
                if (c < 0 || c >= cols || r < 0 || r >= rows) break;
                const hit = occBuf[r * cols + c];
                if (hit >= 0) { firstHit = hit; break; }
            }
            if (firstHit >= 0) unblocks[firstHit] = Math.max(unblocks[firstHit], 10 - d);
        }

        for (let i = 0; i < buses.length; i++) {
            if (node.out[i] || !isClear(i)) continue;
            const b = buses[i];
            const dist = lookColors.has(b.color) ? lookColors.get(b.color) : 99;
            // Son boş durak dolduruluyorsa sıranın önündeki renkle eşleşmesi gerekir
            if (emptyCount === 1 && dist > 0) continue;
            // Öncelik: doğrudan binen > yakında binecek / onu açan > daha küçük durak işgali
            let score = dist === 0 ? 0 : dist * 10 + b.len;
            if (unblocks[i] > 0) score -= unblocks[i] * 8;
            candidates.push({ id: i, score });
        }
        candidates.sort((a, b) => a.score - b.score);

        for (const cand of candidates) {
            const next = stepNode(node, cand.id);
            if (!next) continue;
            path.push(cand.id);
            if (dfs(next)) return true;
            path.pop();
        }
        return false;
    }

    return dfs(startNode) ? path : null;
}

/** Rastgele oynayanın bölümü kazanma oranını ölçer (0..1) */
export function randomPlayWinRate(level, trials = 80, seed = 1) {
    let s = (seed >>> 0) || 1;
    const rnd = () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 4294967296; };
    let wins = 0;
    for (let t = 0; t < trials; t++) {
        let st = createBusState(level, 1);
        while (true) {
            const status = gameStatus(st);
            if (status.won) { wins++; break; }
            if (status.stuck) break;
            const occ = buildOccupancy(st.cols, st.rows, st.buses);
            const free = [];
            for (const b of st.buses) if (!b.out && checkExit(st, b.id, occ).clear) free.push(b.id);
            if (!free.length) break;
            const pick = free[Math.floor(rnd() * free.length)];
            const res = tapBus(st, pick);
            if (!res.ok) break;
            st = res.state;
        }
    }
    return wins / trials;
}
