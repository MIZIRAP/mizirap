// Uygulama kapalıyken bildirim. Telefondaki plan (saat + metin) IndexedDB'de durur, servise (push-worker) yalnızca saatler gider.
// Servis saati gelince cihazı uyandırır, metni sw.js bu plandan okuyup gösterir. Sonuç mizirap:pushState olayıyla Hatırlatıcılar ekranına bildirilir.
import { auth, db } from "./firebase-config.js";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { formatLocalDateYMD } from "./utils.js";
import { buildDoses } from "./meds.js";
import { nextTime, REMINDER_KINDS } from "./reminders.js";

export const PUSH_URL = 'https://mizirap.sboratektas.workers.dev';
const PLAN_DAYS = 30;       // uygulama bu kadar gün hiç açılmazsa bildirimler durur
const MAX_ITEMS = 1000;
const WAIT_MS = 1000;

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

function savePlan(plan) {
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

const call = async (path, options = {}) => {
    const token = options.body && await auth.currentUser.getIdToken();
    const res = await fetch(PUSH_URL + path, { ...options, headers: { ...(options.body && { 'content-type': 'application/json', authorization: `Bearer ${token}` }) }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`Bildirim servisi ${res.status}`);
    return res.json();
};
const bytes = (key) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function sync(uid) {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    const want = wanted(uid);
    if (Notification.permission !== 'granted' || (!want.reminders && !want.meds)) {
        if (!sub) return;
        await savePlan([]);
        await call('/device', { method: 'DELETE', body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
        await sub.unsubscribe();
        return;
    }
    sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes((await call('/key')).key) });
    const col = (name) => collection(db, "users", uid, name);
    const read = (q) => getDocs(q).then(s => s.docs.map(d => ({ id: d.id, ...d.data() })));
    const now = new Date();
    const yesterdayYmd = formatLocalDateYMD(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    const [reminders, meds, logs] = await Promise.all([
        want.reminders ? read(col("reminders")) : [], want.meds ? read(col("meds_items")) : [],
        want.meds ? read(query(col("meds_logs"), where("dateStr", ">=", yesterdayYmd))) : []
    ]);
    const plan = buildPlan({ reminders, meds, logs, privacy: medPrefs(uid).privacyMode });
    await savePlan(plan);
    const times = [...new Set(plan.map(p => p.at))].filter(t => t > Date.now());
    const body = JSON.stringify({ endpoint: sub.endpoint, times });
    // Plan değişmediyse servise yeniden yazılmaz
    const sign = `${sub.endpoint.slice(-24)}_${times.join()}`;
    if (sign === flag(`miz_push_sent_${uid}`)) return;
    await call('/device', { method: 'PUT', body });
    try { localStorage.setItem(`miz_push_sent_${uid}`, sign); } catch {}
}

const tell = (state) => document.dispatchEvent(new CustomEvent('mizirap:pushState', { detail: state }));
let timer = null;
/** Hatırlatıcı, ilaç ya da bildirim ayarı değişince ve uygulama açılınca çağrılır; art arda çağrılar tek istek olur */
export function syncPush(uid) {
    if (!uid) return;
    if (!pushReady()) return tell('unsupported');
    clearTimeout(timer);
    timer = setTimeout(() => { if (flag('uid') === uid) sync(uid).then(() => tell('ok')).catch(err => { console.warn('Bildirim planı gönderilemedi:', err); tell('error'); }); }, WAIT_MS);
}
document.addEventListener('mizirap:planChanged', () => syncPush(flag('uid')));
