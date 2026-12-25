import { db } from "./firebase-config.js";
import { collection, doc, increment, onSnapshot, query, orderBy, serverTimestamp, writeBatch, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { getDailySummaryRef } from "./dashboard.js";
import { openSheet, closeSheet } from "./sheet.js";
import { bindStepper, isToday, logDate, renderWeekBars, startOfWeek, swipeLogRow } from "./daily-ui.js";
import { deleteWithUndo, offerUndo } from "./undo.js";

const DEFAULT_GOAL = 2000;
const RING = 314.159;
const MERGE_MS = 800;       // art arda dokunuşlar tek kayıtta birleşir
// Kayıtlardaki tür adları değişmez, yalnızca ekranda Türkçe görünür
const TYPE_LABELS = { 'Glass of Water': 'Bardak su', 'Water Bottle': 'Şişe su', 'Custom': 'Özel miktar', 'Water': 'Su' };

let currentUid = null;
let dailyGoal = DEFAULT_GOAL;
let waterLogs = [];         // bu haftanın kayıtları
let loaded = false;         // kayıtlar gelmeden toplam hesaplanamaz
let pending = null;         // { amount, type, icon, timer }: henüz yazılmamış dokunuşlar

const $ = (id) => document.getElementById(id);
const amountOf = (log) => Number(log.amount) || 0;
const todayTotal = (exceptId) => waterLogs.filter(l => isToday(l) && l.id !== exceptId).reduce((sum, l) => sum + amountOf(l), 0);

// ---------- Kaydetme ----------
function commitWater(change, total) {
    const batch = writeBatch(db);
    change(batch);
    batch.set(getDailySummaryRef(currentUid), { waterAmount: total }, { merge: true });
    return batch.commit();
}

function saveLog(amount, type, icon) {
    if (!currentUid || amount <= 0) return;
    const ref = doc(collection(db, "users", currentUid, "waterLogs"));
    // Beklenmez: çevrimdışıyken de kayıt sıraya girer ve ekranda hemen görünür
    commitWater(batch => batch.set(ref, { amount, type, icon, createdAt: serverTimestamp() }), loaded ? todayTotal(ref.id) + amount : increment(amount))
        .catch(err => {
            console.error("Su kaydı hatası:", err);
            alert("Su eklenirken bir hata oluştu.");
        });
}

function addWater(amount, type, icon) {
    clearTimeout(pending?.timer);
    const total = (pending?.amount || 0) + amount;
    pending = total >= 500
        ? { amount: total, type: 'Water Bottle', icon: 'water_bottle' }
        : { amount: total, type, icon };
    pending.timer = setTimeout(flushPending, MERGE_MS);
    render();
}

function flushPending() {
    if (!pending) return;
    const { amount, type, icon, timer } = pending;
    clearTimeout(timer);
    pending = null;
    saveLog(amount, type, icon);
    render();
}

function removeLog(log) {
    const summary = getDailySummaryRef(currentUid);
    return deleteWithUndo([doc(db, "users", currentUid, "waterLogs", log.id)], {
        label: 'Su kaydı silindi',
        errorText: 'Kayıt silinemedi. Bağlantını kontrol edip yeniden dene.',
        extra: batch => batch.set(summary, { waterAmount: todayTotal(log.id) }, { merge: true }),
        undoExtra: batch => batch.set(summary, { waterAmount: increment(amountOf(log)) }, { merge: true })
    });
}

// Henüz yazılmamış dokunuş: silmek yalnızca bekleyeni bırakır
function removePending() {
    if (!pending) return;
    const { amount, type, icon, timer } = pending;
    clearTimeout(timer);
    pending = null;
    render();
    offerUndo('Su kaydı silindi', () => saveLog(amount, type, icon));
}

function saveGoal(goal) {
    const batch = writeBatch(db);
    batch.set(doc(db, "users", currentUid, "settings", "water"), { dailyGoal: goal }, { merge: true });
    batch.set(getDailySummaryRef(currentUid), { waterGoal: goal }, { merge: true });
    batch.commit().catch(err => {
        console.error("Su hedefi kaydedilemedi:", err);
        alert("Su hedefi kaydedilemedi.");
    });
}

// ---------- Görünüm ----------
function render() {
    const today = waterLogs.filter(isToday);
    const total = today.reduce((sum, l) => sum + amountOf(l), 0) + (pending?.amount || 0);
    $("water-current-amount").textContent = total;
    $("water-goal-text").textContent = `/ ${dailyGoal} ml`;
    $("water-prog-circle").style.strokeDashoffset = RING * (1 - Math.min(1, total / dailyGoal));

    const rows = [
        ...(pending ? [swipeLogRow({ ...rowOf(pending), sub: 'Kaydediliyor', onDelete: removePending })] : []),
        ...today.map(log => swipeLogRow({
            ...rowOf(log),
            sub: logDate(log).toLocaleTimeString("tr-TR", { hour: '2-digit', minute: '2-digit' }),
            onDelete: () => removeLog(log)
        }))
    ];
    if (rows.length) $("water-history-list").replaceChildren(...rows);
    else $("water-history-list").innerHTML = `<div class="p-4 text-center text-ink-2 text-sm">Bugün henüz su içilmedi.</div>`;

    renderWeekBars($("water-chart-wrapper"), $("water-avg-text"), {
        logs: pending ? [...waterLogs, { amount: pending.amount, createdAt: { toDate: () => new Date() } }] : waterLogs,
        field: 'amount', goal: dailyGoal, unit: 'ml'
    });
}

function rowOf(log) {
    return {
        icon: log.icon || 'local_drink',
        color: log.icon === 'water_bottle' ? 'purple' : 'blue',
        title: TYPE_LABELS[log.type] || log.type || 'Su',
        value: `+${amountOf(log)} ml`
    };
}

// ---------- Oturum ----------
function startWaterListeners(uid) {
    if (!uid) return;
    registerFirestoreListener('water_settings', onSnapshot(doc(db, "users", uid, "settings", "water"), (snap) => {
        dailyGoal = Number(snap.data()?.dailyGoal) || DEFAULT_GOAL;
        render();
    }, err => console.error("Su hedefi alınamadı:", err)));

    const q = query(collection(db, "users", uid, "waterLogs"), where("createdAt", ">=", startOfWeek()), orderBy("createdAt", "desc"));
    registerFirestoreListener('water_logs', onSnapshot(q, (snap) => {
        // 'estimate': çevrimdışıyken sunucu saati bekleyen kayıtlar da bugüne sayılır
        loaded = true;
        waterLogs = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
        render();
    }, err => console.error("Su kayıtları alınamadı:", err)));
}

function stopWaterListeners() {
    unregisterFirestoreListener('water_settings');
    unregisterFirestoreListener('water_logs');
}

document.addEventListener('viewChanged', (e) => {
    if (e.detail.viewId === 'view-water') {
        startWaterListeners(currentUid);
    } else {
        flushPending();
        stopWaterListeners();
    }
});
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPending();
    else if (currentUid && !$('view-water')?.classList.contains('hidden')) startWaterListeners(currentUid);   // gün ya da hafta değişmiş olabilir
});
window.addEventListener('pagehide', flushPending);

export function initWater(uid) {
    currentUid = uid;
    startWaterListeners(uid);

    $("btn-water-250").onclick = () => addWater(250, 'Glass of Water', 'local_drink');
    $("btn-water-500").onclick = () => addWater(500, 'Water Bottle', 'water_bottle');

    const custom = bindStepper({ display: 'water-custom-amount-display', minus: 'water-custom-minus', plus: 'water-custom-plus', step: 50, min: 50, max: 5000 });
    $("btn-water-custom").onclick = () => { custom.set(250); openSheet('water-custom-modal'); };
    $("water-custom-backdrop").onclick = () => closeSheet('water-custom-modal');
    $("water-custom-save").onclick = () => {
        closeSheet('water-custom-modal');
        flushPending();
        saveLog(custom.get(), 'Custom', 'add');
    };

    const goal = bindStepper({ display: 'water-goal-amount-display', minus: 'water-goal-minus', plus: 'water-goal-plus', step: 250, min: 500, max: 5000 });
    $("btn-edit-water-goal").onclick = () => { goal.set(dailyGoal); openSheet('water-goal-modal'); };
    $("water-goal-backdrop").onclick = () => closeSheet('water-goal-modal');
    $("water-goal-save").onclick = () => {
        closeSheet('water-goal-modal');
        saveGoal(goal.get());
    };
}

export function clearWater() {
    clearTimeout(pending?.timer);
    pending = null;
    stopWaterListeners();
    currentUid = null;
    waterLogs = [];
    loaded = false;
    dailyGoal = DEFAULT_GOAL;
}
