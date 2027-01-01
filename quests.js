// Günlük Görevler: ana sayfadaki satır, ekran, takvim ve altın. Görevler kayıtlardan kendiliğinden tamamlanır; kurallar quest-core.js dosyasındadır.
import { db } from "./firebase-config.js";
import { collection, doc, getDoc, getDocs, increment, query, runTransaction, serverTimestamp, setDoc, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, formatDate, formatLocalDateYMD, parseLocalDate } from "./utils.js";
import { closeSheet, openSheet } from "./sheet.js";
import { byDue, daysLeft } from "./task-log.js";
import { addGamesBoxCoins } from "./dashboard.js";
import { settleFocus } from "./focus-log.js";
import { grow } from "./motion.js";
import { questGift } from "./pals-core.js";
import { ALL_COINS, DAY_NEEDS, QUESTS, QUEST_COINS, cleanSettings, dayDone, monthGrid, pickQuests, questCoins, questState, questStreak, shiftMonth } from "./quest-core.js";

const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const PAGE_STEPS = [5, 10, 15, 20, 30, 40, 50, 75, 100], FOCUS_STEPS = [15, 25, 30, 45, 60, 90, 120];
let currentUid = null, months = {}, settings = cleanSettings(), today = null, streak = 0, shownMonth = null, bound = false, timer = null, busy = null, again = false, justWon = 0, failed = false, lateDay = '';

const questRef = (uid, id) => doc(db, 'users', uid, 'quests', id);
const cacheKey = (uid) => `miz_quests_dash_${uid}`;
const visible = (id) => { const el = $(id); return Boolean(el) && !el.classList.contains('hidden'); };

// ---------- Kayıtları okuma ----------
/** Bir günün bütün görevlerinin durumu; ekran ve asistan ortak kullanır */
export async function readDay(uid, day) {
    const col = (name) => collection(db, 'users', uid, name), rows = (q) => getDocs(q).then(s => s.docs.map(d => ({ id: d.id, ...d.data() })));
    const one = (name, id) => getDoc(doc(col(name), id)).then(s => s.data() || {}), on = (name, field = 'dateStr') => rows(query(col(name), where(field, '==', day)));
    const from = parseLocalDate(day), to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
    const [sum, water, meals, pages, english, workouts, stretches, open, finished, worked, focus, body, books, meds, medLogs] = await Promise.all([
        one('summary', `daily-${day}`), one('settings', 'water'), rows(query(col('calorieLogs'), where('createdAt', '>=', from), where('createdAt', '<', to))),
        one('reading_days', day.slice(0, 7)), one('english', 'progress'), on('workout_logs'), on('stretch_sessions'),
        rows(query(col('tasks'), where('done', '==', false))), on('tasks', 'doneAt'), on('tasks', 'workedAt'), on('focus_sessions'), one('body_logs', day),
        rows(query(col('books'), where('status', '==', 'reading'))), rows(col('meds_items')), on('meds_logs')
    ]);
    let doses = [];
    if (meds.length) doses = (await import('./meds.js')).buildDoses(meds, medLogs, day).filter(d => d.med.frequency !== 'as_needed');
    const tasks = open.filter(t => t.dueDate).sort(byDue), now = parseLocalDate(day);
    return {
        water: Number(sum.waterAmount) || 0, waterGoal: Number(water.dailyGoal) || Number(sum.waterGoal) || 2000, meals: meals.length, pages: Math.max(0, Number(pages.days?.[day.slice(8)]) || 0),
        english: Number(english.days?.[day]) || 0, englishGoal: Number(english.goal) || 20, moves: workouts.filter(w => w.status === 'completed').length + stretches.length,
        taskWork: finished.length + worked.length + focus.filter(f => f.type === 'task').length, nextTask: tasks[0]?.title || '', taskSoon: tasks.some(t => daysLeft(t, now) <= 3),
        focus: focus.reduce((n, f) => n + (Number(f.minutes) || 0), 0), slept: Number(body.sleepMin) > 0 ? 1 : 0,
        hasBook: books.length > 0, hasEnglish: Boolean(english.level), hasTask: tasks.length > 0,
        doses: { total: doses.length, taken: doses.filter(d => d.status === 'taken').length }
    };
}
async function loadMonth(uid, month, force = false) {
    if (force || !months[month]) { const s = await getDoc(questRef(uid, month)); if (uid === currentUid) months[month] = s.data()?.days || {}; }
    return months[month] || {};
}
const recordOf = (day) => months[day.slice(0, 7)]?.[day.slice(8)];
const remember = (day, rec) => { months[day.slice(0, 7)] = { ...months[day.slice(0, 7)], [day.slice(8)]: rec }; };

/** Biten görevleri yazar. Altın aynı işlemde ve sunucudaki kayda bakılarak verilir; iki cihaz aynı görevi iki kez ödetemez. */
async function pay(uid, day, ids, done) {
    const month = questRef(uid, day.slice(0, 7)), key = day.slice(8);
    return runTransaction(db, async (tx) => {
        const old = (await tx.get(month)).data()?.days?.[key] || {}, before = old.done || [], after = [...new Set([...before, ...done])], coins = questCoins(ids, before, after);
        if (after.length === before.length) return { rec: { ...old, ids }, coins: 0 };
        const rec = { ids, done: after, coins: (Number(old.coins) || 0) + coins };
        tx.set(month, { days: { [key]: rec }, updatedAt: serverTimestamp() }, { merge: true });
        if (coins) tx.set(doc(db, 'users', uid, 'games', 'progress'), { coins: increment(coins), updatedAt: serverTimestamp() }, { merge: true });
        // Dostların maması ve sevgisi de aynı işlemde verilir (pals.js)
        const gift = questGift(ids, before, after);
        tx.set(doc(db, 'users', uid, 'games', 'pals'), { food: increment(gift.food), love: increment(gift.love), quests: increment(gift.quests), updatedAt: serverTimestamp() }, { merge: true });
        return { rec, coins };
    });
}
async function settleDay(uid, day, fresh) {
    let rec = recordOf(day);
    if (!rec?.ids?.length && !fresh) return null;
    const data = await readDay(uid, day);
    if (!rec?.ids?.length) {
        const ids = pickQuests(day, data, settings, rec?.done || []);
        rec = { ids, done: rec?.done || [], coins: rec?.coins || 0 };
        setDoc(questRef(uid, day.slice(0, 7)), { days: { [day.slice(8)]: rec }, updatedAt: serverTimestamp() }, { merge: true }).catch(err => console.warn('Görevler kaydedilemedi:', err));
        remember(day, rec);
    }
    const list = rec.ids.filter(id => QUESTS[id]).map(id => questState(id, data, settings, rec.done)), done = list.filter(q => q.done).map(q => q.id);
    let coins = 0;
    if (done.some(id => !rec.done.includes(id))) {
        // Bağlantı yoksa görev bitmiş görünür, altın bağlantı gelince verilir
        try { const paid = await pay(uid, day, rec.ids, done); coins = paid.coins; if (uid === currentUid) remember(day, paid.rec); } catch (err) { console.warn('Görev altını bekliyor:', err); }
    }
    return { day, list, done: done.length, total: list.length, doses: data.doses, coins };
}

async function refresh() {
    const uid = currentUid;
    if (!uid || document.visibilityState !== 'visible') return;
    if (busy) { again = true; return; }
    const now = new Date(), day = formatLocalDateYMD(now), yesterday = formatLocalDateYMD(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    busy = (async () => {
        await settleFocus(uid);
        settings = cleanSettings((await getDoc(questRef(uid, 'settings'))).data());
        await loadMonth(uid, day.slice(0, 7), true);
        await loadMonth(uid, yesterday.slice(0, 7));
        // Gece geç yazılan kayıtlar dünün görevine sayılsın; her açılışta bir kez bakılır
        const old = lateDay === day ? null : recordOf(yesterday), late = old && old.done.length < old.ids.length ? await settleDay(uid, yesterday, false) : null;
        lateDay = day;
        const next = await settleDay(uid, day, true);
        if (uid !== currentUid) return;
        const won = (late?.coins || 0) + (next?.coins || 0);
        if (won) { justWon = won; addGamesBoxCoins(uid, won); setTimeout(() => { justWon = 0; paintStrip(); }, 6000); }
        today = next;
        let s = questStreak(months, now);
        // Seri okunan aylardan eskiye uzanıyorsa önceki ay da okunur
        for (let i = 0; i < 24 && !months[s.from.slice(0, 7)]; i++) { await loadMonth(uid, s.from.slice(0, 7)); s = questStreak(months, now); }
        streak = s.count;
        failed = false;
    })().catch(err => { failed = true; console.warn('Günlük görevler hazırlanamadı:', err); });
    await busy;
    busy = null;
    if (uid !== currentUid) return;
    paintStrip();
    document.dispatchEvent(new CustomEvent('mizirap:questsChanged', { detail: today?.list || [] }));
    if (visible('view-quests')) render();
    if (again) { again = false; schedule(300); }
}
function schedule(ms = 1200) { clearTimeout(timer); timer = setTimeout(refresh, ms); }

// ---------- Ana sayfadaki satır ----------
let lastDone = null, cheerDue = false;
// Günün son görevi bitince konfeti; başka ekrandayken bittiyse ana sayfaya dönünce
function cheer() {
    if (!cheerDue || !visible('view-dashboard')) return;
    cheerDue = false;
    import('./game-fx.js').then(m => m.confetti(50)).catch(() => {});
}
function drawStrip({ done, total, streak: run, next }) {
    const el = $('dashboard-quests');
    if (!el) return;
    el.classList.remove('hidden');
    el.classList.toggle('is-full', done >= total);
    el.innerHTML = `${icon(done >= total ? 'emoji_events' : 'flag')}<span class="qs-text"><b>Bugün ${done}/${total}</b><small>${escapeHtml(justWon ? `+${justWon} altın ve mama kazandın` : next)}</small></span>${run > 1 ? `<span class="qs-run" aria-label="${run} günlük seri">${icon('local_fire_department')}${run}</span>` : ''}${icon('chevron_right')}<i class="lib-bar"><i style="width:${total ? done / total * 100 : 0}%"></i></i>`;
    if (lastDone === done) return;
    grow(el.querySelector('.lib-bar i'), { from: lastDone || 0, to: done, axis: 'x' });
    if (lastDone !== null && done > lastDone && done >= total) cheerDue = true;
    lastDone = done;
    cheer();
}
function paintStrip() {
    if (!today?.total) return;
    const next = today.list.find(q => !q.done), view = { day: today.day, done: today.done, total: today.total, streak, next: next ? next.name : 'Bütün görevler tamam' };
    drawStrip(view);
    try { localStorage.setItem(cacheKey(currentUid), JSON.stringify(view)); } catch { /* yalnızca çizilir */ }
}

// ---------- Ekran ----------
const dayRecText = (rec) => rec?.ids?.length ? `${rec.done?.length || 0} / ${rec.ids.length} görev` : 'kayıt yok';
function calendarHtml() {
    const month = shownMonth, days = months[month] || {}, now = formatLocalDateYMD(), first = parseLocalDate(`${month}-01`), full = Object.values(days).filter(dayDone).length;
    const cells = monthGrid(month).map(d => {
        if (!d) return '<span></span>';
        const rec = days[d], ymd = `${month}-${d}`, part = rec?.ids?.length ? (rec.done?.length || 0) / rec.ids.length : 0;
        return `<span class="qs-day${part >= 1 ? ' is-all' : dayDone(rec) ? ' is-ok' : part ? ' is-some' : ''}${ymd === now ? ' is-today' : ''}${ymd > now ? ' is-next' : ''}" role="img" aria-label="${escapeHtml(formatDate(ymd, { day: 'numeric', month: 'long' }))}: ${dayRecText(rec)}">${Number(d)}</span>`;
    }).join('');
    return `<section class="mzr-card qs-cal">
        <div class="qs-cal-head"><button type="button" class="mzr-round" data-month="-1" aria-label="Önceki ay">${icon('chevron_left')}</button><h2>${escapeHtml(first.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' }))}</h2><button type="button" class="mzr-round" data-month="1" aria-label="Sonraki ay" ${month >= now.slice(0, 7) ? 'disabled' : ''}>${icon('chevron_right')}</button></div>
        <div class="qs-grid"><b>Pt</b><b>Sa</b><b>Ça</b><b>Pe</b><b>Cu</b><b>Ct</b><b>Pz</b>${cells}</div>
        <p class="mzr-note">${full ? `Bu ay ${full} gün en az ${DAY_NEEDS} görev bitti.` : `En az ${DAY_NEEDS} görevin bittiği günler burada renklenir.`}</p>
    </section>`;
}
function render() {
    const main = $('quests-main');
    if (!main) return;
    if (!today) { main.innerHTML = failed ? '<p class="mzr-text">Görevler okunamadı. İnternet bağlantını kontrol et.</p><button type="button" class="mzr-btn mzr-secondary" data-retry>Yeniden dene</button>' : '<p class="mzr-note mzr-center">Yükleniyor...</p>'; return; }
    const { list, done, total, doses } = today, all = done >= total;
    main.innerHTML = `
        <section class="mzr-card qs-top">
            <span class="lib-ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="lib-ring-bed" cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="42" stroke-dasharray="263.9" stroke-dashoffset="${263.9 * (1 - (total ? done / total : 0))}"/></svg><b>${done}/${total}</b></span>
            <div><h2>${all ? 'Bugün tamam' : done ? 'İyi gidiyor' : 'Bugünün görevleri'}</h2><p>${streak > 1 ? `${streak} günlük seri. ` : ''}${all ? `Hepsini bitirdin, ${ALL_COINS} altın ödül aldın.` : `Hepsi bitince ${ALL_COINS} altın ödül var.`}</p></div>
        </section>
        <section><div class="mzr-group">${list.map(q => `<button type="button" class="lib-row lib-main is-hit qs-row${q.done ? ' is-done' : ''}" data-view="${q.view}">
            <span class="mzr-icon text-${q.done ? 'green' : q.tone}">${icon(q.done ? 'check' : q.icon)}</span><span class="lib-text"><b>${escapeHtml(q.name)}</b><small>${escapeHtml(q.text)}</small>${q.part > 0 && !q.done ? `<i class="lib-bar"><i style="width:${q.part * 100}%"></i></i>` : ''}</span><span class="lib-side qs-coin" aria-label="${q.done ? 'Tamam' : `${QUEST_COINS} altın`}">${q.done ? 'Tamam' : `${icon('paid')}+${QUEST_COINS}`}</span></button>`).join('')}
            ${doses.total ? `<button type="button" class="lib-row lib-main is-hit qs-row" data-view="view-meds"><span class="mzr-icon text-${doses.taken >= doses.total ? 'green' : 'blue'}">${icon('medication')}</span><span class="lib-text"><b>İlaç ve takviye</b><small>${doses.taken} / ${doses.total} doz alındı, altın vermez</small></span></button>` : ''}</div>
            <p class="mzr-note">Ayrıca işaretlemen gerekmez, kaydını girince görev kendiliğinden biter.</p></section>
        <section><div class="mzr-group"><button type="button" class="lib-row lib-main is-hit" data-view="view-pals"><span class="mzr-icon text-purple">${icon('pets')}</span><span class="lib-text"><b>Dostlar</b><small>Her görev 1 mama ve 1 sevgi getirir</small></span>${icon('chevron_right')}</button></div></section>
        ${calendarHtml()}
        <p class="mzr-note">Bir gün, en az ${DAY_NEEDS} görev bitince seriye sayılır. Yedi günde bir gün boş geçersen seri bozulmaz.</p>`;
}

// ---------- Tercihler ----------
const near = (steps, v, dir) => dir > 0 ? steps.find(x => x > v) ?? v : [...steps].reverse().find(x => x < v) ?? v;
let draft = null;
function drawSettings() {
    const step = (key, label, unit) => `<div class="mzr-row"><span class="mzr-row-label">${label}</span><button type="button" class="mzr-round" data-step="${key}" data-dir="-1" aria-label="${label} azalt">${icon('remove')}</button><span class="mzr-row-value qs-num">${draft[key]} ${unit}</span><button type="button" class="mzr-round" data-step="${key}" data-dir="1" aria-label="${label} artır">${icon('add')}</button></div>`;
    $('quests-settings').innerHTML = `<div class="mzr-group">${Object.entries(QUESTS).map(([id, q]) => `<label class="mzr-row"><span class="mzr-row-label">${escapeHtml(typeof q.name === 'function' ? q.name(id === 'read' ? draft.pages : id === 'focus' ? draft.focus : today?.list.find(x => x.id === id)?.goal || 20) : q.name)}</span><input type="checkbox" role="switch" class="mzr-switch" data-quest="${id}" ${draft.off.includes(id) ? '' : 'checked'}></label>`).join('')}</div>
        <div class="mzr-group">${step('pages', 'Okuma hedefi', 'sayfa')}${step('focus', 'Odak hedefi', 'dk')}</div>
        <p class="mzr-note">Açık bıraktıklarından her gün en çok 5 görev seçilir. Bugün bitirdiklerin listede kalır.</p>`;
}
function saveSettings() {
    if (draft.off.length > Object.keys(QUESTS).length - 1) { alert('En az bir görev açık kalmalı.'); return; }
    closeSheet('quests-modal');
    return applySettings(draft);
}
async function applySettings(next) {
    const uid = currentUid, day = formatLocalDateYMD();
    settings = cleanSettings(next);
    setDoc(questRef(uid, 'settings'), { ...settings, updatedAt: serverTimestamp() }).catch(err => { console.error('Görev tercihi kaydedilemedi:', err); alert('Kaydedilemedi.'); });
    try {
        const data = await readDay(uid, day), rec = recordOf(day) || { done: [] }, next = { ids: pickQuests(day, data, settings, rec.done), done: rec.done, coins: rec.coins || 0 };
        await setDoc(questRef(uid, day.slice(0, 7)), { days: { [day.slice(8)]: next }, updatedAt: serverTimestamp() }, { merge: true });
    } catch (err) { console.warn('Bugünün görevleri yenilenemedi:', err); }
    schedule(50);
}

function bind() {
    if (bound) return;
    bound = true;
    document.addEventListener('viewChanged', (e) => { const v = e.detail?.viewId; if (v === 'view-dashboard') { cheer(); schedule(400); } });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(600); });
    document.addEventListener('mizirap:summaryChanged', () => schedule());
}
/** Açılışta ana sayfa satırını başlatır; ekran açılmadan da görevler tamamlanır */
export function startQuests(uid) {
    currentUid = uid;
    bind();
    try { const old = JSON.parse(localStorage.getItem(cacheKey(uid))); if (old?.day === formatLocalDateYMD()) drawStrip(old); } catch { /* bozuk kayıt */ }
    schedule(0);
}

let screenBound = false;
export async function initQuests(uid) {
    await import("./screens/quests.js");
    if (!currentUid) startQuests(uid);
    if (!screenBound) {
        screenBound = true;
        $('quests-main').addEventListener('click', async (e) => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.view) { history.pushState({ view: b.dataset.view }, '', `?view=${b.dataset.view}`); window.showView(b.dataset.view); }
            else if (b.dataset.month) { shownMonth = shiftMonth(shownMonth, Number(b.dataset.month)); await loadMonth(currentUid, shownMonth).catch(() => {}); render(); }
            else if ('retry' in b.dataset) { failed = false; render(); schedule(0); }
        });
        $('quests-edit').onclick = () => { draft = { ...settings, off: [...settings.off] }; drawSettings(); openSheet('quests-modal'); };
        $('quests-save').onclick = saveSettings;
        $('quests-settings').addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (!b) return; const k = b.dataset.step; draft[k] = near(k === 'pages' ? PAGE_STEPS : FOCUS_STEPS, draft[k], Number(b.dataset.dir)); drawSettings(); $('quests-settings').querySelector(`[data-step="${k}"][data-dir="${b.dataset.dir}"]`)?.focus({ preventScroll: true }); });
        $('quests-settings').addEventListener('change', (e) => { const id = e.target.dataset.quest; if (id) draft.off = e.target.checked ? draft.off.filter(x => x !== id) : [...draft.off, id]; });
        $('quests-modal').querySelector('.mzr-scrim').addEventListener('click', () => closeSheet('quests-modal'));
        document.addEventListener('viewChanged', (e) => { if (e.detail?.viewId === 'view-quests') open(); });
    }
    open();
}
function open() { shownMonth = formatLocalDateYMD().slice(0, 7); render(); schedule(0); }

/** Dostlar ekranı için: bugünün görev listesi */
export async function questsToday(uid) {
    if (!currentUid) startQuests(uid);
    if (!today) await refresh();
    return today?.list || [];
}
/** Asistan için: bugünün görevleri tek metin */
export async function questSummary(uid) {
    if (!currentUid) currentUid = uid;
    await refresh();
    if (!today) return 'Günlük görevler okunamadı.';
    return `Bugün ${today.done}/${today.total} görev tamam, seri ${streak} gün. ${today.list.map(q => `${q.name}: ${q.done ? 'tamam' : q.text}`).join(' ; ')}`;
}
/** Asistan için: görev tercihlerini değiştirir. off ve on görev kimlikleri, pages ve focus hedeflerdir */
export async function changeQuests(uid, { off = [], on = [], pages, focus }) {
    if (!currentUid) currentUid = uid;
    await refresh();
    if (failed) throw new Error('Günlük görevler okunamadı.');
    const next = cleanSettings({ off: [...new Set([...settings.off, ...off])].filter(id => !on.includes(id)), pages: pages || settings.pages, focus: focus || settings.focus });
    if (next.off.length >= Object.keys(QUESTS).length) throw new Error('En az bir görev açık kalmalı.');
    await applySettings(next);
    const nameOf = (id) => typeof QUESTS[id].name === 'function' ? QUESTS[id].name(id === 'read' ? next.pages : id === 'focus' ? next.focus : 20) : QUESTS[id].name;
    return `Açık görevler: ${Object.keys(QUESTS).filter(id => !next.off.includes(id)).map(nameOf).join(', ')}.${next.off.length ? ` Kapalı: ${next.off.map(nameOf).join(', ')}.` : ''}`;
}
export function clearQuests() {
    clearTimeout(timer);
    currentUid = null; months = {}; today = null; streak = 0; justWon = 0; lastDone = null; cheerDue = false; failed = false; lateDay = ''; settings = cleanSettings();
    $('dashboard-quests')?.classList.add('hidden');
}
