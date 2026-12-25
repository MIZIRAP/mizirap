// Esneme hareketlerinin çizimleri. Her hareket iki duruştur (başlangıç, bitiş); duruş eklem açılarıyla
// yazılır, uzunluklar sabit olduğu için oranlar bozulmaz. Açı: 0 sağ, 90 aşağı, 180 sol, -90 yukarı.
//
// Vücut duruşu: [gövde, baş,  kol1 üst, alt,  kol2 üst, alt,  bacak1 üst, alt, ayak,  bacak2 üst, alt, ayak, sırt kıvrımı?, yükseklik?]
const LEN = { torso: 26, head: 10, arm: 13, fore: 13, thigh: 18, shin: 18, foot: 7 };
const FLOOR = 84;
const rad = (deg) => deg * Math.PI / 180;
const step = ([x, y], deg, len) => [x + Math.cos(rad(deg)) * len, y + Math.sin(rad(deg)) * len];
const r1 = (n) => Math.round(n * 10) / 10;
const line = (...pts) => 'M' + pts.map(p => `${r1(p[0])} ${r1(p[1])}`).join('L');

function bodyJoints(a) {
    const p = [0, 0];
    const n = step(p, a[0], LEN.torso);
    const h = step(n, a[1], LEN.head);
    const limb = (from, u, l, f, [lu, ll]) => {
        const j = step(from, u, lu);
        const e = step(j, l, ll);
        return f === null ? [j, e] : [j, e, step(e, f, LEN.foot)];
    };
    const arm = (i) => limb(n, a[i], a[i + 1], null, [LEN.arm, LEN.fore]);
    const leg = (i) => limb(p, a[i], a[i + 1], a[i + 2], [LEN.thigh, LEN.shin]);
    const [e1, w1] = arm(2);
    const [e2, w2] = arm(4);
    const [k1, a1, t1] = leg(6);
    const [k2, a2, t2] = leg(9);
    const mid = [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2];
    const c = step(mid, a[0] + 90, a[12] || 0);
    return { p, n, h, c, e1, w1, e2, w2, k1, a1, t1, k2, a2, t2 };
}

const shift = (j, dx, dy) => Object.fromEntries(Object.entries(j).map(([k, [x, y]]) => [k, [x + dx, y + dy]]));
const maxY = (j) => Math.max(...Object.entries(j).filter(([k]) => k !== 'c').map(([k, v]) => v[1] + (k === 'h' ? 6 : k === 'p' || k === 'n' ? 3 : 1)));

// İki duruşu aynı zemine oturtur; sabit duran eklem (anchor) hareket ederken kaymaz
function placeBody(fig) {
    const anchor = fig.anchor || 'a2';
    let a = bodyJoints(fig.a);
    let b = bodyJoints(fig.b);
    a = shift(a, 0, FLOOR - maxY(a) - (fig.a[13] || 0));
    b = fig.lock
        ? shift(b, a[anchor][0] - b[anchor][0], a[anchor][1] - b[anchor][1])
        : shift(b, a[anchor][0] - b[anchor][0], FLOOR - maxY(b) - (fig.b[13] || 0));
    const xs = [...Object.values(a), ...Object.values(b)].map(p => p[0]);
    const dx = 60 - (Math.min(...xs) + Math.max(...xs)) / 2;
    return [shift(a, dx, 0), shift(b, dx, 0)];
}

// Çerçeve duruşa göre daralır ya da büyür: yatan hareket küçük kalmaz, yukarı uzanan kol kesilmez
function viewBox(fig) {
    if (VIEWS[fig.view]) return '0 0 120 92';
    const highest = Math.min(...placeBody(fig).flatMap(j => [...Object.values(j).map(p => p[1] - 6), j.h[1] - 9]));
    const top = fig.prop === 'wall' ? Math.min(0, highest) : Math.min(34, highest);
    const height = 92 - top;
    const width = Math.max(120, height * 120 / 92);
    return `${r1(60 - width / 2)} ${r1(top)} ${r1(width)} ${r1(height)}`;
}

// Hareketli çizimde başlangıçtan bitişe gider, orada bekler, döner
const TIMING = 'dur="4.5s" repeatCount="indefinite" calcMode="spline" keyTimes="0;0.12;0.45;0.78;1" keySplines="0 0 1 1;0.4 0 0.2 1;0 0 1 1;0.4 0 0.2 1"';
const attr = (name, from, to, live) => (live && from !== to)
    ? `<animate attributeName="${name}" values="${from};${from};${to};${to};${from}" ${TIMING}/>` : '';
const stroke = (a, b, cls, live) => `<path class="${cls}" d="${b}">${attr('d', a, b, live)}</path>`;
const dot = (a, b, r, cls, live) =>
    `<circle class="${cls}" cx="${r1(b[0])}" cy="${r1(b[1])}" r="${r}">${attr('cx', r1(a[0]), r1(b[0]), live)}${attr('cy', r1(a[1]), r1(b[1]), live)}</circle>`;

const PROPS = {
    chair: (j) => { const [x, y] = [r1(j.p[0]), r1(j.p[1] + 5)]; return `<path class="fig-prop" d="M${x - 9} ${y - 26}L${x - 9} ${FLOOR}M${x - 9} ${y}L${x + 13} ${y}M${x + 13} ${y}L${x + 13} ${FLOOR}"/>`; },
    wall: (j, b) => { const x = r1(Math.max(...Object.values(b).map(p => p[0]), ...Object.values(j).map(p => p[0])) + 3); return `<path class="fig-prop" d="M${x} 8L${x} ${FLOOR}"/>`; },
    table: (j, b) => { const [x, y] = [r1(b.w2[0]), r1(b.w2[1] + 3)]; return `<path class="fig-prop" d="M${x - 6} ${y}L${x + 16} ${y}M${x + 11} ${y}L${x + 11} ${FLOOR}"/>`; },
    step: (j) => { const [x, y] = [r1(j.t1[0]), r1(j.t1[1] + 3)]; return `<path class="fig-prop" d="M${x - 5} ${y}L${x + 18} ${y}M${x - 5} ${y}L${x - 5} ${FLOOR}"/>`; },
    roll: (j, b) => `<circle class="fig-prop" cx="${r1(b.k1[0])}" cy="${FLOOR - 4}" r="3.5"/>`
};

function bodyFigure(fig, live) {
    const [a, b] = placeBody(fig);
    const hot = new Set(fig.hot || []);
    const cls = (base, key) => `${base}${hot.has(key) ? ' is-hot' : ''}`;
    const seg = (from, to, base, key) => stroke(line(a[from], a[to]), line(b[from], b[to]), cls(base, key), live);
    const torso = (j) => `M${r1(j.p[0])} ${r1(j.p[1])}Q${r1(j.c[0])} ${r1(j.c[1])} ${r1(j.n[0])} ${r1(j.n[1])}`;
    const strap = fig.strap ? stroke(line(a[fig.strap[0]], a[fig.strap[1]]), line(b[fig.strap[0]], b[fig.strap[1]]), 'fig-band', live) : '';
    const band = fig.band ? stroke(line(a.w1, [116, a.w1[1]]), line(b.w1, [116, a.w1[1]]), 'fig-band', live) : '';
    return `${fig.top ? '' : `<path class="fig-floor" d="M4 ${FLOOR + 3}L116 ${FLOOR + 3}"/>`}
        ${fig.prop ? PROPS[fig.prop](a, b) : ''}
        <g class="fig-far">${seg('n', 'e2', 'fig-limb', 'arm2')}${seg('e2', 'w2', 'fig-limb', 'fore2')}
        ${seg('p', 'k2', 'fig-leg', 'thigh2')}${seg('k2', 'a2', 'fig-leg', 'shin2')}${seg('a2', 't2', 'fig-foot', 'foot2')}</g>
        ${seg('n', 'h', 'fig-neck', 'neck')}${stroke(torso(a), torso(b), cls('fig-torso', 'torso'), live)}
        ${seg('p', 'k1', 'fig-leg', 'thigh1')}${seg('k1', 'a1', 'fig-leg', 'shin1')}${seg('a1', 't1', 'fig-foot', 'foot1')}
        ${hot.has('hip') ? dot(a.p, b.p, 6, 'fig-spot', live) : ''}
        ${dot(a.h, b.h, 6, 'fig-head', live)}${strap}${band}
        ${seg('n', 'e1', 'fig-limb', 'arm1')}${seg('e1', 'w1', 'fig-limb', 'fore1')}`;
}

// Önden üst gövde: { head: eğim, turn: dönüş px, down: öne eğilme px, l: [üst, alt], r: [üst, alt] }
function bustFigure(fig, live) {
    const pose = (s) => {
        const neck = [60, 46];
        const h = step(neck, -90 + (s.head || 0), 19 - (s.down || 0));
        const arm = (from, [u, l]) => { const e = step(from, u, 21); return line(from, e, step(e, l, 20)); };
        const sh = (dx) => [60 + dx, 52 - (s.shrug || 0)];
        return { h, neck: line(neck, h), nose: [h[0] + (s.turn || 0), h[1] + 1 + (s.down || 0)], l: arm(sh(-18), s.l), r: arm(sh(18), s.r), sh: line(sh(-18), sh(18)), hands: [step(step(sh(-18), s.l[0], 21), s.l[1], 20), step(step(sh(18), s.r[0], 21), s.r[1], 20)] };
    };
    const [a, b] = [pose(fig.a), pose(fig.b)];
    const hot = new Set(fig.hot || []);
    const on = (base, key) => `${base}${hot.has(key) ? ' is-hot' : ''}`;
    return `<path class="fig-trunk${hot.has('torso') ? ' is-hot' : ''}" d="M42 52L78 52L73 90L47 90Z"/>
        ${stroke(a.sh, b.sh, 'fig-torso', live)}${stroke(a.neck, b.neck, on('fig-neck is-wide', 'neck'), live)}
        ${dot(a.h, b.h, 11, 'fig-head', live)}${dot(a.nose, b.nose, 1.8, 'fig-nose', live)}
        ${fig.band ? stroke(line(...a.hands), line(...b.hands), 'fig-band', live) : ''}
        ${stroke(a.l, b.l, on('fig-limb is-big', 'arm1'), live)}${stroke(a.r, b.r, on('fig-limb is-big', 'arm2'), live)}`;
}

// Ön kol ve el: { wrist: açı, bend: parmak kıvrımı (1. boğum), curl: parmak kıvrımı (2. boğum) }
function handFigure(fig, live) {
    const pose = ({ wrist = 0, bend = 0, curl = 0, up = 0 }) => {
        const w = [58, 46 - up];
        const k = step(w, wrist, 17);
        const m = step(k, wrist + bend, 9);
        const t = step(m, wrist + bend + curl, 9);
        const thumb = step(step(w, wrist + 8, 6), wrist + 48, 11);
        return { fore: line([12, 46 - up], w), palm: line(w, k), fing: line(k, m, t), thumb: line(step(w, wrist + 8, 6), thumb), k, w };
    };
    const [a, b] = [pose(fig.a), pose(fig.b)];
    const hot = new Set(fig.hot || []);
    const helper = (s) => line(step(s.k, 0, 26), s.k);
    return `${fig.prop === 'table' ? '<path class="fig-prop" d="M6 58L52 58M14 58L14 86"/>' : ''}
        ${stroke(a.fore, b.fore, `fig-forearm${hot.has('fore1') ? ' is-hot' : ''}`, live)}${stroke(a.thumb, b.thumb, 'fig-finger', live)}
        ${stroke(a.palm, b.palm, 'fig-palm', live)}${stroke(a.fing, b.fing, `fig-finger is-four${hot.has('hand') ? ' is-hot' : ''}`, live)}
        ${fig.helper ? `<g class="fig-far">${stroke(helper(a), helper(b), 'fig-finger is-four', live)}</g>` : ''}
        ${fig.weight ? dot(a.k, b.k, 7, 'fig-prop is-solid', live) : ''}`;
}

// Yandan ayak: { ankle: ayak açısı, toe: parmak açısı (ayağa göre), shin: baldır açısı, roll: top konumu }
function footFigure(fig, live) {
    const pose = ({ ankle = 0, toe = 0, shin = -90, up = 0 }) => {
        const n = [46, 62 - up];
        const heel = step(n, ankle + 125, 13);
        const ball = step(n, ankle + 14, 31);
        const tip = step(ball, ankle + toe, 12);
        return { shin: line(n, step(n, shin, 48)), foot: `M${r1(n[0])} ${r1(n[1])}L${r1(heel[0])} ${r1(heel[1])}L${r1(ball[0])} ${r1(ball[1])}Z`, toe: line(ball, tip), sole: line(heel, ball), tip, ball };
    };
    const [a, b] = [pose(fig.a), pose(fig.b)];
    const hot = new Set(fig.hot || []);
    return `<path class="fig-floor" d="M4 ${FLOOR + 1}L116 ${FLOOR + 1}"/>
        ${fig.ball ? dot([38, 78], [70, 78], 6, 'fig-prop is-solid', live) : ''}
        ${stroke(a.shin, b.shin, `fig-forearm${hot.has('shin1') ? ' is-hot' : ''}`, live)}${stroke(a.foot, b.foot, 'fig-sole', live)}
        ${hot.has('sole') ? stroke(a.sole, b.sole, 'fig-band', live) : ''}${stroke(a.toe, b.toe, `fig-palm${hot.has('toe') ? ' is-hot' : ''}`, live)}
        ${fig.towel ? `<path class="fig-prop" d="M62 82Q72 76 82 82T102 82T116 82"/>` : ''}
        ${fig.band ? stroke(line(a.ball, [116, 30]), line(b.ball, [116, 30]), 'fig-band', live) : ''}
        ${fig.helper ? `<g class="fig-far">${stroke(line([104, 20], a.tip), line([104, 20], b.tip), 'fig-limb is-big', live)}</g>` : ''}`;
}

const VIEWS = { bust: bustFigure, hand: handFigure, foot: footFigure };
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function figureSvg(fig, { live = false, label = '' } = {}) {
    const draw = VIEWS[fig.view] || bodyFigure;
    return `<svg class="fig" viewBox="${viewBox(fig)}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${draw(fig, live && !reduced())}</svg>`;
}
