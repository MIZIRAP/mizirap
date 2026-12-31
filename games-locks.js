// Zorluk kilitleri: bir zorluk, öncekinde yeterince ilerlenince açılır. DOM ve Firestore yok; oyunlar, asistan ve testler ortak kullanır.
// Bölümlü oyunlarda geçilen bölüm (progress.best), ötekilerde o zorluktaki kazanma sayısı (progress.levelWins) sayılır.
import { GAMES } from "./games-list.js";

// Önceki zorlukta gereken bölüm ya da kazanma sayısı
export const NEED = { petshop: 1, squad: 15, castle: 8, tubes: 10, rope: 10, bus: 10, nonogram: 10, sudoku: 3, mines: 3, memory: 3, kelime: 3, solitaire: 3, batak: 2, chess: 2, n2048: 1 };
const SPECIAL = { 'squad-sonsuz': { after: 'kolay', need: 10 } };
const num = (v) => Math.max(0, Math.floor(Number(v) || 0));

/** Bu zorluktan önce gelen zorluk; her grubun ilki, serbest ve günlük oyun baştan açıktır */
function before(kind, level) {
    const special = SPECIAL[`${kind}-${level}`], levels = GAMES[kind].levels;
    if (special) return special;
    if (levels[level].daily || levels[level].free) return null;
    const same = Object.keys(levels).filter(id => !levels[id].daily && !levels[id].free && levels[id].group === levels[level].group), at = same.indexOf(level);
    return at > 0 ? { after: same[at - 1], need: NEED[kind] } : null;
}
/** O zorluktaki ilerleme. Sayım başlamadan önceki oyunlar, oyunun toplam kazanma sayısından kabul edilir. */
export function levelScore(kind, level, progress) {
    const id = `${kind}-${level}`;
    if (GAMES[kind].record === 'section') return num(progress.best?.[id]);
    if (progress.levelWins?.[id] !== undefined) return num(progress.levelWins[id]);
    return progress.best?.[id] === undefined ? 0 : Math.min(num(progress.wins?.[kind]), NEED[kind]);
}
/** Kilitliyse { after, need, have, text }, açıksa null. Daha önce oynanmış zorluk kilitlenmez. */
export function levelLock(kind, level, progress) {
    const rule = before(kind, level);
    if (!rule || progress.best?.[`${kind}-${level}`] !== undefined) return null;
    const have = levelScore(kind, rule.after, progress);
    if (have >= rule.need && !levelLock(kind, rule.after, progress)) return null;
    const name = GAMES[kind].levels[rule.after].name, unit = GAMES[kind].unit;
    return { ...rule, have, text: unit ? `Önce ${name}: ${rule.need} ${unit} geç (${Math.min(have, rule.need)}/${rule.need})` : `Önce ${name}: ${rule.need} oyun kazan (${Math.min(have, rule.need)}/${rule.need})` };
}
export const openLevelIds = (kind, progress) => Object.keys(GAMES[kind].levels).filter(level => !levelLock(kind, level, progress));
/** Zorluk söylenmeden açılınca: açık olanların en zoru, ama ortadan yukarısı değil */
export function defaultLevel(kind, progress) {
    const open = openLevelIds(kind, progress).filter(id => !GAMES[kind].levels[id].daily && !GAMES[kind].levels[id].free);
    return open.find(id => /(^|-)orta$/.test(id)) || open[0];
}
