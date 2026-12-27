/**
 * activeSession.js
 * Active Workout Session module for "My Life" app.
 *
 * Conventions followed:
 * - Firebase v10 CDN imports (same as workout.js)
 * - registerListener() for all onSnapshot calls
 * - setDoc with merge:true instead of updateDoc to avoid "document not found" errors
 * - window.xxx = function() for functions called from HTML onclick attributes
 * - Debounced Firestore writes (400ms) on stepper/RPE changes
 * - Session timer persisted in Firestore (not localStorage)
 */

import "./screens/workout.js";
import { db, auth } from './firebase-config.js';
import {
    doc, collection, setDoc, getDoc, getDocs, writeBatch,
    query, where,
    serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { getDailySummaryRef } from './dashboard.js';
import { escapeHtml, formatLocalDateYMD, foldText, playBeep, unlockAudio } from './utils.js';
import { ensureMuscleMap, exerciseCategory } from './exercises.js';

// ─── Utilities ─────────────────────────────────────────────────────────────
export function calculateE1RM(weight, reps, rpe) {
    if (!weight || !reps) return 0;
    // Tek tekrar ve tam efor zaten en yüksek ağırlığın kendisidir
    if (reps === 1 && (rpe === null || rpe === undefined || rpe === 10)) return Math.round(weight * 10) / 10;
    const effectiveRpe = (rpe === null || rpe === undefined) ? 10 : rpe;
    const rm = weight * (1 + (reps + (10 - effectiveRpe)) / 30);
    return Math.round(rm * 10) / 10;
}

// ─── Module state ──────────────────────────────────────────────────────────
let _uid = null;
let _splitId = null;
let _dayId = null;
let _day = null;           // full day object { id, name, exercises[] }
let _sessionId = null;     // Firestore doc id under workout_logs
let _sessionDoc = null;

document.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn) return;
    const action = actionBtn.getAttribute('data-action');

    if (action === 'finishSession') finishSession();
    else if (action === 'sessionToggleExAccordion') sessionToggleExAccordion(actionBtn.getAttribute('data-ex-id'), actionBtn);
    else if (action === 'sessionStepWeight') sessionStepWeight(actionBtn.getAttribute('data-ex-id'), parseInt(actionBtn.getAttribute('data-set-idx'), 10), parseFloat(actionBtn.getAttribute('data-delta')));
    else if (action === 'sessionStepReps') sessionStepReps(actionBtn.getAttribute('data-ex-id'), parseInt(actionBtn.getAttribute('data-set-idx'), 10), parseFloat(actionBtn.getAttribute('data-delta')));
    else if (action === 'sessionSetRPE') sessionSetRPE(actionBtn.getAttribute('data-ex-id'), parseInt(actionBtn.getAttribute('data-set-idx'), 10), parseInt(actionBtn.getAttribute('data-rpe'), 10));
    else if (action === 'restAdjust') adjustRest(Number(actionBtn.getAttribute('data-delta')));
    else if (action === 'restSkip') stopRest();
    else if (action === 'sessionToggleSet') toggleSet(actionBtn);
    else if (action === 'sessionCompleteSet') completeSet(actionBtn.getAttribute('data-ex-id'), parseInt(actionBtn.getAttribute('data-set-idx'), 10));
});

let _timerInterval = null;
let _sessionStartTs = null; // JS Date, derived from Firestore startedAt

// Per-exercise local state: { [exerciseId]: { sets: [{weight,reps,rpe,status,e1rm,delta}], prevBest: {weight,reps} } }
let _exState = {};

// Bu süreden eski yarım seanslar devam ettirilirken süre ve tarih bugünden başlar
const STALE_SESSION_MS = 6 * 60 * 60 * 1000;

// ─── Init / Destroy ────────────────────────────────────────────────────────

const SESSION_VIEW = 'view-active-session';

function showWorkoutHome() {
    // Biten antrenmanın geçmiş kaydı yerine Spor yazılır; nereden açılırsa açılsın Spor açılır ve Geri tuşu seansı yeniden açmaz
    if (history.state?.view === SESSION_VIEW) {
        history.replaceState({ view: 'view-workout' }, '', '?view=view-workout');
    }
    if (typeof window.showView === 'function') {
        window.showView('view-workout');
    } else {
        document.getElementById('view-active-session')?.classList.add('hidden');
        document.getElementById('view-workout')?.classList.remove('hidden');
    }
    window.renderSplitView?.();
}

function resetFinishButton() {
    const btn = document.getElementById('session-finish-btn');
    if (!btn) return;
    btn.disabled = false;
    btn.innerHTML = `<span class="material-symbols-rounded" style="font-size:16px">flag</span> Bitir`;
}

export async function openActiveSession(uid, splitId, dayId, dayObj) {
    try {
        await _openSession(uid, splitId, dayId, dayObj);
    } catch (e) {
        console.error('[activeSession] open error:', e);
        closeActiveSession();
        showWorkoutHome();
        alert('Antrenman başlatılamadı. Bağlantını kontrol edip yeniden dene.');
    }
}

async function _openSession(uid, splitId, dayId, dayObj) {
    closeActiveSession();
    resetFinishButton();
    // Kategori bilgisi antrenman bitince gerekir; beklemeden yüklenir
    ensureMuscleMap().catch(() => {});
    _uid = uid;
    _splitId = splitId;
    _dayId = dayId;
    _day = dayObj;
    _exState = {};
    _openExAccordions.clear(); // reset accordion state for fresh session

    // Show the session view, hide workout home
    document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
    document.getElementById('view-active-session').classList.remove('hidden');
    if (history.state?.view !== SESSION_VIEW) history.pushState({ view: SESSION_VIEW }, '', '?view=' + SESSION_VIEW);

    // Set header title
    const titleEl = document.getElementById('session-day-title');
    if (titleEl) titleEl.textContent = dayObj.name;

    // Try to resume an existing in-progress session for this specific day
    const logsRef = collection(db, 'users', uid, 'workout_logs');
    const q = query(logsRef, where('status', '==', 'in_progress'), where('dayId', '==', dayId));
    const querySnap = await getDocs(q);
    if (_uid !== uid || _dayId !== dayId) return;   // beklerken ekrandan çıkıldı

    if (!querySnap.empty) {
        const docSnap = querySnap.docs[0];
        _sessionId = docSnap.id;
        _sessionDoc = docSnap.data();
        _sessionStartTs = _sessionDoc.startedAt?.toDate?.() || new Date();

        // Eski yarım seans: tamamlanan setler korunur, süre ve tarih bugünden başlar
        if (Date.now() - _sessionStartTs.getTime() > STALE_SESSION_MS) {
            _sessionStartTs = new Date();
            const resumedDateStr = formatLocalDateYMD();
            _sessionDoc = { ..._sessionDoc, dateStr: resumedDateStr };
            setDoc(doc(db, 'users', uid, 'workout_logs', _sessionId), {
                startedAt: serverTimestamp(),
                dateStr: resumedDateStr
            }, { merge: true }).catch(e => console.error('[activeSession] stale session refresh error:', e));
        }
    } else {
        // Create a fresh session document with a unique ID so we don't overwrite completed ones
        const todayStr = formatLocalDateYMD();
        _sessionId = `${splitId}_${dayId}_${todayStr}_${Date.now()}`;
        _sessionDoc = {
            splitId,
            dayId,
            dateStr: todayStr,
            status: 'in_progress',
            createdAt: serverTimestamp(),
            startedAt: serverTimestamp(),
            exercises: {}
        };
        const newRef = doc(db, 'users', uid, 'workout_logs', _sessionId);
        // Beklenmez: çevrimdışıyken de seans hemen açılır, kayıt bağlantı gelince gider
        setDoc(newRef, _sessionDoc).catch(e => console.error('[activeSession] session create error:', e));

        // Reset timer explicitly to now
        _sessionStartTs = new Date();
    }

    // Load previous session data for delta calculations
    _loadPreviousSessionData();

    // Build initial per-exercise state
    _buildExState();

    // Render the exercise list
    _renderSessionExercises();

    // Start the timer
    _startTimer();
}

export function closeActiveSession() {
    _stopTimer();
    stopRest();
    if (_sessionSaveTimer) clearTimeout(_sessionSaveTimer);
    _sessionSaveTimer = null;
    _persistPending = false;
    _uid = null;
    _splitId = null;
    _dayId = null;
    _day = null;
    _sessionId = null;
    _sessionDoc = null;
    _sessionStartTs = null;
    _exState = {};
    _openExAccordions.clear();
}

// Başka ekrana geçilince (geri hareketi, alt sekme) seans kaydedilir; Firestore'da yarım kalır
document.addEventListener('viewChanged', () => {
    if (!_dayId) return;
    flushPendingSessionState();
    _stopTimer();
});

// Geri/ileri hareketiyle seans ekranına dönüş; açık seans yoksa Spor ekranı kalır
export function resumeActiveSession() {
    if (!_dayId) return false;
    document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
    document.getElementById(SESSION_VIEW).classList.remove('hidden');
    _startTimer();
    return true;
}

// ─── Previous session data ─────────────────────────────────────────────────

// Map: exerciseId → { weight, reps, e1rm, sets[] }
let _prevData = {};

function _loadPreviousSessionData() {
    if (!_uid || !_splitId || !_dayId) return;
    _prevData = {};

    try {
        const allLogs = window._miz_last_workout_logs || [];

        // Find the most recent completed session for this specific day
        const lastDayLog = allLogs.find(log =>
            log.status === 'completed' && log.splitId === _splitId && log.dayId === _dayId
        );

        if (lastDayLog && lastDayLog.exercises) {
            _prevData = {};
            for (let k in lastDayLog.exercises) {
                const exVal = lastDayLog.exercises[k];
                _prevData[k] = Array.isArray(exVal) ? { sets: exVal } : exVal;
            }
        }

        // For any exercise not found in that day's last session, search all past logs for the most recent usage
        if (_day && _day.exercises) {
            for (const ex of _day.exercises) {
                if (!_prevData[ex.id]) {
                    const latestLogWithEx = allLogs.find(log =>
                        log.status === 'completed' && log.exercises && log.exercises[ex.id]
                    );
                    if (latestLogWithEx) {
                        const exVal = latestLogWithEx.exercises[ex.id];
                        _prevData[ex.id] = Array.isArray(exVal) ? { sets: exVal } : exVal;
                    }
                }
            }
        }
    } catch (e) {
        console.error('[activeSession] Could not load previous session from memory:', e);
    }
}

// ─── Local state builder ───────────────────────────────────────────────────

function _buildExState() {
    if (!_day || !_day.exercises) return;

    _day.exercises.forEach(ex => {
        const draftEx = _sessionDoc?.exercises?.[ex.id];
        let draftSets = draftEx?.sets || [];
        let prevSets = _prevData?.[ex.id]?.sets || [];
        if (!Array.isArray(draftSets)) draftSets = Object.values(draftSets);
        if (!Array.isArray(prevSets)) prevSets = Object.values(prevSets);

        const parsedDefault = parseInt(ex.defaultSets, 10);
        const defaultSets = isNaN(parsedDefault) || parsedDefault <= 0 ? 3 : parsedDefault;
        const targetSetCount = Math.max(defaultSets, draftSets.length);

        const sets = [];
        for (let i = 0; i < targetSetCount; i++) {
            const draft = draftSets[i];
            const prevSet = prevSets[i];
            // If we run out of previous sets but need more, copy the last one
            const fallbackPrevSet = prevSet || prevSets[prevSets.length - 1] || null;

            const rawW = draft?.weight ?? fallbackPrevSet?.weight ?? 60;
            const rawR = draft?.reps   ?? fallbackPrevSet?.reps   ?? 8;
            const rawRpe = draft?.rpe  ?? null;
            const numW = Number(rawW);
            const numR = Number(rawR);
            const numRpe = rawRpe === null || rawRpe === '' ? null : Number(rawRpe);
            sets.push({
                weight: Number.isFinite(numW) && numW >= 0 ? numW : 60,
                reps:   Number.isFinite(numR) && numR > 0 ? Math.round(numR) : 8,
                rpe:    Number.isFinite(numRpe) && numRpe >= 6 && numRpe <= 10 ? Math.round(numRpe) : null,

            });
        }

        const prevBest = _prevData?.[ex.id];
        _exState[ex.id] = {
            sets,
            initialSetsSnapshot: JSON.stringify(sets),
            activeSetIdx: Math.min(sets.length, Math.max(0, Number(draftEx?.completedCount) || 0)),
            // Firestore'da taslağı varsa kullanıcı bu harekete daha önce dokunmuştur
            hasDraft: draftSets.length > 0,
            prevBestWeight: prevBest?.sets?.[0]?.weight ?? null,
            prevBestReps:   prevBest?.sets?.[0]?.reps ?? null
        };
    });
}

// ─── Timer ─────────────────────────────────────────────────────────────────

function _startTimer() {
    _stopTimer();
    _timerInterval = setInterval(_updateTimerDisplay, 1000);
    _updateTimerDisplay();
}

function _stopTimer() {
    if (_timerInterval) {
        clearInterval(_timerInterval);
        _timerInterval = null;
    }
}

function _updateTimerDisplay() {
    const el = document.getElementById('session-timer');
    if (!el || !_sessionStartTs) return;
    const elapsed = Math.floor((Date.now() - _sessionStartTs.getTime()) / 1000);
    const m = Math.floor(elapsed / 60).toString().padStart(2, '0');
    const s = (elapsed % 60).toString().padStart(2, '0');
    el.textContent = `${m}:${s}`;
}

// ─── Setler arası dinlenme ─────────────────────────────────────────────────

const REST_MIN = 15;
const REST_MAX = 600;
const REST_DONE_MS = 4000;      // "Dinlenme bitti" yazısı bu kadar kalır
const REST_KEY = 'miz_rest_seconds';
let _restSeconds = loadRestSeconds();   // ±15 ile değişir, cihazda saklanır
let _restEndsAt = 0;            // bitiş anı; ekran kilitlenip açılsa da süre kaymaz
let _restInterval = null;

function loadRestSeconds() {
    let saved = 0;
    try { saved = Number(localStorage.getItem(REST_KEY)); } catch {}
    return Number.isInteger(saved) && saved >= REST_MIN && saved <= REST_MAX ? saved : 90;
}

function startRest() {
    unlockAudio();
    _restEndsAt = Date.now() + _restSeconds * 1000;
    clearInterval(_restInterval);
    _restInterval = setInterval(tickRest, 250);
    const bar = document.getElementById('session-rest');
    bar.classList.remove('hidden', 'is-done');
    tickRest();
}

function stopRest() {
    clearInterval(_restInterval);
    _restInterval = null;
    document.getElementById('session-rest')?.classList.add('hidden');
}

function adjustRest(delta) {
    const next = Math.min(REST_MAX, Math.max(REST_MIN, _restSeconds + delta));
    _restEndsAt += (next - _restSeconds) * 1000;
    _restSeconds = next;
    try { localStorage.setItem(REST_KEY, String(next)); } catch {}
    tickRest();
}

function tickRest() {
    if (!_restInterval) return;
    const bar = document.getElementById('session-rest');
    const leftMs = _restEndsAt - Date.now();
    if (leftMs <= 0) {
        // Telefon kilitliyken bittiyse geç kalmış uyarı verilmez
        if (leftMs < -REST_DONE_MS) return stopRest();
        if (!bar.classList.contains('is-done')) {
            bar.classList.add('is-done');
            document.getElementById('session-rest-label').textContent = 'Dinlenme bitti';
            document.getElementById('session-rest-time').textContent = 'Sıradaki set';
            document.getElementById('session-rest-fill').style.transform = 'scaleX(0)';
            playBeep();
            navigator.vibrate?.([120, 60, 120]);
        }
        return;
    }
    bar.classList.remove('is-done');
    const left = Math.ceil(leftMs / 1000);
    document.getElementById('session-rest-label').textContent = 'Dinlenme';
    document.getElementById('session-rest-time').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    document.getElementById('session-rest-fill').style.transform = `scaleX(${Math.min(1, leftMs / (_restSeconds * 1000))})`;
}

// ─── Render ────────────────────────────────────────────────────────────────

// Track which exercise accordions are open
const _openExAccordions = new Set();

function _renderSessionExercises() {
    const container = document.getElementById('session-exercises-container');
    if (!container || !_day || !_day.exercises) return;
    container.innerHTML = '';

    _day.exercises.forEach((ex, exIdx) => {
        try {
            const state = _exState[ex.id];
            if (!state) { console.warn('[render] state missing for', ex.id); return; }

            // Auto-open first exercise when session starts
            if (exIdx === 0 && _openExAccordions.size === 0) {
                _openExAccordions.add(ex.id);
            }

            const isOpen = _openExAccordions.has(ex.id);
            const safeExId = escapeHtml(ex.id);
            const prevW = Number(state.prevBestWeight);
            const prevR = Number(state.prevBestReps);
            const prevLine = (state.prevBestWeight !== null && Number.isFinite(prevW))
                ? `Son antrenman: ${prevW}kg × ${Number.isFinite(prevR) ? prevR : 0} reps`
                : '';

            const card = document.createElement('article');
            card.className = 'neo-surface overflow-hidden mb-4';
            card.id = `session-card-${ex.id}`;

            card.innerHTML = `
                <button class="w-full p-4 flex items-center justify-between focus:outline-none" data-action="sessionToggleExAccordion" data-ex-id="${safeExId}">
                    <div class="flex items-center gap-4">
                        <div class="w-12 h-12 rounded-full bg-page flex items-center justify-center shrink-0" style="box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-ink text-xl">fitness_center</span>
                        </div>
                        <div class="text-left min-w-0">
                            <h3 class="font-title-sm text-title-sm text-ink mb-1 truncate">${escapeHtml(ex.name)}</h3>
                            <p class="font-body-sm text-body-sm text-ink-2 truncate">${prevLine}</p>
                        </div>
                    </div>
                    <div class="flex items-center gap-3 shrink-0">
                        <span class="material-symbols-rounded text-ink-3 transition-transform duration-300 transform ${isOpen ? 'rotate-180' : ''}" id="chevron-${safeExId}">expand_more</span>
                    </div>
                </button>
                <div id="accordion-body-${safeExId}" class="${isOpen ? '' : 'hidden'} border-t border-sep">
                    <div class="flex flex-col gap-3 p-4 bg-page" id="sets-container-${safeExId}"></div>
                </div>
            `;

            container.appendChild(card);

            if (isOpen) {
                _renderSets(ex.id);
            }
        } catch (err) {
            console.error('[render] exercise card error:', err);
        }
    });

    // Wire up the finish button that lives in the header
    const finishBtn = document.getElementById('session-finish-btn');
    if (finishBtn) finishBtn.onclick = finishSession;
}

function _renderSets(exId, optionalContainer) {
    const container = optionalContainer || document.getElementById(`sets-container-${exId}`);
    if (!container) return;
    container.innerHTML = '';

    const state = _exState[exId];
    if (!state) return;

    state.sets.forEach((set, setIdx) => {
        const isCurrent = setIdx === state.activeSetIdx;
        const isCompleted = setIdx < state.activeSetIdx;

        const setEl = document.createElement('article');
        setEl.className = 'neo-surface overflow-hidden rounded-2xl';
        setEl.id = `set-row-${exId}-${setIdx}`;

        setEl.innerHTML = _activeSetHTML(exId, setIdx, set, isCurrent, isCompleted);
        container.appendChild(setEl);
    });
}

// ─── HTML templates ────────────────────────────────────────────────────────

function _activeSetHTML(exId, setIdx, set, isCurrent = false, isCompleted = false) {
    const safeExId = escapeHtml(exId);
    const safeWeight = Number.isFinite(Number(set.weight)) ? Number(set.weight) : 0;
    const safeReps = Number.isFinite(Number(set.reps)) ? Number(set.reps) : 0;
    const safeRpe = set.rpe === null || set.rpe === undefined ? null : (Number(set.rpe) || null);
    const currentE1RM = calculateE1RM(safeWeight, safeReps, safeRpe);
    const isRoughEstimate = safeRpe === null;
    const e1rmDisplay = isRoughEstimate
        ? `<span class="italic">~${currentE1RM}kg</span>`
        : `<span>${currentE1RM}kg</span>`;

    const rpeButtons = [6, 7, 8, 9, 10].map(r => {
        const isSelected = safeRpe === r;
        const btnClass = isSelected
            ? 'flex-1 py-3 neo-inset rounded-xl font-body-md text-body-md text-blue font-bold bg-blue-soft'
            : 'flex-1 py-3 neo-surface rounded-xl font-body-md text-body-md text-ink-2 neo-surface-interactive';
        return `<button data-action="sessionSetRPE" data-ex-id="${safeExId}" data-set-idx="${setIdx}" data-rpe="${r}" class="${btnClass}">${r}</button>`;
    }).join('');

    const titleText = isCompleted ? 'Tamamlandı' : (isCurrent ? 'Şu anki set' : 'Bekliyor');
    const titleClass = isCompleted ? 'text-green font-semibold' : (isCurrent ? 'text-blue font-semibold' : 'text-ink-2');

    let numBgClass = 'bg-track text-ink-3';
    if (isCurrent) numBgClass = 'bg-blue-soft text-blue';
    if (isCompleted) numBgClass = 'bg-green-soft text-green';

    const rpeLabel = (safeRpe && isCompleted) ? `<span class="font-label-sm text-label-sm text-ink-3 ml-2" id="rpe-summary-${safeExId}-${setIdx}">RPE ${safeRpe}</span>` : `<span class="font-label-sm text-label-sm text-ink-3 ml-2" id="rpe-summary-${safeExId}-${setIdx}"></span>`;
    const chevronColor = 'text-ink-3';

    // Auto-expand the current set. Users can toggle freely.
    const isExpanded = isCurrent;

    // Future sets are disabled until reached
    const isFuture = !isCurrent && !isCompleted;
    const wrapperClass = isFuture ? 'opacity-50 pointer-events-none' : '';

    return `
        <button class="w-full p-3 flex items-center justify-between focus:outline-none" data-action="sessionToggleSet">
            <div class="flex items-center gap-3">
                <div class="w-8 h-8 rounded-full flex items-center justify-center ${numBgClass}">
                    ${isCompleted ? '<span class="material-symbols-rounded text-sm">check</span>' : `<span class="font-title-sm text-title-sm font-bold">${setIdx + 1}</span>`}
                </div>
                <span class="font-body-sm text-body-sm ${titleClass}" id="set-summary-${safeExId}-${setIdx}">${titleText}</span>
                ${rpeLabel}
            </div>
            <div class="flex items-center gap-2">
                <span class="font-label-sm text-ink-2" id="set-metrics-${safeExId}-${setIdx}">${formatWeight(safeWeight)}kg × ${safeReps}</span>
                <span class="material-symbols-rounded ${chevronColor} transition-transform duration-300 transform ${isExpanded ? 'rotate-180' : ''}" data-icon="expand_more">expand_more</span>
            </div>
        </button>
        <div class="expandable-content ${isExpanded ? 'expanded' : ''}">
            <div class="expandable-inner px-4 pb-4">
                <div class="${wrapperClass}">
                    <!-- Weight & Reps Single Row -->
                    <div class="flex items-center justify-between gap-4 mb-4 pt-2">
                        <!-- Weight -->
                        <div class="flex-1 flex flex-col items-center">
                            <span class="font-label-sm text-label-sm text-ink-2 mb-2">Ağırlık (kg)</span>
                            <div class="flex items-center justify-center gap-2 w-full">
                                <button data-action="sessionStepWeight" aria-label="Ağırlığı azalt" data-ex-id="${safeExId}" data-set-idx="${setIdx}" data-delta="-2.5" class="w-10 h-10 neo-inset-circle flex items-center justify-center text-ink-2 neo-surface-interactive hover:text-blue transition-colors">
                                    <span class="material-symbols-rounded text-lg" data-icon="remove">remove</span>
                                </button>
                                <input type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" maxlength="6" class="session-num" aria-label="Ağırlık (kg)" id="weight-val-${safeExId}-${setIdx}" data-num="weight" data-ex-id="${safeExId}" data-set-idx="${setIdx}" value="${formatWeight(safeWeight)}" ${isFuture ? 'disabled' : ''}>
                                <button data-action="sessionStepWeight" aria-label="Ağırlığı artır" data-ex-id="${safeExId}" data-set-idx="${setIdx}" data-delta="2.5" class="w-10 h-10 neo-inset-circle flex items-center justify-center text-ink-2 neo-surface-interactive hover:text-blue transition-colors">
                                    <span class="material-symbols-rounded text-lg" data-icon="add">add</span>
                                </button>
                            </div>
                        </div>
                        <!-- Divider -->
                        <div class="w-px h-12 bg-track"></div>
                        <!-- Reps -->
                        <div class="flex-1 flex flex-col items-center">
                            <span class="font-label-sm text-label-sm text-ink-2 mb-2">Tekrar</span>
                            <div class="flex items-center justify-center gap-2 w-full">
                                <button data-action="sessionStepReps" aria-label="Tekrarı azalt" data-ex-id="${safeExId}" data-set-idx="${setIdx}" data-delta="-1" class="w-10 h-10 neo-inset-circle flex items-center justify-center text-ink-2 neo-surface-interactive hover:text-blue transition-colors">
                                    <span class="material-symbols-rounded text-lg" data-icon="remove">remove</span>
                                </button>
                                <input type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" maxlength="6" class="session-num" aria-label="Tekrar" id="reps-val-${safeExId}-${setIdx}" data-num="reps" data-ex-id="${safeExId}" data-set-idx="${setIdx}" value="${safeReps}" ${isFuture ? 'disabled' : ''}>
                                <button data-action="sessionStepReps" aria-label="Tekrarı artır" data-ex-id="${safeExId}" data-set-idx="${setIdx}" data-delta="1" class="w-10 h-10 neo-inset-circle flex items-center justify-center text-ink-2 neo-surface-interactive hover:text-blue transition-colors">
                                    <span class="material-symbols-rounded text-lg" data-icon="add">add</span>
                                </button>
                            </div>
                        </div>
                    </div>

                    <hr class="border-sep mb-4 mx-2">

                    <!-- RPE Selection -->
                    <div class="mb-4">
                        <p class="font-label-sm text-label-sm text-ink-2 mb-2 text-center">RPE (Zorluk) — opsiyonel</p>
                        <div class="rpe-btn-group flex justify-between gap-2">${rpeButtons}</div>
                    </div>

                    <!-- Actions & e1RM -->
                    <div class="flex justify-between items-center mt-4">
                        <div class="neo-inset-pill px-4 py-2 inline-flex items-center">
                            <span class="font-label-sm text-label-sm font-bold text-purple" id="e1rm-display-${safeExId}-${setIdx}">Tahmini e1RM: ${e1rmDisplay}</span>
                        </div>
                        ${isCurrent ? `<button class="px-5 py-2 rounded-full bg-blue text-white font-title-sm text-title-sm shadow-sm active:scale-95 transition-transform" data-action="sessionCompleteSet" data-ex-id="${safeExId}" data-set-idx="${setIdx}">Tamamla</button>` : ''}
                    </div>
                </div>
            </div>
        </div>
    `;
}

// ─── User actions (window.* for HTML onclick) ──────────────────────────────

function sessionToggleExAccordion(exId, headerBtn) {
    const body = document.getElementById(`accordion-body-${exId}`);
    const chevron = document.getElementById(`chevron-${exId}`);
    if (!body) return;

    if (_openExAccordions.has(exId)) {
        _openExAccordions.delete(exId);
        body.classList.add('hidden');
        if (chevron) chevron.classList.remove('rotate-180');
    } else {
        _openExAccordions.add(exId);
        body.classList.remove('hidden');
        if (chevron) chevron.classList.add('rotate-180');
        _renderSets(exId);
    }
};

const MAX_WEIGHT = 999;
const MAX_REPS = 999;
const formatWeight = (kg) => String(kg).replace('.', ',');

// "62,5" ya da "62.5"; geçersizse null
function parseSetNumber(kind, text) {
    const raw = text.trim().replace(',', '.');
    if (kind === 'reps') {
        const reps = /^\d+$/.test(raw) ? Number(raw) : 0;
        return reps >= 1 && reps <= MAX_REPS ? reps : null;
    }
    if (!/^\d+\.?\d*$/.test(raw)) return null;
    const kg = Math.round(Number(raw) * 100) / 100;
    return kg <= MAX_WEIGHT ? kg : null;
}

const numField = (e) => e.target.closest?.('#session-exercises-container [data-num]');

// Yazarken kaydedilir; geçersiz ya da boş değer bırakılırsa alan son geçerli değere döner
document.addEventListener('input', (e) => {
    const field = numField(e);
    const set = field && _exState[field.dataset.exId]?.sets[Number(field.dataset.setIdx)];
    if (!set) return;
    const value = parseSetNumber(field.dataset.num, field.value);
    if (value === null) return;
    set[field.dataset.num] = value;
    _refreshWeightRepsDisplay(field.dataset.exId, field.dataset.setIdx, set);
    _refreshE1RMDisplay(field.dataset.exId, field.dataset.setIdx, set);
    _persistSessionState();
});
document.addEventListener('focusin', (e) => numField(e)?.select());
document.addEventListener('focusout', (e) => {
    const field = numField(e);
    const set = field && _exState[field.dataset.exId]?.sets[Number(field.dataset.setIdx)];
    if (set) field.value = field.dataset.num === 'weight' ? formatWeight(set.weight) : set.reps;
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') numField(e)?.blur();
});

function sessionStepWeight(exId, setIdx, delta) {
    const set = _exState[exId]?.sets[setIdx];
    if (!set) return;
    set.weight = Math.max(0, Math.min(MAX_WEIGHT, Math.round((set.weight + delta) * 100) / 100));
    _refreshWeightRepsDisplay(exId, setIdx, set);
    _refreshE1RMDisplay(exId, setIdx, set);
    _persistSessionState();
};

function sessionStepReps(exId, setIdx, delta) {
    const set = _exState[exId]?.sets[setIdx];
    if (!set) return;
    set.reps = Math.min(MAX_REPS, Math.max(1, set.reps + delta));
    _refreshWeightRepsDisplay(exId, setIdx, set);
    _refreshE1RMDisplay(exId, setIdx, set);
    _persistSessionState();
};

function sessionSetRPE(exId, setIdx, rpe) {
    const set = _exState[exId]?.sets[setIdx];
    if (!set) return;
    set.rpe = set.rpe === rpe ? null : rpe;
    _refreshRPEButtons(exId, setIdx, set);
    _refreshE1RMDisplay(exId, setIdx, set);
    _persistSessionState();
};


function getCategoryAndEquipment(exName) {
    const category = exerciseCategory(exName);
    let equipment = "Belirtilmedi";
    const nameLower = exName.toLowerCase();
    if (nameLower.includes("dumbbell")) equipment = "Dumbbell";
    else if (nameLower.includes("barbell")) equipment = "Barbell";
    else if (nameLower.includes("machine")) equipment = "Makine";
    else if (nameLower.includes("cable")) equipment = "Kablo";
    else if (nameLower.includes("smith")) equipment = "Smith Machine";
    else if (nameLower.includes("band")) equipment = "Direnç Bandı";
    else if (nameLower.includes("bodyweight") || nameLower.includes("push-up") || nameLower.includes("pull-up") || nameLower.includes("dip")) equipment = "Vücut Ağırlığı";

    return { category, equipment };
}

function getSafeExerciseId(exName) {
    const slug = (text) => text.replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    // Yalnızca Türkçe harflerden oluşan adlarda kimlik boş kalmasın (eski kimlikler değişmez)
    return slug(exName.toLowerCase()) || slug(foldText(exName)) || 'hareket';
}

// Tamamlanan setleri hareketin günlük toplamına ekler
function addProgress(progressUpdates, name, sets) {
    const volume = sets.reduce((sum, s) => sum + (s.weight > 0 && s.reps > 0 ? s.weight * s.reps : 0), 0);
    const p = progressUpdates[getSafeExerciseId(name)] ||= { name, totalVolume: 0, maxWeight: 0, maxRepsAtMaxWeight: 0, sets: [] };
    p.totalVolume += volume;
    sets.forEach(s => {
        if (s.weight > p.maxWeight) [p.maxWeight, p.maxRepsAtMaxWeight] = [s.weight, s.reps];
        else if (s.weight === p.maxWeight && s.reps > p.maxRepsAtMaxWeight) p.maxRepsAtMaxWeight = s.reps;
    });
    p.sets.push(...sets);
}

// Hareket ilerlemesini, dizini ve günün özetini yazan toplu işlem; kaydın kendisini çağıran ekler
async function progressBatch(uid, { sessionId, sessionName, dateStr, progressUpdates, inOrder = false }) {
    const currentMonthStr = dateStr.substring(0, 7);
    await ensureMuscleMap().catch(() => {});

    // PRE-READ PHASE
    const indexRef = doc(db, 'users', uid, 'summary', 'exerciseProgressIndex');
    const indexSnap = await getDoc(indexRef);
    let indexData = indexSnap.exists() ? indexSnap.data() : {
        trackedExerciseCount: 0,
        totalSessions: 0,
        thisMonthVolume: 0,
        lastMonthVolume: 0,
        volumeChangePercent: 0,
        lastMonthStr: currentMonthStr,
        exercises: []
    };
    
    if(!indexData.exercises) indexData.exercises = [];
    if(!indexData.lastMonthStr) indexData.lastMonthStr = currentMonthStr;
    if(typeof indexData.thisMonthVolume === 'undefined') indexData.thisMonthVolume = 0;
    if(typeof indexData.lastMonthVolume === 'undefined') indexData.lastMonthVolume = 0;
    if(typeof indexData.totalSessions === 'undefined') indexData.totalSessions = 0;
    if(typeof indexData.trackedExerciseCount === 'undefined') indexData.trackedExerciseCount = 0;
    
    const progressDocs = {};
    for (const safeId of Object.keys(progressUpdates)) {
        const docRef = doc(db, 'users', uid, 'exerciseProgress', safeId);
        const docSnap = await getDoc(docRef);
        progressDocs[safeId] = docSnap.exists() ? docSnap.data() : null;
    }
    
    // Geçmiş gün eklenirken sonraki kayıtların sırası ve ay toplamı bozulmasın
    if (inOrder && (indexData.lastMonthStr > currentMonthStr || Object.values(progressDocs).some(p => p?.entries?.at(-1)?.date > dateStr))) {
        throw new Error('Bu hareketlerde daha yeni bir antrenman kayıtlı; eski tarihli antrenman eklenemez.');
    }

    // BATCH PHASE
    const batch = writeBatch(db);

    // Month transition logic
    if (indexData.lastMonthStr !== currentMonthStr) {
        const lastDateObj = new Date(indexData.lastMonthStr + "-01T00:00:00");
        const currDateObj = new Date(currentMonthStr + "-01T00:00:00");
        const monthDiff = (currDateObj.getFullYear() - lastDateObj.getFullYear()) * 12 + (currDateObj.getMonth() - lastDateObj.getMonth());
        
        if (monthDiff === 1) {
            indexData.lastMonthVolume = indexData.thisMonthVolume || 0;
        } else {
            indexData.lastMonthVolume = 0; // Skipped months
        }
        indexData.thisMonthVolume = 0;
        indexData.lastMonthStr = currentMonthStr;
    }

    let sessionTotalVolume = 0;
    
    // 2. Exercise Progress Details & Index Updates
    for (const [safeId, update] of Object.entries(progressUpdates)) {
        sessionTotalVolume += update.totalVolume;
        
        const existing = progressDocs[safeId];
        const meta = getCategoryAndEquipment(update.name);
        
        let entries = existing && existing.entries ? existing.entries : [];
        let mergedThisDay = false;
        let combinedVolumeForToday = update.totalVolume;
        
        if (entries.length > 0 && entries[entries.length - 1].date === dateStr) {
            mergedThisDay = true;
            combinedVolumeForToday = entries[entries.length - 1].totalVolume + update.totalVolume;
        }
        
        // Check PR
        let isPR = false;
        let currentPR = existing && existing.personalRecord ? existing.personalRecord : { weight: 0, reps: 0 };
        if (update.maxWeight > currentPR.weight) {
            isPR = true;
            currentPR = { weight: update.maxWeight, reps: update.maxRepsAtMaxWeight, date: dateStr };
        } else if (update.maxWeight === currentPR.weight && update.maxRepsAtMaxWeight > currentPR.reps) {
            isPR = true;
            currentPR = { weight: update.maxWeight, reps: update.maxRepsAtMaxWeight, date: dateStr };
        }
        
        // Check Max Volume (based on combined daily volume)
        let maxVolume = existing && existing.maxVolume ? existing.maxVolume : { value: 0 };
        if (combinedVolumeForToday > maxVolume.value) {
            maxVolume = { value: combinedVolumeForToday, date: dateStr };
        }
        
        if (mergedThisDay) {
            let lastEntry = entries[entries.length - 1];
            lastEntry.sets.push(...update.sets);
            lastEntry.totalVolume = combinedVolumeForToday;
            lastEntry.isPR = lastEntry.isPR || isPR;
        } else {
            const newEntry = {
                date: dateStr,
                sessionId: sessionId,
                sessionName: sessionName,
                sets: update.sets,
                totalVolume: update.totalVolume,
                isPR: isPR
            };
            entries.push(newEntry);
        }
        
        const progressRef = doc(db, 'users', uid, 'exerciseProgress', safeId);
        batch.set(progressRef, {
            exerciseName: update.name,
            category: meta.category,
            equipment: meta.equipment,
            firstLoggedDate: existing && existing.firstLoggedDate ? existing.firstLoggedDate : dateStr,
            personalRecord: currentPR,
            maxVolume: maxVolume,
            entries: entries
        }, { merge: true });
        
        // Update Index for this exercise
        let idxEx = indexData.exercises.find(e => e.exerciseId === safeId);
        if (!idxEx) {
            idxEx = {
                exerciseId: safeId,
                exerciseName: update.name,
                category: meta.category,
                sparkline: []
            };
            indexData.exercises.push(idxEx);
            indexData.trackedExerciseCount++;
        }
        
        if (!idxEx.sparkline) idxEx.sparkline = [];
        
        if (mergedThisDay && idxEx.sparkline.length > 0) {
            idxEx.sparkline[idxEx.sparkline.length - 1] += update.totalVolume;
            idxEx.lastVolume = (idxEx.lastVolume || 0) + update.totalVolume;
            
            if (idxEx.sparkline.length > 1) {
                const prevVol = idxEx.sparkline[idxEx.sparkline.length - 2];
                idxEx.changePercent = prevVol > 0 ? Math.round(((idxEx.lastVolume - prevVol) / prevVol) * 100) : 0;
            } else {
                idxEx.changePercent = 0;
            }
            idxEx.isNewPR = idxEx.isNewPR || isPR;
        } else {
            const lastVol = idxEx.lastVolume || 0;
            idxEx.changePercent = lastVol > 0 ? Math.round(((update.totalVolume - lastVol) / lastVol) * 100) : 0;
            idxEx.lastVolume = update.totalVolume;
            idxEx.isNewPR = isPR;
            
            idxEx.sparkline.push(update.totalVolume);
            if (idxEx.sparkline.length > 8) {
                idxEx.sparkline.shift();
            }
        }
        
        idxEx.lastDate = dateStr;
        idxEx.personalRecord = { weight: currentPR.weight, reps: currentPR.reps };
    }
    
    // Finalize index updates
    indexData.totalSessions++;
    indexData.thisMonthVolume += sessionTotalVolume;
    if (indexData.lastMonthVolume > 0) {
        indexData.volumeChangePercent = Math.round(((indexData.thisMonthVolume - indexData.lastMonthVolume) / indexData.lastMonthVolume) * 100);
    } else {
        indexData.volumeChangePercent = indexData.thisMonthVolume > 0 ? 100 : 0;
    }
    
    batch.set(indexRef, indexData, { merge: true });

    if (!inOrder || dateStr === formatLocalDateYMD()) batch.set(doc(db, 'users', uid, 'summary', `daily-${dateStr}`), {
        activeSplitName: sessionName
    }, { merge: true });
    return batch;
}

// Antrenmanın ait olduğu gün: gece yarısını geçse de başladığı gün esas alınır
export function resolveSessionDateStr(sessionDoc, startTs, now = new Date()) {
    return sessionDoc?.dateStr || (startTs ? formatLocalDateYMD(startTs) : formatLocalDateYMD(now));
}

/** Uygulama dışında yapılan antrenmanı bitmiş olarak kaydeder (asistan). exercises: [{ name, sets: [{ weight, reps, rpe }] }] */
export async function logWorkout(uid, { dateStr, sessionName, splitId = null, dayId = null, minutes = 0, exercises }) {
    const progressUpdates = {}, log = {};
    exercises.forEach(({ name, sets }, i) => {
        log[`ai_${i}`] = { name, sets, completedCount: sets.length };
        addProgress(progressUpdates, name, sets);
    });
    const sessionId = `ai_${dateStr}_${Date.now()}`;
    const batch = await progressBatch(uid, { sessionId, sessionName, dateStr, progressUpdates, inOrder: true });
    batch.set(doc(db, 'users', uid, 'workout_logs', sessionId), {
        splitId, dayId, dayName: sessionName, dateStr, status: 'completed', durationSeconds: Math.round(minutes * 60),
        createdAt: serverTimestamp(), startedAt: serverTimestamp(), exercises: log
    });
    await batch.commit();
}

async function finishSession() {
    if (!auth.currentUser || !_uid || !_sessionId) return;
    
    // Clear any pending debounced save since we are saving everything now
    if (_sessionSaveTimer) {
        clearTimeout(_sessionSaveTimer);
        _sessionSaveTimer = null;
        _persistPending = false;
    }
    
    const btn = document.getElementById('session-finish-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Kaydediliyor...'; }

    try {
        const elapsed = _sessionStartTs
            ? Math.floor((Date.now() - _sessionStartTs.getTime()) / 1000)
            : 0;
            
        // Gece yarısını geçen antrenmanlar başladığı güne yazılır
        const dateStr = resolveSessionDateStr(_sessionDoc, _sessionStartTs);
        const sessionName = _day ? _day.name : "İsimsiz Antrenman";

        // Build exercises summary and calculate progress updates
        const exercises = {};
        const progressUpdates = {};

        if (_day && _day.exercises) {
            for (const ex of _day.exercises) {
                const state = _exState[ex.id];
                if (!state) continue;

                // DEEP COMPARISON: Check if this exercise was touched at all
                // 1. Did they complete any sets? (activeSetIdx > 0 means isCompleted changed)
                // 2. Did they change any weight/reps/rpe? (compare current sets to initial snapshot)
                const currentSetsStr = JSON.stringify(state.sets);
                const hasCompletedSets = state.activeSetIdx > 0;
                const hasModifiedValues = currentSetsStr !== state.initialSetsSnapshot;

                // If NO sets are completed AND NO values were changed, skip this exercise entirely!
                if (!hasCompletedSets && !hasModifiedValues && !state.hasDraft) {
                    continue;
                }

                // WARNING: The volume calculation still counts ALL sets (even uncompleted ones) 
                // if the exercise was modified. We should only count completed sets for volume!
                // We'll slice the sets to only include the ones that were actually completed.
                const completedSets = state.sets.slice(0, state.activeSetIdx).map(s => ({
                    weight: s.weight,
                    reps:   s.reps,
                    rpe:    s.rpe
                }));
                
                // If they changed the weight/reps but never checked a single set, completedSets is empty.
                // We save it to session log so their draft changes aren't lost, but we skip progress tracking
                // if there's no volume to track.
                
                // For the session log (workout_logs), we keep ALL sets so their edits aren't lost if they view history
                const sessionLogSets = state.sets.map(s => ({
                    weight: s.weight,
                    reps:   s.reps,
                    rpe:    s.rpe
                }));

                exercises[ex.id] = {
                    name: ex.name,
                    sets: sessionLogSets,
                    completedCount: state.activeSetIdx
                };
                
                if (completedSets.length === 0) {
                    continue; // No completed sets to add to progress/volume index
                }
                
                addProgress(progressUpdates, ex.name, completedSets);
            }
        }

        const sessionRef = doc(db, 'users', _uid, 'workout_logs', _sessionId);
        if (Object.keys(exercises).length === 0) {
            const removing = writeBatch(db);
            removing.delete(sessionRef);
            const saving = removing.commit();
            closeActiveSession();
            resetFinishButton();
            showWorkoutHome();
            await saving;
            return; // Hiçbir harekete dokunulmadı; ilerleme güncellenmez
        }

        const batch = await progressBatch(_uid, { sessionId: _sessionId, sessionName, dateStr, progressUpdates });
        batch.set(sessionRef, { status: 'completed', dateStr, durationSeconds: elapsed, exercises }, { merge: true });

        // Yerel kayıt hemen işlenir; ekran sunucu yanıtını beklemeden kapanır
        const saving = batch.commit();
        closeActiveSession();
        resetFinishButton();
        showWorkoutHome();
        await saving;

    } catch (e) {
        console.error('[activeSession] finishSession error:', e);
        alert('Antrenman kaydedilemedi. Bağlantını kontrol edip günü yeniden açarak tekrar bitir.');
        resetFinishButton();
    }
};

// Separate targeted refresh functions to avoid cross-contamination
function _refreshWeightRepsDisplay(exId, setIdx, set) {
    const weightEl = document.getElementById(`weight-val-${exId}-${setIdx}`);
    const repsEl = document.getElementById(`reps-val-${exId}-${setIdx}`);
    const metricsEl = document.getElementById(`set-metrics-${exId}-${setIdx}`);

    // Yazılmakta olan alan bozulmaz
    if (weightEl && weightEl !== document.activeElement) weightEl.value = formatWeight(set.weight);
    if (repsEl && repsEl !== document.activeElement) repsEl.value = set.reps;

    if (metricsEl) metricsEl.textContent = `${formatWeight(set.weight)}kg × ${set.reps}`;
}


function _refreshE1RMDisplay(exId, setIdx, set) {
    const el = document.getElementById(`e1rm-display-${exId}-${setIdx}`);
    if (!el) return;
    const isRough = set.rpe === null;
    const val = calculateE1RM(set.weight, set.reps, set.rpe);
    el.innerHTML = isRough
        ? `Tahmini e1RM: <span class="italic text-ink-3">~${val}kg</span>`
        : `Tahmini e1RM: <span>${val}kg</span>`;
}

function _refreshRPEButtons(exId, setIdx, set) {
    const row = document.getElementById(`set-row-${exId}-${setIdx}`);
    if (!row) return;
    const rpeGroup = row.querySelector('.rpe-btn-group');
    if (!rpeGroup) return;

    rpeGroup.innerHTML = [6, 7, 8, 9, 10].map(r => {
        const isSelected = set.rpe === r;
        const btnClass = isSelected
            ? 'flex-1 py-3 neo-inset rounded-xl font-body-md text-body-md text-blue font-bold bg-blue-soft'
            : 'flex-1 py-3 neo-surface rounded-xl font-body-md text-body-md text-ink-2 neo-surface-interactive';
        return `<button data-action="sessionSetRPE" data-ex-id="${exId}" data-set-idx="${setIdx}" data-rpe="${r}" class="${btnClass}">${r}</button>`;
    }).join('');

    const summaryLabel = document.getElementById(`rpe-summary-${exId}-${setIdx}`);
    if (summaryLabel) {
        summaryLabel.textContent = set.rpe ? `RPE ${set.rpe}` : '';
    }
}

// ─── Firestore persistence ─────────────────────────────────────────────────

let _sessionSaveTimer = null;
let _persistPending = false;

function _persistSessionState() {
    _persistPending = true;
    if (_sessionSaveTimer) clearTimeout(_sessionSaveTimer);
    _sessionSaveTimer = setTimeout(() => {
        _sessionSaveTimer = null;
        _persistPending = false;
        _flushPersistSessionState();
    }, 800); // 800ms debounce
}

function flushPendingSessionState() {
    if (_persistPending) {
        if (_sessionSaveTimer) {
            clearTimeout(_sessionSaveTimer);
            _sessionSaveTimer = null;
        }
        _persistPending = false;
        _flushPersistSessionState(); // Fire and forget
    }
}

async function _flushPersistSessionState() {
    if (!_uid || !_sessionId) return;
    try {
        const sessionRef = doc(db, 'users', _uid, 'workout_logs', _sessionId);
        
        // Build full exercises object to merge
        const exercises = {};
        for (const [eId, state] of Object.entries(_exState)) {
            // Dokunulmamış hareketleri taslağa yazma (seans sonunda yapılmış sayılmasınlar)
            const touched = state.hasDraft || state.activeSetIdx > 0 || JSON.stringify(state.sets) !== state.initialSetsSnapshot;
            if (!touched) continue;
            state.hasDraft = true;
            exercises[eId] = {
                completedCount: state.activeSetIdx,
                sets: state.sets.map(s => ({
                    weight: s.weight,
                    reps: s.reps,
                    rpe: s.rpe ?? null
                }))
            };
        }

        await setDoc(sessionRef, { exercises }, { merge: true });
    } catch (e) {
        console.error('[activeSession] _persistSessionState error:', e);
    }
}

// Flush pending changes before the user leaves or switches tabs
window.addEventListener('beforeunload', () => {
    flushPendingSessionState();
});
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
        flushPendingSessionState();
    }
});


// ─── Helper ────────────────────────────────────────────────────────────────

function toggleSet(button) {
    const content = button.nextElementSibling;
    const icon = button.querySelector('[data-icon="expand_more"]');

    if (content.classList.contains('expanded')) {
        content.classList.remove('expanded');
        if (icon) icon.classList.remove('rotate-180');
    } else {
        content.classList.add('expanded');
        if (icon) icon.classList.add('rotate-180');
    }
}

function completeSet(exId, setIdx) {
    const state = _exState[exId];
    if (!state) return;

    if (state.activeSetIdx !== setIdx) return;

    state.activeSetIdx++;

    // Re-render sets immediately (Optimistic UI)
    _renderSets(exId);

    // Save IMMEDIATELY to Firestore — don't wait debounce
    _persistSessionState();
    flushPendingSessionState();

    // Son setten sonra dinlenme başlamaz
    if (Object.values(_exState).some(s => s.activeSetIdx < s.sets.length)) startRest();
    else stopRest();

    // Check if all sets for this exercise are done
    const allDone = state.activeSetIdx >= state.sets.length;
    if (allDone && _day && _day.exercises) {
        const exList = _day.exercises;
        const curIdx = exList.findIndex(e => e.id === exId);
        const nextEx = exList[curIdx + 1];

        // Close current accordion
        _openExAccordions.delete(exId);
        const curBody = document.getElementById(`accordion-body-${exId}`);
        const curChevron = document.getElementById(`chevron-${exId}`);
        if (curBody) curBody.classList.add('hidden');
        if (curChevron) curChevron.classList.remove('rotate-180');

        // Open next accordion if exists
        if (nextEx) {
            _openExAccordions.add(nextEx.id);
            const nextBody = document.getElementById(`accordion-body-${nextEx.id}`);
            const nextChevron = document.getElementById(`chevron-${nextEx.id}`);
            if (nextBody) nextBody.classList.remove('hidden');
            if (nextChevron) nextChevron.classList.add('rotate-180');
            _renderSets(nextEx.id);

            // Smooth scroll to next exercise card
            const nextCard = document.getElementById(`session-card-${nextEx.id}`);
            if (nextCard) nextCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }
}

export function getActiveSessionDayId() { return _dayId; }
