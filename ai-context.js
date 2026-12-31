// Asistana her istekte verilen güncel durum: hedefler, bugünün toplamları, türler, hatırlananlar. Bir dakika saklanır; kayıt değişince yenilenir.
import { db } from "./firebase-config.js";
import { collection, doc, getDoc, getDocs, limit, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { DEFAULT_GOALS, buildProfileContextLine, formatLocalDateYMD, getFinanceCurrency, toMillisSafe } from "./utils.js";
import { formatAiMoney, readAll, toolContext } from "./ai-actions.js";
import { AI_NOTES, bodyCareContext, learningContext } from "./ai-tools.js";
import { CHALLENGE_CONFIGS, isChallengeFinished } from "./challenges.js";
import { getDailySummaryRef } from "./dashboard.js";
import { fetchSharedProfile } from "./sharedState.js";
import { sleepText } from "./body-log.js";
import { buildDoses } from "./meds.js";
import { loadPortions } from "./food-portions.js";
import { DEFAULTS, QUESTS } from "./quest-core.js";
import { byDue, leftText } from "./task-log.js";

let currentUid = null;
export const setContextUser = (uid) => { currentUid = uid; invalidateAiContextCache(); };

let _cachedContext = null;
let _cachedContextAt = 0;
let _building = null, _version = 0;

const pos = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : 0; };
const extrasOf = (l) => [
    ['Lif', pos(l.lif ?? l.fiber), 'g'],
    ['Şeker', pos(l.seker ?? l.sugar), 'g'],
    ['DoymuşYağ', pos(l.doymusYag ?? l.saturatedFat), 'g'],
    ['Tuz', pos(l.tuz ?? l.sodium), 'mg']
].filter(([, v]) => v > 0);

/** Günün öğünlerini, miktarlarını, toplam kaloriyi, makroları (ve varsa lif vb.) ve hedefleri AI bağlamı olarak biçimler */
export function formatTodayNutrition({ logs = [], summary = null, calorieSettings = null } = {}) {
    const foods = (logs || [])
        .filter(d => d && (d.type === 'Food' || !d.type))
        .sort((a, b) => toMillisSafe(a.createdAt) - toMillisSafe(b.createdAt));

    let kcalLog = 0, p = 0, c = 0, f = 0;
    const extraTotals = new Map();
    const mealLines = foods.map(d => {
        const kcal = Math.round(pos(d.kcal));
        const pr = pos(d.protein), ca = pos(d.karb ?? d.carbs), fa = pos(d.yag ?? d.fat);
        kcalLog += kcal; p += pr; c += ca; f += fa;
        const extras = extrasOf(d);
        extras.forEach(([label, val, unit]) => {
            const cur = extraTotals.get(label) || { val: 0, unit };
            cur.val = Math.round((cur.val + val) * 10) / 10;
            extraTotals.set(label, cur);
        });
        const ms = toMillisSafe(d.createdAt);
        const time = ms > 0 ? `${new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} ` : '';
        const amount = pos(d.amount);
        const parts = [
            amount ? `${amount} ${d.unit || 'g'}` : '',
            `${kcal} kcal`,
            (pr || ca || fa) ? `P:${pr}g K:${ca}g Y:${fa}g` : '',
            ...extras.map(([label, val, unit]) => `${label}:${val}${unit}`)
        ].filter(Boolean);
        return `${time}${d.name || 'Öğün'} (${parts.join(', ')})`;
    });

    const sumCal = Math.round(pos(summary?.caloriesConsumed ?? summary?.consumedCalories));
    const totalCal = foods.length ? (Math.round(kcalLog) || sumCal) : sumCal;
    const calGoal = Math.round(pos(calorieSettings?.dailyCalorieGoal ?? summary?.caloriesGoal));
    const pGoal = Math.round(pos(calorieSettings?.proteinGoal) || DEFAULT_GOALS.protein);
    const cGoal = Math.round(pos(calorieSettings?.karbGoal) || DEFAULT_GOALS.karb);
    const fGoal = Math.round(pos(calorieSettings?.yagGoal) || DEFAULT_GOALS.yag);
    const water = Math.round(pos(summary?.waterAmount));

    const calPart = calGoal > 0
        ? `${totalCal} / ${calGoal} kcal (%${Math.round((totalCal / calGoal) * 100)} hedef), ${calGoal >= totalCal ? `kalan ${calGoal - totalCal} kcal` : `hedef ${totalCal - calGoal} kcal aşıldı`}, ${pGoal > p ? `kalan protein ${Math.round(pGoal - p)} g` : 'protein hedefi tamam'}`
        : `${totalCal} kcal (hedef belirlenmemiş)`;
    const macroParts = [];
    if (foods.length || p || c || f) {
        macroParts.push(`P:${Math.round(p)}g${pGoal ? `/${pGoal}g` : ''} K:${Math.round(c)}g${cGoal ? `/${cGoal}g` : ''} Y:${Math.round(f)}g${fGoal ? `/${fGoal}g` : ''}`);
    }
    extraTotals.forEach(({ val, unit }, label) => macroParts.push(`${label}:${val}${unit}`));

    const head = `Bugün: ${calPart}, ${water} ml su${macroParts.length ? `, ${macroParts.join(', ')}` : ''}\n`;
    const meals = mealLines.length
        ? `Bugünkü öğünler (${mealLines.length} kayıt): ${mealLines.join(' ; ')}\n`
        : 'Bugünkü öğünler: kayıt yok\n';
    return head + meals;
}

/** Aynı anda istenen durum bir kez okunur; panel açılırken hazırlanan metin ilk mesajı bekletmez */
export function buildAiContext() {
    return _building ||= readContext(_version).finally(() => { _building = null; });
}
async function readContext(version) {
    if (!currentUid) return '';

    const now = Date.now();
    if (_cachedContext && (now - _cachedContextAt) < 60_000) {
        return _cachedContext;
    }

    const today = new Date();
    let ctx = `CTX:\nŞu an: ${formatLocalDateYMD(today)} ${today.toLocaleDateString('tr-TR', { weekday: 'long' })}, saat ${today.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}\n`;
    try {
        const todayStart = new Date();
        todayStart.setHours(0,0,0,0);
        
        const logsQ = query(collection(db, "users", currentUid, "calorieLogs"), where("createdAt", ">=", todayStart));
        const booksQ = query(collection(db, "users", currentUid, "books"), where("status", "==", "reading"));

        // Parallelize reads to reduce latency
        const [
            logsSnap,
            summarySnap,
            catSnap,
            pmSnap,
            booksSnap,
            challengesSnap,
            profileData,
            calSettingsSnap,
            waterSettingsSnap,
            notes,
            portions
        ] = await Promise.all([
            getDocs(logsQ).catch(e => { console.warn("logsQ error", e); return null; }),
            getDoc(getDailySummaryRef(currentUid)).catch(e => { console.warn("summary error", e); return null; }),
            getDocs(query(collection(db, "users", currentUid, "finance_categories"), limit(50))).catch(e => { console.warn("cat error", e); return null; }),
            getDocs(query(collection(db, "users", currentUid, "finance_payment_methods"), limit(50))).catch(e => { console.warn("pm error", e); return null; }),
            getDocs(booksQ).catch(e => { console.warn("books error", e); return null; }),
            getDocs(collection(db, "users", currentUid, "challenges")).catch(e => { console.warn("challenges error", e); return null; }),
            fetchSharedProfile(currentUid).catch(e => { console.warn("profile error", e); return null; }),
            getDoc(doc(db, "users", currentUid, "settings", "calories")).catch(e => { console.warn("calSettings error", e); return null; }),
            getDoc(doc(db, "users", currentUid, "settings", "water")).catch(e => { console.warn("waterSettings error", e); return null; }),
            readAll(AI_NOTES).catch(e => { console.warn("notes error", e); return null; }),
            loadPortions(currentUid).catch(e => { console.warn("portions error", e); return []; })
        ]);
        
        const todayLogs = logsSnap ? logsSnap.docs.map(d => d.data()) : [];
        const calSettings = (calSettingsSnap && calSettingsSnap.exists()) ? calSettingsSnap.data() : null;
        const summaryData = (summarySnap && summarySnap.exists()) ? summarySnap.data() : null;
        const profileLine = buildProfileContextLine({
            profile: profileData,
            calorieSettings: calSettings,
            waterSettings: (waterSettingsSnap && waterSettingsSnap.exists()) ? waterSettingsSnap.data() : null,
            summary: summaryData
        });
        if (profileLine) ctx += profileLine;
        const noteTexts = (notes || []).map(n => String(n.text || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
        if (noteTexts.length) ctx += `HATIRLANANLAR (kullanıcının kendi söyledikleri): ${noteTexts.map(t => `"${t}"`).join(', ')}\n`;

        if (portions.length) ctx += `PORSİYONLARI: ${portions.map(p => `${p.name}${p.unit && p.unit !== 'tek' ? ` ${p.unit}` : ''} ${p.grams} g/ml`).join(', ')}\n`;

        ctx += formatTodayNutrition({ logs: todayLogs, summary: summaryData, calorieSettings: calSettings });
        const mb = summaryData?.monthlyBalance;
        ctx += `FinCurrency: ${getFinanceCurrency(currentUid)}${typeof mb === 'number' ? `, MonthlyBalance: ${formatAiMoney(mb)}` : ''}\n`;

        if (catSnap && !catSnap.empty) {
            const catNames = catSnap.docs.map(d => `${d.data().name}(${d.id})`);
            ctx += `FinCat: ${catNames.join(',')}\n`;
        }

        if (pmSnap && !pmSnap.empty) {
            const pmNames = pmSnap.docs.map(d => `${d.data().name}(${d.id})`);
            ctx += `FinPM: ${pmNames.join(',')}\n`;
        }

        if (booksSnap && !booksSnap.empty) {
            const activeBooks = [];
            booksSnap.forEach(d => {
                const b = d.data();
                activeBooks.push(`${b.title}(${b.readPages || 0}/${b.totalPages || '?'})`);
            });
            if (activeBooks.length > 0) {
                ctx += `Books: ${activeBooks.join(',')}\n`;
            }
        }

        const challengeDocs = {};
        challengesSnap?.forEach(d => { challengeDocs[d.id] = d.data(); });
        const challengeSummary = Object.values(CHALLENGE_CONFIGS).map(cfg => {
            const c = challengeDocs[cfg.id];
            if (!c) return `${cfg.title}[${cfg.id}](başlanmadı)`;
            const day = isChallengeFinished(cfg, c) ? 'tamamlandı' : `Gün ${c.currentDay || 1}/${cfg.totalDays}`;
            return `${cfg.title}[${cfg.id}](${day}, max:${c.initialMax || '?'}, toplam:${c.totalReps || 0})`;
        });
        ctx += `Challenges: ${challengeSummary.join(', ')}\n`;
        ctx += (await Promise.all([
            bodyCareContext(toolContext()).catch(e => { console.warn('bodyCare error', e); return ''; }),
            learningContext(toolContext()).catch(e => { console.warn('learning error', e); return ''; }),
            dayLines(currentUid).catch(e => { console.warn('day error', e); return ''; })
        ])).join('');
    } catch(err) {
        console.error("Context build error:", err);
    }

    // Okurken bir kayıt değiştiyse bu metin saklanmaz
    if (version === _version) { _cachedContext = ctx; _cachedContextAt = now; }
    return ctx;
}

// Günün geri kalanı: ödevler, bekleyen dozlar, günlük görevler, uyku ve çalışma süresi
async function dayLines(uid) {
    const col = (name) => collection(db, "users", uid, name), today = formatLocalDateYMD(), rows = (s) => s.docs.map(d => ({ id: d.id, ...d.data() })), on = (name) => getDocs(query(col(name), where("dateStr", "==", today))).then(rows);
    const [tasks, body, quests, focus, workouts, meds, medLogs] = await Promise.all([
        getDocs(query(col("tasks"), where("done", "==", false))).then(rows), getDoc(doc(col("body_logs"), today)).then(s => s.data() || {}), getDoc(doc(col("quests"), today.slice(0, 7))).then(s => s.data()?.days?.[today.slice(8)]),
        on("focus_sessions"), on("workout_logs"), readAll("meds_items"), on("meds_logs")
    ]);
    const doses = meds.length ? buildDoses(meds, medLogs, today).filter(d => d.med.frequency !== 'as_needed' && (d.status === 'pending' || d.status === 'snoozed')) : [];
    const minutes = focus.reduce((n, f) => n + (Number(f.minutes) || 0), 0), open = tasks.filter(t => t.dueDate).sort(byDue), left = (quests?.ids || []).filter(id => QUESTS[id] && !quests.done?.includes(id));
    const name = (id) => typeof QUESTS[id].name === 'function' ? QUESTS[id].name(DEFAULTS[{ read: 'pages', focus: 'focus' }[id]] || 20) : QUESTS[id].name;
    return ['BUGÜN:',
        open.length ? `Ödevler: ${open.slice(0, 6).map(t => { const next = t.steps?.find(s => !s.done); return `${t.title} (${leftText(t)}${next ? `, sıradaki adım: ${next.t}` : ''})`; }).join('; ')}` : 'Açık ödev yok',
        doses.length && `Bekleyen dozlar: ${doses.slice(0, 8).map(d => `${d.med.name} ${d.time}`).join(', ')}`,
        quests && `Günlük görevler: ${left.length ? `kalan ${left.map(name).join(', ')}` : 'hepsi tamam'}`,
        Number(body.sleepMin) > 0 && `Dün gece uyku: ${sleepText(body.sleepMin)}`,
        minutes && `Bugün odak: ${minutes} dk`, workouts.some(w => w.status === 'completed') ? 'Bugün antrenman yapıldı' : 'Bugün antrenman yapılmadı'
    ].filter(Boolean).join('\n') + '\n';
}

export function invalidateAiContextCache() {
    _version++;
    _building = null;
    _cachedContext = null;
    _cachedContextAt = 0;
}

['mizirap:aiNotesChanged', 'mizirap:summaryChanged', 'mizirap:planChanged', 'viewChanged'].forEach(type => document.addEventListener(type, invalidateAiContextCache));
