// Kitap dosyaları: cihazda saklama (IndexedDB) ve PDF/EPUB açma. Dosya hiçbir yere gönderilmez.
// open() iki türü aynı biçimde verir: { kind, title, author, lang, count, sizes[], toc[{ title, sec, id }], section(i) -> DocumentFragment, close(), pdf? }
// EPUB'da bölüm = kitabın iç dosyası, PDF'te bölüm = sayfa.
const DB = 'mizirap-books', STORE = 'files';
export const MAX_FILE = 150 * 1024 * 1024;
const MAX_UNPACKED = 400 * 1024 * 1024;
const CHARS_PER_PAGE = 1500;        // EPUB'da sayfa yoktur; boşluksuz 1500 harf bir sayfa sayılır

// ---------- Cihazdaki dosyalar ----------
const keyOf = (uid, id) => `${uid}/${id}`;
function store(mode, work) {
    return new Promise((resolve, reject) => {
        const opening = indexedDB.open(DB, 1);
        opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
            const base = opening.result, tx = base.transaction(STORE, mode);
            const req = work(tx.objectStore(STORE));
            tx.oncomplete = () => { base.close(); resolve(req?.result); };
            tx.onerror = tx.onabort = () => { base.close(); reject(tx.error || req?.error); };
        };
    });
}
export async function saveFile(uid, id, { buffer, name, kind }) {
    navigator.storage?.persist?.().catch(() => {});       // yer daralınca tarayıcı dosyayı silmesin
    await store('readwrite', s => s.put({ buffer, name, kind }, keyOf(uid, id)));
}
export const readFile = (uid, id) => store('readonly', s => s.get(keyOf(uid, id)));
export const removeFile = (uid, id) => store('readwrite', s => s.delete(keyOf(uid, id)));
/** Bu cihazda dosyası olan kitapların kimlikleri */
export async function fileIds(uid) {
    const keys = await store('readonly', s => s.getAllKeys());
    return new Set(keys.filter(k => k.startsWith(`${uid}/`)).map(k => k.slice(uid.length + 1)));
}
export async function removeAllFiles(uid) {
    for (const id of await fileIds(uid)) await removeFile(uid, id);
}

/** Seçilen dosyayı okur: { buffer, name, kind, size } */
export async function takeFile(file) {
    if (file.size > MAX_FILE) throw new Error('Dosya çok büyük. En fazla 150 MB yükleyebilirsin.');
    const buffer = await file.arrayBuffer();
    const head = new Uint8Array(buffer, 0, Math.min(1024, buffer.byteLength));
    const text = String.fromCharCode(...head);
    const kind = text.includes('%PDF-') ? 'pdf' : text.startsWith('PK') ? 'epub' : null;
    if (!kind) throw new Error('Bu dosya PDF ya da EPUB değil.');
    return { buffer, name: file.name, kind, size: file.size };
}

export const open = (buffer, kind) => kind === 'pdf' ? openPdf(buffer) : openEpub(buffer);
export const pagesOf = (book) => book.kind === 'pdf' ? book.count : Math.max(1, Math.round(book.sizes.reduce((a, b) => a + b, 0) / CHARS_PER_PAGE));

// Dosyanın içindeki bilgi çoğu PDF'te boş ya da anlamsızdır (bilgisayar adı, site adı); o zaman dosya adına bakılır
const NOT_AUTHOR = /^(user|admin|administrator|pc|hp|asus|acer|lenovo|dell|casper|toshiba|windows|microsoft|owner|unknown|author|yazar|bilinmiyor|anonymous|kullanıcı)([ -]?(pc|inc\.?))?$|[\d@_]|www|\.(com|org|net)/i;
const same = (a, b) => a.toLocaleLowerCase('tr') === b.toLocaleLowerCase('tr');
/** { title, author, pages }: bulunamayan yazar boş kalır */
export function describe(book, fileName) {
    const bare = fileName.replace(/\.(pdf|epub)$/i, '').replace(/_+/g, ' ')
        .replace(/[([][^)\]]*(z-?lib|library|\.(com|org|net)|pdfdrive)[^)\]]*[)\]]/gi, ' ').replace(/\s+/g, ' ').trim();
    let title = book.title, author = NOT_AUTHOR.test(book.author) ? '' : book.author;
    const tail = bare.match(/^(.+?) \(([^()]+)\)$/), parts = bare.split(/ [-–] /).map(p => p.trim()).filter(Boolean);
    let [name, writer] = [bare, ''];
    if (tail && !/\d/.test(tail[2])) [, name, writer] = tail;
    else if (parts.length === 2 && /\d/.test(parts[0]) && !/\d/.test(parts[1])) [name, writer] = parts;
    else if (parts.length === 2 && !/\d/.test(parts[0])) {
        // "Yazar - Kitap" yaygın sıradır; içindeki ad ya da yazar tersini gösteriyorsa çevrilir
        [writer, name] = parts;
        if ((title && same(title, writer)) || (author && same(author, name))) [name, writer] = parts;
    }
    return { title: (title || name || 'İsimsiz').slice(0, 200), author: (author || writer).slice(0, 120), pages: pagesOf(book) };
}

const dense = (s) => s.replace(/\s+/g, '').length;
const el = (tag, text) => { const e = document.createElement(tag); if (text) e.textContent = text; return e; };

// ---------- EPUB ----------
// Kitabın HTML'i olduğu gibi sayfaya girmez: yalnızca bu etiketler, özellikleri atılarak yeniden kurulur
const KEEP = new Set('p h1 h2 h3 h4 h5 h6 em i strong b u s sub sup br hr blockquote ul ol li dl dt dd table thead tbody tfoot tr td th figure figcaption pre code small cite q'.split(' '));
const DROP = new Set('script style link meta title head iframe object embed form input button select textarea audio video canvas math noscript template'.split(' '));
const IMAGE_TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };

const plain = (href) => { const s = href.split('#')[0]; try { return decodeURIComponent(s); } catch { return s; } };
function resolve(base, href) {
    const parts = base.split('/').slice(0, -1);
    for (const p of plain(href).split('/')) { if (p === '..') parts.pop(); else if (p && p !== '.') parts.push(p); }
    return parts.join('/');
}

async function openEpub(buffer) {
    const { unzipSync } = await import('./assets/vendor/unzip.js?v=1');
    const bytes = new Uint8Array(buffer), names = new Set();
    let total = 0;
    const damaged = () => new Error('EPUB dosyası açılamadı. Dosya bozuk olabilir.');
    try {
        unzipSync(bytes, { filter: (f) => { names.add(f.name); total += f.originalSize; return false; } });
    } catch { throw damaged(); }
    if (total > MAX_UNPACKED) throw new Error('Bu EPUB açılamayacak kadar büyük.');
    const raw = (name) => names.has(name) ? unzipSync(bytes, { filter: f => f.name === name })[name] : null;
    const decode = (b) => new TextDecoder(b[0] === 0xFF && b[1] === 0xFE ? 'utf-16le' : b[0] === 0xFE && b[1] === 0xFF ? 'utf-16be' : 'utf-8').decode(b);
    const xml = (name, type = 'application/xml') => {
        const b = raw(name);
        if (!b) return null;
        const text = decode(b);
        let d = new DOMParser().parseFromString(text, type);
        if (d.querySelector('parsererror')) d = new DOMParser().parseFromString(text, 'text/html');
        return d;
    };
    const all = (node, tag) => [...node.getElementsByTagName('*')].filter(e => e.localName.toLowerCase() === tag);

    const locks = xml('META-INF/encryption.xml');
    if (locks && all(locks, 'cipherreference').some(c => /\.(x?html?|xml)$/i.test(c.getAttribute('URI') || ''))) throw new Error('Bu kitap kopya korumalı (DRM), uygulamada açılamaz.');
    const container = xml('META-INF/container.xml');
    const opfPath = container && all(container, 'rootfile')[0]?.getAttribute('full-path');
    const opf = opfPath && xml(opfPath);
    if (!opf) throw damaged();

    const items = new Map(all(opf, 'item').map(i => [i.getAttribute('id'), { path: resolve(opfPath, i.getAttribute('href') || ''), type: i.getAttribute('media-type') || '', props: i.getAttribute('properties') || '' }]));
    const spine = all(opf, 'itemref').map(r => items.get(r.getAttribute('idref'))).filter(i => i && names.has(i.path) && /html|xml/.test(i.type));
    if (!spine.length) throw damaged();
    const at = new Map(spine.map((s, i) => [s.path, i]));
    const meta = (tag) => all(opf, tag)[0]?.textContent.trim() || '';

    const sizes = unzipSizes(bytes, unzipSync, spine, decode);
    const toc = readToc();
    let urls = [];

    function readToc() {
        const nav = [...items.values()].find(i => /\bnav\b/.test(i.props));
        const out = [];
        const add = (title, base, href, deep) => { const sec = at.get(resolve(base, href)); if (title && sec !== undefined) out.push({ title, sec, id: href.split('#')[1] || '', deep }); };
        const d = nav && xml(nav.path, 'application/xhtml+xml');
        if (d) {
            const list = all(d, 'nav').find(n => [...n.attributes].some(a => a.localName === 'type' && a.value === 'toc')) || all(d, 'nav')[0];
            if (list) all(list, 'a').forEach(a => { let deep = 0; for (let p = a.parentNode; p && p !== list; p = p.parentNode) if (p.localName?.toLowerCase() === 'ol') deep++; add(a.textContent.trim(), nav.path, a.getAttribute('href') || '', deep > 1); });
        }
        if (!out.length) {
            const ncx = [...items.values()].find(i => /ncx/.test(i.type)), n = ncx && xml(ncx.path);
            if (n) all(n, 'navpoint').forEach(p => add(all(p, 'text')[0]?.textContent.trim(), ncx.path, all(p, 'content')[0]?.getAttribute('src') || '', p.parentNode.localName?.toLowerCase() === 'navpoint'));
        }
        return out;
    }

    function image(base, href) {
        const path = resolve(base, href || ''), type = IMAGE_TYPES[path.split('.').pop().toLowerCase()], data = type && raw(path);
        if (!data) return null;
        const img = el('img');
        img.src = URL.createObjectURL(new Blob([data], { type }));
        urls.push(img.src);
        img.alt = '';
        return img;
    }
    function copy(from, to, base) {
        for (const n of from.childNodes) {
            if (n.nodeType === 3) { to.append(n.data); continue; }
            if (n.nodeType !== 1) continue;
            const tag = n.localName.toLowerCase();
            if (DROP.has(tag)) continue;
            let made = null;
            if (tag === 'img' || tag === 'image') {
                made = image(base, n.getAttribute('src') || n.getAttribute('href') || n.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || n.getAttribute('xlink:href'));
                if (made) { made.alt = n.getAttribute('alt') || ''; to.append(made); }
                continue;
            }
            if (KEEP.has(tag)) made = el(tag);
            else if (tag === 'a') {
                const href = n.getAttribute('href') || '';
                const sec = /^[a-z][a-z0-9+.-]*:/i.test(href) ? undefined : href.startsWith('#') ? at.get(base) : at.get(resolve(base, href));
                made = el('span');
                if (sec !== undefined) { made.dataset.sec = sec; made.dataset.to = href.split('#')[1] || ''; made.setAttribute('role', 'link'); made.tabIndex = 0; }
            } else made = el(['div', 'section', 'article', 'main', 'aside', 'header', 'footer', 'center'].includes(tag) ? 'div' : 'span');
            const id = n.getAttribute('id');
            if (id) made.dataset.id = id;
            copy(n, made, base);
            to.append(made);
        }
    }

    return {
        kind: 'epub', title: meta('title'), author: meta('creator'), lang: meta('language').slice(0, 2).toLowerCase(), count: spine.length, sizes, toc,
        async section(i) {
            urls.forEach(u => URL.revokeObjectURL(u));
            urls = [];
            const out = document.createDocumentFragment(), d = xml(spine[i].path, 'application/xhtml+xml');
            const body = d && all(d, 'body')[0];
            if (body) copy(body, out, spine[i].path);
            return out;
        },
        close() { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; }
    };
}
/** Bölümlerin boşluksuz harf sayısı; ilerleme yüzdesi bundan çıkar */
function unzipSizes(bytes, unzipSync, spine, decode) {
    const wanted = new Set(spine.map(s => s.path)), files = unzipSync(bytes, { filter: f => wanted.has(f.name) });
    return spine.map(s => Math.max(1, dense(decode(files[s.path]).replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, '').replace(/&[#a-z0-9]+;/gi, 'x'))));
}

// ---------- PDF ----------
const PDF_VERSION = '4.10.38';
let pdfjs = null;
export function loadPdfjs() {
    pdfjs ||= import(`./assets/vendor/pdf.js?v=${PDF_VERSION}`).then(m => {
        m.GlobalWorkerOptions.workerSrc = new URL(`assets/vendor/pdf-worker.js?v=${PDF_VERSION}`, document.baseURI).href;
        return m;
    });
    pdfjs.catch(() => { pdfjs = null; });
    return pdfjs;
}

async function openPdf(buffer) {
    const lib = await loadPdfjs();
    let pdf;
    try {
        // Kitaplık belleği devralır, saklanan kopya bozulmasın diye çoğaltılır. isEvalSupported: dosyadan kod çalıştırılmaz
        pdf = await lib.getDocument({ data: new Uint8Array(buffer.slice(0)), isEvalSupported: false, enableXfa: false }).promise;
    } catch (err) {
        throw new Error(err?.name === 'PasswordException' ? 'Bu PDF şifreli. Şifresini kaldırıp yeniden yükle.' : 'PDF açılamadı. Dosya bozuk olabilir.');
    }
    const info = (await pdf.getMetadata().catch(() => null))?.info || {};
    const toc = [];
    const walk = async (list, deep) => {
        for (const o of list || []) {
            if (toc.length >= 400) return;
            try {
                const dest = typeof o.dest === 'string' ? await pdf.getDestination(o.dest) : o.dest;
                if (dest?.[0]) toc.push({ title: o.title.trim(), sec: typeof dest[0] === 'object' ? await pdf.getPageIndex(dest[0]) : dest[0], id: '', deep: deep > 0 });
            } catch { /* hedefi bozuk başlık atlanır */ }
            if (deep < 1) await walk(o.items, deep + 1);
        }
    };
    await walk(await pdf.getOutline().catch(() => null), 0);
    const junk = /^(microsoft word|untitled|adsız|başlıksız)|\.(docx?|indd|qxd|pdf)$/i;
    return {
        kind: 'pdf', pdf, lib, title: junk.test(info.Title || '') ? '' : (info.Title || '').trim(), author: (info.Author || '').trim(), lang: (info.Language || '').slice(0, 2).toLowerCase(),
        count: pdf.numPages, sizes: Array(pdf.numPages).fill(1), toc,
        section: async (i) => paragraphs(await (await pdf.getPage(i + 1)).getTextContent()),
        close() { pdf.loadingTask.destroy().catch(() => {}); }
    };
}

/** Sayfanın yazısını paragraflara böler. Harflerin sırası sayfa görünümüyle aynı kalır; altı çizilen yerler iki görünümde de tutar. */
function paragraphs(content) {
    const lines = [];
    let line = null;
    for (const it of content.items) {
        if (typeof it.str !== 'string') continue;
        const x = it.transform[4], y = it.transform[5], h = it.height || Math.abs(it.transform[3]) || 0;
        if (it.str.trim()) {
            if (!line || Math.abs(y - line.y) > Math.max(2, (line.h || h) * 0.6)) lines.push(line = { y, x, h, right: x, text: '' });
            else if (line.text && !/\s$/.test(line.text) && x - line.right > h * 0.2) line.text += ' ';
            line.text += it.str;
            line.right = Math.max(line.right, x + it.width);
            line.h = Math.max(line.h, h);
        } else if (line && it.str) line.text += ' ';
    }
    const out = document.createDocumentFragment();
    if (!lines.length) return out;
    const mid = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
    const size = mid(lines.map(l => l.h)), right = Math.max(...lines.map(l => l.right)), left = mid(lines.map(l => l.x));
    const gaps = lines.slice(1).map((l, i) => lines[i].y - l.y).filter(g => g > 0), gap = gaps.length ? mid(gaps) : size * 1.3;
    let block = null, last = null;
    for (const l of lines) {
        const head = l.h > size * 1.2, drop = last ? last.y - l.y : 0;
        const fresh = !block || head !== last.head || drop > gap * 1.45 || drop < -gap || l.x > left + size * 0.9 || (last.right < right - (right - left) * 0.2 && /[.!?:”"»…]\s*$/.test(last.text));
        if (fresh) out.append(block = el(head ? 'h3' : 'p'));
        else if (/\p{L}[-\u00AD]\s*$/u.test(last.text) && /^\p{Ll}/u.test(l.text)) {
            // Satır sonunda bölünen kelime birleşir; tire görünmez ama harf sayımında kalır
            const t = block.lastChild, cut = t.data.trimEnd();
            t.data = cut.slice(0, -1);
            const dash = el('span', cut.slice(-1));
            dash.className = 'rb-dash';
            block.append(dash);
        } else block.append(' ');
        block.append(l.text);
        last = { ...l, head };
    }
    return out;
}
