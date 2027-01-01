// Tını alttan açılan pencerelerin kenarına elleriyle tutunup bakar; yazarken yazdığını izler, şifrede gözünü kapatır.
// Üstte yer yoksa, oyun ve alıştırma ekranlarında ya da sohbet açıkken çıkmaz. Pencereyi sheet.js haber verir.
const ROOM = 104, QUIET = ['view-game', 'view-active-session', 'view-stretch-player', 'view-reading-session', 'view-english-play', 'view-reader'];
const W = 150, UP = 132, DOWN = 36, SIZE = 42;        // çizim alanı: kenarın üstü ve altı (px)
let module = null, now = null;                        // now: { host, sheet, box, tini, until, frame, watch }

const quiet = () => document.body.classList.contains('ai-chat-open') || QUIET.some(id => { const v = document.getElementById(id); return v && !v.classList.contains('hidden'); });

/** Pencere kayarken, sürüklenirken, klavyeyle yükselirken kenarını izler; durunca döngü de durur */
function follow() {
    if (!now?.box) return;
    const r = now.sheet.getBoundingClientRect(), t = performance.now();
    if (Math.abs(r.top - now.top) > 0.3 || Math.abs(r.right - now.right) > 0.3) { now.top = r.top; now.right = r.right; now.until = Math.max(now.until, t + 260); }
    now.box.style.transform = `translate(${Math.round((r.right - r.width * 0.3 - W / 2) * 10) / 10}px, ${Math.round((r.top - UP) * 10) / 10}px)`;
    now.box.style.opacity = r.top < ROOM - 12 ? '0' : '1';
    now.frame = t < now.until ? requestAnimationFrame(follow) : 0;
}
function wake(ms = 500) { if (!now?.box) return; now.until = Math.max(now.until, performance.now() + ms); if (!now.frame) now.frame = requestAnimationFrame(follow); }

function leave() {
    if (!now) return;
    const old = now;
    now = null;
    cancelAnimationFrame(old.frame);
    clearTimeout(old.timer);
    old.watch?.disconnect();
    old.tini?.release();
    old.box?.remove();
}
function enter(host) {
    leave();
    const sheet = host.querySelector(':scope > .mzr-sheet');
    if (!sheet || !module || host.id === 'ai-chat-panel' || quiet()) return;
    const mine = now = { host, sheet, top: 0, right: 0, until: 0, frame: 0 };
    // Pencere yerine oturunca arkasından yükselir
    mine.timer = setTimeout(() => {
        if (now !== mine || !host.classList.contains('is-open') || sheet.getBoundingClientRect().top < ROOM) return;
        mine.box = document.createElement('div');
        mine.box.className = 'tini-cling';
        mine.box.setAttribute('aria-hidden', 'true');
        host.append(mine.box);
        mine.tini = module.mount(mine.box, { pose: 'cling' });
        const at = { x: W / 2, base: DOWN, s: SIZE };
        mine.tini.spot(at, { ...at, base: DOWN - SIZE * 2.4 });
        if (host.querySelector('.mzr-danger:not(.hidden)') && host.id === 'mzr-dialog') mine.tini.state('sad');
        if (host.contains(document.activeElement)) greet(document.activeElement);      // alan, Tını gelmeden seçilmiş olabilir
        mine.watch = new ResizeObserver(() => wake());
        mine.watch.observe(sheet);
        wake();
    }, 400);
}

function greet(el) { if (!el.matches('input, textarea, select')) return; now.tini.state(el.type === 'password' || 'shy' in el.dataset ? 'shy' : 'idle'); typing(el); }
const field = (e) => now?.tini && now.host.contains(e.target) && e.target.matches?.('input, textarea, select') ? e.target : null;
function typing(el) {
    // Yazı ilerledikçe gözleri de soldan sağa gider
    const text = /^(checkbox|radio|range|date|time|file)$/.test(el.type) ? null : String(el.value || '');
    now.tini.look(text === null ? 0 : -0.9 + Math.min(1, (text.length % 26) / 26) * 1.5, 1);
    now.tini.pluck(0.3);
}
let bound = false;
export function startCling(tiniModule) {
    module = tiniModule;
    if (bound) return;
    bound = true;
    document.addEventListener('mizirap:sheet', ({ detail: { host, open } }) => {
        if (open) enter(host);
        else if (now?.host === host) { const mine = now; wake(900); setTimeout(() => { if (now === mine) leave(); }, 330); }
    });
    document.addEventListener('focusin', (e) => { const el = field(e); if (!el) return; greet(el); wake(900); });
    document.addEventListener('input', (e) => { const el = field(e); if (el) greet(el); });
    for (const name of ['touchstart', 'touchmove']) document.addEventListener(name, () => wake(700), { passive: true });
    window.addEventListener('resize', () => wake(700));
    window.visualViewport?.addEventListener('resize', () => wake(700));
}
