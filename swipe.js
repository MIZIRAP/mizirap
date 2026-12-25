// Sola kaydırınca arkasındaki düğmeleri açan liste satırı. Bütün listeler bunu kullanır.
// Aynı anda tek satır açık kalır; dikey kaydırma satırı oynatmaz. Düğmelerin yeri ve boyu her listede aynıdır.

const SLOP = 8;          // yön kararı için eşik (px)
let openRow = null;      // { card, close }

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
            axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
            moved = true;
            if (axis === 'x') { try { card.setPointerCapture(e.pointerId); } catch { /* işaretçi bırakılmış olabilir */ } }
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
    if (!openRow.card.parentElement.contains(e.target)) openRow.close();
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
