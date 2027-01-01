// Dostların sesi: her biri adını aldığı çalgıyı çalar. Dosya yok, Web Audio ile o anda üretilir; yalnızca dokununca çalar.
// Yavrunun sesi ince, ustanınki kalındır.

let shared = null;
/** Tını ile ortak ses kapısı (tini.js). Telefon uyutmuşsa dokunuşla uyandırır */
export function soundContext() {
    shared ||= new (window.AudioContext || window.webkitAudioContext)();
    if (shared.state !== 'running') shared.resume()?.catch?.(() => {});
    return shared;
}

/** Bir sesin kabuğu: hızla açılır, len saniyede söner */
function shell(ctx, out, t, len, level, attack = 0.004) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    g.connect(out);
    return g;
}
function tone(ctx, out, t, freq, len, level, { type = 'sine', to = 0, attack } = {}) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + len * 0.6);
    o.connect(shell(ctx, out, t, len, level, attack));
    o.start(t);
    o.stop(t + len + 0.02);
    return o;
}
function hiss(ctx, out, t, len, level, { type = 'bandpass', freq = 5000, q = 1, attack } = {}) {
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * (len + 0.02)), ctx.sampleRate), d = buf.getChannelData(0), src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    src.buffer = buf;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    src.connect(f).connect(shell(ctx, out, t, len, level, attack));
    src.start(t);
}

// k: ses inceliği (1 usta, 1,4 yavru)
const VOICES = {
    // Çan: iki vuruş, uzun çınlama
    cingir(c, o, t, k) { for (const [at, f, v] of [[0, 1180, 1], [0.17, 1480, 0.85]]) [[1, 0.26, 0.9], [2.01, 0.13, 0.6], [2.76, 0.09, 0.42], [5.4, 0.04, 0.2]].forEach(([m, l, len]) => tone(c, o, t + at, f * k * m, len, l * v)); },
    // Davul: güm, güm güm. Küçük telefon hoparlöründe de duyulsun diye tok vuruşun üstünde deri sesi var
    gumbur(c, o, t, k) { for (const [at, v] of [[0, 1], [0.24, 0.7], [0.38, 1]]) { tone(c, o, t + at, 260 * k, 0.34, 0.62 * v, { to: 105 * k }); tone(c, o, t + at, 430 * k, 0.12, 0.2 * v, { type: 'triangle', to: 240 * k }); hiss(c, o, t + at, 0.05, 0.3 * v, { freq: 1300, q: 0.7 }); } },
    // Kamış flüt: üç notalı kısa ezgi, içinde nefes
    pufur(c, o, t, k) { for (const [at, f, len] of [[0, 587, 0.24], [0.2, 740, 0.24], [0.4, 880, 0.55]]) { const a = tone(c, o, t + at, f * k, len, 0.3, { attack: 0.05 }); tone(c, o, t + at, f * k * 2, len, 0.06, { attack: 0.06 }); hiss(c, o, t + at, len, 0.11, { freq: f * k * 2, q: 1.6, attack: 0.04 }); const lfo = c.createOscillator(), deep = c.createGain(); lfo.frequency.value = 5.5; deep.gain.value = f * 0.012; lfo.connect(deep).connect(a.frequency); lfo.start(t + at); lfo.stop(t + at + len); } },
    // Zil: parlak, metalik, iki vuruş
    zilo(c, o, t, k) { for (const [at, v, len] of [[0, 0.7, 0.22], [0.2, 1, 0.85]]) { hiss(c, o, t + at, len, 0.3 * v, { type: 'highpass', freq: 3600, q: 0.5 }); [2130, 3170, 4270, 5390].forEach(f => tone(c, o, t + at, f * (0.8 + k * 0.2), len * 0.8, 0.06 * v, { type: 'square' })); } },
    // Marakas: şık şıkı şık şık
    sikir(c, o, t, k) { for (const [at, v] of [[0, 1], [0.15, 0.55], [0.225, 0.7], [0.3, 1], [0.45, 0.9]]) hiss(c, o, t + at, 0.085, 1.5 * v, { freq: 5200 * (0.75 + k * 0.25), q: 1.3, attack: 0.012 }); },
    // Parmak piyano: dört notalı ninni
    tikir(c, o, t, k) { [523, 659, 784, 1047].forEach((f, i) => { const at = t + i * 0.13; tone(c, o, at, f * k, 0.7, 0.34); tone(c, o, at, f * k * 5.4, 0.09, 0.07); hiss(c, o, at, 0.02, 0.1, { freq: 2600 }); }); }
};
export const hasVoice = (kind) => Boolean(VOICES[kind]);
/** Sesi verilen kapıya yazar; testler çevrimdışı kapı verir */
export function playOn(ctx, out, kind, grow, t) { VOICES[kind]?.(ctx, out, t, 1 + 0.4 * (1 - Math.min(1, Math.max(0, grow)))); }
/** grow: 0 yavru, 1 usta. quiet: uyurken kısık. wait: saniye */
export function palSound(kind, { grow = 1, quiet = false, wait = 0 } = {}) {
    try {
        const ctx = soundContext(), g = ctx.createGain();
        g.gain.value = quiet ? 0.18 : 0.5;
        g.connect(ctx.destination);
        playOn(ctx, g, kind, grow, ctx.currentTime + 0.02 + wait);
    } catch { /* ses açılamazsa sessiz kalır */ }
}
