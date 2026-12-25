import { db } from "./firebase-config.js";
import { collection, onSnapshot, serverTimestamp, addDoc, updateDoc, deleteDoc, doc, query, orderBy, limit, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml } from "./utils.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { showConfirm } from "./sheet.js";
import { makeSwipeRow } from "./swipe.js";

let items = [];
let currentUid = null;

const $ = (id) => document.getElementById(id);
const itemRef = (id) => doc(db, "users", currentUid, "shoppingList", id);
const failed = (text) => (err) => {
    console.error(text, err);
    alert(text);
};

export function initShopping(uid) {
    if (!uid) return;
    currentUid = uid;
    startListener();

    $("shopping-form").onsubmit = (e) => {
        e.preventDefault();
        const input = $("shopping-input");
        const title = input.value.trim();
        if (!title) return;
        // Alan hemen boşalır; art arda ürün yazılabilir ve çift dokunuş aynı ürünü iki kez eklemez
        input.value = "";
        addDoc(collection(db, "users", currentUid, "shoppingList"), { title, done: false, createdAt: serverTimestamp() })
            .catch(err => {
                if (!input.value) input.value = title;
                failed("Ürün eklenemedi.")(err);
            });
    };

    $("clear-shopping-btn").onclick = async () => {
        const done = items.filter(item => item.done);
        if (done.length === 0) return alert('Silinecek tamamlanmış ürün yok.');
        if (!await showConfirm(`Tamamlanan ${done.length} ürün listeden silinecek.`, { title: 'Listeyi temizle', ok: 'Temizle' })) return;
        const batch = writeBatch(db);
        done.forEach(item => batch.delete(itemRef(item.id)));
        batch.commit().catch(failed("Ürünler silinemedi."));
    };
}

function startListener() {
    if (!currentUid) return;
    const q = query(collection(db, "users", currentUid, "shoppingList"), orderBy("createdAt", "desc"), limit(100));
    registerFirestoreListener('shopping', onSnapshot(q, snap => {
        items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        render();
    }, err => console.error("Alışveriş listesi alınamadı:", err)));
}

document.addEventListener('viewChanged', (e) => {
    if (e.detail.viewId === 'view-shopping') startListener();
    else unregisterFirestoreListener('shopping');
});

export function clearShopping() {
    unregisterFirestoreListener('shopping');
    items = [];
    currentUid = null;
}

function render() {
    fill("active-shopping-list", items.filter(i => !i.done), 'shopping_cart');
    fill("completed-shopping-list", items.filter(i => i.done), 'check');
    $("shopping-empty-hint")?.classList.toggle('hidden', items.length > 0);
}

function fill(listId, rows, icon) {
    const list = $(listId);
    if (!list) return;
    list.closest('section').style.display = rows.length ? '' : 'none';
    list.replaceChildren(...rows.map(item => {
        const row = document.createElement('div');
        row.className = "relative w-full shrink-0";
        row.innerHTML = `
            <button type="button" class="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 bg-red rounded-2xl text-white flex items-center justify-center z-0" aria-label="Sil">
                <span class="material-symbols-rounded text-xl">delete</span>
            </button>
            <div class="relative flex items-center p-4 rounded-[24px] bg-page z-10 cursor-pointer w-full" style="box-shadow: var(--raised);" role="checkbox" aria-checked="${Boolean(item.done)}">
                <div class="flex items-center gap-[16px] min-w-0">
                    <div class="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style="box-shadow: var(--inset);">
                        <span class="material-symbols-rounded ${item.done ? 'text-green' : 'text-blue'} text-[20px]">${icon}</span>
                    </div>
                    <p class="font-bold text-sm break-words min-w-0 ${item.done ? 'text-ink-2 line-through' : 'text-ink'}">${escapeHtml(item.title)}</p>
                </div>
            </div>`;
        const card = row.lastElementChild;
        makeSwipeRow(card, 80);
        card.addEventListener('click', () => updateDoc(itemRef(item.id), { done: !item.done }).catch(failed("Ürün güncellenemedi.")));
        row.firstElementChild.onclick = () => deleteDoc(itemRef(item.id)).catch(failed("Ürün silinemedi."));
        return row;
    }));
}
