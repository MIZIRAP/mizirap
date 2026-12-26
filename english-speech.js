// İngilizce seslendirme: cihazın kendi sesiyle okur, dosya indirmez.
const synth = window.speechSynthesis;
const hasSynth = Boolean(synth && window.SpeechSynthesisUtterance);

let voices = [];
let turn = 0;
const FEMALE = /female|samantha|karen|moira|tessa|fiona|serena|kate|victoria|zira|susan|libby|sonia|aria|jenny/i;
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|fred|grandma|grandpa|rocko|eddy|flo|reed|sandy|shelley/i;

function load() {
    const english = synth.getVoices().filter(v => /^en\b/i.test(v.lang.replace('_', '-')) && !NOVELTY.test(v.name));
    const main = english.filter(v => /^en[-_](GB|US)/i.test(v.lang));
    if (english.length) voices = main.length ? main : english;
}
/** İngilizce sesi olmayan cihaz metni Türkçe sesle, yanlış telaffuzla okur; o zaman hiç okunmaz. Liste henüz gelmediyse ses var sayılır. */
export function canSpeak() {
    if (!hasSynth) return false;
    if (!voices.length) load();
    return voices.length > 0 || !synth.getVoices().length;
}
if (hasSynth) {
    load();
    synth.addEventListener?.('voiceschanged', load);
}

const score = (v) => (/premium|enhanced|natural|google|siri/i.test(v.name) ? 2 : 0) + (v.default ? 1 : 0) + (v.localService ? 0.5 : 0);
function voiceFor(speaker) {
    if (!voices.length) load();
    const sorted = [...voices].sort((a, b) => score(b) - score(a));
    if (speaker === 1) return sorted.find(v => !FEMALE.test(v.name)) || sorted[1] || sorted[0];
    return sorted.find(v => FEMALE.test(v.name)) || sorted[0];
}

export function hush() {
    turn++;
    if (hasSynth) synth.cancel();
}

/** Metni okur; satırlar "Man: …" gibi başlıyorsa konuşmacıya göre ses değişir. Bitince true döner, kesilirse false. */
export async function say(text, rate = 0.95) {
    if (!text || !canSpeak()) return false;
    hush();
    const mine = turn;
    const speakers = [];
    for (const line of text.replace(/\b(Mr|Mrs|Ms|Dr)\./g, '$1').split('\n')) {
        const m = line.match(/^([A-Z][a-z]+(?: [A-Z][a-z]+)?): (.+)$/);
        let who = 0;
        if (m) {
            if (!speakers.includes(m[1])) speakers.push(m[1]);
            who = /^(Man|Tutor|Owen|Leo|Mark)$/.test(m[1]) ? 1 : /^Woman$/.test(m[1]) ? 0 : speakers.indexOf(m[1]) % 2;
        }
        // Uzun metin bazı tarayıcılarda yarıda kesilir; cümle cümle okunur
        for (const part of (m ? m[2] : line).match(/[^.!?]+(?:[.!?]+["”']?|$)/g) || []) {
            if (!part.trim()) continue;
            await one(part.trim(), rate, who);
            if (mine !== turn) return false;
        }
    }
    return true;
}

function one(text, rate, who) {
    return new Promise(done => {
        const u = new SpeechSynthesisUtterance(text);
        const v = voiceFor(who);
        if (v) u.voice = v;
        u.lang = v?.lang || 'en-GB';
        u.rate = rate;
        if (who === 1 && (!v || FEMALE.test(v.name))) u.pitch = 0.7;
        // Bazı cihazlarda bitiş olayı gelmez; metnin boyuna göre üst süre konur
        const limit = setTimeout(done, 4000 + text.length * 130 / rate);
        u.onend = u.onerror = () => { clearTimeout(limit); done(); };
        synth.speak(u);
    });
}
