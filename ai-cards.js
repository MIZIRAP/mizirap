// Yanıtın altındaki grafikli kartlar. Sayılar doğrudan kayıtlardan hesaplanır, modelden gelmez; Gemini'ye istek göndermez.
// Hangi soruda hangi kartın çıkacağını ai-router.js pickCard seçer. compose* DOM ve Firestore kullanmaz (testler buradan geçer).
import { db } from "./firebase-config.js";
import { collection, doc, getDoc, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { DEFAULT_GOALS, dayAverage, escapeHtml, formatLocalDateYMD, formatMoney, fromCents, getFinanceCurrency, parseLocalDate, toCents, toMillisSafe } from "./utils.js";
import { sleepText } from "./body-log.js";
import { readingStats } from "./read-log.js";
import { trendHtml } from "./trend.js";

const num = (v) => Number(v) || 0;
const whole = (n) => Math.round(n).toLocaleString('tr-TR');
const litres = (ml) => `${(ml / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} L`;
const back = (now, n) => formatLocalDateYMD(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
const lastDays = (now, n) => Array.from({ length: n }, (_, i) => back(now, n - 1 - i));
const weekday = (d) => parseLocalDate(d).toLocaleDateString('tr-TR', { weekday: 'short' });
const dayName = (d, now) => d === back(now, 0) ? 'Bugün' : d === back(now, 1) ? 'Dün' : parseLocalDate(d).toLocaleDateString('tr-TR', { weekday: 'long' });
/** Yedi günün çubukları; hiç değer yoksa null */
function week(now, valueOf, fmt) {
    const days = lastDays(now, 7).map(d => ({ d, v: Math.max(0, num(valueOf(d))) }));
    return days.some(x => x.v > 0) ? days.map(x => ({ v: x.v, label: weekday(x.d), name: dayName(x.d, now), text: fmt(x.v) })) : null;
}

// ---------- Kartlar ----------
// Her biri: { title, value, side, bars | rings | rows | tiles | trend, goal, color, ask: [düğme, mesaj], open: [düğme, ekran] } ya da kayıt yoksa null
const COMPOSE = {
    today({ days, foods, cal, water }, now) {
        const today = days.find(d => d.day === back(now, 0)) || {}, sum = (f) => foods.reduce((n, l) => n + num(l[f]), 0);
        const rings = [
            ['Su', num(today.waterAmount), num(water.dailyGoal) || DEFAULT_GOALS.water, litres, '--ring-water'],
            ['Kalori', num(today.caloriesConsumed) || sum('kcal'), num(cal.dailyCalorieGoal) || DEFAULT_GOALS.kcal, (v) => `${whole(v)} kcal`, '--ring-food'],
            ['Protein', sum('protein'), num(cal.proteinGoal) || DEFAULT_GOALS.protein, (v) => `${whole(v)} g`, '--ring-meds']
        ].map(([name, v, goal, fmt, color]) => ({ name, part: v / goal, text: fmt(v), left: v >= goal ? 'tamam' : `${fmt(goal - v)} kaldı`, color }));
        return { title: 'Bugün', value: '', rings, ask: ['Ne yesem?', 'Kalan kalorime ve proteinime göre ne yesem?'], open: ['Kalori ekranı', 'view-calories'] };
    },
    water({ days, water }, now) {
        const at = Object.fromEntries(days.map(d => [d.day, d.waterAmount])), bars = week(now, d => at[d], litres), goal = num(water.dailyGoal) || DEFAULT_GOALS.water;
        return bars && { title: 'Su', side: `Hedef ${litres(goal)}`, bars, goal, color: '--ring-water', ask: ['250 ml ekle', '250 ml su içtim'], open: ['Su ekranı', 'view-water'] };
    },
    food({ days, cal }, now) {
        const at = Object.fromEntries(days.map(d => [d.day, d.caloriesConsumed])), bars = week(now, d => at[d], (v) => `${whole(v)} kcal`), goal = num(cal.dailyCalorieGoal) || DEFAULT_GOALS.kcal;
        return bars && { title: 'Kalori', side: `Hedef ${whole(goal)} kcal`, bars, goal, color: '--ring-food', ask: ['Ne yesem?', 'Kalan kalorime ve proteinime göre ne yesem?'], open: ['Kalori ekranı', 'view-calories'] };
    },
    spendweek({ txs }, now, money) {
        const cents = {};
        txs.filter(t => t.type !== 'income').forEach(t => { cents[t.dateStr] = (cents[t.dateStr] || 0) + toCents(t.amount); });
        const bars = week(now, d => fromCents(cents[d] || 0), money), total = lastDays(now, 7).reduce((n, d) => n + (cents[d] || 0), 0);
        return bars && { title: 'Harcama', side: `7 günde ${money(fromCents(total))}`, bars, color: '--green', ask: ['Neye harcadım?', 'Bu ay en çok neye harcadım?'], open: ['Finans', 'view-finance'] };
    },
    spendmonth({ txs, categories }, now, money) {
        const month = back(now, 0).slice(0, 7), by = new Map(), names = Object.fromEntries(categories.map(c => [c.id, c.name]));
        txs.filter(t => t.type !== 'income' && String(t.dateStr).startsWith(month)).forEach(t => { const k = names[t.categoryId] || 'Diğer'; by.set(k, (by.get(k) || 0) + toCents(t.amount)); });
        const list = [...by].sort((a, b) => b[1] - a[1]), total = list.reduce((n, [, c]) => n + c, 0);
        if (!total) return null;
        const top = list.slice(0, 4), rest = list.slice(4).reduce((n, [, c]) => n + c, 0);
        if (rest) top.push(['Kalanlar', rest]);
        return {
            title: `${now.toLocaleDateString('tr-TR', { month: 'long' })} harcaman`, value: money(fromCents(total)), side: `${list.length} tür`, color: '--green',
            rows: top.map(([name, c]) => ({ name, part: c / top[0][1], text: money(fromCents(c)), pct: Math.round(c / total * 100) })), ask: ['Nasıl azaltırım?', 'Bu ayki harcamama bak, nereden kısabilirim?'], open: ['Finans', 'view-finance']
        };
    },
    sleep({ body }, now) {
        const at = Object.fromEntries(body.map(b => [b.dateStr, b.sleepMin])), bars = week(now, d => at[d], (v) => v ? sleepText(v) : 'Kayıt yok');
        return bars && { title: 'Uyku', side: `Ortalama ${sleepText(bars.reduce((n, b) => n + b.v, 0) / bars.filter(b => b.v).length)}`, bars, color: '--purple', open: ['Uyku ekranı', 'view-body'] };
    },
    weight({ body }, now) {
        const points = body.filter(b => num(b.weight) > 0).sort((a, b) => a.dateStr.localeCompare(b.dateStr)).map(b => ({ d: b.dateStr, v: num(b.weight) }));
        if (points.length < 2) return null;
        const kg = (v) => `${v.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} kg`, shift = points.at(-1).v - points[0].v;
        return { title: 'Kilo', value: kg(points.at(-1).v), side: Math.abs(shift) < 0.05 ? 'Değişmedi' : `30 günde ${shift > 0 ? '+' : '−'}${kg(Math.abs(shift))}`, trend: trendHtml(points, kg, 'Sohbette kilo'), open: ['Vücut ekranı', 'view-body'] };
    },
    workout({ workouts }, now) {
        const done = workouts.filter(w => w.status === 'completed'), at = {};
        done.forEach(w => { at[w.dateStr] = (at[w.dateStr] || 0) + Math.max(1, num(w.durationSeconds) / 60); });
        const bars = week(now, d => at[d], (v) => v ? `${whole(v)} dk` : 'Dinlenme');
        return bars && { title: 'Antrenman', side: `7 günde ${done.filter(w => w.dateStr >= back(now, 6)).length} antrenman`, bars, color: '--blue-fill', open: ['Antrenman', 'view-workout'] };
    },
    reading({ pages }, now) {
        const at = Object.fromEntries(readingStats(pages, now).week.map(x => [x.d, x.n])), bars = week(now, d => at[d], (v) => `${whole(v)} sayfa`);
        return bars && { title: 'Okuma', side: `7 günde ${whole(bars.reduce((n, b) => n + b.v, 0))} sayfa`, bars, color: '--amber', open: ['Kitaplar', 'view-books'] };
    },
    week({ days, cal, water, txs, workouts }, now, money) {
        const today = back(now, 0), from = back(now, 6), mean = (f) => dayAverage(days.map(d => [d.day, d[f]]), today), kcal = mean('caloriesConsumed'), ml = mean('waterAmount');
        const sport = workouts.filter(w => w.status === 'completed' && w.dateStr >= from).length, spent = txs.filter(t => t.type !== 'income' && t.dateStr >= from && t.dateStr <= today).reduce((n, t) => n + toCents(t.amount), 0);
        const tiles = [
            kcal.days && ['Günlük kalori', whole(kcal.mean), `hedef ${whole(num(cal.dailyCalorieGoal) || DEFAULT_GOALS.kcal)}`, '--ring-food'],
            ml.days && ['Günlük su', litres(ml.mean), `hedef ${litres(num(water.dailyGoal) || DEFAULT_GOALS.water)}`, '--ring-water'],
            sport && ['Antrenman', String(sport), 'son 7 günde', '--blue-fill'], spent && ['Harcama', money(fromCents(spent)), 'son 7 günde', '--green']
        ].filter(Boolean).map(([name, text, note, color]) => ({ name, text, note, color }));
        return tiles.length > 1 ? { title: 'Son 7 gün', value: '', tiles, open: ['Geçmiş', 'view-history'] } : null;
    }
};
/** Okunmuş kayıtlardan kart; kayıt yoksa null */
export const composeCard = (id, data, now, money) => COMPOSE[id]?.(data, now, money) || null;

// ---------- Okuma ----------
async function readFor(uid, id, now) {
    const at = (...path) => doc(db, 'users', uid, ...path), one = (...path) => getDoc(at(...path)).then(s => s.data() || {});
    const rows = (name, field, from) => getDocs(field ? query(collection(db, 'users', uid, name), where(field, '>=', from)) : collection(db, 'users', uid, name)).then(s => s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })));
    const need = {
        days: [['today', 'water', 'food', 'week'], () => Promise.all(lastDays(now, 7).map(d => one('summary', `daily-${d}`).then(v => ({ ...v, day: d }))))],
        cal: [['today', 'food', 'week'], () => one('settings', 'calories')], water: [['today', 'water', 'week'], () => one('settings', 'water')],
        foods: [['today'], () => rows('calorieLogs', 'createdAt', parseLocalDate(back(now, 0))).then(l => l.filter(f => toMillisSafe(f.createdAt) >= parseLocalDate(back(now, 0)).getTime()))],
        txs: [['spendweek', 'spendmonth', 'week'], () => rows('finance_transactions', 'dateStr', id === 'spendmonth' ? `${back(now, 0).slice(0, 7)}-01` : back(now, 6))],
        categories: [['spendmonth'], () => rows('finance_categories')], body: [['sleep', 'weight'], () => rows('body_logs', 'dateStr', back(now, id === 'weight' ? 30 : 6))],
        workouts: [['workout', 'week'], () => rows('workout_logs', 'dateStr', back(now, 6))],
        pages: [['reading'], () => Promise.all([...new Set(lastDays(now, 14).map(d => d.slice(0, 7)))].map(m => one('reading_days', m).then(d => [m, d.days || {}]))).then(Object.fromEntries)]
    };
    const wanted = Object.entries(need).filter(([, [ids]]) => ids.includes(id));
    return Object.fromEntries(await Promise.all(wanted.map(async ([k, [, read]]) => [k, await read()])));
}
/** Kartı okur; olmazsa null (yanıt kartsız da eksiksizdir) */
export async function loadCard(uid, id) {
    const now = new Date();
    try { return composeCard(id, await readFor(uid, id, now), now, (v) => formatMoney(v, getFinanceCurrency(uid), 0)); }
    catch (err) { console.warn('Grafik kartı hazırlanamadı:', err); return null; }
}

// ---------- Çizim ----------
const bars = ({ bars: list, goal = 0 }) => {
    const top = Math.max(goal * 1.12, ...list.map(b => b.v), 1);
    return `<div class="ch-bars">${goal ? `<span class="ch-goal" style="--at:${(goal / top).toFixed(3)}"></span>` : ''}${list.map((b, i) => `<button type="button" data-bar="${i}" aria-pressed="${i === list.length - 1}" aria-label="${escapeHtml(`${b.name}: ${b.text}`)}" style="--i:${i}"><span><i style="height:${Math.max(b.v ? 5 : 2, b.v / top * 100).toFixed(1)}%"></i></span><b>${escapeHtml(b.label)}</b></button>`).join('')}</div>`;
};
const rings = ({ rings: list }) => `<div class="ch-rings">${list.map((r, i) => `<div style="--c:var(${r.color});--i:${i}"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="30"/><circle class="ch-arc" cx="36" cy="36" r="30" pathLength="100" stroke-dasharray="${Math.min(100, Math.max(0, r.part * 100)).toFixed(1)} 100" ${r.part <= 0 ? 'hidden' : ''}/></svg><em>%${Math.round(r.part * 100)}</em><b>${escapeHtml(r.name)}</b><small>${escapeHtml(r.left)}</small></div>`).join('')}</div>`;
const rows = ({ rows: list }) => `<ul class="ch-rows">${list.map((r, i) => `<li style="--i:${i}"><span>${escapeHtml(r.name)}</span><b>${escapeHtml(r.text)}</b><i><i style="width:${Math.max(3, r.part * 100).toFixed(1)}%"></i></i></li>`).join('')}</ul>`;
const tiles = ({ tiles: list }) => `<div class="ch-tiles">${list.map((t, i) => `<div style="--c:var(${t.color});--i:${i}"><small>${escapeHtml(t.name)}</small><b>${escapeHtml(t.text)}</b><small>${escapeHtml(t.note)}</small></div>`).join('')}</div>`;

/** onAsk(metin): kartın soru düğmesi, onOpen(ekran): ekranı açar */
export function drawCard(card, { onAsk, onOpen }) {
    const el = document.createElement('section'), last = card.bars?.at(-1);
    el.className = 'ai-chart';
    el.style.setProperty('--c', `var(${card.color || '--blue-fill'})`);
    el.setAttribute('aria-label', `${card.title} grafiği`);
    el.innerHTML = `<div class="ch-head"><span>${escapeHtml(card.title)}${last ? ` · <span class="ch-day">${escapeHtml(last.name)}</span>` : ''}</span><span>${escapeHtml(card.side || '')}</span></div>
        ${last || card.value ? `<strong class="ch-value">${escapeHtml(last ? last.text : card.value)}</strong>` : ''}
        ${card.bars ? bars(card) : card.rings ? rings(card) : card.rows ? rows(card) : card.tiles ? tiles(card) : card.trend}
        <div class="ch-acts">${card.ask ? `<button type="button" data-ask>${escapeHtml(card.ask[0])}</button>` : ''}<button type="button" data-open>${escapeHtml(card.open[0])}</button></div>`;
    el.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if ('ask' in b.dataset) onAsk(card.ask[1]);
        else if ('open' in b.dataset) onOpen(card.open[1]);
        else if (b.dataset.bar) {
            const d = card.bars[Number(b.dataset.bar)];
            el.querySelectorAll('[data-bar]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
            el.querySelector('.ch-day').textContent = d.name;
            el.querySelector('.ch-value').textContent = d.text;
        }
    });
    return el;
}
