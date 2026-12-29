// Birikim hedefleri: users/{uid}/finance_goals { name, target, saved, dateStr }. Biriken tutar işlemlere ve bakiyeye karışmaz.
import { formatDate, formatLocalDateYMD, fromCents, parseLocalDate, toCents } from "./utils.js";

export const GOALS = "finance_goals";
const MAX = 999999999;
export function buildGoal({ name, target, saved = 0, dateStr = '' }) {
    const title = String(name || '').trim().slice(0, 60), goal = fromCents(toCents(target)), have = fromCents(toCents(saved));
    if (!title) throw new Error('Hedefe bir ad yaz.');
    if (!(goal > 0 && goal <= MAX)) throw new Error('Hedef tutarı sıfırdan büyük olmalı.');
    if (!(have >= 0 && have <= MAX)) throw new Error('Biriken tutar sıfırdan küçük olamaz.');
    if (dateStr && formatLocalDateYMD(parseLocalDate(dateStr) || 0) !== dateStr) throw new Error('Tarih geçersiz.');
    return { name: title, target: goal, saved: have, dateStr: dateStr || null };
}
/** { pct, left, monthly, text }: monthly, bitiş tarihi ileride ise ayda ayrılması gereken tutar */
export function goalStatus(goal, money, now = new Date()) {
    const target = toCents(goal.target), saved = toCents(goal.saved), left = Math.max(0, target - saved);
    const end = goal.dateStr ? parseLocalDate(goal.dateStr) : null;
    const months = end ? (end.getFullYear() - now.getFullYear()) * 12 + end.getMonth() - now.getMonth() : 0;
    const past = end && formatLocalDateYMD(end) < formatLocalDateYMD(now), monthly = left && end && !past ? fromCents(Math.ceil(left / Math.max(1, months))) : null;
    const until = end ? formatDate(goal.dateStr, { month: 'long', year: 'numeric' }) : '';
    return {
        pct: target ? Math.min(100, Math.floor(saved * 100 / target)) : 0, left: fromCents(left), monthly,
        text: !left ? 'Hedefe ulaştın' : `${money(fromCents(left))} kaldı${past ? `, hedef tarihi geçti (${until})` : monthly ? `, ${until} için ayda ${money(monthly)}` : ''}`
    };
}
