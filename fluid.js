// Akıcı etkileşim katmanı: elle sürüklenen pencereler, kaydırınca küçülen başlık,
// alt çubuk göstergesi ve ekran geçişleri. Veri okumaz/yazmaz. Küçük hareketler motion.js'tedir.

import { enter, initMotion, pop } from "./motion.js";

const SHEETS = '.mzr-sheet';
const SLOP = 6;                       // yön kararı için eşik (px)
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Yay ----------
// damping: 1 = taşmaz, <1 = hafif esner. response: hedefe varış hızı (sn).
function spring({ from, to, velocity = 0, damping = 1, response = 0.35, onUpdate, onDone }) {
    const w = (2 * Math.PI) / response;
    const k = w * w;
    const c = 2 * damping * w;
    let x = from, v = velocity, last = performance.now(), raf = 0;
    const step = (now) => {
        let dt = Math.min((now - last) / 1000, 0.064);
        last = now;
        while (dt > 0) {
            const h = Math.min(dt, 0.004);
            v += (-k * (x - to) - c * v) * h;
            x += v * h;
            dt -= h;
        }
        if (Math.abs(x - to) < 0.4 && Math.abs(v) < 8) {
            onUpdate(to);
            if (onDone) onDone();
            return;
        }
        onUpdate(x);
        raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return { stop: () => cancelAnimationFrame(raf), value: () => x };
}

// Bırakma hızından, kaydırma yavaşlamasıyla varılacak nokta
const project = (v, rate = 0.998) => (v / 1000) * rate / (1 - rate);
// Sınırın ötesinde giderek artan direnç
const rubberband = (over, size, c = 0.55) => (over * size * c) / (size + c * Math.abs(over));

// ---------- Pencereyi sürükleyerek kapatma ----------
const states = new WeakMap();

// Kapanış her pencerede aynı: karartmaya dokunmak
const hostOf = (sheet) => sheet.parentElement;
const scrimOf = (sheet) => hostOf(sheet).querySelector(':scope > .mzr-scrim');

function isOpen(sheet) {
    return hostOf(sheet).classList.contains('is-open');
}

function paint(sheet, y) {
    const st = states.get(sheet);
    st.y = y;
    sheet.style.translate = `0 ${y}px`;
    if (st.scrim) st.scrim.style.opacity = String(Math.max(0, Math.min(1, 1 - y / st.h)));
}

function release(sheet) {
    const st = states.get(sheet);
    if (!st) return;
    st.anim?.stop();
    clearTimeout(st.timer);
    st.watch?.disconnect();
    sheet.style.translate = '';
    sheet.style.removeProperty('transform');
    sheet.classList.remove('mzr-dragging');
    if (st.scrim) { st.scrim.style.opacity = ''; st.scrim.style.transition = ''; }
    states.delete(sheet);
}

// Ekrandaki anlık konumdan devral: açılış sürerken de tutulabilir
function takeOver(sheet) {
    let st = states.get(sheet);
    if (st) {
        st.anim?.stop();
        return st;
    }
    const cs = getComputedStyle(sheet);
    const y = cs.transform === 'none' ? 0 : new DOMMatrixReadOnly(cs.transform).m42;
    st = { y, h: sheet.offsetHeight + 24, scrim: scrimOf(sheet), anim: null, timer: 0, watch: null };
    states.set(sheet, st);
    sheet.classList.add('mzr-dragging');
    sheet.style.setProperty('transform', 'none', 'important');
    if (st.scrim) st.scrim.style.transition = 'none';
    paint(sheet, y);
    return st;
}

function settleOpen(sheet, velocity) {
    const st = states.get(sheet);
    st.anim = spring({
        from: st.y, to: 0, velocity,
        damping: Math.abs(velocity) > 250 ? 0.8 : 1,
        response: 0.32,
        onUpdate: y => paint(sheet, y),
        onDone: () => release(sheet)
    });
}

function dismiss(sheet, velocity) {
    const st = states.get(sheet);
    const host = hostOf(sheet);
    st.closing = true;
    // Kapanışı ekranın kendi kapatma akışı yapar (form temizliği, kaydırma kilidi vb.)
    scrimOf(sheet).click();
    if (reduced.matches) { release(sheet); return; }
    st.anim = spring({ from: st.y, to: st.h, velocity: Math.max(velocity, 0), response: 0.3, onUpdate: y => paint(sheet, y) });
    st.watch = new MutationObserver(() => { if (host.classList.contains('hidden')) release(sheet); });
    st.watch.observe(host, { attributes: true, attributeFilter: ['class'] });
    st.timer = setTimeout(() => {
        if (!states.has(sheet)) return;
        if (isOpen(sheet)) { st.closing = false; st.anim.stop(); settleOpen(sheet, 0); }   // kapatma reddedildi
        else release(sheet);
    }, 700);
}

function canScrollUp(target, sheet) {
    for (let el = target; el; el = el.parentElement) {
        if (el.scrollTop > 0) return true;
        if (el === sheet) return false;
    }
    return false;
}

function bindSheet(sheet) {
    let g = null;

    sheet.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1 || !isOpen(sheet)) { g = null; return; }
        const t = e.touches[0];
        const moving = states.get(sheet);
        g = {
            x: t.clientX, y: t.clientY, mode: 'wait', base: 0,
            blocked: canScrollUp(e.target, sheet) || !!e.target.closest('input[type="range"], .cursor-move'),
            trail: [{ y: t.clientY, t: e.timeStamp }]
        };
        if (moving && !moving.closing) {          // hareket halindeyken tutuldu
            takeOver(sheet);
            g.mode = 'drag';
            g.base = t.clientY - moving.y;
        }
    }, { passive: true });

    sheet.addEventListener('touchmove', (e) => {
        if (!g || g.mode === 'off') return;
        const t = e.touches[0];
        const dx = t.clientX - g.x;
        const dy = t.clientY - g.y;

        if (g.mode === 'wait') {
            if (g.blocked || e.touches.length > 1) { g.mode = 'off'; return; }
            const down = dy > 0 && dy >= Math.abs(dx);
            if (down && e.cancelable) e.preventDefault();
            if (Math.hypot(dx, dy) < SLOP) return;
            if (!down) { g.mode = 'off'; return; }
            const st = takeOver(sheet);
            g.mode = 'drag';
            g.base = g.y + SLOP - st.y;           // tutulan nokta parmağın altında kalır
        }

        if (e.cancelable) e.preventDefault();
        g.trail.push({ y: t.clientY, t: e.timeStamp });
        if (g.trail.length > 8) g.trail.shift();
        const st = states.get(sheet);
        if (!st) { g.mode = 'off'; return; }
        const raw = t.clientY - g.base;
        paint(sheet, raw >= 0 ? raw : -rubberband(-raw, st.h * 0.4));
    }, { passive: false });

    const end = (e) => {
        if (!g || g.mode !== 'drag') { g = null; return; }
        const now = e.timeStamp;
        // Son ~100 ms; olaylar seyrek geldiyse en az son iki nokta. Parmak durup bekledi ise hız yok.
        const rested = now - g.trail[g.trail.length - 1].t > 90;
        const recent = g.trail.filter(p => now - p.t < 100);
        const pts = rested ? [] : (recent.length > 1 ? recent : g.trail.slice(-2));
        g = null;
        const st = states.get(sheet);
        if (!st) return;
        const a = pts[0], b = pts[pts.length - 1];
        const velocity = a && b && b.t > a.t ? ((b.y - a.y) / (b.t - a.t)) * 1000 : 0;
        const goesDown = e.type !== 'touchcancel' && st.y > 0 && velocity > -50 && st.y + project(velocity) > st.h * 0.5;
        if (goesDown) dismiss(sheet, velocity);
        else settleOpen(sheet, velocity);
    };
    sheet.addEventListener('touchend', end, { passive: true });
    sheet.addEventListener('touchcancel', end, { passive: true });
}

// Sonradan gelen ekranların pencereleri de sürüklenebilsin diye screen.js de çağırır
export const bindSheets = (root) => root.querySelectorAll(SHEETS).forEach(bindSheet);

// ---------- Basma tepkisi ----------
// Tarayıcının :active gecikmesini beklemeden, parmak değdiği karede başlar.
function bindPress() {
    const PRESS = 'button, .nav-tab, .interactive-card, .tool-card-item, .mzr-press';
    let el = null, x = 0, y = 0;
    const clear = () => { el?.classList.remove('is-pressed'); el = null; };
    document.addEventListener('pointerdown', (e) => {
        clear();
        if (!e.isPrimary) return;
        const hit = e.target.closest?.(PRESS);
        if (!hit || hit.disabled) return;
        el = hit; x = e.clientX; y = e.clientY;
        el.classList.add('is-pressed');
    }, { passive: true });
    document.addEventListener('pointermove', (e) => {
        if (el && Math.hypot(e.clientX - x, e.clientY - y) > 12) clear();
    }, { passive: true });
    ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, clear, { passive: true }));
}

// ---------- Başlık ----------
function bindHeader() {
    const scroller = document.getElementById('app-container');
    if (!scroller) return;
    const sync = () => scroller.classList.toggle('is-scrolled', scroller.scrollTop > 6);
    scroller.addEventListener('scroll', sync, { passive: true });
    document.addEventListener('viewChanged', sync);
    // Kendi içinde kayan tam ekran görünümler (egzersiz detayı)
    document.addEventListener('scroll', (e) => {
        const view = e.target !== scroller && e.target.closest?.('.view.fixed');
        if (view && (e.target === view || e.target.matches('main'))) view.classList.toggle('is-scrolled', e.target.scrollTop > 6);
    }, { passive: true, capture: true });
}

// ---------- Alt çubuk göstergesi ----------
function bindNavIndicator() {
    const nav = document.getElementById('main-bottom-navbar');
    if (!nav) return;
    const dot = document.createElement('div');
    dot.className = 'nav-indicator';
    nav.prepend(dot);
    let shown = false, last = null;
    const move = () => {
        const tab = nav.querySelector('.nav-tab.is-active');
        if (!tab || !nav.offsetWidth) { dot.style.opacity = '0'; shown = false; return; }
        const n = nav.getBoundingClientRect(), r = tab.getBoundingClientRect();
        if (!shown) dot.style.transition = 'opacity 0.2s ease';     // ilk belirişte kayma
        dot.style.translate = `${r.left - n.left + r.width / 2 - 26}px ${r.top - n.top + r.height / 2 - 24}px`;
        dot.style.opacity = '1';
        if (!shown) { void dot.offsetWidth; dot.style.transition = ''; }
        shown = true;
        if (last && last !== tab) pop(tab.querySelector('.material-symbols-rounded'), 0.88);
        last = tab;
    };
    document.addEventListener('viewChanged', move);
    window.addEventListener('resize', move, { passive: true });
    new MutationObserver(move).observe(nav, { attributes: true, attributeFilter: ['class'] });
    move();
}

// ---------- Ekran geçişi ----------
// Alt sekmeler yer değiştirir (yalnızca belirme). İç ekranlar sağdan gelir.
// Her ekranın bu oturumdaki ilk açılışında kutuları sırayla oturur; sonraki açılışlar hızlıdır.
// Geri dönüşte kaydırma yok: iOS kenar hareketi zaten kendi animasyonunu yapar.
// Aynı başlık altındaki sekmeler de yalnızca belirir
const TWINS = [['view-english', 'view-reading', 'view-tasks'], ['view-books', 'view-movies']];
const twins = (a, b) => TWINS.some(set => set.includes(a) && set.includes(b));
function bindViewTransitions() {
    const roots = new Set(['view-dashboard', 'view-workout', 'view-finance', 'view-shopping']);
    let current = null;
    let back = false;
    const opened = new Set();
    const QUIET = /^view-(game|active-session|reader|stretch-player|reading-session|english-play)$/;     // tam ekran işler
    window.addEventListener('popstate', () => { back = true; }, true);
    document.addEventListener('viewChanged', (e) => {
        const id = e.detail?.viewId;
        const el = document.getElementById(id);
        const first = current === null;
        const same = current === id;
        const slide = !back && !roots.has(id) && !twins(id, current) && !reduced.matches;
        const prev = current;
        current = id;
        back = false;
        if (!el || same || !el.animate) return;
        const fresh = !opened.has(id) && !QUIET.test(id) && !twins(id, prev);
        opened.add(id);
        if (fresh) enter(el);
        if (first) return;
        el.animate(
            slide && !fresh ? [{ opacity: 0, transform: 'translateX(28px)' }, { opacity: 1, transform: 'none' }]
                  : [{ opacity: 0 }, { opacity: 1 }],
            slide && !fresh ? { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
                  : { duration: 160, easing: 'ease-out' }
        );
    });
}

export function initFluid() {
    initMotion();
    bindPress();
    bindSheets(document);
    bindHeader();
    bindNavIndicator();
    bindViewTransitions();
}
