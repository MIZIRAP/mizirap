import "./screens/shopping.js";
import { db } from "./firebase-config.js";
import { collection, onSnapshot, serverTimestamp, addDoc, updateDoc, doc, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, formatMoney } from "./utils.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { swipeRow } from "./swipe.js";
import { deleteWithUndo } from "./undo.js";
import { STORES, dealsFor, loadDeals, loadPrices, titleOf } from "./market-data.js";
import { compareStores } from "./market-match.js";

let items = [];
let currentUid = null;
let market = null;          // { items, deals }; yüklenemezse liste önerisiz çalışır

const $ = (id) => document.getElementById(id);
const itemRef = (id) => doc(db, "users", currentUid, "shoppingList", id);
const failed = (text) => (err) => {
    console.error(text, err);
    alert(text);
};

export function initShopping(uid) {
    if (!uid) return;
    currentUid = uid;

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

    $("clear-shopping-btn").onclick = () => {
        const done = items.filter(item => item.done);
        if (done.length === 0) return alert('Silinecek tamamlanmış ürün yok.');
        deleteWithUndo(done.map(item => itemRef(item.id)), { label: `${done.length} ürün silindi`, errorText: 'Ürünler silinemedi.' });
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
    if (e.detail.viewId === 'view-shopping') {
        startListener();
        Promise.all([loadPrices(), loadDeals()]).then(([prices, { deals }]) => { market = { items: prices.items, deals }; render(); })
            .catch(err => console.warn('Market fiyatları alınamadı:', err));
    }
    else unregisterFirestoreListener('shopping');
});

export function clearShopping() {
    unregisterFirestoreListener('shopping');
    items = [];
    currentUid = null;
}

/** "En uygun" satırı: dokununca marketlere göre karşılaştırma açılır */
function suggestion(title) {
    const best = compareStores(title, market.items)[0];
    const onSale = dealsFor(title, market.deals).length > 0;
    if (!best && !onSale) return null;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mk-hint';
    btn.innerHTML = `<span class="mk-hint-text">${best ? `${STORES[best.store]} <b>${formatMoney(best.price)}</b>` : 'Fiyatlara bak'}</span>${onSale ? '<em class="mk-best">Kampanyada</em>' : ''}<span class="material-symbols-rounded" aria-hidden="true">chevron_right</span>`;
    btn.setAttribute('aria-label', `${title}: market fiyatlarını karşılaştır`);
    btn.onclick = (e) => {
        e.stopPropagation();
        window.openMarketCompare(title);
    };
    return btn;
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
        const card = document.createElement('div');
        card.className = 'flex flex-wrap items-center p-4 rounded-2xl bg-page cursor-pointer w-full';
        card.style.boxShadow = 'var(--raised)';
        card.setAttribute('role', 'checkbox');
        card.setAttribute('aria-checked', String(Boolean(item.done)));
        card.innerHTML = `
                <div class="flex items-center gap-[16px] min-w-0">
                    <div class="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style="box-shadow: var(--inset);">
                        <span class="material-symbols-rounded ${item.done ? 'text-green' : 'text-blue'} text-[20px]">${icon}</span>
                    </div>
                    <p class="font-bold text-sm break-words min-w-0 ${item.done ? 'text-ink-2 line-through' : 'text-ink'}">${escapeHtml(item.title)}</p>
                </div>`;
        const hint = market && !item.done ? suggestion(titleOf(item)) : null;
        if (hint) card.append(hint);
        const row = swipeRow(card, {
            onDelete: () => deleteWithUndo([itemRef(item.id)], { label: 'Ürün silindi', errorText: 'Ürün silinemedi.' })
        });
        card.addEventListener('click', () => updateDoc(itemRef(item.id), { done: !item.done }).catch(failed("Ürün güncellenemedi.")));
        return row;
    }));
}
