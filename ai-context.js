// Asistana her istekte verilen güncel durum: hedefler, bugünün toplamları, türler, hatırlananlar. Bir dakika saklanır; kayıt değişince yenilenir.
import { db } from "./firebase-config.js";
import { collection, doc, getDoc, getDocs, limit, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { buildProfileContextLine, formatLocalDateYMD, getFinanceCurrency } from "./utils.js";
import { formatAiMoney, readAll, toolContext } from "./ai-actions.js";
import { AI_NOTES, bodyCareContext, learningContext } from "./ai-tools.js";
import { CHALLENGE_CONFIGS, isChallengeFinished } from "./challenges.js";
import { getDailySummaryRef } from "./dashboard.js";
import { fetchSharedProfile } from "./sharedState.js";
import { sleepText } from "./body-log.js";
import { buildDoses } from "./meds.js";
import { DEFAULTS, QUESTS } from "./quest-core.js";
import { byDue, leftText } from "./task-log.js";

let currentUid = null;
export const setContextUser = (uid) => { currentUid = uid; invalidateAiContextCache(); };

let _cachedContext = null;
let _cachedContextAt = 0;
let _building = null, _version = 0;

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
            notes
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
            readAll(AI_NOTES).catch(e => { console.warn("notes error", e); return null; })
        ]);
        
        let p = 0, c = 0, f = 0;
        let foods = [];
        
        if (logsSnap) {
            logsSnap.forEach(docSnap => {
                const data = docSnap.data();
                if (data.type === 'Food' || !data.type) {
                    p += Number(data.protein || 0);
                    c += Number(data.karb || data.carbs || 0);
                    f += Number(data.yag || data.fat || 0);
                    if (data.name) foods.push(data.name);
                }
            });
        }

        const summaryData = (summarySnap && summarySnap.exists()) ? summarySnap.data() : null;
        const profileLine = buildProfileContextLine({
            profile: profileData,
            calorieSettings: (calSettingsSnap && calSettingsSnap.exists()) ? calSettingsSnap.data() : null,
            waterSettings: (waterSettingsSnap && waterSettingsSnap.exists()) ? waterSettingsSnap.data() : null,
            summary: summaryData
        });
        if (profileLine) ctx += profileLine;
        const noteTexts = (notes || []).map(n => String(n.text || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
        if (noteTexts.length) ctx += `HATIRLANANLAR (kullanıcının kendi söyledikleri): ${noteTexts.map(t => `"${t}"`).join(', ')}\n`;

        if (summaryData) {
            const sum = summaryData;
            const cal = sum.caloriesConsumed || sum.consumedCalories || 0;
            const w = sum.waterAmount || 0;
            const mb = sum.monthlyBalance;
            ctx += `Today: ${cal}kcal, ${w}ml, P:${Math.round(p)}g C:${Math.round(c)}g F:${Math.round(f)}g\n`;
            if (foods.length > 0) ctx += `Food: [${foods.join(',')}]\n`;
            ctx += `FinCurrency: ${getFinanceCurrency(currentUid)}${typeof mb === 'number' ? `, MonthlyBalance: ${formatAiMoney(mb)}` : ''}\n`;
        } else {
            ctx += `FinCurrency: ${getFinanceCurrency(currentUid)}\n`;
        }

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
