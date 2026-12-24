import { auth, db } from "./firebase-config.js";
import { formatDate } from "./utils.js";
import { collection, doc, addDoc, setDoc, getDocs, getDoc, query, orderBy, limit, serverTimestamp, onSnapshot, updateDoc, deleteDoc, deleteField, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml } from "./utils.js";
import { registerListener } from "./listenerManager.js";
import { openActiveSession, closeActiveSession, getActiveSessionDayId } from "./activeSession.js";

let currentUid = null;
let splits = [];
let activeSplitId = null;
let activeDayId = null;
let currentWorkoutLog = null;

let callback = null;

let unsubSplits = null;
let splitsLoaded = false;
let unsubLogs = null;

let sessionDraftMovements = []; // [{id, name, duration, imageBase64}]
let editingSessionId = null;

window.showUndoToast = function(message, onUndo, onCommit, durationMs = 5000) {
    const existing = document.getElementById('undo-toast');
    if (existing) {
        if (existing._commitTimer) {
            clearTimeout(existing._commitTimer);
            if (existing._onCommit) existing._onCommit();
        }
        existing.remove();
    }
    
    const toast = document.createElement('div');
    toast.id = 'undo-toast';
    toast.className = 'fixed bottom-24 left-1/2 transform -translate-x-1/2 z-[1000] bg-surface-container-high text-on-surface neo-surface px-5 py-3 rounded-xl flex items-center gap-4 transition-all duration-300 translate-y-10 opacity-0 shadow-lg';
    toast.innerHTML = `
        <span class="font-bold text-[13px] whitespace-nowrap">${escapeHtml(message)}</span>
        <button class="font-bold text-[13px] text-primary active:scale-95 transition-transform tracking-wide uppercase">Geri Al</button>
    `;
    document.body.appendChild(toast);
    
    requestAnimationFrame(() => {
        toast.classList.remove('translate-y-10', 'opacity-0');
    });
    
    let isUndone = false;
    
    const btn = toast.querySelector('button');
    btn.onclick = () => {
        isUndone = true;
        clearTimeout(timer);
        if (onUndo) onUndo();
        closeToast();
    };
    
    const timer = setTimeout(() => {
        if (!isUndone && onCommit) {
            toast._onCommit = null;
            onCommit();
        }
        closeToast();
    }, durationMs);
    
    toast._commitTimer = timer;
    toast._onCommit = onCommit;
    
    function closeToast() {
        toast.classList.add('translate-y-10', 'opacity-0');
        setTimeout(() => toast.remove(), 300);
    }
};

document.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn) return;
    const action = actionBtn.getAttribute('data-action');

    if (action === 'openSplitEdit') openSplitEdit();
    else if (action === 'closeSplitEdit') closeSplitEdit();


    else if (action === 'closeExerciseHistory') closeExerciseHistory();
    else if (action === 'closeSplitSelectionModal') closeSplitSelectionModal();
    // Old split selection branches removed
    else if (action === 'changeExerciseSets') changeExerciseSets(actionBtn.getAttribute('data-split-id'), parseInt(actionBtn.getAttribute('data-day-idx'), 10), parseInt(actionBtn.getAttribute('data-ex-idx'), 10), parseInt(actionBtn.getAttribute('data-delta'), 10));
    else if (action === 'removeExerciseFromSplit') removeExerciseFromSplit(actionBtn.getAttribute('data-split-id'), parseInt(actionBtn.getAttribute('data-day-idx'), 10), parseInt(actionBtn.getAttribute('data-ex-idx'), 10));
    else if (action === 'toggleDayAccordion') toggleDayAccordion(actionBtn.getAttribute('data-accordion-key'), actionBtn);
    else if (action === 'openExercisePickerForSplit') openExercisePickerForSplit(actionBtn.getAttribute('data-split-id'), parseInt(actionBtn.getAttribute('data-day-idx'), 10));
    else if (action === 'removeExerciseFromNewDay') removeExerciseFromNewDay(parseInt(actionBtn.getAttribute('data-day-idx'), 10), parseInt(actionBtn.getAttribute('data-ex-idx'), 10));
    else if (action === 'removeDayFromNewSplit') removeDayFromNewSplit(parseInt(actionBtn.getAttribute('data-day-idx'), 10));
    else if (action === 'openExercisePicker') openExercisePicker(actionBtn.getAttribute('data-day-id'));
    else if (action === 'closeExercisePickerModal') closeExercisePickerModal();
    else if (action === 'filterPickerCategory') filterPickerCategory(actionBtn.getAttribute('data-category'), actionBtn);
    else if (action === 'selectSplit') selectSplit(actionBtn.getAttribute('data-split-id'));
    else if (action === 'openEditSplitView') { e.stopPropagation(); openEditSplitView(actionBtn.getAttribute('data-split-id')); }
    else if (action === 'startActiveSession') startActiveSession();
    else if (action === 'deleteSplit') { e.stopPropagation(); deleteSplit(actionBtn.getAttribute('data-split-id')); }
    else if (action === 'addDayToSplit') { e.stopPropagation(); addDayToExistingSplit(actionBtn.getAttribute('data-split-id')); }
    else if (action === 'removeDayFromSplit') { e.stopPropagation(); removeDayFromSplit(actionBtn.getAttribute('data-split-id'), parseInt(actionBtn.getAttribute('data-day-idx'), 10)); }
    else if (action === 'openSplitModal') openSplitModal();
    else if (action === 'changeExerciseSets') {
        changeExerciseSets(actionBtn.getAttribute('data-split-id'), parseInt(actionBtn.getAttribute('data-day-idx')), parseInt(actionBtn.getAttribute('data-ex-idx')), parseInt(actionBtn.getAttribute('data-delta')));
    }
    else if (action === 'removeExerciseFromSplit') {
        removeExerciseFromSplit(actionBtn.getAttribute('data-split-id'), parseInt(actionBtn.getAttribute('data-day-idx')), parseInt(actionBtn.getAttribute('data-ex-idx')));
    }
    else if (action === 'openExercisePickerForSplit') {
        openExercisePickerForSplit(actionBtn.getAttribute('data-split-id'), parseInt(actionBtn.getAttribute('data-day-idx')));
    }
    else if (action === 'editExerciseForSplit') {
        editExerciseForSplit(actionBtn.getAttribute('data-split-id'), parseInt(actionBtn.getAttribute('data-day-idx')), parseInt(actionBtn.getAttribute('data-ex-idx')));
    }
    else if (action === 'toggleFav') {
        toggleFavorite(e, actionBtn);
    }
    else if (action === 'removeExerciseFromNewDay') {
        removeExerciseFromNewDay(parseInt(actionBtn.getAttribute('data-day-idx')), parseInt(actionBtn.getAttribute('data-ex-idx')));
    }
    else if (action === 'removeDayFromNewSplit') {
        removeDayFromNewSplit(parseInt(actionBtn.getAttribute('data-day-idx')));
    }
});


export function initWorkout(uid, onChangeCallback) {
    if(!uid) return;
    currentUid = uid;
    if (typeof loadCustomExercises === 'function') {
        loadCustomExercises();
    }
    initFavoritesUI();
    localStorage.setItem('uid', uid);
    callback = onChangeCallback;

    const splitsRef = collection(db, "users", uid, "splits");
    unsubSplits = registerListener(onSnapshot(splitsRef, (snap) => {
        splits = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        splitsLoaded = true;

        const savedSplit = localStorage.getItem(`miz_activeSplit_${uid}`);
        if(savedSplit && splits.find(s => s.id === savedSplit)) {
            activeSplitId = savedSplit;
        } else if(splits.length > 0) {
            activeSplitId = splits[0].id;
        } else {
            activeSplitId = null;
        }

        renderSplitView();

        if(callback) {
            const activeSplit = splits.find(s => s.id === activeSplitId);
            const activeSplitName = activeSplit ? activeSplit.name : "Yapılmadı";
            // We use the last known mappedLogs or empty array
            callback(window._miz_last_workout_logs || [], activeSplitName);
        }
    }));

    const logsRef = query(collection(db, "users", uid, "workout_logs"), orderBy("dateStr", "desc"), limit(50));
    unsubLogs = registerListener(onSnapshot(logsRef, (snap) => {
        const allLogs = snap.docs.map(d => ({ id: d.id, ...d.data() }));

        const mappedLogs = allLogs.map(log => {
            const dateObj = new Date(log.dateStr);
            return {
                ...log,
                createdAt: log.createdAt || { toDate: () => dateObj }
            };
        });

        window._miz_last_workout_logs = mappedLogs;

        if(callback) {
            const activeSplit = splits.find(s => s.id === activeSplitId);
            const activeSplitName = activeSplit ? activeSplit.name : "Yapılmadı";
            callback(mappedLogs, activeSplitName);
        }
    }));


    // core-image-input: reserved for future core image upload UI

    setupEventListeners();
}

export function clearWorkout() {
    if(unsubSplits) unsubSplits();
    if(unsubLogs) unsubLogs();
    unsubSplits = null;
    unsubLogs = null;
    splitsLoaded = false;
    currentUid = null;
    splits = [];
    activeSplitId = null;
    activeDayId = null;
    closeActiveSession();
}

function setupEventListeners() {
    // Old new-split bindings removed

    const saveWorkoutBtn = document.getElementById("workout-save-btn");
    if (saveWorkoutBtn) saveWorkoutBtn.onclick = saveWorkoutSession;
}

export function renderSplitView() {
    const titleEls = document.querySelectorAll('.sync-split-title');
    const descEls = document.querySelectorAll('.sync-split-desc');
    const dotsContainers = document.querySelectorAll('.sync-split-indicator');
    const dashNameEl = document.getElementById('stat-workout-split');

    const editTitleEl = document.getElementById('edit-split-title');
    const editDescEl = document.getElementById('edit-split-desc');
    const editDaysCountEl = document.getElementById('edit-split-days-count');
    const editExCountEl = document.getElementById('edit-split-exercises-count');
    const editTabsContainer = document.getElementById('edit-split-days-tabs');

    if (!activeSplitId || splits.length === 0) {
        titleEls.forEach(el => el.innerText = "Split Bulunamadı");
        descEls.forEach(el => el.innerText = "Henüz bir program oluşturmadınız.");
        dotsContainers.forEach(el => el.innerHTML = "");
        if(dashNameEl) dashNameEl.innerText = "Yapılmadı";
        
        if(editTitleEl) editTitleEl.innerText = "Program Yok";
        if(editDescEl) editDescEl.innerText = "-";
        if(editDaysCountEl) editDaysCountEl.innerText = "0 Gün";
        if(editExCountEl) editExCountEl.innerText = "0 Hareket";
        if(editTabsContainer) editTabsContainer.innerHTML = "";
        
        return;
    }

    const activeSplit = splits.find(s => s.id === activeSplitId);
    if (!activeSplit) return;

    if(dashNameEl) dashNameEl.innerText = activeSplit.name;

    // Restore saved active day or default to first
    if(!activeDayId || !activeSplit.days.find(d => d.id === activeDayId)) {
        const savedDay = localStorage.getItem(`miz_activeDay_${currentUid}`);
        if(savedDay && activeSplit.days.find(d => d.id === savedDay)) {
            activeDayId = savedDay;
        } else {
            activeDayId = activeSplit.days.length > 0 ? activeSplit.days[0].id : null;
        }
    }

    const currentDay = activeSplit.days.find(d => d.id === activeDayId) || (activeSplit.days.length > 0 ? activeSplit.days[0] : null);
    if(currentDay) {
        titleEls.forEach(el => el.innerText = "Bugün: " + currentDay.name);
        descEls.forEach(el => el.innerText = (currentDay.exercises ? currentDay.exercises.length : 0) + " Hareket içeren antrenman");
    }

    if(activeSplit.days) {
        dotsContainers.forEach(container => {
            container.innerHTML = '';
            activeSplit.days.forEach((day, idx) => {
                const isActive = day.id === activeDayId;
                const bar = document.createElement('button');
                const shadowStyle = isActive
                    ? 'box-shadow: 2px 2px 5px #D1D9E6, -2px -2px 5px #FFFFFF;'
                    : 'box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px #FFFFFF;';
                const bgClass = isActive ? 'bg-gradient-to-r from-neon-purple to-neon-blue' : 'bg-[#E2E8F0]';
                bar.className = `h-2 rounded-full transition-all duration-300 cursor-pointer ${bgClass} ${isActive ? 'w-10' : 'w-6 opacity-80 hover:opacity-100'}`;
                bar.style = shadowStyle;
                bar.title = day.name;
                bar.onclick = () => selectActiveDay(day.id);
                container.appendChild(bar);
            });
        });
    }

    // --- Edit Split Card Updating ---
    if(editTitleEl) editTitleEl.innerText = activeSplit.name;
    if(editDescEl) editDescEl.innerText = activeSplit.note || "Özel Antrenman Şablonu";
    
    const activeSplitEditBtn = document.getElementById('active-split-edit-btn');
    if (activeSplitEditBtn) {
        activeSplitEditBtn.onclick = () => {
            if (window.openEditSplitView) window.openEditSplitView(activeSplit.id);
        };
    }
    
    if(editDaysCountEl && activeSplit.days) {
        editDaysCountEl.innerText = activeSplit.days.length + " Gün";
        let totalEx = 0;
        activeSplit.days.forEach(d => totalEx += (d.exercises ? d.exercises.length : 0));
        if(editExCountEl) editExCountEl.innerText = totalEx + " Hareket";
        
        if (editTabsContainer) {
            editTabsContainer.innerHTML = '';
            
            const sortableDiv = document.createElement('div');
            sortableDiv.className = "flex items-center gap-3 shrink-0";
            
            activeSplit.days.forEach((day, idx) => {
                const isActive = day.id === activeDayId;
                const btn = document.createElement('button');
                btn.dataset.dayId = day.id;
                
                if (isActive) {
                    btn.className = "px-5 py-2.5 rounded-full bg-gradient-to-r from-neon-purple to-neon-blue text-white font-bold text-[13px] shadow-md whitespace-nowrap active:scale-95 transition-transform flex items-center gap-1.5";
                    btn.innerHTML = `<span class="material-symbols-rounded text-[16px]">local_fire_department</span> ${escapeHtml(day.name)}`;
                } else {
                    btn.className = "px-5 py-2.5 rounded-full bg-[#F0F2F8] text-[#64748B] font-bold text-[13px] whitespace-nowrap active:scale-95 transition-transform";
                    btn.style.boxShadow = "4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255,255,255,0.7)";
                    btn.innerText = day.name;
                }
                
                btn.onclick = () => selectActiveDay(day.id);
                sortableDiv.appendChild(btn);
            });
            editTabsContainer.appendChild(sortableDiv);
            
            // Add '+' button
            const addBtn = document.createElement('button');
            addBtn.className = "w-10 h-10 rounded-full bg-[#F0F2F8] text-[#64748B] flex items-center justify-center shrink-0 active:scale-95 transition-transform ml-1";
            addBtn.style.boxShadow = "4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255,255,255,0.7)";
            addBtn.innerHTML = `<span class="material-symbols-rounded text-[18px]">add</span>`;
            addBtn.onclick = () => {
                if (window.openNewDayModal) window.openNewDayModal(activeSplit.id);
            };
            editTabsContainer.appendChild(addBtn);
            
            if (window.activeSplitSortable) {
                window.activeSplitSortable.destroy();
            }
            
            let activeDragMoveHandler = null;
            
            if (typeof Sortable !== 'undefined') {
            window.activeSplitSortable = Sortable.create(sortableDiv, {
                animation: 150,
                delay: 200,
                delayOnTouchOnly: true,
                onStart: function(evt) {
                    const rect = sortableDiv.getBoundingClientRect();
                    const margin = 50;
                    
                    let minimalTrash = document.getElementById('drag-minimal-trash');
                    if (!minimalTrash) {
                        minimalTrash = document.createElement('div');
                        minimalTrash.id = 'drag-minimal-trash';
                        minimalTrash.className = 'fixed pointer-events-none z-[9999] opacity-0 transition-opacity duration-150 flex items-center justify-center bg-white rounded-full w-10 h-10 shadow-lg';
                        minimalTrash.innerHTML = '<span class="material-symbols-rounded text-[#EF4444] text-xl">delete</span>';
                        minimalTrash.style.transform = 'translate(-50%, -50%)';
                        document.body.appendChild(minimalTrash);
                    }
                    
                    activeDragMoveHandler = function(e) {
                        if (e.type === 'dragover') e.preventDefault();
                        
                        const touch = e.changedTouches ? e.changedTouches[0] : e;
                        const x = touch.clientX || (e.clientX || 0);
                        const y = touch.clientY || (e.clientY || 0);
                        
                        const isOutside = (
                            x < rect.left - margin || 
                            x > rect.right + margin || 
                            y < rect.top - margin || 
                            y > rect.bottom + margin
                        );
                        
                        if (isOutside) {
                            minimalTrash.style.left = x + 'px';
                            minimalTrash.style.top = (y + 50) + 'px';
                            minimalTrash.style.opacity = '1';
                        } else {
                            minimalTrash.style.opacity = '0';
                        }
                    };
                    document.addEventListener('dragover', activeDragMoveHandler);
                    document.addEventListener('touchmove', activeDragMoveHandler);
                },
                onEnd: async function (evt) {
                    if (activeDragMoveHandler) {
                        document.removeEventListener('dragover', activeDragMoveHandler);
                        document.removeEventListener('touchmove', activeDragMoveHandler);
                        activeDragMoveHandler = null;
                    }
                    const minimalTrash = document.getElementById('drag-minimal-trash');
                    if (minimalTrash) minimalTrash.style.opacity = '0';
                    
                    
                    const touch = evt.originalEvent.changedTouches ? evt.originalEvent.changedTouches[0] : evt.originalEvent;
                    const x = touch.clientX;
                    const y = touch.clientY;
                    
                    const rect = sortableDiv.getBoundingClientRect();
                    const margin = 50;
                    
                    const isOutside = (
                        x < rect.left - margin || 
                        x > rect.right + margin || 
                        y < rect.top - margin || 
                        y > rect.bottom + margin
                    );
                    
                    if (isOutside) {
                        const dayId = evt.item.dataset.dayId;
                        
                        const inProgressLog = (window._miz_last_workout_logs || []).find(l => l.status === 'in_progress');
                        const currentActiveDayId = inProgressLog ? inProgressLog.dayId : getActiveSessionDayId();
                        
                        if (dayId === currentActiveDayId) {
                            alert("Bu gün şu anda aktif antrenmanda kullanılıyor, önce antrenmanı sonlandırmalısınız.");
                            if (window.renderSplitView) window.renderSplitView();
                            return;
                        }
                        
                        evt.item.remove();
                        const backupDays = [...activeSplit.days];
                        activeSplit.days = activeSplit.days.filter(d => d.id !== dayId);
                        
                        if (window.renderSplitView) window.renderSplitView();
                        if (window.renderMySplitsView) window.renderMySplitsView();
                        
                        window.showUndoToast("Gün silindi", () => {
                            activeSplit.days = backupDays;
                            if (window.renderSplitView) window.renderSplitView();
                            if (window.renderMySplitsView) window.renderMySplitsView();
                        }, async () => {
                            try {
                                await setDoc(doc(db, "users", currentUid, "splits", activeSplit.id), activeSplit, { merge: true });
                            } catch (e) {
                                console.error('Delete error', e);
                            }
                        });
                        return;
                    }

                    const newOrderIds = Array.from(sortableDiv.children)
                        .filter(child => child.dataset.dayId)
                        .map(child => child.dataset.dayId);
                        
                    const newDaysArray = [];
                    newOrderIds.forEach(id => {
                        const day = activeSplit.days.find(d => d.id === id);
                        if (day) newDaysArray.push(day);
                    });
                    
                    if (newDaysArray.length === activeSplit.days.length) {
                        activeSplit.days = newDaysArray;
                        try {
                            await setDoc(doc(db, "users", currentUid, "splits", activeSplit.id), activeSplit, { merge: true });
                            if (window.renderSplitView) window.renderSplitView();
                        } catch (e) {
                            console.error('Drag drop save error', e);
                        }
                    }
                }
            });
            }
        }

        // Render Exercises List for Active Day
        const exListContainer = document.getElementById('edit-split-exercises-list');
        const dayTitleEl = document.getElementById('edit-split-day-title');
        const addExBtn = document.getElementById('btn-add-exercise-to-day');
        
        if (exListContainer) {
            const currentDayObj = (activeSplit.days && activeSplit.days.length > 0) ? (activeSplit.days.find(d => d.id === activeDayId) || activeSplit.days[0]) : null;
            if (currentDayObj) {
                if (dayTitleEl) dayTitleEl.innerText = currentDayObj.name + " Egzersiz Akışı";
                
                if (addExBtn) {
                    addExBtn.classList.remove('hidden');
                    const dayIdx = activeSplit.days.findIndex(d => d.id === currentDayObj.id);
                    addExBtn.setAttribute('data-action', 'openExercisePickerForSplit');
                    addExBtn.setAttribute('data-split-id', activeSplit.id);
                    addExBtn.setAttribute('data-day-idx', dayIdx);
                }
                
                exListContainer.innerHTML = '';
                if (currentDayObj.exercises && currentDayObj.exercises.length > 0) {
                    currentDayObj.exercises.forEach((ex, exIdx) => {
                        let targetBadge = 'Tüm Vücut';
                        const mapObj = window.EXERCISE_MUSCLE_MAPPING ? window.EXERCISE_MUSCLE_MAPPING[ex.name] : null;
                        if (mapObj && mapObj.primary && mapObj.primary.length > 0) {
                            const raw = mapObj.primary[0];
                            const mapTr = {
                                'chest': 'Göğüs', 'upper-back': 'Sırt', 'deltoids': 'Omuz', 'triceps': 'Triceps', 'biceps': 'Biceps',
                                'glutes': 'Kalça', 'quadriceps': 'Ön Bacak', 'hamstrings': 'Arka Bacak', 'calves': 'Kalf', 'core': 'Karın',
                                'forearms': 'Ön Kol', 'traps': 'Trapez'
                            };
                            targetBadge = mapTr[raw] || raw;
                        }
                        
                        const wrapper = document.createElement('div');
                        wrapper.className = "relative mb-1 w-full mx-auto";
                        wrapper.style.borderRadius = "24px";
                        
                        // Actions Container (Edit and Delete)
                        const actionsDiv = document.createElement('div');
                        actionsDiv.className = "absolute top-0 right-0 h-full flex items-center justify-end z-0";
                        actionsDiv.style.width = "100px";
                        
                        const editBtn = document.createElement('button');
                        editBtn.className = "h-full w-[50px] flex items-center justify-center";
                        editBtn.style.backgroundColor = "#712AE2";
                        editBtn.style.borderRadius = "24px 0 0 24px";
                        editBtn.innerHTML = `<span class="material-symbols-rounded text-white text-[20px]">edit</span>`;
                        // Edit is inactive for now
                        
                        const delBtn = document.createElement('button');
                        delBtn.className = "h-full w-[50px] flex items-center justify-center";
                        delBtn.style.backgroundColor = "#BA1A1A";
                        delBtn.style.borderRadius = "0 24px 24px 0";
                        delBtn.innerHTML = `<span class="material-symbols-rounded text-white text-[20px]">delete</span>`;
                        
                        delBtn.onclick = () => {
                            if(confirm('Bu hareketi silmek istediğinize emin misiniz?')) {
                                currentDayObj.exercises.splice(exIdx, 1);
                                if (typeof persistSplitEdit === 'function') persistSplitEdit(activeSplit);
                                renderSplitView();
                            }
                        };
                        
                        actionsDiv.appendChild(editBtn);
                        actionsDiv.appendChild(delBtn);

                        const exDiv = document.createElement('div');
                        exDiv.className = "bg-[#F0F2F8] rounded-[24px] p-4 flex items-center gap-3 relative z-10 w-full";
                        exDiv.style.boxShadow = "4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255, 255, 255, 0.7)";
                        
                        exDiv.innerHTML = `
                            <div class="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 bg-[#E2E8F0]" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px #FFFFFF;">
                                <span class="material-symbols-rounded text-neon-blue text-[20px]">fitness_center</span>
                            </div>
                            <div class="flex-1 min-w-0 flex flex-col justify-center">
                                <h4 class="text-[15px] font-bold text-[#1E293B] truncate">${escapeHtml(ex.name)}</h4>
                            </div>
                            <div class="shrink-0 bg-[#F0F2F8] rounded-full px-3 py-1.5 flex items-center justify-center" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px rgba(255,255,255,0.7);">
                                <span class="text-[11px] font-bold text-[#64748B]">${targetBadge}</span>
                            </div>
                        `;
                        
                        // Swipe logic
                        let startX = 0;
                        let currentX = 0;
                        let isDragging = false;
                        
                        exDiv.addEventListener('touchstart', (e) => {
                            startX = e.touches[0].clientX;
                            currentX = startX;
                            isDragging = true;
                            exDiv.style.transition = 'none';
                        }, {passive: true});
                        
                        exDiv.addEventListener('touchmove', (e) => {
                            if (!isDragging) return;
                            currentX = e.touches[0].clientX;
                            let diff = currentX - startX;
                            if (diff > 0) diff = 0;
                            if (diff < -100) diff = -100;
                            exDiv.style.transform = `translateX(${diff}px)`;
                        }, {passive: true});
                        
                        exDiv.addEventListener('touchend', (e) => {
                            isDragging = false;
                            exDiv.style.transition = 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)';
                            let diff = currentX - startX;
                            if (diff < -50) {
                                exDiv.style.transform = `translateX(-100px)`;
                                setTimeout(() => {
                                    document.addEventListener('touchstart', function closeSwipe(evt) {
                                        if (!wrapper.contains(evt.target)) {
                                            exDiv.style.transform = `translateX(0px)`;
                                            document.removeEventListener('touchstart', closeSwipe);
                                        }
                                    }, {passive: true});
                                }, 100);
                            } else {
                                exDiv.style.transform = `translateX(0px)`;
                            }
                        });
                        
                        wrapper.appendChild(actionsDiv);
                        wrapper.appendChild(exDiv);
                        exListContainer.appendChild(wrapper);
                    });
                } else {
                    exListContainer.innerHTML = `
                        <div class="flex flex-col items-center justify-center py-6 text-center">
                            <span class="material-symbols-rounded text-4xl text-[#64748B] opacity-50 mb-2">fitness_center</span>
                            <p class="text-sm text-[#64748B]">Bu güne henüz hareket eklenmedi.</p>
                        </div>
                    `;
                }
            } else {
                if (dayTitleEl) dayTitleEl.innerText = "Program Boş";
                if (addExBtn) addExBtn.classList.add('hidden');
                exListContainer.innerHTML = `
                    <div class="flex flex-col items-center justify-center py-6 text-center">
                        <span class="material-symbols-rounded text-4xl text-[#64748B] opacity-50 mb-2">event_busy</span>
                        <p class="text-sm text-[#64748B]">Bu programa henüz gün eklenmemiş.</p>
                    </div>
                `;
            }
        }
        
        // --- Render Other Splits ---
        const otherSplitsList = document.getElementById('other-splits-list');
        const otherSplitsSection = document.getElementById('other-splits-section');
        
        if (otherSplitsList && otherSplitsSection) {
            const inactiveSplits = splits.filter(s => s.id !== activeSplitId);
            if (inactiveSplits.length === 0) {
                otherSplitsSection.classList.add('hidden');
            } else {
                otherSplitsSection.classList.remove('hidden');
                otherSplitsList.innerHTML = '';
                
                inactiveSplits.forEach(split => {
                    let totalEx = 0;
                    if(split.days) {
                        split.days.forEach(d => totalEx += (d.exercises ? d.exercises.length : 0));
                    }
                    const daysCount = split.days ? split.days.length : 0;
                    
                    const cardHtml = `
                    <div class="neon-card rounded-[24px]">
                        <div class="neon-card-inner bg-[#F0F2F8] p-4 flex flex-col gap-3 relative overflow-hidden" style="border-radius: 22px; box-shadow: 6px 6px 12px #D1D9E6, -6px -6px 12px rgba(255, 255, 255, 0.7);">
                            
                            <!-- Top Header (Badge & Actions) -->
                            <div class="flex items-center justify-between">
                                <!-- Status Icon -->
                                <div class="w-8 h-8 flex items-center justify-center rounded-xl bg-[#F0F2F8] text-[#94A3B8]" style="box-shadow: 3px 3px 6px #D1D9E6, -3px -3px 6px rgba(255, 255, 255, 0.7);" title="Pasif Program">
                                    <span class="material-symbols-rounded text-[16px]">radio_button_unchecked</span>
                                </div>
                                <!-- Actions -->
                                <div class="flex items-center gap-2">
                                    <button onclick="if(window.makeSplitActive) window.makeSplitActive('${escapeHtml(split.id)}')" class="w-8 h-8 flex items-center justify-center rounded-xl bg-[#F0F2F8] active:scale-95 transition-transform text-[#712AE2] hover:text-[#5B21B6]" style="box-shadow: 3px 3px 6px #D1D9E6, -3px -3px 6px rgba(255, 255, 255, 0.7);" title="Aktif Yap">
                                        <span class="material-symbols-rounded text-[15px]">check_circle</span>
                                    </button>
                                    <button onclick="if(window.openEditSplitView) window.openEditSplitView('${escapeHtml(split.id)}')" class="w-8 h-8 flex items-center justify-center rounded-xl bg-[#F0F2F8] active:scale-95 transition-transform text-[#64748B] hover:text-[#1E293B]" style="box-shadow: 3px 3px 6px #D1D9E6, -3px -3px 6px rgba(255, 255, 255, 0.7);" title="Düzenle">
                                        <span class="material-symbols-rounded text-[15px]">edit</span>
                                    </button>
                                    <button onclick="if(window.deleteSplit) window.deleteSplit('${escapeHtml(split.id)}')" class="w-8 h-8 flex items-center justify-center rounded-xl bg-[#F0F2F8] active:scale-95 transition-transform text-red-500 hover:text-red-600" style="box-shadow: 3px 3px 6px #D1D9E6, -3px -3px 6px rgba(255, 255, 255, 0.7);" title="Sil">
                                        <span class="material-symbols-rounded text-[15px]">delete</span>
                                    </button>
                                </div>
                            </div>

                            <!-- Title & Subtitle -->
                            <div>
                                <h3 class="text-lg font-bold text-[#1E293B] mb-0.5 leading-tight">${escapeHtml(split.name)}</h3>
                                <p class="text-[11px] font-medium text-[#64748B]">${escapeHtml(split.note || "Özel Antrenman Şablonu")}</p>
                            </div>

                            <!-- Stats (Days & Exercises) -->
                            <div class="grid grid-cols-2 gap-3 mt-1">
                                <div class="bg-[#F0F2F8] rounded-xl py-2 px-3 flex flex-col items-center justify-center gap-0.5" style="box-shadow: inset 3px 3px 6px #D1D9E6, inset -3px -3px 6px rgba(255, 255, 255, 0.7);">
                                    <span class="text-[10px] font-medium text-[#64748B]">Haftalık</span>
                                    <span class="text-[13px] font-bold text-[#1E293B]">${daysCount} Gün</span>
                                </div>
                                <div class="bg-[#F0F2F8] rounded-xl py-2 px-3 flex flex-col items-center justify-center gap-0.5" style="box-shadow: inset 3px 3px 6px #D1D9E6, inset -3px -3px 6px rgba(255, 255, 255, 0.7);">
                                    <span class="text-[10px] font-medium text-[#64748B]">Egzersiz</span>
                                    <span class="text-[13px] font-bold text-[#1E293B]">${totalEx} Hareket</span>
                                </div>
                            </div>
                            
                            <!-- Days Tabs -->
                            <div class="flex items-center gap-3 overflow-x-auto hide-scrollbar pt-3 pb-1">
                                <div class="flex items-center gap-3 shrink-0 sortable-other-days-container" data-split-id="${escapeHtml(split.id)}">
                                    ${
                                        (split.days && split.days.length > 0)
                                            ? split.days.map(day => `
                                                <button data-day-id="${escapeHtml(day.id)}" class="px-5 py-2.5 rounded-full bg-[#F0F2F8] text-[#64748B] font-bold text-[13px] whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255,255,255,0.7)">
                                                    ${escapeHtml(day.name)}
                                                </button>
                                            `).join('')
                                            : ''
                                    }
                                </div>
                                <button onclick="if(window.openNewDayModal) window.openNewDayModal('${escapeHtml(split.id)}')" class="w-10 h-10 rounded-full bg-[#F0F2F8] text-[#64748B] flex items-center justify-center shrink-0 active:scale-95 transition-transform ml-1" style="box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255,255,255,0.7)">
                                    <span class="material-symbols-rounded text-[18px]">add</span>
                                </button>
                            </div>
                        </div>
                    </div>
                    `;
                    otherSplitsList.insertAdjacentHTML('beforeend', cardHtml);
                });
                
                document.querySelectorAll('.sortable-other-days-container').forEach(container => {
                    if (typeof Sortable === 'undefined') return;
                    let otherDragMoveHandler = null;
                    
                    Sortable.create(container, {
                        animation: 150,
                        delay: 200,
                        delayOnTouchOnly: true,
                        onStart: function(evt) {
                            const rect = container.getBoundingClientRect();
                            const margin = 50;
                            
                            let minimalTrash = document.getElementById('drag-minimal-trash');
                            if (!minimalTrash) {
                                minimalTrash = document.createElement('div');
                                minimalTrash.id = 'drag-minimal-trash';
                                minimalTrash.className = 'fixed pointer-events-none z-[9999] opacity-0 transition-opacity duration-150 flex items-center justify-center bg-white rounded-full w-10 h-10 shadow-lg';
                                minimalTrash.innerHTML = '<span class="material-symbols-rounded text-[#EF4444] text-xl">delete</span>';
                                minimalTrash.style.transform = 'translate(-50%, -50%)';
                                document.body.appendChild(minimalTrash);
                            }
                            
                            otherDragMoveHandler = function(e) {
                                if (e.type === 'dragover') e.preventDefault();
                                
                                const touch = e.changedTouches ? e.changedTouches[0] : e;
                                const x = touch.clientX || (e.clientX || 0);
                                const y = touch.clientY || (e.clientY || 0);
                                
                                const isOutside = (
                                    x < rect.left - margin || 
                                    x > rect.right + margin || 
                                    y < rect.top - margin || 
                                    y > rect.bottom + margin
                                );
                                
                                if (isOutside) {
                                    minimalTrash.style.left = x + 'px';
                                    minimalTrash.style.top = (y + 50) + 'px';
                                    minimalTrash.style.opacity = '1';
                                } else {
                                    minimalTrash.style.opacity = '0';
                                }
                            };
                            document.addEventListener('dragover', otherDragMoveHandler);
                            document.addEventListener('touchmove', otherDragMoveHandler);
                        },
                        onEnd: async function (evt) {
                            if (otherDragMoveHandler) {
                                document.removeEventListener('dragover', otherDragMoveHandler);
                                document.removeEventListener('touchmove', otherDragMoveHandler);
                                otherDragMoveHandler = null;
                            }
                            const minimalTrash = document.getElementById('drag-minimal-trash');
                            if (minimalTrash) minimalTrash.style.opacity = '0';
                            
                            const splitId = container.dataset.splitId;
                            const split = splits.find(s => s.id === splitId);
                            if (!split) return;
                            
                            const touch = evt.originalEvent.changedTouches ? evt.originalEvent.changedTouches[0] : evt.originalEvent;
                            const x = touch.clientX;
                            const y = touch.clientY;
                            
                            const rect = container.getBoundingClientRect();
                            const margin = 50;
                            
                            const isOutside = (
                                x < rect.left - margin || 
                                x > rect.right + margin || 
                                y < rect.top - margin || 
                                y > rect.bottom + margin
                            );
                            
                            if (isOutside) {
                                const dayId = evt.item.dataset.dayId;
                                
                                const inProgressLog = (window._miz_last_workout_logs || []).find(l => l.status === 'in_progress');
                                const currentActiveDayId = inProgressLog ? inProgressLog.dayId : getActiveSessionDayId();
                                
                                if (dayId === currentActiveDayId) {
                                    alert("Bu gün şu anda aktif antrenmanda kullanılıyor, önce antrenmanı sonlandırmalısınız.");
                                    if (window.renderMySplitsView) window.renderMySplitsView();
                                    return;
                                }
                                
                                evt.item.remove();
                                const backupDays = [...split.days];
                                split.days = split.days.filter(d => d.id !== dayId);
                                
                                if (window.renderMySplitsView) window.renderMySplitsView();
                                if (split.id === activeSplitId && window.renderSplitView) window.renderSplitView();
                                
                                window.showUndoToast("Gün silindi", () => {
                                    split.days = backupDays;
                                    if (window.renderMySplitsView) window.renderMySplitsView();
                                    if (split.id === activeSplitId && window.renderSplitView) window.renderSplitView();
                                }, async () => {
                                    try {
                                        await setDoc(doc(db, "users", currentUid, "splits", split.id), split, { merge: true });
                                    } catch (e) {
                                        console.error('Delete error', e);
                                    }
                                });
                                return;
                            }
                            
                            const newOrderIds = Array.from(container.children)
                                .filter(child => child.dataset.dayId)
                                .map(child => child.dataset.dayId);
                                
                            const newDaysArray = [];
                            newOrderIds.forEach(id => {
                                const day = split.days.find(d => d.id === id);
                                if (day) newDaysArray.push(day);
                            });
                            
                            if (newDaysArray.length === split.days.length) {
                                split.days = newDaysArray;
                                try {
                                    await setDoc(doc(db, "users", currentUid, "splits", split.id), split, { merge: true });
                                    if (split.id === activeSplitId && window.renderSplitView) window.renderSplitView();
                                } catch (e) {
                                    console.error('Drag drop save error', e);
                                }
                            }
                        }
                    });
                });
            }
        }
    }
}

window.makeSplitActive = async function(splitId) {
    if(!currentUid || !splitId) return;
    
    try {
        activeSplitId = splitId;
        
        await setDoc(doc(db, "users", currentUid), {
            activeSplitId: activeSplitId
        }, { merge: true });
        
        localStorage.setItem(`miz_activeSplit_${currentUid}`, activeSplitId);
        
        // Pick first day
        const activeSplit = splits.find(s => s.id === activeSplitId);
        if(activeSplit && activeSplit.days && activeSplit.days.length > 0) {
            activeDayId = activeSplit.days[0].id;
            localStorage.setItem(`miz_activeDay_${currentUid}`, activeDayId);
        }
        
        renderSplitView();
    } catch(e) {
        console.error(e);
        alert("Aktif program değiştirilemedi.");
    }
};

window.updateExerciseSets = function(dayId, exId, change) {
    if(!activeSplitId) return;
    const split = splits.find(s => s.id === activeSplitId);
    if(!split) return;
    const day = split.days.find(d => d.id === dayId);
    if(!day) return;
    const ex = day.exercises.find(e => e.id === exId);
    if(!ex) return;
    
    let sets = parseInt(ex.sets || 0);
    sets += change;
    if(sets < 1) sets = 1;
    ex.sets = sets;
    
    // Auto save
    if (typeof persistSplitEdit === 'function') {
        persistSplitEdit(split);
    }
    renderSplitView();
}

function selectActiveDay(dayId) {
    if(!activeSplitId || !dayId) return;
    const activeSplit = splits.find(s => s.id === activeSplitId);
    if(!activeSplit) return;
    const day = activeSplit.days.find(d => d.id === dayId);
    if(!day) return;

    activeDayId = dayId;
    localStorage.setItem(`miz_activeDay_${currentUid}`, dayId);

    renderSplitView();
};

function startActiveSession() {
    if(!currentUid || !activeSplitId || !activeDayId) {
        alert('Lütfen önce bir split ve gün seçin.');
        return;
    }
    const activeSplit = splits.find(s => s.id === activeSplitId);
    if(!activeSplit) return;
    const day = activeSplit.days.find(d => d.id === activeDayId);
    if(!day || !day.exercises || day.exercises.length === 0) {
        alert('Seçili günde egzersiz bulunmuyor. Önce split düzenleyenden egzersiz ekleyin.');
        return;
    }
    openActiveSession(currentUid, activeSplitId, activeDayId, day);
};

async function saveWorkoutSession() {
    if(!currentUid || !activeSplitId || !activeDayId) return;

    const todayStr = new Date().toLocaleDateString('en-CA');
    const exercisesData = {};

    const cards = document.querySelectorAll(".exercise-card");
    cards.forEach(card => {
        const exId = card.dataset.exerciseId;
        const setRows = card.querySelectorAll(".set-row");
        const sets = [];
        setRows.forEach(row => {
            const w = parseFloat(row.querySelector(".weight-input").value);
            const r = parseInt(row.querySelector(".reps-input").value);
            if (!isNaN(w) && !isNaN(r)) {
                sets.push({ weight: w, reps: r });
            }
        });
        if(sets.length > 0) exercisesData[exId] = sets;
    });

    if (Object.keys(exercisesData).length === 0) {
        alert("En az bir set verisi girmelisiniz.");
        return;
    }

    const logData = {
        splitId: activeSplitId,
        dayId: activeDayId,
        dateStr: todayStr,
        exercises: exercisesData,
        createdAt: serverTimestamp()
    };

    try {
        const saveBtn = document.getElementById("workout-save-btn");
        const originalText = saveBtn.innerHTML;
        saveBtn.innerHTML = "Kaydediliyor...";
        saveBtn.disabled = true;

        // Always update or create a log for this specific split, day, and date
        logData.completed = true;
        const docId = `${activeSplitId}_${activeDayId}_${todayStr}`;
        await setDoc(doc(db, "users", currentUid, "workout_logs", docId), logData).catch(e => { console.error('DB Error:', e); alert('Veritabanı işlemi sırasında bir hata oluştu.'); throw e; });
        currentWorkoutLog = { id: docId, ...logData };

        saveBtn.innerHTML = `<span class="material-symbols-rounded">check_circle</span> Kaydedildi!`;
        saveBtn.classList.add("bg-gradient-to-r from-neon-purple to-neon-blue-container", "text-white-container");

        setTimeout(() => {
            saveBtn.innerHTML = originalText;
            saveBtn.classList.remove("bg-gradient-to-r from-neon-purple to-neon-blue-container", "text-white-container");
            saveBtn.disabled = false;

            // RESET STATE
            activeDayId = null;
            currentWorkoutLog = null;
            renderSplitView();
            window.scrollTo(0,0);
        }, 1500);

    } catch (e) {
        console.error("Save error:", e);
        alert("Kaydetme sırasında bir hata oluştu.");
    }
}

;

// ==========================================
// EDIT TEMPLATE VIEW
// ==========================================

let editingExercises = [];

function openEditTemplateView() {
    if (!activeSplitId || !activeDayId) return;
    const split = splits.find(s => s.id === activeSplitId);
    if (!split) return;
    const day = split.days.find(d => d.id === activeDayId);
    if (!day) return;

    // Set Header Info
    const splitNameEl = document.getElementById("edit-template-split-name");
    const dayNameEl = document.getElementById("edit-template-day-name");
    if (splitNameEl) splitNameEl.textContent = `Split Profili: ${split.name}`;
    if (dayNameEl) dayNameEl.textContent = `${day.name} Günü Şablonu`;

    // Copy current day's exercises to local editing array
    editingExercises = JSON.parse(JSON.stringify(day.exercises));

    renderEditTemplateList();

    // Switch View
    document.querySelectorAll(".view").forEach(v => v.classList.add("hidden"));
    document.getElementById("view-edit-workout-template").classList.remove("hidden");

    // Hide BottomNavBar for this transactional screen
    const navBar = document.getElementById("bottom-nav");
    if(navBar) navBar.style.display = "none";
};

function renderEditTemplateList() {
    const listEl = document.getElementById("edit-template-exercise-list");
    if (!listEl) return;

    listEl.innerHTML = "";

    editingExercises.forEach((ex, index) => {
        const item = document.createElement("div");
        item.className = "exercise-item bg-background shadow-neo-lowest rounded-[32px] p-4 shadow-sm flex items-center gap-4 group";
        item.dataset.index = index;

        item.innerHTML = `
            <span class="material-symbols-rounded text-outline-variant drag-handle">drag_handle</span>
            <div class="flex-1">
                <h3 class="font-body-lg text-body-lg font-medium text-on-surface">${escapeHtml(ex.name)}</h3>
                <p class="font-label-sm text-label-sm text-on-surface-variant">Genel • ${ex.defaultSets || 3} Set</p>
            </div>
            <button class="text-error opacity-70 hover:opacity-100 transition-opacity p-2 delete-btn">
                <span class="material-symbols-rounded" style="font-variation-settings: 'FILL' 1;">delete</span>
            </button>
        `;

        item.querySelector(".delete-btn").onclick = () => {
            editingExercises.splice(index, 1);
            renderEditTemplateList();
        };

        listEl.appendChild(item);
    });

    // Init SortableJS
    if (window.Sortable && !listEl.sortableInstance) {
        listEl.sortableInstance = new Sortable(listEl, {
            handle: '.drag-handle',
            animation: 150,
            ghostClass: 'sortable-ghost',
            onEnd: function (evt) {
                const itemEl = editingExercises.splice(evt.oldIndex, 1)[0];
                editingExercises.splice(evt.newIndex, 0, itemEl);
            },
        });
    } else if (window.Sortable && listEl.sortableInstance) {
        // Just keep the existing instance, it automatically works with DOM updates as long as we re-render or sync.
        // Wait, if we completely re-render, we might need to destroy and re-create.
        listEl.sortableInstance.destroy();
        listEl.sortableInstance = new Sortable(listEl, {
            handle: '.drag-handle',
            animation: 150,
            ghostClass: 'sortable-ghost',
            onEnd: function (evt) {
                const itemEl = editingExercises.splice(evt.oldIndex, 1)[0];
                editingExercises.splice(evt.newIndex, 0, itemEl);
            },
        });
    }
}

// Add New Exercise
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        const addBtn = document.getElementById("edit-template-add-ex-btn");
        const addInput = document.getElementById("edit-template-new-ex-input");
        if(addBtn && addInput) {
            addBtn.onclick = () => {
                const name = addInput.value.trim();
                if(!name) return;
                editingExercises.push({
                    id: `e${Date.now()}`,
                    name: name,
                    defaultSets: 3
                });
                addInput.value = "";
                renderEditTemplateList();
            };
            addInput.addEventListener('keypress', (e) => {
                if(e.key === 'Enter') addBtn.click();
            });
        }

        // Back Btn
        const backBtn = document.getElementById("edit-template-back-btn");
        if(backBtn) {
            backBtn.onclick = () => {
                closeEditTemplateView();
            };
        }

        // Save Btn
        const saveBtn = document.getElementById("edit-template-save-btn");
        if(saveBtn) {
            saveBtn.onclick = async () => {
                if (!activeSplitId || !activeDayId) return;
                const split = splits.find(s => s.id === activeSplitId);
                if (!split) return;

                const dayIndex = split.days.findIndex(d => d.id === activeDayId);
                if (dayIndex === -1) return;

                // Update local split object
                const updatedSplit = JSON.parse(JSON.stringify(split));
                updatedSplit.days[dayIndex].exercises = editingExercises;

                try {
                    saveBtn.style.opacity = '0.5';
                    saveBtn.disabled = true;

                    await setDoc(doc(db, "users", currentUid, "splits", activeSplitId), updatedSplit).catch(e => { console.error('DB Error:', e); alert('Veritabanı işlemi sırasında bir hata oluştu.'); throw e; });

                    saveBtn.style.opacity = '1';
                    saveBtn.disabled = false;
                    closeEditTemplateView();

                } catch(e) {
                    console.error("Error updating template:", e);
                    alert("Şablon kaydedilirken hata oluştu.");
                    saveBtn.style.opacity = '1';
                    saveBtn.disabled = false;
                }
            };
        }
    }, 1000); // Give time for DOM parsing just in case since this is appended
});

function closeEditTemplateView() {
    document.querySelectorAll(".view").forEach(v => v.classList.add("hidden"));
    document.getElementById("view-workout").classList.remove("hidden");

    // Show BottomNavBar again
    const navBar = document.getElementById("bottom-nav");
    if(navBar) navBar.style.display = "flex";
}

// ==========================================
// SPLIT SELECTION MODAL
// ==========================================

function openSplitSelectionModal() {
    const modal = document.getElementById("splitSelectionModal");
    const content = document.getElementById("splitSelectionModalContent");
    const list = document.getElementById("split-selection-list");

    if(!modal || !content || !list) return;

    list.innerHTML = "";

    if (splits.length === 0) {
        list.innerHTML = `<p class="text-on-surface-variant text-center mt-6">Kayıtlı split yok.</p>`;
    } else {
        splits.forEach(split => {
            const isActive = split.id === activeSplitId;
            const btn = document.createElement("button");

            if (isActive) {
                btn.className = "w-full text-left bg-background shadow-neo-low border-2 border-primary rounded-[32px] p-4 flex items-center justify-between group transition-transform active:scale-[0.98] relative overflow-hidden shadow-sm";
                btn.innerHTML = `
                    <div class="flex flex-col gap-1 z-10">
                        <span class="font-body-lg text-body-lg text-on-background font-medium">${escapeHtml(split.name)}</span>
                        <span class="font-label-md text-label-md text-neon-blue">Aktif Program</span>
                    </div>
                    <div class="w-8 h-8 rounded-full bg-gradient-to-r from-neon-purple to-neon-blue flex items-center justify-center z-10">
                        <span class="material-symbols-rounded text-white icon-md font-bold">check</span>
                    </div>
                    <div class="absolute inset-0 bg-gradient-to-r from-neon-purple to-neon-blue/5 pointer-events-none"></div>
                `;
            } else {
                btn.className = "w-full text-left bg-background shadow-neo-lowest border-none rounded-[32px] p-4 flex items-center justify-between hover:bg-background shadow-neo-low transition-colors active:scale-[0.98] shadow-sm";

                // For subtitle, we could show creation date if available
                let subTitle = "Kayıtlı Program";
                if (split.createdAt && split.createdAt.toDate) {
                    const d = split.createdAt.toDate();
                    subTitle = `Eklenme: ${formatDate(d)}`;
                }

                btn.innerHTML = `
                    <div class="flex flex-col gap-1">
                        <span class="font-body-lg text-body-lg text-on-background">${escapeHtml(split.name)}</span>
                        <span class="font-label-md text-label-md text-on-surface-variant">${subTitle}</span>
                    </div>
                `;

                btn.onclick = () => {
                    activeSplitId = split.id;
                    localStorage.setItem(`miz_activeSplit_${currentUid}`, split.id);
                    // activeDayId will be reset/fixed automatically in renderSplitView
                    activeDayId = null;
                    renderSplitView();
                    closeSplitSelectionModal();
                };
            }
            list.appendChild(btn);
        });
    }

    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        content.classList.remove('translate-y-full');
    }, 10);
};

function closeSplitSelectionModal() {
    const modal = document.getElementById("splitSelectionModal");
    const content = document.getElementById("splitSelectionModalContent");
    if(modal && content) {
        modal.classList.add('opacity-0');
        content.classList.add('translate-y-full');
        setTimeout(() => {
            modal.classList.add('hidden');
        }, 300);
    }
};


function safeGetFavExercises() {
    if (!currentUid) return [];
    try {
        const parsed = JSON.parse(localStorage.getItem(`miz_fav_exercises_${currentUid}`) || "[]");
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function initFavoritesUI() {
    if(!currentUid) return;
    const favs = safeGetFavExercises();
    document.querySelectorAll('.exercise-item').forEach(item => {
        const title = item.querySelector('h4').innerText;
        const btn = item.querySelector('.exercise-fav-btn');
        if(!btn) return;
        const span = btn.querySelector('span');
        if (favs.includes(title)) {
            span.style.fontVariationSettings = "'FILL' 1";
            btn.classList.remove('text-on-surface-variant');
            btn.classList.add('text-primary');
            item.dataset.fav = "true";
        } else {
            span.style.fontVariationSettings = "'FILL' 0";
            btn.classList.add('text-on-surface-variant');
            btn.classList.remove('text-primary');
            item.dataset.fav = "false";
        }
    });
}

function toggleFavorite(e, btn) {
    e.stopPropagation();
    const exName = btn.closest('.exercise-item').querySelector('h4').innerText;
    let favs = safeGetFavExercises();

    if (favs.includes(exName)) {
        favs = favs.filter(f => f !== exName);
    } else {
        favs.push(exName);
    }
    localStorage.setItem(`miz_fav_exercises_${currentUid}`, JSON.stringify(favs));
    initFavoritesUI();
}

// ==========================================
// EXERCISE HISTORY VIEW
// ==========================================

function switchView(viewId) {
    document.querySelectorAll(".view").forEach(v => v.classList.add("hidden"));
    const target = document.getElementById("view-" + viewId);
    if(target) target.classList.remove("hidden");
}

function closeExerciseHistory() {
    switchView('workout');
    renderSplitView();
};

async function openExerciseHistory(triggerExId, exName) {
    if(!currentUid) return;

    // Switch view
    switchView('exercise-history');

    // Setup UI loading state
    const titleEl = document.getElementById("history-title");
    const maxWeightEl = document.getElementById("history-max-weight");
    const trendBadgeEl = document.getElementById("history-trend-badge");
    const chartContainer = document.getElementById("history-chart-container");
    const listContainer = document.getElementById("history-list-container");

    titleEl.textContent = `${exName} Geçmişi`;
    maxWeightEl.textContent = "...";
    trendBadgeEl.innerHTML = ``;
    chartContainer.innerHTML = `<div class="absolute inset-0 flex items-center justify-center text-outline text-sm">Yükleniyor...</div>`;
    listContainer.innerHTML = `<div class="text-center text-outline text-sm py-4">Veriler getiriliyor...</div>`;

    // 1. Gather all exercise IDs that match the target name (case-insensitive) across all splits
    const targetNameLower = exName.toLowerCase().trim();
    const targetIds = new Set();

    splits.forEach(s => {
        s.days.forEach(d => {
            d.exercises.forEach(e => {
                if(e.name.toLowerCase().trim() === targetNameLower) {
                    targetIds.add(e.id);
                }
            });
        });
    });

    // 2. Fetch all workout logs for this user, ordered by date descending
    try {
        const q = query(
            collection(db, "users", currentUid, "workout_logs"),
            orderBy("dateStr", "desc") // Fetching all and filtering in memory, limits could be applied if >1000 logs, but ok for now
        );
        const snap = await getDocs(q).catch(e => { console.error('DB Error:', e); alert('Veritabanı işlemi sırasında bir hata oluştu.'); throw e; });

        let historyRecords = []; // Array to store matching logs
        let overallMaxWeight = 0;

        snap.forEach(docSnap => {
            const logData = docSnap.data();
            const exData = logData.exercises || {};

            // Check if this log contains ANY of the target IDs
            let matchedSets = null;
            let matchedExId = null;
            for(let id of targetIds) {
                if(exData[id]) {
                    matchedSets = Array.isArray(exData[id]) ? exData[id] : (exData[id].sets || []);
                    matchedExId = id;
                    break;
                }
            }

            if(matchedSets && matchedSets.length > 0) {
                // Calculate max weight and volume for this session
                let sessionMaxW = 0;
                let sessionTotalSets = matchedSets.length;
                let sessionTotalReps = 0;
                let bestSet = null;

                matchedSets.forEach(s => {
                    const w = parseFloat(s.weight) || 0;
                    const r = parseInt(s.reps) || 0;
                    sessionTotalReps += r;
                    if(w > sessionMaxW) sessionMaxW = w;

                    if(!bestSet || w > parseFloat(bestSet.weight)) {
                        bestSet = s;
                    } else if (w === parseFloat(bestSet.weight) && r > parseInt(bestSet.reps)) {
                        bestSet = s;
                    }
                });

                if(sessionMaxW > overallMaxWeight) overallMaxWeight = sessionMaxW;

                historyRecords.push({
                    dateStr: logData.dateStr, // YYYY-MM-DD
                    maxWeight: sessionMaxW,
                    sets: matchedSets,
                    bestSet: bestSet,
                    totalSets: sessionTotalSets,
                    totalReps: sessionTotalReps
                });
            }
        });

        // 3. Process Data for UI
        if(historyRecords.length === 0) {
            maxWeightEl.textContent = "0.0 kg";
            chartContainer.innerHTML = `<div class="absolute inset-0 flex items-center justify-center text-outline text-sm">Veri bulunamadı.</div>`;
            listContainer.innerHTML = `<div class="text-center text-outline text-sm py-4">Henüz bu hareket için geçmiş kayıt yok.</div>`;
            return;
        }

        maxWeightEl.textContent = `${overallMaxWeight.toFixed(1)} kg`;

        // Trend calculation (compare most recent with the one before it, or oldest in this month)
        // Let's just compare the latest record's max weight with the second latest
        if(historyRecords.length >= 2) {
            const diff = historyRecords[0].maxWeight - historyRecords[1].maxWeight;
            if(diff > 0) {
                trendBadgeEl.innerHTML = `
                    <span class="material-symbols-rounded text-neon-blue text-lg" data-icon="trending_up">trending_up</span>
                    <span class="font-label-sm text-label-sm text-neon-blue inline-block min-w-[48px] text-right">+${diff.toFixed(1)} kg</span>
                `;
                trendBadgeEl.className = "bg-gradient-to-r from-neon-purple to-neon-blue-container bg-opacity-20 rounded-full px-3 py-1 flex items-center gap-1";
            } else if (diff < 0) {
                trendBadgeEl.innerHTML = `
                    <span class="material-symbols-rounded text-error text-lg" data-icon="trending_down">trending_down</span>
                    <span class="font-label-sm text-label-sm text-error inline-block min-w-[48px] text-right">${diff.toFixed(1)} kg</span>
                `;
                trendBadgeEl.className = "bg-error-container bg-opacity-20 rounded-full px-3 py-1 flex items-center gap-1";
            } else {
                trendBadgeEl.innerHTML = `
                    <span class="material-symbols-rounded text-outline text-lg" data-icon="trending_flat">trending_flat</span>
                    <span class="font-label-sm text-label-sm text-outline">Değişim Yok</span>
                `;
                trendBadgeEl.className = "bg-background shadow-neo-variant bg-opacity-50 rounded-full px-3 py-1 flex items-center gap-1";
            }
        } else {
             trendBadgeEl.innerHTML = `
                <span class="material-symbols-rounded text-neon-blue text-lg" data-icon="fiber_new">fiber_new</span>
                <span class="font-label-sm text-label-sm text-neon-blue">İlk Kayıt</span>
            `;
             trendBadgeEl.className = "bg-gradient-to-r from-neon-purple to-neon-blue-container bg-opacity-20 rounded-full px-3 py-1 flex items-center gap-1";
        }

        // Render List (Only last 3)
        listContainer.innerHTML = "";
        const recordsToDisplay = historyRecords.slice(0, 3);

        recordsToDisplay.forEach((rec, idx) => {
            const dateObj = new Date(rec.dateStr);
            const dateFormatted = formatDate(dateObj, { day: 'numeric', month: 'long', year: 'numeric' });

            // Format best set like "4 x 8 x 85.0 kg" as per UI mockup
            const bestW = rec.bestSet ? parseFloat(rec.bestSet.weight).toFixed(1) : 0;
            const bestR = rec.bestSet ? parseInt(rec.bestSet.reps) : 0;

            let diffBadge = `<div class="text-on-surface-variant font-label-md text-label-md px-2 py-1">-</div>`;
            if (idx < historyRecords.length - 1) {
                const prevRec = historyRecords[idx+1];
                const diff = rec.maxWeight - prevRec.maxWeight;
                if(diff > 0) {
                    diffBadge = `<div class="bg-gradient-to-r from-neon-purple to-neon-blue-container bg-opacity-10 text-neon-blue font-label-md text-label-md px-1 py-1 rounded inline-block min-w-[56px] text-center">+${diff.toFixed(1)} kg</div>`;
                } else if(diff < 0) {
                    diffBadge = `<div class="bg-error-container bg-opacity-10 text-error font-label-md text-label-md px-1 py-1 rounded inline-block min-w-[56px] text-center">${diff.toFixed(1)} kg</div>`;
                }
            }

            // Opacity for older items
            const opacityClass = idx === 0 ? "opacity-100" : (idx === 1 ? "opacity-90" : "opacity-80");

            listContainer.innerHTML += `
                <div class="bg-background shadow-neo-lowest rounded-[32px] shadow-sm p-4 flex items-center justify-between interactive-card cursor-pointer ${opacityClass}">
                    <div class="flex items-center gap-4">
                        <div class="w-10 h-10 rounded-lg bg-background shadow-neo flex items-center justify-center text-${idx===0 ? 'primary' : 'secondary'}">
                            <span class="material-symbols-rounded" data-icon="calendar_today" ${idx===0 ? "style=\"font-variation-settings: 'FILL' 1;\"" : ""}>calendar_today</span>
                        </div>
                        <div class="flex flex-col">
                            <span class="font-label-sm text-label-sm text-on-surface-variant">${dateFormatted}</span>
                            <span class="font-body-md text-body-md font-medium text-on-background">${rec.totalSets} x ${bestR} x ${bestW} kg</span>
                        </div>
                    </div>
                    ${diffBadge}
                </div>
            `;
        });

        // Render Chart
        // We take up to 5 points for the chart to make it look nice (ascending order for left-to-right)
        const chartData = historyRecords.slice(0, 5).reverse();
        if(chartData.length < 2) {
             chartContainer.innerHTML = `<div class="absolute inset-0 flex items-center justify-center text-outline text-sm">Grafik için yeterli veri yok.</div>`;
        } else {
            // Find Min and Max
            const weights = chartData.map(d => d.maxWeight);
            const maxW = Math.max(...weights);
            const minW = Math.max(0, Math.min(...weights) - 5); // padding below
            const range = maxW - minW || 1; // avoid div by 0

            // Y Axis Labels
            const yLabels = `
                <div class="absolute left-0 top-0 h-full flex flex-col justify-between text-label-sm text-outline font-label-sm pb-6 pr-2">
                    <span>${Math.round(maxW)}k</span>
                    <span>${Math.round(maxW - range*0.33)}k</span>
                    <span>${Math.round(maxW - range*0.66)}k</span>
                    <span>${Math.round(minW)}k</span>
                </div>
            `;

            const gridLines = `
                <div class="absolute inset-0 ml-6 mb-6 flex flex-col justify-between z-0">
                    <div class="w-full border-t border-surface-variant"></div>
                    <div class="w-full border-t border-surface-variant"></div>
                    <div class="w-full border-t border-surface-variant"></div>
                    <div class="w-full border-t border-surface-variant"></div>
                </div>
            `;

            let pathD = "";
            let pointsHtml = "";
            let xLabelsHtml = "";

            const width = 100; // SVG viewBox 0-100
            const height = 100;

            chartData.forEach((d, i) => {
                const x = 5 + (i * (90 / (chartData.length - 1))); // spread 5 to 95
                const y = 100 - (((d.maxWeight - minW) / range) * 80 + 10); // 10 to 90

                if(i === 0) pathD += `M ${x},${y} `;
                else pathD += `L ${x},${y} `;

                pointsHtml += `<div class="w-2 h-2 rounded-full bg-gradient-to-r from-neon-purple to-neon-blue border-2 border-surface-container-lowest absolute bottom-[${100-y}%] left-[${x}%] transform -translate-x-1/2 translate-y-1/2"></div>`;

                const dObj = new Date(d.dateStr);
                const shortDate = formatDate(dObj, { day: 'numeric', month: 'short' });
                xLabelsHtml += `<span>${shortDate}</span>`;
            });

            const chartHtml = `
                ${yLabels}
                ${gridLines}
                <div class="relative w-full ml-6 mb-6 h-full z-10 flex items-end justify-between px-2">
                    <svg class="absolute inset-0 w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 100 100">
                        <path d="${pathD}" fill="none" stroke="#446554" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"></path>
                    </svg>
                    ${pointsHtml}
                </div>
                <div class="absolute bottom-0 left-6 right-0 flex justify-between text-label-sm text-outline font-label-sm px-2">
                    ${xLabelsHtml}
                </div>
            `;

            chartContainer.innerHTML = chartHtml;
        }

    } catch (e) {
        console.error("Error loading history:", e);
        listContainer.innerHTML = `<div class="text-center text-error text-sm py-4">Veriler getirilirken bir hata oluştu.</div>`;
    }
};


// ==========================================
// SPLIT EDIT & CREATE LOGIC
// ==========================================

let newSplitDays = [];
let currentPickerDayId = null;
let newSplitId = null;

// Extends the global scope
function openSplitEdit() {
    // Fix DOM nesting if it got stuck inside an unclosed modal
    const appScreen = document.getElementById("app-screen");
    const splitEdit = document.getElementById("view-split-edit");
    if (appScreen && splitEdit && splitEdit.parentNode !== appScreen) {
        appScreen.appendChild(splitEdit);
    }
    
    // Push state and use showView to support hardware back button properly
    history.pushState({view: 'view-split-edit'}, '', '?view=view-split-edit');
    window.showView('view-split-edit');
    
    renderSplitEditView();
};

function closeSplitEdit() {
    history.back();
    document.body.classList.remove("overflow-hidden");
};

// Track which day accordions are open
const _openDayAccordions = new Set();
const _openSplitAccordions = new Set();
const _openExAccordions = new Set();

function renderSplitEditView() {
    const mainContainer = document.getElementById('split-edit-main-container');
    if(!mainContainer) return;

    if(splits.length === 0) {
        mainContainer.innerHTML = `<div class="flex flex-col items-center justify-center py-8 opacity-40">
            <span class="material-symbols-outlined text-on-surface-variant mb-2">calendar_today</span>
            <p class="font-label-sm text-label-sm text-on-surface-variant">Henüz program eklenmemiş</p>
        </div>`;
        return;
    }

    mainContainer.innerHTML = '';

    splits.forEach(split => {
        const isSplitOpen = _openSplitAccordions.has(split.id);
        const splitCard = document.createElement('div');
        splitCard.className = `split-card w-full max-w-[342px] mx-auto flex flex-col items-center ${isSplitOpen ? 'expanded' : ''}`;

        let daysHtml = '';
        if (!split.days || split.days.length === 0) {
            daysHtml = `<p class="text-label-sm text-on-surface-variant font-label-sm text-center w-full py-4">Henüz gün eklenmemiş</p>`;
        } else {
            daysHtml = `<div id="days-list-${split.id}" class="w-full flex flex-col items-center gap-3">`;
            split.days.forEach((day, dayIdx) => {
                const dayAccordionKey = `${split.id}-${dayIdx}`;
                const isDayOpen = _openDayAccordions.has(dayAccordionKey);

                let exHtml = '';
                if (!day.exercises || day.exercises.length === 0) {
                    exHtml = `
                    <div class="flex flex-col items-center justify-center py-6 opacity-40">
                        <span class="material-symbols-outlined text-on-surface-variant mb-2">fitness_center</span>
                        <p class="font-label-sm text-label-sm text-on-surface-variant">Bu gün için hareket planlanmamış</p>
                    </div>
                    `;
                } else {
                    exHtml = `<div class="flex flex-col gap-3 w-full items-center ex-list" id="ex-list-${split.id}-${dayIdx}">`;
                    day.exercises.forEach((ex, exIdx) => {
                        const initial = (ex.name || 'E').charAt(0).toUpperCase();
                        const sets = ex.defaultSets || 3;

                        exHtml += `
                        <div class="relative w-full shrink-0 flex justify-center mb-3">
                            <!-- Background Actions -->
                            <div class="absolute right-[calc(50%-141px)] top-0 h-[56px] flex items-center gap-2 z-0 pr-2">
                                <button class="w-12 h-12 bg-[#F0F2F8] shadow-neumorphic rounded-2xl text-silk-blue flex items-center justify-center active:scale-95 transition-transform" data-action="editExerciseForSplit" data-split-id="${split.id}" data-day-idx="${dayIdx}" data-ex-idx="${exIdx}">
                                    <span class="material-symbols-rounded text-xl pointer-events-none">edit</span>
                                </button>
                                <button class="w-12 h-12 bg-red-500 rounded-2xl text-white flex items-center justify-center active:bg-red-600 transition-colors" data-action="removeExerciseFromSplit" data-split-id="${split.id}" data-day-idx="${dayIdx}" data-ex-idx="${exIdx}">
                                    <span class="material-symbols-rounded text-xl pointer-events-none">delete</span>
                                </button>
                            </div>
                            
                            <!-- Foreground Card -->
                            <div class="exercise-card w-[282px] h-[56px] bg-[#F0F2F8] rounded-[12px] p-3 flex items-center justify-between z-10 relative transition-transform duration-300 swipeable-ex-card ex-drag-item" style="box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255, 255, 255, 0.7);" data-ex-idx="${exIdx}" data-split-id="${split.id}" data-day-idx="${dayIdx}">
                                <div class="flex items-center gap-2">
                                    <span class="material-symbols-rounded text-[#C7C4D7] text-[16px] cursor-grab drag-handle shrink-0 select-none" style="touch-action: none; user-select: none;">drag_indicator</span>
                                    <div class="w-10 h-10 rounded-full bg-[#F0F2F8] flex items-center justify-center shrink-0" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px rgba(255, 255, 255, 0.7);">
                                        <span class="material-symbols-rounded text-silk-blue text-lg">fitness_center</span>
                                    </div>
                                    <div class="flex flex-col max-w-[170px]">
                                        <h4 class="font-semibold text-gray-800 text-[13px] leading-tight truncate select-none">${escapeHtml(ex.name)}</h4>
                                        <p class="font-bold text-silk-blue text-[11px] mt-0.5" id="sets-lbl-${escapeHtml(split.id)}-${dayIdx}-${exIdx}">${sets} set</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                        `;
                    });
                    exHtml += `</div>`;
                }

                daysHtml += `
                <div class="day-card w-full flex flex-col items-center ${isDayOpen ? 'expanded' : ''} day-drag-item" data-day-idx="${dayIdx}">
                    <!-- Day Header -->
                    <div class="accordion-header w-[300px] h-[56px] bg-[#F0F2F8] rounded-[12px] px-4 flex items-center justify-between transition-all z-30 relative" style="box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255, 255, 255, 0.7);">
                        <div class="flex items-center gap-3">
                            <span class="material-symbols-rounded text-[#C7C4D7] text-[16px] cursor-grab day-drag-handle shrink-0 select-none" style="touch-action: none; user-select: none;">drag_indicator</span>
                            <div class="bg-[#F0F2F8] px-2 py-1 rounded-[4px] flex items-center justify-center shrink-0" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px rgba(255, 255, 255, 0.7);">
                                <span class="text-[#712AE2] font-normal text-[10px] leading-[15px]">Gün ${dayIdx + 1}</span>
                            </div>
                            <input type="text" value="${escapeHtml(day.name)}" class="font-medium text-[#181C20] text-[16px] leading-[24px] bg-transparent outline-none border-none focus:ring-0 shadow-none p-0 w-[110px] truncate" onclick="event.stopPropagation()" onchange="updateSplitDayName('${escapeHtml(split.id)}', ${dayIdx}, this.value)" />
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                            <span class="material-symbols-rounded text-[#1E293B] text-[16px] transition-transform chevron cursor-pointer p-1" onclick="toggleMizAccordion(this.closest('.accordion-header'), '${escapeHtml(dayAccordionKey)}', 'day', event)">expand_more</span>
                            <button class="p-1 transition-colors" data-action="removeDayFromSplit" data-split-id="${escapeHtml(split.id)}" data-day-idx="${dayIdx}">
                                <span class="material-symbols-rounded text-[#BA1A1A] text-[16px] pointer-events-none">delete</span>
                            </button>
                        </div>
                    </div>

                    <!-- Day Content -->
                    <div class="accordion-content w-[294px] bg-[#F0F2F8] rounded-[8px] pt-[24px] pb-[12px] px-[12px] relative z-20 flex flex-col items-center transition-all overflow-hidden ${isDayOpen ? 'expanded' : ''}" style="margin-top: -12px; ${isDayOpen ? 'max-height: 2000px;' : ''}">
                        ${exHtml}
                        <!-- Add Exercise Button -->
                        <button data-action="openExercisePickerForSplit" data-split-id="${split.id}" data-day-idx="${dayIdx}" class="mt-4 w-[156px] h-[40px] bg-[#F0F2F8] rounded-full flex items-center justify-center active:scale-95 transition-transform mx-auto shrink-0" style="box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255, 255, 255, 0.7);">
                            <span class="font-bold text-[#1E293B] text-[12px] leading-[16px] tracking-[0.6px] uppercase pointer-events-none">Hareket Ekle</span>
                        </button>
                    </div>
                </div>
                `;
            });
            daysHtml += `</div>`;
        }

        let splitHeaderStyles = 'box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255, 255, 255, 0.7);';
        let splitHeaderWrapperClass = 'accordion-header w-[342px] h-[72px] rounded-2xl bg-[#F0F2F8] active:scale-[0.99] transition-transform cursor-pointer relative z-40';

        splitCard.innerHTML = `
            <!-- Split Header Wrapper -->
            <div class="${splitHeaderWrapperClass}" style="${isSplitOpen ? 'box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255, 255, 255, 0.7);' : splitHeaderStyles}" onclick="toggleMizAccordion(this, '${escapeHtml(split.id)}', 'split', event)">
                <div class="w-full h-full bg-[#F0F2F8] rounded-[22px] px-5 flex items-center justify-between">
                    <div class="flex items-center gap-4">
                        <div class="w-12 h-12 rounded-full bg-[#F0F2F8] flex items-center justify-center shrink-0" style="box-shadow: inset 4px 4px 8px #D1D9E6, inset -4px -4px 8px rgba(255, 255, 255, 0.7);">
                            <span class="material-symbols-rounded text-[#1E293B] text-xl">fitness_center</span>
                        </div>
                        <h2 class="font-bold text-[#181C20] text-[20px] leading-[26px] select-none" style="font-family: 'Plus Jakarta Sans', sans-serif;">${escapeHtml(split.name)}</h2>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <span class="material-symbols-rounded text-[#1E293B] text-[16px] transition-transform chevron">expand_more</span>
                    </div>
                </div>
            </div>

            <!-- Split Content -->
            <div class="accordion-content w-[342px] bg-[#F0F2F8] rounded-[16px] pt-[32px] px-[16px] pb-[16px] relative z-30 flex flex-col items-center transition-all overflow-hidden ${isSplitOpen ? 'expanded' : ''}" style="margin-top: -16px; ${isSplitOpen ? 'max-height: 5000px;' : ''}">
                ${daysHtml}
                <!-- Add Day Button -->
                <div class="w-full flex justify-center mt-6 mb-2">
                    <button data-action="addDayToSplit" data-split-id="${split.id}" class="w-[127px] h-[40px] bg-[#F0F2F8] rounded-full flex items-center justify-center active:scale-95 transition-transform shrink-0" style="box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255, 255, 255, 0.7);">
                        <span class="font-bold text-[#1E293B] text-[12px] leading-[16px] tracking-[0.6px] uppercase pointer-events-none">Gün Ekle</span>
                    </button>
                </div>
            </div>
        `;
        // --- Swipe-to-reveal delete: co-slide approach ---
        // No overflow:hidden needed — button starts outside view (right:-80px)
        // Card and button slide together so button is always adjacent to card's right edge

        const swipeWrapper = document.createElement('div');
        swipeWrapper.style.cssText = 'position: relative; width: 342px; margin: 0 auto 8px;';

        // Delete button positioned under the right edge of the card (z-index 0)
        const delBtn = document.createElement('button');
        delBtn.style.cssText = `
            position: absolute;
            right: 0;
            top: 0;
            width: 80px;
            height: 72px;
            background: #BA1A1A;
            border-radius: 0 24px 24px 0;
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 0;
        `;
        delBtn.innerHTML = `<span class="material-symbols-rounded" style="color:white;font-size:24px;">delete</span>`;

        const resetSwipe = () => {
            splitCard.style.transition = 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)';
            splitCard.style.transform = 'translateX(0px)';
        };

        delBtn.onclick = () => {
            if(confirm(`"${split.name}" programını silmek istediğinize emin misiniz?`)) {
                deleteSplit(split.id);
            } else {
                resetSwipe();
            }
        };

        // Swipe gesture
        const headerEl = splitCard.querySelector('.accordion-header');
        if(headerEl) {
            let startX = 0, currentX = 0, isDragging = false;

            headerEl.addEventListener('touchstart', e => {
                startX = e.touches[0].clientX;
                currentX = startX;
                isDragging = true;
                splitCard.style.transition = 'none';
            }, {passive: true});

            headerEl.addEventListener('touchmove', e => {
                if(!isDragging) return;
                currentX = e.touches[0].clientX;
                let diff = currentX - startX;
                if(diff > 0) diff = 0;
                if(diff < -80) diff = -80;
                // Card slides left, revealing the button underneath
                splitCard.style.transform = `translateX(${diff}px)`;
            }, {passive: true});

            headerEl.addEventListener('touchend', () => {
                if(!isDragging) return;
                isDragging = false;
                const diff = currentX - startX;
                if(diff < -40) {
                    // Snap open
                    splitCard.style.transition = 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)';
                    splitCard.style.transform = 'translateX(-80px)';
                    // Close if user taps outside
                    setTimeout(() => {
                        document.addEventListener('touchstart', function closeSwipe(evt) {
                            if(!swipeWrapper.contains(evt.target)) {
                                resetSwipe();
                                document.removeEventListener('touchstart', closeSwipe);
                            }
                        }, {passive: true});
                    }, 100);
                } else {
                    resetSwipe();
                }
            });
        }

        swipeWrapper.appendChild(delBtn);
        swipeWrapper.appendChild(splitCard);
        mainContainer.appendChild(swipeWrapper);


        if (split.days) {
            const daysListEl = splitCard.querySelector(`#days-list-${split.id}`);
            if (daysListEl) _initDaySortable(daysListEl, split.id);

            split.days.forEach((day, dayIdx) => {
                const listEl = splitCard.querySelector(`#ex-list-${split.id}-${dayIdx}`);
                if(listEl) {
                    _initExSortable(listEl, split.id, dayIdx);
                    
                    const exCards = listEl.querySelectorAll('.swipeable-ex-card');
                    exCards.forEach(card => {
                        let startX, currentX;
                        card.addEventListener('touchstart', (e) => {
                            if(e.target.closest('.drag-handle')) return; 
                            startX = e.touches[0].clientX;
                        }, {passive: true});
                        card.addEventListener('touchmove', (e) => {
                            if (!startX || e.target.closest('.drag-handle')) return;
                            currentX = e.touches[0].clientX;
                            const diff = startX - currentX;
                            if (diff > 10) {
                                card.style.transform = 'translateX(-110px)';
                            } else if (diff < -10) {
                                card.style.transform = 'translateX(0px)';
                            }
                        }, {passive: true});
                        card.addEventListener('touchend', () => { startX = null; currentX = null; });
                    });
                }
            });
        }
    });
}


function toggleDayAccordion(key, headerBtn) {
    const body = headerBtn.closest('.bg-background.shadow-neo-lowest').querySelector('.accordion-body');
    const chevron = headerBtn.querySelector('.material-symbols-rounded');

    if(_openDayAccordions.has(key)) {
        _openDayAccordions.delete(key);
        body.classList.add('hidden');
        chevron.classList.remove('rotate-90');
    } else {
        _openDayAccordions.add(key);
        body.classList.remove('hidden');
        chevron.classList.add('rotate-90');

        // Init sortable after opening
        const [splitId, dayIdx] = [key.split('-')[0] + '-' + key.split('-')[1] + '-' + key.split('-')[2], parseInt(key.split('-').pop())];
        // Re-parse key properly: key is `${activeSplit.id}-${dayIdx}` but splitId may contain dashes
        const lastDash = key.lastIndexOf('-');
        const parsedSplitId = key.substring(0, lastDash);
        const parsedDayIdx = parseInt(key.substring(lastDash + 1));

        const listEl = document.getElementById(`ex-list-${parsedSplitId}-${parsedDayIdx}`);
        if(listEl) _initExSortable(listEl, parsedSplitId, parsedDayIdx);
    }
};

let _isDragging = false;

function _initExSortable(listEl, splitId, dayIdx) {
    if(listEl._sortable) { listEl._sortable.destroy(); }
    if(typeof Sortable === 'undefined') return;

    listEl._sortable = Sortable.create(listEl, {
        group: 'exercises-group',
        handle: '.drag-handle',
        animation: 150,
        forceFallback: true,
        fallbackOnBody: true,
        ghostClass: 'ex-sortable-ghost',
        onStart: function(evt) {
            _isDragging = true;
            const item = evt.item;
            item.classList.remove('expanded');
            const content = item.querySelector('.accordion-content');
            if (content) {
                content.classList.remove('expanded');
                content.style.maxHeight = '';
            }
        },
        onEnd: function(evt) {
            // Keep drag lock active long enough to swallow the synthetic click
            setTimeout(() => { _isDragging = false; }, 300);

            if (evt.oldIndex === evt.newIndex) return; // No change
            const split = splits.find(s => s.id === splitId);
            if(!split) return;
            const day = split.days[dayIdx];
            const moved = day.exercises.splice(evt.oldIndex, 1)[0];
            day.exercises.splice(evt.newIndex, 0, moved);
            persistSplitEdit(split);
            
            // Re-render asynchronously to allow SortableJS to finish its cleanup
            setTimeout(() => {
                renderSplitEditView();
            }, 10);
        }
    });
}

function _initDaySortable(listEl, splitId) {
    if(listEl._sortable) { listEl._sortable.destroy(); }
    if(typeof Sortable === 'undefined') return;

    listEl._sortable = Sortable.create(listEl, {
        group: 'days-group',
        handle: '.day-drag-handle',
        animation: 150,
        forceFallback: true,
        fallbackOnBody: true,
        ghostClass: 'day-sortable-ghost',
        onStart: function(evt) {
            _isDragging = true;
            const item = evt.item;
            item.classList.remove('expanded');
            const content = item.querySelector('.accordion-content');
            if (content) {
                content.classList.remove('expanded');
                content.style.maxHeight = '';
            }
        },
        onEnd: function(evt) {
            // Keep drag lock active long enough to swallow the synthetic click
            setTimeout(() => { _isDragging = false; }, 300);

            if (evt.oldIndex === evt.newIndex) return; // No change
            const split = splits.find(s => s.id === splitId);
            if(!split) return;
            const moved = split.days.splice(evt.oldIndex, 1)[0];
            split.days.splice(evt.newIndex, 0, moved);
            persistSplitEdit(split);
            
            // Re-render asynchronously to allow SortableJS to finish its cleanup
            setTimeout(() => {
                renderSplitEditView();
            }, 10);
        }
    });
}

// ---------- Split Düzenle – Inline Hareket İşlemleri ----------

function changeExerciseSets(splitId, dayIdx, exIdx, delta) {
    const split = splits.find(s => s.id === splitId);
    if(!split) return;
    const ex = split.days[dayIdx].exercises[exIdx];
    ex.defaultSets = Math.max(1, (ex.defaultSets || 3) + delta);

    const label = document.getElementById(`sets-lbl-${splitId}-${dayIdx}-${exIdx}`);
    if(label) label.innerText = `${ex.defaultSets} set`;

    persistSplitEdit(split);
};

function removeExerciseFromSplit(splitId, dayIdx, exIdx) {
    const split = splits.find(s => s.id === splitId);
    if(!split) return;
    split.days[dayIdx].exercises.splice(exIdx, 1);
    persistSplitEdit(split);
    renderSplitEditView();
};

function openExercisePickerForSplit(splitId, dayIdx) {
    currentPickerDayId = `__split__${splitId}__day__${dayIdx}`;
    window.editModeForSplit = null;
    window.selectedExerciseForPicker = null;
    window.selectedSetsForPicker = 3;

    const modal = document.getElementById('modal-exercise-picker');
    const backdrop = document.getElementById('exercise-picker-backdrop');
    const content = document.getElementById('exercise-picker-content');
    const title = modal.querySelector('h2');
    if (title) title.innerText = "Hareket Ekle";
    
    if (modal) modal.classList.remove('hidden');
    
    setTimeout(() => {
        if (backdrop) backdrop.classList.remove('opacity-0');
        if (content) {
            content.classList.remove('translate-y-full');
            content.classList.add('translate-y-0');
        }
    }, 10);

    renderExercisePickerList('Tümü');

    const searchInput = document.getElementById('exercise-picker-search');
    if(searchInput) {
        searchInput.value = '';
        searchInput.oninput = (e) => {
            const activeBtn = document.querySelector('#exercise-picker-categories button[data-active="true"]');
            const cat = activeBtn ? activeBtn.getAttribute('data-category') : 'Tümü';
            renderExercisePickerList(cat, e.target.value);
        };
    }
};

function editExerciseForSplit(splitId, dayIdx, exIdx) {
    const split = splits.find(s => s.id === splitId);
    if (!split) return;
    const ex = split.days[dayIdx].exercises[exIdx];
    
    currentPickerDayId = `__split__${splitId}__day__${dayIdx}`;
    window.editModeForSplit = { splitId, dayIdx, exIdx };
    window.selectedExerciseForPicker = ex.name;
    window.selectedSetsForPicker = ex.defaultSets || ex.sets || 3;

    const countEl = document.getElementById('picker-set-count');
    if (countEl) countEl.innerText = window.selectedSetsForPicker;

    const modal = document.getElementById('modal-exercise-picker');
    const backdrop = document.getElementById('exercise-picker-backdrop');
    const content = document.getElementById('exercise-picker-content');
    const title = modal.querySelector('h2');
    if (title) title.innerText = "Hareket Düzenle";
    
    if (modal) modal.classList.remove('hidden');
    
    setTimeout(() => {
        if (backdrop) backdrop.classList.remove('opacity-0');
        if (content) {
            content.classList.remove('translate-y-full');
            content.classList.add('translate-y-0');
        }
    }, 10);
    renderExercisePickerList('Tümü');
}

window.adjustPickerSets = function(change) {
    window.selectedSetsForPicker = (window.selectedSetsForPicker || 3) + change;
    if(window.selectedSetsForPicker < 1) window.selectedSetsForPicker = 1;
    const el = document.getElementById('picker-set-count');
    if(el) el.innerText = window.selectedSetsForPicker;
};

window.commitSelectedExercise = function() {
    if(!window.selectedExerciseForPicker) {
        alert("Lütfen bir hareket seçin!");
        return;
    }
    
    if(!currentPickerDayId) return;

    if(currentPickerDayId.startsWith('__split__')) {
        const parts = currentPickerDayId.split('__');
        const splitId = parts[2];
        const dayIdx = parseInt(parts[4]);
        const split = splits.find(s => s.id === splitId);
        if(split) {
            if (window.editModeForSplit && window.editModeForSplit.exIdx !== undefined) {
                // Edit existing exercise
                const exIdx = window.editModeForSplit.exIdx;
                split.days[dayIdx].exercises[exIdx].defaultSets = window.selectedSetsForPicker;
                split.days[dayIdx].exercises[exIdx].sets = window.selectedSetsForPicker;
            } else {
                // Add new exercise
                split.days[dayIdx].exercises.push({
                    id: `e${Date.now()}_${Math.floor(Math.random()*1000)}`,
                    name: window.selectedExerciseForPicker,
                    sets: window.selectedSetsForPicker,
                    defaultSets: window.selectedSetsForPicker
                });
            }
            persistSplitEdit(split);
            closeExercisePickerModal();
            renderSplitView();
            if(typeof renderSplitEditView === 'function') renderSplitEditView();
        }
    } else {
        const day = newSplitDays.find(d => d.id === currentPickerDayId);
        if(day) {
            day.exercises.push({
                id: `e${Date.now()}_${Math.floor(Math.random()*1000)}`,
                name: window.selectedExerciseForPicker,
                sets: window.selectedSetsForPicker,
                defaultSets: window.selectedSetsForPicker
            });
            closeExercisePickerModal();
            if(typeof renderCreateSplitDays === 'function') renderCreateSplitDays();
        }
    }
};

window.handlePickerSelect = function(exName) {
    window.selectedExerciseForPicker = exName;
    const activeBtn = document.querySelector('#exercise-picker-categories button.bg-neon-purple');
    const cat = activeBtn ? activeBtn.getAttribute('data-category') : 'Tümü';
    const searchInput = document.getElementById('exercise-picker-search');
    renderExercisePickerList(cat, searchInput ? searchInput.value : '');
};

// Picker listesi render fonksiyonu içindeki onclick'i override et
function patchPickerListClick() {
    const list = document.getElementById('exercise-picker-list');
    if(!list) return;
    list.querySelectorAll('button').forEach(btn => {
        const oldClick = btn.onclick;
        btn.onclick = function() {
            const nameEl = btn.querySelector('.font-body-md');
            if(nameEl) handlePickerSelect(nameEl.textContent.trim());
            else if(oldClick) oldClick.call(this);
        };
    });
}

async function persistSplitEdit(split) {
    try {
        await setDoc(doc(db, "users", currentUid, "splits", split.id), split).catch(e => { console.error('DB Error:', e); alert('Veritabanı işlemi sırasında bir hata oluştu.'); throw e; });
        // Yerel listeyi de güncelle
        const idx = splits.findIndex(s => s.id === split.id);
        if(idx !== -1) splits[idx] = split;
    } catch(e) {
        console.error("Split kayıt hatası:", e);
    }
}



function addDayToNewSplit() {
    const dayCount = newSplitDays.length + 1;
    newSplitDays.push({
        id: `d${Date.now()}`,
        name: `Day ${dayCount}`,
        exercises: []
    });
    renderCreateSplitDays();
};


function updateNewDayName(index, val) {
    newSplitDays[index].name = val;
};

function removeDayFromNewSplit(index) {
    newSplitDays.splice(index, 1);
    renderCreateSplitDays();
};

function removeExerciseFromNewDay(dayIndex, exIndex) {
    newSplitDays[dayIndex].exercises.splice(exIndex, 1);
    renderCreateSplitDays();
};

function openExercisePicker(dayId) {
    currentPickerDayId = dayId;
    window.selectedExerciseForPicker = null;
    window.selectedSetsForPicker = 3;
    
    const modal = document.getElementById('modal-exercise-picker');
    const backdrop = document.getElementById('exercise-picker-backdrop');
    const content = document.getElementById('exercise-picker-content');
    
    if (modal) modal.classList.remove('hidden');
    
    setTimeout(() => {
        if (backdrop) backdrop.classList.remove('opacity-0');
        if (content) {
            content.classList.remove('translate-y-full');
            content.classList.add('translate-y-0');
        }
    }, 10);

    renderExercisePickerList('Tümü');

    const searchInput = document.getElementById('exercise-picker-search');
    if(searchInput) {
        searchInput.value = '';
        searchInput.oninput = (e) => {
            renderExercisePickerList('Tümü', e.target.value);
        };
    }
};

function closeExercisePickerModal() {
    const modal = document.getElementById('modal-exercise-picker');
    const backdrop = document.getElementById('exercise-picker-backdrop');
    const content = document.getElementById('exercise-picker-content');
    
    if (backdrop) backdrop.classList.add('opacity-0');
    if (content) {
        content.classList.remove('translate-y-0');
        content.classList.add('translate-y-full');
    }
    
    setTimeout(() => {
        if (modal) {
            modal.classList.add('hidden');
        }
        currentPickerDayId = null;
    }, 300);
};

window.closeExercisePickerModal = closeExercisePickerModal;

function filterPickerCategory(cat, btnElement) {
    const buttons = document.querySelectorAll('#exercise-picker-categories button');
    buttons.forEach(b => {
        b.className = "px-4 py-2 rounded-full font-bold text-sm bg-[#F0F2F8] text-gray-600 shadow-neumorphic whitespace-nowrap transition-all";
        b.removeAttribute('data-active');
    });
    
    if (!btnElement) {
        btnElement = Array.from(buttons).find(b => b.getAttribute('data-category') === cat);
    }
    
    if(btnElement) {
        btnElement.className = "px-4 py-2 rounded-full font-bold text-sm bg-silk-blue text-white shadow-md whitespace-nowrap transition-all";
        btnElement.setAttribute('data-active', 'true');
    }

    const searchInput = document.getElementById('exercise-picker-search');
    renderExercisePickerList(cat, searchInput ? searchInput.value : '');
};

function renderExercisePickerList(category, searchTerm = '') {
    const list = document.getElementById('exercise-picker-list');
    if (!list) return;
    list.innerHTML = '';

    if(!window.EXERCISE_MUSCLE_MAPPING) {
        list.innerHTML = '<p class="text-on-surface-variant p-4">Egzersiz verisi bulunamadı. Lütfen sayfayı yenileyin.</p>';
        return;
    }

    const exercises = Object.keys(window.EXERCISE_MUSCLE_MAPPING);
    let filtered = exercises;

    if(category !== 'Tümü') {
        const catMap = {
            'Göğüs': ['chest'],
            'Sırt': ['upper-back', 'lower-back'],
            'Omuz': ['deltoids'],
            'Bacak': ['quadriceps', 'hamstring', 'calves', 'gluteal'],
            'Biceps': ['biceps'],
            'Triceps': ['triceps'],
            'Karın': ['abs', 'obliques']
        };
        const targets = catMap[category] || [category.toLowerCase()];

        filtered = filtered.filter(exName => {
            const data = window.EXERCISE_MUSCLE_MAPPING[exName];
            if(!data) return false;
            return targets.some(t =>
                (data.primary && data.primary.includes(t)) ||
                (data.secondary && data.secondary.includes(t))
            );
        });
    }

    if(searchTerm.trim() !== '') {
        const term = searchTerm.toLowerCase();
        filtered = filtered.filter(ex => ex.toLowerCase().includes(term));
    }

    filtered.forEach(exName => {
        const isSelected = window.selectedExerciseForPicker === exName;
        
        // Get localized region
        let region = "Tüm Vücut";
        const mapObj = window.EXERCISE_MUSCLE_MAPPING[exName];
        if (mapObj && mapObj.primary && mapObj.primary.length > 0) {
            const raw = mapObj.primary[0];
            const mapTr = {
                'chest': 'Göğüs', 'upper-back': 'Sırt', 'deltoids': 'Omuz', 'triceps': 'Triceps', 'biceps': 'Biceps',
                'glutes': 'Kalça', 'quadriceps': 'Ön Bacak', 'hamstrings': 'Arka Bacak', 'calves': 'Kalf', 'core': 'Karın',
                'forearms': 'Ön Kol', 'traps': 'Trapez'
            };
            region = mapTr[raw] || raw;
        }

        const btn = document.createElement('div');
        
        if (isSelected) {
            btn.className = "w-full p-4 rounded-2xl bg-[#F0F2F8] shadow-neumorphic-inset flex items-center justify-between transition-colors";
            btn.innerHTML = `
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-4">
                    <span class="material-symbols-rounded text-silk-blue text-[20px] shrink-0" style="font-variation-settings: 'FILL' 1;">check_circle</span>
                    <div class="flex flex-col truncate min-w-0">
                        <span class="font-bold text-[15px] text-gray-800 truncate">${escapeHtml(exName)}</span>
                        <span class="text-[12px] font-bold text-silk-blue truncate">${escapeHtml(region)}</span>
                    </div>
                </div>
                <div class="shrink-0 bg-[#F0F2F8] shadow-neumorphic rounded-full px-3 py-1">
                    <span class="text-[11px] font-bold text-silk-blue">Seçili</span>
                </div>
            `;
        } else {
            btn.className = "w-full p-4 rounded-2xl bg-[#F0F2F8] shadow-neumorphic flex items-center justify-between active:scale-[0.99] transition-transform cursor-pointer";
            btn.innerHTML = `
                <div class="flex flex-col truncate min-w-0 flex-1 pr-4">
                    <span class="font-bold text-gray-800 text-[15px] truncate">${escapeHtml(exName)}</span>
                    <span class="text-[12px] font-semibold text-gray-500 truncate">${escapeHtml(region)}</span>
                </div>
                <div class="w-8 h-8 rounded-full bg-[#F0F2F8] shadow-neumorphic flex items-center justify-center shrink-0 text-silk-blue">
                    <span class="material-symbols-rounded text-[18px]">add</span>
                </div>
            `;
            btn.onclick = () => window.handlePickerSelect(exName);
        }
        
        list.appendChild(btn);
    });
}

async function saveNewSplit() {
    const nameInput = document.getElementById('create-split-name-input').value.trim();
    if(!nameInput) {
        alert("Lütfen split adı girin.");
        return;
    }

    if(newSplitDays.length === 0) {
        alert("En az bir gün eklemelisiniz.");
        return;
    }

    const saveBtn = document.getElementById('create-split-save-btn');
    saveBtn.disabled = true;
    saveBtn.innerText = "Kaydediliyor...";

    try {

        const newSplit = {
            id: newSplitId,
            name: nameInput,
            days: newSplitDays,
            createdAt: new Date().toISOString()
        };

        await setDoc(doc(db, "users", currentUid, "splits", newSplitId), newSplit).catch(e => { console.error('DB Error:', e); alert('Veritabanı işlemi sırasında bir hata oluştu.'); throw e; });

        const existingIdx = splits.findIndex(s => s.id === newSplitId);
        if (existingIdx !== -1) {
            splits[existingIdx] = newSplit;
        } else {
            splits.push(newSplit);
        }

        if(splits.length === 1 || !activeSplitId) {
            activeSplitId = newSplitId;
            await setDoc(doc(db, "users", currentUid), {
                activeSplitId: newSplitId
            }, { merge: true });
            localStorage.setItem(`miz_activeSplit_${currentUid}`, newSplitId);
        }

        renderSplitEditView();

        if(typeof renderSplitView === 'function') {
            renderSplitView();
        }

    } catch(e) {
        console.error("Error saving new split", e);
        alert("Kaydedilirken hata oluştu.");
    } finally {
        saveBtn.disabled = false;
        saveBtn.innerText = "Kaydet";
    }
};

function openSplitModal() {
    const modal = document.getElementById('modal-split-change');
    const optionsContainer = document.getElementById('split-modal-options');

    if(!modal || !optionsContainer) return;

    optionsContainer.innerHTML = '';
    tempSelectedSplitId = activeSplitId;

    splits.forEach(split => {
        const isAct = split.id === activeSplitId;
        const div = document.createElement('div');
        div.className = `flex flex-col bg-[#F0F2F8] p-4 rounded-2xl active:scale-[0.99] transition-transform mb-4 ${isAct ? 'ring-2 ring-[#4A90E2]' : ''}`;
        div.style.cssText = `background-color: #F0F2F8; box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255, 255, 255, 0.7)`;

        div.innerHTML = `
            <div class="flex items-center justify-between mb-2" data-action="selectSplit" data-split-id="${escapeHtml(split.id)}">
                <div>
                    <div class="font-title-md text-on-surface font-bold">${escapeHtml(split.name)}</div>
                    <div class="font-label-sm text-on-surface-variant">${split.days ? split.days.length : 0} Gün</div>
                </div>
                ${isAct ? '<span class="material-symbols-rounded text-neon-blue">check_circle</span>' : '<span class="material-symbols-rounded text-outline">radio_button_unchecked</span>'}
            </div>
            <div class="flex justify-end gap-2 mt-2 pt-2 border-t border-none shadow-neo-inset p-2 rounded">
                <button data-action="openEditSplitView" data-split-id="${escapeHtml(split.id)}" class="p-2 rounded-full text-neon-blue hover:bg-gradient-to-r from-neon-purple to-neon-blue-container/20 transition-colors flex items-center justify-center">
                    <span class="material-symbols-rounded text-sm">edit</span>
                </button>
                <button data-action="deleteSplit" data-split-id="${escapeHtml(split.id)}" class="p-2 rounded-full text-error hover:bg-error-container/20 transition-colors flex items-center justify-center">
                    <span class="material-symbols-rounded text-sm">delete</span>
                </button>
            </div>
        `;
        optionsContainer.appendChild(div);
    });

    modal.classList.remove('hidden');
};

function closeSplitModal() {
    const modal = document.getElementById('modal-split-change');
    if(modal) modal.classList.add('hidden');
}
window.closeSplitModal = closeSplitModal;

let tempSelectedSplitId = null;
function selectSplit(splitId) {
    tempSelectedSplitId = splitId;
    const optionsContainer = document.getElementById('split-modal-options');
    Array.from(optionsContainer.children).forEach((child, index) => {
        const split = splits[index];
        const isSel = split.id === tempSelectedSplitId;
        child.className = `flex flex-col p-4 rounded-[32px] border ${isSel ? 'border-none shadow-neo-inset bg-gradient-to-r from-neon-purple to-neon-blue-container/10' : 'border-none bg-background shadow-neo'} cursor-pointer hover:bg-background shadow-neo-high transition-colors`;
        const icon = child.querySelector('.material-symbols-rounded.text-neon-blue, .material-symbols-rounded.text-outline');
        if(icon) {
            icon.className = `material-symbols-rounded ${isSel ? 'text-neon-blue' : 'text-outline'}`;
            icon.innerText = isSel ? 'check_circle' : 'radio_button_unchecked';
        }
    });
};

async function applySplitSelection() {
    if(!tempSelectedSplitId) return;
    activeSplitId = tempSelectedSplitId;

    try {
        await setDoc(doc(db, "users", currentUid), {
            activeSplitId: activeSplitId
        }, { merge: true });
        localStorage.setItem(`miz_activeSplit_${currentUid}`, activeSplitId);

        if (typeof renderSplitEditView === 'function') renderSplitEditView();
        if (typeof renderSplitView === 'function') renderSplitView();

        // Notify dashboard of the split change so it doesn't revert
        if (callback) {
            const activeSplit = splits.find(s => s.id === activeSplitId);
            const activeSplitName = activeSplit ? activeSplit.name : "Yapılmadı";
            callback(window._miz_last_workout_logs || [], activeSplitName);
        }

        closeSplitModal();
    } catch(e) {
        console.error(e);
        alert("Split seçimi kaydedilemedi.");
    }
};

window.openEditSplitView = function(splitId) {
    const split = splits.find(s => s.id === splitId);
    if(!split) return;

    if (window.closeSplitModal) closeSplitModal();

    window.editingSplitId = splitId;

    const nameInput = document.getElementById('new-split-name-input');
    const noteInput = document.getElementById('new-split-note-input');
    if (nameInput) nameInput.value = split.name || '';
    if (noteInput) noteInput.value = split.note || '';

    const modalTitle = document.querySelector('#new-split-content h2');
    if (modalTitle) modalTitle.innerText = "Programı Düzenle";

    if (window.openNewSplitModal) window.openNewSplitModal(true);
};

window.deleteSplit = deleteSplit;
async function deleteSplit(splitId) {
    if(!confirm("Bu split'i silmek istediğinize emin misiniz?")) return;

    try {
        await deleteDoc(doc(db, "users", currentUid, "splits", splitId)).catch(e => { console.error('DB Error:', e); alert('Veritabanı işlemi sırasında bir hata oluştu.'); throw e; });
        splits = splits.filter(s => s.id !== splitId);

        if(activeSplitId === splitId) {
            activeSplitId = splits.length > 0 ? splits[0].id : null;
            if(activeSplitId) {
                await setDoc(doc(db, "users", currentUid), { activeSplitId }, { merge: true }).catch(e => { console.error('DB Error:', e); alert('Veritabanı işlemi sırasında bir hata oluştu.'); throw e; });
                localStorage.setItem(`miz_activeSplit_${currentUid}`, activeSplitId);
            } else {
                await setDoc(doc(db, "users", currentUid), { activeSplitId: deleteField() }, { merge: true }).catch(e => { console.error('DB Error:', e); alert('Veritabanı işlemi sırasında bir hata oluştu.'); throw e; });
                localStorage.removeItem(`miz_activeSplit_${currentUid}`);
            }
        }

        if (typeof renderSplitEditView === 'function') renderSplitEditView();
        if (typeof renderSplitView === 'function') renderSplitView();

        const modal = document.getElementById('modal-split-change');
        if(modal && !modal.classList.contains('hidden')) {
            openSplitModal();
        }

    } catch(e) {
        console.error(e);
        alert("Silme işlemi başarısız.");
    }
};

// ==========================================
// STRETCHING & CORE PLACEHOLDER VIEWS
// ==========================================


// ==========================================
// STRETCH SESSIONS
// ==========================================


function openAddSessionModal(isEdit = false) {
    if (!isEdit) {
        editingSessionId = null;
        sessionDraftMovements = [];
        document.getElementById('session-name').value = '';
        document.getElementById('session-modal-title').textContent = 'Yeni Seans';
    }
    renderSessionMovementPicker();
    renderSessionOrderedList();

    const modal = document.getElementById('addStretchSessionModal');
    const content = document.getElementById('addStretchSessionModalContent');
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        content.classList.remove('translate-y-full');
    }, 10);
}

function closeAddSessionModal() {
    const modal = document.getElementById('addStretchSessionModal');
    const content = document.getElementById('addStretchSessionModalContent');
    modal.classList.add('opacity-0');
    content.classList.add('translate-y-full');
    setTimeout(() => modal.classList.add('hidden'), 300);
}

function renderSessionMovementPicker() {
    const picker = document.getElementById('session-movement-picker');
    if (!picker) return;
    const all = getAllStretchMovements();
    if (all.length === 0) {
        picker.innerHTML = `<p class="text-center text-on-surface-variant font-body-sm py-2">Önce Hareketler sekmesinden hareket ekleyin.</p>`;
        return;
    }
    picker.innerHTML = all.map(m => {
        const selected = sessionDraftMovements.some(d => d.id === m.id);
        return `
        <button data-action="toggleSessionMovement" data-move-id="${m.id}"
            class="flex items-center gap-3 p-2 rounded-lg transition-colors text-left w-full ${selected ? 'bg-gradient-to-r from-neon-purple to-neon-blue/10 border border-primary/30' : 'hover:bg-background shadow-neo-low'}">
            <div class="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 bg-background shadow-neo-highest">
                ${m.imageBase64 ? `<img src="${m.imageBase64}" class="w-full h-full object-cover" alt="${escapeHtml(m.name)}"/>` : ''}
            </div>
            <span class="flex-1 font-body-md text-body-md text-on-surface truncate">${escapeHtml(m.name)}</span>
            <span class="material-symbols-rounded text-[18px] ${selected ? 'text-neon-blue' : 'text-outline-variant'}" style="font-variation-settings: 'FILL' ${selected ? 1 : 0};">
                ${selected ? 'check_circle' : 'radio_button_unchecked'}
            </span>
        </button>`;
    }).join('');
}

function toggleSessionMovement(id) {
    const all = getAllStretchMovements();
    const move = all.find(m => m.id === id);
    if (!move) return;
    const idx = sessionDraftMovements.findIndex(d => d.id === id);
    if (idx === -1) {
        sessionDraftMovements.push({ id: move.id, name: move.name, duration: move.duration, imageBase64: move.imageBase64 || null });
    } else {
        sessionDraftMovements.splice(idx, 1);
    }
    renderSessionMovementPicker();
    renderSessionOrderedList();
}

function removeSessionMovement(id) {
    sessionDraftMovements = sessionDraftMovements.filter(d => d.id !== id);
    renderSessionMovementPicker();
    renderSessionOrderedList();
}

function renderSessionOrderedList() {
    const list = document.getElementById('session-ordered-list');
    const hint = document.getElementById('session-empty-hint');
    const durationEl = document.getElementById('session-total-duration');
    if (!list) return;

    if (sessionDraftMovements.length === 0) {
        list.innerHTML = `<p id="session-empty-hint" class="text-center text-on-surface-variant font-body-sm py-3">Yukarıdan hareket seçin</p>`;
        if (durationEl) durationEl.textContent = '0 dk';
        return;
    }

    list.innerHTML = sessionDraftMovements.map((m, i) => `
        <div class="flex items-center gap-3 bg-background shadow-neo-low rounded-lg p-2 cursor-grab active:cursor-grabbing session-drag-item"
            draggable="true" data-drag-idx="${i}">
            <span class="material-symbols-rounded text-outline text-[20px] select-none touch-none">drag_indicator</span>
            <div class="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 bg-background shadow-neo-highest">
                ${m.imageBase64 ? `<img src="${m.imageBase64}" class="w-full h-full object-cover" alt="${escapeHtml(m.name)}"/>` : ''}
            </div>
            <span class="flex-1 font-body-md text-body-md text-on-surface truncate">${escapeHtml(m.name)}</span>
            <span class="font-label-sm text-label-sm text-on-surface-variant">${m.duration}s</span>
            <button data-action="removeSessionMovement" data-move-id="${m.id}" class="text-on-surface-variant hover:text-error transition-colors p-1 rounded-full">
                <span class="material-symbols-rounded text-[18px]">close</span>
            </button>
        </div>
    `).join('');

    // Total duration
    const total = sessionDraftMovements.reduce((acc, m) => acc + (parseInt(m.duration) || 0), 0);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    if (durationEl) durationEl.textContent = mins > 0 ? `${mins} dk ${secs > 0 ? secs + ' sn' : ''}` : `${secs} sn`;

    initSessionDrag(list);
}

function initSessionDrag(list) {
    let dragIdx = null;
    list.querySelectorAll('.session-drag-item').forEach(item => {
        item.addEventListener('dragstart', (e) => {
            dragIdx = parseInt(item.getAttribute('data-drag-idx'));
            item.classList.add('opacity-50');
            e.dataTransfer.effectAllowed = 'move';
        });
        item.addEventListener('dragend', () => item.classList.remove('opacity-50'));
        item.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
        });
        item.addEventListener('drop', (e) => {
            e.preventDefault();
            const targetIdx = parseInt(item.getAttribute('data-drag-idx'));
            if (dragIdx === null || dragIdx === targetIdx) return;
            const moved = sessionDraftMovements.splice(dragIdx, 1)[0];
            sessionDraftMovements.splice(targetIdx, 0, moved);
            dragIdx = null;
            renderSessionOrderedList();
        });
    });
}


function _playFinishBeep() {
    // Triple ascending beep on movement finish
    _playBeep(660, 0.15, 0.3);
    setTimeout(() => _playBeep(784, 0.15, 0.35), 180);
    setTimeout(() => _playBeep(1046, 0.25, 0.4), 360);
}


function _spLoadMovement(idx) {
    const m = _spMovements[idx];
    if (!m) return;

    _spTotalTime = parseInt(m.duration) || 30;
    _spTimeLeft = _spTotalTime;

    // Image
    const img = document.getElementById('stretch-player-image');
    const placeholder = document.getElementById('stretch-player-image-placeholder');
    if (m.imageBase64) {
        img.src = m.imageBase64;
        img.classList.remove('hidden');
        placeholder.classList.add('hidden');
    } else {
        img.src = '';
        img.classList.add('hidden');
        placeholder.classList.remove('hidden');
    }

    // Name
    document.getElementById('stretch-player-name').textContent = m.name;

    // Counter
    document.getElementById('stretch-player-counter').textContent = `${idx + 1} / ${_spMovements.length}`;

    // Progress strip
    _spRenderProgressStrip(idx);

    // Timer display
    _spUpdateTimerUI();

    _playBeep(660, 0.15, 0.3);
    setTimeout(() => _playBeep(784, 0.15, 0.35), 180);
    setTimeout(() => _playBeep(1046, 0.25, 0.4), 360);
}

function _spRenderProgressStrip(currentIdx) {}

function _spUpdateTimerUI() {
    const timeEl = document.getElementById('stretch-player-time');
    if (timeEl) {
        let dispTime = _spTimeLeft;
        const m = Math.floor(dispTime / 60);
        const s = dispTime % 60;
        timeEl.textContent = m > 0 ? `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}` : s.toString().padStart(2, '0');
    }

    const bar = document.getElementById('stretch-player-progress-bar');
    if (bar && _spMovements && _spMovements.length > 0) {
        let html = '';
        const total = _spMovements.length;
        for (let i = 0; i < total; i++) {
            if (i < _spIdx) {
                html += `<div class="h-1 flex-1 rounded-full bg-surface-variant overflow-hidden"><div class="h-full bg-primary w-full rounded-full"></div></div>`;
            } else if (i === _spIdx) {
                const totalDur = parseInt(_spMovements[i].duration) || 30;
                const passed = totalDur - _spTimeLeft;
                const pct = Math.max(0, Math.min(100, (passed / totalDur) * 100));
                html += `<div class="h-1 flex-1 rounded-full bg-surface-variant overflow-hidden"><div class="h-full bg-primary rounded-full transition-all duration-1000 ease-linear" style="width: ${pct}%"></div></div>`;
            } else {
                html += `<div class="h-1 flex-1 rounded-full bg-surface-variant overflow-hidden"></div>`;
            }
        }
        bar.innerHTML = html;
    }
}

function _spStartTimer() {
    _spStopTimer();
    _spPaused = false;
    const pauseIcon = document.getElementById('stretch-player-pause-icon');
    if (pauseIcon) pauseIcon.textContent = 'pause';

    _spInterval = setInterval(() => {
        if (_spPaused) return;
        _spTimeLeft--;
        _spUpdateTimerUI();

        if (_spTimeLeft <= 0) {
            _spStopTimer();
            _playFinishBeep();
            // Move to next or end session
            setTimeout(() => stretchPlayerGoNext(false), 600);
        }
    }, 1000);
}

function _spStopTimer() {
    if (_spInterval) {
        clearInterval(_spInterval);
        _spInterval = null;
    }
}


// ==========================================
// CORE PLAYER ENGINE
// ==========================================

let _cpTimeLeft = 0;
let _cpTotalTime = 0;
let _cpInterval = null;


function _cpLoadMovement(idx) {
    const move = _cpMovements[idx];
    if (!move) return;

    _cpTotalTime = parseInt(move.duration) || 30;
    _cpTimeLeft = _cpTotalTime;

    const imgEl = document.getElementById('core-player-image');
    const placeholder = document.getElementById('core-player-image-placeholder');
    if (move.imageBase64) {
        imgEl.src = move.imageBase64;
        imgEl.classList.remove('hidden');
        placeholder.classList.add('hidden');
    } else {
        imgEl.classList.add('hidden');
        imgEl.src = "";
        placeholder.classList.remove('hidden');
    }

    document.getElementById('core-player-name').textContent = move.name;
    document.getElementById('core-player-counter').textContent = `${idx + 1} / ${_cpMovements.length}`;

    _cpRenderProgressStrip(idx);

    _playBeep(660, 0.15, 0.3);
    setTimeout(() => _playBeep(784, 0.15, 0.35), 180);
    setTimeout(() => _playBeep(1046, 0.25, 0.4), 360);
}

function _cpRenderProgressStrip(currentIdx) {}

function _cpUpdateTimerUI() {
    const timeEl = document.getElementById('core-player-time');
    if (timeEl) {
        let dispTime = _cpTimeLeft;
        const m = Math.floor(dispTime / 60);
        const s = dispTime % 60;
        timeEl.textContent = m > 0 ? `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}` : s.toString().padStart(2, '0');
    }

    const bar = document.getElementById('core-player-progress-bar');
    if (bar && _cpMovements && _cpMovements.length > 0) {
        let html = '';
        const total = _cpMovements.length;
        for (let i = 0; i < total; i++) {
            if (i < _cpIdx) {
                html += `<div class="h-1 flex-1 rounded-full bg-surface-variant overflow-hidden"><div class="h-full bg-primary w-full rounded-full"></div></div>`;
            } else if (i === _cpIdx) {
                const totalDur = parseInt(_cpMovements[i].duration) || 30;
                const passed = totalDur - _cpTimeLeft;
                const pct = Math.max(0, Math.min(100, (passed / totalDur) * 100));
                html += `<div class="h-1 flex-1 rounded-full bg-surface-variant overflow-hidden"><div class="h-full bg-primary rounded-full transition-all duration-1000 ease-linear" style="width: ${pct}%"></div></div>`;
            } else {
                html += `<div class="h-1 flex-1 rounded-full bg-surface-variant overflow-hidden"></div>`;
            }
        }
        bar.innerHTML = html;
    }
}

function _cpStartTimer() {
    _cpStopTimer();
    _cpPaused = false;
    const pauseIcon = document.getElementById('core-player-pause-icon');
    if (pauseIcon) pauseIcon.textContent = 'pause';

    _cpInterval = setInterval(() => {
        if (_cpPaused) return;
        _cpTimeLeft--;
        _cpUpdateTimerUI();

        if (_cpTimeLeft <= 0) {
            _cpStopTimer();
            _playFinishBeep();
            setTimeout(() => corePlayerGoNext(false), 600);
        }
    }, 1000);
}

function _cpStopTimer() {
    if (_cpInterval) {
        clearInterval(_cpInterval);
        _cpInterval = null;
    }
}

function _cpPauseToggle() {
    _cpPaused = !_cpPaused;
    const pauseIcon = document.getElementById('core-player-pause-icon');
    if (pauseIcon) pauseIcon.textContent = _cpPaused ? 'play_arrow' : 'pause';
}


// category grid logic for Add Core Sheet
document.addEventListener('DOMContentLoaded', () => {
    const catBtns = document.querySelectorAll('#coreCategoryGrid .category-select-btn');
    catBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // Remove active from all
            catBtns.forEach(b => {
                b.classList.remove('border-primary', 'text-primary', 'bg-primary/5');
            });
            // Add to clicked
            btn.classList.add('border-primary', 'text-primary', 'bg-primary/5');
            document.getElementById('newCoreCategory').value = btn.getAttribute('data-cat');
        });
    });
});


// --- Global Exports for Inline HTML Handlers ---


// --- Stretch Add/Edit Bottom Sheet Functions ---


// Window Exports


// category grid logic for Add Stretch Sheet
document.addEventListener('DOMContentLoaded', () => {
    const stretchCatBtns = document.querySelectorAll('#newStretchCategoryOptions .category-select-btn');
    stretchCatBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // Remove active from all
            stretchCatBtns.forEach(b => {
                b.classList.remove('neo-inset', 'text-primary', 'border-primary/20');
                b.classList.add('neo-surface', 'text-on-surface-variant');
            });
            // Add to clicked
            btn.classList.add('neo-inset', 'text-primary', 'border-primary/20');
            btn.classList.remove('neo-surface', 'text-on-surface-variant');
            document.getElementById('newStretchCategory').value = btn.getAttribute('data-cat');
        });
    });
});


// --- Session Builder Logic ---
let currentSessionExercises = [];
let sessionSortableInstance = null;

function openCreateSessionSheet(type) {
    currentSessionType = type;
    currentSessionExercises = [];

    document.getElementById('newSessionName').value = '';
    document.getElementById('sessionSearchInput').value = '';

    const title = document.getElementById('create-session-title');
    title.textContent = type === 'core' ? 'Core Seansı Oluştur' : 'Esneme Seansı Oluştur';

    renderSessionAvailableExercises();
    renderSessionSelectedExercises();

    const sheet = document.getElementById('create-session-bottom-sheet');
    const sheetContent = document.getElementById('create-session-bottom-sheet-content');

    sheet.classList.remove('pointer-events-none');
    sheet.classList.remove('opacity-0');
    sheet.classList.add('opacity-100');

    setTimeout(() => {
        sheetContent.classList.remove('translate-y-full');
        sheetContent.classList.add('translate-y-0');

        // Init sortable if not already init
        if (!sessionSortableInstance && typeof Sortable !== 'undefined') {
            const el = document.getElementById('session-selected-exercises');
            sessionSortableInstance = new Sortable(el, {
                animation: 150,
                handle: '.drag-handle',
                ghostClass: 'opacity-50',
                onEnd: function (evt) {
                    // Update array order based on DOM
                    const itemEl = evt.item;
                    const newIndex = evt.newIndex;
                    const oldIndex = evt.oldIndex;

                    const movedItem = currentSessionExercises.splice(oldIndex, 1)[0];
                    currentSessionExercises.splice(newIndex, 0, movedItem);
                }
            });
        }
    }, 50);
}

function closeCreateSessionSheet() {
    const sheet = document.getElementById('create-session-bottom-sheet');
    const sheetContent = document.getElementById('create-session-bottom-sheet-content');

    sheetContent.classList.remove('translate-y-0');
    sheetContent.classList.add('translate-y-full');

    setTimeout(() => {
        sheet.classList.add('opacity-0');
        sheet.classList.remove('opacity-100');
        sheet.classList.add('pointer-events-none');
    }, 300);
}

function closeCreateSessionSheetOnOutsideClick(event) {
    if (event.target.id === 'create-session-bottom-sheet') {
        closeCreateSessionSheet();
    }
}

function renderSessionAvailableExercises() {
    const container = document.getElementById('session-available-exercises');
    const searchTerm = document.getElementById('sessionSearchInput').value.toLowerCase();

    let sourceArray = [];
    if (currentSessionType === 'core') {
        sourceArray = [...defaultCores, ...(typeof cores !== 'undefined' ? cores : [])];
    } else {
        sourceArray = [...DEFAULT_STRETCHES, ...(typeof stretches !== 'undefined' ? stretches : [])];
    }

    // Sort alphabetically
    sourceArray.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'tr'));

    let html = '';
    let hasMatch = false;

    sourceArray.forEach(ex => {
        if (ex.name && ex.name.toLowerCase().includes(searchTerm)) {
            hasMatch = true;
            // Determine image
            let imgHtml = '';
            if (ex.imageBase64) {
                imgHtml = `<img src="${escapeHtml(ex.imageBase64)}" class="w-10 h-10 rounded-xl object-cover">`;
            } else {
                imgHtml = `<div class="w-10 h-10 rounded-xl bg-surface-container-highest flex items-center justify-center text-primary font-bold text-xs">${escapeHtml(ex.name.substring(0,2).toUpperCase())}</div>`;
            }

            // Pass entire exercise as JSON to avoid complex string parsing
            const exJson = encodeURIComponent(JSON.stringify(ex));

            html += `
            <div class="flex items-center justify-between p-3 neo-surface rounded-2xl mb-2">
                <div class="flex items-center gap-3">
                    ${imgHtml}
                    <div>
                        <div class="font-bold text-sm text-on-surface">${escapeHtml(ex.name)}</div>
                        <div class="text-xs text-on-surface-variant">${escapeHtml(ex.duration)}s • ${escapeHtml(ex.category)}</div>
                    </div>
                </div>
                <button onclick="addExerciseToSession('${exJson}')" class="w-8 h-8 flex items-center justify-center rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors">
                    <span class="material-symbols-rounded text-sm">add</span>
                </button>
            </div>`;
        }
    });

    if (!hasMatch) {
        html = '<div class="text-center text-on-surface-variant text-sm py-4">Sonuç bulunamadı.</div>';
    }
    container.innerHTML = html;
}

function filterSessionAvailableExercises() {
    renderSessionAvailableExercises();
}

function addExerciseToSession(exJsonStr) {
    try {
        const ex = JSON.parse(decodeURIComponent(exJsonStr));
        // Generate a unique instance ID so same exercise can be added twice
        const instanceId = 'inst_' + Math.random().toString(36).substr(2, 9);

        currentSessionExercises.push({
            instanceId,
            id: ex.id || null,
            name: ex.name,
            duration: ex.duration,
            category: ex.category,
            isDefault: ex.isDefault,
            imageBase64: ex.imageBase64 || null
        });

        renderSessionSelectedExercises();
    } catch(err) {
        console.error("Error adding exercise:", err);
    }
}

function removeExerciseFromSession(instanceId) {
    currentSessionExercises = currentSessionExercises.filter(ex => ex.instanceId !== instanceId);
    renderSessionSelectedExercises();
}

function renderSessionSelectedExercises() {
    const container = document.getElementById('session-selected-exercises');

    if (currentSessionExercises.length === 0) {
        container.innerHTML = `<div class="text-center text-on-surface-variant text-sm py-4 italic" id="session-empty-state">Henüz hareket seçilmedi.<br>Aşağıdan seçerek ekleyebilirsiniz.</div>`;
        return;
    }

    let html = '';
    currentSessionExercises.forEach(ex => {
        let imgHtml = '';
        if (ex.imageBase64) {
            imgHtml = `<img src="${escapeHtml(ex.imageBase64)}" class="w-8 h-8 rounded-lg object-cover">`;
        } else {
            imgHtml = `<div class="w-8 h-8 rounded-lg bg-surface-container-highest flex items-center justify-center text-primary font-bold text-[10px]">${escapeHtml(ex.name.substring(0,2).toUpperCase())}</div>`;
        }

        html += `
        <div class="flex items-center justify-between p-2 bg-surface rounded-xl border border-outline-variant/30" data-id="${escapeHtml(ex.instanceId)}">
            <div class="flex items-center gap-3">
                <div class="drag-handle cursor-grab active:cursor-grabbing text-on-surface-variant/50 hover:text-on-surface-variant p-1">
                    <span class="material-symbols-rounded text-lg select-none touch-none">drag_indicator</span>
                </div>
                ${imgHtml}
                <div>
                    <div class="font-bold text-sm text-on-surface leading-tight">${escapeHtml(ex.name)}</div>
                    <div class="text-[10px] text-on-surface-variant">${escapeHtml(ex.duration)}s</div>
                </div>
            </div>
            <button onclick="removeExerciseFromSession('${escapeHtml(ex.instanceId)}')" class="p-2 text-error/70 hover:text-error transition-colors rounded-full hover:bg-error-container/50">
                <span class="material-symbols-rounded text-sm">remove</span>
            </button>
        </div>`;
    });

    container.innerHTML = html;
}

async function saveSession() {
    const name = document.getElementById('newSessionName').value.trim();
    if (!name) {
        alert("Lütfen seans adı girin.");
        return;
    }
    if (currentSessionExercises.length === 0) {
        alert("Lütfen seansa en az bir hareket ekleyin.");
        return;
    }

    const sessionData = {
        name,
        type: currentSessionType,
        movements: currentSessionExercises,
        createdAt: serverTimestamp()
    };

    try {
        const collectionName = currentSessionType === 'core' ? 'coreSessions' : 'stretchSessions';
        const sessionsRef = collection(db, "users", auth.currentUser.uid, collectionName);
        await addDoc(sessionsRef, sessionData);
        closeCreateSessionSheet();
        alert("Seans başarıyla kaydedildi!");
    } catch(err) {
        console.error("Error saving session:", err);
        alert("Kaydedilirken hata oluştu.");
    }
}


window.toggleMizAccordion = function(headerElement, key, type, event) {
    // Global drag lock: SortableJS fires a synthetic click after drag ends;
    // _isDragging stays true for 300ms after drag to swallow that event.
    if (_isDragging) return;

    const parent = headerElement.parentElement;

    // Prevent accordion from opening/closing during a drag operation
    if (parent.classList.contains('ex-sortable-ghost') || 
        parent.classList.contains('day-sortable-ghost') ||
        parent.classList.contains('sortable-drag') || 
        parent.classList.contains('sortable-chosen')) {
        return;
    }

    if (event && (event.target.closest('button') || event.target.closest('.drag-handle') || event.target.closest('.day-drag-handle'))) {
        return;
    }
    
    parent.classList.toggle('expanded');

    // Update state sets
    let stateSet;
    if (type === 'split') stateSet = _openSplitAccordions;
    else if (type === 'day') stateSet = _openDayAccordions;
    else if (type === 'ex') stateSet = _openExAccordions;

    if (stateSet) {
        if (parent.classList.contains('expanded')) {
            stateSet.add(key);
        } else {
            stateSet.delete(key);
        }
    }

    const content = headerElement.nextElementSibling;
    if (parent.classList.contains('expanded')) {
        content.classList.add("expanded");
        content.style.maxHeight = content.scrollHeight + 500 + "px";
    } else {
        content.classList.remove("expanded");
        content.style.maxHeight = null;
    }

    updateMizParentHeights(parent);
};

window.updateMizParentHeights = function(element) {
    let current = element.parentElement;
    while (current) {
        if (current.classList.contains('accordion-content') && current.style.maxHeight) {
             current.style.maxHeight = current.scrollHeight + 500 + "px";
        }
        current = current.parentElement;
    }
};

async function addDayToExistingSplit(splitId) {
    if(!auth.currentUser) return;
    const splitIndex = splits.findIndex(s => s.id === splitId);
    if(splitIndex === -1) return;

    const split = splits[splitIndex];
    const newDay = {
        id: 'day_' + Date.now(),
        name: `Gün ${split.days.length + 1}`,
        exercises: []
    };
    split.days.push(newDay);

    try {
        const docRef = doc(db, "users", auth.currentUser.uid, "splits", splitId);
        await updateDoc(docRef, {
            days: split.days,
            updatedAt: serverTimestamp()
        });

        // Ensure the split and the new day accordions are open so user sees it
        _openSplitAccordions.add(splitId);
        _openDayAccordions.add(`${splitId}-${split.days.length - 1}`);

        renderSplitEditView();
    } catch(err) {
        console.error("Error adding day:", err);
        alert("Gün eklenirken bir hata oluştu.");
    }
}

async function removeDayFromSplit(splitId, dayIdx) {
    if(!auth.currentUser) return;
    const splitIndex = splits.findIndex(s => s.id === splitId);
    if(splitIndex === -1) return;

    if(!confirm("Bu günü silmek istediğinize emin misiniz?")) return;

    const split = splits[splitIndex];
    split.days.splice(dayIdx, 1);

    try {
        const docRef = doc(db, "users", auth.currentUser.uid, "splits", splitId);
        await updateDoc(docRef, {
            days: split.days,
            updatedAt: serverTimestamp()
        });

        renderSplitEditView();
    } catch(err) {
        console.error("Error removing day:", err);
        alert("Gün silinirken bir hata oluştu.");
    }
}


window.updateSplitDayName = function(splitId, dayIdx, newName) {
    const split = splits.find(s => s.id === splitId);
    if(split && split.days[dayIdx]) {
        split.days[dayIdx].name = newName;
        persistSplitEdit(split);
    }
};


// Old modal-split functions (openSimpleNewSplitModal, closeSimpleNewSplitModal, saveSimpleNewSplit) have been removed.

// ==========================================
// PROGRESS (İLERLEME) VIEW LOGIC
// ==========================================

let globalProgressIndex = null;
let currentProgressFilter = 'Tümü';
let currentProgressSearch = '';

window.loadProgressIndex = async function() {
    if (!currentUid || !db) return;
    try {
        const { doc, getDoc } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');
        const docRef = doc(db, "users", currentUid, "summary", "exerciseProgressIndex");
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists()) {
            globalProgressIndex = docSnap.data();
        } else {
            globalProgressIndex = {
                trackedExerciseCount: 0,
                totalSessions: 0,
                volumeChangePercent: 0,
                exercises: []
            };
        }
        
        // Update Summary Cards
        document.getElementById('prog-stat-tracked').textContent = globalProgressIndex.trackedExerciseCount || 0;
        document.getElementById('prog-stat-sessions').textContent = globalProgressIndex.totalSessions || 0;
        
        const volChange = globalProgressIndex.volumeChangePercent || 0;
        const volEl = document.getElementById('prog-stat-volume');
        if (volChange > 0) {
            volEl.textContent = '+' + volChange + '%';
            volEl.className = 'text-lg font-bold text-[#22C55E]';
        } else if (volChange < 0) {
            volEl.textContent = volChange + '%';
            volEl.className = 'text-lg font-bold text-[#EF4444]';
        } else {
            volEl.textContent = '%0';
            volEl.className = 'text-lg font-bold text-[#64748B]';
        }
        
        // Initial render
        window.renderProgressList();
        
    } catch(err) {
        console.error("Progress Index yüklenirken hata:", err);
    }
};

window.handleProgressSearch = function(val) {
    currentProgressSearch = val.toLowerCase().trim();
    window.renderProgressList();
};

window.filterProgress = function(category, btnEl) {
    currentProgressFilter = category;
    
    // Update active class on chips
    const container = document.getElementById('progress-filter-container');
    if (container) {
        container.querySelectorAll('button').forEach(btn => {
            btn.classList.remove('active', 'neo-inset');
            btn.classList.add('neo-surface', 'text-on-surface-variant');
            btn.classList.remove('text-on-surface');
        });
        if (btnEl) {
            btnEl.classList.add('active', 'neo-inset', 'text-on-surface');
            btnEl.classList.remove('neo-surface', 'text-on-surface-variant');
        }
    }
    
    window.renderProgressList();
};

window.renderProgressList = function() {
    const listContainer = document.getElementById('progress-list-container');
    if (!listContainer) return;
    
    if (!globalProgressIndex || !globalProgressIndex.exercises || globalProgressIndex.exercises.length === 0) {
        listContainer.innerHTML = '<div class="text-center text-sm text-[#64748B] py-8">Henüz veri yok. Antrenman tamamlayarak verilerinizi oluşturun.</div>';
        return;
    }
    
    // Filter
    let filtered = globalProgressIndex.exercises;
    
    if (currentProgressFilter !== 'Tümü') {
        filtered = filtered.filter(ex => {
            const safeExName = ex.exerciseName || ex.name || '';
            // Check muscle map
            if (window.EXERCISE_MUSCLE_MAPPING && window.EXERCISE_MUSCLE_MAPPING[safeExName]) {
                const mapData = window.EXERCISE_MUSCLE_MAPPING[safeExName];
                const TR_MAP = {
                    'chest': 'Göğüs', 'upper-back': 'Sırt', 'lower-back': 'Bel', 'deltoids': 'Omuz', 
                    'biceps': 'Biceps', 'triceps': 'Triceps', 'quadriceps': 'Bacak', 'hamstrings': 'Arka Bacak',
                    'calves': 'Kalf', 'glutes': 'Kalça', 'core': 'Karın'
                };
                
                let matches = false;
                [...(mapData.primary||[]), ...(mapData.secondary||[])].forEach(m => {
                    if (TR_MAP[m] === currentProgressFilter || (currentProgressFilter === 'Bacak' && (TR_MAP[m] === 'Arka Bacak' || TR_MAP[m] === 'Kalf'))) {
                        matches = true;
                    }
                });
                return matches;
            }
            return false;
        });
    }
    
    if (currentProgressSearch) {
        filtered = filtered.filter(ex => {
            const safeExName = (ex.exerciseName || ex.name || '').toLowerCase();
            return safeExName.includes(currentProgressSearch);
        });
    }
    
    // Sort by last volume descending? Or leave as is (already sorted probably).
    filtered.sort((a,b) => (b.lastVolume || 0) - (a.lastVolume || 0));
    
    if (filtered.length === 0) {
        listContainer.innerHTML = '<div class="text-center text-sm text-[#64748B] py-8">Sonuç bulunamadı.</div>';
        return;
    }
    
    let html = '';
    
    filtered.forEach(ex => {
        // Calculate change badge
        let changeHtml = '';
        if (ex.isNewPR) {
            changeHtml = `<div class="bg-amber-100 text-amber-700 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide flex items-center gap-1 shadow-sm"><span class="material-symbols-rounded text-[12px]">workspace_premium</span>Yeni PR!</div>`;
        } else {
            const ch = ex.changePercent ?? ex.volumeChangePercent ?? 0;
            if (ch > 0) {
                changeHtml = `<div class="text-[#22C55E] text-xs font-bold flex items-center"><span class="material-symbols-rounded text-[14px]">trending_up</span>%${ch}</div>`;
            } else if (ch < 0) {
                changeHtml = `<div class="text-[#EF4444] text-xs font-bold flex items-center"><span class="material-symbols-rounded text-[14px]">trending_down</span>%${Math.abs(ch)}</div>`;
            } else {
                changeHtml = `<div class="text-[#64748B] text-xs font-bold flex items-center"><span class="material-symbols-rounded text-[14px]">trending_flat</span>%0</div>`;
            }
        }
        
        // Sparkline SVG
        let sparklineHtml = '';
        if (ex.sparkline && ex.sparkline.length > 1) {
            const width = 60;
            const height = 24;
            const points = ex.sparkline;
            const min = Math.min(...points);
            const max = Math.max(...points);
            const range = (max - min) || 1;
            
            const polylinePoints = points.map((p, i) => {
                const x = (i / (points.length - 1)) * width;
                let y;
                if (range === 0) {
                   y = height / 2;
                } else {
                   y = height - ((p - min) / range) * height;
                }
                return `${x},${y}`;
            }).join(' ');
            
            const color = (points[points.length-1] >= points[0]) ? '#22C55E' : '#EF4444';
            
            sparklineHtml = `
            <svg width="${width}" height="${height}" viewBox="0 -2 ${width} ${height+4}" class="overflow-visible">
                <polyline fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${polylinePoints}" />
            </svg>`;
        }
        
        const safeExName = ex.exerciseName || ex.name || 'Bilinmeyen Egzersiz';
        const prText = ex.personalRecord ? `PR: ${ex.personalRecord.weight}kg (${ex.personalRecord.reps} rep)` : '';
        const initial = safeExName.charAt(0).toUpperCase();
        
        // Find category for badge
        let catText = 'Diğer';
        if (window.EXERCISE_MUSCLE_MAPPING && window.EXERCISE_MUSCLE_MAPPING[safeExName]) {
            const mapData = window.EXERCISE_MUSCLE_MAPPING[safeExName];
            if (mapData.primary && mapData.primary[0]) {
                const TR_MAP = {
                    'chest': 'Göğüs', 'upper-back': 'Sırt', 'lower-back': 'Bel', 'deltoids': 'Omuz', 
                    'biceps': 'Biceps', 'triceps': 'Triceps', 'quadriceps': 'Bacak', 'hamstrings': 'Arka Bacak',
                    'calves': 'Kalf', 'glutes': 'Kalça', 'core': 'Karın'
                };
                catText = TR_MAP[mapData.primary[0]] || 'Diğer';
            }
        }
        
        let formattedDate = 'Tarih yok';
        const dateVal = ex.lastDate || ex.lastSessionDate;
        if (dateVal) {
            let dateObj;
            if (dateVal.seconds) {
                dateObj = new Date(dateVal.seconds * 1000);
            } else {
                dateObj = new Date(dateVal); // fallback string
            }
            if(!isNaN(dateObj)) {
                formattedDate = dateObj.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
            }
        }
        
        html += `
        <div onclick="openProgressDetail('${ex.exerciseId}', '${safeExName.replace(/'/g, "\\'")}')" class="bg-[#F0F2F8] p-4 rounded-[20px] active:scale-[0.99] transition-transform flex flex-col gap-3" style="background-color: #F0F2F8; box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255, 255, 255, 0.7);">
            <div class="flex justify-between items-center">
                <div class="flex items-center gap-2">
                    <span class="bg-[#E2E8F0] text-[#475569] text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider">${catText}</span>
                    <span class="text-[10px] font-medium text-[#94A3B8]">${formattedDate}</span>
                </div>
                ${sparklineHtml}
            </div>
            
            <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-full bg-[#F0F2F8] flex items-center justify-center text-[#1E293B] font-bold shrink-0" style="background-color: #F0F2F8; box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px rgba(255, 255, 255, 0.7);">
                    ${initial}
                </div>
                <div class="flex-1 min-w-0">
                    <h4 class="font-bold text-sm text-[#1E293B] truncate">${safeExName}</h4>
                    <div class="flex items-center justify-between mt-1">
                        <div class="flex items-center gap-2">
                            ${changeHtml}
                            <span class="text-[10px] font-medium text-[#64748B] ml-1">${prText}</span>
                        </div>
                        <span class="text-xs font-bold text-[#1E293B]">${ex.lastVolume || 0} kg</span>
                    </div>
                </div>
            </div>
        </div>
        `;
    });
    
    listContainer.innerHTML = html;
};



// ====== DELETE PROGRESS LOGIC ======
let selectedProgressIds = new Set();

const deleteProgressModal = document.getElementById('deleteProgressModal');
const deleteProgressModalContent = document.getElementById('deleteProgressModalContent');
const deleteProgressSubmit = document.getElementById('delete-progress-submit');
const deleteProgressCount = document.getElementById('delete-progress-count');
const deleteProgressSelectAll = document.getElementById('delete-progress-select-all');

const confirmDeleteModal = document.getElementById('confirmDeleteModal');
const confirmDeleteBackdrop = document.getElementById('confirm-delete-backdrop');
const confirmDeleteModalContent = document.getElementById('confirmDeleteModalContent');
const confirmDeleteYes = document.getElementById('confirm-delete-yes');

function openDeleteProgressModal() {
    try {

        
        // RE-FETCH ALL DOM ELEMENTS TO GUARANTEE LIVE REFERENCES
        const liveModal = document.getElementById('deleteProgressModal');
        const liveBackdrop = document.getElementById('delete-progress-backdrop');
        const liveContent = document.getElementById('deleteProgressModalContent');
        const liveList = document.getElementById('delete-progress-list');
        const liveSubmitBtn = document.getElementById('delete-progress-submit');
        const liveSubmitText = document.getElementById('delete-progress-submit-text');
        
        if (!liveModal || !liveBackdrop || !liveContent || !liveList) {
            alert('CRITICAL ERROR: Modal DOM elements not found!');
            return;
        }

        if (!globalProgressIndex || !globalProgressIndex.exercises) {

            return;
        }
        
        selectedProgressIds.clear();
        
        // Inline update submit btn
        const count = selectedProgressIds.size;
        document.getElementById('delete-progress-count').textContent = `${count} seçildi`;
        if (liveSubmitBtn && liveSubmitText) {
            liveSubmitBtn.disabled = true;
            liveSubmitText.textContent = 'Sil';
        }
        
        // Render list
        let html = '';
        globalProgressIndex.exercises.forEach(ex => {
            html += `
            <label class="flex items-center justify-between w-full neo-surface-inset rounded-2xl p-4 cursor-pointer" style="background-color: #F0F2F8; box-shadow: inset 4px 4px 8px #D1D9E6, inset -4px -4px 8px rgba(255, 255, 255, 0.7);">
                <div class="flex items-center gap-3">
                    <input type="checkbox" class="w-5 h-5 rounded border-gray-300 text-[#3B82F6] focus:ring-[#3B82F6] delete-progress-checkbox" value="${escapeHtml(ex.exerciseId)}">
                    <span class="font-bold text-[#1E293B]">${escapeHtml(ex.exerciseName || ex.name || 'Bilinmeyen Egzersiz')}</span>
                </div>
            </label>
            `;
        });
        liveList.innerHTML = html;
        
        document.querySelectorAll('.delete-progress-checkbox').forEach(cb => {
            cb.addEventListener('change', (e) => {
                if (e.target.checked) selectedProgressIds.add(e.target.value);
                else selectedProgressIds.delete(e.target.value);
                
                const newCount = selectedProgressIds.size;
                document.getElementById('delete-progress-count').textContent = `${newCount} seçildi`;
                if (liveSubmitBtn && liveSubmitText) {
                    if (newCount > 0) {
                        liveSubmitBtn.disabled = false;
                        liveSubmitText.textContent = `${newCount} Egzersizi Sil`;
                    } else {
                        liveSubmitBtn.disabled = true;
                        liveSubmitText.textContent = 'Sil';
                    }
                }
            });
        });


        liveModal.classList.remove('hidden');
        
        // Force reflow
        void liveModal.offsetWidth;
        
        // Use setTimeout to ensure browser renders the display:flex before animating, fixing Safari/WebKit glitches
        setTimeout(() => {
            liveBackdrop.classList.remove('opacity-0');
            liveBackdrop.classList.add('opacity-100');
            
            liveContent.classList.remove('translate-y-full');
            liveContent.classList.add('translate-y-0');
            

        }, 10);
        
    } catch (err) {
        console.error('MODAL ERROR:', err);
        alert('Modal açılırken hata oluştu: ' + err.message);
    }
}

function closeDeleteProgressModal() {
    const liveModal = document.getElementById('deleteProgressModal');
    const liveBackdrop = document.getElementById('delete-progress-backdrop');
    const liveContent = document.getElementById('deleteProgressModalContent');
    
    if(liveBackdrop) {
        liveBackdrop.classList.remove('opacity-100');
        liveBackdrop.classList.add('opacity-0');
    }
    if(liveContent) {
        liveContent.classList.remove('translate-y-0');
        liveContent.classList.add('translate-y-full');
    }
    
    setTimeout(() => {
        if(liveModal) liveModal.classList.add('hidden');
    }, 300);
}

function updateDeleteProgressSubmitBtn() {
    const count = selectedProgressIds.size;
    deleteProgressCount.textContent = `${count} seçildi`;
    
    if (count > 0) {
        deleteProgressSubmit.disabled = false;
        document.getElementById('delete-progress-submit-text').textContent = `${count} Egzersizi Sil`;
    } else {
        deleteProgressSubmit.disabled = true;
        document.getElementById('delete-progress-submit-text').textContent = 'Sil';
    }
}

if (deleteProgressSelectAll) {
    deleteProgressSelectAll.addEventListener('click', () => {
        if (!globalProgressIndex || !globalProgressIndex.exercises) return;
        
        const checkboxes = document.querySelectorAll('.delete-progress-checkbox');
        if (selectedProgressIds.size === globalProgressIndex.exercises.length) {
            // Deselect all
            selectedProgressIds.clear();
            checkboxes.forEach(cb => cb.checked = false);
        } else {
            // Select all
            globalProgressIndex.exercises.forEach(ex => selectedProgressIds.add(ex.exerciseId));
            checkboxes.forEach(cb => cb.checked = true);
        }
        updateDeleteProgressSubmitBtn();
    });
}

// Event Delegation for Delete Progress Modals
window.__openDeleteProgressModal = openDeleteProgressModal;

document.addEventListener('click', (e) => {

    // Open Delete Progress Modal
    if (e.target.closest('#btn-delete-progress')) {

        openDeleteProgressModal();
    }
    
    // Close Delete Progress Modal
    if (e.target.closest('#close-delete-progress-btn') || 
        e.target.closest('#close-delete-progress-handle') || 
        e.target.matches('#delete-progress-backdrop')) {
        closeDeleteProgressModal();
    }
    
    // Open Confirm Modal
    if (e.target.closest('#delete-progress-submit')) {
        if (selectedProgressIds.size > 0) {
            openConfirmDeleteModal();
        }
    }
    
    // Close Confirm Modal
    if (e.target.closest('#confirm-delete-cancel') || 
        e.target.matches('#confirm-delete-backdrop')) {
        closeConfirmDeleteModal();
    }
});

function openConfirmDeleteModal() {
    confirmDeleteModal.classList.remove('hidden');
    void confirmDeleteModal.offsetWidth;
    confirmDeleteBackdrop.classList.remove('opacity-0');
    confirmDeleteModalContent.classList.remove('opacity-0', 'scale-95');
}

function closeConfirmDeleteModal() {
    confirmDeleteBackdrop.classList.add('opacity-0');
    confirmDeleteModalContent.classList.add('opacity-0', 'scale-95');
    setTimeout(() => {
        confirmDeleteModal.classList.add('hidden');
    }, 300);
}

if (confirmDeleteYes) {
    confirmDeleteYes.addEventListener('click', async () => {
        if (!currentUid || selectedProgressIds.size === 0 || !globalProgressIndex) return;
        
        const originalText = confirmDeleteYes.textContent;
        confirmDeleteYes.textContent = 'Siliniyor...';
        confirmDeleteYes.disabled = true;
        
        try {
            const batch = writeBatch(db);
            
            // Delete individual exercise progress docs
            selectedProgressIds.forEach(id => {
                const ref = doc(db, 'users', currentUid, 'exerciseProgress', id);
                batch.delete(ref);
            });
            
            // Update the index: remove deleted exercises and adjust volume statistics
            const newExercises = globalProgressIndex.exercises.filter(ex => !selectedProgressIds.has(ex.exerciseId));
            const deletedExercises = globalProgressIndex.exercises.filter(ex => selectedProgressIds.has(ex.exerciseId));
            
            // Subtract deleted exercises' lastVolume from thisMonthVolume.
            // We use lastVolume from the index (the most recent session's volume for that exercise)
            // because the index does not store per-month breakdown per exercise.
            // totalSessions is NOT decremented: it counts total workout sessions completed,
            // not per-exercise sessions, so removing an exercise's data doesn't reduce session count.
            let volumeToRemove = 0;
            deletedExercises.forEach(ex => {
                volumeToRemove += (ex.lastVolume || 0);
            });
            
            let newThisMonthVolume = Math.max(0, (globalProgressIndex.thisMonthVolume || 0) - volumeToRemove);
            const lastMonthVolume = globalProgressIndex.lastMonthVolume || 0;
            let newVolumeChangePercent = lastMonthVolume > 0
                ? ((newThisMonthVolume - lastMonthVolume) / lastMonthVolume) * 100
                : (newThisMonthVolume > 0 ? 100 : 0);
            
            const indexRef = doc(db, 'users', currentUid, 'summary', 'exerciseProgressIndex');
            batch.set(indexRef, {
                exercises: newExercises,
                trackedExerciseCount: newExercises.length,
                thisMonthVolume: newThisMonthVolume,
                volumeChangePercent: newVolumeChangePercent
            }, { merge: true });
            
            await batch.commit();
            
            // Update local state
            globalProgressIndex.exercises = newExercises;
            globalProgressIndex.trackedExerciseCount = newExercises.length;
            globalProgressIndex.thisMonthVolume = newThisMonthVolume;
            globalProgressIndex.volumeChangePercent = newVolumeChangePercent;
            
            closeConfirmDeleteModal();
            closeDeleteProgressModal();
            
            // Show toast (assuming showToast is available, or alert)
            if (typeof showToast === 'function') {
                showToast('İlerleme verileri silindi', 'success');
            } else {
                // simple fallback if toast is not available
                const alertDiv = document.createElement('div');
                alertDiv.className = 'fixed bottom-24 left-1/2 transform -translate-x-1/2 bg-gray-800 text-white px-4 py-2 rounded-full shadow-lg z-[100] transition-opacity duration-300';
                alertDiv.textContent = 'İlerleme verileri silindi';
                document.body.appendChild(alertDiv);
                setTimeout(() => {
                    alertDiv.style.opacity = '0';
                    setTimeout(() => alertDiv.remove(), 300);
                }, 3000);
            }
            
            // Refresh progress list
            if (typeof window.renderProgressList === 'function') {
                window.renderProgressList();
            }
            
        } catch (error) {
            console.error("Delete progress error:", error);
            alert("Silinirken bir hata oluştu: " + error.message);
        } finally {
            confirmDeleteYes.textContent = originalText;
            confirmDeleteYes.disabled = false;
        }
    });
}

// --- NEW SPLIT MODAL LOGIC ---
window.openNewSplitModal = function(isEdit = false) {
    if (!isEdit) {
        window.editingSplitId = null;
        const nameInput = document.getElementById('new-split-name-input');
        const noteInput = document.getElementById('new-split-note-input');
        if(nameInput) nameInput.value = '';
        if(noteInput) noteInput.value = '';
        
        const modalTitle = document.querySelector('#new-split-content h2');
        if(modalTitle) modalTitle.innerText = "Yeni Program Oluştur";
    }

    const modal = document.getElementById('modal-new-split');
    const backdrop = document.getElementById('new-split-backdrop-empty');
    const content = document.getElementById('new-split-content');
    
    if (modal && backdrop && content) {
        modal.classList.remove('hidden');
        // Trigger reflow
        void modal.offsetWidth;
        
        backdrop.classList.remove('opacity-0');
        backdrop.classList.add('opacity-100');
        
        content.classList.remove('translate-y-full');
        content.classList.add('translate-y-0');
    }
};

window.closeNewSplitModal = function() {
    const modal = document.getElementById('modal-new-split');
    const backdrop = document.getElementById('new-split-backdrop-empty');
    const content = document.getElementById('new-split-content');
    
    if (modal && backdrop && content) {
        backdrop.classList.remove('opacity-100');
        backdrop.classList.add('opacity-0');
        
        content.classList.remove('translate-y-0');
        content.classList.add('translate-y-full');
        
        setTimeout(() => {
            modal.classList.add('hidden');
        }, 300);
    }
};

window.openNewDayModal = function(splitId) {
    window.addingDayToSplitId = splitId;
    const modal = document.getElementById('modal-new-day');
    const backdrop = document.getElementById('new-day-backdrop');
    const content = document.getElementById('new-day-content');
    
    if (modal && backdrop && content) {
        modal.classList.remove('hidden');
        void modal.offsetWidth; // Trigger reflow
        
        backdrop.classList.remove('opacity-0');
        backdrop.classList.add('opacity-100');
        
        content.classList.remove('translate-y-full');
        content.classList.add('translate-y-0');
    }
};

window.closeNewDayModal = function() {
    const modal = document.getElementById('modal-new-day');
    const backdrop = document.getElementById('new-day-backdrop');
    const content = document.getElementById('new-day-content');
    
    if (modal && backdrop && content) {
        backdrop.classList.remove('opacity-100');
        backdrop.classList.add('opacity-0');
        
        content.classList.remove('translate-y-0');
        content.classList.add('translate-y-full');
        
        setTimeout(() => {
            modal.classList.add('hidden');
        }, 300);
    }
};

window.createNewDayFromPopup = async function() {
    const splitId = window.addingDayToSplitId;
    const input = document.getElementById('new-day-name-input');
    const dayName = input.value.trim();
    
    if (!dayName) {
        alert("Lütfen bir gün adı girin.");
        return;
    }
    
    const split = splits.find(s => s.id === splitId);
    if (!split) return;
    
    if (!split.days) split.days = [];
    
    const newDay = {
        id: 'day-' + Date.now(),
        name: dayName,
        exercises: []
    };
    
    split.days.push(newDay);
    
    try {
        await setDoc(doc(db, "users", currentUid, "splits", split.id), split, { merge: true });
        
        input.value = '';
        if (window.closeNewDayModal) window.closeNewDayModal();
        if (window.renderSplitView) window.renderSplitView();
        if (window.renderMySplitsView) window.renderMySplitsView();
        
    } catch(e) {
        console.error('Error saving new day', e);
        alert('Gün kaydedilirken bir hata oluştu.');
    }
};

window.fillSplitTemplate = function(type) {
    const nameInput = document.getElementById('new-split-name-input');
    const noteInput = document.getElementById('new-split-note-input');
    if(!nameInput || !noteInput) return;
    
    switch(type) {
        case 'ppl':
            nameInput.value = 'PPL Programı';
            noteInput.value = 'İtme, Çekme ve Bacak odaklı';
            break;
        case 'upper_lower':
            nameInput.value = 'Upper / Lower';
            noteInput.value = 'Üst vücut ve Alt vücut odaklı';
            break;
        case 'full_body':
            nameInput.value = 'Full Body';
            noteInput.value = 'Tüm vücut odaklı';
            break;
        case 'split':
            nameInput.value = 'Split Program';
            noteInput.value = 'Bölgesel kas grupları odaklı';
            break;
    }
};

window.createNewSplitFromPopup = async function() {
    if(!currentUid) return;
    
    const nameInput = document.getElementById('new-split-name-input');
    const noteInput = document.getElementById('new-split-note-input');
    const name = nameInput ? nameInput.value.trim() : '';
    const note = noteInput ? noteInput.value.trim() : '';
    
    if(!name) {
        alert("Lütfen program adını giriniz.");
        return;
    }
    
    try {
        if (window.editingSplitId) {
            // Edit existing split
            const splitIndex = splits.findIndex(s => s.id === window.editingSplitId);
            if (splitIndex !== -1) {
                splits[splitIndex].name = name;
                splits[splitIndex].note = note;
                await setDoc(doc(db, "users", currentUid, "splits", window.editingSplitId), splits[splitIndex], { merge: true });
            }
            window.editingSplitId = null;
        } else {
            // Create new split
            const newSplitId = "split_" + Date.now();
            const newSplit = {
                id: newSplitId,
                name: name,
                note: note,
                days: []
            };
            
            splits.push(newSplit);
            await setDoc(doc(db, "users", currentUid, "splits", newSplitId), newSplit);
            
            if(splits.length === 1 || !activeSplitId) {
                activeSplitId = newSplitId;
                await setDoc(doc(db, "users", currentUid), {
                    activeSplitId: newSplitId
                }, { merge: true });
                localStorage.setItem(`miz_activeSplit_${currentUid}`, activeSplitId);
            }
        }
        
        if(window.closeNewSplitModal) window.closeNewSplitModal();
        
        if(nameInput) nameInput.value = '';
        if(noteInput) noteInput.value = '';
        
        renderSplitView();
        if (typeof renderMySplitsView === 'function') renderMySplitsView();
        
    } catch(e) {
        console.error("Program işlemi başarısız:", e);
        alert("İşlem sırasında hata oluştu.");
    }
};

// AI Chat Assistant Helpers

// Spor ekranı hiç açılmadıysa AI araçları için programları ve son kayıtları yükler
export async function aiEnsureWorkoutLoaded() {
    if(!auth.currentUser) throw new Error("Giriş yapmadınız.");
    const uid = auth.currentUser.uid;
    if (unsubSplits && splitsLoaded && currentUid === uid) return;

    const [splitsSnap, logsSnap] = await Promise.all([
        getDocs(collection(db, "users", uid, "splits")),
        getDocs(query(collection(db, "users", uid, "workout_logs"), orderBy("dateStr", "desc"), limit(50)))
    ]);
    currentUid = uid;
    splits = splitsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    window._miz_last_workout_logs = logsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function aiCreateNewProgram(name, template, note) {
    if(!auth.currentUser) throw new Error("Giriş yapmadınız.");
    const newSplitId = "split_" + Date.now();
    const newSplit = {
        id: newSplitId,
        name: name,
        note: note || "",
        template: template || "Custom",
        days: [],
        createdAt: new Date().toISOString()
    };
    await setDoc(doc(db, "users", currentUid, "splits", newSplitId), newSplit);
    return newSplitId;
}

export async function aiAddDayToProgram(splitId, dayName) {
    if(!auth.currentUser) throw new Error("Giriş yapmadınız.");
    const splitIndex = splits.findIndex(s => s.id === splitId);
    if(splitIndex === -1) throw new Error("Program bulunamadı.");
    const split = splits[splitIndex];
    
    const newDay = {
        id: "day_" + Date.now(),
        name: dayName || `Gün ${split.days.length + 1}`,
        exercises: []
    };
    split.days.push(newDay);
    
    const docRef = doc(db, "users", currentUid, "splits", splitId);
    await updateDoc(docRef, { days: split.days, updatedAt: serverTimestamp() });
    if (window.renderSplitEditView) window.renderSplitEditView();
    if (window.renderSplitView) window.renderSplitView();
    return newDay.name;
}

export async function aiAddExerciseToDay(splitId, dayIdx, exerciseName, sets) {
    if(!auth.currentUser) throw new Error("Giriş yapmadınız.");
    const splitIndex = splits.findIndex(s => s.id === splitId);
    if(splitIndex === -1) throw new Error("Program bulunamadı.");
    const split = splits[splitIndex];
    
    if(!split.days[dayIdx]) throw new Error("Gün bulunamadı.");
    
    split.days[dayIdx].exercises.push({
        id: `e${Date.now()}_${Math.floor(Math.random()*1000)}`,
        name: exerciseName,
        sets: sets || 3,
        defaultSets: sets || 3
    });
    
    await setDoc(doc(db, "users", currentUid, "splits", splitId), split, { merge: true });
    if (window.renderSplitEditView) window.renderSplitEditView();
    if (window.renderSplitView) window.renderSplitView();
}

export async function aiDeleteDay(splitId, dayIdx) {
    if(!auth.currentUser) throw new Error("Giriş yapmadınız.");
    const splitIndex = splits.findIndex(s => s.id === splitId);
    if(splitIndex === -1) throw new Error("Program bulunamadı.");
    const split = splits[splitIndex];
    
    const day = split.days[dayIdx];
    if(!day) throw new Error("Gün bulunamadı.");
    
    const inProgressLog = (window._miz_last_workout_logs || []).find(l => l.status === "in_progress");
    const currentActiveDayId = inProgressLog ? inProgressLog.dayId : getActiveSessionDayId();
    if (day.id === currentActiveDayId) {
        throw new Error("Bu gün şu anda aktif antrenmanda kullanılıyor, silemezsiniz.");
    }
    
    split.days.splice(dayIdx, 1);
    
    const docRef = doc(db, "users", currentUid, "splits", splitId);
    await updateDoc(docRef, { days: split.days, updatedAt: serverTimestamp() });
    if (window.renderSplitEditView) window.renderSplitEditView();
    if (window.renderSplitView) window.renderSplitView();
    if (window.renderMySplitsView) window.renderMySplitsView();
    return day.name;
}

export function aiGetSplits() {
    return splits;
}

export function aiGetUserWorkoutContext() {
    try {
        const logs = window._miz_last_workout_logs || [];
        const exerciseCounts = {};
        logs.forEach(log => {
            if(log.exercises && Array.isArray(log.exercises)) {
                log.exercises.forEach(ex => {
                    if(ex && ex.name) {
                        const n = ex.name.trim();
                        exerciseCounts[n] = (exerciseCounts[n] || 0) + 1;
                    }
                });
            }
        });
        const frequentExercises = Object.entries(exerciseCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 20)
            .map(e => e[0]);
        
        return {
            existing_programs: splits.map(s => ({ name: s.name, days: s.days.map(d => d.name) })),
            frequent_exercises: frequentExercises,
            recent_logs_count: logs.length
        };
    } catch (err) {
        console.error("aiGetUserWorkoutContext error:", err);
        return { error: "Could not retrieve context", existing_programs: [], frequent_exercises: [] };
    }
}

export async function aiRemoveExerciseFromDay(splitId, dayIdx, exerciseName) {
    if(!auth.currentUser) throw new Error("Giriş yapmadınız.");
    const splitIndex = splits.findIndex(s => s.id === splitId);
    if(splitIndex === -1) throw new Error("Program bulunamadı.");
    const split = splits[splitIndex];
    if(!split.days[dayIdx]) throw new Error("Gün bulunamadı.");
    
    const day = split.days[dayIdx];
    const ename = exerciseName.toLowerCase();
    const exIdx = day.exercises.findIndex(e => e.name.toLowerCase().includes(ename));
    if(exIdx === -1) throw new Error("Hareket bulunamadı.");
    
    day.exercises.splice(exIdx, 1);
    
    const docRef = doc(db, "users", currentUid, "splits", splitId);
    await updateDoc(docRef, { days: split.days, updatedAt: serverTimestamp() });
    if (window.renderSplitEditView) window.renderSplitEditView();
    if (window.renderSplitView) window.renderSplitView();
}

export async function aiUpdateExerciseSets(splitId, dayIdx, exerciseName, newSets) {
    if(!auth.currentUser) throw new Error("Giriş yapmadınız.");
    const splitIndex = splits.findIndex(s => s.id === splitId);
    if(splitIndex === -1) throw new Error("Program bulunamadı.");
    const split = splits[splitIndex];
    if(!split.days[dayIdx]) throw new Error("Gün bulunamadı.");
    
    const day = split.days[dayIdx];
    const ename = exerciseName.toLowerCase();
    const exIdx = day.exercises.findIndex(e => e.name.toLowerCase().includes(ename));
    if(exIdx === -1) throw new Error("Hareket bulunamadı.");
    
    day.exercises[exIdx].sets = newSets;
    day.exercises[exIdx].defaultSets = newSets;
    
    const docRef = doc(db, "users", currentUid, "splits", splitId);
    await updateDoc(docRef, { days: split.days, updatedAt: serverTimestamp() });
    if (window.renderSplitEditView) window.renderSplitEditView();
    if (window.renderSplitView) window.renderSplitView();
}
