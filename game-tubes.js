// Renk sıralama: tüplerdeki renkleri ayırma. Bölümler numaradan üretilir, aynı numara hep aynı bölümdür.
import { seededRandom, shuffle } from "./sudoku.js";

const CAP = 4;
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const NAMES = ['mavi', 'turuncu', 'yeşil', 'sarı', 'pembe', 'koyu yeşil', 'mor', 'kırmızı', 'gri'];
// Renkleri ayırt etmek zor gelirse diye her rengin bir de işareti var
const MARKS = ['●', '▲', '■', '◆', '✚', '▼', '◐', '✖', '○'];

const topRun = (tube) => { let k = 0; while (k < tube.length && tube[tube.length - 1 - k] === tube.at(-1)) k++; return k; };
const isDone = (tube) => !tube.length || (tube.length === CAP && topRun(tube) === CAP);
const isWon = (tubes) => tubes.every(isDone);
const canPour = (a, b) => a.length > 0 && b.length < CAP && (!b.length || a.at(-1) === b.at(-1));
function pour(tubes, from, to) {
    const next = tubes.map(t => [...t]);
    let k = Math.min(topRun(next[from]), CAP - next[to].length);
    while (k--) next[to].push(next[from].pop());
    return next;
}

// Çözüm yolu arar; bulursa hamleler, bulamazsa null
export function solveTubes(start, limit = 12000) {
    const seen = new Set();
    let steps = 0;
    const go = (tubes, path) => {
        if (isWon(tubes)) return path;
        const key = tubes.map(t => t.join('')).sort().join('|');
        if (seen.has(key) || ++steps > limit) return null;
        seen.add(key);
        for (let a = 0; a < tubes.length; a++) {
            if (!tubes[a].length || isDone(tubes[a])) continue;
            const single = topRun(tubes[a]) === tubes[a].length;
            let emptyTried = false;
            for (let b = 0; b < tubes.length; b++) {
                if (a === b || !canPour(tubes[a], tubes[b])) continue;
                if (!tubes[b].length) { if (single || emptyTried) continue; emptyTried = true; }
                const found = go(pour(tubes, a, b), [...path, [a, b]]);
                if (found) return found;
            }
        }
        return null;
    };
    return go(start, []);
}

export function createTubes([low, high], section) {
    const colors = Math.min(high, low + Math.floor((section - 1) / 6));
    for (let salt = 0; ; salt++) {
        const random = seededRandom(section * 7919 + low * 101 + salt * 65537);
        const balls = shuffle(Array.from({ length: colors * CAP }, (_, i) => Math.floor(i / CAP)), random);
        const tubes = Array.from({ length: colors }, (_, i) => balls.slice(i * CAP, i * CAP + CAP));
        tubes.push([], []);
        if (!tubes.some(t => t.length && isDone(t)) && solveTubes(tubes)) return tubes;
    }
}

export function mount(root, { spec, state: saved, section, onChange, onEnd }) {
    const state = saved || { section, tubes: createTubes(spec.colors, section), moves: 0, extra: false, hints: 0 };
    const history = [];
    let picked = -1, over = false, timer = null, message = '';

    root.innerHTML = `
        <div class="tb-rack"></div>
        <p class="gm-tip mzr-note" aria-live="polite"></p>
        <div class="gm-tools">
            <button type="button" data-key="undo">${icon('undo')}Geri al</button>
            <button type="button" data-key="restart">${icon('refresh')}Başa sar</button>
            <button type="button" data-key="extra">${icon('add')}Ek tüp</button>
            <button type="button" data-key="hint">${icon('lightbulb')}İpucu</button>
        </div>`;
    const rack = root.querySelector('.tb-rack');
    const first = () => history[0]?.tubes;

    const paint = (fresh = []) => {
        const count = state.tubes.length;
        rack.style.setProperty('--per', count > 6 ? Math.ceil(count / 2) : count);
        rack.innerHTML = state.tubes.map((t, i) => `<button type="button" class="tb-tube${i === picked ? ' is-picked' : ''}${t.length && isDone(t) ? ' is-done' : ''}" data-tube="${i}" aria-label="${i + 1}. tüp: ${t.length ? [...t].reverse().map(c => NAMES[c]).join(', ') : 'boş'}">${t.map((c, k) => `<i style="--ball:${c < 8 ? `var(--c${c + 1})` : 'var(--label-3)'}"${fresh[0] === i && k >= t.length - fresh[1] ? ' class="is-new"' : ''}>${MARKS[c]}\uFE0E</i>`).join('')}</button>`).join('');
        root.querySelector('[data-key="undo"]').disabled = root.querySelector('[data-key="restart"]').disabled = !history.length;
        root.querySelector('[data-key="extra"]').disabled = state.extra;
        root.querySelector('.gm-tip').textContent = message || 'Bir tüpe dokun, sonra dökeceğin tüpe. Renk yalnızca aynı rengin üstüne ya da boş tüpe dökülür.';
        onChange(state, `${state.section}. bölüm · ${state.moves} hamle`);
    };
    const move = (a, b) => {
        const count = Math.min(topRun(state.tubes[a]), CAP - state.tubes[b].length);
        history.push({ tubes: state.tubes, moves: state.moves, extra: state.extra });
        state.tubes = pour(state.tubes, a, b);
        state.moves++;
        picked = -1;
        paint([b, count]);
        if (isWon(state.tubes)) {
            over = true;
            timer = setTimeout(() => onEnd({ won: true, record: state.section, title: `${state.section}. bölüm bitti`, stars: state.extra || state.hints > 1 ? 1 : state.hints ? 2 : 3, text: `${state.moves} hamlede ayırdın.` }), 800);
        }
    };

    root.onclick = (e) => {
        if (over) return;
        const tube = e.target.closest('[data-tube]')?.dataset.tube;
        const key = e.target.closest('[data-key]')?.dataset.key;
        message = '';
        if (tube !== undefined) {
            const i = Number(tube);
            if (picked === i) picked = -1;
            else if (picked >= 0 && canPour(state.tubes[picked], state.tubes[i])) { move(picked, i); return; }
            else picked = state.tubes[i].length && !(isDone(state.tubes[i])) ? i : -1;
            paint();
            return;
        }
        if (key === 'undo' || key === 'restart') {
            if (!history.length) return;
            // Ek tüp geri alınınca kaybolmaz
            const back = key === 'undo' ? history.pop() : { tubes: first(), moves: 0, extra: history[0].extra };
            if (key === 'restart') history.length = 0;
            const added = state.extra && !back.extra;
            Object.assign(state, { tubes: added ? [...back.tubes, []] : back.tubes, moves: back.moves });
            picked = -1;
        } else if (key === 'extra' && !state.extra) {
            state.extra = true;
            state.tubes = [...state.tubes, []];
        } else if (key === 'hint') {
            const path = solveTubes(state.tubes, 30000);
            if (path?.length) { state.hints++; move(...path[0]); return; }
            message = 'Buradan çözüm görünmüyor. Birkaç hamle geri al ya da ek tüp kullan.';
        }
        if (key) paint();
    };
    paint();
    return { stop: () => clearTimeout(timer) };
}
