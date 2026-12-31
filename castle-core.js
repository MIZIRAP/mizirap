// Kale Nöbeti'nin kuralları: haritalar, dalgalar, yapılar, okçu, düşmanlar. DOM ve 3B yok; ekran, testler ve ayar betiği ortak kullanır.
// Yer birimi metre gibidir: x sağa, z oyuncuya doğru artar. Kale z = 0'dadır, düşmanlar yolun öteki ucundan gelir.

export const TIERS = ['kolay', 'orta', 'zor', 'usta'];
export const PER_TIER = 10;
export const STEP = 1 / 30;
export const FIELD = { x: 9.3, top: 3.4, bottom: 35.5 };
const WIDE = 1.3;                  // MAPS noktaları bu kadar açılır
export const CASTLE_HP = 20;
export const REST = 9;              // iki dalga arası saniye
export const SPOT = 1.05;           // ödeme alanının yarıçapı
export const HERO = { range: 5.6, damage: 4, rate: 2.3, speed: 6, grip: 16, hp: 100, magnet: 4.3, prices: [30, 60, 105, 170, 260] };
export const BOSSES = { kolay: 'Kemik Bey', orta: 'Mezar Bekçisi', zor: 'Buz Kemik', usta: 'Kor Büyücü' };

/** Yapılar: her düzey sıradaki fiyatla alınır, güç düzeyle artar */
export const BUILDS = {
    okcu: { name: 'Okçu Kulesi', short: 'OKÇU', about: 'Hızlı atar, tek düşmanı vurur.', prices: [20, 40, 75, 130], range: 5.6, damage: 5.5, rate: 1.5 },
    topcu: { name: 'Topçu Kulesi', short: 'TOPÇU', about: 'Yavaş atar, kalabalığı birden vurur.', prices: [40, 65, 110, 180], range: 5.2, damage: 13, rate: 0.6, blast: 1.6 },
    buz: { name: 'Buz Kulesi', short: 'BUZ', about: 'Vurduğu düşmanları yavaşlatır.', prices: [35, 55, 95, 150], range: 4.9, damage: 4, rate: 0.85, blast: 1.5, slow: 2.2 },
    yildirim: { name: 'Yıldırım Kulesi', short: 'YILDIRIM', about: 'Düşmandan düşmana atlar, zırhı deler.', prices: [55, 85, 135, 210], range: 5.2, damage: 9, rate: 0.95, chain: 3 },
    kisla: { name: 'Kışla', short: 'KIŞLA', about: 'Askerleri yolu keser, düşmanı oyalar.', prices: [40, 65, 110, 170], men: 2, hp: 55, damage: 5 },
    degirmen: { name: 'Değirmen', short: 'DEĞİRMEN', about: 'Önünde akçe biriktirir.', prices: [30, 50, 85], every: 1.7, stock: 14 }
};
export const powerAt = (level) => 1.5 ** (level - 1);

/** Düşmanlar: can, hız, kaleye verdiği zarar, bıraktığı akçe.
 * hunt: okçuyu görünce yoldan çıkıp peşine düşme olasılığı; bite: yakın vuruşu; dart: uzaktan attığı; slam: yere vuruşu (önce yerde belirir) */
export const FOES = {
    er: { hp: 10, speed: 1.45, hit: 1, coins: 1, size: 0.44, hunt: 0.22, bite: 9 },
    hizli: { hp: 7, speed: 2.6, hit: 1, coins: 1, size: 0.42, hunt: 0.75, bite: 8 },
    kalkan: { hp: 24, speed: 1.2, hit: 1, coins: 2, size: 0.52, armor: 0.5, bite: 12 },
    nisanci: { hp: 14, speed: 1.15, hit: 1, coins: 2, size: 0.48, dart: { range: 7, bite: 11, every: 3.1, speed: 6.2 } },
    dev: { hp: 95, speed: 0.92, hit: 3, coins: 7, size: 0.84, slam: { range: 3, r: 1.9, bite: 26, every: 4.2, time: 0.95 } },
    sifaci: { hp: 26, speed: 1.2, hit: 1, coins: 3, size: 0.5, heal: 2.6 },
    bey: { hp: 620, speed: 0.74, hit: 10, coins: 40, size: 1.28, call: 7, slam: { range: 4.6, r: 2.7, bite: 38, every: 4.6, time: 1.15 } }
};
const SIGHT = 4.4, LEASH = 7.5, CHASE = 5.5;     // görme uzaklığı, vazgeçme uzaklığı, en uzun kovalama (sn)
/** Bir yenilik ilk kez çıktığı bölümde anlatılır (1..40) */
export const NEWS = {
    1: 'Parmağını sürükleyerek okçunu yürüt, kendisi ateş eder. Akçeler yaklaşınca sana gelir, işaretli yerde durup kule dik.',
    2: 'Kızıl iskeletler seni görünce peşine düşer. Silahını kaldırınca geri çekil.',
    3: 'Yeni yapı: Topçu Kulesi. Kalabalığı birden vurur.',
    4: 'Kalkanlılar oklara dayanıklı. Topçu kalkan dinlemez.',
    5: 'Son dalgada Kemik Bey var. Kuleleri büyütmeyi unutma.',
    6: 'Yeni yapı: Değirmen. Önünde biriken akçeyi uğrayıp topla.',
    7: 'Yeni yapı: Buz Kulesi. Yavaşlayan düşman daha çok ok yer.',
    8: 'Devler geliyor. Yerde kırmızı daire görünce içinden çık, yere vuracak.',
    9: 'Büyücüler uzaktan ateş topu atar. Yana kayarak kurtul.',
    11: 'Yeni yapı: Kışla. Askerler yolu keser, kulelere zaman kazandırır.',
    12: 'Şifacılar yanındakileri iyileştirir, önce onları vur.',
    14: 'İki yoldan birden geliyorlar. Kulelerini paylaştır.',
    16: 'Yeni yapı: Yıldırım Kulesi. Zırhı deler, yakındakilere atlar.'
};

// Yollar: [x, z] noktaları, girişten kale kapısına. Kırk bölüm bu yirmi haritayı bir de aynadaki haliyle kullanır.
const GATE = [0, 2.1];
const MAPS = [
    [[[0, 31], [0, 23], [-4.5, 19], [-4.5, 13], [3, 10], [2.5, 6]]],
    [[[5, 31], [5, 22], [-1, 19.5], [-5, 15], [-4, 9.5], [0, 8]]],
    [[[-10.5, 22], [-3, 22], [4.5, 20], [4.5, 13.5], [-3.5, 12], [-3.5, 6.5]]],
    [[[10.5, 25], [2, 24], [-5, 21], [-5, 15.5], [5, 14], [5, 8], [1, 6]]],
    [[[0, 31], [-5, 26], [-5, 19.5], [4.5, 18.5], [5, 12], [-3.5, 10], [-3.5, 5.5]]],
    [[[-5.5, 31], [-5.5, 12], [0, 9.5], [5.5, 12.5], [5.5, 6.5]]],
    [[[10.5, 20], [4, 20], [0, 24.5], [-5.5, 22], [-5, 14], [1, 13], [4, 8]]],
    [[[2, 31], [2, 26], [-5.5, 24.5], [-5.5, 18.5], [5.5, 17.5], [5.5, 11.5], [-4.5, 10.5], [-4, 5.5]]],
    [[[-10.5, 13], [-5, 14], [-3.5, 21], [2.5, 22.5], [5.5, 17], [3, 11], [0, 7.5]]],
    [[[0, 31], [0, 25], [5.5, 23], [5.5, 16.5], [-1, 15.5], [-5.5, 12], [-3, 6.5]]],
    [[[4.5, 31], [4.5, 25], [-4.5, 24], [-4.5, 18], [2, 16.5], [5, 12], [2, 7.5]]],
    [[[-10.5, 26], [-1, 25.5], [5.5, 22], [2, 16.5], [-4.5, 16], [-5.5, 9.5], [-1, 7]]],
    [[[10.5, 14], [5, 14.5], [4, 22], [-3, 23.5], [-5.5, 17], [-1.5, 11.5], [2.5, 7]]],
    [[[-5, 31], [-5, 20], [-4.5, 13], [-1, 8]], [[5, 31], [5, 20], [4.5, 13], [1, 8]]],
    [[[0, 31], [0, 21], [-5, 18], [-5, 12], [0, 9.5]], [[10.5, 17], [5, 16.5], [4.5, 10.5], [0, 8]]],
    [[[5.5, 31], [5.5, 25], [-2, 23.5], [-5.5, 19], [-1, 15], [5, 14], [4, 7.5]]],
    [[[-10.5, 24], [-4, 23.5], [-3.5, 15], [-5, 9], [-1, 6.5]], [[10.5, 21], [4.5, 20.5], [3.5, 13], [4.5, 8.5], [1, 6.5]]],
    [[[0, 31], [4.5, 26], [0, 21.5], [-5, 18], [0, 14], [5, 10.5], [1, 6.5]]],
    [[[-2, 31], [-2, 21.5], [-5.5, 14.5], [-4, 7.5]], [[10.5, 26], [3.5, 24.5], [3, 15.5], [5.5, 10], [2, 6.5]]],
    [[[10.5, 27], [-5, 26], [-5.5, 20.5], [5, 20], [5.5, 14.5], [-5, 14], [-5, 8], [-0.5, 7]]]
];

const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export function rng(seed) {
    let s = seed >>> 0;
    return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/** Köşeleri yuvarlatılmış yol: 0,25 aralıklı noktalar ve toplam uzunluk */
export function makePath(points) {
    const p = [...points, [0, 4.9], GATE], fine = [];
    for (let i = 0; i < p.length - 1; i++) {
        const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
        for (let k = 0; k < 24; k++) {
            const t = k / 24, u = t * t, v = u * t, tight = 0.36, at = (n) => (2 * v - 3 * u + 1) * b[n] + (v - 2 * u + t) * tight * (c[n] - a[n]) + (3 * u - 2 * v) * c[n] + (v - u) * tight * (d[n] - b[n]);
            fine.push([at(0), at(1)]);
        }
    }
    fine.push(GATE);
    const step = 0.25, even = (from) => {
        const list = [from[0]];
        let left = step;
        for (let i = 1; i < from.length; i++) {
            let [x, z] = from[i - 1], gap = dist(x, z, ...from[i]);
            while (gap >= left) { x += (from[i][0] - x) * left / gap; z += (from[i][1] - z) * left / gap; gap -= left; list.push([x, z]); left = step; }
            left -= gap;
        }
        return list;
    };
    // Keskin dönüşler yumuşar: her nokta çevresindekilerin ortasına çekilir, uçlar yerinde kalır
    let list = even(fine);
    for (let round = 0; round < 3; round++) list = list.map((q, i) => { const w = Math.min(5, i, list.length - 1 - i); let x = 0, z = 0; for (let k = i - w; k <= i + w; k++) { x += list[k][0]; z += list[k][1]; } return w ? [x / (2 * w + 1), z / (2 * w + 1)] : q; });
    list = even(list);
    return { list, step, length: (list.length - 1) * step };
}
/** Yolun s. metresi: yer ve yön */
export function along(path, s) {
    const q = Math.max(0, Math.min(path.list.length - 1.001, s / path.step)), i = Math.floor(q), k = q - i, a = path.list[i], b = path.list[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dx, dz) || 1;
    return { x: a[0] + dx * k, z: a[1] + dz * k, dx: dx / n, dz: dz / n };
}
const toPaths = (paths, x, z) => { let best = 99; for (const p of paths) for (const q of p.list) best = Math.min(best, dist(x, z, q[0], q[1])); return best; };

/** Yapı yerleri: kuleler yolun en çok göründüğü yerlere, değirmen ve eğitim alanı yoldan uzağa */
function placePads(paths, kinds, rnd) {
    const spots = [];
    for (let x = -8.4; x <= 8.41; x += 0.4) for (let z = 6; z <= 31.5; z += 0.5) {
        const near = Math.min(toPaths(paths, x, z - 1.05), toPaths(paths, x, z - 0.1)), free = toPaths(paths, x, z + 0.75);
        if (near < 2 || free < 1.7) continue;
        let seen = 0;
        for (const p of paths) for (const q of p.list) if (dist(x, z - 1, q[0], q[1]) < 5.4) seen += 0.25;
        spots.push({ x, z, near, seen: seen * (0.92 + rnd() * 0.16) });
    }
    const pads = [], apart = (s, d) => pads.every(p => Math.abs(p.x - s.x) > d || Math.abs(p.z - s.z) > d + 0.7);
    // Bütün yolu görsün diye her yeni kule öncekilerden uzak yere daha çok puan alır
    const take = (kind, open, score) => {
        for (const gap of [3, 2.6, 2.3]) {
            const best = spots.filter(s => apart(s, gap)).sort((a, b) => score(b) - score(a))[0];
            if (best) { pads.push({ id: pads.length, kind, x: best.x, z: best.z, open, level: 0, paid: 0 }); return; }
        }
    };
    const away = (s) => Math.min(10, ...pads.filter(p => BUILDS[p.kind]?.range).map(p => dist(p.x, p.z, s.x, s.z)));
    for (const [kind, open] of kinds) {
        if (kind === 'egitim') take(kind, open, s => -dist(s.x, s.z, 0, 7) - Math.abs(3 - s.near) * 0.3);
        else if (kind === 'degirmen') take(kind, open, s => -s.seen * 0.5 - dist(s.x, s.z, 0, 14) * 0.5);
        else if (kind === 'kisla') take(kind, open, s => -Math.abs(s.near - 2.2) * 4 - Math.abs(s.z - 13) * 0.5 + away(s) * 0.4);
        else take(kind, open, s => s.seen + away(s) * 0.8 + (s.z < 8 ? -2 : 0));
    }
    return pads;
}

/** Göletler: boş kalan yerlere, yola ve yapılara değmeden; okçu içinden geçemez */
function placePonds(paths, pads, rnd) {
    const ponds = [];
    for (let i = 0; i < 500 && ponds.length < 4; i++) {
        const r = 1.2 + rnd() * 1.1, x = (rnd() * 2 - 1) * (FIELD.x - 0.4), z = 7.5 + rnd() * 26;
        if (toPaths(paths, x, z) > r + 2 && pads.every(p => dist(p.x, p.z - 0.3, x, z) > r + 2.3) && ponds.every(p => dist(p.x, p.z, x, z) > r + p.r + 4)) ponds.push({ x, z, r, turn: rnd() * 6.28 });
    }
    return ponds;
}

/** Bölümde hangi yapıların hangi dalgada açıldığı */
function roster(g) {
    const list = [['okcu', 0], ['egitim', 0], ['okcu', 1]];
    if (g >= 3) list.push(['topcu', g === 3 ? 0 : 1]);
    if (g >= 6) list.push(['degirmen', g === 6 ? 0 : 1]);
    if (g >= 7) list.push(['buz', g === 7 ? 0 : 2]);
    if (g >= 11) list.push(['kisla', g === 11 ? 0 : 2]);
    if (g >= 16) list.push(['yildirim', g === 16 ? 0 : 2]);
    list.push(['okcu', 2]);
    if (g >= 5) list.push(['okcu', 3]);
    if (g >= 9) list.push(['topcu', 3]);
    if (g >= 22) list.push(['yildirim', 3]);
    if (g >= 27) list.push(['buz', 4]);
    return list;
}
/** Dalgalar: [tür, sayı, yol, gecikme, sıra aralığı] grupları */
function makeWaves(g, section, lanes, rnd) {
    const count = Math.min(8, 5 + Math.floor((section - 1) / 4) + Math.floor((g - 1) / 20)), waves = [], boss = section % 5 === 0;
    for (let w = 0; w < count; w++) {
        const size = Math.round((12 + w * 7.5) * (1 + g * 0.011)), groups = [], add = (kind, n, late, gap) => { if (n > 0) groups.push({ kind, n, path: groups.length % lanes, late, gap }); };
        const fast = g >= 2 && w >= 1 && (w % 2 === 1 || g > 15), shield = g >= 4 && w >= 1 && (w % 2 === 0 || g > 12), big = g >= 8 && w >= 2, caster = g >= 9 && w >= 1, healer = g >= 12 && w >= 2;
        const first = Math.round(size * (fast && shield ? 0.45 : fast || shield ? 0.62 : 1));
        if (lanes > 1 && first > 7) { add('er', Math.ceil(first / 2), 0, 0.42); add('er', Math.floor(first / 2), 1.2, 0.42); } else add('er', first, 0, 0.36);
        if (shield) add('kalkan', Math.max(2, Math.round(size * 0.2)), 3 + rnd() * 2, 0.6);
        if (fast) add('hizli', Math.round(size * 0.36), 5 + rnd() * 3, 0.26);
        if (caster) add('nisanci', 1 + Math.floor((w + g / 8) / 2.4), 3.6 + rnd() * 2, 1.3);
        if (healer) add('sifaci', 1 + Math.floor((w + g / 10) / 4), 4.5, 1.6);
        if (big) add('dev', 1 + Math.floor((w - 2 + g / 14) / 2), 7 + rnd() * 2, 2.4);
        if (boss && w === count - 1) add('bey', 1, 8, 1);
        waves.push(groups);
    }
    return waves;
}

/** Bölüm: tier dünyası, section 1..10; hard düşman canının çarpanı (castle-levels.js) */
export function buildLevel(tier, section, hard = 1) {
    const g = TIERS.indexOf(tier) * PER_TIER + section, flip = g > MAPS.length ? -1 : 1, map = MAPS[(g - 1) % MAPS.length], rnd = rng(g * 977 + 5);
    const paths = map.map(points => makePath(points.map(([x, z]) => [x * flip * WIDE, 4 + (z - 4) * WIDE])));
    const pads = placePads(paths, roster(g), rnd);
    return { tier, section, global: g, hard, paths, ponds: placePonds(paths, pads, rnd), boss: section % 5 === 0, start: 24 + Math.min(20, g), pads, waves: makeWaves(g, section, paths.length, rnd) };
}
/** Nesnenin iki adım arasındaki yeri; k: 0 önceki adım, 1 son adım */
export function between(o, k, out) {
    const fresh = o.px === undefined;
    out.x = fresh ? o.x : o.px + (o.x - o.px) * k; out.z = fresh ? o.z : o.pz + (o.z - o.pz) * k; out.y = o.y === undefined ? 0 : o.py === undefined ? o.y : o.py + (o.y - o.py) * k;
    return out;
}
export const starsFor = (hp) => hp >= CASTLE_HP * 0.85 ? 3 : hp >= CASTLE_HP * 0.5 ? 2 : 1;

export class Run {
    constructor(level, seed = 1) {
        this.level = level; this.rnd = rng(seed); this.events = [];
        this.time = 0; this.hp = CASTLE_HP; this.coins = level.start; this.kills = 0; this.over = false; this.won = false;
        this.wave = 0; this.rest = 14; this.queue = []; this.ids = 0;
        this.foes = []; this.darts = []; this.warns = []; this.shots = []; this.drops = []; this.men = [];
        this.hero = { x: 0, z: 6.5, dx: 0, dz: -1, vx: 0, vz: 0, ux: 0, uz: 0, moving: false, level: 0, hp: HERO.hp, max: HERO.hp, hurt: 9, down: 0, next: 0, aim: null, shotAt: -9 };
        this.pads = level.pads.map(p => ({ ...p, next: 0, stock: 0, stand: 0, shotAt: -9, builtAt: -9, aim: 0 }));
        this.pads.filter(p => p.kind === 'kisla').forEach(p => { p.post = this.nearest(p.x, p.z - 0.4); });
    }
    say(type, data = {}) { this.events.push({ type, ...data }); }
    nearest(x, z) {
        let best = null, near = 99;
        this.level.paths.forEach((path, lane) => path.list.forEach(([px, pz], i) => { const d = dist(x, z, px, pz); if (d < near) { near = d; best = { lane, s: i * path.step }; } }));
        return best;
    }
    isOpen(p) { return p.open <= this.wave; }
    price(p) { return p.kind === 'egitim' ? HERO.prices[p.level] : BUILDS[p.kind].prices[p.level]; }
    /** Ekrandaki yön: uzunluğu 1'i geçmez */
    steer(x, z) { const n = Math.max(1, Math.hypot(x, z)); this.hero.vx = x / n; this.hero.vz = z / n; }

    // ---------- Dalgalar ----------
    /** Beklemeden çağırınca kalan süre kadar ek akçe verir */
    callWave() {
        if (this.over || this.rest <= 0 || this.wave >= this.level.waves.length) return 0;
        const gift = this.wave ? Math.ceil(this.rest) : 0;
        this.coins += gift; this.rest = 0;
        this.launch();
        return gift;
    }
    launch() {
        const groups = this.level.waves[this.wave++];
        this.rest = 0;
        for (const q of groups) for (let i = 0; i < q.n; i++) {
            const row = q.kind === 'er' ? 3 : q.kind === 'hizli' || q.kind === 'kalkan' ? 2 : 1, side = row > 1 ? (i % row) / (row - 1) * 2 - 1 : 0;
            this.queue.push({ at: this.time + q.late + Math.floor(i / row) * q.gap * row * 0.8, kind: q.kind, lane: q.path, off: side * 0.72 + (this.rnd() - 0.5) * 0.3 });
        }
        this.queue.sort((a, b) => a.at - b.at);
        this.say('wave', { n: this.wave, last: this.wave === this.level.waves.length, boss: groups.some(q => q.kind === 'bey') });
        if (this.wave > 1 || this.pads.some(p => p.open === 1)) { const fresh = this.pads.filter(p => p.open === this.wave); if (fresh.length) this.say('open', { pads: fresh }); }
    }
    spawn(kind, lane, off, s = 0) {
        const f = FOES[kind], grow = this.level.hard * (1 + (this.wave - 1) * 0.13), max = f.hp * grow;
        const foe = { id: ++this.ids, kind, lane, off, s, hp: max, max, speed: f.speed * (0.94 + this.rnd() * 0.12), slow: 0, born: this.time, next: 0, x: 0, z: 0, dx: 0, dz: -1, busy: false, flash: 0, mode: 'yol', hunter: this.level.global > 1 && this.rnd() < (f.hunt || 0), calm: 0, wait: 0 };
        this.place(foe);
        this.foes.push(foe);
        return foe;
    }
    place(f) { const p = along(this.level.paths[f.lane], f.s); f.x = p.x - p.dz * f.off; f.z = p.z + p.dx * f.off; f.dx = p.dx; f.dz = p.dz; }
    left(f) { return this.level.paths[f.lane].length - f.s; }

    // ---------- Vuruş ----------
    hurt(f, damage, pierce) {
        if (f.hp <= 0) return;
        f.hp -= damage * (pierce ? 1 : 1 - (FOES[f.kind].armor || 0));
        f.flash = 1;
        if (f.hp > 0) return;
        this.kills++;
        this.say('kill', { foe: f });
        this.scatter(f.x, f.z, FOES[f.kind].coins);
    }
    scatter(x, z, coins) {
        // Yerde çok akçe birikince yeni gelen yakındakine eklenir
        const parts = Math.min(coins, 8);
        for (let i = 0; i < parts; i++) {
            const value = Math.floor(coins / parts) + (i < coins % parts ? 1 : 0), a = this.rnd() * 6.283, r = parts > 1 ? 0.3 + this.rnd() * 0.9 : this.rnd() * 0.3;
            if (this.drops.length > 110) { const old = this.drops[Math.floor(this.rnd() * this.drops.length)]; old.value += value; continue; }
            this.drops.push({ x: Math.max(-FIELD.x, Math.min(FIELD.x, x + Math.cos(a) * r)), z: Math.max(FIELD.top, Math.min(FIELD.bottom, z + Math.sin(a) * r)), value, born: this.time, pull: 0 });
        }
    }
    shoot(from, target, spec) { this.shots.push({ ...spec, x: from.x, y: from.y, z: from.z, fx: from.x, fz: from.z, fy: from.y, target, tx: target.x, tz: target.z, t: 0, time: Math.max(0.08, dist(from.x, from.z, target.x, target.z) / spec.speed) }); }
    land(s) {
        if (s.kind === 'ok') { if (s.target.hp > 0) { this.hurt(s.target, s.damage); this.say('hit', { x: s.tx, z: s.tz }); } return; }
        this.say('blast', { kind: s.kind, x: s.tx, z: s.tz, r: s.blast });
        for (const f of this.foes) if (f.hp > 0 && dist(f.x, f.z, s.tx, s.tz) < s.blast + FOES[f.kind].size * 0.5) { if (s.slow) f.slow = Math.max(f.slow, s.slow); this.hurt(f, s.damage, s.kind === 'top'); }
    }
    /** Menzildekilerden kaleye en yakın olan */
    front(x, z, range, skip) {
        let best = null, least = 1e9;
        for (const f of this.foes) if (f.hp > 0 && f !== skip && dist(f.x, f.z, x, z) < range) { const d = this.left(f); if (d < least) { least = d; best = f; } }
        return best;
    }

    // ---------- Bir adım ----------
    step() {
        if (this.over) return;
        const dt = STEP;
        this.time += dt;
        // Ekran iki adım arasını çizebilsin diye önceki yerler saklanır
        for (const list of [this.foes, this.men, this.drops, this.shots, this.darts]) for (const o of list) { o.px = o.x; o.pz = o.z; o.py = o.y; }
        this.hero.px = this.hero.x; this.hero.pz = this.hero.z;
        if (this.wave < this.level.waves.length && !this.queue.length && !this.foes.length || this.wave === 0) {
            if (this.rest <= 0) { this.rest = REST; this.say('clear', { n: this.wave }); }
            this.rest -= dt;
            if (this.rest <= 0) this.launch();
        }
        while (this.queue.length && this.queue[0].at <= this.time) { const q = this.queue.shift(); this.spawn(q.kind, q.lane, q.off); if (q.kind === 'bey') this.say('boss'); }
        this.stepHero(dt);
        this.stepPads(dt);
        this.stepMen(dt);
        this.stepFoes(dt);
        this.stepThreats(dt);
        for (let i = this.shots.length - 1; i >= 0; i--) {
            const s = this.shots[i];
            if (s.target.hp > 0) { s.tx = s.target.x; s.tz = s.target.z; }
            s.t += dt / s.time;
            const k = Math.min(1, s.t);
            s.x = s.fx + (s.tx - s.fx) * k; s.z = s.fz + (s.tz - s.fz) * k; s.y = s.fy + (0.5 - s.fy) * k + Math.sin(k * Math.PI) * (s.arc || 0);
            if (s.t >= 1) { this.shots.splice(i, 1); this.land(s); }
        }
        this.foes = this.foes.filter(f => f.hp > 0);
        if (this.hp <= 0) { this.hp = 0; this.end(false); } else if (this.wave === this.level.waves.length && !this.queue.length && !this.foes.length) this.end(true);
    }
    end(won) { this.over = true; this.won = won; this.say('over', { won }); }

    stepHero(dt) {
        const h = this.hero;
        h.hurt += dt;
        if (h.down > 0) { h.down -= dt; h.moving = false; if (h.down <= 0) { h.hp = h.max; h.x = h.px = 0; h.z = h.pz = 5; h.ux = h.uz = 0; this.say('rise'); } return; }
        // Bir anda fırlamaz, bir anda çakılmaz: hız kısa sürede istenen yöne döner
        const grip = Math.min(1, HERO.grip * dt);
        h.ux += (h.vx - h.ux) * grip; h.uz += (h.vz - h.uz) * grip;
        const pace = Math.hypot(h.ux, h.uz);
        h.pace = pace; h.moving = pace > 0.06;
        if (!h.moving) h.ux = h.uz = 0;
        if (h.moving) {
            h.x += h.ux * HERO.speed * dt; h.z += h.uz * HERO.speed * dt;
            if (pace > 0.15) { h.dx = h.ux / pace; h.dz = h.uz / pace; }
            // Dikili yapıların içinden geçilmez
            for (const p of this.pads) if (p.level && p.kind !== 'egitim') { const d = dist(h.x, h.z, p.x, p.z - 1.05); if (d < 0.95) { const k = d || 1; h.x = p.x + (h.x - p.x) / k * 0.95; h.z = p.z - 1.05 + (h.z - p.z + 1.05) / k * 0.95; } }
            this.dry(h, 0.35, pace * HERO.speed * dt);
            h.x = Math.max(-FIELD.x, Math.min(FIELD.x, h.x)); h.z = Math.max(FIELD.top, Math.min(FIELD.bottom, h.z));
        }
        if (h.hurt > 3.5 && h.hp < h.max) h.hp = Math.min(h.max, h.hp + h.max * 0.16 * dt);
        // Akçe toplama
        for (let i = this.drops.length - 1; i >= 0; i--) {
            const c = this.drops[i], d = dist(c.x, c.z, h.x, h.z);
            if (this.time - c.born < 0.35 || (!c.pull && d > HERO.magnet + h.level * 0.25)) continue;
            c.pull += dt * 22;
            const go = Math.min(d, (3 + c.pull) * dt);
            c.x += (h.x - c.x) / (d || 1) * go; c.z += (h.z - c.z) / (d || 1) * go;
            if (d < 0.45) { this.coins += c.value; this.drops.splice(i, 1); this.say('coin', { n: c.value }); }
        }
        // En yakına ateş
        h.next -= dt;
        let near = null, least = HERO.range;
        const list = [];
        for (const f of this.foes) { const d = dist(f.x, f.z, h.x, h.z); if (d < HERO.range) list.push([d, f]); if (d < least) { least = d; near = f; } }
        h.aim = near;
        if (near && h.next <= 0) {
            h.next = 1 / (HERO.rate * 1.07 ** h.level);
            h.shotAt = this.time;
            const arrows = h.level >= 4 ? 3 : h.level >= 2 ? 2 : 1;
            list.sort((a, b) => a[0] - b[0]);
            for (let i = 0; i < arrows; i++) this.shoot({ x: h.x, y: 0.7, z: h.z }, (list[i] || list[0])[1], { kind: 'ok', damage: HERO.damage * 1.3 ** h.level, speed: 17, hero: true });
            this.say('fire', { by: 'hero' });
        }
    }
    stepPads(dt) {
        const h = this.hero;
        for (const p of this.pads) {
            if (!this.isOpen(p)) continue;
            const price = this.price(p), here = h.down <= 0 && dist(h.x, h.z, p.x, p.z + 0.45) < SPOT;
            p.stand = here ? p.stand + dt : 0;
            // Alanda durunca akçe akar; yarım kalan ödeme yerinde bekler
            if (here && price && p.stand > 0.3 && this.coins > 0) {
                p.flow = Math.min((p.flow || 0) + Math.max(22, price / 1.5) * dt, this.coins, price - p.paid);
                const n = Math.floor(p.flow + 1e-6);
                if (n > 0) { p.flow -= n; p.paid += n; this.coins -= n; this.say('pay', { pad: p }); }
                if (p.paid >= price) {
                    p.paid = 0; p.flow = 0; p.level++; p.stand = -0.7; p.builtAt = this.time;
                    if (p.kind === 'egitim') { h.level = p.level; h.max = HERO.hp + p.level * 18; h.hp = h.max; }
                    this.say('build', { pad: p });
                }
            }
            if (!p.level || p.kind === 'egitim') continue;
            const b = BUILDS[p.kind], up = powerAt(p.level);
            if (p.kind === 'degirmen') {
                p.next -= dt;
                if (p.next <= 0 && p.stock < b.stock + p.level * 4) { p.next = b.every / (0.55 + p.level * 0.45); p.stock++; }
                if ((here || (h.down <= 0 && dist(h.x, h.z, p.x, p.z + 0.45) < HERO.magnet * 0.75)) && p.stock >= (here ? 1 : 3)) { this.coins += p.stock; this.say('coin', { n: p.stock, x: p.x, z: p.z }); p.stock = 0; }
                continue;
            }
            if (p.kind === 'kisla') {
                p.next -= dt;
                const mine = this.men.filter(m => m.pad === p.id).length;
                if (mine < b.men + (p.level > 2 ? 1 : 0) && p.next <= 0) { p.next = 5; this.men.push({ id: ++this.ids, pad: p.id, slot: this.freeSlot(p), hp: b.hp * up, max: b.hp * up, damage: b.damage * up, x: p.x, z: p.z - 0.4, dx: 0, dz: 1, foe: null, hit: 0, flash: 0, moving: false }); }
                continue;
            }
            p.next -= dt;
            if (p.next > 0) continue;
            const range = b.range + (p.level - 1) * 0.25, target = this.front(p.x, p.z - 1.05, range);
            if (!target) continue;
            p.next = 1 / (b.rate * (1 + (p.level - 1) * 0.06)); p.shotAt = this.time; p.aim = Math.atan2(target.x - p.x, target.z - p.z + 1.05);
            const from = { x: p.x, y: 1.75 + p.level * 0.17, z: p.z - 1.05 };
            this.say('fire', { by: p.kind });
            if (b.chain) {
                let last = [from.x, from.y, from.z], prey = target;
                const done = new Set();
                for (let i = 0; i < b.chain + p.level - 1 && prey; i++) {
                    done.add(prey);
                    this.say('chain', { a: last, b: [prey.x, 0.6, prey.z] });
                    last = [prey.x, 0.6, prey.z];
                    this.hurt(prey, b.damage * up * 0.86 ** i, true);
                    let next = null, d = 2.6;
                    for (const f of this.foes) if (f.hp > 0 && !done.has(f)) { const k = dist(f.x, f.z, prey.x, prey.z); if (k < d) { d = k; next = f; } }
                    prey = next;
                }
            } else this.shoot(from, target, p.kind === 'okcu' ? { kind: 'ok', damage: b.damage * up, speed: 15 } : { kind: p.kind === 'topcu' ? 'top' : 'buz', damage: b.damage * up, blast: b.blast * (1 + (p.level - 1) * 0.08), slow: b.slow, speed: p.kind === 'topcu' ? 8 : 11, arc: p.kind === 'topcu' ? 1.5 : 0.4 });
        }
    }
    freeSlot(p) { const used = this.men.filter(m => m.pad === p.id).map(m => m.slot); return [0, 1, 2, 3].find(i => !used.includes(i)); }
    stepMen(dt) {
        for (const m of this.men) {
            const p = this.pads[m.pad], path = this.level.paths[p.post.lane], post = along(path, p.post.s + (m.slot === 2 ? 0.8 : 0)), side = m.slot === 2 ? 0 : m.slot ? 0.55 : -0.55;
            if (m.foe && (m.foe.hp <= 0 || dist(m.foe.x, m.foe.z, m.x, m.z) > 1.6)) m.foe = null;
            if (!m.foe) { let d = 1.15; for (const f of this.foes) if (f.kind !== 'bey') { const k = dist(f.x, f.z, m.x, m.z); if (k < d) { d = k; m.foe = f; } } }
            const tx = post.x - post.dz * side, tz = post.z + post.dx * side, d = dist(m.x, m.z, tx, tz);
            m.moving = !m.foe && d > 0.12;
            if (m.moving) { const go = Math.min(d, 2.6 * dt); m.x += (tx - m.x) / d * go; m.z += (tz - m.z) / d * go; m.dx = (tx - m.x) / d; m.dz = (tz - m.z) / d; }
            else if (m.foe) { const k = dist(m.foe.x, m.foe.z, m.x, m.z) || 1; m.dx = (m.foe.x - m.x) / k; m.dz = (m.foe.z - m.z) / k; m.hit -= dt; if (m.hit <= 0) { m.hit = 0.9; this.hurt(m.foe, m.damage); this.say('clash', { x: (m.x + m.foe.x) / 2, z: (m.z + m.foe.z) / 2 }); } }
            else { m.dx = -post.dx; m.dz = -post.dz; m.hp = Math.min(m.max, m.hp + m.max * 0.04 * dt); }
        }
        const fallen = this.men.filter(m => m.hp <= 0);
        for (const m of fallen) { this.pads[m.pad].next = 6; this.say('fall', { man: m }); }
        if (fallen.length) this.men = this.men.filter(m => m.hp > 0);
    }
    /** Okçunun canını düşürür; güç bölümle hafifçe artar */
    bite(damage, x, z, why) {
        const h = this.hero;
        if (h.down > 0 || this.over) return;
        const g = this.level.global;
        // İlk bölümler öğretirken nazik
        h.hp -= damage * (g < 5 ? 0.5 + g * 0.08 : 0.85 + g * 0.012); h.hurt = 0;
        this.say('bite', { x, z, why, hard: damage > 20 });
        if (h.hp <= 0) { h.hp = 0; h.down = 4; h.vx = h.vz = h.ux = h.uz = 0; this.falls = (this.falls || 0) + 1; this.say('down', { x: h.x, z: h.z }); }
    }
    /** Göletin içine gireni kıyıya iter; tam karşıdan gelen takılmaz, kıyı boyunca kayar */
    dry(o, r, step) {
        for (const p of this.level.ponds) {
            const d = dist(o.x, o.z, p.x, p.z) || 0.01, edge = p.r + r;
            if (d >= edge) continue;
            const nx = (o.x - p.x) / d, nz = (o.z - p.z) / d, into = nx * o.dx + nz * o.dz, side = -nz * o.dx + nx * o.dz >= 0 ? 1 : -1, slide = into < -0.3 ? step * 0.8 * side : 0;
            o.x = p.x + nx * edge - nz * slide; o.z = p.z + nz * edge + nx * slide;
        }
    }
    stepFoes(dt) {
        const h = this.hero, held = new Map(), up = h.down <= 0;
        for (const m of this.men) if (!m.moving) for (const f of this.foes) if (f.mode === 'yol' && f.kind !== 'bey' && f.kind !== 'hizli' && dist(f.x, f.z, m.x, m.z) < 1.05) { const n = held.get(m) || 0; if (n < 3) { held.set(m, n + 1); f.by = m; } }
        for (const f of this.foes) {
            const spec = FOES[f.kind], by = f.by, pace = f.speed * (f.slow ? 0.48 : 1), far = dist(f.x, f.z, h.x, h.z);
            f.by = null; f.busy = Boolean(by);
            f.slow = Math.max(0, f.slow - dt); f.calm = Math.max(0, f.calm - dt); f.wait = Math.max(0, f.wait - dt);
            // Avcı okçuyu görünce yoldan çıkar; çok uzarsa ya da okçu uzaklaşırsa yoluna döner
            if (f.mode === 'yol' && f.hunter && up && !by && !f.calm && far < SIGHT && f.s > 2 && this.left(f) > 5) { f.mode = 'av'; f.since = 0; this.say('spot', { foe: f }); }
            if (f.mode === 'av') {
                f.since += dt;
                if (!up || far > LEASH || (f.since > CHASE && !f.swing)) { f.mode = 'don'; f.swing = 0; f.calm = 4; }
                else if (f.swing) {
                    // Silah kalkar, kısa süre sonra iner: o arada kaçan kurtulur
                    f.busy = true; f.fx = h.x; f.fz = h.z; f.swing -= dt;
                    if (f.swing <= 0) { f.swing = 0; f.wait = 0.75; if (far < 1.25) this.bite(spec.bite, f.x, f.z, 'kilic'); }
                } else if (far < 0.95) { if (!f.wait) f.swing = 0.42; f.busy = true; f.fx = h.x; f.fz = h.z; }
                else this.walk(f, h.x, h.z, pace * 1.12, dt);
            } else if (f.mode === 'don') {
                const p = along(this.level.paths[f.lane], f.s), x = p.x - p.dz * f.off, z = p.z + p.dx * f.off;
                if (dist(f.x, f.z, x, z) < 0.25) f.mode = 'yol'; else this.walk(f, x, z, pace * 1.2, dt);
            } else {
                if (by) { by.hp -= spec.hit * 5 * this.level.hard ** 0.5 * dt; by.flash = 0.4; f.fx = by.x; f.fz = by.z; } else if (!f.root) f.s += pace * dt;
                f.root = Math.max(0, (f.root || 0) - dt);
                this.place(f);
                // Yoldan geçene çok yaklaşan da darbe alır
                if (up && spec.bite && !f.hunter && far < 0.6 + spec.size * 0.6 && !f.wait) { f.wait = 1.1; f.cast = this.time; this.bite(spec.bite * 0.7, f.x, f.z, 'kilic'); }
            }
            if (spec.dart && up && !by && !f.wait && far < spec.dart.range) { f.wait = spec.dart.every; f.root = 0.7; f.cast = this.time; f.throw = 0.5; }
            if (f.throw) { f.throw -= dt; f.fx = h.x; f.fz = h.z; if (f.throw <= 0) { f.throw = 0; if (up) { const n = dist(h.x, h.z, f.x, f.z) || 1, v = spec.dart.speed; this.darts.push({ id: ++this.ids, x: f.x, z: f.z, y: 0.8, vx: (h.x - f.x) / n * v, vz: (h.z - f.z) / n * v, life: 1.7, bite: spec.dart.bite }); this.say('dart', { x: f.x, z: f.z }); } } }
            if (spec.slam && up && !by && !f.wait && far < spec.slam.range) { const q = spec.slam; f.wait = q.every; f.root = q.time + 0.25; f.cast = this.time; f.slam = this.time; f.fx = h.x; f.fz = h.z; const n = Math.max(far, 0.01), reach = Math.min(far, q.range * 0.72); this.warns.push({ id: ++this.ids, x: f.x + (h.x - f.x) / n * reach, z: f.z + (h.z - f.z) / n * reach, r: q.r, t: 0, time: q.time, bite: q.bite, foe: f }); this.say('warn', { x: h.x, z: h.z }); }
            if (spec.heal) { f.next -= dt; if (f.next <= 0) { f.next = spec.heal; let any = false; for (const o of this.foes) if (o !== f && o.hp > 0 && o.hp < o.max && dist(o.x, o.z, f.x, f.z) < 2.6) { o.hp = Math.min(o.max, o.hp + o.max * 0.12 + 1); any = true; } if (any) { f.cast = this.time; this.say('heal', { x: f.x, z: f.z }); } } }
            if (spec.call) { f.next += dt; if (f.next > spec.call && f.s > 3) { f.next = 0; f.cast = this.time; this.say('call', { x: f.x, z: f.z }); for (let i = 0; i < 4; i++) this.spawn('er', f.lane, (i % 2 ? 1 : -1) * 0.5, f.s + (i > 1 ? 1.5 : 0.8)); } }
            if (f.mode === 'yol' && this.left(f) <= 0.05 && f.hp > 0) { f.hp = 0; this.hp -= spec.hit; this.say('breach', { foe: f, n: spec.hit }); }
        }
    }
    walk(f, x, z, pace, dt) {
        const d = dist(f.x, f.z, x, z) || 1, go = Math.min(d, pace * dt);
        f.dx = (x - f.x) / d; f.dz = (z - f.z) / d; f.x += f.dx * go; f.z += f.dz * go;
        this.dry(f, 0.3, pace * dt);
    }
    /** Okçuya gelenler: ateş topları ve yerde beliren darbe alanları */
    stepThreats(dt) {
        const h = this.hero;
        this.darts = this.darts.filter(d => {
            d.x += d.vx * dt; d.z += d.vz * dt; d.life -= dt;
            if (h.down <= 0 && dist(d.x, d.z, h.x, h.z) < 0.5) { this.bite(d.bite, d.x, d.z, 'ates'); return false; }
            if (d.life <= 0) this.say('fizzle', { x: d.x, z: d.z });
            return d.life > 0;
        });
        this.warns = this.warns.filter(w => {
            w.t += dt;
            // Vuracak olan yıkılırsa darbe de iptal olur
            if (w.foe.hp <= 0) return false;
            if (w.t < w.time) return true;
            this.say('slam', { x: w.x, z: w.z, r: w.r });
            if (dist(w.x, w.z, h.x, h.z) < w.r) this.bite(w.bite, w.x, w.z, 'yer');
            for (const m of this.men) if (dist(w.x, w.z, m.x, m.z) < w.r) m.hp -= w.bite;
            return false;
        });
    }
    /** Ücretli destek: kese dolusu akçe ve kaleye can */
    aid() { const n = 30 + Math.round(this.level.global * 0.8) + this.wave * 6; this.coins += n; this.hp = Math.min(CASTLE_HP, this.hp + 5); return n; }
    /** Akçesi yeten en yararlı yapı; ekrandaki yön oku ve deneme oyuncusu kullanır */
    advice() {
        let best = null, top = 0;
        for (const p of this.pads) {
            const price = this.price(p);
            if (!this.isOpen(p) || !price || this.coins < price - p.paid) continue;
            const worth = (p.kind === 'egitim' ? 0.85 : p.kind === 'degirmen' ? (this.wave < 4 ? 1.3 : 0.4) : p.kind === 'kisla' ? 0.7 : p.kind === 'buz' ? 0.85 : 1.1) * (p.level ? 0.8 : 1.5) / (price + 25);
            if (worth > top) { top = worth; best = p; }
        }
        return best;
    }
}

/** Deneme oyuncusu: akçe toplar, yeten en iyi yapıyı alır, yolun önünde bekler. slow: kararlar arası saniye */
export function simulate(level, seed = 1, { slow = 0.3, idle = false } = {}) {
    const run = new Run(level, seed);
    let think = 0, goal = null;
    while (!run.over && run.time < 900) {
        think -= STEP;
        if (!idle && think <= 0) {
            think = slow;
            const h = run.hero, pad = run.advice(), danger = [...run.warns.filter(w => dist(w.x, w.z, h.x, h.z) < w.r + 0.6), ...run.darts.filter(d => dist(d.x + d.vx * 0.35, d.z + d.vz * 0.35, h.x, h.z) < 1.3), ...run.foes.filter(f => f.mode === 'av' && dist(f.x, f.z, h.x, h.z) < (h.hp < h.max * 0.5 ? 3.4 : 1.5))];
            if (danger.length) { let x = 0, z = 0; for (const d of danger) { const n = dist(d.x, d.z, h.x, h.z) || 0.1; x += (h.x - d.x) / n / n; z += (h.z - d.z) / n / n; } const n = Math.hypot(x, z) || 1; goal = { x: h.x + x / n * 3, z: h.z + z / n * 3 - (h.z > 9 ? 0.8 : 0) }; }
            else if (pad) goal = { x: pad.x, z: pad.z + 0.45, stay: true };
            else {
                let drop = null, near = 99;
                for (const c of run.drops) { const crowd = run.foes.some(f => dist(f.x, f.z, c.x, c.z) < 1.5), d = dist(c.x, c.z, h.x, h.z) + (crowd ? 12 : 0) - c.value * 0.3; if (d < near) { near = d; drop = c; } }
                const mill = run.pads.find(p => p.stock >= 10), lead = run.foes.reduce((a, f) => !a || run.left(f) < run.left(a) ? f : a, null);
                if (lead && run.left(lead) < 9) { const n = dist(lead.x, lead.z, h.x, h.z); goal = n < 3.2 ? { x: h.x * 2 - lead.x, z: h.z * 2 - lead.z } : n > 4.8 ? lead : null; }
                else goal = drop && near < 30 ? drop : mill ? { x: mill.x, z: mill.z + 0.45 } : lead && dist(lead.x, lead.z, h.x, h.z) > 4.6 ? lead : null;
            }
        }
        if (goal) { const dx = goal.x - run.hero.x, dz = goal.z - run.hero.z, d = Math.hypot(dx, dz); if (d < 0.35) run.steer(0, 0); else run.steer(dx / d, dz / d); } else run.steer(0, 0);
        run.step();
        run.events.length = 0;
    }
    return { won: run.won, hp: run.hp, wave: run.wave, time: run.time, kills: run.kills, falls: run.falls || 0, levels: run.pads.map(p => `${p.kind}${p.level}`).join(' ') };
}
