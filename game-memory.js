// Hafıza kartları: eş simgeleri bulma
import { shuffle } from "./sudoku.js";
import { burst } from "./game-fx.js";
import { fx } from "./game-sound.js";

const SYMBOLS = ['pets', 'flight', 'coffee', 'music_note', 'star', 'favorite', 'bolt', 'water_drop', 'local_fire_department', 'sports_esports', 'sports_tennis', 'directions_car', 'menu_book', 'wb_sunny', 'bedtime', 'shopping_cart', 'photo_camera', 'home'];
const INKS = ['#1F6FD6', '#D9571A', '#0A8A68', '#A86A00', '#CC3B7E', '#177A25', '#6A3FE0', '#CF2A30'];
const NAMES = ['pati', 'uçak', 'kahve', 'nota', 'yıldız', 'kalp', 'şimşek', 'damla', 'ateş', 'oyun kolu', 'tenis', 'araba', 'kitap', 'güneş', 'ay', 'alışveriş arabası', 'fotoğraf makinesi', 'ev'];

export function mount(root, { spec, state: saved, onChange, onEnd }) {
    const [w, h] = spec.size;
    const pairs = w * h / 2;
    const state = saved || {
        cards: shuffle(shuffle(SYMBOLS.map((_, i) => i), Math.random).slice(0, pairs).flatMap(k => [k, k]), Math.random),
        found: [], moves: 0
    };
    let open = [], timer = null, endTimer = null;

    root.innerHTML = `<div class="mm-board" style="--w:${w};--h:${h}">${state.cards.map((c, i) => `<button type="button" data-card="${i}"><span class="mm-back"></span><span class="mm-face" style="color:${INKS[c % 8]}"><span class="material-symbols-rounded" aria-hidden="true">${SYMBOLS[c]}</span></span></button>`).join('')}</div><p class="gm-tip mzr-note mzr-center">İki karta dokun, aynıysa açık kalır.</p>`;
    const cards = [...root.querySelectorAll('[data-card]')];

    const paint = () => {
        cards.forEach((el, i) => {
            const found = state.found.includes(state.cards[i]);
            const up = found || open.includes(i);
            el.classList.toggle('is-up', up);
            el.classList.toggle('is-found', found);
            el.setAttribute('aria-label', up ? NAMES[state.cards[i]] : `${i + 1}. kart kapalı`);
        });
        onChange(state, `${state.found.length} / ${pairs} çift · ${state.moves} deneme`);
    };
    const settle = () => { clearTimeout(timer); timer = null; open = []; };

    root.onclick = (e) => {
        const at = e.target.closest('[data-card]')?.dataset.card;
        if (at === undefined || state.found.length === pairs) return;
        const i = Number(at);
        if (timer) settle();                    // yeni karta dokununca bekleme biter
        if (open.includes(i) || state.found.includes(state.cards[i])) { paint(); return; }
        open.push(i);
        fx('flip');
        if (open.length === 2) {
            state.moves++;
            const [a, b] = open;
            if (state.cards[a] === state.cards[b]) {
                state.found.push(state.cards[a]);
                fx('match', 0, 330);
                setTimeout(() => [a, b].forEach(k => burst(cards[k], ['#FFD23F', '#5CC56B', '#fff'], 10, 60)), 380);
                open = [];
                if (state.found.length === pairs) {
                    const rate = state.moves / pairs;
                    const earnedStars = rate <= 1.6 ? 3 : rate <= 2.2 ? 2 : 1;
                    state.pendingEnd = { won: true, stars: earnedStars };
                    endTimer = setTimeout(() => onEnd({ won: true, stars: earnedStars, text: `${state.moves} denemede ${pairs} çifti buldun.` }), 900);
                }
            } else {
                fx('no', 0, 420);
                timer = setTimeout(() => { settle(); paint(); fx('flip'); }, 950);
            }
        }
        paint();
    };
    paint();
    return { stop: () => { clearTimeout(timer); clearTimeout(endTimer); } };
}
