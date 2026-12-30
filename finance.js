import "./screens/finance.js";
import { db } from "./firebase-config.js";
import {
    formatDate, escapeHtml, foldText, validatePositiveNumber, formatLocalDateYMD, parseLocalDate,
    CURRENCY_SYMBOLS, getFinanceCurrency, formatMoney,
    getPendingSubscriptionOccurrences, getNextSubscriptionDateStr, getUpcomingSubscriptions, resumedGeneratedMonth, settleSave, calcBalance, toCents, fromCents, sumMoney, oncePerFrame, safeIcon
} from "./utils.js";
import { collection, doc, setDoc, getDocs, query, orderBy, limit, serverTimestamp, onSnapshot, where, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { getDailySummaryRef } from "./dashboard.js";
import { openSheet, closeSheet, isSheetOpen, showConfirm, showAlert } from "./sheet.js";
import { BUDGETS, TOTAL_BUDGET, budgetStatus, budgetText, newlyCrossed } from "./budget.js";
import { GOALS, buildGoal, goalStatus } from "./goals.js";
import { cleanInstallments, comingMonths, installmentInfo } from "./installments.js";
import { swipeRow } from "./swipe.js";
import { deleteWithUndo } from "./undo.js";
import { setHtml, emptyNote, heroHtml, kpiHtml, cumulative, renderFlow, renderDonut, categoryParts, barsHtml, rowHtml, previewSlice, monthDelta, moreBtnHtml, miniFlowHtml, miniSegBarHtml, miniProgressHtml, summaryCardHtml, categoryChanges, changesHtml } from "./finance-charts.js";

let currentUid = null;

let financeCategories = [];
let financePaymentMethods = [];
let financeTransactions = [];
// Son işlemler (hızlı liste) ve görüntülenen ayların eksiksiz kayıtları ayrı dinlenir, sonra birleştirilir
let financeRecentTxs = [];
let financeMonthTxs = [];
let financeMonthWindowStart = null;
let financeMonthLoaded = false;
let financeMonthFromServer = false;
let pendingBalanceSync = false;
let financeLoadError = false;
let financeLoaded = false;
let financeSubscriptions = [];
let financeBudgets = [];
let editingBudgetId = null;
let isGeneratingSubscriptions = false;
let subDayManuallyChanged = false;
let pendingDeleteSubId = null;
let editingSubId = null;

const DEFAULT_CATEGORIES = ['Market', 'Yemek', 'Ulaşım', 'Faturalar', 'Eğlence', 'Sağlık', 'Diğer'];
const DEFAULT_PAYMENT_METHODS = ['Nakit', 'Banka Kartı', 'Kredi Kartı'];
let _defaultsSeededCheckDone = false;

const formatFinMoney = (val, showDecimals = true) => formatMoney(val, getFinanceCurrency(currentUid), showDecimals ? 2 : 0);

// ---------- Ay hesabı: tarihler "YYYY-AA-GG" metni olarak karşılaştırılır (saat dilimi kaymaz) ----------
const monthKeyOf = (date) => formatLocalDateYMD(date).slice(0, 7);
const safeDayLabel = (dateStr, withWeekday = false) => {
    const d = parseLocalDate(dateStr);
    if (!d) return String(dateStr || '').trim() || 'Tarih yok';
    return withWeekday
        ? `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}, ${DAY_NAMES[d.getDay()]}`
        : `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
};
const txsInMonth = (date) => {
    const key = monthKeyOf(date);
    const includeUndated = key === monthKeyOf(new Date());
    return financeTransactions.filter(tx => {
        const ds = String(tx.dateStr || '');
        return ds.startsWith(key) || (includeUndated && !parseLocalDate(ds));
    });
};
const newId = (prefix) => `${prefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

// Ana sayfadaki bu ayın bakiyesi: yalnızca ayın verisi geldikten sonra doğrudan toplu yazımda güncellenir
function writeMonthBalance(batch, { without = [], add = [] } = {}) {
    if (!financeMonthFromServer) pendingBalanceSync = true;
    if (!financeMonthLoaded) return false;
    const key = monthKeyOf(new Date());
    const skip = new Set([...without, ...add.map(tx => tx.id)]);
    const txs = txsInMonth(new Date()).filter(tx => !skip.has(tx.id))
        .concat(add.filter(tx => String(tx.dateStr || '').startsWith(key)));
    batch.set(getDailySummaryRef(currentUid), { monthlyBalance: calcBalance(txs) }, { merge: true });
    return financeMonthFromServer;
}

const refreshBalanceQuietly = (uid) => refreshMonthlyBalance(uid).catch(err => console.error("Bakiye güncellenemedi:", err));

function removeTx(id) {
    const uid = currentUid;
    let wroteBalance = false;
    return deleteWithUndo([doc(db, "users", uid, "finance_transactions", id)], {
        label: 'İşlem silindi',
        errorText: 'İşlem silinemedi. Bağlantını kontrol edip yeniden dene.',
        extra: batch => { wroteBalance = writeMonthBalance(batch, { without: [id] }); },
        onUndo: () => refreshBalanceQuietly(uid)
    }).then((ok) => {
        if (ok && !wroteBalance) refreshBalanceQuietly(uid);
        return ok;
    });
}

// Ekran açık değilken (asistan, otomatik sabit gider) bakiyeyi kayıtlardan yeniden hesaplar
export async function refreshMonthlyBalance(uid) {
    const now = new Date();
    const snap = await getDocs(query(
        collection(db, "users", uid, "finance_transactions"),
        where("dateStr", ">=", formatLocalDateYMD(new Date(now.getFullYear(), now.getMonth(), 1))),
        where("dateStr", "<=", formatLocalDateYMD(new Date(now.getFullYear(), now.getMonth() + 1, 0)))
    ));
    const monthlyBalance = calcBalance(snap.docs.map(d => d.data()));
    await setDoc(getDailySummaryRef(uid), { monthlyBalance }, { merge: true });
    return monthlyBalance;
}

function setActiveCurrency(code) {
    if (!CURRENCY_SYMBOLS[code]) return;
    try {
        if (currentUid) localStorage.setItem(`miz_fin_currency_${currentUid}`, code);
        localStorage.setItem('miz_fin_currency', code);
    } catch {}
    syncCurrencyUI();
    renderTransactions();
    renderUpcomingSubscriptions();
    renderFinanceDetail();
}

function syncCurrencyUI() {
    const current = getFinanceCurrency(currentUid);
    const lbl = document.getElementById('tx-amount-currency-label');
    if (lbl) lbl.textContent = `Tutar (${CURRENCY_SYMBOLS[current]})`;
    document.querySelectorAll('#settings-currency-selector .fin-currency-btn').forEach(btn => {
        const isSel = btn.getAttribute('data-currency') === current;
        btn.classList.toggle('is-on', isSel);
    });
}

async function ensureDefaultFinanceOptions(uid, force = false) {
    if (!uid) return;
    const seedKey = `miz_fin_defaults_seeded_${uid}`;
    if (!force) {
        if (_defaultsSeededCheckDone) return;
        _defaultsSeededCheckDone = true;
        try {
            if (localStorage.getItem(seedKey) === '1') return;
        } catch {}
    }
    try {
        const [catSnap, pmSnap] = await Promise.all([
            getDocs(collection(db, 'users', uid, 'finance_categories')),
            getDocs(collection(db, 'users', uid, 'finance_payment_methods'))
        ]);
        const existingCats = new Set(catSnap.docs.map(d => foldText(d.data().name)));
        const existingPms = new Set(pmSnap.docs.map(d => foldText(d.data().name)));
        const batch = writeBatch(db);
        let ops = 0;

        if (force || catSnap.empty) {
            DEFAULT_CATEGORIES.forEach((name, idx) => {
                if (!existingCats.has(foldText(name))) {
                    const id = `cat_def_${idx + 1}_${Date.now()}`;
                    batch.set(doc(db, 'users', uid, 'finance_categories', id), {
                        name,
                        icon: 'category',
                        createdAt: serverTimestamp()
                    });
                    ops++;
                }
            });
        }
        if (force || pmSnap.empty) {
            DEFAULT_PAYMENT_METHODS.forEach((name, idx) => {
                if (!existingPms.has(foldText(name))) {
                    const id = `pm_def_${idx + 1}_${Date.now()}`;
                    batch.set(doc(db, 'users', uid, 'finance_payment_methods', id), {
                        name,
                        type: name === 'Nakit' ? 'Nakit' : 'Kart',
                        icon: 'credit_card',
                        createdAt: serverTimestamp()
                    });
                    ops++;
                }
            });
        }
        if (ops > 0) await batch.commit();
        try { localStorage.setItem(seedKey, '1'); } catch {}
    } catch (err) {
        console.warn('Default finance options seed skipped:', err);
    }
}

let txFilterType = 'all';
let txFilterCategory = 'all';
let txFilterSearch = '';
let _financeUpgradeEventsBound = false;

let currentEditFinanceTxId = null;
let currentTxType = 'expense';
let isNewFinanceTx = false;


document.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn) return;
    const action = actionBtn.getAttribute('data-action');
    if (action === 'openAddTransactionModal') openTxModal();
    else if (action === 'closeAddTransactionModal') closeSheet('finance-add-tx-modal');
    else if (action === 'openFinanceSettingsModal') openSheet('finance-settings-modal');
    else if (action === 'closeFinanceSettingsModal') closeSheet('finance-settings-modal');
    else if (action === 'resetFinanceData') resetFinanceData();
});

export function initFinance(uid) {
    currentUid = uid;
    syncCurrencyUI();

    ensureDefaultFinanceOptions(uid, false);
    processActiveSubscriptions(uid);

    setupFinanceModals();
    setupFinanceUpgradeEvents();
}

const detailVisible = () => !document.getElementById('view-finance-detail')?.classList.contains('hidden');

// Beş dinleyici art arda cevap verince ekran bir kez çizilir; Aylık Analiz yalnızca açıkken
const scheduleRender = oncePerFrame(() => {
    if (!currentUid) return;
    renderTransactions();
    renderTxModalOptions();
    renderFinanceSettings();
    if (detailVisible()) renderFinanceDetail();
});

let listening = false;

// Finans ile Aylık Analiz arasında geçerken dinleyiciler açık kalır, kayıtlar yeniden okunmaz
function startFinanceListeners(uid) {
    if (!uid || listening) return;
    listening = true;
    financeLoadError = false;

    const onTxErr = (err) => {
        console.error('Finans verileri yüklenemedi:', err);
        if (!financeLoaded) {
            financeLoadError = true;
            scheduleRender();
        }
    };

    // 1. Load Categories
    const categoriesRef = collection(db, "users", uid, "finance_categories");
    registerFirestoreListener('fin_cat', onSnapshot(categoriesRef, (snap) => {
        financeCategories = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        scheduleRender();
    }, (err) => console.error('Kategoriler yüklenemedi:', err)));

    // 2. Load Payment Methods
    const paymentMethodsRef = collection(db, "users", uid, "finance_payment_methods");
    registerFirestoreListener('fin_pm', onSnapshot(paymentMethodsRef, (snap) => {
        financePaymentMethods = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        scheduleRender();
    }, (err) => console.error('Ödeme yöntemleri yüklenemedi:', err)));

    // 3. Load Transactions
    const txRef = collection(db, "users", uid, "finance_transactions");
    const q = query(txRef, orderBy("dateStr", "desc"), limit(100));

    registerFirestoreListener('fin_tx', onSnapshot(q, (snap) => {
        financeRecentTxs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        financeLoaded = true;
        financeLoadError = false;
        applyFinanceTransactions();
    }, onTxErr));
    listenFinanceMonths(uid, true);

    // 4. Load Monthly Subscriptions
    const subsRef = collection(db, "users", uid, "finance_subscriptions");
    registerFirestoreListener('fin_subs', onSnapshot(subsRef, (snap) => {
        financeSubscriptions = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderSubscriptions();
        renderUpcomingSubscriptions();
        scheduleRender();
    }, (err) => console.error('Sabit giderler yüklenemedi:', err)));

    // 5. Aylık bütçe sınırları
    registerFirestoreListener('fin_budgets', onSnapshot(collection(db, "users", uid, BUDGETS), (snap) => {
        financeBudgets = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        scheduleRender();
    }, (err) => console.error('Bütçeler yüklenemedi:', err)));

    // 6. Birikim hedefleri
    registerFirestoreListener('fin_goals', onSnapshot(collection(db, "users", uid, GOALS), (snap) => {
        financeGoals = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        scheduleRender();
    }, (err) => console.error('Hedefler yüklenemedi:', err)));
}

// ---------- Aylık bütçe ----------
function renderBudgets(monthTxs, fmt, daysLeft = 0) {
    const el = document.getElementById('fd-budgets');
    const list = budgetStatus(financeBudgets, monthTxs, financeCategories);
    const { shown, total, more } = previewSlice(list, expandedLists.budgets);
    setHtml(el, shown.length ? shown.map(b => `
        <button type="button" class="fin-bar is-${b.state}" data-budget="${escapeHtml(b.id)}" aria-label="${escapeHtml(b.name)} bütçesini düzenle">
            <span>${escapeHtml(b.name)}</span><small>%${b.pct}</small><b>${escapeHtml(fmt(b.spent))}</b>
            <div><i style="width:${Math.min(100, Math.max(b.pct, 1.5))}%"></i></div>
            <em>${b.state === 'over' ? `Sınır ${escapeHtml(fmt(b.limit))}, ${escapeHtml(fmt(b.spent - b.limit))} aşıldı` : `Sınır ${escapeHtml(fmt(b.limit))}, ${escapeHtml(fmt(b.limit - b.spent))} kaldı${daysLeft > 1 && b.limit > b.spent ? `, günde ${escapeHtml(fmt((b.limit - b.spent) / daysLeft))}` : ''}`}</em>
        </button>`).join('') + (more ? moreBtnHtml('budgets', total) : '') : emptyNote('Bütçe yok. Artı düğmesiyle ya da asistana yazarak ekleyebilirsin.'));
    return list;
}

function openBudget(id = null) {
    editingBudgetId = id;
    const used = new Set(financeBudgets.map(b => b.id));
    const options = [{ id: TOTAL_BUDGET, name: 'Toplam gider' }, ...financeCategories].filter(c => id ? c.id === id : !used.has(c.id));
    if (!options.length) return void showAlert('Bütün harcama türlerinin bütçesi var. Değiştirmek için listeden birine dokun.');
    const select = document.getElementById('budget-category');
    select.innerHTML = options.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name || '')}</option>`).join('');
    select.disabled = Boolean(id);
    document.getElementById('budget-limit').value = id ? financeBudgets.find(b => b.id === id)?.limit ?? '' : '';
    document.getElementById('budget-delete').classList.toggle('hidden', !id);
    openSheet('finance-budget-modal');
}

// ---------- Gelecek aylar ve birikim hedefleri ----------
let financeGoals = [];
let editingGoalId = null;
function renderComing(fmt) {
    const box = document.getElementById('fd-coming'), months = comingMonths(financeSubscriptions, 6), top = Math.max(0, ...months.map(m => m.total));
    if (!(top > 0)) {
        setHtml(box, emptyNote('Önümüzdeki 6 ayda planlı sabit gider veya taksit yok.'));
        return months;
    }
    const { shown, total, more } = previewSlice(months, expandedLists.coming, 6);
    setHtml(box, shown.map(m => `
        <div class="fin-bar"><span>${MONTH_NAMES[Number(m.key.slice(5)) - 1]}</span><small>${[m.installment && `${m.installment} taksit`, m.fixed && `${m.fixed} sabit`].filter(Boolean).join(', ')}</small><b>${escapeHtml(fmt(m.total))}</b><div><i style="width:${Math.max(m.total ? 1.5 : 0, m.total / top * 100)}%"></i></div></div>`).join('')
        + (more ? moreBtnHtml('coming', total) : ''));
    return months;
}

function renderGoals(fmt) {
    const list = financeGoals.map(g => ({ g, s: goalStatus(g, fmt) })).sort((a, b) => a.s.pct === 100 ? 1 : b.s.pct === 100 ? -1 : b.s.pct - a.s.pct);
    const { shown, total, more } = previewSlice(list, expandedLists.goals);
    setHtml(document.getElementById('fd-goals'), shown.length ? shown.map(({ g, s }) => `
        <button type="button" class="fin-bar is-goal" data-goal="${escapeHtml(g.id)}" aria-label="${escapeHtml(g.name)} hedefini düzenle">
            <span>${escapeHtml(g.name)}</span><small>%${s.pct}</small><b>${escapeHtml(fmt(g.saved))}</b>
            <div><i style="width:${Math.max(s.pct, 1.5)}%"></i></div><em>${escapeHtml(s.text)}</em>
        </button>`).join('') + (more ? moreBtnHtml('goals', total) : '') : emptyNote('Hedef yok. Artı düğmesiyle ekle, biriktirdikçe buraya yaz.'));
    return list;
}

function openGoal(id = null) {
    const goal = financeGoals.find(g => g.id === id), $ = (x) => document.getElementById(x);
    editingGoalId = goal ? id : null;
    $('finance-goal-title').textContent = goal ? 'Hedefi Düzenle' : 'Yeni Hedef';
    $('goal-name').value = goal?.name || '';
    $('goal-target').value = goal?.target ?? '';
    $('goal-saved').value = goal?.saved || '';
    $('goal-date').value = goal?.dateStr || '';
    $('goal-add').value = '';
    $('goal-add-row').classList.toggle('hidden', !goal);
    $('goal-delete').classList.toggle('hidden', !goal);
    openSheet('finance-goal-modal');
}

function setupGoalEvents() {
    const $ = (x) => document.getElementById(x), close = () => closeSheet('finance-goal-modal');
    document.querySelector('#finance-goal-modal .mzr-scrim').addEventListener('click', close);
    $('fd-goal-add').addEventListener('click', () => openGoal());
    $('fd-goals').addEventListener('click', (e) => { const id = e.target.closest('[data-goal]')?.dataset.goal; if (id) openGoal(id); });
    $('goal-save').addEventListener('click', async () => {
        let data;
        try {
            data = buildGoal({ name: $('goal-name').value, target: $('goal-target').value, saved: sumMoney([$('goal-saved').value, $('goal-add').value]), dateStr: $('goal-date').value });
        } catch (err) { return void alert(err.message); }
        const btn = $('goal-save');
        btn.disabled = true;
        try {
            const ref = editingGoalId ? doc(db, "users", currentUid, GOALS, editingGoalId) : doc(collection(db, "users", currentUid, GOALS));
            await settleSave(setDoc(ref, { ...data, ...(editingGoalId ? {} : { createdAt: serverTimestamp() }), updatedAt: serverTimestamp() }, { merge: true }));
            close();
        } catch (err) {
            console.error("Hedef kaydedilemedi:", err);
            alert('Hedef kaydedilemedi.');
        } finally {
            btn.disabled = false;
        }
    });
    $('goal-delete').addEventListener('click', () => {
        if (!editingGoalId) return;
        close();
        deleteWithUndo([doc(db, "users", currentUid, GOALS, editingGoalId)], { label: 'Hedef silindi', errorText: 'Hedef silinirken bir hata oluştu.' });
    });
    ['tx-installments', 'tx-amount'].forEach(id => $(id)?.addEventListener('input', paintInstallmentHint));
}

function setupBudgetEvents() {
    setupGoalEvents();
    const close = () => closeSheet('finance-budget-modal');
    document.querySelector('#finance-budget-modal .mzr-scrim').addEventListener('click', close);
    document.getElementById('fd-budget-add').addEventListener('click', () => openBudget());
    document.getElementById('fd-budgets').addEventListener('click', (e) => {
        const id = e.target.closest('[data-budget]')?.dataset.budget;
        if (id) openBudget(id);
    });
    document.getElementById('budget-save').addEventListener('click', async () => {
        const limit = parseFloat(document.getElementById('budget-limit').value);
        if (!validatePositiveNumber(limit) || limit > 999999999) return void alert('Lütfen geçerli bir sınır gir.');
        try {
            await settleSave(setDoc(doc(db, "users", currentUid, BUDGETS, document.getElementById('budget-category').value), { limit, updatedAt: serverTimestamp() }));
            close();
        } catch (err) {
            console.error("Bütçe kaydedilemedi:", err);
            alert('Bütçe kaydedilemedi.');
        }
    });
    document.getElementById('budget-delete').addEventListener('click', () => {
        if (!editingBudgetId) return;
        close();
        deleteWithUndo([doc(db, "users", currentUid, BUDGETS, editingBudgetId)], { label: 'Bütçe silindi', errorText: 'Bütçe silinirken bir hata oluştu.' });
    });
}

function applyFinanceTransactions() {
    const byId = new Map();
    [...financeRecentTxs, ...financeMonthTxs].forEach(tx => byId.set(tx.id, tx));
    financeTransactions = [...byId.values()].sort((a, b) => {
        const byDate = String(b.dateStr || '').localeCompare(String(a.dateStr || ''));
        if (byDate !== 0) return byDate;
        return a.id < b.id ? 1 : -1; // Firestore'un azalan sıralamasıyla aynı
    });
    scheduleRender();
}

// Seçili aylar + bir önceki ay + içinde bulunulan ay için 100 kayıt sınırı olmadan dinler
function listenFinanceMonths(uid, force = false) {
    if (!uid) return;
    const earliest = [new Date(), currentMainFinanceMonth, currentDetailDate]
        .map(d => new Date(d.getFullYear(), d.getMonth() - 1, 1))
        .reduce((min, d) => (d < min ? d : min));
    const startStr = formatLocalDateYMD(earliest);
    if (!force && financeMonthWindowStart && startStr >= financeMonthWindowStart) return;
    financeMonthWindowStart = startStr;
    financeMonthLoaded = false;
    financeMonthFromServer = false;

    const q = query(
        collection(db, "users", uid, "finance_transactions"),
        where("dateStr", ">=", startStr),
        orderBy("dateStr", "desc")
    );
    registerFirestoreListener('fin_tx_months', onSnapshot(q, (snap) => {
        financeMonthTxs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        financeLoaded = true;
        financeLoadError = false;
        financeMonthLoaded = true;
        const fromServer = !snap.metadata?.fromCache;
        if (fromServer) financeMonthFromServer = true;
        applyFinanceTransactions();
        if (fromServer && pendingBalanceSync && currentUid === uid) {
            pendingBalanceSync = false;
            const monthlyBalance = calcBalance(txsInMonth(new Date()));
            setDoc(getDailySummaryRef(uid), { monthlyBalance }, { merge: true }).catch(err => {
                pendingBalanceSync = true;
                console.error("Bakiye eşitlenemedi:", err);
            });
        }
    }, (err) => {
        console.error('Aylık işlemler yüklenemedi:', err);
        if (!financeLoaded) {
            financeLoadError = true;
            scheduleRender();
        }
    }));
}

window.addEventListener('online', () => {
    if (pendingBalanceSync && currentUid) {
        const uid = currentUid;
        refreshMonthlyBalance(uid).then(() => { pendingBalanceSync = false; }).catch(() => {});
    }
});

function stopFinanceListeners() {
    listening = false;
    financeMonthLoaded = false;
    financeMonthFromServer = false;
    unregisterFirestoreListener('fin_tx_months');
    financeMonthWindowStart = null;
    unregisterFirestoreListener('fin_cat');
    unregisterFirestoreListener('fin_pm');
    unregisterFirestoreListener('fin_tx');
    unregisterFirestoreListener('fin_subs');
    unregisterFirestoreListener('fin_budgets');
    unregisterFirestoreListener('fin_goals');
}

document.addEventListener('visibilitychange', () => {
    // Sabit giderler günlüktür; uygulamaya her dönüşte değil, gün değişince yeniden bakılır
    if (document.visibilityState === 'visible' && currentUid && _subsCheckedDay !== formatLocalDateYMD()) {
        processActiveSubscriptions(currentUid);
    }
});

document.addEventListener('viewChanged', (e) => {
    if (e.detail.viewId === 'view-finance' || e.detail.viewId === 'view-finance-detail') {
        startFinanceListeners(currentUid);
        if (e.detail.viewId === 'view-finance') {
            renderMonthCarousel();
            requestAnimationFrame(() => scrollToSelectedFinanceMonth(false));
        }
        if (e.detail.viewId === 'view-finance-detail') {
            renderSubscriptions();
            renderFinanceDetail();
        }
    } else {
        stopFinanceListeners();
    }
});

/** Aramadan gelinen işlem; türler ve yöntemler gelmeden form eksik açılmasın diye beklenir */
export function openItem(id, tx) {
    if (!financeCategories.length || !financePaymentMethods.length || !financeRecentTxs.length) return false;
    openTxModal({ tx: financeTransactions.find(t => t.id === id) || { ...tx, id } });
}

export function clearFinance() {
    stopFinanceListeners();
    financeLoaded = false;
    financeLoadError = false;
    pendingBalanceSync = false;
    currentUid = null;
    _subsCheckedDay = null;
    financeCategories = [];
    financePaymentMethods = [];
    financeTransactions = [];
    financeRecentTxs = [];
    financeMonthTxs = [];
    financeSubscriptions = [];
    financeBudgets = [];
    financeGoals = [];
    _defaultsSeededCheckDone = false;

    const subsList = document.getElementById("finance-subscriptions-list");
    if (subsList) subsList.innerHTML = "";

    const list = document.getElementById("finance-recent-transactions");
    if(list) list.innerHTML = "";
    const balance = document.getElementById("finance-total-balance");
    if(balance) balance.textContent = formatFinMoney(0);

    // Reset the carousel so it re-initializes for the next session
    const carousel = document.getElementById("finance-month-carousel");
    if(carousel) {
        carousel.removeAttribute("data-initialized");
        carousel.innerHTML = "";
    }
    if(financeCarouselObserver) {
        financeCarouselObserver.disconnect();
        financeCarouselObserver = null;
    }
    currentMainFinanceMonth = new Date();
    currentDetailDate = new Date();
    openPanelKey = null;
    savedDetailScroll = 0;
    expandedLists = {};
    editingSubId = null;
    pendingDeleteSubId = null;
}

let _financeModalsBound = false;
function setupFinanceModals() {
    // Çıkış yapıp yeniden girince düğmeler ikinci kez bağlanmasın
    if (_financeModalsBound) return;
    _financeModalsBound = true;

    setupBudgetEvents();

    // TX Amount Plus/Minus Buttons
    const amtMinus = document.getElementById('tx-amount-minus');
    const amtPlus = document.getElementById('tx-amount-plus');
    const amtInput = document.getElementById('tx-amount');

    if (amtMinus && amtPlus && amtInput) {
        amtMinus.addEventListener('click', () => {
            let val = parseFloat(amtInput.value) || 0;
            if (val >= 10) val -= 10;
            else if (val > 0) val = 0;
            amtInput.value = val;
        });
        amtPlus.addEventListener('click', () => {
            let val = parseFloat(amtInput.value) || 0;
            val += 10;
            amtInput.value = val;
        });
    }

    // Save Transaction
    const saveTxBtn = document.getElementById('finance-save-tx-btn');
    if(saveTxBtn) {
        saveTxBtn.addEventListener('click', saveTransaction);
    }

    // Subscription Toggle & Day Selector (1-31)
    const subDaySelect = document.getElementById('tx-subscription-day');
    if (subDaySelect && subDaySelect.options.length === 0) {
        for (let d = 1; d <= 31; d++) {
            const opt = document.createElement('option');
            opt.value = String(d);
            opt.textContent = `${d}. gün`;
            subDaySelect.appendChild(opt);
        }
        subDaySelect.value = String(new Date().getDate());
        subDaySelect.addEventListener('change', () => {
            subDayManuallyChanged = true;
            updateSubscriptionToggleVisibility();
        });
    }
    const subCheckEl = document.getElementById('tx-is-subscription');
    if (subCheckEl) {
        subCheckEl.addEventListener('change', updateSubscriptionToggleVisibility);
    }
    document.querySelectorAll('input[name="tx-type"]').forEach(r => {
        r.addEventListener('change', updateSubscriptionToggleVisibility);
    });
    const txDateInput = document.getElementById('tx-date');
    if (txDateInput) {
        txDateInput.addEventListener('change', () => {
            syncSubscriptionDayFromDate(false);
            updateSubscriptionToggleVisibility();
        });
    }

    // 2-Option Subscription Delete Modal buttons
    const delSubBackdrop = document.getElementById('finance-sub-delete-backdrop');
    const delSubCancel = document.getElementById('finance-sub-del-cancel-btn');
    const delSubOnly = document.getElementById('finance-sub-del-only-btn');
    const delSubAll = document.getElementById('finance-sub-del-all-btn');
    if (delSubBackdrop) delSubBackdrop.addEventListener('click', () => closeSheet('finance-sub-delete-modal'));
    if (delSubCancel) delSubCancel.addEventListener('click', () => closeSheet('finance-sub-delete-modal'));
    if (delSubOnly) delSubOnly.addEventListener('click', () => executeDeleteSubscription(false));
    if (delSubAll) delSubAll.addEventListener('click', () => executeDeleteSubscription(true));
}

function syncSubscriptionDayFromDate(force = false) {
    if (!force && subDayManuallyChanged) return;
    const subDaySelect = document.getElementById('tx-subscription-day');
    const dateEl = document.getElementById('tx-date');
    if (!subDaySelect) return;
    let day = new Date().getDate();
    if (dateEl && dateEl.value) {
        const parsed = parseInt(dateEl.value.split('-')[2], 10);
        if (!isNaN(parsed) && parsed >= 1 && parsed <= 31) day = parsed;
    }
    subDaySelect.value = String(day);
}

function paintInstallmentHint() {
    const el = document.getElementById('tx-installment-hint');
    if (!el) return;
    const n = Number(document.getElementById('tx-installments').value) || 0, amount = parseFloat(document.getElementById('tx-amount')?.value) || 0;
    el.textContent = n >= 2 && amount > 0 ? `Toplam ${formatFinMoney(fromCents(toCents(amount) * n), false)}` : 'Boş bırakırsan her ay sürer';
}

function updateSubscriptionToggleVisibility() {
    const row = document.getElementById('tx-subscription-row');
    const dayRow = document.getElementById('tx-subscription-day-row');
    const daySelect = document.getElementById('tx-subscription-day');
    const check = document.getElementById('tx-is-subscription');
    const hint = document.getElementById('tx-subscription-hint');
    const typeEl = document.querySelector('input[name="tx-type"]:checked');
    if (!row) return;

    const isExpense = !typeEl || typeEl.value === 'expense';
    currentTxType = isExpense ? 'expense' : 'income';

    // Gelir seçiliyken Harcama Türü ve Ödeme Yöntemi gizlenir, Hızlı Gelir Kaynağı görünür
    const catRow = document.getElementById('tx-category-row');
    const pmRow = document.getElementById('tx-payment-row');
    const incQuickRow = document.getElementById('tx-income-quick-row');
    const titleInput = document.getElementById('tx-title');

    if (catRow) {
        catRow.classList.toggle('hidden', !isExpense);
        catRow.classList.toggle('flex', isExpense);
    }
    if (pmRow) {
        pmRow.classList.toggle('hidden', !isExpense);
        pmRow.classList.toggle('flex', isExpense);
    }
    if (incQuickRow) {
        incQuickRow.classList.toggle('hidden', isExpense);
        incQuickRow.classList.toggle('flex', !isExpense);
    }
    if (titleInput) {
        titleInput.placeholder = isExpense ? 'Örn: Market, Kahve' : 'Örn: Maaş, Ek Gelir, Freelance';
    }

    if ((isNewFinanceTx || editingSubId) && isExpense) {
        row.classList.remove('hidden');
        row.classList.add('flex');
    } else {
        row.classList.add('hidden');
        row.classList.remove('flex');
        if (check) check.checked = false;
    }

    const isChecked = Boolean((isNewFinanceTx || editingSubId) && isExpense && check && check.checked === true);

    if (dayRow) {
        if (isChecked) {
            dayRow.classList.remove('hidden');
            dayRow.classList.add('flex');
        } else {
            dayRow.classList.add('hidden');
            dayRow.classList.remove('flex');
        }
    }

    const partRow = document.getElementById('tx-installment-row');
    partRow?.classList.toggle('hidden', !isChecked);
    partRow?.classList.toggle('flex', isChecked);
    paintInstallmentHint();

    if (hint) {
        if (isChecked) {
            const chosenDay = daySelect && daySelect.value ? parseInt(daySelect.value, 10) : new Date().getDate();
            hint.textContent = `Her ayın ${chosenDay}. günü`;
        } else {
            hint.textContent = 'Kapalı';
        }
    }
}


let currentMainFinanceMonth = new Date();

let financeMonthScrollTimeout = null;
let financeCarouselObserver = null;
let isProgrammaticMonthScroll = false;
let programmaticScrollResetTimeout = null;

function scrollToSelectedFinanceMonth(smooth = false) {
    const carousel = document.getElementById("finance-month-carousel");
    if (!carousel || carousel.clientWidth === 0) return;

    const target = carousel.querySelector(
        `.month-snap-item[data-year="${currentMainFinanceMonth.getFullYear()}"][data-month="${currentMainFinanceMonth.getMonth()}"]`
    );
    if (!target) return;

    const targetLeft = Math.max(0, target.offsetLeft - (carousel.clientWidth - target.offsetWidth) / 2);

    isProgrammaticMonthScroll = true;
    clearTimeout(financeMonthScrollTimeout);
    clearTimeout(programmaticScrollResetTimeout);

    if (smooth) {
        carousel.scrollTo({ left: targetLeft, behavior: 'smooth' });
        programmaticScrollResetTimeout = setTimeout(() => { isProgrammaticMonthScroll = false; }, 450);
    } else {
        const prevBehavior = carousel.style.scrollBehavior;
        carousel.style.scrollBehavior = 'auto';
        carousel.scrollLeft = targetLeft;
        requestAnimationFrame(() => {
            carousel.style.scrollBehavior = prevBehavior || 'smooth';
        });
        programmaticScrollResetTimeout = setTimeout(() => { isProgrammaticMonthScroll = false; }, 150);
    }
}

function renderMonthCarousel() {
    const carousel = document.getElementById("finance-month-carousel");
    if (!carousel) return;

    // Only generate HTML if not initialized
    if (!carousel.hasAttribute("data-initialized")) {
        carousel.setAttribute("data-initialized", "true");

        const today = new Date();
        const currentYear = today.getFullYear();
        const startYear = currentYear - 1;
        const endYear = currentYear + 1;

        let html = '<div class="shrink-0" style="width: calc(50% - 60px);"></div>';

        for (let y = startYear; y <= endYear; y++) {
            for (let m = 0; m < 12; m++) {
                // Change min-w-full to min-w-[120px] to allow swiping to see parts of adjacent months
                html += `
                <div class="min-w-[120px] shrink-0 flex justify-center items-center py-3 snap-center month-snap-item cursor-pointer" data-year="${y}" data-month="${m}">
                    <button class="month-btn whitespace-nowrap px-6 py-2 rounded-full bg-page text-xs font-bold text-ink-2 transition-all" style="box-shadow: var(--raised);">
                        ${MONTH_NAMES[m]}${y !== currentYear ? ' ' + y : ''}
                    </button>
                </div>
                `;
            }
        }
        html += '<div class="shrink-0" style="width: calc(50% - 60px);"></div>';

        carousel.innerHTML = html;

        // Click to select and scroll
        const items = carousel.querySelectorAll('.month-snap-item');
        items.forEach(item => {
            item.addEventListener('click', () => {
                const year = parseInt(item.getAttribute("data-year"));
                const month = parseInt(item.getAttribute("data-month"));
                if (currentMainFinanceMonth.getFullYear() !== year || currentMainFinanceMonth.getMonth() !== month) {
                    currentMainFinanceMonth.setFullYear(year, month, 1);
                    listenFinanceMonths(currentUid);
                    updateMonthStyles();
                    renderTransactions(true);
                }
                scrollToSelectedFinanceMonth(true);
            });
        });

        // Scroll listener to detect active center item
        carousel.addEventListener('scroll', () => {
            if (isProgrammaticMonthScroll) return;
            clearTimeout(financeMonthScrollTimeout);
            financeMonthScrollTimeout = setTimeout(() => {
                if (isProgrammaticMonthScroll) return;
                const carouselCenter = carousel.getBoundingClientRect().left + carousel.clientWidth / 2;
                let closestItem = null;
                let minDistance = Infinity;

                const currentItems = carousel.querySelectorAll('.month-snap-item');
                currentItems.forEach(item => {
                    const rect = item.getBoundingClientRect();
                    const itemCenter = rect.left + rect.width / 2;
                    const distance = Math.abs(carouselCenter - itemCenter);
                    if (distance < minDistance) {
                        minDistance = distance;
                        closestItem = item;
                    }
                });

                if (closestItem) {
                    const year = parseInt(closestItem.getAttribute("data-year"));
                    const month = parseInt(closestItem.getAttribute("data-month"));

                    if (currentMainFinanceMonth.getFullYear() !== year || currentMainFinanceMonth.getMonth() !== month) {
                        currentMainFinanceMonth.setFullYear(year, month, 1);
                        listenFinanceMonths(currentUid);
                        updateMonthStyles();
                        renderTransactions(true); // Re-render transactions on month change
                    }
                }
            }, 100);
        });

        // Ensure it scrolls to current month when it becomes visible
        if (!financeCarouselObserver) {
            financeCarouselObserver = new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        scrollToSelectedFinanceMonth(false);
                    }
                });
            }, { threshold: 0.1 });
            financeCarouselObserver.observe(carousel);
        }

        requestAnimationFrame(() => scrollToSelectedFinanceMonth(false));
    }

    updateMonthStyles();
}

function updateMonthStyles() {
    const carousel = document.getElementById("finance-month-carousel");
    if (!carousel) return;

    const items = carousel.querySelectorAll('.month-snap-item');
    const targetY = currentMainFinanceMonth.getFullYear();
    const targetM = currentMainFinanceMonth.getMonth();

    items.forEach(item => {
        const btn = item.querySelector('.month-btn');
        const selected = Number(item.dataset.year) === targetY && Number(item.dataset.month) === targetM;
        btn.classList.toggle('text-blue', selected);
        btn.classList.toggle('text-ink-2', !selected);
        btn.style.boxShadow = selected ? "var(--inset)" : "var(--raised)";
    });
}

function renderTransactions(isFromScroll = false) {
    if (!isFromScroll) renderMonthCarousel();

    const list = document.getElementById("finance-recent-transactions");
    const balanceEl = document.getElementById("finance-total-balance");
    const trendEl = document.getElementById("finance-monthly-trend");
    const ringEl = document.getElementById("finance-balance-ring");

    if(!list) return;

    const monthTxs = txsInMonth(currentMainFinanceMonth);
    const isThisMonth = monthKeyOf(currentMainFinanceMonth) === monthKeyOf(new Date());
    const periodLabel = isThisMonth ? 'Bu Ay' : MONTH_NAMES[currentMainFinanceMonth.getMonth()];

    let currentMonthBalanceCents = 0;
    let currentMonthIncomeCents = 0;
    let currentMonthExpenseCents = 0;

    monthTxs.forEach(tx => {
        const val = toCents(tx.amount);
        const change = tx.type === 'income' ? val : -val;
        currentMonthBalanceCents += change;

        if (tx.type === 'expense') currentMonthExpenseCents += val;
        else currentMonthIncomeCents += val;
    });
    const currentMonthBalance = fromCents(currentMonthBalanceCents);
    const currentMonthIncome = fromCents(currentMonthIncomeCents);
    const currentMonthExpense = fromCents(currentMonthExpenseCents);

    if(balanceEl) {
        balanceEl.textContent = formatFinMoney(currentMonthBalance);
    }

    if(trendEl) {
        const tone = currentMonthBalance > 0 ? 'green' : currentMonthBalance < 0 ? 'red' : null;
        trendEl.textContent = !tone ? 'Değişim Yok'
            : `${tone === 'green' ? '▲ +' : '▼ '}${formatFinMoney(currentMonthBalance)} ${periodLabel}`;
        trendEl.className = `text-[10px] font-bold ${tone ? `text-${tone}` : 'text-ink-2'}`;
        trendEl.parentElement.className = `mt-2 flex items-center gap-1 px-2 py-0.5 rounded-full ${tone ? `bg-${tone}-soft` : 'bg-fill'}`;
    }

    if (ringEl) {
        // Circumference is 314.159. offset 0 = full, 314.159 = empty
        // Let's make it represent income vs expense ratio.
        // If expenses > income, it gets emptier.
        let ratio = 1;
        if (currentMonthIncome > 0) {
            ratio = Math.max(0, 1 - (currentMonthExpense / currentMonthIncome));
        } else if (currentMonthExpense > 0) {
            ratio = 0;
        }
        // minimum 5% to always show a bit if there's any activity
        if (currentMonthIncome > 0 || currentMonthExpense > 0) ratio = Math.max(0.05, ratio);

        const offset = 314.159 - (ratio * 314.159);
        ringEl.style.strokeDashoffset = offset;
    }

    if (financeLoadError && monthTxs.length === 0) {
        list.innerHTML = `<div class="st-empty"><p class="mzr-text">Finans verileri yüklenemedi.</p><button type="button" class="mzr-btn mzr-secondary" data-fin-retry>Yeniden dene</button></div>`;
        list.querySelector('[data-fin-retry]').onclick = () => { stopFinanceListeners(); startFinanceListeners(currentUid); };
        return;
    }

    if (monthTxs.length === 0) {
        list.innerHTML = `<div class="text-center text-ink-2 text-sm py-4 font-medium">Henüz bir işlem bulunmuyor.</div>`;
        return;
    }

    list.innerHTML = "";
    const displayed = monthTxs.slice(0, 5);

    displayed.forEach(tx => {

        const cat = financeCategories.find(c => c.id === tx.categoryId) || { name: 'Genel', icon: 'payments', type: tx.type };
        const pm = tx.paymentMethodId ? financePaymentMethods.find(p => p.id === tx.paymentMethodId) : null;
        const pmBadgeHtml = pm ? `<p class="text-[11px] text-ink-2 truncate">· ${escapeHtml(pm.name)}</p>` : '';

        const isIncome = tx.type === 'income';
        const sign = isIncome ? "+" : "-";
        const valStr = formatFinMoney(tx.amount);

        const dateFormatted = formatDate(tx.dateStr, { day: 'numeric', month: 'long' }) || tx.dateStr || '';

        const iconColor = isIncome ? 'text-green' : 'text-blue';
        const valColor = isIncome ? 'text-green' : 'text-ink';

        const item = document.createElement('div');
        item.className = "flex items-center justify-between p-4 rounded-2xl bg-page cursor-pointer";
        item.style.boxShadow = "var(--raised)";
        item.innerHTML = `
            <div class="flex items-center gap-3 min-w-0 pointer-events-none">
                <div class="w-10 h-10 rounded-full bg-page flex items-center justify-center shrink-0" style="box-shadow: var(--inset);">
                    <span class="material-symbols-rounded ${iconColor}">${escapeHtml(safeIcon(cat.icon))}</span>
                </div>
                <div class="flex flex-col min-w-0">
                    <p class="text-sm font-bold text-ink mzr-two">${escapeHtml(tx.title)}</p>
                    ${tx.note ? `<p class="text-[11px] text-ink-2 truncate">${escapeHtml(tx.note)}</p>` : ''}
                    <div class="flex items-center gap-1 mt-0.5 min-w-0">
                        <p class="text-[11px] text-ink-2 whitespace-nowrap">${escapeHtml(dateFormatted)}</p>
                        ${pmBadgeHtml}
                        ${tx.subscriptionId ? '<span class="text-[10px] font-semibold rounded px-1.5 bg-blue-soft text-blue">Sabit Gider</span>' : ''}
                    </div>
                </div>
            </div>
            <span class="font-bold ${valColor} whitespace-nowrap ml-2 pointer-events-none">${sign}${valStr}</span>
        `;

        item.addEventListener('click', () => openTxModal({ tx }));
        const row = swipeRow(item, { onCopy: () => openTxModal({ tx, copy: true }), onDelete: () => removeTx(tx.id) });
        row.classList.add('mb-1');
        list.appendChild(row);
    });
}

// Seçili tür/yöntem, liste yeniden çizilince de korunur
export function renderTxModalOptions() {
    const draw = (boxId, cls, items, emptyText) => {
        const box = document.getElementById(boxId);
        if (!box) return;
        const selected = box.querySelector('.selected')?.dataset.id || items[0]?.id;
        box.innerHTML = items.length ? items.map(i => `
            <button type="button" class="${cls} mzr-chip ${i.id === selected ? 'selected is-on' : ''}" data-id="${escapeHtml(i.id)}">${escapeHtml(i.name)}</button>
        `).join('') : `<div class="mzr-note">${emptyText}</div>`;
        box.querySelectorAll(`.${cls}`).forEach(btn => btn.addEventListener('click', () => selectOption(cls, btn.dataset.id)));
    };
    draw('tx-category-container', 'tx-cat-btn', financeCategories, 'Ayarlardan harcama türü ekle.');
    draw('tx-payment-container', 'tx-pm-btn', financePaymentMethods, 'Ayarlardan ödeme yöntemi ekle.');
}

window.updateFinanceDateDisplay = function() {
    const dateInput = document.getElementById('tx-date');
    const dateDisplay = document.getElementById('tx-date-display');
    if (dateInput && dateDisplay && dateInput.value) {
        dateDisplay.textContent = formatDate(dateInput.value, { day: 'numeric', month: 'long', year: 'numeric' });
    }
};

async function saveTransaction() {
    if(!currentUid) return;

    const amountEl = document.getElementById('tx-amount');
    const titleEl = document.getElementById('tx-title');
    const typeEl = document.querySelector('input[name="tx-type"]:checked');
    const dateEl = document.getElementById('tx-date');

    const activeCat = document.querySelector('.tx-cat-btn.selected');
    const activePm = document.querySelector('.tx-pm-btn.selected');

    if(!amountEl || !titleEl || !typeEl || !dateEl) return;

    const amount = parseFloat(amountEl.value);
    const title = titleEl.value.trim();
    const type = typeEl.value; // income or expense
    const dateStr = dateEl.value;

    if(!validatePositiveNumber(amount)) {
        alert('Lütfen geçerli bir tutar gir (Sıfırdan büyük olmalıdır).');
        return;
    }
    if(amount > 999999999) {
        alert('Girdiğin tutar çok büyük.');
        return;
    }
    if(!title) {
        alert('Lütfen işlem adı gir.');
        return;
    }
    if(!parseLocalDate(dateStr)) {
        alert('Lütfen bir tarih seç.');
        return;
    }
    if (type === 'expense') {
        if(!activeCat) {
            alert('Lütfen bir harcama türü seç.');
            return;
        }
        if(!activePm) {
            alert('Lütfen bir ödeme yöntemi seç.');
            return;
        }
    }

    const categoryId = type === 'expense' && activeCat ? activeCat.dataset.id : null;
    const paymentMethodId = type === 'expense' && activePm ? activePm.dataset.id : null;
    const noteEl = document.getElementById('tx-note');
    const note = noteEl ? noteEl.value.trim() : '';

    // Olası mükerrer kayıt kontrolü (aynı gün, aynı tür, aynı tutar ve başlık)
    const subCheckPre = document.getElementById('tx-is-subscription');
    const isSubPre = Boolean(isNewFinanceTx && type === 'expense' && subCheckPre && subCheckPre.checked === true);
    if (isNewFinanceTx && !isSubPre) {
        const normTitle = foldText(title);
        const dup = financeTransactions.find(t =>
            t.dateStr === dateStr &&
            t.type === type &&
            Math.abs(parseFloat(t.amount || 0) - amount) < 0.01 &&
            foldText(t.title) === normTitle
        );
        if (dup && !await showConfirm(`"${title}" (${formatFinMoney(amount)}) için bu tarihte benzer bir kayıt zaten var. Yine de eklensin mi?`, { title: 'Benzer kayıt var', ok: 'Yine de Ekle', danger: false })) {
            return;
        }
    }

    // Son kullanılan harcama türü ve ödeme yöntemini hatırla (gider için)
    if (type === 'expense' && categoryId && paymentMethodId) {
        try {
            localStorage.setItem(`miz_fin_last_cat_${currentUid}_${type}`, categoryId);
            localStorage.setItem(`miz_fin_last_pm_${currentUid}`, paymentMethodId);
        } catch {}
    }

    let installmentCount = null;
    try { installmentCount = document.getElementById('tx-is-subscription')?.checked ? cleanInstallments(document.getElementById('tx-installments')?.value) : null; } catch (err) { alert(err.message); return; }
    // Durdurulan taksitin sayısı silinmesin
    if (editingSubId && !document.getElementById('tx-is-subscription')?.checked) installmentCount = financeSubscriptions.find(s => s.id === editingSubId)?.installments || null;

    const saveBtn = document.getElementById('finance-save-tx-btn');
    const originalText = saveBtn.innerHTML;
    saveBtn.innerHTML = 'Kaydediliyor...';
    saveBtn.disabled = true;

    try {
        const subCheckEl = document.getElementById('tx-is-subscription');
        const isEditingSub = Boolean(editingSubId);
        const createAsSubscription = Boolean(!isEditingSub && isNewFinanceTx && type === 'expense' && subCheckEl && subCheckEl.checked === true);
        const now = new Date();
        const batch = writeBatch(db);
        const monthBefore = txsInMonth(now);
        let saved = [];
        let wroteBalance = true;
        const pickedDay = parseInt(document.getElementById('tx-subscription-day')?.value, 10);
        const dayOfMonth = pickedDay >= 1 && pickedDay <= 31 ? pickedDay : Number(dateStr.slice(8, 10));
        const wasSubActive = Boolean(subCheckEl && subCheckEl.checked);
        const installments = isEditingSub || createAsSubscription ? installmentCount : null;

        if (isEditingSub) {
            const before = financeSubscriptions.find(sub => sub.id === editingSubId) || {};
            const resumed = wasSubActive && before.active === false;
            batch.update(doc(db, "users", currentUid, "finance_subscriptions", editingSubId), {
                title,
                amount,
                categoryId,
                paymentMethodId,
                dayOfMonth,
                startDateStr: dateStr,
                installments,
                note,
                active: wasSubActive,
                ...(resumed ? { lastGeneratedMonth: resumedGeneratedMonth({ ...before, dayOfMonth }, now) } : {}),
                updatedAt: serverTimestamp()
            });
        } else if (createAsSubscription) {
            const subId = newId('sub');
            const occurrences = getPendingSubscriptionOccurrences({
                startDateStr: dateStr,
                dayOfMonth,
                lastGeneratedMonth: null,
                todayDate: now,
                maxMonths: 24,
                installments
            });

            const lastGeneratedMonth = occurrences.length > 0 ? occurrences[occurrences.length - 1].monthKey : null;
            batch.set(doc(db, "users", currentUid, "finance_subscriptions", subId), {
                title,
                amount,
                categoryId,
                paymentMethodId,
                dayOfMonth,
                startDateStr: dateStr,
                installments,
                note,
                active: true,
                lastGeneratedMonth,
                createdAt: serverTimestamp()
            });

            const generated = [];
            occurrences.forEach(({ monthKey, dateStr: occDateStr }) => {
                const txDocId = `sub_${subId}_${monthKey}`;
                const genTxData = {
                    title,
                    amount,
                    type: 'expense',
                    categoryId,
                    paymentMethodId,
                    dateStr: occDateStr,
                    note,
                    subscriptionId: subId,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                };
                batch.set(doc(db, "users", currentUid, "finance_transactions", txDocId), genTxData, { merge: true });

                generated.push({ id: txDocId, ...genTxData });
            });
            wroteBalance = writeMonthBalance(batch, { add: generated });
            saved = generated;
        } else {
            const txData = {
                title,
                amount,
                type,
                categoryId,
                paymentMethodId,
                dateStr,
                note,
                updatedAt: serverTimestamp()
            };

            if (isNewFinanceTx) {
                txData.createdAt = serverTimestamp();
            }

            batch.set(doc(db, "users", currentUid, "finance_transactions", currentEditFinanceTxId), txData, { merge: true });

            saved = [{ id: currentEditFinanceTxId, ...txData }];
            wroteBalance = writeMonthBalance(batch, { add: saved });
        }

        await settleSave(batch.commit());
        if (!wroteBalance) refreshBalanceQuietly(currentUid);

        closeSheet('finance-add-tx-modal');
        const savedIds = new Set(saved.map(tx => tx.id));
        const monthAfter = monthBefore.filter(tx => !savedIds.has(tx.id)).concat(saved.filter(tx => tx.dateStr.startsWith(monthKeyOf(now))));
        const [before, after] = [monthBefore, monthAfter].map(txs => budgetStatus(financeBudgets, txs, financeCategories));
        const crossed = newlyCrossed(before, after);
        if (crossed.length) showAlert(`${crossed.map(b => budgetText(b, (v) => formatFinMoney(v, false))).join('. ')}.`, 'Bütçe uyarısı');
        if (isEditingSub && wasSubActive) processActiveSubscriptions(currentUid);
    } catch(err) {
        console.error(err);
        alert('Kaydedilirken hata oluştu.');
    } finally {
        saveBtn.innerHTML = originalText;
        saveBtn.disabled = false;
    }
}


let currentDetailDate = new Date();
const DETAIL_PANELS = {
    flow: 'Harcama Akışı',
    kpis: 'Tasarruf ve Tahmin',
    categories: 'Harcama Dağılımı',
    methods: 'Ödeme Yöntemleri',
    top: 'En Yüksek Harcamalar',
    budgets: 'Aylık Bütçe',
    goals: 'Birikim Hedefi',
    coming: 'Gelecek Aylar',
    subs: 'Aylık Sabit Giderler',
    txs: 'İşlemler'
};
// Aydan bağımsız paneller: ay seçici gösterilmez
const MONTHLESS = new Set(['goals', 'coming', 'subs']);
let openPanelKey = null;
let savedDetailScroll = 0;
let expandedLists = {};

function openDetailPanel(key, { pushHistory = true } = {}) {
    if (!DETAIL_PANELS[key]) return;
    const sheet = document.getElementById('finance-detail-sheet');
    if (!sheet) return;
    const appContainer = document.getElementById('app-container');
    if (!openPanelKey && appContainer) savedDetailScroll = appContainer.scrollTop;
    openPanelKey = key;
    const titleEl = document.getElementById('fd-sheet-title');
    if (titleEl) titleEl.textContent = DETAIL_PANELS[key];
    sheet.dataset.shown = key;
    document.getElementById('fd-sheet-month')?.classList.toggle('hidden', MONTHLESS.has(key));
    const body = sheet.querySelector('.fin-drawer-body');
    if (body) body.scrollTop = 0;
    sheet.querySelectorAll('.fin-panel').forEach(p => p.classList.toggle('hidden', p.dataset.panel !== key));
    if (pushHistory && history.state?.financePanel !== key) {
        history.pushState({ view: 'view-finance-detail', financePanel: key }, '', `?view=view-finance-detail&panel=${encodeURIComponent(key)}`);
    }
    openSheet(sheet);
    renderFinanceDetail();
}

function closeDetailPanel({ fromPopstate = false } = {}) {
    const sheet = document.getElementById('finance-detail-sheet');
    const wasOpen = Boolean(openPanelKey) || isSheetOpen(sheet);
    openPanelKey = null;
    if (sheet && isSheetOpen(sheet)) {
        closeSheet(sheet, () => {
            const appContainer = document.getElementById('app-container');
            if (appContainer && detailVisible()) appContainer.scrollTop = savedDetailScroll;
        });
    }
    const appContainer = document.getElementById('app-container');
    if (wasOpen && appContainer && detailVisible()) {
        requestAnimationFrame(() => { appContainer.scrollTop = savedDetailScroll; });
    }
    if (!fromPopstate && history.state?.view === 'view-finance-detail' && history.state?.financePanel) {
        history.back();
    }
}

// İşlemler panelini tek türe süzülmüş ya da süzgeçsiz açar
function openTxPanel(categoryId = 'all') {
    txFilterCategory = financeCategories.some(c => c.id === categoryId) ? categoryId : 'all';
    txFilterType = 'all';
    txFilterSearch = '';
    const search = document.getElementById('finance-tx-search'), cat = document.getElementById('finance-tx-cat-filter');
    if (search) search.value = '';
    if (cat) cat.value = txFilterCategory;
    document.querySelectorAll('#finance-tx-type-filters button').forEach(b => {
        const on = b.dataset.txFilter === 'all';
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
    });
    openDetailPanel('txs');
}

window.syncFinanceDetailPanel = function(key) {
    if (key && DETAIL_PANELS[key]) openDetailPanel(key, { pushHistory: false });
    else closeDetailPanel({ fromPopstate: true });
};

const MONTH_NAMES = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const DAY_NAMES = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];

const sumAmounts = (txs) => sumMoney(txs.map(tx => tx.amount));

// Giderleri bir alana göre toplar: [{ id, name, icon, amount }] büyükten küçüğe
function groupExpenses(expenses, field, source) {
    const sums = new Map();
    expenses.forEach(tx => sums.set(tx[field], (sums.get(tx[field]) || 0) + toCents(tx.amount)));
    return [...sums].map(([id, cents]) => {
        const item = source.find(s => s.id === id);
        return { id, amount: fromCents(cents), name: item?.name || 'Genel', icon: item?.icon || 'category' };
    }).sort((a, b) => b.amount - a.amount);
}

export function renderFinanceDetail() {
    renderSubscriptions();
    const monthSelectorEl = document.getElementById('fd-month-selector');
    if(!monthSelectorEl) return;

    const now = new Date();
    const targetMonth = currentDetailDate.getMonth();
    const targetYear = currentDetailDate.getFullYear();
    const prevD = new Date(targetYear, targetMonth - 1, 1);
    const formatTL = (val) => formatFinMoney(val, false);

    const stepBtn = (dir, iconName, label) => `<button type="button" class="mzr-round" onclick="window.changeDetailMonth(${dir})" aria-label="${label}"><span class="material-symbols-rounded">${iconName}</span></button>`;
    const monthBarHtml = `
        ${stepBtn(-1, 'chevron_left', 'Önceki ay')}
        <b aria-live="polite">${MONTH_NAMES[targetMonth]} ${targetYear}</b>
        ${stepBtn(1, 'chevron_right', 'Sonraki ay')}`;
    setHtml(monthSelectorEl, monthBarHtml);
    setHtml(document.getElementById('fd-sheet-month'), monthBarHtml);

    const monthTxs = txsInMonth(currentDetailDate);
    const incomes = monthTxs.filter(tx => tx.type === 'income');
    const expenses = monthTxs.filter(tx => tx.type === 'expense');
    const prevExpenses = txsInMonth(prevD).filter(tx => tx.type === 'expense');

    const totalIncome = sumAmounts(incomes);
    const totalExpense = sumAmounts(expenses);
    const prevExp = sumAmounts(prevExpenses);
    const netTotal = fromCents(toCents(totalIncome) - toCents(totalExpense));

    const isCurrentMonth = targetYear === now.getFullYear() && targetMonth === now.getMonth();
    const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    const elapsedDays = isCurrentMonth ? Math.max(1, now.getDate()) : daysInTargetMonth;

    // 1. Özet (gelir, gider, kalan, geçen aya göre değişim)
    const isFuture = new Date(targetYear, targetMonth, 1) > now;
    const lastTxDay = expenses.reduce((m, tx) => Math.max(m, Number(String(tx.dateStr).slice(8, 10)) || 0), 0);
    const daysInPrevMonth = new Date(targetYear, targetMonth, 0).getDate();
    const flowDays = Math.max(daysInTargetMonth, daysInPrevMonth);
    const curCum = cumulative(expenses, isFuture ? lastTxDay : Math.max(elapsedDays, lastTxDay));
    const prevCum = cumulative(prevExpenses, daysInPrevMonth);
    const samePeriodPrev = isCurrentMonth && curCum.length ? prevCum[Math.min(curCum.length, prevCum.length) - 1] : prevExp;
    const heroDelta = monthDelta(totalExpense, samePeriodPrev);
    setHtml(document.getElementById('fd-monthly-status'), heroHtml({
        net: netTotal, income: totalIncome, expense: totalExpense,
        deltaText: heroDelta.diff > -100 && heroDelta.diff && totalExpense > 0
            ? `Gider, ${isCurrentMonth ? 'geçen ayın aynı günlerinden' : 'önceki aydan'} %${Math.abs(heroDelta.diff)} ${heroDelta.diff > 0 ? 'fazla' : 'az'}` : '',
        deltaTone: heroDelta.tone, fmt: formatTL
    }));

    // 2. Harcama akışı: bu ay ile önceki ay gün gün
    const compact = new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumFractionDigits: 1 });
    renderFlow(document.getElementById('fd-flow'), {
        cur: curCum, prev: prevCum, days: flowDays,
        curName: MONTH_NAMES[targetMonth], prevName: MONTH_NAMES[prevD.getMonth()],
        fmt: formatTL, fmtShort: (v) => `${CURRENCY_SYMBOLS[getFinanceCurrency(currentUid)]}${compact.format(v)}`
    });

    const deltaEl = document.getElementById('fd-flow-delta');
    const flowSamePeriodPrev = curCum.length ? prevCum[Math.min(curCum.length, prevCum.length) - 1] : 0;
    const flowSpent = curCum[curCum.length - 1] || 0;
    const flowDiff = flowSamePeriodPrev > 0 && flowSpent > 0 ? Math.round(((flowSpent - flowSamePeriodPrev) / flowSamePeriodPrev) * 100) : null;
    if (deltaEl) {
        deltaEl.classList.toggle('hidden', flowDiff === null);
        deltaEl.classList.toggle('is-good', flowDiff !== null && flowDiff <= 0);
        deltaEl.classList.toggle('is-bad', flowDiff !== null && flowDiff > 0);
        deltaEl.textContent = flowDiff === null ? '' : flowDiff === 0 ? 'Geçen ayla aynı' : `%${Math.abs(flowDiff)} daha ${flowDiff > 0 ? 'fazla' : 'az'}`;
    }

    // 3. Göstergeler
    const savingsRate = totalIncome > 0 ? Math.round(((totalIncome - totalExpense) / totalIncome) * 100) : null;
    const fixedExpense = sumAmounts(expenses.filter(tx => Boolean(tx.subscriptionId)));
    const fixedPct = totalExpense > 0 ? Math.round((fixedExpense / totalExpense) * 100) : 0;
    const variablePct = totalExpense > 0 ? Math.max(0, 100 - fixedPct) : 0;

    let fourth;
    if (isCurrentMonth) {
        // Ay sonu tahmini: bu ay henüz işlenmemiş sabit giderler düşülür
        const remaining = getUpcomingSubscriptions(financeSubscriptions, now);
        const remainingFixed = sumAmounts(remaining);
        const projected = fromCents(toCents(netTotal) - toCents(remainingFixed));
        fourth = {
            icon: 'event_upcoming', title: 'Ay sonu tahmini', value: formatTL(projected),
            state: projected >= 0 ? 'good' : 'bad',
            sub: remaining.length > 0 ? `${remaining.length} sabit gider kaldı` : 'Kalan sabit gider yok'
        };
    } else if (prevExp > 0) {
        const diffPct = Math.round(((totalExpense - prevExp) / prevExp) * 100);
        fourth = {
            icon: 'compare_arrows', title: 'Önceki aya göre', value: `${diffPct > 0 ? '+' : diffPct < 0 ? '-' : ''}%${Math.abs(diffPct)}`,
            state: diffPct <= 0 ? 'good' : 'bad', sub: `Önceki ay ${formatTL(prevExp)}`
        };
    } else {
        fourth = { icon: 'compare_arrows', title: 'Önceki aya göre', value: '—', sub: 'Önceki ay verisi yok' };
    }

    setHtml(document.getElementById('fd-kpi-grid'), kpiHtml([
        {
            icon: 'savings', tone: 'green', title: 'Tasarruf oranı',
            value: savingsRate !== null ? `${savingsRate < 0 ? '-' : ''}%${Math.abs(savingsRate)}` : '—',
            state: savingsRate === null ? '' : savingsRate >= 0 ? 'good' : 'bad',
            sub: totalIncome > 0 ? 'Gelirden kalan' : 'Gelir kaydı yok'
        },
        { icon: 'calendar_today', tone: 'blue', title: 'Günlük ortalama', value: formatTL(totalExpense / elapsedDays), sub: `${elapsedDays} günlük harcama` },
        { icon: 'autorenew', tone: 'purple', title: 'Sabit / değişken', value: `%${fixedPct} / %${variablePct}`, sub: `Sabit ${formatTL(fixedExpense)}` },
        { ...fourth, tone: 'amber' }
    ]));

    const budgets = renderBudgets(monthTxs, formatTL, isCurrentMonth ? daysInTargetMonth - now.getDate() + 1 : 0);
    const goals = renderGoals(formatTL);
    const coming = renderComing(formatTL);

    // 4. Harcama dağılımı ve ödeme yöntemleri
    const catItems = groupExpenses(expenses, 'categoryId', financeCategories);
    const catOrder = financeCategories.map(c => c.id);
    renderDonut(document.getElementById('fd-category-distribution'), {
        items: catItems, order: catOrder, total: totalExpense, fmt: formatTL
    });
    // Ay sürüyorsa önceki ayın yalnızca aynı günleri karşılaştırılır
    const prevSame = isCurrentMonth ? prevExpenses.filter(tx => Number(String(tx.dateStr || '').slice(8, 10)) <= elapsedDays) : prevExpenses;
    const changes = prevSame.length && expenses.length ? categoryChanges(catItems, groupExpenses(prevSame, 'categoryId', financeCategories)) : [];
    setHtml(document.getElementById('fd-category-changes'), changes.length
        ? `<h3 class="fin-group-title">${MONTH_NAMES[prevD.getMonth()]} ayına göre en çok değişen</h3><div class="mzr-group">${changesHtml(changes, formatTL)}</div>` : '');
    const methods = groupExpenses(expenses, 'paymentMethodId', financePaymentMethods);
    const methodSlice = previewSlice(methods, expandedLists.methods);
    setHtml(document.getElementById('fd-payment-methods'), methodSlice.shown.length
        ? barsHtml(methodSlice.shown, totalExpense, formatTL) + (methodSlice.more ? moreBtnHtml('methods', methodSlice.total) : '')
        : emptyNote('Bu ay harcama bulunmuyor.'));

    // 5. En yüksek harcamalar (ilk 5 + Tümünü gör)
    const catOf = (tx) => financeCategories.find(c => c.id === tx.categoryId) || { name: 'Genel', icon: 'payments' };
    const sortedExp = [...expenses].sort((a, b) => parseFloat(b.amount || 0) - parseFloat(a.amount || 0));
    const topSlice = previewSlice(sortedExp, expandedLists.top);
    setHtml(document.getElementById('fd-top-expenses'), topSlice.shown.length
        ? `<div class="mzr-group">${topSlice.shown.map(tx => {
            const cat = catOf(tx);
            return rowHtml({ iconName: cat.icon || 'payments', title: tx.title, sub: `${cat.name}, ${safeDayLabel(tx.dateStr)}`, amount: formatTL(tx.amount || 0) });
        }).join('')}</div>${topSlice.more ? moreBtnHtml('top', topSlice.total) : ''}`
        : `<div class="mzr-group">${emptyNote('Bu ay harcama bulunmuyor.')}</div>`);

    // 6. Özet kartları (2'li kompakt grid + uzunlar tam genişlik)
    const topCat = catItems[0];
    const topCatPct = topCat && totalExpense > 0 ? Math.round((topCat.amount / totalExpense) * 100) : 0;
    const shareText = (p) => p >= 100 ? 'Giderin tamamı' : `Giderin %${p} kadarı`;
    const topMethod = methods[0];
    const topMethodPct = topMethod && totalExpense > 0 ? Math.round((topMethod.amount / totalExpense) * 100) : 0;
    const topExp = sortedExp[0];

    const overBudgets = budgets.filter(b => b.state === 'over').length;
    const nearBudgets = budgets.filter(b => b.state === 'near').length;
    const totalBudgetObj = budgets.find(b => b.id === TOTAL_BUDGET) || budgets[0];
    const budgetState = overBudgets ? 'over' : nearBudgets ? 'near' : budgets.length ? 'good' : '';
    const budgetSub = !budgets.length ? 'Aylık sınır koy' : overBudgets ? `${overBudgets} sınır aşıldı` : nearBudgets ? `${nearBudgets} sınıra yakın` : `${budgets.length} bütçe takipte`;

    const totalGoalSaved = sumMoney(goals.map(x => x.g.saved));
    const totalGoalTarget = sumMoney(goals.map(x => x.g.target));
    const goalPct = totalGoalTarget > 0 ? Math.min(100, Math.round((totalGoalSaved / totalGoalTarget) * 100)) : 0;

    const comingSum = sumMoney(coming.map(m => m.total));
    const nextComing = coming[0]?.total || 0;

    const activeSubs = financeSubscriptions.filter(s => s.active !== false && installmentInfo(s)?.left !== 0);
    const activeSubsSum = sumAmounts(activeSubs);

    const recentNames = [...monthTxs].sort((a, b) => String(b.dateStr || '').localeCompare(String(a.dateStr || '')))
        .slice(0, 2).map(tx => tx.title).filter(Boolean).join(', ');

    const summaryEl = document.getElementById('fd-summary-cards');
    setHtml(summaryEl, `
        <div class="fin-group">
            <h3 class="fin-group-title">Harcama Analizi</h3>
            <div class="fin-cards">
                ${summaryCardHtml({
                    panel: 'flow', iconName: 'show_chart', tone: 'blue', title: 'Harcama akışı', wide: true,
                    value: formatTL(totalExpense),
                    sub: totalExpense > 0 ? `Günde ortalama ${formatTL(totalExpense / elapsedDays)}` : 'Bu ay harcama yok',
                    sideVisual: miniFlowHtml(curCum, prevCum, flowDays)
                })}
                ${summaryCardHtml({
                    panel: 'kpis', iconName: 'savings', tone: 'green', title: 'Tasarruf',
                    value: savingsRate !== null ? `${savingsRate < 0 ? '-' : ''}%${Math.abs(savingsRate)}` : '—',
                    state: savingsRate === null ? '' : savingsRate >= 0 ? 'good' : 'bad',
                    sub: isCurrentMonth ? `Ay sonu ${fourth.value}` : savingsRate === null ? 'Gelir kaydı yok' : 'Gelirden kalan'
                })}
                ${summaryCardHtml({
                    panel: 'categories', iconName: 'pie_chart', tone: 'purple', title: 'Dağılım',
                    value: topCat ? topCat.name : '—',
                    visual: topCat ? miniSegBarHtml(categoryParts(catItems, catOrder), totalExpense) : '',
                    sub: topCat ? shareText(topCatPct) : 'Harcama yok'
                })}
                ${summaryCardHtml({
                    panel: 'methods', iconName: 'credit_card', tone: 'blue', title: 'Ödeme',
                    value: topMethod ? topMethod.name : '—',
                    visual: topMethod ? miniProgressHtml(topMethodPct) : '',
                    sub: topMethod ? shareText(topMethodPct) : 'Harcama yok'
                })}
                ${summaryCardHtml({
                    panel: 'top', iconName: 'arrow_upward', tone: 'red', title: 'En yüksek',
                    value: topExp ? formatTL(topExp.amount || 0) : '—',
                    sub: topExp ? (topExp.title || 'Harcama') : 'Harcama yok'
                })}
            </div>
        </div>
        <div class="fin-group">
            <h3 class="fin-group-title">Planlama ve Hedefler</h3>
            <div class="fin-cards">
                ${summaryCardHtml({
                    panel: 'budgets', iconName: 'account_balance_wallet', tone: 'amber', title: 'Bütçe',
                    value: totalBudgetObj ? `%${totalBudgetObj.pct}` : 'Ekle',
                    state: totalBudgetObj ? budgetState : 'link',
                    visual: totalBudgetObj ? miniProgressHtml(totalBudgetObj.pct, budgetState) : '',
                    sub: budgetSub
                })}
                ${summaryCardHtml({
                    panel: 'goals', iconName: 'flag', tone: 'green', title: 'Birikim',
                    value: goals.length ? formatTL(totalGoalSaved) : 'Ekle',
                    state: goals.length ? '' : 'link',
                    visual: goals.length ? miniProgressHtml(goalPct, 'good') : '',
                    sub: goals.length ? `${goals.length} hedef, %${goalPct} tamam` : 'Birikim hedefi koy'
                })}
                ${summaryCardHtml({
                    panel: 'coming', iconName: 'event_upcoming', tone: 'blue', title: 'Gelecek ay',
                    value: comingSum > 0 ? formatTL(nextComing) : '—',
                    sub: comingSum > 0 ? `6 ay toplam ${formatTL(comingSum)}` : 'Planlı gider yok'
                })}
                ${summaryCardHtml({
                    panel: 'subs', iconName: 'event_repeat', tone: 'purple', title: 'Sabit gider',
                    value: activeSubs.length ? formatTL(activeSubsSum) : '—',
                    sub: activeSubs.length ? `${activeSubs.length} aktif gider` : 'Sabit gider yok'
                })}
            </div>
        </div>
        <div class="fin-group">
            <h3 class="fin-group-title">Hareketler</h3>
            <div class="fin-cards">
                ${summaryCardHtml({
                    panel: 'txs', iconName: 'receipt_long', tone: 'blue', title: 'İşlemler', wide: true,
                    value: monthTxs.length ? `${monthTxs.length} işlem` : 'Kayıt yok',
                    sub: monthTxs.length ? (recentNames || 'Ara, filtrele ve düzenle') : 'Bu ay işlem kaydı yok'
                })}
            </div>
        </div>`);

    // 7. İşlemler: arama ve filtre (yalnızca işlem listesi yenilenir)
    renderFinanceDetailTxList(monthTxs);
}

function renderFinanceDetailTxList(monthTxs = txsInMonth(currentDetailDate)) {
    const catOf = (tx) => financeCategories.find(c => c.id === tx.categoryId) || { name: 'Genel', icon: 'payments' };
    const catFilterEl = document.getElementById('finance-tx-cat-filter');
    if (catFilterEl) {
        const prevVal = txFilterCategory || 'all';
        const optionsHtml = ['<option value="all">Tüm türler</option>']
            .concat(financeCategories.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`))
            .join('');
        if (setHtml(catFilterEl, optionsHtml)) {
            catFilterEl.value = financeCategories.some(c => c.id === prevVal) ? prevVal : 'all';
            txFilterCategory = catFilterEl.value;
        }
    }

    const searchQ = foldText(txFilterSearch);
    const filtered = monthTxs.filter(tx => {
        if (txFilterType !== 'all' && tx.type !== txFilterType) return false;
        if (txFilterCategory !== 'all' && tx.categoryId !== txFilterCategory) return false;
        if (searchQ) {
            const cat = financeCategories.find(c => c.id === tx.categoryId);
            const pm = financePaymentMethods.find(p => p.id === tx.paymentMethodId);
            const hay = foldText(`${tx.title || ''} ${tx.note || ''} ${cat ? cat.name : ''} ${pm ? pm.name : ''}`);
            if (!hay.includes(searchQ)) return false;
        }
        return true;
    });

    const signed = (val) => `${val > 0 ? '+' : ''}${formatFinMoney(val)}`;
    const summaryEl = document.getElementById('finance-tx-filter-summary');
    if (summaryEl) {
        summaryEl.textContent = filtered.length === 0 ? '0 işlem' : `${filtered.length} işlem, ${signed(calcBalance(filtered))}`;
    }

    const sortedFiltered = [...filtered].sort((a, b) => String(b.dateStr || '').localeCompare(String(a.dateStr || '')));
    const txSlice = previewSlice(sortedFiltered, expandedLists.txs);
    const byDay = new Map();
    txSlice.shown.forEach(tx => {
        const key = String(tx.dateStr || '').slice(0, 10) || '__undated__';
        if (!byDay.has(key)) byDay.set(key, []);
        byDay.get(key).push(tx);
    });
    const txListEl = document.getElementById('fd-tx-list');
    if (!txListEl) return;
    if (financeLoadError && byDay.size === 0) {
        if (setHtml(txListEl, `<div class="st-empty"><p class="mzr-text">Finans verileri yüklenemedi.</p><button type="button" class="mzr-btn mzr-secondary" data-fin-retry>Yeniden dene</button></div>`)) {
            txListEl.querySelector('[data-fin-retry]').onclick = () => { stopFinanceListeners(); startFinanceListeners(currentUid); };
        }
        return;
    }
    const drawn = setHtml(txListEl, byDay.size === 0 ? `<div class="mzr-group">${emptyNote('Kayıt yok.')}</div>` : [...byDay.values()].map(txs => {
        return `
            <div class="fin-day" data-ids="${escapeHtml(txs.map(tx => tx.id).join(' '))}">
                <h4><span>${escapeHtml(safeDayLabel(txs[0].dateStr, true))}</span><span>${escapeHtml(signed(calcBalance(txs)))}</span></h4>
                <div class="mzr-group">${txs.map(tx => {
                    const isIncome = tx.type === 'income';
                    const pm = financePaymentMethods.find(p => p.id === tx.paymentMethodId);
                    const cat = catOf(tx);
                    return rowHtml({
                        iconName: isIncome ? 'trending_up' : (cat.icon || 'payments'),
                        title: tx.title,
                        sub: [isIncome ? 'Gelir' : cat.name, pm?.name, tx.note].filter(Boolean).join(', '),
                        amount: `${isIncome ? '+' : '-'}${formatFinMoney(tx.amount)}`,
                        income: isIncome
                    });
                }).join('')}</div>
            </div>`;
    }).join('') + (txSlice.more ? moreBtnHtml('txs', txSlice.total) : ''));
    if (!drawn) return;
    const ids = [...byDay.values()].flat().map(tx => tx.id);
    [...txListEl.querySelectorAll('.fin-row')].forEach((card, i) => {
        const open = (copy) => {
            const tx = financeTransactions.find(t => t.id === ids[i]);
            if (tx) openTxModal({ tx, copy });
        };
        card.addEventListener('click', () => open(false));
        swipeRow(card, { onCopy: () => open(true), onDelete: () => removeTx(ids[i]) });
    });
}
window.changeDetailMonth = function(dir) {
    // Ayın 1'ine sabitle: 29-31'inde setMonth kısa ayları atlıyor
    currentDetailDate = new Date(currentDetailDate.getFullYear(), currentDetailDate.getMonth() + dir, 1);
    expandedLists = {};
    listenFinanceMonths(currentUid);
    renderFinanceDetail();
};

async function resetFinanceData() {
    if (!currentUid) return;
    if (!await showConfirm('Tüm kategoriler, ödeme yöntemleri, bütçeler ve işlemler kalıcı olarak silinecek. Aylık sabit giderlerin silinmez; onları Aylık Analiz ekranından silebilirsin.', { title: 'Finans verilerini sıfırla', ok: 'Sıfırla' })) return;

    try {
        const snaps = await Promise.all(["finance_transactions", "finance_payment_methods", "finance_categories", BUDGETS]
            .map(name => getDocs(collection(db, "users", currentUid, name))));
        const uid = currentUid;
        await deleteWithUndo(snaps.flatMap(snap => snap.docs), {
            label: 'Finans verileri silindi',
            extra: batch => batch.set(getDailySummaryRef(uid), { monthlyBalance: 0 }, { merge: true }),
            onUndo: () => refreshBalanceQuietly(uid)
        });
    } catch(err) {
        console.error('Reset error:', err);
        alert('Sıfırlama işlemi sırasında bir hata oluştu.');
    }
}

export function renderFinanceSettings() {
    syncCurrencyUI();
    const catContainer = document.getElementById('settings-category-list');
    const pmContainer = document.getElementById('settings-payment-list');

    const buildChip = ({ name, path, id, label, errorText }) => {
        const chip = document.createElement('div');
        chip.className = 'mzr-chip has-remove';
        chip.innerHTML = `
            <span>${escapeHtml(name)}</span>
            <button type="button" class="chip-del-btn" aria-label="${escapeHtml(name)} sil"><span class="material-symbols-rounded">close</span></button>
        `;
        chip.querySelector('.chip-del-btn').onclick = () => deleteWithUndo([doc(db, "users", currentUid, path, id)], { label, errorText });
        return chip;
    };

    if (catContainer) {
        catContainer.innerHTML = '';
        if (financeCategories.length === 0) {
            catContainer.innerHTML = '<div class="mzr-note">Henüz harcama türü yok.</div>';
        } else {
            financeCategories.forEach(cat => {
                catContainer.appendChild(buildChip({
                    name: cat.name || '',
                    path: 'finance_categories', id: cat.id,
                    label: 'Harcama türü silindi',
                    errorText: "Harcama türü silinirken bir hata oluştu."
                }));
            });
        }
    }

    if (pmContainer) {
        pmContainer.innerHTML = '';
        if (financePaymentMethods.length === 0) {
            pmContainer.innerHTML = '<div class="mzr-note">Henüz ödeme yöntemi yok.</div>';
        } else {
            financePaymentMethods.forEach(pm => {
                pmContainer.appendChild(buildChip({
                    name: pm.name || '',
                    path: 'finance_payment_methods', id: pm.id,
                    label: 'Ödeme yöntemi silindi',
                    errorText: "Ödeme yöntemi silinirken bir hata oluştu."
                }));
            });
        }
    }
}

// ==========================================
// AYLIK ABONELİK GİDERLERİ (ÜRETİM VE YÖNETİM)
// ==========================================
let _subsCheckedDay = null;

async function processActiveSubscriptions(uid) {
    if (!uid || isGeneratingSubscriptions) return;
    isGeneratingSubscriptions = true;
    try {
        const subsQ = query(
            collection(db, "users", uid, "finance_subscriptions"),
            where("active", "==", true)
        );
        const now = new Date();
        const subsSnap = await getDocs(subsQ);
        if (subsSnap.empty) {
            _subsCheckedDay = formatLocalDateYMD(now);
            return;
        }

        const thisMonth = monthKeyOf(now);
        let generatedInCurrentMonth = false;

        for (const subDoc of subsSnap.docs) {
            const sub = { id: subDoc.id, ...subDoc.data() };
            const occurrences = getPendingSubscriptionOccurrences({
                startDateStr: sub.startDateStr,
                dayOfMonth: sub.dayOfMonth,
                lastGeneratedMonth: sub.lastGeneratedMonth || null,
                todayDate: now,
                maxMonths: 24,
                installments: sub.installments
            });

            if (occurrences.length === 0) continue;

            const batch = writeBatch(db);
            for (const { monthKey, dateStr } of occurrences) {
                const txDocId = `sub_${sub.id}_${monthKey}`;
                batch.set(doc(db, "users", uid, "finance_transactions", txDocId), {
                    title: sub.title,
                    amount: Number(sub.amount) || 0,
                    type: 'expense',
                    categoryId: sub.categoryId,
                    paymentMethodId: sub.paymentMethodId,
                    dateStr,
                    note: sub.note || '',
                    subscriptionId: sub.id,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                }, { merge: true });

                if (monthKey === thisMonth) generatedInCurrentMonth = true;
            }

            batch.update(doc(db, "users", uid, "finance_subscriptions", sub.id), {
                lastGeneratedMonth: occurrences[occurrences.length - 1].monthKey
            });

            await batch.commit();
        }

        // Yalnızca mevcut aya ait yeni abonelik gideri üretildiyse Dashboard özetini güncelle
        // (geçmiş ay üretimleri bugünün özetini bozmaz)
        if (generatedInCurrentMonth) await refreshMonthlyBalance(uid);
        _subsCheckedDay = formatLocalDateYMD(now);
    } catch (err) {
        console.error("Abonelik üretim hatası:", err);
    } finally {
        isGeneratingSubscriptions = false;
    }
}

function renderSubscriptions() {
    const listEl = document.getElementById('finance-subscriptions-list');
    const countEl = document.getElementById('finance-subs-count');
    if (!listEl) return;

    if (countEl) {
        const activeCount = financeSubscriptions.filter(s => s.active !== false && installmentInfo(s)?.left !== 0).length;
        countEl.textContent = String(activeCount);
    }

    if (financeSubscriptions.length === 0) {
        listEl.innerHTML = `<div class="mzr-group">${emptyNote('Henüz aylık sabit gider yok.')}</div>`;
        return;
    }

    const now = new Date();
    const sorted = [...financeSubscriptions].sort((a, b) => Number(b.active !== false) - Number(a.active !== false) || (a.dayOfMonth || 1) - (b.dayOfMonth || 1));
    const subSlice = previewSlice(sorted, expandedLists.subs);

    listEl.innerHTML = '';
    const groupEl = document.createElement('div');
    groupEl.className = 'mzr-group';
    subSlice.shown.forEach(sub => {
        const isActive = sub.active !== false;
        const cat = financeCategories.find(c => c.id === sub.categoryId) || { icon: 'receipt_long' };
        const pm = financePaymentMethods.find(p => p.id === sub.paymentMethodId);
        const nextDateStr = isActive ? getNextSubscriptionDateStr({
            startDateStr: sub.startDateStr,
            dayOfMonth: sub.dayOfMonth,
            lastGeneratedMonth: sub.lastGeneratedMonth || null,
            todayDate: now,
            installments: sub.installments
        }) : '';
        const parts = installmentInfo(sub), finished = parts?.left === 0;
        const nextLabel = finished ? 'Taksitler bitti' : isActive
            ? (nextDateStr ? `sonraki ${formatDate(nextDateStr, { day: 'numeric', month: 'short' }).replace(' ', '\u00A0')}` : '')
            : 'Pasif';
        const subMetaParts = [parts ? `Taksit ${parts.paid} / ${parts.total}` : `Her ayın ${Number(sub.dayOfMonth || 1)}. günü`];
        if (parts && !finished) subMetaParts.push(`${formatFinMoney(parts.leftAmount, false)} kaldı`);
        if (pm?.name && !parts) subMetaParts.push(pm.name);
        if (nextLabel) subMetaParts.push(nextLabel);

        const card = document.createElement('div');
        card.className = `fin-row ${isActive && !finished ? '' : 'is-off'}`;
        card.innerHTML = `
            <span class="fin-badge is-purple"><span class="material-symbols-rounded">${escapeHtml(safeIcon(cat.icon, 'receipt_long'))}</span></span>
            <span class="fin-row-text"><b>${escapeHtml(sub.title || 'Sabit Gider')}</b><small>${escapeHtml(subMetaParts.join(', '))}</small></span>
            <strong>${formatFinMoney(Number(sub.amount) || 0, false)}</strong>
        `;
        card.addEventListener('click', () => openTxModal({ sub }));
        groupEl.appendChild(swipeRow(card, {
            onEdit: () => openTxModal({ sub }),
            onDelete: () => {
                pendingDeleteSubId = sub.id;
                const descEl = document.getElementById('finance-sub-delete-desc');
                if (descEl) descEl.textContent = `"${sub.title || 'Sabit Gider'}" için silme yöntemini seç.`;
                openSheet('finance-sub-delete-modal');
            }
        }));
    });
    listEl.appendChild(groupEl);
    if (subSlice.more) listEl.insertAdjacentHTML('beforeend', moreBtnHtml('subs', subSlice.total));
}

async function executeDeleteSubscription(deleteGeneratedTxs) {
    if (!currentUid || !pendingDeleteSubId) return;
    const subId = pendingDeleteSubId;
    pendingDeleteSubId = null;
    closeSheet('finance-sub-delete-modal');

    try {
        const uid = currentUid;
        const refs = [doc(db, "users", uid, "finance_subscriptions", subId)];
        if (deleteGeneratedTxs) {
            const txSnap = await getDocs(query(collection(db, "users", uid, "finance_transactions"), where("subscriptionId", "==", subId)));
            refs.push(...txSnap.docs);
        }
        await deleteWithUndo(refs, { label: 'Sabit gider silindi', onUndo: () => { if (deleteGeneratedTxs) refreshBalanceQuietly(uid); } });
        if (deleteGeneratedTxs) await refreshMonthlyBalance(uid);
    } catch (err) {
        console.error("Abonelik silme hatası:", err);
        alert("Sabit gider silinirken bir hata oluştu.");
    }
}

// Excel/Sheets formül enjeksiyonunu yalnızca metin hücrelerinde etkisizleştirir; sayısal tutar sütununa dokunmaz
export function buildFinanceCsv(monthTxs, categories, methods, currency) {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const escText = (v) => {
        const s = String(v ?? '');
        return esc(/^[\t\r\n]*[=+\-@]/.test(s) ? `'${s}` : s);
    };
    const rows = [
        ['Tarih', 'Başlık', 'Tür', 'Kategori', 'Ödeme Yöntemi', `Tutar (${currency})`, 'Not', 'Sabit Gider'].map(esc).join(',')
    ];
    monthTxs.forEach(tx => {
        const cat = categories.find(c => c.id === tx.categoryId)?.name || 'Genel';
        const pm = methods.find(p => p.id === tx.paymentMethodId)?.name || '';
        rows.push([
            escText(tx.dateStr || ''),
            escText(tx.title || ''),
            escText(tx.type === 'income' ? 'Gelir' : 'Gider'),
            escText(cat),
            escText(pm),
            esc(Number(tx.amount || 0).toFixed(2)),
            escText(tx.note || ''),
            escText(tx.subscriptionId ? 'Evet' : 'Hayır')
        ].join(','));
    });
    return '\uFEFF' + rows.join('\r\n');
}

window.exportFinanceCsv = function() {
    const targetDate = detailVisible() ? currentDetailDate : currentMainFinanceMonth;
    const monthTxs = txsInMonth(targetDate);
    if (monthTxs.length === 0) {
        alert("Bu ay için dışa aktarılacak işlem bulunamadı.");
        return;
    }
    const csvContent = buildFinanceCsv(monthTxs, financeCategories, financePaymentMethods, getFinanceCurrency(currentUid));
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mizirap-finans-${monthKeyOf(targetDate)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// ==========================================
// FİNANS YÜKSELTME: ARAMA, FİLTRE, AKILLI KAYIT, YAKLAŞAN GİDERLER, HIZLI AYARLAR
// ==========================================
function selectOption(cls, id) {
    let matched = false;
    document.querySelectorAll(`.${cls}`).forEach(btn => {
        const on = btn.dataset.id === id;
        if (on) matched = true;
        btn.classList.toggle('selected', on);
        btn.classList.toggle('is-on', on);
    });
    return matched;
}

function rememberedOption(key, items) {
    let saved = null;
    try { saved = localStorage.getItem(key); } catch {}
    return items.some(i => i.id === saved) ? saved : items[0]?.id;
}

// Tek pencere: yeni işlem, işlemi düzenle, işlemi kopyala, sabit gideri düzenle
function openTxModal({ tx = null, copy = false, sub = null } = {}) {
    const source = sub || tx || {};
    const type = tx?.type === 'income' ? 'income' : 'expense';
    editingSubId = sub ? sub.id : null;
    isNewFinanceTx = !sub && (!tx || copy);
    currentEditFinanceTxId = sub ? null : isNewFinanceTx ? newId('tx') : tx.id;
    currentTxType = type;

    const set = (id, value) => { const el = document.getElementById(id); if (el) el.value = value; };
    document.querySelectorAll('input[name="tx-type"]').forEach(r => { r.checked = r.value === type; });
    document.getElementById('tx-type-seg')?.classList.toggle('hidden', Boolean(sub));   // sabit gider gelire çevrilemez
    const heading = document.getElementById('finance-add-tx-modal-title');
    if (heading) heading.textContent = sub ? 'Sabit Gideri Düzenle' : isNewFinanceTx ? 'İşlem Gir' : 'İşlemi Düzenle';

    set('tx-amount', Number(source.amount) || '');
    set('tx-title', source.title || '');
    set('tx-note', source.note || '');
    set('tx-date', (sub ? sub.startDateStr : tx && !copy ? tx.dateStr : '') || formatLocalDateYMD());
    window.updateFinanceDateDisplay();
    const hint = document.getElementById('tx-cat-suggest-hint');
    if (hint) hint.textContent = copy ? 'Kopyalandı' : '';
    document.querySelectorAll('.tx-income-chip').forEach(c => c.classList.toggle('is-on', c.dataset.incomePreset === source.title));

    renderTxModalOptions();
    const isExpenseRecord = sub || (tx && type === 'expense');
    selectOption('tx-cat-btn', isExpenseRecord ? source.categoryId : rememberedOption(`miz_fin_last_cat_${currentUid}_expense`, financeCategories));
    selectOption('tx-pm-btn', isExpenseRecord ? source.paymentMethodId : rememberedOption(`miz_fin_last_pm_${currentUid}`, financePaymentMethods));

    const check = document.getElementById('tx-is-subscription');
    if (check) check.checked = Boolean(sub && sub.active !== false);
    subDayManuallyChanged = Boolean(sub);
    set('tx-installments', sub?.installments || '');
    if (sub) set('tx-subscription-day', String(Math.min(31, Math.max(1, parseInt(sub.dayOfMonth, 10) || 1))));
    else syncSubscriptionDayFromDate(true);
    updateSubscriptionToggleVisibility();

    openSheet('finance-add-tx-modal');
}

function setupFinanceUpgradeEvents() {
    if (_financeUpgradeEventsBound) return;
    _financeUpgradeEventsBound = true;

    window.addEventListener('financeCurrencyChanged', (ev) => {
        const code = ev?.detail?.currency;
        if (code && CURRENCY_SYMBOLS[code]) setActiveCurrency(code);
    });

    // 0. Özet kartlarına dokununca detay panelini aç; panel içinden kapatma ve "Tümünü gör"
    document.getElementById('fd-summary-cards')?.addEventListener('click', (e) => {
        const key = e.target.closest('[data-open-panel]')?.dataset.openPanel;
        if (key === 'txs') openTxPanel();
        else if (key) openDetailPanel(key);
    });
    document.getElementById('finance-detail-backdrop')?.addEventListener('click', () => closeDetailPanel());
    document.getElementById('finance-detail-sheet')?.addEventListener('click', (e) => {
        const catRow = e.target.closest('[data-cat-txs]');
        if (catRow) return openTxPanel(catRow.dataset.catTxs);
        const expandKey = e.target.closest('[data-expand-list]')?.dataset.expandList;
        if (!expandKey) return;
        expandedLists[expandKey] = true;
        if (expandKey === 'txs') renderFinanceDetailTxList();
        else if (expandKey === 'subs') renderSubscriptions();
        else renderFinanceDetail();
    });

    // 1. Arama girişi (Aylık Analiz — 130 ms bekleme, yalnızca işlem listesi yenilenir)
    const searchEl = document.getElementById('finance-tx-search');
    if (searchEl) {
        let searchTimer = null;
        searchEl.addEventListener('input', () => {
            txFilterSearch = searchEl.value || '';
            expandedLists.txs = false;
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => renderFinanceDetailTxList(), 130);
        });
    }

    // 2. Tür filtresi (Tümü / Gider / Gelir)
    const typeWrap = document.getElementById('finance-tx-type-filters');
    if (typeWrap) {
        typeWrap.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-tx-filter]');
            if (!btn) return;
            txFilterType = btn.getAttribute('data-tx-filter') || 'all';
            expandedLists.txs = false;
            typeWrap.querySelectorAll('.finance-filter-pill').forEach(b => {
                const isSel = b.getAttribute('data-tx-filter') === txFilterType;
                b.classList.toggle('is-on', isSel);
                b.setAttribute('aria-pressed', String(isSel));
            });
            renderFinanceDetailTxList();
        });
    }

    // 3. Kategori filtresi
    const catFilterEl = document.getElementById('finance-tx-cat-filter');
    if (catFilterEl) {
        catFilterEl.addEventListener('change', () => {
            txFilterCategory = catFilterEl.value || 'all';
            expandedLists.txs = false;
            renderFinanceDetailTxList();
        });
    }

    // 4. Akıllı kategori önerisi (başlık yazıldıkça önceki kayıtlardan eşleştir)
    const txTitleEl = document.getElementById('tx-title');
    if (txTitleEl) {
        txTitleEl.addEventListener('input', () => {
            if (!isNewFinanceTx) return;
            const val = foldText(txTitleEl.value);
            const hintEl = document.getElementById('tx-cat-suggest-hint');
            if (val.length < 2) {
                if (hintEl) hintEl.textContent = '';
                return;
            }
            const match = financeTransactions.find(t =>
                t.type === currentTxType &&
                t.categoryId &&
                foldText(t.title).includes(val)
            );
            if (match && selectOption('tx-cat-btn', match.categoryId)) {
                const cat = financeCategories.find(c => c.id === match.categoryId);
                if (hintEl && cat) hintEl.textContent = `Öneri: ${cat.name}`;
            } else if (hintEl) {
                hintEl.textContent = '';
            }
        });
    }

    // 5. Finans Ayarları: Para Birimi, Tek Satır Hızlı Kategori/Ödeme Ekleme, Varsayılanlar
    const curWrap = document.getElementById('settings-currency-selector');
    if (curWrap) {
        curWrap.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-currency]');
            if (!btn) return;
            setActiveCurrency(btn.getAttribute('data-currency'));
        });
    }

    const addCatInput = document.getElementById('settings-new-cat-input');
    const addCatBtn = document.getElementById('settings-add-cat-btn');
    const handleQuickAddCategory = async () => {
        if (!currentUid || !addCatInput) return;
        const name = addCatInput.value.trim();
        if (!name) return;
        if (financeCategories.some(c => foldText(c.name) === foldText(name))) {
            addCatInput.value = '';
            return;
        }
        try {
            if (addCatBtn) addCatBtn.disabled = true;
            const id = 'cat_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
            await setDoc(doc(db, 'users', currentUid, 'finance_categories', id), {
                name,
                icon: 'category',
                createdAt: serverTimestamp()
            });
            addCatInput.value = '';
        } catch (err) {
            console.error('Quick add category error:', err);
            alert('Harcama türü eklenemedi.');
        } finally {
            if (addCatBtn) addCatBtn.disabled = false;
        }
    };
    if (addCatBtn) addCatBtn.addEventListener('click', handleQuickAddCategory);
    if (addCatInput) {
        addCatInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); handleQuickAddCategory(); }
        });
    }

    const addPmInput = document.getElementById('settings-new-pm-input');
    const addPmBtn = document.getElementById('settings-add-pm-btn');
    const handleQuickAddPm = async () => {
        if (!currentUid || !addPmInput) return;
        const name = addPmInput.value.trim();
        if (!name) return;
        if (financePaymentMethods.some(p => foldText(p.name) === foldText(name))) {
            addPmInput.value = '';
            return;
        }
        try {
            if (addPmBtn) addPmBtn.disabled = true;
            const id = 'pm_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
            await setDoc(doc(db, 'users', currentUid, 'finance_payment_methods', id), {
                name,
                type: foldText(name).includes('nakit') ? 'Nakit' : 'Kart',
                icon: 'credit_card',
                createdAt: serverTimestamp()
            });
            addPmInput.value = '';
        } catch (err) {
            console.error('Quick add pm error:', err);
            alert('Ödeme yöntemi eklenemedi.');
        } finally {
            if (addPmBtn) addPmBtn.disabled = false;
        }
    };
    if (addPmBtn) addPmBtn.addEventListener('click', handleQuickAddPm);
    if (addPmInput) {
        addPmInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); handleQuickAddPm(); }
        });
    }

    const restoreDefBtn = document.getElementById('settings-restore-defaults-btn');
    if (restoreDefBtn) {
        restoreDefBtn.addEventListener('click', async () => {
            if (!currentUid) return;
            await ensureDefaultFinanceOptions(currentUid, true);
        });
    }

    // 6. Hızlı Gelir Kaynağı çipleri
    const incQuickRow = document.getElementById('tx-income-quick-row');
    if (incQuickRow) {
        incQuickRow.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-income-preset]');
            if (!btn) return;
            const preset = btn.getAttribute('data-income-preset');
            const titleEl = document.getElementById('tx-title');
            if (titleEl && preset) {
                titleEl.value = preset;
            }
            incQuickRow.querySelectorAll('.tx-income-chip').forEach(b => {
                const isSel = b === btn;
                b.classList.toggle('is-on', isSel);
            });
        });
    }
}

function renderUpcomingSubscriptions() {
    const card = document.getElementById('finance-upcoming-subs-card');
    const listEl = document.getElementById('finance-upcoming-subs-list');
    const totalEl = document.getElementById('finance-upcoming-subs-total');
    if (!card || !listEl || !totalEl) return;

    const today = parseLocalDate(formatLocalDateYMD());
    const upcoming = getUpcomingSubscriptions(financeSubscriptions, today);

    if (upcoming.length === 0) {
        card.classList.add('hidden');
        return;
    }

    totalEl.textContent = formatFinMoney(sumAmounts(upcoming));
    listEl.innerHTML = upcoming.slice(0, 3).map(s => {
        const date = parseLocalDate(s.dateStr);
        const diffDays = date ? Math.round((date - today) / 86400000) : null;
        const whenLabel = diffDays === null ? (String(s.dateStr || '').trim() || 'Tarih yok')
            : diffDays === 0 ? 'Bugün' : `${formatDate(date, { day: 'numeric', month: 'short' })} (${diffDays} gün)`;
        return `
        <div class="flex items-center justify-between text-xs py-1">
            <span class="font-semibold text-ink truncate pr-2">${escapeHtml(s.title || 'Sabit Gider')}</span>
            <div class="flex items-center gap-2 shrink-0">
                <span class="text-[10px] font-medium text-ink-2">${escapeHtml(whenLabel)}</span>
                <span class="font-bold text-blue">${formatFinMoney(s.amount || 0)}</span>
            </div>
        </div>`;
    }).join('');

    card.classList.remove('hidden');
}
