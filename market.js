// Market ekranı: A101, BİM, Migros ve ŞOK kampanyaları, aynı ürünün market fiyatları, alışveriş listesine göre öneriler.
// Veriyi market-data.js okur, eşleştirmeyi market-match.js yapar.
import "./screens/market.js";
import { db } from "./firebase-config.js";
import { addDoc, collection, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { escapeHtml, foldText, formatDate, formatLocalDateYMD, formatMoney } from "./utils.js";
import { searchProducts, unitPrice } from "./market-match.js";
import { SCAN, SCAN_PAGES, STORES, bargainsOf, dealsFor, fetchOffers, isLive, liveProducts, loadCategories, loadDeals, loadPrices, loadPlace, loadShelf, mergeItems, offersFor, savePlace, searchPlaces, searchReady, shelfOf, storeUrl, titleOf } from "./market-data.js";
import { checkPrices, dropText } from "./price-watch.js";
import { closeSheet, openSheet } from "./sheet.js";

const PAGE = 40;
// A101 kampanya sayfasını otomatik okumaya kapatmış; bunun yerine raf fiyatı öbürlerinden ucuz olan ürünler gösterilir.
// Her dokunuşta birkaç kategori taranır ki servise bir anda çok istek gitmesin.
const SCAN_STEP = 3;
const A101_LINK = `<a class="mzr-btn mzr-secondary" href="https://www.a101.com.tr/aldin-aldin" target="_blank" rel="noopener noreferrer">A101 broşürünü aç</a>`;
let currentUid = null;
let drops = [];             // listede ucuzlayanlar
let list = [];              // alınacaklar (ürün adları)
let tab = 'prices';
let place = null;           // açık kategori: { name, parts, part }
let scanned = SCAN_STEP;    // A101 için taranan kategori sayısı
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
        place = null;
        $('market-tabs').querySelectorAll('button').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
        reset();
    };
    let typing = null;
    $('market-place').onclick = openPlace;
    document.querySelector('#market-place-modal .mzr-scrim').addEventListener('click', () => closeSheet('market-place-modal'));
    let looking = null;
    $('market-place-search').oninput = () => { clearTimeout(looking); looking = setTimeout(findPlaces, 350); };
    $('market-place-body').onclick = (e) => {
        const i = e.target.closest('[data-place]')?.dataset.place;
        if (i !== undefined) choosePlace(placeHits[i]);
        else if (e.target.closest('[data-place-here]')) useLocation(e.target.closest('button'));
        else if (e.target.closest('[data-place-reset]')) choosePlace(null);
    };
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
        if (add) { if (add.disabled) return; add.disabled = true; return addToList(add.dataset.add, add); }
        const item = e.target.closest('[data-compare]');
        if (item) return openCompare(item.dataset.compare);
        const category = e.target.closest('[data-category]')?.dataset.category;
        if (category !== undefined) return openCategory(category);
        const part = e.target.closest('[data-part-name]')?.dataset.partName;
        if (part) { place = { ...place, part }; return render(); }
        if (e.target.closest('[data-shelf]')) return drawShelf(currentRun(), true);
        if (e.target.closest('[data-scan]')) { scanned += SCAN_STEP; return render(); }
        if (e.target.closest('[data-more]')) { shown += PAGE; render(); }
        if (e.target.closest('[data-retry]')) render();
    };
}

// ---------- Şube konumu ----------
let placeHits = [];
let placeRun = 0;
async function openPlace() {
    $('market-place-search').value = '';
    placeHits = [];
    drawPlaces();
    openSheet('market-place-modal');
}
async function drawPlaces(message = '') {
    const mine = ++placeRun;
    const now = await loadPlace(currentUid).catch(() => null);
    if (mine !== placeRun) return;
    $('market-place-body').innerHTML = (message ? note(message) : placeHits.length
        ? `<div class="mzr-group">${placeHits.map((p, i) => `<button type="button" class="mzr-row mzr-row-btn" data-place="${i}"><span class="mzr-row-label">${escapeHtml(p.label)}</span>${icon('chevron_right')}</button>`).join('')}</div>`
        : `<p class="mzr-note">Şu an: ${escapeHtml(now?.label || near)}. Mahalle, semt ya da ilçe adını yaz.</p>`)
        + `<div class="mk-place-acts"><button type="button" class="mzr-btn mzr-secondary" data-place-here>${icon('my_location')}Konumumu kullan</button>${now?.chosen ? '<button type="button" class="mzr-btn mzr-secondary" data-place-reset>İstanbul merkezine dön</button>' : ''}</div>`;
}
async function findPlaces() {
    const words = $('market-place-search').value.trim();
    placeHits = [];
    if (words.length < 3) return drawPlaces();
    try {
        const hits = await searchPlaces(words);
        if (words !== $('market-place-search').value.trim()) return;
        placeHits = hits;
        drawPlaces(hits.length ? '' : 'Bu adla bir yer bulunamadı. İlçe adıyla dene.');
    } catch (err) {
        console.warn('Yer aranamadı:', err);
        drawPlaces('Yer araması şu an yanıt vermiyor. Konumunu kullanabilirsin.');
    }
}
function useLocation(btn) {
    if (!navigator.geolocation) return drawPlaces('Bu cihaz konum bilgisi vermiyor. Yer adını yaz.');
    btn.disabled = true;
    navigator.geolocation.getCurrentPosition(p => choosePlace({ label: 'Konumun', latitude: p.coords.latitude, longitude: p.coords.longitude }),
        () => drawPlaces('Konum alınamadı. İzin vermediysen yer adını yazarak seçebilirsin.'), { maximumAge: 600_000, timeout: 15_000 });
}
async function choosePlace(p) {
    try {
        showNear((await savePlace(currentUid, p)).label);
        closeSheet('market-place-modal');
        render();
    } catch (err) {
        console.error('Konum kaydedilemedi:', err);
        drawPlaces('Konum kaydedilemedi. İnternet bağlantını kontrol et.');
    }
}

const currentRun = () => { const mine = run; return () => mine === run && isShown(); };

async function openCategory(name) {
    if (!name) { place = null; return render(); }
    const found = (await loadCategories().catch(() => [])).find(c => c.name === name);
    if (!found) return;
    place = { ...found, part: found.parts[0] };
    window.scrollTo(0, 0);
    render();
}

function reset() { shown = PAGE; render(); }

document.addEventListener('viewChanged', (e) => {
    if (e.detail.viewId !== 'view-market') return unregisterFirestoreListener('market');
    if (!currentUid) return;
    loadPlace(currentUid).then(p => showNear(p.label)).catch(() => {});
    checkPrices(currentUid).then(r => { drops = r.drops; if (r.drops.length) render(); }).catch(err => console.warn('Fiyat takibi çalışmadı:', err));
    registerFirestoreListener('market', onSnapshot(collection(db, "users", currentUid, "shoppingList"), snap => {
        list = snap.docs.map(d => d.data()).filter(i => !i.done).map(titleOf).filter(Boolean);
        render();
    }, err => { console.error("Alışveriş listesi alınamadı:", err); render(); }));
});

export function clearMarket() {
    unregisterFirestoreListener('market');
    currentUid = null;
    list = [];
    drops = [];
    tab = 'prices';
    place = null;
    scanned = SCAN_STEP;
    filter = 'all';
}

function addToList(name, btn) {
    if (inList(name)) return;
    list = [...list, name];
    addDoc(collection(db, "users", currentUid, "shoppingList"), { title: name.slice(0, 100), done: false, createdAt: serverTimestamp() })
        .catch(err => {
            console.error("Ürün eklenemedi:", err);
            list = list.filter(l => foldText(l) !== foldText(name));
            if (btn) btn.disabled = false;
            render();
            alert('Ürün eklenemedi.');
        });
}

async function render() {
    if (!isShown()) return;
    const mine = ++run;
    const box = $('market-list');
    if (!box.children.length) box.innerHTML = '<div class="mk-empty"><div class="mzr-spinner"></div></div>';
    let data;
    try {
        data = await (tab === 'deals' ? loadDeals() : loadPrices().catch(err => { console.warn('Toplanmış fiyatlar alınamadı:', err); return { items: [] }; }));
    } catch (err) {
        console.error('Market verisi alınamadı:', err);
        if (mine !== run) return;
        box.innerHTML = note(`Market fiyatları alınamadı. İnternet bağlantını kontrol et.<button type="button" class="mzr-btn mzr-secondary" data-retry>Yeniden dene</button>`);
        return;
    }
    if (mine !== run) return;
    if (filter === 'mine' && tab !== 'deals') filter = 'all';
    drawFilters();
    if (data.items) searchReady(data.items);
    const query = $('market-search').value.trim();
    if (tab === 'deals' && filter === 'a101' && !query) await drawBargains(() => mine === run && isShown());
    else if (tab === 'deals') {
        box.innerHTML = dealsHtml(data.deals, query);
        $('market-info').textContent = freshness(data);
    } else if (!query && place) await drawShelf(() => mine === run && isShown());
    else await drawPrices(data.items, query, () => mine === run && isShown());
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

const picture = (src) => `<span class="mk-pic">${/^https:\/\//.test(src || '') ? `<img src="${escapeHtml(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : icon('shopping_bag')}</span>`;

function dealRow(d) {
    const off = discount(d);
    const added = inList(d.t);
    const link = /^https:\/\//.test(d.u || '') ? d.u : '';
    const body = `
        ${picture(d.i)}
        <span class="mzr-row-label">${escapeHtml(d.t)}<small>${[STORES[d.m], dealTiming(d), d.n].filter(Boolean).map(escapeHtml).join(' · ')}</small>
            <span class="mk-price"><b>${formatMoney(d.p)}</b>${d.o ? `<s>${formatMoney(d.o)}</s>` : ''}${off > 0 ? `<em>%${off}</em>` : ''}</span></span>`;
    return `<div class="mzr-row mk-row">${link ? `<a class="mk-link" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${body}</a>` : `<div class="mk-link">${body}</div>`}
        <button type="button" class="mzr-round mk-add" data-add="${escapeHtml(d.t)}" ${added ? 'disabled' : ''} aria-label="${added ? 'Listende var' : 'Listeye ekle'}: ${escapeHtml(d.t)}">${icon(added ? 'check' : 'add')}</button></div>`;
}

function dealsHtml(deals, query) {
    let rows = filter === 'mine' ? [...new Set(list.flatMap(name => dealsFor(name, deals)))] : STORES[filter] ? deals.filter(d => d.m === filter) : deals;
    const found = query ? searchProducts(query, rows) : null;
    if (found) rows = found.main;
    if (!rows.length) {
        return note(filter === 'a101' ? 'A101 kampanyaları aranamıyor. Ürünü Tüm ürünler bölümünde ara.' : query ? 'Bu aramaya uyan kampanya yok.' : filter === 'mine' ? (list.length ? 'Listendeki ürünlerde şu an kampanya yok.' : 'Alışveriş listen boş. Listene ürün ekleyince kampanyaları burada görünür.') : 'Şu an kampanya yok.');
    }
    rows = [...rows].sort((a, b) => (found ? (found.score.get(b) || 0) - (found.score.get(a) || 0) : 0) || discount(b) - discount(a));
    return group(rows, dealRow);
}

function group(rows, draw) {
    return `<div class="mzr-group">${rows.slice(0, shown).map(draw).join('')}</div>${rows.length > shown ? '<button type="button" class="mzr-btn mzr-secondary" data-more>Daha fazla göster</button>' : ''}`;
}

// ---------- Fiyatlar ----------
const byPrice = (item) => Object.entries(item.p).sort((a, b) => a[1] - b[1]);

const outside = (url) => `href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"`;
const webUrl = (item) => `https://www.google.com/search?q=${encodeURIComponent(`BİM ${item.t}`)}`;
/** Satırın açacağı sayfa: seçili market, yoksa sitesi olan en ucuz market. Yalnızca BİM'de varsa web araması. */
function rowUrl(item) {
    if (STORES[filter] && storeUrl(filter, item)) return { store: STORES[filter], url: storeUrl(filter, item) };
    const hit = byPrice(item).find(([s]) => storeUrl(s, item));
    return hit && filter !== 'bim' ? { store: STORES[hit[0]], url: storeUrl(hit[0], item) } : { store: 'Google', url: webUrl(item) };
}
// Bağlantı satırı kaplar; market adları ayrıca kendi sayfasını açar
const rowLink = (item, { store, url } = rowUrl(item)) => `<a class="mk-go" ${outside(url)} aria-label="${escapeHtml(item.t)}, ${store} sitesinde aç"></a>`;
const storeTag = (item, store, price, best) => {
    const url = storeUrl(store, item), body = `${STORES[store]} <b>${formatMoney(price)}</b>`;
    return url ? `<a class="${best ? 'is-best' : ''}" ${outside(url)}>${body}</a>` : `<span class="${best ? 'is-best' : ''}">${body}</span>`;
};

function priceRow(item) {
    const offers = byPrice(item);
    return `<div class="mzr-row mk-row">${rowLink(item)}<div class="mk-link">${picture(item.i)}<span class="mzr-row-label">${escapeHtml(item.t)}<small>${escapeHtml([unitText(item.t, offers[0][1]), item.c].filter(Boolean).join(' · '))}</small>
        <span class="mk-stores">${offers.map(([store, price], i) => storeTag(item, store, price, offers.length > 1 && i === 0)).join('')}</span></span></div>
        <button type="button" class="mzr-round mk-add" data-add="${escapeHtml(item.t)}" ${inList(item.t) ? 'disabled' : ''} aria-label="${inList(item.t) ? 'Listende var' : 'Listeye ekle'}: ${escapeHtml(item.t)}">${icon(inList(item.t) ? 'check' : 'add')}</button></div>`;
}

function listRow(name) {
    const offers = offersFor(name);
    const best = offers?.find(o => !STORES[filter] || o.store === filter);
    const about = best ? `${STORES[filter] ? '' : 'En uygun '}${STORES[best.store]}: ${best.item.t}` : offers ? 'Eşleşen ürün bulunamadı' : 'Fiyatlara bakılıyor…';
    return `<button type="button" class="mzr-row mzr-row-btn" data-compare="${escapeHtml(name)}"><span class="mzr-row-label">${escapeHtml(name)}<small>${escapeHtml(about)}</small></span>${best ? `<span class="mzr-row-value"><span>${formatMoney(best.price)}</span></span>` : ''}${icon('chevron_right')}</button>`;
}

let near = 'İstanbul (Fatih)';     // fiyatların alındığı yer
const showNear = (label) => { near = label; $('market-place-name').textContent = label; };
const liveInfo = () => `Raf fiyatları marketfiyati.org.tr'den canlı alınır: ${near} çevresindeki şubeler.`;
const LIVE_DOWN = 'Canlı fiyat servisine şu an ulaşılamıyor. Yalnızca Migros ve kampanya fiyatları görünüyor.';

const categoriesHtml = (cats) => !cats ? '<div class="mk-empty"><div class="mzr-spinner"></div></div>'
    : cats.length ? `<h2 class="text-h2">Kategoriler</h2><div class="mzr-group">${cats.map(c => `<button type="button" class="mzr-row mzr-row-btn" data-category="${escapeHtml(c.name)}"><span class="mzr-row-label">${escapeHtml(c.name)}<small>${escapeHtml(c.parts.slice(0, 4).join(', '))}</small></span>${icon('chevron_right')}</button>`).join('')}</div>`
        : note('Kategoriler alınamadı. İnternet bağlantını kontrol et.<button type="button" class="mzr-btn mzr-secondary" data-retry>Yeniden dene</button>');

/** Kategorideki ürünler. `more` sıradaki ürünleri ister; market seçiliyse ekranda yeterince ürün olana dek yükler. */
async function drawShelf(current, more = false) {
    const box = $('market-list');
    const { name, parts, part } = place;
    const visible = () => shelfOf(part).items.filter(i => !STORES[filter] || i.p[filter]);
    const draw = (failed) => {
        if (!current()) return;
        const strip = box.querySelector('.mk-parts')?.scrollLeft || 0;
        const rows = visible(), { done } = shelfOf(part);
        box.innerHTML = `<button type="button" class="mk-back" data-category="">${icon('chevron_left')}Kategoriler</button><h2 class="text-h2">${escapeHtml(name)}</h2>
            <div class="mzr-chips is-scroll mk-parts">${parts.map(p => `<button type="button" class="mzr-chip${p === part ? ' is-on' : ''}" data-part-name="${escapeHtml(p)}" aria-pressed="${p === part}">${escapeHtml(p)}</button>`).join('')}</div>
            ${rows.length ? `<div class="mzr-group">${rows.map(priceRow).join('')}</div>` : ''}
            ${failed ? note('Fiyatlar alınamadı. İnternet bağlantını kontrol et.<button type="button" class="mzr-btn mzr-secondary" data-shelf>Yeniden dene</button>')
                : !done ? (loading ? '<div class="mk-empty"><div class="mzr-spinner"></div></div>' : '<button type="button" class="mzr-btn mzr-secondary" data-shelf>Daha fazla göster</button>')
                    : rows.length ? '' : note('Bu kategoride ürün yok.')}`;
        box.querySelector('.mk-parts').scrollLeft = strip;
        $('market-info').textContent = liveInfo();
    };
    let loading = true;
    const goal = (more ? visible().length : 0) + 15;
    draw();
    try {
        while (current() && !shelfOf(part).done && visible().length < goal) await loadShelf(part);
        loading = false;
        draw();
    } catch (err) {
        console.warn('Kategori alınamadı:', err);
        draw(true);
    }
}

// ---------- A101 fırsatları ----------
function bargainRow({ item, price, store, other }) {
    const added = inList(item.t);
    return `<div class="mzr-row mk-row">${rowLink(item, { store: 'A101', url: storeUrl('a101', item) })}<div class="mk-link">${picture(item.i)}<span class="mzr-row-label">${escapeHtml(item.t)}<small>En yakın fiyat ${STORES[store]}: ${formatMoney(other)}</small>
        <span class="mk-price"><b>${formatMoney(price)}</b><em>%${Math.round((1 - price / other) * 100)} ucuz</em></span></span></div>
        <button type="button" class="mzr-round mk-add" data-add="${escapeHtml(item.t)}" ${added ? 'disabled' : ''} aria-label="${added ? 'Listende var' : 'Listeye ekle'}: ${escapeHtml(item.t)}">${icon(added ? 'check' : 'add')}</button></div>`;
}

async function drawBargains(current) {
    const box = $('market-list');
    const parts = SCAN.slice(0, scanned);
    let loading = true, failed = 0;
    const draw = () => {
        if (!current()) return;
        const rows = parts.flatMap(p => bargainsOf('a101', shelfOf(p).items)).sort((a, b) => a.price / a.other - b.price / b.other);
        box.innerHTML = `${rows.length ? `<div class="mzr-group">${rows.map(bargainRow).join('')}</div>` : loading ? '' : note(failed === parts.length ? 'Fiyatlar alınamadı. İnternet bağlantını kontrol et.<button type="button" class="mzr-btn mzr-secondary" data-retry>Yeniden dene</button>' : 'Taranan kategorilerde A101 öbürlerinden belirgin ucuz değil.')}
            ${loading ? '<div class="mk-empty"><div class="mzr-spinner"></div>Fiyatlar karşılaştırılıyor</div>' : scanned < SCAN.length ? '<button type="button" class="mzr-btn mzr-secondary" data-scan>Başka kategorilere de bak</button>' : ''}${A101_LINK}`;
        $('market-info').textContent = "A101'in öbür marketlerden en az %10 ucuz sattığı ürünler. Fiyatlar marketfiyati.org.tr'den canlı gelir.";
    };
    draw();
    for (const part of parts) {
        try {
            while (current() && !shelfOf(part).done && shelfOf(part).page < SCAN_PAGES) { await loadShelf(part); draw(); }
        } catch (err) { console.warn('Kategori taranamadı:', err); failed++; }
    }
    loading = false;
    draw();
}

async function drawPrices(stored, query, current) {
    const box = $('market-list');
    if (!query) {
        const draw = () => {
            if (!current()) return;
            const cheaper = drops.filter(d => inList(d.name));
            box.innerHTML = (cheaper.length ? `<h2 class="text-h2">Ucuzlayanlar</h2><div class="mzr-group">${cheaper.map(d => `<button type="button" class="mzr-row mzr-row-btn" data-compare="${escapeHtml(d.name)}"><span class="mzr-row-label">${escapeHtml(dropText(d))}<small>${escapeHtml(d.title)}</small></span>${icon('chevron_right')}</button>`).join('')}</div>` : '') + categoriesHtml(cats) + (list.length ? `<h2 class="text-h2">Listendekiler</h2>${group(list, listRow)}` : '');
        };
        let cats = null;
        draw();
        await Promise.all([loadCategories().then(c => { cats = c; }).catch(err => { console.warn('Kategoriler alınamadı:', err); cats = []; }).then(draw), fetchOffers(list, draw).catch(err => console.warn('Liste fiyatları alınamadı:', err))]);
        if (current()) $('market-info').textContent = !cats.length || (list.length && !list.some(isLive)) ? LIVE_DOWN : liveInfo();
        return;
    }
    const draw = (items) => {
        const source = STORES[filter] ? items.filter(i => i.p[filter]) : items;
        // Birden çok markette satılanlar önce gelir; asıl karşılaştırılabilenler onlardır
        const { main, shelf, score } = searchProducts(query, source);
        const order = (a, b) => Object.keys(b.p).length - Object.keys(a.p).length || byPrice(a)[0][1] - byPrice(b)[0][1];
        const rows = [...main].sort((a, b) => (score.get(b) || 0) - (score.get(a) || 0) || order(a, b));
        // Aynı rafın öbür ürünleri ancak aranan ürünler bitince, ayrı başlıkla görünür
        const near = shelf.length && rows.length <= shown ? `<h2 class="text-h2">${rows.length ? 'Aynı raftaki başka ürünler' : 'Yakın ürünler'}</h2><div class="mzr-group">${[...shelf].sort(order).slice(0, 15).map(priceRow).join('')}</div>` : '';
        box.innerHTML = (rows.length ? group(rows, priceRow) : near ? '' : note('Bu aramaya uyan ürün yok.')) + near;
    };
    try {
        const [fresh] = await Promise.all([liveProducts(query), searchReady(stored)]);
        if (!current()) return;
        draw(mergeItems(stored, fresh));
        $('market-info').textContent = liveInfo();
    } catch (err) {
        console.warn('Canlı fiyat alınamadı:', err);
        await searchReady(stored);
        if (!current()) return;
        draw(stored);
        $('market-info').textContent = LIVE_DOWN;
    }
}

// ---------- Karşılaştırma penceresi (alışveriş listesi de açar) ----------
const sheetRow = (url) => `<a class="mzr-row mk-sheet-row" ${url ? outside(url) : ''}>`;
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
        body.innerHTML = (offers.length ? `<div class="mzr-group">${offers.map((o, i) => `${sheetRow(storeUrl(o.store, o.item) || webUrl(o.item))}<span class="mzr-row-label">${STORES[o.store]}${i === 0 && offers.length > 1 ? ' <em class="mk-best">En uygun</em>' : ''}<small>${escapeHtml(o.item.t)}</small></span>
                <span class="mzr-row-value mk-offer"><span>${formatMoney(o.price)}</span><small>${o.unit ? `${formatMoney(o.unit.value)}/${o.unit.base}` : ''}</small></span></a>`).join('')}</div>
                <p class="mzr-note">Ambalajlar farklı olabildiği için sıralama birim fiyata göredir.${!isLive(name) ? ` ${LIVE_DOWN}` : missing.length ? ` ${missing.join(', ')} için eşleşen ürün bulunamadı.` : ''}</p>`
            : note('Bu ada uyan ürün bulunamadı. Listeye daha kısa bir ad yazmayı dene, örneğin "süt".'))
            + (sales.length ? `<h3 class="mk-sub">Kampanyadakiler</h3><div class="mzr-group">${sales.map(d => `${sheetRow(/^https:\/\//.test(d.u || '') ? d.u : null)}<span class="mzr-row-label">${escapeHtml(d.t)}<small>${[STORES[d.m], dealTiming(d), d.n].filter(Boolean).map(escapeHtml).join(' · ')}</small></span>
                <span class="mzr-row-value mk-offer"><span>${formatMoney(d.p)}</span>${d.o ? `<small><s>${formatMoney(d.o)}</s></small>` : ''}</span></a>`).join('')}</div>` : '');
    } catch (err) {
        console.error('Fiyatlar karşılaştırılamadı:', err);
        body.innerHTML = note('Market fiyatları alınamadı. İnternet bağlantını kontrol et.');
    }
}
