// Silinen her şey için ortak "Geri al". Kayıt silinmeden önce okunur; geri alınınca aynı kimlikle, aynen yazılır.
// Hiçbir yerde ayrıca saklanmaz: bildirim kapanınca ya da oturum değişince geri alma hakkı biter.
import { db } from "./firebase-config.js";
import { getDoc, getDocFromCache, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { settleSave } from "./utils.js";

const SHOW_MS = 7000;
const CHUNK = 400;              // tek toplu yazmanın sınırı 500
let stack = [];                 // [{ label, undo }]: art arda silinenler sondan başa geri gelir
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
        el.onclick = () => {
            const last = stack.pop();
            show();
            last?.undo();
        };
    }
    placeUndo();
    el.querySelector('[role]').textContent = top.label;
    el.querySelector('b').textContent = stack.length > 1 ? `Geri al (${stack.length})` : 'Geri al';
    el.classList.add('is-open');
    clearTimeout(timer);
    timer = setTimeout(hide, SHOW_MS);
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
    const entry = { label, undo };
    stack.push(entry);
    show();
    return () => {
        if (!stack.includes(entry)) return;
        stack = stack.filter(e => e !== entry);
        show();
    };
}

export const clearUndo = hide;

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
