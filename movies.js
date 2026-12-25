import { db } from "./firebase-config.js";
import { collection, onSnapshot, serverTimestamp, doc, writeBatch, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, foldText, toMillisSafe, pickActiveMovie, movieSummary } from "./utils.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { getDailySummaryRef } from "./dashboard.js";
import { openSheet, closeSheet, showConfirm } from "./sheet.js";
import { makeSwipeRow } from "./swipe.js";
import { markChip } from "./exercises.js";

const STATUS = {
    watchlist: ['İstek Listesi', 'text-amber'],
    watching: ['İzliyorum', 'text-blue'],
    completed: ['Bitti', 'text-green']
};
const FILTERS = {
    'Tümü': () => true,
    'Film': (m) => m.type === 'movie',
    'Dizi': (m) => m.type !== 'movie',          // türsüz eski kayıtlar dizi sayılır
    'İzlenenler': (m) => m.status === 'completed',
    'İzlenecekler': (m) => m.status === 'watchlist',
    'Devam Edenler': (m) => statusOf(m) === 'watching'
};
const SERIES_FIELDS = { totalSeason: 'total-season', totalEpisode: 'total-episode', season: 'season', episode: 'episode' };

let currentUid = null;
let movies = [];
let editId = null;
let filter = 'Tümü';
let search = '';

const $ = (id) => document.getElementById(id);
const statusOf = (m) => STATUS[m.status] ? m.status : 'watching';
const movieRef = (id) => doc(db, "users", currentUid, "movies", id);

window.handleMovieSearch = (value) => {
    search = foldText(value);
    render();
};
window.filterMovies = (category, btn) => {
    filter = category;
    markChip(btn);
    render();
};

function commit(change, nextMovies) {
    const batch = writeBatch(db);
    change(batch);
    batch.set(getDailySummaryRef(currentUid), movieSummary(pickActiveMovie(nextMovies)), { merge: true });
    return batch.commit();
}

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

async function removeMovie() {
    const id = editId;
    if (!id || !await showConfirm("Bu içerik ve izleme kaydı silinecek.", { title: "İçeriği sil" })) return;
    closeSheet('movie-edit-modal');
    try {
        await commit(batch => batch.delete(movieRef(id)), movies.filter(m => m.id !== id));
    } catch (e) {
        console.error(e);
        alert("İçerik silinirken bir hata oluştu.");
    }
}

// ---------- Görünüm ----------
function render() {
    const list = $('movies-all-list-new');
    if (!list) return;
    const shown = movies.filter(m => FILTERS[filter](m) && (!search || foldText(m.title || 'İsimsiz').includes(search)));
    if (shown.length === 0) {
        list.innerHTML = `<p class="text-center text-ink-2 py-8 text-sm">${movies.length ? 'Hiçbir içerik bulunamadı.' : 'Henüz film ya da dizi eklemedin.'}</p>`;
        return;
    }
    list.innerHTML = '';
    shown.forEach(movie => {
        const isMovie = movie.type === 'movie';
        const [statusText, statusColor] = STATUS[statusOf(movie)];
        const sub = isMovie ? 'Film'
            : `Sezon ${Number(movie.season) || 1} • Bölüm ${Number(movie.episode) || 1}${movie.totalEpisode ? ` / ${Number(movie.totalEpisode)}` : ''}`;
        const row = document.createElement('div');
        row.className = "relative w-full overflow-hidden rounded-2xl mb-4 shadow-neo";
        row.innerHTML = `
            <div class="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2 z-0">
                <button type="button" class="edit-movie-btn w-12 h-12 rounded-2xl bg-blue text-white flex items-center justify-center" aria-label="İçeriği düzenle">
                    <span class="material-symbols-rounded text-xl">edit</span>
                </button>
            </div>
            <div class="card-content relative z-10 bg-page rounded-2xl p-4 flex gap-4 items-center" style="box-shadow: var(--raised);">
                <div class="w-12 h-12 shrink-0 rounded-xl flex items-center justify-center" style="box-shadow: var(--inset);">
                    <span class="material-symbols-rounded text-blue text-2xl">${isMovie ? 'movie' : 'live_tv'}</span>
                </div>
                <div class="flex flex-col flex-1 min-w-0">
                    <span class="text-sm font-bold text-ink truncate">${escapeHtml(movie.title || 'İsimsiz')}</span>
                    <div class="flex items-center gap-2">
                        <span class="text-xs text-ink-2 truncate">${sub}</span>
                        <span class="text-[10px] ${statusColor} font-bold ml-auto">${statusText}</span>
                    </div>
                </div>
            </div>`;
        const swipe = makeSwipeRow(row.querySelector('.card-content'), 80);
        row.querySelector('.edit-movie-btn').onclick = () => {
            swipe.close();
            openEdit(movie);
        };
        list.appendChild(row);
    });
}

// ---------- Oturum ----------
function startListener() {
    if (!currentUid) return;
    const q = query(collection(db, "users", currentUid, "movies"), orderBy("updatedAt", "desc"), limit(100));
    registerFirestoreListener('movies', onSnapshot(q, (snap) => {
        movies = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
            .sort((a, b) => toMillisSafe(b.updatedAt) - toMillisSafe(a.updatedAt));
        render();
    }, (error) => console.error("Filmler alınamadı:", error)));
}

document.addEventListener('viewChanged', (e) => {
    if (e.detail.viewId === 'view-movies') startListener();
    else unregisterFirestoreListener('movies');
});

let bound = false;
export function initMovies(uid) {
    currentUid = uid;
    if (!bound) {
        bound = true;
        ['add', 'edit'].forEach(mode => document.querySelectorAll(`input[name="movie-${mode}-type-radio"]`)
            .forEach(r => r.addEventListener('change', () => syncSeriesFields(mode))));
    }
    $('add-movie-btn-new').onclick = openAdd;
    $('movie-add-backdrop').onclick = () => closeSheet('movie-add-modal');
    $('movie-edit-backdrop').onclick = () => closeSheet('movie-edit-modal');
    $('movie-add-save').onclick = saveNew;
    $('movie-edit-save').onclick = saveEdit;
    $('movie-edit-delete').onclick = removeMovie;
    startListener();
}

export function clearMovies() {
    unregisterFirestoreListener('movies');
    currentUid = null;
    movies = [];
    editId = null;
    const list = $('movies-all-list-new');
    if (list) list.innerHTML = '';
}
