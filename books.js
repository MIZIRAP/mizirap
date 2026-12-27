import "./screens/books.js";
import { db } from "./firebase-config.js";
import { collection, onSnapshot, serverTimestamp, doc, writeBatch, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, toMillisSafe, pickActiveBook, bookSummary, getLastActiveBookId, pendingEdit } from "./utils.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { getDailySummaryRef } from "./dashboard.js";
import { openSheet, closeSheet } from "./sheet.js";
import { swipeRow } from "./swipe.js";
import { deleteWithUndo } from "./undo.js";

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

function openAdd() {
    fillForm('add', null);
    openSheet('book-add-modal');
}

function openEdit(book) {
    editId = book.id;
    fillForm('edit', book);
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
    render();
    commit(() => {}, books).catch(e => console.error(e));
}

// ---------- Görünüm ----------
function render() {
    if (!activeBook()) setActive(pickActiveBook(books, getLastActiveBookId(currentUid))?.id || null);
    renderActive();
    renderList();
}

function renderActive() {
    const book = activeBook();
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
                    <span class="material-symbols-rounded text-blue text-2xl">menu_book</span>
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
    }, (error) => console.error("Kitaplar alınamadı:", error)));
}

document.addEventListener('viewChanged', (e) => {
    pendingPages.flush();
    if (e.detail.viewId === 'view-books') startListener();
    else unregisterFirestoreListener('books');
});

export function initBooks(uid) {
    currentUid = uid;
    $('add-book-btn-new').onclick = openAdd;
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
    const list = $('books-all-list-new');
    if (list) list.innerHTML = "";
}
