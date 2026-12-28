// Batak masası: ihale, koz seçimi, kart oynama ve puan tablosu. Kurallar ve bilgisayar oyuncuları batak.js dosyasındadır.
import {
    HANDS, RANKS, SUITS, SUIT_NAMES, chooseBid, chooseCard, chooseTrump, collect, isOver, legalCards, minBid, newMatch,
    nextHand, pickTrump, placeBid, playCard, rankOf, suitOf, trickWinner, tricksOf
} from "./batak.js";
import { cardClass, cardFace, cardName, isRed } from "./cards.js";
import { fx } from "./game-sound.js";

const NAMES = ['Sen', 'Selin', 'Kemal', 'Derya'];
const THINK_MS = 620, SHOW_MS = 1050;
const suitMark = (s) => `<span class="bt-suit${isRed(s) ? ' is-red' : ''}">${SUITS[s]}\uFE0E</span>`;
const signed = (n) => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';

export function mount(root, { spec, state, onChange, onEnd }) {
    const { team, level } = spec;
    let s = state || newMatch(team);
    let timer = null, over = false, drawn = false;     // drawn: yarım kalan masa açılırken kart sesi çıkmasın

    root.innerHTML = `
        <div class="bt-table">
            ${[2, 3, 1].map(p => `<div class="bt-seat is-${p}" data-seat="${p}" data-initial="${NAMES[p][0]}"><strong>${NAMES[p]}</strong><small></small></div>`).join('')}
            <div class="bt-trick"></div>
            <div class="bt-panel"></div>
        </div>
        <p class="gm-tip mzr-note" aria-live="polite"></p>
        <div class="bt-me"></div>
        <div class="bt-hand" role="group" aria-label="Elin"></div>`;
    const $ = (q) => root.querySelector(q);
    const label = (p) => team && p === 2 ? `${NAMES[p]} (ortağın)` : NAMES[p];

    const seatText = (p) => {
        if (s.phase === 'bid') return s.bids[p] === null ? (s.turn === p ? 'Düşünüyor…' : 'Bekliyor') : s.bids[p] ? `${s.bids[p]} dedi` : 'Pas';
        return `${s.won[p]} el${s.bidder === p ? ` · ihale ${s.bid}` : ''}`;
    };
    const tipText = () => {
        const mine = s.turn === 0;
        if (s.phase === 'bid') return mine ? '' : `${NAMES[s.turn]} ihale için düşünüyor.`;
        if (s.phase === 'trump') return mine ? '' : `${NAMES[s.bidder]} ihaleyi aldı, koz seçiyor.`;
        if (s.phase !== 'play') return '';
        if (s.trick.length === 4) return `${NAMES[trickWinner(s)]}${trickWinner(s) ? ' eli aldı.' : ' eli aldın.'}`;
        if (!mine) return '';
        const legal = legalCards(s);
        if (!s.trick.length) return legal.length < s.hands[0].length ? 'Sıra sende. Koz daha çakılmadı, kozla başlayamazsın.' : 'Sıra sende, istediğin kartla başla.';
        return legal.length < s.hands[0].length ? 'Sıra sende. Parlak kartlardan birini oyna.' : 'Sıra sende.';
    };

    const scoreTable = () => {
        const sides = team ? [[0, 2], [1, 3]] : [[0], [1], [2], [3]];
        return `<table class="bt-score"><thead><tr><th></th><th>El</th><th>Bu el</th><th>Toplam</th></tr></thead><tbody>${sides.map(g => `<tr class="${g[0] === 0 ? 'is-me' : ''}"><td>${g.map(p => NAMES[p]).join(' ve ')}${g.includes(s.bidder) ? ` <small>ihale ${s.bid}</small>` : ''}</td><td>${tricksOf(s, g[0])}</td><td class="${s.delta[g[0]] < 0 ? 'is-minus' : ''}">${signed(s.delta[g[0]])}</td><td>${signed(s.scores[g[0]])}</td></tr>`).join('')}</tbody></table>`;
    };

    const panel = () => {
        const el = $('.bt-panel');
        let html = '';
        if (s.phase === 'bid' && s.turn === 0) {
            const from = Math.max(minBid(team), s.bid + 1);
            const forced = s.starter === 0 ? `<p class="mzr-note">Kimse almazsa ihale ${minBid(team) - 1} ile sende kalır.</p>` : '';
            html = `<h3>Kaç el alırsın?</h3><div class="bt-bids">${Array.from({ length: 14 - from }, (_, i) => `<button type="button" data-bid="${from + i}">${from + i}</button>`).join('')}</div><button type="button" class="mzr-btn mzr-secondary" data-bid="0">Pas</button>${forced}`;
        } else if (s.phase === 'trump' && s.turn === 0) {
            html = `<h3>İhale sende: ${s.bid}. Koz ne olsun?</h3><div class="bt-suits">${SUITS.map((_, i) => `<button type="button" data-suit="${i}" aria-label="${SUIT_NAMES[i]}">${suitMark(i)}<small>${SUIT_NAMES[i]}</small></button>`).join('')}</div>`;
        } else if (s.phase === 'scored' && !over) {
            html = `<h3>${s.delta[s.bidder] > 0 ? `${NAMES[s.bidder]}${s.bidder ? ' ihaleyi tuttu' : ' ihaleyi tuttun'}` : `${NAMES[s.bidder]}${s.bidder ? ' battı' : ' battın'}`}</h3>${scoreTable()}<button type="button" class="mzr-btn mzr-primary" data-next>${s.hand >= HANDS ? 'Eşitlik var, bir el daha' : 'Sıradaki el'}</button>`;
        }
        el.innerHTML = html;
        el.classList.toggle('hidden', !html);
    };

    const paint = () => {
        root.querySelectorAll('.bt-seat').forEach(el => {
            const p = Number(el.dataset.seat);
            el.classList.toggle('is-turn', s.turn === p && s.phase !== 'scored' && s.trick.length < 4);
            el.classList.toggle('is-bidder', s.bidder === p && s.phase !== 'bid');
            el.firstElementChild.textContent = label(p);
            el.lastElementChild.textContent = seatText(p);
        });
        const winner = s.trick.length === 4 ? trickWinner(s) : -1;
        const trick = $('.bt-trick');
        const shown = [...trick.children].map(el => el.dataset.key).join();
        const keys = s.trick.map(t => `${t.player}-${t.card}`);
        if (!keys.join().startsWith(shown) || !shown) trick.innerHTML = '';
        if (drawn && s.trick.length > trick.childElementCount) fx('card');
        s.trick.slice(trick.childElementCount).forEach(({ player, card }) => {
            trick.insertAdjacentHTML('beforeend', `<div class="${cardClass(suitOf(card))} is-${player}" data-key="${player}-${card}" role="img" aria-label="${NAMES[player]}: ${cardName(RANKS[rankOf(card)], suitOf(card))}">${cardFace(RANKS[rankOf(card)], suitOf(card))}</div>`);
        });
        [...trick.children].forEach((el, i) => el.classList.toggle('is-won', s.trick[i].player === winner));
        panel();
        $('.gm-tip').textContent = tipText();
        $('.bt-me').innerHTML = `<span>${s.phase === 'bid' ? (s.bids[0] === null ? 'Sen' : s.bids[0] ? `${s.bids[0]} dedin` : 'Pas dedin') : `Sen: ${s.won[0]} el${s.bidder === 0 ? ` · ihale ${s.bid}` : ''}${team && s.phase !== 'trump' ? ` · ikiniz ${tricksOf(s, 0)}` : ''}`}</span><span>${s.trump >= 0 ? `Koz ${suitMark(s.trump)}` : ''}</span>`;
        const mine = s.phase === 'play' && s.turn === 0 && s.trick.length < 4;
        const legal = new Set(mine ? legalCards(s) : []);
        $('.bt-hand').innerHTML = s.hands[0].map(c => `<button type="button" class="${cardClass(suitOf(c))}${mine && !legal.has(c) ? ' is-off' : ''}${mine && legal.has(c) ? ' is-legal' : ''}" data-card="${c}" aria-label="${cardName(RANKS[rankOf(c)], suitOf(c))}"${mine && !legal.has(c) ? ' aria-disabled="true"' : ''}>${cardFace(RANKS[rankOf(c)], suitOf(c))}</button>`).join('');
        onChange(s, `${Math.min(s.hand, Math.max(HANDS, s.hand))}. el${s.hand <= HANDS ? ` / ${HANDS}` : ''} · puanın ${signed(s.scores[0])}`);
    };

    // Sıradaki bilgisayar hamlesini ya da elin toplanmasını zamanlar
    const go = () => {
        paint();
        if (!drawn && !state) fx('shuffle');
        drawn = true;
        clearTimeout(timer);
        if (s.phase === 'scored') {
            if (!isOver(s)) fx(s.delta[0] > 0 ? 'line' : 'no', 0, 200);
            if (isOver(s)) {
                over = true;
                panel();
                const oppScores = team ? [s.scores[1], s.scores[3]] : [s.scores[1], s.scores[2], s.scores[3]];
                const oppTop = Math.max(...oppScores);
                const top = Math.max(...s.scores);
                const won = s.scores[0] > oppTop;
                const diff = s.scores[0] - oppTop;
                const stars = won ? (team ? (diff >= 15 ? 3 : diff >= 8 ? 2 : 1) : (diff >= 5 ? 3 : diff >= 3 ? 2 : 1)) : 0;
                s.pendingEnd = { won, record: s.scores[0], stars };
                onChange(s, `${Math.min(s.hand, Math.max(HANDS, s.hand))}. el${s.hand <= HANDS ? ` / ${HANDS}` : ''} · puanın ${signed(s.scores[0])}`);
                timer = setTimeout(() => onEnd({
                    won, stars, record: s.scores[0], title: won ? 'Kazandın' : 'Kaybettin',
                    html: `${scoreTable()}<p class="mzr-text">${won ? `${s.hand === HANDS ? 'Beş' : s.hand} eli ${signed(s.scores[0])} puanla önde kapattın.` : `${team ? 'Selin ve Derya' : NAMES[s.scores.indexOf(top)]} ${signed(top)} puanla kazandı.`}</p>`
                }), 500);
            }
            return;
        }
        if (s.trick.length === 4) { timer = setTimeout(() => { const w = trickWinner(s); fx('sweep', w === 0 || (team && w === 2)); collect(s); go(); }, SHOW_MS); return; }
        if (s.turn === 0) {
            // Son kart zaten tek seçenek, dokunmaya gerek yok
            if (s.phase === 'play' && s.hands[0].length === 1) timer = setTimeout(() => { playCard(s, s.hands[0][0]); go(); }, THINK_MS);
            return;
        }
        timer = setTimeout(() => {
            if (s.phase === 'bid') { placeBid(s, chooseBid(s, level)); fx('drop'); }
            else if (s.phase === 'trump') { pickTrump(s, chooseTrump(s, level)); fx('hint'); }
            else playCard(s, chooseCard(s, level));
            go();
        }, THINK_MS);
    };

    root.onclick = (e) => {
        const btn = e.target.closest('button');
        if (!btn || over) return;
        const { bid, suit, card } = btn.dataset;
        if (btn.hasAttribute('data-next')) { s = nextHand(s); fx('shuffle'); go(); return; }
        if (s.turn !== 0) return;
        if (bid !== undefined && s.phase === 'bid') { placeBid(s, Number(bid)); fx('tap'); go(); }
        else if (suit !== undefined && s.phase === 'trump') { pickTrump(s, Number(suit)); fx('hint'); go(); }
        else if (card !== undefined && s.phase === 'play' && s.trick.length < 4) {
            if (!legalCards(s).includes(Number(card))) {
                fx('no');
                $('.gm-tip').textContent = !s.trick.length ? 'Koz daha çakılmadı, kozla başlayamazsın.'
                    : s.hands[0].some(c => suitOf(c) === suitOf(s.trick[0].card)) ? `Yerdeki takıma uymalısın: ${SUIT_NAMES[suitOf(s.trick[0].card)].toLocaleLowerCase('tr-TR')}. Elinde büyüğü varsa onu oyna.`
                    : 'Bu takımdan kartın yok, koz çakmalısın. Yerde koz varsa daha büyüğünü oyna.';
                return;
            }
            playCard(s, Number(card));
            go();
        }
    };
    go();
    return { stop: () => clearTimeout(timer) };
}
