// Esneme ve Fizyoterapi ekranı: kendi seansların, hareket kütüphanesi, bölge programları ve seans oynatıcı.
// Kayıtlar: users/{uid}/stretch_routines { name, items: [{ id, amount, sets }] }
//           users/{uid}/stretch_sessions { kind, refId, name, phase, painBefore, painAfter, dateStr, durationSeconds, stepsDone, stepsTotal }
import "./screens/stretch.js";
import { db } from "./firebase-config.js";
import { collection, doc, setDoc, updateDoc, onSnapshot, query, orderBy, limit, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { escapeHtml, foldText, formatLocalDateYMD, playBeep, unlockAudio, settleSave } from "./utils.js";
import { openSheet, closeSheet, isSheetOpen, showConfirm } from "./sheet.js";
import { swipeRow } from "./swipe.js";
import { deleteWithUndo } from "./undo.js";
import { figureSvg, playFigure, cycle } from "./stretch-figure.js";
import {
    AREAS, KINDS, MOVES, PRESETS, PROGRAMS, LIMITS, moveList, isTimed, defaultItem, cleanItems, buildSteps,
    totalSeconds, minutesText, amountText, programById, physioAdvice, scaleItems
} from "./stretch-data.js";

const LISTENERS = ['stretch_routines', 'stretch_sessions'];
const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="material-symbols-rounded">${name}</span>`;

let currentUid = null;
let routines = [];
let sessions = [];
let tab = 'routines';
let filter = { area: 'Tümü', text: '' };
let pickFilter = { area: 'Tümü', text: '' };

const routineRef = (id) => doc(db, "users", currentUid, "stretch_routines", id);
const newId = () => doc(collection(db, "users", currentUid, "stretch_routines")).id;
const programSessions = (id) => sessions.filter(s => s.kind === 'program' && s.refId === id);

// ---------- Veri ----------
function startListeners() {
    if (!currentUid) return;
    const col = (name) => collection(db, "users", currentUid, name);
    const failed = (err) => console.error('Esneme verisi yüklenemedi:', err);
    registerFirestoreListener('stretch_routines', onSnapshot(col("stretch_routines"), snap => {
        const at = (r) => r.createdAt?.toMillis?.() || 0;
        routines = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
            .map(r => ({ ...r, items: cleanItems(r.items) })).sort((a, b) => at(b) - at(a));
        render();
    }, failed));
    registerFirestoreListener('stretch_sessions', onSnapshot(query(col("stretch_sessions"), orderBy("createdAt", "desc"), limit(150)), snap => {
        sessions = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
        render();
    }, failed));
}
const stopListeners = () => LISTENERS.forEach(unregisterFirestoreListener);

// ---------- Ana ekran ----------
function render() {
    document.querySelectorAll('#stretch-tabs button').forEach(b => {
        const on = b.dataset.tab === tab;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', String(on));
    });
    ['routines', 'moves', 'physio'].forEach(t => $(`stretch-panel-${t}`).classList.toggle('hidden', t !== tab));
    if (tab === 'routines') renderRoutines();
    else if (tab === 'moves') renderMoves($('stretch-move-list'), $('stretch-areas'), filter, 'move');
    else renderPhysio();
}

function weekSummary() {
    const from = new Date();
    from.setDate(from.getDate() - 6);
    const since = formatLocalDateYMD(from);
    const week = sessions.filter(s => s.dateStr >= since);
    const minutes = Math.round(week.reduce((n, s) => n + (Number(s.durationSeconds) || 0), 0) / 60);
    return { count: week.length, minutes, days: new Set(week.map(s => s.dateStr)).size };
}

const itemsText = (items) => `${items.length} hareket · ${minutesText(totalSeconds(items))}`;

function routineCard(r, { iconName = 'self_improvement', note = '' } = {}) {
    const el = document.createElement('div');
    el.className = 'st-card';
    el.innerHTML = `
        <button type="button" class="st-card-main">
            <span class="mzr-icon text-blue">${icon(iconName)}</span>
            <span class="st-card-text"><strong>${escapeHtml(r.name)}</strong><small>${escapeHtml([itemsText(r.items), note].filter(Boolean).join(' · '))}</small></span>
        </button>
        <button type="button" class="mzr-round st-play" aria-label="${escapeHtml(r.name)} seansını başlat">${icon('play_arrow')}</button>`;
    return el;
}

function renderRoutines() {
    const w = weekSummary();
    $('stretch-week').innerHTML = [[w.count, 'seans'], [w.minutes, 'dakika'], [w.days, 'gün']]
        .map(([n, t]) => `<div><strong>${n}</strong><small>${t}</small></div>`).join('');
    const resume = $('stretch-resume');
    resume.classList.toggle('hidden', !player);
    if (player) resume.querySelector('strong').textContent = `${player.meta.name} yarım kaldı`;

    const own = $('stretch-own');
    if (!routines.length) {
        own.innerHTML = '<p class="mzr-note st-hint">Kendi seansını kur: hareketleri seç, süreleri ayarla, sıraya diz. Aşağıdaki hazır seansları kopyalayıp değiştirebilirsin.</p>';
    } else {
        own.replaceChildren(...routines.map(r => {
            const el = routineCard(r);
            el.querySelector('.st-card-main').onclick = () => openRoutine(r, 'routine');
            el.querySelector('.st-play').onclick = () => startSession(r.items, { kind: 'routine', refId: r.id, name: r.name });
            return swipeRow(el, {
                onEdit: () => openEditor(r),
                onDelete: () => deleteWithUndo([routineRef(r.id)], { label: 'Seans silindi', errorText: 'Seans silinemedi.' })
            });
        }));
    }
    const presets = $('stretch-presets');
    if (!presets.childElementCount) presets.replaceChildren(...PRESETS.map(p => {
        const el = routineCard(p, { iconName: p.icon });
        el.querySelector('.st-card-main').onclick = () => openRoutine(p, 'preset');
        el.querySelector('.st-play').onclick = () => startSession(p.items, { kind: 'preset', refId: p.id, name: p.name });
        return el;
    }));
}

function renderMoves(list, chips, state, action, selected = null) {
    chips.innerHTML = ['Tümü', ...AREAS].map(a => `<button type="button" class="mzr-chip${a === state.area ? ' is-on' : ''}" data-area="${a}" aria-pressed="${a === state.area}">${a}</button>`).join('');
    const q = foldText(state.text.trim());
    const found = moveList.filter(m => (state.area === 'Tümü' || m.area === state.area) && (!q || foldText(`${m.name} ${m.area} ${KINDS[m.kind]} ${m.gear}`).includes(q)));
    list.innerHTML = found.length ? found.map(m => {
        const on = selected?.has(m.id);
        return `<button type="button" class="mzr-row st-move${on ? ' is-on' : ''}" data-${action}="${m.id}"${selected ? ` aria-pressed="${on}"` : ''}>
            <span class="st-thumb">${figureSvg(m.fig)}</span>
            <span class="mzr-row-label">${m.name}<small>${m.area} · ${KINDS[m.kind]}${m.gear && m.gear !== 'Mat' ? ` · ${m.gear}` : ''}</small></span>
            ${icon(selected ? (on ? 'check_circle' : 'add_circle') : 'chevron_right')}</button>`;
    }).join('') : '<p class="mzr-note">Eşleşen hareket yok.</p>';
}

function renderPhysio() {
    const box = $('stretch-programs');
    box.replaceChildren(...PROGRAMS.map(p => {
        const own = programSessions(p.id);
        const el = document.createElement('div');
        el.className = 'st-card';
        const note = own.length ? `${(Number(own[0].phase) || 0) + 1}. aşama · ${own.length} seans` : '3 aşamalı program';
        el.innerHTML = `<button type="button" class="st-card-main"><span class="mzr-icon ${own.length ? 'text-green' : 'text-blue'}">${icon(p.icon)}</span>
            <span class="st-card-text"><strong>${p.name}</strong><small>${note}</small></span>${icon('chevron_right')}</button>`;
        el.firstElementChild.onclick = () => openProgram(p.id);
        return el;
    }));
}

// ---------- Ayrıntı penceresi ----------
function openDetail(title, body, buttons) {
    $('stretch-detail-title').textContent = title;
    $('stretch-detail-body').innerHTML = body;
    $('stretch-detail-foot').replaceChildren(...buttons.map(([label, cls, run]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `mzr-btn ${cls}`;
        b.textContent = label;
        b.onclick = run;
        return b;
    }));
    openSheet('stretch-detail-modal');
}
const closeDetail = () => closeSheet('stretch-detail-modal');

const itemRows = (items) => `<div class="mzr-group">${items.map(i => `
    <button type="button" class="mzr-row st-move" data-info="${i.id}">
        <span class="st-thumb">${figureSvg(MOVES[i.id].fig)}</span>
        <span class="mzr-row-label">${MOVES[i.id].name}<small>${amountText(i)}</small></span>${icon('info')}
    </button>`).join('')}</div>`;

function moveBody(m) {
    return `
        <div class="st-stage">${figureSvg(m.fig, { label: `${m.name} çizimi` })}</div>
        <p class="mzr-note mzr-center">${m.area} · ${KINDS[m.kind]} · ${amountText(defaultItem(m.id))}${m.gear ? ` · ${m.gear}` : ''}</p>
        <ol class="mzr-steps">${m.steps.map(s => `<li>${s}</li>`).join('')}</ol>
        <div class="mzr-tip"><p><strong>İpucu:</strong> ${m.tip}</p></div>
        <div class="mzr-tip is-warn"><p><strong>Dikkat:</strong> ${m.stop}</p></div>`;
}

function openMove(id) {
    const m = MOVES[id];
    setTimeout(() => playFigure($('stretch-detail-body'), m.fig));
    openDetail(m.name, moveBody(m), [
        ['Seansa ekle', 'mzr-secondary', () => { closeDetail(); openEditor({ name: '', items: [defaultItem(id)] }); }],
        ['Şimdi yap', 'mzr-primary', () => startSession([defaultItem(id)], { kind: 'move', refId: id, name: m.name })]
    ]);
}

// Başka bir pencerenin üstünde hareket anlatımı (seans, program ve oynatıcıdan)
function openInfo(id) {
    $('stretch-info-title').textContent = MOVES[id].name;
    $('stretch-info-body').innerHTML = moveBody(MOVES[id]);
    openSheet('stretch-info-modal');
    playFigure($('stretch-info-body'), MOVES[id].fig);
}

function openRoutine(r, kind) {
    const remind = `<button type="button" class="mzr-link st-remind" data-remind-me>${icon('notifications')} Bu seans için hatırlatıcı kur</button>`;
    openDetail(r.name, `${r.note ? `<p class="mzr-text">${escapeHtml(r.note)}</p>` : ''}<p class="mzr-note">${itemsText(r.items)}</p>${itemRows(r.items)}${remind}`, [
        kind === 'routine'
            ? ['Düzenle', 'mzr-secondary', () => { closeDetail(); openEditor(r); }]
            : ['Kopyala', 'mzr-secondary', () => { closeDetail(); openEditor({ name: r.name, items: r.items }); }],
        ['Başlat', 'mzr-primary', () => startSession(r.items, { kind, refId: r.id, name: r.name })]
    ]);
    $('stretch-detail-body').querySelector('[data-remind-me]').onclick = async () => {
        closeDetail();
        try {
            const m = await import('./reminders.js');
            m.openReminderSheet(null, { title: r.name, kind: 'esneme', time: '19:00', repeat: 'daily', routineId: `${kind}:${r.id}` });
        } catch (err) {
            console.error('Hatırlatıcı açılamadı:', err);
            alert('Hatırlatıcı penceresi açılamadı. Bağlantını kontrol edip yeniden dene.');
        }
    };
}

// Hatırlatıcıdan gelen bağlantı: "routine:ID" ya da "preset:ID"
export function openRoutineById(ref, tries = 0) {
    const [kind, id] = String(ref).split(':');
    const r = (kind === 'preset' ? PRESETS : routines).find(x => x.id === id);
    if (r) return setTimeout(() => openRoutine(r, kind), 50);
    if (kind === 'routine' && tries < 10) setTimeout(() => openRoutineById(ref, tries + 1), 300);
}

// ---------- Fizyoterapi programı ----------
const painScale = (name, value) => `<div class="st-pain" role="radiogroup" aria-label="Ağrı, 0 ile 10 arası">${Array.from({ length: 11 }, (_, i) =>
    `<button type="button" role="radio" data-pain="${i}" data-level="${i <= 3 ? 'ok' : i <= 5 ? 'mid' : 'high'}" aria-checked="${i === value}">${i}</button>`).join('')}</div>`;

let program = null;   // açık program: { id, phase, pain, scale, picked }

function openProgram(id) {
    const advice = physioAdvice(programSessions(id));
    program = { id, phase: advice.phase, pain: null, scale: advice.scale || 1, picked: false };
    renderProgram();
}

function renderProgram() {
    const p = programById(program.id);
    const advice = physioAdvice(programSessions(p.id), program.pain);
    if (!program.picked) Object.assign(program, { phase: advice.phase, scale: advice.scale || 1 });
    const ph = p.phases[program.phase];
    const items = scaleItems(ph.items, program.scale);
    const list = (title, rows, cls) => `<details class="st-more ${cls}"><summary>${title}${icon('expand_more')}</summary><ul>${rows.map(r => `<li>${r}</li>`).join('')}</ul></details>`;
    const past = programSessions(p.id).filter(s => s.painAfter !== null && s.painAfter !== undefined).slice(0, 7).reverse();
    const keep = $('stretch-detail-body').scrollTop;
    const open = isSheetOpen('stretch-detail-modal') ? [...document.querySelectorAll('#stretch-detail-body details')].map(d => d.open) : [];
    openDetail(p.name, `
        <p class="mzr-text">${p.about}</p>
        ${list('Önce doktora gitmen gereken durumlar', p.flags, 'is-warn')}
        <div class="mzr-field"><span class="mzr-label">Şu an ağrın kaç? (0 yok, 10 dayanılmaz)</span>${painScale('now', program.pain)}</div>
        <div class="mzr-tip" role="status"><p>${advice.text}</p></div>
        <div class="mzr-seg" id="stretch-phases">${p.phases.map((x, i) => `<button type="button" data-phase="${i}" class="${i === program.phase ? 'is-on' : ''}" aria-pressed="${i === program.phase}">${x.name}</button>`).join('')}</div>
        <div><p class="mzr-text st-strong">${ph.goal}</p>
        <p class="mzr-note">${ph.often} · ${minutesText(totalSeconds(items))}${program.scale !== 1 ? ' · azaltılmış doz' : ''}</p>
        <p class="mzr-note">${program.phase < 2 ? 'Sonraki aşama' : 'Devamı'}: ${ph.next}</p></div>
        ${itemRows(items)}
        ${past.length ? `<div class="mzr-field"><span class="mzr-label">Son seanslarda ağrı (önce → sonra)</span><div class="st-history">${past.map(s => {
            const pb = s.painBefore == null || s.painBefore === '' ? '–' : (Number.isFinite(Number(s.painBefore)) ? Number(s.painBefore) : '–');
            const pa = s.painAfter == null || s.painAfter === '' ? '–' : (Number.isFinite(Number(s.painAfter)) ? Number(s.painAfter) : '–');
            const ds = String(s.dateStr || '');
            return `<span><b>${pb} → ${pa}</b><small>${escapeHtml(ds.slice(8))}.${escapeHtml(ds.slice(5, 7))}</small></span>`;
        }).join('')}</div></div>` : ''}
        ${list('Kaçın', p.avoid, '')}
        ${list('Ağrı kuralı', ['0-3 arası rahat, 4-5 kabul edilebilir, 6 ve üstü fazladır.', 'Seansta artan ağrı ertesi sabaha kadar eski hâline dönmeli.', 'Uyuşma, yayılan ağrı ya da güçsüzlük artıyorsa bırak.'], '')}
        <details class="st-more"><summary>Kaynaklar${icon('expand_more')}</summary><ul>${p.sources.map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a></li>`).join('')}</ul></details>`,
    [['Seansı başlat', 'mzr-primary', () => startSession(items, { kind: 'program', refId: p.id, name: p.name, phase: program.phase, painBefore: program.pain })]]);
    document.querySelectorAll('#stretch-detail-body details').forEach((d, i) => { if (open[i]) d.open = true; });
    $('stretch-detail-body').scrollTop = keep;
}

// ---------- Seans düzenleyici ----------
let draft = null;   // { id, name, items, saved }

function openEditor(r) {
    draft = { id: r.id || null, name: r.name || '', items: cleanItems(r.items).map((i, key) => ({ ...i, key })), next: 1000 };
    draft.saved = snapshot();
    $('stretch-edit-title').textContent = draft.id ? 'Seansı Düzenle' : 'Yeni Seans';
    $('stretch-edit-name').value = draft.name;
    renderEditor();
    openSheet('stretch-edit-modal');
    makeSortable();
}
const snapshot = () => JSON.stringify([draft.name, cleanItems(draft.items)]);

function stepper(key, field, value, unit) {
    return `<div class="st-stepper"><span class="mzr-step"><button type="button" data-step="${field}" data-key="${key}" data-dir="-1" aria-label="Azalt">${icon('remove')}</button><button type="button" data-step="${field}" data-key="${key}" data-dir="1" aria-label="Artır">${icon('add')}</button></span><b>${value} ${unit}</b></div>`;
}

function renderEditor() {
    $('stretch-edit-total').textContent = draft.items.length ? itemsText(draft.items) : 'Henüz hareket yok';
    $('stretch-edit-list').innerHTML = draft.items.map(i => {
        const m = MOVES[i.id];
        return `<div class="st-item" data-key="${i.key}">
            <div class="st-item-top"><span class="st-handle" aria-hidden="true">${icon('drag_indicator')}</span><span class="st-thumb">${figureSvg(m.fig)}</span>
                <span class="mzr-row-label">${m.name}${m.sides ? '<small>iki taraf</small>' : ''}</span>
                <button type="button" class="st-x" data-remove="${i.key}" aria-label="${m.name} çıkar">${icon('close')}</button></div>
            <div class="st-item-acts">${stepper(i.key, 'amount', i.amount, isTimed(m) ? 'sn' : 'tekrar')}${stepper(i.key, 'sets', i.sets, 'set')}</div></div>`;
    }).join('');
}

let sortable = null;
async function makeSortable() {
    if (typeof Sortable === 'undefined') {
        try { await window.__loadScript?.(window.__SORTABLE_URL); } catch { return; }
    }
    if (sortable || typeof Sortable === 'undefined') return;
    sortable = Sortable.create($('stretch-edit-list'), {
        handle: '.st-handle', animation: 180, forceFallback: true, fallbackTolerance: 4,
        onEnd: () => {
            const order = [...$('stretch-edit-list').children].map(el => Number(el.dataset.key));
            draft.items.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
        }
    });
}

async function closeEditor() {
    if (draft && snapshot() !== draft.saved && draft.items.length
        && !await showConfirm('Yaptığın değişiklikler kaydedilmedi.', { title: 'Çıkılsın mı?', ok: 'Çık' })) return;
    draft = null;
    closeSheet('stretch-edit-modal');
}

async function saveRoutine() {
    const btn = $('stretch-edit-save');
    if (btn.disabled || !draft) return;
    const name = $('stretch-edit-name').value.trim().slice(0, 60);
    if (!draft.items.length) return alert('En az bir hareket eklemelisin.');
    if (!name) return alert('Seansına bir ad girmelisin.');
    btn.disabled = true;
    try {
        const data = { name, items: cleanItems(draft.items), updatedAt: serverTimestamp() };
        await settleSave(draft.id ? updateDoc(routineRef(draft.id), data) : setDoc(routineRef(newId()), { ...data, createdAt: serverTimestamp() }));
        draft = null;
        closeSheet('stretch-edit-modal');
        tab = 'routines';
        render();
    } catch (err) {
        console.error('Seans kaydedilemedi:', err);
        alert('Seans kaydedilemedi.');
    } finally {
        btn.disabled = false;
    }
}

const renderPicker = () => {
    renderMoves($('stretch-pick-list'), $('stretch-pick-areas'), pickFilter, 'pick', new Set(draft.items.map(i => i.id)));
    $('stretch-pick-done').textContent = `Tamam (${draft.items.length})`;
};

// ---------- Seans oynatıcı ----------
// Süre bitiş anına göre hesaplanır; telefon kilitlenirse ya da ekrandan çıkılırsa durur.
let player = null;   // { steps, i, stage: 'prep'|'work', endsAt, left, paused, meta, activeMs, since, done, ... }
let ticker = null;
let wakeLock = null;
const VOICE_KEY = 'miz_stretch_voice';
const voiceOn = () => { try { return localStorage.getItem(VOICE_KEY) !== '0'; } catch { return true; } };

function say(text) {
    if (!voiceOn() || !window.speechSynthesis) return;
    try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'tr-TR';
        speechSynthesis.speak(u);
    } catch { /* konuşma desteklenmiyorsa bip yeter */ }
}

async function keepAwake(on) {
    try {
        if (!on) { await wakeLock?.release(); wakeLock = null; return; }
        if (!wakeLock || wakeLock.released) wakeLock = await navigator.wakeLock?.request('screen') || null;
    } catch { wakeLock = null; }
}

async function startSession(items, meta) {
    const steps = buildSteps(cleanItems(items));
    if (!steps.length) return;
    if (player && player.done.size && !await showConfirm(`"${player.meta.name}" yarım kaldı. Bırakıp yenisini başlatırsan yapılan kısmı kaydedilmez.`, { title: 'Yeni seans', ok: 'Yenisini başlat', danger: false })) return;
    unlockAudio();
    player = { steps, i: 0, stage: 'prep', left: 0, endsAt: 0, paused: true, meta: { phase: null, painBefore: null, ...meta }, activeMs: 0, since: 0, done: new Set(), id: newId() };
    closeDetail();
    goPlayer();
    enter(0);
    resume();
}

function goPlayer() {
    history.pushState({ view: 'view-stretch-player' }, '', '?view=view-stretch-player');
    window.showView('view-stretch-player');
}

function enter(i, stage = 'prep') {
    const s = player.steps[i];
    Object.assign(player, { i, stage, left: (stage === 'prep' ? s.prep : s.seconds) * 1000 });
    if (!player.paused) player.endsAt = Date.now() + player.left;
    if (stage === 'prep') {
        drawStep();
        say([MOVES[s.id].name, s.side].filter(Boolean).join(', '));
    } else {
        playBeep();
        navigator.vibrate?.(60);
    }
    paint();
}

function resume() {
    if (!player?.paused) return;
    player.paused = false;
    player.endsAt = Date.now() + player.left;
    player.since = Date.now();
    clearInterval(ticker);
    ticker = setInterval(tick, 200);
    keepAwake(true);
    paint();
}

function pause() {
    if (!player || player.paused) return;
    player.left = Math.max(0, player.endsAt - Date.now());
    player.activeMs += Date.now() - player.since;
    player.paused = true;
    clearInterval(ticker);
    keepAwake(false);
    try { window.speechSynthesis?.cancel(); } catch {}
    paint();
}

function tick() {
    if (!player || player.paused) return;
    player.left = player.endsAt - Date.now();
    if (player.left > 0) return paint();
    if (player.stage === 'prep') return enter(player.i, 'work');
    player.done.add(player.i);
    playBeep();
    if (player.i + 1 < player.steps.length) enter(player.i + 1);
    else finish();
}

function skip(dir) {
    if (!player) return;
    // Hareketin yarısından sonrası geçilirse yapılmış sayılır
    if (dir > 0 && player.stage === 'work' && player.left < player.steps[player.i].seconds * 500) player.done.add(player.i);
    const to = player.i + dir;
    if (to >= player.steps.length) return finish();
    enter(Math.max(0, to));
}

// Çizim sayaçla aynı tempoda: tekrarda her tekrar bir tur, tutmada duruşa girip nefesle hafifçe oynar
function posePhase() {
    if (!player) return 0;
    const s = player.steps[player.i];
    const m = MOVES[s.id];
    const total = (player.stage === 'prep' ? s.prep : s.seconds) * 1000;
    const sec = (total - (player.paused ? player.left : Math.max(0, player.endsAt - Date.now()))) / 1000;
    if (player.stage === 'prep') return cycle((sec % 4.5) / 4.5);
    if (m.per || m.kind === 'hareket') { const turn = m.per || 3; return cycle((sec % turn) / turn); }
    return cycle(0.1 + Math.min(1, sec / 1.6) * 0.32) * (0.965 + 0.035 * Math.cos(sec * 1.5));
}

function drawStep() {
    const s = player.steps[player.i];
    const m = MOVES[s.id];
    $('st-play-fig').innerHTML = figureSvg(m.fig, { label: `${m.name} çizimi` });
    playFigure($('st-play-fig'), m.fig, posePhase);
    $('st-play-name').textContent = m.name;
    $('st-play-tip').textContent = m.steps[1];
    $('st-play-count').textContent = `${player.i + 1} / ${player.steps.length}`;
    const next = player.steps[player.i + 1];
    $('st-play-next').textContent = next ? `Sırada: ${[MOVES[next.id].name, next.side].filter(Boolean).join(', ')}` : 'Son hareket';
}

const RING = 2 * Math.PI * 54;
function paint() {
    if (!player) return;
    const s = player.steps[player.i];
    const m = MOVES[s.id];
    const prep = player.stage === 'prep';
    const total = (prep ? s.prep : s.seconds) * 1000;
    const left = Math.max(0, player.left);
    const rep = Math.min(s.amount, Math.floor((total - left) / 1000 / (m.per || 1)) + 1);
    $('st-play-time').textContent = prep || isTimed(m) ? String(Math.ceil(left / 1000)) : `${rep}/${s.amount}`;
    $('st-play-unit').textContent = prep ? 'hazırlan' : isTimed(m) ? 'saniye' : 'tekrar';
    $('st-play-side').textContent = [s.side, s.sets > 1 ? `Set ${s.set}/${s.sets}` : ''].filter(Boolean).join(' · ') || KINDS[m.kind];
    const ring = $('st-play-ring');
    ring.style.strokeDashoffset = String(RING * (prep ? 1 : left / total));
    $('view-stretch-player').classList.toggle('is-prep', prep);
    const btn = $('st-play-toggle');
    btn.firstElementChild.textContent = player.paused ? 'play_arrow' : 'pause';
    btn.setAttribute('aria-label', player.paused ? 'Devam et' : 'Duraklat');
}

function leavePlayer() {
    if (history.state?.view === 'view-stretch-player') history.back();
    else window.showView('view-stretch');
}

async function quit() {
    if (!player) return leavePlayer();
    pause();
    if (!player.done.size) {
        player = null;
        return leavePlayer();
    }
    if (await showConfirm(`${player.steps.length} adımın ${player.done.size} tanesi bitti. Seans burada bitip kaydedilsin mi?`, { title: 'Seansı bitir', ok: 'Bitir', cancel: 'Devam et', danger: false })) finish();
}

let doneSession = null;
const NEXT_TEXT = {
    ease: 'Ağrı arttı, yük fazla geldi. Bir sonraki seansta dozu azaltacağım.',
    advance: 'Üç gündür rahat geçiyor. Sıradaki seansta sonraki aşamaya geçebilirsin.',
    stay: 'İyi gidiyor. Bir sonraki seansta aynı aşamayla devam et.'
};
function finish() {
    pause();
    const { meta, steps, done, activeMs, id } = player;
    player = null;
    if (!done.size) return leavePlayer();
    doneSession = {
        kind: meta.kind, refId: meta.refId || null, name: meta.name, phase: meta.phase, painBefore: meta.painBefore, painAfter: null,
        dateStr: formatLocalDateYMD(), durationSeconds: Math.round(activeMs / 1000), stepsDone: done.size, stepsTotal: steps.length
    };
    const ref = doc(db, "users", currentUid, "stretch_sessions", id);
    setDoc(ref, { ...doneSession, createdAt: serverTimestamp() }).catch(err => {
        console.error('Seans kaydedilemedi:', err);
        alert('Seans kaydedilemedi.');
    });
    doneSession.ref = ref;
    say('Seans bitti, eline sağlık');
    leavePlayer();
    renderDone();
    // Ekran değişince açık pencereler kapanır; önce o geçiş bitsin
    setTimeout(() => openSheet('stretch-done-modal'), 450);
}

function renderDone() {
    const s = doneSession;
    const isProgram = s.kind === 'program';
    const own = programSessions(s.refId).filter(x => x.id !== s.ref.id);
    $('stretch-done-body').innerHTML = `
        <div class="mzr-result"><span class="mzr-num">${minutesText(Number(s.durationSeconds) || 0)}</span><span class="mzr-note">${escapeHtml(s.name)} · ${Number(s.stepsDone) || 0}/${Number(s.stepsTotal) || 0} adım</span></div>
        ${isProgram ? `<div class="mzr-field"><span class="mzr-label">Şimdi ağrın kaç? (0 yok, 10 dayanılmaz)</span>${painScale('after', s.painAfter)}</div>
        ${s.painAfter === null ? '' : `<div class="mzr-tip" role="status"><p>${NEXT_TEXT[physioAdvice([s, ...own]).action]}</p></div>`}` : ''}`;
}

function ratePain(value) {
    doneSession.painAfter = value;
    renderDone();
    updateDoc(doneSession.ref, { painAfter: value }).catch(err => {
        console.error('Ağrı puanı kaydedilemedi:', err);
        alert('Ağrı puanı kaydedilemedi.');
    });
}

// Asistan seansı doğrudan başlatır
export function startFromAssistant(items, meta) {
    history.pushState({ view: 'view-stretch' }, '', '?view=view-stretch');
    return window.showView('view-stretch').then(() => startSession(items, meta));
}

// ---------- Kurulum ----------
let bound = false;
function bindEvents() {
    if (bound) return;
    bound = true;
    $('stretch-tabs').addEventListener('click', (e) => {
        const b = e.target.closest('[data-tab]');
        if (b) { tab = b.dataset.tab; render(); }
    });
    $('stretch-add').addEventListener('click', () => openEditor({ name: '', items: [] }));
    $('stretch-resume').addEventListener('click', () => { if (player) { goPlayer(); drawStep(); paint(); } });

    const listen = (areas, search, list, state, draw, attr, pick) => {
        $(areas).addEventListener('click', (e) => {
            const chip = e.target.closest('[data-area]');
            if (!chip) return;
            state().area = chip.dataset.area;
            const x = $(areas).scrollLeft;
            draw();
            $(areas).scrollLeft = x;
        });
        let searchTimer = null;
        $(search).addEventListener('input', (e) => {
            state().text = e.target.value;
            clearTimeout(searchTimer);
            searchTimer = setTimeout(draw, 130);
        });
        $(list).addEventListener('click', (e) => {
            const row = e.target.closest(`[data-${attr}]`);
            if (row) pick(row.dataset[attr]);
        });
    };
    listen('stretch-areas', 'stretch-search', 'stretch-move-list', () => filter, render, 'move', openMove);
    listen('stretch-pick-areas', 'stretch-pick-search', 'stretch-pick-list', () => pickFilter, renderPicker, 'pick', (id) => {
        if (draft.items.some(i => i.id === id)) draft.items = draft.items.filter(i => i.id !== id);
        else if (draft.items.length < 40) draft.items.push({ ...defaultItem(id), key: draft.next++ });
        renderPicker();
        renderEditor();
    });

    $('stretch-detail-body').addEventListener('click', (e) => {
        const info = e.target.closest('[data-info]');
        if (info) return openInfo(info.dataset.info);
        const phase = e.target.closest('[data-phase]');
        if (phase) { Object.assign(program, { phase: Number(phase.dataset.phase), scale: 1, picked: true }); return renderProgram(); }
        const pain = e.target.closest('[data-pain]');
        if (pain) { Object.assign(program, { pain: Number(pain.dataset.pain), picked: false }); renderProgram(); }
    });
    $('stretch-done-body').addEventListener('click', (e) => {
        const pain = e.target.closest('[data-pain]');
        if (pain) ratePain(Number(pain.dataset.pain));
    });
    $('stretch-done-ok').addEventListener('click', () => closeSheet('stretch-done-modal'));

    $('stretch-edit-name').addEventListener('input', (e) => { if (draft) draft.name = e.target.value; });
    $('stretch-edit-save').addEventListener('click', saveRoutine);
    $('stretch-edit-add').addEventListener('click', () => {
        pickFilter = { area: 'Tümü', text: '' };
        $('stretch-pick-search').value = '';
        renderPicker();
        openSheet('stretch-pick-modal');
    });
    $('stretch-pick-done').addEventListener('click', () => closeSheet('stretch-pick-modal'));
    $('stretch-edit-list').addEventListener('click', (e) => {
        const del = e.target.closest('[data-remove]');
        const btn = e.target.closest('[data-step]');
        if (del) draft.items = draft.items.filter(i => i.key !== Number(del.dataset.remove));
        else if (btn) {
            const item = draft.items.find(i => i.key === Number(btn.dataset.key));
            const [min, max, by] = btn.dataset.step === 'sets' ? LIMITS.sets : isTimed(MOVES[item.id]) ? LIMITS.s : LIMITS.r;
            item[btn.dataset.step] = Math.min(max, Math.max(min, item[btn.dataset.step] + by * Number(btn.dataset.dir)));
        } else return;
        renderEditor();
        if (btn) $('stretch-edit-list').querySelector(`[data-key="${btn.dataset.key}"][data-step="${btn.dataset.step}"][data-dir="${btn.dataset.dir}"]`)?.focus({ preventScroll: true });
    });

    const scrim = (id, close) => document.querySelector(`#${id} .mzr-scrim`).addEventListener('click', close);
    scrim('stretch-detail-modal', closeDetail);
    scrim('stretch-info-modal', () => closeSheet('stretch-info-modal'));
    scrim('stretch-pick-modal', () => closeSheet('stretch-pick-modal'));
    scrim('stretch-done-modal', () => closeSheet('stretch-done-modal'));
    scrim('stretch-edit-modal', closeEditor);

    $('st-play-close').addEventListener('click', quit);
    $('st-play-toggle').addEventListener('click', () => { unlockAudio(); if (player?.paused) resume(); else pause(); });
    $('st-play-prev').addEventListener('click', () => skip(-1));
    $('st-play-skip').addEventListener('click', () => skip(1));
    $('st-play-info').addEventListener('click', () => { if (player) { pause(); openInfo(player.steps[player.i].id); } });
    $('st-play-voice').addEventListener('click', () => {
        try { localStorage.setItem(VOICE_KEY, voiceOn() ? '0' : '1'); } catch {}
        syncVoice();
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') pause(); });
    document.addEventListener('viewChanged', (e) => {
        const view = e.detail.viewId;
        document.body.classList.toggle('st-playing', view === 'view-stretch-player');
        if (view === 'view-stretch-player') {
            if (player) { drawStep(); paint(); }
            else { history.replaceState({ view: 'view-stretch' }, '', '?view=view-stretch'); window.showView('view-stretch'); }
            return;
        }
        pause();
        if (view === 'view-stretch') { startListeners(); render(); }
        else stopListeners();
    });
}

function syncVoice() {
    const btn = $('st-play-voice');
    btn.firstElementChild.textContent = voiceOn() ? 'volume_up' : 'volume_off';
    btn.setAttribute('aria-pressed', String(voiceOn()));
    if (!voiceOn()) { try { window.speechSynthesis?.cancel(); } catch {} }
}

export function initStretch(uid) {
    currentUid = uid;
    bindEvents();
    syncVoice();
    render();
}

export function clearStretch() {
    pause();
    player = null;
    stopListeners();
    document.body.classList.remove('st-playing');
    currentUid = null;
    routines = [];
    sessions = [];
}
