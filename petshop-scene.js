// Pati Dükkânı'nın sahnesi: oda, küvet, mama köşesi, müşteriler, bakım yakın çekimi ve etkiler. Kurallar petshop-core.js dosyasındadır.
import * as T from "./assets/vendor/three-lite.js";
import { ACHES, COOP, DOOR, FRIENDS, HENS, MEET, NESTS, NOOKS, PENS, STATIONS, STEPS, YARD, brush, indoorOf, shelfRoom } from "./petshop-core.js";
import { BREEDS, Hen, PEOPLE, Person, makePet, petShape } from "./petshop-pets.js";
import { Kit, blobMaterial, flat, grainTexture, studio, woodTexture } from "./game-light.js";
import { fresh } from "./squad-models.js";
import { LEVELS as DETAIL, canvas, getRenderer, glowMap, smokeMap } from "./squad-scene.js";

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const HALF_WIDTH = 3.6;
const NEUTRAL = 7;               // three.js NeutralToneMapping: beyazlar ve pastel renkler grileşmez
const COAT = [12, 8, 0, 0];      // görüntü düzeyine göre tüy katmanı sayısı
const MEDICAL = new Set(['el', 'stetoskop', ...Object.values(ACHES).map(a => a.tool)]);
const FUR = Object.fromEntries(Object.entries(BREEDS).map(([id, b]) => [id, b.hair]));
const photos = new Map();
export const OWNERS = Object.keys(PEOPLE).filter(n => n !== 'bakici' && n !== 'cirak');
/** Gövdeler oyundan önce sırayla yontulur; aralarda ekran donmaz */
export async function warm() { for (const b of FRIENDS.slice(0, 4)) { petShape(b); await new Promise(r => setTimeout(r)); } }
/** Günün gelecek cinsleri sabah ekranında, teker teker yontulur */
export const sculptLater = (list, alive) => { const next = () => { const b = list.shift(); if (!b || !alive()) return; petShape(b); setTimeout(next, 90); }; setTimeout(next, 500); };
const APRONS = { yesil: 0x2FA38E, mercan: 0xEF6F5C, mavi: 0x3F86DC, mor: 0x8F5CD0 };

const C = { cream: 0xF6E9D2, mint: 0x8FCFBE, deep: 0x3E9C8C, wood: 0xB97F4C, dark: 0x7A4E2C, pale: 0xE2B987, white: 0xFBF8F2, coral: 0xEF7F68, sun: 0xF6C04E, blue: 0x5FA8E0, lilac: 0xA98BE0, leaf: 0x5DA84C, steel: 0xB9C4CC };
/** Köşeleri yumuşak kutu; merkezi ortada */
function soft(w, h, d, r = 0.05) {
    r = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
    const s = new T.Shape(), x = w / 2 - r, y = h / 2 - r, q = r * 0.55;
    s.moveTo(-x, -y - q); s.lineTo(x, -y - q); s.quadraticCurveTo(x + q, -y - q, x + q, -y); s.lineTo(x + q, y); s.quadraticCurveTo(x + q, y + q, x, y + q); s.lineTo(-x, y + q); s.quadraticCurveTo(-x - q, y + q, -x - q, y); s.lineTo(-x - q, -y); s.quadraticCurveTo(-x - q, -y - q, -x, -y - q);
    return new T.ExtrudeGeometry(s, { depth: Math.max(0.001, d - r * 2), bevelEnabled: true, bevelThickness: r, bevelSize: r - q, bevelSegments: 2, curveSegments: 3 }).translate(0, 0, -d / 2 + r);
}
const tube = (r1, r2, h, n = 20) => new T.CylinderGeometry(r1, r2, h, n), orb = (r) => new T.SphereGeometry(r, 16, 12);

export function createScene(stage, day) {
    let run = day;
    const { rooms } = day.shop, B = day.bottom, IN = indoorOf(rooms), END = IN + (rooms.bahce ? 1.1 : 1.6), LONG = END + 6.3, MID = (END - 6.3) / 2, SEATS = day.seats;
    const renderer = getRenderer(), scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 1, 0.3, 80), trash = [], keep = (x) => { trash.push(x); return x; };
    const oldTone = [renderer.toneMapping, renderer.toneMappingExposure]; renderer.toneMapping = NEUTRAL; renderer.toneMappingExposure = 1.12;
    scene.background = new T.Color(0xBFE3EA);
    studio(renderer, scene, { name: 'petshop', intensity: 0.46, wall: 0xF6E6CE, floor: 0xC99B6B });
    scene.add(new T.HemisphereLight(0xFFFAF2, 0xD2B08C, 1.15));
    const sun = new T.DirectionalLight(0xFFF0DC, 1.75);
    sun.position.set(-4.5, 10, 5.5); sun.castShadow = true; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.025;
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 8, bottom: -8, near: 1, far: 26 });
    scene.add(sun, sun.target);
    const std = (o) => keep(new T.MeshStandardMaterial(o)), plain = (o) => keep(new T.MeshBasicMaterial(o)), painted = std({ vertexColors: true, roughness: 0.62 }), glossy = std({ vertexColors: true, roughness: 0.22 });
    const add = (geo, mat, x = 0, y = 0, z = 0, shadow = true) => { const m = new T.Mesh(keep(geo), mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m; };
    const kit = (fill, mat = painted, x = 0, y = 0, z = 0, shadow = true) => { const k = new Kit(); fill(k); return add(k.build(), mat, x, y, z, shadow); };
    const paintOn = (w, h, draw) => { const m = keep(canvas(w, h, draw)); m.anisotropy = 4; return m; };

    const dummy = new T.Object3D(), tint = new T.Color(), white = new T.Color(1, 1, 1), quad = keep(new T.PlaneGeometry(1, 1));
    const many = (geo, mat, count, order = 0, color = false) => { const m = new T.InstancedMesh(geo, mat, count); m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.renderOrder = order; if (color) for (let i = 0; i < count; i++) m.setColorAt(i, white); m.count = 0; scene.add(m); trash.push(m); return m; };
    const put = (mesh, color) => { if (mesh.count >= mesh.instanceMatrix.count) return; dummy.updateMatrix(); mesh.setMatrixAt(mesh.count, dummy.matrix); if (color !== undefined && mesh.instanceColor) mesh.setColorAt(mesh.count, tint.set(color)); mesh.count++; };
    // Bakım kamerasının önüne gelebilen yüksek eşyalar: [duvarının z'si, parçaları]. Kamera ardındayken gizlenir
    const tall = [], mayHide = (z, ...m) => tall.push([z, m]);
    const kitOf = (fill) => { const k = new Kit(); fill(k); return keep(k.build()); };

    // ---------- Oda ----------
    const wood = keep(woodTexture(['#D3A06B', '#E2B482', '#B8814E'], { w: 512, h: 512, seed: 21, rings: 60, knots: 3 }));
    const planks = paintOn(1024, 1024, (g) => { const im = wood.image; for (let i = 0; i < 8; i++) for (let k = -1; k < 3; k++) { const y = k * 512 + (i * 197) % 512; g.save(); g.translate(i * 128, y); g.rotate(Math.PI / 2); g.scale(1, -1); g.drawImage(im, 0, (i * 97 + k * 53) % 380, 512, 128, 0, 0, 512, 128); g.restore(); g.fillStyle = `rgba(${(i + k) % 2 ? '90,50,20' : '255,225,180'},${0.05 + (i * 3 + k + 3) % 4 * 0.03})`; g.fillRect(i * 128, y, 128, 512); g.fillStyle = 'rgba(70,38,16,.5)'; g.fillRect(i * 128, y, 128, 3); } g.fillStyle = 'rgba(70,38,16,.45)'; for (let i = 0; i < 8; i++) g.fillRect(i * 128, 0, 3, 1024); });
    planks.wrapS = planks.wrapT = T.RepeatWrapping; planks.repeat.set(1.6, 2.2 * LONG / 12.6);
    const ground = add(new T.PlaneGeometry(9.2, LONG).rotateX(-Math.PI / 2), std({ map: planks, color: 0xF1F0F6, roughness: 0.48 }), 0, 0, MID, false).material, paper = [];
    const pattern = paintOn(512, 512, (g) => { g.fillStyle = '#FBEFD9'; g.fillRect(0, 0, 512, 512); g.fillStyle = 'rgba(239,176,120,.26)'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const a = x * 128 + (y % 2) * 64 + 32, b = y * 128 + 64; for (const [i, k, r, s] of [[0, 8, 15, 12], [-19, -8, 7, 9], [-7, -19, 7, 9], [8, -19, 7, 9], [20, -8, 7, 9]]) for (const o of [0, -512]) { g.beginPath(); g.ellipse(a + i + o, b + k, r, s, 0, 0, 7); g.fill(); } } });
    pattern.wrapS = pattern.wrapT = T.RepeatWrapping;
    const wall = (w, x, z, turn, cut) => {
        // Duvar: üstte desenli kâğıt, altta yağlı boya lambri
        const map = keep(pattern.clone()); map.repeat.set(w / 2.6, 1); map.needsUpdate = true;
        const s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, 3); s.lineTo(-w / 2, 3);
        for (const [a, b, c, d] of cut) { const o = new T.Shape(); o.moveTo(a, b); o.lineTo(a, d); o.lineTo(c, d); o.lineTo(c, b); s.holes.push(o); }
        const g = new T.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false }), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / 3);
        const m = add(g, std({ map, roughness: 0.9 }), x, 0, z); m.rotation.y = turn; paper.push({ mat: m.material, wide: w / 2.6 }); return m;
    };
    wall(9.2, 0, -6.3, 0, [[0.85, 0, 2.15, 2.25], [-3.7, 1.15, -1.4, 2.5]]); wall(LONG, -4.6, MID, Math.PI / 2, []); wall(LONG, 4.6, MID, -Math.PI / 2, []);
    kit(k => {
        for (const [x, w] of [[-1.87, 5.4], [3.4, 2.36]]) { k.add(soft(w, 0.92, 0.07, 0.02), C.mint, x, 0.46, -6.1).add(soft(w, 0.08, 0.13, 0.03), C.white, x, 0.95, -6.09).add(soft(w, 0.14, 0.11, 0.03), C.white, x, 0.07, -6.08); for (let i = 0; i < w / 0.36 - 0.5; i++) k.add(soft(0.03, 0.72, 0.03, 0.01), 0x7BBFAD, x - w / 2 + 0.25 + i * 0.36, 0.5, -6.06); }
        for (const s of [-1, 1]) k.add(soft(0.07, 0.92, LONG - 0.4, 0.02), C.mint, s * 4.4, 0.46, MID).add(soft(0.13, 0.08, LONG - 0.4, 0.03), C.white, s * 4.39, 0.95, MID).add(soft(0.11, 0.14, LONG - 0.4, 0.03), C.white, s * 4.38, 0.07, MID);
        k.add(soft(9.3, 0.14, 0.24, 0.04), C.white, 0, 3, -6.2);
        // Pencere ve kapı çerçevesi
        k.add(soft(2.56, 0.12, 0.26, 0.03), C.white, -2.55, 1.12, -6.12).add(soft(2.5, 0.1, 0.2, 0.03), C.white, -2.55, 2.53, -6.14); for (const x of [-3.72, -2.55, -1.38]) k.add(soft(x === -2.55 ? 0.06 : 0.1, 1.45, 0.18, 0.03), C.white, x, 1.82, -6.14); k.add(soft(2.36, 0.05, 0.1, 0.02), C.white, -2.55, 1.9, -6.14);
        for (const x of [0.8, 2.2]) k.add(soft(0.13, 2.32, 0.28, 0.04), C.wood, x, 1.16, -6.13); k.add(soft(1.54, 0.14, 0.28, 0.04), C.wood, 1.5, 2.32, -6.13);
    });
    // Dışarısı: gökyüzü, tepeler, ağaçlar
    const out = paintOn(512, 256, (g) => { const f = g.createLinearGradient(0, 0, 0, 256); f.addColorStop(0, '#8FD2F0'); f.addColorStop(1, '#E9F7F2'); g.fillStyle = f; g.fillRect(0, 0, 512, 256); g.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, r] of [[90, 60, 24], [120, 52, 30], [152, 62, 22], [360, 84, 20], [386, 76, 26], [414, 86, 18]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.fillStyle = '#9CCB6B'; g.beginPath(); g.ellipse(130, 260, 230, 80, 0, 0, 7); g.fill(); g.fillStyle = '#83B856'; g.beginPath(); g.ellipse(410, 265, 210, 74, 0, 0, 7); g.fill(); for (const [x, y, r] of [[60, 178, 26], [96, 188, 20], [330, 186, 24], [470, 180, 30]]) { g.fillStyle = '#5E9A44'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#8A5A34'; g.fillRect(x - 3, y + r - 4, 6, 22); } });
    add(new T.PlaneGeometry(9, 4), plain({ map: out, toneMapped: false }), 0, 1.5, -6.75, false);
    const door = kit(k => { k.add(soft(1.26, 2.2, 0.07, 0.03), C.coral, 0.63, 1.1, 0).add(soft(0.92, 1.1, 0.09, 0.03), 0xCDEBF2, 0.63, 1.46, 0).add(orb(0.05), C.sun, 1.1, 1, 0.07).add(soft(0.92, 0.42, 0.09, 0.03), 0xF59A84, 0.63, 0.48, 0); }, painted, 0.87, 0, -6.12);
    // Tabela ve flamalar
    const sign = paintOn(768, 160, (g) => { g.fillStyle = '#3E9C8C'; g.beginPath(); g.roundRect(4, 4, 760, 152, 60); g.fill(); g.lineWidth = 8; g.strokeStyle = '#FFF3DC'; g.beginPath(); g.roundRect(16, 16, 736, 128, 50); g.stroke(); g.fillStyle = '#FFF3DC'; g.font = '900 74px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PATİ DÜKKÂNI', 384, 84); });
    add(new T.PlaneGeometry(2.7, 0.56), std({ map: sign, transparent: true, roughness: 0.6 }), 1.5, 2.72, -6, false);
    const flags = kit(k => { const tri = flat(new T.ConeGeometry(0.16, 0.26, 3, 1)); for (let i = 0; i < 13; i++) { const x = -4 + i * 0.36; k.add(tri, [C.coral, C.sun, C.mint, C.blue, C.lilac][i % 5], x, 2.72 - Math.sin(i / 12 * Math.PI) * 0.2, -5.98, { s: [1, 1, 0.12], r: [Math.PI, 0, 0] }); } }, painted, 0, 0, 0, false);

    // ---------- Eşyalar ----------
    kit(k => {
        // Ürün rafı
        if (rooms.pansiyon) {
            // Pansiyon: üç açık oda, minder, su kabı, alçak kapı
            k.add(soft(3.5, 0.1, 1.24, 0.04), C.wood, -2.6, 0.05, -5).add(soft(3.5, 0.86, 0.08, 0.03), C.pale, -2.6, 0.48, -5.6);
            for (let i = 0; i < 4; i++) k.add(soft(0.08, 0.62, 1.2, 0.03), C.pale, -4.26 + i * 1.107, 0.36, -5).add(orb(0.06), C.sun, -4.26 + i * 1.107, 0.7, -4.42);
            for (const [i, n] of NOOKS.entries()) { const c = [C.coral, C.sun, C.blue][i]; k.add(tube(0.42, 0.44, 0.1, 28), c, n.x, 0.14, n.z).add(tube(0.34, 0.34, 0.03, 28), C.cream, n.x, 0.19, n.z).add(tube(0.09, 0.11, 0.07), C.steel, n.x + 0.38, 0.14, n.z - 0.42).add(tube(0.075, 0.075, 0.01), 0xBDE8F6, n.x + 0.38, 0.18, n.z - 0.42).add(soft(0.5, 0.18, 0.04, 0.02), c, n.x, 0.74, -5.54); for (const [a, b] of [[0, 0], [-0.045, 0.035], [0, 0.05], [0.045, 0.035]]) k.add(orb(1), C.white, n.x + a, 0.725 + b, -5.515, { s: b ? [0.017, 0.02, 0.01] : [0.036, 0.028, 0.01] }); for (const s of [-1, 1]) k.add(soft(0.2, 0.2, 0.04, 0.02), C.white, n.x + s * 0.42, 0.2, -4.4); }
        } else {
        k.add(soft(3.2, 0.9, 0.62, 0.05), C.pale, -2.6, 0.45, -5.05).add(soft(3.3, 0.09, 0.72, 0.03), C.wood, -2.6, 0.93, -5.03);
        for (let i = 0; i < 4; i++) k.add(soft(0.72, 0.62, 0.04, 0.03), C.cream, -3.8 + i * 0.8, 0.44, -4.73).add(orb(0.035), C.sun, -3.8 + i * 0.8, 0.62, -4.7);
        const tones = [C.coral, C.blue, C.sun, C.lilac, C.leaf, C.mint];
        for (let i = 0; i < 9; i++) { const x = -3.95 + i * 0.34, c = tones[i % 6]; if (i % 3 === 0) k.add(tube(0.11, 0.11, 0.26), c, x, 1.11, -5.05).add(tube(0.113, 0.113, 0.1), C.white, x, 1.11, -5.05); else if (i % 3 === 1) k.add(soft(0.26, 0.38, 0.17, 0.05), c, x, 1.17, -5.05).add(soft(0.18, 0.15, 0.18, 0.02), C.white, x, 1.19, -5.045); else k.add(tube(0.05, 0.08, 0.25), c, x, 1.1, -5.05).add(tube(0.035, 0.035, 0.08), C.white, x, 1.26, -5.05); }
        }
        // Oturma sırası ve minderler
        for (const [i, s] of SEATS.entries()) { k.add(soft(0.6, 0.12, 1.5, 0.05), C.wood, 4.02, 0.42, s.z + 0.1); for (const z of [-0.6, 0.6]) k.add(soft(0.5, 0.38, 0.09, 0.03), C.dark, 4.02, 0.19, s.z + 0.1 + z); k.add(soft(0.54, 0.13, 1.36, 0.06), [C.coral, C.sun, C.blue, C.lilac, C.mint][i], 4.02, 0.53, s.z + 0.1).add(soft(0.12, 0.44, 1.36, 0.06), [0xF5998A, 0xF9D079, 0x86BFEA, 0xC4AEF0, 0xB6E2D6][i], 4.28, 0.8, s.z + 0.1); }
        // Köşe saksısı ve tırmalama direği
        const TZ = IN - 0.1;
        const leaf = orb(1);
        k.add(soft(0.62, 0.08, 0.62, 0.03), C.lilac, -4, 0.04, TZ).add(tube(0.09, 0.09, 1.05), 0xE6CFA4, -4, 0.58, TZ); for (let i = 0; i < 9; i++) k.add(tube(0.095, 0.095, 0.022), 0xC9AA76, -4, 0.18 + i * 0.11, TZ); k.add(tube(0.3, 0.3, 0.1), C.lilac, -4, 1.12, TZ).add(orb(0.06), C.coral, -3.75, 0.82, TZ + 0.02);
        // Ön kenarda çiçeklikler, oyuncak sepeti
        const FZ = B + 0.65; if (!rooms.bahce) for (const x of [-2.3, 0, 2.3]) { k.add(soft(1.9, 0.3, 0.36, 0.05), C.wood, x, 0.15, FZ); for (let i = 0; i < 9; i++) { const a = x - 0.8 + i * 0.2; k.add(leaf, i % 2 ? C.leaf : 0x7CC05E, a, 0.36, FZ + (i % 3 - 1) * 0.07, { s: [0.12, 0.1, 0.12] }); if (i % 2) k.add(orb(0.05), [C.coral, C.sun, C.lilac, C.white][(i >> 1) % 4], a, 0.49, FZ + (i % 3 - 1) * 0.08); } }
        const BZ = IN - 0.6; k.add(tube(0.36, 0.28, 0.34), 0xD9A766, 3.7, 0.17, BZ + 0.00).add(tube(0.38, 0.38, 0.05), 0xB98348, 3.7, 0.34, BZ + 0.00).add(orb(0.13), C.coral, 3.6, 0.42, BZ + -0.05).add(orb(0.11), C.blue, 3.82, 0.41, BZ + 0.06).add(orb(0.1), C.leaf, 3.7, 0.42, BZ + 0.18);
        k.add(tube(0.035, 0.035, 0.26), C.white, 3.84, 0.47, BZ + -0.12, { r: [0, 0, 0.9] }).add(orb(0.05), C.white, 3.73, 0.56, BZ + -0.12).add(orb(0.05), C.white, 3.96, 0.4, BZ + -0.12).add(orb(0.12), C.lilac, 2.95, 0.12, BZ + 0.15);
        // Duvardaki resimler
        for (const [i, z] of [-2.9, -0.2, 2.6].entries()) k.add(soft(0.05, 0.7, 0.7, 0.02), C.wood, -4.42, 1.75, z).add(soft(0.03, 0.56, 0.56, 0.01), [0xFCE7C4, 0xD8EEF7, 0xFBD9D2][i], -4.385, 1.75, z).add(orb(1), [C.coral, C.blue, C.deep][i], -4.37, 1.68, z, { s: [0.012, 0.1, 0.13] }).add(orb(1), [C.coral, C.blue, C.deep][i], -4.37, 1.84, z - 0.12, { s: [0.012, 0.055, 0.042] }).add(orb(1), [C.coral, C.blue, C.deep][i], -4.37, 1.88, z, { s: [0.012, 0.055, 0.042] }).add(orb(1), [C.coral, C.blue, C.deep][i], -4.37, 1.84, z + 0.12, { s: [0.012, 0.055, 0.042] });
    });
    const rug = (r, a, b, x, z) => { const m = add(new T.CircleGeometry(r, 48).rotateX(-Math.PI / 2), std({ map: paintOn(256, 256, (g) => { g.fillStyle = a; g.fillRect(0, 0, 256, 256); g.strokeStyle = b; g.lineWidth = 10; for (const q of [116, 94]) { g.beginPath(); g.arc(128, 128, q, 0, 7); g.stroke(); } g.fillStyle = b; for (const [i, k, u, v] of [[0, 16, 34, 27], [-42, -14, 14, 19], [-16, -38, 14, 19], [16, -38, 14, 19], [42, -14, 14, 19]]) { g.beginPath(); g.ellipse(128 + i, 128 + k, u, v, 0, 0, 7); g.fill(); } }), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }), x, 0.008, z, false); return m; };
    rug(1.35, '#F2B8A6', '#FBE6D8', 0.55, 0.6);
    for (const [i, s] of SEATS.entries()) rug(0.42, ['#EF9484', '#F3CB74', '#8FC2EA', '#C4AEF0', '#A6D9CB'][i], '#FFF4E2', s.x - 0.72, s.z + 0.25);

    // Küvet
    const tub = STATIONS.yika, meal = STATIONS.besle;
    const tile = paintOn(256, 256, (g) => { g.fillStyle = '#E3F3F2'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = ['#BFE5E2', '#D5EFEE', '#CBEAE8', '#A9DAD8'][(x * 3 + y * 5) % 4]; g.beginPath(); g.roundRect(x * 64 + 3, y * 64 + 3, 58, 58, 8); g.fill(); } });
    tile.wrapS = tile.wrapT = T.RepeatWrapping; tile.repeat.set(3, 2);
    add(soft(2.5, 0.08, 1.95, 0.03), std({ map: tile, roughness: 0.25 }), tub.x, 0.04, tub.z);
    kit(k => {
        const bowl = new T.LatheGeometry([[0.001, 0.06], [0.72, 0.06], [0.84, 0.12], [0.93, 0.5], [1, 0.56], [1.05, 0.52], [1.02, 0.46], [0.95, 0.42], [0.88, 0.1], [0.76, 0], [0.001, 0]].map(([x, y]) => new T.Vector2(x, y)), 40);
        k.add(bowl, C.white, 0, 0.12, 0, { s: [0.98, 1, 0.68] });
        for (const [x, z] of [[-0.6, -0.36], [0.6, -0.36], [-0.6, 0.36], [0.6, 0.36]]) k.add(orb(0.09), C.sun, x, 0.14, z);
        // Musluk, şişeler, ördek
        k.add(tube(0.05, 0.06, 1.05), C.steel, -0.62, 0.6, -0.8).add(tube(0.035, 0.035, 0.34), C.steel, -0.62, 1.1, -0.66, { r: [Math.PI / 2, 0, 0] }).add(orb(0.06), C.coral, -0.76, 0.92, -0.78).add(orb(0.06), C.blue, -0.48, 0.92, -0.78);
        k.add(soft(0.8, 0.5, 0.3, 0.05), C.pale, 0.62, 0.33, -0.82).add(tube(0.07, 0.08, 0.24), C.lilac, 0.42, 0.7, -0.82).add(tube(0.03, 0.03, 0.07), C.white, 0.42, 0.85, -0.82).add(tube(0.07, 0.08, 0.2), C.coral, 0.62, 0.68, -0.82).add(tube(0.03, 0.03, 0.07), C.white, 0.62, 0.8, -0.82).add(soft(0.2, 0.1, 0.13, 0.04), C.sun, 0.84, 0.63, -0.8);
        k.add(orb(0.085), C.sun, 0.76, 0.72, 0.42, { s: [1.15, 0.85, 0.9] }).add(orb(0.055), C.sun, 0.82, 0.81, 0.42).add(orb(0.025), C.coral, 0.875, 0.805, 0.42);
    }, glossy, tub.x, 0.02, tub.z);
    const waterMap = keep(grainTexture(['#808080', '#ffffff', '#202020'], { seed: 29, dots: 0, blots: 90, color: false })), water = add(new T.CircleGeometry(0.9, 40).rotateX(-Math.PI / 2), std({ color: 0x86D3E6, roughness: 0.08, bumpMap: waterMap, bumpScale: 2.5, transparent: true, opacity: 0.82 }), tub.x, 0.46, tub.z, false);
    water.scale.set(0.98, 1, 0.68);

    // Mama köşesi
    kit(k => {
        k.add(soft(1.95, 0.12, 1.15, 0.05), C.pale, 0, 0.06, 0).add(soft(1.8, 0.03, 1, 0.01), 0xF7DDB6, 0, 0.125, 0);
        k.add(tube(0.3, 0.36, 0.16, 28), C.coral, 0.5, 0.22, 0.02).add(tube(0.255, 0.255, 0.02, 28), 0xA9432F, 0.5, 0.3, 0.02);
        k.add(tube(0.2, 0.24, 0.13, 24), C.blue, 0.74, 0.2, -0.38).add(tube(0.17, 0.17, 0.02, 24), 0xBDE8F6, 0.74, 0.265, -0.38);
    }, glossy, meal.x, 0, meal.z);
    // Kuaför masası, ayna, alet askısı
    const desk = STATIONS.tara, floorSign = (text, color, x, z) => add(new T.PlaneGeometry(1.9, 0.5).rotateX(-Math.PI / 2), std({ map: paintOn(512, 134, (g) => { g.fillStyle = color; g.beginPath(); g.roundRect(3, 3, 506, 128, 44); g.fill(); g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.roundRect(13, 13, 486, 108, 36); g.stroke(); g.fillStyle = '#fff'; g.font = '900 66px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 71); }), transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }), x, 0.009, z, false);
    if (rooms.kuafor) {
        floorSign('KUAFÖR', '#A98BE0', desk.x + 2.2, desk.z + 0.1);
        const salon = kit(k => {
            k.add(soft(1.8, 0.12, 0.98, 0.05), C.lilac, 0, 0.6, 0).add(soft(1.66, 0.05, 0.84, 0.02), 0xD9CBF5, 0, 0.67, 0).add(tube(0.11, 0.15, 0.56), C.steel, 0, 0.29, 0).add(tube(0.45, 0.5, 0.06), C.steel, 0, 0.03, 0);
            // Boy aynası ve ışıkları
            k.add(soft(1.7, 1.5, 0.1, 0.05), C.white, 0, 1.35, -0.78);
            k.add(soft(1.7, 0.06, 0.24, 0.02), C.wood, 0, 0.62, -0.72).add(tube(0.05, 0.06, 0.2), C.coral, -0.62, 0.75, -0.72).add(tube(0.05, 0.06, 0.16), C.blue, -0.44, 0.73, -0.72).add(tube(0.06, 0.06, 0.14), C.sun, 0.6, 0.72, -0.72).add(soft(0.03, 0.2, 0.02, 0.005), C.steel, 0.58, 0.84, -0.72, { r: [0, 0, 0.15] });
        }, painted, desk.x, 0, desk.z);
        const mirror = add(new T.PlaneGeometry(1.42, 1.24), std({ map: paintOn(256, 224, (g) => { const f = g.createLinearGradient(0, 0, 90, 224); f.addColorStop(0, '#E9F8FC'); f.addColorStop(0.5, '#B5DCE8'); f.addColorStop(1, '#D9C6A6'); g.fillStyle = f; g.fillRect(0, 0, 256, 224); g.fillStyle = 'rgba(255,255,255,.38)'; for (const [x, w] of [[40, 34], [92, 12], [186, 22]]) { g.beginPath(); g.moveTo(x + 70, 0); g.lineTo(x + 70 + w, 0); g.lineTo(x - 30 + w, 224); g.lineTo(x - 30, 224); g.fill(); } }), roughness: 0.12, metalness: 0.15 }), desk.x, 1.35, desk.z - 0.722, false);
        const lamps = kit(k => { for (const x of [-0.78, 0.78]) for (let i = 0; i < 4; i++) k.add(orb(0.052), 0xFFF2C4, x, 0.88 + i * 0.32, -0.71); }, plain({ vertexColors: true, toneMapped: false }), desk.x, 0, desk.z, false);
        const halo = kit(k => { const q = new T.PlaneGeometry(0.42, 0.42); for (const x of [-0.78, 0.78]) for (let i = 0; i < 4; i++) k.add(q, 0xffffff, x, 0.88 + i * 0.32, -0.64); }, painted, desk.x, 0, desk.z, false);
        const uv = []; for (let i = 0; i < 8; i++) uv.push(0, 1, 1, 1, 0, 0, 1, 0); halo.geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); halo.material = plain({ map: keep(glowMap()), color: 0xFFC978, transparent: true, opacity: 0.28, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
        mayHide(desk.z - 0.78, salon, mirror, lamps, halo);
    }
    const vet = STATIONS.bak, yard = STATIONS.oyna;
    if (rooms.pansiyon) floorSign('PANSİYON', '#D9774F', -2.6, -3.35).scale.setScalar(0.8);
    if (rooms.veteriner) {
        floorSign('VETERİNER', '#3E9C8C', vet.x + 2.2, vet.z + 0.1);
        const clinic = kit(k => {
            k.add(soft(1.8, 0.12, 0.98, 0.05), C.white, 0, 0.6, 0).add(soft(1.66, 0.05, 0.84, 0.02), 0xBFE6DC, 0, 0.67, 0).add(soft(1.5, 0.52, 0.7, 0.04), C.mint, 0, 0.28, 0); for (const x of [-0.37, 0.37]) k.add(soft(0.68, 0.2, 0.03, 0.02), C.white, x, 0.38, 0.36).add(orb(0.03), C.sun, x, 0.38, 0.39);
            // Dolap, artı işareti, şişeler, muayene lambası
            k.add(soft(1.8, 1.5, 0.12, 0.05), C.white, 0, 1.35, -0.78).add(soft(1.6, 1.3, 0.04, 0.03), 0xD8F0EA, 0, 1.35, -0.71).add(soft(0.14, 0.44, 0.05, 0.03), C.deep, 0, 1.62, -0.68).add(soft(0.44, 0.14, 0.05, 0.03), C.deep, 0, 1.62, -0.68);
            for (const y of [0.72, 1.18]) k.add(soft(1.56, 0.05, 0.2, 0.02), C.wood, 0, y, -0.64); for (let i = 0; i < 9; i++) { const x = -0.68 + i * 0.17, y = i % 2 ? 0.74 : 1.2, c = [C.coral, C.blue, C.sun, C.lilac][i % 4]; k.add(tube(0.045, 0.05, 0.16), c, x, y + 0.08, -0.62).add(tube(0.025, 0.025, 0.05), C.white, x, y + 0.18, -0.62).add(soft(0.05, 0.05, 0.02, 0.01), C.white, x, y + 0.08, -0.575); }
            k.add(tube(0.03, 0.03, 1.1), C.steel, 0.98, 1.1, -0.5).add(tube(0.025, 0.025, 0.5), C.steel, 0.78, 1.66, -0.38, { r: [0.9, 0, 0.9] }).add(tube(0.07, 0.17, 0.13), C.coral, 0.6, 1.78, -0.2).add(orb(0.08), 0xFFF3C8, 0.6, 1.72, -0.2);
        }, painted, vet.x, 0, vet.z);
        mayHide(vet.z - 0.78, clinic);
    }
    if (rooms.yuva) {
        // Yuva arayanların bölmeleri: hasır zemin, minder, alçak çit; karşısında ailenin beklediği halı ve bank
        floorSign('YUVA', '#E8637A', 0.55, PENS[0].z - 1.3);
        kit(k => {
            k.add(soft(4.05, 0.08, 1.3, 0.03), C.wood, -2.3, 0.04, PENS[0].z).add(soft(4.05, 0.95, 0.08, 0.03), C.pale, -2.3, 0.5, PENS[0].z - 0.65);
            for (let i = 0; i < 4; i++) { const x = -4.27 + i * 1.313; k.add(soft(0.07, 0.6, 1.24, 0.03), C.white, x, 0.34, PENS[0].z).add(orb(0.065), C.coral, x, 0.68, PENS[0].z + 0.6); }
            for (const [i, n] of PENS.entries()) {
                const c = [C.lilac, C.mint, C.sun][i];
                k.add(soft(1.18, 0.03, 1.16, 0.01), 0xEBD6A4, n.x, 0.09, n.z).add(tube(0.46, 0.48, 0.09, 28), c, n.x, 0.13, n.z).add(tube(0.37, 0.37, 0.03, 28), C.cream, n.x, 0.18, n.z).add(orb(0.07), [C.blue, C.coral, C.leaf][i], n.x + 0.45, 0.17, n.z + 0.35);
                for (const y of [0.18, 0.34]) for (const s of [-1, 1]) k.add(soft(0.3, 0.05, 0.04, 0.015), C.white, n.x + s * 0.46, y, n.z + 0.62);
                // Arka panoda kalp
                for (const s of [-1, 1]) k.add(orb(0.085), 0xE8637A, n.x + s * 0.058, 0.76, n.z - 0.6, { s: [1, 1, 0.3] }); k.add(new T.ConeGeometry(0.128, 0.17, 4), 0xE8637A, n.x, 0.655, n.z - 0.6, { s: [1, 1, 0.2], r: [Math.PI, 0, 0] });
            }
            k.add(soft(0.6, 0.12, 1.5, 0.05), C.wood, 4.02, 0.42, MEET.z); for (const z of [-0.6, 0.6]) k.add(soft(0.5, 0.38, 0.09, 0.03), C.dark, 4.02, 0.19, MEET.z + z); k.add(soft(0.54, 0.13, 1.36, 0.06), 0xE8637A, 4.02, 0.53, MEET.z).add(soft(0.12, 0.44, 1.36, 0.06), 0xF29AAA, 4.28, 0.8, MEET.z);
        });
        rug(0.95, '#F3A9B6', '#FFF1EC', MEET.x + 0.25, MEET.z + 0.1);
    }
    // Bahçe: çimen, çit, ahır, kırkma yeri, kümes. Uzaktayken hiç çizilmez
    const indoor = scene.children.length, SHEAR_AT = STATIONS.kirk, BARN = STATIONS.nal;
    const bead = (r) => new T.SphereGeometry(r, 9, 6);       // küçük ve kalabalık parçalar için
    let eggs = null, wool = null, barn = null;
    if (rooms.bahce) {
        const W = 22, Z0 = 17, Z1 = 33, per = 1024 / W, X = (x) => (x + W / 2) * per, Z = (z) => (z - Z0) * per;
        const lawn = paintOn(1024, Math.round((Z1 - Z0) * per), (g, w, h) => {
            g.fillStyle = '#8CC05A'; g.fillRect(0, 0, w || 1024, h || 1024);
            for (let i = 0; i < 2600; i++) { const a = (i * 0.618) % 1, b = (i * 0.7549) % 1; g.fillStyle = ['rgba(120,176,72,.5)', 'rgba(160,208,104,.45)', 'rgba(98,152,60,.35)'][i % 3]; g.beginPath(); g.ellipse(a * 1024, b * (Z1 - Z0) * per, 5 + i % 9, 3 + i % 5, i, 0, 7); g.fill(); }
            // Toprak yol: dükkândan bahçeye, kapıya ve bakım yerlerine
            g.lineCap = g.lineJoin = 'round';
            for (const [c, r] of [['rgba(122,88,48,.35)', 1.5], ['#D9B67E', 1.3], ['#E6C892', 0.95]]) { g.strokeStyle = c; g.lineWidth = r * per; for (const l of [[[0, 18.6], [0.1, 21], [0, 24], [0.2, 26.3]], [[0, 22], [2.4, 21.9], [7, 22]], [[0, 22.9], [-2.7, 22.9]], [[0.1, 26.3], [-2.7, 26.4]], [[0.1, 26.3], [2.6, 26.4]]]) { g.beginPath(); l.forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.stroke(); } }
            for (let i = 0; i < 90; i++) { g.fillStyle = i % 2 ? 'rgba(150,112,64,.4)' : 'rgba(255,240,206,.5)'; g.beginPath(); g.arc(X(-0.5 + (i * 0.37) % 1), Z(18.8 + (i * 0.618) % 1 * 7.4), 2 + i % 3, 0, 7); g.fill(); }
        });
        add(new T.PlaneGeometry(W, Z1 - Z0).rotateX(-Math.PI / 2), std({ map: lawn, roughness: 1 }), 0, -0.012, (Z0 + Z1) / 2, false);
        const blade = keep(new T.ConeGeometry(0.035, 0.2, 3)), tufts = many(blade, std({ color: 0xffffff, roughness: 1 }), 420, 0, true);
        for (let i = 0; i < 420; i++) { const x = -6.5 + (i * 0.618 * 13) % 13, z = 19.8 + (i * 0.7549 * 8.6) % 8.6; if (Math.abs(x) < 0.9 || (Math.abs(x) < 4.2 && (z > 24.2 || Math.abs(z - 22) < 0.8 || (x < 0 && z > 22.2 && z < 23.4)))) continue; dummy.position.set(x, 0.07, z); dummy.rotation.set((i % 5 - 2) * 0.13, i, (i % 7 - 3) * 0.1); dummy.scale.setScalar(0.8 + i % 4 * 0.2); put(tufts, [0x86BC52, 0x9CCC62, 0x73AB46][i % 3]); }
        tufts.castShadow = false; tufts.instanceMatrix.needsUpdate = tufts.instanceColor.needsUpdate = true;
        kit(k => {
            const leaf = bead(1), greens = [C.leaf, 0x7CC05E, 0x4E9640];
            // Dükkânın eşiği ve iki yanında çalılı saksılar
            k.add(soft(9.3, 0.07, 0.24, 0.03), C.white, 0, 0.02, END);
            for (const s of [-1, 1]) { k.add(soft(1.9, 0.34, 0.42, 0.05), C.wood, s * 3.3, 0.17, 19.3); for (let i = 0; i < 9; i++) k.add(leaf, greens[i % 3], s * 3.3 - 0.8 + i * 0.2, 0.42 + i % 2 * 0.06, 19.3 + (i % 3 - 1) * 0.07, { s: [0.17, 0.16, 0.17] }); for (let i = 0; i < 4; i++) k.add(bead(0.05), [C.coral, C.sun, C.white, C.lilac][i], s * 3.3 - 0.6 + i * 0.4, 0.6, 19.4); }
            // Beyaz çit; sağda çiftçilerin kapısı
            const picket = (x, z) => k.add(soft(0.1, 0.56, 0.05, 0.02), C.white, x, 0.28, z).add(new T.ConeGeometry(0.07, 0.1, 4), C.white, x, 0.6, z, { r: [0, Math.PI / 4, 0] });
            for (let z = 19.8; z < B + 0.7; z += 0.31) { picket(-4.6, z); if (z < 21.2 || z > 22.8) picket(4.6, z); } for (let x = -4.4; x < 4.5; x += 0.31) picket(x, B + 0.8);
            k.add(soft(0.05, 0.07, B - 19, 0.02), C.white, -4.6, 0.4, (B + 20.6) / 2).add(soft(0.05, 0.07, 1.5, 0.02), C.white, 4.6, 0.4, 20.45).add(soft(0.05, 0.07, B - 22, 0.02), C.white, 4.6, 0.4, (B + 23.6) / 2).add(soft(9.2, 0.07, 0.05, 0.02), C.white, 0, 0.4, B + 0.8);
            for (const z of [21.15, 22.85]) k.add(soft(0.17, 1.25, 0.17, 0.04), C.wood, 4.62, 0.62, z).add(bead(0.12), C.sun, 4.62, 1.3, z); k.add(soft(0.07, 0.5, 0.95, 0.03), C.pale, 5.02, 0.36, 23.2, { r: [0, 1.0, 0] });
            // Saman balyaları, yalak, ağaçlar
            const bale = (x, y, z, r = 0) => { k.add(soft(0.86, 0.5, 0.52, 0.09), 0xE6C160, x, y + 0.25, z, { r: [0, r, 0] }); for (const s of [-0.2, 0.2]) k.add(soft(0.05, 0.52, 0.54, 0.02), 0xB5803A, x + Math.cos(r) * s, y + 0.25, z - Math.sin(r) * s, { r: [0, r, 0] }); };
            for (const [i, s] of YARD.entries()) bale(4.05, 0, s.z + (i ? 0.4 : -0.25), Math.PI / 2); bale(-4, 0, 23.5, 1.4); bale(-4.05, 0.5, 23.55, 1.7);
            k.add(soft(0.5, 0.34, 1.1, 0.07), C.steel, -4.1, 0.17, 20.6).add(soft(0.38, 0.03, 0.96, 0.01), 0x9ADCF0, -4.1, 0.33, 20.6);
            for (const [x, z, r] of [[-6.2, 21, 1], [6.5, 19.9, 0.95], [-6.3, 26, 0.9], [6.6, 25.4, 1.05]]) { k.add(tube(0.14, 0.2, 1.3), C.dark, x, 0.65, z); for (let i = 0; i < 6; i++) { const a = i * 1.05; k.add(leaf, greens[i % 3], x + (i ? Math.cos(a) * 0.55 : 0), 1.6 + (i ? i % 2 * 0.3 : 0.6), z + (i ? Math.sin(a) * 0.5 : 0), { s: 0.62 * r }); } for (let i = 0; i < 6; i++) k.add(bead(0.085), 0xE0353A, x + Math.cos(i * 1.9) * 0.85, 1.55 + i % 3 * 0.32, z + 0.35 + Math.sin(i * 1.9) * 0.4); }
            for (let i = 0; i < 26; i++) { const x = (i % 2 ? 1 : -1) * (3.5 + (i * 0.31) % 0.95), z = 19.95 + (i * 0.618) % 1 * 7; if (Math.abs(z - 22) < 0.8 || Math.abs(x) < 3.95 && (z > 24 || x < 0)) continue; k.add(tube(0.012, 0.012, 0.2, 5), C.leaf, x, 0.1, z).add(bead(0.055), [C.white, C.coral, C.sun, C.lilac][i % 4], x, 0.21, z, { s: [1, 0.6, 1] }).add(bead(0.025), C.sun, x, 0.24, z); }
        });
        floorSign('BAHÇE', '#5E9A3E', 0.1, 20.35);
        // Kırkma yeri: alçak ahşap sahne, arkasında yün çuvalları
        kit(k => {
            for (let i = 0; i < 7; i++) k.add(soft(0.29, 0.16, 1.3, 0.02), i % 2 ? C.pale : 0xD6A970, -0.87 + i * 0.29, 0.12, 0);
            k.add(soft(2.1, 0.62, 0.1, 0.04), 0x7FB0D8, 0, 0.5, -0.68).add(soft(2.2, 0.08, 0.16, 0.03), C.white, 0, 0.84, -0.68);
            for (const [x, h, c] of [[-0.72, 0.52, 0xD9B98A], [0.74, 0.46, 0xCFAE80]]) { k.add(bead(1), c, x, 0.2 + h * 0.42, -0.42, { s: [0.23, h * 0.5, 0.2] }).add(tube(0.1, 0.07, 0.08), c, x, 0.24 + h * 0.9, -0.42); for (let i = 0; i < 5; i++) k.add(bead(0.075), 0xF6EEDC, x + Math.cos(i * 1.26) * 0.075, 0.3 + h * 0.95, -0.42 + Math.sin(i * 1.26) * 0.07); }
        }, painted, SHEAR_AT.x, 0, SHEAR_AT.z);
        wool = kit(k => { for (let i = 0; i < 16; i++) { const a = i * 2.4, r = Math.sqrt(i / 16) * 0.32; k.add(bead(0.12), i % 3 ? 0xF6EEDC : 0xE9DDC4, Math.cos(a) * r, 0.07 + (1 - r / 0.36) * 0.14, Math.sin(a) * r * 0.8); } }, painted, SHEAR_AT.x + 0.72, 0.2, SHEAR_AT.z + 0.42);
        // Ahır: kırmızı ahşap cephe, beyaz çapraz kapı, saman zemin
        barn = kit(k => {
            k.add(soft(2.6, 0.12, 1.3, 0.04), C.pale, 0, 0.06, 0).add(soft(2.45, 0.03, 1.15, 0.01), 0xE8C870, 0, 0.125, 0);
            for (let i = 0; i < 9; i++) k.add(soft(0.31, 1.75, 0.08, 0.015), i % 2 ? 0xC2433A : 0xB23A32, -1.24 + i * 0.31, 0.98, -0.72);
            const roof = new T.Shape(); roof.moveTo(-1.5, 0); roof.lineTo(1.5, 0); roof.lineTo(0.95, 0.5); roof.lineTo(0, 0.78); roof.lineTo(-0.95, 0.5);
            k.add(new T.ExtrudeGeometry(roof, { depth: 0.08, bevelEnabled: false }), 0xB23A32, 0, 1.84, -0.76);
            for (const s of [-1, 1]) k.add(soft(0.8, 0.1, 0.42, 0.03), 0x6A4A3E, s * 1.24, 2.1, -0.66, { r: [0, 0, s * -0.74] }).add(soft(1.08, 0.1, 0.42, 0.03), 0x6A4A3E, s * 0.48, 2.52, -0.66, { r: [0, 0, s * -0.29] }).add(soft(0.12, 1.75, 0.14, 0.03), C.white, s * 1.36, 0.95, -0.7);
            // Kapı açıklığı ve içerideki saman
            k.add(soft(1.5, 1.42, 0.05, 0.02), 0x4A2A22, 0, 0.84, -0.67).add(soft(1.66, 0.1, 0.09, 0.02), C.white, 0, 1.58, -0.65); for (const s of [-1, 1]) k.add(soft(0.1, 1.5, 0.09, 0.02), C.white, s * 0.79, 0.86, -0.65);
            for (let i = 0; i < 9; i++) k.add(bead(0.2), i % 2 ? 0xE6C160 : 0xD9AE4C, -0.62 + i * 0.155, 0.24 + i % 3 * 0.1, -0.62, { s: [1, 0.7, 0.35] });
            k.add(new T.TorusGeometry(0.15, 0.035, 8, 22, 4.6), 0xE8C24E, 0, 2.12, -0.64, { r: [0, 0, -Math.PI / 2 + 0.85] });
            k.add(tube(0.15, 0.12, 0.22), C.steel, 0.98, 0.24, 0.25).add(tube(0.13, 0.13, 0.02), 0x9ADCF0, 0.98, 0.34, 0.25).add(soft(0.36, 0.2, 0.24, 0.04), C.wood, -0.98, 0.24, 0.3).add(tube(0.03, 0.03, 0.24), C.coral, -1.02, 0.38, 0.3, { r: [0, 0, 0.5] });
        }, painted, BARN.x, 0, BARN.z);
        // Kümes: dört folluk, kırmızı çatı, merdiven
        kit(k => {
            for (const x of [-1.05, 1.05]) for (const z of [-0.3, 0.32]) k.add(soft(0.12, 0.4, 0.12, 0.03), C.dark, x, 0.2, z);
            k.add(soft(2.3, 0.09, 0.98, 0.03), C.wood, 0, 0.4, 0).add(soft(2.2, 1.36, 0.08, 0.02), 0x9A6B42, 0, 1.08, -0.42).add(soft(2.2, 0.08, 0.86, 0.02), C.wood, 0, 1.04, 0.02);
            for (const x of [-1.1, 0, 1.1]) k.add(soft(0.09, 1.36, 0.92, 0.03), x ? 0xF2D9A6 : C.pale, x, 1.08, 0.01);
            for (const [x, y] of NESTS) { k.add(soft(0.96, 0.13, 0.06, 0.03), C.coral, x, y + 0.02, 0.45); for (let i = 0; i < 9; i++) k.add(bead(0.13), i % 2 ? 0xEBCB6E : 0xDDB452, x - 0.36 + i * 0.09, y - 0.01, 0.1 + (i % 3 - 1) * 0.16, { s: [1, 0.5, 1] }); }
            for (const s of [-1, 1]) k.add(soft(1.5, 0.1, 1.14, 0.03), 0xC2433A, s * 0.66, 2.0, 0.03, { r: [0, 0, s * -0.36] }); k.add(soft(0.16, 0.1, 1.18, 0.03), C.white, 0, 2.27, 0.03).add(soft(2.2, 0.28, 0.08, 0.02), 0xF2D9A6, 0, 1.84, 0.4);
            for (const s of [-1, 1]) k.add(bead(0.075), 0xE8637A, s * 0.05, 1.96, 0.46, { s: [1, 1, 0.3] }); k.add(new T.ConeGeometry(0.11, 0.14, 4), 0xE8637A, 0, 1.88, 0.46, { s: [1, 1, 0.2], r: [Math.PI, 0, 0] });
        }, painted, COOP.x, 0, COOP.z);
        eggs = many(kitOf(k => k.add(orb(0.075), 0xF6E2C8, 0, 0, 0, { s: [0.9, 1.18, 0.9] })), glossy, 14);
    }
    const garden = scene.children.slice(indoor), hens = rooms.bahce ? Array.from({ length: HENS }, (_, i) => ({ body: new Hen(scene, i), x: -0.8 + i * 0.8, y: 0, z: 21.5 + i * 1.6, tx: 0, tz: 23, rest: i, act: 'dur' })) : [], clerk = rooms.bahce ? new Person(scene, 'cirak', 1.06) : null;
    // Mağaza: raf, depo, kasa
    const shop = day.store, goods = rooms.magaza && {
        mama: many(kitOf(k => k.add(soft(0.26, 0.36, 0.16, 0.05), C.coral, 0, 0.18, 0).add(soft(0.18, 0.16, 0.17, 0.02), C.white, 0, 0.19, 0).add(orb(0.05), C.wood, 0, 0.19, 0.07, { s: [1, 0.8, 0.4] })), painted, 16), oyuncak: many(kitOf(k => { k.add(tube(0.05, 0.05, 0.24), C.white, 0, 0.1, 0, { r: [0, 0, Math.PI / 2] }); for (const [x, y] of [[-0.13, 0.05], [-0.13, 0.15], [0.13, 0.05], [0.13, 0.15]]) k.add(orb(0.065), C.white, x, y, 0); k.add(orb(0.085), C.blue, 0, 0.27, 0).add(new T.TorusGeometry(0.086, 0.014, 6, 18), C.sun, 0, 0.27, 0); }), painted, 16),
        tasma: many(kitOf(k => { k.add(new T.TorusGeometry(0.13, 0.034, 8, 22), C.lilac, 0, 0.17, 0).add(orb(0.045), C.sun, 0, 0.03, 0.02, { s: [1, 1, 0.5] }); }), painted, 16)
    };
    if (rooms.magaza) {
        floorSign('MAĞAZA', '#EF7F68', 0.45, shop.raf.z - 0.85);
        const { raf, depo, kasa } = shop;
        const rack = kit(k => {
            // Basamaklı tezgâh: üstten bakınca bütün ürünler görünür; her basamak bir ürün
            for (let i = 0; i < 3; i++) k.add(soft(2.94, 0.3 + i * 0.32, 0.42, 0.03), C.pale, 0, 0.15 + i * 0.16, 0.38 - i * 0.4).add(soft(3, 0.06, 0.46, 0.02), C.wood, 0, 0.31 + i * 0.32, 0.38 - i * 0.4).add(soft(2.9, 0.13, 0.03, 0.012), [C.coral, C.blue, C.lilac][i], 0, 0.2 + i * 0.32, 0.6 - i * 0.4);
            for (const x of [-1.5, 1.5]) k.add(soft(0.08, 0.46, 1.24, 0.03), C.wood, x, 0.23, 0).add(soft(0.08, 0.6, 0.84, 0.03), C.wood, x, 0.6, -0.2).add(tube(0.03, 0.03, 1.5), C.wood, x, 1.1, -0.52);
            for (let i = 0; i < 10; i++) k.add(soft(0.31, 0.05, 0.62, 0.02), i % 2 ? C.white : C.coral, -1.4 + i * 0.311, 1.84, -0.42, { r: [0.32, 0, 0] });
        }, painted, raf.x, 0, raf.z);
        mayHide(raf.z - 0.75, rack, ...Object.values(goods));
        kit(k => { for (const [x, y, z, r, s] of [[0, 0.3, 0.12, 0.1, 0.6], [0.02, 0.84, 0.08, -0.12, 0.48], [-0.05, 0.22, -0.42, 0.3, 0.44]]) k.add(soft(s * 1.25, s, s, 0.03), 0xD3A269, x, y, z, { r: [0, r, 0] }).add(soft(s * 1.27, s * 0.12, s * 0.16, 0.01), 0xF1DDB4, x, y + s * 0.46, z, { r: [0, r, 0] }).add(orb(s * 0.12), C.dark, x + Math.sin(r) * s * 0.5, y, z + Math.cos(r) * s * 0.5, { s: [1, 0.8, 0.12] }); }, painted, depo.x, 0, depo.z);
        kit(k => {
            k.add(soft(1.9, 0.86, 0.66, 0.06), C.coral, 0, 0.43, 0).add(soft(2, 0.09, 0.78, 0.03), C.white, 0, 0.89, 0); for (let i = 0; i < 6; i++) k.add(soft(0.05, 0.66, 0.03, 0.01), 0xF7A996, -0.75 + i * 0.3, 0.42, 0.33);
            k.add(soft(0.5, 0.16, 0.36, 0.04), C.deep, -0.45, 1.01, 0).add(soft(0.42, 0.24, 0.06, 0.02), 0x2E4A50, -0.45, 1.2, -0.08, { r: [0.35, 0, 0] }).add(soft(0.34, 0.16, 0.02, 0.01), 0xA8F0DC, -0.45, 1.21, -0.12, { r: [0.35, 0, 0] });
            k.add(tube(0.1, 0.12, 0.2), C.sun, 0.62, 1.03, 0).add(orb(0.07), C.leaf, 0.58, 1.18, 0).add(orb(0.07), 0x7CC05E, 0.67, 1.17, 0.03);
        }, painted, kasa.x, 0, kasa.z);
    }
    const carton = kit(k => { k.add(soft(0.5, 0.34, 0.38, 0.03), 0xD3A269, 0, 0, 0).add(soft(0.08, 0.35, 0.39, 0.01), 0xF1DDB4, 0, 0, 0); });
    carton.visible = false;
    const label = (color, eye, cat) => paintOn(256, 320, (g) => { g.fillStyle = color; g.fillRect(0, 0, 256, 320); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, 0, 256, 34); g.fillStyle = '#FFF6E6'; g.beginPath(); g.ellipse(128, 168, 88, 96, 0, 0, 7); g.fill(); g.fillStyle = eye; if (cat) { g.beginPath(); g.moveTo(70, 160); g.lineTo(74, 96); g.lineTo(110, 124); g.moveTo(186, 160); g.lineTo(182, 96); g.lineTo(146, 124); g.fill(); } else for (const s of [-1, 1]) { g.beginPath(); g.ellipse(128 + s * 58, 164, 19, 40, s * -0.2, 0, 7); g.fill(); } g.beginPath(); g.ellipse(128, 172, 56, 50, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(128, 192, 26, 20, 0, 0, 7); g.fill(); g.fillStyle = '#2A1A14'; for (const [x, y, r] of [[106, 162, 8], [150, 162, 8], [128, 184, 9]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } });
    const bags = Object.fromEntries([['kopek', '#E8833A', '#C98A4E', false, -0.62], ['kedi', '#4D8FD6', '#8A93A0', true, -0.12]].map(([id, color, eye, cat, x]) => { const m = add(soft(0.44, 0.62, 0.24, 0.07), std({ map: label(color, eye, cat), roughness: 0.55 }), meal.x + x, 0.44, meal.z - 0.36); const uv = m.geometry.attributes.uv, p = m.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 0.44 + 0.5, p.getY(i) / 0.62 + 0.5); return [id, { m, home: [meal.x + x, 0.44, meal.z - 0.36] }]; }));
    const kibble = kit(k => { const o = new T.IcosahedronGeometry(0.034, 0); for (let i = 0; i < 70; i++) { const a = i * 2.4, r = Math.sqrt(i / 70) * 0.23; k.add(o, i % 3 ? 0xA8682E : 0xC98A44, Math.cos(a) * r, (1 - (r / 0.25) ** 2) * 0.13 + (i % 4) * 0.006, Math.sin(a) * r, { r: [i, i * 2, 0] }); } }, painted, meal.x + 0.5, 0.29, meal.z + 0.02);

    // Pencereden vuran ışık ve temas gölgeleri
    const beam = add(new T.PlaneGeometry(2.4, 3.4).rotateX(-Math.PI / 2), plain({ map: paintOn(128, 192, (g) => { const f = g.createLinearGradient(0, 0, 0, 192); f.addColorStop(0, 'rgba(255,226,160,.9)'); f.addColorStop(1, 'rgba(255,226,160,0)'); g.fillStyle = f; for (const x of [6, 67]) for (const y of [6, 98]) g.fillRect(x, y, 55, 86); }), transparent: true, opacity: 0.34, blending: T.AdditiveBlending, depthWrite: false }), -1.55, 0.014, -2.9, false);
    beam.rotation.y = 0.32;
    const blobMat = keep(blobMaterial(0.36)); keep(blobMat.map);
    // Eşyaların ve duvarların dibindeki yumuşak karartı: her şey yere basar
    const underMap = paintOn(64, 64, (g) => { const im = g.createImageData(64, 64), e = (v) => { const k = Math.min(1, Math.min(v + 0.5, 63.5 - v) / 17); return k * k * (3 - 2 * k); }; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const i = (y * 64 + x) * 4; im.data[i] = 60; im.data[i + 1] = 28; im.data[i + 2] = 10; im.data[i + 3] = 255 * e(x) * e(y); } g.putImageData(im, 0, 0); });
    const under = many(keep(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), plain({ map: underMap, transparent: true, opacity: 0.34, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }), 40, 1);
    for (const [x, z, w, d] of [...day.blocks.map(b => [b.x, b.z, b.w + 0.75, b.d + 0.75]), ...SEATS.map(s => [4, s.z + 0.1, 1.2, 2.1]), [-4.5, MID, 1.3, LONG], [4.5, MID, 1.3, LONG], [0, -6.1, 9.4, 1.3]]) { dummy.position.set(x, 0.012, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(w, 1, d); put(under); }
    under.instanceMatrix.needsUpdate = true;
    const blobs = many(keep(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), blobMat, 40, 1), sprite = (draw, more) => plain({ map: paintOn(64, 64, draw), transparent: true, depthWrite: false, toneMapped: false, ...more });
    const heartPath = (g) => { g.beginPath(); g.moveTo(32, 54); g.bezierCurveTo(2, 34, 8, 8, 24, 10); g.bezierCurveTo(30, 11, 32, 17, 32, 20); g.bezierCurveTo(32, 17, 34, 11, 40, 10); g.bezierCurveTo(56, 8, 62, 34, 32, 54); };
    const kinds = {
        heart: many(quad, sprite((g) => { heartPath(g); g.fillStyle = '#FF5C7A'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); }), 40, 6), star: many(quad, sprite((g) => { g.translate(32, 32); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 7 : 30, a = i * 0.785; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); }, { blending: T.AdditiveBlending }), 50, 6, true),
        bubble: many(quad, sprite((g) => { const f = g.createRadialGradient(26, 24, 4, 32, 32, 30); f.addColorStop(0, 'rgba(255,255,255,.5)'); f.addColorStop(0.6, 'rgba(220,244,255,.12)'); f.addColorStop(0.92, 'rgba(255,255,255,.75)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(22, 20, 6, 4, -0.7, 0, 7); g.fill(); }), 70, 5),
        smoke: many(quad, plain({ map: keep(smokeMap()), transparent: true, depthWrite: false }), 40, 4, true), glow: many(quad, plain({ map: keep(glowMap()), transparent: true, depthWrite: false, blending: T.AdditiveBlending }), 24, 5, true),
        drop: many(keep(orb(1)), std({ color: 0xBDEBFA, roughness: 0.05, transparent: true, opacity: 0.85 }), 130, 3), sore: many(quad, sprite((g) => { g.lineWidth = 7; g.strokeStyle = '#fff'; g.beginPath(); g.arc(32, 32, 25, 0, 7); g.stroke(); g.lineWidth = 5; g.strokeStyle = '#E8232F'; g.beginPath(); g.arc(32, 32, 25, 0, 7); g.stroke(); g.fillStyle = 'rgba(232,35,47,.2)'; g.fill(); }, { depthTest: false }), 2, 7), zed: many(quad, sprite((g) => { g.font = '900 52px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = 'rgba(70,60,130,.85)'; g.strokeText('z', 32, 30); g.fillStyle = '#fff'; g.fillText('z', 32, 30); }), 14, 6), tuft: many(keep(new T.IcosahedronGeometry(1, 1)), std({ color: 0xffffff, roughness: 1 }), 70, 0, true), crumb: many(keep(new T.IcosahedronGeometry(0.03, 0)), std({ color: 0xB07434 }), 60), coin: many(keep(tube(0.09, 0.09, 0.025)), std({ color: 0xFFC93D, roughness: 0.25, metalness: 0.4, emissive: 0x7A4E00 }), 30)
    };
    const leash = many(keep(new T.BoxGeometry(1, 1, 1)), std({ color: 0xD9402E, roughness: 0.7 }), 40), ringGeo = keep(new T.RingGeometry(0.4, 0.5, 40).rotateX(-Math.PI / 2)), spot = new T.Mesh(ringGeo, plain({ color: 0xFFD75A, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false })), arrow = new T.Mesh(keep(new T.ConeGeometry(0.16, 0.3, 4)), std({ color: 0xFFD75A, emissive: 0xA87400 }));
    spot.renderOrder = 2; arrow.rotation.x = Math.PI; scene.add(spot, arrow);

    // ---------- Aletler ----------
    const tools = {
        su: kit(k => { k.add(tube(0.03, 0.035, 0.42), C.steel, 0, 0.22, 0.16, { r: [0.6, 0, 0] }).add(tube(0.15, 0.09, 0.09), C.white, 0, 0, 0).add(tube(0.13, 0.13, 0.02), C.blue, 0, -0.05, 0); }, glossy),
        tara: kit(k => { k.add(soft(0.42, 0.07, 0.13, 0.03), C.coral, 0, 0.04, 0).add(tube(0.028, 0.034, 0.3), C.coral, 0.3, 0.09, 0, { r: [0, 0, -1.3] }); for (let i = 0; i < 9; i++) k.add(tube(0.008, 0.005, 0.13, 6), C.steel, -0.18 + i * 0.045, -0.05, 0); }, glossy),
        kes: kit(k => { for (const s of [-1, 1]) k.add(soft(0.05, 0.4, 0.025, 0.012), C.steel, s * 0.045, -0.12, 0, { r: [0, 0, s * 0.2] }).add(new T.TorusGeometry(0.075, 0.022, 8, 18), C.lilac, s * 0.1, 0.17, 0); k.add(orb(0.028), C.sun, 0, 0.03, 0.02); }, glossy),
        kopuk: kit(k => { k.add(soft(0.34, 0.17, 0.24, 0.07), C.sun, 0, 0, 0).add(soft(0.34, 0.06, 0.24, 0.03), C.leaf, 0, 0.1, 0); for (const [x, z, r] of [[-0.1, 0.06, 0.05], [0.09, 0.08, 0.06], [0.02, -0.07, 0.05], [0.14, -0.05, 0.04]]) k.add(orb(r), C.white, x, -0.09, z); }, painted),
        kurut: kit(k => { k.add(tube(0.11, 0.13, 0.34), C.coral, 0, 0, 0).add(tube(0.075, 0.09, 0.14), C.white, 0, -0.22, 0).add(tube(0.045, 0.05, 0.28), 0xF59A84, 0, 0.1, 0.2, { r: [1.25, 0, 0] }); }, glossy)
    };
    Object.assign(tools, {
        el: kit(k => { k.add(orb(1), 0xF2C09A, 0, 0, 0, { s: [0.13, 0.05, 0.12] }).add(soft(0.17, 0.09, 0.14, 0.04), C.white, 0, 0.03, 0.18); for (let i = 0; i < 4; i++) k.add(orb(1), 0xF2C09A, -0.09 + i * 0.06, -0.01, -0.13, { s: [0.031, 0.032, 0.09] }); k.add(orb(1), 0xF2C09A, 0.14, 0, -0.02, { s: [0.034, 0.03, 0.07], r: [0, -0.7, 0] }); }),
        stetoskop: kit(k => { k.add(tube(0.1, 0.1, 0.04, 24), C.steel, 0, 0, 0, { r: [Math.PI / 2, 0, 0] }).add(tube(0.075, 0.075, 0.05, 24), C.white, 0, 0, 0, { r: [Math.PI / 2, 0, 0] }).add(tube(0.03, 0.03, 0.1), C.steel, 0, 0.12, 0.02); for (let i = 0; i < 34; i++) k.add(orb(0.02), C.deep, Math.sin(i * 0.13) * 0.09, 0.18 + i * 0.013, 0.03 + i * 0.008); }, glossy),
        cimbiz: kit(k => { for (const s of [-1, 1]) k.add(soft(0.026, 0.4, 0.035, 0.012), C.steel, s * 0.035, 0.2, 0, { r: [0, 0, s * -0.12] }); k.add(soft(0.05, 0.06, 0.045, 0.015), C.coral, 0, 0.41, 0); }, glossy),
        bandaj: kit(k => k.add(tube(0.13, 0.13, 0.13, 24), C.white, 0, 0.06, 0, { r: [Math.PI / 2, 0, 0] }).add(tube(0.045, 0.045, 0.14), 0xE8455F, 0, 0.06, 0, { r: [Math.PI / 2, 0, 0] }).add(soft(0.16, 0.02, 0.12, 0.008), 0xF1ECE2, -0.12, -0.06, 0)),
        damla: kit(k => k.add(tube(0.075, 0.085, 0.2), 0xC98A3C, 0, 0.2, 0).add(tube(0.05, 0.06, 0.1), C.white, 0, 0.34, 0).add(tube(0.028, 0.012, 0.12), C.white, 0, 0.05, 0), glossy),
        surup: kit(k => k.add(orb(1), C.steel, 0, 0, 0, { s: [0.1, 0.035, 0.075] }).add(orb(1), 0xE8455F, 0, 0.014, 0, { s: [0.08, 0.026, 0.058] }).add(soft(0.3, 0.02, 0.04, 0.01), C.steel, 0.22, 0.05, 0, { r: [0, 0, 0.3] }), glossy)
    });
    Object.assign(tools, {
        kirp: kit(k => { k.add(soft(0.17, 0.4, 0.15, 0.06), C.deep, 0, 0.2, 0).add(soft(0.18, 0.09, 0.16, 0.03), C.sun, 0, 0.13, 0).add(soft(0.22, 0.07, 0.13, 0.02), C.steel, 0, -0.03, 0); for (let i = 0; i < 7; i++) k.add(soft(0.018, 0.09, 0.03, 0.006), 0xDDE4EA, -0.09 + i * 0.03, -0.09, 0); }, glossy),
        firca: kit(k => k.add(soft(0.36, 0.09, 0.2, 0.04), C.wood, 0, 0.06, 0).add(soft(0.12, 0.04, 0.22, 0.02), C.coral, 0, 0.12, 0).add(soft(0.32, 0.1, 0.16, 0.02), 0xF3E3BE, 0, -0.03, 0)),
        kazi: kit(k => k.add(tube(0.032, 0.026, 0.3), C.coral, 0, 0.26, 0).add(tube(0.014, 0.014, 0.12), C.steel, 0, 0.06, 0).add(tube(0.013, 0.007, 0.1), C.steel, 0, 0.01, -0.035, { r: [1.1, 0, 0] }), glossy),
        yagla: kit(k => k.add(tube(0.026, 0.03, 0.3), C.wood, 0, 0.24, 0).add(tube(0.045, 0.045, 0.06), C.steel, 0, 0.08, 0).add(orb(1), 0xD9912C, 0, 0.0, 0, { s: [0.055, 0.085, 0.04] }), glossy)
    });
    tools.sil = tools.firca;
    // Toynağın tabanındaki çamur, toz ve yağ; her nokta fırça geçtikçe değişir
    const CELLS = Array.from({ length: 46 }, (_, i) => { const a = i * 2.4, r = Math.sqrt((i + 0.4) / 46) * 0.06; return [Math.cos(a) * r, Math.sin(a) * r]; }), sole = new T.Matrix4(), hoofAt = new T.Vector3(), cellAt = new T.Matrix4();
    const grit = rooms.bahce && [many(keep(new T.IcosahedronGeometry(0.0145, 1)), std({ color: 0x6B4526, roughness: 1 }), 46), many(keep(new T.CylinderGeometry(0.013, 0.013, 0.0016, 8)), std({ color: 0xB79A70, roughness: 1, transparent: true, opacity: 0.8 }), 46), many(keep(new T.CylinderGeometry(0.0125, 0.0125, 0.0012, 10)), std({ color: 0xFFD98A, roughness: 0.02, metalness: 0.2, transparent: true, opacity: 0.42 }), 46)];
    let hoof = null;
    const hoofOf = (id) => hoof?.id === id ? hoof : (hoof = { id, dirt: new Float32Array(46).fill(1), dust: new Float32Array(46).fill(1), oil: new Float32Array(46) });
    const ball = kit(k => k.add(orb(0.13), C.coral).add(new T.TorusGeometry(0.128, 0.018, 8, 28), C.white).add(new T.TorusGeometry(0.128, 0.018, 8, 28), C.white, 0, 0, 0, { r: [0, Math.PI / 2, 0] }));
    ball.visible = false;
    tools.durula = tools.su;
    for (const t of Object.values(tools)) t.visible = false;

    // ---------- Canlılar ----------
    // Süsler: seçilen parça ilk kullanıldığında kurulur, ötekiler gizlenir
    const bits = { 'isik.flama': flags }, papers = { pati: pattern }, floors = { mese: planks, ceviz: planks }, CX = 4, CZ = -4.95;
    const PAPER = {
        cizgi: (g) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#D6EFE6' : '#F6FBF5'; g.fillRect(i * 32, 0, 32, 512); if (i % 2) { g.fillStyle = 'rgba(94,176,156,.55)'; g.fillRect(i * 32 + 3, 0, 2, 512); g.fillRect(i * 32 + 27, 0, 2, 512); } } },
        cicek: (g) => { g.fillStyle = '#FDEBEC'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 18; i++) { const x = (i % 3) * 171 + (Math.floor(i / 3) % 2) * 85 + 42, y = Math.floor(i / 3) * 85 + 42, c = ['#EE8CA4', '#F2B45A', '#B79AE8'][i % 3]; g.strokeStyle = '#8FBF7A'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 10, y + 18, x + 2, y + 34); g.stroke(); g.fillStyle = '#8FBF7A'; g.beginPath(); g.ellipse(x + 12, y + 22, 9, 4, -0.6, 0, 7); g.fill(); g.fillStyle = c; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.257) * 9, y + Math.sin(k * 1.257) * 9, 7.5, 0, 7); g.fill(); } g.fillStyle = '#FFF3C4'; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); } },
        gece: (g) => { g.fillStyle = '#4A5A94'; g.fillRect(0, 0, 512, 512); const star = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * 0.45 : r, a = i * 0.628 - 1.57; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }; for (let i = 0; i < 34; i++) star((i * 0.618 * 512) % 480 + 16, (i * 0.7549 * 512) % 480 + 16, 5 + i % 4 * 4, i % 3 ? '#F7E3A0' : '#C9D4F6'); g.fillStyle = '#F7E3A0'; for (const [x, y] of [[120, 130], [380, 380]]) { g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill(); g.fillStyle = '#4A5A94'; g.beginPath(); g.arc(x + 15, y - 8, 30, 0, 7); g.fill(); g.fillStyle = '#F7E3A0'; } }
    };
    const tiles = (a, b) => (g) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? a : b; g.fillRect(x * 128, y * 128, 128, 128); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x * 128 + 5, y * 128 + 5, 118, 8); g.strokeStyle = 'rgba(110,80,60,.28)'; g.lineWidth = 3; g.strokeRect(x * 128, y * 128, 128, 128); } }, TILE = { nane: tiles('#A9DCCB', '#FBF6E8'), seker: tiles('#F6B3BF', '#FFF6F0') };
    const BITS = {
        'kose.saksi': (k) => { k.add(tube(0.27, 0.2, 0.42), C.coral, CX, 0.21, CZ).add(tube(0.29, 0.29, 0.08), 0xF59A84, CX, 0.42, CZ); for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.1 + i * 0.022, y = 0.68 + i * 0.075; k.add(orb(1), i % 2 ? C.leaf : 0x7CC05E, CX + Math.cos(a) * r, y, CZ + Math.sin(a) * r, { s: [0.2, 0.055, 0.11], r: [0, -a, 0.65 - i * 0.03] }); } },
        'kose.ayicik': (k) => { const F = 0xC98F58, P = 0xF0D3A8, y = 0.02, z = CZ + 0.05, x = CX - 0.02; k.add(orb(1), F, x, y + 0.36, z, { s: [0.33, 0.37, 0.29] }).add(orb(1), P, x, y + 0.34, z + 0.13, { s: [0.22, 0.26, 0.19] }).add(orb(0.27), F, x, y + 0.9, z + 0.03).add(orb(1), P, x, y + 0.84, z + 0.24, { s: [0.13, 0.1, 0.09] }).add(orb(0.035), 0x2A1C16, x, y + 0.88, z + 0.33); for (const s of [-1, 1]) k.add(orb(0.1), F, x + s * 0.21, y + 1.12, z).add(orb(0.06), P, x + s * 0.21, y + 1.12, z + 0.06).add(orb(0.034), 0x2A1C16, x + s * 0.1, y + 0.96, z + 0.27).add(orb(1), F, x + s * 0.33, y + 0.46, z + 0.12, { s: [0.1, 0.22, 0.11], r: [-0.7, 0, s * 0.5] }).add(orb(1), F, x + s * 0.2, y + 0.13, z + 0.3, { s: [0.13, 0.13, 0.22] }).add(orb(1), P, x + s * 0.2, y + 0.14, z + 0.49, { s: [0.085, 0.085, 0.04] }).add(orb(1), 0xE0353A, x + s * 0.1, y + 0.66, z + 0.25, { s: [0.1, 0.07, 0.04], r: [0, 0, s * 0.3] }); k.add(orb(0.04), 0xF0605A, x, y + 0.66, z + 0.28); },
        'kose.akvaryum': (k) => { k.add(soft(1.02, 0.52, 0.66, 0.04), C.wood, CX - 0.05, 0.26, CZ).add(soft(0.96, 0.52, 0.56, 0.03), 0x7FD0EC, CX - 0.05, 0.8, CZ).add(soft(0.97, 0.1, 0.57, 0.02), 0xF0DCA6, CX - 0.05, 0.59, CZ).add(soft(1, 0.04, 0.6, 0.015), C.white, CX - 0.05, 0.55, CZ).add(soft(0.86, 0.02, 0.46, 0.005), 0xB6EAF8, CX - 0.05, 1.065, CZ); for (const [a, b] of [[-0.49, -0.29], [0.49, -0.29], [-0.49, 0.29], [0.49, 0.29]]) k.add(soft(0.035, 0.56, 0.035, 0.01), C.white, CX - 0.05 + a, 0.82, CZ + b); for (const [x, y, c, s] of [[-0.25, 0.86, 0xF28A2E, 1], [0.16, 0.76, 0xF2C32E, -1], [0.02, 0.95, 0xE8455F, 1]]) k.add(orb(1), c, CX - 0.05 + x, y, CZ + 0.285, { s: [0.085, 0.055, 0.02] }).add(new T.ConeGeometry(0.05, 0.07, 4), c, CX - 0.05 + x - s * 0.1, y, CZ + 0.285, { s: [1, 1, 0.3], r: [0, 0, s * -Math.PI / 2] }).add(orb(0.012), 0x1A1010, CX - 0.05 + x + s * 0.05, y + 0.012, CZ + 0.304); for (let i = 0; i < 7; i++) k.add(orb(1), i % 2 ? 0x3FA35A : 0x62BF5E, CX - 0.45 + i * 0.13, 0.7 + i % 3 * 0.04, CZ + 0.283, { s: [0.018, 0.09 + i % 3 * 0.035, 0.01], r: [0, 0, (i % 3 - 1) * 0.25] }); for (const [x, z, c] of [[-0.2, 0.05, 0xF28A2E], [0.15, -0.08, 0xE8455F], [0.25, 0.12, 0xF2C32E]]) k.add(orb(1), c, CX - 0.05 + x, 1.072, CZ + z, { s: [0.08, 0.008, 0.035], r: [0, x * 6, 0] }); },
        'kose.papagan': (k) => { const y = 1.02; k.add(tube(0.3, 0.34, 0.06), C.wood, CX, 0.03, CZ).add(tube(0.03, 0.035, 0.98), C.wood, CX, 0.5, CZ).add(tube(0.028, 0.028, 0.62), 0xD9A766, CX, y - 0.02, CZ, { r: [0, 0, Math.PI / 2] }).add(tube(0.09, 0.07, 0.07), C.steel, CX + 0.3, y + 0.03, CZ).add(tube(0.08, 0.06, 0.03), 0xF2C32E, CX + 0.3, y + 0.06, CZ); k.add(orb(1), 0xE0353A, CX - 0.06, y + 0.2, CZ, { s: [0.13, 0.21, 0.13], r: [0.2, 0, 0] }).add(orb(0.115), 0xE0353A, CX - 0.06, y + 0.44, CZ + 0.05).add(orb(1), 0xFDF6EA, CX - 0.06, y + 0.44, CZ + 0.12, { s: [0.095, 0.07, 0.06] }).add(orb(1), 0x2A2628, CX - 0.06, y + 0.41, CZ + 0.18, { s: [0.035, 0.055, 0.04] }).add(orb(1), 0xE0353A, CX - 0.06, y - 0.16, CZ - 0.1, { s: [0.05, 0.27, 0.03], r: [0.25, 0, 0] }).add(orb(1), 0x2F6BD8, CX - 0.06, y - 0.2, CZ - 0.12, { s: [0.035, 0.27, 0.025], r: [0.25, 0, 0.1] }); for (const s of [-1, 1]) k.add(orb(1), 0x2F6BD8, CX - 0.06 + s * 0.125, y + 0.17, CZ - 0.02, { s: [0.04, 0.19, 0.1], r: [0.25, 0, s * 0.12] }).add(orb(1), 0xF2C32E, CX - 0.06 + s * 0.13, y + 0.26, CZ, { s: [0.042, 0.07, 0.09] }).add(orb(0.02), 0x120E0E, CX - 0.06 + s * 0.07, y + 0.48, CZ + 0.15).add(orb(1), 0x8A8A90, CX - 0.06 + s * 0.05, y, CZ + 0.02, { s: [0.025, 0.03, 0.045] }); },
        'isik.ampul': (k) => { for (let i = 0; i < 22; i++) { const u = i / 21, x = -4.1 + i * 0.2, y = 2.76 - Math.abs(Math.sin(u * Math.PI * 3)) * 0.22; k.add(orb(0.018), 0x4A3A30, x + 0.1, y + 0.03, -5.96); if (i % 2) k.add(orb(0.085), [0xFFE08A, 0xFFB3A0, 0xA8E8D8, 0xFFD0E0][(i >> 1) % 4], x, y - 0.06, -5.94, { s: [1, 1.25, 1] }).add(tube(0.03, 0.03, 0.04), 0x4A3A30, x, y + 0.03, -5.95); } },
        'isik.balon': (k) => { for (const [cx, n] of [[-3.9, 5], [0.35, 4], [2.75, 4]]) for (let i = 0; i < n; i++) { const c = [C.coral, C.sun, C.blue, C.lilac, C.mint][(i + n) % 5], x = cx + (i % 3 - 1) * 0.26, y = 2.2 + (i >> 1) * 0.24 + i % 2 * 0.1; k.add(orb(1), c, x, y, -5.8 + i % 2 * 0.12, { s: [0.17, 0.21, 0.17] }).add(orb(0.035), 0xFFFFFF, x - 0.07, y + 0.09, -5.65 + i % 2 * 0.12).add(tube(0.006, 0.006, 0.9), C.white, (x + cx) / 2, y - 0.62, -5.85, { r: [0, 0, (x - cx) * -0.9] }); } },
        'isik.yildiz': (k) => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.07 : 0.155, a = i * 0.628 + 1.571; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const star = new T.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 }); for (let i = 0; i < 9; i++) { const x = -4 + i * 0.5, y = 2.42 + (i * 0.618) % 1 * 0.35; k.add(tube(0.005, 0.005, 2.95 - y), C.white, x, (2.95 + y) / 2, -5.94).add(star, i % 3 ? 0xFFD75A : 0xFFF0B8, x, y, -5.95, { r: [0, 0, (i % 3 - 1) * 0.2], s: 0.8 + i % 2 * 0.35 }); } k.add(new T.TorusGeometry(0.19, 0.075, 10, 22, 3.6), 0xFFE08A, 3.2, 2.55, -5.9, { r: [0, 0, 0.9] }); }
    };
    let keeper = null, apron = null, focus = '';
    /** Seçilen süsleri takar; önizlemede de kullanılır */
    const style = (look) => {
        if (!(look.duvar in papers)) { papers[look.duvar] = paintOn(512, 512, PAPER[look.duvar]); papers[look.duvar].wrapS = papers[look.duvar].wrapT = T.RepeatWrapping; }
        for (const p of paper) { if (p.id === look.duvar) continue; p.id = look.duvar; p.mat.map = keep(papers[look.duvar].clone()); p.mat.map.repeat.set(p.wide, 1); p.mat.map.needsUpdate = true; }
        if (!(look.zemin in floors)) { const m = floors[look.zemin] = paintOn(512, 512, TILE[look.zemin]); m.wrapS = m.wrapT = T.RepeatWrapping; m.repeat.set(9.2 / 2.6, LONG / 2.6); }
        ground.map = floors[look.zemin]; ground.color.set(look.zemin === 'ceviz' ? 0xA8755A : 0xF1F0F6); ground.roughness = look.zemin in TILE ? 0.3 : 0.48;
        for (const slot of ['kose', 'isik']) { const id = `${slot}.${look[slot]}`; bits[id] ||= kit(BITS[id], id === 'kose.akvaryum' ? glossy : painted, 0, 0, 0, slot === 'kose'); for (const k in bits) if (k.startsWith(slot)) bits[k].visible = k === id; }
        if (apron !== look.onluk) { apron = look.onluk; keeper?.dispose(); keeper = new Person(scene, 'bakici', 1.14, APRONS[apron]); }
    };
    style(day.shop.look);
    const owners = new Map(), pets = new Map();
    const parts = [], point = new T.Vector3(), eye = new T.Vector3(), aim = new T.Vector3(0, 0.5, 0), from = new T.Vector3(0, 14, 10), right = new T.Vector3(), up = new T.Vector3();
    let now = 0, view = { w: 1, h: 1, back: 17 }, quality = 0, tool = null, screen = null, bowl = 0, swing = 0, first = true, fall = 0, close = false;
    const few = (n) => calm.matches ? Math.ceil(n / 3) : quality > 1 ? Math.ceil(n * 0.6) : n;
    const spawn = (kind, x, y, z, o) => { if (parts.length > 260) parts.shift(); parts.push({ kind, x, y, z, vx: 0, vy: 0, vz: 0, g: 0, life: 1, s: 0.2, color: 0xffffff, a: Math.random() * 6, ...o }); };
    const burst = (kind, x, y, z, n, v, o) => { for (let i = 0; i < few(n); i++) { const a = Math.random() * 6.28, e = Math.random(); spawn(kind, x, y, z, { vx: Math.cos(a) * v * (0.4 + e), vy: v * (0.5 + Math.random()), vz: Math.sin(a) * v * (0.4 + e), life: 0.6 + Math.random() * 0.6, ...o }); } };
    const between = (o, k) => [o.px + (o.x - o.px) * k, o.pz + (o.z - o.pz) * k];
    const face = (o, want, k) => { o.turn = o.turn === undefined ? want : o.turn + Math.atan2(Math.sin(want - o.turn), Math.cos(want - o.turn)) * k; return o.turn; };
    const blob = (x, y, z, s) => { dummy.position.set(x, y + 0.018, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(s, 1, s); put(blobs); };

    /** Bakım yerindeki hayvanın duruşu */
    const penSpot = (g) => ({ x: PENS[g.slot].x, y: 0.19, z: PENS[g.slot].z, turn: 0.22 });
    const perch = (need) => need === 'sevgi' || need === 'yuva' ? penSpot(run.care.guest) : need === 'kirk' ? { x: SHEAR_AT.x, y: 0.2, z: SHEAR_AT.z, turn: 0.95 } : need === 'nal' ? { x: BARN.x, y: 0.14, z: BARN.z - 0.2, turn: 0 } : need === 'bak' ? { x: vet.x, y: 0.7, z: vet.z + 0.05, turn: 0.95 } : need === 'oyna' ? { x: yard.x, y: 0, z: yard.z, turn: 0, free: true } : need === 'tara' ? { x: desk.x, y: 0.7, z: desk.z + 0.05, turn: 0.95 } : need === 'yika' ? { x: tub.x, y: 0.31, z: tub.z + 0.05, turn: 0.95 } : { x: meal.x - 0.16, y: 0.14, z: meal.z + 0.04, turn: Math.PI / 2 };
    /** Hayvanın yüzey noktalarının ekrandaki yeri; fırça buna göre boyar */
    const spots = (pet) => {
        const r = pet.rig, p = r.mesh.geometry.attributes.position, b = r.mesh.geometry.attributes.aBone; r.mesh.updateMatrixWorld();
        screen ||= new Float32Array(9000 * 2);
        for (let i = 0; i < r.soft; i++) { point.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(r.bones[b.getX(i)]).applyMatrix4(r.mesh.matrixWorld).project(camera); screen[i * 2] = (point.x + 1) / 2 * view.w; screen[i * 2 + 1] = (1 - point.y) / 2 * view.h; }
        return screen;
    };
    /** Aleti parmağın altında, hayvanın hemen önünde tutar */
    const hold = (id, px, py, hit) => {
        point.set(px / view.w * 2 - 1, 1 - py / view.h * 2, 0.5).unproject(camera).sub(camera.position).normalize();
        const s = perch(run.care.need), near = run.care.need === 'nal', at = near ? hoofAt.setFromMatrixPosition(sole) : null, depth = near ? camera.position.distanceTo(at) - 0.05 : Math.hypot(camera.position.x - s.x, camera.position.y - s.y - 0.4, camera.position.z - s.z) - 0.55;
        tool = { id, x: camera.position.x + point.x * depth, y: camera.position.y + point.y * depth, z: camera.position.z + point.z * depth, hit, age: 0 };
    };
    const person = (id, who) => { const o = new Person(scene, OWNERS[who % OWNERS.length], 1.1 + (who % 3) * 0.03); owners.set(id, o); return o; };
    /** Ailenin çocuğu büyüğünün yanında durur, arkasından yürür */
    const child = (id, who, big, pace, joy, dt, live) => { const key = `${id}k`; live.add(key); const o = owners.get(key) || (owners.set(key, new Person(scene, OWNERS[(who + 3) % OWNERS.length], 0.8)), owners.get(key)), a = big.mesh.position, r = big.mesh.rotation.y, x = a.x - Math.cos(r) * 0.62 - Math.sin(r) * 0.12, z = a.z + Math.sin(r) * 0.62 - Math.cos(r) * 0.12; o.mesh.position.set(x, 0, z); o.mesh.rotation.y = r; o.update(dt, { speed: pace, act: joy || !pace ? 'sevin' : 'dur' }); blob(x, 0, z, 0.7); };
    const subject = () => run.care && pets.get(run.care.guest.id);

    const api = {
        canvas: renderer.domElement,
        /** Geliştirme alınınca gün yeniden kurulur */
        use(next) { run = next; },
        style, look(slot) { focus = slot; },
        lower() { if (quality < DETAIL.length - 1) { quality++; api.size(); } },
        size() {
            const w = stage.clientWidth, h = stage.clientHeight, q = DETAIL[quality];
            if (!w || !h) return;
            renderer.setPixelRatio(Math.min(q.ratio, devicePixelRatio || 1)); renderer.setSize(w, h, false);
            if (sun.castShadow !== Boolean(q.shadow) || sun.shadow.mapSize.x !== q.shadow) { sun.castShadow = Boolean(q.shadow); if (q.shadow) sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
            camera.aspect = w / h; view = { w, h, back: Math.max(13, HALF_WIDTH / (Math.tan(20 * Math.PI / 180) * camera.aspect)) };
            camera.updateProjectionMatrix();
        },
        toScreen(x, y, z) { point.set(x, y, z).project(camera); return [(point.x + 1) / 2 * view.w, (1 - point.y) / 2 * view.h]; },
        come() { swing = 1.6; },
        adopted(g, f) { const o = owners.get(f.id), kid = owners.get(`${f.id}k`); if (o) { owners.delete(f.id); owners.set(g.id, o); } if (kid) { owners.delete(`${f.id}k`); owners.set(`${g.id}k`, kid); } api.hearts(f.x, 1.5, f.z, 8); burst('coin', f.x, 1.1, f.z, 9, 1.5, { g: 6, s: 1, life: 0.9, to: run.me }); },
        /** Eşleşme anı: bölmede kalpler ve ışıltı */
        matched(g) { const s = penSpot(g); api.hearts(s.x, 0.9, s.z + 0.2, 10); burst('star', s.x, 0.8, s.z + 0.3, 12, 1.7, { s: 0.16, color: 0xE8B040, life: 0.7 }); },
        /** Defter için küçük fotoğraf: hayvan tek başına ya da yeni sahibiyle. Adres (data:) döner */
        photo({ breed, who = null, tone = 0 }) {
            const key = `${breed}|${who}|${who === null ? 0 : tone}`;
            if (photos.has(key)) return photos.get(key);
            const small = new T.Scene(), lens = new T.PerspectiveCamera(26, 1, 0.1, 30), wide = who !== null, light = new T.DirectionalLight(0xFFE9C8, 1.9), size = 260;
            const farm = { koyun: [0.95, 3.5, 0.44], midilli: [1.25, 4.6, 0.66], tavuk: [0.62, 2.1, 0.3] }[breed];
            small.background = new T.Color([0xF9D9B8, 0xCDE6F3, 0xD9EBCB, 0xEAD9F4][(FRIENDS.indexOf(breed) + (wide ? who : 0)) % 4]);
            studio(renderer, small, { name: 'petshop', intensity: 0.42, wall: 0xF6E6CE, floor: 0xC99B6B }); small.add(new T.HemisphereLight(0xFFF8EC, 0xC9A47E, 1), light); light.position.set(-2, 4, 4);
            const pet = makePet(small, breed), pose = (o, act) => { for (let i = 0; i < 40; i++) o.update(1 / 30, { act }); }; let owner = null;
            pet.t = 1.2; pet.blink = 9; pet.coat?.(COAT[quality]); if (breed === 'koyun') pet.rig.fill(0, 0, 0, 1, pet.face); pose(pet, farm ? 'dur' : 'otur'); pet.mesh.rotation.y = wide ? 0.25 : farm ? 0.75 : 0.5;
            if (wide) { pet.wear('fular', tone); pet.update(0.01, { act: 'otur' }); owner = new Person(small, OWNERS[who % OWNERS.length], 1.1); owner.blink = 9; pose(owner, 'dur'); owner.mesh.position.set(-0.42, 0, -0.35); owner.mesh.rotation.y = 0.25; pet.mesh.position.x = 0.3; lens.position.set(0, 1.05, 4.3); lens.lookAt(0, 0.66, 0); } else if (farm) { lens.position.set(0, farm[0], farm[1]); lens.lookAt(0.02, farm[2], 0); } else { lens.position.set(0, 0.95, 2.9); lens.lookAt(0.02, 0.4, 0); }
            renderer.setPixelRatio(1); renderer.setSize(size, size, false); renderer.render(small, lens);
            const url = renderer.domElement.toDataURL('image/webp', 0.86); photos.set(key, url);
            pet.dispose(); owner?.dispose(); light.dispose(); api.size(); renderer.render(scene, camera);
            return url;
        },
        /** Hayvan pansiyona geçince aynı gövde yeni misafirin olur */
        board(g, lodger) { const p = pets.get(g.id); if (p) { pets.delete(g.id); pets.set(lodger.id, p); } const n = NOOKS[lodger.slot]; api.hearts(n.x, 0.8, n.z, 6); burst('coin', g.x - 0.3, 1.1, g.z, 6, 1.4, { g: 6, s: 1, life: 0.9, to: run.me }); },
        healed(g) { const p = pets.get(g.id); if (!p) return; p.healed(g.ache); const { x, y, z } = p.mesh.position; burst('star', x, y + 0.6, z + 0.3, 10, 1.6, { s: 0.16, color: 0xE8B040, life: 0.6 }); api.hearts(x, y + 0.7, z, 6); tool = null; },
        /** Ekrandaki noktanın zemindeki yeri */
        floor(px, py) { point.set(px / view.w * 2 - 1, 1 - py / view.h * 2, 0.5).unproject(camera).sub(camera.position); const k = -camera.position.y / Math.min(-0.05, point.y); return [camera.position.x + point.x * k, camera.position.z + point.z * k]; },
        /** Elle okşama: parmak hayvanın üstündeyse true */
        pat(px, py) { const pet = subject(); if (!pet) return false; const at = spots(pet), r = Math.min(view.w, 460) * 0.07; let hit = false; for (let i = 0; i < pet.rig.soft && !hit; i += 3) hit = Math.hypot(at[i * 2] - px, at[i * 2 + 1] - py) < r; hold('el', px, py, hit); if (hit && Math.random() < 0.09) api.hearts(tool.x, tool.y + 0.1, tool.z, 1); return hit; },
        /** Muayene aletini tutar; ağrıyan yere yakınlığı 0..1 döndürür */
        probe(px, py, id) {
            const pet = subject(); if (!pet) return 0;
            pet.mesh.updateMatrixWorld(); if (!pet.sorePoint(point)) return 0;
            point.project(camera); const d = Math.hypot((point.x + 1) / 2 * view.w - px, (1 - point.y) / 2 * view.h - py), near = Math.max(0, 1 - d / (Math.min(view.w, 460) * 0.3));
            hold(id, px, py, near > 0.45); return near;
        },
        /** Dokunulan folluğun numarası ya da -1 */
        nest(px, py) { let best = -1, far = Math.min(view.w, 460) * 0.24; NESTS.forEach(([x, y], i) => { point.set(COOP.x + x, y + 0.2, COOP.z + 0.3).project(camera); const d = Math.hypot((point.x + 1) / 2 * view.w - px, (1 - point.y) / 2 * view.h - py); if (d < far) { far = d; best = i; } }); return best; },
        egg(i) { const [x, y] = NESTS[i]; burst('star', COOP.x + x, y + 0.25, COOP.z + 0.55, 6, 1.2, { s: 0.13, color: 0xE8B040, life: 0.5 }); },
        peck(i) { const [x, y] = NESTS[i]; burst('tuft', COOP.x + x, y + 0.4, COOP.z + 0.5, 7, 0.8, { g: 1.6, s: 0.02, color: 0xF6F0E4, life: 0.9 }); },
        sold2(n) { burst('coin', COOP.x, 1, COOP.z + 0.7, Math.min(9, n + 3), 1.4, { g: 6, s: 1, life: 0.9, to: run.me }); },
        groomed(g) { const p = pets.get(g.id); if (!p) return; const { x, y, z } = p.mesh.position; burst('star', x, y + 0.7, z + 0.4, 14, 1.7, { s: 0.16, color: 0xE8B040, life: 0.7 }); api.hearts(x, y + 0.8, z + 0.2, 7); tool = null; },
        shopper(g) { owners.set(g.id, new Person(scene, OWNERS[g.who % OWNERS.length], 1.1 + (g.who % 3) * 0.03)); swing = 1.6; },
        sold(g) { burst('coin', g.x, 1.1, g.z - 0.5, 8, 1.4, { g: 6, s: 1, life: 0.9, to: run.me }); api.hearts(g.x, 1.5, g.z, 3); },
        filled() { const { raf } = shop; burst('star', raf.x, 1.3, raf.z + 0.6, 8, 1.4, { s: 0.2, color: 0xE8B040, life: 0.5 }); },
        dressed(g) { const p = pets.get(g.id); if (!p) return; p.wear(g.pet.wear, g.pet.tone); const { x, y, z } = p.mesh.position; burst('star', x, y + 0.8, z + 0.2, 8, 1.4, { s: 0.15, color: 0xE8B040, life: 0.6 }); },
        hearts(x, y, z, n = 6) { for (let i = 0; i < few(n); i++) spawn('heart', x + (Math.random() - 0.5) * 0.5, y + Math.random() * 0.2, z + 0.1, { vy: 0.7 + Math.random() * 0.5, vx: (Math.random() - 0.5) * 0.4, life: 1.1 + Math.random() * 0.4, s: 0.2 + Math.random() * 0.1, a: 0 }); },
        paid(g) { const h = run.me; burst('coin', g.x - 0.3, 1.1, g.z, 9, 1.5, { g: 6, s: 1, life: 0.9, to: h }); api.hearts(g.pet.x, 0.8, g.pet.z, 7); burst('star', g.x - 0.3, 1.2, g.z, 6, 1.6, { s: 0.22, color: 0xFFE08A, life: 0.5 }); },
        angry(g) { burst('smoke', g.x, 1.5, g.z, 4, 0.5, { s: 0.35, color: 0x8A8A92 }); },
        /** Fırça: ekrandaki noktanın çevresini o adımın işiyle boyar; temizlenen payı döndürür */
        rub(px, py, dt) {
            const pet = subject(), c = run.care;
            if (!pet || c.state !== 'firca') return 0;
            if (c.need === 'nal') {
                const h = hoofOf(c.guest.id), id = STEPS.nal[c.step].id, r = Math.min(view.w, 460) * 0.1 * brush(run.shop, 'nal'); let hit = false; pet.mesh.updateMatrixWorld(); pet.sole(sole);
                CELLS.forEach(([x, z], i) => { point.set(x, 0, z).applyMatrix4(sole).project(camera); const d = Math.hypot((point.x + 1) / 2 * view.w - px, (1 - point.y) / 2 * view.h - py); if (d > r) return; hit = true; const v = dt * 4.2 * (1 - (d / r) ** 2 * 0.6); if (id === 'kazi') { if (h.dirt[i] > 0 && Math.random() < dt * 5) { point.set(x, 0, z).applyMatrix4(sole); spawn('crumb', point.x, point.y, point.z + 0.03, { vx: (Math.random() - 0.5) * 0.6, vy: 0.4, vz: 0.4, g: 5, life: 0.7, s: 0.42 }); } h.dirt[i] = Math.max(0, h.dirt[i] - v); } else if (id === 'sil') h.dust[i] = Math.max(0, h.dust[i] - v); else h.oil[i] = Math.min(1, h.oil[i] + v); });
                hold(id, px, py, hit); return api.part();
            }
            const id = STEPS[c.need][c.step].id, r = Math.min(view.w, 460) * 0.15 * brush(run.shop, c.need), at = spots(pet), a = pet.rig.care.array, f = pet.face; let hit = false;
            for (let i = 0; i < pet.rig.soft; i++) {
                const d = Math.hypot(at[i * 2] - px, at[i * 2 + 1] - py);
                if (d > r) continue;
                hit = true;
                const v = 255 * dt * 5.5 * (1 - (d / r) ** 2 * 0.7), k = i * 4;
                if (id === 'su') a[k + 2] = Math.min(255, a[k + 2] + v); else if (id === 'kopuk') { a[k + 1] = Math.min(255 * f[i], a[k + 1] + v); a[k] = Math.max(a[k] > 80 ? 80 : 0, a[k] - v * 0.5); } else if (id === 'durula') { a[k + 1] = Math.max(0, a[k + 1] - v); a[k] = Math.max(0, a[k] - v); } else if (id === 'tara') { if (a[k + 3] > 128) a[k + 3] = Math.max(128 * Math.min(1, f[i]), a[k + 3] - v * 0.6); } else if (id === 'kes') a[k + 3] = Math.max(0, a[k + 3] - v * 0.6); else if (id === 'kirp') { if (a[k + 3] > 64 * f[i]) a[k + 3] = Math.max(64 * f[i], a[k + 3] - v * 0.8); } else if (id === 'firca') a[k + 3] = Math.max(0, a[k + 3] - v * 0.4); else a[k + 2] = Math.max(0, a[k + 2] - v);
            }
            if (hit) pet.rig.care.needsUpdate = true;
            hold(id, px, py, hit);
            return api.part();
        },
        /** O adımın ne kadarı bitti (0..1) */
        part() {
            const pet = subject(), c = run.care;
            if (!pet || c.state !== 'firca') return 0;
            if (c.need === 'nal') { const h = hoofOf(c.guest.id), l = [h.dirt, h.dust, h.oil][c.step], s = l.reduce((n, v) => n + v, 0) / l.length; return c.step === 2 ? s : 1 - s; }
            const id = STEPS[c.need][c.step].id, a = pet.rig.care.array, f = pet.face; let sum = 0, all = 0;
            for (let i = 0; i < pet.rig.soft; i += 2) { const k = i * 4, w = id === 'kopuk' || id === 'tara' || id === 'kes' || id === 'kirp' || id === 'firca' ? f[i] : 1; if (w < 0.3) continue; all += w; sum += id === 'su' ? a[k + 2] / 255 : id === 'kopuk' ? a[k + 1] / 255 : id === 'durula' ? w - Math.max(a[k], a[k + 1]) / 255 : id === 'tara' ? w * Math.min(1, 2 - a[k + 3] / 127.5 / w) : id === 'kes' ? w - Math.min(w, a[k + 3] / 128) : id === 'kirp' ? w * Math.min(1, (1 - a[k + 3] / 255 / w) / 0.74) : id === 'firca' ? w - Math.min(w, a[k + 3] / 64) : 1 - a[k + 2] / 255; }
            return all ? sum / all : 0;
        },
        /** Adım bitti: kalan yerler tamamlanır, ışıltı saçılır */
        stepDone(need, step, id) {
            const pet = pets.get(id); if (!pet) return;
            const a = pet.rig.care.array, f = pet.face;
            if (need === 'nal') { const h = hoofOf(id); [h.dirt, h.dust, h.oil][step].fill(step === 2 ? 1 : 0); tool = null; pet.sole(sole); point.setFromMatrixPosition(sole); burst('star', point.x, point.y, point.z + 0.08, 8, 0.7, { s: 0.07, color: 0xE8B040, life: 0.6 }); return; }
            for (let i = 0; i < pet.rig.soft; i++) { const k = i * 4; if (need === 'kirk') a[k + 3] = step ? 0 : 64 * f[i]; else if (need === 'tara') a[k + 3] = step ? 0 : 128 * f[i]; else if (step === 0) a[k + 2] = 255; else if (step === 1) a[k + 1] = 255 * f[i]; else if (step === 2) a[k] = a[k + 1] = 0; else a[k + 2] = 0; }
            pet.rig.care.needsUpdate = true; tool = null;
            const s = perch(need); burst('star', s.x, s.y + 0.5, s.z + 0.3, 8, 1.7, { s: 0.15, color: 0xE8B040, life: 0.6 });
            if (need === 'yika' && step === 2) { pet.shake = 1.1; burst('drop', s.x, 0.8, s.z, 46, 2.6, { g: 9, s: 0.03, life: 0.9 }); }
        },
        sparkle() { burst('star', 1.2, 2, -4.6, 22, 2.4, { s: 0.26, color: 0xFFE08A, life: 0.8 }); api.hearts(2.6, 1.6, -3.4, 5); },
        treasure() { burst('star', 0, 1.5, 0, 30, 3, { s: 0.35, color: 0xFFE08A }); for (let i = 0; i < 5; i++) api.hearts(-2 + i, 0.8, 0.5, 3); },
        /** mode: ready, play, over */
        draw(dt, mode, mid = 1) {
            now += dt; const t = now, c = run.care, h = run.me, ready = mode === 'ready';
            for (const m of [blobs, leash, ...Object.values(kinds)]) m.count = 0;
            const outside = garden.length > 0 && Math.max(aim.z, mode === 'play' ? h.z : 0) > 14; for (const o of garden) o.visible = outside; if (barn && c?.need === 'kirk') barn.visible = false;      // kırkma kamerası ahırın olduğu yerdedir
            // Kamera: dükkân görünüşü ya da bakım yakın çekimi
            const [mx, mz] = between(h, mid);
            if (c?.need === 'oyna') { const wide = Math.max(1, 0.62 / camera.aspect); eye.set(yard.x, 4.5 * wide, yard.z + 5.9 * wide); point.set(yard.x, 0.1, yard.z - 0.35); }
            else if (mode === 'decor') { const wide = Math.max(1, 0.62 / camera.aspect); const [ex, ey, ez, ax, ay] = { kose: [2.1, 4.0, 3.0, 3.3, 0.02], isik: [0.1, 3.7, 4.2, 0.1, 1.05], onluk: [2.3, 2.9, 1.7, 2.35, -0.15] }[focus] || [1.35, 5.4, 5.6, 1.2, -0.2]; eye.set(ex, ey, ez * wide); point.set(ax, ay, -3); }
            else if (c?.need === 'yumurta') { const far = Math.max(3.4, 1.28 / (Math.tan(20 * Math.PI / 180) * camera.aspect)); eye.set(COOP.x, 1.95, COOP.z + 0.45 + far); point.set(COOP.x, view.h < 430 ? 0.72 : 0.9, COOP.z + 0.4); }
            else if (c?.need === 'nal') { const s = perch('nal'), wide = Math.max(1, 0.62 / camera.aspect), away = c.state === 'poz' ? 2.1 : view.h < 430 ? 1.95 : 1.42; eye.set(s.x + 0.2, 1.2, s.z + 0.82 + away * wide); point.set(s.x + 0.07, 0.8, s.z + 0.5); }
            else if (c?.guest?.pup) { const s = penSpot(c.guest), wide = Math.max(1, 0.62 / camera.aspect); eye.set(s.x + 0.28, 1.5 * wide, s.z + 3.1 * wide); point.set(s.x, 0.3, s.z); }
            else if (c) { const s = STATIONS[c.need], w = c.need !== 'besle', high = c.need === 'kirk' ? 0.1 : c.need === 'tara' || c.need === 'bak' ? 0.36 : 0, wide = Math.max(1, 0.62 / camera.aspect), z = (w ? 2.85 : 3.3) * wide; eye.set(s.x + (w ? 0.45 : 0.25), (w ? 1.75 : 1.6) * wide ** 0.6 + high, s.z + z); point.set(s.x + (w ? 0.02 : 0.08), (w ? 0.42 : 0.24) + high, s.z); }
            else { const x = ready ? Math.sin(t * 0.25) * 0.7 : mx * 0.3, z = Math.max(-0.75, Math.min(B - 5.45, ready ? -0.75 + (B - 4.7) * (0.5 - Math.cos(t * 0.3) * 0.5) : mz - 0.6)); eye.set(x, view.back * 0.8 + 0.2, view.back * 0.6 + z); point.set(x, 0.2, z); }
            // Kısa ekranda bakım penceresi alta çok yer kaplar; hayvan yukarı kayar
            if (c && view.h < 430) { const low = c.need === 'oyna' ? 0 : c.need === 'nal' ? 0.2 : 0.24; eye.y -= low; point.y -= low; if (c.need === 'oyna') point.z += 0.8; }
            const e = first ? 1 : 1 - Math.exp(-dt * (c ? 4.6 : 4)); from.lerp(eye, e); aim.lerp(point, e); first = false;
            camera.position.copy(from); camera.lookAt(aim); right.set(1, 0, 0).applyQuaternion(camera.quaternion); up.set(0, 1, 0).applyQuaternion(camera.quaternion);
            // Yakın çekimde gölge haritası yalnızca bakım yerine ayrılır: gölgeler keskin ve ayrıntılı olur
            const near = Boolean(c) && c.need !== 'oyna', sx = near ? aim.x : 0;
            if (near !== close) { close = near; const e = near ? 3 : 0; Object.assign(sun.shadow.camera, { left: -(e || 7), right: e || 7, top: e || 8, bottom: -(e || 8) }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = near ? 0.012 : 0.025; }
            sun.position.set(sx - 4.5, 10, 5.5 + aim.z); sun.target.position.set(sx, 0, aim.z);
            // Hayvanla kamera arasına giren eşya gizlenir; yoksa kuaför, mama ve muayenede hayvan görünmez
            const low = near || from.y < 3.6; for (const [z, list] of tall) { const hide = low && z > aim.z + 0.5 && z < Math.max(from.z, near ? eye.z : 0) + 0.3; for (const m of list) m.visible = !hide; }
            swing = Math.max(0, swing - dt); door.rotation.y = Math.sin(Math.min(1, swing / 0.8) * Math.PI / 2) * 1.35;
            waterMap.offset.set(t * 0.02, Math.sin(t * 0.5) * 0.04); beam.material.opacity = 0.3 + Math.sin(t * 0.3) * 0.04;

            // Bakıcı
            const [kx, kz] = mode === 'decor' ? [focus === 'kose' ? 1.9 : 2.5, -3.8] : [mx, mz];
            keeper.mesh.position.set(kx, 0, kz); keeper.mesh.rotation.y = face(keeper, ready || mode === 'decor' ? 0 : Math.atan2(h.dx, h.dz), Math.min(1, dt * 13)); keeper.mesh.visible = !c || c.need === 'oyna';
            keeper.update(dt, { speed: h.pace, act: mode === 'over' ? 'sevin' : run.box ? 'tasi' : h.lead ? 'tut' : 'dur' }); if (!c) blob(kx, 0, kz, 0.95);
            const ky = keeper.mesh.rotation.y; carton.visible = Boolean(run.box) && !c; carton.position.set(mx + Math.sin(ky) * 0.42, 0.78, mz + Math.cos(ky) * 0.42); carton.rotation.y = ky;
            // Müşteriler ve hayvanları
            const live = new Set();
            if (goods) {
                for (const m of Object.values(goods)) m.count = 0;
                const { raf } = shop, top = shelfRoom(run.shop);
                Object.keys(goods).forEach((id, row) => { for (let i = 0; i < run.stock[id]; i++) { dummy.position.set(raf.x + 1.3 - 2.6 * (i + 0.5) / top, 0.35 + row * 0.32, raf.z + 0.38 - row * 0.4); dummy.rotation.set(0, (i % 2 - 0.5) * 0.24, 0); dummy.scale.setScalar(1.2); put(goods[id]); } });
                for (const s of run.shoppers) {
                    live.add(s.id); const o = owners.get(s.id); if (!o) continue;
                    const [x, z] = between(s, mid); o.mesh.position.set(x, 0, z); o.mesh.rotation.y = face(o, Math.atan2(s.dx, s.dz), Math.min(1, dt * 9)); o.update(dt, { speed: s.pace, act: s.has ? 'tut' : s.pace ? 'dur' : 'bekle' }); blob(x, 0, z, 0.9);
                    if (s.has) { const y = o.mesh.rotation.y; dummy.position.set(x + Math.cos(y) * 0.26 + Math.sin(y) * 0.3, 0.6, z - Math.sin(y) * 0.26 + Math.cos(y) * 0.3); dummy.rotation.set(0, y, 0); dummy.scale.setScalar(0.95); put(goods[s.buys]); }
                }
                for (const m of Object.values(goods)) { m.visible = m.visible && m.count > 0; if (m.count) fresh(m.instanceMatrix, m.count * 16); }
            }
            // Çırak kasanın arkasında; tavuklar bahçede gezinir ya da folluklarda oturur
            if (clerk) { const [x, z] = shop.kasa.serve, busy = run.shoppers.some(s => s.state === 'kasa' && s.there); clerk.mesh.visible = Math.abs(aim.z - z) < 9; clerk.mesh.position.set(x, 0, z); clerk.mesh.rotation.y = 0; clerk.update(dt, { act: busy ? 'tut' : 'bekle' }); if (clerk.mesh.visible) blob(x, 0, z, 0.9); }
            if (eggs) eggs.count = 0;
            if (outside) {
                const nests = c?.nests, sitting = nests ? nests.map((n, i) => n.hen ? i : -1).filter(i => i >= 0) : null;
                hens.forEach((o, i) => {
                    const m = o.body.mesh; let speed = 0, act = 'dur', turn;
                    if (sitting) { const n = nests[sitting[i]], [x, y] = NESTS[sitting[i]], k = Math.min(1, dt * 9); if (!o.in) { o.in = true; o.x = COOP.x + x; o.z = COOP.z; } o.x += (COOP.x + x - o.x) * k; o.z += (COOP.z + (n.up ? -0.16 : 0.16) - o.z) * k; o.y += (y + (n.up ? 0.02 : 0) - o.y) * k; act = n.up ? n.t > 1.15 ? 'kalk' : 'dur' : 'yat'; turn = n.up ? 0.9 : 0.15; }
                    else {
                        if (o.in) { o.in = false; o.x = COOP.x - 1.6; o.z = COOP.z + 0.9 - i * 0.6; } o.y = 0;
                        // Bakıcı yaklaşınca kaçar, yoksa gezip gagalar
                        const dx = o.x - h.x, dz = o.z - h.z, near = Math.hypot(dx, dz); if (near < 0.85) { o.tx = Math.max(-1.35, Math.min(1.1, o.x + dx / (near || 1) * 1.3)); o.tz = Math.max(20.7, Math.min(26, o.z + dz / (near || 1) * 1.3)); o.rest = 0; o.run = 0.7; }
                        o.run = Math.max(0, (o.run || 0) - dt); const x = o.tx - o.x, z = o.tz - o.z, d = Math.hypot(x, z);
                        if (o.rest > 0) { o.rest -= dt; act = o.rest % 2.4 > 1 ? 'gagala' : 'dur'; if (o.rest <= 0) { o.tx = -1.35 + Math.random() * 2.45; o.tz = 20.7 + Math.random() * 5; } } else if (d < 0.08) o.rest = 1.5 + Math.random() * 3; else { speed = o.run ? 2 : 0.55; const s = Math.min(d, speed * dt); o.x += x / d * s; o.z += z / d * s; turn = Math.atan2(x, z); }
                        blob(o.x, 0, o.z, 0.42);
                    }
                    m.visible = true; m.scale.setScalar(o.body.size * (sitting ? 0.84 : 1)); m.position.set(o.x, o.y, o.z); if (turn !== undefined) m.rotation.y = face(o, turn, Math.min(1, dt * 9)); o.body.update(dt, { act, speed });
                });
                NESTS.forEach(([x, y], i) => { const n = nests ? nests[i].eggs : c ? 0 : Math.floor(run.eggs / NESTS.length) + (i < run.eggs % NESTS.length); for (let e = 0; e < n; e++) { dummy.position.set(COOP.x + x + (e - (n - 1) / 2) * 0.17, y + 0.12, COOP.z + 0.3); dummy.rotation.set(0.25, 0, (e % 2 - 0.5) * 0.4); dummy.scale.setScalar(1); put(eggs); } });
                if (c?.nests) for (let e = 0; e < c.got; e++) { dummy.position.set(COOP.x - 0.4 + e * 0.13, 0.1, COOP.z + 0.95); dummy.rotation.set(1.2, 0, e); dummy.scale.setScalar(0.9); put(eggs); }
                eggs.visible = eggs.count > 0; fresh(eggs.instanceMatrix, Math.max(1, eggs.count) * 16);
                const cut = c?.need === 'kirk' ? c.state === 'poz' || c.step ? 1 : c.state === 'firca' ? api.part() : 0 : 0; wool.visible = cut > 0.03; wool.scale.setScalar(0.4 + cut * 0.75);
            } else for (const o of hens) o.body.mesh.visible = false;
            for (const f of run.families) { live.add(f.id); const o = owners.get(f.id) || person(f.id, f.who), [x, z] = between(f, mid), turn = f.state === 'bekle' ? -1.25 : Math.atan2(f.dx, f.dz); o.mesh.position.set(x, 0, z); o.mesh.rotation.y = face(o, turn, Math.min(1, dt * 9)); o.update(dt, { speed: f.pace, act: f.state === 'bekle' ? 'bekle' : 'dur' }); blob(x, 0, z, 0.9); child(f.id, f.who, o, f.pace, false, dt, live); }
            for (const g of [...run.guests, ...run.pups]) {
                live.add(g.id);
                const q = g.pet, home = g.state === 'oda' || g.state === 'yuva';
                // Sahip ve hayvan gerektiğinde oluşur; odada kalanın sahibi ortada yoktur
                let o = owners.get(g.id), p = pets.get(g.id);
                if (home && o) { o.dispose(); owners.delete(g.id); o = null; }
                if (!home && !o) o = person(g.id, g.who);
                if (!p && q.with !== 'gone') { p = makePet(scene, q.breed, { care: true }); if (g.needs.includes('nal')) p.hoof(true); p.rig.fill(q.dirt, 0, 0, q.shag, p.face); p.ache(g.ache); pets.set(g.id, p); }
                const [x, z] = between(g, mid), leaving = g.state === 'git';
                if (o) { o.mesh.position.set(x, 0, z); o.mesh.rotation.y = face(o, g.state === 'bekle' ? -1.15 : Math.atan2(g.dx, g.dz), Math.min(1, dt * 9)); o.update(dt, { speed: g.pace, act: leaving && g.happy > 0.5 && g.z > DOOR.z + 2 && !g.pace ? 'sevin' : g.state === 'bekle' ? 'bekle' : q.with === 'owner' ? 'tut' : 'dur' }); blob(x, 0, z, 0.9); if (g.kid) child(g.id, g.who, o, g.pace, g.z > DOOR.z + 2, dt, live); }
                if (!p || q.with === 'gone') continue;
                // Yer değiştiren hayvan zıplayarak geçer
                const [bx, bz] = between(q, mid), pen = q.with === 'pen', nook = pen ? PENS[g.slot] : q.with === 'room' ? NOOKS[g.slot] : null, at = pen ? penSpot(g) : c?.guest === g ? perch(c.need) : nook ? { x: nook.x, y: 0.2, z: nook.z, turn: 0.25 } : null; if (at?.free) { at.x = bx; at.z = bz; at.turn = Math.atan2(q.dx, q.dz); }
                p.mesh.castShadow = !nook; p.coat?.(c?.guest === g && near ? COAT[quality] : 0);
                const tx = at ? at.x : bx, ty = at ? at.y : 0, tz = at ? at.z : bz;
                if (p.spot !== Boolean(at)) { if (p.spot !== undefined) { p.hop = 0; p.hx = p.mesh.position.x; p.hy = p.mesh.position.y; p.hz = p.mesh.position.z; } p.spot = Boolean(at); }
                if (p.hop < 1) { p.hop = Math.min(1, p.hop + dt * 2.6); const k = p.hop, s = k * k * (3 - 2 * k); p.mesh.position.set(p.hx + (tx - p.hx) * s, p.hy + (ty - p.hy) * s + Math.sin(k * Math.PI) * 0.55, p.hz + (tz - p.hz) * s); if (p.hop >= 1 && at && c?.need === 'yika' && !nook) burst('drop', tx, 0.55, tz, 22, 1.7, { g: 8, s: 0.028, life: 0.7 }); } else p.mesh.position.set(tx, ty, tz);
                p.mesh.rotation.y = face(p, at ? at.turn + (g.mood === 'oyuncu' && c?.state === 'firca' && !nook ? Math.sin(t * 1.4) * 0.38 : 0) : Math.atan2(q.dx, q.dz), Math.min(1, dt * 10));
                p.shake = Math.max(0, (p.shake || 0) - dt); p.joy = Math.max(0, (p.joy || 0) - dt);
                const act = p.shake ? 'silkelen' : p.joy || (at && c?.guest === g && c.state === 'poz') ? 'sevin' : pen ? c?.guest === g ? c.state === 'sev' ? g.pup.trust ? 'yikan' : 'urk' : 'dur' : g.mood === 'uykucu' ? 'uyu' : g.mood === 'oyuncu' && Math.sin(t * 0.8 + g.id) > 0.3 ? 'sevin' : g.mood === 'urkek' && g.pup.trust < 2 ? 'urk' : 'otur' : nook ? g.needs.length || g.state === 'bekle' ? 'otur' : 'uyu' : at?.free ? 'dur' : at && c.state === 'sev' ? 'urk' : at && c.need === 'nal' ? 'toynak' : at && c.need === 'kirk' ? 'dur' : at ? c.need !== 'besle' ? 'yikan' : c.state === 'ye' ? 'ye' : 'dur' : q.with === 'owner' && g.state === 'bekle' && !q.pace ? g.mood === 'uykucu' ? 'uyu' : g.mood === 'oyuncu' && Math.sin(t * 0.9 + g.id) > 0.35 ? 'sevin' : g.mood === 'urkek' && Math.sin(t * 0.7 + g.id) > 0 ? 'urk' : g.farm ? Math.sin(t * 0.5 + g.id * 2) > -0.2 ? 'otla' : 'dur' : 'otur' : 'dur';
                if (act === 'uyu' && dt && Math.random() < dt * 0.9) spawn('zed', p.mesh.position.x + 0.2, p.mesh.position.y + 0.5, p.mesh.position.z + 0.1, { vy: 0.35, vx: 0.12, life: 1.7, s: 0.2, a: 0 });
                p.update(dt, { act, speed: at && !at.free ? 0 : q.pace, nod: at && !nook && c.need === 'besle' && c.state !== 'ye' ? 0.35 : 0, look: at && !nook && c.need !== 'besle' ? Math.sin(t * 0.6) * 0.35 : 0 });
                if (!at) blob(p.mesh.position.x, 0, p.mesh.position.z, 0.85 * p.size);
                // Tasma ipi: ortası hafif sarkan kısa parçalar
                if (!at && !(p.hop < 1)) { const by = q.with === 'me' ? keeper : g.state === 'bekle' ? null : o; if (by) { const a = by.mesh.position, ry = by.mesh.rotation.y, A = [a.x + Math.cos(ry) * 0.3 + Math.sin(ry) * 0.16, 0.72, a.z - Math.sin(ry) * 0.3 + Math.cos(ry) * 0.16], B = [p.mesh.position.x + Math.sin(p.turn) * 0.16, p.f.B * p.size + 0.1, p.mesh.position.z + Math.cos(p.turn) * 0.16]; let u = A; for (let i = 1; i <= 6; i++) { const k = i / 6, v = [0, 1, 2].map(n => A[n] + (B[n] - A[n]) * k - (n === 1 ? Math.sin(k * Math.PI) * 0.16 : 0)); dummy.position.set((u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2); dummy.scale.set(0.022, 0.022, Math.hypot(v[0] - u[0], v[1] - u[1], v[2] - u[2]) * 1.06); dummy.lookAt(...v); put(leash); u = v; } } }
                if (q.dirt > 0.4 && q.pace > 0.5 && Math.random() < dt * 3) spawn('smoke', p.mesh.position.x, 0.1, p.mesh.position.z, { vy: 0.2, life: 0.5, s: 0.16, color: 0x8A6A48 });
            }
            for (const [id, o] of owners) if (!live.has(id)) { o.dispose(); owners.delete(id); }
            for (const [id, p] of pets) if (!live.has(id)) { p.dispose(); pets.delete(id); }

            // Aletler ve bakım etkileri
            for (const m of Object.values(tools)) m.visible = false;
            if (grit) {
                for (const m of grit) m.count = 0;
                const p = c?.need === 'nal' && subject();
                if (p && c.state !== 'sev') { const l = hoofOf(c.guest.id); p.mesh.updateMatrixWorld(); p.sole(sole); [l.dirt, l.dust, l.oil].forEach((v, n) => CELLS.forEach(([x, z], i) => { const s = v[i]; if (s < 0.04 || (n === 1 && c.step > 1)) return; dummy.position.set(x, n ? -0.003 - n * 0.001 : -0.004, z); dummy.rotation.set(0, i, 0); dummy.scale.set(s, n ? 1 : s * (0.7 + i % 3 * 0.25), s); dummy.updateMatrix(); grit[n].setMatrixAt(grit[n].count++, cellAt.multiplyMatrices(sole, dummy.matrix)); })); }
                for (const m of grit) { m.visible = m.count > 0; if (m.count) fresh(m.instanceMatrix, m.count * 16); }
            }
            ball.visible = Boolean(c?.ball);
            if (c?.ball) { const b = c.ball, k = Math.min(1, b.t / 0.7), p = subject(); if (c.phase === 'don' && p) ball.position.set(p.mesh.position.x + Math.sin(p.turn) * 0.62, 0.42, p.mesh.position.z + Math.cos(p.turn) * 0.62); else ball.position.set(yard.x + (b.x - yard.x) * k, 0.13 + (1 - k) * 0.9 + Math.sin(k * Math.PI) * 0.9 + Math.abs(Math.sin(Math.max(0, b.t - 0.7) * 9)) * 0.2 * Math.max(0, 1.4 - b.t), yard.z + 1.2 + (b.z - yard.z - 1.2) * k); ball.rotation.set(-b.t * 9, b.t * 3, 0); blob(ball.position.x, 0, ball.position.z, 0.4); }
            // Muayenede bulunan yer yanıp söner
            if ((c?.state === 'tani' || c?.state === 'uygula') && subject()?.sorePoint(point)) { const s = 0.34 + Math.sin(t * 6) * 0.07; dummy.position.set(point.x, point.y + 0.02, point.z + 0.12); dummy.quaternion.copy(camera.quaternion); dummy.scale.setScalar(s); put(kinds.sore); }
            if (tool && MEDICAL.has(tool.id) && c && (tool.age += dt) < 0.25) {
                const m = tools[tool.id], busy = tool.hit ? 1 : 0; m.visible = true; m.position.set(tool.x, tool.y, tool.z); m.rotation.set(tool.id === 'el' ? 0.75 : tool.id === 'stetoskop' ? -0.25 : 0.2, 0, tool.id === 'el' ? Math.sin(t * 7) * 0.12 : tool.id === 'bandaj' ? -t * 7 * busy : tool.id === 'damla' ? 0.4 : tool.id === 'cimbiz' ? 0.35 + Math.sin(t * 24) * 0.08 * busy : 0);
                if (dt && tool.id === 'damla' && busy && Math.random() < 0.2) spawn('drop', tool.x, tool.y - 0.04, tool.z - 0.1, { vy: -0.6, g: 6, s: 0.02, long: 1.6, life: 0.3 });
                if (dt && tool.id === 'stetoskop' && busy && Math.random() < dt * 5) spawn('heart', tool.x, tool.y + 0.12, tool.z, { vy: 0.5, life: 0.6, s: 0.13, a: 0 });
            }
            if (tool && c?.state === 'firca' && (tool.age += dt) < 0.25) {
                const m = tools[tool.id], s = perch(c.need), sheep = c.need === 'kirk', hair = tool.id === 'tara' || tool.id === 'kes' || sheep; m.visible = true; m.scale.setScalar(c.need === 'nal' ? 0.42 : tool.id === 'firca' ? 0.7 : 1);
                const shower = tool.id === 'su' || tool.id === 'durula'; m.position.set(tool.x, tool.y + (shower ? 0.34 : tool.id === 'kurut' ? 0.3 : 0), tool.z + (shower ? 0.1 : 0)); m.rotation.set(shower ? -0.35 : tool.id === 'kurut' ? -0.5 : 0.7, 0, tool.id === 'kopuk' ? Math.sin(t * 22) * 0.18 : tool.id === 'kes' ? 0.5 + Math.sin(t * 26) * 0.16 : tool.id === 'kirp' ? 0.25 + Math.sin(t * 60) * 0.03 : c.need === 'nal' ? 0.5 + Math.sin(t * 14) * 0.12 * (tool.hit ? 1 : 0) : 0);
                if (dt && hair && tool.hit && Math.random() < (tool.id === 'kes' || tool.id === 'kirp' ? 0.7 : 0.35)) spawn('tuft', tool.x + (Math.random() - 0.5) * 0.25, tool.y - 0.05, tool.z, { vx: (Math.random() - 0.5) * 0.9, vy: 0.5 + Math.random() * 0.5, vz: 0.3, g: 2.6, life: 1.3, s: 0.014 + Math.random() * 0.016, puff: tool.id === 'kirp', color: FUR[c.guest.pet.breed] });
                if (dt && shower) for (let i = 0; i < few(4); i++) spawn('drop', m.position.x + (Math.random() - 0.5) * 0.2, m.position.y - 0.06, m.position.z + (Math.random() - 0.5) * 0.16, { vy: -2.4, vz: -0.9, vx: (Math.random() - 0.5) * 0.4, g: 5, s: 0.02, long: 2.4, life: 0.34 });
                if (dt && tool.id === 'kopuk' && tool.hit && Math.random() < 0.4) spawn('bubble', tool.x + (Math.random() - 0.5) * 0.3, tool.y, tool.z, { vy: 0.35 + Math.random() * 0.4, vx: (Math.random() - 0.5) * 0.4, life: 1.5, s: 0.06 + Math.random() * 0.12 });
                if (dt && tool.id === 'kurut') { if (Math.random() < 0.5) spawn('smoke', m.position.x, m.position.y - 0.28, m.position.z, { vy: -0.7, vz: -0.8, vx: (Math.random() - 0.5) * 0.5, life: 0.4, s: 0.22, color: 0xFFF6E4 }); if (tool.hit && Math.random() < 0.12) spawn('star', tool.x, tool.y - 0.1, tool.z, { vy: 0.4, life: 0.5, s: 0.16, color: 0xFFF2B0 }); }
                if (dt && tool.hit && tool.id === 'durula' && Math.random() < 0.3) spawn('bubble', s.x + (Math.random() - 0.5) * 1.2, 0.5, s.z + 0.5, { vy: 0.2, life: 0.8, s: 0.09 });
            }
            if (c?.need === 'yika' && c.step === 1 && dt && Math.random() < dt * 3) spawn('bubble', tub.x + (Math.random() - 0.5) * 1.2, 0.6, tub.z + 0.3, { vy: 0.4, vx: (Math.random() - 0.5) * 0.2, life: 2, s: 0.08 + Math.random() * 0.09 });
            // Mama kabı ve paketler
            const pouring = c?.state === 'dok' && c.pouring;
            bowl += ((c?.need === 'besle' ? c.state === 'ye' ? c.pour * Math.max(0, c.left / 2.6) : c.pour : 0) - bowl) * Math.min(1, dt * 9);
            kibble.visible = bowl > 0.02; kibble.scale.set(0.45 + bowl * 0.6, 0.35 + bowl * 1.5, 0.45 + bowl * 0.6);
            for (const [id, b] of Object.entries(bags)) { const on = c?.food === id && c.state === 'dok', k = Math.min(1, dt * 10); b.m.position.x += ((on ? meal.x + 0.86 : b.home[0]) - b.m.position.x) * k; b.m.position.y += ((on ? 1.05 : b.home[1]) - b.m.position.y) * k; b.m.position.z += ((on ? meal.z - 0.02 : b.home[2]) - b.m.position.z) * k; b.m.rotation.z += ((on ? pouring ? 2.05 : 1.25 : 0) - b.m.rotation.z) * k; }
            if (pouring && dt) { fall += dt * 34; while (fall > 1) { fall--; spawn('crumb', meal.x + 0.54 + (Math.random() - 0.5) * 0.14, 0.86, meal.z + (Math.random() - 0.5) * 0.12, { vy: -0.6, g: 8, s: 1, life: 0.32 }); } }
            if (c?.state === 'ye' && dt && Math.random() < dt * 8) burst('crumb', meal.x + 0.42, 0.36, meal.z, 1, 0.8, { g: 7, s: 0.7, life: 0.4 });

            // Nereye gidileceği
            const goal = mode === 'play' ? run.advice() : null; spot.visible = arrow.visible = Boolean(goal);
            if (goal) { spot.position.set(goal.x, 0.02, goal.z); spot.scale.setScalar(1 + Math.sin(t * 5) * 0.08); arrow.position.set(goal.x, (goal.low || (h.lead && h.lead.needs.length) ? 1.15 : 2.15) + Math.sin(t * 5) * 0.08, goal.z); arrow.rotation.y = t * 2; }

            // Parçacıklar
            for (let i = parts.length - 1; i >= 0; i--) {
                const q = parts[i]; q.all ||= q.life; q.life -= dt; if (q.life <= 0) { parts.splice(i, 1); continue; }
                q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
                if (q.to && q.life < q.all * 0.6) { const k = Math.min(1, dt * 9); q.x += (q.to.x - q.x) * k; q.y += (0.9 - q.y) * k; q.z += (q.to.z - q.z) * k; }
                if (q.g && q.y < 0.03) { q.y = 0.03; q.vy *= -0.3; q.vx *= 0.6; q.vz *= 0.6; }
                const k = q.life / q.all, s = q.s * (q.kind === 'smoke' ? 1.7 - k : q.kind === 'bubble' ? Math.min(1, (1 - k) * 5) * (k < 0.05 ? 1.4 : 1) : Math.min(1, k * 3));
                dummy.position.set(q.x, q.y, q.z);
                if (q.kind === 'drop') { dummy.rotation.set(0, 0, 0); dummy.scale.set(s, s * (q.long || 1.2), s); } else if (q.kind === 'tuft') { dummy.rotation.set(q.a + t * 2, q.a, 0); if (q.puff) dummy.scale.set(s * 1.9, s * 1.4, s * 1.6); else dummy.scale.set(s * 2.3, s * 0.28, s * 0.5); } else if (q.kind === 'coin' || q.kind === 'crumb') { dummy.rotation.set(q.a + t * 6, q.a, 1.2); dummy.scale.setScalar(s); } else { dummy.quaternion.copy(camera.quaternion); if (q.kind === 'star') dummy.rotateZ(q.a + t * 2); dummy.scale.setScalar(s); }
                put(kinds[q.kind], q.kind === 'smoke' || q.kind === 'star' || q.kind === 'tuft' ? q.color : undefined);
            }
            for (const m of [blobs, leash, ...Object.values(kinds)]) { m.visible = m.count > 0; if (m.count) { fresh(m.instanceMatrix, m.count * 16); if (m.instanceColor) fresh(m.instanceColor, m.count * 3); } }
            renderer.render(scene, camera);
        },
        happy(id) { const p = pets.get(id); if (p) { p.joy = 1.3; api.hearts(p.mesh.position.x, 0.8, p.mesh.position.z, 5); } },
        dispose() {
            keeper.dispose(); clerk?.dispose(); for (const o of hens) o.body.dispose(); for (const o of [...owners.values(), ...pets.values()]) o.dispose();
            [renderer.toneMapping, renderer.toneMappingExposure] = oldTone; sample.dispose();
            sun.shadow.map?.dispose(); sun.dispose();
            for (const x of trash) x.dispose?.();
            renderer.renderLists.dispose(); renderer.domElement.remove();
        }
    };
    // Tüy ve gövde gölgelendiricileri önceden derlenir ki ilk bakımda ekran takılmasın
    const sample = makePet(scene, 'golden', { care: true }); sample.coat(COAT[0]);
    renderer.compile(scene, camera); sample.mesh.removeFromParent();
    return api;
}
