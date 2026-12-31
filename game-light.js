// Üç boyutlu oyunların ortak ışığı ve malzemeleri: yansıma veren stüdyo ortamı, ahşap/asfalt/çim dokuları, yumuşak temas gölgesi.
// Dokular dosyadan değil tuvalden üretilir; sahne kapanınca çağıran taraf dispose eder.
import * as T from "./assets/vendor/three-lite.js";

const rooms = new WeakMap();     // çizici -> { ad: ortam dokusu }; aynı çizicide bir kez hesaplanır
/** Işık kutuları olan küçük bir oda; parlak yüzeylere gerçek stüdyo yansıması verir */
export function studio(renderer, scene, { name = 'day', intensity = 0.6, wall = 0x8C93A0, floor = 0x6E6258, lamps = [] } = {}) {
    const kept = rooms.get(renderer) || {};
    rooms.set(renderer, kept);
    if (!kept[name]) {
        const room = new T.Scene(), box = new T.BoxGeometry(1, 1, 1), used = [];
        const add = (color, power, pos, size, side) => { const m = new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: side ?? 0 }), b = new T.Mesh(box, m); b.position.set(...pos); b.scale.set(...size); used.push(m); room.add(b); };
        add(wall, 0.55, [0, 4, 0], [20, 12, 20], T.BackSide);
        add(floor, 0.5, [0, -1.9, 0], [19.8, 0.2, 19.8]);
        for (const [color, power, pos, size] of lamps.length ? lamps : [[0xFFF6E8, 9, [-3, 9.6, 3], [7, 0.2, 5]], [0xFFFFFF, 5, [-9.6, 4.5, 2], [0.2, 5, 6]], [0xDCEBFF, 3.2, [9.6, 4, -1], [0.2, 4, 7]], [0xFFF1DC, 3, [1, 5, 9.6], [6, 2.4, 0.2]]]) add(color, power, pos, size);
        const maker = new T.PMREMGenerator(renderer);
        kept[name] = maker.fromScene(room, 0.03).texture;
        maker.dispose(); box.dispose(); used.forEach(m => m.dispose());
    }
    scene.environment = kept[name];
    scene.environmentIntensity = intensity;
}

export function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function paint(w, h, draw, color = true) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    if (color) t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}
/** Damarlı ahşap; damarlar yatay uzanır */
export function woodTexture([base, light, dark], { w = 512, h = 256, seed = 11, rings = 46, knots = 2 } = {}) {
    const t = paint(w, h, (g) => {
        const rnd = seeded(seed);
        g.fillStyle = base; g.fillRect(0, 0, w, h);
        const eyes = Array.from({ length: knots }, () => [rnd() * w, rnd() * h, 7 + rnd() * 9]);
        for (let i = 0; i < rings * 3; i++) {
            const y0 = rnd() * h, amp = 2 + rnd() * 5, bend = rnd() * 6, fine = rnd() < 0.7;
            g.strokeStyle = rnd() < 0.45 ? light : dark; g.globalAlpha = fine ? 0.1 + rnd() * 0.16 : 0.2 + rnd() * 0.22; g.lineWidth = fine ? 0.6 + rnd() * 1.2 : 2 + rnd() * 4;
            g.beginPath();
            for (let x = 0; x <= w; x += 8) {
                let y = y0 + Math.sin(x / w * Math.PI * 2 + bend) * amp;
                for (const [ex, ey, r] of eyes) { const dx = (x - ex) / (r * 3.4), d = y - ey; y += Math.sign(d || 1) * r * Math.exp(-dx * dx) * Math.exp(-Math.abs(d) / (r * 2.4)); }
                g[x ? 'lineTo' : 'moveTo'](x, y);
            }
            g.stroke();
        }
        for (const [x, y, r] of eyes) for (let k = 3; k > 0; k--) { g.globalAlpha = 0.28; g.fillStyle = dark; g.beginPath(); g.ellipse(x, y, r * 0.42 * k, r * 0.2 * k, 0, 0, 7); g.fill(); }
        g.globalAlpha = 1;
    });
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
}
/** Uç uca eklenen ince taneli yüzey (asfalt, kum, duvar); bump için color: false */
export function grainTexture([base, light, dark], { size = 256, dots = 2600, seed = 5, r = 1.1, blots = 18, color = true } = {}) {
    const t = paint(size, size, (g) => {
        const rnd = seeded(seed), wrap = (x, y, q, f) => { for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) if (x + dx > -q && x + dx < size + q && y + dy > -q && y + dy < size + q) f(x + dx, y + dy); };
        g.fillStyle = base; g.fillRect(0, 0, size, size);
        for (let i = 0; i < blots; i++) { const x = rnd() * size, y = rnd() * size, q = size * (0.06 + rnd() * 0.14); wrap(x, y, q, (a, b) => { const s = g.createRadialGradient(a, b, 0, a, b, q); s.addColorStop(0, i % 2 ? light : dark); s.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.16; g.fillStyle = s; g.fillRect(a - q, b - q, q * 2, q * 2); }); }
        for (let i = 0; i < dots; i++) { const x = rnd() * size, y = rnd() * size, q = r * (0.4 + rnd()); g.globalAlpha = 0.14 + rnd() * 0.3; g.fillStyle = rnd() < 0.5 ? light : dark; wrap(x, y, q, (a, b) => { g.beginPath(); g.arc(a, b, q, 0, 7); g.fill(); }); }
        g.globalAlpha = 1;
    }, color);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
}
/** Nesnenin yere değdiği yerdeki yumuşak karartı: gölge haritasının veremediği temas hissi */
export function blobTexture(hard = 0.35) {
    return paint(64, 64, (g) => { const s = g.createRadialGradient(32, 32, 32 * hard * 0.4, 32, 32, 32); s.addColorStop(0, 'rgba(0,0,0,.95)'); s.addColorStop(0.45, 'rgba(0,0,0,.5)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(0, 0, 64, 64); });
}
export const blobMaterial = (opacity = 0.34) => new T.MeshBasicMaterial({ map: blobTexture(), transparent: true, opacity, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });

// ---------- Parçadan model ----------
/** Boyalı parçaları tek geometride birleştirir: her yapı tek çizimdir */
export class Kit {
    pos = []; nor = []; col = []; idx = [];
    add(geo, color, x = 0, y = 0, z = 0, { s = 1, r = [0, 0, 0] } = {}) {
        const m = new T.Object3D(), c = color === null ? null : new T.Color(color), base = this.pos.length / 3, v = new T.Vector3(), q = new T.Vector3();
        m.position.set(x, y, z); m.rotation.set(...r); if (typeof s === 'number') m.scale.setScalar(s); else m.scale.set(...s); m.updateMatrix();
        const p = geo.attributes.position, n = geo.attributes.normal, own = geo.attributes.color;
        for (let i = 0; i < p.count; i++) {
            v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(m.matrix);
            q.set(n.getX(i) / m.scale.x, n.getY(i) / m.scale.y, n.getZ(i) / m.scale.z).applyQuaternion(m.quaternion).normalize();
            this.pos.push(v.x, v.y, v.z); this.nor.push(q.x, q.y, q.z);
            if (c) this.col.push(c.r, c.g, c.b); else this.col.push(own.getX(i), own.getY(i), own.getZ(i));
        }
        if (geo.index) for (let i = 0; i < geo.index.count; i++) this.idx.push(base + geo.index.getX(i)); else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
        return this;
    }
    build() {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(this.nor), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(this.col), 3));
        g.setIndex(new T.BufferAttribute(new Uint32Array(this.idx), 1));
        return g;
    }
}
/** Kenarları keskin, köşeli görünüm */
export const flat = (g) => { const p = g.index ? g.toNonIndexed() : g; p.computeVertexNormals(); return p; };

const spread = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** Havadaki parçacıklar: polen, ateş böceği, kar, kıvılcım. add(x, y, z, boy, renk, güç) her kare çağrılır; dolaşan kutu merkezle birlikte kayar. */
export function weather(kind, add, t, cx, cz, { wide = 7, deep = 13, count = 34 } = {}) {
    const W = wide * 2, D = deep * 2, fold = (v, c, size) => c + ((v - c) % size + size * 1.5) % size - size / 2;
    for (let i = 0; i < count; i++) {
        const a = spread(i), b = spread(i + 71), c = spread(i + 137), sway = Math.sin(t * (0.5 + a) + i * 2.1);
        if (kind === 'snow') add(fold(a * W + sway * 0.5, cx, W), 5.5 - (t * (0.7 + b * 0.6) + c * 5.5) % 5.5, fold(b * D + t * 0.25, cz, D), 0.13 + c * 0.1, 0xFFFFFF, 0.8);
        else if (kind === 'ember') { const y = (t * (0.5 + b * 0.8) + c * 5) % 5; add(fold(a * W + sway * 0.4, cx, W), y, fold(b * D, cz, D), 0.17 * (1 - y / 6) + 0.04, i % 3 ? 0xFF7A1E : 0xFFC24A, 1.3 * (1 - y / 5)); }
        else if (kind === 'firefly') { if (i > 17) return; add(fold(a * W + sway * 1.2, cx, W), 0.7 + b * 1.6 + Math.sin(t * 1.3 + i) * 0.35, fold(b * D + Math.cos(t * 0.6 + i) * 0.9, cz, D), 0.3, 0xD8FF7A, Math.max(0, Math.sin(t * 1.7 + i * 1.9)) * 1.1); }
        else { if (i > 21) return; add(fold(a * W + t * 0.35 + sway * 0.4, cx, W), 0.5 + b * 2.4 + sway * 0.25, fold(b * D + sway * 0.3, cz, D), 0.1, 0xFFF3B0, 0.55); }
    }
}
/** Gökyüzü: renk geçişi, istenirse güneş ve yumuşak bulutlar */
export function skyTexture([top, low], { clouds = 0, tone = '255,255,255', sun = null, seed = 3 } = {}) {
    return paint(256, 512, (g, w, h) => {
        const rnd = seeded(seed), f = g.createLinearGradient(0, 0, 0, h);
        f.addColorStop(0, top); f.addColorStop(0.55, low); f.addColorStop(1, low);
        g.fillStyle = f; g.fillRect(0, 0, w, h);
        if (sun) { const s = g.createRadialGradient(sun[0] * w, sun[1] * h, 4, sun[0] * w, sun[1] * h, 90); s.addColorStop(0, sun[2]); s.addColorStop(0.16, sun[2]); s.addColorStop(0.2, `${sun[3]}`); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(0, 0, w, h); }
        for (let i = 0; i < clouds; i++) { const x = rnd() * w, y = h * (0.05 + rnd() * 0.3), size = 14 + rnd() * 20; for (let k = 0; k < 7; k++) { const a = x + (k - 3) * size * 0.55, b = y - Math.sin(k / 6 * Math.PI) * size * 0.6, r = size * (0.6 + rnd() * 0.5), s = g.createRadialGradient(a, b, 0, a, b, r); s.addColorStop(0, `rgba(${tone},.5)`); s.addColorStop(1, `rgba(${tone},0)`); g.fillStyle = s; g.fillRect(a - r, b - r, r * 2, r * 2); } }
    });
}
/** Bir tutam ot: yukarı bakan normaller sayesinde zeminle aynı ışığı alır */
export function tuftGeometry(blades = 6) {
    const g = new T.BufferGeometry(), pos = [], nor = [];
    for (let i = 0; i < blades; i++) { const a = i / blades * 6.283, r = 0.05 + spread(i) * 0.05, lean = 0.09 + spread(i + 9) * 0.1, h = 0.17 + spread(i + 4) * 0.14, x = Math.cos(a), z = Math.sin(a); const p = [x * r - z * 0.022, 0, z * r + x * 0.022], q = [x * r + z * 0.022, 0, z * r - x * 0.022], tip = [x * (r + lean), h, z * (r + lean)]; pos.push(...p, ...q, ...tip, ...q, ...p, ...tip); for (let k = 0; k < 6; k++) nor.push(0, 1, 0); }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(nor), 3));
    return g;
}
