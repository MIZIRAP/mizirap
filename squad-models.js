// Takım Koşusu'nun modelleri: assets/squad/models.bin dosyasını açar, kemik animasyonunu ekran kartında oynatan çoklu çizim nesneleri verir.
// Modeller KayKit (Kay Lousberg, CC0). Dosyayı scripts/squad/pack.mjs üretir.
import * as T from "./assets/vendor/three-lite.js";

const URL_BIN = new URL('./assets/squad/models.bin?v=1', import.meta.url).href;
let pack = null, loading = null;

export function loadModels() {
    loading ||= fetch(URL_BIN).then(r => { if (!r.ok) throw new Error(`modeller ${r.status}`); return r.arrayBuffer(); }).then(open).catch(err => { loading = null; throw err; });
    return loading;
}
function open(buffer) {
    const length = new DataView(buffer).getUint32(0, true), base = 4 + length, head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
    const view = (Kind, [at, n]) => new Kind(buffer, base + at, n);
    const geometry = (m) => {
        const g = new T.BufferGeometry(), pos = view(Int16Array, m.pos), real = new Float32Array(m.n * 3), col = view(Uint8Array, m.col), color = new Float32Array(m.n * 3), glow = new Float32Array(m.n);
        for (let i = 0; i < m.n; i++) {
            for (let k = 0; k < 3; k++) { real[i * 3 + k] = pos[i * 4 + k] / 32767 * m.ext + m.mid[k]; color[i * 3 + k] = (col[i * 4 + k] / 255) ** 2; }
            glow[i] = col[i * 4 + 3] / 255;
        }
        g.setAttribute('position', new T.BufferAttribute(real, 3));
        g.setAttribute('normal', new T.BufferAttribute(view(Int8Array, m.nor), 4, true));
        g.setAttribute('color', new T.BufferAttribute(color, 3));
        g.setAttribute('aGlow', new T.BufferAttribute(glow, 1));
        if (m.bone) g.setAttribute('aBone', new T.BufferAttribute(view(Uint8Array, m.bone), 4));
        g.setIndex(new T.BufferAttribute(view(Uint16Array, m.index), 1));
        g.userData.top = m.top;
        return g;
    };
    const characters = {}, props = {};
    for (const [name, c] of Object.entries(head.characters)) {
        const raw = view(Int16Array, c.anim), map = new T.DataTexture(Float32Array.from(raw, v => v / 8191), c.bones * 3, c.frames, T.RGBAFormat, T.FloatType);
        map.needsUpdate = true;
        characters[name] = { clips: c.clips, map, meshes: Object.fromEntries(Object.entries(c.meshes).map(([k, m]) => [k, geometry(m)])) };
    }
    for (const [name, m] of Object.entries(head.props)) props[name] = geometry(m);
    return pack = { characters, props, fps: head.fps };
}
export const models = () => pack;

/** Klibin t. saniyesindeki kare; bir kez oynayanlar son karede durur */
export function frameOf(clip, t) {
    const [start, count, time, once] = clip, q = t / time;
    return start + (once ? Math.min(0.9999, Math.max(0, q)) : q - Math.floor(q)) * count;
}

/** Dizinin yalnızca kullanılan başını ekran kartına yollar */
export function fresh(attribute, size) { attribute.clearUpdateRanges(); attribute.addUpdateRange(0, size); attribute.needsUpdate = true; }

// Ayağın yere bastığı andaki geri gidiş hızı (model birimi/sn, klipten ölçüldü): klip bu hızla çalınca ayak kaymaz
const STRIDE = { ranger: { run: 4.36 }, barbarian: { run: 4.35 }, knight: { run: 4.17 }, mage: { run: 4.38 }, minion: { walk: 0.6, run: 4.06 }, sorcerer: { walk: 0.6, run: 4.07 }, rogue: { walk: 0.65, run: 3.47 }, warrior: { walk: 0.65, run: 3.48 } };
/** Gerçek hıza uyan klip ve çalma hızı. Yürüyüş çok hızlanacaksa koşuya geçilir. */
export function gaitOf(name, speed, size) {
    const s = STRIDE[name.split('~')[0]], walk = s.walk ? speed / (s.walk * size) : Infinity;
    return walk < 2.1 ? { clip: 'walk', rate: walk } : { clip: 'run', rate: speed / (s.run * size) };
}
const LOOPS = new Set(['walk', 'run']);
/** Bir karakterin hareketi: klip değişince poz atlamaz, eskisi sönerken yenisi belirir; hız değişince adım yerinden devam eder */
export class Motion {
    name = null; time = 0; old = null; oldTime = 0; left = 0; span = 1; out = { a: 0, b: 0, mix: 0 };
    go(clips, name, rate, dt, fade = 0.16) {
        const clip = clips[name];
        if (this.name !== name) {
            const was = this.name && clips[this.name];
            // Geçiş yarıdayken yeniden değişirse görünürde ağır basan pozdan başlanır
            if (was) { if (this.left / this.span < 0.5 || !this.old) { this.old = this.name; this.oldTime = this.time; } this.span = this.left = fade; }
            // Yürüyüşle koşu aynı ayaktan sürer
            this.time = was && LOOPS.has(name) && LOOPS.has(this.name) ? this.time / was[2] % 1 * clip[2] : 0;
            this.name = name;
        }
        this.time += dt * rate; this.oldTime += dt;
        this.left = Math.max(0, this.left - dt);
        this.clip = clip; this.last = this.old && clips[this.old];
        return this;
    }
    /** offset: kalabalıkta herkes aynı adımı atmasın diye saniye kaydırma */
    at(offset = 0) {
        const o = this.out, k = this.left / this.span;
        o.a = frameOf(this.clip, this.time + (this.clip[3] ? 0 : offset));
        o.mix = this.last && k > 0 ? k * k * (3 - 2 * k) : 0;
        if (o.mix) o.b = frameOf(this.last, this.oldTime + (this.last[3] ? 0 : offset));
        return o;
    }
}

// Kemik matrisi köşe gölgelendiricisinde dokudan okunur; iki kare arası yumuşatılır
const HEAD = `
attribute vec4 aBone; attribute vec4 iAnim; attribute vec3 iTint; attribute float aGlow;
uniform sampler2D uBones; varying float vFlash; varying float vGlow; varying vec3 vTint;
mat4 boneAt(float b, float f) { int x = int(b) * 3, y = int(f); vec4 a = texelFetch(uBones, ivec2(x, y), 0), c = texelFetch(uBones, ivec2(x + 1, y), 0), d = texelFetch(uBones, ivec2(x + 2, y), 0); return mat4(a.x, c.x, d.x, 0., a.y, c.y, d.y, 0., a.z, c.z, d.z, 0., a.w, c.w, d.w, 1.); }
mat4 poseAt(float f) { mat4 m = boneAt(aBone.x, f); return aBone.z > 254. ? m : m * (aBone.z / 255.) + boneAt(aBone.y, f) * (1. - aBone.z / 255.); }
`;
// iAnim: kare, parlama, geçiş yapılan öteki kare, onun ağırlığı
const POSE = `float f0 = floor(iAnim.x), k0 = fract(iAnim.x); mat4 pose = poseAt(f0) * (1. - k0) + poseAt(f0 + 1.) * k0; if (iAnim.w > 0.) { float f1 = floor(iAnim.z), k1 = fract(iAnim.z); pose = pose * (1. - iAnim.w) + (poseAt(f1) * (1. - k1) + poseAt(f1 + 1.) * k1) * iAnim.w; }`;
function patch(material, map, depth) {
    material.onBeforeCompile = (s) => {
        s.uniforms.uBones = { value: map };
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`);
        if (depth) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `${POSE} vec3 transformed = (pose * vec4(position, 1.)).xyz;`);
        else {
            s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `${POSE} vec3 objectNormal = mat3(pose) * normal; vFlash = iAnim.y; vGlow = aGlow; vTint = iTint;`)
                .replace('#include <begin_vertex>', 'vec3 transformed = (pose * vec4(position, 1.)).xyz;');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFlash; varying float vGlow; varying vec3 vTint;')
                .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTint;')
                .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * 2.2 + vec3(vFlash);');
        }
    };
    material.customProgramCacheKey = () => depth ? 'sq-depth' : 'sq-skin';
    return material;
}

/** Bir karakterin kalabalığı: gövde ve elindekiler aynı kareyi paylaşır */
export class Crowd {
    constructor(scene, name, max, { mesh = 'body', extras = [], shadow = true } = {}) {
        const c = pack.characters[name];
        this.clips = c.clips; this.max = max; this.count = 0;
        this.anim = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage);
        this.tint = new T.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3).setUsage(T.DynamicDrawUsage);
        this.material = patch(new T.MeshLambertMaterial({ vertexColors: true }), c.map, false);
        this.depth = patch(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), c.map, true);
        this.parts = [mesh, ...extras].map(key => {
            const g = new T.BufferGeometry(), src = c.meshes[key];
            for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
            g.setIndex(src.index);
            g.setAttribute('iAnim', this.anim); g.setAttribute('iTint', this.tint);
            const m = new T.InstancedMesh(g, this.material, max);
            if (this.matrix) m.instanceMatrix = this.matrix; else { this.matrix = m.instanceMatrix; this.matrix.setUsage(T.DynamicDrawUsage); }
            m.frustumCulled = false; m.count = 0; m.castShadow = shadow; m.customDepthMaterial = this.depth;
            scene.add(m);
            return m;
        });
    }
    begin() { this.count = 0; }
    /** Bir kişi ekler; frame sayı ya da Motion.at() sonucu olabilir. Dolduysa false */
    add(matrix, frame, flash = 0, r = 1, g = 1, b = 1) {
        const i = this.count;
        if (i >= this.max) return false;
        matrix.toArray(this.matrix.array, i * 16);
        const two = typeof frame === 'object';
        this.anim.array[i * 4] = two ? frame.a : frame; this.anim.array[i * 4 + 1] = flash; this.anim.array[i * 4 + 2] = two ? frame.b : 0; this.anim.array[i * 4 + 3] = two ? frame.mix : 0;
        this.tint.array[i * 3] = r; this.tint.array[i * 3 + 1] = g; this.tint.array[i * 3 + 2] = b;
        this.count++;
        return true;
    }
    end() {
        for (const m of this.parts) { m.count = this.count; m.visible = this.count > 0; }
        if (this.count) { fresh(this.matrix, this.count * 16); fresh(this.anim, this.count * 4); fresh(this.tint, this.count * 3); }
    }
    dispose() { this.parts.forEach(m => { m.removeFromParent(); m.geometry.dispose(); m.dispose(); }); this.material.dispose(); this.depth.dispose(); }
}
