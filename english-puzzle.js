// İngilizce resimli bulmaca: ünite kelimelerinden her seferinde yeni bir çengel bulmaca kurar.
import { buildCrossword, crosswordWords } from "./english-core.js";
import { say } from "./english-speech.js";
import { icon } from "./english-play.js";
import { escapeHtml as esc } from "./utils.js";

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export function playCrossword({ root, bar, unit, onDone }) {
    const puzzle = buildCrossword(crosswordWords(unit));
    const typed = new Map(), given = new Set(), solved = new Set();
    let current = puzzle.words[0], cursor = 0;

    const cellsOf = (p) => [...p.word.w].map((_, i) => p.down ? `${p.x},${p.y + i}` : `${p.x + i},${p.y}`);
    const numbers = new Map(puzzle.words.map(p => [`${p.x},${p.y}`, p.n]));
    root.innerHTML = `
        <div class="en-cw" lang="en" style="--w:${puzzle.w};--h:${puzzle.h}">${Array.from({ length: puzzle.w * puzzle.h }, (_, k) => {
            const pos = `${k % puzzle.w},${Math.floor(k / puzzle.w)}`;
            return puzzle.cells.has(pos) ? `<button type="button" data-pos="${pos}"><sup>${numbers.get(pos) || ''}</sup><b></b></button>` : '<i></i>';
        }).join('')}</div>
        <div class="en-clue" role="status"></div>
        <div class="wd-keys en-keys" lang="en">${ROWS.map((r, n) => `<div>${[...r].map(c => `<button type="button" data-key="${c}">${c}</button>`).join('')}${n === 2 ? `<button type="button" class="is-wide" data-key="back" aria-label="Sil">${icon('backspace')}</button>` : ''}</div>`).join('')}</div>`;
    const clue = root.querySelector('.en-clue');
    let shownMeaning = null;

    const paint = () => {
        const active = cellsOf(current);
        root.querySelectorAll('[data-pos]').forEach(b => {
            const pos = b.dataset.pos;
            const mine = puzzle.words.filter(p => cellsOf(p).includes(pos));
            b.lastChild.textContent = typed.get(pos) || '';
            b.classList.toggle('is-word', active.includes(pos));
            b.classList.toggle('is-cursor', active[cursor] === pos);
            b.classList.toggle('is-right', mine.some(p => solved.has(p)));
            b.setAttribute('aria-label', `${mine.map(p => p.n).join(' ve ')}. kelime, ${typed.get(pos) || 'boş'}`);
        });
        const { word, n, down } = current;
        const open = !word.emoji || shownMeaning === current || solved.has(current);
        clue.innerHTML = `${word.emoji ? `<span class="en-emoji" role="img" aria-label="Resim ipucu">${word.emoji}</span>` : ''}
            <div><small>${n}. ${down ? 'yukarıdan aşağı' : 'soldan sağa'}, ${word.w.length} harf</small><strong>${open ? esc(word.t) : 'Resimdeki ne?'}</strong>${word.frame ? `<span lang="en">${esc(word.frame)}</span>` : ''}</div>
            <button type="button" class="mzr-chip" data-help>${icon('lightbulb')}İpucu</button>`;
        clue.querySelector('[data-help]').onclick = help;
        bar.style.scale = `${solved.size / puzzle.words.length} 1`;
    };

    const select = (p, at) => { current = p; const cells = cellsOf(p); cursor = at ?? Math.max(0, cells.findIndex(c => !typed.has(c))); paint(); };
    // Dolan kelimeler denetlenir; kesişme başka bir kelimeyi de bitirmiş olabilir
    const check = () => {
        let fresh = null;
        for (const p of puzzle.words) if (!solved.has(p) && cellsOf(p).every((c, i) => typed.get(c) === p.word.w[i].toLowerCase())) { solved.add(p); fresh = p; }
        if (!fresh) {
            if (cellsOf(current).every(c => typed.has(c)) && !solved.has(current)) { const el = root.querySelector('.en-cw'); el.classList.remove('is-shake'); void el.offsetWidth; el.classList.add('is-shake'); }
            return;
        }
        say(fresh.word.w);
        if (solved.size === puzzle.words.length) { paint(); setTimeout(() => onDone({ right: puzzle.cells.size - given.size, total: puzzle.cells.size, percent: Math.round((1 - given.size / puzzle.cells.size) * 100), review: [] }), 900); return; }
        if (solved.has(current)) select(puzzle.words.find(p => !solved.has(p)));
    };
    const locked = (pos) => puzzle.words.some(p => solved.has(p) && cellsOf(p).includes(pos));
    const put = (c) => {
        const cells = cellsOf(current);
        if (!locked(cells[cursor])) typed.set(cells[cursor], c);
        const next = cells.findIndex((p, i) => i > cursor && !locked(p));
        if (next > 0) cursor = next;
        paint();
        check();
    };
    const back = () => {
        const cells = cellsOf(current);
        if (!typed.has(cells[cursor]) || locked(cells[cursor])) { const prev = cells.findLastIndex((p, i) => i < cursor && !locked(p)); if (prev >= 0) cursor = prev; }
        if (!locked(cells[cursor])) typed.delete(cells[cursor]);
        paint();
    };
    // Önce Türkçesi, sonra birer harf
    function help() {
        if (current.word.emoji && shownMeaning !== current) { shownMeaning = current; paint(); return; }
        const cells = cellsOf(current);
        const at = cells.findIndex((c, i) => typed.get(c) !== current.word.w[i].toLowerCase());
        if (at < 0) return;
        given.add(cells[at]);
        cursor = at;
        put(current.word.w[at].toLowerCase());
    }
    const key = (k) => { if (k === 'back' || k === 'Backspace') back(); else if (/^[a-zı]$/i.test(k)) put(k === 'ı' || k === 'I' ? 'i' : k.toLowerCase()); };

    root.querySelector('.en-keys').onclick = (e) => { const k = e.target.closest('[data-key]')?.dataset.key; if (k) key(k); };
    root.querySelector('.en-cw').onclick = (e) => {
        const pos = e.target.closest('[data-pos]')?.dataset.pos;
        if (!pos) return;
        const mine = puzzle.words.filter(p => cellsOf(p).includes(pos));
        const p = mine.includes(current) && cellsOf(current)[cursor] === pos ? mine.find(x => x !== current) || current : mine.includes(current) ? current : mine[0];
        select(p, cellsOf(p).indexOf(pos));
    };
    const onKey = (e) => { if (root.offsetParent && !e.ctrlKey && !e.metaKey && !e.target.closest?.('input, textarea') && (e.key.length === 1 || e.key === 'Backspace')) key(e.key); };
    document.addEventListener('keydown', onKey);
    select(current);
    return () => document.removeEventListener('keydown', onKey);
}
