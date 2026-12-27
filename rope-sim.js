// İp Çözme oyununun fiziği ve bölümleri (DOM'suz). Her ip bir boncuk dizisidir: boncuklar birbirine bağlı, ipler birbirinin içinden geçemez.
// Eksenler: x sağa, y tahtanın yukarısına, z tahtadan dışarı. İpin iki ucu tahtanın kenarındaki deliklere takılıdır.
//
// Bölüm, düğümsüz iplerin uçları rastgele taşınarak üretilir. Her taşıma ucu öbür iplerin üstünden geçirir ve tersine çevrilebilir;
// bu yüzden her bölümün çözümü vardır.
import { seededRandom, shuffle } from "./sudoku.js";

export const RADIUS = 0.17;
export const NODES = 40;
export const HALF = { x: 2.55, y: 3.45 };
export const PEG_Z = 0.42;          // takılı ucun yüksekliği
const LIFT_Z = 1.9;                 // taşınan ucun yüksekliği
const SUBSTEPS = 3, ITERATIONS = 4;
const GRAVITY = 0.0032, DAMP = 0.84, MAX_MOVE = 0.06, END_SPEED = 0.085;
const REACH = RADIUS * 2 + 0.2;      // bir karede temas edebilecek boncuklar
const PEG_R = 0.36;                 // takılı uçların yanından geçen ip bu kadar uzak durur
const N3 = NODES * 3;

/** Oval kenardaki delikler, eşit aralıklı. Kenar her yerde dışbükey olduğundan iki delik arasındaki düz ip aradaki uçların iç tarafından geçer. */
export function ringSpots(count) {
    const STEPS = 720, point = (k) => { const t = k / STEPS * Math.PI * 2; return [Math.sin(t) * HALF.x, Math.cos(t) * HALF.y]; };
    const along = [0];
    for (let k = 1; k <= STEPS; k++) { const [p, q] = [point(k - 1), point(k)]; along.push(along[k - 1] + Math.hypot(p[0] - q[0], p[1] - q[1])); }
    let k = 0;
    return Array.from({ length: count }, (_, i) => {
        const at = (i + 0.5) / count * along[STEPS];
        while (along[k] < at) k++;
        return point(k);
    });
}

export class RopeSim {
    /** ropes: [{ a, b, p? }] a ve b delik numarası, p kayıtlı boncuk konumları */
    constructor(spots, ropes) {
        this.spots = spots;
        this.ropes = ropes.map((r, id) => this.lay(id, r));
        this.moving = null;         // { rope, end, from, to, path, step }
    }
    lay(id, { a, b, p, gone }) {
        const x = new Float32Array(N3);
        if (p?.length === N3) x.set(p);
        else {
            const [ax, ay] = this.spots[a], [bx, by] = this.spots[b];
            for (let i = 0; i < NODES; i++) {
                const t = i / (NODES - 1);
                x.set([ax + (bx - ax) * t, ay + (by - ay) * t, RADIUS + id * 0.01], i * 3);
            }
        }
        const rope = { id, a, b, gone: Boolean(gone), x, old: Float32Array.from(x), rest: 0 };
        rope.rest = this.length(rope) / (NODES - 1);
        return rope;
    }
    length({ x }) {
        let sum = 0;
        for (let i = 3; i < N3; i += 3) sum += Math.hypot(x[i] - x[i - 3], x[i + 1] - x[i - 2], x[i + 2] - x[i - 1]);
        return sum;
    }
    get live() { return this.ropes.filter(r => !r.gone); }
    freeSpots() {
        const used = new Set(this.live.flatMap(r => [r.a, r.b]));
        return this.spots.map((_, i) => i).filter(i => !used.has(i));
    }
    ropeAt(spot) {
        const rope = this.live.find(r => r.a === spot || r.b === spot);
        return rope ? { rope, end: rope.a === spot ? 'a' : 'b' } : null;
    }
    snapshot() { return this.ropes.map(r => ({ a: r.a, b: r.b, gone: r.gone, p: r.gone ? [] : Array.from(r.x, v => Math.round(v * 1000) / 1000) })); }

    /** Ucu havada tutar (parmak altında); hedef { x, y } tahta düzlemindedir */
    hold(rope, end, target = null) {
        const i = end === 'a' ? 0 : N3 - 3;
        this.moving = { rope, end, i, held: true, target: target || { x: rope.x[i], y: rope.x[i + 1] }, to: null };
    }
    /** Tutulan ya da duran ucu deliğe götürür */
    drop(rope, end, spot) {
        const i = end === 'a' ? 0 : N3 - 3;
        this.moving = { rope, end, i, held: false, target: { x: this.spots[spot][0], y: this.spots[spot][1] }, to: spot };
        rope[end] = spot;
    }
    moveEnd() {
        const m = this.moving;
        if (!m) return;
        const { x } = m.rope, i = m.i, dx = m.target.x - x[i], dy = m.target.y - x[i + 1], far = Math.hypot(dx, dy);
        // Önce yükselir, öbür iplerin üstünden geçer, deliğin üstünde alçalır
        const goal = m.held || far > 0.05 ? LIFT_Z : PEG_Z, dz = goal - x[i + 2];
        x[i + 2] += Math.sign(dz) * Math.min(Math.abs(dz), END_SPEED);
        if (far > 0 && x[i + 2] > LIFT_Z * 0.7) {
            const go = Math.min(far, END_SPEED) / far;
            x[i] += dx * go;
            x[i + 1] += dy * go;
        }
        if (!m.held && far < 1e-4 && Math.abs(x[i + 2] - PEG_Z) < 1e-4) this.moving = null;
    }
    tick() {
        const live = this.live;
        // Yakın boncuklar kare başına bir kez aranır
        const pairs = this.findPairs(live), pegs = this.pegs(live);
        for (let s = 0; s < SUBSTEPS; s++) {
            this.moveEnd();
            live.forEach(r => this.glide(r));
            for (let k = 0; k < ITERATIONS; k++) {
                live.forEach(r => this.pull(r));
                this.collide(live, pairs);
                live.forEach(r => this.ground(r, pegs));
            }
        }
    }
    glide(r) {
        const { x, old } = r, m = this.moving?.rope === r ? this.moving : null;
        for (const i of [0, 1, 2, N3 - 3, N3 - 2, N3 - 1]) old[i] = x[i];
        for (let i = 3; i < N3 - 3; i += 3) {
            // Taşınan ipin uca yakın kısmı da yükselir ki öbür iplerin üstünden aşsın; altta kalan yer zaten yukarıdaki ipe takılır
            const near = m ? Math.max(0, 1 - Math.abs(m.i - i) / N3 * 1.15) : 0;
            const lift = near ? GRAVITY * (1 + 1.5 * near) * (x[i + 2] < LIFT_Z * near ? 1 : 0) : 0;
            for (let k = 0; k < 3; k++) {
                let v = (x[i + k] - old[i + k]) * DAMP;
                if (k === 2) v += lift - GRAVITY;
                old[i + k] = x[i + k];
                x[i + k] += Math.max(-MAX_MOVE, Math.min(MAX_MOVE, v));
            }
        }
        // İp gergin durmak ister; engele takılıysa boyu zorla kısalmaz, yalnızca hafif çeker
        const chord = Math.hypot(x[0] - x[N3 - 3], x[1] - x[N3 - 2], x[2] - x[N3 - 1]);
        const goal = Math.max(chord * 1.012, this.length(r) * 0.965) / (NODES - 1);
        r.rest += Math.max(-0.0016, Math.min(0.006, goal - r.rest));
    }
    pull({ x, rest }) {
        const link = (i, first) => {
            const dx = x[i] - x[i - 3], dy = x[i + 1] - x[i - 2], dz = x[i + 2] - x[i - 1];
            const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
            const slack = (len - rest) / len * (len > rest ? 1 : 0.35);
            const lead = first ? 0 : i === N3 - 3 ? 1 : 0.5, tail = i === N3 - 3 ? 0 : first ? 1 : 0.5;
            x[i - 3] += dx * slack * lead; x[i - 2] += dy * slack * lead; x[i - 1] += dz * slack * lead;
            x[i] -= dx * slack * tail; x[i + 1] -= dy * slack * tail; x[i + 2] -= dz * slack * tail;
        };
        for (let i = 3; i < N3; i += 3) link(i, i === 3);
        for (let i = N3 - 3; i >= 3; i -= 3) link(i, i === 3);
        // Keskin kırılma olmasın
        for (let i = 3; i < N3 - 3; i += 3) for (let k = 0; k < 3; k++) x[i + k] += ((x[i + k - 3] + x[i + k + 3]) / 2 - x[i + k]) * 0.06;
    }
    findPairs(live) {
        const grid = this.grid ||= new Map(), out = this.pairs ||= [];
        grid.clear();
        out.length = 0;
        live.forEach(({ x }, n) => {
            for (let i = 0; i < NODES; i++) {
                const key = (Math.floor(x[i * 3] / REACH) + 64) * 256 + Math.floor(x[i * 3 + 1] / REACH) + 64;
                const list = grid.get(key);
                if (list) list.push(n * NODES + i); else grid.set(key, [n * NODES + i]);
            }
        });
        const add = (p, q) => {
            const n = Math.floor(p / NODES), m = Math.floor(q / NODES), i = p % NODES, j = q % NODES;
            if (n === m && Math.abs(i - j) < 5) return;
            const a = live[n].x, b = live[m].x, dx = a[i * 3] - b[j * 3], dy = a[i * 3 + 1] - b[j * 3 + 1], dz = a[i * 3 + 2] - b[j * 3 + 2];
            if (dx * dx + dy * dy + dz * dz < REACH * REACH) out.push(p, q);
        };
        for (const [key, list] of grid) {
            for (let u = 0; u < list.length; u++) for (let v = u + 1; v < list.length; v++) add(list[u], list[v]);
            for (const other of [key + 1, key + 255, key + 256, key + 257]) {
                const next = grid.get(other);
                if (next) for (const p of list) for (const q of next) add(p, q);
            }
        }
        return out;
    }
    collide(live, pairs) {
        const min = RADIUS * 2;
        for (let k = 0; k < pairs.length; k += 2) {
            const p = pairs[k], q = pairs[k + 1], i = p % NODES, j = q % NODES;
            const a = live[(p - i) / NODES].x, b = live[(q - j) / NODES].x, ai = i * 3, bi = j * 3;
            const dx = a[ai] - b[bi], dy = a[ai + 1] - b[bi + 1], dz = a[ai + 2] - b[bi + 2], d2 = dx * dx + dy * dy + dz * dz;
            if (d2 >= min * min || d2 < 1e-9) continue;
            const aPin = i === 0 || i === NODES - 1, bPin = j === 0 || j === NODES - 1;
            if (aPin && bPin) continue;
            const len = Math.sqrt(d2), push = (min - len) / len, sa = aPin ? 0 : bPin ? 1 : 0.5, sb = bPin ? 0 : aPin ? 1 : 0.5;
            a[ai] += dx * push * sa; a[ai + 1] += dy * push * sa; a[ai + 2] += dz * push * sa;
            b[bi] -= dx * push * sb; b[bi + 1] -= dy * push * sb; b[bi + 2] -= dz * push * sb;
        }
    }
    pegs(live) {
        return live.flatMap(o => ['a', 'b'].filter(e => !(this.moving?.rope === o && this.moving.end === e)).map(e => ({ o, x: this.spots[o[e]][0], y: this.spots[o[e]][1] })))
            .map(p => { const d = Math.hypot(p.x / HALF.x ** 2, p.y / HALF.y ** 2); return { ...p, inX: -p.x / HALF.x ** 2 / d, inY: -p.y / HALF.y ** 2 / d }; });
    }
    ground(r, pegs) {
        const { x } = r;
        for (let i = 3; i < N3 - 3; i += 3) {
            if (x[i + 2] < RADIUS) x[i + 2] = RADIUS;
            if (x[i + 2] > PEG_Z + 0.35) continue;
            for (const peg of pegs) {
                if (peg.o === r) continue;
                const dx = x[i] - peg.x, dy = x[i + 1] - peg.y;
                if (dx > PEG_R || dx < -PEG_R || dy > PEG_R || dy < -PEG_R) continue;
                const d = Math.hypot(dx, dy);
                // Ucun dış tarafında kalan ip, ucun üstünden içeri alınır (dolanmış sayılmasın)
                if (d < PEG_R && dx * peg.inX + dy * peg.inY < 0) {
                    x[i] += peg.inX * 0.03; x[i + 1] += peg.inY * 0.03;
                    x[i + 2] = Math.min(PEG_Z + 0.36, x[i + 2] + 0.05);
                } else if (d < PEG_R && d > 1e-6) { x[i] = peg.x + dx / d * PEG_R; x[i + 1] = peg.y + dy / d * PEG_R; }
            }
        }
    }
    /** En hızlı boncuğun hızı; dinlenmeyi anlamak için */
    speed() {
        let top = 0;
        this.live.forEach(({ x, old }) => { for (let i = 0; i < N3; i++) top = Math.max(top, Math.abs(x[i] - old[i])); });
        return top;
    }
    /** İpin öbür iplerle kesişmeleri, a ucundan b ucuna: [{ rope, over, at }] */
    crossings(r) {
        const out = [], { x } = r;
        this.live.forEach(o => {
            if (o === r) return;
            for (let i = 0; i < N3 - 3; i += 3) for (let j = 0; j < N3 - 3; j += 3) {
                const hit = cross(x, i, o.x, j);
                if (hit) out.push({ rope: o.id, over: hit.over, at: i / 3 + hit.t });
            }
        });
        return out.sort((p, q) => p.at - q.at);
    }
    /** Dolanmamış ip: aynı ipin iki kez yalnızca üstünden (ya da altından) geçmek düğüm değildir, kaydırınca açılır */
    isFree(r) { return shorten(this.crossings(r)).length === 0; }
    tangles() { return this.live.reduce((n, r) => n + shorten(this.crossings(r)).length, 0) / 2; }
    /** Durana kadar ilerletir, arada `rest` ile nefes verir */
    async calmDown(max, rest) {
        for (let k = 0, calm = 0; k < max && calm < 6; k++) {
            this.tick();
            calm = !this.moving && this.speed() < 0.005 ? calm + 1 : 0;
            if (k % 8 === 7) await rest();
        }
    }
    settle(max = 260) {
        for (let k = 0, calm = 0; k < max && calm < 8; k++) { this.tick(); calm = !this.moving && this.speed() < 0.0035 ? calm + 1 : 0; }
    }
}

function cross(a, i, b, j) {
    const ax = a[i], ay = a[i + 1], bx = a[i + 3] - ax, by = a[i + 4] - ay, cx = b[j], cy = b[j + 1], dx = b[j + 3] - cx, dy = b[j + 4] - cy;
    if (Math.abs(ax - cx) > 1 || Math.abs(ay - cy) > 1) return null;
    const det = bx * dy - by * dx;
    if (Math.abs(det) < 1e-9) return null;
    const t = ((cx - ax) * dy - (cy - ay) * dx) / det, u = ((cx - ax) * by - (cy - ay) * bx) / det;
    if (t < 0 || t >= 1 || u < 0 || u >= 1) return null;
    return { t, over: a[i + 2] + (a[i + 5] - a[i + 2]) * t > b[j + 2] + (b[j + 5] - b[j + 2]) * u };
}

// ---------- İpucu ----------
// Uç, öbür iplerin üstünden düz gider: ipin kesişme listesine "üstünde" kesişmeler eklenir, yan yana gelen aynı kesişmeler birbirini götürür.
function shorten(list) {
    const out = [];
    list.forEach(c => { const last = out.at(-1); if (last && last.rope === c.rope && last.over === c.over) out.pop(); else out.push(c); });
    return out;
}
function planned(sim, rope, end, spot) {
    const word = sim.crossings(rope), list = end === 'b' ? word : word.reverse();
    const from = end === 'b' ? N3 - 3 : 0, line = Float32Array.from([rope.x[from], rope.x[from + 1], 9, sim.spots[spot][0], sim.spots[spot][1], 9]);
    const added = [];
    sim.live.forEach(o => {
        if (o === rope) return;
        for (let j = 0; j < N3 - 3; j += 3) { const hit = cutLong(line, o.x, j); if (hit !== null) added.push({ rope: o.id, over: true, at: hit }); }
    });
    return shorten([...shorten(list), ...added.sort((p, q) => p.at - q.at)]);
}
function cutLong(l, b, j) {
    const bx = l[3] - l[0], by = l[4] - l[1], cx = b[j], cy = b[j + 1], dx = b[j + 3] - cx, dy = b[j + 4] - cy, det = bx * dy - by * dx;
    if (Math.abs(det) < 1e-9) return null;
    const t = ((cx - l[0]) * dy - (cy - l[1]) * dx) / det, u = ((cx - l[0]) * by - (cy - l[1]) * bx) / det;
    return t >= 0 && t < 1 && u >= 0 && u < 1 ? t : null;
}
/** Bir ipi hemen kurtaran taşıma varsa odur: { rope, end, spot } ya da null. `failed`: denenip kurtarmayanlar (moveKey) */
export const moveKey = (rope, end, spot) => `${rope.id}${end}${spot}`;
export function freeingMove(sim, failed = new Set()) {
    const spots = sim.freeSpots(), options = [];
    sim.live.forEach(rope => ['a', 'b'].forEach(end => spots.forEach(spot => {
        if (!failed.has(moveKey(rope, end, spot)) && planned(sim, rope, end, spot).length === 0) options.push({ rope, end, spot, far: Math.hypot(sim.spots[spot][0] - sim.spots[rope[end]][0], sim.spots[spot][1] - sim.spots[rope[end]][1]) });
    })));
    return options.sort((p, q) => p.far - q.far)[0] || null;
}
/**
 * Çözüm yolu: bölümü kuran taşımaların tersi, [ip, uç, delik] sırayla. Oyuncu taşıdıkça yaptığının tersi başa eklenir;
 * yol izlenirse bölüm her durumda çözülür.
 */
export function addToPath(path, id, end, from) {
    const [first] = path;
    return first && first[0] === id && first[1] === end ? path : [[id, end, from], ...path];
}
export function followPath(sim, path) {
    let rest = path;
    while (rest.length) {
        const [id, end, spot] = rest[0], rope = sim.ropes[id];
        if (!rope.gone && rope[end] !== spot && sim.freeSpots().includes(spot)) return { rope, end, spot, rest: rest.slice(1) };
        rest = rest.slice(1);
    }
    return null;
}

// ---------- Bölüm ----------
// Kesişmeyen rastgele diziliş: delikler rastgele seçilir, uçlar açılan ve kapanan ayraçlar gibi eşlenir
function openLayout(count, spots, random) {
    const used = shuffle(Array.from({ length: spots }, (_, i) => i), random).slice(0, count * 2).sort((p, q) => p - q), open = [], ropes = [];
    used.forEach((spot, i) => {
        const left = used.length - i;
        if (open.length && (open.length >= left || random() < 0.45)) ropes.push({ a: open.pop(), b: spot });
        else open.push(spot);
    });
    return shuffle(ropes, random);
}

async function solves(spots, ropes, path, rest) {
    const sim = new RopeSim(ringSpots(spots), ropes);
    for (let turn = 0; turn < 30; turn++) {
        for (let loose; (loose = sim.live.filter(r => sim.isFree(r))).length;) { loose.forEach(r => { r.gone = true; }); await sim.calmDown(40, rest); }
        if (!sim.live.length) return true;
        const next = followPath(sim, path);
        if (!next) return false;
        path = next.rest;
        sim.drop(next.rope, next.end, next.spot);
        await sim.calmDown(220, rest);
    }
    return false;
}

/** Yer yer beklenerek (`rest`) üretilir ki telefon donmasın. { spots, ropes, path } */
export async function createRopes({ ropes: [low, high], spare, tangle }, section, rest = async () => {}) {
    const count = Math.min(high, low + Math.floor((section - 1) / 4));
    const spots = count * 2 + spare;
    for (let salt = 0; ; salt++) {
        const random = seededRandom(section * 9973 + low * 131 + salt * 65537);
        const sim = new RopeSim(ringSpots(spots), openLayout(count, spots, random));
        let path = [], done = false;
        for (let moves = 0; moves < count + 5 && !done; moves++) {
            const loose = sim.live.filter(r => sim.isFree(r)), options = [];
            // Önce boştaki ipler karışır; her taşıma iki üç kesişme katar ki bölüm okunur kalsın
            (loose.length ? loose : sim.live).forEach(rope => ['a', 'b'].forEach(end => sim.freeSpots().forEach(spot => {
                const n = planned(sim, rope, end, spot).length;
                if (!(path[0]?.[0] === rope.id && path[0][1] === end)) options.push({ rope, end, spot, n: random() * 1.4 - Math.abs(n - 2.4) });
            })));
            if (!options.length) break;
            const { rope, end, spot } = options.sort((p, q) => q.n - p.n)[0];
            path = addToPath(path, rope.id, end, rope[end]);
            sim.drop(rope, end, spot);
            await sim.calmDown(220, rest);
            done = sim.live.every(r => !sim.isFree(r)) && sim.tangles() >= count * tangle;
        }
        // Oyuncuya verilmeden önce bölüm baştan sona çözülür; çözülemeyen atılır
        if (done && await solves(spots, sim.snapshot(), path, rest)) return { spots, ropes: sim.snapshot(), path };
        if (salt > 40) throw new Error('Bölüm üretilemedi');
    }
}
