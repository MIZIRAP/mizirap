import "./screens/shopping.js";
import { db } from "./firebase-config.js";
import { collection, onSnapshot, serverTimestamp, addDoc, updateDoc, doc, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, formatMoney } from "./utils.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { swipeRow, swipeTabs } from "./swipe.js";
import { slideTab } from "./motion.js";
import { deleteWithUndo } from "./undo.js";
import { STORES, fetchOffers, isOnSale, loadDeals, offersFor, titleOf } from "./market-data.js";
import { checkPrices } from "./price-watch.js";

let items = [];
let currentUid = null;
let deals = [];             // yüklenemezse liste önerisiz çalışır
let loadError = false;
let loaded = false;
let drops = [];             // listede ucuzlayanlar
const SHOP_TABS = ['list', 'prices', 'deals'];
let tab = 'list';           // list | prices | deals
let market = null;          // market.js, ilk kez gerekince iner

const $ = (id) => document.getElementById(id);
const openNames = () => items.filter(i => !i.done).map(titleOf).filter(Boolean);
const itemRef = (id) => doc(db, "users", currentUid, "shoppingList", id);
const failed = (text) => (err) => {
    console.error(text, err);
    alert(text);
};

export function initShopping(uid) {
    if (!uid) return;
    currentUid = uid;

    $("shop-tabs").onclick = (e) => {
        const next = e.target.closest('[data-tab]')?.dataset.tab;
        if (next && next !== tab) openTab(next);
    };

    swipeTabs($("view-shopping"), {
        canStep: (dir) => {
            const i = SHOP_TABS.indexOf(tab) + dir;
            return i >= 0 && i < SHOP_TABS.length;
        },
        content: () => $(tab === 'list' ? 'shop-list' : 'shop-market'),
        onStep: (dir) => {
            const next = SHOP_TABS[SHOP_TABS.indexOf(tab) + dir];
            if (!next) return false;
            slideTab($("shop-tabs"), dir, () => { openTab(next); });
            return true;
        }
    });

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

/** Listem'i shopping.js, Ürünler ve Kampanyalar'ı market.js çizer */
async function openTab(next) {
    tab = next;
    $("shop-tabs").querySelectorAll('button').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
    $("shop-list").classList.toggle('hidden', tab !== 'list');
    $("shop-market").classList.toggle('hidden', tab === 'list');
    $("clear-shopping-btn").classList.toggle('hidden', tab !== 'list');
    const box = $("app-container");
    if (box) box.scrollTop = 0;
    if (tab === 'list') return market?.hideMarket();
    try {
        market ||= await window.loadMarket();
        if (tab === next) market.showMarket(tab, openNames());
    } catch (err) {
        console.error('Market açılamadı:', err);
        if (tab !== next) return;
        $("market-list").innerHTML = `<div class="mk-empty">Market fiyatları açılamadı. İnternet bağlantını kontrol et.<button type="button" class="mzr-btn mzr-secondary" data-market-retry>Yeniden dene</button></div>`;
        $("market-list").querySelector('[data-market-retry]').onclick = () => openTab(next);
    }
}

function startListener() {
    if (!currentUid) return;
    loadError = false;
    const q = query(collection(db, "users", currentUid, "shoppingList"), orderBy("createdAt", "desc"), limit(100));
    registerFirestoreListener('shopping', onSnapshot(q, snap => {
        items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        loaded = true;
        loadError = false;
        render();
        market?.setList(openNames());
        fetchOffers(openNames(), render).catch(err => console.warn('Market fiyatları alınamadı:', err));
    }, err => {
        console.error("Alışveriş listesi alınamadı:", err);
        if (!loaded) {
            loadError = true;
            render();
        }
    }));
}

document.addEventListener('viewChanged', (e) => {
    if (e.detail.viewId === 'view-shopping') {
        openTab(e.detail.tab || 'list');
        startListener();
        const uid = currentUid;
        if (uid) checkPrices(uid).then(r => { if (uid === currentUid) { drops = r.drops; render(); } }).catch(err => console.warn('Fiyat takibi çalışmadı:', err));
        loadDeals().then(data => { deals = data.deals; render(); }).catch(err => console.warn('Kampanyalar alınamadı:', err));
    }
    else {
        unregisterFirestoreListener('shopping');
        market?.hideMarket();
    }
});

export function clearShopping() {
    unregisterFirestoreListener('shopping');
    items = [];
    drops = [];
    currentUid = null;
    loaded = false;
    loadError = false;
}

/** "En uygun" satırı: dokununca marketlere göre karşılaştırma açılır */
function suggestion(title) {
    const best = offersFor(title)?.[0];
    const onSale = isOnSale(title, deals);
    const drop = drops.find(d => d.name === title);
    if (!best && !onSale && !drop) return null;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mk-hint';
    btn.innerHTML = `<span class="mk-hint-text">${best ? `${STORES[best.store]} <b>${formatMoney(best.price)}</b>` : 'Fiyatlara bak'}</span>${drop ? `<em class="mk-best">%${drop.pct} ucuzladı</em>` : onSale ? '<em class="mk-best">Kampanyada</em>' : ''}<span class="material-symbols-rounded" aria-hidden="true">chevron_right</span>`;
    btn.setAttribute('aria-label', `${title}: market fiyatlarını karşılaştır`);
    btn.onclick = (e) => {
        e.stopPropagation();
        window.openMarketCompare(title);
    };
    return btn;
}

function render() {
    const emptyHint = $("shopping-empty-hint");
    if (loadError && items.length === 0) {
        const activeList = $("active-shopping-list");
        const completedList = $("completed-shopping-list");
        if (completedList) completedList.closest('section').style.display = 'none';
        emptyHint?.classList.add('hidden');
        if (activeList) {
            activeList.closest('section').style.display = '';
            activeList.innerHTML = `<div class="st-empty"><p class="mzr-text">Alışveriş listesi yüklenemedi.</p><button type="button" class="mzr-btn mzr-secondary" data-shop-retry>Yeniden dene</button></div>`;
            activeList.querySelector('[data-shop-retry]').onclick = startListener;
        }
        return;
    }
    fill("active-shopping-list", items.filter(i => !i.done), 'shopping_cart');
    fill("completed-shopping-list", items.filter(i => i.done), 'check');
    emptyHint?.classList.toggle('hidden', items.length > 0);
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
                    <p class="font-bold text-sm break-words min-w-0 ${item.done ? 'text-ink-2 line-through' : 'text-ink'}">${escapeHtml(titleOf(item))}</p>
                </div>`;
        const hint = !item.done ? suggestion(titleOf(item)) : null;
        if (hint) card.append(hint);
        const row = swipeRow(card, {
            onDelete: () => deleteWithUndo([itemRef(item.id)], { label: 'Ürün silindi', errorText: 'Ürün silinemedi.' })
        });
        card.addEventListener('click', () => updateDoc(itemRef(item.id), { done: !item.done }).catch(failed("Ürün güncellenemedi.")));
        return row;
    }));
}
