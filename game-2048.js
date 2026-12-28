// 2048: aynı sayıları kaydırıp birleştirme
import { burst } from "./game-fx.js";
import { fx } from "./game-sound.js";

const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const DIRS = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };

export function mount(root, { spec, state: saved, best, onChange, onEnd }) {
    const { size: n, target, undo } = spec;
    const state = saved ? { ...saved, undos: Number(saved.undos) || 0 } : { cells: Array(n * n).fill(0), score: 0, reached: false, undos: 0 };
    const history = [];
    let tiles = [], ids = 0, over = false, timer = null, from = null;

    root.innerHTML = `
        <div class="tz-board" style="--n:${n}" role="application" aria-label="2048 tahtası">${'<i></i>'.repeat(n * n)}<div class="tz-tiles"></div></div>
        <p class="gm-tip mzr-note" aria-live="polite"></p>
        <div class="gm-tools is-two">
            ${undo ? `<button type="button" data-key="undo">${icon('undo')}Geri al</button>` : ''}
            <button type="button" data-key="finish">${icon('check')}Bitir</button>
        </div>`;
    const layer = root.querySelector('.tz-tiles');
    const tip = root.querySelector('.gm-tip');

    const add = (cell, value, pop) => {
        const el = document.createElement('div');
        layer.appendChild(el);
        const t = { id: ++ids, cell, value, el };
        tiles.push(t);
        draw(t);
        if (pop && !matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate?.([{ scale: pop === 'new' ? 0.3 : 1.18 }, { scale: 1 }], { duration: 170, delay: 70, fill: 'backwards', easing: 'ease-out' });
        return t;
    };
    const draw = (t) => {
        t.el.className = `tz-tile v${Math.min(t.value, 8192)}`;
        t.el.textContent = t.value;
        t.el.style.setProperty('--r', Math.floor(t.cell / n));
        t.el.style.setProperty('--c', t.cell % n);
        t.el.style.setProperty('--len', String(t.value).length);
    };
    const rebuild = () => {
        layer.innerHTML = '';
        tiles = [];
        state.cells.forEach((v, i) => { if (v) add(i, v); });
    };
    const spawn = () => {
        const free = state.cells.flatMap((v, i) => v ? [] : [i]);
        if (!free.length) return;
        const cell = free[Math.floor(Math.random() * free.length)];
        state.cells[cell] = Math.random() < 0.9 ? 2 : 4;
        add(cell, state.cells[cell], 'new');
    };
    const canMove = () => state.cells.some((v, i) => !v || (i % n < n - 1 && state.cells[i + 1] === v) || (i + n < n * n && state.cells[i + n] === v));
    const report = () => {
        onChange(state, `${state.score} puan${best ? ` · rekor ${Math.max(best, state.score)}` : ''}`);
        const u = root.querySelector('[data-key="undo"]');
        if (u) u.disabled = !history.length;
        root.querySelector('[data-key="finish"]').disabled = !state.score;
        tip.textContent = state.reached ? `${target} oldu! Rekor için sürdürebilir ya da bitirebilirsin.` : `Kaydır, aynı sayılar birleşsin. Hedefin ${target}.`;
    };
    const finish = () => {
        if (over) return;
        over = true;
        const undos = Number(state.undos) || 0;
        const stars = state.reached ? (undos === 0 ? 3 : undos <= 5 ? 2 : 1) : 0;
        state.pendingEnd = { won: Boolean(state.reached), record: state.score, stars };
        report();
        timer = setTimeout(() => onEnd({
            won: state.reached, stars, record: state.score, title: state.reached ? `${target} oldu` : 'Oyun bitti',
            text: `${state.score} puan topladın. En büyük sayın ${Math.max(...state.cells)}.`
        }), 700);
    };

    const slide = (key) => {
        const [dr, dc] = DIRS[key];
        const at = (r, c) => r * n + c;
        const byCell = new Map(tiles.map(t => [t.cell, t]));
        const before = { cells: [...state.cells], score: state.score, reached: state.reached };
        const cells = Array(n * n).fill(0);
        const merged = [], gone = [];
        let moved = false;
        for (let line = 0; line < n; line++) {
            let put = 0, last = null;
            for (let k = 0; k < n; k++) {
                const depth = dr + dc > 0 ? n - 1 - k : k;
                const i = dr ? at(depth, line) : at(line, depth);
                const t = byCell.get(i);
                if (!t) continue;
                const spot = (d) => { const x = dr + dc > 0 ? n - 1 - d : d; return dr ? at(x, line) : at(line, x); };
                if (last && last.value === t.value && !last.used) {
                    t.cell = last.cell;
                    gone.push(t, last.tile);
                    merged.push([last.cell, t.value * 2]);
                    cells[last.cell] = t.value * 2;
                    state.score += t.value * 2;
                    last.used = true;
                    moved = true;
                } else {
                    const to = spot(put++);
                    if (to !== i) moved = true;
                    t.cell = to;
                    cells[to] = t.value;
                    last = { cell: to, value: t.value, tile: t, used: false };
                }
                draw(t);
            }
        }
        if (!moved) return;
        history.push(before);
        if (history.length > 20) history.shift();
        state.cells = cells;
        tiles = tiles.filter(t => !gone.includes(t));
        if (merged.length) fx('merge', Math.max(...merged.map(([, v]) => v))); else fx('slide');
        gone.forEach(t => setTimeout(() => t.el.remove(), 110));
        merged.forEach(([cell, value]) => {
            const t = add(cell, value, 'merge');
            if (value >= 64) setTimeout(() => burst(t.el, [getComputedStyle(t.el).getPropertyValue('--t'), '#FFE27A'], value >= 512 ? 20 : 12, 60), 90);
        });
        if (!state.reached && cells.some(v => v >= target)) {
            state.reached = true;
            fx('line', 0, 160);
        }
        spawn();
        report();
        if (!canMove()) {
            tip.textContent = undo ? 'Yer kalmadı. Geri alabilir ya da bitirebilirsin.' : 'Yer kalmadı.';
            if (!undo) finish();
        }
    };

    const press = (key) => {
        if (over) return;
        if (DIRS[key]) slide(key);
        else if (key === 'undo' && history.length) {
            const nextUndos = (Number(state.undos) || 0) + 1;
            Object.assign(state, history.pop(), { undos: nextUndos });
            rebuild();
            report();
        }
        else if (key === 'finish' && state.score) finish();
    };
    root.onclick = (e) => { const key = e.target.closest('[data-key]')?.dataset.key; if (key) press(key); };
    const board = root.querySelector('.tz-board');
    board.onpointerdown = (e) => { from = [e.clientX, e.clientY]; try { board.setPointerCapture(e.pointerId); } catch {} };
    board.onpointermove = (e) => {
        if (!from) return;
        const dx = e.clientX - from[0], dy = e.clientY - from[1];
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
        from = null;            // her kaydırma tek hamle
        press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : (dy > 0 ? 'ArrowDown' : 'ArrowUp'));
    };
    board.onpointerup = board.onpointercancel = () => { from = null; };

    if (saved) rebuild(); else { spawn(); spawn(); }
    report();
    return { press, stop: () => clearTimeout(timer) };
}
