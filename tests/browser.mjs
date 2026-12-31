// Bütün ekranları ve pencereleri gerçek tarayıcıda açar: hata, yana taşma ya da açılmayan ekran varsa başarısız olur.
// Firebase yerine tests/stubs kullanılır; gerçek hesaba bağlanmaz. Çalıştırma: npm run test:browser
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/$/, '/index.html');
    try { const body = readFileSync(join(ROOT, path)); res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }).end(body); } catch { res.writeHead(404).end(); }
}).listen(0);
await new Promise(done => server.on('listening', done));
const url = `http://127.0.0.1:${server.address().port}/index.html`;
const stub = (name) => readFileSync(new URL(`./stubs/${name}.js`, import.meta.url), 'utf8');
const views = [...new Set([...readFileSync(join(ROOT, 'app.js'), 'utf8').matchAll(/^ {4}'(view-[\w-]+)': '\w+'/gm)].map(m => m[1]))].filter(v => !/(player|session|play|reader|view-game|foods-x)$/.test(v));
const problems = [];

const browser = await chromium.launch();
for (const [width, height] of [[390, 844], [320, 568]]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, serviceWorkers: 'block', locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
    await context.route('**/*', async (route) => {
        const to = route.request().url();
        if (to.startsWith('http://127.0.0.1')) return route.continue();
        const js = (body) => route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body });
        if (/firebasejs/.test(to)) return js(stub(/firestore/.test(to) ? 'firestore' : /auth/.test(to) ? 'auth' : 'app'));
        return route.abort();
    });
    await context.addInitScript(() => {
        const S = window.__STORE = new Map(), now = new Date(), day = now.toLocaleDateString('sv');
        const put = (k, v) => S.set(`users/u1/${k}`, { createdAt: now, updatedAt: now, ...v });
        put('settings/onboarding', { tourSeen: true, dismissed: true, completed: true });
        put('profile/data', { name: 'Deneme', gender: 'f', height: 168, weight: 62 });
        put('finance_categories/k', { name: 'Market', icon: 'category' }); put('finance_payment_methods/p', { name: 'Kart' });
        put('finance_transactions/t', { title: 'Alışveriş', amount: 120, type: 'expense', categoryId: 'k', paymentMethodId: 'p', dateStr: day });
        put('finance_subscriptions/s', { title: 'Telefon', amount: 500, dayOfMonth: 1, startDateStr: day, installments: 6, active: true, categoryId: 'k', paymentMethodId: 'p' });
        put('finance_goals/g', { name: 'Tatil', target: 1000, saved: 250, dateStr: null });
        put('books/b', { title: 'Kürk Mantolu Madonna', author: 'Sabahattin Ali', status: 'reading', readPages: 40, totalPages: 160 });
        put('movies/m', { title: 'Dark', type: 'series', status: 'watching', season: 1, episode: 2 });
        put('tasks/o', { title: 'Makale özeti', course: 'Yöntem', dueDate: day, steps: [{ t: 'Oku', done: false }], done: false });
        put(`body_logs/${day}`, { dateStr: day, weight: 62, waist: 74, sleepFrom: '23:00', sleepTo: '07:00', sleepMin: 480 });
        put('meds_items/i', { name: 'Omega 3', times: ['09:00'], frequency: 'daily', active: true, startDateStr: day });
    });
    const page = await context.newPage();
    let where = 'açılış';
    const report = (text) => { if (!/ERR_FAILED|ERR_ABORTED|vibrate/.test(text)) problems.push(`${width}px ${where}: ${text.slice(0, 200)}`); };
    page.on('pageerror', e => report(e.message));
    page.on('console', m => { if (m.type() === 'error') report(m.text()); });
    await page.goto(url);
    await page.waitForTimeout(1500);
    for (const view of ['view-dashboard', ...views]) {
        where = view;
        await page.evaluate(v => window.showView(v), view);
        await page.waitForTimeout(350);
        const [shown, wide] = await page.evaluate(v => [!document.getElementById(v)?.classList.contains('hidden') && Boolean(document.getElementById(v)), document.documentElement.scrollWidth - innerWidth], view);
        if (!shown && view !== 'view-market') report('ekran açılmadı');
        if (wide > 0) report(`${wide}px yana taşıyor`);
    }
    for (const id of await page.evaluate(() => [...document.querySelectorAll('.mzr-modal')].map(e => e.id).filter(Boolean))) {
        where = id;
        const out = await page.evaluate(async (i) => {
            const { closeSheet, openSheet } = await import('./sheet.js');
            openSheet(i);
            await new Promise(r => setTimeout(r, 600));     // pencere 460 ms'de yerine oturur
            const r = document.querySelector(`#${CSS.escape(i)} .mzr-sheet`)?.getBoundingClientRect();
            closeSheet(i);
            await new Promise(d => setTimeout(d, 320));
            return r ? [r.left, r.right, r.bottom] : null;
        }, id);
        if (out && (out[0] < -1 || out[1] > width + 1 || out[2] > height + 1)) report(`pencere ekrana sığmıyor (${out.map(Math.round)})`);
    }
    await context.close();
}
await browser.close();
server.close();
if (problems.length) { console.error([...new Set(problems)].join('\n')); process.exit(1); }
console.log(`${views.length + 1} ekran ve bütün pencereler iki boyutta sorunsuz açıldı.`);
