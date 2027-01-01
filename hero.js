// Ana sayfanın üst bölümü ve giriş ekranındaki Tını: selam, günün kalanı, soru çubuğu.
// Üç boyutlu hâli (tini.js) ekran çizildikten sonra iner; o gelene kadar aynı duruşun resmi görünür.
import { fetchSharedProfile } from "./sharedState.js";
import { canRecord } from "./voice.js";

const $ = (id) => document.getElementById(id);
let tini = null, hero = null, auth = null, name = '', bound = false, token = 0, authToken = 0;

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
    // Yeni kayıt girilince sevinir
    document.addEventListener('mizirap:summaryChanged', () => hero?.hop());
}

export function startHero(uid) {
    const mine = ++token;
    bind();
    paintHello();
    fetchSharedProfile(uid).then(p => { if (mine === token) { name = String(p?.name || '').trim().split(/\s+/)[0].slice(0, 16); paintHello(); } }).catch(() => {});
    if (light() || hero) return;
    const later = window.requestIdleCallback || ((f) => setTimeout(f, 200));
    setTimeout(() => later(() => load().then(m => {
        if (mine !== token || hero) return;
        hero = m.mount($('hero-tini'), { pose: sleepy() ? 'nap' : 'wave' });
        if (!sleepy()) setTimeout(paintHello, 3200);
    }).catch(err => console.warn('Tını yüklenemedi:', err))), 900);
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
    hero?.release();
    hero = null;
    name = '';
    if ($('hero-left')) $('hero-left').textContent = '';
}
