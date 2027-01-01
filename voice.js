// Sesli mesaj: mikrofonu kaydeder, Gemini'nin her cihazda okuyabildiği 16 kHz tek kanal WAV'a çevirir.
// Kayıt hiçbir yerde saklanmaz.
const RATE = 16000;
export const MAX_SECONDS = 90;

export const canRecord = () => Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && (window.AudioContext || window.webkitAudioContext));

/** Mikrofon izni verilmezse hata fırlatır. */
export async function startRecording() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const release = () => stream.getTracks().forEach(t => t.stop());
    try {
        const recorder = new MediaRecorder(stream), level = levelOf(stream);
        const chunks = [];
        const stopped = new Promise(done => {
            recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
            recorder.onstop = () => { level.stop(); release(); done(); };
        });
        recorder.start();
        const stop = () => { if (recorder.state !== 'inactive') recorder.stop(); return stopped; };
        return {
            stopped,
            level: level.read,
            cancel: stop,
            async finish() {
                await stop();
                return toWav(new Blob(chunks, { type: recorder.mimeType }));
            }
        };
    } catch (err) {
        release();
        throw err;
    }
}

/** O anki ses düzeyi (0-1). Ölçülemezse 0 döner, kaydı etkilemez */
function levelOf(stream) {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)(), meter = ctx.createAnalyser(), data = new Uint8Array(256);
        meter.fftSize = 256;
        ctx.createMediaStreamSource(stream).connect(meter);
        return {
            read() { meter.getByteTimeDomainData(data); return Math.min(1, data.reduce((m, v) => Math.max(m, Math.abs(v - 128)), 0) / 60); },
            stop() { ctx.close().catch(() => {}); }
        };
    } catch { return { read: () => 0, stop() {} }; }
}

async function toWav(blob) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    let audio;
    try {
        audio = await ctx.decodeAudioData(await blob.arrayBuffer());
    } finally {
        ctx.close();
    }
    const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * RATE)), RATE);
    const source = offline.createBufferSource();
    source.buffer = audio;
    source.connect(offline.destination);
    source.start();
    const samples = (await offline.startRendering()).getChannelData(0);
    let peak = 0;
    for (const s of samples) peak = Math.max(peak, Math.abs(s));
    return { base64: await toBase64(encodeWav(samples)), seconds: audio.duration, silent: peak < 0.01 };
}

function encodeWav(samples) {
    const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
    const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
    text(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    text(36, 'data'); view.setUint32(40, samples.length * 2, true);
    samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
    return new Blob([view], { type: 'audio/wav' });
}

const toBase64 = (blob) => new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result.split(',')[1]);
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
});
