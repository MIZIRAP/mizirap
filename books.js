import "./screens/books.js";
import { db } from "./firebase-config.js";
import { collection, onSnapshot, serverTimestamp, doc, writeBatch, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, toMillisSafe, pickActiveBook, bookSummary, getLastActiveBookId, pendingEdit } from "./utils.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { getDailySummaryRef } from "./dashboard.js";
import { openSheet, closeSheet, showConfirm } from "./sheet.js";
import { swipeRow } from "./swipe.js";
import { deleteWithUndo } from "./undo.js";
import { fileIds, open, pagesOf, removeFile, saveFile, takeFile } from "./reader-files.js";

const RING = 314.159;           // ilerleme halkasının çevresi (yarıçap 50)
const MAX_PAGES = 10000;
const STATUS = {
    to_read: ['Okunacak', 'text-ink-2'],
    reading: ['Okuyorum', 'text-blue'],
    finished: ['Bitti', 'text-green']
};

let currentUid = null;
let books = [];
let activeId = null;            // üstteki halkada gösterilen kitap
let editId = null;
let files = new Set();          // dosyası bu cihazda olan kitaplar
let cleaned = false;            // silinmiş kitapların dosyaları oturumda bir kez temizlenir
let newFile = null;             // eklenmekte olan kitabın dosyası
let fileFor = null;             // dosya seçici hangi kitap için açıldı; null ise yeni kitap
let allMarks = false;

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
    if (!title || !author || totalPages <= 0 || totalPages > MAX_PAGES) {
        alert("Lütfen tüm alanları geçerli şekilde doldur (en fazla 10.000 sayfa).");
        return null;
    }
    const status = document.querySelector(`input[name="book-${mode}-status"]:checked`)?.value || 'to_read';
    return { title, author, totalPages, status };
}

function fillForm(mode, book) {
    $(`book-${mode}-title`).value = book?.title || '';
    $(`book-${mode}-author`).value = book?.author || '';
    $(`book-${mode}-pages`).value = book?.totalPages || '';
    const status = STATUS[book?.status] ? book.status : 'to_read';
    document.querySelectorAll(`input[name="book-${mode}-status"]`).forEach(r => { r.checked = r.value === status; });
}

function openAdd(draft = null) {
    newFile = draft?.file || null;
    fillForm('add', draft);
    $('book-add-file').textContent = newFile ? `${newFile.name} yüklenecek. Bilgileri kontrol edip kaydet.` : '';
    $('book-add-file').classList.toggle('hidden', !newFile);
    openSheet('book-add-modal');
}

function openEdit(book) {
    editId = book.id;
    fillForm('edit', book);
    $('book-edit-file').classList.toggle('hidden', !files.has(book.id));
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
            data.file = fileInfo(newFile);
            if (!await keepFile(ref.id, newFile)) return;
            newFile = null;
            setActive(ref.id);
        }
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
        const data = { ...form, readPages: form.status === 'finished' ? form.totalPages : read };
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
function chooseFile(book = null) {
    fileFor = book?.id || null;
    $('book-file-input').value = '';
    $('book-file-input').click();
}
async function onFile() {
    const picked = $('book-file-input').files[0], id = fileFor, uid = currentUid;
    if (!picked || !uid) return;
    const btn = id ? $('book-read-btn') : $('book-upload-btn');
    btn.disabled = true;
    document.body.classList.add('rb-busy');
    let opened = null;
    try {
        const file = await takeFile(picked);
        opened = await open(file.buffer, file.kind);       // açılmayan dosya hiç saklanmaz
        if (uid !== currentUid) return;
        if (id) {
            const book = books.find(b => b.id === id);
            if (!book || !await keepFile(id, file)) return;
            const change = { file: fileInfo(file) };
            books = replaceBook(id, change);
            render();
            commit(batch => batch.update(bookRef(id), { ...change, updatedAt: serverTimestamp() }), books).catch(e => console.error(e));
            openReader(books.find(b => b.id === id));
        } else {
            const bare = picked.name.replace(/\.(pdf|epub)$/i, '').replace(/[_]+/g, ' ').trim();
            openAdd({ title: opened.title || bare, author: opened.author || 'Bilinmiyor', totalPages: Math.min(MAX_PAGES, pagesOf(opened)), status: 'reading', file });
        }
    } catch (err) {
        console.error('Dosya açılamadı:', err);
        alert(err instanceof TypeError ? 'Okuyucu yüklenemedi. İlk kullanımda internet gerekir.' : err.message);
    } finally {
        opened?.close();
        btn.disabled = false;
        document.body.classList.remove('rb-busy');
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
    else chooseFile(book);
}
async function dropFile() {
    const id = editId;
    if (!await showConfirm('Kaldığın yer ve altını çizdiklerin kalır. Yeniden okumak için dosyayı tekrar seçmen gerekir.', { title: 'Dosya kaldırılsın mı?', ok: 'Kaldır' })) return;
    await removeFile(currentUid, id).catch(e => console.error(e));
    files.delete(id);
    closeSheet('book-edit-modal');
    render();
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
    $('book-marks').classList.toggle('flex', marks.length > 0);
    $('book-marks-list').innerHTML = (allMarks ? marks : marks.slice(0, 5)).map(m => `<button type="button" class="mzr-row mzr-row-btn" data-mark-id="${escapeHtml(m.id)}"><span class="mzr-row-label rb-line">${escapeHtml(m.text)}${m.note ? `<small>${escapeHtml(m.note)}</small>` : ''}</span></button>`).join('');
    $('book-marks-more').classList.toggle('hidden', allMarks || marks.length <= 5);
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
    pendingPages.set(book.id, { readPages, status });
    books = replaceBook(book.id, { readPages, status });
    renderActive();
    // Satır yeniden kurulmaz: sayı yazılırken başka satıra dokunulursa dokunuş kaybolmasın
    const row = document.querySelector(`#books-all-list-new [data-book-id="${CSS.escape(book.id)}"]`);
    if (row) paintProgress(row, activeBook());
}

const pendingPages = pendingEdit((id, data) => {
    commit(batch => batch.update(bookRef(id), { ...data, updatedAt: serverTimestamp() }), books).catch(e => {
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
    commit(() => {}, books).catch(e => console.error(e));
}

// ---------- Görünüm ----------
function render() {
    if (!activeBook()) setActive(pickActiveBook(books, getLastActiveBookId(currentUid))?.id || null);
    renderActive();
    renderList();
    renderMarks();
}

function renderActive() {
    const book = activeBook();
    const readBtn = $('book-read-btn'), here = book && files.has(book.id);
    readBtn.classList.toggle('hidden', !book);
    readBtn.className = readBtn.className.replace(/mzr-(primary|secondary)/, here ? 'mzr-primary' : 'mzr-secondary');
    readBtn.textContent = here ? (book.pos ? 'Okumaya devam et' : 'Oku') : book?.file ? 'Okumak için dosyayı seç' : 'PDF ya da EPUB ekle';
    const read = Number(book?.readPages) || 0;
    const total = Number(book?.totalPages) || 0;
    const input = $('book-active-pages');
    input.disabled = !book;
    if (input !== document.activeElement) input.value = read;   // yazılmakta olan sayı bozulmaz
    $('book-active-total').textContent = `/ ${total} sayfa`;
    const titleBtn = $('book-active-title');
    titleBtn.textContent = book ? (book.title || "İsimsiz") : "Aktif Kitap Yok";
    titleBtn.disabled = !book;
    titleBtn.setAttribute('aria-label', book ? `${book.title || "İsimsiz"} kitabını düzenle` : 'Aktif Kitap Yok');
    $('book-progress-circle').style.strokeDashoffset = RING * (1 - (total ? Math.min(1, read / total) : 0));
    $('book-active-minus').style.opacity = book && read > 0 ? "1" : "0.5";
    $('book-active-plus').style.opacity = book && (!total || read < total) ? "1" : "0.5";
}

function paintProgress(row, book) {
    const [text, color] = STATUS[book.status] || STATUS.to_read;
    const status = row.querySelector('.book-row-status');
    status.textContent = text;
    status.className = `book-row-status text-xs font-bold ${color}`;
    row.querySelector('.book-row-pages').textContent = `${Number(book.readPages) || 0} / ${Number(book.totalPages) || 0}`;
}

function renderList() {
    const list = $('books-all-list-new');
    if (!list) return;
    if (books.length === 0) {
        list.innerHTML = `<p class="text-sm text-ink-2 text-center py-4">Henüz kitap eklemedin.</p>`;
        return;
    }
    list.innerHTML = '';
    // Seçili kitap en üstte, kalanlar son güncellenene göre
    [...books].sort((a, b) => (b.id === activeId) - (a.id === activeId)).forEach(book => {
        const card = document.createElement('div');
        card.className = 'bg-page rounded-2xl p-4 flex gap-4 items-center cursor-pointer';
        card.style.boxShadow = 'var(--raised)';
        card.innerHTML = `
                <div class="w-12 h-12 shrink-0 rounded-xl flex items-center justify-center" style="box-shadow: var(--inset);">
                    <span class="material-symbols-rounded text-blue text-2xl">${files.has(book.id) ? 'auto_stories' : 'menu_book'}</span>
                </div>
                <div class="flex-1 min-w-0">
                    <h4 class="font-bold text-ink truncate">${escapeHtml(book.title || "İsimsiz")}</h4>
                    <p class="text-xs text-ink-2 truncate">${escapeHtml(book.author || "Yazar Yok")}</p>
                </div>
                <div class="shrink-0 flex flex-col items-end gap-1">
                    <span class="book-row-status"></span>
                    <span class="book-row-pages text-xs font-semibold text-ink"></span>
                </div>`;
        paintProgress(card, book);
        const row = swipeRow(card, {
            onEdit: () => {
                pendingPages.flush();
                openEdit(books.find(b => b.id === book.id) || book);
            },
            onDelete: () => removeBook(book.id)
        });
        row.dataset.bookId = book.id;
        row.classList.add('mb-4');
        card.addEventListener('click', () => selectBook(book));
        list.appendChild(row);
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
}

document.addEventListener('viewChanged', (e) => {
    pendingPages.flush();
    if (e.detail.viewId === 'view-books') startListener();
    else unregisterFirestoreListener('books');
});

export function initBooks(uid) {
    currentUid = uid;
    $('add-book-btn-new').onclick = () => openAdd();
    $('book-upload-btn').onclick = () => chooseFile();
    $('book-file-input').onchange = onFile;
    $('book-read-btn').onclick = onRead;
    $('book-edit-file').onclick = dropFile;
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
    $('book-active-title').onclick = () => {
        const book = activeBook();
        if (!book) return;
        pendingPages.flush();
        openEdit(book);
    };
    const pages = $('book-active-pages');
    pages.onfocus = () => pages.select();
    pages.onblur = savePageInput;
    pages.onkeydown = (e) => { if (e.key === 'Enter') pages.blur(); };
}

export function clearBooks() {
    pendingPages.cancel();
    unregisterFirestoreListener('books');
    currentUid = null;
    books = [];
    activeId = null;
    editId = null;
    files = new Set();
    cleaned = false;
    newFile = null;
    const list = $('books-all-list-new');
    if (list) list.innerHTML = "";
}
