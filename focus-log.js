// Odak sayacı kaydı: focus_sessions/{f_başlangıç} { dateStr, minutes, type, targetId, label, course, createdAt }.
// Süren sayaç yalnızca cihazdadır (miz_focus_<uid>); süre bitiş anından hesaplanır, uygulama kapansa da sürer.
import { db } from "./firebase-config.js";
import { doc, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { formatLocalDateYMD } from "./utils.js";

export const LENGTHS = [15, 25, 45, 60];
const key = (uid) => `miz_focus_${uid}`;
export const focusRef = (uid, id) => doc(db, 'users', uid, 'focus_sessions', id);

export function readTimer(uid) {
    try { const t = JSON.parse(localStorage.getItem(key(uid))); return t?.id && t.minutes > 0 ? t : null; } catch { return null; }
}
export function writeTimer(uid, timer) {
    try { if (timer) localStorage.setItem(key(uid), JSON.stringify(timer)); else localStorage.removeItem(key(uid)); } catch { /* depo kapalıysa sayaç bu ekranda sürer */ }
}
export const newTimer = (minutes, target, mode = 'work', now = Date.now()) => ({ id: now, mode, minutes, target, endsAt: now + minutes * 60_000, left: null });
/** Kalan süre (ms); duraklatıldıysa sabit kalır */
export const leftMs = (t, now = Date.now()) => Math.max(0, t.left ?? t.endsAt - now);
export const pauseTimer = (t, now = Date.now()) => ({ ...t, left: leftMs(t, now) });
export const resumeTimer = (t, now = Date.now()) => ({ ...t, endsAt: now + leftMs(t, now), left: null });
/** Sayılacak dakika: tam bitti ise planlanan, erken bitirildi ise geçen süre */
export const spentMinutes = (t, now = Date.now()) => leftMs(t, now) <= 0 ? t.minutes : Math.floor((t.minutes * 60_000 - leftMs(t, now)) / 60_000);

/** Seansı kaydeder; kimliği başlangıç anı olduğu için iki kez yazılsa da tek kayıt kalır. 1 dakikadan kısası kaydedilmez. */
export async function saveFocus(uid, t, now = Date.now()) {
    const minutes = spentMinutes(t, now), { type = 'free', id = null, label = '', course = '' } = t.target || {};
    if (t.mode !== 'work' || minutes < 1) return 0;
    await setDoc(focusRef(uid, `f_${t.id}`), { dateStr: formatLocalDateYMD(new Date(t.id)), minutes, type, targetId: id, label: label || 'Serbest çalışma', course, createdAt: serverTimestamp() });
    return minutes;
}
/** Uygulama kapalıyken dolan sayacı kaydeder; kaydedilen dakikayı verir */
export async function settleFocus(uid) {
    const t = readTimer(uid);
    if (!t || leftMs(t) > 0) return 0;
    writeTimer(uid, null);
    return saveFocus(uid, t);
}
/** Seansları derse ya da kitaba göre toplar: [{ label, minutes }] çoktan aza */
export function byLabel(sessions) {
    const sums = new Map();
    for (const s of sessions) { const k = s.course || s.label || 'Serbest çalışma'; sums.set(k, (sums.get(k) || 0) + (Number(s.minutes) || 0)); }
    return [...sums].map(([label, minutes]) => ({ label, minutes })).sort((a, b) => b.minutes - a.minutes);
}
export const minutesText = (n) => n < 60 ? `${n} dk` : `${Math.floor(n / 60)} sa${n % 60 ? ` ${n % 60} dk` : ''}`;
