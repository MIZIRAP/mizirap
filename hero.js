// Ana sayfanın üst bölümü ve giriş ekranındaki Tını: selam, günün kalanı, soru çubuğu.
// Üç boyutlu hâli (tini.js) ekran çizildikten sonra iner; o gelene kadar aynı duruşun resmi görünür.
import { fetchSharedProfile } from "./sharedState.js";
import { canRecord } from "./voice.js";
import { dayLook } from "./tini-day.js";
import { palSound } from "./pal-sound.js";

const $ = (id) => document.getElementById(id);
let tini = null, hero = null, auth = null, name = '', bound = false, token = 0, authToken = 0, pals = null, shape = null, leave = null, friends = null, palSpot = null;

const load = () => tini ? Promise.resolve(tini) : import('./tini.js').then(m => { tini = m; paintDay(); return m; });
// Veri tasarrufu açıksa yalnızca resim kalır
const light = () => navigator.connection?.saveData === true;

/** 5-11 sabah, 11-18 gündüz, 18-23 akşam, sonrası gece */
export function helloFor(hour) {
    if (hour >= 5 && hour < 11) return 'Günaydın';
    if (hour >= 11 && hour < 18) return 'İyi günler';
    if (hour >= 18 && hour < 23) return 'İyi akşamlar';
    return 'İyi geceler';
}
export const sleepy = () => { const h = new Date().getHours(); return h >= 23 || h < 5; };

/** Su ve kalorinin bugünkü kalanı; veri yoksa boş döner */
export function leftToday({ waterAmount, waterGoal, caloriesConsumed, caloriesGoal }) {
    const say = (n) => Math.round(n).toLocaleString('tr-TR');
    const water = Number(waterGoal) - (Number(waterAmount) || 0), kcal = Number(caloriesGoal) - (Number(caloriesConsumed) || 0);
    if (!Number.isFinite(water) || !Number.isFinite(kcal)) return '';
    const parts = [water > 0 && `${say(water)} ml su`, kcal > 0 && `${say(kcal)} kcal`].filter(Boolean);
    if (parts.length) return `Bugün ${parts.join(' ve ')} kaldı.`;
    return kcal < 0 ? `Su tamam, kalori hedefini ${say(-kcal)} kcal aştın.` : 'Su ve kalori hedefin tamam.';
}

function paintHello() {
    if ($('hero-hello')) $('hero-hello').textContent = helloFor(new Date().getHours()) + (name ? `, ${name}` : '');
    const d = new Date();
    if ($('dash-day-num')) { $('dash-day-num').textContent = d.getDate(); $('dash-day-name').textContent = d.toLocaleDateString('tr-TR', { weekday: 'long' }); }
    place();
}
// ---------- Günün hâli ----------
let day = {}, quests = [];
function paintDay() {
    const look = dayLook({ hour: new Date().getHours(), water: Number(day.waterAmount) || 0, waterGoal: Number(day.waterGoal) || 0, trained: Boolean(day.activeSplitName) && day.activeSplitName !== 'Yapılmadı', quests });
    tini?.dressTini({ wear: look.wear, warm: look.warm });
    if ($('hero-left')) $('hero-left').textContent = [look.wear === 'drop' ? leftToday(day).replace(/^Su tamam, k/, 'K') : leftToday(day), look.line].filter(Boolean).join(' ');
}
/** Tını çubuğun üstünde durur, seçili dost solunda; ölçüler kutudan okunur. Üç boyutlu çizim gelene kadar aynı yerde resimleri durur */
function place() {
    const host = $('hero-tini'), card = host?.parentElement;
    if (!card?.clientWidth) return;
    const W = host.clientWidth, H = host.clientHeight, base = H - card.querySelector('.hero-bar').offsetTop + host.offsetTop, slim = W < 290, next = pal();
    const s = next ? (slim ? 34 : 40) : (slim ? 36 : 46), x = W - s * 1.75 - 14;
    card.style.setProperty('--tini-x', `${x}px`);
    card.style.setProperty('--tini-top', `${H - base}px`);
    card.style.setProperty('--tini-s', `${s}px`);
    $('hero-pal').style.cssText += `;left:${x - s * 1.5 - 86}px;top:${H - base - 88}px`;
    hero?.spot({ x, base: base + 4, s });
    hero?.pose(sleepy() ? 'doze' : 'perch');
    palSpot = next && { ...next, x: x - s * 1.5 - 30 - next.grow * 20, base: base - 2, z: 0 };
    hero?.friend(palSpot);
}
/** Sohbet karttan büyüyerek açılırken kullanılır: kartın, selamın ve Tını'nın ekrandaki yeri. Kart görünmüyorsa null */
export function heroSpot() {
    const card = $('hero-tini')?.parentElement, r = card?.getBoundingClientRect();
    if (!r?.width || r.bottom < 120 || r.top > innerHeight - 120) return null;
    const v = (k) => parseFloat(card.style.getPropertyValue(k)) || 0, hi = $('hero-hello');
    return { rect: r, hello: hi.getBoundingClientRect(), font: parseFloat(getComputedStyle(hi).fontSize), tini: hero?.live ? { x: r.left + v('--tini-x'), y: r.top + v('--tini-top') - 4, s: v('--tini-s') } : null, pal: palSpot && { ...palSpot, x: r.left + palSpot.x, y: r.bottom - palSpot.base } };
}
const pal = () => friends ? shape?.(friends, 92) || null : null;
/** Seçili dost; aç kalınca ya da büyüyünce görünüşü değişir */
function paintPal(list) {
    friends = list;
    const next = pal(), mine = next && list.list[next.kind];
    $('hero-tini').parentElement.classList.toggle('has-pal', Boolean(next));
    $('hero-pal').classList.toggle('hidden', !next);
    if (mine) {
        $('hero-pal').setAttribute('aria-label', `${mine.name}: ${next.mood === 'hungry' ? 'acıktı, ' : ''}dostlar ekranını aç`);
        $('hero-pal').style.backgroundImage = hero ? '' : `url("assets/pals/${next.kind}.webp?v=20270101-2")`;
    }
    place();
}
function followPal(uid, mine) {
    import('./pals.js').then(m => {
        if (mine !== token) return;
        pals = m; shape = m.palShape;
        leave?.();
        leave = m.watchPals(uid, paintPal);
    }).catch(err => console.warn('Dost yüklenemedi:', err));
}
export function paintHero(data) {
    day = { ...data };
    paintHello();
    paintDay();
}

async function ask(voice) {
    if (!document.body.classList.contains('ai-chat-open')) await window.toggleAiChatPanel({ grow: true });
    if (voice) window.startAiVoice?.();
}
function bind() {
    if (bound) return;
    bound = true;
    // Parmak değer değmez indirilir; ilk açılış da beklemez
    document.querySelector('.hero-bar').addEventListener('pointerdown', () => { import('./ai-chat.js').catch(() => {}); }, { once: true, passive: true });
    $('hero-ask').addEventListener('click', () => ask(false));
    $('hero-mic').addEventListener('click', () => ask(true));
    $('hero-mic').classList.toggle('hidden', !canRecord());
    $('hero-tap').addEventListener('click', () => { if (hero?.live) tini.tapTini(); else ask(false); });
    $('hero-pal').addEventListener('click', () => { const p = pal(); if (p) palSound(p.kind, { grow: p.grow, quiet: sleepy() }); });     // ekranını nav-tab açar
    document.addEventListener('mizirap:questsChanged', (e) => { quests = e.detail || []; paintDay(); });
    new ResizeObserver(place).observe($('hero-tini'));
    // Yeni kayıt girilince sevinirler
    document.addEventListener('mizirap:summaryChanged', () => { hero?.hop(); hero?.friendDo('love'); });
}

export function startHero(uid) {
    const mine = ++token;
    bind();
    paintHello();
    fetchSharedProfile(uid).then(p => { if (mine === token) { name = String(p?.name || '').trim().split(/\s+/)[0].slice(0, 16); paintHello(); } }).catch(() => {});
    const later = window.requestIdleCallback || ((f) => setTimeout(f, 200));
    if (light()) followPal(uid, mine);
    if (light() || hero) return;
    setTimeout(() => later(() => load().then(m => {
        if (mine !== token || hero) return;
        hero = m.mount($('hero-tini'), { pose: sleepy() ? 'doze' : 'perch' });
        $('hero-tini').classList.toggle('has-stage', hero.live);
        import('./cling.js').then(c => c.startCling(m)).catch(err => console.warn('Tını pencerelere tutunamıyor:', err));
        place();
        if (!sleepy()) setTimeout(() => hero?.hop(), 500);
    }).catch(err => console.warn('Tını yüklenemedi:', err)).finally(() => { if (mine === token) followPal(uid, mine); })), 900);
}

/** Giriş ekranı: teknesinin kapağı açılır ve çıkar. Şifre yazılırken gözlerini kapatır */
export function showAuthTini() {
    if (auth || light()) return;
    const mine = ++authToken;
    load().then(m => {
        if (mine !== authToken || auth) return;
        auth = m.mount($('auth-tini'), { pose: 'bowl' });
        auth.hatch();
        $('auth-tini').onclick = () => m.tapTini();
        const screen = $('auth-screen');
        screen.addEventListener('focusin', e => auth?.state(e.target.type === 'password' ? 'shy' : 'idle'));
        screen.addEventListener('focusout', () => auth?.state('idle'));
    }).catch(err => console.warn('Tını yüklenemedi:', err));
}
export function hideAuthTini() { authToken++; auth?.release(); auth = null; }

export function clearHero() {
    token++;
    leave?.();
    pals?.clearPals();
    leave = pals = null;
    paintPal(null);
    quests = []; day = {};
    hero?.release();
    hero = null;
    name = '';
    if ($('hero-left')) $('hero-left').textContent = '';
}
