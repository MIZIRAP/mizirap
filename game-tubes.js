// Renk sıralama: tüplerdeki renkleri ayırma. Bölümler numaradan üretilir, aynı numara hep aynı bölümdür.
import { seededRandom, shuffle } from "./sudoku.js";
import { burst } from "./game-fx.js";
import { TUBE_DEALS } from "./tube-levels.js";

// Tüpün boyu zorluğa göre değişir; oyun açılırken ayarlanır
let CAP = 4;
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const NAMES = ['mavi', 'turuncu', 'yeşil', 'sarı', 'pembe', 'koyu yeşil', 'mor', 'kırmızı', 'gri', 'turkuaz', 'kahverengi'];
const COLORS = ['#2F86EE', '#FF7A1F', '#21C08B', '#FFC414', '#FF7DB8', '#0C7A22', '#8453F0', '#F0383F', '#9AA3B5', '#17C3D6', '#8B5528'];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Renkleri ayırt etmek zor gelirse diye her rengin bir de işareti var
const MARKS = ['●', '▲', '■', '◆', '✚', '▼', '◐', '✖', '○', '★', '♥'];

const topRun = (tube) => { let k = 0; while (k < tube.length && tube[tube.length - 1 - k] === tube.at(-1)) k++; return k; };
const isDone = (tube) => !tube.length || (tube.length === CAP && topRun(tube) === CAP);
const isWon = (tubes) => tubes.every(isDone);
const canPour = (a, b) => a.length > 0 && b.length < CAP && (!b.length || a.at(-1) === b.at(-1));
function pour(tubes, from, to, most = CAP) {
    const next = tubes.map(t => [...t]);
    let k = Math.min(topRun(next[from]), CAP - next[to].length, most);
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

/** Bölümün renkleri ve boyu numaradan bellidir. Hangi dağıtımın kullanılacağı (`salt`) zorluğu ölçülerek seçilmiştir: tube-levels.js */
export function dealTubes({ colors: [low, high], cap = 4 }, section, salt) {
    CAP = cap;
    const colors = Math.min(high, low + Math.floor((section - 1) / 6));
    const random = seededRandom(section * 7919 + low * 101 + cap * 13 + salt * 65537);
    const balls = shuffle(Array.from({ length: colors * CAP }, (_, i) => Math.floor(i / CAP)), random);
    const tubes = Array.from({ length: colors }, (_, i) => balls.slice(i * CAP, i * CAP + CAP));
    tubes.push([], []);
    return tubes;
}
export function createTubes(spec, section) {
    for (let salt = TUBE_DEALS[spec.tier]?.[section - 1] ?? 0; ; salt++) {
        const tubes = dealTubes(spec, section, salt);
        if (!tubes.some(t => t.length && isDone(t)) && solveTubes(tubes)) return tubes;
    }
}

export function mount(root, { spec, state: saved, section, onChange, onEnd }) {
    CAP = saved ? saved.cap || 4 : spec.cap || 4;
    const state = saved || (() => {
        const tubes = createTubes(spec, section);
        // dark[i]: tüpün dibinden kaç bilyenin rengi henüz gizli (Usta); en üstteki hep görünür
        return { section, cap: CAP, tubes, dark: tubes.map(t => spec.hidden && t.length ? t.length - 1 : 0), moves: 0, extra: false, hints: 0 };
    })();
    state.dark ||= state.tubes.map(() => 0);
    const seenRun = (i) => Math.min(topRun(state.tubes[i]), state.tubes[i].length - state.dark[i]);
    const reveal = () => { state.dark = state.tubes.map((t, i) => !t.length || isDone(t) ? 0 : Math.min(state.dark[i] || 0, t.length - 1)); };
    const history = [];
    let plan = null;            // { shape, path } son ipucunun kalan yolu
    let picked = -1, over = false, timer = null, sparkle = null, message = '';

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
        const count = state.tubes.length, per = count > 6 ? Math.ceil(count / 2) : count;
        rack.style.setProperty('--per', per);
        rack.style.setProperty('--cap', CAP);
        const drawn = state.tubes.map((t, i) => `<button type="button" class="tb-tube${i === picked ? ' is-picked' : ''}${t.length && isDone(t) ? ` is-done${fresh[0] === i ? ' is-fresh' : ''}` : ''}" data-tube="${i}" style="--free:${CAP - t.length}" aria-label="${i + 1}. tüp: ${t.length ? t.map((c, k) => k < state.dark[i] ? 'gizli' : NAMES[c]).reverse().join(', ') : 'boş'}">${t.map((c, k) => k < state.dark[i] ? '<i class="is-dark">?</i>' : `<i style="--ball:${COLORS[c]}"${i === picked && k === t.length - 1 ? ' class="is-up"' : ''}>${MARKS[c]}\uFE0E</i>`).join('')}</button>`);
        rack.innerHTML = Array.from({ length: Math.ceil(count / per) }, (_, r) => `<div class="tb-row">${drawn.slice(r * per, r * per + per).join('')}</div>`).join('');
        root.querySelector('[data-key="undo"]').disabled = root.querySelector('[data-key="restart"]').disabled = !history.length;
        root.querySelector('[data-key="extra"]').disabled = state.extra;
        root.querySelector('.gm-tip').textContent = message || 'Bir tüpe dokun, sonra dökeceğin tüpe. Renk yalnızca aynı rengin üstüne ya da boş tüpe dökülür.';
        onChange(state, `${state.section}. bölüm · ${state.moves} hamle`);
    };
    const tubeAt = (i) => rack.querySelector(`[data-tube="${i}"]`);
    // Bilyeler eski tüpün ağzına çıkar, yeni tüpün ağzına geçer ve sırayla düşer. Alt sıraya giderken üst sıradaki tüpün içinden geçmez
    const fly = (from, a, b) => {
        const to = tubeAt(b), landed = [...to.children].slice(-from.length);
        if (calm.matches || !to.animate) return;
        const lift = from.spots[0].height + 6, out = from.mouth - lift, into = to.getBoundingClientRect().top - lift;
        to.classList.add('is-landing');
        landed.forEach((el, k) => {
            const now = el.getBoundingClientRect(), was = from.spots[k];
            const dx = was.left - now.left;
            el.animate([
                { translate: `${dx}px ${was.top - now.top}px`, easing: 'ease-out' },
                { translate: `${dx}px ${out - now.top}px`, offset: 0.3, easing: 'ease-in-out' },
                { translate: `0 ${into - now.top}px`, offset: 0.62, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
                { translate: '0 0', offset: 0.88, easing: 'ease-out' }, { translate: '0 -5px', offset: 0.94, easing: 'ease-in' }, { translate: '0 0' }
            ], { duration: 400, delay: k * 55, fill: 'backwards' });
        });
        setTimeout(() => to.classList.remove('is-landing'), 400 + landed.length * 55);
        try { navigator.vibrate?.(12); } catch {}
    };
    const move = (a, b) => {
        const source = tubeAt(a);
        const count = Math.min(seenRun(a), CAP - state.tubes[b].length);
        // Üstteki bilye ilk kalkar, en alta o düşer
        const from = { length: count, mouth: source.getBoundingClientRect().top, spots: [...source.children].slice(-count).reverse().map(el => el.getBoundingClientRect()) };
        history.push({ tubes: state.tubes, moves: state.moves, extra: state.extra });
        const color = state.tubes[a].at(-1);
        state.tubes = pour(state.tubes, a, b, count);
        reveal();
        state.moves++;
        picked = -1;
        paint([b, count]);
        fly(from, a, b);
        if (isDone(state.tubes[b])) sparkle = setTimeout(() => burst(tubeAt(b), [COLORS[color], '#fff', '#FFD23F'], 18, 90), 560);
        if (isWon(state.tubes)) {
            over = true;
            timer = setTimeout(() => onEnd({ won: true, record: state.section, title: `${state.section}. bölüm bitti`, stars: state.extra || state.hints > 1 ? 1 : state.hints ? 2 : 3, text: `${state.moves} hamlede ayırdın.` }), 1300);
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
            reveal();       // görülen renkler geri alınca da açık kalır
            picked = -1;
        } else if (key === 'extra' && !state.extra) {
            state.extra = true;
            state.tubes = [...state.tubes, []];
            state.dark = [...state.dark, 0];
        } else if (key === 'hint') {
            // Önceki ipucunun yolu hâlâ geçerliyse sürdürülür, her seferinde başka yola sapılmaz
            const shape = () => state.tubes.map(t => t.join()).join('|');
            const path = plan?.shape === shape() ? plan.path : solveTubes(state.tubes, 30000);
            if (path?.length) {
                state.hints++;
                const [from, to] = path[0], whole = seenRun(from) >= Math.min(topRun(state.tubes[from]), CAP - state.tubes[to].length);
                move(from, to);
                plan = { shape: shape(), path: whole ? path.slice(1) : path };
                return;
            }
            message = 'Buradan çözüm görünmüyor. Birkaç hamle geri al ya da ek tüp kullan.';
        }
        if (key) paint();
    };
    paint();
    return { stop: () => { clearTimeout(timer); clearTimeout(sparkle); } };
}
