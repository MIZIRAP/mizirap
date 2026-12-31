// Kale Nöbeti'nin ekranı: hazırlık, göstergeler, sürükleme, düğmeler ve bölüm sonu.
// Kurallar castle-core.js, sahne castle-scene.js, ayarlanmış zorluklar castle-levels.js dosyasındadır.
import { BOSSES, BUILDS, CASTLE_HP, NEWS, PER_TIER, Run, STEP, TIERS, buildLevel, starsFor } from "./castle-core.js";
import { LEVELS } from "./castle-levels.js";
import { LANDS, createScene } from "./castle-scene.js";
import { loadModels } from "./squad-models.js";
import { fx } from "./game-sound.js";

export const prepare = loadModels;      // modeller ilk açılışta iner
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const wish = {};                // tier -> oynanacak bölüm (eski bölüm yeniden oynanırken)
const KEYS = { ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0], ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1] };
const still = matchMedia('(prefers-reduced-motion: reduce)');
const DEAD = 6;                 // bu kadar piksellik titreme yürütmez
const PULL = 46;                // parmak bu kadar piksel gidince tam hız

export const levelOf = (tier, section) => buildLevel(tier, section, Number(LEVELS[tier].split(' ')[section - 1]) / 100);

export function mount(root, { spec, section, hint: coins, onChange, onEnd }) {
    const tier = spec.tier, open = Math.min(section, PER_TIER), finished = section > PER_TIER;
    let at = Math.min(open, wish[tier] || (finished ? 1 : open));
    let stopped = false, scene = null, run = null, level = null, raf = 0, last = 0, stock = 0, slow = 0, frames = 0, mode = 'ready', helps = 0, endTimer = 0, tip = null, tipAt = 0, drag = null, alarm = -9, stung = -9, freeze = 0;
    const held = new Set();
    root.innerHTML = `
        <div class="sq-stage ks-stage" tabindex="-1">
            <div class="sq-hud">
                <div class="sq-top"><span class="ks-life">${icon('castle')}<span class="sq-bar"><i></i></span><b></b></span><b class="ks-wave"></b><b class="sq-loot">${icon('paid')}<span>0</span></b></div>
                <span class="ks-self">${icon('favorite')}<span class="sq-bar"><i></i></span></span>
                <b class="ks-next hidden"></b>
            </div>
            <div class="sq-pops" aria-hidden="true"></div>
            <i class="ks-shade" aria-hidden="true"></i>
            <i class="ks-alarm" aria-hidden="true"></i>
            <i class="ks-stick hidden" aria-hidden="true"><i></i></i>
            <p class="sq-banner" aria-live="polite"></p>
            <div class="sq-start">
                <div class="sq-pick"><button type="button" data-step="-1" aria-label="Önceki bölüm">${icon('chevron_left')}</button><span><b></b><small></small></span><button type="button" data-step="1" aria-label="Sonraki bölüm">${icon('chevron_right')}</button></div>
                <div class="sq-foot">
                    <p class="sq-news" aria-live="polite"></p>
                    <div class="sq-row"><button type="button" class="sq-go" data-key="go">${icon('play_arrow')}<span></span></button></div>
                </div>
            </div>
        </div>
        <div class="gm-tools ks-tools">
            <button type="button" data-key="pause">${icon('pause')}<span>Durdur</span></button>
            <button type="button" data-key="wave">${icon('notifications_active')}<span>Dalgayı çağır</span></button>
            <button type="button" data-key="help" aria-label="Destek iste, ${coins.cost} altın"><span class="gm-hint-top">${icon('redeem')}<span class="gm-cost"><span class="material-symbols-rounded gm-coin-ic" aria-hidden="true">paid</span>${coins.cost}</span></span><span>Destek iste</span></button>
        </div>`;
    const $ = (s) => root.querySelector(s), stage = $('.ks-stage'), start = $('.sq-start'), pops = $('.sq-pops'), banner = $('.sq-banner'), stick = $('.ks-stick'), knob = $('.ks-stick > i');
    const life = $('.ks-life .sq-bar i'), lifeText = $('.ks-life > b'), waveText = $('.ks-wave'), purse = $('.sq-loot'), purseText = $('.sq-loot > span:last-child'), next = $('.ks-next'), alarmBox = $('.ks-alarm'), self = $('.ks-self'), selfBar = $('.ks-self .sq-bar i');

    const float = (text, x, y, z, tone) => {
        if (pops.childElementCount > 7 || !scene) return;
        const [px, py] = scene.toScreen(x, y, z), el = document.createElement('b');
        el.className = `is-${tone}`;
        el.textContent = text;
        el.style.left = `${Math.max(34, Math.min(stage.clientWidth - 34, px))}px`;
        el.style.top = `${Math.max(90, Math.min(stage.clientHeight - 30, py))}px`;
        pops.appendChild(el);
        setTimeout(() => el.remove(), 850);
    };
    const announce = (text, tone = '') => { banner.className = 'sq-banner'; void banner.offsetWidth; banner.textContent = text; banner.className = `sq-banner is-on ${tone}`; };
    const buildName = (p) => p.kind === 'egitim' ? 'Okçun güçlendi' : p.level > 1 ? `${BUILDS[p.kind].name} ${p.level}` : BUILDS[p.kind].name;

    // ---------- Hazırlık ekranı ----------
    const showStart = (kind) => {
        mode = kind;
        letGo();
        start.classList.remove('hidden');
        start.dataset.kind = kind;
        const paused = kind === 'paused';
        $('.sq-pick b').textContent = `${at}. bölüm`;
        $('.sq-pick small').textContent = `${LANDS[tier].name}, ${level.waves.length} dalga`;
        $('[data-step="-1"]').disabled = at <= 1;
        $('[data-step="1"]').disabled = at >= open;
        $('.sq-news').textContent = paused ? 'Oyun durdu.' : NEWS[level.global] || (level.boss ? `Son dalgada ${BOSSES[tier]} geliyor.` : finished && at === 1 ? 'Bu diyarı korudun! Bölümleri yeniden oynayabilirsin.' : level.paths.length > 1 ? 'Düşman iki yoldan birden geliyor.' : '3 yıldız için kaleyi en az 17 canla koru.');
        $('.sq-go > span:last-child').textContent = paused ? 'Sürdür' : 'Başla';
        paintTools();
    };
    const canCall = () => mode === 'play' && run.rest > 0 && run.wave < level.waves.length;
    let shownTools = '';
    const paintTools = () => {
        const key = `${mode}|${helps}|${canCall()}`;
        if (key === shownTools) return;
        shownTools = key;
        $('[data-key="pause"]').disabled = mode !== 'play';
        $('[data-key="wave"]').disabled = !canCall();
        $('[data-key="help"]').disabled = mode !== 'play' || helps >= 2;
    };
    const shown = {};
    const set = (key, value, paint) => { if (shown[key] !== value) { const old = shown[key]; shown[key] = value; paint(value, old); } };
    const paintHud = () => {
        const hp = Math.max(0, run.hp);
        set('hp', hp, v => { life.style.width = `${v / CASTLE_HP * 100}%`; lifeText.textContent = v; stage.classList.toggle('is-weak', v <= CASTLE_HP * 0.35); });
        set('wave', `${Math.max(1, run.wave)}/${level.waves.length}`, v => { waveText.textContent = `Dalga ${v}`; });
        set('coins', run.coins, (v, old) => { purseText.textContent = v; if (v > old) { purse.classList.remove('is-up'); void purse.offsetWidth; purse.classList.add('is-up'); } });
        const waiting = mode === 'play' && run.rest > 0 && run.wave < level.waves.length;
        set('rest', waiting ? Math.ceil(run.rest) : 0, v => { next.classList.toggle('hidden', !v); if (v) next.textContent = `${run.wave ? 'Sonraki' : 'İlk'} dalgaya ${v} sn`; });
        set('self', Math.ceil(Math.max(0, run.hero.hp) / run.hero.max * 50) * 2, v => { selfBar.style.width = `${v}%`; self.classList.toggle('is-low', v < 36); });
        self.classList.toggle('is-hit', mode === 'play' && run.time - stung < 0.3);
        alarmBox.classList.toggle('is-soft', run.time - alarm >= 0.9);
        alarmBox.classList.toggle('is-on', mode === 'play' && (run.time - alarm < 0.9 || run.time - stung < 0.25));
        paintTools();
    };

    const load = () => {
        scene?.dispose();
        level = levelOf(tier, at);
        run = new Run(level, 1 + Math.floor(Math.random() * 1e6));
        scene = createScene(stage, level);
        stage.prepend(scene.canvas);
        scene.size();
        helps = 0; stock = 0; tip = null; alarm = stung = -9; freeze = 0;
        for (const k in shown) delete shown[k];
        banner.className = 'sq-banner';
        onChange({ done: true, section: at }, `${at}. bölüm`);
        scene.draw(run, 0, 'ready');
        paintHud();
        showStart('ready');
    };

    // ---------- Oyunun bildirdikleri ----------
    // Ağır darbede kurallar bir an neredeyse durur, görüntü ve etkiler akmaya devam eder
    const stop = (sec) => { if (!still.matches) freeze = Math.max(freeze, sec); };
    const events = () => {
        let blasts = 0, sparks = 0;
        for (const e of run.events) {
            if (e.type === 'fire') { if (e.by === 'hero' || e.by === 'okcu') fx('shot', 'bow'); else if (e.by === 'yildirim') fx('shot', 'storm'); else if (e.by === 'buz') fx('shot', 'ice'); }
            else if (e.type === 'hit') { if (++sparks < 5) scene.spark(e.x, e.z); }
            else if (e.type === 'kill') { fx('kill'); scene.kill(e.foe); if (e.foe.kind === 'bey') { stop(0.16); scene.shake(0.7); scene.punch(5); fx('boom'); announce(`${BOSSES[tier]} yıkıldı`, 'is-gold'); } else if (e.foe.kind === 'dev') { stop(0.07); scene.shake(0.3, 0.6); scene.punch(2.5); } }
            else if (e.type === 'blast') { if (++blasts < 6) scene.blast(e); if (e.kind === 'topcu' || e.kind === 'top') { fx('blast'); scene.shake(0.14, 0.34); } }
            else if (e.type === 'chain') scene.chain(e.a, e.b);
            else if (e.type === 'clash') { if (++sparks < 5) scene.spark(e.x, e.z, 0xFFFFFF); }
            else if (e.type === 'coin') { fx('coin'); scene.gather(e.n); if (e.n > 3) float(`+${e.n}`, e.x ?? run.hero.x, 1.4, e.z ?? run.hero.z, 'gold'); }
            else if (e.type === 'pay') fx('coin');
            else if (e.type === 'build') { scene.build(e.pad); scene.shake(0.4, 0.6); scene.punch(2); announce(buildName(e.pad), 'is-gold'); fx('power'); tipAt = 0; }
            else if (e.type === 'open') { if (e.pads.some(p => p.kind !== 'okcu')) setTimeout(() => { if (!stopped && mode === 'play') announce(`Yeni yer: ${BUILDS[e.pads.find(p => p.kind !== 'okcu').kind].name}`); }, 1600); }
            else if (e.type === 'wave') { announce(e.boss ? `Son dalga: ${BOSSES[tier]}` : e.last ? 'Son dalga' : `${e.n}. dalga`, e.last ? 'is-red' : ''); fx('warn'); }
            else if (e.type === 'clear') { if (e.n) { announce('Dalga püskürtüldü', 'is-gold'); fx('good'); } }
            else if (e.type === 'boss') { scene.shake(0.8); fx('roar'); }
            else if (e.type === 'heal') scene.heal(e.x, e.z);
            else if (e.type === 'call') { scene.call(e.x, e.z); fx('roar'); }
            else if (e.type === 'breach') { scene.breach(e.foe); scene.shake(e.n > 1 ? 0.75 : 0.35, 0.8); float(`−${e.n}`, e.foe.x, 1.8, e.foe.z, 'bad'); fx(e.n > 1 ? 'crash' : 'hurt'); alarm = run.time; }
            else if (e.type === 'fall') { scene.fallen(e.man); fx('crack'); }
            else if (e.type === 'bite') { scene.hurt(e.x, e.z); if (e.hard) stop(0.06); scene.shake(e.hard ? 0.6 : 0.36, 0.8); fx(e.hard ? 'crash' : 'hurt'); stung = run.time; }
            else if (e.type === 'dart') { scene.throwDart(e.x, e.z); fx('shot', 'ice'); }
            else if (e.type === 'fizzle') scene.fizzle(e.x, e.z);
            else if (e.type === 'slam') { scene.slam(e); scene.shake(0.5, 0.75); scene.punch(2.5); fx('slam'); }
            else if (e.type === 'down') { stop(0.09); scene.down(e.x, e.z); announce('Okçun yere düştü', 'is-red'); fx('bad'); }
            else if (e.type === 'rise') { scene.rise(); fx('good'); }
            else if (e.type === 'over') finish(e.won);
        }
        run.events.length = 0;
    };
    const finish = (won) => {
        mode = 'over';
        letGo();
        const stars = won ? Math.min(helps ? 2 : 3, starsFor(run.hp)) : 0, record = Math.max(at, finished ? PER_TIER : 0), after = TIERS[TIERS.indexOf(tier) + 1];
        if (won) { wish[tier] = at < open ? at + 1 : 0; scene.treasure(); announce('Kale kurtuldu', 'is-gold'); } else { wish[tier] = at; scene.shake(1); fx('boom'); }
        // Kutlama sırasında çıkılırsa sonuç yine kaydedilir (games.js flushPendingEnds)
        if (won) onChange({ done: true, section: at, pendingEnd: { won: true, record, stars } }, `${at}. bölüm`);
        const text = won
            ? `Kale ${run.hp} canla ayakta, ${run.kills} düşman yıkıldı.${helps ? ' Destek isteyince en çok 2 yıldız alınır.' : stars < 3 ? ' 3 yıldız için kale en az 17 canla kalmalı.' : ''}${at === PER_TIER && after ? ` ${LANDS[tier].name} güvende, sırada ${LANDS[after].name} var.` : ''}`
            : `${run.wave}. dalgada kapı kırıldı. ${run.pads.some(p => p.level && p.kind !== 'egitim') ? 'Kuleleri büyütmek yeni kule dikmek kadar işe yarar.' : 'İlk akçelerinle hemen bir kule dik.'}`;
        endTimer = setTimeout(() => { if (!stopped) onEnd({ won, record, stars, title: won ? `${at}. bölüm bitti` : 'Kale düştü', text }); }, won ? 2200 : 1500);
    };

    // ---------- Döngü ----------
    const paused = () => document.hidden || document.body.classList.contains('mzr-sheet-open');
    const frame = (now) => {
        if (stopped) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
        last = now;
        if (mode === 'play' && paused()) showStart('paused');
        if (paused()) return;
        // Yavaş telefonda görüntü ayrıntısı adım adım düşürülür
        if (mode !== 'paused') { frames++; if (dt > 0.024) slow++; if (frames === 75) { if (slow > 34) scene.lower(); frames = slow = 0; } }
        if (mode === 'play') {
            stock += freeze > 0 ? dt * 0.05 : dt;
            freeze = Math.max(0, freeze - dt);
            while (stock >= STEP && !run.over) { run.step(); stock -= STEP; }
            events();
            if (run.time > tipAt) { tip = run.advice(); tipAt = run.time + 0.4; }
        }
        scene.draw(run, mode === 'paused' ? 0 : dt, mode === 'over' ? (run.won ? 'won' : 'lost') : mode === 'ready' ? 'ready' : 'play', tip, mode === 'play' ? stock / STEP : 1);
        paintHud();
    };

    // ---------- Dokunma ve düğmeler ----------
    function letGo() { drag = null; held.clear(); run?.steer(0, 0); stick.classList.add('hidden'); }
    const begin = () => { start.classList.add('hidden'); mode = 'play'; last = performance.now(); stock = 0; paintTools(); };
    const byKeys = () => { let x = 0, z = 0; for (const k of held) { x += KEYS[k][0]; z += KEYS[k][1]; } run.steer(x, z); };
    const onKeyUp = (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (held.delete(k) && !drag) byKeys(); };
    stage.onpointerdown = (e) => {
        if (e.button || drag || e.target.closest('button')) return;
        if (mode === 'ready' || mode === 'paused') { fx('start'); begin(); }
        if (mode !== 'play') return;
        const box = stage.getBoundingClientRect();
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: box.left, top: box.top };
        stick.style.translate = `${drag.x - drag.left}px ${drag.y - drag.top}px`;
        knob.style.translate = '0px 0px';
        stick.classList.remove('hidden');
        try { stage.setPointerCapture(e.pointerId); } catch { /* işaretçi bırakılmış olabilir */ }
    };
    stage.onpointermove = (e) => {
        if (!drag || e.pointerId !== drag.id || mode !== 'play') return;
        let dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        const far = Math.hypot(dx, dy);
        // Parmak çok uzaklaşınca çember peşinden gelir, yön değiştirmek kolay kalır
        if (far > PULL * 1.5) { const over = 1 - PULL * 1.5 / far; drag.x += dx * over; drag.y += dy * over; dx = e.clientX - drag.x; dy = e.clientY - drag.y; stick.style.translate = `${drag.x - drag.left}px ${drag.y - drag.top}px`; }
        const n = Math.max(1, Math.hypot(dx, dy) / PULL);
        knob.style.translate = `${dx / n}px ${dy / n}px`;
        // Ölü bölgeden çıkınca hız sıfırdan başlar, birden sıçramaz
        const q = Math.hypot(dx, dy), push = Math.max(0, Math.min(1, (q - DEAD) / (PULL - DEAD)));
        run.steer(dx / (q || 1) * push, dy / (q || 1) * push);
    };
    stage.onpointerup = stage.onpointercancel = stage.onlostpointercapture = (e) => { if (drag?.id === e.pointerId) letGo(); };
    root.onclick = (e) => {
        const step = Number(e.target.closest('[data-step]')?.dataset.step), key = e.target.closest('[data-key]')?.dataset.key;
        if (step && mode === 'ready') { at = Math.max(1, Math.min(open, at + step)); wish[tier] = at; fx('tap'); load(); }
        else if (key === 'go' && (mode === 'ready' || mode === 'paused')) { fx('start'); begin(); }
        else if (key === 'pause' && mode === 'play') showStart('paused');
        else if (key === 'wave' && canCall()) { const gift = run.callWave(); if (gift) float(`+${gift}`, run.hero.x, 1.6, run.hero.z, 'gold'); }
        else if (key === 'help' && mode === 'play' && helps < 2) {
            const ok = coins.check(), paid = ok.ok ? coins.charge() : ok;
            if (!paid.ok) { showStart('paused'); $('.sq-news').textContent = paid.message.replace('İpucu', 'Destek'); return; }
            helps++;
            announce(`Destek geldi: ${run.aid()} akçe`, 'is-gold');
            fx('power');
            paintTools();
        }
    };
    const watch = new ResizeObserver(() => { if (scene && !stopped) { scene.size(); scene.draw(run, 0, mode === 'ready' ? 'ready' : 'play', tip); } });

    load();
    watch.observe(stage);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', letGo);
    raf = requestAnimationFrame(frame);
    return {
        press(key) {
            const k = key.length === 1 ? key.toLowerCase() : key;
            if (mode === 'ready' || mode === 'paused') { fx('start'); begin(); }
            if (mode === 'play' && KEYS[k]) { held.add(k); byKeys(); }
        },
        stop() {
            stopped = true;
            cancelAnimationFrame(raf);
            clearTimeout(endTimer);
            watch.disconnect();
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('blur', letGo);
            scene?.dispose();
            scene = null;
        }
    };
}
