// İngilizce: içerik okuyucu, aralıklı tekrar, cevap denetimi, soru üretimi ve bulmaca kurucu.
// Ekrana dokunmaz; içerik english/ klasöründedir.
//
// Ünite biçimi (english/a1.js … c2.js):
//   # Ünite adı
//   @words    kelime|Türkçe|*işaretli* örnek|emoji (isteğe bağlı)
//   @idioms   emoji|deyim|Türkçe|örnek
//   @grammar Başlık    düz satır paragraf, "- " madde, *…* İngilizce örnek
//   @ex       ? soru|doğru|yanlış…    ~ cümle ___|cevap/diğer cevap    > Türkçe|İngilizce    ! yanlış cümle|doğrusu
//   @read Başlık, paragraflar ve @q (? ya da "t ifade|T/F")
//   @write görev, "+ ipuçları", "= örnek yanıt"
// Sınav biçimi (yds.js, toefl.js, ielts.js):
//   # anahtar|Başlık|soru sayısı
//   @p metin   @a dinleme   @c eksik harfli metin {harfler}   @w dakika|kelime   @chart grafik   @r tekrar cümlesi   @s konuşma süresi
//   ? soru|doğru|yanlış… # açıklama    t doğru/yanlış/yok    y evet/hayır/yok    ~ boşluk    > cümle kurma

export const LEVELS = [
    { id: 'a1', name: 'Başlangıç', can: 'Kendini tanıtır, basit günlük konuşmaları anlarsın.' },
    { id: 'a2', name: 'Temel', can: 'Alışveriş, yolculuk ve geçmiş gibi konularda anlaşırsın.' },
    { id: 'b1', name: 'Orta', can: 'Yolculukta tek başına idare eder, deneyim ve planlarını anlatırsın.' },
    { id: 'b2', name: 'Orta üstü', can: 'Tartışmalara katılır, makale ve haberleri rahat okursun.' },
    { id: 'c1', name: 'İleri', can: 'Akademik ve mesleki dili akıcı kullanırsın.' },
    { id: 'c2', name: 'Ustalık', can: 'İnce anlam farklarını sezer, istediğin üslupla yazarsın.' }
];
export const UNITS = 12;
export const PASS = 80;

export const STEPS = [
    { id: 'w1', name: 'Kelimeler 1', icon: 'style', minutes: 8 },
    { id: 'w2', name: 'Kelimeler 2', icon: 'style', minutes: 8 },
    { id: 'gr', name: 'Gramer', icon: 'school', minutes: 12 },
    { id: 'pz', name: 'Resimli bulmaca', icon: 'extension', minutes: 8 },
    { id: 'sp', name: 'Kelime tamamlama', icon: 'spellcheck', minutes: 7 },
    { id: 'rd', name: 'Okuma', icon: 'menu_book', minutes: 10 },
    { id: 'ls', name: 'Dinleme', icon: 'headphones', minutes: 8 },
    { id: 'wr', name: 'Yazma', icon: 'edit_note', minutes: 15 },
    { id: 'ts', name: 'Ünite testi', icon: 'quiz', minutes: 10 }
];

// ---------- Okuyucular ----------
const cut = (s) => s.split('|').map(x => x.trim());
const strip = (s) => s.replace(/\*/g, '');

/** "I *told* him *off*." -> { text, blank, answer }; birden çok işaretli parça sırayla boş bırakılır. */
export function readMarks(example) {
    const marks = [...example.matchAll(/\*([^*]+)\*/g)].map(m => m[1]);
    return { text: strip(example), blank: example.replace(/\*[^*]+\*/g, '___'), marks };
}

function readWord(line) {
    const [w, t, ex, emoji = ''] = cut(line);
    return { w, t, ex: readMarks(ex || ''), emoji };
}

function splitNote(line) {
    const at = line.indexOf(' # ');
    return at < 0 ? [line, ''] : [line.slice(0, at), line.slice(at + 3).trim()];
}

/** Soru satırını tek biçime çevirir. Seçeneklerin ilki doğrudur, ekranda karıştırılır. */
function readQuestion(line) {
    const mark = line[0];
    const [body, note] = splitNote(line.slice(2));
    const [q, ...rest] = cut(body);
    if (mark === '?') return { k: 'choice', q, options: rest, right: rest[0], note, fixed: /^[IV]+$/.test(rest[0]) };
    if (mark === 't') return { k: 'choice', q, right: { T: 'Doğru', F: 'Yanlış', NG: 'Metinde yok' }[rest[0]], options: ['Doğru', 'Yanlış', 'Metinde yok'], fixed: true, tf: true, note };
    if (mark === 'y') return { k: 'choice', q, right: { T: 'Evet', F: 'Hayır', NG: 'Belirtilmemiş' }[rest[0]], options: ['Evet', 'Hayır', 'Belirtilmemiş'], fixed: true, tf: true, note };
    if (mark === '~') return { k: 'type', q, answers: rest[0].split('/').map(s => s.trim()), note };
    if (mark === '>') return { k: 'build', q, right: rest[0], note };
    if (mark === '!') return { k: 'fix', q, right: rest[0], note };
    return null;
}

export function parseLevel(raw, level) {
    const units = [];
    let unit, part, last;
    for (const line of raw.split('\n').map(s => s.trim())) {
        if (!line) continue;
        if (line.startsWith('# ')) {
            unit = { id: `${level}-${units.length + 1}`, level, n: units.length + 1, title: line.slice(2), words: [], idioms: [], grammar: [], ex: [], read: null, write: null };
            units.push(unit);
            part = '';
        } else if (line[0] === '@') {
            const [name, ...rest] = line.slice(1).split(' ');
            const title = rest.join(' ');
            part = name;
            if (name === 'grammar') unit.grammar.push({ title, lines: [] });
            if (name === 'read') unit.read = { title, paras: [], q: [] };
            if (name === 'write') unit.write = { prompt: title, hints: [], model: '' };
        } else if (part === 'words') unit.words.push(readWord(line));
        else if (part === 'idioms') {
            const [emoji, phrase, t, ex] = cut(line);
            unit.idioms.push({ emoji, phrase, t, ex });
        } else if (part === 'grammar') unit.grammar.at(-1).lines.push(line);
        else if (part === 'ex') unit.ex.push(readQuestion(line));
        else if (part === 'read') unit.read.paras.push(line);
        else if (part === 'q') {
            const q = readQuestion(line);
            if (q.tf) q.options = q.options.slice(0, 2);
            unit.read.q.push(q);
        } else if (part === 'write') {
            if (line.startsWith('+ ')) { unit.write.hints.push(...line.slice(2).split(' / ')); last = 'hint'; }
            else if (line.startsWith('= ')) { unit.write.model = line.slice(2); last = 'model'; }
            else if (last === 'model' && unit.write.model) unit.write.model += '\n' + line;
            else unit.write.prompt += '\n' + line;
        }
    }
    return units;
}

/** Kelime paketleri (YDS): ünite gibi { id, title, words }. */
export function parsePacks(raw, prefix) {
    return parseLevel(raw, prefix).map(({ id, n, title, words }) => ({ id, n, title, words }));
}

/** Bölümler: [{ key, title, count, groups: [{ kind, title, text[], chart, q[], … }] }] */
export function parseExam(raw) {
    const sections = [];
    let section, group, mode;
    const open = (g) => { group = { text: [], q: [], ...g }; section.groups.push(group); };
    for (const line of raw.split('\n').map(s => s.trim())) {
        if (!line) continue;
        if (line.startsWith('# ')) {
            const [key, title, count] = cut(line.slice(2));
            section = { key, title, count: Number(count), groups: [] };
            sections.push(section);
            group = null;
            continue;
        }
        const tag = line.match(/^@(\w+)\s*(.*)$/);
        if (tag) {
            const [, name, rest] = tag;
            if (name === 'chart') { group.chart = readChart(rest); continue; }
            mode = name;
            if (name === 'p' || name === 'a') open({ kind: name === 'p' ? 'text' : 'audio', title: rest });
            if (name === 'c') open({ kind: 'letters', title: rest });
            if (name === 'w') { const [minutes, words] = cut(rest).map(Number); open({ kind: 'write', minutes, words, model: '' }); }
            if (name === 'r') open({ kind: 'repeat' });
            if (name === 's') open({ kind: 'speak', seconds: Number(rest) });
            continue;
        }
        const isQuestion = /^[?~ty>] /.test(line) && !['w', 'r', 's', 'c'].includes(mode);
        if (isQuestion) {
            if (!group) open({ kind: 'plain' });
            group.q.push(readQuestion(line));
        } else if (mode === 'w' && line.startsWith('= ')) group.model = line.slice(2);
        else if (mode === 'w' && group.model) group.model += '\n' + line;
        else group.text.push(line);
    }
    return sections;
}

function readChart(rest) {
    const [kind, title, labels, series] = cut(rest);
    return { kind, title, labels: labels.split(','), series: series.split(';').map(s => { const [name, v] = s.split(':'); return { name, values: v.split(',').map(Number) }; }) };
}

/** Eksik harfli metin: [{ t: 'düz' } | { b: 'eksik harfler' }] */
export const letterParts = (text) => text.split(/(\{[^}]+\})/).filter(Boolean).map(s => s[0] === '{' ? { b: s.slice(1, -1) } : { t: s });

// ---------- Cevap denetimi ----------
const SHORT = [[/\b(can)not\b/g, "$1 not"], [/\bcan't\b/g, 'can not'], [/\bwon't\b/g, 'will not'], [/\bshan't\b/g, 'shall not'], [/n't\b/g, ' not'], [/\b(i)'m\b/g, '$1 am'],
    [/'re\b/g, ' are'], [/'ll\b/g, ' will'], [/'ve\b/g, ' have'], [/\blet's\b/g, 'let us']];
// 's ve 'd birden çok anlama gelir (is/has, had/would); iki yazımı da deneriz
const LOOSE = [[/\b(he|she|it|that|there|what|where|who|how|here)'s\b/g, ['$1 is', '$1 has']], [/\b(i|you|he|she|it|we|they|who|there)'d\b/g, ['$1 had', '$1 would']]];

function forms(text) {
    let base = text.toLowerCase().replace(/[’‘`´]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, ' ');
    for (const [re, to] of SHORT) base = base.replace(re, to);
    let out = [base];
    for (const [re, tos] of LOOSE) out = out.flatMap(s => { re.lastIndex = 0; return re.test(s) ? tos.map(to => s.replace(re, to)) : [s]; });
    return out.map(s => s.replace(/[^\p{L}\p{N}£$%' ]/gu, ' ').replace(/(^|\s)'+|'+(\s|$)/g, ' ').replace(/\s+/g, ' ').trim());
}

/** Cümle düzeltmede yanlışla doğrunun tek farkı noktalama olabilir; o zaman noktalama da aranır. */
export function fixedRight(given, wrong, right) {
    if (!sameAnswer(given, right)) return false;
    const marks = (s) => s.replace(/[^,;:.!?]/g, '').replace(/[.!?]$/, '');
    return !sameAnswer(wrong, right) || marks(given) === marks(right);
}

export function sameAnswer(given, expected) {
    const a = forms(given);
    return Boolean(a[0]) && forms(expected).some(e => a.includes(e));
}

const lev = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let k = 1; k <= b.length; k++) next[k] = Math.min(row[k] + 1, next[k - 1] + 1, row[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
        row = next;
    }
    return row[b.length];
};
/** Yanlış ama yalnızca bir harf hatası: "yazımına dikkat" demek için. */
export function nearly(given, expected) {
    const bare = (s) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
    const a = bare(given), b = bare(expected);
    return b.length > 4 && a.length > 3 && lev(a, b) <= 1;
}

/** Dinleme yazdırması: kelimelerin ne kadarı doğru sırada yakalandı (0–1). */
export function overlap(given, expected) {
    const a = forms(given)[0].split(' '), b = forms(expected)[0].split(' ');
    let row = new Array(b.length + 1).fill(0);
    for (const w of a) {
        const next = [0];
        for (let k = 1; k <= b.length; k++) next[k] = w === b[k - 1] ? row[k - 1] + 1 : Math.max(row[k], next[k - 1]);
        row = next;
    }
    return row[b.length] / b.length;
}

export function shuffle(list) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const k = Math.floor(Math.random() * (i + 1));
        [out[i], out[k]] = [out[k], out[i]];
    }
    return out;
}
const pick = (list, n) => shuffle(list).slice(0, n);
export const countWords = (s) => (s.trim().match(/\S+/g) || []).length;

// ---------- Aralıklı tekrar ----------
// Kutu 1..6: doğru bilinen kelime gittikçe seyrek sorulur, unutulan başa yaklaşır
export const INTERVALS = [0, 1, 3, 7, 16, 35, 90];
export const KNOWN_BOX = 4;
export const dayNumber = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);

export const unpack = (s) => new Map((s || '').split(';').filter(Boolean).map(x => { const [w, box, due] = x.split(':'); return [w, { box: Number(box), due: Number(due) }]; }));
export const pack = (map) => [...map].map(([w, r]) => `${w}:${r.box}:${r.due}`).join(';');

export function graded(rec, ok, today) {
    const box = ok ? Math.min((rec?.box || 0) + 1, INTERVALS.length - 1) : Math.max(1, (rec?.box || 1) - 2);
    return { box, due: today + INTERVALS[box] };
}

/** Vakti gelen kelimeler, en gecikmişten başlayarak: [{ unit, w, box, due }] */
export function dueWords(words, today) {
    const out = [];
    for (const [unit, packed] of Object.entries(words)) for (const [w, r] of unpack(packed)) if (r.due <= today) out.push({ unit, w, ...r });
    return out.sort((a, b) => a.due - b.due || a.box - b.box);
}

// ---------- Soru üretimi ----------
const sense = (t) => t.toLocaleLowerCase('tr').replace(/\([^)]*\)/g, '').split(/[,;]/).map(s => s.trim()).filter(Boolean);
export const sameSense = (a, b) => { const x = sense(a.t); return sense(b.t).some(s => x.includes(s)); };
const others = (word, pool, n) => {
    const out = [];
    for (const o of shuffle(pool)) if (out.length < n && o.w !== word.w && !sameSense(o, word) && !out.some(p => sameSense(p, o))) out.push(o);
    return out;
};
const key = (word) => ({ word: word.w, unit: word.unit });

export const askMeaning = (word, pool) => ({ k: 'choice', label: 'Türkçesi hangisi?', q: word.w, say: word.w, big: true, right: word.t, options: [word.t, ...others(word, pool, 3).map(o => o.t)], note: word.ex.text, ...key(word) });
export const askEnglish = (word, pool) => ({ k: 'choice', label: 'İngilizcesi hangisi?', q: word.t, emoji: word.emoji, big: true, right: word.w, options: [word.w, ...others(word, pool, 3).map(o => o.w)], note: word.ex.text, sayAfter: word.w, ...key(word) });
export const askHeard = (word, pool) => ({ k: 'choice', label: 'Dinle, anlamını seç', q: '', say: word.w, listen: true, right: word.t, options: [word.t, ...others(word, pool, 3).map(o => o.t)], note: `${word.w}: ${word.ex.text}`, ...key(word) });
export const askTyped = (word, pool) => ({
    k: 'type', label: 'İngilizcesini yaz', q: word.t, emoji: word.emoji, big: true, hint: wordHint(word.w), note: word.ex.text, sayAfter: word.w,
    answers: [word.w, ...pool.filter(o => o.w !== word.w && sense(o.t).join() === sense(word.t).join()).map(o => o.w)], ...key(word)
});
/** "take care of" -> "t___ c___ o_" */
export const wordHint = (w) => w.split(' ').map(p => p[0] + p.slice(1).replace(/[\p{L}]/gu, '_')).join('  ');

export const canCloze = (word) => word.ex.marks.length === 1 && word.ex.text.length < 110;
export const askCloze = (word, pool, typed) => {
    const base = { label: 'Cümleyi tamamla', q: word.ex.blank, sub: word.t, note: '', sayAfter: word.ex.text, ...key(word) };
    const right = word.ex.marks[0];
    if (typed) return { ...base, k: 'type', answers: [right], hint: wordHint(right) };
    return { ...base, k: 'choice', right, options: [right, ...others(word, pool.filter(canCloze), 3).map(o => matchCase(o.ex.marks[0], right))] };
};
const matchCase = (s, like) => (/^[A-Z]/.test(like) && like !== 'I' ? s[0].toUpperCase() : s[0].toLowerCase()) + s.slice(1);

const plain = (w) => /^[a-z]{4,12}$/i.test(w);
/** Kelime tamamlama: harflerin bir kısmı gizlenir, karışık harflerden tamamlanır. */
export function askLetters(word) {
    const w = word.w.toLowerCase();
    const count = Math.min(6, Math.max(2, Math.round(w.length * 0.5)));
    const holes = pick([...w].map((_, i) => i).slice(1), count).sort((a, b) => a - b);
    const extra = pick([...'aeioubcdlmnprst'].filter(c => !w.includes(c)), 2);
    return { k: 'letters', label: 'Eksik harfleri tamamla', q: word.t, emoji: word.emoji, right: w, holes, tiles: shuffle([...holes.map(i => w[i]), ...extra]), note: word.ex.text, sayAfter: w, ...key(word) };
}

export const askDictation = (word) => ({ k: 'dictation', label: 'Duyduğunu yaz', q: '', say: word.ex.text, listen: true, right: word.ex.text, sub: '' });
export const askHeardBuild = (word) => ({ k: 'build', label: 'Duyduğun cümleyi kur', q: '', say: word.ex.text, listen: true, right: word.ex.text });
export const askIdiom = (idiom, pool) => ({ k: 'choice', label: 'Resimdeki deyim hangisi?', q: '', emoji: idiom.emoji, huge: true, sub: idiom.t, right: idiom.phrase, options: [idiom.phrase, ...pick(pool.filter(o => o.phrase !== idiom.phrase), 3).map(o => o.phrase)], note: idiom.ex, sayAfter: idiom.phrase });
export const askPicture = (word, pool) => ({ k: 'choice', label: 'Resimdeki ne?', q: '', emoji: word.emoji, huge: true, right: word.w, options: [word.w, ...others(word, pool, 3).map(o => o.w)], note: `${word.w}: ${word.t}`, sayAfter: word.w, ...key(word) });

const EX_LABELS = { choice: 'Boşluğa uygun olanı seç', type: 'Boşluğu doldur', build: 'İngilizceye çevir', fix: 'Cümledeki yanlışı düzelt' };
export const labelled = (q) => ({ ...q, label: q.k === 'choice' && !q.q.includes('__') ? 'Doğru olanı seç' : EX_LABELS[q.k] });

/** Kelime dersi: beşerli tanıtım kartları, ardından tanıma, dinleme, eşleştirme ve yazma. */
export function wordLesson(unit, half) {
    const words = unit.words.slice(half * 15, half * 15 + 15);
    const out = [];
    for (let i = 0; i < words.length; i += 5) {
        const group = words.slice(i, i + 5);
        group.forEach(w => out.push({ k: 'card', word: w.w, unit: w.unit, card: w }));
        out.push({ k: 'match', label: 'Eşleştir', pairs: group.map(w => [w.w, w.t]) });
        out.push(...shuffle(group).map((w, n) => n % 2 ? askHeard(w, unit.words) : askMeaning(w, unit.words)));
    }
    out.push(...shuffle(words).map(w => askTyped(w, unit.words)));
    return out;
}

export const grammarLesson = (unit) => unit.ex.map(labelled);

export function spellingLesson(unit) {
    const letters = pick(unit.words.filter(w => plain(w.w)), 9).map(askLetters);
    const used = new Set(letters.map(q => q.word));
    const cloze = pick(unit.words.filter(w => canCloze(w) && !used.has(w.w)), 9);
    return [...letters, ...cloze.map((w, i) => askCloze(w, unit.words, i % 2 === 1))];
}

export function listeningLesson(unit) {
    const byEar = ['a1', 'a2'].includes(unit.level);
    const lines = pick(unit.words.filter(w => countWords(w.ex.text) >= 4 && countWords(w.ex.text) <= (byEar ? 8 : 12)), 8);
    const heard = pick(unit.words.filter(w => !lines.includes(w)), 6).map(w => askHeard(w, unit.words));
    return [...heard, ...lines.map((w, i) => byEar && i < 5 ? askHeardBuild(w) : askDictation(w))];
}

export function pictureLesson(unit) {
    if (unit.idioms.length) return shuffle(unit.idioms).map(i => askIdiom(i, unit.idioms));
    const seen = unit.words.filter(w => w.emoji);
    return pick(seen, 6).map(w => askPicture(w, seen));
}

/** Test soruları: kelime, boşluk, gramer ve dinleme karışık. */
export function testFrom(units, total) {
    const words = shuffle(units.flatMap(u => u.words));
    const n = (share) => Math.round(total * share);
    const cloze = words.filter(canCloze).slice(0, n(0.25));
    const rest = words.filter(w => !cloze.includes(w));
    const typed = rest.slice(0, n(0.2)), meaning = rest.slice(n(0.2), n(0.2) + n(0.15)), heard = rest.slice(n(0.35), n(0.35) + n(0.1));
    const pool = (w) => units.find(u => u.id === w.unit).words;
    const ex = pick(units.flatMap(u => u.ex), total - n(0.25) - n(0.2) - n(0.15) - n(0.1));
    return shuffle([
        ...cloze.map((w, i) => askCloze(w, pool(w), i % 2 === 1)), ...typed.map(w => askTyped(w, pool(w))),
        ...meaning.map(w => askMeaning(w, pool(w))), ...heard.map(w => askHeard(w, pool(w))), ...ex.map(labelled)
    ]);
}

// ---------- Düzey testi ----------
export const PLACE_SIZE = 12;
const PRODUCED = ['type', 'fix', 'build'];
/**
 * Bir düzeyin soruları. On ikinin en az yedisi yazarak yanıtlanır: şıklı soruda bilmeyen de tahminle geçer.
 * `used` önceki turda sorulanlardır, yinelenmez.
 */
export function placementRound(units, used = new Set()) {
    const words = shuffle(units.flatMap(u => u.words)).filter(w => !used.has(w.w));
    const pool = (w) => units.find(u => u.id === w.unit).words;
    const cloze = words.filter(canCloze).slice(0, 4), rest = words.filter(w => !cloze.includes(w));
    const ex = shuffle(units.flatMap(u => u.ex)).filter(q => !used.has(q.q));
    const written = ex.filter(q => PRODUCED.includes(q.k)).slice(0, 2), chosen = ex.filter(q => q.k === 'choice').slice(0, 2);
    [...cloze, ...rest.slice(0, 4)].forEach(w => used.add(w.w));
    [...written, ...chosen].forEach(q => used.add(q.q));
    return shuffle([
        ...cloze.map((w, i) => askCloze(w, pool(w), i < 2)), ...rest.slice(0, 3).map(w => askTyped(w, pool(w))), askMeaning(rest[3], pool(rest[3])),
        ...[...written, ...chosen].map(labelled)
    ]);
}
/** Yanıtlardan karar: 'pass', 'fail' ya da sınırdaysa 'more' (bir tur daha sorulur) */
export function placementVerdict(review) {
    const right = review.filter(r => r.ok).length, produced = review.filter(r => r.ok && PRODUCED.includes(r.q.k)).length;
    if (review.length > PLACE_SIZE) return right >= 18 && produced >= 9 ? 'pass' : 'fail';
    if (right >= 10 && produced >= 5) return 'pass';
    return right >= 7 ? 'more' : 'fail';
}

/** Tekrar oturumu: kutu yükseldikçe soru zorlaşır. */
export function reviewQuestion(word, pool, box) {
    if (box <= 1) return Math.random() < 0.5 ? askMeaning(word, pool) : askEnglish(word, pool);
    if (box === 2) return canCloze(word) ? askCloze(word, pool, false) : askHeard(word, pool);
    if (box === 3 || !canCloze(word)) return askTyped(word, pool);
    return askCloze(word, pool, true);
}

// ---------- Bulmaca ----------
/** Kelimeleri kesiştirerek yerleştirir: { w, h, cells: Map("x,y" -> harf), words: [{ word, x, y, down, n }] } */
export function buildCrossword(list, { size = 10, target = 8, tries = 60 } = {}) {
    // En çok kelimeyi alan, eşitse en alçak yerleşim: telefonda hücreler büyük kalsın
    const rank = (g) => g.words.length * 100 - Math.max(g.y1 - g.y0, 5) * 10 - (g.x1 - g.x0);
    let best = null;
    for (let t = 0; t < tries; t++) {
        const grid = placeAll(shuffle(list), size, target);
        if (!best || rank(grid) > rank(best)) best = grid;
    }
    return number(best);
}

function placeAll(list, size, target) {
    const cells = new Map(), words = [];
    const at = (x, y) => cells.get(`${x},${y}`);
    const box = { x0: 0, x1: 0, y0: 0, y1: 0 };
    const grow = (x, y, len, down) => ({ x0: Math.min(box.x0, x), x1: Math.max(box.x1, down ? x : x + len - 1), y0: Math.min(box.y0, y), y1: Math.max(box.y1, down ? y + len - 1 : y) });
    const put = (word, x, y, down) => {
        const s = word.w.toLowerCase();
        Object.assign(box, grow(x, y, s.length, down));
        [...s].forEach((c, i) => cells.set(down ? `${x},${y + i}` : `${x + i},${y}`, c));
        words.push({ word, x, y, down });
    };
    const fits = (s, x, y, down) => {
        const b = grow(x, y, s.length, down);
        if (b.x1 - b.x0 >= size || b.y1 - b.y0 >= size) return false;
        const cell = (i) => down ? [x, y + i] : [x + i, y];
        if (at(...cell(-1)) || at(...cell(s.length))) return false;
        for (let i = 0; i < s.length; i++) {
            const [cx, cy] = cell(i), c = at(cx, cy);
            if (c ? c !== s[i] : down ? at(cx - 1, cy) || at(cx + 1, cy) : at(cx, cy - 1) || at(cx, cy + 1)) return false;
        }
        return true;
    };
    for (const word of list) {
        if (words.length >= target) break;
        const s = word.w.toLowerCase();
        if (!words.length) { put(word, 0, 0, false); continue; }
        const spots = [];
        for (const [pos, c] of cells) {
            const [x, y] = pos.split(',').map(Number);
            for (let i = 0; i < s.length; i++) if (s[i] === c) for (const down of [true, false]) {
                const sx = down ? x : x - i, sy = down ? y - i : y;
                if (fits(s, sx, sy, down)) spots.push([sx, sy, down]);
            }
        }
        if (spots.length) put(word, ...spots[Math.floor(Math.random() * spots.length)]);
    }
    return { cells, words, ...box };
}

function number({ cells, words, x0, x1, y0, y1 }) {
    const moved = new Map([...cells].map(([p, c]) => { const [x, y] = p.split(',').map(Number); return [`${x - x0},${y - y0}`, c]; }));
    const placed = words.map(p => ({ ...p, x: p.x - x0, y: p.y - y0 })).sort((a, b) => a.y - b.y || a.x - b.x);
    const starts = new Map();
    for (const p of placed) { const k = `${p.x},${p.y}`; if (!starts.has(k)) starts.set(k, starts.size + 1); p.n = starts.get(k); }
    return { w: x1 - x0 + 1, h: y1 - y0 + 1, cells: moved, words: placed };
}

// Kalıplardan ("foregone conclusion") en uzun sözcük bulmacaya girer, kalanı ipucunda durur
function puzzleEntry(word) {
    const parts = word.w.split(' ');
    const main = parts.filter(p => /^[a-z]{3,9}$/i.test(p)).sort((a, b) => b.length - a.length)[0];
    return main && { w: main, t: word.t, emoji: word.emoji, frame: parts.length > 1 ? parts.map(p => p === main ? '___' : p).join(' ') : '' };
}

export const crosswordWords = (unit) => {
    const seen = new Set();
    const ok = unit.words.map(puzzleEntry).filter(e => e && !seen.has(e.w) && seen.add(e.w));
    return [...ok.filter(w => w.emoji), ...shuffle(ok.filter(w => !w.emoji)).slice(0, Math.max(4, 14 - ok.filter(w => w.emoji).length))];
};

// ---------- İlerleme ----------
/** Tekrar listesinin özeti: öğrenilen, kalıcı, bugün sorulacak ve en zayıf kelimeler */
export function wordStats(words, today = dayNumber()) {
    const all = Object.entries(words).flatMap(([unit, packed]) => [...unpack(packed)].map(([w, r]) => ({ unit, w, ...r })));
    return { learning: all.length, known: all.filter(r => r.box >= KNOWN_BOX).length, due: all.filter(r => r.due <= today).length, weak: all.filter(r => r.box === 1).map(r => r.w) };
}
export const unitDone = (steps, id) => (steps[id]?.ts || 0) >= PASS;
export const levelUnits = (level) => Array.from({ length: UNITS }, (_, i) => `${level}-${i + 1}`);
export const levelDone = (steps, level) => (steps[`${level}-final`]?.ts || 0) >= PASS;

/** Seçili düzeyden başlayarak yapılacak sıradaki adım: { level, unit, step } ya da { level, final: true } */
export function nextStep(steps, level) {
    for (const { id } of LEVELS.slice(LEVELS.findIndex(l => l.id === level))) {
        if (levelDone(steps, id)) continue;
        for (const unit of levelUnits(id)) {
            if (unitDone(steps, unit)) continue;
            const done = steps[unit] || {};
            return { level: id, unit, step: STEPS.find(s => !(s.id in done)) || STEPS.at(-1) };
        }
        return { level: id, final: true };
    }
    return null;
}

export function streak(days, today = new Date()) {
    const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    if (!days[ymd(d)]) d.setDate(d.getDate() - 1);
    let n = 0;
    while (days[ymd(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
}

export const ydsLevel = (score) => score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : score >= 50 ? 'E' : '';

// Ham puandan yaklaşık IELTS bandı (40 soruluk Academic Reading çizelgesine oranlanır)
const BANDS = [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [6, 3.5]];
export const ieltsBand = (right, total) => (BANDS.find(([min]) => right / total * 40 >= min) || [0, 3])[1];

/** Yazma görevinin hedef kelime sayısı görev metninden okunur, yoksa düzeye göredir. */
export function wordGoal(prompt, level) {
    const m = prompt.match(/(\d+)(?:\s*[–-]\s*\d+)? kelime( civarı)?/);
    if (m) return m[2] ? Math.round(m[1] * 0.9) : Number(m[1]);
    // Örnek yanıtların hepsi bu alt sınırı tutar
    return { a1: 35, a2: 55, b1: 75, b2: 125, c1: 165, c2: 170 }[level];
}

/** Metindeki kelimenin sözlükteki karşılığı: önce kendisi, sonra eki atılmış hâlleri. */
export function lookup(dictionary, token) {
    const w = token.toLowerCase().replace(/’/g, "'").replace(/^can't$/, 'can').replace(/^won't$/, 'will').replace(/n't$|'(s|m|re|ll|ve|d)$/, '');
    const tries = [w];
    for (const [re, to] of [[/ies$/, 'y'], [/es$/, ''], [/s$/, ''], [/ied$/, 'y'], [/ed$/, ''], [/ed$/, 'e'], [/d$/, ''], [/ing$/, ''], [/ing$/, 'e'], [/ly$/, ''], [/er$/, ''], [/est$/, ''], [/er$/, 'e'], [/est$/, 'e']]) if (re.test(w)) tries.push(w.replace(re, to));
    for (const t of [...tries]) if (/([bdgklmnprt])\1$/.test(t)) tries.push(t.slice(0, -1));
    const hit = tries.find(t => t.length > 1 && dictionary.has(t)) || (dictionary.has(w) ? w : null);
    return hit ? dictionary.get(hit) : null;
}
/** small: english/sozluk.js. Ünite kelimeleri önceliklidir. */
export function buildDictionary(units, small = '') {
    const out = new Map();
    for (const word of units.flatMap(u => u.words)) {
        for (const form of [word.w, ...word.ex.marks]) if (!form.includes(' ') && !out.has(form.toLowerCase())) out.set(form.toLowerCase(), word);
    }
    // Türkçesinde de noktalı virgül olabilir ("to=-e, -a; -mek"); "kelime=" ile başlamayan parça öncekinin devamıdır
    let last = null;
    for (const part of small.trim().split(';')) {
        const m = part.match(/^([a-z']+)=(.+)$/);
        if (m) { last = out.has(m[1]) ? null : { w: m[1], t: m[2] }; if (last) out.set(m[1], last); }
        else if (last) last.t += ';' + part;
    }
    return out;
}
