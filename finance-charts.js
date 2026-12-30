// Finans Detayı ekranının görsel parçaları: harcama akışı eğrisi, kategori halkası,
// göstergeler ve listeler. Yalnızca hazır veriyi çizer; veri okumaz/yazmaz.
import { escapeHtml, fromCents, safeIcon, toCents } from "./utils.js";
import { settle } from "./motion.js";

const SLOTS = 8;                       // style.css'teki doğrulanmış --c1 … --c8
const TOP_CATEGORIES = 6;

const icon = (name) => `<span class="material-symbols-rounded">${escapeHtml(safeIcon(name))}</span>`;
const pct = (part, whole) => (whole > 0 ? (part / whole) * 100 : 0);
const pctLabel = (v) => (v > 0 && v < 1 ? '<%1' : `%${Math.round(v)}`);

export const emptyNote = (text) => `<p class="mzr-note fin-empty">${escapeHtml(text)}</p>`;

// Aynı içerik yeniden çizilmez (arama yazarken grafikler titremez, seçim kaybolmaz)
export function setHtml(el, html) {
    if (!el || el._html === html) return false;
    const old = el._html;
    el._html = html;
    el.innerHTML = html;
    if (old && document.activeElement?.tagName !== 'INPUT') settle(el);      // ay değişince belirir, yazarken titremez
    return true;
}

export const LIST_PREVIEW = 5;

/** Uzun listelerde ilk N öğeyi ve kalan sayıyı verir */
export function previewSlice(items, expanded = false, limit = LIST_PREVIEW) {
    const list = items || [];
    const shown = expanded || list.length <= limit ? list : list.slice(0, limit);
    return { shown, total: list.length, more: Math.max(0, list.length - shown.length) };
}

/** Geçen aya göre gider değişimi metni ve durumu */
export function monthDelta(current, previous) {
    if (previous > 0 && current > 0) {
        const diff = Math.round(((current - previous) / previous) * 100);
        return {
            diff,
            text: diff === 0 ? 'Geçen ayla aynı' : `Geçen aydan %${Math.abs(diff)} ${diff > 0 ? 'fazla' : 'az'}`,
            tone: diff <= 0 ? 'good' : 'bad'
        };
    }
    if (previous > 0 && current === 0) return { diff: -100, text: 'Bu ay gider yok', tone: 'good' };
    if (current > 0) return { diff: null, text: 'Geçen ay gider yok', tone: '' };
    return { diff: null, text: 'Geçen ay verisi yok', tone: '' };
}

export const moreBtnHtml = (key, total) => `<button type="button" class="mzr-btn mzr-secondary fin-more-btn" data-expand-list="${escapeHtml(key)}">Tümünü gör (${total})</button>`;

// ---------- Özet ----------
export function heroHtml({ net, income, expense, deltaText = '', deltaTone = '', fmt }) {
    return `
        <div class="fin-hero-top">
            <span class="fin-caption">Kalan</span>
        </div>
        <strong class="fin-net ${net < 0 ? 'is-neg' : ''}">${escapeHtml(fmt(net))}</strong>
        <div class="fin-split">
            <div><span class="fin-badge is-green">${icon('south_west')}</span><span><small>Gelir</small><b>${escapeHtml(fmt(income))}</b></span></div>
            <div><span class="fin-badge is-red">${icon('north_east')}</span><span><small>Gider</small><b>${escapeHtml(fmt(expense))}</b></span></div>
        </div>
        ${deltaText ? `<p class="fin-delta${deltaTone ? ` is-${deltaTone}` : ''}">${escapeHtml(deltaText)}</p>` : ''}`;
}

/** Harcama akışı özet kartı için mini eğri */
export function miniFlowHtml(cur, prev, days) {
    const hasPrev = prev.some(v => v > 0);
    if (!cur.length || (!cur[cur.length - 1] && !hasPrev)) return '';
    const max = niceMax(Math.max(...cur, ...prev));
    const X = (i) => (days > 1 ? (i / (days - 1)) * 100 : 0);
    const Y = (v) => 30 - (v / max) * 26;
    const path = (arr) => arr.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
    const last = cur.length - 1;
    return `<svg class="fin-spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
        <path class="fin-spark-area" d="${path(cur)}L${X(last).toFixed(1)} 32L0 32Z"/>
        ${hasPrev ? `<path class="fin-spark-prev" d="${path(prev)}"/>` : ''}
        <path class="fin-spark-line" d="${path(cur)}"/>
    </svg>`;
}

export const miniSegBarHtml = (parts, total) => parts.length && total > 0
    ? `<div class="fin-minibar" aria-hidden="true">${parts.map(p => `<i style="flex:${Math.max(p.amount, total * 0.04)};background:${p.color}"></i>`).join('')}</div>`
    : '';

export const miniProgressHtml = (pctVal, state = '') =>
    `<div class="fin-miniprog${state ? ` is-${state}` : ''}" aria-hidden="true"><i style="width:${Math.min(100, Math.max(pctVal, 2)).toFixed(1)}%"></i></div>`;

export function summaryCardHtml({ panel, iconName, tone, title, value, sub, state = '', wide = false, visual = '', sideVisual = '' }) {
    return `
    <button type="button" class="fin-scard${wide ? ' is-wide' : ''}" data-open-panel="${escapeHtml(panel)}">
        <div class="fin-scard-head">
            <span class="fin-badge is-${escapeHtml(tone)} is-sm">${icon(iconName)}</span>
            <span class="fin-scard-title">${escapeHtml(title)}</span>
            <span class="material-symbols-rounded fin-scard-go" aria-hidden="true">chevron_right</span>
        </div>
        ${sideVisual
            ? `<div class="fin-scard-row"><div><b class="fin-scard-val${state ? ` is-${state}` : ''}">${escapeHtml(value)}</b><small class="fin-scard-sub">${escapeHtml(sub)}</small></div>${sideVisual}</div>`
            : `<b class="fin-scard-val${state ? ` is-${state}` : ''}">${escapeHtml(value)}</b>${visual}<small class="fin-scard-sub">${escapeHtml(sub)}</small>`}
    </button>`;
}

export const kpiHtml = (items) => items.map(k => `
    <div class="fin-kpi">
        <span class="fin-badge is-${k.tone}">${icon(k.icon)}</span>
        <small>${escapeHtml(k.title)}</small>
        <b class="${k.state ? 'is-' + k.state : ''}">${escapeHtml(k.value)}</b>
        <small>${escapeHtml(k.sub)}</small>
    </div>`).join('');

// ---------- Harcama akışı (birikimli) ----------
function niceMax(v) {
    if (v <= 0) return 1;
    const p = 10 ** Math.floor(Math.log10(v));
    return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(m => m * p).find(m => m >= v);
}

export function cumulative(txs, length) {
    const out = new Array(length).fill(0);
    txs.forEach(tx => {
        const day = Number(String(tx.dateStr || '').slice(8, 10));
        if (day >= 1 && day <= length) out[day - 1] += toCents(tx.amount);
    });
    for (let i = 1; i < length; i++) out[i] += out[i - 1];
    return out.map(fromCents);
}

const flows = new WeakMap();

/** cur/prev: gün gün birikimli harcama. days: eksendeki gün sayısı. */
export function renderFlow(el, { cur, prev, days, curName, prevName, fmt, fmtShort }) {
    if (!el) return;
    const hasPrev = prev.some(v => v > 0);
    if (!cur.length || (!cur[cur.length - 1] && !hasPrev)) { setHtml(el, emptyNote('Bu ay harcama yok.')); return; }

    const max = niceMax(Math.max(...cur, ...prev));
    const X = (i) => (days > 1 ? (i / (days - 1)) * 100 : 0);
    const Y = (v) => 100 - (v / max) * 100;
    const line = (arr) => arr.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(2)} ${Y(v).toFixed(2)}`).join('');
    const last = cur.length - 1;
    const ticks = [1, 10, 20, days];

    const changed = setHtml(el, `
        <div class="fin-flow-read" aria-live="polite">
            <small class="fin-flow-day"></small>
            <div>
                <span><i class="fin-key"></i>${escapeHtml(curName)} <b class="fin-flow-cur"></b></span>
                ${hasPrev ? `<span><i class="fin-key is-prev"></i>${escapeHtml(prevName)} <b class="fin-flow-prev"></b></span>` : ''}
            </div>
        </div>
        <div class="fin-plot" tabindex="0" role="slider" aria-label="Günlere göre birikimli harcama" aria-valuemin="1" aria-valuemax="${days}">
            <span class="fin-grid" style="top:0"><em>${escapeHtml(fmtShort(max))}</em></span>
            <span class="fin-grid" style="top:50%"><em>${escapeHtml(fmtShort(max / 2))}</em></span>
            <span class="fin-grid is-base" style="top:100%"></span>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path class="fin-area" d="${line(cur)}L${X(last).toFixed(2)} 100L0 100Z"/>
                ${hasPrev ? `<path class="fin-line is-prev" d="${line(prev)}"/>` : ''}
                <path class="fin-line" d="${line(cur)}"/>
            </svg>
            <span class="fin-cross"></span>
            <span class="fin-dot is-prev"></span>
            <span class="fin-dot"></span>
        </div>
        <div class="fin-axis" aria-hidden="true">${ticks.map(t => `<span style="left:${X(t - 1)}%">${t}</span>`).join('')}</div>`);

    flows.set(el, { cur, prev, days, last, hasPrev, X, Y, fmt });
    if (changed) { bindFlow(el); showFlowDay(el, last, false); }
}

function showFlowDay(el, i, active) {
    const f = flows.get(el);
    const $ = (s) => el.querySelector(s);
    const day = Math.max(0, Math.min(f.days - 1, i));
    const plot = $('.fin-plot');
    plot._day = day;
    plot.classList.toggle('is-active', active);
    $('.fin-flow-day').textContent = `Ayın ${day + 1}. gününe kadar`;
    const inCur = day <= f.last;
    const inPrev = f.hasPrev && day < f.prev.length;
    $('.fin-flow-cur').textContent = inCur ? f.fmt(f.cur[day]) : '—';
    if (f.hasPrev) $('.fin-flow-prev').textContent = inPrev ? f.fmt(f.prev[day]) : '—';
    $('.fin-cross').style.left = `${f.X(day)}%`;
    const [dotPrev, dotCur] = el.querySelectorAll('.fin-dot');
    dotCur.hidden = !inCur;
    dotPrev.hidden = !inPrev || !active;
    if (inCur) Object.assign(dotCur.style, { left: `${f.X(day)}%`, top: `${f.Y(f.cur[day])}%` });
    if (inPrev) Object.assign(dotPrev.style, { left: `${f.X(day)}%`, top: `${f.Y(f.prev[day])}%` });
    plot.setAttribute('aria-valuenow', String(day + 1));
    plot.setAttribute('aria-valuetext', `${day + 1}. gün: ${inCur ? f.fmt(f.cur[day]) : 'veri yok'}`);
}

function bindFlow(el) {
    const plot = el.querySelector('.fin-plot');
    const at = (e) => {
        const r = plot.getBoundingClientRect();
        showFlowDay(el, Math.round(((e.clientX - r.left) / r.width) * (flows.get(el).days - 1)), true);
    };
    const reset = () => showFlowDay(el, flows.get(el).last, false);
    plot.addEventListener('pointerdown', at);
    plot.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) at(e); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => plot.addEventListener(t, reset));
    plot.addEventListener('blur', reset);
    plot.addEventListener('keydown', (e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        showFlowDay(el, (plot._day ?? 0) + step, true);
    });
}

// ---------- Kategori halkası ----------
/** Kategorileri renk slotlarına eşler; halka ve mini çubuk aynı renkleri kullanır */
export function categoryParts(items, order) {
    const shown = items.length > TOP_CATEGORIES + 1 ? items.slice(0, TOP_CATEGORIES) : items;
    const rest = items.slice(shown.length);
    const used = new Set();
    const slot = new Map();
    shown.forEach(it => {
        const i = order.indexOf(it.id);
        if (i >= 0 && i < SLOTS && !used.has(i)) { slot.set(it.id, i); used.add(i); }
    });
    shown.forEach(it => {
        if (slot.has(it.id)) return;
        let i = 0;
        while (used.has(i)) i++;
        slot.set(it.id, i); used.add(i);
    });
    const parts = shown.map(it => ({ ...it, color: `var(--c${slot.get(it.id) + 1})` }));
    if (rest.length) {
        parts.push({ name: `Diğer (${rest.length} tür)`, icon: 'more_horiz', color: 'var(--label-3)', amount: rest.reduce((s, r) => s + r.amount, 0) });
    }
    return parts;
}

/** items: [{id, name, icon, amount}] büyükten küçüğe. order: bütün kategori kimlikleri (renk kategoriye bağlı kalsın). */
export function renderDonut(el, { items, order, total, fmt }) {
    if (!el) return;
    if (!items.length || total <= 0) { setHtml(el, emptyNote('Harcama bulunmuyor.')); return; }

    const parts = categoryParts(items, order);

    const R = 50, C = 2 * Math.PI * R, GAP = parts.length > 1 ? 2.4 : 0;
    let offset = 0;
    const arcs = parts.map((p, i) => {
        const len = (p.amount / total) * C;
        const arc = `<circle data-i="${i}" cx="60" cy="60" r="${R}" style="stroke:${p.color}" stroke-dasharray="${Math.max(len - GAP, 0.8).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"/>`;
        offset += len;
        return arc;
    }).join('');

    const changed = setHtml(el, `
        <div class="fin-donut">
            <svg viewBox="0 0 120 120" aria-hidden="true">${arcs}</svg>
            <div><small></small><b></b></div>
        </div>
        <div class="fin-legend">
            ${parts.map((p, i) => `
                <button type="button" data-i="${i}" aria-pressed="false">
                    <i style="background:${p.color}"></i>
                    <span>${escapeHtml(p.name)}</span>
                    <small>${pctLabel(pct(p.amount, total))}</small>
                    <b>${escapeHtml(fmt(p.amount))}</b>
                </button>`).join('')}
        </div>`);
    if (!changed) return;

    let selected = -1;
    const center = el.querySelector('.fin-donut > div');
    const show = (i) => {
        selected = i;
        el.classList.toggle('has-pick', i >= 0);
        el.querySelectorAll('[data-i]').forEach(n => {
            const on = Number(n.dataset.i) === i;
            n.classList.toggle('is-on', on);
            if (n.tagName === 'BUTTON') n.setAttribute('aria-pressed', String(on));
        });
        center.children[0].textContent = i < 0 ? 'Toplam gider' : parts[i].name;
        center.children[1].textContent = fmt(i < 0 ? total : parts[i].amount);
    };
    el.onclick = (e) => {
        const hit = e.target.closest('[data-i]');
        show(hit && Number(hit.dataset.i) !== selected ? Number(hit.dataset.i) : -1);
    };
    show(-1);
}

// ---------- Listeler ----------
/** Önceki aya göre en çok değişen türler: [{ id, name, icon, now, before, diff }] farkı büyükten küçüğe */
export function categoryChanges(cur, prev, limit = 3) {
    const all = new Map(prev.map(c => [c.id, { ...c, now: 0, before: c.amount }]));
    cur.forEach(c => all.set(c.id, { ...c, now: c.amount, before: all.get(c.id)?.before || 0 }));
    return [...all.values()].map(c => ({ id: c.id, name: c.name, icon: c.icon, now: c.now, before: c.before, diff: fromCents(toCents(c.now) - toCents(c.before)) }))
        .filter(c => Math.abs(c.diff) >= 1).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, limit);
}

export const changesHtml = (items, fmt) => items.map(c => `
    <button type="button" class="fin-row" data-cat-txs="${escapeHtml(c.id ?? '')}">
        <span class="fin-badge is-blue">${icon(c.icon)}</span>
        <span class="fin-row-text"><b>${escapeHtml(c.name)}</b><small>${c.before ? `${escapeHtml(fmt(c.before))} iken ${escapeHtml(fmt(c.now))}` : 'Önceki ay yoktu'}</small></span>
        <strong class="is-${c.diff > 0 ? 'bad' : 'good'}">${c.diff > 0 ? '+' : '−'}${escapeHtml(fmt(Math.abs(c.diff)))}</strong>
        <span class="material-symbols-rounded fin-scard-go" aria-hidden="true">chevron_right</span>
    </button>`).join('');

/** Tek renk, uzunluk = tutar */
export const barsHtml = (items, total, fmt) => items.map(it => `
    <div class="fin-bar">
        <span>${escapeHtml(it.name)}</span><small>${pctLabel(pct(it.amount, total))}</small><b>${escapeHtml(fmt(it.amount))}</b>
        <div><i style="width:${Math.max(pct(it.amount, items[0].amount), 1.5).toFixed(1)}%"></i></div>
    </div>`).join('');

export const rowHtml = ({ iconName, title, sub, amount, income = false }) => `
    <div class="fin-row">
        <span class="fin-badge ${income ? 'is-green' : 'is-blue'}">${icon(iconName)}</span>
        <span class="fin-row-text"><b>${escapeHtml(title)}</b><small>${escapeHtml(sub)}</small></span>
        <strong class="${income ? 'is-good' : ''}">${escapeHtml(amount)}</strong>
    </div>`;
