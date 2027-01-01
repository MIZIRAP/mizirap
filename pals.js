// Dostlar: Tını'nın yanındaki canlılar. Ekran, ana sayfadaki dost, besleme, sevme, sahiplenme ve asistanın kullandığı işler.
// Mama ve sevgiyi biten görevler verir (quests.js), kurallar pals-core.js, çizim friends.js dosyasındadır.
import { palSound } from "./pal-sound.js";
import { db } from "./firebase-config.js";
import { doc, getDoc, increment, onSnapshot, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, foldText, formatLocalDateYMD, settleSave } from "./utils.js";
import { closeSheet, openSheet } from "./sheet.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { ALL_FOOD, FEED, KINDS, LOVE, WELCOME, canAdopt, cleanPals, growth, moodOf, palSize } from "./pals-core.js";

const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const face = (id) => `<img src="assets/pals/${id}.webp?v=20270101-2" width="92" height="92" alt="" loading="lazy">`;
const ref = (uid) => doc(db, 'users', uid, 'games', 'pals');
const visible = (id) => { const el = $(id); return Boolean(el) && !el.classList.contains('hidden'); };
let currentUid = null, pals = null, watchers = new Set(), bound = false, tini = null, stage = null, lastStage = null, picked = null, flat = false;

/** Kaydı dinler; her değişiklikte tell(pals) çağrılır. Dönen işlev bırakır */
export function watchPals(uid, tell) {
    watchers.add(tell);
    if (currentUid !== uid) {
        currentUid = uid;
        pals = null;
        registerFirestoreListener('pals', onSnapshot(ref(uid), (snap) => {
            if (currentUid !== uid) return;
            pals = cleanPals(snap.data());
            watchers.forEach(f => f(pals));
        }, (err) => console.warn('Dostlar okunamadı:', err)));
    } else if (pals) tell(pals);
    return () => watchers.delete(tell);
}
/** Ana sayfa ve ekran için çizim bilgisi */
export function palShape(list, room) {
    const pal = list?.list[list.active];
    if (!pal) return null;
    const { grow } = growth(pal.points);
    return { kind: list.active, grow, mood: moodOf(pal).id, size: palSize(grow, room) };
}

// ---------- İşler ----------
const write = (uid, data) => setDoc(ref(uid), { ...data, updatedAt: serverTimestamp() }, { merge: true });
async function read(uid) { return uid === currentUid && pals ? pals : cleanPals((await getDoc(ref(uid))).data()); }
const findPal = (all, name) => {
    const ids = Object.keys(all.list), want = foldText(name || '').trim();
    if (!ids.length) throw new Error('Henüz dost sahiplenilmedi. Dostlar ekranından biri seçilebilir.');
    const id = want ? ids.find(i => foldText(all.list[i].name) === want || foldText(KINDS[i].name) === want) : all.active;
    if (!id) throw new Error(`Bu adda dost yok. Olanlar: ${ids.map(i => all.list[i].name).join(', ')}.`);
    return id;
};
/** what: food ya da love. Hak yoksa hata verir */
export async function carePal(uid, what, { name = '', count = 1 } = {}) {
    const all = await read(uid), id = findPal(all, name), pal = all.list[id], have = all[what], n = Math.min(have, Math.max(1, Math.round(count) || 1));
    if (!n) throw new Error(what === 'food' ? 'Mama kalmadı. Günlük görev bitince yenisi gelir.' : 'Sevgi kalmadı. Günlük görev bitince yenisi gelir.');
    const points = n * (what === 'food' ? FEED : LOVE), before = growth(pal.points), after = growth(pal.points + points);
    const saved = write(uid, { [what]: increment(-n), list: { [id]: { points: increment(points), [what === 'food' ? 'fed' : 'loved']: formatLocalDateYMD() } } });
    // Çevrimdışıyken de ekran hemen değişir; yazma bağlantı gelince tamamlanır
    saved.catch(err => console.error('Dost kaydedilemedi:', err));
    return { id, name: pal.name, n, left: have - n, grew: after.stage > before.stage ? after.name : '', next: after };
}
export async function adoptPal(uid, id, name) {
    const all = await read(uid), can = canAdopt(all, id), first = !Object.keys(all.list).length;
    if (all.list[id]) throw new Error(`${all.list[id].name} zaten yanında.`);
    if (!can.ok) throw new Error(`${KINDS[id].name} için ${can.left} görev daha bitmeli.`);
    await settleSave(write(uid, { active: id, list: { [id]: { name: String(name || '').trim().slice(0, 16) || KINDS[id].name, points: 0, born: formatLocalDateYMD() } }, ...(first && { food: increment(WELCOME.food), love: increment(WELCOME.love) }) }));
    return String(name || '').trim().slice(0, 16) || KINDS[id].name;
}
export async function changePal(uid, { name = '', newName = '', show = false }) {
    const all = await read(uid), id = findPal(all, name), fresh = String(newName || '').trim().slice(0, 16);
    if (!fresh && !show) throw new Error('Neyin değişeceği söylenmedi.');
    await settleSave(write(uid, { ...(show && { active: id }), ...(fresh && { list: { [id]: { name: fresh } } }) }));
    return fresh || all.list[id].name;
}
/** Asistan için: dostların durumu */
export async function palSummary(uid) {
    const all = await read(uid), ids = Object.keys(all.list), free = Object.keys(KINDS).filter(id => canAdopt(all, id).ok), next = Object.keys(KINDS).filter(id => !all.list[id] && !free.includes(id)).map(id => [id, canAdopt(all, id).left]).sort((a, b) => a[1] - b[1])[0];
    const rows = ids.map(id => { const p = all.list[id], g = growth(p.points); return `${p.name} (${KINDS[id].name}, ${g.name}${g.next ? `, ${g.next} olmasına ${g.left} puan` : ''}): ${moodOf(p).text}${id === all.active ? ', ana sayfada' : ''}`; });
    return `${rows.length ? rows.join('. ') : 'Henüz dost yok'}. Mama ${all.food}, sevgi ${all.love}. Her mama ${FEED}, her sevgi ${LOVE} puan büyütür; ikisi de yalnızca biten günlük görevlerden gelir.${free.length ? ` Sahiplenilebilir: ${free.map(id => KINDS[id].name).join(', ')}.` : ''}${next ? ` Sıradaki: ${KINDS[next[0]].name}, ${next[1]} görev sonra.` : ''}`;
}

/** Dostu konuşturur; id verilmezse seçili olan. Henüz sahiplenilmemiş dost yavru sesiyle duyulur */
export function speak(id = pals?.active, wait = 0) {
    const mine = pals?.list[id], hour = new Date().getHours();
    if (id) palSound(id, { grow: mine ? growth(mine.points).grow : 0, quiet: hour >= 23 || hour < 5, wait });
}

// ---------- Ekran ----------
function paint() {
    if (!visible('view-pals') || !pals) return;
    const pal = pals.list[pals.active], ids = Object.keys(pals.list);
    $('view-pals').classList.toggle('is-new', !pal);
    $('pal-rename').classList.toggle('hidden', !pal);
    $('pal-name').textContent = pal ? pal.name : 'Bir dost seç';
    $('pal-mood').textContent = pal ? moodOf(pal).text : 'Görevlerini yaptıkça onu besler, sever ve büyütürsün.';
    if (pal) {
        const g = growth(pal.points), points = (n, one) => `${n} ${one}`;
        if (lastStage && lastStage.id === pals.active && g.stage > lastStage.stage) cheer(`${pal.name} büyüdü: artık ${g.name.toLocaleLowerCase('tr')}!`);
        lastStage = { id: pals.active, stage: g.stage };
        $('pal-panel').innerHTML = `
            <div class="pal-grow"><b>${g.name}</b><span>${g.next ? `${g.next} olmasına ${g.left} puan` : 'En büyük boyunda'}</span><i class="lib-bar"><i style="width:${Math.round(g.part * 100)}%"></i></i></div>
            <div class="pal-acts">
                <button type="button" class="mzr-btn mzr-primary" data-care="food" ${pals.food ? '' : 'aria-disabled="true"'}>${icon('nutrition')}<span>Besle<small>${pals.food ? points(pals.food, 'mama var') : 'mama bitti'}</small></span></button>
                <button type="button" class="mzr-btn mzr-secondary" data-care="love" ${pals.love ? '' : 'aria-disabled="true"'}>${icon('favorite')}<span>Sev<small>${pals.love ? points(pals.love, 'sevgi var') : 'sevgi bitti'}</small></span></button>
            </div>`;
    } else $('pal-panel').innerHTML = '';
    $('pal-list').innerHTML = `<h3 class="pal-title">${ids.length ? 'Bütün dostlar' : 'İlk dostun hangisi olsun?'}</h3><div class="pal-grid">${Object.keys(KINDS).map(id => {
        const mine = pals.list[id], can = canAdopt(pals, id), on = mine && id === pals.active;
        return `<button type="button" class="pal-card${mine ? ' is-mine' : can.ok ? ' is-open' : ' is-locked'}${on ? ' is-on' : ''}" data-pal="${id}" ${mine ? `aria-pressed="${Boolean(on)}"` : ''} ${!mine && !can.ok ? 'aria-disabled="true"' : ''}>${face(id)}<b>${escapeHtml(mine ? mine.name : KINDS[id].name)}</b><small>${mine ? growth(mine.points).name : can.ok ? 'Sahiplen' : `${can.left} görev sonra`}</small></button>`;
    }).join('')}</div>${ids.length ? '<p class="mzr-note">Seçtiğin dost, ana sayfada Tını\'nın yanında durur. Tını asistanın olduğu için hep kalır.</p>' : ''}`;
    place();
}
function paintQuests(list) {
    const box = $('pal-quests');
    if (!box || !list?.length) return;
    const open = list.filter(q => !q.done);
    box.innerHTML = `<h3 class="pal-title">${open.length ? 'Mama ve sevgi kazan' : 'Bugünün görevleri tamam'}</h3>${open.length ? `<div class="mzr-group">${open.map(q => `<button type="button" class="lib-row lib-main is-hit qs-row" data-view="${q.view}"><span class="mzr-icon text-${q.tone}">${icon(q.icon)}</span><span class="lib-text"><b>${escapeHtml(q.name)}</b><small>${escapeHtml(q.text)}</small></span>${icon('chevron_right')}</button>`).join('')}</div>` : ''}<p class="mzr-note">${open.length ? `Her görev 1 mama ve 1 sevgi verir, hepsi bitince ${ALL_FOOD} mama daha gelir.` : 'Yarın yeni görevlerle yeni mama gelir.'}</p>`;
}
function place() {
    const box = $('pal-box'), pal = pals?.list[pals.active];
    if (!box) return;
    // Üç boyutlu çizim yoksa (veri tasarrufu, desteklemeyen telefon) durağan resmi görünür
    $('view-pals').classList.toggle('is-flat', !stage && flat);
    box.style.backgroundImage = !stage && flat && pal ? `url("assets/pals/${pals.active}.webp?v=20270101-2")` : '';
    if (!stage) return;
    const W = box.clientWidth, H = box.clientHeight, f = palShape(pals, Math.min(H - 62, W * (W < 300 ? 0.68 : 0.8)));
    stage.friend(f && { ...f, x: W * (W < 300 ? 0.68 : 0.64), base: 24 });
    box.setAttribute('aria-label', pal ? `${pal.name} adlı dostunu sev` : 'Tını');
}
async function showStage() {
    if (stage) return;
    flat = navigator.connection?.saveData === true;
    if (flat) return place();
    try {
        tini = await import('./tini.js');
        if (stage || !visible('view-pals')) return;
        stage = tini.mount($('pal-box'), { pose: 'side' });
        place();
    } catch (err) { flat = true; place(); console.warn('Dostlar sahnesi açılamadı:', err); }
}
function hideStage() { stage?.release(); stage = null; lastStage = null; }

function hearts(name, n) {
    const box = $('pal-hearts');
    for (let i = 0; i < n; i++) { const s = document.createElement('span'); s.className = 'material-symbols-rounded'; s.textContent = name; s.style.cssText = `--x:${Math.round(Math.random() * 130 - 65)}px;--d:${i * 70}ms;--r:${Math.round(Math.random() * 50 - 25)}deg`; s.onanimationend = () => s.remove(); box.append(s); }
}
function cheer(text) {
    $('pal-mood').textContent = text;
    import('./game-fx.js').then(m => m.confetti(60)).catch(() => {});
}
async function care(what) {
    const have = pals?.[what];
    if (!pals?.list[pals.active]) return;
    if (!have) {
        $('pal-mood').textContent = what === 'food' ? 'Mama bitti. Bir görev bitir, yenisi gelsin.' : 'Sevgi bitti. Bir görev bitir, yenisi gelsin.';
        // Hakkı kalmasa da okşanınca sevinir; yalnızca büyümez
        if (what === 'love') { stage?.friendDo('love'); speak(); }
        return;
    }
    stage?.friendDo(what === 'food' ? 'eat' : 'love');
    if (what === 'love') hearts('favorite', 7); else setTimeout(() => hearts('favorite', 3), 1300);
    speak(pals.active, what === 'food' ? 1.3 : 0);      // yerken değil, doyunca
    navigator.vibrate?.(12);
    try { await carePal(currentUid, what); } catch (err) { $('pal-mood').textContent = err.message; }
}
function askName(id, adopting) {
    picked = { id, adopting };
    const k = KINDS[id];
    $('pal-modal-title').textContent = adopting ? `${k.name} ile tanış` : 'Adını değiştir';
    $('pal-form').innerHTML = `${adopting ? `<div class="pal-meet">${face(id)}<p>${k.about}.</p></div>` : ''}<label class="mzr-label" for="pal-input">Adı</label><input id="pal-input" class="mzr-input" maxlength="16" autocomplete="off" value="${escapeHtml(adopting ? k.name : pals.list[id].name)}">`;
    $('pal-save').textContent = adopting ? 'Sahiplen' : 'Kaydet';
    openSheet('pal-modal');
}
async function saveName() {
    const { id, adopting } = picked, name = $('pal-input').value, btn = $('pal-save');
    btn.disabled = true;
    try {
        if (adopting) { await adoptPal(currentUid, id, name); setTimeout(() => stage?.friendDo('love'), 500); } else if (name.trim()) await changePal(currentUid, { name: pals.list[id].name, newName: name });
        closeSheet('pal-modal');
    } catch (err) { alert(err.message || 'Kaydedilemedi.'); } finally { btn.disabled = false; }
}

async function open() {
    paint();
    showStage();
    try { const m = await import('./quests.js'); paintQuests(await m.questsToday(currentUid)); } catch (err) { console.warn('Görevler okunamadı:', err); }
}
export async function initPals(uid) {
    await import("./screens/pals.js");
    watchPals(uid, paint);
    if (!bound) {
        bound = true;
        $('pals-main').addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.care) care(b.dataset.care);
            else if (b.id === 'pal-box') { if (pals?.list[pals.active]) care('love'); else tini?.tapTini(); }
            else if (b.id === 'pal-rename') askName(pals.active, false);
            else if (b.dataset.view) { history.pushState({ view: b.dataset.view }, '', `?view=${b.dataset.view}`); window.showView(b.dataset.view); }
            else if (b.dataset.pal) {
                const id = b.dataset.pal;
                speak(id);
                if (pals.list[id]) { if (id !== pals.active) changePal(currentUid, { name: pals.list[id].name, show: true }).catch(err => alert(err.message)); $('view-pals').scrollIntoView({ block: 'start' }); }
                else if (canAdopt(pals, id).ok) askName(id, true);
                else $('pal-mood').textContent = `${KINDS[id].name} için ${canAdopt(pals, id).left} görev daha bitir.`;
            }
        });
        $('pal-save').onclick = saveName;
        $('pal-modal').querySelector('.mzr-scrim').addEventListener('click', () => closeSheet('pal-modal'));
        document.addEventListener('viewChanged', (e) => { if (e.detail?.viewId === 'view-pals') open(); else hideStage(); });
        document.addEventListener('mizirap:questsChanged', (e) => { if (visible('view-pals')) paintQuests(e.detail); });
        new ResizeObserver(() => place()).observe($('pal-box'));
    }
    open();
}
export function clearPals() {
    unregisterFirestoreListener('pals');
    hideStage();
    watchers.clear();
    currentUid = null; pals = null;
}
