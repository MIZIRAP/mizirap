// Pati Dükkânı'nın ekranı: gün hazırlığı ve geliştirmeler, göstergeler, istek balonları, yıkama ve mama bakımı, gün sonu.
// Kurallar petshop-core.js, sahne petshop-scene.js, hayvanlar petshop-pets.js dosyasındadır. Dükkânın kaydını games.js tutar.
import { ACHES, ALBUM, COOP, DECOR, Day, FOODS, FRIENDS, GUESTS, MEAL_ROOM, MOODS, NOOKS, PENS, REMEDIES, ROOMS, STEP, STEPS, THROWS, TRUST, UPGRADES, WEARS, WISHES, buy, buyRoom, decorate, mealOf, nextRoom, owns, shopOf } from "./petshop-core.js";
import { BREEDS } from "./petshop-pets.js";
import { OWNERS, createScene, sculptLater, warm } from "./petshop-scene.js";
import { fx } from "./game-sound.js";

export const prepare = warm;
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const KEYS = { ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0], ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1] };
const DEAD = 6, PULL = 46;
const NEED_ICON = { yika: 'shower', besle: 'restaurant', tara: 'content_cut', bak: 'stethoscope', oyna: 'sports_baseball', kal: 'luggage', kirk: 'content_cut', nal: 'brush' }, GOOD_ICON = { mama: 'restaurant', oyuncak: 'sports_baseball', tasma: 'pets' }, STEP_ICON = { tara: 'waves', kes: 'content_cut', su: 'shower', kopuk: 'soap', durula: 'water_drop', kurut: 'air', kirp: 'content_cut', firca: 'brush', kazi: 'construction', sil: 'brush', yagla: 'opacity' };
const UP_ICON = { kuvet: 'shower', minder: 'chair', ayakkabi: 'steps', mama: 'restaurant', tarak: 'content_cut', raf: 'inventory_2', canta: 'stethoscope', yatak: 'bedtime', makas: 'content_cut' }, ROOM_ICON = { kuafor: 'content_cut', magaza: 'storefront', veteriner: 'stethoscope', pansiyon: 'bedtime', yuva: 'home', bahce: 'agriculture' }, VOICE = { kedi: 'meow', koyun: 'baa', midilli: 'neigh', tavuk: 'cluck' };
/** Küçük cinsin sesi ince, irisinin kalındır */
const PITCH = { pug: 1.3, corgi: 1.2, kanis: 1.25, dalmacyali: 0.95, husky: 0.9, kangal: 0.62, siyam: 1.25, ankara: 1.1, british: 0.86, iran: 0.92 };
/** Süs düğmelerindeki renk örnekleri */
const SWATCH = { pati: '#FBEFD9,#EFB078', cizgi: '#F6FBF5,#8FCDBA', cicek: '#FDEBEC,#EE8CA4', gece: '#4A5A94,#F7E3A0', mese: '#E2B482,#C08B57', ceviz: '#9A6A4C,#744A32', nane: '#A9DCCB,#FBF6E8', seker: '#F6B3BF,#FFF6F0', saksi: '#5DA84C,#EF7F68', ayicik: '#C98F58,#F0D3A8', akvaryum: '#7FD0EC,#F28A2E', papagan: '#E0353A,#2F6BD8', flama: '#EF7F68,#F6C04E', ampul: '#FFE08A,#FFB3A0', balon: '#5FA8E0,#A98BE0', yildiz: '#FFD75A,#FFF0B8', yesil: '#2FA38E,#2FA38E', mercan: '#EF6F5C,#EF6F5C', mavi: '#3F86DC,#3F86DC', mor: '#8F5CD0,#8F5CD0' };
/** Bir cinsle kaçıncı bakımda dostluk yıldızı gelir */
const FRIEND = [5, 20, 50];
const moodName = (id) => MOODS[id]?.name || 'Sakin';
/** Muayenenin adımları; ilerleme çubuğu dinleme ve tedavide dolar */
const EXAM = [{ icon: 'stethoscope', name: 'Dinle' }, { icon: 'search', name: 'Tanı' }, { icon: 'medication', name: 'Tedavi' }];
/** Yeni açılan bölümün anlatımı */
const OPENED = {
    kuafor: 'Tüyü karışanları kuaför masasına götür: tara, kes, süsle.',
    magaza: 'Depodan kutu al, rafa diz. Ödeme için kasanın arkasına geç.',
    veteriner: 'Ağrıyan yeri dinleyerek bul, doğru ilacı seç, o yere uygula.',
    pansiyon: 'Valizli misafiri boş odaya bırak. Kalanlar mama ve oyun ister, sahibi ertesi gün gelir.',
    yuva: 'Yuva arayanları her gün sev. Aile gelince isteğini oku, huyu uyan hayvanı öner.',
    bahce: 'Çiftçiler bahçe kapısında bekler. Tavuk kalkınca yumurtayı al. Rafa ve kasaya artık çırağın bakıyor.'
};
const NEWS = {
    1: 'Parmağını sürükleyerek yürü. Müşterinin yanına gidip hayvanı al, istediği yere götür.',
    2: 'Bugün Husky de geliyor. Bazı hayvanlar hem yıkama hem mama ister.',
    3: 'Bugün Van kedisi geliyor. Artık hayvanların huyu da var: ürkek olanı önce sev.',
    4: 'Balondaki halka müşterinin sabrını gösterir. Kırmızıya dönmeden yetiş.'
};
const NOTES = ['Güler yüz ve temiz tüy: müşteriler böyle geri gelir.', 'Mamayı çizgiye denk getirirsen bahşiş artar.', 'Önce sabrı azalan müşteriye git.', 'Bakımı biten hayvanı hemen sahibine götür.', 'Ürkek hayvanı önce sev, sonra bakıma başla.', 'Obur olana mamayı biraz fazla koy.', 'Uykucu hayvan ağır yürür, arkanda kalırsa bekle.', 'Oyuncu hayvan yerinde duramaz ama bahşişi boldur.', 'Hatıra defterinde bütün dostlarını görebilirsin.', 'Çiftçiler sabırlıdır, bahçeye boş kalınca in.', 'Aldığın her süs bahşişi yüzde bir artırır.'];

export function mount(root, { pet: store, onChange, onEnd }) {
    let shop = shopOf(store.read()), stopped = false, run = null, scene = null, raf = 0, last = 0, stock = 0, mode = 'ready', drag = null, brush = null, slow = 0, frames = 0, endTimer = 0, scrubAt = 0, part = 0, opened = null, page = 'dost', turning = 0, slot = 'duvar', tried = null, chirp = 4;
    const held = new Set(), bubbles = new Map();
    root.innerHTML = `
        <div class="sq-stage ps-stage" tabindex="-1">
            <div class="ps-bubbles" aria-hidden="true"></div>
            <div class="sq-hud"><div class="sq-top"><b class="ks-wave ps-day"></b><b class="ks-wave ps-left">${icon('pets')}<span></span></b><b class="sq-loot ps-cash">${icon('savings')}<span></span></b></div></div>
            <div class="sq-pops" aria-hidden="true"></div>
            <i class="ks-stick hidden" aria-hidden="true"><i></i></i>
            <p class="sq-banner" aria-live="polite"></p>
            <div class="ps-care hidden">
                <b class="ps-mood"></b><p class="ps-tell" aria-live="polite"></p>
                <div class="ps-wash"><ol></ol><span class="ps-bar"><i></i></span></div>
                <div class="ps-foods">${Object.entries(FOODS).map(([id, name]) => `<button type="button" data-food="${id}">${name}</button>`).join('')}</div>
                <div class="ps-wears">${Object.entries(WEARS).map(([id, name]) => `<button type="button" data-wear="${id}">${name}</button>`).join('')}</div>
                <div class="ps-cures">${Object.entries(REMEDIES).map(([id, name]) => `<button type="button" data-cure="${id}">${name}</button>`).join('')}</div>
                <div class="ps-match">
                    <div class="ps-who"><button type="button" data-look="-1" aria-label="Önceki hayvan">${icon('chevron_left')}</button><span><b></b><small></small><i></i></span><button type="button" data-look="1" aria-label="Sonraki hayvan">${icon('chevron_right')}</button></div>
                    <div class="ps-say"><button type="button" data-key="none">Uygun yok</button><button type="button" data-key="offer">Bu olsun</button></div>
                </div>
                <div class="ps-pour"><span class="ps-meter"><i></i><em></em></span><button type="button" data-key="pour">Basılı tut, dök</button></div>
            </div>
            <figure class="ps-snap hidden" aria-hidden="true"><img alt=""><figcaption><b></b><small></small></figcaption></figure>
            <div class="sq-start ps-start">
                <div class="sq-pick"><span><b></b><small></small></span></div>
                <div class="sq-foot">
                    <p class="sq-news" aria-live="polite"></p>
                    <div class="ps-ups"></div>
                    <div class="sq-row"><button type="button" class="ps-open" data-key="book" aria-label="Hatıra defteri">${icon('menu_book')}</button><button type="button" class="ps-open" data-key="decor" aria-label="Dükkânı süsle">${icon('format_paint')}</button><button type="button" class="sq-go" data-key="go">${icon('play_arrow')}<span></span></button></div>
                </div>
            </div>
            <section class="ps-decor hidden" aria-label="Dükkânı süsle">
                <header><p aria-live="polite"></p><button type="button" data-key="undecor" aria-label="Süslemeyi kapat">${icon('close')}</button></header>
                <nav>${Object.entries(DECOR).map(([id, d]) => `<button type="button" data-slot="${id}">${d.name}</button>`).join('')}</nav>
                <div class="ps-items"></div>
            </section>
            <section class="ps-book hidden" aria-label="Hatıra defteri">
                <header><button type="button" data-page="dost">Dostlar</button><button type="button" data-page="yuva">Yuvalar</button><button type="button" data-key="shut" aria-label="Defteri kapat">${icon('close')}</button></header>
                <div class="ps-pages"></div>
            </section>
        </div>
        <div class="gm-tools ps-tools"><button type="button" data-key="pause">${icon('pause')}<span>Durdur</span></button></div>`;
    const $ = (s) => root.querySelector(s), stage = $('.ps-stage'), start = $('.ps-start'), pops = $('.sq-pops'), banner = $('.sq-banner'), stick = $('.ks-stick'), knob = $('.ks-stick > i'), care = $('.ps-care'), layer = $('.ps-bubbles'), purse = $('.ps-cash');

    const float = (text, x, y, z, tone) => {
        if (pops.childElementCount > 7) return;
        const [px, py] = scene.toScreen(x, y, z), el = document.createElement('b');
        el.className = `is-${tone}`; el.textContent = text; el.style.left = `${Math.max(40, Math.min(stage.clientWidth - 40, px))}px`; el.style.top = `${Math.max(80, Math.min(stage.clientHeight - 30, py))}px`;
        pops.appendChild(el); setTimeout(() => el.remove(), 850);
    };
    const announce = (text, tone = '') => { banner.className = 'sq-banner'; void banner.offsetWidth; banner.textContent = text; banner.className = `sq-banner is-on ${tone}`; };
    const voice = (g) => fx(VOICE[BREEDS[g.pet.breed].kind] || 'bark', PITCH[g.pet.breed] || 1);

    // ---------- Hazırlık ekranı ----------
    const paintUps = () => {
        const room = nextRoom(shop), r = ROOMS[room];
        $('.ps-ups').innerHTML = (room ? `<button type="button" class="ps-room" data-room="${room}" ${shop.cash < r.price ? 'aria-disabled="true"' : ''}>${icon(ROOM_ICON[room])}<span><b>${r.name}</b><small>${r.about}</small></span><em>${r.price} ₺</em></button>` : '') + Object.entries(UPGRADES).filter(([, u]) => !u.room || shop.rooms[u.room]).map(([id, u]) => {
            const level = shop.up[id], price = u.prices[level], full = price === undefined;
            return `<button type="button" data-up="${id}" ${full || shop.cash < price ? 'aria-disabled="true"' : ''} aria-label="${u.name}, ${u.about}. ${full ? 'Tamamlandı' : `Düzey ${level + 1}, ${price} lira`}">${icon(UP_ICON[id])}<span><b>${u.name}</b><small>${u.about}</small><i>${u.prices.map((_, i) => `<i class="${i < level ? 'is-on' : ''}"></i>`).join('')}</i></span><em>${full ? icon('check') : `${price} ₺`}</em></button>`;
        }).join('');
    };
    // ---------- Hatıra defteri ----------
    const book = $('.ps-book'), pages = $('.ps-pages');
    const showBook = (id) => {
        page = id; book.classList.remove('hidden'); clearTimeout(turning);
        book.querySelectorAll('[data-page]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.page === id)));
        const shots = [], card = (shot, title, line, extra, tone = '') => { shots.push(shot); return `<figure class="${tone}"><span class="ps-shot"><img alt=""></span><figcaption><b>${title}</b><small>${line}</small>${extra}</figcaption></figure>`; };
        const stars = (n, of) => `<i class="ps-stars" aria-hidden="true">${of.map((_, i) => `<i class="${i < n ? 'is-on' : ''}">${icon('star')}</i>`).join('')}</i>`;
        if (id === 'dost') pages.innerHTML = FRIENDS.map(b => { const n = shop.book[b], next = FRIEND.find(v => v > n); return card({ breed: b }, BREEDS[b].name, n ? `${n} ${b === 'tavuk' ? 'toplama' : 'bakım'}${next ? `, yıldız için ${next - n} kaldı` : ''}` : 'Henüz tanışmadınız', stars(FRIEND.filter(v => v <= n).length, FRIEND), n ? '' : 'is-new'); }).join('');
        else pages.innerHTML = shop.album.length ? `<p>${shop.homes} hayvan yuva buldu${shop.homes > ALBUM ? `, son ${ALBUM} fotoğraf burada` : ''}</p>` + [...shop.album].reverse().map(a => card({ breed: a.breed, who: a.who, tone: a.tone }, a.name, `${BREEDS[a.breed].name}, ${moodName(a.mood).toLocaleLowerCase('tr')}<br>${a.day}. gün`, a.best ? '<em>Tam ona göre</em>' : '')).join('') : `<p>${shop.rooms.yuva ? 'Yuva bulan ilk hayvanın fotoğrafı buraya gelecek.' : 'Yuva köşesini açınca, yuva bulan hayvanların fotoğrafları burada toplanır.'}</p>`;
        pages.scrollTop = 0;
        // Fotoğraflar sırayla çekilir ki defter hemen açılsın
        const all = [...pages.querySelectorAll('img')]; let i = 0;
        const next = () => { if (stopped || book.classList.contains('hidden') || i >= all.length) return; all[i].src = scene.photo(shots[i]); all[i].parentElement.classList.add('is-in'); i++; turning = setTimeout(next, 16); };
        turning = setTimeout(next, 30);
    };
    const shutBook = () => { clearTimeout(turning); if (!book.classList.contains('hidden')) { book.classList.add('hidden'); $('[data-key="book"]').focus({ preventScroll: true }); } };
    // ---------- Süsleme: dokununca denenir, beğenilirse alınır ----------
    const decor = $('.ps-decor');
    const showDecor = (id = slot) => {
        slot = id; mode = 'decor'; scene.look(id); stage.classList.add('is-decor'); start.classList.add('hidden'); decor.classList.remove('hidden'); paintTools();
        decor.querySelectorAll('[data-slot]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.slot === slot)));
        const price = tried && DECOR[slot].items[tried][1];
        $('.ps-decor p').textContent = tried ? shop.cash < price ? `${price - shop.cash} ₺ daha gerek` : 'Beğendiysen bir daha dokun' : `Kasada ${shop.cash} ₺`;
        $('.ps-items').innerHTML = Object.entries(DECOR[slot].items).map(([k, [name, cost]]) => {
            const mine = owns(shop, slot, k), on = tried ? tried === k : shop.look[slot] === k, [a, b] = SWATCH[k].split(',');
            return `<button type="button" data-item="${k}" aria-pressed="${on}"><i style="background: linear-gradient(135deg, ${a} 50%, ${b} 50%)"></i><span><b>${name}</b><em class="${mine ? 'is-mine' : shop.cash < cost ? 'is-far' : ''}">${mine ? shop.look[slot] === k ? 'Kullanılıyor' : 'Senin' : tried === k && shop.cash >= cost ? `Al, ${cost} ₺` : `${cost} ₺`}</em></span></button>`;
        }).join('');
    };
    const tryItem = (k) => {
        const mine = owns(shop, slot, k);
        // Eldeki süs hemen takılır; yenisi önce denenir, ikinci dokunuşta alınır
        if (!mine && tried !== k) { tried = k; scene.style({ ...shop.look, [slot]: k }); fx('select'); }
        else { const next = decorate(shop, slot, k); if (!next) { fx('no'); return; } if (!mine) { announce('Çok yakıştı', 'is-gold'); scene.sparkle(); } fx(mine ? 'place' : 'win'); shop = next; tried = null; store.save(shop); scene.style(shop.look); }
        showDecor(); $(`[data-item="${k}"]`).focus({ preventScroll: true });
    };
    const shutDecor = () => { tried = null; stage.classList.remove('is-decor'); decor.classList.add('hidden'); scene.style(shop.look); run = new Day(shop, seed, OWNERS.length); scene.use(run); showStart('ready'); $('[data-key="decor"]').focus({ preventScroll: true }); };
    const showStart = (kind) => {
        book.classList.add('hidden'); root.querySelectorAll('.ps-open').forEach(b => b.classList.toggle('hidden', kind !== 'ready'));
        mode = kind; letGo(); start.classList.remove('hidden'); start.dataset.kind = kind;
        const paused = kind === 'paused', fresh = Object.keys(GUESTS).filter(b => GUESTS[b].from === shop.day && shop.day > 1);
        $('.sq-pick b').textContent = `${shop.day}. gün`;
        const leaving = shop.stay.filter(b => b.nights <= 1).length;
        $('.sq-pick small').textContent = `${run.plan.filter(p => !p.wish && !p.pickup).length || run.total} müşteri${shop.stay.length ? `, ${shop.stay.length} misafir${leaving ? ` (${leaving} dönüş)` : ''}` : ' bekleniyor'}, kasada ${shop.cash} ₺`;
        $('.sq-news').textContent = paused ? 'Dükkân bekliyor. Yarım kalan gün kaydedilmez.' : opened ? OPENED[opened] : NEWS[shop.day] || (fresh.length ? `Bugün ilk kez ${BREEDS[fresh[0]].name} geliyor.` : NOTES[shop.day % NOTES.length]);
        $('.ps-ups').classList.toggle('hidden', paused || (shop.day === 1 && !shop.cash));
        $('.sq-go > span:last-child').textContent = paused ? 'Sürdür' : 'Dükkânı aç';
        paintUps(); paintTools();
    };
    const paintTools = () => { $('[data-key="pause"]').disabled = mode !== 'play'; };
    const shown = {}, set = (key, value, paint) => { if (shown[key] !== value) { const old = shown[key]; shown[key] = value; paint(value, old); } };
    const paintHud = () => {
        set('day', shop.day, v => { $('.ps-day').textContent = `${v}. gün`; });
        set('left', `${run.served + run.lost + run.missed}/${run.total}`, v => { $('.ps-left span:last-child').textContent = v; });
        set('cash', shop.cash + run.earned, (v, old) => { $('.ps-cash > span:last-child').textContent = `${v} ₺`; if (v > old) { purse.classList.remove('is-up'); void purse.offsetWidth; purse.classList.add('is-up'); } });
        paintCare(); paintBubbles(); paintTools();
    };
    /** Balon sahibinin üstünde durur; sahibi ekranın dışındaysa kenarda yönünü gösterir */
    let above = 0, below = 0;       // kenardaki balonlar üst üste binmesin diye yan yana dizilir
    const pin = (el, g, up) => {
        const [sx, y] = scene.toScreen(g.x, up, g.z), h = stage.clientHeight, x = Math.min(stage.clientWidth - 34, sx) - (y < 88 ? above++ : y > h + 40 ? below++ : 0) * 66;
        el.style.translate = `${Math.max(34, x).toFixed(1)}px ${Math.max(88, Math.min(h - 18, y)).toFixed(1)}px`;
        el.style.setProperty('--left', `${Math.round(g.left * 100)}%`); el.classList.toggle('is-low', g.left < 0.34); el.classList.toggle('is-away', y < 40 || y > h + 40);
    };
    // İstek balonları: ne istediği ve sabrı
    const paintBubbles = () => {
        const seen = new Set(); above = below = 0;
        if (mode === 'play' && !run.care) for (const g of run.guests) {
            const mine = g.pet.with === 'me';
            const home = g.pet.with === 'room';
            if (g.state === 'oda' ? !g.needs.length && !mine : g.state !== 'bekle' && !mine) continue;
            seen.add(g.id);
            let el = bubbles.get(g.id);
            if (!el) { el = document.createElement('b'); layer.appendChild(el); bubbles.set(g.id, el); }
            const key = g.needs.join() + mine + home + g.state; if (el.dataset.key !== key) { el.dataset.key = key; el.innerHTML = g.needs.length ? g.needs.map(n => icon(NEED_ICON[n])).join('') : icon(home ? 'pets' : 'favorite'); el.classList.toggle('is-done', !g.needs.length && !home); }
            // Odadaki misafirin balonu odasının üstünde durur
            pin(el, g.state === 'oda' ? { x: NOOKS[g.slot].x, z: NOOKS[g.slot].z, left: g.left } : g, g.state === 'oda' ? 1.15 : 1.95);
        }
        if (mode === 'play' && !run.care) for (const s of run.shoppers) {
            if (s.state !== 'raf' && !(s.state === 'kasa' && s.there)) continue;
            seen.add(s.id);
            const pay = s.state === 'kasa', name = pay ? 'payments' : GOOD_ICON[s.buys];
            let el = bubbles.get(s.id); if (!el) { el = document.createElement('b'); layer.appendChild(el); bubbles.set(s.id, el); }
            if (el.dataset.key !== name) { el.dataset.key = name; el.innerHTML = icon(name); el.classList.toggle('is-pay', pay); }
            pin(el, s, 1.95);
        }
        // Aile her yerden görünür; sevilmek isteyenler yalnızca ekrandayken
        if (mode === 'play' && !run.care) for (const [o, name, up] of [...run.families.filter(f => f.state === 'bekle').map(f => [f, 'home', 1.95]), ...run.pups.filter(p => p.needs.length).map(p => [{ id: p.id, x: PENS[p.slot].x, z: PENS[p.slot].z, left: 1 }, 'favorite', 1.1])]) {
            if (name === 'favorite') { const y = scene.toScreen(o.x, up, o.z)[1]; if (y < 88 || y > stage.clientHeight) continue; }
            seen.add(o.id); let el = bubbles.get(o.id); if (!el) { el = document.createElement('b'); layer.appendChild(el); bubbles.set(o.id, el); }
            if (el.dataset.key !== name) { el.dataset.key = name; el.innerHTML = icon(name); el.classList.toggle('is-done', name === 'favorite'); }
            pin(el, o, up);
        }
        // Folluktaki yumurtalar
        if (mode === 'play' && !run.care && run.eggs) { const y = scene.toScreen(COOP.x, 2.3, COOP.z)[1]; if (y > 88 && y < stage.clientHeight) { seen.add('kumes'); let el = bubbles.get('kumes'); if (!el) { el = document.createElement('b'); el.innerHTML = icon('egg'); layer.appendChild(el); bubbles.set('kumes', el); } pin(el, { x: COOP.x, z: COOP.z, left: 1 }, 2.3); } }
        for (const [id, el] of bubbles) if (!seen.has(id)) { el.remove(); bubbles.delete(id); }
    };
    const paintCare = () => {
        const c = run.care, open = Boolean(c) && mode === 'play';
        set('care', open, v => { care.classList.toggle('hidden', !v); });
        if (!c) return;
        const pup = c.guest.pup, name = pup?.name || BREEDS[c.guest.pet.breed].name, steps = STEPS[c.need], wash = c.state === 'firca', mood = MOODS[c.guest.mood];
        set('steps', c.need, () => { $('.ps-wash ol').innerHTML = (steps?.map(s => ({ icon: STEP_ICON[s.id], name: s.name })) || (c.need === 'bak' ? EXAM : [])).map(s => `<li>${icon(s.icon)}<span>${s.name}</span></li>`).join(''); });
        const show = mood && !pup && c.state !== 'poz' && c.state !== 'tani' && (c.guest.mood !== 'urkek' || c.state === 'sev');
        set('mood', `${c.guest.id}${show}`, () => { if (show) $('.ps-mood').textContent = `${mood.name}: ${mood.about}`; $('.ps-mood').classList.toggle('hidden', !show); });
        set('kind', `${c.need}|${c.state}|${c.step}|${c.throws}|${c.guest.id}`, () => {
            care.dataset.state = c.state;
            $('.ps-tell').textContent = {
                topla: () => 'Tavuk kalkınca yumurtayı al', firca: () => steps[c.step].text, sev: () => pup ? `${name} sevilmek istiyor` : `${name} korkuyor, yavaşça okşa`, aile: () => WISHES[c.family.mood][c.family.kind], sus: () => `Sahibi ${WEARS[c.guest.wish].toLocaleLowerCase('tr')} istiyor`,
                ara: () => 'Dinleyerek ağrıyan yeri bul', tani: () => ACHES[c.guest.ache].text, uygula: () => 'Kırmızı yere uygula',
                oyna: () => c.throws ? `Bir daha at, ${THROWS - c.throws} atış kaldı` : 'Topu atmak istediğin yere dokun',
                sec: () => `${name} hangi mamayı yer?`, dok: () => 'Sarı aralığa gelince bırak', ye: () => 'Afiyet olsun',
                poz: () => ({ bak: 'Geçmiş olsun', kirk: 'Koyun hafifledi', nal: 'Toynağı pırıl pırıl', yumurta: 'Hepsi sepette', oyna: `${name} çok eğlendi`, sevgi: `${name} sana biraz daha güveniyor`, yuva: c.match === 'harika' ? `${name} ile aile hemen kaynaştı` : `Aile ${name} ile mutlu olacak` })[c.need] || `${name} aynaya bakıyor`
            }[c.state]();
            care.querySelectorAll('li').forEach((li, i) => { li.classList.toggle('is-on', i === c.step); li.classList.toggle('is-done', i < c.step); });
            if (c.state === 'aile') { $('.ps-who b').textContent = name; $('.ps-who small').textContent = `${BREEDS[pup.breed].name}, ${moodName(pup.mood).toLocaleLowerCase('tr')}`; $('.ps-who i').innerHTML = Array.from({ length: TRUST }, (_, i) => `<i class="${i < pup.trust ? 'is-on' : ''}">${icon('favorite')}</i>`).join(''); care.querySelectorAll('[data-look]').forEach(b => { b.disabled = run.pups.length < 2; }); }
            if (c.need === 'besle') { const m = mealOf(c.guest), em = $('.ps-meter em'); em.style.left = `${(m - MEAL_ROOM) * 100}%`; em.style.width = `${MEAL_ROOM * 200}%`; }
        });
        const full = wash ? part / steps[c.step].done : { sev: c.calm, ara: c.found / 0.9, uygula: c.heal / 1.3, topla: c.got / c.all }[c.state];
        if (full !== undefined) set('part', Math.min(100, Math.round(full * 100)), v => { $('.ps-bar i').style.width = `${v}%`; }); else if (c.need === 'besle') set('pour', Math.round(c.pour * 100), v => { $('.ps-meter i').style.width = `${v}%`; });
    };

    // ---------- Oyunun bildirdikleri ----------
    const events = () => {
        for (const e of run.events) {
            const g = e.guest;
            if (e.type === 'come') { if (g.farm) { voice(g); announce(`Bahçeye ${BREEDS[g.pet.breed].name.toLocaleLowerCase('tr')} geldi`, 'is-gold'); } else { scene.come(); fx('door'); } }
            else if (e.type === 'groomed') { scene.groomed(g); fx('power'); voice(g); }
            else if (e.type === 'egg') { scene.egg(e.nest); fx('place'); }
            else if (e.type === 'peck') { scene.peck(e.nest); fx('no'); fx('cluck'); $('.ps-tell').textContent = 'Gagaladı! Kalkmasını bekle'; }
            else if (e.type === 'stood') fx('cluck');
            else if (e.type === 'eggs') { scene.sold2(e.n); fx('coins', 3); float(`+${e.pay} ₺`, COOP.x, 1.9, COOP.z, 'gold'); }
            else if (e.type === 'laid') { fx('cluck'); announce('Tavuklar yine yumurtladı', 'is-gold'); }
            else if (e.type === 'stack') scene.filled();
            else if (e.type === 'family') { fx('door'); announce('Yuva köşesine bir aile geliyor', 'is-gold'); }
            else if (e.type === 'browse') { fx('select'); voice(run.care.guest); }
            else if (e.type === 'refuse') { fx('no'); announce(e.why === 'tur' ? `Biz ${run.care.family.kind === 'kedi' ? 'kedi' : 'köpek'} arıyorduk` : 'Bu huy bize pek uymaz', 'is-red'); }
            else if (e.type === 'match') { scene.matched(g); fx('win'); voice(g); const s = $('.ps-snap'); s.querySelector('img').src = scene.photo({ breed: g.pup.breed, who: e.family.who, tone: g.pup.tone }); s.querySelector('b').textContent = g.pup.name; s.querySelector('small').textContent = `${shop.day}. gün, yeni yuvasında`; s.classList.remove('hidden'); }
            else if (e.type === 'adopt') { $('.ps-snap').classList.add('hidden'); scene.adopted(g, e.family); fx('coins', 3); float(`+${e.gift} ₺`, e.family.x, 1.6, e.family.z, 'gold'); }
            else if (e.type === 'decline') { fx('pick'); announce('Aile başka bir gün uğrayacak'); }
            else if (e.type === 'wish') { voice(g); fx('pick'); }
            else if (e.type === 'sulk') { fx('no'); announce('Pansiyondaki misafir isteğinden vazgeçti', 'is-red'); }
            else if (e.type === 'board') { scene.board(g, e.lodger); fx('coins', 2); float(`+${e.pay} ₺`, g.x - 0.5, 1.5, g.z, 'gold'); announce(`${e.lodger.stay.nights > 1 ? 'İki gece' : 'Bir gece'} kalacak`, 'is-gold'); }
            else if (e.type === 'settle') { scene.happy(g.id); fx('good'); voice(g); }
            else if (e.type === 'calm') { scene.happy(g.id); fx('good'); voice(g); part = 0; }
            else if (e.type === 'found') { fx('good'); voice(g); }
            else if (e.type === 'healed') { scene.healed(g); fx('power'); voice(g); announce('Geçmiş olsun', 'is-gold'); }
            else if (e.type === 'toss') fx('pick');
            else if (e.type === 'catch') voice(g);
            else if (e.type === 'fetch') { fx('good'); scene.hearts(g.pet.x, 0.7, g.pet.z, 3); }
            else if (e.type === 'wait') voice(g);
            else if (e.type === 'take') { fx('pick'); scene.hearts(g.pet.x, 0.7, g.pet.z, 2); if (MOODS[g.mood]) float(MOODS[g.mood].name, g.pet.x, 1.3, g.pet.z, 'gold'); }
            else if (e.type === 'care') { letGo(); part = 0; fx(e.need === 'yika' ? 'splash' : 'pick'); }
            else if (e.type === 'step') { scene.stepDone(e.need, e.step, e.id); part = 0; fx('good'); if (e.need === 'yika' && e.step === 2) fx('splash'); }
            else if (e.type === 'shopper') { scene.shopper(e.shopper); fx('door'); }
            else if (e.type === 'grab') fx('pick');
            else if (e.type === 'box') fx('plug');
            else if (e.type === 'fill') { scene.filled(); fx('place'); if (e.n) float(`${e.n} ürün`, run.me.x, 1.7, run.me.z, 'gold'); }
            else if (e.type === 'sold') { scene.sold(e.shopper); fx('coins', 2); float(`+${e.pay + e.tip} ₺`, e.shopper.x, 1.5, e.shopper.z, 'gold'); }
            else if (e.type === 'pick') fx('select');
            else if (e.type === 'wrong') { fx('no'); $('.ps-tell').textContent = run.care?.need === 'bak' ? `${REMEDIES[e.tried] || 'Bu'} işe yaramaz, başka bir şey dene` : run.care?.need === 'tara' ? `Bu değil, ${WEARS[run.care.guest.wish].toLocaleLowerCase('tr')} istemişti` : 'Bu mama ona göre değil, ötekini dene'; }
            else if (e.type === 'serve') { fx('munch'); announce(e.q > 0.95 ? 'Tam kararında' : e.q > 0.7 ? 'Güzel' : 'Biraz fazla oldu', e.q > 0.7 ? 'is-gold' : ''); }
            else if (e.type === 'ready') { scene.happy(g.id); voice(g); if (e.need === 'yika') announce('Mis gibi oldu', 'is-gold'); }
            else if (e.type === 'wear') { scene.dressed(g); fx('power'); voice(g); announce('Çok yakıştı', 'is-gold'); }
            else if (e.type === 'paid') { scene.paid(g); fx('coins', 3); float(`+${e.pay + e.tip} ₺`, g.x - 0.5, 1.5, g.z, 'gold'); }
            else if (e.type === 'lost') { scene.angry(g); fx('bad'); announce('Bir müşteri beklemekten sıkıldı', 'is-red'); }
            else if (e.type === 'over') finish();
        }
        run.events.length = 0;
    };
    const finish = () => {
        mode = 'over'; letGo();
        const day = shop.day, { stars, earned, tips, served, lost, total } = run, won = served > 0;
        if (won) { store.save(run.result()); onChange({ done: true, pendingEnd: { won: true, record: day, stars } }, `${day}. gün`); scene.treasure(); announce('Gün bitti', 'is-gold'); fx('good'); }
        const found = run.album.map(a => a.name).join(' ve '), text = won ? `${run.picked ? `${run.picked} yumurta topladın. ` : ''}${found ? `${found} yuva buldu. ` : ''}${total} müşteriden ${served} kişi mutlu ayrıldı. ${earned} ₺ kazandın, ${tips} ₺ bahşişti.${lost ? ' Sabırsızlanan müşterilere önce git.' : stars < 3 ? ' 3 yıldız için hayvanları daha az beklet.' : ''}` : 'Bugün kimseye yetişemedin. Aynı günü yeniden açabilirsin.';
        endTimer = setTimeout(() => { if (!stopped) onEnd({ won, record: won ? day : day - 1, stars, title: won ? `${day}. gün bitti` : 'Zor bir gündü', text }); }, 2100);
    };

    // ---------- Bakım ----------
    /** Okşama, dinleme ve tedavi: parmağın altındaki aletle */
    const tend = (dt) => {
        const c = run.care;
        if (!c || !brush || !['sev', 'ara', 'uygula'].includes(c.state)) return;
        scrubAt -= dt;
        if (c.state === 'sev') { if (scene.pat(brush.x, brush.y)) run.soothe(dt); if (scrubAt < 0) { scrubAt = 0.3; fx('comb'); } return; }
        const near = scene.probe(brush.x, brush.y, c.state === 'ara' ? 'stetoskop' : c.tool);
        // Yaklaştıkça kalp sesi sıklaşır
        if (c.state === 'ara') { if (scrubAt < 0) { scrubAt = 0.75 - near * 0.5; fx('beat', near); } run.listen(near, dt); }
        else { if (scrubAt < 0 && near > 0.45) { scrubAt = 0.2; fx({ cimbiz: 'snip', bandaj: 'comb' }[c.tool] || 'pour'); } run.apply(near, dt); }
    };
    const throwAt = (x, y) => { const [a, b] = scene.floor(x, y); run.toss(a, b); };
    const rub = (dt) => {
        const c = run.care;
        if (c?.state !== 'firca' || !brush) return;
        const id = STEPS[c.need][c.step].id; part = scene.rub(brush.x, brush.y, dt);
        if ((scrubAt -= dt) < 0) { scrubAt = 0.16; fx({ kirp: 'shear', firca: 'comb', kazi: 'scrub', sil: 'comb', yagla: 'comb', kopuk: 'scrub', kurut: 'blow', tara: 'comb', kes: 'snip' }[id] || 'spray'); }
        if (run.wash(part)) part = 0;
    };
    const pour = (on) => { const c = run.care; if (c?.state !== 'dok') return; if (on) c.pouring = true; else if (c.pouring) { c.pouring = false; if (run.serve() === null) { $('.ps-tell').textContent = 'Biraz daha koy'; } } };

    // ---------- Döngü ----------
    const paused = () => document.hidden || document.body.classList.contains('mzr-sheet-open');
    const frame = (now) => {
        if (stopped) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
        if (mode === 'play' && paused()) showStart('paused');
        if (paused()) return;
        if (mode !== 'paused') { frames++; if (dt > 0.024) slow++; if (frames === 75) { if (slow > 34) scene.lower(); frames = slow = 0; } }
        if (mode === 'play') {
            const c = run.care;
            if (c) {
                if (held.size && ['firca', 'sev', 'ara', 'uygula'].includes(c.state)) { let x = 0, y = 0; for (const k of held) { x += KEYS[k]?.[0] || 0; y += KEYS[k]?.[1] || 0; } brush ||= { x: stage.clientWidth / 2, y: stage.clientHeight * 0.45, keys: true }; brush.x = Math.max(20, Math.min(stage.clientWidth - 20, brush.x + x * dt * 260)); brush.y = Math.max(60, Math.min(stage.clientHeight - 60, brush.y + y * dt * 260)); }
                rub(dt); tend(dt);
                if (run.care?.pouring) { run.pour(dt); if ((scrubAt -= dt) < 0) { scrubAt = 0.09; fx('pour'); } if (run.care.pour >= 1) pour(false); }
                run.eat(dt);
            }
            stock += dt; while (stock >= STEP && !run.over) { run.step(); stock -= STEP; }
            events();
            // Bahçede arada kuş sesi
            if (run.me.z > 19.5 && !run.care && (chirp -= dt) < 0) { chirp = 4 + Math.random() * 6; fx('bird'); }
        }
        scene.draw(mode === 'paused' ? 0 : dt, mode, mode === 'play' ? stock / STEP : 1);
        paintHud();
    };

    // ---------- Dokunma ve düğmeler ----------
    function letGo() { drag = null; brush = null; held.clear(); run?.steer(0, 0); stick.classList.add('hidden'); if (run?.care) run.care.pouring = false; }
    const begin = () => { start.classList.add('hidden'); mode = 'play'; last = performance.now(); stock = 0; paintTools(); };
    const byKeys = () => { let x = 0, z = 0; for (const k of held) if (KEYS[k]) { x += KEYS[k][0]; z += KEYS[k][1]; } const n = Math.hypot(x, z) || 1; run.steer(x / n, z / n); };
    const onKeyUp = (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (k === ' ' || k === 'Enter') pour(false); if (held.delete(k)) { if (brush?.keys && !held.size) brush = null; if (!drag) byKeys(); } };
    const local = (e) => { const box = stage.getBoundingClientRect(); return { x: e.clientX - box.left, y: e.clientY - box.top }; };
    stage.onpointerdown = (e) => {
        if (e.button || drag) return;
        if (e.target.closest('[data-key="pour"]')) { drag = { id: e.pointerId, pour: true }; pour(true); try { stage.setPointerCapture(e.pointerId); } catch { /* işaretçi bırakılmış olabilir */ } return; }
        if (e.target.closest('button') || mode !== 'play') return;
        const at = local(e); drag = { id: e.pointerId, x: at.x, y: at.y };
        if (run.care?.state === 'topla') { const i = scene.nest(at.x, at.y); if (i >= 0) run.grab(i); } else if (run.care?.state === 'oyna') throwAt(at.x, at.y); else if (run.care) brush = { ...at }; else { stick.style.translate = `${at.x}px ${at.y}px`; knob.style.translate = '0px 0px'; stick.classList.remove('hidden'); }
        try { stage.setPointerCapture(e.pointerId); } catch { /* işaretçi bırakılmış olabilir */ }
    };
    stage.onpointermove = (e) => {
        if (!drag || e.pointerId !== drag.id || mode !== 'play' || drag.pour) return;
        const at = local(e);
        if (run.care) { brush = { ...at }; return; }
        let dx = at.x - drag.x, dy = at.y - drag.y; const far = Math.hypot(dx, dy);
        if (far > PULL * 1.5) { const over = 1 - PULL * 1.5 / far; drag.x += dx * over; drag.y += dy * over; dx = at.x - drag.x; dy = at.y - drag.y; stick.style.translate = `${drag.x}px ${drag.y}px`; }
        const q = Math.hypot(dx, dy), n = Math.max(1, q / PULL), push = Math.max(0, Math.min(1, (q - DEAD) / (PULL - DEAD)));
        knob.style.translate = `${dx / n}px ${dy / n}px`; run.steer(dx / (q || 1) * push, dy / (q || 1) * push);
    };
    stage.onpointerup = stage.onpointercancel = stage.onlostpointercapture = (e) => { if (drag?.id !== e.pointerId) return; if (drag.pour) { drag = null; pour(false); } else letGo(); };
    root.onclick = (e) => {
        const { key, food, up, wear, room, cure, look, page: leaf, slot: tab, item } = e.target.closest('[data-key], [data-look], [data-page], [data-slot], [data-item], [data-cure], [data-food], [data-up], [data-wear], [data-room]')?.dataset || {};
        if (key === 'go' && (mode === 'ready' || mode === 'paused')) { fx('start'); begin(); }
        else if (key === 'book' && mode === 'ready') { fx('select'); showBook(page); book.querySelector(`[data-page="${page}"]`).focus({ preventScroll: true }); }
        else if (key === 'decor' && mode === 'ready') { fx('select'); showDecor(); $('.ps-decor [aria-pressed="true"]').focus({ preventScroll: true }); }
        else if (key === 'undecor') { fx('select'); shutDecor(); }
        else if (tab) { fx('select'); tried = null; scene.style(shop.look); showDecor(tab); }
        else if (item) tryItem(item);
        else if (key === 'shut') { fx('select'); shutBook(); }
        else if (leaf) { fx('select'); showBook(leaf); }
        else if (look && mode === 'play') run.browse(Number(look));
        else if (key === 'offer' && mode === 'play') run.offer();
        else if (key === 'none' && mode === 'play') run.decline();
        else if (key === 'pause' && mode === 'play') showStart('paused');
        else if (food && mode === 'play') run.pick(food);
        else if (wear && mode === 'play') run.dress(wear);
        else if (cure && mode === 'play') run.cure(cure);
        else if (room && mode === 'ready') {
            const next = buyRoom(shop, room);
            if (!next) { fx('no'); return; }
            shop = next; opened = room; store.save(shop); fx('win'); open(); announce(`${ROOMS[room].name} açıldı`, 'is-gold'); showStart('ready'); $('.sq-go').focus({ preventScroll: true });
        }
        else if (up && mode === 'ready') {
            const next = buy(shop, up);
            if (!next) { fx('no'); return; }
            shop = next; store.save(shop); fx('power'); run = new Day(shop, seed, OWNERS.length); scene.use(run); showStart('ready'); root.querySelector(`[data-up="${up}"]`)?.focus({ preventScroll: true });
        }
    };
    const watch = new ResizeObserver(() => { if (scene && !stopped) { scene.size(); scene.draw(0, mode); } });
    const seed = 1 + Math.floor(Math.random() * 1e6);

    /** Bölüm eklenince oda yeniden kurulur */
    const open = () => { scene?.dispose(); run = new Day(shop, seed, OWNERS.length); scene = createScene(stage, run); stage.prepend(scene.canvas); scene.size(); scene.draw(0, 'ready'); sculptLater([...new Set([...run.guests, ...run.pups].map(g => g.pet.breed).concat(run.plan.map(p => p.breed).filter(Boolean)))], () => !stopped); };
    open();
    onChange({ done: true }, `${shop.day}. gün`);
    showStart('ready');
    watch.observe(stage); window.addEventListener('keyup', onKeyUp); window.addEventListener('blur', letGo);
    raf = requestAnimationFrame(frame);
    return {
        press(key) {
            const k = key.length === 1 ? key.toLowerCase() : key;
            if (mode === 'decor') { if (k === 'Enter' || k === ' ') document.activeElement?.closest?.('.ps-decor button')?.click(); return; }
            if (!book.classList.contains('hidden')) { if (k === 'Enter' || k === ' ') document.activeElement?.closest?.('.ps-book button')?.click(); return; }
            if (run.care?.state === 'aile' && mode === 'play') { if (k === 'ArrowLeft' || k === 'a') run.browse(-1); else if (k === 'ArrowRight' || k === 'd') run.browse(1); else if (k === 'Enter' || k === ' ') (document.activeElement?.closest?.('.ps-match button') || $('[data-key="offer"]')).click(); return; }
            if (mode === 'ready' || mode === 'paused') { if (k === 'Enter' || k === ' ') { fx('start'); begin(); } return; }
            if (mode !== 'play') return;
            if (k === ' ' || k === 'Enter') { const { food, wear, cure } = document.activeElement?.dataset || {}; if (food) run.pick(food); else if (cure) run.cure(cure); else if (run.care?.nests) { const l = run.care.nests, i = l.findIndex(n => n.eggs && (!n.hen || n.up)); run.grab(i < 0 ? l.findIndex(n => n.eggs) : i); } else if (run.care?.state === 'oyna') run.toss(Math.random() * 4 - 1.5, -2.5 + Math.random() * 1.5); else if (wear) run.dress(wear); else pour(true); } else if (KEYS[k]) { held.add(k); if (!run.care) byKeys(); }
        },
        stop() { stopped = true; cancelAnimationFrame(raf); clearTimeout(endTimer); watch.disconnect(); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', letGo); scene?.dispose(); scene = null; }
    };
}
