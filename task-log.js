// Ödevler: users/{uid}/tasks { title, course, dueDate, dueTime, steps: [{ t, done }], note, remind, done, doneAt }
// Hatırlatma, reminders koleksiyonunda task_<id>_7 ve task_<id>_1 kayıtlarıdır (bir hafta ve bir gün kala). Ekran, asistan ve ana sayfa ortak kullanır.
import { db } from "./firebase-config.js";
import { doc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { formatDate, formatLocalDateYMD, parseLocalDate } from "./utils.js";
import { buildReminder } from "./reminders.js";

const LEAD = { 7: 'bir hafta kaldı', 1: 'yarın teslim' };
const REMIND_AT = '10:00';
const MAX_STEPS = 30;
const ref = (uid, col, id) => doc(db, 'users', uid, col, id);
const dayDiff = (ymd, now) => Math.round((parseLocalDate(ymd) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
const shift = (ymd, n) => { const d = parseLocalDate(ymd); return formatLocalDateYMD(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };

export function buildTask({ title, course, dueDate, dueTime, steps, note, remind = true }) {
    const name = String(title || '').trim().slice(0, 120);
    if (!name) throw new Error('Ödevin adını yaz.');
    if (!parseLocalDate(dueDate) || formatLocalDateYMD(parseLocalDate(dueDate)) !== dueDate) throw new Error('Teslim tarihini seç.');
    return {
        title: name, course: String(course || '').trim().slice(0, 80), dueDate, dueTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(dueTime || '') ? dueTime : '',
        steps: (Array.isArray(steps) ? steps : []).map(s => typeof s === 'string' ? { t: s, done: false } : { t: s?.t, done: Boolean(s?.done) }).map(s => ({ ...s, t: String(s.t || '').trim().slice(0, 120) })).filter(s => s.t).slice(0, MAX_STEPS),
        note: String(note || '').trim().slice(0, 1000), remind: Boolean(remind)
    };
}

/** Ödevin hatırlatmalarını aynı toplu yazmada yeniler: eskiler silinir, ileride olanlar kurulur */
export function syncTaskReminders(batch, uid, id, task, now = new Date()) {
    let set = 0;
    for (const lead of [7, 1]) {
        const r = ref(uid, 'reminders', `task_${id}_${lead}`);
        let data = null;
        if (task && task.remind && !task.done) {
            try { data = buildReminder({ title: `${task.title}: ${LEAD[lead]}`, kind: 'odev', time: REMIND_AT, dateStr: shift(task.dueDate, -lead) }, now); } catch { /* günü geçmiş */ }
        }
        if (data) { set++; batch.set(r, { ...data, taskId: id, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }); } else batch.delete(r);
    }
    return set;
}
export const remindersChanged = () => document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'reminders', mutated: true } }));

export const daysLeft = (task, now = new Date()) => dayDiff(task.dueDate, now);
export function leftText(task, now = new Date()) {
    const n = daysLeft(task, now), at = task.dueTime ? ` ${task.dueTime}` : '';
    return n < -1 ? `${-n} gün gecikti` : n === -1 ? 'Dün teslimdi' : n === 0 ? `Bugün${at} teslim` : n === 1 ? `Yarın${at} teslim` : `${n} gün kaldı`;
}
export const dueText = (task) => formatDate(task.dueDate, { day: 'numeric', month: 'long', weekday: 'long' }) + (task.dueTime ? `, ${task.dueTime}` : '');
export const byDue = (a, b) => `${a.dueDate}${a.dueTime || '99'}`.localeCompare(`${b.dueDate}${b.dueTime || '99'}`);
