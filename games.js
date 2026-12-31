// Oyunlar: oyun kutuları, zorluk seçimi, süre, rekor, altın kumbarası ve kayıt. Oyunların listesi games-list.js, her oyun kendi dosyasındadır.
import "./screens/games.js";
import { db } from "./firebase-config.js";
import { doc, getDoc, getDocFromCache, increment, onSnapshot, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { closeSheet, openSheet, showConfirm } from "./sheet.js";
import { GAMES } from "./games-list.js";
import { HINT_COST, START_COINS, coinBalance, hintButtonHtml, hintCost, insufficientCoinsText, winCoins } from "./games-coins.js";
import { levelLock, levelScore } from "./games-locks.js";
import { gearOf, lootOf, perkCost, weaponCost } from "./squad-gear.js";
import { TILES, confetti, loadArt } from "./game-fx.js";
import { formatLocalDateYMD } from "./utils.js";
import { gamesWon, paintGamesBox } from "./dashboard.js";
import { buzz, fx, fxPrefs, isIos, setFxPrefs, soundActive, wakeSound } from "./game-sound.js";

const EMPTY = { best: {}, wins: {}, levelWins: {}, coins: 0, squad: {}, petshop: null };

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
const coinIcon = () => `<span class="material-symbols-rounded gm-coin-ic" aria-hidden="true">paid</span>`;
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const stars = (n) => `<span class="gm-stars" role="img" aria-label="${n} yıldız">${[1, 2, 3].map(k => `<span class="material-symbols-rounded${k <= n ? ' is-on' : ''}" aria-hidden="true">star</span>`).join('')}</span>`;
const starsOf = (type, r) => r?.stars ?? (r?.faults === undefined ? 0 : r.faults === 0 ? 3 : r.faults <= type.faultStars ? 2 : 1);

// Rekorun nasıl yazıldığı ve hangisinin daha iyi olduğu
const RECORDS = {
    time: { better: Math.min, text: (v) => `En iyi ${clock(v)}` },
    tries: { better: Math.min, text: (v) => `En iyi ${v}. denemede` },
    score: { better: Math.max, text: (v) => `En iyi ${v} puan` },
    section: { better: Math.max, text: (v, g, l) => l.total ? `${Math.min(v, l.total)} / ${l.total} ${g.unit}` : `${v} ${l.unit || g.unit} geçtin` }
};
const isShown = (id) => { const el = $(id); return Boolean(el) && !el.classList.contains('hidden'); };

// ---------- Kumbara ----------
const balance = () => coinBalance(progress.coins);

function renderCoins() {
    if (loaded && currentUid) paintGamesBox(currentUid, { coins: balance(), won: gamesWon(progress.wins) });
    const val = loaded ? String(balance()) : '…';
    const label = loaded ? `Altın kumbarası: ${balance()} altın. Kurallar için dokun.` : 'Altın kumbarası yükleniyor';
    for (const id of ['games-bank', 'game-bank']) {
        const btn = $(id);
        if (!btn) continue;
        btn.setAttribute('aria-label', label);
        const span = btn.querySelector('.gm-bank-val');
        if (span) span.textContent = val;
    }
}

function spendCoins(cost) {
    if (!currentUid || !loaded) return { ok: false, message: 'Kumbara yükleniyor, bir saniye bekle.' };
    const have = balance();
    if (have < cost) return { ok: false, message: insufficientCoinsText(cost, have) };
    progress = { ...progress, coins: (Number(progress.coins) || 0) - cost };
    renderCoins();
    setDoc(progressDoc(), { coins: increment(-cost), updatedAt: serverTimestamp() }, { merge: true }).catch(err => {
        console.error('Altın harcaması kaydedilemedi:', err);
    });
    return { ok: true, balance: balance() };
}

// ---------- Takım Koşusu gelişimi (kurallar squad-gear.js) ----------
let heldLoot = 0;           // kayıt okunmadan toplanan ganimet
const squadGear = () => gearOf(progress.squad, progress.best);
const squadLoot = () => lootOf(progress.squad, progress.best);
/** Ganimet ilk yazmada toplam olarak, sonra artış olarak gider; geliştirme düzeyi aynı yazmadadır */
function writeSquad(change, delta) {
    const first = !Number.isFinite(progress.squad?.loot), total = squadLoot() + delta;
    progress = { ...progress, squad: { ...progress.squad, ...change, ...(change.w && { w: { ...progress.squad?.w, ...change.w } }), loot: total } };
    setDoc(progressDoc(), { squad: { ...change, loot: first ? total : increment(delta) }, updatedAt: serverTimestamp() }, { merge: true }).catch(err => {
        console.error('Takım Koşusu kaydedilemedi:', err);
        alert('Takımın gelişimi kaydedilemedi. İnternet bağlantını kontrol et.');
    });
}
function bankLoot(n) {
    if (!currentUid) return;
    if (!loaded) { heldLoot += n; return; }
    writeSquad({}, n);
}
function upgradeSquad(kind, id) {
    const gear = squadGear(), now = kind === 'weapon' ? gear.weapons[id] : gear.perks[id], cost = kind === 'weapon' ? weaponCost(now) : perkCost(now);
    if (!currentUid || !loaded || now === undefined || cost === undefined || squadLoot() < cost) { fx('no'); return false; }
    writeSquad(kind === 'weapon' ? { w: { [id]: now + 1 } } : { [id]: now + 1 }, -cost);
    fx('power');
    return true;
}
async function openArmory(onChange) {
    const { armoryHtml } = await import('./squad-armory.js'), list = $('game-level-list');
    listKind = null;
    $('game-level-title').textContent = 'Cephanelik';
    const draw = () => { list.innerHTML = armoryHtml(squadGear(), squadLoot()); };
    list.onclick = (e) => {
        const b = e.target.closest('[data-weapon], [data-perk], [data-wear]');
        if (!b) return;
        const { weapon, perk, wear } = b.dataset;
        if (wear) { if (!loaded || wear === squadGear().weapon) return; writeSquad({ use: wear }, 0); fx('select'); }
        else if (!upgradeSquad(weapon ? 'weapon' : 'perk', weapon || perk)) return;
        draw();
        list.querySelector(wear ? `[data-wear="${wear}"]` : `[data-${weapon ? 'weapon' : 'perk'}="${weapon || perk}"]`)?.focus({ preventScroll: true });
        onChange();
    };
    draw();
    openSheet('game-level-modal');
}

// ---------- Pati Dükkânı'nın kaydı (alanları petshop-core.js shopOf okur) ----------
function savePetshop({ day, cash, up, rooms, book, stay, pups, album, homes, own, look }) {
    if (!currentUid || !loaded) return;
    const petshop = { day, cash, up, rooms, book, stay, pups, album, homes, own, look };
    progress = { ...progress, petshop };
    setDoc(progressDoc(), { petshop, updatedAt: serverTimestamp() }, { merge: true }).catch(err => {
        console.error('Dükkân kaydedilemedi:', err);
        alert('Dükkânın kaydedilemedi. İnternet bağlantını kontrol et.');
    });
}
/** Kayıt okunmadan dükkân açılmaz; yoksa boş dükkân eskisinin üstüne yazılırdı */
async function waitSaves() {
    for (let i = 0; i < 160 && !loaded; i++) await new Promise(r => setTimeout(r, 50));
    if (!loaded) throw new Error('Dükkânın kaydı okunamadı');
}

function createHintController(level) {
    const cost = hintCost(level);
    return {
        cost,
        label: hintButtonHtml(cost),
        aria: `İpucu, ${cost} altın`,
        check: () => {
            const have = balance();
            if (!loaded || have < cost) fx('no');
            if (!loaded) return { ok: false, message: 'Kumbara yükleniyor, bir saniye bekle.' };
            if (have < cost) return { ok: false, message: insufficientCoinsText(cost, have) };
            return { ok: true };
        },
        charge: () => { const paid = spendCoins(cost); fx(paid.ok ? 'hint' : 'no'); return paid; }
    };
}

// ---------- Ses ve titreşim ayarı ----------
function paintFx() {
    const p = fxPrefs();
    $('games-fx').querySelector('.material-symbols-rounded').textContent = $('game-fx').querySelector('.material-symbols-rounded').textContent = p.sound ? 'volume_up' : 'volume_off';
    $('fx-sound').checked = p.sound;
    $('fx-haptic').checked = p.haptic;
    $('fx-level').classList.toggle('hidden', !p.sound);
    $('fx-level').querySelectorAll('button').forEach(b => { const on = b.dataset.volume === p.level; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
}
function bindFx() {
    $('fx-note').textContent = isIos
        ? 'iPhone, web uygulamalarına titreşim izni vermiyor. Yalnızca eski iOS sürümlerinde hafif bir tık hissedebilirsin. Telefon sessizdeyken oyun sesi de çıkmaz.'
        : navigator.vibrate ? 'Titreşim için telefonunun dokunma titreşimi açık olmalı.' : 'Bu cihaz titreşimi desteklemiyor.';
    ['games-fx', 'game-fx'].forEach(id => $(id).addEventListener('click', () => { paintFx(); openSheet('game-fx-modal'); }));
    $('game-fx-modal').querySelector('.mzr-scrim').addEventListener('click', () => closeSheet('game-fx-modal'));
    $('fx-sound').addEventListener('change', (e) => { setFxPrefs({ sound: e.target.checked }); wakeSound(); fx('good'); paintFx(); });
    $('fx-haptic').addEventListener('change', (e) => { setFxPrefs({ haptic: e.target.checked }); buzz(40); });
    $('fx-level').addEventListener('click', (e) => { const level = e.target.closest('[data-volume]')?.dataset.volume; if (!level) return; setFxPrefs({ level }); fx('good'); paintFx(); });
    // Tarayıcı sesi dokunuşla açar; bazıları basmayı, bazıları kaldırmayı sayar
    ['pointerdown', 'pointerup', 'click', 'keydown'].forEach(type => document.addEventListener(type, wakeSound, { capture: true, passive: true }));
    // Bütün oyunlarda ortak düğmeler
    $('view-game').addEventListener('click', (e) => {
        const btn = e.target.closest('.gm-tools [data-key], .page-btn');
        if (btn && !['hint', 'help', 'erase'].includes(btn.dataset.key)) fx(btn.dataset.key === 'undo' || btn.dataset.key === 'restart' ? 'undo' : 'tap');
    }, true);
    paintFx();
}

function openBankInfo() {
    listKind = null;
    $('game-level-title').textContent = 'Altın Kumbarası';
    $('game-level-list').onclick = null;
    const total = loaded ? `${balance()} altın` : 'Yükleniyor…';
    $('game-level-list').innerHTML = `
        <div class="gm-bank-summary">
            <span class="mzr-icon text-amber">${icon('paid')}</span>
            <div><strong>${total}</strong><small>Yeni hesaplar ${START_COINS} altınla başlar</small></div>
        </div>
        <p class="mzr-text gm-help"><strong>İpucu fiyatları:</strong> Kolay ${HINT_COST.kolay}, Orta ve Günün kelimesi ${HINT_COST.orta}, Zor ${HINT_COST.zor}, Usta ve Uzman ${HINT_COST.usta} altın. Çözüm bulunamazsa veya aynı ipucunu tekrar istersen ücret düşmez; geri al, başa sar ve ek tüp ücretsizdir.</p>
        <p class="mzr-text gm-help"><strong>Yıldız kazancı:</strong> Kazandığın her oyundan zorluğuna ve yıldızına göre altın alırsın — 1 yıldız yarım, 2 yıldız tam, 3 yıldız bir buçuk kat kazandırır. Kaybedilen oyun altın vermez. Günlük Görevler de altın kazandırır.</p>
        <p class="mzr-text gm-help"><strong>Uzun oyunlar daha çok kazandırır:</strong> Sudoku, Satranç, Batak ve 2048 en yüksek; Solitaire, Günün kelimesi ile Orta/Zor Nonogram ve Mayın Tarlası orta; kısa oyunlar daha az altın verir.</p>`;
    openSheet('game-level-modal');
}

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

export async function saveResult({ id, kind }, won, value, earnedCoins = 0) {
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
    if (won) {
        // Zorluk kilidi için: hangi zorlukta kaç kez kazanıldı
        const level = id.slice(kind.length + 1), count = levelScore(kind, level, { ...progress, best: old === undefined ? {} : { [id]: old } }) + 1;
        if (GAMES[kind].record !== 'section') {
            change.levelWins = { [id]: loaded ? count : increment(1) };
            progress = { ...progress, levelWins: { ...progress.levelWins, [id]: count } };
        }
        change.wins = { [kind]: increment(1) };
        progress = { ...progress, wins: { ...progress.wins, [kind]: (Number(progress.wins[kind]) || 0) + 1 } };
    }
    if (won && earnedCoins > 0) {
        change.coins = increment(earnedCoins);
        progress = { ...progress, coins: (Number(progress.coins) || 0) + earnedCoins };
        renderCoins();
    }
    if (!improved && !won) return;
    // Çevrimdışıyken de hemen yerel kopyaya işlenir, sunucuya bağlantı gelince gider
    setDoc(ref, change, { merge: true }).catch(err => {
        console.error('Oyun sonucu kaydedilemedi:', err);
        alert('Sonucun kaydedilemedi. İnternet bağlantını kontrol et.');
    });
}

// Bitiş animasyonu sırasında sayfa yenilendiyse ya da ekrandan çıkıldıysa bekleyen sonucu ve altını bir kez kaydeder
export function flushPendingEnds() {
    if (!currentUid) return Promise.resolve(0);
    const saves = readSaves();
    const tasks = [];
    for (const [id, saved] of Object.entries(saves)) {
        const pending = saved?.state?.pendingEnd;
        // Ekrandaki oyunun sonucunu endGame yazar; ikisi birden yazarsa altın iki kez verilirdi
        if (!pending || (game?.id === id && game.board && !game.ended)) continue;
        const kind = Object.keys(GAMES).find(k => id.startsWith(`${k}-`));
        if (!kind) continue;
        const level = id.slice(kind.length + 1);
        if (pending.keep) {
            delete saved.state.pendingEnd;
            writeSave(id, saved);
        } else {
            writeSave(id, null);
        }
        const type = GAMES[kind];
        if (type.levels[level]?.free) continue;
        const value = type.record === 'time' ? (saved.seconds || 0) : pending.record;
        const earned = pending.won ? starsOf(type, pending) : 0;
        const earnedCoins = earned ? winCoins(kind, level, earned) : 0;
        if (pending.won || type.record === 'score') tasks.push(saveResult({ id, kind }, Boolean(pending.won), value, earnedCoins));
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
        progress = { best: d.best || {}, wins: d.wins || {}, levelWins: d.levelWins || {}, coins: Number(d.coins) || 0, squad: d.squad || {}, petshop: d.petshop || null };
        if (snap.exists() || !snap.metadata.fromCache) loaded = true;
        if (loaded && heldLoot) { const n = heldLoot; heldLoot = 0; writeSquad({}, n); }
        flushPendingEnds();
        renderCoins();
        renderHub();
        if (listKind && document.getElementById('game-level-list').dataset.kind === listKind) drawLevels(listKind);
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
        $(`games-sub-${kind}`).textContent = kind === 'petshop' ? `${progress.petshop?.day || 1}. gün` : half ? 'Yarım kalan var' : wins ? `${wins} kez kazandın` : `${Object.keys(g.levels).length} seçenek`;
    }
}

// Bitmiş günün kelimesi de saklanır ama yarım kalan sayılmaz
const isHalf = (save) => Boolean(save) && !save.state?.done && !save.state?.pendingEnd && (!save.state?.day || save.state.day === formatLocalDateYMD() || !save.daily);

let listKind = null;        // zorluk listesi açık olan oyun
/** Yarım kalan oyun, kilit sonradan gelmiş olsa da sürdürülebilir */
const lockOf = (kind, level, saves = readSaves()) => {
    const lock = levelLock(kind, level, progress);
    return !lock || isHalf(saves[`${kind}-${level}`]) ? null : loaded ? lock : { text: 'Kayıtların okunuyor' };
};
function openLevels(kind) {
    // Tek seçenekli oyun doğrudan açılır
    const only = Object.keys(GAMES[kind].levels);
    if (only.length === 1) { fx('start'); startLevel(kind, only[0]); return; }
    listKind = kind;
    $('game-level-title').textContent = GAMES[kind].name;
    drawLevels(kind);
    $('game-level-list').onclick = (e) => {
        const level = e.target.closest('[data-level]')?.dataset.level;
        if (!level) return;
        if (lockOf(kind, level)) { fx('no'); return; }
        closeSheet('game-level-modal');
        fx('start');
        startLevel(kind, level);
    };
    openSheet('game-level-modal');
}
function drawLevels(kind) {
    const g = GAMES[kind];
    const saves = readSaves();
    let group = null;
    $('game-level-list').innerHTML = Object.entries(g.levels).map(([level, l]) => {
        const id = `${kind}-${level}`;
        const best = progress.best[id];
        const about = l.about || `${l.size[0]}×${l.size[1]} kare, ${l.size[2]} mayın`;
        const solved = l.daily && saves[id]?.state.done && saves[id].state.day === formatLocalDateYMD();
        const sub = [solved ? 'Bugünkü bitti' : isHalf(saves[id]) ? 'Yarım kaldı' : about, best !== undefined ? RECORDS[g.record].text(best, g, l) : ''].filter(Boolean).join(' · ');
        const maxCoins = winCoins(kind, level, 3);
        const head = l.group && l.group !== group ? `<p class="gm-group">${group = l.group}</p>` : '';
        const lock = lockOf(kind, level, saves);
        if (lock) return `${head}<button type="button" class="mzr-row mzr-row-btn gm-locked" data-level="${level}" aria-disabled="true"><span class="mzr-row-label">${l.name}<small>${lock.text}</small>${lock.need ? `<i class="gm-lock-bar"><i style="width:${Math.min(100, lock.have / lock.need * 100)}%"></i></i>` : ''}</span>${icon('lock')}</button>`;
        const coinTag = maxCoins > 0 ? `<span class="gm-level-coin" aria-label="3 yıldızda ${maxCoins} altın">${coinIcon()}+${maxCoins}</span>` : '';
        return `${head}<button type="button" class="mzr-row mzr-row-btn" data-level="${level}"><span class="mzr-row-label">${l.name}<small>${sub}</small></span>${coinTag}${icon('chevron_right')}</button>`;
    }).join('');
    $('game-level-list').dataset.kind = kind;
}

const startLevel = (kind, level) => startGame({ id: `${kind}-${level}`, kind, level });

/** Asistanın açtığı oyun. Oyunlar ekranı açıkken çağrılır; rekorlar gelince başlar ki bölümler baştan başlamasın. */
export async function startFromAssistant(kind, level) {
    for (let i = 0; i < 60 && !loaded; i++) await new Promise(r => setTimeout(r, 50));
    if (lockOf(kind, level)) return openLevels(kind);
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
    renderCoins();
    $('game-board').innerHTML = '<div class="gm-wait"><div class="mzr-spinner"></div><p class="mzr-note">Hazırlanıyor…</p></div>';
    const type = GAMES[g.kind], level = type.levels[g.level];
    $('game-restart').classList.toggle('hidden', Boolean(level.daily));
    // Oyunun dosyası ilk açılışta iner; zor sudoku telefonda bir saniyeyi bulabilir, önce bekleme görünsün
    const pause = g.state ? null : new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
    Promise.all([type.load().then(async m => { await m.prepare?.(); if (g.kind === 'petshop') await waitSaves(); return m; }), pause, pendingFlush, loadArt()]).then(([m]) => {
        if (game !== g || g.board) return;
        g.board = m.mount($('game-board'), {
            spec: level.spec,
            state: g.state,
            best: progress.best[g.id],
            section: (progress.best[g.id] || 0) + 1,
            hint: createHintController(g.level),
            shop: { gear: squadGear, loot: squadLoot, bank: bankLoot, open: openArmory },
            pet: { read: () => progress.petshop, save: savePetshop },
            onChange: (state, info) => { g.state = state; $('game-info').innerHTML = `<b>${level.name}${level.group && !level.free ? `, ${level.group.toLocaleLowerCase('tr')}` : ''}</b><span>${info}</span>`; if (!g.ended) saveGame(); },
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

// result: { won, faults ya da stars, record, title, text, html, picture, keep, after }
function endGame(g, result) {
    if (game !== g || g.ended) return;
    g.ended = true;
    if (!result.keep) writeSave(g.id, null);
    else if (g.state?.pendingEnd) { delete g.state.pendingEnd; saveGame(); }
    const type = GAMES[g.kind];
    const isFree = Boolean(type.levels[g.level]?.free);
    const { won } = result;
    const best = progress.best[g.id];
    const value = type.record === 'time' ? g.seconds : result.record;
    const isBest = !isFree && best !== undefined && value !== best && RECORDS[type.record].better(value, best) === value;
    const earned = !isFree && won ? starsOf(type, result) : 0;
    const earnedCoins = !isFree && won && earned ? winCoins(g.kind, g.level, earned) : 0;
    const newTotal = coinBalance((Number(progress.coins) || 0) + earnedCoins);
    const wasLocked = Object.keys(type.levels).filter(l => levelLock(g.kind, l, progress));
    // Puanlı oyunlarda kaybedilen oyun da rekor olabilir; kaybedilen oyun 0 altın verir; serbest (iki kişilik) mod kaydedilmez
    if (!isFree && (won || type.record === 'score')) saveResult(g, won, value, earnedCoins);
    const opened = wasLocked.filter(l => !levelLock(g.kind, l, progress));
    if (result.after) result.html = result.after();      // kayıttan sonra hesaplanan bölüm
    const note = type.record === 'time' ? (isBest ? ', yeni rekorun' : best !== undefined ? `, rekorun ${clock(best)}` : '') : isBest && type.record !== 'section' ? ', yeni rekorun' : '';
    const coinHtml = won && earned && earnedCoins > 0
        ? `<span class="gm-coin-gain" aria-label="${earnedCoins} altın kazandın">${coinIcon()}+${earnedCoins} altın</span>`
        : '';
    const resultBlock = isFree
        ? ''
        : won && earned
            ? `<div class="gm-result is-win">
                <div class="gm-result-row">${stars(earned)}${coinHtml}</div>
                <div class="gm-result-sub"><span>${type.record === 'score' ? `${value} puan · ` : ''}${clock(g.seconds)}${note}</span>${earnedCoins > 0 ? `<span class="gm-coin-total">Kumbara: ${newTotal}</span>` : ''}</div>
              </div>`
            : won || type.record === 'score'
                ? `<div class="gm-result"><span>${type.record === 'score' ? `${value} puan` : 'Süre'}</span><span>${clock(g.seconds)}${note}</span></div>`
                : '';
    $('game-end-title').textContent = result.title || (won ? 'Kazandın' : 'Bitti');
    $('game-end-body').innerHTML = `${result.picture ? `<div class="gm-picture">${result.picture}</div>` : ''}${result.after ? '' : result.html || ''}${result.text ? `<p class="mzr-text">${result.text}</p>` : ''}${resultBlock}${opened.map(l => `<p class="gm-opened">${icon('lock_open')}<span><b>${type.levels[l].group ? `${type.levels[l].group}, ` : ''}${type.levels[l].name}</b> açıldı</span></p>`).join('')}${result.after ? result.html : ''}`;
    // Bitiş anında ekrandan çıkıldıysa sonuç kaydedilir, pencere açılmaz
    if (!isShown('view-game')) { dropGame(); renderHub(); return; }
    const next = $('game-end-next');
    next.textContent = type.record === 'section' && !won ? 'Bir daha dene' : type.next ? type.next : type.record === 'section' && !type.levels[g.level].unit ? (type.unit === 'resim' ? 'Sıradaki resim' : 'Sıradaki bölüm') : won || result.celebrate || result.draw || type.record === 'score' ? 'Yeniden oyna' : 'Bir daha dene';
    next.classList.toggle('hidden', Boolean(type.levels[g.level].daily));
    const close = () => { closeSheet('game-end-modal'); dropGame(); leaveGame(); };
    $('game-end-back').onclick = close;
    $('game-end-modal').querySelector('.mzr-scrim').onclick = () => { if (game === g) close(); else closeSheet('game-end-modal'); };
    next.onclick = () => {
        closeSheet('game-end-modal');
        startLevel(g.kind, g.level);
    };
    openSheet('game-end-modal');
    if (won || result.celebrate) confetti();
    fx(won || result.celebrate ? 'win' : result.draw ? 'line' : 'lose');
    if (earnedCoins > 0) fx('coins', Math.ceil(earnedCoins / 3), 750);
}

function tick() {
    if (!game?.board || game.ended || document.hidden || !isShown('view-game') || document.body.classList.contains('mzr-sheet-open')) return;
    game.seconds++;
    $('game-time').textContent = clock(game.seconds);
    if (game.seconds % 10 === 0) saveGame();
}

function onViewChanged(e) {
    const view = e.detail?.viewId;
    soundActive(view === 'view-game' || view === 'view-games');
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
        flushPendingEnds();
        const boardEl = $('game-board');
        if (boardEl) boardEl.innerHTML = '';
    }
    if (view === 'view-games') {
        if (currentUid) listen();
        renderCoins();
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
    renderCoins();
    bindFx();
    soundActive(isShown('view-games') || isShown('view-game'));
    document.addEventListener('viewChanged', onViewChanged);
    document.addEventListener('visibilitychange', () => { if (document.hidden && game?.board && !game.ended) saveGame(); });
    document.addEventListener('keydown', (e) => {
        if (!game?.board || !isShown('view-game') || document.body.classList.contains('mzr-sheet-open') || e.ctrlKey || e.metaKey || e.altKey) return;
        const key = { Backspace: 'erase', Delete: 'erase' }[e.key] || e.key;
        if (GAMES[game.kind].keys?.test(key) && game.board.press) { e.preventDefault(); game.board.press(key); }
    });
    $('view-games').addEventListener('click', (e) => {
        const kind = e.target.closest('[data-game]')?.dataset.game;
        if (kind) { fx('tap'); openLevels(kind); }
    });
    $('games-bank').addEventListener('click', openBankInfo);
    $('game-bank').addEventListener('click', openBankInfo);
    $('game-exit').addEventListener('click', leaveGame);
    $('game-restart').addEventListener('click', restart);
    $('game-help').addEventListener('click', () => {
        if (!game) return;
        listKind = null;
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
    heldLoot = 0;
    loaded = false;
    document.body.classList.remove('gm-playing');
    soundActive(false);
    currentUid = null;
}
