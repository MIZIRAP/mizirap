import { auth } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { setupAuthUI } from "./auth.js";
import { initDashboard, clearDashboard } from "./dashboard.js";
import { clearAllListeners, clearAllFirestoreListeners } from "./listenerManager.js";
import { clearSharedState, fetchSharedProfile } from "./sharedState.js";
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
            nav.style.bottom = '1px';
            void nav.offsetHeight;
            nav.style.bottom = '0px';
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
        box.style.cssText = 'position:fixed;left:8px;bottom:88px;z-index:9999;max-width:260px;padding:8px 10px;margin:0;border-radius:12px;background:rgba(15,23,42,0.88);color:#F8FAFC;font:10px/1.35 ui-monospace,monospace;white-space:pre-wrap;pointer-events:auto;';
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
            appScreen.classList.remove("hidden");
            const bottomNav = document.getElementById("main-bottom-navbar");
            if (bottomNav) bottomNav.classList.remove("hidden");
            settleIosInitialPaint();

            
            if (user.uid !== localStorage.getItem('uid')) {
                if (_clearHooks.profile) _clearHooks.profile();
                clearSharedState();
            }
            localStorage.setItem('uid', user.uid);

            // Eğer isimsiz (anonim) girişse test kullanıcısı yaz, yoksa normal adı al
            const name = user.isAnonymous ? "Test Kullanıcısı" : (user.displayName || (user.email ? user.email.split('@')[0] : "Kullanıcı"));
            const dsName = document.getElementById("dashboard-user-name");
            if(dsName) dsName.textContent = name;

            const today = new Date();
            const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
            const dsDate = document.getElementById("dashboard-date");
            if(dsDate) dsDate.textContent = today.toLocaleDateString('tr-TR', options);

            // Yalnızca Dashboard + hafif profil fotoğrafı başlar; diğer tüm modüller sekme açılınca lazy-load edilir
            setTimeout(() => initDashboard(user.uid), 0);
            try {
                const medsRaw = localStorage.getItem(`miz_meds_dash_${user.uid}`);
                const mTitle = document.getElementById('dashboard-meds-title');
                const mSub = document.getElementById('dashboard-meds-sub');
                if (medsRaw && mTitle && mSub) {
                    const md = JSON.parse(medsRaw);
                    const now = new Date();
                    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                    if (md.dateStr === todayKey) {
                        mTitle.textContent = md.title || 'Takip Başlat';
                        mSub.textContent = md.sub || 'İlaç, takviye & vitamin planı';
                    } else if (md.activeCount > 0) {
                        mTitle.textContent = `${md.activeCount} aktif takip`;
                        mSub.textContent = md.lowStockCount > 0 ? `${md.lowStockCount} üründe az stok` : 'Günlük planı görüntüle';
                    }
                }
            } catch {}
            fetchSharedProfile(user.uid).then(profileData => {
                if (profileData && profileData.photoUrl) {
                    document.querySelectorAll('.user-profile-img').forEach(img => { img.src = profileData.photoUrl; });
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
            window.location.reload();
            return;
        }

        // Oturum açılmamışsa auth-screen zaten default olarak açıktır.
        authScreen.classList.remove("hidden");
        authScreen.classList.add("flex");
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
                b.classList.remove("active", "text-on-surface");
                b.classList.add("text-on-surface-variant");
                if (b.dataset.auth === "login") {
                    b.classList.add("active", "text-on-surface");
                    b.classList.remove("text-on-surface-variant");
                }
            });
        }

        // Temizlik işlemleri (Logout sonrası state sıfırlama)
        clearAllListeners();
        clearAllFirestoreListeners();
        clearSharedState();
        clearDashboard();
        Object.values(_clearHooks).forEach(fn => {
            try { if (typeof fn === 'function') fn(); } catch {}
        });
        if (loadedModules['view-challenge']) {
            import('./challenges.js').then(m => m.clearChallenges && m.clearChallenges());
        }
    }
});

// ---------- Lazy Load State ----------
const loadedModules = {};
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
        loadedModules['view-challenge'] = true;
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
    } else if (!loadedModules['profile']) {
        await window.showView('view-profile');
    }
    if (typeof window.openProfileSectionImpl === 'function') {
        window.openProfileSectionImpl(sectionId, { pushHistory: true, ...options });
    }
};

let aiChatInitPromise = null;
async function lazyToggleAiChatPanel() {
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
        window.toggleAiChatPanel();
    }
}
window.toggleAiChatPanel = lazyToggleAiChatPanel;

// ---------- Sekme (view) geçişleri (Uygulama İçi, History API Destekli) ----------
window.showView = async function(viewId) {
    // Dinleyiciler artık her modülün kendi viewChanged eventi içinde yönetiliyor (Zombie Listener Hijyeni).

    const uid = localStorage.getItem('uid');
    
    // Lazy Load logic (yalnızca ilk açılışta ilgili modülü yükle; >180ms sürerse spinner göster)
    const moduleKeyMap = {
        'view-water': 'water',
        'view-profile': 'profile',
        'view-calories': 'calories',
        'view-foods': 'calories',
        'view-finance': 'finance',
        'view-finance-detail': 'finance',
        'view-books': 'books',
        'view-movies': 'movies',
        'view-shopping': 'shopping',
        'view-history': 'history',
        'view-tools': 'tools',
        'view-meds': 'meds',
        'view-workout': 'workout',
        'view-my-splits': 'workout',
        'view-exercise-library': 'workout',
        'view-progress': 'workout'
    };
    const modKey = moduleKeyMap[viewId];

    if (uid && modKey && !loadedModules[modKey]) {
        let loader = null;
        const loaderTimer = setTimeout(() => {
            if (!document.getElementById('lazy-loader')) {
                loader = document.createElement('div');
                loader.id = 'lazy-loader';
                loader.className = 'fixed inset-0 z-[200] flex items-center justify-center bg-[#F0F2F8]/80';
                loader.innerHTML = '<div class="w-9 h-9 rounded-full border-4 border-[#D1D9E6] border-t-[#3B82F6] animate-spin"></div>';
                document.body.appendChild(loader);
            }
        }, 180);

        try {
            switch (modKey) {
                case 'water': {
                    const mod = await import('./water.js');
                    _clearHooks.water = mod.clearWater;
                    mod.initWater(uid);
                    break;
                }
                case 'profile': {
                    const mod = await import('./profile.js');
                    _clearHooks.profile = mod.clearProfile;
                    mod.initProfile(uid);
                    break;
                }
                case 'calories': {
                    const mod = await import('./calories.js');
                    _clearHooks.calories = mod.clearCalories;
                    mod.initCalories(uid);
                    break;
                }
                case 'finance': {
                    const mod = await import('./finance.js');
                    _clearHooks.finance = mod.clearFinance;
                    mod.initFinance(uid);
                    break;
                }
                case 'books': {
                    const mod = await import('./books.js');
                    _clearHooks.books = mod.clearBooks;
                    mod.initBooks(uid);
                    break;
                }
                case 'movies': {
                    const mod = await import('./movies.js');
                    _clearHooks.movies = mod.clearMovies;
                    mod.initMovies(uid);
                    break;
                }
                case 'shopping': {
                    const mod = await import('./shopping.js');
                    _clearHooks.shopping = mod.clearShopping;
                    mod.initShopping(uid);
                    break;
                }
                case 'history': {
                    const mod = await import('./history.js');
                    _clearHooks.history = mod.clearHistory;
                    mod.initHistory(uid);
                    break;
                }
                case 'tools': {
                    const mod = await import('./tools.js');
                    _clearHooks.tools = mod.clearTools;
                    mod.initTools(uid);
                    break;
                }
                case 'meds': {
                    const mod = await import('./meds.js');
                    _clearHooks.meds = mod.clearMeds;
                    mod.initMeds(uid);
                    break;
                }
                case 'workout': {
                    if (window.__loadScript) {
                        window.__loadScript(window.__SORTABLE_URL || 'https://cdn.jsdelivr.net/npm/sortablejs@1.15.6/Sortable.min.js').catch(() => {});
                    }
                    const workoutMod = await import('./workout.js');
                    _clearHooks.workout = workoutMod.clearWorkout;
                    _renderSplitView = workoutMod.renderSplitView;
                    workoutMod.initWorkout(uid);
                    break;
                }
            }
            loadedModules[modKey] = true;
            loadedModules[viewId] = true;
        } catch (err) {
            console.error(viewId, "lazy load hatası:", err);
        } finally {
            clearTimeout(loaderTimer);
            const existingLoader = document.getElementById('lazy-loader');
            if (existingLoader) existingLoader.remove();
        }
    }

    document.querySelectorAll(".view").forEach(v => {
        v.classList.add("hidden");
    });
    const target = document.getElementById(viewId);
    if(target) {
        target.classList.remove("hidden");
        
        // Update Bottom Navbar Active States
        document.querySelectorAll('#main-bottom-navbar .nav-tab').forEach(tab => {
            const span = tab.querySelector('span');
            if (tab.dataset.target === viewId) {
                tab.style.boxShadow = 'inset 4px 4px 8px #D1D9E6, inset -4px -4px 8px #FFFFFF';
                tab.classList.remove('text-[#64748B]');
                if (span) span.style.color = '#3B82F6';
            } else {
                tab.style.boxShadow = '';
                tab.classList.add('text-[#64748B]');
                if (span) span.style.color = '';
            }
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



        document.dispatchEvent(new CustomEvent('viewChanged', { detail: { viewId: viewId } }));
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
            if (uid) import('./challenges.js').then(m => m.initChallengeView(uid, state.challengeType));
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
        const isWorkoutSubPage = currentView && (currentView.id === 'view-exercise-library' || currentView.id === 'view-split-edit' || currentView.id === 'view-challenge');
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

