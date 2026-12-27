// İp Çözme: birbirine dolanmış ipleri uçlarını taşıyarak ayırma. Fizik ve bölümler rope-sim.js, sahne three.js (assets/vendor/three-lite.js).
import * as T from "./assets/vendor/three-lite.js";
import { HALF, NODES, PEG_Z, RADIUS, RopeSim, addToPath, createRopes, followPath, freeingMove, moveKey, ringSpots } from "./rope-sim.js";
import { burst } from "./game-fx.js";

const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const COLORS = ['#2F86EE', '#FF7A1F', '#1FB57F', '#FFC414', '#FF6FB0', '#8453F0', '#F0383F', '#12B5C9'];
const NAMES = ['mavi', 'turuncu', 'yeşil', 'sarı', 'pembe', 'mor', 'kırmızı', 'turkuaz'];
const MARKS = ['●', '▲', '■', '◆', '✚', '◐', '✖', '★'];
const TIP = 'Bir ucu tutup boş deliğe sürükle ya da önce uca, sonra deliğe dokun. Hiçbir ipe dolanmayan ip kendiliğinden toplanır.';
const RINGS = (NODES - 1) * 2 + 1, SIDES = 10;
const UNDO_LIMIT = 30, GRAB_PX = 46, DROP_PX = 78, COLLECT_MS = 620;
const upper = (text) => text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1);
const pauseForScreen = () => new Promise(r => setTimeout(r));

export function mount(root, { spec, state: saved, section, onChange, onEnd }) {
    let stopped = false, scene = null, timer = null;
    root.innerHTML = `
        <div class="rp-stage"><div class="gm-wait"><div class="mzr-spinner"></div><p class="mzr-note">İpler dolanıyor…</p></div></div>
        <p class="gm-tip mzr-note" aria-live="polite"></p>
        <div class="gm-tools">
            <button type="button" data-key="undo" disabled>${icon('undo')}Geri al</button>
            <button type="button" data-key="restart" disabled>${icon('refresh')}Başa sar</button>
            <button type="button" data-key="hint" disabled>${icon('lightbulb')}İpucu</button>
        </div>`;
    const stage = root.querySelector('.rp-stage'), tip = root.querySelector('.gm-tip');
    const tool = (key) => root.querySelector(`[data-key="${key}"]`);

    const start = async () => {
        let state = saved;
        if (!state) {
            const made = await createRopes(spec, section, pauseForScreen);
            if (stopped) return;
            state = { section, spots: made.spots, ropes: made.ropes, path: made.path, start: { ropes: made.ropes, path: made.path }, moves: 0, hints: 0 };
        }
        stage.innerHTML = '';
        play(state);
    };

    const play = (state) => {
        const spots = ringSpots(state.spots);
        let sim = new RopeSim(spots, state.ropes);
        let picked = null, queued = null, waiting = 0, busy = false, over = false, message = '', failed = new Set();
        const history = [];
        scene = createScene(stage, spots, state.ropes.length);

        const save = () => {
            Object.assign(state, { ropes: sim.snapshot() });
            onChange(state, `${state.section}. bölüm · ${sim.live.length} ip · ${state.moves} hamle`);
        };
        const paint = () => {
            tip.textContent = message || TIP;
            tool('undo').disabled = tool('restart').disabled = !history.length || over;
            tool('hint').disabled = over;
            scene.showFree(picked && !busy ? sim.freeSpots() : []);
        };
        // Taşınan uç yerine oturunca ve ipler durunca serbest kalanlar toplanır
        const check = () => {
            const loose = sim.live.filter(r => sim.isFree(r));
            if (loose.length) {
                loose.forEach((r, k) => { r.gone = true; scene.collect(r, k * 110, (x, y) => burst({ animate: true, getBoundingClientRect: () => ({ left: x, top: y, width: 0, height: 0 }) }, [COLORS[r.id], '#fff', '#FFD23F'], 14, 80)); });
                failed = new Set();
                try { navigator.vibrate?.(18); } catch {}
                message = sim.live.length ? `${upper(loose.map(r => NAMES[r.id]).join(', '))} ip kurtuldu. ${sim.live.length} ip kaldı.` : 'Bütün ipler çözüldü!';
                waiting = 1;
            } else busy = false;
            save();
            if (!sim.live.length && !over) {
                over = true;
                timer = setTimeout(() => onEnd({ won: true, record: state.section, title: `${state.section}. bölüm bitti`, stars: state.hints > 1 ? 1 : state.hints ? 2 : 3, text: `${state.moves} hamlede çözdün.` }), 1300);
            }
            paint();
        };
        scene.onStep = () => {
            sim.tick();
            if (sim.moving?.held) return true;
            if (sim.moving) return true;
            if (queued) { const next = queued; queued = null; pick(next); return true; }
            if (waiting) {
                waiting++;
                if (waiting > 90 || (waiting > 14 && sim.speed() < 0.005)) { waiting = 0; check(); }
                return true;
            }
            return sim.speed() > 0.0012;
        };
        scene.ropes = () => sim.ropes;
        const wake = () => scene.wake();

        const pick = ({ rope, end }) => { picked = { rope, end, home: rope[end] }; sim.hold(rope, end); message = `${upper(NAMES[rope.id])} ip seçildi. Boş bir deliğe götür.`; paint(); wake(); };
        const putBack = () => { sim.drop(picked.rope, picked.end, picked.home); picked = null; message = ''; paint(); wake(); };
        const place = (rope, end, spot, path) => {
            history.push({ ropes: state.ropes, path: state.path, moves: state.moves });
            if (history.length > UNDO_LIMIT) history.shift();
            state.path = path || addToPath(state.path, rope.id, end, picked?.home ?? rope[end]);
            state.moves++;
            sim.drop(rope, end, spot);
            picked = null;
            busy = true;
            waiting = 1;
            message = '';
            paint();
            wake();
        };
        const load = (snap) => {
            Object.assign(state, { ropes: snap.ropes, path: snap.path, moves: snap.moves });
            sim = new RopeSim(spots, snap.ropes);
            picked = queued = null;
            waiting = 0;
            busy = false;
            failed = new Set();
            scene.reset();
            save();
            paint();
            wake();
        };
        const hint = () => {
            if (busy || over) return;
            if (picked) { sim.drop(picked.rope, picked.end, picked.home); picked = null; }
            const quick = freeingMove(sim, failed), next = quick || followPath(sim, state.path);
            if (!next) { message = 'Buradan yol bulamadım. Birkaç hamle geri al ya da başa sar.'; paint(); return; }
            state.hints++;
            if (quick) failed.add(moveKey(next.rope, next.end, next.spot));
            // Önce uç kalksın, oyuncu hangisinin taşındığını görsün
            const go = () => { place(next.rope, next.end, next.spot, quick ? null : next.rest); message = `${upper(NAMES[next.rope.id])} ipin ucu taşındı.`; paint(); };
            busy = true;
            sim.hold(next.rope, next.end);
            wake();
            timer = setTimeout(go, 420);
            paint();
        };

        // ---------- Dokunma ----------
        let press = null;
        const canvas = scene.canvas;
        const nearestPlug = (e) => scene.nearest(e, sim.live.flatMap(rope => ['a', 'b'].map(end => ({ rope, end, spot: rope[end], z: PEG_Z }))), GRAB_PX);
        const nearestHole = (e, reach) => scene.nearest(e, sim.freeSpots().map(spot => ({ spot, z: 0 })), reach);
        canvas.onpointerdown = (e) => {
            if (busy || over || e.button || sim.moving && !sim.moving.held) return;
            const plug = nearestPlug(e), hole = picked ? nearestHole(e, GRAB_PX) : null;
            if (picked) {
                if (hole && (!plug || hole.far <= plug.far)) return place(picked.rope, picked.end, hole.spot);
                if (plug && plug.spot !== picked.home) queued = plug;
                return putBack();
            }
            if (!plug) return;
            pick(plug);
            press = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: false };
            canvas.setPointerCapture(e.pointerId);
        };
        canvas.onpointermove = (e) => {
            if (!press || e.pointerId !== press.id || !picked) return;
            if (!press.drag && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 9) return;
            press.drag = true;
            if (sim.moving) sim.moving.target = scene.onBoard(e);
            wake();
        };
        canvas.onpointerup = canvas.onpointercancel = (e) => {
            if (!press || e.pointerId !== press.id) return;
            const { drag } = press;
            press = null;
            if (!drag || !picked) return;           // yalnızca dokundu: uç havada bekler
            const hole = e.type === 'pointerup' && nearestHole(e, DROP_PX);
            if (hole) place(picked.rope, picked.end, hole.spot); else putBack();
        };
        root.onclick = (e) => {
            const key = e.target.closest('[data-key]')?.dataset.key;
            if (!key || over || (busy && key === 'hint')) return;
            clearTimeout(timer);
            message = '';
            if (key === 'undo' && history.length) load(history.pop());
            else if (key === 'restart' && history.length) { history.length = 0; load({ ...state.start, moves: 0 }); }
            else if (key === 'hint') hint();
        };
        save();
        paint();
        wake();
        // Kayıttan dönen bölüm bitmeye hazır kalmış olabilir
        busy = true;
        waiting = 1;
    };

    start().catch(err => {
        console.error('İp Çözme açılamadı:', err);
        if (!stopped) stage.innerHTML = '<div class="gm-wait"><p class="mzr-text">Üç boyutlu sahne açılamadı. Uygulamayı kapatıp yeniden aç, olmazsa tarayıcını güncelle.</p></div>';
    });
    return { stop: () => { stopped = true; clearTimeout(timer); scene?.stop(); } };
}

// ---------- Üç boyutlu sahne ----------
function ropeTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 64, 64);
    // Örgü: çapraz koyu çizgiler, kenarında açık ışık
    for (let k = -1; k < 3; k++) for (const [w, color, off] of [[13, 'rgba(0,0,0,.30)', 0], [5, 'rgba(255,255,255,.55)', 11]]) {
        g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(k * 32 + off, 70); g.lineTo(k * 32 + 38 + off, -6); g.stroke();
    }
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.colorSpace = T.SRGBColorSpace;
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

function createScene(stage, spots, count) {
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const canvas = renderer.domElement;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Dolanmış renkli ipler');
    stage.appendChild(canvas);

    const world = new T.Scene(), camera = new T.PerspectiveCamera(32, 1, 0.1, 80);
    world.add(new T.HemisphereLight(0xffffff, 0xb58a6a, 1.7));
    const sun = new T.DirectionalLight(0xffffff, 2.5);
    sun.position.set(-3.2, 4.2, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0012;
    Object.assign(sun.shadow.camera, { left: -4.6, right: 4.6, top: 5.4, bottom: -5.4, near: 1, far: 22 });
    world.add(sun);

    // Tahta: kalın, yuvarlatılmış oval
    const oval = (grow) => { const s = new T.Shape(); s.absellipse(0, 0, HALF.x + grow, HALF.y + grow, 0, Math.PI * 2); return s; };
    const slab = (grow, depth, z, color, bevel) => {
        const m = new T.Mesh(new T.ExtrudeGeometry(oval(grow), { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 64 }), new T.MeshStandardMaterial({ color, roughness: 0.62 }));
        m.position.z = z;
        m.receiveShadow = m.castShadow = true;
        world.add(m);
    };
    slab(0.5, 0.42, -0.62, 0x9A5A33, 0.12);
    slab(0.34, 0.1, -0.16, 0xF6E7CB, 0.06);
    const holes = spots.map(([x, y]) => {
        const g = new T.Group();
        const dark = new T.Mesh(new T.CircleGeometry(0.2, 28), new T.MeshBasicMaterial({ color: 0x4A2A1C }));
        const rim = new T.Mesh(new T.RingGeometry(0.19, 0.27, 32), new T.MeshStandardMaterial({ color: 0xC99663, roughness: 0.5 }));
        const glow = new T.Mesh(new T.RingGeometry(0.27, 0.42, 36), new T.MeshBasicMaterial({ color: 0x21C56B, transparent: true, opacity: 0 }));
        dark.position.z = 0.006; rim.position.z = 0.008; glow.position.z = 0.01;
        rim.receiveShadow = true;
        g.add(dark, rim, glow);
        g.position.set(x, y, 0);
        world.add(g);
        return glow;
    });

    const weave = ropeTexture();
    const plugShape = [[0.001, -0.62], [0.12, -0.6], [0.13, -0.3], [0.25, -0.26], [0.29, -0.16], [0.29, 0.08], [0.25, 0.2], [0.19, 0.24], [0.001, 0.24]].map(([x, y]) => new T.Vector2(x, y));
    const plugGeo = new T.LatheGeometry(plugShape, 28);
    plugGeo.rotateX(Math.PI / 2);
    const capGeo = new T.CircleGeometry(0.185, 28);
    const visuals = Array.from({ length: count }, (_, id) => {
        const geo = new T.BufferGeometry(), size = RINGS * (SIDES + 1);
        const pos = new T.BufferAttribute(new Float32Array(size * 3), 3), nor = new T.BufferAttribute(new Float32Array(size * 3), 3), uv = new Float32Array(size * 2), index = [];
        pos.setUsage(T.DynamicDrawUsage); nor.setUsage(T.DynamicDrawUsage);
        for (let r = 0; r < RINGS; r++) for (let s = 0; s <= SIDES; s++) {
            const k = r * (SIDES + 1) + s;
            uv[k * 2] = r / (RINGS - 1) * 15; uv[k * 2 + 1] = s / SIDES * 2;
            if (r < RINGS - 1 && s < SIDES) index.push(k, k + 1, k + SIDES + 1, k + 1, k + SIDES + 2, k + SIDES + 1);
        }
        geo.setAttribute('position', pos); geo.setAttribute('normal', nor); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setIndex(index);
        const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ color: COLORS[id], map: weave, roughness: 0.6 }));
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        world.add(mesh);
        const skin = new T.MeshStandardMaterial({ color: COLORS[id], roughness: 0.32 }), cap = new T.MeshStandardMaterial({ map: markTexture(MARKS[id], COLORS[id]), roughness: 0.4 });
        const plugs = [0, 1].map(() => {
            const g = new T.Group(), body = new T.Mesh(plugGeo, skin), top = new T.Mesh(capGeo, cap);
            body.castShadow = true;
            top.position.z = 0.246;
            g.add(body, top);
            world.add(g);
            return g;
        });
        return { mesh, pos, nor, plugs, leaving: null };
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
            let up = 0, thick = RADIUS, seen = !r.gone;
            if (out) {
                const t = Math.min(1, Math.max(0, (now - out.at) / COLLECT_MS));
                if (t > 0 && !out.told) { out.told = true; const mid = Math.floor(NODES / 2) * 3; out.tell(...toScreen(r.x[mid], r.x[mid + 1], 0.6)); }
                up = t * t * 5;
                thick = RADIUS * (1 - t * 0.75);
                seen = t < 1;
                if (seen) playing = true; else v.leaving = null;
            }
            v.mesh.visible = v.plugs[0].visible = v.plugs[1].visible = seen;
            if (!seen) return;
            shape(v, r.x, thick);
            v.mesh.position.z = up;
            [0, (NODES - 1) * 3].forEach((i, k) => { v.plugs[k].position.set(r.x[i], r.x[i + 1], r.x[i + 2] + up); v.plugs[k].scale.setScalar(thick / RADIUS); });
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
    api.collect = (rope, delay, tell) => { visuals[rope.id].leaving = { at: performance.now() + delay, tell, told: false }; api.wake(); };
    api.reset = () => visuals.forEach(v => { v.leaving = null; v.mesh.position.z = 0; });
    api.showFree = (list) => { free = new Set(list); api.wake(); };

    // ---------- Ekran ve tahta arasında çeviri ----------
    const point = new T.Vector3();
    function toScreen(x, y, z) {
        const box = canvas.getBoundingClientRect();
        point.set(x, y, z).project(camera);
        return [box.left + (point.x + 1) / 2 * box.width, box.top + (1 - point.y) / 2 * box.height];
    }
    api.nearest = (e, list, reach) => list.map(o => { const [x, y] = toScreen(spots[o.spot][0], spots[o.spot][1], o.z); return { ...o, far: Math.hypot(e.clientX - x, e.clientY - y) }; })
        .filter(o => o.far <= reach).sort((a, b) => a.far - b.far)[0] || null;
    api.onBoard = (e) => {
        const box = canvas.getBoundingClientRect();
        // Parmağın altındaki ışının, taşınan ucun yüksekliğini kestiği yer
        point.set((e.clientX - box.left) / box.width * 2 - 1, 1 - (e.clientY - box.top) / box.height * 2, 0.5).unproject(camera).sub(camera.position);
        const t = (1.5 - camera.position.z) / point.z, limit = (v, m) => Math.max(-m, Math.min(m, v));
        return { x: limit(camera.position.x + point.x * t, HALF.x + 0.5), y: limit(camera.position.y + point.y * t, HALF.y + 0.5) };
    };

    function resize() {
        const w = stage.clientWidth, h = stage.clientHeight;
        if (!w || !h || dead) return;
        renderer.setSize(w, h);
        camera.aspect = w / h;
        // Oval tahta hem ene hem boya sığsın
        const half = Math.tan(camera.fov * Math.PI / 360), far = Math.max((HALF.y + 0.85) / half, (HALF.x + 0.68) / (half * camera.aspect)) + 0.35;
        const tilt = 0.42;
        camera.position.set(0, -Math.sin(tilt) * far, Math.cos(tilt) * far);
        camera.up.set(0, 1, 0);
        camera.lookAt(0, -0.05, 0);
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
        world.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
        renderer.dispose();
        renderer.forceContextLoss();
        canvas.remove();
    };
    return api;
}
