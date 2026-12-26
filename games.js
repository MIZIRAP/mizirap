// Oyunlar: oyun kutuları, zorluk seçimi, süre, rekor ve kayıt. Tahtalar games-play.js dosyasındadır.
import "./screens/games.js";
import { db } from "./firebase-config.js";
import { doc, increment, onSnapshot, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { closeSheet, openSheet, showConfirm } from "./sheet.js";
import { mountMines, mountSudoku } from "./games-play.js";
import { SUDOKU_LEVELS } from "./sudoku.js";
import { MINES_LEVELS } from "./mines.js";

const GAMES = {
    sudoku: {
        name: 'Sudoku', levels: SUDOKU_LEVELS, mount: mountSudoku,
        help: 'Her satırda, her sütunda ve kalın çizgili her kutuda 1\'den 9\'a kadar rakamlar birer kez bulunur. Kare seç, sonra rakama dokun. Emin değilsen Not\'u açıp adayları yaz. Aynı rakama ikinci kez dokunursan silinir.\n\nHatasız ve ipuçsuz bitirirsen 3 yıldız, en çok 3 hata ya da ipucuyla 2 yıldız alırsın.'
    },
    mines: {
        name: 'Mayın Tarlası', levels: MINES_LEVELS, mount: mountMines,
        help: 'Açılan sayı, çevresindeki sekiz karede kaç mayın olduğunu söyler. Mayın sandığın kareye basılı tutup bayrak koy. Bir sayının bayrakları tamamsa sayıya dokun, kalan komşuları birden açılır.\n\nTahtalar tahmin gerektirmez, hepsi mantıkla biter. İlk patlayan mayın yedek hakkını götürür, ikincisi oyunu bitirir. Patlatmadan ve ipucu almadan bitirirsen 3 yıldız alırsın.'
    }
};
const EMPTY = { best: {}, wins: {} };

let currentUid = null;
let progress = EMPTY;
let game = null;            // { id, kind, level, spec, state, seconds, board }
let ticker = null;
let bound = false;

const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const stars = (n) => `<span class="gm-stars" role="img" aria-label="${n} yıldız">${[1, 2, 3].map(k => `<span class="material-symbols-rounded${k <= n ? ' is-on' : ''}" aria-hidden="true">star</span>`).join('')}</span>`;
const starCount = (kind, faults) => faults === 0 ? 3 : faults <= (kind === 'sudoku' ? 3 : 1) ? 2 : 1;
const isShown = (id) => { const el = $(id); return Boolean(el) && !el.classList.contains('hidden'); };

// ---------- Yarım kalan oyunlar (yalnızca bu cihazda) ----------
const saveKey = () => `miz_games_${currentUid}`;
function readSaves() {
    try { return JSON.parse(localStorage.getItem(saveKey())) || {}; } catch { return {}; }
}
function writeSave(id, value) {
    const all = readSaves();
    if (value) all[id] = value; else delete all[id];
    try { localStorage.setItem(saveKey(), JSON.stringify(all)); } catch (err) { console.warn('Oyun saklanamadı:', err); }
}
const saveGame = () => { if (game?.state) writeSave(game.id, { state: game.state, seconds: game.seconds }); };

// ---------- İlerleme ----------
const progressDoc = () => doc(db, 'users', currentUid, 'games', 'progress');

function recordWin({ id, kind, seconds }) {
    const change = {
        wins: { [kind]: increment(1) },
        best: { [id]: Math.min(seconds, progress.best[id] || Infinity) },
        updatedAt: serverTimestamp()
    };
    // Çevrimdışıyken de hemen yerel kopyaya işlenir, sunucuya bağlantı gelince gider
    setDoc(progressDoc(), change, { merge: true }).catch(err => {
        console.error('Oyun sonucu kaydedilemedi:', err);
        alert('Sonucun kaydedilemedi. İnternet bağlantını kontrol et.');
    });
}

function listen() {
    registerFirestoreListener('games', onSnapshot(progressDoc(), (snap) => {
        const d = snap.data() || {};
        progress = { best: d.best || {}, wins: d.wins || {} };
        renderHub();
    }, (err) => console.error('Oyun rekorları okunamadı:', err)));
}

// ---------- Oyun kutuları ve zorluk seçimi ----------
function renderHub() {
    const saves = readSaves();
    for (const kind of Object.keys(GAMES)) {
        const wins = progress.wins[kind] || 0;
        const half = Object.keys(GAMES[kind].levels).some(level => saves[`${kind}-${level}`]);
        $(`games-sub-${kind}`).textContent = half ? 'Yarım kalan var' : wins ? `${wins} kez kazandın` : `${Object.keys(GAMES[kind].levels).length} zorluk`;
    }
}

function openLevels(kind) {
    const g = GAMES[kind];
    const saves = readSaves();
    $('game-level-title').textContent = g.name;
    $('game-level-list').innerHTML = Object.entries(g.levels).map(([level, l]) => {
        const id = `${kind}-${level}`;
        const best = progress.best[id];
        const about = l.about || `${l.size[0]}×${l.size[1]} kare, ${l.size[2]} mayın`;
        const sub = [saves[id] ? 'Yarım kaldı' : about, best ? `En iyi ${clock(best)}` : ''].filter(Boolean).join(' · ');
        return `<button type="button" class="mzr-row mzr-row-btn" data-level="${level}"><span class="mzr-row-label">${l.name}<small>${sub}</small></span>${icon('chevron_right')}</button>`;
    }).join('');
    $('game-level-list').onclick = (e) => {
        const level = e.target.closest('[data-level]')?.dataset.level;
        if (!level) return;
        closeSheet('game-level-modal');
        startLevel(kind, level);
    };
    openSheet('game-level-modal');
}

const startLevel = (kind, level) => startGame({
    id: `${kind}-${level}`, kind, level, spec: kind === 'sudoku' ? { level } : { size: GAMES[kind].levels[level].size }
});

// ---------- Oyun ekranı ----------
function startGame(next) {
    game?.board?.stop();
    const saved = readSaves()[next.id];
    game = { ...next, state: saved?.state || null, seconds: saved?.seconds || 0, board: null, ended: false };
    if (history.state?.view !== 'view-game') history.pushState({ view: 'view-game' }, '', '?view=view-game');
    window.showView('view-game');
}

function mountGame() {
    const g = game;
    $('game-title').textContent = GAMES[g.kind].name;
    $('game-info').textContent = '';
    $('game-time').textContent = clock(g.seconds);
    $('game-board').innerHTML = '<div class="gm-wait"><div class="mzr-spinner"></div><p class="mzr-note">Hazırlanıyor…</p></div>';
    const mount = () => {
        if (game !== g || g.board) return;
        g.board = GAMES[g.kind].mount($('game-board'), {
            spec: g.spec,
            state: g.state,
            onChange: (state, info) => { g.state = state; $('game-info').textContent = `${GAMES[g.kind].levels[g.level].name} · ${info}`; if (!g.ended) saveGame(); },
            onEnd: (result) => endGame(g, result)
        });
    };
    // Zor sudoku telefonda bir saniyeyi bulabilir; önce bekleme görünsün
    if (g.state) mount(); else requestAnimationFrame(() => setTimeout(mount, 30));
}

function leaveGame() {
    if (history.state?.view === 'view-game') history.back();
    else window.showView('view-games');
}

async function restart() {
    const g = game;
    if (!g?.board || g.ended) return;
    if (!await showConfirm('Bu oyundaki hamlelerin silinecek.', { title: 'Baştan başlansın mı?', ok: 'Baştan başla' })) return;
    if (game !== g || g.ended) return;
    g.board.stop();
    if (g.kind === 'sudoku' && g.state) {
        // Aynı sudoku boş hâline döner
        const given = [...g.state.given].map(Number);
        g.state = { ...g.state, cells: given, notes: Array(81).fill(0), mistakes: 0, hints: 0 };
    } else {
        g.state = null;
    }
    Object.assign(g, { seconds: 0, board: null });
    mountGame();
}

function endGame(g, { won, faults }) {
    if (game !== g || g.ended) return;
    g.ended = true;
    writeSave(g.id, null);
    const best = progress.best[g.id];
    if (won) recordWin(g);
    $('game-end-title').textContent = won ? 'Kazandın' : 'Mayına bastın';
    $('game-end-body').innerHTML = won
        ? `<div class="gm-result">${stars(starCount(g.kind, faults))}<span>${clock(g.seconds)}${best && g.seconds < best ? ', yeni rekorun' : best ? `, rekorun ${clock(best)}` : ''}</span></div>`
        : '<p class="mzr-text">İkinci mayın da patladı. Yeni tahtada mayınların yeri değişir, ilk dokunuşun yine güvenli olur.</p>';
    const next = $('game-end-next');
    next.textContent = won ? 'Yeniden oyna' : 'Bir daha dene';
    const close = () => { closeSheet('game-end-modal'); game = null; leaveGame(); };
    $('game-end-back').onclick = close;
    $('game-end-modal').querySelector('.mzr-scrim').onclick = () => { if (game === g) close(); else closeSheet('game-end-modal'); };
    next.onclick = () => {
        closeSheet('game-end-modal');
        startLevel(g.kind, g.level);
    };
    openSheet('game-end-modal');
}

function tick() {
    if (!game?.board || game.ended || document.hidden || !isShown('view-game') || document.body.classList.contains('mzr-sheet-open')) return;
    game.seconds++;
    $('game-time').textContent = clock(game.seconds);
    if (game.seconds % 10 === 0) saveGame();
}

function onViewChanged(e) {
    const view = e.detail?.viewId;
    document.body.classList.toggle('gm-playing', view === 'view-game');
    clearInterval(ticker);
    if (view === 'view-game') {
        if (!game) {
            history.replaceState({ view: 'view-games' }, '', '?view=view-games');
            window.showView('view-games');
            return;
        }
        if (!game.board) mountGame();
        ticker = setInterval(tick, 1000);
        return;
    }
    if (game?.board && !game.ended) saveGame();
    if (view === 'view-games') {
        if (currentUid) listen();
        renderHub();
    }
}

export function initGames(uid) {
    currentUid = uid;
    if (bound) return;
    bound = true;
    document.addEventListener('viewChanged', onViewChanged);
    document.addEventListener('visibilitychange', () => { if (document.hidden && game?.board && !game.ended) saveGame(); });
    document.addEventListener('keydown', (e) => {
        if (!game?.board || !isShown('view-game') || document.body.classList.contains('mzr-sheet-open') || e.ctrlKey || e.metaKey || e.altKey) return;
        const key = { Backspace: 'erase', Delete: 'erase' }[e.key] || e.key;
        if (game.kind === 'sudoku' && /^([1-9]|Arrow(Left|Right|Up|Down)|erase)$/.test(key)) { e.preventDefault(); game.board.press(key); }
    });
    $('view-games').addEventListener('click', (e) => {
        const kind = e.target.closest('[data-game]')?.dataset.game;
        if (kind) openLevels(kind);
    });
    $('game-exit').addEventListener('click', leaveGame);
    $('game-restart').addEventListener('click', restart);
    $('game-help').addEventListener('click', () => {
        if (!game) return;
        $('game-level-title').textContent = 'Nasıl oynanır?';
        $('game-level-list').onclick = null;
        $('game-level-list').innerHTML = GAMES[game.kind].help.split('\n\n').map(t => `<p class="mzr-text gm-help">${t}</p>`).join('');
        openSheet('game-level-modal');
    });
    $('game-level-modal').querySelector('.mzr-scrim').addEventListener('click', () => closeSheet('game-level-modal'));
}

export function clearGames() {
    unregisterFirestoreListener('games');
    clearInterval(ticker);
    game?.board?.stop();
    game = null;
    progress = EMPTY;
    document.body.classList.remove('gm-playing');
    currentUid = null;
}
