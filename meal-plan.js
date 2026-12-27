// Haftalık yemek planı (users/{uid}/settings/mealPlan). Planı asistan yazar; bu pencere gösterir ve "Yedim" ile günlüğe ekler.
import "./screens/meal-plan.js";
import { db } from "./firebase-config.js";
import { doc, getDoc, setDoc, writeBatch, collection, increment, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, foldText, formatLocalDateYMD, parseLocalDate, settleSave } from "./utils.js";
import { openSheet, closeSheet, isSheetOpen } from "./sheet.js";
import { offerUndo } from "./undo.js";

export const MEALS = { kahvalti: ['Kahvaltı', 9], ogle: ['Öğle', 13], ara: ['Ara öğün', 16], aksam: ['Akşam', 19] };
const MODAL = 'meal-plan-modal';
const KEEP_DAYS = 7;                 // geçmiş günler bir hafta sonra plandan düşer
const planRef = (uid) => doc(db, "users", uid, "settings", "mealPlan");
const num = (v) => Math.max(0, Number(v) || 0);
const round1 = (n) => Math.round(n * 10) / 10;

export const dayLabel = (dateStr) => {
    const d = parseLocalDate(dateStr);
    return d ? d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }) : (String(dateStr || '').trim() || 'Tarih yok');
};
export const dayKcal = (day) => (Array.isArray(day?.meals) ? day.meals : []).reduce((n, m) => n + num(m?.kcal), 0);
export async function readPlan(uid) {
    const days = (await getDoc(planRef(uid))).data()?.days;
    return Array.isArray(days) ? days : [];
}

function cleanMeal(m) {
    const name = String(m?.name || '').trim().slice(0, 120);
    const kcal = Math.round(num(m?.kcal));
    if (!name || !kcal || kcal > 6000 || !MEALS[m.meal]) return null;
    return { meal: m.meal, name, kcal, protein: round1(num(m.protein)), karb: round1(num(m.carbs ?? m.karb)), yag: round1(num(m.fat ?? m.yag)), grams: Math.round(num(m.grams)) || 100, logged: false };
}

/** Verilen günler plana yazılır, öbür günler kalır. Yenmiş olarak işaretli aynı öğün işaretini korur. */
export async function savePlanDays(uid, days) {
    const today = formatLocalDateYMD();
    const old = await readPlan(uid);
    const order = Object.keys(MEALS);
    const fresh = days.map(d => {
        const before = old.find(o => o.dateStr === d.dateStr)?.meals || [];
        const meals = (Array.isArray(d.meals) ? d.meals : []).map(cleanMeal).filter(Boolean).sort((a, b) => order.indexOf(a.meal) - order.indexOf(b.meal))
            .map(m => ({ ...m, logged: before.some(b => b.logged && b.meal === m.meal && foldText(b.name) === foldText(m.name)) }));
        return { dateStr: d.dateStr, meals };
    }).filter(d => d.meals.length);
    if (!fresh.length) throw new Error("Planda geçerli öğün yok.");
    const limit = parseLocalDate(today);
    limit.setDate(limit.getDate() - KEEP_DAYS);
    const replaced = new Set(fresh.map(d => d.dateStr));
    const next = [...old.filter(d => !replaced.has(d.dateStr) && d.dateStr >= formatLocalDateYMD(limit)), ...fresh].sort((a, b) => a.dateStr.localeCompare(b.dateStr));
    await setDoc(planRef(uid), { days: next, updatedAt: serverTimestamp() });
    offerUndo('Yemek planı kaydedildi', () => write(uid, old));
    return fresh;
}

const write = (uid, days) => setDoc(planRef(uid), { days, updatedAt: serverTimestamp() }).then(() => render(uid)).catch(err => {
    console.error("Yemek planı yazılamadı:", err);
    alert("Yemek planı kaydedilemedi.");
});

async function eat(uid, dateStr, index) {
    const days = await readPlan(uid);
    const meal = days.find(d => d.dateStr === dateStr)?.meals[index];
    if (!meal || meal.logged) return;
    const isToday = dateStr === formatLocalDateYMD();
    const at = parseLocalDate(dateStr) || new Date();
    at.setHours(MEALS[meal.meal][1]);
    const log = doc(collection(db, "users", uid, "calorieLogs"));
    const summary = doc(db, "users", uid, "summary", `daily-${dateStr}`);
    const mark = (list, logged) => list.map(d => d.dateStr !== dateStr ? d
        : { ...d, meals: d.meals.map((m, i) => i === index && m.name === meal.name ? { ...m, logged } : m) });
    const batch = writeBatch(db);
    batch.set(log, {
        name: meal.name, kcal: meal.kcal, protein: meal.protein, karb: meal.karb, yag: meal.yag, amount: meal.grams, type: 'Food', dateStr,
        createdAt: isToday ? serverTimestamp() : Timestamp.fromDate(at)
    });
    batch.set(summary, { caloriesConsumed: increment(meal.kcal) }, { merge: true });
    batch.set(planRef(uid), { days: mark(days, true) }, { merge: true });
    await settleSave(batch.commit());
    offerUndo(`${meal.name} eklendi`, async () => {
        try {
            const back = writeBatch(db);
            back.delete(log);
            back.set(summary, { caloriesConsumed: increment(-meal.kcal) }, { merge: true });
            back.set(planRef(uid), { days: mark(await readPlan(uid), false) }, { merge: true });
            await back.commit();
            render(uid);
        } catch (err) {
            console.error("Geri alınamadı:", err);
            alert("Geri alınamadı. Bağlantını kontrol et.");
        }
    });
}

async function render(uid) {
    if (!isSheetOpen(MODAL)) return;
    const body = document.getElementById('meal-plan-body');
    let days;
    try {
        days = await readPlan(uid);
    } catch (err) {
        console.error("Yemek planı okunamadı:", err);
        body.innerHTML = '<p class="mzr-text">Yemek planı okunamadı. Bağlantını kontrol et.</p>';
        return;
    }
    const today = formatLocalDateYMD();
    const from = parseLocalDate(today);
    from.setDate(from.getDate() - 1);          // dünü unutan da işaretleyebilsin
    const fromStr = formatLocalDateYMD(from);
    const shown = days.filter(d => {
        if (!d || typeof d !== 'object') return false;
        const ds = String(d.dateStr || '');
        return !parseLocalDate(ds) || ds >= fromStr;
    });
    const top = body.scrollTop;
    body.innerHTML = shown.length ? shown.map(d => {
        const ds = String(d.dateStr || '');
        const meals = Array.isArray(d.meals) ? d.meals : [];
        const validDate = Boolean(parseLocalDate(ds));
        return `
        <section class="plan-day">
            <h3><span>${ds === today ? 'Bugün' : escapeHtml(dayLabel(ds))}</span><small>${dayKcal(d).toLocaleString('tr-TR')} kcal</small></h3>
            <div class="mzr-group">${meals.map((m, i) => `
                <div class="mzr-row">
                    <span class="mzr-row-label">${escapeHtml(m?.name || '')}<small>${MEALS[m?.meal]?.[0] || 'Öğün'} • ${num(m?.kcal)} kcal • ${num(m?.protein)} g protein</small></span>
                    ${m?.logged ? '<span class="plan-done"><span class="material-symbols-rounded" aria-hidden="true">check</span>Yendi</span>'
        : validDate && ds <= today ? `<button type="button" class="plan-eat" data-day="${escapeHtml(ds)}" data-i="${i}" aria-label="${escapeHtml(m?.name || '')} yedim">Yedim</button>` : ''}
                </div>`).join('')}</div>
        </section>`;
    }).join('')
        : '<p class="mzr-text">Henüz plan yok. Asistan hedeflerine göre haftalık planını hazırlar, malzemeleri alışveriş listene ekler.</p>';
    body.scrollTop = top;
    document.getElementById('meal-plan-ask').textContent = shown.length ? 'Yeni plan hazırla' : 'Plan hazırla';
}

let bound = false;
export function openMealPlan(uid) {
    if (!uid) return;
    const modal = document.getElementById(MODAL);
    if (!bound) {
        bound = true;
        modal.querySelector('.mzr-scrim').addEventListener('click', () => closeSheet(MODAL));
        document.getElementById('meal-plan-body').addEventListener('click', async (e) => {
            const btn = e.target.closest('.plan-eat');
            if (!btn || btn.disabled) return;
            btn.disabled = true;
            const id = localStorage.getItem('uid');
            try {
                await eat(id, btn.dataset.day, Number(btn.dataset.i));
            } catch (err) {
                console.error("Öğün eklenemedi:", err);
                alert("Öğün eklenemedi. Bağlantını kontrol et.");
            }
            render(id);
        });
        document.getElementById('meal-plan-ask').addEventListener('click', () => {
            closeSheet(MODAL);
            window.askAssistant('Bugünden başlayarak 7 günlük yemek planı hazırla, malzemeleri alışveriş listeme ekle');
        });
    }
    document.getElementById('meal-plan-body').innerHTML = '';
    openSheet(MODAL);
    render(uid);
}
