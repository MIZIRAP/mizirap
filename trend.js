// Küçük grafikler: zaman içindeki değer eğrisi ve günlük çubuklar. Yalnızca hazır veriyi çizer.
import { escapeHtml, formatDate, parseLocalDate } from "./utils.js";

const short = (d) => formatDate(d, { day: 'numeric', month: 'short' });

/** points: [{ d: 'YYYY-AA-GG', v }] (eskiden yeniye), fmt: değeri yazıya çevirir. İki noktadan azsa boş döner. */
export function trendHtml(points, fmt, label) {
    if (points.length < 2) return '';
    const x0 = parseLocalDate(points[0].d).getTime(), span = Math.max(1, parseLocalDate(points.at(-1).d).getTime() - x0);
    const vals = points.map(p => p.v), low = Math.min(...vals), high = Math.max(...vals), pad = Math.max((high - low) * 0.18, 0.4);
    const x = (p) => (parseLocalDate(p.d).getTime() - x0) / span * 100, y = (v) => (1 - (v - low + pad) / (high - low + pad * 2)) * 100;
    const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(2)} ${y(p.v).toFixed(2)}`).join('');
    const mark = (p) => `<i class="tr-dot" style="left:${x(p).toFixed(2)}%;top:${y(p.v).toFixed(2)}%"></i>`;
    return `
        <div class="tr-box" role="img" aria-label="${escapeHtml(`${label}: ${short(points[0].d)} ${fmt(vals[0])}, ${short(points.at(-1).d)} ${fmt(vals.at(-1))}`)}">
            <span class="tr-line" style="top:${y(high).toFixed(2)}%"><em>${escapeHtml(fmt(high))}</em></span>
            ${high > low ? `<span class="tr-line" style="top:${y(low).toFixed(2)}%"><em>${escapeHtml(fmt(low))}</em></span>` : ''}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="tr-area" d="${line}L100 100L0 100Z"/><path class="tr-path" d="${line}"/></svg>
            ${points.length <= 24 ? points.map(mark).join('') : mark(points.at(-1))}
        </div>
        <div class="tr-axis"><span>${escapeHtml(short(points[0].d))}</span><span>${escapeHtml(short(points.at(-1).d))}</span></div>`;
}

/** days: [{ label, v, text, on }], goal: kesik çizgi (isteğe bağlı) */
export function barsHtml(days, label, goal = 0) {
    const top = Math.max(goal * 1.15, ...days.map(d => d.v), 1);
    return `<div class="tr-bars" role="img" aria-label="${escapeHtml(`${label}: ${days.map(d => `${d.label} ${d.text || 0}`).join(', ')}`)}">
        ${goal ? `<span class="tr-goal" style="--at:${(goal / top).toFixed(3)}"></span>` : ''}
        ${days.map(d => `<div class="${d.on ? 'is-on' : ''}"><small>${escapeHtml(d.v > 0 ? d.text : '')}</small><span><i style="height:${Math.max(0, d.v / top * 100).toFixed(1)}%"></i></span><b>${escapeHtml(d.label)}</b></div>`).join('')}
    </div>`;
}
