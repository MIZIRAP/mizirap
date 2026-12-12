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
