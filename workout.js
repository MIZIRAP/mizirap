import "./screens/workout.js";
import { auth, db } from "./firebase-config.js";
import { collection, doc, getDoc, setDoc, getDocs, query, orderBy, limit, onSnapshot, deleteField } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, foldText, formatDate, formatLocalDateYMD, parseLocalDate } from "./utils.js";
import { registerListener } from "./listenerManager.js";
import { openActiveSession, closeActiveSession, getActiveSessionDayId } from "./activeSession.js";
import { openSheet, closeSheet, isSheetOpen, showConfirm } from "./sheet.js";
import { swipeRow } from "./swipe.js";
import { deleteWithUndo, offerUndo } from "./undo.js";
import { initExercises, clearExercises, ensureMuscleMap, exerciseNames, exerciseRegion, exerciseCategory, exerciseInCategory, markChip } from "./exercises.js";

let currentUid = null;
let splits = [];
let activeSplitId = null;
let activeDayId = null;
let unsubSplits = null;
let unsubLogs = null;
let splitsLoaded = false;
let splitsError = false;

const splitRef = (id) => doc(db, "users", currentUid, "splits", id);
const findSplit = (id) => splits.find(s => s.id === id);
const daysOf = (split) => split?.days || [];
const exercisesOf = (day) => day?.exercises || [];
const newId = (prefix) => `${prefix}${Date.now()}_${Math.floor(Math.random() * 1000)}`;

document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'openExercisePickerForSplit') openExercisePicker(btn.dataset.splitId, btn.dataset.dayId);
    else if (action === 'filterPickerCategory') filterPickerCategory(btn.dataset.category);
    else if (action === 'startActiveSession') startActiveSession();
});

// ==========================================
// OTURUM
// ==========================================

function startWorkoutListeners(uid, force = false) {
    if (!uid) return;
    if (!force && unsubSplits && unsubLogs) return;
    splitsError = false;
    if (unsubSplits) { unsubSplits(); unsubSplits = null; }
    if (unsubLogs) { unsubLogs(); unsubLogs = null; }

    unsubSplits = registerListener(onSnapshot(collection(db, "users", uid, "splits"), (snap) => {
        splits = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        splitsLoaded = true;
        splitsError = false;
        const saved = localStorage.getItem(`miz_activeSplit_${uid}`);
        activeSplitId = findSplit(saved) ? saved : (splits[0]?.id || null);
        renderSplitView();
    }, (err) => {
        console.error('Programlar yüklenemedi:', err);
        if (!splitsLoaded) {
            splitsError = true;
            renderSplitView();
        }
    }));

    const logsRef = query(collection(db, "users", uid, "workout_logs"), orderBy("dateStr", "desc"), limit(50));
    unsubLogs = registerListener(onSnapshot(logsRef, (snap) => {
        window._miz_last_workout_logs = snap.docs.map(d => {
            const log = { id: d.id, ...d.data() };
            return { ...log, createdAt: log.createdAt || { toDate: () => parseLocalDate(log.dateStr) || new Date() } };
        });
    }, (err) => console.error('Antrenman geçmişi yüklenemedi:', err)));
}

export function initWorkout(uid) {
    if (!uid) return;
    currentUid = uid;
    initExercises(uid);
    startWorkoutListeners(uid, true);
}

export function clearWorkout() {
    if (unsubSplits) unsubSplits();
    if (unsubLogs) unsubLogs();
    unsubSplits = null;
    unsubLogs = null;
    splitsLoaded = false;
    splitsError = false;
    currentUid = null;
    splits = [];
    activeSplitId = null;
    activeDayId = null;
    progressIndex = null;
    window._miz_last_workout_logs = [];
    clearExercises();
    closeActiveSession();
}

async function saveSplit(split) {
    try {
        await setDoc(splitRef(split.id), split);
        return true;
    } catch (e) {
        console.error("Program kaydedilemedi:", e);
        alert('Değişiklik kaydedilemedi. Bağlantını kontrol edip yeniden dene.');
        return false;
    }
}

// ==========================================
// PROGRAM EKRANI
// ==========================================

const emptyNote = (icon, text) => `
    <div class="flex flex-col items-center justify-center py-6 text-center">
        <span class="material-symbols-rounded text-4xl text-ink-2 opacity-50 mb-2">${icon}</span>
        <p class="text-sm text-ink-2">${text}</p>
    </div>`;

function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
}

export function renderSplitView() {
    const split = findSplit(activeSplitId);
    const days = daysOf(split);
    if (split && !days.some(d => d.id === activeDayId)) {
        const saved = localStorage.getItem(`miz_activeDay_${currentUid}`);
        activeDayId = days.some(d => d.id === saved) ? saved : (days[0]?.id || null);
    }
    const day = days.find(d => d.id === activeDayId) || null;

    renderTodayCard(split, day);
    renderActiveSplitCard(split, day);
    renderDayExercises(split, day);
    renderOtherSplits();
}
window.renderSplitView = renderSplitView;

function renderTodayCard(split, day) {
    const title = splitsError && !split ? "Programlar yüklenemedi" : !split ? "Program yok" : day ? `Bugün: ${day.name}` : split.name;
    const desc = splitsError && !split ? "Bağlantını kontrol edip yeniden dene."
        : !split ? "Henüz bir program oluşturmadın."
        : day ? `${exercisesOf(day).length} hareketlik antrenman`
        : "Bu programa henüz gün eklenmedi.";
    document.querySelectorAll('.sync-split-title').forEach(el => { el.textContent = title; });
    document.querySelectorAll('.sync-split-desc').forEach(el => { el.textContent = desc; });

    document.querySelectorAll('.sync-split-indicator').forEach(box => {
        box.innerHTML = '';
        daysOf(split).forEach(d => {
            const on = d === day;
            const bar = document.createElement('button');
            bar.type = 'button';
            bar.className = `split-day-bar h-2 rounded-full transition-all duration-300 cursor-pointer ${on ? 'w-10 bg-blue' : 'w-6 bg-track'}`;
            bar.title = d.name;
            bar.setAttribute('aria-label', d.name);
            bar.onclick = () => selectActiveDay(d.id);
            box.appendChild(bar);
        });
    });
}

function renderActiveSplitCard(split, day) {
    const total = daysOf(split).reduce((n, d) => n + exercisesOf(d).length, 0);
    setText('edit-split-title', split ? split.name : "Program yok");
    setText('edit-split-desc', split ? (split.note || "Özel Antrenman Şablonu") : "-");
    setText('edit-split-days-count', `${daysOf(split).length} Gün`);
    setText('edit-split-exercises-count', `${total} Hareket`);

    const editBtn = document.getElementById('active-split-edit-btn');
    if (editBtn) {
        editBtn.classList.toggle('hidden', !split);
        editBtn.onclick = split ? () => window.openEditSplitView(split.id) : null;
    }

    const tabs = document.getElementById('edit-split-days-tabs');
    if (!tabs) return;
    tabs.innerHTML = '';
    if (split) tabs.append(...dayTabs(split, day));
}

// Gün düğmeleri: basılı tutup sıralanır, dışarı sürüklenince silinir
function dayTabs(split, activeDay) {
    const row = document.createElement('div');
    row.className = "flex items-center gap-3 shrink-0";
    daysOf(split).forEach(d => {
        const on = d === activeDay;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.dayId = d.id;
        btn.className = `mzr-chip ${on ? 'is-on' : ''}`;
        btn.setAttribute('aria-pressed', String(on));
        btn.innerHTML = `${on ? '<span class="material-symbols-rounded text-[16px]">local_fire_department</span>' : ''}${escapeHtml(d.name)}`;
        if (split.id === activeSplitId) btn.onclick = () => selectActiveDay(d.id);
        row.appendChild(btn);
    });
    makeDaysSortable(row, split.id);

    const add = document.createElement('button');
    add.type = 'button';
    add.className = "w-10 h-10 rounded-full bg-page text-ink-2 flex items-center justify-center shrink-0 ml-1";
    add.style.boxShadow = "var(--raised)";
    add.setAttribute('aria-label', 'Gün ekle');
    add.innerHTML = `<span class="material-symbols-rounded text-[18px]">add</span>`;
    add.onclick = () => window.openNewDayModal(split.id);
    return [row, add];
}

const DRAG_OUT = 50;    // gün bu kadar dışarı çekilince silinir (px)

function makeDaysSortable(row, splitId) {
    if (typeof Sortable === 'undefined') return;
    const pointOf = (e) => (e.changedTouches ? e.changedTouches[0] : e);
    const isOutside = (e) => {
        const p = pointOf(e);
        const r = row.getBoundingClientRect();
        return p.clientX < r.left - DRAG_OUT || p.clientX > r.right + DRAG_OUT
            || p.clientY < r.top - DRAG_OUT || p.clientY > r.bottom + DRAG_OUT;
    };
    let trash = null;
    const onMove = (e) => {
        if (e.type === 'dragover') e.preventDefault();
        const p = pointOf(e);
        const out = isOutside(e);
        if (out) {
            trash.style.left = `${p.clientX}px`;
            trash.style.top = `${p.clientY + 50}px`;
        }
        trash.style.opacity = out ? '1' : '0';
    };

    Sortable.create(row, {
        animation: 150,
        delay: 200,
        delayOnTouchOnly: true,
        onStart() {
            trash = document.createElement('div');
            trash.className = 'mzr-drag-trash';
            trash.innerHTML = '<span class="material-symbols-rounded">delete</span>';
            document.body.appendChild(trash);
            document.addEventListener('dragover', onMove);
            document.addEventListener('touchmove', onMove);
        },
        async onEnd(evt) {
            document.removeEventListener('dragover', onMove);
            document.removeEventListener('touchmove', onMove);
            trash?.remove();

            const split = findSplit(splitId);
            if (!split) return;
            const dayId = evt.item.dataset.dayId;
            if (evt.originalEvent && isOutside(evt.originalEvent)) {
                await removeDay(split, dayId);
                return;
            }
            const order = Array.from(row.children).map(c => c.dataset.dayId);
            const next = order.map(id => split.days.find(d => d.id === id)).filter(Boolean);
            if (next.length !== split.days.length || next.every((d, i) => d === split.days[i])) return;
            const before = split.days;
            split.days = next;
            if (!await saveSplit(split)) split.days = before;
            renderSplitView();
        }
    });
}

function dayInUse(dayId) {
    return dayId === getActiveSessionDayId()
        || (window._miz_last_workout_logs || []).some(l => l.status === 'in_progress' && l.dayId === dayId && l.dateStr === formatLocalDateYMD());
}

// Listede yoksa öğeyi eski sırasına koyar
const insertAt = (list, i, item) => list.some(x => x.id === item.id) ? list : [...list.slice(0, i), item, ...list.slice(i)];

// Anlık güncelleme listeyi yenilemiş olabilir; silinen parça güncel programa geri konur
function offerRestore(label, splitId, restore) {
    return offerUndo(label, async () => {
        const split = findSplit(splitId);
        if (!split) return;
        const before = daysOf(split);
        split.days = restore(before);
        renderSplitView();
        if (!await saveSplit(split)) {
            split.days = before;
            renderSplitView();
        }
    });
}

const restoreExercise = (dayId, i, ex) => (days) =>
    days.map(d => d.id === dayId ? { ...d, exercises: insertAt(exercisesOf(d), i, ex) } : d);

async function removeDay(split, dayId) {
    if (dayInUse(dayId)) {
        alert("Bu günün antrenmanı sürüyor. Önce antrenmanı bitirmelisin.");
        renderSplitView();
        return;
    }
    const before = split.days;
    split.days = before.filter(d => d.id !== dayId);
    renderSplitView();
    const withdraw = offerRestore("Gün silindi", split.id, days => insertAt(days, before.findIndex(d => d.id === dayId), before.find(d => d.id === dayId)));
    if (!await saveSplit(split)) {
        withdraw();
        split.days = before;
        renderSplitView();
    }
}

let muscleMapFailed = false;

function renderDayExercises(split, day) {
    const list = document.getElementById('edit-split-exercises-list');
    if (!list) return;
    setText('edit-split-day-title', day ? `${day.name} Egzersiz Akışı` : split ? "Program boş" : "Program yok");

    const addBtn = document.getElementById('btn-add-exercise-to-day');
    if (addBtn) {
        addBtn.classList.toggle('hidden', !day);
        if (day) {
            addBtn.dataset.action = 'openExercisePickerForSplit';
            addBtn.dataset.splitId = split.id;
            addBtn.dataset.dayId = day.id;
        }
    }

    list.innerHTML = '';
    if (splitsError && !split) {
        list.innerHTML = `<div class="st-empty"><p class="mzr-text">Antrenman programları yüklenemedi.</p><button type="button" class="mzr-btn mzr-secondary" data-wk-retry>Yeniden dene</button></div>`;
        list.querySelector('[data-wk-retry]').onclick = () => startWorkoutListeners(currentUid, true);
        return;
    }
    if (!day) {
        list.innerHTML = emptyNote('event_busy', split ? 'Bu programa henüz gün eklenmemiş.' : 'Önce bir program oluştur.');
        return;
    }
    if (exercisesOf(day).length === 0) {
        list.innerHTML = emptyNote('fitness_center', 'Bu güne henüz hareket eklenmedi.');
        return;
    }

    // Kas adları için harita gerekiyor: ilk seferde yüklenir, sonra yeniden çizilir
    if (!window.EXERCISE_MUSCLE_MAPPING && !muscleMapFailed) {
        ensureMuscleMap().then(renderSplitView).catch(() => { muscleMapFailed = true; });
    }

    exercisesOf(day).forEach(ex => {
        const card = document.createElement('div');
        card.className = 'bg-page rounded-2xl p-4 flex items-center gap-3 w-full';
        card.style.boxShadow = 'var(--raised)';
        card.innerHTML = `
                <div class="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0" style="box-shadow: var(--inset);">
                    <span class="material-symbols-rounded text-blue text-[20px]">fitness_center</span>
                </div>
                <div class="flex-1 min-w-0 flex flex-col justify-center">
                    <h4 class="text-[15px] font-bold text-ink mzr-two">${escapeHtml(ex.name)}</h4>
                    <p class="text-xs text-ink-2">${Number(ex.defaultSets || ex.sets) || 3} set</p>
                </div>
                <div class="shrink-0 rounded-full px-3 py-1.5 flex items-center justify-center" style="box-shadow: var(--inset);">
                    <span class="text-[11px] font-bold text-ink-2">${escapeHtml(exerciseRegion(ex.name))}</span>
                </div>`;
        const row = swipeRow(card, {
            onEdit: () => openExercisePicker(split.id, day.id, ex.id),
            onDelete: () => removeExercise(split.id, day.id, ex.id)
        });
        row.classList.add('mb-1');
        list.appendChild(row);
    });
}

async function removeExercise(splitId, dayId, exId) {
    const split = findSplit(splitId);
    const day = daysOf(split).find(d => d.id === dayId);
    if (!day) return;
    const before = day.exercises;
    const at = before.findIndex(e => e.id === exId);
    if (at < 0) return;
    day.exercises = before.filter(e => e.id !== exId);
    renderSplitView();
    const withdraw = offerRestore('Hareket silindi', splitId, restoreExercise(dayId, at, before[at]));
    if (!await saveSplit(split)) {
        withdraw();
        day.exercises = before;
        renderSplitView();
    }
}

function renderOtherSplits() {
    const list = document.getElementById('other-splits-list');
    const section = document.getElementById('other-splits-section');
    if (!list || !section) return;
    const others = splits.filter(s => s.id !== activeSplitId);
    section.classList.toggle('hidden', others.length === 0);
    list.innerHTML = '';

    others.forEach(split => {
        const total = daysOf(split).reduce((n, d) => n + exercisesOf(d).length, 0);
        const card = document.createElement('div');
        card.className = 'rounded-[24px] bg-card p-4 flex flex-col gap-3 relative overflow-hidden shadow-neo';
        card.innerHTML = `
            <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                    <h3 class="text-lg font-bold text-ink mb-0.5 leading-tight">${escapeHtml(split.name)}</h3>
                    <p class="text-[11px] font-medium text-ink-2">${escapeHtml(split.note || "Özel Antrenman Şablonu")}</p>
                </div>
                <div class="flex items-center gap-3 shrink-0">
                    <button type="button" data-do="activate" class="mzr-hit-sm w-8 h-8 flex items-center justify-center rounded-xl bg-page text-blue" style="box-shadow: var(--raised-sm);" aria-label="Aktif yap"><span class="material-symbols-rounded text-[15px]">check_circle</span></button>
                    <button type="button" data-do="edit" class="mzr-hit-sm w-8 h-8 flex items-center justify-center rounded-xl bg-page text-ink-2" style="box-shadow: var(--raised-sm);" aria-label="Düzenle"><span class="material-symbols-rounded text-[15px]">edit</span></button>
                    <button type="button" data-do="delete" class="mzr-hit-sm w-8 h-8 flex items-center justify-center rounded-xl bg-page text-red" style="box-shadow: var(--raised-sm);" aria-label="Sil"><span class="material-symbols-rounded text-[15px]">delete</span></button>
                </div>
            </div>
            <div class="grid grid-cols-2 gap-3 mt-1">
                <div class="rounded-xl py-2 px-3 flex flex-col items-center justify-center gap-0.5" style="box-shadow: var(--inset);">
                    <span class="text-[10px] font-medium text-ink-2">Haftalık</span>
                    <span class="text-[13px] font-bold text-ink">${daysOf(split).length} Gün</span>
                </div>
                <div class="rounded-xl py-2 px-3 flex flex-col items-center justify-center gap-0.5" style="box-shadow: var(--inset);">
                    <span class="text-[10px] font-medium text-ink-2">Egzersiz</span>
                    <span class="text-[13px] font-bold text-ink">${total} Hareket</span>
                </div>
            </div>
            <div data-days class="flex items-center gap-3 overflow-x-auto hide-scrollbar pt-3 pb-1"></div>`;
        card.querySelector('[data-do="activate"]').onclick = () => makeSplitActive(split.id);
        card.querySelector('[data-do="edit"]').onclick = () => window.openEditSplitView(split.id);
        card.querySelector('[data-do="delete"]').onclick = () => deleteSplit(split.id);
        card.querySelector('[data-days]').append(...dayTabs(split, null));
        list.appendChild(card);
    });
}

function setActiveSplitLocal(id) {
    activeSplitId = id;
    activeDayId = null;
    if (id) localStorage.setItem(`miz_activeSplit_${currentUid}`, id);
    else localStorage.removeItem(`miz_activeSplit_${currentUid}`);
}

async function makeSplitActive(splitId) {
    if (!currentUid || !findSplit(splitId)) return;
    const before = activeSplitId;
    setActiveSplitLocal(splitId);
    renderSplitView();
    try {
        await setDoc(doc(db, "users", currentUid), { activeSplitId: splitId }, { merge: true });
    } catch (e) {
        console.error(e);
        setActiveSplitLocal(before);
        renderSplitView();
        alert("Aktif program değiştirilemedi.");
    }
}

function selectActiveDay(dayId) {
    if (!daysOf(findSplit(activeSplitId)).some(d => d.id === dayId)) return;
    activeDayId = dayId;
    localStorage.setItem(`miz_activeDay_${currentUid}`, dayId);
    renderSplitView();
}

function startActiveSession() {
    const day = daysOf(findSplit(activeSplitId)).find(d => d.id === activeDayId);
    if (!currentUid || !day) {
        alert('Önce bir program ve gün seçmelisin.');
        return;
    }
    if (exercisesOf(day).length === 0) {
        alert('Seçili günde hareket yok. Önce aşağıdaki listeden hareket ekle.');
        return;
    }
    openActiveSession(currentUid, activeSplitId, activeDayId, day);
}

// ==========================================
// HAREKET SEÇİCİ
// ==========================================

let picker = null;      // { splitId, dayId, exId (düzenlemede), name, sets, category }

function openExercisePicker(splitId, dayId, exId = null) {
    const day = daysOf(findSplit(splitId)).find(d => d.id === dayId);
    if (!day) return;
    const ex = exId ? exercisesOf(day).find(e => e.id === exId) : null;
    picker = { splitId, dayId, exId: ex ? ex.id : null, name: ex ? ex.name : null, sets: Number(ex?.defaultSets || ex?.sets) || 3, category: 'Tümü' };

    const modal = document.getElementById('modal-exercise-picker');
    modal.querySelector('h2').textContent = ex ? "Hareket Düzenle" : "Hareket Ekle";
    setText('picker-set-count', picker.sets);
    const search = document.getElementById('exercise-picker-search');
    search.value = '';
    let pickerSearchTimer = null;
    search.oninput = () => {
        clearTimeout(pickerSearchTimer);
        pickerSearchTimer = setTimeout(renderPickerList, 130);
    };
    filterPickerCategory('Tümü');
    openSheet(modal);
}

window.adjustPickerSets = (change) => {
    if (!picker) return;
    picker.sets = Math.min(20, Math.max(1, picker.sets + change));
    setText('picker-set-count', picker.sets);
};

window.closeExercisePickerModal = () => closeSheet('modal-exercise-picker');

window.commitSelectedExercise = async () => {
    if (!picker) return;
    if (!picker.name) {
        alert("Lütfen bir hareket seç.");
        return;
    }
    const { splitId, dayId, exId, name, sets } = picker;
    const split = findSplit(splitId);
    const day = daysOf(split).find(d => d.id === dayId);
    if (!day) return;
    const before = exercisesOf(day);
    if (exId) {
        // Hareket değiştiyse eski hareketin geçmiş setleri yenisine karışmasın diye kimlik yenilenir
        day.exercises = before.map(e => e.id !== exId ? e
            : { ...e, id: e.name === name ? e.id : newId('e'), name, sets, defaultSets: sets });
    } else {
        day.exercises = [...before, { id: newId('e'), name, sets, defaultSets: sets }];
    }
    picker = null;
    window.closeExercisePickerModal();
    renderSplitView();
    if (!await saveSplit(split)) {
        day.exercises = before;
        renderSplitView();
    }
};

function filterPickerCategory(cat) {
    if (!picker) return;
    picker.category = cat;
    document.querySelectorAll('#exercise-picker-categories button').forEach(b => {
        b.classList.toggle('is-on', b.dataset.category === cat);
    });
    renderPickerList();
}

function renderPickerList() {
    const list = document.getElementById('exercise-picker-list');
    if (!list || !picker) return;

    if (!window.EXERCISE_MUSCLE_MAPPING) {
        list.innerHTML = '<p class="mzr-note">Hareketler yükleniyor...</p>';
        ensureMuscleMap().then(renderPickerList)
            .catch(() => { list.innerHTML = '<p class="mzr-note">Hareketler yüklenemedi. Bağlantını kontrol edip yeniden dene.</p>'; });
        return;
    }

    const term = foldText(document.getElementById('exercise-picker-search').value);
    const names = exerciseNames().filter(n => exerciseInCategory(n, picker.category) && (!term || foldText(n).includes(term)));
    // Kütüphanede olmayan bir hareket düzenleniyorsa (ör. asistanın eklediği) listede yine görünsün
    if (picker.name && !names.includes(picker.name) && !term && picker.category === 'Tümü') names.unshift(picker.name);

    list.innerHTML = names.length ? '' : '<p class="mzr-note">Sonuç bulunamadı.</p>';
    names.forEach(name => {
        const on = picker.name === name;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `mzr-row mzr-pick ${on ? 'is-on' : ''}`;
        btn.setAttribute('aria-pressed', String(on));
        btn.innerHTML = `
            <span class="mzr-row-label">${escapeHtml(name)}<small>${escapeHtml(exerciseRegion(name))}</small></span>
            <span class="material-symbols-rounded">${on ? 'check_circle' : 'add_circle'}</span>`;
        btn.onclick = () => {
            picker.name = name;
            list.querySelectorAll('.mzr-pick').forEach(b => {
                const sel = b === btn;
                b.classList.toggle('is-on', sel);
                b.setAttribute('aria-pressed', String(sel));
                b.lastElementChild.textContent = sel ? 'check_circle' : 'add_circle';
            });
        };
        list.appendChild(btn);
    });
}

// ==========================================
// PROGRAM VE GÜN EKLEME / DÜZENLEME
// ==========================================

let editingSplitId = null;
let addingDayToSplitId = null;

function openSplitForm(split = null) {
    editingSplitId = split ? split.id : null;
    document.getElementById('new-split-name-input').value = split ? (split.name || '') : '';
    document.getElementById('new-split-note-input').value = split ? (split.note || '') : '';
    document.querySelector('#new-split-content h2').textContent = split ? "Programı Düzenle" : "Yeni Program Oluştur";
    openSheet('modal-new-split');
}
window.openNewSplitModal = () => openSplitForm();
window.openEditSplitView = (splitId) => {
    const split = findSplit(splitId);
    if (split) openSplitForm(split);
};
window.closeNewSplitModal = () => closeSheet('modal-new-split');

const SPLIT_TEMPLATES = {
    ppl: ['PPL Programı', 'İtme, Çekme ve Bacak odaklı'],
    upper_lower: ['Upper / Lower', 'Üst vücut ve Alt vücut odaklı'],
    full_body: ['Full Body', 'Tüm vücut odaklı'],
    split: ['Split Program', 'Bölgesel kas grupları odaklı']
};
window.fillSplitTemplate = (type) => {
    const t = SPLIT_TEMPLATES[type];
    if (!t) return;
    document.getElementById('new-split-name-input').value = t[0];
    document.getElementById('new-split-note-input').value = t[1];
};

window.createNewSplitFromPopup = async () => {
    if (!currentUid || !isSheetOpen('modal-new-split')) return;
    const name = document.getElementById('new-split-name-input').value.trim();
    const note = document.getElementById('new-split-note-input').value.trim();
    if (!name) {
        alert("Lütfen program adını gir.");
        return;
    }
    const existing = editingSplitId ? findSplit(editingSplitId) : null;
    editingSplitId = null;
    window.closeNewSplitModal();
    try {
        if (existing) {
            Object.assign(existing, { name, note });
            renderSplitView();
            await setDoc(splitRef(existing.id), { name, note }, { merge: true });
        } else {
            const split = { id: "split_" + Date.now(), name, note, days: [] };
            splits.push(split);
            if (!findSplit(activeSplitId)) makeSplitActive(split.id);
            renderSplitView();
            await setDoc(splitRef(split.id), split);
        }
    } catch (e) {
        console.error("Program kaydedilemedi:", e);
        alert("Program kaydedilirken bir hata oluştu.");
    }
};

window.openNewDayModal = (splitId) => {
    addingDayToSplitId = splitId;
    document.getElementById('new-day-name-input').value = '';
    openSheet('modal-new-day');
};
window.closeNewDayModal = () => closeSheet('modal-new-day');

window.createNewDayFromPopup = async () => {
    if (!isSheetOpen('modal-new-day')) return;
    const name = document.getElementById('new-day-name-input').value.trim();
    if (!name) {
        alert("Lütfen bir gün adı gir.");
        return;
    }
    const split = findSplit(addingDayToSplitId);
    if (!split) return;
    const before = daysOf(split);
    split.days = [...before, { id: 'day-' + Date.now(), name, exercises: [] }];
    window.closeNewDayModal();
    renderSplitView();
    if (!await saveSplit(split)) {
        split.days = before;
        renderSplitView();
    }
};

async function deleteSplit(splitId) {
    const split = findSplit(splitId);
    if (!split) return;
    if (!await showConfirm("Bu program silinecek.", { title: "Programı sil" })) return;
    try {
        await aiDeleteProgram(splitId);
    } catch (e) {
        console.error(e);
        alert("Program silinemedi.");
    }
}

export async function aiDeleteProgram(splitId) {
    const wasActive = activeSplitId === splitId;
    const setActiveRemote = (id) => setDoc(doc(db, "users", currentUid), { activeSplitId: id || deleteField() }, { merge: true });
    await deleteWithUndo([splitRef(splitId)], {
        label: 'Program silindi',
        onUndo: ([data]) => {
            if (!findSplit(splitId)) splits = [...splits, { id: splitId, ...data }];
            if (wasActive) {
                setActiveSplitLocal(splitId);
                setActiveRemote(splitId).catch(err => console.error("Aktif program yazılamadı:", err));
            }
            renderSplitView();
        }
    });
    splits = splits.filter(s => s.id !== splitId);
    if (activeSplitId === splitId) {
        setActiveSplitLocal(splits[0]?.id || null);
        await setActiveRemote(activeSplitId);
    }
    renderSplitView();
}

// ==========================================
// İLERLEME
// ==========================================

let progressIndex = null;       // summary/exerciseProgressIndex belgesi
let progressFilter = 'Tümü';
let progressSearch = '';

const indexRef = () => doc(db, 'users', currentUid, 'summary', 'exerciseProgressIndex');
const progressName = (ex) => ex.exerciseName || ex.name || 'Bilinmeyen Egzersiz';
// "+%12", "−%8", "%0"
const percentText = (v) => {
    const n = Math.round(Number(v) || 0);
    return `${n > 0 ? '+' : n < 0 ? '−' : ''}%${Math.abs(n)}`;
};
const trendColor = (v) => {
    const n = Math.round(Number(v) || 0);
    return n > 0 ? 'text-green' : n < 0 ? 'text-red' : 'text-ink-2';
};

async function loadProgressIndex() {
    if (!currentUid) return;
    try {
        const snap = await getDoc(indexRef());
        progressIndex = snap.exists() ? snap.data() : {};
        renderProgress();
        // Kategori ve filtreler kas haritasına dayanır
        if (!window.EXERCISE_MUSCLE_MAPPING) ensureMuscleMap().then(renderProgressList).catch(() => {});
    } catch (err) {
        console.error("İlerleme yüklenemedi:", err);
        const list = document.getElementById('progress-list-container');
        if (list && !progressIndex) {
            list.innerHTML = `<div class="st-empty"><p class="mzr-text">İlerleme yüklenemedi.</p><button type="button" class="mzr-btn mzr-secondary" data-prog-retry>Yeniden dene</button></div>`;
            list.querySelector('[data-prog-retry]').onclick = loadProgressIndex;
        }
    }
}
document.addEventListener('viewChanged', (e) => {
    if (e.detail.viewId === 'view-progress') loadProgressIndex();
});

function renderProgress() {
    const idx = progressIndex || {};
    setText('prog-stat-tracked', idx.exercises?.length || 0);
    setText('prog-stat-sessions', idx.totalSessions || 0);
    const vol = document.getElementById('prog-stat-volume');
    if (vol) {
        // Yeni ayda henüz antrenman yoksa kayıtlı "bu ay" aslında geçmiş aydır
        const stale = idx.lastMonthStr && idx.lastMonthStr !== formatLocalDateYMD().slice(0, 7);
        const change = stale ? 0 : idx.volumeChangePercent;
        vol.textContent = percentText(change);
        vol.className = `text-lg font-bold ${trendColor(change)}`;
    }
    renderProgressList();
}

let progressSearchTimer = null;
window.handleProgressSearch = (val) => {
    progressSearch = foldText(val);
    clearTimeout(progressSearchTimer);
    progressSearchTimer = setTimeout(renderProgressList, 130);
};

window.filterProgress = (category, btn) => {
    progressFilter = category;
    markChip(btn);
    renderProgressList();
};

function sparkline(points) {
    if (!Array.isArray(points) || points.length < 2) return '';
    const w = 60, h = 24;
    const min = Math.min(...points);
    const range = Math.max(...points) - min;
    const line = points.map((p, i) => `${(i / (points.length - 1)) * w},${range ? h - ((p - min) / range) * h : h / 2}`).join(' ');
    const up = points[points.length - 1] >= points[0];
    return `<svg width="${w}" height="${h}" viewBox="0 -2 ${w} ${h + 4}" class="overflow-visible" aria-hidden="true">
        <polyline fill="none" style="stroke: var(${up ? '--green' : '--red'})" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${line}" /></svg>`;
}

function renderProgressList() {
    const list = document.getElementById('progress-list-container');
    if (!list || !progressIndex) return;
    const all = progressIndex.exercises || [];
    if (all.length === 0) {
        list.innerHTML = emptyNote('monitoring', 'Henüz veri yok. Antrenman tamamladıkça ilerlemen burada birikir.');
        return;
    }
    const shown = all
        .filter(ex => {
            const name = progressName(ex);
            return (progressFilter === 'Tümü' || exerciseInCategory(name, progressFilter) || ex.category === progressFilter)
                && (!progressSearch || foldText(name).includes(progressSearch));
        })
        .sort((a, b) => (b.lastVolume || 0) - (a.lastVolume || 0));
    if (shown.length === 0) {
        list.innerHTML = emptyNote('search_off', 'Sonuç bulunamadı.');
        return;
    }

    list.innerHTML = '';
    shown.forEach(ex => {
        const name = progressName(ex);
        const change = ex.changePercent ?? ex.volumeChangePercent ?? 0;
        const rounded = Math.round(Number(change) || 0);
        const badge = ex.isNewPR
            ? `<div class="bg-amber-soft text-amber text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1"><span class="material-symbols-rounded text-[12px]">workspace_premium</span>Yeni rekor</div>`
            : `<div class="${trendColor(change)} text-xs font-bold flex items-center"><span class="material-symbols-rounded text-[14px]">${rounded > 0 ? 'trending_up' : rounded < 0 ? 'trending_down' : 'trending_flat'}</span>%${Math.abs(rounded)}</div>`;
        const pr = ex.personalRecord;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'w-full text-left bg-page p-4 rounded-[20px] flex flex-col gap-3';
        card.style.boxShadow = 'var(--raised)';
        card.innerHTML = `
            <span class="flex justify-between items-center w-full">
                <span class="flex items-center gap-2">
                    <span class="bg-track text-ink-2 text-[10px] font-bold px-2 py-0.5 rounded-md">${escapeHtml(exerciseCategory(name, ex.category || 'Diğer'))}</span>
                    <span class="text-[10px] font-medium text-ink-2">${formatDate(ex.lastDate || ex.lastSessionDate, { day: 'numeric', month: 'short' }) || 'Tarih yok'}</span>
                </span>
                ${sparkline(ex.sparkline)}
            </span>
            <span class="flex items-center gap-3 w-full">
                <span class="w-10 h-10 rounded-full flex items-center justify-center text-ink font-bold shrink-0" style="box-shadow: var(--inset);">${escapeHtml(name.charAt(0).toLocaleUpperCase('tr-TR'))}</span>
                <span class="flex-1 min-w-0">
                    <span class="block font-bold text-sm text-ink truncate">${escapeHtml(name)}</span>
                    <span class="flex items-center justify-between mt-1">
                        <span class="flex items-center gap-2">${badge}<span class="text-[10px] font-medium text-ink-2 ml-1">${pr ? `Rekor: ${Number(pr.weight) || 0} kg × ${Number(pr.reps) || 0}` : ''}</span></span>
                        <span class="text-xs font-bold text-ink">${Math.round(ex.lastVolume || 0).toLocaleString('tr-TR')} kg</span>
                    </span>
                </span>
            </span>`;
        card.onclick = () => window.openProgressDetail(ex.exerciseId, name);
        list.appendChild(card);
    });
}

// ---------- İlerleme verisi silme ----------
const selectedProgress = new Set();

function syncDeleteProgressUI() {
    const n = selectedProgress.size;
    setText('delete-progress-count', `${n} seçildi`);
    setText('delete-progress-submit-text', n ? `${n} Egzersizi Sil` : 'Sil');
    document.getElementById('delete-progress-submit').disabled = n === 0;
    const total = progressIndex?.exercises?.length || 0;
    setText('delete-progress-select-all', n > 0 && n === total ? 'Seçimi kaldır' : 'Tümünü seç');
}

function openDeleteProgress() {
    const all = progressIndex?.exercises || [];
    if (all.length === 0) {
        alert('Silinecek ilerleme verisi yok.');
        return;
    }
    selectedProgress.clear();
    document.getElementById('delete-progress-list').innerHTML = all.map(ex => `
        <label class="mzr-row mzr-pick">
            <span class="mzr-row-label">${escapeHtml(progressName(ex))}</span>
            <input type="checkbox" value="${escapeHtml(ex.exerciseId)}">
        </label>`).join('');
    syncDeleteProgressUI();
    openSheet('deleteProgressModal');
}

document.getElementById('delete-progress-list')?.addEventListener('change', (e) => {
    if (e.target.checked) selectedProgress.add(e.target.value);
    else selectedProgress.delete(e.target.value);
    syncDeleteProgressUI();
});

document.getElementById('delete-progress-select-all')?.addEventListener('click', () => {
    const all = progressIndex?.exercises || [];
    const selectAll = selectedProgress.size !== all.length;
    selectedProgress.clear();
    if (selectAll) all.forEach(ex => selectedProgress.add(ex.exerciseId));
    document.querySelectorAll('#delete-progress-list input').forEach(cb => { cb.checked = selectAll; });
    syncDeleteProgressUI();
});

/** Seçilen hareketlerin ilerlemesini dizinle birlikte siler; "Geri al" ikisini de geri getirir */
async function removeProgress(picked) {
    const all = progressIndex.exercises || [];
    const kept = all.filter(ex => !picked.has(ex.exerciseId));
    // Dizinde ay bazlı döküm yok: yalnızca kayıtlı aya ait son hacim düşülür
    const month = progressIndex.lastMonthStr || formatLocalDateYMD().slice(0, 7);
    const removed = all
        .filter(ex => picked.has(ex.exerciseId) && String(ex.lastDate || '').startsWith(month))
        .reduce((n, ex) => n + (ex.lastVolume || 0), 0);
    const thisMonthVolume = Math.max(0, (progressIndex.thisMonthVolume || 0) - removed);
    const last = progressIndex.lastMonthVolume || 0;
    const changes = {
        exercises: kept,
        trackedExerciseCount: kept.length,
        thisMonthVolume,
        volumeChangePercent: last > 0 ? Math.round(((thisMonthVolume - last) / last) * 100) : (thisMonthVolume > 0 ? 100 : 0)
    };
    const index = progressIndex;
    const old = Object.fromEntries(Object.keys(changes).filter(key => index[key] !== undefined).map(key => [key, index[key]]));
    await deleteWithUndo([...picked].map(id => doc(db, 'users', currentUid, 'exerciseProgress', id)), {
        label: 'İlerleme silindi',
        extra: batch => batch.set(indexRef(), changes, { merge: true }),
        undoExtra: batch => batch.set(indexRef(), old, { merge: true }),
        onUndo: () => {
            if (progressIndex) Object.assign(progressIndex, old);
            renderProgress();
        }
    });
    Object.assign(progressIndex, changes);
}

document.getElementById('btn-delete-progress')?.addEventListener('click', openDeleteProgress);
document.getElementById('delete-progress-backdrop')?.addEventListener('click', () => closeSheet('deleteProgressModal'));
document.getElementById('delete-progress-submit')?.addEventListener('click', async () => {
    if (!currentUid || !progressIndex || selectedProgress.size === 0) return;
    if (!await showConfirm('Seçilen hareketlerin bütün ilerleme geçmişi silinecek.', { title: 'İlerlemeyi sil' })) return;
    const btn = document.getElementById('delete-progress-submit');
    btn.disabled = true;
    try {
        await removeProgress(new Set(selectedProgress));
        selectedProgress.clear();
        closeSheet('deleteProgressModal');
        renderProgress();
    } catch (error) {
        console.error("İlerleme silinemedi:", error);
        alert("İlerleme silinirken bir hata oluştu.");
    } finally {
        syncDeleteProgressUI();
    }
});

// ==========================================
// AI ASİSTAN YARDIMCILARI
// ==========================================

// Spor ekranı hiç açılmadıysa programları ve son kayıtları yükler
export async function aiEnsureWorkoutLoaded() {
    if (!auth.currentUser) throw new Error("Oturum açık değil.");
    const uid = auth.currentUser.uid;
    if (unsubSplits && splitsLoaded && currentUid === uid) return;

    const [splitsSnap, logsSnap] = await Promise.all([
        getDocs(collection(db, "users", uid, "splits")),
        getDocs(query(collection(db, "users", uid, "workout_logs"), orderBy("dateStr", "desc"), limit(50)))
    ]);
    currentUid = uid;
    splits = splitsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const saved = localStorage.getItem(`miz_activeSplit_${uid}`);
    activeSplitId = findSplit(saved) ? saved : (splits[0]?.id || null);
    window._miz_last_workout_logs = logsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
}

function aiDay(splitId, dayIdx) {
    if (!auth.currentUser) throw new Error("Oturum açık değil.");
    const split = findSplit(splitId);
    if (!split) throw new Error("Program bulunamadı.");
    const day = dayIdx === undefined ? null : daysOf(split)[dayIdx];
    if (dayIdx !== undefined && !day) throw new Error("Gün bulunamadı.");
    return { split, day };
}

async function aiSaveDays(split, days) {
    await setDoc(splitRef(split.id), { days }, { merge: true });
    const current = findSplit(split.id);
    if (current) current.days = days;
    renderSplitView();
}

function aiFindExercise(day, name) {
    const q = foldText(name);
    const list = exercisesOf(day);
    const found = q && (list.find(e => foldText(e.name) === q) || list.find(e => foldText(e.name).includes(q)));
    if (!found) throw new Error("Hareket bulunamadı.");
    return found;
}

const aiSets = (n) => Math.min(20, Math.max(1, Math.round(Number(n)) || 3));

export async function aiCreateNewProgram(name, template, note) {
    if (!auth.currentUser) throw new Error("Oturum açık değil.");
    const split = {
        id: "split_" + Date.now(),
        name: String(name || '').trim() || 'Yeni Program',
        note: note || "",
        template: template || "Custom",
        days: [],
        createdAt: new Date().toISOString()
    };
    await setDoc(splitRef(split.id), split);
    if (!findSplit(split.id)) splits.push(split);
    if (!findSplit(activeSplitId)) await makeSplitActive(split.id);
    renderSplitView();
    return split.id;
}

// Günleri ve hareketleriyle birlikte tek yazmada kurar: days = [{ name, exercises: [{ name, sets }] }]
export async function aiCreateFullProgram(name, note, days) {
    if (!auth.currentUser) throw new Error("Oturum açık değil.");
    const split = {
        id: "split_" + Date.now(), name: name || 'Yeni Program', note: note || "", template: "Custom",
        days: days.map((d, i) => ({
            id: newId(`day_${i}_`), name: d.name,
            exercises: d.exercises.map((ex, j) => ({ id: newId(`e${i}_${j}_`), name: ex.name, sets: aiSets(ex.sets), defaultSets: aiSets(ex.sets) }))
        })),
        createdAt: new Date().toISOString()
    };
    await setDoc(splitRef(split.id), split);
    if (!findSplit(split.id)) splits.push(split);
    if (!findSplit(activeSplitId)) await makeSplitActive(split.id);
    renderSplitView();
    return split;
}

/** Programın gününü canlı antrenman olarak açar */
export async function aiStartWorkout(splitId, dayId) {
    if (splitId !== activeSplitId) await makeSplitActive(splitId);
    selectActiveDay(dayId);
    startActiveSession();
}

/** Bir hareketin ilerleme geçmişini siler; geçmiş antrenman kayıtlarına dokunmaz */
export async function aiDeleteProgress(find) {
    await aiEnsureWorkoutLoaded();
    const snap = await getDoc(indexRef());
    progressIndex = snap.data() || {};
    const target = find((progressIndex.exercises || []).map(ex => ({ ...ex, name: progressName(ex) })));
    await removeProgress(new Set([target.exerciseId]));
    if (!document.getElementById('view-progress')?.classList.contains('hidden')) renderProgress();
    return target.name;
}
export async function aiRenameProgram(splitId, { name, note, dayIdx, dayName }) {
    const { split, day } = aiDay(splitId, dayIdx);
    const next = { ...(name && { name }), ...(note !== undefined && { note }), ...(day && dayName && { days: daysOf(split).map(d => d === day ? { ...d, name: dayName } : d) }) };
    await setDoc(splitRef(split.id), next, { merge: true });
    Object.assign(findSplit(split.id) || {}, next);
    renderSplitView();
}

export const aiActivateProgram = (splitId) => makeSplitActive(splitId);

export async function aiAddDayToProgram(splitId, dayName) {
    const { split } = aiDay(splitId);
    const day = { id: newId("day_"), name: dayName || `Gün ${daysOf(split).length + 1}`, exercises: [] };
    await aiSaveDays(split, [...daysOf(split), day]);
    return day.name;
}

export async function aiAddExerciseToDay(splitId, dayIdx, exerciseName, sets) {
    const { split, day } = aiDay(splitId, dayIdx);
    const name = String(exerciseName || '').trim();
    if (!name) throw new Error("Hareket adı gerekli.");
    const ex = { id: newId('e'), name, sets: aiSets(sets), defaultSets: aiSets(sets) };
    await aiSaveDays(split, daysOf(split).map(d => d === day ? { ...d, exercises: [...exercisesOf(d), ex] } : d));
}

export async function aiDeleteDay(splitId, dayIdx) {
    const { split, day } = aiDay(splitId, dayIdx);
    if (dayInUse(day.id)) throw new Error("Bu gün şu anda aktif antrenmanda kullanılıyor, silinemez.");
    await aiSaveDays(split, daysOf(split).filter(d => d !== day));
    offerRestore('Gün silindi', splitId, days => insertAt(days, dayIdx, day));
    return day.name;
}

export async function aiRemoveExerciseFromDay(splitId, dayIdx, exerciseName) {
    const { split, day } = aiDay(splitId, dayIdx);
    const ex = aiFindExercise(day, exerciseName);
    const at = exercisesOf(day).indexOf(ex);
    await aiSaveDays(split, daysOf(split).map(d => d === day ? { ...d, exercises: exercisesOf(d).filter(e => e !== ex) } : d));
    offerRestore('Hareket silindi', splitId, restoreExercise(day.id, at, ex));
    return ex.name;
}

export async function aiUpdateExerciseSets(splitId, dayIdx, exerciseName, newSets) {
    const { split, day } = aiDay(splitId, dayIdx);
    const ex = aiFindExercise(day, exerciseName);
    const sets = aiSets(newSets);
    await aiSaveDays(split, daysOf(split).map(d => d === day
        ? { ...d, exercises: exercisesOf(d).map(e => e === ex ? { ...e, sets, defaultSets: sets } : e) } : d));
    return ex.name;
}

export function aiGetSplits() {
    return splits;
}

export function aiGetUserWorkoutContext() {
    const logs = (window._miz_last_workout_logs || []).filter(l => l.status !== 'in_progress');
    const counts = {};
    logs.forEach(log => {
        Object.values(log.exercises || {}).forEach(ex => {
            const name = typeof ex?.name === 'string' ? ex.name.trim() : '';
            if (name) counts[name] = (counts[name] || 0) + 1;
        });
    });
    return {
        existing_programs: splits.map(s => ({ name: s.name, days: daysOf(s).map(d => d.name) })),
        frequent_exercises: Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 20).map(e => e[0]),
        recent_logs_count: logs.length
    };
}
