import "./screens/movies.js";
import { db } from "./firebase-config.js";
import { collection, onSnapshot, serverTimestamp, doc, writeBatch, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, foldText, toMillisSafe, pickActiveMovie, movieSummary, pendingEdit } from "./utils.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { getDailySummaryRef } from "./dashboard.js";
import { openSheet, closeSheet, isSheetOpen } from "./sheet.js";
import { swipeRow, swipeTabs } from "./swipe.js";
import { slideTab } from "./motion.js";
import { deleteWithUndo } from "./undo.js";

const GROUPS = { watching: 'İzliyorum', watchlist: 'İzlenecek', completed: 'Bitti' };
const DONE_SHOWN = 5;
const SEARCH_FROM = 6;          // bundan az içerikte arama kutusu yer kaplamaz
const isMovie = (m) => m.type === 'movie';      // türsüz eski kayıtlar dizi sayılır
const SERIES_FIELDS = { totalSeason: 'total-season', totalEpisode: 'total-episode', season: 'season', episode: 'episode' };

let currentUid = null;
let movies = [];
let editId = null;
let type = 'all';
let search = '';
let allDone = false;
let movedAt = 0;                // satır başka gruba geçince hemen gelen ikinci dokunuş alttaki satıra işlemesin

const $ = (id) => document.getElementById(id);
const statusOf = (m) => GROUPS[m.status] ? m.status : 'watching';
const movieRef = (id) => doc(db, "users", currentUid, "movies", id);

function commit(change, nextMovies) {
    const batch = writeBatch(db);
    change(batch);
    writeSummary(batch, nextMovies);
    return batch.commit();
}

function writeSummary(batch, nextMovies) {
    batch.set(getDailySummaryRef(currentUid), movieSummary(pickActiveMovie(nextMovies)), { merge: true });
}

// ---------- Sonraki bölüm ----------
let heldOrder = null;           // art arda dokunurken satırlar yer değiştirmesin diye sabitlenen sıra

// Toplam 1 ise bölüm sayısı hiç girilmemiş demektir (asistanla eklenen diziler)
const knownEpisodes = (m) => Number(m.totalEpisode) > 1 ? Number(m.totalEpisode) : 0;

// Satırdaki düğme: başlama, sonraki bölüm, sonraki sezon ya da bitirme
function nextStep(m) {
    if (statusOf(m) === 'completed') return null;
    if (statusOf(m) === 'watchlist') return { label: 'Başla', data: { status: 'watching' } };
    if (isMovie(m)) return { label: 'İzledim', data: { status: 'completed' } };
    const season = Number(m.season) || 1;
    const episode = Number(m.episode) || 1;
    const total = knownEpisodes(m);
    if (!total || episode < total) return { label: '+1 bölüm', data: { episode: episode + 1 } };
    if (season < Number(m.totalSeason)) return { label: `${season + 1}. sezon`, data: { season: season + 1, episode: 1 } };
    return { label: 'Bitir', data: { status: 'completed' } };
}

function advance(id) {
    const movie = movies.find(m => m.id === id);
    const step = movie && nextStep(movie);
    if (!step || Date.now() - movedAt < 500) return;
    if (step.data.status) movedAt = Date.now();
    heldOrder = heldOrder || movies.map(m => m.id);
    const change = { ...step.data, updatedAt: new Date() };
    pendingStep.set(id, change);
    movies = movies.map(m => m.id === id ? { ...m, ...change } : m);
    render();
}

const pendingStep = pendingEdit((id, data) => {
    commit(batch => batch.update(movieRef(id), { ...data, updatedAt: serverTimestamp() }), movies).catch(e => {
        console.error(e);
        alert("Bölüm kaydedilemedi.");
    });
});

// ---------- Form ----------
function syncSeriesFields(mode) {
    const type = document.querySelector(`input[name="movie-${mode}-type-radio"]:checked`)?.value;
    $(`movie-${mode}-series-fields`).style.display = type === 'series' ? 'flex' : 'none';
}

function fillForm(mode, movie, defaults) {
    const type = movie ? (movie.type === 'movie' ? 'movie' : 'series') : 'movie';
    const status = movie ? statusOf(movie) : 'watching';
    $(`movie-${mode}-title`).value = movie?.title || '';
    document.querySelectorAll(`input[name="movie-${mode}-type-radio"]`).forEach(r => { r.checked = r.value === type; });
    document.querySelectorAll(`input[name="movie-${mode}-status"]`).forEach(r => { r.checked = r.value === status; });
    Object.entries(SERIES_FIELDS).forEach(([key, id]) => { $(`movie-${mode}-${id}`).value = Number(movie?.[key]) || defaults[key] || 1; });
    syncSeriesFields(mode);
}

function readForm(mode) {
    const title = $(`movie-${mode}-title`).value.trim();
    if (!title) {
        alert("Lütfen içerik adını gir.");
        return null;
    }
    const type = document.querySelector(`input[name="movie-${mode}-type-radio"]:checked`)?.value || 'movie';
    const status = document.querySelector(`input[name="movie-${mode}-status"]:checked`)?.value || 'watching';
    const data = { title, type, status };
    if (type === 'series') {
        const num = (key) => Math.max(1, parseInt($(`movie-${mode}-${SERIES_FIELDS[key]}`).value, 10) || 1);
        data.season = num('season');
        data.episode = num('episode');
        // Toplam, bulunulan yerden küçük kalamaz
        data.totalSeason = Math.max(num('totalSeason'), data.season);
        data.totalEpisode = Math.max(num('totalEpisode'), data.episode);
    }
    return data;
}

function openAdd() {
    fillForm('add', null, { totalEpisode: 10 });
    openSheet('movie-add-modal');
}

function openEdit(movie) {
    editId = movie.id;
    fillForm('edit', movie, {});
    openSheet('movie-edit-modal');
}

async function saveNew() {
    if (!isSheetOpen('movie-add-modal')) return;
    const data = currentUid && readForm('add');
    if (!data) return;
    const ref = doc(collection(db, "users", currentUid, "movies"));
    closeSheet('movie-add-modal');
    try {
        await commit(
            batch => batch.set(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }),
            [{ id: ref.id, ...data, updatedAt: new Date() }, ...movies.filter(m => m.id !== ref.id)]
        );
    } catch (e) {
        console.error(e);
        alert("İçerik eklenirken bir hata oluştu.");
    }
}

async function saveEdit() {
    if (!isSheetOpen('movie-edit-modal')) return;
    const id = editId;
    const data = movies.some(m => m.id === id) && readForm('edit');
    if (!data) return;
    closeSheet('movie-edit-modal');
    try {
        await commit(
            batch => batch.update(movieRef(id), { ...data, updatedAt: serverTimestamp() }),
            movies.map(m => m.id === id ? { ...m, ...data, updatedAt: new Date() } : m)
        );
    } catch (e) {
        console.error(e);
        alert("İçerik güncellenirken bir hata oluştu.");
    }
}

function removeMovie(id) {
    pendingStep.flush();
    const others = () => movies.filter(m => m.id !== id);
    return deleteWithUndo([movieRef(id)], {
        label: 'İçerik silindi',
        errorText: 'İçerik silinirken bir hata oluştu.',
        extra: batch => writeSummary(batch, others()),
        undoExtra: (batch, [data]) => writeSummary(batch, [{ id, ...data }, ...others()])
    });
}

// ---------- Görünüm ----------
function render() {
    const list = $('movies-list');
    $('movie-empty').classList.toggle('hidden', movies.length > 0);
    $('movie-tools').classList.toggle('hidden', movies.length < 2);
    $('movie-search-box').classList.toggle('hidden', movies.length < SEARCH_FROM && !search);
    const shown = movies.filter(m => (type === 'all' || isMovie(m) === (type === 'movie')) && (!search || foldText(m.title || 'İsimsiz').includes(search)));
    list.innerHTML = movies.length && !shown.length ? '<p class="mzr-note lib-none">Buna uyan bir kayıt yok.</p>' : '';
    for (const [status, title] of Object.entries(GROUPS)) {
        const all = shown.filter(m => statusOf(m) === status);
        if (!all.length) continue;
        const cutOff = status === 'completed' && !allDone && !search && all.length > DONE_SHOWN;
        const section = document.createElement('section');
        section.innerHTML = `<h2>${title} <small>${all.length}</small></h2><div class="mzr-group"></div>${cutOff ? `<button type="button" class="mzr-link">Tümünü göster (${all.length})</button>` : ''}`;
        section.querySelector('.mzr-link')?.addEventListener('click', () => { allDone = true; render(); });
        section.querySelector('.mzr-group').append(...(cutOff ? all.slice(0, DONE_SHOWN) : all).map(movieRow));
        list.append(section);
    }
}

function movieRow(movie) {
    const step = nextStep(movie), total = knownEpisodes(movie), episode = Number(movie.episode) || 1;
    const going = !isMovie(movie) && statusOf(movie) === 'watching';
    const sub = isMovie(movie) ? 'Film' : going ? `${Number(movie.season) || 1}. sezon, ${episode}${total ? ` / ${total}` : '.'} bölüm` : 'Dizi';
    const name = escapeHtml(movie.title || 'İsimsiz');
    const card = document.createElement('div');
    card.className = 'lib-row';
    card.innerHTML = `<button type="button" class="lib-main" aria-label="${name}, ${sub}. Düzenle">
            <span class="mzr-icon text-blue"><span class="material-symbols-rounded">${isMovie(movie) ? 'movie' : 'live_tv'}</span></span>
            <span class="lib-text"><b>${name}</b><small>${sub}</small>${going && total ? `<i class="lib-bar"><i style="width:${Math.min(100, episode / total * 100)}%"></i></i>` : ''}</span>
        </button>${step ? `<button type="button" class="episode-next" aria-label="${name}: ${step.label}">${step.label}</button>` : ''}`;
    const edit = () => { pendingStep.flush(); openEdit(movies.find(m => m.id === movie.id) || movie); };
    card.querySelector('.lib-main').onclick = edit;
    card.querySelector('.episode-next')?.addEventListener('click', () => advance(movie.id));
    return swipeRow(card, { onEdit: edit, onDelete: () => removeMovie(movie.id) });
}

// ---------- Oturum ----------
function startListener() {
    if (!currentUid) return;
    const q = query(collection(db, "users", currentUid, "movies"), orderBy("updatedAt", "desc"), limit(100));
    registerFirestoreListener('movies', onSnapshot(q, (snap) => {
        movies = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
            .sort((a, b) => toMillisSafe(b.updatedAt) - toMillisSafe(a.updatedAt));
        movies = pendingStep.apply(movies);
        if (heldOrder) movies.sort((a, b) => heldOrder.indexOf(a.id) - heldOrder.indexOf(b.id));
        render();
    }, (error) => console.error("Filmler alınamadı:", error)));
}

document.addEventListener('viewChanged', (e) => {
    pendingStep.flush();
    heldOrder = null;
    if (e.detail.viewId === 'view-movies') startListener();
    else unregisterFirestoreListener('movies');
});

let bound = false;
export function openItem(id) {
    if (!movies.length) return false;
    const movie = movies.find(m => m.id === id);
    if (movie) openEdit(movie);
}

export function initMovies(uid) {
    currentUid = uid;
    if (!bound) {
        bound = true;
        ['add', 'edit'].forEach(mode => document.querySelectorAll(`input[name="movie-${mode}-type-radio"]`)
            .forEach(r => r.addEventListener('change', () => syncSeriesFields(mode))));
    }
    $('movie-add-btn').onclick = $('movie-empty-add').onclick = openAdd;
    $('movie-search-input').oninput = (e) => { search = foldText(e.target.value); render(); };
    $('movie-type').onclick = (e) => {
        const btn = e.target.closest('[data-type]');
        if (!btn) return;
        type = btn.dataset.type;
        $('movie-type').querySelectorAll('button').forEach(b => { b.classList.toggle('is-on', b === btn); b.setAttribute('aria-pressed', b === btn); });
        render();
    };
    $('movie-add-backdrop').onclick = () => closeSheet('movie-add-modal');
    $('movie-edit-backdrop').onclick = () => closeSheet('movie-edit-modal');
    $('movie-add-save').onclick = saveNew;
    $('movie-edit-save').onclick = saveEdit;
    $('movie-edit-delete').onclick = () => { closeSheet('movie-edit-modal'); removeMovie(editId); };
    swipeTabs($('view-movies'), {
        canStep: (dir) => dir === -1,
        content: () => $('view-movies')?.querySelector('main'),
        onStep: (dir) => {
            if (dir !== -1) return false;
            const seg = $('view-movies')?.querySelector('.view-tabs');
            slideTab(seg, -1, () => {
                history.replaceState({ view: 'view-books' }, '', '?view=view-books');
                return window.showView('view-books');
            });
            return true;
        }
    });
}

export function clearMovies() {
    pendingStep.cancel();
    unregisterFirestoreListener('movies');
    currentUid = null;
    movies = [];
    heldOrder = null;
    editId = null;
    allDone = false;
    $('movies-list').innerHTML = '';
}
