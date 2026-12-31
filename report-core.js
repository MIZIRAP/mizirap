// Aylık karnenin hesabı: iki ayın kayıtlarından karşılaştırmalı bölümler. DOM ve Firestore yok.
import { dayAverage, formatLocalDateYMD, toCents, fromCents } from "./utils.js";
import { sleepText } from "./body-log.js";
import { byLabel, minutesText } from "./focus-log.js";
import { dayDone } from "./quest-core.js";

const num = (v) => Number(v) || 0;
const sum = (list) => list.reduce((n, v) => n + v, 0);
const mean = (list) => list.length ? sum(list) / list.length : 0;
const whole = (n) => Math.round(n).toLocaleString('tr-TR');
const one = (n) => n.toLocaleString('tr-TR', { maximumFractionDigits: 1 });

export function monthName(month) { const [y, m] = month.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('tr-TR', { month: 'long' }); }
/** Süren ay, geçen ayın aynı günlerine kadar olan kısmıyla karşılaştırılır */
export function monthWindow(month, now = new Date()) {
    const today = formatLocalDateYMD(now), [y, m] = month.split('-').map(Number), prev = formatLocalDateYMD(new Date(y, m - 2, 1)).slice(0, 7), running = month === today.slice(0, 7);
    const day = running ? today.slice(8) : '31';
    return { month, prev, running, day: Number(day), has: (d) => String(d || '').startsWith(month) && d <= `${month}-${day}`, had: (d) => String(d || '').startsWith(prev) && d <= `${prev}-${day}` };
}

/**
 * data: { days, workouts, stretches, txs, categories, body, focus, tasks, books, english, pages, quests }
 * Dönen bölüm: { id, icon, tone, view, title, value, note, a, b, aText, bText, lines } (a bu ay, b geçen ay; b yoksa null)
 */
export function composeReport(data, month, money, now = new Date()) {
    const w = monthWindow(month, now), split = (list, dayOf = (x) => x.dateStr) => [(list || []).filter(x => w.has(dayOf(x))), (list || []).filter(x => w.had(dayOf(x)))];
    const out = [], add = (s) => { if (s.a || s.b) out.push(s); };

    const spent = split((data.txs || []).filter(t => t.type === 'expense')), cents = spent.map(l => sum(l.map(t => toCents(t.amount)))), income = split((data.txs || []).filter(t => t.type === 'income')).map(l => sum(l.map(t => toCents(t.amount))));
    const names = new Map((data.categories || []).map(c => [c.id, c.name])), groups = spent.map(l => { const m = new Map(); l.forEach(t => m.set(t.categoryId, (m.get(t.categoryId) || 0) + toCents(t.amount))); return m; });
    add({
        id: 'money', icon: 'account_balance_wallet', tone: 'green', view: 'view-finance-detail', title: 'Harcama', value: money(fromCents(cents[0])), a: cents[0], b: cents[1], aText: money(fromCents(cents[0])), bText: money(fromCents(cents[1])),
        note: income[0] ? `Gelir ${money(fromCents(income[0]))}, kalan ${money(fromCents(income[0] - cents[0]))}` : '',
        lines: [...groups[0]].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([id, v]) => { const old = groups[1].get(id) || 0; return { label: names.get(id) || 'Diğer', text: money(fromCents(v)), sub: old ? `geçen ay ${money(fromCents(old))}` : 'geçen ay yok' }; })
    });

    const nights = split(data.body).map(l => l.map(b => num(b.sleepMin)).filter(Boolean)), slept = nights.map(l => Math.round(mean(l)));
    add({ id: 'sleep', icon: 'bedtime', tone: 'purple', view: 'view-body', title: 'Uyku', value: nights[0].length ? sleepText(slept[0]) : 'Kayıt yok', a: slept[0], b: slept[1], aText: nights[0].length ? sleepText(slept[0]) : 'yok', bText: nights[1].length ? sleepText(slept[1]) : 'yok', note: nights[0].length ? `${nights[0].length} gecenin ortalaması` : '' });

    const pagesOf = (m, ok) => sum(Object.entries(data.pages?.[m] || {}).filter(([d]) => ok(`${m}-${d}`)).map(([, n]) => Math.max(0, num(n)))), pages = [pagesOf(w.month, w.has), pagesOf(w.prev, w.had)];
    const ended = split((data.books || []).filter(b => b.status === 'finished'), b => b.finishedAt).map(l => l.length);
    if (pages[0] || pages[1] || ended[0]) out.push({ id: 'read', icon: 'menu_book', tone: 'blue', view: 'view-books', title: 'Okuma', value: `${whole(pages[0])} sayfa`, a: pages[0], b: pages[1], aText: `${whole(pages[0])} sayfa`, bText: `${whole(pages[1])} sayfa`, note: ended[0] ? `${ended[0]} kitap bitti` : '' });

    const sport = split((data.workouts || []).filter(x => x.status === 'completed')).map(l => l.length), stretch = split(data.stretches).map(l => Math.round(sum(l.map(s => num(s.durationSeconds))) / 60));
    if (sport[0] || sport[1] || stretch[0]) out.push({ id: 'sport', icon: 'fitness_center', tone: 'purple', view: 'view-workout', title: 'Spor', value: `${sport[0]} antrenman`, a: sport[0], b: sport[1], aText: `${sport[0]} antrenman`, bText: `${sport[1]} antrenman`, note: stretch[0] ? `Ayrıca ${stretch[0]} dakika esneme` : '' });

    const kilos = split(data.body).map(l => l.filter(b => num(b.weight) > 0).sort((x, y) => x.dateStr.localeCompare(y.dateStr))), cur = kilos[0].at(-1), ref = kilos[1].at(-1) || (kilos[0].length > 1 ? kilos[0][0] : null);
    if (cur) {
        const diff = ref ? num(cur.weight) - num(ref.weight) : 0;
        out.push({ id: 'weight', icon: 'monitor_weight', tone: 'blue', view: 'view-body', title: 'Kilo', value: `${one(num(cur.weight))} kg`, a: 0, b: 0, note: !ref ? 'Karşılaştırmak için ikinci bir ölçü gerekir' : Math.abs(diff) < 0.05 ? `${kilos[1].length ? 'Geçen ayla' : 'Ay başıyla'} aynı` : `${kilos[1].length ? 'Geçen aya' : 'Ay başına'} göre ${one(Math.abs(diff))} kg ${diff > 0 ? 'fazla' : 'az'}` });
    }

    const focus = split(data.focus), mins = focus.map(l => sum(l.map(f => num(f.minutes)))), works = split((data.tasks || []).filter(t => t.done), t => t.doneAt).map(l => l.length);
    if (mins[0] || mins[1] || works[0]) out.push({ id: 'focus', icon: 'timer', tone: 'red', view: 'view-focus', title: 'Çalışma', value: mins[0] ? minutesText(mins[0]) : `${works[0]} ödev`, a: mins[0], b: mins[1], aText: minutesText(mins[0]), bText: minutesText(mins[1]), note: works[0] ? `${works[0]} ödev bitti` : '', lines: byLabel(focus[0]).slice(0, 3).map(g => ({ label: g.label, text: minutesText(g.minutes) })) });

    const lessons = split(Object.entries(data.english?.days || {}).map(([dateStr, n]) => ({ dateStr, n: num(n) }))), en = lessons.map(l => Math.round(sum(l.map(x => x.n))));
    add({ id: 'english', icon: 'translate', tone: 'green', view: 'view-english', title: 'İngilizce', value: minutesText(en[0]), a: en[0], b: en[1], aText: minutesText(en[0]), bText: minutesText(en[1]), note: lessons[0].length ? `${lessons[0].filter(x => x.n > 0).length} gün çalıştın` : '' });

    const today = formatLocalDateYMD(now), daily = (field) => split(data.days, d => d.day).map(l => dayAverage(l.map(d => [d.day, d[field]]), today));
    const water = daily('waterAmount'), litre = water.map(l => Math.round(l.mean));
    add({ id: 'water', icon: 'water_drop', tone: 'blue', view: 'view-water', title: 'Su', value: `${one(litre[0] / 1000)} L`, a: litre[0], b: litre[1], aText: `${one(litre[0] / 1000)} L`, bText: `${one(litre[1] / 1000)} L`, note: water[0].days ? `${water[0].days} günün ortalaması` : '' });
    const kcal = daily('caloriesConsumed'), avg = kcal.map(l => Math.round(l.mean));
    add({ id: 'kcal', icon: 'restaurant', tone: 'amber', view: 'view-calories', title: 'Kalori', value: `${whole(avg[0])} kcal`, a: avg[0], b: avg[1], aText: `${whole(avg[0])} kcal`, bText: `${whole(avg[1])} kcal`, note: kcal[0].days ? `Kayıt girdiğin ${kcal[0].days} günün ortalaması` : '' });

    const good = (m, ok) => Object.entries(data.quests?.[m] || {}).filter(([d, r]) => ok(`${m}-${d}`) && dayDone(r)).length, days = [good(w.month, w.has), good(w.prev, w.had)];
    add({ id: 'quests', icon: 'flag', tone: 'amber', view: 'view-quests', title: 'Günlük görevler', value: `${days[0]} gün`, a: days[0], b: days[1], aText: `${days[0]} gün`, bText: `${days[1]} gün`, note: 'En az 3 görevin bittiği günler' });
    return { ...w, sections: out };
}
export const reportText = (r) => r.sections.map(s => `${s.title}: ${s.value}${s.b ? ` (geçen ay ${s.bText})` : ''}${s.note ? `, ${s.note}` : ''}${s.lines?.length ? ` [${s.lines.map(l => `${l.label} ${l.text}`).join(', ')}]` : ''}`).join('\n');
