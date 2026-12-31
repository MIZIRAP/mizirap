// Pati Dükkânı'nın hayvanları ve insanları: ölçüler, tüy desenleri, duruş ve yürüyüşler. Gövdeyi petshop-sculpt.js yontar.
import * as T from "./assets/vendor/three-lite.js";
import { Kit } from "./game-light.js";
import { Rig, ball, limb, noise, pair, sculpt } from "./petshop-sculpt.js";

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), step = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const mixOf = (() => { const a = new T.Color(), b = new T.Color(); return (x, y, k) => { a.set(x).lerp(b.set(y), clamp(k)); return a.getHex(); }; })();
/** Yuvarlak benek: g sıklık, r büyüklük; 1 beneğin içi */
function spots(x, y, z, g, r) {
    let best = 9; x *= g; y *= g; z *= g; const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), h = (n) => { const s = Math.sin(n) * 43758.5453; return s - Math.floor(s); };
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const n = (a + i) * 127.1 + (b + j) * 311.7 + (c + k) * 74.7; best = Math.min(best, Math.hypot(a + i + h(n) - x, b + j + h(n + 5) - y, c + k + h(n + 9) - z) - h(n + 3) * 0.16); }
    return step(r + 0.07, r - 0.03, best);
}
let shapes = null;
const shape = () => shapes ||= { ball: new T.SphereGeometry(1, 14, 10), ring: new T.TorusGeometry(1, 0.17, 8, 24) };

// ---------- Dört ayaklılar ----------
// Kemikler: 0 kalça, 1 göğüs, 2 boyun, 3 baş, 4-5 kulak, 6-8 kuyruk, 9-12 ön bacak (sağ üst, sol üst, sağ alt, sol alt), 13-16 arka bacak, 17 gözler, 18 dil ve çene
const HIP = 0, CHEST = 1, NECK = 2, HEAD = 3, EAR = 4, TAIL = 6, FORE = 9, HIND = 13, EYES = 17, JAW = 18;

/** Ölçüler metre değil oyun birimidir; büyük baş, kısa bacak sevimli görünür */
function frame(o) {
    const { leg, long, girth, chest, head, muzzle } = o, B = leg + girth * 0.72, zb = -long / 2, zf = long / 2, H = B + o.neck, zh = zf + o.reach, wide = girth * 0.62, prims = [];
    prims.push(limb(HIP, [0, B, zb], [0, B, 0], girth * 0.98, girth * 0.92, { k: 0.08 }), limb(CHEST, [0, B, 0], [0, B + 0.015, zf], girth * 0.94, chest, { k: 0.08 }), ball(CHEST, 0, B - chest * 0.12, zf + 0.04, chest * 0.86, chest * 1.02, chest * 0.8, { k: 0.08 }));
    prims.push(limb(NECK, [0, B + 0.05, zf + 0.02], [0, H - head * 0.35, zh - head * 0.25], chest * 0.82, head * 0.66, { k: 0.08 }));
    if (o.ruff) prims.push(ball(NECK, 0, B + o.neck * 0.38, zf + 0.05, chest * o.ruff, chest * o.ruff, chest * 0.85, { k: 0.08 }));
    prims.push(ball(HEAD, 0, H, zh, head, head * 0.92, head * 0.94, { k: 0.06 }), ...pair(ball(HEAD, head * 0.42, H - head * 0.36, zh + head * 0.36, head * 0.52, head * 0.46, head * 0.5, { k: 0.05 }), 0));
    prims.push(limb(HEAD, [0, H - head * 0.3, zh + head * 0.6], [0, H - head * 0.34, zh + head * 0.6 + muzzle[0]], muzzle[1], muzzle[1] * 0.82, { k: 0.05 }), ...pair(ball(HEAD, muzzle[1] * 0.45, H - head * 0.42, zh + head * 0.6 + muzzle[0] * 0.8, muzzle[1] * 0.62, muzzle[1] * 0.52, muzzle[1] * 0.6, { k: 0.03 }), 0));
    prims.push(ball(JAW, 0, H - head * 0.3 - muzzle[1] * 0.85, zh + head * 0.55 + muzzle[0] * 0.55, muzzle[1] * 0.62, muzzle[1] * 0.42, muzzle[1] * 0.8, { k: 0.02 }));
    if (o.ear === 'button') prims.push(...pair(limb(EAR, [head * 0.56, H + head * 0.74, zh + head * 0.05], [head * 0.92, H + head * 0.42, zh + head * 0.36], head * 0.27, head * 0.17, { k: 0.02, flat: [1, 0.8, 1] })));
    else if (o.ear === 'flop') prims.push(...pair(limb(EAR, [head * 0.78, H + head * 0.52, zh - head * 0.05], [head * 1.12, H - head * 0.42, zh + head * 0.12], head * 0.3, head * 0.38, { k: 0.03, flat: [0.55, 1, 1] })));
    else if (o.ear === 'side') prims.push(...pair(limb(EAR, [head * 0.75, H + head * 0.42, zh - head * 0.25], [head * 1.5, H + head * 0.2, zh - head * 0.1], head * 0.24, head * 0.17, { k: 0.02, flat: [1, 0.62, 1] })));
    else prims.push(...pair(limb(EAR, [head * 0.5, H + head * 0.62, zh - head * 0.02], [head * (o.ear === 'cat' ? 0.78 : 0.62) * (o.big || 1), H + head * (o.ear === 'cat' ? 1.34 : 1.42) * (o.big || 1), zh - head * 0.05], head * 0.36 * (o.big || 1), head * 0.09, { k: 0.03, flat: [1, 1, 0.55] })));
    const yt = B + girth * 0.35, zt = zb - girth * 0.72, thick = o.tail.r, path = o.tail.path.map(([y, z]) => [0, yt + y, zt + z]);
    for (let i = 0; i < 3; i++) prims.push(limb(TAIL + i, i ? path[i - 1] : [0, yt - 0.02, zt + 0.06], path[i], thick[i], thick[i + 1], { k: 0.04 }));
    const paw = o.paw, knee = leg * 0.5;
    prims.push(...pair(limb(FORE, [wide, B - 0.02, zf], [wide, knee, zf + 0.005], paw * 1.45, paw * 1.02, { k: 0.045 })), ...pair(limb(FORE + 2, [wide, knee, zf + 0.005], [wide, paw * 0.9, zf], paw * 1.02, paw * 0.92, { k: 0.03 })), ...pair(ball(FORE + 2, wide, paw * 0.72, zf + paw * 0.62, paw * 1.12, paw * 0.76, paw * 1.4, { k: 0.025 })).slice(o.hoof ? 2 : 0));
    prims.push(...pair(limb(HIND, [wide, B - 0.01, zb], [wide * 1.06, knee, zb + 0.04], paw * 2, paw * 1.15, { k: 0.05 })), ...pair(limb(HIND + 2, [wide * 1.06, knee, zb + 0.04], [wide * 1.06, paw * 0.9, zb - 0.025], paw * 1.1, paw * 0.9, { k: 0.03 })), ...pair(ball(HIND + 2, wide * 1.06, paw * 0.72, zb + paw * 0.4, paw * 1.12, paw * 0.76, paw * 1.4, { k: 0.025 })).slice(o.hoof ? 2 : 0));
    // Toynak: patinin yerine aşağı genişleyen tırnak
    if (o.hoof) for (const [b, x, z] of [[FORE + 2, wide, zf], [HIND + 2, wide * 1.06, zb - 0.02]]) prims.push(...pair(limb(b, [x, paw * 1.5, z + paw * 0.1], [x, paw * 0.85, z + paw * 0.35], paw * 1.05, paw * o.hoof, { k: 0.02 })));
    if (o.more) prims.push(...o.more({ B, H, zh, zf, zb, head, girth, chest }));
    const joints = [[0, B, zb, -1], [0, B, 0, HIP], [0, B + 0.04, zf, CHEST], [0, H - head * 0.4, zh - head * 0.3, NECK], [head * 0.62, H + head * 0.55, zh, HEAD], [-head * 0.62, H + head * 0.55, zh, HEAD], [0, yt, zt + 0.05, HIP], [...path[0], TAIL], [...path[1], TAIL + 1],
        [wide, B - 0.02, zf, CHEST], [-wide, B - 0.02, zf, CHEST], [wide, knee, zf, FORE], [-wide, knee, zf, FORE + 1], [wide, B - 0.01, zb, HIP], [-wide, B - 0.01, zb, HIP], [wide * 1.06, knee, zb + 0.04, HIND], [-wide * 1.06, knee, zb + 0.04, HIND + 1], [0, H + head * 0.08, zh + head * 0.8, HEAD], [0, H - head * 0.4, zh + head * 0.6, HEAD]];
    // Gözler, burun, dil ve tasma
    const { ball: b, ring } = shape(), tip = zh + head * 0.6 + muzzle[0] + muzzle[1] * 0.68, extras = [], ex = head * o.eye.x, ey = H + head * o.eye.y, r = head * o.eye.r, ez = zh + head * o.eye.z;
    for (const s of [1, -1]) {
        const iris = Array.isArray(o.eye.color) ? o.eye.color[s > 0 ? 0 : 1] : o.eye.color, turn = [0, s * 0.42, 0];
        extras.push({ geo: b, bone: EYES, at: [s * ex, ey, ez], s: [r, r * 1.08, r * 0.62], r: turn, color: 0x120E0E });
        extras.push({ geo: b, bone: EYES, at: [s * (ex + r * 0.16), ey, ez + r * 0.26], s: [r * 0.78, r * 0.84, r * 0.46], r: turn, color: iris });
        extras.push({ geo: b, bone: EYES, at: [s * (ex + r * 0.2), ey, ez + r * 0.46], s: [r * (o.eye.slit || 0.5), r * (o.eye.tall || 0.62), r * 0.34], r: turn, color: 0x0A0808 });
        extras.push({ geo: b, bone: EYES, at: [s * (ex + r * 0.1) + r * 0.2, ey + r * 0.34, ez + r * 0.7], s: r * 0.2, color: 0xFFFFFF });
    }
    extras.push({ geo: b, bone: HEAD, at: [0, H - head * 0.3 + muzzle[1] * 0.42, tip - muzzle[1] * 0.12], s: [muzzle[1] * o.nose[0], muzzle[1] * o.nose[0] * 0.72, muzzle[1] * 0.42], color: o.nose[1] });
    if (o.tongue) extras.push({ geo: b, bone: JAW, at: [0, H - head * 0.3 - muzzle[1] * 0.62, tip - muzzle[1] * 0.5], s: [muzzle[1] * 0.36, muzzle[1] * 0.12, muzzle[1] * 0.55], r: [0.35, 0, 0], color: 0xE8707C });
    // Tasma; atgillerde boynun yukarısında ve dar
    const c = o.band || [0.44, 0.45, 1, 1.12], w = chest * c[2];
    extras.push({ geo: ring, bone: NECK, at: [0, B + o.neck * c[0], zf + o.reach * c[1]], s: [w * (o.ruff ? 1.16 : 1.04), w * (o.ruff ? 1.1 : 1), chest * 1.1], r: [c[3], 0, 0], color: o.collar }, { geo: b, bone: NECK, at: [0, B + o.neck * (c[0] - 0.16 * c[2]), zf + o.reach * c[1] + w * 0.98], s: [0.032, 0.032, 0.014], color: 0xF2B632 });
    return { prims, joints, extras, B, H, zf, zb, zh, head, girth, chest, tip, leg, muzzle, paw };
}

const DOG = { ear: 'flop', eye: { x: 0.42, y: 0.12, z: 0.76, r: 0.2, color: 0x5A3216 }, nose: [0.62, 0x1A1416], tongue: true };
const CAT = { ear: 'cat', eye: { x: 0.44, y: 0.06, z: 0.74, r: 0.25, color: 0x7DBB3C, slit: 0.26 }, nose: [0.46, 0xD9808A], tongue: false };
export const BREEDS = {
    golden: { hair: 0xE8B060, name: 'Golden', kind: 'kopek', fur: 0.36, fluff: 0.007, size: 1.02,
        body: { ...DOG, leg: 0.27, long: 0.4, girth: 0.165, chest: 0.18, head: 0.185, muzzle: [0.1, 0.078], neck: 0.27, reach: 0.09, ruff: 1.02, paw: 0.05, collar: 0xD9402E, tail: { r: [0.045, 0.062, 0.058, 0.022], path: [[0.03, -0.13], [0.09, -0.25], [0.18, -0.34]] } },
        paint: (p, n, b, f) => { const low = step(0.05, -0.75, n[1]), back = n[2] < 0 ? -n[2] : 0; let c = mixOf(0xDD9A46, 0xF4D49A, low * 0.85); if (b >= TAIL && b <= TAIL + 2) c = mixOf(0xE2A552, 0xF7DDAA, step(0.3, -0.5, n[1])); if (b === EAR || b === EAR + 1) c = 0xC47F34; if (b >= FORE) c = mixOf(0xE6AE60, 0xF7DDAA, back * 0.8 + step(0.09, 0.02, p[1]) * 0.5); if (b === HEAD || b === JAW) c = mixOf(0xE2A24E, 0xF6DBA8, step(f.zh + f.head * 0.5, f.tip, p[2]) * 0.8); if ((b === NECK || b === CHEST) && n[2] > 0.3) c = mixOf(c, 0xF8E2B6, n[2] * 0.9); return c; } },
    husky: { hair: 0x5A6474, name: 'Husky', kind: 'kopek', fur: 0.34, fluff: 0.006, size: 1,
        body: { ...DOG, ear: 'prick', eye: { ...DOG.eye, r: 0.19, color: 0x6CC4F2 }, leg: 0.28, long: 0.39, girth: 0.155, chest: 0.175, head: 0.18, muzzle: [0.095, 0.07], neck: 0.27, reach: 0.09, ruff: 1.04, paw: 0.048, collar: 0x2F6BD8, tail: { r: [0.05, 0.075, 0.075, 0.04], path: [[0.1, -0.09], [0.22, -0.06], [0.27, 0.05]] } },
        paint: (p, n, b, f) => {
            const DARK = 0x3E4654, WHITE = 0xF6F4EF, wob = noise(p[0] * 9, p[1] * 9, p[2] * 9) * 0.03;
            if (b >= FORE && b < EYES) return mixOf(WHITE, DARK, step(f.leg * 0.72, f.leg * 1.05, p[1] + wob));
            if (b >= TAIL && b <= TAIL + 2) return mixOf(WHITE, DARK, step(-0.25, 0.25, n[1] + wob * 4) * (b === TAIL + 2 ? 0.35 : 1));
            if (b === EAR || b === EAR + 1) return n[2] > 0.45 ? 0xE7C9C0 : DARK;
            if (b === HEAD || b === JAW) {
                // Beyaz maske: alın ortasında koyu şerit, kaş üstünde beyaz benek
                const x = Math.abs(p[0]) / f.head, y = (p[1] - f.H) / f.head, front = step(0.1, 0.4, (p[2] - f.zh) / f.head), brow = step(0.17, 0.09, Math.hypot(x - 0.36, y - 0.46)), mask = Math.max(step(0.14, 0.02, y - x * 0.42 + wob * 2), brow);
                return mixOf(DARK, WHITE, mask * Math.max(front, step(-0.15, -0.35, y)));
            }
            return mixOf(WHITE, DARK, step(f.B - 0.03, f.B + 0.045, p[1] + wob) * (n[2] > 0.5 && b !== HIP ? 1 - (n[2] - 0.5) * 2 : 1));
        } },
    tekir: { hair: 0xA8845C, name: 'Tekir', kind: 'kedi', fur: 0.3, fluff: 0, size: 0.86,
        body: { ...CAT, leg: 0.22, long: 0.34, girth: 0.128, chest: 0.128, head: 0.175, muzzle: [0.025, 0.06], neck: 0.23, reach: 0.09, paw: 0.041, collar: 0x2FA36D, tail: { r: [0.036, 0.04, 0.04, 0.034], path: [[0.06, -0.11], [0.19, -0.16], [0.33, -0.13]] } },
        paint: (p, n, b, f) => {
            const BASE = 0xB08A60, LINE = 0x4A3526, PALE = 0xF3E8D8, low = step(-0.35, -0.85, n[1]);
            let line = 0;
            if (b === HIP || b === CHEST) line = step(0.25, 0.75, Math.sin(p[2] * 58 + Math.abs(p[0]) * 14 + noise(p[0] * 8, p[1] * 8, p[2] * 8) * 1.8)) * step(-0.5, 0.15, n[1]);
            else if (b >= TAIL && b <= TAIL + 2) line = b === TAIL + 2 && p[1] > f.B + 0.33 ? 1 : step(0.1, 0.6, Math.sin(p[1] * 75));
            else if (b >= FORE && b < EYES) { if (p[1] < 0.05) return PALE; line = step(0.35, 0.8, Math.sin(p[1] * 80)) * 0.8; }
            else if (b === HEAD || b === JAW) {
                const x = Math.abs(p[0]) / f.head, y = (p[1] - f.H) / f.head, z = (p[2] - f.zh) / f.head;
                if (y < -0.2 && z > 0.35 && x < 0.62) return PALE;
                line = z > -0.2 && y > 0.32 ? step(0.45, 0.8, Math.sin(x * 21 + 1.2)) : x > 0.6 ? step(0.4, 0.8, Math.sin(y * 17 + z * 5)) : 0;
            } else if (b === EAR || b === EAR + 1) return n[2] > 0.5 ? 0xE3B5A4 : 0x8A684A;
            return mixOf(mixOf(BASE, LINE, line * 0.92), PALE, low * 0.8);
        } },
    van: { hair: 0xF6EFE4, name: 'Van Kedisi', kind: 'kedi', fur: 0.2, fluff: 0.006, size: 0.9,
        body: { ...CAT, eye: { ...CAT.eye, color: [0x3FA9F0, 0xF0A428] }, leg: 0.21, long: 0.34, girth: 0.138, chest: 0.142, head: 0.178, muzzle: [0.025, 0.06], neck: 0.23, reach: 0.09, ruff: 1.08, paw: 0.042, collar: 0x8A4BE0, tail: { r: [0.04, 0.066, 0.075, 0.045], path: [[0.05, -0.11], [0.17, -0.18], [0.31, -0.17]] } },
        paint: (p, n, b, f) => {
            const WHITE = 0xFBF8F2, RED = 0xD98A4A;
            if (b >= TAIL && b <= TAIL + 2) return mixOf(WHITE, mixOf(RED, 0xC06E30, step(0.2, 0.8, Math.sin(p[1] * 60)) * 0.6), step(f.zb - 0.12, f.zb - 0.16, p[2]));
            if (b === EAR || b === EAR + 1) return n[2] > 0.5 ? 0xF0BCB2 : RED;
            if (b === HEAD) { const x = Math.abs(p[0]) / f.head, y = (p[1] - f.H) / f.head; return mixOf(WHITE, RED, step(0.46, 0.62, y + noise(p[0] * 14, p[1] * 14, 3) * 0.12) * step(0.1, 0.24, x)); }
            return WHITE;
        } },
    corgi: { hair: 0xE0893E, name: 'Corgi', kind: 'kopek', fur: 0.32, fluff: 0.005, size: 0.98,
        body: { ...DOG, ear: 'prick', big: 1.16, leg: 0.135, long: 0.42, girth: 0.155, chest: 0.172, head: 0.172, muzzle: [0.085, 0.064], neck: 0.25, reach: 0.09, ruff: 1.02, paw: 0.045, collar: 0x2FA36D, tail: { r: [0.05, 0.055, 0.045, 0.03], path: [[0.02, -0.05], [0.05, -0.07], [0.07, -0.08]] } },
        paint: (p, n, b, f) => {
            const RED = 0xE08A3C, WHITE = 0xFDF8EF, wob = noise(p[0] * 9, p[1] * 9, p[2] * 9) * 0.025;
            if (b >= FORE && b < EYES) return mixOf(WHITE, RED, step(f.leg * 0.7, f.leg * 1.1, p[1] + wob));
            if (b === EAR || b === EAR + 1) return n[2] > 0.45 ? 0xF3C3B0 : RED;
            if (b === HEAD || b === JAW) { const x = Math.abs(p[0]) / f.head, y = (p[1] - f.H) / f.head, z = (p[2] - f.zh) / f.head; return mixOf(RED, WHITE, Math.max(step(0.2, 0.08, x) * step(0.1, 0.5, z), step(0.0, -0.22, y - x * 0.2) * step(0.1, 0.5, z), step(0.95, 1.2, z))); }
            if (b === NECK) return mixOf(RED, WHITE, step(0.1, 0.5, n[2]) + step(0.2, -0.2, n[1]));
            return mixOf(WHITE, RED, step(f.B - 0.07, f.B - 0.02, p[1] + wob) * (b === CHEST ? 1 - step(0.45, 0.75, n[2]) : 1));
        } },
    dalmacyali: { hair: 0xF7F4EE, name: 'Dalmaçyalı', kind: 'kopek', fur: 0.12, fluff: 0, size: 1.06,
        body: { ...DOG, leg: 0.32, long: 0.41, girth: 0.145, chest: 0.168, head: 0.17, muzzle: [0.11, 0.07], neck: 0.31, reach: 0.1, paw: 0.045, collar: 0xD9402E, tail: { r: [0.034, 0.03, 0.024, 0.014], path: [[0.02, -0.14], [0.1, -0.26], [0.22, -0.32]] } },
        paint: (p, n, b, f) => {
            const WHITE = 0xFAF7F1, INK = 0x2A2628; if (b === EAR || b === EAR + 1) return mixOf(INK, WHITE, step(0.35, 0.5, noise(p[1] * 30, p[2] * 30, 4)) * 0.8);
            if (b === HEAD && p[2] > f.zh + f.head * 0.8 && Math.abs(p[0]) < f.head * 0.3) return WHITE;
            return mixOf(WHITE, INK, spots(p[0], p[1], p[2], b >= FORE && b < EYES ? 14 : b === HEAD ? 13 : 9, 0.24));
        } },
    pug: { hair: 0xE6C594, name: 'Pug', kind: 'kopek', fur: 0.16, fluff: 0, size: 0.94,
        body: { ...DOG, ear: 'button', eye: { x: 0.52, y: 0.06, z: 0.76, r: 0.25, color: 0x4A2A16 }, nose: [0.42, 0x141012], leg: 0.165, long: 0.3, girth: 0.158, chest: 0.17, head: 0.19, muzzle: [0.012, 0.084], neck: 0.22, reach: 0.075, paw: 0.043, collar: 0x2F6BD8, tail: { r: [0.034, 0.036, 0.034, 0.026], path: [[0.07, -0.035], [0.115, 0.03], [0.06, 0.05]] } },
        paint: (p, n, b, f) => {
            const FAWN = 0xE8C795, INK = 0x2C2322; if (b === EAR || b === EAR + 1) return INK;
            if (b === JAW) return INK;
            if (b === HEAD) { const x = Math.abs(p[0]) / f.head, y = (p[1] - f.H) / f.head, z = (p[2] - f.zh) / f.head, mask = step(0.42, 0.7, z) * step(0.16, -0.1, y - Math.max(0, 0.5 - Math.abs(x - 0.5)) * 0.4), line = z > 0.55 && y > 0.3 && y < 0.62 && x < 0.42 ? step(0.55, 0.9, Math.sin(y * 34 + x * 3)) * 0.45 : 0; return mixOf(FAWN, INK, Math.max(mask, line)); }
            return mixOf(FAWN, 0xF6E3C2, step(-0.1, -0.8, n[1]));
        } },
    kanis: { hair: 0xF3D3B0, name: 'Kaniş', kind: 'kopek', fur: 0.4, fluff: 0.014, size: 1,
        body: { ...DOG, eye: { x: 0.44, y: 0.0, z: 0.93, r: 0.22, color: 0x3A2014 }, leg: 0.28, long: 0.31, girth: 0.118, chest: 0.135, head: 0.15, muzzle: [0.115, 0.052], neck: 0.3, reach: 0.09, paw: 0.042, collar: 0xE8637A, tail: { r: [0.024, 0.022, 0.03, 0.075], path: [[0.07, -0.03], [0.15, -0.05], [0.23, -0.06]] },
            more: ({ B, H, zh, zf, zb, head: h, girth: g, chest: c }) => [ball(HEAD, 0, H + h * 0.92, zh - h * 0.22, h * 0.92, h * 0.72, h * 0.84, { k: 0.02 }), ...pair(ball(EAR, h * 1.12, H - h * 0.28, zh + h * 0.02, h * 0.44, h * 0.72, h * 0.5, { k: 0.03 })), ball(CHEST, 0, B + 0.01, zf - 0.02, c * 1.22, c * 1.24, c * 1.15, { k: 0.05 }), ball(NECK, 0, B + 0.13, zf + 0.05, c * 0.98, c * 0.85, c * 0.9, { k: 0.05 }), ...pair(ball(FORE + 2, g * 0.62, 0.095, zf + 0.004, 0.072, 0.068, 0.074, { k: 0.015 })), ...pair(ball(HIND + 2, g * 0.66, 0.1, zb - 0.015, 0.074, 0.07, 0.076, { k: 0.015 }))] },
        paint: (p, n) => mixOf(0xE9BE94, 0xFBE6CE, step(-0.5, 0.7, n[1]) * 0.7 + noise(p[0] * 22, p[1] * 22, p[2] * 22) * 0.4) },
    kangal: { hair: 0xDDBB88, name: 'Kangal', kind: 'kopek', fur: 0.3, fluff: 0.006, size: 1.1,
        body: { ...DOG, leg: 0.33, long: 0.48, girth: 0.185, chest: 0.212, head: 0.205, muzzle: [0.115, 0.094], neck: 0.29, reach: 0.1, ruff: 1.06, paw: 0.058, collar: 0x7A4E2C, tail: { r: [0.05, 0.058, 0.054, 0.032], path: [[0.12, -0.08], [0.24, -0.02], [0.24, 0.1]] } },
        paint: (p, n, b, f) => {
            const FAWN = 0xDDB982, INK = 0x2E2624; if (b === EAR || b === EAR + 1) return 0x3A2E2A;
            if (b === HEAD || b === JAW) { const z = (p[2] - f.zh) / f.head, y = (p[1] - f.H) / f.head, x = Math.abs(p[0]) / f.head; return mixOf(FAWN, INK, Math.max(step(0.72, 1.0, z), step(0.18, 0.08, Math.hypot(x - 0.42, y - 0.12) - 0.08) * 0.7, b === JAW ? 1 : 0)); }
            if (b >= TAIL && b <= TAIL + 2) return mixOf(FAWN, INK, b === TAIL + 2 ? step(f.B + 0.36, f.B + 0.3, p[1]) * step(-0.2, 0.05, p[2] - f.zb) : 0);
            if (b >= FORE) return mixOf(0xF3E3C6, FAWN, step(0.03, 0.2, p[1]));
            return mixOf(FAWN, 0xF6E8CE, Math.max(step(-0.1, -0.85, n[1]), b === CHEST || b === NECK ? step(0.5, 0.9, n[2]) * 0.8 : 0));
        } },
    siyam: { hair: 0xF1E3CC, name: 'Siyam', kind: 'kedi', fur: 0.14, fluff: 0, size: 0.9,
        body: { ...CAT, big: 1.12, eye: { ...CAT.eye, color: 0x3F9BF2 }, nose: [0.42, 0x4A3430], leg: 0.24, long: 0.34, girth: 0.112, chest: 0.115, head: 0.162, muzzle: [0.035, 0.056], neck: 0.25, reach: 0.09, paw: 0.038, collar: 0xF2A92C, tail: { r: [0.028, 0.027, 0.024, 0.018], path: [[0.05, -0.13], [0.2, -0.19], [0.36, -0.15]] } },
        paint: (p, n, b, f) => {
            const CREAM = 0xF5E8D2, DARK = 0x4C372E; if ((b >= TAIL && b <= TAIL + 2) || b === EAR || b === EAR + 1) return n[2] > 0.5 && b <= EAR + 1 ? 0x8A6A5C : DARK;
            if (b >= FORE && b < EYES) return mixOf(DARK, CREAM, step(0.05, f.leg * 0.85, p[1]));
            if (b === HEAD || b === JAW) return mixOf(DARK, CREAM, step(0.5, 1.05, Math.hypot(p[0] / f.head, (p[1] - f.H + f.head * 0.12) / f.head, (p[2] - f.zh - f.head * 0.9) / f.head * 0.9)));
            return mixOf(CREAM, 0xD9C0A0, step(0.4, 1, n[1]) * 0.7);
        } },
    british: { hair: 0x8493A8, name: 'British', kind: 'kedi', fur: 0.26, fluff: 0.004, size: 0.94,
        body: { ...CAT, eye: { ...CAT.eye, r: 0.27, color: 0xF09A2A, slit: 0.4 }, nose: [0.4, 0x5A6272], leg: 0.18, long: 0.33, girth: 0.152, chest: 0.16, head: 0.192, muzzle: [0.018, 0.074], neck: 0.22, reach: 0.08, ruff: 1.0, paw: 0.047, collar: 0xD9402E, tail: { r: [0.045, 0.052, 0.05, 0.042], path: [[0.05, -0.1], [0.15, -0.15], [0.26, -0.13]] } },
        paint: (p, n, b) => (b === EAR || b === EAR + 1) && n[2] > 0.5 ? 0xB9A0A8 : mixOf(0x74839A, 0x97A5B8, step(0.2, -0.8, n[1]) * 0.8 + (b === HEAD && p[2] > 0.4 ? 0.2 : 0)) },
    iran: { hair: 0xF0B878, name: 'İran', kind: 'kedi', fur: 0.44, fluff: 0.011, size: 0.95,
        body: { ...CAT, big: 0.9, eye: { ...CAT.eye, y: 0.0, r: 0.27, color: 0xE07A24, slit: 0.4 }, nose: [0.36, 0xD9808A], leg: 0.165, long: 0.34, girth: 0.158, chest: 0.168, head: 0.19, muzzle: [0.03, 0.06], neck: 0.22, reach: 0.085, ruff: 1.3, paw: 0.05, collar: 0x8A4BE0, tail: { r: [0.055, 0.09, 0.1, 0.07], path: [[0.04, -0.11], [0.13, -0.2], [0.27, -0.21]] },
            more: ({ H, zh, head: h }) => pair(ball(HEAD, h * 0.72, H - h * 0.28, zh + h * 0.05, h * 0.42, h * 0.46, h * 0.42, { k: 0.05 }), 0) },
        paint: (p, n, b, f) => { const OR = 0xE9A258, PALE = 0xFCEBD0; if (b === EAR || b === EAR + 1) return n[2] > 0.5 ? 0xF3C3B0 : OR; if (b === HEAD || b === JAW) return mixOf(OR, PALE, step(0.05, -0.3, (p[1] - f.H) / f.head) * step(0, 0.5, (p[2] - f.zh) / f.head)); return mixOf(OR, PALE, Math.max(step(0.1, -0.7, n[1]), b === NECK || b === CHEST ? step(0.15, 0.7, n[2]) : 0, b >= FORE ? step(0.1, 0.03, p[1]) : 0)); } },
    ankara: { hair: 0xFFFDF8, name: 'Ankara', kind: 'kedi', fur: 0.3, fluff: 0.004, size: 0.92,
        body: { ...CAT, big: 1.08, eye: { ...CAT.eye, color: 0x59B86A }, leg: 0.23, long: 0.35, girth: 0.118, chest: 0.126, head: 0.165, muzzle: [0.03, 0.055], neck: 0.25, reach: 0.09, ruff: 1.22, paw: 0.04, collar: 0x3FA9F0, tail: { r: [0.035, 0.075, 0.1, 0.06], path: [[0.07, -0.12], [0.22, -0.18], [0.39, -0.12]] } },
        paint: (p, n, b) => (b === EAR || b === EAR + 1) && n[2] > 0.5 ? 0xF6BFB8 : mixOf(0xE9E7EC, 0xFFFFFF, step(-0.6, 0.4, n[1])) },
    // Çiftlik: yünü bakım verisindeki uzamış tüydür, kırkılınca altından pembe teni çıkar
    koyun: { hair: 0xF4EBD6, name: 'Koyun', kind: 'koyun', fur: 0.16, fluff: 0, size: 1.2, wool: 1,
        body: { ear: 'side', eye: { x: 0.56, y: 0.1, z: 0.66, r: 0.21, color: 0xE0A93A, slit: 0.62, tall: 0.3 }, nose: [0.4, 0x2A1E1E], leg: 0.21, long: 0.36, girth: 0.165, chest: 0.165, head: 0.142, muzzle: [0.085, 0.074], neck: 0.23, reach: 0.15, paw: 0.034, hoof: 1.12, collar: 0x3F8FD8, tail: { r: [0.045, 0.045, 0.036, 0.024], path: [[-0.02, -0.05], [-0.07, -0.08], [-0.12, -0.085]] },
            more: ({ H, zh, head: h }) => [ball(HEAD, 0, H + h * 0.86, zh - h * 0.12, h * 0.62, h * 0.4, h * 0.56, { tag: 1, k: 0.03 }), ...[-1, 1].map(s => ball(HEAD, s * h * 0.4, H + h * 0.72, zh - h * 0.1, h * 0.36, h * 0.32, h * 0.4, { tag: 1, k: 0.03 }))] },
        paint: (p, n, b, f, tag) => { const FACE = 0x4C3B38, SKIN = 0xF7DCCB; if (tag) return 0xF4EBD6; if (b === HEAD || b === JAW) return mixOf(FACE, 0x6A524C, step(f.zh + f.head * 0.7, f.tip, p[2])); if (b === EAR || b === EAR + 1) return n[2] > 0.4 ? 0xC98F86 : FACE; if (b >= FORE && b < EYES) return p[1] < f.paw * 1.7 ? 0x2A2020 : mixOf(FACE, SKIN, step(f.leg * 0.72, f.leg * 1.0, p[1])); return mixOf(SKIN, 0xFBEFE2, step(-0.2, 0.8, n[1]) * 0.8); } },
    midilli: { hair: 0xF1DDB2, name: 'Midilli', kind: 'midilli', fur: 0.14, fluff: 0, size: 1.16,
        body: { ear: 'prick', eye: { x: 0.6, y: 0.1, z: 0.62, r: 0.21, color: 0x4A2A16, slit: 0.7 }, nose: [0.01, 0x3A2A28], leg: 0.36, long: 0.44, girth: 0.19, chest: 0.19, head: 0.158, muzzle: [0.17, 0.088], neck: 0.42, reach: 0.17, paw: 0.05, hoof: 1.36, collar: 0xC23A3A, band: [0.52, 0.42, 0.8, 1.0], tail: { r: [0.045, 0.062, 0.075, 0.028], path: [[-0.05, -0.08], [-0.2, -0.14], [-0.38, -0.12]] },
            more: ({ B, H, zh, zf, head: h, chest }) => [...[0, 1, 2, 3, 4].map(i => { const k = i / 4; return ball(NECK, 0.03, H + h * 0.55 + (B + chest * 0.95 - H - h * 0.55) * k, zh - h * 0.85 + (zf - 0.1 - zh + h * 0.85) * k, 0.055, 0.1, 0.075, { tag: 1, k: 0.03 }); }), ball(HEAD, 0, H + h * 0.95, zh - h * 0.1, h * 0.34, h * 0.42, h * 0.42, { tag: 1, k: 0.03 }), ball(HEAD, 0.015, H + h * 0.62, zh + h * 0.62, h * 0.24, h * 0.42, h * 0.2, { tag: 1, k: 0.03 })] },
        paint: (p, n, b, f, tag) => {
            const COAT = 0xB5673A, MANE = 0xF1DDB2, WHITE = 0xFBF4E8;
            if (tag || (b >= TAIL && b <= TAIL + 2)) return mixOf(MANE, 0xD9BC84, step(0.3, 0.8, Math.sin(p[1] * 70 + p[2] * 30)) * 0.6);
            if (b === EAR || b === EAR + 1) return n[2] > 0.45 ? 0xE2AE96 : COAT;
            if (b >= FORE && b < EYES) return p[1] < f.paw * 1.9 ? 0x6B5A50 : mixOf(WHITE, COAT, step(f.leg * 0.42, f.leg * 0.56, p[1]));
            if (b === HEAD || b === JAW) { const x = Math.abs(p[0]) / f.head, z = (p[2] - f.zh) / f.head; return mixOf(mixOf(COAT, WHITE, step(0.34, 0.2, x) * step(0.45, 0.75, z) * step(-0.35, 0.1, n[1] + n[2] * 0.6)), 0x8A6458, step(f.tip - 0.09, f.tip, p[2]) * 0.8); }
            return mixOf(COAT, 0xD08A58, step(-0.1, -0.9, n[1]));
        } },
    tavuk: { hair: 0xD98A4A, name: 'Tavuk', kind: 'tavuk', fur: 0.3, size: 1.35 }
};
/** Tavuk: 0 gövde, 1 baş, 2-3 kanat, 4-5 bacak, 6 kuyruk, 7 gözler */
function henFrame() {
    const b = shape().ball, cone = new T.ConeGeometry(1, 1, 8), leg = new T.CylinderGeometry(1, 1, 1, 7), prims = [
        ball(0, 0, 0.205, -0.005, 0.112, 0.105, 0.14, { k: 0.04 }), ball(0, 0, 0.205, 0.075, 0.09, 0.1, 0.085, { k: 0.04 }), ball(0, 0, 0.135, -0.01, 0.08, 0.05, 0.085, { k: 0.04 }),
        limb(1, [0, 0.235, 0.09], [0, 0.35, 0.115], 0.074, 0.05, { k: 0.03 }), ball(1, 0, 0.375, 0.12, 0.056, 0.055, 0.058, { k: 0.02 }),
        ...pair(ball(2, 0.106, 0.21, -0.02, 0.026, 0.066, 0.1, { k: 0.015 })), ...[-1, 0, 1].map(i => limb(6, [i * 0.02, 0.24, -0.1], [i * 0.035, 0.385 - Math.abs(i) * 0.02, -0.205 - Math.abs(i) * 0.01], 0.048, 0.034, { k: 0.02, flat: [0.55, 1, 1] }))];
    const joints = [[0, 0.17, 0, -1], [0, 0.25, 0.08, 0], [0.1, 0.25, 0.03, 0], [-0.1, 0.25, 0.03, 0], [0.045, 0.13, 0, 0], [-0.045, 0.13, 0, 0], [0, 0.22, -0.09, 0], [0, 0.385, 0.16, 1]], extras = [{ geo: cone, bone: 1, at: [0, 0.368, 0.192], s: [0.021, 0.05, 0.018], r: [Math.PI / 2, 0, 0], color: 0xF2A92C }];
    for (const [y, z, r] of [[0.432, 0.15, 0.019], [0.446, 0.12, 0.024], [0.434, 0.088, 0.019]]) extras.push({ geo: b, bone: 1, at: [0, y, z], s: [0.011, r, r], color: 0xE0353A });
    for (const s of [1, -1]) extras.push({ geo: b, bone: 1, at: [s * 0.013, 0.33, 0.172], s: [0.011, 0.022, 0.011], color: 0xE0353A }, { geo: b, bone: 7, at: [s * 0.043, 0.385, 0.152], s: [0.008, 0.014, 0.013], r: [0, s * 0.3, 0], color: 0x1A1010 }, { geo: b, bone: 7, at: [s * 0.049, 0.391, 0.158], s: 0.004, color: 0xFFFFFF }, { geo: leg, bone: s > 0 ? 4 : 5, at: [s * 0.045, 0.07, 0], s: [0.0095, 0.13, 0.0095], color: 0xEFA03A }, ...[-0.55, 0, 0.55].map(a => ({ geo: b, bone: s > 0 ? 4 : 5, at: [s * 0.045 + Math.sin(a) * 0.026, 0.008, Math.cos(a) * 0.028], s: [0.008, 0.007, 0.03], r: [0, a, 0], color: 0xEFA03A })));
    return { prims, joints, extras, H: 0.375, B: 0.2, head: 0.056, zh: 0.12 };
}
const HENS = [[0xC9743A, 0x7A3A1E], [0xF6F0E4, 0xD9C9AE], [0x5A4A48, 0x2E2628]];

const cache = new Map();
/** Cinsin gövdesi bir kez yontulur, sonra herkes aynı yüzeyi paylaşır */
export function petShape(breed, tone = 0) {
    if (breed === 'tavuk') {
        const key = `tavuk${tone % 3}`, f = henFrame(), [coat, dark] = HENS[tone % 3];
        if (!cache.has(key)) cache.set(key, { f, geometry: sculpt({ prims: f.prims, extras: f.extras, fluff: 0.003, cell: 0.0165, paint: (p, n, b) => b === 6 ? mixOf(coat, dark, step(0.28, 0.36, p[1])) : b === 2 || b === 3 ? mixOf(coat, dark, step(0.0, -0.09, p[2]) * 0.8) : b === 1 ? mixOf(coat, 0xF3C27A, tone % 3 === 0 ? 0.35 : 0) : mixOf(coat, 0xFFF2DC, step(-0.2, -0.9, n[1]) * 0.5) }) });
        return cache.get(key);
    }
    if (!cache.has(breed)) { const b = BREEDS[breed], f = frame(b.body); cache.set(breed, { f, geometry: sculpt({ prims: f.prims, extras: f.extras, fluff: b.fluff, cell: 0.024, paint: (p, n, bone, tag) => b.paint(p, n, bone, f, tag) }) }); }
    return cache.get(breed);
}

/** Bir hayvan: konumu ve ne yaptığı verilir, duruşu kendi bulur */
export class Pet {
    constructor(scene, breed, { care = false } = {}) {
        const { f, geometry } = petShape(breed), b = BREEDS[breed];
        this.breed = breed; this.cat = b.kind === 'kedi'; this.f = f; this.size = b.size;
        this.rig = new Rig(scene, geometry, f.joints, { fur: b.fur, scale: b.size, care, wool: b.wool || 0 });
        // Yüzde köpük olmaz, gözler hep görünür
        const at = geometry.attributes.position; this.face = new Float32Array(at.count).map((_, i) => { const x = at.getX(i), y = at.getY(i) - f.H + f.head * 0.12, z = at.getZ(i) - f.zh - f.head * 0.85; return clamp((Math.hypot(x * 0.8, y, z) / f.head - 0.75) / 0.35); });
        // Koyunun yünü gövdesinde ve tepesindedir; yüzü ve bacakları açık kalır
        if (b.wool) { const bone = geometry.attributes.aBone; this.face = this.face.map((_, i) => { const k = bone.getX(i), y = at.getY(i), z = at.getZ(i); return k <= CHEST || k === TAIL || k === TAIL + 1 ? clamp((y - f.leg * 0.85) / 0.05) : k === NECK ? clamp((f.zh - f.head * 0.55 - z) / 0.05 + 0.4) : k === HEAD ? clamp((y - f.H - f.head * 0.62) / 0.03) * 0.55 : (k === FORE || k === FORE + 1 || k === HIND || k === HIND + 1) ? clamp((y - f.leg * 0.8) / 0.06) : 0; }); }
        this.gait = this.lift = this.graze = 0; this.t = Math.random() * 9; this.blink = 2; this.pace = 0; this.act = 'dur'; this.since = 0; this.items = new Map();
    }
    /** Kemiğe takılı küçük parça: süs, diken, bandaj. geometry boşsa çıkarır */
    pin(slot, geometry, bone) {
        const old = this.items.get(slot);
        if (old) { old.mesh.geometry.dispose(); old.mesh.material.dispose(); old.mesh.removeFromParent(); this.items.delete(slot); }
        if (!geometry) return;
        const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
        mesh.castShadow = true; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; this.rig.mesh.add(mesh); mesh.matrix.copy(this.rig.bones[bone]); this.items.set(slot, { mesh, bone });
    }
    get mesh() { return this.rig.mesh; }
    /** Tüy katmanı; yalnızca kedi ve köpekte, yakından bakılırken açılır */
    coat(layers) { const { f, breed } = this, b = BREEDS[breed]; if (b.kind === 'kedi' || b.kind === 'kopek') this.rig.coat(layers, 0.007 + b.fur * 0.05, this.muzzle ||= new T.Quaternion(0, f.H - f.head * 0.12, f.zh + f.head * 0.85, f.head)); }
    /** act: dur, otur, uyu, urk (titreyip siner), ye, silkelen, sevin, yikan. speed: gerçek hız (birim/sn) */
    update(dt, { act = 'dur', speed = 0, look = 0, nod = 0 } = {}) {
        const { rig: r, f } = this, t = this.t += dt;
        if (act !== this.act) { this.act = act; this.since = 0; }
        this.since += dt; this.pace += (speed - this.pace) * Math.min(1, dt * 10);
        const go = clamp(this.pace / 1.2), run = clamp((this.pace - 2.2) / 1.6), k = Math.min(1, dt * 11), stride = f.leg * this.size * (1.9 + run * 1.7);
        this.gait += this.pace / stride * dt * Math.PI;
        const g = this.gait, s = Math.sin(t * 2.1), sit = act === 'otur' ? 1 : 0, eat = act === 'ye' ? 1 : 0, joy = act === 'sevin' ? 1 : 0, wash = act === 'yikan' ? 1 : 0, lie = act === 'uyu' ? 1 : 0, fear = act === 'urk' ? 1 : 0, shiver = fear * Math.sin(t * 47) * 0.03, shake = act === 'silkelen' ? Math.sin(this.since * 42) * Math.max(0, 1 - this.since / 1.1) : 0;
        const swing = (0.62 + run * 0.35) * go, hop = joy ? Math.abs(Math.sin(t * 7)) * 0.09 : 0, bob = Math.abs(Math.sin(g)) * 0.022 * go;
        // Gövde: otururken kalça iner, göğüs kalkar
        const tilt = sit * -0.62;
        r.ease(HIP, k, tilt + Math.sin(g * 2) * 0.05 * run, 0, shake * 0.32 + shiver, shiver * 0.12, bob + hop + lie * (Math.sin(t * 1.5) * 0.008 - f.leg * 0.66) - fear * f.leg * 0.06 - sit * (f.B - f.girth * 1.02) + s * 0.004, sit * -0.02);
        r.ease(CHEST, k, sit * 0.12 + eat * 0.1, 0, shake * -0.2);
        r.ease(NECK, k, lie * 0.75 + fear * 0.4 + eat * 0.95 + sit * 0.22 + nod * 0.4 - go * 0.05, look * 0.4, shake * 0.4);
        r.ease(HEAD, k, lie * -0.1 + fear * 0.1 + eat * (0.35 + Math.sin(t * 13) * 0.1) + sit * 0.28 + nod * 0.5 + s * 0.02 - joy * 0.18, look * 0.6 + Math.sin(t * 0.7) * 0.08 * (1 - go), shake * 0.6 + Math.sin(t * 0.9) * 0.05 * (1 - eat) + wash * Math.sin(t * 2.4) * 0.08);
        const flick = Math.sin(t * 0.8 + 1) > 0.97 ? Math.sin(t * 38) * 0.3 : 0, droop = wash ? 0.32 : fear ? 0.6 : lie * 0.25;
        r.ease(EAR, k * 1.4, Math.sin(g * 2) * 0.12 * go, 0, shake * 1.2 - droop + flick); r.ease(EAR + 1, k * 1.4, Math.sin(g * 2) * 0.12 * go, 0, shake * 1.2 + droop);
        const wag = this.cat ? Math.sin(t * 1.7) * 0.28 : Math.sin(t * (joy || eat ? 19 : 9)) * (joy ? 0.75 : eat ? 0.5 : 0.36);
        for (let i = 0; i < 3; i++) r.ease(TAIL + i, Math.min(1, k * 1.6), i ? lie * 0.1 : sit * 0.75 + wash * -0.3 - fear * 0.9 - lie * 0.5, wag * (lie ? 0.12 : fear ? 0.1 : 1) * (i ? 0.55 : 1) * (this.cat && i === 2 ? 1.8 : 1), 0);
        // Çapraz bacaklar birlikte gider; ön sağ ile arka sol
        for (const [side, ph] of [[0, 0], [1, Math.PI]]) {
            const a = Math.sin(g + ph), b = Math.sin(g + ph + (run > 0.5 ? 0.9 : Math.PI)), lift = Math.max(0, Math.cos(g + ph)) * go, liftB = Math.max(0, Math.cos(g + ph + (run > 0.5 ? 0.9 : Math.PI))) * go;
            r.ease(FORE + side, k * 2 > 1 ? 1 : k * 2, -a * swing - sit * (tilt + 0.12) + joy * hop * -3 - lie * 1.45, 0, 0, 0, sit * 0.02); r.ease(FORE + 2 + side, Math.min(1, k * 2), lift * 0.85 - lie * 0.05);
            r.ease(HIND + side, Math.min(1, k * 2), -b * swing - sit * 0.85 - lie * 1.25, 0, sit * (side ? -0.22 : 0.22)); r.ease(HIND + 2 + side, Math.min(1, k * 2), liftB * 0.7 + sit * 1.4 + lie * 2.4);
        }
        // Toynak verme: sağ ön ayak öne uzanır, tabanı bakıcıya döner
        this.lift += ((act === 'toynak') - this.lift) * k * 0.6; this.graze += ((act === 'otla') - this.graze) * k * 0.4;
        if (this.lift > 0.01) { r.set(FORE, this.lift * (-1.6 + s * 0.015), 0, 0); r.set(FORE + 2, this.lift * -0.1); }
        if (this.graze > 0.01) { r.set(NECK, this.graze * (1.15 + s * 0.04)); r.set(HEAD, this.graze * (0.3 + Math.sin(t * 5) * 0.05)); }
        // Göz kırpma; yıkanırken ve sevilirken gözler kısılır
        this.blink -= dt; if (this.blink < -0.13) this.blink = 1.6 + Math.random() * 3.4;
        const shut = this.blink < 0 || shake || (wash && Math.sin(t * 0.9) > 0.86) || joy || lie;
        r.set(EYES, 0, 0, 0, 0, 0, shut ? -f.head * 0.3 : 0, shut ? 0.55 : 1);
        r.ease(JAW, k, joy || (!this.cat && !eat && Math.sin(t * 0.4) > 0) ? 0.32 + Math.sin(t * 11) * 0.05 : eat * (0.2 + Math.sin(t * 13) * 0.2));
        r.apply();
        for (const i of this.items.values()) { i.mesh.matrix.copy(r.bones[i.bone]); i.mesh.matrixWorldNeedsUpdate = true; }
    }
    /** Uzatılan ayağın tabanı: orta nokta ve dönüş, dünya ölçüsünde matris */
    sole(out) { const { f } = this, w = f.girth * 0.62; return out.multiplyMatrices(this.rig.mesh.matrixWorld, this.rig.bones[FORE + 2]).multiply(new T.Matrix4().makeTranslation(w, -0.043, f.zf + f.paw * 0.35)); }
    /** Toynağın altı: tırnak kenarı, taban, çatal ve nal */
    hoof(on) { const { f } = this, x = f.girth * 0.62, z = f.zf + f.paw * 0.35, k = new Kit(); if (on) k.add(new T.CylinderGeometry(0.07, 0.074, 0.022, 28), 0x5E4C42, x, -0.026, z).add(new T.CylinderGeometry(0.06, 0.06, 0.005, 28), 0xD8C2A2, x, -0.038, z).add(new T.ConeGeometry(0.03, 0.062, 3), 0x9A7C6C, x, -0.039, z - 0.014, { s: [1, 1, 0.16], r: [Math.PI / 2, 0, 0] }).add(new T.TorusGeometry(0.06, 0.0085, 6, 26, 4.9), 0xAEB9C2, x, -0.041, z, { r: [Math.PI / 2, 0, -Math.PI / 2 + 0.69] }); this.pin('taban', on && k.build(), FORE + 2); }
    /** Süs takar: kurdele ve çiçek başa, fular boyna oturur; kemikle birlikte hareket eder */
    wear(id, tone = 0) {
        this.pin('sus', id && wearShape(id, tone, this.f), id === 'fular' ? NECK : HEAD);
    }
    /** Ağrıyan yer; bakım kamerasına dönük yanda durur */
    ache(id) { this.sore = id ? acheAt(id, this.f, BREEDS[this.breed].body.ear) : null; this.pin('agri', id && acheShape(id, this.f, this.sore), this.sore?.bone); }
    /** Tedaviden kalan: sıyrıkta bandaj */
    healed(id) { this.ache(null); if (id === 'siyrik') { const { f } = this, k = new Kit(), w = f.girth * 0.62 * 1.06, y = f.leg * 0.5; for (let i = 0; i < 4; i++) k.add(shape().ring, i % 2 ? 0xFFFFFF : 0xF1ECE2, -w, y - 0.03 + i * 0.022, f.zb + 0.04, { s: [f.paw * 1.22, f.paw * 1.22, f.paw * 0.9], r: [Math.PI / 2, 0, 0] }); k.add(shape().ball, 0xE8455F, -w - f.paw * 1.3, y, f.zb + 0.04, { s: [0.008, 0.026, 0.009] }).add(shape().ball, 0xE8455F, -w - f.paw * 1.3, y, f.zb + 0.04, { s: [0.008, 0.009, 0.026] }); this.pin('bandaj', k.build(), HIND + 1); } }
    /** Ağrıyan yerin dünya konumu */
    sorePoint(out) { return this.sore ? out.set(...this.sore.at).applyMatrix4(this.rig.bones[this.sore.bone]).applyMatrix4(this.rig.mesh.matrixWorld) : null; }
    dispose() { for (const slot of [...this.items.keys()]) this.pin(slot, null); this.rig.dispose(); }
}
const acheAt = (id, f, ear) => { const w = f.girth * 0.62, h = f.head; return { diken: { bone: FORE + 3, at: [-w, f.paw * 1.1, f.zf + f.paw * 1.9] }, siyrik: { bone: HIND + 1, at: [-(w + f.paw * 1.75), f.leg * 0.66, f.zb + 0.02] }, kulak: { bone: EAR + 1, at: ear === 'flop' ? [-h * 1.2, f.H, f.zh + h * 0.1] : [-h * 0.66, f.H + h * 1.02, f.zh + h * 0.16] }, nezle: { bone: HEAD, at: [0, f.H - h * 0.4, f.tip + 0.01] } }[id]; };
function acheShape(id, f, { at: [x, y, z] }) {
    const k = new Kit(), { ball: b } = shape(), h = f.head;
    if (id === 'diken') { const cone = new T.ConeGeometry(1, 1, 5); k.add(cone, 0x6B4A22, x, y + 0.035, z + 0.02, { s: [0.012, 0.1, 0.012], r: [0.5, 0, 0.2] }).add(cone, 0x7E8F3A, x - 0.012, y + 0.05, z + 0.036, { s: [0.009, 0.045, 0.009], r: [0.2, 0, 1.1] }).add(b, 0xE46A6A, x, y - 0.002, z - 0.002, { s: [0.028, 0.014, 0.022] }); }
    else if (id === 'siyrik') for (const [a, c] of [[-0.025, 0.012], [0, 0], [0.025, -0.012]]) k.add(b, 0xE0605E, x + 0.012, y + a, z + c, { s: [0.012, 0.009, 0.04], r: [0.35, 0, 0] });
    else if (id === 'kulak') k.add(b, 0xE8706A, x + h * 0.04, y, z + h * 0.06, { s: [h * 0.13, h * 0.22, h * 0.1] });
    else k.add(b, 0x8FD4F2, x - 0.014, y - 0.012, z, { s: [0.011, 0.026, 0.011] }).add(b, 0x8FD4F2, x + 0.014, y - 0.004, z, { s: [0.009, 0.017, 0.009] }).add(b, 0xF08A80, x, y + h * 0.16, z - 0.004, { s: [0.034, 0.02, 0.018] });
    return k.build();
}
const WEAR_TONES = [0xE8455F, 0x3F8FD8, 0xF2A92C, 0x9A5BD6];
/** Süsler hayvanın kendi ölçüsünde, dinlenme duruşundaki yerinde kurulur */
function wearShape(id, tone, f) {
    const k = new Kit(), { ball: b } = shape(), c = WEAR_TONES[tone % 4], h = f.head, pale = new T.Color(c).lerp(new T.Color(0xffffff), 0.35);
    if (id === 'kurdele') { const x = h * 0.42, y = f.H + h * 0.8, z = f.zh + h * 0.22; for (const s of [-1, 1]) k.add(b, c, x + s * h * 0.27, y + h * 0.05, z, { s: [h * 0.27, h * 0.19, h * 0.1], r: [0, 0, s * 0.35] }).add(b, pale, x + s * h * 0.27, y + h * 0.05, z + h * 0.05, { s: [h * 0.15, h * 0.09, h * 0.07], r: [0, 0, s * 0.35] }); return k.add(b, pale, x, y, z + h * 0.05, { s: h * 0.11 }).build(); }
    if (id === 'cicek') { const x = h * 0.56, y = f.H + h * 0.72, z = f.zh + h * 0.56; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; k.add(b, i % 2 ? c : pale, x + Math.cos(a) * h * 0.17, y + Math.sin(a) * h * 0.17, z, { s: [h * 0.13, h * 0.13, h * 0.06] }); } return k.add(b, 0xFFD75A, x, y, z + h * 0.04, { s: h * 0.1 }).build(); }
    // Fular: boynu saran halka ve göğse inen üçgen
    const y = f.B + (f.H - f.B) * 0.42, z = f.zf + 0.05, r = f.chest;
    k.add(shape().ring, c, 0, y, z, { s: [r * 1.14, r * 1.08, r * 2], r: [1.12, 0, 0] });
    const cloth = new T.ConeGeometry(1, 1, 4, 1); k.add(cloth, c, 0, y - r * 0.62, z + r * 0.98, { s: [r * 0.78, r * 1.15, r * 0.14], r: [Math.PI - 0.2, 0, 0] });
    for (const [px, py] of [[-0.22, -0.4], [0.2, -0.42], [0, -0.72]]) k.add(b, 0xffffff, px * r, y + py * r, z + r * (1.13 + (py + 0.4) * 0.2), { s: [r * 0.07, r * 0.07, r * 0.03] });
    return k.build();
}

/** Tavuk: act dur, gagala, yat, kalk */
export class Hen {
    constructor(scene, tone = 0) { const { f, geometry } = petShape('tavuk', tone); this.f = f; this.size = BREEDS.tavuk.size; this.rig = new Rig(scene, geometry, f.joints, { fur: 0.3, scale: this.size }); this.t = Math.random() * 9; this.gait = 0; this.pace = 0; this.blink = 2; }
    get mesh() { return this.rig.mesh; }
    update(dt, { act = 'dur', speed = 0 } = {}) {
        const { rig: r } = this, t = this.t += dt, k = Math.min(1, dt * 12), sit = act === 'yat' || act === 'otur' ? 1 : 0, peck = act === 'gagala' ? Math.max(0, Math.sin(t * 3.1)) ** 0.5 : 0, flap = act === 'kalk' ? 1 : 0;
        this.pace += (speed - this.pace) * Math.min(1, dt * 10); const go = clamp(this.pace / 0.7), run = clamp((this.pace - 1.2) / 1.2);
        this.gait += this.pace / 0.2 * dt * Math.PI; const g = this.gait, a = Math.sin(g);
        r.ease(0, k, run * 0.12 + peck * 0.35 - sit * 0.06, 0, a * 0.07 * go, 0, Math.abs(Math.cos(g)) * 0.012 * go - sit * 0.085 + Math.sin(t * 2) * 0.002);
        // Yürürken başı adım adım öne atılır
        r.ease(1, Math.min(1, dt * 20), peck * (1.15 + Math.sin(t * 22) * 0.12) + sit * 0.05, Math.sin(t * 0.7) > 0.4 && !go && !peck ? 0.6 : Math.sin(t * 0.7) < -0.5 && !go && !peck ? -0.6 : 0, 0, 0, 0, Math.sin(g * 2) * 0.016 * go);
        const w = flap * (0.9 + Math.sin(t * 26) * 0.6) + run * 0.35; r.ease(2, k, 0, 0, w); r.ease(3, k, 0, 0, -w);
        r.ease(4, Math.min(1, k * 2), -a * 0.75 * go, 0, 0, 0, sit * 0.07, 0, 1 - sit * 0.45); r.ease(5, Math.min(1, k * 2), a * 0.75 * go, 0, 0, 0, sit * 0.07, 0, 1 - sit * 0.45);
        r.ease(6, k, sit * 0.1 + Math.sin(t * 1.3) * 0.05 - peck * 0.2);
        this.blink -= dt; if (this.blink < -0.12) this.blink = 1.5 + Math.random() * 3; r.set(7, 0, 0, 0, 0, 0, this.blink < 0 ? -0.03 : 0, this.blink < 0 ? 0.6 : 1);
        r.apply();
    }
    dispose() { this.rig.dispose(); }
}
export const makePet = (scene, breed, o) => breed === 'tavuk' ? new Hen(scene, o?.tone) : new Pet(scene, breed, o);

// ---------- İnsanlar ----------
// Kemikler: 0 kalça, 1 gövde, 2 baş, 3-4 üst kol, 5-6 ön kol ve el, 7-8 üst bacak, 9-10 alt bacak ve ayak, 11 gözler
const SKIN = 1, HAIR = 2, TOP = 3, PANTS = 4, SHOE = 5;
const joinsOf = [[0, 0.44, 0, -1], [0, 0.5, 0, 0], [0, 0.84, 0, 1], [0.15, 0.76, 0, 1], [-0.15, 0.76, 0, 1], [0.245, 0.61, 0, 3], [-0.245, 0.61, 0, 4], [0.075, 0.43, 0, 0], [-0.075, 0.43, 0, 0], [0.08, 0.24, 0, 7], [-0.08, 0.24, 0, 8], [0, 1.04, 0.16, 2]];
const HAIRS = {
    topuz: [ball(2, 0, 1.1, -0.045, 0.215, 0.205, 0.2, { tag: HAIR, k: 0.02 }), ball(2, 0, 1.31, -0.08, 0.085, 0.08, 0.085, { tag: HAIR, k: 0.02 })],
    uzun: [ball(2, 0, 1.1, -0.045, 0.22, 0.205, 0.2, { tag: HAIR, k: 0.02 }), limb(2, [0, 1.06, -0.13], [0, 0.74, -0.15], 0.15, 0.09, { tag: HAIR, k: 0.03, flat: [1.25, 1, 0.75] })],
    kisa: [ball(2, 0, 1.115, -0.035, 0.212, 0.195, 0.195, { tag: HAIR, k: 0.02 }), ball(2, 0.05, 1.22, 0.095, 0.14, 0.055, 0.07, { tag: HAIR, k: 0.03 })],
    kivircik: [[0, 1.24, 0], [0.13, 1.2, 0.02], [-0.13, 1.2, 0.02], [0.19, 1.07, -0.06], [-0.19, 1.07, -0.06], [0.07, 1.23, 0.1], [-0.08, 1.23, 0.09], [0, 1.13, -0.17], [0.13, 1.0, -0.13], [-0.13, 1.0, -0.13]].map(([x, y, z]) => ball(2, x, y, z, 0.105, 0.1, 0.1, { tag: HAIR, k: 0.02 }))
};
export const PEOPLE = {
    bakici: { hair: 'topuz', colors: [0xF2C09A, 0x5A3320, 0xF7F2E8, 0x3F5F8A, 0xFFFFFF], apron: 0x2FA38E },
    ayse: { hair: 'uzun', colors: [0xEDB48C, 0x2E1D18, 0xE8637A, 0x4A5A78, 0xF4EAE0] },
    mert: { hair: 'kisa', colors: [0xD99B70, 0x2A1C16, 0x3F8FD8, 0x3A3F4C, 0xE8E8E8] },
    dede: { hair: 'kisa', colors: [0xF0C4A2, 0xDCDCD8, 0x8A6A4A, 0x5C5348, 0x4A3428] },
    elif: { hair: 'kivircik', colors: [0xB87850, 0x3A2018, 0xF2B632, 0x7A4BB8, 0xFFFFFF] },
    can: { hair: 'kisa', colors: [0xF4C8A6, 0xB8642C, 0x4CAF6A, 0x39507A, 0xD9402E] },
    cirak: { hair: 'kivircik', colors: [0xE9B48E, 0x7A3E22, 0xFDF3E0, 0x4A6A4A, 0xFFFFFF], apron: 0xE8743C },
    zeynep: { hair: 'topuz', colors: [0xF2C6A4, 0x8A4A24, 0x9A6BDE, 0x2F3A56, 0xF6E6C8] }
};
const people = new Map();
function personShape(name, own) {
    const key = `${name}${own ?? ''}`; if (people.has(key)) return people.get(key);
    const { hair, colors, apron: usual } = PEOPLE[name], apron = own ?? usual, { ball: b } = shape(), k = 0.03;
    const prims = [
        limb(0, [0, 0.42, 0], [0, 0.5, 0], 0.125, 0.125, { tag: PANTS, k: 0.05 }), limb(1, [0, 0.53, 0], [0, 0.73, 0], 0.137, 0.118, { tag: TOP, k: 0.05 }),
        limb(2, [0, 0.8, 0], [0, 0.92, 0.005], 0.05, 0.05, { tag: SKIN, k }), ball(2, 0, 1.05, 0.01, 0.2, 0.19, 0.185, { tag: SKIN, k: 0.02 }), ball(2, 0, 0.965, 0.045, 0.135, 0.095, 0.13, { tag: SKIN, k: 0.05 }), ball(2, 0, 1.015, 0.2, 0.024, 0.02, 0.024, { tag: SKIN, k: 0.02 }),
        ...pair(ball(2, 0.197, 1.03, 0, 0.028, 0.042, 0.028, { tag: SKIN, k: 0.01 }), 0),
        ...pair(limb(3, [0.13, 0.755, 0], [0.24, 0.62, 0], 0.062, 0.05, { tag: TOP, k })), ...pair(limb(5, [0.245, 0.61, 0], [0.3, 0.48, 0.02], 0.042, 0.036, { tag: SKIN, k: 0.02 })), ...pair(ball(5, 0.31, 0.45, 0.025, 0.044, 0.05, 0.044, { tag: SKIN, k: 0.02 })),
        ...pair(limb(7, [0.075, 0.42, 0], [0.08, 0.24, 0], 0.08, 0.062, { tag: PANTS, k: 0.02 })), ...pair(limb(9, [0.08, 0.24, 0], [0.08, 0.08, -0.005], 0.06, 0.052, { tag: PANTS, k: 0.02 })), ...pair(ball(9, 0.082, 0.045, 0.035, 0.062, 0.045, 0.1, { tag: SHOE, k: 0.015 })),
        ...HAIRS[hair]
    ];
    const extras = [];
    for (const s of [1, -1]) {
        extras.push({ geo: b, bone: 11, at: [s * 0.075, 1.035, 0.186], s: [0.026, 0.034, 0.014], r: [0, s * 0.3, 0], color: 0x231815 }, { geo: b, bone: 11, at: [s * 0.075 + 0.009, 1.047, 0.199], s: 0.008, color: 0xFFFFFF });
        extras.push({ geo: b, bone: 2, at: [s * 0.08, 1.092, 0.18], s: [0.032, 0.007, 0.01], r: [0, s * 0.4, s * 0.06], color: colors[1] }, { geo: b, bone: 2, at: [s * 0.118, 0.985, 0.157], s: [0.03, 0.018, 0.008], r: [0, s * 0.75, 0], color: 0xEE9A8C });
    }
    extras.push({ geo: b, bone: 2, at: [0, 0.962, 0.181], s: [0.036, 0.012, 0.012], color: 0xB8504A });
    if (apron) extras.push({ geo: b, bone: 1, at: [0, 0.6, 0.138], s: [0.034, 0.026, 0.01], color: 0xFFFFFF }, ...[-0.04, -0.014, 0.014, 0.04].map((x, i) => ({ geo: b, bone: 1, at: [x, 0.64 - Math.abs(i - 1.5) * 0.009, 0.133], s: [0.012, 0.015, 0.01], color: 0xFFFFFF })));
    const paint = (p, n, bone, tag) => {
        if (apron && n[2] > 0.1 && ((bone === 1 && p[1] < 0.72 && Math.abs(p[0]) < 0.125) || (bone === 0 && p[1] < 0.56) || (bone >= 7 && bone <= 8 && p[1] > 0.3 && n[2] > 0.25))) return apron;
        if (tag === SHOE && p[1] < 0.022) return 0x3A3432;
        return colors[(tag || SKIN) - 1];
    };
    people.set(key, sculpt({ prims, paint, extras, cell: 0.033 }));
    return people.get(key);
}
export class Person {
    constructor(scene, name, scale = 1.12, apron) { this.name = name; this.rig = new Rig(scene, personShape(name, apron), joinsOf, { fur: 0.03, scale }); this.t = Math.random() * 9; this.gait = 0; this.pace = 0; this.blink = 2; this.size = scale; }
    get mesh() { return this.rig.mesh; }
    /** act: dur, tut (tasma tutar), bak (eğilip bakım yapar), tasi (kutu taşır), sevin, bekle */
    update(dt, { act = 'dur', speed = 0 } = {}) {
        const { rig: r } = this, t = this.t += dt, k = Math.min(1, dt * 12), k2 = Math.min(1, dt * 24);
        this.pace += (speed - this.pace) * Math.min(1, dt * 10);
        const go = clamp(this.pace / 1.6), run = clamp((this.pace - 2) / 2);
        this.gait += this.pace / (0.5 * this.size * (1 + run * 0.55)) * dt * Math.PI * 0.5;
        const g = this.gait, a = Math.sin(g), joy = act === 'sevin' ? 1 : 0, work = act === 'bak' ? 1 : 0, wait = act === 'bekle' ? 1 : 0, box = act === 'tasi' ? 1 : 0, hop = joy * Math.abs(Math.sin(t * 6)) * 0.07, sway = Math.sin(t * 1.6);
        r.ease(0, k2, run * 0.1, a * 0.09 * go, 0, 0, Math.abs(Math.cos(g)) * 0.028 * go + hop + sway * 0.003);
        r.ease(1, k, work * 0.42 + run * 0.08, -a * 0.16 * go, sway * 0.015);
        r.ease(2, k, work * -0.05 + wait * Math.sin(t * 0.8) * 0.06, a * 0.05 * go + wait * Math.sin(t * 0.55) * 0.35, sway * 0.03 + joy * Math.sin(t * 6) * 0.12);
        const scrub = Math.sin(t * 9) * 0.3 * work, swing = 0.7 + run * 0.3;
        r.ease(3, k2, a * swing * go * (1 - box) - box * 0.75 - work * (1.15 + scrub) - (act === 'tut') * 0.35, 0, joy * (2.2 + sway * 0.2) - 0.12 * (1 - joy)); r.ease(4, k2, -a * swing * go * (1 - box) - box * 0.75 - work * (1.15 - scrub), 0, -joy * (2.2 - sway * 0.2) + 0.12 * (1 - joy));
        r.ease(5, k2, -0.25 - box * 0.75 - go * 0.5 - work * 0.35 - (act === 'tut') * 0.6); r.ease(6, k2, -0.25 - box * 0.75 - go * 0.5 - work * 0.35);
        for (const [i, m] of [[0, 1], [1, -1]]) { r.ease(7 + i, k2, -a * m * (0.62 + run * 0.3) * go); r.ease(9 + i, k2, Math.max(0, Math.sin(g + (i ? Math.PI : 0) - 0.9)) * (0.8 + run * 0.6) * go); }
        this.blink -= dt; if (this.blink < -0.12) this.blink = 1.6 + Math.random() * 3.4;
        r.set(11, 0, 0, 0, 0, 0, this.blink < 0 ? -0.05 : 0);
        r.apply();
    }
    dispose() { this.rig.dispose(); }
}
