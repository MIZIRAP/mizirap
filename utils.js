export const formatCurrency = (n) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(n);
export const formatDate = (d, options = {}) => {
    if (!d) return "";
    const dateObj = d.toDate ? d.toDate() : new Date(d);
    return dateObj.toLocaleDateString("tr-TR", options);
};
export function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function validatePositiveNumber(value) {
    const num = parseFloat(value);
    if (isNaN(num)) return false;
    if (num <= 0) return false;
    return true;
}

export async function handleFormSubmit(btn, inputs, submitAction) {
    // 1. Clear previous errors
    inputs.forEach(inputObj => {
        if (!inputObj.el) return;
        inputObj.el.classList.remove('border-error');
        inputObj.el.classList.remove('ring-error');
        // remove error text element if exists
        const wrapper = inputObj.el.parentElement;
        if (wrapper) {
            const next = inputObj.el.nextElementSibling;
            if(next && next.classList.contains('validation-error-text')) {
                next.remove();
            }
        }
    });

    // 2. Validate
    let isValid = true;
    for (const inputObj of inputs) {
        if (!inputObj.el) continue;
        const val = inputObj.el.value.trim();
        let errorMsg = null;

        if (inputObj.required !== false && !val) {
            errorMsg = "Bu alan zorunludur.";
        } else if (inputObj.type === 'number' && val) {
            const num = Number(val);
            if (isNaN(num)) {
                errorMsg = "Lütfen geçerli bir sayı girin.";
            } else if (inputObj.min !== undefined && num < inputObj.min) {
                errorMsg = `Değer ${inputObj.min} veya büyük olmalıdır.`;
            }
        }

        if (errorMsg) {
            inputObj.el.classList.add('border-error');
            inputObj.el.classList.add('ring-error'); // tailwind ring color if defined
            const errSpan = document.createElement('span');
            errSpan.className = "text-error text-xs mt-1 validation-error-text block font-medium";
            errSpan.textContent = errorMsg;
            if (inputObj.el.parentElement) {
                inputObj.el.parentElement.insertBefore(errSpan, inputObj.el.nextSibling);
            }
            isValid = false;
        }
    }

    if (!isValid) return false;

    // 3. Disable button
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="animate-spin material-symbols-rounded mr-2">sync</span> Bekleniyor...`;
    btn.classList.add('opacity-70', 'cursor-not-allowed');

    try {
        await submitAction();
        // Option to delay reset if submitAction handles it (e.g., shows success)
        // If submitAction wants to keep button disabled, it can return a promise that resolves later, but let's just restore it.
    } catch (err) {
        console.error(err);
        alert("İşlem sırasında bir hata oluştu: " + err.message);
    } finally {
        // If button text was changed by submitAction (e.g. to Success), don't immediately revert if it has bg-primary-container
        if (!btn.classList.contains('bg-primary-container')) {
            btn.disabled = false;
            btn.innerHTML = originalText;
            btn.classList.remove('opacity-70', 'cursor-not-allowed');
        } else {
            // Restore it after 1 second if it was marked as success
            setTimeout(() => {
                btn.disabled = false;
                btn.innerHTML = originalText;
                btn.classList.remove('opacity-70', 'cursor-not-allowed');
            }, 1000);
        }
    }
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
    maxMonths = 24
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
    for (let m = cursorTotalMonths; m <= todayTotalMonths; m++) {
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
    todayDate = new Date()
} = {}) {
    if (!startDateStr || typeof startDateStr !== 'string') return '';
    const sParts = startDateStr.split('-').map(Number);
    if (sParts.length !== 3 || sParts.some(isNaN)) return '';

    const today = todayDate instanceof Date ? todayDate : new Date(todayDate);
    const todayStr = formatLocalDateYMD(today);
    const effectiveDay = Number(dayOfMonth) || sParts[2];

    if (startDateStr > todayStr) return startDateStr;

    let candidateTotalMonths = today.getFullYear() * 12 + today.getMonth();
    if (lastGeneratedMonth && typeof lastGeneratedMonth === 'string') {
        const lParts = lastGeneratedMonth.split('-').map(Number);
        if (lParts.length === 2 && !lParts.some(isNaN)) {
            const nextAfterLast = lParts[0] * 12 + (lParts[1] - 1) + 1;
            if (nextAfterLast > candidateTotalMonths) {
                candidateTotalMonths = nextAfterLast;
            }
        }
    }

    let year = Math.floor(candidateTotalMonths / 12);
    let month0 = candidateTotalMonths % 12;
    let dateStr = buildClampedDateStr(year, month0, effectiveDay);

    if (dateStr <= todayStr && (!lastGeneratedMonth || lastGeneratedMonth >= `${year}-${String(month0 + 1).padStart(2, '0')}`)) {
        candidateTotalMonths += 1;
        year = Math.floor(candidateTotalMonths / 12);
        month0 = candidateTotalMonths % 12;
        dateStr = buildClampedDateStr(year, month0, effectiveDay);
    }

    return dateStr;
}

export function calculateAgeFromDob(dobStr, nowDate = new Date()) {
    if (typeof dobStr !== 'string') return null;
    const m = dobStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;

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
