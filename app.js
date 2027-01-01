import { auth } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { setupAuthUI } from "./auth.js";
import { initDashboard, clearDashboard, paintRingBox } from "./dashboard.js";
import { hideAuthTini, showAuthTini } from "./hero.js";
import { clearAllListeners, clearAllFirestoreListeners } from "./listenerManager.js";
import { clearSharedState, fetchSharedProfile } from "./sharedState.js";
import { initFluid } from "./fluid.js";
import { initSheets } from "./sheet.js";
import { clearUndo } from "./undo.js";
import { isSafeImageUrl } from "./utils.js";
// ---------- DOM referansları ----------
const authScreen = document.getElementById("auth-screen");
const appScreen = document.getElementById("app-screen");

// ---------- iOS Safari / PWA Viewport & İlk Açılış Yerleşim Senkronizasyonu ----------
function syncIosViewport() {
    try {
        const vv = window.visualViewport;
        const innerH = window.innerHeight || document.documentElement.clientHeight || 0;
        // Sanal klavye açıkken (yükseklik %75'in altına düştüyse) --app-vh'yi daraltma
        const vh = (vv && vv.height >= innerH * 0.75) ? Math.round(vv.height) : innerH;
        if (vh > 0) {
            document.documentElement.style.setProperty('--app-vh', `${vh}px`);
        }
        if (window.scrollY !== 0) {
            window.scrollTo(0, 0);
        }
    } catch {}
}

function settleIosInitialPaint() {
    syncIosViewport();
    const appContainer = document.getElementById('app-container');
    if (appContainer) appContainer.scrollTop = 0;

    const repaintStickyAndNav = () => {
        syncIosViewport();
        const nav = document.getElementById('main-bottom-navbar');
        if (nav && !nav.classList.contains('hidden')) {
            nav.style.translate = '0 1px';
            void nav.offsetHeight;
            nav.style.translate = '';
        }
        const activeHeader = document.querySelector('#app-screen .view:not(.hidden) header');
        if (activeHeader) {
            activeHeader.style.position = 'relative';
            void activeHeader.offsetHeight;
            activeHeader.style.position = '';
        }
    };

    requestAnimationFrame(() => {
        repaintStickyAndNav();
    });
    if (document.fonts && document.fonts.status !== 'loaded' && document.fonts.ready) {
        document.fonts.ready.then(() => requestAnimationFrame(repaintStickyAndNav)).catch(() => {});
    }
}

// iOS 26 durum çubuğunun rengini #status-edge'den alır ama üst kenara yalnızca sabit bir öğe
// eklenip çıkınca bakar, rengi aynı bulursa da ekranı tazelemez. Açılışta bunu kaçırınca başlık
// bulanık kalıyor; şerit aynı karede sökülüp takılır, rengi bir an gözle seçilmeyecek kadar oynar.
const HOME_SCREEN_APP = navigator.standalone === true;
function refreshStatusEdge() {
    const edge = document.getElementById('status-edge');
    if (!edge) return;
    const reattach = (tinted) => {
        edge.style.display = 'none';
        void edge.offsetHeight;
        edge.classList.toggle('is-tinted', tinted);
        edge.style.display = '';
        void edge.offsetHeight;
    };
    reattach(true);
    setTimeout(() => reattach(false), 90);
}
function scheduleStatusEdge(delays = [0, 400, 1200, 3000]) {
    if (HOME_SCREEN_APP) delays.forEach(ms => setTimeout(refreshStatusEdge, ms));
}
if (HOME_SCREEN_APP) {
    window.addEventListener('pageshow', () => scheduleStatusEdge());
    window.addEventListener('resize', () => scheduleStatusEdge([100, 800]), { passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleStatusEdge([0, 500]); });
    // Tema değişince durum çubuğu da yeni rengi alsın
    new MutationObserver(() => scheduleStatusEdge([0, 400])).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-palette'] });
}

syncIosViewport();
window.addEventListener('resize', syncIosViewport, { passive: true });
window.addEventListener('orientationchange', () => setTimeout(syncIosViewport, 120), { passive: true });
window.addEventListener('pageshow', settleIosInitialPaint, { passive: true });
if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncIosViewport, { passive: true });
}

// ---------- Geçici iOS Viewport Ölçüm Paneli (?debug=1) ----------
if (new URLSearchParams(window.location.search).get('debug') === '1') {
    const initViewportDebugBox = () => {
        if (document.getElementById('ios-viewport-debug-box')) return;
        const probe = document.createElement('div');
        probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom,0px);';
        document.body.appendChild(probe);

        const box = document.createElement('pre');
        box.id = 'ios-viewport-debug-box';
        box.style.cssText = 'position:fixed;left:8px;bottom:88px;z-index:9999;max-width:260px;padding:8px 10px;margin:0;border-radius:12px;background:var(--card);color:var(--label);box-shadow:var(--float);font:10px/1.35 ui-monospace,monospace;white-space:pre-wrap;pointer-events:auto;';
        document.body.appendChild(box);

        const updateBox = () => {
            const nav = document.getElementById('main-bottom-navbar');
            const appEl = document.getElementById('app-container');
            const saBottom = getComputedStyle(probe).paddingBottom;
            const htmlBg = getComputedStyle(document.documentElement).backgroundColor;
            const dmStandalone = window.matchMedia ? window.matchMedia('(display-mode: standalone)').matches : 'n/a';
            const navBot = nav ? Math.round(nav.getBoundingClientRect().bottom) : 'none';
            const hHtml = Math.round(document.documentElement.getBoundingClientRect().height);
            const hBody = Math.round(document.body.getBoundingClientRect().height);
            const hApp = appEl ? Math.round(appEl.getBoundingClientRect().height) : 'none';
            box.textContent = [
                `innerH: ${window.innerHeight}`,
                `vvH: ${window.visualViewport ? Math.round(window.visualViewport.height) : 'n/a'}`,
                `screenH: ${window.screen ? window.screen.height : 'n/a'}`,
                `clientH: ${document.documentElement.clientHeight}`,
                `safeBot: ${saBottom}`,
                `nav.standalone: ${String(navigator.standalone)}`,
                `dm.standalone: ${dmStandalone}`,
                `nav.bottom: ${navBot}`,
                `html.bg: ${htmlBg}`,
                `rectH html/body/app: ${hHtml}/${hBody}/${hApp}`
            ].join('\n');
        };

        updateBox();
        window.addEventListener('resize', updateBox, { passive: true });
        window.addEventListener('orientationchange', () => setTimeout(updateBox, 150), { passive: true });
        window.addEventListener('pageshow', updateBox, { passive: true });
        document.addEventListener('viewChanged', () => setTimeout(updateBox, 50));
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', updateBox, { passive: true });
        }
        setTimeout(updateBox, 300);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initViewportDebugBox);
    } else {
        initViewportDebugBox();
    }
}

// ---------- Başlangıç ----------
initSheets();
initFluid();
setupAuthUI();

// ---------- Oturum durumu ----------
onAuthStateChanged(auth, async (user) => {
    const appContainer = document.getElementById("app-container");
    if (appContainer) appContainer.classList.remove("hidden");

    if (user) {
        try {
            if (!user.isAnonymous && !user.emailVerified) {
                authScreen.classList.add("hidden");
                authScreen.classList.remove("flex");
                appScreen.classList.add("hidden");
                document.getElementById("verification-screen").classList.remove("hidden");
                document.getElementById("verification-screen").classList.add("flex");
                return;
            } else {
                document.getElementById("verification-screen").classList.add("hidden");
                document.getElementById("verification-screen").classList.remove("flex");
            }

            authScreen.classList.add("hidden");
            authScreen.classList.remove("flex");
            hideAuthTini();
            appScreen.classList.remove("hidden");
            const bottomNav = document.getElementById("main-bottom-navbar");
            if (bottomNav) bottomNav.classList.remove("hidden");
            settleIosInitialPaint();
            scheduleStatusEdge();

            if (user.uid !== localStorage.getItem('uid')) {
                if (_clearHooks.profile) _clearHooks.profile();
                clearSharedState();
            }
            localStorage.setItem('uid', user.uid);

            // Yalnızca Dashboard + hafif profil fotoğrafı başlar; diğer tüm modüller sekme açılınca lazy-load edilir
            setTimeout(() => initDashboard(user.uid), 0);
            setTimeout(() => startMedsInBackground(user.uid), 3000);   // ilk açılışı yavaşlatmasın
            setTimeout(() => startReminders(user.uid), 1500);
            setTimeout(() => startBrief(user.uid), 600);
            setTimeout(() => startPush(user.uid), 7000);
            setTimeout(() => startWeekly(user.uid), 900);
            setTimeout(() => startPriceWatch(user.uid), 4000);
            setTimeout(() => startQuestStrip(user.uid), 1100);
            try {
                const medsRaw = localStorage.getItem(`miz_meds_dash_${user.uid}`);
                if (medsRaw) {
                    const md = JSON.parse(medsRaw);
                    if (md.dateStr === todayYMD() && md.total > 0) paintRingBox('meds', md.taken, `/${md.total} doz`, md.taken / md.total, `İlaç ve takviye: bugün ${md.total} dozdan ${md.taken} tanesi alındı`);
                    else if (md.activeCount > 0) paintRingBox('meds', md.activeCount, ' ürün', 0, `İlaç ve takviye: ${md.activeCount} ürün`);
                }
            } catch {}
            fetchSharedProfile(user.uid).then(profileData => {
                if (profileData && isSafeImageUrl(profileData.photoUrl)) {
                    const safeUrl = profileData.photoUrl.trim();
                    document.querySelectorAll('.user-profile-img').forEach(img => { img.src = safeUrl; });
                }
            }).catch(() => {});


        } catch (err) {
            console.error("Login transition error:", err);
            alert("Giriş yapılırken bir hata oluştu: " + err.message);
        }
    } else {
        // Eğer daha önceden uygulamaya girilmişse (DOM kirlenmiş olabilir), en temiz çıkış sayfa yenilemektir.
        if (localStorage.getItem('uid')) {
            localStorage.removeItem('uid');
            // Çıkıştan sonra bu cihaza hesabın bildirimleri gelmesin (IndexedDB planı ve abonelik temizliği)
            const leave = (async () => {
                try {
                    const open = indexedDB.open('mizirap-push', 1);
                    open.onupgradeneeded = () => open.result.createObjectStore('plan');
                    await new Promise(res => {
                        open.onerror = res;
                        open.onsuccess = () => {
                            const tx = open.result.transaction('plan', 'readwrite');
                            tx.objectStore('plan').put([], 'items');
                            tx.oncomplete = tx.onerror = () => { open.result.close(); res(); };
                        };
                    });
                } catch {}
                await (await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription())?.unsubscribe();
            })();
            Promise.race([leave.catch(() => {}), new Promise(done => setTimeout(done, 1500))]).then(() => window.location.reload());
            return;
        }

        // Oturum açılmamışsa auth-screen zaten default olarak açıktır.
        authScreen.classList.remove("hidden");
        authScreen.classList.add("flex");
        showAuthTini();
        appScreen.classList.add("hidden");
        document.getElementById("verification-screen").classList.add("hidden");
        document.getElementById("verification-screen").classList.remove("flex");
        
        const bottomNav = document.getElementById("main-bottom-navbar");
        if (bottomNav) bottomNav.classList.add("hidden");
        

        window.scrollTo(0, 0);
        const appContainer = document.getElementById('app-container');
        if (appContainer) appContainer.style.overflow = ''; // Modal vs. açık kaldıysa temizle

        // Login formunu varsayılan yap
        const loginForm = document.getElementById("login-form");
        const registerForm = document.getElementById("register-form");
        if (loginForm && registerForm) {
            loginForm.classList.remove("hidden");
            registerForm.classList.add("hidden");
            document.querySelectorAll(".auth-tab").forEach(b => {
                b.classList.remove("active", "text-ink");
                b.classList.add("text-ink-2");
                if (b.dataset.auth === "login") {
                    b.classList.add("active", "text-ink");
                    b.classList.remove("text-ink-2");
                }
            });
        }

        // Temizlik işlemleri (Logout sonrası state sıfırlama)
        clearAllListeners();
        clearAllFirestoreListeners();
        clearSharedState();
        clearDashboard();
        clearUndo();
        Object.values(_clearHooks).forEach(fn => {
            try { if (typeof fn === 'function') fn(); } catch {}
        });
    }
});

// ---------- Lazy Load State ----------
const _clearHooks = {};
let _renderSplitView = null;

// ---------- Global Proxy Fonksiyonlar ----------
window.openProgressDetail = async function(exerciseId, exerciseName, category) {
    try {
        const { openProgressDetail } = await import('./exerciseDetail.js');
        openProgressDetail(exerciseId, exerciseName, category);
    } catch(err) {
        console.error("exerciseDetail modülü yüklenemedi:", err);
    }
};

window.openChallenge = async function(type) {
    const uid = localStorage.getItem('uid');
    if (!uid) return;
    history.pushState({ view: 'view-challenge', challengeType: type }, "", "?view=view-challenge&c=" + encodeURIComponent(type));
    await window.showView('view-challenge');
    try {
        const mod = await import('./challenges.js');
        _clearHooks.challenges = mod.clearChallenges;
        await mod.initChallengeView(uid, type);
    } catch (err) {
        console.error("challenges modülü yüklenemedi:", err);
    }
};

window.openProfileSection = async function(sectionId, options = {}) {
    const uid = localStorage.getItem('uid');
    if (!uid) return;
    const profileView = document.getElementById('view-profile');
    const alreadyOnProfile = profileView && !profileView.classList.contains('hidden');
    if (!alreadyOnProfile) {
        history.pushState({ view: 'view-profile' }, "", "?view=view-profile");
        await window.showView('view-profile');
    } else if (!_modulePromises.profile) {
        await window.showView('view-profile');
    }
    if (typeof window.openProfileSectionImpl === 'function') {
        window.openProfileSectionImpl(sectionId, { pushHistory: true, ...options });
    }
};

let aiChatInitPromise = null;
async function lazyToggleAiChatPanel(options) {
    const uid = localStorage.getItem('uid');
    if (!uid) return;
    if (!aiChatInitPromise) {
        aiChatInitPromise = import('./ai-chat.js').then(m => {
            m.initAiChat(uid);
            return m;
        }).catch(err => {
            aiChatInitPromise = null;
            console.error("ai-chat modülü yüklenemedi:", err);
        });
    }
    await aiChatInitPromise;
    if (window.toggleAiChatPanel && window.toggleAiChatPanel !== lazyToggleAiChatPanel) {
        window.toggleAiChatPanel(options);
    }
}
window.toggleAiChatPanel = lazyToggleAiChatPanel;

// Başka ekranlardan asistana hazır soru gönderir
window.askAssistant = async function(text) {
    if (!document.body.classList.contains('ai-chat-open')) await window.toggleAiChatPanel();
    window.fillAiPrompt?.(text, true);
};

window.openMealPlan = () => import('./meal-plan.js').then(m => m.openMealPlan(localStorage.getItem('uid')))
    .catch(err => console.error("Yemek planı açılamadı:", err));

window.loadMarket = () => loadModule('market', localStorage.getItem('uid')).then(() => import('./market.js'));
window.openMarketCompare = (name) => window.loadMarket().then(m => m.openCompare(name))
    .catch(err => console.error("Fiyat karşılaştırma açılamadı:", err));

// ---------- Sekme (view) geçişleri (Uygulama İçi, History API Destekli) ----------
// Her ekranın modülü ilk açılışta yüklenir
const VIEW_MODULES = {
    'view-water': 'water',
    'view-profile': 'profile',
    'view-calories': 'calories',
    'view-foods': 'calories',
    'view-finance': 'finance',
    'view-finance-detail': 'finance',
    'view-books': 'books',
    'view-reader': 'reader',
    'view-movies': 'movies',
    'view-shopping': 'shopping',
    'view-history': 'history',
    'view-tools': 'tools',
    'view-meds': 'meds',
    'view-workout': 'workout',
    'view-my-splits': 'workout',
    'view-exercise-library': 'workout',
    'view-progress': 'workout',
    'view-stretch': 'stretch',
    'view-stretch-player': 'stretch',
    'view-reminders': 'reminders',
    'view-games': 'games',
    'view-game': 'games',
    'view-body': 'body',
    'view-search': 'search',
    'view-tasks': 'tasks',
    'view-day': 'day',
    'view-stash': 'stash',
    'view-quests': 'quests',
    'view-pals': 'pals',
    'view-focus': 'focus',
    'view-report': 'report',
    'view-reading': 'reading',
    'view-reading-session': 'reading',
    'view-english': 'english',
    'view-english-play': 'english'
};
const MODULE_LOADERS = {
    water: async (uid) => { const m = await import('./water.js'); _clearHooks.water = m.clearWater; m.initWater(uid); },
    profile: async (uid) => { const m = await import('./profile.js'); _clearHooks.profile = m.clearProfile; m.initProfile(uid); },
    calories: async (uid) => { const m = await import('./calories.js'); _clearHooks.calories = m.clearCalories; m.initCalories(uid); },
    finance: async (uid) => { const m = await import('./finance.js'); _clearHooks.finance = m.clearFinance; m.initFinance(uid); },
    books: async (uid) => { const m = await import('./books.js'); _clearHooks.books = m.clearBooks; m.initBooks(uid); },
    reader: async (uid) => { const m = await import('./reader.js'); _clearHooks.reader = m.clearReader; m.initReader(uid); },
    movies: async (uid) => { const m = await import('./movies.js'); _clearHooks.movies = m.clearMovies; m.initMovies(uid); },
    shopping: async (uid) => { const m = await import('./shopping.js'); _clearHooks.shopping = m.clearShopping; m.initShopping(uid); },
    market: async (uid) => { const m = await import('./market.js'); _clearHooks.market = m.clearMarket; m.initMarket(uid); },
    history: async (uid) => { const m = await import('./history.js'); _clearHooks.history = m.clearHistory; m.initHistory(uid); },
    tools: async (uid) => { const m = await import('./tools.js'); _clearHooks.tools = m.clearTools; m.initTools(uid); },
    meds: async (uid) => { const m = await import('./meds.js'); _clearHooks.meds = m.clearMeds; m.initMeds(uid); },
    stretch: async (uid) => { const m = await import('./stretch.js'); _clearHooks.stretch = m.clearStretch; m.initStretch(uid); },
    reminders: async (uid) => { const m = await import('./reminders.js'); _clearHooks.reminders = m.clearReminders; m.initReminders(uid); },
    games: async (uid) => {
        const [m] = await Promise.all([import('./games.js'), ensureGamesCss()]);
        _clearHooks.games = m.clearGames;
        m.initGames(uid);
    },
    search: async (uid) => { const m = await import('./search.js'); _clearHooks.search = m.clearSearch; m.initSearch(uid); },
    body: async (uid) => { const m = await import('./body.js'); _clearHooks.body = m.clearBody; m.initBody(uid); },
    tasks: async (uid) => { const m = await import('./tasks.js'); _clearHooks.tasks = m.clearTasks; m.initTasks(uid); },
    stash: async (uid) => { const m = await import('./stash.js'); _clearHooks.stash = m.clearStash; m.initStash(uid); },
    day: async (uid) => { const m = await import('./day.js'); _clearHooks.day = m.clearDay; await m.initDay(uid); },
    quests: async (uid) => { const m = await import('./quests.js'); _clearHooks.quests = m.clearQuests; await m.initQuests(uid); },
    pals: async (uid) => { const m = await import('./pals.js'); _clearHooks.pals = m.clearPals; await m.initPals(uid); },
    focus: async (uid) => { const m = await import('./focus.js'); _clearHooks.focus = m.clearFocus; m.initFocus(uid); },
    report: async (uid) => { const m = await import('./report.js'); _clearHooks.report = m.clearReport; await m.initReport(uid); },
    reading: async (uid) => { const m = await import('./reading.js'); _clearHooks.reading = m.clearReading; m.initReading(uid); },
    english: async (uid) => { const m = await import('./english.js'); _clearHooks.english = m.clearEnglish; m.initEnglish(uid); },
    workout: async (uid) => {
        window.__loadScript?.(window.__SORTABLE_URL).catch(() => {});
        const m = await import('./workout.js');
        _clearHooks.workout = m.clearWorkout;
        _renderSplitView = m.renderSplitView;
        m.initWorkout(uid);
    }
};
const _modulePromises = {};
let _viewRequest = 0;
const GAMES_CSS_URL = 'games.css?v=20261231-10';
let _gamesCssPromise = null;

function ensureGamesCss() {
    if (_gamesCssPromise) return _gamesCssPromise;
    _gamesCssPromise = new Promise((resolve, reject) => {
        const existing = document.querySelector('link[data-games-css]');
        if (existing) return resolve();
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = GAMES_CSS_URL;
        link.dataset.gamesCss = '1';
        link.onload = resolve;
        link.onerror = (err) => {
            _gamesCssPromise = null;
            link.remove();
            reject(err);
        };
        document.head.appendChild(link);
    });
    return _gamesCssPromise;
}

// Aynı modül hızlı dokunuşlarda iki kez başlatılmaz
function loadModule(key, uid) {
    if (!_modulePromises[key]) {
        import(`./screens/${key}.js`).catch(() => {});   // HTML'i modülle aynı anda insin; hatayı aşağıdaki yükleme bildirir
        _modulePromises[key] = MODULE_LOADERS[key](uid).catch(err => {
            delete _modulePromises[key];
            throw err;
        });
    }
    return _modulePromises[key];
}

// İlaç modülü iki durumda ekranı açılmadan arka planda başlar: hatırlatma açıksa
// ya da ana ekran kutusunda bugünün bilgisi yoksa (yeni gün, yeni cihaz)
function startMedsInBackground(uid) {
    if (localStorage.getItem('uid') !== uid) return;
    const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
    const reminds = typeof Notification !== 'undefined' && Notification.permission === 'granted' && read(`miz_meds_prefs_${uid}`).notifyEnabled;
    if (reminds || read(`miz_meds_dash_${uid}`).dateStr !== todayYMD()) {
        loadModule('meds', uid).catch(err => console.warn('İlaç takibi başlatılamadı:', err));
    }
}

let _briefLoaded = false;
function isBriefDueNow(uid) {
    const now = new Date();
    const h = now.getHours();
    const period = h >= 5 && h < 12 ? 'sabah' : h >= 18 ? 'aksam' : null;
    if (!period) return false;
    try {
        if (localStorage.getItem(`miz_brief_closed_${uid}`)?.startsWith(`${todayYMD()}_`)) return false;     // brief.js closedToday ile aynı kural
    } catch {}
    return true;
}

function startBrief(uid) {
    if (localStorage.getItem('uid') !== uid || _briefLoaded || !isBriefDueNow(uid)) return;
    _briefLoaded = true;
    import('./brief.js').then(m => {
        _clearHooks.brief = () => { _briefLoaded = false; m.clearBrief(); };
        m.initBrief(uid);
    }).catch(err => {
        _briefLoaded = false;
        console.warn('Günlük özet başlatılamadı:', err);
    });
}

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
        const uid = localStorage.getItem('uid');
        if (uid) startBrief(uid);
    }
});
document.addEventListener('viewChanged', (e) => {
    if (e.detail?.viewId === 'view-dashboard') {
        const uid = localStorage.getItem('uid');
        if (uid) startBrief(uid);
    }
});

// Uygulama kapalıyken bildirim planı (push.js)
let _pushPromise = null;
function loadPush() {
    if (!_pushPromise) {
        _pushPromise = import('./push.js').catch(err => {
            _pushPromise = null;
            throw err;
        });
    }
    return _pushPromise;
}

function hasPushWork(uid) {
    try {
        if (localStorage.getItem(`miz_reminders_notify_${uid}`) === '1') return true;
        if (JSON.parse(localStorage.getItem(`miz_meds_prefs_${uid}`) || '{}').notifyEnabled) return true;
        const sent = localStorage.getItem(`miz_push_sent_${uid}`) || '';
        if (sent.includes('|dirty:')) return true;
    } catch {}
    return false;
}

function startPush(uid) {
    if (localStorage.getItem('uid') !== uid) return;
    const go = () => loadPush().then(m => m.syncPush(uid)).catch(err => console.warn('Bildirim planı hazırlanamadı:', err));
    if (hasPushWork(uid)) { go(); return; }
    // Bildirim kapalıysa yalnızca yarım kalmış eski abonelik varsa push.js'i yükle
    navigator.serviceWorker?.getRegistration?.()
        .then(r => r?.pushManager?.getSubscription?.())
        .then(sub => { if (sub && localStorage.getItem('uid') === uid) go(); })
        .catch(() => {});
}

// İlk 7 saniyede yapılan silme/değişiklik kaçmasın diye planChanged açılıştan itibaren dinlenir
window.__mizPushHooked = true;
document.addEventListener('mizirap:planChanged', (e) => {
    const uid = localStorage.getItem('uid');
    if (!uid) return;
    const detail = e.detail || {};
    if (detail.mutated === false && !hasPushWork(uid)) return;
    loadPush().then(m => m.syncPush(uid, detail)).catch(err => console.warn('Bildirim planı güncellenemedi:', err));
});

function startWeekly(uid) {
    if (localStorage.getItem('uid') !== uid || new Date().getDay() !== 0) return;
    import('./weekly.js').then(m => { _clearHooks.weekly = m.clearWeekly; m.initWeekly(uid); }).catch(err => console.warn('Haftalık özet başlatılamadı:', err));
}

// Günlük görevler ana sayfa açılınca kayıtlardan hesaplanır
function startQuestStrip(uid) {
    if (localStorage.getItem('uid') !== uid) return;
    import('./quests.js').then(m => { _clearHooks.quests = m.clearQuests; m.startQuests(uid); }).catch(err => console.warn('Günlük görevler başlatılamadı:', err));
    import('./day.js').then(m => { _clearHooks.day = m.clearDay; m.startDay(uid); }).catch(err => console.warn('Günün akışı başlatılamadı:', err));
}

// Listedeki ürünlerin fiyatına günde bir kez bakılır; ucuzlayan sabah/akşam özetinde ve alışveriş listesinde yazar
function startPriceWatch(uid) {
    if (localStorage.getItem('uid') !== uid) return;
    import('./price-watch.js')
        .then(m => m.watchPrices(uid))
        .catch(err => console.warn('Fiyat takibi çalışmadı:', err));
}

function todayYMD() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

// Uygulama içi hatırlatıcılar hangi ekranda olunursa olsun çalışır
function startReminders(uid) {
    if (localStorage.getItem('uid') !== uid) return;
    loadModule('reminders', uid).catch(err => console.warn('Hatırlatıcılar başlatılamadı:', err));
}

// Yükleme 180 ms'yi aşarsa dönen simge görünür
async function ensureModule(key, uid) {
    const loading = loadModule(key, uid);
    let loader = null;
    const timer = setTimeout(() => {
        loader = document.createElement('div');
        loader.className = 'mzr-page-loader fixed inset-0 z-[200] flex items-center justify-center';
        loader.innerHTML = '<div class="w-9 h-9 rounded-full border-4 border-sep border-t-blue animate-spin"></div>';
        document.body.appendChild(loader);
    }, 180);
    try {
        await loading;
    } finally {
        clearTimeout(timer);
        loader?.remove();
    }
}

window.showView = async function(viewId) {
    // Dinleyiciler her modülün kendi viewChanged olayında yönetilir
    // Market artık Alışveriş ekranının bir sekmesi; eski bağlantılar oraya açılır
    const tab = viewId === 'view-market' ? 'prices' : undefined;
    if (tab) viewId = 'view-shopping';
    const uid = localStorage.getItem('uid');
    const modKey = VIEW_MODULES[viewId];
    const request = ++_viewRequest;

    if (uid && modKey) {
        try {
            await ensureModule(modKey, uid);
        } catch (err) {
            console.error(viewId, "lazy load hatası:", err);
            alert(navigator.onLine
                ? 'Bu bölüm yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.'
                : 'Bu bölüm henüz cihaza inmedi. İnternet bağlantısı gelince açabilirsin.');
        }
        // Yükleme sürerken başka bir ekrana geçildiyse ya da ekran inemediyse açık olan kalsın
        if (request !== _viewRequest || !document.getElementById(viewId)) return;
    }

    document.querySelectorAll(".view").forEach(v => {
        v.classList.add("hidden");
    });
    const target = document.getElementById(viewId);
    if(target) {
        target.classList.remove("hidden");
        
        // Update Bottom Navbar Active States
        document.querySelectorAll('#main-bottom-navbar .nav-tab').forEach(tab => {
            const isActive = tab.dataset.target === viewId;
            tab.classList.toggle('is-active', isActive);
            if (isActive) tab.setAttribute('aria-current', 'page');
            else tab.removeAttribute('aria-current');
        });

        const appContainer = document.getElementById('app-container');
        if (appContainer) appContainer.scrollTop = 0;
        window.scrollTo(0, 0);
        
        if (viewId === 'view-workout') {
            if (_renderSplitView) _renderSplitView();
            if (uid) {
                import('./challenges.js')
                    .then(m => m.refreshChallengeCardSubtitles && m.refreshChallengeCardSubtitles(uid))
                    .catch(() => {});
            }
        }



        document.dispatchEvent(new CustomEvent('viewChanged', { detail: { viewId, tab } }));
    } else {
        const dash = document.getElementById("view-dashboard");
        if (dash) {
            dash.classList.remove("hidden");
            const appContainer = document.getElementById('app-container');
        if (appContainer) appContainer.scrollTop = 0;
        window.scrollTo(0, 0);
            document.dispatchEvent(new CustomEvent('viewChanged', { detail: { viewId: "view-dashboard" } }));
        }
    }
};

function applyPopstateState(state) {
    if (state && state.view === 'view-challenge' && state.challengeType) {
        const uid = localStorage.getItem('uid');
        window.showView('view-challenge').then(() => {
            if (uid) {
                import('./challenges.js')
                    .then(m => {
                        _clearHooks.challenges = m.clearChallenges;
                        m.initChallengeView(uid, state.challengeType);
                    })
                    .catch(err => console.error('Hedef program ekranı açılamadı:', err));
            }
        });
    } else if (state && state.view === 'view-profile') {
        const profileView = document.getElementById('view-profile');
        const alreadyOnProfile = profileView && !profileView.classList.contains('hidden');
        if (state.profileSection) {
            if (alreadyOnProfile && typeof window.openProfileSectionImpl === 'function') {
                window.openProfileSectionImpl(state.profileSection, { pushHistory: false });
            } else {
                window.showView('view-profile').then(() => {
                    if (typeof window.openProfileSectionImpl === 'function') {
                        window.openProfileSectionImpl(state.profileSection, { pushHistory: false });
                    }
                });
            }
        } else if (alreadyOnProfile && typeof window.closeProfileSectionToList === 'function') {
            window.closeProfileSectionToList({ restoreScroll: true });
        } else {
            window.showView('view-profile').then(() => {
                if (typeof window.closeProfileSectionToList === 'function') {
                    window.closeProfileSectionToList({ restoreScroll: false });
                }
            });
        }
    } else if (state && state.view === 'view-finance-detail') {
        const detailView = document.getElementById('view-finance-detail');
        const alreadyOnDetail = detailView && !detailView.classList.contains('hidden');
        if (alreadyOnDetail && typeof window.syncFinanceDetailPanel === 'function') {
            window.syncFinanceDetailPanel(state.financePanel || null);
        } else {
            window.showView('view-finance-detail').then(() => {
                if (state.financePanel && typeof window.syncFinanceDetailPanel === 'function') {
                    window.syncFinanceDetailPanel(state.financePanel);
                }
            });
        }
    } else if (state && state.view === 'view-active-session') {
        window.showView('view-workout')
            .then(() => import('./activeSession.js'))
            .then(m => {
                // Bu arada başka ekrana geçildiyse ya da seans bittiyse dokunma
                if (history.state?.view !== 'view-active-session') return;
                if (!m.resumeActiveSession()) history.replaceState({ view: 'view-workout' }, '', '?view=view-workout');
            })
            .catch(err => console.error('Antrenman ekranına dönülemedi:', err));
    } else if (state && state.view) {
        if (typeof window.closeProfileSectionToList === 'function' && window.getActiveProfileSection && window.getActiveProfileSection()) {
            window.closeProfileSectionToList({ restoreScroll: false });
        }
        window.showView(state.view);
    } else {
        if (typeof window.closeProfileSectionToList === 'function' && window.getActiveProfileSection && window.getActiveProfileSection()) {
            window.closeProfileSectionToList({ restoreScroll: false });
        }
        window.showView("view-dashboard");
    }
}

window.addEventListener("popstate", (e) => {
    if (window.__bypassProfilePopGuard) {
        window.__bypassProfilePopGuard = false;
        applyPopstateState(e.state);
        return;
    }

    const profileView = document.getElementById('view-profile');
    const onProfile = profileView && !profileView.classList.contains('hidden');
    const activeSec = (onProfile && typeof window.getActiveProfileSection === 'function') ? window.getActiveProfileSection() : null;

    if (activeSec) {
        if (typeof window.hasProfileUnsavedChanges === 'function' && window.hasProfileUnsavedChanges()) {
            history.pushState({ view: 'view-profile', profileSection: activeSec }, '', '?view=view-profile&section=' + encodeURIComponent(activeSec));
            if (typeof window.confirmLeaveProfileSection === 'function') {
                window.confirmLeaveProfileSection(() => {
                    window.__bypassProfilePopGuard = true;
                    history.back();
                });
            }
            return;
        }
        if ((activeSec === 'personal' || activeSec === 'body') && typeof window.flushProfileAutoSave === 'function') {
            window.flushProfileAutoSave().then((res) => {
                if (res && res.invalid) {
                    history.pushState({ view: 'view-profile', profileSection: activeSec }, '', '?view=view-profile&section=' + encodeURIComponent(activeSec));
                    return;
                }
                applyPopstateState(e.state);
            });
            return;
        }
    }

    applyPopstateState(e.state);
});

document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest('[role="button"].nav-tab');
    if (!card || card.tagName === "BUTTON" || card.tagName === "A") return;
    e.preventDefault();
    card.click();
});

// Aynı başlık altındaki sekmeler (İngilizce ve Hızlı Okuma, Kitaplar ve Film): geçmişe yeni kayıt eklenmez
document.addEventListener('click', (e) => {
    const view = e.target.closest('[data-sibling]')?.dataset.sibling;
    if (!view || document.querySelector('.view:not(.hidden)')?.id === view) return;
    history.replaceState({ view }, '', '?view=' + view);
    window.showView(view);
});

document.addEventListener("click", (e) => {
    const tab = e.target.closest(".nav-tab");
    if (!tab) return;

    if (window.isEditMode) {
        e.preventDefault();
        return;
    }

    const targetId = tab.dataset.target;
    if (!targetId) return;

    e.preventDefault();

    const navigateToTab = () => {
        // Check if we are currently on a sub-page of the Workout tab, and the user clicked the Workout tab.
        // If so, act as a "Back" button instead of pushing a duplicate state.
        const currentView = document.querySelector('.view:not(.hidden)');
        const isWorkoutSubPage = currentView && (currentView.id === 'view-exercise-library' || currentView.id === 'view-challenge');
        if (targetId === 'view-workout' && isWorkoutSubPage) {
            history.back();
            return;
        }

        // Profil alt ekranındayken başka bir sekmeye geçiliyorsa liste durumunu sıfırla
        if (targetId === 'view-profile' && typeof window.closeProfileSectionToList === 'function') {
            window.closeProfileSectionToList({ restoreScroll: false });
        }

        // Revert replaceState back to pushState so that the back button functions properly for the history stack.
        history.pushState({view: targetId}, "", "?view=" + targetId);
        window.showView(targetId).then(() => {
            if (targetId === 'view-profile' && typeof window.closeProfileSectionToList === 'function') {
                window.closeProfileSectionToList({ restoreScroll: false });
            }
        });
    };

    const currentView = document.querySelector('.view:not(.hidden)');
    if (currentView && currentView.id === 'view-profile') {
        const activeSec = typeof window.getActiveProfileSection === 'function' ? window.getActiveProfileSection() : null;
        if (activeSec && typeof window.hasProfileUnsavedChanges === 'function' && window.hasProfileUnsavedChanges()) {
            if (typeof window.confirmLeaveProfileSection === 'function') {
                window.confirmLeaveProfileSection(() => {
                    if (typeof window.closeProfileSectionToList === 'function') {
                        window.closeProfileSectionToList({ restoreScroll: false });
                    }
                    navigateToTab();
                });
            }
            return;
        }
        if ((activeSec === 'personal' || activeSec === 'body') && typeof window.flushProfileAutoSave === 'function') {
            window.flushProfileAutoSave().then((res) => {
                if (res && res.invalid) return;
                if (typeof window.closeProfileSectionToList === 'function') {
                    window.closeProfileSectionToList({ restoreScroll: false });
                }
                navigateToTab();
            });
            return;
        }
        if (activeSec && typeof window.closeProfileSectionToList === 'function') {
            window.closeProfileSectionToList({ restoreScroll: false });
        }
    }

    navigateToTab();
});

