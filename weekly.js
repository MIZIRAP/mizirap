// Haftalık özet: pazar günü ana ekranda tek kart. Yalnızca kayıtlardan hesaplanır; Gemini'ye istek göndermez.
import { db } from "./firebase-config.js";
import { collection, doc, getDoc, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { DEFAULT_GOALS, dayAverage, formatLocalDateYMD, formatMoney, fromCents, getFinanceCurrency, toCents } from "./utils.js";
import { fillCard, shareClosed } from "./brief.js";
import { sleepText } from "./body-log.js";
import { readingStats } from "./read-log.js";

const num = (v) => Number(v) || 0;
const whole = (n) => Math.round(n).toLocaleString('tr-TR');
const litres = (ml) => `${(ml / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} L`;
const mean = (list) => list.length ? list.reduce((n, v) => n + v, 0) / list.length : 0;
const STALE_MS = 10 * 60_000;
let currentUid = null, run = 0, drawnAt = 0;

const slot = () => document.getElementById('dashboard-week-slot');
const closedKey = () => `miz_week_closed_${currentUid}`;
const isClosed = (day) => { try { return localStorage.getItem(closedKey()) === day; } catch { return false; } };
const daysBack = (now, from, count) => Array.from({ length: count }, (_, i) => formatLocalDateYMD(new Date(now.getFullYear(), now.getMonth(), now.getDate() - from + i)));

export async function readWeek(uid, now) {
    const col = (name) => collection(db, "users", uid, name);
    const since = daysBack(now, 13, 1)[0], today = formatLocalDateYMD(now);
    const rows = (name) => getDocs(query(col(name), where("dateStr", ">=", since), where("dateStr", "<=", today))).then(s => s.docs.map(d => d.data()));
    const one = (name, id) => getDoc(doc(col(name), id)).then(s => s.data() || {});
    const months = [...new Set(daysBack(now, 6, 7).map(d => d.slice(0, 7)))];
    const [days, cal, water, workouts, stretches, txs, english, reading, body, pages] = await Promise.all([
        Promise.all(daysBack(now, 13, 14).map(d => one("summary", `daily-${d}`).then(v => ({ ...v, day: d })))),
        one("settings", "calories"), one("settings", "water"), rows("workout_logs"), rows("stretch_sessions"), rows("finance_transactions"), one("english", "progress"), one("reading", "progress"),
        rows("body_logs"), Promise.all(months.map(m => one("reading_days", m).then(d => [m, d.days || {}]))).then(Object.fromEntries)
    ]);
    return { days, cal, water, workouts, stretches, txs, english, reading, body, pages };
}

/** Okunan iki haftalık kayıttan kart: { title, rows, tip, ask } ya da kayıt yoksa null */
export function composeWeek(data, now, money) {
    const start = daysBack(now, 6, 1)[0];
    const split = (list, dayOf) => [list.filter(x => dayOf(x) >= start), list.filter(x => dayOf(x) < start)];
    const byDate = (x) => x.dateStr || '';
    const [week] = split(data.days, d => d.day);
    const today = formatLocalDateYMD(now), logged = (field) => dayAverage(week.map(d => [d.day, d[field]]), today);
    const goal = { kcal: num(data.cal.dailyCalorieGoal) || DEFAULT_GOALS.kcal, water: num(data.water.dailyGoal) || DEFAULT_GOALS.water };
    const rows = [];

    const [sport, sportBefore] = split(data.workouts.filter(w => w.status === 'completed'), byDate).map(l => l.length);
    const stretch = Math.round(split(data.stretches, byDate)[0].reduce((n, s) => n + num(s.durationSeconds), 0) / 60);
    if (sport || sportBefore || stretch) {
        const change = sport === sportBefore ? '' : sportBefore ? `, geçen hafta ${sportBefore}` : '';
        rows.push({ icon: 'fitness_center', view: 'view-workout', text: `${sport ? `${sport} antrenman` : 'Bu hafta antrenman yok'}${change}${stretch ? `, ${stretch} dk esneme` : ''}` });
    }
    const kcal = logged('caloriesConsumed'), water = logged('waterAmount');
    if (kcal.days) rows.push({ icon: 'restaurant', view: 'view-calories', text: `${kcal.days} günün ortalaması ${whole(kcal.mean)} kcal (hedef ${whole(goal.kcal)})` });
    if (water.days) rows.push({ icon: 'water_drop', view: 'view-water', text: `Günde ortalama ${litres(water.mean)} su (hedef ${litres(goal.water)})` });

    const spent = split(data.txs.filter(t => t.type !== 'income'), byDate).map(l => fromCents(l.reduce((n, t) => n + toCents(t.amount), 0)));
    if (spent[0] || spent[1]) {
        const pct = spent[1] ? Math.round((spent[0] / spent[1] - 1) * 100) : 0;
        rows.push({ icon: 'account_balance_wallet', view: 'view-finance-detail', text: `${money(spent[0])} harcadın${pct ? `, geçen haftadan %${Math.abs(pct)} ${pct > 0 ? 'fazla' : 'az'}` : ''}` });
    }
    const [en] = split(Object.entries(data.english.days || {}).filter(([, m]) => num(m) > 0), ([d]) => d);
    const minutes = Math.round(en.reduce((n, [, m]) => n + num(m), 0));
    const reads = split(Object.values(data.reading.sessions || {}), byDate)[0].length;
    if (minutes) rows.push({ icon: 'translate', view: 'view-english', text: `${en.length} gün İngilizce, toplam ${minutes} dakika` });
    const [body] = split(data.body || [], byDate), slept = body.map(b => num(b.sleepMin)).filter(v => v > 0);
    if (slept.length) rows.push({ icon: 'bedtime', view: 'view-body', text: `Günde ortalama ${sleepText(Math.round(mean(slept)))} uyku (${slept.length} gece)` });
    const kilos = body.filter(b => num(b.weight) > 0).sort((a, b) => a.dateStr.localeCompare(b.dateStr)), shift = kilos.length > 1 ? num(kilos.at(-1).weight) - num(kilos[0].weight) : 0;
    if (Math.abs(shift) >= 0.1) rows.push({ icon: 'monitor_weight', view: 'view-body', text: `Kilon bu hafta ${Math.abs(shift).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} kg ${shift > 0 ? 'arttı' : 'azaldı'}` });
    const pages = readingStats(data.pages || {}, now).weekPages;
    if (pages) rows.push({ icon: 'menu_book', view: 'view-books', text: `${whole(pages)} sayfa kitap okudun` });
    if (reads) rows.push({ icon: 'auto_stories', view: 'view-reading', text: `${reads} hızlı okuma egzersizi` });
    if (!rows.length) return null;

    const tip = water.days >= 3 && water.mean < goal.water * 0.8 ? 'Gelecek hafta suya öncelik ver: günün ilk bardağını kahvaltıdan önce iç.'
        : sportBefore > sport ? 'Gelecek hafta antrenman günlerini şimdiden takvimine yaz.'
            : kcal.days && kcal.days < 4 ? 'Öğünlerini daha çok gün yazarsan ortalaman gerçeğe yaklaşır.'
                : sport >= 3 ? 'Spor düzenin iyi gidiyor, aynı günlerle sürdür.' : '';
    return { title: 'Haftan nasıl geçti', icon: 'calendar_view_week', rows, tip, ask: ['Haftamı değerlendir', 'Bu haftam nasıl geçti? Değerlendir ve gelecek hafta için iki öneri ver'] };
}

function hide() {
    const el = slot();
    if (el) { el.classList.add('hidden'); el.innerHTML = ''; }
    drawnAt = 0;
}

async function refresh() {
    const uid = currentUid, now = new Date(), day = formatLocalDateYMD(now);
    if (!uid) return;
    if (now.getDay() !== 0 || isClosed(day)) return hide();
    if (document.visibilityState !== 'visible' || document.getElementById('view-dashboard')?.classList.contains('hidden') || Date.now() - drawnAt < STALE_MS) return;
    const mine = ++run;
    try {
        if ((await getDoc(doc(db, 'users', uid, 'settings', 'cards'))).data()?.week === day) {      // başka cihazda kapatılmış
            try { localStorage.setItem(closedKey(), day); } catch { /* yeniden okunur */ }
            return hide();
        }
        const card = composeWeek(await readWeek(uid, now), now, (v) => formatMoney(v, getFinanceCurrency(uid), 0));
        if (mine !== run || uid !== currentUid || isClosed(day)) return;
        if (!card) return hide();
        fillCard(slot(), card, () => { try { localStorage.setItem(closedKey(), day); } catch {} shareClosed(uid, 'week', day); hide(); });
        drawnAt = Date.now();
    } catch (err) {
        console.warn('Haftalık özet hazırlanamadı:', err);
    }
}

export function initWeekly(uid) { currentUid = uid; drawnAt = 0; refresh(); }
export function clearWeekly() { currentUid = null; run++; hide(); }
document.addEventListener('viewChanged', (e) => { if (e.detail?.viewId === 'view-dashboard') refresh(); });
document.addEventListener('visibilitychange', refresh);
