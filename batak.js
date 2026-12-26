// İhaleli batak motoru: dağıtım, kurallar, puanlama ve bilgisayar oyuncuları. Ekrana ve veriye dokunmaz.
//
// Kart 0-51: takım = kart / 13 (maça, kupa, sinek, karo), değer = kart % 13 (0 ikili, 12 as).
// Oyuncular 0 (sen), 1 (sağın), 2 (karşın), 3 (solun); sıra bu yönde döner. Eşlide 0-2 ve 1-3 ortaktır.
//
// Kurallar: sıra ihaleyi başlatanda, herkes bir kez konuşur. En az 5 (eşlide 8). Kimse almazsa ilk konuşan 4 (eşlide 7) ile kalır.
// Oynanan takıma uymak ve elinde varsa büyütmek zorunlu; takımın yoksa koz çakılır. Koz, çakılmadan açılamaz.
// Puan: ihaleyi alan tutarsa ihale kadar alır, tutamazsa kaybeder. Ötekiler aldıkları el kadar; hiç el alamayan ihale kadar düşer.

export const SUITS = ['♠', '♥', '♣', '♦'];
export const SUIT_NAMES = ['Maça', 'Kupa', 'Sinek', 'Karo'];
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const HANDS = 5;
export const suitOf = (c) => Math.floor(c / 13);
export const rankOf = (c) => c % 13;
const next = (p) => (p + 1) % 4;
export const minBid = (team) => team ? 8 : 5;

function shuffled(list, random = Math.random) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

// Maça, kupa, sinek, karo: siyah kırmızı ayrışsın diye takım sırası renkleri dönüşümlü dizer
const sortHand = (hand) => [...hand].sort((a, b) => suitOf(a) - suitOf(b) || b - a);

export function newMatch(team) {
    return deal({ team, scores: [0, 0, 0, 0], hand: 0, starter: Math.floor(Math.random() * 4) });
}

export function deal({ team, scores, hand, starter }) {
    const deck = shuffled([...Array(52).keys()]);
    return {
        team, scores, hand: hand + 1, starter, turn: starter, phase: 'bid',
        hands: [0, 1, 2, 3].map(p => sortHand(deck.slice(p * 13, p * 13 + 13))),
        bids: [null, null, null, null], bidder: -1, bid: 0, trump: -1, broken: false,
        trick: [], won: [0, 0, 0, 0], played: [], voids: [0, 0, 0, 0], delta: null
    };
}
export const nextHand = (s) => deal({ ...s, starter: next(s.starter) });

export function placeBid(s, value) {
    s.bids[s.turn] = value;
    if (value) { s.bid = value; s.bidder = s.turn; }
    s.turn = next(s.turn);
    if (s.turn === s.starter || s.bid === 13) {
        if (s.bidder < 0) { s.bidder = s.starter; s.bid = minBid(s.team) - 1; }
        s.turn = s.bidder;
        s.phase = 'trump';
    }
}

export function pickTrump(s, suit) {
    s.trump = suit;
    s.phase = 'play';
    s.turn = s.bidder;
}

// Eldeki en güçlü kartın yeri (trick sırasında)
function leading(trick, trump) {
    let best = 0;
    for (let i = 1; i < trick.length; i++) {
        const a = trick[i].card, b = trick[best].card;
        if (suitOf(a) === suitOf(b) ? a > b : suitOf(a) === trump) best = i;
    }
    return best;
}
export const trickWinner = (s) => s.trick[leading(s.trick, s.trump)].player;

export function legalCards(s, p = s.turn) {
    const hand = s.hands[p];
    if (!s.trick.length) {
        if (s.broken) return hand;
        const side = hand.filter(c => suitOf(c) !== s.trump);
        return side.length ? side : hand;
    }
    const led = suitOf(s.trick[0].card);
    const top = s.trick[leading(s.trick, s.trump)].card;
    const same = hand.filter(c => suitOf(c) === led);
    if (same.length) {
        if (suitOf(top) !== led) return same;      // el çakılmış, büyütmek mümkün değil
        const higher = same.filter(c => c > top);
        return higher.length ? higher : same;
    }
    const trumps = hand.filter(c => suitOf(c) === s.trump);
    if (!trumps.length) return hand;
    const higher = suitOf(top) === s.trump ? trumps.filter(c => c > top) : trumps;
    return higher.length ? higher : trumps;
}

// Kartı masaya koyar; el dolduysa toplamak için collect çağrılır
export function playCard(s, card) {
    const p = s.turn;
    s.hands[p] = s.hands[p].filter(c => c !== card);
    if (s.trick.length && suitOf(card) !== suitOf(s.trick[0].card)) {
        s.voids[p] |= 1 << suitOf(s.trick[0].card);
        if (suitOf(card) !== s.trump) s.voids[p] |= 1 << s.trump;
    }
    if (suitOf(card) === s.trump) s.broken = true;
    s.trick.push({ player: p, card });
    s.played.push(card);
    s.turn = next(p);
}

export function collect(s) {
    const winner = trickWinner(s);
    s.won[winner]++;
    s.trick = [];
    s.turn = winner;
    if (!s.hands[winner].length) score(s);
}

const side = (s, p) => s.team ? [p, (p + 2) % 4] : [p];
export const tricksOf = (s, p) => side(s, p).reduce((n, q) => n + s.won[q], 0);

function score(s) {
    s.phase = 'scored';
    s.delta = [0, 1, 2, 3].map(p => {
        const got = tricksOf(s, p);
        if (side(s, p).includes(s.bidder)) return got >= s.bid ? s.bid : -s.bid;
        return got || -s.bid;
    });
    s.scores = s.scores.map((v, p) => v + s.delta[p]);
}

// Maç bitti mi: el sayısı doldu ve birinci tek başına önde
export function isOver(s) {
    if (s.phase !== 'scored' || s.hand < HANDS) return false;
    const sides = s.team ? [s.scores[0], s.scores[1]] : s.scores;
    const top = Math.max(...sides);
    return sides.filter(v => v === top).length === 1;
}

// ---------- Bilgisayar oyuncuları ----------
const isBoss = (s, card, gone) => {
    for (let c = card + 1; suitOf(c) === suitOf(card) && c < 52; c++) if (!gone.has(c)) return false;
    return true;
};

// Yalnızca masada görünenlere ve kendi eline bakan kart seçimi
function sensible(s) {
    const p = s.turn, legal = legalCards(s);
    if (legal.length === 1) return legal[0];
    const low = (list) => list.reduce((a, b) => rankOf(b) < rankOf(a) || (rankOf(a) === rankOf(b) && suitOf(a) === s.trump) ? b : a);
    const cheap = (list) => { const rest = list.filter(c => suitOf(c) !== s.trump); return low(rest.length ? rest : list); };
    const gone = new Set([...s.played, ...s.hands[p]]);
    if (!s.trick.length) {
        const trumps = legal.filter(c => suitOf(c) === s.trump);
        // İhaleyi alan üstünlüğü varken rakiplerin kozunu toplar
        if (side(s, p).includes(s.bidder) && trumps.length > 2 && isBoss(s, trumps[0], gone)) return trumps[0];
        const boss = legal.filter(c => suitOf(c) !== s.trump && isBoss(s, c, gone));
        if (boss.length) return boss[0];
        return cheap(legal);
    }
    const top = s.trick[leading(s.trick, s.trump)];
    const beats = legal.filter(c => suitOf(c) === suitOf(top.card) ? c > top.card : suitOf(c) === s.trump);
    if (!beats.length) return cheap(legal);
    const mate = s.team && top.player === (p + 2) % 4;
    if (s.trick.length === 3 || mate || suitOf(beats[0]) === s.trump) return low(beats);
    const boss = beats.find(c => isBoss(s, c, gone));
    return boss ?? low(beats);
}

const copy = (s, hands) => ({ ...s, hands: hands.map(h => [...h]), trick: [...s.trick], won: [...s.won], played: [...s.played], voids: [...s.voids] });

function finish(s) {
    for (;;) {
        if (s.trick.length === 4) { collect(s); if (s.phase === 'scored') return s; }
        playCard(s, sensible(s));
    }
}

// Görünmeyen kartları, kimde hangi takımın bittiği bilgisine uyarak rastgele dağıtır
function imagine(s, me) {
    const seen = new Set([...s.played, ...s.hands[me]]);
    const hidden = [...Array(52).keys()].filter(c => !seen.has(c));
    const others = [1, 2, 3].map(k => (me + k) % 4);
    for (let attempt = 0; attempt < 12; attempt++) {
        const hands = [[], [], [], []];
        hands[me] = s.hands[me];
        // Az kişiye verilebilen kartlar önce dağıtılır
        const homes = (c) => others.filter(p => !(s.voids[p] & (1 << suitOf(c))));
        const order = shuffled(hidden).sort((a, b) => homes(a).length - homes(b).length);
        const ok = order.every(c => {
            const open = homes(c).filter(p => hands[p].length < s.hands[p].length);
            if (!open.length) return false;
            const room = open.map(p => s.hands[p].length - hands[p].length);
            let pick = Math.random() * room.reduce((a, b) => a + b, 0), k = 0;
            while (k < open.length - 1 && (pick -= room[k]) >= 0) k++;
            hands[open[k]].push(c);
            return true;
        });
        if (ok) return hands.map((h, p) => p === me ? h : h.sort((a, b) => suitOf(a) - suitOf(b) || b - a));
    }
    const hands = [[], [], [], []];
    hands[me] = s.hands[me];
    const deck = shuffled(hidden);
    others.forEach(p => { hands[p] = sortHand(deck.splice(0, s.hands[p].length)); });
    return hands;
}

// Her takım koz olsa ortalama kaç el alınır
function strength(s, p, samples) {
    const sums = [0, 0, 0, 0];
    for (let n = 0; n < samples; n++) {
        const hands = imagine(s, p);
        for (let suit = 0; suit < 4; suit++) {
            const trial = copy(s, hands);
            Object.assign(trial, { bidder: p, bid: minBid(s.team), trump: suit, phase: 'play', turn: p });
            sums[suit] += tricksOf(finish(trial), p);
        }
    }
    return sums.map(v => v / samples);
}

const SKILL = {
    kolay: { samples: 6, margin: 0.9, plays: 0, slip: 0.35 },
    orta: { samples: 14, margin: 0.3, plays: 0, slip: 0 },
    zor: { samples: 24, margin: 0.25, plays: 40, slip: 0 }
};

// Söylenecek ihale; 0 pas demek
export function chooseBid(s, level) {
    const { samples, margin } = SKILL[level];
    const worth = Math.floor(Math.max(...strength(s, s.turn, samples)) - margin);
    const need = Math.max(minBid(s.team), s.bid + 1);
    if (worth < need || need > 13) return 0;
    // Eşinin ihalesini boşuna yükseltmez
    if (s.team && s.bidder === (s.turn + 2) % 4 && worth < need + 1) return 0;
    // Herkes bir kez konuştuğu ve tutulan ihale kadar puan alındığı için gücünün tamamını söyler
    return Math.min(worth, 13);
}

export function chooseTrump(s, level) {
    const power = strength(s, s.turn, SKILL[level].samples);
    return power.indexOf(Math.max(...power));
}

export function chooseCard(s, level) {
    const { plays, slip } = SKILL[level];
    const legal = legalCards(s);
    if (legal.length === 1) return legal[0];
    if (Math.random() < slip) return legal[Math.floor(Math.random() * legal.length)];
    if (!plays) return sensible(s);
    const me = s.turn, sums = legal.map(() => 0);
    for (let n = 0; n < plays; n++) {
        const hands = imagine(s, me);
        legal.forEach((card, k) => {
            const trial = copy(s, hands);
            playCard(trial, card);
            finish(trial);
            const foe = side(s, me).includes(s.bidder) ? 0 : trial.delta[s.bidder];
            sums[k] += trial.delta[me] - foe * 0.6 + tricksOf(trial, me) * 0.3;
        });
    }
    return legal[sums.indexOf(Math.max(...sums))];
}
