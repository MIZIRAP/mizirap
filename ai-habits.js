// Asistanın fark ettiği alışkanlıklar: yalnızca kayıtlardan hesaplanır, Gemini'ye istek göndermez. Kullanıcı onaylamadan hiçbir şey hatırlanmaz.
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { foldText, formatLocalDateYMD, parseLocalDate, toMillisSafe } from "./utils.js";

const MEALS = [['kahvalti', 'kahvaltısı', 4, 11], ['ogle', 'öğle yemeği', 11, 15]];
const DAYS = ['pazar', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi'];
const num = (v) => Number(v) || 0;

/** Kayıtlardan öneriler: [{ id, seen: ekranda söylenen, note: hatırlanacak cümle }] */
export function findHabits({ foods = [], txs = [], methods = [], workouts = [] }, now = new Date()) {
    const out = [];
    for (const [id, label, from, to] of MEALS) {
        const days = new Map();
        for (const f of foods) {
            const ms = toMillisSafe(f.createdAt), at = new Date(ms);
            if (!ms || !f.name || at.getHours() < from || at.getHours() >= to) continue;
            const day = formatLocalDateYMD(at);
            if (!days.has(day)) days.set(day, new Map());
            days.get(day).set(foldText(f.name).trim(), f);
        }
        if (days.size < 5) continue;
        const counts = new Map();
        for (const list of days.values()) for (const [k, f] of list) counts.set(k, { n: (counts.get(k)?.n || 0) + 1, f });
        const usual = [...counts.values()].filter(c => c.n >= 5 && c.n >= days.size * 0.6).sort((a, b) => b.n - a.n).slice(0, 5).map(c => `${String(c.f.name).trim()}${num(c.f.amount) ? ` ${num(c.f.amount)} g` : ''}`);
        if (usual.length) out.push({ id: `${id}:${usual.map(foldText).sort().join('|')}`, seen: `Son günlerde ${label.replace(/s[ıi]$/, '')} olarak çoğunlukla şunu yiyorsun: ${usual.join(', ')}.`, note: `Her zamanki ${label}: ${usual.join(', ')}` });
    }
    const spent = txs.filter(t => t.type === 'expense' && !t.subscriptionId && t.paymentMethodId), byMethod = new Map();
    spent.forEach(t => byMethod.set(t.paymentMethodId, (byMethod.get(t.paymentMethodId) || 0) + 1));
    const [top] = [...byMethod].sort((a, b) => b[1] - a[1]), method = top && methods.find(m => m.id === top[0]);
    if (method && methods.length > 1 && spent.length >= 10 && top[1] >= spent.length * 0.8) out.push({ id: `odeme:${method.id}`, seen: `Harcamalarının neredeyse hepsinde ödeme yöntemin ${method.name}.`, note: `Ödeme yöntemi söylemezse ${method.name} seçilsin` });
    // Son dört haftanın en az üçünde antrenman yapılan günler
    const weeks = Array.from({ length: 7 }, () => new Set()), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (const w of workouts) { const d = w.status === 'completed' && parseLocalDate(w.dateStr); if (!d) continue; const ago = Math.round((today - d) / 86_400_000); if (ago >= 0 && ago < 28) weeks[d.getDay()].add(Math.floor(ago / 7)); }
    const fixed = [1, 2, 3, 4, 5, 6, 0].filter(d => weeks[d].size >= 3).map(d => DAYS[d]);
    if (fixed.length && fixed.length <= 5) out.push({ id: `spor:${fixed.join('|')}`, seen: `Antrenmanlarını genelde ${fixed.join(', ')} günü yapıyorsun.`, note: `Antrenman günleri: ${fixed.join(', ')}` });
    return out;
}

const key = (uid) => `miz_ai_habits_${uid}`;
const readState = (uid) => { try { return JSON.parse(localStorage.getItem(key(uid))) || {}; } catch { return {}; } };
const writeState = (uid, s) => { try { localStorage.setItem(key(uid), JSON.stringify(s)); } catch { /* yalnızca bu oturumda */ } };
/** Günde en çok bir öneri; sorulmuş olan bir daha sorulmaz */
export async function nextHabit(uid, notes) {
    const state = readState(uid), today = formatLocalDateYMD(), now = new Date(), back = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
    if (state.day === today) return null;
    writeState(uid, { ...state, day: today });
    const rows = (name, field, from) => getDocs(query(collection(db, 'users', uid, name), where(field, '>=', from))).then(s => s.docs.map(d => ({ id: d.id, ...d.data() })));
    const [foods, txs, workouts, methods] = await Promise.all([rows('calorieLogs', 'createdAt', back(14)), rows('finance_transactions', 'dateStr', formatLocalDateYMD(back(60))), rows('workout_logs', 'dateStr', formatLocalDateYMD(back(28))), getDocs(collection(db, 'users', uid, 'finance_payment_methods')).then(s => s.docs.map(d => ({ id: d.id, ...d.data() })))]);
    const known = notes.map(foldText), asked = state.asked || [];
    // Konu daha önce not edildiyse (kullanıcı kendi söylemiş olabilir) sorulmaz
    const covered = (h) => ({ kahvalti: /kahvalti/, ogle: /ogle/, odeme: /odeme|kart|nakit/, spor: /antrenman gun|spor gun/ })[h.id.split(':')[0]];
    return findHabits({ foods, txs, workouts, methods }, now).find(h => !asked.includes(h.id) && !known.some(n => covered(h).test(n))) || null;
}
export const habitAsked = (uid, id) => { const s = readState(uid); writeState(uid, { ...s, asked: [...(s.asked || []), id].slice(-60) }); };
