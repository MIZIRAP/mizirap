// Uygulama kapalıyken bildirim. Telefondaki plan (saat + metin) IndexedDB'de durur, servise (push-worker) yalnızca saatler gider.
// Servis saati gelince cihazı uyandırır, metni sw.js bu plandan okuyup gösterir. Sonuç mizirap:pushState olayıyla Hatırlatıcılar ekranına bildirilir.
import { auth, db } from "./firebase-config.js";
import { collection, getDocsFromServer, query, where, waitForPendingWrites } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { formatLocalDateYMD } from "./utils.js";
import { buildDoses } from "./meds.js";
import { nextTime, REMINDER_KINDS } from "./reminders.js";

export const PUSH_URL = 'https://mizirap.sboratektas.workers.dev';
const PLAN_DAYS = 30;       // uygulama bu kadar gün hiç açılmazsa bildirimler durur
const MAX_ITEMS = 1000;
const WAIT_MS = 150;
const PENDING_WAIT_MS = 6000;

const flag = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const medPrefs = (uid) => { try { return JSON.parse(flag(`miz_meds_prefs_${uid}`)) || {}; } catch { return {}; } };
export const pushReady = () => Boolean(PUSH_URL) && 'serviceWorker' in navigator && 'PushManager' in window;
const wanted = (uid) => ({ reminders: flag(`miz_reminders_notify_${uid}`) === '1', meds: Boolean(medPrefs(uid).notifyEnabled) });

const at = (date, time) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), Number(time.slice(0, 2)), Number(time.slice(3))).getTime();

/** Önümüzdeki günlerin bildirimleri; yoldaki bildirim metinsiz kalmasın diye son bir saat de kalır: [{ at, title, body, tag, view }] */
export function buildPlan({ reminders = [], meds = [], logs = [], privacy = false }, now = new Date()) {
    const since = new Date(now.getTime() - 3_600_000), end = now.getTime() + PLAN_DAYS * 86_400_000, plan = [];
    reminders.forEach(r => {
        // nextTime verilen andan sonrakini bulur; sırayla ilerlenir
        let from = since;
        for (let i = 0; i < 400; i++) {
            const next = nextTime(r, from);
            if (!next) break;
            const time = at(next.date, next.time);
            if (time > end || time <= from.getTime() - 60_000) break;
            plan.push({ at: time, title: r.title, body: next.time, tag: `reminder_${r.id}`, view: REMINDER_KINDS[r.kind]?.view || 'view-reminders' });
            from = new Date(time);
        }
    });
    if (meds.length) for (let i = -1; i < PLAN_DAYS; i++) {
        const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), ymd = formatLocalDateYMD(day);
        buildDoses(meds, i <= 0 ? logs : [], ymd).filter(d => d.med.frequency !== 'as_needed').forEach(d => {
            if (i === -1 && d.status !== 'snoozed') return;
            let when = null, time = '';
            if (d.status === 'snoozed') {
                if (typeof d.snoozedAtMs === 'number') {
                    when = d.snoozedAtMs;
                    const dt = new Date(when);
                    time = d.snoozedUntil || `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
                } else if (/^\d{2}:\d{2}$/.test(d.snoozedUntil || '')) {
                    const targetDay = d.snoozedUntil < d.time ? new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1) : day;
                    when = at(targetDay, d.snoozedUntil);
                    time = d.snoozedUntil;
                } else {
                    return;
                }
            } else if (d.status === 'pending') {
                if (!/^\d{2}:\d{2}$/.test(d.time || '')) return;
                when = at(day, d.time);
                time = d.time;
            } else {
                return;
            }
            if (when <= since.getTime() || when > end) return;
            plan.push({ at: when, title: privacy ? 'Planlı Doz Hatırlatması' : d.med.name, body: privacy ? `${time} zamanlı kaydın bekliyor.` : `${time} • ${d.med.timing || 'Planlı doz'}`, tag: `${d.logId}_${when}`, view: 'view-meds' });
        });
    }
    return plan.sort((a, b) => a.at - b.at).slice(0, MAX_ITEMS);
}

const futureTimes = (plan, nowMs = Date.now(), cap = MAX_ITEMS) =>
    [...new Set(plan.map(p => p.at))].filter(t => t > nowMs).sort((a, b) => a - b).slice(0, cap);

export function savePlan(plan) {
    return new Promise((resolve, reject) => {
        const open = indexedDB.open('mizirap-push', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('plan');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
            const tx = open.result.transaction('plan', 'readwrite');
            tx.objectStore('plan').put(plan, 'items');
            tx.oncomplete = () => { open.result.close(); resolve(); };
            tx.onerror = () => reject(tx.error);
        };
    });
}

// ---------- miz_push_sent_<uid> imza ve revizyon yardımcıları ----------
function readSent(uid) {
    const raw = flag(`miz_push_sent_${uid}`) || '';
    if (!raw.startsWith('v2|')) return { rev: 0, sig: '', dirty: [] };
    const parts = raw.split('|');
    const rev = Number((parts[1] || '').replace(/^rev=/, '')) || 0;
    const rest = parts.slice(2).join('|');
    if (rest.startsWith('dirty:')) {
        return { rev, sig: '', dirty: rest.slice(6).split(',').filter(Boolean) };
    }
    return { rev, sig: rest, dirty: [] };
}

function writeSent(uid, rev, sig) {
    try { localStorage.setItem(`miz_push_sent_${uid}`, `v2|rev=${rev}|${sig}`); } catch {}
}

function markDirty(uid, scopes, revOverride) {
    if (!uid) return;
    const prev = readSent(uid);
    const merged = [...new Set([...prev.dirty, ...scopes])].filter(Boolean).sort();
    const rev = typeof revOverride === 'number' ? revOverride : prev.rev;
    try { localStorage.setItem(`miz_push_sent_${uid}`, `v2|rev=${rev}|dirty:${merged.join(',')}`); } catch {}
}

function clearSent(uid) {
    if (!uid) return;
    try { localStorage.removeItem(`miz_push_sent_${uid}`); } catch {}
}

// ---------- Bellek içi sıcak önbellek (hemen kapatmada keepalive gönderimi için) ----------
let cachedToken = '';
let cachedTokenUid = '';
let cachedEndpoint = '';
let liveCache = {
    uid: '',
    reminders: null,
    remindersFromServer: false,
    meds: null,
    logs: null,
    medsFromServer: false
};

function resetMemoryCache() {
    cachedToken = '';
    cachedTokenUid = '';
    cachedEndpoint = '';
    liveCache = { uid: '', reminders: null, remindersFromServer: false, meds: null, logs: null, medsFromServer: false };
}

function updateLiveCache(uid, detail) {
    if (!uid || !detail) return;
    if (liveCache.uid && liveCache.uid !== uid) resetMemoryCache();
    liveCache.uid = uid;
    if (Array.isArray(detail.items)) {
        liveCache.reminders = detail.items;
        if (detail.fromCache === false) liveCache.remindersFromServer = true;
    }
    if (Array.isArray(detail.meds)) {
        liveCache.meds = detail.meds;
        if (detail.fromCache === false) liveCache.medsFromServer = true;
    }
    if (Array.isArray(detail.logs)) {
        liveCache.logs = detail.logs;
        if (detail.fromCache === false) liveCache.medsFromServer = true;
    }
}

async function warmCache(uid) {
    if (!uid) return;
    try {
        if (auth.currentUser?.uid === uid) {
            cachedToken = await auth.currentUser.getIdToken();
            cachedTokenUid = uid;
        }
    } catch {}
    if (pushReady()) {
        try {
            const reg = await navigator.serviceWorker.getRegistration();
            const sub = await reg?.pushManager?.getSubscription();
            if (sub?.endpoint) cachedEndpoint = sub.endpoint;
        } catch {}
    }
}

const bytes = (key) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function callRaw(path, { method = 'GET', body, timeoutMs = 15_000, keepalive = true } = {}) {
    const hasBody = body !== undefined;
    let token = '';
    if (hasBody) {
        if (!auth.currentUser) throw new Error('Oturum yok');
        token = await auth.currentUser.getIdToken();
        cachedToken = token;
        cachedTokenUid = auth.currentUser.uid;
    }
    const useKeepalive = Boolean(keepalive && (!hasBody || body.length < 58_000));
    const res = await fetch(PUSH_URL + path, {
        method,
        body,
        keepalive: useKeepalive,
        headers: hasBody ? { 'content-type': 'application/json', authorization: `Bearer ${token}` } : undefined,
        signal: AbortSignal.timeout(timeoutMs)
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
}

async function call(path, options = {}) {
    const res = await callRaw(path, options);
    if (!res.ok) throw new Error(`Bildirim servisi ${res.status}`);
    return res.data;
}

// Sunucudan taze Firestore verisi okur; önbellek (fromCache) veya hata asla boş plan sayılmaz
async function readServerCollections(uid, { needRem, needMed }) {
    if (!navigator.onLine) throw new Error('offline');
    await Promise.race([
        waitForPendingWrites(db),
        new Promise((_, rej) => setTimeout(() => rej(new Error('pending_timeout')), PENDING_WAIT_MS))
    ]);
    const col = (name) => collection(db, "users", uid, name);
    const fetchServer = async (q) => {
        const snap = await getDocsFromServer(q);
        if (snap.metadata?.fromCache) throw new Error('stale_cache');
        return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    };
    const now = new Date();
    const yesterdayYmd = formatLocalDateYMD(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    const [reminders, meds, logs] = await Promise.all([
        needRem ? fetchServer(col("reminders")) : Promise.resolve(null),
        needMed ? fetchServer(col("meds_items")) : Promise.resolve(null),
        needMed ? fetchServer(query(col("meds_logs"), where("dateStr", ">=", yesterdayYmd))) : Promise.resolve(null)
    ]);
    liveCache.uid = uid;
    if (needRem) {
        liveCache.reminders = reminders;
        liveCache.remindersFromServer = true;
    }
    if (needMed) {
        liveCache.meds = meds;
        liveCache.logs = logs;
        liveCache.medsFromServer = true;
    }
    return { reminders, meds, logs, now };
}

function buildPayloadParts({ reminders, meds, logs, now, want, uid }) {
    const privacy = Boolean(medPrefs(uid).privacyMode);
    const remPlan = reminders !== null ? buildPlan({ reminders, meds: [], logs: [], privacy: false }, now) : null;
    const medPlan = meds !== null ? buildPlan({ reminders: [], meds, logs: logs || [], privacy }, now) : null;
    const localPlan = [
        ...(want.reminders && remPlan ? remPlan : []),
        ...(want.meds && medPlan ? medPlan : [])
    ].sort((a, b) => a.at - b.at).slice(0, MAX_ITEMS);

    const nowMs = now.getTime();
    // Eski push-worker (40 KB) ve keepalive (64 KB) sınırına güvenle sığsın
    const cap = (remPlan && medPlan) ? 700 : MAX_ITEMS;
    const reminderTimes = remPlan ? futureTimes(remPlan, nowMs, cap) : undefined;
    const medTimes = medPlan ? futureTimes(medPlan, nowMs, cap) : undefined;
    const ownTimes = futureTimes(localPlan, nowMs, MAX_ITEMS);
    return { localPlan, reminderTimes, medTimes, ownTimes };
}

function makeSig(mode, { endpoint = '', want, reminderTimes, medTimes }) {
    const r = reminderTimes ? reminderTimes.join() : '*';
    const m = medTimes ? medTimes.join() : '*';
    if (mode === 'device') return `dev:${endpoint.slice(-24)}:${want.reminders ? 1 : 0}${want.meds ? 1 : 0}:${r}|${m}`;
    return `plan:${r}|${m}`;
}

async function getCurrentSub() {
    if (!pushReady()) return null;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    cachedEndpoint = sub?.endpoint || '';
    return { reg, sub };
}

async function updateLocalIndexedDbOffline(uid, want) {
    if (liveCache.uid !== uid) return;
    if (!want.reminders && !want.meds) {
        await savePlan([]).catch(() => {});
        return;
    }
    const now = new Date();
    const parts = buildPayloadParts({
        reminders: want.reminders && liveCache.reminders ? liveCache.reminders : (want.reminders ? null : []),
        meds: want.meds && liveCache.meds ? liveCache.meds : (want.meds ? null : []),
        logs: want.meds && liveCache.logs ? liveCache.logs : [],
        now, want, uid
    });
    if ((want.reminders && liveCache.reminders) || (want.meds && liveCache.meds)) {
        await savePlan(parts.localPlan).catch(() => {});
    }
}

async function sync(uid, scopes) {
    if (!uid || flag('uid') !== uid || auth.currentUser?.uid !== uid) return 'skip';
    const want = wanted(uid);
    const sentBefore = readSent(uid);
    const effective = new Set([...scopes, ...sentBefore.dirty]);
    const localOn = pushReady() && typeof Notification !== 'undefined' && Notification.permission === 'granted' && (want.reminders || want.meds);
    const hasPlanScope = effective.has('reminders') || effective.has('meds') || effective.has('all');

    let reg = null, sub = null;
    if (pushReady()) {
        const cur = await getCurrentSub();
        reg = cur?.reg || null;
        sub = cur?.sub || null;
    }

    // 1. Bu cihazda bildirim kapalıysa: varsa sunucudaki cihaz kaydını sil, plan değişikliği varsa /plan ile diğer cihazları güncelle
    if (!localOn) {
        if (sub) {
            await savePlan([]).catch(() => {});
            const delRes = await callRaw('/device', { method: 'DELETE', body: JSON.stringify({ endpoint: sub.endpoint }) });
            if (!delRes.ok) {
                markDirty(uid, [...effective, 'unsub']);
                throw new Error(`Bildirim servisi ${delRes.status}`);
            }
            await sub.unsubscribe().catch(() => {});
            cachedEndpoint = '';
            effective.delete('unsub');
            if (!hasPlanScope) {
                clearSent(uid);
                return 'ok';
            }
        } else if (effective.has('unsub')) {
            effective.delete('unsub');
            if (!hasPlanScope) {
                clearSent(uid);
                return 'ok';
            }
        }

        if (!hasPlanScope) return 'ok';

        const needRem = effective.has('reminders') || effective.has('all');
        const needMed = effective.has('meds') || effective.has('all');
        let rev = sentBefore.rev;

        for (let attempt = 0; attempt < 3; attempt++) {
            const fresh = await readServerCollections(uid, { needRem, needMed });
            const { reminderTimes, medTimes } = buildPayloadParts({ ...fresh, want, uid });
            const sig = makeSig('plan', { want, reminderTimes, medTimes });
            const body = JSON.stringify({
                ...(needRem ? { reminderTimes } : {}),
                ...(needMed ? { medTimes } : {}),
                baseRev: rev
            });
            const res = await callRaw('/plan', { method: 'PUT', body });
            if (res.status === 404) return 'ok';   // eski push-worker geçiş dönemi uyumluluğu
            if (res.status === 409 && res.data?.stale) {
                rev = Number(res.data.rev) || 0;
                continue;
            }
            if (!res.ok) throw new Error(`Bildirim servisi ${res.status}`);
            writeSent(uid, res.data?.rev ?? rev, sig);
            return 'ok';
        }
        throw new Error('Bildirim planı çakışması çözülemedi');
    }

    // 2. Bu cihazda bildirim açık: abonelik al, taze sunucu verisini oku, yerel IndexedDB ve /device güncelle
    if (!sub) {
        const keyData = await call('/key');
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(keyData.key) });
        cachedEndpoint = sub.endpoint;
    }

    const needRem = want.reminders || effective.has('reminders') || effective.has('all');
    const needMed = want.meds || effective.has('meds') || effective.has('all');
    let rev = sentBefore.rev;

    for (let attempt = 0; attempt < 3; attempt++) {
        let fresh;
        try {
            fresh = await readServerCollections(uid, { needRem, needMed });
        } catch (err) {
            await updateLocalIndexedDbOffline(uid, want);
            throw err;
        }
        const { localPlan, reminderTimes, medTimes, ownTimes } = buildPayloadParts({ ...fresh, want, uid });
        await savePlan(localPlan);
        const sig = makeSig('device', { endpoint: sub.endpoint, want, reminderTimes, medTimes });
        const passiveInit = !hasPlanScope && !sentBefore.dirty.length && !effective.has('force');
        if (passiveInit && sentBefore.sig === sig && attempt === 0) return 'ok';

        const body = JSON.stringify({
            endpoint: sub.endpoint,
            times: ownTimes,      // eski push-worker ile geriye dönük uyumluluk
            wantReminders: want.reminders,
            wantMeds: want.meds,
            ...(needRem ? { reminderTimes } : {}),
            ...(needMed ? { medTimes } : {}),
            baseRev: rev
        });
        const res = await callRaw('/device', { method: 'PUT', body });
        if (res.status === 409 && res.data?.stale) {
            rev = Number(res.data.rev) || 0;
            continue;
        }
        if (!res.ok) throw new Error(`Bildirim servisi ${res.status}`);
        writeSent(uid, res.data?.rev ?? rev, sig);
        return 'ok';
    }
    throw new Error('Bildirim planı çakışması çözülemedi');
}

// ---------- Kuyruk, seri yürütme ve hemen kapatma koruması ----------
const tell = (state) => document.dispatchEvent(new CustomEvent('mizirap:pushState', { detail: state }));
let timer = null;
let running = false;
let rerun = false;
let activeUid = '';
let pendingScopes = new Set();

function runQueue(uid) {
    if (!uid || flag('uid') !== uid) return;
    if (running) {
        rerun = true;
        activeUid = uid;
        return;
    }
    running = true;
    activeUid = uid;
    (async () => {
        try {
            do {
                rerun = false;
                const batch = new Set(pendingScopes);
                pendingScopes.clear();
                if (!batch.size) batch.add('init');
                try {
                    await sync(uid, batch);
                    tell('ok');
                } catch (err) {
                    const retryScopes = [...batch].filter(s => s !== 'init');
                    const want = wanted(uid);
                    if (retryScopes.length || want.reminders || want.meds) {
                        markDirty(uid, retryScopes.length ? retryScopes : [want.reminders && 'reminders', want.meds && 'meds'].filter(Boolean));
                    }
                    console.warn('Bildirim planı gönderilemedi:', err);
                    tell('error');
                }
            } while (rerun && flag('uid') === uid);
        } finally {
            running = false;
        }
    })();
}

/** Sayfa kapanırken/arka plana geçerken bekleyen plan değişikliğini 0 ms'de keepalive ile gönderir */
export function flushPush() {
    const uid = flag('uid');
    if (!uid || !pendingScopes.size) return;
    clearTimeout(timer);
    timer = null;

    const scopes = new Set(pendingScopes);
    const hasRem = scopes.has('reminders') || scopes.has('all');
    const hasMed = scopes.has('meds') || scopes.has('all');
    const want = wanted(uid);
    const localOn = pushReady() && typeof Notification !== 'undefined' && Notification.permission === 'granted' && (want.reminders || want.meds);

    // Çevrimdışıysa ya da oturum anahtarı hazır değilse kirli işaretle; bağlantı gelince yeniden denenir
    if (!navigator.onLine) {
        markDirty(uid, scopes);
        updateLocalIndexedDbOffline(uid, want);
        return;
    }

    const canSyncRem = !hasRem || (liveCache.uid === uid && liveCache.remindersFromServer && Array.isArray(liveCache.reminders));
    const canSyncMed = !hasMed || (liveCache.uid === uid && liveCache.medsFromServer && Array.isArray(liveCache.meds));
    const canUrgent = Boolean(cachedToken && cachedTokenUid === uid && (hasRem || hasMed) && canSyncRem && canSyncMed);

    if (canUrgent) {
        const now = new Date();
        const remData = (hasRem || (localOn && want.reminders)) && liveCache.remindersFromServer ? liveCache.reminders : null;
        const medData = (hasMed || (localOn && want.meds)) && liveCache.medsFromServer ? liveCache.meds : null;
        if ((!hasRem || remData !== null) && (!hasMed || medData !== null)) {
            const { localPlan, reminderTimes, medTimes, ownTimes } = buildPayloadParts({
                reminders: remData,
                meds: medData,
                logs: liveCache.logs || [],
                now, want, uid
            });
            const hasFullLocal = (!want.reminders || remData !== null) && (!want.meds || medData !== null);
            if (localOn && hasFullLocal) savePlan(localPlan).catch(() => {});
            const sent = readSent(uid);
            // Yanıt gelmeden sekme kapanırsa sonraki açılışta yeniden doğrulasın diye önce kirli işaretle
            markDirty(uid, scopes, sent.rev);
            pendingScopes.clear();
            const isDev = localOn && hasFullLocal && Boolean(cachedEndpoint);
            const path = isDev ? '/device' : '/plan';
            const sig = makeSig(isDev ? 'device' : 'plan', { endpoint: cachedEndpoint, want, reminderTimes, medTimes });
            const body = JSON.stringify(isDev
                ? { endpoint: cachedEndpoint, times: ownTimes, wantReminders: want.reminders, wantMeds: want.meds, ...(remData !== null ? { reminderTimes } : {}), ...(medData !== null ? { medTimes } : {}), baseRev: sent.rev }
                : { ...(remData !== null ? { reminderTimes } : {}), ...(medData !== null ? { medTimes } : {}), baseRev: sent.rev }
            );
            fetch(PUSH_URL + path, {
                method: 'PUT',
                keepalive: body.length < 58_000,
                headers: { 'content-type': 'application/json', authorization: `Bearer ${cachedToken}` },
                body
            }).then(async (res) => {
                if (res.ok) {
                    const data = await res.json().catch(() => ({}));
                    writeSent(uid, data?.rev ?? sent.rev, sig);
                    tell('ok');
                }
            }).catch(() => {});
            return;
        }
    }

    // Canlı veri henüz sıcak değilse beklemeyi iptal edip kuyruğu hemen başlat
    markDirty(uid, scopes);
    runQueue(uid);
}

/** Hatırlatıcı, ilaç ya da bildirim ayarı değişince ve uygulama açılınca çağrılır; art arda çağrılar tek istek olur */
export function syncPush(uid, opts = {}) {
    if (!uid) return;
    if (opts) updateLiveCache(uid, opts);
    const want = wanted(uid);
    const localOn = pushReady() && typeof Notification !== 'undefined' && Notification.permission === 'granted' && (want.reminders || want.meds);

    // İlk açılışta değişiklik olmadan gelen önbellek/pasif dinleyici olayı bildirimsiz cihazda gereksiz istek atmasın
    if (opts?.mutated === false) {
        if (opts.fromCache) return;
        if (!localOn && !readSent(uid).dirty.length) return;
    }

    if (opts?.scope) pendingScopes.add(opts.scope);
    else if (!opts?.initOnly) pendingScopes.add('init');
    warmCache(uid);

    if (!pushReady() && (want.reminders || want.meds)) tell('unsupported');

    clearTimeout(timer);
    if (opts?.immediate) {
        timer = null;
        runQueue(uid);
        return;
    }
    timer = setTimeout(() => {
        timer = null;
        if (flag('uid') === uid) runQueue(uid);
    }, WAIT_MS);
}

/** Çıkış yapmadan ÖNCE cihaz kaydını sunucudan siler; ağ yoksa çıkışı engellemez */
export async function unregisterPushOnLogout() {
    clearTimeout(timer);
    timer = null;
    pendingScopes.clear();
    const uid = auth.currentUser?.uid || flag('uid');
    await savePlan([]).catch(() => {});
    let sub = null;
    if (pushReady()) {
        try {
            const reg = await Promise.race([
                navigator.serviceWorker.getRegistration(),
                new Promise(r => setTimeout(() => r(null), 500))
            ]);
            sub = await reg?.pushManager?.getSubscription();
        } catch {}
    }
    let deletedOnServer = false;
    if (sub && auth.currentUser) {
        try {
            const res = await callRaw('/device', {
                method: 'DELETE',
                body: JSON.stringify({ endpoint: sub.endpoint }),
                timeoutMs: 1200,
                keepalive: true
            });
            deletedOnServer = res.ok;
        } catch {}
    }
    let unsubscribed = !sub;
    if (sub) {
        try { unsubscribed = await sub.unsubscribe(); } catch {}
    }
    if (uid) {
        if (!sub || deletedOnServer || unsubscribed) clearSent(uid);
        else markDirty(uid, ['unsub']);
    }
    resetMemoryCache();
}

/** Hesap silinmeden ÖNCE bu hesaba bağlı TÜM cihazları sunucudan siler */
export async function unregisterAllPushOnDelete() {
    clearTimeout(timer);
    timer = null;
    pendingScopes.clear();
    const uid = auth.currentUser?.uid || flag('uid');
    await savePlan([]).catch(() => {});
    let sub = null;
    if (pushReady()) {
        try {
            const reg = await Promise.race([
                navigator.serviceWorker.getRegistration(),
                new Promise(r => setTimeout(() => r(null), 500))
            ]);
            sub = await reg?.pushManager?.getSubscription();
        } catch {}
    }
    if (auth.currentUser) {
        try {
            await callRaw('/device', {
                method: 'DELETE',
                body: JSON.stringify({ all: true, ...(sub?.endpoint ? { endpoint: sub.endpoint } : {}) }),
                timeoutMs: 1800,
                keepalive: true
            });
        } catch {}
    }
    if (sub) {
        try { await sub.unsubscribe(); } catch {}
    }
    if (uid) clearSent(uid);
    resetMemoryCache();
}

// Olay dinleyicileri: plan değişikliği (app.js zaten yönlendirmiyorsa), bağlantı dönüşü, arka plan / kapanış
if (!window.__mizPushHooked) {
    document.addEventListener('mizirap:planChanged', (e) => syncPush(flag('uid'), e.detail || {}));
}

window.addEventListener('online', () => {
    const uid = flag('uid');
    if (!uid) return;
    const sent = readSent(uid);
    const want = wanted(uid);
    if (sent.dirty.length || pendingScopes.size || want.reminders || want.meds) {
        syncPush(uid, { immediate: true });
    }
});

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
        flushPush();
        return;
    }
    const uid = flag('uid');
    if (!uid) return;
    const sent = readSent(uid);
    if (sent.dirty.length || pendingScopes.size) {
        syncPush(uid, { immediate: true });
    }
});

window.addEventListener('pagehide', () => flushPush());
