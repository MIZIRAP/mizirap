// Market ekranı: A101, BİM, Migros ve ŞOK kampanyaları, aynı ürünün market fiyatları, alışveriş listesine göre öneriler.
// Veriyi market-data.js okur, eşleştirmeyi market-match.js yapar.
import "./screens/market.js";
import { db } from "./firebase-config.js";
import { addDoc, collection, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { escapeHtml, foldText, formatDate, formatLocalDateYMD, formatMoney } from "./utils.js";
import { searchProducts, unitPrice } from "./market-match.js";
import { STORES, dealsFor, fetchOffers, isLive, liveProducts, loadDeals, loadPrices, mergeItems, offersFor, titleOf } from "./market-data.js";
import { closeSheet, openSheet } from "./sheet.js";

const PAGE = 40;
// A101 kampanya sayfasını otomatik okumaya kapatmış
const A101_NOTE = `<div class="mk-empty">A101 kampanya sayfasının otomatik okunmasına izin vermiyor. Raf fiyatları Fiyat karşılaştır bölümünde, haftalık broşür A101'in kendi sayfasında.<a class="mzr-btn mzr-secondary" href="https://www.a101.com.tr/aldin-aldin" target="_blank" rel="noopener noreferrer">Aldın Aldın'ı aç</a></div>`;
let currentUid = null;
let list = [];              // alınacaklar (ürün adları)
let tab = 'deals';
let filter = 'all';         // all | mine | market kimliği
let shown = PAGE;
let run = 0;

const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const day = (ymd) => formatDate(ymd, { day: 'numeric', month: 'long' });
const isShown = () => { const el = $('view-market'); return Boolean(el) && !el.classList.contains('hidden'); };
export const unitText = (name, price) => {
    const u = unitPrice(name, price);
    return u ? `${formatMoney(u.value)}/${u.base}` : '';
};
const inList = (name) => list.some(l => foldText(l) === foldText(name));
const note = (text) => `<div class="mk-empty">${text}</div>`;

export function initMarket(uid) {
    if (!uid) return;
    currentUid = uid;
    $('market-tabs').onclick = (e) => {
        const next = e.target.closest('[data-tab]')?.dataset.tab;
        if (!next || next === tab) return;
        tab = next;
        $('market-tabs').querySelectorAll('button').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
        reset();
    };
    let typing = null;
    document.querySelector('#market-compare-modal .mzr-scrim').addEventListener('click', () => closeSheet('market-compare-modal'));
    $('market-search').oninput = () => { clearTimeout(typing); typing = setTimeout(reset, 150); };
    $('market-filters').onclick = (e) => {
        const next = e.target.closest('[data-filter]')?.dataset.filter;
        if (!next) return;
        filter = filter === next ? 'all' : next;
        reset();
    };
    $('market-list').onclick = (e) => {
        const add = e.target.closest('[data-add]');
        if (add) return addToList(add.dataset.add);
        const item = e.target.closest('[data-compare]');
        if (item) return openCompare(item.dataset.compare);
        if (e.target.closest('[data-more]')) { shown += PAGE; render(); }
        if (e.target.closest('[data-retry]')) render();
    };
}

function reset() { shown = PAGE; render(); }

document.addEventListener('viewChanged', (e) => {
    if (e.detail.viewId !== 'view-market') return unregisterFirestoreListener('market');
    if (!currentUid) return;
    registerFirestoreListener('market', onSnapshot(collection(db, "users", currentUid, "shoppingList"), snap => {
        list = snap.docs.map(d => d.data()).filter(i => !i.done).map(titleOf).filter(Boolean);
        render();
    }, err => { console.error("Alışveriş listesi alınamadı:", err); render(); }));
});

export function clearMarket() {
    unregisterFirestoreListener('market');
    currentUid = null;
    list = [];
    tab = 'deals';
    filter = 'all';
}

function addToList(name) {
    if (inList(name)) return;
    addDoc(collection(db, "users", currentUid, "shoppingList"), { title: name.slice(0, 100), done: false, createdAt: serverTimestamp() })
        .catch(err => { console.error("Ürün eklenemedi:", err); alert('Ürün eklenemedi.'); });
}

async function render() {
    if (!isShown()) return;
    const mine = ++run;
    const box = $('market-list');
    if (!box.children.length) box.innerHTML = '<div class="mk-empty"><div class="mzr-spinner"></div></div>';
    let data;
    try {
        data = await (tab === 'deals' ? loadDeals() : loadPrices());
    } catch (err) {
        console.error('Market verisi alınamadı:', err);
        if (mine !== run) return;
        box.innerHTML = note(`Market fiyatları alınamadı. İnternet bağlantını kontrol et.<button type="button" class="mzr-btn mzr-secondary" data-retry>Yeniden dene</button>`);
        return;
    }
    if (mine !== run) return;
    if (filter === 'mine' && tab !== 'deals') filter = 'all';
    drawFilters();
    const query = $('market-search').value.trim();
    if (tab === 'deals') {
        box.innerHTML = dealsHtml(data.deals, query);
        $('market-info').textContent = freshness(data);
    } else await drawPrices(data.items, query, () => mine === run && isShown());
}

function drawFilters() {
    const chips = [['all', 'Tümü'], ...(tab === 'deals' ? [['mine', 'Listemdekiler']] : []), ...Object.keys(STORES).map(s => [s, STORES[s]])];
    $('market-filters').innerHTML = chips.map(([id, name]) => `<button type="button" class="mzr-chip${filter === id ? ' is-on' : ''}" data-filter="${id}" aria-pressed="${filter === id}">${name}</button>`).join('');
}

function freshness({ at, stores }) {
    const when = (iso) => formatDate(iso, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    const late = Object.keys(stores).filter(s => !stores[s].ok).map(s => stores[s].at ? `${STORES[s]} fiyatları ${when(stores[s].at)} tarihinden` : `${STORES[s]} fiyatları alınamadı`);
    return [`Son güncelleme ${when(at)}.`, late.length ? `${late.join(', ')}.` : '', 'Mağaza fiyatı şubeye göre değişebilir.'].filter(Boolean).join(' ');
}

// ---------- Kampanyalar ----------
const discount = (d) => d.o ? Math.round((1 - d.p / d.o) * 100) : 0;

function dealTiming(d) {
    const today = formatLocalDateYMD();
    if (d.s && d.s > today) return `${day(d.s)} başlıyor`;
    if (d.e) return d.e === today ? 'Bugün bitiyor' : `${day(d.e)} son gün`;
    return d.s ? `${day(d.s)} başladı` : d.k || '';
}

function dealRow(d) {
    const off = discount(d);
    const added = inList(d.t);
    const link = /^https:\/\//.test(d.u || '') ? d.u : '';
    const body = `
        <span class="mk-pic">${/^https:\/\//.test(d.i || '') ? `<img src="${escapeHtml(d.i)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : icon('shopping_bag')}</span>
        <span class="mzr-row-label">${escapeHtml(d.t)}<small>${[STORES[d.m], dealTiming(d), d.n].filter(Boolean).map(escapeHtml).join(' · ')}</small>
            <span class="mk-price"><b>${formatMoney(d.p)}</b>${d.o ? `<s>${formatMoney(d.o)}</s>` : ''}${off > 0 ? `<em>%${off}</em>` : ''}</span></span>`;
    return `<div class="mzr-row mk-row">${link ? `<a class="mk-link" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${body}</a>` : `<div class="mk-link">${body}</div>`}
        <button type="button" class="mzr-round mk-add" data-add="${escapeHtml(d.t)}" ${added ? 'disabled' : ''} aria-label="${added ? 'Listende var' : 'Listeye ekle'}: ${escapeHtml(d.t)}">${icon(added ? 'check' : 'add')}</button></div>`;
}

function dealsHtml(deals, query) {
    let rows = filter === 'mine' ? [...new Set(list.flatMap(name => dealsFor(name, deals)))] : STORES[filter] ? deals.filter(d => d.m === filter) : deals;
    if (query) rows = searchProducts(query, rows);
    const extra = filter === 'a101' ? A101_NOTE : '';
    if (!rows.length) {
        return extra || note(query ? 'Bu aramaya uyan kampanya yok.' : filter === 'mine' ? (list.length ? 'Listendeki ürünlerde şu an kampanya yok.' : 'Alışveriş listen boş. Listene ürün ekleyince kampanyaları burada görünür.') : 'Şu an kampanya yok.');
    }
    rows = [...rows].sort((a, b) => discount(b) - discount(a));
    return extra + group(rows, dealRow);
}

function group(rows, draw) {
    return `<div class="mzr-group">${rows.slice(0, shown).map(draw).join('')}</div>${rows.length > shown ? '<button type="button" class="mzr-btn mzr-secondary" data-more>Daha fazla göster</button>' : ''}`;
}

// ---------- Fiyatlar ----------
const byPrice = (item) => Object.entries(item.p).sort((a, b) => a[1] - b[1]);

function priceRow(item) {
    const offers = byPrice(item);
    return `<div class="mzr-row mk-row"><div class="mk-link"><span class="mzr-row-label">${escapeHtml(item.t)}<small>${escapeHtml([unitText(item.t, offers[0][1]), item.c].filter(Boolean).join(' · '))}</small>
        <span class="mk-stores">${offers.map(([store, price], i) => `<span class="${offers.length > 1 && i === 0 ? 'is-best' : ''}">${STORES[store]} <b>${formatMoney(price)}</b></span>`).join('')}</span></span></div>
        <button type="button" class="mzr-round mk-add" data-add="${escapeHtml(item.t)}" ${inList(item.t) ? 'disabled' : ''} aria-label="${inList(item.t) ? 'Listende var' : 'Listeye ekle'}: ${escapeHtml(item.t)}">${icon(inList(item.t) ? 'check' : 'add')}</button></div>`;
}

function listRow(name) {
    const offers = offersFor(name);
    const best = offers?.find(o => !STORES[filter] || o.store === filter);
    const about = best ? `${STORES[filter] ? '' : 'En uygun '}${STORES[best.store]}: ${best.item.t}` : offers ? 'Eşleşen ürün bulunamadı' : 'Fiyatlara bakılıyor…';
    return `<button type="button" class="mzr-row mzr-row-btn" data-compare="${escapeHtml(name)}"><span class="mzr-row-label">${escapeHtml(name)}<small>${escapeHtml(about)}</small></span>${best ? `<span class="mzr-row-value"><span>${formatMoney(best.price)}</span></span>` : ''}${icon('chevron_right')}</button>`;
}

const LIVE_INFO = 'Raf fiyatları marketfiyati.org.tr\'den, İstanbul şubelerinden canlı alınır. Şubene göre değişebilir.';
const LIVE_DOWN = 'Canlı fiyat servisine şu an ulaşılamıyor. Yalnızca Migros ve kampanya fiyatları görünüyor.';

async function drawPrices(stored, query, current) {
    const box = $('market-list');
    if (!query) {
        const draw = () => {
            if (!current()) return;
            box.innerHTML = list.length ? `<h2 class="text-h2">Listendekiler</h2>${group(list, listRow)}`
                : note('Fiyatını merak ettiğin ürünü ara. Alışveriş listene eklediklerinin en uygun fiyatı da burada görünür.');
        };
        draw();
        await fetchOffers(list, draw);
        if (current()) $('market-info').textContent = list.length && !list.some(isLive) ? LIVE_DOWN : LIVE_INFO;
        return;
    }
    const draw = (items) => {
        const source = STORES[filter] ? items.filter(i => i.p[filter]) : items;
        // Birden çok markette satılanlar önce gelir; asıl karşılaştırılabilenler onlardır
        const rows = searchProducts(query, source).sort((a, b) => Object.keys(b.p).length - Object.keys(a.p).length || byPrice(a)[0][1] - byPrice(b)[0][1]);
        box.innerHTML = rows.length ? group(rows, priceRow) : note('Bu aramaya uyan ürün yok.');
    };
    try {
        const fresh = await liveProducts(query);
        if (!current()) return;
        draw(mergeItems(stored, fresh));
        $('market-info').textContent = LIVE_INFO;
    } catch (err) {
        console.warn('Canlı fiyat alınamadı:', err);
        if (!current()) return;
        draw(stored);
        $('market-info').textContent = LIVE_DOWN;
    }
}

// ---------- Karşılaştırma penceresi (alışveriş listesi de açar) ----------
export async function openCompare(name) {
    $('market-compare-title').textContent = name;
    const body = $('market-compare-body');
    body.innerHTML = '<div class="mk-empty"><div class="mzr-spinner"></div></div>';
    openSheet('market-compare-modal');
    try {
        const [{ deals }] = await Promise.all([loadDeals(), fetchOffers([name])]);
        if ($('market-compare-title').textContent !== name) return;
        const offers = offersFor(name) || [];
        const sales = dealsFor(name, deals).sort((a, b) => discount(b) - discount(a)).slice(0, 8);
        const missing = Object.keys(STORES).filter(s => !offers.some(o => o.store === s)).map(s => STORES[s]);
        body.innerHTML = (offers.length ? `<div class="mzr-group">${offers.map((o, i) => `<div class="mzr-row"><span class="mzr-row-label">${STORES[o.store]}${i === 0 && offers.length > 1 ? ' <em class="mk-best">En uygun</em>' : ''}<small>${escapeHtml(o.item.t)}</small></span>
                <span class="mzr-row-value mk-offer"><span>${formatMoney(o.price)}</span><small>${o.unit ? `${formatMoney(o.unit.value)}/${o.unit.base}` : ''}</small></span></div>`).join('')}</div>
                <p class="mzr-note">Ambalajlar farklı olabildiği için sıralama birim fiyata göredir.${!isLive(name) ? ` ${LIVE_DOWN}` : missing.length ? ` ${missing.join(', ')} için eşleşen ürün bulunamadı.` : ''}</p>`
            : note('Bu ada uyan ürün bulunamadı. Listeye daha kısa bir ad yazmayı dene, örneğin "süt".'))
            + (sales.length ? `<h3 class="mk-sub">Kampanyadakiler</h3><div class="mzr-group">${sales.map(d => `<div class="mzr-row"><span class="mzr-row-label">${escapeHtml(d.t)}<small>${[STORES[d.m], dealTiming(d), d.n].filter(Boolean).map(escapeHtml).join(' · ')}</small></span>
                <span class="mzr-row-value mk-offer"><span>${formatMoney(d.p)}</span>${d.o ? `<small><s>${formatMoney(d.o)}</s></small>` : ''}</span></div>`).join('')}</div>` : '');
    } catch (err) {
        console.error('Fiyatlar karşılaştırılamadı:', err);
        body.innerHTML = note('Market fiyatları alınamadı. İnternet bağlantını kontrol et.');
    }
}
