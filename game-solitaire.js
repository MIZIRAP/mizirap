// Solitaire masası: dokununca uygun yere giden, sürüklenebilen kartlar. Kurallar solitaire.js dosyasındadır.
import { canCollect, canDrop, cardsFrom, copyState, createSolitaire, drawStock, goodMoves, isWon, moveCards, rankOf, suitOf } from "./solitaire.js";
import { SUIT_MARKS, cardClass, cardFace, cardName, isRed } from "./cards.js";
import { fx } from "./game-sound.js";

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;

export function mount(root, { spec, state: saved, hint: hintCtl, onChange, onEnd }) {
    let s = saved || { ...createSolitaire(spec.draw), hints: 0, paidHint: null };
    const history = [];
    let over = false, timer = null, drag = null, message = '', glow = [], lastHint = '';

    root.innerHTML = `
        <div class="sl-table">
            <button type="button" class="sl-slot is-stock" data-pile="s" aria-label="Deste"></button>
            ${SUIT_MARKS.map((m, i) => `<div class="sl-slot is-f${isRed(i) ? ' is-red' : ''}" data-pile="f${i}" style="--x:${3 + i}">${m}\uFE0E</div>`).join('')}
            ${Array.from({ length: 7 }, (_, i) => `<div class="sl-slot is-t" data-pile="t${i}" style="--x:${i}"></div>`).join('')}
            ${Array.from({ length: 52 }, (_, c) => `<div class="${cardClass(suitOf(c))}" data-card="${c}">${cardFace(RANKS[rankOf(c)], suitOf(c))}</div>`).join('')}
        </div>
        <p class="gm-tip mzr-note" aria-live="polite"></p>
        <div class="gm-tools is-two">
            <button type="button" data-key="undo">${icon('undo')}Geri al</button>
            <button type="button" data-key="hint" aria-label="${hintCtl?.aria || 'İpucu'}">${hintCtl ? hintCtl.label : `${icon('lightbulb')}İpucu`}</button>
        </div>`;
    const table = root.firstElementChild;
    const cards = [...table.querySelectorAll('[data-card]')].sort((a, b) => a.dataset.card - b.dataset.card);
    const where = new Map();        // kart → { from, count } (alınabiliyorsa)

    const paint = () => {
        const cardW = cards[0].offsetWidth || 46, cardH = cards[0].offsetHeight || 66;
        const step = (table.clientWidth - cardW) / 6;
        const rowY = cardH + 18;
        const room = table.clientHeight - rowY - cardH;
        where.clear();
        let z = 1;
        const put = (c, x, y, up, from, count, under = false) => {
            const el = cards[c];
            el.style.transform = `translate(${x}px, ${y}px)`;
            el.style.zIndex = z++;
            el.classList.toggle('is-back', !up);
        el.classList.toggle('is-under', under);      // üst üste binen gölgeler koyulaşmasın
            el.classList.toggle('is-glow', glow.includes(c));
            el.setAttribute('aria-label', up ? cardName(RANKS[rankOf(c)], suitOf(c)) : 'Kapalı kart');
            if (from) where.set(c, { from, count });
        };
        s.stock.forEach((c, i) => put(c, 0, 0, false, null, 0, i < s.stock.length - 1));
        s.waste.forEach((c, i) => {
            const shown = Math.max(0, i - Math.max(0, s.waste.length - Math.min(3, s.draw === 3 ? 3 : 1)));
            put(c, step + shown * cardW * 0.36, 0, true, i === s.waste.length - 1 ? 'w' : null, 1, i < s.waste.length - 3);
        });
        s.found.forEach((n, suit) => { for (let r = 0; r < n; r++) put(suit * 13 + r, step * (3 + suit), 0, true, r === n - 1 ? `f${suit}` : null, 1, r < n - 1); });
        s.tab.forEach((t, i) => {
            const downGap = Math.min(9, cardH * 0.14);
            const upGap = Math.min(cardH * 0.4, t.up.length > 1 ? (room - t.down.length * downGap) / (t.up.length - 1) : 99);
            t.down.forEach((c, k) => put(c, step * i, rowY + k * downGap, false));
            t.up.forEach((c, k) => put(c, step * i, rowY + t.down.length * downGap + k * upGap, true, `t${i}`, t.up.length - k));
        });
        const stock = table.querySelector('.is-stock');
        stock.innerHTML = s.stock.length ? '' : icon('refresh');
        stock.setAttribute('aria-label', s.stock.length ? `Desteden aç, ${s.stock.length} kart var` : 'Desteyi baştan çevir');
        root.querySelector('[data-key="undo"]').disabled = !history.length;
        root.querySelector('.gm-tip').textContent = message || 'Karta dokununca uygun yere gider, istersen sürükle.';
        onChange(s, `${s.found.reduce((a, b) => a + b)} / 52 kart · ${s.moves} hamle`);
    };

    const remember = () => { history.push(copyState(s)); if (history.length > 300) history.shift(); };
    const after = () => {
        message = '';
        glow = [];
        lastHint = '';
        if (isWon(s)) {
            over = true;
            const stars = s.hints === 0 ? 3 : s.hints <= 3 ? 2 : 1;
            s.pendingEnd = { won: true, stars };
            paint();
            timer = setTimeout(() => onEnd({ won: true, stars, text: `${s.moves} hamlede bitirdin.` }), 700);
            return;
        }
        paint();
        if (canCollect(s)) {
            // Bütün kartlar açıksa gerisi kendiliğinden toplanır
            over = true;
            timer = setTimeout(collect, 90);
        }
    };
    const moveSound = (to) => to[0] === 'f' ? fx('collect', s.found[Number(to[1])]) : fx('card');
    const collect = () => {
        const from = s.tab.map((_, i) => `t${i}`).find(f => { const c = cardsFrom(s, f); return c && canDrop(s, c, `f${suitOf(c[0])}`); });
        if (!from) { over = false; return; }
        const to = `f${suitOf(cardsFrom(s, from)[0])}`;
        moveCards(s, from, 1, to);
        moveSound(to);
        over = false;
        after();
    };
    const tryMove = (from, count, to) => {
        const before = copyState(s);
        if (!moveCards(s, from, count, to)) return false;
        history.push(before);
        moveSound(to);
        after();
        return true;
    };
    // Dokunulan kart için en iyi yer: önce toplama yeri, sonra dolu sütun, en son boş sütun
    const autoMove = ({ from, count }) => {
        const pack = cardsFrom(s, from, count);
        const order = [`f${suitOf(pack[0])}`, ...s.tab.map((_, i) => i).sort((a, b) => (s.tab[b].up.length > 0) - (s.tab[a].up.length > 0)).map(i => `t${i}`)];
        const uselessKing = from[0] === 't' && !s.tab[Number(from[1])].down.length && count === s.tab[Number(from[1])].up.length;
        const to = order.find(t => t !== from && !(from[0] === 'f' && t[0] === 'f') && canDrop(s, pack, t) && !(uselessKing && t[0] === 't' && !s.tab[Number(t[1])].up.length));
        if (to) { tryMove(from, count, to); return; }
        const el = cards[pack[0]];
        fx('no');
        el.animate?.([{ translate: '0' }, { translate: '-4px' }, { translate: '4px' }, { translate: '0' }], { duration: 180 });
    };

    table.onpointerdown = (e) => {
        if (over || e.button || drag) return;
        const c = e.target.closest('[data-card]')?.dataset.card;
        const spot = c !== undefined && where.get(Number(c));
        if (!spot) return;
        const pack = cardsFrom(s, spot.from, spot.count);
        drag = { ...spot, pack, x: e.clientX, y: e.clientY, moved: false, base: pack.map(k => cards[k].style.transform) };
        try { table.setPointerCapture(e.pointerId); } catch {}
    };
    table.onpointermove = (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 7) return;
        drag.moved = true;
        drag.pack.forEach((c, k) => {
            cards[c].classList.add('is-drag');
            cards[c].style.zIndex = 200 + k;
            cards[c].style.transform = `${drag.base[k]} translate(${dx}px, ${dy}px)`;
        });
    };
    table.onpointerup = table.onpointercancel = (e) => {
        if (!drag) return;
        const d = drag;
        drag = null;
        d.pack.forEach(c => cards[c].classList.remove('is-drag'));
        if (!d.moved) { if (e.type === 'pointerup') autoMove(d); return; }
        const box = cards[d.pack[0]].getBoundingClientRect();
        // Üstüne bırakılan yer: kartın ortasına en yakın uygun yığın
        const best = e.type === 'pointerup' ? [...table.querySelectorAll('[data-pile]')].map(el => {
            const id = el.dataset.pile;
            if (id === 's' || !canDrop(s, d.pack, id) || id === d.from) return null;
            const r = el.getBoundingClientRect();
            const low = id[0] === 't' ? table.getBoundingClientRect().bottom : r.bottom;
            const dx = Math.abs(box.left - r.left), dy = box.bottom < r.top ? r.top - box.bottom : box.top > low ? box.top - low : 0;
            return dx < box.width * 1.1 && dy < 20 ? [dx + dy, id] : null;
        }).filter(Boolean).sort((a, b) => a[0] - b[0])[0] : null;
        if (!best || !tryMove(d.from, d.count, best[1])) paint();
    };
    root.onclick = (e) => {
        if (over) return;
        const key = e.target.closest('[data-key]')?.dataset.key;
        const card = e.target.closest('[data-card]')?.dataset.card;
        if (key === 'undo' && history.length) {
            const { hints, paidHint } = s;
            s = { ...history.pop(), hints, paidHint };
            message = '';
            glow = [];
            lastHint = '';
            paint();
        } else if (key === 'hint') {
            const [move] = goodMoves(s);
            if (move) {
                const hintKey = `${move[0]}:${move[1]}:${move[2]}`;
                const boardKey = `${hintKey}|${s.stock.length}|${s.waste.length}|${s.found.join(',')}|${s.tab.map(t => `${t.down.length}:${t.up.join(',')}`).join(';')}`;
                const alreadyPaid = hintKey === lastHint || s.paidHint === boardKey;
                if (!alreadyPaid) {
                    if (hintCtl) {
                        const paid = hintCtl.charge();
                        if (!paid.ok) { message = paid.message; paint(); return; }
                    }
                    s.hints++;
                    s.paidHint = boardKey;
                }
                lastHint = hintKey;
                glow = cardsFrom(s, move[0], move[1]);
                message = move[2][0] === 'f' ? 'Parlayan kartı yukarıda toplayabilirsin.' : 'Parlayan kartı başka bir sütuna taşıyabilirsin.';
            } else {
                message = s.stock.length || s.waste.length ? 'Masada işe yarar hamle yok, desteden kart aç.' : 'Hamle görünmüyor. Birkaç adım geri al.';
            }
            paint();
        } else if (e.target.closest('.is-stock') || (card !== undefined && s.stock.includes(Number(card)))) {
            remember();
            const again = !s.stock.length;
            if (drawStock(s)) { fx(again ? 'shuffle' : 'flip'); after(); } else history.pop();
        }
    };
    const onResize = () => paint();
    window.addEventListener('resize', onResize);
    paint();
    if (!saved) fx('shuffle');
    return { stop: () => { clearTimeout(timer); window.removeEventListener('resize', onResize); } };
}
