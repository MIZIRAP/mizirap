// Oyun sesleri ve titreşim. Sesler dosyadan değil, Web Audio ile o anda üretilir: indirme yoktur, internetsiz çalışır.
// Oyunlar yalnızca fx('ad', değer, gecikme) çağırır; ses ve titreşim açık mı, burada bakılır. Tercih cihazda saklanır.

const KEY = 'miz_games_fx';
const LEVELS = { low: 0.28, mid: 0.6, high: 1 };
const DEFAULTS = { sound: true, haptic: true, level: 'mid' };
let prefs = { ...DEFAULTS };
try { prefs = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* bozuk ya da kapalı depo */ }
if (!LEVELS[prefs.level]) prefs.level = 'mid';

export const isIos = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const fxPrefs = () => ({ ...prefs });
export function setFxPrefs(change) {
    prefs = { ...prefs, ...change };
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* yalnızca bu oturumda geçerli olur */ }
    if (master) master.gain.value = LEVELS[prefs.level];
    if (!prefs.sound) hush();
}

// ---------- Ses motoru ----------
let ctx = null, master = null, noiseBuffer = null, active = false, waking = false;
const lastAt = new Map();

function engine() {
    if (ctx) return ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    ctx = new Ctx();
    master = ctx.createGain();
    master.gain.value = LEVELS[prefs.level];
    // Üst üste binen sesler patlamasın
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14; limit.ratio.value = 8; limit.attack.value = 0.003; limit.release.value = 0.16;
    master.connect(limit).connect(ctx.destination);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
}
/** Tarayıcı sesi ancak dokunuştan sonra açar; oyun ekranındaki her dokunuşta çağrılır */
export function wakeSound() {
    if (!active || !prefs.sound) return;
    const c = engine();
    // Açılırken verilen sesler sıraya girer, motor uyanınca çalar
    if (c && c.state !== 'running') { waking = true; c.resume().catch(() => {}).finally(() => { waking = false; }); }
}
/** Oyunlara girince ve çıkınca. Çalan müziği kesmesin diye oturum türü yalnızca oyundayken değişir. */
export function soundActive(on) {
    active = on;
    try { if (navigator.audioSession) navigator.audioSession.type = on ? 'ambient' : 'auto'; } catch { /* desteklemeyen tarayıcı */ }
    if (!on) hush();
}
function hush() { if (ctx?.state === 'running') ctx.suspend().catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); else wakeSound(); });

function shape(node, at, time, gain, attack) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + time);
    node.connect(g).connect(master);
}
/** Tek nota: f frekans, to varsa oraya kayar */
function tone(at, f, time, { to, type = 'sine', g = 0.3, attack = 0.004 } = {}) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + time);
    shape(o, at, time, g, attack);
    o.start(at); o.stop(at + time + 0.02);
}
/** Hışırtı: kart, patlama, rüzgâr */
function noise(at, f, time, { to, q = 1, type = 'bandpass', g = 0.3, attack = 0.003 } = {}) {
    const s = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    s.buffer = noiseBuffer;
    filter.type = type; filter.Q.value = q;
    filter.frequency.setValueAtTime(f, at);
    if (to) filter.frequency.exponentialRampToValueAtTime(to, at + time);
    s.connect(filter);
    shape(filter, at, time, g, attack);
    s.start(at, Math.random() * 0.5, time + 0.05);
}
// Do majör beşli dizi: art arda gelen sesler hep uyumlu çıkar
const SCALE = [0, 2, 4, 7, 9];
const note = (step, base = 523.25) => base * 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);
const run = (at, steps, gap, time, o, base) => steps.forEach((s, i) => tone(at + i * gap, note(s, base), time, o));

// ad: [ses(t, değer), titreşim, en sık kaç ms'de bir]
const TICK = 8, SOFT = 14, FIRM = 28;
const SOUNDS = {
    // Ortak
    tap: [(t) => tone(t, 620, 0.05, { to: 480, type: 'triangle', g: 0.16 }), TICK],
    select: [(t) => tone(t, 880, 0.045, { type: 'triangle', g: 0.1 }), TICK],
    undo: [(t) => tone(t, 560, 0.13, { to: 300, type: 'triangle', g: 0.17 }), SOFT],
    error: [(t) => { tone(t, 196, 0.16, { to: 150, type: 'square', g: 0.08 }); tone(t + 0.1, 156, 0.18, { to: 118, type: 'square', g: 0.08 }); }, [30, 40, 40]],
    no: [(t) => tone(t, 210, 0.1, { to: 165, type: 'triangle', g: 0.18 }), [12, 30, 12]],
    hint: [(t) => run(t, [5, 7, 9], 0.07, 0.3, { g: 0.13 }), SOFT],
    line: [(t) => run(t, [0, 2, 3, 5], 0.055, 0.28, { type: 'triangle', g: 0.17 }), [15, 40, 15]],
    start: [(t) => run(t, [0, 3, 5], 0.08, 0.2, { type: 'triangle', g: 0.16 }), SOFT],
    win: [(t) => { run(t, [0, 2, 3, 5], 0.11, 0.36, { type: 'triangle', g: 0.22 }); [5, 7, 8].forEach(s => tone(t + 0.48, note(s), 0.9, { type: 'triangle', g: 0.13, attack: 0.02 })); }, [25, 60, 25, 60, 60]],
    lose: [(t) => [392, 349.2, 311.1, 233.1].forEach((f, i) => tone(t + i * 0.16, f, i === 3 ? 0.6 : 0.22, { type: 'triangle', g: 0.18 })), [60, 70, 40]],
    coins: [(t, n = 3) => { for (let i = 0; i < Math.min(6, n); i++) { tone(t + i * 0.085, 1318, 0.06, { type: 'square', g: 0.045 }); tone(t + i * 0.085 + 0.045, 1760, 0.14, { type: 'square', g: 0.045 }); } }, null],
    // Sudoku, nonogram
    place: [(t) => { tone(t, 420, 0.07, { to: 330, g: 0.26 }); noise(t, 1800, 0.03, { g: 0.1 }); }, SOFT],
    pencil: [(t) => noise(t, 3400, 0.06, { to: 2600, q: 2, g: 0.3 }), TICK],
    fill: [(t, n = 0) => tone(t, note(Math.min(12, n), 392), 0.09, { type: 'triangle', g: 0.17 }), TICK, 25],
    cross: [(t) => noise(t, 2400, 0.05, { q: 3, g: 0.55 }), TICK, 25],
    // Mayın tarlası
    reveal: [(t, n = 1) => { noise(t, 900, 0.08, { to: 500, g: 0.5 }); if (n > 4) for (let i = 0; i < Math.min(7, n / 4); i++) tone(t + 0.03 + i * 0.035, note(i, 392), 0.08, { type: 'triangle', g: 0.08 }); }, SOFT],
    flag: [(t) => { tone(t, 700, 0.05, { type: 'triangle', g: 0.16 }); tone(t + 0.05, 1050, 0.09, { type: 'triangle', g: 0.16 }); }, 20],
    boom: [(t) => { noise(t, 900, 0.7, { to: 60, type: 'lowpass', g: 0.95 }); tone(t, 130, 0.5, { to: 34, g: 0.6 }); }, [80, 50, 120]],
    // Kartlar
    card: [(t) => { noise(t, 2600, 0.05, { to: 1500, q: 0.8, g: 0.3 }); tone(t + 0.012, 190, 0.05, { to: 130, g: 0.18 }); }, TICK, 30],
    flip: [(t) => noise(t, 1500, 0.08, { to: 3600, q: 1.2, g: 0.26 }), TICK, 30],
    shuffle: [(t) => { for (let i = 0; i < 7; i++) noise(t + i * 0.042, 2200 + (i % 3) * 500, 0.045, { g: 0.2 }); }, SOFT],
    collect: [(t, n = 0) => { noise(t, 2600, 0.04, { g: 0.16 }); tone(t, note(n % 13, 392), 0.16, { type: 'triangle', g: 0.15 }); }, SOFT, 40],
    sweep: [(t, mine) => { noise(t, 900, 0.17, { to: 2600, q: 0.8, g: 0.2 }); if (mine) run(t + 0.04, [2, 5], 0.07, 0.18, { type: 'triangle', g: 0.13 }); }, SOFT],
    match: [(t) => run(t, [3, 5, 7], 0.07, 0.3, { type: 'triangle', g: 0.18 }), [15, 40, 20]],
    // 2048
    slide: [(t) => noise(t, 500, 0.1, { to: 1100, q: 0.9, g: 0.42 }), TICK],
    merge: [(t, v = 4) => { const s = Math.log2(v) - 2; tone(t, note(s, 261.6), 0.17, { type: 'triangle', g: 0.24 }); if (v >= 128) tone(t + 0.05, note(s + 3, 261.6), 0.26, { type: 'triangle', g: 0.14 }); }, SOFT],
    // Kelime
    key: [(t) => { noise(t, 2000, 0.022, { g: 0.2 }); tone(t, 340, 0.03, { g: 0.12 }); }, TICK, 20],
    mark: [(t, m) => tone(t, [233, 440, 659][m], m ? 0.2 : 0.1, { type: 'triangle', g: m ? 0.18 : 0.13 }), TICK],
    // Tüp ve ip
    pick: [(t) => tone(t, 480, 0.08, { to: 760, g: 0.2 }), TICK],
    drop: [(t) => tone(t, 520, 0.08, { to: 340, g: 0.18 }), TICK],
    ball: [(t, n = 0) => { tone(t, 1150 + n * 130, 0.12, { type: 'sine', g: 0.17 }); tone(t, 2650 + n * 260, 0.05, { g: 0.06 }); }, SOFT, 0],
    plug: [(t) => { noise(t, 700, 0.05, { g: 0.32 }); tone(t, 240, 0.09, { to: 130, g: 0.34 }); }, SOFT],
    free: [(t) => { noise(t, 600, 0.28, { to: 3000, q: 1.4, g: 0.2 }); run(t + 0.06, [2, 4, 5, 7], 0.05, 0.2, { type: 'triangle', g: 0.15 }); }, [18, 40, 18]],
    // Otobüs Durağı
    engine: [(t) => { tone(t, 92, 0.18, { to: 148, type: 'triangle', g: 0.22, attack: 0.015 }); noise(t, 420, 0.16, { to: 760, q: 1.2, g: 0.12 }); }, SOFT, 60],
    horn: [(t) => { [0, 0.11].forEach(d => { tone(t + d, 440, 0.08, { type: 'triangle', g: 0.14 }); tone(t + d, 554.4, 0.08, { type: 'triangle', g: 0.11 }); }); }, [14, 30, 14], 90],
    door: [(t) => { noise(t, 1900, 0.11, { to: 900, q: 1.8, g: 0.22 }); tone(t + 0.07, 320, 0.05, { to: 220, type: 'triangle', g: 0.14 }); }, TICK, 60],
    board: [(t, n = 1) => tone(t, note((n - 1) % 10, 523.25), 0.11, { type: 'triangle', g: 0.16 }), TICK, 30],
    // Takım Koşusu
    shot: [(t, gun) => {
        if (gun === 'axe') noise(t, 500, 0.12, { to: 1300, q: 1.2, g: 0.2 });
        else if (gun === 'blade') noise(t, 2200, 0.12, { to: 5200, q: 2, g: 0.16 });
        else if (gun === 'fire') { noise(t, 700, 0.16, { to: 260, g: 0.2 }); tone(t, 300, 0.12, { to: 130, g: 0.07 }); }
        else if (gun === 'ice') tone(t, 1900, 0.09, { to: 2700, g: 0.045 });
        else if (gun === 'storm') { noise(t, 3800, 0.05, { q: 3, g: 0.14 }); tone(t, 1300, 0.07, { to: 260, type: 'sawtooth', g: 0.03 }); }
        else { noise(t, 1700, 0.045, { g: 0.09 }); tone(t, 420, 0.04, { to: 190, type: 'triangle', g: 0.06 }); }
    }, null, 90],
    blast: [(t) => { noise(t, 600, 0.22, { to: 90, type: 'lowpass', g: 0.32 }); tone(t, 150, 0.14, { to: 55, g: 0.2 }); }, null, 110],
    crack: [(t) => { tone(t, 1250, 0.09, { to: 900, type: 'square', g: 0.035 }); noise(t, 3200, 0.06, { q: 2, g: 0.2 }); }, null, 90],
    coin: [(t) => { tone(t, 1318, 0.05, { type: 'square', g: 0.03 }); tone(t + 0.04, 1976, 0.1, { type: 'square', g: 0.03 }); }, null, 50],
    kill: [(t) => { tone(t, 340 + Math.random() * 120, 0.07, { to: 120, type: 'triangle', g: 0.13 }); noise(t, 900, 0.04, { g: 0.09 }); }, null, 45],
    good: [(t) => run(t, [0, 3, 5], 0.045, 0.16, { type: 'triangle', g: 0.2 }), 18],
    bad: [(t) => tone(t, 330, 0.26, { to: 110, type: 'sawtooth', g: 0.1 }), FIRM],
    power: [(t) => { tone(t, 300, 0.3, { to: 1200, type: 'sawtooth', g: 0.07 }); run(t + 0.16, [5, 7, 8], 0.05, 0.2, { type: 'triangle', g: 0.14 }); }, [15, 30, 25]],
    crash: [(t) => { noise(t, 1300, 0.2, { to: 300, g: 0.45 }); tone(t, 170, 0.12, { to: 70, g: 0.3 }); }, FIRM],
    hurt: [(t) => { tone(t, 190, 0.09, { to: 110, type: 'square', g: 0.06 }); noise(t, 500, 0.05, { g: 0.12 }); }, SOFT, 110],
    roar: [(t) => { tone(t, 95, 0.8, { to: 55, type: 'sawtooth', g: 0.26, attack: 0.08 }); tone(t, 71, 0.8, { to: 48, type: 'square', g: 0.1, attack: 0.08 }); noise(t, 320, 0.75, { to: 160, g: 0.3, attack: 0.08 }); }, [70, 40, 90]],
    warn: [(t) => [0, 0.14, 0.28].forEach(d => tone(t + d, 740, 0.09, { type: 'square', g: 0.06 })), [15, 60, 15]],
    // Pati Dükkânı
    bark: [(t, p = 1) => [0, 0.17].forEach((d, i) => { tone(t + d, (430 + i * 50) * p, 0.1 / p ** 0.5, { to: 210 * p, type: 'sawtooth', g: 0.1 }); tone(t + d, 860 * p, 0.07, { to: 380 * p, type: 'triangle', g: 0.1 }); noise(t + d, 1100 * p, 0.06, { to: 500 * p, g: 0.16 }); }), TICK, 300],
    meow: [(t, p = 1) => { tone(t, 620 * p, 0.16, { to: 980 * p, type: 'triangle', g: 0.13, attack: 0.03 }); tone(t + 0.15, 980 * p, 0.3, { to: 520 * p, type: 'triangle', g: 0.13, attack: 0.02 }); tone(t + 0.15, 1960 * p, 0.2, { to: 1040 * p, g: 0.03 }); }, TICK, 300],
    bird: [(t) => { const f = 2300 + Math.random() * 700; for (let i = 0; i < 3 + Math.floor(Math.random() * 3); i++) tone(t + i * 0.12, f + (i % 2) * 260, 0.07, { to: f * 1.22, g: 0.028, attack: 0.012 }); }, null, 900],
    baa: [(t) => { for (let i = 0; i < 7; i++) { tone(t + i * 0.07, i % 2 ? 330 : 372, 0.085, { to: i % 2 ? 318 : 350, type: 'sawtooth', g: 0.085 * (1 - i * 0.09), attack: 0.012 }); tone(t + i * 0.07, i % 2 ? 990 : 1110, 0.08, { type: 'triangle', g: 0.035 }); } }, TICK, 400],
    neigh: [(t) => { for (let i = 0; i < 11; i++) { const f = i < 3 ? 700 + i * 170 : 1120 - (i - 3) * 85; tone(t + i * 0.055, f, 0.07, { to: f * (i % 2 ? 1.12 : 0.88), type: 'sawtooth', g: 0.07 * (1 - i * 0.05), attack: 0.01 }); } noise(t + 0.62, 900, 0.22, { to: 300, q: 0.8, g: 0.16 }); }, TICK, 500],
    cluck: [(t) => { for (const [d, f] of [[0, 520], [0.13, 560], [0.26, 760]]) { tone(t + d, f, 0.07, { to: f * 1.5, type: 'triangle', g: 0.14, attack: 0.008 }); noise(t + d, 1500, 0.03, { q: 2, g: 0.08 }); } }, TICK, 380],
    shear: [(t) => { tone(t, 118, 0.17, { to: 124, type: 'sawtooth', g: 0.055, attack: 0.02 }); noise(t, 4200, 0.17, { q: 1.2, g: 0.07, attack: 0.02 }); }, TICK, 140],
    splash: [(t) => { noise(t, 1400, 0.3, { to: 500, q: 0.7, g: 0.36 }); for (let i = 0; i < 4; i++) tone(t + 0.08 + i * 0.06, 700 + i * 160, 0.05, { to: 1100 + i * 120, g: 0.08 }); }, SOFT, 150],
    spray: [(t) => noise(t, 3600, 0.2, { to: 3000, q: 0.5, g: 0.13 }), null, 120],
    scrub: [(t) => { noise(t, 1500, 0.09, { to: 2300, q: 1.4, g: 0.15 }); tone(t + 0.03, 900 + Math.random() * 500, 0.04, { to: 1500, g: 0.04 }); }, TICK, 120],
    blow: [(t) => noise(t, 760, 0.22, { to: 700, q: 0.6, g: 0.2 }), null, 120],
    beat: [(t, near = 0) => { tone(t, 58 + near * 22, 0.09, { to: 42, g: 0.2 + near * 0.16 }); tone(t + 0.13, 50 + near * 18, 0.08, { to: 38, g: 0.14 + near * 0.12 }); }, null, 160],
    comb: [(t) => { for (let i = 0; i < 4; i++) noise(t + i * 0.022, 2600 + i * 300, 0.018, { q: 4, g: 0.16 }); }, TICK, 140],
    snip: [(t) => { noise(t, 5200, 0.03, { q: 5, g: 0.2 }); noise(t + 0.06, 4200, 0.035, { q: 5, g: 0.24 }); tone(t + 0.06, 2500, 0.03, { to: 1900, type: 'triangle', g: 0.03 }); }, TICK, 150],
    pour: [(t) => { noise(t, 2400 + Math.random() * 900, 0.03, { q: 3, g: 0.2 }); tone(t, 320 + Math.random() * 120, 0.025, { type: 'triangle', g: 0.06 }); }, null, 60],
    munch: [(t) => { for (let i = 0; i < 9; i++) noise(t + i * 0.26, 1700 + (i % 3) * 300, 0.07, { to: 700, q: 1.3, g: 0.2 }); }, SOFT, 900],
    slam: [(t) => { noise(t, 420, 0.42, { to: 60, type: 'lowpass', g: 0.85 }); tone(t, 105, 0.34, { to: 34, g: 0.6 }); }, 55]
};
export const soundNames = Object.keys(SOUNDS);

// ---------- Titreşim ----------
// Android'de titreşim özelliği vardır. iPhone'da yoktur; eski iOS sürümlerinde gizli bir anahtarın etiketine
// dokunulmuş sayılması kısa bir tık verir, yenilerinde sistem buna izin vermez ve hiçbir şey olmaz.
let tick = null;
function iosTick() {
    if (!tick) {
        tick = document.createElement('label');
        tick.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
        tick.setAttribute('aria-hidden', 'true');
        tick.innerHTML = '<input type="checkbox" switch tabindex="-1">';
        tick.addEventListener('click', (e) => e.stopPropagation());
        document.body.appendChild(tick);
    }
    tick.click();
}
export function buzz(pattern) {
    if (!prefs.haptic || !pattern) return;
    try { if (navigator.vibrate) navigator.vibrate(pattern); else if (isIos) iosTick(); } catch { /* desteklemeyen cihaz */ }
}

/** Oyunun olayı: sesi ve titreşimi birlikte verir. delay (ms) sesi geciktirir, titreşim yalnızca gecikmesizde olur. */
export function fx(name, value, delay = 0) {
    const def = SOUNDS[name];
    if (!def || !active) return;
    const [play, pattern, every = 0] = def, now = performance.now();
    if (every && !delay && now - (lastAt.get(name) || -1e9) < every) return;
    if (!delay) { lastAt.set(name, now); buzz(pattern); }
    if (!prefs.sound || document.hidden || !ctx || (ctx.state !== 'running' && !waking)) return;
    try { play(ctx.currentTime + 0.005 + delay / 1000, value); } catch (err) { console.warn('Ses çalınamadı:', name, err); }
}
