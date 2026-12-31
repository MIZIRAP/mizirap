// Kale Nöbeti'nin sahnesi: dünya, kale, yapılar, kalabalıklar, mermiler ve etkiler. Kurallar castle-core.js dosyasındadır.
// Kuleler burada parça parça kurulur; karakterler ve çevre KayKit modelleridir (Kay Lousberg, CC0, squad-models.js).
import * as T from "./assets/vendor/three-lite.js";
import { BUILDS, FOES, HERO, along, between, rng } from "./castle-core.js";
import { Crowd, Motion, frameOf, fresh, gaitOf, models } from "./squad-models.js";
import { Kit, blobMaterial, flat, grainTexture, studio, tuftGeometry, weather } from "./game-light.js";
import { LEVELS as DETAIL, canvas, dressed, getRenderer, glowMap, ground, repainted, smokeMap } from "./squad-scene.js";

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const HALF_WIDTH = 5.8;         // dar ekranda görünen yarım genişlik
export const LANDS = {
    kolay: {
        weather: 'pollen', name: 'Papatya Ovası', sky: '#BFE6F5', fog: 0xBFE6F5, sun: 0xFFF0CC, power: 2.7, ambient: [0xE4F4FF, 0x7E9B4E, 1.45], land: ['#79B53F', '#8CC64E', '#69A334'], path: ['#D9B989', '#E6CBA0', '#C6A373'], rim: '#A98A58', roof: 0xD9533B, water: [0x5CC3DE, 0x1F7FA8, 0xE9D3A2], stone: 0xC9C0AE, tuft: 0x5E9A36, dot: [0xFFFFFF, 0xFFD84D, 0xFF9EC1],
        near: [['treeB', 1.5, 2.2], ['treesA', 1.2, 1.5], ['rockC', 3, 5], ['treeA', 1.6, 2.4], ['treesB', 1.1, 1.5]], far: [['hill', 2.8, 3.8], ['mountain', 3.4, 4.8], ['windmill', 2.4, 3], ['treesA', 2, 2.6], ['home', 2.4, 3]]
    },
    orta: {
        weather: 'firefly', name: 'Balkabağı Bayırı', sky: '#E9B98A', fog: 0xDDA97C, sun: 0xFFD2A0, power: 2.8, ambient: [0xFFE2C8, 0x7A5A4A, 1.7], land: ['#A9853F', '#BC9A4E', '#93702F'], path: ['#7D6458', '#8F7466', '#6B544A'], rim: '#5C463C', roof: 0x7A3E8E, water: [0x7FA66A, 0x35563C, 0x6E5236], stone: 0x9C8A7C, tuft: 0xC25A24, dot: [0xF28A2A, 0xE0561A, 0xFFC65A],
        near: [['pineOrange', 0.4, 0.6], ['pumpkin', 0.5, 0.85], ['deadMedium', 0.5, 0.7], ['graveA', 0.42, 0.5], ['pine', 0.4, 0.55]], far: [['pineOrange', 0.7, 1], ['crypt', 0.42, 0.5], ['deadLarge', 0.8, 1.1], ['pine', 0.7, 0.95]]
    },
    zor: {
        weather: 'snow', name: 'Ayaz Yaylası', sky: '#D3E9F6', fog: 0xD3E9F6, sun: 0xFFFFFF, power: 2.4, ambient: [0xEAF5FF, 0x9DB9D0, 1.75], land: ['#E4EFF7', '#F6FBFF', '#CFE0EC'], path: ['#8FB0C9', '#A4C2D8', '#7B9DB8'], rim: '#7391AB', roof: 0x2C6FB5, water: [0xDDF4FF, 0x8CC7E6, 0xFFFFFF], stone: 0xB9CBDA, tuft: 0x9CC3DA, dot: [0xFFFFFF, 0xCBE8F8, 0x9FD4F0],
        near: [['pineSmall', 0.42, 0.6], ['rockC', 4, 6], ['pine', 0.38, 0.52], ['pineSmall', 0.36, 0.5]], far: [['pine', 0.65, 0.95], ['peak', 4, 6.5], ['pine', 0.6, 0.9]], repaint: { pine: [0x1F6F86, 0xF2FBFF], pineSmall: [0x1F6F86, 0xF2FBFF], peak: [0x6C8FB0, 0xF6FBFF], rockC: [0x7C9BB5, 0xF2FAFF] }
    },
    usta: {
        weather: 'ember', name: 'Kor Vadisi', sky: '#5A231C', fog: 0x5A231C, sun: 0xFFC08A, power: 2.9, ambient: [0xFFC0A0, 0x7A3A28, 1.8], land: ['#5C4A50', '#6B575C', '#4C3C43'], path: ['#C4683A', '#DB8248', '#A8522C'], rim: '#33262C', roof: 0x24262E, water: [0xFFB03A, 0xFF5A14, 0x2A1E22], stone: 0x4A3C42, tuft: 0x3A2C32, dot: [0xFF8A2E, 0xFF5A1E, 0xFFC24A], hot: true,
        near: [['pillar', 0.45, 0.6], ['rubble', 0.24, 0.34], ['skullPost', 0.5, 0.65], ['deadMedium', 0.5, 0.65]], far: [['peak', 3.5, 5], ['wallBroken', 0.8, 1.1], ['peak', 4, 6.5]], repaint: { peak: [0x2A1620, 0x7A4A44], deadMedium: [0x1E1418, 0x4A3034] }
    }
};
const ACCENT = { okcu: 0x3F9B4B, topcu: 0xC0522E, buz: 0x3FA9F0, yildirim: 0x8A4BE0, kisla: 0x2F6BD8, degirmen: 0xE0A21C, egitim: 0xF0B429 };
const INK = { okcu: '#2F8A3E', topcu: '#B7431F', buz: '#1E86CF', yildirim: '#7A3BD8', kisla: '#2559C0', degirmen: '#B97A06', egitim: '#C98A00' };
const CLOTH = [null, 0x2F6BD8, 0x8A3BD1, 0xB02A3A, 0xE07A18, 0xE8A920];

// ---------- Parçadan model ----------
let shapes = null;
const shape = () => shapes ||= { box: new T.BoxGeometry(1, 1, 1), drum: flat(new T.CylinderGeometry(0.86, 1, 1, 8)), ring: flat(new T.CylinderGeometry(1, 0.9, 1, 8)), tube: flat(new T.CylinderGeometry(1, 1, 1, 10)), cone: flat(new T.ConeGeometry(1, 1, 8)), gem: flat(new T.IcosahedronGeometry(1, 0)), ball: new T.SphereGeometry(1, 12, 8) };
const STONE = 0xA9B0B8, DARK = 0x7E868F, WOOD = 0x8A5A34, GOLD = 0xF2B632;
const topOf = (level) => 1.12 + level * 0.17;

/** Kulenin gövdesi: taş kaide, ahşap kat, mazgallar; düzey arttıkça yükselir ve süslenir */
function towerKit(kind, level) {
    const { box, drum, ring, tube, gem, cone } = shape(), k = new Kit(), top = topOf(level), color = ACCENT[kind];
    k.add(drum, DARK, 0, 0.14, 0, { s: [0.95, 0.28, 0.95] }).add(drum, STONE, 0, top / 2, 0, { s: [0.74, top, 0.74] });
    k.add(ring, level > 2 ? GOLD : WOOD, 0, top * 0.62, 0, { s: [0.71, 0.1, 0.71] }).add(ring, WOOD, 0, top + 0.03, 0, { s: [0.92, 0.16, 0.92] }).add(ring, STONE, 0, top + 0.14, 0, { s: [0.96, 0.1, 0.96] });
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * 6.283; k.add(box, i % 2 ? STONE : DARK, Math.cos(a) * 0.86, top + 0.29, Math.sin(a) * 0.86, { s: [0.17, 0.24, 0.3], r: [0, -a, 0] }); }
    for (const a of [Math.PI / 2, Math.PI / 2 + 2.1, Math.PI / 2 - 2.1]) k.add(box, 0x3A3230, Math.cos(a) * 0.7, top * 0.42, Math.sin(a) * 0.7, { s: [0.06, 0.26, 0.13], r: [0, -a, 0] });
    // Taş örgüsü ve köşe destekleri: düz silindir gibi durmasın
    for (let i = 0; i < 16; i++) { const a = i * 2.4, y = 0.36 + (i * 0.37 % 1) * (top - 0.5); k.add(box, [0xBCC3CA, 0x949CA5, 0xCDD2D7][i % 3], Math.cos(a) * (0.735 - y / top * 0.09), y, Math.sin(a) * (0.735 - y / top * 0.09), { s: [0.05, 0.13, 0.24], r: [0, -a, 0] }); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.785; k.add(box, DARK, Math.cos(a) * 0.8, 0.42, Math.sin(a) * 0.8, { s: [0.26, 0.62, 0.24], r: [0, -a, 0.16] }); }
    // Dalgalanan bayrak (flags) yapının türünü, altın toplar düzeyini gösterir
    k.add(tube, WOOD, -0.62, top + 0.8, -0.5, { s: [0.035, 1.2, 0.035] }).add(gem, GOLD, -0.62, top + 1.44, -0.5, { s: 0.07 });
    k.add(box, color, 0, top * 0.72, 0.68, { s: [0.44, 0.56, 0.05] }).add(gem, GOLD, 0, top * 0.74, 0.72, { s: 0.1 });
    for (let i = 0; i < level; i++) k.add(gem, GOLD, (i - (level - 1) / 2) * 0.24, 0.32, 0.95, { s: 0.1 });
    if (kind === 'buz') for (const [x, z, h] of [[0.5, -0.45, 0.8], [0.72, 0, 0.5], [0.1, -0.7, 0.55]]) k.add(cone, 0x9FE4FF, x, top + 0.2 + h / 2, z, { s: [0.15, h, 0.15] });
    if (kind === 'yildirim') k.add(cone, 0x5A2FB0, 0.5, top + 0.6, -0.5, { s: [0.13, 0.9, 0.13] }).add(gem, 0xE3C8FF, 0.5, top + 1.15, -0.5, { s: 0.2 });
    if (kind === 'okcu') k.add(box, WOOD, 0.5, top + 0.33, -0.5, { s: [0.34, 0.34, 0.34], r: [0, 0.5, 0] });
    return k.build();
}
function cannonKit() {
    const { tube, box, ball } = shape(), k = new Kit(), iron = 0x3B414B;
    k.add(tube, iron, 0, 0.34, 0.24, { s: [0.2, 1, 0.2], r: [1.35, 0, 0] }).add(tube, GOLD, 0, 0.45, 0.68, { s: [0.24, 0.1, 0.24], r: [1.35, 0, 0] }).add(ball, iron, 0, 0.24, -0.26, { s: 0.23 });
    for (const x of [-0.26, 0.26]) k.add(tube, WOOD, x, 0.2, 0, { s: [0.24, 0.08, 0.24], r: [0, 0, Math.PI / 2] });
    return k.add(box, WOOD, 0, 0.16, -0.05, { s: [0.4, 0.14, 0.6] }).build();
}
/** Kışla: iki yanı açık çadır, silahlık ve sancak */
function campKit(level) {
    const { box, tube, gem, drum } = shape(), k = new Kit(), p = models().props, blue = ACCENT.kisla;
    k.add(drum, DARK, 0, 0.06, 0, { s: [1.3, 0.12, 1.1] });
    for (const side of [-1, 1]) k.add(box, side > 0 ? blue : 0x4C86EC, side * 0.42, 0.62, 0, { s: [0.06, 1.35, 1.35], r: [0, 0, side * 0.66] });
    k.add(box, 0x2A2420, 0, 0.45, -0.55, { s: [1.0, 0.8, 0.05] }).add(tube, WOOD, 0, 1.12, 0, { s: [0.045, 1.6, 0.045], r: [Math.PI / 2, 0, 0] });
    k.add(tube, WOOD, 0.95, 0.75, -0.3, { s: [0.04, 1.5, 0.04] }).add(box, level > 2 ? GOLD : blue, 0.95, 1.2, -0.08, { s: [0.04, 0.44, 0.42] }).add(p.sword, null, -0.95, 0.42, 0.2, { s: 0.5, r: [0, 0, 2.9] }).add(p.barrel, null, -0.85, 0.08, -0.35, { s: 0.3 });
    for (let i = 0; i < level; i++) k.add(gem, GOLD, (i - (level - 1) / 2) * 0.24, 0.2, 1.02, { s: 0.1 });
    return k.build();
}
/** Düşman kapısı: iki eğri sütun, kemer taşları, kafatasları */
function gateKit(rock) {
    const { box, drum, gem } = shape(), k = new Kit(), p = models().props, dark = new T.Color(rock).multiplyScalar(0.7);
    for (const x of [-1, 1]) {
        for (let i = 0; i < 4; i++) k.add(box, i % 2 ? rock : dark, x * (1.68 - i * 0.05), 0.28 + i * 0.52, 0, { s: [0.62 - i * 0.05, 0.54, 0.66 - i * 0.05], r: [0, i * 0.35 * x, x * 0.05] });
        k.add(drum, dark, x * 1.72, 0.1, 0, { s: [0.62, 0.2, 0.62] }).add(gem, 0xB06BFF, x * 1.62, 2.5, 0, { s: [0.2, 0.32, 0.2] }).add(p.skull, null, x * 1.66, 0.95, 0.5, { s: 0.42 });
        k.add(gem, rock, x * 2.3, 0.18, 0.35, { s: [0.36, 0.3, 0.3] }).add(gem, dark, x * 2.25, 0.14, -0.5, { s: [0.28, 0.24, 0.34] });
    }
    return k.build();
}
/** Kale: surlar, dört burç, büyük kule ve kapı; çatı rengi dünyaya göre değişir */
function castleKit(roof) {
    const { box, drum, ring, cone, tube, gem } = shape(), k = new Kit(), shade = new T.Color(roof).multiplyScalar(0.72);
    const turret = (x, z, h, r, cap) => {
        k.add(drum, STONE, x, h / 2, z, { s: [r, h, r] }).add(ring, DARK, x, h, z, { s: [r * 1.08, 0.28, r * 1.08] });
        k.add(cone, roof, x, h + 0.12 + cap / 2, z, { s: [r * 1.16, cap, r * 1.16] }).add(ring, shade, x, h + 0.17, z, { s: [r * 1.2, 0.1, r * 1.2] }).add(gem, GOLD, x, h + cap + 0.2, z, { s: 0.13 });
        k.add(box, 0x33404E, x, h * 0.68, z + r * 0.83, { s: [0.2, 0.42, 0.1] });
    };
    for (const x of [-1, 1]) {
        k.add(box, STONE, x * 1.95, 0.8, 1.2, { s: [2, 1.6, 0.6] });
        for (let i = 0; i < 4; i++) k.add(box, DARK, x * (1.2 + i * 0.5), 1.72, 1.32, { s: [0.28, 0.28, 0.34] });
        k.add(box, STONE, x * 3.1, 0.75, -0.6, { s: [0.55, 1.5, 3.4] });
        turret(x * 3.1, 1.2, 2.35, 0.72, 1.35); turret(x * 0.98, 1.35, 1.95, 0.48, 0.95); turret(x * 2.5, -1.7, 2.9, 0.66, 1.4);
        k.add(tube, WOOD, x * 1.95, 2.2, 1.55, { s: [0.04, 1.4, 0.04] }).add(gem, GOLD, x * 1.95, 2.95, 1.55, { s: 0.08 });
        // Taş örgüsü, sarmaşık ve kapı meşaleleri
        for (let i = 0; i < 9; i++) k.add(box, [0xBCC3CA, 0x949CA5, 0xCDD2D7][i % 3], x * (1.15 + i * 0.61 % 1.6), 0.25 + i * 0.37 % 1.2, 1.51, { s: [0.3, 0.14, 0.05] });
        for (let i = 0; i < 7; i++) k.add(gem, i % 2 ? 0x4F8F3A : 0x6BAA46, x * (2.35 + (i * 0.37 % 0.5)), 0.12 + i * 0.17, 1.56, { s: [0.17, 0.15, 0.09] });
        k.add(tube, WOOD, x * 0.86, 1.2, 1.78, { s: [0.045, 0.5, 0.045], r: [0.3, 0, 0] }).add(ring, 0x3B414B, x * 0.86, 1.46, 1.86, { s: [0.1, 0.1, 0.1] });
    }
    k.add(box, 0xBDC3CA, 0, 1.3, -1.1, { s: [3.1, 2.6, 2.2] });
    for (const side of [-1, 1]) k.add(box, side > 0 ? roof : shade, side * 0.86, 3.15, -1.1, { s: [0.14, 2.2, 2.5], r: [0, 0, side * 0.92] });
    k.add(box, 0xBDC3CA, 0, 2.9, -1.1, { s: [1.5, 0.9, 2] });
    turret(0, -2.1, 4.2, 0.86, 1.8);
    // Kapı
    k.add(box, DARK, 0, 1.95, 1.35, { s: [1.7, 0.5, 0.7] }).add(box, 0x5A3A20, 0, 0.8, 1.42, { s: [1.3, 1.6, 0.2] });
    for (const x of [-0.42, 0, 0.42]) k.add(box, 0x46301C, x, 0.8, 1.55, { s: [0.05, 1.6, 0.05] });
    for (const y of [0.45, 1.15]) k.add(box, 0x3B414B, 0, y, 1.56, { s: [1.24, 0.08, 0.05] });
    k.add(box, roof, 0, 2.6, 0.05, { s: [0.9, 1, 0.05] }).add(gem, GOLD, 0, 2.66, 0.1, { s: 0.22 });
    return k.build();
}

// ---------- Yerdeki ödeme alanı ----------
function paintPad(b, pad, price, rich) {
    const left = Math.max(0, price - pad.paid), key = `${left}|${rich}|${pad.level}`;
    if (b.key === key) return;
    b.key = key;
    const { g } = b, S = 256, ink = INK[pad.kind];
    g.clearRect(0, 0, S, S);
    g.beginPath(); g.roundRect(14, 14, S - 28, S - 28, 46); g.fillStyle = 'rgba(28,24,20,.42)'; g.fill();
    g.save(); g.clip(); const h = (S - 28) * pad.paid / price; g.fillStyle = 'rgba(255,196,46,.92)'; g.fillRect(14, S - 14 - h, S - 28, h); g.restore();
    g.lineWidth = 9; g.setLineDash([26, 15]); g.lineCap = 'round'; g.strokeStyle = rich ? '#FFD84D' : 'rgba(255,255,255,.85)'; g.stroke(); g.setLineDash([]);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const text = (t, y, size, color, width = 210) => { g.font = `900 ${size}px Inter, system-ui, sans-serif`; const w = g.measureText(t).width; if (w > width) g.font = `900 ${size * width / w}px Inter, system-ui, sans-serif`; g.lineWidth = 11; g.strokeStyle = color; g.strokeText(t, S / 2, y); g.fillStyle = '#fff'; g.fillText(t, S / 2, y); };
    text(pad.kind === 'egitim' ? 'EĞİTİM' : BUILDS[pad.kind].short, 76, 46, ink);
    if (pad.level) text(`${pad.level + 1}. düzey`, 116, 27, ink);
    const y = 172;
    g.font = '900 66px Inter, system-ui, sans-serif';
    const w = g.measureText(String(left)).width, x = S / 2 - (w + 58) / 2 + 25;
    g.fillStyle = '#A86A00'; g.beginPath(); g.arc(x, y + 3, 26, 0, 7); g.fill(); g.fillStyle = '#FFC93D'; g.beginPath(); g.arc(x, y - 1, 25, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = '#FFE896'; g.beginPath(); g.arc(x, y - 1, 16, 0, 7); g.stroke();
    g.textAlign = 'left'; g.lineWidth = 11; g.strokeStyle = '#2A1E10'; g.strokeText(String(left), x + 33, y + 2); g.fillStyle = '#fff'; g.fillText(String(left), x + 33, y + 2);
    b.map.needsUpdate = true;
}

const MODEL = { er: 'minion', hizli: 'rogue', kalkan: 'warrior', dev: 'warrior', sifaci: 'sorcerer', nisanci: 'sorcerer', bey: 'warrior' };
let quality = 0;                // yavaş telefonda düşer ve o oturumda düşük kalır

export function createScene(stage, level) {
    const land = LANDS[level.tier], props = models().props, renderer = getRenderer(), scene = new T.Scene(), camera = new T.PerspectiveCamera(46, 1, 0.5, 120), trash = [], keep = (x) => { trash.push(x); return x; }, rnd = rng(level.global * 31 + 7);
    scene.background = new T.Color(land.sky);
    scene.fog = new T.Fog(land.fog, 30, 60);
    studio(renderer, scene, { name: `kale-${level.tier}`, intensity: 0.32, wall: land.sky, floor: land.land[0] });
    scene.add(new T.HemisphereLight(land.ambient[0], land.ambient[1], land.ambient[2] * 0.64));
    const sun = new T.DirectionalLight(land.sun, land.power * 0.84);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -12.5, right: 12.5, top: 15, bottom: -15, near: 1, far: 50 });
    sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.04;
    // Arkadan gelen soğuk ışık karakterleri zeminden ayırır
    const back = new T.DirectionalLight(land.hot ? 0xFF7A3A : 0xDDEBFF, land.hot ? 1.1 : 0.75);
    back.position.set(5, 3.2, -12);
    scene.add(sun, sun.target, back);
    const lambert = (o) => keep(new T.MeshLambertMaterial(o)), plain = (o) => keep(new T.MeshBasicMaterial(o)), painted = lambert({ vertexColors: true });
    const dummy = new T.Object3D(), tint = new T.Color(), white = new T.Color(1, 1, 1), box = keep(new T.BoxGeometry(1, 1, 1));
    const pose = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => { dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); if (typeof s === 'number') dummy.scale.setScalar(s); else dummy.scale.set(s[0], s[1], s[2]); dummy.updateMatrix(); return dummy.matrix; };
    const many = (geo, mat, count, { shadow = false, order = 0, color = false } = {}) => { const m = new T.InstancedMesh(geo, mat, count); m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.castShadow = shadow; m.renderOrder = order; if (color) for (let i = 0; i < count; i++) m.setColorAt(i, white); m.count = 0; scene.add(m); trash.push(m); return m; };
    const put = (mesh, matrix, color) => { if (mesh.count >= mesh.instanceMatrix.count) return; mesh.setMatrixAt(mesh.count, matrix); if (color !== undefined) mesh.setColorAt(mesh.count, tint.set(color)); mesh.count++; };
    const model = (geo) => { const m = new T.Mesh(geo, painted); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };

    // ---------- Zemin ve yol ----------
    const landMap = keep(ground(land.land, 512, 420, 77)), pathMap = keep(ground(land.path, 256, 150, 31));
    landMap.repeat.set(9.6, 10.4);
    const COLD_PATH = level.tier === 'zor', pathBump = keep(grainTexture(['#808080', '#ffffff', '#303030'], { seed: 13, dots: 900, r: 3, blots: 26, color: false }));
    pathBump.repeat.set(1, 1); landMap.anisotropy = pathMap.anisotropy = 4;
    const offPath = (x, z) => Math.min(...level.paths.map(p => { let d = 99; for (let i = 0; i < p.list.length; i += 2) d = Math.min(d, Math.hypot(p.list[i][0] - x, p.list[i][1] - z)); return d; }));
    const offPond = (x, z) => Math.min(99, ...level.ponds.map(p => Math.hypot(p.x - x, p.z - z) - p.r));
    // Oyun alanı düz, iki yanı yükselen sırt; yolun girdiği yerde sırt açılır
    const ease = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
    const lift = (x, z) => { const a = Math.abs(x); if (a < 10.2) return 0; return (ease(10.2, 12.6, a) * 1.15 + ease(13, 20, a) * 1.6 + Math.sin(z * 0.7 + x) * 0.12 * ease(11, 13, a)) * ease(1.9, 4.2, offPath(x, z)); };
    {
        const geo = keep(new T.PlaneGeometry(96, 104, 96, 104).rotateX(-Math.PI / 2)), p = geo.attributes.position, tone = new Float32Array(p.count * 3), rim = new T.Color(land.rim), c = new T.Color();
        for (let i = 0; i < p.count; i++) p.setY(i, lift(p.getX(i), p.getZ(i) + 18));
        geo.computeVertexNormals();
        // Geniş açık ve koyu lekeler, yamaçta toprak rengi: tek renk zemin görünmesin
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) + 18, wide = Math.sin(x * 0.31 + z * 0.17) * Math.sin(z * 0.27 - x * 0.13 + 1.7) + Math.sin(x * 0.83 - z * 0.61) * 0.35, slope = ease(0.03, 0.3, 1 - geo.attributes.normal.getY(i)); c.setScalar(1 + wide * 0.13).lerp(rim, slope * 0.75); tone.set([c.r, c.g, c.b], i * 3); }
        geo.setAttribute('color', new T.BufferAttribute(tone, 3));
        const field = new T.Mesh(geo, lambert({ map: landMap, vertexColors: true }));
        field.position.set(0, 0, 18); field.receiveShadow = true; scene.add(field);
    }
    const ribbon = (path, half, y, material) => {
        // Yol, düşmanın çıktığı kapının ardında da sürer
        const more = 44, n = path.list.length + more, first = along(path, 0), pos = new Float32Array(n * 6), nor = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
        for (let i = 0; i < n; i++) {
            const s = (i - more) * path.step, { dx, dz } = s < 0 ? first : along(path, s), { x, z } = s < 0 ? { x: first.x + dx * s, z: first.z + dz * s } : along(path, s), wob = half * (1 + Math.sin(i * 0.9) * 0.035 + Math.sin(i * 0.37 + 2) * 0.04);
            for (const k of [0, 1]) { const side = k ? 1 : -1, at = i * 2 + k; pos.set([x - dz * side * wob, y, z + dx * side * wob], at * 3); nor[at * 3 + 1] = 1; uv.set([k * half * 0.5, i * path.step * 0.25], at * 2); }
            if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
        }
        const g = keep(new T.BufferGeometry());
        g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(idx);
        const m = new T.Mesh(g, material); m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
    };
    const rimMat = lambert({ color: land.rim, side: T.DoubleSide }), pathMat = land.hot ? plain({ map: pathMap, side: T.DoubleSide }) : keep(new T.MeshStandardMaterial({ map: pathMap, bumpMap: pathBump, bumpScale: 2.4, roughness: COLD_PATH ? 0.35 : 0.92, side: T.DoubleSide }));
    // Yavaş telefonda kabartma hesaplanmaz
    const plainPath = () => { if (quality > 1 && pathMat.bumpMap) { pathMat.bumpMap = null; pathMat.needsUpdate = true; } };
    plainPath();
    level.paths.forEach((p, i) => { ribbon(p, 1.38, 0.012 + i * 0.002, rimMat); ribbon(p, 1.2, 0.024 + i * 0.003, pathMat); });

    // ---------- Göletler ----------
    const COLD_WATER = level.tier === 'zor', waterBump = keep(grainTexture(['#808080', '#ffffff', '#202020'], { seed: 29, dots: 0, blots: 90, color: false }));
    waterBump.repeat.set(1, 1);
    {
        const deep = new T.Color(land.water[1]), edge = new T.Color(land.water[0]);
        const disc = (grow, y, shaded) => {
            const pos = [], nor = [], col = [], uv = [], idx = [];
            for (const q of level.ponds) {
                const at = pos.length / 3, turns = 40, rows = shaded ? [0, 0.55, 0.88, 1] : [0, 1];
                for (const k of rows) for (let i = 0; i < turns; i++) { const a = i / turns * 6.283, r = (q.r * (1 + Math.sin(a * 3 + q.turn) * 0.05 + Math.sin(a * 5 - q.turn) * 0.035) + grow) * k, x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r, c = deep.clone().lerp(edge, k * k); if (k === 1 && shaded) c.lerp(white, 0.35); pos.push(x, y, z); nor.push(0, 1, 0); uv.push(x * 0.22, z * 0.22); col.push(c.r, c.g, c.b); }
                for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < turns; i++) { const a = at + k * turns + i, b = at + k * turns + (i + 1) % turns; idx.push(a, b, a + turns, b, b + turns, a + turns); }
            }
            const g = keep(new T.BufferGeometry());
            for (const [n, list, w] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2]]) g.setAttribute(n, new T.BufferAttribute(new Float32Array(list), w));
            g.setIndex(idx);
            return g;
        };
        if (level.ponds.length) {
            const shore = new T.Mesh(disc(0.34, 0.012), lambert({ color: land.water[2] })), water = new T.Mesh(disc(0, 0.026, true), land.hot ? plain({ map: pathMap, vertexColors: true, toneMapped: false }) : keep(new T.MeshStandardMaterial({ vertexColors: true, bumpMap: waterBump, bumpScale: COLD_WATER ? 0.6 : 3, roughness: COLD_WATER ? 0.12 : 0.2, envMapIntensity: 1.6 })));
            shore.receiveShadow = water.receiveShadow = true; scene.add(shore, water);
        }
    }

    // ---------- Çevre ----------
    const offPad = (x, z) => Math.min(...level.pads.map(p => Math.hypot(p.x - x, p.z - 0.4 - z)));
    const size = (name) => { const g = props[name]; g.computeBoundingBox(); const q = g.boundingBox; return { x: Math.max(-q.min.x, q.max.x), y: q.max.y, z: Math.max(-q.min.z, q.max.z) }; };
    const decor = new Map(), plant = (list, x, z, side = 0) => { const [name, a, b] = list[Math.floor(rnd() * list.length)], s = a + (b - a) * rnd(), { x: x0, y: y0, z: z0 } = size(name), wide = Math.max(x0, z0) * s, tall = y0 * s; x += side * wide; if (offPath(x, z) < wide + 1.7 || offPond(x, z) < wide * 0.8 + 0.3 || (side && z > 4 && level.paths.some(p => p.list.some(q => Math.abs(q[0] - x) < wide + 1 && q[1] < z && z - q[1] < wide + tall * 0.75)))) return; if (!decor.has(name)) decor.set(name, []); decor.get(name).push([x, z, rnd() * 6.28, s]); };
    // Kenarda sık, içeride seyrek; oyunu örtmesin diye alt kenarda alçak
    for (let i = 0; i < 640; i++) { const x = (rnd() * 2 - 1) * 12.2, z = 1 + rnd() * 37; if ((Math.abs(x) > 10.1 || (Math.abs(x) < 8.8 && rnd() < 0.22)) && offPath(x, z) > 2.1 && offPad(x, z) > 2.3 && !level.pads.some(p => Math.abs(p.x - x) < 1.9 && z > p.z && z - p.z < 3.6) && !(Math.abs(x) < 4.6 && z < 5)) { let free = true; for (const l of decor.values()) for (const q of l) if (Math.hypot(q[0] - x, q[1] - z) < 1.25) free = false; if (free) plant(land.near, x, z); } }
    for (const side of [-1, 1]) for (let z = -6; z < 45; z += 2.7) plant(land.far, side * (12.4 + rnd() * 1.6), z, side);
    for (let x = -18; x < 19; x += 3.1) { plant(land.far, x, -6.5 - rnd() * 3); if (offPath(x, 42) > 3.4) plant(land.near, x, 41 + rnd() * 2); }
    for (const [name, list] of decor) { const m = many(land.repaint?.[name] ? repainted(name, ...land.repaint[name]) : props[name], painted, list.length, { shadow: true }); m.receiveShadow = true; for (const [x, z, turn, s] of list) put(m, pose(x, lift(x, z) - (Math.abs(x) > 10.2 ? 0.12 : 0), z, turn, s)); }
    const roots = many(keep(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), keep(blobMaterial(0.32)), 420, { order: 1 });
    keep(roots.material.map);
    for (const [name, list] of decor) for (const [x, z, , s] of list) { if (Math.abs(x) > 10.4) continue; const q = size(name), w = Math.min(q.x, q.z) * s * 2.5; put(roots, pose(x, 0.02, z, 0, w)); }
    put(roots, pose(0, 0.022, -0.2, 0, [10.5, 1, 7]));
    const tufts = many(keep(tuftGeometry()), lambert({ color: land.tuft }), 900), dots = many(keep(new T.IcosahedronGeometry(0.075, 0)), lambert({ color: 0xffffff }), 260, { color: true });
    for (let i = 0; i < 640; i++) { const x = (rnd() * 2 - 1) * 11.8, z = 2 + rnd() * 36, up = lift(x, z); if (offPath(x, z) < 1.55 || offPond(x, z) < 0.4 || level.pads.some(p => Math.abs(p.x - x) < 1.45 && z - p.z > -2 && z - p.z < 1.9)) continue; for (let k = 0; k < 2; k++) put(tufts, pose(x + rnd() * 0.3, up, z + rnd() * 0.3, rnd() * 6, 0.8 + rnd() * 0.8)); if (rnd() < 0.5) put(dots, pose(x + 0.2, up + 0.13, z), land.dot[Math.floor(rnd() * 3)]); }
    // Yolun ve göletlerin kenar taşları
    const stones = many(keep(flat(new T.IcosahedronGeometry(1, 0))), lambert({ color: 0xffffff }), 420, { shadow: true, color: true });
    stones.receiveShadow = true;
    const stone = (x, z, s) => { if (offPad(x, z) > 1.7) put(stones, pose(x, s * 0.2, z, rnd() * 6, [s, s * (0.55 + rnd() * 0.3), s * (0.7 + rnd() * 0.4)], rnd() * 0.5), new T.Color(land.stone).multiplyScalar(0.82 + rnd() * 0.34)); };
    for (const p of level.paths) for (let s = 1; s < p.length - 3; s += 0.55 + rnd() * 1.1) { const { x, z, dx, dz } = along(p, s), side = rnd() < 0.5 ? 1 : -1, k = 1.36 + rnd() * 0.16; if (offPath(x - dz * side * k, z + dx * side * k) > 1.22) stone(x - dz * side * k, z + dx * side * k, 0.1 + rnd() ** 2 * 0.2); }
    for (const q of level.ponds) for (let a = 0; a < 6.2; a += 0.35 + rnd() * 0.5) stone(q.x + Math.cos(a) * (q.r + 0.24), q.z + Math.sin(a) * (q.r + 0.24), 0.13 + rnd() * 0.2);
    // İskeletlerin çıktığı kapılar
    const gates = [];
    for (const p of level.paths) { const { x, z, dx, dz } = along(p, 0.6); if (gates.every(g => Math.hypot(g.x - x, g.z - z) > 3)) gates.push({ x, z, turn: Math.atan2(dx, dz) }); }
    const gateGeo = keep(gateKit(land.hot || level.tier === 'orta' ? 0x4A4048 : 0x7F8790));
    for (const g of gates) { const m = model(gateGeo); m.position.set(g.x, 0, g.z); m.rotation.y = g.turn; }
    // Rüzgârda dalgalanan bayraklar
    const wind = { value: 0 }, cloth = lambert({ color: 0xffffff, side: T.DoubleSide });
    cloth.onBeforeCompile = (s) => { s.uniforms.uWind = wind; s.vertexShader = `uniform float uWind;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sin(position.x * 5.5 - uWind * 7.0 + instanceMatrix[3].x * 2.0) * 0.13 * position.x; transformed.y += sin(position.x * 4.0 - uWind * 5.0) * 0.05 * position.x;'); };
    const flags = many(keep((() => { const g = new T.PlaneGeometry(1, 0.52, 8, 2).translate(0.5, 0, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getX(i) > 0.99 && Math.abs(p.getY(i)) < 0.01) p.setX(i, 0.74); return g; })()), cloth, 24, { shadow: true, color: true });
    const castle = model(keep(castleKit(land.roof)));

    // ---------- Kalabalıklar ----------
    const COLD = level.tier === 'zor', HOT = land.hot, cast = {
        er: new Crowd(scene, 'minion', 150, { extras: ['weapon'] }), hizli: new Crowd(scene, 'rogue', 60, { extras: ['weapon'] }), kalkan: new Crowd(scene, 'warrior', 40, { extras: ['weapon', 'shield'] }),
        dev: new Crowd(scene, dressed('warrior', 0x7A2E8E, 'body'), 14, { extras: ['weapon'] }), sifaci: new Crowd(scene, dressed('sorcerer', 0x2FA84F, 'body'), 14, { extras: ['weapon'] }), nisanci: new Crowd(scene, dressed('sorcerer', 0xE0521A, 'body'), 24, { extras: ['weapon'] })
    };
    if (level.boss) { const body = HOT || level.tier === 'orta' ? 'sorcerer' : 'warrior'; cast.bey = new Crowd(scene, dressed(body, COLD ? 0x3FA9F0 : HOT ? 0xFF6A12 : level.tier === 'orta' ? 0x35A06A : 0xC8321E, 'full'), 2, { mesh: 'full', extras: ['weapon'] }); }
    const crew = { okcu: new Crowd(scene, dressed('ranger', 0xC98A2A, 'body'), 8, { extras: ['weapon'] }), topcu: new Crowd(scene, 'barbarian', 5), buz: new Crowd(scene, dressed('mage', 0x2A8BD6, 'body'), 5, { extras: ['weapon'] }), yildirim: new Crowd(scene, dressed('mage', 0x7A3BD8, 'body'), 5, { extras: ['weapon'] }) };
    const men = new Crowd(scene, dressed('knight', 0x4C8DF0, 'body'), 14, { extras: ['weapon', 'shield'] });
    let hero = null, heroOf = -1;
    const dressHero = (n) => { if (heroOf === n) return; hero?.dispose(); hero = new Crowd(scene, dressed('ranger', CLOTH[n], 'body'), 2, { extras: ['weapon'] }); heroOf = n; };

    // ---------- Yapılar ----------
    const sites = level.pads.map(p => {
        const c = document.createElement('canvas'); c.width = c.height = 256;
        const map = keep(new T.CanvasTexture(c)); map.colorSpace = T.SRGBColorSpace;
        const plate = new T.Mesh(keep(new T.PlaneGeometry(2.15, 2.15).rotateX(-Math.PI / 2)), plain({ map, transparent: true, depthWrite: false, toneMapped: false }));
        plate.position.set(p.x, 0.05, p.z + 0.45); plate.renderOrder = 1; plate.visible = false; scene.add(plate);
        return { board: { map, g: c.getContext('2d'), key: '' }, plate, body: null, top: null, shown: 0, level: 0, pop: 0, rise: 0 };
    });
    const kits = new Map(), kit = (key, make) => { if (!kits.has(key)) kits.set(key, keep(make())); return kits.get(key); };
    const raise = (p, s) => {
        s.level = p.level; s.rise = 1;
        if (s.body) { scene.remove(s.body); s.body = null; }
        if (p.kind === 'degirmen') { s.body = model(props.windmill); s.size = 1.5 + p.level * 0.16; }
        else if (p.kind === 'kisla') { s.body = model(kit(`k${p.level}`, () => campKit(p.level))); s.size = 0.92 + p.level * 0.05; }
        else { s.body = model(kit(p.kind + p.level, () => towerKit(p.kind, p.level))); s.size = 1; if (p.kind === 'topcu' && !s.top) s.top = model(kit('cannon', cannonKit)); }
        s.body.position.set(p.x, 0, p.z - 1.05);
    };
    // Eğitim alanı: okçunun talim yaptığı hedef
    const drill = level.pads.find(p => p.kind === 'egitim'), target = model(keep((() => { const { tube, box: b } = shape(), k = new Kit(); [[0.62, 0xF4EBD8], [0.46, 0xD9402E], [0.3, 0xF4EBD8], [0.14, 0xD9402E]].forEach(([r, c], i) => k.add(tube, c, 0, 1, 0.04 * i, { s: [r, 0.1, r], r: [Math.PI / 2, 0, 0] })); for (const x of [-0.35, 0.35]) k.add(b, WOOD, x, 0.5, -0.12, { s: [0.09, 1.15, 0.09], r: [0.2, 0, x * -0.4] }); return k.add(props.arrow, null, 0.12, 1.05, 0.42, { s: 0.8, r: [Math.PI / 2, 0, 0] }).build(); })()));
    target.position.set(drill.x, 0, drill.z - 1);

    // ---------- Mermiler ve etkiler ----------
    const additive = { transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }, quad = keep(new T.PlaneGeometry(1, 1));
    const glows = many(quad, plain({ map: keep(glowMap()), ...additive }), 300, { order: 5, color: true }), smokes = many(quad, plain({ map: keep(smokeMap()), transparent: true, depthWrite: false }), 110, { order: 4, color: true });
    const rings = many(keep(new T.RingGeometry(0.88, 1, 48).rotateX(-Math.PI / 2)), plain({ ...additive }), 24, { order: 5, color: true }), beams = many(box, plain({ ...additive }), 180, { order: 5, color: true }), bars = many(quad, plain({ color: 0xffffff, depthTest: false, fog: false, toneMapped: false }), 80, { order: 7, color: true });
    const arrows = many(props.arrow, lambert({ vertexColors: true, emissive: 0x332200 }), 90, { shadow: true }), balls = many(keep(new T.SphereGeometry(0.2, 10, 8)), lambert({ color: 0x2B2F38 }), 24, { shadow: true }), shards = many(keep(new T.IcosahedronGeometry(0.2, 0)), plain({ color: 0xCFF4FF }), 24), coins = many(props.coin, keep(new T.MeshStandardMaterial({ vertexColors: true, emissive: 0x8A5C00, roughness: 0.25, metalness: 0.3 })), 170, { shadow: true }), blobs = many(keep(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), keep(blobMaterial(land.hot ? 0.5 : 0.4)), 260, { order: 1 });
    keep(blobs.material.map);
    const blob = (x, z, size) => put(blobs, pose(x, 0.045, z, 0, size));
    // Yerdeki izler: yanık, çatlak ve buz. Örnek renginin kırmızısı saydamlık, yeşili ton taşır
    const scarMap = keep(canvas(128, 128, (g) => { const s = g.createRadialGradient(64, 64, 4, 64, 64, 62), r = rng(5); s.addColorStop(0, 'rgba(255,255,255,.85)'); s.addColorStop(0.55, 'rgba(255,255,255,.4)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#fff'; g.lineCap = 'round'; for (let i = 0; i < 11; i++) { let a = i / 11 * 6.28 + r() * 0.3, x = 64, y = 64; for (let k = 0; k < 5; k++) { g.lineWidth = 5 - k; g.globalAlpha = 0.95 - k * 0.17; g.beginPath(); g.moveTo(x, y); a += (r() - 0.5) * 0.7; x += Math.cos(a) * (8 + r() * 5); y += Math.sin(a) * (8 + r() * 5); g.lineTo(x, y); g.stroke(); } } }));
    const scarMat = plain({ map: scarMap, transparent: true, depthWrite: false, toneMapped: false });
    scarMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor = vec4(mix(vec3(0.05, 0.035, 0.03), vec3(0.82, 0.96, 1.0), vColor.g), diffuseColor.a * vColor.r);'); };
    const scars = many(keep(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), scarMat, 40, { order: 1, color: true }), marks = [];
    // Vuruş uyarısı: dişli kırmızı alan; içindeki dolunca darbe iner
    const dangerMap = keep(canvas(128, 128, (g) => { g.fillStyle = 'rgba(255,255,255,.34)'; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.stroke(); g.fillStyle = '#fff'; for (let i = 0; i < 12; i++) { g.save(); g.translate(64, 64); g.rotate(i / 12 * 6.283); g.beginPath(); g.moveTo(56, -7); g.lineTo(56, 7); g.lineTo(42, 0); g.fill(); g.restore(); } }));
    const dangers = many(keep(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), plain({ map: dangerMap, transparent: true, depthWrite: false, toneMapped: false, fog: false }), 16, { order: 2, color: true });
    // Seni gören düşmanın üstündeki ünlem
    const alertMap = keep(canvas(64, 64, (g) => { g.lineJoin = 'round'; g.font = '900 58px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 11; g.strokeStyle = '#5A0A0A'; g.strokeText('!', 32, 34); g.fillStyle = '#FFE04A'; g.fillText('!', 32, 34); }));
    const alerts = many(quad, plain({ map: alertMap, transparent: true, depthTest: false, toneMapped: false, fog: false }), 20, { order: 8, color: true });
    const spikes = many(keep(flat(new T.ConeGeometry(0.16, 1, 5).translate(0, 0.5, 0))), lambert({ color: 0xBFEFFF, emissive: 0x2A7FA8 }), 60, { shadow: true }), thorns = [];
    // Yavaşça süzülen bulut gölgeleri
    const shade = blobMaterial(land.hot ? 0.26 : 0.17), clouds = many(keep(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), keep(shade), 5, { order: 1 });
    keep(shade.map);
    const bones = many(props.bone, painted, 80, { shadow: true }), skulls = many(props.skull, painted, 20, { shadow: true }), chips = many(keep(new T.BoxGeometry(0.18, 0.06, 0.12)), lambert({ color: 0xffffff }), 70, { shadow: true, color: true });
    const arrowShape = new T.Shape(); [[0, 0.62], [0.42, 0.06], [0.16, 0.12], [0.16, -0.4], [-0.16, -0.4], [-0.16, 0.12], [-0.42, 0.06]].forEach(([x, y], i) => arrowShape[i ? 'lineTo' : 'moveTo'](x, y));
    const guideGeo = keep(new T.ExtrudeGeometry(arrowShape, { depth: 0.12, bevelEnabled: false })), guide = new T.Mesh(guideGeo, lambert({ color: 0xFFD84D, emissive: 0x9A6A00 })), marker = new T.Mesh(guideGeo, guide.material);
    guide.castShadow = marker.castShadow = true; scene.add(guide, marker);
    const reach = new T.Mesh(keep(new T.RingGeometry(0.985, 1, 72).rotateX(-Math.PI / 2)), plain({ color: 0xffffff, transparent: true, opacity: 0.34, depthWrite: false })); reach.scale.setScalar(HERO.range); reach.renderOrder = 2; scene.add(reach);

    const fade = new T.Color(), tone2 = new T.Color(), spotA = {}, spotB = {}, heroMove = new Motion();
    const pools = [blobs, clouds, glows, smokes, rings, beams, bars, arrows, balls, shards, coins, bones, skulls, chips, flags, scars, dangers, alerts, spikes], later = [];
    let now = 0, shake = 0, punch = 0, heroPop = 0, view = { w: 1, h: 1, back: 16 }, lookX = 0, lookZ = 9, glide = 0, doorHit = 0;
    const bits = [], puffs = [], flares = [], waves = [], bolts = [], dying = [], point = new T.Vector3();
    const few = (n) => calm.matches ? Math.ceil(n / 3) : quality > 1 ? Math.ceil(n * 0.6) : n;
    const scatter = (kind, x, y, z, n, power, color = 0xffffff, size = 1) => { for (let k = 0; k < few(n); k++) { if (bits.length > 150) bits.shift(); const a = Math.random() * 6.28, v = power * (0.4 + Math.random() * 0.6); bits.push({ kind, x, y, z, vx: Math.cos(a) * v, vy: 2 + Math.random() * power, vz: Math.sin(a) * v, a: Math.random() * 6, spin: Math.random() * 14 - 7, life: 0.7 + Math.random() * 0.5, color, size }); } };
    const flare = (x, y, z, s, color, life = 0.22, power = 1.3) => { if (flares.length < 50) flares.push({ x, y, z, s, color, life, all: life, power }); };
    const puff = (x, y, z, n, color, s = 0.9, { to = color, out = 0, wide = 0.9, up = 1, slow = 1.3 } = {}) => { for (let k = 0; k < few(n); k++) { if (puffs.length > 100) puffs.shift(); const a = Math.random() * 6.28, v = out * (0.6 + Math.random() * 0.5); puffs.push({ x: x + (Math.random() - 0.5) * wide, y: y + Math.random() * 0.3, z: z + (Math.random() - 0.5) * wide, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (0.5 + Math.random() * 0.8) * up, life: 1, slow: slow * (0.8 + Math.random() * 0.4), s: s * (0.7 + Math.random() * 0.7), color, to }); } };
    const mark = (x, z, r, tone = 0, life = 5) => { if (marks.length > 34) marks.shift(); marks.push({ x, z, r, tone, life, all: life, turn: Math.random() * 6.28 }); };
    const after = (t, fn) => { if (later.length < 40) later.push({ t, fn }); };
    // Işık çizgisi: ok izi, kıvılcım, şimşek
    const streak = (a, b, w, color, power = 1) => { if (beams.count >= beams.instanceMatrix.count) return; dummy.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); dummy.scale.set(w, w, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); dummy.lookAt(...b); dummy.updateMatrix(); beams.setMatrixAt(beams.count, dummy.matrix); beams.setColorAt(beams.count++, tint.set(color).multiplyScalar(power)); };
    const sparks = [], ray = (x, y, z, n, v, color, life = 0.22) => { for (let k = 0; k < few(n); k++) { if (sparks.length > 70) sparks.shift(); const a = Math.random() * 6.28, e = Math.random() * 1.1, s = v * (0.6 + Math.random() * 0.6); sparks.push({ x, y, z, vx: Math.cos(a) * Math.cos(e) * s, vy: Math.sin(e) * s, vz: Math.sin(a) * Math.cos(e) * s, life, all: life, color }); } };
    // Patlama: beyaz çakış, ateş topu, savrulan parçalar, duman, yerde yanık
    const boom = (x, z, r, { y = 0.35, fire = 0xFFC04A, ash = 0x4A3C36, scar = true } = {}) => {
        flare(x, y + 0.2, z, r * 2, 0xFFFFFF, 0.08, 1.6); flare(x, y, z, r * 3, 0xFF8A2A, 0.3, 1.2);
        puff(x, y, z, 5, fire, r * 0.62, { to: ash, out: r * 1.1, wide: r * 0.6, slow: 1.9 }); puff(x, y + 0.3, z, 3, 0x6A5A50, r * 0.7, { to: 0x9A8E86, up: 1.7, wide: r * 0.5, slow: 0.95 });
        ray(x, y, z, 7, r * 7, 0xFFC86A, 0.26); scatter('chip', x, y, z, 6, 3.4, land.rim); wave(x, z, r * 1.05, 0xFFB05A, 0.28);
        if (scar) mark(x, z, r * 0.95);
        if (!calm.matches) for (let k = 0; k < 3; k++) after(0.12 + k * 0.1, () => flare(x + (Math.random() - 0.5) * r, 0.3 + k * 0.35, z + (Math.random() - 0.5) * r, 0.28, 0xFF9A3A, 0.4, 1.3));
    };
    const wave = (x, z, r, color, life = 0.4) => { if (waves.length < 22) waves.push({ x, z, r, color, life, all: life }); };
    const face = (mesh, x, y, z, w, h, color, power = 1) => { if (mesh.count >= mesh.instanceMatrix.count) return; dummy.position.set(x, y, z); dummy.quaternion.copy(camera.quaternion); dummy.scale.set(w, h, 1); dummy.updateMatrix(); mesh.setMatrixAt(mesh.count, dummy.matrix); mesh.setColorAt(mesh.count++, tint.set(color).multiplyScalar(power)); };
    const glow = (x, y, z, s, color, power = 1) => face(glows, x, y, z, s, s, color, power);
    const hpBar = (x, y, z, w, part, color) => { face(bars, x, y, z, w + 0.1, 0.2, 0x1A1420); const right = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), off = -(1 - part) * w / 2; face(bars, x + right.x * off, y + right.y * off, z + right.z * off, w * part, 0.12, color); };

    const api = {
        canvas: renderer.domElement,
        lower() { if (quality < DETAIL.length - 1) { quality++; api.size(); plainPath(); } },
        size() {
            const w = stage.clientWidth, h = stage.clientHeight, q = DETAIL[quality];
            if (!w || !h) return;
            renderer.setPixelRatio(Math.min(q.ratio, devicePixelRatio || 1));
            renderer.setSize(w, h, false);
            if (sun.castShadow !== Boolean(q.shadow) || sun.shadow.mapSize.x !== q.shadow) { sun.castShadow = Boolean(q.shadow); if (q.shadow) sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
            camera.aspect = w / h;
            view = { w, h, back: Math.max(13.5, HALF_WIDTH / (Math.tan(23 * Math.PI / 180) * camera.aspect)) };
            scene.fog.near = view.back + 9; scene.fog.far = view.back + 34;
            camera.updateProjectionMatrix();
        },
        /** Sarsıntı birikir ama tavanı aşmaz; küçük olaylar ekranı sürekli titretmez */
        shake(v, top = 1) { if (!calm.matches && shake < top) shake = Math.min(top, shake + v); },
        /** Ağır darbede görüş bir an açılır */
        punch(v) { if (!calm.matches) punch = Math.max(punch, v); },
        toScreen(x, y, z) { point.set(x, y, z).project(camera); return [(point.x + 1) / 2 * view.w, (1 - point.y) / 2 * view.h, point.z < 1]; },
        kill(f) {
            if (dying.length > 40) dying.shift();
            dying.push({ kind: f.kind, x: f.x, z: f.z, turn: Math.atan2(f.dx, f.dz), t: 0 });
            const big = f.kind === 'dev' || f.kind === 'bey';
            scatter('bone', f.x, 0.6, f.z, big ? 9 : 1, big ? 4 : 2.4); if (big || f.id % 4 === 0) scatter('skull', f.x, 0.8, f.z, 1, 2.4);
            puff(f.x, 0.4, f.z, big ? 4 : 2, 0xEDE4D4, big ? 1.1 : 0.55, { to: 0xB8AA98, out: big ? 1.6 : 0.7, slow: 2 }); ray(f.x, 0.6, f.z, big ? 8 : 3, big ? 8 : 5, 0xFFE9B0);
            // Dev yıkılınca yer sarsılır: gövde devrilirken toz halkası
            if (f.kind === 'dev') after(0.42, () => { api.shake(0.45, 0.6); puff(f.x, 0.2, f.z, 9, 0xD8CBB8, 1.1, { out: 3.2, up: 0.4, wide: 0.4 }); wave(f.x, f.z, 2.4, 0xFFE0A0); mark(f.x, f.z, 1.3); });
            // Bey üç küçük patlamayla sendeler, sonra bütün ışığıyla dağılır
            if (f.kind === 'bey') {
                flare(f.x, 1.6, f.z, 7, 0xFFFFFF, 0.12, 1.4);
                for (let k = 0; k < 3; k++) after(0.18 + k * 0.24, () => { const a = k * 2.1; boom(f.x + Math.cos(a) * 0.9, f.z + Math.sin(a) * 0.9, 0.9, { y: 0.6 + k * 0.5, scar: false }); api.shake(0.25, 0.6); });
                after(1, () => { boom(f.x, f.z, 2.6, { y: 0.9 }); for (let k = 0; k < 3; k++) wave(f.x, f.z, 3.4 + k * 2, 0xFFD88A, 0.5 + k * 0.2); scatter('bone', f.x, 1.4, f.z, 26, 6, 0xffffff, 1.5); scatter('coin', f.x, 1.2, f.z, 14, 5.4); api.shake(0.8); api.punch(7); });
            }
        },
        blast(e) {
            // Buz yerden diken diken çıkar, sonra çözülür
            if (e.kind === 'buz') { flare(e.x, 0.4, e.z, e.r * 2, 0x7FE4FF, 0.2, 0.8); mark(e.x, e.z, e.r, 1, 2.2); puff(e.x, 0.2, e.z, 3, 0xE4F8FF, 0.6, { out: e.r, up: 0.4 }); scatter('chip', e.x, 0.4, e.z, 3, 2.6, 0xBFF2FF); for (let k = 0; k < few(8); k++) { if (thorns.length > 54) thorns.shift(); const a = k * 0.785 + Math.random() * 0.4, d = k ? e.r * (0.35 + Math.random() * 0.5) : 0; thorns.push({ x: e.x + Math.cos(a) * d, z: e.z + Math.sin(a) * d, a, lean: k ? 0.45 : 0, s: k ? 0.45 + Math.random() * 0.4 : 1, t: -d * 0.05 }); } }
            else boom(e.x, e.z, e.r * 0.95);
        },
        chain(a, b) { if (bolts.length < 24) bolts.push({ a, b, life: 0.2, seed: Math.random() }); flare(...b, 1.5, 0xB98BFF, 0.2, 1.4); ray(...b, 4, 5, 0xDCC4FF, 0.18); },
        spark(x, z, color = 0xFFE27A) { flare(x, 0.55, z, 0.6, color, 0.09, 1.2); ray(x, 0.55, z, 2, 4.5, color, 0.14); },
        /** Akçe toplanınca okçu hafifçe sıçrar, üstünde ışık çakar */
        gather(n) { heroPop = Math.min(1, heroPop + 0.35 + n * 0.05); },
        hurt(x, z) { heroPop = 0; const h = api.at || { x, z }; flare(h.x, 0.8, h.z, 1.7, 0xFF4A3A, 0.16, 1.3); ray(h.x, 0.8, h.z, 6, 6, 0xFFB0A0, 0.2); },
        throwDart(x, z) { flare(x, 0.9, z, 1.3, 0xFF8A3A, 0.18, 1.2); },
        fizzle(x, z) { puff(x, 0.3, z, 2, 0xFF9A4A, 0.4, { to: 0x5A4A44 }); mark(x, z, 0.35, 0, 1.6); },
        slam(e) { mark(e.x, e.z, e.r, 0, 6); wave(e.x, e.z, e.r * 1.25, 0xFF8A5A, 0.32); puff(e.x, 0.15, e.z, 11, 0xD8CBB8, 0.85, { out: e.r * 1.9, up: 0.35, wide: 0.5 }); scatter('chip', e.x, 0.2, e.z, 12, 4.6, land.stone, 1.7); flare(e.x, 0.3, e.z, e.r * 2, 0xFFB08A, 0.12, 1); },
        heal(x, z) { wave(x, z, 2.2, 0x1E7A36, 0.6); flare(x, 0.8, z, 1.8, 0x5BE07A, 0.3, 0.5); },
        build(p) { puff(p.x, 0.2, p.z - 1, 10, 0xE8D8BC, 1.5); wave(p.x, p.z - 1, 2.6, 0xFFD24A, 0.6); flare(p.x, 1.4, p.z - 1, 5, 0xFFD24A, 0.45, 0.9); scatter('coin', p.x, 1, p.z - 0.6, 7, 3.4); },
        breach(f) { doorHit = 1; puff(0, 0.4, 2.6, 5, 0xD8CBB8, 1.2); scatter('chip', 0, 0.8, 2.6, 8, 3.4, 0x9AA1A9); flare(f.x, 0.7, f.z, 2.6, 0xFF5A3A, 0.3); },
        call(x, z) { wave(x, z, 3, HOT ? 0xFF7A1E : 0xB07BFF, 0.6); },
        down(x, z) { puff(x, 0.3, z, 6, 0xD8CBB8, 1.1); wave(x, z, 1.8, 0xFF7A6A); },
        rise() { wave(0, 5, 2.4, 0x7FD0FF, 0.6); flare(0, 0.7, 5, 3.4, 0x7FD0FF, 0.4, 0.9); },
        treasure() { scatter('coin', 0, 2, 3, 30, 5); for (let k = 0; k < 3; k++) wave(0, 3, 3 + k * 2, 0xFFD88A, 0.6 + k * 0.2); },
        /** mode: 'ready' tanıtım gezintisi, 'play' oyun, 'won' kutlama */
        draw(run, dt, mode, hint, mid = 1) {
            now += dt;
            // Kurallar saniyede 30 adım işler; çizim iki adımın arasını gösterir ki 60 ve 120 Hz ekranda da akıcı olsun
            const t = now, real = run.hero, h = { ...real, ...between(real, mid, spotA) }, tour = mode === 'ready';
            for (const m of pools) m.count = 0;
            wind.value = t; api.at = h;
            if (waterBump) waterBump.offset.set(t * 0.012, Math.sin(t * 0.35) * 0.05);
            for (let i = later.length - 1; i >= 0; i--) { later[i].t -= dt; if (later[i].t <= 0) later.splice(i, 1)[0].fn(); }
            shake = Math.max(0, shake - dt * 1.4); punch = punch < 0.02 ? 0 : punch * Math.exp(-dt * 11); heroPop = Math.max(0, heroPop - dt * 5); doorHit = Math.max(0, doorHit - dt * 3);
            // Kamera okçuyu izler; başlamadan önce yol boyunca ağır ağır gezer
            glide += dt;
            const toX = tour ? 0 : mode === 'won' ? 0 : h.x - Math.max(-4.2, Math.min(4.2, h.x * 0.5)), toZ = tour ? 13 - Math.cos(glide * 0.2) * 8 : mode === 'won' ? 5.5 : Math.max(5.2, Math.min(31, h.z - 0.6)), ease = Math.min(1, dt * (tour ? 1.6 : 4.2));
            if (!dt && glide === 0) { lookX = toX; lookZ = toZ; }
            lookX += (toX - lookX) * ease; lookZ += (toZ - lookZ) * ease;
            const b = view.back, jolt = shake * shake * 0.42, sx = Math.sin(t * 47) * jolt, sy = Math.sin(t * 61 + 2) * jolt, fov = 46 + punch;
            if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
            camera.position.set(lookX + sx, b * 0.8 + sy, lookZ + b * 0.6);
            camera.lookAt(lookX + sx * 0.6, 0, lookZ + sy * 0.6);
            camera.rotateZ(Math.sin(t * 39 + 1) * jolt * 0.05);
            sun.position.set(lookX - 8, 17, lookZ + 6); sun.target.position.set(lookX, 0, lookZ - 1);

            if (!calm.matches && quality < 3) weather(land.weather, glow, t, lookX, lookZ, { wide: 8, deep: 11, count: quality ? 20 : 36 });
            for (const g of gates) { const c = Math.cos(g.turn), s = Math.sin(g.turn); for (let i = 0; i < 5; i++) { const k = Math.sin(t * 1.7 + i * 1.3), o = (i - 2) * 0.55; glow(g.x + c * o, 0.75 + k * 0.35, g.z - s * o, 1.7, i % 2 ? 0x8A3BFF : 0x4A1EC0, (level.tier === 'kolay' || COLD ? 0.2 : 0.42) + k * 0.08); } for (const o of [-1.62, 1.62]) glow(g.x + c * o, 2.5, g.z - s * o, 0.9 + Math.sin(t * 11 + o) * 0.12, 0x9A4BFF, level.tier === 'kolay' || COLD ? 0.4 : 0.9); }
            // Sancaklar ve kapı meşaleleri
            for (const [x, y, z, s] of [[-1.95, 2.66, 1.55, 0.72], [1.95, 2.66, 1.55, 0.72], [0, 6.2, -2.1, 1]]) put(flags, pose(x, y, z, 0, s), land.roof);
            for (const x of [-0.86, 0.86]) { const f = 1 + Math.sin(t * 13 + x * 9) * 0.12; glow(x, 1.66, 1.9, (land.hot || level.tier === 'orta' ? 1.5 : 0.9) * f, 0xFF9A3A, 0.95); glow(x, 1.64, 1.92, 0.4 * f, 0xFFF0B0, 1); }
            for (let i = 0; i < 5; i++) { const drift = (t * 0.35 + i * 11.3) % 56 - 14; put(clouds, pose((i * 7.7 % 18) - 9 + Math.sin(i) * 3, 0.052, drift, i, [9 + i % 3 * 3, 1, 6 + i % 2 * 3])); }

            // Yapılar ve ödeme alanları
            for (const c of Object.values(crew)) c.begin();
            run.pads.forEach((p, i) => {
                const s = sites[i], price = run.price(p), open = run.isOpen(p), here = p.stand > 0;
                s.shown += ((open && price ? 1 : 0) - s.shown) * Math.min(1, dt * 7 || 1);
                s.plate.visible = s.shown > 0.02;
                if (s.plate.visible) { if (price) paintPad(s.board, p, price, run.coins >= price - p.paid); s.plate.scale.setScalar(s.shown * (here ? 1.08 : 1) * (hint === p ? 1 + Math.sin(t * 6) * 0.03 : 1)); }
                if (p.kind === 'egitim') { target.visible = open; return; }
                if (p.level !== s.level) raise(p, s);
                if (!s.body) return;
                blob(p.x, p.z - 1.02, p.kind === 'kisla' ? 3.6 : 3);
                s.rise = Math.max(0, s.rise - dt * 2.4);
                if (p.kind !== 'kisla' && p.kind !== 'degirmen') put(flags, pose(p.x - 0.6, topOf(p.level) + 1.2, p.z - 1.55, 0, 0.62 * Math.max(0.01, 1 - s.rise)), ACCENT[p.kind]);
                const k = 1 - s.rise, spring = calm.matches ? 1 : 1 - Math.exp(-5 * k) * Math.cos(k * 9), size = s.size;
                s.body.scale.set(size * (2 - spring), size * Math.max(0.05, spring), size * (2 - spring));
                if (p.kind === 'degirmen') { for (let n = 0; n < Math.min(14, p.stock); n++) put(coins, pose(p.x + (n % 4 - 1.5) * 0.3, 0.12 + Math.floor(n / 8) * 0.12, p.z + 1.72 + Math.floor(n % 8 / 4) * 0.3, n, 1.05)); return; }
                if (p.kind === 'kisla') return;
                const y = (topOf(p.level) + 0.2) * spring, since = run.time - p.shotAt, kick = Math.max(0, 1 - since * 5), z = p.z - 1.05;
                s.aim = s.aim === undefined ? p.aim : s.aim + Math.atan2(Math.sin(p.aim - s.aim), Math.cos(p.aim - s.aim)) * Math.min(1, dt * 10);
                const crowd = crew[p.kind];
                if (s.top) { s.top.position.set(p.x - Math.sin(s.aim) * kick * 0.16, y, z - Math.cos(s.aim) * kick * 0.16); s.top.rotation.y = s.aim; s.top.scale.setScalar(1.15); if (kick > 0.6) glow(p.x + Math.sin(s.aim) * 0.95, y + 0.55, z + Math.cos(s.aim) * 0.95, 1.4, 0xFFB04A, 1.3); if (kick > 0.86) { const mx = p.x + Math.sin(s.aim), mz = z + Math.cos(s.aim); puff(mx, y + 0.5, mz, 1, 0xF4EEE4, 0.45, { to: 0x9A948C, wide: 0.2, slow: 2.4 }); ray(mx, y + 0.55, mz, 2, 6, 0xFFC86A, 0.14); } crowd.add(pose(p.x - Math.sin(s.aim) * 0.62, y, z - Math.cos(s.aim) * 0.62, s.aim, 0.36), frameOf(crowd.clips.idle, t + i), 0); }
                else crowd.add(pose(p.x, y, z, s.aim, 0.44), frameOf(since < 0.9 ? crowd.clips.stand : crowd.clips.idle, since < 0.9 ? since * 1.15 : t + i), 0);
                if (p.kind === 'yildirim') glow(p.x + 0.5, y + 0.95, z - 0.5, 0.9 + Math.sin(t * 9 + i) * 0.15, 0xB07BFF, 1);
                if (p.kind === 'buz') glow(p.x + 0.5, y + 0.4, z - 0.4, 1, 0x7FE4FF, 0.5);
            });
            for (const c of Object.values(crew)) c.end();
            castle.scale.set(1 + doorHit * 0.02, 1 - doorHit * 0.035, 1 + doorHit * 0.02);
            target.scale.setScalar(1);

            // Okçu
            dressHero(h.level);
            hero.begin();
            const aiming = h.aim && run.time - h.shotAt < 0.7 && !run.over, yaw = aiming ? Math.atan2(h.aim.x - h.x, h.aim.z - h.z) : Math.atan2(h.dx, h.dz);
            api.yaw = api.yaw === undefined ? yaw : api.yaw + Math.atan2(Math.sin(yaw - api.yaw), Math.cos(yaw - api.yaw)) * Math.min(1, dt * 14);
            const clip = h.down > 0 ? 'die' : mode === 'won' ? 'cheer' : h.moving && mode === 'play' ? 'run' : aiming ? 'stand' : 'idle', step = gaitOf('ranger', (h.pace || 0) * HERO.speed, 0.62).rate, flashing = h.hurt < 0.12;
            blob(h.x, h.z, 1.15);
            const pop = Math.sin(heroPop * Math.PI) * 0.1;
            if (heroPop > 0.1) glow(h.x, 0.7, h.z, 1.5, 0xFFD24A, heroPop * 0.6);
            hero.add(pose(h.x, 0, h.z, mode === 'won' ? 0 : api.yaw, [0.62 * (1 - pop * 0.6), 0.62 * (1 + pop), 0.62 * (1 - pop * 0.6)]), heroMove.go(hero.clips, clip, clip === 'run' ? Math.max(0.8, step) : 1, dt, clip === 'die' ? 0.08 : 0.15).at(), flashing ? 0.16 : 0, 1, flashing ? 0.6 : 1, flashing ? 0.6 : 1);
            hero.end();
            reach.visible = !tour && h.down <= 0 && mode === 'play'; reach.position.set(h.x, 0.06, h.z);
            if (h.hp < h.max && h.down <= 0) hpBar(h.x, 1.75, h.z, 1.1, h.hp / h.max, h.hp < h.max * 0.35 ? 0xFF6A4A : 0x5BE07A);
            // Yön oku: akçenin yettiği yapıyı gösterir
            const show = Boolean(hint) && mode === 'play' && h.down <= 0, gx = show ? hint.x - h.x : 0, gz = show ? hint.z + 0.45 - h.z : 0, gap = Math.hypot(gx, gz);
            guide.visible = show && gap > 1.6; marker.visible = show && gap > 1.1;
            if (guide.visible) { guide.position.set(h.x + gx / gap * 1.25, 0.12, h.z + gz / gap * 1.25); guide.rotation.set(-Math.PI / 2, 0, Math.atan2(-gx, -gz)); guide.scale.setScalar(1 + Math.sin(t * 7) * 0.07); }
            if (marker.visible) { marker.position.set(hint.x, 1.5 + Math.sin(t * 5) * 0.18, hint.z + 0.45); marker.rotation.set(0, 0, Math.PI); }

            // Askerler ve düşmanlar
            men.begin();
            for (const m of run.men) { const { x, z } = between(m, mid, spotB), want = Math.atan2(m.dx, m.dz); m.turn = m.turn === undefined ? want : m.turn + Math.atan2(Math.sin(want - m.turn), Math.cos(want - m.turn)) * Math.min(1, dt * 10); m.move ||= new Motion(); blob(x, z, 0.85); men.add(pose(x, 0, z, m.turn, 0.46), m.move.go(men.clips, m.moving ? 'run' : m.foe ? 'stand' : 'idle', m.moving ? gaitOf('knight', 2.6, 0.46).rate : 1.1, dt).at(m.id * 0.3), 0); if (m.hp < m.max * 0.98) hpBar(x, 1.35, z, 0.7, Math.max(0, m.hp / m.max), 0x6FB6FF); }
            for (const c of Object.values(cast)) c.begin();
            for (let i = dying.length - 1; i >= 0; i--) { const q = dying[i]; q.t += dt; if (q.t > 1.3) { dying.splice(i, 1); continue; } const sink = Math.max(0, q.t - 0.8) * 1.2; if (q.kind === 'asker') men.add(pose(q.x, -sink, q.z, q.turn, 0.46), frameOf(men.clips.die, q.t), 0); else cast[q.kind].add(pose(q.x, -sink, q.z, q.turn, FOES[q.kind].size), frameOf(cast[q.kind].clips.die, q.t), 0); }
            men.end();
            for (const f of run.foes) {
                const c = cast[f.kind], spec = FOES[f.kind], slow = f.slow > 0, { x, z } = between(f, mid, spotB), acting = f.cast && run.time - f.cast < (f.slam === f.cast ? 1.2 : 0.9), calling = acting && Boolean(spec.heal || spec.call || spec.dart || spec.slam), striking = f.busy || (acting && !calling);
                f.flash = Math.max(0, f.flash - dt * 7);
                f.turn = f.turn === undefined ? Math.atan2(f.dx, f.dz) : f.turn; const want = f.busy ? Math.atan2(f.fx - f.x, f.fz - f.z) : Math.atan2(f.dx, f.dz); f.turn += Math.atan2(Math.sin(want - f.turn), Math.cos(want - f.turn)) * Math.min(1, dt * 9);
                // Adım gerçek hıza uyar; yavaşlayınca klip değil çalma hızı değişir
                f.gait ||= gaitOf(MODEL[f.kind], f.speed, spec.size); f.move ||= new Motion();
                const slamming = calling && f.slam === f.cast, clip2 = calling ? (slamming && c.clips.slam ? 'slam' : c.clips.cast ? 'cast' : 'taunt') : striking ? 'bite' : f.gait.clip, hot = f.hunter ? 1 : 0, sq = f.flash * 0.16;
                blob(x, z, spec.size * 1.9);
                c.add(pose(x, 0, z, f.turn, [spec.size * (1 + sq), spec.size * (1 - sq), spec.size * (1 + sq)]), f.move.go(c.clips, clip2, calling ? 1 : striking ? 1.3 : f.gait.rate * (slow ? 0.48 : 1), run.over ? 0 : dt).at(f.id * 0.31), f.flash * 0.7, slow ? 0.55 : 1 + hot * 0.55, slow ? 0.85 : 1 - hot * 0.42, slow ? 1.5 : 1 - hot * 0.48);
                if (f.mode === 'av') { const age = run.time - (f.sawAt ??= run.time), up = Math.min(1, age * 7), s = 0.75 * (1 + Math.sin(Math.min(1, age * 3.5) * Math.PI) * 0.5) * up; if (alerts.count < 20) face(alerts, x, spec.size * 2.6 + 0.5, z, s, s, 0xffffff); if (f.swing) glow(x, 0.95, z, 1.3, 0xFF3A2A, 0.9); } else f.sawAt = undefined;
                if (f.kind === 'nisanci') { const w = f.throw ? 1 - f.throw * 2 : 0; glow(x + Math.sin(f.turn) * 0.3, 0.95, z + Math.cos(f.turn) * 0.3, 0.5 + w * 1.1, 0xFF7A2A, 0.6 + w); }
                if (f.hp < f.max && (f.kind === 'dev' || f.kind === 'bey' || f.kind === 'kalkan')) hpBar(x, spec.size * (f.kind === 'bey' ? 2.9 : 2.7), z, f.kind === 'bey' ? 2.2 : 0.55 + spec.size * 0.6, f.hp / f.max, 0xFF5A4A);
                if (f.kind === 'sifaci') glow(x, 0.8, z, 1.5, 0x5BE07A, 0.45);
                if (f.kind === 'bey') glow(x, 1.2, z, 4.4, COLD ? 0x7FD8FF : 0xFFA23A, 0.4);
            }
            for (const c of Object.values(cast)) c.end();

            // Mermiler ve yerdeki akçeler
            for (const s of run.shots) {
                const { x, y, z } = between(s, mid, spotB);
                if (s.kind === 'ok') { put(arrows, pose(x, y, z, Math.atan2(s.tx - s.fx, s.tz - s.fz), 0.85, Math.PI / 2)); const n = Math.hypot(s.tx - s.fx, s.tz - s.fz) || 1; streak([x - (s.tx - s.fx) / n * 0.95, y + 0.03, z - (s.tz - s.fz) / n * 0.95], [x, y, z], 0.05, s.hero ? 0xFFE9A8 : 0xBFFFB0, 0.75); glow(x, y, z, 0.4, s.hero ? 0xFFE9A8 : 0xBFFFB0, 0.6); }
                else if (s.kind === 'top') { put(balls, pose(x, y, z)); blob(s.tx, s.tz, 1.1); glow(x, y, z, 0.6, 0xFF8A2A, 0.8); if (dt && Math.random() < 0.6) puff(x, y, z, 1, 0xFFA04A, 0.3, { to: 0x8A8480, wide: 0.1, up: 0.2, slow: 2.6 }); }
                else { put(shards, pose(x, y, z, t * 6, 1, t * 5)); glow(x, y, z, 1.1, 0x7FE4FF, 0.9); if (dt && Math.random() < 0.5) flare(x, y, z, 0.35, 0xBFF2FF, 0.3, 0.9); }
            }
            // Büyücülerin ateş topları ve yere vuruş uyarıları
            for (const d of run.darts) { const { x, z } = between(d, mid, spotB), n = Math.hypot(d.vx, d.vz) || 1; blob(x, z, 0.7); glow(x, d.y, z, 1.3 + Math.sin(t * 22 + d.id) * 0.15, 0xFF5A1E, 1.1); glow(x, d.y, z, 0.6, 0xFFF0B0, 1.3); streak([x - d.vx / n * 0.8, d.y, z - d.vz / n * 0.8], [x, d.y, z], 0.14, 0xFF7A2A, 0.8); if (dt && Math.random() < 0.45) puff(x, d.y - 0.1, z, 1, 0xFF9A3A, 0.32, { to: 0x5A4A44, wide: 0.1, up: 0.3, slow: 2.6 }); }
            for (const w of run.warns) { const k = Math.min(1, (w.t + mid / 30) / w.time), s = w.r * 2, on = 1 + Math.max(0, k - 0.75) * 0.3 * Math.sin(t * 40); put(dangers, pose(w.x, 0.056, w.z, t * 0.6, s * Math.min(1, k * 7) * on), 0xFF3A24); put(dangers, pose(w.x, 0.06, w.z, -t * 0.6, s * k), k > 0.8 ? 0xFFE9A0 : 0xFF7A3A); }
            for (const c of run.drops) { const { x, z } = between(c, mid, spotB), age = Math.min(1, (run.time - c.born) * 3); if (c.pull) { const gx = h.x - x, gz = h.z - z, n = Math.hypot(gx, gz) || 1, l = Math.min(0.9, c.pull * 0.08); streak([x - gx / n * l, 0.4, z - gz / n * l], [x, 0.4, z], 0.07, 0xFFD24A, 0.7); glow(x, 0.4, z, 0.55, 0xFFD24A, 0.6); } put(coins, pose(x, 0.3 + Math.sin(age * Math.PI) * 0.7 + Math.sin(t * 3 + c.born * 4) * 0.04, z, t * 2.6 + c.born, 1.25 + Math.min(1, c.value * 0.12), Math.PI / 2)); }
            // Geçici etkiler; ışık ve duman kameraya doğru kayar ki zemine batıp kesilmesin
            for (let i = bits.length - 1; i >= 0; i--) { const q = bits[i]; q.life -= dt; if (q.life <= 0) { bits.splice(i, 1); continue; } q.vy -= 12 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.a += q.spin * dt; if (q.y < 0.08) { q.y = 0.08; q.vy *= -0.4; q.vx *= 0.6; q.vz *= 0.6; } const s = q.size * Math.min(1, q.life * 3), m = pose(q.x, q.y, q.z, q.a, q.kind === 'coin' ? s * 1.3 : q.kind === 'chip' ? s : s * 0.55, q.a * 0.7); if (q.kind === 'chip') put(chips, m, q.color); else put(q.kind === 'bone' ? bones : q.kind === 'skull' ? skulls : coins, m); }
            for (let i = puffs.length - 1; i >= 0; i--) { const q = puffs[i]; q.life -= dt * q.slow; if (q.life <= 0) { puffs.splice(i, 1); continue; } q.y += q.vy * dt; q.x += q.vx * dt; q.z += q.vz * dt; q.vx *= 1 - dt * 3; q.vz *= 1 - dt * 3; const s = q.s * (1.5 - q.life * 0.6) * Math.min(1, q.life * 2.4); face(smokes, q.x, q.y + s * 0.3, q.z + s * 0.22, s, s, q.to === q.color ? q.color : fade.set(q.color).lerp(tone2.set(q.to), Math.min(1, (1 - q.life) * 2.2))); }
            for (let i = sparks.length - 1; i >= 0; i--) { const q = sparks[i]; q.life -= dt; if (q.life <= 0) { sparks.splice(i, 1); continue; } q.vy -= 9 * dt; q.x += q.vx * dt; q.y = Math.max(0.05, q.y + q.vy * dt); q.z += q.vz * dt; const k = 0.055; streak([q.x - q.vx * k, q.y - q.vy * k, q.z - q.vz * k], [q.x, q.y, q.z], 0.045, q.color, q.life / q.all); }
            for (let i = marks.length - 1; i >= 0; i--) { const q = marks[i]; q.life -= dt; if (q.life <= 0) { marks.splice(i, 1); continue; } if (scars.count < 40) { const s = q.r * 2.1 * Math.min(1, (q.all - q.life) * 14 + 0.3); scars.setMatrixAt(scars.count, pose(q.x, 0.04, q.z, q.turn, s)); scars.setColorAt(scars.count++, tint.setRGB(Math.min(1, q.life / q.all * 1.6) * (q.tone ? 0.75 : 0.62), q.tone, 0)); } }
            for (let i = thorns.length - 1; i >= 0; i--) { const q = thorns[i]; q.t += dt; if (q.t > 1.15) { thorns.splice(i, 1); continue; } if (q.t < 0) continue; const k = q.t < 0.12 ? q.t / 0.12 * 1.15 : q.t < 0.8 ? 1.15 - Math.min(0.15, (q.t - 0.12) * 1.5) : Math.max(0.01, 1 - (q.t - 0.8) / 0.35); put(spikes, pose(q.x, 0, q.z, q.a, [q.s, q.s * k * 1.1, q.s], 0, -q.lean)); }
            for (let i = flares.length - 1; i >= 0; i--) { const q = flares[i]; q.life -= dt; if (q.life <= 0) { flares.splice(i, 1); continue; } glow(q.x, q.y + q.s * 0.36, q.z + q.s * 0.27, q.s, q.color, q.power * q.life / q.all); }
            for (let i = waves.length - 1; i >= 0; i--) { const q = waves[i]; q.life -= dt; if (q.life <= 0) { waves.splice(i, 1); continue; } const k = 1 - q.life / q.all, r = q.r * (1 - (1 - k) ** 3); if (rings.count < 24) { rings.setMatrixAt(rings.count, pose(q.x, 0.08, q.z, 0, [r, 1, r])); rings.setColorAt(rings.count++, tint.set(q.color).multiplyScalar((1 - k) * 0.6)); } }
            for (let i = bolts.length - 1; i >= 0; i--) {
                const q = bolts[i]; q.life -= dt; if (q.life <= 0) { bolts.splice(i, 1); continue; }
                // Kırık şimşek saniyede 25 kez biçim değiştirir; kalın mor hâle, ince beyaz öz, iki yan kol
                const r = rng(Math.floor((q.seed + Math.floor(q.life * 25)) * 9973) + 1), power = Math.min(1, q.life * 9);
                let from = q.a;
                for (let k = 1; k <= 5; k++) {
                    const to = k === 5 ? q.b : q.a.map((v, n) => v + (q.b[n] - v) * k / 5 + (r() - 0.5) * 0.55);
                    streak(from, to, 0.26, 0x7A3BE0, 0.55 * power); streak(from, to, 0.08, 0xF4EAFF, power);
                    if (k === 2 || k === 4) streak(to, [to[0] + (r() - 0.5) * 1.3, to[1] - r() * 0.7, to[2] + (r() - 0.5) * 1.3], 0.05, 0xC79BFF, 0.8 * power);
                    from = to;
                }
            }
            for (const m of pools) { m.visible = m.count > 0; if (m.count) { fresh(m.instanceMatrix, m.count * 16); if (m.instanceColor) fresh(m.instanceColor, m.count * 3); } }
            renderer.render(scene, camera);
        },
        fallen(m) { dying.push({ kind: 'asker', x: m.x, z: m.z, turn: Math.atan2(m.dx, m.dz), t: 0 }); },
        dispose() {
            hero?.dispose(); men.dispose();
            for (const c of [...Object.values(cast), ...Object.values(crew)]) c.dispose();
            sun.shadow.map?.dispose(); sun.dispose();
            for (const x of trash) x.dispose?.();
            renderer.renderLists.dispose();
            renderer.domElement.remove();
        }
    };
    // Bütün malzemeler şimdi derlenir; ilk patlamada ya da ilk kulede oyun takılmasın
    dressHero(0); marker.visible = guide.visible = true; renderer.compile(scene, camera);
    return api;
}
