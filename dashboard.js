import { db } from "./firebase-config.js";
import { collection, doc, updateDoc, setDoc, getDoc, getDocs, onSnapshot, query, orderBy, limit, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { formatCurrency, formatLocalDateYMD, escapeHtml, evaluateOnboardingProgress, toMillisSafe } from "./utils.js";
import { shouldAutoStartTour } from "./tourCore.js";
import { calcBalance } from "./finance.js";
import { fetchSharedProfile, updateSharedProfile } from "./sharedState.js";
import { registerFirestoreListener } from "./listenerManager.js";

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

export async function initDashboard(uid) {
    currentUid = uid;


    const dailyRef = getDailySummaryRef(uid);
    
    // Check if daily document exists (Migration / Fallback logic)
    try {
        // Fallback: 3 saniye içinde yanıt gelmezse sayfa kitlenmesin
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 3000));
        const snap = await Promise.race([getDoc(dailyRef), timeoutPromise]);
        
        if (!isDailySummaryComplete(snap)) {
            // Show empty widgets instantly while migration happens in background
            renderDashboard();
            const loader = document.getElementById("dashboard-initial-loader");
            if (loader) loader.classList.add('hidden');

            await runDashboardMigration(uid, dailyRef);
        } else {
            // Auto-heal calories if they fell out of sync due to previous bugs
            setTimeout(async () => {
                try {
                    const todayStart = new Date();
                    todayStart.setHours(0, 0, 0, 0);
                    const calQ = query(
                        collection(db, "users", uid, "calorieLogs"),
                        orderBy("createdAt", "desc"),
                        limit(100)
                    );
                    const calSnap = await getDocs(calQ);

                    let todayCals = 0;
                    calSnap.forEach(docSnap => {
                        const data = docSnap.data();
                        let logDate = data.createdAt && data.createdAt.toDate ? data.createdAt.toDate() : new Date();
                        if (logDate >= todayStart) {
                            todayCals += Number(data.kcal || 0);
                        }
                    });

                    // Re-read dailyRef to avoid overwriting recent increments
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
        const loader = document.getElementById("dashboard-initial-loader");
        if (loader) loader.classList.add('hidden');
    }

    // Sort widgets and initialize SortableJS before initial render
    await initWidgetSorting(uid);

    // Listen to daily summary
    startDashboardListener(uid);

    // Onboarding checklist (outside sortable widget grid; non-blocking)
    refreshOnboardingChecklist(uid);
}

function startDashboardListener(uid) {
    if (!uid) return;
    currentListenerDateStr = formatLocalDateYMD();
    const dailyRef = getDailySummaryRef(uid);
    registerFirestoreListener('dashboard', onSnapshot(dailyRef, (docSnap) => {
        try {
            if (docSnap.exists()) {
                currentDashboardData = { ...currentDashboardData, ...docSnap.data() };
            }
            renderDashboard();
        } catch (err) {
            console.error("Dashboard render error:", err);
        } finally {
            // Reveal dashboard once render is complete (or even if it fails)

            // Hide initial HTML loader
            const loader = document.getElementById("dashboard-initial-loader");
            if (loader) loader.classList.add('hidden');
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

async function runDashboardMigration(uid, dailyRef, force = false) {
    // We fetch the current state from the db to initialize today's document
    let initialData = { ...currentDashboardData };
    
    const d = new Date();
    const todayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    
    // 1. Water Settings
    const waterSettingsSnap = await getDoc(doc(db, "users", uid, "settings", "water"));
    if (waterSettingsSnap.exists()) {
        initialData.waterGoal = waterSettingsSnap.data().dailyGoal || 2000;
    }
    
    // 2. Water Today's logs
    const startOfToday = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const waterQ = query(collection(db, "users", uid, "waterLogs"));
    const waterSnap = await getDocs(waterQ);
    let todayWater = 0;
    waterSnap.forEach(docSnap => {
        const data = docSnap.data();
        if (data.createdAt) {
            const date = new Date(data.createdAt.seconds * 1000);
            if (date >= startOfToday) {
                todayWater += Number(data.amount || 0);
            }
        }
    });
    initialData.waterAmount = todayWater;
    
    // 3. Calories Settings
    const calSettingsSnap = await getDoc(doc(db, "users", uid, "settings", "calories"));
    if (calSettingsSnap.exists()) {
        initialData.caloriesGoal = calSettingsSnap.data().dailyCalorieGoal || 2000;
    }
    
    // 4. Calories Today's logs
    const todayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const calQ = query(
        collection(db, "users", uid, "calorieLogs"),
        orderBy("createdAt", "desc"),
        limit(100)
    );
    const calSnap = await getDocs(calQ);
    let todayCals = 0;
    calSnap.forEach(docSnap => {
        const data = docSnap.data();
        let logDate = data.createdAt && data.createdAt.toDate ? data.createdAt.toDate() : new Date();
        if (logDate >= todayStart) {
            todayCals += Number(data.kcal || 0);
        }
    });
    initialData.caloriesConsumed = todayCals;
    
    // 5. Active Book
    const booksQ = query(collection(db, "users", uid, "books"));
    const booksSnap = await getDocs(booksQ);
    let latestBook = null;
    let latestTime = 0;
    booksSnap.forEach(docSnap => {
        const data = docSnap.data();
        const time = toMillisSafe(data.updatedAt);
        if (time > latestTime) {
            latestTime = time;
            latestBook = data;
        }
    });
    if (latestBook) {
        initialData.activeBookRead = latestBook.readPages || 0;
        initialData.activeBookTotal = latestBook.totalPages || 0;
    }
    
    // 6. Active Movie
    const moviesQ = query(collection(db, "users", uid, "movies"));
    const moviesSnap = await getDocs(moviesQ);
    let latestMovie = null;
    let latestMovieTime = 0;
    moviesSnap.forEach(docSnap => {
        const data = docSnap.data();
        const time = toMillisSafe(data.updatedAt);
        if (time > latestMovieTime) {
            latestMovieTime = time;
            latestMovie = data;
        }
    });
    if (latestMovie) {
        initialData.activeMovieTitle = latestMovie.title || '';
        initialData.activeMovieType = latestMovie.type || 'movie';
        initialData.activeMovieSeason = latestMovie.season || null;
        initialData.activeMovieEpisode = latestMovie.episode || null;
    }
    
    // 7. Finance Balance (Monthly)
    const targetMonth = d.getMonth();
    const targetYear = d.getFullYear();
    const txQ = query(collection(db, "users", uid, "finance_transactions"));
    const txSnap = await getDocs(txQ);
    const monthTxs = [];
    txSnap.forEach(docSnap => {
        const tx = docSnap.data();
        if (tx.dateStr) {
            const tDate = new Date(tx.dateStr);
            if (!isNaN(tDate.getTime()) && tDate.getMonth() === targetMonth && tDate.getFullYear() === targetYear) {
                monthTxs.push(tx);
            }
        }
    });
    initialData.monthlyBalance = calcBalance(monthTxs);
    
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
let bottomWidgetsSortable = null;
window.isEditMode = false;

async function initWidgetSorting(uid) {
    const grid = document.getElementById("dashboard-widgets-grid");
    const bottomGrid = document.getElementById("dashboard-bottom-widgets");

    // Load initial order
    try {
        const data = await fetchSharedProfile(uid);
        if (data) {
            if (data.widgetOrder && grid) {
                const frag = document.createDocumentFragment();
                data.widgetOrder.forEach(id => {
                    const el = grid.querySelector(`[data-widget-id="${id}"]`);
                    if (el) frag.appendChild(el);
                });
                grid.appendChild(frag);
            }
            if (data.bottomWidgetOrder && bottomGrid) {
                const frag = document.createDocumentFragment();
                data.bottomWidgetOrder.forEach(id => {
                    const el = bottomGrid.querySelector(`[data-widget-id="${id}"]`);
                    if (el) frag.appendChild(el);
                });
                bottomGrid.appendChild(frag);
            }
        }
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
                    if (bottomGrid) bottomGrid.classList.add('widget-edit-mode');
                    if (dashboardSortable) dashboardSortable.option("delay", 0);
                    if (bottomWidgetsSortable) bottomWidgetsSortable.option("delay", 0);
                    if(navigator.vibrate) navigator.vibrate(50);
                }
            }
        };

        if (grid) dashboardSortable = new Sortable(grid, sortableOptions);
        if (bottomGrid) bottomWidgetsSortable = new Sortable(bottomGrid, sortableOptions);

        if (!widgetSortingListenersBound) {
            widgetSortingListenersBound = true;
            // Click outside to exit edit mode
            document.addEventListener('click', async (e) => {
                if (window.isEditMode) {
                    const isWidget = e.target.closest('[data-widget-id]');
                    if (!isWidget) {
                        window.isEditMode = false;
                        if (grid) grid.classList.remove('widget-edit-mode');
                        if (bottomGrid) bottomGrid.classList.remove('widget-edit-mode');
                        if (dashboardSortable) dashboardSortable.option("delay", 500);
                        if (bottomWidgetsSortable) bottomWidgetsSortable.option("delay", 500);
                        
                        // Save new order
                        const updates = {};
                        if (grid) updates.widgetOrder = Array.from(grid.children).map(child => child.dataset.widgetId).filter(Boolean);
                        if (bottomGrid) updates.bottomWidgetOrder = Array.from(bottomGrid.children).map(child => child.dataset.widgetId).filter(Boolean);
                        
                        if (currentUid) {
                            try {
                                const docRef = doc(db, "users", currentUid, "profile", "data");
                                await updateDoc(docRef, updates);
                                updateSharedProfile(updates);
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
    currentDashboardData = {
        waterAmount: 0,
        waterGoal: 2000,
        caloriesConsumed: 0,
        caloriesGoal: 2000,
        activeSplitName: "Yapılmadı",
        monthlyBalance: 0,
        activeBookRead: 0,
        activeBookTotal: 0,
        activeMovieTitle: 'YOK',
        activeMovieSeason: null,
        activeMovieEpisode: null,
        activeMovieType: null
    };
    
    // Reset grids to hidden state to prevent flash for next user
}

function renderDashboard() {
    const circum = 251.2; // 2 * PI * 40 for the SVG circles

    // Su Tüketimi
    const waterText = document.getElementById("dashboard-water-text");
    const waterProg = document.getElementById("dash-prog-water");
    if(waterText && waterProg) {
        waterText.innerHTML = `${currentDashboardData.waterAmount}<span class="text-xs font-normal text-on-surface-variant">/${currentDashboardData.waterGoal}ml</span>`;
        let percent = currentDashboardData.waterAmount / currentDashboardData.waterGoal * 100;
        if (percent > 100) percent = 100;
        if (isNaN(percent)) percent = 0;
        waterProg.style.strokeDashoffset = circum - (percent / 100) * circum;
    }

    // Kalori Tüketimi
    const calsText = document.getElementById("dashboard-calories-text");
    const calsProg = document.getElementById("dash-prog-cals");
    if(calsText && calsProg) {
        calsText.innerHTML = `${currentDashboardData.caloriesConsumed || 0}<span class="text-xs font-normal text-on-surface-variant">/${currentDashboardData.caloriesGoal || 2000}</span>`;
        let percent = (currentDashboardData.caloriesConsumed || 0) / (currentDashboardData.caloriesGoal || 2000) * 100;
        if (percent > 100) percent = 100;
        if (isNaN(percent)) percent = 0;
        calsProg.style.strokeDashoffset = circum - (percent / 100) * circum;
    }

    // Okuma/Kitaplar
    const dashBooksText = document.getElementById("dashboard-books-text");
    if(dashBooksText) {
        if(currentDashboardData.activeBookTotal > 0) {
            const read = currentDashboardData.activeBookRead || 0;
            const total = currentDashboardData.activeBookTotal || 1;
            dashBooksText.innerHTML = `<span class="text-2xl font-bold text-on-surface leading-none">${read}</span><span class="text-xs text-on-surface-variant mb-1">/${total} sf.</span>`;
        } else {
            dashBooksText.innerHTML = `<span class="text-2xl font-bold text-on-surface leading-none">0</span><span class="text-xs text-on-surface-variant mb-1">/0 sf.</span>`;
        }
    }

    // Dizi/Film
    const dashMoviesText = document.getElementById("dashboard-movies-text");
    if (dashMoviesText) {
        if (currentDashboardData.activeMovieTitle !== 'YOK' && currentDashboardData.activeMovieTitle !== '') {
            if (currentDashboardData.activeMovieType === 'series') {
                dashMoviesText.innerHTML = `<span class="text-sm font-bold text-on-surface truncate block max-w-full">S${currentDashboardData.activeMovieSeason || 1} B${currentDashboardData.activeMovieEpisode || 1}</span>`;
            } else {
                dashMoviesText.innerHTML = `<span class="text-sm font-bold text-on-surface truncate block max-w-full">${escapeHtml(currentDashboardData.activeMovieTitle)}</span>`;
            }
        } else {
            dashMoviesText.innerHTML = `<span class="text-sm font-bold text-on-surface-variant">İzlenmiyor</span>`;
        }
    }

    // Spor
    const statWorkout = document.getElementById("stat-workout-split");
    if(statWorkout) statWorkout.textContent = currentDashboardData.activeSplitName || "Yapılmadı";

    // Finans
    try {
        const statBalance = document.getElementById("stat-balance");
        if(statBalance) statBalance.textContent = formatCurrency(Number(currentDashboardData.monthlyBalance) || 0);
    } catch(e) {
        console.error("Finance format error:", e);
    }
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
        <div class="w-full rounded-[24px] p-4 bg-[#F0F2F8] flex flex-col gap-3" style="box-shadow: 6px 6px 12px #D1D9E6, -6px -6px 12px #FFFFFF;">
            <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                    <span class="material-symbols-rounded text-[#3B82F6] text-[20px]">checklist</span>
                    <h3 class="text-sm font-bold text-[#1E293B]">Başlangıç</h3>
                    <span class="px-2 py-0.5 rounded-full text-[11px] font-bold text-[#3B82F6]" style="background-color:#3B82F61A;">${progress.doneCount}/${progress.total}</span>
                </div>
                <button type="button" id="onboarding-dismiss-btn" class="px-2.5 py-1 rounded-full text-[11px] font-bold text-[#64748B] bg-[#F0F2F8] active:scale-95" style="box-shadow: 2px 2px 4px #D1D9E6, -2px -2px 4px #FFFFFF;">Gizle</button>
            </div>
            <div class="flex flex-col gap-2">
                ${progress.steps.map(s => `
                    <div class="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#F0F2F8] ${s.done ? 'opacity-60' : ''}" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px #FFFFFF;">
                        <button type="button" data-ob-target="${escapeHtml(s.targetView)}" data-ob-section="${escapeHtml(s.profileSection || '')}" data-ob-apikey="${s.focusApiKey ? '1' : '0'}" class="ob-step-btn flex-1 flex items-center gap-2.5 text-left min-w-0">
                            <span class="material-symbols-rounded text-[18px] shrink-0 ${s.done ? 'text-[#22C55E]' : 'text-[#64748B]'}">${s.done ? 'check_circle' : 'radio_button_unchecked'}</span>
                            <span class="text-xs font-semibold ${s.done ? 'line-through text-[#64748B]' : 'text-[#1E293B]'} truncate">${escapeHtml(s.label)}</span>
                        </button>
                        ${s.focusApiKey && !s.done ? `<button type="button" class="ob-apikey-help-btn shrink-0 px-2 py-1 rounded-full text-[10px] font-bold text-[#A855F7] bg-[#F0F2F8] active:scale-95" style="box-shadow: 2px 2px 4px #D1D9E6, -2px -2px 4px #FFFFFF;">Nasıl alırım?</button>` : ''}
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
    const modal = document.getElementById('gemini-key-help-modal');
    const backdrop = document.getElementById('gemini-help-backdrop');
    const content = document.getElementById('gemini-help-content');
    if (!modal) return;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    const appContainer = document.getElementById('app-container');
    if (appContainer) appContainer.style.overflow = 'hidden';
    requestAnimationFrame(() => {
        if (backdrop) backdrop.classList.remove('opacity-0');
        if (content) content.classList.remove('translate-y-full');
    });
};

window.closeGeminiKeyHelp = function() {
    const modal = document.getElementById('gemini-key-help-modal');
    const backdrop = document.getElementById('gemini-help-backdrop');
    const content = document.getElementById('gemini-help-content');
    if (backdrop) backdrop.classList.add('opacity-0');
    if (content) content.classList.add('translate-y-full');
    const appContainer = document.getElementById('app-container');
    if (appContainer) appContainer.style.overflow = '';
    setTimeout(() => {
        if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }
    }, 260);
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
    if (e.detail?.viewId === 'view-dashboard' && currentUid && !_onboardingDismissedOrDone) {
        refreshOnboardingChecklist(currentUid);
    }
});
