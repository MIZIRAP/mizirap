// Sakladıkların: saf kurallar. Ekranı ve Firestore kaydı stash.js dosyasındadır; testleri tests/units.test.mjs içinde.
import { foldText } from "./utils.js";

export const MAX_TEXT = 4000, MAX_TITLE = 80;
const PLAIN = /^(?:www\.\S+|[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|edu|gov|io|app|dev|co|me|ai|tr|eu|uk)(?:\/\S*)?)$/i;

/** Metindeki ilk bağlantı; yoksa boş */
export function linkOf(text) {
    const t = String(text || '').trim(), raw = t.match(/https?:\/\/[^\s<>"']+/i)?.[0].replace(/[.,;:!?)\]]+$/, '') || (PLAIN.test(t) ? `https://${t}` : '');
    try { const u = new URL(raw); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; }
}
export const hostOf = (link) => { try { return new URL(link).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const kindOf = (i) => i.secret ? 'secret' : linkOf(i.text) ? 'link' : 'note';
/** Başlık yazılmadıysa ilk satır, yalnız bağlantıysa site adı. Gizli kaydın içeriği hiçbir zaman ada sızmaz */
export function nameOf(i) {
    if (i.title) return i.title;
    if (i.secret) return 'Gizli kayıt';
    const text = String(i.text || '').trim(), link = linkOf(text);
    if (link && !/\s/.test(text)) return hostOf(link);
    const line = text.split('\n')[0].trim();
    return line.length > 60 ? `${line.slice(0, 57).trimEnd()}...` : line;
}
export function buildStash({ title, text, secret }) {
    const t = String(text || '').trim().slice(0, MAX_TEXT);
    if (!t) throw new Error('Saklanacak bir şey yaz.');
    return { title: String(title || '').trim().slice(0, MAX_TITLE), text: t, secret: Boolean(secret) };
}
/** Süzgeç ve arama. Gizli kayıtta yalnızca başlık aranır */
export function pickStash(list, filter = 'all', query = '') {
    const words = foldText(query).split(/\s+/).filter(Boolean);
    return list.filter(i => (filter === 'all' || kindOf(i) === filter) && words.every(w => foldText(`${nameOf(i)} ${i.secret ? '' : i.text}`).includes(w)));
}
/** Asistana yalnızca bunlar verilir */
export const openOnly = (list) => list.filter(i => !i.secret).map(i => ({ ...i, name: nameOf(i) }));
export function countText(list) {
    if (!list.length) return 'Aklında tutma, buraya bırak.';
    const n = (k) => list.filter(i => kindOf(i) === k).length;
    return [[n('note'), 'not'], [n('link'), 'bağlantı'], [n('secret'), 'gizli']].filter(x => x[0]).map(x => x.join(' ')).join(', ');
}
