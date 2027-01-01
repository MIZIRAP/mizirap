// Ana sayfanın üst bölümü ve giriş ekranındaki Tını: selam, günün kalanı, soru çubuğu.
// Üç boyutlu hâli (tini.js) ekran çizildikten sonra iner; o gelene kadar aynı duruşun resmi görünür.
import { fetchSharedProfile } from "./sharedState.js";
import { canRecord } from "./voice.js";

const $ = (id) => document.getElementById(id);
let tini = null, hero = null, auth = null, name = '', bound = false, token = 0, authToken = 0, pals = null, shape = null, leave = null;
const PAL_ROOM = 104;      // dost için Tını'nın solunda açılan pay (style.css .has-pal ile aynı)

const load = () => tini ? Promise.resolve(tini) : import('./tini.js').then(m => (tini = m));
// Veri tasarrufu açıksa yalnızca resim kalır
const light = () => navigator.connection?.saveData === true;

/** 5-11 sabah, 11-18 gündüz, 18-23 akşam, sonrası gece */
export function helloFor(hour) {
    if (hour >= 5 && hour < 11) return 'Günaydın';
    if (hour >= 11 && hour < 18) return 'İyi günler';
    if (hour >= 18 && hour < 23) return 'İyi akşamlar';
    return 'İyi geceler';
}
const sleepy = () => { const h = new Date().getHours(); return h >= 23 || h < 5; };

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
    hero?.pose(sleepy() ? 'nap' : 'sit');
    $('hero-tini')?.classList.toggle('is-nap', sleepy());
}
/** Seçili dost Tını'nın yanında durur; aç kalınca ya da büyüyünce görünüşü değişir */
function paintPal(list) {
    const next = list ? shape?.(list, 98) : null, pal = next && list.list[next.kind];
    $('hero-tini').parentElement.classList.toggle('has-pal', Boolean(next));
    $('hero-pal').classList.toggle('hidden', !next);
    if (pal) {
        $('hero-pal').setAttribute('aria-label', `${pal.name}: ${next.mood === 'hungry' ? 'acıktı, ' : ''}dostlar ekranını aç`);
        $('hero-pal').style.backgroundImage = hero ? '' : `url("assets/pals/${next.kind}.webp?v=20270101-2")`;
    }
    hero?.friend(next && { ...next, x: 66, base: 27, space: PAL_ROOM, z: 0 });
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
    paintHello();
    if ($('hero-left')) $('hero-left').textContent = leftToday(data);
}

async function ask(voice) {
    if (!document.body.classList.contains('ai-chat-open')) await window.toggleAiChatPanel();
    if (voice) window.startAiVoice?.();
}
function bind() {
    if (bound) return;
    bound = true;
    $('hero-ask').addEventListener('click', () => ask(false));
    $('hero-mic').addEventListener('click', () => ask(true));
    $('hero-mic').classList.toggle('hidden', !canRecord());
    $('hero-tini').addEventListener('click', () => { if (hero?.live) tini.tapTini(); else ask(false); });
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
        hero = m.mount($('hero-tini'), { pose: sleepy() ? 'nap' : 'wave' });
        if (!sleepy()) setTimeout(paintHello, 3200);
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
    hero?.release();
    hero = null;
    name = '';
    if ($('hero-left')) $('hero-left').textContent = '';
}
