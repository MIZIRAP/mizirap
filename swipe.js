// Sola kaydırınca arkasındaki düğmeleri açan liste satırı. Bütün listeler bunu kullanır.
// Aynı anda tek satır açık kalır; dikey kaydırma satırı oynatmaz. Düğmelerin yeri ve boyu her listede aynıdır.

const SLOP = 8;          // yön kararı için eşik (px)
let openRow = null;      // { card, close }
let closedPointer = null; // açık satırı kapatan dokunuş sekme de değiştirmesin

const rubber = (over) => over * 0.25;

function makeSwipe(card, width) {
    let base = 0;        // satırın durduğu yer: 0 ya da -width
    let x = 0;
    let start = null;    // { px, py, id, t }
    let axis = null;
    let last = null;
    let moved = false;

    card.style.touchAction = 'pan-y';

    const paint = (value, animate) => {
        x = value;
        card.style.transition = animate ? 'transform 0.35s cubic-bezier(0.32, 0.72, 0, 1)' : 'none';
        card.style.transform = value ? `translateX(${value}px)` : '';
    };
    const row = { card, open: () => settle(true), close: () => settle(false) };
    function settle(open) {
        base = open ? -width : 0;
        paint(base, true);
        if (open) {
            if (openRow && openRow !== row) openRow.close();
            openRow = row;
        } else if (openRow === row) {
            openRow = null;
        }
    }

    card.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        start = { px: e.clientX, py: e.clientY, id: e.pointerId };
        last = { px: e.clientX, t: e.timeStamp, v: 0 };
        axis = null;
        moved = false;
    });
    card.addEventListener('pointermove', (e) => {
        if (!start || e.pointerId !== start.id) return;
        const dx = e.clientX - start.px;
        const dy = e.clientY - start.py;
        if (!axis) {
            if (Math.hypot(dx, dy) < SLOP) return;
            if (Math.abs(dx) > Math.abs(dy)) {
                // Sekme kaydırılan ekranda kapalı satırı sağa çekmek satırı oynatmaz, sekmeye bırakılır
                if (base === 0 && dx > 0 && card.closest('[data-swipe-tabs]')) { axis = 'y'; moved = true; return; }
                axis = 'x';
                moved = true;
                try { card.setPointerCapture(e.pointerId); } catch { /* işaretçi bırakılmış olabilir */ }
            } else {
                axis = 'y';
                moved = true;
            }
        }
        if (axis !== 'x') return;
        const dt = e.timeStamp - last.t;
        if (dt > 0) last = { px: e.clientX, t: e.timeStamp, v: (e.clientX - last.px) / dt };
        let next = base + dx;
        if (next > 0) next = rubber(next);
        if (next < -width) next = -width + rubber(next + width);
        paint(next, false);
    });
    const end = (e) => {
        if (!start || e.pointerId !== start.id) return;
        start = null;
        if (axis !== 'x') return;
        // Bırakma hızı sonucu belirler: kısa ve hızlı bir hareket de yeter
        settle(x + last.v * 120 < -width / 2);
    };
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', end);

    // Kaydırmanın ardından gelen dokunuş satırı seçmez; açık satıra dokunmak yalnızca kapatır
    card.addEventListener('click', (e) => {
        if (!moved && base === 0) return;
        const wasOpen = base !== 0;
        if (!moved && wasOpen) settle(false);
        moved = false;
        e.preventDefault();
        e.stopImmediatePropagation();
    }, true);

    return row;
}

document.addEventListener('pointerdown', (e) => {
    if (!openRow) return;
    if (!openRow.card.isConnected) { openRow = null; return; }
    if (!openRow.card.parentElement.contains(e.target)) {
        closedPointer = e.pointerId;
        openRow.close();
    }
}, true);

const BTN = 44;          // style.css .swipe-btn ile aynı
const GAP = 8;
const EDGE = 12;
const ACTIONS = [        // soldan sağa; silme her zaman en sağda durur
    ['onCopy', 'content_copy', 'Kopyala', 'bg-blue'],
    ['onEdit', 'edit', 'Düzenle', 'bg-blue'],
    ['onDelete', 'delete', 'Sil', 'bg-red']
];

// Satır önce kapanır, sonra silinir. Silme olmazsa satır geri gelir.
function collapse(row, done) {
    if (!row.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
    row.style.overflow = 'hidden';
    const anim = row.animate(
        [{ height: `${row.offsetHeight}px`, opacity: 1 }, { height: '0px', opacity: 0, marginBlock: '0px' }],
        { duration: 220, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' });
    anim.onfinish = () => {
        done();
        setTimeout(() => { anim.cancel(); row.style.overflow = ''; }, 1500);
    };
}

/**
 * Kartı kaydırılabilir satıra çevirir. Kart sayfadaysa yerinde sarılır.
 * @param {HTMLElement} card
 * @param {{ onCopy?: Function, onEdit?: Function, onDelete?: Function }} handlers
 * @returns {HTMLElement} listeye eklenecek satır
 */
export function swipeRow(card, handlers) {
    const row = document.createElement('div');
    row.className = 'swipe-row';
    card.replaceWith(row);
    const box = document.createElement('div');
    box.className = 'swipe-actions';
    const shown = ACTIONS.filter(([key]) => handlers[key]);
    const swipe = makeSwipe(card, EDGE * 2 + shown.length * BTN + (shown.length - 1) * GAP);
    shown.forEach(([key, icon, label, color]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `swipe-btn ${color}`;
        btn.setAttribute('aria-label', label);
        btn.innerHTML = `<span class="material-symbols-rounded">${icon}</span>`;
        btn.onclick = () => {
            if (key === 'onDelete') {
                btn.disabled = true;
                collapse(row, () => { btn.disabled = false; swipe.close(); handlers.onDelete(); });
            } else {
                swipe.close();
                handlers[key]();
            }
        };
        box.appendChild(btn);
    });
    // Klavyeyle gelindiğinde düğmeler kartın altında kalmasın
    box.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) swipe.open(); });
    row.append(box, card);
    return row;
}

// ---------- Yatay sekme kaydırma ----------
const TAB_SLOP = 12;
const tabHandlers = new WeakMap();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** Yatay kaydırmanın hangi yöne sekme değiştireceğini belirler: 1 (sonraki), -1 (önceki) ya da 0 */
export function tabSwipeDir(dx, dy, v = 0) {
    if (Math.abs(dx) <= Math.abs(dy) * 1.15) return 0;
    if (Math.abs(v) >= 0.35 && Math.sign(v) !== Math.sign(dx)) return 0;
    const far = Math.abs(dx) >= 48;
    const flick = Math.abs(dx) >= 24 && Math.abs(v) >= 0.35;
    return far || flick ? (dx < 0 ? 1 : -1) : 0;
}

function canScrollX(target, stopAt) {
    for (let el = target; el && el !== stopAt; el = el.parentElement) {
        if (el.scrollWidth > el.clientWidth + 1) {
            const ox = getComputedStyle(el).overflowX;
            if (ox === 'auto' || ox === 'scroll') return true;
        }
    }
    return false;
}

/**
 * Ekranda sağa sola kaydırarak sekmeler arasında geçiş sağlar.
 * Yatay kayan şeritler, açık pencereler, metin alanları ve sola çekilen satırlar etkilenmez.
 * @param {HTMLElement} view
 * @param {{ canStep?: (dir: 1|-1) => boolean, content?: () => HTMLElement|null, onStep: (dir: 1|-1) => boolean|void }} handlers
 */
export function swipeTabs(view, handlers) {
    if (!view) return;
    const already = tabHandlers.has(view);
    tabHandlers.set(view, handlers);
    view.dataset.swipeTabs = '1';
    if (already) return;

    let start = null;
    let last = null;
    let axis = null;
    let dragEl = null;
    let dragOffset = 0;
    let swiped = false;
    let swipeTimer = 0;

    const clearSwipedLater = () => {
        clearTimeout(swipeTimer);
        swipeTimer = setTimeout(() => { swiped = false; }, 400);
    };
    const resetDrag = (animate) => {
        if (!dragEl) return;
        const el = dragEl, was = dragOffset;
        dragEl = null;
        dragOffset = 0;
        el.style.translate = '';
        if (animate && was && !reducedMotion.matches && el.animate) {
            el.animate([{ translate: `${was}px 0` }, { translate: '0 0' }], { duration: 180, easing: 'ease-out' });
        }
    };

    view.addEventListener('pointerdown', (e) => {
        if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
        if (openRow || closedPointer === e.pointerId) { closedPointer = null; return; }
        if (document.querySelector('.mzr-modal.is-open')) return;
        if (e.target.closest('input, textarea, select, [contenteditable]')) return;
        // iOS sol kenar geri hareketiyle çakışmasın
        if (e.pointerType === 'touch' && e.clientX < 20) return;
        if (canScrollX(e.target, view)) return;
        start = { px: e.clientX, py: e.clientY, id: e.pointerId, inRow: Boolean(e.target.closest('.swipe-row')) };
        last = { px: e.clientX, t: e.timeStamp, v: 0 };
        axis = null;
    });

    view.addEventListener('pointermove', (e) => {
        if (!start || e.pointerId !== start.id) return;
        const dx = e.clientX - start.px;
        const dy = e.clientY - start.py;
        if (!axis) {
            if (Math.hypot(dx, dy) < TAB_SLOP) return;
            if (Math.abs(dx) > Math.abs(dy) * 1.25) {
                // Sola çekilen liste satırı kendi düğmelerini açar
                if (start.inRow && dx < 0) { start = null; return; }
                axis = 'x';
                const cfg = tabHandlers.get(view);
                dragEl = cfg?.content?.() || null;
                try { view.setPointerCapture(e.pointerId); } catch { /* işaretçi bırakılmış olabilir */ }
            } else {
                axis = 'y';
                return;
            }
        }
        if (axis !== 'x') return;
        const dt = e.timeStamp - last.t;
        if (dt > 0) last = { px: e.clientX, t: e.timeStamp, v: (e.clientX - last.px) / dt };
        const cfg = tabHandlers.get(view);
        const dir = dx < 0 ? 1 : -1;
        if (dragEl && !reducedMotion.matches) {
            dragOffset = !cfg?.canStep || cfg.canStep(dir) ? Math.max(-36, Math.min(36, dx * 0.25)) : 0;
            dragEl.style.translate = dragOffset ? `${dragOffset}px 0` : '';
        }
    });

    // Yatay sekme kaydırması kilitlenince sayfa dikey titremesin
    view.addEventListener('touchmove', (e) => {
        if (!start || e.touches.length !== 1) return;
        if (axis === 'x' && e.cancelable) { e.preventDefault(); return; }
        if (!axis) {
            const t = e.touches[0];
            const dx = t.clientX - start.px;
            const dy = t.clientY - start.py;
            if (Math.hypot(dx, dy) >= TAB_SLOP && Math.abs(dx) > Math.abs(dy) * 1.25 && !(start.inRow && dx < 0) && e.cancelable) {
                e.preventDefault();
            }
        }
    }, { passive: false });

    // Masaüstünde bağlantı üstünden yatay sürüklerken tarayıcı bağlantıyı tutmasın
    view.addEventListener('dragstart', (e) => {
        if (start) e.preventDefault();
    });

    const finish = (e) => {
        if (!start || e.pointerId !== start.id) return;
        const dx = e.clientX - start.px;
        const dy = e.clientY - start.py;
        const wasX = axis === 'x';
        const v = last?.v || 0;
        start = null;
        axis = null;
        if (!wasX) { resetDrag(false); return; }
        const cfg = tabHandlers.get(view);
        const dir = e.type === 'pointercancel' ? 0 : tabSwipeDir(dx, dy, v);
        if (dir && (!cfg?.canStep || cfg.canStep(dir))) {
            resetDrag(false);
            swiped = true;
            clearSwipedLater();
            cfg?.onStep?.(dir);
        } else {
            resetDrag(true);
            if (Math.abs(dx) >= TAB_SLOP) {
                swiped = true;
                clearSwipedLater();
            }
        }
    };

    view.addEventListener('pointerup', finish);
    view.addEventListener('pointercancel', finish);
    view.addEventListener('click', (e) => {
        if (!swiped) return;
        swiped = false;
        clearTimeout(swipeTimer);
        e.preventDefault();
        e.stopImmediatePropagation();
    }, true);
}
