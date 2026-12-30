// Ortak hareketler: ekran girişi, bölümlü seçicinin kayan parçası, büyüyen çubuklar ve onay vuruşu.
// Yalnızca translate / scale / opacity oynatır. Veri okumaz. Azaltılmış harekette hiçbiri çalışmaz.
// Yeni hareket gerekirse buradakini kullan; süre ve eğri buradan gelir (style.css --ease-out ile aynı).

const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const still = (el) => calm.matches || !el?.animate;

/** Kısa onay vuruşu: işaretlenen kutu, artan değer, seçilen sekme */
export function pop(el, from = 0.86) {
    if (still(el)) return;
    el.animate([{ scale: from }, { scale: 1.06, offset: 0.55 }, { scale: 1 }], { duration: 260, easing: EASE });
}

/** Yazıyı değiştirir; sayı gerçekten değiştiyse vurgular (ilk çizimde değil) */
export function setValue(el, text) {
    const next = String(text), old = el.dataset.shown;
    el.textContent = next;
    el.dataset.shown = next;
    if (old !== undefined && old !== next) pop(el, 0.94);
}

/** Çubuk ya da eğri: önceki orandan (0-1) yenisine büyür. axis: 'x' soldan, 'y' alttan */
export function grow(el, { from = 0, to = 1, axis = 'y', delay = 0 } = {}) {
    if (still(el) || !to || from === to) return;
    const k = Math.max(0, from / to);
    el.style.transformOrigin = axis === 'x' ? '0 50%' : '50% 100%';
    el.animate([{ scale: axis === 'x' ? `${k} 1` : `1 ${k}` }, { scale: '1 1' }], { duration: 420, delay, easing: EASE, fill: 'backwards' });
}

/** Yerinde değişen içerik (ay, süzgeç) sertçe atlamaz, belirir */
export function settle(el) {
    if (still(el)) return;
    el.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
}

/** Sekme değişince altındaki içerik, seçilen yöne göre kısa bir mesafeden gelir */
function pan(seg, dir) {
    if (!dir) return;
    let at = seg;
    while (at && !at.nextElementSibling && !at.parentElement?.matches('.view, main')) at = at.parentElement;
    for (let el = at?.nextElementSibling; el; el = el.nextElementSibling) {
        if (el.offsetHeight) el.animate([{ opacity: 0, translate: `${dir * 18}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 260, easing: EASE });
    }
}

/** Ekranın kutuları sırayla yerine oturur. Yalnızca görünen ilk kutular; sonradan gelenler beklemez */
export function enter(view) {
    const main = view?.querySelector('main');
    if (still(main)) return;
    const parts = [...main.children].flatMap(el => el.matches('.grid, .lib-lists') || (main.childElementCount < 3 && el.childElementCount > 1 && !el.matches('.mzr-card, .mzr-group, button')) ? [...el.children] : [el]);
    const seen = parts.filter(el => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top < window.innerHeight; }).slice(0, 9);
    let delay = 0;
    seen.forEach((el, i) => {
        el.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 300, delay, easing: EASE, fill: 'backwards' });
        delay += Math.max(14, 40 - i * 5);       // aralık giderek kısalır, toplam bekleme 0,25 sn'yi geçmez
    });
}

// ---------- Bölümlü seçici ----------
// Seçili parça, eski yerinden yenisine kayar. Sınıfı ekranın kendi kodu değiştirir (kimi baştan çizer);
// burada yalnızca önceki ve sonraki yer ölçülüp araya geçici bir parça konur.
const ON = 'button.is-on, input:checked + span';
const boxOf = (seg) => {
    const thumb = seg.querySelector(':scope > .seg-thumb') || seg.querySelector(ON);
    if (!thumb) return null;
    const a = seg.getBoundingClientRect(), b = thumb.getBoundingClientRect();
    return b.width ? { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height } : null;
};
function slide(seg, from) {
    seg.querySelector(':scope > .seg-thumb')?.remove();
    seg.classList.remove('is-sliding');
    const to = boxOf(seg);
    if (!to || (Math.abs(to.x - from.x) < 1 && Math.abs(to.w - from.w) < 1)) return;
    const thumb = document.createElement('i');
    thumb.className = 'seg-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    thumb.style.width = `${to.w}px`;
    thumb.style.height = `${to.h}px`;
    seg.append(thumb);
    seg.classList.add('is-sliding');
    const at = (b) => ({ transform: `translate(${b.x}px, ${b.y}px) scaleX(${b.w / to.w})` });
    const end = () => { if (thumb.isConnected) { thumb.remove(); seg.classList.remove('is-sliding'); } };
    const run = thumb.animate([at(from), at(to)], { duration: 220, easing: EASE, fill: 'both' });
    run.onfinish = end;
    run.oncancel = end;
}
// Seçici yeniden çizildiyse ya da kardeş ekrana geçildiyse yenisini bulur
function successor({ seg, root, order, tabs }) {
    if (seg.isConnected && seg.offsetWidth) return seg;
    if (tabs) return [...document.querySelectorAll('.view:not(.hidden) .view-tabs')].find(s => s.offsetWidth) || null;
    return root?.querySelectorAll('.mzr-seg')[order] || null;
}
const TABS = '.view-tabs, #meds-subtabs, #stretch-tabs, #shop-tabs';       // altındaki bütün içeriği değiştirenler
function bindSegments() {
    // Eski yer parmak değince ölçülür: tıklama geldiğinde radyo düğmesi çoktan değişmiş olur.
    // Klavyeyle seçimde pointerdown yoktur, hareket de olmaz.
    let held = null;
    document.addEventListener('pointerdown', (e) => {
        const seg = calm.matches ? null : e.target.closest?.('.mzr-seg');
        const from = seg && boxOf(seg);
        const root = from && seg.closest('.view, .mzr-modal');
        held = root ? { seg, from, root, order: [...root.querySelectorAll('.mzr-seg')].indexOf(seg), tabs: seg.classList.contains('view-tabs') } : null;
    }, { capture: true, passive: true });
    document.addEventListener('click', (e) => {
        if (!held || e.target.closest?.('.mzr-seg') !== held.seg) return;
        const was = held;
        held = null;
        requestAnimationFrame(() => {
            const next = successor(was);
            if (!next) return;
            slide(next, was.from);
            if (next.matches(TABS)) {
                const to = next.querySelector(ON)?.getBoundingClientRect().left - next.getBoundingClientRect().left;
                pan(next, Math.sign(Math.round(to - was.from.x)) || 0);
            }
        });
    }, true);
}

/** Programatik ya da kaydırmayla sekme değişirken seçiciyi ve içeriği yönüne göre kaydırır */
export function slideTab(seg, step, change) {
    const from = !calm.matches && seg ? boxOf(seg) : null;
    const root = seg?.closest('.view, .mzr-modal') || null;
    const was = from && root ? { seg, from, root, order: [...root.querySelectorAll('.mzr-seg')].indexOf(seg), tabs: seg.classList.contains('view-tabs') } : null;
    const res = change();
    if (!was) return res;
    const finish = () => requestAnimationFrame(() => {
        const next = successor(was);
        if (!next) return;
        slide(next, was.from);
        if (next.matches(TABS)) {
            const to = next.querySelector(ON)?.getBoundingClientRect().left - next.getBoundingClientRect().left;
            pan(next, Math.sign(Math.round(to - was.from.x)) || Math.sign(step) || 0);
        }
    });
    if (res && typeof res.then === 'function') res.then(finish, () => {});
    else finish();
    return res;
}

export function initMotion() {
    bindSegments();
    document.addEventListener('change', (e) => {
        if (e.target.matches?.('input[type="checkbox"]:not(.mzr-switch):not(.sr-only)') && e.target.checked) pop(e.target);
    });
}
