// Gemini'den parça parça gelen yanıtı (SSE) okur; onText'e o ana kadarki metni verir, sonunda generateContent ile aynı biçimde tek yanıt döndürür.
const visible = (parts) => parts.filter(p => typeof p.text === 'string' && !p.thought).map(p => p.text).join('');

/** Gelen parçayı yanıta ekler. Araç çağrıları ve imzaları (thoughtSignature) olduğu gibi korunur, düz metinler birleşir. */
export function mergeChunk(whole, chunk) {
    const c = chunk.candidates?.[0], to = whole.candidates[0];
    if (chunk.promptFeedback) whole.promptFeedback = chunk.promptFeedback;
    if (chunk.usageMetadata) whole.usageMetadata = chunk.usageMetadata;
    if (!c) return whole;
    for (const p of c.content?.parts || []) {
        const last = to.content.parts.at(-1), plain = (x) => x && typeof x.text === 'string' && !x.functionCall && !x.thoughtSignature;
        if (plain(p) && plain(last) && Boolean(p.thought) === Boolean(last.thought)) last.text += p.text;
        else to.content.parts.push({ ...p });
    }
    if (c.finishReason) to.finishReason = c.finishReason;
    return whole;
}
/** Tampondaki tamamlanmış olayları ayırır: { events, rest } */
export function splitEvents(buffer) {
    const blocks = buffer.split(/\r?\n\r?\n/), rest = blocks.pop();
    return { events: blocks.map(b => b.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('')).filter(d => d && d !== '[DONE]'), rest };
}
export async function readStream(res, onText, onChunk = () => {}) {
    const whole = { candidates: [{ content: { role: 'model', parts: [] } }] };
    const take = (events) => {
        for (const e of events) {
            const data = JSON.parse(e);
            if (data.error) throw Object.assign(new Error(data.error.message || 'Akış hatası'), { status: data.error.code });
            mergeChunk(whole, data);
        }
        const parts = whole.candidates[0].content.parts;
        // Araç çağrısı varsa yanındaki metin gösterilmez
        if (events.length && !parts.some(p => p.functionCall)) { const text = visible(parts); if (text) onText(text); }
    };
    if (!res.body?.getReader) { take(splitEvents(`${await res.text()}\n\n`).events); return whole; }
    const reader = res.body.getReader(), decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
        const { value, done } = await reader.read();
        onChunk();
        buffer += done ? `${decoder.decode()}\n\n` : decoder.decode(value, { stream: true });
        const { events, rest } = splitEvents(buffer);
        buffer = rest;
        take(events);
        if (done) return whole;
    }
}
