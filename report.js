// Aylık Karne ekranı: seçilen ayı önceki ayla karşılaştırır. Hesap report-core.js dosyasındadır; Gemini'ye istek göndermez.
import { db } from "./firebase-config.js";
import { collection, doc, documentId, getDoc, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, formatLocalDateYMD, formatMoney, getFinanceCurrency, parseLocalDate } from "./utils.js";
import { shiftMonth } from "./quest-core.js";
import { composeReport, monthName } from "./report-core.js";

const FRESH_MS = 60_000, OLDEST = 24;
const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
let currentUid = null, month = null, cache = new Map(), run = 0, bound = false;

export async function readReport(uid, month, now = new Date()) {
    const prev = shiftMonth(month, -1), col = (name) => collection(db, 'users', uid, name), rows = (q) => getDocs(q).then(s => s.docs.map(d => ({ id: d.id, ...d.data() })));
    const between = (name, field = 'dateStr') => rows(query(col(name), where(field, '>=', `${prev}-01`), where(field, '<=', `${month}-31`))), one = (name, id) => getDoc(doc(col(name), id)).then(s => s.data() || {});
    const pair = (name) => Promise.all([month, prev].map(m => one(name, m).then(d => [m, d.days || {}]))).then(Object.fromEntries);
    const [days, workouts, stretches, txs, categories, body, focus, tasks, books, english, pages, quests] = await Promise.all([
        rows(query(col('summary'), where(documentId(), '>=', `daily-${prev}-01`), where(documentId(), '<=', `daily-${month}-31`))),
        between('workout_logs'), between('stretch_sessions'), between('finance_transactions'), rows(col('finance_categories')), between('body_logs'), between('focus_sessions'),
        between('tasks', 'doneAt'), between('books', 'finishedAt'), one('english', 'progress'), pair('reading_days'), pair('quests')
    ]);
    return composeReport({ days: days.map(d => ({ ...d, day: d.id.slice(6) })), workouts, stretches, txs, categories, body, focus, tasks, books, english, pages, quests }, month, (v) => formatMoney(v, getFinanceCurrency(uid), 0), now);
}

function sectionHtml(s, r) {
    const top = Math.max(s.a, s.b, 1), now = monthName(r.month), old = monthName(r.prev), change = s.b ? Math.round((s.a / s.b - 1) * 100) : null;
    const bar = (label, v, text, on) => `<div class="rp-bar${on ? ' is-on' : ''}"><span>${escapeHtml(label)}</span><i class="lib-bar"><i style="width:${v / top * 100}%"></i></i><em>${escapeHtml(text)}</em></div>`;
    return `<section class="mzr-card rp-card"><button type="button" class="rp-head" data-view="${s.view}"><span class="mzr-icon text-${s.tone}">${icon(s.icon)}</span><span><small>${escapeHtml(s.title)}</small><strong>${escapeHtml(s.value)}</strong></span>${change && Math.abs(change) < 1000 ? `<b class="rp-change">${icon(change > 0 ? 'trending_up' : 'trending_down')}%${Math.abs(change)}</b>` : ''}</button>
        ${s.a || s.b ? `<div class="rp-bars">${bar(now, s.a, s.aText, true)}${s.b ? bar(old, s.b, s.bText) : ''}</div>` : ''}
        ${s.lines?.length ? `<ul class="rp-lines">${s.lines.map(l => `<li><span>${escapeHtml(l.label)}${l.sub ? `<small>${escapeHtml(l.sub)}</small>` : ''}</span><b>${escapeHtml(l.text)}</b></li>`).join('')}</ul>` : ''}
        ${s.note ? `<p class="mzr-note">${escapeHtml(s.note)}</p>` : ''}</section>`;
}
function draw(r, state) {
    const now = formatLocalDateYMD().slice(0, 7);
    $('report-title').textContent = parseLocalDate(`${month}-01`).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
    $('report-prev').disabled = month <= shiftMonth(now, -OLDEST);
    $('report-next').disabled = month >= now;
    const main = $('report-main');
    if (!r) { main.innerHTML = state === 'error' ? '<p class="mzr-text mzr-center">Karne hazırlanamadı. İnternet bağlantını kontrol et.</p><button type="button" class="mzr-btn mzr-secondary" data-retry>Yeniden dene</button>' : '<p class="mzr-note mzr-center">Hazırlanıyor...</p>'; return; }
    if (!r.sections.length) { main.innerHTML = '<p class="mzr-text mzr-center">Bu ay için kayıt yok.</p>'; return; }
    main.innerHTML = `${r.running ? `<p class="mzr-note mzr-center">Ay sürüyor. İlk ${r.day} gün, ${monthName(r.prev)} ayının aynı günleriyle karşılaştırılır.</p>` : ''}${r.sections.map(s => sectionHtml(s, r)).join('')}
        <button type="button" class="mzr-btn mzr-secondary" data-ask>${icon('smart_toy')}Karnemi değerlendir</button>`;
}
async function show(next, force = false) {
    month = next;
    const mine = ++run, uid = currentUid, hit = cache.get(month);
    if (hit && !force && Date.now() - hit.at < FRESH_MS) return draw(hit.r);
    draw(hit?.r || null);
    try {
        const r = await readReport(uid, month);
        if (mine !== run || uid !== currentUid) return;
        cache.set(month, { r, at: Date.now() });
        draw(r);
    } catch (err) {
        console.error('Karne hazırlanamadı:', err);
        if (mine === run && !hit) draw(null, 'error');
    }
}
/** Ayın ilk üç günü biten ayın karnesi açılır */
const startMonth = () => { const now = new Date(), m = formatLocalDateYMD(now).slice(0, 7); return now.getDate() <= 3 ? shiftMonth(m, -1) : m; };

export async function initReport(uid) {
    await import("./screens/report.js");
    currentUid = uid;
    if (!bound) {
        bound = true;
        $('report-prev').onclick = () => show(shiftMonth(month, -1));
        $('report-next').onclick = () => show(shiftMonth(month, 1));
        $('report-main').addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (b?.dataset.view) { history.pushState({ view: b.dataset.view }, '', `?view=${b.dataset.view}`); window.showView(b.dataset.view); }
            else if (b && 'retry' in b.dataset) show(month, true);
            else if (b && 'ask' in b.dataset) window.askAssistant(`${$('report-title').textContent} karnemi değerlendir: neler iyi gitti, gelecek ay için iki öneri ver`);
        });
        document.addEventListener('viewChanged', (e) => { if (e.detail?.viewId === 'view-report') show(month || startMonth()); });
    }
    month = startMonth();
    show(month);
}
export function clearReport() { currentUid = null; run++; month = null; cache = new Map(); }
