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
test('sohbet kartı: durum sorusunda çıkar, kayıt ve geçmiş dönemde çıkmaz', async () => {
    const { pickCard } = await import('../ai-router.js');
    const cases = {
        'Bugün nasıl gidiyorum? Kalan kalori, protein ve suyu söyle': 'today', 'Kalan kalorime ve proteinime göre akşama ne yesem?': 'today', 'bugün nasılım?': 'today', 'Bu haftam nasıl geçti?': 'week',
        'bu hafta ne kadar su içtim?': 'water', 'kalorim nasıl gidiyor': 'food', 'Bu ay en çok neye harcadım?': 'spendmonth', 'bu hafta ne kadar harcadım': 'spendweek', 'uykum nasıl?': 'sleep', 'kilom nasıl değişti?': 'weight',
        'bu hafta kaç antrenman yaptım?': 'workout', 'sporum nasıl gidiyor': 'workout', 'kaç sayfa okudum?': 'reading',
        '250 ml su içtim': null, '120 lira kahve aldım': null, 'geçen ay ne kadar harcadım?': null, 'muz kaç kalori?': null, 'Bana hatırlat: su iç': null, 'Okuma hızım nasıl gidiyor?': null, 'merhaba': null, 'Alışveriş listemde ne var?': null,
        'Son iki ayıma bak: sporum, beslenmem, suyum ve harcamam arasında nasıl bir bağ var?': null
    };
    for (const [q, want] of Object.entries(cases)) assert.equal(pickCard(q), want, q);
});
test('sohbet kartı: sayılar kayıtlardan', async () => {
    const { composeCard } = await import('../ai-cards.js');
    const now = at('2026-12-29'), money = (v) => `${v} TL`;
    const water = composeCard('water', { days: [{ day: '2026-12-29', waterAmount: 1250 }, { day: '2026-12-28', waterAmount: 2000 }], water: { dailyGoal: 2500 } }, now, money);
    assert.deepEqual([water.bars.length, water.bars.at(-1).text, water.bars.at(-2).name, water.goal], [7, '1,25 L', 'Dün', 2500]);
    assert.equal(composeCard('water', { days: [], water: {} }, now, money), null);
    const txs = [{ dateStr: '2026-12-02', amount: 100.1, categoryId: 'a' }, { dateStr: '2026-12-29', amount: 50.2, categoryId: 'b' }, { dateStr: '2026-12-29', amount: 900, type: 'income' }, { dateStr: '2026-11-30', amount: 70, categoryId: 'a' }];
    const month = composeCard('spendmonth', { txs, categories: [{ id: 'a', name: 'Market' }] }, now, money);
    assert.deepEqual([month.value, month.rows.map(r => `${r.name} ${r.text}`)], ['150.3 TL', ['Market 100.1 TL', 'Diğer 50.2 TL']]);
});
test('gün çizelgesi: saate göre sıra, boşluk, öneri ve şimdi çizgisi', async () => {
    const { dayLine, dayPlan, weekOf } = await import('../day-core.js');
    const now = new Date('2027-01-06T10:20:00'), day = '2027-01-06';
    const src = {
        doses: [{ logId: 'a', time: '09:00', status: 'taken', med: { name: 'Omega 3' } }, { logId: 'b', time: '21:00', status: 'pending', med: { name: 'Magnezyum' } }, { logId: 'c', time: 'İhtiyaç', status: 'pending', med: { name: 'Ağrı kesici', frequency: 'as_needed' } }],
        reminders: [{ id: 'r', active: true, title: 'Su iç', kind: 'su', times: ['09:00', '11:00', '13:00', '15:00'], days: [] }, { id: 'p', active: true, title: 'Salı işi', times: ['12:00'], days: [2] }, { id: 'k', active: false, title: 'Kapalı', times: ['12:00'] }],
        tasks: [{ id: 't', title: 'Özet', dueDate: day, done: false }, { id: 'o', title: 'Geciken', dueDate: '2027-01-02', done: false }, { id: 'n', title: 'Makale', dueDate: '2027-01-09', done: false }],
        plan: [{ dateStr: day, meals: [{ meal: 'aksam', name: 'Mercimek', kcal: 420 }] }], subs: [{ id: 's', title: 'Telefon', amount: 500, dayOfMonth: 6 }, { id: 'z', title: 'Biten', amount: 1, dayOfMonth: 6, until: '2026-12-31' }], books: []
    };
    const p = dayPlan(day, src, now);
    assert.deepEqual(p.rows.map(r => r.now ? 'şimdi' : r.gap ? `boş ${r.text}` : r.title), ['Omega 3', 'şimdi', 'Su iç', 'boş 7 sa 30 dk boş', 'Mercimek', 'Magnezyum']);
    assert.match(p.rows[3].tip, /Özet/);
    assert.deepEqual(p.all.map(i => i.title).sort(), ['Geciken', 'Telefon', 'Özet'].sort());
    assert.equal(dayLine(p, now), 'Sırada 11:00, Su iç.');
    assert.equal(dayLine(dayPlan('2027-01-04', {}, now), now), 'Bu güne ait kayıt yok.');
    assert.deepEqual([weekOf('2027-01-03')[0], weekOf('2027-01-04')[0]], ['2026-12-28', '2027-01-04']);
});
test('her dostun sesi var', async () => {
    const { KINDS } = await import('../pals-core.js'), { hasVoice } = await import('../pal-sound.js');
    assert.deepEqual(Object.keys(KINDS).filter(k => !hasVoice(k)), []);
});
test('Tını günün hâline bürünür', async () => {
    const { dayLook } = await import('../tini-day.js'), q = (id, done) => ({ id, done });
    assert.equal(dayLook({ quests: [q('water', true), q('move', true), q('sleep', true)] }).wear, 'crown');
    assert.deepEqual([dayLook({ trained: true, water: 2000, waterGoal: 2000 }).wear, dayLook({ water: 2000, waterGoal: 2000 }).wear, dayLook({ quests: [q('move', false)] }).warm, dayLook({}).wear], ['band', 'drop', true, '']);
    assert.deepEqual([dayLook({ hour: 23 }).sleepy, dayLook({ hour: 4 }).sleepy, dayLook({ hour: 5 }).sleepy, dayLook({ hour: 1, quests: [q('move', false)] }).warm], [true, true, false, false]);
});
test('özet kartı: kapatılınca o gün bir daha çıkmaz, ertesi gün çıkar', async () => {
    const { closedToday } = await import('../brief.js');
    const evening = new Date('2026-12-29T19:00:00');
    assert.deepEqual([closedToday('2026-12-29_sabah', evening), closedToday('2026-12-29_aksam', evening), closedToday('2026-12-28_aksam', evening), closedToday(null, evening)], [true, true, false, false]);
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

test('günlük görevler: seçim, altın, seri', async () => {
    const Q = await import('../quest-core.js'), s = Q.cleanSettings({ off: ['sleep', 'yok'], pages: 900 });
    assert.deepEqual([s.off, s.pages, s.focus], [['sleep'], 200, 25]);
    const d = { water: 500, waterGoal: 2000, meals: 2, pages: 0, english: 0, moves: 0, taskWork: 0, focus: 0, slept: 0, hasBook: false, hasEnglish: false, hasTask: true, taskSoon: true };
    const ids = Q.pickQuests('2026-12-29', d, s);
    assert.deepEqual([...ids].sort(), ['focus', 'meals', 'move', 'task', 'water']);
    assert.ok(Q.pickQuests('2026-12-30', { ...d, hasBook: true, hasEnglish: true }, s, ['read']).includes('read'));
    assert.deepEqual([Q.questState('meals', d, s).done, Q.questState('water', d, s).part, Q.questState('water', d, s, ['water']).done], [true, 0.25, true]);
    assert.equal(Q.questCoins(ids, [], ['meals', 'move']), 4);
    assert.equal(Q.questCoins(ids, ids.slice(0, 4), ids), 7);
    assert.equal(Q.questCoins(ids, ids, ids), 0);
    const ok = { ids, done: ids.slice(0, 3) }, no = { ids, done: ids.slice(0, 2) }, now = at('2026-12-29');
    assert.equal(Q.questStreak({ '2026-12': { 28: ok, 27: ok } }, now).count, 2);
    assert.equal(Q.questStreak({ '2026-12': { 29: ok, 28: no, 27: ok, 26: ok, 25: no, 24: ok } }, now).count, 3);
    assert.deepEqual(Q.monthGrid('2026-12').slice(0, 3), [null, '01', '02']);
    assert.equal(Q.shiftMonth('2026-01', -1), '2025-12');
});
test('dostlar: mama ve sevgi görevden gelir, büyüme ve sahiplenme', async () => {
    const P = await import('../pals-core.js'), ids = ['water', 'meals', 'move'];
    assert.deepEqual(P.questGift(ids, [], ['water']), { food: 1, love: 1, quests: 1 });
    assert.deepEqual(P.questGift(ids, ['water'], ids), { food: 2 + P.ALL_FOOD, love: 2, quests: 2 });
    assert.deepEqual(P.questGift(ids, ids, ids), { food: 0, love: 0, quests: 0 });
    assert.deepEqual([0, 99, 100, 350, 5000].map(p => P.growth(p).name), ['Yavru', 'Yavru', 'Çocuk', 'Genç', 'Usta']);
    assert.equal(P.growth(0).grow, 0); assert.equal(P.growth(900).grow, 1); assert.equal(P.growth(90).left, 10);
    for (let p = 0; p < 1000; p += 7) assert.ok(P.growth(p + 7).grow >= P.growth(p).grow, 'büyürken küçülmez');
    const none = P.cleanPals(null), one = P.cleanPals({ food: -4, quests: 3, active: 'yok', list: { cingir: { name: 'Fıstık', points: 20 }, kedi: {} } });
    assert.equal(none.active, null); assert.deepEqual([one.food, one.active, Object.keys(one.list).length], [0, 'cingir', 1]);
    assert.ok(P.canAdopt(none, 'pufur').ok); assert.equal(P.canAdopt(none, 'zilo').ok, false);
    assert.deepEqual(P.canAdopt(one, 'pufur'), { ok: false, left: 2 }); assert.equal(P.canAdopt(one, 'cingir').ok, false);
    assert.equal(P.moodOf({ fed: '2026-12-31', loved: '' }, '2027-01-01').id, 'hungry'); assert.equal(P.moodOf({ fed: '2027-01-01', loved: '' }, '2027-01-01').id, 'ok');
    assert.match(P.moodOf({ fed: '2026-12-20' }, '2027-01-01').text, /özledi/);
});
test('ana sayfa selamı ve günün kalanı', async () => {
    const H = await import('../hero.js'), left = (waterAmount, caloriesConsumed) => H.leftToday({ waterAmount, caloriesConsumed, waterGoal: 2500, caloriesGoal: 1900 });
    assert.deepEqual([4, 5, 11, 18, 23].map(H.helloFor), ['İyi geceler', 'Günaydın', 'İyi günler', 'İyi akşamlar', 'İyi geceler']);
    assert.deepEqual([left(750, 310), left(2500, 310), left(2600, 2000), left(2500, 1900)], ['Bugün 1.750 ml su ve 1.590 kcal kaldı.', 'Bugün 1.590 kcal kaldı.', 'Su tamam, kalori hedefini 100 kcal aştın.', 'Su ve kalori hedefin tamam.']);
    assert.equal(H.leftToday({}), '');
});
test('odak sayacı: duraklatma ve sayılan dakika', async () => {
    const F = await import('../focus-log.js'), t = F.newTimer(25, { label: 'Yöntem' }, 'work', 0), min = 60_000;
    assert.equal(F.spentMinutes(t, 10.5 * min), 10);
    const paused = F.pauseTimer(t, 10 * min), on = F.resumeTimer(paused, 60 * min);
    assert.deepEqual([F.leftMs(paused, 99 * min), F.leftMs(on, 65 * min), F.spentMinutes(on, 500 * min)], [15 * min, 10 * min, 25]);
    assert.deepEqual(F.byLabel([{ label: 'a', course: 'X', minutes: 5 }, { label: 'b', course: 'X', minutes: 10 }, { label: 'c', minutes: 20 }]), [{ label: 'c', minutes: 20 }, { label: 'X', minutes: 15 }]);
});
test('aylık karne: süren ay geçen ayın aynı günleriyle karşılaştırılır', async () => {
    const { composeReport } = await import('../report-core.js'), tx = (dateStr, amount) => ({ dateStr, amount, type: 'expense', categoryId: 'k' });
    const r = composeReport({ txs: [tx('2026-12-05', 100.1), tx('2026-12-06', 50), tx('2026-11-05', 75), tx('2026-11-30', 999)], categories: [{ id: 'k', name: 'Market' }], body: [{ dateStr: '2026-12-01', sleepMin: 420, weight: 62 }, { dateStr: '2026-12-08', sleepMin: 480, weight: 61.5 }], pages: { '2026-12': { '02': 30, 25: 9 } } }, '2026-12', String, at('2026-12-10'));
    const by = Object.fromEntries(r.sections.map(s => [s.id, s]));
    assert.deepEqual([by.money.value, by.money.bText, by.money.lines[0].label], ['150.1', '75', 'Market']);
    assert.deepEqual([by.sleep.a, by.read.a, by.weight.note], [450, 30, 'Ay başına göre 0,5 kg az']);
    assert.equal(by.sport, undefined);
});
test('asistan: her araç bir grupta, gereken araç ve kural her cümlede gönderiliyor', async () => {
    const [R, { aiTools }, { systemInstruction }, C, { SCREENS }] = await Promise.all([import('../ai-router.js'), import('../ai-declarations.js'), import('../ai-prompt.js'), import('./ai-cases.mjs'), import('../ai-tools.js')]);
    const all = aiTools[0].function_declarations, names = new Set(all.map(d => d.name));
    assert.deepEqual([...names].filter(n => !R.CORE_TOOLS.includes(n) && !R.groupOfTool(n)), [], 'grubu olmayan araç');
    assert.deepEqual([...R.CORE_TOOLS, ...Object.values(R.GROUPS).flatMap(g => g.tools)].filter(n => !names.has(n)), [], 'olmayan araç');
    const missing = [];
    let size = 0;
    for (const [text, ...need] of C.CASES) {
        const tools = R.pickTools(all, R.pickGroups([{ role: 'user', parts: [{ text }] }])), have = new Set(tools.map(t => t.name));
        size += JSON.stringify(tools).length;
        need.filter(n => !have.has(n)).forEach(n => missing.push(`${text} → ${n}`));
    }
    assert.deepEqual(missing, []);
    assert.ok(size / C.CASES.length < JSON.stringify(all).length * 0.5, 'araçlar yeterince elenmiyor');
    for (const g of Object.values(R.GROUPS)) for (const r of g.rules) assert.match(systemInstruction, new RegExp(`^${r}(?: \\([^)]*\\))? KURALI:`, 'm'), r);
    const few = R.pickRules(systemInstruction, []);
    assert.ok(few.includes('HAFIZA KURALI') && few.includes('EKSİK ARAÇ KURALI') && !few.includes('MARKET KURALI') && !few.includes('AKILLI ALIM'));
    assert.ok(R.pickRules(systemInstruction, ['meds']).includes('AKILLI ALIM'));
    assert.equal(R.pickRules(systemInstruction, Object.keys(R.GROUPS)), systemInstruction);
    const screens = Object.fromEntries(Object.entries(SCREENS).map(([k, s]) => [k, s[1]]));
    for (const [text, name, args] of C.QUICK) { const c = R.quickCall(text, screens); assert.deepEqual(c && [c.name, c.args], name && [name, args], text); }
    C.HARD.forEach(t => assert.ok(R.isHard(t), t));
    C.EASY.forEach(t => assert.ok(!R.isHard(t), t));
    // Kısa yanıt önceki konuyu, istenen grup da sonraki adımı taşır
    const talk = [{ role: 'user', parts: [{ text: 'netflix ne kadar' }] }, { role: 'model', parts: [{ text: 'Ayda 200 TL sabit gider.' }] }, { role: 'user', parts: [{ text: 'onu sil' }] }];
    assert.ok(R.pickGroups(talk).includes('finance'));
    assert.ok(R.pickGroups([{ role: 'user', parts: [{ text: 'hmm' }] }, { role: 'model', parts: [{ functionCall: { name: 'get_more_tools', args: { groups: ['meds'] } } }] }]).includes('meds'));
});
test('asistan: parça parça gelen yanıt birleşir, araç çağrısının imzası korunur', async () => {
    const { mergeChunk, readStream, splitEvents } = await import('../ai-stream.js');
    assert.deepEqual(splitEvents('data: {"a":1}\r\n\r\ndata: {"b"'), { events: ['{"a":1}'], rest: 'data: {"b"' });
    const enc = new TextEncoder(), bytes = enc.encode(['Mer', 'haba ş'].map(text => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })}\n\n`).join('') + 'data: {"candidates":[{"finishReason":"STOP"}]}\n\n');
    // Türkçe harfin ortasından bölünen parçalar
    const seen = [], body = new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7)); c.close(); } });
    const r = await readStream({ body }, t => seen.push(t));
    assert.deepEqual([r.candidates[0].content.parts, r.candidates[0].finishReason, seen], [[{ text: 'Merhaba ş' }], 'STOP', ['Mer', 'Merhaba ş', 'Merhaba ş']]);
    const whole = { candidates: [{ content: { role: 'model', parts: [] } }] }, call = { functionCall: { name: 'x', args: {}, id: '1' }, thoughtSignature: 'imza' };
    mergeChunk(whole, { candidates: [{ content: { parts: [{ text: 'a' }, call] } }] }); mergeChunk(whole, { candidates: [{ content: { parts: [{ text: '', thoughtSignature: 's' }] } }] });
    assert.deepEqual(whole.candidates[0].content.parts, [{ text: 'a' }, call, { text: '', thoughtSignature: 's' }]);
});
test('asistan: alışkanlık yalnızca yeterince tekrarlanınca önerilir', async () => {
    const { findHabits } = await import('../ai-habits.js'), now = at('2026-12-29'), day = (n, h) => new Date(2026, 11, 29 - n, h);
    const foods = Array.from({ length: 7 }, (_, i) => ({ name: 'Yulaf', amount: 60, createdAt: day(i, 8) })), txs = Array.from({ length: 10 }, (_, i) => ({ type: 'expense', paymentMethodId: i < 9 ? 'a' : 'b' }));
    const workouts = [1, 8, 15].map(n => ({ status: 'completed', dateStr: U.formatLocalDateYMD(day(n, 12)) }));
    const found = findHabits({ foods, txs, workouts, methods: [{ id: 'a', name: 'Banka kartı' }, { id: 'b', name: 'Nakit' }] }, now);
    assert.deepEqual(found.map(h => h.note), ['Her zamanki kahvaltısı: Yulaf 60 g', 'Ödeme yöntemi söylemezse Banka kartı seçilsin', 'Antrenman günleri: pazartesi']);
    assert.deepEqual(findHabits({ foods: foods.slice(0, 4), txs: txs.slice(0, 5) }, now), []);
});
test('oyun kilitleri: zorluklar sırayla açılır, oynanmış olan kapanmaz', async () => {
    const { defaultLevel, levelLock, openLevelIds } = await import('../games-locks.js'), { GAMES } = await import('../games-list.js');
    for (const [kind, g] of Object.entries(GAMES)) assert.deepEqual(openLevelIds(kind, {}), Object.keys(g.levels).filter(l => g.levels[l].daily || g.levels[l].free || /(^|-)kolay$/.test(l) || Object.keys(g.levels).length === 1), kind);
    assert.equal(defaultLevel('chess', {}), 'tek-kolay');
    assert.equal(levelLock('chess', 'iki', {}), null);
    assert.ok(levelLock('chess', 'tek-orta', {}));
    assert.equal(levelLock('chess', 'tek-orta', { best: { 'chess-tek-kolay': 180 }, levelWins: { 'chess-tek-kolay': 2 } }), null);
    assert.equal(levelLock('rope', 'orta', { best: { 'rope-kolay': 9 } }).have, 9);
    assert.equal(levelLock('rope', 'orta', { best: { 'rope-kolay': 10 } }), null);
    assert.ok(levelLock('rope', 'zor', { best: { 'rope-kolay': 60 } }));
    assert.equal(levelLock('rope', 'usta', { best: { 'rope-usta': 2 } }), null);
    assert.ok(levelLock('sudoku', 'orta', { best: { 'sudoku-kolay': 300 }, wins: { sudoku: 9 }, levelWins: { 'sudoku-kolay': 2 } }));
    assert.equal(levelLock('sudoku', 'orta', { best: { 'sudoku-kolay': 300 }, wins: { sudoku: 9 } }), null);
    assert.ok(levelLock('batak', 'tek-orta', { best: { 'batak-tek-kolay': 12 }, wins: {} }));
    assert.deepEqual([defaultLevel('memory', {}), defaultLevel('kelime', {}), defaultLevel('tubes', { best: { 'tubes-kolay': 10 } })], ['kolay', 'kolay', 'orta']);
});
test('güvenlik: görsel ve market bağlantıları doğrulanır', async () => {
    const { storeUrl } = await import('../market-data.js');
    assert.equal(U.isSafeImageUrl('https://example.com/a.jpg'), true);
    assert.equal(U.isSafeImageUrl('data:image/jpeg;base64,AA=='), true);
    assert.equal(U.isSafeImageUrl('blob:https://mizirap.github.io/1', { allowBlob: true }), true);
    assert.equal(U.isSafeImageUrl('blob:https://mizirap.github.io/1'), false);
    assert.equal(U.isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
    assert.equal(U.isSafeImageUrl('javascript:alert(1)'), false);
    assert.equal(U.isSafeImageUrl('http://example.com/a.jpg'), false);
    assert.equal(storeUrl('migros', { t: 'Süt', u: { migros: 1000 } }), 'https://www.migros.com.tr/urun-p-3e8');
    assert.equal(storeUrl('migros', { t: 'Süt', u: { migros: 'bad' } }), 'https://www.migros.com.tr/arama?q=S%C3%BCt');
    assert.equal(storeUrl('sok', { t: 'Süt', u: { sok: '/urun-123' } }), 'https://www.sokmarket.com.tr/urun-123');
    assert.equal(storeUrl('bim', { t: 'Süt', u: { bim: 'aktuel-urunler/a' } }), 'https://www.bim.com.tr/aktuel-urunler/a');
});
test('satranç: kurallar, yasaklı hamle engeli, beraberlik ve bilgisayar', async () => {
    const C = await import('../chess.js');
    // Açılışta tam 20 yasal hamle
    const start = C.createChess();
    assert.equal(C.legalMoves(start).length, 20);
    assert.deepEqual(C.gameStatus(start), { over: false, check: false });

    // Açmazdaki kale şahını açacak yatay hamle yapamaz
    const pinned = C.fromFen('4r2k/8/8/8/8/8/4R3/4K3 w - - 0 1');
    const rookMoves = C.legalMovesFor(pinned, C.parseSq('e2'));
    assert.ok(rookMoves.length > 0 && rookMoves.every(m => (m.to & 7) === 4));

    // Rok: güvenli iken serbest, geçilen kare tehditteyken yasak
    const castleOk = C.fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    assert.ok(C.legalMovesFor(castleOk, C.parseSq('e1')).some(m => m.castle === 'K'));
    assert.ok(C.legalMovesFor(castleOk, C.parseSq('e1')).some(m => m.castle === 'Q'));
    const castleBlocked = C.fromFen('5r1k/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    assert.equal(C.legalMovesFor(castleBlocked, C.parseSq('e1')).some(m => m.castle === 'K'), false);
    assert.equal(C.legalMovesFor(castleBlocked, C.parseSq('e1')).some(m => m.castle === 'Q'), true);

    // Geçerken alma (en passant): normal durumda serbest, yatay açmazda yasak
    let epPos = C.fromFen('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
    const d5 = C.legalMovesFor(epPos, C.parseSq('d7')).find(m => m.to === C.parseSq('d5'));
    epPos = C.applyMove(epPos, d5);
    const epMove = C.legalMovesFor(epPos, C.parseSq('e5')).find(m => m.ep && m.to === C.parseSq('d6'));
    assert.ok(epMove);
    const afterEp = C.applyMove(epPos, epMove);
    assert.equal(afterEp.board[C.parseSq('d5')], '');
    assert.equal(afterEp.board[C.parseSq('d6')], 'P');
    const epPinned = C.fromFen('4k3/8/8/K2pP2r/8/8/8/8 w - d6 0 1');
    assert.equal(C.legalMovesFor(epPinned, C.parseSq('e5')).some(m => m.ep), false);

    // Piyon terfisi: 4 seçenek üretir
    const promoPos = C.fromFen('7k/P7/8/8/8/8/8/4K3 w - - 0 1');
    assert.deepEqual(C.legalMovesFor(promoPos, C.parseSq('a7')).map(m => m.promo).sort(), ['B', 'N', 'Q', 'R']);

    // Çoban matı -> şah mat
    let sm = C.createChess();
    for (const [f, t] of [['e2', 'e4'], ['e7', 'e5'], ['f1', 'c4'], ['b8', 'c6'], ['d1', 'h5'], ['g8', 'f6'], ['h5', 'f7']]) {
        const mv = C.legalMovesFor(sm, C.parseSq(f)).find(m => m.to === C.parseSq(t));
        assert.ok(mv, `${f}-${t}`);
        sm = C.applyMove(sm, mv);
    }
    assert.deepEqual(C.gameStatus(sm), { over: true, winner: 'w', reason: 'checkmate', check: true });

    // Pat, yetersiz materyal, 50 hamle ve üçlü tekrar beraberlikleri
    assert.deepEqual(C.gameStatus(C.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), { over: true, winner: null, reason: 'stalemate', check: false });
    assert.equal(C.gameStatus(C.fromFen('7k/8/8/8/8/8/3B4/4K3 w - - 0 1')).reason, 'insufficient');
    assert.equal(C.gameStatus(C.fromFen('7k/8/8/8/8/8/4R3/4K3 w - - 100 60')).reason, 'fifty');
    let rep = C.createChess();
    for (const [f, t] of [['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8'], ['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8']]) {
        rep = C.applyMove(rep, C.legalMovesFor(rep, C.parseSq(f)).find(m => m.to === C.parseSq(t)));
    }
    assert.equal(C.gameStatus(rep).reason, 'repetition');

    // Bilgisayar 1 hamlede matı bulur
    const mateIn1 = C.fromFen('6k1/5ppp/8/8/8/8/5PPP/4Q1K1 w - - 0 1');
    const aiMove = C.chooseMove(mateIn1, 'orta');
    assert.equal(C.sqName(aiMove.to), 'e8');
});
test('otobüs durağı: 160 bölüm çözülür, kurallar, sıkışma ve geri al doğru çalışır', async () => {
    const B = await import('../bus-core.js');
    const { BUS_LEVELS } = await import('../bus-levels.js');

    let totalLevels = 0;
    for (const [tier, codes] of Object.entries(BUS_LEVELS)) {
        assert.equal(codes.length, 40, `${tier} 40 bölüm olmalı`);
        for (let i = 0; i < codes.length; i++) {
            const level = B.decodeLevel(codes[i]);
            assert.equal(B.validateParity(level), true, `${tier}#${i + 1} koltuk-yolcu eşitliği`);
            const st = B.createBusState(level, i + 1);
            const path = B.solveBus(st, { limit: 22000 });
            assert.ok(path && path.length === level.buses.length, `${tier}#${i + 1} çözülemedi`);
            // Çözüm yolunu birebir oynayarak doğrula
            let cur = st;
            for (const id of path) {
                const step = B.tapBus(cur, id);
                assert.equal(step.ok, true, `${tier}#${i + 1} adım ${id}`);
                cur = step.state;
            }
            assert.equal(B.gameStatus(cur).won, true, `${tier}#${i + 1} kazanma`);
            totalLevels++;
        }
    }
    assert.equal(totalLevels, 160);

    // Önü kapalı otobüs çıkamaz
    const blockedLevel = B.decodeLevel('5,5,4|002R0,202D1|00001111');
    const blockedState = B.createBusState(blockedLevel, 1);
    const blockedTry = B.tapBus(blockedState, 0);
    assert.equal(blockedTry.ok, false);
    assert.equal(blockedTry.reason, 'blocked');

    // Yolcu yalnızca kendi rengine biner; aynı renkten iki otobüste önce gelene biner
    const colorLevel = B.decodeLevel('6,5,4|002U0,102U1,202U0|111100000000');
    let cs = B.createBusState(colorLevel, 1);
    cs = B.tapBus(cs, 0).state; // mavi (0) ilk geldi ama öndeki yolcu turuncu (1) -> binemez
    assert.equal(cs.queueIdx, 0);
    assert.equal(cs.stops[0].filled, 0);
    cs = B.tapBus(cs, 2).state; // ikinci mavi (0) geldi
    cs = B.tapBus(cs, 1).state; // turuncu (1) geldi -> 4 turuncu biner ve kalkar, ardından 4 mavi ilk maviye, 4 mavi ikinci maviye biner
    assert.equal(B.gameStatus(cs).won, true);

    // Sıkışma algılama: bütün duraklar dolu ve öndeki yolcu binemiyor
    const jamLevel = B.decodeLevel('6,5,2|002U1,102U2,202U0|000011112222');
    let js = B.createBusState(jamLevel, 1);
    js = B.tapBus(js, 0).state;
    js = B.tapBus(js, 1).state;
    const jamStatus = B.gameStatus(js);
    assert.equal(jamStatus.stuck, true);
    assert.equal(jamStatus.canRescue, true);
    assert.equal(jamStatus.over, false);
    // Ek durak ve geri alma hakkı yokken oyun kaybedilir
    const noRescue = B.cloneBusState(js);
    noRescue.extra = true;
    noRescue.undo = [];
    assert.equal(B.gameStatus(noRescue).over, true);

    // Geri al durumu tam geri getirir (binen yolcular ve otobüsler dahil), açılan gizli renkler ve yardımlar kalır
    const undoLevel = B.decodeLevel('6,5,4|002U0,022U1h|00001111');
    const u0 = B.createBusState(undoLevel, 1);
    assert.equal(B.isBusHidden(u0, u0.buses[1]), true);
    const u1 = B.tapBus(u0, 0).state;
    assert.equal(u1.queueIdx, 4);
    assert.equal(B.isBusHidden(u1, u1.buses[1]), false);
    const uBack = B.undoBus(u1).state;
    assert.equal(uBack.queueIdx, u0.queueIdx);
    assert.equal(uBack.moves, u0.moves);
    assert.deepEqual(uBack.buses.map(b => b.out), u0.buses.map(b => b.out));
    assert.deepEqual(uBack.stops, u0.stops);
    assert.equal(B.isBusHidden(uBack, uBack.buses[1]), false);
    assert.equal(uBack.helps, 1);
});
test('renk sıralama: bütün zorluklarda tüp boyu ve top sayısı uyumlu', async () => {
    const { GAMES } = await import('../games-list.js');
    const { capOf, createTubes } = await import('../game-tubes.js');
    for (const [tier, level] of Object.entries(GAMES.tubes.levels)) {
        const expected = level.spec.cap || 4;
        for (const section of [1, 6, 7, 20, 60]) {
            const tubes = await createTubes(level.spec, section, { rest: null });
            assert.ok(tubes && tubes.length > 0, `${tier}#${section} kurulamadı`);
            assert.equal(capOf(tubes), expected, `${tier}#${section} capOf`);
            assert.ok(tubes.every(t => t.length <= expected), `${tier}#${section} tüp taştı`);
        }
    }
});
test('sekme kaydırma: yön, hız, dikey kaydırma ve vazgeçme', async () => {
    const { tabSwipeDir } = await import('../swipe.js');
    assert.equal(tabSwipeDir(-60, 4, 0), 1);
    assert.equal(tabSwipeDir(60, -4, 0), -1);
    assert.equal(tabSwipeDir(-30, 2, -0.5), 1);
    assert.equal(tabSwipeDir(30, 2, 0.5), -1);
    assert.equal(tabSwipeDir(-30, 2, -0.1), 0);
    assert.equal(tabSwipeDir(-60, 60, -0.5), 0);
    assert.equal(tabSwipeDir(-60, 4, 0.5), 0);
});
test('asistan: günlük beslenme kalitesi bağlamı ve kural yönlendirmesi', async () => {
    const [{ formatTodayNutrition }, R, { systemInstruction }] = await Promise.all([
        import('../ai-context.js'), import('../ai-router.js'), import('../ai-prompt.js')
    ]);
    const groups = R.pickGroups([{ role: 'user', parts: [{ text: 'Bugün nasıl beslendim?' }] }]);
    assert.ok(groups.includes('food'));
    const rules = R.pickRules(systemInstruction, groups);
    assert.match(rules, /BESLENME KALİTESİ KURALI:/);
    assert.match(rules, /iyi \/ orta \/ zayıf/);

    const settings = { dailyCalorieGoal: 2000, proteinGoal: 110, karbGoal: 240, yagGoal: 66 };
    // 1. Yalnızca hamburger yenmiş düşük kalorili gün
    const burgerCtx = formatTodayNutrition({
        logs: [{ name: 'Hamburger', amount: 220, kcal: 550, protein: 26, karb: 44, yag: 29, type: 'Food', createdAt: new Date('2026-12-30T14:30:00') }],
        summary: { caloriesConsumed: 550, waterAmount: 500 },
        calorieSettings: settings
    });
    assert.match(burgerCtx, /550 \/ 2000 kcal \(%28 hedef\)/);
    assert.match(burgerCtx, /Bugünkü öğünler \(1 kayıt\): .*Hamburger \(220 g, 550 kcal, P:26g K:44g Y:29g\)/);

    // 2. Dengeli gün (protein ve lif dahil)
    const balancedCtx = formatTodayNutrition({
        logs: [
            { name: 'Yulaf ve yoğurt', amount: 300, kcal: 420, protein: 24, karb: 58, yag: 10, lif: 9, type: 'Food', createdAt: new Date('2026-12-30T08:30:00') },
            { name: 'Izgara tavuk ve yeşil salata', amount: 450, kcal: 720, protein: 52, karb: 78, yag: 20, fiber: 10, type: 'Food', createdAt: new Date('2026-12-30T13:00:00') },
            { name: 'Fırın somon ve mercimek', amount: 480, kcal: 710, protein: 42, karb: 59, yag: 30, lif: 9, type: 'Food', createdAt: new Date('2026-12-30T19:15:00') }
        ],
        summary: { caloriesConsumed: 1850, waterAmount: 2200 },
        calorieSettings: settings
    });
    assert.match(balancedCtx, /1850 \/ 2000 kcal \(%93 hedef\)/);
    assert.match(balancedCtx, /P:118g\/110g/);
    assert.match(balancedCtx, /Lif:28g/);
    assert.match(balancedCtx, /Bugünkü öğünler \(3 kayıt\):/);

    // 3. Hiç kayıt olmayan gün
    const emptyCtx = formatTodayNutrition({ logs: [], summary: null, calorieSettings: settings });
    assert.match(emptyCtx, /0 \/ 2000 kcal \(%0 hedef\)/);
    assert.match(emptyCtx, /Bugünkü öğünler: kayıt yok/);
});
test('finans analizi: ay değişimi, 5 satır önizleme ve özet kart parçaları', async () => {
    const FC = await import('../finance-charts.js');
    assert.deepEqual(FC.monthDelta(800, 1000), { diff: -20, text: 'Geçen aydan %20 az', tone: 'good' });
    assert.deepEqual(FC.monthDelta(1250, 1000), { diff: 25, text: 'Geçen aydan %25 fazla', tone: 'bad' });
    assert.equal(FC.monthDelta(0, 0).text, 'Geçen ay verisi yok');
    assert.deepEqual(FC.categoryChanges([{ id: 'a', name: 'Market', icon: 'x', amount: 300 }], [{ id: 'a', name: 'Market', icon: 'x', amount: 100 }, { id: 'b', name: 'Kira', icon: 'y', amount: 900 }]).map(c => [c.id, c.diff]), [['b', -900], ['a', 200]]);
    assert.deepEqual(FC.previewSlice([1, 2, 3, 4, 5, 6, 7], false), { shown: [1, 2, 3, 4, 5], total: 7, more: 2 });
    assert.deepEqual(FC.previewSlice([1, 2, 3, 4, 5, 6, 7], true), { shown: [1, 2, 3, 4, 5, 6, 7], total: 7, more: 0 });
    assert.match(FC.heroHtml({ net: 5000, income: 20000, expense: 15000, deltaText: 'Geçen aydan %10 az', deltaTone: 'good', fmt: v => `₺${v}` }), /Geçen aydan %10 az/);
    assert.match(FC.miniFlowHtml([100, 250, 400], [120, 200, 350], 30), /<svg class="fin-spark"/);
    assert.equal(FC.miniFlowHtml([0, 0], [0, 0], 30), '');
});

test('Pati Dükkânı: kayıt, geliştirme, bakım adımları ve günün akışı', async () => {
    const C = await import('../petshop-core.js');
    // Eksik ya da bozuk kayıt oyunu bozmaz; bilinmeyen alan yok sayılır
    const empty = C.shopOf(null);
    assert.deepEqual([empty.day, empty.cash, empty.up.kuvet, empty.book.golden], [1, 0, 0, 0]);
    assert.deepEqual(C.shopOf({ day: 4, cash: 130.9, up: { kuvet: 99, x: 2 }, book: { van: 3 } }), { day: 4, cash: 130, up: { kuvet: 3, minder: 0, ayakkabi: 0, mama: 0, tarak: 0, raf: 0, canta: 0, yatak: 0, makas: 0 }, rooms: { kuafor: 0, magaza: 0, veteriner: 0, pansiyon: 0, yuva: 0, bahce: 0 }, book: { ...Object.fromEntries(C.FRIENDS.map(b => [b, 0])), van: 3 }, stay: [], pups: [], album: [], homes: 0, own: [], look: { duvar: 'pati', zemin: 'mese', kose: 'saksi', isik: 'flama', onluk: 'yesil' } });
    const rich = C.shopOf({ cash: 100 }), next = C.buy(rich, 'minder');
    assert.deepEqual([next.cash, next.up.minder, rich.cash], [10, 1, 100]);
    assert.equal(C.buy(next, 'minder'), null);
    assert.equal(C.buy(C.shopOf({ cash: 9999, up: { mama: 3 } }), 'mama'), null);
    // Yalnızca o güne kadar açılan cinsler gelir, yeni cins ilk müşteridir
    for (let day = 1; day < 20; day++) { const plan = C.planDay(day, C.rng(day)); assert.ok(plan.every(p => C.GUESTS[p.breed].from <= day && p.needs.length)); }
    assert.equal(C.planDay(3, C.rng(5))[0].breed, 'van');
    // Mama: yanlış paket, az, tam ve fazla
    const meal = (pour, wrong) => { const d = new C.Day(empty, 2); d.begin({ pet: { breed: 'golden' }, needs: ['besle'], quality: 1, left: 1 }, 'besle'); if (wrong) assert.equal(d.pick('kedi'), false); d.pick('kopek'); d.care.pour = pour; return d.serve(); };
    assert.equal(meal(0.4), null);
    assert.equal(meal(C.GUESTS.golden.meal), 1);
    assert.ok(meal(1) < 0.7 && meal(C.GUESTS.golden.meal, true) < 1);
    // Yıkama dört adımda biter, çamur durulamada gider
    const w = new C.Day(empty, 2), g = { pet: { breed: 'golden', dirt: 1 }, needs: ['yika'], quality: 1, left: 1 };
    w.begin(g, 'yika'); assert.equal(w.wash(0.5), false);
    for (let i = 0; i < 4; i++) assert.ok(w.wash(1));
    assert.ok(!w.care && !g.needs.length && g.pet.dirt === 0 && w.me.x === C.STATIONS.yika.stand[0]);
    // Deneme oyuncusu ilk günleri rahat geçer, yavaş oyuncu da ilk gün 3 yıldız alır; hiç oynamayan kimseye yetişemez
    let shop = empty;
    for (let day = 1; day <= 12; day++) { const r = C.simulate(shop, day); assert.ok(!r.stuck && r.stars >= 2 && r.earned > 0, `gün ${day}`); assert.equal(r.shop.day, day + 1); shop = r.shop; for (const id in C.UPGRADES) shop = C.buy(shop, id) || shop; }
    assert.equal(C.simulate(empty, 1, { lazy: 2.2 }).stars, 3);
    const idle = new C.Day(empty, 1); while (!idle.over) idle.step();
    assert.deepEqual([idle.served, idle.lost, idle.stars, idle.earned], [0, 4, 0, 0]);
});
test('Pati Dükkânı: bölümler, kuaför, raf ve kasa', async () => {
    const C = await import('../petshop-core.js'), poor = C.shopOf({ cash: 200 }), rich = C.shopOf({ day: 6, cash: 2000 });
    // Bölümler sırayla açılır, geliştirmesi bölümle gelir
    assert.equal(C.buyRoom(poor, 'kuafor'), null);
    assert.equal(C.buyRoom(rich, 'magaza'), null);
    assert.equal(C.buy(rich, 'tarak'), null);
    const salon = C.buyRoom(rich, 'kuafor'), full = C.buyRoom(salon, 'magaza');
    assert.deepEqual([salon.cash, full.cash, C.nextRoom(full), C.shopOf(full).rooms], [1740, 1090, 'veteriner', { kuafor: 1, magaza: 1, veteriner: 0, pansiyon: 0, yuva: 0, bahce: 0 }]);
    assert.ok(C.buy(salon, 'tarak') && !C.buy(salon, 'raf') && C.buy(full, 'raf'));
    // Açılmamış bölümün işi istenmez
    for (let day = 1; day < 16; day++) { assert.ok(C.planDay(day, C.rng(day)).every(p => !p.buys && !p.needs.includes('tara'))); const plan = C.planDay(day, C.rng(day), full.rooms); assert.ok(plan.some(p => p.buys) && plan.every(p => p.buys || new Set(p.needs).size === p.needs.length)); }
    // Kuaför: tara, kes, istenen süs
    const d = new C.Day(full, 3), g = { id: 1, pet: { breed: 'van', shag: 1 }, needs: ['tara'], quality: 1, left: 1, wish: 'fular' };
    d.begin(g, 'tara'); assert.ok(d.wash(1) && d.wash(1)); assert.equal(d.care.state, 'sus');
    assert.equal(d.dress('cicek'), false); assert.ok(d.dress('fular')); d.eat(2);
    assert.ok(!d.care && g.pet.wear === 'fular' && g.pet.shag === 0 && g.quality < 1 && !g.needs.length);
    // Depodan alınan kutu rafı doldurur, fazlası konmaz; ürün alan müşteri kasada öder
    const s = new C.Day(full, 3), top = C.shelfRoom(full), { depo, raf, kasa } = C.STORE; s.plan.length = 0;
    s.stock = { mama: 0, oyuncak: top, tasma: top - 1 };
    [s.me.x, s.me.z] = [depo.x - 0.9, depo.z]; s.touch(); assert.equal(s.box, Math.min(C.CRATE, top + 1));
    [s.me.x, s.me.z] = raf.fill; s.touch(); assert.deepEqual([s.box, s.stock.mama, s.stock.tasma], [0, top, top]);
    s.plan.push({ at: 0, buys: 'tasma' }); [s.me.x, s.me.z] = [0, 5];
    for (let i = 0; i < 900 && !s.shoppers[0]?.there; i++) s.step();
    assert.equal(s.stock.tasma, top - 1); [s.me.x, s.me.z] = kasa.serve; s.touch();
    assert.ok(s.sold === 1 && s.earned >= C.GOODS.tasma.price);
    // Bekleme yerleri ve durulan noktalar eşyanın içinde kalmaz, dükkân her büyüklükte oynanabilir
    for (const shop of [rich, salon, full]) {
        const day = new C.Day(shop, 1), spots = [...day.seats.map(q => [q.x - 0.4, q.z]), ...day.open.map(n => C.STATIONS[n].stand), ...(shop.rooms.magaza ? [raf.fill, kasa.serve, ...kasa.queue, ...raf.front] : [])];
        for (const [x, z] of spots) assert.ok(z < day.bottom && day.blocks.every(b => Math.abs(x - b.x) >= b.w / 2 || Math.abs(z - b.z) >= b.d / 2), `${x} ${z}`);
        for (let seed = 1; seed < 6; seed++) { const r = C.simulate(shop, seed, { lazy: 1.3 }); assert.ok(!r.stuck && r.stars >= 2, `bölümler ${Object.values(shop.rooms)} tohum ${seed} yıldız ${r.stars}`); }
    }
});
test('Pati Dükkânı: huylar, muayene ve pansiyon', async () => {
    const C = await import('../petshop-core.js');
    let full = C.shopOf({ day: 9, cash: 9999 }); for (const id of Object.keys(C.ROOMS)) full = C.buyRoom(full, id);
    assert.equal(C.nextRoom(full), undefined);
    // Bozuk pansiyon kaydı ayıklanır, fazlası alınmaz
    const lodger = (o) => ({ breed: 'van', mood: 'sakin', who: 1, tone: 0, nights: 2, slept: 0, miss: 0, pay: 0, ...o });
    assert.deepEqual(C.shopOf({ stay: [{ breed: 'ejderha' }, { breed: 'van', mood: 'x', nights: 0 }] }).stay, [lodger({ who: 0, nights: 1 })]);
    assert.equal(C.shopOf({ stay: Array(9).fill(lodger()) }).stay.length, C.NOOKS.length);
    // Huylar üçüncü günden önce görünmez
    for (let s = 1; s < 9; s++) assert.ok(C.planDay(2, C.rng(s)).every(p => p.mood === 'sakin'));
    assert.ok(new Set(Array.from({ length: 30 }, (_, s) => C.planDay(8, C.rng(s)).map(p => p.mood)).flat()).size === Object.keys(C.MOODS).length);
    const guest = (o) => ({ id: 90, pet: { breed: 'golden' }, needs: ['bak'], quality: 1, left: 1, ache: 'kulak', mood: 'sakin', ...o });
    // Ürkek önce sevilir; ağrıyan yer bulunur, yanlış ilaç puan kırar
    const d = new C.Day(full, 2), g = guest({ mood: 'urkek' }); d.begin(g, 'bak');
    assert.equal(d.care.state, 'sev'); assert.equal(d.listen(1, 9), false); assert.ok(d.soothe(2)); assert.equal(d.care.state, 'ara');
    assert.equal(d.listen(0.2, 5), false); assert.ok(d.listen(1, 1)); assert.equal(d.cure('bandaj'), false); assert.ok(d.cure('damla'));
    assert.equal(d.apply(0, 9), false); assert.ok(d.apply(1, 2)); d.eat(3);
    assert.ok(!d.care && !g.ache && !g.needs.length && g.quality < 1);
    assert.ok(C.mealOf(guest({ mood: 'obur' })) > C.mealOf(guest()));
    // Yeni misafir odaya yerleşir ve kayda geçer; ertesi gün istek ister, sonra sahibi gelir
    const one = new C.Day(full, 4); one.plan.length = 0; const kal = guest({ needs: ['kal'], who: 3, state: 'bekle', seat: 0, x: 3, z: 0 }); one.guests.push(kal); one.me.lead = kal;
    one.board(kal, one.freeNook()); const saved = C.shopOf(JSON.parse(JSON.stringify(one.result())));
    assert.deepEqual([saved.stay.length, saved.stay[0].who, saved.stay[0].slept], [1, 3, 0]);
    saved.stay[0].nights = 2; const two = new C.Day(saved, 5);
    assert.ok(two.plan.some(p => p.wish) && !two.plan.some(p => p.pickup)); assert.equal(two.guests[0].pet.with, 'room');
    const next = two.result(); assert.deepEqual([next.stay[0].nights, next.stay[0].slept], [1, 1]);
    const three = new C.Day(C.shopOf(next), 5); assert.ok(three.plan.some(p => p.pickup));
    three.plan = [{ at: 0, pickup: true, slot: 0 }]; for (let i = 0; i < 400 && three.guests[0].state !== 'bekle'; i++) three.step();
    const back = three.guests[0]; [three.me.x, three.me.z] = C.NOOKS[0].front; three.touch(); assert.equal(three.me.lead, back);
    three.finish(back); assert.ok(three.earned >= C.NIGHT * 2 && three.result().stay.length === 0);
    // Sahibi beklemekten sıkılırsa misafir bir gece daha kalır, kaybolmaz
    const late = new C.Day(C.shopOf(next), 5); late.plan = [{ at: 0, pickup: true, slot: 0 }]; while (!late.over) late.step();
    assert.deepEqual([late.lost, late.result().stay.length, late.result().stay[0].nights], [1, 1, 1]);
    // Top oyunu üç atışta biter, hayvan topu her seferinde getirir
    const p = new C.Day(C.shopOf(next), 5), dog = p.guests[0]; dog.needs = ['oyna']; dog.pet.with = 'me'; p.me.lead = dog; p.plan.length = 0; p.begin(dog, 'oyna');
    let tosses = 0; for (let i = 0; i < 900 && p.care; i++) { if (p.toss(2, -2)) tosses++; p.step(); p.eat(C.STEP); }
    assert.deepEqual([tosses, dog.needs.length], [C.THROWS, 0]); p.settle(dog); assert.equal(dog.pet.with, 'room');
    // Durulan yerler boşta, art arda günler oynanabilir ve oda sayısı aşılmaz
    const day = new C.Day(full, 1); for (const [x, z] of [...C.NOOKS.map(n => n.front), ...day.open.map(n => C.STATIONS[n].stand), day.store.raf.fill, day.store.kasa.serve, ...day.store.kasa.queue, ...day.seats.map(q => [q.x - 0.4, q.z])]) assert.ok(z < day.bottom && day.blocks.every(b => Math.abs(x - b.x) >= b.w / 2 || Math.abs(z - b.z) >= b.d / 2), `${x} ${z}`);
    let shop = C.shopOf({ ...full, up: Object.fromEntries(Object.keys(full.up).map(u => [u, 2])) }), nights = 0; for (let i = 0; i < 10; i++) { const r = C.simulate(shop, i + 1, { lazy: 1.3 }); assert.ok(!r.stuck && r.stars >= 2, `gün ${shop.day} yıldız ${r.stars}`); shop = C.shopOf(JSON.parse(JSON.stringify(r.shop))); nights += shop.stay.length; assert.ok(shop.stay.length <= 3); }
    assert.ok(nights > 4);
});
test('Pati Dükkânı: yuva arayanlar, aile eşleştirme ve hatıra defteri', async () => {
    const C = await import('../petshop-core.js');
    let full = C.shopOf({ day: 12, cash: 19999 }); for (const id of Object.keys(C.ROOMS)) full = C.buyRoom(full, id);
    assert.equal(full.pups.length, 2);
    // Bozuk kayıt ayıklanır, defter son fotoğrafları tutar
    const pup = (o) => ({ breed: 'husky', mood: 'oyuncu', name: 'Zeytin', tone: 1, trust: 0, ...o }), photo = { breed: 'van', mood: 'sakin', name: 'Pamuk', tone: 0, who: 1, day: 3, best: 1 };
    const odd = C.shopOf({ pups: [{ breed: 'ejderha' }, null, ...Array(6).fill(pup({ trust: 99 }))], album: [{ breed: 'x' }, ...Array(40).fill(photo)], homes: 40 });
    assert.deepEqual([odd.pups.length, odd.pups[0].trust, odd.album.length, odd.homes], [C.PENS.length, C.TRUST, C.ALBUM, 40]);
    assert.deepEqual(C.shopOf(JSON.parse(JSON.stringify(odd))), odd);
    // Her istek için hangi hayvanın uyduğu bellidir
    const f = { id: 70, kind: 'kopek', mood: 'oyuncu', who: 2, state: 'bekle', left: 1, x: 1, z: 16, px: 1, pz: 16 };
    assert.deepEqual([pup({ breed: 'van' }), pup({ mood: C.WISHES.oyuncu.avoid }), pup()].map(p => C.judge(f, p)), ['tur', 'huy', 'harika']);
    for (const [id, w] of Object.entries(C.WISHES)) assert.ok(id !== w.avoid && w.kopek && w.kedi);
    const open = () => { const d = new C.Day(C.shopOf({ ...full, pups: [pup({ breed: 'van', name: 'Pamuk' }), pup({ trust: 2 })] }), 3); d.plan.length = 0; d.families.push({ ...f }); return d; };
    // Yanlış öneri geri çevrilir ama hayvan yerinde kalır; doğru eşleşme deftere girer
    const d = open(); d.meet(d.families[0]);
    assert.equal(d.offer(), 'tur'); assert.equal(d.pups.length, 2); assert.ok(d.browse(1)); assert.equal(d.offer(), 'harika'); assert.equal(d.offer(), null);
    for (let i = 0; i < 200 && d.care; i++) d.eat(C.STEP);
    assert.deepEqual([d.pups.length, d.album.length, d.album[0].name, d.album[0].best, d.families.length], [1, 1, 'Zeytin', 0, 0]);
    const next = C.shopOf(d.result()); assert.deepEqual([next.pups.length, next.album.length, next.homes], [2, 1, 1]);
    // Uygun yoksa aile kırılmadan uğurlanır
    const no = open(); no.meet(no.families[0]); no.decline(); assert.deepEqual([no.care, no.lost, no.served, no.pups.length], [null, 0, 1, 2]);
    // Sevilen hayvanın güveni artar, en çok üç olur
    const pet = open(), g = pet.pups[1]; for (let k = 0; k < 2; k++) { pet.cuddle(g); for (let i = 0; i < 400 && pet.care; i++) { pet.soothe(C.STEP); pet.eat(C.STEP); } assert.equal(pet.care, null); }
    assert.deepEqual([g.pup.trust, pet.served], [C.TRUST, 0]);
    // Bölmelerin önü boştur, art arda günler oynanır ve yuva bulan olur
    for (const [x, z] of C.PENS.map(p => p.front)) assert.ok(z < d.bottom && d.blocks.every(b => Math.abs(x - b.x) >= b.w / 2 || Math.abs(z - b.z) >= b.d / 2), `${x} ${z}`);
    let shop = C.shopOf({ ...full, up: Object.fromEntries(Object.keys(full.up).map(u => [u, 1])) }); for (let i = 0; i < 10; i++) { const r = C.simulate(shop, i + 1, { lazy: 1.3 }); assert.ok(!r.stuck && r.stars >= 2, `gün ${shop.day} yıldız ${r.stars}`); shop = C.shopOf(JSON.parse(JSON.stringify(r.shop))); assert.ok(shop.pups.length <= C.PENS.length); }
    assert.ok(shop.homes > 2, `yuva bulan ${shop.homes}`);
});
test('Pati Dükkânı: bahçe, kırkma, toynak bakımı, kümes ve çırak', async () => {
    const C = await import('../petshop-core.js');
    let full = C.shopOf({ day: 15, cash: 29999 }); for (const id of Object.keys(C.ROOMS)) full = C.buyRoom(full, id);
    full = C.shopOf({ ...full, pups: [], up: Object.fromEntries(Object.keys(full.up).map(u => [u, 1])) });
    // Çiftçi kendi kapısından gelir, bahçede bekler, işi bitince yine oradan çıkar
    const d = new C.Day(full, 4); d.plan = [{ at: 0, farm: true, breed: 'koyun', needs: ['kirk'], dirt: 0, mood: 'sakin' }, { at: 0, farm: true, breed: 'midilli', needs: ['nal'], dirt: 0, mood: 'sakin' }, { at: 0, farm: true, breed: 'koyun', needs: ['kirk'], dirt: 0, mood: 'sakin' }];
    for (let i = 0; i < 150; i++) d.step();
    assert.deepEqual([d.guests.length, d.plan.length, d.guests.map(g => g.state).join(), d.guests[0].pet.shag, d.guests[1].pet.shag], [2, 1, 'bekle,bekle', 1, 0]);
    for (const [g, steps] of [[d.guests[0], 2], [d.guests[1], 3]]) {
        const need = g.needs[0]; d.me.lead = g; d.begin(g, need); assert.equal(C.STEPS[need].length, steps);
        for (let s = 0; s < steps; s++) { assert.equal(d.wash(0.5), false); assert.ok(d.wash(1)); }
        assert.equal(d.care.state, 'poz'); d.eat(3); assert.ok(!d.care && !g.needs.length); d.finish(g);
    }
    for (let i = 0; i < 120; i++) d.step();
    assert.ok(d.guests.every(g => g.pet.breed === 'koyun' && g.id > 2) && d.result().book.koyun === 1 && d.result().book.midilli === 1);
    // Oturan tavuk gagalar, boş folluktan ve kalkan tavuğun altından yumurta alınır; sonra bir kez daha yumurtlarlar
    const k = new C.Day(full, 7); k.plan = [{ at: 9999, buys: 'mama' }]; k.gather(); const c = k.care, hen = c.nests.findIndex(n => n.hen), free = c.nests.findIndex(n => !n.hen);
    assert.equal(c.nests.reduce((n, q) => n + q.eggs, 0), k.eggs); assert.equal(c.nests.filter(n => n.hen).length, C.HENS);
    assert.equal(k.grab(hen), false); assert.ok(k.grab(free)); c.nests[hen].up = true; assert.ok(k.grab(hen));
    for (let i = 0; i < 1500 && k.care?.state === 'topla'; i++) { k.step(); c.nests.forEach((n, j) => { if (n.eggs && (!n.hen || n.up)) k.grab(j); }); }
    k.eat(3); assert.deepEqual([k.care, k.picked, k.earned, k.eggs, k.served], [null, 5, 5 * C.EGG, 0, 0]);
    for (let i = 0; i < 30 * 52; i++) k.step(); assert.equal(k.eggs, 4);
    // Çırak ödemeyi alır, rafı tamamlar
    const s = new C.Day(full, 3); s.plan = [{ at: 0, buys: 'mama' }]; s.stock = { mama: 0, oyuncak: 1, tasma: 1 }; for (let i = 0; i < 30 * 40 && !s.over; i++) s.step(); assert.ok(s.sold === 1 && !s.lost);
    // Durulan yerler boştur, art arda günler oynanır
    for (const [x, z] of [C.STATIONS.kirk.stand, C.STATIONS.nal.stand, C.COOP.stand, ...C.YARD.map(q => [q.x - 0.4, q.z]), [0, 19.3]]) assert.ok(z < d.bottom && d.blocks.every(b => Math.abs(x - b.x) >= b.w / 2 || Math.abs(z - b.z) >= b.d / 2), `${x} ${z}`);
    let shop = C.shopOf({ ...full, up: Object.fromEntries(Object.keys(full.up).map(u => [u, 2])) }); for (let i = 0; i < 10; i++) { const r = C.simulate(shop, i + 1, { lazy: 1.3 }); assert.ok(!r.stuck && r.stars >= 2, `gün ${shop.day} yıldız ${r.stars}`); shop = C.shopOf(JSON.parse(JSON.stringify(r.shop))); }
    assert.ok(shop.book.tavuk > 8 && shop.book.koyun > 6);
});
test('Pati Dükkânı: cinsler gün gün gelir, süsler denenir ve alınır', async () => {
    const C = await import('../petshop-core.js'), { BREEDS } = await import('../petshop-pets.js');
    // Her cinsin modeli vardır, aynı gün iki yeni cins gelmez ve yeni cins o gün mutlaka görünür
    assert.ok(C.FRIENDS.every(b => BREEDS[b]?.name) && Object.entries(C.GUESTS).every(([b, g]) => BREEDS[b].kind === g.kind));
    const later = Object.entries(C.GUESTS).filter(([, g]) => g.from > 1); assert.equal(new Set(later.map(([, g]) => g.from)).size, later.length);
    for (const [b, g] of later) assert.ok(C.planDay(g.from, C.rng(3)).some(p => p.breed === b) && !C.planDay(g.from - 1, C.rng(3)).some(p => p.breed === b));
    const shop = C.shopOf({ cash: 500 }), one = C.decorate(shop, 'duvar', 'cizgi');
    assert.deepEqual([one.cash, one.own, one.look.duvar, C.charm(one)], [240, ['duvar.cizgi'], 'cizgi', 1.01]);
    assert.equal(C.decorate(one, 'duvar', 'gece'), null); assert.equal(C.decorate(one, 'duvar', 'yok'), null); assert.equal(C.decorate(one, 'yok', 'pati'), null);
    // Eldekine dönmek ücretsizdir, süs kaybolmaz
    const back = C.decorate(one, 'duvar', 'pati'), again = C.decorate(back, 'duvar', 'cizgi'); assert.deepEqual([again.cash, again.own.length], [240, 1]);
    assert.deepEqual(C.shopOf(JSON.parse(JSON.stringify(one))), one);
    const odd = C.shopOf({ own: ['duvar.gece', 'duvar.gece', 'x.y', 5, 'duvar.pati'], look: { duvar: 'gece', zemin: 'seker', kose: 7 } });
    assert.deepEqual([odd.own, odd.look.duvar, odd.look.zemin, odd.look.kose], [['duvar.gece'], 'gece', 'mese', 'saksi']);
    assert.deepEqual(new C.Day(one, 1).result().own, one.own);
});
test('Kale Nöbeti: yollar, yapı yerleri ve bölümlerin dengesi', async () => {
    const C = await import('../castle-core.js'), { LEVELS } = await import('../castle-levels.js');
    for (const tier of C.TIERS) {
        const list = LEVELS[tier].split(' ').map(Number);
        assert.equal(list.length, C.PER_TIER);
        list.forEach((hard, i) => {
            const level = C.buildLevel(tier, i + 1, hard / 100), name = `${tier}#${i + 1}`;
            for (const path of level.paths) assert.ok(Math.abs(path.list.at(-1)[0]) < 0.3 && path.list.at(-1)[1] < 2.6, `${name} yolu kapıya varmıyor`);
            for (const p of level.pads) {
                assert.ok(Math.abs(p.x) < C.FIELD.x && p.z + 0.45 < C.FIELD.bottom, `${name} alanı dışarıda`);
                assert.ok(level.paths.every(path => path.list.every(([x, z]) => Math.hypot(x - p.x, z - p.z + 1.05) > 1.9)), `${name} kulesi yolun üstünde`);
            }
            level.pads.forEach((a, k) => level.pads.slice(k + 1).forEach(b => assert.ok(Math.abs(a.x - b.x) > 2.2 || Math.abs(a.z - b.z) > 2.2, `${name} alanları üst üste`)));
            assert.equal(level.waves.at(-1).some(q => q.kind === 'bey'), level.boss);
            const played = C.simulate(level, 3), idle = C.simulate(level, 3, { idle: true });
            assert.ok(played.won, `${name} geçilemedi`);
            assert.ok(!idle.won, `${name} hiçbir şey yapmadan geçildi`);
        });
    }
    // Yarım ödeme yerinde bekler, akçe eksiye düşmez
    const run = new C.Run(C.buildLevel('kolay', 1)), pad = run.pads.find(p => p.kind === 'okcu');
    run.coins = 12; run.hero.x = pad.x; run.hero.z = pad.z + 0.45;
    for (let i = 0; i < 60; i++) run.step();
    assert.deepEqual([run.coins, pad.paid, pad.level], [0, 12, 0]);
    run.coins = 10;
    for (let i = 0; i < 60; i++) run.step();
    assert.equal(pad.level, 1);
    assert.equal(run.coins + pad.paid, 2);
    assert.deepEqual([20, 17, 16, 10, 9, 1].map(C.starsFor), [3, 3, 2, 2, 1, 1]);
});

test('Kale Nöbeti: düşmanlar okçuya saldırır, uyarıdan kaçan kurtulur, akçe uzaktan toplanır', async () => {
    const C = await import('../castle-core.js'), fresh = (tier = 'orta') => { const run = new C.Run(C.buildLevel(tier, 5), 3); run.rest = 99; run.level.ponds.length = 0; return run; };
    const go = (run, sec, each) => { const seen = []; for (let i = 0; i < sec * 30; i++) { each?.(run); run.step(); seen.push(...run.events); run.events.length = 0; } return seen; };
    const meet = (kind, gap, setup) => { const run = fresh(); run.spawn(kind, 0, 0, 12); const f = run.foes[0]; f.hp = f.max = 1e6; setup?.(f); run.place(f); run.hero.x = run.hero.px = f.x; run.hero.z = run.hero.pz = f.z + gap; return run; };
    // Avcı yoldan çıkıp vurur; okçu yere düşünce yoluna döner
    const hunt = meet('hizli', 2, f => { f.hunter = true; }), seen = go(hunt, 12);
    assert.ok(seen.some(e => e.type === 'spot') && seen.some(e => e.type === 'bite'));
    go(hunt, 5, r => { r.hero.x = 9; r.hero.z = 5; r.foes.forEach(f => { f.hunter = false; }); });
    assert.ok(hunt.foes.every(f => f.mode !== 'av'));
    // Devin darbesi: duran vurulur, daireden çıkan kurtulur
    assert.ok(go(meet('dev', 1.8), 2).some(e => e.type === 'bite' && e.why === 'yer'));
    const dodge = meet('dev', 1.8), away = go(dodge, 1.2, r => r.warns.length && r.steer(0, 1));
    assert.ok(away.some(e => e.type === 'slam') && !away.some(e => e.type === 'bite'));
    // Büyücü uzaktan atar
    assert.ok(go(meet('nisanci', 4), 4).some(e => e.type === 'bite' && e.why === 'ates'));
    // Dört birim ötedeki akçe gelir, on birim ötedeki kalır
    const rich = fresh(), h = rich.hero;
    rich.drops.push({ x: h.x + 4, z: h.z, px: h.x + 4, pz: h.z, value: 1, born: -1, pull: 0 }, { x: h.x, z: h.z + 10, px: h.x, pz: h.z + 10, value: 1, born: -1, pull: 0 });
    go(rich, 1.5);
    assert.equal(rich.drops.length, 1);
    // Göletler yola ve yapılara değmez
    for (const tier of C.TIERS) for (let s = 1; s <= 10; s++) { const l = C.buildLevel(tier, s); for (const q of l.ponds) { assert.ok(l.pads.every(p => Math.hypot(p.x - q.x, p.z - q.z) > q.r + 1)); assert.ok(l.paths.every(p => p.list.every(([x, z]) => Math.hypot(x - q.x, z - q.z) > q.r + 1.4))); } }
});
test('Kale Nöbeti: 30 adımlık kurallar 60 Hz ekranda eşit aralıkla görünür, okçu yumuşak kalkıp durur', async () => {
    const C = await import('../castle-core.js'), run = new C.Run(C.buildLevel('kolay', 1)), h = run.hero, seen = [], spot = {};
    h.x = -4; h.z = 16; run.steer(1, 0);
    let stock = 0;
    for (let i = 0; i < 60; i++) { stock += 1 / 60; while (stock >= C.STEP - 1e-9) { run.step(); stock -= C.STEP; } if (i > 30) seen.push(C.between(h, stock / C.STEP, spot).x); }
    const gaps = seen.slice(1).map((x, i) => x - seen[i]);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.01, `kareler eşit değil: ${Math.min(...gaps).toFixed(3)}..${Math.max(...gaps).toFixed(3)}`);
    // Parmak kalkınca kısa mesafede durur
    const from = h.x; run.steer(0, 0);
    for (let i = 0; i < 15; i++) run.step();
    assert.ok(!h.moving && h.x - from > 0.05 && h.x - from < 0.6, `durma yolu ${(h.x - from).toFixed(2)}`);
    // Yeni doğan nesnenin önceki yeri yoktur, olduğu yerde çizilir
    assert.equal(C.between({ x: 3, z: 4 }, 0.5, {}).x, 3);
});
test('kalabalık animasyonu: hız adıma uyar, klip değişince poz atlamaz', async () => {
    const { Motion, gaitOf } = await import('../squad-models.js');
    assert.equal(gaitOf('minion', 1.3, 0.42).clip, 'run');
    assert.equal(gaitOf('warrior', 0.78, 0.8).clip, 'walk');
    assert.ok(Math.abs(gaitOf('ranger~4', 4.36, 1).rate - 1) < 0.01);
    const clips = { walk: [0, 24, 1.6, 0], run: [25, 12, 0.8, 0], bite: [83, 16, 1.067, 0] }, m = new Motion();
    for (let i = 0; i < 10; i++) m.go(clips, 'walk', 1, 1 / 60);
    const last = m.at().a, next = m.go(clips, 'bite', 1, 1 / 60).at();
    assert.ok(next.mix > 0.9 && Math.abs(next.b - last) < 0.6, 'geçişin ilk karesi eski pozdan başlamalı');
    for (let i = 0; i < 20; i++) m.go(clips, 'bite', 1, 1 / 60);
    assert.equal(m.at().mix, 0);
    // Hız değişince adım yerinden sürer
    const n = new Motion(); for (let i = 0; i < 30; i++) n.go(clips, 'walk', 1, 1 / 60);
    const a = n.at().a, b = n.go(clips, 'walk', 0.48, 1 / 60).at().a;
    assert.ok(Math.abs(b - a) < 0.3);
});
test('kalori denetimi: miktar cümleden, değer tablodan hesaplanır', async () => {
    const F = await import('../food-ref.js');
    const log = (foodName, amountText, o = {}, opt) => F.checkFoodArgs({ foodName, amountText, grams: 200, kcal: 200, source: 'tahmin', ...o }, opt);
    const kcal = (...a) => log(...a).kcal;
    // Modelin 200 kcal dediği iki bira
    assert.deepEqual([log('Bira', 'iki').grams, kcal('Bira', 'iki')], [1000, 430]);
    assert.equal(kcal('Bira', "2 tane 33'lük"), 284);
    assert.equal(kcal('2 bira', ''), 430);
    assert.equal(kcal('Efes', 'iki 50 cl'), 430);
    assert.equal(kcal('Bira', 'bir buçuk litre'), 645);
    assert.equal(kcal('Bira', 'yarım litre'), 215);
    assert.equal(kcal('Haşlanmış yumurta', 'iki'), 155);
    assert.equal(kcal('Ekmek', '2 dilim'), 159);
    assert.equal(kcal('Ekmek', 'yarım'), 331);
    assert.equal(kcal('Pirinç pilavı', '150 gram'), 248);
    assert.equal(kcal('Rakı', '2 duble'), 400);
    assert.equal(kcal('Zeytinyağı', '1 yemek kaşığı'), 124);
    assert.match(log('Bira', 'iki')._note, /1000/);
    assert.equal(log('Bira', '500 ml')._note, undefined);
    // Yalnızca tam ad tutar
    assert.equal(F.findFood('Tavuklu salata'), null);
    assert.equal(F.findFood('Birader'), null);
    assert.equal(F.findFood('Alkolsüz bira').kcal, 25);
    assert.equal(F.findFood('biraları').names[0], 'bira');
    // Tabloda olmayan: 100 g değeri ve makrolar toplamı düzeltir
    assert.equal(kcal('Hamsili pilav', 'bir tabak', { grams: 300, kcalPer100: 180 }), 540);
    assert.equal(kcal('Ev böreği', '', { protein: 20, carbs: 50, fat: 30 }), 550);
    assert.equal(kcal('Hamsili pilav', '300 gram', { grams: 150, kcal: 270 }), 540);
    // Kaynağı gerçekten kullanıcı, etiket ya da kayıtsa dokunulmaz; dayanaksız iddia geçmez
    assert.equal(kcal('Bira', 'iki', { source: 'kullanici' }, { sources: ['kullanici'] }), 200);
    assert.equal(kcal('Bira', 'iki', { source: 'kayit' }), 430);
    assert.equal(kcal('Bira', 'iki', { source: 'kayit', kcalPer100: 45 }, { sources: ['arama'] }), 450);
    assert.equal(kcal('Bira', '', { grams: 660 }, { photo: true }), 284);
    const say = (text) => [{ role: 'user', parts: [{ text }] }];
    assert.deepEqual(F.provenSources(say('iki bira içtim')), []);
    assert.deepEqual(F.provenSources(say('bar yedim 210 kalori')), ['kullanici', 'etiket']);
    assert.match(F.referenceRows('bira', 'iki')[0], /430 kcal/);
    // Tablo: makrolar kaloriyle tutarlı, ad iki kez yok (alkol hariç)
    const names = F.FOODS.flatMap(f => f.names);
    assert.equal(new Set(names).size, names.length);
    F.FOODS.forEach(f => { const m = f.protein * 4 + f.carbs * 4 + f.fat * 9; if (!/bira|sarap|raki|viski/.test(f.names[0])) assert.ok(Math.abs(m - f.kcal) <= Math.max(12, f.kcal * 0.18), `${f.names[0]} ${f.kcal} / ${m}`); });
    const { parseAndValidatePhotoCalories } = await import('../photoCaloriesCore.js');
    assert.equal(parseAndValidatePhotoCalories(JSON.stringify({ items: [{ name: 'Bira', grams: 1000, kcal: 200, protein: 2, karb: 10, yag: 0 }] })).totals.kcal, 430);
});
test('ortalama: kayıtsız gün ve bitmemiş bugün sayılmaz, bütün özetler aynı sonucu verir', async () => {
    assert.deepEqual(U.dayAverage([['2026-12-30', 2000], ['2026-12-29', 0], ['2026-12-28', 1800], ['2026-12-31', 300]], '2026-12-31'), { mean: 1900, days: 2 });
    assert.deepEqual(U.dayAverage([['2026-12-31', 300]], '2026-12-31'), { mean: 300, days: 1 });
    assert.deepEqual(U.dayAverage([]), { mean: 0, days: 0 });
    const now = at('2026-12-27'), days = [['2026-12-25', 2000], ['2026-12-26', 1800], ['2026-12-27', 300]].map(([day, caloriesConsumed]) => ({ day, caloriesConsumed, waterAmount: 1500 }));
    const { composeWeek } = await import('../weekly.js'), { composeReport } = await import('../report-core.js');
    const week = composeWeek({ days, cal: {}, water: {}, workouts: [], stretches: [], txs: [], english: { days: { '2026-12-26': 0 } }, reading: {}, body: [], pages: {} }, now, String);
    assert.match(week.rows.find(r => r.view === 'view-calories').text, /^2 günün ortalaması 1\.900 kcal \(hedef 2\.000\)$/);
    assert.equal(week.rows.some(r => r.view === 'view-english'), false);
    assert.equal(composeReport({ days }, '2026-12', String, now).sections.find(s => s.id === 'kcal').a, 1900);
});
test('asistan hesabı: işlem, gün farkı, kilo ve uyku özeti', async () => {
    const M = await import('../ai-math.js');
    assert.deepEqual(['(1250*3+400)/2', '1800*%20', '1800*20%', '2^3^2', '-2+5', '7,5 x 2', '0.1+0.2', '10-4-3', '0.125*8'].map(M.evaluate), [2075, 360, 360, 512, 3, 15, 0.3, 3, 1]);
    for (const bad of ['', '2+', 'alert(1)', '(2', '5/0', '2 3', '1.250*2']) assert.throws(() => M.evaluate(bad), undefined, bad);
    assert.equal(M.daysBetween('2026-12-31', '2027-03-01'), 60);
    assert.throws(() => M.daysBetween('2026-02-31', '2026-03-01'));
    const s = M.bodyStats([{ dateStr: '2026-12-01', weight: 63, sleepMin: 400 }, { dateStr: '2026-12-29', weight: 61, sleepMin: 480 }]);
    assert.match(s[0], /-2 kg, 28 gün, haftada ortalama -0\.5 kg/);
    assert.match(s[1], /7 sa 20 dk \(2 gece\).* 1 gece/);
});
test('öğün düzeltme ve şüpheli kayıtlar', async () => {
    const F = await import('../food-ref.js'), beer = { name: 'Bira', kcal: 200, amount: 1000, protein: 2, karb: 15, yag: 0 };
    assert.deepEqual(F.correctedLog(beer, { amountText: "2 tane 33'lük" }), { name: 'Bira', kcal: 284, protein: 3.3, karb: 23.8, yag: 0, amount: 660 });
    assert.equal(F.correctedLog(beer, { amountText: 'iki' }).kcal, 430);
    assert.equal(F.correctedLog(beer, { kcal: 300, _told: true }).kcal, 300);
    assert.equal(F.correctedLog(beer, { kcal: 300 }).kcal, 430);
    assert.deepEqual(F.correctedLog({ name: 'Hamsili pilav', kcal: 360, amount: 200, protein: 10, karb: 40, yag: 12 }, { amountText: '300 gram' }), { name: 'Hamsili pilav', protein: 15, karb: 60, yag: 18, kcal: 540, amount: 300 });
    assert.equal(F.correctedLog({ name: 'Bira', kcal: 225, amount: 500 }, { amountText: '1 litre' }).kcal, 450);
    const bad = F.suspectLogs([beer, { name: 'Bira', kcal: 430, amount: 1000 }, { name: 'Bira', kcal: 86, amount: 200 }, { name: 'Kek', kcal: 100, amount: 100, protein: 5, karb: 50, yag: 20 }, { name: 'Elma', kcal: 95, amount: 180 }]);
    assert.deepEqual(bad.map(b => [b.log.name, b.log.amount]), [['Bira', 1000], ['Bira', 200], ['Kek', 100]]);
});
test('porsiyon: düzeltmeden öğrenilir, genel ölçünün önüne geçer', async () => {
    const F = await import('../food-ref.js'), mine = [{ name: 'Bira', unit: 'tek', grams: 330 }, { name: 'Hamsili pilav', unit: 'tabak', grams: 250 }];
    const kcal = (foodName, amountText, o = {}, opt = {}) => F.checkFoodArgs({ foodName, amountText, grams: 200, kcal: 360, source: 'tahmin', ...o }, { portions: mine, ...opt }).kcal;
    assert.equal(kcal('Bira', 'iki'), 284);
    assert.equal(kcal('Efes', 'iki'), 284);
    assert.equal(kcal('Bira', 'iki 50 cl'), 430);
    assert.equal(kcal('Bira', 'bir porsiyon'), 142);
    assert.equal(kcal('Bira', '', { grams: 1000 }, { photo: true }), 430);
    assert.equal(kcal('Hamsili pilav', 'bir tabak'), 450);
    assert.equal(kcal('Bira', 'bir porsiyon', {}, { portions: [] }), 215);
    assert.equal(kcal('Ekmek', 'yarım', {}, { portions: [{ name: 'Ekmek', unit: 'dilim', grams: 40 }] }), 331);
    assert.deepEqual([F.portionFrom("2 tane 33'lük"), F.portionFrom('250 gram'), F.portionFrom('tabak 250 gram', true), F.portionFrom('iki', true)], [{ unit: 'tek', grams: 330 }, null, { unit: 'tabak', grams: 250 }, null]);
    assert.match(F.referenceRows('bira', 'iki', mine)[0], /284 kcal/);
    // Tabloda olmayan yemek güçlü modele gider, bilinen besin ve su gitmez
    for (const s of ['hamsili pilav yedim', 'iki yumurta ve bir tabak karnıyarık yedim', 'mantarlı risotto kaç kalori']) assert.equal(F.hasUnknownFood(s), true, s);
    for (const s of ['iki bira içtim', 'akşam 2 dilim ekmek ve bir yumurta yedim', '250 ml su içtim', 'bugün ne yesem', 'markete 250 lira harcadım', 'iki bira kaç kalori']) assert.equal(F.hasUnknownFood(s), false, s);
});
test('gerçek harcama: öğün ve kilo değişiminden, yetersiz kayıtta sayı vermez', async () => {
    const { estimateEnergy } = await import('../energy.js'), day = (n) => U.formatLocalDateYMD(new Date(2026, 11, 31 - n)), eat = (kcal, n = 28) => Object.fromEntries(Array.from({ length: n }, (_, i) => [day(i + 1), kcal]));
    const kilo = (perDay) => [28, 21, 14, 7, 1].map(n => ({ dateStr: day(n), weight: 60 - perDay * (28 - n) }));
    // Günde 1500 kcal ve haftada 0,5 kg kayıp: 1500 + 550
    const r = estimateEnergy(eat(1500), kilo(0.5 / 7), day(0));
    assert.deepEqual([r.ok, r.tdee, r.perWeek], [true, 2050, -0.5]);
    assert.equal(estimateEnergy(eat(2000), kilo(0), day(0)).tdee, 2000);
    // Bugünün yarım kaydı ve eksik yazılmış gün ortalamayı bozmaz
    assert.equal(estimateEnergy({ ...eat(2000), [day(0)]: 100, [day(3)]: 300 }, kilo(0), day(0)).tdee, 2000);
    assert.equal(estimateEnergy(eat(2000), kilo(0).slice(0, 3), day(0)).ok, false);
    assert.equal(estimateEnergy(eat(2000, 8), kilo(0), day(0)).ok, false);
    assert.equal(estimateEnergy({}, [], day(0)).missing.length, 3);
    assert.equal(estimateEnergy(eat(700), kilo(0), day(0)).ok, false);
});
test('fotoğraf: önce güçlü model, hakkı dolunca hızlı model', async () => {
    const P = await import('../photoCaloriesCore.js'), body = { candidates: [{ content: { parts: [{ text: JSON.stringify({ items: [{ name: 'Bira', grams: 500, kcal: 100, protein: 1, karb: 5, yag: 0 }] }) }] } }] };
    const go = async (strongStatus, strong = true) => { const seen = []; let limited = 0; const r = await P.analyzeFoodPhotoWithGemini({ base64Jpeg: 'AAAA', apiKey: 'k', retryDelays: [1, 1, 1], strong, onStrongLimit: () => limited++, fetchFn: async (url) => { const m = /models\/([^:]+)/.exec(url)[1], status = m === P.PHOTO_PRIMARY_MODEL ? strongStatus : 200; seen.push(m); return { ok: status === 200, status, json: async () => status === 200 ? body : { error: { message: 'quota' } } }; } }); return [seen.length, limited, r.totals.kcal]; };
    assert.deepEqual([await go(200), await go(429), await go(400), await go(200, false)], [[1, 0, 215], [2, 1, 215], [2, 0, 215], [1, 0, 215]]);
});

test('sakladıkların: tür, ad, arama; gizlinin içeriği hiçbir yere sızmaz', async () => {
    const S = await import('../stash-core.js');
    assert.equal(S.linkOf('bak: https://a.com/x).'), 'https://a.com/x');
    assert.equal(S.linkOf('mizirap.github.io/mizirap'), 'https://mizirap.github.io/mizirap');
    for (const t of ['1.250 TL', 'dosya.pdf', 'javascript:alert(1)', 'süt al']) assert.equal(S.linkOf(t), '');
    const secret = { id: 's', text: 'kapi 4821', secret: true }, note = { id: 'n', text: 'Kargo kodu\nAB12' }, link = { id: 'l', text: 'https://www.ornek.com/uzun/yol' }, all = [secret, note, link];
    assert.deepEqual(all.map(S.nameOf), ['Gizli kayıt', 'Kargo kodu', 'ornek.com']);
    assert.deepEqual(all.map(S.kindOf), ['secret', 'note', 'link']);
    assert.equal(S.pickStash(all, 'all', '4821').length, 0);
    assert.equal(S.pickStash(all, 'all', 'ab12')[0].id, 'n');
    assert.ok(!JSON.stringify(S.openOnly(all)).includes('4821'));
    assert.equal(S.countText(all), '1 not, 1 bağlantı, 1 gizli');
    assert.throws(() => S.buildStash({ text: '  ' }));
});
