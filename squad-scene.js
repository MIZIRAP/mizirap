// Takım Koşusu'nun sahnesi: ışık, gölge, çevre, kalabalıklar, mermiler ve patlamalar. Kurallar squad-core.js, modeller squad-models.js dosyasındadır.
import * as T from "./assets/vendor/three-lite.js";
import { FOES, ROAD, SPEED, WEAPONS } from "./squad-core.js";
import { blobMaterial, skyTexture, studio, tuftGeometry, weather } from "./game-light.js";
import { Crowd, Motion, frameOf, fresh, gaitOf, models } from "./squad-models.js";

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const SHOWN = 54;               // ekranda çizilen en çok asker
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const HERO = 0.37, BONE = 0.4;  // model ölçekleri
export const WORLDS = {
    kolay: {
        weather: 'pollen', tuft: 0x5F9E3A, air: { clouds: 6, sun: [0.76, 0.12, 'rgba(255,250,225,1)', 'rgba(255,240,190,.5)'] },
        name: 'Yeşil Vadi', sky: ['#5FB4F0', '#CFEBFA'], fog: 0xCDE9F6, near: 26, far: 58, sun: 0xFFF1D0, sunPower: 3.1, ambient: [0xDDF0FF, 0x6E8B4A, 1.7], land: ['#6FA94A', '#82BC58', '#5E9740'], road: ['#C9AE82', '#D6BD94', '#B59A6E'], edge: 0x9AA0A6, spark: 0xFFE27A,
        close: [['treeB', 1.5, 2.4], ['treesA', 1.3, 1.6], ['rockC', 3, 5], ['treeA', 1.6, 2.5], ['treesB', 1.2, 1.6]], wide: [['home', 2.6, 3.2], ['hill', 3, 4], ['windmill', 3, 3.6], ['mountain', 3.6, 5], ['tower', 2.6, 3.2], ['tent', 3, 3.6], ['mountain', 4, 6]], border: ['fenceStone', 1.05, true]
    },
    orta: {
        weather: 'firefly', tuft: 0x49573A, air: { clouds: 5, tone: '190,150,205', sun: [0.74, 0.11, 'rgba(255,240,214,1)', 'rgba(255,214,190,.35)'] },
        name: 'Lanetli Mezarlık', sky: ['#2A2147', '#8A5A8C'], fog: 0x6D4B7C, near: 20, far: 50, sun: 0xFFC78A, sunPower: 2.5, ambient: [0xB9A6F0, 0x4A3A3A, 1.75], land: ['#4E5A3C', '#5B6844', '#424D34'], road: ['#7D6F78', '#8B7D85', '#6A5E67'], edge: 0x5A5266, spark: 0xFFA04A,
        close: [['graveA', 0.42, 0.52], ['stone', 0.5, 0.62], ['deadMedium', 0.55, 0.8], ['markerA', 0.55, 0.7], ['pumpkin', 0.5, 0.7], ['graveB', 0.42, 0.5]], wide: [['pineOrange', 0.5, 0.8], ['crypt', 0.42, 0.5], ['deadLarge', 0.8, 1.1], ['pineOrange', 0.6, 0.9], ['deadLarge', 0.7, 1]], border: ['fence', 0.42, false], lamp: 'lantern'
    },
    zor: {
        weather: 'snow', air: { clouds: 7 },
        name: 'Buz Geçidi', sky: ['#7FB2DD', '#EAF5FC'], fog: 0xDDEEF8, near: 22, far: 54, sun: 0xFFFFFF, sunPower: 2.7, ambient: [0xE8F4FF, 0x9DB9D0, 2], land: ['#E9F2F9', '#F8FCFF', '#D5E4F0'], road: ['#9CBAD2', '#AECADF', '#88A8C2'], edge: 0x7C9BB5, spark: 0xBFEFFF,
        close: [['pineSmall', 0.42, 0.62], ['rockC', 4, 6], ['pine', 0.4, 0.55], ['pineSmall', 0.4, 0.6]], wide: [['pine', 0.6, 0.95], ['peak', 4, 7], ['pine', 0.6, 0.9], ['tower', 2.6, 3.2], ['peak', 5, 8]], border: ['fenceStone', 1.05, true], repaint: { pine: [0x1F6F86, 0xF2FBFF], pineSmall: [0x1F6F86, 0xF2FBFF], peak: [0x6C8FB0, 0xFFFFFF], tower: [0x5F7FA0, 0xE8F4FF] }
    },
    usta: {
        weather: 'ember', air: { clouds: 6, tone: '60,20,20' },
        name: 'Ateş Dağı', sky: ['#1A0A12', '#7A2618'], fog: 0x4F1C18, near: 18, far: 48, sun: 0xFFB27A, sunPower: 2.7, ambient: [0xFFB59A, 0x6A2A18, 1.7], land: ['#FF6A1F', '#FFA63A', '#C93A10'], road: ['#5E5460', '#6B606C', '#4D4450'], edge: 0x3A323C, spark: 0xFF8A2E, lava: true,
        close: [['pillar', 0.55, 0.7], ['rubble', 0.32, 0.42], ['wallBroken', 0.5, 0.62], ['skullPost', 0.55, 0.7]], wide: [['peak', 3.5, 5], ['wallBroken', 0.8, 1.1], ['pillar', 0.9, 1.3], ['peak', 4, 7]], border: ['barrier', 0.52, false], lamp: 'torch', tint: { rubble: 0x9A7A76, pillar: 0xC8AAAA }, repaint: { peak: [0x2A1620, 0x8A4038] }
    }
};
// Silahın gücü arttıkça takımın kıyafeti değişir: 5., 10. ve 15. düzeyde
const CLOTH = { bow: [null, 0x2F6BD8, 0x8A3BD1, 0xE8A920], axe: [null, 0x2F6BD8, 0xB02A3A, 0xE8A920], blade: [null, 0x4C8DF0, 0xB02A3A, 0xE8A920], fire: [0xC8321E, 0xE0561A, 0xB01848, 0xE8A920], ice: [0x2A8BD6, 0x1FB3D8, 0x5A6BF0, 0xE8A920], storm: [0x7A3BD8, 0x4E3BE0, 0xC02FC8, 0xE8A920] };
export const heroCloth = (id, level) => CLOTH[id][outfit(level)];
export const outfit = (level) => level >= 15 ? 3 : level >= 10 ? 2 : level >= 5 ? 1 : 0;
const GLOW = { bow: 0xFFE9A8, axe: 0xFFD08A, blade: 0x9FE0FF, fire: 0xFF7A1E, ice: 0x7FE4FF, storm: 0xC79BFF };

// ---------- Renk değiştirme ----------
const isCloth = {
    ranger: (r, g, b) => g > r * 1.5 && g > b * 1.15, barbarian: (r, g, b) => b > r * 1.5, knight: (r, g, b) => Math.abs(r - g) < 0.06 && Math.abs(g - b) < 0.09 && r > 0.06 && r < 0.6,
    mage: (r, g, b) => b > r * 1.25 && b > g * 1.35, sorcerer: (r, g, b) => r > g * 3 && r > b * 1.7, warrior: (r, g, b) => (r > g * 3 && r > b * 1.7) || (Math.abs(r - g) < 0.1 && r > 0.05 && r < 0.5 && b < 0.45)
};
const painted = new Map();
/** Dekorun açık ve koyu yerlerini koruyup rengini tümüyle değiştirir (karlı çam gibi) */
export function repainted(name, from, to) {
    const key = `${name}|${from}|${to}`, src = models().props[name];
    if (!painted.has(key)) {
        const g = new T.BufferGeometry(), a = new T.Color(from), b = new T.Color(to), col = new Float32Array(src.attributes.position.count * 3), c = src.attributes.color, light = (i) => (c.getX(i) + c.getY(i) * 1.6 + c.getZ(i) * 0.4) / 3, up = src.attributes.normal;
        let top = 0;
        for (let i = 0; i < c.count; i++) top = Math.max(top, light(i));
        for (let i = 0; i < c.count; i++) { const v = Math.min(1, light(i) / top * 0.34 + Math.max(0, up.getY(i)) ** 1.4 * 0.62); col[i * 3] = a.r + (b.r - a.r) * v; col[i * 3 + 1] = a.g + (b.g - a.g) * v; col[i * 3 + 2] = a.b + (b.b - a.b) * v; }
        for (const k in src.attributes) g.setAttribute(k, k === 'color' ? new T.BufferAttribute(col, 3) : src.attributes[k]);
        g.setIndex(src.index);
        painted.set(key, g);
    }
    return painted.get(key);
}
/** Karakterin kumaş ya da zırh rengini değiştirilmiş kopyası; bir kez hesaplanır */
export function dressed(name, color, mesh) {
    const key = `${name}|${color}|${mesh}`, src = models().characters[name];
    if (color === null) return name;
    if (!painted.has(key)) {
        const base = src.meshes[mesh], g = new T.BufferGeometry(), c = new T.Color(color), from = base.attributes.color.array, col = from.slice(), test = isCloth[name], top = Math.max(c.r, c.g, c.b);
        for (let i = 0; i < col.length; i += 3) if (test(col[i], col[i + 1], col[i + 2])) { const v = Math.max(col[i], col[i + 1], col[i + 2]) * (name === 'mage' ? 3 : name === 'ranger' ? 1.6 : 1.5) / top; col[i] = Math.min(1, c.r * v); col[i + 1] = Math.min(1, c.g * v); col[i + 2] = Math.min(1, c.b * v); }
        for (const k in base.attributes) g.setAttribute(k, k === 'color' ? new T.BufferAttribute(col, 3) : base.attributes[k]);
        g.setIndex(base.index);
        const id = `${name}~${painted.size}`;
        models().characters[id] = { ...src, meshes: { ...src.meshes, [mesh]: g } };
        painted.set(key, id);
    }
    return painted.get(key);
}

// ---------- Dokular ----------
export function canvas(w, h, draw, color = true) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const map = new T.CanvasTexture(c);
    if (color) map.colorSpace = T.SRGBColorSpace;
    return map;
}
/** Uç uca eklenince dikişi görünmeyen lekeli zemin */
export function ground([base, light, dark], size, blots, seed, more) {
    let s = seed;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const map = canvas(size, size, (g) => {
        g.fillStyle = base; g.fillRect(0, 0, size, size);
        for (let i = 0; i < blots; i++) {
            const x = rnd() * size, y = rnd() * size, r = (0.012 + rnd() * rnd() * 0.09) * size;
            g.fillStyle = rnd() < 0.5 ? light : dark; g.globalAlpha = 0.1 + rnd() * 0.22;
            for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) { g.beginPath(); g.ellipse(x + dx, y + dy, r, r * (0.55 + (i % 5) * 0.1), i, 0, 7); g.fill(); }
        }
        g.globalAlpha = 1;
        more?.(g, size, rnd);
    });
    map.wrapS = map.wrapT = T.RepeatWrapping;
    return map;
}
const pave = ([base, light, dark]) => (g, size, rnd) => {
    // Taş döşeme: şaşırtmalı sıralar
    const rows = 8, h = size / rows;
    g.globalAlpha = 0.62; g.fillStyle = dark; g.fillRect(0, 0, size, size);
    for (let y = 0; y < rows; y++) {
        const cols = 5, w = size / cols, off = y % 2 * w / 2;
        for (let x = -1; x <= cols; x++) {
            const px = x * w + off, wrap = (((x + cols) % cols) * 7 + y * 13) % 10 / 10;
            g.globalAlpha = 0.86; g.fillStyle = wrap < 0.35 ? light : wrap < 0.7 ? base : dark;
            g.beginPath(); g.roundRect(px + 3, y * h + 3, w - 6, h - 6, 9); g.fill();
            g.globalAlpha = 0.35; g.strokeStyle = dark; g.lineWidth = 3; g.stroke();
            g.globalAlpha = 0.25; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(px + 12, y * h + 6); g.lineTo(px + w - 14, y * h + 6); g.stroke();
        }
    }
    g.globalAlpha = 1;
};
export const glowMap = () => canvas(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.65)'); r.addColorStop(0.6, 'rgba(255,255,255,.16)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }, false);
export const smokeMap = () => canvas(64, 64, (g) => { for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28, x = 32 + Math.cos(a) * 11 * (i % 3 ? 1 : 0.4), y = 32 + Math.sin(a) * 11 * (i % 3 ? 1 : 0.4), r = g.createRadialGradient(x, y, 0, x, y, 19); r.addColorStop(0, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); } }, false);

// ---------- Yazılı yüzeyler ----------
function board(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    return { map, g: c.getContext('2d'), w, h, text: null };
}
const GATE = { good: ['#2E9BFF', '#0B4FB3'], bad: ['#FF4B57', '#9C1220'] };
export const sideText = (s) => s.op === '+' ? (Math.round(s.v) < 0 ? `−${-Math.round(s.v)}` : `+${Math.round(s.v)}`) : `${s.op}${s.v}`;
function write(g, text, x, y, size, color, edge) { g.font = `900 ${size}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * 0.2; g.strokeStyle = edge; g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y); }
function paintGate(b, side) {
    const text = sideText(side), full = side.shoot && side.v >= side.top;
    if (b.text === text + full) return;
    b.text = text + full;
    const bad = side.op === '÷' || (side.op === '+' && Math.round(side.v) < 0), [color, edge] = GATE[bad ? 'bad' : 'good'], { g, w, h } = b;
    g.clearRect(0, 0, w, h);
    const fill = g.createLinearGradient(0, 0, 0, h);
    fill.addColorStop(0, `${color}E6`); fill.addColorStop(0.5, `${color}88`); fill.addColorStop(1, `${color}30`);
    g.fillStyle = fill; g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.22; g.fillStyle = '#fff';
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(w * (0.1 + i * 0.32), 0); g.lineTo(w * (0.2 + i * 0.32), 0); g.lineTo(w * (0.05 + i * 0.32), h); g.lineTo(w * (-0.05 + i * 0.32), h); g.fill(); }
    g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    write(g, text, w / 2, side.shoot ? h * 0.4 : h * 0.5, side.shoot ? 88 : 104, '#fff', edge);
    if (side.shoot) {
        // Hedef işareti: bu kapıya ateş edilir
        g.strokeStyle = '#fff'; g.lineWidth = 6;
        g.beginPath(); g.arc(w / 2, h * 0.8, 19, 0, 7); g.moveTo(w / 2 - 30, h * 0.8); g.lineTo(w / 2 + 30, h * 0.8); g.moveTo(w / 2, h * 0.8 - 30); g.lineTo(w / 2, h * 0.8 + 30); g.stroke();
        g.fillStyle = full ? '#7CFF9B' : '#FFD23D'; g.beginPath(); g.arc(w / 2, h * 0.8, 9, 0, 7); g.fill();
    }
    b.map.needsUpdate = true;
}
function paintPlate(b, value, top, color) {
    const text = `${value}|${top}`;
    if (b.text === text) return;
    b.text = text;
    const { g, w, h } = b;
    g.clearRect(0, 0, w, h);
    if (top) write(g, top, w / 2, h * 0.28, 62, color, '#15203A');
    write(g, String(value), w / 2, top ? h * 0.72 : h * 0.5, 70, '#fff', '#4A2412');
    b.map.needsUpdate = true;
}

// ---------- Çizici ----------
let shared = null;              // tek çizici bütün bölümlerde kullanılır; telefon açık bağlam sayısını sınırlar
export function getRenderer() {
    if (shared && !shared.getContext().isContextLost()) return shared;
    shared = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    shared.shadowMap.enabled = true;
    shared.shadowMap.type = T.PCFShadowMap;
    shared.toneMapping = T.ACESFilmicToneMapping;
    shared.toneMappingExposure = 1.12;
    return shared;
}
export const LEVELS = [{ ratio: 2, shadow: 1024 }, { ratio: 1.5, shadow: 1024 }, { ratio: 1.1, shadow: 512 }, { ratio: 0.8, shadow: 0 }];
let quality = 0;                // yavaş telefonda düşer ve o oturumda düşük kalır

export function createScene(stage, level, gear) {
    const world = WORLDS[level.tier], pack = models(), renderer = getRenderer(), scene = new T.Scene(), camera = new T.PerspectiveCamera(46, 1, 0.1, 120), trash = [], keep = (x) => { trash.push(x); return x; };
    scene.background = keep(skyTexture(world.sky, world.air));
    studio(renderer, scene, { name: level.tier, intensity: 0.3, wall: world.sky[1], floor: world.land[0] });
    scene.fog = new T.Fog(world.fog, world.near, world.far);
    scene.add(new T.HemisphereLight(world.ambient[0], world.ambient[1], world.ambient[2] * 0.82));
    const sun = new T.DirectionalLight(world.sun, world.sunPower);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 13, bottom: -9, near: 1, far: 46 });
    sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    const lambert = (o) => keep(new T.MeshLambertMaterial(o)), plain = (o) => keep(new T.MeshBasicMaterial(o));
    const painted3d = lambert({ vertexColors: true }), dummy = new T.Object3D(), tint = new T.Color(), white = new T.Color(1, 1, 1);
    const many = (geo, mat, count, { shadow = false, order = 0 } = {}) => { const m = new T.InstancedMesh(geo, mat, count); m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; m.castShadow = shadow; m.renderOrder = order; scene.add(m); trash.push(m); return m; };
    const pose = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => { dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); if (typeof s === 'number') dummy.scale.setScalar(s); else dummy.scale.set(s[0], s[1], s[2]); dummy.updateMatrix(); return dummy.matrix; };
    const put = (mesh, ...a) => { if (mesh.count >= mesh.instanceMatrix.count) return -1; mesh.setMatrixAt(mesh.count, pose(...a)); return mesh.count++; };

    // ---------- Zemin ----------
    const landMap = keep(ground(world.land, 512, 420, 77)), roadMap = keep(ground(world.road, 512, 160, 31, pave(world.road)));
    landMap.repeat.set(14, 14); roadMap.repeat.set(1, 15);
    // Taşların kabartması ışığı yakalar; buzda yüzey daha parlaktır
    const reliefMap = keep(ground(['#8a8a8a', '#ffffff', '#1c1c1c'], 512, 60, 31, pave(['#c9c9c9', '#ffffff', '#1c1c1c'])));
    reliefMap.colorSpace = ''; reliefMap.repeat.set(1, 15); roadMap.anisotropy = reliefMap.anisotropy = 4;
    const stones = keep(new T.MeshStandardMaterial({ map: roadMap, bumpMap: reliefMap, bumpScale: 3, roughness: level.tier === 'zor' ? 0.38 : 0.78 }));
    // Yavaş telefonda kabartma hesaplanmaz
    const plainRoad = () => { if (quality > 1 && stones.bumpMap) { stones.bumpMap = null; stones.needsUpdate = true; } };
    plainRoad();
    const land = new T.Mesh(keep(new T.PlaneGeometry(112, 112).rotateX(-Math.PI / 2)), world.lava ? plain({ map: landMap, fog: true }) : lambert({ map: landMap }));
    land.position.y = world.lava ? -0.7 : -0.16; land.receiveShadow = !world.lava;
    const road = new T.Mesh(keep(new T.BoxGeometry(ROAD * 2 + 1, world.lava ? 0.9 : 0.3, 105)), [lambert({ color: world.edge }), lambert({ color: world.edge }), stones, lambert({ color: world.edge }), lambert({ color: world.edge }), lambert({ color: world.edge })]);
    road.position.y = world.lava ? -0.45 : -0.15; road.receiveShadow = true;
    scene.add(land, road);

    // ---------- Çevre ----------
    const tints = world.tint || {}, scenery = new Map();
    const deck = (list, count) => { for (const [name] of list) if (!scenery.has(name)) scenery.set(name, many(world.repaint?.[name] ? repainted(name, ...world.repaint[name]) : pack.props[name], tints[name] ? lambert({ vertexColors: true, color: tints[name] }) : painted3d, count, { shadow: true })); };
    deck(world.close, 60); deck(world.wide, 60); deck([[world.border[0]]], 140); if (world.lamp) deck([[world.lamp]], 24);
    const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
    const row = (list, z0, gap, count, side, near, far, y) => {
        const first = Math.floor((z0 - behind) / gap);
        for (let k = first; k < first + count + Math.ceil((behind - 10) / gap); k++) {
            const h = hash(k * 2 + (side > 0 ? 1 : 0) + near * 13), [name, a, b] = list[Math.floor(hash(k * 3.7 + side * 5 + near) * list.length)];
            put(scenery.get(name), side * (near + h * (far - near)), y, -(k + hash(k + side * 9)) * gap, h * 6.28, a + (b - a) * h);
        }
    };
    let behind = 10;            // hazırlık ekranında takımın arkası da görünür
    const surroundings = (z0) => {
        behind = front > 0.05 ? 40 : 10;
        for (const m of scenery.values()) m.count = 0;
        const y = world.lava ? -0.55 : -0.12;
        for (const side of [-1, 1]) {
            row(world.close, z0, 2.7, 20, side, 4.7, 7, y);
            row(world.wide, z0, 4.6, 15, side, 9, 16, y);
            const [name, s, turned] = world.border, mesh = scenery.get(name), long = turned ? 1.16 * s : 4 * s, first = Math.floor((z0 - behind) / long);
            for (let k = first; k < first + Math.ceil((46 + behind) / long); k++) if (hash(k * 1.3 + side) > 0.12) put(mesh, side * (ROAD + 0.28) + (turned ? s : 0), 0, -k * long, turned ? 0 : Math.PI / 2, s);
            if (world.lamp) { const f = Math.floor((z0 - behind) / 8); for (let k = f; k < f + 6 + behind / 8; k++) { put(scenery.get(world.lamp), side * (ROAD + 0.75), world.lamp === 'torch' ? 0.55 : -0.1, -k * 8, side > 0 ? -Math.PI / 2 : Math.PI / 2, world.lamp === 'torch' ? 0.75 : 0.52); glow(side * (ROAD + (world.lamp === 'torch' ? 0.75 : 0.35)), world.lamp === 'torch' ? 1.05 : 1.2, k * 8, 1.5 + Math.sin(now * 9 + k * 2 + side) * 0.12, 0xFF8A2E, 0.75); } }
        }
        for (const m of scenery.values()) fresh(m.instanceMatrix, m.count * 16);
    };

    // ---------- Işıltılar ----------
    const quad = keep(new T.PlaneGeometry(1, 1)), additive = { transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false };
    const glows = many(quad, plain({ map: keep(glowMap()), ...additive }), 240, { order: 5 }), smokes = many(quad, plain({ map: keep(smokeMap()), transparent: true, depthWrite: false }), 70, { order: 4 });
    const ring = many(keep(new T.RingGeometry(0.72, 1, 40).rotateX(-Math.PI / 2)), plain({ ...additive }), 24, { order: 5 }), beams = many(keep(new T.BoxGeometry(1, 1, 1)), plain({ ...additive }), 60, { order: 5 });
    for (const m of [glows, smokes, ring, beams]) for (let i = 0; i < m.instanceMatrix.count; i++) m.setColorAt(i, white);
    const face = (mesh, x, y, z, s, color, power = 1) => { if (mesh.count >= mesh.instanceMatrix.count) return; dummy.position.set(x, y, -z); dummy.quaternion.copy(camera.quaternion); dummy.scale.set(s, s, s); dummy.updateMatrix(); mesh.setMatrixAt(mesh.count, dummy.matrix); mesh.setColorAt(mesh.count++, tint.set(color).multiplyScalar(power)); };
    const glow = (x, y, z, s, color, power = 1) => face(glows, x, y, z, s, color, power);

    // ---------- Takım ----------
    let hero = null, heroOf = '';
    const heroTint = (id) => CLOTH[id][outfit(id === gear.weapon ? gear.weapons[id] || 1 : Math.max(gear.weapons[id] || 1, 1))];
    const ensureHero = (id) => {
        if (heroOf === id) return;
        hero?.dispose();
        const name = WEAPONS[id].hero;
        hero = new Crowd(scene, dressed(name, heroTint(id), 'body'), SHOWN, { extras: name === 'knight' ? ['weapon', 'shield'] : ['weapon'] });
        heroOf = id;
    };
    // ---------- Düşmanlar ----------
    const ICE = level.tier === 'zor', HOT = level.tier === 'usta';
    const cast = {
        minion: new Crowd(scene, 'minion', 90, { extras: ['weapon'] }), rogue: new Crowd(scene, 'rogue', 40, { extras: ['weapon'] }),
        shield: new Crowd(scene, 'warrior', 26, { extras: ['weapon', 'shield'] }), brute: new Crowd(scene, 'warrior', 26, { extras: ['weapon'] }),
        sorcerer: new Crowd(scene, 'sorcerer', 16, { extras: ['weapon'] }), summoner: new Crowd(scene, dressed('sorcerer', 0x5B2BC0, 'body'), 8, { extras: ['weapon'] }), elite: new Crowd(scene, dressed('warrior', 0xF0A818, 'body'), 4, { extras: ['weapon', 'shield'] })
    };
    const SIZE = { minion: 1, rogue: 0.98, shield: 1.06, bomber: 1.02, sorcerer: 1.02, brute: 1.8, summoner: 1.3, elite: 1.9 };
    const kegs = many(pack.props.keg, lambert({ vertexColors: true, color: 0xFF9A7A }), 14, { shadow: true });
    let boss = null;
    const ensureBoss = () => {
        if (boss || !level.boss) return;
        const body = level.tier === 'kolay' || ICE ? 'warrior' : 'sorcerer';
        boss = { crowd: new Crowd(scene, dressed(body, ICE ? 0x3FA9F0 : HOT ? 0xFF6A12 : level.tier === 'orta' ? 0x35A06A : 0x8E2030, 'full'), 1, { mesh: 'full', extras: ['weapon'] }), body, fall: 0 };
    };

    // ---------- Mermiler, paralar, kemikler ----------
    const arrows = many(pack.props.arrow, lambert({ vertexColors: true, emissive: 0x332200 }), 110), axes = many(pack.props.axe, painted3d, 60, { shadow: true });
    const waveGeo = keep(new T.RingGeometry(0.72, 1.02, 26, 1, Math.PI * 0.18, Math.PI * 0.64).rotateX(-Math.PI / 2)), waves = many(waveGeo, plain({ ...additive, side: T.DoubleSide }), 30, { order: 5 });
    const orbs = many(keep(new T.IcosahedronGeometry(0.2, 1)), plain({ color: 0xffffff }), 90), shards = many(keep(new T.ConeGeometry(0.11, 0.62, 6).rotateX(-Math.PI / 2)), plain({ color: 0xffffff }), 40), coins = many(pack.props.coin, keep(new T.MeshStandardMaterial({ vertexColors: true, emissive: 0x8A5C00, roughness: 0.25, metalness: 0.3 })), 90, { shadow: true });
    const blobs = many(keep(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), keep(blobMaterial(world.lava ? 0.5 : 0.4)), 220, { order: 1 }), tufts = many(keep(tuftGeometry()), lambert({ color: world.tuft || 0 }), 220);
    keep(blobs.material.map);
    const blob = (x, z, size) => put(blobs, x, 0.015, -z, 0, size);
    const bones = many(pack.props.bone, painted3d, 90, { shadow: true }), skulls = many(pack.props.skull, painted3d, 24, { shadow: true }), chips = many(keep(new T.BoxGeometry(0.2, 0.05, 0.12)), lambert({ color: 0xffffff }), 60, { shadow: true });
    for (const m of [waves, orbs, shards, chips]) for (let i = 0; i < m.instanceMatrix.count; i++) m.setColorAt(i, white);

    // ---------- Bölümün parçaları ----------
    const things = new Map(), panel = keep(new T.PlaneGeometry(2.72, 1.9)), plate = keep(new T.PlaneGeometry(1.5, 1.2)), steel = lambert({ color: 0xD5DEE8 }), dark = lambert({ color: 0x4A3A34 }), red = lambert({ color: 0xE23B2E }), box = keep(new T.BoxGeometry(1, 1, 1));
    const label = (w, h) => { const b = board(w, h); trash.push(b.map); return b; };
    const model = (name, s, mat = painted3d) => { const m = new T.Mesh(pack.props[name], mat); if (typeof s === 'number') m.scale.setScalar(s); else m.scale.set(...s); m.castShadow = true; m.receiveShadow = true; return m; };
    let bladeGeo = null, finish = null;
    const blade = () => { if (bladeGeo) return bladeGeo; const s = new T.Shape(), n = 14, r = 0.8; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * 6.2832, d = i % 2 ? r * 0.78 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d); } return bladeGeo = keep(new T.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035)); };
    const build = (run) => {
        for (const i of run.items) {
            if (things.has(i) || ['horde', 'siege', 'coins'].includes(i.t)) continue;
            const group = new T.Group(), th = { item: i, group };
            group.position.z = -i.z;
            if (i.t === 'gate') {
                th.boards = i.sides.map((s, k) => {
                    const b = label(320, 224), m = new T.Mesh(panel, plain({ map: b.map, transparent: true, side: T.DoubleSide, depthWrite: false, toneMapped: false }));
                    m.position.set(k ? 1.5 : -1.5, 1.12, 0); m.renderOrder = 3;
                    group.add(m); paintGate(b, s);
                    return { b, m };
                });
                for (const x of [-3, 0, 3]) { const p = model('column', [0.55, 1.62, 0.55]); p.position.x = x; group.add(p); }
            } else if (i.t === 'crate') {
                const body = model(i.gift ? 'chestGold' : 'barrelDeco', i.gift ? 1.05 : 0.72);
                group.add(body); th.body = body;
                th.b = label(224, 180);
                const m = new T.Mesh(plate, plain({ map: th.b.map, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
                m.position.set(0, i.gift ? 1.75 : 2.15, 0.3); m.rotation.x = -0.45; m.renderOrder = 6;
                group.add(m); group.position.x = i.x;
            } else if (i.t === 'saw') {
                const b = new T.Mesh(blade(), steel), hub = new T.Mesh(box, red);
                b.castShadow = true; hub.scale.set(0.26, 0.26, 0.2); b.position.y = hub.position.y = 0.42;
                th.blade = b; group.add(b, hub);
                if (i.amp) { const rail = new T.Mesh(box, dark); rail.scale.set(5.7, 0.04, 0.16); rail.position.set(0, 0.02, -i.z); th.rail = rail; scene.add(rail); }
            } else if (i.t === 'spikes') {
                const s = model('spikes', [i.w * 0.48, 0.42, i.len / 4]);
                s.position.z = -i.len / 2; th.spikes = s; group.add(s); group.position.x = i.x;
            } else if (i.t === 'roll') {
                const b = model('barrel', 0.62); b.rotation.z = Math.PI / 2; b.position.set(0.62, 0.56, 0); th.spin = new T.Group(); th.spin.position.y = 0.56; b.position.y = 0; th.spin.add(b); group.add(th.spin); group.position.x = i.x;
            } else if (i.t === 'altar') {
                const a = model('arch', [1.62, 0.92, 1.3]); group.add(a);
                const m = new T.Mesh(panel, plain({ color: 0x9A4DFF, transparent: true, depthWrite: false, opacity: 0.4, side: T.DoubleSide })); m.scale.set(2.2, 1.6, 1); m.position.y = 1.5; group.add(m); th.veil = m;
            }
            scene.add(group);
            things.set(i, th);
        }
        if (!level.boss && !level.endless && !finish) {
            const map = keep(canvas(256, 64, (g) => { for (let k = 0; k < 64; k++) { g.fillStyle = (k + Math.floor(k / 16)) % 2 ? '#F6F6F6' : '#22252D'; g.fillRect((k % 16) * 16, Math.floor(k / 16) * 16, 16, 16); } }));
            finish = new T.Mesh(keep(new T.PlaneGeometry(ROAD * 2 + 0.6, 1.5).rotateX(-Math.PI / 2)), lambert({ map })); finish.position.set(0, 0.02, -level.end); finish.receiveShadow = true;
            scene.add(finish);
            for (const x of [-3.4, 3.4]) { const p = model('pillar', 0.85); p.position.set(x, 0, -level.end); scene.add(p); }
        }
    };
    const drop = (i, th) => { scene.remove(th.group); if (th.rail) scene.remove(th.rail); th.boards?.forEach(({ b, m }) => { b.map.dispose(); m.material.dispose(); }); th.b?.map.dispose(); things.delete(i); };
    ensureHero(gear.weapon); ensureBoss();
    const lanes = [-1, 0, 1].map(l => {
        const map = keep(canvas(64, 128, (g) => { g.fillStyle = 'rgba(255,40,30,.42)'; g.fillRect(0, 0, 64, 128); g.fillStyle = 'rgba(255,230,120,.85)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(8, k * 32 + 4); g.lineTo(32, k * 32 + 20); g.lineTo(56, k * 32 + 4); g.lineTo(56, k * 32 + 12); g.lineTo(32, k * 32 + 28); g.lineTo(8, k * 32 + 12); g.fill(); } }));
        map.wrapT = T.RepeatWrapping; map.repeat.set(1, 5);
        const m = new T.Mesh(keep(new T.PlaneGeometry(1.94, 14).rotateX(-Math.PI / 2)), plain({ map, transparent: true, depthWrite: false, toneMapped: false })); m.position.set(l * 2, 0.03, 0); m.visible = false; m.renderOrder = 2; scene.add(m); return m;
    });

    // ---------- Geçici etkiler ----------
    const march = new Motion();
    let now = 0, shake = 0, look = 0, front = 1, punch = 0;
    const bits = [], puffs = [], flares = [], rings = [], bolts = [], dying = [], spots = Array.from({ length: SHOWN }, () => ({ x: 0, z: 0, on: false }));
    const few = (n) => calm.matches ? Math.ceil(n / 3) : quality > 1 ? Math.ceil(n * 0.6) : n;
    const scatter = (kind, x, y, z, n, power, color = 0xffffff, size = 1) => { for (let k = 0; k < few(n); k++) { if (bits.length > 150) bits.shift(); const a = Math.random() * 6.28, v = power * (0.4 + Math.random() * 0.6); bits.push({ kind, x, y, z, vx: Math.cos(a) * v, vy: 2 + Math.random() * power, vz: Math.sin(a) * v, spin: Math.random() * 14 - 7, a: Math.random() * 6, life: 0.7 + Math.random() * 0.5, color, s: size * (0.7 + Math.random() * 0.6) }); } };
    const flare = (x, y, z, s, color, life = 0.22, power = 1.4) => { if (flares.length < 60) flares.push({ x, y, z, s, color, life, all: life, power }); };
    const puff = (x, y, z, n, color, s = 0.9) => { for (let k = 0; k < few(n); k++) { if (puffs.length > 60) puffs.shift(); puffs.push({ x: x + (Math.random() - 0.5) * 0.6, y: y + Math.random() * 0.3, z: z + (Math.random() - 0.5) * 0.6, vy: 0.6 + Math.random() * 0.8, life: 0.7 + Math.random() * 0.4, all: 1, s: s * (0.7 + Math.random() * 0.7), color }); } };
    const wave = (x, z, r, color, life = 0.35) => { if (rings.length < 22) rings.push({ x, z, r, color, life, all: life }); };
    const api = {
        canvas: renderer.domElement, build,
        extend(run) { for (const [i, th] of things) if (i.z < run.z - 8) drop(i, th); level.boss = run.level.boss; level.end = run.level.end; build(run); if (level.boss && boss) boss.fall = 0; ensureBoss(); },
        weapon: ensureHero,
        get quality() { return quality; },
        lower() { if (quality < LEVELS.length - 1) { quality++; api.size(); plainRoad(); } },
        size() {
            const w = stage.clientWidth, h = stage.clientHeight, q = LEVELS[quality];
            if (!w || !h) return;
            renderer.setPixelRatio(Math.min(q.ratio, devicePixelRatio || 1));
            renderer.setSize(w, h, false);
            if (sun.castShadow !== Boolean(q.shadow) || sun.shadow.mapSize.x !== q.shadow) { sun.castShadow = Boolean(q.shadow); if (q.shadow) sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
            camera.aspect = w / h;
            view = { w, h, back: Math.max(7.2, 3.9 / (Math.tan(23 * Math.PI / 180) * camera.aspect)) };
            camera.updateProjectionMatrix();
        },
        shake(v) { if (!calm.matches) shake = Math.max(shake, v); },
        punch(v) { if (!calm.matches) punch = Math.max(punch, v); },
        toScreen(x, y, z) { point.set(x, y, -z).project(camera); return [(point.x + 1) / 2 * view.w, (1 - point.y) / 2 * view.h]; },
        // Oyunun bildirdiği olayların görüntüsü
        kill(f) {
            const crowd = f.kind === 'bomber' ? 'minion' : f.kind === 'shield' ? 'brute' : f.kind;
            if (dying.length > 34) dying.shift();
            dying.push({ crowd, x: f.x, z: f.z, t: 0, s: SIZE[f.kind], turn: (f.id % 7 - 3) * 0.12 });
            const big = f.kind === 'brute' || f.kind === 'elite';
            scatter('bone', f.x, 0.6, f.z, big ? 9 : 2, big ? 4 : 2.6); if (big || f.id % 3 === 0) scatter('skull', f.x, 0.8, f.z, 1, 2.4);
            if (big) { puff(f.x, 0.4, f.z, 6, 0xD8CBB8, 1.3); wave(f.x, f.z, 1.8, 0xFFE0A0); api.shake(0.4); }
        },
        blast(x, z, r, weapon, small) {
            const color = weapon ? GLOW[weapon] : 0xFF8A2A;
            flare(x, 0.5, z, r * (small ? 1.5 : 2.6), color, small ? 0.16 : 0.28, weapon === 'ice' ? 0.9 : 1.5);
            if (!small) { wave(x, z, r, color); if (weapon === 'ice') scatter('chip', x, 0.4, z, 5, 2.6, 0xBFF2FF); else { puff(x, 0.4, z, weapon ? 2 : 6, 0x5A4A44, weapon ? 0.8 : 1.5); scatter('chip', x, 0.4, z, weapon ? 3 : 9, 3.2, 0xFFB04A); } }
        },
        chain(a, b) { if (bolts.length < 12) bolts.push({ a, b, life: 0.13 }); flare(b[0], 0.6, b[1], 1, GLOW.storm, 0.14); },
        spark(x, z, color = world.spark) { flare(x, 0.55, z, 0.55, color, 0.1, 1.2); },
        crack(x, z) { scatter('chip', x, 0.7, z, 9, 3.2, 0xB9C2CC, 1.3); flare(x, 0.7, z, 1.2, 0xFFFFFF, 0.14); },
        smash(i) { scatter('chip', i.x, 0.6, i.z, 14, 3.8, i.gift ? 0xFFC93D : 0xA9693A, 1.7); puff(i.x, 0.4, i.z, 4, 0xD9C4A4, 1.1); if (i.gift) { flare(i.x, 0.8, i.z, 5, 0xFFD24A, 0.6, 1.6); wave(i.x, i.z, 2.4, 0xFFD24A, 0.5); } },
        coin(x, z) { flare(x, 0.6, z, 0.9, 0xFFD24A, 0.18, 1.2); },
        fallen(n, x, z) { for (let k = 0; k < Math.min(4, n); k++) { if (dying.length > 34) dying.shift(); dying.push({ hero: true, x: x + (Math.random() - 0.5) * 0.8, z: z + (Math.random() - 0.5) * 0.8, t: 0, s: HERO, turn: Math.PI + Math.random() - 0.5 }); } },
        cheer(x, z, color) { wave(x, z, 2.2, color, 0.45); flare(x, 0.6, z, 3.4, color, 0.35, 0.9); },
        slam(l, z) { for (let k = 0; k < 4; k++) puff(l * 2, 0.1, z - 1 + k * 2.4, 3, ICE ? 0xDDF2FF : 0xC9B79A, 1.4); wave(l * 2, z + 0.6, 2.2, ICE ? 0x9FE6FF : 0xFFB45A, 0.45); scatter('chip', l * 2, 0.2, z + 1, 12, 4.6, ICE ? 0xCFF2FF : 0x8A7A6A, 1.8); },
        bossdown(x, z) { for (let k = 0; k < 3; k++) wave(x, z, 2.5 + k * 1.8, 0xFFD88A, 0.5 + k * 0.2); flare(x, 1.6, z, 9, 0xFFC36A, 0.7, 1.7); scatter('bone', x, 1.6, z, 34, 6.5, 0xffffff, 1.6); scatter('skull', x, 1.8, z, 8, 5); scatter('coin', x, 1.4, z, 26, 6); puff(x, 0.6, z, 14, 0xD8CBB8, 2.4); },
        treasure(x, z, n) { scatter('coin', x, 0.6, z, n, 3); },
        /** Hazırlık ekranında kamera takımın önündedir, başlayınca arkasına geçer */
        front(on) { front = on ? 1 : front; api.facing = on; },
        facing: true,

        draw(run, dt, extra, party) {
            now += dt;
            const t = now, still = run.boss || run.siege || run.choice || run.over || api.facing, z0 = run.z + (still ? 0 : extra * SPEED), e = run.boss;
            front += ((api.facing ? 1 : 0) - front) * Math.min(1, dt * (api.facing ? 60 : 4.5));
            shake = Math.max(0, shake - dt * 1.7); punch = Math.max(0, punch - dt * 3);
            look += (run.x * 0.3 - look) * Math.min(1, dt * 5);
            const b = view.back * (1 - punch * 0.05), jolt = shake * 0.2, rnd = () => (Math.random() - 0.5) * jolt, w = front * front * (3 - 2 * front), mixed = (p, q) => p + (q - p) * w, orbit = Math.sin(t * 0.25) * 0.9;
            camera.position.set(mixed(look, orbit) + rnd(), mixed(b * 0.74, 1.9) + rnd(), mixed(-z0 + b * 0.68, -z0 - 4.6));
            camera.lookAt(mixed(look * 0.7, 0), mixed(0.2, 0.2), mixed(-z0 - 5, -z0 + 1.6));
            sun.position.set(-6, 15, -z0 + 5); sun.target.position.set(0, 0, -z0 - 2.5);
            const roll = z0 / 7;
            land.position.z = road.position.z = -z0 - 14;
            landMap.offset.y = (z0 / 8) % 1 + (world.lava ? Math.sin(t * 0.2) * 0.05 : 0); landMap.offset.x = world.lava ? t * 0.01 : 0; roadMap.offset.y = reliefMap.offset.y = roll % 1;
            for (const m of [blobs, tufts, glows, smokes, ring, beams, arrows, axes, waves, orbs, shards, coins, bones, skulls, chips, kegs]) m.count = 0;
            surroundings(z0);
            if (!calm.matches && quality < 3) weather(world.weather, glow, t, 0, z0 + 5, { count: quality ? 20 : 34 });
            if (world.tuft && quality < 2) { const first = Math.floor((z0 - behind) / 0.42); for (let k = first; k < first + 72 + behind; k++) for (const side of [-1, 1]) { const h = hash(k * 1.7 + side * 31); if (h < 0.75) put(tufts, side * (ROAD + 0.75 + hash(k * 3.1 + side) * 2.6), -0.13, -k * 0.42, h * 9, 0.7 + h * 0.8); } }

            // Takım
            ensureHero(run.weapon);
            const n = Math.min(SHOWN, run.men), spread = n > 1 ? run.r / Math.sqrt(n) : 0, clips = hero.clips, ease = Math.min(1, dt * 11), clip = party ? 'cheer' : api.facing ? 'idle' : still ? 'stand' : 'run';
            // Tam uyan adım bu boyda titrek görünür; kaymayı azaltan en hızlı doğal tempo kullanılır
            march.go(clips, clip, clip === 'run' ? Math.min(2.1, gaitOf('ranger', SPEED, HERO).rate) : 1, dt, 0.18);
            hero.begin();
            for (let i = 0; i < SHOWN; i++) {
                const s = spots[i];
                if (i >= n) { s.on = false; continue; }
                const d = spread * Math.sqrt(i + 0.35), a = i * GOLDEN, tx = run.x + Math.cos(a) * d, tz = Math.sin(a) * d;
                if (!s.on) { s.on = true; s.x = run.x + (Math.random() - 0.5) * 0.3; s.z = -0.5; s.pop = 1; }
                s.x += (tx - s.x) * ease; s.z += (tz - s.z) * ease; s.pop = Math.max(0, (s.pop || 0) - dt * 4);
                const turn = party ? 0 : api.facing ? Math.PI + Math.sin(i * 5) * 0.25 : Math.PI + (tx - s.x) * -0.9, chill = run.chill > 0;
                blob(s.x, z0 + s.z, 0.72);
                hero.add(pose(s.x, 0, -(z0 + s.z), turn, HERO * (1 + Math.sin(s.pop * Math.PI) * 0.25)), march.at(i * 0.37), s.pop * 0.35, chill ? 0.6 : 1, chill ? 0.85 : 1, 1);
            }
            // Düşen askerler ve yıkılan iskeletler
            for (const c of Object.values(cast)) c.begin();
            for (let i = dying.length - 1; i >= 0; i--) {
                const q = dying[i];
                q.t += dt;
                if (q.t > 1.5 || q.z < z0 - 6) { dying.splice(i, 1); continue; }
                const c = q.hero ? hero : cast[q.crowd], sink = Math.max(0, q.t - 1) * 0.9;
                c.add(pose(q.x, -sink, -q.z, q.turn, q.hero ? q.s : q.s * BONE), frameOf(c.clips.die, q.t), 0);
            }
            hero.end();
            // Düşmanlar
            for (const f of run.foes) {
                const c = cast[f.kind === 'bomber' ? 'minion' : f.kind === 'shield' ? (f.guard > 0 ? 'shield' : 'brute') : f.kind], speed = FOES[f.kind].speed, far = f.z - z0;
                if (far > 34) continue;
                const rising = f.rise && run.time - f.born < 1.1, biting = far < run.r + 1.3, casting = f.cast && run.time - f.cast < 0.8 && c.clips.cast, walk = f.awake || f.rise;
                f.flash = Math.max(0, (f.flash || 0) - dt * 7);
                const s = BONE * SIZE[f.kind];
                f.gait ||= gaitOf({ minion: 'minion', bomber: 'minion', rogue: 'rogue', sorcerer: 'sorcerer', summoner: 'sorcerer' }[f.kind] || 'warrior', speed, s); f.move ||= new Motion();
                const clip2 = rising ? 'rise' : casting ? 'cast' : biting ? 'bite' : f.gait.clip;
                const cold = f.slow > 0, z = -f.z + (walk && !still ? extra * speed : 0), hot = f.burn > 0;
                blob(f.x, -z, s * 2);
                c.add(pose(f.x, 0, z, clampTurn((run.x - f.x) * 0.12), s), f.move.go(c.clips, clip2, rising ? 2 : casting || biting ? 1 : f.gait.rate * (f.slow > 0 ? 0.5 : 1), walk || biting || casting ? dt : 0).at(f.id * 0.31), f.flash * 0.75, cold ? 0.55 : 1, cold ? 0.85 : hot ? 0.75 : 1, cold ? 1.5 : hot ? 0.6 : 1);
                if (f.kind === 'bomber') { put(kegs, f.x, 0.88 + Math.sin(t * 9 + f.id) * 0.03, z, t * 0.6, 0.27); glow(f.x, 1.5, -z, 0.5 + Math.random() * 0.25, 0xFFB03A); }
                if (hot) glow(f.x, 0.6, -z, 0.9 + Math.random() * 0.2, 0xFF6A1E, 0.8);
                if (f.kind === 'elite') glow(f.x, 0.9, -z, 3.2, 0xFFC23A, 0.45);
                if (f.kind === 'summoner') glow(f.x, 0.8, -z, 1.9, 0x9A5BFF, 0.6);
                if (rising) glow(f.x, 0.15, -z, 1.2, HOT ? 0xFF6A1E : 0x8AFFB0, 0.55);
            }
            for (const c of Object.values(cast)) c.end();
            kegs.instanceMatrix.needsUpdate = true;

            // Mermiler
            const live = run.over || run.choice ? [] : run.shots, id = run.weapon, color = GLOW[id], up = 1 + Math.min(0.6, (run.boost - 1) * 0.25);
            for (const s of live) {
                const z = s.z + extra * run.gun.speed, big = s.big ? 1.6 : 1;
                if (id === 'bow') { put(arrows, s.x, 0.52, -z, 0, 0.62 * big * up, -Math.PI / 2); glow(s.x, 0.52, z - 0.15, 0.42 * big * up, s.big ? 0xFF5A3A : color, 0.75); }
                else if (id === 'axe') { put(axes, s.x, 0.55, -z, 0, 0.62 * big * up, -t * 17 + s.x); glow(s.x, 0.55, z, 0.75 * big, s.big ? 0xFF5A3A : color, 0.45); }
                else if (id === 'blade') { const grow = Math.min(1, (z - s.from) / 2.5) * big * up; if (waves.count < 30) { waves.setColorAt(waves.count, tint.set(s.big ? 0xFFB08A : color)); put(waves, s.x, 0.45, -(z - 0.7), 0, [0.9 * grow + 0.3, 1, 0.75 * grow + 0.25]); } glow(s.x, 0.45, z, 1.3 * grow, color, 0.35); }
                else if (id === 'ice') { shards.setColorAt(Math.min(39, shards.count), tint.set(0xD8F8FF)); put(shards, s.x, 0.55, -z, 0, big * up); glow(s.x, 0.55, z, 0.8 * big * up, color, 0.9); }
                else { orbs.setColorAt(Math.min(89, orbs.count), tint.set(id === 'fire' ? 0xFFE08A : 0xF0E0FF)); put(orbs, s.x, 0.55, -z, t * 5, 0.75 * big * up); glow(s.x, 0.55, z, (id === 'fire' ? 1.35 : 1) * big * up, color, 1.2); glow(s.x, 0.55, z - 0.35, 0.8 * big, color, 0.6); }
            }
            for (const o of run.orbs) { const z = o.z - (run.over ? 0 : extra * o.v), c = o.cold ? 0x6FD8FF : HOT ? 0xFF6A1E : 0xC04BFF; orbs.setColorAt(Math.min(89, orbs.count), tint.set(o.cold ? 0xE4FAFF : HOT ? 0xFFD9A0 : 0xF3CCFF)); put(orbs, o.x, 0.55, -z, t * 4, 1.05); glow(o.x, 0.55, z, 1.5 + Math.sin(t * 20) * 0.12, c, 1.3); glow(o.x, 0.05, z, 1.2, c, 0.35); }

            // Paralar
            for (const i of run.items) if (i.t === 'coins' && i.z < z0 + 34 && i.z + i.n > z0 - 3) for (let k = 0; k < i.n; k++) { if (i.mask >> k & 1) continue; put(coins, i.x, 0.42 + Math.sin(t * 4 + k) * 0.05, -(i.z + k * 0.9), t * 3 + k * 0.4, 1.35, Math.PI / 2); }

            // Kapılar, sandıklar, tuzaklar
            for (const [i, th] of things) {
                const far = i.z - z0, shown = far < 46 && far > -5;
                th.group.visible = shown; if (th.rail) th.rail.visible = shown;
                if (!shown) { if (far < -6) drop(i, th); continue; }
                if (i.t === 'gate') {
                    th.group.position.x = run.slideX(i);
                    th.boards.forEach(({ b: q, m }, k) => { paintGate(q, i.sides[k]); if (i.done) { m.material.opacity = Math.max(0, m.material.opacity - dt * (i.taken === k ? 5 : 2)); if (i.taken === k) m.scale.y += dt * 2; } });
                } else if (i.t === 'crate') {
                    if (i.done) { drop(i, th); continue; }
                    paintPlate(th.b, Math.max(1, Math.ceil(i.hp)), i.gift ? 'SİLAH' : `+${i.men}`, i.gift ? '#FFD84D' : '#8FE3FF');
                    th.pop = Math.max(0, (th.pop || 0) - dt * 8);
                    th.body.scale.setScalar((i.gift ? 1.05 : 0.72) * (1 + th.pop * 0.07)); th.body.rotation.z = th.pop * Math.sin(t * 50) * 0.04;
                    if (i.gift) glow(i.x, 0.8, i.z, 3.4 + Math.sin(t * 4) * 0.3, 0xFFC23A, 0.5);
                } else if (i.t === 'saw') { th.group.position.x = run.sawX(i); th.blade.rotation.z = t * 13; if (far < 12) glow(th.group.position.x + (Math.random() - 0.5) * 0.5, 0.06, i.z, 0.5, 0xFFB04A, 0.9); }
                else if (i.t === 'spikes') { const to = run.spikesUp(i) ? 0.42 : 0.03; th.spikes.scale.y += (to - th.spikes.scale.y) * Math.min(1, dt * 14); }
                else if (i.t === 'roll') { if (i.done) { drop(i, th); continue; } th.group.position.z = -i.z; th.spin.rotation.x = t * 6; }
                else if (i.t === 'altar') { th.veil.material.opacity = i.done ? Math.max(0, th.veil.material.opacity - dt) : 0.42 + Math.sin(t * 5) * 0.08; if (!i.done) for (let k = 0; k < 5; k++) glow(Math.sin(t * 1.4 + k * 1.3) * 2.6, 0.4 + (t * 0.7 + k * 0.37) % 1 * 2.4, i.z, 0.4, 0xC48AFF, 1); }
            }

            // Dev
            for (let k = 0; k < 3; k++) { const on = Boolean(e?.warn?.lanes.includes(k - 1)); lanes[k].visible = on; if (on) { lanes[k].position.z = -z0 - 5; lanes[k].material.map.offset.y = t * 1.6; lanes[k].material.opacity = 0.65 + 0.35 * Math.sin(t * 18); } }
            if (boss) {
                const c = boss.crowd, C = c.clips;
                c.begin();
                const show = run.over === 'won' ? boss.last : e || (level.boss && level.end - z0 < 46 ? { x: 0, z: level.end, act: 'idle', since: 0, hit: 0 } : null);
                if (show) {
                    if (e) boss.last = { x: e.x, z: e.z, act: 'die', since: 0, hit: 0 };
                    if (run.over === 'won') boss.fall += dt;
                    const a = show.act, s = show.since, frame = a === 'die' ? frameOf(C.die, boss.fall * 0.7) : a === 'charge' ? frameOf(C.charge || C.run, t * 1.4) : a === 'warn' ? frameOf(C.slam || C.long, Math.min(0.62, s * 0.55) * (C.slam ? 1 : 1.9)) : a === 'slam' && s < 0.6 ? frameOf(C.slam || C.long, C.slam ? 0.66 + s * 1.1 : 1.3 + s * 2) : a === 'cast' && s < 0.9 ? frameOf(C.cast || C.taunt, s) : a === 'call' && s < 1.4 ? frameOf(C.summon || C.taunt, s * (C.summon ? 2 : 0.75)) : a === 'taunt' && s < 1 ? frameOf(C.taunt, s) : frameOf(C.idle, t);
                    const size = 1.42 * (1 + (e?.rage ? 0.07 : 0)), flash = show.hit * 1.7;
                    c.add(pose(show.x, 0, -show.z, clampTurn((run.x - show.x) * 0.1), size), frame, flash, e?.rage ? 1.35 : 1, e?.rage ? 0.85 : 1, e?.rage ? 0.85 : 1);
                    glow(show.x, 1.6, show.z + 0.6, 6.5 + Math.sin(t * 3) * 0.4, ICE ? 0x4FC3FF : HOT ? 0xFF6A1E : level.tier === 'orta' ? 0x4BE08A : 0xE0483A, (e?.rage ? 0.6 : 0.32) * (run.over === 'won' ? Math.max(0, 1 - boss.fall) : 1));
                }
                c.end();
            }
            if (run.shield > 0 && !api.facing) glow(run.x, 0.5, z0, run.r * 2.9 + 1.4, 0x4FB6FF, 0.32 + Math.sin(t * 5) * 0.06);
            if (run.siege) for (const x of [-ROAD, ROAD]) for (let k = 0; k < 4; k++) glow(x, 0.3, z0 + k * 4, 1.6, 0xFF3B30, 0.45 + Math.sin(t * 7 + k) * 0.2);

            // Parçacıklar
            for (let i = bits.length - 1; i >= 0; i--) {
                const p = bits[i];
                p.life -= dt; p.vy -= 11 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.spin * dt;
                if (p.y < 0.08 && p.vy < 0) { p.y = 0.08; p.vy *= -0.4; p.vx *= 0.6; p.vz *= 0.6; p.spin *= 0.5; }
                if (p.life <= 0) { bits.splice(i, 1); continue; }
                const s = p.s * Math.min(1, p.life * 4), m = { bone: bones, skull: skulls, chip: chips, coin: coins }[p.kind];
                if (p.kind === 'chip') chips.setColorAt(Math.min(59, chips.count), tint.set(p.color));
                put(m, p.x, p.y, -p.z, p.a, s * ({ bone: 0.52, skull: 0.4, chip: 0.8, coin: 1.1 }[p.kind]), p.a * 1.3);
            }
            for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.life -= dt; if (p.life <= 0) { puffs.splice(i, 1); continue; } p.y += p.vy * dt; const k = 1 - p.life; face(smokes, p.x, p.y, p.z, p.s * (0.6 + k * 1.2) * Math.min(1, p.life * 2.5), p.color, 1); }
            for (let i = flares.length - 1; i >= 0; i--) { const p = flares[i]; p.life -= dt; if (p.life <= 0) { flares.splice(i, 1); continue; } const k = p.life / p.all; glow(p.x, p.y, p.z, p.s * (1.25 - k * 0.35), p.color, k * p.power); }
            for (let i = rings.length - 1; i >= 0; i--) { const p = rings[i]; p.life -= dt; if (p.life <= 0) { rings.splice(i, 1); continue; } const k = p.life / p.all; if (ring.count < 24) { ring.setColorAt(ring.count, tint.set(p.color).multiplyScalar(k)); put(ring, p.x, 0.06, -p.z, 0, p.r * (1.15 - k * k)); } }
            for (let i = bolts.length - 1; i >= 0; i--) {
                const p = bolts[i];
                p.life -= dt;
                if (p.life <= 0) { bolts.splice(i, 1); continue; }
                let [x, z] = p.a;
                for (let k = 1; k <= 4 && beams.count < 60; k++) { const q = k / 4, nx = p.a[0] + (p.b[0] - p.a[0]) * q + (k < 4 ? (Math.random() - 0.5) * 0.4 : 0), nz = p.a[1] + (p.b[1] - p.a[1]) * q + (k < 4 ? (Math.random() - 0.5) * 0.4 : 0), len = Math.hypot(nx - x, nz - z); beams.setColorAt(beams.count, tint.set(0xD9B8FF)); put(beams, (x + nx) / 2, 0.65, -(z + nz) / 2, Math.atan2(nx - x, -(nz - z)), [0.06, 0.06, len]); x = nx; z = nz; }
            }
            for (const m of [blobs, tufts, glows, smokes, ring, beams, arrows, axes, waves, orbs, shards, coins, bones, skulls, chips]) { m.visible = m.count > 0; if (m.count) { fresh(m.instanceMatrix, m.count * 16); if (m.instanceColor) fresh(m.instanceColor, m.count * 3); } }
            renderer.render(scene, camera);
        },
        /** Malzemeler oyun başlamadan derlenir; ilk patlamada takılma olmasın */
        warm() { renderer.compile(scene, camera); },
        pop(item) { const th = things.get(item); if (th) th.pop = 1; },
        dispose() {
            things.clear();
            hero?.dispose(); boss?.crowd.dispose(); Object.values(cast).forEach(c => c.dispose());
            sun.shadow.map?.dispose(); sun.dispose();
            for (const x of trash) x.dispose?.();
            renderer.renderLists.dispose();
            renderer.domElement.remove();
        }
    };
    let view = { w: 1, h: 1, back: 8 };
    const point = new T.Vector3(), clampTurn = (v) => Math.max(-0.6, Math.min(0.6, v));
    return api;
}
