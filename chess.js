// Satranç motoru (DOM ve Firestore yok): FIDE kuralları, yasaklı hamle engeli, beraberlik denetimi ve bilgisayar oyuncusu.
// Tahta 64 karelik dizidir: 0 = a8 ... 63 = h1. Büyük harf Beyaz (PNBRQK), küçük harf Siyah (pnbrqk).

const START_ROWS = [
    'rnbqkbnr',
    'pppppppp',
    '........',
    '........',
    '........',
    '........',
    'PPPPPPPP',
    'RNBQKBNR'
];

export const FILES = 'abcdefgh';
export const RANKS = '87654321';
export const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const EVAL_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

// Kare değeri tabloları (Beyaz bakış açısından 0=a8..63=h1; Siyah için satır aynalanır)
const PST = {
    p: [
        0, 0, 0, 0, 0, 0, 0, 0,
        50, 50, 50, 50, 50, 50, 50, 50,
        10, 10, 20, 30, 30, 20, 10, 10,
        5, 5, 10, 27, 27, 10, 5, 5,
        0, 0, 0, 24, 24, 0, 0, 0,
        5, -5, -10, 0, 0, -10, -5, 5,
        5, 10, 10, -20, -20, 10, 10, 5,
        0, 0, 0, 0, 0, 0, 0, 0
    ],
    n: [
        -50, -40, -30, -30, -30, -30, -40, -50,
        -40, -20, 0, 0, 0, 0, -20, -40,
        -30, 0, 10, 15, 15, 10, 0, -30,
        -30, 5, 15, 20, 20, 15, 5, -30,
        -30, 0, 15, 20, 20, 15, 0, -30,
        -30, 5, 10, 15, 15, 10, 5, -30,
        -40, -20, 0, 5, 5, 0, -20, -40,
        -50, -40, -30, -30, -30, -30, -40, -50
    ],
    b: [
        -20, -10, -10, -10, -10, -10, -10, -20,
        -10, 0, 0, 0, 0, 0, 0, -10,
        -10, 0, 5, 10, 10, 5, 0, -10,
        -10, 5, 5, 10, 10, 5, 5, -10,
        -10, 0, 10, 10, 10, 10, 0, -10,
        -10, 10, 10, 10, 10, 10, 10, -10,
        -10, 5, 0, 0, 0, 0, 5, -10,
        -20, -10, -10, -10, -10, -10, -10, -20
    ],
    r: [
        0, 0, 0, 0, 0, 0, 0, 0,
        5, 10, 10, 10, 10, 10, 10, 5,
        -5, 0, 0, 0, 0, 0, 0, -5,
        -5, 0, 0, 0, 0, 0, 0, -5,
        -5, 0, 0, 0, 0, 0, 0, -5,
        -5, 0, 0, 0, 0, 0, 0, -5,
        -5, 0, 0, 0, 0, 0, 0, -5,
        0, 0, 0, 5, 5, 0, 0, 0
    ],
    q: [
        -20, -10, -10, -5, -5, -10, -10, -20,
        -10, 0, 0, 0, 0, 0, 0, -10,
        -10, 0, 5, 5, 5, 5, 0, -10,
        -5, 0, 5, 5, 5, 5, 0, -5,
        0, 0, 5, 5, 5, 5, 0, -5,
        -10, 5, 5, 5, 5, 5, 0, -10,
        -10, 0, 5, 0, 0, 0, 0, -10,
        -20, -10, -10, -5, -5, -10, -10, -20
    ],
    k: [
        -30, -40, -40, -50, -50, -40, -40, -30,
        -30, -40, -40, -50, -50, -40, -40, -30,
        -30, -40, -40, -50, -50, -40, -40, -30,
        -30, -40, -40, -50, -50, -40, -40, -30,
        -20, -30, -30, -40, -40, -30, -30, -20,
        -10, -20, -20, -20, -20, -20, -20, -10,
        20, 20, 0, 0, 0, 0, 20, 20,
        20, 30, 10, 0, 0, 10, 30, 20
    ],
    ke: [
        -50, -30, -30, -30, -30, -30, -30, -50,
        -30, -10, 0, 0, 0, 0, -10, -30,
        -30, 0, 15, 20, 20, 15, 0, -30,
        -30, 0, 20, 25, 25, 20, 0, -30,
        -30, 0, 20, 25, 25, 20, 0, -30,
        -30, 0, 15, 20, 20, 15, 0, -30,
        -30, -10, 0, 0, 0, 0, -10, -30,
        -50, -30, -30, -30, -30, -30, -30, -50
    ]
};

const KNIGHT_STEPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_STEPS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];

export const colorOf = (p) => (!p ? '' : p === p.toUpperCase() ? 'w' : 'b');
export const enemyOf = (side) => (side === 'w' ? 'b' : 'w');
export const sqName = (sq) => `${FILES[sq & 7]}${RANKS[sq >> 3]}`;
export const parseSq = (name) => {
    if (typeof name !== 'string' || name.length !== 2) return -1;
    const c = FILES.indexOf(name[0]), r = RANKS.indexOf(name[1]);
    return c >= 0 && r >= 0 ? r * 8 + c : -1;
};

/** Başlangıç konumu */
export function createChess() {
    const board = [];
    for (const row of START_ROWS) for (const ch of row) board.push(ch === '.' ? '' : ch);
    const state = {
        board, turn: 'w', castling: 'KQkq', ep: -1, half: 0, full: 1,
        last: null, captured: { w: [], b: [] }, counts: {}, moves: 0, hints: 0, undos: 0, paidHint: null
    };
    state.counts[positionKey(state)] = 1;
    return state;
}

/** Testler ve özel kurulumlar için FEN okuyucu */
export function fromFen(fen) {
    const [placement, turn = 'w', castling = '-', epText = '-', half = '0', full = '1'] = String(fen || '').trim().split(/\s+/);
    const board = [];
    for (const row of placement.split('/')) {
        for (const ch of row) {
            if (/[1-8]/.test(ch)) for (let k = Number(ch); k > 0; k--) board.push('');
            else board.push(ch);
        }
    }
    if (board.length !== 64) throw new Error('Geçersiz FEN');
    const state = {
        board, turn: turn === 'b' ? 'b' : 'w', castling: castling === '-' ? '' : castling,
        ep: epText === '-' ? -1 : parseSq(epText), half: Number(half) || 0, full: Number(full) || 1,
        last: null, captured: { w: [], b: [] }, counts: {}, moves: 0, hints: 0, undos: 0, paidHint: null
    };
    state.counts[positionKey(state)] = 1;
    return state;
}

export function cloneState(s) {
    return {
        board: s.board.slice(),
        turn: s.turn,
        castling: s.castling,
        ep: s.ep,
        half: s.half,
        full: s.full,
        last: s.last ? { ...s.last } : null,
        captured: { w: s.captured.w.slice(), b: s.captured.b.slice() },
        counts: { ...s.counts },
        moves: s.moves || 0,
        hints: s.hints || 0,
        undos: s.undos || 0,
        paidHint: s.paidHint || null
    };
}

export function findKing(board, side) {
    return board.indexOf(side === 'w' ? 'K' : 'k');
}

/** Verilen kare `bySide` tarafından tehdit altında mı? */
export function isAttacked(board, sq, bySide) {
    const r = sq >> 3, c = sq & 7;
    const pawn = bySide === 'w' ? 'P' : 'p';
    const pr = bySide === 'w' ? r + 1 : r - 1;
    if (pr >= 0 && pr < 8) {
        if (c > 0 && board[pr * 8 + c - 1] === pawn) return true;
        if (c < 7 && board[pr * 8 + c + 1] === pawn) return true;
    }
    const knight = bySide === 'w' ? 'N' : 'n';
    for (const [dr, dc] of KNIGHT_STEPS) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr * 8 + nc] === knight) return true;
    }
    const king = bySide === 'w' ? 'K' : 'k';
    for (const [dr, dc] of KING_STEPS) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr * 8 + nc] === king) return true;
    }
    const bishop = bySide === 'w' ? 'B' : 'b', queen = bySide === 'w' ? 'Q' : 'q';
    for (const [dr, dc] of BISHOP_DIRS) {
        for (let nr = r + dr, nc = c + dc; nr >= 0 && nr < 8 && nc >= 0 && nc < 8; nr += dr, nc += dc) {
            const p = board[nr * 8 + nc];
            if (!p) continue;
            if (p === bishop || p === queen) return true;
            break;
        }
    }
    const rook = bySide === 'w' ? 'R' : 'r';
    for (const [dr, dc] of ROOK_DIRS) {
        for (let nr = r + dr, nc = c + dc; nr >= 0 && nr < 8 && nc >= 0 && nc < 8; nr += dr, nc += dc) {
            const p = board[nr * 8 + nc];
            if (!p) continue;
            if (p === rook || p === queen) return true;
            break;
        }
    }
    return false;
}

export function inCheck(board, side) {
    const k = findKing(board, side);
    return k >= 0 && isAttacked(board, k, enemyOf(side));
}

function applyOnBoard(board, m) {
    const next = board.slice();
    next[m.to] = m.promo || m.piece;
    next[m.from] = '';
    if (m.ep) next[(m.from >> 3) * 8 + (m.to & 7)] = '';
    if (m.castle === 'K') { next[61] = 'R'; next[63] = ''; }
    else if (m.castle === 'Q') { next[59] = 'R'; next[56] = ''; }
    else if (m.castle === 'k') { next[5] = 'r'; next[7] = ''; }
    else if (m.castle === 'q') { next[3] = 'r'; next[0] = ''; }
    return next;
}

/** Şah güvenliğini henüz süzmeden taşın yapabileceği sözde hamleler */
export function pseudoMovesFor(state, from) {
    const { board, castling, ep } = state;
    const piece = board[from];
    if (!piece) return [];
    const side = colorOf(piece), opp = enemyOf(side), type = piece.toLowerCase();
    const r = from >> 3, c = from & 7;
    const moves = [];
    const add = (to, extra = {}) => moves.push({ from, to, piece, captured: board[to] || '', promo: '', castle: '', ep: false, ...extra });

    if (type === 'p') {
        const dir = side === 'w' ? -1 : 1;
        const startRow = side === 'w' ? 6 : 1;
        const promoRow = side === 'w' ? 0 : 7;
        const promos = side === 'w' ? ['Q', 'R', 'B', 'N'] : ['q', 'r', 'b', 'n'];
        const push = (to, extra = {}) => {
            if ((to >> 3) === promoRow) promos.forEach(promo => add(to, { ...extra, promo }));
            else add(to, extra);
        };
        const one = (r + dir) * 8 + c;
        if (r + dir >= 0 && r + dir < 8 && !board[one]) {
            push(one);
            const two = (r + dir * 2) * 8 + c;
            if (r === startRow && !board[two]) add(two);
        }
        for (const dc of [-1, 1]) {
            const nc = c + dc, nr = r + dir;
            if (nc < 0 || nc > 7 || nr < 0 || nr > 7) continue;
            const to = nr * 8 + nc;
            if (board[to] && colorOf(board[to]) === opp) push(to);
            else if (to === ep && board[r * 8 + nc] === (opp === 'w' ? 'P' : 'p')) {
                add(to, { ep: true, captured: board[r * 8 + nc] });
            }
        }
        return moves;
    }

    if (type === 'n') {
        for (const [dr, dc] of KNIGHT_STEPS) {
            const nr = r + dr, nc = c + dc;
            if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
            const to = nr * 8 + nc;
            if (colorOf(board[to]) !== side) add(to);
        }
        return moves;
    }

    if (type === 'k') {
        for (const [dr, dc] of KING_STEPS) {
            const nr = r + dr, nc = c + dc;
            if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
            const to = nr * 8 + nc;
            if (colorOf(board[to]) !== side) add(to);
        }
        // Rok: şah tehditte değilken, arada taş yokken ve geçilen/varılan kareler tehdit altında değilken
        if (side === 'w' && from === 60 && !isAttacked(board, 60, 'b')) {
            if (castling.includes('K') && board[63] === 'R' && !board[61] && !board[62] && !isAttacked(board, 61, 'b') && !isAttacked(board, 62, 'b')) {
                add(62, { castle: 'K' });
            }
            if (castling.includes('Q') && board[56] === 'R' && !board[57] && !board[58] && !board[59] && !isAttacked(board, 59, 'b') && !isAttacked(board, 58, 'b')) {
                add(58, { castle: 'Q' });
            }
        } else if (side === 'b' && from === 4 && !isAttacked(board, 4, 'w')) {
            if (castling.includes('k') && board[7] === 'r' && !board[5] && !board[6] && !isAttacked(board, 5, 'w') && !isAttacked(board, 6, 'w')) {
                add(6, { castle: 'k' });
            }
            if (castling.includes('q') && board[0] === 'r' && !board[1] && !board[2] && !board[3] && !isAttacked(board, 3, 'w') && !isAttacked(board, 2, 'w')) {
                add(2, { castle: 'q' });
            }
        }
        return moves;
    }

    const dirs = type === 'b' ? BISHOP_DIRS : type === 'r' ? ROOK_DIRS : QUEEN_DIRS;
    for (const [dr, dc] of dirs) {
        for (let nr = r + dr, nc = c + dc; nr >= 0 && nr < 8 && nc >= 0 && nc < 8; nr += dr, nc += dc) {
            const to = nr * 8 + nc, hit = board[to];
            if (!hit) { add(to); continue; }
            if (colorOf(hit) === opp) add(to);
            break;
        }
    }
    return moves;
}

/** Verilen kareden yapılabilecek tüm YASAL hamleler (kendi şahını tehditte bırakanlar elenir) */
export function legalMovesFor(state, from) {
    const piece = state.board[from];
    if (!piece || colorOf(piece) !== state.turn) return [];
    const side = state.turn;
    return pseudoMovesFor(state, from).filter(m => !inCheck(applyOnBoard(state.board, m), side));
}

/** Sıradaki oyuncunun tüm yasal hamleleri */
export function legalMoves(state) {
    const out = [];
    for (let sq = 0; sq < 64; sq++) {
        if (colorOf(state.board[sq]) === state.turn) out.push(...legalMovesFor(state, sq));
    }
    return out;
}

/** Üçlü tekrar kuralı için konum anahtarı (FIDE: geçerken alma yalnızca yasal olarak yapılabiliyorsa sayılır) */
export function positionKey(state) {
    let epTag = '-';
    if (state.ep >= 0) {
        const er = state.ep >> 3, ec = state.ep & 7;
        const fromRow = state.turn === 'w' ? er + 1 : er - 1;
        const pawn = state.turn === 'w' ? 'P' : 'p';
        for (const dc of [-1, 1]) {
            const fc = ec + dc;
            if (fc < 0 || fc > 7 || fromRow < 0 || fromRow > 7) continue;
            const from = fromRow * 8 + fc;
            if (state.board[from] === pawn && legalMovesFor(state, from).some(m => m.ep && m.to === state.ep)) {
                epTag = String(state.ep);
                break;
            }
        }
    }
    return `${state.board.map(p => p || '.').join('')}|${state.turn}|${state.castling || '-'}|${epTag}`;
}

/** Yasal hamleyi uygular ve yeni durumu döndürür */
export function applyMove(state, move) {
    const next = cloneState(state);
    next.board = applyOnBoard(state.board, move);
    next.turn = enemyOf(state.turn);
    next.last = { from: move.from, to: move.to };
    next.moves = (state.moves || 0) + 1;
    next.paidHint = null;

    // Rok haklarını güncelle (şah ya da kale oynayınca veya başlangıç karesinde yenince)
    let castling = state.castling;
    if (move.from === 60 || move.to === 60) castling = castling.replace(/[KQ]/g, '');
    if (move.from === 4 || move.to === 4) castling = castling.replace(/[kq]/g, '');
    if (move.from === 63 || move.to === 63) castling = castling.replace('K', '');
    if (move.from === 56 || move.to === 56) castling = castling.replace('Q', '');
    if (move.from === 7 || move.to === 7) castling = castling.replace('k', '');
    if (move.from === 0 || move.to === 0) castling = castling.replace('q', '');
    next.castling = castling;

    // İki kare piyon çıkışı geçerken alma hedefi oluşturur
    next.ep = move.piece.toLowerCase() === 'p' && Math.abs(move.to - move.from) === 16 ? ((move.from + move.to) >> 1) : -1;

    // 50 hamle kuralı sayacı
    next.half = (move.piece.toLowerCase() === 'p' || move.captured) ? 0 : state.half + 1;
    next.full = state.turn === 'b' ? state.full + 1 : state.full;

    if (move.captured) {
        next.captured[state.turn].push(move.captured.toLowerCase());
        const order = { q: 0, r: 1, b: 2, n: 3, p: 4 };
        next.captured[state.turn].sort((a, b) => (order[a] ?? 9) - (order[b] ?? 9));
    }

    const key = positionKey(next);
    next.counts[key] = (next.counts[key] || 0) + 1;
    return next;
}

/** İki tarafın da şah mat yapamayacağı materyal yetersizliği (FIDE) */
export function isInsufficientMaterial(board) {
    const minors = [];
    for (let sq = 0; sq < 64; sq++) {
        const p = board[sq];
        if (!p) continue;
        const t = p.toLowerCase();
        if (t === 'k') continue;
        if (t === 'p' || t === 'r' || t === 'q') return false;
        minors.push({ p, t, side: colorOf(p), shade: ((sq >> 3) + (sq & 7)) & 1 });
    }
    if (minors.length <= 1) return true; // Ş-Ş, Ş+A-Ş, Ş+F-Ş
    if (minors.length === 2 && minors[0].t === 'b' && minors[1].t === 'b' && minors[0].side !== minors[1].side && minors[0].shade === minors[1].shade) {
        return true; // Aynı renk karedeki tek filler
    }
    return false;
}

/**
 * Oyunun güncel durumu:
 * - { over: false, check: boolean }
 * - { over: true, winner: 'w' | 'b' | null, reason: 'checkmate' | 'stalemate' | 'insufficient' | 'repetition' | 'fifty' }
 */
export function gameStatus(state) {
    const check = inCheck(state.board, state.turn);
    const moves = legalMoves(state);
    if (!moves.length) {
        return check
            ? { over: true, winner: enemyOf(state.turn), reason: 'checkmate', check: true }
            : { over: true, winner: null, reason: 'stalemate', check: false };
    }
    if (isInsufficientMaterial(state.board)) return { over: true, winner: null, reason: 'insufficient', check };
    if (state.half >= 100) return { over: true, winner: null, reason: 'fifty', check };
    if ((state.counts[positionKey(state)] || 0) >= 3) return { over: true, winner: null, reason: 'repetition', check };
    return { over: false, check };
}

/** Materyal dengesi (+ ise Beyaz, - ise Siyah önde) */
export function materialDiff(board) {
    let diff = 0;
    for (const p of board) {
        if (!p) continue;
        const v = PIECE_VALUES[p.toLowerCase()] || 0;
        diff += colorOf(p) === 'w' ? v : -v;
    }
    return diff;
}

// ---------- Bilgisayar oyuncusu (Alpha-Beta + Quiescence) ----------
function evaluate(board) {
    let score = 0, wBishops = 0, bBishops = 0, heavy = 0;
    for (let sq = 0; sq < 64; sq++) {
        const p = board[sq];
        if (!p) continue;
        const t = p.toLowerCase();
        if (t === 'q' || t === 'r') heavy += EVAL_VALUES[t];
        if (p === 'B') wBishops++;
        else if (p === 'b') bBishops++;
    }
    const endgame = heavy <= 1300;
    for (let sq = 0; sq < 64; sq++) {
        const p = board[sq];
        if (!p) continue;
        const t = p.toLowerCase();
        const isW = p === p.toUpperCase();
        const table = t === 'k' && endgame ? PST.ke : PST[t];
        const idx = isW ? sq : ((7 - (sq >> 3)) * 8 + (sq & 7));
        const val = EVAL_VALUES[t] + table[idx];
        score += isW ? val : -val;
    }
    if (wBishops >= 2) score += 30;
    if (bBishops >= 2) score -= 30;
    return score;
}

function moveOrderScore(m) {
    let s = 0;
    if (m.captured) s += 10 * EVAL_VALUES[m.captured.toLowerCase()] - EVAL_VALUES[m.piece.toLowerCase()];
    if (m.promo) s += EVAL_VALUES[m.promo.toLowerCase()];
    if (m.castle) s += 60;
    return s;
}

// Sadece hafif arama düğümü (counts kopyalamadan hızlı)
function fastStep(node, m) {
    let castling = node.castling;
    if (m.from === 60 || m.to === 60) castling = castling.replace(/[KQ]/g, '');
    if (m.from === 4 || m.to === 4) castling = castling.replace(/[kq]/g, '');
    if (m.from === 63 || m.to === 63) castling = castling.replace('K', '');
    if (m.from === 56 || m.to === 56) castling = castling.replace('Q', '');
    if (m.from === 7 || m.to === 7) castling = castling.replace('k', '');
    if (m.from === 0 || m.to === 0) castling = castling.replace('q', '');
    return {
        board: applyOnBoard(node.board, m),
        turn: enemyOf(node.turn),
        castling,
        ep: m.piece.toLowerCase() === 'p' && Math.abs(m.to - m.from) === 16 ? ((m.from + m.to) >> 1) : -1
    };
}

function quiesce(node, alpha, beta, qDepth, deadline) {
    const sign = node.turn === 'w' ? 1 : -1;
    const stand = sign * evaluate(node.board);
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    if (qDepth <= 0 || Date.now() > deadline) return alpha;

    const caps = legalMoves(node).filter(m => m.captured || m.promo);
    caps.sort((a, b) => moveOrderScore(b) - moveOrderScore(a));
    for (const m of caps) {
        const score = -quiesce(fastStep(node, m), -beta, -alpha, qDepth - 1, deadline);
        if (score >= beta) return beta;
        if (score > alpha) alpha = score;
    }
    return alpha;
}

function negamax(node, depth, alpha, beta, ply, useQuiesce, deadline) {
    const moves = legalMoves(node);
    if (!moves.length) {
        return inCheck(node.board, node.turn) ? -19000 + ply : 0;
    }
    if (depth <= 0 || Date.now() > deadline) {
        return useQuiesce ? quiesce(node, alpha, beta, 3, deadline) : (node.turn === 'w' ? 1 : -1) * evaluate(node.board);
    }
    moves.sort((a, b) => moveOrderScore(b) - moveOrderScore(a));
    let best = -Infinity;
    for (const m of moves) {
        const score = -negamax(fastStep(node, m), depth - 1, -beta, -alpha, ply + 1, useQuiesce, deadline);
        if (score > best) best = score;
        if (score > alpha) alpha = score;
        if (alpha >= beta) break;
    }
    return best;
}

/** Zorluğa göre bilgisayar hamlesi seçer (kolay / orta / zor) */
export function chooseMove(state, level = 'orta') {
    const moves = legalMoves(state);
    if (!moves.length) return null;
    if (moves.length === 1) return moves[0];

    const cfg = level === 'kolay'
        ? { depth: 1, quiesce: false, jitter: 90, ms: 160 }
        : level === 'zor'
            ? { depth: 3, quiesce: true, jitter: 6, ms: 480 }
            : { depth: 2, quiesce: true, jitter: 22, ms: 300 };

    // Bilgisayar terfide gereksiz kale/fil dallarını eler (vezir ve at yeterlidir)
    const candidates = moves.filter(m => !m.promo || m.promo.toLowerCase() === 'q' || m.promo.toLowerCase() === 'n');
    candidates.sort((a, b) => moveOrderScore(b) - moveOrderScore(a));

    const deadline = Date.now() + cfg.ms;
    const node = { board: state.board, turn: state.turn, castling: state.castling, ep: state.ep };
    const scored = [];
    for (const m of candidates) {
        const nextNode = fastStep(node, m);
        // Tekrar beraberliğine gereksiz yere düşmekten kaçın (öndeyse)
        let score = -negamax(nextNode, cfg.depth - 1, -25000, 25000, 1, cfg.quiesce, deadline);
        const nextKey = positionKey({ ...nextNode, counts: state.counts });
        if ((state.counts[nextKey] || 0) >= 2 && score > 30) score -= 80;
        scored.push({ m, score: score + (Math.random() - 0.5) * cfg.jitter });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored[0].m;
}

/** İpucu için en iyi hamleyi döndürür */
export function bestMove(state) {
    return chooseMove(state, 'orta');
}
