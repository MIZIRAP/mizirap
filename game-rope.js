// İp Çözme: çubuğa bağlı, birbirine dolanmış ipleri alt uçlarını taşıyarak ayırma. Mantık ve çözüm rope-braid.js, görünen fizik rope-sim.js,
// bölümler rope-levels.js, sahne three.js (assets/vendor/three-lite.js).
import * as T from "./assets/vendor/three-lite.js";
import { collectAll, emptySlots, findPath, freeRopes, isDone, liveOf, moveEnd, removeRopes } from "./rope-braid.js";
import { END_Y, LIFT_Z, NODES, RADIUS, REST_Z, RopeSim, TOP_Y, slotX } from "./rope-sim.js";
import { ROPE_LEVELS } from "./rope-levels.js";
import { burst } from "./game-fx.js";
import { studio, woodTexture } from "./game-light.js";
import { fx } from "./game-sound.js";

const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const COLORS = ['#2F86EE', '#FF7A1F', '#1FB57F', '#FFC414', '#FF6FB0', '#8453F0', '#F0383F', '#12B5C9'];
const NAMES = ['mavi', 'turuncu', 'yeşil', 'sarı', 'pembe', 'mor', 'kırmızı', 'turkuaz'];
const MARKS = ['●', '▲', '■', '◆', '✚', '◐', '✖', '★'];
const TIP = 'İpin alt ucunu boş yere taşı; uç öbür iplerin önünden geçer. Hiçbir ipe dolanmayan ip kendiliğinden toplanır.';
const RINGS = (NODES - 1) * 2 + 1, SIDES = 12;
const UNDO_LIMIT = 60, GRAB_PX = 44, DROP_PX = 80, COLLECT_MS = 720, VERSION = 2;
const upper = (text) => text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1);
const breathe = () => new Promise(r => setTimeout(r));
const pairs = (text) => (text.match(/../g) || []).map(p => [Number(p[0]), Number(p[1])]);

/** Bölüm: { slots, word, places, path }. Liste bitince bölümler sağ-sol çevrilmiş olarak sürer. */
function readLevel(tier, section) {
    const list = ROPE_LEVELS[tier], n = (section - 1) % (list.length * 2), flip = n >= list.length;
    const [first, mix, best] = list[n % list.length].split('|');
    const places = first.length + 1, count = first.length;
    const id = (k) => flip ? count - 1 - k : k, at = (p) => flip ? places - 1 - p : p;
    const slots = [];
    [...first].forEach((p, k) => { slots[id(k)] = at(Number(p)); });
    let state = { slots, word: [] };
    pairs(mix).forEach(([k, p]) => { state = moveEnd(state, id(k), at(p)); });
    return { ...state, places, path: pairs(best).map(([k, p]) => [id(k), at(p)]) };
}
/** Bölümün ip renkleri numaraya göre döner ki her bölüm aynı görünmesin */
const paletteOf = (section, count) => Array.from({ length: count }, (_, k) => (k * 3 + section * 5) % 8);

export function mount(root, { spec, state: saved, section, hint: hintCtl, onChange, onEnd }) {
    let stopped = false, scene = null, timer = null;
    root.innerHTML = `
        <div class="rp-stage"></div>
        <p class="gm-tip mzr-note" aria-live="polite"></p>
        <div class="gm-tools">
            <button type="button" data-key="undo">${icon('undo')}Geri al</button>
            <button type="button" data-key="restart">${icon('refresh')}Başa sar</button>
            <button type="button" data-key="hint" aria-label="${hintCtl?.aria || 'İpucu'}">${hintCtl ? hintCtl.label : `${icon('lightbulb')}İpucu`}</button>
        </div>`;
    const stage = root.querySelector('.rp-stage'), tip = root.querySelector('.gm-tip');
    const tool = (key) => root.querySelector(`[data-key="${key}"]`);
    // Önceki düzende (oval tahta) yarım kalan bölüm yenisiyle açılır
    const begun = saved?.v === VERSION ? saved : null;
    const at = begun?.section || section, level = readLevel(spec.tier, at), par = level.path.length;
    // path: her durumda çözüme götüren taşımalar; best: hâlâ en iyi çözümün üstünde mi
    const state = begun || { v: VERSION, section: at, slots: level.slots, word: level.word, path: level.path, best: true, moves: 0, hints: 0 };
    const colorOf = paletteOf(at, level.slots.length), nameOf = (id) => NAMES[colorOf[id]];

    const play = () => {
        const places = level.places;
        let sim = new RopeSim(state, places);
        let picked = null, queued = null, waiting = 0, busy = false, over = false, message = '', run = 0;
        const history = [];
        scene = createScene(stage, places, colorOf);
        const now = () => ({ slots: state.slots, word: state.word });
        const save = () => onChange(state, `${state.section}. bölüm · ${state.moves} / ${par} hamle`);
        const paint = () => {
            tip.textContent = message || TIP;
            tool('undo').disabled = !history.length || over;
            tool('restart').disabled = (!history.length && !state.moves) || over;
            tool('hint').disabled = over || busy;
            scene.showFree(picked && !busy ? emptySlots(state, places) : []);
        };
        const wake = () => scene.wake();
        // Uç yerine oturunca, dolanmayan ipler toplanır
        const check = () => {
            const loose = freeRopes(now());
            if (loose.length) {
                Object.assign(state, removeRopes(now(), loose));
                loose.forEach((id, k) => {
                    sim.ropes[id].gone = true;
                    scene.collect(id, k * 120, (x, y) => burst({ animate: true, getBoundingClientRect: () => ({ left: x, top: y, width: 0, height: 0 }) }, [COLORS[colorOf[id]], '#fff', '#FFD23F'], 16, 90));
                });
                loose.forEach((_, k) => fx('free', 0, k * 120));
                fx('plug');
                const left = liveOf(state.slots).length;
                message = left ? `${upper(loose.map(nameOf).join(', '))} ip kurtuldu. ${left} ip kaldı.` : 'Bütün ipler çözüldü!';
                waiting = 1;
            } else {
                busy = false;
                // Hızlı çekişte bir ip ötekinin içinden kaydıysa ipler doğru dolanmayla yeniden dizilir
                if (!sim.matches(state.word)) sim.lay(state);
            }
            if (isDone(state) && !over) {
                over = true;
                const stars = state.hints > 1 || state.moves > par * 2 ? 1 : state.hints || state.moves > par + 2 ? 2 : 3;
                state.pendingEnd = { won: true, record: state.section, stars };
                save();
                timer = setTimeout(() => onEnd({ won: true, record: state.section, title: `${state.section}. bölüm bitti`, stars, text: `${state.moves} hamlede çözdün, en iyisi ${par}.${stars === 2 && !state.hints ? ' 3 yıldız için en çok ' + (par + 2) + ' hamle.' : ''}` }), 1400);
            } else {
                save();
            }
            paint();
        };
        scene.onStep = () => {
            sim.tick();
            if (sim.moving) return true;
            if (queued !== null) { const next = queued; queued = null; pick(next); return true; }
            if (waiting) {
                waiting++;
                if (waiting > 70 || (waiting > 12 && sim.speed() < 0.006)) { waiting = 0; check(); }
                return true;
            }
            return sim.speed() > 0.0012;
        };
        scene.ropes = () => sim.ropes;

        const pick = (id) => { fx('pick'); picked = id; sim.hold(sim.ropes[id]); message = `${upper(nameOf(id))} ip seçildi. Boş yere götür.`; paint(); wake(); };
        const putBack = () => { fx('drop'); sim.drop(sim.ropes[picked], state.slots[picked]); picked = null; message = ''; paint(); wake(); };
        const place = (id, to) => {
            const from = state.slots[id];
            history.push({ slots: state.slots, word: state.word, path: state.path, best: state.best, moves: state.moves });
            if (history.length > UNDO_LIMIT) history.shift();
            const [first] = state.path;
            // Bilinen çözümün adımıysa o düşer, değilse geri dönüşü başa eklenir: path hep çözüme götürür
            if (first && first[0] === id && first[1] === to) state.path = state.path.slice(1);
            else { state.path = [[id, from], ...state.path]; state.best = false; }
            Object.assign(state, moveEnd(now(), id, to));
            state.moves++;
            sim.drop(sim.ropes[id], to);
            picked = null;
            busy = true;
            waiting = 1;
            message = '';
            fx('plug', 0, 140);
            save();
            paint();
            wake();
        };
        const load = (back) => {
            run++;
            Object.assign(state, back);
            sim = new RopeSim(state, places);
            picked = queued = null;
            waiting = 0;
            busy = false;
            scene.reset();
            save();
            paint();
            wake();
        };
        const nextOnPath = () => {
            let path = state.path;
            while (path.length && (state.slots[path[0][0]] < 0 || state.slots[path[0][0]] === path[0][1] || state.slots.includes(path[0][1]))) path = path.slice(1);
            return path;
        };
        const hint = async () => {
            if (busy || over) return;
            if (hintCtl) {
                const chk = hintCtl.check();
                if (!chk.ok) { message = chk.message; paint(); return; }
            }
            if (picked !== null) { sim.drop(sim.ropes[picked], state.slots[picked]); picked = null; }
            busy = true;
            message = 'En kısa yol aranıyor…';
            paint();
            const mine = ++run;
            const found = state.best ? null : await findPath(now(), places, { width: 40, rest: breathe });
            if (stopped || over || mine !== run) return;
            if (found?.length && found.length <= state.path.length) {
                state.path = found;
                state.best = true;
            } else {
                state.path = nextOnPath();
            }
            if (!state.path.length) { busy = false; message = 'Buradan yol bulamadım. Birkaç hamle geri al ya da başa sar.'; paint(); return; }
            if (hintCtl) {
                const paid = hintCtl.charge();
                if (!paid.ok) { busy = false; message = paid.message; paint(); return; }
            }
            state.hints++;
            const [id, to] = state.path[0];
            // Önce uç öne çıksın, oyuncu hangisinin taşındığını görsün
            sim.hold(sim.ropes[id]);
            wake();
            timer = setTimeout(() => { place(id, to); message = `${upper(nameOf(id))} ipin ucu taşındı.`; paint(); }, 480);
        };

        // ---------- Dokunma ----------
        let press = null;
        const canvas = scene.canvas;
        const nearestPlug = (e) => scene.nearest(e, liveOf(state.slots).map(id => ({ id, slot: state.slots[id], z: REST_Z })), GRAB_PX);
        const nearestPlace = (e, reach) => scene.nearest(e, emptySlots(state, places).map(slot => ({ slot, z: 0.3 })), reach);
        canvas.onpointerdown = (e) => {
            if (busy || over || e.button || (sim.moving && !sim.moving.held)) return;
            const plug = nearestPlug(e), hole = picked !== null ? nearestPlace(e, GRAB_PX) : null;
            if (picked !== null) {
                if (hole && (!plug || hole.far <= plug.far)) return place(picked, hole.slot);
                if (plug && plug.id !== picked) queued = plug.id;
                return putBack();
            }
            if (!plug) return;
            pick(plug.id);
            press = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: false };
            canvas.setPointerCapture(e.pointerId);
        };
        canvas.onpointermove = (e) => {
            if (!press || e.pointerId !== press.id || picked === null) return;
            if (!press.drag && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 9) return;
            press.drag = true;
            if (sim.moving) sim.moving.target = scene.onPlane(e);
            wake();
        };
        canvas.onpointerup = canvas.onpointercancel = (e) => {
            if (!press || e.pointerId !== press.id) return;
            const { drag } = press;
            press = null;
            if (!drag || picked === null) return;           // yalnızca dokundu: uç havada bekler
            const hole = e.type === 'pointerup' && nearestPlace(e, DROP_PX);
            if (hole) place(picked, hole.slot); else putBack();
        };
        root.onclick = (e) => {
            const key = e.target.closest('[data-key]')?.dataset.key;
            if (!key || over) return;
            if (key === 'hint') return hint();
            clearTimeout(timer);
            message = '';
            if (key === 'undo' && history.length) load(history.pop());
            else if (key === 'restart' && (history.length || state.moves)) { history.length = 0; load({ slots: level.slots, word: level.word, path: level.path, best: true, moves: 0 }); }
        };
        // Toplama sürerken çıkılmış olabilir
        Object.assign(state, collectAll(now()));
        sim = new RopeSim(state, places);
        save();
        busy = isDone(state);
        waiting = busy ? 1 : 0;
        paint();
        wake();
    };

    // Dosya iner inmez değil, ekran çizildikten sonra: sahnenin ölçüsü belli olsun
    requestAnimationFrame(() => {
        if (stopped) return;
        try { play(); } catch (err) {
            console.error('İp Çözme açılamadı:', err);
            stage.innerHTML = '<div class="gm-wait"><p class="mzr-text">Üç boyutlu sahne açılamadı. Uygulamayı kapatıp yeniden aç, olmazsa tarayıcını güncelle.</p></div>';
        }
    });
    return { stop: () => { stopped = true; clearTimeout(timer); scene?.stop(); } };
}

// ---------- Üç boyutlu sahne ----------
// Örgü ip: iki sütun hâlinde birbirine yaslanan eğik tutamlar. Aynı çizim hem renk hem kabartma olarak kullanılır.
function braidTexture(bump) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = bump ? '#000' : '#a6a6a6';
    g.fillRect(0, 0, 128, 128);
    for (let col = 0; col < 2; col++) for (let k = -1; k < 4; k++) {
        g.save();
        g.translate(k * 42.67 + 21 + (col ? 21.3 : 0), col * 64 + 32);
        g.rotate(col ? -0.62 : 0.62);
        const light = g.createLinearGradient(-19, 0, 19, 0);
        (bump ? [[0, '#222'], [0.5, '#fff'], [1, '#222']] : [[0, '#8f8f8f'], [0.2, '#d8d8d8'], [0.5, '#fff'], [0.8, '#d8d8d8'], [1, '#8f8f8f']]).forEach(([o, col2]) => light.addColorStop(o, col2));
        g.fillStyle = light;
        g.beginPath();
        g.ellipse(0, 0, 18, 45, 0, 0, Math.PI * 2);
        g.fill();
        // Lif çizgileri
        g.strokeStyle = bump ? 'rgba(0,0,0,.28)' : 'rgba(0,0,0,.13)'; g.lineWidth = 1.1;
        for (const f of [-11, -6, -1, 4, 9]) { g.beginPath(); g.moveTo(f * 0.6, -40); g.quadraticCurveTo(f * 1.7, 0, f * 0.6, 40); g.stroke(); }
        g.restore();
    }
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (!bump) t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}
function markTexture(mark, color) {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, 96, 96);
    g.fillStyle = 'rgba(255,255,255,.95)'; g.font = '700 56px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`${mark}\uFE0E`, 48, 51);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    return t;
}

function createScene(stage, places, colorOf) {
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    const canvas = renderer.domElement;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Dolanmış renkli ipler');
    stage.appendChild(canvas);

    const world = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 0.1, 80);
    studio(renderer, world, { name: 'warm', intensity: 0.42, wall: 0xB98A78, floor: 0x7A4636 });
    world.add(new T.HemisphereLight(0xfff6ee, 0xb0705c, 0.95));
    const sun = new T.DirectionalLight(0xfff0dc, 2.6);
    sun.position.set(-3.6, 5.2, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 6, bottom: -6, near: 1, far: 24 });
    world.add(sun);
    const put = (geo, mat, x = 0, y = 0, z = 0, cast = true) => {
        const m = new T.Mesh(geo, mat);
        m.position.set(x, y, z);
        m.castShadow = cast;
        m.receiveShadow = true;
        world.add(m);
        return m;
    };
    // Duvar yalnızca gölgeleri gösterir, rengi oyun ekranının kendi zeminidir
    put(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ opacity: 0.32 }), 0, 0, -0.75, false);

    // Vernikli koyu ceviz ile açık kayın; pirinç gerçek yansımayla parlar
    const grain = (colors, seed, x, y) => { const t = woodTexture(colors, { seed }); t.repeat.set(x, y); return t; };
    const walnut = grain(['#7A3F20', '#A8683C', '#4A2210'], 11, 1, 1), beech = grain(['#EACB9A', '#F8E4C0', '#C99A62'], 23, 0.18, 0.7);
    const wood = new T.MeshPhysicalMaterial({ map: walnut, roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.28 }), slabWood = new T.MeshPhysicalMaterial({ map: grain(['#7A3F20', '#A8683C', '#4A2210'], 37, 0.16, 0.6), roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.3 }), pale = new T.MeshPhysicalMaterial({ map: beech, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.35 });
    const brass = new T.MeshStandardMaterial({ color: 0xF0B040, roughness: 0.2, metalness: 0.85, envMapIntensity: 1 });
    const BAR = 0.24, barZ = REST_Z - 0.1;
    // Üstte pirinç başlıklı ahşap çubuk ve duvar kolları
    put(new T.CylinderGeometry(BAR, BAR, 6.3, 40).rotateZ(Math.PI / 2), wood, 0, TOP_Y, barZ);
    [-1, 1].forEach(side => {
        put(new T.SphereGeometry(0.36, 40, 28), brass, side * 3.2, TOP_Y, barZ);
        put(new T.TorusGeometry(BAR + 0.03, 0.05, 14, 40).rotateY(Math.PI / 2), brass, side * 2.82, TOP_Y, barZ);
        put(new T.CylinderGeometry(0.15, 0.19, 1.2, 20).rotateX(Math.PI / 2), brass, side * 2.72, TOP_Y, barZ - 0.62);
    });
    // Altta uçların takıldığı ray
    const bar = (w, h, r) => { const s = new T.Shape(), x = w / 2 - r, y = h / 2 - r; s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI); s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2); return s; };
    const slab = (w, h, r, depth, z, mat) => put(new T.ExtrudeGeometry(bar(w, h, r), { depth, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 4, curveSegments: 16 }), mat, 0, END_Y, z);
    slab(6.75, 1.08, 0.5, 0.5, -0.55, slabWood);
    slab(6.35, 0.76, 0.36, 0.12, 0, pale);
    const FACE = 0.185;
    const holes = Array.from({ length: places }, (_, i) => {
        const x = slotX(i, places);
        put(new T.CircleGeometry(0.17, 28), new T.MeshBasicMaterial({ color: 0x2A120C }), x, END_Y, FACE + 0.004, false);
        put(new T.RingGeometry(0.165, 0.235, 40), brass, x, END_Y, FACE + 0.006, false);
        return put(new T.RingGeometry(0.24, 0.35, 36), new T.MeshBasicMaterial({ color: 0x18C964, transparent: true, opacity: 0 }), x, END_Y, FACE + 0.008, false);
    });

    // Halkaların örgüsü ipinkiyle aynı sıklıkta olsun
    function woven(g, times) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * times, uv.getY(i) * 2); return g; }
    const weave = braidTexture(false), relief = braidTexture(true);
    const plugShape = [[0.001, -0.5], [0.11, -0.48], [0.12, -0.25], [0.24, -0.2], [0.285, -0.12], [0.285, 0.1], [0.255, 0.18], [0.2, 0.2], [0.001, 0.2]].map(([x, y]) => new T.Vector2(x, y));
    const plugGeo = new T.LatheGeometry(plugShape, 30).rotateX(Math.PI / 2), capGeo = new T.CircleGeometry(0.19, 28);
    const loopGeo = woven(new T.TorusGeometry(BAR + RADIUS * 0.82, RADIUS * 1.02, 14, 48).rotateY(Math.PI / 2), 4.5), knotGeo = woven(new T.TorusGeometry(0.15, 0.125, 14, 30).rotateX(Math.PI / 2), 3);
    const visuals = colorOf.map((tone, id) => {
        const geo = new T.BufferGeometry(), size = RINGS * (SIDES + 1);
        const pos = new T.BufferAttribute(new Float32Array(size * 3), 3), nor = new T.BufferAttribute(new Float32Array(size * 3), 3), uv = new Float32Array(size * 2), index = [];
        pos.setUsage(T.DynamicDrawUsage); nor.setUsage(T.DynamicDrawUsage);
        for (let r = 0; r < RINGS; r++) for (let s = 0; s <= SIDES; s++) {
            const k = r * (SIDES + 1) + s;
            uv[k * 2] = r / (RINGS - 1) * 10; uv[k * 2 + 1] = s / SIDES * 2;
            if (r < RINGS - 1 && s < SIDES) index.push(k, k + 1, k + SIDES + 1, k + 1, k + SIDES + 2, k + SIDES + 1);
        }
        geo.setAttribute('position', pos); geo.setAttribute('normal', nor); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setIndex(index);
        const cloth = new T.MeshStandardMaterial({ color: COLORS[tone], map: weave, bumpMap: relief, bumpScale: 2.6, roughness: 0.72 });
        const mesh = new T.Mesh(geo, cloth);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        world.add(mesh);
        // Çubuğa iki kez dolanan ilmek ve düğümü
        const knot = new T.Group();
        [-0.16, 0.16].forEach(dx => { const m = new T.Mesh(loopGeo, cloth); m.position.x = dx; m.rotation.y = dx * 0.7; m.castShadow = m.receiveShadow = true; knot.add(m); });
        const tie = new T.Mesh(knotGeo, cloth);
        tie.position.set(0, -BAR - 0.16, 0.2);
        tie.castShadow = tie.receiveShadow = true;
        knot.add(tie);
        world.add(knot);
        const plug = new T.Group(), body = new T.Mesh(plugGeo, new T.MeshPhysicalMaterial({ color: COLORS[tone], roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.12 })), top = new T.Mesh(capGeo, new T.MeshPhysicalMaterial({ map: markTexture(MARKS[tone], COLORS[tone]), roughness: 0.6, clearcoat: 0.25, clearcoatRoughness: 0.2 }));
        body.castShadow = true;
        top.position.z = 0.206;
        plug.add(body, top);
        world.add(plug);
        return { id, mesh, pos, nor, knot, plug, leaving: null };
    });

    // İpin tüpü: boncuklardan geçen yumuşak eğri, çevresinde halka halka köşeler
    const P = new Float32Array(RINGS * 3);
    function shape(v, x, thick) {
        for (let r = 0; r < RINGS; r++) {
            const i = r >> 1, a = Math.max(0, i - 1) * 3, b = i * 3, c = Math.min(NODES - 1, i + 1) * 3, d = Math.min(NODES - 1, i + 2) * 3;
            for (let k = 0; k < 3; k++) P[r * 3 + k] = r & 1 ? (-x[a + k] + 9 * x[b + k] + 9 * x[c + k] - x[d + k]) / 16 : (x[a + k] + 6 * x[b + k] + x[c + k]) / 8;
        }
        let nx = 0, ny = 0, nz = 1;
        const { array: pos } = v.pos, { array: nor } = v.nor;
        for (let r = 0; r < RINGS; r++) {
            const p = Math.max(0, r - 1) * 3, q = Math.min(RINGS - 1, r + 1) * 3;
            let tx = P[q] - P[p], ty = P[q + 1] - P[p + 1], tz = P[q + 2] - P[p + 2];
            const tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
            tx /= tl; ty /= tl; tz /= tl;
            const dot = nx * tx + ny * ty + nz * tz;
            nx -= dot * tx; ny -= dot * ty; nz -= dot * tz;
            const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
            nx /= nl; ny /= nl; nz /= nl;
            const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
            for (let s = 0; s <= SIDES; s++) {
                const t = s / SIDES * Math.PI * 2, co = Math.cos(t), si = Math.sin(t), k = (r * (SIDES + 1) + s) * 3;
                const ox = nx * co + bx * si, oy = ny * co + by * si, oz = nz * co + bz * si;
                nor[k] = ox; nor[k + 1] = oy; nor[k + 2] = oz;
                pos[k] = P[r * 3] + ox * thick; pos[k + 1] = P[r * 3 + 1] + oy * thick; pos[k + 2] = P[r * 3 + 2] + oz * thick;
            }
        }
        v.pos.needsUpdate = v.nor.needsUpdate = true;
    }

    const api = { canvas, onStep: () => false, ropes: () => [] };
    let free = new Set(), frame = 0, last = 0, spare = 0, awake = false, dead = false;

    function draw(now) {
        let playing = false;
        api.ropes().forEach(r => {
            const v = visuals[r.id], out = v.leaving;
            let t = 0, seen = !r.gone;
            if (out) {
                t = Math.min(1, Math.max(0, (now - out.at) / COLLECT_MS));
                if (t > 0 && !out.told) { out.told = true; const mid = (NODES >> 1) * 3; out.tell(...toScreen(r.x[mid], r.x[mid + 1], r.x[mid + 2])); }
                seen = t < 1;
                if (seen) playing = true; else v.leaving = null;
            }
            v.mesh.visible = v.knot.visible = v.plug.visible = seen;
            if (!seen) return;
            // Toplanan ip öne çıkar, yukarı çekilir ve incelir
            const thick = 1 - t * 0.7, up = t * t * 6, front = Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * 1.6, end = (NODES - 1) * 3;
            shape(v, r.x, RADIUS * thick);
            v.mesh.position.set(0, up, front);
            v.knot.position.set(r.x[0], r.x[1] + up, barZ + front);
            v.plug.position.set(r.x[end], r.x[end + 1] + up, r.x[end + 2] + front);
            v.knot.scale.setScalar(thick); v.plug.scale.setScalar(thick);
        });
        const pulse = 0.55 + 0.35 * Math.sin(now / 170);
        holes.forEach((g, i) => { g.material.opacity = free.has(i) ? pulse : 0; });
        renderer.render(world, camera);
        return playing || free.size > 0;
    }
    function loop(now) {
        if (dead) return;
        // Fizik saniyede 60 adım; ekran daha hızlı ya da yavaş olsa da ipler aynı hızda kayar
        spare = Math.min(spare + (now - last), 50);
        last = now;
        let going = false, ran = false;
        while (spare >= 16.6) { going = api.onStep() || going; spare -= 16.7; ran = true; }
        const playing = draw(now);
        if (going || playing || !ran) frame = requestAnimationFrame(loop);
        else awake = false;
    }
    api.wake = () => {
        if (awake || dead) return;
        awake = true;
        last = performance.now();
        spare = 17;
        frame = requestAnimationFrame(loop);
    };
    api.collect = (id, delay, tell) => { visuals[id].leaving = { at: performance.now() + delay, tell, told: false }; api.wake(); };
    api.reset = () => visuals.forEach(v => { v.leaving = null; });
    api.showFree = (list) => { free = new Set(list); api.wake(); };

    // ---------- Ekran ve tahta arasında çeviri ----------
    const point = new T.Vector3();
    function toScreen(x, y, z) {
        const box = canvas.getBoundingClientRect();
        point.set(x, y, z).project(camera);
        return [box.left + (point.x + 1) / 2 * box.width, box.top + (1 - point.y) / 2 * box.height];
    }
    api.nearest = (e, list, reach) => list.map(o => { const [x, y] = toScreen(slotX(o.slot, places), END_Y, o.z); return { ...o, far: Math.hypot(e.clientX - x, e.clientY - y) }; })
        .filter(o => o.far <= reach).sort((a, b) => a.far - b.far)[0] || null;
    api.onPlane = (e) => {
        const box = canvas.getBoundingClientRect();
        // Parmağın altındaki ışının, taşınan ucun düzlemini kestiği yer
        point.set((e.clientX - box.left) / box.width * 2 - 1, 1 - (e.clientY - box.top) / box.height * 2, 0.5).unproject(camera).sub(camera.position);
        const t = (LIFT_Z - camera.position.z) / point.z;
        return { x: Math.max(-3.3, Math.min(3.3, camera.position.x + point.x * t)), y: Math.max(END_Y - 0.6, Math.min(-0.9, camera.position.y + point.y * t)) };
    };

    function resize() {
        const w = stage.clientWidth, h = stage.clientHeight;
        if (!w || !h || dead) return;
        renderer.setSize(w, h);
        camera.aspect = w / h;
        // Çubuk ene, çubukla ray arası boya sığsın; hafif soldan ve yukarıdan bakılır ki derinlik görünsün
        const half = Math.tan(camera.fov * Math.PI / 360), far = Math.max(4.95 / half, 3.72 / (half * camera.aspect)) + 0.9;
        const turn = -0.2, tilt = 0.13;
        camera.position.set(Math.sin(turn) * far, Math.sin(tilt) * far, Math.cos(turn) * Math.cos(tilt) * far);
        camera.lookAt(0, -0.12, 0.2);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        api.wake();
    }
    const watch = new ResizeObserver(resize);
    watch.observe(stage);
    resize();

    api.stop = () => {
        dead = true;
        cancelAnimationFrame(frame);
        watch.disconnect();
        world.traverse(o => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.bumpMap?.dispose(); o.material.dispose(); } });
        renderer.dispose();
        renderer.forceContextLoss();
        canvas.remove();
    };
    return api;
}
