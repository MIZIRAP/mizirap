// Silinen her şey için ortak "Geri al". Kayıt silinmeden önce okunur; geri alınınca aynı kimlikle, aynen yazılır.
// Hiçbir yerde ayrıca saklanmaz: bildirim kapanınca düğme, iki dakika sonra ya da oturum değişince asistanın "geri al" hakkı biter.
import { db } from "./firebase-config.js";
import { getDoc, getDocFromCache, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { settleSave } from "./utils.js";

const SHOW_MS = 7000;
const CHUNK = 400;              // tek toplu yazmanın sınırı 500
const RECENT_MS = 2 * 60_000;   // bildirim kapansa da "az öncekini geri al" denebilsin
let stack = [];                 // [{ label, undo, at }]: art arda silinenler sondan başa geri gelir
let recent = [];                // aynı kayıtlar, asistan için biraz daha uzun
let el = null;
let timer = null;

function hide() {
    clearTimeout(timer);
    stack = [];
    el?.classList.remove('is-open');
}

function show() {
    const top = stack[stack.length - 1];
    if (!top) return hide();
    if (!el) {
        el = document.createElement('button');
        el.type = 'button';
        el.className = 'mzr-undo';
        el.innerHTML = '<span class="material-symbols-rounded" aria-hidden="true">undo</span><span role="status"></span><b></b>';
        el.onclick = () => use(stack[stack.length - 1]);
    }
    placeUndo();
    el.querySelector('[role]').textContent = top.label;
    el.querySelector('b').textContent = stack.length > 1 ? `Geri al (${stack.length})` : 'Geri al';
    el.classList.add('is-open');
    clearTimeout(timer);
    timer = setTimeout(hide, SHOW_MS);
}

function drop(entry) {
    stack = stack.filter(e => e !== entry);
    recent = recent.filter(e => e !== entry);
    show();
}
function use(entry) {
    if (!entry) return;
    drop(entry);
    entry.undo();
}
/** Asistandan "geri al": en son silinen ya da eklenen kaydı geri alır ve adını döndürür; bir şey yoksa null */
export function undoLast() {
    const last = recent[recent.length - 1];
    if (!last || Date.now() - last.at > RECENT_MS) return null;
    use(last);
    return last.label;
}

/** Sohbet açıkken bildirim mesajların altındaki kendi yerinde durur; onay düğmelerini örtmez. */
export function placeUndo() {
    if (!el) return;
    const host = (document.body.classList.contains('ai-chat-open') && document.getElementById('ai-undo-slot')) || document.body;
    if (el.parentElement === host) return;
    host.appendChild(el);
    void el.offsetWidth;            // açılış geçişi kapalı konumdan başlasın
}

/** Silme zaten yapıldıysa yalnızca geri alma düğmesini gösterir. Geri çekmek için kullanılan işlevi döndürür. */
export function offerUndo(label, undo) {
    const entry = { label, undo, at: Date.now() };
    stack.push(entry);
    recent = [...recent, entry].slice(-10);
    show();
    return () => { if (recent.includes(entry) || stack.includes(entry)) drop(entry); };
}

export function clearUndo() { recent = []; hide(); }

// Yazmalar beklenmeden sıraya girer: çevrimdışıyken de ekranda hemen görünür
function commitAll(list, apply, extra) {
    const commits = [];
    for (let i = 0; i < Math.max(list.length, 1); i += CHUNK) {
        const batch = writeBatch(db);
        list.slice(i, i + CHUNK).forEach(item => apply(batch, item));
        if (i === 0) extra?.(batch);
        commits.push(batch.commit());
    }
    return Promise.all(commits);
}

/**
 * Belgeleri siler ve "Geri al" düğmesini gösterir.
 * @param {Array} targets belge referansları ya da önceden okunmuş anlık görüntüler
 * @param {object} o
 * @param {string} o.label "Kitap silindi"
 * @param {(batch) => void} [o.extra] silmeyle birlikte yazılacaklar (özet belgesi)
 * @param {(batch, data: object[]) => void} [o.undoExtra] geri almayla birlikte yazılacaklar
 * @param {(data: object[]) => void} [o.onUndo] geri alma sıraya girdikten sonra
 * @param {string} [o.errorText] verilirse hata pencerede gösterilir ve false döner; verilmezse hata fırlatılır
 */
export async function deleteWithUndo(targets, { label, extra, undoExtra, onUndo, errorText }) {
    let withdraw = () => {};
    try {
        const snaps = await Promise.all(targets.map(t => typeof t.data === 'function' ? t
            : getDocFromCache(t).catch(() => getDoc(t))));
        const kept = snaps.filter(s => s.exists()).map(s => ({ ref: s.ref, data: s.data({ serverTimestamps: 'estimate' }) }));
        const saved = commitAll(snaps, (batch, s) => batch.delete(s.ref), extra);
        withdraw = offerUndo(label, () => {
            const data = kept.map(k => k.data);
            commitAll(kept, (batch, k) => batch.set(k.ref, k.data), batch => undoExtra?.(batch, data)).catch(err => {
                console.error("Geri alınamadı:", err);
                alert("Geri alınamadı. Bağlantını kontrol et.");
            });
            onUndo?.(data);
        });
        await settleSave(saved);
        return true;
    } catch (err) {
        withdraw();
        if (!errorText) throw err;
        console.error(errorText, err);
        alert(errorText);
        return false;
    }
}
