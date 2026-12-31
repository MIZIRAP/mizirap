// Metin, Date veya Firestore Timestamp'i yerel tarihe çevirir. "YYYY-MM-DD" UTC değil, yerel gün sayılır.
export function parseLocalDate(value) {
    if (!value) return null;
    if (typeof value.toDate === 'function') return value.toDate();
    if (typeof value.seconds === 'number') return new Date(value.seconds * 1000);
    const m = typeof value === 'string' ? value.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
    const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
}

export const formatDate = (d, options = {}) => {
    const dateObj = parseLocalDate(d);
    if (!dateObj) return "";
    const key = JSON.stringify(options) || "";
    _dateFormats[key] ||= new Intl.DateTimeFormat("tr-TR", options);
    return _dateFormats[key].format(dateObj);
};

// Türkçe harf ve büyük/küçük farkını yok sayan arama anahtarı: "İçecek" ve "icecek" aynı sayılır
export function foldText(value) {
    // I, İ, ı ve i sonuçta aynı harfe iner; bu yüzden çok daha yavaş olan toLocaleLowerCase gerekmez
    const low = String(value ?? '').toLowerCase();
    return (/[^\x00-\x7f]/.test(low) ? low.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i') : low).trim();
}

/** Hedef girilmemişken bütün ekranların ve asistanın kullandığı günlük değerler */
export const DEFAULT_GOALS = { kcal: 2000, protein: 110, karb: 240, yag: 66, water: 2000 };

/**
 * Su ve kalorinin günlük ortalaması; bütün ekranlar ve asistan bunu kullanır. rows: [[gün, toplam]].
 * Kayıt girilmeyen gün sayılmaz; bugün henüz bitmediği için başka gün varsa o da sayılmaz.
 */
export function dayAverage(rows, today = formatLocalDateYMD()) {
    const kept = rows.map(([d, v]) => [d, Number(v) || 0]).filter(([, v]) => v > 0), full = kept.filter(([d]) => d !== today), list = full.length ? full : kept;
    return { mean: list.length ? list.reduce((n, [, v]) => n + v, 0) / list.length : 0, days: list.length };
}

export const CURRENCY_SYMBOLS = { TRY: '₺', USD: '$', EUR: '€', GBP: '£' };

// Finans ekranında seçilen para birimi (yoksa TRY)
export function getFinanceCurrency(uid) {
    try {
        const saved = (uid && localStorage.getItem(`miz_fin_currency_${uid}`)) || localStorage.getItem('miz_fin_currency');
        return CURRENCY_SYMBOLS[saved] ? saved : 'TRY';
    } catch {
        return 'TRY';
    }
}

// Biçimlendirici kurmak pahalıdır; uzun listelerde her satır için yeniden kurulmaz
const _moneyFormats = {};
const _dateFormats = {};

export function formatMoney(value, currency = 'TRY', decimals = 2) {
    const key = `${currency}_${decimals}`;
    _moneyFormats[key] ||= new Intl.NumberFormat('tr-TR', {
        style: 'currency', currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals
    });
    const n = Number(value) || 0;
    const clean = Math.abs(n) < 0.5 * Math.pow(10, -decimals) ? 0 : n;
    return _moneyFormats[key].format(clean);
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Görsel adresleri yalnızca güvenli protokol veya bitmap veri biçimi olabilir (SVG/script şemalarını engeller)
export function isSafeImageUrl(url, { allowBlob = false } = {}) {
    if (typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (/^https:\/\//i.test(trimmed)) return true;
    if (/^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) return true;
    if (allowBlob && /^blob:/i.test(trimmed)) return true;
    return false;
}

export function validatePositiveNumber(value) {
    const num = parseFloat(value);
    if (isNaN(num)) return false;
    if (num <= 0) return false;
    return true;
}


// Firestore Timestamp, Date veya (eski yedeklerden gelen) ISO metnini güvenle milisaniyeye çevirir
export function toMillisSafe(value) {
    if (!value) return 0;
    if (typeof value.toMillis === 'function') return value.toMillis();
    const ms = new Date(value).getTime();
    return Number.isNaN(ms) ? 0 : ms;
}

export function formatLocalDateYMD(date = new Date()) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function daysInMonth(year, monthIndex0) {
    return new Date(year, monthIndex0 + 1, 0).getDate();
}

function buildClampedDateStr(year, monthIndex0, dayOfMonth) {
    const maxDay = daysInMonth(year, monthIndex0);
    const clampedDay = Math.min(Math.max(1, Number(dayOfMonth) || 1), maxDay);
    const mm = String(monthIndex0 + 1).padStart(2, '0');
    const dd = String(clampedDay).padStart(2, '0');
    return `${year}-${mm}-${dd}`;
}

/** Taksitli giderin son ayı (yıl * 12 + ay); taksit sayısı yoksa null */
export function installmentEnd({ startDateStr, dayOfMonth, installments } = {}) {
    const n = Number(installments) || 0, [y, m, d] = String(startDateStr || '').split('-').map(Number);
    if (!(n > 0) || !y || !m) return null;
    const first = y * 12 + m - 1;
    return first + n - 1 + (buildClampedDateStr(y, m - 1, Number(dayOfMonth) || d) < startDateStr ? 1 : 0);
}

/**
 * Saf tarih motoru: verilen abonelik için startDateStr'dan bugüne kadar
 * vadesi gelmiş (bugün dahil) ve henüz üretilmemiş aylık dönemleri yerel saatle döndürür.
 * - dayOfMonth o ayda yoksa (örn. 31 Şubat) ayın son gününe kırpılır.
 * - En fazla maxMonths (varsayılan 24) ay geriye gidilir.
 * @returns {Array<{ monthKey: string, dateStr: string }>}
 */
export function getPendingSubscriptionOccurrences({
    startDateStr,
    dayOfMonth,
    lastGeneratedMonth = null,
    todayDate = new Date(),
    maxMonths = 24,
    installments = null
} = {}) {
    if (!startDateStr || typeof startDateStr !== 'string') return [];
    const sParts = startDateStr.split('-').map(Number);
    if (sParts.length !== 3 || sParts.some(isNaN)) return [];

    const today = todayDate instanceof Date ? todayDate : new Date(todayDate);
    if (isNaN(today.getTime())) return [];
    const todayStr = formatLocalDateYMD(today);

    // Başlangıç tarihi gelecekteyse üretim yok
    if (startDateStr > todayStr) return [];

    const startYear = sParts[0];
    const startMonth0 = sParts[1] - 1;
    const effectiveDay = Number(dayOfMonth) || sParts[2];

    const todayTotalMonths = today.getFullYear() * 12 + today.getMonth();
    let cursorTotalMonths = startYear * 12 + startMonth0;

    // 24 ay geriye sınırı
    const limitMonths = Math.max(1, Number(maxMonths) || 24);
    const minTotalMonths = todayTotalMonths - (limitMonths - 1);
    if (cursorTotalMonths < minTotalMonths) {
        cursorTotalMonths = minTotalMonths;
    }

    // lastGeneratedMonth ("YYYY-MM") doluysa bir sonraki aydan başla
    if (lastGeneratedMonth && typeof lastGeneratedMonth === 'string') {
        const lParts = lastGeneratedMonth.split('-').map(Number);
        if (lParts.length === 2 && !lParts.some(isNaN)) {
            const nextAfterLast = lParts[0] * 12 + (lParts[1] - 1) + 1;
            if (nextAfterLast > cursorTotalMonths) {
                cursorTotalMonths = nextAfterLast;
            }
        }
    }

    const occurrences = [];
    const end = Math.min(todayTotalMonths, installmentEnd({ startDateStr, dayOfMonth, installments }) ?? todayTotalMonths);
    for (let m = cursorTotalMonths; m <= end; m++) {
        const year = Math.floor(m / 12);
        const month0 = m % 12;
        const monthKey = `${year}-${String(month0 + 1).padStart(2, '0')}`;
        const dateStr = buildClampedDateStr(year, month0, effectiveDay);

        if (dateStr < startDateStr) continue;
        if (dateStr > todayStr) continue;

        occurrences.push({ monthKey, dateStr });
    }

    return occurrences;
}

/**
 * Aboneliğin bir sonraki ödeme tarihini (YYYY-MM-DD yerel) döndürür.
 */
export function getNextSubscriptionDateStr({
    startDateStr,
    dayOfMonth,
    lastGeneratedMonth = null,
    todayDate = new Date(),
    installments = null
} = {}) {
    if (!startDateStr || typeof startDateStr !== 'string') return '';
    const sParts = startDateStr.split('-').map(Number);
    if (sParts.length !== 3 || sParts.some(isNaN)) return '';

    const today = todayDate instanceof Date ? todayDate : new Date(todayDate);
    const todayStr = formatLocalDateYMD(today);
    const effectiveDay = Number(dayOfMonth) || sParts[2];

    let month = Math.max(today.getFullYear() * 12 + today.getMonth(), sParts[0] * 12 + sParts[1] - 1);
    const last = String(lastGeneratedMonth || '').split('-').map(Number);
    if (last.length === 2 && !last.some(isNaN)) month = Math.max(month, last[0] * 12 + last[1]);

    const dateAt = (m) => buildClampedDateStr(Math.floor(m / 12), m % 12, effectiveDay);
    while (dateAt(month) < startDateStr || dateAt(month) < todayStr) month++;
    const end = installmentEnd({ startDateStr, dayOfMonth, installments });
    if (end !== null && month > end) return '';          // son taksit ödendi
    return dateAt(month);
}

/** Bu ay içinde ödemesi henüz gelmemiş etkin sabit giderler; her birine `dateStr` eklenir. */
export function getUpcomingSubscriptions(subscriptions, todayDate = new Date()) {
    const monthKey = formatLocalDateYMD(todayDate).slice(0, 7);
    return subscriptions
        .filter(s => s.active !== false)
        .map(s => ({ ...s, dateStr: getNextSubscriptionDateStr({ ...s, todayDate }) }))
        .filter(s => s.dateStr.startsWith(monthKey))
        .sort((a, b) => a.dateStr.localeCompare(b.dateStr));
}

/** Kapalı bir sabit gider yeniden açılınca kapalı kaldığı ayların gideri geriye dönük oluşturulmaz. */
export function resumedGeneratedMonth(sub, todayDate = new Date()) {
    const todayStr = formatLocalDateYMD(todayDate);
    const year = todayDate.getFullYear();
    const month = todayDate.getMonth();
    const passed = buildClampedDateStr(year, month, sub.dayOfMonth) < todayStr;
    const skipTo = formatLocalDateYMD(new Date(year, month - (passed ? 0 : 1), 1)).slice(0, 7);
    return sub.lastGeneratedMonth && sub.lastGeneratedMonth > skipTo ? sub.lastGeneratedMonth : skipTo;
}

export function calculateAgeFromDob(dobStr, nowDate = new Date()) {
    if (typeof dobStr !== 'string') return null;
    // Profil ekranı "GG.AA.YYYY", asistan "YYYY-AA-GG" biçiminde kaydeder
    const text = dobStr.trim();
    const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    const tr = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (!iso && !tr) return null;
    const [year, month, day] = (iso ? [iso[1], iso[2], iso[3]] : [tr[3], tr[2], tr[1]]).map(Number);
    if (month < 1 || month > 12 || day < 1 || day > new Date(year, month, 0).getDate()) return null;

    const now = nowDate instanceof Date ? nowDate : new Date(nowDate);
    if (isNaN(now.getTime())) return null;

    let age = now.getFullYear() - year;
    const nowMonth = now.getMonth() + 1;
    const nowDay = now.getDate();
    if (nowMonth < month || (nowMonth === month && nowDay < day)) {
        age -= 1;
    }
    if (!Number.isFinite(age) || age < 1 || age > 120) return null;
    return age;
}

const PROFILE_ACTIVITY_LABELS = {
    '1.2': 'Hareketsiz',
    '1.375': 'Az aktif',
    '1.55': 'Orta aktif',
    '1.725': 'Çok aktif',
    '1.9': 'Aşırı aktif'
};

const PROFILE_GOAL_LABELS = {
    kilo_verme: 'Kilo verme',
    lose: 'Kilo verme',
    koruma: 'Kilo koruma',
    maintain: 'Kilo koruma',
    kilo_alma: 'Kilo alma',
    gain: 'Kilo alma'
};

export function buildProfileContextLine({ profile = null, calorieSettings = null, waterSettings = null, summary = null, nowDate = new Date() } = {}) {
    const p = (profile && typeof profile === 'object') ? profile : {};
    const parts = [];

    const ageFromDob = calculateAgeFromDob(p.dob, nowDate);
    const fallbackAge = Number(p.age);
    const finalAge = ageFromDob !== null
        ? ageFromDob
        : (Number.isFinite(fallbackAge) && fallbackAge >= 1 && fallbackAge <= 120 ? Math.round(fallbackAge) : null);
    if (finalAge !== null) parts.push(`Yaş:${finalAge}`);

    const height = Number(p.height);
    if (Number.isFinite(height) && height >= 50 && height <= 260) {
        parts.push(`Boy:${Math.round(height)}cm`);
    }

    const weight = Number(p.weight);
    if (Number.isFinite(weight) && weight >= 20 && weight <= 350) {
        const wRounded = Math.round(weight * 10) / 10;
        parts.push(`Kilo:${wRounded}kg`);
    }

    if (p.gender === 'm' || p.gender === 'f') {
        parts.push(`Cinsiyet:${p.gender === 'm' ? 'Erkek' : 'Kadın'}`);
    }

    const actKey = p.activity !== undefined && p.activity !== null ? String(p.activity).trim() : '';
    if (PROFILE_ACTIVITY_LABELS[actKey]) {
        parts.push(`Aktivite:${PROFILE_ACTIVITY_LABELS[actKey]}`);
    }

    const goalKey = typeof p.goal === 'string' ? p.goal.trim().toLowerCase() : '';
    if (PROFILE_GOAL_LABELS[goalKey]) {
        parts.push(`Hedef:${PROFILE_GOAL_LABELS[goalKey]}`);
    }

    const calGoalRaw = calorieSettings?.dailyCalorieGoal ?? summary?.caloriesGoal;
    const calGoal = Number(calGoalRaw);
    if (Number.isFinite(calGoal) && calGoal > 0 && calGoal <= 15000) {
        parts.push(`KaloriHedef:${Math.round(calGoal)}kcal`);
    }

    const waterGoalRaw = waterSettings?.dailyGoal ?? summary?.waterGoal;
    const waterGoal = Number(waterGoalRaw);
    if (Number.isFinite(waterGoal) && waterGoal > 0 && waterGoal <= 20000) {
        parts.push(`SuHedef:${Math.round(waterGoal)}ml`);
    }

    if (parts.length === 0) return '';
    return `PROFIL: ${parts.join(', ')}\n`;
}

export function evaluateOnboardingProgress(input = {}) {
    const safe = (input && typeof input === 'object') ? input : {};
    const p = (safe.profile && typeof safe.profile === 'object') ? safe.profile : {};

    const height = Number(p.height);
    const weight = Number(p.weight);
    const hasHeight = Number.isFinite(height) && height >= 50 && height <= 260;
    const hasWeight = Number.isFinite(weight) && weight >= 20 && weight <= 350;
    const ageFromDob = calculateAgeFromDob(p.dob);
    const fallbackAge = Number(p.age);
    const hasAge = ageFromDob !== null || (Number.isFinite(fallbackAge) && fallbackAge >= 1 && fallbackAge <= 120);
    const hasGender = p.gender === 'm' || p.gender === 'f';
    const goalKey = typeof p.goal === 'string' ? p.goal.trim().toLowerCase() : '';
    const hasGoal = Boolean(PROFILE_GOAL_LABELS[goalKey]);
    const profileDone = hasHeight && hasWeight && hasAge && hasGender && hasGoal;

    const steps = [
        { id: 'profile', label: 'Profilini doldur', done: profileDone, targetView: 'view-profile', profileSection: 'body' },
        { id: 'apikey', label: 'AI anahtarını ekle', done: Boolean(safe.hasApiKey), targetView: 'view-profile', profileSection: 'ai', focusApiKey: true },
        { id: 'water', label: 'İlk suyunu ekle', done: Boolean(safe.hasWater), targetView: 'view-water' },
        { id: 'calorie', label: 'İlk öğününü ekle', done: Boolean(safe.hasCalorie), targetView: 'view-calories' },
        { id: 'finance', label: 'İlk harcamanı ekle', done: Boolean(safe.hasFinance), targetView: 'view-finance' }
    ];

    const doneCount = steps.filter(s => s.done).length;
    const total = steps.length;
    return {
        steps,
        doneCount,
        total,
        allDone: doneCount === total
    };
}

// ---------- Ana sayfadaki "aktif kitap" ve "aktif film" ----------
// Kitaplar, filmler, ana sayfa ve asistan aynı seçimi yapsın diye tek yerde durur.
const newestFirst = (a, b) => toMillisSafe(b.updatedAt) - toMillisSafe(a.updatedAt);

export function pickActiveBook(books, lastId = null) {
    const last = books.find(b => b.id === lastId);
    if (last && last.status !== 'finished') return last;
    const sorted = [...books].sort(newestFirst);
    return sorted.find(b => b.status === 'reading') || sorted.find(b => b.status === 'to_read') || null;
}

export function getLastActiveBookId(uid) {
    try { return localStorage.getItem('lastActiveBookId_' + uid); } catch { return null; }
}

export const bookSummary = (book) => ({
    activeBookTitle: book?.title || '',
    activeBookRead: Number(book?.readPages) || 0,
    activeBookTotal: Number(book?.totalPages) || 0
});

export function pickActiveMovie(movies) {
    return [...movies].sort(newestFirst).find(m => m.status !== 'watchlist' && m.status !== 'completed') || null;
}

export function movieSummary(movie) {
    const series = movie && movie.type !== 'movie';
    return {
        activeMovieTitle: movie ? (movie.title || 'İsimsiz') : 'YOK',
        activeMovieType: movie ? (series ? 'series' : 'movie') : null,
        activeMovieSeason: series ? (Number(movie.season) || 1) : null,
        activeMovieEpisode: series ? (Number(movie.episode) || 1) : null
    };
}

// Kayıt cihaza hemen yazılır; bağlantı yoksa sunucu yanıtı en çok 4 sn beklenir. Hata olursa fırlatır.
export async function settleSave(saving) {
    const late = new Promise(resolve => setTimeout(() => resolve('offline'), 4000));
    const result = await Promise.race([saving, late]);
    if (result !== 'offline') return;
    saving.catch(err => console.error('Geciken kayıt başarısız:', err));
    alert("Çevrimdışı görünüyorsun. Kayıt cihazda tutuldu, bağlantı gelince eşitlenecek.");
}

// Su hedefini ml'ye çevirir (0.5-10 arası litre sayılır); 500-10000 ml dışındaysa null döner
export function toWaterGoalMl(value) {
    const raw = String(value ?? '').trim().toLowerCase().replace(',', '.');
    const m = raw.match(/^(-?\d+(?:\.\d+)?)\s*(ml|l|lt|litre)?$/i);
    let n = m ? Number(m[1]) : Number(raw);
    if (!Number.isFinite(n) || n <= 0) return null;
    const unit = m?.[2];
    if (unit && unit !== 'ml') n *= 1000;
    else if (!unit && n <= 10) n *= 1000;
    n = Math.round(n);
    return n >= 500 && n <= 10000 ? n : null;
}

const DAY_PREFIXES = [
    ['pazartesi', 1], ['cumartesi', 6], ['carsamba', 3], ['persembe', 4],
    ['pazar', 0], ['sali', 2], ['cuma', 5]
];
const DAY_ABBR = { pzt: 1, sal: 2, car: 3, per: 4, cum: 5, cmt: 6, paz: 0 };

// Gün adlarını (tam ad, kısaltma, "günleri" vb.) 0=Pazar..6=Cumartesi dizisine çevirir
export function parseDayNames(days) {
    const out = [];
    for (const item of (days || [])) {
        for (const raw of foldText(String(item)).split(/[\s,]+/)) {
            const token = raw.replace(/[.;:!?]+$/g, '');
            if (!token) continue;
            const hit = DAY_PREFIXES.find(([prefix]) => token.startsWith(prefix));
            const day = hit ? hit[1] : DAY_ABBR[token];
            if (day !== undefined && !out.includes(day)) out.push(day);
        }
    }
    return out;
}

// Kuruş (tam sayı) cinsinden para hesabı: 0.10 + 0.20 ve -0,00 kayan nokta sapmalarını önler
export const toCents = (value) => Math.round((Number.parseFloat(value) || 0) * 100);
export const fromCents = (cents) => (cents === 0 ? 0 : cents / 100);
export const sumMoney = (values) => fromCents((values || []).reduce((sum, v) => sum + toCents(v), 0));

// Gelir eksi gider
export function calcBalance(txs) {
    if (!txs) return 0;
    const cents = txs.reduce((acc, tx) => {
        const val = toCents(tx.amount);
        return acc + (tx.type === 'income' ? val : -val);
    }, 0);
    return fromCents(cents);
}

// ---------- Uyarı sesi ----------
let audioCtx = null;

// iPhone sesi yalnızca bir dokunuşla açılan bağlamda çalar; sayaç başlarken dokunuş içinde çağrılır.
// Aynı anda birkaç bağlama izin verildiği için tek bağlam hep yeniden kullanılır.
export function unlockAudio() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        audioCtx = audioCtx || new AudioCtx();
        if (audioCtx.state !== 'running') audioCtx.resume().catch(() => {});
        return audioCtx;
    } catch {
        return null;
    }
}

export function playBeep() {
    const ctx = unlockAudio();
    if (!ctx) return;
    try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.26);
    } catch (e) {
        console.warn('Uyarı sesi çalınamadı:', e);
    }
}

// ---------- Art arda dokunuşlar ----------
// Hızlı dokunuşlar tek kayıtta birleşir. Bekleyen değer, bu sırada gelen eski sunucu verisinin üstüne uygulanır.
export function pendingEdit(write, delay = 500) {
    let id = null;
    let data = null;
    let timer = null;
    const cancel = () => {
        clearTimeout(timer);
        id = data = timer = null;
    };
    const flush = () => {
        if (!id) return;
        const args = [id, data];
        cancel();
        write(...args);
    };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    window.addEventListener('pagehide', flush);
    return {
        cancel,
        flush,
        set(itemId, change) {
            if (id !== itemId) flush();
            id = itemId;
            data = { ...data, ...change };
            clearTimeout(timer);
            timer = setTimeout(flush, delay);
        },
        apply: (items) => (id ? items.map(i => i.id === id ? { ...i, ...data } : i) : items)
    };
}

// Aynı karede gelen birden çok çizim isteği tek çizimde birleşir
export function oncePerFrame(draw) {
    let waiting = false;
    return () => {
        if (waiting) return;
        waiting = true;
        requestAnimationFrame(() => { waiting = false; draw(); });
    };
}

// Kayıttan gelen simge adı yazı tipinde yoksa (index.html #icon-font listesi) yedeği kullanılır
let _icons = null;
export function safeIcon(name, fallback = 'category') {
    const link = _icons ? null : document.getElementById('icon-font');
    if (!_icons && !link) return name || fallback;      // sayfa dışı (birim testi)
    _icons ||= new Set((new URL(link.href).searchParams.get('icon_names') || '').split(','));
    return _icons.has(name) ? name : fallback;
}
