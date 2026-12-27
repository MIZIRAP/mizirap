// Aylık bütçe sınırları (users/{uid}/finance_budgets). Belge kimliği harcama türünün kimliğidir; bütün giderler için "total".
// Finans ekranı, asistan ve günlük özet aynı hesabı kullanır.
import { fromCents, toCents } from "./utils.js";

export const BUDGETS = "finance_budgets";
export const TOTAL_BUDGET = "total";
export const BUDGET_WARN_PCT = 80;

/** txs: tek bir ayın işlemleri. Türü silinmiş bütçeler listelenmez. */
export function budgetStatus(budgets, txs, categories) {
    const names = new Map(categories.map(c => [c.id, c.name || 'Harcama türü']));
    const expenses = txs.filter(tx => tx.type === 'expense');
    return budgets
        .filter(b => toCents(b.limit) > 0 && (b.id === TOTAL_BUDGET || names.has(b.id)))
        .map(b => {
            const spentCents = expenses
                .filter(tx => b.id === TOTAL_BUDGET || tx.categoryId === b.id)
                .reduce((sum, tx) => sum + toCents(tx.amount), 0);
            const limitCents = toCents(b.limit);
            const pct = Math.floor((spentCents * 100) / limitCents);
            return {
                id: b.id, name: b.id === TOTAL_BUDGET ? 'Toplam gider' : names.get(b.id),
                limit: fromCents(limitCents), spent: fromCents(spentCents), pct,
                state: spentCents > limitCents ? 'over' : pct >= BUDGET_WARN_PCT ? 'near' : 'ok'
            };
        })
        .sort((a, b) => Number(b.id === TOTAL_BUDGET) - Number(a.id === TOTAL_BUDGET) || b.pct - a.pct);
}

export const budgetText = (s, money) => s.state === 'over'
    ? `${s.name} bütçesi ${money(fromCents(toCents(s.spent) - toCents(s.limit)))} aşıldı`
    : `${s.name} bütçesinin %${s.pct} kadarı harcandı, ${money(fromCents(toCents(s.limit) - toCents(s.spent)))} kaldı`;

/** Bir kayıtla uyarı sınırını (%80) ya da bütçeyi yeni geçenler; aynı uyarı her harcamada yinelenmez. */
export function newlyCrossed(before, after) {
    const rank = { ok: 0, near: 1, over: 2 };
    const old = new Map(before.map(s => [s.id, rank[s.state]]));
    return after.filter(s => rank[s.state] > (old.get(s.id) ?? 0));
}
