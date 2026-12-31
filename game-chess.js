// Satranç ekranı: 8×8 tahta, kurallara uygun hamle işaretleme, terfi seçici, bilgisayar ve iki kişilik mod.
// Veri okumaz; hamle kuralları ve yapay zekâ chess.js dosyasındadır.
import {
    FILES, RANKS, colorOf, enemyOf, sqName, createChess, cloneState,
    findKing, inCheck, pseudoMovesFor, legalMovesFor, positionKey, applyMove,
    gameStatus, materialDiff, chooseMove, bestMove
} from "./chess.js";
import { fx } from "./game-sound.js";
import { burst } from "./game-fx.js";
import { showConfirm } from "./sheet.js";

const PIECE_NAMES = { p: 'Piyon', n: 'At', b: 'Fil', r: 'Kale', q: 'Vezir', k: 'Şah' };
const DRAW_REASONS = {
    stalemate: 'Pat: sıradaki oyuncunun geçerli hamlesi kalmadı.',
    insufficient: 'Yetersiz materyal: iki taraf da şah mat yapamaz.',
    repetition: 'Üçlü tekrar: aynı konum üç kez oluştu.',
    fifty: '50 hamle kuralı: piyon hamlesi ve taş alma olmadan 50 hamle geçti.'
};
const MAX_STACK = 40;

// Klasik Staunton taş silüetleri (45×45). Renkler games.css içinde .is-w / .is-b ile ayrılır.
const PIECE_SVG = {
    p: '<path d="M22.5 9a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm-3.5 9c-1.8 1.5-2.7 3.8-2.7 6 0 2 .9 3.6 2.4 4.6-3.2 1.1-5.7 3.9-5.7 7.4v2.5h19V36c0-3.5-2.5-6.3-5.7-7.4 1.5-1 2.4-2.6 2.4-4.6 0-2.2-.9-4.5-2.7-6h-7z"/>',
    r: '<path d="M11 38.5h23v-3H11v3zm1.5-3v-3h20v3h-20zm2-3V18.5h16v14h-16zm-2.5-14v-7h4.5v3h3.5v-3h5v3h3.5v-3H33v7H12z"/><path class="ch-hi" d="M14.5 20.5h16M14.5 30.5h16" fill="none"/>',
    n: '<path d="M12.5 38.5h21.5v-3.2c0-4.2-2.2-8.4-2.2-13.2 0-5.8-2.2-10.7-7.2-12.5L22 7.5l-1.8 2.8c-2.6.6-4.7 2-6.2 4.2l-3 5.8c-.7 1.3.2 2.9 1.7 2.9 1.2 0 2.6-.7 3.8-1.5l1.6-1.1c.6 2.2-.4 4.6-2.4 6.5-2 1.9-3.2 4.6-3.2 8.2v3.2z"/><circle class="ch-eye" cx="18.2" cy="15.8" r="1.35"/>',
    b: '<path d="M22.5 7.5a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6zm0 5.3c-4.7 2.6-7.6 7-7.6 11.4 0 2.9 1.3 5.4 3.4 7h8.4c2.1-1.6 3.4-4.1 3.4-7 0-4.4-2.9-8.8-7.6-11.4zM14 34.5c2.6-1.3 5.4-1.8 8.5-1.8s5.9.5 8.5 1.8l1.6 3.6c-3.1-1.1-6.5-1.6-10.1-1.6s-7 .5-10.1 1.6l1.6-3.6z"/><path class="ch-hi" d="M22.5 17.5v6.5M19.5 20.8h6" fill="none"/>',
    q: '<circle cx="8" cy="14" r="2.2"/><circle cx="15" cy="10.5" r="2.2"/><circle cx="22.5" cy="9" r="2.2"/><circle cx="30" cy="10.5" r="2.2"/><circle cx="37" cy="14" r="2.2"/><path d="M9.5 16.5l4 15.5h18l4-15.5-5.8 7.5-1.2-11-6 9.5-6-9.5-1.2 11-5.8-7.5zM12 35.5c3.5-1.2 7-1.7 10.5-1.7s7 .5 10.5 1.7v3H12v-3z"/><path class="ch-hi" d="M13.5 31.8h18" fill="none"/>',
    k: '<path class="ch-hi" d="M22.5 6.5v6.5M19.5 9.5h6" fill="none"/><path d="M22.5 13.5c-3.5 0-6.2 2.4-6.2 5.6 0 1.7.7 3.2 1.8 4.4-3.7-1.5-7.6.6-7.6 4.7 0 2.6 1.6 4.9 4 5.9v4.4h16v-4.4c2.4-1 4-3.3 4-5.9 0-4.1-3.9-6.2-7.6-4.7 1.1-1.2 1.8-2.7 1.8-4.4 0-3.2-2.7-5.6-6.2-5.6z"/><path class="ch-hi" d="M15 34.5h15M15.5 31.5c2.2-1 4.6-1.4 7-1.4s4.8.4 7 1.4" fill="none"/>'
};

function pieceHtml(piece, mini = false) {
    if (!piece) return '';
    const isW = piece === piece.toUpperCase();
    const t = piece.toLowerCase();
    return `<i class="ch-p ${isW ? 'is-w' : 'is-b'}${mini ? ' is-mini' : ''}" style="--p:${'kqrbnp'.indexOf(t)}" aria-hidden="true"><svg viewBox="0 0 45 45">${PIECE_SVG[t]}</svg></i>`;
}

const snapshotOf = (s) => ({
    board: s.board.slice(),
    turn: s.turn,
    castling: s.castling,
    ep: s.ep,
    half: s.half,
    full: s.full,
    last: s.last ? { ...s.last } : null,
    captured: { w: s.captured.w.slice(), b: s.captured.b.slice() },
    moves: s.moves
});

function hydrateState(saved) {
    if (!saved || !Array.isArray(saved.board) || saved.board.length !== 64) return createChess();
    const s = cloneState(saved);
    s.stack = Array.isArray(saved.stack) ? saved.stack.slice(-MAX_STACK) : [];
    s.flipped = Boolean(saved.flipped);
    return s;
}

export function mount(root, { spec, state, hint: hintCtl, onChange, onEnd }) {
    const isAi = spec.mode === 'ai';
    const aiLevel = spec.level || 'orta';
    let s = hydrateState(state);
    if (!Array.isArray(s.stack)) s.stack = [];

    let selected = -1;
    let legalForSel = [];
    let pendingPromo = null;    // { moves: [...] }
    let hintMove = null;        // { from, to }
    let badSq = -1;
    let tipText = '';
    let thinking = false;
    let ended = false;
    let aiTimer = 0;
    let endTimer = 0;
    let badTimer = 0;

    const toolsHtml = isAi
        ? `<div class="gm-tools is-two">
            <button type="button" data-key="undo"><span class="material-symbols-rounded" aria-hidden="true">undo</span>Geri al</button>
            <button type="button" data-key="hint" aria-label="${hintCtl.aria}">${hintCtl.label}</button>
            <button type="button" data-key="resign"><span class="material-symbols-rounded" aria-hidden="true">flag</span>Pes et</button>
          </div>`
        : `<div class="gm-tools">
            <button type="button" data-key="undo"><span class="material-symbols-rounded" aria-hidden="true">undo</span>Geri al</button>
            <button type="button" data-key="flip"><span class="material-symbols-rounded" aria-hidden="true">autorenew</span>Çevir</button>
            <button type="button" data-key="draw"><span class="material-symbols-rounded" aria-hidden="true">compare_arrows</span>Berabere</button>
            <button type="button" data-key="resign"><span class="material-symbols-rounded" aria-hidden="true">flag</span>Pes et</button>
          </div>`;

    root.innerHTML = `
        <div class="ch-bar" data-slot="top"></div>
        <div class="ch-wrap">
            <div class="ch-board" role="grid" aria-label="Satranç tahtası"></div>
            <div class="ch-promo bt-panel hidden" role="dialog" aria-label="Piyon terfisi">
                <h3>Piyon Terfisi</h3>
                <p class="mzr-note">Piyonun dönüşeceği taşı seç.</p>
                <div class="ch-promo-list"></div>
                <button type="button" class="mzr-btn" data-promo-cancel>Vazgeç</button>
            </div>
        </div>
        <div class="ch-bar" data-slot="bottom"></div>
        <p class="gm-tip mzr-note"></p>
        ${toolsHtml}`;

    const topBar = root.querySelector('[data-slot="top"]');
    const bottomBar = root.querySelector('[data-slot="bottom"]');
    const boardEl = root.querySelector('.ch-board');
    const promoEl = root.querySelector('.ch-promo');
    const promoList = root.querySelector('.ch-promo-list');
    const tipEl = root.querySelector('.gm-tip');
    const undoBtn = root.querySelector('[data-key="undo"]');
    const hintBtn = root.querySelector('[data-key="hint"]');
    const drawBtn = root.querySelector('[data-key="draw"]');
    const resignBtn = root.querySelector('[data-key="resign"]');

    const clearTimers = () => {
        clearTimeout(aiTimer); aiTimer = 0;
        clearTimeout(endTimer); endTimer = 0;
        clearTimeout(badTimer); badTimer = 0;
    };

    const sideLabel = (side) => isAi
        ? (side === 'w' ? 'Sen (Beyaz)' : 'Bilgisayar (Siyah)')
        : (side === 'w' ? 'Beyaz' : 'Siyah');

    const turnInfo = () => {
        const moveNo = `${s.full}. hamle`;
        if (thinking) return `${moveNo} · Bilgisayar düşünüyor`;
        if (isAi) return `${moveNo} · ${s.turn === 'w' ? 'Sıra sende' : 'Sıra bilgisayarda'}`;
        return `${moveNo} · Sıra ${s.turn === 'w' ? 'Beyazda' : 'Siyahta'}`;
    };

    const defaultTip = (status) => {
        if (thinking) return 'Bilgisayar hamlesini düşünüyor…';
        if (status.check) {
            if (isAi) return s.turn === 'w' ? 'Şah! Şahını koruyan bir hamle yap.' : 'Bilgisayara şah çektin!';
            return `Şah! ${s.turn === 'w' ? 'Beyaz' : 'Siyah'} şahını korumalı.`;
        }
        if (isAi) return s.turn === 'w' ? 'Bir taş seçip hamleni yap.' : 'Bilgisayar oynuyor…';
        return `Sıra ${s.turn === 'w' ? 'Beyazda' : 'Siyahta'}. Bir taş seçip hamleni yap.`;
    };

    const persist = () => {
        const saved = {
            board: s.board, turn: s.turn, castling: s.castling, ep: s.ep,
            half: s.half, full: s.full, last: s.last, captured: s.captured,
            counts: s.counts, moves: s.moves, hints: s.hints, undos: s.undos,
            paidHint: s.paidHint, stack: s.stack, flipped: Boolean(s.flipped)
        };
        if (s.pendingEnd) saved.pendingEnd = s.pendingEnd;
        onChange(saved, turnInfo());
    };

    function paintBar(el, side, diff) {
        const active = !ended && s.turn === side;
        const caps = s.captured[side] || [];
        const capSidePiece = (t) => (side === 'w' ? t : t.toUpperCase()); // alınan rakip taşı
        const adv = side === 'w' ? diff : -diff;
        el.classList.toggle('is-turn', active);
        el.innerHTML = `
            <span class="ch-who">
                <i class="ch-dot ${side === 'w' ? 'is-w' : 'is-b'}" aria-hidden="true"></i>
                <strong>${sideLabel(side)}</strong>
            </span>
            <span class="ch-caps" aria-label="Alınan taşlar">${caps.map(t => pieceHtml(capSidePiece(t), true)).join('')}${adv > 0 ? `<b class="ch-adv">+${adv}</b>` : ''}</span>`;
    }

    function flashBad(sq, message) {
        tipText = message;
        badSq = sq;
        fx('no');
        clearTimeout(badTimer);
        badTimer = setTimeout(() => { badSq = -1; render(); }, 460);
        render();
    }

    function render() {
        const status = gameStatus(s);
        const flipped = !isAi && Boolean(s.flipped);
        const checkKing = status.check ? findKing(s.board, s.turn) : -1;
        const targetMap = new Map();
        for (const m of legalForSel) targetMap.set(m.to, m);

        const diff = materialDiff(s.board);
        paintBar(topBar, flipped ? 'w' : 'b', diff);
        paintBar(bottomBar, flipped ? 'b' : 'w', diff);

        const cells = [];
        for (let vi = 0; vi < 64; vi++) {
            const vr = vi >> 3, vc = vi & 7;
            const r = flipped ? 7 - vr : vr;
            const c = flipped ? 7 - vc : vc;
            const sq = r * 8 + c;
            const piece = s.board[sq];
            const dark = ((r + c) & 1) === 1;
            const legal = targetMap.get(sq);
            const cls = ['ch-sq', dark ? 'is-dark' : 'is-light'];
            if (s.last && (s.last.from === sq || s.last.to === sq)) cls.push('is-last');
            if (hintMove && (hintMove.from === sq || hintMove.to === sq)) cls.push('is-hint');
            if (selected === sq) cls.push('is-sel');
            if (legal) cls.push(legal.captured ? 'is-cap' : 'is-go');
            if (checkKing === sq) cls.push('is-check');
            if (badSq === sq) cls.push('is-bad');

            const rankLabel = vc === 0 ? `<span class="ch-coord is-r" aria-hidden="true">${RANKS[r]}</span>` : '';
            const fileLabel = vr === 7 ? `<span class="ch-coord is-f" aria-hidden="true">${FILES[c]}</span>` : '';
            const pieceDesc = piece ? `${colorOf(piece) === 'w' ? 'Beyaz' : 'Siyah'} ${PIECE_NAMES[piece.toLowerCase()]}` : 'boş';
            const moveDesc = legal ? (legal.captured ? ', taş alma hamlesi' : ', yasal hamle') : '';
            cells.push(`<button type="button" class="${cls.join(' ')}" data-sq="${sq}" aria-label="${sqName(sq)}, ${pieceDesc}${moveDesc}">${rankLabel}${fileLabel}${pieceHtml(piece)}</button>`);
        }
        boardEl.innerHTML = cells.join('');

        tipEl.textContent = tipText || defaultTip(status);
        const canUndo = !ended && s.stack.length > 0;
        if (undoBtn) undoBtn.disabled = !canUndo;
        if (hintBtn) hintBtn.disabled = ended || thinking || s.turn !== 'w';
        if (drawBtn) drawBtn.disabled = ended;
        if (resignBtn) resignBtn.disabled = ended;
    }

    function openPromo(moves) {
        pendingPromo = { moves };
        const side = s.turn;
        const order = side === 'w' ? ['Q', 'R', 'B', 'N'] : ['q', 'r', 'b', 'n'];
        promoList.innerHTML = order.map(code => {
            const label = PIECE_NAMES[code.toLowerCase()];
            return `<button type="button" class="ch-promo-btn" data-promo="${code}" aria-label="${label}">${pieceHtml(code)}<span>${label}</span></button>`;
        }).join('');
        promoEl.classList.remove('hidden');
    }

    function closePromo() {
        pendingPromo = null;
        promoEl.classList.add('hidden');
    }

    function pushSnapshot() {
        s.stack.push(snapshotOf(s));
        if (s.stack.length > MAX_STACK) s.stack.shift();
    }

    function popOnePly() {
        if (!s.stack.length) return false;
        const curKey = positionKey(s);
        if ((s.counts[curKey] || 0) > 1) s.counts[curKey]--;
        else delete s.counts[curKey];
        const prev = s.stack.pop();
        Object.assign(s, prev);
        s.paidHint = null;
        return true;
    }

    function finishWithStatus(status) {
        ended = true;
        thinking = false;
        clearTimeout(aiTimer); aiTimer = 0;

        let result;
        if (status.reason === 'checkmate') {
            if (isAi) {
                if (status.winner === 'w') {
                    const faults = (s.hints || 0) + (s.undos || 0);
                    const stars = faults === 0 ? 3 : faults <= 3 ? 2 : 1;
                    s.pendingEnd = { won: true, stars };
                    result = { won: true, stars, title: 'Şah mat! Kazandın', text: `Bilgisayarı ${s.full}. hamlede mat ettin.` };
                } else {
                    result = { won: false, title: 'Şah mat', text: `Bilgisayar ${s.full}. hamlede mat etti.` };
                }
            } else {
                const winName = status.winner === 'w' ? 'Beyaz' : 'Siyah';
                result = { won: false, celebrate: true, title: `${winName} kazandı`, text: `${winName} ${s.full}. hamlede şah mat etti.` };
            }
        } else {
            result = { won: false, draw: true, title: 'Berabere', text: DRAW_REASONS[status.reason] || 'Oyun berabere bitti.' };
        }

        persist();
        const kingSq = status.winner ? findKing(s.board, enemyOf(status.winner)) : -1;
        const kingEl = kingSq >= 0 ? boardEl.querySelector(`[data-sq="${kingSq}"]`) : null;
        if (kingEl && status.reason === 'checkmate') burst(kingEl, ['#FFD24D', '#FF6B6B', '#FFFFFF'], 18, 76);

        endTimer = setTimeout(() => onEnd(result), 560);
    }

    function commitMove(move) {
        closePromo();
        pushSnapshot();
        const stack = s.stack;
        const flipped = s.flipped;
        s = applyMove(s, move);
        s.stack = stack;
        s.flipped = flipped;
        selected = -1;
        legalForSel = [];
        hintMove = null;
        tipText = '';

        const status = gameStatus(s);
        if (status.check) fx('warn');
        else if (move.castle || move.promo) fx('good');
        else if (move.captured) fx('drop');
        else fx('place');

        render();
        if (move.promo) {
            const target = boardEl.querySelector(`[data-sq="${move.to}"]`);
            if (target) burst(target, ['#FFD24D', '#5BE08A', '#FFFFFF'], 14, 60);
        }

        if (status.over) {
            finishWithStatus(status);
            return;
        }
        persist();
        if (isAi && s.turn === 'b') scheduleAi();
    }

    function scheduleAi() {
        thinking = true;
        tipText = '';
        render();
        persist();
        clearTimeout(aiTimer);
        aiTimer = setTimeout(() => {
            aiTimer = 0;
            if (ended) return;
            const move = chooseMove(s, aiLevel);
            thinking = false;
            if (!move) {
                finishWithStatus(gameStatus(s));
                return;
            }
            commitMove(move);
        }, 360);
    }

    function explainIllegalSelection(sq) {
        if (inCheck(s.board, s.turn)) {
            return 'Şah tehdidi var! Şahını koruyan bir hamle yapmalısın.';
        }
        if (pseudoMovesFor(s, sq).length > 0) {
            return 'Bu taş açmazda; oynarsan şahın tehdit altında kalır.';
        }
        return 'Bu taşın gidebileceği geçerli bir kare yok.';
    }

    function explainIllegalTarget(from, to) {
        const piece = s.board[from];
        const pseudo = pseudoMovesFor(s, from);
        if (pseudo.some(m => m.to === to)) {
            return inCheck(s.board, s.turn)
                ? 'Yasaklı hamle: bu hamle şah tehdidini kaldırmıyor.'
                : 'Yasaklı hamle: kendi şahını tehdit altında bırakamazsın.';
        }
        if (piece && piece.toLowerCase() === 'k' && (from >> 3) === (to >> 3) && Math.abs((to & 7) - (from & 7)) === 2) {
            return 'Rok yapılamaz: şah veya kale oynamış, arada taş ya da tehdit var.';
        }
        return 'Geçersiz hamle: seçili taş bu kareye gidemez.';
    }

    function handleSquare(sq) {
        if (ended || thinking || pendingPromo) return;
        if (isAi && s.turn !== 'w') return;

        const piece = s.board[sq];
        const side = colorOf(piece);

        // Seçili taşın yasal hedeflerinden birine tıklandıysa hamleyi yap
        if (selected >= 0) {
            if (sq === selected) {
                selected = -1;
                legalForSel = [];
                tipText = '';
                render();
                return;
            }
            const matching = legalForSel.filter(m => m.to === sq);
            if (matching.length) {
                if (matching.length > 1) {
                    openPromo(matching);
                    return;
                }
                commitMove(matching[0]);
                return;
            }
            // Kendi başka taşına geç
            if (side === s.turn) {
                const nextMoves = legalMovesFor(s, sq);
                if (!nextMoves.length) {
                    flashBad(sq, explainIllegalSelection(sq));
                    return;
                }
                selected = sq;
                legalForSel = nextMoves;
                tipText = '';
                fx('select');
                render();
                return;
            }
            flashBad(sq, explainIllegalTarget(selected, sq));
            return;
        }

        // İlk dokunuş: yalnızca sıradaki rengin taşı seçilebilir
        if (!piece) return;
        if (side !== s.turn) {
            const msg = isAi
                ? 'Sen Beyazsın; yalnızca kendi taşlarını oynatabilirsin.'
                : `Sıra ${s.turn === 'w' ? 'Beyazda' : 'Siyahta'}.`;
            flashBad(sq, msg);
            return;
        }
        const moves = legalMovesFor(s, sq);
        if (!moves.length) {
            flashBad(sq, explainIllegalSelection(sq));
            return;
        }
        selected = sq;
        legalForSel = moves;
        tipText = '';
        fx('select');
        render();
    }

    boardEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-sq]');
        if (!btn) return;
        handleSquare(Number(btn.dataset.sq));
    });

    promoEl.addEventListener('click', (e) => {
        if (e.target.closest('[data-promo-cancel]')) { closePromo(); return; }
        const btn = e.target.closest('[data-promo]');
        if (!btn || !pendingPromo) return;
        const chosen = pendingPromo.moves.find(m => m.promo === btn.dataset.promo);
        if (chosen) commitMove(chosen);
    });

    undoBtn?.addEventListener('click', () => {
        if (ended || !s.stack.length) return;
        closePromo();
        clearTimeout(aiTimer); aiTimer = 0;
        const wasThinking = thinking;
        thinking = false;
        if (isAi) {
            popOnePly();
            if (!wasThinking && s.turn === 'b' && s.stack.length) popOnePly();
        } else {
            popOnePly();
        }
        s.undos = (s.undos || 0) + 1;
        selected = -1;
        legalForSel = [];
        hintMove = null;
        tipText = 'Son hamle geri alındı.';
        render();
        persist();
    });

    hintBtn?.addEventListener('click', () => {
        if (ended || thinking || s.turn !== 'w') return;
        let move = null;
        const alreadyPaid = s.paidHint && s.paidHint.moves === s.moves;
        if (alreadyPaid) {
            move = legalMovesFor(s, s.paidHint.from).find(m => m.to === s.paidHint.to) || null;
        }
        if (!move) {
            if (!alreadyPaid) {
                const chk = hintCtl.check();
                if (!chk.ok) {
                    tipText = chk.message;
                    render();
                    return;
                }
            }
            move = bestMove(s);
            if (!move) { fx('no'); return; }
            if (!alreadyPaid) {
                const paid = hintCtl.charge();
                if (!paid.ok) {
                    tipText = paid.message;
                    render();
                    return;
                }
                s.hints = (s.hints || 0) + 1;
            } else {
                fx('hint');
            }
            s.paidHint = { moves: s.moves, from: move.from, to: move.to };
        } else {
            fx('hint');
        }
        hintMove = { from: move.from, to: move.to };
        selected = move.from;
        legalForSel = legalMovesFor(s, move.from);
        tipText = `Öneri: ${PIECE_NAMES[move.piece.toLowerCase()]} ${sqName(move.from)} → ${sqName(move.to)}`;
        render();
        persist();
    });

    root.querySelector('[data-key="flip"]')?.addEventListener('click', () => {
        if (ended) return;
        s.flipped = !s.flipped;
        render();
        persist();
    });

    drawBtn?.addEventListener('click', async () => {
        if (ended) return;
        if (!await showConfirm('İki taraf da beraberliği kabul ediyorsa oyun berabere bitecek.', { title: 'Beraberlik teklifi', ok: 'Berabere bitir' })) return;
        if (ended) return;
        ended = true;
        clearTimers();
        onEnd({ won: false, draw: true, title: 'Berabere', text: 'İki tarafın anlaşmasıyla oyun berabere bitti.' });
    });

    resignBtn?.addEventListener('click', async () => {
        if (ended) return;
        const who = isAi ? 'Bilgisayar bu oyunu kazanacak.' : `${s.turn === 'w' ? 'Beyaz' : 'Siyah'} pes edecek ve ${s.turn === 'w' ? 'Siyah' : 'Beyaz'} kazanacak.`;
        if (!await showConfirm(who, { title: 'Pes etmek istiyor musun?', ok: 'Pes et', danger: true })) return;
        if (ended) return;
        ended = true;
        clearTimers();
        if (isAi) {
            onEnd({ won: false, title: 'Pes ettin', text: 'Bilgisayar bu oyunu kazandı.' });
        } else {
            const winner = s.turn === 'w' ? 'Siyah' : 'Beyaz';
            onEnd({ won: false, celebrate: true, title: `${winner} kazandı`, text: `${s.turn === 'w' ? 'Beyaz' : 'Siyah'} pes etti.` });
        }
    });

    // İlk çizim ve yarım kalmış oyunda sıra bilgisayardaysa devam ettirme
    const initStatus = gameStatus(s);
    render();
    if (initStatus.over) {
        finishWithStatus(initStatus);
    } else {
        persist();
        if (isAi && s.turn === 'b') scheduleAi();
    }

    return {
        stop() {
            clearTimers();
            thinking = false;
        }
    };
}
