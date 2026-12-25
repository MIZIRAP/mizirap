import { db } from "./firebase-config.js";
import { formatDate, formatCurrency, escapeHtml, validatePositiveNumber, formatLocalDateYMD, getPendingSubscriptionOccurrences, getNextSubscriptionDateStr } from "./utils.js";
import { collection, doc, setDoc, updateDoc, deleteDoc, getDocs, getDoc, query, orderBy, limit, serverTimestamp, onSnapshot, where, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { setSharedState } from "./sharedState.js";
import { getDailySummaryRef } from "./dashboard.js";
import { openSheet, closeSheet, showConfirm } from "./sheet.js";
import { setHtml, emptyNote, heroHtml, kpiHtml, cumulative, renderFlow, renderDonut, barsHtml, rowHtml } from "./finance-charts.js";

let cachedCollectApiKey = null;
let currentUid = null;

let financeCategories = [];
let financePaymentMethods = [];
let financeTransactions = [];
// Son işlemler (hızlı liste) ve görüntülenen ayların eksiksiz kayıtları ayrı dinlenir, sonra birleştirilir
let financeRecentTxs = [];
let financeMonthTxs = [];
let financeMonthWindowStart = null;
let financeSubscriptions = [];
let isGeneratingSubscriptions = false;
let subDayManuallyChanged = false;
let pendingDeleteSubId = null;
let editingSubId = null;

const CURRENCY_SYMBOLS = { TRY: '₺', USD: '$', EUR: '€', GBP: '£' };
const DEFAULT_CATEGORIES = ['Market', 'Yemek', 'Ulaşım', 'Faturalar', 'Eğlence', 'Sağlık', 'Diğer'];
const DEFAULT_PAYMENT_METHODS = ['Nakit', 'Banka Kartı', 'Kredi Kartı'];
let activeCurrency = 'TRY';
let _defaultsSeededCheckDone = false;

function getActiveCurrency() {
    return CURRENCY_SYMBOLS[activeCurrency] ? activeCurrency : 'TRY';
}

function formatFinMoney(val, showDecimals = true) {
    const num = Number(val) || 0;
    const cur = getActiveCurrency();
    return new Intl.NumberFormat('tr-TR', {
        style: 'currency',
        currency: cur,
        minimumFractionDigits: showDecimals ? 2 : 0,
        maximumFractionDigits: showDecimals ? 2 : 0
    }).format(num);
}

function loadSavedCurrency(uid) {
    try {
        const saved = localStorage.getItem(`miz_fin_currency_${uid}`) || localStorage.getItem('miz_fin_currency');
        activeCurrency = CURRENCY_SYMBOLS[saved] ? saved : 'TRY';
    } catch {
        activeCurrency = 'TRY';
    }
    syncCurrencyUI();
}

function setActiveCurrency(code) {
    if (!CURRENCY_SYMBOLS[code]) return;
    activeCurrency = code;
    try {
        if (currentUid) localStorage.setItem(`miz_fin_currency_${currentUid}`, code);
        localStorage.setItem('miz_fin_currency', code);
    } catch {}
    syncCurrencyUI();
    renderTransactions();
    renderUpcomingSubscriptions();
    if (typeof renderFinanceDetail !== 'undefined') renderFinanceDetail();
}

function syncCurrencyUI() {
    const sym = CURRENCY_SYMBOLS[getActiveCurrency()] || '₺';
    const lbl = document.getElementById('tx-amount-currency-label');
    if (lbl) lbl.textContent = `Tutar (${sym})`;
    document.querySelectorAll('#settings-currency-selector .fin-currency-btn').forEach(btn => {
        const isSel = btn.getAttribute('data-currency') === getActiveCurrency();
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
        const existingCats = new Set(catSnap.docs.map(d => (d.data().name || '').trim().toLowerCase()));
        const existingPms = new Set(pmSnap.docs.map(d => (d.data().name || '').trim().toLowerCase()));
        const batch = writeBatch(db);
        let ops = 0;

        if (force || catSnap.empty) {
            DEFAULT_CATEGORIES.forEach((name, idx) => {
                if (!existingCats.has(name.toLowerCase())) {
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
                if (!existingPms.has(name.toLowerCase())) {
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
let showAllMonthTxs = false;
let _financeUpgradeEventsBound = false;

let currentEditFinanceTxId = null;
let currentTxType = 'expense';
let isNewFinanceTx = false;
let currentEditCategoryId = null;
let currentEditPaymentId = null;



document.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn) return;
    const action = actionBtn.getAttribute('data-action');
    if (action === 'openAddTransactionModal') {
        editingSubId = null;
        currentEditFinanceTxId = "tx_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
        isNewFinanceTx = true;
        currentTxType = 'expense';
        
        const typeRadios = document.querySelectorAll('input[name="tx-type"]');
        typeRadios.forEach(r => {
            if(r.value === 'expense') r.checked = true;
        });

        const amountReset = document.getElementById('tx-amount');
        if (amountReset) amountReset.value = '';
        const titleReset = document.getElementById('tx-title');
        if (titleReset) titleReset.value = '';
        const dateReset = document.getElementById('tx-date');
        if (dateReset) {
            dateReset.value = formatLocalDateYMD();
            if (typeof window.updateFinanceDateDisplay === 'function') window.updateFinanceDateDisplay();
        }
        const subCheck = document.getElementById('tx-is-subscription');
        if (subCheck) subCheck.checked = false;
        const noteEl = document.getElementById('tx-note');
        if (noteEl) noteEl.value = '';
        const hintEl = document.getElementById('tx-cat-suggest-hint');
        if (hintEl) hintEl.textContent = '';
        subDayManuallyChanged = false;
        syncSubscriptionDayFromDate(true);
        updateSubscriptionToggleVisibility();

        openModal('finance-add-tx-modal');
        setTimeout(() => applyRememberedTxSelections('expense'), 40);
    }
    else if (action === 'closeAddTransactionModal') { editingSubId = null; closeModal('finance-add-tx-modal'); }
    else if (action === 'openAddCategoryModal') {
        currentEditCategoryId = "cat_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
        openModal('finance-add-category-modal');
    }
    else if (action === 'closeAddCategoryModal') closeModal('finance-add-category-modal');
    else if (action === 'openAddPaymentMethodModal') {
        currentEditPaymentId = "pm_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
        openModal('finance-add-payment-modal');
    }
    else if (action === 'openFinanceSettingsModal') openModal('finance-settings-modal');
    else if (action === 'closeFinanceSettingsModal') closeModal('finance-settings-modal');
    else if (action === 'closeAddPaymentMethodModal') closeModal('finance-add-payment-modal');
    else if (action === 'resetFinanceData') resetFinanceData();
});

export function initFinance(uid) {
    currentUid = uid;
    loadSavedCurrency(uid);

    startFinanceListeners(uid);
    ensureDefaultFinanceOptions(uid, false);
    processActiveSubscriptions(uid);

    setupFinanceModals();
    setupFinanceUpgradeEvents();
}

function startFinanceListeners(uid) {
    if (!uid) return;

    // 1. Load Categories
    const categoriesRef = collection(db, "users", uid, "finance_categories");
    registerFirestoreListener('fin_cat', onSnapshot(categoriesRef, (snap) => {
        financeCategories = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderTransactions();
        renderTxModalOptions();
        if (typeof renderFinanceSettings !== "undefined") renderFinanceSettings();
        if (typeof renderFinanceDetail !== "undefined") renderFinanceDetail();
    }));

    // 2. Load Payment Methods
    const paymentMethodsRef = collection(db, "users", uid, "finance_payment_methods");
    registerFirestoreListener('fin_pm', onSnapshot(paymentMethodsRef, (snap) => {
        financePaymentMethods = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderTransactions();
        renderTxModalOptions();
        if (typeof renderFinanceSettings !== "undefined") renderFinanceSettings();
        if (typeof renderFinanceDetail !== "undefined") renderFinanceDetail();
    }));

    // 3. Load Transactions
    const txRef = collection(db, "users", uid, "finance_transactions");
    const q = query(txRef, orderBy("dateStr", "desc"), limit(100));

    registerFirestoreListener('fin_tx', onSnapshot(q, (snap) => {
        financeRecentTxs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        applyFinanceTransactions();
    }));
    listenFinanceMonths(uid, true);

    // 4. Load Monthly Subscriptions
    const subsRef = collection(db, "users", uid, "finance_subscriptions");
    registerFirestoreListener('fin_subs', onSnapshot(subsRef, (snap) => {
        financeSubscriptions = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderSubscriptions();
        renderUpcomingSubscriptions();
        if (typeof renderFinanceDetail !== "undefined") renderFinanceDetail();
    }));
}

function applyFinanceTransactions() {
    const byId = new Map();
    [...financeRecentTxs, ...financeMonthTxs].forEach(tx => byId.set(tx.id, tx));
    financeTransactions = [...byId.values()].sort((a, b) => {
        const byDate = String(b.dateStr || '').localeCompare(String(a.dateStr || ''));
        if (byDate !== 0) return byDate;
        return a.id < b.id ? 1 : -1; // Firestore'un azalan sıralamasıyla aynı
    });
    setSharedState('finance', financeTransactions);
    renderTransactions();
    renderTxModalOptions();
    renderFinanceSettings();
    renderFinanceDetail();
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

    const q = query(
        collection(db, "users", uid, "finance_transactions"),
        where("dateStr", ">=", startStr),
        orderBy("dateStr", "desc")
    );
    registerFirestoreListener('fin_tx_months', onSnapshot(q, (snap) => {
        financeMonthTxs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        applyFinanceTransactions();
    }));
}

function stopFinanceListeners() {
    unregisterFirestoreListener('fin_tx_months');
    financeMonthWindowStart = null;
    unregisterFirestoreListener('fin_cat');
    unregisterFirestoreListener('fin_pm');
    unregisterFirestoreListener('fin_tx');
    unregisterFirestoreListener('fin_subs');
}

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentUid) {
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
        }
    } else {
        stopFinanceListeners();
    }
});

export function clearFinance() {
    stopFinanceListeners();
    currentUid = null;
    financeCategories = [];
    financePaymentMethods = [];
    financeTransactions = [];
    financeRecentTxs = [];
    financeMonthTxs = [];
    financeSubscriptions = [];
    _defaultsSeededCheckDone = false;

    const subsList = document.getElementById("finance-subscriptions-list");
    if (subsList) subsList.innerHTML = "";

    const list = document.getElementById("finance-recent-transactions");
    if(list) list.innerHTML = "";
    const balance = document.getElementById("finance-total-balance");
    if(balance) balance.textContent = "₺0,00";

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
}

function setupFinanceModals() {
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

    // Payment Icon Selection
    const paymentIcons = document.querySelectorAll('.payment-icon-option');
    paymentIcons.forEach(iconEl => {
        iconEl.addEventListener('click', () => {
            paymentIcons.forEach(el => {
                el.classList.remove('selected');
                el.classList.remove('text-[#3B82F6]');
                el.classList.add('text-[#64748B]');
                el.style.boxShadow = 'var(--inset)';
            });
            iconEl.classList.add('selected');
            iconEl.classList.remove('text-[#64748B]');
            iconEl.classList.add('text-[#3B82F6]');
            iconEl.style.boxShadow = 'var(--raised)';
        });
    });

    // Save Payment Method
    const savePaymentBtn = document.getElementById('finance-save-payment-btn');
    if(savePaymentBtn) {
        savePaymentBtn.addEventListener('click', savePaymentMethod);
    }

    // Category Icon Selection
    const categoryIcons = document.querySelectorAll('.category-icon-option');
    categoryIcons.forEach(iconEl => {
        iconEl.addEventListener('click', () => {
            categoryIcons.forEach(el => {
                el.classList.remove('selected');
                el.classList.remove('text-[#3B82F6]');
                el.classList.add('text-[#64748B]');
                el.style.boxShadow = 'var(--inset)';
                const span = el.querySelector('.material-symbols-rounded');
                if(span) span.style.fontVariationSettings = "'FILL' 0";
            });
            iconEl.classList.add('selected');
            iconEl.classList.remove('text-[#64748B]');
            iconEl.classList.add('text-[#3B82F6]');
            iconEl.style.boxShadow = 'var(--raised)';
            const span = iconEl.querySelector('.material-symbols-rounded');
            if(span) span.style.fontVariationSettings = "'FILL' 1";
        });
    });

    // Category Color Selection
    const categoryColors = document.querySelectorAll('.category-color-option');
    categoryColors.forEach(colorEl => {
        colorEl.addEventListener('click', () => {
            categoryColors.forEach(el => {
                el.classList.remove('selected', 'ring-4', 'ring-primary-container', 'ring-offset-2', 'ring-offset-surface-container-lowest');
                el.innerHTML = '';
            });
            colorEl.classList.add('selected', 'ring-4', 'ring-primary-container', 'ring-offset-2', 'ring-offset-surface-container-lowest');
            colorEl.innerHTML = '<span class="material-symbols-rounded text-white">check</span>';
        });
    });

    // Save Category
    const saveCategoryBtn = document.getElementById('finance-save-category-btn');
    if(saveCategoryBtn) {
        saveCategoryBtn.addEventListener('click', saveCategory);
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
    if (delSubBackdrop) delSubBackdrop.addEventListener('click', () => closeModal('finance-sub-delete-modal'));
    if (delSubCancel) delSubCancel.addEventListener('click', () => closeModal('finance-sub-delete-modal'));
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

    if (hint) {
        if (isChecked) {
            const chosenDay = daySelect && daySelect.value ? parseInt(daySelect.value, 10) : new Date().getDate();
            hint.textContent = `Her ayın ${chosenDay}. günü`;
        } else {
            hint.textContent = 'Kapalı';
        }
    }
}


async function savePaymentMethod() {
    if(!currentUid) return;

    const nameEl = document.getElementById('method-name');
    const typeEl = document.querySelector('input[name="payment-type"]:checked');
    const iconEl = document.querySelector('.payment-icon-option.selected');

    if(!nameEl || !typeEl || !iconEl) return;

    const name = nameEl.value.trim();
    if(!name) {
        alert('Lütfen bir hesap/kart adı girin.');
        return;
    }

    const type = typeEl.value;
    const icon = iconEl.dataset.icon || 'account_balance';

    const saveBtn = document.getElementById('finance-save-payment-btn');
    const originalText = saveBtn.innerHTML;
    saveBtn.innerHTML = 'Kaydediliyor...';
    saveBtn.disabled = true;

    try {
        await setDoc(doc(db, "users", currentUid, "finance_payment_methods", currentEditPaymentId), {
            name,
            type,
            icon,
            createdAt: serverTimestamp()
        }, { merge: true });

        const wasEditingSub = Boolean(editingSubId);
        const wasSubActive = Boolean(subCheckEl && subCheckEl.checked);
        editingSubId = null;

        saveBtn.innerHTML = `<span class="material-symbols-rounded">check_circle</span> ${wasEditingSub ? 'Güncellendi!' : 'Eklendi!'}`;
        saveBtn.classList.add("bg-gradient-to-r", "from-neon-purple", "to-neon-blue-container", "text-white-container");
        if (wasEditingSub && wasSubActive) processActiveSubscriptions(currentUid);

        setTimeout(() => {
            saveBtn.innerHTML = originalText;
            saveBtn.classList.remove("bg-gradient-to-r", "from-neon-purple", "to-neon-blue-container", "text-white-container");
            saveBtn.disabled = false;

            // Clear inputs
            nameEl.value = '';

            closeModal('finance-add-payment-modal');
        }, 1000);
    } catch(err) {
        console.error(err);
        alert('Kaydedilirken hata oluştu.');
        saveBtn.innerHTML = originalText;
        saveBtn.disabled = false;
    }
}

function openModal(id) {
    openSheet(id);
}

function closeModal(id) {
    if (id === 'finance-add-tx-modal') {
        const subCheck = document.getElementById('tx-is-subscription');
        if (subCheck) subCheck.checked = false;
        subDayManuallyChanged = false;
        updateSubscriptionToggleVisibility();
    }
    closeSheet(id);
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
        const startYear = currentYear;
        const endYear = currentYear + 1;

        let html = '<div class="shrink-0" style="width: calc(50% - 60px);"></div>';
        const monthNames = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

        for (let y = startYear; y <= endYear; y++) {
            for (let m = 0; m < 12; m++) {
                // Change min-w-full to min-w-[120px] to allow swiping to see parts of adjacent months
                html += `
                <div class="min-w-[120px] shrink-0 flex justify-center items-center py-3 snap-center month-snap-item cursor-pointer" data-year="${y}" data-month="${m}">
                    <button class="month-btn whitespace-nowrap px-6 py-2 rounded-full bg-[#F7F9FF] text-xs font-bold text-[#64748B] transition-all" style="box-shadow: var(--raised);">
                        ${monthNames[m]}${y !== currentYear ? ' ' + y : ''}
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
        const y = parseInt(item.getAttribute("data-year"));
        const m = parseInt(item.getAttribute("data-month"));

        if (y === targetY && m === targetM) {
            btn.classList.remove('text-[#64748B]');
            btn.classList.add('text-[#3B82F6]');
            btn.style.boxShadow = "var(--inset)";
        } else {
            btn.classList.add('text-[#64748B]');
            btn.classList.remove('text-[#3B82F6]');
            btn.style.boxShadow = "var(--raised)";
        }
    });
}

function renderTransactions(isFromScroll = false) {
    if (!isFromScroll) renderMonthCarousel();

    const list = document.getElementById("finance-recent-transactions");
    const balanceEl = document.getElementById("finance-total-balance");
    const trendEl = document.getElementById("finance-monthly-trend");
    const ringEl = document.getElementById("finance-balance-ring");

    if(!list) return;

    const targetMonth = currentMainFinanceMonth.getMonth();
    const targetYear = currentMainFinanceMonth.getFullYear();

    const monthTxs = financeTransactions.filter(tx => {
        const d = new Date(tx.dateStr);
        return d.getMonth() === targetMonth && d.getFullYear() === targetYear;
    });

    let totalBalance = 0;
    let currentMonthBalance = 0;
    let currentMonthIncome = 0;
    let currentMonthExpense = 0;

    const barsContainer = document.getElementById("finance-expense-bars");
    let categoryExpenses = {};

    monthTxs.forEach(tx => {
        const val = parseFloat(tx.amount) || 0;
        const change = tx.type === 'income' ? val : -val;
        totalBalance += change;
        currentMonthBalance += change;

        if (tx.type === 'expense') {
            currentMonthExpense += val;
            if (!categoryExpenses[tx.categoryId]) categoryExpenses[tx.categoryId] = 0;
            categoryExpenses[tx.categoryId] += val;
        } else {
            currentMonthIncome += val;
        }
    });

    if (barsContainer) {
        if (currentMonthExpense === 0) {
            barsContainer.innerHTML = '<div class="text-sm text-[#64748B] italic">Henüz harcama yok.</div>';
        } else {
            const sortedCats = Object.keys(categoryExpenses).sort((a, b) => categoryExpenses[b] - categoryExpenses[a]);
            const colorClasses = [
                'linear-gradient(to right, #A855F7, #3B82F6)',
                'linear-gradient(to right, #3B82F6, #22C55E)',
                'linear-gradient(to right, #A855F7, #22C55E)'
            ];
            const textColors = ['text-[#A855F7]', 'text-[#3B82F6]', 'text-[#22C55E]'];

            barsContainer.innerHTML = sortedCats.slice(0, 4).map((catId, index) => {
                const amount = categoryExpenses[catId];
                const percentage = Math.round((amount / currentMonthExpense) * 100);
                const catObj = financeCategories.find(c => c.id === catId) || { name: 'Genel' };
                const bg = colorClasses[index % colorClasses.length];
                const txtCol = textColors[index % textColors.length];

                return `
                <div class="flex flex-col gap-2">
                    <div class="flex justify-between items-center">
                        <span class="text-sm font-bold text-[#1E293B]">${catObj.name}</span>
                        <span class="text-sm font-bold ${txtCol}">${percentage}%</span>
                    </div>
                    <div class="h-2 w-full bg-[#E0E5EC] rounded-full relative overflow-hidden" style="box-shadow: var(--inset);">
                        <div class="absolute inset-y-0 left-0 rounded-full" style="width: ${percentage}%; background: ${bg};"></div>
                    </div>
                </div>
                `;
            }).join('');
        }
    }

    if(balanceEl) {
        balanceEl.textContent = formatFinMoney(totalBalance);
    }

    if(trendEl) {
        if(currentMonthBalance > 0) {
            trendEl.innerHTML = `▲ +${formatFinMoney(currentMonthBalance)} Bu Ay`;
            trendEl.className = "text-[10px] font-bold text-[#22C55E]";
            trendEl.parentElement.className = "mt-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#22C55E]/10";
        } else if (currentMonthBalance < 0) {
            trendEl.innerHTML = `▼ ${formatFinMoney(currentMonthBalance)} Bu Ay`;
            trendEl.className = "text-[10px] font-bold text-red-500";
            trendEl.parentElement.className = "mt-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10";
        } else {
            trendEl.innerHTML = `Değişim Yok`;
            trendEl.className = "text-[10px] font-bold text-[#64748B]";
            trendEl.parentElement.className = "mt-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#64748B]/10";
        }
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

    if (monthTxs.length === 0) {
        list.innerHTML = `<div class="text-center text-[#64748B] text-sm py-4 font-medium">Henüz bir işlem bulunmuyor.</div>`;
        return;
    }

    list.innerHTML = "";
    const displayed = monthTxs.slice(0, 5);
    const monthNamesTr = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

    displayed.forEach(tx => {

        const cat = financeCategories.find(c => c.id === tx.categoryId) || { name: 'Genel', icon: 'payments', type: tx.type };
        const pm = tx.paymentMethodId ? financePaymentMethods.find(p => p.id === tx.paymentMethodId) : null;
        const pmBadgeHtml = pm ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-[#E0E5EC] text-[#64748B] font-medium truncate max-w-[80px]">${escapeHtml(pm.name)}</span>` : '';

        const isIncome = tx.type === 'income';
        const sign = isIncome ? "+" : "-";
        const valStr = formatFinMoney(tx.amount);

        const dateObj = new Date(tx.dateStr);
        const dateFormatted = !isNaN(dateObj.getTime()) ? (dateObj.getDate() + ' ' + monthNamesTr[dateObj.getMonth()]) : (tx.dateStr || '');

        const iconColor = isIncome ? 'text-[#22C55E]' : 'text-[#3B82F6]';
        const valColor = isIncome ? 'text-[#22C55E]' : 'text-[#3B82F6]';

        const wrapper = document.createElement('div');
        wrapper.className = "relative w-full shrink-0 mb-1";

        const actionsWrap = document.createElement('div');
        actionsWrap.className = "absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5 z-0";

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.title = 'Kopyala';
        copyBtn.className = "w-11 h-11 bg-[#3B82F6] rounded-2xl text-white flex items-center justify-center active:scale-95 transition-transform";
        copyBtn.innerHTML = `<span class="material-symbols-rounded text-lg">content_copy</span>`;
        copyBtn.onclick = (e) => {
            e.stopPropagation();
            openTxModalFromRecord(tx, true);
        };

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.title = 'Sil';
        delBtn.className = "w-11 h-11 bg-red-500 rounded-2xl text-white flex items-center justify-center active:bg-red-600 transition-colors";
        delBtn.innerHTML = `<span class="material-symbols-rounded text-lg">delete</span>`;
        delBtn.onclick = async (e) => {
            e.stopPropagation();
            try {
                const batch = writeBatch(db);
                batch.delete(doc(db, "users", currentUid, "finance_transactions", tx.id));
                
                const now = new Date();
                const targetMonth = now.getMonth();
                const targetYear = now.getFullYear();
                const currentMonthTxs = financeTransactions.filter(t => {
                    if (t.id === tx.id) return false;
                    if (!t.dateStr) return false;
                    const d = new Date(t.dateStr);
                    if (isNaN(d.getTime())) return false;
                    return d.getMonth() === targetMonth && d.getFullYear() === targetYear;
                });
                batch.set(getDailySummaryRef(currentUid), { monthlyBalance: calcBalance(currentMonthTxs) }, { merge: true });
                
                await batch.commit().catch(e => { console.error('DB Error:', e); alert('Veritabanı işlemi sırasında bir hata oluştu.'); throw e; });
            } catch(err) {
                console.error("Silme Hatası:", err);
            }
        };

        actionsWrap.appendChild(copyBtn);
        actionsWrap.appendChild(delBtn);

        const item = document.createElement('div');
        item.className = "relative flex items-center justify-between p-4 rounded-2xl bg-[#F7F9FF] z-10 transition-transform cursor-grab active:cursor-grabbing";
        item.style.boxShadow = "var(--raised)";
        item.innerHTML = `
            <div class="flex items-center gap-3 min-w-0 pointer-events-none">
                <div class="w-10 h-10 rounded-full bg-[#F7F9FF] flex items-center justify-center shrink-0" style="box-shadow: var(--inset);">
                    <span class="material-symbols-rounded ${iconColor}">${escapeHtml(cat.icon || 'category')}</span>
                </div>
                <div class="flex flex-col min-w-0">
                    <p class="text-sm font-bold text-[#1E293B] truncate">${escapeHtml(tx.title)}</p>
                    ${tx.note ? `<p class="text-[11px] text-[#64748B] truncate">${escapeHtml(tx.note)}</p>` : ''}
                    <div class="flex items-center gap-1.5 mt-0.5">
                        <p class="text-[11px] text-[#64748B] whitespace-nowrap">${escapeHtml(dateFormatted)}</p>
                        ${pmBadgeHtml}
                        ${tx.subscriptionId ? '<span class="text-[10px] font-semibold rounded" style="padding: 1px 6px; background-color: #3B82F61A; color: #3B82F6;">Sabit Gider</span>' : ''}
                    </div>
                </div>
            </div>
            <span class="font-bold ${valColor} whitespace-nowrap ml-2 pointer-events-none">${sign}${valStr}</span>
        `;

        let startX = 0;
        let currentX = 0;
        let isDragging = false;

        item.addEventListener('touchstart', (e) => {
            startX = e.touches[0].clientX;
            currentX = startX;
            isDragging = true;
            item.style.transition = 'none';
        }, {passive: true});

        item.addEventListener('touchmove', (e) => {
            if (!isDragging) return;
            currentX = e.touches[0].clientX;
            let diff = currentX - startX;
            if (diff > 0) diff = 0;
            if (diff < -112) diff = -112;
            item.style.transform = `translateX(${diff}px)`;
        }, {passive: true});

        item.addEventListener('touchend', () => {
            if (!isDragging) return;
            isDragging = false;
            item.style.transition = 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)';
            let diff = currentX - startX;
            if (diff < -45) {
                item.style.transform = `translateX(-108px)`;
                setTimeout(() => {
                    document.addEventListener('touchstart', function closeSwipe(evt) {
                        if (!wrapper.contains(evt.target)) {
                            item.style.transform = `translateX(0px)`;
                            document.removeEventListener('touchstart', closeSwipe);
                        }
                    }, {passive: true});
                }, 100);
            } else {
                item.style.transform = `translateX(0px)`;
            }
        });

        // Click to Edit
        item.addEventListener('click', (e) => {
            if (Math.abs(currentX - startX) < 5) {
                e.stopPropagation();
                openTxModalFromRecord(tx, false);
            }
        });

        wrapper.appendChild(actionsWrap);
        wrapper.appendChild(item);
        list.appendChild(wrapper);
    });
}

export function calcBalance(txs) {
    if(!txs) return 0;
    return txs.reduce((acc, tx) => {
        const val = parseFloat(tx.amount) || 0;
        return acc + (tx.type === 'income' ? val : -val);
    }, 0);
}


async function saveCategory() {
    if(!currentUid) return;

    const nameEl = document.getElementById('category-name');
    const iconEl = document.querySelector('.category-icon-option.selected');
    const colorEl = document.querySelector('.category-color-option.selected');

    if(!nameEl || !iconEl) return;

    const name = nameEl.value.trim();
    if(!name) {
        alert('Lütfen bir tür adı girin.');
        return;
    }

    const icon = iconEl.dataset.icon || 'receipt_long';
    const color = colorEl?.dataset?.color || "primary";

    const saveBtn = document.getElementById('finance-save-category-btn');
    const originalText = saveBtn.innerHTML;
    saveBtn.innerHTML = 'Kaydediliyor...';
    saveBtn.disabled = true;

    try {
        await setDoc(doc(db, "users", currentUid, "finance_categories", currentEditCategoryId), {
            name,
            icon,
            color,
            createdAt: serverTimestamp()
        }, { merge: true });

        const wasEditingSub = Boolean(editingSubId);
        const wasSubActive = Boolean(subCheckEl && subCheckEl.checked);
        editingSubId = null;

        saveBtn.innerHTML = `<span class="material-symbols-rounded">check_circle</span> ${wasEditingSub ? 'Güncellendi!' : 'Eklendi!'}`;
        saveBtn.classList.add("bg-gradient-to-r", "from-neon-purple", "to-neon-blue-container", "text-white-container");
        if (wasEditingSub && wasSubActive) processActiveSubscriptions(currentUid);

        setTimeout(() => {
            saveBtn.innerHTML = originalText;
            saveBtn.classList.remove("bg-gradient-to-r", "from-neon-purple", "to-neon-blue-container", "text-white-container");
            saveBtn.disabled = false;

            // Clear inputs
            nameEl.value = '';

            closeModal('finance-add-category-modal');
        }, 1000);
    } catch(err) {
        console.error(err);
        alert('Kaydedilirken hata oluştu.');
        saveBtn.innerHTML = originalText;
        saveBtn.disabled = false;
    }
}


export function renderTxModalOptions() {
    const catContainer = document.getElementById('tx-category-container');
    const pmContainer = document.getElementById('tx-payment-container');

    if (catContainer) {
        if (financeCategories.length === 0) {
            catContainer.innerHTML = '<div class="mzr-note">Ayarlardan harcama türü ekleyin.</div>';
        } else {
            catContainer.innerHTML = financeCategories.map((c, idx) => `
                <button type="button" class="tx-cat-btn mzr-chip ${idx === 0 ? 'selected is-on' : ''}" data-id="${escapeHtml(c.id)}">${escapeHtml(c.name)}</button>
            `).join('');

            catContainer.querySelectorAll('.tx-cat-btn').forEach(btn => {
                btn.addEventListener('click', () => selectCategoryBtnById(btn.dataset.id));
            });
        }
    }

    if (pmContainer) {
        if (financePaymentMethods.length === 0) {
            pmContainer.innerHTML = '<div class="mzr-note">Ayarlardan ödeme yöntemi ekleyin.</div>';
        } else {
            pmContainer.innerHTML = financePaymentMethods.map((p, idx) => `
                <button type="button" class="tx-pm-btn mzr-chip ${idx === 0 ? 'selected is-on' : ''}" data-id="${escapeHtml(p.id)}">${escapeHtml(p.name)}</button>
            `).join('');

            pmContainer.querySelectorAll('.tx-pm-btn').forEach(btn => {
                btn.addEventListener('click', () => selectPaymentBtnById(btn.dataset.id));
            });
        }
    }

    const dateInput = document.getElementById('tx-date');
    if(dateInput && !dateInput.value) {
        dateInput.value = formatLocalDateYMD();
    }
    if (typeof updateFinanceDateDisplay === 'function') updateFinanceDateDisplay();
}

window.updateFinanceDateDisplay = function() {
    const dateInput = document.getElementById('tx-date');
    const dateDisplay = document.getElementById('tx-date-display');
    if (dateInput && dateDisplay && dateInput.value) {
        const d = new Date(dateInput.value);
        const months = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
        dateDisplay.textContent = `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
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
        alert('Lütfen geçerli bir tutar girin (Sıfırdan büyük olmalıdır).');
        return;
    }
    if(amount > 999999999) {
        alert('Girdiğiniz tutar çok büyük.');
        return;
    }
    if(!title) {
        alert('Lütfen işlem adı girin.');
        return;
    }
    if (type === 'expense') {
        if(!activeCat) {
            alert('Lütfen bir harcama türü seçin.');
            return;
        }
        if(!activePm) {
            alert('Lütfen bir ödeme yöntemi seçin.');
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
        const normTitle = title.toLowerCase();
        const dup = financeTransactions.find(t =>
            t.dateStr === dateStr &&
            t.type === type &&
            Math.abs(parseFloat(t.amount || 0) - amount) < 0.01 &&
            (t.title || '').trim().toLowerCase() === normTitle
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

    const saveBtn = document.getElementById('finance-save-tx-btn');
    const originalText = saveBtn.innerHTML;
    saveBtn.innerHTML = 'Kaydediliyor...';
    saveBtn.disabled = true;

    try {
        const subCheckEl = document.getElementById('tx-is-subscription');
        const isEditingSub = Boolean(editingSubId);
        const createAsSubscription = Boolean(!isEditingSub && isNewFinanceTx && type === 'expense' && subCheckEl && subCheckEl.checked === true);
        const now = new Date();
        const targetMonth = now.getMonth();
        const targetYear = now.getFullYear();

        const batch = writeBatch(db);

        if (isEditingSub) {
            const subDayEl = document.getElementById('tx-subscription-day');
            const parsedSelectDay = subDayEl ? parseInt(subDayEl.value, 10) : NaN;
            const dateParts = (dateStr || '').split('-').map(Number);
            const fallbackDay = (dateParts.length === 3 && !isNaN(dateParts[2])) ? dateParts[2] : now.getDate();
            const dayOfMonth = (!isNaN(parsedSelectDay) && parsedSelectDay >= 1 && parsedSelectDay <= 31) ? parsedSelectDay : fallbackDay;
            const nextActive = Boolean(subCheckEl && subCheckEl.checked);
            batch.update(doc(db, "users", currentUid, "finance_subscriptions", editingSubId), {
                title,
                amount,
                categoryId,
                paymentMethodId,
                dayOfMonth,
                startDateStr: dateStr,
                note,
                active: nextActive,
                updatedAt: serverTimestamp()
            });
        } else if (createAsSubscription) {
            const subId = "sub_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
            const subDayEl = document.getElementById('tx-subscription-day');
            const parsedSelectDay = subDayEl ? parseInt(subDayEl.value, 10) : NaN;
            const dateParts = (dateStr || '').split('-').map(Number);
            const fallbackDay = (dateParts.length === 3 && !isNaN(dateParts[2])) ? dateParts[2] : now.getDate();
            const dayOfMonth = (!isNaN(parsedSelectDay) && parsedSelectDay >= 1 && parsedSelectDay <= 31) ? parsedSelectDay : fallbackDay;
            const occurrences = getPendingSubscriptionOccurrences({
                startDateStr: dateStr,
                dayOfMonth,
                lastGeneratedMonth: null,
                todayDate: now,
                maxMonths: 24
            });

            const lastGeneratedMonth = occurrences.length > 0 ? occurrences[occurrences.length - 1].monthKey : null;
            batch.set(doc(db, "users", currentUid, "finance_subscriptions", subId), {
                title,
                amount,
                categoryId,
                paymentMethodId,
                dayOfMonth,
                startDateStr: dateStr,
                active: true,
                lastGeneratedMonth,
                createdAt: serverTimestamp()
            });

            const currentMonthGenerated = [];
            occurrences.forEach(({ monthKey, dateStr: occDateStr }) => {
                const txDocId = `sub_${subId}_${monthKey}`;
                const genTxData = {
                    title,
                    amount,
                    type: 'expense',
                    categoryId,
                    paymentMethodId,
                    dateStr: occDateStr,
                    subscriptionId: subId,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                };
                batch.set(doc(db, "users", currentUid, "finance_transactions", txDocId), genTxData, { merge: true });

                const occParts = occDateStr.split('-').map(Number);
                if (occParts[0] === targetYear && (occParts[1] - 1) === targetMonth) {
                    currentMonthGenerated.push({ id: txDocId, ...genTxData });
                }
            });

            if (currentMonthGenerated.length > 0) {
                const currentMonthTxs = financeTransactions.filter(tx => {
                    if (!tx.dateStr) return false;
                    const d = new Date(tx.dateStr);
                    if (isNaN(d.getTime())) return false;
                    return d.getMonth() === targetMonth && d.getFullYear() === targetYear;
                });
                currentMonthGenerated.forEach(g => {
                    if (!currentMonthTxs.some(t => t.id === g.id)) currentMonthTxs.push(g);
                });
                batch.set(getDailySummaryRef(currentUid), { monthlyBalance: calcBalance(currentMonthTxs) }, { merge: true });
            }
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

            const currentMonthTxs = financeTransactions.filter(tx => {
                if (tx.id === currentEditFinanceTxId) return false;
                if (!tx.dateStr) return false;
                const d = new Date(tx.dateStr);
                if (isNaN(d.getTime())) return false;
                return d.getMonth() === targetMonth && d.getFullYear() === targetYear;
            });

            const txDate = new Date(txData.dateStr);
            if (!isNaN(txDate.getTime()) && txDate.getMonth() === targetMonth && txDate.getFullYear() === targetYear) {
                currentMonthTxs.push({ id: currentEditFinanceTxId, ...txData });
            }
            batch.set(getDailySummaryRef(currentUid), { monthlyBalance: calcBalance(currentMonthTxs) }, { merge: true });
        }
        
        let dbPromise = batch.commit();
        
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('OFFLINE_TIMEOUT')), 6000));
        
        try {
            await Promise.race([dbPromise, timeoutPromise]);
            isNewFinanceTx = false; // Sonraki kaydetmeler update olur
        } catch (err) {
            if (err.message === 'OFFLINE_TIMEOUT') {
                alert("Çevrimdışısın. İşlem cihaza kaydedildi, bağlantı geldiğinde senkronize edilecek.");
                isNewFinanceTx = false;
            } else {
                console.error('DB Error:', err); 
                alert('Veritabanı işlemi sırasında bir hata oluştu.'); 
                throw err;
            }
        }

        const wasEditingSub = Boolean(editingSubId);
        const wasSubActive = Boolean(subCheckEl && subCheckEl.checked);
        editingSubId = null;

        saveBtn.innerHTML = `<span class="material-symbols-rounded">check_circle</span> ${wasEditingSub ? 'Güncellendi!' : 'Eklendi!'}`;
        saveBtn.classList.add("bg-gradient-to-r", "from-neon-purple", "to-neon-blue-container", "text-white-container");
        if (wasEditingSub && wasSubActive) processActiveSubscriptions(currentUid);

        setTimeout(() => {
            saveBtn.innerHTML = originalText;
            saveBtn.classList.remove("bg-gradient-to-r", "from-neon-purple", "to-neon-blue-container", "text-white-container");
            saveBtn.disabled = false;

            // Clear inputs
            amountEl.value = '';
            titleEl.value = '';
            const noteReset = document.getElementById('tx-note');
            if (noteReset) noteReset.value = '';
            const hintReset = document.getElementById('tx-cat-suggest-hint');
            if (hintReset) hintReset.textContent = '';
            const subCheckReset = document.getElementById('tx-is-subscription');
            if (subCheckReset) subCheckReset.checked = false;
            subDayManuallyChanged = false;
            updateSubscriptionToggleVisibility();

            closeModal('finance-add-tx-modal');
        }, 1000);
    } catch(err) {
        console.error(err);
        alert('Kaydedilirken hata oluştu.');
        saveBtn.innerHTML = originalText;
        saveBtn.disabled = false;
    }
}


let currentDetailDate = new Date();

const MONTH_NAMES = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const DAY_NAMES = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];

const sumAmounts = (txs) => txs.reduce((sum, tx) => sum + parseFloat(tx.amount || 0), 0);

function txsOfMonth(year, month) {
    return financeTransactions.filter(tx => {
        const d = new Date(tx.dateStr);
        return d.getMonth() === month && d.getFullYear() === year;
    });
}

// Giderleri bir alana göre toplar: [{ id, name, icon, amount }] büyükten küçüğe
function groupExpenses(expenses, field, source) {
    const sums = new Map();
    expenses.forEach(tx => sums.set(tx[field], (sums.get(tx[field]) || 0) + parseFloat(tx.amount || 0)));
    return [...sums].map(([id, amount]) => {
        const item = source.find(s => s.id === id);
        return { id, amount, name: item?.name || 'Genel', icon: item?.icon || 'category' };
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
    setHtml(monthSelectorEl, `
        ${stepBtn(-1, 'chevron_left', 'Önceki ay')}
        <b aria-live="polite">${MONTH_NAMES[targetMonth]} ${targetYear}</b>
        ${stepBtn(1, 'chevron_right', 'Sonraki ay')}`);

    const monthTxs = txsOfMonth(targetYear, targetMonth);
    const incomes = monthTxs.filter(tx => tx.type === 'income');
    const expenses = monthTxs.filter(tx => tx.type === 'expense');
    const prevExpenses = txsOfMonth(prevD.getFullYear(), prevD.getMonth()).filter(tx => tx.type === 'expense');

    const totalIncome = sumAmounts(incomes);
    const totalExpense = sumAmounts(expenses);
    const prevExp = sumAmounts(prevExpenses);
    const netTotal = totalIncome - totalExpense;

    const isCurrentMonth = targetYear === now.getFullYear() && targetMonth === now.getMonth();
    const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    const elapsedDays = isCurrentMonth ? Math.max(1, now.getDate()) : daysInTargetMonth;

    // 1. Özet
    setHtml(document.getElementById('fd-monthly-status'), heroHtml({ net: netTotal, income: totalIncome, expense: totalExpense, fmt: formatTL }));

    // 2. Harcama akışı: bu ay ile önceki ay gün gün
    const isFuture = new Date(targetYear, targetMonth, 1) > now;
    const lastTxDay = expenses.reduce((m, tx) => Math.max(m, Number(String(tx.dateStr).slice(8, 10)) || 0), 0);
    const daysInPrevMonth = new Date(targetYear, targetMonth, 0).getDate();
    const curCum = cumulative(expenses, isFuture ? lastTxDay : Math.max(elapsedDays, lastTxDay));
    const prevCum = cumulative(prevExpenses, daysInPrevMonth);
    const compact = new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumFractionDigits: 1 });
    renderFlow(document.getElementById('fd-flow'), {
        cur: curCum, prev: prevCum, days: Math.max(daysInTargetMonth, daysInPrevMonth),
        curName: MONTH_NAMES[targetMonth], prevName: MONTH_NAMES[prevD.getMonth()],
        fmt: formatTL, fmtShort: (v) => `${CURRENCY_SYMBOLS[getActiveCurrency()] || '₺'}${compact.format(v)}`
    });

    const deltaEl = document.getElementById('fd-flow-delta');
    if (deltaEl) {
        const samePeriodPrev = curCum.length ? prevCum[Math.min(curCum.length, prevCum.length) - 1] : 0;
        const spent = curCum[curCum.length - 1] || 0;
        const diff = samePeriodPrev > 0 && spent > 0 ? Math.round(((spent - samePeriodPrev) / samePeriodPrev) * 100) : null;
        deltaEl.classList.toggle('hidden', diff === null);
        deltaEl.classList.toggle('is-good', diff !== null && diff <= 0);
        deltaEl.classList.toggle('is-bad', diff !== null && diff > 0);
        deltaEl.textContent = diff === null ? '' : diff === 0 ? 'Geçen ayla aynı' : `%${Math.abs(diff)} daha ${diff > 0 ? 'fazla' : 'az'}`;
    }

    // 3. Göstergeler
    const savingsRate = totalIncome > 0 ? Math.round(((totalIncome - totalExpense) / totalIncome) * 100) : null;
    const fixedExpense = sumAmounts(expenses.filter(tx => Boolean(tx.subscriptionId)));
    const fixedPct = totalExpense > 0 ? Math.round((fixedExpense / totalExpense) * 100) : 0;
    const variablePct = totalExpense > 0 ? Math.max(0, 100 - fixedPct) : 0;

    let fourth;
    if (isCurrentMonth) {
        // Ay sonu tahmini: bu ay henüz işlenmemiş sabit giderler düşülür
        const curMonthKey = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}`;
        const todayDay = now.getDate();
        const remaining = financeSubscriptions.filter(s =>
            s.active !== false && s.lastGeneratedMonth !== curMonthKey && (parseInt(s.dayOfMonth, 10) || 1) >= todayDay);
        const remainingFixed = sumAmounts(remaining);
        const projected = netTotal - remainingFixed;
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

    // 4. Harcama dağılımı ve ödeme yöntemleri
    renderDonut(document.getElementById('fd-category-distribution'), {
        items: groupExpenses(expenses, 'categoryId', financeCategories),
        order: financeCategories.map(c => c.id), total: totalExpense, fmt: formatTL
    });
    const methods = groupExpenses(expenses, 'paymentMethodId', financePaymentMethods);
    setHtml(document.getElementById('fd-payment-methods'), methods.length ? barsHtml(methods, totalExpense, formatTL) : emptyNote('Harcama bulunmuyor.'));

    // 5. En yüksek 3 harcama
    const catOf = (tx) => financeCategories.find(c => c.id === tx.categoryId) || { name: 'Genel', icon: 'payments' };
    const top3 = [...expenses].sort((a, b) => parseFloat(b.amount || 0) - parseFloat(a.amount || 0)).slice(0, 3);
    setHtml(document.getElementById('fd-top-expenses'), top3.length ? top3.map(tx => {
        const cat = catOf(tx);
        const d = new Date(tx.dateStr);
        return rowHtml({ iconName: cat.icon || 'payments', title: tx.title, sub: `${cat.name} • ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`, amount: formatTL(tx.amount || 0) });
    }).join('') : emptyNote('Harcama bulunmuyor.'));

    // 6. İşlemler: arama ve filtre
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

    const searchQ = (txFilterSearch || '').trim().toLowerCase();
    const filtered = monthTxs.filter(tx => {
        if (txFilterType !== 'all' && tx.type !== txFilterType) return false;
        if (txFilterCategory !== 'all' && tx.categoryId !== txFilterCategory) return false;
        if (searchQ) {
            const cat = financeCategories.find(c => c.id === tx.categoryId);
            const pm = financePaymentMethods.find(p => p.id === tx.paymentMethodId);
            const hay = `${tx.title || ''} ${tx.note || ''} ${cat ? cat.name : ''} ${pm ? pm.name : ''}`.toLowerCase();
            if (!hay.includes(searchQ)) return false;
        }
        return true;
    });

    const signed = (val) => `${val > 0 ? '+' : ''}${formatFinMoney(val)}`;
    const summaryEl = document.getElementById('finance-tx-filter-summary');
    if (summaryEl) {
        summaryEl.textContent = filtered.length === 0 ? '0 işlem' : `${filtered.length} işlem • ${signed(calcBalance(filtered))}`;
    }

    const byDay = new Map();
    [...filtered].sort((a, b) => String(b.dateStr).localeCompare(String(a.dateStr))).forEach(tx => {
        const key = String(tx.dateStr).slice(0, 10);
        if (!byDay.has(key)) byDay.set(key, []);
        byDay.get(key).push(tx);
    });
    setHtml(document.getElementById('fd-tx-list'), byDay.size === 0 ? `<div class="mzr-group">${emptyNote('Kayıt yok.')}</div>` : [...byDay.values()].map(txs => {
        const d = new Date(txs[0].dateStr);
        return `
            <div class="fin-day">
                <h4><span>${d.getDate()} ${MONTH_NAMES[d.getMonth()]}, ${DAY_NAMES[d.getDay()]}</span><span>${escapeHtml(signed(calcBalance(txs)))}</span></h4>
                <div class="mzr-group">${txs.map(tx => {
                    const isIncome = tx.type === 'income';
                    const pm = financePaymentMethods.find(p => p.id === tx.paymentMethodId);
                    const cat = catOf(tx);
                    return rowHtml({
                        iconName: isIncome ? 'trending_up' : (cat.icon || 'payments'),
                        title: tx.title,
                        sub: [isIncome ? 'Gelir' : cat.name, pm?.name, tx.note].filter(Boolean).join(' • '),
                        amount: `${isIncome ? '+' : '-'}${formatFinMoney(tx.amount)}`,
                        income: isIncome
                    });
                }).join('')}</div>
            </div>`;
    }).join(''));
}
window.changeDetailMonth = function(dir) {
    // Ayın 1'ine sabitle: 29-31'inde setMonth kısa ayları atlıyor
    currentDetailDate = new Date(currentDetailDate.getFullYear(), currentDetailDate.getMonth() + dir, 1);
    listenFinanceMonths(currentUid);
    renderFinanceDetail();
};


// ==================== METAL PRICES ====================

async function fetchMetalPrices() {
    const goldPriceEl = document.getElementById('metal-gold-price');
    const goldChangeEl = document.getElementById('metal-gold-change');
    const silverPriceEl = document.getElementById('metal-silver-price');
    const silverChangeEl = document.getElementById('metal-silver-change');

    if (!goldPriceEl || !silverPriceEl) return;

    // Show loading state
    goldPriceEl.textContent = '...';
    silverPriceEl.textContent = '...';

    try {
        // 1. Check Firestore cache first
        const cacheRef = doc(db, 'app', 'metalPrices');
        let cacheSnap = null;
        try {
            cacheSnap = await getDoc(cacheRef);
        } catch(e) {
            console.warn('Firestore cache read error, falling back to API:', e);
        }

        if (cacheSnap && cacheSnap.exists()) {
            const cached = cacheSnap.data();
            const cachedAt = cached.updatedAt?.toDate ? cached.updatedAt.toDate() : new Date(cached.updatedAt);
            const now = new Date();
            const diffMs = now - cachedAt;
            const THIRTY_MIN = 30 * 60 * 1000;

            if (diffMs < THIRTY_MIN && cached.gold && cached.silver) {
                // Cache is still fresh, use it
                renderMetalPrices(cached.gold, cached.silver);
                return;
            }
        }

        // 2. Cache expired or missing — fetch from CollectAPI
        if (!cachedCollectApiKey) {
            try {
                const keySnap = await getDoc(doc(db, 'app_config', 'keys'));
                if (keySnap.exists() && keySnap.data().collectApiKey) {
                    cachedCollectApiKey = keySnap.data().collectApiKey;
                } else {
                    throw new Error('CollectAPI key not found in app_config');
                }
            } catch (e) {
                console.error("Failed to fetch CollectAPI key:", e);
                return;
            }
        }

        const response = await fetch('https://api.collectapi.com/economy/goldPrice', {
            method: 'GET',
            headers: {
                'authorization': 'apikey ' + cachedCollectApiKey,
                'content-type': 'application/json'
            }
        });

        if (!response.ok) {
            throw new Error('API response: ' + response.status);
        }

        const data = await response.json();

        if (!data.success || !data.result) {
            throw new Error('API returned unsuccessful result');
        }

        // 3. Find gram altın and gram gümüş from result array
        let goldData = null;
        let silverData = null;

        for (const item of data.result) {
            const name = (item.name || '').toLowerCase();
            if (name.includes('gram') && name.includes('altın') && !name.includes('çeyrek') && !name.includes('yarım') && !name.includes('tam') && !name.includes('18') && !name.includes('14') && !name.includes('22')) {
                goldData = {
                    price: parseFloat(item.buying || item.selling || 0),
                    change: parseFloat(item.changeRate || 0)
                };
            }
            if (name.includes('gümüş')) {
                silverData = {
                    price: parseFloat(item.buying || item.selling || 0),
                    change: parseFloat(item.changeRate || 0)
                };
            }
        }

        // Fallback: if we didn't find exact match, try by index or broader match
        if (!goldData) {
            const gramAltin = data.result.find(i => (i.name || '').toLowerCase().includes('gram'));
            if (gramAltin) {
                goldData = {
                    price: parseFloat(gramAltin.buying || gramAltin.selling || 0),
                    change: parseFloat(gramAltin.changeRate || 0)
                };
            }
        }

        if (!goldData || !silverData) {
            throw new Error('Could not find gold/silver data in API response');
        }

        // 4. Write to Firestore cache (shared, not user-specific)
        try {
            await setDoc(cacheRef, {
                gold: goldData,
                silver: silverData,
                updatedAt: new Date()
            });
        } catch (cacheErr) {
            console.warn('Metal prices cache write failed (Firestore rules may need update):', cacheErr.message);
        }

        // 5. Render
        renderMetalPrices(goldData, silverData);

    } catch (err) {
        console.warn('Metal prices fetch failed:', err.message);
        if (goldPriceEl) goldPriceEl.textContent = 'Alınamıyor';
        if (silverPriceEl) silverPriceEl.textContent = 'Alınamıyor';
        if (goldChangeEl) goldChangeEl.textContent = '';
        if (silverChangeEl) silverChangeEl.textContent = '';
    }
}

function renderMetalPrices(gold, silver) {
    const goldPriceEl = document.getElementById('metal-gold-price');
    const goldChangeEl = document.getElementById('metal-gold-change');
    const silverPriceEl = document.getElementById('metal-silver-price');
    const silverChangeEl = document.getElementById('metal-silver-change');

    if (!goldPriceEl || !silverPriceEl) return;

    // Format prices
    const formatPrice = (val) => {
        if (!val || isNaN(val)) return '—';
        return new Intl.NumberFormat('tr-TR', { style: 'decimal', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(val) + ' TL';
    };

    goldPriceEl.textContent = formatPrice(gold.price);
    silverPriceEl.textContent = formatPrice(silver.price);

    // Format change percentages
    const formatChange = (el, val) => {
        if (!el) return;
        if (val === undefined || val === null || isNaN(val)) {
            el.textContent = '';
            return;
        }
        const abs = Math.abs(val).toFixed(1);
        if (val > 0) {
            el.textContent = `▲ ${abs}%`;
            el.className = 'text-label-sm font-label-sm font-bold text-neon-blue';
        } else if (val < 0) {
            el.textContent = `▼ ${abs}%`;
            el.className = 'text-label-sm font-label-sm font-bold text-error';
        } else {
            el.textContent = `— ${abs}%`;
            el.className = 'text-label-sm font-label-sm font-bold text-on-surface-variant';
        }
    };

    formatChange(goldChangeEl, gold.change);
    formatChange(silverChangeEl, silver.change);
}

async function resetFinanceData() {
    if (!currentUid) return;
    if (!await showConfirm('Tüm finans verilerin (kategoriler, ödeme yöntemleri ve işlemler) kalıcı olarak silinecek. Bu işlem geri alınamaz.', { title: 'Finans verilerini sıfırla', ok: 'Sıfırla' })) return;

    try {
        const batch = writeBatch(db);

        // Delete all transactions
        const txsRef = collection(db, "users", currentUid, "finance_transactions");
        const txsSnap = await getDocs(txsRef);
        txsSnap.forEach(docSnap => batch.delete(docSnap.ref));

        // Delete all payment methods
        const methodsRef = collection(db, "users", currentUid, "finance_payment_methods");
        const methodsSnap = await getDocs(methodsRef);
        methodsSnap.forEach(docSnap => batch.delete(docSnap.ref));

        // Delete all categories
        const catsRef = collection(db, "users", currentUid, "finance_categories");
        const catsSnap = await getDocs(catsRef);
        catsSnap.forEach(docSnap => batch.delete(docSnap.ref));

        await batch.commit();
        alert('Finans verileriniz başarıyla sıfırlandı.');
        // After deletion, the onSnapshot listeners will automatically trigger an empty render
    } catch(err) {
        console.error('Reset error:', err);
        alert('Sıfırlama işlemi sırasında bir hata oluştu.');
    }
}

export function renderFinanceSettings() {
    syncCurrencyUI();
    const catContainer = document.getElementById('settings-category-list');
    const pmContainer = document.getElementById('settings-payment-list');

    const buildChip = ({ name, confirmMsg, errorMsg, onDelete }) => {
        const chip = document.createElement('div');
        chip.className = 'mzr-chip has-remove';
        chip.innerHTML = `
            <span>${escapeHtml(name)}</span>
            <button type="button" class="chip-del-btn" aria-label="${escapeHtml(name)} sil"><span class="material-symbols-rounded">close</span></button>
        `;
        const delBtn = chip.querySelector('.chip-del-btn');
        if (delBtn) {
            delBtn.onclick = async () => {
                if (!await showConfirm(confirmMsg)) return;
                try {
                    await onDelete();
                } catch (e) {
                    console.error("Silme Hatası", e);
                    alert(errorMsg);
                }
            };
        }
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
                    confirmMsg: `'${cat.name}' harcama türü silinsin mi?`,
                    errorMsg: "Harcama türü silinirken bir hata oluştu.",
                    onDelete: () => deleteDoc(doc(db, "users", currentUid, "finance_categories", cat.id))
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
                    confirmMsg: `'${pm.name}' ödeme yöntemi silinsin mi?`,
                    errorMsg: "Ödeme yöntemi silinirken bir hata oluştu.",
                    onDelete: () => deleteDoc(doc(db, "users", currentUid, "finance_payment_methods", pm.id))
                }));
            });
        }
    }
}

// ==========================================
// AYLIK ABONELİK GİDERLERİ (ÜRETİM VE YÖNETİM)
// ==========================================
async function processActiveSubscriptions(uid) {
    if (!uid || isGeneratingSubscriptions) return;
    isGeneratingSubscriptions = true;
    try {
        const subsQ = query(
            collection(db, "users", uid, "finance_subscriptions"),
            where("active", "==", true)
        );
        const subsSnap = await getDocs(subsQ);
        if (subsSnap.empty) return;

        const now = new Date();
        const curYear = now.getFullYear();
        const curMonth0 = now.getMonth();
        let generatedInCurrentMonth = false;

        for (const subDoc of subsSnap.docs) {
            const sub = { id: subDoc.id, ...subDoc.data() };
            const occurrences = getPendingSubscriptionOccurrences({
                startDateStr: sub.startDateStr,
                dayOfMonth: sub.dayOfMonth,
                lastGeneratedMonth: sub.lastGeneratedMonth || null,
                todayDate: now,
                maxMonths: 24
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
                    subscriptionId: sub.id,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                }, { merge: true });

                const parts = dateStr.split('-').map(Number);
                if (parts[0] === curYear && (parts[1] - 1) === curMonth0) {
                    generatedInCurrentMonth = true;
                }
            }

            batch.update(doc(db, "users", uid, "finance_subscriptions", sub.id), {
                lastGeneratedMonth: occurrences[occurrences.length - 1].monthKey
            });

            await batch.commit();
        }

        // Yalnızca mevcut aya ait yeni abonelik gideri üretildiyse Dashboard özetini güncelle
        // (geçmiş ay üretimleri bugünün özetini bozmaz)
        if (generatedInCurrentMonth) {
            const monthStartStr = formatLocalDateYMD(new Date(curYear, curMonth0, 1));
            const monthEndStr = formatLocalDateYMD(new Date(curYear, curMonth0 + 1, 0));
            const monthSnap = await getDocs(query(
                collection(db, "users", uid, "finance_transactions"),
                where("dateStr", ">=", monthStartStr),
                where("dateStr", "<=", monthEndStr)
            ));
            const monthTxs = monthSnap.docs.map(d => ({ id: d.id, ...d.data() }));
            await setDoc(getDailySummaryRef(uid), { monthlyBalance: calcBalance(monthTxs) }, { merge: true });
        }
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
        const activeCount = financeSubscriptions.filter(s => s.active !== false).length;
        countEl.textContent = String(activeCount);
    }

    if (financeSubscriptions.length === 0) {
        listEl.innerHTML = emptyNote('Henüz aylık sabit gider yok.');
        return;
    }

    const now = new Date();
    const sorted = [...financeSubscriptions].sort((a, b) => Number(b.active !== false) - Number(a.active !== false) || (a.dayOfMonth || 1) - (b.dayOfMonth || 1));

    listEl.innerHTML = '';
    sorted.forEach(sub => {
        const isActive = sub.active !== false;
        const cat = financeCategories.find(c => c.id === sub.categoryId) || { icon: 'receipt_long' };
        const pm = financePaymentMethods.find(p => p.id === sub.paymentMethodId);
        const nextDateStr = isActive ? getNextSubscriptionDateStr({
            startDateStr: sub.startDateStr,
            dayOfMonth: sub.dayOfMonth,
            lastGeneratedMonth: sub.lastGeneratedMonth || null,
            todayDate: now
        }) : '';
        const nextLabel = isActive
            ? (nextDateStr ? `Sonraki: ${formatDate(nextDateStr, { day: 'numeric', month: 'short' })}` : '')
            : 'Pasif';
        const subMetaParts = [`Her ayın ${Number(sub.dayOfMonth || 1)}. günü`];
        if (pm?.name) subMetaParts.push(pm.name);
        if (nextLabel) subMetaParts.push(nextLabel);

        const card = document.createElement('div');
        card.className = `fin-row ${isActive ? '' : 'is-off'}`;
        card.innerHTML = `
            <span class="fin-badge is-purple"><span class="material-symbols-rounded">${escapeHtml(cat.icon || 'receipt_long')}</span></span>
            <span class="fin-row-text"><b>${escapeHtml(sub.title || 'Sabit Gider')}</b><small>${escapeHtml(subMetaParts.join(' • '))}</small></span>
            <strong>${formatFinMoney(Number(sub.amount) || 0, false)}</strong>
            <button type="button" class="sub-edit-btn fin-act" aria-label="Düzenle"><span class="material-symbols-rounded">edit</span></button>
            <button type="button" class="sub-delete-btn fin-act is-red" aria-label="Sil"><span class="material-symbols-rounded">delete</span></button>
        `;

        const editBtn = card.querySelector('.sub-edit-btn');
        if (editBtn) {
            editBtn.onclick = () => openEditSubscriptionModal(sub);
        }

        const delBtn = card.querySelector('.sub-delete-btn');
        if (delBtn) {
            delBtn.onclick = () => {
                if (!currentUid) return;
                pendingDeleteSubId = sub.id;
                const descEl = document.getElementById('finance-sub-delete-desc');
                if (descEl) descEl.textContent = `"${sub.title || 'Sabit Gider'}" için silme yöntemini seçin.`;
                openModal('finance-sub-delete-modal');
            };
        }

        listEl.appendChild(card);
    });
}

function openEditSubscriptionModal(sub) {
    if (!sub || !currentUid) return;
    editingSubId = sub.id;
    isNewFinanceTx = false;
    currentTxType = 'expense';

    const typeRadios = document.querySelectorAll('input[name="tx-type"]');
    typeRadios.forEach(r => {
        r.checked = (r.value === 'expense');
    });

    const amountEl = document.getElementById('tx-amount');
    const titleEl = document.getElementById('tx-title');
    const dateEl = document.getElementById('tx-date');
    const noteEl = document.getElementById('tx-note');
    const hintEl = document.getElementById('tx-cat-suggest-hint');
    const subCheck = document.getElementById('tx-is-subscription');
    const subDayEl = document.getElementById('tx-subscription-day');

    if (amountEl) amountEl.value = Number(sub.amount) || '';
    if (titleEl) titleEl.value = sub.title || '';
    if (dateEl) {
        dateEl.value = sub.startDateStr || formatLocalDateYMD();
        if (typeof window.updateFinanceDateDisplay === 'function') window.updateFinanceDateDisplay();
    }
    if (noteEl) noteEl.value = sub.note || '';
    if (hintEl) hintEl.textContent = '';

    renderTxModalOptions();
    if (sub.categoryId) selectCategoryBtnById(sub.categoryId);
    if (sub.paymentMethodId) selectPaymentBtnById(sub.paymentMethodId);

    if (subCheck) subCheck.checked = sub.active !== false;
    subDayManuallyChanged = true;
    updateSubscriptionToggleVisibility();
    if (subDayEl) {
        subDayEl.value = String(Math.min(31, Math.max(1, parseInt(sub.dayOfMonth, 10) || 1)));
    }

    openModal('finance-add-tx-modal');
}

async function executeDeleteSubscription(deleteGeneratedTxs) {
    if (!currentUid || !pendingDeleteSubId) return;
    const subId = pendingDeleteSubId;
    pendingDeleteSubId = null;
    closeModal('finance-sub-delete-modal');

    try {
        if (!deleteGeneratedTxs) {
            await deleteDoc(doc(db, "users", currentUid, "finance_subscriptions", subId));
            return;
        }

        const txSnap = await getDocs(query(
            collection(db, "users", currentUid, "finance_transactions"),
            where("subscriptionId", "==", subId)
        ));
        const deletedIds = new Set();
        const refsToDelete = [];
        txSnap.forEach(d => {
            deletedIds.add(d.id);
            refsToDelete.push(d.ref);
        });
        refsToDelete.push(doc(db, "users", currentUid, "finance_subscriptions", subId));

        // 400'lük writeBatch parçalarıyla sil
        const CHUNK_SIZE = 400;
        for (let i = 0; i < refsToDelete.length; i += CHUNK_SIZE) {
            const batch = writeBatch(db);
            const slice = refsToDelete.slice(i, i + CHUNK_SIZE);
            slice.forEach(ref => batch.delete(ref));
            await batch.commit();
        }

        // Mevcut manuel silme yolundaki (finance.js:604-614) aynı aylık bakiye güncellemesi
        const now = new Date();
        const targetMonth = now.getMonth();
        const targetYear = now.getFullYear();
        const currentMonthTxs = financeTransactions.filter(t => {
            if (deletedIds.has(t.id)) return false;
            if (!t.dateStr) return false;
            const d = new Date(t.dateStr);
            if (isNaN(d.getTime())) return false;
            return d.getMonth() === targetMonth && d.getFullYear() === targetYear;
        });
        await setDoc(getDailySummaryRef(currentUid), { monthlyBalance: calcBalance(currentMonthTxs) }, { merge: true });
    } catch (err) {
        console.error("Abonelik silme hatası:", err);
        alert("Sabit gider silinirken bir hata oluştu.");
    }
}

window.exportFinanceCsv = function() {
    const targetMonth = currentDetailDate.getMonth();
    const targetYear = currentDetailDate.getFullYear();
    const monthTxs = financeTransactions.filter(tx => {
        if (!tx.dateStr) return false;
        const d = new Date(tx.dateStr);
        return !isNaN(d.getTime()) && d.getMonth() === targetMonth && d.getFullYear() === targetYear;
    });
    if (monthTxs.length === 0) {
        alert("Bu ay için dışa aktarılacak işlem bulunamadı.");
        return;
    }
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
        ['Tarih', 'Başlık', 'Tür', 'Kategori', 'Ödeme Yöntemi', 'Tutar (TL)', 'Sabit Gider'].map(esc).join(',')
    ];
    monthTxs.forEach(tx => {
        const cat = financeCategories.find(c => c.id === tx.categoryId)?.name || 'Genel';
        const pm = financePaymentMethods.find(p => p.id === tx.paymentMethodId)?.name || '';
        rows.push([
            tx.dateStr || '',
            tx.title || '',
            tx.type === 'income' ? 'Gelir' : 'Gider',
            cat,
            pm,
            Number(tx.amount || 0).toFixed(2),
            tx.subscriptionId ? 'Evet' : 'Hayır'
        ].map(esc).join(','));
    });
    const csvContent = '\uFEFF' + rows.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mizirap-finans-${targetYear}-${String(targetMonth + 1).padStart(2, '0')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// ==========================================
// FİNANS YÜKSELTME: ARAMA, FİLTRE, AKILLI KAYIT, YAKLAŞAN GİDERLER, HIZLI AYARLAR
// ==========================================
function selectCategoryBtnById(catId) {
    if (!catId) return false;
    let matched = false;
    document.querySelectorAll('.tx-cat-btn').forEach(o => {
        const isSel = o.dataset.id === catId;
        if (isSel) matched = true;
        o.classList.toggle('selected', isSel);
        o.classList.toggle('is-on', isSel);
    });
    return matched;
}

function selectPaymentBtnById(pmId) {
    if (!pmId) return false;
    let matched = false;
    document.querySelectorAll('.tx-pm-btn').forEach(o => {
        const isSel = o.dataset.id === pmId;
        if (isSel) matched = true;
        o.classList.toggle('selected', isSel);
        o.classList.toggle('is-on', isSel);
    });
    return matched;
}

function applyRememberedTxSelections(type) {
    if (!currentUid) return;
    try {
        const lastCat = localStorage.getItem(`miz_fin_last_cat_${currentUid}_${type}`);
        const lastPm = localStorage.getItem(`miz_fin_last_pm_${currentUid}`);
        if (lastCat) selectCategoryBtnById(lastCat);
        if (lastPm) selectPaymentBtnById(lastPm);
    } catch {}
}

function openTxModalFromRecord(tx, isDuplicate = false) {
    editingSubId = null;
    currentEditFinanceTxId = isDuplicate
        ? ("tx_" + Date.now() + "_" + Math.floor(Math.random() * 10000))
        : tx.id;
    isNewFinanceTx = isDuplicate;
    const targetType = tx.type === 'income' ? 'income' : 'expense';
    currentTxType = targetType;

    document.querySelectorAll('input[name="tx-type"]').forEach(r => {
        r.checked = (r.value === targetType);
    });

    const subCheck = document.getElementById('tx-is-subscription');
    if (subCheck) subCheck.checked = false;
    subDayManuallyChanged = false;
    updateSubscriptionToggleVisibility();

    openModal('finance-add-tx-modal');

    const titleEl = document.getElementById('tx-title');
    const amtEl = document.getElementById('tx-amount');
    const noteEl = document.getElementById('tx-note');
    const dateEl = document.getElementById('tx-date');
    const hintEl = document.getElementById('tx-cat-suggest-hint');

    if (titleEl) titleEl.value = tx.title || '';
    if (amtEl) amtEl.value = tx.amount || '';
    if (noteEl) noteEl.value = tx.note || '';
    if (hintEl) hintEl.textContent = isDuplicate ? 'Kopyalandı' : '';
    if (dateEl) {
        dateEl.value = isDuplicate ? formatLocalDateYMD(new Date()) : (tx.dateStr || formatLocalDateYMD(new Date()));
        if (typeof window.updateFinanceDateDisplay === 'function') window.updateFinanceDateDisplay();
    }

    if (targetType === 'expense') {
        if (typeof renderCategoryOptions === 'function') renderCategoryOptions();
        setTimeout(() => {
            selectCategoryBtnById(tx.categoryId);
            selectPaymentBtnById(tx.paymentMethodId);
        }, 50);
    }
}

function setupFinanceUpgradeEvents() {
    if (_financeUpgradeEventsBound) return;
    _financeUpgradeEventsBound = true;

    window.addEventListener('financeCurrencyChanged', (ev) => {
        const code = ev?.detail?.currency;
        if (code && CURRENCY_SYMBOLS[code]) setActiveCurrency(code);
    });

    // 1. Arama girişi (Aylık Analiz)
    const searchEl = document.getElementById('finance-tx-search');
    if (searchEl) {
        searchEl.addEventListener('input', () => {
            txFilterSearch = searchEl.value || '';
            if (typeof renderFinanceDetail === 'function') renderFinanceDetail();
        });
    }

    // 2. Tür filtresi (Tümü / Gider / Gelir)
    const typeWrap = document.getElementById('finance-tx-type-filters');
    if (typeWrap) {
        typeWrap.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-tx-filter]');
            if (!btn) return;
            txFilterType = btn.getAttribute('data-tx-filter') || 'all';
            typeWrap.querySelectorAll('.finance-filter-pill').forEach(b => {
                const isSel = b.getAttribute('data-tx-filter') === txFilterType;
                b.classList.toggle('is-on', isSel);
                b.setAttribute('aria-pressed', String(isSel));
            });
            if (typeof renderFinanceDetail === 'function') renderFinanceDetail();
        });
    }

    // 3. Kategori filtresi
    const catFilterEl = document.getElementById('finance-tx-cat-filter');
    if (catFilterEl) {
        catFilterEl.addEventListener('change', () => {
            txFilterCategory = catFilterEl.value || 'all';
            if (typeof renderFinanceDetail === 'function') renderFinanceDetail();
        });
    }

    // 4. Akıllı kategori önerisi (başlık yazıldıkça önceki kayıtlardan eşleştir)
    const txTitleEl = document.getElementById('tx-title');
    if (txTitleEl) {
        txTitleEl.addEventListener('input', () => {
            if (!isNewFinanceTx) return;
            const val = txTitleEl.value.trim().toLowerCase();
            const hintEl = document.getElementById('tx-cat-suggest-hint');
            if (val.length < 2) {
                if (hintEl) hintEl.textContent = '';
                return;
            }
            const match = financeTransactions.find(t =>
                t.type === currentTxType &&
                t.categoryId &&
                (t.title || '').toLowerCase().includes(val)
            );
            if (match && selectCategoryBtnById(match.categoryId)) {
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
        if (financeCategories.some(c => (c.name || '').trim().toLowerCase() === name.toLowerCase())) {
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
        if (financePaymentMethods.some(p => (p.name || '').trim().toLowerCase() === name.toLowerCase())) {
            addPmInput.value = '';
            return;
        }
        try {
            if (addPmBtn) addPmBtn.disabled = true;
            const id = 'pm_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
            await setDoc(doc(db, 'users', currentUid, 'finance_payment_methods', id), {
                name,
                type: name.toLowerCase().includes('nakit') ? 'Nakit' : 'Kart',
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

    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();
    const curMonthKey = `${curYear}-${String(curMonth + 1).padStart(2, '0')}`;
    const todayDay = now.getDate();
    const monthNamesShort = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
    const daysInCurMonth = new Date(curYear, curMonth + 1, 0).getDate();

    const upcoming = financeSubscriptions
        .filter(s => s.active !== false && s.lastGeneratedMonth !== curMonthKey)
        .map(s => {
            const clampedDay = Math.min(Math.max(1, parseInt(s.dayOfMonth, 10) || 1), daysInCurMonth);
            return { ...s, clampedDay };
        })
        .filter(s => s.clampedDay >= todayDay)
        .sort((a, b) => a.clampedDay - b.clampedDay);

    if (upcoming.length === 0) {
        card.classList.add('hidden');
        return;
    }

    const totalAmt = upcoming.reduce((sum, s) => sum + parseFloat(s.amount || 0), 0);
    totalEl.textContent = formatFinMoney(totalAmt);
    listEl.innerHTML = upcoming.slice(0, 3).map(s => {
        const diffDays = s.clampedDay - todayDay;
        const whenLabel = diffDays === 0 ? 'Bugün' : `${s.clampedDay} ${monthNamesShort[curMonth]} (${diffDays}g)`;
        return `
        <div class="flex items-center justify-between text-xs py-1">
            <span class="font-semibold text-[#1E293B] truncate pr-2">${escapeHtml(s.title || 'Sabit Gider')}</span>
            <div class="flex items-center gap-2 shrink-0">
                <span class="text-[10px] font-medium text-[#64748B]">${escapeHtml(whenLabel)}</span>
                <span class="font-bold text-[#3B82F6]">${formatFinMoney(s.amount || 0)}</span>
            </div>
        </div>`;
    }).join('');

    card.classList.remove('hidden');
}
