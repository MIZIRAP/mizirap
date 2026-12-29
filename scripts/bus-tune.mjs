// Otobüs Durağı bölüm üretici ve zorluk ayarlayıcı.
// Her zorluk için 40 çözülebilir bölüm üretir, rastgele oynayanın kazanma oranını ölçer ve kolaydan zora sıralar.
// Çalıştırma: node scripts/bus-tune.mjs > bus-levels.js
import {
    SEATS_BY_LEN, DIRS, busCells, busFront, encodeLevel, decodeLevel,
    createBusState, tapBus, gameStatus, validateParity, solveBus, randomPlayWinRate
} from "../bus-core.js";

export const TIER_SPECS = {
    kolay: { cols: 6, rows: 7, buses: [8, 10], colors: 4, stops: 5, hidden: 0, mix: 0.42, minBlocked: 0.35, minWaves: 2, lens: [2, 2, 2, 3, 3, 4], seedBase: 10000 },
    orta: { cols: 7, rows: 8, buses: [13, 15], colors: 5, stops: 5, hidden: 0, mix: 0.56, minBlocked: 0.45, minWaves: 3, lens: [2, 2, 3, 3, 3, 4], seedBase: 20000 },
    zor: { cols: 7, rows: 9, buses: [16, 18], colors: 6, stops: 4, hidden: 0, mix: 0.68, minBlocked: 0.52, minWaves: 3, lens: [2, 2, 2, 3, 3, 4], seedBase: 30000 },
    usta: { cols: 8, rows: 9, buses: [18, 20], colors: 7, stops: 4, hidden: 0.45, mix: 0.72, minBlocked: 0.55, minWaves: 3, lens: [2, 2, 2, 3, 3, 4], seedBase: 40000 }
};

function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 4294967296; };
}

function peelOrder(cols, rows, buses, rnd) {
    const out = new Uint8Array(buses.length);
    const grid = new Int16Array(cols * rows);
    const order = [];
    let waves = 0, firstFree = 0;

    while (order.length < buses.length) {
        grid.fill(-1);
        for (let i = 0; i < buses.length; i++) {
            if (out[i]) continue;
            for (const [c, r] of busCells(buses[i])) grid[r * cols + c] = i;
        }
        const free = [];
        for (let i = 0; i < buses.length; i++) {
            if (out[i]) continue;
            const [dc, dr] = DIRS[buses[i].dir];
            let [c, r] = busFront(buses[i]);
            let clear = true;
            while (true) {
                c += dc; r += dr;
                if (c < 0 || c >= cols || r < 0 || r >= rows) break;
                if (grid[r * cols + c] >= 0) { clear = false; break; }
            }
            if (clear) free.push(i);
        }
        if (!free.length) return null;
        if (waves === 0) firstFree = free.length;
        waves++;
        // Dalga içi rastgele bir otobüsü çıkar (sıralamayı çeşitlendirir)
        const pick = free[Math.floor(rnd() * free.length)];
        out[pick] = 1;
        order.push(pick);
    }
    return { order, waves, firstFree };
}

function countWaves(cols, rows, buses) {
    const out = new Uint8Array(buses.length);
    const grid = new Int16Array(cols * rows);
    let left = buses.length, waves = 0, firstFree = 0;
    while (left > 0) {
        grid.fill(-1);
        for (let i = 0; i < buses.length; i++) {
            if (out[i]) continue;
            for (const [c, r] of busCells(buses[i])) grid[r * cols + c] = i;
        }
        const free = [];
        for (let i = 0; i < buses.length; i++) {
            if (out[i]) continue;
            const [dc, dr] = DIRS[buses[i].dir];
            let [c, r] = busFront(buses[i]);
            let clear = true;
            while (true) {
                c += dc; r += dr;
                if (c < 0 || c >= cols || r < 0 || r >= rows) break;
                if (grid[r * cols + c] >= 0) { clear = false; break; }
            }
            if (clear) free.push(i);
        }
        if (!free.length) return null;
        if (waves === 0) firstFree = free.length;
        for (const i of free) { out[i] = 1; left--; }
        waves++;
    }
    return { waves, firstFree };
}

function packBuses(spec, count, rnd) {
    const { cols, rows, lens } = spec;
    const grid = new Int16Array(cols * rows).fill(-1);
    const buses = [];
    const targets = Array.from({ length: count }, () => lens[Math.floor(rnd() * lens.length)]);
    // Büyük otobüsleri önce yerleştir ki sıkı otopark rahat dolsun
    targets.sort((a, b) => b - a);

    for (const len of targets) {
        const spots = [];
        for (const horiz of [true, false]) {
            const maxC = horiz ? cols - len : cols - 1;
            const maxR = horiz ? rows - 1 : rows - len;
            for (let r = 0; r <= maxR; r++) for (let c = 0; c <= maxC; c++) {
                let ok = true;
                for (let k = 0; k < len; k++) {
                    if (grid[(r + (horiz ? 0 : k)) * cols + (c + (horiz ? k : 0))] >= 0) { ok = false; break; }
                }
                if (ok) spots.push([c, r, horiz]);
            }
        }
        if (!spots.length) return null;
        const [c, r, horiz] = spots[Math.floor(rnd() * spots.length)];
        const dir = horiz ? (rnd() < 0.5 ? 'L' : 'R') : (rnd() < 0.5 ? 'U' : 'D');
        const id = buses.length;
        buses.push({ id, c, r, len, dir, color: 0, cap: SEATS_BY_LEN[len], hidden: false });
        for (let k = 0; k < len; k++) grid[(r + (horiz ? 0 : k)) * cols + (c + (horiz ? k : 0))] = id;
    }

    // Kilitli döngü varsa yönü çevrilince önü açılan bir otobüsü seçip kilidi kır
    const flip = { L: 'R', R: 'L', U: 'D', D: 'U' };
    for (let fix = 0; fix < 40; fix++) {
        const info = countWaves(cols, rows, buses);
        if (info) return { buses, ...info };
        const out = new Uint8Array(buses.length);
        let progress = true;
        while (progress) {
            progress = false;
            grid.fill(-1);
            for (let i = 0; i < buses.length; i++) if (!out[i]) for (const [c, r] of busCells(buses[i])) grid[r * cols + c] = i;
            for (let i = 0; i < buses.length; i++) {
                if (out[i]) continue;
                const [dc, dr] = DIRS[buses[i].dir];
                let [c, r] = busFront(buses[i]);
                let clear = true;
                while (true) {
                    c += dc; r += dr;
                    if (c < 0 || c >= cols || r < 0 || r >= rows) break;
                    if (grid[r * cols + c] >= 0) { clear = false; break; }
                }
                if (clear) { out[i] = 1; progress = true; }
            }
        }
        const stuck = [], breakers = [];
        for (let i = 0; i < buses.length; i++) {
            if (out[i]) continue;
            stuck.push(i);
            const testDir = flip[buses[i].dir];
            const [dc, dr] = DIRS[testDir];
            let [c, r] = busFront({ ...buses[i], dir: testDir });
            let clear = true;
            while (true) {
                c += dc; r += dr;
                if (c < 0 || c >= cols || r < 0 || r >= rows) break;
                if (grid[r * cols + c] >= 0) { clear = false; break; }
            }
            if (clear) breakers.push(i);
        }
        const pool = breakers.length ? breakers : stuck;
        const pick = pool[Math.floor(rnd() * pool.length)];
        buses[pick].dir = flip[buses[pick].dir];
    }
    return null;
}

/** Geçerli bir çıkış sırasından durak taşmadan çözülebilen yolcu sırası kurar */
function buildQueueFromOrder(buses, order, stops, mix, rnd) {
    const active = [];
    const queue = [];
    let oi = 0;
    const maxHold = Math.max(2, Math.min(stops - 1, Math.round(1 + mix * (stops - 1))));

    const emitChunk = (entry, maxCount) => {
        const n = Math.min(entry.left, maxCount);
        for (let k = 0; k < n; k++) queue.push(entry.color);
        entry.left -= n;
    };

    while (oi < order.length || active.length > 0) {
        while (oi < order.length && active.length < maxHold) {
            const b = buses[order[oi++]];
            active.push({ color: b.color, left: b.cap });
        }
        if (!active.length) break;
        // Durak dolduysa ya da sıra bittiyse en az bir otobüsü tamamen doldurup kaldır
        const needClear = oi < order.length ? active.length >= maxHold : true;
        if (needClear) {
            const victimIdx = rnd() < mix ? Math.floor(rnd() * active.length) : 0;
            const victim = active[victimIdx];
            while (victim.left > 0) {
                // Karıştırma oranına göre diğer duraktaki otobüslere de yolcu serpiştir
                if (active.length > 1 && rnd() < mix * 0.65) {
                    const other = active[Math.floor(rnd() * active.length)];
                    if (other !== victim && other.left > 1) {
                        emitChunk(other, 1 + Math.floor(rnd() * Math.min(2, other.left - 1)));
                    }
                }
                emitChunk(victim, 1 + Math.floor(rnd() * (mix > 0.6 ? 2 : 3)));
            }
            active.splice(victimIdx, 1);
        }
    }
    return queue;
}

export function generateCandidate(tier, seed) {
    const spec = TIER_SPECS[tier];
    const rnd = makeRng(seed);
    const count = spec.buses[0] + Math.floor(rnd() * (spec.buses[1] - spec.buses[0] + 1));
    const packed = packBuses(spec, count, rnd);
    if (!packed) return null;
    const { buses, waves, firstFree } = packed;
    const blockedRatio = (buses.length - firstFree) / buses.length;
    if (waves < spec.minWaves || blockedRatio < spec.minBlocked) return null;

    // Dengeli renk dağılımı (her renkten en az bir otobüs)
    const colorPool = [];
    for (let i = 0; i < buses.length; i++) colorPool.push(i % spec.colors);
    for (let i = colorPool.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [colorPool[i], colorPool[j]] = [colorPool[j], colorPool[i]];
    }
    buses.forEach((b, i) => { b.color = colorPool[i]; });

    // Usta'da ilk başta önü kapalı otobüslerin bir kısmını gizli (?) yap
    if (spec.hidden > 0) {
        const occ = new Int16Array(spec.cols * spec.rows).fill(-1);
        for (const b of buses) for (const [c, r] of busCells(b)) occ[r * spec.cols + c] = b.id;
        const blocked = [];
        for (const b of buses) {
            const [dc, dr] = DIRS[b.dir];
            let [c, r] = busFront(b);
            let clear = true;
            while (true) {
                c += dc; r += dr;
                if (c < 0 || c >= spec.cols || r < 0 || r >= spec.rows) break;
                if (occ[r * spec.cols + c] >= 0) { clear = false; break; }
            }
            if (!clear) blocked.push(b);
        }
        const hideCount = Math.max(3, Math.round(blocked.length * spec.hidden));
        for (let i = blocked.length - 1; i > 0; i--) {
            const j = Math.floor(rnd() * (i + 1));
            [blocked[i], blocked[j]] = [blocked[j], blocked[i]];
        }
        for (let i = 0; i < Math.min(hideCount, blocked.length); i++) blocked[i].hidden = true;
    }

    const peeled = peelOrder(spec.cols, spec.rows, buses, rnd);
    if (!peeled) return null;
    const queue = buildQueueFromOrder(buses, peeled.order, spec.stops, spec.mix, rnd);
    const level = { cols: spec.cols, rows: spec.rows, stops: spec.stops, buses, queue };
    if (!validateParity(level)) return null;

    // Çıkış sırasını kurallarla doğrula
    let st = createBusState(level, 1);
    for (const id of peeled.order) {
        const res = tapBus(st, id);
        if (!res.ok) return null;
        st = res.state;
    }
    if (!gameStatus(st).won) return null;

    // Çözücünün de hızlı çözebildiğini doğrula (ipucu için)
    const solved = solveBus(createBusState(level, 1), { limit: 18000 });
    if (!solved) return null;

    const code = encodeLevel(level);
    // Ayna görüntüsünü de doğrula
    const mirrored = decodeLevel(code, { mirror: true });
    if (!validateParity(mirrored) || !solveBus(createBusState(mirrored, 41), { limit: 18000 })) return null;

    const winRate = randomPlayWinRate(level, 50, seed ^ 0x9e3779b9);
    return { code, winRate, waves, buses: buses.length, pax: queue.length };
}

export function tuneTier(tier, want = 40, poolSize = 110) {
    const base = TIER_SPECS[tier].seedBase;
    const found = [];
    const seen = new Set();
    for (let s = 1; found.length < poolSize && s < 4000; s++) {
        const cand = generateCandidate(tier, base + s * 37);
        if (!cand || seen.has(cand.code)) continue;
        seen.add(cand.code);
        found.push(cand);
    }
    // Kolaydan zora sırala (yüksek rastgele kazanma oranı önce)
    found.sort((a, b) => b.winRate - a.winRate || a.waves - b.waves);
    if (found.length <= want) return found;
    // Aralıktan dengeli 40 bölüm seç
    const picked = [];
    for (let i = 0; i < want; i++) {
        const idx = Math.round(i * (found.length - 1) / (want - 1));
        picked.push(found[idx]);
    }
    return picked;
}

if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('bus-tune.mjs')) {
    const tiers = process.argv.slice(2);
    const list = tiers.length ? tiers : Object.keys(TIER_SPECS);
    console.log('// Otobüs Durağı bölümleri: scripts/bus-tune.mjs üretti. Her zorlukta 40 bölüm, kolaydan zora dizili.');
    console.log('// Biçim: "sütun,satır,durak|otobüsler|yolcu_sırası". 40\'tan sonra yatay ayna görüntüsüyle sürer.');
    console.log('export const BUS_LEVELS = {');
    for (const tier of list) {
        const items = tuneTier(tier, 40, 110);
        const minR = items.at(-1)?.winRate ?? 0, maxR = items[0]?.winRate ?? 0;
        console.error(`${tier}: ${items.length} bölüm, rastgele kazanma ${(maxR * 100).toFixed(0)}% -> ${(minR * 100).toFixed(0)}%`);
        console.log(`    ${tier}: [`);
        items.forEach((it, i) => console.log(`        '${it.code}'${i < items.length - 1 ? ',' : ''}`));
        console.log(`    ]${tier === list.at(-1) ? '' : ','}`);
    }
    console.log('};');
}
