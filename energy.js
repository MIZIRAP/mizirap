// Gerçek günlük harcama: yenen kaloriyle kilo değişimini karşılaştırır. Formül değil, kullanıcının kendi kayıtları.
import { db } from "./firebase-config.js";
import { collection, doc, getDoc, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { formatLocalDateYMD, parseLocalDate, toMillisSafe } from "./utils.js";

export const ENERGY_DAYS = 42;          // en çok bu kadar geriye bakılır
const MIN_SPAN = 21, MIN_WEIGHTS = 5, MIN_LOGGED = 0.7, KCAL_PER_KG = 7700;
const dayNo = (s) => { const d = parseLocalDate(s); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000); };

/**
 * kcalByDay: { gün: toplam }, weights: [{ dateStr, weight }].
 * { ok: true, tdee, margin, perWeek, span, days } ya da { ok: false, missing: [eksikler] }. Bugün bitmediği için sayılmaz.
 */
export function estimateEnergy(kcalByDay, weights, today = formatLocalDateYMD()) {
    const end = dayNo(today);
    const pts = weights.filter(w => Number(w.weight) > 0 && w.dateStr <= today).map(w => ({ x: dayNo(w.dateStr), y: Number(w.weight) })).filter(p => end - p.x <= ENERGY_DAYS).sort((a, b) => a.x - b.x);
    const missing = [], span = pts.length ? pts.at(-1).x - pts[0].x : 0;
    if (pts.length < MIN_WEIGHTS) missing.push(`${MIN_WEIGHTS - pts.length} kilo kaydı daha`);
    if (span < MIN_SPAN) missing.push(`ilk ve son tartı arasında en az ${MIN_SPAN} gün (şu an ${span})`);
    const from = pts.length ? pts[0].x : end - MIN_SPAN, to = pts.length ? Math.min(pts.at(-1).x, end - 1) : end - 1;
    const all = Object.entries(kcalByDay).filter(([d, v]) => v > 0 && d < today && dayNo(d) >= from && dayNo(d) <= to).map(([, v]) => v);
    // Olağan günün yarısından az yazılan gün eksik kayıttır; ortalamayı aşağı çekmesin
    const mid = [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)] || 0, eaten = all.filter(v => v >= mid * 0.5);
    const need = Math.ceil(Math.max(MIN_SPAN, to - from + 1) * MIN_LOGGED);
    if (eaten.length < need) missing.push(`${need - eaten.length} gün daha tam öğün kaydı`);
    if (missing.length) return { ok: false, missing };

    const avg = (l) => l.reduce((n, v) => n + v, 0) / l.length, mx = avg(pts.map(p => p.x)), my = avg(pts.map(p => p.y));
    const sxx = pts.reduce((n, p) => n + (p.x - mx) ** 2, 0), slope = pts.reduce((n, p) => n + (p.x - mx) * (p.y - my), 0) / sxx;
    const left = pts.reduce((n, p) => n + (p.y - my - slope * (p.x - mx)) ** 2, 0), error = Math.sqrt(left / (pts.length - 2) / sxx) * KCAL_PER_KG;
    const tdee = Math.round((avg(eaten) - slope * KCAL_PER_KG) / 10) * 10, margin = Math.max(100, Math.round(error * 2 / 50) * 50);
    if (tdee < 1000 || tdee > 5000 || margin > 600) return { ok: false, missing: ['daha düzenli kayıt: tartılar çok oynak ya da öğünler eksik yazılmış görünüyor'] };
    return { ok: true, tdee, margin, perWeek: Math.round(slope * 70) / 10, span, days: eaten.length, intake: Math.round(avg(eaten)) };
}

/** Kayıtları okur ve hedefle birlikte sonucu verir: { ...estimateEnergy, formula, target, floored, thin } */
export async function readEnergy(uid, now = new Date()) {
    const col = (name) => collection(db, 'users', uid, name), start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ENERGY_DAYS);
    const [foods, body, profile, { CalculatorEngine: C }, { calculateAgeFromDob }] = await Promise.all([
        getDocs(query(col('calorieLogs'), where('createdAt', '>=', start))).then(s => s.docs.map(d => d.data())),
        getDocs(query(col('body_logs'), where('dateStr', '>=', formatLocalDateYMD(start)))).then(s => s.docs.map(d => d.data())),
        getDoc(doc(col('profile'), 'data')).then(s => s.data() || {}), import('./tools.js'), import('./utils.js')
    ]);
    const byDay = {};
    foods.forEach(f => { const ms = toMillisSafe(f.createdAt); if (!ms) return; const d = formatLocalDateYMD(new Date(ms)); byDay[d] = (byDay[d] || 0) + (Number(f.kcal) || 0); });
    const r = estimateEnergy(byDay, body, formatLocalDateYMD(now));
    const w = Number(profile.weight) || 0, h = Number(profile.height) || 0, age = calculateAgeFromDob(profile.dob) ?? (Number(profile.age) || 0);
    const formula = w && h && age && profile.gender ? C.calculateTDEE(w, h, age, profile.gender, Number(profile.activity) || 1.2).value : null;
    if (!r.ok) return { ...r, formula };
    // Formülden çok uzaksa neredeyse her zaman eksik yazılan öğün demektir; hedef buna göre kurulmaz
    if (formula && (r.tdee < formula * 0.7 || r.tdee > formula * 1.5)) return { ok: false, formula, missing: [`öğünlerin eksiksiz yazılması: kayıtlardan çıkan ${r.tdee} kcal, formülün ${formula} kcal değerinden çok uzak`] };
    const thin = Boolean(w && h) && w / (h / 100) ** 2 < 18.5, goal = thin && ['lose', 'kilo_verme'].includes(profile.goal) ? 'koruma' : profile.goal;
    const target = C.calculateCalorie(r.tdee, goal, profile.gender || 'f');
    return { ...r, formula, target: Math.round(target.value / 50) * 50, floored: Boolean(target.floored), thin };
}
