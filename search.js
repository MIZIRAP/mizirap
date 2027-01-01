// Uygulama içi arama: kitap, film, işlem, besin, ödev, alışveriş, hatırlatıcı, ilaç, not ve ekran adları tek kutudan aranır.
// Kayıtlar ekran açılınca bir kez okunur ve kısa süre bellekte kalır; arama telefonda yapılır.
import "./screens/search.js";
import { db } from "./firebase-config.js";
import { collection, getDocs, limit, orderBy, query } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, foldText, formatDate, formatMoney, getFinanceCurrency } from "./utils.js";
import { nameOf } from "./stash-core.js";

const FRESH_MS = 2 * 60_000;
const MAX_TX = 600;
const PER_GROUP = 5;
const $ = (id) => document.getElementById(id);
const SCREENS = [
    ['Kalori', 'view-calories', 'restaurant', 'öğün beslenme makro protein'], ['Öğün Ekle', 'view-foods', 'nutrition', 'besin barkod yemek'], ['Su', 'view-water', 'water_drop', 'bardak içecek'],
    ['Spor', 'view-workout', 'fitness_center', 'antrenman program şınav mekik barfiks'], ['Esneme ve Fizyoterapi', 'view-stretch', 'self_improvement', 'ağrı egzersiz'], ['Vücut ve Uyku', 'view-body', 'monitor_weight', 'kilo ölçü bel boyun kalça uyku'],
    ['Finans', 'view-finance', 'account_balance_wallet', 'para harcama gelir gider'], ['Finans Detayı', 'view-finance-detail', 'monitoring', 'bütçe birikim taksit sabit gider analiz'], ['Alışveriş', 'view-shopping', 'shopping_cart', 'market liste fiyat kampanya'],
    ['Sakladıkların', 'view-stash', 'inventory_2', 'not bağlantı link gizli kod fikir wifi sakla'], ['Gün', 'view-day', 'calendar_today', 'takvim ajanda akış plan bugün yarın'], ['Günlük Görevler', 'view-quests', 'flag', 'seri altın hedef takvim'], ['Dostlar', 'view-pals', 'pets', 'evcil hayvan besle sev büyüt mama'], ['Odak Sayacı', 'view-focus', 'timer', 'pomodoro çalışma süre mola'], ['Aylık Karne', 'view-report', 'monitoring', 'rapor karşılaştırma özet ay'],
    ['Ödevler', 'view-tasks', 'assignment', 'teslim ders öğrenme'], ['İngilizce', 'view-english', 'school', 'kelime ders öğrenme'], ['Hızlı Okuma', 'view-reading', 'auto_stories', 'öğrenme egzersiz'],
    ['Kitaplar', 'view-books', 'menu_book', 'okuma sayfa pdf epub'], ['Film ve Dizi', 'view-movies', 'movie', 'izleme bölüm'], ['İlaç ve Takviye', 'view-meds', 'medication', 'vitamin doz'],
    ['Hatırlatıcılar', 'view-reminders', 'notifications', 'bildirim alarm'], ['Oyunlar', 'view-games', 'sports_esports', 'altın sudoku batak takım koşusu'], ['Araçlar', 'view-tools', 'build', 'hesap vki bazal'], ['Geçmiş', 'view-history', 'history', 'günlük kayıt'], ['Profil', 'view-profile', 'person', 'ayar yedek tema şifre asistan']
];
const BOOK = { to_read: 'okunacak', reading: 'okunuyor', finished: 'bitti' };
const day = (d) => d ? formatDate(d, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const join = (...parts) => parts.filter(Boolean).join(', ');

// Her tür: okunacak koleksiyon, satırlar ve dokununca açılacak yer. load olan modülün openItem(id, veri) işlevi kaydı açar.
const SOURCES = [
    { title: 'Kitaplar', col: 'books', icon: 'menu_book', view: 'view-books', load: () => import('./books.js'), row: b => [b.title, join(b.author, BOOK[b.status])] },
    { title: 'Film ve Dizi', col: 'movies', icon: 'movie', view: 'view-movies', load: () => import('./movies.js'), row: m => [m.title, m.type === 'movie' ? 'Film' : join('Dizi', m.season && `${m.season}. sezon ${m.episode || 1}. bölüm`)] },
    { title: 'Ödevler', col: 'tasks', icon: 'assignment', view: 'view-tasks', load: () => import('./tasks.js'), row: t => [t.title, join(t.course, t.done ? 'bitti' : day(t.dueDate)), `${t.note || ''} ${(t.steps || []).map(s => s.t).join(' ')}`] },
    { title: 'İşlemler', col: 'finance_transactions', icon: 'receipt_long', view: 'view-finance', load: () => import('./finance.js'), q: c => query(c, orderBy('dateStr', 'desc'), limit(MAX_TX)), row: (t, ctx) => [t.title || 'İşlem', join(`${t.type === 'income' ? '+' : ''}${ctx.money(t.amount)}`, day(t.dateStr)), `${t.note || ''} ${ctx.names.get(t.categoryId) || ''}`] },
    { title: 'Sabit Giderler', col: 'finance_subscriptions', icon: 'event_repeat', view: 'view-finance-detail', row: (s, ctx) => [s.title, `${ctx.money(s.amount)}, her ayın ${s.dayOfMonth || 1}. günü`, s.note] },
    { title: 'Besinler', col: 'foodLibrary', icon: 'nutrition', view: 'view-foods', load: () => import('./calories.js'), row: f => [f.name, `${Math.round(Number(f.kcal) || 0)} kcal, 100 ${f.unit || 'gr'}`, f.barcode] },
    { title: 'Alışveriş', col: 'shoppingList', icon: 'shopping_cart', view: 'view-shopping', row: i => [i.title || i.name, i.done ? 'alındı' : 'listede'] },
    { title: 'Hatırlatıcılar', col: 'reminders', icon: 'notifications', view: 'view-reminders', row: r => r.taskId ? null : [r.title, join(r.dateStr && day(r.dateStr), (r.times || []).slice(0, 3).join(' '))] },
    { title: 'İlaç ve Takviye', col: 'meds_items', icon: 'medication', view: 'view-meds', row: m => [m.name, join(m.dosage || m.dose, (m.times || []).join(' ')), m.note] },
    { title: 'Sakladıkların', col: 'stash', icon: 'inventory_2', view: 'view-stash', load: () => import('./stash.js'), row: i => [nameOf(i), i.secret ? 'Gizli' : i.title ? i.text : '', i.secret ? '' : i.text] },      // gizlinin içeriği aranmaz
    { title: 'Asistanın Notları', col: 'ai_notes', icon: 'edit_note', view: 'view-profile', row: n => [n.text || n.note, ''] }
];

let currentUid = null, items = [], readAt = 0, reading = null, broken = false, open = new Set(), bound = false;

async function read(uid) {
    const col = (name) => collection(db, 'users', uid, name), currency = getFinanceCurrency(uid);
    const rows = (s) => getDocs(s.q ? s.q(col(s.col)) : col(s.col)).then(x => x.docs.map(d => ({ ...d.data(), id: d.id })));
    let failed = 0;
    const safe = (p) => p.catch(err => { failed++; console.warn('Arama kaydı okunamadı:', err); return []; });
    const [cats, ...lists] = await Promise.all([safe(rows({ col: 'finance_categories' })), ...SOURCES.map(s => safe(rows(s)))]);
    if (uid !== currentUid) return;
    const ctx = { names: new Map(cats.map(c => [c.id, c.name])), money: (v) => formatMoney(Number(v) || 0, currency, 0) };
    const make = (group, icon, view, title, sub, extra, more = {}) => ({ group, icon, view, title: String(title), sub: sub || '', name: foldText(title), text: foldText(`${title} ${sub || ''} ${extra || ''}`), ...more });
    const next = SCREENS.map(([t, view, icon, words]) => make('Ekranlar', icon, view, t, '', words));
    SOURCES.forEach((s, i) => lists[i].forEach(d => {
        const r = s.row(d, ctx);
        if (r?.[0]) next.push(make(s.title, s.icon, s.view, r[0], r[1], r[2], { load: s.load, data: d }));
    }));
    // Kitaplarda altı çizilenler ve yanlarına yazılan notlar
    lists[0].forEach(b => (b.marks || []).forEach(m => next.push(make('Altını Çizdiklerim', 'edit_note', 'view-books', m.note || m.text, m.note ? `${m.text} (${b.title})` : b.title, '', { load: SOURCES[0].load, data: b }))));
    items = next;
    broken = failed > 0;
    readAt = Date.now();
}
function refresh() {
    if (reading || !currentUid || Date.now() - readAt < FRESH_MS) return;
    reading = read(currentUid).finally(() => { reading = null; render(); });
    render();
}

/** Bütün sözcükleri içeren kayıtlar; adı aranan sözcükle başlayan önce gelir */
export function findItems(list, text) {
    const words = foldText(text).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const score = (i) => i.name.startsWith(words[0]) ? 0 : i.name.split(' ').some(w => w.startsWith(words[0])) ? 1 : words.every(w => i.name.includes(w)) ? 2 : 3;
    return list.filter(i => words.every(w => i.text.includes(w))).map(i => ({ i, s: score(i) })).sort((a, b) => a.s - b.s).map(x => x.i);
}

/** Asistan için: ekran açılmadan aynı kayıtlarda arar */
export async function searchRecords(uid, text) {
    if (currentUid !== uid) { currentUid = uid; readAt = 0; items = []; }
    if (Date.now() - readAt >= FRESH_MS / 4) { reading ||= read(uid).finally(() => { reading = null; }); await reading; }
    return { found: findItems(items, text).filter(i => i.group !== 'Ekranlar' && !i.data?.secret), broken };
}

function render() {
    const box = $('search-results'), text = $('search-input')?.value.trim() || '';
    if (!box) return;
    box.innerHTML = '';
    const say = (t) => { const p = document.createElement('p'); p.className = 'mzr-text lib-none'; p.textContent = t; box.append(p); };
    if (foldText(text).length < 2) return say('Kitap, film, harcama, besin, ödev, alışveriş, hatırlatıcı, sakladıkların ve notlarında arar. En az iki harf yaz.');
    if (!readAt) return say('Kayıtların okunuyor...');
    const found = findItems(items, text), groups = new Map();
    found.forEach(i => { if (!groups.has(i.group)) groups.set(i.group, []); groups.get(i.group).push(i); });
    if (!found.length) say(`"${text}" için kayıt bulunamadı.`);
    if (broken) say('Bazı kayıtlar okunamadı. İnternet bağlantını kontrol et.');
    for (const [title, list] of groups) {
        const cut = !open.has(title) && list.length > PER_GROUP, section = document.createElement('section');
        section.innerHTML = `<h2>${title} <small>${list.length}</small></h2><div class="mzr-group">${(cut ? list.slice(0, PER_GROUP) : list.slice(0, 60)).map((i, n) => `<button type="button" class="lib-row lib-main is-hit" data-n="${n}"><span class="mzr-icon text-blue"><span class="material-symbols-rounded" aria-hidden="true">${i.icon}</span></span><span class="lib-text"><b>${escapeHtml(i.title)}</b>${i.sub ? `<small class="mzr-two">${escapeHtml(i.sub)}</small>` : ''}</span></button>`).join('')}</div>${cut ? `<button type="button" class="mzr-link">Tümünü göster (${list.length})</button>` : ''}`;
        section.querySelector('.mzr-link')?.addEventListener('click', () => { open.add(title); render(); });
        section.querySelector('.mzr-group').addEventListener('click', (e) => { const n = e.target.closest('[data-n]')?.dataset.n; if (n !== undefined) go(list[n]); });
        box.append(section);
    }
}

async function go(item) {
    $('search-input').blur();
    history.pushState({ view: item.view }, '', `?view=${item.view}`);
    await window.showView(item.view);
    if (!item.load) return;
    const { openItem } = await item.load();
    // Ekranın kayıtları gelene kadar kısa süre beklenir; gelmezse ekran açık kalır
    for (let i = 0; i < 40; i++) {
        if ($(item.view)?.classList.contains('hidden') || openItem?.(item.data.id, item.data) !== false) return;
        await new Promise(r => setTimeout(r, 80));
    }
}

export function initSearch(uid) {
    currentUid = uid;
    if (!bound) {
        bound = true;
        let timer = null;
        $('search-input').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { open = new Set(); render(); }, 130); });
        $('search-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
        document.addEventListener('viewChanged', (e) => { if (e.detail?.viewId === 'view-search') { refresh(); if (!$('search-input').value) $('search-input').focus({ preventScroll: true }); } });
    }
    render();
    refresh();
}
export function clearSearch() {
    currentUid = null; items = []; readAt = 0; broken = false; open = new Set();
    if ($('search-input')) $('search-input').value = '';
}
