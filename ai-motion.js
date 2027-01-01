// Sohbetin hareketleri: çubuktan çıkan söz, kelime kelime beliren yanıt, Tını'nın uzattığı kayıt fişi, yumuşak kaydırma.
// Veri okumaz. Azaltılmış harekette hepsi doğrudan son hâlini gösterir.
import { escapeHtml } from "./utils.js";

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const OUT = 'cubic-bezier(0.22, 1, 0.36, 1)', OVER = 'cubic-bezier(0.3, 1.45, 0.5, 1)';     // OVER hafifçe taşıp oturur

/** Listeyi en alta yumuşakça indirir; parmak değerse bırakır */
let gliding = 0;
export function glide(list) {
    cancelAnimationFrame(gliding);
    const from = list.scrollTop, end = () => list.scrollHeight - list.clientHeight;
    if (calm.matches || end() - from < 4) { list.scrollTop = list.scrollHeight; return; }
    const t0 = performance.now();
    let mine = from;
    const step = (t) => {
        if (Math.abs(list.scrollTop - mine) > 2) return;       // kullanıcı kaydırdı
        const u = Math.min(1, Math.max(0, (t - t0) / 380)), e = 1 - (1 - u) ** 3;
        list.scrollTop = from + (end() - from) * e;
        mine = list.scrollTop;
        if (u < 1) gliding = requestAnimationFrame(step);
    };
    gliding = requestAnimationFrame(step);
}

/** Bulanıklaşıp kaybolur; bitince çözülür */
export function melt(el) {
    if (calm.matches || !el?.animate) return Promise.resolve();
    return el.animate([{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: 'blur(12px)' }], { duration: 190, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
}
/** Bulanıktan netleşir */
export function clear(el) {
    el.getAnimations?.().forEach(a => a.cancel());
    if (!calm.matches && el.animate) el.animate([{ opacity: 0, filter: 'blur(10px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 320, easing: 'ease-out' });
}

/** Gönderilen söz yazma çubuğundan yükselir */
export function rise(bubble) {
    if (calm.matches || !bubble?.animate) return;
    bubble.style.transformOrigin = '0 100%';
    bubble.animate([{ opacity: 0, translate: '0 90px', scale: '0.7' }, { opacity: 1, offset: 0.3 }, { opacity: 1, translate: '0 0', scale: '1' }], { duration: 460, easing: OUT });
}

/** Metni kelime kelime belirtir. born: kelimelerin belirme anları; balon yeniden çizilse de kaldığı yerden sürer. Kalan süreyi döndürür */
export function reveal(box, born) {
    if (calm.matches) return 0;
    const now = performance.now(), walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) if (walker.currentNode.data.trim()) nodes.push(walker.currentNode);
    const parts = nodes.map(n => n.data.split(/(\s+)/)), total = parts.reduce((n, p) => n + p.filter(w => w.trim()).length, 0);
    const gap = Math.min(26, 900 / Math.max(1, total - born.length));     // uzun yanıt da bir saniyeden kısa sürede açılır
    while (born.length < total) born.push(Math.max(now, (born.at(-1) ?? now - gap) + gap));
    let i = 0;
    nodes.forEach((node, k) => {
        const out = document.createDocumentFragment();
        for (const w of parts[k]) {
            const age = w.trim() ? now - born[i++] : 999;
            if (age >= 420) { out.append(w); continue; }
            const s = document.createElement('span');
            s.className = 'ai-word';
            s.style.animationDelay = `${-age}ms`;
            s.textContent = w;
            out.append(s);
        }
        node.replaceWith(out);
    });
    return Math.max(0, (born.at(-1) ?? now) + 420 - now);
}
/** Belirme bitince kelime kutuları sökülür, metin tek parça kalır */
export function settleWords(box) { box.querySelectorAll('.ai-word').forEach(s => s.replaceWith(s.textContent)); box.normalize(); }

/** Yüksekliği değişen kart sertçe atlamaz: change() içeriği değiştirir */
export function morph(el, change) {
    const from = el.offsetHeight;
    change();
    const to = el.offsetHeight;
    if (calm.matches || !el.animate || Math.abs(from - to) < 2) return;
    el.animate([{ height: `${from}px`, overflow: 'hidden' }, { height: `${to}px`, overflow: 'hidden' }], { duration: 320, easing: OUT });
}

/** Mesajlar sırayla uçup gider; bitince çözülür */
export function sweep(list) {
    const rows = [...list.children].filter(el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).reverse();
    if (calm.matches || !rows.length) return Promise.resolve();
    return Promise.all(rows.map((el, i) => el.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: `${el.classList.contains('ai-me') ? 46 : -46}px 0` }], { duration: 200, delay: Math.min(i * 24, 160), easing: 'ease-in', fill: 'forwards' }).finished)).catch(() => {});
}

// ---------- Kayıt fişi ----------
// Her kaydın kendi simgesi ve hareketi vardır (style.css "ai-slip"): su dolar, para döner, sepete ürün düşer
const KINDS = {
    water: ['water_drop', 'blue'], food: ['restaurant', 'amber'], finance: ['payments', 'green'], shop: ['shopping_cart', 'green'], workout: ['fitness_center', 'blue'], stretch: ['self_improvement', 'purple'],
    meds: ['medication', 'purple'], body: ['monitor_weight', 'blue'], sleep: ['bedtime', 'purple'], study: ['assignment', 'blue'], media: ['menu_book', 'amber'], english: ['translate', 'blue'], remind: ['notifications', 'amber'],
    pets: ['pets', 'amber'], gone: ['delete', 'red'], fail: ['error', 'red'], note: ['check', 'green']
};
/** kind: KINDS anahtarı, label: küçük başlık, text: kaydın kendisi. from: fişin çıktığı nokta {x, y} (ekran pikseli) */
export function slip({ kind, label, text }) {
    const [icon, tone] = KINDS[kind] || KINDS.note, el = document.createElement('div');
    el.className = 'ai-slip';
    el.dataset.kind = KINDS[kind] ? kind : 'note';
    el.innerHTML = `<span class="ai-slip-icon text-${tone}"><span class="material-symbols-rounded" aria-hidden="true">${icon}</span></span><span class="ai-slip-text">${label ? `<small>${escapeHtml(label)}</small>` : ''}<b>${escapeHtml(text)}</b></span>${kind === 'fail' ? '' : '<svg class="ai-tick" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7.4 12.4l3.1 3.1 6.2-6.6"/></svg>'}`;
    return el;
}
export function throwSlip(el, from, order = 0) {
    if (calm.matches || !el.animate) return;
    const r = el.getBoundingClientRect(), dx = from ? from.x - (r.left + r.width / 2) : 0, dy = from ? from.y - (r.top + r.height / 2) : 30;
    el.style.setProperty('--wait', `${order * 110}ms`);
    el.animate([
        { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(0.12) rotate(-14deg)` },
        { opacity: 1, transform: `translate(${dx * 0.45}px, ${Math.min(dy * 0.35, 0) - 34}px) scale(0.62) rotate(5deg)`, offset: 0.42, easing: OVER },
        { opacity: 1, transform: 'none' }
    ], { duration: 620, delay: order * 110, easing: 'cubic-bezier(0.3, 0, 0.5, 1)', fill: 'backwards' });
}
