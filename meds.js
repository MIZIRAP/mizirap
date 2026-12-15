import { db } from "./firebase-config.js";
import {
    collection, doc, setDoc, addDoc, updateDoc, deleteDoc,
    query, where, limit, onSnapshot, serverTimestamp, writeBatch, getDocs
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { escapeHtml, formatLocalDateYMD } from "./utils.js";

let currentUid = null;
let medsItems = [];
let medsLogs = [];
let medsSymptoms = [];
let medsNutrients = [];

let activeSubTab = 'plan'; // 'plan' | 'items' | 'vitamins' | 'reports'
let itemsFilter = 'all';   // 'all' | 'ilac' | 'takviye' | 'vitamin'
let selectedDateStr = formatLocalDateYMD();
let editingMedId = null;
let editingSymptomId = null;
let _eventsBound = false;
let _reminderTimer = null;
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

const CATEGORY_COLORS = {
    ilac: { text: '#3B82F6', bg: '#3B82F61A' },
    takviye: { text: '#A855F7', bg: '#A855F71A' },
    vitamin: { text: '#22C55E', bg: '#22C55E1A' }
};

const DAY_SHORT_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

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
        privBtn.style.color = medsPrefs.privacyMode ? '#3B82F6' : '#1E293B';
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

function getMedLogId(dateStr, medId, timeStr) {
    const cleanTime = String(timeStr || '0000').replace(/[^0-9a-zA-Z]/g, '');
    return `${dateStr}_${medId}_${cleanTime}`;
}

function getScheduledDosesForDate(dateStr) {
    const doses = [];
    const logMap = new Map();
    medsLogs.forEach(l => {
        if (l.dateStr === dateStr) logMap.set(l.id, l);
    });

    medsItems.forEach(med => {
        if (!isMedScheduledForDate(med, dateStr)) return;
        const times = Array.isArray(med.times) && med.times.length > 0 ? med.times : ['09:00'];
        times.forEach(t => {
            const logId = getMedLogId(dateStr, med.id, t);
            const log = logMap.get(logId) || null;
            doses.push({
                logId,
                med,
                time: t,
                status: log ? log.status : 'pending',
                snoozedUntil: log?.snoozedUntil || ''
            });
        });
    });

    // İhtiyaç halinde (as_needed) olanların o gün kaydedilmiş loglarını da ekle
    medsItems.forEach(med => {
        if (med.active === false || med.frequency !== 'as_needed') return;
        const matchingLogs = medsLogs.filter(l => l.dateStr === dateStr && l.medId === med.id);
        if (matchingLogs.length > 0) {
            matchingLogs.forEach(l => {
                doses.push({
                    logId: l.id,
                    med,
                    time: l.scheduledTime || 'İhtiyaç',
                    status: l.status || 'taken',
                    snoozedUntil: l.snoozedUntil || ''
                });
            });
        } else if (dateStr === formatLocalDateYMD()) {
            const logId = getMedLogId(dateStr, med.id, 'prn');
            doses.push({
                logId,
                med,
                time: 'İhtiyaç',
                status: 'pending',
                snoozedUntil: ''
            });
        }
    });

    doses.sort((a, b) => String(a.time).localeCompare(String(b.time)));
    return doses;
}

export function hydrateDashboardMedsWidget(uid) {
    const titleEl = document.getElementById('dashboard-meds-title');
    const subEl = document.getElementById('dashboard-meds-sub');
    if (!titleEl || !subEl) return;
    try {
        const raw = localStorage.getItem(getDashCacheKey(uid));
        if (!raw) {
            titleEl.textContent = 'Takip Başlat';
            subEl.textContent = 'İlaç, takviye & vitamin planı';
            return;
        }
        const data = JSON.parse(raw);
        if (data.dateStr !== formatLocalDateYMD()) {
            titleEl.textContent = data.activeCount > 0 ? `${data.activeCount} aktif takip` : 'Takip Başlat';
            subEl.textContent = data.lowStockCount > 0 ? `${data.lowStockCount} üründe az stok` : 'Günlük planı görüntüle';
            return;
        }
        titleEl.textContent = data.title || 'Takip Başlat';
        subEl.textContent = data.sub || 'İlaç, takviye & vitamin planı';
    } catch {
        titleEl.textContent = 'Takip Başlat';
        subEl.textContent = 'İlaç, takviye & vitamin planı';
    }
}

function updateDashboardMedsWidget() {
    if (!currentUid) return;
    const todayStr = formatLocalDateYMD();
    const todayDoses = getScheduledDosesForDate(todayStr).filter(d => d.med.frequency !== 'as_needed');
    const takenCount = todayDoses.filter(d => d.status === 'taken').length;
    const totalCount = todayDoses.length;
    const lowStockCount = medsItems.filter(m => m.active !== false && Number(m.stockCount) >= 0 && m.stockCount !== '' && m.stockCount !== null && Number(m.stockCount) <= Number(m.lowStockThreshold || 5)).length;

    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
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
    } else if (medsItems.length > 0) {
        title = `${medsItems.length} kayıtlı ürün`;
        sub = lowStockCount > 0 ? `${lowStockCount} üründe az stok` : 'Bugün planlı doz yok';
    }

    const titleEl = document.getElementById('dashboard-meds-title');
    const subEl = document.getElementById('dashboard-meds-sub');
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = sub;

    try {
        localStorage.setItem(getDashCacheKey(currentUid), JSON.stringify({
            dateStr: todayStr,
            title,
            sub,
            activeCount: medsItems.filter(m => m.active !== false).length,
            lowStockCount
        }));
    } catch {}
}

export function initMeds(uid) {
    if (!uid) return;
    currentUid = uid;
    selectedDateStr = formatLocalDateYMD();
    loadPrefs(uid);
    setupMedsEvents();
    startMedsListeners(uid);
    startReminderLoop();
}

export function clearMeds() {
    unregisterFirestoreListener('meds_items');
    unregisterFirestoreListener('meds_logs');
    unregisterFirestoreListener('meds_symptoms');
    unregisterFirestoreListener('meds_nutrients');
    if (_reminderTimer) {
        clearInterval(_reminderTimer);
        _reminderTimer = null;
    }
    _notifiedKeys.clear();
    currentUid = null;
    medsItems = [];
    medsLogs = [];
    medsSymptoms = [];
    medsNutrients = [];
    editingMedId = null;
    editingSymptomId = null;
}

function startMedsListeners(uid) {
    const itemsQ = query(collection(db, "users", uid, "meds_items"), limit(150));
    registerFirestoreListener('meds_items', onSnapshot(itemsQ, snap => {
        medsItems = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderAllMedsViews();
        updateDashboardMedsWidget();
    }, err => console.error('meds_items listener error:', err)));

    const startWindow = addDaysYMD(formatLocalDateYMD(), -35);
    const logsQ = query(
        collection(db, "users", uid, "meds_logs"),
        where("dateStr", ">=", startWindow),
        limit(500)
    );
    registerFirestoreListener('meds_logs', onSnapshot(logsQ, snap => {
        medsLogs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderAllMedsViews();
        updateDashboardMedsWidget();
    }, err => console.error('meds_logs listener error:', err)));

    const sympQ = query(
        collection(db, "users", uid, "meds_symptoms"),
        where("dateStr", ">=", startWindow),
        limit(200)
    );
    registerFirestoreListener('meds_symptoms', onSnapshot(sympQ, snap => {
        medsSymptoms = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderSymptomsAndReports();
    }, err => console.error('meds_symptoms listener error:', err)));

    const nutQ = query(
        collection(db, "users", uid, "meds_nutrients"),
        where("dateStr", ">=", startWindow),
        limit(250)
    );
    registerFirestoreListener('meds_nutrients', onSnapshot(nutQ, snap => {
        medsNutrients = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderVitaminsTab();
    }, err => console.error('meds_nutrients listener error:', err)));
}

function startReminderLoop() {
    if (_reminderTimer) clearInterval(_reminderTimer);
    _reminderTimer = setInterval(() => {
        if (!currentUid || !medsPrefs.notifyEnabled) return;
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
        const now = new Date();
        const todayStr = formatLocalDateYMD(now);
        const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const doses = getScheduledDosesForDate(todayStr);
        doses.forEach(d => {
            const targetTime = d.status === 'snoozed' && d.snoozedUntil ? d.snoozedUntil : d.time;
            if ((d.status === 'pending' || d.status === 'snoozed') && targetTime === nowHHMM) {
                const key = `${todayStr}_${d.logId}_${targetTime}`;
                if (_notifiedKeys.has(key)) return;
                _notifiedKeys.add(key);
                const title = medsPrefs.privacyMode ? 'Planlı Doz Hatırlatması' : `${d.med.name} (${d.med.doseAmount || ''} ${d.med.doseUnit || ''})`;
                try {
                    new Notification(title, {
                        body: medsPrefs.privacyMode ? `${targetTime} zamanlı kaydınız bekliyor.` : `${targetTime} • ${d.med.timing || 'Planlı doz'}`
                    });
                } catch {}
            }
        });
    }, 30_000);
}

function openMedsModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('hidden');
    el.classList.add('flex');
    const appContainer = document.getElementById('app-container');
    if (appContainer) appContainer.style.overflow = 'hidden';
    requestAnimationFrame(() => {
        const backdrop = el.querySelector('[id$="-backdrop"]');
        const content = el.querySelector('[id$="-content"]');
        if (backdrop) backdrop.classList.remove('opacity-0');
        if (content) {
            content.classList.remove('scale-95', 'opacity-0', 'translate-y-full');
            content.classList.add('scale-100', 'opacity-100');
        }
    });
}

function closeMedsModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const appContainer = document.getElementById('app-container');
    if (appContainer) appContainer.style.overflow = '';
    const backdrop = el.querySelector('[id$="-backdrop"]');
    const content = el.querySelector('[id$="-content"]');
    if (backdrop) backdrop.classList.add('opacity-0');
    if (content) {
        content.classList.remove('scale-100', 'opacity-100');
        content.classList.add('scale-95', 'opacity-0');
    }
    setTimeout(() => {
        el.classList.remove('flex');
        el.classList.add('hidden');
    }, 220);
}

function setSubTab(tab) {
    activeSubTab = tab;
    document.querySelectorAll('#meds-subtabs .meds-subtab-btn').forEach(btn => {
        const isSel = btn.dataset.tab === tab;
        btn.classList.toggle('text-[#3B82F6]', isSel);
        btn.classList.toggle('text-[#64748B]', !isSel);
        btn.style.boxShadow = isSel
            ? 'inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px #FFFFFF'
            : '3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF';
    });
    ['plan', 'items', 'vitamins', 'reports'].forEach(t => {
        const sec = document.getElementById(`meds-panel-${t}`);
        if (sec) sec.classList.toggle('hidden', t !== tab);
    });
    renderAllMedsViews();
}

function renderAllMedsViews() {
    renderCalendarStrip();
    renderPlanTab();
    renderItemsTab();
    renderVitaminsTab();
    renderSymptomsAndReports();
}

function renderCalendarStrip() {
    const strip = document.getElementById('meds-calendar-strip');
    const dateInput = document.getElementById('meds-date-picker');
    if (dateInput && dateInput.value !== selectedDateStr) dateInput.value = selectedDateStr;
    if (!strip) return;

    const todayStr = formatLocalDateYMD();
    const days = [];
    for (let i = -3; i <= 3; i++) {
        days.push(addDaysYMD(selectedDateStr, i));
    }

    strip.innerHTML = days.map(ds => {
        const dObj = parseYMDLocal(ds);
        const isSel = ds === selectedDateStr;
        const isToday = ds === todayStr;
        const doses = getScheduledDosesForDate(ds).filter(d => d.med.frequency !== 'as_needed');
        const taken = doses.filter(d => d.status === 'taken').length;
        let dotColor = '#CBD5E1';
        if (doses.length > 0) {
            if (taken === doses.length) dotColor = '#22C55E';
            else if (taken > 0) dotColor = '#3B82F6';
            else if (ds < todayStr) dotColor = '#EF4444';
        }
        return `
            <button type="button" data-date="${ds}" class="meds-cal-day flex-1 min-w-[42px] py-2 rounded-2xl flex flex-col items-center gap-1 transition-transform active:scale-95"
                style="background-color:#F0F2F8; box-shadow:${isSel ? 'inset 3px 3px 6px #D1D9E6, inset -3px -3px 6px #FFFFFF' : '3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF'};">
                <span class="text-[10px] font-bold ${isSel ? 'text-[#3B82F6]' : 'text-[#64748B]'}">${DAY_SHORT_TR[dObj.getDay()]}</span>
                <span class="text-sm font-bold ${isSel ? 'text-[#3B82F6]' : (isToday ? 'text-[#22C55E]' : 'text-[#1E293B]')}">${dObj.getDate()}</span>
                <span class="w-1.5 h-1.5 rounded-full" style="background-color:${dotColor};"></span>
            </button>
        `;
    }).join('');

    strip.querySelectorAll('.meds-cal-day').forEach(btn => {
        btn.addEventListener('click', () => {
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

    const sumTaken = document.getElementById('meds-day-taken');
    const sumSnoozed = document.getElementById('meds-day-snoozed');
    const sumSkipped = document.getElementById('meds-day-skipped');
    const sumRate = document.getElementById('meds-day-rate');
    if (sumTaken) sumTaken.textContent = String(taken);
    if (sumSnoozed) sumSnoozed.textContent = String(snoozed);
    if (sumSkipped) sumSkipped.textContent = String(skipped);
    if (sumRate) sumRate.textContent = planned.length > 0 ? `%${rate}` : '—';

    // Az stok uyarı bandı
    const lowStockBox = document.getElementById('meds-low-stock-banner');
    if (lowStockBox) {
        const lowItems = medsItems.filter(m =>
            m.active !== false &&
            m.stockCount !== null && m.stockCount !== undefined && m.stockCount !== '' &&
            Number(m.stockCount) <= Number(m.lowStockThreshold || 5)
        );
        if (lowItems.length === 0) {
            lowStockBox.classList.add('hidden');
            lowStockBox.innerHTML = '';
        } else {
            lowStockBox.classList.remove('hidden');
            lowStockBox.innerHTML = lowItems.map(m => `
                <div class="flex items-center justify-between gap-2 p-3 rounded-2xl bg-[#F0F2F8]" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px #FFFFFF;">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="material-symbols-rounded text-[18px] text-[#F59E0B] shrink-0">inventory_2</span>
                        <span class="text-xs font-bold text-[#1E293B] truncate">${escapeHtml(maskName(m.name))}: <span class="text-red-500">${Number(m.stockCount)} kaldı</span></span>
                    </div>
                    <button type="button" data-restock-id="${escapeHtml(m.id)}" class="meds-restock-btn shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold text-[#3B82F6] bg-[#F0F2F8] active:scale-95" style="box-shadow: 2px 2px 4px #D1D9E6, -2px -2px 4px #FFFFFF;">+10 Stok</button>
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
            <div class="p-6 rounded-2xl bg-[#F0F2F8] text-center flex flex-col items-center gap-2" style="box-shadow: inset 3px 3px 6px #D1D9E6, inset -3px -3px 6px #FFFFFF;">
                <span class="material-symbols-rounded text-3xl text-[#64748B]">medication</span>
                <p class="text-sm font-bold text-[#1E293B]">Bu gün için planlı doz yok</p>
                <p class="text-xs text-[#64748B]">Yeni ilaç, takviye veya vitamin ekleyerek takibe başlayabilirsin.</p>
            </div>
        `;
        return;
    }

    listEl.innerHTML = '';
    doses.forEach(d => {
        const m = d.med;
        const catMeta = CATEGORY_COLORS[m.category] || CATEGORY_COLORS.ilac;
        const catLabel = CATEGORY_LABELS[m.category] || 'İlaç';
        const doseStr = `${m.doseAmount || ''} ${m.doseUnit || ''}`.trim();
        const hasStock = m.stockCount !== null && m.stockCount !== undefined && m.stockCount !== '';
        const isLow = hasStock && Number(m.stockCount) <= Number(m.lowStockThreshold || 5);
        const stockBadge = hasStock
            ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${isLow ? 'text-red-500' : 'text-[#64748B]'}" style="background-color:${isLow ? '#EF44441A' : '#E0E5EC'};">Stok: ${Number(m.stockCount)}</span>`
            : '';

        const statusBadge = d.status === 'taken'
            ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full text-[#22C55E]" style="background-color:#22C55E1A;">Alındı</span>`
            : d.status === 'snoozed'
                ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full text-[#F59E0B]" style="background-color:#F59E0B1A;">Ertelendi ${escapeHtml(d.snoozedUntil || '')}</span>`
                : d.status === 'skipped'
                    ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full text-red-500" style="background-color:#EF44441A;">Atlandı</span>`
                    : `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full text-[#64748B]" style="background-color:#E0E5EC;">Bekliyor</span>`;

        const card = document.createElement('div');
        card.className = 'p-4 rounded-2xl bg-[#F0F2F8] flex flex-col gap-3';
        card.style.boxShadow = '4px 4px 8px #D1D9E6, -4px -4px 8px #FFFFFF';
        card.innerHTML = `
            <div class="flex items-start justify-between gap-2">
                <div class="flex flex-col gap-1 min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-xs font-extrabold text-[#3B82F6]">${escapeHtml(d.time)}</span>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full" style="color:${catMeta.text}; background-color:${catMeta.bg};">${escapeHtml(catLabel)}</span>
                        ${statusBadge}
                        ${stockBadge}
                    </div>
                    <h4 class="text-sm font-bold text-[#1E293B] truncate">${escapeHtml(maskName(m.name))}</h4>
                    <p class="text-xs font-medium text-[#64748B] truncate">${escapeHtml([doseStr, m.form, m.timing].filter(Boolean).join(' • '))}</p>
                </div>
                <button type="button" class="meds-edit-inline w-8 h-8 rounded-full flex items-center justify-center text-[#64748B] shrink-0 active:scale-95" style="background-color:#F0F2F8; box-shadow: 3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF;" aria-label="Düzenle" title="Düzenle">
                    <span class="material-symbols-rounded text-[18px]">edit</span>
                </button>
            </div>
            <div class="grid grid-cols-3 gap-2">
                <button type="button" data-action-status="taken" class="meds-dose-action py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition-transform ${d.status === 'taken' ? 'text-[#22C55E]' : 'text-[#1E293B]'}"
                    style="background-color:#F0F2F8; box-shadow:${d.status === 'taken' ? 'inset 3px 3px 6px #D1D9E6, inset -3px -3px 6px #FFFFFF' : '3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF'};"
                    aria-label="Alındı olarak işaretle">
                    <span class="material-symbols-rounded text-[16px]">check_circle</span>Alındı
                </button>
                <button type="button" data-action-status="snoozed" class="meds-dose-action py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition-transform ${d.status === 'snoozed' ? 'text-[#F59E0B]' : 'text-[#64748B]'}"
                    style="background-color:#F0F2F8; box-shadow:${d.status === 'snoozed' ? 'inset 3px 3px 6px #D1D9E6, inset -3px -3px 6px #FFFFFF' : '3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF'};"
                    aria-label="15 dakika ertele">
                    <span class="material-symbols-rounded text-[16px]">snooze</span>+15 dk
                </button>
                <button type="button" data-action-status="skipped" class="meds-dose-action py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition-transform ${d.status === 'skipped' ? 'text-red-500' : 'text-[#64748B]'}"
                    style="background-color:#F0F2F8; box-shadow:${d.status === 'skipped' ? 'inset 3px 3px 6px #D1D9E6, inset -3px -3px 6px #FFFFFF' : '3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF'};"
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

    let snoozedUntil = '';
    if (targetStatus === 'snoozed') {
        const now = new Date();
        now.setMinutes(now.getMinutes() + 15);
        snoozedUntil = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    }

    try {
        const batch = writeBatch(db);
        const logRef = doc(db, "users", currentUid, "meds_logs", dose.logId);

        if (targetStatus === 'pending') {
            batch.delete(logRef);
        } else {
            batch.set(logRef, {
                medId: dose.med.id,
                medName: dose.med.name || '',
                category: dose.med.category || 'ilac',
                doseLabel: `${dose.med.doseAmount || ''} ${dose.med.doseUnit || ''}`.trim(),
                dateStr: selectedDateStr,
                scheduledTime: dose.time,
                status: targetStatus,
                snoozedUntil,
                updatedAt: serverTimestamp()
            }, { merge: true });
        }

        // Stok otomatik güncelleme: alındı -> -1, alındıdan çıkış -> +1
        const hasStock = dose.med.stockCount !== null && dose.med.stockCount !== undefined && dose.med.stockCount !== '';
        if (hasStock) {
            let curStock = Number(dose.med.stockCount) || 0;
            let nextStock = curStock;
            if (prevStatus !== 'taken' && targetStatus === 'taken') {
                nextStock = Math.max(0, curStock - 1);
            } else if (prevStatus === 'taken' && targetStatus !== 'taken') {
                nextStock = curStock + 1;
            }
            if (nextStock !== curStock) {
                batch.update(doc(db, "users", currentUid, "meds_items", dose.med.id), {
                    stockCount: nextStock,
                    updatedAt: serverTimestamp()
                });
            }
        }

        await batch.commit();
    } catch (err) {
        console.error('Doz durumu güncellenemedi:', err);
        alert('Doz durumu kaydedilirken hata oluştu.');
    }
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
        listEl.innerHTML = `<div class="p-5 rounded-2xl bg-[#F0F2F8] text-center text-xs font-medium text-[#64748B]" style="box-shadow: inset 3px 3px 6px #D1D9E6, inset -3px -3px 6px #FFFFFF;">Bu kategoride kayıtlı ürün yok.</div>`;
        return;
    }

    listEl.innerHTML = '';
    filtered.forEach(m => {
        const catMeta = CATEGORY_COLORS[m.category] || CATEGORY_COLORS.ilac;
        const catLabel = CATEGORY_LABELS[m.category] || 'İlaç';
        const freqText = m.frequency === 'as_needed'
            ? 'İhtiyaç halinde'
            : m.frequency === 'weekly'
                ? `Haftalık (${(m.weekDays || []).map(i => DAY_SHORT_TR[i]).join(', ')})`
                : 'Her gün';
        const timesText = Array.isArray(m.times) && m.times.length ? m.times.join(', ') : '';
        const hasStock = m.stockCount !== null && m.stockCount !== undefined && m.stockCount !== '';
        const isLow = hasStock && Number(m.stockCount) <= Number(m.lowStockThreshold || 5);
        const rangeText = [m.startDate, m.endDate ? `→ ${m.endDate}` : ''].filter(Boolean).join(' ');

        const card = document.createElement('div');
        card.className = 'p-4 rounded-2xl bg-[#F0F2F8] flex flex-col gap-2.5';
        card.style.boxShadow = '4px 4px 8px #D1D9E6, -4px -4px 8px #FFFFFF';
        card.innerHTML = `
            <div class="flex items-start justify-between gap-2">
                <div class="flex flex-col gap-1 min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full" style="color:${catMeta.text}; background-color:${catMeta.bg};">${escapeHtml(catLabel)}</span>
                        ${hasStock ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${isLow ? 'text-red-500' : 'text-[#64748B]'}" style="background-color:${isLow ? '#EF44441A' : '#E0E5EC'};">Stok: ${Number(m.stockCount)}</span>` : ''}
                    </div>
                    <h4 class="text-sm font-bold text-[#1E293B] truncate">${escapeHtml(maskName(m.name))}</h4>
                    <p class="text-xs font-medium text-[#64748B]">${escapeHtml(`${m.doseAmount || ''} ${m.doseUnit || ''}`.trim())} • ${escapeHtml(m.form || 'Tablet')} • ${escapeHtml(m.timing || 'Fark etmez')}</p>
                    <p class="text-[11px] text-[#64748B]">${escapeHtml(freqText)}${timesText ? ' • ' + escapeHtml(timesText) : ''}</p>
                    ${rangeText ? `<p class="text-[11px] text-[#64748B]">Tarih: ${escapeHtml(rangeText)}</p>` : ''}
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    ${hasStock ? `<button type="button" class="meds-item-restock w-8 h-8 rounded-full flex items-center justify-center text-[#22C55E] active:scale-95" style="background-color:#F0F2F8; box-shadow: 3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF;" title="+10 Stok Ekle" aria-label="10 stok ekle"><span class="material-symbols-rounded text-[18px]">add_box</span></button>` : ''}
                    <button type="button" class="meds-item-edit w-8 h-8 rounded-full flex items-center justify-center text-[#3B82F6] active:scale-95" style="background-color:#F0F2F8; box-shadow: 3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF;" title="Düzenle" aria-label="Düzenle"><span class="material-symbols-rounded text-[18px]">edit</span></button>
                    <button type="button" class="meds-item-del w-8 h-8 rounded-full flex items-center justify-center text-red-500 active:scale-95" style="background-color:#F0F2F8; box-shadow: 3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF;" title="Sil" aria-label="Sil"><span class="material-symbols-rounded text-[18px]">delete</span></button>
                </div>
            </div>
        `;
        card.querySelector('.meds-item-restock')?.addEventListener('click', () => restockMedItem(m.id, 10));
        card.querySelector('.meds-item-edit')?.addEventListener('click', () => openMedItemModal(m));
        card.querySelector('.meds-item-del')?.addEventListener('click', () => deleteMedItem(m));
        listEl.appendChild(card);
    });
}

async function deleteMedItem(med) {
    if (!currentUid || !med) return;
    if (!confirm(`"${maskName(med.name)}" kaydını silmek istiyor musunuz?`)) return;
    try {
        await deleteDoc(doc(db, "users", currentUid, "meds_items", med.id));
    } catch (err) {
        console.error('Ürün silinemedi:', err);
        alert('Kayıt silinirken hata oluştu.');
    }
}

function renderVitaminsTab() {
    const foodEl = document.getElementById('meds-nutrients-food-list');
    const suppEl = document.getElementById('meds-nutrients-supp-list');
    if (!foodEl || !suppEl) return;

    const dayEntries = medsNutrients.filter(n => n.dateStr === selectedDateStr);
    const foodItems = dayEntries.filter(n => n.source === 'food');
    const suppManual = dayEntries.filter(n => n.source !== 'food');

    // Bugün "Alındı" işaretlenen Vitamin & Mineral takviyelerini de takviye kaynağına ekle
    const autoSuppLogs = medsLogs.filter(l => l.dateStr === selectedDateStr && l.status === 'taken' && l.category === 'vitamin');

    if (foodItems.length === 0) {
        foodEl.innerHTML = `<div class="text-xs text-[#64748B] italic px-1">Seçili gün için besin kaynaklı kayıt yok.</div>`;
    } else {
        foodEl.innerHTML = '';
        foodItems.forEach(item => {
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between gap-2 p-3 rounded-2xl bg-[#F0F2F8]';
            row.style.boxShadow = '3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF';
            row.innerHTML = `
                <div class="min-w-0">
                    <span class="text-xs font-bold text-[#1E293B] block truncate">${escapeHtml(item.name)}</span>
                    <span class="text-[11px] text-[#64748B]">${escapeHtml(`${item.amount || ''} ${item.unit || ''}`.trim())}${item.note ? ' • ' + escapeHtml(item.note) : ''}</span>
                </div>
                <button type="button" class="w-7 h-7 rounded-full flex items-center justify-center text-red-500 shrink-0" style="background-color:#F0F2F8; box-shadow: 2px 2px 4px #D1D9E6, -2px -2px 4px #FFFFFF;" aria-label="Sil">
                    <span class="material-symbols-rounded text-[16px]">delete</span>
                </button>
            `;
            row.querySelector('button')?.addEventListener('click', () => deleteDoc(doc(db, "users", currentUid, "meds_nutrients", item.id)));
            foodEl.appendChild(row);
        });
    }

    if (suppManual.length === 0 && autoSuppLogs.length === 0) {
        suppEl.innerHTML = `<div class="text-xs text-[#64748B] italic px-1">Seçili gün için takviye kaynaklı kayıt yok.</div>`;
    } else {
        suppEl.innerHTML = '';
        autoSuppLogs.forEach(l => {
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between gap-2 p-3 rounded-2xl bg-[#F0F2F8]';
            row.style.boxShadow = '3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF';
            row.innerHTML = `
                <div class="min-w-0">
                    <span class="text-xs font-bold text-[#1E293B] block truncate">${escapeHtml(maskName(l.medName))}</span>
                    <span class="text-[11px] text-[#3B82F6] font-semibold">${escapeHtml(l.doseLabel || '')} • Planlı Takviye (${escapeHtml(l.scheduledTime || '')})</span>
                </div>
                <span class="material-symbols-rounded text-[18px] text-[#22C55E] shrink-0">verified</span>
            `;
            suppEl.appendChild(row);
        });
        suppManual.forEach(item => {
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between gap-2 p-3 rounded-2xl bg-[#F0F2F8]';
            row.style.boxShadow = '3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF';
            row.innerHTML = `
                <div class="min-w-0">
                    <span class="text-xs font-bold text-[#1E293B] block truncate">${escapeHtml(item.name)}</span>
                    <span class="text-[11px] text-[#64748B]">${escapeHtml(`${item.amount || ''} ${item.unit || ''}`.trim())}${item.note ? ' • ' + escapeHtml(item.note) : ''}</span>
                </div>
                <button type="button" class="w-7 h-7 rounded-full flex items-center justify-center text-red-500 shrink-0" style="background-color:#F0F2F8; box-shadow: 2px 2px 4px #D1D9E6, -2px -2px 4px #FFFFFF;" aria-label="Sil">
                    <span class="material-symbols-rounded text-[16px]">delete</span>
                </button>
            `;
            row.querySelector('button')?.addEventListener('click', () => deleteDoc(doc(db, "users", currentUid, "meds_nutrients", item.id)));
            suppEl.appendChild(row);
        });
    }
}

function renderSymptomsAndReports() {
    // 1. Son 7 günlük rapor
    const todayStr = formatLocalDateYMD();
    let totalPlanned7 = 0, taken7 = 0, snoozed7 = 0, skipped7 = 0;
    const dailyRows = [];

    for (let i = 0; i < 7; i++) {
        const ds = addDaysYMD(todayStr, -i);
        const doses = getScheduledDosesForDate(ds).filter(d => d.med.frequency !== 'as_needed');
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
                    <span class="text-xs font-bold text-[#64748B] w-14 shrink-0">${escapeHtml(label)}</span>
                    <div class="flex-1 h-2 rounded-full bg-[#E0E5EC] overflow-hidden" style="box-shadow: inset 1px 1px 3px #D1D9E6, inset -1px -1px 3px #FFFFFF;">
                        <div class="h-full rounded-full" style="width:${pct}%; background: linear-gradient(90deg, #3B82F6, #22C55E);"></div>
                    </div>
                    <span class="text-xs font-bold text-[#1E293B] w-12 text-right shrink-0">${r.taken}/${r.total}</span>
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
        sympList.innerHTML = `<div class="text-xs text-[#64748B] italic px-1">Henüz belirti kaydı yok.</div>`;
        return;
    }

    sympList.innerHTML = '';
    sortedSymps.slice(0, 20).forEach(s => {
        const sev = Number(s.severity) || 1;
        const sevColor = sev >= 4 ? '#EF4444' : (sev === 3 ? '#F59E0B' : '#3B82F6');
        const card = document.createElement('div');
        card.className = 'flex items-start justify-between gap-2 p-3.5 rounded-2xl bg-[#F0F2F8]';
        card.style.boxShadow = '3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF';
        card.innerHTML = `
            <div class="flex flex-col gap-0.5 min-w-0">
                <div class="flex items-center gap-2">
                    <span class="text-xs font-bold text-[#1E293B] truncate">${escapeHtml(s.name || 'Belirti')}</span>
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0" style="color:${sevColor}; background-color:${sevColor}1A;">Şiddet ${sev}/5</span>
                </div>
                <span class="text-[11px] text-[#64748B]">${escapeHtml(s.dateStr || '')} • ${escapeHtml(s.timeStr || '')}</span>
                ${s.note ? `<p class="text-xs text-[#1E293B] mt-0.5">${escapeHtml(s.note)}</p>` : ''}
            </div>
            <button type="button" class="w-7 h-7 rounded-full flex items-center justify-center text-red-500 shrink-0" style="background-color:#F0F2F8; box-shadow: 2px 2px 4px #D1D9E6, -2px -2px 4px #FFFFFF;" aria-label="Sil">
                <span class="material-symbols-rounded text-[16px]">delete</span>
            </button>
        `;
        card.querySelector('button')?.addEventListener('click', () => deleteDoc(doc(db, "users", currentUid, "meds_symptoms", s.id)));
        sympList.appendChild(card);
    });
}

function openMedItemModal(med = null) {
    editingMedId = med ? med.id : null;
    const heading = document.getElementById('meds-item-modal-title');
    if (heading) heading.textContent = med ? 'Kaydı Düzenle' : 'İlaç / Takviye Ekle';

    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };
    setVal('med-form-name', med?.name || '');
    setVal('med-form-category', med?.category || 'ilac');
    setVal('med-form-type', med?.form || 'Tablet');
    setVal('med-form-dose', med?.doseAmount || '');
    setVal('med-form-unit', med?.doseUnit || 'mg');
    setVal('med-form-timing', med?.timing || 'Tok karnına');
    setVal('med-form-frequency', med?.frequency || 'daily');
    setVal('med-form-times', Array.isArray(med?.times) ? med.times.join(', ') : '09:00');
    setVal('med-form-start', med?.startDate || formatLocalDateYMD());
    setVal('med-form-end', med?.endDate || '');
    setVal('med-form-stock', med?.stockCount !== undefined && med?.stockCount !== null ? med.stockCount : '');
    setVal('med-form-low-stock', med?.lowStockThreshold || 5);
    setVal('med-form-note', med?.note || '');

    const selectedDays = Array.isArray(med?.weekDays) ? med.weekDays : [1, 3, 5];
    document.querySelectorAll('#med-form-weekdays input[type="checkbox"]').forEach(cb => {
        cb.checked = selectedDays.includes(Number(cb.value));
    });
    updateFrequencyVisibility();
    openMedsModal('meds-item-modal');
}

function updateFrequencyVisibility() {
    const freq = document.getElementById('med-form-frequency')?.value || 'daily';
    const wkRow = document.getElementById('med-form-weekdays-row');
    const timesRow = document.getElementById('med-form-times-row');
    if (wkRow) wkRow.classList.toggle('hidden', freq !== 'weekly');
    if (timesRow) timesRow.classList.toggle('hidden', freq === 'as_needed');
}

async function saveMedItem() {
    if (!currentUid) return;
    const name = (document.getElementById('med-form-name')?.value || '').trim();
    const category = document.getElementById('med-form-category')?.value || 'ilac';
    const form = document.getElementById('med-form-type')?.value || 'Tablet';
    const doseAmount = (document.getElementById('med-form-dose')?.value || '').trim();
    const doseUnit = document.getElementById('med-form-unit')?.value || 'mg';
    const timing = document.getElementById('med-form-timing')?.value || 'Tok karnına';
    const frequency = document.getElementById('med-form-frequency')?.value || 'daily';
    const timesRaw = (document.getElementById('med-form-times')?.value || '').trim();
    const startDate = document.getElementById('med-form-start')?.value || formatLocalDateYMD();
    const endDate = document.getElementById('med-form-end')?.value || '';
    const stockRaw = (document.getElementById('med-form-stock')?.value || '').trim();
    const lowStockThreshold = Math.max(1, parseInt(document.getElementById('med-form-low-stock')?.value, 10) || 5);
    const note = (document.getElementById('med-form-note')?.value || '').trim().slice(0, 200);

    if (!name) { alert('Lütfen ürün adını girin.'); return; }

    const times = frequency === 'as_needed'
        ? []
        : timesRaw.split(',').map(s => s.trim()).filter(s => /^\d{1,2}:\d{2}$/.test(s)).map(s => {
            const [h, m] = s.split(':').map(Number);
            return `${String(Math.min(23, Math.max(0, h))).padStart(2, '0')}:${String(Math.min(59, Math.max(0, m))).padStart(2, '0')}`;
        });
    if (frequency !== 'as_needed' && times.length === 0) times.push('09:00');

    const weekDays = [];
    document.querySelectorAll('#med-form-weekdays input[type="checkbox"]:checked').forEach(cb => {
        weekDays.push(Number(cb.value));
    });

    const payload = {
        name,
        category,
        form,
        doseAmount,
        doseUnit,
        timing,
        frequency,
        weekDays,
        times,
        startDate,
        endDate,
        stockCount: stockRaw === '' ? null : Math.max(0, parseInt(stockRaw, 10) || 0),
        lowStockThreshold,
        note,
        active: true,
        updatedAt: serverTimestamp()
    };

    try {
        if (editingMedId) {
            await updateDoc(doc(db, "users", currentUid, "meds_items", editingMedId), payload);
        } else {
            payload.createdAt = serverTimestamp();
            await addDoc(collection(db, "users", currentUid, "meds_items"), payload);
        }
        editingMedId = null;
        closeMedsModal('meds-item-modal');
    } catch (err) {
        console.error('İlaç kaydı hatası:', err);
        alert('Kayıt sırasında bir hata oluştu.');
    }
}

async function saveNutrientEntry() {
    if (!currentUid) return;
    const name = (document.getElementById('med-nut-name')?.value || '').trim();
    const amount = (document.getElementById('med-nut-amount')?.value || '').trim();
    const unit = document.getElementById('med-nut-unit')?.value || 'mg';
    const source = document.getElementById('med-nut-source')?.value || 'food';
    const note = (document.getElementById('med-nut-note')?.value || '').trim().slice(0, 120);

    if (!name) { alert('Lütfen vitamin veya mineral adını girin.'); return; }
    try {
        await addDoc(collection(db, "users", currentUid, "meds_nutrients"), {
            dateStr: selectedDateStr,
            name,
            amount,
            unit,
            source,
            note,
            createdAt: serverTimestamp()
        });
        document.getElementById('med-nut-name').value = '';
        document.getElementById('med-nut-amount').value = '';
        document.getElementById('med-nut-note').value = '';
    } catch (err) {
        console.error('Vitamin kaydı hatası:', err);
        alert('Vitamin kaydı eklenemedi.');
    }
}

async function saveSymptomEntry() {
    if (!currentUid) return;
    const name = (document.getElementById('med-symp-name')?.value || '').trim();
    const severity = Math.min(5, Math.max(1, parseInt(document.getElementById('med-symp-severity')?.value, 10) || 3));
    const now = new Date();
    const timeStr = (document.getElementById('med-symp-time')?.value || '').trim()
        || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const note = (document.getElementById('med-symp-note')?.value || '').trim().slice(0, 200);

    if (!name) { alert('Lütfen bir belirti seçin veya yazın.'); return; }
    try {
        await addDoc(collection(db, "users", currentUid, "meds_symptoms"), {
            dateStr: selectedDateStr,
            timeStr,
            name,
            severity,
            note,
            createdAt: serverTimestamp()
        });
        document.getElementById('med-symp-name').value = '';
        document.getElementById('med-symp-note').value = '';
    } catch (err) {
        console.error('Belirti kaydı hatası:', err);
        alert('Belirti kaydedilemedi.');
    }
}

async function exportMedsBackupJson() {
    if (!currentUid) return;
    try {
        const [itemsSnap, logsSnap, sympSnap, nutSnap] = await Promise.all([
            getDocs(query(collection(db, "users", currentUid, "meds_items"), limit(300))),
            getDocs(query(collection(db, "users", currentUid, "meds_logs"), limit(500))),
            getDocs(query(collection(db, "users", currentUid, "meds_symptoms"), limit(300))),
            getDocs(query(collection(db, "users", currentUid, "meds_nutrients"), limit(300)))
        ]);
        const backup = {
            version: 1,
            exportedAt: new Date().toISOString(),
            prefs: medsPrefs,
            items: itemsSnap.docs.map(d => ({ id: d.id, ...d.data() })),
            logs: logsSnap.docs.map(d => ({ id: d.id, ...d.data() })),
            symptoms: sympSnap.docs.map(d => ({ id: d.id, ...d.data() })),
            nutrients: nutSnap.docs.map(d => ({ id: d.id, ...d.data() }))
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
            arr.slice(0, 150).forEach(entry => {
                if (!entry || typeof entry !== 'object') return;
                const { id, createdAt, updatedAt, ...rest } = entry;
                const ref = id ? doc(db, "users", currentUid, colName, String(id)) : doc(collection(db, "users", currentUid, colName));
                ops.push({ ref, data: { ...rest, updatedAt: serverTimestamp() } });
            });
        };
        addOps('meds_items', data.items);
        addOps('meds_logs', data.logs);
        addOps('meds_symptoms', data.symptoms);
        addOps('meds_nutrients', data.nutrients);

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
        closeMedsModal('meds-settings-modal');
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
            selectedDateStr = e.target.value;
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
                b.classList.toggle('text-[#3B82F6]', isSel);
                b.classList.toggle('text-[#64748B]', !isSel);
                b.style.boxShadow = isSel
                    ? 'inset 2px 2px 4px #D1D9E6, inset -2px -2px 4px #FFFFFF'
                    : '2px 2px 4px #D1D9E6, -2px -2px 4px #FFFFFF';
            });
            renderItemsTab();
        });
    });

    // Add/Edit modal controls
    document.getElementById('meds-item-backdrop')?.addEventListener('click', () => closeMedsModal('meds-item-modal'));
    document.getElementById('meds-item-close-btn')?.addEventListener('click', () => closeMedsModal('meds-item-modal'));
    document.getElementById('meds-item-cancel-btn')?.addEventListener('click', () => closeMedsModal('meds-item-modal'));
    document.getElementById('meds-item-save-btn')?.addEventListener('click', saveMedItem);
    document.getElementById('med-form-frequency')?.addEventListener('change', updateFrequencyVisibility);

    // Privacy quick button & Settings modal
    document.getElementById('meds-privacy-btn')?.addEventListener('click', () => {
        medsPrefs.privacyMode = !medsPrefs.privacyMode;
        savePrefs();
    });
    document.getElementById('meds-settings-btn')?.addEventListener('click', () => openMedsModal('meds-settings-modal'));
    document.getElementById('meds-settings-backdrop')?.addEventListener('click', () => closeMedsModal('meds-settings-modal'));
    document.getElementById('meds-settings-close-btn')?.addEventListener('click', () => closeMedsModal('meds-settings-modal'));

    document.getElementById('meds-pref-privacy')?.addEventListener('change', (e) => {
        medsPrefs.privacyMode = e.target.checked;
        savePrefs();
    });
    document.getElementById('meds-pref-large-text')?.addEventListener('change', (e) => {
        medsPrefs.largeText = e.target.checked;
        savePrefs();
    });
    document.getElementById('meds-pref-notify')?.addEventListener('change', async (e) => {
        if (e.target.checked && typeof Notification !== 'undefined' && Notification.permission === 'default') {
            try {
                const perm = await Notification.requestPermission();
                if (perm !== 'granted') {
                    e.target.checked = false;
                    alert('Tarayıcı bildirim izni verilmedi.');
                    return;
                }
            } catch {}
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

    // Vitamin & Mineral quick chips + save
    document.querySelectorAll('.med-nut-chip').forEach(btn => {
        btn.addEventListener('click', () => {
            const nameEl = document.getElementById('med-nut-name');
            const unitEl = document.getElementById('med-nut-unit');
            if (nameEl) nameEl.value = btn.dataset.name || '';
            if (unitEl && btn.dataset.unit) unitEl.value = btn.dataset.unit;
        });
    });
    document.getElementById('med-nut-save-btn')?.addEventListener('click', saveNutrientEntry);

    // Symptom quick chips + save
    document.querySelectorAll('.med-symp-chip').forEach(btn => {
        btn.addEventListener('click', () => {
            const nameEl = document.getElementById('med-symp-name');
            if (nameEl) nameEl.value = btn.dataset.name || '';
        });
    });
    document.getElementById('med-symp-save-btn')?.addEventListener('click', saveSymptomEntry);
}
