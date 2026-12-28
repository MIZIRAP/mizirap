// Hareket kütüphanesi: kas adları, kas haritası verisi, favoriler ve kullanıcının eklediği hareketler.
import { escapeHtml, foldText } from "./utils.js";
import { openSheet, closeSheet } from "./sheet.js";
import { offerUndo } from "./undo.js";
import { db } from "./firebase-config.js";
import { deleteField, doc, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { EXERCISE_LIST } from "./exercise-list.js";

const MUSCLE_MAP_URL = 'assets/exercises/muscle-map.js?v=20261226-1';
const PANZOOM_URL = 'https://cdn.jsdelivr.net/npm/@panzoom/panzoom@4.6.2/dist/panzoom.min.js';

// Kas haritasındaki her kasın Türkçe adı ve uygulamadaki kategorisi
const MUSCLES = {
    chest: ['Göğüs', 'Göğüs'],
    'upper-back': ['Sırt', 'Sırt'],
    'lower-back': ['Bel', 'Sırt'],
    trapezius: ['Trapez', 'Sırt'],
    deltoids: ['Omuz', 'Omuz'],
    neck: ['Boyun', 'Omuz'],
    biceps: ['Biceps', 'Biceps'],
    forearm: ['Ön Kol', 'Biceps'],
    triceps: ['Triceps', 'Triceps'],
    abs: ['Karın', 'Karın'],
    obliques: ['Yan Karın', 'Karın'],
    quadriceps: ['Ön Bacak', 'Bacak'],
    hamstring: ['Arka Bacak', 'Bacak'],
    adductors: ['İç Bacak', 'Bacak'],
    calves: ['Kalf', 'Bacak'],
    tibialis: ['Kaval', 'Bacak'],
    gluteal: ['Kalça', 'Kalça']
};

const CUSTOM_MUSCLES = {
    'Göğüs': ['chest'],
    'Sırt': ['upper-back'],
    'Omuz': ['deltoids'],
    'Bacak': ['quadriceps', 'hamstring'],
    'Biceps': ['biceps'],
    'Triceps': ['triceps'],
    'Karın': ['abs'],
    'Kalça': ['gluteal']
};

let uid = null;
let mapPromise = null;
let category = 'Tümü';
let searchTerm = '';
let openItem = null;          // penceresi açık olan liste satırı
let panzoom = null;
let onWheel = null;

const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// ---------- Kas bilgisi ----------
function musclesOf(name) {
    const map = window.EXERCISE_MUSCLE_MAPPING;
    return map && hasOwn(map, name) ? map[name] : null;
}

// Hareketin ana kasının Türkçe adı ("Arka Bacak")
export function exerciseRegion(name, fallback = 'Tüm Vücut') {
    const key = musclesOf(name)?.primary?.[0];
    return key ? (MUSCLES[key]?.[0] || fallback) : fallback;
}

// Ana kasın filtrelerdeki kategorisi ("Bacak")
export function exerciseCategory(name, fallback = 'Diğer') {
    const key = musclesOf(name)?.primary?.[0];
    return key ? (MUSCLES[key]?.[1] || fallback) : fallback;
}

export function exerciseInCategory(name, cat) {
    if (cat === 'Tümü') return true;
    const m = musclesOf(name);
    if (!m) return false;
    return [...(m.primary || []), ...(m.secondary || [])].some(key => {
        const c = MUSCLES[key]?.[1];
        return c === cat || (cat === 'Bacak' && c === 'Kalça');
    });
}

export const exerciseNames = () => Object.keys(window.EXERCISE_MUSCLE_MAPPING || {});

// Kas haritası büyük olduğu için ilk ihtiyaçta yüklenir; özel hareketler yüklenince eklenir
export function ensureMuscleMap() {
    if (window.EXERCISE_MUSCLE_MAPPING) return Promise.resolve();
    if (!mapPromise) {
        mapPromise = window.__loadScript(MUSCLE_MAP_URL)
            .then(registerCustomMuscles)
            .catch((err) => { mapPromise = null; throw err; });
    }
    return mapPromise;
}

// ---------- Kullanıcının eklediği hareketler ----------
const customKey = (id = uid) => `miz_custom_exercises_${id}`;

// Hesaptaki kayıt: users/{uid}/settings/exercises { custom: { ad: kas grubu }, favorites: { ad: true } }.
// Cihazdaki liste onun kopyasıdır; ekran beklemeden çizilir ve çevrimdışı çalışır.
let unsubscribe = null;
const syncedKey = (id = uid) => `miz_exercises_synced_${id}`;
function saveRemote(change, id = uid) {
    setDoc(doc(db, "users", id, "settings", "exercises"), change, { merge: true }).catch(err => console.error('Hareketler hesaba kaydedilemedi:', err));
}

function readList(key) {
    try {
        const list = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

const registered = new Set();   // haritaya bizim eklediğimiz adlar (hazır kayıtlara dokunma)
const customExercises = () => (uid ? readList(customKey()) : []);

function registerCustomMuscles() {
    const map = window.EXERCISE_MUSCLE_MAPPING;
    if (!map) return;
    customExercises().forEach(ex => {
        if (hasOwn(map, ex.name)) return;
        map[ex.name] = { primary: CUSTOM_MUSCLES[ex.muscleGroup] || [], secondary: [] };
        registered.add(ex.name);
    });
}

function unregisterCustom(name) {
    if (registered.delete(name) && window.EXERCISE_MUSCLE_MAPPING) delete window.EXERCISE_MUSCLE_MAPPING[name];
}

const items = () => Array.from(document.querySelectorAll('#exercise-list-container .exercise-item'));
const nameOf = (item) => item.querySelector('h4').textContent.trim();

const itemHtml = (name, muscle, custom = false) => `
    <div ${custom ? 'data-custom="true" ' : ''}class="bg-page p-4 rounded-2xl flex items-center justify-between active:scale-[0.99] transition-transform exercise-item mb-3 cursor-pointer" style="box-shadow: var(--raised);">
        <div class="flex items-center gap-4">
            <div class="w-12 h-12 rounded-full bg-page flex items-center justify-center text-ink font-bold" style="box-shadow: var(--inset);">${escapeHtml(name.charAt(0).toLocaleUpperCase('tr-TR'))}</div>
            <div>
                <h4 class="font-semibold text-body-md text-ink tracking-tight">${escapeHtml(name)}</h4>
                <p class="text-xs text-ink-2 capitalize">Ana Kas: ${escapeHtml(muscle)}</p>
            </div>
        </div>
        <div class="flex items-center gap-2">
            <button type="button" class="p-2 text-ink-2 transition-colors exercise-fav-btn flex items-center justify-center" data-action="toggleFav" aria-label="Favori">
                <span class="material-symbols-rounded text-xl">star</span>
            </button>
            <span class="material-symbols-rounded text-ink-2">chevron_right</span>
        </div>
    </div>`;

// Hazır liste Antrenman ilk açılınca bir kez çizilir
function drawBuiltIns() {
    const box = document.getElementById('exercise-list-container');
    if (!box || box.childElementCount) return;
    box.innerHTML = Object.entries(EXERCISE_LIST).map(([group, list]) => `
    <div class="mb-4 exercise-category" data-category="${group}">
        <div class="flex items-center justify-between mb-2 py-1">
            <h2 class="text-h2 font-bold text-ink">${group}</h2>
        </div>
        <div class="flex flex-col gap-2">${list.map(([name, muscle]) => itemHtml(name, muscle)).join('')}</div>
    </div>`).join('');
}

function addToLibrary({ name, muscleGroup }) {
    const group = Array.from(document.querySelectorAll('#exercise-list-container .exercise-category'))
        .find(g => g.dataset.category === muscleGroup);
    if (!group || items().some(i => nameOf(i) === name)) return;
    group.querySelector('.flex.flex-col.gap-2').insertAdjacentHTML('beforeend', itemHtml(name, muscleGroup, true));
}

// ---------- Favoriler ----------
const favKey = (id = uid) => `miz_fav_exercises_${id}`;

function paintStar(btn, on) {
    if (!btn) return;
    btn.classList.toggle('is-fav', on);
    btn.setAttribute('aria-pressed', String(on));
}

function syncFavorites() {
    const favs = new Set(uid ? readList(favKey()) : []);
    items().forEach(item => {
        const on = favs.has(nameOf(item));
        item.dataset.fav = String(on);
        paintStar(item.querySelector('.exercise-fav-btn'), on);
    });
    if (openItem) paintStar(document.getElementById('sheet-fav-btn'), openItem.dataset.fav === 'true');
}

function toggleFavorite(item) {
    if (!uid || !item) return;
    const name = nameOf(item);
    const favs = readList(favKey());
    const next = favs.includes(name) ? favs.filter(f => f !== name) : [...favs, name];
    localStorage.setItem(favKey(), JSON.stringify(next));
    saveRemote({ favorites: { [name]: next.includes(name) ? true : deleteField() } });
    syncFavorites();
    applyFilters();
}

// ---------- Filtre ----------
function applyFilters() {
    let totalVisible = 0;
    document.querySelectorAll('#exercise-list-container .exercise-category').forEach(group => {
        let any = false;
        group.querySelectorAll('.exercise-item').forEach(item => {
            const inTab = category === 'Tümü'
                || (category === 'Favoriler' ? item.dataset.fav === 'true' : group.dataset.category === category);
            const show = inTab && (!searchTerm || foldText(nameOf(item)).includes(searchTerm));
            item.classList.toggle('hidden', !show);
            any = any || show;
            if (show) totalVisible++;
        });
        group.classList.toggle('hidden', !any);
    });
    const box = document.getElementById('exercise-list-container');
    if (box) {
        let empty = document.getElementById('exercise-empty-msg');
        if (!empty) {
            empty = document.createElement('p');
            empty.id = 'exercise-empty-msg';
            empty.className = 'mzr-note mzr-center py-8 hidden';
            box.appendChild(empty);
        }
        empty.textContent = category === 'Favoriler' && !searchTerm ? 'Henüz favori hareketin yok.' : 'Eşleşen hareket yok.';
        empty.classList.toggle('hidden', totalVisible > 0);
    }
}

let searchTimer = null;
window.handleExerciseSearch = (value) => {
    searchTerm = foldText(value);
    clearTimeout(searchTimer);
    searchTimer = setTimeout(applyFilters, 130);
};

window.filterExercises = (cat, btn) => {
    category = cat;
    markChip(btn);
    applyFilters();
};

// Seçili filtre düğmesinin görünümü (kütüphane, ilerleme ve film listesi)
export function markChip(btn) {
    if (!btn) return;
    btn.parentElement.querySelectorAll('button').forEach(b => {
        const on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
    });
}

// ---------- Hareket penceresi ----------
function showExercise(item) {
    openItem = item;
    const name = nameOf(item);
    document.getElementById('sheet-exercise-name').textContent = name;
    // Hazır hareketler kütüphanenin parçasıdır; yalnızca kullanıcının ekledikleri silinebilir
    document.getElementById('sheet-delete-btn').classList.toggle('hidden', item.dataset.custom !== 'true');
    paintStar(document.getElementById('sheet-fav-btn'), item.dataset.fav === 'true');
    openSheet('exercise-bottom-sheet');

    const mapEl = document.getElementById('sheet-interactive-map');
    if (mapEl) mapEl.innerHTML = '';
    Promise.all([ensureMuscleMap(), window.__loadScript(PANZOOM_URL)]).then(() => {
        if (openItem !== item) return;
        window.renderMuscleMap(name);
        const map = document.getElementById('sheet-interactive-map');
        const wrap = map.parentElement;
        if (panzoom) panzoom.destroy();
        if (onWheel) wrap.removeEventListener('wheel', onWheel);
        panzoom = window.Panzoom(map, { maxScale: 4, minScale: 0.8, contain: 'outside', step: 0.2 });
        onWheel = panzoom.zoomWithWheel;
        wrap.addEventListener('wheel', onWheel);
        document.getElementById('zoom-in').onclick = () => panzoom.zoomIn();
        document.getElementById('zoom-out').onclick = () => panzoom.zoomOut();
        document.getElementById('zoom-reset').onclick = () => panzoom.reset();
    }).catch(err => {
        console.warn('Kas haritası yüklenemedi:', err);
        if (openItem === item && mapEl) {
            mapEl.innerHTML = '<p class="mzr-note mzr-center px-4">Kas haritası çevrimdışı yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.</p>';
        }
    });
}

document.addEventListener('click', (e) => {
    const item = e.target.closest('#exercise-list-container .exercise-item');
    if (!item) return;
    if (e.target.closest('.exercise-fav-btn')) toggleFavorite(item);
    else showExercise(item);
});

window.toggleSheetFav = () => toggleFavorite(openItem);
window.closeExerciseSheet = () => closeSheet('exercise-bottom-sheet');
window.closeAddExerciseSheet = () => closeSheet('add-exercise-bottom-sheet');
window.openAddExerciseSheet = () => {
    document.getElementById('newExerciseName').value = '';
    openSheet('add-exercise-bottom-sheet');
};

window.saveNewExercise = () => {
    if (!uid) return;
    const name = document.getElementById('newExerciseName').value.trim();
    if (!name) {
        alert('Lütfen hareket adını gir.');
        return;
    }
    if (items().some(i => foldText(nameOf(i)) === foldText(name))) {
        alert('Bu adda bir hareket zaten var.');
        return;
    }
    const ex = { name, muscleGroup: document.querySelector('input[name="newExerciseMuscle"]:checked').value };
    localStorage.setItem(customKey(), JSON.stringify([...customExercises(), ex]));
    saveRemote({ custom: { [name]: ex.muscleGroup } });
    registerCustomMuscles();
    addToLibrary(ex);
    syncFavorites();
    applyFilters();
    window.closeAddExerciseSheet();
};

window.deleteCurrentExercise = () => {
    const item = openItem;
    if (!uid || !item || item.dataset.custom !== 'true') return;
    const name = nameOf(item);
    const deleted = customExercises().find(ex => ex.name === name);
    const wasFav = readList(favKey()).includes(name);
    localStorage.setItem(customKey(), JSON.stringify(customExercises().filter(ex => ex.name !== name)));
    localStorage.setItem(favKey(), JSON.stringify(readList(favKey()).filter(f => f !== name)));
    saveRemote({ custom: { [name]: deleteField() }, favorites: { [name]: deleteField() } });
    unregisterCustom(name);
    item.remove();
    openItem = null;
    window.closeExerciseSheet();
    applyFilters();
    if (!deleted) return;
    offerUndo('Hareket silindi', () => {
        if (!customExercises().some(ex => ex.name === name)) localStorage.setItem(customKey(), JSON.stringify([...customExercises(), deleted]));
        if (wasFav) localStorage.setItem(favKey(), JSON.stringify([...new Set([...readList(favKey()), name])]));
        saveRemote({ custom: { [name]: deleted.muscleGroup }, ...(wasFav && { favorites: { [name]: true } }) });
        addToLibrary(deleted);
        registerCustomMuscles();
        syncFavorites();
        applyFilters();
    });
};

// ---------- Oturum ----------
const EXERCISE_VIEWS = new Set(['view-workout', 'view-my-splits', 'view-exercise-library', 'view-progress', 'view-active-session']);

function startExercisesListener(userId) {
    if (!userId || unsubscribe) return;
    unsubscribe = onSnapshot(doc(db, "users", userId, "settings", "exercises"), snap => {
        // Çevrimdışı ve daha önce hiç okunmamışsa "kayıt yok" yanıtı güvenilir değildir
        if (uid === userId && (snap.exists() || !snap.metadata.fromCache)) receive(snap.data() || {});
    }, err => console.error('Hareketler okunamadı:', err));
}

function stopExercisesListener() {
    unsubscribe?.();
    unsubscribe = null;
}

document.addEventListener('viewChanged', (e) => {
    if (!uid) return;
    if (EXERCISE_VIEWS.has(e.detail?.viewId)) startExercisesListener(uid);
    else stopExercisesListener();
});

export function initExercises(userId) {
    clearExercises();
    uid = userId;
    drawBuiltIns();
    redraw();
    startExercisesListener(userId);
}

// Hesaptaki liste cihaza yazılır. İlk seferde cihazda birikmiş kayıtlar hesaba eklenir.
function receive({ custom = {}, favorites = {} }) {
    const group = (name) => hasOwn(CUSTOM_MUSCLES, custom[name]) ? custom[name] : 'Göğüs';
    const remote = { custom: Object.keys(custom).map(name => ({ name, muscleGroup: group(name) })), favorites: Object.keys(favorites) };
    if (localStorage.getItem(syncedKey()) !== '1') {
        const extra = { custom: customExercises().filter(ex => !hasOwn(custom, ex.name)), favorites: readList(favKey()).filter(n => !hasOwn(favorites, n)) };
        remote.custom.push(...extra.custom);
        remote.favorites.push(...extra.favorites);
        localStorage.setItem(syncedKey(), '1');
        if (extra.custom.length || extra.favorites.length) saveRemote(asMaps(extra));
    }
    const same = (key, list) => JSON.stringify([...readList(key)].map(v => v.name || v).sort()) === JSON.stringify(list.map(v => v.name || v).sort());
    if (same(customKey(), remote.custom) && same(favKey(), remote.favorites)) return;
    localStorage.setItem(customKey(), JSON.stringify(remote.custom));
    localStorage.setItem(favKey(), JSON.stringify(remote.favorites));
    redraw();
}
const asMaps = ({ custom, favorites }) => ({ custom: Object.fromEntries(custom.map(ex => [ex.name, ex.muscleGroup])), favorites: Object.fromEntries(favorites.map(n => [n, true])) });

function redraw() {
    const names = new Set(customExercises().map(ex => ex.name));
    [...registered].filter(n => !names.has(n)).forEach(unregisterCustom);
    items().forEach(i => { if (i.dataset.custom === 'true' && !names.has(nameOf(i))) i.remove(); });
    customExercises().forEach(addToLibrary);
    registerCustomMuscles();
    syncFavorites();
    applyFilters();
}

export function clearExercises() {
    unsubscribe?.();
    unsubscribe = null;
    [...registered].forEach(unregisterCustom);
    items().forEach(i => { if (i.dataset.custom === 'true') i.remove(); });
    openItem = null;
    uid = null;
}

// ---------- Yedek ----------
export const backupExercises = (userId) => ({
    custom: readList(customKey(userId)),
    favorites: readList(favKey(userId))
});

// Cihazdakilerle birleştirir; aynı adlı hareket yedekteki hâline döner. Yüklenen kayıt sayısını verir
export function restoreExercises(userId, data) {
    const listOf = (v) => (Array.isArray(v) ? v : []);
    const cleanName = (v) => (typeof v === 'string' ? v.trim() : '');
    const builtIn = new Set(Object.values(EXERCISE_LIST).flat().map(([name]) => foldText(name)));

    const custom = listOf(data?.custom)
        .map(ex => ({ name: cleanName(ex?.name), muscleGroup: ex?.muscleGroup }))
        .filter(ex => ex.name && hasOwn(CUSTOM_MUSCLES, ex.muscleGroup) && !builtIn.has(foldText(ex.name)));
    const favorites = [...new Set(listOf(data?.favorites).map(cleanName).filter(Boolean))];
    if (custom.length + favorites.length === 0) return 0;

    const byName = new Map([...readList(customKey(userId)), ...custom].map(ex => [foldText(ex.name), ex]));
    localStorage.setItem(customKey(userId), JSON.stringify([...byName.values()]));
    localStorage.setItem(favKey(userId), JSON.stringify([...new Set([...readList(favKey(userId)), ...favorites])]));
    saveRemote(asMaps({ custom, favorites }), userId);
    if (uid === userId) redraw();
    return custom.length + favorites.length;
}
