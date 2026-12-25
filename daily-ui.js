// Su ve kalori ekranlarının ortak parçaları: haftalık çubuklar, günlük kayıt satırı, +/− düğmeleri.
import { escapeHtml, formatLocalDateYMD } from "./utils.js";
import { makeSwipeRow } from "./swipe.js";

const DAY_LABELS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

export function startOfDay(date = new Date()) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function startOfWeek(date = new Date()) {
    const d = startOfDay(date);
    d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    return d;
}

export const logDate = (log) => log.createdAt?.toDate ? log.createdAt.toDate() : null;
export const isToday = (log) => { const d = logDate(log); return Boolean(d && d >= startOfDay()); };

// Pazartesiden pazara yedi çubuk; ortalama yalnızca geçen günlere bölünür
export function renderWeekBars(chart, average, { logs, field, goal, unit }) {
    if (!chart || !average) return;
    const monday = startOfWeek();
    const todayIndex = (new Date().getDay() + 6) % 7;
    const sums = {};
    logs.forEach(log => {
        const d = logDate(log);
        if (!d) return;
        const key = formatLocalDateYMD(d);
        sums[key] = (sums[key] || 0) + (Number(log[field]) || 0);
    });
    const days = DAY_LABELS.map((label, i) => ({
        label,
        amount: sums[formatLocalDateYMD(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i))] || 0
    }));
    const max = Math.max(goal, 1, ...days.map(d => d.amount));
    const total = days.reduce((sum, d) => sum + d.amount, 0);

    average.textContent = `Ort. ${Math.round(total / (todayIndex + 1))} ${unit}`;
    chart.innerHTML = days.map((day, i) => `
        <div class="flex flex-col items-center gap-2 flex-1" aria-label="${day.label}: ${Math.round(day.amount)} ${unit}">
            <div class="w-4 h-32 bg-track rounded-full relative overflow-hidden">
                <div class="absolute bottom-0 w-full rounded-full transition-all duration-500 ${i === todayIndex ? 'bg-green' : 'bg-blue'}" style="height: ${day.amount > 0 ? Math.max(5, (day.amount / max) * 100) : 0}%;"></div>
            </div>
            <span class="text-[10px] ${i === todayIndex ? 'font-bold text-ink' : 'text-ink-2'}">${day.label}</span>
        </div>`).join('');
}

// Sola kaydırınca silme düğmesi çıkan kayıt satırı (onDelete yoksa kaymaz)
export function swipeLogRow({ icon, color, title, sub, value, onDelete, onClick }) {
    const row = document.createElement('div');
    row.className = "relative w-full shrink-0";
    row.innerHTML = `
        ${onDelete ? `<button type="button" class="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 bg-red rounded-2xl text-white flex items-center justify-center z-0" aria-label="Sil">
            <span class="material-symbols-rounded text-xl">delete</span>
        </button>` : ''}
        <div class="relative z-10 flex items-center justify-between p-4 rounded-2xl bg-page w-full ${onClick ? 'cursor-pointer' : ''}" style="box-shadow: var(--raised);">
            <div class="flex items-center gap-4 min-w-0">
                <div class="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style="box-shadow: var(--inset);">
                    <span class="material-symbols-rounded text-${color}">${escapeHtml(icon)}</span>
                </div>
                <div class="min-w-0 pr-2">
                    <p class="text-sm font-bold text-ink truncate">${escapeHtml(title)}</p>
                    <p class="text-xs text-ink-2 truncate">${escapeHtml(sub)}</p>
                </div>
            </div>
            <span class="font-bold text-${color} whitespace-nowrap shrink-0">${escapeHtml(value)}</span>
        </div>`;
    const card = row.lastElementChild;
    if (onDelete) {
        makeSwipeRow(card, 80);
        row.firstElementChild.onclick = onDelete;
    }
    if (onClick) card.addEventListener('click', onClick);
    return row;
}

/**
 * Bir sayı alanını − / + düğmeleriyle bağlar. Alan <input> ya da metin olabilir.
 * @returns {{ get: () => number, set: (n: number) => void }}
 */
export function bindStepper({ display, minus, plus, step, min = 0, max }) {
    const el = document.getElementById(display);
    const isInput = el?.tagName === 'INPUT';
    let value = min;
    const show = () => { if (isInput) el.value = value; else if (el) el.textContent = value; };
    const set = (n) => {
        value = Math.min(max, Math.max(min, Math.round(Number(n) || 0)));
        show();
        el?.dispatchEvent(new CustomEvent('stepperchange'));
    };
    document.getElementById(minus).onclick = () => set(value - step);
    document.getElementById(plus).onclick = () => set(value + step);
    if (isInput) {
        // Yazarken alan boş kalabilsin; sınırlar alan bırakılınca uygulanır
        el.oninput = () => {
            value = Math.min(max, Math.max(0, parseInt(el.value, 10) || 0));
            if (Number(el.value) > max) show();
            el.dispatchEvent(new CustomEvent('stepperchange'));
        };
        el.onblur = () => set(value);
    }
    return { get: () => value, set };
}
