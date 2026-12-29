// Okuyucu: Kitap Takibi'ndeki PDF ve EPUB dosyalarını okur. Dosya cihazda durur (reader-files.js);
// kalınan yer (pos) ve altı çizilenler (marks) kitabın Firestore kaydındadır, öbür cihazlarda da görünür.
// Yer ve çizgiler boşluklar sayılmadan harf sırasıyla tutulur: yazı boyutu ya da görünüm değişince kaymaz.
import "./screens/reader.js";
import { db } from "./firebase-config.js";
import { arrayRemove, arrayUnion, doc, getDoc, serverTimestamp, updateDoc, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { bookSummary, escapeHtml } from "./utils.js";
import { getDailySummaryRef } from "./dashboard.js";
import { closeSheet, openSheet, showConfirm } from "./sheet.js";
import { open, readFile } from "./reader-files.js";
import { finishMark, logPages } from "./read-log.js";
import { addWord, askMeaning, findWord } from "./reader-words.js";
import { canSpeak, hush, say } from "./english-speech.js";

const SIZES = [15, 17, 19, 21, 24, 28];
const ZOOMS = [1, 1.25, 1.5, 2, 2.5, 3, 4];
const TONES = { app: 'Uygulama', light: 'Açık', sepia: 'Sepya', dark: 'Koyu' };
const MAX_MARKS = 300, MAX_QUOTE = 400;
const SETTLE_MS = 5000, JUMP_MS = 30_000;     // sayfa ne kadar açık kalınca okunmuş sayılır; atlayarak gelindiyse daha uzun
const MAX_CANVAS = 12_000_000;                // iPhone büyük tuvali boş çizer

let currentUid = null;
let bound = false;
let run = null;         // { book, file, sec, at, english, ... } açık kitap
let picked = null;      // seçilen yazı: { sec, start, end, text }
let editing = null;     // penceresi açık çizgi

const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const bookRef = (id) => doc(db, 'users', currentUid, 'books', id);
const marksOf = () => run?.book.marks || [];

// ---------- Görünüm ayarı (yalnızca bu cihazda) ----------
const prefsKey = () => `miz_reader_prefs_${currentUid}`;
let prefs = null;
function loadPrefs() {
    prefs = { size: 2, zoom: 0, tone: 'app', page: true, words: true };
    try { Object.assign(prefs, JSON.parse(localStorage.getItem(prefsKey())) || {}); } catch {}
    prefs.size = clamp(prefs.size | 0, 0, SIZES.length - 1);
    prefs.zoom = clamp(prefs.zoom | 0, 0, ZOOMS.length - 1);
    if (!TONES[prefs.tone]) prefs.tone = 'app';
}
function setPref(change) {
    Object.assign(prefs, change);
    try { localStorage.setItem(prefsKey(), JSON.stringify(prefs)); } catch {}
}
const isPage = () => run?.file.kind === 'pdf' && prefs.page;

// ---------- Açma ve kapama ----------
/** Kitap ekranı çağırır. jump: { sec, start } altı çizili bir yere gitmek için */
export function openBook(book, jump = null) {
    run = { book, jump, id: Symbol(book.id) };
    history.pushState({ view: 'view-reader', book: book.id }, '', '?view=view-reader');
    return window.showView('view-reader');
}

const message = (text) => { $('reader-body').className = 'rb-wait'; $('reader-body').innerHTML = `<p class="mzr-text">${escapeHtml(text)}</p>`; };

async function start() {
    const mine = run;
    loadPrefs();
    $('reader').dataset.tone = prefs.tone;
    $('reader').classList.add('is-loading');
    $('reader-title').textContent = mine.book.title || 'Kitap';
    $('reader-body').className = 'rb-wait';
    $('reader-body').innerHTML = '<div class="mzr-spinner"></div>';
    try {
        const saved = await readFile(currentUid, mine.book.id);
        if (run !== mine) return;
        if (!saved) return message('Bu kitabın dosyası bu cihazda yok. Kitap ekranından aynı dosyayı seçersen kaldığın yerden devam edersin.');
        const file = await open(saved.buffer, saved.kind);
        if (run !== mine) return file.close();
        const sum = file.sizes.reduce((a, b) => a + b, 0);
        let before = 0;
        Object.assign(mine, { file, sum, before: file.sizes.map(s => { const b = before; before += s; return b; }) });
        mine.total = Number(mine.book.totalPages) || file.count;
        mine.read = Number(mine.book.readPages) || 0;
        mine.english = file.lang ? file.lang === 'en' : null;
        const pos = mine.book.pos || {};
        mine.sec = clamp(mine.jump?.sec ?? (pos.sec | 0), 0, file.count - 1);
        mine.jumped = Boolean(mine.jump);
        mine.at = mine.jump ? 0 : clamp(Number(pos.at) || 0, 0, 1);
        $('reader').classList.remove('is-loading');
        await draw(mine.jump ? { start: mine.jump.start } : { at: mine.at });
    } catch (err) {
        if (run !== mine) return;
        console.error('Kitap açılamadı:', err);
        message(err instanceof TypeError ? 'Okuyucu yüklenemedi. İlk kullanımda internet gerekir; bağlantını kontrol edip yeniden dene.' : err.message);
    }
}

function stop() {
    if (!run) return;
    savePlace();
    clearTimeout(run.settle);
    clearTimeout(run.saving);
    run.render?.cancel();
    run.file?.close();
    run = null;
    hush();
    hidePick();
    $('reader-body').innerHTML = '';
}

function leave() {
    if (history.state?.view === 'view-reader') history.back();
    else window.showView('view-books');
}

// ---------- Çizim ----------
let drawing = 0;
/** where: { at } bölümdeki oran, { start } harf sırası, { id } bağlantı hedefi, { end: true } bölümün sonu */
async function draw(where = { at: 0 }) {
    const mine = run, turn = ++drawing, body = $('reader-body'), box = $('reader-scroll');
    hidePick();
    const live = () => run === mine && turn === drawing;
    if (isPage()) {
        await drawPage(live);
        if (!live()) return;
    } else {
        const part = await mine.file.section(mine.sec);
        if (!live()) return;
        body.className = 'rb-text';
        body.style.width = '';
        body.lang = mine.file.lang || '';
        body.style.fontSize = `${SIZES[prefs.size]}px`;
        body.replaceChildren(part);
        if (!body.textContent.trim() && !body.querySelector('img')) body.innerHTML = `<p class="mzr-text">${mine.file.kind === 'pdf' ? 'Bu sayfada yazı yok. Taranmış bir sayfa olabilir; Görünüm\'den Sayfa seçeneğine geç.' : 'Bu bölüm boş.'}</p>`;
    }
    if (mine.english === null) guessLanguage(body.textContent);
    mine.length = lengthOf(body);
    marksOf().filter(m => m.sec === mine.sec).forEach(m => paintMark(body, m));
    // Resimler inince yer kaymasın
    await Promise.race([Promise.all([...body.querySelectorAll('img')].map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 1500))]);
    if (!live()) return;
    if (where.end) box.scrollTop = box.scrollHeight;
    else if (where.start !== undefined) scrollToChar(where.start);
    else if (where.id) { const t = [...body.querySelectorAll('[data-id]')].find(e => e.dataset.id === where.id); box.scrollTop = t ? topOf(t) - 12 : 0; }
    else if (isPage()) box.scrollTop = (where.at || 0) * Math.max(0, box.scrollHeight - box.clientHeight);
    else if (where.at) scrollToChar(where.at * mine.length);
    else box.scrollTop = 0;
    box.scrollLeft = 0;
    track();
}

async function drawPage(live) {
    const { file, sec } = run, body = $('reader-body'), box = $('reader-scroll');
    const page = await file.pdf.getPage(sec + 1);
    if (!live()) return;
    run.render?.cancel();
    const base = page.getViewport({ scale: 1 }), scale = (box.clientWidth / base.width) * ZOOMS[prefs.zoom];
    const view = page.getViewport({ scale });
    const ratio = Math.min(Math.max(1, Math.min(3, devicePixelRatio || 1)), Math.sqrt(MAX_CANVAS / (view.width * view.height)));
    const canvas = document.createElement('canvas'), layer = document.createElement('div');
    canvas.width = Math.floor(view.width * ratio);
    canvas.height = Math.floor(view.height * ratio);
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${sec + 1}. sayfa`);
    layer.className = 'rb-layer';
    layer.style.setProperty('--scale-factor', scale);
    const task = run.render = page.render({ canvasContext: canvas.getContext('2d'), viewport: view, transform: ratio === 1 ? null : [ratio, 0, 0, ratio, 0, 0] });
    try { await task.promise; } catch (err) { if (err?.name === 'RenderingCancelledException') return; throw err; }
    if (!live()) return;
    body.className = 'rb-page';
    body.style.cssText = `width:${view.width}px;height:${view.height}px`;
    body.replaceChildren(canvas, layer);
    await new file.lib.TextLayer({ textContentSource: await page.getTextContent(), container: layer, viewport: view }).render();
}

function guessLanguage(text) {
    const words = text.toLowerCase().match(/\p{L}+/gu) || [];
    if (words.length < 40) return;
    run.english = words.filter(w => /^(the|and|of|to|in|is|was|that|he|she|it|for|with|you|his|her)$/.test(w)).length / words.length > 0.12;
}

// ---------- Harf sırası ----------
const solid = (s) => s.replace(/\s+/g, '').length;
const texts = (root) => { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), out = []; while (w.nextNode()) out.push(w.currentNode); return out; };
const lengthOf = (root) => texts(root).reduce((n, t) => n + solid(t.data), 0);
/** Metin düğümündeki n. dolu harfin yeri */
function indexOf(data, n) {
    for (let i = 0; i < data.length; i++) if (/\S/.test(data[i]) && n-- === 0) return i;
    return data.length;
}
function offsetsOf(root, range) {
    const lead = document.createRange();
    lead.selectNodeContents(root);
    lead.setEnd(range.startContainer, range.startOffset);
    const start = solid(lead.toString());
    return { start, end: start + solid(range.toString()) };
}
function paintMark(root, m) {
    let at = 0;
    for (const t of texts(root)) {
        const n = solid(t.data), from = Math.max(m.start, at) - at, to = Math.min(m.end, at + n) - at;
        at += n;
        if (from >= to || !n) continue;
        const a = indexOf(t.data, from), b = indexOf(t.data, to - 1) + 1;
        const part = a ? t.splitText(a) : t;
        if (b - a < part.data.length) part.splitText(b - a);
        const mark = document.createElement('mark');
        mark.dataset.mark = m.id;
        if (m.note) mark.className = 'has-note';
        part.replaceWith(mark);
        mark.append(part);
    }
}
function unpaintMark(id) {
    $('reader-body').querySelectorAll(`mark[data-mark="${CSS.escape(id)}"]`).forEach(m => { const p = m.parentNode; m.replaceWith(...m.childNodes); p.normalize(); });
}
const topOf = (node) => node.getBoundingClientRect().top - $('reader-scroll').getBoundingClientRect().top + $('reader-scroll').scrollTop;
function rangeAt(n) {
    let at = 0;
    for (const t of texts($('reader-body'))) {
        const len = solid(t.data);
        if (at + len > n) { const r = document.createRange(), i = indexOf(t.data, n - at); r.setStart(t, i); r.setEnd(t, Math.min(t.data.length, i + 1)); return r; }
        at += len;
    }
    return null;
}
function scrollToChar(n) {
    const r = rangeAt(Math.floor(n));
    if (r) $('reader-scroll').scrollTop = topOf(r) - 24;
}
/** Ekranın üst (ya da alt) kenarındaki harfin sırası; ikili aramayla bulunur */
function charAtEdge(bottom) {
    const box = $('reader-scroll'), edge = bottom ? box.scrollTop + box.clientHeight : box.scrollTop + 20;
    let lo = 0, hi = run.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1, r = rangeAt(mid);
        if (r && topOf(r) < edge) lo = mid + 1; else hi = mid;
    }
    return lo;
}

// ---------- Kalınan yer ve ilerleme ----------
function track() {
    if (!run?.file) return;
    const { file, sec, sum, before } = run, box = $('reader-scroll'), room = box.scrollHeight - box.clientHeight;
    const atEnd = room - box.scrollTop < 4;
    let end = 1;
    if (isPage()) { run.at = room > 4 ? box.scrollTop / room : 0; }
    else { run.at = run.length ? charAtEdge(false) / run.length : 0; end = atEnd || !run.length ? 1 : charAtEdge(true) / run.length; }
    const done = file.kind === 'pdf' ? (sec + 1) / file.count : (before[sec] + file.sizes[sec] * end) / sum;
    run.page = clamp(file.kind === 'pdf' ? Math.round(done * run.total) : Math.ceil(done * run.total - 0.001), 1, run.total);
    $('reader-range').value = Math.round((file.kind === 'pdf' ? (file.count > 1 ? sec / (file.count - 1) : 1) : done) * 1000);
    $('reader-place').textContent = `${run.page} / ${run.total} sayfa`;
    $('reader-prev').disabled = !sec && box.scrollTop < 4;
    $('reader-next').disabled = sec === file.count - 1 && atEnd;
    clearTimeout(run.settle);
    run.settle = setTimeout(settle, run.jumped ? JUMP_MS : SETTLE_MS);
    clearTimeout(run.saving);
    run.saving = setTimeout(savePlace, 20_000);
}
// Sayfada bir süre kalınınca okunmuş sayılır; geriye dönmek sayıyı azaltmaz
function settle() {
    if (!run || document.hidden) return;
    run.jumped = false;
    if (run.page > run.read) { run.read = run.page; run.dirty = true; }
}
/** Yer her kaydırmada değil, arada bir ve çıkarken yazılır */
function savePlace() {
    if (!run?.file || !currentUid) return;
    const { book, sec, at, read, total } = run, pos = { sec, at: Math.round(at * 10000) / 10000 };
    const moved = book.pos?.sec !== pos.sec || Math.abs((book.pos?.at || 0) - pos.at) > 0.002;
    if (!moved && !run.dirty) return;
    const change = { pos };
    const batch = writeBatch(db);
    if (run.dirty) {
        change.readPages = read;
        change.status = read >= total ? 'finished' : 'reading';
        Object.assign(change, finishMark(book.status, change.status));
        logPages(batch, currentUid, book.readPages, read);
        batch.set(getDailySummaryRef(currentUid), bookSummary({ ...book, ...change }), { merge: true });
    }
    Object.assign(book, change);
    run.dirty = false;
    batch.update(bookRef(book.id), { ...change, updatedAt: serverTimestamp() });
    batch.commit().catch(err => console.error('Kalınan yer yazılamadı:', err));
}

function go(sec, where, jumped = false) {
    if (!run?.file) return;
    const next = clamp(sec, 0, run.file.count - 1);
    run.jumped = jumped;
    if (next === run.sec && where?.start !== undefined && !isPage()) { scrollToChar(where.start); return track(); }
    run.sec = next;
    return draw(where).catch(err => { console.error('Bölüm açılamadı:', err); message('Bu bölüm açılamadı.'); });
}
function step(dir) {
    if (!run?.file) return;
    const box = $('reader-scroll'), room = box.scrollHeight - box.clientHeight;
    // Yazı görünümünde önce ekran kadar ilerler, bölüm bitince sonrakine geçer
    const more = dir > 0 ? room - box.scrollTop > 4 : box.scrollTop > 4;
    if (more && !(isPage() && prefs.zoom === 0 && room < box.clientHeight * 0.3)) {
        box.scrollTop += dir * (box.clientHeight - 48);
        return;
    }
    if (dir > 0 ? run.sec < run.file.count - 1 : run.sec > 0) go(run.sec + dir, dir > 0 ? { at: 0 } : isPage() ? { at: 0 } : { end: true });
}
function seek(value) {
    const { file, sum, before } = run, p = value / 1000;
    if (file.kind === 'pdf') return go(Math.round(p * (file.count - 1)), { at: 0 }, true);
    const n = p * sum;
    let sec = before.findIndex((b, i) => n < b + file.sizes[i]);
    if (sec < 0) sec = file.count - 1;
    go(sec, { at: clamp((n - before[sec]) / file.sizes[sec], 0, 0.999) }, true);
}

// ---------- Seçme, altını çizme, not ----------
const hidePick = () => { picked = null; $('reader-pick').classList.add('hidden'); };
function onSelection() {
    if (!run?.file) return;
    const s = getSelection(), body = $('reader-body');
    if (!s.rangeCount || s.isCollapsed || !body.contains(s.anchorNode) || !body.contains(s.focusNode)) return hidePick();
    const text = s.toString().replace(/\s+/g, ' ').trim();
    if (!text) return hidePick();
    const range = s.getRangeAt(0);
    picked = { sec: run.sec, ...offsetsOf(body, range), text, sentence: sentenceOf(range) };
    $('reader-pick').classList.remove('hidden');
    $('reader-pick').querySelector('[data-pick=word]').classList.toggle('hidden', run.english === false || text.length > 60);
}
function addMark(note) {
    if (!picked) return null;
    if (marksOf().length >= MAX_MARKS) { alert(`Bir kitapta en çok ${MAX_MARKS} yerin altını çizebilirsin.`); return null; }
    const m = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), sec: picked.sec, start: picked.start, end: picked.end, text: picked.text.slice(0, MAX_QUOTE), note, at: Date.now() };
    if (m.end <= m.start) return null;
    getSelection().removeAllRanges();
    hidePick();
    run.book.marks = [...marksOf(), m];
    paintMark($('reader-body'), m);
    updateDoc(bookRef(run.book.id), { marks: arrayUnion(m) }).catch(markFailed);
    return m;
}
const markFailed = (err) => { console.error('Altı çizilen yer yazılamadı:', err); alert('Altını çizdiğin yer kaydedilemedi.'); };
function openMark(id) {
    editing = marksOf().find(m => m.id === id);
    if (!editing) return;
    $('reader-mark-modal-body').innerHTML = `<blockquote class="rb-quote">${escapeHtml(editing.text)}</blockquote><div class="mzr-field"><label class="mzr-label" for="reader-note">Notun</label><textarea id="reader-note" class="mzr-input" rows="4" maxlength="1000" placeholder="İstersen not ekle">${escapeHtml(editing.note || '')}</textarea></div>`;
    openSheet('reader-mark-modal');
}
function saveNote() {
    const note = $('reader-note').value.trim(), old = editing;
    closeSheet('reader-mark-modal');
    if (!run || !old || note === (old.note || '')) return;
    const next = { ...old, note };
    run.book.marks = marksOf().map(m => m.id === old.id ? next : m);
    $('reader-body').querySelectorAll(`mark[data-mark="${CSS.escape(old.id)}"]`).forEach(m => m.classList.toggle('has-note', Boolean(note)));
    const batch = writeBatch(db);
    batch.update(bookRef(run.book.id), { marks: arrayRemove(old) });
    batch.update(bookRef(run.book.id), { marks: arrayUnion(next) });
    batch.commit().catch(markFailed);
}
async function deleteMark() {
    const old = editing;
    if (!run || !old) return;
    if (old.note && !await showConfirm('Notun da silinecek.', { title: 'Silinsin mi?' })) return;
    closeSheet('reader-mark-modal');
    run.book.marks = marksOf().filter(m => m.id !== old.id);
    unpaintMark(old.id);
    updateDoc(bookRef(run.book.id), { marks: arrayRemove(old) }).catch(markFailed);
}

// ---------- Kelime ----------
function sentenceOf(range) {
    let block = range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer;
    block = isPage() ? $('reader-body') : block.closest('p, li, blockquote, td, dd, h1, h2, h3, h4, h5, h6, div') || $('reader-body');
    const lead = document.createRange();
    lead.selectNodeContents(block);
    lead.setEnd(range.startContainer, range.startOffset);
    const all = block.textContent, i = lead.toString().length;
    const from = Math.max(...['. ', '! ', '? ', '.”', '.”'].map(e => all.lastIndexOf(e, i - 1) + 1), 0);
    const ends = ['.', '!', '?'].map(e => all.indexOf(e, i)).filter(n => n >= 0);
    return all.slice(Math.max(from, i - 220), Math.min(ends.length ? Math.min(...ends) + 1 : all.length, i + 220)).replace(/\s+/g, ' ').trim();
}
function wordAt(x, y) {
    const p = document.caretPositionFromPoint?.(x, y), r = p ? null : document.caretRangeFromPoint?.(x, y);
    const node = p ? p.offsetNode : r?.startContainer, i = p ? p.offset : r?.startOffset;
    if (node?.nodeType !== 3 || !$('reader-body').contains(node)) return null;
    let a = i, b = i;
    while (a > 0 && /[\p{L}'’]/u.test(node.data[a - 1])) a--;
    while (b < node.data.length && /[\p{L}'’]/u.test(node.data[b])) b++;
    const word = node.data.slice(a, b).replace(/^['’]+|['’]+$/g, '');
    if (!/\p{L}/u.test(word)) return null;
    const range = document.createRange();
    range.setStart(node, a);
    range.setEnd(node, b);
    // Boşluğa dokunuş en yakın kelimeyi açmasın
    const hit = [...range.getClientRects()].some(q => x >= q.left - 4 && x <= q.right + 4 && y >= q.top - 4 && y <= q.bottom + 4);
    return hit ? { word, sentence: sentenceOf(range) } : null;
}
let asking = 0;
async function openWord(token, sentence) {
    const turn = ++asking, uid = currentUid, body = $('reader-word-modal-body');
    const live = () => turn === asking;
    let shown = null;
    const show = (html) => {
        body.innerHTML = `${html}<p class="rb-quote" lang="en">${escapeHtml(sentence)}</p><div class="rb-acts">
            ${canSpeak() ? `<button type="button" class="mzr-btn mzr-secondary" data-act="say">${icon('volume_up')}Dinle</button>` : ''}
            ${shown?.asked === false ? `<button type="button" class="mzr-btn mzr-secondary" data-act="ask">Cümledeki anlamı</button>` : ''}
            ${shown ? `<button type="button" class="mzr-btn mzr-primary" data-act="add">Tekrar listeme ekle</button>` : ''}</div>`;
    };
    const ask = async () => {
        const before = shown;
        shown = null;
        show('<div class="mk-empty"><div class="mzr-spinner"></div></div>');
        try {
            const found = await askMeaning(uid, token, sentence);
            if (!live()) return;
            if (!found) { shown = before && { ...before, asked: true }; return show(`${before ? `<p class="rb-mean">${escapeHtml(before.t)}</p>` : ''}<p class="mzr-text">${before ? 'Cümledeki anlamı' : 'Bu kelime program sözlüğünde yok. Anlamı'} için Profil > AI Asistan'a Gemini anahtarını ekle.</p>`); }
            // Programdaki kelimeyse kendi kaydıyla eklenir
            shown = before?.unit ? { ...before, asked: true } : { w: found.w, t: found.t, form: token, asked: true };
            show(`<p class="rb-mean">${escapeHtml(found.t)}</p>${found.w !== token.toLowerCase() ? `<p class="mzr-note">Yalın hâli: ${escapeHtml(found.w)}</p>` : ''}${found.note ? `<p class="mzr-text">${escapeHtml(found.note)}</p>` : ''}`);
        } catch (err) {
            if (!live()) return;
            shown = before && { ...before, asked: true };
            show(`${before ? `<p class="rb-mean">${escapeHtml(before.t)}</p>` : ''}<p class="mzr-text">${escapeHtml(err.message)}</p>`);
        }
    };
    body.onclick = async (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        if (btn.dataset.act === 'say') say(token);
        else if (btn.dataset.act === 'ask') ask();
        else if (shown) {
            btn.disabled = true;
            try { btn.textContent = await addWord(uid, shown, sentence) ? 'Eklendi, yarın sorulacak' : 'Zaten listende'; }
            catch (err) { console.error('Kelime eklenemedi:', err); btn.disabled = false; alert('Kelime eklenemedi. İnternet bağlantını kontrol et.'); }
        }
    };
    $('reader-word-modal-title').textContent = token;
    body.innerHTML = '<div class="mk-empty"><div class="mzr-spinner"></div></div>';
    openSheet('reader-word-modal');
    const found = /\s/.test(token) ? null : await findWord(token).catch(() => null);
    if (!live()) return;
    if (!found) return ask();
    shown = { ...found, form: token, asked: false };
    show(`<p class="rb-mean">${escapeHtml(found.t)}</p>`);
}

// ---------- Pencereler ----------
let listTab = 'toc';
function drawList() {
    const { file, book } = run, marks = [...marksOf()].sort((a, b) => a.sec - b.sec || a.start - b.start);
    const now = file.toc.reduce((n, t, i) => t.sec <= run.sec ? i : n, -1);
    $('reader-list-modal-title').textContent = book.title || 'Kitap';
    $('reader-list-modal-body').innerHTML = `<div class="mzr-seg"><button type="button" data-list="toc" class="${listTab === 'toc' ? 'is-on' : ''}">İçindekiler</button><button type="button" data-list="marks" class="${listTab === 'marks' ? 'is-on' : ''}">Çizdiklerim</button></div>
        ${listTab === 'toc' ? (file.toc.length ? `<div class="mzr-group">${file.toc.map((t, i) => `<button type="button" class="mzr-row mzr-row-btn${t.deep ? ' rb-deep' : ''}" data-toc="${i}"${i === now ? ' aria-current="true"' : ''}><span class="mzr-row-label">${escapeHtml(t.title)}</span></button>`).join('')}</div>` : '<p class="mzr-text mzr-center">Bu dosyada içindekiler listesi yok. Alttaki çubukla ilerleyebilirsin.</p>')
            : marks.length ? `<div class="mzr-group">${marks.map(m => `<button type="button" class="mzr-row mzr-row-btn" data-go="${escapeHtml(m.id)}"><span class="mzr-row-label rb-line">${escapeHtml(m.text)}${m.note ? `<small>${escapeHtml(m.note)}</small>` : ''}</span></button>`).join('')}</div>` : '<p class="mzr-text mzr-center">Henüz bir yerin altını çizmedin. Yazıya basılı tutup seçince düğmeler çıkar.</p>'}`;
}
function drawLook() {
    const pdf = run?.file?.kind === 'pdf', page = isPage(), list = page ? ZOOMS : SIZES, at = page ? prefs.zoom : prefs.size;
    const seg = (key, options) => `<div class="mzr-seg">${options.map(([v, n]) => `<button type="button" data-set="${key}" data-v="${v}" class="${String(prefs[key]) === String(v) ? 'is-on' : ''}">${n}</button>`).join('')}</div>`;
    $('reader-look-modal-body').innerHTML = `
        ${pdf ? `<div class="mzr-field"><span class="mzr-label">PDF görünümü</span>${seg('page', [[true, 'Sayfa'], [false, 'Yalnızca yazı']])}<p class="mzr-note">Yalnızca yazı görünümü telefonda daha rahat okunur, resim ve tablo göstermez.</p></div>` : ''}
        <div class="mzr-field"><span class="mzr-label">${page ? 'Yakınlaştırma' : 'Yazı boyutu'}</span><div class="rb-size"><button type="button" class="mzr-round" data-size="-1" aria-label="Küçült" ${at ? '' : 'disabled'}>${icon('remove')}</button><b>${page ? `%${Math.round(list[at] * 100)}` : list[at]}</b><button type="button" class="mzr-round" data-size="1" aria-label="Büyüt" ${at < list.length - 1 ? '' : 'disabled'}>${icon('add')}</button></div></div>
        <div class="mzr-field"><span class="mzr-label">Renk</span>${seg('tone', Object.entries(TONES))}</div>
        <div class="mzr-field"><span class="mzr-label">İngilizce kelimeye dokununca anlamı</span>${seg('words', [[true, 'Açık'], [false, 'Kapalı']])}</div>`;
}
function onLook(e) {
    const b = e.target.closest('button');
    if (!b || !run?.file) return;
    const spot = { at: run.at };
    if (b.dataset.size) {
        const key = isPage() ? 'zoom' : 'size';
        setPref({ [key]: clamp(prefs[key] + Number(b.dataset.size), 0, (key === 'zoom' ? ZOOMS : SIZES).length - 1) });
        draw(spot);
    } else if (b.dataset.set) {
        const v = b.dataset.v === 'true' ? true : b.dataset.v === 'false' ? false : b.dataset.v;
        setPref({ [b.dataset.set]: v });
        if (b.dataset.set === 'tone') $('reader').dataset.tone = v;
        if (b.dataset.set === 'page') draw({ at: 0 });
    }
    drawLook();
}

// ---------- Olaylar ----------
function onTap(e) {
    if (!run?.file || picked || !getSelection().isCollapsed) return;
    const link = e.target.closest('[data-sec]');
    if (link) return go(Number(link.dataset.sec), link.dataset.to ? { id: link.dataset.to } : { at: 0 }, true);
    const mark = e.target.closest('mark[data-mark]');
    if (mark) return openMark(mark.dataset.mark);
    if (!prefs.words || !run.english) return;
    const hit = wordAt(e.clientX, e.clientY);
    if (hit) openWord(hit.word, hit.sentence);
}

async function onViewChanged(e) {
    const here = e.detail?.viewId === 'view-reader';
    document.body.classList.toggle('rb-open', here);
    if (!here) return stop();
    if (run && !run.file) return start();
    if (run) return;
    // Sayfa yenilendiyse ya da ileri gidildiyse kitap adresinden bulunur
    const id = history.state?.book, uid = currentUid;
    const snap = id && uid ? await getDoc(bookRef(id)).catch(() => null) : null;
    if (run || uid !== currentUid || $('view-reader').classList.contains('hidden')) return;
    if (snap?.exists()) { run = { book: { id, ...snap.data() }, id: Symbol(id) }; return start(); }
    history.replaceState({ view: 'view-books' }, '', '?view=view-books');
    window.showView('view-books');
}

export function initReader(uid) {
    currentUid = uid;
    if (bound) return;
    bound = true;
    const box = $('reader-scroll'), body = $('reader-body');
    document.addEventListener('viewChanged', onViewChanged);
    document.addEventListener('selectionchange', onSelection);
    document.addEventListener('visibilitychange', () => { if (document.hidden) savePlace(); });
    window.addEventListener('pagehide', savePlace);
    let ticking = null, width = 0;
    box.addEventListener('scroll', () => { clearTimeout(ticking); ticking = setTimeout(track, 160); }, { passive: true });
    new ResizeObserver(() => {
        if (!width || !run?.file || width === box.clientWidth) { width = box.clientWidth; return; }
        width = box.clientWidth;
        if (width) draw({ at: run.at });
    }).observe(box);
    body.addEventListener('click', onTap);
    body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-sec]')) onTap(e); });
    $('view-reader').addEventListener('keydown', (e) => {
        if (document.body.classList.contains('mzr-sheet-open') || e.target.matches('input')) return;
        if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); step(1); }
        if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
    });
    // Yana kaydırınca sayfa çevrilir (yakınlaştırılmış sayfada kapalı)
    let from = null;
    box.addEventListener('touchstart', (e) => { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null; }, { passive: true });
    box.addEventListener('touchend', (e) => {
        if (!from || picked || !getSelection().isCollapsed || (isPage() && prefs.zoom)) return;
        const dx = e.changedTouches[0].clientX - from.x, dy = e.changedTouches[0].clientY - from.y;
        // Sol kenardan başlayan hareket telefonun geri hareketidir
        if (from.x > 28 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2 && Date.now() - from.t < 600) {
            if (dx < 0 && run?.sec < run?.file?.count - 1) go(run.sec + 1, { at: 0 });
            if (dx > 0 && run?.sec > 0) go(run.sec - 1, { at: 0 });
        }
        from = null;
    }, { passive: true });
    $('reader-prev').onclick = () => step(-1);
    $('reader-next').onclick = () => step(1);
    $('reader-range').onchange = (e) => { if (run?.file) seek(Number(e.target.value)); };
    $('reader-exit').onclick = leave;
    $('reader-list').onclick = () => { if (run?.file) { drawList(); openSheet('reader-list-modal'); } };
    $('reader-look').onclick = () => { if (run?.file) { drawLook(); openSheet('reader-look-modal'); } };
    $('reader-look-modal-body').onclick = onLook;
    $('reader-list-modal-body').onclick = (e) => {
        const b = e.target.closest('button');
        if (!b || !run?.file) return;
        if (b.dataset.list) { listTab = b.dataset.list; return drawList(); }
        closeSheet('reader-list-modal');
        const t = run.file.toc[b.dataset.toc], m = marksOf().find(x => x.id === b.dataset.go);
        if (t) go(t.sec, t.id ? { id: t.id } : { at: 0 }, true);
        if (m) go(m.sec, { start: m.start }, true);
    };
    // Düğmeye basınca seçim kaybolmasın
    $('reader-pick').addEventListener('pointerdown', (e) => e.preventDefault());
    $('reader-pick').onclick = (e) => {
        const act = e.target.closest('[data-pick]')?.dataset.pick;
        if (!act || !picked) return;
        if (act === 'word') { const { text, sentence } = picked; getSelection().removeAllRanges(); hidePick(); return openWord(text, sentence); }
        const m = addMark('');
        if (m && act === 'note') openMark(m.id);
    };
    $('reader-mark-save').onclick = saveNote;
    $('reader-mark-delete').onclick = deleteMark;
    ['list', 'look', 'mark', 'word'].forEach(n => $(`reader-${n}-modal`).querySelector('.mzr-scrim').addEventListener('click', () => closeSheet(`reader-${n}-modal`)));
}

export function clearReader() {
    stop();
    document.body.classList.remove('rb-open');
    currentUid = null;
}
