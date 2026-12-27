// İp Çözme'nin görünen fiziği (DOM'suz). Hangi ipin kurtulduğuna rope-braid.js karar verir; burası ipleri gerer, birbirine değdirir, sarkıtır.
// Eksenler: x sağa, y yukarı, z oyuncuya doğru. İplerin üst ucu çubukta sabittir, alt ucu rafta bir yere takılıdır.
export const RADIUS = 0.165;
export const NODES = 48;
export const TOP_Y = 3.65, END_Y = -3.95, REST_Z = 0.62, LIFT_Z = 2.7;
const SUBSTEPS = 3, ITERATIONS = 4, DAMP = 0.82, MAX_MOVE = 0.06, END_SPEED = 0.09;
const REACH = RADIUS * 2 + 0.2, BACK_Z = -0.45;
const N3 = NODES * 3;

/** Yan yana `count` yerin x konumu */
export const slotX = (i, count) => (i - (count - 1) / 2) * Math.min(0.98, 5.7 / (count - 1));
const topX = (k, count) => (k - (count - 1) / 2) * Math.min(0.72, 5.0 / (count - 1));

export class RopeSim {
    /** state: { slots, word } (rope-braid.js), places: alttaki yer sayısı */
    constructor(state, places) {
        this.places = places;
        this.count = state.slots.length;
        this.ropes = state.slots.map((slot, id) => ({ id, slot, gone: slot < 0, x: new Float32Array(N3), old: new Float32Array(N3), rest: 0 }));
        this.moving = null;         // { rope, held, target: { x, y } }
        this.lay(state);
    }
    get live() { return this.ropes.filter(r => !r.gone); }
    /** İpleri kesişme listesinden baştan dizer: her kesişme bir katta, önden geçen öne çıkar */
    lay({ slots, word }) {
        const live = this.live, order = live.map(r => r.id), depth = new Map(order.map(id => [id, 0])), rows = [];
        // İlgisiz kesişmeler aynı kata sığar
        word.forEach(c => {
            const row = Math.max(depth.get(c[0]), depth.get(c[1]));
            (rows[row] ||= []).push(c);
            depth.set(c[0], row + 1);
            depth.set(c[1], row + 1);
        });
        const steps = rows.length, track = new Map(live.map((r, k) => [r.id, [[topX(r.id, this.count), TOP_Y, REST_Z]]]));
        const bottom = [...order].sort((a, b) => slots[a] - slots[b]).map(id => slotX(slots[id], this.places));
        const place = (k, t) => topX(live[k].id, this.count) * (1 - t) + bottom[k] * t;
        rows.forEach((row, n) => {
            const before = new Map(order.map((id, k) => [id, k]));
            row.forEach(([over, under]) => { const p = order.indexOf(over), q = order.indexOf(under); order[p] = under; order[q] = over; });
            const y = (f) => TOP_Y + (END_Y - TOP_Y) * (n + f + 0.5) / (steps + 0.6);
            order.forEach((id, k) => {
                const hit = row.find(c => c[0] === id || c[1] === id), z = !hit ? 0 : hit[0] === id ? 0.27 : -0.27;
                const from = place(before.get(id), (n + 0.5) / (steps + 0.6)), to = place(k, (n + 1.3) / (steps + 0.6));
                track.get(id).push([(from + to) / 2, y(0.4), REST_Z + z]);
                track.get(id).push([to, y(0.85), REST_Z]);
            });
        });
        live.forEach(r => {
            const line = [...track.get(r.id), [slotX(slots[r.id], this.places), END_Y, REST_Z]], at = [0];
            for (let k = 1; k < line.length; k++) at.push(at[k - 1] + Math.hypot(...line[k].map((v, d) => v - line[k - 1][d])));
            for (let i = 0, k = 1; i < NODES; i++) {
                const want = at.at(-1) * i / (NODES - 1);
                while (k < line.length - 1 && at[k] < want) k++;
                const t = Math.min(1, (want - at[k - 1]) / (at[k] - at[k - 1] || 1));
                for (let d = 0; d < 3; d++) r.x[i * 3 + d] = line[k - 1][d] + (line[k][d] - line[k - 1][d]) * t;
            }
            r.old.set(r.x);
            r.rest = at.at(-1) / (NODES - 1);
            r.slot = slots[r.id];
        });
        this.moving = null;
    }
    hold(rope) { this.moving = { rope, held: true, target: { x: rope.x[N3 - 3], y: END_Y + 0.25 } }; }
    drop(rope, slot) { rope.slot = slot; this.moving = { rope, held: false, target: { x: slotX(slot, this.places), y: END_Y } }; }
    moveEnd() {
        const m = this.moving;
        if (!m) return;
        const { x } = m.rope, i = N3 - 3, dx = m.target.x - x[i], dy = m.target.y - x[i + 1], far = Math.hypot(dx, dy);
        const goal = m.held || Math.abs(dx) > 0.04 ? LIFT_Z : REST_Z, dz = goal - x[i + 2];
        x[i + 2] += Math.sign(dz) * Math.min(Math.abs(dz), END_SPEED);
        // Uç önce öne çıkar; öbür iplerin önünden geçer
        if (far > 0 && (x[i + 2] > LIFT_Z * 0.72 || Math.abs(dx) < 0.04)) {
            const go = Math.min(far, END_SPEED) / far;
            x[i] += dx * go;
            x[i + 1] += dy * go;
        }
        if (!m.held && far < 1e-4 && Math.abs(x[i + 2] - REST_Z) < 1e-4) this.moving = null;
    }
    tick() {
        const live = this.live, pairs = this.findPairs(live);
        for (let s = 0; s < SUBSTEPS; s++) {
            this.moveEnd();
            live.forEach(r => this.glide(r));
            for (let k = 0; k < ITERATIONS; k++) {
                live.forEach(r => this.pull(r));
                this.collide(live, pairs);
            }
        }
    }
    glide(r) {
        const { x, old } = r;
        for (const i of [0, 1, 2, N3 - 3, N3 - 2, N3 - 1]) old[i] = x[i];
        for (let i = 3; i < N3 - 3; i++) {
            const v = (x[i] - old[i]) * DAMP;
            old[i] = x[i];
            x[i] += Math.max(-MAX_MOVE, Math.min(MAX_MOVE, v));
        }
        let length = 0;
        for (let i = 3; i < N3; i += 3) length += Math.hypot(x[i] - x[i - 3], x[i + 1] - x[i - 2], x[i + 2] - x[i - 1]);
        const chord = Math.hypot(x[0] - x[N3 - 3], x[1] - x[N3 - 2], x[2] - x[N3 - 1]);
        // Gergin durur; başka ipe dolanmışsa boyu zorla kısalmaz
        const goal = Math.max(chord * 1.004, length * 0.972) / (NODES - 1);
        r.rest += Math.max(-0.0016, Math.min(0.008, goal - r.rest));
    }
    pull({ x, rest }) {
        const link = (i) => {
            const dx = x[i] - x[i - 3], dy = x[i + 1] - x[i - 2], dz = x[i + 2] - x[i - 1], len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
            const slack = (len - rest) / len * (len > rest ? 1 : 0.35), lead = i === 3 ? 0 : i === N3 - 3 ? 1 : 0.5, tail = i === N3 - 3 ? 0 : i === 3 ? 1 : 0.5;
            x[i - 3] += dx * slack * lead; x[i - 2] += dy * slack * lead; x[i - 1] += dz * slack * lead;
            x[i] -= dx * slack * tail; x[i + 1] -= dy * slack * tail; x[i + 2] -= dz * slack * tail;
        };
        for (let i = 3; i < N3; i += 3) link(i);
        for (let i = N3 - 3; i >= 3; i -= 3) link(i);
        for (let i = 3; i < N3 - 3; i += 3) {
            for (let k = 0; k < 3; k++) x[i + k] += ((x[i + k - 3] + x[i + k + 3]) / 2 - x[i + k]) * 0.07;
            if (x[i + 2] < BACK_Z) x[i + 2] = BACK_Z;
        }
    }
    findPairs(live) {
        const grid = this.grid ||= new Map(), out = this.pairs ||= [];
        grid.clear();
        out.length = 0;
        live.forEach(({ x }, n) => {
            for (let i = 0; i < NODES; i++) {
                const key = (Math.floor(x[i * 3] / REACH) + 64) * 256 + Math.floor(x[i * 3 + 1] / REACH) + 64, list = grid.get(key);
                if (list) list.push(n * NODES + i); else grid.set(key, [n * NODES + i]);
            }
        });
        const add = (p, q) => {
            const n = Math.floor(p / NODES), m = Math.floor(q / NODES);
            if (n === m) return;
            const a = live[n].x, b = live[m].x, i = (p % NODES) * 3, j = (q % NODES) * 3, dx = a[i] - b[j], dy = a[i + 1] - b[j + 1], dz = a[i + 2] - b[j + 2];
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
    speed() {
        let top = 0;
        this.live.forEach(({ x, old }) => { for (let i = 0; i < N3; i++) top = Math.max(top, Math.abs(x[i] - old[i])); });
        return top;
    }
    /** Görünen ipler mantıktaki dolanmayla aynı mı (hızlı çekişte ip ipin içinden kaymış olabilir) */
    matches(word) {
        const live = this.live, turns = (a, b) => word.reduce((n, c) => n + ((c[0] === a && c[1] === b) || (c[0] === b && c[1] === a) ? c[2] : 0), 0);
        for (let n = 0; n < live.length; n++) for (let m = n + 1; m < live.length; m++) if (crossSum(live[n].x, live[m].x) !== turns(live[n].id, live[m].id)) return false;
        return true;
    }
}

function crossSum(a, b) {
    let sum = 0;
    for (let i = 0; i < N3 - 3; i += 3) for (let j = 0; j < N3 - 3; j += 3) {
        const ax = a[i], ay = a[i + 1], bx = a[i + 3] - ax, by = a[i + 4] - ay, cx = b[j], cy = b[j + 1];
        if (Math.abs(ax - cx) > 0.9 || Math.abs(ay - cy) > 0.9) continue;
        const dx = b[j + 3] - cx, dy = b[j + 4] - cy, det = bx * dy - by * dx;
        if (Math.abs(det) < 1e-12) continue;
        const t = ((cx - ax) * dy - (cy - ay) * dx) / det, u = ((cx - ax) * by - (cy - ay) * bx) / det;
        if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
        const aFront = a[i + 2] + (a[i + 5] - a[i + 2]) * t > b[j + 2] + (b[j + 5] - b[j + 2]) * u;
        sum += Math.sign(det) * (aFront ? -1 : 1);
    }
    return sum;
}
