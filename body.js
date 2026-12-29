// Vücut ve Uyku ekranı: kilo ve ölçülerin geçmişi, uyku süresi. Kayıt biçimi body-log.js dosyasındadır.
import "./screens/body.js";
import { db } from "./firebase-config.js";
import { collection, deleteDoc, deleteField, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { fetchSharedProfile, updateSharedProfile } from "./sharedState.js";
import { escapeHtml, formatDate, formatLocalDateYMD, parseLocalDate, settleSave } from "./utils.js";
import { closeSheet, openSheet } from "./sheet.js";
import { swipeRow } from "./swipe.js";
import { offerUndo } from "./undo.js";
import { barsHtml, trendHtml } from "./trend.js";
import { MEASURES, SLEEP_FIELDS, bodyFat, bodyRef, sleepFields, sleepMinutes, sleepText } from "./body-log.js";

const LISTENER = 'body_logs';
const SHOWN = 10;
const RANGES = [[30, '1 ay'], [90, '3 ay'], [365, '1 yıl']];
const QUALITY = { 1: 'Kötü', 2: 'Orta', 3: 'İyi' };
const SLEEP_GOAL = 8 * 60;
const $ = (id) => document.getElementById(id);
const FIELDS = Object.keys(MEASURES);

let currentUid = null, logs = [], loaded = false, profile = {};
let tab = 'body', metric = 'weight', range = 90, showAll = false, editDate = null, bound = false;

const fmt = (v, unit) => `${v.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} ${unit}`;
const daysAgo = (n) => { const d = new Date(); return formatLocalDateYMD(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n)); };
const dayText = (ymd) => ymd === formatLocalDateYMD() ? 'Bugün' : ymd === daysAgo(1) ? 'Dün' : formatDate(ymd, { day: 'numeric', month: 'long', ...(ymd.slice(0, 4) !== String(new Date().getFullYear()) && { year: 'numeric' }) });
const hasBody = (l) => FIELDS.some(k => Number(l[k]) > 0);
const hasSleep = (l) => Number(l.sleepMin) > 0;
const fatOf = (l) => bodyFat({ waist: l.waist, neck: l.neck, hip: l.hip }, profile.height, profile.gender);

// ---------- Kilo ve ölçü ----------
const metrics = () => [...FIELDS.map(k => ({ id: k, ...MEASURES[k], of: (l) => Number(l[k]) || null })), { id: 'fat', label: 'Vücut Yağı', unit: '%', of: fatOf }]
    .filter(m => m.id === 'weight' || logs.some(l => m.of(l)));
const valueText = (m, v) => m.unit === '%' ? `%${v.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}` : fmt(v, m.unit);

function bodyHtml() {
    const list = logs.filter(hasBody);
    if (!list.length) {
        return `<section class="mzr-card lib-empty"><span class="mzr-icon text-blue"><span class="material-symbols-rounded">monitor_weight</span></span>
            <p>Kilonu ve ölçülerini tarihiyle yaz, değişimi burada grafikte gör.${profile.weight ? ` Profilinde kayıtlı kilon ${fmt(Number(profile.weight), 'kg')}.` : ''}</p>
            <button type="button" class="mzr-btn mzr-primary" data-do="add">İlk ölçünü ekle</button></section>`;
    }
    const all = metrics(), m = all.find(x => x.id === metric) || all[0];
    const points = list.map(l => ({ d: l.dateStr, v: m.of(l) })).filter(p => p.v).reverse();
    const last = points.at(-1), from = daysAgo(range), inRange = points.filter(p => p.d >= from);
    const diff = inRange.length > 1 ? inRange.at(-1).v - inRange[0].v : null;
    const change = diff === null ? 'Değişim için en az iki ölçü gerekir.' : Math.abs(diff) < 0.05 ? `Son ${RANGES.find(r => r[0] === range)[1]} içinde değişmedi` : `Son ${RANGES.find(r => r[0] === range)[1]} içinde ${diff > 0 ? '+' : '−'}${valueText(m, Math.abs(diff))}`;
    return `
        <section class="mzr-card tr-card">
            ${all.length > 1 ? `<div class="mzr-chips is-scroll">${all.map(x => `<button type="button" class="mzr-chip${x.id === m.id ? ' is-on' : ''}" data-metric="${x.id}" aria-pressed="${x.id === m.id}">${x.label}</button>`).join('')}</div>` : ''}
            <div class="tr-now"><small>${m.label}${last ? `, ${escapeHtml(dayText(last.d))}` : ''}</small><strong>${last ? valueText(m, last.v) : 'Ölçü yok'}</strong><span>${change}</span></div>
            ${trendHtml(inRange, (v) => valueText(m, v), m.label)}
            <div class="mzr-seg" role="group" aria-label="Aralık">${RANGES.map(([n, t]) => `<button type="button" data-range="${n}" class="${n === range ? 'is-on' : ''}" aria-pressed="${n === range}">${t}</button>`).join('')}</div>
        </section>
        <section><h2>Kayıtlar <small>${list.length}</small></h2><div class="mzr-group" id="body-rows"></div>${!showAll && list.length > SHOWN ? `<button type="button" class="mzr-link" data-do="all">Tümünü göster (${list.length})</button>` : ''}</section>`;
}

// ---------- Uyku ----------
function sleepHtml() {
    const list = logs.filter(hasSleep);
    if (!list.length) {
        return `<section class="mzr-card lib-empty"><span class="mzr-icon text-purple"><span class="material-symbols-rounded">bedtime</span></span>
            <p>Yattığın ve kalktığın saati yaz, haftalık ortalamanı burada gör.</p>
            <button type="button" class="mzr-btn mzr-primary" data-do="add">Dün geceyi ekle</button></section>`;
    }
    const by = new Map(list.map(l => [l.dateStr, l]));
    const week = Array.from({ length: 7 }, (_, i) => { const d = daysAgo(6 - i), l = by.get(d); return { label: parseLocalDate(d).toLocaleDateString('tr-TR', { weekday: 'short' }), v: l ? l.sleepMin : 0, text: l ? (l.sleepMin / 60).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) : '', on: i === 6 }; });
    const kept = week.filter(d => d.v), mean = kept.length ? kept.reduce((n, d) => n + d.v, 0) / kept.length : 0, last = list[0];
    return `
        <section class="mzr-card tr-card">
            <div class="tr-now"><small>${escapeHtml(dayText(last.dateStr))}, ${escapeHtml(last.sleepFrom)} ile ${escapeHtml(last.sleepTo)} arası</small><strong>${sleepText(last.sleepMin)}</strong><span>${kept.length ? `Son 7 günde ortalama ${sleepText(Math.round(mean))}` : 'Son 7 günde kayıt yok'}</span></div>
            ${barsHtml(week, 'Son 7 gün, saat', SLEEP_GOAL)}
            <p class="mzr-note">Kesik çizgi 8 saati gösterir. Yetişkinlere genel olarak en az 7 saat önerilir.</p>
        </section>
        <section><h2>Kayıtlar <small>${list.length}</small></h2><div class="mzr-group" id="body-rows"></div>${!showAll && list.length > SHOWN ? `<button type="button" class="mzr-link" data-do="all">Tümünü göster (${list.length})</button>` : ''}</section>`;
}

function logRow(log) {
    const sleep = tab === 'sleep', el = document.createElement('div');
    const fat = sleep ? null : fatOf(log), extra = FIELDS.slice(1).filter(k => log[k]).map(k => `${MEASURES[k].label} ${log[k].toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`);
    if (fat) extra.push(`yağ %${fat.toLocaleString('tr-TR')}`);
    el.className = 'lib-row';
    el.innerHTML = `<button type="button" class="lib-main">
            <span class="mzr-icon text-${sleep ? 'purple' : 'blue'}"><span class="material-symbols-rounded">${sleep ? 'bedtime' : 'monitor_weight'}</span></span>
            <span class="lib-text"><b>${escapeHtml(dayText(log.dateStr))}</b>${sleep ? `<small>${escapeHtml(log.sleepFrom)} ile ${escapeHtml(log.sleepTo)} arası${QUALITY[log.sleepQ] ? `, ${QUALITY[log.sleepQ].toLocaleLowerCase('tr')}` : ''}</small>` : extra.length ? `<small>${escapeHtml(extra.join(', '))}</small>` : ''}</span>
            <span class="lib-side">${sleep ? sleepText(log.sleepMin) : log.weight ? fmt(log.weight, 'kg') : ''}</span></button>`;
    const edit = () => openForm(log);
    el.querySelector('button').onclick = edit;
    return swipeRow(el, { onEdit: edit, onDelete: () => removeLog(log, sleep ? SLEEP_FIELDS : FIELDS) });
}

function render() {
    if (!$('view-body')) return;
    $('body-tabs').querySelectorAll('button').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
    const main = $('body-main');
    if (!loaded) { main.innerHTML = '<p class="mzr-note mzr-center">Yükleniyor...</p>'; return; }
    main.innerHTML = tab === 'sleep' ? sleepHtml() : bodyHtml();
    const list = logs.filter(tab === 'sleep' ? hasSleep : hasBody);
    $('body-rows')?.append(...(showAll ? list : list.slice(0, SHOWN)).map(logRow));
}

// ---------- Kayıt ----------
const readNum = (id) => { const raw = $(`body-${id}`).value.trim().replace(',', '.'); return raw === '' ? null : Number(raw); };
function openForm(log = null) {
    editDate = log?.dateStr || null;
    const today = formatLocalDateYMD();
    if (tab === 'sleep') {
        const last = logs.find(hasSleep);
        $('sleep-date').value = log?.dateStr || today;
        $('sleep-from').value = log?.sleepFrom || last?.sleepFrom || '23:30';
        $('sleep-to').value = log?.sleepTo || last?.sleepTo || '07:30';
        document.querySelectorAll('input[name="sleep-q"]').forEach(i => { i.checked = Number(i.value) === (log?.sleepQ || 0); });
        paintSum();
        openSheet('sleep-modal');
        return;
    }
    $('body-modal-title').textContent = log ? 'Ölçüyü Düzenle' : 'Yeni Ölçü';
    $('body-date').value = log?.dateStr || today;
    FIELDS.forEach(k => { $(`body-${k}`).value = log?.[k] ? String(log[k]).replace('.', ',') : ''; });
    openSheet('body-modal');
}
function paintSum() {
    const min = sleepMinutes($('sleep-from').value, $('sleep-to').value);
    $('sleep-sum').textContent = min ? `Süre: ${sleepText(min)}` : '';
}
function checkDate(value) {
    if (!parseLocalDate(value)) throw new Error('Bir tarih seç.');
    if (value > formatLocalDateYMD()) throw new Error('İleri bir tarih seçilemez.');
    return value;
}
async function save(button, modal, collect, fields) {
    if (button.disabled || !currentUid) return;
    const uid = currentUid;
    let date, data;
    try { ({ date, data } = collect()); } catch (err) { alert(err.message); return; }
    button.disabled = true;
    try {
        const batch = writeBatch(db);
        // Tarih değiştiyse eski günün bu türdeki alanları kalkar, öteki tür yerinde kalır
        if (editDate && editDate !== date) batch.set(bodyRef(uid, editDate), { ...Object.fromEntries(fields.map(k => [k, deleteField()])), updatedAt: serverTimestamp() }, { merge: true });
        batch.set(bodyRef(uid, date), { dateStr: date, ...data, updatedAt: serverTimestamp() }, { merge: true });
        await settleSave(batch.commit());
        closeSheet(modal);
        return date;
    } catch (err) {
        console.error('Vücut kaydı yazılamadı:', err);
        alert('Kaydedilemedi. İnternet bağlantını kontrol edip yeniden dene.');
    } finally {
        button.disabled = false;
    }
}
async function saveBody() {
    let kept = {};
    const date = await save($('body-save'), 'body-modal', () => {
        const day = checkDate($('body-date').value), data = {};
        for (const k of FIELDS) {
            const v = readNum(k), m = MEASURES[k];
            if (v === null) { if (editDate) data[k] = deleteField(); continue; }
            if (!(v >= m.min && v <= m.max)) throw new Error(`${m.label} ${m.min} ile ${m.max} ${m.unit} arasında olmalı.`);
            data[k] = kept[k] = Math.round(v * 10) / 10;
        }
        if (!Object.keys(kept).length) throw new Error('En az bir ölçü yaz.');
        return { date: day, data };
    }, FIELDS);
    if (!date) return;
    // En yeni ölçü profile de geçer; hesaplayıcılar ve hedefler güncel kalır
    const fresh = Object.fromEntries(Object.entries(kept).filter(([k]) => !logs.some(l => l.dateStr > date && l[k])));
    if (!Object.keys(fresh).length) return;
    updateSharedProfile(fresh);
    profile = { ...profile, ...fresh };
    document.dispatchEvent(new CustomEvent('mizirap:profileFields', { detail: fresh }));
    setDoc(doc(db, 'users', currentUid, 'profile', 'data'), { ...fresh, updatedAt: new Date() }, { merge: true }).catch(err => console.error('Profil ölçüsü yazılamadı:', err));
}
const saveSleep = () => save($('sleep-save'), 'sleep-modal', () => ({
    date: checkDate($('sleep-date').value),
    data: sleepFields($('sleep-from').value, $('sleep-to').value, document.querySelector('input[name="sleep-q"]:checked')?.value)
}), SLEEP_FIELDS);

async function removeLog(log, fields) {
    const uid = currentUid, ref = bodyRef(uid, log.dateStr);
    const rest = fields === SLEEP_FIELDS ? hasBody(log) : hasSleep(log);
    const back = Object.fromEntries(fields.filter(k => log[k] !== undefined).map(k => [k, log[k]]));
    try {
        await settleSave(rest ? setDoc(ref, { ...Object.fromEntries(fields.map(k => [k, deleteField()])), updatedAt: serverTimestamp() }, { merge: true }) : deleteDoc(ref));
        offerUndo('Kayıt silindi', () => setDoc(ref, { dateStr: log.dateStr, ...back, updatedAt: serverTimestamp() }, { merge: true }).catch(() => alert('Geri alınamadı.')));
    } catch (err) {
        console.error('Kayıt silinemedi:', err);
        alert('Kayıt silinemedi.');
        render();
    }
}

// ---------- Oturum ----------
export function openBodyTab(name) { tab = name === 'sleep' ? 'sleep' : 'body'; showAll = false; render(); }
function bind() {
    if (bound) return;
    bound = true;
    $('body-add').onclick = () => openForm();
    $('body-tabs').onclick = (e) => { const t = e.target.closest('[data-tab]')?.dataset.tab; if (t) openBodyTab(t); };
    $('body-main').addEventListener('click', (e) => {
        const b = e.target.closest('[data-do], [data-metric], [data-range]');
        if (!b) return;
        if (b.dataset.do === 'add') return openForm();
        if (b.dataset.do === 'all') showAll = true;
        if (b.dataset.metric) metric = b.dataset.metric;
        if (b.dataset.range) range = Number(b.dataset.range);
        render();
    });
    $('body-save').onclick = saveBody;
    $('sleep-save').onclick = saveSleep;
    ['sleep-from', 'sleep-to'].forEach(id => { $(id).oninput = paintSum; });
    ['body-modal', 'sleep-modal'].forEach(id => { $(id).querySelector('.mzr-scrim').addEventListener('click', () => closeSheet(id)); });
    document.addEventListener('viewChanged', (e) => {
        if (e.detail?.viewId === 'view-body' && currentUid) fetchSharedProfile(currentUid).then(p => { profile = p || {}; render(); }).catch(() => {});
    });
}
export function initBody(uid) {
    currentUid = uid;
    bind();
    render();
    fetchSharedProfile(uid).then(p => { profile = p || {}; if (loaded) render(); }).catch(() => {});
    registerFirestoreListener(LISTENER, onSnapshot(query(collection(db, 'users', uid, 'body_logs'), orderBy('dateStr', 'desc'), limit(800)), snap => {
        logs = snap.docs.map(d => ({ ...d.data(), dateStr: d.id }));
        loaded = true;
        render();
    }, err => {
        console.error('Vücut kayıtları okunamadı:', err);
        if (!loaded) $('body-main').innerHTML = '<p class="mzr-text">Kayıtların okunamadı. İnternet bağlantını kontrol edip ekranı yeniden aç.</p>';
    }));
}
export function clearBody() {
    unregisterFirestoreListener(LISTENER);
    currentUid = null; logs = []; loaded = false; profile = {}; tab = 'body'; metric = 'weight'; showAll = false;
}
