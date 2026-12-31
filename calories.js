import "./screens/calories.js";
import { db } from "./firebase-config.js";
import { collection, doc, getDoc, setDoc, onSnapshot, query, orderBy, where, serverTimestamp, writeBatch, increment } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { DEFAULT_GOALS, escapeHtml, foldText, formatLocalDateYMD, settleSave, toMillisSafe } from "./utils.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { getDailySummaryRef, prepareDayRemoval } from "./dashboard.js";
import { analyzeFoodPhotoWithGemini, computePhotoTotals, createSaveGuard, estimateBase64Bytes, PHOTO_MAX_BASE64_BYTES } from "./photoCaloriesCore.js";
import { openSheet, closeSheet } from "./sheet.js";
import { bindStepper, isToday, logDate, renderWeekBars, startOfWeek, swipeLogRow } from "./daily-ui.js";
import { deleteWithUndo } from "./undo.js";
import { setValue } from "./motion.js";
import { readEnergy } from "./energy.js";

const RING = 314.159;
const MACROS = ['protein', 'karb', 'yag'];

let currentUid = null;
let goals = { ...DEFAULT_GOALS };
let weekLogs = [];          // bu haftanın kayıtları (bugün dahil)
let libraryFoods = [];
let portionFood = null;     // porsiyon penceresindeki besin (değerler 100 g için)
let steppers = null;
let lastTodayStr = '';
let midnightTimer = null;

const $ = (id) => document.getElementById(id);
const setText = (id, value) => { const el = $(id); if (el) el.textContent = value; };
const num = (value) => Math.max(0, Number(value) || 0);

const strongKey = () => `miz_ai_strong_until_${currentUid}`;
const readLocal = (key) => { try { return localStorage.getItem(key); } catch { return null; } };

// ---------- Hedefler ----------
// Kayıtlardan çıkan gerçek harcama; düğme yalnızca sayıları doldurur, Kaydet'e basılmadan hedef değişmez
async function showEnergy() {
    const uid = currentUid, text = $('calories-goal-energy'), use = $('calories-goal-use');
    if (!uid || !text || !use) return;
    text.textContent = 'Kayıtlarına bakılıyor...';
    use.classList.add('hidden');
    try {
        const r = await readEnergy(uid);
        if (uid !== currentUid) return;
        if (!r.ok) { text.textContent = `Gerçekte kaç kalori yaktığını hesaplamak için gereken: ${r.missing.join('; ')}.`; return; }
        text.textContent = `Kayıtlarına göre günde yaklaşık ${r.tdee} kcal yakıyorsun (±${r.margin}). ${r.thin ? 'Kilon boyuna göre düşük, hedefi bir uzmanla belirlemen iyi olur.' : `Hedefin için önerilen ${r.target} kcal.`}`;
        if (r.thin || Math.abs(r.target - steppers.goalKcal.get()) < 50) return;
        use.textContent = `${r.target} kcal yap`;
        use.classList.remove('hidden');
        use.onclick = () => {
            const protein = steppers.goal.protein.get(), yag = Math.round(r.target * 0.25 / 9 / 5) * 5;
            steppers.goalKcal.set(r.target);
            steppers.goal.yag.set(yag);
            steppers.goal.karb.set(Math.max(0, Math.round((r.target - yag * 9 - protein * 4) / 4 / 5) * 5));
            use.classList.add('hidden');
        };
    } catch (err) {
        console.warn('Gerçek harcama hesaplanamadı:', err);
        text.textContent = '';
    }
}

function openGoals() {
    steppers.goalKcal.set(goals.kcal);
    MACROS.forEach(m => steppers.goal[m].set(goals[m]));
    openSheet('calories-goal-modal');
    showEnergy();
}

function saveGoals() {
    if (!currentUid) return;
    const kcal = steppers.goalKcal.get();
    const batch = writeBatch(db);
    batch.set(doc(db, "users", currentUid, "settings", "calories"), {
        dailyCalorieGoal: kcal,
        proteinGoal: steppers.goal.protein.get(),
        karbGoal: steppers.goal.karb.get(),
        yagGoal: steppers.goal.yag.get(),
        updatedAt: serverTimestamp()
    }, { merge: true });
    batch.set(getDailySummaryRef(currentUid), { caloriesGoal: kcal }, { merge: true });
    closeSheet('calories-goal-modal');
    batch.commit().catch(err => {
        console.error("Hedef güncellenemedi:", err);
        alert("Hedef kaydedilemedi.");
    });
}

// ---------- Besin kütüphanesi ----------
let scanned = null;         // barkoddan gelen { barcode, unit }; kaydedince besine yazılır
function openNewFood(food = null) {
    scanned = food?.barcode ? { barcode: food.barcode, ...(food.unit === 'ml' && { unit: 'ml' }) } : null;
    $('new-food-name').value = food?.name || '';
    steppers.foodKcal.set(food ? food.kcal ?? 100 : 100);
    MACROS.forEach(m => steppers.food[m].set(food?.[m] || 0));
    $('new-food-hint').textContent = scanned ? `Değerler 100 ${scanned.unit || 'g'} için. Paketle karşılaştır, kaydedince miktarı sorarım.` : 'Değerler 100 g için.';
    openSheet('newFoodModal');
}

async function scanBarcode() {
    const { openBarcode } = await import('./barcode.js');
    openBarcode({
        own: (code) => libraryFoods.find(f => f.barcode === code),
        onOwn: openPortion,
        onFood: openNewFood,
        onManual: openNewFood,
        onPhoto: () => $('calories-photo-input').click()
    });
}

async function saveNewFood() {
    if (!currentUid) return;
    const name = $('new-food-name').value.trim();
    if (!name) {
        alert("Lütfen besin adını gir.");
        return;
    }
    const btn = $('save-new-food-btn');
    btn.disabled = true;
    try {
        const food = {
            name,
            kcal: steppers.foodKcal.get(),
            protein: steppers.food.protein.get(),
            karb: steppers.food.karb.get(),
            yag: steppers.food.yag.get(),
            ...scanned
        };
        await settleSave(setDoc(doc(collection(db, "users", currentUid, "foodLibrary")), { ...food, createdAt: serverTimestamp() }));
        closeSheet('newFoodModal', () => { if (food.barcode) openPortion(food); });
    } catch (err) {
        console.error("Besin eklenemedi:", err);
        alert("Besin kaydedilemedi.");
    } finally {
        btn.disabled = false;
    }
}

// Hazır ürünler (assets/foods-tr.json): yalnızca aranınca görünür, seçilince kütüphaneye kopyalanmaz
const CATALOG_URL = 'assets/foods-tr.json';
const CATALOG_LIMIT = 30;
let catalog = [];
let catalogPromise = null;

// Porsiyon elle seçildiği için addaki paket boyu ("6X180 Ml", "8'li 240 G") atılır
const PACK_SIZE_RE = /\s+(?:\d+'?l[iıuü]\s+)?(?:\d+\s*[x*]\s*)?\d+(?:[.,]\d+)?\s*(?:g|kg|ml|l)$/i;

function loadCatalog() {
    if (!catalogPromise) {
        catalogPromise = fetch(CATALOG_URL)
            .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json(); })
            .then(list => {
                catalog = list.map(f => ({
                    // Değer kuru ürüne aitse adında yazar; pişmiş miktar girilmesin
                    name: f.productName.replace(PACK_SIZE_RE, '') + (f.state ? ` (${f.state})` : ''),
                    approx: f.status !== 'verified',
                    unit: f.basisUnit === 'ml' ? 'ml' : 'gr',
                    kcal: f.caloriesPer100, protein: f.proteinPer100, karb: f.carbsPer100, yag: f.fatPer100
                }));
                renderLibrary();
            })
            .catch(err => {
                catalogPromise = null;      // bir sonraki aramada yeniden denenir
                console.warn('Hazır ürünler yüklenemedi:', err);
            });
    }
    return catalogPromise;
}

const decimal = (n) => String(num(n)).replace('.', ',');
const round1 = (n) => Math.round(n * 10) / 10;
export const calcPortionMacros = (food, grams) => Object.fromEntries(MACROS.map(m => [m, round1(num(food?.[m]) * grams / 100)]));
export const formatMacroTotal = (values) => decimal(round1((values || []).reduce((total, v) => total + num(v), 0)));
const macroLine = (food) => `P: ${decimal(food.protein)} g · K: ${decimal(food.karb)} g · Y: ${decimal(food.yag)} g`;

function libraryRow(food) {
    return swipeLogRow({
        icon: 'restaurant', color: 'blue',
        title: food.name || 'İsimsiz',
        sub: macroLine(food),
        value: `${decimal(food.kcal)} kcal`,
        onClick: () => openPortion(food),
        onDelete: () => deleteWithUndo([doc(db, "users", currentUid, "foodLibrary", food.id)], { label: 'Besin silindi', errorText: 'Besin silinemedi.' })
    });
}

function note(text) {
    const p = document.createElement('p');
    p.className = 'text-ink-2 text-sm text-center py-4';
    p.textContent = text;
    return p;
}

function renderLibrary() {
    const list = $('library-food-list');
    if (!list) return;
    const words = foldText($('food-search-input')?.value).split(/\s+/).filter(Boolean);
    const matches = (food) => { const name = foldText(food.name); return words.every(w => name.includes(w)); };

    const own = libraryFoods.filter(matches);
    const ready = words.join('').length >= 2 ? catalog.filter(matches) : [];
    list.replaceChildren(...(own.length ? own.map(libraryRow)
        : [note(libraryFoods.length ? 'Kayıtlı besinlerinde yok.' : 'Kayıtlı besin bulunamadı.')]));

    $('catalog-section').classList.toggle('hidden', words.length === 0);
    if (words.length === 0) return;
    const rows = ready.slice(0, CATALOG_LIMIT).map(food => swipeLogRow({
        icon: food.unit === 'ml' ? 'local_drink' : 'nutrition', color: 'blue',
        title: food.name,
        sub: macroLine(food),
        value: `${food.approx ? '~' : ''}${decimal(food.kcal)} kcal`,
        onClick: () => openPortion(food)
    }));
    if (rows.length === 0) rows.push(note(words.join('').length < 2 ? 'Aramak için en az 2 harf yaz.' : 'Hazır ürünlerde yok.'));
    if (ready.length > CATALOG_LIMIT) rows.push(note(`${ready.length - CATALOG_LIMIT} ürün daha var. Aramayı daralt.`));
    $('catalog-food-list').replaceChildren(...rows);
}

// ---------- Porsiyon ekleme ----------
const portionKcal = () => Math.round(num(portionFood?.kcal) * steppers.portion.get() / 100);

function openPortion(food) {
    portionFood = food;
    setText('portion-modal-title', food.name || 'İsimsiz');
    setText('portion-unit', food.unit === 'ml' ? 'ml' : 'g');
    steppers.portion.set(100);
    openSheet('addPortionModal');
}

async function addPortionToLog() {
    const grams = steppers.portion.get();
    if (!currentUid || !portionFood) return;
    if (grams <= 0) {
        alert('Lütfen sıfırdan büyük bir miktar gir.');
        return;
    }
    const btn = $('add-food-to-log-btn');
    btn.disabled = true;
    try {
        const kcal = portionKcal();
        const macros = calcPortionMacros(portionFood, grams);
        const batch = writeBatch(db);
        batch.set(doc(collection(db, "users", currentUid, "calorieLogs")), {
            name: portionFood.name || 'İsimsiz',
            amount: grams,
            kcal,
            ...macros,
            createdAt: serverTimestamp(),
            type: "Food",
            dateStr: formatLocalDateYMD()
        });
        batch.set(getDailySummaryRef(currentUid), { caloriesConsumed: increment(kcal) }, { merge: true });
        await settleSave(batch.commit());
        closeSheet('addPortionModal');
    } catch (err) {
        console.error("Kayıt Hatası:", err);
        alert('Kaydedilirken bir hata oluştu.');
    } finally {
        btn.disabled = false;
    }
}

// ---------- Günlük ekran ----------
async function removeLog(log) {
    try {
        const p = await prepareDayRemoval(currentUid, { col: 'calorieLogs', field: 'caloriesConsumed', sumField: 'kcal', logId: log.id, amount: num(log.kcal) });
        return deleteWithUndo([p.target], {
            label: 'Öğün silindi',
            errorText: 'Kayıt silinemedi.',
            extra: p.extra,
            undoExtra: p.undoExtra
        });
    } catch (err) {
        console.error('Kayıt silinemedi:', err);
        alert('Kayıt silinemedi.');
        return false;
    }
}

function render() {
    const today = weekLogs.filter(isToday);
    const eaten = Math.round(today.reduce((total, log) => total + num(log.kcal), 0));

    setText('ui-calorie-goal', goals.kcal);
    setValue($('ui-calorie-consumed'), eaten);
    setText('ui-calorie-remaining', eaten > goals.kcal ? `${eaten - goals.kcal} kcal fazla` : `Kalan: ${goals.kcal - eaten} kcal`);
    const remaining = $('ui-calorie-remaining');
    remaining?.classList.toggle('text-amber', eaten > goals.kcal);
    remaining?.classList.toggle('text-blue', eaten <= goals.kcal);
    const circle = $('ui-calorie-circle');
    if (circle) circle.style.strokeDashoffset = RING * (1 - Math.min(1, eaten / goals.kcal));
    MACROS.forEach(m => {
        const value = round1(today.reduce((total, log) => total + num(log[m]), 0));
        setText(`ui-${m}-consumed`, decimal(value));
        setText(`ui-${m}-goal`, goals[m]);
        const bar = $(`ui-${m}-bar`);
        if (bar) bar.style.width = `${Math.min(100, (value / goals[m]) * 100)}%`;
    });

    const list = $('daily-log-list');
    if (list && today.length === 0) {
        list.innerHTML = '<div class="text-center py-4 text-ink-2 text-sm">Henüz kayıt yok.</div>';
    } else if (list) {
        list.replaceChildren(...today.map(log => swipeLogRow({
            icon: log.type === 'Meal' ? 'restaurant' : 'nutrition',
            color: log.type === 'Meal' ? 'blue' : 'purple',
            title: log.name || 'Bilinmeyen',
            sub: logDate(log).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
            value: `+${Math.round(num(log.kcal))} kcal`,
            onDelete: () => removeLog(log)
        })));
    }

    renderWeekBars($('calories-chart-wrapper'), $('calories-avg-text'), { logs: weekLogs, field: 'kcal', goal: goals.kcal, unit: 'kcal', color: '--ring-food' });
}

// =========================================================
// FOTOĞRAFTAN KALORİ TAHMİNİ (Gemini Vision — fotoğraf saklanmaz)
// =========================================================
let photoCalItems = [];
let photoCalLastFile = null;
let photoCalSaveRunner = null;
let photoCalRun = 0;          // pencere kapanınca eski analiz sonucu geri gelmesin

async function compressFoodPhotoToJpeg(file) {
    const isHeic = /heic|heif/i.test(file?.type || '') || /\.(heic|heif)$/i.test(file?.name || '');
    const MAX_DIM = 1024;
    let source = null;
    let width = 0;
    let height = 0;
    let shouldCloseBitmap = false;

    try {
        if (typeof createImageBitmap === 'function') {
            try {
                const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
                source = bmp;
                width = bmp.width;
                height = bmp.height;
                shouldCloseBitmap = true;
            } catch {
                // Fallback to FileReader + Image below
            }
        }

        if (!source) {
            source = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onerror = () => reject(new Error('Fotoğraf okunamadı.'));
                reader.onload = () => {
                    const img = new Image();
                    img.onerror = () => reject(new Error(isHeic
                        ? 'Bu fotoğraf biçimi (HEIC/HEIF) tarayıcıda çözülemedi; lütfen JPEG/PNG seç ya da kamerayla çek.'
                        : 'Görsel çözülemedi, lütfen başka bir fotoğraf dene.'));
                    img.onload = () => resolve(img);
                    img.src = reader.result;
                };
                reader.readAsDataURL(file);
            });
            width = source.naturalWidth || source.width;
            height = source.naturalHeight || source.height;
        }

        if (!width || !height) {
            throw new Error('Geçersiz görsel boyutları.');
        }

        if (width > MAX_DIM || height > MAX_DIM) {
            if (width >= height) {
                height = Math.round((height * MAX_DIM) / width);
                width = MAX_DIM;
            } else {
                width = Math.round((width * MAX_DIM) / height);
                height = MAX_DIM;
            }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(source, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        const base64 = dataUrl.split(',')[1] || '';
        if (estimateBase64Bytes(base64) > PHOTO_MAX_BASE64_BYTES) {
            throw new Error('Fotoğraf boyutu çok büyük (en fazla 2 MB).');
        }
        return base64;
    } catch (err) {
        if (isHeic && !String(err.message || '').includes('HEIC')) {
            throw new Error('Bu fotoğraf biçimi (HEIC/HEIF) tarayıcıda çözülemedi; lütfen JPEG/PNG seç ya da kamerayla çek.');
        }
        throw err;
    } finally {
        if (shouldCloseBitmap && source && typeof source.close === 'function') {
            try { source.close(); } catch {}
        }
    }
}

function openPhotoCalModal(state) {
    const modal = document.getElementById('photo-calories-modal');
    const loadingEl = document.getElementById('photo-cal-loading');
    const errorEl = document.getElementById('photo-cal-error');
    const confirmEl = document.getElementById('photo-cal-confirm');
    if (!modal) return;

    if (loadingEl) loadingEl.classList.toggle('hidden', state !== 'loading');
    if (errorEl) errorEl.classList.toggle('hidden', state !== 'error');
    if (confirmEl) confirmEl.classList.toggle('hidden', state !== 'confirm');

    openSheet(modal);
}

function closePhotoCalModal() {
    photoCalRun++;
    const input = document.getElementById('calories-photo-input');
    if (input) input.value = '';
    photoCalItems = [];
    photoCalSaveRunner = null;
    closeSheet('photo-calories-modal');
}

function updatePhotoCalTotalsUI() {
    const totals = computePhotoTotals(photoCalItems);
    const kcalEl = document.getElementById('photo-cal-total-kcal');
    const macroEl = document.getElementById('photo-cal-total-macros');
    const saveBtn = document.getElementById('photo-cal-save-btn');
    if (kcalEl) kcalEl.textContent = `${totals.kcal} kcal`;
    if (macroEl) macroEl.textContent = `P: ${totals.protein} g · K: ${totals.karb} g · Y: ${totals.yag} g`;
    if (saveBtn) saveBtn.disabled = photoCalItems.length === 0;
}

function renderPhotoCalItemsUI() {
    const listEl = document.getElementById('photo-cal-items-list');
    if (!listEl) return;

    if (photoCalItems.length === 0) {
        listEl.innerHTML = `<p class="mzr-note">Tüm kalemler kaldırıldı.</p>`;
        updatePhotoCalTotalsUI();
        return;
    }

    listEl.innerHTML = photoCalItems.map((item, idx) => `
        <div class="mzr-group mzr-photo" data-photo-idx="${idx}">
            <div class="mzr-row">
                <input type="text" data-field="name" value="${escapeHtml(item.name)}" class="photo-item-input" aria-label="Besin adı">
                <button type="button" data-remove-idx="${idx}" class="photo-item-remove mzr-x is-danger" aria-label="Kalemi kaldır"><span class="material-symbols-rounded">delete</span></button>
            </div>
            <div class="mzr-photo-grid">
                ${[['Gram', 'grams', Number(item.grams) || 100, 1, 2000], ['kcal', 'kcal', item.kcal, 0, 3000], ['Protein', 'protein', item.protein, 0, 500], ['Karb', 'karb', item.karb, 0, 500], ['Yağ', 'yag', item.yag, 0, 500]].map(([label, field, value, min, max]) => `
                <label><small>${label}</small><input type="number" inputmode="decimal" min="${min}" max="${max}" data-field="${field}" value="${Number(value) || 0}" class="photo-item-input"></label>`).join('')}
            </div>
        </div>
    `).join('');

    listEl.querySelectorAll('.photo-item-input').forEach(inp => {
        inp.addEventListener('input', () => {
            const card = inp.closest('[data-photo-idx]');
            const idx = Number(card?.dataset.photoIdx);
            if (!Number.isInteger(idx) || !photoCalItems[idx]) return;
            const field = inp.dataset.field;
            if (field === 'name') {
                photoCalItems[idx].name = inp.value;
            } else {
                const n = parseFloat(inp.value);
                photoCalItems[idx][field] = Number.isFinite(n) && n >= 0 ? n : 0;
                updatePhotoCalTotalsUI();
            }
        });
    });

    listEl.querySelectorAll('.photo-item-remove').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.removeIdx);
            if (!Number.isInteger(idx)) return;
            photoCalItems.splice(idx, 1);
            renderPhotoCalItemsUI();
        });
    });

    updatePhotoCalTotalsUI();
}

export function presentPhotoCalResult(result) {
    if (!result?.ok || !Array.isArray(result.items)) {
        throw new Error(result?.message || 'Yemek algılanamadı, daha net bir fotoğraf dene.');
    }
    photoCalItems = result.items.map(it => ({ ...it }));
    const notesEl = document.getElementById('photo-cal-notes');
    if (notesEl) {
        if (result.notes) {
            notesEl.textContent = result.notes;
            notesEl.classList.remove('hidden');
        } else {
            notesEl.textContent = '';
            notesEl.classList.add('hidden');
        }
    }

    const saveBtn = document.getElementById('photo-cal-save-btn');
    if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Kaydet';
    }
    photoCalSaveRunner = createSaveGuard(savePhotoCalItemsToFirestore);
    renderPhotoCalItemsUI();
    openPhotoCalModal('confirm');
}

async function runFoodPhotoAnalysis(file) {
    if (!currentUid || !file) return;
    photoCalLastFile = file;
    const run = ++photoCalRun;
    const loadingText = document.getElementById('photo-cal-loading-text');
    const errorText = document.getElementById('photo-cal-error-text');
    if (loadingText) loadingText.textContent = 'Yemek analiz ediliyor...';
    openPhotoCalModal('loading');

    try {
        const keySnap = await getDoc(doc(db, "users", currentUid, "settings", "aiAssistant"));
        const apiKey = keySnap.exists() ? (keySnap.data().geminiApiKey || '') : '';
        if (!apiKey.trim()) {
            throw new Error("Önce Profil'den Gemini API anahtarı ekle.");
        }

        const base64Jpeg = await compressFoodPhotoToJpeg(file);
        const result = await analyzeFoodPhotoWithGemini({
            base64Jpeg,
            mimeType: 'image/jpeg',
            apiKey,
            // Güçlü modelin hakkı dolunca bir saat hızlı model kullanılır (sohbetle ortak)
            strong: !(Number(readLocal(strongKey())) > Date.now()),
            onStrongLimit: () => { try { localStorage.setItem(strongKey(), String(Date.now() + 3_600_000)); } catch { /* bir sonraki fotoğrafta yeniden denenir */ } },
            onRetry: (attempt, max) => {
                if (run === photoCalRun && loadingText) loadingText.textContent = `Asistan yoğun, tekrar deneniyor... (${attempt}/${max})`;
            }
        });

        if (run !== photoCalRun) return;
        presentPhotoCalResult(result);
    } catch (err) {
        if (run !== photoCalRun) return;
        if (errorText) errorText.textContent = err?.message || 'Fotoğraf analiz edilemedi, tekrar dene.';
        openPhotoCalModal('error');
    }
}

async function savePhotoCalItemsToFirestore() {
    if (!currentUid) return;
    const validToSave = photoCalItems
        .map(it => ({
            name: String(it.name || '').trim().slice(0, 80),
            amount: Math.min(2000, Math.max(1, Math.round(Number(it.grams) || 100))),
            kcal: Math.min(3000, Math.max(0, Math.round(Number(it.kcal) || 0))),
            protein: Math.min(500, Math.max(0, Math.round(Number(it.protein) || 0))),
            karb: Math.min(500, Math.max(0, Math.round(Number(it.karb) || 0))),
            yag: Math.min(500, Math.max(0, Math.round(Number(it.yag) || 0)))
        }))
        .filter(it => it.name && it.kcal >= 0);

    if (validToSave.length === 0) {
        alert('Kaydedilecek geçerli bir öğün bulunamadı.');
        throw new Error('EMPTY_SAVE');
    }

    const saveBtn = document.getElementById('photo-cal-save-btn');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Kaydediliyor...';
    }

    const todayStr = formatLocalDateYMD();
    const batch = writeBatch(db);
    let totalKcal = 0;

    validToSave.forEach(item => {
        totalKcal += item.kcal;
        const logRef = doc(collection(db, "users", currentUid, "calorieLogs"));
        batch.set(logRef, {
            name: item.name,
            kcal: item.kcal,
            protein: item.protein,
            karb: item.karb,
            yag: item.yag,
            amount: item.amount,
            createdAt: serverTimestamp(),
            type: "Food",
            dateStr: todayStr
        });
    });

    batch.set(getDailySummaryRef(currentUid), { caloriesConsumed: increment(totalKcal) }, { merge: true });
    closePhotoCalModal();
    if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Kaydet';
    }
    await batch.commit();
}

function setupPhotoCaloriesUI() {
    const triggerBtn = document.getElementById('calories-photo-add-btn');
    const fileInput = document.getElementById('calories-photo-input');
    const backdrop = document.getElementById('photo-cal-backdrop');
    const cancelBtn = document.getElementById('photo-cal-cancel-btn');
    const errCancelBtn = document.getElementById('photo-cal-err-cancel-btn');
    const retryBtn = document.getElementById('photo-cal-retry-btn');
    const saveBtn = document.getElementById('photo-cal-save-btn');

    if (triggerBtn && fileInput) {
        triggerBtn.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (file) runFoodPhotoAnalysis(file);
        });
    }

    [backdrop, cancelBtn, errCancelBtn].forEach(el => {
        if (el) el.addEventListener('click', closePhotoCalModal);
    });

    if (retryBtn) {
        retryBtn.addEventListener('click', () => {
            if (photoCalLastFile) runFoodPhotoAnalysis(photoCalLastFile);
            else if (fileInput) fileInput.click();
        });
    }

    if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
            if (!photoCalSaveRunner) return;
            try {
                await photoCalSaveRunner();
            } catch (err) {
                if (err?.message !== 'EMPTY_SAVE') {
                    console.error('Fotoğraf kalori kayıt hatası:', err);
                    alert('Kaydedilirken bir hata oluştu.');
                }
            }
        });
    }
}

function scheduleMidnightRefresh() {
    clearTimeout(midnightTimer);
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    midnightTimer = setTimeout(() => {
        if (currentUid && !$('view-calories')?.classList.contains('hidden')) {
            startDailyListeners(currentUid);
        }
    }, Math.max(1000, next.getTime() - now.getTime()));
}

// ---------- Oturum ----------
function startDailyListeners(uid) {
    if (!uid) return;
    lastTodayStr = formatLocalDateYMD();
    scheduleMidnightRefresh();
    registerFirestoreListener('cal_settings', onSnapshot(doc(db, "users", uid, "settings", "calories"), (snap) => {
        const data = snap.data() || {};
        goals = {
            kcal: num(data.dailyCalorieGoal) || DEFAULT_GOALS.kcal,
            protein: num(data.proteinGoal) || DEFAULT_GOALS.protein,
            karb: num(data.karbGoal) || DEFAULT_GOALS.karb,
            yag: num(data.yagGoal) || DEFAULT_GOALS.yag
        };
        render();
    }, err => console.error("Kalori hedefi alınamadı:", err)));

    const q = query(collection(db, "users", uid, "calorieLogs"), where("createdAt", ">=", startOfWeek()), orderBy("createdAt", "desc"));
    registerFirestoreListener('cal_logs', onSnapshot(q, (snap) => {
        weekLogs = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
        render();
    }, err => console.error("Kalori kayıtları alınamadı:", err)));
}

function startLibraryListener(uid) {
    if (!uid) return;
    registerFirestoreListener('cal_library', onSnapshot(collection(db, "users", uid, "foodLibrary"), (snap) => {
        libraryFoods = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
            .sort((a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt));
        renderLibrary();
    }, err => console.error("Besin kütüphanesi alınamadı:", err)));
}

function stopDailyListeners() {
    clearTimeout(midnightTimer);
    midnightTimer = null;
    unregisterFirestoreListener('cal_settings');
    unregisterFirestoreListener('cal_logs');
}

document.addEventListener('viewChanged', (e) => {
    const { viewId } = e.detail;
    if (viewId === 'view-calories') startDailyListeners(currentUid);
    else stopDailyListeners();
    if (viewId === 'view-foods') {
        startLibraryListener(currentUid);
        loadCatalog();
    } else unregisterFirestoreListener('cal_library');
});
document.addEventListener('visibilitychange', () => {
    // Uygulama gece açık kaldıysa gün değişince yeni gün ve hafta baştan hesaplanır
    if (document.visibilityState === 'visible' && currentUid && !$('view-calories')?.classList.contains('hidden') && formatLocalDateYMD() !== lastTodayStr) {
        startDailyListeners(currentUid);
    }
});

function bindEvents() {
    const stepper = (base, step, max, min = 0) => bindStepper({ display: `${base}-display`, minus: `${base}-minus`, plus: `${base}-plus`, step, max, min });
    steppers = {
        goalKcal: stepper('calories-goal', 100, 10000, 500),
        goal: {
            protein: stepper('calories-goal-protein', 5, 500, 5),
            karb: stepper('calories-goal-karb', 10, 1000, 10),
            yag: stepper('calories-goal-yag', 5, 300, 5)
        },
        foodKcal: stepper('new-food-kcal', 10, 2000),
        food: Object.fromEntries(MACROS.map(m => [m, stepper(`new-food-${m}`, 1, 500)])),
        portion: bindStepper({ display: 'portion-gram-display', minus: 'portion-minus-btn', plus: 'portion-plus-btn', step: 10, max: 5000 })
    };
    $('portion-gram-display').addEventListener('stepperchange', () => setText('portion-kcal-display', `${portionKcal()} kcal`));

    $('calories-goal-btn').onclick = openGoals;
    $('calories-goal-backdrop').onclick = () => closeSheet('calories-goal-modal');
    $('save-calories-goal-btn').onclick = saveGoals;
    document.querySelectorAll('.open-new-food-modal-btn').forEach(btn => { btn.onclick = () => openNewFood(); });
    document.querySelector('.foods-barcode-btn').onclick = () => scanBarcode().catch(err => { console.error('Barkod okuyucu yüklenemedi:', err); alert('Barkod okuyucu yüklenemedi. İnternet bağlantını kontrol et.'); });
    $('new-food-backdrop').onclick = () => closeSheet('newFoodModal');
    $('save-new-food-btn').onclick = saveNewFood;
    $('add-portion-backdrop').onclick = () => closeSheet('addPortionModal');
    $('add-food-to-log-btn').onclick = addPortionToLog;
    let foodSearchTimer = null;
    $('food-search-input').addEventListener('input', () => {
        clearTimeout(foodSearchTimer);
        foodSearchTimer = setTimeout(() => {
            loadCatalog();
            renderLibrary();
        }, 130);
    });
    setupPhotoCaloriesUI();
}

export function openItem(id) {
    if (!libraryFoods.length) return false;
    const food = libraryFoods.find(f => f.id === id);
    if (food) openPortion(food);
}

export function initCalories(uid) {
    if (!uid) return;
    currentUid = uid;
    if (!steppers) bindEvents();
}

export function clearCalories() {
    stopDailyListeners();
    unregisterFirestoreListener('cal_library');
    lastTodayStr = '';
    currentUid = null;
    goals = { ...DEFAULT_GOALS };
    weekLogs = [];
    libraryFoods = [];
    portionFood = null;
    photoCalRun++;
    photoCalLastFile = null;
}
