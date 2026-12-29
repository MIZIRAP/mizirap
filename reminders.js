// Uygulama içi hatırlatıcılar: liste ekranı, ekleme penceresi ve zamanı gelince üstte çıkan kart.
// Kayıt: users/{uid}/reminders { title, kind, times[], days[] (0=Pazar; boşsa her gün), dateStr (bir kezlikse),
// active, done: { dateStr, time }, snooze: { dateStr, time }, routineId }
// done.time ve öncesi o gün için tamamlanmış sayılır.
import "./screens/reminders.js";
import { db } from "./firebase-config.js";
import { collection, doc, addDoc, updateDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { escapeHtml, formatLocalDateYMD, parseLocalDate, playBeep, settleSave } from "./utils.js";
import { openSheet, closeSheet } from "./sheet.js";
import { swipeRow } from "./swipe.js";
import { deleteWithUndo } from "./undo.js";

export const REMINDER_KINDS = {
    genel: { label: 'Genel', icon: 'notifications', color: 'blue', view: null },
    su: { label: 'Su', icon: 'water_drop', color: 'blue', view: 'view-water' },
    esneme: { label: 'Esneme ve fizyoterapi', icon: 'self_improvement', color: 'green', view: 'view-stretch' },
    antrenman: { label: 'Antrenman', icon: 'fitness_center', color: 'purple', view: 'view-workout' },
    ogun: { label: 'Öğün', icon: 'restaurant', color: 'amber', view: 'view-calories' },
    ilac: { label: 'İlaç ve takviye', icon: 'medication', color: 'green', view: 'view-meds' },
    kitap: { label: 'Kitap', icon: 'menu_book', color: 'purple', view: 'view-books' },
    odev: { label: 'Ödev', icon: 'assignment', color: 'blue', view: 'view-tasks' },
    uyku: { label: 'Uyku', icon: 'bedtime', color: 'purple', view: 'view-body' }
};
const DAY_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const LISTENER = 'reminders_all';
const SNOOZE_MIN = 10;
const CHECK_MS = 10_000;
const SHOW_MS = 10_000;            // kart bu sürede kendiliğinden gizlenir, kayıt bekler
// Bu ekranlarda kart araya girmez; çıkınca görünür
const QUIET_VIEWS = ['view-game', 'view-active-session', 'view-stretch-player', 'view-reading-session', 'view-english-play', 'view-reader'];

let currentUid = null;
let items = [];
let loaded = false;
let serverSynced = false;
let loadError = false;
let timer = null;
let shown = null;                  // ekrandaki kart: { id, key }
const announced = new Set();       // sesi bir kez çalınanlar
const putAway = new Set();         // kartı gizlenen ama hâlâ bekleyen saatler (oturum boyunca)
let hideTimer = null;
let editingId = null;
let routineLink = null;            // { id, name } seanstan açıldıysa

// ---------- Zaman hesabı ----------
const pad = (n) => String(n).padStart(2, '0');
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const fromMin = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const cleanTime = (t) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim());
    return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? `${pad(m[1])}:${m[2]}` : null;
};
const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
const runsOn = (r, date) => r.dateStr ? r.dateStr === formatLocalDateYMD(date) : !(r.days?.length) || r.days.includes(date.getDay());

// Şu an bekleyen hatırlatma saati; yoksa null. Gün içinde kaçan saatlerden yalnızca sonuncusu gösterilir.
export function dueTime(r, now = new Date()) {
    if (!r.active || !r.times?.length) return null;
    const today = formatLocalDateYMD(now);
    const clock = hhmm(now);
    const doneToday = r.done?.dateStr === today ? r.done.time : '';
    if (r.snooze?.dateStr > today) return null;
    if (r.snooze?.dateStr === today && r.snooze.time > doneToday) return r.snooze.time <= clock ? r.snooze.time : null;
    if (r.dateStr && r.dateStr < today) return doneToday ? null : r.times.at(-1);
    if (!runsOn(r, now)) return null;
    return r.times.filter(t => t <= clock && t > doneToday).at(-1) || null;
}

// Bir sonraki hatırlatma: { date, time } ya da null
export function nextTime(r, now = new Date()) {
    if (!r.active || !r.times?.length) return null;
    const clock = hhmm(now);
    const today = formatLocalDateYMD(now);
    if (r.snooze?.dateStr && r.snooze?.time && (r.snooze.dateStr > today || (r.snooze.dateStr === today && r.snooze.time > clock))) {
        return { date: parseLocalDate(r.snooze.dateStr), time: r.snooze.time };
    }
    if (r.dateStr) {
        const time = r.dateStr > today ? r.times[0] : r.dateStr === today ? r.times.find(t => t > clock) : null;
        return time ? { date: parseLocalDate(r.dateStr), time } : null;
    }
    for (let i = 0; i <= 7; i++) {
        const date = addDays(now, i);
        const time = runsOn(r, date) ? (i ? r.times[0] : r.times.find(t => t > clock)) : null;
        if (time) return { date, time };
    }
    return null;
}

// Bir kezlik hatırlatıcının ileride saati kalmadı mı (kapalı olsa da)
export const isPast = (r, now = new Date()) => Boolean(r.dateStr) && !nextTime({ ...r, active: true, snooze: null }, now);

const dayName = (date, now = new Date()) => {
    const ymd = formatLocalDateYMD(date);
    if (ymd === formatLocalDateYMD(now)) return 'Bugün';
    if (ymd === formatLocalDateYMD(addDays(now, 1))) return 'Yarın';
    return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
};

export function repeatText(r) {
    const days = r.days || [];
    const times = r.times || [];
    const when = r.dateStr ? dayName(parseLocalDate(r.dateStr))
        : !days.length || days.length === 7 ? 'Her gün'
            : days.length === 5 && !days.includes(0) && !days.includes(6) ? 'Hafta içi'
                : days.length === 2 && days.includes(0) && days.includes(6) ? 'Hafta sonu'
                    : [1, 2, 3, 4, 5, 6, 0].filter(d => days.includes(d)).map(d => DAY_SHORT[d]).join(', ');
    if (times.length < 2) return when;
    const gap = toMin(times[1]) - toMin(times[0]);
    // Aralık bütün saatlerde aynı değilse ya da yalnızca iki saat varsa saatler yazılır
    if (times.length === 2 || times.some((t, i) => i && toMin(t) - toMin(times[i - 1]) !== gap)) {
        return `${when}, ${times.slice(0, -1).join(', ')} ve ${times.at(-1)}`;
    }
    return `${when}, ${times.at(-1)} saatine kadar ${gap % 60 ? `${gap} dakikada` : `${gap / 60} saatte`} bir`;
}

// Ekrandaki form ve asistan aynı denetimden geçer
export function buildReminder({ title, kind, time, days, dateStr, everyHours, until, routineId }, now = new Date()) {
    const name = String(title || '').trim().slice(0, 80);
    if (!name) throw new Error('Hatırlatıcı için bir ad yaz.');
    const first = cleanTime(time);
    if (!first) throw new Error('Saat SS:DD biçiminde olmalı (örn. 09:00).');
    const weekDays = [...new Set((Array.isArray(days) ? days : []).map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    let date = null;
    if (!Array.isArray(days)) {
        const today = formatLocalDateYMD(now);
        date = dateStr || (first > hhmm(now) ? today : formatLocalDateYMD(addDays(now, 1)));
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || formatLocalDateYMD(parseLocalDate(date)) !== date) throw new Error('Tarih geçersiz.');
        if (date < today || (date === today && first <= hhmm(now))) throw new Error('Bu saat geçmiş. İleri bir zaman seç.');
    }
    const times = [first];
    const gap = Math.round(Number(everyHours) * 60) || 0;
    if (gap > 0) {
        const end = cleanTime(until) || '22:00';
        if (end <= first) throw new Error('Bitiş saati başlangıçtan sonra olmalı.');
        if (gap < 15) throw new Error('Tekrar aralığı en az 15 dakika olabilir.');
        for (let m = toMin(first) + gap; m <= toMin(end); m += gap) times.push(fromMin(m));
    }
    return {
        title: name, kind: REMINDER_KINDS[kind] ? kind : 'genel', times, days: weekDays, dateStr: date, active: true,
        // Bugün geçmiş saatler hemen "kaçtı" diye çıkmasın
        done: { dateStr: formatLocalDateYMD(now), time: hhmm(now) }, snooze: null, routineId: routineId || null
    };
}

// ---------- Kayıt ----------
const refOf = (id) => doc(db, "users", currentUid, "reminders", id);
const write = (id, data) => updateDoc(refOf(id), { ...data, updatedAt: serverTimestamp() }).catch(err => {
    console.error('Hatırlatıcı yazılamadı:', err);
    alert('Hatırlatıcı güncellenemedi.');
});

function complete(r) {
    const now = new Date();
    // Bir kezlik hatırlatıcı, o gün başka saati kalmadıysa biter
    write(r.id, { done: { dateStr: formatLocalDateYMD(now), time: hhmm(now) }, snooze: null, ...(isPast(r, now) ? { active: false } : {}) });
}
export function snoozeUntil(now = new Date()) {
    const target = new Date(now.getTime() + SNOOZE_MIN * 60_000);
    return { dateStr: formatLocalDateYMD(target), time: hhmm(target) };
}
function snooze(r) {
    const now = new Date();
    write(r.id, { done: { dateStr: formatLocalDateYMD(now), time: hhmm(now) }, snooze: snoozeUntil(now) });
}

// ---------- Üstte çıkan kart ----------
function card() {
    let el = document.getElementById('mzr-remind');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'mzr-remind';
    el.className = 'mzr-remind';
    el.setAttribute('role', 'alert');
    el.inert = true;
    el.innerHTML = `
        <button type="button" class="mzr-remind-main" data-remind="open">
            <span class="mzr-icon"><span class="material-symbols-rounded"></span></span>
            <span class="mzr-remind-text"><strong></strong><small></small></span>
        </button>
        <div class="mzr-remind-acts">
            <button type="button" class="mzr-btn mzr-secondary" data-remind="snooze">${SNOOZE_MIN} dk ertele</button>
            <button type="button" class="mzr-btn mzr-primary" data-remind="done">Tamam</button>
        </div>`;
    // Yukarı kaydırınca gizlenir; "Tamam" sayılmaz
    let startY = null, swiped = false;
    el.addEventListener('pointerdown', (e) => { startY = e.clientY; swiped = false; });
    el.addEventListener('pointerup', (e) => {
        if (startY !== null && startY - e.clientY > 24) { swiped = true; putCardAway(); }
        startY = null;
    });
    el.addEventListener('pointercancel', () => { startY = null; });
    el.addEventListener('click', (e) => {
        if (swiped) { swiped = false; return; }
        const action = e.target.closest('[data-remind]')?.dataset.remind;
        const r = items.find(i => i.id === shown?.id);
        if (!action || !r) return;
        // Kayıt dinleyiciden hemen döner; sıradaki bekleyen kart kendiliğinden gelir
        if (action === 'snooze') snooze(r);
        else complete(r);
        if (action === 'open') openTarget(r);
    });
    document.body.appendChild(el);
    return el;
}

function openTarget(r) {
    const view = REMINDER_KINDS[r.kind]?.view;
    if (!view) return;
    history.pushState({ view }, '', `?view=${view}`);
    window.showView(view).then(() => {
        if (r.routineId) import('./stretch.js').then(m => m.openRoutineById(r.routineId)).catch(() => {});
    });
}

const dueKey = ({ r, time }, today = formatLocalDateYMD()) => `${r.id}_${today}_${time}`;
const dueNow = (now = new Date()) => items.map(r => ({ r, time: dueTime(r, now) })).filter(d => d.time).sort((a, b) => b.time.localeCompare(a.time));
const isQuiet = () => QUIET_VIEWS.some(id => { const v = document.getElementById(id); return v && !v.classList.contains('hidden'); });

// Kart gizlenir, bekleyenler zil noktasında ve Hatırlatıcılar ekranında kalır
function putCardAway() {
    dueNow().forEach(d => putAway.add(dueKey(d)));
    hideCard();
}
function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
        // Ekran kapalıyken ya da klavyeyle kart üzerindeyken süre baştan sayılır
        if (document.visibilityState !== 'visible' || document.getElementById('mzr-remind')?.contains(document.activeElement)) scheduleHide();
        else putCardAway();
    }, SHOW_MS);
}

function hideCard() {
    clearTimeout(hideTimer);
    shown = null;
    const el = document.getElementById('mzr-remind');
    if (!el) return;
    el.classList.remove('is-open');
    el.inert = true;
}

const notifyKey = () => `miz_reminders_notify_${currentUid}`;
const canNotify = () => {
    try { return typeof Notification !== 'undefined' && Notification.permission === 'granted' && localStorage.getItem(notifyKey()) === '1'; } catch { return false; }
};
async function notify(r, time) {
    try {
        const reg = await navigator.serviceWorker?.getRegistration();
        const options = { body: time, tag: `reminder_${r.id}`, icon: './icon-192.png' };
        if (reg) await reg.showNotification(r.title, options);
        else new Notification(r.title, options);
    } catch (err) {
        console.warn('Bildirim gösterilemedi:', err);
    }
}

function check() {
    if (!currentUid || !loaded) return;
    const now = new Date();
    const due = dueNow(now);
    const badge = document.getElementById('reminders-badge');
    if (badge) badge.classList.toggle('hidden', !due.length);

    const today = formatLocalDateYMD(now);
    const fresh = due.filter(d => !announced.has(dueKey(d, today)));
    fresh.forEach(d => announced.add(dueKey(d, today)));
    if (fresh.length) {
        if (document.visibilityState === 'visible') {
            playBeep();
            navigator.vibrate?.([80, 60, 80]);
        } else if (canNotify()) {
            fresh.forEach(d => notify(d.r, d.time));
        }
    }
    const open = isQuiet() ? [] : due.filter(d => !putAway.has(dueKey(d, today)));
    if (!open.length) return hideCard();

    const { r, time } = open[0];
    const key = `${r.id}_${time}_${due.length}_${r.title}`;
    if (shown?.key === key) return;
    shown = { id: r.id, key };
    const kind = REMINDER_KINDS[r.kind] || REMINDER_KINDS.genel;
    const el = card();
    el.querySelector('.mzr-icon').className = `mzr-icon text-${kind.color}`;
    el.querySelector('.mzr-icon span').textContent = kind.icon;
    el.querySelector('strong').textContent = r.title;
    const late = r.dateStr && r.dateStr < today ? `${dayName(parseLocalDate(r.dateStr))} ${time}` : time;
    el.querySelector('small').textContent = due.length > 1 ? `${late} · ${due.length - 1} hatırlatma daha bekliyor` : late;
    el.inert = false;
    el.classList.add('is-open');
    scheduleHide();
}

// ---------- Liste ekranı ----------
function render() {
    const box = document.getElementById('reminders-list');
    if (!box) return;
    if (loadError && !loaded) {
        box.innerHTML = `<div class="st-empty"><p class="mzr-text">Hatırlatıcılar yüklenemedi.</p><button type="button" class="mzr-btn mzr-secondary" data-rem-retry>Yeniden dene</button></div>`;
        box.querySelector('[data-rem-retry]').onclick = () => startRemindersListener(currentUid);
        return;
    }
    if (!loaded) { box.innerHTML = '<p class="mzr-note mzr-center">Yükleniyor...</p>'; return; }
    if (!items.length) {
        box.innerHTML = `<div class="st-empty"><span class="mzr-icon text-blue"><span class="material-symbols-rounded">notifications</span></span>
            <p class="mzr-text">Henüz hatırlatıcın yok. Su, esneme ya da aklında tutmak istediğin bir iş için ekle.</p></div>`;
        return;
    }
    const now = new Date();
    const rank = (r) => { const n = nextTime(r, now); return dueTime(r, now) ? '0' : n ? `1${formatLocalDateYMD(n.date)}${n.time}` : '2'; };
    box.replaceChildren(...[...items].sort((a, b) => rank(a).localeCompare(rank(b))).map(r => {
        const kind = REMINDER_KINDS[r.kind] || REMINDER_KINDS.genel;
        const el = document.createElement('div');
        const next = nextTime(r, now);
        const status = dueTime(r, now) ? 'Bekliyor' : next ? `Sıradaki: ${dayName(next.date, now)} ${next.time}` : r.active ? '' : isPast(r, now) ? 'Tamamlandı' : 'Kapalı';
        el.className = `st-card remind-row${r.active ? '' : ' is-off'}`;
        el.innerHTML = `
            <button type="button" class="st-card-main" data-open>
                <span class="mzr-icon text-${kind.color}"><span class="material-symbols-rounded">${kind.icon}</span></span>
                <span class="st-card-text"><strong>${escapeHtml(r.title)}</strong><small>${escapeHtml(`${r.times?.[0] || ''} · ${repeatText(r)}`)}</small>${status ? `<small class="${dueTime(r, now) ? 'text-amber' : 'text-blue'}">${escapeHtml(status)}</small>` : ''}</span>
            </button>
            ${!r.active && isPast(r, now) ? '' : `<input type="checkbox" role="switch" class="mzr-switch" aria-label="${escapeHtml(r.title)} açık" ${r.active ? 'checked' : ''}>`}`;
        el.querySelector('[data-open]').onclick = () => openReminderSheet(r);
        const sw = el.querySelector('input');
        if (sw) sw.onchange = () => write(r.id, { active: sw.checked, snooze: null, done: { dateStr: formatLocalDateYMD(), time: hhmm(new Date()) } });
        return swipeRow(el, {
            onEdit: () => openReminderSheet(r),
            onDelete: () => deleteWithUndo([refOf(r.id)], { label: 'Hatırlatıcı silindi', errorText: 'Hatırlatıcı silinemedi.' })
        });
    }));
}

// ---------- Ekleme / düzenleme penceresi ----------
const TEMPLATES = [
    { label: 'Su iç', title: 'Su iç', kind: 'su', time: '10:00', repeat: 'daily', every: '2', until: '20:00' },
    { label: 'Esneme molası', title: 'Kalk ve esne', kind: 'esneme', time: '11:00', repeat: 'days', days: [1, 2, 3, 4, 5], every: '3', until: '17:00' },
    { label: 'Antrenman', title: 'Antrenman zamanı', kind: 'antrenman', time: '18:30', repeat: 'days', days: [1, 3, 5] },
    { label: 'İlaç', title: 'İlacını al', kind: 'ilac', time: '09:00', repeat: 'daily' },
    { label: 'Uyku', title: 'Yatma vakti', kind: 'uyku', time: '23:00', repeat: 'daily' }
];
const $ = (id) => document.getElementById(id);
const repeatValue = () => document.querySelector('input[name="reminder-repeat"]:checked')?.value || 'once';

function syncForm() {
    const repeat = repeatValue();
    $('reminder-date-row').classList.toggle('hidden', repeat !== 'once');
    $('reminder-days').classList.toggle('hidden', repeat !== 'days');
    $('reminder-until-row').classList.toggle('hidden', !$('reminder-every').value);
}

function fillForm({ title = '', kind = 'genel', time, repeat = 'once', days = [], dateStr, every = '', until = '20:00' }) {
    const now = new Date();
    const nextHour = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1);
    $('reminder-title').value = title;
    $('reminder-kind').value = kind;
    $('reminder-time').value = time || hhmm(nextHour);
    $('reminder-date').value = dateStr || formatLocalDateYMD(time ? now : nextHour);
    $('reminder-every').value = every;
    $('reminder-until').value = until;
    document.querySelectorAll('input[name="reminder-repeat"]').forEach(i => { i.checked = i.value === repeat; });
    document.querySelectorAll('#reminder-days input').forEach(i => { i.checked = days.includes(Number(i.value)); });
    syncForm();
}

export function openReminderSheet(r = null, preset = null) {
    if (!bound) bindEvents();
    if (!currentUid) {
        const uid = localStorage.getItem('uid');
        if (uid) initReminders(uid);
    }
    editingId = r?.id || null;
    routineLink = r?.routineId || preset?.routineId || null;
    $('reminder-modal-title').textContent = r ? 'Hatırlatıcıyı Düzenle' : 'Yeni Hatırlatıcı';
    $('reminder-templates').classList.toggle('hidden', Boolean(r || preset));
    if (r) {
        const gap = r.times.length > 1 ? (toMin(r.times[1]) - toMin(r.times[0])) / 60 : '';
        // Asistanın eklediği alışılmadık aralık listede yoksa seçenek olarak eklenir
        const every = $('reminder-every');
        every.querySelector('[data-extra]')?.remove();
        if (gap && ![...every.options].some(o => Number(o.value) === gap)) every.insertAdjacentHTML('beforeend', `<option data-extra value="${gap}">${Math.round(gap * 60)} dakikada bir</option>`);
        fillForm({
            title: r.title, kind: r.kind, time: r.times[0], dateStr: r.dateStr, days: r.days || [],
            repeat: r.dateStr ? 'once' : r.days?.length ? 'days' : 'daily', every: gap ? String(gap) : '', until: gap ? r.times.at(-1) : '20:00'
        });
    } else {
        fillForm(preset || {});
    }
    openSheet('reminder-modal');
}

async function saveForm() {
    const btn = $('reminder-save');
    if (btn.disabled) return;
    const repeat = repeatValue();
    const days = repeat === 'days' ? [...document.querySelectorAll('#reminder-days input:checked')].map(i => Number(i.value)) : repeat === 'daily' ? [] : undefined;
    try {
        if (repeat === 'days' && !days.length) throw new Error('En az bir gün seç.');
        const every = $('reminder-every').value;
        const data = buildReminder({
            title: $('reminder-title').value, kind: $('reminder-kind').value, time: $('reminder-time').value, days,
            dateStr: $('reminder-date').value, everyHours: every, until: every ? $('reminder-until').value : null, routineId: routineLink
        });
        btn.disabled = true;
        await settleSave(editingId ? updateDoc(refOf(editingId), { ...data, updatedAt: serverTimestamp() })
            : addDoc(collection(db, "users", currentUid, "reminders"), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
        closeSheet('reminder-modal');
    } catch (err) {
        if (err.code) console.error('Hatırlatıcı kaydedilemedi:', err);
        alert(err.code ? 'Hatırlatıcı kaydedilemedi.' : err.message);
    } finally {
        btn.disabled = false;
    }
}

let pushState = '';                // ok | error | unsupported (push.js bildirir)
function drawPushNote() {
    const note = $('reminders-push-note');
    if (!note) return;
    note.textContent = !canNotify() ? 'Açarsan zamanı gelince uygulama kapalıyken de bildirim gelir.'
        : pushState === 'ok' ? 'Açık. Bildirimler bu cihaza gelecek. Uygulamayı 30 gün hiç açmazsan durur.'
            : pushState === 'error' ? 'Bildirim servisine şu an bağlanılamadı. Uygulamayı yeniden açınca tekrar denenir.'
                : pushState === 'unsupported' ? 'Bu tarayıcı uygulama kapalıyken bildirim alamıyor. iPhone\'da uygulamayı önce Paylaş > Ana Ekrana Ekle ile yükle.'
                    : 'Bildirimler hazırlanıyor…';
}
document.addEventListener('mizirap:pushState', (e) => { pushState = e.detail; drawPushNote(); });

function syncNotifySwitch() {
    drawPushNote();
    const sw = $('reminders-notify');
    if (sw) sw.checked = canNotify();
}

let bound = false;
function bindEvents() {
    if (bound) return;
    bound = true;
    $('reminders-add').addEventListener('click', () => openReminderSheet());
    $('reminder-save').addEventListener('click', saveForm);
    document.querySelector('#reminder-modal .mzr-scrim').addEventListener('click', () => closeSheet('reminder-modal'));
    document.querySelectorAll('input[name="reminder-repeat"]').forEach(i => i.addEventListener('change', syncForm));
    $('reminder-every').addEventListener('change', syncForm);
    $('reminder-kind').innerHTML = Object.entries(REMINDER_KINDS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
    $('reminder-templates').innerHTML = TEMPLATES.map((t, i) => `<button type="button" class="mzr-chip" data-i="${i}">${t.label}</button>`).join('');
    $('reminder-templates').addEventListener('click', (e) => {
        const t = TEMPLATES[e.target.closest('[data-i]')?.dataset.i];
        if (t) fillForm(t);
    });
    $('reminders-notify').addEventListener('change', async (e) => {
        const sw = e.target;
        if (sw.checked) {
            let permission = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
            if (permission === 'default') permission = await Notification.requestPermission().catch(() => 'denied');
            if (permission !== 'granted') {
                sw.checked = false;
                alert(permission === 'unsupported' ? 'Bu tarayıcı bildirimleri desteklemiyor. iPhone\'da uygulamayı önce Paylaş > Ana Ekrana Ekle ile yükleyip oradan aç.' : 'Bildirim izni kapalı. Telefonunun ayarlarından izin verip yeniden dene.');
                return;
            }
        }
        try { localStorage.setItem(notifyKey(), sw.checked ? '1' : '0'); } catch {}
        pushState = '';
        drawPushNote();
        document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'reminders', mutated: true, immediate: true } }));
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    document.addEventListener('viewChanged', (e) => {
        if (e.detail.viewId === 'view-reminders') { render(); syncNotifySwitch(); }
        check();       // oyun ve antrenmana girince kart çekilir, çıkınca döner
    });
}

function startRemindersListener(uid) {
    if (!uid) return;
    loadError = false;
    if (!loaded) render();
    registerFirestoreListener(LISTENER, onSnapshot(collection(db, "users", uid, "reminders"), snap => {
        const wasLoaded = loaded;
        const fromCache = Boolean(snap.metadata?.fromCache);
        if (!fromCache) serverSynced = true;
        items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        loaded = true;
        loadError = false;
        render();
        check();
        const mutated = wasLoaded && snap.docChanges().length > 0;
        document.dispatchEvent(new CustomEvent('mizirap:planChanged', {
            detail: { scope: 'reminders', items, fromCache: !serverSynced && fromCache, mutated }
        }));
    }, err => {
        console.error('Hatırlatıcılar yüklenemedi:', err);
        if (!loaded) {
            loadError = true;
            render();
        }
    }));
}

export function initReminders(uid) {
    currentUid = uid;
    loaded = false;
    serverSynced = false;
    loadError = false;
    bindEvents();
    render();
    syncNotifySwitch();
    startRemindersListener(uid);
    clearInterval(timer);
    let minute = '';
    timer = setInterval(() => {
        check();
        const now = hhmm(new Date());
        if (now !== minute && !document.getElementById('view-reminders').classList.contains('hidden')) render();
        minute = now;
    }, CHECK_MS);
}

export function clearReminders() {
    clearInterval(timer);
    timer = null;
    unregisterFirestoreListener(LISTENER);
    hideCard();
    currentUid = null;
    items = [];
    loaded = false;
    serverSynced = false;
    loadError = false;
    announced.clear();
}
