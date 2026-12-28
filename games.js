// Oyunlar: oyun kutuları, zorluk seçimi, süre, rekor ve kayıt. Oyunların listesi games-list.js, her oyun kendi dosyasındadır.
import "./screens/games.js";
import { db } from "./firebase-config.js";
import { doc, getDoc, getDocFromCache, increment, onSnapshot, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { closeSheet, openSheet, showConfirm } from "./sheet.js";
import { GAMES } from "./games-list.js";
import { TILES, confetti } from "./game-fx.js";
import { formatLocalDateYMD } from "./utils.js";

const EMPTY = { best: {}, wins: {} };

let currentUid = null;
let progress = EMPTY;
let game = null;            // { id, kind, level, state, seconds, board }
let ticker = null;
let bound = false;
let loaded = false;
let listening = false;
let pendingFlush = Promise.resolve();

const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const stars = (n) => `<span class="gm-stars" role="img" aria-label="${n} yıldız">${[1, 2, 3].map(k => `<span class="material-symbols-rounded${k <= n ? ' is-on' : ''}" aria-hidden="true">star</span>`).join('')}</span>`;
// Rekorun nasıl yazıldığı ve hangisinin daha iyi olduğu
const RECORDS = {
    time: { better: Math.min, text: (v) => `En iyi ${clock(v)}` },
    tries: { better: Math.min, text: (v) => `En iyi ${v}. denemede` },
    score: { better: Math.max, text: (v) => `En iyi ${v} puan` },
    section: { better: Math.max, text: (v, g, l) => l.total ? `${Math.min(v, l.total)} / ${l.total} ${g.unit}` : `${v} ${g.unit} geçtin` }
};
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
const saveGame = () => { if (game?.state) writeSave(game.id, { state: game.state, seconds: game.seconds, daily: Boolean(GAMES[game.kind].levels[game.level].daily) }); };

// ---------- İlerleme ----------
const progressDoc = () => doc(db, 'users', currentUid, 'games', 'progress');

export async function saveResult({ id, kind }, won, value) {
    if (!currentUid) return;
    const ref = progressDoc();
    let old = progress.best[id];
    if (!loaded) {
        const snap = await getDoc(ref).catch(() => getDocFromCache(ref)).catch(() => null);
        old = snap?.data()?.best?.[id];
    }
    const best = old === undefined ? value : RECORDS[GAMES[kind].record].better(value, old);
    const improved = old === undefined || best !== old;
    const change = { updatedAt: serverTimestamp() };
    if (improved) {
        change.best = { [id]: best };
        progress = { ...progress, best: { ...progress.best, [id]: best } };
    }
    if (won) change.wins = { [kind]: increment(1) };
    if (!improved && !won) return;
    // Çevrimdışıyken de hemen yerel kopyaya işlenir, sunucuya bağlantı gelince gider
    setDoc(ref, change, { merge: true }).catch(err => {
        console.error('Oyun sonucu kaydedilemedi:', err);
        alert('Sonucun kaydedilemedi. İnternet bağlantını kontrol et.');
    });
}

// Bitiş animasyonu sırasında sayfa yenilendiyse bekleyen oyun sonucunu bir kez kaydeder
export function flushPendingEnds() {
    if (!currentUid) return Promise.resolve(0);
    const saves = readSaves();
    const tasks = [];
    for (const [id, saved] of Object.entries(saves)) {
        const pending = saved?.state?.pendingEnd;
        if (!pending) continue;
        const kind = Object.keys(GAMES).find(k => id.startsWith(`${k}-`));
        if (!kind) continue;
        if (pending.keep) {
            delete saved.state.pendingEnd;
            writeSave(id, saved);
        } else {
            writeSave(id, null);
        }
        const type = GAMES[kind];
        const value = type.record === 'time' ? (saved.seconds || 0) : pending.record;
        if (pending.won || type.record === 'score') tasks.push(saveResult({ id, kind }, Boolean(pending.won), value));
    }
    if (!tasks.length) return Promise.resolve(0);
    const run = Promise.all(tasks).then(() => tasks.length);
    pendingFlush = pendingFlush.then(() => run, () => run);
    return run;
}

function listen() {
    if (listening) return;
    listening = true;
    registerFirestoreListener('games', onSnapshot(progressDoc(), (snap) => {
        const d = snap.data() || {};
        progress = { best: d.best || {}, wins: d.wins || {} };
        if (snap.exists() || !snap.metadata.fromCache) loaded = true;
        flushPendingEnds();
        renderHub();
    }, (err) => console.error('Oyun rekorları okunamadı:', err)));
}

function unlisten() {
    if (!listening) return;
    listening = false;
    unregisterFirestoreListener('games');
}

// ---------- Oyun kutuları ve zorluk seçimi ----------
function drawHub() {
    $('games-grid').innerHTML = Object.entries(GAMES).map(([kind, g]) => `<button type="button" class="tool-card-item gm-tile" data-game="${kind}" style="--a:${TILES[kind][0]};--b:${TILES[kind][1]};--edge:${TILES[kind][2]}">${TILES[kind][3]}<strong>${g.name}</strong><small id="games-sub-${kind}"></small></button>`).join('');
}

function renderHub() {
    const saves = readSaves();
    for (const [kind, g] of Object.entries(GAMES)) {
        const wins = progress.wins[kind] || 0;
        const half = Object.keys(g.levels).some(level => isHalf(saves[`${kind}-${level}`]));
        $(`games-sub-${kind}`).textContent = half ? 'Yarım kalan var' : wins ? `${wins} kez kazandın` : `${Object.keys(g.levels).length} seçenek`;
    }
}

// Bitmiş günün kelimesi de saklanır ama yarım kalan sayılmaz
const isHalf = (save) => Boolean(save) && !save.state?.done && !save.state?.pendingEnd && (!save.state?.day || save.state.day === formatLocalDateYMD() || !save.daily);

function openLevels(kind) {
    const g = GAMES[kind];
    const saves = readSaves();
    $('game-level-title').textContent = g.name;
    let group = null;
    $('game-level-list').innerHTML = Object.entries(g.levels).map(([level, l]) => {
        const id = `${kind}-${level}`;
        const best = progress.best[id];
        const about = l.about || `${l.size[0]}×${l.size[1]} kare, ${l.size[2]} mayın`;
        const solved = l.daily && saves[id]?.state.done && saves[id].state.day === formatLocalDateYMD();
        const sub = [solved ? 'Bugünkü bitti' : isHalf(saves[id]) ? 'Yarım kaldı' : about, best !== undefined ? RECORDS[g.record].text(best, g, l) : ''].filter(Boolean).join(' · ');
        const head = l.group && l.group !== group ? `<p class="gm-group">${group = l.group}</p>` : '';
        return `${head}<button type="button" class="mzr-row mzr-row-btn" data-level="${level}"><span class="mzr-row-label">${l.name}<small>${sub}</small></span>${icon('chevron_right')}</button>`;
    }).join('');
    $('game-level-list').onclick = (e) => {
        const level = e.target.closest('[data-level]')?.dataset.level;
        if (!level) return;
        closeSheet('game-level-modal');
        startLevel(kind, level);
    };
    openSheet('game-level-modal');
}

const startLevel = (kind, level) => startGame({ id: `${kind}-${level}`, kind, level });

/** Asistanın açtığı oyun. Oyunlar ekranı açıkken çağrılır; rekorlar gelince başlar ki bölümler baştan başlamasın. */
export async function startFromAssistant(kind, level) {
    for (let i = 0; i < 60 && !loaded; i++) await new Promise(r => setTimeout(r, 50));
    startLevel(kind, level);
}

// ---------- Oyun ekranı ----------
function dropGame() {
    game?.board?.stop();
    game = null;
}

function startGame(next) {
    game?.board?.stop();
    flushPendingEnds();
    let saved = readSaves()[next.id];
    if (saved && (saved.daily ? saved.state?.day !== formatLocalDateYMD() : saved.state?.done)) saved = null;      // dünün ya da bitmiş oyun
    game = { ...next, state: saved?.state || null, seconds: saved?.seconds || 0, board: null, ended: false };
    if (history.state?.view !== 'view-game') history.pushState({ view: 'view-game' }, '', '?view=view-game');
    window.showView('view-game');
}

function mountGame() {
    const g = game;
    $('view-game').dataset.kind = g.kind;       // sahnenin renkleri (games.css)
    $('game-title').textContent = GAMES[g.kind].name;
    $('game-info').textContent = '';
    $('game-time').textContent = clock(g.seconds);
    $('game-board').innerHTML = '<div class="gm-wait"><div class="mzr-spinner"></div><p class="mzr-note">Hazırlanıyor…</p></div>';
    const type = GAMES[g.kind], level = type.levels[g.level];
    $('game-restart').classList.toggle('hidden', Boolean(level.daily));
    // Oyunun dosyası ilk açılışta iner; zor sudoku telefonda bir saniyeyi bulabilir, önce bekleme görünsün
    const pause = g.state ? null : new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
    Promise.all([type.load().then(async m => { await m.prepare?.(); return m; }), pause, pendingFlush]).then(([m]) => {
        if (game !== g || g.board) return;
        g.board = m.mount($('game-board'), {
            spec: level.spec,
            state: g.state,
            best: progress.best[g.id],
            section: (progress.best[g.id] || 0) + 1,
            onChange: (state, info) => { g.state = state; $('game-info').textContent = `${level.group ? `${level.group}, ` : ''}${level.name} · ${info}`; if (!g.ended) saveGame(); },
            onEnd: (result) => endGame(g, result)
        });
        if (g.board.done) g.ended = true;
    }).catch(err => {
        console.error('Oyun açılamadı:', err);
        if (game === g) $('game-board').innerHTML = `<div class="gm-wait"><p class="mzr-text">${navigator.onLine ? 'Oyun açılamadı. İnternet bağlantını kontrol edip tekrar dene.' : 'Bu oyun henüz cihaza inmedi. İnternet bağlantısı gelince açabilirsin.'}</p></div>`;
    });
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
    const { reset } = GAMES[g.kind];
    g.state = reset ? reset(g.state) : null;
    Object.assign(g, { seconds: 0, board: null });
    mountGame();
}

// result: { won, faults ya da stars, record, title, text, html, picture, keep }
function endGame(g, result) {
    if (game !== g || g.ended) return;
    g.ended = true;
    if (!result.keep) writeSave(g.id, null);
    else if (g.state?.pendingEnd) { delete g.state.pendingEnd; saveGame(); }
    const type = GAMES[g.kind];
    const { won } = result;
    const best = progress.best[g.id];
    const value = type.record === 'time' ? g.seconds : result.record;
    // Puanlı oyunlarda kaybedilen oyun da rekor olabilir
    if (won || type.record === 'score') saveResult(g, won, value);
    const isBest = best !== undefined && value !== best && RECORDS[type.record].better(value, best) === value;
    const earned = result.stars ?? (result.faults === undefined ? 0 : result.faults === 0 ? 3 : result.faults <= type.faultStars ? 2 : 1);
    const note = type.record === 'time' ? (isBest ? ', yeni rekorun' : best !== undefined ? `, rekorun ${clock(best)}` : '') : isBest && type.record !== 'section' ? ', yeni rekorun' : '';
    $('game-end-title').textContent = result.title || (won ? 'Kazandın' : 'Bitti');
    $('game-end-body').innerHTML = `${result.picture ? `<div class="gm-picture">${result.picture}</div>` : ''}${result.html || ''}${result.text ? `<p class="mzr-text">${result.text}</p>` : ''}
        ${won || type.record === 'score' ? `<div class="gm-result">${won && earned ? stars(earned) : `<span>${type.record === 'score' ? `${value} puan` : 'Süre'}</span>`}<span>${clock(g.seconds)}${note}</span></div>` : ''}`;
    // Bitiş anında ekrandan çıkıldıysa sonuç kaydedilir, pencere açılmaz
    if (!isShown('view-game')) { dropGame(); renderHub(); return; }
    const next = $('game-end-next');
    next.textContent = type.record === 'section' ? (type.unit === 'resim' ? 'Sıradaki resim' : 'Sıradaki bölüm') : won || type.record === 'score' ? 'Yeniden oyna' : 'Bir daha dene';
    next.classList.toggle('hidden', Boolean(type.levels[g.level].daily));
    const close = () => { closeSheet('game-end-modal'); dropGame(); leaveGame(); };
    $('game-end-back').onclick = close;
    $('game-end-modal').querySelector('.mzr-scrim').onclick = () => { if (game === g) close(); else closeSheet('game-end-modal'); };
    next.onclick = () => {
        closeSheet('game-end-modal');
        startLevel(g.kind, g.level);
    };
    openSheet('game-end-modal');
    if (won) confetti();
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
        if (currentUid) listen();
        if (!game.board) mountGame();
        ticker = setInterval(tick, 1000);
        return;
    }
    if (game?.board && !game.ended) saveGame();
    if (game?.ended) closeSheet('game-end-modal');
    if (game) {
        dropGame();
        const boardEl = $('game-board');
        if (boardEl) boardEl.innerHTML = '';
    }
    if (view === 'view-games') {
        if (currentUid) listen();
        renderHub();
    } else {
        unlisten();
    }
}

export function initGames(uid) {
    currentUid = uid;
    if (bound) return;
    bound = true;
    drawHub();
    document.addEventListener('viewChanged', onViewChanged);
    document.addEventListener('visibilitychange', () => { if (document.hidden && game?.board && !game.ended) saveGame(); });
    document.addEventListener('keydown', (e) => {
        if (!game?.board || !isShown('view-game') || document.body.classList.contains('mzr-sheet-open') || e.ctrlKey || e.metaKey || e.altKey) return;
        const key = { Backspace: 'erase', Delete: 'erase' }[e.key] || e.key;
        if (GAMES[game.kind].keys?.test(key) && game.board.press) { e.preventDefault(); game.board.press(key); }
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
    unlisten();
    clearInterval(ticker);
    dropGame();
    progress = EMPTY;
    loaded = false;
    document.body.classList.remove('gm-playing');
    currentUid = null;
}
