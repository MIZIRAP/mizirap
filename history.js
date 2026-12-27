import "./screens/history.js";
import { formatDate, formatLocalDateYMD, parseLocalDate, formatMoney, fromCents, toCents, getFinanceCurrency, oncePerFrame } from "./utils.js";
import { db } from "./firebase-config.js";
import { collection, query, orderBy, onSnapshot, where, doc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";

// Geçmişte gösterilen gün sayısı
const HISTORY_DAYS = 60;
const LISTENERS = ['history_calories', 'history_water', 'history_finance', 'history_goal'];

let currentUid = null;
let raw = { calories: [], water: [], finance: [] };
let calorieGoal = 2000;
let loadErrors = new Set();
let loadedTypes = new Set();

export function initHistory(uid) {
    currentUid = uid;
    renderHistory();
}

// Dört dinleyici art arda cevap verince ekran bir kez çizilir
const scheduleRender = oncePerFrame(() => renderHistory());

function startHistoryListeners(uid) {
    if (!uid) return;
    loadErrors.clear();

    // Diğer ekranlar hiç açılmamış olsa da geçmiş dolu gelsin diye kayıtlar doğrudan dinlenir
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (HISTORY_DAYS - 1));

    const listen = (type, colName, field, from) => {
        const q = query(collection(db, "users", uid, colName), where(field, ">=", from), orderBy(field, "desc"));
        registerFirestoreListener(`history_${type}`, onSnapshot(q, snap => {
            raw[type] = snap.docs.map(d => d.data({ serverTimestamps: 'estimate' }));
            loadedTypes.add(type);
            loadErrors.delete(type);
            scheduleRender();
        }, err => {
            console.error(`Geçmiş yüklenemedi [${colName}]:`, err);
            loadErrors.add(type);
            scheduleRender();
        }));
    };
    listen('calories', 'calorieLogs', 'createdAt', start);
    listen('water', 'waterLogs', 'createdAt', start);
    listen('finance', 'finance_transactions', 'dateStr', formatLocalDateYMD(start));

    registerFirestoreListener('history_goal', onSnapshot(doc(db, "users", uid, "settings", "calories"), snap => {
        calorieGoal = Number(snap.data()?.dailyCalorieGoal) || 2000;
        scheduleRender();
    }, () => {}));
}

const stopHistoryListeners = () => LISTENERS.forEach(unregisterFirestoreListener);

document.addEventListener('viewChanged', (e) => {
    if (e.detail.viewId === 'view-history') startHistoryListeners(currentUid);
    else stopHistoryListeners();
});

export function clearHistory() {
    stopHistoryListeners();
    currentUid = null;
    raw = { calories: [], water: [], finance: [] };
    loadErrors.clear();
    loadedTypes.clear();
    const container = document.getElementById("history-cards-container");
    if (container) container.innerHTML = "";
}

// Kayıtlar yerel güne göre toplanır; anahtar "YYYY-AA-GG"
function groupByDay() {
    const days = {};
    const day = (value) => {
        const date = parseLocalDate(value);
        if (!date) return null;
        const key = formatLocalDateYMD(date);
        return days[key] ||= { calories: 0, water: 0, income: 0, expense: 0 };
    };
    raw.calories.forEach(r => { const d = day(r.createdAt); if (d) d.calories += Number(r.kcal) || 0; });
    raw.water.forEach(r => { const d = day(r.createdAt); if (d) d.water += Number(r.amount) || 0; });
    raw.finance.forEach(r => {
        const d = day(r.dateStr || r.createdAt);
        if (d && (r.type === 'income' || r.type === 'expense')) d[r.type] += toCents(r.amount);
    });
    return days;
}

function dayTitle(key, todayKey, yesterdayKey) {
    const dayMonth = formatDate(key, { day: 'numeric', month: 'long' });
    if (key === todayKey) return `Bugün, ${dayMonth}`;
    if (key === yesterdayKey) return `Dün, ${dayMonth}`;
    return formatDate(key, { day: 'numeric', month: 'long', weekday: 'long' });
}

function renderHistory() {
    const container = document.getElementById("history-cards-container");
    if (!container || !currentUid) return;

    const days = groupByDay();
    const todayKey = formatLocalDateYMD();
    const keys = Object.keys(days).filter(k => k <= todayKey).sort().reverse();
    if (keys.length === 0) {
        if (loadErrors.size > 0) {
            container.innerHTML = `<div class="st-empty"><p class="mzr-text">Geçmiş kayıtları yüklenemedi.</p><button type="button" class="mzr-btn mzr-secondary" data-hist-retry>Yeniden dene</button></div>`;
            container.querySelector('[data-hist-retry]').onclick = () => { stopHistoryListeners(); startHistoryListeners(currentUid); };
            return;
        }
        container.innerHTML = `<div class="text-center text-ink-2 mt-10">Henüz geçmiş kaydı bulunmuyor.</div>`;
        return;
    }

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = formatLocalDateYMD(yesterday);
    const currency = getFinanceCurrency(currentUid);
    const arc = "M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831";

    container.innerHTML = keys.map(key => {
        const d = days[key];
        const net = fromCents(d.income - d.expense);
        const percent = Math.min(100, Math.round((d.calories / calorieGoal) * 100));
        const tone = net > 0 ? 'green' : net < 0 ? 'red' : 'ink-2';
        return `
        <article class="bg-card rounded-[32px] p-5 flex flex-col gap-4" style="box-shadow: var(--raised);">
            <h2 class="text-base font-bold text-ink">${dayTitle(key, todayKey, yesterdayKey)}</h2>
            <div class="grid grid-cols-3 gap-2">
                <div class="flex flex-col items-center gap-1 min-w-0">
                    <div class="relative w-9 h-9 flex items-center justify-center">
                        <svg class="w-full h-full transform -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                            <path d="${arc}" fill="none" stroke="var(--track)" stroke-width="3"></path>
                            <path d="${arc}" fill="none" stroke="var(--amber)" stroke-dasharray="${percent}, 100" stroke-width="3"></path>
                        </svg>
                        <span class="material-symbols-rounded absolute text-lg text-amber" style="font-variation-settings: 'FILL' 1;">restaurant</span>
                    </div>
                    <span class="text-sm text-ink font-semibold">${Math.round(d.calories)} kcal</span>
                </div>
                <div class="flex flex-col items-center gap-1 min-w-0">
                    <div class="w-9 h-9 rounded-full bg-blue-soft text-blue flex items-center justify-center">
                        <span class="material-symbols-rounded text-lg">water_drop</span>
                    </div>
                    <span class="text-sm text-ink font-semibold">${Math.round(d.water)} ml</span>
                </div>
                <div class="flex flex-col items-center gap-1 min-w-0">
                    <div class="w-9 h-9 rounded-full ${net < 0 ? 'bg-red-soft text-red' : 'bg-green-soft text-green'} flex items-center justify-center">
                        <span class="material-symbols-rounded text-lg">account_balance_wallet</span>
                    </div>
                    <span class="text-sm text-${tone} font-semibold truncate max-w-full">${net > 0 ? '+' : ''}${formatMoney(net, currency, 0)}</span>
                </div>
            </div>
        </article>`;
    }).join('');
}
