// İskambil kartlarının ortak çizimi (batak ve solitaire)
export const SUIT_MARKS = ['♠', '♥', '♣', '♦'];
export const isRed = (suit) => suit % 2 === 1;
const LABELS = { A: 'as', K: 'papaz', Q: 'kız', J: 'vale' };
const NAMES = ['maça', 'kupa', 'sinek', 'karo'];
export const cardName = (rank, suit) => `${NAMES[suit]} ${LABELS[rank] || rank}`;

// \uFE0E: takım işaretleri iPhone'da emojiye dönmesin
// Papaz, kız ve valenin ortasında cilalı bir figür durur (games.css, .has-art)
const COURT = { K: 0, Q: 1, J: 2 };
export const cardFace = (rank, suit) => `${rank in COURT ? `<span class="pc-court" style="--p:${COURT[rank]}"></span>` : ''}<span class="pc-corner">${rank}<i>${SUIT_MARKS[suit]}\uFE0E</i></span><span class="pc-mark">${SUIT_MARKS[suit]}\uFE0E</span>`;
export const cardClass = (suit) => `pc${isRed(suit) ? ' is-red' : ''}`;
