// sw.js — MIZIRAP Lightweight PWA Service Worker
// Strategy:
// - Cache-first for immutable/font/static assets (Google Fonts, Firebase 10.14.1 SDK, CSS, images)
// - Network-first (with cache fallback) for same-origin HTML & JS so updates appear immediately
// - Never intercept Firestore / Auth / Gemini API calls

const CACHE_NAME = 'mizirap-static-v117';
// Yazı tipleri, Firebase ve jsDelivr dosyaları sürümlü adreslerden gelir; yeni yayında silinip yeniden indirilmez
const VENDOR_CACHE = 'mizirap-vendor-v1';
// İlk kullanımda inen ağır dosyalar (three-lite, assets/squad, english/*, games.css); uygulama güncellenince silinmez
const LAZY_CACHE = 'mizirap-lazy-v1';
// Bağlantı yavaşsa kayıtlı sayfa en geç bu süre sonunda açılır (yenisi arkada iner, sonraki açılışta görünür)
const SLOW_NETWORK_MS = 1500;
const PAGE_KEY = new URL('./', self.location).href;
const PAGE_PATH = new URL(PAGE_KEY).pathname;
const STATIC_DATA_URLS = [
    'assets/foods-tr.json',
    'assets/words-tr.json',
    'manifest.json',
    'icon-192.png'
];
const FALLBACK_MUSCLE_MAP = 'assets/exercises/muscle-map.js?v=20261226-1';
const KEPT = 3;     // kaç sürümün dosyaları saklanır

function isOnDemandAsset(url) {
    const p = url.pathname;
    return p.includes('/assets/vendor/')
        || p.includes('/assets/squad/')
        || p.includes('/assets/games/')
        || p.includes('/english/')
        || p.endsWith('/games.css');
}

// Her sürüm çekirdek dosyalarını saklar; ağır bölümler (three-lite, assets/squad, english/*, games.css) ilk kullanımda
// LAZY_CACHE'e iner ve güncellemelerde daha önce inmiş olanlar korunur / yenilenir.
async function storeRelease() {
    const page = await fetch(PAGE_KEY, { cache: 'no-cache' });
    if (!page.ok) return;
    const html = await page.clone().text();
    const cache = await caches.open(CACHE_NAME);
    const lazyCache = await caches.open(LAZY_CACHE);
    await cache.put(PAGE_KEY, page);
    const allUrls = [...new Set([
        ...[...html.matchAll(/["'](?:\.\/)?([\w./-]+\.(?:js|css)\?v=[\w-]+)["']/g)].map(m => new URL(m[1], PAGE_KEY).href),
        ...STATIC_DATA_URLS.map(u => new URL(u, PAGE_KEY).href)
    ])];
    const eager = [];
    const onDemand = [];
    for (const u of allUrls) {
        if (isOnDemandAsset(new URL(u))) onDemand.push(u);
        else eager.push(u);
    }
    const store = async (url, target = cache) => {
        if (await target.match(url)) return;
        const res = await caches.match(url) || await fetch(url, { cache: 'no-cache' });
        if (res.ok) await target.put(url, res);
    };
    const next = async () => { while (eager.length) await store(eager.shift()).catch(() => {}); };
    await Promise.all(Array.from({ length: 6 }, next));
    // exercises.js içindeki MUSCLE_MAP_URL ile birebir aynı ?v= adresini önbelleğe al
    let muscleMapPath = FALLBACK_MUSCLE_MAP;
    const exMatch = html.match(/["'](?:\.\/)?(exercises\.js\?v=[\w-]+)["']/);
    if (exMatch) {
        const exRes = await cache.match(new URL(exMatch[1], PAGE_KEY).href);
        if (exRes) {
            const exText = await exRes.text().catch(() => '');
            const mm = exText.match(/MUSCLE_MAP_URL\s*=\s*['"]([^'"]+)['"]/);
            if (mm) muscleMapPath = mm[1];
        }
    }
    await store(new URL(muscleMapPath, PAGE_KEY).href).catch(() => {});

    // app.js içindeki GAMES_CSS_URL'yi de isteğe bağlı listeye kat
    const appMatch = html.match(/["'](?:\.\/)?(app\.js\?v=[\w-]+)["']/);
    if (appMatch) {
        const appRes = await cache.match(new URL(appMatch[1], PAGE_KEY).href);
        if (appRes) {
            const appText = await appRes.text().catch(() => '');
            const gm = appText.match(/GAMES_CSS_URL\s*=\s*['"]([^'"]+)['"]/);
            if (gm) onDemand.push(new URL(gm[1], PAGE_KEY).href);
        }
    }

    // Daha önce indirilmiş ağır dosyalar güncellemede internetsiz kalmasın; hiç indirilmemişler kurulurken inmesin
    const existingKeys = [];
    for (const name of await caches.keys()) {
        if (name === VENDOR_CACHE) continue;
        const c = await caches.open(name);
        for (const req of await c.keys()) existingKeys.push({ cache: c, url: req.url, path: new URL(req.url).pathname });
    }
    for (const url of [...new Set(onDemand)]) {
        if (await lazyCache.match(url)) continue;
        const exact = await caches.match(url);
        if (exact) {
            await lazyCache.put(url, exact).catch(() => {});
            continue;
        }
        const path = new URL(url).pathname;
        const hadEarlier = existingKeys.filter(k => k.path === path);
        if (!hadEarlier.length) continue;
        try {
            const res = await fetch(url, { cache: 'no-cache' });
            if (res.ok) {
                await lazyCache.put(url, res);
                for (const old of hadEarlier) {
                    if (old.cache === lazyCache && old.url !== url) await lazyCache.delete(old.url);
                }
            }
        } catch {}
    }
}

self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(storeRelease().catch(() => {}));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            const version = (k) => Number(k.match(/^mizirap-static-v(\d+)$/)?.[1]) || 0;
            const kept = keys.filter(version).sort((a, b) => version(b) - version(a)).slice(0, KEPT);
            return Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== VENDOR_CACHE && k !== LAZY_CACHE && !kept.includes(k)).map((k) => caches.delete(k)));
        }).then(() => self.clients.claim())
    );
});

function isCacheFirstRequest(url) {
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
        return true;
    }
    if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/10.14.1/')) {
        return true;
    }
    if (url.hostname === 'cdn.jsdelivr.net' && /@\d+\./.test(url.pathname)) {
        return true;
    }
    if (url.origin === self.location.origin) {
        if (/\.(css|png|jpg|jpeg|svg|webp|ico|woff2?)$/i.test(url.pathname)) {
            return true;
        }
        // Sürüm etiketli (?v=...) JS modülleri değişmez (immutable) olduğundan cache-first ile anında yüklenir
        if (/\.js$/i.test(url.pathname) && url.searchParams.has('v')) {
            return true;
        }
    }
    return false;
}

function isNetworkFirstRequest(url) {
    if (url.origin !== self.location.origin) return false;
    return url.pathname.endsWith('/') || /\.(html|js|json)$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);

    if (isCacheFirstRequest(url)) {
        event.respondWith(
            caches.match(req).then((cached) => {
                if (cached && !(req.mode === 'cors' && cached.type === 'opaque')) return cached;
                return fetch(req).then((res) => {
                    const allowOpaque = url.hostname !== 'cdn.jsdelivr.net' && req.mode !== 'cors';
                    if (res && (res.status === 200 || (allowOpaque && res.type === 'opaque'))) {
                        const copy = res.clone();
                        const name = url.origin !== self.location.origin ? VENDOR_CACHE : (isOnDemandAsset(url) ? LAZY_CACHE : CACHE_NAME);
                        caches.open(name).then((c) => c.put(req, copy));
                    }
                    return res;
                }).catch(() => Response.error());
            })
        );
        return;
    }

    if (isNetworkFirstRequest(url)) {
        // Sayfa "?view=..." veya "/index.html" ile de açılır; hepsi aynı HTML olduğundan tek kopya tutulur
        const isAppIndex = url.pathname === PAGE_PATH || url.pathname === `${PAGE_PATH}index.html`;
        const key = isAppIndex ? PAGE_KEY : (req.mode === 'navigate' ? url.origin + url.pathname : req);
        // Birden çok sürüm saklandığından önce bu sürümün kaydına bakılır
        const stored = () => caches.open(CACHE_NAME).then((c) => c.match(key)).then((hit) => hit || caches.match(key));
        const network = fetch(req).then((res) => {
            if (res && res.status >= 500) throw new Error(`HTTP ${res.status}`);
            if (res && res.status === 200) {
                const copy = res.clone();
                caches.open(CACHE_NAME).then((c) => c.put(key, copy));
            }
            return res;
        });
        const slow = new Promise((resolve) => setTimeout(resolve, SLOW_NETWORK_MS)).then(stored);
        event.waitUntil(network.catch(() => {}));
        event.respondWith(
            Promise.race([network, slow.then((cached) => cached || network)])
                .catch(() => stored().then((cached) => cached || Response.error()))
        );
    }
});

// Uygulama kapalıyken bildirim: servis yalnızca "uyan" der, metin telefondaki plandan okunur (push.js)
function readPlan() {
    return new Promise((resolve) => {
        const open = indexedDB.open('mizirap-push', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('plan');
        open.onerror = () => resolve([]);
        open.onsuccess = () => {
            const get = open.result.transaction('plan').objectStore('plan').get('items');
            get.onsuccess = () => { open.result.close(); resolve(get.result || []); };
            get.onerror = () => { open.result.close(); resolve([]); };
        };
    });
}
const LATE_MS = 60 * 60_000;     // telefon geç uyanırsa bir saate kadar gösterilir
self.addEventListener('push', (event) => {
    event.waitUntil((async () => {
        const now = Date.now();
        const passed = (await readPlan()).filter((p) => p.at <= now + 30_000 && p.at > now - LATE_MS);
        // Aynı saattekiler birlikte gösterilir; telefon her uyandırmada bir bildirim ister
        const last = passed.length ? passed[passed.length - 1].at : 0;
        const due = passed.filter((p) => p.at === last);
        const list = due.length ? due : [{ title: 'Hatırlatman var', body: 'Ayrıntı için uygulamayı aç.', tag: 'reminder', view: 'view-reminders' }];
        await Promise.all(list.map((p) => self.registration.showNotification(p.title, { body: p.body, tag: p.tag, icon: './icon-192.png', data: { view: p.view } })));
    })());
});

// Bildirime dokununca açık uygulama öne gelir, yoksa ilgili ekranla açılır
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const rawView = event.notification.data?.view;
    const safeView = typeof rawView === 'string' && /^view-[a-z0-9-]+$/i.test(rawView) ? `./?view=${encodeURIComponent(rawView)}` : './';
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) =>
            list.length ? list[0].focus() : self.clients.openWindow(safeView)
        )
    );
});
