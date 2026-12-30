// Hızlı okuma: 12 haftalık program ekranı ve egzersizler. Hesaplar reading-plan.js, metinler reading-data.js dosyasındadır.
import "./screens/reading.js";
import { db } from "./firebase-config.js";
import { doc, onSnapshot, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { closeSheet, openSheet } from "./sheet.js";
import { swipeTabs } from "./swipe.js";
import { slideTab } from "./motion.js";
import { formatLocalDateYMD } from "./utils.js";
import { ARTICLES, FINDINGS, MYTHS, SOURCES, STORIES } from "./reading-data.js";
import { KINDS, MAX_WPM, WEEKS, comprehension, countWords, currentSpeed, keyOf, measures, nextStep, paceFor, passed, skimSeconds, wpmOf } from "./reading-plan.js";

const EMPTY = { sessions: {}, wordsPerPage: null };

let currentUid = null;
let data = EMPTY;
let loaded = false;
let run = null;             // süren egzersiz: { key, week, kind, stop }
let wakeLock = null;
let bound = false;
let listening = false;

const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const paragraphs = (text) => text.split('\n\n');

// ---------- Kayıt ----------
const progressDoc = () => doc(db, 'users', currentUid, 'reading', 'progress');

function save(key, session, extra = {}) {
    const entry = { ...session, dateStr: formatLocalDateYMD() };
    // Çevrimdışıyken de hemen yerel kopyaya işlenir, sunucuya bağlantı gelince gider
    setDoc(progressDoc(), { sessions: { [key]: entry }, ...extra, updatedAt: serverTimestamp() }, { merge: true }).catch(err => {
        console.error('Okuma sonucu kaydedilemedi:', err);
        alert('Sonucun kaydedilemedi. İnternet bağlantını kontrol et.');
    });
}

function listen() {
    if (listening) return;
    listening = true;
    registerFirestoreListener('reading', onSnapshot(progressDoc(), (snap) => {
        const d = snap.data() || {};
        data = { sessions: d.sessions || {}, wordsPerPage: d.wordsPerPage || null };
        loaded = true;
        renderHome();
    }, (err) => {
        console.error('Okuma ilerlemesi okunamadı:', err);
        if (!loaded) $('reading-home').innerHTML = '<p class="mzr-text">İlerlemen okunamadı. İnternet bağlantını kontrol edip ekranı yeniden aç.</p>';
    }));
}

function unlisten() {
    if (!listening) return;
    listening = false;
    unregisterFirestoreListener('reading');
}

// ---------- Program ekranı ----------
function renderHome() {
    if (!loaded) {
        $('reading-home').innerHTML = '<div class="rd-wait"><div class="mzr-spinner"></div></div>';
        return;
    }
    const { sessions } = data;
    const step = nextStep(sessions);
    const today = formatLocalDateYMD();
    const doneToday = Object.values(sessions).some(s => s.dateStr === today);
    const started = Object.keys(sessions).length > 0;
    const kind = step?.kind || KINDS[3];

    $('reading-home').innerHTML = `
        <section class="mzr-card rd-next">
            <div class="rd-next-top">
                <span class="mzr-icon text-blue">${icon(kind.icon)}</span>
                <div><small>${step ? `${step.week}. hafta, ${step.day}. egzersiz` : 'Program tamamlandı'}</small><h2>${kind.name}</h2></div>
                <span class="rd-min">${kind.minutes} dk</span>
            </div>
            <p class="mzr-text">${homeNote(step, doneToday, started)}</p>
            <button type="button" class="mzr-btn ${doneToday ? 'mzr-secondary' : 'mzr-primary'}" id="reading-start">${doneToday ? 'Şimdi devam et' : 'Başla'}</button>
        </section>
        ${progressHtml(sessions)}
        <h2 class="rd-h">Program</h2>
        <div class="mzr-group">${Array.from({ length: WEEKS }, (_, i) => weekRow(i + 1, step)).join('')}</div>`;
    $('reading-start').onclick = () => begin(step);
    bindChart();
}

function homeNote(step, doneToday, started) {
    if (!step) return '12 haftayı bitirdin. Hızını korumak için kendi kitabınla süre tutmaya devam edebilirsin.';
    if (doneToday) return 'Bugünkü egzersizini yaptın. Kalan vaktinde kitabını oku, hızı en çok okuma miktarı artırır.';
    if (!started) return 'İlk egzersiz bugünkü hızını ölçer. Her zamanki gibi oku, acele etme.';
    return {
        olcum: 'Yeni bir öykü okuyup dört soru yanıtlayacaksın.',
        tekrar: 'Bu haftanın öyküsünü biraz daha hızlı bir tempoyla iki kez okuyacaksın.',
        goz: 'Kısa sürede bir yazının ana fikirlerini yakalayacaksın.',
        kitap: 'Okuduğun kitabı yanına al, 10 dakika süre tutacağız.'
    }[step.kind.id];
}

function progressHtml(sessions) {
    const list = measures(sessions);
    if (!list.length) return '';
    const tile = (label, value, unit) => `<div class="rd-tile"><small>${label}</small><strong>${value}</strong><span>${unit}</span></div>`;
    return `
        <h2 class="rd-h">İlerlemen</h2>
        <section class="mzr-card rd-progress">
            <div class="rd-tiles">
                ${tile('Başlangıç', list[0].wpm, 'kelime/dk')}
                ${tile('Şimdi', currentSpeed(sessions), 'kelime/dk')}
                ${tile('Anlama', `%${comprehension(sessions)}`, 'son 3 ölçüm')}
            </div>
            ${list.length > 1 ? chartHtml(list) : '<p class="mzr-note">Grafik ikinci haftanın ölçümünden sonra görünür.</p>'}
        </section>`;
}

const CHART = { w: 320, h: 140, left: 14, right: 14, top: 22, bottom: 20 };

function chartHtml(list) {
    const { w, h, left, right, top, bottom } = CHART;
    const speeds = list.map(s => s.wpm);
    const lo = Math.min(...speeds), span = Math.max(20, Math.max(...speeds) - lo);
    const x = (week) => left + (week - 1) / (WEEKS - 1) * (w - left - right);
    const y = (wpm) => h - bottom - 22 - (wpm - lo) / span * (h - top - bottom - 22);
    const ends = [list[0], list.at(-1)];
    return `
        <svg class="rd-chart" viewBox="0 0 ${w} ${h}" role="group" aria-label="Haftalık okuma hızı">
            <line class="rd-axis" x1="${left}" x2="${w - right}" y1="${h - bottom}" y2="${h - bottom}"/>
            ${[1, 4, 8, 12].map(k => `<text class="rd-tick" x="${x(k)}" y="${h - 5}" text-anchor="middle">${k}</text>`).join('')}
            <polyline class="rd-line" points="${list.map(s => `${x(s.week)},${y(s.wpm)}`).join(' ')}"/>
            ${ends.map(s => `<text class="rd-label" x="${x(s.week)}" y="${y(s.wpm) + (s === list[0] && list[1].wpm > s.wpm ? 17 : -10)}" text-anchor="${s.week === 1 ? 'start' : s.week === WEEKS ? 'end' : 'middle'}">${s.wpm}</text>`).join('')}
            ${list.map(s => `<g class="rd-dot${passed(s) ? '' : ' is-low'}" data-week="${s.week}" tabindex="0" role="button" aria-label="${pointText(s)}"><circle class="rd-hit" cx="${x(s.week)}" cy="${y(s.wpm)}" r="13"/><circle cx="${x(s.week)}" cy="${y(s.wpm)}" r="4.5"/></g>`).join('')}
        </svg>
        <p class="mzr-note" id="reading-chart-note" aria-live="polite">Haftalara göre hızın (kelime/dk). ${list.some(s => !passed(s)) ? 'İçi boş noktada anlama düşüktü.' : 'Ayrıntı için noktaya dokun.'}</p>`;
}
const pointText = (s) => `${s.week}. hafta: dakikada ${s.wpm} kelime, ${s.total} sorudan ${s.correct} doğru`;

function bindChart() {
    const chart = document.querySelector('#reading-home .rd-chart');
    if (!chart) return;
    const show = (e) => {
        const week = Number(e.target.closest('[data-week]')?.dataset.week);
        if (!week) return;
        chart.querySelectorAll('.rd-dot').forEach(d => d.classList.toggle('is-on', Number(d.dataset.week) === week));
        $('reading-chart-note').textContent = `${pointText(measures(data.sessions).find(s => s.week === week))}.`;
    };
    ['click', 'pointerover', 'focusin'].forEach(type => chart.addEventListener(type, show));
}

function weekRow(week, step) {
    const s = data.sessions[keyOf(week, 1)];
    const done = KINDS.map((_, i) => Boolean(data.sessions[keyOf(week, i + 1)]));
    const count = done.filter(Boolean).length;
    const sub = s ? `Dakikada ${s.wpm} kelime · ${s.correct}/${s.total} doğru` : 'Dört egzersiz';
    return `<div class="mzr-row rd-week${step?.week === week ? ' is-now' : ''}">
        <span class="mzr-row-label">${week}. hafta<small>${sub}</small></span>
        <span class="rd-dots" role="img" aria-label="4 egzersizden ${count} tamam">${done.map(d => `<i class="${d ? 'is-on' : ''}"></i>`).join('')}</span>
    </div>`;
}

function openInfo() {
    const source = (key) => `<a href="${SOURCES[key][1]}" target="_blank" rel="noopener noreferrer">${SOURCES[key][0]}</a>`;
    const block = ([title, text, key]) => `<div class="rd-find"><h3>${title}</h3><p class="mzr-text">${text}</p>${source(key)}</div>`;
    $('reading-info-body').innerHTML = `
        <p class="mzr-text">Yetişkinler ana dilinde sessiz okurken dakikada ortalama 238 kelime okuyor. Bu, 190 çalışmanın ortalaması ve ağırlıkla İngilizce metinlerden geliyor. Türkçede ekler yüzünden kelimeler uzundur, sayın daha düşük çıkabilir. Kendini başlangıcınla karşılaştır. ${source('brysbaert')}</p>
        <h3 class="rd-h">Programda kullanılanlar</h3>
        <div class="mzr-group">${FINDINGS.map(block).join('')}</div>
        <h3 class="rd-h">Programa alınmayanlar</h3>
        <div class="mzr-group">${MYTHS.map(block).join('')}</div>`;
    openSheet('reading-info-modal');
}

// ---------- Egzersiz ----------
function begin(step) {
    const kind = step?.kind || KINDS[3];
    run = { key: step ? keyOf(step.week, step.day) : `k-${Date.now()}`, week: step?.week || WEEKS, kind, stop: null };
    if (history.state?.view !== 'view-reading-session') history.pushState({ view: 'view-reading-session' }, '', '?view=view-reading-session');
    window.showView('view-reading-session');
}

function leave() {
    if (history.state?.view === 'view-reading-session') history.back();
    else window.showView('view-reading');
}

async function keepAwake(on) {
    try {
        if (!on) { await wakeLock?.release(); wakeLock = null; return; }
        if (!wakeLock || wakeLock.released) wakeLock = await navigator.wakeLock?.request('screen') || null;
    } catch { wakeLock = null; }
}

// Ekranı değiştirir; önceki adımın sayaçlarını durdurur
function stage(html) {
    run.stop?.();
    run.stop = null;
    run.timed = false;
    $('reading-stage').innerHTML = html;
    $('app-container').scrollTop = 0;
    return $('reading-stage');
}

const lead = (title, items, note = '') => `
    <h2 class="rd-lead">${title}</h2>
    ${note ? `<p class="mzr-text rd-warn">${note}</p>` : ''}
    <ul class="rd-steps">${items.map(t => `<li>${t}</li>`).join('')}</ul>`;
const button = (label, attr = 'data-go', style = 'mzr-primary') => `<button type="button" class="mzr-btn ${style}" ${attr}>${label}</button>`;
const onGo = (root, fn, sel = '[data-go]') => { root.querySelector(sel).onclick = fn; };

const INTROS = { olcum: introMeasure, tekrar: introRepeat, goz: introSkim, kitap: introBook };
const story = () => STORIES[run.week - 1];
const article = () => ARTICLES[run.week - 1];

function introMeasure(note) {
    const root = stage(lead(story().title, [
        'Başla dediğinde metin açılır ve süre işler.',
        'Anlayarak oku. Bir cümleyi kaçırırsan geri dönebilirsin.',
        'Metnin sonundaki düğmeye basınca süre durur, sonra dört soru gelir.'
    ], note) + button('Okumaya başla'));
    onGo(root, () => readFree((seconds) => {
        const wpm = wpmOf(countWords(story().text), seconds);
        if (wpm > MAX_WPM) return introMeasure('Süre okumak için çok kısaydı, düğmeye erken basmış olabilirsin.');
        askGuess((guess) => ask(story().questions, (correct, total, review) => {
            const before = currentSpeed(data.sessions);
            const session = { wpm, correct, total, guess };
            save(run.key, session);
            const ok = passed(session);
            finish(`${wpm}`, 'kelime/dk', [
                `${total} sorudan ${correct} doğru. Tahminin ${guess} idi${guess === correct ? ', tam bildin' : guess > correct ? '. Anladığını düşündüğünden azını yakalamışsın' : '. Sandığından iyi anlamışsın'}.`,
                ok ? (before ? speedChange(wpm - before, before) : 'Bu senin başlangıç hızın. Bundan sonraki tempolar buna göre ayarlanacak.')
                    : 'Anlama düşük kaldığı için tempon artmayacak. Bir sonraki ölçümde biraz yavaşla.'
            ], review);
        }));
    }));
}
// Metin kısa olduğu için küçük farklar ölçüm oynamasıdır, ilerleme ya da gerileme diye sunulmaz
const speedChange = (d, before) => Math.abs(d) < before * 0.1 ? 'Hızın öncekine yakın. Kısa bir metinde bu kadar oynama olağandır.' : `Önceki hızından dakikada ${Math.abs(d)} kelime ${d > 0 ? 'hızlı' : 'yavaş'}.`;

function readFree(done) {
    const root = stage(`<article class="rd-text">${paragraphs(story().text).map(p => `<p>${p}</p>`).join('')}</article>${button('Bitirdim')}`);
    const start = performance.now();
    run.timed = true;
    onGo(root, () => done((performance.now() - start) / 1000));
}

// Kendi anlamasını tahmin etmek, okurken kendini izlemeyi öğretir
function askGuess(done) {
    const root = stage(`<h2 class="rd-lead">Dört sorudan kaçını bilirsin?</h2><p class="mzr-text">Soruları görmeden tahmin et.</p>
        <div class="rd-guess">${[0, 1, 2, 3, 4].map(n => `<button type="button" class="mzr-chip" data-n="${n}">${n}</button>`).join('')}</div>`);
    root.querySelector('.rd-guess').onclick = (e) => {
        const n = e.target.closest('[data-n]')?.dataset.n;
        if (n !== undefined) done(Number(n));
    };
}

function shuffled(list) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const k = Math.floor(Math.random() * (i + 1));
        [out[i], out[k]] = [out[k], out[i]];
    }
    return out;
}

function ask(questions, done) {
    const review = [];
    const show = (i) => {
        if (i === questions.length) return done(review.filter(r => r.ok).length, questions.length, review);
        const [q, right, ...wrong] = questions[i];
        const options = shuffled([right, ...wrong]);
        const root = stage(`<p class="mzr-note">Soru ${i + 1} / ${questions.length}</p><h2 class="rd-lead">${q}</h2>
            <div class="rd-options">${options.map((o, k) => `<button type="button" data-k="${k}">${o}</button>`).join('')}</div>`);
        root.querySelector('.rd-options').onclick = (e) => {
            const k = e.target.closest('[data-k]')?.dataset.k;
            if (k === undefined) return;
            review.push({ q, right, ok: options[k] === right });
            show(i + 1);
        };
    };
    show(0);
}

function introRepeat(note) {
    const { rounds, eased } = paceFor(data.sessions, run.week);
    const root = stage(lead(`${story().title}, yeniden`, [
        `İki tur okuyacaksın: önce dakikada ${rounds[0]}, sonra ${rounds[1]} kelime.`,
        'Renkli iz tempoyu gösterir. Gözünle onu izle, istersen geri dön.',
        'Öyküyü bildiğin için dikkatini akıcılığa verebilirsin.'
    ], note || (eased ? 'Bu hafta tempo daha hafif, önce anlamayı oturtuyoruz.' : '')) + button('1. turu başlat'));
    const second = () => {
        const mid = stage(`<h2 class="rd-lead">1. tur bitti</h2><p class="mzr-text">İkinci tur dakikada ${rounds[1]} kelime.</p>${button('2. turu başlat')}`);
        onGo(mid, () => readPaced(rounds[1], () => askFelt((felt) => {
            save(run.key, { wpm: rounds[1], felt });
            finish(`${rounds[1]}`, 'kelime/dk tempo', [felt === 'az' ? 'Takip etmek zor geldiyse sorun yok, gelecek hafta tempoyu hafifletiyoruz.' : 'Bu tempoda takip edebildin. Yeni ölçümünden sonra tempo yeniden ayarlanacak.']);
        })));
    };
    onGo(root, () => readPaced(rounds[0], second));
}

const CHUNK = 3;
function readPaced(wpm, done) {
    const root = stage(`<article class="rd-text">${paragraphs(story().text).map(p => {
        const words = p.split(/\s+/), parts = [];
        for (let i = 0; i < words.length; i += CHUNK) parts.push(`<span data-n="${words.slice(i, i + CHUNK).length}">${words.slice(i, i + CHUNK).join(' ')}</span>`);
        return `<p>${parts.join(' ')}</p>`;
    }).join('')}</article>${button('Turu bitir', 'data-go', 'mzr-secondary')}`);
    const spans = [...root.querySelectorAll('.rd-text span')];
    // Uzun kelimelere daha çok süre düşer, toplam süre istenen hızı tutar
    const letters = spans.map(s => s.textContent.length);
    const perLetter = countWords(story().text) / wpm * 60000 / letters.reduce((a, b) => a + b, 0);
    const box = $('app-container');
    const start = performance.now() + 700;
    let i = -1, due = start, timer = null;
    const step = () => {
        spans[i]?.classList.remove('is-on');
        i++;
        if (i === spans.length) { done(); return; }
        spans[i].classList.add('is-on');
        const r = spans[i].getBoundingClientRect();
        if (r.top > innerHeight * 0.62) box.scrollBy({ top: r.top - innerHeight * 0.3, behavior: 'smooth' });
        due += letters[i] * perLetter;
        timer = setTimeout(step, Math.max(0, due - performance.now()));
    };
    timer = setTimeout(step, 700);
    run.stop = () => clearTimeout(timer);
    run.timed = true;
    onGo(root, done);
}

function askFelt(done) {
    const root = stage(`<h2 class="rd-lead">Son turda ne kadarını takip edebildin?</h2>
        <div class="rd-options"><button type="button" data-k="hepsi">Hepsini</button><button type="button" data-k="cogu">Çoğunu</button><button type="button" data-k="az">Azını</button></div>`);
    root.querySelector('.rd-options').onclick = (e) => {
        const k = e.target.closest('[data-k]')?.dataset.k;
        if (k) done(k);
    };
}

function introSkim(note) {
    const a = article();
    const seconds = skimSeconds(countWords(a.text), currentSpeed(data.sessions));
    const root = stage(lead(a.title, [
        `${seconds} saniyen var, metnin yarısına ancak yeter.`,
        'Her paragrafın ilk cümlesini oku, ana fikri alınca sonrakine geç.',
        'Ayrıntıya takılma. Sorular ana fikirleri soracak.'
    ], note) + button('Başlat'));
    onGo(root, () => {
        const read = stage(`<div class="rd-left"><i></i></div><article class="rd-text">${paragraphs(a.text).map(p => `<p>${p}</p>`).join('')}</article>${button('Yeter, sorulara geç', 'data-go', 'mzr-secondary')}`);
        const start = performance.now();
        const bar = read.querySelector('.rd-left i');
        const timer = setInterval(() => {
            const left = 1 - (performance.now() - start) / 1000 / seconds;
            bar.style.scale = `${Math.max(0, left)} 1`;
            if (left <= 0) questions();
        }, 200);
        run.stop = () => clearInterval(timer);
        run.timed = true;
        const questions = () => ask(a.questions, (correct, total, review) => {
            save(run.key, { seconds, correct, total });
            finish(`${correct}/${total}`, 'ana fikir', [correct === total ? 'Kısa sürede ana fikirlerin hepsini yakaladın.' : 'Gelecek sefer paragraf başlarına daha çok, ortalarına daha az zaman ayır.', 'Göz gezdirme, bir yazının okumaya değip değmediğine karar verirken işe yarar. Öğrenmen gereken metinde yerini tutmaz.'], review);
        });
        onGo(read, questions);
    });
}

function introBook() {
    const root = stage(lead('Kendi kitabınla oku', [
        'Kitabını aç, başladığın sayfayı aklında tut.',
        'Yaklaşık 10 dakika, rahat ama oyalanmadan oku.',
        'Bitirince okuduğun sayfa sayısını yazacaksın.'
    ]) + button('Süreyi başlat'));
    onGo(root, () => {
        const read = stage(`<div class="rd-clock"><strong>0:00</strong><p class="mzr-text">10 dakika dolunca bulunduğun sayfayı bitir.</p></div>${button('Okumayı bitir')}`);
        // Telefon kilitlense de doğru kalsın diye saat farkı alınır
        const start = Date.now();
        const label = read.querySelector('strong');
        const timer = setInterval(() => {
            const s = (Date.now() - start) / 1000;
            label.textContent = clock(s);
            label.classList.toggle('is-done', s >= 600);
        }, 500);
        run.stop = () => clearInterval(timer);
        onGo(read, () => bookForm(Math.max(1, Math.round((Date.now() - start) / 60000))));
    });
}

function bookForm(minutes) {
    const field = (id, label, value, mode) => `<label class="mzr-field"><span class="mzr-label">${label}</span><input class="mzr-input" id="${id}" inputmode="${mode}" autocomplete="off" value="${value}"></label>`;
    const root = stage(`<h2 class="rd-lead">Ne kadar okudun?</h2>
        <div class="mzr-stack">
            ${field('reading-pages', 'Sayfa sayısı (yarım sayfa 0,5)', '', 'decimal')}
            ${field('reading-minutes', 'Dakika', minutes, 'numeric')}
            ${field('reading-wpp', 'Bir sayfadaki kelime', data.wordsPerPage || '', 'numeric')}
            <p class="mzr-note">Bir sayfada kaç satır olduğunu say, satırdaki kelime sayısıyla çarp. Sonraki sefer bu sayı hazır gelir.</p>
            <p class="mzr-text rd-warn hidden" id="reading-error" role="alert"></p>
        </div>${button('Kaydet')}`);
    onGo(root, () => {
        const num = (id) => Number($(id).value.trim().replace(',', '.'));
        const pages = num('reading-pages'), mins = num('reading-minutes'), wordsPerPage = Math.round(num('reading-wpp'));
        const fail = (text) => { $('reading-error').textContent = text; $('reading-error').classList.remove('hidden'); };
        if (!(pages > 0 && mins > 0 && wordsPerPage > 0)) return fail('Üç alana da sıfırdan büyük bir sayı yaz.');
        const wpm = wpmOf(pages * wordsPerPage, mins * 60);
        if (wpm > MAX_WPM) return fail(`Bu sayılarla dakikada ${wpm} kelime çıkıyor. Sayfa ya da kelime sayısını kontrol et.`);
        save(run.key, { wpm, pages, minutes: mins }, { wordsPerPage });
        finish(`${wpm}`, 'kelime/dk', ['Kitabı kapatıp okuduklarını kendine birkaç cümleyle anlat. Anlatamadığın yer, hızlı geçtiğin yerdir.', 'Kitabın zorluğu hızını değiştirir. Bu yüzden bu sayı grafiğe girmez.']);
    });
}

function finish(value, unit, lines, review = []) {
    keepAwake(false);
    const missed = review.filter(r => !r.ok);
    const root = stage(`
        <div class="rd-result"><strong>${value}</strong><span>${unit}</span></div>
        ${lines.map(t => `<p class="mzr-text">${t}</p>`).join('')}
        ${missed.length ? `<h3 class="rd-h">Kaçırdıkların</h3><div class="mzr-group">${missed.map(r => `<div class="mzr-row"><span class="mzr-row-label">${r.right}<small>${r.q}</small></span></div>`).join('')}</div>` : ''}
        ${button('Tamam')}`);
    onGo(root, leave);
}

/** Asistanın açtığı egzersiz; adını döndürür */
export async function startFromAssistant() {
    for (let i = 0; i < 80 && !loaded; i++) await new Promise(r => setTimeout(r, 50));
    if (!loaded) throw new Error('Okuma kaydı okunamadı. İnternet bağlantısını kontrol et.');
    const step = nextStep(data.sessions);
    begin(step);
    return step ? `${step.week}. hafta, ${step.kind.name}` : KINDS[3].name;
}

// ---------- Ekran olayları ----------
function onViewChanged(e) {
    const view = e.detail?.viewId;
    const playing = view === 'view-reading-session';
    document.body.classList.toggle('rd-reading', playing);
    if (playing) {
        if (!run) {
            history.replaceState({ view: 'view-reading' }, '', '?view=view-reading');
            window.showView('view-reading');
            return;
        }
        if (currentUid) listen();
        $('reading-title').textContent = run.kind.name;
        keepAwake(true);
        INTROS[run.kind.id]();
        return;
    }
    if (run) {
        run.stop?.();
        run = null;
        $('reading-stage').innerHTML = '';
        keepAwake(false);
    }
    if (view === 'view-reading') {
        renderHome();
        if (currentUid) listen();
    } else {
        unlisten();
    }
}

export function initReading(uid) {
    currentUid = uid;
    if (bound) return;
    bound = true;
    document.addEventListener('viewChanged', onViewChanged);
    document.addEventListener('visibilitychange', () => {
        if (!run) return;
        // Süre tutulan okuma yarıda kalırsa ölçüm geçersizdir
        if (document.hidden && run.timed) INTROS[run.kind.id]('Okurken uygulamadan çıktığın için süre geçersiz oldu. Baştan başlayalım.');
        else if (!document.hidden) keepAwake(true);
    });
    $('reading-info').addEventListener('click', openInfo);
    $('reading-exit').addEventListener('click', leave);
    document.querySelector('#reading-info-modal .mzr-scrim').addEventListener('click', () => closeSheet('reading-info-modal'));
    swipeTabs($('view-reading'), {
        canStep: (dir) => dir === -1 || dir === 1,
        content: () => $('reading-home'),
        onStep: (dir) => {
            const next = dir === -1 ? 'view-english' : dir === 1 ? 'view-tasks' : null;
            if (!next) return false;
            const seg = $('view-reading')?.querySelector('.view-tabs');
            slideTab(seg, dir, () => {
                history.replaceState({ view: next }, '', '?view=' + next);
                return window.showView(next);
            });
            return true;
        }
    });
}

export function clearReading() {
    unlisten();
    run?.stop?.();
    run = null;
    keepAwake(false);
    data = EMPTY;
    loaded = false;
    document.body.classList.remove('rd-reading');
    currentUid = null;
}
