// Onay kartı: aracın ne yapacağını anlatan satır ve kart üstünde düzeltilebilen alanlar.
import { escapeHtml, foldText, formatLocalDateYMD, toWaterGoalMl } from "./utils.js";
import { MED_TIMINGS, formatAiMoney, isBlank, isValidDayOfMonth, normalizeMedTiming, readAll, toolContext } from "./ai-actions.js";
import { extraTools } from "./ai-tools.js";
import { CHALLENGE_CONFIGS } from "./challenges.js";

export function describeCall(funcCall) {
    // Eksik alanlar kartta "undefined" yerine boş görünür
    const args = new Proxy(funcCall.args || {}, { get: (o, k) => o[k] ?? '' });
    let desc;

    const extra = extraTools[funcCall.name];
    if (extra) {
        // Beklenmedik biçimde gelen bir alan sohbeti kilitlemesin
        try { desc = extra.describe(args, toolContext()); } catch { desc = `⚙️ İşlem: ${funcCall.name}`; }
    } else if (funcCall.name === "addFinanceTransaction") {
        const t = args.type === 'expense' ? 'Gider' : 'Gelir';
        const datePart = args.dateStr ? `, ${args.dateStr}` : '';
        const notePart = args.note ? ` [${args.note}]` : '';
        desc = `💰 Finans: ${formatAiMoney(args.amount)} ${t} (${args.description}${datePart})${notePart}`;
    } else if (funcCall.name === "delete_finance_transaction") {
        const amtPart = args.amount ? ` (${formatAiMoney(args.amount)})` : '';
        const datePart = args.dateStr ? ` [${args.dateStr}]` : '';
        desc = `🗑️ İşlem Sil: ${args.title || ''}${amtPart}${datePart}`;
    } else if (funcCall.name === "add_finance_category") {
        desc = `🏷️ Harcama Türü Ekle: ${args.name || ''}`;
    } else if (funcCall.name === "delete_finance_category") {
        desc = `🗑️ Harcama Türü Sil: ${args.name || ''}`;
    } else if (funcCall.name === "add_payment_method") {
        const pmType = args.type ? ` (${args.type})` : '';
        desc = `💳 Ödeme Yöntemi Ekle: ${args.name || ''}${pmType}`;
    } else if (funcCall.name === "delete_payment_method") {
        desc = `🗑️ Ödeme Yöntemi Sil: ${args.name || ''}`;
    } else if (funcCall.name === "get_calorie_goal" || funcCall.name === "get_water_goal") {
        desc = `🔍 Veri Okuma: ${funcCall.name}`;
    } else if (funcCall.name === "update_calorie_goal") {
        const parts = [
            args.calories && `${args.calories} kcal`,
            args.protein && `Protein ${args.protein} g`,
            args.carbs && `Karb ${args.carbs} g`,
            args.fat && `Yağ ${args.fat} g`
        ].filter(Boolean);
        desc = `🎯 Beslenme Hedefi: ${parts.join(', ') || 'Güncelle'}`;
    } else if (funcCall.name === "update_water_goal") {
        desc = `💧 Su Hedefi: ${toWaterGoalMl(args.waterGoal) ?? args.waterGoal} ml`;
    } else if (funcCall.name === "add_book") {
        desc = `📚 Kitap Ekle: ${args.title}`;
    } else if (funcCall.name === "update_book_progress") {
        desc = `📖 Kitap İlerlemesi: ${args.title} (${args.page}. sayfa)`;
    } else if (funcCall.name === "add_media") {
        desc = `🎬 Medya Ekle: ${args.title}`;
    } else if (funcCall.name === "update_media_status") {
        desc = `📺 Film/Dizi: ${args.title} → ${[{ watchlist: 'izlenecek', watching: 'izleniyor', completed: 'bitti' }[args.status], args.season && `${args.season}. sezon`, args.episode && `${args.episode}. bölüm`].filter(Boolean).join(', ')}`;
    } else if (funcCall.name === "add_subscription") {
        const dayText = args.dayOfMonth ? `her ayın ${args.dayOfMonth}. günü` : 'bugünden itibaren';
        desc = `🔁 Sabit Gider Ekle: ${args.title} (${formatAiMoney(args.amount)}, ${dayText}${args.installments ? `, ${args.installments} taksit` : ''})`;
    } else if (funcCall.name === "toggle_subscription") {
        const actionText = args.active ? 'Aktif Et' : 'Durdur';
        desc = `🔁 Sabit Gider ${actionText}: ${args.title || ''}`;
    } else if (funcCall.name === "delete_subscription") {
        const extra = args.deleteTransactions ? ' (üretilen işlemler dahil)' : ' (sadece sabit gider)';
        desc = `🗑️ Sabit Gider Sil: ${args.title || ''}${extra}`;
    } else if (funcCall.name === "set_finance_currency") {
        desc = `💱 Para Birimi Değiştir: ${String(args.currency || '').toUpperCase()}`;
    } else if (funcCall.name === "update_profile_data") {
        const labels = { weight: 'Kilo', height: 'Boy', age: 'Yaş', gender: 'Cinsiyet', goal: 'Hedef', activity: 'Aktivite', waist: 'Bel', neck: 'Boyun', hip: 'Kalça', wrist: 'Bilek', name: 'Ad', dob: 'Doğum tarihi', restingHr: 'Nabız' };
        const parts = Object.entries(args || {})
            .filter(([k, v]) => labels[k] && v !== undefined && v !== null && v !== '')
            .map(([k, v]) => `${labels[k]}: ${{ m: 'erkek', f: 'kadın', kilo_verme: 'kilo vermek', koruma: 'kilosunu korumak', kilo_alma: 'kilo almak' }[v] || v}`);
        desc = `👤 Profil Güncelle: ${parts.join(', ') || 'Bilgiler'}`;
    } else if (funcCall.name === "start_challenge") {
        desc = `💪 Hedef Program Başlat: ${CHALLENGE_CONFIGS[args.type]?.title || args.type} (Başlangıç max: ${args.initialMax})`;
    } else if (funcCall.name === "log_challenge_day") {
        const setsInfo = Array.isArray(args.sets) && args.sets.length ? ` (${args.sets.join('-')})` : ' (hedef setler)';
        desc = `✅ Hedef Gün Kaydet: ${CHALLENGE_CONFIGS[args.type]?.title || args.type}${setsInfo}`;
    } else if (funcCall.name === "create_new_program") {
        desc = `🏋️ Yeni Program: ${args.name || 'Program'}`;
    } else if (funcCall.name === "add_day_to_program") {
        desc = `📅 Gün Ekle: ${args.program_name || ''} → ${args.day_name || ''}`;
    } else if (funcCall.name === "add_exercise_to_day") {
        desc = `➕ Hareket Ekle: ${args.exercise_name || ''} (${args.program_name || ''} / ${args.day_name || ''})`;
    } else if (funcCall.name === "delete_day") {
        desc = `🗑️ Gün Sil: ${args.program_name || ''} → ${args.day_name || ''}`;
    } else if (funcCall.name === "remove_exercise_from_day") {
        desc = `🗑️ Hareket Sil: ${args.exercise_name || ''} (${args.program_name || ''} / ${args.day_name || ''})`;
    } else if (funcCall.name === "update_exercise_sets") {
        desc = `✏️ Set Güncelle: ${args.exercise_name || ''} → ${args.new_sets ?? args.sets ?? ''} set`;
    } else if (funcCall.name === "add_med_item") {
        const cLabels = { ilac: 'İlaç', takviye: 'Takviye', vitamin: 'Vitamin' };
        const tStr = Array.isArray(args.times) && args.times.length ? args.times.join(', ') : '';
        const stStr = args.stockCount !== undefined && args.stockCount !== null && args.stockCount !== '' ? `, Stok: ${args.stockCount}` : '';
        desc = `💊 ${cLabels[args.category] || 'Ürün'} Ekle: ${args.name || ''} (${args.timing || 'Fark etmez'}${tStr ? ', ' + tStr : ''}${stStr})`;
    } else if (funcCall.name === "delete_med_item") {
        desc = `🗑️ İlaç/Takviye Sil: ${args.name || ''}`;
    } else if (funcCall.name === "log_med_dose") {
        const sLabels = { taken: 'Alındı', snoozed: '15 dk Ertelendi', skipped: 'Atlandı', pending: 'İşareti kaldır' };
        desc = `✅ Doz İşaretle: ${args.name || ''} → ${sLabels[args.status] || args.status}${args.time ? ` (${args.time})` : ''}`;
    } else if (funcCall.name === "restock_med_item") {
        desc = `📦 Stok Ekle: ${args.name || ''} (+${args.amount || 0})`;
    } else if (funcCall.name === "add_med_symptom") {
        desc = `🩺 Belirti Kaydet: ${args.name || ''} (Şiddet ${args.severity || 3}/5)`;
    } else {
        desc = `⚙️ İşlem: ${funcCall.name}`;
    }
    return desc.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '');      // kartta süs simgesi yok
}

// Onay kartında düzeltilebilen alanlar: [alan, etiket, tür]. "+" işaretli sayı sıfırdan büyük olmalıdır.
export const EDIT_FIELDS = {
    addFinanceTransaction: [['amount', 'Tutar', 'number+'], ['description', 'Ad', 'text'], ['categoryId', 'Harcama türü', 'finance_categories'], ['paymentMethodId', 'Ödeme yöntemi', 'finance_payment_methods'], ['dateStr', 'Tarih', 'date']],
    update_finance_transaction: [['newAmount', 'Yeni tutar', 'number+'], ['newTitle', 'Yeni ad', 'text'], ['newDateStr', 'Yeni tarih', 'date']],
    add_subscription: [['title', 'Ad', 'text'], ['amount', 'Aylık tutar', 'number+'], ['dayOfMonth', 'Ayın günü (1-31)', 'day'], ['categoryId', 'Harcama türü', 'finance_categories'], ['paymentMethodId', 'Ödeme yöntemi', 'finance_payment_methods']],
    set_budget: [['limit', 'Aylık sınır', 'number+']],
    addCalorieLog: [['foodName', 'Yiyecek', 'text'], ['grams', 'Gram', 'number+'], ['kcal', 'Kalori', 'number+'], ['protein', 'Protein (g)', 'number'], ['carbs', 'Karbonhidrat (g)', 'number'], ['fat', 'Yağ (g)', 'number']],
    addWaterLog: [['amount', 'Miktar (ml)', 'number+']],
    addShoppingItems: [['items', 'Ürünler (virgülle ayır)', 'list']],
    update_calorie_goal: [['calories', 'Kalori', 'number+'], ['protein', 'Protein (g)', 'number+'], ['carbs', 'Karbonhidrat (g)', 'number+'], ['fat', 'Yağ (g)', 'number+']],
    update_water_goal: [['waterGoal', 'Su hedefi (ml)', 'number+']],
    add_med_item: [['name', 'Ad', 'text'], ['times', 'Saatler (virgülle ayır)', 'list'], ['timing', 'Alım zamanı', 'med_timing'], ['stockCount', 'Stok', 'number']],
    add_book: [['title', 'Kitap', 'text'], ['totalPages', 'Sayfa sayısı', 'number+']]
};
const SCALED = ['kcal', 'protein', 'carbs', 'fat'];
const ALWAYS_EDITABLE = new Set(['categoryId', 'paymentMethodId', 'dateStr']);      // model boş bıraksa da seçilebilir
export const callValidationError = (call) => {
    if (call.name === 'add_subscription' && !isBlank(call.args?.dayOfMonth) && !isValidDayOfMonth(call.args.dayOfMonth)) {
        return 'Ayın günü 1 ile 31 arasında olmalı.';
    }
    return '';
};

export function editableFields(call) {
    return (EDIT_FIELDS[call.name] || []).filter(([key, , type]) =>
        !(call.args?.type === 'income' && type.startsWith('finance_')) && (ALWAYS_EDITABLE.has(key) || !isBlank(call.args?.[key])));
}

export async function buildEditor(box, call, onChange) {
    const args = call.args;
    const options = {};
    await Promise.all(editableFields(call).filter(f => f[2].startsWith('finance_')).map(async ([, , col]) => { options[col] = await readAll(col); }));
    box.innerHTML = editableFields(call).map(([key, label, type]) => {
        const wide = ['text', 'list', 'date'].includes(type) ? ' is-wide' : '';
        const value = type === 'list' ? [].concat(args[key]).join(', ') : key === 'dateStr' && isBlank(args[key]) ? formatLocalDateYMD() : args[key] ?? '';
        let field;
        if (options[type]) {
            const q = foldText(String(value || '').trim());
            const matched = options[type].find(o => o.id === value)
                || (q ? options[type].find(o => foldText(o.name || '') === q) : null);
            const selectedId = matched ? matched.id : '';
            if (matched && args[key] !== matched.id) args[key] = matched.id;
            field = `<select class="mzr-input" data-key="${key}"><option value="">Seçilmedi</option>${options[type].map(o => `<option value="${escapeHtml(o.id)}"${o.id === selectedId ? ' selected' : ''}>${escapeHtml(o.name || '')}</option>`).join('')}</select>`;
        } else if (type === 'med_timing') {
            const canonical = normalizeMedTiming(value) || 'Tok karnına';
            if (args[key] !== canonical) args[key] = canonical;
            field = `<select class="mzr-input" data-key="${key}">${MED_TIMINGS.map(t => `<option value="${escapeHtml(t)}"${t === canonical ? ' selected' : ''}>${escapeHtml(t)}</option>`).join('')}</select>`;
        } else if (type === 'day') {
            const invalid = !isValidDayOfMonth(value);
            field = `<input class="mzr-input" data-key="${key}" autocomplete="off" type="number" inputmode="numeric" step="1" min="1" max="31" aria-invalid="${invalid}" value="${escapeHtml(String(value))}"><small class="text-red text-xs mt-1${invalid ? '' : ' hidden'}" data-err="${key}">1 ile 31 arasında bir gün gir.</small>`;
        } else {
            field = `<input class="mzr-input" data-key="${key}" autocomplete="off" ${type.startsWith('number') ? 'type="number" inputmode="decimal" step="any" min="0"' : type === 'date' ? 'type="date"' : 'type="text"'} value="${escapeHtml(String(value))}">`;
        }
        return `<label class="mzr-field${wide}"><span class="mzr-label">${label}</span>${field}</label>`;
    }).join('');

    // Gram değişince kalori ve makrolar aynı oranda değişir
    let base = { ...args };
    box.addEventListener('input', (e) => {
        const input = e.target.closest('[data-key]');
        if (!input) return;
        const key = input.dataset.key;
        const type = editableFields(call).find(f => f[0] === key)?.[2] || 'text';
        const raw = input.value.trim();
        const number = Number.parseFloat(raw);
        const valid = type === 'day' ? isValidDayOfMonth(raw)
            : type === 'med_timing' ? Boolean(normalizeMedTiming(raw))
            : type === 'number+' ? number > 0 : type === 'number' ? number >= 0 : type === 'text' || type === 'list' || type === 'date' ? Boolean(raw) : true;
        input.setAttribute('aria-invalid', String(!valid));
        const errEl = box.querySelector(`[data-err="${key}"]`);
        if (errEl) errEl.classList.toggle('hidden', valid);
        if (valid) args[key] = (type.startsWith('number') || type === 'day') ? number : type === 'list' ? raw.split(',').map(v => v.trim()).filter(Boolean) : raw;
        if (valid && call.name === 'addCalorieLog') {
            if (key === 'grams' && Number(base.grams) > 0) SCALED.forEach(k => {
                if (isBlank(base[k])) return;
                args[k] = Math.round(base[k] * number / base.grams * (k === 'kcal' ? 1 : 10)) / (k === 'kcal' ? 1 : 10);
                const other = box.querySelector(`[data-key="${k}"]`);
                if (other) { other.value = args[k]; other.setAttribute('aria-invalid', 'false'); }
            });
            else base = { ...args };
        }
        onChange();
    });
}
