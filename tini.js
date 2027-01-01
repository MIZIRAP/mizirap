// Tını: uygulamanın maskotu. Gövdesi bir mızrap, kulakları burgu, arasında üç tel; evi saz teknesi.
// Tek çizici vardır, hangi ekran gösteriyorsa onun kutusuna taşınır: const t = mount(kutu, { pose: 'sit' }); t.state('think'); t.release().
// 3B açılamazsa kutudaki durağan resim (assets/tini) görünür kalır. Yalnızca görününce yüklenir; ekranda değilken durur.
import { soundContext } from "./pal-sound.js";
import * as T from "./assets/vendor/three-lite.js";

const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
let calm = calmQuery.matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* Duruşlar: x ve y kutuya göre, s gövde yarıçapının kutu yüksekliğine oranı. sit: kutunun altından kaç piksel yukarıda oturduğu (kolları önde, ayakları sarkık) */
const POSES = {
    sit: { sit: 30, top: 1.8, armL: 0.3, armR: 0.3 },
    wave: { sit: 30, top: 1.8, armL: 0.3, armR: 2.25, mouth: 0.8 },
    nap: { sit: 30, top: 1.8, armL: 0.25, armR: 0.25, sleep: 1 },
    bowl: { bowl: 1, x: 0.44, y: 0.585, s: 0.275, armL: 1.9, armR: 1.9, mouth: 0.7 },
    stand: { y: 0.57, s: 0.32, feet: 1, armL: 0.55, armR: 0.55 },
    perch: { feet: 1, idle: 1, armL: 0.3, armR: 0.3 },      // yerini spot() söyler: sohbette çubuğun üstü ya da başlık
    show: { feet: 1, idle: 1, armL: 0.35, armR: 1.35, mouth: 0.5 },      // grafik kartının üstünde, onu gösterir
    doze: { feet: 1, armL: 0.2, armR: 0.2, sleep: 1 },
    bowlnap: { bowl: 1, armL: 1.5, armR: 1.5, sleep: 1 },
    cling: { cling: 1, armL: 0.12, armR: 0.12 },      // pencerenin kenarına tutunur (cling.js); base kenarın yeridir
    seat: { sit: 1, top: 1.8, idle: 1, armL: 0.35, armR: 0.35 },      // onay kartının köşesi
    near: { y: 0.58, s: 0.2, feet: 1, armL: 0.5, armR: 0.5 },
    side: { px: 1, s: 41, x: 0.175, edge: 1, base: 30, feet: 1, armL: 0.5, armR: 0.5 }
};
/* Asistanın durumu duruşun üstüne eklenir */
const STATES = {
    idle: {},
    listen: { amp: 0.75, tilt: 0.1, armR: 1.5, look: 0.2 },
    think: { amp: 0.22, look: 1, armL: 0.5, armR: 1.35 },
    answer: { mouth: 0.75, amp: 0.3, talk: 1 },
    ask: { look: 0.3, armL: 1.25, armR: 1.25, mouth: 0.35 },
    sad: { look: -0.5, armL: 0.1, armR: 0.1 },
    shy: { shut: 1, look: -0.3, armL: 1.2, armR: 1.2 }
};

let stage = null, failed = false, outfit = { wear: '', warm: false };
/** Günün hâli (tini-day.js): bütün ekranlarda aynı şeyi takar */
export function dressTini(next) { outfit = { ...outfit, ...next }; stage?.wake(); }
const owners = [];

/** Kutuda Tını'yı gösterir. En son istenen ekran sahibi olur; bırakınca önceki ekrana döner. */
export function mount(host, { pose = 'stand', onTap = null } = {}) {
    const me = { host, pose, state: 'idle', onTap };
    const act = (f) => { if (stage && owners.at(-1) === me) f(stage); };
    owners.push(me);
    settle();
    return {
        pose(name) { if (me.pose === name) return; me.pose = name; act(s => s.aim()); },
        state(name) { if (me.state === name) return; me.state = name; act(s => s.aim()); },
        level(v) { act(s => s.level(v)); },
        /** Duracağı yer (piksel): x kutunun solundan, base altından, s gövde yarıçapı. Uzaktaysa zıplayarak gider; from verilirse oradan gelir */
        spot(at, from = null) { const was = me.at; if (was && !from && was.x === at.x && was.base === at.base && was.s === at.s) return; me.at = at; act(s => s.go(from)); },
        /** Gözlerini çevirir: -1 sol/yukarı, 1 sağ/aşağı */
        look(x, y) { act(s => s.gaze(x, y)); },
        /** Telleri bir kez titretir; ses çıkarmaz */
        pluck(v) { act(s => s.pluck(v)); },
        notes(n) { act(s => s.notes(n)); },
        hop() { act(s => s.hop()); },
        hatch() { act(s => s.hatch()); },
        /** Yanındaki dost: { kind, grow, mood, size, x, base } ya da null. x ve base kutunun solundan ve altından piksel, size birimin pikseli */
        friend(f) { me.friend = f; act(s => s.aim()); },
        friendDo(name) { act(s => s.friendDo(name)); },
        release() { const i = owners.indexOf(me); if (i >= 0) { owners.splice(i, 1); settle(); } },
        get live() { return Boolean(stage) && owners.at(-1) === me; }
    };
}
/** Çıkışta çizici ve belleği bırakılır */
export function clearTini() { owners.length = 0; stage?.destroy(); stage = null; }
/** assets/tini altındaki durağan resimler bununla üretilir: çizip tuvali verir */
export const stillTini = () => stage?.still();

function settle() {
    const me = owners.at(-1);
    if (!me) { stage?.rest(); return; }
    if (failed) return;
    try { stage ||= build(); } catch (err) { failed = true; console.warn('Tını üç boyutlu açılamadı, resmi gösteriliyor:', err); return; }
    stage.take(me);
}

// Tel sesi yalnızca dokununca çalar (Karplus-Strong)
function note(volume) {
    try {
        const audio = soundContext(), rate = audio.sampleRate, size = Math.round(rate / [220, 247, 294, 330, 392][Math.floor(Math.random() * 5)]), ring = Float32Array.from({ length: size }, () => Math.random() * 2 - 1);
        const buf = audio.createBuffer(1, Math.round(rate * 1.1), rate), out = buf.getChannelData(0);
        for (let i = 0; i < out.length; i++) { const a = i % size, v = ring[a]; out[i] = v * Math.min(1, (out.length - i) / 2000); ring[a] = (v + ring[(a + 1) % size]) * 0.4975; }
        const src = audio.createBufferSource(), gain = audio.createGain();
        src.buffer = buf; gain.gain.value = volume; src.connect(gain).connect(audio.destination); src.start();
    } catch { /* ses açılamazsa sessiz kalır */ }
}

// ---------- Biçim ----------
const shape = (d) => {
    const q = d.x * d.x + d.y * d.y, a = Math.atan2(d.y, d.x), s = 1 + 0.085 * q * Math.sin(3 * a) + 0.09 * q * Math.max(0, Math.sin(a)) ** 3;
    return new T.Vector3(d.x * s * 1.02, d.y * s * 1.02, d.z * 0.8);
};
const ellipsoid = (a, b, c, oy) => (d) => new T.Vector3(d.x * a, d.y * b + oy, d.z * c);
function surface(f, w, h) {
    const g = new T.SphereGeometry(1, w, h), p = g.attributes.position, n = g.attributes.normal, d = new T.Vector3(), t = new T.Vector3(), b = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
        d.fromBufferAttribute(p, i).normalize();
        t.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize();
        b.crossVectors(d, t);
        const o = f(d), e = 0.004, u = f(d.clone().addScaledVector(t, e).normalize()).sub(o), v = f(d.clone().addScaledVector(b, e).normalize()).sub(o), k = u.cross(v).normalize();
        if (k.dot(d) < 0) k.negate();
        p.setXYZ(i, o.x, o.y, o.z);
        n.setXYZ(i, k.x, k.y, k.z);
    }
    return g;
}
const night = { value: 0 };
// Tüy: aynı yüzeyin iç içe kabukları; her kabukta tel uçları biraz daha seyrek
const FUR_VERTEX = `uniform float L,N;varying float h;varying vec3 P,V,M;varying float Y;
void main(){h=float(gl_InstanceID)/(N-1.);vec3 p=position+normal*L*h;p.y-=L*h*h*.3;P=position;vec4 w=modelMatrix*vec4(p,1.);Y=position.y;M=normalize(mat3(modelMatrix)*normal);V=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`;
const FUR_FRAGMENT = `uniform float D,night;uniform vec3 lo,mid,hi;varying float h,Y;varying vec3 P,V,M;
vec3 hash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
void main(){vec3 q=P*D+sin(P.yzx*23.+P.zxy*9.)*h*.75;vec3 c=floor(q),r=hash(c+200.);vec3 f=fract(q)-.5+(r-.5)*.35;float top=mix(.45,1.,r.x);
if(h>0.){if(h>top||length(f)>mix(.72,.2,h/top))discard;}
float d=dot(M,normalize(vec3(-.45,.75,.75)))*.5+.5,rim=pow(1.-max(dot(M,V),0.),2.2);
vec3 col=mix(lo,mid,smoothstep(0.,.55,h));col=mix(col,hi,h*.45+smoothstep(.2,1.25,Y)*.45);col*=mix(.5,1.12,d)*mix(.72,1.06,h)*(.9+.2*r.y);
col+=vec3(1.,.86,.72)*rim*h*.5*(1.-night*.7);col=mix(col,col*vec3(.62,.66,.78),night);gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
}`;
const TINI_FUR = ['#c9491f', '#ff8a52', '#ffd9b4'];
export function fur(f, len, n, w, h, [lo, mid, hi] = TINI_FUR) {
    const m = new T.MeshBasicMaterial();
    m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { L: { value: len }, N: { value: n }, D: { value: 23 }, night, lo: { value: new T.Color(lo) }, mid: { value: new T.Color(mid) }, hi: { value: new T.Color(hi) } });
        s.vertexShader = FUR_VERTEX;
        s.fragmentShader = FUR_FRAGMENT;
    };
    const mesh = new T.InstancedMesh(surface(f, w, h), m, n);
    mesh.frustumCulled = false;
    return mesh;
}
export const soft = (c, opacity) => {
    const k = document.createElement('canvas');
    k.width = k.height = 64;
    const g = k.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, c);
    r.addColorStop(1, `${c}00`);
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return new T.MeshBasicMaterial({ map: new T.CanvasTexture(k), transparent: true, opacity, depthWrite: false });
};

// ---------- Sahne ----------
function build() {
    if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL 2 yok');
    const canvas = document.createElement('canvas');
    canvas.className = 'tini-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    const R = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(18, 1, 1, 200);
    scene.add(new T.HemisphereLight(0xeaf8ff, 0x6b3d2a, 1.9));
    const sun = new T.DirectionalLight(0xfff1dc, 2.6), back = new T.DirectionalLight(0x9fe8ff, 1.6);
    sun.position.set(-4, 7, 8);
    back.position.set(5, 3, -4);
    scene.add(sun, back);
    const root = new T.Group(), body = new T.Group();
    scene.add(root);
    root.add(body);

    body.add(fur(shape, 0.125, 22, 56, 40));
    const limb = (x, y, geometry, len) => { const g = new T.Group(); g.position.set(x, y, 0.22); g.add(fur(geometry, len, 12, 24, 18)); body.add(g); return g; };
    const aL = limb(-0.96, 0.02, ellipsoid(0.2, 0.34, 0.2, -0.25), 0.075), aR = limb(0.96, 0.02, ellipsoid(0.2, 0.34, 0.2, -0.25), 0.075);
    const fL = limb(-0.32, -0.98, ellipsoid(0.24, 0.17, 0.29, -0.05), 0.08), fR = limb(0.32, -0.98, ellipsoid(0.24, 0.17, 0.29, -0.05), 0.08);

    // Yüz
    const onFace = (x, y, up) => { const s = 1 + 0.03 * Math.sin(3 * Math.atan2(y, x)), q = (x * x + y * y) / (s * s); return new T.Vector3(x, y, 0.8 * Math.sqrt(Math.max(0, 1 - q)) + up); };
    const black = new T.MeshPhysicalMaterial({ color: 0x1a0f0c, roughness: 0.12, clearcoat: 1 }), white = new T.MeshBasicMaterial({ color: 0xffffff });
    const ball = (r, mat, x, y, z) => { const m = new T.Mesh(new T.SphereGeometry(r, 18, 14), mat); m.position.set(x, y, z); return m; };
    const eyes = [-0.33, 0.33].map(x => {
        const g = new T.Group(), open = new T.Group(), pupil = ball(1, black, 0, 0, 0);
        pupil.scale.set(0.115, 0.155, 0.07);
        open.add(pupil, ball(0.036, white, -0.035, 0.06, 0.062), ball(0.017, white, 0.04, -0.05, 0.062));
        const shut = new T.Mesh(new T.TorusGeometry(0.105, 0.021, 8, 20, Math.PI), black);
        shut.position.z = 0.03;
        g.position.copy(onFace(x, 0.13, 0.13));
        g.rotation.y = x * 0.8;
        g.add(open, shut);
        body.add(g);
        return { open, shut };
    });
    const smile = new T.Mesh(new T.TorusGeometry(0.1, 0.02, 8, 20, Math.PI * 0.9), black);
    smile.rotation.z = Math.PI * 1.05;
    smile.position.copy(onFace(0, -0.07, 0.14));
    const mouth = new T.Group(), tongue = new T.Mesh(new T.CircleGeometry(0.07, 20), new T.MeshBasicMaterial({ color: 0xff6f6f }));
    tongue.position.set(0, -0.085, 0.004);
    tongue.scale.y = 0.6;
    mouth.add(new T.Mesh(new T.CircleGeometry(0.14, 28, Math.PI, Math.PI), new T.MeshBasicMaterial({ color: 0x5a1520 })), tongue);
    mouth.position.copy(onFace(0, -0.07, 0.17));
    body.add(smile, mouth);
    for (const x of [-0.55, 0.55]) { const c = new T.Mesh(new T.PlaneGeometry(0.3, 0.2), soft('#ff4d5e', 0.55)); c.position.copy(onFace(x, -0.06, 0.17)); c.rotation.y = x * 0.9; body.add(c); }

    // Burgu kulaklar ve aralarındaki teller
    const wood = new T.MeshPhysicalMaterial({ color: 0x6b2f16, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.25 });
    for (const s of [-1, 1]) {
        const g = new T.Group(), stem = new T.Mesh(new T.CylinderGeometry(0.055, 0.075, 0.42, 16), wood), knob = ball(1, wood, 0, 0.44, 0);
        stem.position.y = 0.15;
        knob.scale.set(0.19, 0.15, 0.085);
        g.add(stem, knob);
        g.position.set(s * 0.7, 0.86, 0);
        g.rotation.z = -s * 0.42;
        body.add(g);
    }
    // Tellerden çıkan notalar; yalnızca sohbette, çizim alanı genişken
    const noteMap = (() => {
        const k = document.createElement('canvas'), g = k.getContext('2d');
        k.width = k.height = 64;
        g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 6; g.lineCap = 'round';
        g.beginPath(); g.ellipse(22, 48, 12, 9, -0.35, 0, 7); g.fill();
        g.beginPath(); g.moveTo(33, 46); g.lineTo(33, 10); g.quadraticCurveTo(36, 22, 49, 28); g.stroke();
        return new T.CanvasTexture(k);
    })();
    const flying = Array.from({ length: 5 }, (_, i) => {
        const m = new T.Mesh(new T.PlaneGeometry(0.42, 0.42), new T.MeshBasicMaterial({ map: noteMap, color: 0xf0a321, transparent: true, opacity: 0, depthWrite: false }));
        m.visible = false;
        root.add(m);
        return { m, at: -9, x: (i % 2 ? 1 : -1) * (0.15 + 0.13 * i) };
    });
    // Uyurken notanın yerine z çıkar
    const sleepMap = (() => {
        const k = document.createElement('canvas'), g = k.getContext('2d');
        k.width = k.height = 64;
        g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineCap = g.lineJoin = 'round';
        g.beginPath(); g.moveTo(16, 16); g.lineTo(48, 16); g.lineTo(16, 48); g.lineTo(48, 48); g.stroke();
        return new T.CanvasTexture(k);
    })();
    // Günün takıları: görevler bitince taç, antrenman günü saç bandı, su hedefi dolunca damla
    const gem = (color, rough = 0.25, metal = 0) => new T.MeshPhysicalMaterial({ color, roughness: rough, metalness: metal, clearcoat: 0.9, clearcoatRoughness: 0.15 });
    const wears = { crown: new T.Group(), band: new T.Group(), drop: new T.Group() };
    {
        const metal = gem(0xf2b530, 0.24, 0.4), base = new T.Mesh(new T.CylinderGeometry(0.34, 0.31, 0.16, 32), metal);
        wears.crown.add(base);
        for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, c = new T.Mesh(new T.ConeGeometry(0.085, 0.22, 12), metal); c.position.set(Math.sin(a) * 0.29, 0.17, Math.cos(a) * 0.29); wears.crown.add(c, ball(0.042, gem(i % 2 ? 0xee5a3c : 0x2f9fe0), Math.sin(a) * 0.29, 0.29, Math.cos(a) * 0.29)); }
        wears.crown.position.set(0, 1.2, 0.14);
        for (const [c, r, tall] of [[0xe8503a, 0.06, 2.5], [0xfff6e6, 0.067, 0.8]]) { const t = new T.Mesh(new T.TorusGeometry(1, r, 12, 64), gem(c, 0.8)); t.rotation.x = Math.PI / 2; t.scale.set(1.055, 0.95, tall); wears.band.add(t); }
        wears.band.position.set(0, 0.62, 0);
        wears.band.rotation.x = 0.1;
        const g = new T.SphereGeometry(0.2, 28, 24), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const u = (p.getY(i) + 0.2) / 0.4, k = u > 0.5 ? 1 - (u - 0.5) * 1.75 : 1; p.setX(i, p.getX(i) * Math.max(0.03, k)); p.setZ(i, p.getZ(i) * Math.max(0.03, k)); if (u > 0.5) p.setY(i, p.getY(i) * 1.5); }
        g.computeVertexNormals();
        wears.drop.add(new T.Mesh(g, gem(0x2f9fe0, 0.08)), ball(0.035, white, -0.07, 0.03, 0.17));
        for (const w of Object.values(wears)) { w.visible = false; body.add(w); }
    }
    const worn = { crown: 0, band: 0, drop: 0 };
    function dress(dt, t) {
        for (const [k, w] of Object.entries(wears)) {
            worn[k] += ((outfit.wear === k ? 1 : 0) - worn[k]) * (calm ? 1 : Math.min(1, dt * 7));
            w.visible = worn[k] > 0.02;
            w.scale.setScalar(Math.max(0.01, worn[k]));
        }
        // Damla tellerin üstünde seker
        wears.drop.position.set(Math.sin(t * 0.9) * 0.22, 1.72 + Math.abs(Math.sin(t * 2.6)) * 0.26, 0.05);
    }
    const gold = new T.MeshBasicMaterial({ color: 0xffc861 }), NS = 36;
    const wires = [0, 1, 2].map(() => {
        const g = new T.BufferGeometry(), ix = [];
        for (let i = 0; i < NS; i++) for (let j = 0; j < 6; j++) { const a = i * 6 + j, b = i * 6 + (j + 1) % 6; ix.push(a, b, a + 6, b, b + 6, a + 6); }
        g.setAttribute('position', new T.BufferAttribute(new Float32Array((NS + 1) * 18), 3));
        g.setIndex(ix);
        const m = new T.Mesh(g, gold);
        m.frustumCulled = false;
        body.add(m);
        return m;
    });
    const glow = new T.Mesh(new T.PlaneGeometry(2.6, 1.5), soft('#ffc861', 0));
    glow.position.set(0, 1.45, -0.3);
    body.add(glow);
    function strings(t, amp) {
        wires.forEach((m, k) => {
            const p = m.geometry.attributes.position.array, r = 0.015 + 0.003 * k;
            for (let i = 0; i <= NS; i++) {
                const u = i / NS, e = Math.sin(Math.PI * u), x = (u * 2 - 1) * 0.84;
                const y = 1.2 + e * (0.2 + k * 0.11) + e * amp * 0.13 * Math.sin(u * Math.PI * (3 + k * 2) + k) * Math.sin(t * (31 + k * 9)) * (0.65 + 0.35 * Math.sin(t * 5 + k * 2));
                for (let j = 0; j < 6; j++) { const a = j * Math.PI / 3, o = (i * 6 + j) * 3; p[o] = x; p[o + 1] = y + Math.cos(a) * r; p[o + 2] = 0.02 * k + Math.sin(a) * r; }
            }
            m.geometry.attributes.position.needsUpdate = true;
        });
    }

    // Saz teknesi ve kapağı
    function shell(top) {
        const g = new T.SphereGeometry(1.24, 80, 24, 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 3);
        const A = new T.Color('#b4622c'), B = new T.Color('#7d3714'), E = new T.Color('#f0c48c'), q = new T.Color();
        for (let i = 0; i < p.count; i++) {
            const a = (Math.atan2(p.getZ(i), p.getX(i)) / Math.PI * 9 + 18) % 2, y = Math.abs(p.getY(i));
            q.copy(a < 1 ? A : B);
            if (Math.abs(a % 1 - 0.5) > 0.44) q.lerp(E, 0.75);
            if (y < 0.1) q.copy(E);
            c.set([q.r, q.g, q.b], i * 3);
            p.setY(i, p.getY(i) * (top ? 0.62 : 0.86));
        }
        g.setAttribute('color', new T.BufferAttribute(c, 3));
        g.computeVertexNormals();
        return new T.Mesh(g, new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, side: T.DoubleSide }));
    }
    const bowl = new T.Group(), lid = new T.Group(), handle = ball(0.11, wood, 0, 0.84, 0);
    handle.scale.y = 1.3;
    lid.add(shell(true), handle);
    bowl.add(shell(false), lid);
    root.add(bowl);
    const shade = new T.Mesh(new T.PlaneGeometry(3.2, 0.5), soft('#04222f', 0.34));
    root.add(shade);

    // ---------- Yaylar ----------
    const S = {}, spring = (k, v, r = 0.42, z = 0.8) => { S[k] = { v, t: v, d: 0, r, z }; };
    spring('x', 0, 0.5, 0.86); spring('y', 0, 0.5, 0.86); spring('s', 60, 0.5, 0.86); spring('bowl', 0, 0.35, 0.9); spring('feet', 0, 0.35, 0.9);
    spring('aL', 0.3, 0.3, 0.55); spring('aR', 0.3, 0.3, 0.55); spring('mouth', 0, 0.2, 0.8); spring('sleep', 0, 0.5, 1); spring('amp', 0, 0.4, 1);
    spring('hop', 0, 0.3, 0.35); spring('rise', 1, 0.42, 0.55); spring('lid', 1, 0.55, 0.7); spring('tilt', 0, 0.5, 0.6); spring('sit', 0, 0.4, 0.9); spring('look', 0, 0.4, 1); spring('press', 0, 0.34, 0.38); spring('cling', 0, 0.2, 1);
    const jump = () => { for (const s of Object.values(S)) { s.v = s.t; s.d = 0; } };
    function step(dt) {
        if (calm) return jump();
        for (const s of Object.values(S)) { const w = 2 * Math.PI / s.r, h = dt / 3; for (let i = 0; i < 3; i++) { s.d += (w * w * (s.t - s.v) - 2 * s.z * w * s.d) * h; s.v += s.d * h; } }
    }

    let me = null, now = 0, last = 0, frame = 0, seen = true, W = 1, H = 1, P = {}, wink = 0, blink = 2, px = 0, py = 0, lx = 0, ly = 0, busyUntil = 0, dropped = 0, timers = [], flight = null, actUntil = 0, nextAct = 4, nextNote = 0;
    const later = (f, ms, stir = true) => { const id = setTimeout(() => { timers = timers.filter(t => t !== id); if (me) f(); if (stir) wake(); }, ms); timers.push(id); };
    const wake = (sec = 2) => { busyUntil = Math.max(busyUntil, now + sec); if (!frame && me && seen && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(tick); } };
    function size() {
        W = Math.max(1, me.host.clientWidth);
        H = Math.max(1, me.host.clientHeight);
        R.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
        R.setSize(W, H, false);
        cam.aspect = W / H;
        cam.position.z = H / 200 / Math.tan(9 * Math.PI / 180);
        cam.updateProjectionMatrix();
    }
    function aim() {
        if (!me) return;
        P = { ...POSES[me.pose], ...STATES[me.state] };
        const at = me.at;
        const s = at ? at.s : P.px ? Math.min(P.s, H * 0.45, W / 2.5) : P.sit ? Math.min((H - P.sit) / (0.83 + P.top), W / 2.9) : Math.min(H * P.s, W / (P.bowl ? 4.1 : 2.9));
        S.s.t = s;
        const left = me.friend?.space || 0;   // dost için solda açılan pay
        S.x.t = at ? at.x : Math.max(P.edge ? s * 1.42 : 0, left + (P.x ?? 0.5) * (W - left));
        S.y.t = at ? H - at.base - s * foot() : P.sit ? H - P.sit - s * 0.83 : P.base ? H - P.base - s * 1.18 : P.y * H;
        S.bowl.t = P.bowl ? 1 : 0;
        S.feet.t = P.feet || P.sit ? 1 : 0;
        S.sit.t = P.sit ? 1 : 0;
        S.cling.t = P.cling ? 1 : 0;
        for (const k of ['sleep', 'amp', 'mouth', 'look', 'tilt']) S[k].t = P[k] || 0;
        S.aL.t = P.armL;
        S.aR.t = P.armR;
        // Yeri bildirilmeden (spot) kurulan duruşta ölçü yoktur; yeri gelince oraya doğrudan yerleşir
        for (const k of ['x', 'y', 's']) if (!Number.isFinite(S[k].v + S[k].d)) { S[k].v = S[k].t; S[k].d = 0; }
        if (flight) { Object.assign(flight, { x: S.x.t, y: S.y.t, s }); airborne(); }
        bring();
        wake();
    }
    // ---------- Zıplayarak yer değiştirme ----------
    const foot = () => P.cling ? 0.34 : P.sit ? 0.83 : P.bowl ? 1.43 : 1.18;      // gövde merkezinden oturduğu yere
    const airborne = () => { S.sit.t = 0; if (P.cling) { S.aL.t = S.aR.t = 0.5; return; } S.aL.t = S.aR.t = 1.75; };
    function go(from) {
        const was = from && { x: from.x, y: H - from.base - from.s * foot(), s: from.s };
        if (was && !calm) { S.x.v = was.x; S.y.v = was.y; S.s.v = was.s; S.x.d = S.y.d = S.s.d = 0; }
        aim();
        if (calm) { jump(); wake(0.3); return; }
        const far = Math.hypot(S.x.t - S.x.v, S.y.t - S.y.v);
        if (far < 34) return;       // yakınsa yaylanarak kayar
        flight = { x0: S.x.v, y0: S.y.v, s0: S.s.v, x: S.x.t, y: S.y.t, s: S.s.t, t: was ? 0 : -0.1, len: clamp(0.34 + far / 1500, 0.4, 0.72), high: clamp(far * 0.2, 26, 96) };
        if (!was) S.press.t = 0.2;  // önce çömelir
        airborne();
        wake(2);
    }
    function fly(dt) {
        const f = flight;
        f.t += dt;
        if (f.t > 0) S.press.t = -0.1;
        const u = clamp(f.t / f.len, 0, 1), e = u * u * (3 - 2 * u), put = (k, v) => { S[k].v = S[k].t = v; S[k].d = 0; };
        put('x', f.x0 + (f.x - f.x0) * e);
        put('y', f.y0 + (f.y - f.y0) * e - 4 * f.high * u * (1 - u));
        put('s', f.s0 + (f.s - f.s0) * e);
        S.tilt.t = u > 0 && u < 1 ? clamp((f.x0 - f.x) / 900, -0.3, 0.3) : 0;
        if (u < 1) return;
        flight = null;
        S.press.t = 0;
        S.press.d = 7;              // yere basınca ezilir
        aim();
    }
    // ---------- Kendi hâline bırakılınca ----------
    const warmUp = () => { for (let i = 0; i < 3; i++) later(() => { S.press.t = 0.2; S.aL.t = S.aR.t = 2.5; }, i * 620, false), later(() => { S.press.t = -0.06; S.aL.t = S.aR.t = 1.1; }, i * 620 + 310, false); return 1950; };
    const ACTS = [
        () => { S.tilt.t = Math.random() < 0.5 ? 0.17 : -0.17; return 1100; },
        () => { S.aR.t = 1.9; S.amp.v = 1; api.notes(2); return 900; },
        () => { S.aL.t = S.aR.t = 2.5; S.press.t = -0.09; S.mouth.t = 0.55; return 1000; },
        () => { px = Math.random() < 0.5 ? 0.9 : -0.9; py = -0.2; return 1300; },
        () => { S.press.d = 5; S.aL.t = S.aR.t = 0.9; return 600; }
    ];
    function act() {
        nextAct = now + 5 + Math.random() * 6;
        const ms = (outfit.warm && Math.random() < 0.6 ? warmUp : ACTS[Math.floor(Math.random() * ACTS.length)])();
        actUntil = now + ms / 1000 + 0.6;
        later(() => { S.press.t = flight ? S.press.t : 0; px = py = 0; if (!flight) aim(); }, ms, false);
    }
    function drawNotes(dt) {
        if (me.at && P.sleep && !calm && now > nextNote) { nextNote = now + 1.5; const free = flying.find(f => f.at > 1.5 || f.at < -1); if (free) free.at = 0; }
        if (me.at && P.amp > 0.1 && !calm && now > nextNote) { nextNote = now + 0.55; api.notes(1); }
        for (const n of flying) {
            n.at += dt;
            const u = n.at / 1.5;
            n.m.visible = u >= 0 && u < 1;
            if (n.m.visible && u < 0.06) { n.m.material.map = P.sleep ? sleepMap : noteMap; n.m.material.color.setHex(P.sleep ? 0xffffff : 0xf0a321); }
            if (!n.m.visible) continue;
            n.m.position.set(n.x + Math.sin(n.at * 4 + n.x * 9) * 0.13 + n.x * u * 0.9, 1.5 + u * 1.35, 0.3);
            n.m.rotation.z = Math.sin(n.at * 3 + n.x * 5) * 0.35;
            n.m.scale.setScalar(0.5 + Math.min(1, u * 4) * 0.5);
            n.m.material.opacity = Math.min(1, u * 6) * (1 - u) * 1.3;
        }
    }
    // ---------- Dost ----------
    const pals = new Map();
    let pal = null, palSize = 0, palAt = null;
    function bring() {
        const want = me.friend?.kind || null;
        for (const [kind, p] of pals) if (p.group) p.group.visible = kind === want;
        if (!want) { pal = null; palAt = null; return; }
        if (!pals.has(want)) {
            pals.set(want, {});
            import('./friends.js').then(m => { const p = m.buildFriend(want); pals.set(want, p); scene.add(p.group); palSize = 0; if (me) bring(); wake(); }).catch(err => { pals.delete(want); console.warn('Dost çizilemedi:', err); });
        }
        const next = pals.get(want);
        if (next !== pal) palSize = 0;
        pal = next.group ? next : null;
    }
    function drawPal(dt) {
        if (!pal || !me.friend) return;
        const f = me.friend;
        palSize = calm || !palSize ? f.size * (calm ? 1 : 0.2) : palSize + (f.size - palSize) * Math.min(1, dt * 5);
        pal.update(dt, { grow: f.grow, mood: P.sleep ? 'sleep' : f.mood, calm, lookX: lx, lookY: ly });
        // Yeri değişince Tını'nın ardından seke seke gider
        if (!palAt || calm) palAt = { x: f.x, y: f.base };
        const k = Math.min(1, dt * 6), dx = f.x - palAt.x, dy = f.base - palAt.y;
        if (Math.hypot(dx, dy) > 30 && !pal.hopping) { pal.hopping = true; pal.do('hop'); } else if (Math.hypot(dx, dy) < 6) pal.hopping = false;
        palAt.x += dx * k; palAt.y += dy * k;
        pal.group.position.set((palAt.x - W / 2) / 100, (palAt.y - H / 2) / 100, f.z ?? 0.3);
        pal.group.scale.setScalar(Math.max(0.01, palSize / 100));
    }
    function draw() {
        const t = calm ? 0 : now, z = S.sleep.v, b = Math.max(0, S.bowl.v), hop = S.hop.v;
        root.position.set((S.x.v - W / 2) / 100, (H / 2 - S.y.v) / 100, 0);
        root.scale.setScalar(Math.max(0.01, S.s.v / 100));
        const br = calm ? 0 : Math.sin(t * (2.1 - z)) * (0.012 + z * 0.014), sq = clamp(S.hop.d * 0.018 + S.rise.d * 0.01, -0.14, 0.14);
        body.position.y = hop * 0.5 + b * (0.34 - (1 - S.rise.v) * 1.25) - z * b * 0.22;
        const pr = clamp(S.press.v, -0.22, 0.3);
        body.scale.set(1 + br - sq * 0.6 + pr * 0.55, 1 - br + sq - pr, 1 + br - sq * 0.4 + pr * 0.4);
        body.position.y -= pr * 0.9;
        if (b > 0.01 && S.rise.v < 1) body.scale.multiplyScalar(0.72 + 0.28 * Math.max(0, S.rise.v));
        lx += (px - lx) * 0.08;
        ly += (py - ly) * 0.08;
        body.rotation.y = (lx * 0.3 + Math.sin(t * 0.7) * 0.05) * (1 - z) - z * 0.12;
        body.rotation.x = (ly * 0.14 - S.look.v * 0.16) * (1 - z) + z * 0.1;
        body.rotation.z = Math.sin(t * 1.3) * 0.022 + S.tilt.v + z * 0.14;
        const wave = P.armR > 1.8 && !z ? Math.sin(t * 9) * 0.22 * (Math.sin(t * 1.1) > -0.1 ? 1 : 0) : 0;
        aL.rotation.z = -(S.aL.v + Math.sin(t * 1.7) * 0.05);
        aR.rotation.z = S.aR.v + wave + Math.sin(t * 1.7 + 1) * 0.05;
        aL.rotation.x = aR.rotation.x = -S.sit.v * 0.5;
        const cl = clamp(S.cling.v, 0, 1);
        aL.position.set(-0.96 + cl * 0.34, 0.02 - cl * 0.16, 0.22 + cl * 0.62);
        aR.position.set(0.96 - cl * 0.34, 0.02 - cl * 0.16, 0.22 + cl * 0.62);
        const ft = Math.max(0.001, S.feet.v);
        fL.scale.setScalar(ft);
        fR.scale.setScalar(ft);
        fL.rotation.x = S.sit.v * (-0.5 + Math.sin(t * 2.4) * 0.22);
        fR.rotation.x = S.sit.v * (-0.5 - Math.sin(t * 2.4) * 0.22);
        if (now > blink + 0.13) blink = now + 2 + Math.random() * 3.2;
        const shut = z > 0.5 || P.shut || (!calm && now > blink && now < blink + 0.13), winking = now < wink && !z;
        eyes.forEach((e, i) => { const c = shut || (i === 1 && winking); e.open.visible = !c; e.shut.visible = c; e.shut.rotation.z = i === 1 && winking ? 0 : Math.PI; e.open.position.y = S.look.v * 0.03; });
        const mo = S.mouth.v * (1 - z);
        mouth.visible = mo > 0.15;
        mouth.scale.set(Math.max(0.1, mo), Math.max(0.1, mo) * (1 + (P.talk ? Math.sin(t * 13) * 0.16 : 0)), 1);
        smile.visible = mo <= 0.15;
        strings(t, calm ? 0 : S.amp.v + 0.05 * (1 - z));
        glow.material.opacity = Math.min(0.6, 0.06 + Math.max(0, S.amp.v) * 0.42);
        gold.color.setRGB(1, 0.6 + Math.min(0.25, S.amp.v * 0.2), 0.14);
        night.value = z;
        bowl.visible = b > 0.02;
        bowl.scale.setScalar(Math.max(0.01, b));
        bowl.position.y = -0.34;
        const l = S.lid.v;
        lid.position.set(l * 1.22, Math.sin(clamp(l, 0, 1) * Math.PI) * 1.75 - l * 0.5, -l * 0.95);
        lid.rotation.z = -l * 1.45;
        lid.scale.setScalar(1 - l * 0.24);
        sun.intensity = 2.6 * (1 - z * 0.4);
        shade.visible = S.sit.v < 0.5 && !flight && !P.cling;
        shade.position.y = b > 0.5 ? -1.45 : -1.22;
        shade.scale.x = (1 - Math.min(0.4, Math.max(0, hop) * 0.6)) * (0.7 + 0.3 * b);
        if (P.cling && me.at) return drawCling();
        R.render(scene, cam);
    }
    // Gövde kenarın arkasında kalır, eller önüne sarkar: önce kenarın üstü, sonra yalnızca eller çizilir
    function drawCling() {
        R.setScissorTest(false);
        R.clear();
        R.autoClear = false;
        R.setScissorTest(true);
        R.setScissor(0, me.at.base, W, H);
        R.render(scene, cam);
        if (S.y.v <= S.y.t + S.s.v * 0.2) {
            const hidden = body.children.filter(c => c !== aL && c !== aR && c.visible);
            hidden.forEach(c => { c.visible = false; });
            R.setScissor(0, 0, W, H);
            R.clearDepth();
            R.render(scene, cam);
            hidden.forEach(c => { c.visible = true; });
        }
        R.setScissorTest(false);
        R.autoClear = true;
    }
    // Hareketliyken her kare; dururken saniyede 24, uzun süre dokunulmazsa 12 kare (pil)
    function tick(ms) {
        frame = 0;
        if (!me || !seen || document.hidden) return;
        const gap = (ms - last) / 1000, busy = flight || now < busyUntil || now < actUntil || P.amp > 0.1 || P.talk || pal?.busy;
        if (!busy && gap < (now - busyUntil > 25 ? 1 / 13 : 1 / 26)) { frame = requestAnimationFrame(tick); return; }
        const dt = clamp(gap, 0, 0.05);
        last = ms;
        now += dt;
        if ((P.sit || P.idle || (P.bowl && me.at)) && !P.sleep && !calm && !flight && me.state === 'idle' && now > nextAct) act();
        step(dt);
        if (flight) fly(Math.min(gap, 0.12));       // kare kaçsa da havada asılı kalmaz
        drawNotes(dt);
        dress(dt, now);
        drawPal(dt);
        draw();
        // Zayıf ekran kartında çözünürlük düşürülür
        if (busy && gap > 0.034 && gap < 0.3) { if (++dropped === 40 && R.getPixelRatio() > 1) { R.setPixelRatio(1); R.setSize(W, H, false); } } else if (busy) dropped = Math.max(0, dropped - 1);
        if (!me.host.classList.contains('is-live')) me.host.classList.add('is-live');
        if (!calm || now < busyUntil) frame = requestAnimationFrame(tick);
    }
    const look = (e) => { if (!me || calm) return; const r = me.host.getBoundingClientRect(); px = clamp((e.clientX - r.left - S.x.v) / 300, -1, 1); py = clamp((e.clientY - r.top - S.y.v) / 400, -1, 1); if (e.type === 'pointerdown') wake(1.5); };
    const shown = () => { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else wake(); };
    const reduced = () => { calm = calmQuery.matches; wake(); };
    addEventListener('pointermove', look, { passive: true });
    addEventListener('pointerdown', look, { passive: true });
    document.addEventListener('visibilitychange', shown);
    calmQuery.addEventListener('change', reduced);
    const resized = new ResizeObserver(() => { if (me?.host.clientWidth && (me.host.clientWidth !== W || me.host.clientHeight !== H)) { flight = null; size(); aim(); jump(); draw(); } });
    const watched = new IntersectionObserver(es => { seen = es.at(-1).isIntersecting; if (seen) wake(); });
    const lost = (e) => { e.preventDefault(); failed = true; me?.host.classList.remove('is-live'); clearTini(); };
    canvas.addEventListener('webglcontextlost', lost);
    const api = {
        aim, go, wake,
        gaze(x, y) { if (calm) return; px = clamp(x, -1, 1); py = clamp(y, -1, 1); wake(0.8); },
        pluck(v) { if (calm) return; S.amp.v = Math.max(S.amp.v, v); wake(0.6); },
        notes(n) { if (calm || !me?.at) return; flying.filter(f => f.at > 1.5 || f.at < -1).slice(0, n).forEach((f, i) => { f.at = -i * 0.16; }); wake(1.8); },
        level(v) { S.amp.t = 0.25 + clamp(v, 0, 1) * 1.1; wake(0.5); },
        hop() { if (calm) return; S.hop.d += 4.2; S.mouth.t = 1; S.amp.v = Math.max(S.amp.v, 1.2); wake(); later(() => { S.mouth.t = P.mouth || 0; }, 900); },
        /** Kapak açılır, tekneden çıkar */
        hatch() { if (calm) return; S.rise.v = S.rise.t = S.lid.v = S.lid.t = 0; S.rise.d = S.lid.d = 0; wake(4); later(() => { S.lid.t = 1; }, 330); later(() => { S.rise.t = 1; S.mouth.v = 1; }, 430); },
        tap() { note(0.16); wink = now + 0.5; if (!P.sleep) api.hop(); wake(); },
        take(next) {
            if (me === next) return;
            if (me) { me.host.classList.remove('is-live'); resized.unobserve(me.host); watched.unobserve(me.host); }
            me = next;
            flight = null;
            palAt = null;
            S.press.t = 0;
            nextAct = now + 4;
            seen = true;
            me.host.append(canvas);
            size();
            aim();
            jump();
            resized.observe(me.host);
            watched.observe(me.host);
        },
        rest() { if (!me) return; me.host.classList.remove('is-live'); resized.unobserve(me.host); watched.unobserve(me.host); me = null; cancelAnimationFrame(frame); frame = 0; canvas.remove(); },
        destroy() {
            api.rest();
            timers.forEach(clearTimeout);
            timers = [];
            removeEventListener('pointermove', look);
            removeEventListener('pointerdown', look);
            document.removeEventListener('visibilitychange', shown);
            calmQuery.removeEventListener('change', reduced);
            resized.disconnect();
            watched.disconnect();
            scene.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
            canvas.removeEventListener('webglcontextlost', lost);
            R.dispose();
            R.forceContextLoss();
        },
        friendDo(name) { pal?.do(name); wake(3); },
        still() { jump(); dress(1, 0); lx = ly = now = 0; const was = calm; calm = true; drawPal(0); draw(); calm = was; return canvas; }
    };
    return api;
}
/** Dokunulduğunda çağrılır: ses, göz kırpma, sıçrama */
export const tapTini = () => stage?.tap();
