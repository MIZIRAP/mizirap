// Gün ekranının kuralları: ayrı ekranlardaki kayıtları tek çizelgede toplar, boş saatleri bulur, ne yapılabileceğini önerir.
// DOM ve Firestore yok. Saatler gün başından dakika olarak tutulur.
import { formatLocalDateYMD, parseLocalDate, toMillisSafe } from "./utils.js";

export const toMin = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim()); return m && m[1] < 24 && m[2] < 60 ? Number(m[1]) * 60 + Number(m[2]) : null; };
export const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const spanText = (m) => [m >= 60 && `${Math.floor(m / 60)} sa`, m % 60 && `${m % 60} dk`].filter(Boolean).join(' ');
const MEAL_AT = { kahvalti: ['Kahvaltı', 540], ogle: ['Öğle', 780], ara: ['Ara öğün', 960], aksam: ['Akşam', 1140] };
const KIND = { genel: ['notifications', 'blue'], su: ['water_drop', 'blue'], esneme: ['self_improvement', 'green'], antrenman: ['fitness_center', 'purple'], ogun: ['restaurant', 'amber'], ilac: ['medication', 'green'], kitap: ['menu_book', 'purple'], odev: ['assignment', 'blue'], uyku: ['bedtime', 'purple'] };
const MIN_GAP = 120, DAY_FROM = 540, DAY_TO = 1380;     // boşluk 09.00-23.00 arasında aranır

const runsOn = (r, date) => r.dateStr ? r.dateStr === date : !r.days?.length || r.days.includes(parseLocalDate(date).getDay());
const clockOf = (stamp, date) => { const ms = toMillisSafe(stamp), d = new Date(ms); return ms && formatLocalDateYMD(d) === date ? d.getHours() * 60 + d.getMinutes() : null; };
const lastDay = (date) => { const d = parseLocalDate(date); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };

/** Pazartesiden başlayan yedi gün */
export function weekOf(date) {
    const d = parseLocalDate(date), from = d.getDate() - (d.getDay() + 6) % 7;
    return Array.from({ length: 7 }, (_, i) => formatLocalDateYMD(new Date(d.getFullYear(), d.getMonth(), from + i)));
}

/** Bir günün kayıtları. Dönen her satır: { id, at (dakika ya da null), title, sub, icon, tone, done, view, dose?, routine (her gün yinelenen) } */
export function dayItems(date, src, now = new Date()) {
    const today = formatLocalDateYMD(now), minute = now.getHours() * 60 + now.getMinutes(), out = [], add = (x) => out.push({ at: null, sub: '', done: false, ...x });
    for (const d of src.doses || []) if (d.med.frequency !== 'as_needed') add({ id: `med:${d.logId}`, at: toMin(d.time), title: d.med.name || 'İlaç', sub: d.status === 'skipped' ? 'Atlandı' : [d.med.doseAmount, d.med.doseUnit].filter(Boolean).join(' '), icon: 'medication', tone: 'green', done: d.status === 'taken', view: 'view-meds', dose: d, routine: true });
    for (const r of src.reminders || []) {
        if (!r.active || !r.times?.length || !runsOn(r, date)) continue;
        const [icon, tone] = KIND[r.kind] || KIND.genel, doneTo = r.done?.dateStr === date ? toMin(r.done.time) : null, times = r.times.map(toMin).filter(t => t !== null);
        const row = (at, sub = '') => add({ id: `rem:${r.id}:${at}`, at, title: r.title || 'Hatırlatıcı', sub, icon, tone, done: doneTo !== null && at <= doneTo, view: 'view-reminders', routine: !r.dateStr && !r.days?.length });
        // Gün boyu yinelenen (iki saatte bir su gibi) çizelgeyi doldurmasın: yalnızca sıradaki saati görünür
        if (times.length > 3) row((date === today && times.find(t => t >= minute && !(doneTo >= t))) || (date === today ? times.at(-1) : times[0]), `Günde ${times.length} kez, ${hhmm(times[0])} ile ${hhmm(times.at(-1))} arası`);
        else times.forEach(t => row(t));
    }
    for (const t of src.tasks || []) {
        const steps = t.steps?.length ? `${t.steps.filter(s => s.done).length} / ${t.steps.length} adım` : '';
        if (t.dueDate === date) add({ id: `task:${t.id}`, at: toMin(t.dueTime), title: t.title, sub: [t.done ? 'Bitti' : 'Teslim günü', t.course, !t.done && steps].filter(Boolean).join(', '), icon: 'assignment', tone: 'blue', done: Boolean(t.done), view: 'view-tasks' });
        else if (date === today && !t.done && t.dueDate < today) add({ id: `task:${t.id}`, title: t.title, sub: 'Teslim günü geçti', icon: 'assignment', tone: 'red', view: 'view-tasks' });
    }
    for (const m of src.plan?.find(d => d.dateStr === date)?.meals || []) add({ id: `meal:${m.meal}:${m.name}`, at: MEAL_AT[m.meal]?.[1] ?? null, title: m.name, sub: `${MEAL_AT[m.meal]?.[0] || 'Öğün'} planı, ${Math.round(m.kcal)} kcal`, icon: 'restaurant', tone: 'amber', done: Boolean(m.logged), view: 'view-calories' });
    const dom = Number(date.slice(8)), end = lastDay(date);
    for (const s of src.subs || []) if (s.active !== false && (!s.startDateStr || s.startDateStr <= date) && !(s.until && date > s.until) && Math.min(Number(s.dayOfMonth) || 1, end) === dom) add({ id: `sub:${s.id}`, title: s.title, sub: `Aylık ödeme, ${src.money ? src.money(s.amount) : s.amount}`, icon: 'credit_card', tone: 'red', done: date < today, view: 'view-finance' });
    // Olmuş olanlar: antrenman, esneme, odak
    for (const w of src.workouts || []) if (w.status === 'completed') add({ id: `wo:${w.id}`, at: clockOf(w.completedAt || w.createdAt, date), title: w.splitName || w.name || 'Antrenman', sub: w.durationSeconds ? spanText(Math.max(1, Math.round(w.durationSeconds / 60))) : 'Antrenman', icon: 'fitness_center', tone: 'purple', done: true, view: 'view-workout' });
    for (const w of src.stretches || []) add({ id: `st:${w.id}`, at: clockOf(w.createdAt, date), title: w.name || 'Esneme', sub: w.durationSeconds ? spanText(Math.max(1, Math.round(w.durationSeconds / 60))) : 'Esneme', icon: 'self_improvement', tone: 'green', done: true, view: 'view-stretch' });
    for (const f of src.focus || []) add({ id: `fo:${f.id}`, at: clockOf(Number(String(f.id).slice(2)) || f.createdAt, date), title: f.label || 'Odak', sub: `${spanText(Math.max(1, Math.round(f.minutes)))} odaklandın`, icon: 'timer', tone: 'red', done: true, view: 'view-focus' });
    return out;
}

/** Boş saatlere öneri: en yakın ödev, hareket, okunan kitap. En çok üç */
function ideas(date, src, items) {
    const list = [], task = (src.tasks || []).filter(t => !t.done && t.dueDate >= date).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    if (task) list.push({ text: `"${task.title}" ödevine bakabilirsin`, view: 'view-focus' });
    if (!items.some(i => /^(wo|st):/.test(i.id))) list.push({ text: 'Antrenman ya da esneme sığar', view: 'view-workout' });
    if (src.books?.[0]) list.push({ text: `"${src.books[0].title}" kitabına devam edebilirsin`, view: 'view-books' });
    return list;
}

/** Çizelge: { all: saatsizler, rows: saatliler, boşluklar ve "şimdi" çizgisi, open: bekleyen sayısı, next: sıradaki } */
export function dayPlan(date, src, now = new Date()) {
    const today = formatLocalDateYMD(now), isToday = date === today, minute = now.getHours() * 60 + now.getMinutes(), items = dayItems(date, src, now);
    const timed = items.filter(i => i.at !== null).sort((a, b) => a.at - b.at || a.title.localeCompare(b.title, 'tr')), all = items.filter(i => i.at === null).sort((a, b) => a.done - b.done);
    const rows = [], tips = date >= today ? ideas(date, src, items) : [];
    let free = date < today ? Infinity : isToday ? Math.max(DAY_FROM, Math.ceil(minute / 15) * 15) : DAY_FROM, gaps = 0;
    const gap = (to) => { const end = Math.min(to, DAY_TO); if (end - free >= MIN_GAP && gaps < 3) { const tip = tips[gaps++]; rows.push({ gap: true, at: free, to: end, text: `${spanText(end - free)} boş`, tip: tip?.text || '', view: tip?.view || '' }); } };
    let marked = !isToday;
    const mark = () => { if (!marked) { marked = true; rows.push({ now: true, at: minute }); } };
    for (const i of timed) {
        if (i.at >= minute) mark();
        gap(i.at);
        rows.push(i);
        free = Math.max(free, i.at + 30);
    }
    mark();
    // Bütünüyle boş günde tek boşluk yerine ekranın kendi yazısı çıkar
    if (timed.length) gap(DAY_TO);
    const left = items.filter(i => !i.done), ahead = timed.filter(i => !i.done && (!isToday || i.at >= minute));
    return { date, isToday, all, rows, total: items.length, open: left.length, next: ahead[0] || null, late: isToday ? timed.filter(i => !i.done && i.at < minute).length : 0, tips };
}

/** Büyük tarihin altındaki tek cümle */
export function dayLine(p, now = new Date()) {
    const today = formatLocalDateYMD(now);
    if (!p.total) return p.date < today ? 'Bu güne ait kayıt yok.' : 'Bu gün bomboş.';
    if (p.date < today) return `${p.total - p.open} / ${p.total} iş tamam.`;
    if (!p.open) return p.isToday ? 'Bugünlük her şey tamam.' : `${p.total} kayıt, hepsi tamam.`;
    if (p.next) return p.isToday ? `Sırada ${hhmm(p.next.at)}, ${p.next.title}.` : `${p.open} iş var, ilki ${hhmm(p.next.at)}.`;
    return p.late ? `${p.late} iş bekliyor.` : `${p.open} iş var.`;
}
