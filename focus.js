// Odak Sayacı ekranı: ödev ya da kitap seçip süreli çalışma, mola ve derslere göre süre. Kayıt biçimi focus-log.js dosyasındadır.
import "./screens/focus.js";
import { db } from "./firebase-config.js";
import { collection, onSnapshot, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { escapeHtml, formatDate, formatLocalDateYMD, parseLocalDate, playBeep, unlockAudio } from "./utils.js";
import { showAlert, showConfirm } from "./sheet.js";
import { swipeRow } from "./swipe.js";
import { deleteWithUndo } from "./undo.js";
import { byDue } from "./task-log.js";
import { barsHtml } from "./trend.js";
import { LENGTHS, byLabel, focusRef, leftMs, minutesText, newTimer, pauseTimer, readTimer, resumeTimer, saveFocus, spentMinutes, writeTimer } from "./focus-log.js";

const LISTENERS = ['focus_sessions', 'focus_tasks', 'focus_books'];
const FREE = { type: 'free', id: null, label: '', course: '' };
const RING = 2 * Math.PI * 88;
const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
let currentUid = null, timer = null, target = FREE, minutes = 25, tasks = [], books = [], sessions = [], loaded = false, ticker = null, wakeLock = null, last = null, bound = false, ending = false;

const daysAgo = (n) => { const d = new Date(); return formatLocalDateYMD(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n)); };
const clock = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const shown = () => Boolean($('view-focus')) && !$('view-focus').classList.contains('hidden');
const same = (a, b) => a.type === b.type && a.id === b.id;
const nameOf = (t) => t?.label || 'Serbest çalışma';

async function keepAwake(on) {
    try {
        if (!on) { await wakeLock?.release(); wakeLock = null; return; }
        if (!wakeLock || wakeLock.released) wakeLock = await navigator.wakeLock?.request('screen') || null;
    } catch { wakeLock = null; }
}
const targets = () => [...tasks.map(t => ({ type: 'task', id: t.id, label: t.title, course: t.course || '' })), ...books.map(b => ({ type: 'book', id: b.id, label: b.title, course: '' })), FREE];

// ---------- Çizim ----------
function ringHtml(part, big, small) {
    return `<div class="fo-ring" role="timer"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="88"/><circle class="fo-arc" id="focus-arc" cx="100" cy="100" r="88" stroke-dasharray="${RING}" stroke-dashoffset="${RING * (1 - part)}"/></svg><strong id="focus-clock">${big}</strong><small>${escapeHtml(small)}</small></div>`;
}
function timerHtml() {
    if (timer) {
        const left = leftMs(timer), rest = timer.mode === 'break', paused = timer.left !== null;
        return `<section class="mzr-card fo-card${rest ? ' is-break' : ''}">${ringHtml(left / (timer.minutes * 60_000), clock(left), rest ? 'Mola' : paused ? 'Durdu' : nameOf(timer.target))}
            <div class="fo-row"><button type="button" class="mzr-btn mzr-secondary" data-do="end">${rest ? 'Molayı bitir' : 'Bitir'}</button><button type="button" class="mzr-btn mzr-primary" data-do="${paused ? 'resume' : 'pause'}">${icon(paused ? 'play_arrow' : 'pause')}${paused ? 'Sürdür' : 'Durdur'}</button></div></section>`;
    }
    const done = last ? `<div class="fo-done"><b>${minutesText(last.minutes)} çalıştın</b><span>${escapeHtml(nameOf(last.target))}</span><button type="button" class="mzr-btn mzr-secondary" data-do="break">5 dakika mola ver</button></div>` : '';
    return `<section class="mzr-card fo-card">${done}${ringHtml(1, `${minutes}:00`, 'Hazır')}
        <div class="mzr-seg" role="group" aria-label="Süre">${LENGTHS.map(n => `<button type="button" data-min="${n}" class="${n === minutes ? 'is-on' : ''}" aria-pressed="${n === minutes}">${n} dk</button>`).join('')}</div>
        <div class="mzr-field"><span class="mzr-label">Ne çalışacaksın?</span><div class="mzr-chips fo-targets">${targets().map((t, i) => `<button type="button" class="mzr-chip${same(t, target) ? ' is-on' : ''}" data-target-no="${i}" aria-pressed="${same(t, target)}">${icon(t.type === 'task' ? 'assignment' : t.type === 'book' ? 'menu_book' : 'edit_note')}<span>${escapeHtml(t.label || 'Serbest')}</span></button>`).join('')}</div></div>
        <button type="button" class="mzr-btn mzr-primary" data-do="start">${icon('play_arrow')}Başla</button></section>`;
}
function statsHtml() {
    if (!loaded) return '';
    const from = daysAgo(6), week = sessions.filter(s => s.dateStr >= from), total = week.reduce((n, s) => n + s.minutes, 0);
    if (!sessions.length) return '<p class="mzr-note mzr-center">Çalıştığın süre derslere göre burada toplanır.</p>';
    const bars = Array.from({ length: 7 }, (_, i) => { const d = daysAgo(6 - i), v = week.filter(s => s.dateStr === d).reduce((n, s) => n + s.minutes, 0); return { label: parseLocalDate(d).toLocaleDateString('tr-TR', { weekday: 'short' }), v, text: String(v), on: i === 6 }; });
    const groups = byLabel(week), top = groups[0]?.minutes || 1;
    return `<section class="mzr-card tr-card"><div class="tr-now"><small>Son 7 gün</small><strong>${minutesText(total)}</strong><span>${week.length} çalışma</span></div>${barsHtml(bars, 'Son 7 gün, dakika')}
        ${groups.length ? `<div class="fo-groups">${groups.map(g => `<div><span><b>${escapeHtml(g.label)}</b><em>${minutesText(g.minutes)}</em></span><i class="lib-bar"><i style="width:${g.minutes / top * 100}%"></i></i></div>`).join('')}</div>` : ''}</section>
        <section><h2>Çalışmalar</h2><div class="mzr-group" id="focus-rows"></div></section>`;
}
function render() {
    const main = $('focus-main');
    if (!main) return;
    main.innerHTML = `<div id="focus-timer">${timerHtml()}</div>${statsHtml()}`;
    $('focus-rows')?.append(...sessions.slice(0, 12).map(s => {
        const el = document.createElement('div');
        el.className = 'lib-row';
        el.innerHTML = `<div class="lib-main"><span class="mzr-icon text-${s.type === 'book' ? 'purple' : 'blue'}">${icon(s.type === 'book' ? 'menu_book' : s.type === 'task' ? 'assignment' : 'timer')}</span><span class="lib-text"><b>${escapeHtml(s.label)}</b><small>${escapeHtml([s.course, s.dateStr === daysAgo(0) ? 'Bugün' : s.dateStr === daysAgo(1) ? 'Dün' : formatDate(s.dateStr, { day: 'numeric', month: 'long' })].filter(Boolean).join(' · '))}</small></span><span class="lib-side">${minutesText(s.minutes)}</span></div>`;
        return swipeRow(el, { onDelete: () => deleteWithUndo([focusRef(currentUid, s.id)], { label: 'Çalışma silindi', errorText: 'Çalışma silinemedi.' }) });
    }));
}
const drawTimer = () => { const el = $('focus-timer'); if (el) el.innerHTML = timerHtml(); };

// ---------- Sayaç ----------
function run() {
    clearInterval(ticker);
    ticker = null;
    keepAwake(Boolean(timer) && timer.left === null && shown());
    if (!timer || timer.left !== null) return;
    ticker = setInterval(tick, 500);
}
function tick() {
    if (!timer) return run();
    const left = leftMs(timer);
    if (left <= 0) return finish(true);
    if (!shown() || !$('focus-clock')) return;
    $('focus-clock').textContent = clock(left);
    $('focus-arc').style.strokeDashoffset = RING * (1 - left / (timer.minutes * 60_000));
}
function set(next) { timer = next; writeTimer(currentUid, timer); drawTimer(); run(); }
function start(mode = 'work', length = minutes) { unlockAudio(); last = null; set(newTimer(length, mode === 'work' ? target : FREE, mode)); }

async function finish(full) {
    if (ending || !timer) return;
    ending = true;
    const done = timer, spent = spentMinutes(done);
    try {
        if (!full && done.mode === 'work' && spent < 1 && !await showConfirm('Bir dakikadan kısa çalışma kaydedilmez.', { title: 'Sayaç dursun mu?', ok: 'Durdur', danger: false })) return;
        last = done.mode === 'work' && spent >= 1 ? { minutes: spent, target: done.target } : null;
        set(null);
        saveFocus(currentUid, done, full ? done.endsAt : Date.now()).catch(err => { console.error('Çalışma kaydedilemedi:', err); alert('Çalışma kaydedilemedi.'); });
        if (full) {
            playBeep(); setTimeout(playBeep, 350);
            navigator.vibrate?.([80, 60, 80]);
            if (!shown()) showAlert(done.mode === 'work' ? `${done.minutes} dakika doldu: ${nameOf(done.target)}. Biraz ara ver.` : 'Mola bitti, devam edebilirsin.', done.mode === 'work' ? 'Odak süresi bitti' : 'Mola bitti');
        }
    } finally { ending = false; }
}

/** Ödev satırından ya da asistandan: hedefi seçer; begin ise sayacı da başlatır. Süren sayaç varsa ona dokunmaz. */
export function chooseFocus(next, { length, begin = false } = {}) {
    if (timer) return false;
    target = { ...FREE, ...next };
    if (length) minutes = length;
    last = null;
    if (begin) start(); else drawTimer();
    return true;
}
export const focusTargets = targets;
/** Asistandan: süren sayacı durdurur, sürdürür ya da bitirir. Ne yaptığını döndürür, sayaç yoksa null. */
export async function controlFocus(act) {
    if (!timer) return null;
    const paused = timer.left !== null, rest = timer.mode === 'break';
    if (act === 'pause') { if (paused) return 'Sayaç zaten durmuş.'; set(pauseTimer(timer)); return 'Sayaç durdu.'; }
    if (act === 'resume') { if (!paused) return 'Sayaç zaten sürüyor.'; set(resumeTimer(timer)); return 'Sayaç sürüyor.'; }
    await finish(false);
    if (timer) return 'Sayaç sürüyor, kullanıcı bitirmekten vazgeçti.';
    return rest ? 'Mola bitti.' : last ? `Sayaç bitti: ${minutesText(last.minutes)} çalışma kaydedildi.` : 'Sayaç durdu, bir dakikadan kısa olduğu için kaydedilmedi.';
}

function listen() {
    const col = (name) => collection(db, 'users', currentUid, name), rows = (s) => s.docs.map(d => ({ id: d.id, ...d.data() })), warn = (err) => console.error('Odak kayıtları okunamadı:', err);
    registerFirestoreListener(LISTENERS[0], onSnapshot(query(col('focus_sessions'), where('dateStr', '>=', daysAgo(30))), s => { sessions = rows(s).map(x => ({ ...x, minutes: Number(x.minutes) || 0 })).sort((a, b) => b.id.localeCompare(a.id)); loaded = true; render(); }, warn));
    registerFirestoreListener(LISTENERS[1], onSnapshot(query(col('tasks'), where('done', '==', false)), s => { tasks = rows(s).filter(t => t.dueDate).sort(byDue).slice(0, 12); if (!timer) drawTimer(); }, warn));
    registerFirestoreListener(LISTENERS[2], onSnapshot(query(col('books'), where('status', '==', 'reading')), s => { books = rows(s).slice(0, 6); if (!timer) drawTimer(); }, warn));
}
const unlisten = () => LISTENERS.forEach(unregisterFirestoreListener);

function bind() {
    if (bound) return;
    bound = true;
    $('focus-main').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const { do: act, min, targetNo } = b.dataset;
        if (min) { minutes = Number(min); last = null; drawTimer(); }
        else if (targetNo !== undefined) { target = targets()[Number(targetNo)] || FREE; const at = b.parentElement.scrollTop; drawTimer(); $('focus-timer').querySelector('.fo-targets').scrollTop = at; }
        else if (act === 'start') start();
        else if (act === 'break') start('break', 5);
        else if (act === 'pause') set(pauseTimer(timer));
        else if (act === 'resume') { unlockAudio(); set(resumeTimer(timer)); }
        else if (act === 'end') finish(false);
    });
    document.addEventListener('viewChanged', (e) => { if (e.detail?.viewId === 'view-focus') { listen(); render(); } else unlisten(); run(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && timer) { tick(); run(); } });
}
export function initFocus(uid) {
    currentUid = uid;
    timer = readTimer(uid);
    if (timer?.mode === 'work') target = { ...FREE, ...timer.target };
    bind();
    render();
    listen();
    run();
}
export function clearFocus() {
    clearInterval(ticker); keepAwake(false); unlisten();
    currentUid = null; timer = null; target = FREE; tasks = []; books = []; sessions = []; loaded = false; last = null;
}
