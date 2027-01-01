// Tını'nın dostları: çalgılardan esinlenen kurgu canlılar. Tüyleri tini.js'teki kabuklarla örülür, aynı çizicide yaşarlar.
// Büyüdükçe gözler küçülür, kollar uzar, başlarındaki çalgı belirir; en son boyda çevrelerinde ışıklar döner.
import * as T from "./assets/vendor/three-lite.js";
import { fur, soft } from "./tini.js";

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const egg = (a, b, c, top = 0) => (d) => { const k = 1 + top * d.y; return new T.Vector3(d.x * a * k, d.y * b, d.z * c * k); };
// Köşeleri yumuşak kutu
const block = (a, b, c) => (d) => { const k = (Math.abs(d.x) ** 3 + Math.abs(d.y) ** 3 + Math.abs(d.z) ** 3) ** (-1 / 3) * 0.55 + 0.45; return new T.Vector3(d.x * a * k, d.y * b * k, d.z * c * k); };
const hang = (a, b, c) => (d) => new T.Vector3(d.x * a * (1 - d.y * 0.25), d.y * b - b * 0.82, d.z * c);
const horn = (a, b) => (d) => { const k = 1 - ease(-0.2, 1, d.y) * 0.72; return new T.Vector3(d.x * a * k, d.y * b + b * 0.7, d.z * a * 0.62 * k); };

const shiny = (color, rough = 0.28, metal = 0) => new T.MeshPhysicalMaterial({ color, roughness: rough, metalness: metal, clearcoat: 0.8, clearcoatRoughness: 0.2 });
const mesh = (geometry, material, x = 0, y = 0, z = 0, s = null, r = null) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); if (s) m.scale.set(...s); if (r) m.rotation.set(...r); return m; };
const ball = (mat, x, y, z, s, r) => mesh(new T.SphereGeometry(1, 24, 18), mat, x, y, z, Array.isArray(s) ? s : [s, s, s], r);
const GOLD = 0xf2b530, WOOD = 0x8a4a22;

// body: gövdenin yüzeyi; tall: gövdenin yarı boyu; fur: dip, orta, uç rengi; face: gözlerin yeri ve ölçüsü; top: baştaki çalgı
const LOOKS = {
    cingir: {
        body: egg(1, 0.94, 0.86, -0.07), tall: 0.94, fur: ['#dd9310', '#ffcf3d', '#fff6c8'], face: [0.34, 0.1, 1], ear: { at: [0.78, 0.5, 0], shape: hang(0.24, 0.5, 0.15), turn: 0.62, fur: ['#c97d12', '#f2a81d', '#ffe28a'] },
        top(g) {
            const gold = shiny(GOLD, 0.22, 0.35);
            g.add(mesh(new T.TorusGeometry(0.075, 0.024, 10, 24), gold, 0, 0.43, 0), mesh(new T.SphereGeometry(0.2, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), gold, 0, 0.15, 0, [1, 1.05, 1]), mesh(new T.CylinderGeometry(0.2, 0.275, 0.17, 28), gold, 0, 0.075, 0), mesh(new T.TorusGeometry(0.275, 0.03, 10, 30), gold, 0, 0, 0, null, [Math.PI / 2, 0, 0]), ball(shiny(0x7a4a12), 0, -0.05, 0.02, 0.075));
        }
    },
    gumbur: {
        body: egg(1.14, 0.84, 0.92, -0.05), tall: 0.84, fur: ['#33278f', '#6c60ee', '#d0ccff'], face: [0.36, 0.2, 0.95],
        extra(body, onFace) {
            const p = onFace(0, -0.42, 0.06), skin = new T.Group();
            skin.position.copy(p); skin.rotation.x = 0.42;
            skin.add(ball(new T.MeshStandardMaterial({ color: 0xfff6e6, emissive: 0x6b5a44, roughness: 0.7 }), 0, 0, 0, [0.36, 0.3, 0.06]), mesh(new T.TorusGeometry(0.34, 0.042, 12, 36), shiny(0xe8503a), 0, 0, 0.02, [1.05, 0.88, 1]));
            body.add(skin);
        },
        top(g) {
            const wood = shiny(0xd79a5a), tip = shiny(0xfff0d6);
            for (const s of [-1, 1]) { const h = new T.Group(); h.add(mesh(new T.CylinderGeometry(0.035, 0.05, 0.5, 14), wood, 0, 0.2, 0), ball(tip, 0, 0.49, 0, [0.1, 0.13, 0.1])); h.position.set(s * 0.34, -0.06, 0); h.rotation.z = -s * 0.5; g.add(h); }
        }
    },
    pufur: {
        body: egg(0.86, 1.08, 0.78, -0.12), tall: 1.08, fur: ['#0b6180', '#2fb7d6', '#cdf7f6'], face: [0.28, 0.24, 1], ear: { at: [0.62, 0.66, 0], shape: horn(0.16, 0.2), turn: 1.05, fur: ['#0b6180', '#2fb7d6', '#cdf7f6'] },
        top(g) {
            const reed = shiny(0xe6bb62, 0.4), band = shiny(0xc2412d, 0.5), hole = new T.MeshBasicMaterial({ color: 0x4a2c10 });
            [0.34, 0.46, 0.58, 0.44].forEach((h, i) => { const x = (i - 1.5) * 0.135; g.add(mesh(new T.CylinderGeometry(0.066, 0.066, h, 18), reed, x, h / 2 - 0.06, 0), mesh(new T.CircleGeometry(0.048, 18), hole, x, h - 0.0585, 0, null, [-Math.PI / 2, 0, 0])); });
            g.add(mesh(new T.CylinderGeometry(0.07, 0.07, 0.56, 14), band, 0, 0.1, 0, [0.62, 1, 1.25], [0, 0, Math.PI / 2]));
        }
    },
    zilo: {
        body: egg(1, 0.9, 0.84, 0.05), tall: 0.9, fur: ['#a8245e', '#ff78ac', '#ffe0ec'], face: [0.37, 0.04, 1.08], ear: { at: [0.6, 0.62, 0], shape: horn(0.25, 0.26), turn: -0.42, fur: ['#a8245e', '#ff78ac', '#ffe0ec'] },
        top(g) {
            const gold = shiny(GOLD, 0.2, 0.45);
            g.add(ball(gold, 0, 0.1, 0, [0.5, 0.06, 0.5]), ball(gold, 0, 0.15, 0, [0.17, 0.11, 0.17]), ball(shiny(0xd8405a), 0, 0.29, 0, 0.055));
            for (const r of [0.24, 0.36]) g.add(mesh(new T.TorusGeometry(r, 0.007, 6, 48), shiny(0xc98a14, 0.3, 0.4), 0, 0.153 - r * 0.045, 0, null, [Math.PI / 2, 0, 0]));
            g.rotation.z = -0.16;
        }
    },
    sikir: {
        body: egg(0.98, 0.96, 0.86, -0.02), tall: 0.96, fur: ['#3d7a18', '#86cf45', '#edfbc4'], face: [0.33, 0.08, 1.02],
        top(g) {
            const stem = shiny(WOOD), red = shiny(0xee5a3c, 0.2), dot = shiny(0xffe3a0, 0.3);
            for (const s of [-1, 1]) {
                const h = new T.Group();
                h.add(mesh(new T.CylinderGeometry(0.04, 0.055, 0.34, 14), stem, 0, 0.1, 0), ball(red, 0, 0.42, 0, [0.19, 0.22, 0.19]), mesh(new T.TorusGeometry(0.187, 0.02, 8, 36), dot, 0, 0.42, 0, null, [Math.PI / 2, 0, 0]));
                for (let i = 0; i < 4; i++) h.add(ball(dot, Math.sin(i * 1.57 + 0.5) * 0.15, 0.53, Math.cos(i * 1.57 + 0.5) * 0.15, 0.026));
                h.position.set(s * 0.44, -0.1, 0); h.rotation.z = -s * 0.5; g.add(h);
            }
        }
    },
    tikir: {
        body: block(0.96, 0.9, 0.78), tall: 0.9, fur: ['#b9763f', '#f3cfa0', '#fffaf0'], face: [0.35, 0.12, 1], ear: { at: [0.88, 0.34, 0], shape: hang(0.17, 0.2, 0.12), turn: 1.5, fur: ['#9a5c2c', '#dba871', '#ffe9c8'] },
        top(g) {
            const steel = shiny(0xbfd3de, 0.18, 0.6), bar = shiny(WOOD);
            [0.3, 0.42, 0.54, 0.44, 0.32].forEach((h, i) => { const a = (i - 2) * 0.16; g.add(mesh(new T.CylinderGeometry(0.045, 0.045, h, 14), steel, Math.sin(a) * (h / 2 + 0.32), Math.cos(a) * (h / 2 + 0.32) - 0.34, 0, [1, 1, 0.45], [0, 0, -a])); });
            g.add(mesh(new T.CylinderGeometry(0.06, 0.06, 0.52, 14), bar, 0, 0.03, 0.02, null, [0, 0, Math.PI / 2]));
        }
    }
};
export const LOOK_IDS = Object.keys(LOOKS);

/** Bir dost: ayakları y = 0 çizgisinde, gövdesi yaklaşık bir birim yarıçapta */
export function buildFriend(kind) {
    const look = LOOKS[kind], group = new T.Group(), body = new T.Group(), base = look.tall + 0.16;
    group.add(body);
    body.add(fur(look.body, 0.13, 20, 52, 38, look.fur));
    const limb = (x, y, z, shape) => { const g = new T.Group(); g.position.set(x, y, z); g.add(fur(shape, 0.07, 11, 20, 16, look.fur)); body.add(g); return g; };
    const wide = look.body(new T.Vector3(1, 0, 0)).x;
    const arms = [-1, 1].map(s => limb(s * wide * 0.94, -0.08, 0.2, hang(0.17, 0.25, 0.17))), feet = [-1, 1].map(s => limb(s * 0.34, -look.tall + 0.06, 0.24, egg(0.24, 0.15, 0.3)));
    const ears = !look.ear ? [] : [-1, 1].map(s => { const g = new T.Group(); g.position.set(s * look.ear.at[0], look.ear.at[1], look.ear.at[2]); g.add(fur(look.ear.shape, 0.07, 11, 22, 18, look.ear.fur)); body.add(g); return g; });
    // Yüzeyde (x, y) noktasının önü
    const onFace = (x, y, up) => { let u = x, v = y, p; for (let i = 0; i < 14; i++) { const d = new T.Vector3(u, v, 0.9).normalize(); p = look.body(d); u += (x - p.x) * 0.9; v += (y - p.y) * 0.9; } p.z += up; return p; };

    const black = new T.MeshPhysicalMaterial({ color: 0x17100f, roughness: 0.12, clearcoat: 1 }), white = new T.MeshBasicMaterial({ color: 0xffffff }), [ex, ey, es] = look.face;
    const eyes = [-1, 1].map(s => {
        const g = new T.Group(), open = new T.Group(), shut = mesh(new T.TorusGeometry(0.105, 0.022, 8, 20, Math.PI), black, 0, 0, 0.03);
        open.add(ball(black, 0, 0, 0, [0.12, 0.155, 0.07]), ball(white, -0.036, 0.06, 0.062, 0.038), ball(white, 0.04, -0.05, 0.062, 0.018));
        g.position.copy(onFace(s * ex, ey, 0.13)); g.rotation.y = s * ex * 0.8; g.add(open, shut); body.add(g);
        return { g, open, shut };
    });
    const my = ey - 0.2, smile = mesh(new T.TorusGeometry(0.085, 0.02, 8, 20, Math.PI * 0.9), black, 0, 0, 0, null, [0, 0, Math.PI * 1.05]), mouth = new T.Group();
    smile.position.copy(onFace(0, my, 0.14));
    mouth.add(mesh(new T.CircleGeometry(0.12, 28, Math.PI, Math.PI), new T.MeshBasicMaterial({ color: 0x5a1520 })), mesh(new T.CircleGeometry(0.06, 20), new T.MeshBasicMaterial({ color: 0xff6f6f }), 0, -0.073, 0.004, [1, 0.6, 1]));
    mouth.position.copy(onFace(0, my, 0.17));
    body.add(smile, mouth);
    for (const s of [-1, 1]) { const c = mesh(new T.PlaneGeometry(0.28, 0.18), soft('#ff4d5e', 0.5)); c.position.copy(onFace(s * (ex + 0.2), ey - 0.17, 0.17)); c.rotation.y = s * 0.5; body.add(c); }
    look.extra?.(body, onFace);
    const top = new T.Group(), crown = new T.Group(); top.position.set(0, look.tall + 0.02, 0); look.top(crown); top.add(crown); body.add(top);

    const shade = mesh(new T.PlaneGeometry(2.7, 0.44), soft('#04222f', 0.32), 0, 0.03, -0.4), cookie = new T.Group(), dough = shiny(0xd98b3a, 0.6);
    cookie.add(ball(dough, 0, 0, 0, [0.2, 0.2, 0.07])); for (let i = 0; i < 5; i++) cookie.add(ball(shiny(0x4a2410, 0.4), Math.cos(i * 1.3) * 0.11, Math.sin(i * 1.3) * 0.11, 0.06, 0.028));
    const glow = new T.MeshBasicMaterial({ color: 0xffd25e }), lights = Array.from({ length: 5 }, () => ball(glow, 0, 0, 0, 0.045));
    group.add(shade, cookie, ...lights);

    let t = Math.random() * 9, since = 9, act = '', blink = 2, hopV = 0, hopY = 0, squash = 0, open = 0, droop = 0, joy = 0, grown = null;
    return {
        group,
        do(name) { act = name; since = 0; if (name !== 'eat') hopV = 4.6; },
        get busy() { return since < 2.2; },
        /** grow: 0 yavru, 1 tam boy. mood: ok, hungry, sleep */
        update(dt, { grow = 1, mood = 'ok', calm = false, lookX = 0, lookY = 0 }) {
            t += dt; since += dt;
            grown = grown === null || calm ? grow : mix(grown, grow, Math.min(1, dt * 2.5));
            const time = calm ? 0 : t, k = calm ? 1 : Math.min(1, dt * 9), eat = act === 'eat' && since < 1.9, love = act === 'love' && since < 1.8, sleep = mood === 'sleep' && !eat && !love, sad = mood === 'hungry' && !eat && !love;
            // Zıplama: yere değince ezilir
            hopV -= 19 * dt; hopY += hopV * dt; if (hopY <= 0) { if (hopV < -2.5) squash = 0.16; hopY = 0; hopV = 0; if (love && since < 1.1 && !calm) hopV = 3.4; }
            if (calm) hopY = 0;
            squash = mix(squash, 0, Math.min(1, dt * 9)); joy = mix(joy, love ? 1 : 0, k); droop = mix(droop, sad ? 1 : sleep ? 0.7 : 0, k * 0.5);
            const chew = eat && since > 0.5 ? Math.abs(Math.sin((since - 0.5) * 11)) : 0; open = mix(open, eat ? (since < 0.5 ? 1 : chew * 0.7) : love ? 0.9 : 0, calm ? 1 : Math.min(1, dt * 16));
            const breath = Math.sin(time * (sleep ? 1.3 : 2.3)) * 0.016, small = 1 - grown;
            body.position.y = base + hopY; body.scale.set(1 + breath + squash * 0.7, 1 - breath - squash - droop * 0.035, 1 + breath + squash * 0.5);
            body.rotation.set((lookY * 0.1 + droop * 0.12) * (1 - joy), lookX * 0.28 * (1 - droop) + Math.sin(time * 0.8) * 0.06, Math.sin(time * 1.4) * 0.025 + joy * Math.sin(time * 15) * 0.09 + (sleep ? 0.1 : 0));
            const reach = mix(0.72, 1, grown);
            arms.forEach((a, i) => { const s = i ? 1 : -1; a.scale.setScalar(reach); a.rotation.z = s * (0.35 + Math.sin(time * 1.9 + i) * 0.07 + joy * (1.5 + Math.sin(time * 15) * 0.3) + (eat ? 0.5 : 0) - droop * 0.2); a.rotation.x = eat ? -0.9 : 0; });
            feet.forEach((f, i) => { f.scale.setScalar(mix(0.86, 1, grown)); f.rotation.x = hopY > 0.05 ? 0.5 : 0; f.position.y = -look.tall + 0.06 + (joy > 0.3 && hopY === 0 ? Math.max(0, Math.sin(time * 15 + i * Math.PI)) * 0.06 : 0); });
            ears.forEach((e, i) => { const s = i ? 1 : -1; e.scale.setScalar(mix(0.78, 1, grown)); e.rotation.z = s * (look.ear.turn + Math.sin(time * 2.1 + i * 0.6) * 0.05 + joy * Math.sin(time * 15 + i) * 0.2 - droop * 0.35 * Math.sign(look.ear.turn) - clamp(hopV * 0.05, -0.3, 0.3)); });
            blink -= dt; if (blink < -0.13) blink = 1.8 + Math.random() * 3.4;
            const closed = sleep || love || (!calm && blink < 0) || (eat && chew > 0.3), big = es * mix(1.42, 1, ease(0, 0.6, grown));
            for (const e of eyes) { e.g.scale.setScalar(big); e.open.visible = !closed; e.shut.visible = closed; e.shut.rotation.z = love || eat ? 0 : Math.PI; e.open.position.set(lookX * 0.02, lookY * -0.02 - droop * 0.02, 0); }
            mouth.visible = open > 0.14; mouth.scale.setScalar(Math.max(0.1, open * 1.15)); smile.visible = !mouth.visible; smile.rotation.z = droop > 0.5 && sad ? Math.PI * 0.05 : Math.PI * 1.05; smile.position.y = my + (droop > 0.5 && sad ? -0.09 : 0); smile.scale.setScalar(mix(0.8, 1, grown));
            // Çalgı gençlikte filizlenir
            const show = mix(0.34, 1, ease(0.04, 0.62, grown)); top.scale.setScalar(show); top.rotation.z = Math.sin(time * 1.7) * 0.035 + joy * Math.sin(time * 18) * 0.13;
            cookie.visible = eat && since < 1.5;
            if (cookie.visible) { const p = ease(0, 0.5, since), m = mouth.position; cookie.position.set(m.x + (1 - p) * 1.3, base + m.y + (1 - p) * 0.9, m.z + 0.22); cookie.rotation.z = since * 2; cookie.scale.setScalar(1 - ease(0.55, 1.5, since) * 0.95); }
            const halo = ease(0.93, 1, grown);
            lights.forEach((l, i) => { const a = time * 0.7 + i * Math.PI * 0.4; l.visible = halo > 0.02; l.scale.setScalar(0.045 * halo * (1 + Math.sin(time * 3 + i * 2) * 0.3)); l.position.set(Math.cos(a) * 1.62, base + 0.25 + Math.sin(a * 2 + i) * 0.5, Math.sin(a) * 0.5 - 0.6); });
            shade.scale.x = (1 - Math.min(0.4, hopY * 0.5)) * mix(0.86, 1, 1 - small);
        }
    };
}
