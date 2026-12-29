// Günlük Görevler'in kuralları: hangi görevler seçilir, ne zaman tamam sayılır, altın ve seri. DOM ve Firestore yok.
// Kayıt: quests/{YYYY-AA} { days: { GG: { ids: [], done: [], coins } } }, tercihler quests/settings { off: [], pages, focus }
import { formatLocalDateYMD } from "./utils.js";

export const MAX_QUESTS = 5;
export const DAY_NEEDS = 3;             // gün bu kadar görevle seriye sayılır
export const QUEST_COINS = 2, ALL_COINS = 5;
export const DEFAULTS = { pages: 20, focus: 25 };

const litres = (ml) => `${(ml / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} L`;
// goal: hedef sayı, text: satırın altındaki durum
export const QUESTS = {
    water: { name: 'Su hedefini tamamla', icon: 'water_drop', view: 'view-water', tone: 'blue', goal: (d) => Number(d.waterGoal) || 2000, now: (d) => d.water, text: (n, g) => `${litres(n)} / ${litres(g)}` },
    meals: { name: 'Öğünlerini yaz', icon: 'restaurant', view: 'view-calories', tone: 'amber', goal: () => 2, now: (d) => d.meals, text: (n) => n ? `${n} kayıt var` : 'En az iki kayıt' },
    read: { name: (g) => `${g} sayfa oku`, icon: 'menu_book', view: 'view-books', tone: 'purple', goal: (d, s) => s.pages, now: (d) => d.pages, text: (n, g) => `${n} / ${g} sayfa` },
    english: { name: (g) => `${g} dakika İngilizce`, icon: 'translate', view: 'view-english', tone: 'green', goal: (d) => d.englishGoal || 20, now: (d) => Math.floor(d.english), text: (n, g) => `${n} / ${g} dakika` },
    move: { name: 'Antrenman ya da esneme yap', icon: 'fitness_center', view: 'view-workout', tone: 'purple', goal: () => 1, now: (d) => d.moves, text: (n) => n ? 'Yapıldı' : 'Bir seans yeter' },
    task: { name: 'Ödevinde ilerle', icon: 'assignment', view: 'view-tasks', tone: 'blue', goal: () => 1, now: (d) => d.taskWork, text: (n, g, d) => n ? 'Yapıldı' : d.nextTask ? `Sırada: ${d.nextTask}` : 'Bir adım bitir ya da odaklan' },
    focus: { name: (g) => `${g} dakika odaklan`, icon: 'timer', view: 'view-focus', tone: 'red', goal: (d, s) => s.focus, now: (d) => d.focus, text: (n, g) => `${n} / ${g} dakika` },
    sleep: { name: 'Uykunu yaz', icon: 'bedtime', view: 'view-body', tone: 'purple', goal: () => 1, now: (d) => d.slept, text: (n) => n ? 'Yazıldı' : 'Yatış ve kalkış saatin' }
};
export const cleanSettings = (s) => ({
    off: Array.isArray(s?.off) ? s.off.filter(id => QUESTS[id]) : [],
    pages: Math.min(200, Math.max(5, Math.round(Number(s?.pages)) || DEFAULTS.pages)),
    focus: Math.min(240, Math.max(10, Math.round(Number(s?.focus)) || DEFAULTS.focus))
});

/** Bugün yapılabilecek görevler: okunan kitap, seçilmiş İngilizce düzeyi, açık ödev yoksa o görev çıkmaz */
export const available = (d, s) => Object.keys(QUESTS).filter(id => !s.off.includes(id) && (id !== 'read' || d.hasBook) && (id !== 'english' || d.hasEnglish) && (id !== 'task' || d.hasTask));

const hash = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h ^ (h >>> 13)) >>> 0; };
/** Günün görevleri: su ve teslimi yaklaşan ödev her gün, ötekiler güne göre döner. keep: gün içinde biten görevler listede kalır */
export function pickQuests(day, d, s, keep = []) {
    const open = available(d, s), first = [...keep, ...['water', ...(d.taskSoon ? ['task'] : [])].filter(id => open.includes(id))];
    const rest = open.filter(id => !first.includes(id)).sort((a, b) => hash(day + a) - hash(day + b));
    const chosen = new Set([...new Set(first), ...rest].slice(0, Math.max(MAX_QUESTS, keep.length)));
    return Object.keys(QUESTS).filter(id => chosen.has(id));
}
export function questState(id, d, s, done = []) {
    const q = QUESTS[id], goal = q.goal(d, s), now = Math.max(0, Number(q.now(d)) || 0);
    return { id, goal, name: typeof q.name === 'function' ? q.name(goal) : q.name, icon: q.icon, view: q.view, tone: q.tone, part: Math.min(1, now / goal), done: done.includes(id) || now >= goal, text: q.text(now, goal, d) };
}
/** Yeni biten görevlerin altını; hepsi bitince ayrıca ödül verilir */
export function questCoins(ids, before, after) {
    const fresh = after.filter(id => !before.includes(id)).length, all = (l) => ids.length > 0 && ids.every(id => l.includes(id));
    return fresh * QUEST_COINS + (all(after) && !all(before) ? ALL_COINS : 0);
}

export const dayDone = (rec) => Boolean(rec?.ids?.length) && (rec.done?.length || 0) >= Math.min(DAY_NEEDS, rec.ids.length);
/** Seri: bugün henüz bitmediyse bozulmaz, yedi günde bir gün boş geçebilir. from: serinin baktığı en eski gün */
export function questStreak(months, now = new Date()) {
    let count = 0, missed = -99, i = 0, from = '';
    for (; i < 800; i++) {
        const day = formatLocalDateYMD(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i));
        from = day;
        if (dayDone(months[day.slice(0, 7)]?.[day.slice(8)])) count++;
        else if (i > 0) { if (i - missed < 7) break; missed = i; }
    }
    return { count, from };
}
/** Ay takvimi: pazartesi başlar, baştaki boşluklar null */
export function monthGrid(month) {
    const [y, m] = month.split('-').map(Number), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
    return [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => String(i + 1).padStart(2, '0'))];
}
export const shiftMonth = (month, n) => { const [y, m] = month.split('-').map(Number); return formatLocalDateYMD(new Date(y, m - 1 + n, 1)).slice(0, 7); };
