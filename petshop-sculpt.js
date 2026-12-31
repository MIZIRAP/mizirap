// Pati Dükkânı'nın heykeltıraşı: yumuşak birleşen parçalardan (elips, konik kapsül) tek parça gövde çıkarır, kemiklerle oynatır.
// Hayvan ve insan ölçüleri petshop-pets.js dosyasındadır; hazır model inmez.
import * as T from "./assets/vendor/three-lite.js";

export const BONES = 19;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** Elips: merkez, yarıçaplar */
export const ball = (bone, x, y, z, rx, ry = rx, rz = rx, more) => ({ kind: 0, bone, a: [x, y, z], r: [rx, ry, rz], k: 0.05, ...more });
/** İki ucu farklı kalınlıkta kapsül */
export const limb = (bone, a, b, r1, r2 = r1, more) => ({ kind: 1, bone, a, b, r1, r2, k: 0.04, ...more });
/** Sağ ve sol eşi: bone sağın numarası, sol bir fazlası ya da step kadar sonrası */
export const pair = (p, step = 1) => [p, { ...p, bone: p.bone + step, a: [-p.a[0], p.a[1], p.a[2]], ...(p.b && { b: [-p.b[0], p.b[1], p.b[2]] }) }];

function far(p, x, y, z) {
    const s = p.flat;
    x -= p.a[0]; y -= p.a[1]; z -= p.a[2];
    if (s) { x /= s[0]; y /= s[1]; z /= s[2]; }
    let d;
    if (p.kind === 0) {
        const [a, b, c] = p.r, k0 = Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2), k1 = Math.sqrt((x / a / a) ** 2 + (y / b / b) ** 2 + (z / c / c) ** 2);
        d = k1 < 1e-6 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1;
    } else {
        const u = p.dir ||= [0, 1, 2].map(i => (p.b[i] - p.a[i]) / (s ? s[i] : 1)), l2 = u[0] * u[0] + u[1] * u[1] + u[2] * u[2], t = clamp((x * u[0] + y * u[1] + z * u[2]) / l2);
        d = Math.hypot(x - u[0] * t, y - u[1] * t, z - u[2] * t) - (p.r1 + (p.r2 - p.r1) * t);
    }
    return s ? d * Math.min(s[0], s[1], s[2]) : d;
}
const spread = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Yumuşak rastgele yüzey, -1..1 */
export function noise(x, y, z) {
    const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), e = (v) => v * v * (3 - 2 * v), u = e(x - a), v = e(y - b), w = e(z - c), mix = (p, q, t) => p + (q - p) * t;
    const row = (j, k) => mix(spread(a, b + j, c + k), spread(a + 1, b + j, c + k), u);
    return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w) * 2 - 1;
}
/** Parçaların yumuşak birleşimi */
function field(prims, fluff) {
    return (x, y, z) => {
        let d = 9;
        for (const p of prims) { const e = far(p, x, y, z), k = p.k, h = Math.max(0, k - Math.abs(d - e)) / k; d = Math.min(d, e) - h * h * k * 0.25; }
        return fluff && d < 0.1 ? d + noise(x * 17, y * 11, z * 17) * fluff : d;
    };
}

/** Parçalardan üçgen yüzey (surface nets). paint(p, n, bone) o noktanın rengini verir; extras gözler ve burun gibi hazır parçalardır. */
export function sculpt({ prims, paint, extras = [], cell = 0.028, fluff = 0 }) {
    const lo = [9, 9, 9], hi = [-9, -9, -9];
    for (const p of prims) for (const [c, r] of p.kind ? [[p.a, p.r1], [p.b, p.r2]] : [[p.a, Math.max(...p.r)]]) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c[i] - r - 0.05); hi[i] = Math.max(hi[i], c[i] + r + 0.05); }
    const size = lo.map((v, i) => Math.ceil((hi[i] - v) / cell) + 2), [X, Y, Z] = size, at = field(prims, fluff), grid = new Float32Array(X * Y * Z), B = 4, id = (i, j, k) => i + X * (j + Y * k);
    // Yüzeyden uzak bloklar tek değerle geçilir
    for (let k = 0; k < Z; k += B) for (let j = 0; j < Y; j += B) for (let i = 0; i < X; i += B) {
        const half = (B - 1) / 2, d = at(lo[0] + (i + half) * cell, lo[1] + (j + half) * cell, lo[2] + (k + half) * cell), skip = Math.abs(d) > cell * (B + 1.5);
        for (let c = k; c < Math.min(Z, k + B); c++) for (let b = j; b < Math.min(Y, j + B); b++) for (let a = i; a < Math.min(X, i + B); a++) grid[id(a, b, c)] = skip ? d : at(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell);
    }
    const pos = [], nor = [], col = [], bone = [], idx = [], seen = new Int32Array(X * Y * Z).fill(-1), tint = new T.Color();
    const push = (x, y, z, nx, ny, nz, c, b0, b1, w) => { pos.push(x, y, z); nor.push(nx, ny, nz); col.push(c.r, c.g, c.b); bone.push(b0, b1, w); };
    for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
        let n = 0, sx = 0, sy = 0, sz = 0;
        for (let e = 0; e < 12; e++) {
            // Küpün on iki kenarı: eksen ve başlangıç köşesi
            const ax = e >> 2, u = e & 1, v = e >> 1 & 1, o = ax === 0 ? [0, u, v] : ax === 1 ? [u, 0, v] : [u, v, 0], q = [...o]; q[ax] = 1;
            const a = grid[id(i + o[0], j + o[1], k + o[2])], b = grid[id(i + q[0], j + q[1], k + q[2])];
            if (a < 0 === b < 0) continue;
            const t = a / (a - b);
            sx += o[0] + (q[0] - o[0]) * t; sy += o[1] + (q[1] - o[1]) * t; sz += o[2] + (q[2] - o[2]) * t; n++;
        }
        if (!n) continue;
        const x = lo[0] + (i + sx / n) * cell, y = lo[1] + (j + sy / n) * cell, z = lo[2] + (k + sz / n) * cell, h = cell * 0.6;
        let nx = at(x + h, y, z) - at(x - h, y, z), ny = at(x, y + h, z) - at(x, y - h, z), nz = at(x, y, z + h) - at(x, y, z - h);
        const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        // En yakın iki kemik, yakınlıklarına göre karışır
        const near = new Map();
        let tag = 0, best = 9;
        for (const p of prims) { const d = far(p, x, y, z); if (d < best) { best = d; tag = p.tag || 0; } if (d < (near.get(p.bone) ?? 0.2)) near.set(p.bone, d); }
        const [[b0, d0] = [0, 0], [b1, d1] = [b0, 9]] = [...near].sort((p, q) => p[1] - q[1]), w = d1 > 8 ? 1 : 0.5 + 0.5 * clamp((d1 - d0) / 0.06);
        seen[id(i, j, k)] = pos.length / 3;
        push(x, y, z, nx, ny, nz, tint.set(paint([x, y, z], [nx, ny, nz], b0, tag)), b0, b1, w);
    }
    for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) {
        const a = grid[id(i, j, k)] < 0;
        for (let ax = 0; ax < 3; ax++) {
            const q = [i, j, k]; q[ax]++;
            if (a === grid[id(...q)] < 0) continue;
            const u = ax === 0 ? [0, 1, 0] : ax === 1 ? [0, 0, 1] : [1, 0, 0], v = ax === 0 ? [0, 0, 1] : ax === 1 ? [1, 0, 0] : [0, 1, 0], c = (s, t) => seen[id(i - u[0] * s - v[0] * t, j - u[1] * s - v[1] * t, k - u[2] * s - v[2] * t)];
            const p = [c(1, 1), c(0, 1), c(0, 0), c(1, 0)];
            if (p.includes(-1)) continue;
            if (a) idx.push(p[0], p[1], p[2], p[0], p[2], p[3]); else idx.push(p[0], p[2], p[1], p[0], p[3], p[2]);
        }
    }
    const soft = pos.length / 3;
    // Gözler, burun, tasma: { geo, bone, at, s, r, color }
    const o = new T.Object3D(), v = new T.Vector3();
    for (const e of extras) {
        o.position.set(...e.at); o.rotation.set(...(e.r || [0, 0, 0])); if (Array.isArray(e.s)) o.scale.set(...e.s); else o.scale.setScalar(e.s || 1); o.updateMatrix();
        const p = e.geo.attributes.position, n = e.geo.attributes.normal, base = pos.length / 3; tint.set(e.color);
        for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(o.matrix); const { x, y, z } = v; v.set(n.getX(i) / o.scale.x, n.getY(i) / o.scale.y, n.getZ(i) / o.scale.z).normalize().applyQuaternion(o.quaternion); push(x, y, z, v.x, v.y, v.z, tint, e.bone, e.bone, 2); }
        for (let i = 0; i < e.geo.index.count; i++) idx.push(base + e.geo.index.getX(i));
    }
    const g = new T.BufferGeometry();
    for (const [name, list] of [['position', pos], ['normal', nor], ['color', col], ['aBone', bone]]) g.setAttribute(name, new T.BufferAttribute(new Float32Array(list), 3));
    g.setIndex(new T.BufferAttribute(new Uint32Array(idx), 1));
    g.userData = { soft, height: hi[1] };
    return g;
}

// ---------- Kemikle oynayan gövde ----------
// aBone: iki kemik ve ilkinin payı; pay 2 ise parça parlak ve sert (göz, burun). aCare: çamur, köpük, ıslaklık, uzamış ve dolaşmış tüy
const HEAD = `attribute vec3 aBone; attribute vec4 aCare; uniform mat4 uBones[${BONES}]; uniform float uWool; varying vec4 vCare; varying vec3 vRest; varying float vHard;
float bump3(vec3 p) { return sin(p.x * 61. + sin(p.y * 47.) * 1.7) * sin(p.y * 53. + sin(p.z * 59.) * 1.6) * sin(p.z * 57. + 1.3); }`;
const POSE = 'mat4 pose = uBones[int(aBone.x)]; if (aBone.z < 1.) pose = pose * aBone.z + uBones[int(aBone.y)] * (1. - aBone.z); float foamy = aCare.y * (.75 + .5 * bump3(position * .72)); float tuft = aCare.w * mix(.35 + .65 * pow(abs(bump3(position * .62 + .3)), .55), .72 + .28 * abs(bump3(position * .5 + .7)), uWool); vec3 grown = position + (normal * (foamy * .05 - aCare.z * .006 + tuft * mix(.062, .125, uWool)) - vec3(0., tuft * .026, 0.) * (1. - uWool)) * step(aBone.z, 1.5);';
// Tüy katmanı: gövde, dışa doğru büyüyen ince kabuklar halinde yeniden çizilir; her kabukta yalnızca kılların kesiti kalır
const SHELL_HEAD = 'uniform float uLayers, uHair; uniform vec4 uFace; varying float vShell, vLong;';
const SHELL_POSE = `vShell = 1. - float(gl_InstanceID) / uLayers;
vec3 toFace = (position - uFace.xyz) * vec3(.8, 1., 1.); vLong = clamp((length(toFace) / uFace.w - .8) / .5, 0., 1.) * smoothstep(.02, .1, position.y) * (1. - aCare.z * .7) * (1. - smoothstep(.1, .4, aCare.y)) * (1. - step(1.5, aBone.z));
float reach = uHair * vLong * (1. + aCare.w * .7) * vShell; grown += normal * reach - vec3(0., reach * vShell * .55, 0.);`;
const SHELL_CUT = `if (vLong < .04) discard;
vec3 hq = vRest * 185. + n3(vRest * 30.) * 1.6, hc = floor(hq), hf = fract(hq) - .5; float tall = .45 + .55 * h3(hc + 3.7);
if (vShell > tall * (1. - dot(hf, hf) * 1.5)) discard;`;
function skin(material, uniforms, depth, shell = false) {
    material.onBeforeCompile = (s) => {
        s.uniforms.uBones = uniforms.bones; s.uniforms.uFur = uniforms.fur; s.uniforms.uWool = uniforms.wool;
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}${shell ? SHELL_HEAD : ''}`);
        if (shell) { s.uniforms.uLayers = uniforms.layers; s.uniforms.uHair = uniforms.hair; s.uniforms.uFace = uniforms.face; }
        if (depth) { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `${POSE} vec3 transformed = (pose * vec4(grown, 1.)).xyz;`); return; }
        s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `${POSE} ${shell ? SHELL_POSE : ''} vec3 objectNormal = normalize(mat3(pose) * normal + vec3(bump3(position), bump3(position.yzx), bump3(position.zxy)) * (foamy * .55 + aCare.w * .75)); vCare = aCare; vRest = position; vHard = step(1.5, aBone.z);`)
            .replace('#include <begin_vertex>', 'vec3 transformed = (pose * vec4(grown, 1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vCare; varying vec3 vRest; varying float vHard; uniform float uFur, uWool; ${shell ? 'varying float vShell, vLong;' : ''}
float h3(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
            .replace('#include <color_fragment>', `#include <color_fragment>
${shell ? SHELL_CUT : ''}
float soft = 1. - vHard; vec3 rp = vRest;
// İnce tüy çizgileri, çamur lekesi, ıslak koyuluk, köpük
float strand = n3(rp * vec3(150., 34., 60.)) * .6 + n3(rp * vec3(60., 40., 150.)) * .4;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .87, .74) * (.82 + .18 * n3(rp * 38.)), uWool * smoothstep(.06, .3, vCare.w) * soft);
diffuseColor.rgb *= 1. + (strand - .5) * (uFur + vCare.w * .75) * soft; diffuseColor.rgb *= 1. - vCare.w * .2 * n3(rp * 24.) * soft;
float grime = clamp(vCare.x * 1.7 * smoothstep(.25, .62, n3(rp * 13.) * .7 + n3(rp * 31.) * .3 + vCare.x * .18), 0., 1.) * soft;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .075, .035) * (.8 + strand * .5), grime * .9);
diffuseColor.rgb *= 1. - vCare.z * .34 * soft;
float foam = smoothstep(.12, .5, vCare.y * (.7 + n3(rp * 42.) * .6)) * soft;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .97, 1.) * (.86 + .14 * n3(rp * 75.)), foam);${shell ? 'diffuseColor.rgb *= mix(.74, 1.1, vShell) * (.9 + .2 * h3(hc));' : ''}`)
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, .36, vCare.z * (1. - foam)), .12, vHard);')
            .replace('#include <opaque_fragment>', `float edge = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 3.); outgoingLight += diffuseColor.rgb * edge * .55 * soft * (1. - vCare.z * .6);\n#include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => depth ? 'pet-depth' : shell ? 'pet-shell' : 'pet-skin';
    return material;
}

const MAT = new T.Matrix4(), OUT = new T.Matrix4(), TURN = new T.Object3D();
/** Tek çizimlik, kemikli gövde. joints[i] = [x, y, z, anne kemik]; pose(i, rx, ry, rz) çağrılarıyla döndürülür. */
export class Rig {
    constructor(scene, geometry, joints, { fur = 0.32, scale = 1, care = false, wool = 0 } = {}) {
        const g = new T.BufferGeometry(), n = geometry.attributes.position.count;
        for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]);
        g.setIndex(geometry.index);
        this.care = new T.BufferAttribute(new Uint8Array(n * 4), 4, true);
        if (care) this.care.setUsage(T.DynamicDrawUsage);
        g.setAttribute('aCare', this.care);
        this.joints = joints; this.soft = geometry.userData.soft; this.height = geometry.userData.height;
        this.turns = joints.map(() => [0, 0, 0, 0, 0, 0, 1]);
        this.bones = Array.from({ length: BONES }, () => new T.Matrix4());
        const uniforms = { bones: { value: this.bones }, fur: { value: fur }, wool: { value: wool } };
        this.mesh = new T.Mesh(g, skin(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), uniforms, false));
        this.mesh.customDepthMaterial = skin(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), uniforms, true);
        this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.scale.setScalar(scale);
        scene.add(this.mesh); this.uniforms = uniforms; this.shells = null;
    }
    /** Yakın çekimde tüy katmanı. layers 0 ise gizler; face: yüzün merkezi ve ölçüsü, orada tüy kısadır */
    coat(layers, hair, face) {
        if (!layers) { if (this.shells) this.shells.visible = false; return; }
        if (!this.shells) {
            Object.assign(this.uniforms, { layers: { value: layers }, hair: { value: hair }, face: { value: face } });
            const m = this.shells = new T.InstancedMesh(this.mesh.geometry, skin(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), this.uniforms, false, true), 16), one = new T.Matrix4();
            for (let i = 0; i < 16; i++) m.setMatrixAt(i, one);
            m.frustumCulled = false; m.receiveShadow = true; this.mesh.add(m);
        }
        this.uniforms.layers.value = this.shells.count = Math.min(16, layers); this.shells.visible = true;
    }
    /** Dönüş (radyan), kayma ve büyüklük; verilmeyenler sıfırlanır */
    set(i, rx = 0, ry = 0, rz = 0, x = 0, y = 0, z = 0, s = 1) { const t = this.turns[i]; t[0] = rx; t[1] = ry; t[2] = rz; t[3] = x; t[4] = y; t[5] = z; t[6] = s; }
    /** Önceki pozdan yumuşak geçiş: her değer hedefe yaklaşır */
    ease(i, k, rx = 0, ry = 0, rz = 0, x = 0, y = 0, z = 0, s = 1) { const t = this.turns[i], w = [rx, ry, rz, x, y, z, s]; for (let n = 0; n < 7; n++) t[n] += (w[n] - t[n]) * k; }
    apply() {
        for (let i = 0; i < this.joints.length; i++) {
            const [x, y, z, up] = this.joints[i], t = this.turns[i];
            TURN.position.set(x + t[3], y + t[4], z + t[5]); TURN.rotation.set(t[0], t[1], t[2]); TURN.scale.setScalar(Math.max(0.001, t[6])); TURN.updateMatrix();
            OUT.multiplyMatrices(TURN.matrix, MAT.makeTranslation(-x, -y, -z));
            if (up >= 0) this.bones[i].multiplyMatrices(this.bones[up], OUT); else this.bones[i].copy(OUT);
        }
    }
    /** Bütün gövdenin bakım durumu (0..1): çamur, köpük, ıslaklık, uzamış tüy. face: yüzü açık bırakan pay */
    fill(mud, foam, wet, shag = 0, face = null) { const a = this.care.array; for (let i = 0; i < a.length; i += 4) { a[i] = mud * 255; a[i + 1] = foam * 255; a[i + 2] = wet * 255; a[i + 3] = shag * 255 * (face ? face[i >> 2] : 1); } this.care.needsUpdate = true; }
    dispose() { if (this.shells) { this.shells.material.dispose(); this.shells.dispose(); } this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.customDepthMaterial.dispose(); }
}
