import { formatDate } from "./utils.js";
import { db } from "./firebase-config.js";
import { collection, query, orderBy, limit, onSnapshot } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { getSharedState, subscribeSharedState } from "./sharedState.js";

let unsubCalories = null;
let unsubWater = null;
let unsubFinance = null;

let rawCalories = [];
let rawWater = [];
let rawFinance = [];
let rawBooks = [];

let currentUid = null;

export function initHistory(uid) {
    currentUid = uid;
    startHistoryListeners(uid);
    // Initial render in case data was already there
    renderHistory();
}

function startHistoryListeners(uid) {
    if (!uid) return;

    // Clear previous unsubs
    if(unsubCalories) unsubCalories();
    if(unsubWater) unsubWater();
    if(unsubFinance) unsubFinance();

    // Subscribe to shared state for calories, water, finance
    rawCalories = getSharedState('calories') || [];
    unsubCalories = subscribeSharedState('calories', data => {
        rawCalories = data;
        renderHistory();
    });

    rawWater = getSharedState('water') || [];
    unsubWater = subscribeSharedState('water', data => {
        rawWater = data;
        renderHistory();
    });

    rawFinance = getSharedState('finance') || [];
    unsubFinance = subscribeSharedState('finance', data => {
        rawFinance = data;
        renderHistory();
    });

    // Keep independent Firestore listener for books
    const bookRef = query(collection(db, "users", uid, "book_logs"), orderBy("createdAt", "desc"), limit(100));
    registerFirestoreListener('history_books', onSnapshot(bookRef, snap => {
        rawBooks = snap.docs.map(d => d.data());
        renderHistory();
    }));
}

function stopHistoryListeners() {
    if(unsubCalories) unsubCalories();
    if(unsubWater) unsubWater();
    if(unsubFinance) unsubFinance();
    unregisterFirestoreListener('history_books');
    
    unsubCalories = null;
    unsubWater = null;
    unsubFinance = null;
}

document.addEventListener('viewChanged', (e) => {
    if (e.detail.viewId === 'view-history') {
        startHistoryListeners(currentUid);
    } else {
        stopHistoryListeners();
    }
});

export function clearHistory() {
    stopHistoryListeners();
}

function renderHistory() {
    // Group all by YYYY-MM-DD
    const grouped = {};

    const processDoc = (doc, type) => {
        let dateObj;

        if (type === 'finance' && doc.dateStr) {
            dateObj = new Date(doc.dateStr);
        }

        if (!dateObj && doc.createdAt) {
            dateObj = doc.createdAt.toDate ? doc.createdAt.toDate() : new Date(doc.createdAt);
        }

        if(!dateObj || isNaN(dateObj.getTime())) return;

        const dateKey = formatDate(dateObj);

        if(!grouped[dateKey]) {
            grouped[dateKey] = {
                dateObj: dateObj,
                calories: 0,
                water: 0,
                books: 0,
                finance: 0
            };
        }

        if(type === 'calories') {
            grouped[dateKey].calories += (doc.kcal || 0);
        } else if (type === 'water') {
            grouped[dateKey].water += (doc.amount || 0);
        } else if (type === 'finance') {
            const amount = parseFloat(doc.amount) || 0;
            if(doc.type === 'income') grouped[dateKey].finance += amount;
            else if(doc.type === 'expense') grouped[dateKey].finance -= amount;
        } else if (type === 'books') {
            grouped[dateKey].books += (doc.pagesRead || 0);
        }
    };

    rawCalories.forEach(d => processDoc(d, 'calories'));
    rawWater.forEach(d => processDoc(d, 'water'));
    rawFinance.forEach(d => processDoc(d, 'finance'));
    rawBooks.forEach(d => processDoc(d, 'books'));

    const container = document.getElementById("history-cards-container");
    if(!container) return;

    // Sort by date descending
    const sortedKeys = Object.keys(grouped).sort((a, b) => grouped[b].dateObj - grouped[a].dateObj);

    container.innerHTML = "";

    if (sortedKeys.length === 0) {
        container.innerHTML = `<div class="text-center text-on-surface/60 mt-10">Henüz geçmiş kaydı bulunmuyor.</div>`;
        return;
    }

    const todayStr = new Date().toLocaleDateString("tr-TR");
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = formatDate(yesterday);

    sortedKeys.forEach((key, index) => {
        const data = grouped[key];

        let title = key;
        const options = { day: 'numeric', month: 'long', weekday: 'long' };
        let formattedDate = formatDate(data.dateObj, options);

        if (key === todayStr) {
            title = "Bugün, " + formatDate(data.dateObj, { day: 'numeric', month: 'long' });
        } else if (key === yesterdayStr) {
            title = "Dün, " + formatDate(data.dateObj, { day: 'numeric', month: 'long' });
        } else {
            title = formattedDate;
        }

        const financeColor = data.finance >= 0 ? 'var(--green)' : 'var(--coral)';
        const financeSign = data.finance > 0 ? '+' : '';
        const financeBg = data.finance >= 0 ? 'bg-[var(--green)]/10' : 'bg-[var(--coral)]/20';

        const opacityClass = index > 1 ? "opacity-80" : "";

        // Hedef kaloriyi varsayılan 2500 alıyoruz, grafiğin doluluğu için
        const calPercent = Math.min((data.calories / 2500) * 100, 100);

        const html = `
        <article class="bg-background rounded-[32px] shadow-neo p-6 flex flex-col gap-4 active-scale transition-transform duration-200 cursor-pointer border-none ${opacityClass}">
            <div class="flex justify-between items-center w-full shadow-neo-inset rounded-xl p-2 pb-3">
                <h2 class="text-headline-sm font-headline-sm font-bold text-on-surface">${title}</h2>
                <span class="material-symbols-rounded text-on-surface/40">chevron_right</span>
            </div>
            <div class="flex justify-between items-center gap-2 overflow-x-auto pb-2">
                <!-- Calories -->
                <div class="flex flex-col items-center gap-1 min-w-[60px]">
                    <div class="relative w-8 h-8 flex items-center justify-center">
                        <svg class="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                            <path class="text-primary/20 stroke-current" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke-width="3"></path>
                            <path class="text-primary stroke-current" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke-dasharray="${calPercent}, 100" stroke-width="3"></path>
                        </svg>
                        <span class="material-symbols-rounded absolute text-lg text-primary" style="font-variation-settings: 'FILL' 1;">restaurant</span>
                    </div>
                    <span class="text-label-sm text-on-surface font-semibold">${Math.round(data.calories)}</span>
                </div>
                <!-- Water -->
                <div class="flex flex-col items-center gap-1 min-w-[60px]">
                    <div class="w-8 h-8 rounded-full flex items-center justify-center text-primary" style="background-color: rgba(68, 101, 84, 0.1);">
                        <span class="material-symbols-rounded text-lg">water_drop</span>
                    </div>
                    <span class="text-label-sm text-on-surface font-semibold">${Math.round(data.water)}ml</span>
                </div>
                <!-- Reading -->
                <div class="flex flex-col items-center gap-1 min-w-[60px]">
                    <div class="w-8 h-8 rounded-full flex items-center justify-center" style="background-color: rgba(210, 180, 140, 0.2); color: #d2b48c;">
                        <span class="material-symbols-rounded text-lg">menu_book</span>
                    </div>
                    <span class="text-label-sm text-on-surface font-semibold">${data.books}s</span>
                </div>
                <!-- Finance -->
                <div class="flex flex-col items-center gap-1 min-w-[60px]">
                    <div class="w-8 h-8 rounded-full ${financeBg} flex items-center justify-center text-[${financeColor}]">
                        <span class="material-symbols-rounded text-lg">account_balance_wallet</span>
                    </div>
                    <span class="text-label-sm text-[${financeColor}] font-semibold">${financeSign}₺${Math.abs(data.finance)}</span>
                </div>
            </div>
        </article>
        `;

        container.insertAdjacentHTML("beforeend", html);
    });
}
