// Hesaplar: para, tarih, barkod, uyku, okuma, hatırlatma ve oyun kuralları.
import "./loader.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const U = await import('../utils.js');
const at = (s) => new Date(`${s}T12:00:00`);

test('sabit gider: kısa ayda son güne düşer, geçmiş aylar bir kez üretilir', () => {
    const sub = { startDateStr: '2026-01-31', dayOfMonth: 31 };
    assert.deepEqual(U.getPendingSubscriptionOccurrences({ ...sub, todayDate: at('2026-03-31') }).map(o => o.dateStr), ['2026-01-31', '2026-02-28', '2026-03-31']);
    assert.deepEqual(U.getPendingSubscriptionOccurrences({ ...sub, lastGeneratedMonth: '2026-03', todayDate: at('2026-03-31') }), []);
});
test('taksit: sayısı dolunca üretim ve sonraki tarih biter', async () => {
    const { cleanInstallments, comingMonths, installmentInfo } = await import('../installments.js');
    const sub = { startDateStr: '2026-01-31', dayOfMonth: 31, installments: 3, amount: 100.1 };
    assert.equal(U.getPendingSubscriptionOccurrences({ ...sub, todayDate: at('2026-12-01') }).length, 3);
    assert.equal(U.getNextSubscriptionDateStr({ ...sub, todayDate: at('2026-04-01') }), '');
    assert.deepEqual(installmentInfo({ ...sub, lastGeneratedMonth: '2026-02' }), { total: 3, paid: 2, left: 1, leftAmount: 100.1 });
    // Başlangıç günü ayın gününden sonraysa ilk taksit ertesi aydır
    assert.deepEqual(U.getPendingSubscriptionOccurrences({ startDateStr: '2026-01-20', dayOfMonth: 5, installments: 2, todayDate: at('2026-12-01') }).map(o => o.dateStr), ['2026-02-05', '2026-03-05']);
    assert.deepEqual(comingMonths([{ ...sub, active: true }, { startDateStr: '2025-01-05', dayOfMonth: 5, amount: 50 }], 3, at('2026-01-31')).map(m => m.total), [150.1, 150.1, 50]);
    assert.equal(cleanInstallments(''), null);
    assert.throws(() => cleanInstallments('1'));
});
test('birikim hedefi: kalan ve aylık tutar', async () => {
    const { buildGoal, goalStatus } = await import('../goals.js');
    const s = goalStatus(buildGoal({ name: 'Tatil', target: 30000, saved: 7500, dateStr: '2027-06-30' }), String, at('2026-12-29'));
    assert.deepEqual([s.pct, s.left, s.monthly], [25, 22500, 3750]);
    assert.throws(() => buildGoal({ name: 'x', target: 0 }));
});
test('bütçe: %80 uyarı, üstü aşım', async () => {
    const { budgetStatus } = await import('../budget.js');
    const state = (spent) => budgetStatus([{ id: 'total', limit: 100 }], [{ type: 'expense', amount: spent }], [])[0].state;
    assert.deepEqual([state(79), state(80), state(100), state(100.01)], ['ok', 'near', 'near', 'over']);
});
test('uyku: gece yarısını geçer, saat iki haneli yazılır', async () => {
    const { bodyFat, sleepFields, sleepMinutes, sleepText } = await import('../body-log.js');
    assert.equal(sleepMinutes('23:30', '07:00'), 450);
    assert.equal(sleepText(450), '7 sa 30 dk');
    assert.equal(sleepFields('1:00', '8:00').sleepTo, '08:00');
    assert.throws(() => sleepFields('08:00', '07:00'));
    assert.equal(bodyFat({ waist: 85, neck: 38 }, 180, 'm') > 10, true);
    assert.equal(bodyFat({ waist: 74, neck: 33 }, 168, 'f'), null);
});
test('okuma: ilk büyük sayı kaldığın yerdir, günlük hız ve bitiş', async () => {
    const { countedPages, finishEstimate, finishMark, readingStats } = await import('../read-log.js');
    assert.deepEqual([countedPages(0, 210), countedPages(210, 235), countedPages(235, 230), countedPages(10, 600)], [0, 25, -5, 0]);
    const s = readingStats({ '2026-12': { 28: 20, 29: 40 } }, at('2026-12-29'));
    assert.deepEqual([s.weekPages, s.perDay], [60, 30]);
    assert.equal(finishEstimate({ totalPages: 300, readPages: 0 }, 30, at('2026-12-29')).days, 10);
    assert.deepEqual(finishMark('reading', 'finished', at('2026-12-29')), { finishedAt: '2026-12-29' });
});
test('barkod: denetim basamağı ve ürün değerleri', async () => {
    const { toFood, validCode } = await import('../barcode.js');
    assert.deepEqual([validCode('4006381333931'), validCode('4006381333932'), validCode('123')], ['4006381333931', null, null]);
    const food = toFood({ product_name: 'Süt', brands: 'Marka, X', quantity: '1 L', nutriments: { energy_100g: 251, proteins_100g: 3.2, carbohydrates_100g: 4.7, fat_100g: 3.1 } }, '1');
    assert.deepEqual([food.name, food.kcal, food.protein, food.unit], ['Marka Süt', 60, 3, 'ml']);
    assert.equal(toFood({ product_name: 'Çay' }, '1').kcal, null);
});
test('ödev: bir hafta ve bir gün kala hatırlatma, geçmişe kurulmaz', async () => {
    const { buildTask, leftText, syncTaskReminders } = await import('../task-log.js');
    const run = (dueDate, more = {}) => { const set = []; syncTaskReminders({ set: (r, d) => set.push(d.dateStr), delete() {} }, 'u1', 'a', { ...buildTask({ title: 'Özet', dueDate }), ...more }, at('2026-12-29')); return set; };
    assert.deepEqual(run('2027-01-10'), ['2027-01-03', '2027-01-09']);
    assert.deepEqual(run('2026-12-31'), ['2026-12-30']);
    assert.deepEqual(run('2026-12-20'), []);
    assert.deepEqual(run('2027-01-10', { done: true }), []);
    assert.equal(leftText({ dueDate: '2026-12-30', dueTime: '17:00' }, at('2026-12-29')), 'Yarın 17:00 teslim');
    assert.throws(() => buildTask({ title: 'x', dueDate: '2026-02-31' }));
});
test('hatırlatıcı: sıradaki zaman', async () => {
    const { buildReminder, nextTime } = await import('../reminders.js');
    const r = buildReminder({ title: 'Su', time: '09:00', days: [], everyHours: 2, until: '13:00' }, at('2026-12-29'));
    assert.deepEqual(r.times, ['09:00', '11:00', '13:00']);
    assert.equal(nextTime({ ...r, id: 'x' }, at('2026-12-29')).time, '13:00');
});
test('yedek yaşı', async () => {
    const { backupAge } = await import('../backup-age.js');
    assert.deepEqual([backupAge(null).old, backupAge('2026-12-20', at('2026-12-29')).old, backupAge('2026-11-01', at('2026-12-29')).old], [true, false, true]);
});
test('sabah özeti: ödev ve yedek satırı', async () => {
    const { composeBrief } = await import('../brief.js');
    const now = new Date('2026-12-29T08:00:00'), empty = { foods: [], water: [], cal: {}, wat: {}, meds: [], medLogs: [], subs: [], budgets: [], txs: [], categories: [], watch: {}, names: [] };
    const text = composeBrief({ ...empty, tasks: [{ title: 'Sunum', dueDate: '2026-12-30' }], backup: { lastDate: '2026-10-01' } }, now, String).rows.map(r => r.text).join('|');
    assert.match(text, /Sunum: yarın teslim/);
    assert.match(text, /Son yedeğin 89 günlük/);
});
test('arama: Türkçe harfe ve sıraya takılmaz', async () => {
    const { findItems } = await import('../search.js');
    const item = (t) => ({ title: t, name: U.foldText(t), text: U.foldText(t) });
    const list = [item('Yeşil çay'), item('Çay bardağı'), item('Süt')];
    assert.deepEqual(findItems(list, 'CAY').map(i => i.title), ['Çay bardağı', 'Yeşil çay']);
    assert.deepEqual(findItems(list, 'bardak'), []);
});
test('altın: kazanç yıldıza bağlı', async () => {
    const { winCoins } = await import('../games-coins.js');
    assert.ok(winCoins('squad', 'zor', 3) > winCoins('squad', 'zor', 1));
});
test('Takım Koşusu: eski kayıt korunur, fiyatlar artar, silah bölümle açılır', async () => {
    const G = await import('../squad-gear.js'), { PERK_MAX, WEAPON_MAX } = await import('../squad-core.js');
    const up = (cost, from, max) => { const list = Array.from({ length: max - from }, (_, i) => cost(from + i)); assert.deepEqual([...list].sort((a, b) => a - b), list); assert.equal(cost(max), undefined); };
    up(G.weaponCost, 1, WEAPON_MAX); up(G.perkCost, 0, PERK_MAX);
    const best = { 'squad-kolay': 12, 'squad-sonsuz': 40 }, old = G.gearOf({ men: 3, power: 1, use: 'storm' }, best);
    assert.deepEqual([old.passed, old.weapon, Object.keys(old.weapons).join(), old.perks.men, old.perks.luck], [12, 'bow', 'bow,axe,blade', 3, 0]);
    assert.ok(G.lootOf({ men: 3 }, best) > 500);
    assert.equal(G.lootOf({ loot: 7 }, best), 7);
    assert.deepEqual(G.nextWeapon(12), { id: 'fire', left: 3 });
});
test('Takım Koşusu: 120 bölümün hepsi beklenen donanımla geçilebilir', async () => {
    const { buildLevel, expectedGear, simulate } = await import('../squad-core.js'), { LEVELS } = await import('../squad-levels.js');
    for (const [tier, text] of Object.entries(LEVELS)) text.split(' ').forEach((part, i) => {
        const [seed, ease] = part.split(':').map(Number), level = buildLevel(tier, i + 1, seed, ease / 100), gear = expectedGear(level.global);
        // Kartlar rastgele gelir: birkaç denemeden biri yetmeli
        assert.ok([1, 2, 3, 4].some(k => simulate(level, 1, k, gear).over === 'won'), `${tier} ${i + 1}`);
    });
});
test('Sonsuz Koşu: devden sonra sürer ve bir yerde biter', async () => {
    const { endlessLevel, simulate } = await import('../squad-core.js');
    const waves = Array.from({ length: 12 }, (_, i) => simulate(endlessLevel('orta', 1000 + i * 17), 0.9, i)).map(r => { assert.equal(r.over, 'lost'); return r.wave - 1; }).sort((a, b) => a - b);
    assert.ok(waves[6] >= 2 && waves[6] <= 25, `ortanca ${waves[6]} dalga`);
});
