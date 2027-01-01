// Dostların kuralları: mama ve sevgi günlük görevlerden gelir, dostlar bunlarla büyür. DOM ve Firestore yok.
// Kayıt: games/pals { food, love, quests, active, list: { kimlik: { name, points, fed, loved, born } } }. Kimlik dostun türüdür, her türden bir tane olur.
import { formatLocalDateYMD, parseLocalDate } from "./utils.js";

export const ALL_FOOD = 2;               // bütün görevler bitince ek mama
export const FEED = 10, LOVE = 5;        // büyüme puanı
export const WELCOME = { food: 3, love: 3 };
// need: sahiplenmek için bitmesi gereken toplam görev
export const KINDS = {
    cingir: { name: 'Çıngır', about: 'Çan sesli, neşeli', need: 0 },
    gumbur: { name: 'Gümbür', about: 'Göbeği davul, yüreği kocaman', need: 0 },
    pufur: { name: 'Püfür', about: 'Kamış flütüyle rüzgâr çalar', need: 0 },
    zilo: { name: 'Zilo', about: 'Şapkası zil, kendisi süslü', need: 12 },
    sikir: { name: 'Şıkır', about: 'Marakaslarıyla yerinde duramaz', need: 30 },
    tikir: { name: 'Tıkır', about: 'Parmak piyanosuyla uykuya dalar', need: 60 }
};
export const STAGES = [{ at: 0, name: 'Yavru' }, { at: 100, name: 'Çocuk' }, { at: 350, name: 'Genç' }, { at: 900, name: 'Usta' }];

const count = (v) => Math.max(0, Math.floor(Number(v)) || 0);
export function cleanPals(d) {
    const list = {};
    for (const id of Object.keys(KINDS)) {
        const p = d?.list?.[id];
        if (p && typeof p === 'object') list[id] = { name: String(p.name || KINDS[id].name).slice(0, 16), points: count(p.points), fed: String(p.fed || ''), loved: String(p.loved || ''), born: String(p.born || '') };
    }
    return { food: count(d?.food), love: count(d?.love), quests: count(d?.quests), list, active: list[d?.active] ? d.active : Object.keys(list)[0] || null };
}
/** Yeni biten görevlerin mama ve sevgisi: görev başına birer, hepsi bitince iki mama daha */
export function questGift(ids, before, after) {
    const fresh = after.filter(id => !before.includes(id)).length, all = (l) => ids.length > 0 && ids.every(id => l.includes(id));
    return { food: fresh + (all(after) && !all(before) ? ALL_FOOD : 0), love: fresh, quests: fresh };
}
/** stage: boyun sırası, left: sonraki boya kalan puan, part: bu boydaki ilerleme, grow: çizimdeki büyüklük (0 yavru, 1 usta) */
export function growth(points) {
    const p = count(points), stage = STAGES.findLastIndex(s => p >= s.at), next = STAGES[stage + 1], part = next ? (p - STAGES[stage].at) / (next.at - STAGES[stage].at) : 1;
    return { stage, name: STAGES[stage].name, next: next?.name || '', left: next ? next.at - p : 0, part, grow: next ? (stage + part) / (STAGES.length - 1) : 1 };
}
/** ok: bugün yedi, hungry: bugün yemedi. Dostlar küçülmez, hastalanmaz, gitmez; yalnızca özler */
export function moodOf(pal, today = formatLocalDateYMD()) {
    if (pal.fed === today) return { id: 'ok', text: pal.loved === today ? 'Karnı tok, keyfi yerinde' : 'Karnı tok, sevilmek istiyor' };
    const days = pal.fed ? Math.round((parseLocalDate(today) - parseLocalDate(pal.fed)) / 864e5) : 1;
    return { id: 'hungry', text: days >= 3 ? 'Seni özledi, acıktı' : 'Acıktı' };
}
/** Sahiplenilebilir mi: ilk dost üç türden seçilir, sonrakiler biten görevlerle açılır */
export function canAdopt(pals, id) {
    if (!KINDS[id] || pals.list[id]) return { ok: false, left: 0 };
    const owned = Object.keys(pals.list).length, need = owned ? Math.max(KINDS[id].need, [0, 5, 12, 20, 30, 60][owned] || 60) : KINDS[id].need;
    return { ok: pals.quests >= need, left: Math.max(0, need - pals.quests) };
}
/** Çizimde bir birimin pikseli; room: tam boy için ayrılan piksel */
export const palSize = (grow, room) => room * (0.66 + 0.34 * grow) / 2.9;
