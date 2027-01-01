// Gün ekranı (view-day) ve ana sayfadaki satırı: ilaç, hatırlatıcı, ödev, yemek planı, ödeme ve yapılanlar tek çizelgede.
// Hiçbir şey saklamaz; kayıtlar kendi koleksiyonlarından okunur. Yalnızca ilaç dozu buradan işaretlenir (meds.js writeDose).
import { db } from "./firebase-config.js";
import { collection, doc, getDoc, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, formatLocalDateYMD, formatMoney, getFinanceCurrency, installmentEnd, parseLocalDate } from "./utils.js";
import { dayItems, dayLine, dayPlan, hhmm, weekOf } from "./day-core.js";

const $ = (id) => document.getElementById(id);
const icon = (n) => `<span class="material-symbols-rounded" aria-hidden="true">${n}</span>`;
const visible = () => Boolean($('view-day')) && !$('view-day').classList.contains('hidden');
let uid = null, base = null, baseAt = 0, picked = '', plan = null, bound = false, screenBound = false, run = 0, timer = 0, tiniModule = null, tini = null, meds = null;
const perDay = new Map();

// ---------- Okuma ----------
const FRESH = 60_000;
const rows = (q) => getDocs(q).then(s => s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })));
/** Taksitin son ayı, gün olarak; sürekli ödemede null */
const lastPay = (s) => { const end = installmentEnd(s); return end === null ? null : `${Math.floor(end / 12)}-${String(end % 12 + 1).padStart(2, '0')}-31`; };
/** Her güne ortak olanlar: tanımlar ve açık işler */
async function readBase(force) {
    if (base && !force && Date.now() - baseAt < FRESH) return base;
    const col = (n) => collection(db, 'users', uid, n), mine = uid;
    const [items, reminders, tasks, planDoc, subs, books] = await Promise.all([
        rows(col('meds_items')), rows(col('reminders')), rows(col('tasks')), getDoc(doc(db, 'users', uid, 'settings', 'mealPlan')), rows(col('finance_subscriptions')), rows(query(col('books'), where('status', '==', 'reading')))
    ]);
    if (mine !== uid) return null;
    if (items.length) meds = await import('./meds.js');
    const currency = getFinanceCurrency(uid);
    base = { items, reminders, tasks: tasks.filter(t => t.dueDate), plan: planDoc.data()?.days || [], books, money: (v) => formatMoney(v, currency, 0), subs: subs.map(s => ({ ...s, until: lastPay(s) })) };
    baseAt = Date.now();
    return base;
}
async function readDayOf(date, force) {
    if (perDay.has(date) && !force) return perDay.get(date);
    const on = (n) => rows(query(collection(db, 'users', uid, n), where('dateStr', '==', date)));
    const past = date <= formatLocalDateYMD(), [logs, workouts, stretches, focus] = await Promise.all([on('meds_logs'), ...(past ? [on('workout_logs'), on('stretch_sessions'), on('focus_sessions')] : [[], [], []])]);
    const data = { logs, workouts, stretches, focus };
    perDay.set(date, data);
    return data;
}
const sourceFor = (date, own) => ({ ...base, ...own, doses: meds ? meds.buildDoses(base.items, own.logs || [], date) : [] });

// ---------- Ana sayfadaki satır ----------
async function paintStrip(force = false) {
    if (!uid || !$('dashboard-day')) return;
    const mine = uid, date = formatLocalDateYMD();
    try {
        if (!await readBase(force) || mine !== uid) return;
        const own = await readDayOf(date, force), p = dayPlan(date, sourceFor(date, own));
        if (mine !== uid) return;
        $('dash-day-line').textContent = dayLine(p);
    } catch (err) { console.warn('Günün akışı okunamadı:', err); }
}
function schedule(ms = 1200) { clearTimeout(timer); timer = setTimeout(() => { perDay.clear(); if (visible()) show(picked, { force: true, quiet: true }); else if (!$('view-dashboard')?.classList.contains('hidden')) paintStrip(true); }, ms); }
function bind() {
    if (bound) return;
    bound = true;
    for (const name of ['mizirap:summaryChanged', 'mizirap:planChanged', 'mizirap:tasks']) document.addEventListener(name, () => schedule());
    document.addEventListener('mizirap:sheet', (e) => { if (!e.detail.open && visible()) schedule(700); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(500); });
    document.addEventListener('viewChanged', (e) => {
        if (e.detail?.viewId === 'view-day') { if (screenBound) open(); } else { hideStage(); if (e.detail?.viewId === 'view-dashboard') paintStrip(); }
    });
}
export function startDay(id) { uid = id; bind(); paintStrip(); }

// ---------- Ekran ----------
function paintHead() {
    const d = parseLocalDate(picked), today = formatLocalDateYMD();
    $('day-number').textContent = d.getDate();
    $('day-name').textContent = `${d.toLocaleDateString('tr-TR', { weekday: 'long' })}, ${d.toLocaleDateString('tr-TR', { month: 'long', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) })}`;
    $('day-days').innerHTML = weekOf(picked).map(x => {
        const n = parseLocalDate(x), busy = base && dayItems(x, sourceFor(x, perDay.get(x) || {})).some(i => !i.routine);     // her gün yinelenen, günü ayırt etmez
        return `<button type="button" data-day="${x}" class="${x === today ? 'is-today' : ''}" ${x === picked ? 'aria-current="date"' : ''} aria-label="${n.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })}${busy ? ', kayıt var' : ''}"><small>${n.toLocaleDateString('tr-TR', { weekday: 'short' })}</small><b>${n.getDate()}</b><i${busy ? ' class="is-on"' : ''}></i></button>`;
    }).join('');
}
const card = (i) => `<div class="day-card${i.done ? ' is-done' : ''}"><button type="button" class="day-go" data-view="${i.view}"><span class="day-icon text-${i.tone}">${icon(i.icon)}</span><span><b>${escapeHtml(i.title)}</b>${i.sub ? `<small>${escapeHtml(i.sub)}</small>` : ''}</span></button>${i.dose && picked <= formatLocalDateYMD() ? `<button type="button" class="day-tick" data-dose="${escapeHtml(i.dose.logId)}" aria-pressed="${i.done}" aria-label="${escapeHtml(i.title)}: ${i.done ? 'alındı, geri al' : 'alındı olarak işaretle'}">${icon('check')}</button>` : i.done ? `<span class="day-ok">${icon('check')}</span>` : ''}</div>`;
function paintList(quiet) {
    const box = $('day-list'), p = plan;
    $('day-line').textContent = dayLine(p);
    if (!p.total) {
        box.innerHTML = `<div class="day-empty"><p>${p.date < formatLocalDateYMD() ? 'O gün bir şey kaydedilmemiş.' : 'Planlı bir şey yok. İstersen buradan başla:'}</p>${p.tips.map(t => `<button type="button" class="day-tip" data-view="${t.view}">${escapeHtml(t.text)}${icon('chevron_right')}</button>`).join('')}</div>`;
    } else {
        let n = 0;
        const wrap = (time, html, cls = '') => `<li class="${cls}" style="--i:${Math.min(n++, 9)}"><time>${time}</time>${html}</li>`;
        box.innerHTML = `${p.all.length ? `<div class="day-all">${p.all.map(card).join('')}</div>` : ''}<ol class="day-line">${p.rows.map(r => r.now ? wrap(hhmm(r.at), '<hr aria-label="Şimdi">', 'is-now')
            : r.gap ? wrap(hhmm(r.at), `<${r.view ? `button type="button" data-view="${r.view}"` : 'div'} class="day-gap"><b>${r.text}</b>${r.tip ? `<small>${escapeHtml(r.tip)}</small>` : ''}</${r.view ? 'button' : 'div'}>`, 'is-gap')
                : wrap(hhmm(r.at), card(r), r.done ? 'is-past' : '')).join('')}</ol>`;
    }
    box.classList.toggle('is-quiet', quiet);
}
async function show(date, { force = false, quiet = false } = {}) {
    const mine = ++run, moved = picked !== date;
    picked = date;
    paintHead();
    if (moved && !quiet) {
        for (const el of [$('day-number'), $('day-name')]) el.animate?.([{ opacity: 0, filter: 'blur(10px)', translate: '0 8px' }, { opacity: 1, filter: 'blur(0)', translate: '0 0' }], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320, easing: 'ease-out' });
        tini?.look((weekOf(date).indexOf(date) - 4) / 3, 0.9);
        tini?.hop();
    }
    try {
        const [ok, own] = await Promise.all([readBase(force), readDayOf(date, force)]);
        if (!ok || mine !== run) return;
        plan = dayPlan(date, sourceFor(date, own));
        paintHead();
        paintList(quiet);
    } catch (err) {
        if (mine !== run) return;
        console.warn('Gün okunamadı:', err);
        $('day-line').textContent = '';
        $('day-list').innerHTML = '<div class="day-empty"><p>Kayıtların okunamadı. İnternet bağlantını kontrol et.</p><button type="button" class="day-tip" data-retry>Yeniden dene</button></div>';
    }
}
async function tick(id) {
    const row = [...plan.all, ...plan.rows].find(r => r.dose?.logId === id);
    if (!row) return;
    const taken = row.dose.status !== 'taken';
    row.done = taken;
    paintList(true);
    if (taken) { tini?.hop(); tini?.notes(3); }
    try { await meds.writeDose(uid, row.dose, taken ? 'taken' : 'pending'); perDay.delete(picked); show(picked, { force: true, quiet: true }); } catch (err) { console.error('Doz kaydedilemedi:', err); row.done = !taken; paintList(true); alert('Doz kaydedilemedi.'); }
}

// Tını tarih kartının önünde, sayfanın kenarına oturur
function placeTini() { const W = $('day-tini')?.clientWidth; if (W) tini?.spot({ x: W - 74, base: 40, s: W < 300 ? 40 : 46 }); }
async function showStage() {
    if (tini || navigator.connection?.saveData) return;
    try {
        tiniModule = await import('./tini.js');
        if (tini || !visible()) return;
        tini = tiniModule.mount($('day-tini'), { pose: 'seat' });
        placeTini();
    } catch (err) { console.warn('Tını açılamadı:', err); }
}
function hideStage() { tini?.release(); tini = null; }

function open() { show(picked && weekOf(picked).includes(formatLocalDateYMD()) ? picked : formatLocalDateYMD()); showStage(); }
const go = (view) => { history.pushState({ view }, '', `?view=${view}`); window.showView(view); };
const shift = (date, n) => { const d = parseLocalDate(date); return formatLocalDateYMD(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };

export async function initDay(id) {
    await import("./screens/day.js");
    if (uid !== id) { uid = id; base = null; perDay.clear(); }
    bind();
    if (!screenBound) {
        screenBound = true;
        $('day-main').addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.day) show(b.dataset.day);
            else if (b.dataset.shift) show(shift(picked, Number(b.dataset.shift)));
            else if (b.dataset.dose) tick(b.dataset.dose);
            else if (b.dataset.view) go(b.dataset.view);
            else if ('retry' in b.dataset) show(picked, { force: true });
            else if (b.id === 'day-tap') tiniModule?.tapTini();
        });
        $('day-add').onclick = () => import('./reminders.js').then(m => m.openReminderSheet(null, { dateStr: picked < formatLocalDateYMD() ? formatLocalDateYMD() : picked, repeat: 'once', ...(picked > formatLocalDateYMD() && { time: '09:00' }) }));
        new ResizeObserver(placeTini).observe($('day-tini'));
    }
    open();
}
export function clearDay() {
    hideStage();
    clearTimeout(timer);
    run++;
    uid = null; base = null; plan = null; picked = ''; perDay.clear();
    if ($('dash-day-line')) $('dash-day-line').textContent = 'Günün akışını gör';
    if ($('day-list')) $('day-list').innerHTML = '';
}
