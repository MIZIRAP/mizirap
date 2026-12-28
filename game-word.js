// Kelime tahmini: gizli Türkçe kelimeyi altı denemede bulma. Kelimeler assets/words-tr.json dosyasındadır.
import { formatLocalDateYMD } from "./utils.js";
import { fx } from "./game-sound.js";

const ROWS = ['ertyuıopğü', 'asdfghjklşi', 'zcvbnmöç'];
const TRIES = 6;
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
let lists = null;

// Dosyada kelimeler aralıksız durur; uzunluk belli olduğundan bölmek yeter
const split = (text, n) => text.match(new RegExp(`.{${n}}`, 'gu')) || [];
export async function prepare() {
    if (lists) return;
    const res = await fetch('assets/words-tr.json');
    if (!res.ok) throw new Error(`Kelime listesi okunamadı (${res.status})`);
    const raw = await res.json();
    lists = Object.fromEntries([4, 5, 6].map(n => [n, { answers: split(raw.answers[n], n), words: new Set(split(raw.words[n], n)) }]));
}

const upper = (s) => s.toLocaleUpperCase('tr-TR');

// Her harf: 2 yerinde, 1 kelimede var, 0 yok. Tekrar eden harf ancak kelimedeki sayısı kadar işaretlenir
export function rate(guess, answer) {
    const g = [...guess], a = [...answer];
    const out = g.map((ch, i) => ch === a[i] ? 2 : 0);
    const rest = a.filter((ch, i) => ch !== g[i]);
    g.forEach((ch, i) => {
        if (out[i]) return;
        const k = rest.indexOf(ch);
        if (k >= 0) { out[i] = 1; rest.splice(k, 1); }
    });
    return out;
}

export function mount(root, { spec, state: saved, onChange, onEnd }) {
    const n = spec.length;
    const today = formatLocalDateYMD();
    const pick = () => {
        const { answers } = lists[n];
        if (!spec.daily) return answers[Math.floor(Math.random() * answers.length)];
        const [y, m, d] = today.split('-').map(Number);
        return answers[Math.floor(Date.UTC(y, m - 1, d) / 86400000) % answers.length];
    };
    const keep = saved && (spec.daily ? saved.day === today : !saved.done);
    const state = keep ? saved : { answer: pick(), guesses: [], day: today, done: false };
    let typed = '', timer = null, busy = false;

    root.innerHTML = `
        <div class="wd-board" style="--n:${n}" role="img">${Array.from({ length: TRIES }, () => `<div>${'<i></i>'.repeat(n)}</div>`).join('')}</div>
        <p class="gm-tip mzr-note mzr-center" aria-live="polite"></p>
        <div class="wd-keys">${ROWS.map((row, r) => `<div>${r === 2 ? '<button type="button" class="is-wide" data-key="Enter">Dene</button>' : ''}${[...row].map(ch => `<button type="button" data-key="${ch}">${upper(ch)}</button>`).join('')}${r === 2 ? `<button type="button" class="is-wide" data-key="erase" aria-label="Sil">${icon('backspace')}</button>` : ''}</div>`).join('')}</div>`;
    const rows = [...root.querySelectorAll('.wd-board > div')];
    const tip = root.querySelector('.gm-tip');
    const CLS = ['is-none', 'is-near', 'is-hit'];

    const paint = () => {
        const known = {};
        rows.forEach((row, r) => {
            const word = state.guesses[r] ?? (r === state.guesses.length ? typed : '');
            const marks = state.guesses[r] ? rate(word, state.answer) : null;
            [...row.children].forEach((el, i) => {
                const ch = [...word][i] || '';
                el.textContent = upper(ch);
                el.className = marks ? CLS[marks[i]] : ch ? 'is-typed' : '';
                if (marks) known[ch] = Math.max(known[ch] ?? 0, marks[i]);
            });
        });
        root.querySelectorAll('.wd-keys [data-key]').forEach(b => { const k = known[b.dataset.key]; if (k !== undefined) b.classList.add(CLS[k]); if (k === 2) b.classList.remove('is-near'); });
        root.firstElementChild.setAttribute('aria-label', state.guesses.map(g => `${g}: ${rate(g, state.answer).map(m => ['yok', 'var', 'yerinde'][m]).join(', ')}`).join('. ') || 'Henüz tahmin yok');
    };
    const report = () => onChange(state, `${Math.min(state.guesses.length + (state.done ? 0 : 1), TRIES)}. deneme / ${TRIES}`);

    const submit = () => {
        if (typed.length < n) { fx('no'); tip.textContent = `${n} harfli bir kelime yaz.`; return; }
        if (!lists[n].words.has(typed)) {
            fx('error');
            tip.textContent = `"${upper(typed)}" listede yok, başka bir kelime dene.`;
            rows[state.guesses.length].animate?.([{ translate: '0' }, { translate: '-6px' }, { translate: '5px' }, { translate: '0' }], { duration: 220 });
            return;
        }
        const row = rows[state.guesses.length];
        state.guesses.push(typed);
        typed = '';
        tip.textContent = '';
        const won = state.guesses.at(-1) === state.answer;
        const earnedStars = won ? (state.guesses.length <= 3 ? 3 : state.guesses.length <= 5 ? 2 : 1) : 0;
        state.done = won || state.guesses.length === TRIES;
        if (state.done) state.pendingEnd = { won, stars: earnedStars, record: state.guesses.length, keep: Boolean(spec.daily) };
        paint();
        report();
        [...row.children].forEach((el, i) => el.animate?.([{ rotate: 'x 90deg' }, { rotate: 'x 0deg' }], { duration: 260, delay: i * 110, fill: 'backwards' }));
        rate(state.guesses.at(-1), state.answer).forEach((m, i) => fx('mark', m, 60 + i * 110));
        if (!state.done) return;
        busy = true;
        timer = setTimeout(() => onEnd({
            won, record: state.guesses.length, keep: spec.daily, title: won ? 'Bildin' : 'Bu sefer olmadı',
            stars: earnedStars,
            text: `Kelime: ${upper(state.answer)}.${spec.daily ? ' Yarın yeni bir kelime var.' : ''}`
        }), n * 110 + 700);
    };
    const press = (raw) => {
        if (state.done || busy) return;
        if (raw === 'Enter') { submit(); return; }
        if (raw === 'erase') { if (typed) fx('undo'); typed = typed.slice(0, -1); tip.textContent = ''; paint(); return; }
        const ch = raw.toLocaleLowerCase('tr-TR');
        if (ch.length !== 1 || !ROWS.some(r => r.includes(ch)) || typed.length >= n) return;
        typed += ch;
        fx('key');
        tip.textContent = '';
        paint();
    };
    root.onclick = (e) => { const b = e.target.closest('[data-key]'); if (b) { b.blur(); press(b.dataset.key); } };
    paint();
    report();
    if (state.done) tip.textContent = `Bugünün kelimesi ${upper(state.answer)} idi. Yarın yenisi gelir.`;
    return { press, done: state.done, stop: () => clearTimeout(timer) };
}
