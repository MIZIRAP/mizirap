// Sakladıkların ekranı (view-stash): not, bağlantı ve gizli kayıtlar. Kayıt: users/{uid}/stash { title, text, secret, createdAt, updatedAt }.
// Gizli kaydın içeriği yalnızca dokununca görünür ve asistana gitmez (openOnly, search.js searchRecords).
import "./screens/stash.js";
import { db } from "./firebase-config.js";
import { collection, doc, onSnapshot, serverTimestamp, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { escapeHtml, settleSave } from "./utils.js";
import { closeSheet, openSheet } from "./sheet.js";
import { deleteWithUndo } from "./undo.js";
import { buildStash, countText, hostOf, kindOf, linkOf, nameOf, pickStash } from "./stash-core.js";

const LISTENER = 'stash_all', SHOW_MS = 20_000, FIND_FROM = 5;
const $ = (id) => document.getElementById(id);
const icon = (n) => `<span class="material-symbols-rounded" aria-hidden="true">${n}</span>`;
const visible = () => !$('view-stash').classList.contains('hidden');
let uid = null, items = [], loaded = false, filter = 'all', query = '', shown = null, hideTimer = 0, editId = null, bound = false, tiniModule = null, tini = null, known = new Set();

// ---------- Pano ----------
function cardHtml(i) {
    const kind = kindOf(i), name = nameOf(i), open = shown === i.id, text = String(i.text || ''), link = kind === 'link' ? linkOf(text) : '', act = (k, ic, label) => `<button type="button" data-${k} aria-label="${escapeHtml(`${name}: ${label}`)}">${icon(ic)}</button>`;
    if (kind === 'secret' && !open) return `<article class="stash-card is-secret" data-id="${escapeHtml(i.id)}"><button type="button" class="stash-main" data-show aria-label="${escapeHtml(name)}: gizli, görmek için dokun"><b>${escapeHtml(name)}</b><i aria-hidden="true">••••••••</i></button><div class="stash-acts"><span>${icon('lock')}</span>${act('copy', 'content_copy', 'kopyala')}</div></article>`;
    const long = !i.title && name.endsWith('...') && !text.startsWith(name);      // başlıksız uzun not: kırpılmış ad yerine metnin kendisi
    // Başlık ilk satırdan geldiyse metinde bir daha yazılmaz
    const rest = i.title ? text : kind === 'link' && !/\s/.test(text.trim()) ? text.trim().replace(/^https?:\/\/(www\.)?/, '') : text === name ? '' : text.startsWith(name) ? text.slice(name.length).trim() : text;
    return `<article class="stash-card is-${kind}${open ? ' is-open' : ''}" data-id="${escapeHtml(i.id)}"><button type="button" class="stash-main" data-edit aria-label="${escapeHtml(name)}: düzenle">${long ? `<small class="is-long">${escapeHtml(text)}</small>` : `<b>${escapeHtml(name)}</b>${rest ? `<small>${escapeHtml(rest)}</small>` : ''}`}</button><div class="stash-acts">${link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(hostOf(link))} sitesini aç">${icon('north_east')}</a>` : open ? act('hide', 'visibility_off', 'gizle') : '<span></span>'}${act('copy', 'content_copy', 'kopyala')}</div></article>`;
}
function render() {
    if (!$('stash-board')) return;
    $('stash-count').textContent = loaded ? items.length : '';
    $('stash-line').textContent = loaded ? countText(items) : 'Yükleniyor...';
    $('stash-find').classList.toggle('hidden', items.length < FIND_FROM);
    if (items.length < FIND_FROM) { filter = 'all'; query = ''; $('stash-search').value = ''; }
    $('stash-filters').querySelectorAll('[data-filter]').forEach(b => { const on = b.dataset.filter === filter; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
    const box = $('stash-board'), list = pickStash(items, filter, query);
    if (!loaded) { box.innerHTML = ''; return; }
    if (!items.length) { box.innerHTML = `<div class="day-empty"><p>Wifi adı, kargo kodu, sonra okunacak bir bağlantı ya da aklına gelen bir fikir. Yaz, burada dursun.</p><button type="button" class="mzr-btn mzr-primary" data-new>İlk kaydını ekle</button></div>`; return; }
    if (!list.length) { box.innerHTML = '<p class="mzr-text lib-none">Burada kayıt yok.</p>'; return; }
    // Yeniler üstte, soldan sağa: sırayla iki sütuna dağıtılır
    box.innerHTML = `<div class="stash-cols">${[0, 1].map(c => `<div>${list.filter((_, n) => n % 2 === c).map(cardHtml).join('')}</div>`).join('')}</div>`;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let n = 0;
    for (const i of list) if (!known.has(i.id)) box.querySelector(`[data-id="${CSS.escape(i.id)}"]`).animate([{ opacity: 0, transform: 'translateY(18px) scale(0.92)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: Math.min(n++, 8) * 35, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' });
    known = new Set(items.map(i => i.id));
}
/** Gizli kayıt açılınca Tını gözlerini kapatır; 20 saniye sonra ya da ekrandan çıkınca yeniden kapanır */
function reveal(id) {
    clearTimeout(hideTimer);
    if (shown === id) return;
    shown = id;
    tini?.state(id ? 'shy' : 'idle');
    render();
    if (!id) return;
    hideTimer = setTimeout(() => reveal(null), SHOW_MS);
    const card = $('stash-board').querySelector(`[data-id="${CSS.escape(id)}"]`);
    card?.querySelector('small')?.animate([{ filter: 'blur(9px)', opacity: 0.3 }, { filter: 'blur(0)', opacity: 1 }], { duration: 280, easing: 'ease-out' });
    card?.querySelector('.stash-main').focus({ preventScroll: true });
}
async function copy(item, btn) {
    try { await navigator.clipboard.writeText(item.text); } catch (err) { console.warn('Kopyalanamadı:', err); alert('Kopyalanamadı. Kaydı açıp metni elle seçebilirsin.'); return; }
    btn.innerHTML = icon('check');
    btn.classList.add('is-done');
    if (!item.secret) tini?.hop();
    setTimeout(() => { btn.innerHTML = icon('content_copy'); btn.classList.remove('is-done'); }, 1400);
}

// ---------- Form ----------
const markShy = () => { for (const el of [$('stash-text'), $('stash-secret')]) el.toggleAttribute('data-shy', $('stash-secret').checked); };      // cling.js okur
export function openForm(item = null) {
    editId = item?.id || null;
    $('stash-modal-title').textContent = item ? 'Kaydı Düzenle' : 'Yeni Kayıt';
    $('stash-text').value = item?.text || '';
    $('stash-title').value = item?.title || '';
    $('stash-secret').checked = item ? Boolean(item.secret) : filter === 'secret';
    $('stash-delete').classList.toggle('hidden', !item);
    markShy();
    openSheet('stash-modal');
}
async function save() {
    const btn = $('stash-save');
    if (btn.disabled || !uid) return;
    let data;
    try { data = buildStash({ title: $('stash-title').value, text: $('stash-text').value, secret: $('stash-secret').checked }); } catch (err) { alert(err.message); return; }
    btn.disabled = true;
    try {
        const col = collection(db, 'users', uid, 'stash'), ref = editId ? doc(col, editId) : doc(col), batch = writeBatch(db);
        batch.set(ref, { ...data, ...(editId ? {} : { createdAt: serverTimestamp() }), updatedAt: serverTimestamp() }, { merge: true });
        await settleSave(batch.commit());
        const fresh = !editId;
        closeSheet('stash-modal');
        reveal(null);
        if (fresh) setTimeout(() => { tini?.hop(); tini?.notes(3); }, 420);
    } catch (err) { console.error('Kayıt saklanamadı:', err); alert('Kaydedilemedi.'); } finally { btn.disabled = false; }
}
function remove() {
    if (!editId || !uid) return;
    const ref = doc(db, 'users', uid, 'stash', editId);
    closeSheet('stash-modal');
    deleteWithUndo([ref], { label: 'Kayıt silindi', errorText: 'Kayıt silinemedi.' });
}

// ---------- Tını ----------
function placeTini() { const W = $('stash-tini')?.clientWidth; if (W) tini?.spot({ x: W - 74, base: 40, s: W < 300 ? 40 : 46 }); }
async function showStage() {
    if (tini || navigator.connection?.saveData) return;
    try {
        tiniModule = await import('./tini.js');
        if (tini || !uid || !visible()) return;
        tini = tiniModule.mount($('stash-tini'), { pose: 'seat' });
        placeTini();
    } catch (err) { console.warn('Tını açılamadı:', err); }
}
function leave() { reveal(null); tini?.release(); tini = null; }

function bind() {
    if (bound) return;
    bound = true;
    $('stash-add').onclick = () => openForm();
    $('stash-save').onclick = save;
    $('stash-delete').onclick = remove;
    $('stash-tap').onclick = () => tiniModule?.tapTini();
    $('stash-secret').addEventListener('input', markShy);
    $('stash-search').addEventListener('input', (e) => { query = e.target.value; render(); });
    $('stash-filters').onclick = (e) => { const f = e.target.closest('[data-filter]')?.dataset.filter; if (f) { filter = f; shown = null; tini?.state('idle'); render(); } };
    $('stash-board').onclick = (e) => {
        const b = e.target.closest('button'), item = items.find(i => i.id === e.target.closest('[data-id]')?.dataset.id);
        if (!b) return;
        if ('new' in b.dataset) openForm();
        else if (!item) return;
        else if ('show' in b.dataset) reveal(item.id);
        else if ('hide' in b.dataset) reveal(null);
        else if ('copy' in b.dataset) copy(item, b);
        else if ('edit' in b.dataset) openForm(item);
    };
    $('stash-modal').querySelector('.mzr-scrim').addEventListener('click', () => closeSheet('stash-modal'));
    document.addEventListener('viewChanged', (e) => { if (e.detail?.viewId === 'view-stash') { render(); showStage(); } else leave(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) reveal(null); });
    new ResizeObserver(placeTini).observe($('stash-tini'));
}
/** Aramadan gelince: gizli olan açılmaz, yalnızca ekranı gösterilir */
export function openItem(id) {
    if (!loaded) return false;
    const item = items.find(i => i.id === id);
    if (item && !item.secret) openForm(item);
}
export function initStash(id) {
    uid = id;
    bind();
    render();
    showStage();
    registerFirestoreListener(LISTENER, onSnapshot(collection(db, 'users', uid, 'stash'), snap => {
        items = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })).sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        loaded = true;
        if (shown && !items.some(i => i.id === shown)) { shown = null; tini?.state('idle'); }
        render();
    }, err => {
        console.error('Saklananlar okunamadı:', err);
        if (!loaded) { $('stash-line').textContent = ''; $('stash-board').innerHTML = '<p class="mzr-text lib-none">Kayıtların okunamadı. İnternet bağlantını kontrol edip ekranı yeniden aç.</p>'; }
    }));
}
export function clearStash() {
    unregisterFirestoreListener(LISTENER);
    clearTimeout(hideTimer);
    tini?.release(); tini = null;
    uid = null; items = []; loaded = false; shown = null; filter = 'all'; query = ''; editId = null; known = new Set();
    for (const el of ['stash-text', 'stash-title', 'stash-search']) $(el).value = '';
    $('stash-board').innerHTML = '';
}
