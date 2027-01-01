// Asistanın ek araçları: listeleri okuma, düzeltme, silme, toplu program kurma ve ekran açma.
// Her araç: description, props (JSON şeması), required, instant (onaysız çalışır, "Geri al" çıkar),
// describe (onay kartı metni) ve run(args, ctx) -> modele dönen metin.
import { db } from "./firebase-config.js";
import { collection, doc, addDoc, deleteDoc, deleteField, getDoc, getDocs, setDoc, updateDoc, writeBatch, increment, serverTimestamp, Timestamp, query, where, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { DEFAULT_GOALS, calculateAgeFromDob, dayAverage, foldText, formatLocalDateYMD, parseDayNames, parseLocalDate, getLastActiveBookId, pickActiveBook, bookSummary, pickActiveMovie, movieSummary, toMillisSafe } from "./utils.js";
import { prepareDayRemoval } from "./dashboard.js";
import { aiEnsureWorkoutLoaded, aiGetSplits, aiCreateFullProgram, aiDeleteProgram, aiActivateProgram, aiStartWorkout, aiRenameProgram, aiDeleteProgress } from "./workout.js";
import { logWorkout } from "./activeSession.js";
import { restoreExercises, ensureMuscleMap, exerciseNames, exerciseInCategory, exerciseCategory } from "./exercises.js";
import { normalizeTimes, refreshDashboardMedsWidget } from "./meds.js";
import { deleteWithUndo, offerUndo, undoLast } from "./undo.js";
import { buildReminder, isPast, nextTime, repeatText, REMINDER_KINDS } from "./reminders.js";
import { BUDGETS, TOTAL_BUDGET, budgetStatus, budgetText } from "./budget.js";
import { GOALS, buildGoal, goalStatus } from "./goals.js";
import { GROUPS } from "./ai-router.js";
import { buildStash, nameOf, openOnly } from "./stash-core.js";
import { MEASURES, SLEEP_FIELDS, logMeasures, sleepFields, sleepText } from "./body-log.js";
import { finishEstimate, finishMark, readingRef, readingStats } from "./read-log.js";
import { QUESTS } from "./quest-core.js";
import { KINDS as PALS } from "./pals-core.js";
import { CHALLENGE_CONFIGS } from "./challenges.js";
import { buildTask, byDue, dueText, leftText, remindersChanged, syncTaskReminders } from "./task-log.js";
import { checkFoodArgs, correctedLog, parseAmount, portionFrom, referenceRows, sameFood, saneKcal, suspectLogs } from "./food-ref.js";
import { PORTIONS, loadPortions, portionsOf } from "./food-portions.js";
import { readEnergy } from "./energy.js";
import { bodyStats, daysBetween, evaluate } from "./ai-math.js";
import { MEALS, dayKcal, dayLabel, readPlan, savePlanDays } from "./meal-plan.js";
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

export async function goalsOf(ctx) {
    const [cal, water] = await Promise.all(['calories', 'water'].map(id => getDoc(doc(ctx.userCol("settings"), id)).then(s => s.data() || {}).catch(() => ({}))));
    return {
        kcal: num(cal.dailyCalorieGoal) || DEFAULT_GOALS.kcal, protein: num(cal.proteinGoal) || DEFAULT_GOALS.protein, carbs: num(cal.karbGoal) || DEFAULT_GOALS.karb,
        fat: num(cal.yagGoal) || DEFAULT_GOALS.yag, waterMl: num(water.dailyGoal) || DEFAULT_GOALS.water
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

async function removeDayLog(ctx, { col, log, date, field, sumField, amount, label }) {
    const p = await prepareDayRemoval(ctx.uid, { col, field, sumField, logId: log.id, amount, dateStr: date });
    return deleteWithUndo([p.target], { label, extra: p.extra, undoExtra: p.undoExtra });
}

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
const loggedSets = (e) => (Array.isArray(e?.setList) && e.setList.length ? e.setList : Array.from({ length: Math.min(20, Math.round(num(e?.sets)) || (num(e?.reps) ? 1 : 0)) }, () => e))
    .map(s => ({ weight: Math.min(1000, Math.max(0, round1(num(s?.weight)))), reps: Math.min(1000, Math.round(num(s?.reps))), rpe: null })).filter(s => s.reps > 0);
const EXERCISE_GROUPS = ['Göğüs', 'Sırt', 'Omuz', 'Biceps', 'Triceps', 'Karın', 'Bacak', 'Kalça'];

export async function libraryName(name) {
    await ensureMuscleMap().catch(() => {});
    const q = foldText(name);
    return exerciseNames().find(n => foldText(n) === q) || name;
}

// ---------- Porsiyon ve gerçek harcama ----------
const portionText = (p) => `${p.name}${p.unit && p.unit !== 'tek' ? ` (${p.unit})` : ''} ${p.grams} g/ml`;
async function savePortion(ctx, name, { unit, grams }) {
    const old = (await loadPortions(ctx.uid)).find(p => p.unit === unit && sameFood(p.name, name)), ref = old ? doc(ctx.userCol(PORTIONS), old.id) : doc(ctx.userCol(PORTIONS));
    await setDoc(ref, { name: old?.name || name, unit, grams, updatedAt: serverTimestamp() });
    await loadPortions(ctx.uid);
    ctx.contextChanged();
    return { ref, old };
}
const energyText = (r) => r.ok
    ? `Kayıtlara göre gerçek günlük harcama yaklaşık ${r.tdee} kcal (±${r.margin}); ${r.span} günde ortalama ${r.intake} kcal yenmiş, kilo haftada ${r.perWeek > 0 ? '+' : ''}${r.perWeek} kg değişmiş.${r.formula ? ` Formülün tahmini ${r.formula} kcal.` : ''} Profildeki hedefe göre önerilen günlük kalori ${r.target} kcal${r.floored ? ' (güvenli alt sınır)' : ''}.${r.thin ? ' VKİ zayıf aralıkta: açık önerme, bir uzmana danışmasını söyle.' : ''} Tahmin, öğünlerin eksiksiz yazıldığını varsayar.`
    : `Gerçek harcama henüz hesaplanamıyor. Eksik: ${r.missing.join('; ')}.`;

export const SCREENS = {
    ana_ekran: ['view-dashboard', 'Ana ekran'], kalori: ['view-calories', 'Kalori'], besinler: ['view-foods', 'Öğün Ekle'], su: ['view-water', 'Su'],
    spor: ['view-workout', 'Spor'], programlar: ['view-my-splits', 'Programlarım'], ilerleme: ['view-progress', 'İlerleme'], hareketler: ['view-exercise-library', 'Hareket kütüphanesi'],
    finans: ['view-finance', 'Finans'], finans_analiz: ['view-finance-detail', 'Finans analizi'], alisveris: ['view-shopping', 'Alışveriş listesi'], market: ['view-market', 'Market fiyatları'],
    ilac: ['view-meds', 'İlaç ve takviye'], kitaplar: ['view-books', 'Kitaplar'], filmler: ['view-movies', 'Film ve dizi'],
    sinav: ['view-challenge', '100 Şınav', 'pushup'], mekik: ['view-challenge', '100 Mekik', 'situp'], barfiks: ['view-challenge', '50 Barfiks', 'pullup'],
    esneme: ['view-stretch', 'Esneme ve Fizyoterapi'], hatirlaticilar: ['view-reminders', 'Hatırlatıcılar'],
    oyunlar: ['view-games', 'Oyunlar'], hizli_okuma: ['view-reading', 'Hızlı Okuma'], odevler: ['view-tasks', 'Ödevler'], gunluk_gorevler: ['view-quests', 'Günlük Görevler'], gun: ['view-day', 'Gün akışı'], sakladiklarim: ['view-stash', 'Sakladıkların'], dostlar: ['view-pals', 'Dostlar'], odak: ['view-focus', 'Odak Sayacı'], karne: ['view-report', 'Aylık Karne'], vucut: ['view-body', 'Vücut ve Uyku'], arama: ['view-search', 'Ara'], ingilizce: ['view-english', 'İngilizce'], gecmis: ['view-history', 'Geçmiş'], araclar: ['view-tools', 'Araçlar'], profil: ['view-profile', 'Profil']
};
const PROFILE_PAGES = { personal: 'Kişisel Bilgiler', body: 'Ölçü ve Hedefler', ai: 'Tını ve Gemini', appearance: 'Görünüm', backup: 'Veri Yedekleme', security: 'Güvenlik', danger: 'Hesap ve Gizlilik' };
const FOCUS_ACTS = { pause: 'duraklat', resume: 'sürdür', finish: 'bitir' };
const toMinutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

// ---------- Her zamanki öğünler ----------
const MEAL_IDS = Object.keys(MEALS);
const mealOf = (log) => {
    const h = new Date(toMillisSafe(log.createdAt)).getHours();
    return h >= 4 && h < 11 ? 'kahvalti' : h >= 11 && h < 15 ? 'ogle' : h >= 15 && h < 18 ? 'ara' : 'aksam';
};
const logDay = (log) => formatLocalDateYMD(new Date(toMillisSafe(log.createdAt)));
const foodLine = (l) => `${l.name} (${num(l.amount) || '?'} g, ${num(l.kcal)} kcal, P${num(l.protein)} K${carbsOf(l)} Y${fatOf(l)})`;
const median = (list) => { const s = [...list].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

// ---------- Alanlar arası bağlantılar ----------
const mean = (list) => list.reduce((n, v) => n + v, 0) / list.length;
function pearson(pairs) {
    const [mx, my] = [mean(pairs.map(p => p[0])), mean(pairs.map(p => p[1]))];
    let xy = 0, xx = 0, yy = 0;
    pairs.forEach(([x, y]) => { xy += (x - mx) * (y - my); xx += (x - mx) ** 2; yy += (y - my) ** 2; });
    return xx && yy ? xy / Math.sqrt(xx * yy) : 0;
}

// ---------- Bütçe ----------
/** Bu ayın bütçe durumu; hiç bütçe yoksa işlemler okunmaz */
export async function monthBudgets(ctx, month = formatLocalDateYMD().slice(0, 7)) {
    const budgets = await ctx.readAll(BUDGETS);
    if (!budgets.length) return [];
    const [txs, categories] = await Promise.all([
        getDocs(query(ctx.userCol("finance_transactions"), where("dateStr", ">=", `${month}-01`), where("dateStr", "<=", `${month}-31`))).then(s => s.docs.map(d => d.data())),
        ctx.readAll("finance_categories")
    ]);
    return budgetStatus(budgets, txs, categories);
}
async function budgetTarget(ctx, name) {
    if (!textOf(name) || /^(toplam|hepsi|butun|tum)\b/.test(foldText(name))) return { id: TOTAL_BUDGET, name: 'Toplam gider' };
    return ctx.findByName(await ctx.readAll("finance_categories"), name, 'harcama türü');
}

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

// ---------- Market, okuma, İngilizce, oyunlar ----------
const lira = (n) => `${num(n).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
const openItems = async (ctx) => (await ctx.readAll("shoppingList")).filter(i => !i.done).map(titleOfItem).filter(Boolean);
const pushOn = (uid) => typeof Notification !== 'undefined' && Notification.permission === 'granted' && localStorage.getItem(`miz_reminders_notify_${uid}`) === '1';
const learningDoc = (ctx, col, id) => getDoc(doc(ctx.userCol(col), id)).then(s => s.data() || {});

// Geri hareketi önceki ekrana dönsün diye geçmişe yazılır
async function openView(ctx, id) {
    ctx.closePanel();
    if (document.querySelector('.view:not(.hidden)')?.id !== id) history.pushState({ view: id }, '', `?view=${id}`);
    await window.showView(id);
    if (document.getElementById(id)?.classList.contains('hidden') ?? true) throw new Error("Ekran açılamadı. İnternet bağlantısını kontrol et.");
}

let englishWordsPromise = null;
function englishWords() {
    englishWordsPromise ||= import("./english-core.js").then(({ LEVELS, parseLevel }) => Promise.all(LEVELS.map(l => import(`./english/${l.id}.js`).then(m => parseLevel(m.default, l.id)))))
        .then(levels => levels.flat().flatMap(u => u.words.map(w => ({ ...w, unit: u.id }))));
    englishWordsPromise.catch(() => { englishWordsPromise = null; });
    return englishWordsPromise;
}

/** Her mesajda modele giden kısa özet: İngilizce düzeyi ve okuma hızı */
export async function learningContext(ctx) {
    const [en, rd] = await Promise.all([learningDoc(ctx, 'english', 'progress'), learningDoc(ctx, 'reading', 'progress')]);
    const today = formatLocalDateYMD(), sessions = Object.values(rd.sessions || {});
    return `${en.level ? `İngilizce: düzey ${en.level.toUpperCase()}, bugün ${Math.round(num(en.days?.[today]))}/${en.goal || 20} dk\n` : ''}${sessions.length ? `Hızlı okuma: ${sessions.length} egzersiz yapıldı${sessions.some(s => s.dateStr === today) ? ', bugünkü tamam' : ''}\n` : ''}`;
}

/** Haftalık özet için: son günlerde İngilizce ve okuma */
export async function learningWeek(ctx, from) {
    const [en, rd] = await Promise.all([learningDoc(ctx, 'english', 'progress'), learningDoc(ctx, 'reading', 'progress')]);
    const days = Object.entries(en.days || {}).filter(([d, m]) => d >= from && num(m) > 0);
    return { englishMinutes: Math.round(days.reduce((n, [, m]) => n + num(m), 0)), englishDays: days.length, readingExercises: Object.values(rd.sessions || {}).filter(s => s.dateStr >= from).length };
}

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
        description: "Yenen yiyeceği ve toplam besin değerlerini günlüğe ekler. Markalı/paketli ürün ya da kullanıcının kayıtlı besini olabilecekse önce search_foods ile gerçek değeri bul; yoksa ortalama değerlerle tahmin et. Her yiyecek için ayrı çağır, miktarı amountText'e yaz. Uygulama bilinen besinlerin toplamını kendi hesaplar; yanıtta dönen kaloriyi söyle.",
        props: {
            foodName: STR("Yiyeceğin yalın adı, miktarsız (örn. Bira, Haşlanmış yumurta, Tavuklu pilav)"),
            amountText: STR("Kullanıcının söylediği miktar, aynen (örn. 'iki', '2 dilim', '150 gram', \"2 tane 33'lük\"). Söylemediyse 'bir porsiyon'."),
            grams: NUM("Yenen TOPLAM ağırlık (g/ml): adet x bir tanesinin ağırlığı"), kcalPer100: NUM("Bu yiyeceğin 100 g/ml'sindeki kalori"), kcal: NUM("Toplam kalori = kcalPer100 x grams / 100"),
            source: ONE_OF(['tahmin', 'kullanici', 'etiket', 'kayit'], "Kalori nereden geldi: tahmin (kendi bilgin), kullanici (kaloriyi kullanıcı söyledi), etiket (fotoğraftaki besin etiketi), kayit (search_foods, get_usual_meals ya da plan sonucu)"),
            protein: NUM("Toplam protein (g)"), carbs: NUM("Toplam karbonhidrat (g)"), fat: NUM("Toplam yağ (g)"),
            dateStr: DATE, time: STR("Opsiyonel saat (SS:DD). Kullanıcı 'kahvaltıda' gibi söylediyse uygun saat.")
        },
        required: ["foodName", "amountText", "grams", "kcalPer100", "kcal", "source"], instant: true,
        prepare: checkFoodArgs,
        describe: a => `🍎 Besin: ${a.foodName}, ${Math.round(num(a.grams)) || '?'} g (${Math.round(num(a.kcal))} kcal • P ${round1(num(a.protein))} • K ${round1(num(a.carbs))} • Y ${round1(num(a.fat))})${datePart(a)}`,
        async run(a, ctx) {
            const name = textOf(a.foodName);
            const kcal = Math.round(num(a.kcal));
            if (!name || !(kcal > 0 && kcal <= 6000)) throw new Error("Geçersiz besin adı veya kalori.");
            if (num(a.grams) > 0 && kcal > num(a.grams) * 9.2) throw new Error("Bu ağırlıkta bu kadar kalori olamaz (en çok 9 kcal/g). Gramı ve kaloriyi yeniden hesapla.");
            const date = dayOf(a, ctx);
            const macro = (v) => Math.max(0, round1(num(v)));
            await addDayLog(ctx, {
                col: "calorieLogs", date, field: 'caloriesConsumed', amount: kcal, label: `${name} eklendi`,
                data: {
                    name, kcal, protein: macro(a.protein), karb: macro(a.carbs), yag: macro(a.fat), amount: Math.round(num(a.grams)) || 100,
                    createdAt: stampFor(date, a.time), type: "Food", dateStr: date
                }
            });
            return `${name} (${Math.round(num(a.grams)) || '?'} g/ml, ${kcal} kcal) ${date} gününe eklendi.${a._note?.includes(` ${Math.round(num(a.grams))} g`) ? ` ${a._note}` : ''}`;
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
            const orderedFoods = [...foods].sort((x, y) => toMillisSafe(x.createdAt) - toMillisSafe(y.createdAt));
            const total = (f) => round1(orderedFoods.reduce((n, l) => n + num(f(l)), 0));
            const timeOf = (l) => new Date(toMillisSafe(l.createdAt)).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
            const extraOf = (l) => [
                ['Lif', num(l.lif ?? l.fiber), 'g'],
                ['Şeker', num(l.seker ?? l.sugar), 'g'],
                ['DoymuşYağ', num(l.doymusYag ?? l.saturatedFat), 'g'],
                ['Tuz', num(l.tuz ?? l.sodium), 'mg']
            ].filter(([, v]) => v > 0);
            const totals = { kcal: total(l => l.kcal), protein: total(l => l.protein), carbs: total(carbsOf), fat: total(fatOf), waterMl: water.reduce((n, l) => n + num(l.amount), 0) };
            const fiber = total(l => l.lif ?? l.fiber), sugar = total(l => l.seker ?? l.sugar), satFat = total(l => l.doymusYag ?? l.saturatedFat), sodium = total(l => l.tuz ?? l.sodium);
            if (fiber > 0) totals.fiber = fiber;
            if (sugar > 0) totals.sugar = sugar;
            if (satFat > 0) totals.saturatedFat = satFat;
            if (sodium > 0) totals.sodium = sodium;
            return JSON.stringify({
                date, goals, totals, kalan: Object.fromEntries(['kcal', 'protein', 'carbs', 'fat', 'waterMl'].map(k => [k, round1(goals[k] - totals[k])])),
                meals: orderedFoods.map(l => {
                    const ex = extraOf(l);
                    const amt = num(l.amount) ? ` (${num(l.amount)} ${l.unit || 'g'})` : '';
                    return `${timeOf(l)} ${l.name || 'Öğün'}${amt}: ${num(l.kcal)} kcal, P${num(l.protein)} K${carbsOf(l)} Y${fatOf(l)}${ex.length ? `, ${ex.map(([k, v, u]) => `${k}${v}${u}`).join(' ')}` : ''}`;
                }),
                workouts: workouts.filter(w => w.status === 'completed').length,
                stretch: stretch.map(s => `${s.name || 'Esneme'} ${Math.round(num(s.durationSeconds) / 60)} dk`),
                transactions: txs.map(t => `${t.title || 'İşlem'} ${t.type === 'income' ? '+' : '-'}${ctx.money(t.amount)}`)
            });
        }
    },
    get_usual_meals: {
        description: "Kullanıcının bir öğünde genelde yediklerini son 30 günün kayıtlarından bulur. 'Her zamanki kahvaltım', 'hep yediğimden' dendiğinde önce bunu çağır, sonra dönen değerlerle addCalorieLog kullan.",
        props: { meal: ONE_OF(MEAL_IDS, "Öğün") },
        required: ["meal"],
        async run(a, ctx) {
            if (!MEALS[a.meal]) throw new Error("Hangi öğün olduğunu sor.");
            const today = formatLocalDateYMD();
            const logs = (await logsBetween(ctx, "calorieLogs", shiftDate(today, -30), shiftDate(today, 1))).filter(l => l.name && mealOf(l) === a.meal);
            const days = new Map();
            logs.forEach(l => days.set(logDay(l), [...(days.get(logDay(l)) || []), l]));
            if (!days.size) return `Son 30 günde ${MEALS[a.meal][0].toLocaleLowerCase('tr-TR')} kaydı yok. Ne yediğini sor.`;
            const byFood = new Map();
            logs.forEach(l => { const key = foldText(l.name).trim(); byFood.set(key, [...(byFood.get(key) || []), l]); });
            const least = Math.max(2, days.size * 0.4);
            const usual = [...byFood.values()].map(list => ({ list, days: new Set(list.map(logDay)).size })).filter(f => f.days >= least)
                .sort((x, y) => y.days - x.days).slice(0, 6)
                .map(({ list, days: n }) => `${foodLine(list.find(l => num(l.kcal) === median(list.map(x => num(x.kcal)))) || list[0])}, ${days.size} günün ${n} gününde`);
            const recent = [...days].slice(0, 3).map(([d, list]) => `${d}: ${list.map(foodLine).join(' + ')}`);
            return usual.length ? `Her zamanki: ${usual.join(' ; ')}. Bunları kaydet.`
                : `Belirgin bir alışkanlık yok. Son günler: ${recent.join(' ; ')}. Hangisi olduğunu sor.`;
        }
    },
    copy_meals: {
        description: "Geçmiş bir günün öğününü (ya da bütün öğünlerini) aynen başka güne kaydeder. 'Dünkü öğle yemeğinin aynısını yedim' dendiğinde kullan.",
        props: { fromDateStr: STR("Kopyalanacak gün (YYYY-MM-DD)"), meal: ONE_OF(MEAL_IDS, "Yalnızca bu öğün; boşsa günün tamamı"), dateStr: DATE },
        required: ["fromDateStr"], instant: true,
        describe: a => `🍽️ Öğünü Kopyala: ${a.fromDateStr} ${MEALS[a.meal]?.[0] || 'bütün öğünler'} → ${a.dateStr || 'bugün'}`,
        async run(a, ctx) {
            const from = ctx.validDateStr(a.fromDateStr);
            if (!from) throw new Error("Kopyalanacak gün geçersiz.");
            const date = dayOf(a, ctx);
            const logs = (await logsOfDay(ctx, "calorieLogs", from)).filter(l => !MEALS[a.meal] || mealOf(l) === a.meal);
            if (!logs.length) throw new Error(`${from} gününde bu öğün için kayıt yok.`);
            const refs = logs.map(() => doc(ctx.userCol("calorieLogs")));
            const kcal = logs.reduce((n, l) => n + num(l.kcal), 0);
            const isToday = date === formatLocalDateYMD();
            const write = (step) => {
                const batch = writeBatch(db);
                step(batch);
                return batch.commit();
            };
            await write(batch => {
                logs.forEach((l, i) => {
                    const time = new Date(toMillisSafe(l.createdAt)).toTimeString().slice(0, 5);
                    batch.set(refs[i], { name: l.name || 'Öğün', kcal: num(l.kcal), protein: num(l.protein), karb: carbsOf(l), yag: fatOf(l), amount: num(l.amount) || 100, type: "Food", dateStr: date, createdAt: isToday ? serverTimestamp() : stampFor(date, time) });
                });
                batch.set(summaryOf(ctx, date), { caloriesConsumed: increment(kcal) }, { merge: true });
            });
            offerUndo(`${logs.length} kayıt eklendi`, () => ctx.quietly(write(batch => {
                refs.forEach(ref => batch.delete(ref));
                batch.set(summaryOf(ctx, date), { caloriesConsumed: increment(-kcal) }, { merge: true });
            })));
            return `${date} gününe eklendi: ${logs.map(foodLine).join(' + ')}. Toplam ${kcal} kcal.`;
        }
    },
    // ---------- Yemek planı ----------
    get_meal_plan: {
        description: "Kayıtlı yemek planını okur. 'Bugün planda ne var' sorusunda ve planı değiştirmeden önce kullan.",
        async run(a, ctx) {
            const days = (await readPlan(ctx.uid)).filter(d => d.dateStr >= formatLocalDateYMD());
            return days.length ? days.map(d => `${d.dateStr}: ${d.meals.map(m => `[${m.meal}] ${m.name} (${m.grams} g, ${m.kcal} kcal, P${m.protein} K${m.karb} Y${m.yag}${m.logged ? ', yendi' : ''})`).join(' + ')} = ${Math.round(dayKcal(d))} kcal`).join('\n') : "Kayıtlı yemek planı yok.";
        }
    },
    save_meal_plan: {
        description: "Yemek planını kaydeder ve malzemeleri alışveriş listesine ekler. Verilen günlerin tamamı yenisiyle değişir, öbür günler kalır. Tek öğün değişecekse önce get_meal_plan ile o günü oku ve günün bütün öğünlerini gönder.",
        props: {
            days: {
                type: "ARRAY", description: "Plan günleri (en fazla 7)",
                items: {
                    type: "OBJECT", required: ["dateStr", "meals"],
                    properties: {
                        dateStr: STR("Gün (YYYY-MM-DD)"),
                        meals: {
                            type: "ARRAY", description: "Günün öğünleri",
                            items: {
                                type: "OBJECT", required: ["meal", "name", "kcal", "protein", "carbs", "fat", "grams"],
                                properties: { meal: ONE_OF(MEAL_IDS, "Öğün"), name: STR("Yemek ve miktarı, kısa (örn. '2 yumurta, 60 g peynir, 2 dilim ekmek')"), kcal: NUM("Toplam kcal"), protein: NUM("g"), carbs: NUM("g"), fat: NUM("g"), grams: NUM("Toplam gram") }
                            }
                        }
                    }
                }
            },
            shoppingItems: LIST("Planın malzemeleri, toplam miktarıyla (örn. 'Yumurta (14 adet)'). Kullanıcı istemediyse boş bırak.")
        },
        required: ["days"],
        // Öğünün kalorisi makrolarından belirgin az yazıldıysa düzeltilir
        prepare: a => ({ ...a, days: (Array.isArray(a.days) ? a.days : []).map(d => ({ ...d, meals: (Array.isArray(d?.meals) ? d.meals : []).map(m => ({ ...m, kcal: saneKcal(m) })) })) }),
        describe: a => {
            const days = Array.isArray(a.days) ? a.days : [];
            const items = Array.isArray(a.shoppingItems) ? a.shoppingItems : [];
            return `🍽️ Yemek Planı (${days.length} gün)\n${days.map(d => `${dayLabel(d.dateStr)}, ${Math.round(dayKcal(d))} kcal: ${d.meals.map(m => m.name).join(' • ')}`).join('\n')}${items.length ? `\n🛒 Listeye: ${items.join(', ')}` : ''}`;
        },
        async run(a, ctx) {
            const today = formatLocalDateYMD();
            const days = (Array.isArray(a.days) ? a.days : []).slice(0, 7);
            if (!days.length || days.some(d => !ctx.validDateStr(d?.dateStr) || d.dateStr < today)) throw new Error("Plan günleri bugün ya da sonrası olmalı (YYYY-MM-DD).");
            const saved = await savePlanDays(ctx.uid, days);
            // Miktar parantez içinde farklı yazılsa da aynı ürün ikinci kez eklenmez
            const bare = (name) => foldText(name.replace(/\(.*?\)/g, '')).trim();
            const names = (Array.isArray(a.shoppingItems) ? a.shoppingItems : []).filter(i => typeof i === 'string' && i.trim()).map(i => i.trim().slice(0, 100)).slice(0, 50);
            let added = [];
            if (names.length) {
                const seen = new Set((await ctx.readAll("shoppingList")).filter(i => !i.done).map(i => bare(titleOfItem(i))));
                added = names.filter(n => !seen.has(bare(n)) && seen.add(bare(n)));
                const refs = added.map(() => doc(ctx.userCol("shoppingList")));
                const batch = writeBatch(db);
                refs.forEach((ref, i) => batch.set(ref, { title: added[i], done: false, createdAt: serverTimestamp() }));
                if (added.length) {
                    await batch.commit();
                    offerUndo(`${added.length} ürün listeye eklendi`, () => {
                        const back = writeBatch(db);
                        refs.forEach(ref => back.delete(ref));
                        ctx.quietly(back.commit());
                    });
                }
            }
            const goal = (await goalsOf(ctx)).kcal, off = days.map(d => [d.dateStr, Math.round(dayKcal(d))]).filter(([, k]) => Math.abs(k - goal) > goal * 0.1);
            const gap = off.length ? ` Günlük hedef ${goal} kcal; hedeften %10'dan çok sapan günler: ${off.map(([d, k]) => `${d} ${k} kcal`).join(', ')}. Bunu söyle ve düzeltmeyi öner.` : '';
            return `${saved.length} günlük plan kaydedildi.${gap} Kalori ekranındaki takvim düğmesinden açılır.${added.length ? ` Alışveriş listesine ${added.length} ürün eklendi.` : names.length ? ' Malzemeler zaten listedeydi.' : ''}`;
        }
    },
    // ---------- Alanlar arası bağlantılar ----------
    get_connections: {
        description: "Spor, beslenme, su, harcama, esneme, ilaç ve belirti kayıtlarını gün gün eşleştirip aralarındaki farkları hesaplar. 'Spor yaptığım günlerde daha mı iyi besleniyorum', 'baş ağrım neyle ilgili', 'hafta sonu daha mı çok harcıyorum' gibi iki alanı birlikte soran sorularda kullan.",
        props: { days: NUM("Kaç gün (14-90, varsayılan 60)") },
        async run(a, ctx) {
            const count = Math.min(90, Math.max(14, Math.round(num(a.days)) || 60));
            const today = formatLocalDateYMD();
            const start = shiftDate(today, -count);          // bugün yarım olduğu için sayılmaz
            const from = formatLocalDateYMD(start);
            const since = (name) => getDocs(query(ctx.userCol(name), where("dateStr", ">=", from), where("dateStr", "<", today))).then(s => s.docs.map(d => d.data()));
            const [foods, water, workouts, txs, stretch, meds, symptoms] = await Promise.all([
                logsBetween(ctx, "calorieLogs", start, shiftDate(today, 0)), logsBetween(ctx, "waterLogs", start, shiftDate(today, 0)),
                since("workout_logs"), since("finance_transactions"), since("stretch_sessions"), since("meds_logs"), ctx.readAll("meds_symptoms")
            ]);
            const rows = new Map();
            const row = (d) => { if (!rows.has(d)) rows.set(d, {}); return rows.get(d); };
            const add = (d, key, v) => { if (d >= from && d < today) row(d)[key] = (row(d)[key] || 0) + v; };
            foods.forEach(l => { add(logDay(l), 'kcal', num(l.kcal)); add(logDay(l), 'protein', num(l.protein)); });
            water.forEach(l => add(logDay(l), 'su_ml', num(l.amount)));
            workouts.filter(w => w.status === 'completed').forEach(w => add(w.dateStr, 'spor', 1));
            // Sabit giderler günün davranışını göstermez
            txs.filter(t => t.type === 'expense' && !t.subscriptionId).forEach(t => add(t.dateStr, 'harcama', num(t.amount)));
            stretch.forEach(s => add(s.dateStr, 'esneme', 1));
            meds.filter(l => l.status === 'taken').forEach(l => add(l.dateStr, 'alinan_doz', 1));
            symptoms.forEach(s => add(s.dateStr || logDay(s), 'belirti', num(s.severity) || 1));

            // Kayıt girilmeyen gün beslenme ve suda "bilinmiyor"dur; spor, esneme, belirti ve harcamada "yok"tur
            const all = Array.from({ length: count }, (_, i) => formatLocalDateYMD(shiftDate(from, i))).map(d => ({ d, weekend: [0, 6].includes(parseLocalDate(d).getDay()), ...(rows.get(d) || {}) }));
            const has = (key) => all.some(r => r[key] !== undefined);
            const active = all.slice(Math.max(0, all.findIndex(r => rows.has(r.d))));     // ilk kayıttan önceki boş günler sayılmaz
            const unknown = new Set(['kcal', 'protein', 'su_ml']);
            const valueOf = (r, key) => r[key] ?? (unknown.has(key) ? null : 0);
            const measures = ['kcal', 'protein', 'su_ml', 'harcama', 'belirti'].filter(has);
            const split = (title, test) => {
                const parts = measures.map(key => {
                    const [yes, no] = [true, false].map(side => active.filter(r => test(r) === side).map(r => valueOf(r, key)).filter(v => v !== null));
                    if (yes.length < 3 || no.length < 3) return null;
                    const [y, n] = [mean(yes), mean(no)];
                    return `${key}: ${round1(y)} / ${round1(n)}${n ? ` (%${Math.round(((y - n) / n) * 100)})` : ''} [${yes.length}/${no.length} gün]`;
                }).filter(Boolean);
                return parts.length ? `${title}: ${parts.join(', ')}` : null;
            };
            const splits = [
                has('spor') && split('Spor yapılan / yapılmayan gün', r => Boolean(r.spor)),
                has('esneme') && split('Esneme yapılan / yapılmayan gün', r => Boolean(r.esneme)),
                split('Hafta sonu / hafta içi', r => r.weekend)
            ].filter(Boolean);
            const links = [];
            measures.forEach((x, i) => measures.slice(i + 1).forEach(y => {
                if (x === 'kcal' && y === 'protein') return;
                const pairs = active.map(r => [valueOf(r, x), valueOf(r, y)]).filter(p => p[0] !== null && p[1] !== null);
                if (pairs.length < 10) return;
                const r = pearson(pairs);
                if (Math.abs(r) >= 0.3) links.push(`${x} ile ${y}: ${r > 0 ? 'birlikte artıyor' : 'biri artınca öbürü azalıyor'} (r=${r.toFixed(2)}, ${pairs.length} gün)`);
            }));
            if (!splits.length && !links.length) return "Karşılaştırma için yeterli kayıt yok (her grupta en az 3 gün gerekir).";
            return `${from} sonrası, ${active.length} gün. Ortalamalar "ilk / ikinci" sırasıyla.\n${[...splits, links.length ? `İlişkiler: ${links.join(' ; ')}` : 'Günlük değerler arasında belirgin ilişki yok.'].join('\n')}\nBunlar yalnızca birlikte görülen farklardır, neden-sonuç değildir; az günlü grupları kesinmiş gibi anlatma.`;
        }
    },
    // ---------- Bütçe ----------
    get_budgets: {
        description: "Aylık bütçe sınırlarını ve ne kadarının harcandığını okur. 'Market bütçem ne durumda', 'ne kadar harcayabilirim' sorularında kullan.",
        async run(a, ctx) {
            const list = await monthBudgets(ctx);
            return list.length ? list.map(b => `${b.name}: sınır ${ctx.money(b.limit)}, harcanan ${ctx.money(b.spent)} (%${b.pct}), ${b.state === 'over' ? `${ctx.money(b.spent - b.limit)} aşıldı` : `${ctx.money(b.limit - b.spent)} kaldı`}`).join(' ; ') : "Tanımlı bütçe yok.";
        }
    },
    set_budget: {
        description: "Bir harcama türü ya da toplam gider için aylık bütçe sınırı koyar veya değiştirir ('Market için ayda 8000 TL sınır koy').",
        props: { categoryName: STR("Harcama türünün adı; bütün giderler için 'Toplam'"), limit: NUM("Aylık sınır") },
        required: ["categoryName", "limit"],
        describe: (a, ctx) => `🎯 Aylık Bütçe: ${a.categoryName} ${ctx.money(a.limit)}`,
        async run(a, ctx) {
            const limit = num(a.limit);
            if (!(limit > 0 && limit <= 999999999)) throw new Error("Bütçe sınırı sıfırdan büyük olmalı.");
            const target = await budgetTarget(ctx, a.categoryName);
            await setDoc(doc(ctx.userCol(BUDGETS), target.id), { limit, updatedAt: serverTimestamp() });
            const now = (await monthBudgets(ctx)).find(b => b.id === target.id);
            return `${target.name} için aylık sınır ${ctx.money(limit)} oldu.${now ? ` Bu ay: ${budgetText(now, ctx.money)}.` : ''}`;
        }
    },
    delete_budget: {
        description: "Bir bütçe sınırını kaldırır.",
        props: { categoryName: STR("Harcama türünün adı ya da 'Toplam'") },
        required: ["categoryName"],
        describe: a => `🗑️ Bütçeyi Kaldır: ${a.categoryName}`,
        async run(a, ctx) {
            const target = await budgetTarget(ctx, a.categoryName);
            if (!(await ctx.readAll(BUDGETS)).some(b => b.id === target.id)) throw new Error(`${target.name} için bütçe yok.`);
            await deleteWithUndo([doc(ctx.userCol(BUDGETS), target.id)], { label: 'Bütçe silindi' });
            return `${target.name} bütçesi kaldırıldı.`;
        }
    },
    set_savings_goal: {
        description: "Birikim hedefi ekler ya da aynı adlı hedefi değiştirir.",
        props: { name: STR("Ne için (örn. Tatil)"), target: NUM("Hedef tutar"), saved: NUM("Şu an biriken"), dateStr: STR("Ne zamana, YYYY-MM-DD (söylendiyse)") },
        required: ["name", "target"],
        describe: (a, ctx) => `🐷 Birikim Hedefi: ${a.name} ${ctx.money(a.target)}`,
        async run(a, ctx) {
            const old = (await ctx.readAll(GOALS)).find(g => foldText(g.name) === foldText(textOf(a.name)));
            const goal = buildGoal({ name: a.name, target: a.target, saved: given(a.saved) ? a.saved : old?.saved || 0, dateStr: textOf(a.dateStr) || old?.dateStr || '' });
            const ref = old ? doc(ctx.userCol(GOALS), old.id) : doc(ctx.userCol(GOALS));
            await setDoc(ref, { ...goal, ...(old ? {} : { createdAt: serverTimestamp() }), updatedAt: serverTimestamp() }, { merge: true });
            return `${goal.name}: ${goalStatus(goal, ctx.money).text}.`;
        }
    },
    delete_savings_goal: {
        description: "Birikim hedefini siler.",
        props: { name: STR("Hedefin adı") }, required: ["name"],
        describe: a => `🗑️ Birikim Hedefini Sil: ${a.name}`,
        async run(a, ctx) {
            const goal = ctx.findByName(await ctx.readAll(GOALS), a.name, 'birikim hedefi');
            await deleteWithUndo([doc(ctx.userCol(GOALS), goal.id)], { label: 'Hedef silindi' });
            return `'${goal.name}' birikim hedefi silindi.`;
        }
    },
    add_to_savings: {
        description: "Birikim hedefine para ekler; eksi tutar geri alır. Harcama kaydı oluşturmaz.",
        props: { name: STR("Hedefin adı"), amount: NUM("Eklenen tutar") }, required: ["name", "amount"],
        describe: (a, ctx) => `🐷 ${a.name}: ${ctx.money(a.amount)} ekle`,
        async run(a, ctx) {
            const goal = ctx.findByName(await ctx.readAll(GOALS), a.name, 'birikim hedefi');
            if (!num(a.amount)) throw new Error("Geçersiz tutar.");
            const next = buildGoal({ ...goal, saved: num(goal.saved) + num(a.amount) });
            await updateDoc(doc(ctx.userCol(GOALS), goal.id), { saved: next.saved, updatedAt: serverTimestamp() });
            return `${goal.name}: biriken ${ctx.money(next.saved)}. ${goalStatus(next, ctx.money).text}.`;
        }
    },
    get_savings_goals: {
        description: "Birikim hedeflerini, biriken ve kalan tutarla listeler.",
        async run(a, ctx) {
            const list = await ctx.readAll(GOALS);
            return list.length ? list.map(g => { const s = goalStatus(g, ctx.money); return `${g.name}: ${ctx.money(g.saved)} / ${ctx.money(g.target)} (%${s.pct}), ${s.text}`; }).join(' ; ') : "Birikim hedefi yok.";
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
            const avg = (key) => Math.round(dayAverage(rows.map(([d, v]) => [d, v[key]]), today).mean);
            return JSON.stringify({
                period: `${formatLocalDateYMD(from)} .. ${today}`, goals, note: "Ortalamalar kayıt girilen günlerden; bugün bitmediği için ortalamada yok",
                averages: { kcal: avg('kcal'), protein: avg('protein'), carbs: avg('carbs'), fat: avg('fat'), waterMl: avg('waterMl') },
                days: rows.map(([d, v]) => `${d}: ${Math.round(v.kcal)} kcal, P${Math.round(v.protein)} K${Math.round(v.carbs)} Y${Math.round(v.fat)}, ${v.waterMl} ml`)
            });
        }
    },
    search_foods: {
        description: "Kullanıcının kayıtlı besinlerinde ve hazır Türk market ürünlerinde ve sık yenen besinlerin ortalama değerlerinde arar; 100 g/ml başına değerleri, miktar verilirse toplamı da döndürür. 'İki bira kaç kalori' gibi sorularda da kullan.",
        props: { queryText: STR("Aranacak ad (örn. 'yulaf', 'İçim yoğurt')"), amountText: STR("Opsiyonel miktar, kullanıcının söylediği gibi (örn. 'iki', '150 gram')") },
        required: ["queryText"],
        async run(a, ctx) {
            const words = foldText(textOf(a.queryText)).split(/\s+/).filter(Boolean);
            if (!words.length) throw new Error("Aranacak besin adı gerekli.");
            const hit = (name) => { const n = foldText(String(name || '')); return words.every(w => n.includes(w) || (w.length > 4 && n.includes(w.slice(0, -1)))); };   // yoğurt / yoğurdu
            const [own, catalog] = await Promise.all([ctx.readAll("foodLibrary"), loadCatalog().catch(() => [])]);
            const line = (name, kcal, p, c, f, tag) => `${name}: ${num(kcal)} kcal, P${num(p)} K${num(c)} Y${num(f)}${tag}`;
            const known = referenceRows(textOf(a.queryText), textOf(a.amountText), portionsOf(ctx.uid));
            const rows = [
                ...own.filter(f => hit(f.name)).map(f => line(f.name, f.kcal, f.protein, carbsOf(f), fatOf(f), ' (kayıtlı besin)')),
                ...catalog.filter(f => hit(`${f.brand || ''} ${f.productName}`)).map(f => line(`${f.productName}${f.state ? ` (${f.state})` : ''}`, f.caloriesPer100, f.proteinPer100, f.carbsPer100, f.fatPer100, f.status === 'verified' ? '' : ' (~ yaklaşık)'))
            ].slice(0, 15);
            if (known[0]?.startsWith('İSTENEN')) rows.unshift(known.shift());
            rows.push(...known);
            return rows.length ? `100 g/ml değerleri: ${rows.join(' ; ')}` : "Eşleşen besin yok; ortalama değerlerle tahmin et.";
        }
    },
    save_food: {
        description: "Kullanıcının kayıtlı besinlerine yeni besin ekler; Öğün Ekle ekranında görünür. Değerler 100 g/ml içindir. 'Bunu besinlerime kaydet' dendiğinde kullan; yenen öğün için addCalorieLog kullan.",
        props: { name: STR("Besin adı"), kcal: NUM("100 g'da kalori"), protein: NUM("Protein (g)"), carbs: NUM("Karbonhidrat (g)"), fat: NUM("Yağ (g)") },
        required: ["name", "kcal"],
        describe: a => `🥗 Besin Kaydet: ${a.name}, 100 g ${num(a.kcal)} kcal (P${num(a.protein)} K${num(a.carbs)} Y${num(a.fat)})`,
        async run(a, ctx) {
            const name = textOf(a.name, 100), kcal = Math.round(num(a.kcal));
            if (!name || kcal < 0 || kcal > 900) throw new Error("Ad ve 100 g için 0-900 arası kalori gerekli.");
            if ((await ctx.readAll("foodLibrary")).some(f => foldText(f.name || '') === foldText(name))) throw new Error("Bu adda bir besin zaten kayıtlı.");
            const gram = (v) => Math.min(100, Math.max(0, round1(num(v))));
            await addDoc(ctx.userCol("foodLibrary"), { name, kcal, protein: gram(a.protein), karb: gram(a.carbs), yag: gram(a.fat), createdAt: serverTimestamp() });
            return `'${name}' kayıtlı besinlere eklendi.`;
        }
    },
    delete_food: {
        description: "Kayıtlı besinlerden bir besini siler. Günlükteki öğünler etkilenmez.",
        props: { name: STR("Besin adı") }, required: ["name"],
        describe: a => `🗑️ Kayıtlı Besin Sil: ${a.name}`,
        async run(a, ctx) {
            const food = ctx.findByName(await ctx.readAll("foodLibrary"), a.name, 'kayıtlı besin');
            await deleteWithUndo([doc(ctx.userCol("foodLibrary"), food.id)], { label: 'Besin silindi' });
            return `'${food.name}' kayıtlı besinlerden silindi.`;
        }
    },
    update_calorie_log: {
        description: "Günlükteki bir öğünün miktarını, kalorisini ya da adını düzeltir ('biralar 33'lüktü', 'pilav 250 gramdı', 'o 300 kaloriydi'). Kalori yeni miktara göre uygulamada hesaplanır. Silip yeniden ekleme, bunu kullan.",
        props: {
            foodName: STR("Kayıttaki adı"), dateStr: DATE, newName: STR("Ad değişecekse yeni adı"),
            amountText: STR("Doğru TOPLAM miktar, kullanıcının söylediği gibi (örn. \"2 tane 33'lük\", '250 gram')"), grams: NUM("Doğru toplam ağırlık (g/ml)"),
            usual: { type: "BOOLEAN", description: "Kullanıcı bunun her zamanki ölçüsü olduğunu söylediyse true ('benim tabağım hep 250 gram')" },
            kcalPer100: NUM("Yiyecek değiştiyse 100 g/ml'sindeki kalori"), kcal: NUM("Yalnızca kullanıcı kaloriyi kendisi söylediyse")
        },
        required: ["foodName"], instant: true,
        prepare: (a, { sources = [] } = {}) => ({ ...a, _told: sources.includes('kullanici') }),
        describe: a => `✏️ Öğün Düzelt: ${a.foodName}${a.amountText ? `, ${a.amountText}` : ''}${datePart(a)}`,
        async run(a, ctx) {
            const date = dayOf(a, ctx), log = ctx.findByName(await logsOfDay(ctx, "calorieLogs", date), a.foodName, 'öğün');
            const next = correctedLog(log, a, portionsOf(ctx.uid));
            const learned = portionFrom(a.amountText, a.usual === true);
            if (!(next.kcal > 0 && next.kcal <= 6000)) throw new Error("Düzeltme için doğru miktarı ya da kaloriyi sor.");
            if (learned && next.name === log.name && next.kcal === Math.round(num(log.kcal)) && next.amount === Math.round(num(log.amount))) { await savePortion(ctx, next.name, learned); return `Kayıt zaten doğru. Porsiyon öğrenildi: ${portionText({ name: next.name, ...learned })}.`; }
            if (next.name === log.name && next.kcal === Math.round(num(log.kcal)) && next.amount === Math.round(num(log.amount))) throw new Error("Kayıt zaten bu değerlerde. Doğru miktarı ya da kaloriyi sor.");
            const old = Object.fromEntries(Object.keys(next).map(k => [k, log[k] ?? null])), ref = doc(ctx.userCol("calorieLogs"), log.id), diff = next.kcal - num(log.kcal);
            const write = (data, change) => { const batch = writeBatch(db); batch.update(ref, data); batch.set(summaryOf(ctx, date), { caloriesConsumed: increment(change) }, { merge: true }); return batch.commit(); };
            await write(next, diff);
            offerUndo('Öğün düzeltildi', () => ctx.quietly(write(old, -diff)));
            // Kayıt düzeldi; porsiyon yazılamazsa düzeltme yine geçerlidir
            let extra = '';
            if (learned) extra = await savePortion(ctx, next.name, learned).then(() => ` Bundan sonra ${portionText({ name: next.name, ...learned })} sayılacak; bunu söyle.`, () => ' Porsiyon hatırlanamadı.');
            else if (parseAmount(a.amountText || '').grams) extra = " Bu her zamanki ölçüsüyse hatırlayabileceğini kısaca sor; evet derse set_portion çağır.";
            return `${next.name}: ${num(log.amount) || '?'} g, ${num(log.kcal)} kcal iken ${next.amount} g, ${next.kcal} kcal oldu (${date}).${extra}`;
        }
    },
    set_portion: {
        description: "Kullanıcının bir besindeki kendi porsiyonunu hatırlar; sonraki kayıtlarda miktar buna göre hesaplanır ('benim biram hep 33'lük', 'bir tabak pilavım 250 gram'). Eski kayıtlar değişmez.",
        props: { foodName: STR("Besinin yalın adı"), amountText: STR("Bir tanesinin ya da bir biriminin ölçüsü, birimiyle (örn. \"33'lük\", 'tabak 250 gram')") },
        required: ["foodName", "amountText"], instant: true,
        describe: a => `📏 Porsiyon: ${a.foodName}, ${a.amountText}`,
        async run(a, ctx) {
            const name = textOf(a.foodName, 80), p = portionFrom(a.amountText, true);
            if (!name || !p) throw new Error("Bir tanesinin kaç gram ya da ml olduğunu sor.");
            const { ref, old } = await savePortion(ctx, name, p);
            offerUndo('Porsiyon kaydedildi', () => ctx.quietly((old ? setDoc(ref, { name: old.name, unit: old.unit, grams: old.grams, updatedAt: serverTimestamp() }) : deleteDoc(ref)).then(() => loadPortions(ctx.uid)).then(ctx.contextChanged)));
            return `Porsiyon kaydedildi: ${portionText({ name, ...p })}${old ? ` (önceden ${old.grams})` : ''}.`;
        }
    },
    get_portions: {
        description: "Kullanıcının öğrenilmiş porsiyonlarını listeler.",
        async run(a, ctx) { const list = await loadPortions(ctx.uid); return list.length ? list.map(portionText).join(' ; ') : "Kayıtlı porsiyon yok; genel ölçüler kullanılıyor."; }
    },
    delete_portion: {
        description: "Öğrenilmiş porsiyonu unutur, genel ölçüye döner ('bira porsiyonumu unut').",
        props: { foodName: STR("Besinin adı") }, required: ["foodName"],
        describe: a => `🗑️ Porsiyonu Unut: ${a.foodName}`,
        async run(a, ctx) {
            const list = (await loadPortions(ctx.uid)).filter(p => sameFood(p.name, textOf(a.foodName)));
            if (!list.length) throw new Error("Bu besin için kayıtlı porsiyon yok.");
            const refresh = () => loadPortions(ctx.uid).then(ctx.contextChanged);
            await deleteWithUndo(list.map(p => doc(ctx.userCol(PORTIONS), p.id)), { label: 'Porsiyon silindi', onUndo: refresh });
            await refresh();
            return `Unutuldu: ${list.map(portionText).join(', ')}.`;
        }
    },
    get_real_energy: {
        description: "Kullanıcının gerçekte günde kaç kalori yaktığını, yazdığı öğünler ve kilo değişiminden hesaplar ve kalori hedefi önerir. 'Gerçekte kaç kalori yakıyorum', 'hedefim doğru mu', 'neden kilo veremiyorum' sorularında kullan.",
        async run(a, ctx) { return energyText(await readEnergy(ctx.uid)); }
    },
    get_suspect_meals: {
        description: "Geçmiş öğün kayıtlarında kalorisi miktarına ya da makrolarına uymayanları bulur; hiçbir şeyi değiştirmez. 'Kalori kayıtlarımı kontrol et', 'yanlış girilen var mı' sorularında kullan. Düzeltme için kullanıcının onayından sonra update_calorie_log çağır.",
        props: { days: NUM("Kaç gün geriye (varsayılan 30, en fazla 90)") },
        async run(a, ctx) {
            const days = Math.min(90, Math.max(1, Math.round(num(a.days)) || 30)), today = formatLocalDateYMD();
            const logs = await logsBetween(ctx, "calorieLogs", shiftDate(today, 1 - days), shiftDate(today, 1)), bad = suspectLogs(logs);
            if (!bad.length) return `Son ${days} günde ${logs.length} kayıt incelendi, belirgin tutarsızlık yok.`;
            return `Son ${days} günde ${logs.length} kayıttan ${bad.length} tanesi şüpheli: ${bad.slice(0, 20).map(({ log, why }) => `${logDay(log)} ${foodLine(log)}: ${why}`).join(' ; ')}. Listele, doğru miktarı sor, onay gelince update_calorie_log ile düzelt.`;
        }
    },
    get_calculation: {
        description: "Dört işlem, yüzde ve iki tarih arası gün sayısını kesin hesaplar. Yanıtta toplama, çarpma, yüzde, bölüşme ya da 'kaç gün' hesabı gerekiyorsa kafadan yapma, bunu çağır.",
        props: { expression: STR("İşlem (örn. '(1250*3+400)/2', '1800*%20'). Binlik ayırıcı yazma."), from: STR("Gün sayısı için ilk tarih (YYYY-MM-DD)"), to: STR("Gün sayısı için son tarih (YYYY-MM-DD)") },
        async run(a) {
            const out = [];
            if (textOf(a.expression, 300)) out.push(`${textOf(a.expression, 300)} = ${evaluate(a.expression)}`);
            if (a.from && a.to) out.push(`${a.from} ile ${a.to} arası ${daysBetween(a.from, a.to)} gün`);
            if (!out.length) throw new Error("İşlem ya da iki tarih gerekli.");
            return out.join(' ; ');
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
            await removeDayLog(ctx, { col: "calorieLogs", log, date, field: 'caloriesConsumed', sumField: 'kcal', amount: num(log.kcal), label: 'Öğün silindi' });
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
            await removeDayLog(ctx, { col: "waterLogs", log, date, field: 'waterAmount', sumField: 'amount', amount: num(log.amount), label: 'Su kaydı silindi' });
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
            const fresh = names.filter(n => !waiting.has(foldText(n)) && waiting.add(foldText(n)));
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
    update_subscription: {
        description: "Var olan aylık sabit gideri düzeltir (ad, tutar, ayın günü, harcama türü, ödeme yöntemi). 'Netflix 300 lira oldu' dendiğinde silip yeniden ekleme, bunu kullan. Geçmişte ürettiği işlemler değişmez.",
        props: { title: STR("Sabit giderin adı"), newTitle: STR("Yeni ad"), newAmount: NUM("Yeni aylık tutar"), dayOfMonth: NUM("Yeni gün (1-31)"), categoryName: STR("Yeni harcama türü"), paymentMethodName: STR("Yeni ödeme yöntemi") },
        required: ["title"],
        describe: (a, ctx) => `🔁 Sabit Gider Düzelt: ${a.title} → ${[a.newTitle, given(a.newAmount) && ctx.money(a.newAmount), given(a.dayOfMonth) && `ayın ${a.dayOfMonth}. günü`, a.categoryName, a.paymentMethodName].filter(Boolean).join(', ')}`,
        async run(a, ctx) {
            const sub = ctx.findByName(await ctx.readAll("finance_subscriptions"), a.title, 'sabit gider', 'title');
            const next = {};
            if (textOf(a.newTitle)) next.title = textOf(a.newTitle);
            if (given(a.newAmount)) { if (!(num(a.newAmount) > 0)) throw new Error("Geçersiz tutar."); next.amount = num(a.newAmount); }
            if (given(a.dayOfMonth)) { const d = Math.round(num(a.dayOfMonth)); if (d < 1 || d > 31) throw new Error("Gün 1-31 arasında olmalı."); next.dayOfMonth = d; }
            if (textOf(a.categoryName)) next.categoryId = ctx.findByName(await ctx.readAll("finance_categories"), a.categoryName, 'harcama türü').id;
            if (textOf(a.paymentMethodName)) next.paymentMethodId = ctx.findByName(await ctx.readAll("finance_payment_methods"), a.paymentMethodName, 'ödeme yöntemi').id;
            if (!Object.keys(next).length) throw new Error("Değişecek alan belirtilmedi.");
            await updateDoc(doc(ctx.userCol("finance_subscriptions"), sub.id), { ...next, updatedAt: serverTimestamp() });
            return `'${next.title || sub.title}' sabit gideri güncellendi.`;
        }
    },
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
            if (next.status) Object.assign(next, finishMark(book.status, next.status));
            batch.update(doc(ctx.userCol("books"), book.id), { ...next, updatedAt: serverTimestamp() });
            batch.set(summaryOf(ctx, formatLocalDateYMD()), summarizeBooks(ctx)(books.map(b => b.id === book.id ? { ...b, ...next, updatedAt: new Date() } : b)), { merge: true });
            await batch.commit();
            return `'${next.title || book.title}' güncellendi.`;
        }
    },
    set_book_goal: {
        description: "Bu yıl okunacak kitap hedefini değiştirir; 0 hedefi kaldırır.",
        props: { books: NUM("Kitap sayısı, 0 ile 500") }, required: ["books"],
        describe: a => `🎯 Yıllık Kitap Hedefi: ${a.books}`,
        async run(a, ctx) {
            const n = Math.round(Number(a.books));
            if (!(n >= 0 && n <= 500)) throw new Error("Hedef 0 ile 500 arasında olmalı.");
            await setDoc(readingRef(ctx.uid, 'goal'), { books: n, updatedAt: serverTimestamp() }, { merge: true });
            return n ? `Yıllık hedef ${n} kitap oldu.` : 'Yıllık kitap hedefi kaldırıldı.';
        }
    },
    get_book_marks: {
        description: "Uygulamada okunan kitaplarda altı çizilen yerler ve yanlarına yazılan notlar.",
        props: { title: STR("Opsiyonel: kitabın adı") },
        async run(a, ctx) {
            const books = await ctx.readAll("books"), list = (textOf(a.title) ? [ctx.findByName(books.map(b => ({ ...b, name: b.title })), a.title, 'kitap')] : books).filter(b => b.marks?.length);
            return list.length ? list.map(b => `${b.title}: ${b.marks.slice(-25).map(m => `"${textOf(m.text, 240)}"${m.note ? ` (not: ${textOf(m.note, 160)})` : ''}`).join(' | ')}`).join('\n').slice(0, 8000) : 'Altı çizilmiş yer yok.';
        }
    },
    get_reading_stats: {
        description: "Son 7 günde okunan sayfa, okuma hızı, okunan kitabın tahmini bitişi ve yıllık kitap hedefi.",
        async run(a, ctx) {
            const now = new Date(), books = await ctx.readAll("books"), docs = Object.fromEntries((await ctx.readAll("reading_days")).map(d => [d.id, d]));
            const s = readingStats(Object.fromEntries(Object.entries(docs).map(([k, d]) => [k, d.days || {}])), now), year = String(now.getFullYear());
            const book = pickActiveBook(books, getLastActiveBookId(ctx.uid)), end = book && finishEstimate(book, s.perDay, now), done = books.filter(b => b.status === 'finished' && String(b.finishedAt || '').startsWith(year)).length;
            return [`Son 7 günde ${s.weekPages} sayfa`, `günde ortalama ${round1(s.perDay)} sayfa`, end && `'${book.title}' bu hızla ${formatLocalDateYMD(end.date)} civarı biter`, `${year} yılında biten kitap: ${done}${docs.goal?.books ? ` (hedef ${docs.goal.books})` : ''}`].filter(Boolean).join('; ');
        }
    },

    // ---------- Ödevler ----------
    add_task: {
        description: "Ödev ya da teslim tarihi ekler (örn. 'cumaya makale özeti var'). Bir hafta ve bir gün kala hatırlatma kendiliğinden kurulur; ayrıca add_reminder çağırma.",
        props: { title: STR("Ödevin adı"), course: STR("Ders adı"), dueDate: STR("Teslim tarihi, YYYY-MM-DD"), dueTime: STR("Teslim saati, SS:DD (söylendiyse)"), steps: LIST("Küçük adımlar (kullanıcı söylediyse ya da istediyse)"), note: STR("Not") },
        required: ["title", "dueDate"], instant: true,
        describe: a => `📝 Ödev: ${a.title} (${a.dueDate})`,
        async run(a, ctx) {
            const task = { ...buildTask(a), done: false, doneAt: null }, ref = doc(ctx.userCol("tasks")), batch = writeBatch(db);
            batch.set(ref, { ...task, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
            const set = syncTaskReminders(batch, ctx.uid, ref.id, task);
            await batch.commit();
            remindersChanged();
            offerUndo('Ödev eklendi', () => {
                const back = writeBatch(db);
                back.delete(ref);
                syncTaskReminders(back, ctx.uid, ref.id, null);
                ctx.quietly(back.commit().then(remindersChanged));
            });
            return `Eklendi: ${task.title}, ${dueText(task)} (${leftText(task)}). ${set ? `${set} hatırlatma kuruldu.` : 'Teslime az kaldığı için hatırlatma kurulmadı.'}${set && !pushOn(ctx.uid) ? ' Uygulama kapalıyken bildirim için Hatırlatıcılar ekranındaki ayar açılmalı.' : ''}`;
        }
    },
    list_tasks: {
        description: "Ödevleri teslim tarihine göre, adımlarıyla listeler.",
        props: { includeDone: { type: "BOOLEAN", description: "Bitenler de gelsin mi" } },
        async run(a, ctx) {
            const list = (await ctx.readAll("tasks")).filter(t => t.dueDate && (a.includeDone || !t.done)).sort(byDue).slice(0, 40);
            return list.length ? list.map(t => `${t.title}${t.course ? ` (${t.course})` : ''}: ${dueText(t)}, ${t.done ? 'bitti' : leftText(t)}${t.steps?.length ? `, adımlar: ${t.steps.map(s => `${s.t}${s.done ? ' ✓' : ''}`).join(', ')}` : ''}`).join(' ; ') : "Kayıtlı ödev yok.";
        }
    },
    update_task: {
        description: "Ödevi değiştirir, bir adımını işaretler ya da ödevi bitti olarak işaretler.",
        props: { title: STR("Ödevin şu anki adı"), newTitle: STR("Yeni ad"), course: STR("Ders"), dueDate: STR("Yeni teslim tarihi, YYYY-MM-DD"), dueTime: STR("Yeni teslim saati, SS:DD"), addSteps: LIST("Eklenecek adımlar"), doneStep: STR("Tamamlanan adımın adı"), done: { type: "BOOLEAN", description: "Ödev bitti mi" } },
        required: ["title"],
        describe: a => `📝 Ödev Düzelt: ${a.title}${a.done ? ' → bitti' : a.dueDate ? ` → ${a.dueDate}` : ''}`,
        async run(a, ctx) {
            const old = ctx.findByName(await ctx.readAll("tasks"), a.title, 'ödev', 'title'), steps = (old.steps || []).map(s => ({ ...s }));
            const step = textOf(a.doneStep) ? ctx.findByName(steps, a.doneStep, 'adım', 't') : null, worked = Boolean(step && !step.done);
            if (step) step.done = true;
            const task = { ...buildTask({ ...old, title: textOf(a.newTitle) || old.title, course: textOf(a.course) || old.course, dueDate: textOf(a.dueDate) || old.dueDate, dueTime: textOf(a.dueTime) || old.dueTime, steps: [...steps, ...(Array.isArray(a.addSteps) ? a.addSteps : [])] }), done: typeof a.done === 'boolean' ? a.done : Boolean(old.done) };
            task.doneAt = task.done ? old.doneAt || formatLocalDateYMD() : null;
            const batch = writeBatch(db);
            batch.update(doc(ctx.userCol("tasks"), old.id), { ...task, ...(worked && { workedAt: formatLocalDateYMD() }), updatedAt: serverTimestamp() });
            syncTaskReminders(batch, ctx.uid, old.id, task);
            await batch.commit();
            remindersChanged();
            return `'${task.title}' ${task.done ? 'bitti olarak işaretlendi' : `güncellendi: ${dueText(task)}, ${leftText(task)}`}.`;
        }
    },
    delete_task: {
        description: "Ödevi ve hatırlatmalarını siler.",
        props: { title: STR("Ödevin adı") }, required: ["title"],
        describe: a => `🗑️ Ödev Sil: ${a.title}`,
        async run(a, ctx) {
            const task = ctx.findByName(await ctx.readAll("tasks"), a.title, 'ödev', 'title');
            await deleteWithUndo([doc(ctx.userCol("tasks"), task.id)], { label: 'Ödev silindi', extra: b => syncTaskReminders(b, ctx.uid, task.id, null), undoExtra: b => syncTaskReminders(b, ctx.uid, task.id, task), onUndo: remindersChanged });
            remindersChanged();
            return `'${task.title}' silindi.`;
        }
    },

    // ---------- Günlük görevler, odak, karne ----------
    get_daily_quests: {
        description: "Bugünün günlük görevleri, hangilerinin bittiği ve seri. Görevler kayıtlardan kendiliğinden tamamlanır, elle işaretlenmez.",
        async run(a, ctx) { return (await import("./quests.js")).questSummary(ctx.uid); }
    },
    start_focus: {
        description: "Odak sayacını başlatır ('25 dakika makaleye çalışacağım'); sohbet kapanır. Ödev ya da kitap adı söylendiyse süre ona yazılır.",
        props: { minutes: NUM("Dakika (söylenmediyse 25)"), target: STR("Ödevin ya da kitabın adı") },
        instant: true,
        describe: a => `⏱️ Odak: ${a.minutes || 25} dk${a.target ? `, ${a.target}` : ''}`,
        async run(a, ctx) {
            const length = Math.round(num(a.minutes)) || 25, name = textOf(a.target);
            if (length < 1 || length > 180) throw new Error("Süre 1 ile 180 dakika arasında olmalı.");
            let next = {};
            if (name) {
                const all = [...(await ctx.readAll("tasks")).filter(t => !t.done).map(t => ({ type: 'task', id: t.id, label: t.title, course: t.course || '' })), ...(await ctx.readAll("books")).filter(b => b.status === 'reading').map(b => ({ type: 'book', id: b.id, label: b.title, course: '' }))];
                next = all.find(t => foldText(`${t.label} ${t.course}`).includes(foldText(name))) || { type: 'free', label: name };
            }
            await openView(ctx, 'view-focus');
            const { chooseFocus } = await import("./focus.js");
            if (!chooseFocus(next, { length, begin: true })) throw new Error("Zaten süren bir sayaç var.");
            return `${length} dakikalık sayaç başladı${next.label ? `: ${next.label}` : ''}.`;
        }
    },
    control_focus: {
        description: "Süren odak sayacını duraklatır, sürdürür ya da bitirip kaydeder; Odak ekranı açılır.",
        props: { action: ONE_OF(Object.keys(FOCUS_ACTS), "pause: duraklat, resume: sürdür, finish: bitir") }, required: ["action"], instant: true,
        describe: a => `⏱️ Odak sayacını ${FOCUS_ACTS[a.action] || a.action}`,
        async run(a, ctx) {
            if (!FOCUS_ACTS[a.action]) throw new Error("Geçersiz işlem.");
            await openView(ctx, 'view-focus');
            const said = await (await import("./focus.js")).controlFocus(a.action);
            if (!said) throw new Error("Süren bir sayaç yok.");
            return said;
        }
    },
    delete_focus_session: {
        description: "Kayıtlı bir odak çalışmasını siler. Hangisi olduğu söylenmediyse o günün son çalışması.",
        props: { dateStr: DATE, target: STR("Ödevin, kitabın ya da dersin adı"), minutes: NUM("Dakikası (aynı gün birden çoksa)") },
        describe: a => `🗑️ Odak Çalışmasını Sil: ${a.target || 'son çalışma'}${a.minutes ? `, ${a.minutes} dk` : ''}${datePart(a)}`,
        async run(a, ctx) {
            const date = dayOf(a, ctx), name = foldText(textOf(a.target)), when = (s) => Number(String(s.id).slice(2)) || toMillisSafe(s.createdAt);
            const list = (await getDocs(query(ctx.userCol("focus_sessions"), where("dateStr", "==", date)))).docs.map(d => ({ id: d.id, ...d.data() }))
                .filter(s => (!name || foldText(`${s.label || ''} ${s.course || ''}`).includes(name)) && (!num(a.minutes) || num(s.minutes) === num(a.minutes))).sort((x, y) => when(x) - when(y));
            const hit = list.at(-1);
            if (!hit) throw new Error(`${date} günü için böyle bir çalışma yok.`);
            await deleteWithUndo([doc(ctx.userCol("focus_sessions"), hit.id)], { label: 'Çalışma silindi' });
            return `Silindi: ${date}, ${hit.label || 'Serbest çalışma'}, ${num(hit.minutes)} dakika.`;
        }
    },
    set_daily_quests: {
        description: "Günlük görev tercihlerini değiştirir: görev kapatma ve açma, okuma ve odak hedefi.",
        props: {
            off: { type: "ARRAY", items: { type: "STRING", enum: Object.keys(QUESTS) }, description: "Kapatılacak görevler (water su, meals öğün, read okuma, english İngilizce, move spor, task ödev, focus odak, sleep uyku)" },
            on: { type: "ARRAY", items: { type: "STRING", enum: Object.keys(QUESTS) }, description: "Açılacak görevler" },
            pages: NUM("Günlük okuma hedefi, 5 ile 200 sayfa"), focus: NUM("Günlük odak hedefi, 10 ile 240 dakika")
        },
        describe: a => {
            const names = (list) => [].concat(list || []).filter(id => QUESTS[id]).map(id => ({ read: 'okuma', english: 'İngilizce', focus: 'odak' })[id] || QUESTS[id].name).join(', ');
            return `🚩 Günlük Görevler: ${[names(a.off) && `kapat: ${names(a.off)}`, names(a.on) && `aç: ${names(a.on)}`, num(a.pages) && `okuma ${a.pages} sayfa`, num(a.focus) && `odak ${a.focus} dk`].filter(Boolean).join('; ')}`;
        },
        async run(a, ctx) {
            const ids = (list) => [].concat(list || []).filter(id => QUESTS[id]), change = { off: ids(a.off), on: ids(a.on), pages: num(a.pages), focus: num(a.focus) };
            if (!change.off.length && !change.on.length && !change.pages && !change.focus) throw new Error("Neyin değişeceği söylenmedi.");
            return (await import("./quests.js")).changeQuests(ctx.uid, change);
        }
    },
    // ---------- Dostlar ----------
    get_pals: {
        description: "Evde yaşayan kurgu dostların (evcil canlılar) durumu: adları, boyları, açlıkları, kalan mama ve sevgi, sahiplenilebilecekler.",
        async run(a, ctx) { return (await import("./pals.js")).palSummary(ctx.uid); }
    },
    care_pal: {
        description: "Bir dostu besler ya da sever; ikisi de onu büyütür. Mama ve sevgi yalnızca biten günlük görevlerden gelir, hak yoksa yapılamaz.",
        props: { what: { type: "STRING", enum: ["food", "love"], description: "food besle, love sev" }, name: STR("Dostun adı; söylenmediyse boş bırak"), count: NUM("Kaç mama ya da sevgi, söylenmediyse 1") },
        required: ["what"], instant: true,
        describe: a => `🐾 ${a.what === 'love' ? 'Dostunu Sev' : 'Dostunu Besle'}${a.name ? `: ${a.name}` : ''}`,
        async run(a, ctx) {
            const r = await (await import("./pals.js")).carePal(ctx.uid, a.what === 'love' ? 'love' : 'food', { name: a.name, count: num(a.count) || 1 });
            return `${r.name} ${a.what === 'love' ? `${r.n} kez sevildi` : `${r.n} mama yedi`}. ${r.grew ? `Büyüdü, artık ${r.grew}! ` : ''}Kalan ${a.what === 'love' ? 'sevgi' : 'mama'}: ${r.left}.`;
        }
    },
    adopt_pal: {
        description: "Yeni bir dost sahiplendirir. Kilitli olanlar biten görev sayısıyla açılır.",
        props: { kind: { type: "STRING", enum: Object.keys(PALS), description: Object.entries(PALS).map(([id, k]) => `${id}: ${k.name}`).join(', ') }, name: STR("Verilecek ad; söylenmediyse boş bırak") },
        required: ["kind"],
        describe: a => `🐾 Dost Sahiplen: ${PALS[a.kind]?.name || ''}${a.name ? ` (adı ${a.name})` : ''}`,
        async run(a, ctx) {
            if (!PALS[a.kind]) throw new Error("Böyle bir dost türü yok.");
            return `${await (await import("./pals.js")).adoptPal(ctx.uid, a.kind, a.name)} artık yanında.`;
        }
    },
    update_pal: {
        description: "Dostun adını değiştirir ya da onu ana sayfada Tını'nın yanına getirir.",
        props: { name: STR("Dostun şimdiki adı"), new_name: STR("Yeni adı"), show: { type: "BOOLEAN", description: "true ise ana sayfada bu dost görünür" } },
        describe: a => `🐾 Dost: ${a.name || ''}${a.new_name ? `, yeni adı ${a.new_name}` : ''}${a.show ? ', ana sayfaya gelsin' : ''}`,
        async run(a, ctx) { return `${await (await import("./pals.js")).changePal(ctx.uid, { name: a.name, newName: a.new_name, show: a.show === true })} güncellendi.`; }
    },
    get_focus_stats: {
        description: "Odak sayacıyla çalışılan süre: derslere ve kitaplara göre toplam.",
        props: { days: NUM("Kaç gün geriye (varsayılan 7, en fazla 90)") },
        async run(a, ctx) {
            const { byLabel, minutesText } = await import("./focus-log.js"), days = Math.min(90, Math.max(1, Math.round(num(a.days)) || 7)), since = formatLocalDateYMD(shiftDate(formatLocalDateYMD(), 1 - days));
            const list = (await getDocs(query(ctx.userCol("focus_sessions"), where("dateStr", ">=", since)))).docs.map(d => d.data());
            return list.length ? `Son ${days} günde ${minutesText(list.reduce((n, s) => n + num(s.minutes), 0))}, ${list.length} çalışma. ${byLabel(list).map(g => `${g.label}: ${minutesText(g.minutes)}`).join(' ; ')}` : `Son ${days} günde odak kaydı yok.`;
        }
    },
    get_monthly_report: {
        description: "Bir ayın karnesi: harcama, uyku, okuma, spor, kilo, çalışma, İngilizce, su ve kalorinin önceki ayla karşılaştırması. 'Bu ayım nasıl geçti', 'karnemi değerlendir' gibi aylık sorularda kullan.",
        props: { month: STR("Ay, YYYY-AA (söylenmediyse bu ay)") },
        async run(a, ctx) {
            const now = formatLocalDateYMD().slice(0, 7), month = textOf(a.month) || now;
            if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > now) throw new Error("Ay YYYY-AA biçiminde ve en geç bu ay olmalı.");
            const [{ readReport }, { reportText }] = await Promise.all([import("./report.js"), import("./report-core.js")]), r = await readReport(ctx.uid, month);
            return r.sections.length ? `${month}${r.running ? ` (ay sürüyor, ilk ${r.day} gün geçen ayın aynı günleriyle)` : ''}:\n${reportText(r)}` : "Bu ay için kayıt yok.";
        }
    },

    // ---------- Vücut ve uyku ----------
    log_body_measure: {
        description: "Kilo ya da ölçüyü geçmiş bir güne yazar. Bugünkü değer için update_profile_data yeterlidir, o da geçmişe eklenir.",
        props: { dateStr: DATE, weight: NUM("Kilo (kg)"), waist: NUM("Bel (cm)"), neck: NUM("Boyun (cm)"), hip: NUM("Kalça (cm)") },
        describe: a => `⚖️ Ölçü: ${Object.entries(MEASURES).filter(([k]) => given(a[k])).map(([k, m]) => `${m.label} ${a[k]} ${m.unit}`).join(', ')}${datePart(a)}`,
        async run(a, ctx) {
            const date = dayOf(a, ctx);
            if (!await logMeasures(ctx.uid, a, date)) throw new Error("Geçerli bir ölçü verilmedi.");
            return `${date} günü için ölçü kaydedildi.`;
        }
    },
    log_sleep: {
        description: "Uyku kaydeder. Tarih, uyanılan gündür.",
        props: { from: STR("Yatış saati, SS:DD"), to: STR("Kalkış saati, SS:DD"), dateStr: DATE, quality: NUM("1 kötü, 2 orta, 3 iyi (söylendiyse)") },
        required: ["from", "to"], instant: true,
        describe: a => `😴 Uyku: ${a.from} ile ${a.to} arası${datePart(a)}`,
        async run(a, ctx) {
            const date = dayOf(a, ctx), data = sleepFields(a.from, a.to, a.quality), ref = doc(ctx.userCol("body_logs"), date), old = (await getDoc(ref)).data();
            await setDoc(ref, { dateStr: date, ...data, updatedAt: serverTimestamp() }, { merge: true });
            offerUndo('Uyku kaydedildi', () => ctx.quietly(old ? setDoc(ref, old) : deleteDoc(ref)));
            return `Kaydedildi: ${date}, ${sleepText(data.sleepMin)} uyku.`;
        }
    },
    delete_body_record: {
        description: "Bir günün kilo ve ölçü kaydını ya da uyku kaydını siler. Ötekine dokunmaz.",
        props: { kind: ONE_OF(['measure', 'sleep'], "measure: kilo ve ölçüler, sleep: uyku"), dateStr: DATE }, required: ["kind"],
        describe: a => `🗑️ ${a.kind === 'sleep' ? 'Uyku' : 'Kilo ve Ölçü'} Kaydını Sil${datePart(a) || ' [bugün]'}`,
        async run(a, ctx) {
            if (!['measure', 'sleep'].includes(a.kind)) throw new Error("Ölçü mü uyku mu olduğu belli değil.");
            const date = dayOf(a, ctx), ref = doc(ctx.userCol("body_logs"), date), old = (await getDoc(ref)).data(), sleep = a.kind === 'sleep';
            const mine = sleep ? SLEEP_FIELDS : Object.keys(MEASURES), other = sleep ? Object.keys(MEASURES) : SLEEP_FIELDS, has = (keys) => keys.some(k => given(old?.[k]));
            if (!has(mine)) throw new Error(`${date} günü için böyle bir kayıt yok.`);
            await (has(other) ? updateDoc(ref, { ...Object.fromEntries(mine.map(k => [k, deleteField()])), updatedAt: serverTimestamp() }) : deleteDoc(ref));
            offerUndo('Kayıt silindi', () => ctx.quietly(setDoc(ref, old)));
            return `${date} gününün ${sleep ? 'uyku' : 'kilo ve ölçü'} kaydı silindi.${sleep ? '' : ' Profildeki güncel değer değişmedi.'}`;
        }
    },
    get_body_history: {
        description: "Kilo, bel, boyun, kalça ve uyku kayıtlarının geçmişi.",
        props: { days: NUM("Kaç gün geriye (varsayılan 60, en fazla 365)") },
        async run(a, ctx) {
            const since = formatLocalDateYMD(shiftDate(formatLocalDateYMD(), -Math.min(365, Math.max(1, Math.round(num(a.days)) || 60))));
            const logs = (await getDocs(query(ctx.userCol("body_logs"), where("dateStr", ">=", since), orderBy("dateStr")))).docs.map(d => d.data());
            return logs.length ? [...bodyStats(logs), ''].join('\n') + logs.map(l => `${l.dateStr}: ${[...Object.entries(MEASURES).filter(([k]) => l[k]).map(([k, m]) => `${m.label} ${l[k]} ${m.unit}`), l.sleepMin && `uyku ${sleepText(l.sleepMin)}`].filter(Boolean).join(', ')}`).join(' ; ') : "Bu aralıkta kilo, ölçü ya da uyku kaydı yok.";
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
    delete_workout: {
        description: "Kayıtlı bir antrenmanı geçmişten siler. Hareket rekorları ayrı tutulur, onun için delete_exercise_progress.",
        props: { dateStr: DATE, name: STR("Antrenmanın ya da günün adı (aynı gün birden çoksa)") },
        describe: a => `🗑️ Antrenman Kaydını Sil${a.name ? `: ${a.name}` : ''}${datePart(a) || ' [bugün]'}`,
        async run(a, ctx) {
            await aiEnsureWorkoutLoaded();
            const date = dayOf(a, ctx), splits = aiGetSplits(), name = foldText(textOf(a.name));
            const all = (await getDocs(query(ctx.userCol("workout_logs"), where("dateStr", "==", date)))).docs.map(d => ({ id: d.id, ...d.data() })).filter(w => w.status === 'completed')
                .map(w => ({ id: w.id, name: splits.find(s => s.id === w.splitId)?.days?.find(d => d.id === w.dayId)?.name || w.dayName || 'Antrenman' }));
            const list = name ? all.filter(w => foldText(w.name).includes(name)) : all;
            if (!list.length) throw new Error(`${date} günü için böyle bir antrenman yok.${all.length ? ` O gün: ${all.map(w => w.name).join(', ')}.` : ''}`);
            if (list.length > 1) throw new Error(`O gün birden çok antrenman var, hangisi olduğunu sor: ${list.map(w => w.name).join(', ')}.`);
            await deleteWithUndo([doc(ctx.userCol("workout_logs"), list[0].id)], { label: 'Antrenman silindi' });
            return `${date} günündeki '${list[0].name}' silindi. Hareket rekorları değişmedi.`;
        }
    },
    delete_exercise_progress: {
        description: "Bir hareketin ilerleme geçmişini ve rekorunu siler.",
        props: { name: STR("Hareketin adı") }, required: ["name"],
        describe: a => `🗑️ Hareket İlerlemesini Sil: ${a.name}`,
        async run(a, ctx) { return `'${await aiDeleteProgress(list => ctx.findByName(list, a.name, 'hareket'))}' ilerlemesi silindi.`; }
    },
    reset_challenge: {
        description: "100 Şınav, 100 Mekik ya da 50 Barfiks programının ilerlemesini sıfırlar; yeniden başlamak için sonra start_challenge gerekir.",
        props: { type: ONE_OF(Object.keys(CHALLENGE_CONFIGS), "pushup şınav, situp mekik, pullup barfiks") }, required: ["type"],
        describe: a => `🗑️ İlerlemeyi Sıfırla: ${CHALLENGE_CONFIGS[a.type]?.title || a.type}`,
        async run(a, ctx) {
            const cfg = CHALLENGE_CONFIGS[a.type], ref = cfg && doc(ctx.userCol("challenges"), cfg.id);
            if (!cfg) throw new Error("Geçersiz program.");
            if (!(await getDoc(ref)).exists()) throw new Error(`${cfg.title} programı başlatılmamış.`);
            await deleteWithUndo([ref], { label: 'İlerleme sıfırlandı' });
            return `${cfg.title} ilerlemesi sıfırlandı.`;
        }
    },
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
    start_workout: {
        description: "Kayıtlı programdaki bir günü canlı antrenman olarak açar; sohbet kapanır. 'Antrenmanı başlat', 'bugünkü antrenmanı aç' dendiğinde kullan. Program ve gün boşsa aktif programın sıradaki seçili günü açılır.",
        props: { program_name: STR("Program adı"), day_name: STR("Gün adı") }, instant: true,
        describe: a => `🏋️ Antrenmanı Başlat${a.day_name ? `: ${a.day_name}` : ''}`,
        async run(a, ctx) {
            await aiEnsureWorkoutLoaded();
            const splits = aiGetSplits();
            if (!splits.length) throw new Error("Kayıtlı program yok. Önce program kurulmalı.");
            const saved = localStorage.getItem(`miz_activeSplit_${ctx.uid}`);
            const split = textOf(a.program_name) ? ctx.findByName(splits, a.program_name, 'program')
                : textOf(a.day_name) && !(splits.find(s => s.id === saved)?.days || []).some(d => foldText(d.name).includes(foldText(a.day_name))) ? splits.find(s => (s.days || []).some(d => foldText(d.name).includes(foldText(a.day_name)))) || splits[0]
                : splits.find(s => s.id === saved) || splits[0];
            const days = split.days || [];
            const day = textOf(a.day_name) ? ctx.findByName(days, a.day_name, 'gün') : days.find(d => d.id === localStorage.getItem(`miz_activeDay_${ctx.uid}`)) || days[0];
            if (!day?.exercises?.length) throw new Error("Bu günde hareket yok. Önce hareket eklenmeli.");
            await openView(ctx, 'view-workout');
            await aiStartWorkout(split.id, day.id);
            return `${split.name}, ${day.name} antrenmanı açıldı (${day.exercises.length} hareket).`;
        }
    },
    log_workout: {
        description: "Kullanıcının yaptığını söylediği antrenmanı setleriyle kaydeder; rekorlar ve ilerleme güncellenir. 'Bench 3x10 60 kilo yaptım' gibi ifadelerde kullan. Kilo ya da tekrar söylenmediyse uydurma, sor. Hareket adını list_exercises'teki yazımıyla ver.",
        props: {
            exercises: { type: "ARRAY", description: "Yapılan hareketler", items: { type: "OBJECT", properties: { name: STR("Hareket adı"), sets: NUM("Set sayısı"), reps: NUM("Her setteki tekrar"), weight: NUM("Kilo (kg); vücut ağırlığıyla 0"), setList: { type: "ARRAY", description: "Setler farklıysa sets/reps/weight yerine", items: { type: "OBJECT", properties: { reps: NUM("Tekrar"), weight: NUM("Kilo (kg)") }, required: ["reps"] } } }, required: ["name"] } },
            name: STR("Antrenmanın adı ya da program günü (örn. 'İtiş')"), minutes: NUM("Süre (dakika)"), dateStr: DATE
        },
        required: ["exercises"],
        describe: a => `🏋️ Antrenman Kaydet${a.name ? ` (${a.name})` : ''}${datePart(a)}\n${(a.exercises || []).map(e => `• ${e?.name}: ${loggedSets(e).map(s => `${s.weight}kgx${s.reps}`).join(', ') || 'set bilgisi yok'}`).join('\n')}`,
        async run(a, ctx) {
            const dateStr = dayOf(a, ctx);
            const exercises = [];
            for (const e of Array.isArray(a.exercises) ? a.exercises : []) {
                const name = textOf(e?.name, 80), sets = loggedSets(e);
                if (!name) throw new Error("Hareket adı eksik.");
                if (!sets.length) throw new Error(`${name} için set ve tekrar gerekli.`);
                exercises.push({ name: await libraryName(name), sets });
            }
            if (!exercises.length) throw new Error("En az bir hareket gerekli.");
            await aiEnsureWorkoutLoaded();
            const day = aiGetSplits().flatMap(s => (s.days || []).map(d => ({ splitId: s.id, dayId: d.id, name: d.name }))).find(d => a.name && foldText(d.name) === foldText(textOf(a.name)));
            await logWorkout(ctx.uid, { dateStr, exercises, sessionName: day?.name || textOf(a.name, 60) || 'Antrenman', splitId: day?.splitId, dayId: day?.dayId, minutes: Math.min(600, Math.max(0, num(a.minutes))) });
            return `Antrenman ${dateStr} gününe kaydedildi: ${exercises.map(e => `${e.name} ${e.sets.length} set`).join(', ')}.`;
        }
    },
    rename_program: {
        description: "Bir antrenman programının adını, notunu ya da içindeki bir günün adını değiştirir.",
        props: { program_name: STR("Program adı"), new_name: STR("Programın yeni adı"), note: STR("Yeni not"), day_name: STR("Adı değişecek gün"), new_day_name: STR("Günün yeni adı") },
        required: ["program_name"],
        describe: a => `✏️ Program Düzelt: ${a.program_name} → ${[a.new_name, a.note && `not: ${a.note}`, a.new_day_name && `${a.day_name} günü: ${a.new_day_name}`].filter(Boolean).join(', ')}`,
        async run(a, ctx) {
            await aiEnsureWorkoutLoaded();
            const split = ctx.findByName(aiGetSplits(), a.program_name, 'program');
            const dayName = textOf(a.new_day_name, 60), day = dayName ? ctx.findByName(split.days || [], a.day_name, 'gün') : null;
            const name = textOf(a.new_name, 80), note = given(a.note) ? textOf(a.note, 200) : undefined;
            if (!name && note === undefined && !day) throw new Error("Değişecek alan belirtilmedi.");
            await aiRenameProgram(split.id, { name, note, dayIdx: day ? split.days.indexOf(day) : undefined, dayName });
            return "Program güncellendi.";
        }
    },
    add_library_exercise: {
        description: "Hareket kütüphanesine kullanıcının kendi hareketini ekler ve/veya bir hareketi favorilere alır.",
        props: { name: STR("Hareket adı"), muscleGroup: ONE_OF(EXERCISE_GROUPS, "Yeni hareketse ana kas grubu"), favorite: { type: "BOOLEAN", description: "true: favorilere al" } },
        required: ["name"],
        describe: a => `💪 Hareket Kütüphanesi: ${a.name}${a.muscleGroup ? ` (${a.muscleGroup})` : ''}${a.favorite ? ', favori' : ''}`,
        async run(a, ctx) {
            const asked = textOf(a.name, 80), name = await libraryName(asked);
            const known = exerciseNames().some(n => foldText(n) === foldText(asked));
            if (!known && !EXERCISE_GROUPS.includes(a.muscleGroup)) throw new Error("Bu hareket kütüphanede yok; eklemek için ana kas grubu gerekli.");
            if (known && !a.favorite) throw new Error("Bu adda bir hareket zaten var.");
            await openView(ctx, 'view-exercise-library');
            restoreExercises(ctx.uid, { custom: known ? [] : [{ name, muscleGroup: a.muscleGroup }], favorites: a.favorite ? [name] : [] });
            return `${name} ${known ? 'favorilere alındı' : `kütüphaneye eklendi${a.favorite ? ' ve favorilere alındı' : ''}`}.`;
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
        description: "Kayıtlı ilaç/takviyenin adını, sıklığını, saatini, alım zamanını, notunu, stok sayısını değiştirir; kullanımı durdurur ya da yeniden başlatır (active).",
        props: { name: STR("Ürün adı"), newName: STR("Yeni ad"), frequency: ONE_OF(["daily", "weekly", "as_needed"], "Yeni sıklık"), weekDays: { type: "ARRAY", items: { type: "NUMBER" }, description: "weekly ise günler (0=Pazar..6=Cumartesi)" }, times: LIST("Yeni saatler (SS:DD)"), timing: STR("Örn. 'Tok karnına', 'Yatmadan önce'"), stockCount: NUM("Eldeki stok (toplam)"), note: STR("Not"), active: { type: "BOOLEAN", description: "Kullanımda mı" } },
        required: ["name"],
        describe: a => `💊 İlaç/Takviye Düzelt: ${a.name} → ${[a.newName, { daily: 'her gün', weekly: 'haftalık', as_needed: 'ihtiyaç halinde' }[a.frequency], Array.isArray(a.times) && a.times.join(', '), a.timing, given(a.stockCount) && `stok ${a.stockCount}`, a.note, given(a.active) && (a.active ? 'kullanımda' : 'durduruldu')].filter(Boolean).join(', ')}`,
        async run(a, ctx) {
            const med = ctx.findByName(await ctx.readAll("meds_items"), a.name, 'ilaç/takviye');
            const next = {};
            if (Array.isArray(a.times) && a.times.length) {
                next.times = normalizeTimes(a.times.filter(Boolean));
                if (!next.times) throw new Error("Saatler SS:DD biçiminde olmalı (örn. 09:00).");
            }
            if (textOf(a.newName)) next.name = textOf(a.newName, 80);
            const days = [...new Set((Array.isArray(a.weekDays) ? a.weekDays : []).map(Number).filter(d => d >= 0 && d <= 6))];
            if (['daily', 'weekly', 'as_needed'].includes(a.frequency)) {
                next.frequency = a.frequency;
                if (a.frequency === 'weekly' && !days.length && !med.weekDays?.length) throw new Error("Haftalık ürün için en az bir gün gerekli.");
                if (a.frequency === 'as_needed') next.times = [];
                else if (!next.times && !med.times?.length) next.times = ['09:00'];
            }
            if (days.length) next.weekDays = days;
            if (textOf(a.timing)) next.timing = textOf(a.timing, 40);
            if (given(a.stockCount) && Number(a.stockCount) >= 0) next.stockCount = Math.round(Number(a.stockCount));
            if (given(a.note)) next.note = textOf(a.note, 200);
            if (typeof a.active === 'boolean') next.active = a.active;
            if (!Object.keys(next).length) throw new Error("Değişecek alan belirtilmedi.");
            await updateDoc(doc(ctx.userCol("meds_items"), med.id), { ...next, updatedAt: serverTimestamp() });
            await refreshDashboardMedsWidget(ctx.uid).catch(() => {});
            document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'meds', mutated: true } }));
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

    delete_med_symptom: {
        description: "Belirti günlüğünden bir kaydı siler (en son eşleşen).",
        props: { name: STR("Belirti adı"), dateStr: STR("Tarih (YYYY-MM-DD); boşsa en sonuncusu") }, required: ["name"],
        describe: a => `🗑️ Belirti Kaydı Sil: ${a.name}${datePart(a)}`,
        async run(a, ctx) {
            const q = foldText(textOf(a.name));
            const row = (await ctx.readAll("meds_symptoms")).filter(s => foldText(s.name || '').includes(q) && (!a.dateStr || s.dateStr === a.dateStr))
                .sort((x, y) => `${y.dateStr} ${y.timeStr}`.localeCompare(`${x.dateStr} ${x.timeStr}`))[0];
            if (!q || !row) throw new Error("Eşleşen belirti kaydı yok.");
            await deleteWithUndo([doc(ctx.userCol("meds_symptoms"), row.id)], { label: 'Belirti silindi' });
            return `${row.dateStr} ${row.name} kaydı silindi.`;
        }
    },
    get_health_summary: {
        description: "Araçlar ekranındaki hesapları profildeki ölçülerle yapar: VKİ, ideal kilo, bel-kalça oranı, vücut yağı, bazal ve günlük enerji, hedef kalori, protein, makrolar, su ihtiyacı, nabız bölgeleri. 'VKİ'm kaç', 'günde kaç kalori almalıyım', 'yağ oranım' sorularında kendin hesaplama, bunu kullan. Tek tekrar maksimumu için kilo ve tekrar ver.",
        props: { liftWeight: NUM("1RM için kaldırılan kilo"), liftReps: NUM("1RM için tekrar") },
        async run(a, ctx) {
            const [{ CalculatorEngine: C }, { calculateE1RM }] = await Promise.all([import("./tools.js"), import("./activeSession.js")]);
            const p = (await getDoc(doc(ctx.userCol("profile"), "data"))).data() || {};
            const [w, h] = [num(p.weight), num(p.height)], g = p.gender === 'f' ? 'f' : 'm', act = Number(p.activity) || 1.2, age = calculateAgeFromDob(p.dob) ?? (num(p.age) || null);
            const say = (label, r) => `${label}: ${r.value} ${r.unit} (${r.text})`;
            const out = [], missing = [!w && 'kilo', !h && 'boy', !p.gender && 'cinsiyet', !age && 'yaş ya da doğum tarihi', !p.goal && 'hedef'].filter(Boolean);
            if (w && h) out.push(say('VKİ', C.calculateBMI(w, h)));
            if (h && p.gender) out.push(say('İdeal kilo', C.calculateIdealWeight(h, g)));
            if (w) out.push(say('Su ihtiyacı', C.calculateWater(w, 0)));
            if (w && h && age && p.gender) {
                const tdee = C.calculateTDEE(w, h, age, g, act);
                out.push(say('Günlük enerji', tdee));
                if (p.goal) { const cal = C.calculateCalorie(tdee.value, p.goal, g), pro = C.calculateProtein(w, p.goal, act); 
                    out.push(say('Hedef kalori', cal), say('Protein', pro), `Makrolar: ${C.calculateMacro(cal.value, pro.value, cal.floored ? cal.text : '').text}`);
                    // Kalori ekranındaki hedef elle girilir; hesapla arasındaki fark gizli kalmasın
                    const [set, real] = await Promise.all([goalsOf(ctx), readEnergy(ctx.uid).catch(() => null)]), best = real?.ok ? real.target : cal.value;
                    if (real?.ok) out.push(`${energyText(real)} Formül yerine bunu esas al.`);
                    if (Math.abs(set.kcal - best) > 150) out.push(`Kalori ekranında ayarlı hedef ${set.kcal} kcal; hesaplanan ${best} kcal ile ${Math.abs(set.kcal - best)} kcal fark var. Farkı söyle, istenirse update_calorie_goal ile güncelle.`);
                    if (Number(C.calculateBMI(w, h).value) < 18.5 && ['kilo_verme', 'lose'].includes(p.goal)) out.push('VKİ zayıf aralıkta olduğu için kilo verme hedefi uygun değil: açık önermeden bir uzmana danışmasını söyle.');
                }
            }
            const [waist, neck, hip] = [num(p.waist), num(p.neck), num(p.hip)];
            if (waist && hip && p.gender) out.push(say('Bel-kalça oranı', C.calculateWHR(waist, hip, g)));
            if (waist && neck && h && p.gender && (g === 'm' || hip)) out.push(say('Vücut yağı', C.calculateBodyFat(waist, neck, h, hip, g)));
            else if (p.gender) missing.push('vücut yağı için bel, boyun ve (kadınsa) kalça ölçüsü');
            if (age) out.push(say('En yüksek nabız', C.calculateHeartRate(age)));
            if (num(a.liftWeight) > 0 && num(a.liftReps) > 0) out.push(`Tahmini 1RM: ${calculateE1RM(num(a.liftWeight), num(a.liftReps), null)} kg`);
            return `${out.join('\n') || 'Hesap için bilgi yok.'}${missing.length ? `\nProfilde eksik: ${missing.join(', ')}.` : ''}`;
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
    // ---------- Sakladıkların (gizli kayıtlar asistana hiç verilmez) ----------
    save_stash: {
        description: "Kullanıcının elinin altında dursun istediği kısa bilgiyi, bağlantıyı ya da fikri Sakladıkların ekranına kaydeder ('şunu sakla', 'not al').",
        props: { text: STR("Saklanacak metin, kullanıcının yazdığı gibi"), title: STR("Kısa başlık (örn. 'Kargo kodu')") },
        required: ["text"], instant: true,
        describe: a => `📌 Sakla: ${a.title || a.text}`,
        async run(a, ctx) {
            const data = buildStash({ title: a.title, text: a.text }), ref = doc(ctx.userCol("stash")), batch = writeBatch(db);
            batch.set(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
            await batch.commit();
            offerUndo('Saklandı', () => ctx.quietly(deleteDoc(ref)));
            return `Saklandı: ${nameOf(data)}`;
        }
    },
    list_stash: {
        description: "Sakladıkların ekranındaki açık kayıtları okur. Gizli kayıtlar görünmez.",
        props: { text: STR("Aranan sözcük; boşsa son kayıtlar") },
        async run(a, ctx) {
            const all = await ctx.readAll("stash"), open = openOnly(all).sort((x, y) => (y.createdAt?.toMillis?.() || 0) - (x.createdAt?.toMillis?.() || 0)), q = foldText(textOf(a.text));
            const found = open.filter(i => foldText(`${i.name} ${i.text}`).includes(q)), note = all.length > open.length ? ' Gizli kayıtlar da var; onları göremezsin, kullanıcı ekranda açabilir.' : '';
            return (found.length ? found.slice(0, 15).map(i => `${i.name}: ${i.text.slice(0, 300)}`).join('\n') : 'Açık kayıt bulunamadı.') + note;
        }
    },
    update_stash: {
        description: "Sakladıkların'daki açık bir kaydın metnini ya da başlığını değiştirir.",
        props: { title: STR("Kaydın şimdiki adı"), text: STR("Yeni metin"), newTitle: STR("Yeni başlık") }, required: ["title"],
        describe: a => `✏️ Kaydı Değiştir: ${a.title}${a.newTitle ? `, yeni başlık: ${a.newTitle}` : ''}${a.text ? `, yeni metin: ${a.text}` : ''}`,
        async run(a, ctx) {
            if (!textOf(a.text) && !textOf(a.newTitle)) throw new Error("Neyin değişeceği belirtilmedi.");
            const old = ctx.findByName(openOnly(await ctx.readAll("stash")), a.title, 'kayıt'), data = buildStash({ title: textOf(a.newTitle) || old.title, text: textOf(a.text, 4000) || old.text });
            await updateDoc(doc(ctx.userCol("stash"), old.id), { title: data.title, text: data.text, updatedAt: serverTimestamp() });
            return `Değiştirildi: ${nameOf(data)}`;
        }
    },
    delete_stash: {
        description: "Sakladıkların'daki açık bir kaydı siler.",
        props: { title: STR("Kaydın adı") }, required: ["title"],
        describe: a => `🗑️ Kaydı Sil: ${a.title}`,
        async run(a, ctx) {
            const old = ctx.findByName(openOnly(await ctx.readAll("stash")), a.title, 'kayıt');
            await deleteWithUndo([doc(ctx.userCol("stash"), old.id)], { label: 'Kayıt silindi' });
            return `Silindi: ${old.name}`;
        }
    },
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
            const days = a.repeat === 'her_gun' ? [] : a.repeat === 'gunler' ? parseDayNames(a.days) : undefined;
            if (a.repeat === 'gunler' && !days.length) throw new Error("Gün listesi gerekli.");
            const data = buildReminder({ title: a.title, kind: a.kind, time: a.time, days, dateStr: textOf(a.date), everyHours: a.every_hours, until: a.until });
            const ref = await addDoc(ctx.userCol("reminders"), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
            document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'reminders', mutated: true } }));
            offerUndo('Hatırlatıcı kuruldu', () => ctx.quietly(deleteDoc(ref).then(() => {
                document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'reminders', mutated: true } }));
            })));
            return `Kuruldu: ${data.title}, ${data.times[0]}, ${data.dateStr || repeatText(data)}. ${pushOn(ctx.uid) ? 'Uygulama kapalıyken de bildirim gelecek.' : 'Uygulama kapalıyken bildirim için Hatırlatıcılar ekranındaki ayar açılmalı.'}`;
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
            if (a.active === true && isPast(r) && !given(a.time) && !given(a.date) && !given(a.repeat) && !a.days?.length) throw new Error("Bu bir kezlik hatırlatıcının zamanı geçmiş. Yeni gün ve saati sor.");
            const ref = doc(ctx.userCol("reminders"), r.id);
            const gap = r.times?.length > 1 ? (toMinutes(r.times[1]) - toMinutes(r.times[0])) / 60 : 0;
            const repeat = a.repeat || (a.days?.length ? 'gunler' : a.date || r.dateStr ? 'bir_kez' : r.days?.length ? 'gunler' : 'her_gun');
            const everyHours = given(a.every_hours) ? num(a.every_hours) : gap;
            const data = Object.keys(a).every(k => ['title', 'active'].includes(k))
                ? { active: r.active }
                : buildReminder({
                    title: a.new_title || r.title, kind: r.kind, time: a.time || r.times[0], routineId: r.routineId, everyHours, until: a.until || (gap ? r.times.at(-1) : null),
                    days: repeat === 'her_gun' ? [] : repeat === 'gunler' ? (a.days?.length ? parseDayNames(a.days) : r.days || []) : undefined,
                    // Geçmişte kalan tek seferlik hatırlatıcı en yakın uygun güne kurulur
                    dateStr: textOf(a.date) || (r.dateStr >= formatLocalDateYMD() && !a.time ? r.dateStr : r.dateStr > formatLocalDateYMD() ? r.dateStr : '')
                });
            if (typeof a.active === 'boolean') data.active = a.active;
            const now = new Date();
            const { done, snooze } = r;
            const old = Object.fromEntries(['title', 'kind', 'times', 'days', 'dateStr', 'active', 'routineId'].map(k => [k, r[k] ?? null]));
            await updateDoc(ref, { ...data, done: { dateStr: formatLocalDateYMD(now), time: now.toTimeString().slice(0, 5) }, snooze: null, updatedAt: serverTimestamp() });
            document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'reminders', mutated: true } }));
            offerUndo('Hatırlatıcı değişti', () => ctx.quietly(updateDoc(ref, { ...old, done: done ?? null, snooze: snooze ?? null }).then(() => {
                document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'reminders', mutated: true } }));
            })));
            const next = { ...r, ...data };
            return `Güncellendi: ${next.title}, ${next.times[0]}, ${next.dateStr || repeatText(next)}${next.active ? '' : ' (kapalı)'}.`;
        }
    },
    delete_reminder: {
        description: "Bir hatırlatıcıyı siler.",
        props: { title: STR("Hatırlatıcının metni") }, required: ["title"],
        describe: a => `🗑️ Hatırlatıcıyı Sil: ${a.title}`,
        async run(a, ctx) {
            const r = ctx.findByName(await ctx.readAll("reminders"), a.title, 'hatırlatıcı', 'title');
            await deleteWithUndo([doc(ctx.userCol("reminders"), r.id)], {
                label: 'Hatırlatıcı silindi',
                onUndo: () => document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'reminders', mutated: true } }))
            });
            document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'reminders', mutated: true } }));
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
        props: { name: STR("Seansın adı") }, required: ["name"],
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

    // ---------- Market ----------
    get_market_deals: {
        description: "A101, BİM, Migros ve ŞOK'taki güncel kampanyaları okur. 'Bu hafta BİM'de ne var', 'listemdekilerden hangisi indirimde', 'kahve kampanyası var mı' sorularında kullan. A101'in broşürü okunamaz, onun için get_market_prices kullan.",
        props: { product: STR("Ürün adı; boşsa hepsi"), store: ONE_OF(["bim", "migros", "sok"], "Yalnızca bu market"), myList: { type: "BOOLEAN", description: "true: yalnızca alışveriş listesindeki ürünler" } },
        async run(a, ctx) {
            const { STORES, loadDeals, dealsFor } = await import("./market-data.js");
            const { at, deals } = await loadDeals();
            const names = a.myList ? await openItems(ctx) : [];
            if (a.myList && !names.length) return "Alışveriş listesi boş.";
            let rows = a.myList ? [...new Set(names.flatMap(n => dealsFor(n, deals)))] : textOf(a.product) ? dealsFor(textOf(a.product), deals) : deals;
            if (STORES[a.store]) rows = rows.filter(d => d.m === a.store);
            const off = (d) => (d.o ? Math.round((1 - d.p / d.o) * 100) : 0);
            const top = [...rows].sort((x, y) => off(y) - off(x)).slice(0, 15);
            if (!top.length) return "Uyan kampanya yok.";
            return `Veri: ${formatLocalDateYMD(new Date(at))}. ${rows.length} kampanyadan ${top.length} tanesi:\n${top.map(d => `${STORES[d.m]}: ${d.t}, ${lira(d.p)}${d.o ? ` (önce ${lira(d.o)}, %${off(d)} indirim)` : ''}${d.s > formatLocalDateYMD() ? `, ${d.s} başlıyor` : ''}${d.e ? `, son gün ${d.e}` : ''}`).join('\n')}`;
        }
    },
    get_market_prices: {
        description: "Ürünlerin A101, BİM, Migros ve ŞOK'taki canlı raf fiyatını karşılaştırır. 'Süt en ucuz nerede', 'listemi nereden alayım' sorularında kullan. products boşsa alışveriş listesine bakar.",
        props: { products: LIST("Kısa ürün adları, en çok 12 (örn. ['süt', 'zeytinyağı'])") },
        async run(a, ctx) {
            const { STORES, fetchOffers, offersFor, isLive, loadPlace, storeUrl } = await import("./market-data.js");
            const asked = splitNames(a.products || []);
            const names = [...new Set(asked.length ? asked : await openItems(ctx))];
            if (!names.length) return "Alışveriş listesi boş. Hangi ürüne bakılacağını sor.";
            const looked = names.slice(0, 12);
            await fetchOffers(looked);
            const best = {};
            const lines = looked.map(name => {
                const offers = offersFor(name) || [];
                if (!offers.length) return `${name}: eşleşen ürün yok`;
                best[offers[0].store] = (best[offers[0].store] || 0) + 1;
                return `${name}: ${offers.map(o => `${STORES[o.store]} ${lira(o.price)} (${o.item.t}${o.unit ? `, ${lira(o.unit.value)}/${o.unit.base}` : ''})`).join(' | ')}${storeUrl(offers[0].store, offers[0].item) ? ` [bağlantı](${storeUrl(offers[0].store, offers[0].item)})` : ''}`;
            });
            const wins = Object.entries(best).sort((x, y) => y[1] - x[1]).map(([s, n]) => `${STORES[s]} ${n}`).join(', ');
            return `Ucuzdan pahalıya, birim fiyata göre. ${(await loadPlace(ctx.uid)).label} çevresi, şubeye göre değişir.${looked.some(isLive) ? '' : ' Canlı fiyat alınamadı; yalnızca Migros ve kampanya fiyatları.'}\n${lines.join('\n')}${wins ? `\nEn uygun olduğu ürün sayısı: ${wins}` : ''}${names.length > looked.length ? `\nBakılmayan: ${names.slice(12).join(', ')}` : ''}`;
        }
    },

    get_price_drops: {
        description: "Alışveriş listesindeki ürünlerden son üç günde ucuzlayanları söyler. 'Listemde ucuzlayan var mı' sorusunda kullan.",
        async run(a, ctx) {
            const { checkPrices, dropText } = await import("./price-watch.js");
            const { drops } = await checkPrices(ctx.uid);
            return drops.length ? drops.map(d => `${dropText(d)} (${d.title}, ${d.day})`).join('\n') : "Listedeki ürünlerde son üç günde en az %5 ucuzlayan yok. Fiyatlara günde bir kez bakılır.";
        }
    },
    set_market_place: {
        description: "Market fiyatlarının alınacağı yeri değiştirir. 'Fiyatlara Kadıköy'den bak' dendiğinde kullan. Birden çok yer dönerse hangisi olduğunu sor ve seçilenin adını aynen gönder.",
        props: { place: STR("Mahalle, semt ya da ilçe adı (örn. 'Caferağa Kadıköy')") }, required: ["place"],
        describe: a => `📍 Market Konumu: ${a.place}`,
        async run(a, ctx) {
            const { savePlace, searchPlaces } = await import("./market-data.js");
            const hits = await searchPlaces(textOf(a.place).replace(/,/g, ' '));
            if (!hits.length) throw new Error("Bu adla bir yer bulunamadı.");
            const words = foldText(a.place).split(/[\s,]+/).filter(Boolean);
            const full = hits.filter(h => words.every(w => foldText(h.label).includes(w)));
            const area = (h) => h.label.split(', ').slice(-2).join(', ');
            const list = full.length ? full : hits;
            if (new Set(list.map(area)).size > 1) throw new Error(`Birden çok yer var: ${list.map(h => h.label).join(' | ')}. Hangisi olduğunu sor.`);
            return `Market fiyatları artık ${(await savePlace(ctx.uid, list[0])).label} çevresindeki şubelerden alınacak.`;
        }
    },
    get_a101_bargains: {
        description: "A101'in öbür marketlerden en az %10 ucuz sattığı ürünleri canlı raf fiyatlarından bulur. 'A101'de ne ucuz', 'A101 fırsatları' sorularında kullan. Kategori verilmezse ilk altı kategoriye bakar.",
        props: { category: STR("Opsiyonel kategori (örn. 'Kahve', 'Peynir', 'Çikolata')") },
        async run(a) {
            const { SCAN, STORES, bargainsOf, loadShelf, shelfOf } = await import("./market-data.js");
            const q = foldText(textOf(a.category));
            const parts = q ? SCAN.filter(p => foldText(p).includes(q)).slice(0, 3) : SCAN.slice(0, 6);
            if (!parts.length) throw new Error(`Bu kategori taranmıyor. Olanlar: ${SCAN.join(', ')}.`);
            let failed = 0;
            await Promise.all(parts.map(async p => { try { while (!shelfOf(p).done && shelfOf(p).page < 3) await loadShelf(p); } catch { failed++; } }));
            if (failed === parts.length) throw new Error("Canlı fiyat servisine ulaşılamadı.");
            const rows = parts.flatMap(p => bargainsOf('a101', shelfOf(p).items)).sort((x, y) => x.price / x.other - y.price / y.other).slice(0, 15);
            return `Bakılan kategoriler: ${parts.join(', ')}.\n${rows.length ? rows.map(r => `${r.item.t}: A101 ${lira(r.price)}, ${STORES[r.store]} ${lira(r.other)} (%${Math.round((1 - r.price / r.other) * 100)} ucuz)`).join('\n') : "A101 bu kategorilerde belirgin ucuz değil."}`;
        }
    },

    // ---------- Hızlı okuma ----------
    get_reading_progress: {
        description: "Hızlı okuma programındaki ilerlemeyi okur: hız, anlama, haftalık ölçümler, sıradaki egzersiz. 'Okuma hızım kaç, arttı mı' sorularında kullan.",
        async run(a, ctx) {
            const [{ nextStep, measures, currentSpeed, comprehension }, sessions] = await Promise.all([import("./reading-plan.js"), learningDoc(ctx, 'reading', 'progress').then(d => d.sessions || {})]);
            const step = nextStep(sessions), list = measures(sessions);
            const next = step ? `Sıradaki: ${step.week}. hafta ${step.day}. egzersiz, ${step.kind.name} (${step.kind.minutes} dk).` : '12 haftalık program tamamlandı.';
            if (!list.length) return `Henüz ölçüm yok. ${next}`;
            const done = Object.values(sessions).map(s => s.dateStr).filter(Boolean).sort();
            return `Başlangıç ${list[0].wpm}, şimdi ${currentSpeed(sessions)} kelime/dk; son ölçümlerde anlama %${comprehension(sessions)}. Son egzersiz ${done.at(-1)}. ${next}\nÖlçümler: ${list.map(s => `${s.week}. hafta ${s.wpm} (${s.correct}/${s.total} doğru)`).join(', ')}\nNot: kısa metinde %10'a kadar fark ölçüm oynamasıdır.`;
        }
    },
    start_reading_exercise: {
        description: "Hızlı okuma programının sıradaki egzersizini açar; sohbet kapanır. 'Okuma egzersizimi başlat' dendiğinde kullan.",
        instant: true,
        describe: () => '📖 Okuma Egzersizini Başlat',
        async run(a, ctx) {
            await openView(ctx, 'view-reading');
            const { startFromAssistant } = await import("./reading.js");
            return `${await startFromAssistant()} açıldı.`;
        }
    },

    // ---------- İngilizce ----------
    get_english_progress: {
        description: "İngilizce programındaki ilerlemeyi okur: düzey, günlük hedef, seri, kelimeler, zorlanılan kelimeler, sıradaki ders ve deneme sonuçları. İngilizceyle ilgili durum ve plan sorularında kullan.",
        async run(a, ctx) {
            const [core, p, w] = await Promise.all([import("./english-core.js"), learningDoc(ctx, 'english', 'progress'), learningDoc(ctx, 'english', 'words')]);
            const { LEVELS, UNITS, levelUnits, nextStep, streak, unitDone, wordStats } = core;
            const steps = p.steps || {}, days = p.days || {}, stats = wordStats(w.units || {});
            const next = p.level && nextStep(steps, p.level);
            const units = LEVELS.map(l => [l.id.toUpperCase(), levelUnits(l.id).filter(u => unitDone(steps, u)).length]).filter(([, n]) => n).map(([l, n]) => `${l} ${n}/${UNITS}`);
            // Yazma ve konuşmada değerlendirme yapılmadıysa puan 100 yazılır; yalnızca ölçülen bölümler söylenir
            const exams = Object.entries(p.exams || {}).filter(([k]) => /-(deneme|okuma|dinleme)$/.test(k)).map(([k, e]) => `${k}: son ${e.last}, en iyi ${e.best} (${e.dateStr})`);
            return [
                p.level ? `Düzey ${p.level.toUpperCase()}, günlük hedef ${p.goal || 20} dk, bugün ${Math.round(days[formatLocalDateYMD()] || 0)} dk, seri ${streak(days)} gün, toplam ${Math.round(Object.values(days).reduce((n, m) => n + num(m), 0))} dk.` : 'Düzey seçilmemiş; önce düzey testi gerekir.',
                `Kelime: ${stats.learning} öğrenilen, ${stats.known} kalıcı, bugün tekrar vakti gelen ${stats.due}.`,
                stats.weak.length && `Zorlandıkları: ${stats.weak.slice(0, 25).join(', ')}`,
                units.length && `Geçilen üniteler: ${units.join(', ')}`,
                next && `Sıradaki: ${next.final ? `${next.level.toUpperCase()} bitirme testi` : `${next.unit.toUpperCase()} ünitesi, ${next.step.name} (${next.step.minutes} dk)`}`,
                exams.length && `Denemeler: ${exams.join('; ')}`
            ].filter(Boolean).join('\n');
        }
    },
    start_english_lesson: {
        description: "İngilizcede bir ders ya da bölüm açar; sohbet kapanır. ders: sıradaki ders, tekrar: kelime tekrarı, duzey_testi: düzey belirleme, yds/toefl/ielts: sınav bölümü.",
        props: { what: ONE_OF(["ders", "tekrar", "duzey_testi", "yds", "toefl", "ielts"], "Açılacak bölüm") },
        required: ["what"], instant: true,
        describe: a => `🇬🇧 İngilizce: ${{ ders: 'sıradaki ders', tekrar: 'kelime tekrarı', duzey_testi: 'düzey testi' }[a.what] || String(a.what).toUpperCase()}`,
        async run(a, ctx) {
            if (!["ders", "tekrar", "duzey_testi", "yds", "toefl", "ielts"].includes(a.what)) throw new Error("Böyle bir bölüm yok.");
            await openView(ctx, 'view-english');
            const { startFromAssistant } = await import("./english.js");
            return `${await startFromAssistant(a.what)} açıldı.`;
        }
    },
    set_english_plan: {
        description: "İngilizcede günlük süre hedefini ve/veya programın sürdüğü düzeyi değiştirir.",
        props: { minutes: NUM("Günlük hedef: 10, 20, 30, 45 ya da 60 dakika"), level: ONE_OF(["a1", "a2", "b1", "b2", "c1", "c2"], "Düzey") },
        describe: a => `🇬🇧 İngilizce Planı: ${[given(a.minutes) && `günde ${a.minutes} dk`, given(a.level) && `düzey ${String(a.level).toUpperCase()}`].filter(Boolean).join(', ')}`,
        async run(a, ctx) {
            const data = {};
            if (given(a.minutes)) {
                if (![10, 20, 30, 45, 60].includes(num(a.minutes))) throw new Error("Günlük hedef 10, 20, 30, 45 ya da 60 dakika olabilir.");
                data.goal = num(a.minutes);
            }
            if (given(a.level)) {
                if (!/^(a1|a2|b1|b2|c1|c2)$/.test(a.level)) throw new Error("Düzey a1 ile c2 arasında olmalı.");
                data.level = a.level;
            }
            if (!Object.keys(data).length) throw new Error("Süre ya da düzey belirtilmedi.");
            await setDoc(doc(ctx.userCol("english"), "progress"), { ...data, updatedAt: serverTimestamp() }, { merge: true });
            return `İngilizce planı güncellendi: ${[data.goal && `günde ${data.goal} dk`, data.level && `düzey ${data.level.toUpperCase()}`].filter(Boolean).join(', ')}.`;
        }
    },
    search_english_words: {
        description: "Programdaki 2160 İngilizce kelimede arar: anlam, örnek cümle, ünite ve kullanıcının tekrar durumu. Bir kelimeyi add_english_words ile eklemeden önce de kullan.",
        props: { words: LIST("İngilizce ya da Türkçe kelimeler") },
        required: ["words"],
        async run(a, ctx) {
            const wanted = splitNames(a.words).slice(0, 15);
            if (!wanted.length) throw new Error("Aranacak kelime gerekli.");
            const [all, { unpack, dayNumber }, saved] = await Promise.all([englishWords(), import("./english-core.js"), learningDoc(ctx, 'english', 'words').then(d => d.units || {})]);
            const state = (w) => { const r = unpack(saved[w.unit]).get(w.w); return r ? `tekrar listesinde, ${r.due <= dayNumber() ? 'vakti geldi' : `${r.due - dayNumber()} gün sonra`}` : 'tekrar listesinde değil'; };
            return wanted.map(q => {
                const key = foldText(q);
                const exact = all.filter(w => foldText(w.w) === key || w.t.split(/[,;]/).some(t => foldText(t.replace(/\(.*?\)/g, '')).trim() === key));
                const hits = (exact.length ? exact : all.filter(w => foldText(w.w).startsWith(key))).slice(0, 4);
                return hits.length ? hits.map(w => `${w.w}: ${w.t}. "${w.ex.text}" (${w.unit.toUpperCase()}, ${state(w)})`).join('\n') : `${q}: programda yok; kendi bilginle açıkla`;
            }).join('\n');
        }
    },
    add_english_words: {
        description: "Programdaki İngilizce kelimeleri kullanıcının tekrar listesine ekler; yarın sorulurlar. Programda olmayan kelime eklenemez.",
        props: { words: LIST("İngilizce kelimeler, search_english_words'te geçtiği gibi") },
        required: ["words"], instant: true,
        describe: a => `🇬🇧 Tekrar Listesine Ekle: ${splitNames(a.words).join(', ')}`,
        async run(a, ctx) {
            const wanted = splitNames(a.words).slice(0, 30);
            const [all, { pack, unpack, graded, dayNumber }, saved] = await Promise.all([englishWords(), import("./english-core.js"), learningDoc(ctx, 'english', 'words').then(d => d.units || {})]);
            const maps = {}, added = [], had = [], missing = [];
            wanted.forEach(q => {
                const w = all.find(x => x.w.toLowerCase() === q.toLowerCase());
                if (!w) { missing.push(q); return; }
                const map = maps[w.unit] ||= unpack(saved[w.unit]);
                if (map.has(w.w)) { had.push(w.w); return; }
                map.set(w.w, graded(null, true, dayNumber()));
                added.push(w);
            });
            const note = `${had.length ? ` Zaten listede: ${had.join(', ')}.` : ''}${missing.length ? ` Programda yok: ${missing.join(', ')}.` : ''}`;
            if (!added.length) throw new Error(`Eklenecek kelime yok.${note}`);
            const ref = doc(ctx.userCol("english"), "words");
            const write = (units) => setDoc(ref, { units, updatedAt: serverTimestamp() }, { merge: true });
            await write(Object.fromEntries([...new Set(added.map(w => w.unit))].map(u => [u, pack(maps[u])])));
            offerUndo(`${added.length} kelime eklendi`, () => ctx.quietly((async () => {
                // Arada sorulan kelimelerin yeni kaydı kalsın, yalnızca eklenenler çıksın
                const now = (await learningDoc(ctx, 'english', 'words')).units || {}, back = {};
                added.forEach(w => { (back[w.unit] ||= unpack(now[w.unit])).delete(w.w); });
                await write(Object.fromEntries(Object.entries(back).map(([u, m]) => [u, pack(m)])));
            })()));
            return `Tekrar listesine eklendi: ${added.map(w => `${w.w} (${w.t})`).join(', ')}. Yarın sorulacak.${note}`;
        }
    },

    // ---------- Oyunlar ----------
    get_game_records: {
        description: "Oyunlardaki rekorları, kazanma sayılarını ve oynanabilecek oyunlarla zorluklarını okur.",
        async run(a, ctx) {
            const [{ GAMES }, p] = await Promise.all([import("./games-list.js"), learningDoc(ctx, 'games', 'progress')]);
            const value = { time: v => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`, tries: v => `${v}. denemede`, score: v => `${v} puan`, section: (v, g, l) => `${v} ${l.unit || g.unit}` };
            return Object.entries(GAMES).map(([kind, g]) => `${g.name} [${kind}], ${p.wins?.[kind] || 0} kez kazandı: ${Object.entries(g.levels).map(([id, l]) => { const v = p.best?.[`${kind}-${id}`]; return `${l.group ? `${l.group} ` : ''}${l.name} [${id}]${v === undefined ? '' : ` rekor ${value[g.record](v, g, l)}`}`; }).join(', ')}`).join('\n');
        }
    },
    start_game: {
        description: "Bir oyunu açar; sohbet kapanır. Zorluklar sırayla açılır; söylenmediyse uygun olan seçilir.",
        props: { game: ONE_OF(["petshop", "squad", "castle", "batak", "chess", "sudoku", "mines", "nonogram", "n2048", "kelime", "tubes", "rope", "bus", "solitaire", "memory"], "petshop: Pati Dükkânı (petshop, hayvan bakımı), squad: Takım Koşusu, castle: Kale Nöbeti (kule savunma), chess: satranç, mines: mayın tarlası, n2048: 2048, kelime: kelime tahmini, tubes: renk sıralama, memory: hafıza kartları, rope: ip çözme (3B), bus: Otobüs Durağı (3B)"), level: STR("kolay, orta, zor, usta; sudokuda uzman, kelimede gunluk; batakta tek-kolay ya da esli-orta, satrançta tek-kolay, tek-orta, tek-zor ya da iki gibi") },
        required: ["game"], instant: true,
        describe: a => `🎮 Oyunu Aç: ${a.game}${a.level ? ` (${a.level})` : ''}`,
        async run(a, ctx) {
            const { GAMES } = await import("./games-list.js");
            const g = GAMES[a.game];
            if (!g) throw new Error("Böyle bir oyun yok.");
            const [{ defaultLevel, levelLock }, saved] = await Promise.all([import("./games-locks.js"), learningDoc(ctx, 'games', 'progress')]);
            const ids = Object.keys(g.levels), asked = foldText(textOf(a.level)).replace(/\s+/g, '-');
            const level = ids.find(id => id === asked) || (asked && ids.find(id => id.endsWith(`-${asked}`))) || (asked ? null : defaultLevel(a.game, saved));
            if (!level) throw new Error(`Bu oyunun zorlukları: ${ids.join(', ')}.`);
            const lock = levelLock(a.game, level, saved);
            if (lock) throw new Error(`${g.name} ${g.levels[level].name} henüz kilitli. ${lock.text}.`);
            await openView(ctx, 'view-games');
            const { startFromAssistant } = await import("./games.js");
            await startFromAssistant(a.game, level);
            return `${g.name} (${g.levels[level].name}) açıldı.`;
        }
    },

    // ---------- Uygulama ----------
    search_records: {
        description: "Uygulamanın bütün kayıtlarında ada göre arar: kitap, film, ödev, işlem, sabit gider, besin, alışveriş, hatırlatıcı, ilaç, sakladıkları, notlar, altı çizilenler. Kaydın hangi bölümde olduğu belli değilse kullan.",
        props: { text: STR("Aranan sözcükler") }, required: ["text"],
        async run(a, ctx) {
            if (foldText(textOf(a.text)).length < 2) throw new Error("En az iki harf gerekli.");
            const { found, broken } = await (await import("./search.js")).searchRecords(ctx.uid, textOf(a.text));
            return `${found.length ? found.slice(0, 20).map(i => `${i.group}: ${i.title}${i.sub ? ` (${i.sub})` : ''}`).join(' | ') : 'Kayıt bulunamadı.'}${found.length > 20 ? ` ve ${found.length - 20} kayıt daha.` : ''}${broken ? ' Bazı bölümler okunamadı.' : ''}`;
        }
    },
    undo_last: {
        description: "Son iki dakikada silinen ya da hızlı eklenen son kaydı geri alır ('geri al', 'yanlış oldu, geri getir').",
        instant: true,
        describe: () => '↩️ Son işlemi geri al',
        async run() {
            const label = undoLast();
            if (!label) throw new Error("Geri alınabilecek yeni bir işlem yok. Kaydı düzeltmek için ilgili güncelleme ya da silme aracını kullan.");
            return `Geri alındı: ${label}.`;
        }
    },
    get_more_tools: {
        description: `Listende olmayan araçları açar. Gruplar: ${Object.entries(GROUPS).map(([id, g]) => `${id} (${g.about})`).join('; ')}.`,
        props: { groups: { type: "ARRAY", items: { type: "STRING", enum: Object.keys(GROUPS) }, description: "Gereken gruplar" } },
        required: ["groups"],
        async run(a) {
            const open = [].concat(a.groups || []).filter(g => GROUPS[g]);
            if (!open.length) throw new Error(`Gruplar: ${Object.keys(GROUPS).join(', ')}.`);
            return `Açıldı: ${open.flatMap(g => GROUPS[g].tools).join(', ')}. Şimdi isteği yerine getir.`;
        }
    },
    open_screen: {
        description: "Uygulamada bir ekranı açar ve sohbeti kapatır. Yalnızca kullanıcı bir ekrana gitmek istediğinde kullan.",
        props: { screen: ONE_OF(Object.keys(SCREENS), "Açılacak ekran") },
        required: ["screen"], instant: true,
        describe: a => `📱 Ekranı Aç: ${SCREENS[a.screen]?.[1] || a.screen}`,
        async run(a, ctx) {
            const screen = SCREENS[a.screen];
            if (!screen) throw new Error("Böyle bir ekran yok.");
            if (screen[2]) { ctx.closePanel(); await window.openChallenge(screen[2]); }
            else await openView(ctx, screen[0]);
            return `${screen[1]} açıldı.`;
        }
    },
    open_profile_section: {
        description: "Profildeki bir ayar sayfasını açar ve sohbeti kapatır. Şifre, yedek ve hesap işlemlerini kullanıcı orada kendisi yapar.",
        props: { section: ONE_OF(Object.keys(PROFILE_PAGES), Object.entries(PROFILE_PAGES).map(([id, t]) => `${id}: ${t}`).join(', ')) }, required: ["section"], instant: true,
        describe: a => `📱 Ayarı Aç: ${PROFILE_PAGES[a.section] || a.section}`,
        async run(a, ctx) {
            if (!PROFILE_PAGES[a.section]) throw new Error("Böyle bir ayar sayfası yok.");
            ctx.closePanel();
            await window.openProfileSection(a.section);
            return `${PROFILE_PAGES[a.section]} açıldı.`;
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
