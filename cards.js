// İskambil kartlarının ortak çizimi (batak ve solitaire)
export const SUIT_MARKS = ['♠', '♥', '♣', '♦'];
export const isRed = (suit) => suit % 2 === 1;
const LABELS = { A: 'as', K: 'papaz', Q: 'kız', J: 'vale' };
const NAMES = ['maça', 'kupa', 'sinek', 'karo'];
export const cardName = (rank, suit) => `${NAMES[suit]} ${LABELS[rank] || rank}`;

// \uFE0E: takım işaretleri iPhone'da emojiye dönmesin
export const cardFace = (rank, suit) => `<span class="pc-corner">${rank}<i>${SUIT_MARKS[suit]}\uFE0E</i></span><span class="pc-mark">${SUIT_MARKS[suit]}\uFE0E</span>`;
export const cardClass = (suit) => `pc${isRed(suit) ? ' is-red' : ''}`;
