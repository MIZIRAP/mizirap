// Ödevler ekranı: teslim tarihine göre liste, adımlar ve hatırlatma. Kayıt biçimi task-log.js dosyasındadır.
import "./screens/tasks.js";
import { db } from "./firebase-config.js";
import { collection, doc, onSnapshot, serverTimestamp, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { escapeHtml, formatDate, formatLocalDateYMD, settleSave } from "./utils.js";
import { closeSheet, openSheet } from "./sheet.js";
import { swipeRow, swipeTabs } from "./swipe.js";
import { slideTab } from "./motion.js";
import { deleteWithUndo, offerUndo } from "./undo.js";
import { buildTask, byDue, daysLeft, dueText, leftText, remindersChanged, syncTaskReminders } from "./task-log.js";

const LISTENER = 'tasks_all';
const DONE_SHOWN = 5;
const GROUPS = [['late', 'Geciken'], ['soon', 'Bu Hafta'], ['later', 'Daha Sonra'], ['done', 'Biten']];
const $ = (id) => document.getElementById(id);
let currentUid = null, tasks = [], loaded = false, editId = null, steps = [], allDone = false, bound = false;

const taskRef = (id) => doc(db, 'users', currentUid, 'tasks', id);
const groupOf = (t) => t.done ? 'done' : daysLeft(t) < 0 ? 'late' : daysLeft(t) <= 7 ? 'soon' : 'later';

function render() {
    const main = $('tasks-main');
    if (!main) return;
    if (!loaded) { main.innerHTML = '<p class="mzr-note mzr-center">Yükleniyor...</p>'; return; }
    if (!tasks.length) {
        main.innerHTML = `<section class="mzr-card lib-empty"><span class="mzr-icon text-blue"><span class="material-symbols-rounded">assignment</span></span>
            <p>Ödevini teslim tarihiyle ekle. Bir hafta ve bir gün kala hatırlatırım.</p>
            <button type="button" class="mzr-btn mzr-primary" data-add>İlk ödevini ekle</button></section>`;
        main.querySelector('[data-add]').onclick = () => openForm();
        return;
    }
    main.innerHTML = '';
    for (const [id, title] of GROUPS) {
        const list = tasks.filter(t => groupOf(t) === id).sort(id === 'done' ? (a, b) => (b.doneAt || '').localeCompare(a.doneAt || '') : byDue);
        if (!list.length) continue;
        const cut = id === 'done' && !allDone && list.length > DONE_SHOWN, section = document.createElement('section');
        section.innerHTML = `<h2>${title} <small>${list.length}</small></h2><div class="mzr-group"></div>${cut ? `<button type="button" class="mzr-link">Tümünü göster (${list.length})</button>` : ''}`;
        section.querySelector('.mzr-link')?.addEventListener('click', () => { allDone = true; render(); });
        section.querySelector('.mzr-group').append(...(cut ? list.slice(0, DONE_SHOWN) : list).map(taskRow));
        main.append(section);
    }
}

function taskRow(task) {
    const total = task.steps?.length || 0, done = task.steps?.filter(s => s.done).length || 0, late = !task.done && daysLeft(task) < 0, soon = !task.done && daysLeft(task) <= 1;
    const el = document.createElement('div');
    el.className = `lib-row task-row${task.done ? ' is-done' : ''}`;
    el.innerHTML = `
        <button type="button" class="task-tick" role="checkbox" aria-checked="${Boolean(task.done)}" aria-label="${escapeHtml(task.title)}: ${task.done ? 'bitmedi olarak işaretle' : 'bitti olarak işaretle'}"><span class="material-symbols-rounded" aria-hidden="true">check</span></button>
        <button type="button" class="lib-main">
            <span class="lib-text"><b>${escapeHtml(task.title)}</b><small>${escapeHtml([task.course, task.done ? '' : dueText(task)].filter(Boolean).join(' · ') || dueText(task))}</small>
            <small class="${late ? 'text-red' : soon ? 'text-amber' : 'text-blue'}">${escapeHtml(task.done ? `${formatDate(task.doneAt || task.dueDate, { day: 'numeric', month: 'long' })} tarihinde bitti` : [leftText(task), total ? `${done} / ${total} adım` : ''].filter(Boolean).join(', '))}</small>
            ${total && !task.done ? `<i class="lib-bar"><i style="width:${done / total * 100}%"></i></i>` : ''}</span>
        </button>${task.done ? '' : `<button type="button" class="task-drop" data-focus aria-label="${escapeHtml(task.title)}: odak sayacını aç"><span class="material-symbols-rounded" aria-hidden="true">timer</span></button>`}`;
    el.querySelector('[data-focus]')?.addEventListener('click', () => openFocus(task));
    el.querySelector('.task-tick').onclick = () => toggleDone(task);
    el.querySelector('.lib-main').onclick = () => openForm(task);
    return swipeRow(el, { onEdit: () => openForm(task), onDelete: () => removeTask(task) });
}

async function openFocus(task) {
    history.pushState({ view: 'view-focus' }, '', '?view=view-focus');
    await window.showView('view-focus');
    const { chooseFocus } = await import('./focus.js');
    chooseFocus({ type: 'task', id: task.id, label: task.title, course: task.course || '' });
}
async function setDone(task, done) {
    const batch = writeBatch(db), next = { ...task, done };
    batch.update(taskRef(task.id), { done, doneAt: done ? formatLocalDateYMD() : null, updatedAt: serverTimestamp() });
    syncTaskReminders(batch, currentUid, task.id, next);
    await settleSave(batch.commit());
    remindersChanged();
}
function toggleDone(task) {
    const done = !task.done;
    setDone(task, done).then(() => { if (done) offerUndo('Ödev bitti', () => setDone(task, false).catch(() => alert('Geri alınamadı.'))); })
        .catch(err => { console.error('Ödev işaretlenemedi:', err); alert('Kaydedilemedi.'); render(); });
}
function removeTask(task) {
    const uid = currentUid;
    return deleteWithUndo([taskRef(task.id)], {
        label: 'Ödev silindi', errorText: 'Ödev silinemedi.',
        extra: (batch) => syncTaskReminders(batch, uid, task.id, null),
        undoExtra: (batch) => syncTaskReminders(batch, uid, task.id, task), onUndo: remindersChanged
    }).then(remindersChanged);
}

// ---------- Form ----------
function paintSteps() {
    $('task-steps').innerHTML = steps.map((s, i) => `<div class="task-step${s.done ? ' is-done' : ''}"><button type="button" class="task-tick" role="checkbox" aria-checked="${s.done}" data-tick="${i}" aria-label="${escapeHtml(s.t)}"><span class="material-symbols-rounded" aria-hidden="true">check</span></button><span>${escapeHtml(s.t)}</span><button type="button" class="task-drop" data-drop="${i}" aria-label="${escapeHtml(s.t)} adımını sil"><span class="material-symbols-rounded" aria-hidden="true">close</span></button></div>`).join('');
}
function addStep() {
    const input = $('task-step-new'), t = input.value.trim();
    if (!t) return;
    steps.push({ t, done: false });
    input.value = '';
    paintSteps();
    input.focus();
}
export function openForm(task = null) {
    editId = task?.id || null;
    $('task-modal-title').textContent = task ? 'Ödevi Düzenle' : 'Yeni Ödev';
    $('task-title').value = task?.title || '';
    $('task-course').value = task?.course || '';
    const week = new Date();
    $('task-date').value = task?.dueDate || formatLocalDateYMD(new Date(week.getFullYear(), week.getMonth(), week.getDate() + 7));
    $('task-time').value = task?.dueTime || '';
    $('task-remind').checked = task ? Boolean(task.remind) : true;
    $('task-note').value = task?.note || '';
    $('task-step-new').value = '';
    $('task-courses').innerHTML = [...new Set(tasks.map(t => t.course).filter(Boolean))].map(c => `<option value="${escapeHtml(c)}"></option>`).join('');
    steps = (task?.steps || []).map(s => ({ ...s }));
    paintSteps();
    openSheet('task-modal');
}
async function saveForm() {
    const btn = $('task-save');
    if (btn.disabled || !currentUid) return;
    addStep();                   // yazılıp eklenmemiş adım kaybolmasın
    let data;
    try {
        data = buildTask({ title: $('task-title').value, course: $('task-course').value, dueDate: $('task-date').value, dueTime: $('task-time').value, steps, note: $('task-note').value, remind: $('task-remind').checked });
    } catch (err) { alert(err.message); return; }
    btn.disabled = true;
    try {
        const old = tasks.find(t => t.id === editId), ref = old ? taskRef(old.id) : doc(collection(db, 'users', currentUid, 'tasks')), batch = writeBatch(db);
        const task = { ...data, done: Boolean(old?.done), doneAt: old?.doneAt || null };
        // Bitirilen adım sayısı arttıysa bugün üzerinde çalışılmış demektir (günlük görev)
        const ticked = (l) => (l || []).filter(s => s.done).length, worked = ticked(task.steps) > ticked(old?.steps);
        batch.set(ref, { ...task, ...(worked && { workedAt: formatLocalDateYMD() }), ...(old ? {} : { createdAt: serverTimestamp() }), updatedAt: serverTimestamp() }, { merge: true });
        syncTaskReminders(batch, currentUid, ref.id, task);
        await settleSave(batch.commit());
        closeSheet('task-modal');
        remindersChanged();
    } catch (err) {
        console.error('Ödev kaydedilemedi:', err);
        alert('Ödev kaydedilemedi.');
    } finally {
        btn.disabled = false;
    }
}

function bind() {
    if (bound) return;
    bound = true;
    $('task-add').onclick = () => openForm();
    $('task-save').onclick = saveForm;
    $('task-step-add').onclick = addStep;
    $('task-step-new').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); addStep(); } };
    $('task-steps').onclick = (e) => {
        const tick = e.target.closest('[data-tick]')?.dataset.tick, drop = e.target.closest('[data-drop]')?.dataset.drop;
        if (tick !== undefined) steps[tick].done = !steps[tick].done;
        else if (drop !== undefined) steps.splice(Number(drop), 1);
        else return;
        paintSteps();
    };
    $('task-modal').querySelector('.mzr-scrim').addEventListener('click', () => closeSheet('task-modal'));
    document.addEventListener('viewChanged', (e) => { if (e.detail?.viewId === 'view-tasks') render(); });
    swipeTabs($('view-tasks'), {
        canStep: (dir) => dir === -1,
        content: () => $('tasks-main'),
        onStep: (dir) => {
            if (dir !== -1) return false;
            const seg = $('view-tasks')?.querySelector('.view-tabs');
            slideTab(seg, -1, () => {
                history.replaceState({ view: 'view-reading' }, '', '?view=view-reading');
                return window.showView('view-reading');
            });
            return true;
        }
    });
}
export function openItem(id) {
    if (!loaded) return false;
    const task = tasks.find(t => t.id === id);
    if (task) openForm(task);
}
export function initTasks(uid) {
    currentUid = uid;
    bind();
    render();
    registerFirestoreListener(LISTENER, onSnapshot(collection(db, 'users', uid, 'tasks'), snap => {
        tasks = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(t => t.dueDate);
        loaded = true;
        render();
        document.dispatchEvent(new CustomEvent('mizirap:tasks', { detail: tasks.filter(t => !t.done) }));
    }, err => {
        console.error('Ödevler okunamadı:', err);
        if (!loaded) $('tasks-main').innerHTML = '<p class="mzr-text">Ödevlerin okunamadı. İnternet bağlantını kontrol edip ekranı yeniden aç.</p>';
    }));
}
export function clearTasks() { unregisterFirestoreListener(LISTENER); currentUid = null; tasks = []; loaded = false; allDone = false; editId = null; }
