// Asistanın ek araçları: listeleri okuma, düzeltme, silme, toplu program kurma ve ekran açma.
// Her araç: description, props (JSON şeması), required, instant (onaysız çalışır, "Geri al" çıkar),
// describe (onay kartı metni) ve run(args, ctx) -> modele dönen metin.
import { db } from "./firebase-config.js";
import { collection, doc, addDoc, deleteDoc, getDoc, getDocs, updateDoc, writeBatch, increment, serverTimestamp, Timestamp, query, where, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { foldText, formatLocalDateYMD, parseLocalDate, getLastActiveBookId, pickActiveBook, bookSummary, pickActiveMovie, movieSummary, toMillisSafe } from "./utils.js";
import { aiEnsureWorkoutLoaded, aiGetSplits, aiCreateFullProgram, aiDeleteProgram, aiActivateProgram } from "./workout.js";
import { ensureMuscleMap, exerciseNames, exerciseInCategory, exerciseCategory } from "./exercises.js";
import { normalizeTimes } from "./meds.js";
import { deleteWithUndo, offerUndo } from "./undo.js";
import { buildReminder, nextTime, repeatText, REMINDER_KINDS } from "./reminders.js";
import { AREAS, KINDS, MOVES, PRESETS, PROGRAMS, moveList, defaultItem, cleanItems, totalSeconds, minutesText, amountText, physioAdvice, scaleItems } from "./stretch-data.js";

const STR = (description) => ({ type: "STRING", description });
const NUM = (description) => ({ type: "NUMBER", description });
const LIST = (description) => ({ type: "ARRAY", items: { type: "STRING" }, description });
const ONE_OF = (values, description) => ({ type: "STRING", enum: values, description });
const DATE = STR("Tarih (YYYY-MM-DD). Boşsa bugün.");

const num = (v) => Number(v) || 0;
const round1 = (n) => Math.round(n * 10) / 10;
const carbsOf = (l) => num(l.karb ?? l.carbs);
const fatOf = (l) => num(l.yag ?? l.fat);
const textOf = (v, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const given = (v) => v !== undefined && v !== null && v !== '';
const datePart = (a) => (a.dateStr ? ` [${a.dateStr}]` : '');

// ---------- Gün hesabı ----------
function dayOf(args, ctx) {
    if (!given(args.dateStr)) return formatLocalDateYMD();
    const date = ctx.validDateStr(args.dateStr);
    if (!date) throw new Error("Geçersiz tarih.");
    if (date > formatLocalDateYMD()) throw new Error("Gelecek bir güne kayıt eklenemez.");
    return date;
}

// Bugünün kaydı sunucu saatiyle, geçmiş günün kaydı o günün saatiyle yazılır
function stampFor(date, time) {
    const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(time || '').trim());
    const isToday = date === formatLocalDateYMD();
    if (isToday && !m) return serverTimestamp();
    const d = parseLocalDate(date);
    d.setHours(m ? Number(m[1]) : 12, m ? Number(m[2]) : 0, 0, 0);
    return Timestamp.fromDate(d > new Date() ? new Date() : d);
}

const summaryOf = (ctx, date) => doc(ctx.userCol("summary"), `daily-${date}`);
const shiftDate = (date, days) => {
    const d = parseLocalDate(date);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
};

async function logsBetween(ctx, name, from, to) {
    const snap = await getDocs(query(ctx.userCol(name), where("createdAt", ">=", from), where("createdAt", "<", to), orderBy("createdAt", "desc")));
    return snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
}
const logsOfDay = (ctx, name, date) => logsBetween(ctx, name, shiftDate(date, 0), shiftDate(date, 1));

async function goalsOf(ctx) {
    const [cal, water] = await Promise.all(['calories', 'water'].map(id => getDoc(doc(ctx.userCol("settings"), id)).then(s => s.data() || {}).catch(() => ({}))));
    return {
        kcal: num(cal.dailyCalorieGoal) || 2000, protein: num(cal.proteinGoal) || null, carbs: num(cal.karbGoal) || null,
        fat: num(cal.yagGoal) || null, waterMl: num(water.dailyGoal) || 2000
    };
}

// Kaydı günün özetiyle birlikte yazar; geri alınca ikisi de eski hâline döner
async function addDayLog(ctx, { col, data, date, field, amount, label }) {
    const ref = doc(ctx.userCol(col));
    const summary = summaryOf(ctx, date);
    const batch = writeBatch(db);
    batch.set(ref, data);
    batch.set(summary, { [field]: increment(amount) }, { merge: true });
    await batch.commit();
    offerUndo(label, () => {
        const back = writeBatch(db);
        back.delete(ref);
        back.set(summary, { [field]: increment(-amount) }, { merge: true });
        ctx.quietly(back.commit());
    });
}

const removeDayLog = (ctx, { col, log, date, field, amount, label }) => deleteWithUndo([doc(ctx.userCol(col), log.id)], {
    label,
    extra: batch => batch.set(summaryOf(ctx, date), { [field]: increment(-amount) }, { merge: true }),
    undoExtra: batch => batch.set(summaryOf(ctx, date), { [field]: increment(amount) }, { merge: true })
});

// ---------- Alışveriş ----------
const titleOfItem = (item) => String(item.title || item.name || '').trim();

function splitNames(items) {
    const list = Array.isArray(items) ? items : [items];
    return list.flatMap(i => (typeof i === 'string' ? i.split(',') : [])).map(i => i.trim().slice(0, 100)).filter(Boolean);
}

async function matchShopping(ctx, names, filter = () => true) {
    const items = (await ctx.readAll("shoppingList")).filter(filter);
    const found = new Map();
    const missing = [];
    splitNames(names).forEach(name => {
        const q = foldText(name);
        const exact = items.filter(i => foldText(titleOfItem(i)) === q);
        const hits = exact.length ? exact : items.filter(i => foldText(titleOfItem(i)).includes(q));
        if (hits.length === 0 || (hits.length > 1 && !exact.length)) missing.push(name);
        else hits.forEach(i => found.set(i.id, i));
    });
    if (found.size === 0) throw new Error(`Listede tek başına eşleşen ürün yok: ${missing.join(', ')}. Listede olanlar: ${items.map(titleOfItem).slice(0, 30).join(', ') || 'boş'}.`);
    return { found: [...found.values()], note: missing.length ? ` Bulunamayan ya da belirsiz: ${missing.join(', ')}.` : '' };
}

// ---------- Kitap ve film ----------
const MEDIA_STATUS = { watchlist: 'izlenecek', watching: 'izleniyor', completed: 'bitti' };
const BOOK_STATUS = { to_read: 'okunacak', reading: 'okunuyor', finished: 'bitti' };

function removeWithSummary(ctx, { col, item, all, label, summary }) {
    const today = formatLocalDateYMD();
    const write = (batch, list) => batch.set(summaryOf(ctx, today), summary(list), { merge: true });
    return deleteWithUndo([doc(ctx.userCol(col), item.id)], {
        label,
        extra: batch => write(batch, all.filter(x => x.id !== item.id)),
        undoExtra: batch => write(batch, all)
    });
}
const summarizeBooks = (ctx) => (list) => bookSummary(pickActiveBook(list, getLastActiveBookId(ctx.uid)));
const summarizeMovies = (list) => movieSummary(pickActiveMovie(list));

// ---------- Besin ----------
let catalogPromise = null;
function loadCatalog() {
    catalogPromise = catalogPromise || fetch('assets/foods-tr.json').then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
    }).catch(err => { catalogPromise = null; throw err; });
    return catalogPromise;
}

// ---------- Hareket ----------
const EXERCISE_GROUPS = ['Göğüs', 'Sırt', 'Omuz', 'Biceps', 'Triceps', 'Karın', 'Bacak', 'Kalça'];

async function libraryName(name) {
    await ensureMuscleMap().catch(() => {});
    const q = foldText(name);
    return exerciseNames().find(n => foldText(n) === q) || name;
}

const SCREENS = {
    ana_ekran: ['view-dashboard', 'Ana ekran'], kalori: ['view-calories', 'Kalori'], besinler: ['view-foods', 'Öğün Ekle'], su: ['view-water', 'Su'],
    spor: ['view-workout', 'Spor'], programlar: ['view-my-splits', 'Programlarım'], ilerleme: ['view-progress', 'İlerleme'], hareketler: ['view-exercise-library', 'Hareket kütüphanesi'],
    finans: ['view-finance', 'Finans'], finans_analiz: ['view-finance-detail', 'Finans analizi'], alisveris: ['view-shopping', 'Alışveriş listesi'],
    ilac: ['view-meds', 'İlaç ve takviye'], kitaplar: ['view-books', 'Kitaplar'], filmler: ['view-movies', 'Film ve dizi'],
    esneme: ['view-stretch', 'Esneme ve Fizyoterapi'], hatirlaticilar: ['view-reminders', 'Hatırlatıcılar'],
    gecmis: ['view-history', 'Geçmiş'], araclar: ['view-tools', 'Araçlar'], profil: ['view-profile', 'Profil']
};
// Gün adı kısa ya da uzun yazılabilir
const DAY_KEYS = { paz: 0, pzt: 1, pazartesi: 1, sal: 2, car: 3, per: 4, cum: 5, cmt: 6, cumartesi: 6 };
const dayNumbers = (days) => (days || []).map(d => foldText(String(d)).trim()).map(d => DAY_KEYS[d] ?? DAY_KEYS[d.slice(0, 3)]).filter(d => d !== undefined);
const toMinutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

// Esneme ve fizyoterapi
const STRETCH_MOVES = { type: "ARRAY", description: "Hareketler, yapılış sırasıyla", items: { type: "OBJECT", properties: { id: STR("Hareket id'si"), amount: NUM("Tutulan harekette saniye, tekrarlıda tekrar sayısı; boşsa önerilen"), sets: NUM("Set sayısı; boşsa önerilen") }, required: ["id"] } };
function checkedMoves(moves) {
    const unknown = (moves || []).filter(m => !MOVES[m?.id]).map(m => m?.id);
    if (unknown.length) throw new Error(`Bilinmeyen hareket: ${unknown.join(', ')}. list_stretch_moves ile bak.`);
    if (!moves?.length) throw new Error("En az bir hareket gerekli.");
    return cleanItems(moves);
}
const painOf = (v) => given(v) ? Math.min(10, Math.max(0, Math.round(num(v)))) : null;
const recentStretch = (ctx) => getDocs(query(ctx.userCol("stretch_sessions"), orderBy("createdAt", "desc"), limit(150))).then(s => s.docs.map(d => d.data()));
const programSessions = async (ctx, id) => (await recentStretch(ctx)).filter(s => s.kind === 'program' && s.refId === id);

// Her mesajda modele giden kısa özet: hatırlatıcılar, esneme seansları, süren fizyoterapi
export async function bodyCareContext(ctx) {
    const [reminders, routines, sessions] = await Promise.all([ctx.readAll("reminders"), ctx.readAll("stretch_routines"), recentStretch(ctx)]);
    const active = reminders.filter(r => r.active).map(r => ({ r, next: nextTime(r) })).filter(x => x.next).slice(0, 15);
    const programs = PROGRAMS.map(p => [p, sessions.find(s => s.kind === 'program' && s.refId === p.id)]).filter(([, s]) => s);
    return [
        active.length && `Hatırlatıcılar: ${active.map(({ r, next }) => `${r.title} (${formatLocalDateYMD(next.date)} ${next.time})`).join(', ')}`,
        routines.length && `Esneme seansları: ${routines.slice(0, 15).map(r => r.name).join(', ')}`,
        sessions.length && `Son esneme: ${sessions[0].name || 'Esneme'}, ${sessions[0].dateStr || '?'}`,
        programs.length && `Fizyoterapi: ${programs.map(([p, s]) => `${p.name}[${p.id}] ${num(s.phase) + 1}. aşama, son ağrı ${s.painAfter ?? s.painBefore ?? '?'}/10 (${s.dateStr})`).join('; ')}`
    ].filter(Boolean).map(line => `${line}\n`).join('');
}
const PALETTES = { buz: 'Buz', kum: 'Kum', adacayi: 'Adaçayı', gul: 'Gül', lavanta: 'Lavanta', grafit: 'Grafit' };

// Kullanıcının hatırlanmasını istediği bilgiler (users/{uid}/ai_notes)
export const AI_NOTES = "ai_notes";
const MAX_AI_NOTES = 40;

export const extraTools = {
    // ---------- Günlük kayıt ----------
    addWaterLog: {
        description: "İçilen suyu kaydeder. Geçmiş bir gün söylendiyse dateStr gönder.",
        props: { amount: NUM("Su miktarı (ml, örn. 500)"), dateStr: DATE },
        required: ["amount"], instant: true,
        describe: a => `💧 Su: ${a.amount} ml${datePart(a)}`,
        async run(a, ctx) {
            const amount = Math.round(Number(a.amount));
            if (!(amount > 0 && amount <= 5000)) throw new Error("Su miktarı 1-5000 ml arasında olmalı.");
            const date = dayOf(a, ctx);
            const bottle = amount >= 500;
            await addDayLog(ctx, {
                col: "waterLogs", date, field: 'waterAmount', amount, label: `${amount} ml su eklendi`,
                data: { amount, type: bottle ? "Water Bottle" : "Glass of Water", icon: bottle ? "water_bottle" : "local_drink", createdAt: stampFor(date) }
            });
            return `${amount} ml su ${date} gününe eklendi.`;
        }
    },
    addCalorieLog: {
        description: "Yenen yiyeceği ve toplam besin değerlerini günlüğe ekler. Markalı/paketli ürün ya da kullanıcının kayıtlı besini olabilecekse önce search_foods ile gerçek değeri bul; yoksa ortalama değerlerle tahmin et. Her yiyecek için ayrı çağır.",
        props: {
            foodName: STR("Yiyeceğin adı (örn. Orta boy elma)"), kcal: NUM("Toplam kalori (kcal)"), grams: NUM("Ağırlık (gram)"),
            protein: NUM("Toplam protein (g)"), carbs: NUM("Toplam karbonhidrat (g)"), fat: NUM("Toplam yağ (g)"),
            dateStr: DATE, time: STR("Opsiyonel saat (SS:DD). Kullanıcı 'kahvaltıda' gibi söylediyse uygun saat.")
        },
        required: ["foodName", "kcal", "grams"], instant: true,
        describe: a => `🍎 Besin: ${a.foodName}, ${Math.round(num(a.grams)) || '?'} g (${Math.round(num(a.kcal))} kcal • P ${round1(num(a.protein))} • K ${round1(num(a.carbs))} • Y ${round1(num(a.fat))})${datePart(a)}`,
        async run(a, ctx) {
            const name = textOf(a.foodName);
            const kcal = Math.round(num(a.kcal));
            if (!name || !(kcal > 0 && kcal <= 6000)) throw new Error("Geçersiz besin adı veya kalori.");
            const date = dayOf(a, ctx);
            const macro = (v) => Math.max(0, round1(num(v)));
            await addDayLog(ctx, {
                col: "calorieLogs", date, field: 'caloriesConsumed', amount: kcal, label: `${name} eklendi`,
                data: {
                    name, kcal, protein: macro(a.protein), karb: macro(a.carbs), yag: macro(a.fat), amount: Math.round(num(a.grams)) || 100,
                    createdAt: stampFor(date, a.time), type: "Food", dateStr: date
                }
            });
            return `${name} (${kcal} kcal) ${date} gününe eklendi.`;
        }
    },
    get_day_details: {
        description: "Bir günün bütün kayıtlarını okur: öğünler (makrolarıyla), su, hedefler, antrenman ve harcamalar. 'Bugün ne yedim', 'dün nasıldı', 'kaç protein kaldı' gibi sorularda ve kayıt silmeden önce kullan.",
        props: { dateStr: DATE },
        async run(a, ctx) {
            const date = dayOf(a, ctx);
            const sameDay = (name) => getDocs(query(ctx.userCol(name), where("dateStr", "==", date))).then(s => s.docs.map(d => d.data())).catch(() => []);
            const [foods, water, goals, workouts, txs, stretch] = await Promise.all([
                logsOfDay(ctx, "calorieLogs", date), logsOfDay(ctx, "waterLogs", date), goalsOf(ctx), sameDay("workout_logs"), sameDay("finance_transactions"), sameDay("stretch_sessions")
            ]);
            const total = (f) => round1(foods.reduce((n, l) => n + num(f(l)), 0));
            const timeOf = (l) => new Date(toMillisSafe(l.createdAt)).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
            return JSON.stringify({
                date, goals,
                totals: { kcal: total(l => l.kcal), protein: total(l => l.protein), carbs: total(carbsOf), fat: total(fatOf), waterMl: water.reduce((n, l) => n + num(l.amount), 0) },
                meals: foods.map(l => `${timeOf(l)} ${l.name || 'Öğün'}: ${num(l.kcal)} kcal, P${num(l.protein)} K${carbsOf(l)} Y${fatOf(l)}`),
                workouts: workouts.filter(w => w.status === 'completed').length,
                stretch: stretch.map(s => `${s.name || 'Esneme'} ${Math.round(num(s.durationSeconds) / 60)} dk`),
                transactions: txs.map(t => `${t.title || 'İşlem'} ${t.type === 'income' ? '+' : '-'}${ctx.money(t.amount)}`)
            });
        }
    },
    get_nutrition_trend: {
        description: "Son günlerin günlük kalori, makro ve su toplamlarını ve ortalamalarını okur. Beslenme eğilimi veya ortalama sorularında kullan.",
        props: { days: NUM("Kaç gün (2-60, varsayılan 14)") },
        async run(a, ctx) {
            const days = Math.min(60, Math.max(2, Math.round(num(a.days)) || 14));
            const today = formatLocalDateYMD();
            const from = shiftDate(today, 1 - days);
            const to = shiftDate(today, 1);
            const [foods, water, goals] = await Promise.all([logsBetween(ctx, "calorieLogs", from, to), logsBetween(ctx, "waterLogs", from, to), goalsOf(ctx)]);
            const byDay = new Map();
            const at = (log) => {
                const key = formatLocalDateYMD(new Date(toMillisSafe(log.createdAt)));
                if (!byDay.has(key)) byDay.set(key, { kcal: 0, protein: 0, carbs: 0, fat: 0, waterMl: 0 });
                return byDay.get(key);
            };
            foods.forEach(l => { const d = at(l); d.kcal += num(l.kcal); d.protein += num(l.protein); d.carbs += carbsOf(l); d.fat += fatOf(l); });
            water.forEach(l => { at(l).waterMl += num(l.amount); });
            const rows = [...byDay.entries()].sort((x, y) => x[0].localeCompare(y[0]));
            const avg = (key) => {
                const list = rows.map(r => r[1][key]).filter(v => v > 0);
                return list.length ? Math.round(list.reduce((n, v) => n + v, 0) / list.length) : 0;
            };
            return JSON.stringify({
                period: `${formatLocalDateYMD(from)} .. ${today}`, goals, note: "Ortalamalar yalnızca kayıt girilen günlerden",
                averages: { kcal: avg('kcal'), protein: avg('protein'), carbs: avg('carbs'), fat: avg('fat'), waterMl: avg('waterMl') },
                days: rows.map(([d, v]) => `${d}: ${Math.round(v.kcal)} kcal, P${Math.round(v.protein)} K${Math.round(v.carbs)} Y${Math.round(v.fat)}, ${v.waterMl} ml`)
            });
        }
    },
    search_foods: {
        description: "Kullanıcının kayıtlı besinlerinde ve hazır Türk market ürünlerinde arar; 100 g/ml başına değerleri döndürür.",
        props: { queryText: STR("Aranacak ad (örn. 'yulaf', 'İçim yoğurt')") },
        required: ["queryText"],
        async run(a, ctx) {
            const words = foldText(textOf(a.queryText)).split(/\s+/).filter(Boolean);
            if (!words.length) throw new Error("Aranacak besin adı gerekli.");
            const hit = (name) => { const n = foldText(String(name || '')); return words.every(w => n.includes(w) || (w.length > 4 && n.includes(w.slice(0, -1)))); };   // yoğurt / yoğurdu
            const [own, catalog] = await Promise.all([ctx.readAll("foodLibrary"), loadCatalog().catch(() => [])]);
            const line = (name, kcal, p, c, f, tag) => `${name}: ${num(kcal)} kcal, P${num(p)} K${num(c)} Y${num(f)}${tag}`;
            const rows = [
                ...own.filter(f => hit(f.name)).map(f => line(f.name, f.kcal, f.protein, carbsOf(f), fatOf(f), ' (kayıtlı besin)')),
                ...catalog.filter(f => hit(`${f.brand || ''} ${f.productName}`)).map(f => line(`${f.productName}${f.state ? ` (${f.state})` : ''}`, f.caloriesPer100, f.proteinPer100, f.carbsPer100, f.fatPer100, f.status === 'verified' ? '' : ' (~ yaklaşık)'))
            ].slice(0, 15);
            return rows.length ? `100 g/ml değerleri: ${rows.join(' ; ')}` : "Eşleşen besin yok; ortalama değerlerle tahmin et.";
        }
    },
    delete_calorie_log: {
        description: "Günlükten bir öğünü siler (örn. 'elmayı yanlış ekledim, sil').",
        props: { foodName: STR("Silinecek öğünün adı"), dateStr: DATE },
        required: ["foodName"],
        describe: a => `🗑️ Öğün Sil: ${a.foodName}${datePart(a)}`,
        async run(a, ctx) {
            const date = dayOf(a, ctx);
            const log = ctx.findByName(await logsOfDay(ctx, "calorieLogs", date), a.foodName, 'öğün');
            await removeDayLog(ctx, { col: "calorieLogs", log, date, field: 'caloriesConsumed', amount: num(log.kcal), label: 'Öğün silindi' });
            return `'${log.name}' (${num(log.kcal)} kcal) ${date} gününden silindi.`;
        }
    },
    delete_water_log: {
        description: "O günün su kayıtlarından birini siler. Miktar verilmezse en son kayıt silinir.",
        props: { amount: NUM("Silinecek kaydın miktarı (ml)"), dateStr: DATE },
        describe: a => `🗑️ Su Kaydı Sil: ${a.amount ? `${a.amount} ml` : 'son kayıt'}${datePart(a)}`,
        async run(a, ctx) {
            const date = dayOf(a, ctx);
            const logs = await logsOfDay(ctx, "waterLogs", date);
            const log = num(a.amount) > 0 ? logs.find(l => num(l.amount) === num(a.amount)) : logs[0];
            if (!log) throw new Error(`Eşleşen su kaydı yok. O günün kayıtları: ${logs.map(l => `${num(l.amount)} ml`).join(', ') || 'boş'}.`);
            await removeDayLog(ctx, { col: "waterLogs", log, date, field: 'waterAmount', amount: num(log.amount), label: 'Su kaydı silindi' });
            return `${num(log.amount)} ml su kaydı silindi.`;
        }
    },

    // ---------- Alışveriş ----------
    addShoppingItems: {
        description: "Alışveriş listesine ürün ekler. Her ürünü items dizisinde AYRI eleman olarak gönder.",
        props: { items: LIST("Ürün adları (örn. ['Süt', 'Ekmek'])") },
        required: ["items"], instant: true,
        describe: a => `🛒 Alışveriş: ${splitNames(a.items).join(', ')}`,
        async run(a, ctx) {
            const names = [...new Set(splitNames(a.items))].slice(0, 50);
            if (!names.length) throw new Error("Eklenecek ürün bulunamadı.");
            const waiting = new Set((await ctx.readAll("shoppingList")).filter(i => !i.done).map(i => foldText(titleOfItem(i))));
            const fresh = names.filter(n => !waiting.has(foldText(n)));
            if (!fresh.length) return "Bu ürünler zaten listede.";
            const refs = fresh.map(() => doc(ctx.userCol("shoppingList")));
            const batch = writeBatch(db);
            refs.forEach((ref, i) => batch.set(ref, { title: fresh[i], done: false, createdAt: serverTimestamp() }));
            await batch.commit();
            offerUndo(fresh.length === 1 ? `${fresh[0]} eklendi` : `${fresh.length} ürün eklendi`, () => {
                const back = writeBatch(db);
                refs.forEach(ref => back.delete(ref));
                ctx.quietly(back.commit());
            });
            return `Eklendi: ${fresh.join(', ')}.${fresh.length < names.length ? ' Kalanlar zaten listedeydi.' : ''}`;
        }
    },
    list_shopping_items: {
        description: "Alışveriş listesindeki alınacak ve alınmış ürünleri okur.",
        async run(a, ctx) {
            const items = await ctx.readAll("shoppingList");
            const names = (done) => items.filter(i => Boolean(i.done) === done).map(titleOfItem).filter(Boolean);
            return JSON.stringify({ alinacak: names(false), alinmis: names(true) });
        }
    },
    check_shopping_items: {
        description: "Alışveriş listesindeki ürünleri alındı (done=true) ya da alınmadı (done=false) olarak işaretler. 'Sütü aldım' dendiğinde kullan.",
        props: { items: LIST("Ürün adları"), done: { type: "BOOLEAN", description: "Alındıysa true" } },
        required: ["items", "done"], instant: true,
        describe: a => `🛒 ${a.done === false ? 'Alınmadı' : 'Alındı'}: ${splitNames(a.items).join(', ')}`,
        async run(a, ctx) {
            const done = a.done !== false;
            const { found, note } = await matchShopping(ctx, a.items, i => Boolean(i.done) !== done);
            const write = (value) => {
                const batch = writeBatch(db);
                found.forEach(i => batch.update(doc(ctx.userCol("shoppingList"), i.id), { done: value }));
                return batch.commit();
            };
            await write(done);
            offerUndo(`${found.length} ürün işaretlendi`, () => ctx.quietly(write(!done)));
            return `${done ? 'Alındı' : 'Alınmadı'}: ${found.map(titleOfItem).join(', ')}.${note}`;
        }
    },
    remove_shopping_items: {
        description: "Alışveriş listesinden ürün siler. onlyDone=true ise alınmış ürünlerin hepsini temizler.",
        props: { items: LIST("Silinecek ürün adları"), onlyDone: { type: "BOOLEAN", description: "Alınmışların hepsini temizle" } },
        describe: a => `🗑️ Listeden Sil: ${a.onlyDone ? 'alınmış ürünlerin hepsi' : splitNames(a.items).join(', ')}`,
        async run(a, ctx) {
            const { found, note } = a.onlyDone
                ? { found: (await ctx.readAll("shoppingList")).filter(i => i.done), note: '' }
                : await matchShopping(ctx, a.items || []);
            if (!found.length) return "Temizlenecek alınmış ürün yok.";
            await deleteWithUndo(found.map(i => doc(ctx.userCol("shoppingList"), i.id)), { label: `${found.length} ürün silindi` });
            return `Silindi: ${found.map(titleOfItem).join(', ')}.${note}`;
        }
    },

    // ---------- Finans ----------
    update_finance_transaction: {
        description: "Var olan bir gelir/gider işlemini düzeltir (tutar, başlık, tarih, harcama türü, ödeme yöntemi, not). Yalnızca değişecek 'new...' alanlarını gönder.",
        props: {
            title: STR("Düzeltilecek işlemin şu anki başlığı"), amount: NUM("Şu anki tutar (ayırt etmek için)"), dateStr: STR("Şu anki tarih YYYY-MM-DD (ayırt etmek için)"),
            newAmount: NUM("Yeni tutar"), newTitle: STR("Yeni başlık"), newDateStr: STR("Yeni tarih YYYY-MM-DD"),
            newCategoryName: STR("Yeni harcama türünün adı"), newPaymentMethodName: STR("Yeni ödeme yönteminin adı"), newNote: STR("Yeni not")
        },
        required: ["title"],
        describe: (a, ctx) => `✏️ İşlem Düzelt: ${a.title} → ${[
            given(a.newAmount) && ctx.money(a.newAmount), a.newTitle, a.newDateStr, a.newCategoryName, a.newPaymentMethodName, given(a.newNote) && `not: ${a.newNote}`
        ].filter(Boolean).join(', ')}`,
        async run(a, ctx) {
            const tx = await ctx.findTransaction(a);
            const next = {};
            if (given(a.newAmount)) {
                if (!(Number(a.newAmount) > 0)) throw new Error("Yeni tutar sıfırdan büyük olmalı.");
                next.amount = Number(a.newAmount);
            }
            if (textOf(a.newTitle)) next.title = textOf(a.newTitle);
            if (given(a.newDateStr)) {
                next.dateStr = ctx.validDateStr(a.newDateStr);
                if (!next.dateStr) throw new Error("Yeni tarih geçersiz.");
            }
            if (tx.type !== 'income' && given(a.newCategoryName)) next.categoryId = ctx.findByName(await ctx.readAll("finance_categories"), a.newCategoryName, 'harcama türü').id;
            if (tx.type !== 'income' && given(a.newPaymentMethodName)) next.paymentMethodId = ctx.findByName(await ctx.readAll("finance_payment_methods"), a.newPaymentMethodName, 'ödeme yöntemi').id;
            if (given(a.newNote)) next.note = textOf(a.newNote, 200);
            if (!Object.keys(next).length) throw new Error("Değişecek alan belirtilmedi.");
            const ref = doc(ctx.userCol("finance_transactions"), tx.id);
            const old = Object.fromEntries(Object.keys(next).map(k => [k, tx[k] ?? (k === 'note' ? '' : null)]));
            const write = async (data) => {
                await updateDoc(ref, { ...data, updatedAt: serverTimestamp() });
                await ctx.refreshBalance();
            };
            await write(next);
            offerUndo('İşlem düzeltildi', () => ctx.quietly(write(old)));
            const now = { ...tx, ...next };
            return `İşlem güncellendi: ${now.title} (${ctx.money(now.amount)}, ${now.dateStr}).`;
        }
    },

    // ---------- Kitap, film ve dizi ----------
    list_books: {
        description: "Bütün kitapları durum ve sayfa bilgisiyle listeler.",
        async run(a, ctx) {
            const books = await ctx.readAll("books");
            return books.length ? books.map(b => `${b.title}${b.author ? ` - ${b.author}` : ''}: ${BOOK_STATUS[b.status] || 'okunacak'}, ${num(b.readPages)}/${num(b.totalPages) || '?'}`).join(' ; ') : "Kayıtlı kitap yok.";
        }
    },
    update_book: {
        description: "Kitabın adını, yazarını, toplam sayfasını ya da durumunu değiştirir. Kaldığı sayfa için update_book_progress kullan.",
        props: { title: STR("Kitabın şu anki adı"), newTitle: STR("Yeni ad"), author: STR("Yazar"), totalPages: NUM("Toplam sayfa"), status: ONE_OF(Object.keys(BOOK_STATUS), "to_read, reading ya da finished") },
        required: ["title"],
        describe: a => `📚 Kitap Düzelt: ${a.title} → ${[a.newTitle, a.author, a.totalPages && `${a.totalPages} sayfa`, BOOK_STATUS[a.status]].filter(Boolean).join(', ')}`,
        async run(a, ctx) {
            const books = await ctx.readAll("books");
            const book = ctx.findByName(books, a.title, 'kitap', 'title');
            const next = {};
            if (textOf(a.newTitle)) next.title = textOf(a.newTitle);
            if (textOf(a.author)) next.author = textOf(a.author);
            const pages = Math.round(num(a.totalPages));
            if (pages > 0 && pages <= 10000) next.totalPages = pages;
            if (BOOK_STATUS[a.status]) next.status = a.status;
            if (!Object.keys(next).length) throw new Error("Değişecek geçerli alan belirtilmedi.");
            const total = next.totalPages || num(book.totalPages);
            if (total > 0) next.readPages = (next.status || book.status) === 'finished' ? total : Math.min(num(book.readPages), total);
            const batch = writeBatch(db);
            batch.update(doc(ctx.userCol("books"), book.id), { ...next, updatedAt: serverTimestamp() });
            batch.set(summaryOf(ctx, formatLocalDateYMD()), summarizeBooks(ctx)(books.map(b => b.id === book.id ? { ...b, ...next, updatedAt: new Date() } : b)), { merge: true });
            await batch.commit();
            return `'${next.title || book.title}' güncellendi.`;
        }
    },
    delete_book: {
        description: "Kitap listesinden bir kitabı siler.",
        props: { title: STR("Kitabın adı") }, required: ["title"],
        describe: a => `🗑️ Kitap Sil: ${a.title}`,
        async run(a, ctx) {
            const all = await ctx.readAll("books");
            const item = ctx.findByName(all, a.title, 'kitap', 'title');
            await removeWithSummary(ctx, { col: "books", item, all, label: 'Kitap silindi', summary: summarizeBooks(ctx) });
            return `'${item.title}' silindi.`;
        }
    },
    list_media: {
        description: "Film ve dizileri durum, sezon ve bölüm bilgisiyle listeler. 'Ne izlesem', 'hangi bölümde kaldım' sorularında kullan.",
        props: { status: ONE_OF(Object.keys(MEDIA_STATUS), "Opsiyonel durum süzgeci") },
        async run(a, ctx) {
            const list = (await ctx.readAll("movies")).filter(m => !MEDIA_STATUS[a.status] || m.status === a.status);
            return list.length ? list.map(m => `${m.title} (${m.type === 'movie' ? 'film' : `dizi, S${num(m.season) || 1} B${num(m.episode) || 1}`}): ${MEDIA_STATUS[m.status] || 'izleniyor'}`).join(' ; ') : "Kayıtlı içerik yok.";
        }
    },
    delete_media: {
        description: "Listeden bir film ya da diziyi siler.",
        props: { title: STR("İçeriğin adı") }, required: ["title"],
        describe: a => `🗑️ Film/Dizi Sil: ${a.title}`,
        async run(a, ctx) {
            const all = await ctx.readAll("movies");
            const item = ctx.findByName(all, a.title, 'film/dizi', 'title');
            await removeWithSummary(ctx, { col: "movies", item, all, label: 'İçerik silindi', summary: summarizeMovies });
            return `'${item.title}' silindi.`;
        }
    },

    // ---------- Antrenman ----------
    get_workout_history: {
        description: "Son antrenmanları set, kilo ve tekrarlarıyla, ayrıca hareket rekorlarını okur. 'Bench press'te ilerledim mi', 'en son ne çalıştım', 'bugün kaç kilo kaldırayım' sorularında kullan.",
        props: { exerciseName: STR("Opsiyonel: yalnızca bu hareket"), maxResults: NUM("Kaç antrenman (varsayılan 8, en fazla 20)") },
        async run(a, ctx) {
            await aiEnsureWorkoutLoaded();
            const q = foldText(textOf(a.exerciseName));
            const max = Math.min(20, Math.max(1, Math.round(num(a.maxResults)) || 8));
            const [snap, index] = await Promise.all([
                getDocs(query(ctx.userCol("workout_logs"), orderBy("dateStr", "desc"), limit(60))),
                getDoc(doc(ctx.userCol("summary"), "exerciseProgressIndex")).catch(() => null)
            ]);
            const splits = aiGetSplits();
            const sessions = snap.docs.map(d => d.data()).filter(w => w.status === 'completed').map(w => {
                const day = splits.find(s => s.id === w.splitId)?.days?.find(d => d.id === w.dayId);
                const exercises = Object.entries(w.exercises || {}).map(([id, ex]) => {
                    const name = ex?.name || day?.exercises?.find(e => e.id === id)?.name || '';
                    const sets = (Array.isArray(ex?.sets) ? ex.sets : []).slice(0, Number.isInteger(ex?.completedCount) ? ex.completedCount : undefined);
                    return { name, line: `${name}: ${sets.map(s => `${num(s.weight ?? s.kg)}kgx${num(s.reps)}`).join(', ')}`, done: sets.length > 0 };
                }).filter(ex => ex.name && ex.done && (!q || foldText(ex.name).includes(q)));
                return { date: w.dateStr, day: day?.name || w.dayName || 'Antrenman', minutes: Math.round(num(w.durationSeconds) / 60), exercises: exercises.map(ex => ex.line) };
            }).filter(s => !q || s.exercises.length).slice(0, max);
            const records = (index?.data()?.exercises || []).filter(ex => ex.personalRecord && (!q || foldText(ex.exerciseName || '').includes(q)))
                .slice(0, 25).map(ex => `${ex.exerciseName}: ${num(ex.personalRecord.weight)}kgx${num(ex.personalRecord.reps)}`);
            return JSON.stringify({ sessions, records });
        }
    },
    list_exercises: {
        description: "Uygulamanın hareket kütüphanesindeki adları listeler. Program kurmadan ya da hareket eklemeden önce çağır ve adları AYNEN kullan; böylece görsel ve kas bilgisi eşleşir.",
        props: { categories: { type: "ARRAY", items: ONE_OF(EXERCISE_GROUPS, "Kas grubu"), description: "Kas grupları (boşsa hepsi)" }, queryText: STR("Opsiyonel arama") },
        async run(a) {
            await ensureMuscleMap();
            const q = foldText(textOf(a.queryText));
            const groups = (Array.isArray(a.categories) ? a.categories : []).filter(c => EXERCISE_GROUPS.includes(c));
            const names = exerciseNames().filter(n => !q || foldText(n).includes(q));
            const out = {};
            (groups.length ? groups : EXERCISE_GROUPS).forEach(g => {
                const own = names.filter(n => exerciseInCategory(n, g));
                // Ana kası bu grupta olanlar önce gelir
                out[g] = own.sort((x, y) => Number(exerciseCategory(y) === g) - Number(exerciseCategory(x) === g)).slice(0, groups.length ? 40 : 15);
            });
            return JSON.stringify(out);
        }
    },
    create_full_program: {
        description: "Günleri ve hareketleriyle birlikte bütün bir antrenman programını TEK seferde oluşturur. Yeni program isteklerinde hep bunu kullan.",
        props: {
            name: STR("Program adı"), note: STR("Kısa açıklama"),
            days: {
                type: "ARRAY", description: "Program günleri (en fazla 7)",
                items: {
                    type: "OBJECT", required: ["name", "exercises"],
                    properties: {
                        name: STR("Gün adı (örn. İtme)"),
                        exercises: { type: "ARRAY", items: { type: "OBJECT", required: ["name", "sets"], properties: { name: STR("Kütüphanedeki hareket adı"), sets: NUM("Set sayısı") } } }
                    }
                }
            }
        },
        required: ["name", "days"],
        describe: a => `🏋️ Yeni Program: ${a.name}\n${(Array.isArray(a.days) ? a.days : []).map(d => `• ${d?.name || 'Gün'}: ${(d?.exercises || []).map(e => `${e?.name} ${num(e?.sets) || 3}x`).join(', ')}`).join('\n')}`,
        async run(a) {
            const days = (Array.isArray(a.days) ? a.days : []).slice(0, 7);
            if (!days.length) throw new Error("En az bir gün gerekli.");
            const clean = await Promise.all(days.map(async (d, i) => ({
                name: textOf(d?.name, 40) || `Gün ${i + 1}`,
                exercises: await Promise.all((Array.isArray(d?.exercises) ? d.exercises : []).filter(e => textOf(e?.name)).slice(0, 15)
                    .map(async e => ({ name: await libraryName(textOf(e.name, 80)), sets: e.sets })))
            })));
            await aiEnsureWorkoutLoaded();
            const split = await aiCreateFullProgram(textOf(a.name, 60), textOf(a.note, 200), clean);
            return `'${split.name}' oluşturuldu: ${split.days.map(d => `${d.name} (${d.exercises.length} hareket)`).join(', ')}.`;
        }
    },
    activate_program: {
        description: "Kayıtlı bir antrenman programını aktif yapar.",
        props: { program_name: STR("Program adı") }, required: ["program_name"],
        describe: a => `🏋️ Aktif Program: ${a.program_name}`,
        async run(a, ctx) {
            await aiEnsureWorkoutLoaded();
            const split = ctx.findByName(aiGetSplits(), a.program_name, 'program');
            await aiActivateProgram(split.id);
            return `'${split.name}' aktif program oldu.`;
        }
    },
    delete_program: {
        description: "Bir antrenman programını bütünüyle siler.",
        props: { program_name: STR("Program adı") }, required: ["program_name"],
        describe: a => `🗑️ Program Sil: ${a.program_name}`,
        async run(a, ctx) {
            await aiEnsureWorkoutLoaded();
            const split = ctx.findByName(aiGetSplits(), a.program_name, 'program');
            await aiDeleteProgram(split.id);
            return `'${split.name}' silindi.`;
        }
    },

    // ---------- İlaç ----------
    update_med_item: {
        description: "Kayıtlı ilaç/takviyenin saatini, alım zamanını, notunu, stok sayısını değiştirir; kullanımı durdurur ya da yeniden başlatır (active).",
        props: { name: STR("Ürün adı"), times: LIST("Yeni saatler (SS:DD)"), timing: STR("Örn. 'Tok karnına', 'Yatmadan önce'"), stockCount: NUM("Eldeki stok (toplam)"), note: STR("Not"), active: { type: "BOOLEAN", description: "Kullanımda mı" } },
        required: ["name"],
        describe: a => `💊 İlaç/Takviye Düzelt: ${a.name} → ${[Array.isArray(a.times) && a.times.join(', '), a.timing, given(a.stockCount) && `stok ${a.stockCount}`, a.note, given(a.active) && (a.active ? 'kullanımda' : 'durduruldu')].filter(Boolean).join(', ')}`,
        async run(a, ctx) {
            const med = ctx.findByName(await ctx.readAll("meds_items"), a.name, 'ilaç/takviye');
            const next = {};
            if (Array.isArray(a.times) && a.times.length) {
                next.times = normalizeTimes(a.times.filter(Boolean));
                if (!next.times) throw new Error("Saatler SS:DD biçiminde olmalı (örn. 09:00).");
            }
            if (textOf(a.timing)) next.timing = textOf(a.timing, 40);
            if (given(a.stockCount) && Number(a.stockCount) >= 0) next.stockCount = Math.round(Number(a.stockCount));
            if (given(a.note)) next.note = textOf(a.note, 200);
            if (typeof a.active === 'boolean') next.active = a.active;
            if (!Object.keys(next).length) throw new Error("Değişecek alan belirtilmedi.");
            await updateDoc(doc(ctx.userCol("meds_items"), med.id), { ...next, updatedAt: serverTimestamp() });
            return `'${med.name}' güncellendi.`;
        }
    },
    list_med_symptoms: {
        description: "Belirti günlüğünü okur (tarih, saat, şiddet, not).",
        props: { days: NUM("Son kaç gün (varsayılan 14, en fazla 90)") },
        async run(a, ctx) {
            const days = Math.min(90, Math.max(1, Math.round(num(a.days)) || 14));
            const from = formatLocalDateYMD(shiftDate(formatLocalDateYMD(), 1 - days));
            const rows = (await getDocs(query(collection(db, "users", ctx.uid, "meds_symptoms"), where("dateStr", ">=", from)))).docs.map(d => d.data())
                .sort((x, y) => `${y.dateStr} ${y.timeStr}`.localeCompare(`${x.dateStr} ${x.timeStr}`)).slice(0, 40);
            return rows.length ? rows.map(s => `${s.dateStr} ${s.timeStr || ''} ${s.name} (${num(s.severity)}/5)${s.note ? `: ${s.note}` : ''}`).join(' ; ') : `Son ${days} günde belirti kaydı yok.`;
        }
    },

    // ---------- Hafıza ----------
    remember_note: {
        description: "Kullanıcının kendisi hakkında söylediği KALICI bilgi ya da tercihi hatırlamak üzere kaydeder (alerji, beslenme biçimi, sakatlık, sevmediği yiyecek, antrenman günleri, hedef, hitap ve yanıt tercihi). Geçici durumları, günlük kayıtları ve şifre/kart gibi gizli bilgileri kaydetme.",
        props: { note: STR("Tek cümlelik, tek başına anlaşılır bilgi (örn. 'Laktozsuz besleniyor')"), replaces: STR("Bu bilgi HATIRLANANLAR'daki bir notun yerine geçiyorsa o notun metni") },
        required: ["note"], instant: true,
        describe: a => `🧠 Hatırla: ${a.note}${a.replaces ? ` (eskisi: ${a.replaces})` : ''}`,
        async run(a, ctx) {
            const text = textOf(a.note, 200);
            if (!text) throw new Error("Hatırlanacak bilgi boş.");
            const notes = await ctx.readAll(AI_NOTES);
            if (notes.some(n => foldText(n.text || '') === foldText(text))) return "Bu zaten hatırlananlar arasında.";
            const old = textOf(a.replaces) ? ctx.findByName(notes, a.replaces, 'not', 'text') : null;
            if (!old && notes.length >= MAX_AI_NOTES) throw new Error(`En fazla ${MAX_AI_NOTES} bilgi hatırlanabilir. Önce birini unutmamı iste.`);
            const ref = old ? doc(ctx.userCol(AI_NOTES), old.id) : doc(ctx.userCol(AI_NOTES));
            const before = old && { text: old.text, createdAt: old.createdAt || null };
            const batch = writeBatch(db);
            batch.set(ref, { text, createdAt: serverTimestamp() });
            await batch.commit();
            offerUndo('Hatırlanacak', () => {
                const back = writeBatch(db);
                if (before) back.set(ref, before); else back.delete(ref);
                ctx.quietly(back.commit());
                ctx.contextChanged();
            });
            return `Hatırlanacak: ${text}`;
        }
    },
    forget_note: {
        description: "Hatırlanan bir bilgiyi siler. 'Artık laktozsuz beslenmiyorum', 'bunu unut' dendiğinde kullan.",
        props: { note: STR("HATIRLANANLAR'daki notun metni") }, required: ["note"],
        describe: a => `🗑️ Unut: ${a.note}`,
        async run(a, ctx) {
            const note = ctx.findByName(await ctx.readAll(AI_NOTES), a.note, 'not', 'text');
            await deleteWithUndo([doc(ctx.userCol(AI_NOTES), note.id)], { label: 'Bilgi unutuldu', onUndo: ctx.contextChanged });
            return `Unutuldu: ${note.text}`;
        }
    },

    // ---------- Hatırlatıcılar ----------
    add_reminder: {
        description: "Uygulama içi hatırlatıcı kurar. Bir kez için repeat='bir_kez' ve date; her gün için 'her_gun'; belirli günler için 'gunler' ve days. Gün içinde tekrarda every_hours ve until ver.",
        props: {
            title: STR("Kısa hatırlatma metni (örn. 'Su iç')"), time: STR("İlk saat, SS:DD"),
            repeat: ONE_OF(['bir_kez', 'her_gun', 'gunler'], "Tekrar biçimi"), date: STR("Bir kezlikse tarih (YYYY-MM-DD). Boşsa en yakın uygun gün."),
            days: LIST("Günler: pzt, sal, car, per, cum, cmt, paz"), every_hours: NUM("Gün içinde kaç saatte bir tekrarlansın"), until: STR("Gün içi tekrarın son saati, SS:DD"),
            kind: ONE_OF(Object.keys(REMINDER_KINDS), "Tür; dokununca ilgili ekran açılır")
        },
        required: ["title", "time", "repeat"], instant: true,
        describe: a => `⏰ Hatırlatıcı: ${a.title} (${a.time})`,
        async run(a, ctx) {
            const days = a.repeat === 'her_gun' ? [] : a.repeat === 'gunler' ? dayNumbers(a.days) : undefined;
            if (a.repeat === 'gunler' && !days.length) throw new Error("Gün listesi gerekli.");
            const data = buildReminder({ title: a.title, kind: a.kind, time: a.time, days, dateStr: textOf(a.date), everyHours: a.every_hours, until: a.until });
            const ref = await addDoc(ctx.userCol("reminders"), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
            offerUndo('Hatırlatıcı kuruldu', () => ctx.quietly(deleteDoc(ref)));
            return `Kuruldu: ${data.title}, ${data.times[0]}, ${data.dateStr || repeatText(data)}. Uygulama kapalıyken uyarı veremez; açılınca bekleyenleri gösterir.`;
        }
    },
    list_reminders: {
        description: "Kurulu hatırlatıcıları ve sıradaki zamanlarını listeler.",
        async run(a, ctx) {
            const list = await ctx.readAll("reminders");
            return list.length ? list.map(r => {
                const next = nextTime(r);
                return `- ${r.title}: ${r.times?.[0]}, ${r.dateStr || repeatText(r)}${r.active ? '' : ' (kapalı)'}${next ? `, sıradaki ${formatLocalDateYMD(next.date)} ${next.time}` : ''}`;
            }).join('\n') : "Hatırlatıcı yok.";
        }
    },
    update_reminder: {
        description: "Bir hatırlatıcının saatini, tekrarını ya da metnini değiştirir; active ile açar/kapatır. Yalnızca değişen alanları ver.",
        props: {
            title: STR("Hatırlatıcının şimdiki metni"), new_title: STR("Yeni metin"), time: STR("Yeni ilk saat, SS:DD"), active: { type: "BOOLEAN", description: "Açık mı" },
            repeat: ONE_OF(['bir_kez', 'her_gun', 'gunler'], "Yeni tekrar biçimi"), date: STR("Bir kezlikse tarih (YYYY-MM-DD)"), days: LIST("Günler: pzt, sal, car, per, cum, cmt, paz"),
            every_hours: NUM("Gün içinde kaç saatte bir; 0 gün içi tekrarı kaldırır"), until: STR("Gün içi tekrarın son saati, SS:DD")
        },
        required: ["title"], instant: true,
        describe: a => `⏰ Hatırlatıcıyı Güncelle: ${a.title}`,
        async run(a, ctx) {
            const r = ctx.findByName(await ctx.readAll("reminders"), a.title, 'hatırlatıcı', 'title');
            const ref = doc(ctx.userCol("reminders"), r.id);
            const gap = r.times?.length > 1 ? (toMinutes(r.times[1]) - toMinutes(r.times[0])) / 60 : 0;
            const repeat = a.repeat || (a.days?.length ? 'gunler' : a.date || r.dateStr ? 'bir_kez' : r.days?.length ? 'gunler' : 'her_gun');
            const everyHours = given(a.every_hours) ? num(a.every_hours) : gap;
            const data = Object.keys(a).every(k => ['title', 'active'].includes(k))
                ? { active: r.active }
                : buildReminder({
                    title: a.new_title || r.title, kind: r.kind, time: a.time || r.times[0], routineId: r.routineId, everyHours, until: a.until || (gap ? r.times.at(-1) : null),
                    days: repeat === 'her_gun' ? [] : repeat === 'gunler' ? (a.days?.length ? dayNumbers(a.days) : r.days || []) : undefined,
                    // Geçmişte kalan tek seferlik hatırlatıcı en yakın uygun güne kurulur
                    dateStr: textOf(a.date) || (r.dateStr >= formatLocalDateYMD() && !a.time ? r.dateStr : r.dateStr > formatLocalDateYMD() ? r.dateStr : '')
                });
            if (typeof a.active === 'boolean') data.active = a.active;
            const now = new Date();
            const { done, snooze } = r;
            const old = Object.fromEntries(['title', 'kind', 'times', 'days', 'dateStr', 'active', 'routineId'].map(k => [k, r[k] ?? null]));
            await updateDoc(ref, { ...data, done: { dateStr: formatLocalDateYMD(now), time: now.toTimeString().slice(0, 5) }, snooze: null, updatedAt: serverTimestamp() });
            offerUndo('Hatırlatıcı değişti', () => ctx.quietly(updateDoc(ref, { ...old, done: done ?? null, snooze: snooze ?? null })));
            const next = { ...r, ...data };
            return `Güncellendi: ${next.title}, ${next.times[0]}, ${next.dateStr || repeatText(next)}${next.active ? '' : ' (kapalı)'}.`;
        }
    },
    delete_reminder: {
        description: "Bir hatırlatıcıyı siler.",
        props: { title: STR("Hatırlatıcının metni") }, required: ["title"], instant: true,
        describe: a => `🗑️ Hatırlatıcıyı Sil: ${a.title}`,
        async run(a, ctx) {
            const r = ctx.findByName(await ctx.readAll("reminders"), a.title, 'hatırlatıcı', 'title');
            await deleteWithUndo([doc(ctx.userCol("reminders"), r.id)], { label: 'Hatırlatıcı silindi' });
            return `Silindi: ${r.title}`;
        }
    },

    // ---------- Esneme ve fizyoterapi ----------
    list_stretch_moves: {
        description: "Esneme/fizyoterapi hareketlerini id, tür ve önerilen dozla listeler. Seans kurmadan önce çağır.",
        props: { area: ONE_OF(AREAS, "Bölge; boşsa hepsi") },
        async run(a) {
            return moveList.filter(m => !a.area || m.area === a.area).map(m => `${m.id}: ${m.name} (${m.area}, ${KINDS[m.kind]}, ${amountText(defaultItem(m.id))})`).join('\n');
        }
    },
    create_stretch_routine: {
        description: "Kullanıcıya özel esneme seansı kurar. Hareket id'lerini list_stretch_moves'tan al, uygun sırayla ver.",
        props: {
            name: STR("Seans adı"),
            moves: STRETCH_MOVES
        },
        required: ["name", "moves"],
        describe: a => `🧘 Esneme Seansı: ${a.name}\n${cleanItems(a.moves).map(i => `• ${MOVES[i.id].name}, ${amountText(i)}`).join('\n')}`,
        async run(a, ctx) {
            const name = textOf(a.name, 60);
            const items = checkedMoves(a.moves);
            if (!name) throw new Error("Seans adı gerekli.");
            await addDoc(ctx.userCol("stretch_routines"), { name, items, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
            return `"${name}" kuruldu: ${items.length} hareket, ${minutesText(totalSeconds(items))}. Esneme ekranında.`;
        }
    },
    update_stretch_routine: {
        description: "Kayıtlı esneme seansının adını ya da hareketlerini değiştirir. moves verilirse listenin tamamı yenisiyle değişir; ekleme/çıkarmada önce get_stretch_history ile bak.",
        props: { name: STR("Seansın şimdiki adı"), new_name: STR("Yeni adı"), moves: STRETCH_MOVES },
        required: ["name"],
        describe: a => `🧘 Seansı Güncelle: ${a.name}${a.new_name ? ` → ${a.new_name}` : ''}${a.moves?.length ? `\n${cleanItems(a.moves).map(i => `• ${MOVES[i.id].name}, ${amountText(i)}`).join('\n')}` : ''}`,
        async run(a, ctx) {
            const r = ctx.findByName(await ctx.readAll("stretch_routines"), a.name, 'seans', 'name');
            const data = {};
            if (textOf(a.new_name, 60)) data.name = textOf(a.new_name, 60);
            if (a.moves?.length) data.items = checkedMoves(a.moves);
            if (!Object.keys(data).length) throw new Error("Değişecek bir şey verilmedi.");
            await updateDoc(doc(ctx.userCol("stretch_routines"), r.id), { ...data, updatedAt: serverTimestamp() });
            return `Güncellendi: ${data.name || r.name}, ${minutesText(totalSeconds(data.items || cleanItems(r.items)))}.`;
        }
    },
    delete_stretch_routine: {
        description: "Kayıtlı bir esneme seansını siler.",
        props: { name: STR("Seansın adı") }, required: ["name"], instant: true,
        describe: a => `🗑️ Esneme Seansını Sil: ${a.name}`,
        async run(a, ctx) {
            const r = ctx.findByName(await ctx.readAll("stretch_routines"), a.name, 'seans', 'name');
            await deleteWithUndo([doc(ctx.userCol("stretch_routines"), r.id)], { label: 'Seans silindi' });
            return `Silindi: ${r.name}`;
        }
    },
    start_stretch_session: {
        description: "Esneme seansını, tek hareketi ya da fizyoterapi programını hemen başlatır; sohbet kapanır, oynatıcı açılır. 'Boynum için bir şey yapalım', 'sabah açılışını başlat' gibi isteklerde kullan. Üçünden yalnızca birini ver.",
        props: { routine: STR("Kayıtlı ya da hazır seansın adı"), move: STR("Hareket id'si"), region: ONE_OF(PROGRAMS.map(p => p.id), "Fizyoterapi bölgesi"), pain: NUM("Bölge için şu anki ağrı 0-10") },
        instant: true,
        describe: a => `▶️ Başlat: ${a.routine || MOVES[a.move]?.name || PROGRAMS.find(p => p.id === a.region)?.name || 'Seans'}`,
        async run(a, ctx) {
            let items, meta;
            if (a.region) {
                const p = PROGRAMS.find(x => x.id === a.region);
                if (!p) throw new Error("Böyle bir program yok.");
                const pain = painOf(a.pain);
                const advice = physioAdvice(await programSessions(ctx, p.id), pain);
                items = scaleItems(p.phases[advice.phase].items, advice.scale || 1);
                meta = { kind: 'program', refId: p.id, name: p.name, phase: advice.phase, painBefore: pain };
            } else if (a.move) {
                if (!MOVES[a.move]) throw new Error("Böyle bir hareket yok. list_stretch_moves ile bak.");
                items = [defaultItem(a.move)];
                meta = { kind: 'move', refId: a.move, name: MOVES[a.move].name };
            } else {
                const own = (await ctx.readAll("stretch_routines")).map(r => ({ ...r, kind: 'routine', items: cleanItems(r.items) }));
                const r = ctx.findByName([...own, ...PRESETS.map(p => ({ ...p, kind: 'preset' }))], a.routine, 'seans', 'name');
                items = r.items;
                meta = { kind: r.kind, refId: r.id, name: r.name };
            }
            ctx.closePanel();
            const { startFromAssistant } = await import("./stretch.js");
            await startFromAssistant(items, meta);
            return `${meta.name} açıldı: ${items.length} hareket, ${minutesText(totalSeconds(items))}.`;
        }
    },
    log_stretch_session: {
        description: "Kullanıcının uygulama dışında yaptığı esneme ya da fizyoterapi seansını kaydeder ('10 dakika esnedim', 'bel egzersizlerimi yaptım, ağrım 3').",
        props: { minutes: NUM("Süre, dakika"), name: STR("Ne yapıldığı"), region: ONE_OF(PROGRAMS.map(p => p.id), "Fizyoterapi programıysa bölge"), pain_before: NUM("Önceki ağrı 0-10"), pain_after: NUM("Sonraki ağrı 0-10"), dateStr: DATE },
        required: ["minutes"], instant: true,
        describe: a => `🧘 Esneme Kaydı: ${a.name || PROGRAMS.find(p => p.id === a.region)?.name || 'Esneme'}, ${num(a.minutes)} dk${datePart(a)}`,
        async run(a, ctx) {
            const minutes = Math.round(num(a.minutes));
            if (minutes < 1 || minutes > 300) throw new Error("Süre 1-300 dakika arasında olmalı.");
            const date = dayOf(a, ctx);
            const p = PROGRAMS.find(x => x.id === a.region);
            const name = textOf(a.name, 60) || p?.name || 'Esneme';
            const ref = await addDoc(ctx.userCol("stretch_sessions"), {
                kind: p ? 'program' : 'manual', refId: p?.id || null, name, phase: p ? physioAdvice(await programSessions(ctx, p.id)).phase : null,
                painBefore: painOf(a.pain_before), painAfter: painOf(a.pain_after), dateStr: date, durationSeconds: minutes * 60, stepsDone: 0, stepsTotal: 0, createdAt: stampFor(date)
            });
            offerUndo('Seans kaydedildi', () => ctx.quietly(deleteDoc(ref)));
            return `Kaydedildi: ${name}, ${minutes} dk.`;
        }
    },
    get_stretch_history: {
        description: "Kayıtlı esneme seanslarını, son yapılanları ve ağrı puanlarını verir.",
        async run(a, ctx) {
            const [routines, snap] = await Promise.all([ctx.readAll("stretch_routines"), getDocs(query(ctx.userCol("stretch_sessions"), orderBy("createdAt", "desc"), limit(20)))]);
            const done = snap.docs.map(d => d.data()).map(s => `- ${s.dateStr || 'tarihsiz'} ${s.name || 'Esneme'}, ${Math.round(num(s.durationSeconds) / 60)} dk${s.kind === 'program' ? `, ${num(s.phase) + 1}. aşama, ağrı ${s.painBefore ?? '?'} → ${s.painAfter ?? '?'}` : ''}`);
            return `KAYITLI SEANSLAR: ${routines.map(r => `${r.name} (${cleanItems(r.items).map(i => MOVES[i.id].name).join(', ')})`).join('; ') || 'yok'}\nHAZIR SEANSLAR: ${PRESETS.map(p => p.name).join(', ')}\nSON YAPILANLAR:\n${done.join('\n') || 'yok'}`;
        }
    },
    get_physio_program: {
        description: "Bir bölgenin fizyoterapi programını verir: uyarı işaretleri, kaçınılacaklar, ağrıya göre önerilen aşama ve hareketler. Ağrı sorularında yanıttan önce çağır.",
        props: { region: ONE_OF(PROGRAMS.map(p => p.id), "Bölge"), pain: NUM("Şu anki ağrı 0-10, biliniyorsa") }, required: ["region"],
        async run(a, ctx) {
            const p = PROGRAMS.find(x => x.id === a.region);
            if (!p) throw new Error("Böyle bir program yok.");
            const advice = physioAdvice(await programSessions(ctx, p.id), painOf(a.pain));
            const ph = p.phases[advice.phase];
            return `${p.name}: ${p.about}\nDOKTORA GİT: ${p.flags.join('; ')}\nKAÇIN: ${p.avoid.join('; ')}\nÖNERİ: ${advice.text} Aşama ${advice.phase + 1}/3 ${ph.name}, ${ph.often}\nHAREKETLER: ${scaleItems(ph.items, advice.scale || 1).map(i => `${MOVES[i.id].name} ${amountText(i)}`).join('; ')}\nUygulamada: Esneme ekranı, Fizyoterapi sekmesi.`;
        }
    },

    // ---------- Uygulama ----------
    open_screen: {
        description: "Uygulamada bir ekranı açar ve sohbeti kapatır. Yalnızca kullanıcı bir ekrana gitmek istediğinde kullan.",
        props: { screen: ONE_OF(Object.keys(SCREENS), "Açılacak ekran") },
        required: ["screen"], instant: true,
        describe: a => `📱 Ekranı Aç: ${SCREENS[a.screen]?.[1] || a.screen}`,
        async run(a, ctx) {
            const screen = SCREENS[a.screen];
            if (!screen) throw new Error("Böyle bir ekran yok.");
            ctx.closePanel();
            await window.showView(screen[0]);
            return `${screen[1]} açıldı.`;
        }
    },
    set_theme: {
        description: "Uygulamanın renk temasını ve/veya koyu modunu değiştirir.",
        props: { palette: ONE_OF(Object.keys(PALETTES), "Renk teması"), dark: { type: "BOOLEAN", description: "Koyu mod açık mı" } },
        instant: true,
        describe: a => `🎨 Tema: ${[PALETTES[a.palette], given(a.dark) && (a.dark ? 'koyu' : 'açık')].filter(Boolean).join(', ')}`,
        async run(a) {
            if (!PALETTES[a.palette] && typeof a.dark !== 'boolean') throw new Error("Tema ya da koyu mod bilgisi gerekli.");
            if (PALETTES[a.palette]) window.setPalette(a.palette);
            if (typeof a.dark === 'boolean') window.toggleDarkTheme(a.dark);
            return "Görünüm değişti.";
        }
    }
};

export const extraDeclarations = Object.entries(extraTools).map(([name, t]) => ({
    name, description: t.description,
    parameters: { type: "OBJECT", properties: t.props || {}, required: t.required || [] }
}));
