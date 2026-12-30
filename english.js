// İngilizce: A1–C2 programı, kelime tekrarı ve YDS, TOEFL, IELTS bölümleri. Bu dosya ekranları ve kaydı yönetir.
// Hesaplar english-core.js, sorular english-play.js, bulmaca english-puzzle.js, yazma ve konuşma english-write.js dosyasındadır.
import "./screens/english.js";
import { db } from "./firebase-config.js";
import { deleteDoc, doc, getDoc, increment, onSnapshot, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { closeSheet, openSheet, showConfirm } from "./sheet.js";
import { swipeTabs } from "./swipe.js";
import { slideTab } from "./motion.js";
import { escapeHtml as esc, foldText, formatLocalDateYMD } from "./utils.js";
import {
    readMarks, INTERVALS, LEVELS, PASS, STEPS, UNITS, buildDictionary, dayNumber, dueWords, graded, grammarLesson, ieltsBand, levelDone, levelUnits, listeningLesson, lookup,
    nextStep, pack, PLACE_SIZE, parseExam, parseLevel, parsePacks, pictureLesson, placementRound, placementVerdict, reviewQuestion, shuffle, spellingLesson, streak, testFrom, unitDone, unpack, wordGoal, wordLesson, wordStats, ydsLevel
} from "./english-core.js";
import { canSpeak, hush, say } from "./english-speech.js";
import { examQuestions, icon, play, playExam, reviewHtml, speakButton } from "./english-play.js";
import { playCrossword } from "./english-puzzle.js";
import { speakTasks, writeTask } from "./english-write.js";

const EMPTY = { level: null, goal: 20, steps: {}, days: {}, exams: {} };
const REVIEW_SIZE = 20;
const FINAL = { id: 'final', name: 'Düzey bitirme testi', icon: 'workspace_premium', minutes: 25 };
const EXAMS = {
    yds: {
        name: 'YDS', sub: '80 soruluk deneme ve 120 sınav kelimesi', level: 'B2 ve üzeri',
        facts: ['80 soru, 180 dakika, her soruda beş seçenek.', 'Yanlışlar doğruyu götürmez, bu yüzden boş bırakma.', 'Puan, doğru sayısının 1,25 katıdır.'],
        mocks: [{ key: 'yds-deneme', name: 'Tam deneme', seconds: 180 * 60, parts: null }]
    },
    toefl: {
        name: 'TOEFL iBT', sub: '2026 biçimi: okuma, dinleme, yazma, konuşma', level: 'B1 ve üzeri',
        facts: ['Ocak 2026\'da yenilenen biçime göre hazırlandı.', 'Puanlar 1 ile 6 arasında yarım basamaklarla verilir.', 'Gerçek sınav yaklaşık bir buçuk saat sürer.'],
        mocks: [{ key: 'toefl-okuma', name: 'Süreli okuma', seconds: 23 * 60, parts: ['words', 'daily', 'academic'] }, { key: 'toefl-dinleme', name: 'Süreli dinleme', seconds: 18 * 60, parts: ['response', 'conversation', 'announcement', 'talk'] }]
    },
    ielts: {
        name: 'IELTS Academic', sub: 'Okuma, dinleme, iki yazma görevi, konuşma', level: 'B1 ve üzeri',
        facts: ['Okuma 60, dinleme 30, yazma 60, konuşma 11–14 dakika sürer.', 'Her bölüm 0–9 arasında bant puanı alır.', 'Yazmada ikinci görevin ağırlığı iki kattır.'],
        mocks: [{ key: 'ielts-okuma', name: 'Süreli okuma', seconds: 40 * 60, parts: ['reading1', 'reading2'] }, { key: 'ielts-dinleme', name: 'Süreli dinleme', seconds: 20 * 60, parts: ['listening1', 'listening2'] }]
    }
};

let currentUid = null, bound = false;
let data = EMPTY, words = {}, draft = null;
let loaded = false;
let apiKey = '';
let run = null;            // süren ders: { title, start(), stop, since, seen, shown }
let mine = {};             // kitaplardan eklenen kelimeler (english/mine): { kelime: { t, ex } }
let books = {};            // yüklenmiş içerik: a1…c2, yds, toefl, ielts
let timeTicker = null;

function startTimeTicker() {
    if (!timeTicker) timeTicker = setInterval(addTime, 5000);
}
function stopTimeTicker() {
    clearInterval(timeTicker);
    timeTicker = null;
}

const $ = (id) => document.getElementById(id);
const levelOf = (id) => LEVELS.find(l => l.id === id);
const dayKeys = () => formatLocalDateYMD();
const primary = (label, attr) => `<button type="button" class="mzr-btn mzr-primary" ${attr}>${label}</button>`;
const secondary = (label, attr) => `<button type="button" class="mzr-btn mzr-secondary" ${attr}>${label}</button>`;

// ---------- İçerik ----------
async function units(level) {
    books[level] ||= import(`./english/${level}.js`).then(m => {
        const list = parseLevel(m.default, level);
        list.forEach(u => u.words.forEach(w => { w.unit = u.id; }));
        return list;
    }).catch(err => { delete books[level]; throw err; });
    return books[level];
}
async function exam(id) {
    books[id] ||= import(`./english/${id}.js`).then(m => {
        const packs = m.ydsWords ? parsePacks(m.ydsWords, id) : [];
        packs.forEach(p => { p.level = id; p.words.forEach(w => { w.unit = p.id; }); });
        return { sections: parseExam(m.default), packs };
    }).catch(err => { delete books[id]; throw err; });
    return books[id];
}
// Okuyucudan eklenen ve programda olmayan kelimeler "my" ünitesinde durur
const myUnit = () => ({ id: 'my', title: 'Kitaplardan', words: Object.entries(mine).map(([w, x]) => ({ w, t: x.t || '', ex: readMarks(x.ex || w), emoji: '', unit: 'my' })) });
const unitById = async (id) => { if (id === 'my') return myUnit(); const [level, n] = id.split('-'); return level === 'yds' ? (await exam('yds')).packs[n - 1] : (await units(level))[n - 1]; };

// ---------- Kayıt ----------
const ref = (id) => doc(db, 'users', currentUid, 'english', id);
function store(id, fields) {
    // Çevrimdışıyken de yerel kopyaya hemen işlenir, bağlantı gelince gönderilir
    setDoc(ref(id), { ...fields, updatedAt: serverTimestamp() }, { merge: true }).catch(err => {
        console.error('İngilizce kaydı yazılamadı:', err);
        alert('İlerlemen kaydedilemedi. İnternet bağlantını kontrol et.');
    });
}
const saveStep = (unit, step, percent) => store('progress', { steps: { [unit]: { [step]: Math.max(percent, data.steps[unit]?.[step] || 0) } } });
function saveExam(key, percent, extra = {}) {
    const old = data.exams[key] || {};
    store('progress', { exams: { [key]: { best: Math.max(old.best || 0, percent), last: percent, count: (old.count || 0) + 1, dateStr: dayKeys(), log: [...(old.log || []), percent].slice(-10), ...extra } } });
}

/** Kelimeleri işler: change(kayıt | undefined, kelime) yeni kaydı ya da değişmeyecekse null döndürür. */
function saveWords(list, change) {
    const touched = {};
    for (const w of list) {
        const map = touched[w.unit] ||= unpack(words[w.unit]);
        const next = change(map.get(w.w), w);
        if (next) map.set(w.w, next);
    }
    const fields = Object.fromEntries(Object.entries(touched).map(([unit, map]) => [unit, pack(map)]).filter(([unit, s]) => s && s !== words[unit]));
    if (Object.keys(fields).length) store('words', { units: fields });
}

function listen() {
    const ready = { progress: false, words: false };
    const got = (what) => { ready[what] = true; if (ready.progress && ready.words) { loaded = true; render(); } };
    const failed = (err) => {
        console.error('İngilizce ilerlemesi okunamadı:', err);
        if (!loaded) $('english-home').innerHTML = '<p class="mzr-text">İlerlemen okunamadı. İnternet bağlantını kontrol edip ekranı yeniden aç.</p>';
    };
    registerFirestoreListener('english-progress', onSnapshot(ref('progress'), (s) => {
        const d = s.data() || {};
        data = { level: levelOf(d.level) ? d.level : null, goal: d.goal || 20, steps: d.steps || {}, days: d.days || {}, exams: d.exams || {} };
        got('progress');
    }, failed));
    registerFirestoreListener('english-words', onSnapshot(ref('words'), (s) => { words = s.data()?.units || {}; got('words'); }, failed));
    registerFirestoreListener('english-mine', onSnapshot(ref('mine'), (s) => { mine = s.data()?.words || {}; if (loaded) render(); }, () => {}));
    registerFirestoreListener('english-draft', onSnapshot(ref('draft'), (s) => { const d = s.data(); draft = d?.key && d.until > Date.now() ? d : null; if (loaded) render(); }, () => {}));
    registerFirestoreListener('english-key', onSnapshot(doc(db, 'users', currentUid, 'settings', 'aiAssistant'), (s) => { apiKey = (s.data()?.geminiApiKey || '').trim(); }, () => {}));
}

// ---------- Sayfalar ----------
// Alt sayfa adresi history.state.en içindedir: "level:a1", "unit:a1-3", "exam:yds", "words"
const page = () => history.state?.view === 'view-english' ? history.state.en || '' : '';
function go(en) {
    history.pushState({ view: 'view-english', en }, '', '?view=view-english');
    render(true);
}
let drawing = 0;
async function render(fresh = false) {
    if ($('view-english').classList.contains('hidden')) return;
    const home = $('english-home'), mine = ++drawing;
    const [kind, id] = page().split(':');
    $('english-back').classList.toggle('hidden', !kind);
    $('english-settings').classList.toggle('hidden', Boolean(kind));
    $('english-tabs').classList.toggle('hidden', Boolean(kind));
    if (!kind) $('english-title').textContent = 'Öğrenme';
    if (!loaded) { home.innerHTML = '<div class="rd-wait"><div class="mzr-spinner"></div></div>'; return; }
    let html;
    try {
        html = await ({ level: levelPage, unit: unitPage, exam: examPage, words: wordsPage }[kind] || homePage)(id);
    } catch (err) {
        console.error('İngilizce içeriği yüklenemedi:', err);
        html = { title: 'İngilizce', body: `<p class="mzr-text">${navigator.onLine ? 'Bu bölüm yüklenemedi. İnternet bağlantını kontrol edip yeniden dene.' : 'Bu bölüm henüz cihaza inmedi. İnternet bağlantısı gelince açabilirsin.'}</p>` };
    }
    if (mine !== drawing) return;
    if (kind) $('english-title').textContent = html.title;
    home.innerHTML = html.body;
    html.ready?.(home);
    if (fresh) { $('app-container').scrollTop = 0; window.scrollTo(0, 0); }
}

const row = ({ attr, glyph, title, sub, end = icon('chevron_right'), off = false }) => `<button type="button" class="mzr-row mzr-row-btn en-row" ${attr} ${off ? 'disabled' : ''}>
    ${glyph}<span class="mzr-row-label">${title}${sub ? `<small>${sub}</small>` : ''}</span>${end}</button>`;
const glyph = (name, tone = 'text-blue') => `<span class="mzr-icon ${tone}">${icon(name)}</span>`;
const meter = (percent) => `<span class="en-meter" aria-hidden="true"><i style="scale:${Math.min(1, percent / 100)} 1"></i></span>`;
const doneMark = '<span class="en-ok" role="img" aria-label="Tamamlandı"><span class="material-symbols-rounded" aria-hidden="true">check_circle</span></span>';

function resumeCard() {
    if (run) return `<section class="mzr-card rd-next"><div class="rd-next-top">${glyph('history')}<div><small>Yarım kaldı</small><h2>${esc(run.title)}</h2></div></div>${primary('Kaldığın yerden devam et', 'data-resume')}</section>`;
    if (!draft) return '';
    const mock = Object.values(EXAMS).flatMap(e => e.mocks).find(m => m.key === draft.key);
    return mock ? `<section class="mzr-card rd-next"><div class="rd-next-top">${glyph('timer')}<div><small>Süresi işliyor, ${Math.max(1, Math.round((draft.until - Date.now()) / 60000))} dakika kaldı</small><h2>${EXAMS[draft.key.split('-')[0]].name.split(' ')[0]}, ${mock.name.toLocaleLowerCase('tr')}</h2></div></div>${primary('Sınava dön', 'data-draft')}</section>` : '';
}

function stepTitle(next) {
    if (!next) return ['Program tamamlandı', 'C2 bitti'];
    const name = next.level.toUpperCase();
    return next.final ? [`${name} düzeyi`, FINAL.name] : [`${name}, ${next.unit.split('-')[1]}. ünite`, next.step.name];
}

function homePage() {
    const examRows = Object.entries(EXAMS).map(([id, e]) => row({ attr: `data-go="exam:${id}"`, glyph: `<span class="mzr-icon text-blue en-badge">${e.name.split(' ')[0]}</span>`, title: e.name, sub: e.sub })).join('');
    const levels = LEVELS.map(l => {
        const n = levelUnits(l.id).filter(u => unitDone(data.steps, u)).length, done = levelDone(data.steps, l.id);
        return row({ attr: `data-go="level:${l.id}"`, glyph: `<span class="mzr-icon text-blue en-badge">${l.id.toUpperCase()}</span>`, title: l.name + (l.id === data.level ? ' <em>senin düzeyin</em>' : ''), sub: done ? 'Tamamlandı' : n ? `${n} / ${UNITS} ünite` : l.can, end: done ? doneMark : icon('chevron_right') });
    }).join('');
    const lists = `<h2 class="rd-h">Düzeyler</h2><div class="mzr-group">${levels}</div><h2 class="rd-h">Sınavlar</h2><div class="mzr-group">${examRows}</div>`;
    if (!data.level) return {
        title: 'İngilizce', body: `${resumeCard()}<section class="mzr-card rd-next">
            <div class="rd-next-top">${glyph('school')}<div><h2>Düzeyini bulalım</h2></div></div>
            <p class="mzr-text">A1'den C2'ye 72 ünite var. Kısa bir testle nereden başlayacağını seçelim. Sorular gittikçe zorlaşır, bilmediğin yerde biter.</p>
            ${primary('Düzey testine başla', 'data-placement')}${secondary('Sıfırdan başla', 'data-level="a1"')}
        </section>${lists}`
    };

    const today = dayKeys(), minutes = Math.round(data.days[today] || 0), due = dueWords(words, dayNumber()).length;
    const next = nextStep(data.steps, data.level), [where, name] = stepTitle(next);
    const { known, learning } = wordStats(words);
    const total = Math.round(Object.values(data.days).reduce((a, b) => a + b, 0));
    const reviewFirst = due >= 5;
    const tile = (label, value, unit) => `<div class="rd-tile"><small>${label}</small><strong>${value}</strong><span>${unit}</span></div>`;
    return {
        title: 'İngilizce', body: `${resumeCard()}
        <section class="mzr-card rd-next">
            <div class="en-goal"><strong>Bugün</strong><span>${minutes} / ${data.goal} dakika</span></div>
            <div class="en-bar is-thick" role="img" aria-label="Günlük hedefin yüzde ${Math.min(100, Math.round(minutes / data.goal * 100))} doldu"><i style="scale:${Math.min(1, minutes / data.goal)} 1"></i></div>
            <div class="en-plan">
                ${row({ attr: 'data-review', glyph: glyph('repeat'), title: 'Kelime tekrarı', sub: due ? `${due} kelimenin vakti geldi` : learning ? 'Bugünlük tekrar yok' : 'İlk derslerden sonra başlar', off: !due, end: due ? icon('chevron_right') : learning ? doneMark : '' })}
                ${next ? row({ attr: 'data-next', glyph: glyph((next.step || FINAL).icon), title: name, sub: `${where}, ${(next.step || FINAL).minutes} dakika` }) : ''}
            </div>
            ${reviewFirst ? primary('Tekrarla başla', 'data-review') : next ? primary(minutes >= data.goal ? 'Bir ders daha' : 'Derse başla', 'data-next') : ''}
        </section>
        <section class="mzr-card rd-progress en-stats"><div class="rd-tiles">
            ${tile('Seri', streak(data.days), 'gün')}${tile('Kalıcı kelime', known, `${learning} kelimeden`)}${tile('Toplam', total < 60 ? total : (total / 60).toLocaleString('tr', { maximumFractionDigits: 1 }), total < 60 ? 'dakika' : 'saat')}
        </div>${learning ? secondary('Kelimelerim', 'data-go="words"') : ''}</section>
        ${canSpeak() ? '' : '<p class="mzr-note en-after">Bu cihazda İngilizce ses yok, kelimeler okunmuyor. Windows\'ta Ayarlar > Zaman ve dil > Konuşma bölümünden İngilizce ses ekleyebilirsin.</p>'}
        ${lists}`
    };
}

async function levelPage(id) {
    const level = levelOf(id), list = await units(id);
    const final = data.steps[`${id}-final`]?.ts;
    return {
        title: `${id.toUpperCase()} ${level.name}`,
        body: `${resumeCard()}<p class="mzr-text en-lead">${level.can} Her ünitede 30 kelime, bir gramer konusu, okuma, dinleme ve yazma var.</p>
        <div class="mzr-group">${list.map(u => {
            const s = data.steps[u.id] || {}, n = STEPS.filter(x => x.id in s).length, done = unitDone(data.steps, u.id);
            return row({ attr: `data-go="unit:${u.id}"`, glyph: `<span class="mzr-icon text-blue en-badge">${u.n}</span>`, title: esc(u.title), sub: esc(u.grammar[0].title), end: done ? doneMark : n ? meter(n / STEPS.length * 100) : icon('chevron_right') });
        }).join('')}</div>
        <h2 class="rd-h">Düzeyi bitir</h2>
        <div class="mzr-group">${row({ attr: `data-final="${id}"`, glyph: glyph(FINAL.icon), title: FINAL.name, sub: `Bütün ünitelerden 40 soru, geçmek için %${PASS}${final ? `. En iyi sonucun %${final}` : ''}`, end: final >= PASS ? doneMark : icon('chevron_right') })}</div>
        ${id === data.level ? '' : `<div class="en-stack en-after">${secondary('Programımı bu düzeyden sürdür', `data-level="${id}"`)}</div>`}`
    };
}

async function unitPage(id) {
    const u = await unitById(id), done = data.steps[id] || {};
    const at = STEPS.find(s => !(s.id in done));
    const sub = {
        w1: () => u.words.slice(0, 3).map(w => w.w).join(', ') + '…', w2: () => u.words.slice(15, 18).map(w => w.w).join(', ') + '…', gr: () => u.grammar.map(g => g.title).join(', '),
        pz: () => u.idioms.length ? 'Deyimler ve çengel bulmaca' : 'Resimler ve çengel bulmaca', sp: () => 'Eksik harf ve eksik kelime', rd: () => u.read.title, ls: () => 'Duyduğunu anla ve yaz',
        wr: () => `En az ${wordGoal(u.write.prompt, u.level)} kelime`, ts: () => `20 soru, geçmek için %${PASS}`
    };
    return {
        title: u.title,
        body: `${resumeCard()}<p class="mzr-text en-lead">${u.level.toUpperCase()}, ${u.n}. ünite. ${unitDone(data.steps, id) ? 'Bu üniteyi geçtin, istediğin adımı tekrarlayabilirsin.' : 'Adımları sırayla yapman en iyisi. Konuları zaten biliyorsan doğrudan teste girebilirsin.'}</p>
        <div class="mzr-group">${STEPS.map(s => row({
            attr: `data-step="${s.id}"${s === at ? ' data-now' : ''}`, glyph: glyph(s.icon), title: s.name, sub: esc(sub[s.id]()),
            end: s.id === 'ts' && s.id in done && done.ts < PASS ? `<span class="mzr-row-value">%${done.ts}</span>` : s.id in done ? doneMark : `<span class="mzr-row-value en-min">${s.minutes} dk</span>`
        })).join('')}</div>
        ${at ? `<div class="en-stack en-after">${primary(at.id === 'w1' ? 'Üniteye başla' : 'Devam et', `data-step="${at.id}"`)}</div>` : ''}`
    };
}

const PARTS = { write: 'edit_note', speak: 'mic', repeat: 'mic', audio: 'headphones', text: 'menu_book', letters: 'spellcheck', plain: 'quiz' };
async function examPage(id) {
    const info = EXAMS[id], { sections, packs } = await exam(id);
    const best = (key) => data.exams[key] ? `, en iyi %${data.exams[key].best}` : '';
    const partRow = (s) => {
        const kind = s.groups[0].kind;
        const mark = (key) => data.exams[key] ? doneMark : icon('chevron_right');
        if (kind === 'write') return s.groups.map((g, i) => row({ attr: `data-write="${id}:${s.key}:${i}"`, glyph: glyph(PARTS.write), title: `${s.title.replace(/ \(.*\)/, '')}, ${i + 1}. konu`, sub: `${g.minutes} dakika, en az ${g.words} kelime`, end: mark(`${id}-${s.key}-${i}`) })).join('');
        return row({ attr: `data-section="${id}:${s.key}"`, glyph: glyph(PARTS[kind]), title: s.title.replace(/ \(.*\)/, ''), sub: ['speak', 'repeat'].includes(kind) ? `${s.count} görev` : `${s.count} soru${best(`${id}-${s.key}`)}`, end: mark(`${id}-${s.key}`) });
    };
    const mockRow = (m) => {
        const r = data.exams[m.key], n = sections.filter(s => !m.parts || m.parts.includes(s.key)).reduce((a, s) => a + s.count, 0);
        return row({ attr: `data-mock="${m.key}"`, glyph: glyph('timer'), title: m.name, sub: `${n} soru, ${m.seconds / 60} dakika${r ? `. Son sonuçlar: ${(r.log || []).slice(-4).map(x => `%${x}`).join(', ')}` : ''}` });
    };
    return {
        title: info.name,
        body: `${resumeCard()}<section class="mzr-card en-facts"><ul class="rd-steps">${info.facts.map(f => `<li>${f}</li>`).join('')}</ul><p class="mzr-note">Önerilen düzey ${info.level}. Sorular bu uygulama için yazıldı, çıkmış soru değildir.</p></section>
        <h2 class="rd-h">Deneme</h2><div class="mzr-group">${info.mocks.map(mockRow).join('')}</div>
        <h2 class="rd-h">Türüne göre çalış</h2><div class="mzr-group">${sections.map(partRow).join('')}</div>
        ${packs.length ? `<h2 class="rd-h">Sınav kelimeleri</h2><div class="mzr-group">${packs.flatMap(p => [0, 1].map(h => {
            const key = h ? 'w2' : 'w1', done = key in (data.steps[p.id] || {});
            return row({ attr: `data-pack="${p.id}:${key}"`, glyph: glyph('style'), title: `${esc(p.title)} ${h + 1}`, sub: p.words.slice(h * 15, h * 15 + 3).map(w => w.w).join(', ') + '…', end: done ? doneMark : icon('chevron_right') });
        })).join('')}</div>` : ''}`
    };
}

async function wordsPage() {
    const ids = Object.keys(words), today = dayNumber();
    const list = (await Promise.all(ids.map(async id => { const map = unpack(words[id]); return (await unitById(id))?.words.filter(w => map.has(w.w)).map(w => ({ w, r: map.get(w.w) })) || []; }))).flat();
    list.sort((a, b) => a.r.box - b.r.box || a.w.w.localeCompare(b.w.w));
    const when = (r) => r.due <= today ? 'tekrar vakti' : r.due - today === 1 ? 'yarın' : `${r.due - today} gün sonra`;
    const steps = INTERVALS.length - 1;
    const draw = (q) => {
        const hits = list.filter(({ w }) => !q || foldText(`${w.w} ${w.t}`).includes(foldText(q)));
        return `<div class="mzr-group">${hits.slice(0, 80).map(({ w, r }) => row({ attr: `data-word="${esc(w.unit)}:${esc(w.w)}"`, glyph: '', title: esc(w.w), sub: `${esc(w.t)}, ${when(r)}`, end: `<span class="en-boxes" role="img" aria-label="${steps} basamaktan ${r.box}. basamakta">${Array.from({ length: steps }, (_, i) => `<i class="${i < r.box ? 'is-on' : ''}"></i>`).join('')}</span>` })).join('') || '<p class="mzr-note">Bu aramaya uyan kelime yok.</p>'}</div>
            ${hits.length > 80 ? `<p class="mzr-note en-after">${hits.length} kelimeden 80'i gösteriliyor, aramayla daraltabilirsin.</p>` : ''}`;
    };
    return {
        title: 'Kelimelerim',
        body: `<p class="mzr-text en-lead">Zor hatırladıkların üstte. Bir kelime altı basamağı geçtikçe daha seyrek sorulur.</p><input type="search" class="mzr-input" id="english-search" placeholder="İngilizce ya da Türkçe ara" aria-label="Kelime ara" autocomplete="off"><div id="english-words">${draw('')}</div>`,
        ready: (root) => {
            let searchTimer = null;
            root.querySelector('#english-search').oninput = (e) => {
                const q = e.target.value.trim();
                clearTimeout(searchTimer);
                searchTimer = setTimeout(() => { root.querySelector('#english-words').innerHTML = draw(q); }, 130);
            };
        }
    };
}

function wordCard(w, extra = '') {
    $('english-word-modal-title').textContent = w.w;
    $('english-word-modal-body').innerHTML = `<p class="mzr-text en-meaning">${esc(w.t)} ${w.emoji || ''}</p><p class="en-text" lang="en">${esc(w.ex.text)}</p><div class="en-says">${speakButton('Kelime')}${speakButton('Cümle', 'data-example')}</div>${extra}`;
    $('english-word-modal-body').querySelector('[data-say]').onclick = () => say(w.w);
    $('english-word-modal-body').querySelector('[data-example]').onclick = () => say(w.ex.text);
    openSheet('english-word-modal');
}

// ---------- Ders akışı ----------
// Dersten çıkınca ders bellekte bekler; başka ders başlatılırsa sorulur
async function begin(title, start) {
    if (run && !await showConfirm(`"${run.title}" yarım kaldı. Yeni derse geçersen oradaki cevapların silinir.`, { title: 'Yeni derse geçilsin mi?', ok: 'Geç', danger: false })) return false;
    run?.stop?.();
    run = { title, start, stop: null, seconds: 0, touched: Date.now() };
    history.pushState({ view: 'view-english-play' }, '', '?view=view-english-play');
    window.showView('view-english-play');
    return true;
}
function leave() {
    if (history.state?.view === 'view-english-play') history.back();
    else window.showView('view-english');
}
// Biten dersin yerine sıradakini koyar, geçmişe yeni kayıt eklemez
function chain(title, start) {
    run = { title, start, stop: null, seconds: 0, touched: Date.now() };
    openRun();
}
function openRun() {
    $('english-play-title').textContent = run.title;
    $('english-bar').style.scale = '0 1';
    const mine = run;
    run.shown = true;
    $('english-stage').innerHTML = '<div class="rd-wait"><div class="mzr-spinner"></div></div>';
    (async () => run.start(mine))().catch(err => {
        console.error('Ders açılamadı:', err);
        if (run === mine) { run = null; $('english-stage').innerHTML = `<p class="mzr-text">${navigator.onLine ? 'Ders yüklenemedi. İnternet bağlantını kontrol edip yeniden dene.' : 'Bu bölüm henüz cihaza inmedi. İnternet bağlantısı gelince açabilirsin.'}</p>`; }
    });
}

// Süre, ekran açık ve kullanıcı son 90 saniyede bir şey yaptıysa işler
function addTime() {
    if (!run || document.hidden || $('view-english-play').classList.contains('hidden')) return;
    if (Date.now() - run.touched < 90000) run.seconds += 5;
    if (run.seconds >= 60) bankTime(run);
}
function bankTime(r) {
    if (r.seconds < 20) return;
    const minutes = Math.round(r.seconds / 6) / 10;
    r.seconds = 0;
    store('progress', { days: { [dayKeys()]: increment(minutes) } });
}

const kit = () => ({ root: $('english-stage'), bar: $('english-bar') });

/** Sonuç ekranı. next: { label, go } sıradaki derse geçer. */
function result({ value, unit, lines, review = [], next, retry }) {
    const mine = run;
    stopTimeTicker();
    bankTime(mine);
    run = null;
    hush();
    $('english-bar').style.scale = '1 1';
    const root = $('english-stage');
    root.innerHTML = `<div class="rd-result"><strong>${value}</strong><span>${unit}</span></div>${lines.map(l => `<p class="mzr-text">${l}</p>`).join('')}
        ${reviewHtml(review)}
        <div class="en-foot">${next ? primary(next.label, 'data-go-next') : ''}${retry ? secondary('Yeniden dene', 'data-retry') : ''}${next || retry ? '<button type="button" class="mzr-link" data-close>Bugünlük yeter</button>' : primary('Tamam', 'data-close')}</div>`;
    root.querySelector('[data-close]').onclick = leave;
    root.querySelector('[data-go-next]')?.addEventListener('click', next?.go);
    root.querySelector('[data-retry]')?.addEventListener('click', () => chain(mine.title, mine.start));
    $('app-container').scrollTop = 0;
}

async function startStep(unitId, stepId, chained = false) {
    const unit = await unitById(unitId), step = STEPS.find(s => s.id === stepId);
    return (chained ? chain : begin)(step.name, (r) => STARTERS[stepId](r, unit));
}

function finishStep(unit, stepId, percent, review, line) {
    saveStep(unit.id, stepId, percent);
    const steps = { ...data.steps, [unit.id]: { ...data.steps[unit.id], [stepId]: Math.max(percent, data.steps[unit.id]?.[stepId] || 0) } };
    const isPack = unit.level === 'yds';
    const after = isPack ? null : STEPS.find(s => !(s.id in steps[unit.id])) || null;
    result({ value: `%${percent}`, unit: 'ilk denemede doğru', lines: [line], review, next: after && { label: `Sıradaki: ${after.name}`, go: () => startStep(unit.id, after.id, true) } });
}

const STARTERS = {
    w1: (r, unit) => learnWords(r, unit, 0),
    w2: (r, unit) => learnWords(r, unit, 1),
    gr(r, unit) {
        const html = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b lang="en">$1</b>');
        const { root } = kit();
        root.innerHTML = `${unit.grammar.map(g => {
            let list = false;
            const body = g.lines.map(l => {
                const item = l.startsWith('- ');
                const out = `${item && !list ? '<ul>' : !item && list ? '</ul>' : ''}${item ? `<li>${html(l.slice(2))}</li>` : `<p>${html(l)}</p>`}`;
                list = item;
                return out;
            }).join('') + (list ? '</ul>' : '');
            return `<article class="en-grammar"><h2 class="rd-lead">${esc(g.title)}</h2>${body}</article>`;
        }).join('')}<div class="en-foot">${primary('Alıştırmalara geç', 'data-go-on')}</div>`;
        root.querySelector('[data-go-on]').onclick = () => {
            r.stop = play({ ...kit(), questions: grammarLesson(unit), onDone: ({ percent, review }) => finishStep(unit, 'gr', percent, review, percent >= PASS ? 'Konu oturmuş görünüyor. Testte yeniden karşına çıkacak.' : 'Yanlışlarına bak, sonra konu anlatımını bir kez daha oku.') });
        };
    },
    pz(r, unit) {
        r.stop = play({ ...kit(), questions: pictureLesson(unit), onDone: (pictures) => {
            r.stop = playCrossword({ ...kit(), unit, onDone: (cross) => { r.stop?.(); finishStep(unit, 'pz', Math.round((pictures.percent + cross.percent) / 2), pictures.review, `Bulmacanın %${cross.percent} kadarını harf ipucu almadan çözdün.`); } });
        } });
    },
    sp(r, unit) { r.stop = play({ ...kit(), questions: spellingLesson(unit), onDone: ({ percent, review }) => finishStep(unit, 'sp', percent, review, 'Yazımını zorlandığın kelimeler tekrarda yeniden sorulacak.') }); },
    async rd(r, unit) {
        const { root } = kit(), read = unit.read;
        root.innerHTML = `<h2 class="rd-lead" lang="en">${esc(read.title)}</h2><p class="mzr-note">Anlamadığın kelimeye dokun, Türkçesi çıksın.</p><div class="en-says">${speakButton('Metni dinle')}</div>
            <article class="en-text en-tap" lang="en">${read.paras.map(p => `<p>${esc(p).replace(/&#0?39;/g, "'").replace(/(&[a-z#0-9]+;)|(\p{L}+(?:[’'][a-z]+)?)/gu, (m, entity) => entity ? m : `<span data-w>${m}</span>`)}</p>`).join('')}</article>
            <div class="en-foot">${primary('Sorulara geç', 'data-go-on')}</div>`;
        root.querySelector('[data-say]').onclick = () => say(read.paras.join('\n'));
        root.querySelector('.en-tap').onclick = async (e) => {
            const el = e.target.closest('[data-w]');
            if (!el) return;
            const token = el.textContent.replace(/’/g, "'");
            // Sözlük bütün düzeylerin kelimelerinden kurulur; ilk dokunuşta bir kez iner
            books.dictionary ||= Promise.all([import('./english/sozluk.js'), ...LEVELS.map(l => units(l.id))]).then(([small, ...all]) => buildDictionary(all.flat(), small.default)).catch(err => { delete books.dictionary; throw err; });
            const found = lookup(await books.dictionary.catch(() => new Map()), token);
            const link = `<a class="mzr-link en-dict" target="_blank" rel="noopener noreferrer" href="https://dictionary.cambridge.org/dictionary/english-turkish/${encodeURIComponent((found?.w || token).toLowerCase())}">Cambridge sözlüğünde aç</a>`;
            if (found?.ex) { wordCard(found, link); return; }
            $('english-word-modal-title').textContent = token;
            $('english-word-modal-body').innerHTML = `<p class="mzr-text ${found ? 'en-meaning' : ''}">${found ? esc(found.t) : /^[A-Z]/.test(token) ? 'Bu bir özel ad olabilir, program sözlüğünde yok.' : 'Bu kelime program sözlüğünde yok.'}</p><div class="en-says">${speakButton('Dinle')}</div>${link}`;
            $('english-word-modal-body').querySelector('[data-say]').onclick = () => say(token);
            openSheet('english-word-modal');
        };
        root.querySelector('[data-go-on]').onclick = () => {
            const group = { kind: 'text', title: read.title, text: read.paras };
            r.stop = play({ ...kit(), mode: 'test', questions: read.q.map(q => ({ ...q, group })), onDone: ({ percent, review }) => finishStep(unit, 'rd', percent, review, percent >= 75 ? 'Metni iyi anladın.' : 'Metni bir kez daha okuyup yanlış yaptığın soruların cevabını bul.') });
        };
    },
    ls(r, unit) {
        if (!canSpeak()) { kit().root.innerHTML = `<p class="mzr-text">Bu cihazda İngilizce ses olmadığı için dinleme adımı yapılamıyor. Bu adımı telefonundan yapabilirsin.</p>${primary('Bu adımı geç', 'data-pass')}`; kit().root.querySelector('[data-pass]').onclick = () => finishStep(unit, 'ls', 0, [], 'Dinleme adımı atlandı.'); return; }
        r.stop = play({ ...kit(), questions: listeningLesson(unit), onDone: ({ percent, review }) => finishStep(unit, 'ls', percent, review, 'Yazdırmada bir iki küçük kayma sorun değil. Önemli olan cümleyi yakalamak.') });
    },
    async wr(r, unit) {
        const id = `write-${unit.id}`, saved = await getDoc(ref(id)).then(s => s.data() || {}).catch(() => ({}));
        if (run !== r) return;
        r.stop = writeTask({ root: kit().root, task: { ...unit.write, min: wordGoal(unit.write.prompt, unit.level), level: unit.level.toUpperCase() }, saved, apiKey, onSave: (f) => store(id, f), onDone: (percent) => {
            r.stop?.();
            saveStep(unit.id, 'wr', percent);
            result({ value: 'Yazın kaydedildi', unit: '', lines: ['Aynı adımı açtığında yazın seni bekler, istediğin zaman geliştirebilirsin.'], next: { label: 'Sıradaki: Ünite testi', go: () => startStep(unit.id, 'ts', true) } });
        } });
    },
    ts(r, unit) {
        r.stop = play({ ...kit(), mode: 'test', questions: testFrom([unit], 20), onDone: async ({ percent, right, total, review }) => {
            const ok = percent >= PASS, first = !unitDone(data.steps, unit.id);
            saveStep(unit.id, 'ts', percent);
            if (ok) saveWords(unit.words, (rec) => rec ? null : { box: 3, due: dayNumber() + 5 + Math.floor(Math.random() * 14) });
            const steps = { ...data.steps, [unit.id]: { ...data.steps[unit.id], ts: Math.max(percent, data.steps[unit.id]?.ts || 0) } };
            const next = ok && nextStep(steps, unit.level);
            result({
                value: `%${percent}`, unit: `${total} sorudan ${right} doğru`, review, retry: !ok,
                lines: [ok ? `${unit.n}. üniteyi geçtin.${first ? ' Kelimeleri unutmaman için ara ara yeniden soracağım.' : ''}` : `Geçmek için %${PASS} gerekiyor. Yanlışlarına bak, ilgili adımı tekrarla ve yeniden dene.`],
                next: next && { label: next.final ? `Sıradaki: ${FINAL.name}` : `Sıradaki: ${(await unitById(next.unit)).title}`, go: () => startNext(next, true) }
            });
        } });
    }
};

function learnWords(r, unit, half) {
    const list = unit.words.slice(half * 15, half * 15 + 15), missed = new Set();
    r.stop = play({
        ...kit(), questions: wordLesson(unit, half),
        onAnswer: (q, ok, fixed) => { if (!q.word) return; if (!ok) missed.add(q.word); else if (fixed) missed.delete(q.word); },
        onDone: ({ percent, review }) => {
            // İlk seferde hatasız bilinen kelime bir basamak ileriden başlar
            saveWords(list, (rec, w) => rec ? null : graded(missed.has(w.w) ? null : { box: 1 }, true, dayNumber()));
            finishStep(unit, half ? 'w2' : 'w1', percent, review, '15 kelime tekrar listene eklendi. Zorlandıklarını yarın, ötekileri üç gün sonra soracağım.');
        }
    });
}

async function startFinal(level, chained = false) {
    const list = await units(level);
    return (chained ? chain : begin)(`${level.toUpperCase()} bitirme testi`, (r) => {
        r.stop = play({ ...kit(), mode: 'test', questions: testFrom(list, 40), onDone: ({ percent, right, total, review }) => {
            const ok = percent >= PASS, at = LEVELS.findIndex(l => l.id === level), up = LEVELS[at + 1];
            saveStep(`${level}-final`, 'ts', percent);
            if (ok && up && LEVELS.findIndex(l => l.id === data.level) <= at) store('progress', { level: up.id });
            result({ value: `%${percent}`, unit: `${total} sorudan ${right} doğru`, review, retry: !ok, lines: [ok ? `${level.toUpperCase()} derslerini tamamladın. Bu bir sınav belgesi değil; dizi, kitap ve konuşmayla pekiştir.${up ? ` Programın ${up.id.toUpperCase()} ile sürüyor.` : ' Programın sonuna geldin.'}` : `Geçmek için %${PASS} gerekiyor. Yanlışların hangi ünitelerdeyse oradan devam et.`] });
        } });
    });
}

const startNext = (next, chained = false) => next.final ? startFinal(next.level, chained) : startStep(next.unit, next.step.id, chained);

async function startReview(chained = false) {
    const due = dueWords(words, dayNumber()).slice(0, REVIEW_SIZE);
    const loadedUnits = new Map(await Promise.all([...new Set(due.map(d => d.unit))].map(async id => [id, await unitById(id).catch(() => null)])));
    const items = due.map(d => ({ ...d, word: loadedUnits.get(d.unit)?.words.find(w => w.w === d.w) })).filter(d => d.word);
    if (!items.length) return;
    // Kendi kelimeleri az olabilir; yanlış şıklar programdan tamamlanır
    const extra = loadedUnits.has('my') ? (await units(data.level || 'a2')).flatMap(u => u.words) : [];
    const poolOf = (d) => d.unit === 'my' ? [...loadedUnits.get('my').words, ...extra] : loadedUnits.get(d.unit).words;
    return (chained ? chain : begin)('Kelime tekrarı', (r) => {
        const graded1 = (q, ok) => saveWords([{ unit: q.unit, w: q.word }], (rec) => graded(q.before ||= rec, ok, dayNumber()));
        r.stop = play({
            ...kit(), questions: shuffle(items).map(d => reviewQuestion(d.word, poolOf(d), d.box)),
            // Her cevap anında işlenir: tekrar yarıda kalsa da sorulanlar kaybolmaz
            onAnswer: graded1,
            onDone: ({ percent, right, total, review }) => {
                const left = dueWords(words, dayNumber()).length;
                const next = !left && data.level && nextStep(data.steps, data.level);
                result({
                    value: `${right}/${total}`, unit: 'hatırladın', review, lines: [percent >= PASS ? 'Bildiklerin daha uzun aradan sonra gelecek.' : 'Unuttukların yarın yeniden sorulacak. Unutup hatırlamak hafızayı güçlendirir.'],
                    next: left ? { label: `Devam et, ${left} kelime kaldı`, go: () => startReview(true) } : next ? { label: `Sıradaki: ${(next.step || FINAL).name}`, go: () => startNext(next, true) } : null
                });
            }
        });
    });
}

// Düzey testi: bir düzeyi geçen sonrakinin sorularını görür, geçemediği ilk düzeyden başlar. Kural english-core.js placementVerdict'te
function startPlacement() {
    return begin('Düzey testi', (r) => {
        const scores = [];
        const round = async (n, used = new Set(), before = []) => {
            const list = await units(LEVELS[n].id);
            if (run !== r) return;
            r.stop = play({ ...kit(), mode: 'test', questions: placementRound(list, used), onDone: ({ review }) => {
                const all = [...before, ...review], verdict = placementVerdict(all);
                if (verdict === 'more') { round(n, used, all).catch(failed); return; }
                scores.push([LEVELS[n], Math.round(all.filter(x => x.ok).length / all.length * 100)]);
                if (verdict === 'pass' && n < LEVELS.length - 1) { round(n + 1).catch(failed); return; }
                done(n);
            } });
        };
        const failed = (err) => {
            console.error('Düzey testi sürdürülemedi:', err);
            if (run === r) result({ value: 'Yarım kaldı', unit: '', lines: ['Sorular yüklenemedi. İnternet bağlantını kontrol edip testi yeniden başlat.'] });
        };
        const done = (n) => {
            const l = LEVELS[n];
            store('progress', { level: l.id });
            result({ value: l.id.toUpperCase(), unit: l.name, lines: [
                `Doğru oranın: ${scores.map(([x, p]) => `${x.id.toUpperCase()} %${p}`).join(', ')}.`,
                `Programın ${l.id.toUpperCase()} düzeyinden başlıyor. ${n ? `${LEVELS[n - 1].id.toUpperCase()} sorularını geçtin, ${l.id.toUpperCase()} içinde henüz eksiklerin var.` : 'Temelden başlamak sonraki dersleri kolaylaştırır.'}`,
                'Bu test kelime ve dil bilgisini ölçer, konuşmayı ölçmez. Kolay ya da zor gelirse ayarlardan düzeyi değiştirebilirsin.'
            ], next: { label: 'İlk derse başla', go: () => startNext(nextStep(data.steps, l.id), true) } });
        };
        const { root } = kit();
        root.innerHTML = `<p class="rd-lead">Gerçek düzeyini bulalım</p>
            <ul class="rd-steps"><li>Her düzeyden ${PLACE_SIZE} soru gelir, sınırda kalırsan bir tur daha sorulur.</li><li>Soruların çoğunu yazarak yanıtlarsın, ilk harf verilir.</li><li>Emin değilsen tahmin etme, "Bilmiyorum" de. Şansla geçilen düzeyin dersleri ağır gelir.</li><li>Sözlük ya da çeviri kullanma.</li></ul>
            <div class="en-foot">${primary('Başla', 'data-go')}</div>`;
        root.querySelector('[data-go]').onclick = () => round(0).catch(failed);
    });
}

// ---------- Sınavlar ----------
async function startPart(id, key) {
    const section = (await exam(id)).sections.find(s => s.key === key), name = `${id}-${key}`;
    begin(section.title.replace(/ \(.*\)/, ''), (r) => {
        const kind = section.groups[0].kind;
        if (kind === 'speak' || kind === 'repeat') {
            r.stop = speakTasks({ ...kit(), apiKey, exam: EXAMS[id].name, tasks: section.groups.map(g => ({ text: g.text.join(' '), seconds: g.seconds || 20, repeat: kind === 'repeat' })), onDone: (percent) => {
                saveExam(name, percent ?? 100);
                result({ value: percent === null ? 'Tamamlandı' : `${percent}`, unit: percent === null ? '' : '/ 100, yapay zekâ puanı', lines: [percent === null ? 'Aynı soruları birkaç gün sonra yeniden yanıtla ve kendini karşılaştır.' : 'Düşük kaldığın cevapları düzeltmelere bakarak yeniden söyle.'] });
            } });
            return;
        }
        r.stop = play({ ...kit(), mode: 'lesson', questions: examQuestions(section), onDone: ({ percent, right, total, review }) => { saveExam(name, percent); result({ value: `%${percent}`, unit: `${total} sorudan ${right} doğru`, review, lines: [percent === 100 ? 'Hepsini ilk seferde bildin. Aynı bölüme birkaç hafta sonra yeniden bakabilirsin.' : 'Yanlışlarının açıklamasını okumak, yeni soru çözmek kadar işe yarar.'] }); } });
    });
}

async function startWriting(id, key, index) {
    const g = (await exam(id)).sections.find(s => s.key === key).groups[index], name = `${id}-${key}-${index}`;
    const shown = id === 'ielts' ? 'IELTS Academic' : EXAMS[id].name;
    begin('Yazma', async (r) => {
        const docId = `write-${name}`, saved = await getDoc(ref(docId)).then(s => s.data() || {}).catch(() => ({}));
        if (run !== r) return;
        r.stop = writeTask({ root: kit().root, task: { prompt: g.text.join('\n'), hints: [], model: g.model, min: g.words, minutes: g.minutes, chart: g.chart, exam: shown }, saved, apiKey, onSave: (f) => store(docId, f), onDone: (percent) => {
            r.stop?.();
            saveExam(name, percent);
            result({ value: 'Yazın kaydedildi', unit: '', lines: ['Bir iki gün sonra dönüp düzeltmelerle yeniden yazmak en hızlı ilerleten çalışmadır.'] });
        } });
    });
}

async function startMock(key, resume = null) {
    const id = key.split('-')[0], mock = EXAMS[id].mocks.find(m => m.key === key), { sections } = await exam(id);
    const questions = sections.filter(s => !mock.parts || mock.parts.includes(s.key)).flatMap(examQuestions);
    if (!resume && draft && !await showConfirm('Süresi işleyen bir sınavın var. Yenisine başlarsan silinir.', { title: 'Yeni sınava başlansın mı?', ok: 'Başla', danger: false })) return;
    begin(`${EXAMS[id].name.split(' ')[0]}, ${mock.name.toLocaleLowerCase('tr')}`, (r) => {
        let timer = null, latest = null;
        const flush = () => { clearTimeout(timer); if (latest) store('draft', { key, until: latest.until, at: latest.at, answers: JSON.stringify(latest.answers) }); latest = null; };
        const stop = playExam({
            ...kit(), questions, seconds: mock.seconds, draft: resume && { until: resume.until, at: resume.at, answers: JSON.parse(resume.answers) },
            onDraft: (d) => { latest = d; clearTimeout(timer); timer = setTimeout(flush, 2000); },
            onDone: ({ right, total, percent, review, seconds }) => {
                clearTimeout(timer);
                latest = null;
                draft = null;
                deleteDoc(ref('draft')).catch(() => {});
                const score = id === 'yds' ? right * 1.25 : percent;
                saveExam(key, Math.round(score), { right, total, seconds });
                const parts = [...new Set(questions.map(q => q.section))].map(s => { const mine = review.filter(x => x.q.section === s); return `${s.replace(/^\w+: /, '')} ${mine.reduce((n, x) => n + (x.hits ?? (x.ok ? 1 : 0)), 0)}/${mine.reduce((n, x) => n + (x.q.parts ? x.q.parts.filter(p => p.b).length : 1), 0)}`; });
                const band = id === 'ielts' ? `Bu, yaklaşık ${ieltsBand(right, total).toLocaleString('tr')} bant demek. Gerçek sınav 40 soru üzerinden hesaplanır.` : '';
                const level = id === 'yds' ? ydsLevel(score) : '';
                result({
                    value: id === 'yds' ? score.toLocaleString('tr') : `%${percent}`, unit: id === 'yds' ? `puan${level ? `, ${level} düzeyi` : ''}` : `${total} sorudan ${right} doğru`, review,
                    lines: [`${id === 'yds' ? `${total} sorudan ${right} doğru, ` : ''}${Math.max(1, Math.round(seconds / 60))} dakika.${band ? ` ${band}` : ''}`, `Bölümlere göre: ${parts.join(', ')}.`]
                });
            }
        });
        r.exam = true;
        r.stop = () => { flush(); stop(); };
        r.pause = flush;
    });
}

// ---------- Asistan ----------
async function whenLoaded() {
    for (let i = 0; i < 80 && !loaded; i++) await new Promise(r => setTimeout(r, 50));
    if (!loaded) throw new Error('İngilizce kaydı okunamadı. İnternet bağlantısını kontrol et.');
}
/** Asistanın açtığı ders. what: ders | tekrar | duzey_testi | yds | toefl | ielts. Açılan şeyin adını döndürür. */
export async function startFromAssistant(what) {
    await whenLoaded();
    const opened = (ok, name) => { if (ok === false) throw new Error('Kullanıcı yarım kalan dersini sürdürmek istedi, yeni ders açılmadı.'); return name; };
    if (EXAMS[what]) { go(`exam:${what}`); return `${EXAMS[what].name} bölümü`; }
    if (what === 'duzey_testi') return opened(await startPlacement(), 'Düzey testi');
    if (what === 'tekrar') {
        if (!dueWords(words, dayNumber()).length) throw new Error('Bugün tekrar vakti gelen kelime yok.');
        return opened(await startReview(), 'Kelime tekrarı');
    }
    if (!data.level) throw new Error('Düzey seçilmemiş. Önce düzey testi yapılmalı.');
    const next = nextStep(data.steps, data.level);
    if (!next) throw new Error('Program tamamlanmış. Tekrar ya da sınav bölümü açılabilir.');
    return opened(await startNext(next), stepTitle(next).join(', '));
}

// ---------- Ayarlar ----------
function openSettings() {
    const chips = (name, list, on) => `<div class="mzr-chips" role="group" aria-label="${name}">${list.map(([v, label]) => `<button type="button" class="mzr-chip ${v === on ? 'is-on' : ''}" aria-pressed="${v === on}" data-set="${name}" data-v="${v}">${label}</button>`).join('')}</div>`;
    const body = $('english-settings-modal-body');
    const draw = () => {
        body.innerHTML = `<div><span class="mzr-label">Günlük hedef</span>${chips('goal', [10, 20, 30, 45, 60].map(n => [n, `${n} dk`]), data.goal)}</div>
            <div><span class="mzr-label">Programın sürdüğü düzey</span>${chips('level', LEVELS.map(l => [l.id, l.id.toUpperCase()]), data.level)}</div>
            <p class="mzr-note">Günde 30 dakikayla bir düzeyin dersleri bir buçuk iki ayda biter. Ders bitirmek o düzeye ulaşmak değildir: Cambridge bir düzeyden ötekine geçmek için yaklaşık 200 saat çalışma öngörüyor, buradaki dersler düzey başına 20-25 saat. Kalanı dizi, kitap ve konuşmayla dolar.</p>
            <p class="mzr-note">Kelimeler ${INTERVALS.slice(1).join(', ')} gün arayla yeniden sorulur. Konuşmak için asistana "İngilizce konuşalım" yaz.</p>
            ${secondary('Düzey testini çöz', 'data-placement')}`;
    };
    draw();
    body.onclick = (e) => {
        const b = e.target.closest('[data-set]');
        if (b) { const v = b.dataset.set === 'goal' ? Number(b.dataset.v) : b.dataset.v; data = { ...data, [b.dataset.set]: v }; store('progress', { [b.dataset.set]: v }); draw(); return; }
        if (e.target.closest('[data-placement]')) { closeSheet('english-settings-modal'); startPlacement(); }
    };
    openSheet('english-settings-modal');
}

// ---------- Ekran olayları ----------
let opening = false;
async function onHomeClick(e) {
    const b = e.target.closest('button');
    if (!b || opening) return;
    const d = b.dataset;
    const act = 'go' in d ? () => go(d.go) : 'resume' in d ? () => { history.pushState({ view: 'view-english-play' }, '', '?view=view-english-play'); window.showView('view-english-play'); }
        : 'draft' in d ? () => startMock(draft.key, draft) : 'review' in d ? () => startReview() : 'next' in d ? () => startNext(nextStep(data.steps, data.level)) : 'placement' in d ? startPlacement
        : 'level' in d ? () => { store('progress', { level: d.level }); if (page()) history.back(); } : 'final' in d ? () => startFinal(d.final) : 'step' in d ? () => startStep(page().split(':')[1], d.step)
        : 'section' in d ? () => startPart(...d.section.split(':')) : 'write' in d ? () => startWriting(...d.write.split(':')) : 'mock' in d ? () => startMock(d.mock) : 'pack' in d ? () => startStep(...d.pack.split(':'))
        : 'word' in d ? async () => { const [unit, w] = d.word.split(':'); wordCard((await unitById(unit)).words.find(x => x.w === w)); } : null;
    if (!act) return;
    opening = true;
    try { await act(); }
    catch (err) { console.error('İngilizce dersi açılamadı:', err); alert('Bu bölüm yüklenemedi. İnternet bağlantını kontrol edip yeniden dene.'); }
    finally { opening = false; }
}

function pauseRun() {
    hush();
    if (!run) return;
    run.pause?.();
    bankTime(run);
}

function onViewChanged(e) {
    const view = e.detail?.viewId, playing = view === 'view-english-play';
    document.body.classList.toggle('en-playing', playing);
    if (playing) {
        if (!run) { history.replaceState({ view: 'view-english' }, '', '?view=view-english'); window.showView('view-english'); return; }
        run.touched = Date.now();
        startTimeTicker();
        if (!run.shown) openRun();
        return;
    }
    stopTimeTicker();
    pauseRun();
    if (view === 'view-english') { render(true); if (currentUid) listen(); }
    else ['english-progress', 'english-words', 'english-mine', 'english-draft', 'english-key'].forEach(unregisterFirestoreListener);
}

export function initEnglish(uid) {
    currentUid = uid;
    if (bound) return;
    bound = true;
    document.addEventListener('viewChanged', onViewChanged);
    document.addEventListener('visibilitychange', () => { if (document.hidden) pauseRun(); });
    const touch = () => { if (run) run.touched = Date.now(); };
    ['pointerdown', 'keydown'].forEach(t => $('view-english-play').addEventListener(t, touch, { passive: true }));
    $('app-container').addEventListener('scroll', touch, { passive: true });
    $('english-home').addEventListener('click', onHomeClick);
    $('english-back').addEventListener('click', () => history.back());
    $('english-settings').addEventListener('click', openSettings);
    $('english-exit').addEventListener('click', leave);
    ['english-settings-modal', 'english-word-modal'].forEach(id => $(id).querySelector('.mzr-scrim').addEventListener('click', () => closeSheet(id)));
    swipeTabs($('view-english'), {
        canStep: (dir) => dir === 1 && !page(),
        content: () => $('english-home'),
        onStep: (dir) => {
            if (dir !== 1 || page()) return false;
            slideTab($('english-tabs'), 1, () => {
                history.replaceState({ view: 'view-reading' }, '', '?view=view-reading');
                return window.showView('view-reading');
            });
            return true;
        }
    });
}

export function clearEnglish() {
    stopTimeTicker();
    ['english-progress', 'english-words', 'english-mine', 'english-draft', 'english-key'].forEach(unregisterFirestoreListener);
    run?.stop?.();
    run = null;
    hush();
    data = EMPTY; words = {}; mine = {}; draft = null; apiKey = ''; loaded = false;
    document.body.classList.remove('en-playing');
    currentUid = null;
}
