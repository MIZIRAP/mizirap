// Küçük grafikler: zaman içindeki değer eğrisi ve günlük çubuklar. Yalnızca hazır veriyi çizer.
// Eğriye dokununca ya da sürükleyince o günün değeri okunur (bir kez, belge üzerinden bağlanır).
import { escapeHtml, formatDate, parseLocalDate } from "./utils.js";

const short = (d) => formatDate(d, { day: 'numeric', month: 'short' });

// Aynı veri yeniden çizilince hareket tekrarlanmaz
const drawn = new Map();
function changed(key, sig) { const is = drawn.get(key) !== sig; drawn.set(key, sig); return is; }

/** points: [{ d: 'YYYY-AA-GG', v, star }] (eskiden yeniye; star: öne çıkan nokta, ör. rekor), fmt: değeri yazıya çevirir. İki noktadan azsa boş döner. */
export function trendHtml(points, fmt, label) {
    if (points.length < 2) return '';
    const x0 = parseLocalDate(points[0].d).getTime(), span = Math.max(1, parseLocalDate(points.at(-1).d).getTime() - x0);
    const vals = points.map(p => p.v), low = Math.min(...vals), high = Math.max(...vals), pad = Math.max((high - low) * 0.18, 0.4);
    const x = (p) => (parseLocalDate(p.d).getTime() - x0) / span * 100, y = (v) => (1 - (v - low + pad) / (high - low + pad * 2)) * 100;
    // Ölçek yazısı, o değerin noktasıyla çakışmasın diye karşı kenara yazılır
    const side = (v) => x(points[vals.lastIndexOf(v)]) > 50 ? ' is-left' : '';
    const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(2)} ${y(p.v).toFixed(2)}`).join('');
    const mark = (p) => `<i class="tr-dot${p.star ? ' is-star' : ''}" style="left:${x(p).toFixed(2)}%;top:${y(p.v).toFixed(2)}%"></i>`;
    return `
        <div class="tr-box${changed(label, line) ? ' is-new' : ''}" tabindex="0" role="slider" aria-valuemin="1" aria-valuemax="${points.length}" aria-valuenow="${points.length}" aria-valuetext="${escapeHtml(`${short(points.at(-1).d)}: ${fmt(vals.at(-1))}`)}" data-points="${escapeHtml(JSON.stringify(points.map(p => [+x(p).toFixed(2), +y(p.v).toFixed(2), short(p.d), fmt(p.v)])))}" aria-label="${escapeHtml(`${label}: ${short(points[0].d)} ${fmt(vals[0])}, ${short(points.at(-1).d)} ${fmt(vals.at(-1))}`)}">
            <span class="tr-line${side(high)}" style="top:${y(high).toFixed(2)}%"><em>${escapeHtml(fmt(high))}</em></span>
            ${high > low ? `<span class="tr-line${side(low)}" style="top:${y(low).toFixed(2)}%"><em>${escapeHtml(fmt(low))}</em></span>` : ''}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="tr-area" d="${line}L100 100L0 100Z"/><path class="tr-path" d="${line}"/></svg>
            ${points.length <= 24 ? points.map(mark).join('') : points.filter((p, i) => p.star || i === points.length - 1).map(mark).join('')}
            <span class="tr-cross" hidden></span><span class="tr-tip" hidden></span>
        </div>
        <div class="tr-axis"><span>${escapeHtml(short(points[0].d))}</span><span>${escapeHtml(short(points.at(-1).d))}</span></div>`;
}

// ---------- Değer okuma ----------
let open = null;
function read(box, i) {
    const pts = JSON.parse(box.dataset.points), n = Math.max(0, Math.min(pts.length - 1, i)), [x, y, day, text] = pts[n];
    const cross = box.querySelector('.tr-cross'), tip = box.querySelector('.tr-tip');
    if (open && open !== box) hide();
    open = box;
    cross.hidden = tip.hidden = false;
    cross.style.left = `${x}%`;
    cross.style.setProperty('--y', `${y}%`);
    tip.innerHTML = `<b>${escapeHtml(text)}</b> ${escapeHtml(day)}`;
    tip.style.left = `${x}%`;
    tip.style.translate = `-${x}% 0`;          // kenarda kutudan taşmaz
    box.setAttribute('aria-valuenow', String(n + 1));
    box.setAttribute('aria-valuetext', `${day}: ${text}`);
}
function hide() {
    open?.querySelectorAll('.tr-cross, .tr-tip').forEach(el => { el.hidden = true; });
    open = null;
}
function readAt(box, clientX) {
    const r = box.getBoundingClientRect(), at = (clientX - r.left) / r.width * 100, pts = JSON.parse(box.dataset.points);
    read(box, pts.reduce((best, p, i) => Math.abs(p[0] - at) < Math.abs(pts[best][0] - at) ? i : best, 0));
}
const boxAt = (e) => e.target.closest?.('.tr-box[data-points]');
document.addEventListener('pointerdown', (e) => { const box = boxAt(e); if (box) readAt(box, e.clientX); else hide(); }, { passive: true });
document.addEventListener('pointermove', (e) => { const box = open && boxAt(e) === open ? open : e.pointerType === 'mouse' && boxAt(e); if (box) readAt(box, e.clientX); else if (open && e.pointerType === 'mouse') hide(); }, { passive: true });
document.addEventListener('keydown', (e) => {
    const box = boxAt(e), step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!box || !step) return;
    e.preventDefault();
    read(box, Number(box.getAttribute('aria-valuenow')) - 1 + (open === box ? step : 0));
});
document.addEventListener('focusout', (e) => { if (open && boxAt(e) === open) hide(); });

/** days: [{ label, v, text, on }], goal: kesik çizgi (isteğe bağlı). color: çubuk rengi (CSS değişkeni) */
const heights = new Map();      // değişen çubuk eski boyundan büyür
export function barsHtml(days, label, goal = 0, color = '--blue') {
    const top = Math.max(goal * 1.15, ...days.map(d => d.v), 1);
    const tall = days.map(d => Math.max(0, d.v / top * 100)), before = heights.get(label) || [];
    heights.set(label, tall);
    const grow = (i) => !tall[i] || Math.abs((before[i] || 0) - tall[i]) < 0.1 ? '' : `;--from:${((before[i] || 0) / tall[i]).toFixed(3)};--wait:${before.length ? 0 : i * 30}ms`;
    return `<div class="tr-bars" style="--bar:var(${color})" role="img" aria-label="${escapeHtml(`${label}: ${days.map(d => `${d.label} ${d.text || 0}`).join(', ')}`)}">
        ${goal ? `<span class="tr-goal" style="--at:${(goal / top).toFixed(3)}"></span>` : ''}
        ${days.map((d, i) => `<div class="${d.on ? 'is-on' : ''}"><small>${escapeHtml(d.v > 0 ? d.text : '')}</small><span><i style="height:${tall[i].toFixed(1)}%${grow(i)}"></i></span><b>${escapeHtml(d.label)}</b></div>`).join('')}
    </div>`;
}
