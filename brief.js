// Ana ekrandaki sabah ve akşam özeti. Yalnızca kayıtlardan hesaplanır; Gemini'ye istek göndermez.
import { db } from "./firebase-config.js";
import { collection, doc, getDoc, getDocs, query, setDoc, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { DEFAULT_GOALS, escapeHtml, formatLocalDateYMD, formatMoney, getFinanceCurrency, getNextSubscriptionDateStr, parseLocalDate, toMillisSafe } from "./utils.js";
import { byDue, daysLeft, leftText } from "./task-log.js";
import { backupAge } from "./backup-age.js";
import { activeDrops, dropText } from "./price-watch.js";
import { BUDGETS, budgetStatus, budgetText } from "./budget.js";

const STALE_MS = 60_000;
const PAYMENT_DAYS = 3;
let currentUid = null;
let drawnKey = '';
let drawnAt = 0;
let run = 0;
let timer = null;

const num = (v) => Number(v) || 0;
const whole = (n) => Math.round(n).toLocaleString('tr-TR');
const litres = (ml) => `${(ml / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} L`;
const slotEl = () => document.getElementById('dashboard-brief-slot');
const dayStart = (offset, now) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);

export function briefPeriod(now = new Date()) {
    const h = now.getHours();
    return h >= 5 && h < 12 ? 'sabah' : h >= 18 ? 'aksam' : null;
}
const keyOf = (now) => `${formatLocalDateYMD(now)}_${briefPeriod(now)}`;
const closedKey = () => `miz_brief_closed_${currentUid}`;
/** Gün içinde bir kez kapatılan özet o gün bir daha çıkmaz: sabahınki kapatıldıysa akşamki de açılmaz */
export const closedToday = (saved, now) => String(saved || '').startsWith(`${formatLocalDateYMD(now)}_`);
const isClosed = (now) => { try { return closedToday(localStorage.getItem(closedKey()), now); } catch { return false; } };

/** Kapatılan kart bütün cihazlarda kapalı kalır: settings/cards { brief: 'YYYY-AA-GG', week: 'YYYY-AA-GG' } */
export const shareClosed = (uid, card, day) => setDoc(doc(db, 'users', uid, 'settings', 'cards'), { [card]: day }, { merge: true }).catch(err => console.warn('Kapatılan kart paylaşılamadı:', err));

// Yedek uyarısı haftada bir gün çıkar, her sabah tekrarlanmaz
function nudgeToday(today) {
    const key = `miz_backup_nudge_${currentUid}`;
    try {
        const seen = localStorage.getItem(key);
        if (seen === today) return true;
        if (seen && (parseLocalDate(today) - parseLocalDate(seen)) / 86_400_000 < 7) return false;
        localStorage.setItem(key, today);
        return true;
    } catch { return false; }
}

async function readData(uid, now) {
    const col = (name) => collection(db, "users", uid, name);
    const rows = (q) => getDocs(q).then(s => s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })));
    const settings = (id) => getDoc(doc(db, "users", uid, "settings", id)).then(s => s.data() || {});
    const today = formatLocalDateYMD(now);
    const month = today.slice(0, 7);
    const since = dayStart(-1, now);
    const [foods, water, cal, wat, meds, medLogs, subs, budgets, watch, tasks, backup, cards] = await Promise.all([
        rows(query(col("calorieLogs"), where("createdAt", ">=", since))), rows(query(col("waterLogs"), where("createdAt", ">=", since))),
        settings("calories"), settings("water"),
        rows(col("meds_items")), rows(query(col("meds_logs"), where("dateStr", "==", today))),
        rows(col("finance_subscriptions")), rows(col(BUDGETS)), settings("priceWatch"),
        rows(query(col("tasks"), where("done", "==", false))), settings("backup"), settings("cards")
    ]);
    // Bütçe yoksa ayın işlemleri boşuna okunmaz
    const [txs, categories] = budgets.length ? await Promise.all([
        rows(query(col("finance_transactions"), where("dateStr", ">=", `${month}-01`), where("dateStr", "<=", `${month}-31`))), rows(col("finance_categories"))
    ]) : [[], []];
    // Ucuzlama kaydı varsa listede hâlâ durduğuna bakılır
    const names = watch.drops?.length ? (await rows(col("shoppingList"))).filter(i => !i.done).map(i => String(i.title || i.name || '')) : [];
    return { foods, water, cal, wat, meds, medLogs, subs, budgets, txs, categories, watch, names, tasks, backup, cards };
}

/** Okunan kayıtlardan özet satırları: { title, rows: [{ icon, text, view }], tip, ask } ya da null */
export function composeBrief(data, now, money, buildDosesFn = null) {
    const morning = briefPeriod(now) === 'sabah';
    const today = formatLocalDateYMD(now);
    const from = dayStart(0, now).getTime();
    const sum = (list, isToday, field) => list.filter(l => (toMillisSafe(l.createdAt) >= from) === isToday).reduce((n, l) => n + num(l[field]), 0);
    const goal = { kcal: num(data.cal.dailyCalorieGoal) || 2000, protein: num(data.cal.proteinGoal) || DEFAULT_GOALS.protein, water: num(data.wat.dailyGoal) || 2000 };
    const eaten = { kcal: sum(data.foods, !morning, 'kcal'), protein: sum(data.foods, !morning, 'protein'), water: sum(data.water, !morning, 'amount') };
    const rows = [];
    let tip = '';

    if (morning) {
        if (eaten.kcal > 0) rows.push({ icon: 'restaurant', view: 'view-history', text: `Dün ${whole(eaten.kcal)} kcal, ${whole(eaten.protein)} g protein aldın` });
        rows.push({ icon: 'flag', view: 'view-calories', text: `Bugünkü hedefin ${whole(goal.kcal)} kcal, ${whole(goal.protein)} g protein, ${litres(goal.water)} su` });
        if (eaten.kcal > 0 && eaten.protein < goal.protein * 0.8) tip = 'Dün protein hedefinin altında kaldın. Güne proteinli bir kahvaltıyla başla.';
        else if (eaten.water > 0 && eaten.water < goal.water * 0.8) tip = 'Dün suyu az içtin. İlk bardağını şimdi iç.';
        else if (eaten.kcal > 0) tip = 'Dün hedeflerine yakındın. Bugün de aynı düzeni sürdür.';
    } else {
        const left = { kcal: goal.kcal - eaten.kcal, protein: goal.protein - eaten.protein, water: goal.water - eaten.water };
        rows.push({
            icon: 'restaurant', view: 'view-calories',
            text: eaten.kcal <= 0 ? 'Bugün öğün kaydı yok'
                : `${left.kcal >= 0 ? `${whole(left.kcal)} kcal kaldı` : `Kalori hedefini ${whole(-left.kcal)} kcal geçtin`}, ${left.protein > 0 ? `${whole(left.protein)} g protein kaldı` : 'protein hedefi tamam'}`
        });
        rows.push({ icon: 'water_drop', view: 'view-water', text: left.water > 0 ? `${litres(left.water)} su kaldı` : 'Su hedefi tamam' });
        if (eaten.kcal <= 0) tip = 'Yediklerini asistana tek mesajda yazarsan hepsini kaydeder.';
        else if (left.protein >= 20 && left.kcal >= 200) tip = 'Kalan kalorine sığan, proteini yüksek bir öğün seç.';
        else if (left.water >= 500) tip = 'Yatmadan önce suyu birkaç bardağa bölerek tamamla.';
        else tip = 'Bugünü iyi kapattın.';
    }

    const waiting = data.meds?.length && buildDosesFn
        ? buildDosesFn(data.meds, data.medLogs, today).filter(d => d.med.frequency !== 'as_needed' && (d.status === 'pending' || d.status === 'snoozed'))
        : [];
    if (waiting.length) rows.push({ icon: 'medication', view: 'view-meds', text: `${waiting.length} ilaç/takviye dozu bekliyor, ilki ${waiting[0].time}` });

    const work = (data.tasks || []).filter(t => t.dueDate && daysLeft(t, now) <= 7).sort(byDue);
    if (work.length) rows.push({ icon: 'assignment', view: 'view-tasks', text: `${work[0].title}: ${leftText(work[0], now).toLocaleLowerCase('tr')}${work.length > 1 ? ` (+${work.length - 1} ödev)` : ''}` });
    if (data.backup && morning) {
        const age = backupAge(data.backup.lastDate, now);
        if (age.old && nudgeToday(today)) rows.push({ icon: 'save', view: 'view-profile', text: age.days === null ? 'Hiç yedek almadın: Profil, Veri Yedekleme' : `Son yedeğin ${age.days} günlük: Profil, Veri Yedekleme` });
    }

    if (morning && now.getDate() <= 3) rows.push({ icon: 'monitoring', view: 'view-report', text: `${new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleDateString('tr-TR', { month: 'long' })} karnen hazır` });

    const last = formatLocalDateYMD(dayStart(PAYMENT_DAYS, now));
    const tomorrow = formatLocalDateYMD(dayStart(1, now));
    const due = data.subs.filter(s => s.active !== false).map(s => ({ ...s, dateStr: getNextSubscriptionDateStr({ ...s, todayDate: now }) }))
        .filter(s => s.dateStr && s.dateStr <= last).sort((a, b) => a.dateStr.localeCompare(b.dateStr));
    if (due.length) {
        const s = due[0];
        const when = s.dateStr === today ? 'bugün' : s.dateStr === tomorrow ? 'yarın' : `${Number(s.dateStr.slice(8))}. gün`;
        rows.push({ icon: 'event_upcoming', view: 'view-finance', text: `${s.title || 'Sabit gider'} ${when}: ${money(s.amount)}${due.length > 1 ? ` (+${due.length - 1} ödeme)` : ''}` });
    }
    const tight = budgetStatus(data.budgets, data.txs, data.categories).filter(b => b.state !== 'ok').sort((a, b) => b.pct - a.pct)[0];
    if (tight) rows.push({ icon: 'account_balance_wallet', view: 'view-finance-detail', text: budgetText(tight, money) });

    const drops = activeDrops(data.watch, data.names || [], today);
    if (drops.length) rows.push({ icon: 'trending_down', view: 'view-shopping', text: `${dropText(drops[0])}${drops.length > 1 ? ` (+${drops.length - 1} ürün)` : ''}` });

    return {
        title: morning ? 'Sabah özeti' : 'Akşam özeti', rows, tip,
        ask: morning ? ['Günümü planla', 'Bugünümü planla: hedeflerime göre öğün, su ve antrenman öner'] : ['Akşama ne yesem?', 'Kalan kalorime ve proteinime göre akşama ne yesem?']
    };
}

function hide() {
    const el = slotEl();
    if (el) { el.classList.add('hidden'); el.innerHTML = ''; }
    drawnKey = '';
}

/** Ana ekran özet kartı (haftalık özet de kullanır): { title, icon, rows, tip, ask } */
export function fillCard(el, { title, icon, rows, tip, ask }, onClose) {
    el.innerHTML = `
        <section class="mzr-card brief" aria-label="${title}">
            <div class="brief-head">
                <span class="material-symbols-rounded" aria-hidden="true">${icon}</span>
                <h2>${title}</h2>
                <button type="button" class="mzr-x" data-brief="close" aria-label="Özeti kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <ul>${rows.map(r => `<li><button type="button" data-brief-view="${r.view}"><span class="material-symbols-rounded" aria-hidden="true">${r.icon}</span><span>${escapeHtml(r.text)}</span></button></li>`).join('')}</ul>
            ${tip ? `<p class="brief-tip">${escapeHtml(tip)}</p>` : ''}
            <button type="button" class="mzr-btn mzr-secondary" data-brief="ask"><span class="material-symbols-rounded text-purple" aria-hidden="true">smart_toy</span>${ask[0]}</button>
        </section>`;
    el.classList.remove('hidden');
    el.onclick = (e) => {
        const view = e.target.closest('[data-brief-view]')?.dataset.briefView;
        const action = e.target.closest('[data-brief]')?.dataset.brief;
        if (view) {
            history.pushState({ view }, '', `?view=${view}`);
            window.showView(view);
        } else if (action === 'close') onClose();
        else if (action === 'ask') window.askAssistant(ask[1]);
    };
}

const draw = (brief, now) => fillCard(slotEl(), { ...brief, icon: briefPeriod(now) === 'sabah' ? 'wb_sunny' : 'bedtime' }, () => {
    try { localStorage.setItem(closedKey(), keyOf(now)); } catch {}
    shareClosed(currentUid, 'brief', formatLocalDateYMD(now));
    hide();
});

const dashboardVisible = () => document.visibilityState === 'visible' && !document.getElementById('view-dashboard')?.classList.contains('hidden');

async function refresh(force = false) {
    const uid = currentUid;
    const now = new Date();
    if (!uid) return;
    if (!briefPeriod(now) || isClosed(now)) return hide();
    if (!dashboardVisible() || (!force && drawnKey === keyOf(now) && Date.now() - drawnAt < STALE_MS)) return;
    const mine = ++run;
    try {
        const data = await readData(uid, now);
        if (data.cards.brief === formatLocalDateYMD(now)) {      // başka cihazda kapatılmış
            if (mine !== run || uid !== currentUid) return;
            try { localStorage.setItem(closedKey(), keyOf(now)); } catch { /* depo kapalıysa kayıt her açılışta yeniden okunur */ }
            return hide();
        }
        const buildDosesFn = data.meds.length ? (await import("./meds.js")).buildDoses : null;
        if (mine !== run || uid !== currentUid || isClosed(now)) return;
        draw(composeBrief(data, now, (v) => formatMoney(v, getFinanceCurrency(uid), 0), buildDosesFn), now);
        drawnKey = keyOf(now);
        drawnAt = Date.now();
    } catch (err) {
        console.warn("Günlük özet hazırlanamadı:", err);
    }
}

export function initBrief(uid) {
    currentUid = uid;
    refresh(true);
}

export function clearBrief() {
    clearTimeout(timer);
    currentUid = null;
    run++;
    hide();
}

document.addEventListener('viewChanged', (e) => { if (e.detail?.viewId === 'view-dashboard') refresh(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
// Öğün, su ya da harcama eklenince özet eski rakamla kalmasın
document.addEventListener('mizirap:summaryChanged', () => {
    clearTimeout(timer);
    timer = setTimeout(() => refresh(true), 800);
});
