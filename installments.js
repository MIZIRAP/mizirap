// Taksitli sabit gider: finance_subscriptions kaydında `installments` (kaç ay süreceği) varsa üretim o sayıda durur.
// Finans ekranı ve asistan aynı hesabı kullanır.
import { formatLocalDateYMD, getNextSubscriptionDateStr, installmentEnd, sumMoney, toCents, fromCents } from "./utils.js";

export const MAX_INSTALLMENTS = 120;
export function cleanInstallments(value) {
    const raw = String(value ?? '').trim();
    if (raw === '' || raw === '0') return null;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 2 || n > MAX_INSTALLMENTS) throw new Error(`Taksit sayısı 2 ile ${MAX_INSTALLMENTS} arasında olmalı.`);
    return n;
}
const indexOf = (key) => { const [y, m] = String(key).split('-').map(Number); return y * 12 + m - 1; };

/** { total, paid, left, leftAmount } ya da taksitli değilse null */
export function installmentInfo(sub) {
    const total = Number(sub.installments) || 0, end = installmentEnd(sub);
    if (!total || end === null) return null;
    const paid = sub.lastGeneratedMonth ? Math.min(total, Math.max(0, indexOf(sub.lastGeneratedMonth) - (end - total + 1) + 1)) : 0;
    return { total, paid, left: total - paid, leftAmount: fromCents(toCents(sub.amount) * (total - paid)) };
}

/** Önümüzdeki ayların bilinen giderleri: [{ key, total, fixed, installment }] (fixed/installment: kayıt sayısı) */
export function comingMonths(subs, count, now = new Date()) {
    return Array.from({ length: count }, (_, i) => {
        const first = new Date(now.getFullYear(), now.getMonth() + 1 + i, 1), key = formatLocalDateYMD(first).slice(0, 7);
        const due = subs.filter(s => s.active !== false && getNextSubscriptionDateStr({ ...s, todayDate: first }).startsWith(key));
        const parts = due.filter(s => s.installments).length;
        return { key, total: sumMoney(due.map(s => s.amount)), fixed: due.length - parts, installment: parts };
    });
}
