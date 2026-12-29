// Takım Koşusu modellerini tek dosyada toplar: assets/squad/models.bin
// Kaynak: KayKit paketleri (Kay Lousberg, CC0), https://github.com/KayKit-Game-Assets
// Çalıştırma: paketleri bir klasöre indir, geçici bir klasörde "npm i @gltf-transform/core @gltf-transform/extensions meshoptimizer pngjs" kur,
//   node pack.mjs <paketlerin klasörü> <çıktı.bin>
// Karakterler: ağ sadeleştirilir, dokudaki renk köşeye yazılır, her klip 15 karede bir kemik matrisi olarak saklanır.
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { PNG } from 'pngjs';

const [ROOT, OUT] = process.argv.slice(2);
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const FPS = 15;
const files = new Map();
const scan = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.name === '.git') continue; const p = join(d, e.name); if (e.isDirectory()) scan(p); else if (/\.gl(b|tf)$/.test(e.name) && !files.has(e.name.replace(/\.gl.*/, '')) ) files.set(e.name.replace(/\.gl.*/, ''), p); } };
for (const d of readdirSync(ROOT).sort()) scan(join(ROOT, d));

// ---------- Matris ----------
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const compose = (t, q, s) => {
    const [x, y, z, w] = q, x2 = x + x, y2 = y + y, z2 = z + z;
    return [(1 - (y * y2 + z * z2)) * s[0], (x * y2 + w * z2) * s[0], (x * z2 - w * y2) * s[0], 0, (x * y2 - w * z2) * s[1], (1 - (x * x2 + z * z2)) * s[1], (y * z2 + w * x2) * s[1], 0, (x * z2 + w * y2) * s[2], (y * z2 - w * x2) * s[2], (1 - (x * x2 + y * y2)) * s[2], 0, ...t, 1];
};
function invert(m) {
    const a = m.slice(0, 3), b = m.slice(4, 7), c = m.slice(8, 11), t = m.slice(12, 15), cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const r0 = cross(b, c), r1 = cross(c, a), r2 = cross(a, b), det = a[0] * r0[0] + a[1] * r0[1] + a[2] * r0[2], d = (r) => r.map(v => v / det), R = [d(r0), d(r1), d(r2)], dot = (r) => -(r[0] * t[0] + r[1] * t[1] + r[2] * t[2]);
    return [R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, dot(R[0]), dot(R[1]), dot(R[2]), 1];
}
const point = (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);
const direction = (m, p) => { const v = [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2]), l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const slerp = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d = Math.abs(d); let k0 = 1 - t, k1 = t; if (d < 0.9995) { const h = Math.acos(d), q = Math.sin(h); k0 = Math.sin((1 - t) * h) / q; k1 = Math.sin(t * h) / q; } const o = a.map((v, i) => v * k0 + b[i] * k1 * s), l = Math.hypot(...o); return o.map(v => v / l); };

// ---------- Ağ ----------
const images = new Map();
function pixels(tex) { const im = tex.getImage(); if (!images.has(tex)) images.set(tex, PNG.sync.read(Buffer.from(im))); return images.get(tex); }
const linear = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
function readMesh(mesh, place, bind) {
    const out = [];
    for (const p of mesh.listPrimitives()) {
        const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), uv = p.getAttribute('TEXCOORD_0'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), mat = p.getMaterial(), tex = mat?.getBaseColorTexture(), base = mat?.getBaseColorFactor() || [1, 1, 1, 1], img = tex && pixels(tex), glow = mat?.getEmissiveFactor().some(v => v > 0);
        const idx = p.getIndices(), count = idx ? idx.getCount() : pos.getCount();
        for (let i = 0; i < count; i++) {
            const k = idx ? idx.getScalar(i) : i, v = { p: point(place, pos.getElement(k, [])), n: direction(place, nor.getElement(k, [])), c: base.slice(0, 3), g: glow ? 1 : 0, b: bind ?? [0, 0, 1] };
            if (img && uv) { const [u, w] = uv.getElement(k, []), x = Math.min(img.width - 1, Math.max(0, Math.floor((u % 1 + 1) % 1 * img.width))), y = Math.min(img.height - 1, Math.max(0, Math.floor((w % 1 + 1) % 1 * img.height))), o = (y * img.width + x) * 4; v.c = [0, 1, 2].map(j => linear(img.data[o + j]) * base[j]); }
            if (J && bind === undefined) { const j = J.getElement(k, []), w = W.getElement(k, []), top = [0, 1, 2, 3].sort((a, b) => w[b] - w[a]), sum = w[top[0]] + w[top[1]] || 1; v.b = [j[top[0]], w[top[1]] > 0.02 ? j[top[1]] : j[top[0]], w[top[0]] / sum]; }
            out.push(v);
        }
    }
    return out;
}
/** Üçgen köşelerini kaynaştırır, istenen üçgen sayısına indirir */
function finish(verts, target) {
    const seen = new Map(), list = [], index = [];
    for (const v of verts) {
        const key = [...v.p.map(x => Math.round(x * 5000)), ...v.n.map(x => Math.round(x * 40)), ...v.c.map(x => Math.round(x * 60)), v.b[0]].join();
        if (!seen.has(key)) { seen.set(key, list.length); list.push(v); }
        index.push(seen.get(key));
    }
    let idx = new Uint32Array(index);
    if (target && idx.length / 3 > target) {
        const pos = new Float32Array(list.flatMap(v => v.p)), attr = new Float32Array(list.flatMap(v => [...v.n, ...v.c.map(Math.sqrt)]));
        idx = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attr, 6, [0.25, 0.25, 0.25, 0.9, 0.9, 0.9], null, target * 3, 1, ['Permissive'])[0];
    }
    const map = new Map(), kept = [], out = [];
    for (const i of idx) { if (!map.has(i)) { map.set(i, kept.length); kept.push(list[i]); } out.push(map.get(i)); }
    return { verts: kept, index: out };
}

// ---------- Yazma ----------
const chunks = []; let size = 0;
const put = (array) => { const b = Buffer.from(array.buffer, array.byteOffset, array.byteLength), at = size; chunks.push(b); size += b.length; const pad = (4 - size % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); size += pad; } return [at, array.length]; };
function writeMesh({ verts, index }, skinned, colorful = (c) => c) {
    const lo = [0, 1, 2].map(k => Math.min(...verts.map(v => v.p[k]))), hi = [0, 1, 2].map(k => Math.max(...verts.map(v => v.p[k]))), mid = lo.map((v, k) => (v + hi[k]) / 2), ext = Math.max(...lo.map((v, k) => (hi[k] - v) / 2), 0.001);
    return {
        n: verts.length, tri: index.length / 3, mid: mid.map(v => +v.toFixed(5)), ext: +ext.toFixed(5), top: +hi[1].toFixed(3),
        pos: put(new Int16Array(verts.flatMap(v => [...v.p.map((x, k) => Math.round((x - mid[k]) / ext * 32767)), 0]))), nor: put(new Int8Array(verts.flatMap(v => [...v.n.map(x => Math.round(x * 127)), 0]))),
        col: put(new Uint8Array(verts.flatMap(v => [...colorful(v.c).map(x => Math.round(Math.sqrt(Math.min(1, x)) * 255)), v.g * 255]))), ...(skinned && { bone: put(new Uint8Array(verts.flatMap(v => [v.b[0], v.b[1], Math.round(v.b[2] * 255), 0]))) }), index: put(new Uint16Array(index))
    };
}

// ---------- Karakterler ----------
const LOWER = /^(root|hips|upperleg|lowerleg|foot|toes)/;
const isUpper = (n) => !LOWER.test(n);
async function character(file, { parts, extra = [], tris, clips, name }) {
    const doc = await io.read(files.get(file)), root = doc.getRoot(), nodes = root.listNodes(), skin = root.listSkins()[0], joints = skin.listJoints();
    const used = joints.map((j, i) => i).filter(i => !/IK|control/.test(joints[i].getName())), slot = new Map(used.map((j, i) => [j, i]));
    const ibm = joints.map((_, i) => skin.getInverseBindMatrices().getElement(i, []));
    const jointOf = (node) => { for (let n = node.getParentNode(), m = node.getMatrix(); n; n = n.getParentNode()) { const j = joints.indexOf(n); if (j >= 0) return [j, m]; m = mul(n.getMatrix(), m); } return null; };
    const collect = (list) => list.flatMap(n => {
        if (n.getSkin()) return readMesh(n.getMesh(), n.getWorldMatrix(), undefined).map(v => ({ ...v, b: [slot.get(v.b[0]) ?? 0, slot.get(v.b[1]) ?? 0, v.b[2]] }));
        const [j, local] = jointOf(n), s = slot.get(j);
        return readMesh(n.getMesh(), mul(invert(ibm[j]), local), [s, s, 1]);
    });
    const body = nodes.filter(n => n.getMesh() && (n.getSkin() || parts.test(n.getName())));
    const out = { bones: used.length, clips: {}, meshes: {} };
    // Zıplayan ayrıntılar (diş, göz) küçük kalsın diye gözler ayrı sadeleşmez
    const all = collect(body), solid = all.filter(v => !v.g), glow = all.filter(v => v.g);
    for (const [key, t] of Object.entries(tris)) {
        const a = finish(solid, t), b = finish(glow, 0), base = a.verts.length;
        out.meshes[key] = writeMesh({ verts: [...a.verts, ...b.verts], index: [...a.index, ...b.index.map(i => i + base)] }, true);
    }
    for (const [key, node, t, src] of extra) {
        const n = nodes.find(x => x.getName() === node);
        let v;
        if (n) v = collect([n]);
        else {
            // Ayrı dosyadaki silah ele takılır
            const d2 = await io.read(files.get(node)), hand = joints.findIndex(j => j.getName() === (src || 'handslot.r')), s = slot.get(hand);
            v = d2.getRoot().listNodes().filter(x => x.getMesh()).flatMap(x => readMesh(x.getMesh(), mul(invert(ibm[hand]), x.getWorldMatrix()), [s, s, 1]));
        }
        out.meshes[key] = writeMesh(finish(v, t), true);
    }
    // Klipler
    const anims = new Map(root.listAnimations().map(a => [a.getName(), a])), frames = [];
    const reader = (clip) => {
        const a = anims.get(clip), tracks = new Map(); let end = 0;
        if (!a) throw new Error(`${file}: ${clip} yok`);
        for (const c of a.listChannels()) { const s = c.getSampler(), t = s.getInput().getArray(), k = c.getTargetNode(); end = Math.max(end, t.at(-1)); if (!tracks.has(k)) tracks.set(k, {}); tracks.get(k)[c.getTargetPath()] = { t, v: s.getOutput(), step: s.getInterpolation() === 'STEP' }; }
        const get = (tr, time, rot) => { if (!tr) return null; let i = 0; while (i < tr.t.length - 2 && tr.t[i + 1] <= time) i++; const a0 = tr.v.getElement(i, []); if (tr.t.length < 2 || time <= tr.t[0]) return tr.v.getElement(0, []); const b0 = tr.v.getElement(i + 1, []), f = tr.step ? 0 : Math.min(1, Math.max(0, (time - tr.t[i]) / (tr.t[i + 1] - tr.t[i]))); return rot ? slerp(a0, b0, f) : a0.map((v, k) => v + (b0[k] - v) * f); };
        return { end, local: (n, time) => { const tr = tracks.get(n) || {}; return compose(get(tr.translation, time) || n.getTranslation(), get(tr.rotation, time, true) || n.getRotation(), get(tr.scale, time) || n.getScale()); } };
    };
    for (const [key, def] of Object.entries(clips)) {
        // def: 'Klip' ya da { low, up, cycles, from, to, speed, once }
        const d = typeof def === 'string' ? { low: def } : def, low = reader(d.low), up = d.up ? reader(d.up) : low, from = d.from || 0, to = d.to ?? low.end, time = (to - from) * (d.cycles || 1) / (d.speed || 1), count = Math.max(2, Math.round(time * FPS)), start = frames.length;
        for (let f = 0; f <= count; f++) {
            const q = f / count, tl = from + (q * (d.cycles || 1) % 1 || (f && d.once ? 1 : 0)) * (to - from), tu = d.up ? ((q * (d.beats || 1)) % 1) * up.end : tl, world = new Map();
            const at = (n) => { if (!n) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; if (!world.has(n)) { const src = d.up && isUpper(n.getName()) ? up.local(n, tu) : low.local(n, tl); world.set(n, mul(at(n.getParentNode()), src)); } return world.get(n); };
            frames.push(used.flatMap(j => { const m = mul(at(joints[j]), ibm[j]); return [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14]]; }));
        }
        out.clips[key] = [start, count, +time.toFixed(3), d.once ? 1 : 0];
    }
    out.frames = frames.length;
    out.anim = put(new Int16Array(frames.flat().map(v => Math.round(Math.max(-3.99, Math.min(3.99, v)) * 8191))));
    console.log(name, out.bones, 'kemik', out.frames, 'kare', Object.entries(out.meshes).map(([k, m]) => `${k}:${m.tri}`).join(' '));
    return out;
}
async function prop(file, tris, opt = {}) {
    if (!files.has(file)) throw new Error('model yok: ' + file);
    const doc = await io.read(files.get(file)), v = doc.getRoot().listNodes().filter(n => n.getMesh()).flatMap(n => readMesh(n.getMesh(), n.getWorldMatrix(), [0, 0, 1]));
    const f = finish(v, tris), m = writeMesh(f, false, opt.color);
    console.log('  ', file, f.index.length / 3);
    return m;
}

const { CHARACTERS, PROPS } = await import('./list.mjs');
const head = { fps: FPS, characters: {}, props: {} };
for (const [name, c] of Object.entries(CHARACTERS)) head.characters[name] = await character(c.file, { ...c, name });
for (const [name, [file, tris]] of Object.entries(PROPS)) head.props[name] = await prop(file, tris);
const json = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - json.length % 4) % 4, 32), len = Buffer.alloc(4);
len.writeUInt32LE(json.length + pad.length);
writeFileSync(OUT, Buffer.concat([len, json, pad, ...chunks]));
console.log('toplam', Math.round((4 + json.length + size) / 1024), 'KB');
