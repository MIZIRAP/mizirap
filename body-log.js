// Kilo, ölçü ve uyku kaydı: users/{uid}/body_logs/{YYYY-AA-GG}
// { dateStr, weight, waist, neck, hip, sleepFrom, sleepTo, sleepMin, sleepQ }. Bir günün ölçüsü ve uykusu aynı belgededir.
// Uykunun tarihi uyanılan gündür. Profil, asistan ve Vücut ekranı aynı işlevleri kullanır.
import { db } from "./firebase-config.js";
import { doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { formatLocalDateYMD } from "./utils.js";

export const MEASURES = {
    weight: { label: 'Kilo', unit: 'kg', min: 30, max: 300 },
    waist: { label: 'Bel', unit: 'cm', min: 40, max: 200 },
    neck: { label: 'Boyun', unit: 'cm', min: 20, max: 60 },
    hip: { label: 'Kalça', unit: 'cm', min: 40, max: 200 }
};
export const SLEEP_FIELDS = ['sleepFrom', 'sleepTo', 'sleepMin', 'sleepQ'];
export const bodyRef = (uid, dateStr) => doc(db, 'users', uid, 'body_logs', dateStr);

/** Profildeki ya da asistandaki ölçü değişikliğini o günün kaydına yazar; ölçü yoksa bir şey yapmaz */
export function logMeasures(uid, values, dateStr = formatLocalDateYMD()) {
    const fields = Object.fromEntries(Object.entries(MEASURES).filter(([k, m]) => Number(values?.[k]) >= m.min && Number(values[k]) <= m.max).map(([k]) => [k, Number(values[k])]));
    if (!uid || !Object.keys(fields).length) return Promise.resolve(false);
    return setDoc(bodyRef(uid, dateStr), { dateStr, ...fields, updatedAt: serverTimestamp() }, { merge: true }).then(() => true);
}

const minutes = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim()); return m && m[1] < 24 && m[2] < 60 ? Number(m[1]) * 60 + Number(m[2]) : null; };
/** Yatış ve kalkıştan süre (dakika); gece yarısını geçebilir. Geçersizse null */
export function sleepMinutes(from, to) {
    const a = minutes(from), b = minutes(to);
    if (a === null || b === null || a === b) return null;
    return (b - a + 1440) % 1440;
}
export const sleepText = (min) => `${Math.floor(min / 60)} sa${min % 60 ? ` ${Math.round(min % 60)} dk` : ''}`;
export function sleepFields(from, to, quality) {
    const min = sleepMinutes(from, to);
    if (min === null) throw new Error('Yattığın ve kalktığın saati yaz.');
    if (min > 960) throw new Error('Uyku 16 saatten uzun görünüyor. Saatleri kontrol et.');
    const pad = (t) => t.trim().padStart(5, '0');
    return { sleepFrom: pad(from), sleepTo: pad(to), sleepMin: min, sleepQ: [1, 2, 3].includes(Number(quality)) ? Number(quality) : null };
}

/** ABD Donanması yöntemi (tools.js ile aynı formül); ölçü eksikse null */
export function bodyFat({ waist, neck, hip }, height, gender) {
    const h = Number(height), w = Number(waist), n = Number(neck), k = Number(hip);
    if (!(h && w && n) || (gender !== 'm' && !k) || !gender) return null;
    const v = gender === 'm' ? 495 / (1.0324 - 0.19077 * Math.log10(w - n) + 0.15456 * Math.log10(h)) - 450
        : 495 / (1.29579 - 0.35004 * Math.log10(w + k - n) + 0.22100 * Math.log10(h)) - 450;
    return Number.isFinite(v) && v > 2 && v < 70 ? Math.round(v * 10) / 10 : null;
}
