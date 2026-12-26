// Aylık bütçe sınırları (users/{uid}/finance_budgets). Belge kimliği harcama türünün kimliğidir; bütün giderler için "total".
// Finans ekranı, asistan ve günlük özet aynı hesabı kullanır.
export const BUDGETS = "finance_budgets";
export const TOTAL_BUDGET = "total";
export const BUDGET_WARN_PCT = 80;

const amountOf = (tx) => Number.parseFloat(tx.amount) || 0;

/** txs: tek bir ayın işlemleri. Türü silinmiş bütçeler listelenmez. */
export function budgetStatus(budgets, txs, categories) {
    const names = new Map(categories.map(c => [c.id, c.name || 'Harcama türü']));
    const expenses = txs.filter(tx => tx.type === 'expense');
    return budgets
        .filter(b => Number(b.limit) > 0 && (b.id === TOTAL_BUDGET || names.has(b.id)))
        .map(b => {
            const spent = expenses.filter(tx => b.id === TOTAL_BUDGET || tx.categoryId === b.id).reduce((sum, tx) => sum + amountOf(tx), 0);
            const limit = Number(b.limit);
            const pct = Math.floor((spent / limit) * 100);
            return {
                id: b.id, name: b.id === TOTAL_BUDGET ? 'Toplam gider' : names.get(b.id), limit, spent, pct,
                state: spent > limit ? 'over' : pct >= BUDGET_WARN_PCT ? 'near' : 'ok'
            };
        })
        .sort((a, b) => Number(b.id === TOTAL_BUDGET) - Number(a.id === TOTAL_BUDGET) || b.pct - a.pct);
}

export const budgetText = (s, money) => s.state === 'over'
    ? `${s.name} bütçesi ${money(s.spent - s.limit)} aşıldı`
    : `${s.name} bütçesinin %${s.pct} kadarı harcandı, ${money(s.limit - s.spent)} kaldı`;

/** Bir kayıtla uyarı sınırını (%80) ya da bütçeyi yeni geçenler; aynı uyarı her harcamada yinelenmez. */
export function newlyCrossed(before, after) {
    const rank = { ok: 0, near: 1, over: 2 };
    const old = new Map(before.map(s => [s.id, rank[s.state]]));
    return after.filter(s => rank[s.state] > (old.get(s.id) ?? 0));
}
