// Oyun tahtaları: Sudoku ve Mayın Tarlası'nın çizimi ve dokunuşları. Kayıt ve süre games.js dosyasındadır.
//
// Her tahta aynı biçimde kurulur: mountX(root, { spec, state, onChange(state, infoText), onEnd({ won, faults }) })
// ve { press(key), stop() } döndürür. state düz veridir, olduğu gibi saklanıp geri verilebilir.
import { PEERS, UNITS_OF, createSudoku, nextHint } from "./sudoku.js";
import { burst } from "./game-fx.js";
import { fx } from "./game-sound.js";
import { countsOf, deduce, layMines, neighborsOf, reveal } from "./mines.js";

const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const MINE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"/><circle cx="12" cy="12" r="5.5"/></svg>';

// Oyun bitince kutlama görünsün diye pencere biraz sonra açılır
const END_DELAY = 900;

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const animate = (el, frames, options) => { if (!calm.matches) el.animate?.(frames, options); };

// ---------- Sudoku ----------
export function mountSudoku(root, { spec, state: saved, hint: hintCtl, onChange, onEnd }) {
    const state = saved || (() => {
        const { given, solution } = createSudoku(spec.level, spec.seed);
        return { given: given.join(''), solution: solution.join(''), cells: given, notes: Array(81).fill(0), mistakes: 0, hints: 0, paidHint: null };
    })();
    const given = [...state.given].map(Number);
    const solution = [...state.solution].map(Number);
    const history = [];
    let selected = -1, noting = false, hint = null, notice = '', over = false, timer = null;

    root.innerHTML = `
        <div class="gm-sudoku" role="group" aria-label="Sudoku tahtası">${given.map((_, i) => `<button type="button" data-cell="${i}"></button>`).join('')}</div>
        <p class="gm-tip mzr-note" aria-live="polite"></p>
        <div class="gm-tools">
            <button type="button" data-key="undo">${icon('undo')}Geri al</button>
            <button type="button" data-key="erase">${icon('backspace')}Sil</button>
            <button type="button" data-key="note" aria-pressed="false">${icon('edit')}Not</button>
            <button type="button" data-key="hint" aria-label="${hintCtl?.aria || 'İpucu'}">${hintCtl ? hintCtl.label : `${icon('lightbulb')}İpucu`}</button>
        </div>
        <div class="gm-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button type="button" data-key="${d}"><b>${d}</b><small></small></button>`).join('')}</div>`;
    const cells = [...root.querySelectorAll('[data-cell]')];
    const tip = root.querySelector('.gm-tip');
    const right = (i) => state.cells[i] === solution[i];

    const paint = () => {
        const digit = selected >= 0 ? state.cells[selected] : 0;
        const near = new Set(selected >= 0 ? PEERS[selected] : []);
        const marked = new Set(hint?.cells || []);
        cells.forEach((el, i) => {
            const v = state.cells[i];
            el.className = [
                given[i] ? 'is-given' : '', v && !right(i) ? 'is-wrong' : '', i === selected ? 'is-selected' : '',
                marked.has(i) ? 'is-marked' : '', near.has(i) ? 'is-near' : '', digit && v === digit && i !== selected ? 'is-same' : ''
            ].filter(Boolean).join(' ');
            const html = v ? String(v) : state.notes[i] ? `<span class="gm-notes">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<i${digit === d ? ' class="is-same"' : ''}>${state.notes[i] & (1 << (d - 1)) ? d : ''}</i>`).join('')}</span>` : '';
            if (el._html !== html) { el.innerHTML = html; el._html = html; }
            el.setAttribute('aria-label', `${Math.floor(i / 9) + 1}. satır ${i % 9 + 1}. sütun, ${v ? `${v}${right(i) ? '' : ', yanlış'}` : 'boş'}`);
        });
        root.querySelectorAll('.gm-pad button').forEach((b, k) => {
            const left = 9 - state.cells.filter((v, i) => v === k + 1 && right(i)).length;
            b.disabled = left === 0;
            b.lastElementChild.textContent = left || '';
        });
        const noteBtn = root.querySelector('[data-key="note"]');
        noteBtn.setAttribute('aria-pressed', String(noting));
        noteBtn.classList.toggle('is-on', noting);
        root.querySelector('[data-key="undo"]').disabled = !history.length;
        tip.textContent = notice || (hint ? hint.text : noting ? 'Not açık: rakamlar kareye küçük aday olarak yazılır.' : '');
    };
    const report = () => onChange(state, `${state.mistakes} hata · ${state.hints} ipucu`);

    const write = (i, digit) => {
        history.push({ cells: [...state.cells], notes: [...state.notes] });
        state.cells[i] = digit;
        state.notes[i] = 0;
        state.paidHint = null;
        if (!digit) { fx('undo'); return; }
        if (!right(i)) { state.mistakes++; fx('error'); return; }
        PEERS[i].forEach(p => { state.notes[p] &= ~(1 << (digit - 1)); });
        // Tamamlanan satır, sütun ve kutu kısa bir dalgayla parlar
        const full = UNITS_OF[i].filter(u => u.every(right)).flat();
        (state.cells.every((_, k) => right(k)) ? cells.map((_, k) => k) : full).forEach(k => {
            const far = Math.abs(Math.floor(k / 9) - Math.floor(i / 9)) + Math.abs(k % 9 - i % 9);
            animate(cells[k], [{ backgroundColor: 'color-mix(in srgb, var(--green) 38%, var(--card))' }, {}], { duration: 700, delay: far * 35, easing: 'ease-out' });
        });
        fx(full.length ? 'line' : 'place');
    };

    const press = (key) => {
        if (over) return;
        const usedHint = hint;
        hint = null;
        notice = '';
        if (key === 'undo') {
            const back = history.pop();
            if (back) { state.cells = back.cells; state.notes = back.notes; state.paidHint = null; }
        } else if (key === 'note') {
            noting = !noting;
        } else if (key === 'hint') {
            const boardKey = state.cells.join('');
            const wrong = state.cells.findIndex((v, i) => v && !right(i));
            const cand = wrong >= 0
                ? { cell: wrong, cells: [], text: 'Seçili karedeki rakam yanlış. Önce onu sil.' }
                : nextHint(state.cells);
            if (!cand) return;
            const alreadyPaid = Boolean(usedHint) || state.paidHint === boardKey;
            if (!alreadyPaid) {
                if (hintCtl) {
                    const paid = hintCtl.charge();
                    if (!paid.ok) { notice = paid.message; paint(); return; }
                }
                state.hints++;
                state.paidHint = boardKey;
            }
            hint = cand;
            selected = cand.cell;
        } else if (/^Arrow/.test(key)) {
            const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 }[key];
            selected = selected < 0 ? 40 : (selected + step + 81) % 81;
        } else if (selected >= 0 && !given[selected] && !right(selected)) {
            const digit = Number(key) || 0;
            if (key === 'erase' || digit === state.cells[selected]) {
                if (state.cells[selected] || state.notes[selected]) write(selected, 0);
            } else if (noting) {
                history.push({ cells: [...state.cells], notes: [...state.notes] });
                state.cells[selected] = 0;
                state.notes[selected] ^= 1 << (digit - 1);
                fx('pencil');
            } else {
                write(selected, digit);
            }
        } else if (selected < 0) {
            paint();
            tip.textContent = 'Önce tahtadan bir kare seç.';
            return;
        }
        const won = state.cells.every((_, i) => right(i));
        if (won) {
            over = true;
            state.pendingEnd = { won: true, faults: state.mistakes + state.hints };
        }
        paint();
        report();
        if (won) {
            timer = setTimeout(() => onEnd({ won: true, faults: state.mistakes + state.hints }), END_DELAY);
        }
    };

    root.onclick = (e) => {
        const cell = e.target.closest('[data-cell]');
        const key = e.target.closest('[data-key]');
        if (key) press(key.dataset.key);
        else if (cell && !over) { selected = Number(cell.dataset.cell); hint = null; notice = ''; fx('select'); paint(); }
    };
    paint();
    report();
    return { press, stop: () => clearTimeout(timer) };
}

// ---------- Mayın Tarlası ----------
const HOLD_MS = 320;

export function mountMines(root, { spec, state: saved, hint: hintCtl, onChange, onEnd }) {
    const [w, h, total] = spec.size;
    const state = saved || { mines: null, open: [], flags: [], hit: [], hints: 0, paidHint: null };
    const near = neighborsOf(w, h);
    const open = new Set(state.open), flags = new Set(state.flags), hit = new Set(state.hit);
    let counts = state.mines && countsOf(w, h, state.mines);
    let mines = new Set(state.mines || []);
    let flagging = false, over = false, lost = false, timer = null, hinted = -1, message = '';

    root.innerHTML = `
        <div class="gm-mines" style="--w:${w};--h:${h}" role="group" aria-label="Mayın tarlası">${near.map((_, i) => `<button type="button" data-cell="${i}"></button>`).join('')}</div>
        <p class="gm-tip mzr-note" aria-live="polite"></p>
        <div class="gm-tools is-mines">
            <div class="mzr-seg"><button type="button" data-key="dig" class="is-on">Aç</button><button type="button" data-key="flag">Bayrak</button></div>
            <button type="button" data-key="hint" aria-label="${hintCtl?.aria || 'İpucu'}">${hintCtl ? hintCtl.label : `${icon('lightbulb')}İpucu`}</button>
        </div>`;
    const cells = [...root.querySelectorAll('[data-cell]')];
    const board = root.firstElementChild;
    const tip = root.querySelector('.gm-tip');

    const paint = () => {
        cells.forEach((el, i) => {
            const isOpen = open.has(i), boom = hit.has(i), flag = flags.has(i);
            const showMine = boom || (lost && mines.has(i) && !flag);
            const n = isOpen ? counts[i] : 0;
            el.className = [(i % w + Math.floor(i / w)) % 2 ? 'is-alt' : '', isOpen ? 'is-open' : '', n ? `n${n}` : '', flag ? 'is-flag' : '', boom ? 'is-hit' : '', showMine ? 'is-mine' : '', lost && flag && !mines.has(i) ? 'is-wrong' : '', i === hinted ? 'is-hinted' : ''].filter(Boolean).join(' ');
            const html = showMine ? MINE_SVG : flag ? icon('flag') : n ? String(n) : '';
            if (el._html !== html) { el.innerHTML = html; el._html = html; }
            el.setAttribute('aria-label', `${Math.floor(i / w) + 1}. satır ${i % w + 1}. sütun, ${isOpen ? n || 'boş' : showMine ? 'mayın' : flag ? 'bayraklı' : 'kapalı'}`);
        });
        root.querySelectorAll('.mzr-seg button').forEach(b => {
            const on = (b.dataset.key === 'flag') === flagging;
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-pressed', String(on));
        });
        tip.textContent = message || (mines.size ? 'Basılı tutunca bayrak koyar.' : 'İstediğin kareden başla, ilk dokunuş hep güvenli.');
    };
    const report = () => {
        Object.assign(state, { open: [...open], flags: [...flags], hit: [...hit] });
        const left = (mines.size || total) - flags.size - hit.size;
        onChange(state, `${left} mayın · ${hit.size ? 'yedek hak bitti' : '1 yedek hak'}`);
    };
    const finish = (won) => {
        over = true;
        lost = !won;
        if (won) mines.forEach(i => { if (!hit.has(i)) flags.add(i); });
        state.pendingEnd = { won, faults: hit.size + state.hints };
        timer = setTimeout(() => onEnd({ won, faults: hit.size + state.hints, ...(won ? {} : { title: 'Mayına bastın', text: 'İkinci mayın da patladı. Yeni tahtada mayınların yeri değişir, ilk dokunuşun yine güvenli olur.' }) }), won ? END_DELAY : END_DELAY + 500);
    };

    const dig = (i) => {
        if (over || flags.has(i) || hit.has(i)) return;
        if (!mines.size) {
            state.mines = layMines(spec.size, i);
            mines = new Set(state.mines);
            counts = countsOf(w, h, state.mines);
        }
        if (mines.has(i)) {
            hit.add(i);
            burst(cells[i], ['#FFD23F', '#F2541B', '#5B4632'], 22, 110);
            fx('boom');
            animate(board, [{ translate: '0' }, { translate: '-6px 2px' }, { translate: '5px -2px' }, { translate: '0' }], { duration: 260 });
            if (hit.size > 1) { message = 'İkinci mayın da patladı.'; finish(false); }
            else message = 'Mayına bastın! Yedek hakkın gitti, bir daha olursa oyun biter.';
            return;
        }
        const fresh = reveal(w, h, counts, open, i, flags);
        if (fresh.length) fx('reveal', fresh.length);
        fresh.forEach(k => {
            const far = Math.hypot(k % w - i % w, Math.floor(k / w) - Math.floor(i / w));
            animate(cells[k], [{ scale: 0.8, opacity: 0.4 }, { scale: 1, opacity: 1 }], { duration: 180, delay: far * 22, fill: 'backwards', easing: 'ease-out' });
        });
        if (open.size === w * h - mines.size) finish(true);
    };
    const toggleFlag = (i) => {
        if (over || open.has(i) || hit.has(i) || !mines.size) return;
        if (!flags.delete(i)) flags.add(i);
        fx('flag');
    };
    const act = (i, flag) => {
        if (over) return;
        hinted = -1;
        message = '';
        if (open.has(i)) {
            // Sayının bayrakları tamamsa kalan komşular birden açılır
            const marked = near[i].filter(n => flags.has(n) || hit.has(n)).length;
            if (counts[i] && marked === counts[i]) near[i].filter(n => !open.has(n)).forEach(dig);
        } else if (flag) {
            toggleFlag(i);
        } else {
            dig(i);
        }
        paint();
        report();
    };
    const minesBoardKey = () => `${[...open].sort((a, b) => a - b).join(',')}|${[...flags].sort((a, b) => a - b).join(',')}|${[...hit].sort((a, b) => a - b).join(',')}`;
    const press = (key) => {
        if (over) return;
        if (key === 'dig' || key === 'flag') { flagging = key === 'flag'; paint(); return; }
        if (key !== 'hint' || hinted >= 0) return;
        if (!mines.size) { message = 'İpucu için önce bir kare aç.'; paint(); return; }
        const boardKey = minesBoardKey();
        if (state.paidHint?.boardKey === boardKey) {
            hinted = state.paidHint.cell;
            message = state.paidHint.message;
            paint();
            return;
        }
        const wrong = [...flags].find(i => !mines.has(i));
        let target = -1, nextMsg = '';
        if (wrong !== undefined) {
            target = wrong;
            nextMsg = 'Parlayan karedeki bayrak yanlış, orada mayın yok.';
        } else {
            const { safe } = deduce(w, h, mines.size, counts, open, hit);
            target = safe[0] ?? near.findIndex((_, i) => !open.has(i) && !mines.has(i));
            nextMsg = 'Parlayan kare güvenli. Yanındaki sayılardan nedenini bulabilirsin.';
        }
        if (target < 0) return;
        if (hintCtl) {
            const paid = hintCtl.charge();
            if (!paid.ok) { message = paid.message; paint(); return; }
        }
        hinted = target;
        message = nextMsg;
        state.paidHint = { boardKey, cell: hinted, message };
        state.hints++;
        paint();
        report();
    };

    // Basılı tutma bayrak koyar; parmak kayarsa ya da tahta kaydırılırsa iptal olur
    let hold = null, held = false, from = null;
    const release = () => { clearTimeout(hold); hold = null; };
    board.onpointerdown = (e) => {
        const cell = e.target.closest('[data-cell]');
        held = false;
        release();
        if (!cell || e.button) return;
        from = [e.clientX, e.clientY];
        hold = setTimeout(() => { held = true; act(Number(cell.dataset.cell), true); }, HOLD_MS);
    };
    board.onpointermove = (e) => { if (hold && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10) release(); };
    board.onpointerup = board.onpointercancel = board.onpointerleave = release;
    board.oncontextmenu = (e) => {
        e.preventDefault();
        const cell = e.target.closest('[data-cell]');
        if (cell && e.pointerType === 'mouse') act(Number(cell.dataset.cell), true);
    };
    root.onclick = (e) => {
        const key = e.target.closest('[data-key]');
        const cell = e.target.closest('[data-cell]');
        if (key) press(key.dataset.key);
        else if (cell && !held) act(Number(cell.dataset.cell), flagging);
        held = false;
    };
    paint();
    report();
    return { press, stop: () => { clearTimeout(timer); release(); } };
}
