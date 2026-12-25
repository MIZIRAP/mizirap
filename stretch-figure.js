// Esneme hareketlerinin çizimleri: gölgeli, giysili bir insan modeli.
// Her hareket iki duruştur (başlangıç, bitiş); duruş eklem açılarıyla yazılır, uzunluklar sabit olduğu için
// oranlar bozulmaz. Açı: 0 sağ, 90 aşağı, 180 sol, -90 yukarı.
//
// Vücut parçaları bir kez çizilir; hareket ederken yalnızca `transform` değişir (gövde dışında). Ara duruş
// açılardan hesaplanır, böylece kol ve bacaklar kısalmadan yay çizer. Yere basan el ve ayak yerinden kaymaz.
//
// Vücut duruşu: [gövde, baş,  kol1 üst, alt,  kol2 üst, alt,  bacak1 üst, alt, ayak,  bacak2 üst, alt, ayak, sırt kıvrımı?, yükseklik?]
// Seçenekler: front (önden görünüş), flip (yüzü ters yöne bakar), top (yukarıdan görünüş), mat, prop, hot (çalışan bölgeler)
const LEN = { torso: 26, head: 10.5, arm: 13, fore: 13, thigh: 18, shin: 18, foot: 8 };
const GROUND = 87;
const RADIUS = { p: 5, n: 4.4, h: 6, k: 3.2, e: 2.3, w: 1.7, a: 2.5, t: 1.4 };
const rad = (deg) => deg * Math.PI / 180;
const step = ([x, y], deg, len) => [x + Math.cos(rad(deg)) * len, y + Math.sin(rad(deg)) * len];
const angle = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const r1 = (n) => Math.round(n * 10) / 10;
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const xy = (p) => `${r1(p[0])} ${r1(p[1])}`;
const line = (...pts) => 'M' + pts.map(xy).join('L');
const put = (p, deg = 0, flip = false) => `translate(${xy(p)}) rotate(${r1(deg)})${flip ? ' scale(1 -1)' : ''}`;
// Açılar yazıldığı yönde döner; yalnızca tam tura yaklaşanlar kısa yoldan gider
const turn = (a, b, t) => {
    let d = b - a;
    if (d > 200) d -= 360;
    if (d < -200) d += 360;
    return a + d * t;
};

// Noktalardan geçen yumuşak kapalı eğri
function smooth(pts) {
    const n = pts.length;
    let d = `M${xy(pts[0])}`;
    for (let i = 0; i < n; i++) {
        const [a, b, c, e] = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
        d += `C${xy([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${xy([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6])} ${xy(c)}`;
    }
    return d + 'Z';
}
// Kemik boyunca kas biçimi: [uzaklık, ön kalınlık, arka kalınlık]. Ön yüz -y, arka yüz +y.
const shape = (rows) => smooth([...rows.map(([x, f]) => [x, -f]), ...[...rows].reverse().map(([x, , b]) => [x, b])]);

const SHAPES = {
    thigh: shape([[-4.4, 1.6, 2], [-1.5, 4.4, 4.7], [5, 4.6, 4.6], [12, 3.7, 3.4], [18, 3.1, 2.8], [20.6, 1.4, 1.2]]),
    shin: shape([[-2.8, 1.3, 1.2], [0, 2.9, 2.7], [5, 2.5, 3.9], [10, 2.1, 3], [15.6, 1.7, 1.8], [16.4, 1.3, 1.4]]),
    ankle: shape([[13.5, 1.3, 1.3], [16, 1.5, 1.6], [18.6, 1.6, 1.7], [19.6, 0.8, 0.9]]),
    foot: 'M-2.6 .6C-2.9 -1 -1.6 -2 0 -1.9C2.4 -1.7 4.2 -.2 6.6 .5C8.8 1 9.7 1.4 9.6 2C9.5 2.6 8.8 2.7 7.6 2.7L-1 2.7C-2.1 2.7 -2.5 1.8 -2.6 .6Z',
    arm: shape([[-2.4, 1.2, 1.2], [0, 2.8, 2.7], [4, 2.7, 2.6], [9, 2.2, 2.2], [13, 2, 2], [14.4, 0.9, 0.9]]),
    sleeve: shape([[-2.9, 1.3, 1.3], [-0.4, 3.2, 3.1], [4, 3.1, 3], [7, 2.8, 2.7], [7.3, 2.2, 2.2]]),
    fore: shape([[-1.8, 0.9, 0.9], [0, 2, 2], [4, 2.2, 2.1], [9, 1.6, 1.6], [13, 1.2, 1.2], [13.8, 0.6, 0.6]]),
    hand: 'M-.6 -1.2C.8 -1.7 1.8 -2.6 2.9 -2.7C3.6 -2.7 3.6 -2 3 -1.5C4.5 -1.4 6.3 -1.1 6.7 -.4C7 .3 6.2 1 4.8 1.2C3 1.5 1 1.6 -.6 1.2Z',
    neck: shape([[-3, 2.2, 2.6], [1, 2.2, 2.7], [5, 2, 2.4], [8, 1.8, 2.2]])
};
const part = (k, d, cls) => `<path data-k="${k}" class="${cls}" d="${d}"/>`;

// ---------- Baş ----------
// Yandan: yukarısı -y, yüz +x
const HEAD_SIDE = `<path class="f-skin" d="M-3.6 3.6C-5.8 1 -5.6 -5.8 .2 -6C4.2 -6 5.1 -3.2 5 -1.2L6 .7C6.2 1.2 5.6 1.4 5.1 1.4C5.3 3.2 5 4.9 3.2 5.1C1.4 5.3 -1.6 5 -3.6 3.6Z"/>
    <path class="f-hair" d="M4.7 -3.3C2.6 -2.9 1.2 -2.6 .6 -1.1C.2 .1 -.6 .2 -1 1.6C-1.4 3 -2.8 4 -3.9 3.6C-7.4 .8 -6.9 -6.7 .1 -6.9C3.4 -7 5.3 -5.2 4.7 -3.3Z"/>
    <path class="f-skin" d="M-.6 -.4C.6 -1 1.3 0 .9 1.1C.6 2.1 -.4 2.2 -.7 1.4Z"/>`;
const HEAD_FRONT = `<path class="f-skin" d="M-4.7 -1C-4.7 -8 4.7 -8 4.7 -1C4.7 3 2.6 5.8 0 5.8C-2.6 5.8 -4.7 3 -4.7 -1Z"/>
    <path class="f-hair" d="M-5.1 -.4C-6 -8.8 6 -8.8 5.1 -.4C4.5 -2.4 3.8 -3.5 2.6 -4.1C.6 -3.2 -2.6 -3.2 -3.6 -3.5C-4.4 -2.6 -4.8 -1.6 -5.1 -.4Z"/>`;

// ---------- Çalışan bölgeler ----------
// Gövdedekiler: [omurga üzerindeki yer 0-1, öne(+)/arkaya(-) kayma, uzunluk, kalınlık]
const TORSO_SPOTS = { chest: [0.72, 2.4, 6.5, 3.4], upback: [0.7, -2, 8, 3], lowback: [0.24, -1.8, 7, 3], abs: [0.36, 1.8, 8, 2.8], back: [0.48, -1.7, 12, 3], side: [0.42, 0, 10, 3.6], hip: [0.02, -1.4, 5, 4.6], groin: [0.03, 2, 4.4, 3.4] };
// Kol ve bacaktakiler: [parça, uzaklık, ön(-)/arka(+) kayma, uzunluk, kalınlık]
const LIMB_SPOTS = {
    quad: ['thigh', 8, -1.4, 9, 3], ham: ['thigh', 8, 1.5, 9, 2.9], inner: ['thigh', 7, 0, 9, 3.4], calf: ['shin', 6, 1.2, 6.5, 2.6], achilles: ['shin', 12.5, 0.6, 5, 1.6],
    shoulder: ['arm', 1.6, 0, 5, 3.1], forearm: ['fore', 5, 0, 6.5, 2.1], sole: ['foot', 3, 1.6, 6, 1.4]
};
const glow = (rx, ry, x = 0, y = 0) => `<ellipse class="f-hot" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;

// ---------- Vücut ----------
function joints(fig, a) {
    const side = a[0] + 90;
    const p = [0, 0];
    const n = step(p, a[0], LEN.torso);
    const [sh, hp] = fig.front ? [5.6, 2.9] : [0, 0];
    const j = { p, n, h: step(n, a[1], LEN.head), s1: step(n, side, -sh), s2: step(n, side, sh), u1: step(p, side, hp), u2: step(p, side, -hp) };
    for (const [i, arm, leg] of [[1, 2, 6], [2, 4, 9]]) {
        j[`e${i}`] = step(j[`s${i}`], a[arm], LEN.arm);
        j[`w${i}`] = step(j[`e${i}`], a[arm + 1], LEN.fore);
        j[`k${i}`] = step(j[`u${i}`], a[leg], LEN.thigh);
        j[`a${i}`] = step(j[`k${i}`], a[leg + 1], LEN.shin);
        j[`t${i}`] = step(j[`a${i}`], a[leg + 2], LEN.foot);
    }
    return j;
}
const moved = (j, dx, dy) => Object.fromEntries(Object.entries(j).map(([k, [x, y]]) => [k, [x + dx, y + dy]]));
const lowest = (j) => Math.max(...Object.entries(j).map(([k, v]) => v[1] + (RADIUS[k[0]] || 0)));

// İki kemikli kolu/bacağı hedefe uzatır, dirsek/diz aynı yöne bükülü kalır
function reach(from, mid, to, target, l1, l2) {
    const d = Math.min(l1 + l2 - 0.05, Math.max(Math.abs(l1 - l2) + 0.05, dist(from, target)));
    const base = angle(from, target);
    const bend = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))) * 180 / Math.PI;
    const cross = (to[0] - from[0]) * (mid[1] - from[1]) - (to[1] - from[1]) * (mid[0] - from[0]);
    const m = step(from, base + (cross >= 0 ? bend : -bend), l1);
    return [m, step(from, base, d)];
}
const LIMBS = [['s1', 'e1', 'w1', 'arm', 'fore'], ['s2', 'e2', 'w2', 'arm', 'fore'], ['u1', 'k1', 'a1', 'thigh', 'shin'], ['u2', 'k2', 'a2', 'thigh', 'shin']];

// Yere çok yakın el ve ayağı yere değdirir; değen uçları döndürür
function plant(fig, a, j) {
    const on = {};
    if (fig.top || fig.prop === 'step') return on;
    for (const [s, m, e, l1, l2] of LIMBS) {
        const foot = e[0] === 'a' ? ((a[e === 'a1' ? 8 : 11] % 360) + 360) % 360 : 0;
        if (foot > 22 && foot < 160) continue;
        const y = GROUND - RADIUS[e[0]];
        if (j[e][1] < y - 5 || j[m][1] > j[e][1] + 3) continue;
        [j[m], j[e]] = reach(j[s], j[m], j[e], [j[e][0], y], LEN[l1], LEN[l2]);
        if (e[0] === 'a') j[`t${e[1]}`] = step(j[e], foot, LEN.foot);
        on[e] = true;
    }
    return on;
}

const cache = new WeakMap();
function place(fig) {
    if (cache.has(fig)) return cache.get(fig);
    const anchor = fig.anchor || 'a2';
    let a = joints(fig, fig.a);
    let b = joints(fig, fig.b);
    a = moved(a, 0, GROUND - lowest(a) - (fig.a[13] || 0));
    b = moved(b, a[anchor][0] - b[anchor][0], fig.lock ? a[anchor][1] - b[anchor][1] : GROUND - lowest(b) - (fig.b[13] || 0));
    const xs = [...Object.values(a), ...Object.values(b)].map(p => p[0]);
    const dx = 60 - (Math.min(...xs) + Math.max(...xs)) / 2;
    a = moved(a, dx, 0);
    b = moved(b, dx, 0);
    const [onA, onB] = [plant(fig, fig.a, a), plant(fig, fig.b, b)];
    const result = { a, b, onA, onB };
    cache.set(fig, result);
    return result;
}

function poseAt(fig, t) {
    const { a, b, onA, onB } = place(fig);
    const ang = fig.a.map((v, i) => i < 12 ? turn(v, fig.b[i], t) : lerp(v || 0, fig.b[i] || 0, t));
    ang[12] = lerp(fig.a[12] || 0, fig.b[12] || 0, t);
    const j = joints(fig, ang);
    const root = mix(a.p, b.p, t);
    for (const k in j) j[k] = [j[k][0] + root[0], j[k][1] + root[1]];
    for (const [s, m, e, l1, l2] of LIMBS) {
        // Yerdeki uç hedefe tam, yerden kalkan uç duruşa göre gider
        const pull = onA[e] && onB[e] ? 1 : onA[e] ? 1 - t : onB[e] ? t : 0;
        const pinned = fig.lock && e === fig.anchor?.replace('t', 'a');
        if (!pull && !pinned) continue;
        [j[m], j[e]] = reach(j[s], j[m], j[e], mix(j[e], mix(a[e], b[e], t), pinned ? 1 : pull), LEN[l1], LEN[l2]);
        if (e[0] === 'a') j[`t${e[1]}`] = step(j[e], ang[e === 'a1' ? 8 : 11], LEN.foot);
    }
    return { j, ang, on: t < 0.5 ? onA : onB };
}

// Gövdenin iki kenarı: [omurga yeri, ön kalınlık, arka kalınlık]
const TORSO_SIDE = [[-0.05, 3.2, 4], [0.1, 4, 4.9], [0.32, 3.8, 3.5], [0.55, 4.3, 3.9], [0.78, 5, 4.6], [0.95, 3.9, 4], [1.07, 2, 2.4]];
const TORSO_FRONT = [[-0.05, 4.4, 4.4], [0.1, 5.7, 5.7], [0.34, 4.8, 4.8], [0.6, 5.8, 5.8], [0.84, 7, 7], [0.97, 6.4, 6.4], [1.07, 2.8, 2.8]];
function spine(fig, j, curve) {
    const dir = angle(j.p, j.n);
    const c = step(mix(j.p, j.n, 0.5), dir + 90, curve * 1.4);
    const face = fig.flip ? -1 : 1;
    return (s, out = 0) => {
        const u = 1 - s;
        const at = [u * u * j.p[0] + 2 * u * s * c[0] + s * s * j.n[0], u * u * j.p[1] + 2 * u * s * c[1] + s * s * j.n[1]];
        const deg = angle([0, 0], [2 * u * (c[0] - j.p[0]) + 2 * s * (j.n[0] - c[0]), 2 * u * (c[1] - j.p[1]) + 2 * s * (j.n[1] - c[1])]);
        return { at: step(at, deg + 90, out * face), deg };
    };
}
const torsoPath = (rows, sp) => smooth([...rows.map(([s, f]) => sp(s, f).at), ...[...rows].reverse().map(([s, , b]) => sp(s, -b).at)]);

function bodyView(fig) {
    const hot = fig.hot || [];
    const spots = (piece, i) => hot.map(h => { const s = LIMB_SPOTS[h.slice(0, -1)]; return s && h.endsWith(i) && s[0] === piece ? glow(s[3], s[4], s[1], s[2]) : ''; }).join('');
    const group = (k, inner) => `<g data-k="${k}">${inner}</g>`;
    const p = (d, cls) => `<path class="${cls}" d="${d}"/>`;
    const leg = (i) => group(`foot${i}`, p(SHAPES.foot, 'f-skin') + spots('foot', i))
        + group(`shin${i}`, p(SHAPES.ankle, 'f-skin') + p(SHAPES.shin, 'f-leg') + spots('shin', i)) + group(`thigh${i}`, p(SHAPES.thigh, 'f-leg') + spots('thigh', i));
    const arm = (i) => group(`arm${i}`, p(SHAPES.arm, 'f-skin')) + group(`hand${i}`, p(SHAPES.hand, 'f-skin'))
        + group(`fore${i}`, p(SHAPES.fore, 'f-skin') + spots('fore', i)) + group(`sleeve${i}`, p(SHAPES.sleeve, 'f-top') + spots('arm', i));
    // Kalça bölgeleri uyluğun üstünde görünmeli, öbürleri kolun altında kalır
    const onHip = (h) => h === 'hip' || h === 'groin';
    const torsoSpots = (test) => hot.filter(h => TORSO_SPOTS[h] && test(h)).map(h => `<g data-k="spot-${h}">${glow(TORSO_SPOTS[h][2], TORSO_SPOTS[h][3])}</g>`).join('');
    const body = part('hips', '', 'f-leg') + part('torso', '', 'f-top') + torsoSpots(h => !onHip(h));
    const head = group('neck', p(SHAPES.neck, 'f-skin') + (hot.includes('neck') ? glow(6, 2.6, 4, 0) : '')) + group('head', fig.front ? HEAD_FRONT : HEAD_SIDE);
    const cord = fig.strap || fig.band ? part('cord', '', 'f-band') : '';
    const { a, b } = place(fig);
    const markup = scenery(fig, a, b) + (fig.front
        ? leg(2) + leg(1) + head + body + torsoSpots(onHip) + cord + arm(1) + arm(2)
        : `<g class="is-far">${arm(2)}${leg(2)}</g>${head}${body}${leg(1)}${torsoSpots(onHip)}${cord}${arm(1)}`);

    const at = (t) => {
        const { j, ang, on } = poseAt(fig, t);
        const flip = Boolean(fig.flip);
        const sp = spine(fig, j, ang[12]);
        const out = {};
        for (const i of [1, 2]) {
            const [s, e, wr, u, k, an, to] = ['s', 'e', 'w', 'u', 'k', 'a', 't'].map(c => j[c + i]);
            const fore = angle(e, wr);
            out[`arm${i}`] = out[`sleeve${i}`] = put(s, angle(s, e), flip);
            out[`fore${i}`] = put(e, fore, flip);
            const flat = on[`w${i}`];
            const hand = fig.prop === 'wall' && Math.cos(rad(fore)) > 0.5 && wr[1] < 70 ? -85 : flat ? (Math.cos(rad(fore)) > -0.3 ? 0 : 180) : fore;
            out[`hand${i}`] = put(wr, hand, flat ? hand === 180 : flip);
            out[`thigh${i}`] = put(u, angle(u, k), flip);
            out[`shin${i}`] = put(k, angle(k, an), flip);
            out[`foot${i}`] = put(an, angle(an, to), flip);
        }
        const up = sp(1);
        const headDeg = angle(j.n, j.h);
        out.neck = put(up.at, headDeg, !flip);
        // Yandan başta yüz +x'e bakar; ters dönük duruşta ayna
        out.head = `translate(${xy(j.h)}) rotate(${r1(headDeg + 90)})${flip ? ' scale(-1 1)' : ''}`;
        out.torso = torsoPath((fig.front ? TORSO_FRONT : TORSO_SIDE).slice(1), sp);
        out.hips = torsoPath((fig.front ? TORSO_FRONT : TORSO_SIDE).slice(0, 2).concat([[0.2, fig.front ? 5.3 : 4, fig.front ? 5.3 : 4.3]]), sp);
        for (const h of hot) if (TORSO_SPOTS[h]) { const s = sp(TORSO_SPOTS[h][0], TORSO_SPOTS[h][1]); out[`spot-${h}`] = put(s.at, s.deg); }
        if (fig.strap) out.cord = line(j[fig.strap[0]], step(j[fig.strap[1]], angle(j.k1, j.a1), 2.5));
        if (fig.band) out.cord = line(j.w1, [115, a.w1[1]]);
        return out;
    };
    return { markup, at, box: bodyBox(fig, a, b) };
}

function bodyBox(fig, a, b) {
    if (fig.top) return [4, 14, 112, 82];
    const ys = [...Object.entries(a), ...Object.entries(b)].map(([k, v]) => v[1] - (k === 'h' ? 9 : k[0] === 'w' ? 8 : 6));
    const top = Math.min(46, ...ys);
    const height = 94 - top;
    const xs = [...Object.values(a), ...Object.values(b)].map(p => p[0]);
    const reach = Math.max(...xs.map(x => Math.abs(x - 60)));
    // Duvar, masa, basamak ve lastik gövdeden dışarı taşar
    const width = Math.max(fig.band ? 112 : 2 * reach + ({ wall: 26, table: 44, step: 48, chair: 30 }[fig.prop] || 26), height * 1.2);
    return [60 - width / 2, top, width, height];
}

// ---------- Mekân ve aletler ----------
const box = (x, y, w, h, r, cls = 'f-prop') => `<rect class="${cls}" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${r}"/>`;
const shadow = (x, w, y = GROUND + 1) => `<ellipse class="f-shadow" cx="${r1(x)}" cy="${y}" rx="${r1(w)}" ry="2.6"/>`;
function scenery(fig, a, b) {
    if (fig.top) return box(6, 27, 108, 66, 7, 'f-mat');
    const all = [...Object.values(a), ...Object.values(b)];
    const near = all.filter(p => p[1] > GROUND - 14).map(p => p[0]);
    const [lo, hi] = [Math.min(...near), Math.max(...near)];
    const floor = shadow((lo + hi) / 2, (hi - lo) / 2 + 9);
    if (fig.prop === 'chair') {
        const [x, y] = [a.p[0], a.p[1] + 5];
        return shadow(x + 6, 24) + box(x - 9, y, 2.4, GROUND - y, 1.2, 'f-prop is-dark') + box(x + 9, y, 2.4, GROUND - y, 1.2, 'f-prop is-dark')
            + box(x - 10.4, y - 25, 3.4, 27, 1.7) + box(x - 10.4, y - 0.4, 24, 3.6, 1.8);
    }
    if (fig.prop === 'wall') {
        const x = Math.max(...[a.w1, a.w2, b.w1, b.w2].map(p => p[0])) + 2.6;
        return floor + box(x, 4, 7, GROUND - 3, 2);
    }
    if (fig.prop === 'table') {
        const [x, y] = [b.w2[0], b.w2[1] + 1.8];
        return floor + box(x + 15, y, 2.6, GROUND - y, 1.3, 'f-prop is-dark') + box(x + 1, y, 2.6, GROUND - y, 1.3, 'f-prop is-dark') + box(x - 5, y, 26, 3.4, 1.7);
    }
    if (fig.prop === 'step') {
        const foot = fig.edge ? a.t1[0] - 3 : a.a1[0] - 5;
        const y = (fig.edge ? a.t1[1] + 1.4 : a.a1[1] + 2.7);
        return floor + box(foot, y, 26, GROUND + 1 - y, 2);
    }
    const mat = fig.mat ? box(lo - 13, GROUND, hi - lo + 26, 3.6, 1.8, 'f-mat') : '';
    const roll = fig.prop === 'roll' ? `<circle class="f-prop is-dark" cx="${r1(b.k1[0])}" cy="${GROUND - 2.4}" r="2.6"/>` : '';
    return (fig.mat ? shadow((lo + hi) / 2, (hi - lo) / 2 + 12, GROUND + 3.4) : floor) + mat + roll;
}

// ---------- Önden üst gövde ----------
// { head: eğim, turn: dönüş px, down: öne eğilme px, l: [üst, alt], r: [üst, alt], lh/rh: el açısı }
const BUST = {
    arm: shape([[-3, 2, 2], [0, 5.2, 5], [8, 4.7, 4.5], [16, 3.9, 3.8], [21, 3.6, 3.6], [23.6, 1.6, 1.6]]),
    sleeve: shape([[-4.6, 2.6, 2.6], [-0.6, 6.2, 5.8], [6, 5.6, 5.4], [12, 5, 4.8], [12.5, 4, 3.9]]),
    fore: shape([[-3, 1.6, 1.6], [0, 3.6, 3.6], [6, 3.8, 3.8], [14, 2.8, 2.8], [20, 2.2, 2.2], [21, 1.2, 1.2]])
};
function bustView(fig) {
    const hot = fig.hot || [];
    const group = (k, inner) => `<g data-k="${k}">${inner}</g>`;
    const p = (d, cls) => `<path class="${cls}" d="${d}"/>`;
    const arm = (i) => group(`arm${i}`, p(BUST.arm, 'f-skin')) + group(`hand${i}`, `<g transform="scale(1.7)">${p(SHAPES.hand, 'f-skin')}</g>`) + group(`fore${i}`, p(BUST.fore, 'f-skin'))
        + group(`sleeve${i}`, p(BUST.sleeve, 'f-top') + (hot.includes(`shoulder${i}`) ? glow(8, 5.6, 1.5, 0) : ''));
    const markup = `<g data-k="neck"><path class="f-skin" d="M-5 6C-4.4 1 -4.4 -4 -4.6 -12L4.6 -12C4.4 -4 4.4 1 5 6Z"/>${hot.includes('neck') ? glow(3.4, 9, -4.2, -2) : ''}</g>
        <path class="f-top" d="M60 53C55 53 52.6 50.6 51.4 50C46 52 39.6 52.4 37.4 57C36 61 41 66 42.6 72C44 79 43 86 42 130L78 130C77 86 76 79 77.4 72C79 66 84 61 82.6 57C80.4 52.4 74 52 68.6 50C67.4 50.6 65 53 60 53Z"/>
        <path class="f-skin" d="M52.4 50C54.6 55.4 65.4 55.4 67.6 50C65 48.6 55 48.6 52.4 50Z"/>
        <g data-k="head"><path class="f-skin" data-k="ears" d="M-10.4 -1.4C-12.4 -2 -12.2 3.6 -9.6 3.6ZM10.4 -1.4C12.4 -2 12.2 3.6 9.6 3.6Z"/>
            <path class="f-skin" d="M-9.6 -2C-9.6 -14.6 9.6 -14.6 9.6 -2C9.6 6 5.4 11.4 0 11.4C-5.4 11.4 -9.6 6 -9.6 -2Z"/>
            <g data-k="face"><circle class="f-eye" cx="-3.6" cy="-.4" r=".95"/><circle class="f-eye" cx="3.6" cy="-.4" r=".95"/><path class="f-line" d="M-5.4 -3.1Q-3.8 -4 -2.2 -3.2M2.2 -3.2Q3.8 -4 5.4 -3.1M-.2 .8Q1 2.6 -.4 3M-2.2 6.2Q0 7.4 2.2 6.2"/></g>
            <path class="f-hair" d="M-10.3 -.6C-12.6 -17.4 12.6 -17.4 10.3 -.6C9.4 -4.6 8 -7 5.6 -8.4C1.6 -6.4 -5 -6.2 -7.2 -7.2C-8.8 -5.4 -9.8 -3.4 -10.3 -.6Z"/></g>
        ${fig.band ? part('cord', '', 'f-band') : ''}${arm(1)}${arm(2)}`;
    const at = (t) => {
        const [a, b] = [fig.a, fig.b];
        const v = (k) => lerp(a[k] || 0, b[k] || 0, t);
        const out = {};
        const hands = [];
        [['l', -18, 1], ['r', 18, 2]].forEach(([k, dx, i]) => {
            const s = [60 + dx, 57.6];
            const [u, l] = [0, 1].map(n => turn(a[k][n], b[k][n], t));
            const e = step(s, u, 21);
            const wr = step(e, l, 20);
            out[`arm${i}`] = out[`sleeve${i}`] = put(s, u);
            out[`fore${i}`] = put(e, l, i === 2);
            out[`hand${i}`] = put(wr, l + v(`${k}h`), i === 2);
            hands.push(step(wr, l, 4));
        });
        out.neck = put([60, 47], v('head') * 0.6);
        out.head = `${put(step([60, 47], -90 + v('head'), 18 - v('down')), v('head'))}`;
        out.face = `translate(${r1(v('turn') * 0.58)} ${r1(v('down') * 0.9)})`;
        out.ears = `M${r1(-10.4 + v('turn') * 0.35)} -1.4C-12.4 -2 -12.2 3.6 -9.6 3.6ZM${r1(10.4 - v('turn') * 0.25)} -1.4C${r1(12.4 - v('turn') * 0.3)} -2 ${r1(12.2 - v('turn') * 0.3)} 3.6 9.6 3.6Z`;
        if (fig.band) out.cord = line(...hands);
        return out;
    };
    return { markup, at, box: [4, 2, 112, 90] };
}

// ---------- El ve bilek ----------
// { wrist: bilek açısı, bend: parmak kıvrımı (1. boğum), curl: parmak kıvrımı (2. boğum) }
const HAND = {
    fore: shape([[-50, 7, 7.4], [-36, 8.2, 8.4], [-18, 6.6, 6.8], [-4, 5, 5.2], [2, 4.6, 4.8], [4, 2.4, 2.6]]),
    palm: shape([[-3.4, 2.6, 2.8], [0, 4.7, 4.9], [8, 5.2, 5.6], [16, 4.6, 4.8], [19, 2.6, 2.8]]),
    finger: shape([[-2.6, 1.8, 2], [0, 3.6, 3.9], [6, 3.3, 3.5], [10, 3, 3.1], [12, 1.5, 1.6]]),
    tip: shape([[-2.2, 1.6, 1.6], [0, 3.1, 3.2], [6, 2.7, 2.8], [10, 1.9, 2], [11.4, 0.8, 0.8]]),
    thumb: shape([[-3, 1.4, 1.4], [0, 3, 3], [6, 2.5, 2.5], [11, 2, 2], [13, 0.9, 0.9]])
};
const helperHand = `<g data-k="helper" class="is-far"><path class="f-skin" d="M60 -7C24 -6 14 -5.6 6 -4C1 -3.6 -4 -3.4 -4.6 -1C-5 1.6 -1 2.4 4 2.4C2 4.6 2 7.4 5 7.6C10 7.4 14 5.6 60 8Z"/><path class="f-line" d="M4 -1.6Q9 -1.8 12 -.6M4 2.4Q9 2.4 12 1.6"/></g>`;
function handView(fig) {
    const hot = fig.hot || [];
    const group = (k, inner) => `<g data-k="${k}">${inner}</g>`;
    const p = (d, cls = 'f-skin') => `<path class="${cls}" d="${d}"/>`;
    const markup = `${fig.prop === 'table' ? box(2, 52, 52, 4.6, 2.3) + box(10, 55, 3.6, 40, 1.8, 'f-prop is-dark') : ''}
        ${group('tip', p(HAND.tip))}${group('finger', p(HAND.finger) + (hot.includes('hand') ? glow(7, 3, 4, 0) : ''))}
        ${fig.weight ? group('weight', '<circle class="f-prop is-dark" r="8"/><circle class="f-prop" r="5.4"/>') : ''}
        ${group('fore', p(HAND.fore) + (hot.includes('forearm') ? glow(17, 5.4, -26, 0) : '') + `<path class="f-top" d="M-58 -8.4L-42 -9.2C-40.6 -4 -40.6 4 -42 9.4L-58 8.6Z"/>`)}
        ${group('palm', p(HAND.palm))}${group('thumb', p(HAND.thumb))}${fig.helper ? helperHand : ''}`;
    const at = (t) => {
        const v = (k) => lerp(fig.a[k] || 0, fig.b[k] || 0, t);
        const wr = [58, 46];
        const palm = v('wrist');
        const k = step(wr, palm, 17);
        const f1 = palm + v('bend');
        const m = step(k, f1, 10);
        const thumb = step(wr, palm + 30, 6);
        return {
            fore: put(wr), palm: put(wr, palm), finger: put(k, f1), tip: put(m, f1 + v('curl')), thumb: put(thumb, palm + 38 + v('bend') * 0.2),
            weight: put(step(k, f1 + 30, 6)), helper: put(step(k, palm - (fig.b.wrist < 0 ? -90 : 90), 4), fig.b.wrist < 0 ? 24 : -24)
        };
    };
    return { markup, at, box: [2, 6, 112, 84] };
}

// ---------- Ayak ----------
// { ankle: ayak açısı, toe: parmak açısı (ayağa göre), up: yerden yükseklik, slide: öne kayma }
const FOOT = {
    shin: shape([[-6, 2.6, 3], [0, 6, 6.4], [8, 5.6, 5.8], [20, 6.4, 8.6], [34, 7.4, 11], [54, 7.8, 10.4]]),
    foot: 'M-10.6 5.4C-11.6 0 -9 -5.4 -4 -7.4C2 -9.4 7.4 -7 12 -3.6C18 .4 25 2.4 30 4.2C33 5.6 33.4 9.6 31 11.6C26 13.6 20 11.4 13 10.4C6 9.6 1.6 12.4 -4 12.6C-8.4 12.6 -10.2 9.4 -10.6 5.4Z',
    toe: shape([[-3.4, 1.8, 2], [0, 3.6, 3.7], [5, 3.1, 3.1], [9, 2.6, 2.8], [12, 1.2, 1.4]])
};
function footView(fig) {
    const hot = fig.hot || [];
    const group = (k, inner) => `<g data-k="${k}">${inner}</g>`;
    const p = (d, cls = 'f-skin') => `<path class="${cls}" d="${d}"/>`;
    const markup = `${shadow(62, 34, GROUND + 1)}${fig.towel ? '<path class="f-mat" d="M50 83.4C60 82 64 77 72 78C80 79 84 82.6 92 80C100 78 106 81 113 81.4C115 84 114 88 111 88.4L52 88.4C48 88 47.6 84.4 50 83.4Z"/>' : ''}
        ${fig.ball ? group('ball', '<circle class="f-ball" r="6.4"/><path class="f-seam" d="M-5.4 -3.2Q0 0 -4.6 4.4M5.4 -3.2Q0 0 4.6 4.4"/>') : ''}
        ${group('toe', p(FOOT.toe) + (hot.includes('toe') ? glow(6, 3, 4, 0) : ''))}
        ${group('shin', p(FOOT.shin) + (hot.includes('calf') ? glow(12, 5, 18, 2) : '') + '<path class="f-leg" d="M27 -8.6C26 -2 26 7 27 12.4L60 13.4L60 -9.8Z"/>')}
        ${group('foot', p(FOOT.foot) + (hot.includes('sole') ? glow(15, 3.2, 11, 8) : ''))}
        ${fig.band ? part('cord', '', 'f-band') : ''}${fig.helper ? helperHand : ''}`;
    const at = (t) => {
        const v = (k) => lerp(fig.a[k] || 0, fig.b[k] || 0, t);
        const n = [44 + v('slide'), 74 - v('up')];
        const deg = v('ankle');
        const local = (x, y) => { const q = step(n, deg, x); return step(q, deg + 90, y); };
        const ball = local(29, 8);
        const tip = step(ball, deg + v('toe'), 10);
        return {
            shin: put(n, -90 + v('slide') * 0.5), foot: put(n, deg), toe: put(ball, deg + v('toe')), ball: put([60, GROUND - 6]),
            cord: line(local(27, 3), [114, 30]), helper: put(tip, -42)
        };
    };
    return { markup, at, box: [4, 14, 112, 80] };
}

// ---------- Dışarıya açılan ----------
const VIEWS = { bust: bustView, hand: handView, foot: footView };
const PATHS = new Set(['torso', 'hips', 'cord', 'ears']);
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const viewOf = (fig) => (VIEWS[fig.view] || bodyView)(fig);

// Renk geçişleri bir kez sayfaya eklenir, bütün çizimler onu paylaşır. Kenarlar koyu, orta açık: silindir hissi.
function ensurePaint() {
    if (document.getElementById('fig-paint')) return;
    const tube = (id) => `<linearGradient id="fig-${id}" x2="0" y2="1"><stop class="s-${id}-d"/><stop class="s-${id}" offset=".34"/><stop class="s-${id}" offset=".6"/><stop class="s-${id}-d" offset="1"/></linearGradient>`;
    document.body.insertAdjacentHTML('beforeend', `<svg id="fig-paint" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${['skin', 'top', 'leg'].map(tube).join('')}
        <radialGradient id="fig-hot"><stop class="s-hot"/><stop class="s-hot" offset=".45" stop-opacity=".85"/><stop class="s-hot" offset="1" stop-opacity="0"/></radialGradient></defs></svg>`);
}

const still = new WeakMap();
// Durağan çizim: hareketin bitiş duruşu
export function figureSvg(fig, { label = '' } = {}) {
    ensurePaint();
    if (!still.has(fig)) {
        const view = viewOf(fig);
        const at = view.at(1);
        const inner = view.markup.replace(/(<\w+ data-k="([\w-]+)"[^>]*?)( d="")?(\/?>)/g, (all, head, k, d, end) =>
            at[k] === undefined ? all : PATHS.has(k) ? `${head.replace(/ d="[^"]*"/, '')} d="${at[k]}"${end}` : `${head} transform="${at[k]}"${end}`);
        still.set(fig, [view.box.map(r1).join(' '), inner]);
    }
    const [box, inner] = still.get(fig);
    return `<svg class="fig" viewBox="${box}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${inner}</svg>`;
}

const ease = (x) => x * x * (3 - 2 * x);
// Bir turdaki yer (0-1) -> duruş (0 başlangıç, 1 bitiş): git, bekle, dön
export const cycle = (x) => x < 0.1 ? 0 : x < 0.42 ? ease((x - 0.1) / 0.32) : x < 0.68 ? 1 : ease((1 - x) / 0.32);
const LOOP_MS = 4500;

/**
 * Çizimi canlandırır. Saniyede en çok 30 kare, yalnızca ekranda görünürken çalışır; çizim sayfadan kalkınca durur.
 * @param {Element} host figureSvg çıktısını içeren öğe
 * @param {object} fig
 * @param {() => number} [phase] duruşu dışarıdan verir (seans sayacı); yoksa kendi kendine döner
 */
export function playFigure(host, fig, phase) {
    const svg = host.querySelector('.fig');
    if (!svg || reduced()) return;
    const { at } = viewOf(fig);
    const els = [...svg.querySelectorAll('[data-k]')].map(el => [el, el.dataset.k, PATHS.has(el.dataset.k) ? 'd' : 'transform']);
    const start = performance.now();
    let last = 0;
    let shown = null;
    const frame = (now) => {
        if (!svg.isConnected || (now - last > 500 && last && !svg.getClientRects().length)) return;
        requestAnimationFrame(frame);
        if (now - last < 32 && last) return;
        if (!svg.getClientRects().length && now - start > 1000) { svg.remove(); return; }
        last = now;
        const t = phase ? phase() : cycle(((now - start) % LOOP_MS) / LOOP_MS);
        if (shown !== null && Math.abs(t - shown) < 0.002) return;
        shown = t;
        const pose = at(t);
        for (const [el, k, name] of els) if (pose[k] !== undefined) el.setAttribute(name, pose[k]);
    };
    requestAnimationFrame(frame);
}
