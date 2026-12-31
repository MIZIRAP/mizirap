// bake.mjs'in tarayıcıda çalıştırdığı sahneler. Her PARTS girdisi bir resim döndürür.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.toneMapping = T.NoToneMapping;
const maker = new T.PMREMGenerator(renderer), room = maker.fromScene(new RoomEnvironment(), 0.03).texture;
const rnd = (() => { let s = 17; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

function shot(w, h, fill, { up = 40, half = 1, y = 0, env = 0.7, sun = 2.6, sunAt = [-3, 6, 4], soft = 7 } = {}) {
    renderer.setSize(w, h, false);
    renderer.setClearColor(0, 0);
    const scene = new T.Scene(), a = up * Math.PI / 180, cam = new T.OrthographicCamera(-half * w / h, half * w / h, half, -half, 0.1, 60);
    cam.position.set(0, y + Math.sin(a) * 20, Math.cos(a) * 20); cam.lookAt(0, y, 0);
    scene.environment = room; scene.environmentIntensity = env * 0.5;
    const light = new T.DirectionalLight(0xfff3e0, sun * 0.68);
    light.position.set(...sunAt); light.castShadow = true; light.shadow.mapSize.set(2048, 2048); light.shadow.radius = soft; light.shadow.normalBias = 0.02; light.shadow.bias = -0.0003;
    Object.assign(light.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 20 });
    scene.add(light);
    fill(scene, cam);
    scene.traverse(o => { if (o.isMesh && o.userData.quiet !== true) o.castShadow = o.receiveShadow = true; });
    renderer.render(scene, cam);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(renderer.domElement, 0, 0);
    return c;
}
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const texture = (c, color = true) => { const t = new T.CanvasTexture(c); if (color) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; };
const give = (c, quality) => ({ url: c.toDataURL('image/png'), quality });
/** Rengi olmayan ışık katmanı: ortası %50 gri, CSS'te hard-light ile herhangi bir rengin üstüne biner */
function neutral(c, level, gain = 1) {
    const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const v = Math.max(0, Math.min(255, 128 + ((p[i] + p[i + 1] + p[i + 2]) / 3 - level) * gain)); p[i] = p[i + 1] = p[i + 2] = v; }
    g.putImageData(d, 0, 0);
    return c;
}
/** Ortadaki yüzeyin olağan parlaklığı: tek noktaya değil ortancaya bakılır, parıltıya denk gelmesin */
const levelOf = (c) => { const q = Math.round(c.width / 4), p = c.getContext('2d').getImageData(q, q, q * 2, q * 2).data, l = []; for (let i = 0; i < p.length; i += 16) l.push((p[i] + p[i + 1] + p[i + 2]) / 3); return l.sort((a, b) => a - b)[l.length >> 1]; };

// ---------- Dokular ----------
function wood([base, light, dark], w, h, rings, knots, fine = 1) {
    return canvas(w, h, (g) => {
        g.fillStyle = base; g.fillRect(0, 0, w, h);
        const eyes = Array.from({ length: knots }, () => [rnd() * w, rnd() * h, h * (0.03 + rnd() * 0.04)]);
        for (let i = 0; i < rings; i++) {
            const y0 = rnd() * h, amp = h * (0.008 + rnd() * 0.02), bend = rnd() * 6.28, thin = rnd() < 0.75;
            g.strokeStyle = rnd() < 0.42 ? light : dark; g.globalAlpha = thin ? 0.08 + rnd() * 0.15 : 0.13 + rnd() * 0.16; g.lineWidth = (thin ? 0.6 + rnd() * 1.4 : 3 + rnd() * 7) * fine;
            for (const dy of [-h, 0, h]) { g.beginPath(); for (let x = 0; x <= w; x += 8) { let y = y0 + dy + Math.sin(x / w * Math.PI * 2 + bend) * amp + Math.sin(x / w * Math.PI * 4 + bend * 2) * amp * 0.4; for (const [ex, ey, r] of eyes) { const dx = (x - ex) / (r * 3.6), d = y - ey; y += Math.sign(d || 1) * r * Math.exp(-dx * dx) * Math.exp(-Math.abs(d) / (r * 2.4)); } g[x ? 'lineTo' : 'moveTo'](x, y); } g.stroke(); }
        }
        for (const [x, y, r] of eyes) for (let k = 4; k > 0; k--) { g.globalAlpha = 0.2; g.fillStyle = dark; g.beginPath(); g.ellipse(x, y, r * 0.4 * k, r * 0.19 * k, 0, 0, 7); g.fill(); }
        // Gözenekler
        g.fillStyle = dark; for (let i = 0; i < w * h / 420; i++) { g.globalAlpha = 0.1 + rnd() * 0.12; g.fillRect(rnd() * w, rnd() * h, 4 + rnd() * 12, 1); }
        g.globalAlpha = 1;
    });
}
function speckle(base, tones, size, dots, r, blots = 0) {
    return canvas(size, size, (g) => {
        g.fillStyle = base; g.fillRect(0, 0, size, size);
        const wrap = (x, y, q, f) => { for (const a of [-size, 0, size]) for (const b of [-size, 0, size]) if (x + a > -q && x + a < size + q && y + b > -q && y + b < size + q) f(x + a, y + b); };
        for (let i = 0; i < blots; i++) { const q = size * (0.08 + rnd() * 0.16); wrap(rnd() * size, rnd() * size, q, (a, b) => { const s = g.createRadialGradient(a, b, 0, a, b, q); s.addColorStop(0, tones[i % tones.length]); s.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.2; g.fillStyle = s; g.fillRect(a - q, b - q, q * 2, q * 2); }); }
        for (let i = 0; i < dots; i++) { const q = r * (0.35 + rnd()); g.globalAlpha = 0.15 + rnd() * 0.35; g.fillStyle = tones[Math.floor(rnd() * tones.length)]; wrap(rnd() * size, rnd() * size, q, (a, b) => { g.beginPath(); g.arc(a, b, q, 0, 7); g.fill(); }); }
        g.globalAlpha = 1;
    });
}

// ---------- Satranç taşları ----------
const turned = (pts) => { const out = []; pts.forEach(([x, y, sharp], i) => { const p = pts[i - 1]; if (p && !sharp) { const n = 8; for (let k = 1; k <= n; k++) { const t = k / n, e = t * t * (3 - 2 * t); out.push(new T.Vector2(p[0] + (x - p[0]) * e, p[1] + (y - p[1]) * t)); } } else out.push(new T.Vector2(x, y)); }); return new T.LatheGeometry(out, 72); };
const foot = (r) => [[0.001, 0], [r, 0, 1], [r * 1.02, 0.05], [r * 1.02, 0.12], [r * 0.93, 0.17], [r * 0.95, 0.21], [r * 0.9, 0.27], [r * 0.66, 0.36]];
const collar = (r, y) => [[r * 1.5, y + 0.02], [r * 1.55, y + 0.06], [r * 1.2, y + 0.1], [r * 1.28, y + 0.13], [r * 1.02, y + 0.17]];
function pieceMesh(kind, mat, dark) {
    const g = new T.Group(), put = (geo, x = 0, y = 0, z = 0, m = mat) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    if (kind === 'p') { put(turned([...foot(0.42), [0.15, 0.72], ...collar(0.15, 0.72), [0.1, 0.92]])); put(new T.SphereGeometry(0.235, 48, 32), 0, 1.08); }
    if (kind === 'r') {
        put(turned([...foot(0.46), [0.26, 0.92], ...collar(0.24, 0.92), [0.27, 1.1], [0.34, 1.16], [0.34, 1.24, 1], [0.001, 1.24, 1]]));
        for (let i = 0; i < 6; i++) { const s = new T.Shape(), a = i / 6 * 6.283, w = 0.33; s.absarc(0, 0, 0.35, a - w, a + w); s.absarc(0, 0, 0.215, a + w, a - w, true); put(new T.ExtrudeGeometry(s, { depth: 0.15, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 14 }).rotateX(-Math.PI / 2), 0, 1.235); }
        put(new T.CylinderGeometry(0.2, 0.2, 0.01, 40), 0, 1.243, 0, dark);
    }
    if (kind === 'b') {
        put(turned([...foot(0.45), [0.16, 0.95], ...collar(0.16, 0.95), [0.13, 1.14], [0.225, 1.26], [0.235, 1.36], [0.19, 1.5], [0.1, 1.62], [0.05, 1.67], [0.001, 1.68]])); put(new T.SphereGeometry(0.075, 32, 20), 0, 1.72);
        const cut = put(new RoundedBoxGeometry(0.045, 0.27, 0.3, 3, 0.02), 0.09, 1.47, 0.12, dark); cut.rotation.z = -0.55;
    }
    if (kind === 'q') {
        put(turned([...foot(0.48), [0.17, 1.12], ...collar(0.17, 1.12), [0.15, 1.32], [0.22, 1.5], [0.32, 1.66], [0.31, 1.68, 1], [0.24, 1.63, 1], [0.12, 1.69], [0.001, 1.71]]));
        for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + 0.17; put(new T.SphereGeometry(0.062, 24, 16), Math.cos(a) * 0.3, 1.7, Math.sin(a) * 0.3); }
        put(new T.SphereGeometry(0.095, 32, 20), 0, 1.79);
    }
    if (kind === 'k') {
        put(turned([...foot(0.49), [0.18, 1.18], ...collar(0.18, 1.18), [0.16, 1.38], [0.21, 1.55], [0.28, 1.7], [0.27, 1.74], [0.17, 1.82], [0.001, 1.86]]));
        put(new RoundedBoxGeometry(0.075, 0.33, 0.07, 4, 0.02), 0, 2.0); put(new RoundedBoxGeometry(0.24, 0.075, 0.07, 4, 0.02), 0, 2.04);
    }
    if (kind === 'n') {
        put(turned([...foot(0.46), [0.3, 0.42], [0.31, 0.47, 1], [0.001, 0.5, 1]]));
        const s = new T.Shape();
        s.moveTo(0.3, 0.42); s.bezierCurveTo(0.42, 0.9, 0.4, 1.3, 0.1, 1.55); s.lineTo(0.06, 1.74); s.lineTo(-0.06, 1.57); s.bezierCurveTo(-0.2, 1.53, -0.27, 1.42, -0.33, 1.28); s.bezierCurveTo(-0.42, 1.14, -0.5, 1.07, -0.5, 0.98); s.bezierCurveTo(-0.5, 0.88, -0.4, 0.84, -0.33, 0.9); s.bezierCurveTo(-0.24, 0.98, -0.16, 0.98, -0.07, 0.99); s.bezierCurveTo(-0.08, 0.82, -0.28, 0.72, -0.29, 0.42); s.closePath();
        put(new T.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.1, bevelSegments: 10, curveSegments: 24 }).translate(0, 0, -0.08));
        for (let i = 0; i < 6; i++) { const m = put(new RoundedBoxGeometry(0.13, 0.055, 0.2, 3, 0.02), 0.33 - Math.max(0, i - 2) ** 2 * 0.018, 0.72 + i * 0.145, 0); m.rotation.z = 0.12 + i * 0.13; }
        put(new T.SphereGeometry(0.032, 16, 12), -0.19, 1.32, 0.165, dark); put(new T.SphereGeometry(0.02, 12, 8), -0.43, 1.0, 0.16, dark);
        g.rotation.y = -0.22;
    }
    return g;
}
const softBlob = () => { const t = texture(canvas(128, 128, (g) => { const s = g.createRadialGradient(64, 64, 6, 64, 64, 64); s.addColorStop(0, 'rgba(0,0,0,.8)'); s.addColorStop(0.5, 'rgba(0,0,0,.42)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(0, 0, 128, 128); })); const m = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.userData.quiet = true; return m; };

const flat = { up: 90, half: 0.5 };
window.PARTS = {
    pieces() {
        const S = 352, out = document.createElement('canvas'); out.width = S * 6; out.height = S * 2;
        [['w', 0xF6E4C2, 0x7A5A38, 0.72, 2.7], ['b', 0x1F1A22, 0xC9B48C, 1.35, 3.2]].forEach(([, color, ink, env, sun], row) => 'kqrbnp'.split('').forEach((kind, i) => {
            const c = shot(S, S, (scene) => {
                const mat = new T.MeshPhysicalMaterial({ color, roughness: row ? 0.34 : 0.42, clearcoat: 0.8, clearcoatRoughness: 0.16 }), dark = new T.MeshStandardMaterial({ color: ink, roughness: 0.7 });
                const b = softBlob(); b.position.set(0.1, 0.001, 0); b.scale.set(1.75, 1, 1.5); const body = pieceMesh(kind, mat, dark); body.scale.set(1.3, 1, 1.3); scene.add(b, body);
                if (row) { const rim = new T.DirectionalLight(0xbfd4ff, 1.5); rim.position.set(4, 4, -3); scene.add(rim); }
            }, { up: 38, half: 1.16, y: 0.8, env, sun, sunAt: [-3, 5, 4.4] });
            // İnce koyu çizgi: fildişi taş açık karede, abanoz taş koyu karede kaybolmasın
            const g = out.getContext('2d'); g.filter = row ? 'drop-shadow(0 0 2.5px rgba(255,226,180,.65))' : 'drop-shadow(0 0 2.5px rgba(52,24,4,.95))'; g.drawImage(c, i * S, row * S); g.filter = 'none';
        }));
        return give(out, 86);
    },
    // İskambilin papaz, kız ve valesi: kırmızı ve siyah lake
    court() {
        const S = 240, out = document.createElement('canvas'); out.width = S * 3; out.height = S * 2;
        [[0xB3122B, 0xF1C45C, 0.9, 3], [0x2A2733, 0xF1C45C, 1.4, 3.4]].forEach(([color, ink, env, sun], row) => 'kqn'.split('').forEach((kind, i) => out.getContext('2d').drawImage(shot(S, S, (scene) => {
            const mat = new T.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }), dark = new T.MeshStandardMaterial({ color: ink, roughness: 0.3, metalness: 0.7 }), body = pieceMesh(kind, mat, dark), b = softBlob();
            body.scale.set(1.35, 1, 1.35); b.position.y = 0.001; b.scale.set(1.8, 1, 1.5); scene.add(b, body);
        }, { up: 30, half: 1.2, y: 0.88, env, sun, sunAt: [-3, 5, 4.4] }), i * S, row * S)));
        return give(out, 86);
    },
    // Renksiz ışık katmanları (hard-light)
    ball() {
        const c = shot(256, 256, (scene) => scene.add(new T.Mesh(new T.SphereGeometry(0.985, 96, 64), new T.MeshPhysicalMaterial({ color: 0x8a8a8a, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.03 }))), { up: 30, half: 1, env: 1.05, sun: 2.4, sunAt: [-3, 6, 5] });
        return give(neutral(c, levelOf(c), 1.25), 88);
    },
    tile() {
        const c = shot(320, 320, (scene) => { const m = new T.Mesh(new RoundedBoxGeometry(1.94, 0.6, 1.94, 10, 0.2), new T.MeshPhysicalMaterial({ color: 0x8f8f8f, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.18 })); m.position.z = -0.06; scene.add(m); }, { up: 74, half: 1, env: 0.75, sun: 2.3, sunAt: [-2.4, 6, 2.2] });
        return give(neutral(c, levelOf(c), 1.45), 88);
    },
    block() {
        const c = shot(192, 192, (scene) => { const m = new T.Mesh(new RoundedBoxGeometry(1.98, 0.9, 1.98, 8, 0.13), new T.MeshPhysicalMaterial({ color: 0x8f8f8f, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 })); m.position.z = -0.02; scene.add(m); }, { up: 72, half: 1, env: 0.8, sun: 2.4, sunAt: [-2.6, 6, 2.4] });
        return give(neutral(c, levelOf(c), 1.5), 88);
    },
    // Mayın tarlası
    grass() {
        const S = 256, out = document.createElement('canvas'); out.width = S * 2; out.height = S;
        [['#86CC45', ['#A9E268', '#5FA52C', '#C3EF86']], ['#74BB38', ['#97D45A', '#4F9424', '#AFE070']]].forEach(([base, tones], k) => {
            const top = texture(speckle(base, tones, 256, 1500, 3.2, 10)), soil = texture(speckle('#8A5B31', ['#A9733F', '#5F3C1C', '#C08A52'], 128, 500, 3, 4));
            const c = shot(S, S, (scene) => {
                const turf = new T.Mesh(new RoundedBoxGeometry(1.95, 0.5, 1.95, 8, 0.17), new T.MeshStandardMaterial({ map: top, roughness: 0.75 })), ground = new T.Mesh(new RoundedBoxGeometry(1.92, 0.7, 1.92, 6, 0.12), new T.MeshStandardMaterial({ map: soil, roughness: 0.9 }));
                turf.position.y = 0.2; ground.position.y = -0.18; scene.add(turf, ground);
                const blade = new T.ConeGeometry(0.02, 0.2, 4), green = new T.MeshStandardMaterial({ color: tones[0], roughness: 0.8 }), deep = new T.MeshStandardMaterial({ color: tones[1], roughness: 0.8 });
                for (let i = 0; i < 46; i++) { const b = new T.Mesh(blade, i % 3 ? green : deep); b.position.set((rnd() - 0.5) * 1.6, 0.5, (rnd() - 0.5) * 1.6); b.rotation.set(rnd() * 0.7 - 0.1, 0, rnd() * 0.7 - 0.35); scene.add(b); }
            }, { up: 66, half: 1.02, y: 0.03, env: 0.75, sun: 2.4, sunAt: [-2.6, 6, 2.4], soft: 4 });
            out.getContext('2d').drawImage(c, k * S, 0);
        });
        return give(out, 82);
    },
    dirt: () => give(speckle('#E4CCA0', ['#F2DFBC', '#C9AB78', '#B8965F', '#F8EAD0'], 512, 1700, 4.4, 26), 72),
    mine() {
        return give(shot(256, 256, (scene) => {
            const iron = new T.MeshPhysicalMaterial({ color: 0x2C313B, roughness: 0.34, metalness: 0.55, clearcoat: 0.7, clearcoatRoughness: 0.2 }), tip = new T.MeshStandardMaterial({ color: 0x59616E, roughness: 0.3, metalness: 0.8 }), b = softBlob();
            b.position.y = -0.62; b.scale.set(1.9, 1, 1.7); scene.add(b, new T.Mesh(new T.SphereGeometry(0.6, 64, 40), iron));
            const band = new T.Mesh(new T.TorusGeometry(0.6, 0.035, 12, 64).rotateX(Math.PI / 2), tip); scene.add(band);
            for (const [lat, n] of [[0, 6], [0.8, 5], [-0.75, 5], [1.57, 1]]) for (let i = 0; i < n; i++) { const a = i / n * 6.283 + lat, d = new T.Vector3(Math.cos(lat) * Math.cos(a), Math.sin(lat), Math.cos(lat) * Math.sin(a)), s = new T.Mesh(new T.CylinderGeometry(0.05, 0.085, 0.24, 18), tip); s.position.copy(d).multiplyScalar(0.7); s.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d); const cap = new T.Mesh(new T.SphereGeometry(0.06, 18, 12), tip); cap.position.copy(d).multiplyScalar(0.83); scene.add(s, cap); }
            const lamp = new T.Mesh(new T.SphereGeometry(0.11, 24, 16), new T.MeshStandardMaterial({ color: 0xFF3A2E, emissive: 0xE01810, emissiveIntensity: 0.8, roughness: 0.2 })); lamp.position.set(-0.17, 0.42, 0.42); scene.add(lamp);
        }, { up: 38, half: 1, env: 1.1, sun: 3 }), 84);
    },
    flag() {
        return give(shot(256, 256, (scene) => {
            const g = new T.PlaneGeometry(0.98, 0.66, 40, 20), p = g.attributes.position;
            for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.49, y = p.getY(i); p.setY(i, y * (1 - x * 0.82)); p.setZ(i, Math.sin(x * 6.4) * 0.085 * Math.min(1, x * 2)); }
            g.computeVertexNormals();
            const cloth = new T.Mesh(g, new T.MeshPhysicalMaterial({ color: 0xE4231F, roughness: 0.5, side: T.DoubleSide, sheen: 0.4 })); cloth.position.set(0.24, 1.02, 0);
            const pole = new T.Mesh(new T.CylinderGeometry(0.04, 0.045, 1.5, 20), new T.MeshStandardMaterial({ color: 0xF0E3C8, roughness: 0.45 })), knob = new T.Mesh(new T.SphereGeometry(0.075, 24, 16), new T.MeshStandardMaterial({ color: 0xF6BE3A, roughness: 0.2, metalness: 0.8 })), foot2 = new T.Mesh(new T.SphereGeometry(0.24, 32, 16, 0, 6.3, 0, 1.57).scale(1, 0.5, 1), new T.MeshStandardMaterial({ color: 0x8A5B31, roughness: 0.9 })), b = softBlob();
            pole.position.set(-0.27, 0.72, 0); knob.position.set(-0.27, 1.5, 0); foot2.position.set(-0.27, 0, 0); b.position.set(-0.12, 0.002, 0); b.scale.set(1.1, 1, 0.9);
            scene.add(b, cloth, pole, knob, foot2);
        }, { up: 24, half: 0.98, y: 0.72, env: 0.8, sun: 2.8 }), 86);
    },
    // Ahşaplar ve masa
    walnut: () => give(wood(['#7D4A26', '#A66A3A', '#4A2611'], 1024, 512, 190, 2), 74),
    maple: () => give(wood(['#EFD9B0', '#FAEBCB', '#CFA974'], 1024, 512, 150, 1), 70),
    cherry: () => give(wood(['#AD7143', '#C98D5B', '#7E4A25'], 1024, 512, 170, 1), 72),
    felt: () => give(canvas(512, 512, (g) => {
        g.drawImage(speckle('#1E8455', ['#2A9966', '#14693F', '#35A873'], 512, 9000, 1.7, 14), 0, 0);
        // Kumaş lifleri
        for (let i = 0; i < 5200; i++) { const x = rnd() * 512, y = rnd() * 512, a = rnd() * 6.28, l = 4 + rnd() * 8; g.globalAlpha = 0.09 + rnd() * 0.12; g.strokeStyle = rnd() < 0.5 ? '#7FD6A8' : '#0A4A2C'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.6 + 2, y + Math.sin(a) * l * 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    }), 66),
    // Kabartma yaldızlı kart sırtı
    cardback() {
        const W = 400, H = 560, art = (g, bump) => {
            const gold = bump ? '#fff' : '#E9B94E'; g.fillStyle = bump ? '#000' : '#8E1430'; g.fillRect(0, 0, W, H);
            if (!bump) { const s = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 330); s.addColorStop(0, '#CB1F42'); s.addColorStop(1, '#84102A'); g.fillStyle = s; g.fillRect(0, 0, W, H); }
            g.save(); g.beginPath(); g.roundRect(34, 34, W - 68, H - 68, 20); g.clip();
            g.strokeStyle = bump ? '#666' : 'rgba(233,185,78,.5)'; g.lineWidth = 3.4;
            for (let i = -H; i < W + H; i += 34) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.moveTo(i, H); g.lineTo(i + H, 0); g.stroke(); }
            g.fillStyle = gold; for (let y = 0; y < H + 34; y += 34) for (let x = (y / 34 % 2) * 17 - 17 + 8; x < W + 34; x += 34) { g.beginPath(); g.arc(x, y + 8, 3.2, 0, 7); g.fill(); }
            g.restore();
            g.strokeStyle = gold; g.lineWidth = 7; g.beginPath(); g.roundRect(32, 32, W - 64, H - 64, 22); g.stroke(); g.lineWidth = 3; g.beginPath(); g.roundRect(44, 44, W - 88, H - 88, 14); g.stroke();
            // Ortadaki madalyon
            const cx = W / 2, cy = H / 2; g.fillStyle = bump ? '#222' : '#7A0F28'; g.beginPath(); g.arc(cx, cy, 86, 0, 7); g.fill(); g.lineWidth = 7; g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 72, 0, 7); g.stroke();
            g.fillStyle = gold; for (let i = 0; i < 8; i++) { g.save(); g.translate(cx, cy); g.rotate(i * Math.PI / 4); g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(i % 2 ? 11 : 18, i % 2 ? -26 : -36, 0, i % 2 ? -46 : -64); g.quadraticCurveTo(i % 2 ? -11 : -18, i % 2 ? -26 : -36, 0, -8); g.fill(); g.restore(); }
            g.beginPath(); g.arc(cx, cy, 11, 0, 7); g.fill();
        };
        const color = texture(canvas(W, H, g => art(g, false))), bump = texture(canvas(W, H, g => { g.filter = 'blur(1.2px)'; art(g, true); }), false), metal = texture(canvas(W, H, g => art(g, true)), false);
        return give(shot(W, H, (scene) => { const m = new T.Mesh(new T.PlaneGeometry(W / H, 1).rotateX(-Math.PI / 2), new T.MeshPhysicalMaterial({ map: color, bumpMap: bump, bumpScale: 5, roughness: 0.38, metalness: 0.55, metalnessMap: metal, clearcoat: 0 })); scene.add(m); }, { ...flat, env: 0.55, sun: 4, sunAt: [-4, 5, -3] }), 80);
    },
    // Hafıza kartının mücevherli sırtı
    gem() {
        return give(shot(400, 400, (scene) => {
            const add = (geo, mat, y, turn = 0) => { const m = new T.Mesh(geo, mat); m.position.y = y; m.rotation.y = turn; scene.add(m); return m; };
            add(new RoundedBoxGeometry(1.96, 0.5, 1.96, 12, 0.22), new T.MeshPhysicalMaterial({ color: 0xF4EBDD, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2 }), 0);
            add(new RoundedBoxGeometry(1.66, 0.3, 1.66, 10, 0.14), new T.MeshPhysicalMaterial({ color: 0xE8536A, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.1 }), 0.14);
            const gold = new T.MeshStandardMaterial({ color: 0xF5B93A, roughness: 0.22, metalness: 0.85 });
            add(new T.TorusGeometry(0.5, 0.045, 16, 72).rotateX(Math.PI / 2), gold, 0.3); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const s = add(new T.SphereGeometry(0.065, 24, 16), gold, 0.29); s.position.x = x * 0.64; s.position.z = z * 0.64; }
            const stone = new T.OctahedronGeometry(0.36, 0).scale(1, 0.75, 1), f = stone.index ? stone.toNonIndexed() : stone; f.computeVertexNormals();
            add(f, new T.MeshPhysicalMaterial({ color: 0xFFC93D, roughness: 0.06, metalness: 0.1, clearcoat: 1, flatShading: true }), 0.34, 0);
        }, { up: 74, half: 1.02, y: 0.02, env: 0.8, sun: 2.5, sunAt: [-2.4, 6, 2.2] }), 84);
    }
};
