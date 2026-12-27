// İngilizce soru oynatıcısı. Ders: anında geri bildirim, yanlışlar sona eklenip yeniden sorulur.
// Test: her soru bir kez. Sınav: süreli, sorular arasında gezilir, sonuç en sonda.
import { fixedRight, letterParts, nearly, overlap, sameAnswer, shuffle } from "./english-core.js";
import { canSpeak, hush, say } from "./english-speech.js";
import { escapeHtml as esc } from "./utils.js";
import { showConfirm } from "./sheet.js";

export const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
export const clock = (s) => `${s >= 3600 ? Math.floor(s / 3600) + ':' : ''}${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const speakButton = (label = 'Dinle', attr = 'data-say') => `<button type="button" class="en-say" ${attr}${canSpeak() ? '' : ' style="display:none"'}>${icon('volume_up')}<span>${label}</span></button>`;
const gap = '<span class="en-gap" aria-label="boşluk"></span>';
const promptHtml = (q) => esc(q).replace(/_{3,}|-{4}/g, gap).replace(/ \/ (?=[A-Z][a-z]+: )/g, '<br>');

// ---------- Soru türleri ----------
// Her tür { ready(), read(), mark(ok) } verir. read(): { ok, given }; given ekranda gösterilir ve sınavda geri yüklenir.
const KINDS = {
    choice(q, el, { change, submit, prev }) {
        q.order ||= q.tf ? q.options : q.fixed ? ['I', 'II', 'III', 'IV', 'V'] : shuffle(q.options);
        let picked = prev ?? null;
        el.innerHTML = `<div class="rd-options en-options">${q.order.map((o, i) => `<button type="button" data-i="${i}">${esc(o)}</button>`).join('')}</div>`;
        const buttons = [...el.querySelectorAll('button')];
        const paint = () => buttons.forEach((b, i) => { b.classList.toggle('is-on', q.order[i] === picked); b.setAttribute('aria-pressed', q.order[i] === picked); });
        paint();
        el.onclick = (e) => {
            const b = e.target.closest('[data-i]');
            if (!b || b.disabled) return;
            picked = q.order[b.dataset.i];
            paint();
            if (submit) submit(); else change();
        };
        return {
            auto: true,
            ready: () => picked !== null,
            read: () => ({ ok: picked === q.right, given: picked }),
            mark: () => buttons.forEach((b, i) => { b.disabled = true; if (q.order[i] === q.right) b.classList.add('is-right'); else if (q.order[i] === picked) b.classList.add('is-wrong'); })
        };
    },

    type(q, el, { change, submit, prev, test }) {
        el.innerHTML = `${q.hint ? `<p class="en-hint">${esc(test ? firstLetter(q.hint) : q.hint)}</p>` : ''}<input class="mzr-input" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Cevabın" placeholder="Cevabını yaz" value="${esc(prev || '')}">`;
        const input = el.querySelector('input');
        input.oninput = change;
        input.onkeydown = (e) => { if (e.key === 'Enter' && input.value.trim()) { e.preventDefault(); submit?.(); } };
        return {
            focus: input,
            ready: () => Boolean(input.value.trim()),
            read: () => ({ ok: q.answers.some(a => sameAnswer(input.value, a)), given: input.value.trim(), near: q.answers.some(a => nearly(input.value, a)) }),
            mark: (ok) => { input.disabled = true; input.classList.add(ok ? 'is-right' : 'is-wrong'); }
        };
    },

    fix(q, el, ctx) {
        el.innerHTML = `<textarea class="mzr-input en-area" rows="3" lang="en" autocapitalize="sentences" autocorrect="off" spellcheck="false" aria-label="Cümlenin doğrusu">${esc(ctx.prev || q.q)}</textarea>`;
        const input = el.querySelector('textarea');
        input.oninput = ctx.change;
        return {
            ready: () => input.value.trim() && input.value.trim() !== q.q,
            read: () => ({ ok: fixedRight(input.value, q.q, q.right), given: input.value.trim(), near: nearly(input.value, q.right) }),
            mark: (ok) => { input.disabled = true; input.classList.add(ok ? 'is-right' : 'is-wrong'); }
        };
    },

    dictation(q, el, ctx) {
        el.innerHTML = '<textarea class="mzr-input en-area" rows="3" lang="en" autocapitalize="sentences" autocorrect="off" spellcheck="false" aria-label="Duyduğun cümle" placeholder="Duyduğun cümleyi yaz"></textarea>';
        const input = el.querySelector('textarea');
        input.oninput = ctx.change;
        return {
            focus: input,
            ready: () => Boolean(input.value.trim()),
            // Tek kelimelik kayma yanlış sayılmaz; doğru metin yine gösterilir
            read: () => { const share = overlap(input.value, q.right); return { ok: share >= 0.85, given: input.value.trim(), near: share >= 0.6 }; },
            mark: (ok) => { input.disabled = true; input.classList.add(ok ? 'is-right' : 'is-wrong'); }
        };
    },

    build(q, el, { change, prev }) {
        q.tiles ||= shuffle(q.right.replace(/[.?!]$/, '').split(' ')).map((w, i) => ({ w: /^(I|I'm|I've|I'd|I'll)$/.test(w) || !q.right.startsWith(w) ? w : w[0].toLowerCase() + w.slice(1), i }));
        let line = prev ? prev.split(' ').reduce((acc, w) => { const t = q.tiles.find(x => x.w === w && !acc.includes(x)); return t ? [...acc, t] : acc; }, []) : [];
        let locked = false;
        const tile = (t) => `<button type="button" class="en-tile" data-i="${t.i}">${esc(t.w)}</button>`;
        el.innerHTML = '<div class="en-line" aria-label="Kurduğun cümle"></div><div class="en-tiles"></div>';
        const [top, bottom] = el.children;
        const paint = () => {
            top.innerHTML = line.map(tile).join('') || '<span class="mzr-note">Kelimelere sırayla dokun</span>';
            bottom.innerHTML = q.tiles.map(t => line.includes(t) ? `<span class="en-tile is-used" aria-hidden="true">${esc(t.w)}</span>` : tile(t)).join('');
        };
        paint();
        el.onclick = (e) => {
            const b = e.target.closest('[data-i]');
            if (!b || locked) return;
            const t = q.tiles.find(x => x.i === Number(b.dataset.i));
            line = line.includes(t) ? line.filter(x => x !== t) : [...line, t];
            paint();
            change();
        };
        return {
            ready: () => line.length === q.tiles.length,
            read: () => { const given = line.map(t => t.w).join(' '); return { ok: sameAnswer(given, q.right), given }; },
            mark: (ok) => { locked = true; top.classList.add(ok ? 'is-right' : 'is-wrong'); }
        };
    },

    letters(q, el, { change, submit }) {
        const filled = new Map();
        let locked = false;
        el.innerHTML = `<div class="en-word">${[...q.right].map((c, i) => q.holes.includes(i) ? `<button type="button" class="en-slot" data-slot="${i}" aria-label="${i + 1}. harf, boş"></button>` : `<i>${esc(c)}</i>`).join('')}</div>
            <div class="en-tiles is-letters">${q.tiles.map((c, i) => `<button type="button" class="en-tile" data-i="${i}">${c}</button>`).join('')}</div>`;
        const paint = () => {
            el.querySelectorAll('[data-slot]').forEach(s => { s.textContent = q.tiles[filled.get(Number(s.dataset.slot))] ?? ''; });
            el.querySelectorAll('[data-i]').forEach(b => { const used = [...filled.values()].includes(Number(b.dataset.i)); b.disabled = used || locked; b.classList.toggle('is-used', used); });
        };
        el.onclick = (e) => {
            if (locked) return;
            const slot = e.target.closest('[data-slot]'), b = e.target.closest('[data-i]');
            if (slot) filled.delete(Number(slot.dataset.slot));
            else if (b) { const free = q.holes.find(h => !filled.has(h)); if (free !== undefined) filled.set(free, Number(b.dataset.i)); }
            else return;
            paint();
            if (filled.size === q.holes.length) submit(); else change();
        };
        return {
            auto: true,
            ready: () => filled.size === q.holes.length,
            read: () => { const given = [...q.right].map((c, i) => q.holes.includes(i) ? q.tiles[filled.get(i)] : c).join(''); return { ok: given === q.right, given }; },
            mark: (ok) => { locked = true; paint(); el.querySelector('.en-word').classList.add(ok ? 'is-right' : 'is-wrong'); }
        };
    },

    // Eksik harfli paragraf (TOEFL): her boşluk bir puan
    blanks(q, el, { change, prev }) {
        let n = 0;
        el.innerHTML = `<p class="en-text en-blanks">${q.parts.map(p => p.b ? `<input lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="${p.b.length}" style="width:${p.b.length * 0.72 + 0.7}em" aria-label="${++n}. boşluk, ${p.b.length} harf" value="${esc(prev?.[n - 1] || '')}">` : esc(p.t)).join('')}</p>`;
        const inputs = [...el.querySelectorAll('input')], want = q.parts.filter(p => p.b).map(p => p.b);
        el.oninput = (e) => {
            const i = inputs.indexOf(e.target);
            if (e.target.value.length >= want[i].length) inputs[i + 1]?.focus();
            change();
        };
        return {
            ready: () => inputs.some(i => i.value.trim()),
            read: () => { const given = inputs.map(i => i.value.trim()); const hits = given.filter((g, i) => g.toLowerCase() === want[i].toLowerCase()).length; return { ok: hits === want.length, hits, of: want.length, given }; },
            mark: () => inputs.forEach((x, i) => { const ok = x.value.trim().toLowerCase() === want[i].toLowerCase(); x.classList.add(ok ? 'is-right' : 'is-wrong'); if (!ok) { x.value = want[i]; } x.disabled = true; })
        };
    },

    match(q, el, { submit }) {
        const left = q.pairs.map(p => p[0]), right = shuffle(q.pairs.map(p => p[1]));
        let picked = null, misses = 0, done = 0;
        const col = (list, side) => `<div>${list.map((s, i) => `<button type="button" data-side="${side}" data-i="${i}">${esc(s)}</button>`).join('')}</div>`;
        el.innerHTML = `<div class="en-match">${col(left, 'l')}${col(right, 'r')}</div>`;
        el.onclick = (e) => {
            const b = e.target.closest('[data-side]');
            if (!b || b.disabled) return;
            if (!picked || picked.dataset.side === b.dataset.side) { picked?.classList.remove('is-on'); picked = b; b.classList.add('is-on'); if (b.dataset.side === 'l') say(b.textContent); return; }
            const l = picked.dataset.side === 'l' ? picked : b, r = l === b ? picked : b;
            const ok = q.pairs.some(p => p[0] === l.textContent && p[1] === r.textContent);
            picked.classList.remove('is-on');
            picked = null;
            if (!ok) { misses++; [l, r].forEach(x => { x.classList.remove('is-shake'); void x.offsetWidth; x.classList.add('is-shake'); }); return; }
            [l, r].forEach(x => { x.disabled = true; x.classList.add('is-right'); });
            if (++done === q.pairs.length) submit();
        };
        return { auto: true, unscored: true, ready: () => done === q.pairs.length, read: () => ({ ok: true, misses }), mark() {} };
    },

    card(q, el) {
        const { w, t, ex, emoji } = q.card;
        el.innerHTML = `<section class="mzr-card en-card">
            ${emoji ? `<span class="en-emoji" aria-hidden="true">${emoji}</span>` : ''}
            <h2 lang="en">${esc(w)}</h2><p>${esc(t)}</p>
            ${speakButton('Dinle')}
            <blockquote lang="en">${esc(ex.blank).split('___').map((s, i) => s + (ex.marks[i] ? `<b>${esc(ex.marks[i])}</b>` : '')).join('')}</blockquote>
            ${speakButton('Örneği dinle', 'data-example')}
        </section>`;
        el.querySelector('[data-say]').onclick = () => say(w);
        el.querySelector('[data-example]').onclick = () => say(ex.text);
        return { unscored: true, ready: () => true, read: () => ({ ok: true }), mark() {} };
    }
};

// Testte yalnızca ilk harf verilir: "büyük" için big de large da doğrudur, hangisinin sorulduğu belli olsun
const firstLetter = (hint) => `${hint[0]}…`;
const rightText = (q) => q.k === 'type' ? q.answers[0] : q.right;
const weight = (q) => q.k === 'blanks' ? q.parts.filter(p => p.b).length : 1;

// ---------- Metin ve ses ----------
function groupHtml(g, heard) {
    if (!g) return '';
    if (g.kind === 'audio') return `<section class="mzr-card en-audio">${g.title ? `<strong>${esc(g.title)}</strong>` : ''}${speakButton('Dinle')}${heard || !canSpeak() ? `<div class="en-text">${g.text.map(p => `<p>${esc(p)}</p>`).join('')}</div>` : ''}</section>`;
    return `<section class="en-passage" tabindex="0" aria-label="${esc(g.title || 'Metin')}"><h3>${esc(g.title)}</h3>${g.text.map(p => `<p>${promptHtml(p).replace(/\((\d+)\)<span/g, '<b>($1)</b><span')}</p>`).join('')}</section>`;
}

function promptBlock(q) {
    const big = q.big ? ' is-big' : q.q?.length > 130 ? ' is-long' : '';
    const auto = q.say && q.listen;
    return `${q.label ? `<p class="mzr-note en-label">${esc(q.label)}</p>` : ''}
        ${q.emoji ? `<div class="en-emoji${q.huge ? ' is-huge' : ''}" role="img" aria-label="Resim ipucu">${q.emoji}</div>` : ''}
        ${q.q && q.k !== 'fix' ? `<h2 class="en-q${big}">${promptHtml(q.q)}</h2>` : ''}
        ${q.k === 'fix' ? `<h2 class="en-q" lang="en">${esc(q.q)}</h2>` : ''}
        ${q.sub ? `<p class="mzr-text en-sub">${esc(q.sub)}</p>` : ''}
        ${q.say ? `<div class="en-says">${speakButton(auto ? 'Yeniden dinle' : 'Dinle')}${auto ? speakButton('Yavaş', 'data-slow') : ''}</div>` : ''}
        ${auto && !canSpeak() ? `<p class="mzr-text en-sub">Bu cihazda İngilizce ses yok, metni: ${esc(q.say)}</p>` : ''}`;
}

/**
 * Soruları oynatır. mode: 'lesson' | 'test'.
 * onAnswer(q, ok): kelime tekrarına işlemek için; onDone({ right, total, percent, review }).
 * Dönen işlev oynatmayı durdurur.
 */
export function play({ root, bar, questions, mode = 'lesson', onAnswer, onDone }) {
    const queue = questions.map(q => ({ q, first: true }));
    const scored = questions.filter(q => !['card', 'match'].includes(q.k));
    const review = [];
    let i = 0, right = 0, stopped = false, combo = 0;
    const total = scored.reduce((n, q) => n + weight(q), 0);

    const show = () => {
        if (stopped) return;
        hush();
        if (i >= queue.length) { onDone({ right, total, percent: total ? Math.round(right / total * 100) : 100, review }); return; }
        const { q, first } = queue[i];
        bar.style.scale = `${i / queue.length} 1`;
        let answered = false;
        root.innerHTML = `${groupHtml(q.group)}<div class="en-prompt">${promptBlock(q)}</div><div class="en-answer"></div><div class="en-feedback" role="status"></div><div class="en-foot"></div>`;
        const [answer, feedback, foot] = ['.en-answer', '.en-feedback', '.en-foot'].map(s => root.querySelector(s));
        const main = (label, fn, off = false) => { foot.innerHTML = `<button type="button" class="mzr-btn mzr-primary" ${off ? 'disabled' : ''}>${label}</button>`; foot.firstChild.onclick = fn; };

        const submit = () => {
            if (answered || !ui.ready()) return;
            answered = true;
            const res = ui.read();
            if (ui.unscored) { next(); return; }
            settle(res);
        };
        const settle = (res) => {
            ui.mark(res.ok);
            hush();
            if (first) {
                const gained = res.hits ?? (res.ok ? 1 : 0);
                right += gained;
                combo = res.ok ? combo + 1 : 0;
                review.push({ q, ok: res.ok, given: res.given });
                onAnswer?.(q, res.ok);
            }
            // Yanlış soru dersin sonunda bir kez daha gelir
            const again = !res.ok && mode === 'lesson';
            if (again) queue.push({ q: { ...q, order: null, tiles: q.k === 'build' ? null : q.tiles }, first: false });
            const praise = combo >= 5 && combo % 5 === 0 ? `Üst üste ${combo} doğru` : 'Doğru';
            const showRight = !res.ok && q.k !== 'choice' && q.k !== 'blanks' || (res.ok && ['dictation', 'fix', 'build'].includes(q.k));
            feedback.innerHTML = `<div class="en-result ${res.ok ? 'is-right' : 'is-wrong'}">${icon(res.ok ? 'check_circle' : 'cancel')}<div>
                <strong>${res.hits !== undefined ? `${res.of} boşluktan ${res.hits} doğru` : res.ok ? praise : res.near ? 'Çok yaklaştın, yazımına bak' : 'Doğru değil'}</strong>
                ${showRight ? `<p lang="en">${esc(rightText(q))}</p>` : ''}
                ${q.note ? `<p>${esc(q.note)}</p>` : ''}
                ${q.group?.kind === 'audio' ? '<button type="button" class="mzr-link" data-script>Konuşma metnini göster</button>' : ''}
                ${again && !['choice', 'letters'].includes(q.k) ? '<button type="button" class="mzr-link" data-mine>Benim cevabım da doğru</button>' : ''}
            </div></div>`;
            feedback.querySelector('[data-script]')?.addEventListener('click', (e) => { e.target.outerHTML = q.group.text.map(p => `<p lang="en">${esc(p)}</p>`).join(''); });
            feedback.querySelector('[data-mine]')?.addEventListener('click', () => {
                queue.pop();
                if (first) { right += 1; review.at(-1).ok = true; onAnswer?.(q, true, true); }
                next();
            });
            if (q.sayAfter) say(q.sayAfter);
            main(i === queue.length - 1 ? 'Bitir' : 'Devam', next);
            foot.firstChild.focus({ preventScroll: true });
            feedback.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        };
        const ui = KINDS[q.k](q, answer, { submit, test: mode === 'test', change: () => { if (!ui.auto && !answered) foot.firstChild.disabled = !ui.ready(); } });
        if (q.k === 'card') main('Devam', submit);
        else if (!ui.auto) main('Kontrol et', submit, !ui.ready());
        else if (q.k !== 'match') foot.innerHTML = '';
        if (['type', 'dictation', 'fix', 'build'].includes(q.k) || (mode === 'test' && q.k === 'choice')) {
            foot.insertAdjacentHTML('beforeend', '<button type="button" class="mzr-link" data-skip>Bilmiyorum</button>');
            foot.lastChild.onclick = () => { if (!answered) { answered = true; settle({ ok: false, given: '' }); } };
        }
        root.querySelectorAll('.en-prompt [data-say], .en-audio [data-say]').forEach(b => { b.onclick = () => say(q.group?.kind === 'audio' && b.closest('.en-audio') ? q.group.text.join('\n') : q.say); });
        root.querySelector('[data-slow]')?.addEventListener('click', () => say(q.say, 0.6));
        // Aynı metnin sonraki sorusunda metin kaldığı yerde dursun, dinleme baştan başlamasın
        const passage = root.querySelector('.en-passage');
        if (passage) { passage.scrollTop = q.group.at || 0; passage.onscroll = () => { q.group.at = passage.scrollTop; }; }
        document.getElementById('app-container').scrollTop = 0;
        if (q.k === 'card') say(q.card.w);
        else if (q.say && q.listen) say(q.say);
        else if (q.group?.kind === 'audio' && queue[i - 1]?.q.group !== q.group) say(q.group.text.join('\n'));
        function next() { i++; show(); }
    };
    show();
    return () => { stopped = true; hush(); };
}

// ---------- Süreli sınav ----------
/** draft: { answers, until, at } yarım kalan sınavı sürdürür; onDraft her değişiklikte aynı biçimde çağrılır. */
export function playExam({ root, bar, questions, seconds, draft, onDraft, onDone }) {
    const answers = questions.map((_, n) => draft?.answers[n] ?? undefined);
    const results = new Array(questions.length).fill(undefined);
    const until = draft?.until || Date.now() + seconds * 1000;
    const total = questions.reduce((n, q) => n + weight(q), 0);
    let i = draft?.at || 0, ui = null, stopped = false;
    // Kayıttan gelen cevaplar, sorunun kendi denetiminden geçirilerek sonuca çevrilir
    answers.forEach((given, n) => { if (given !== undefined) results[n] = KINDS[questions[n].k](questions[n], document.createElement('div'), { change() {}, prev: given, test: true }).read(); });
    root.innerHTML = `<div class="en-timer"><button type="button" class="mzr-chip" data-map>${icon('grid_view')}<span></span></button><strong role="timer"></strong></div>
        <div class="en-map hidden"></div><div class="en-slot-q"></div>
        <div class="en-foot is-pair"><button type="button" class="mzr-btn mzr-secondary" data-prev>Önceki</button><button type="button" class="mzr-btn mzr-primary" data-next>Sonraki</button></div>`;
    const body = root.querySelector('.en-slot-q'), map = root.querySelector('.en-map'), label = root.querySelector('.en-timer strong');

    const keep = () => {
        if (!ui) return;
        if (ui.ready()) { results[i] = ui.read(); answers[i] = results[i].given; } else { results[i] = answers[i] = undefined; }
        bar.style.scale = `${results.filter(Boolean).length / questions.length} 1`;
        onDraft({ answers: answers.map(a => a ?? null), until, at: i });
    };
    const show = () => {
        hush();
        const q = questions[i];
        root.querySelector('[data-map] span:last-child').textContent = `${i + 1} / ${questions.length}`;
        body.innerHTML = `${q.section ? `<p class="mzr-note en-label">${esc(q.section)}</p>` : ''}${groupHtml(q.group)}<div class="en-prompt">${promptBlock({ ...q, label: '' })}</div><div class="en-answer"></div>`;
        ui = KINDS[q.k](q, body.querySelector('.en-answer'), { change: keep, prev: answers[i], test: true });
        body.querySelector('.en-audio [data-say]')?.addEventListener('click', () => say(q.group.text.join('\n')));
        const passage = body.querySelector('.en-passage');
        if (passage) { passage.scrollTop = q.group.at || 0; passage.onscroll = () => { q.group.at = passage.scrollTop; }; }
        root.querySelector('[data-prev]').disabled = i === 0;
        root.querySelector('[data-next]').textContent = i === questions.length - 1 ? 'Sınavı bitir' : 'Sonraki';
        map.classList.add('hidden');
        document.getElementById('app-container').scrollTop = 0;
    };
    const end = () => {
        if (stopped) return;
        keep();
        stop();
        const review = questions.map((q, n) => ({ q, ok: Boolean(results[n]?.ok), given: answers[n], blank: !results[n], hits: results[n]?.hits }));
        const right = results.reduce((n, r) => n + (r ? r.hits ?? (r.ok ? 1 : 0) : 0), 0);
        onDone({ right, total, percent: Math.round(right / total * 100), review, seconds: Math.min(seconds, Math.round(seconds - (until - Date.now()) / 1000)) });
    };
    const ask = async () => {
        keep();
        const empty = results.filter(r => !r).length;
        if (await showConfirm(empty ? `${empty} soru boş. Yine de bitirilsin mi?` : 'Cevapların değerlendirilecek.', { title: 'Sınavı bitir', ok: 'Bitir', danger: false })) end();
    };
    const move = (n) => { keep(); i = n; show(); keep(); };
    root.querySelector('[data-prev]').onclick = () => move(i - 1);
    root.querySelector('[data-next]').onclick = () => i === questions.length - 1 ? ask() : move(i + 1);
    root.querySelector('[data-map]').onclick = () => {
        keep();
        map.innerHTML = `<div>${questions.map((_, n) => `<button type="button" data-n="${n}" class="${results[n] ? 'is-done' : ''} ${n === i ? 'is-now' : ''}" aria-label="${n + 1}. soru, ${results[n] ? 'yanıtlandı' : 'boş'}">${n + 1}</button>`).join('')}</div><button type="button" class="mzr-btn mzr-secondary" data-end>Sınavı bitir</button>`;
        map.classList.toggle('hidden');
    };
    map.onclick = (e) => { const n = e.target.closest('[data-n]')?.dataset.n; if (n !== undefined) move(Number(n)); else if (e.target.closest('[data-end]')) ask(); };
    const tick = () => {
        const left = Math.max(0, (until - Date.now()) / 1000);
        label.textContent = clock(Math.ceil(left));
        label.classList.toggle('is-low', left < 300 && seconds > 900);
        if (left <= 0) end();
    };
    const timer = setInterval(tick, 500);
    const stop = () => { stopped = true; clearInterval(timer); hush(); };
    show();
    tick();
    return stop;
}

/** Sınav bölümünü soru listesine çevirir. */
export function examQuestions(section) {
    return section.groups.flatMap(g => {
        if (g.kind === 'letters') return [{ k: 'blanks', label: 'Eksik harfleri tamamla', q: g.title, parts: letterParts(g.text.join(' ')), section: section.title }];
        const group = g.kind === 'plain' ? null : { kind: g.kind, title: g.title, text: g.text };
        return g.q.map(q => ({ ...q, group, label: '', section: section.title }));
    });
}

/** Sonuç ekranındaki yanlışlar listesi. */
export function reviewHtml(review) {
    const missed = review.filter(r => !r.ok && r.q.k !== 'match');
    if (!missed.length) return '';
    const answer = (r) => r.q.k === 'blanks' ? r.q.parts.map(p => p.b ? `<b>${esc(p.b)}</b>` : esc(p.t)).join('') : esc(rightText(r.q));
    return `<h2 class="rd-h">Yanlışların</h2><div class="mzr-group">${missed.map(r => `<details class="en-miss"><summary><span>${promptHtml(r.q.group?.kind === 'audio' && r.q.group.text.length === 1 && r.q.q.startsWith('En uygun') ? r.q.group.text[0] : r.q.q || r.q.sub || r.q.right || '')}</span>${icon('expand_more')}</summary>
        <p class="is-right" lang="en">${answer(r)}</p>
        ${r.given && typeof r.given === 'string' ? `<p class="is-wrong">Senin cevabın: ${esc(r.given)}</p>` : r.blank ? '<p>Boş bırakmıştın.</p>' : ''}
        ${r.q.note ? `<p>${esc(r.q.note)}</p>` : ''}
        ${r.q.group ? `<div class="en-miss-text">${r.q.group.text.map(p => `<p lang="en">${esc(p)}</p>`).join('')}</div>` : ''}</details>`).join('')}</div>`;
}
