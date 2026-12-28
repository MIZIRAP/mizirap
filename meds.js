import "./screens/meds.js";
import { db } from "./firebase-config.js";
import {
    collection, doc, addDoc, updateDoc, Timestamp,
    query, where, orderBy, onSnapshot, serverTimestamp, writeBatch, getDocs
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firestoreListeners, registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { escapeHtml, formatLocalDateYMD, settleSave, toMillisSafe } from "./utils.js";
import { openSheet, closeSheet } from "./sheet.js";
import { swipeRow } from "./swipe.js";
import { deleteWithUndo } from "./undo.js";

let currentUid = null;
let medsItems = [];
let medsLogs = [];
let medsSymptoms = [];
let medsItemsLoaded = false;
let medsLogsLoaded = false;
let medsItemsServerSynced = false;
let medsLogsServerSynced = false;

let itemsFilter = 'all';   // 'all' | 'ilac' | 'takviye' | 'vitamin'
let selectedDateStr = formatLocalDateYMD();
let editingMedId = null;
let _eventsBound = false;
let _reminderTimer = null;
let lastTodayStr = selectedDateStr;    // gece yarısı geçişini fark etmek için
const _notifiedKeys = new Set();

let medsPrefs = {
    privacyMode: false,
    largeText: false,
    notifyEnabled: false
};

const CATEGORY_LABELS = {
    ilac: 'İlaç',
    takviye: 'Takviye',
    vitamin: 'Vitamin & Mineral'
};

const CATEGORY_COLORS = { ilac: 'blue', takviye: 'purple', vitamin: 'green' };
const categoryColor = (med) => CATEGORY_COLORS[med.category] || 'blue';

export const hasStock = (med) => med.stockCount !== null && med.stockCount !== undefined && med.stockCount !== '';
export const isLowStock = (med) => hasStock(med) && Number(med.stockCount) <= Number(med.lowStockThreshold ?? 5);
const badge = (text, color) => `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${color ? `text-${color} bg-${color}-soft` : 'text-ink-2 bg-track'}">${escapeHtml(text)}</span>`;
const toHHMM = (date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

const DAY_SHORT_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const MONTH_SHORT_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

function getPrefsKey(uid) {
    return uid ? `miz_meds_prefs_${uid}` : 'miz_meds_prefs';
}

function getDashCacheKey(uid) {
    return uid ? `miz_meds_dash_${uid}` : 'miz_meds_dash';
}

function loadPrefs(uid) {
    try {
        const raw = localStorage.getItem(getPrefsKey(uid));
        if (raw) {
            const parsed = JSON.parse(raw);
            medsPrefs = {
                privacyMode: Boolean(parsed.privacyMode),
                largeText: Boolean(parsed.largeText),
                notifyEnabled: Boolean(parsed.notifyEnabled)
            };
        } else {
            medsPrefs = { privacyMode: false, largeText: false, notifyEnabled: false };
        }
    } catch {
        medsPrefs = { privacyMode: false, largeText: false, notifyEnabled: false };
    }
    applyPrefsUI();
}

function savePrefs() {
    queueMicrotask(() => document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'meds', mutated: true, immediate: true } })));
    if (!currentUid) return;
    try {
        localStorage.setItem(getPrefsKey(currentUid), JSON.stringify(medsPrefs));
    } catch {}
    applyPrefsUI();
    renderAllMedsViews();
    updateDashboardMedsWidget();
}

function applyPrefsUI() {
    const viewEl = document.getElementById('view-meds');
    if (viewEl) {
        viewEl.style.fontSize = medsPrefs.largeText ? '112%' : '';
    }
    const privBtn = document.getElementById('meds-privacy-btn');
    if (privBtn) {
        const icon = privBtn.querySelector('span');
        if (icon) icon.textContent = medsPrefs.privacyMode ? 'visibility_off' : 'visibility';
        privBtn.setAttribute('aria-pressed', String(medsPrefs.privacyMode));
        privBtn.style.color = medsPrefs.privacyMode ? 'var(--blue)' : 'var(--label)';
    }
    const privToggle = document.getElementById('meds-pref-privacy');
    if (privToggle) privToggle.checked = medsPrefs.privacyMode;
    const largeToggle = document.getElementById('meds-pref-large-text');
    if (largeToggle) largeToggle.checked = medsPrefs.largeText;
    const notifyToggle = document.getElementById('meds-pref-notify');
    if (notifyToggle) notifyToggle.checked = medsPrefs.notifyEnabled;
}

function maskName(name) {
    const safe = String(name || 'Kayıt');
    if (!medsPrefs.privacyMode) return safe;
    return '••••••';
}

function parseYMDLocal(ymd) {
    const [y, m, d] = String(ymd || '').split('-').map(Number);
    if (!y || !m || !d) return new Date();
    return new Date(y, m - 1, d);
}

function addDaysYMD(ymd, delta) {
    const d = parseYMDLocal(ymd);
    d.setDate(d.getDate() + delta);
    return formatLocalDateYMD(d);
}

function isMedScheduledForDate(med, dateStr) {
    if (!med || med.active === false) return false;
    if (med.startDate && dateStr < med.startDate) return false;
    if (med.endDate && dateStr > med.endDate) return false;
    if (med.frequency === 'as_needed') return false;
    if (med.frequency === 'weekly') {
        const dayIdx = parseYMDLocal(dateStr).getDay();
        const days = Array.isArray(med.weekDays) ? med.weekDays : [];
        return days.includes(dayIdx);
    }
    return true;
}

// Ürünün eklendiği gün (createdAt yoksa boş döner ve kısıtlama uygulanmaz)
function getMedAddedDateStr(med) {
    const ms = toMillisSafe(med && med.createdAt);
    return ms ? formatLocalDateYMD(new Date(ms)) : '';
}

// Rapor ve gün noktaları için: ürün eklenmeden önceki işaretlenmemiş dozlar "alınmadı" sayılmaz
function getCountableDosesForDate(dateStr) {
    return getScheduledDosesForDate(dateStr).filter(d =>
        d.med.frequency !== 'as_needed' &&
        (d.status !== 'pending' || dateStr >= getMedAddedDateStr(d.med))
    );
}

function getMedLogId(dateStr, medId, timeStr) {
    const cleanTime = String(timeStr || '0000').replace(/[^0-9a-zA-Z]/g, '');
    return `${dateStr}_${medId}_${cleanTime}`;
}

// "İhtiyaç halinde" ürünler günde birden çok alınabilir: prn, prn2, prn3...
function nextPrnLogId(dateStr, medId, usedIds) {
    let n = 1;
    let id = getMedLogId(dateStr, medId, 'prn');
    while (usedIds.has(id)) id = getMedLogId(dateStr, medId, `prn${++n}`);
    return id;
}

const getScheduledDosesForDate = (dateStr) => buildDoses(medsItems, medsLogs, dateStr);

// Bir günün doz satırları (asistan da aynı kuralı kullanır)
export function buildDoses(items, logs, dateStr) {
    const doses = [];
    const logMap = new Map(logs.filter(l => l.dateStr === dateStr).map(l => [l.id, l]));
    const push = (med, logId, time) => {
        const log = logMap.get(logId);
        doses.push({
            logId, med, time, dateStr,
            status: log?.status || 'pending',
            snoozedUntil: log?.snoozedUntil || '',
            snoozedAtMs: typeof log?.snoozedAtMs === 'number' ? log.snoozedAtMs : null
        });
    };

    items.forEach(med => {
        if (med.active === false) return;
        if (med.frequency === 'as_needed') {
            [...logMap.values()].filter(l => l.medId === med.id).forEach(l => push(med, l.id, l.scheduledTime || 'İhtiyaç'));
            // Bugün için her zaman boş bir satır kalır; böylece ikinci doz da işaretlenebilir
            if (dateStr === formatLocalDateYMD()) push(med, nextPrnLogId(dateStr, med.id, new Set(logMap.keys())), 'İhtiyaç');
            return;
        }
        if (!isMedScheduledForDate(med, dateStr)) return;
        const times = Array.isArray(med.times) && med.times.length > 0 ? [...new Set(med.times)] : ['09:00'];
        times.forEach(t => push(med, getMedLogId(dateStr, med.id, t), t));
    });

    return doses.sort((a, b) => String(a.time).localeCompare(String(b.time)));
}


function renderDashboardMedsWidget(uid, items, logs) {
    if (!uid) return;
    const todayStr = formatLocalDateYMD();
    const todayDoses = buildDoses(items, logs, todayStr).filter(d => d.med.frequency !== 'as_needed');
    const takenCount = todayDoses.filter(d => d.status === 'taken').length;
    const totalCount = todayDoses.length;
    const lowStockCount = items.filter(m => m.active !== false && isLowStock(m)).length;

    const nowHHMM = toHHMM(new Date());
    const nextDose = todayDoses.find(d => d.status === 'pending' && d.time >= nowHHMM)
        || todayDoses.find(d => d.status === 'snoozed')
        || todayDoses.find(d => d.status === 'pending');

    let title = 'Takip Başlat';
    let sub = 'İlaç, takviye & vitamin planı';

    if (totalCount > 0) {
        title = `Bugün ${takenCount}/${totalCount} doz alındı`;
        const parts = [];
        if (nextDose) {
            const label = nextDose.status === 'snoozed' && nextDose.snoozedUntil ? nextDose.snoozedUntil : nextDose.time;
            parts.push(`Sıradaki: ${label}`);
        } else if (takenCount === totalCount) {
            parts.push('Tüm dozlar tamamlandı');
        }
        if (lowStockCount > 0) parts.push(`${lowStockCount} az stok`);
        sub = parts.join(' • ') || 'Plan güncel';
    } else if (items.length > 0) {
        title = `${items.length} kayıtlı ürün`;
        sub = lowStockCount > 0 ? `${lowStockCount} üründe az stok` : 'Bugün planlı doz yok';
    }

    const titleEl = document.getElementById('dashboard-meds-title');
    const subEl = document.getElementById('dashboard-meds-sub');
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = sub;

    try {
        localStorage.setItem(getDashCacheKey(uid), JSON.stringify({
            dateStr: todayStr,
            title,
            sub,
            activeCount: items.filter(m => m.active !== false).length,
            lowStockCount
        }));
    } catch {}
}

function updateDashboardMedsWidget() {
    renderDashboardMedsWidget(currentUid, medsItems, medsLogs);
}

// İlaç ekranı hiç açılmadan asistan işlem yaptığında Ana Ekran kutusunu hemen günceller
export async function refreshDashboardMedsWidget(uid) {
    if (!uid) return;
    if (currentUid === uid && firestoreListeners.has('meds_items') && firestoreListeners.has('meds_logs')) {
        renderDashboardMedsWidget(uid, medsItems, medsLogs);
        return;
    }
    const todayStr = formatLocalDateYMD();
    const [itemsSnap, logsSnap] = await Promise.all([
        getDocs(collection(db, "users", uid, "meds_items")),
        getDocs(query(collection(db, "users", uid, "meds_logs"), where("dateStr", "==", todayStr)))
    ]);
    renderDashboardMedsWidget(
        uid,
        itemsSnap.docs.map(d => ({ id: d.id, ...d.data() })),
        logsSnap.docs.map(d => ({ id: d.id, ...d.data() }))
    );
}

export function initMeds(uid) {
    if (!uid) return;
    currentUid = uid;
    medsItemsLoaded = false;
    medsLogsLoaded = false;
    medsItemsServerSynced = false;
    medsLogsServerSynced = false;
    selectedDateStr = lastTodayStr = formatLocalDateYMD();
    loadPrefs(uid);
    setupMedsEvents();
    startMedsListeners(uid);
    startReminderLoop();
}

export function clearMeds() {
    unregisterFirestoreListener('meds_items');
    unregisterFirestoreListener('meds_logs');
    unregisterFirestoreListener('meds_symptoms');
    if (_reminderTimer) {
        clearInterval(_reminderTimer);
        _reminderTimer = null;
    }
    _notifiedKeys.clear();
    currentUid = null;
    medsItems = [];
    medsLogs = [];
    medsSymptoms = [];
    medsItemsLoaded = false;
    medsLogsLoaded = false;
    medsItemsServerSynced = false;
    medsLogsServerSynced = false;
    editingMedId = null;
}

const HISTORY_WINDOW_DAYS = 35;
const minSelectableDateStr = () => addDaysYMD(formatLocalDateYMD(), -HISTORY_WINDOW_DAYS);

const isMedsVisible = () => Boolean(document.getElementById('view-meds')) && !document.getElementById('view-meds').classList.contains('hidden');
const medsRemindersOn = () => Boolean(medsPrefs.notifyEnabled && typeof Notification !== 'undefined' && Notification.permission === 'granted');

function startSymptomsListener(uid) {
    if (!uid || firestoreListeners.has('meds_symptoms')) return;
    const sympQ = query(
        collection(db, "users", uid, "meds_symptoms"),
        where("dateStr", ">=", minSelectableDateStr()),
        orderBy("dateStr", "desc")
    );
    registerFirestoreListener('meds_symptoms', onSnapshot(sympQ, snap => {
        medsSymptoms = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderSymptomsAndReports();
    }, err => console.error('meds_symptoms listener error:', err)));
}

function startMedsListeners(uid) {
    if (!uid) return;
    const itemsQ = query(collection(db, "users", uid, "meds_items"));
    registerFirestoreListener('meds_items', onSnapshot(itemsQ, snap => {
        const wasLoaded = medsItemsLoaded;
        const fromCache = Boolean(snap.metadata?.fromCache);
        if (!fromCache) medsItemsServerSynced = true;
        medsItemsLoaded = true;
        medsItems = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderAllMedsViews();
        updateDashboardMedsWidget();
        const mutated = wasLoaded && snap.docChanges().length > 0;
        document.dispatchEvent(new CustomEvent('mizirap:planChanged', {
            detail: { scope: 'meds', meds: medsItems, logs: medsLogs, fromCache: !(medsItemsServerSynced && medsLogsServerSynced) || fromCache, mutated }
        }));
    }, err => console.error('meds_items listener error:', err)));

    const startWindow = minSelectableDateStr();
    const logsQ = query(
        collection(db, "users", uid, "meds_logs"),
        where("dateStr", ">=", startWindow),
        orderBy("dateStr", "desc")
    );
    registerFirestoreListener('meds_logs', onSnapshot(logsQ, snap => {
        const wasLoaded = medsLogsLoaded;
        const fromCache = Boolean(snap.metadata?.fromCache);
        if (!fromCache) medsLogsServerSynced = true;
        medsLogsLoaded = true;
        medsLogs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        const mutated = wasLoaded && snap.docChanges().length > 0;
        document.dispatchEvent(new CustomEvent('mizirap:planChanged', {
            detail: { scope: 'meds', meds: medsItems, logs: medsLogs, fromCache: !(medsItemsServerSynced && medsLogsServerSynced) || fromCache, mutated }
        }));
        renderAllMedsViews();
        updateDashboardMedsWidget();
    }, err => console.error('meds_logs listener error:', err)));

    if (isMedsVisible()) startSymptomsListener(uid);
}

function syncMedsViewListeners() {
    if (!currentUid) return;
    if (isMedsVisible()) {
        if (!firestoreListeners.has('meds_items') || !firestoreListeners.has('meds_logs')) {
            startMedsListeners(currentUid);
        }
        startSymptomsListener(currentUid);
    } else {
        unregisterFirestoreListener('meds_symptoms');
        if (!medsRemindersOn()) {
            unregisterFirestoreListener('meds_items');
            unregisterFirestoreListener('meds_logs');
        }
    }
}

document.addEventListener('viewChanged', () => syncMedsViewListeners());

// Uygulama gece açık kaldıysa "bugün" ilerler; kullanıcı başka bir güne bakıyorsa seçimi korunur
function syncToday() {
    const todayStr = formatLocalDateYMD();
    if (!currentUid || todayStr === lastTodayStr) return;
    if (selectedDateStr === lastTodayStr) selectedDateStr = todayStr;
    lastTodayStr = todayStr;
    startMedsListeners(currentUid);
}
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncToday();
});

const REMIND_WINDOW_MIN = 5;   // arka planda gecikirse hatırlatma bu süre içinde yine gösterilir

async function showReminder(title, body, tag) {
    try {
        const reg = await navigator.serviceWorker?.getRegistration();
        if (reg) await reg.showNotification(title, { body, tag, icon: './icon-192.png' });
        else new Notification(title, { body, tag });
    } catch (err) {
        console.warn('Hatırlatma gösterilemedi:', err);
    }
}

// Şu an bildirimi gelmesi gereken dozlar (gece yarısını aşan ertelemeler ve eski kayıtlar dahil)
export function dueMedReminders(items, logs, now = new Date()) {
    const today = formatLocalDateYMD(now);
    const yesterday = addDaysYMD(today, -1);
    const nowMs = now.getTime();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const candidates = [
        ...buildDoses(items, logs, today),
        ...buildDoses(items, logs, yesterday).filter(d => d.status === 'snoozed')
    ];
    const out = [];
    candidates.forEach(d => {
        if (d.status === 'snoozed') {
            let targetMs = null, target = '', key = '';
            if (typeof d.snoozedAtMs === 'number') {
                targetMs = d.snoozedAtMs;
                target = d.snoozedUntil || toHHMM(new Date(targetMs));
                key = `${d.logId}_${targetMs}`;
            } else if (/^\d{2}:\d{2}$/.test(d.snoozedUntil || '')) {
                // snoozedAtMs alanı olmayan eski kayıtlar için geri uyumlu hesap
                const base = parseYMDLocal(d.dateStr);
                if (d.snoozedUntil < d.time) base.setDate(base.getDate() + 1);
                base.setHours(Number(d.snoozedUntil.slice(0, 2)), Number(d.snoozedUntil.slice(3)), 0, 0);
                targetMs = base.getTime();
                target = d.snoozedUntil;
                key = `${d.logId}_${target}`;
            } else {
                return;
            }
            const late = (nowMs - targetMs) / 60000;
            if (late >= 0 && late <= REMIND_WINDOW_MIN) out.push({ dose: d, target, key });
            return;
        }
        if (d.status !== 'pending') return;
        const m = /^(\d{2}):(\d{2})$/.exec(d.time || '');
        if (!m) return;
        const late = nowMin - (Number(m[1]) * 60 + Number(m[2]));
        if (late >= 0 && late <= REMIND_WINDOW_MIN) out.push({ dose: d, target: d.time, key: `${d.logId}_${d.time}` });
    });
    return out;
}

function checkReminders() {
    syncToday();
    if (!currentUid || !medsPrefs.notifyEnabled) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    dueMedReminders(medsItems, medsLogs, new Date()).forEach(({ dose: d, target, key }) => {
        if (_notifiedKeys.has(key)) return;
        _notifiedKeys.add(key);
        const dose = `${d.med.doseAmount || ''} ${d.med.doseUnit || ''}`.trim();
        showReminder(
            medsPrefs.privacyMode ? 'Planlı Doz Hatırlatması' : `${d.med.name}${dose ? ` (${dose})` : ''}`,
            medsPrefs.privacyMode ? `${target} zamanlı kaydın bekliyor.` : `${target} • ${d.med.timing || 'Planlı doz'}`,
            key
        );
    });
}

function startReminderLoop() {
    if (_reminderTimer) clearInterval(_reminderTimer);
    _reminderTimer = setInterval(checkReminders, 30_000);
}

function setSubTab(tab) {
    document.querySelectorAll('#meds-subtabs .meds-subtab-btn').forEach(btn => {
        const isSel = btn.dataset.tab === tab;
        btn.classList.toggle('is-on', isSel);
        btn.setAttribute('aria-selected', String(isSel));
    });
    ['plan', 'items', 'reports'].forEach(t => {
        const sec = document.getElementById(`meds-panel-${t}`);
        if (sec) sec.classList.toggle('hidden', t !== tab);
    });
    renderAllMedsViews();
}

function renderAllMedsViews() {
    renderCalendarStrip();
    renderPlanTab();
    renderItemsTab();
    renderSymptomsAndReports();
}

function renderCalendarStrip() {
    const strip = document.getElementById('meds-calendar-strip');
    const dateInput = document.getElementById('meds-date-picker');
    const minDate = minSelectableDateStr();
    if (selectedDateStr < minDate) selectedDateStr = minDate;
    if (dateInput) {
        dateInput.min = minDate;
        if (dateInput.value !== selectedDateStr) dateInput.value = selectedDateStr;
    }
    if (!strip) return;

    const todayStr = formatLocalDateYMD();
    const yesterdayStr = addDaysYMD(todayStr, -1);
    const tomorrowStr = addDaysYMD(todayStr, 1);
    const days = [
        addDaysYMD(selectedDateStr, -1),
        selectedDateStr,
        addDaysYMD(selectedDateStr, 1)
    ];

    strip.innerHTML = days.map(ds => {
        const dObj = parseYMDLocal(ds);
        const isSel = ds === selectedDateStr;
        const tooOld = ds < minDate;
        const label = ds === todayStr
            ? 'Bugün'
            : ds === yesterdayStr
                ? 'Dün'
                : ds === tomorrowStr
                    ? 'Yarın'
                    : `${dObj.getDate()} ${MONTH_SHORT_TR[dObj.getMonth()]}`;

        const doses = tooOld ? [] : getCountableDosesForDate(ds);
        const taken = doses.filter(d => d.status === 'taken').length;
        let dotColor = '';
        if (doses.length > 0) {
            if (taken === doses.length) dotColor = 'green';
            else if (taken > 0) dotColor = 'blue';
            else if (ds < todayStr) dotColor = 'red';
        }

        return `
            <button type="button" data-date="${ds}" ${tooOld ? 'disabled' : ''} class="meds-cal-day whitespace-nowrap px-5 py-2 rounded-full bg-page text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5 ${isSel ? 'text-blue' : 'text-ink-2'} ${tooOld ? 'opacity-50 pointer-events-none' : ''}"
                style="box-shadow:${isSel ? 'var(--inset)' : 'var(--raised)'};">
                <span>${escapeHtml(label)}</span>
                ${dotColor ? `<span class="w-1.5 h-1.5 rounded-full shrink-0 bg-${dotColor}"></span>` : ''}
            </button>
        `;
    }).join('');

    strip.querySelectorAll('.meds-cal-day:not([disabled])').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.dataset.date < minSelectableDateStr()) return;
            selectedDateStr = btn.dataset.date;
            renderAllMedsViews();
        });
    });
}

function renderPlanTab() {
    const doses = getScheduledDosesForDate(selectedDateStr);
    const planned = doses.filter(d => d.med.frequency !== 'as_needed');
    const taken = planned.filter(d => d.status === 'taken').length;
    const snoozed = planned.filter(d => d.status === 'snoozed').length;
    const skipped = planned.filter(d => d.status === 'skipped').length;
    const rate = planned.length > 0 ? Math.round((taken / planned.length) * 100) : 0;

    const ringEl = document.getElementById('meds-progress-ring');
    const rateEl = document.getElementById('meds-day-rate');
    const subCountEl = document.getElementById('meds-day-sub-count');
    const metaEl = document.getElementById('meds-day-meta');

    if (rateEl) rateEl.textContent = planned.length > 0 ? `%${rate}` : '—';
    if (subCountEl) subCountEl.textContent = `${taken} / ${planned.length} doz alındı`;
    if (metaEl) metaEl.textContent = `Ertelenen: ${snoozed} • Atlanan: ${skipped}`;
    if (ringEl) {
        const circumference = 314.159;
        const ratio = planned.length > 0 ? Math.min(1, Math.max(0, taken / planned.length)) : 0;
        ringEl.style.strokeDashoffset = String(circumference - (ratio * circumference));
    }

    // Az stok uyarı bandı
    const lowStockBox = document.getElementById('meds-low-stock-banner');
    if (lowStockBox) {
        const lowItems = medsItems.filter(m => m.active !== false && isLowStock(m));
        if (lowItems.length === 0) {
            lowStockBox.classList.add('hidden');
            lowStockBox.innerHTML = '';
        } else {
            lowStockBox.classList.remove('hidden');
            lowStockBox.innerHTML = lowItems.map(m => `
                <div class="flex items-center justify-between gap-2 p-3 rounded-2xl bg-page" style="box-shadow: var(--inset);">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="material-symbols-rounded text-[18px] text-amber shrink-0">inventory_2</span>
                        <span class="text-xs font-bold text-ink truncate">${escapeHtml(maskName(m.name))}: <span class="text-red">${Number(m.stockCount)} kaldı</span></span>
                    </div>
                    <button type="button" data-restock-id="${escapeHtml(m.id)}" class="meds-restock-btn shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold text-blue bg-page active:scale-95" style="box-shadow: var(--raised-sm);">+10 Stok</button>
                </div>
            `).join('');
            lowStockBox.querySelectorAll('.meds-restock-btn').forEach(btn => {
                btn.addEventListener('click', () => restockMedItem(btn.dataset.restockId, 10));
            });
        }
    }

    const listEl = document.getElementById('meds-doses-list');
    if (!listEl) return;

    if (doses.length === 0) {
        listEl.innerHTML = `
            <div class="p-6 rounded-2xl bg-page text-center flex flex-col items-center gap-2" style="box-shadow: var(--inset);">
                <span class="material-symbols-rounded text-3xl text-ink-2">medication</span>
                <p class="text-sm font-bold text-ink">${selectedDateStr === formatLocalDateYMD() ? 'Bugün için planlı doz yok' : 'Seçili gün için planlı doz yok'}</p>
                <p class="text-xs text-ink-2">Yeni ilaç, takviye veya vitamin ekleyerek takibe başlayabilirsin.</p>
            </div>
        `;
        return;
    }

    listEl.innerHTML = '';
    doses.forEach(d => {
        const m = d.med;
        const catLabel = CATEGORY_LABELS[m.category] || 'İlaç';
        const doseStr = `${m.doseAmount || ''} ${m.doseUnit || ''}`.trim();
        const stockBadge = hasStock(m) ? badge(`Stok: ${Number(m.stockCount)}`, isLowStock(m) && 'red') : '';
        const statusBadge = d.status === 'taken' ? badge('Alındı', 'green')
            : d.status === 'snoozed' ? badge(`Ertelendi ${d.snoozedUntil}`.trim(), 'amber')
            : d.status === 'skipped' ? badge('Atlandı', 'red')
            : badge('Bekliyor');

        const card = document.createElement('div');
        card.className = 'p-4 rounded-2xl bg-page flex flex-col gap-3';
        card.style.boxShadow = 'var(--raised)';
        card.innerHTML = `
            <div class="flex items-start justify-between gap-2">
                <div class="flex flex-col gap-1 min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-xs font-extrabold text-blue">${escapeHtml(d.time)}</span>
                        ${badge(catLabel, categoryColor(m))}
                        ${statusBadge}
                        ${stockBadge}
                    </div>
                    <h4 class="text-sm font-bold text-ink truncate">${escapeHtml(maskName(m.name))}</h4>
                    <p class="text-xs font-medium text-ink-2 truncate">${escapeHtml([doseStr, m.form, m.timing].filter(Boolean).join(' • '))}</p>
                </div>
                <button type="button" class="meds-edit-inline w-8 h-8 rounded-full flex items-center justify-center text-ink-2 shrink-0 active:scale-95" style="background-color:var(--bg); box-shadow: var(--raised-sm);" aria-label="Düzenle" title="Düzenle">
                    <span class="material-symbols-rounded text-[18px]">edit</span>
                </button>
            </div>
            <div class="grid grid-cols-3 gap-2">
                <button type="button" data-action-status="taken" class="meds-dose-action py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition-transform ${d.status === 'taken' ? 'text-green' : 'text-ink'}"
                    style="background-color:var(--bg); box-shadow:${d.status === 'taken' ? 'var(--inset)' : 'var(--raised-sm)'};"
                    aria-label="Alındı olarak işaretle">
                    <span class="material-symbols-rounded text-[16px]">check_circle</span>Alındı
                </button>
                <button type="button" data-action-status="snoozed" class="meds-dose-action py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition-transform ${d.status === 'snoozed' ? 'text-amber' : 'text-ink-2'}"
                    style="background-color:var(--bg); box-shadow:${d.status === 'snoozed' ? 'var(--inset)' : 'var(--raised-sm)'};"
                    aria-label="15 dakika ertele">
                    <span class="material-symbols-rounded text-[16px]">snooze</span>+15 dk
                </button>
                <button type="button" data-action-status="skipped" class="meds-dose-action py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition-transform ${d.status === 'skipped' ? 'text-red' : 'text-ink-2'}"
                    style="background-color:var(--bg); box-shadow:${d.status === 'skipped' ? 'var(--inset)' : 'var(--raised-sm)'};"
                    aria-label="Dozu atla">
                    <span class="material-symbols-rounded text-[16px]">cancel</span>Atla
                </button>
            </div>
        `;

        card.querySelector('.meds-edit-inline')?.addEventListener('click', () => openMedItemModal(m));
        card.querySelectorAll('.meds-dose-action').forEach(btn => {
            btn.addEventListener('click', () => setDoseStatus(d, btn.dataset.actionStatus));
        });
        listEl.appendChild(card);
    });
}

async function setDoseStatus(dose, nextStatus) {
    if (!currentUid || !dose || !dose.med) return;
    const prevStatus = dose.status;
    // Aynı duruma tekrar basılırsa geri al (pending)
    const targetStatus = (prevStatus === nextStatus && nextStatus !== 'snoozed') ? 'pending' : nextStatus;

    writeDose(currentUid, dose, targetStatus).catch(err => {
        console.error('Doz durumu güncellenemedi:', err);
        alert('Doz durumu kaydedilemedi.');
    });
}

/** Dozu kaydeder, stoğu eşitler. Ertelenen saati ve yeni stoğu döndürür. */
export async function writeDose(uid, dose, status) {
    const { med } = dose;
    const snoozedAtMs = status === 'snoozed' ? Date.now() + 15 * 60000 : null;
    const snoozedUntil = snoozedAtMs ? toHHMM(new Date(snoozedAtMs)) : '';
    const batch = writeBatch(db);
    const logRef = doc(db, "users", uid, "meds_logs", dose.logId);
    if (status === 'pending') {
        batch.delete(logRef);
    } else {
        batch.set(logRef, {
            medId: med.id,
            medName: med.name || '',
            category: med.category || 'ilac',
            doseLabel: `${med.doseAmount || ''} ${med.doseUnit || ''}`.trim(),
            dateStr: dose.dateStr,
            scheduledTime: dose.time,
            status,
            snoozedUntil,
            snoozedAtMs,
            updatedAt: serverTimestamp()
        }, { merge: true });
    }

    // Stok: alındı → 1 azalır, alındı geri alınınca 1 artar
    let stock = hasStock(med) ? Number(med.stockCount) || 0 : null;
    const prevStock = med.stockCount;
    const prevStatus = dose.status;
    const cached = medsItems.find(m => m.id === med.id);
    const delta = (dose.status === 'taken' ? 1 : 0) - (status === 'taken' ? 1 : 0);
    if (stock !== null && delta !== 0) {
        stock = Math.max(0, stock + delta);
        med.stockCount = stock;
        if (cached) cached.stockCount = stock;
        batch.update(doc(db, "users", uid, "meds_items", med.id), { stockCount: stock, updatedAt: serverTimestamp() });
    }
    dose.status = status;
    try {
        await batch.commit();
    } catch (err) {
        med.stockCount = prevStock;
        if (cached) cached.stockCount = prevStock;
        dose.status = prevStatus;
        throw err;
    }
    document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'meds', mutated: true } }));
    return { snoozedUntil, stock };
}

async function restockMedItem(medId, addQty) {
    if (!currentUid || !medId) return;
    const med = medsItems.find(m => m.id === medId);
    if (!med) return;
    const nextStock = (Number(med.stockCount) || 0) + addQty;
    try {
        await updateDoc(doc(db, "users", currentUid, "meds_items", medId), {
            stockCount: nextStock,
            updatedAt: serverTimestamp()
        });
    } catch (err) {
        console.error('Stok yenileme hatası:', err);
    }
}

function renderItemsTab() {
    const listEl = document.getElementById('meds-items-list');
    if (!listEl) return;

    const filtered = itemsFilter === 'all'
        ? medsItems
        : medsItems.filter(m => m.category === itemsFilter);

    if (filtered.length === 0) {
        listEl.innerHTML = `<div class="p-5 rounded-2xl bg-page text-center text-xs font-medium text-ink-2" style="box-shadow: var(--inset);">Bu kategoride kayıtlı ürün yok.</div>`;
        return;
    }

    listEl.innerHTML = '';
    filtered.forEach(m => {
        const catLabel = CATEGORY_LABELS[m.category] || 'İlaç';
        const freqText = m.frequency === 'as_needed'
            ? 'İhtiyaç halinde'
            : m.frequency === 'weekly'
                ? `Haftalık (${(m.weekDays || []).map(i => DAY_SHORT_TR[i]).join(', ')})`
                : 'Her gün';
        const timesText = Array.isArray(m.times) && m.times.length ? m.times.join(', ') : '';

        const subDetails = [`${m.doseAmount || ''} ${m.doseUnit || ''}`.trim(), m.form, m.timing].filter(Boolean).join(' • ');
        const card = document.createElement('div');
        card.className = 'p-4 rounded-2xl bg-page flex flex-col gap-2.5 cursor-pointer';
        card.style.boxShadow = 'var(--raised)';
        card.innerHTML = `
            <div class="flex items-start justify-between gap-2">
                <div class="flex flex-col gap-1 min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        ${badge(catLabel, categoryColor(m))}
                        ${hasStock(m) ? badge(`Stok: ${Number(m.stockCount)}`, isLowStock(m) && 'red') : ''}
                    </div>
                    <h4 class="text-sm font-bold text-ink truncate">${escapeHtml(maskName(m.name))}</h4>
                    ${subDetails ? `<p class="text-xs font-medium text-ink-2">${escapeHtml(subDetails)}</p>` : ''}
                    <p class="text-[11px] text-ink-2">${escapeHtml(freqText)}${timesText ? ' • ' + escapeHtml(timesText) : ''}</p>
                    ${m.note ? `<p class="text-[11px] text-ink-2 truncate">${escapeHtml(m.note)}</p>` : ''}
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    ${hasStock(m) ? `<button type="button" class="meds-item-restock w-8 h-8 rounded-full flex items-center justify-center text-green active:scale-95" style="background-color:var(--bg); box-shadow: var(--raised-sm);" title="+10 Stok Ekle" aria-label="10 stok ekle"><span class="material-symbols-rounded text-[18px]">add_box</span></button>` : ''}
                </div>
            </div>
        `;
        card.querySelector('.meds-item-restock')?.addEventListener('click', (ev) => {
            ev.stopPropagation();
            restockMedItem(m.id, 10);
        });
        card.addEventListener('click', () => openMedItemModal(m));
        listEl.appendChild(swipeRow(card, { onEdit: () => openMedItemModal(m), onDelete: () => deleteMedItem(m) }));
    });
}

function deleteMedItem(med) {
    return deleteWithUndo([doc(db, "users", currentUid, "meds_items", med.id)], {
        label: 'Kayıt silindi',
        errorText: 'Kayıt silinirken hata oluştu.',
        onUndo: () => document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'meds', mutated: true } }))
    });
}

function renderSymptomsAndReports() {
    // 1. Seçili tarihten geriye 7 günlük rapor
    const anchorDate = selectedDateStr || formatLocalDateYMD();
    let totalPlanned7 = 0, taken7 = 0, snoozed7 = 0, skipped7 = 0;
    const dailyRows = [];

    for (let i = 0; i < 7; i++) {
        const ds = addDaysYMD(anchorDate, -i);
        const doses = getCountableDosesForDate(ds);
        const t = doses.filter(d => d.status === 'taken').length;
        const sn = doses.filter(d => d.status === 'snoozed').length;
        const sk = doses.filter(d => d.status === 'skipped').length;
        totalPlanned7 += doses.length;
        taken7 += t;
        snoozed7 += sn;
        skipped7 += sk;
        dailyRows.push({ ds, total: doses.length, taken: t, snoozed: sn, skipped: sk });
    }

    const rTaken = document.getElementById('meds-rep-taken');
    const rSnoozed = document.getElementById('meds-rep-snoozed');
    const rSkipped = document.getElementById('meds-rep-skipped');
    const rAdh = document.getElementById('meds-rep-adherence');
    if (rTaken) rTaken.textContent = String(taken7);
    if (rSnoozed) rSnoozed.textContent = String(snoozed7);
    if (rSkipped) rSkipped.textContent = String(skipped7);
    if (rAdh) rAdh.textContent = totalPlanned7 > 0 ? `%${Math.round((taken7 / totalPlanned7) * 100)}` : '—';

    const repList = document.getElementById('meds-rep-daily-list');
    if (repList) {
        repList.innerHTML = dailyRows.map(r => {
            const pct = r.total > 0 ? Math.round((r.taken / r.total) * 100) : 0;
            const dObj = parseYMDLocal(r.ds);
            const label = `${dObj.getDate()} ${DAY_SHORT_TR[dObj.getDay()]}`;
            return `
                <div class="flex items-center justify-between gap-3 py-1.5">
                    <span class="text-xs font-bold text-ink-2 w-14 shrink-0">${escapeHtml(label)}</span>
                    <div class="flex-1 h-2 rounded-full bg-track overflow-hidden" style="box-shadow: var(--inset);">
                        <div class="h-full rounded-full" style="width:${pct}%; background: linear-gradient(90deg, var(--blue), var(--green));"></div>
                    </div>
                    <span class="text-xs font-bold text-ink w-12 text-right shrink-0">${r.taken}/${r.total}</span>
                </div>
            `;
        }).join('');
    }

    // 2. Belirti günlüğü listesi
    const sympList = document.getElementById('meds-symptoms-list');
    if (!sympList) return;
    const sortedSymps = [...medsSymptoms].sort((a, b) =>
        `${b.dateStr || ''} ${b.timeStr || ''}`.localeCompare(`${a.dateStr || ''} ${a.timeStr || ''}`)
    );

    if (sortedSymps.length === 0) {
        sympList.innerHTML = `<div class="text-xs text-ink-2 italic px-1">Henüz belirti kaydı yok.</div>`;
        return;
    }

    sympList.innerHTML = '';
    sortedSymps.slice(0, 20).forEach(s => {
        const sev = Number(s.severity) || 1;
        const sevColor = sev >= 4 ? 'red' : sev === 3 ? 'amber' : 'blue';
        const card = document.createElement('div');
        card.className = 'flex items-start justify-between gap-2 p-3.5 rounded-2xl bg-page';
        card.style.boxShadow = 'var(--raised-sm)';
        card.innerHTML = `
            <div class="flex flex-col gap-0.5 min-w-0">
                <div class="flex items-center gap-2">
                    <span class="text-xs font-bold text-ink truncate">${escapeHtml(s.name || 'Belirti')}</span>
                    <span class="shrink-0">${badge(`Şiddet ${sev}/5`, sevColor)}</span>
                </div>
                <span class="text-[11px] text-ink-2">${escapeHtml(s.dateStr || '')} • ${escapeHtml(s.timeStr || '')}</span>
                ${s.note ? `<p class="text-xs text-ink mt-0.5">${escapeHtml(s.note)}</p>` : ''}
            </div>
        `;
        sympList.appendChild(swipeRow(card, {
            onDelete: () => deleteWithUndo([doc(db, "users", currentUid, "meds_symptoms", s.id)], { label: 'Belirti silindi', errorText: 'Belirti silinemedi.' })
        }));
    });
}

function selectMedCategoryPill(cat) {
    const hiddenEl = document.getElementById('med-form-category');
    if (hiddenEl) hiddenEl.value = cat;
    document.querySelectorAll('#med-form-cat-pills .med-cat-pill').forEach(btn => {
        const isSel = btn.dataset.cat === cat;
        btn.classList.toggle('is-on', isSel);
    });
}

function openMedItemModal(med = null) {
    editingMedId = med ? med.id : null;
    const heading = document.getElementById('meds-item-modal-title');
    if (heading) heading.textContent = med ? 'Kaydı Düzenle' : 'İlaç / Takviye Ekle';

    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };
    selectMedCategoryPill(med?.category || 'ilac');
    setVal('med-form-name', med?.name || '');
    setVal('med-form-timing', med?.timing || 'Tok karnına');
    setVal('med-form-frequency', med?.frequency || 'daily');
    setVal('med-form-times', Array.isArray(med?.times) ? med.times.join(', ') : '09:00');
    setVal('med-form-stock', med?.stockCount !== undefined && med?.stockCount !== null ? med.stockCount : '');
    setVal('med-form-note', med?.note || '');

    const selectedDays = Array.isArray(med?.weekDays) ? med.weekDays : [1, 3, 5];
    document.querySelectorAll('#med-form-weekdays input[type="checkbox"]').forEach(cb => {
        cb.checked = selectedDays.includes(Number(cb.value));
    });
    updateFrequencyVisibility();
    openSheet('meds-item-modal');
}

function updateFrequencyVisibility() {
    const freq = document.getElementById('med-form-frequency')?.value || 'daily';
    const wkRow = document.getElementById('med-form-weekdays-row');
    const timesRow = document.getElementById('med-form-times-row');
    if (wkRow) wkRow.classList.toggle('hidden', freq !== 'weekly');
    if (timesRow) timesRow.classList.toggle('hidden', freq === 'as_needed');
}

// "9:00" → "09:00"; yinelenenler teke iner. Geçersiz saat varsa null döner.
export function normalizeTimes(parts) {
    const times = parts.map(p => {
        const m = /^(\d{1,2})[:.](\d{2})$/.exec(String(p).trim());
        return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
    });
    return times.includes(null) ? null : [...new Set(times)].sort();
}

async function saveMedItem() {
    if (!currentUid) return;
    const btn = document.getElementById('meds-item-save-btn');
    if (btn?.disabled) return;
    const name = (document.getElementById('med-form-name')?.value || '').trim();
    const category = document.getElementById('med-form-category')?.value || 'ilac';
    const timing = document.getElementById('med-form-timing')?.value || 'Tok karnına';
    const frequency = document.getElementById('med-form-frequency')?.value || 'daily';
    const timesRaw = (document.getElementById('med-form-times')?.value || '').trim();
    const stockRaw = (document.getElementById('med-form-stock')?.value || '').trim();
    const note = (document.getElementById('med-form-note')?.value || '').trim().slice(0, 200);

    if (!name) { alert('Lütfen ürün adını gir.'); return; }

    let times = [];
    if (frequency !== 'as_needed') {
        const parts = (timesRaw || '09:00').split(',').map(t => t.trim()).filter(Boolean);
        times = normalizeTimes(parts);
        if (!times) { alert('Saatleri 09:00, 21:00 biçiminde yaz.'); return; }
    }

    const weekDays = [];
    document.querySelectorAll('#med-form-weekdays input[type="checkbox"]:checked').forEach(cb => {
        weekDays.push(Number(cb.value));
    });

    if (frequency === 'weekly' && weekDays.length === 0) { alert('Lütfen en az bir gün seç.'); return; }

    const payload = {
        name,
        category,
        timing,
        frequency,
        weekDays,
        times,
        stockCount: stockRaw === '' ? null : Math.max(0, parseInt(stockRaw, 10) || 0),
        lowStockThreshold: 5,
        note,
        active: true,
        updatedAt: serverTimestamp()
    };

    if (btn) btn.disabled = true;
    try {
        if (editingMedId) {
            await settleSave(updateDoc(doc(db, "users", currentUid, "meds_items", editingMedId), payload));
        } else {
            payload.createdAt = serverTimestamp();
            await settleSave(addDoc(collection(db, "users", currentUid, "meds_items"), payload));
        }
        editingMedId = null;
        closeSheet('meds-item-modal');
    } catch (err) {
        console.error('İlaç kaydı hatası:', err);
        alert('Kayıt sırasında bir hata oluştu.');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function saveSymptomEntry() {
    if (!currentUid) return;
    const btn = document.getElementById('med-symp-save-btn');
    if (btn?.disabled) return;
    const name = (document.getElementById('med-symp-name')?.value || '').trim();
    const severity = Math.min(5, Math.max(1, parseInt(document.getElementById('med-symp-severity')?.value, 10) || 3));
    const timeStr = (document.getElementById('med-symp-time')?.value || '').trim() || toHHMM(new Date());
    const note = (document.getElementById('med-symp-note')?.value || '').trim().slice(0, 200);

    if (!name) { alert('Lütfen bir belirti seç ya da yaz.'); return; }
    if (btn) btn.disabled = true;
    try {
        await settleSave(addDoc(collection(db, "users", currentUid, "meds_symptoms"), {
            dateStr: selectedDateStr,
            timeStr,
            name,
            severity,
            note,
            createdAt: serverTimestamp()
        }));
        document.getElementById('med-symp-name').value = '';
        document.getElementById('med-symp-note').value = '';
    } catch (err) {
        console.error('Belirti kaydı hatası:', err);
        alert('Belirti kaydedilemedi.');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function exportMedsBackupJson() {
    if (!currentUid) return;
    try {
        const [itemsSnap, logsSnap, sympSnap] = await Promise.all([
            getDocs(collection(db, "users", currentUid, "meds_items")),
            getDocs(collection(db, "users", currentUid, "meds_logs")),
            getDocs(collection(db, "users", currentUid, "meds_symptoms"))
        ]);
        const backup = {
            version: 1,
            exportedAt: new Date().toISOString(),
            prefs: medsPrefs,
            items: itemsSnap.docs.map(d => ({ id: d.id, ...d.data() })),
            logs: logsSnap.docs.map(d => ({ id: d.id, ...d.data() })),
            symptoms: sympSnap.docs.map(d => ({ id: d.id, ...d.data() }))
        };
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `mizirap-ilac-yedek-${formatLocalDateYMD()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    } catch (err) {
        console.error('Yedek indirme hatası:', err);
        alert('Yedek dosyası oluşturulamadı.');
    }
}

async function importMedsBackupJson(file) {
    if (!currentUid || !file) return;
    try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (!data || typeof data !== 'object' || !Array.isArray(data.items)) {
            alert('Geçersiz yedek dosyası.');
            return;
        }
        const ops = [];
        const addOps = (colName, arr) => {
            if (!Array.isArray(arr)) return;
            arr.forEach(entry => {
                if (!entry || typeof entry !== 'object') return;
                const { id, ...rest } = entry;
                // Yedekte düz nesneye dönüşen eklenme tarihi yeniden Timestamp olur
                if (rest.createdAt && typeof rest.createdAt.seconds === 'number') {
                    rest.createdAt = new Timestamp(rest.createdAt.seconds, rest.createdAt.nanoseconds || 0);
                } else {
                    delete rest.createdAt;
                }
                const ref = id ? doc(db, "users", currentUid, colName, String(id)) : doc(collection(db, "users", currentUid, colName));
                ops.push({ ref, data: { ...rest, updatedAt: serverTimestamp() } });
            });
        };
        addOps('meds_items', data.items);
        addOps('meds_logs', data.logs);
        addOps('meds_symptoms', data.symptoms);

        for (let i = 0; i < ops.length; i += 350) {
            const batch = writeBatch(db);
            ops.slice(i, i + 350).forEach(o => batch.set(o.ref, o.data, { merge: true }));
            await batch.commit();
        }
        if (data.prefs && typeof data.prefs === 'object') {
            medsPrefs = {
                privacyMode: Boolean(data.prefs.privacyMode),
                largeText: Boolean(data.prefs.largeText),
                notifyEnabled: Boolean(data.prefs.notifyEnabled)
            };
            savePrefs();
        }
        alert(`Yedek başarıyla geri yüklendi (${ops.length} kayıt).`);
        closeSheet('meds-settings-modal');
    } catch (err) {
        console.error('Yedek geri yükleme hatası:', err);
        alert('Yedek dosyası okunamadı veya geçersiz.');
    }
}

function setupMedsEvents() {
    if (_eventsBound) return;
    _eventsBound = true;

    document.querySelectorAll('#meds-subtabs .meds-subtab-btn').forEach(btn => {
        btn.addEventListener('click', () => setSubTab(btn.dataset.tab));
    });

    document.getElementById('meds-add-btn')?.addEventListener('click', () => openMedItemModal(null));
    document.getElementById('meds-add-btn-items')?.addEventListener('click', () => openMedItemModal(null));

    document.getElementById('meds-date-picker')?.addEventListener('change', (e) => {
        if (e.target.value) {
            const minDate = minSelectableDateStr();
            selectedDateStr = e.target.value < minDate ? minDate : e.target.value;
            e.target.value = selectedDateStr;
            renderAllMedsViews();
        }
    });

    document.getElementById('meds-today-btn')?.addEventListener('click', () => {
        selectedDateStr = formatLocalDateYMD();
        renderAllMedsViews();
    });

    // Item filter chips
    document.querySelectorAll('#meds-items-filter .meds-filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            itemsFilter = btn.dataset.filter || 'all';
            document.querySelectorAll('#meds-items-filter .meds-filter-btn').forEach(b => {
                const isSel = b.dataset.filter === itemsFilter;
                b.classList.toggle('text-blue', isSel);
                b.classList.toggle('text-ink-2', !isSel);
                b.style.boxShadow = isSel
                    ? 'var(--inset)'
                    : 'var(--raised-sm)';
            });
            renderItemsTab();
        });
    });

    // Add/Edit modal controls
    document.getElementById('meds-item-backdrop')?.addEventListener('click', () => closeSheet('meds-item-modal'));
    document.getElementById('meds-item-save-btn')?.addEventListener('click', saveMedItem);
    document.getElementById('med-form-frequency')?.addEventListener('change', updateFrequencyVisibility);
    document.querySelectorAll('#med-form-cat-pills .med-cat-pill').forEach(btn => {
        btn.addEventListener('click', () => selectMedCategoryPill(btn.dataset.cat || 'ilac'));
    });

    // Privacy quick button & Settings modal
    document.getElementById('meds-privacy-btn')?.addEventListener('click', () => {
        medsPrefs.privacyMode = !medsPrefs.privacyMode;
        savePrefs();
    });
    document.getElementById('meds-settings-btn')?.addEventListener('click', () => openSheet('meds-settings-modal'));
    document.getElementById('meds-settings-backdrop')?.addEventListener('click', () => closeSheet('meds-settings-modal'));

    document.getElementById('meds-pref-privacy')?.addEventListener('change', (e) => {
        medsPrefs.privacyMode = e.target.checked;
        savePrefs();
    });
    document.getElementById('meds-pref-large-text')?.addEventListener('change', (e) => {
        medsPrefs.largeText = e.target.checked;
        savePrefs();
    });
    document.getElementById('meds-pref-notify')?.addEventListener('change', async (e) => {
        if (e.target.checked) {
            let permission = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
            if (permission === 'default') permission = await Notification.requestPermission().catch(() => 'denied');
            if (permission !== 'granted') {
                e.target.checked = false;
                alert(permission === 'unsupported'
                    ? 'Bu tarayıcı bildirimleri desteklemiyor. iPhone\'da uygulamayı ana ekrana ekleyip oradan aç.'
                    : 'Bildirim izni kapalı. Telefonunun ayarlarından bu site için bildirimlere izin verip yeniden dene.');
                return;
            }
        }
        medsPrefs.notifyEnabled = e.target.checked;
        savePrefs();
    });

    document.getElementById('meds-export-btn')?.addEventListener('click', exportMedsBackupJson);
    const importInput = document.getElementById('meds-import-input');
    document.getElementById('meds-import-btn')?.addEventListener('click', () => importInput?.click());
    importInput?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (file) importMedsBackupJson(file);
        e.target.value = '';
    });

    // Symptom quick chips + save
    document.querySelectorAll('.med-symp-chip').forEach(btn => {
        btn.addEventListener('click', () => {
            const nameEl = document.getElementById('med-symp-name');
            if (nameEl) nameEl.value = btn.dataset.name || '';
        });
    });
    document.getElementById('med-symp-save-btn')?.addEventListener('click', saveSymptomEntry);
}
