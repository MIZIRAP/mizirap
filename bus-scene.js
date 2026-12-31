// Otobüs Durağı 3B sahnesi (yalnızca assets/vendor/three-lite.js kullanır; Raycaster ve OrthographicCamera yoktur).
// Dokunma noktası zemin/otobüs düzlemine izdüşürülerek en yakın otobüs bulunur. Hareket yokken çizim durur.
import * as T from "./assets/vendor/three-lite.js";
import { Kit, blobMaterial, flat, grainTexture, seeded, studio } from "./game-light.js";
import { COLORS, MARKS, DIRS, busCells, isBusHidden } from "./bus-core.js";

const MAX_VISIBLE_QUEUE = 14;
const MAX_PAX_INST = 32;
const HIDDEN_COLOR = '#8B95A7';
const SKIN_TONES = ['#FFE0C4', '#F5CBA7', '#E6B28A', '#D99B72'];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const easeOut = (t) => 1 - (1 - t) * (1 - t);

function roundedRectShape(w, h, r) {
    const s = new T.Shape();
    const x = w / 2 - r, y = h / 2 - r;
    s.absarc(x, y, r, 0, Math.PI / 2);
    s.absarc(-x, y, r, Math.PI / 2, Math.PI);
    s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5);
    s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2);
    return s;
}

/** Otobüs tavanı: otoparktayken ok + renk işareti (ya da gizliyse ?), duraktayken koltuk noktaları */
function makeRoofTexture({ color, mark, hidden, dir = 'U', mode, cap = 4, filled = 0, len = 2 }) {
    const c = document.createElement('canvas');
    const ratio = mode === 'stop' ? 1.85 : Math.max(1.8, (len - 0.36) / 0.68);
    c.width = 128;
    c.height = Math.round(128 * ratio);
    const w = c.width, h = c.height, midY = h / 2;
    const g = c.getContext('2d');
    g.fillStyle = hidden ? HIDDEN_COLOR : color;
    g.fillRect(0, 0, w, h);

    // Hafif tavan çerçevesi
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.fillRect(10, 12, w - 20, h - 24);

    if (hidden) {
        g.save();
        g.translate(64, midY);
        g.rotate(dirToYaw(dir));
        g.fillStyle = 'rgba(18,24,38,0.48)';
        g.beginPath(); g.arc(0, 0, 40, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#FFFFFF';
        g.font = '800 62px system-ui, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('?', 0, 4);
        g.restore();
    } else if (mode === 'stop') {
        // Üstte renk işareti, altta okunaklı koltuk noktaları (2 sütun)
        g.fillStyle = 'rgba(0,0,0,0.32)';
        g.beginPath(); g.arc(64, 42, 25, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#FFFFFF';
        g.font = '700 32px system-ui, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(`${mark}\uFE0E`, 64, 44);

        const rows = cap / 2;
        const topY = 92, botY = h - 28;
        const step = rows > 1 ? (botY - topY) / (rows - 1) : 0;
        const rDot = rows >= 4 ? 14 : 17;
        for (let i = 0; i < cap; i++) {
            const col = i % 2, row = Math.floor(i / 2);
            const cx = col === 0 ? 40 : 88;
            const cy = rows === 1 ? (topY + botY) / 2 : topY + row * step;
            const on = i < filled;
            g.beginPath();
            g.arc(cx, cy, rDot, 0, Math.PI * 2);
            g.fillStyle = on ? '#FFF8D6' : 'rgba(14,22,34,0.48)';
            g.fill();
            g.lineWidth = 3.5;
            g.strokeStyle = on ? '#FFFFFF' : 'rgba(255,255,255,0.72)';
            g.stroke();
        }
    } else {
        // Otoparkta: yukarı (ön) yönünde kalın ok ve alt kısımda yuvarlak renk işareti
        const arrowTop = Math.max(24, midY - 102);
        g.fillStyle = '#FFFFFF';
        g.beginPath();
        g.moveTo(64, arrowTop);
        g.lineTo(106, arrowTop + 60);
        g.lineTo(80, arrowTop + 60);
        g.lineTo(80, arrowTop + 116);
        g.lineTo(48, arrowTop + 116);
        g.lineTo(48, arrowTop + 60);
        g.lineTo(22, arrowTop + 60);
        g.closePath();
        g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = 'rgba(0,0,0,0.26)'; g.stroke();
        g.fill();

        const badgeY = Math.min(h - 44, arrowTop + 162);
        g.fillStyle = 'rgba(0,0,0,0.32)';
        g.beginPath(); g.arc(64, badgeY, 29, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#FFFFFF';
        g.font = '700 36px system-ui, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(`${mark}\uFE0E`, 64, badgeY + 2);
    }

    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

/** Yolcu baş üstü renk işareti diski */
function makeMarkDiscTexture(color, mark) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 64, 64);
    g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2);
    g.fillStyle = color; g.fill();
    g.lineWidth = 4; g.strokeStyle = '#FFFFFF'; g.stroke();
    g.fillStyle = '#FFFFFF';
    g.font = '700 32px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`${mark}\uFE0E`, 32, 34);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
}

/** Park alanı zemin ızgarası dokusu */
function makeLotTexture(cols, rows) {
    const cw = 64, c = document.createElement('canvas');
    c.width = cols * cw; c.height = rows * cw;
    const g = c.getContext('2d');
    g.fillStyle = '#38434E';
    g.fillRect(0, 0, c.width, c.height);
    // Hafif asfalt dokusu + ızgara çizgileri
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.lineWidth = 2;
    for (let x = 1; x < cols; x++) {
        g.beginPath(); g.moveTo(x * cw, 6); g.lineTo(x * cw, c.height - 6); g.stroke();
    }
    for (let y = 1; y < rows; y++) {
        g.beginPath(); g.moveTo(6, y * cw); g.lineTo(c.width - 6, y * cw); g.stroke();
    }
    g.strokeStyle = 'rgba(255,230,150,0.55)';
    g.lineWidth = 4;
    g.strokeRect(3, 3, c.width - 6, c.height - 6);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

function dirToYaw(dir) {
    // Otobüs yerelde -Z yönüne bakar
    if (dir === 'U') return 0;
    if (dir === 'R') return -Math.PI / 2;
    if (dir === 'D') return Math.PI;
    return Math.PI / 2; // L
}

function shortenAngle(from, to) {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return from + d;
}

/** Otobüsün yerelden dünya koordinatına merkez pozisyonu */
function busLotPos(bus, cols, lotTopZ) {
    const horiz = bus.dir === 'L' || bus.dir === 'R';
    const cx = bus.c + (horiz ? bus.len / 2 : 0.5) - cols / 2;
    const cz = lotTopZ + bus.r + (horiz ? 0.5 : bus.len / 2);
    return { x: cx, z: cz };
}

export function createBusScene(stage, initialState, { onTapBus, onBurst, onEvent } = {}) {
    const cols = initialState.cols, rows = initialState.rows;
    const maxStopCount = initialState.baseStops + 1;
    const lotTopZ = 0.7;
    const lotBotZ = lotTopZ + rows;
    const roadPadX = 1.05;
    const roadTopZ = lotTopZ - 0.85;
    const roadBotZ = lotBotZ + 0.85;
    const roadLeftX = -cols / 2 - roadPadX;
    const roadRightX = cols / 2 + roadPadX;
    const stopZ = roadTopZ - 1.55;
    const queueZ = stopZ - 1.55;

    const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    const canvas = renderer.domElement;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Otobüs Durağı oyun tahtası');
    stage.appendChild(canvas);

    const world = new T.Scene();
    const camera = new T.PerspectiveCamera(34, 1, 0.2, 90);
    world.background = new T.Color(0x86B85A);
    studio(renderer, world, { intensity: 0.5, wall: 0xA9C4DC, floor: 0x6E8A55 });
    world.add(new T.HemisphereLight(0xf4faff, 0x7d9a5c, 0.9));
    const sun = new T.DirectionalLight(0xfff0d2, 2.05);
    sun.position.set(-5.5, 13, 6.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025;
    const sc = Math.max(cols, rows) * 0.95 + 3.5;
    Object.assign(sun.shadow.camera, { left: -sc, right: sc, top: sc, bottom: -sc, near: 2, far: 34 });
    world.add(sun);

    const disposables = [];
    const track = (obj) => { disposables.push(obj); return obj; };

    // Çimen zemin
    const grass = track(grainTexture(['#86B85A', '#A2CE72', '#6C9E44'], { seed: 9, dots: 3400, r: 1.5 }));
    grass.repeat.set(14, 14);
    const lawn = new T.Mesh(track(new T.PlaneGeometry(60, 60)), track(new T.MeshStandardMaterial({ map: grass, roughness: 1, envMapIntensity: 0.3 })));
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.y = -0.1;
    lawn.receiveShadow = true;
    world.add(lawn);

    // Çevre yolu plakası
    const roadW = cols + roadPadX * 2 + 1.1;
    const roadH = rows + 2.6;
    const roadGeo = track(new T.ExtrudeGeometry(roundedRectShape(roadW, roadH, 0.65), { depth: 0.16, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 10 }));
    roadGeo.rotateX(Math.PI / 2);
    const tar = track(grainTexture(['#4A5360', '#6A7482', '#38404B'], { seed: 21, dots: 5200, r: 0.9 }));
    tar.repeat.set(0.32, 0.32);
    const roadMat = track(new T.MeshStandardMaterial({ map: tar, roughness: 0.92 }));
    const roadMesh = new T.Mesh(roadGeo, roadMat);
    roadMesh.position.set(0, 0.02, lotTopZ + rows / 2);
    roadMesh.receiveShadow = true;
    world.add(roadMesh);

    // Otopark ızgarası (çevre yolunun üst yüzeyi y=0.06 olduğundan y=0.075'te net görünür)
    const lotTex = track(makeLotTexture(cols, rows));
    const lotMesh = new T.Mesh(
        track(new T.PlaneGeometry(cols, rows)),
        track(new T.MeshStandardMaterial({ map: lotTex, roughness: 0.9 }))
    );
    lotMesh.rotation.x = -Math.PI / 2;
    lotMesh.position.set(0, 0.075, lotTopZ + rows / 2);
    lotMesh.receiveShadow = true;
    world.add(lotMesh);

    // Kaldırım ve durak platformu (üst yüzey y = 0.14 + bevel 0.04 = 0.18)
    const deckW = Math.max(roadW, maxStopCount * 1.28 + 0.7);
    const curbGeo = track(new T.ExtrudeGeometry(roundedRectShape(deckW, 3.05, 0.42), { depth: 0.22, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 8 }));
    curbGeo.rotateX(Math.PI / 2);
    const stone = track(grainTexture(['#E4DAC4', '#F6EEDC', '#CBBFA6'], { seed: 33, dots: 2200 }));
    stone.repeat.set(0.5, 0.5);
    const curbMat = track(new T.MeshStandardMaterial({ map: stone, roughness: 0.85 }));
    const curbMesh = new T.Mesh(curbGeo, curbMat);
    curbMesh.position.set(0, 0.14, (stopZ + queueZ) / 2 - 0.15);
    curbMesh.receiveShadow = true;
    curbMesh.castShadow = true;
    world.add(curbMesh);

    // Durak cepleri (platformun üstünde belirgin koyu asfalt cep + sarı şeritler)
    const bayMatOpen = track(new T.MeshStandardMaterial({ color: 0x48525F, roughness: 0.88 }));
    const bayBorderMat = track(new T.MeshStandardMaterial({ color: 0xF5CB4C, roughness: 0.45 }));
    const bayPadGeo = track(new T.BoxGeometry(1.04, 0.04, 1.76));
    const bayStripeGeo = track(new T.BoxGeometry(1.08, 0.045, 0.09));
    const poleGeo = track(new T.CylinderGeometry(0.03, 0.03, 0.65, 10));
    const signGeo = track(new T.BoxGeometry(0.28, 0.22, 0.06));
    const poleMat = track(new T.MeshStandardMaterial({ color: 0xC2CBD4, roughness: 0.25, metalness: 0.9 }));
    const signMat = track(new T.MeshStandardMaterial({ color: 0x2F86EE, roughness: 0.35 }));

    const stopBays = [];
    let currentStopsCount = initialState.stops.length;

    const stopPos = (idx, total) => {
        const span = Math.min(1.32, (deckW - 0.8) / Math.max(total, 4));
        const x = (idx - (total - 1) / 2) * span;
        return { x, z: stopZ };
    };

    for (let i = 0; i < maxStopCount; i++) {
        const g = new T.Group();
        const pad = new T.Mesh(bayPadGeo, bayMatOpen);
        pad.position.y = 0.185;
        pad.receiveShadow = true;
        const stripeTop = new T.Mesh(bayStripeGeo, bayBorderMat);
        stripeTop.position.set(0, 0.195, -0.88);
        const stripeBot = new T.Mesh(bayStripeGeo, bayBorderMat);
        stripeBot.position.set(0, 0.195, 0.88);
        const pole = new T.Mesh(poleGeo, poleMat);
        pole.position.set(0.46, 0.48, -0.94);
        pole.castShadow = true;
        const sign = new T.Mesh(signGeo, signMat);
        sign.position.set(0.46, 0.76, -0.94);
        g.add(pad, stripeTop, stripeBot, pole, sign);
        world.add(g);
        stopBays.push(g);
    }

    const layoutStopBays = (total) => {
        currentStopsCount = total;
        for (let i = 0; i < maxStopCount; i++) {
            const g = stopBays[i];
            g.visible = i < total;
            if (g.visible) {
                const p = stopPos(i, total);
                g.position.set(p.x, 0, p.z);
            }
        }
    };
    layoutStopBays(initialState.stops.length);

    // Kuyruk yolu şeridi (üst kaldırımda, y=0.18 üstü)
    const queuePathMat = track(new T.MeshStandardMaterial({ color: 0xD2C7B2, roughness: 0.76 }));
    const queuePath = new T.Mesh(track(new T.BoxGeometry(deckW - 0.9, 0.03, 0.56)), queuePathMat);
    queuePath.position.set(0, 0.188, queueZ);
    queuePath.receiveShadow = true;
    world.add(queuePath);

    // Biniş kapısı çizgisi (sıranın en önündeki yolcunun yeri)
    const frontMarkerMat = track(new T.MeshStandardMaterial({ color: 0xFFC414, roughness: 0.45 }));
    const frontMarker = new T.Mesh(track(new T.RingGeometry(0.20, 0.28, 24)), frontMarkerMat);
    frontMarker.rotation.x = -Math.PI / 2;
    frontMarker.position.set(-deckW / 2 + 1.0, 0.208, queueZ);
    world.add(frontMarker);

    world.add(buildTown());

    // ---------- Paylaşılan Otobüs Parçaları ----------
    const glassMat = track(new T.MeshStandardMaterial({ color: 0x22384E, roughness: 0.08, metalness: 0.55, envMapIntensity: 1.6 }));
    const partMat = track(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
    const blobMat = track(blobMaterial(0.42)), blobGeo = track(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    track(blobMat.map);
    const hintRingMat = track(new T.MeshBasicMaterial({ color: 0xFFE04D, transparent: true, opacity: 0.88 }));

    const bodyGeos = {};
    const makeBodyGeo = (len) => {
        if (bodyGeos[len]) return bodyGeos[len];
        const l = len - 0.18;
        const w = 0.78;
        const g = track(new T.ExtrudeGeometry(roundedRectShape(w, l, 0.16), { depth: 0.52, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 5, curveSegments: 10 }));
        g.rotateX(Math.PI / 2);
        bodyGeos[len] = g;
        return g;
    };

    const busColorMats = COLORS.map(hex => track(new T.MeshPhysicalMaterial({ color: hex, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12 })));
    const hiddenMat = track(new T.MeshStandardMaterial({ color: HIDDEN_COLOR, roughness: 0.58, metalness: 0.05 }));

    // Cam dışındaki bütün küçük parçalar boy başına tek geometridir: otobüs 20 yerine 5 çizimle biter
    const glassGeos = {}, partGeos = {};
    const makeParts = (len) => {
        if (partGeos[len]) return;
        const l = len - 0.18, cube = new T.BoxGeometry(1, 1, 1), tire = new T.CylinderGeometry(0.15, 0.15, 0.13, 18).rotateZ(Math.PI / 2), rim = new T.CylinderGeometry(0.08, 0.08, 0.14, 14).rotateZ(Math.PI / 2), glass = new Kit(), k = new Kit();
        glass.add(cube, 0xffffff, 0, 0.53, -l / 2 - 0.03, { s: [0.74, 0.26, 0.12] }).add(cube, 0xffffff, 0, 0.55, l / 2 + 0.03, { s: [0.62, 0.18, 0.12] }).add(cube, 0xffffff, 0, 0.55, 0.03, { s: [0.935, 0.21, l - 0.3] });
        for (const [z, side] of [[-l / 2 - 0.05, -1], [l / 2 + 0.05, 1]]) {
            k.add(cube, 0xDCE3EA, 0, 0.21, z, { s: [0.86, 0.12, 0.1] });
            for (const x of [-0.27, 0.27]) k.add(cube, side < 0 ? 0xFFF6C8 : 0xFF2F42, x, 0.35, z + side * 0.015, { s: [0.17, 0.11, 0.05] });
        }
        // Camların arasındaki direkler ve yan şerit
        const windows = Math.max(2, Math.round(l / 0.5));
        for (let i = 0; i <= windows; i++) k.add(cube, 0xF2F5F8, 0, 0.55, 0.03 - (l - 0.3) / 2 + (l - 0.3) * i / windows, { s: [0.945, 0.22, 0.045] });
        k.add(cube, 0xF7F4EA, 0, 0.36, 0, { s: [0.932, 0.045, l - 0.24] });
        for (const x of [-0.5, 0.5]) k.add(cube, 0x2A3440, x, 0.58, -l / 2 + 0.06, { s: [0.09, 0.15, 0.05] });
        for (const z of len >= 4 ? [-l * 0.34, 0, l * 0.34] : [-l * 0.3, l * 0.3]) for (const x of [-0.42, 0.42]) k.add(tire, 0x23272E, x, 0.16, z).add(rim, 0xE6ECF2, x, 0.16, z);
        glassGeos[len] = track(glass.build()); partGeos[len] = track(k.build());
        cube.dispose(); tire.dispose(); rim.dispose();
    };
    function buildBusVisual(bus) {
        const group = new T.Group();
        const l = bus.len - 0.18;
        makeParts(bus.len);
        const body = new T.Mesh(makeBodyGeo(bus.len), busColorMats[bus.color]);
        body.position.y = 0.72;
        const parts = new T.Mesh(partGeos[bus.len], partMat), glass = new T.Mesh(glassGeos[bus.len], glassMat), blob = new T.Mesh(blobGeo, blobMat);
        body.castShadow = body.receiveShadow = parts.castShadow = true;
        blob.scale.set(1.3, 1, bus.len + 0.34);
        blob.position.y = 0.085;
        group.add(blob, body, parts, glass);

        // Tavan levhası (ok + işaret / ? / koltuk noktaları)
        const roofMat = track(new T.MeshStandardMaterial({ map: null, roughness: 0.62, envMapIntensity: 0.55 }));
        const roof = new T.Mesh(track(new T.PlaneGeometry(0.68, Math.max(1.22, l - 0.18))), roofMat);
        roof.rotation.x = -Math.PI / 2;
        roof.position.y = 0.805;
        group.add(roof);

        // İpucu parlama halkası (otopark ızgarası y=0.075 üstünde belirgin görünür)
        const hintRing = new T.Mesh(track(new T.RingGeometry(0.56, 0.78, 32)), hintRingMat);
        hintRing.rotation.x = -Math.PI / 2;
        hintRing.scale.set(1.04, l / 1.12, 1);
        hintRing.position.y = 0.11;
        hintRing.visible = false;
        group.add(hintRing);

        world.add(group);
        return {
            id: bus.id,
            bus,
            group,
            body,
            roof,
            roofMat,
            hintRing,
            roofKey: '',
            mode: 'lot',    // 'lot' | 'drive' | 'stop' | 'depart' | 'gone'
            stopIdx: -1,
            filled: 0,
            anim: null,
            revealPop: 0,
            hopT: 0
        };
    }

    const roofCache = new Map();
    function applyRoof(v, { hidden, mode, filled = 0 }) {
        const key = `${v.bus.color}|${v.bus.len}|${hidden ? v.bus.dir : 0}|${mode}|${v.bus.cap}|${filled}`;
        if (v.roofKey === key) return;
        v.roofKey = key;
        v.body.material = hidden ? hiddenMat : busColorMats[v.bus.color];
        let tex = roofCache.get(key);
        if (!tex) {
            tex = track(makeRoofTexture({ color: COLORS[v.bus.color], mark: MARKS[v.bus.color], hidden, dir: v.bus.dir, mode, cap: v.bus.cap, filled, len: v.bus.len }));
            roofCache.set(key, tex);
        }
        v.roofMat.map = tex;
        v.roofMat.needsUpdate = true;
    }

    const busVisuals = initialState.buses.map(buildBusVisual);

    // ---------- InstancedMesh Yolcular ----------
    const paxBodyGeo = track(new T.CapsuleGeometry(0.145, 0.22, 5, 10));
    const paxHeadGeo = track(new T.SphereGeometry(0.14, 10, 8));
    const paxHairGeo = track(new T.SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.35));
    const paxArmGeo = track(new T.CapsuleGeometry(0.042, 0.14, 4, 6));
    const paxBadgeGeo = track(new T.PlaneGeometry(0.30, 0.30));

    const paxBodyMat = track(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 }));
    const paxHeadMat = track(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    const paxArmMat = track(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 }));

    const bodyInst = new T.InstancedMesh(paxBodyGeo, paxBodyMat, MAX_PAX_INST);
    const headInst = new T.InstancedMesh(paxHeadGeo, paxHeadMat, MAX_PAX_INST);
    const hairInst = new T.InstancedMesh(paxHairGeo, paxHeadMat, MAX_PAX_INST);
    const armLInst = new T.InstancedMesh(paxArmGeo, paxArmMat, MAX_PAX_INST);
    const armRInst = new T.InstancedMesh(paxArmGeo, paxArmMat, MAX_PAX_INST);
    [bodyInst, headInst, hairInst, armLInst, armRInst].forEach(m => {
        m.castShadow = true;
        m.frustumCulled = false;
        world.add(m);
    });

    // Renk başına baş üstü işaret diski (renk körlüğü erişilebilirliği)
    const badgeInsts = COLORS.map((hex, ci) => {
        const tex = track(makeMarkDiscTexture(hex, MARKS[ci]));
        const mat = track(new T.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.2 }));
        const inst = new T.InstancedMesh(paxBadgeGeo, mat, MAX_PAX_INST);
        inst.frustumCulled = false;
        world.add(inst);
        return inst;
    });

    const dummy = new T.Object3D();
    const colorObjs = COLORS.map(hex => new T.Color(hex));
    const hairObjs = ['#3B2A20', '#1F1B1A', '#7A4A24', '#C98F3E', '#5A3A2A'].map(hex => new T.Color(hex));
    const skinObjs = SKIN_TONES.map(hex => new T.Color(hex));

    const queueSlotPos = (slot) => {
        const startX = -deckW / 2 + 1.0;
        const step = Math.min(0.62, (deckW - 1.9) / Math.max(1, MAX_VISIBLE_QUEUE - 1));
        return { x: startX + slot * step, z: queueZ };
    };

    // ---------- Durum ve Animasyonlar ----------
    let currentState = initialState;
    let hintBusId = -1;
    let walkers = [];      // { color, startX, startZ, endX, endZ, startAt, dur, busId, seat, done, skin, onArrive }
    let queueShiftAt = 0;  // yeni kuyruk kayması zamanı
    let idleUntil = 0;     // kısa kıpırdama süresi bitince çizim durur
    let awake = false, dead = false, frame = 0, lastNow = 0;

    /** Meydan: dükkânlar, ağaçlar, durak camı, yol çizgileri. Hepsi tek geometridir. */
    function buildTown() {
        const cube = new T.BoxGeometry(1, 1, 1), stick = new T.CylinderGeometry(1, 1, 1, 8), crown = flat(new T.IcosahedronGeometry(1, 1)), pine = flat(new T.ConeGeometry(1, 1, 8)), k = new Kit(), rnd = seeded(41 + cols * rows), town = new T.Group();
        const tree = (x, z, s) => { k.add(stick, 0x7A5232, x, 0.25 * s, z, { s: [0.07 * s, 0.6 * s, 0.07 * s] }); if (rnd() < 0.4) for (const [y, w] of [[0.7, 0.46], [1.02, 0.36], [1.32, 0.24]]) k.add(pine, 0x3E8A4C, x, y * s, z, { s: [w * s, 0.5 * s, w * s], r: [0, rnd() * 6, 0] }); else { k.add(crown, 0x58A049, x, 0.86 * s, z, { s: [0.44 * s, 0.42 * s, 0.44 * s], r: [0, rnd() * 6, 0] }); k.add(crown, 0x6DB557, x + 0.16 * s, 1.12 * s, z - 0.06, { s: 0.28 * s, r: [0, rnd() * 6, 0] }); } };
        // Dükkânlar: renkli cephe, tente, vitrin
        const WALLS = [0xF4C9A0, 0xBFD9E8, 0xF3E2A6, 0xE9B4A6, 0xC9DDB4, 0xD9C6E6], AWNINGS = [0xD9533B, 0x2F86C8, 0x3E9B62, 0xE0A020, 0x8A5BC0];
        const zTown = queueZ - 2.75;
        let x = -8.6;
        for (let i = 0; x < 8.6; i++) {
            const w = 1.5 + rnd() * 0.7, h = 1.35 + rnd() * 1.05, mid = x + w / 2, wall = WALLS[(i * 5 + rows) % 6], awning = AWNINGS[(i * 3 + cols) % 5];
            k.add(cube, wall, mid, h / 2 - 0.1, zTown, { s: [w - 0.06, h, 1.5] }).add(cube, 0xF7F3EA, mid, h - 0.06, zTown, { s: [w + 0.04, 0.12, 1.62] }).add(cube, 0x8E99A4, mid, h - 0.02, zTown, { s: [w - 0.2, 0.1, 1.36] });
            k.add(cube, 0x2E4A5E, mid - 0.16, 0.38, zTown + 0.76, { s: [w * 0.52, 0.5, 0.04] }).add(cube, 0x6B4630, mid + w * 0.3, 0.34, zTown + 0.76, { s: [0.3, 0.66, 0.05] });
            for (let q = 0; q < 6; q++) k.add(cube, q % 2 ? 0xFFFFFF : awning, mid - w * 0.42 + w * 0.84 * (q + 0.5) / 6, 0.78, zTown + 0.92, { s: [w * 0.84 / 6, 0.05, 0.42], r: [0.45, 0, 0] });
            if (h > 1.75) for (const q of [-0.25, 0.25]) k.add(cube, 0x3B566A, mid + w * q, 1.32, zTown + 0.76, { s: [0.3, 0.36, 0.04] }).add(cube, 0xFFFFFF, mid + w * q, 1.12, zTown + 0.79, { s: [0.38, 0.05, 0.08] });
            x += w + 0.04;
        }
        for (let q = -8; q <= 8; q += 1.5) tree(q + rnd() * 0.7, zTown - 2 - rnd() * 1.6, 1.2 + rnd() * 0.7);
        // Yan ağaçlar, alt çit ve çiçekler
        for (const side of [-1, 1]) { for (let z = queueZ - 1; z < lotBotZ + 4; z += 1.7) tree(side * (roadW / 2 + 1.15 + rnd() * 0.9), z + rnd() * 0.6, 0.8 + rnd() * 0.35); tree(side * (deckW / 2 + 0.55), queueZ - 0.7, 0.85); }
        for (let q = -roadW / 2; q <= roadW / 2; q += 0.55) k.add(crown, rnd() < 0.5 ? 0x4C9443 : 0x5DA64E, q, 0.06, roadBotZ + 1.1, { s: [0.34, 0.26, 0.28], r: [0, rnd() * 6, 0] });
        for (let i = 0; i < 70; i++) k.add(crown, [0xFFFFFF, 0xFFD84D, 0xFF8FB8][i % 3], (rnd() - 0.5) * 13, -0.05, roadBotZ + 1.7 + rnd() * 3, { s: 0.055 });
        // Durağın cam arkalığı ve bankları
        const long = deckW - 1.1;
        for (let i = 0; i <= 4; i++) k.add(stick, 0xB8C2CC, -long / 2 + long * i / 4, 0.62, queueZ - 0.52, { s: [0.03, 0.9, 0.03] });
        k.add(cube, 0x2F86C8, 0, 1.08, queueZ - 0.46, { s: [long + 0.2, 0.07, 0.34] });
        // Çevre yolunun kesik şerit çizgileri
        const dash = (x0, z0, flatWay) => k.add(cube, 0xF1EBD6, x0, 0.064, z0, { s: flatWay ? [0.34, 0.012, 0.055] : [0.055, 0.012, 0.34] });
        for (let q = -cols / 2; q <= cols / 2 + 0.01; q += 0.72) { dash(q, roadTopZ, true); dash(q, roadBotZ, true); }
        for (let q = lotTopZ; q <= lotBotZ + 0.01; q += 0.72) { dash(roadLeftX + 0.06, q, false); dash(roadRightX - 0.06, q, false); }
        const mesh = new T.Mesh(track(k.build()), track(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, envMapIntensity: 0.5 })));
        mesh.castShadow = mesh.receiveShadow = true;
        const pane = new T.Mesh(track(new T.BoxGeometry(long, 0.66, 0.03)), track(new T.MeshStandardMaterial({ color: 0xBFE4F5, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.38, envMapIntensity: 1.5 })));
        pane.position.set(0, 0.66, queueZ - 0.52);
        town.add(mesh, pane);
        [cube, stick, crown, pine].forEach(g => g.dispose());
        return town;
    }

    function buildWaypoints(bus, stopIdx, totalStops) {
        const start = busLotPos(bus, cols, lotTopZ);
        const dest = stopPos(stopIdx, totalStops);
        const pts = [{ x: start.x, z: start.z }];
        if (bus.dir === 'U') {
            pts.push({ x: start.x, z: roadTopZ });
            pts.push({ x: dest.x, z: roadTopZ });
            pts.push({ x: dest.x, z: dest.z });
        } else if (bus.dir === 'L') {
            pts.push({ x: roadLeftX, z: start.z });
            pts.push({ x: roadLeftX, z: roadTopZ });
            pts.push({ x: dest.x, z: roadTopZ });
            pts.push({ x: dest.x, z: dest.z });
        } else if (bus.dir === 'R') {
            pts.push({ x: roadRightX, z: start.z });
            pts.push({ x: roadRightX, z: roadTopZ });
            pts.push({ x: dest.x, z: roadTopZ });
            pts.push({ x: dest.x, z: dest.z });
        } else {
            // Aşağı (D): en yakın yandan çevre yolunu dolaş
            const goLeft = start.x <= 0;
            const sideX = goLeft ? roadLeftX : roadRightX;
            pts.push({ x: start.x, z: roadBotZ });
            pts.push({ x: sideX, z: roadBotZ });
            pts.push({ x: sideX, z: roadTopZ });
            pts.push({ x: dest.x, z: roadTopZ });
            pts.push({ x: dest.x, z: dest.z });
        }
        // Toplam yol uzunluklarını hesapla
        const segs = [];
        let total = 0;
        for (let i = 0; i < pts.length - 1; i++) {
            const dx = pts[i + 1].x - pts[i].x, dz = pts[i + 1].z - pts[i].z;
            const len = Math.hypot(dx, dz);
            if (len > 0.001) { segs.push({ a: pts[i], b: pts[i + 1], len, start: total }); total += len; }
        }
        return { segs, total };
    }

    function samplePath(path, dist) {
        const d = clamp(dist, 0, path.total);
        for (const s of path.segs) {
            if (d <= s.start + s.len + 1e-4) {
                const t = s.len > 0 ? clamp((d - s.start) / s.len, 0, 1) : 1;
                const x = lerp(s.a.x, s.b.x, t);
                const z = lerp(s.a.z, s.b.z, t);
                const yaw = Math.atan2(-(s.b.x - s.a.x), -(s.b.z - s.a.z));
                return { x, z, yaw };
            }
        }
        const last = path.segs.at(-1);
        return { x: last.b.x, z: last.b.z, yaw: 0 };
    }

    function stopScaleFor(len) {
        // Durak cebine sığacak ama boy farkı hâlâ okunacak ölçek
        const targetLen = 1.12 + (len - 2) * 0.24;
        return Math.min(1, targetLen / (len - 0.18));
    }

    function snapBusToState(v, st) {
        const bus = st.buses[v.id];
        v.bus = bus;
        v.anim = null;
        v.revealPop = 0;
        v.hopT = 0;
        const stopIdx = st.stops.findIndex(s => s && s.id === bus.id);
        if (!bus.out) {
            v.mode = 'lot';
            v.stopIdx = -1;
            v.filled = 0;
            const p = busLotPos(bus, cols, lotTopZ);
            v.group.visible = true;
            v.group.position.set(p.x, 0, p.z);
            v.group.rotation.set(0, dirToYaw(bus.dir), 0);
            v.group.scale.setScalar(1);
            applyRoof(v, { hidden: isBusHidden(st, bus), mode: 'lot' });
        } else if (stopIdx >= 0) {
            const slot = st.stops[stopIdx];
            v.mode = 'stop';
            v.stopIdx = stopIdx;
            v.filled = slot.filled;
            const p = stopPos(stopIdx, st.stops.length);
            v.group.visible = true;
            v.group.position.set(p.x, 0.18, p.z);
            v.group.rotation.set(0, 0, 0);
            const scZ = stopScaleFor(bus.len);
            v.group.scale.set(0.95, 0.95, scZ);
            applyRoof(v, { hidden: false, mode: 'stop', filled: slot.filled });
        } else {
            v.mode = 'gone';
            v.stopIdx = -1;
            v.group.visible = false;
        }
    }

    function syncAll(st) {
        currentState = st;
        walkers = [];
        layoutStopBays(st.stops.length);
        busVisuals.forEach(v => snapBusToState(v, st));
        idleUntil = performance.now() + (calm() ? 0 : 1200);
        wake();
    }

    function toScreen(x, y, z) {
        const box = canvas.getBoundingClientRect();
        const p = new T.Vector3(x, y, z).project(camera);
        return [box.left + (p.x + 1) / 2 * box.width, box.top + (1 - p.y) / 2 * box.height];
    }

    function updatePassengers(now) {
        let moving = false;
        const reduced = calm();
        const st = currentState;
        let idx = 0;
        const badgeCounts = new Int32Array(COLORS.length);

        const placePax = (x, y, z, yaw, colorIdx, skinIdx, swing) => {
            if (idx >= MAX_PAX_INST) return;
            // Gövde
            dummy.position.set(x, y + 0.27, z);
            dummy.rotation.set(0, yaw, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            bodyInst.setMatrixAt(idx, dummy.matrix);
            bodyInst.setColorAt(idx, colorObjs[colorIdx]);

            // Baş
            dummy.position.set(x, y + 0.56, z);
            dummy.rotation.set(0, yaw, 0);
            dummy.updateMatrix();
            headInst.setMatrixAt(idx, dummy.matrix);
            headInst.setColorAt(idx, skinObjs[skinIdx % skinObjs.length]);
            hairInst.setMatrixAt(idx, dummy.matrix);
            hairInst.setColorAt(idx, hairObjs[(skinIdx * 7 + 3) % hairObjs.length]);

            // Kollar
            const cY = Math.cos(yaw), sY = Math.sin(yaw);
            const armOff = 0.19;
            dummy.position.set(x - cY * armOff, y + 0.30, z + sY * armOff);
            dummy.rotation.set(swing, yaw, 0.18);
            dummy.updateMatrix();
            armLInst.setMatrixAt(idx, dummy.matrix);
            armLInst.setColorAt(idx, colorObjs[colorIdx]);

            dummy.position.set(x + cY * armOff, y + 0.30, z - sY * armOff);
            dummy.rotation.set(-swing, yaw, -0.18);
            dummy.updateMatrix();
            armRInst.setMatrixAt(idx, dummy.matrix);
            armRInst.setColorAt(idx, colorObjs[colorIdx]);

            // Baş üstü renk işareti diski
            const bi = badgeCounts[colorIdx]++;
            if (bi < MAX_PAX_INST) {
                dummy.position.set(x, y + 0.84, z);
                dummy.rotation.set(-Math.PI / 2, 0, 0);
                dummy.scale.set(1, 1, 1);
                dummy.updateMatrix();
                badgeInsts[colorIdx].setMatrixAt(bi, dummy.matrix);
            }
            idx++;
        };

        // 1. Kuyrukta bekleyen yolcular (ilk 14 kişi)
        const shiftProgress = reduced ? 1 : clamp((now - queueShiftAt) / 220, 0, 1);
        if (shiftProgress < 1) moving = true;
        const left = st.queue.length - st.queueIdx;
        const shown = Math.min(MAX_VISIBLE_QUEUE, left);
        for (let k = 0; k < shown; k++) {
            const qi = st.queueIdx + k;
            const col = st.queue[qi];
            const p = queueSlotPos(k);
            const prevP = queueSlotPos(k + 1);
            const x = lerp(prevP.x, p.x, easeOut(shiftProgress));
            const bob = !reduced && now < idleUntil ? Math.abs(Math.sin(now * 0.006 + k * 0.9)) * 0.045 : 0;
            const yaw = k === 0 ? 0 : -Math.PI / 2;
            placePax(x, 0.16 + bob, p.z, yaw, col, qi, 0);
        }

        // 2. Durağa yürüyüp binen yolcular
        const nextWalkers = [];
        for (const w of walkers) {
            if (now < w.startAt) {
                moving = true;
                nextWalkers.push(w);
                continue;
            }
            const t = clamp((now - w.startAt) / w.dur, 0, 1);
            if (t >= 1) {
                w.onArrive?.();
                continue;
            }
            moving = true;
            const e = easeOut(t);
            const x = lerp(w.startX, w.endX, e);
            const z = lerp(w.startZ, w.endZ, e);
            const hop = reduced ? 0 : Math.abs(Math.sin(t * Math.PI * 4)) * 0.08;
            const yaw = Math.atan2(w.endX - w.startX, w.endZ - w.startZ);
            const swing = reduced ? 0 : Math.sin(t * Math.PI * 8) * 0.55;
            placePax(x, 0.16 + hop, z, yaw, w.color, w.skin, swing);
            nextWalkers.push(w);
        }
        walkers = nextWalkers;

        bodyInst.count = headInst.count = hairInst.count = armLInst.count = armRInst.count = idx;
        bodyInst.instanceMatrix.needsUpdate = headInst.instanceMatrix.needsUpdate = hairInst.instanceMatrix.needsUpdate = true;
        if (hairInst.instanceColor) hairInst.instanceColor.needsUpdate = true;
        armLInst.instanceMatrix.needsUpdate = armRInst.instanceMatrix.needsUpdate = true;
        if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
        if (headInst.instanceColor) headInst.instanceColor.needsUpdate = true;
        if (armLInst.instanceColor) armLInst.instanceColor.needsUpdate = true;
        if (armRInst.instanceColor) armRInst.instanceColor.needsUpdate = true;
        for (let ci = 0; ci < COLORS.length; ci++) {
            badgeInsts[ci].count = badgeCounts[ci];
            badgeInsts[ci].instanceMatrix.needsUpdate = true;
        }
        return moving || (!reduced && now < idleUntil);
    }

    function updateBuses(now, dt) {
        let moving = false;
        const reduced = calm();
        for (const v of busVisuals) {
            v.hintRing.visible = v.mode === 'lot' && v.id === hintBusId;
            if (v.hintRing.visible && !reduced) {
                const p = 1 + Math.sin(now * 0.008) * 0.08;
                v.hintRing.scale.set(p, ((v.bus.len - 0.18) / 1.15) * p, 1);
                moving = true;
            }
            if (v.revealPop > 0) {
                v.revealPop = Math.max(0, v.revealPop - dt * 3.5);
                const bounce = reduced ? 1 : 1 + Math.sin(v.revealPop * Math.PI) * 0.18;
                v.group.scale.set(bounce, bounce, bounce);
                if (v.revealPop > 0) moving = true;
            }
            if (!v.anim) continue;
            const a = v.anim;
            const t = clamp((now - a.startAt) / a.dur, 0, 1);
            if (a.type === 'bump') {
                // Öndeki araca kadar gidip hafifçe çarpıp geri dönme
                const out = t < 0.48 ? easeOut(t / 0.48) : 1 - easeOut((t - 0.48) / 0.52);
                const [dc, dr] = DIRS[v.bus.dir];
                const reach = a.steps + 0.18;
                v.group.position.set(a.x + dc * reach * out, 0, a.z + dr * reach * out);
                const squash = reduced ? 1 : (t > 0.4 && t < 0.62 ? 0.92 : 1);
                v.group.scale.set(1 / squash, 1, squash);
                if (t >= 1) {
                    v.group.position.set(a.x, 0, a.z);
                    v.group.scale.setScalar(1);
                    v.anim = null;
                } else {
                    moving = true;
                }
            } else if (a.type === 'drive') {
                const speedEased = t < 0.15 ? easeOut(t / 0.15) * 0.15 : t;
                const pos = samplePath(a.path, speedEased * a.path.total);
                const springY = reduced ? 0 : (t < 0.2 ? Math.sin(t / 0.2 * Math.PI) * 0.14 : 0);
                const scZ = lerp(1, stopScaleFor(v.bus.len), clamp((t - 0.72) / 0.28, 0, 1));
                const scXY = lerp(1, 0.95, clamp((t - 0.72) / 0.28, 0, 1));
                v.group.position.set(pos.x, 0.08 * t + springY, pos.z);
                v.group.rotation.y = shortenAngle(v.group.rotation.y, pos.yaw);
                v.group.scale.set(scXY, scXY, scZ);
                if (t >= 1) {
                    const dest = stopPos(a.stopIdx, currentStopsCount);
                    v.mode = 'stop';
                    v.stopIdx = a.stopIdx;
                    v.group.position.set(dest.x, 0.18, dest.z);
                    v.group.rotation.set(0, 0, 0);
                    v.group.scale.set(0.95, 0.95, stopScaleFor(v.bus.len));
                    applyRoof(v, { hidden: false, mode: 'stop', filled: v.filled });
                    v.anim = null;
                    a.onArrive?.();
                } else {
                    moving = true;
                }
            } else if (a.type === 'depart') {
                if (now < a.startAt) {
                    moving = true;
                    continue;
                }
                const scZ = stopScaleFor(v.bus.len);
                if (t < 0.26) {
                    // Dolunca mutlu küçük zıplama
                    const h = reduced ? 0 : Math.sin((t / 0.26) * Math.PI) * 0.32;
                    const s = reduced ? 1 : 1 + Math.sin((t / 0.26) * Math.PI) * 0.14;
                    v.group.position.set(a.x, 0.18 + h, a.z);
                    v.group.scale.set(0.95 * s, 0.95 * s, scZ * s);
                } else {
                    if (!a.burstDone) {
                        a.burstDone = true;
                        onBurst?.(...toScreen(a.x, 0.6, a.z), COLORS[v.bus.color]);
                        onEvent?.('depart');
                    }
                    const u = (t - 0.26) / 0.74;
                    const dist = u * u * (deckW + 5);
                    v.group.position.set(a.x + dist, 0.18, a.z);
                    v.group.rotation.y = lerp(0, -Math.PI / 2, clamp(u * 4, 0, 1));
                    v.group.scale.set(0.95, 0.95, scZ);
                }
                if (t >= 1) {
                    v.mode = 'gone';
                    v.group.visible = false;
                    v.anim = null;
                    a.onDone?.();
                } else {
                    moving = true;
                }
            }
        }
        return moving;
    }

    function loop(now) {
        if (dead || document.hidden) { awake = false; return; }
        const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
        lastNow = now;
        const bMoving = updateBuses(now, dt);
        const pMoving = updatePassengers(now);
        renderer.render(world, camera);
        if (bMoving || pMoving) {
            frame = requestAnimationFrame(loop);
        } else {
            awake = false;
        }
    }

    function wake() {
        if (awake || dead || document.hidden) return;
        awake = true;
        lastNow = performance.now();
        frame = requestAnimationFrame(loop);
    }

    // ---------- Zemin Düzlemine İzdüşüm ile Dokunma Seçimi ----------
    const rayVec = new T.Vector3();
    function pickBusAt(clientX, clientY) {
        const box = canvas.getBoundingClientRect();
        if (!box.width || !box.height) return -1;
        const nx = (clientX - box.left) / box.width * 2 - 1;
        const ny = 1 - (clientY - box.top) / box.height * 2;
        rayVec.set(nx, ny, 0.5).unproject(camera).sub(camera.position);
        if (Math.abs(rayVec.y) < 1e-5) return -1;
        // Otobüs gövde ortası düzlemi (y = 0.36)
        const t = (0.36 - camera.position.y) / rayVec.y;
        if (t <= 0) return -1;
        const wx = camera.position.x + rayVec.x * t;
        const wz = camera.position.z + rayVec.z * t;

        // 1. Doğrudan bir otobüs karesi içindeyse onu seç; arada kaldıysa en yakın otobüsü seç
        let bestId = -1, bestDist = 0.72;
        for (const v of busVisuals) {
            if (v.mode !== 'lot') continue;
            const b = v.bus;
            for (const [c, r] of busCells(b)) {
                const cx = c - (cols - 1) / 2;
                const cz = lotTopZ + r + 0.5;
                const dx = Math.max(0, Math.abs(wx - cx) - 0.48);
                const dz = Math.max(0, Math.abs(wz - cz) - 0.48);
                const dist = Math.hypot(dx, dz);
                if (dist < bestDist) {
                    bestDist = dist;
                    bestId = b.id;
                }
            }
        }
        return bestId;
    }

    const onPointerDown = (e) => {
        if (e.button && e.button !== 0) return;
        const id = pickBusAt(e.clientX, e.clientY);
        if (id >= 0) onTapBus?.(id);
    };
    canvas.addEventListener('pointerdown', onPointerDown);

    const onVis = () => {
        if (!document.hidden && !dead) wake();
    };
    document.addEventListener('visibilitychange', onVis);

    // ---------- Kamera Yerleşimi ----------
    function resize() {
        const w = stage.clientWidth, h = stage.clientHeight;
        if (!w || !h || dead) return;
        renderer.setSize(w, h);
        camera.aspect = w / h;
        const minZ = queueZ - 0.95;
        const maxZ = roadBotZ + 0.65;
        const centerZ = (minZ + maxZ) / 2;
        const halfW = Math.max(deckW / 2, roadW / 2) + 0.35;
        const halfH = (maxZ - minZ) / 2;
        const halfFov = Math.tan(camera.fov * Math.PI / 360);
        const tilt = 0.96; // ~55 derece yukarıdan eğik sabit bakış
        const distH = (halfH * Math.sin(tilt)) / halfFov + halfH * Math.cos(tilt);
        const distW = halfW / (halfFov * camera.aspect);
        const dist = Math.max(distH, distW) * 1.07;
        camera.position.set(0, Math.sin(tilt) * dist, centerZ + Math.cos(tilt) * dist);
        camera.lookAt(0, 0.15, centerZ - 0.12);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        wake();
    }
    const watch = new ResizeObserver(resize);
    watch.observe(stage);
    resize();
    syncAll(initialState);

    // ---------- Dış Arayüz ----------
    return {
        canvas,
        sync: syncAll,
        setHint(busId) {
            hintBusId = busId;
            wake();
        },
        addExtraBay(newTotal) {
            layoutStopBays(newTotal);
            // Mevcut duraktaki otobüsleri yeni dizilime kaydır
            busVisuals.forEach(v => {
                if (v.mode === 'stop' && v.stopIdx >= 0) {
                    const p = stopPos(v.stopIdx, newTotal);
                    v.group.position.set(p.x, 0.18, p.z);
                }
            });
            wake();
        },
        animateBump(busId, steps) {
            const v = busVisuals[busId];
            if (!v || v.mode !== 'lot') return;
            const p = busLotPos(v.bus, cols, lotTopZ);
            v.anim = { type: 'bump', startAt: performance.now(), dur: calm() ? 140 : 280 + steps * 22, x: p.x, z: p.z, steps };
            wake();
        },
        animateMove(nextState, { bus, stopIdx, boarded, departed, revealed }, onComplete) {
            currentState = nextState;
            layoutStopBays(nextState.stops.length);
            const v = busVisuals[bus.id];
            const now = performance.now();
            const reduced = calm();
            const path = buildWaypoints(bus, stopIdx, nextState.stops.length);
            const driveDur = reduced ? 170 : clamp(260 + path.total * 34, 320, 620);

            // Yeni açılan gizli otobüsleri hemen canlandır
            for (const rid of revealed || []) {
                const rv = busVisuals[rid];
                if (rv && rv.mode === 'lot') {
                    rv.bus = nextState.buses[rid];
                    applyRoof(rv, { hidden: false, mode: 'lot' });
                    rv.revealPop = 1;
                }
            }

            v.bus = nextState.buses[bus.id];
            v.mode = 'drive';
            v.stopIdx = stopIdx;
            v.filled = 0;
            applyRoof(v, { hidden: false, mode: 'lot' });

            const scheduleBoardAndDepart = () => {
                onEvent?.('door');
                const t0 = performance.now();
                const stepGap = reduced ? 40 : 95;
                const walkDur = reduced ? 110 : 240;
                const frontP = queueSlotPos(0);
                const lastArrivalByBus = new Map();

                (boarded || []).forEach((ev, idx) => {
                    const dest = stopPos(ev.stopIdx, nextState.stops.length);
                    const startAt = t0 + idx * stepGap;
                    const endAt = startAt + walkDur;
                    lastArrivalByBus.set(ev.busId, endAt);
                    walkers.push({
                        color: ev.color,
                        startX: frontP.x,
                        startZ: frontP.z,
                        endX: dest.x,
                        endZ: dest.z - 0.55,
                        startAt,
                        dur: walkDur,
                        skin: ev.passengerIdx,
                        onArrive: () => {
                            const bv = busVisuals[ev.busId];
                            if (bv) {
                                bv.filled = ev.seat;
                                applyRoof(bv, { hidden: false, mode: 'stop', filled: ev.seat });
                            }
                            onEvent?.('board', ev.seat);
                        }
                    });
                });

                if (boarded?.length) {
                    queueShiftAt = t0;
                    idleUntil = t0 + boarded.length * stepGap + 1100;
                }

                let maxDone = t0 + (boarded?.length || 0) * stepGap + walkDur;
                for (const dep of departed || []) {
                    const dv = busVisuals[dep.busId];
                    if (!dv) continue;
                    const dp = stopPos(dep.stopIdx, nextState.stops.length);
                    const startAt = (lastArrivalByBus.get(dep.busId) || t0) + (reduced ? 30 : 80);
                    const depDur = reduced ? 220 : 540;
                    maxDone = Math.max(maxDone, startAt + depDur);
                    dv.mode = 'depart';
                    dv.anim = { type: 'depart', startAt, dur: depDur, x: dp.x, z: dp.z, burstDone: false };
                }

                if (onComplete) {
                    const waitMs = Math.max(40, maxDone - performance.now() + 40);
                    setTimeout(() => { if (!dead) onComplete(); }, waitMs);
                }
                wake();
            };

            v.anim = { type: 'drive', startAt: now, dur: driveDur, path, stopIdx, onArrive: scheduleBoardAndDepart };
            wake();
        },
        stop() {
            dead = true;
            awake = false;
            cancelAnimationFrame(frame);
            watch.disconnect();
            document.removeEventListener('visibilitychange', onVis);
            canvas.removeEventListener('pointerdown', onPointerDown);
            for (const d of disposables) d?.dispose?.();
            world.traverse(o => {
                o.geometry?.dispose?.();
                if (o.material) {
                    const mats = Array.isArray(o.material) ? o.material : [o.material];
                    mats.forEach(m => { m.map?.dispose?.(); m.dispose?.(); });
                }
            });
            renderer.dispose();
            renderer.forceContextLoss();
            canvas.remove();
        }
    };
}
