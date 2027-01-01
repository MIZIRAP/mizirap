// Tek pencere sistemi: uygulamadaki her pencere aynı kabuğu (index.html > PENCERELER), aynı açılış,
// aynı kapanış ve aynı sürükleme davranışını (fluid.js) kullanır. Veri okumaz/yazmaz.
//
// Kabuk: .mzr-modal > .mzr-scrim + .mzr-sheet > .mzr-grab + .mzr-head + .mzr-body + .mzr-foot
// Kapatma her zaman karartmaya (.mzr-scrim) tıklanarak tetiklenir; ekranların kendi temizliği orada çalışır.

const CLOSE_MS = 340;
const stack = [];

const resolve = (ref) => (typeof ref === 'string' ? document.getElementById(ref) : ref);

function syncStack() {
    document.body.classList.toggle('mzr-sheet-open', stack.length > 0);
    stack.forEach((host, i) => {
        host.style.zIndex = String(200 + i * 10);
        host.classList.toggle('is-behind', i < stack.length - 1);
    });
}

/** Açılan ve kapanan pencereyi haber verir (cling.js, day.js dinler) */
const tell = (host, open) => document.dispatchEvent(new CustomEvent('mizirap:sheet', { detail: { host, open } }));

export function isSheetOpen(ref) {
    return Boolean(resolve(ref)?.classList.contains('is-open'));
}

export function openSheet(ref) {
    const host = resolve(ref);
    if (!host || host.classList.contains('is-open')) return;
    clearTimeout(host._sheetTimer);
    host.classList.remove('hidden');
    host._openedAt = performance.now();
    stack.push(host);
    syncStack();
    const body = host.querySelector('.mzr-body');
    if (body) body.scrollTop = 0;
    void host.offsetWidth;              // geçişin kapalı konumdan başlaması için
    host.classList.add('is-open');
    tell(host, true);
}

export function closeSheet(ref, onHidden) {
    const host = resolve(ref);
    if (!host) return;
    if (host.contains(document.activeElement)) document.activeElement.blur();
    const at = stack.indexOf(host);
    if (at >= 0) stack.splice(at, 1);
    host.classList.remove('is-open', 'is-behind');
    syncStack();
    if (at >= 0) tell(host, false);
    clearTimeout(host._sheetTimer);
    host._sheetTimer = setTimeout(() => {
        host.classList.add('hidden');
        if (onHidden) onHidden();
    }, CLOSE_MS);
}

function dismissTop() {
    stack[stack.length - 1]?.querySelector('.mzr-scrim')?.click();
}

// ---------- Uyarı / onay / soru penceresi ----------
let dialogEl = null;
let queue = Promise.resolve();

function buildDialog() {
    dialogEl = document.createElement('div');
    dialogEl.id = 'mzr-dialog';
    dialogEl.className = 'mzr-modal hidden';
    dialogEl.setAttribute('role', 'alertdialog');
    dialogEl.setAttribute('aria-modal', 'true');
    dialogEl.setAttribute('aria-labelledby', 'mzr-dialog-title');
    dialogEl.innerHTML = `
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet" id="mzr-dialog-content">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="mzr-dialog-title"></h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <p class="mzr-text"></p>
                <input class="mzr-input" autocomplete="off">
            </div>
            <div class="mzr-foot">
                <button type="button" class="mzr-btn mzr-secondary"></button>
                <button type="button" class="mzr-btn"></button>
            </div>
        </div>`;
    document.body.appendChild(dialogEl);
}

function runDialog({ title, message, ok = 'Tamam', cancel = null, danger = false, input = null }) {
    return new Promise((done) => {
        const $ = (s) => dialogEl.querySelector(s);
        const [cancelBtn, okBtn] = dialogEl.querySelectorAll('.mzr-foot button');
        const field = $('.mzr-input');
        $('h2').textContent = title;
        $('.mzr-text').textContent = message;
        field.classList.toggle('hidden', !input);
        field.type = input?.type || 'text';
        field.value = '';
        field.setAttribute('aria-label', message);
        cancelBtn.classList.toggle('hidden', !cancel);
        cancelBtn.textContent = cancel || '';
        okBtn.textContent = ok;
        okBtn.className = `mzr-btn ${danger ? 'mzr-danger' : 'mzr-primary'}`;

        let settled = false;
        const finish = (accepted) => {
            if (settled) return;
            settled = true;
            const value = field.value;
            field.value = '';
            closeSheet(dialogEl, () => done(input ? (accepted ? value : null) : accepted));
        };
        okBtn.onclick = () => finish(true);
        cancelBtn.onclick = () => finish(false);
        $('.mzr-scrim').onclick = () => finish(false);
        field.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); finish(true); } };
        openSheet(dialogEl);
        if (input) setTimeout(() => field.focus({ preventScroll: true }), 80);
    });
}

function enqueue(options) {
    const run = queue.then(() => runDialog(options));
    queue = run.catch(() => {});
    return run;
}

export const showAlert = (message, title = 'Bilgi') =>
    enqueue({ title, message: String(message ?? '') });

export const showConfirm = (message, { title = 'Emin misin?', ok = 'Sil', cancel = 'Vazgeç', danger = true } = {}) =>
    enqueue({ title, message, ok, cancel, danger });

export const showPrompt = (message, { title = 'Onay', type = 'text', ok = 'Devam', cancel = 'Vazgeç', danger = false } = {}) =>
    enqueue({ title, message, ok, cancel, danger, input: { type } });

// Uyarı metninden başlık: hata mı, eksik bilgi mi, haber mi?
function alertTitle(message) {
    const t = String(message ?? '').toLocaleLowerCase('tr-TR');
    if (/başarıyla/.test(t)) return 'Tamamlandı';
    if (/çevrimdışı/.test(t)) return 'Çevrimdışı';
    if (/hata|başarısız|edilemedi|eklenemedi|kaydedilemedi|değiştirilemedi|oluşturulamadı|okunamadı|işlenemedi|bulunamadı|geçersiz|error/.test(t)) return 'Bir sorun var';
    if (/^lütfen|girmelisin|eklemelisin|seç\b|gir\b/.test(t)) return 'Eksik bilgi';
    return 'Bilgi';
}

// ---------- Kurulum ----------
// Karartmaya dokununca arkadaki sayfa kaymaz
export const bindScrims = (root) => root.querySelectorAll('.mzr-scrim').forEach(s =>
    s.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }));

let ready = false;
export function initSheets() {
    if (ready) return;
    ready = true;
    buildDialog();

    // ✕ düğmesi: pencerenin kendi kapatma yolunu çalıştırır
    document.addEventListener('click', (e) => {
        const btn = e.target.closest?.('[data-sheet-close]');
        if (btn) btn.closest('.mzr-modal')?.querySelector('.mzr-scrim')?.click();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && stack.length) { e.preventDefault(); dismissTop(); }
    });
    bindScrims(document);

    // Başka ekrana geçilince açık pencere kalmaz (geri hareketi dahil). Az önce açılan, uyarı ve asistan hariç.
    document.addEventListener('viewChanged', () => {
        const now = performance.now();
        [...stack].forEach(host => {
            if (host === dialogEl || host.id === 'ai-chat-panel' || now - host._openedAt < 700) return;
            host.querySelector('.mzr-scrim')?.click();
        });
    });

    // Klavye açılınca pencere onun üstünde kalır; asistan paneli kendi hesabını yapar
    const vv = window.visualViewport;
    if (vv) {
        const sync = () => {
            const root = document.documentElement;
            const covered = window.innerHeight - vv.height;
            if (stack.length && covered > 100) {
                root.style.setProperty('--kb', `${Math.max(0, Math.round(window.innerHeight - vv.offsetTop - vv.height))}px`);
                root.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
                requestAnimationFrame(() => document.activeElement?.closest?.('.mzr-body') && document.activeElement.scrollIntoView({ block: 'nearest' }));
            } else {
                root.style.removeProperty('--kb');
                root.style.removeProperty('--vvh');
            }
        };
        vv.addEventListener('resize', sync);
        vv.addEventListener('scroll', sync);
    }

    window.alert = (message) => { showAlert(message, alertTitle(message)); };
}

window.openSheet = openSheet;
window.closeSheet = closeSheet;
window.showConfirm = showConfirm;
