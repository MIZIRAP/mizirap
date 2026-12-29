// Takım Koşusu: üç boyutlu sahne, dokunma ve ekrandaki göstergeler. Kurallar squad-core.js, ayarlanmış bölümler squad-levels.js dosyasındadır.
import * as T from "./assets/vendor/three-lite.js";
import { FOES, GUNS, NEWS, PER_TIER, RANGE, ROAD, Run, SPEED, STEP, TIERS, buildLevel, endlessLevel, radiusOf, starsFor } from "./squad-core.js";
import { LEVELS } from "./squad-levels.js";
import { fx } from "./game-sound.js";

const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const SHOWN = 72;               // ekranda çizilen en çok asker
const MAX_FOES = 90, MAX_SHOTS = 90, MAX_BITS = 150, PROPS = 44, PROP_GAP = 3.4;
const SHOT_COLORS = [0xFFE36B, 0xFFB52E, 0xFF7A2E, 0x6BFFB8, 0xE07BFF];
// Dört dünya: gökyüzü, zemin, yol, kenar ve dev
const WORLDS = {
    kolay: { name: 'Yeşil Vadi', sky: 0x9BDCF5, land: 0x7CCB5B, road: 0xE9E2CF, rail: 0xF7F3E6, boss: 0x7A4FD0, prop: 'tree' },
    orta: { name: 'Kızıl Çöl', sky: 0xFFD9A0, land: 0xE8A85C, road: 0xF4E1BC, rail: 0xB8623A, boss: 0xB23A48, prop: 'cactus' },
    zor: { name: 'Buz Geçidi', sky: 0xCFE6F7, land: 0xEFF7FC, road: 0xB9D3E6, rail: 0x5E8FB5, boss: 0x2D7DA8, prop: 'pine' },
    usta: { name: 'Ateş Dağı', sky: 0x4A1F2E, land: 0x3A1D22, road: 0x6B5A5E, rail: 0xFF7A33, boss: 0xD8451F, prop: 'rock' }
};
const wish = {};                // tier -> oynanacak bölüm (eski bölüm yeniden oynanırken)

const LIST = Object.fromEntries(Object.entries(LEVELS).map(([tier, text]) => [tier, text.split(' ').map(x => x.split(':').map(Number))]));
export function levelOf(tier, section) {
    const [seed, ease, target] = LIST[tier][section - 1];
    return { ...buildLevel(tier, section, seed, ease / 100), target };
}

// ---------- Biçimler ----------
/** Parçaları tek geometride birleştirir; renk köşelere yazılır, böylece bir figür tek çizimde çıkar */
function merge(parts) {
    const pos = [], nor = [], col = [], c = new T.Color();
    for (const [geo, color] of parts) {
        const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array, n = g.attributes.normal.array;
        c.set(color);
        for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
        for (let i = 0; i < p.length / 3; i++) col.push(c.r, c.g, c.b);
        g.dispose(); geo.dispose();
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
    out.setAttribute('normal', new T.BufferAttribute(new Float32Array(nor), 3));
    out.setAttribute('color', new T.BufferAttribute(new Float32Array(col), 3));
    return out;
}
const box = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
const ball = (r, x, y, z, sy = 1) => new T.SphereGeometry(r, 12, 9).scale(1, sy, 1).translate(x, y, z);
const pill = (r, h, x, y, z) => new T.CapsuleGeometry(r, h, 3, 10).translate(x, y, z);

const soldierShape = () => merge([
    [pill(0.13, 0.16, 0, 0.42, 0), 0x4C9BFF], [box(0.2, 0.2, 0.1, 0, 0.45, 0.14), 0x174A9C],
    [ball(0.115, 0, 0.72, 0), 0xFFD3A8], [ball(0.135, 0, 0.76, 0.01, 0.8), 0x2F7BEA], [box(0.27, 0.03, 0.27, 0, 0.735, 0), 0x174A9C],
    [box(0.06, 0.07, 0.42, 0.1, 0.44, -0.24), 0x2B303B], [ball(0.05, 0.1, 0.42, -0.16), 0xFFD3A8], [ball(0.05, 0.05, 0.42, -0.3), 0xFFD3A8]
]);
const foeShape = (shirt, skin, wide = 1) => merge([
    [pill(0.14 * wide, 0.17, 0, 0.42, 0), shirt], [ball(0.14, 0, 0.75, 0.02), skin], [box(0.15, 0.03, 0.06, 0, 0.68, 0.13), 0x3B1D26],
    [ball(0.032, -0.055, 0.78, 0.14), 0xFFFFFF], [ball(0.032, 0.055, 0.78, 0.14), 0xFFFFFF], [ball(0.016, -0.055, 0.78, 0.168), 0x1B1B22], [ball(0.016, 0.055, 0.78, 0.168), 0x1B1B22],
    [box(0.075, 0.075, 0.36, -0.15 * wide, 0.52, 0.2), skin], [box(0.075, 0.075, 0.36, 0.15 * wide, 0.5, 0.2), skin]
]);
const legShape = () => new T.BoxGeometry(0.1, 0.26, 0.12).translate(0, -0.12, 0);
const PROP_SHAPES = {
    tree: () => merge([[new T.CylinderGeometry(0.12, 0.17, 0.7, 7).translate(0, 0.35, 0), 0x8A5A34], [new T.IcosahedronGeometry(0.72, 1).translate(0, 1.25, 0), 0x4BAA3C], [new T.IcosahedronGeometry(0.48, 1).translate(0.35, 1.7, 0.1), 0x62C04D]]),
    cactus: () => merge([[pill(0.22, 1.1, 0, 0.75, 0), 0x4E9A57], [pill(0.12, 0.35, 0.42, 0.95, 0), 0x5BAA62], [pill(0.12, 0.3, -0.4, 0.75, 0), 0x5BAA62], [box(0.3, 0.12, 0.12, 0.24, 0.78, 0), 0x5BAA62], [box(0.3, 0.12, 0.12, -0.24, 0.6, 0), 0x5BAA62], [ball(0.09, 0, 1.55, 0), 0xFF6F91]]),
    pine: () => merge([[new T.CylinderGeometry(0.1, 0.14, 0.5, 7).translate(0, 0.25, 0), 0x6E4A33], [new T.ConeGeometry(0.75, 0.9, 9).translate(0, 0.85, 0), 0x2F7A6B], [new T.ConeGeometry(0.58, 0.8, 9).translate(0, 1.35, 0), 0x3B8F7D], [new T.ConeGeometry(0.38, 0.65, 9).translate(0, 1.85, 0), 0xFFFFFF]]),
    rock: () => merge([[new T.IcosahedronGeometry(0.7, 0).scale(1, 1.3, 1).translate(0, 0.6, 0), 0x57343A], [new T.IcosahedronGeometry(0.42, 0).translate(0.6, 0.25, 0.2), 0x6B4147], [new T.IcosahedronGeometry(0.2, 0).translate(0.1, 1.45, 0.1), 0xFF8A3D]])
};
function bossShape(color) {
    const dark = new T.Color(color).multiplyScalar(0.6).getHex(), pale = 0xFFE7C2;
    return merge([
        [new T.SphereGeometry(1.1, 20, 16).scale(1, 1.05, 0.85).translate(0, 1.75, 0), color], [new T.SphereGeometry(0.78, 18, 14).scale(1, 1, 0.5).translate(0, 1.55, 0.62), pale],
        [new T.SphereGeometry(0.72, 18, 14).translate(0, 3.05, 0.1), color], [box(0.95, 0.13, 0.2, 0, 3.36, 0.66), dark], [box(0.62, 0.16, 0.16, 0, 2.72, 0.7), 0x3B1520],
        [new T.ConeGeometry(0.07, 0.18, 6).translate(-0.2, 2.78, 0.78), 0xFFFFFF], [new T.ConeGeometry(0.07, 0.18, 6).translate(0.2, 2.78, 0.78), 0xFFFFFF],
        [new T.SphereGeometry(0.17, 12, 10).translate(-0.27, 3.13, 0.66), 0xFFF46B], [new T.SphereGeometry(0.17, 12, 10).translate(0.27, 3.13, 0.66), 0xFFF46B],
        [new T.SphereGeometry(0.08, 10, 8).translate(-0.26, 3.11, 0.8), 0x1B1B22], [new T.SphereGeometry(0.08, 10, 8).translate(0.26, 3.11, 0.8), 0x1B1B22],
        [new T.ConeGeometry(0.17, 0.62, 10).rotateZ(0.5).translate(-0.6, 3.68, 0), pale], [new T.ConeGeometry(0.17, 0.62, 10).rotateZ(-0.5).translate(0.6, 3.68, 0), pale],
        [pill(0.3, 0.45, -0.52, 0.45, 0), dark], [pill(0.3, 0.45, 0.52, 0.45, 0), dark]
    ]);
}
const armShape = (color) => merge([[pill(0.27, 0.95, 0, -0.62, 0), color], [new T.SphereGeometry(0.42, 14, 12).translate(0, -1.4, 0), new T.Color(color).multiplyScalar(0.75).getHex()]]);
function sawShape(r) {
    const s = new T.Shape(), teeth = 14;
    for (let i = 0; i < teeth * 2; i++) { const a = i / (teeth * 2) * Math.PI * 2, d = i % 2 ? r * 0.8 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d); }
    return new T.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }).translate(0, 0, -0.04);
}

// ---------- Yazılı yüzeyler ----------
function board(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return { map, g: canvas.getContext('2d'), w, h, text: null };
}
const GATE = { good: ['rgba(45,140,255,.5)', '#1767D1'], bad: ['rgba(240,60,70,.55)', '#B3202C'], gun: ['rgba(160,90,240,.58)', '#6A31B5'] };
export const sideText = (s) => s.op === 'gun' ? 'SİLAH' : s.op === 'power' ? `GÜÇ` : s.op === '+' ? (Math.round(s.v) < 0 ? `−${-Math.round(s.v)}` : `+${Math.round(s.v)}`) : `${s.op}${s.v}`;
function paintGate(b, side) {
    const text = sideText(side), full = side.shoot && side.v >= side.top;
    if (b.text === text + full) return;
    b.text = text + full;
    const special = side.op === 'gun' || side.op === 'power', bad = side.op === '÷' || (side.op === '+' && Math.round(side.v) < 0);
    const [fill, edge] = GATE[special ? 'gun' : bad ? 'bad' : 'good'], { g, w, h } = b;
    g.clearRect(0, 0, w, h);
    g.fillStyle = fill; g.fillRect(0, 0, w, h);
    g.strokeStyle = edge; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const write = (t, size, y) => { g.font = `900 ${size}px Inter, system-ui, sans-serif`; g.lineWidth = size * 0.16; g.strokeStyle = edge; g.strokeText(t, w / 2, y); g.fillStyle = '#fff'; g.fillText(t, w / 2, y); };
    if (special) { write(text, 58, h * 0.36); write(side.op === 'gun' ? '▲' : '+%25', 48, h * 0.7); }
    else write(text, side.shoot ? 84 : 96, side.shoot ? h * 0.4 : h * 0.52);
    if (side.shoot) {
        // Hedef işareti: bu kapıya ateş edilir
        g.strokeStyle = '#fff'; g.lineWidth = 6;
        g.beginPath(); g.arc(w / 2, h * 0.78, 20, 0, 7); g.stroke();
        g.fillStyle = full ? '#7CFF9B' : '#fff'; g.beginPath(); g.arc(w / 2, h * 0.78, 8, 0, 7); g.fill();
    }
    b.map.needsUpdate = true;
}
function paintNumber(b, value, prize) {
    const text = `${value}|${prize}`;
    if (b.text === text) return;
    b.text = text;
    const { g, w, h } = b;
    g.clearRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const write = (t, size, y, color, edge) => { g.font = `900 ${size}px Inter, system-ui, sans-serif`; g.lineWidth = size * 0.2; g.strokeStyle = edge; g.strokeText(t, w / 2, y); g.fillStyle = color; g.fillText(t, w / 2, y); };
    write(String(value), 76, prize ? h * 0.68 : h * 0.5, '#fff', '#4A2A12');
    if (prize) write(`+${prize}`, 52, h * 0.24, '#8FE3FF', '#0F4C8A');
    b.map.needsUpdate = true;
}

// ---------- Sahne ----------
let shared = null;              // tek çizici bütün bölümlerde kullanılır; telefon açık bağlam sayısını sınırlar
function getRenderer() {
    if (shared && !shared.getContext().isContextLost()) return shared;
    shared = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    return shared;
}

function createScene(stage, level) {
    const world = WORLDS[level.tier], renderer = getRenderer(), scene = new T.Scene(), camera = new T.PerspectiveCamera(48, 1, 0.1, 90);
    const trash = [];
    const keep = (x) => { trash.push(x); return x; };
    scene.background = new T.Color(world.sky);
    scene.fog = new T.Fog(world.sky, 24, 48);
    scene.add(new T.HemisphereLight(0xffffff, world.land, level.tier === 'usta' ? 2.3 : 2.1));
    const sun = new T.DirectionalLight(0xFFF3DC, 2.2);
    sun.position.set(-4, 9, 6);
    scene.add(sun, sun.target);
    const lambert = (o) => keep(new T.MeshLambertMaterial(o)), plain = (o) => keep(new T.MeshBasicMaterial(o));
    const paintMat = lambert({ vertexColors: true });
    const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(keep(geo), mat); m.position.set(x, y, z); scene.add(m); return m; };
    const many = (geo, mat, count) => { const m = new T.InstancedMesh(keep(geo), mat, count); m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; scene.add(m); trash.push(m); return m; };
    const dummy = new T.Object3D(), tint = new T.Color();
    const place = (mesh, i, x, y, z, ry = 0, s = 1, rx = 0) => { dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, 0); if (typeof s === 'number') dummy.scale.setScalar(s); else dummy.scale.set(...s); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); };

    // Takımla birlikte kayan zemin
    const moving = new T.Group();
    scene.add(moving);
    const slab = (w, h, d, color, x, y) => { const m = new T.Mesh(keep(new T.BoxGeometry(w, h, d)), lambert({ color })); m.position.set(x, y, -22); moving.add(m); };
    slab(80, 0.2, 90, world.land, 0, -0.45);
    slab(ROAD * 2 + 0.5, 0.3, 90, world.road, 0, -0.15);
    slab(0.28, 0.36, 90, world.rail, -ROAD - 0.35, 0.1);
    slab(0.28, 0.36, 90, world.rail, ROAD + 0.35, 0.1);
    const dashes = many(new T.BoxGeometry(0.12, 0.02, 1), lambert({ color: new T.Color(world.road).multiplyScalar(0.82).getHex() }), 40);
    const props = many(PROP_SHAPES[world.prop](), paintMat, PROPS);

    const troops = many(soldierShape(), paintMat, SHOWN);
    const kinds = { walker: many(foeShape(0x6B5B95, 0x9BD770), paintMat, MAX_FOES), runner: many(foeShape(0xD9363E, 0xB5E08A), paintMat, MAX_FOES), brute: many(foeShape(0xC4622D, 0x7FB36A, 1.35), paintMat, 20) };
    const legs = many(legShape(), lambert({ color: 0xffffff }), (SHOWN + MAX_FOES) * 2);
    const blobs = many(new T.CircleGeometry(0.2, 14).rotateX(-Math.PI / 2), plain({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false }), SHOWN + MAX_FOES + 2);
    const shots = many(new T.CapsuleGeometry(0.05, 0.3, 2, 6).rotateX(Math.PI / 2), plain({ color: 0xffffff }), MAX_SHOTS);
    const bits = many(new T.IcosahedronGeometry(0.09, 0), lambert({ color: 0xffffff }), MAX_BITS);
    const LEG = { men: new T.Color(0x174A9C), walker: new T.Color(0x3F3A5C), runner: new T.Color(0x5B1D22), brute: new T.Color(0x5A3A22) };
    for (const m of [legs, bits, shots, ...Object.values(kinds)]) for (let i = 0; i < m.instanceMatrix.count; i++) m.setColorAt(i, tint.set(0xffffff));

    // Bölümün parçaları
    const things = new Map(), panel = keep(new T.PlaneGeometry(2.9, 1.75)), post = keep(new T.CylinderGeometry(0.08, 0.08, 2, 10)), postMat = lambert({ color: 0xffffff });
    const crateGeo = keep(new T.BoxGeometry(1, 1, 1)), wood = lambert({ color: 0xC98A45 }), rim = lambert({ color: 0x8A5526 }), barrelGeo = keep(new T.CylinderGeometry(0.5, 0.5, 1, 18)), red = lambert({ color: 0xD9483B }), steel = lambert({ color: 0xE6EDF4 });
    const face = keep(new T.PlaneGeometry(1.5, 1.2)), spikeGeo = keep(new T.ConeGeometry(0.11, 0.55, 7).translate(0, 0.27, 0));
    const label = (w, h) => { const b = board(w, h); trash.push(b.map); return b; };
    const build = (run) => {
        for (const i of run.items) {
            if (i.t === 'horde' || things.has(i)) continue;
            const group = new T.Group(), thing = { item: i, group };
            group.position.z = -i.z;
            if (i.t === 'gate') {
                thing.boards = i.sides.map((s, k) => {
                    const b = label(320, 200), m = new T.Mesh(panel, plain({ map: b.map, transparent: true, side: T.DoubleSide, depthWrite: false }));
                    m.position.set(k ? 1.5 : -1.5, 0.98, 0);
                    group.add(m);
                    paintGate(b, s);
                    return { b, m };
                });
                [-2.98, 0, 2.98].forEach(x => { const p = new T.Mesh(post, postMat); p.position.set(x, 1, 0); group.add(p); });
            } else if (i.t === 'crate') {
                const body = new T.Mesh(i.wall ? barrelGeo : crateGeo, i.wall ? red : wood);
                body.scale.set(i.wall ? 1.75 : 2.3, i.wall ? 1.35 : 1.2, i.wall ? 1.1 : 1);
                body.position.y = i.wall ? 0.68 : 0.6;
                group.add(body);
                for (const y of i.wall ? [0.25, 1.1] : [0.08, 1.12]) { const r = new T.Mesh(i.wall ? barrelGeo : crateGeo, i.wall ? steel : rim); r.scale.set(i.wall ? 1.81 : 2.36, 0.13, i.wall ? 1.16 : 1.06); r.position.y = y; group.add(r); }
                thing.b = label(192, 154);
                const m = new T.Mesh(face, plain({ map: thing.b.map, transparent: true, depthWrite: false }));
                m.position.set(0, i.men ? 0.95 : 0.7, 0.62);
                m.rotation.x = -0.25;
                group.add(m);
                group.position.x = i.x;
                paintNumber(thing.b, i.hp, i.men);
            } else if (i.t === 'saw') {
                const blade = new T.Mesh(keep(sawShape(i.r)), steel), hub = new T.Mesh(ballGeo(), red);
                blade.position.y = hub.position.y = 0.42;
                thing.blade = blade;
                group.add(blade, hub);
                if (i.amp) { const rail = new T.Mesh(crateGeo, rim); rail.scale.set(5.6, 0.03, 0.12); rail.position.y = 0.02; thing.rail = rail; rail.position.z = -i.z; scene.add(rail); }
            } else if (i.t === 'spikes') {
                const plate = new T.Mesh(crateGeo, rim);
                plate.scale.set(i.w * 2 - 0.1, 0.05, i.len);
                plate.position.set(0, 0.02, -i.len / 2);
                const cones = new T.InstancedMesh(spikeGeo, steel, 35);
                trash.push(cones);
                for (let k = 0; k < 35; k++) place(cones, k, -1.2 + (k % 7) * 0.4, 0, -0.25 - Math.floor(k / 7) * (i.len - 0.5) / 4);
                thing.cones = cones;
                group.add(plate, cones);
                group.position.x = i.x;
            }
            scene.add(group);
            things.set(i, thing);
        }
        if (!level.boss && !level.endless) {
            const b = label(256, 64);
            for (let k = 0; k < 32; k++) { b.g.fillStyle = (k + Math.floor(k / 16)) % 2 ? '#fff' : '#22252D'; b.g.fillRect((k % 16) * 16, Math.floor(k / 16) * 32, 16, 32); }
            add(new T.PlaneGeometry(ROAD * 2 + 0.4, 1.5).rotateX(-Math.PI / 2), plain({ map: b.map }), 0, 0.02, -level.end);
        }
    };
    // Sonsuz koşuda geride kalan parçalar sahneden çıkar, yazılı yüzeyleri bellekten silinir
    const prune = (run) => {
        for (const [i, th] of things) {
            if (i.z > run.z - 8) continue;
            scene.remove(th.group);
            if (th.rail) scene.remove(th.rail);
            th.boards?.forEach(({ b, m }) => { b.map.dispose(); m.material.dispose(); });
            th.b?.map.dispose();
            things.delete(i);
        }
    };
    let hubGeo = null;
    function ballGeo() { return hubGeo ||= keep(new T.SphereGeometry(0.17, 12, 10)); }

    // Dev
    let boss = null;
    const lanes = [-1, 0, 1].map(l => { const m = add(new T.PlaneGeometry(1.96, 13).rotateX(-Math.PI / 2), plain({ color: 0xFF2B2B, transparent: true, opacity: 0, depthWrite: false }), l * 2, 0.03, 0); m.visible = false; return m; });
    const ensureBoss = () => {
        if (boss || !level.boss) return;
        const group = new T.Group(), body = new T.Mesh(keep(bossShape(world.boss)), lambert({ vertexColors: true })), armGeo = keep(armShape(world.boss));
        const arms = [-1.15, 1.15].map(x => { const a = new T.Mesh(armGeo, body.material); a.position.set(x, 2.25, 0.1); group.add(a); return a; });
        group.add(body);
        group.position.set(0, 0, -level.end);
        scene.add(group);
        boss = { group, body, arms, slam: 0, fall: 0 };
    };
    ensureBoss();

    // ---------- Askerlerin yeri ----------
    const spots = Array.from({ length: SHOWN }, () => ({ x: 0, z: 0, on: false }));
    const GOLD = Math.PI * (3 - Math.sqrt(5));
    const particles = [];
    const spray = (x, y, z, color, n, power = 2.6) => {
        if (calm.matches) n = Math.ceil(n / 3);
        for (let k = 0; k < n; k++) {
            if (particles.length >= MAX_BITS) particles.shift();
            const a = Math.random() * 6.28, v = power * (0.4 + Math.random() * 0.6);
            particles.push({ x, y, z, vx: Math.cos(a) * v, vy: 1.5 + Math.random() * power, vz: Math.sin(a) * v, life: 0.45 + Math.random() * 0.35, color, s: 0.6 + Math.random() * 0.9 });
        }
    };
    let shake = 0, view = { w: 1, h: 1, back: 8 }, look = 0;
    const point = new T.Vector3();

    const api = {
        canvas: renderer.domElement,
        build,
        extend(run) { prune(run); level.boss = run.level.boss; level.end = run.level.end; build(run); ensureBoss(); if (boss) boss.group.rotation.x = 0; },
        size() {
            const w = stage.clientWidth, h = stage.clientHeight;
            if (!w || !h) return;
            renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1) * api.quality);
            renderer.setSize(w, h, false);
            camera.aspect = w / h;
            // Yolun tamamı ekrana sığacak uzaklık
            view = { w, h, back: Math.max(7.6, 3.75 / (Math.tan(24 * Math.PI / 180) * camera.aspect)) };
            camera.updateProjectionMatrix();
        },
        quality: 1,
        shake(v) { if (!calm.matches) shake = Math.max(shake, v); },
        spray,
        slam() { if (boss) boss.slam = 0.35; },
        toScreen(x, y, z) { point.set(x, y, -z).project(camera); return [(point.x + 1) / 2 * view.w, (1 - point.y) / 2 * view.h]; },
        draw(run, dt, extra, party) {
            const t = run.time + extra, still = run.boss || run.over, z0 = run.z + (still ? 0 : extra * SPEED);
            // Kamera
            shake = Math.max(0, shake - dt * 1.6);
            look += (run.x * 0.28 - look) * Math.min(1, dt * 5);
            const b = view.back, jolt = shake * 0.22;
            camera.position.set(look + (Math.random() - 0.5) * jolt, b * 0.72 + (Math.random() - 0.5) * jolt, -z0 + b * 0.72);
            camera.lookAt(look * 0.7, 0.2, -z0 - 5.4);
            sun.position.set(-4, 9, -z0 + 6); sun.target.position.set(0, 0, -z0); 
            moving.position.z = -z0;
            const firstDash = Math.floor((z0 - 8) / 2.4);
            dashes.count = 40;
            for (let i = 0; i < 40; i++) place(dashes, i, i % 2 ? 1 : -1, 0.005, -(firstDash + Math.floor(i / 2)) * 2.4);
            const firstProp = Math.floor((z0 - 9) / PROP_GAP);
            props.count = PROPS;
            for (let i = 0; i < PROPS; i++) { const k = firstProp + Math.floor(i / 2), side = i % 2 ? 1 : -1, h = ((k * 73 + (side > 0 ? 31 : 0)) % 97) / 97; place(props, i, side * (4.7 + h * 3.2), -0.35, -(k + h * 0.5) * PROP_GAP, h * 6, 0.75 + h * 0.7); }

            // Takım
            const n = Math.min(SHOWN, run.men), spread = n > 1 ? run.r / Math.sqrt(n) : 0;
            let leg = 0, blob = 0;
            troops.count = n;
            const ease = Math.min(1, dt * 11);
            for (let i = 0; i < SHOWN; i++) {
                const s = spots[i];
                if (i >= n) { s.on = false; continue; }
                const d = spread * Math.sqrt(i + 0.35), a = i * GOLD, tx = run.x + Math.cos(a) * d, tz = Math.sin(a) * d;
                if (!s.on) { s.on = true; s.x = run.x + (Math.random() - 0.5) * 0.3; s.z = -0.5; }
                s.x += (tx - s.x) * ease; s.z += (tz - s.z) * ease;
                const swing = Math.sin(t * 13 + i * 1.7), hop = party ? Math.abs(Math.sin(t * 7 + i)) * 0.35 : Math.abs(swing) * 0.05;
                const x = s.x, z = -(z0 + s.z);
                place(troops, i, x, hop, z, party ? Math.sin(t * 3 + i) * 0.7 : (tx - s.x) * -0.5);
                for (const side of [-1, 1]) { place(legs, leg, x + side * 0.065, 0.27 + hop, z, 0, 1, still && !party ? 0 : swing * side * 0.75); legs.setColorAt(leg++, LEG.men); }
                place(blobs, blob++, x, 0.012, z);
            }
            // Düşmanlar
            const used = { walker: 0, runner: 0, brute: 0 };
            for (const f of run.foes) {
                const mesh = kinds[f.kind], i = used[f.kind];
                if (i >= mesh.instanceMatrix.count || leg > legs.instanceMatrix.count - 2) continue;
                used[f.kind]++;
                const s = f.kind === 'brute' ? 1.75 : f.kind === 'runner' ? 0.95 : 1, swing = Math.sin(t * (f.kind === 'runner' ? 14 : 8) + f.id), z = -f.z + (f.awake && !run.over ? extra * FOES[f.kind].speed : 0);
                f.flash = Math.max(0, (f.flash || 0) - dt * 7);
                place(mesh, i, f.x, Math.abs(swing) * 0.04, z, swing * 0.12, s);
                mesh.setColorAt(i, tint.setRGB(1 + f.flash * 2, 1 + f.flash * 2, 1 + f.flash * 2));
                for (const side of [-1, 1]) { place(legs, leg, f.x + side * 0.075 * s, 0.27 * s, z, 0, s, f.awake ? swing * side * 0.6 : 0); legs.setColorAt(leg++, LEG[f.kind]); }
                place(blobs, blob++, f.x, 0.012, z, 0, s);
            }
            for (const k in kinds) { kinds[k].count = used[k]; kinds[k].instanceMatrix.needsUpdate = true; kinds[k].instanceColor.needsUpdate = true; }
            legs.count = leg; blobs.count = blob;
            // Mermiler
            const live = run.over ? [] : run.shots.slice(0, MAX_SHOTS), size = 0.9 + run.gun * 0.16;
            shots.count = live.length;
            live.forEach((s, i) => { place(shots, i, s.x, 0.46, -(s.z + extra * 24), 0, size); shots.setColorAt(i, tint.set(SHOT_COLORS[run.gun])); });
            // Parçacıklar
            for (let i = particles.length - 1; i >= 0; i--) {
                const p = particles[i];
                p.life -= dt; p.vy -= 9 * dt;
                p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt;
                if (p.life <= 0) particles.splice(i, 1);
            }
            bits.count = particles.length;
            particles.forEach((p, i) => { place(bits, i, p.x, p.y, -p.z, p.life * 9, p.s * Math.min(1, p.life * 3)); bits.setColorAt(i, tint.set(p.color)); });
            for (const m of [dashes, props, troops, legs, blobs, shots, bits]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }

            // Kapılar, sandıklar, tuzaklar
            for (const [i, th] of things) {
                const far = i.z - z0;
                const shown = far < 50 && far > -5;
                th.group.visible = shown;
                if (th.rail) th.rail.visible = shown;
                if (!shown) continue;
                if (i.t === 'gate') {
                    th.group.position.x = run.slideX(i);
                    th.boards.forEach(({ b, m }, k) => { paintGate(b, i.sides[k]); if (i.done) m.material.opacity = Math.max(0, m.material.opacity - dt * (i.taken === k ? 5 : 2)); });
                } else if (i.t === 'crate') {
                    if (i.done) { th.group.visible = false; continue; }
                    paintNumber(th.b, Math.max(1, Math.ceil(i.hp)), i.men);
                    th.pop = Math.max(0, (th.pop || 0) - dt * 8);
                    th.group.scale.setScalar(1 + th.pop * 0.05);
                } else if (i.t === 'saw') {
                    th.group.position.x = run.sawX(i);
                    th.blade.rotation.z = t * 11;
                } else if (i.t === 'spikes') {
                    const up = run.spikesUp(i) ? 1 : 0.12;
                    th.cones.scale.y += (up - th.cones.scale.y) * Math.min(1, dt * 14);
                }
            }
            // Dev ve uyarı şeritleri
            const e = run.boss;
            for (let k = 0; k < 3; k++) {
                const on = Boolean(e?.warn?.includes(k - 1));
                lanes[k].visible = on;
                if (on) { lanes[k].position.z = -z0 - 5; lanes[k].material.opacity = 0.28 + 0.24 * Math.sin(t * 16); }
            }
            if (boss) {
                boss.group.visible = Boolean(level.boss) && level.end - z0 < 50;
                if (level.endless && !e) boss.group.position.set(0, 0, -level.end);
                boss.slam = Math.max(0, boss.slam - dt);
                if (e) boss.group.position.set(e.x, 0, -e.z);
                const flash = e ? e.hit * 7 : 0, breathe = 1 + Math.sin(t * 3) * 0.02;
                boss.body.material.color.setRGB(1 + flash, 1 + flash, 1 + flash);
                boss.group.scale.set(1.08, 1.08 * breathe, 1.08);
                const lift = e?.warn ? -2.7 : boss.slam > 0 ? -0.9 : -0.25 + Math.sin(t * 3) * 0.12;
                boss.arms.forEach(a => { a.rotation.x += (lift - a.rotation.x) * Math.min(1, dt * (boss.slam > 0 ? 24 : 6)); });
                if (run.over === 'won') { boss.fall = Math.min(1, boss.fall + dt * 1.8); boss.group.rotation.x = -boss.fall * boss.fall * 1.5; }
            }
            renderer.render(scene, camera);
        },
        pop(item) { const th = things.get(item); if (th) th.pop = 1; },
        dispose() {
            things.clear();
            for (const x of trash) x.dispose?.();
            scene.traverse(o => { if (o.isLight) o.dispose?.(); });
            renderer.renderLists.dispose();
            renderer.domElement.remove();
        }
    };
    return api;
}

// ---------- Oyun ekranı ----------
export function mount(root, { spec, section, best, hint: coins, shop, onChange, onEnd }) {
    // Sonsuz koşunun dünyası her gün değişir
    const endless = Boolean(spec.endless), tier = endless ? TIERS[Math.floor(Date.now() / 86_400_000) % TIERS.length] : spec.tier, open = Math.min(section, PER_TIER), finished = section > PER_TIER;
    let at = Math.min(open, wish[tier] || (finished ? 1 : open));
    let stopped = false, scene = null, run = null, level = null, raf = 0, last = 0, stock = 0, slow = 0, frames = 0, mode = 'ready', helps = 0, endTimer = 0, party = false;
    root.innerHTML = `
        <div class="sq-stage" tabindex="-1">
            <div class="sq-top"><span class="sq-bar"><i></i></span><b class="sq-gun"></b></div>
            <div class="sq-boss hidden"><span>Dev</span><span class="sq-bar is-boss"><i></i></span></div>
            <b class="sq-men"></b>
            <div class="sq-pops" aria-hidden="true"></div>
            <div class="sq-start">
                <div class="sq-pick"><button type="button" data-step="-1" aria-label="Önceki bölüm">${icon('chevron_left')}</button><span><b></b><small></small></span><button type="button" data-step="1" aria-label="Sonraki bölüm">${icon('chevron_right')}</button></div>
                <p class="sq-news" aria-live="polite"></p>
                <p class="sq-go">${icon('play_arrow')}<span></span></p>
                <button type="button" class="sq-up" data-key="shop">${icon('bolt')}<span>Geliştir</span></button>
            </div>
        </div>
        <div class="gm-tools sq-tools">
            <button type="button" data-key="pause">${icon('pause')}<span>Durdur</span></button>
            <button type="button" data-key="help" aria-label="Destek askeri çağır, ${coins.cost} altın"><span class="gm-hint-top">${icon('group')}<span class="gm-cost"><span class="material-symbols-rounded gm-coin-ic" aria-hidden="true">paid</span>${coins.cost}</span></span><span>Destek çağır</span></button>
        </div>`;
    const $ = (s) => root.querySelector(s), stage = $('.sq-stage'), start = $('.sq-start'), badge = $('.sq-men'), pops = $('.sq-pops');
    const bar = $('.sq-top .sq-bar i'), bossBox = $('.sq-boss'), bossBar = $('.sq-boss .sq-bar i');

    const float = (text, x, z, tone) => {
        if (pops.childElementCount > 7 || !scene) return;
        const [px, py] = scene.toScreen(x, 1.3, z), el = document.createElement('b');
        el.className = `is-${tone}`;
        el.textContent = text;
        pops.appendChild(el);
        el.style.left = `${Math.max(34, Math.min(stage.clientWidth - 34, px))}px`;
        el.style.top = `${py}px`;
        setTimeout(() => el.remove(), 850);
    };

    const showStart = (kind) => {
        mode = kind;
        start.classList.remove('hidden');
        start.dataset.kind = kind;
        $('.sq-pick').classList.toggle('is-endless', endless);
        $('.sq-pick b').textContent = !endless ? `${at}. bölüm` : kind === 'paused' ? `${run.wave}. dalga` : 'Sonsuz Koşu';
        $('.sq-pick small').textContent = endless ? `${WORLDS[tier].name}${best ? `, en iyi ${best} dalga` : ''}` : `${WORLDS[tier].name}${level.boss ? ', dev bölümü' : ''}`;
        $('[data-step="-1"]').disabled = at <= 1;
        $('[data-step="1"]').disabled = at >= open;
        $('.sq-up').classList.toggle('hidden', kind !== 'ready');
        $('.sq-news').textContent = kind === 'paused' ? 'Oyun durdu.' : endless ? 'Her dalga biraz daha zor. Dördüncü dalgalarda dev var.' : NEWS[level.global] || (level.boss ? 'Yolun sonunda dev bekliyor.' : finished && at === 1 ? 'Bu dünyayı bitirdin! Bölümleri yeniden oynayabilirsin.' : `3 yıldız için en az ${level.target} askerle bitir.`);
        $('.sq-go > span:last-child').textContent = kind === 'paused' ? 'Sürdürmek için dokun' : 'Başlamak için dokun';
        paintTools();
    };
    const paintTools = () => {
        $('[data-key="pause"]').disabled = mode !== 'play';
        $('[data-key="help"]').disabled = mode !== 'play' || helps >= 2;
    };
    const paintHud = () => {
        badge.textContent = run.men;
        badge.classList.toggle('hidden', mode === 'ready' || mode === 'paused' || run.men <= 0);
        const [x, y] = scene.toScreen(run.x, 1.35, run.z + run.r * 0.4);
        badge.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
        bar.style.width = `${Math.max(0, Math.min(100, endless ? (run.z - run.from) / (run.goal - run.from) * 100 : run.z / level.end * 100))}%`;
        const gun = GUNS[run.gun].name;
        if ($('.sq-gun').textContent !== gun) $('.sq-gun').textContent = gun;
        if (run.boss) bossBar.style.width = `${Math.max(0, run.boss.hp / run.boss.max * 100)}%`;
    };

    const load = () => {
        scene?.dispose();
        level = endless ? endlessLevel(tier, 1 + Math.floor(Math.random() * 1e6)) : levelOf(tier, at);
        run = new Run(level, shop.perks());
        scene = createScene(stage, level);
        stage.prepend(scene.canvas);
        scene.build(run);
        scene.size();
        helps = 0; stock = 0; party = false;
        bossBox.classList.add('hidden');
        onChange({ done: true, section: at }, endless ? '1. dalga' : `${at}. bölüm`);
        scene.draw(run, 0.016, 0, false);
        paintHud();
        showStart('ready');
    };

    const events = () => {
        for (const e of run.events) {
            if (e.type === 'fire') fx('shot', run.gun);
            else if (e.type === 'hit') { if (e.foe) e.foe.flash = 1; else if (e.item) scene.pop(e.item); }
            else if (e.type === 'kill') { fx('kill'); scene.spray(e.x, 0.5, e.z, e.foe.kind === 'runner' ? 0xD9363E : e.foe.kind === 'brute' ? 0xC4622D : 0x9BD770, e.foe.kind === 'brute' ? 12 : 5); }
            else if (e.type === 'clash') scene.spray(e.x, 0.5, e.z, 0x2F80F5, 4);
            else if (e.type === 'break') { scene.spray(e.item.x, 0.7, e.item.z, e.item.wall ? 0xD9483B : 0xC98A45, 16, 3.4); fx('crash'); }
            else if (e.type === 'gain' && e.n > 0) { float(`+${e.n}`, e.x, run.z + 1, 'good'); scene.spray(run.x, 0.4, run.z, 0x6FC3FF, 8); fx('good'); }
            else if (e.type === 'lose') { float(`−${e.n}`, e.x, run.z + 0.8, 'bad'); const hard = e.why === 'crate' || e.why === 'gate' || e.why === 'slam'; scene.shake(hard ? 0.8 : 0.25); if (e.why !== 'slam') fx(e.why === 'gate' ? 'bad' : 'hurt'); }
            else if (e.type === 'gun') { float(GUNS[run.gun].name, e.x, run.z + 1, 'gun'); scene.spray(run.x, 0.5, run.z, 0xB57BFF, 14); fx('power'); }
            else if (e.type === 'power') { float('Güç +%25', e.x, run.z + 1, 'gun'); fx('power'); }
            else if (e.type === 'boss' || e.type === 'call') { if (e.type === 'boss') bossBox.classList.remove('hidden'); scene.shake(1); fx('roar'); }
            else if (e.type === 'warn') fx('warn');
            else if (e.type === 'extend') scene.extend(run);
            else if (e.type === 'wave') { onChange({ done: true, section: at }, `${e.n}. dalga`); float(`${e.n}. dalga`, 0, run.z + 4, 'gun'); fx('good'); }
            else if (e.type === 'slam') { scene.slam(); scene.shake(1.2); fx('slam'); e.lanes.forEach(l => scene.spray(l * 2, 0.1, run.z + 1.5, 0xFFB52E, 14, 4)); }
            else if (e.type === 'bossdown') { scene.spray(e.x, 2, e.z, WORLDS[tier].boss, 50, 6); scene.shake(1.6); fx('boom'); if (endless) bossBox.classList.add('hidden'); }
            else if (e.type === 'over') finish(e.won);
        }
        run.events.length = 0;
    };
    const finish = (won) => {
        if (endless) return finishEndless();
        mode = 'over';
        party = won;
        paintTools();
        const stars = won ? Math.min(helps ? 2 : 3, starsFor(run.men, level.target)) : 0, record = Math.max(at, finished ? PER_TIER : 0);
        if (won) wish[tier] = at < open ? at + 1 : 0; else wish[tier] = at;
        // Kutlama sırasında çıkılırsa sonuç yine kaydedilir (games.js flushPendingEnds)
        if (won) onChange({ done: true, section: at, pendingEnd: { won: true, record, stars } }, `${at}. bölüm`);
        const percent = Math.min(99, Math.round(run.z / level.end * 100)), next = TIERS[TIERS.indexOf(tier) + 1];
        const text = won
            ? `${run.men} askerle bitirdin.${helps ? ' Destek çağırınca en çok 2 yıldız alınır.' : stars < 3 ? ` 3 yıldız için ${level.target} asker gerek.` : ''}${at === PER_TIER && next ? ` ${WORLDS[tier].name} tamam, sırada ${WORLDS[next].name} var.` : ''}`
            : run.boss ? `Devin canı %${Math.max(1, Math.round(run.boss.hp / run.boss.max * 100))} kalmıştı.` : `Yolun %${percent} kadarını geçtin.`;
        endTimer = setTimeout(() => { if (!stopped) onEnd({ won, record, stars, title: won ? `${at}. bölüm bitti` : 'Takım dağıldı', text }); }, won ? 1700 : 1000);
    };

    const finishEndless = () => {
        mode = 'over';
        paintTools();
        const waves = run.wave - 1, won = waves >= 2, stars = !won ? 0 : Math.min(helps ? 2 : 3, waves >= 12 ? 3 : waves >= 6 ? 2 : 1), next = waves < 2 ? 2 : waves < 6 ? 6 : 12;
        if (won) onChange({ done: true, section: at, pendingEnd: { won: true, record: waves, stars } }, `${run.wave}. dalga`);
        const text = `${best && waves > best ? 'Yeni rekorun! ' : ''}En kalabalık anında ${run.best} askerin vardı.${waves < 12 ? ` ${waves < 2 ? 1 : waves < 6 ? 2 : 3} yıldız için ${next} dalga geç.` : ''}`;
        endTimer = setTimeout(() => { if (!stopped) onEnd({ won, record: waves, stars, title: waves ? `${waves} dalga geçtin` : 'Takım dağıldı', text }); }, 1100);
    };

    const paused = () => document.hidden || document.body.classList.contains('mzr-sheet-open');
    const frame = (now) => {
        if (stopped) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
        last = now;
        if (mode === 'play' && paused()) showStart('paused');
        if (mode === 'ready' || mode === 'paused') { if (mode === 'ready' && !paused()) { stage.dataset.idle = ''; scene.draw(run, dt, 0, false); } return; }
        // Yavaş telefonda çözünürlük bir kez düşürülür
        if (mode === 'play') { frames++; if (dt > 0.026) slow++; if (frames === 90) { if (slow > 30 && scene.quality > 0.6) { scene.quality = 0.6; scene.size(); } frames = slow = 0; } }
        if (mode === 'play') {
            stock += dt;
            while (stock >= STEP && !run.over) { run.step(); stock -= STEP; }
            events();
        }
        scene.draw(run, dt, mode === 'play' ? stock : 0, party);
        paintHud();
    };

    // ---------- Dokunma ve düğmeler ----------
    let drag = null;
    const begin = () => { start.classList.add('hidden'); mode = 'play'; last = performance.now(); stock = 0; paintTools(); };
    stage.onpointerdown = (e) => {
        if (e.button || e.target.closest('button')) return;
        if (mode === 'ready' || mode === 'paused') begin();
        if (mode !== 'play') return;
        drag = { id: e.pointerId, x: e.clientX, from: run.want };
        try { stage.setPointerCapture(e.pointerId); } catch { /* işaretçi bırakılmış olabilir */ }
    };
    stage.onpointermove = (e) => {
        if (!drag || e.pointerId !== drag.id || mode !== 'play') return;
        // Parmağın gittiği yol kadar: ekranın yarısı yolun bir ucundan ötekine götürür
        run.want = drag.from + (e.clientX - drag.x) / stage.clientWidth * ROAD * 3.4;
        const room = ROAD - radiusOf(run.men) * 0.8;
        if (Math.abs(run.want) > room) { run.want = Math.sign(run.want) * room; drag.from = run.want; drag.x = e.clientX; }
    };
    stage.onpointerup = stage.onpointercancel = (e) => { if (drag?.id === e.pointerId) drag = null; };
    root.onclick = (e) => {
        const step = Number(e.target.closest('[data-step]')?.dataset.step), key = e.target.closest('[data-key]')?.dataset.key;
        if (step && (mode === 'ready' || mode === 'paused')) { at = Math.max(1, Math.min(open, at + step)); wish[tier] = at; load(); }
        else if (key === 'shop' && mode === 'ready') shop.open(() => { if (!stopped && mode === 'ready') load(); });
        else if (key === 'pause' && mode === 'play') showStart('paused');
        else if (key === 'help' && mode === 'play' && helps < 2) {
            const ok = coins.check(), paid = ok.ok ? coins.charge() : ok;
            if (!paid.ok) { showStart('paused'); $('.sq-news').textContent = paid.message.replace('İpucu', 'Destek'); return; }
            helps++;
            run.gain(Math.max(6, Math.ceil(run.men * 0.4)));
            paintTools();
        }
    };
    const watch = new ResizeObserver(() => { if (scene && !stopped) { scene.size(); scene.draw(run, 0.001, 0, party); paintHud(); } });

    load();
    watch.observe(stage);
    raf = requestAnimationFrame(frame);
    return {
        press(key) {
            if (key === ' ' || key === 'Enter') { if (mode === 'ready' || mode === 'paused') begin(); return; }
            if (mode === 'ready' || mode === 'paused') begin();
            if (mode === 'play') run.want += key === 'ArrowLeft' ? -0.9 : 0.9;
        },
        stop() {
            stopped = true;
            cancelAnimationFrame(raf);
            clearTimeout(endTimer);
            watch.disconnect();
            scene?.dispose();
            scene = null;
        },
        // Sınama için
        peek: () => ({ run, level, mode, begin, RANGE })
    };
}
