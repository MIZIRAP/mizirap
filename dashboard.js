import { db } from "./firebase-config.js";
import { collection, doc, setDoc, getDoc, getDocFromCache, getDocs, onSnapshot, query, where, limit, increment, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
    formatLocalDateYMD, parseLocalDate, escapeHtml, evaluateOnboardingProgress,
    pickActiveBook, getLastActiveBookId, bookSummary, pickActiveMovie, movieSummary, calcBalance
} from "./utils.js";
import { shouldAutoStartTour } from "./tourCore.js";
import { fetchSharedProfile, updateSharedProfile } from "./sharedState.js";
import { registerFirestoreListener } from "./listenerManager.js";
import { openSheet, closeSheet } from "./sheet.js";
import { clearHero, paintHero, startHero } from "./hero.js";

// Silinen kaydı günün özetinden düşer. Özet bu kaydı içermiyorsa (alan yok ya da küçük) eksiye düşmesin diye
// günün kalan kayıtlarından fark hesaplanıp increment ile yazılır; böylece o sırada eklenen başka kayıt ezilmez.
export async function prepareDayRemoval(uid, { col, field, sumField, logId, amount, dateStr = formatLocalDateYMD() }) {
    const summary = doc(db, 'users', uid, 'summary', `daily-${dateStr}`);
    const from = parseLocalDate(dateStr);
    const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
    const [sumSnap, logsSnap] = await Promise.all([
        getDocFromCache(summary).catch(() => getDoc(summary)).catch(() => null),
        getDocs(query(collection(db, 'users', uid, col), where('createdAt', '>=', from), where('createdAt', '<', to)))
    ]);
    const target = logsSnap.docs.find(s => s.id === logId) || doc(db, 'users', uid, col, logId);
    const current = sumSnap?.exists() ? sumSnap.data()?.[field] : undefined;
    let delta;
    if (typeof current === 'number' && current >= amount) {
        delta = -amount;
    } else {
        const rest = logsSnap.docs
            .filter(s => s.id !== logId)
            .reduce((sum, s) => sum + (Number(s.data({ serverTimestamps: 'estimate' })[sumField]) || 0), 0);
        const base = typeof current === 'number' ? current : 0;
        delta = Math.max(0, rest) - base;
    }
    return {
        target,
        extra: batch => batch.set(summary, { [field]: increment(delta) }, { merge: true }),
        undoExtra: batch => batch.set(summary, { [field]: increment(amount) }, { merge: true })
    };
}

// Helper for other modules to get the current daily summary doc reference
export function getDailySummaryRef(uid) {
    const todayStr = formatLocalDateYMD();
    return doc(db, 'users', uid, 'summary', `daily-${todayStr}`);
}

let currentDashboardData = {
    waterAmount: 0,
    waterGoal: 2000,
    caloriesConsumed: 0,
    caloriesGoal: 2000,
    activeSplitName: "Yapılmadı",
    monthlyBalance: 0,
    activeBookTitle: '',
    activeBookRead: 0,
    activeBookTotal: 0,
    activeMovieTitle: 'YOK',
    activeMovieSeason: null,
    activeMovieEpisode: null,
    activeMovieType: null
};

let currentUid = null;
let currentListenerDateStr = null;
let widgetSortingListenersBound = false;
let lastSummarySig = null;

export async function initDashboard(uid) {
    currentUid = uid;

    // Kayıtlı özet cihazdaki önbellekten hemen çizilir; aşağıdaki ağ okumaları ekranı bekletmez
    startHero(uid);
    startDashboardListener(uid);
    initWidgetSorting(uid);
    startGamesBox(uid);
    startLearnBox(uid);

    // Bugünün özeti yoksa ya da eksikse kayıtlardan hazırlanır; dinleyici sonucu kendiliğinden çizer
    const openedDay = formatLocalDateYMD();
    const dailyRef = doc(db, 'users', uid, 'summary', `daily-${openedDay}`);
    try {
        // Fallback: 3 saniye içinde yanıt gelmezse sayfa kitlenmesin
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 3000));
        const snap = await Promise.race([getDoc(dailyRef), timeoutPromise]);
        
        if (!isDailySummaryComplete(snap)) {
            await runDashboardMigration(uid, dailyRef);
        } else if (typeof snap.data()?.caloriesConsumed !== 'number' || snap.data().caloriesConsumed < 0) {
            // Yalnızca özet kalori alanı eksik ya da bozuksa kayıtlardan onarılır
            setTimeout(async () => {
                try {
                    const todayCals = await sumDay(uid, 'calorieLogs', 'kcal', openedDay);
                    const freshSnap = await getDoc(dailyRef);
                    if (freshSnap.exists() && (freshSnap.data().caloriesConsumed || 0) !== todayCals) {
                        await setDoc(dailyRef, { caloriesConsumed: todayCals }, { merge: true });
                    }
                } catch (err) {
                    console.warn("Calories auto-heal failed:", err);
                }
            }, 1000);
        }
    } catch(e) {
        console.warn("getDoc timeout or error (400 Listen channel issue). Proceeding with cache/empty render:", e);
        // Fallback: Timeout olursa en azından ekranı çiz
        renderDashboard();
    }

    // Onboarding checklist (outside sortable widget grid; non-blocking)
    refreshOnboardingChecklist(uid);
}

function startDashboardListener(uid) {
    if (!uid) return;
    currentListenerDateStr = formatLocalDateYMD();
    const dailyRef = getDailySummaryRef(uid);
    lastSummarySig = null;
    registerFirestoreListener('dashboard', onSnapshot(dailyRef, (docSnap) => {
        try {
            if (docSnap.exists()) {
                currentDashboardData = { ...currentDashboardData, ...docSnap.data() };
            }
            renderDashboard();
            const sig = `${currentDashboardData.waterAmount}|${currentDashboardData.waterGoal}|${currentDashboardData.caloriesConsumed}|${currentDashboardData.caloriesGoal}|${currentDashboardData.monthlyBalance}|${currentDashboardData.activeSplitName}`;
            if (lastSummarySig !== null && lastSummarySig !== sig) {
                document.dispatchEvent(new Event('mizirap:summaryChanged'));
            }
            lastSummarySig = sig;
        } catch (err) {
            console.error("Dashboard render error:", err);
        }
    }));
}

document.addEventListener('viewChanged', (e) => {
    if (e.detail.viewId === 'view-dashboard') {
        checkAndRefreshDashboardListener();
        renderDashboard();
    }
});
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && document.getElementById('view-dashboard') && !document.getElementById('view-dashboard').classList.contains('hidden')) {
        checkAndRefreshDashboardListener();
    }
});

// Gün içinde ilk yazılan kayıt (ör. su) özeti yarım oluşturabilir; hedefler yoksa eksik say
function isDailySummaryComplete(snap) {
    if (!snap.exists()) return false;
    const data = snap.data();
    return data.waterGoal !== undefined && data.caloriesGoal !== undefined && data.monthlyBalance !== undefined;
}

async function ensureTodaySummary(uid) {
    try {
        const dailyRef = getDailySummaryRef(uid);
        const snap = await getDoc(dailyRef);
        if (!isDailySummaryComplete(snap)) await runDashboardMigration(uid, dailyRef);
    } catch (err) {
        console.warn("Yeni gün özeti hazırlanamadı:", err);
    }
}

// Yedekten geri yükleme sonrası bugünün özetini kayıtlardan yeniden hesaplar
export async function rebuildTodaySummary(uid) {
    if (!uid) return;
    await runDashboardMigration(uid, getDailySummaryRef(uid), true);
}

function checkAndRefreshDashboardListener() {
    if (!currentUid) return;
    const todayStr = formatLocalDateYMD();
    if (currentListenerDateStr && currentListenerDateStr !== todayStr) {
        // Yalnızca güne ait değerler sıfırlanır; hedefler, kitap ve dizi bilgisi korunur
        currentDashboardData = {
            ...currentDashboardData,
            waterAmount: 0,
            caloriesConsumed: 0,
            activeSplitName: "Yapılmadı"
        };
        startDashboardListener(currentUid);
        ensureTodaySummary(currentUid);
    }
}

// Yalnızca seçilen günün kayıtları okunur
async function sumDay(uid, colName, field, dateStr = formatLocalDateYMD()) {
    const start = parseLocalDate(dateStr);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
    const snap = await getDocs(query(collection(db, "users", uid, colName), where("createdAt", ">=", start), where("createdAt", "<", end)));
    return snap.docs.reduce((sum, d) => sum + Number(d.data()[field] || 0), 0);
}

async function runDashboardMigration(uid, dailyRef, force = false) {
    // We fetch the current state from the db to initialize today's document
    let initialData = { ...currentDashboardData };
    
    const month = formatLocalDateYMD().slice(0, 7);
    const userCol = (name) => collection(db, "users", uid, name);
    const withId = (snap) => snap.docs.map(d => ({ id: d.id, ...d.data() }));

    const [waterSettings, calSettings, todayWater, todayCals, booksSnap, moviesSnap, monthTxs] = await Promise.all([
        getDoc(doc(db, "users", uid, "settings", "water")),
        getDoc(doc(db, "users", uid, "settings", "calories")),
        sumDay(uid, 'waterLogs', 'amount'),
        sumDay(uid, 'calorieLogs', 'kcal'),
        getDocs(userCol("books")),
        getDocs(userCol("movies")),
        getDocs(query(userCol("finance_transactions"), where("dateStr", ">=", `${month}-01`), where("dateStr", "<=", `${month}-31`)))
    ]);
    if (waterSettings.exists()) initialData.waterGoal = Number(waterSettings.data().dailyGoal) || 2000;
    if (calSettings.exists()) initialData.caloriesGoal = Number(calSettings.data().dailyCalorieGoal) || 2000;
    initialData.waterAmount = todayWater;
    initialData.caloriesConsumed = todayCals;
    Object.assign(initialData, bookSummary(pickActiveBook(withId(booksSnap), getLastActiveBookId(uid))));
    Object.assign(initialData, movieSummary(pickActiveMovie(withId(moviesSnap))));
    initialData.monthlyBalance = calcBalance(monthTxs.docs.map(d => d.data()));

    // Save to Firestore
    const freshSnap = await getDoc(dailyRef);
    if (freshSnap.exists() && !force) {
        const freshData = freshSnap.data();
        if (freshData.activeSplitName !== undefined) delete initialData.activeSplitName;
        if (freshData.caloriesConsumed !== undefined) delete initialData.caloriesConsumed;
        if (freshData.waterAmount !== undefined) delete initialData.waterAmount;
    }
    await setDoc(dailyRef, initialData, { merge: true });
}

let dashboardSortable = null;
window.isEditMode = false;

async function initWidgetSorting(uid) {
    const grid = document.getElementById("dashboard-widgets-grid");

    let applied = '';
    const applyOrder = (order) => {
        if (!Array.isArray(order) || !grid || order.join() === applied) return;
        applied = order.join();
        const frag = document.createDocumentFragment();
        // Birleşen kutular eski sıralardaki yerini korur
        // Araçlar kutusu başlığa taşınmadan önceki sıra: ilaç ve oyunlar su ile kalorinin hemen altına gelir
        if (order.includes('tools') || !order.includes('library')) {
            const four = ['water', 'calories', 'meds', 'games'], at = order.findIndex(id => id === 'water' || id === 'calories');
            const top = order.filter(id => four.slice(0, 2).includes(id)), rest = order.filter(id => !four.includes(id));
            const before = order.slice(0, Math.max(0, at)).filter(id => !four.includes(id)).length;
            order = [...rest.slice(0, before), ...new Set([...top, ...four]), ...rest.slice(before)];
        }
        const merged = { books: 'library', movies: 'library', english: 'learn', reading: 'learn' };
        new Set(order.map(id => merged[id] || id)).forEach(id => {
            if (typeof id !== 'string' || !/^[a-z0-9_-]+$/i.test(id)) return;
            const el = grid.querySelector(`[data-widget-id="${id}"]`);
            if (el) frag.appendChild(el);
        });
        // Kayıtlı sırada henüz olmayan (sonradan eklenen) kutular sonda kalır
        grid.prepend(frag);
    };

    // Load initial order: önce cihazdaki kopya (kutular açılışta yer değiştirmesin), sonra sunucudaki
    try {
        const fromServer = fetchSharedProfile(uid);
        await getDocFromCache(doc(db, "users", uid, "profile", "data")).then(s => applyOrder(s.data()?.widgetOrder)).catch(() => {});
        applyOrder((await fromServer)?.widgetOrder);
    } catch(err) {
        console.error("Sıralama yüklenemedi", err);
    }

    if (typeof Sortable === 'undefined' && window.__loadScript) {
        try { await window.__loadScript(window.__SORTABLE_URL || 'https://cdn.jsdelivr.net/npm/sortablejs@1.15.6/Sortable.min.js'); } catch(e) { console.warn("SortableJS yüklenemedi:", e); }
    }

    if (typeof Sortable !== 'undefined') {
        const sortableOptions = {
            animation: 300,
            delay: 500,
            delayOnTouchOnly: false,
            touchStartThreshold: 5,
            ghostClass: 'sortable-ghost',
            dragClass: 'sortable-drag',
            onChoose: function (evt) {
                if (!window.isEditMode) {
                    window.isEditMode = true;
                    if (grid) grid.classList.add('widget-edit-mode');
                    if (dashboardSortable) dashboardSortable.option("delay", 0);
                    if(navigator.vibrate) navigator.vibrate(50);
                }
            }
        };

        if (grid) dashboardSortable = new Sortable(grid, sortableOptions);

        if (!widgetSortingListenersBound) {
            widgetSortingListenersBound = true;
            // Click outside to exit edit mode
            document.addEventListener('click', async (e) => {
                if (window.isEditMode) {
                    const isWidget = e.target.closest('[data-widget-id]');
                    if (!isWidget) {
                        window.isEditMode = false;
                        if (grid) grid.classList.remove('widget-edit-mode');
                        if (dashboardSortable) dashboardSortable.option("delay", 500);
                        
                        // Save new order
                        const updates = {};
                        if (grid) updates.widgetOrder = Array.from(grid.children).map(child => child.dataset.widgetId).filter(Boolean);
                        
                        if (currentUid) {
                            try {
                                const docRef = doc(db, "users", currentUid, "profile", "data");
                                updateSharedProfile(updates);
                                await setDoc(docRef, updates, { merge: true });
                            } catch(err) {
                                console.error("Sıralama kaydedilemedi", err);
                            }
                        }
                    }
                }
            });

            // Prevent native context menu on widgets (e.g. mobile long press text selection/image drag popup)
            document.addEventListener('contextmenu', (e) => {
                if (e.target.closest('[data-widget-id]')) {
                    e.preventDefault();
                }
            });
        }

    }
}

export function clearDashboard() {
    _onboardingDismissedOrDone = false;
    _onboardingLoading = false;
    _tourAutoTriggered = false;
    hideOnboardingSlot();
    clearHero();
    currentDashboardData = {
        waterAmount: 0,
        waterGoal: 2000,
        caloriesConsumed: 0,
        caloriesGoal: 2000,
        activeSplitName: "Yapılmadı",
        monthlyBalance: 0,
        activeBookTitle: '',
        activeBookRead: 0,
        activeBookTotal: 0,
        activeMovieTitle: 'YOK',
        activeMovieSeason: null,
        activeMovieEpisode: null,
        activeMovieType: null
    };
    
    // Reset grids to hidden state to prevent flash for next user
}

// Halkalı kutu (ilaç, oyunlar): ortak çizim; değerleri kendi modülleri verir
export function paintRingBox(id, value, unit, part, label) {
    const text = document.getElementById(`dashboard-${id}-text`), ring = document.getElementById(`dash-prog-${id}`);
    if (!text || !ring) return;
    text.innerHTML = `${escapeHtml(String(value))}${unit ? `<span class="text-xs font-normal text-ink-2">${escapeHtml(unit)}</span>` : ''}`;
    ring.style.strokeDashoffset = 251.2 * (1 - Math.min(1, Math.max(0, Number(part) || 0)));
    text.closest('[data-widget-id]').setAttribute('aria-label', label);
}

const GAME_COUNT = 14;
const gamesKey = (uid) => `miz_games_dash_${uid}`;
/** Kumbaradaki altın ve kaç farklı oyunun kazanıldığı; açılışta cihazdaki son değer hemen çizilir */
export function paintGamesBox(uid, { coins, won }) {
    paintRingBox('games', coins, ' altın', won / GAME_COUNT, `Oyunlar: ${coins} altın, ${GAME_COUNT} oyundan ${won} tanesini kazandın`);
    try { localStorage.setItem(gamesKey(uid), JSON.stringify({ coins, won })); } catch { /* yer yoksa yalnızca çizilir */ }
}
/** Oyun dışında kazanılan altın (günlük görevler) kutuya hemen yansır */
export function addGamesBoxCoins(uid, coins) {
    try { const old = JSON.parse(localStorage.getItem(gamesKey(uid))); if (old) paintGamesBox(uid, { ...old, coins: old.coins + coins }); } catch { /* oyunlar açılınca düzelir */ }
}
export const gamesWon = (wins) => Object.values(wins || {}).filter(n => Number(n) > 0).length;

// Öğrenme kutusunun alt satırı: en yakın ödev
const LEARN_TEXT = 'Dersler, okuma programı, teslim tarihleri';
let openTasks = [];
async function paintLearnBox() {
    const el = document.getElementById('dashboard-learn-text');
    if (!el) return;
    if (!openTasks.length) { el.textContent = LEARN_TEXT; el.classList.remove('text-amber', 'text-red'); return; }
    const { byDue, daysLeft, leftText } = await import('./task-log.js');
    const next = [...openTasks].sort(byDue)[0];
    if (!next) return;
    const left = daysLeft(next);
    el.textContent = `${next.title}: ${leftText(next).toLocaleLowerCase('tr')}`;
    el.classList.toggle('text-red', left < 0);
    el.classList.toggle('text-amber', left >= 0 && left <= 1);
}
function startLearnBox(uid) {
    registerFirestoreListener('dashboard-tasks', onSnapshot(query(collection(db, 'users', uid, 'tasks'), where('done', '==', false)), snap => {
        openTasks = snap.docs.map(d => d.data()).filter(t => t.dueDate);
        paintLearnBox();
    }, err => console.warn('Ödevler okunamadı:', err)));
}

async function startGamesBox(uid) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(gamesKey(uid))); } catch { /* bozuk kayıt */ }
    if (saved) return paintGamesBox(uid, saved);
    // Bu cihazda oyunlar hiç açılmadıysa bir kez okunur; sonrasını games.js günceller
    try {
        const [{ coinBalance }, snap] = await Promise.all([import('./games-coins.js'), getDoc(doc(db, 'users', uid, 'games', 'progress'))]);
        if (uid === currentUid) paintGamesBox(uid, { coins: coinBalance(snap.data()?.coins), won: gamesWon(snap.data()?.wins) });
    } catch (err) {
        console.warn('Oyun özeti okunamadı:', err);
    }
}

function renderDashboard() {
    const circum = 251.2; // 2 * PI * 40 for the SVG circles

    // Su Tüketimi
    const waterText = document.getElementById("dashboard-water-text");
    const waterProg = document.getElementById("dash-prog-water");
    if(waterText && waterProg) {
        const waterAmt = Number(currentDashboardData.waterAmount) || 0;
        const waterGoal = Number(currentDashboardData.waterGoal) || 2000;
        waterText.innerHTML = `${waterAmt}<span class="text-xs font-normal text-ink-2">/${waterGoal} ml</span>`;
        let percent = waterAmt / waterGoal * 100;
        if (percent > 100) percent = 100;
        if (isNaN(percent) || percent < 0) percent = 0;
        waterProg.style.strokeDashoffset = circum - (percent / 100) * circum;
    }

    // Kalori Tüketimi
    const calsText = document.getElementById("dashboard-calories-text");
    const calsProg = document.getElementById("dash-prog-cals");
    if(calsText && calsProg) {
        const calConsumed = Number(currentDashboardData.caloriesConsumed) || 0;
        const calGoal = Number(currentDashboardData.caloriesGoal) || 2000;
        calsText.innerHTML = `${calConsumed}<span class="text-xs font-normal text-ink-2">/${calGoal}</span>`;
        let percent = calConsumed / calGoal * 100;
        if (percent > 100) percent = 100;
        if (isNaN(percent) || percent < 0) percent = 0;
        calsProg.style.strokeDashoffset = circum - (percent / 100) * circum;
    }

    // Okuma/Kitaplar
    const dashBooksText = document.getElementById("dashboard-books-text");
    if(dashBooksText) {
        const total = Number(currentDashboardData.activeBookTotal) || 0;
        if(total > 0) {
            const read = Number(currentDashboardData.activeBookRead) || 0;
            const title = currentDashboardData.activeBookTitle;
            dashBooksText.innerHTML = `<b>${escapeHtml(title || `${read} sayfa`)}</b><small>${title ? `${read} / ${total} sayfa` : `${total} sayfadan`}</small>`;
        } else {
            dashBooksText.innerHTML = '<b>Kitap ekle</b><small>PDF ve EPUB de okunur</small>';
        }
    }

    // Dizi/Film
    const dashMoviesText = document.getElementById("dashboard-movies-text");
    if (dashMoviesText) {
        if (currentDashboardData.activeMovieTitle !== 'YOK' && currentDashboardData.activeMovieTitle !== '') {
            if (currentDashboardData.activeMovieType === 'series') {
                const season = Number(currentDashboardData.activeMovieSeason) || 1;
                const episode = Number(currentDashboardData.activeMovieEpisode) || 1;
                dashMoviesText.innerHTML = `<b>${escapeHtml(currentDashboardData.activeMovieTitle)}</b><small>${season}. sezon ${episode}. bölüm</small>`;
            } else {
                dashMoviesText.innerHTML = `<b>${escapeHtml(currentDashboardData.activeMovieTitle)}</b><small>Film</small>`;
            }
        } else {
            dashMoviesText.innerHTML = '<b>Film ya da dizi ekle</b><small>İzlenen bir şey yok</small>';
        }
    }

    paintHero(currentDashboardData);

    // Spor
    const statWorkout = document.getElementById("stat-workout-split");
    if(statWorkout) statWorkout.textContent = String(currentDashboardData.activeSplitName || "Yapılmadı");
}

// =========================================================
// BAŞLANGIÇ REHBERİ (Onboarding Checklist — Sortable Grid Dışında)
// =========================================================
let _onboardingDismissedOrDone = false;
let _onboardingLoading = false;
let _tourAutoTriggered = false;

function hideOnboardingSlot() {
    const slot = document.getElementById('dashboard-onboarding-slot');
    if (slot) {
        slot.classList.add('hidden');
        slot.innerHTML = '';
    }
}

export async function refreshOnboardingChecklist(uid = currentUid) {
    const slot = document.getElementById('dashboard-onboarding-slot');
    if (!uid || !slot || _onboardingDismissedOrDone || _onboardingLoading) return;

    _onboardingLoading = true;
    try {
        const obRef = doc(db, "users", uid, "settings", "onboarding");
        const obSnap = await getDoc(obRef);
        const obData = obSnap.exists() ? obSnap.data() : {};

        if (obData.dismissed === true || obData.completedAt) {
            _onboardingDismissedOrDone = true;
            hideOnboardingSlot();
            return;
        }

        const [profile, aiSnap, waterSnap, calSnap, finSnap] = await Promise.all([
            fetchSharedProfile(uid).catch(() => ({})),
            getDoc(doc(db, "users", uid, "settings", "aiAssistant")).catch(() => null),
            getDocs(query(collection(db, "users", uid, "waterLogs"), limit(1))).catch(() => null),
            getDocs(query(collection(db, "users", uid, "calorieLogs"), limit(1))).catch(() => null),
            getDocs(query(collection(db, "users", uid, "finance_transactions"), limit(1))).catch(() => null)
        ]);

        const hasApiKey = Boolean(aiSnap && aiSnap.exists() && aiSnap.data().geminiApiKey);
        const hasWater = Boolean(waterSnap && !waterSnap.empty);
        const hasCalorie = Boolean(calSnap && !calSnap.empty);
        const hasFinance = Boolean(finSnap && !finSnap.empty);

        const progress = evaluateOnboardingProgress({
            profile,
            hasApiKey,
            hasWater,
            hasCalorie,
            hasFinance
        });

        if (progress.allDone) {
            _onboardingDismissedOrDone = true;
            hideOnboardingSlot();
            setDoc(obRef, { completedAt: serverTimestamp(), dismissed: false, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
            return;
        }

        renderOnboardingCard(slot, uid, progress);

        // Yeni hesaplarda (mevcut profili veya kaydı olmayan) ve tourSeen yoksa rehber turu lazy başlat
        const isExistingUser = Boolean(progress.steps[0]?.done || hasWater || hasCalorie || hasFinance);
        if (!_tourAutoTriggered && shouldAutoStartTour({ onboardingDoc: obData, isExistingUser, loadFailed: false })) {
            _tourAutoTriggered = true;
            setTimeout(() => {
                const dashView = document.getElementById('view-dashboard');
                if (!dashView || dashView.classList.contains('hidden')) return;
                import('./tour.js').then(m => m.startGuidedTour(uid, { manual: false })).catch(() => {});
            }, 400);
        }
    } catch (err) {
        // Çevrimdışı veya okuma hatasında listeyi gösterme
        hideOnboardingSlot();
    } finally {
        _onboardingLoading = false;
    }
}

function renderOnboardingCard(slot, uid, progress) {
    slot.innerHTML = `
        <div class="w-full rounded-[24px] p-4 bg-page flex flex-col gap-3" style="box-shadow: var(--raised);">
            <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                    <span class="material-symbols-rounded text-blue text-[20px]">checklist</span>
                    <h3 class="text-sm font-bold text-ink">Başlangıç</h3>
                    <span class="px-2 py-0.5 rounded-full text-[11px] font-bold text-blue bg-blue-soft">${progress.doneCount}/${progress.total}</span>
                </div>
                <button type="button" id="onboarding-dismiss-btn" class="px-2.5 py-1 rounded-full text-[11px] font-bold text-ink-2 bg-page active:scale-95" style="box-shadow: var(--raised-sm);">Gizle</button>
            </div>
            <div class="flex flex-col gap-2">
                ${progress.steps.map(s => `
                    <div class="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-page ${s.done ? 'opacity-60' : ''}" style="box-shadow: var(--inset);">
                        <button type="button" data-ob-target="${escapeHtml(s.targetView)}" data-ob-section="${escapeHtml(s.profileSection || '')}" data-ob-apikey="${s.focusApiKey ? '1' : '0'}" class="ob-step-btn flex-1 flex items-center gap-2.5 text-left min-w-0">
                            <span class="material-symbols-rounded text-[18px] shrink-0 ${s.done ? 'text-green' : 'text-ink-2'}">${s.done ? 'check_circle' : 'radio_button_unchecked'}</span>
                            <span class="text-xs font-semibold ${s.done ? 'line-through text-ink-2' : 'text-ink'} truncate">${escapeHtml(s.label)}</span>
                        </button>
                        ${s.focusApiKey && !s.done ? `<button type="button" class="ob-apikey-help-btn shrink-0 px-2 py-1 rounded-full text-[10px] font-bold text-purple bg-page active:scale-95" style="box-shadow: var(--raised-sm);">Nasıl alırım?</button>` : ''}
                    </div>
                `).join('')}
            </div>
        </div>
    `;
    slot.classList.remove('hidden');

    slot.querySelector('#onboarding-dismiss-btn')?.addEventListener('click', async () => {
        _onboardingDismissedOrDone = true;
        hideOnboardingSlot();
        try {
            await setDoc(doc(db, "users", uid, "settings", "onboarding"), {
                dismissed: true,
                updatedAt: serverTimestamp()
            }, { merge: true });
        } catch {}
    });

    slot.querySelectorAll('.ob-step-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.obTarget;
            const section = btn.dataset.obSection;
            const focusKey = btn.dataset.obApikey === '1';
            if (target === 'view-profile' && section && typeof window.openProfileSection === 'function') {
                window.openProfileSection(section, {
                    focusField: focusKey ? 'profile-gemini-apikey' : null
                });
                return;
            }
            if (typeof window.showView === 'function' && target) {
                history.pushState({ view: target }, "", "?view=" + target);
                window.showView(target);
            }
        });
    });

    slot.querySelector('.ob-apikey-help-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof window.openGeminiKeyHelp === 'function') window.openGeminiKeyHelp();
    });
}

window.openGeminiKeyHelp = function() {
    openSheet('gemini-key-help-modal');
};

window.closeGeminiKeyHelp = function() {
    closeSheet('gemini-key-help-modal');
};

window.startAppTour = async function() {
    if (!currentUid) return;
    try {
        const mod = await import('./tour.js');
        await mod.startGuidedTour(currentUid, { manual: true });
    } catch (err) {
        console.error("Guided tour load error:", err);
    }
};

window.resetOnboardingGuide = async function() {
    if (!currentUid) return;
    _onboardingDismissedOrDone = false;
    try {
        await setDoc(doc(db, "users", currentUid, "settings", "onboarding"), {
            dismissed: false,
            completedAt: null,
            updatedAt: serverTimestamp()
        }, { merge: true });
    } catch {}
    if (typeof window.showView === 'function') {
        await window.showView('view-dashboard');
    }
    refreshOnboardingChecklist(currentUid);
};

document.addEventListener('viewChanged', (e) => {
    if (e.detail?.viewId === 'view-dashboard' && openTasks.length) paintLearnBox();
    if (e.detail?.viewId === 'view-dashboard' && currentUid && !_onboardingDismissedOrDone) {
        refreshOnboardingChecklist(currentUid);
    }
});
