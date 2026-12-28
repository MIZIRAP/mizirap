// Nonogram: resmi sayılara bakarak doldurma. Çözüm motoru nonogram.js, resimler nonogram-pictures.js dosyasındadır.
import { cluesOf, colOf, nextCell, rowOf } from "./nonogram.js";
import { burst } from "./game-fx.js";
import { fx } from "./game-sound.js";
import { PICTURES } from "./nonogram-pictures.js";

const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const unpack = (hex, size) => [...hex].flatMap(h => [...parseInt(h, 16).toString(2).padStart(4, '0')].map(Number)).slice(0, size);

export function mount(root, { spec, state: saved, section, hint: hintCtl, onChange, onEnd }) {
    const n = spec.size;
    const state = saved || { section, cells: Array(n * n).fill(0), mistakes: 0, hints: 0, paidHint: null };
    const [title, hex] = PICTURES[spec.set][(state.section - 1) % PICTURES[spec.set].length];
    const picture = unpack(hex, n * n);
    const rows = Array.from({ length: n }, (_, r) => cluesOf(rowOf(n, r).map(i => picture[i])));
    const cols = Array.from({ length: n }, (_, c) => cluesOf(colOf(n, c).map(i => picture[i])));
    let mode = 1, over = false, timer = null, message = '', marked = -1, stroke = null;

    const wide = Math.max(...rows.map(c => c.length)), tall = Math.max(...cols.map(c => c.length));
    root.innerHTML = `
        <div class="ng" style="--n:${n};--wide:${Math.max(wide, 1)};--tall:${Math.max(tall, 1)}">
            <div class="ng-cols">${cols.map((c, i) => `<span data-col="${i}">${(c.length ? c : [0]).map(k => `<b>${k}</b>`).join('')}</span>`).join('')}</div>
            <div class="ng-rows">${rows.map((c, i) => `<span data-row="${i}">${(c.length ? c : [0]).map(k => `<b>${k}</b>`).join('')}</span>`).join('')}</div>
            <div class="ng-board" style="--n:${n}" role="grid" aria-label="Nonogram tahtası">${picture.map((_, i) => `<i data-cell="${i}"${(i % n) % 5 === 4 && i % n < n - 1 ? ' data-r' : ''}${Math.floor(i / n) % 5 === 4 && i < n * (n - 1) ? ' data-b' : ''}></i>`).join('')}</div>
        </div>
        <p class="gm-tip mzr-note" aria-live="polite"></p>
        <div class="gm-tools is-mines">
            <div class="mzr-seg"><button type="button" data-key="fill">Doldur</button><button type="button" data-key="cross">Çarpı</button></div>
            <button type="button" data-key="hint" aria-label="${hintCtl?.aria || 'İpucu'}">${hintCtl ? hintCtl.label : `${icon('lightbulb')}İpucu`}</button>
        </div>`;
    const board = root.querySelector('.ng-board');
    const cells = [...board.children];
    const isFull = (line) => line.every(i => picture[i] !== 1 || state.cells[i] === 1);

    const paint = () => {
        cells.forEach((el, i) => {
            const v = state.cells[i];
            const cls = `${v === 1 ? 'is-full' : v === 2 ? 'is-empty' : ''}${i === marked ? ' is-marked' : ''}`;
            if (el.className !== cls) el.className = cls;
        });
        for (let k = 0; k < n; k++) {
            root.querySelector(`[data-row="${k}"]`).classList.toggle('is-done', isFull(rowOf(n, k)));
            root.querySelector(`[data-col="${k}"]`).classList.toggle('is-done', isFull(colOf(n, k)));
        }
        root.querySelectorAll('.mzr-seg button').forEach(b => {
            const on = (b.dataset.key === 'fill') === (mode === 1);
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-pressed', String(on));
        });
        root.querySelector('.gm-tip').textContent = message || 'Sayılar yan yana kaç karenin dolu olduğunu söyler. Parmağını sürükleyebilirsin.';
    };
    const report = () => onChange(state, `${state.section}. resim · ${state.mistakes} hata`);

    const settle = (i) => {
        [rowOf(n, Math.floor(i / n)), colOf(n, i % n)].forEach(line => {
            if (isFull(line)) line.forEach(k => { if (!state.cells[k]) state.cells[k] = 2; });
        });
        if (picture.every((v, k) => v !== 1 || state.cells[k] === 1)) {
            over = true;
            stroke = null;
            state.pendingEnd = { won: true, faults: state.mistakes + state.hints, record: state.section };
            message = `Resim ortaya çıktı: ${title}.`;
            board.classList.add('is-solved');
            fx('free');
            burst(board, ['#7FE0FF', '#FFD23F', '#fff'], 26, 190);
            timer = setTimeout(() => onEnd({ won: true, faults: state.mistakes + state.hints, record: state.section, title, picture: board.outerHTML }), 1300);
        }
    };
    // Kare doğru değeriyle işaretlenir; yanlış denenirse hata sayılır ve sürükleme durur
    const mark = (i, value) => {
        if (over || state.cells[i]) return true;
        const right = picture[i] === 1 ? 1 : 2;
        state.cells[i] = right;
        marked = -1;
        message = '';
        const ok = right === value;
        if (!ok) {
            state.mistakes++;
            message = right === 1 ? 'O kare doluydu.' : 'O kare boş kalmalıydı.';
            fx('error');
            cells[i].animate?.([{ background: 'var(--red-fill)' }, {}], { duration: 650 });
        }
        const lines = [rowOf(n, Math.floor(i / n)), colOf(n, i % n)], newLine = ok && right === 1 && lines.some(isFull);
        settle(i);
        if (ok && !over) { if (newLine) fx('line'); else if (right === 1) fx('fill', stroke ? stroke.count = (stroke.count || 0) + 1 : 0); else fx('cross'); }
        paint();
        report();
        return ok;
    };

    const cellAt = (e) => {
        const r = board.getBoundingClientRect();
        const c = Math.floor((e.clientX - r.left) / r.width * n), y = Math.floor((e.clientY - r.top) / r.height * n);
        return c >= 0 && y >= 0 && c < n && y < n ? y * n + c : -1;
    };
    board.onpointerdown = (e) => {
        if (over || e.button) return;
        const i = cellAt(e);
        if (i < 0) return;
        try { board.setPointerCapture(e.pointerId); } catch {}
        stroke = { from: i, last: i };
        if (!mark(i, mode)) stroke = null;
    };
    board.onpointermove = (e) => {
        if (!stroke) return;
        let i = cellAt(e);
        if (i < 0 || i === stroke.last) return;
        // Çizgi başladığı satırda ya da sütunda kalır, parmak kayınca komşu satır bozulmaz
        if (stroke.axis === undefined) stroke.axis = Math.floor(i / n) === Math.floor(stroke.from / n) ? 'row' : 'col';
        i = stroke.axis === 'row' ? Math.floor(stroke.from / n) * n + i % n : Math.floor(i / n) * n + stroke.from % n;
        const step = stroke.axis === 'row' ? Math.sign(i - stroke.last) : Math.sign(i - stroke.last) * n;
        while (stroke && stroke.last !== i) {
            stroke.last += step;
            if (!mark(stroke.last, mode)) stroke = null;
        }
    };
    board.onpointerup = board.onpointercancel = () => { stroke = null; };

    root.onclick = (e) => {
        const key = e.target.closest('[data-key]')?.dataset.key;
        if (!key || over) return;
        if (key === 'hint') {
            if (marked >= 0) return;
            const boardKey = state.cells.join('');
            if (state.paidHint?.boardKey === boardKey) {
                marked = state.paidHint.cell;
                message = state.paidHint.message;
                paint();
                return;
            }
            const next = nextCell(n, rows, cols, state.cells);
            if (!next) return;
            if (hintCtl) {
                const paid = hintCtl.charge();
                if (!paid.ok) { message = paid.message; paint(); return; }
            }
            state.hints++;
            marked = next.cell;
            message = next.value === 1 ? 'Parlayan kare kesin dolu. Satırına ve sütununa bak.' : 'Parlayan kare kesin boş.';
            state.paidHint = { boardKey, cell: marked, message };
            report();
        } else {
            mode = key === 'fill' ? 1 : 2;
        }
        paint();
    };
    paint();
    report();
    return { stop: () => clearTimeout(timer) };
}
