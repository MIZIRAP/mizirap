import "./screens/books.js";
import { db } from "./firebase-config.js";
import { collection, onSnapshot, serverTimestamp, doc, writeBatch, query, orderBy, limit, deleteField, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, toMillisSafe, pickActiveBook, bookSummary, getLastActiveBookId, pendingEdit } from "./utils.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { getDailySummaryRef } from "./dashboard.js";
import { openSheet, closeSheet, showConfirm, showPrompt } from "./sheet.js";
import { barsHtml } from "./trend.js";
import { finishEstimate, finishMark, logPages, readingRef, readingStats } from "./read-log.js";
import { swipeRow, swipeTabs } from "./swipe.js";
import { slideTab } from "./motion.js";
import { deleteWithUndo } from "./undo.js";
import { describe, fileIds, open, readFile, removeFile, saveFile, takeFile } from "./reader-files.js";

const RING = 314.159;           // ilerleme halkasının çevresi (yarıçap 50)
const MAX_PAGES = 10000;
const MARKS_SHOWN = 3;
const DONE_SHOWN = 5;
const GROUPS = { reading: 'Okuyorum', to_read: 'Okunacak', finished: 'Bitti' };
const statusOf = (b) => GROUPS[b.status] ? b.status : 'to_read';

let currentUid = null;
let books = [];
let activeId = null;            // üstteki halkada gösterilen kitap
let editId = null;
let files = new Set();          // dosyası bu cihazda olan kitaplar
let cleaned = false;            // silinmiş kitapların dosyaları oturumda bir kez temizlenir
let newFile = null;             // eklenmekte olan kitabın dosyası
let picking = { mode: 'add' };  // dosya seçici nereden açıldı: add (yeni kitap), edit (düzenleme) ya da card (karttan okuma)
let allDone = false;
let allMarks = false;
let months = {}, goal = 0;      // okuma günlüğü (read-log.js) ve yıllık hedef

const $ = (id) => document.getElementById(id);
const activeBook = () => books.find(b => b.id === activeId) || null;
const bookRef = (id) => doc(db, "users", currentUid, "books", id);

function setActive(id) {
    activeId = id;
    if (id) localStorage.setItem('lastActiveBookId_' + currentUid, id);
}

// Kitaptaki değişiklik ile ana sayfadaki özet aynı anda yazılır
function commit(change, nextBooks) {
    const batch = writeBatch(db);
    change(batch);
    writeSummary(batch, nextBooks);
    return batch.commit();
}

function writeSummary(batch, nextBooks) {
    const shown = nextBooks.find(b => b.id === activeId) || pickActiveBook(nextBooks, activeId);
    batch.set(getDailySummaryRef(currentUid), bookSummary(shown), { merge: true });
}

const replaceBook = (id, data) => books.map(b => b.id === id ? { ...b, ...data } : b);

// ---------- Form ----------
function readForm(mode) {
    const title = $(`book-${mode}-title`).value.trim();
    const author = $(`book-${mode}-author`).value.trim();
    const totalPages = parseInt($(`book-${mode}-pages`).value, 10) || 0;
    if (!title || totalPages <= 0 || totalPages > MAX_PAGES) {
        alert("Kitap adını ve sayfa sayısını yaz (en fazla 10.000 sayfa).");
        return null;
    }
    const status = document.querySelector(`input[name="book-${mode}-status"]:checked`)?.value || 'to_read';
    return { title, author, totalPages, status };
}

function fillForm(mode, book) {
    $(`book-${mode}-title`).value = book?.title || '';
    $(`book-${mode}-author`).value = book?.author || '';
    $(`book-${mode}-pages`).value = book?.totalPages || '';
    const status = book ? statusOf(book) : 'reading';
    document.querySelectorAll(`input[name="book-${mode}-status"]`).forEach(r => { r.checked = r.value === status; });
}

function openAdd() {
    newFile = null;
    fillForm('add', null);
    paintFile('add');
    openSheet('book-add-modal');
}

function openEdit(book) {
    editId = book.id;
    fillForm('edit', book);
    paintFile('edit');
    openSheet('book-edit-modal');
}

async function withBusy(btn, errorText, work) {
    if (btn.disabled) return;
    btn.disabled = true;
    try {
        await work();
    } catch (e) {
        console.error(e);
        alert(errorText);
    } finally {
        btn.disabled = false;
    }
}

function saveNew() {
    const form = readForm('add');
    if (!form || !currentUid) return;
    return withBusy($('book-add-save'), "Kitap eklenirken bir hata oluştu.", async () => {
        const ref = doc(collection(db, "users", currentUid, "books"));
        const data = { ...form, readPages: form.status === 'finished' ? form.totalPages : 0 };
        if (newFile) {
            data.file = { ...fileInfo(newFile), own: true };
            if (!await keepFile(ref.id, newFile)) return;
            newFile = null;
        }
        if (form.status === 'reading') setActive(ref.id);
        closeSheet('book-add-modal');
        await commit(
            batch => batch.set(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }),
            [{ id: ref.id, ...data, updatedAt: new Date() }, ...books.filter(b => b.id !== ref.id)]
        );
    });
}

function saveEdit() {
    const book = books.find(b => b.id === editId);
    const form = readForm('edit');
    if (!book || !form) return;
    return withBusy($('book-edit-save'), "Kitap güncellenirken bir hata oluştu.", async () => {
        const read = Math.min(Number(book.readPages) || 0, form.totalPages);
        const data = { ...form, readPages: form.status === 'finished' ? form.totalPages : read, ...finishMark(book.status, form.status) };
        closeSheet('book-edit-modal');
        await commit(
            batch => batch.update(bookRef(book.id), { ...data, updatedAt: serverTimestamp() }),
            replaceBook(book.id, data)
        );
    });
}

function removeBook(id) {
    pendingPages.flush();
    const wasActive = id === activeId;
    const others = () => books.filter(b => b.id !== id);
    return deleteWithUndo([bookRef(id)], {
        label: 'Kitap silindi',
        errorText: 'Kitap silinirken bir hata oluştu.',
        extra: batch => writeSummary(batch, others()),
        undoExtra: (batch, [data]) => {
            if (wasActive) setActive(id);
            writeSummary(batch, [{ id, ...data }, ...others()]);
        }
    });
}

// ---------- Kitap dosyası ----------
const fileInfo = ({ name, kind, size }) => ({ name: name.slice(0, 200), kind, size });
async function keepFile(id, file) {
    try {
        await saveFile(currentUid, id, file);
        files.add(id);
        return true;
    } catch (err) {
        console.error('Dosya saklanamadı:', err);
        alert('Dosya bu cihaza kaydedilemedi. Telefonunda yer olmayabilir.');
        return false;
    }
}
const sizeText = (n) => !n ? '' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`;
// Dosya satırı: dosya varsa adı ve silme düğmesi, yoksa (pencerelerde) seçme düğmesi
function paintFile(mode) {
    const id = mode === 'card' ? activeId : editId, book = books.find(b => b.id === id);
    const file = mode === 'add' ? newFile : files.has(id) ? (book?.file || { name: 'Kitap dosyası' }) : null;
    const box = $(`book-${mode}-file`);
    if (mode === 'card') box.classList.toggle('hidden', !file);
    box.innerHTML = file ? `<span class="material-symbols-rounded" aria-hidden="true">description</span><span class="lib-file-name"><b>${escapeHtml(file.name)}</b><small>${escapeHtml([(file.kind || '').toUpperCase(), sizeText(file.size)].filter(Boolean).join(', '))}</small></span><button type="button" class="lib-file-drop" data-file="drop" aria-label="${escapeHtml(file.name)} dosyasını sil"><span class="material-symbols-rounded">delete</span>Sil</button>${mode !== 'add' && !file.own ? '<button type="button" class="mzr-link lib-file-split" data-file="split">Bu dosya başka bir kitap mı? Ayır</button>' : ''}`
        : mode === 'card' ? '' : `<button type="button" class="mzr-btn mzr-secondary" data-file="pick"><span class="material-symbols-rounded">upload</span>PDF ya da EPUB seç</button>${mode === 'add' ? '<p class="mzr-note">Dosya seçersen aşağıdakiler kendiliğinden dolar. Basılı kitap için dosya gerekmez.</p>' : '<p class="mzr-note">Yalnızca bu kitabın kendi dosyasını seç. Başka bir kitabın PDF\'i için üstteki Ekle düğmesini kullan.</p>'}`;
}
function onFileButton(mode, what) {
    if (what === 'pick') chooseFile(mode, editId);
    else if (what === 'drop' && mode === 'add') { newFile = null; paintFile('add'); }
    else if (what === 'drop') dropFile(mode === 'card' ? activeId : editId);
    else if (what === 'split') splitFile(mode === 'card' ? activeId : editId);
}
function chooseFile(mode, id = null) {
    picking = { mode, id };
    $('book-file-input').value = '';
    $('book-file-input').click();
}
async function onFile() {
    const picked = $('book-file-input').files[0], { mode, id } = picking, uid = currentUid;
    if (!picked || !uid) return;
    const btn = mode === 'card' ? $('book-read-btn') : $(`book-${mode}-file`).querySelector('button');
    if (btn) btn.disabled = true;
    document.body.classList.add('rb-busy');
    let opened = null;
    try {
        const file = await takeFile(picked);
        opened = await open(file.buffer, file.kind);       // açılmayan dosya hiç saklanmaz
        if (uid !== currentUid) return;
        if (mode === 'add') {
            newFile = file;
            const about = describe(opened, picked.name);
            const fill = (field, value) => { const el = $(`book-add-${field}`); el.value = el.value.trim() || value; };   // elle yazılan korunur
            fill('title', about.title);
            fill('author', about.author);
            $('book-add-pages').value = Math.min(MAX_PAGES, about.pages);
        } else {
            if (!books.some(b => b.id === id) || !await keepFile(id, file)) return;
            const change = { file: { ...fileInfo(file), own: true } };
            books = replaceBook(id, change);
            render();
            commit(batch => batch.update(bookRef(id), { ...change, updatedAt: serverTimestamp() }), books).catch(e => console.error(e));
            if (mode === 'card') openReader(books.find(b => b.id === id));
        }
    } catch (err) {
        console.error('Dosya açılamadı:', err);
        alert(err instanceof TypeError ? 'Okuyucu yüklenemedi. İlk kullanımda internet gerekir.' : err.message);
    } finally {
        opened?.close();
        if (btn) btn.disabled = false;
        document.body.classList.remove('rb-busy');
        if (mode !== 'card' && currentUid) paintFile(mode);
    }
}
function openReader(book, jump) {
    pendingPages.flush();
    import('./reader.js').then(m => m.openBook({ ...book }, jump)).catch(err => {
        console.error('Okuyucu açılamadı:', err);
        alert('Okuyucu açılamadı. İnternet bağlantını kontrol edip yeniden dene.');
    });
}
function onRead() {
    const book = activeBook();
    if (!book) return;
    if (files.has(book.id)) openReader(book);
    else chooseFile('card', book.id);
}
async function dropFile(id) {
    const book = books.find(b => b.id === id), uid = currentUid;
    if (!book || !await showConfirm('Dosya bu cihazdan silinir. Kitap listende kalır, kaldığın sayfa ve altını çizdiklerin silinmez.', { title: 'Dosya silinsin mi?', ok: 'Sil' })) return;
    if (uid !== currentUid) return;
    try {
        await removeFile(uid, id);
    } catch (err) {
        console.error('Dosya silinemedi:', err);
        alert('Dosya silinemedi. Uygulamayı kapatıp yeniden dene.');
        return;
    }
    files.delete(id);
    books = books.map(b => { if (b.id !== id) return b; const rest = { ...b }; delete rest.file; return rest; });
    render();
    if (editId === id) paintFile('edit');
    commit(batch => batch.update(bookRef(id), { file: deleteField(), updatedAt: serverTimestamp() }), books).catch(e => console.error(e));
}
// Yanlış kitaba bağlanan dosyayı kendi kitabı yapar: dosyadaki yer ve çizilenler yeni kitaba geçer, eski kitap basılı kitap olarak kalır
async function splitFile(id) {
    const uid = currentUid;
    pendingPages.flush();
    if (!files.has(id) || !await showConfirm('Dosya listede yeni bir kitap olur. Dosyada kaldığın yer ve altını çizdiklerin de ona geçer. Bu kitap dosyasız, yalnızca sayfa takibiyle kalır.', { title: 'Dosya ayrılsın mı?', ok: 'Ayır', danger: false })) return;
    const old = books.find(b => b.id === id);
    if (!old || uid !== currentUid) return;
    let opened = null;
    document.body.classList.add('rb-busy');
    try {
        const saved = await readFile(uid, id);
        opened = await open(saved.buffer.slice(0), saved.kind);
        const about = describe(opened, saved.name), pages = Math.min(MAX_PAGES, about.pages), pos = old.pos || null;
        const sum = opened.sizes.reduce((a, b) => a + b, 0) || 1;
        const done = !pos ? 0 : opened.kind === 'pdf' ? (pos.sec + 1) / opened.count
            : (opened.sizes.slice(0, pos.sec).reduce((a, b) => a + b, 0) + (opened.sizes[pos.sec] || 0) * pos.at) / sum;
        const ref = doc(collection(db, "users", uid, "books"));
        const data = { title: about.title, author: about.author, totalPages: pages, readPages: Math.min(pages, Math.round(done * pages)), status: 'reading',
            file: { ...fileInfo({ ...saved, size: saved.buffer.byteLength }), own: true }, ...(pos && { pos }), ...(old.marks?.length && { marks: old.marks }) };
        if (uid !== currentUid || !await keepFile(ref.id, saved)) return;
        const rest = { ...old };
        ['file', 'pos', 'marks'].forEach(k => delete rest[k]);
        files.delete(id);
        books = [{ id: ref.id, ...data, updatedAt: new Date() }, ...books.map(b => b.id === id ? rest : b)];
        setActive(ref.id);
        render();
        // Eski kopya, yeni kitap kaydedildikten sonra silinir; yarıda kalırsa dosya kaybolmaz
        commit(batch => {
            batch.set(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
            batch.update(bookRef(id), { file: deleteField(), pos: deleteField(), marks: deleteField(), updatedAt: serverTimestamp() });
        }, books).then(() => removeFile(uid, id)).then(() => { if (uid === currentUid) { files.delete(id); render(); } })
            .catch(e => { console.error(e); alert('Dosya ayrılamadı. Yeniden dene.'); });
        openEdit(books[0]);         // ad ve yazar dosyadan gelir, bir bakılsın
    } catch (err) {
        console.error('Dosya ayrılamadı:', err);
        alert(err instanceof TypeError ? 'Dosya açılamadı. İlk kullanımda internet gerekir.' : err.message);
    } finally {
        opened?.close();
        document.body.classList.remove('rb-busy');
    }
}
// Silinen kitabın dosyası hemen değil, sonraki açılışta temizlenir; "Geri al" çalışsın
async function loadFiles(fromServer) {
    const uid = currentUid;
    try {
        const ids = await fileIds(uid);
        if (uid !== currentUid) return;
        if (fromServer && !cleaned && books.length < 100) {
            cleaned = true;
            for (const id of ids) if (!books.some(b => b.id === id)) { await removeFile(uid, id); ids.delete(id); }
        }
        files = ids;
        render();
    } catch (err) {
        console.warn('Kitap dosyaları okunamadı:', err);
    }
}

// ---------- Altı çizilenler ----------
function renderMarks() {
    const book = activeBook(), marks = [...(book?.marks || [])].sort((a, b) => a.sec - b.sec || a.start - b.start);
    $('book-marks').classList.toggle('hidden', !marks.length);
    $('book-marks-list').innerHTML = (allMarks ? marks : marks.slice(0, MARKS_SHOWN)).map(m => `<button type="button" class="mzr-row mzr-row-btn" data-mark-id="${escapeHtml(m.id)}"><span class="mzr-row-label rb-line">${escapeHtml(m.text)}${m.note ? `<small>${escapeHtml(m.note)}</small>` : ''}</span></button>`).join('');
    $('book-marks-more').classList.toggle('hidden', allMarks || marks.length <= MARKS_SHOWN);
    $('book-marks-more').textContent = `Tümünü göster (${marks.length})`;
}

// ---------- Sayfa sayacı ----------
function stepPages(delta) {
    const book = activeBook();
    if (book) setPages((Number(book.readPages) || 0) + delta);
}

// Halkanın içine yazılan sayfa numarası
function savePageInput() {
    const book = activeBook();
    const raw = $('book-active-pages').value.trim();
    const total = Number(book?.totalPages) || 0;
    if (book && /^\d+$/.test(raw)) {
        if (Number(raw) <= (total || MAX_PAGES)) setPages(Number(raw));
        else alert(`Bu kitap ${total || MAX_PAGES} sayfa. Daha küçük bir sayı gir.`);
    }
    renderActive();
}

function setPages(value) {
    const book = activeBook();
    if (!book) return;
    const total = Number(book.totalPages) || 0;
    const now = Number(book.readPages) || 0;
    const readPages = Math.max(0, total ? Math.min(total, value) : value);
    if (readPages === now) return;
    const status = total && readPages >= total ? 'finished'
        : (readPages > 0 || book.status === 'finished') ? 'reading' : book.status;
    if (!pageStart.has(book.id)) pageStart.set(book.id, { pages: now, status: book.status });
    pendingPages.set(book.id, { readPages, status });
    books = replaceBook(book.id, { readPages, status });
    renderActive();
}

const pageStart = new Map();     // yazılmayı bekleyen sayfa değişikliğinden önceki hâl
const pendingPages = pendingEdit((id, data) => {
    const from = pageStart.get(id) || { pages: data.readPages, status: data.status };
    pageStart.delete(id);
    commit(batch => {
        batch.update(bookRef(id), { ...data, ...finishMark(from.status, data.status), updatedAt: serverTimestamp() });
        logPages(batch, currentUid, from.pages, data.readPages);
    }, books).catch(e => {
        console.error(e);
        alert("Sayfa kaydedilemedi.");
    });
});

function selectBook(book) {
    if (book.id === activeId) return;
    pendingPages.flush();
    setActive(book.id);
    allMarks = false;
    render();
    $('book-active').scrollIntoView({ block: 'center' });
    commit(() => {}, books).catch(e => console.error(e));
}

// ---------- Görünüm ----------
function render() {
    if (!activeBook()) setActive(pickActiveBook(books, getLastActiveBookId(currentUid))?.id || null);
    renderActive();
    renderStats();
    renderList();
    renderMarks();
}

// ---------- Okuma düzeni ----------
function renderStats() {
    const box = $('book-stats'), now = new Date(), s = readingStats(months, now), year = String(now.getFullYear());
    box.classList.toggle('hidden', !books.length);
    if (!books.length) return;
    const book = activeBook(), end = book && statusOf(book) === 'reading' ? finishEstimate(book, s.perDay, now) : null;
    const done = books.filter(b => b.status === 'finished' && String(b.finishedAt || '').startsWith(year)).length;
    const when = end && (end.days <= 1 ? 'yarın' : `${end.date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', ...(end.date.getFullYear() !== now.getFullYear() && { year: 'numeric' }) })} civarında`);
    box.innerHTML = `<h2>Okuma Düzeni</h2>
        <div class="mzr-card tr-card">
            <div class="tr-now"><small>Son 7 gün</small><strong>${s.weekPages.toLocaleString('tr-TR')} sayfa</strong><span>${escapeHtml(end ? `Bu hızla ${when} bitirirsin` : s.weekPages ? `Günde ortalama ${Math.max(1, Math.round(s.perDay))} sayfa` : 'Sayfanı güncelledikçe burada birikir')}</span></div>
            ${barsHtml(s.week.map((d, i) => ({ label: d.label, v: d.n, text: String(d.n), on: i === 6 })), 'Son 7 gün, sayfa')}
            <button type="button" class="tr-goal-row" id="book-goal"><span class="lib-text"><b>${goal ? `${year} hedefi: ${done} / ${goal} kitap` : `${year} kitap hedefi koy`}</b>${goal ? `<i class="lib-bar"><i style="width:${Math.min(100, done / goal * 100)}%"></i></i>` : `<small>Bu yıl biten kitapların burada sayılır</small>`}</span><span class="material-symbols-rounded" aria-hidden="true">chevron_right</span></button>
        </div>`;
    $('book-goal').onclick = askGoal;
}
async function askGoal() {
    const raw = await showPrompt(goal ? `Şu anki hedefin ${goal} kitap. Hedefi kaldırmak için 0 yaz.` : 'Bu yıl kaç kitap bitirmek istiyorsun?', { title: 'Yıllık kitap hedefi', type: 'number', ok: 'Kaydet' });
    if (raw === null || !currentUid || String(raw).trim() === '') return;
    const n = Math.round(Number(raw));
    if (!(n >= 0 && n <= 500)) return alert('0 ile 500 arasında bir sayı yaz.');
    setDoc(readingRef(currentUid, 'goal'), { books: n, updatedAt: serverTimestamp() }, { merge: true }).catch(e => { console.error(e); alert('Hedef kaydedilemedi.'); });
}

function renderActive() {
    const book = activeBook();
    $('book-active').classList.toggle('hidden', !book);
    if (!book) return;
    const readBtn = $('book-read-btn'), here = files.has(book.id);
    // Dosyası başka cihazda duran kitap burada bir kez seçilir; dosyası hiç olmayan kitapta düğme çıkmaz
    readBtn.classList.toggle('hidden', !here && !book.file);
    readBtn.textContent = !here ? 'Okumak için dosyayı seç' : book.pos ? 'Okumaya devam et' : 'Oku';
    paintFile('card');
    const read = Number(book.readPages) || 0, total = Number(book.totalPages) || 0;
    const part = total ? Math.min(1, read / total) : 0;
    const input = $('book-active-pages');
    if (input !== document.activeElement) input.value = read;   // yazılmakta olan sayı bozulmaz
    $('book-active-total').textContent = `/ ${total} sayfa`;
    $('book-active-title').textContent = book.title || 'İsimsiz';
    $('book-active-author').textContent = book.author || 'Yazar yok';
    $('book-active-percent').textContent = `%${Math.floor(part * 100)}`;
    $('book-progress-circle').style.strokeDashoffset = RING * (1 - part);
    $('book-active-minus').disabled = read <= 0;
    $('book-active-plus').disabled = Boolean(total) && read >= total;
}

// Karttaki kitap listede yinelenmez; ötekiler duruma göre gruplanır
function renderList() {
    const list = $('books-list');
    $('book-empty').classList.toggle('hidden', books.length > 0);
    list.innerHTML = '';
    for (const [status, title] of Object.entries(GROUPS)) {
        const all = books.filter(b => b.id !== activeId && statusOf(b) === status);
        if (!all.length) continue;
        const cutOff = status === 'finished' && !allDone && all.length > DONE_SHOWN;
        const section = document.createElement('section');
        section.innerHTML = `<h2>${title} <small>${all.length}</small></h2><div class="mzr-group"></div>${cutOff ? `<button type="button" class="mzr-link">Tümünü göster (${all.length})</button>` : ''}`;
        section.querySelector('.mzr-link')?.addEventListener('click', () => { allDone = true; renderList(); });
        section.querySelector('.mzr-group').append(...(cutOff ? all.slice(0, DONE_SHOWN) : all).map(bookRow));
        list.append(section);
    }
}

function bookRow(book) {
    const read = Number(book.readPages) || 0, total = Number(book.totalPages) || 0, reading = statusOf(book) === 'reading';
    const card = document.createElement('div');
    card.className = 'lib-row';
    card.innerHTML = `<button type="button" class="lib-main">
            <span class="mzr-icon text-blue"><span class="material-symbols-rounded">${files.has(book.id) ? 'auto_stories' : 'menu_book'}</span></span>
            <span class="lib-text"><b>${escapeHtml(book.title || 'İsimsiz')}</b><small>${escapeHtml([book.author, book.file?.kind?.toUpperCase()].filter(Boolean).join(', ') || 'Yazar yok')}</small>${reading && total ? `<i class="lib-bar"><i style="width:${Math.min(100, read / total * 100)}%"></i></i>` : ''}</span>
            <span class="lib-side">${reading ? `${read} / ${total}` : `${total} sayfa`}</span>
        </button>`;
    card.querySelector('button').onclick = () => selectBook(book);
    return swipeRow(card, {
        onEdit: () => { pendingPages.flush(); openEdit(books.find(b => b.id === book.id) || book); },
        onDelete: () => removeBook(book.id)
    });
}

// ---------- Oturum ----------
function startListener() {
    if (!currentUid) return;
    const q = query(collection(db, "users", currentUid, "books"), orderBy("updatedAt", "desc"), limit(100));
    registerFirestoreListener('books', onSnapshot(q, (snap) => {
        books = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
            .sort((a, b) => toMillisSafe(b.updatedAt) - toMillisSafe(a.updatedAt));
        books = pendingPages.apply(books);
        render();
        if (!snap.metadata.hasPendingWrites) loadFiles(!snap.metadata.fromCache);
    }, (error) => console.error("Kitaplar alınamadı:", error)));
    registerFirestoreListener('reading_days', onSnapshot(collection(db, "users", currentUid, "reading_days"), (snap) => {
        months = {}; goal = 0;
        snap.docs.forEach(d => { if (d.id === 'goal') goal = Number(d.data().books) || 0; else months[d.id] = d.data().days || {}; });
        renderStats();
    }, (error) => console.error("Okuma günlüğü alınamadı:", error)));
}

document.addEventListener('viewChanged', (e) => {
    pendingPages.flush();
    if (e.detail.viewId === 'view-books') startListener();
    else ['books', 'reading_days'].forEach(unregisterFirestoreListener);
});

/** Aramadan gelinen kitabı üstteki karta alır; kayıtlar henüz gelmediyse false */
export function openItem(id) {
    if (!books.length) return false;
    const book = books.find(b => b.id === id);
    if (book) selectBook(book);
}

export function initBooks(uid) {
    currentUid = uid;
    $('book-add-btn').onclick = $('book-empty-add').onclick = openAdd;
    $('book-file-input').onchange = onFile;
    $('book-read-btn').onclick = onRead;
    ['add', 'edit', 'card'].forEach(mode => { $(`book-${mode}-file`).onclick = (e) => onFileButton(mode, e.target.closest('[data-file]')?.dataset.file); });
    $('book-marks-more').onclick = () => { allMarks = true; renderMarks(); };
    $('book-marks-list').onclick = (e) => {
        const id = e.target.closest('[data-mark-id]')?.dataset.markId, book = activeBook(), m = book?.marks?.find(x => x.id === id);
        if (!m) return;
        if (files.has(book.id)) openReader(book, { sec: m.sec, start: m.start });
        else alert('Kitapta görmek için önce dosyayı bu cihazda seç.');
    };
    $('book-add-backdrop').onclick = () => closeSheet('book-add-modal');
    $('book-edit-backdrop').onclick = () => closeSheet('book-edit-modal');
    $('book-add-save').onclick = saveNew;
    $('book-edit-save').onclick = saveEdit;
    $('book-edit-delete').onclick = () => { closeSheet('book-edit-modal'); removeBook(editId); };
    $('book-active-minus').onclick = () => stepPages(-1);
    $('book-active-plus').onclick = () => stepPages(1);
    $('book-active-edit').onclick = () => {
        const book = activeBook();
        if (!book) return;
        pendingPages.flush();
        openEdit(book);
    };
    const pages = $('book-active-pages');
    pages.onfocus = () => pages.select();
    pages.onblur = savePageInput;
    pages.onkeydown = (e) => { if (e.key === 'Enter') pages.blur(); };
    swipeTabs($('view-books'), {
        canStep: (dir) => dir === 1,
        content: () => $('view-books')?.querySelector('main'),
        onStep: (dir) => {
            if (dir !== 1) return false;
            const seg = $('view-books')?.querySelector('.view-tabs');
            slideTab(seg, 1, () => {
                history.replaceState({ view: 'view-movies' }, '', '?view=view-movies');
                return window.showView('view-movies');
            });
            return true;
        }
    });
}

export function clearBooks() {
    pendingPages.cancel();
    pageStart.clear();
    months = {}; goal = 0;
    ['books', 'reading_days'].forEach(unregisterFirestoreListener);
    currentUid = null;
    books = [];
    activeId = null;
    editId = null;
    files = new Set();
    cleaned = false;
    newFile = null;
    picking = { mode: 'add' };
    allMarks = allDone = false;
    $('books-list').innerHTML = '';
    $('book-active').classList.add('hidden');
    $('book-marks').classList.add('hidden');
}
