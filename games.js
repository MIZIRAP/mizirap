// Oyunlar: hikâye ilerlemesi, serbest oyun, süre ve kayıt. Tahtalar games-play.js, metinler games-story.js dosyasındadır.
import "./screens/games.js";
import { db } from "./firebase-config.js";
import { doc, increment, onSnapshot, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { closeSheet, openSheet, showConfirm } from "./sheet.js";
import { CHAPTERS, STAGES } from "./games-story.js";
import { sceneSvg } from "./games-scene.js";
import { mountMines, mountSudoku } from "./games-play.js";
import { SUDOKU_LEVELS } from "./sudoku.js";
import { MINES_LEVELS } from "./mines.js";

const GAMES = {
    sudoku: {
        name: 'Sudoku', icon: 'grid_on', tint: 'text-blue', levels: SUDOKU_LEVELS, mount: mountSudoku,
        help: 'Her satırda, her sütunda ve kalın çizgili her kutuda 1\'den 9\'a kadar rakamlar birer kez bulunur. Kare seç, sonra rakama dokun. Emin değilsen Not\'u açıp adayları yaz. Aynı rakama ikinci kez dokunursan silinir.\n\nHatasız ve ipuçsuz bitirirsen 3 yıldız, en çok 3 hata ya da ipucuyla 2 yıldız alırsın.'
    },
    mines: {
        name: 'Mayın Tarlası', icon: 'flag', tint: 'text-red', levels: MINES_LEVELS, mount: mountMines,
        help: 'Açılan sayı, çevresindeki sekiz karede kaç mayın olduğunu söyler. Mayın sandığın kareye basılı tutup bayrak koy. Bir sayının bayrakları tamamsa sayıya dokun, kalan komşuları birden açılır.\n\nTahtalar tahmin gerektirmez, hepsi mantıkla biter. İlk patlayan mayın yedek hakkını götürür, ikincisi oyunu bitirir. Patlatmadan ve ipucu almadan bitirirsen 3 yıldız alırsın.'
    }
};
const EMPTY = { story: {}, best: {}, wins: {} };

let currentUid = null;
let progress = EMPTY;
let loaded = false, loadError = false;
let game = null;            // { id, kind, spec, title, stage, state, seconds, board }
let ticker = null;
let openNext = null;        // hikâye ekranına dönünce açılacak aşama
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
const doneSet = () => new Set(STAGES.filter(s => progress.story[s.id]).map(s => s.id));
const nextStage = () => STAGES.find(s => !progress.story[s.id]) || null;
const isUnlocked = (stage) => Boolean(progress.story[stage.id]) || stage === nextStage();
const progressDoc = () => doc(db, 'users', currentUid, 'games', 'progress');

function recordWin({ id, kind, stage, seconds }, earned) {
    const change = { wins: { [kind]: increment(1) }, updatedAt: serverTimestamp() };
    if (stage) {
        const old = progress.story[id];
        change.story = { [id]: { stars: Math.max(earned, old?.stars || 0), seconds: Math.min(seconds, old?.seconds || Infinity) } };
    } else {
        change.best = { [id]: Math.min(seconds, progress.best[id] || Infinity) };
    }
    // Çevrimdışıyken de hemen yerel kopyaya işlenir, sunucuya bağlantı gelince gider
    setDoc(progressDoc(), change, { merge: true }).catch(err => {
        console.error('Oyun ilerlemesi kaydedilemedi:', err);
        alert('İlerlemen kaydedilemedi. İnternet bağlantını kontrol et.');
    });
}

function listen() {
    registerFirestoreListener('games', onSnapshot(progressDoc(), (snap) => {
        const d = snap.data() || {};
        progress = { story: d.story || {}, best: d.best || {}, wins: d.wins || {} };
        loaded = true;
        loadError = false;
        renderHub();
    }, (err) => {
        console.error('Oyun ilerlemesi okunamadı:', err);
        loadError = true;
        renderHub();
    }));
}

// ---------- Hikâye ekranı ----------
const levelName = (stage) => stage.game === 'sudoku' ? SUDOKU_LEVELS[stage.level].name : `${stage.size[0]}×${stage.size[1]}, ${stage.size[2]} mayın`;

function stageRow(stage, saves) {
    const g = GAMES[stage.game];
    const won = progress.story[stage.id];
    if (!isUnlocked(stage)) {
        return `<div class="mzr-row gm-stage is-locked"><span class="mzr-icon">${icon('lock')}</span><span class="mzr-row-label">Kilitli<small>${g.name}</small></span></div>`;
    }
    const sub = saves[stage.id] ? 'Yarım kaldı' : `${g.name} · ${levelName(stage)}`;
    return `<button type="button" class="mzr-row mzr-row-btn gm-stage" data-stage="${stage.id}"><span class="mzr-icon ${g.tint}">${icon(g.icon)}</span><span class="mzr-row-label">${stage.title}<small>${sub}</small></span>${won ? stars(won.stars) : `<span class="material-symbols-rounded gm-go">chevron_right</span>`}</button>`;
}

function renderHub() {
    if (!$('games-scene')) return;
    $('games-chapters').classList.toggle('hidden', !loaded);
    $('games-continue').classList.toggle('hidden', !loaded);
    if (!loaded) {
        $('games-scene').innerHTML = sceneSvg(new Set());
        $('games-status').textContent = loadError ? 'İlerlemen okunamadı. İnternet bağlantını kontrol et.' : 'Yükleniyor…';
        return;
    }
    const done = doneSet();
    const next = nextStage();
    const saves = readSaves();
    const total = STAGES.reduce((sum, s) => sum + (progress.story[s.id]?.stars || 0), 0);
    $('games-scene').innerHTML = sceneSvg(done);
    $('games-status').textContent = next ? `${CHAPTERS.indexOf(next.chapter) + 1}. bölüm: ${next.chapter.title}. ${done.size} / ${STAGES.length} aşama, ${total} yıldız.`
        : `Fener yanıyor, koy açık. ${STAGES.length * 3} yıldızın ${total} tanesi sende.`;
    $('games-bar').style.width = `${done.size / STAGES.length * 100}%`;
    const go = $('games-continue');
    go.classList.toggle('hidden', !next);
    if (next) go.textContent = saves[next.id] ? 'Kaldığın yerden sürdür' : done.size ? `Sıradaki: ${next.title}` : 'Hikâyeye başla';

    const box = $('games-chapters');
    const opened = new Set([...box.querySelectorAll('details')].filter(d => d.open).map(d => d.dataset.chapter));
    const first = !box.childElementCount || box.dataset.current !== next?.chapter.id;
    box.dataset.current = next?.chapter.id;
    box.innerHTML = CHAPTERS.map((c, i) => {
        const won = c.stages.filter(s => done.has(s.id)).length;
        const isOpen = first ? c === next?.chapter : opened.has(c.id);
        return `<details class="st-more" data-chapter="${c.id}"${isOpen ? ' open' : ''}><summary><span>${i + 1}. ${c.title}</span><span class="gm-chapter-count">${won} / ${c.stages.length}${icon('expand_more')}</span></summary><div>${STAGES.filter(s => s.chapter === c).map(s => stageRow(s, saves)).join('')}</div></details>`;
    }).join('');

    for (const kind of Object.keys(GAMES)) {
        const wins = progress.wins[kind] || 0;
        const half = Object.keys(saves).some(id => id.startsWith(`${kind}-`));
        $(`games-free-${kind}`).textContent = half ? 'Yarım kalan oyunun var' : wins ? `${wins} oyun kazandın` : 'İstediğin zorlukta oyna';
    }
}

function openStage(id) {
    const stage = STAGES.find(s => s.id === id);
    if (!stage || !isUnlocked(stage)) return;
    const won = progress.story[id];
    $('game-stage-title').textContent = stage.title;
    $('game-stage-sub').textContent = `${GAMES[stage.game].name} · ${levelName(stage)}`;
    $('game-stage-body').innerHTML = `<p class="gm-tale">${stage.intro}</p>${won ? `<p class="gm-tale">${stage.outro}</p><div class="gm-result">${stars(won.stars)}<span>En iyi süren ${clock(won.seconds)}</span></div>` : ''}`;
    const start = $('game-stage-start');
    start.textContent = readSaves()[id] ? 'Sürdür' : won ? 'Tekrar oyna' : 'Başla';
    start.onclick = () => {
        closeSheet('game-stage-modal');
        startGame({ id, kind: stage.game, title: stage.title, stage, spec: stage.game === 'sudoku' ? { level: stage.level, seed: won ? undefined : stage.seed } : { size: stage.size } });
    };
    openSheet('game-stage-modal');
}

function openLevels(kind) {
    const g = GAMES[kind];
    const saves = readSaves();
    $('game-level-title').textContent = g.name;
    $('game-level-list').innerHTML = Object.entries(g.levels).map(([level, l]) => {
        const id = `${kind}-${level}`;
        const best = progress.best[id];
        const about = l.size ? `${l.size[0]}×${l.size[1]}, ${l.size[2]} mayın` : '';
        const sub = [saves[id] ? 'Yarım kaldı' : about, best ? `En iyi ${clock(best)}` : ''].filter(Boolean).join(' · ');
        return `<button type="button" class="mzr-row mzr-row-btn" data-level="${level}"><span class="mzr-row-label">${l.name}${sub ? `<small>${sub}</small>` : ''}</span>${icon('chevron_right')}</button>`;
    }).join('');
    $('game-level-list').onclick = (e) => {
        const level = e.target.closest('[data-level]')?.dataset.level;
        if (!level) return;
        closeSheet('game-level-modal');
        startFree(kind, level);
    };
    openSheet('game-level-modal');
}

const startFree = (kind, level) => startGame({
    id: `${kind}-${level}`, kind, title: GAMES[kind].name, level: GAMES[kind].levels[level].name,
    stage: null, spec: kind === 'sudoku' ? { level } : { size: GAMES[kind].levels[level].size }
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
    $('game-title').textContent = g.title;
    $('game-info').textContent = '';
    $('game-time').textContent = clock(g.seconds);
    $('game-board').innerHTML = '<div class="gm-wait"><div class="mzr-spinner"></div><p class="mzr-note">Hazırlanıyor…</p></div>';
    const mount = () => {
        if (game !== g || g.board) return;
        g.board = GAMES[g.kind].mount($('game-board'), {
            spec: g.spec,
            state: g.state,
            onChange: (state, info) => { g.state = state; $('game-info').textContent = g.level ? `${g.level} · ${info}` : info; if (!g.ended) saveGame(); },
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
    const earned = won ? starCount(g.kind, faults) : 0;
    const best = g.stage ? progress.story[g.id]?.seconds : progress.best[g.id];
    const after = doneSet();
    const isNew = won && g.stage && !after.has(g.id);
    if (won) {
        if (g.stage) after.add(g.id);
        recordWin(g, earned);
    }
    const follow = isNew ? STAGES[STAGES.findIndex(s => s.id === g.id) + 1] : null;

    $('game-end-title').textContent = !won ? 'Koy patladı' : isNew && !follow ? 'Fener yanıyor' : won && g.stage ? g.title : 'Bitirdin';
    $('game-end-body').innerHTML = won
        ? `${g.stage ? `<div class="gm-scene is-card">${sceneSvg(after)}</div><p class="gm-tale">${g.stage.outro}</p>` : ''}
           <div class="gm-result">${stars(earned)}<span>${clock(g.seconds)}${best && g.seconds < best ? ', yeni rekorun' : best ? `, rekorun ${clock(best)}` : ''}</span></div>`
        : '<p class="gm-tale">İkinci mayın da patladı. Yeni tahtada mayınların yeri değişir, ilk dokunuşun yine güvenli olur.</p>';
    const back = $('game-end-back'), next = $('game-end-next');
    back.textContent = g.stage ? 'Hikâyeye dön' : 'Oyunlara dön';
    next.textContent = !won ? 'Bir daha dene' : follow ? 'Sıradaki aşama' : 'Yeniden oyna';
    next.classList.toggle('hidden', Boolean(isNew && !follow));
    const close = () => { closeSheet('game-end-modal'); game = null; leaveGame(); };
    back.onclick = close;
    $('game-end-modal').querySelector('.mzr-scrim').onclick = () => { if (game === g) close(); else closeSheet('game-end-modal'); };
    next.onclick = () => {
        if (follow) { openNext = follow.id; close(); return; }
        closeSheet('game-end-modal');
        startGame({ id: g.id, kind: g.kind, title: g.title, level: g.level, stage: g.stage, spec: g.kind === 'sudoku' ? { level: g.spec.level } : g.spec });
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
        if (openNext) { const id = openNext; openNext = null; openStage(id); }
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
    $('games-continue').addEventListener('click', () => { const s = nextStage(); if (s) openStage(s.id); });
    $('view-games').addEventListener('click', (e) => {
        const stage = e.target.closest('[data-stage]'), free = e.target.closest('[data-free]');
        if (stage) openStage(stage.dataset.stage);
        else if (free) openLevels(free.dataset.free);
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
    ['game-stage-modal', 'game-level-modal'].forEach(id => $(id).querySelector('.mzr-scrim').addEventListener('click', () => closeSheet(id)));
}

export function clearGames() {
    unregisterFirestoreListener('games');
    clearInterval(ticker);
    game?.board?.stop();
    game = null;
    openNext = null;
    progress = EMPTY;
    loaded = false;
    document.body.classList.remove('gm-playing');
    currentUid = null;
}
