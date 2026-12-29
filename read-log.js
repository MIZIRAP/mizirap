// Okuma günlüğü: users/{uid}/reading_days/{YYYY-AA} { days: { GG: sayfa } } ve reading_days/goal { books }.
// Kitaplar ekranı, okuyucu ve asistan sayfa ilerletince aynı işlevi çağırır.
import { db } from "./firebase-config.js";
import { doc, increment, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { formatLocalDateYMD, parseLocalDate } from "./utils.js";

const START_JUMP = 60;          // sayfa ilk kez yazılırken bundan büyük sayı kaldığın yerdir, o gün okunan değil
const BIG_JUMP = 300;
export const readingRef = (uid, id) => doc(db, 'users', uid, 'reading_days', id);

/** Sayfa değişikliğinin o güne sayılacak kısmı */
export function countedPages(before, after) {
    const from = Number(before) || 0, delta = (Number(after) || 0) - from;
    return !delta || Math.abs(delta) > BIG_JUMP || (from === 0 && delta > START_JUMP) ? 0 : delta;
}
export function logPages(batch, uid, before, after, now = new Date()) {
    const n = countedPages(before, after), day = formatLocalDateYMD(now);
    if (n) batch.set(readingRef(uid, day.slice(0, 7)), { days: { [day.slice(8)]: increment(n) }, updatedAt: serverTimestamp() }, { merge: true });
}
/** Kitap bitince tarihi yazılır, yeniden açılınca silinir; değişmediyse boş döner */
export function finishMark(before, after, now = new Date()) {
    const was = before === 'finished', is = after === 'finished';
    return was === is ? {} : { finishedAt: is ? formatLocalDateYMD(now) : null };
}

/** months: { 'YYYY-AA': { GG: n } } → son 7 gün, haftalık toplam ve okunan günlere göre hız */
export function readingStats(months, now = new Date()) {
    const at = (n) => { const d = formatLocalDateYMD(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)); return { d, n: Math.max(0, Number(months[d.slice(0, 7)]?.[d.slice(8)]) || 0) }; };
    const last = Array.from({ length: 14 }, (_, i) => at(13 - i)), first = last.findIndex(x => x.n > 0);
    const week = last.slice(7), sum = (l) => l.reduce((n, x) => n + x.n, 0);
    // Hız, son iki haftada ilk okunan günden bugüne kadarki ortalamadır; boş günler de sayılır
    return { week: week.map(x => ({ ...x, label: parseLocalDate(x.d).toLocaleDateString('tr-TR', { weekday: 'short' }) })), weekPages: sum(week), perDay: first < 0 ? 0 : sum(last) / (14 - first) };
}
export function finishEstimate(book, perDay, now = new Date()) {
    const left = (Number(book?.totalPages) || 0) - (Number(book?.readPages) || 0);
    if (!(left > 0) || perDay < 0.5) return null;
    const days = Math.ceil(left / perDay);
    return days > 730 ? null : { days, date: new Date(now.getFullYear(), now.getMonth(), now.getDate() + days) };
}
