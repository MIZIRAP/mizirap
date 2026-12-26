// sw.js — MIZIRAP Lightweight PWA Service Worker
// Strategy:
// - Cache-first for immutable/font/static assets (Google Fonts, Firebase 10.14.1 SDK, CSS, images)
// - Network-first (with cache fallback) for same-origin HTML & JS so updates appear immediately
// - Never intercept Firestore / Auth / Gemini API calls

const CACHE_NAME = 'mizirap-static-v44';
// Yazı tipleri, Firebase ve jsDelivr dosyaları sürümlü adreslerden gelir; yeni yayında silinip yeniden indirilmez
const VENDOR_CACHE = 'mizirap-vendor-v1';
// Bağlantı yavaşsa kayıtlı sayfa en geç bu süre sonunda açılır (yenisi arkada iner, sonraki açılışta görünür)
const SLOW_NETWORK_MS = 2500;

self.addEventListener('install', (event) => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== VENDOR_CACHE).map((k) => caches.delete(k)))
        ).then(() => self.clients.claim())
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
                        const name = url.origin === self.location.origin ? CACHE_NAME : VENDOR_CACHE;
                        caches.open(name).then((c) => c.put(req, copy));
                    }
                    return res;
                });
            })
        );
        return;
    }

    if (isNetworkFirstRequest(url)) {
        // Sayfa "?view=..." ile de açılır; hepsi aynı HTML olduğundan tek kopya tutulur
        const key = req.mode === 'navigate' ? url.origin + url.pathname : req;
        const network = fetch(req).then((res) => {
            if (res && res.status === 200) {
                const copy = res.clone();
                caches.open(CACHE_NAME).then((c) => c.put(key, copy));
            }
            return res;
        });
        const slow = new Promise((resolve) => setTimeout(resolve, SLOW_NETWORK_MS)).then(() => caches.match(key));
        event.waitUntil(network.catch(() => {}));
        event.respondWith(
            Promise.race([network, slow.then((cached) => cached || network)])
                .catch(() => caches.match(key).then((cached) => cached || Response.error()))
        );
    }
});

// İlaç hatırlatmasına dokununca açık uygulama öne gelir, yoksa açılır
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) =>
            list.length ? list[0].focus() : self.clients.openWindow('./')
        )
    );
});
