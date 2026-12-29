// Son yedeğin üzerinden geçen süre: Profil satırı ve sabah özeti aynı kuralı kullanır.
import { formatDate, formatLocalDateYMD, parseLocalDate } from "./utils.js";

export const BACKUP_DAYS = 30;
export function backupAge(lastDate, now = new Date()) {
    const last = lastDate ? parseLocalDate(lastDate) : null;
    if (!last) return { days: null, old: true, text: 'Henüz yedek almadın' };
    const days = Math.max(0, Math.round((parseLocalDate(formatLocalDateYMD(now)) - last) / 86_400_000));
    return { days, old: days > BACKUP_DAYS, text: days === 0 ? 'Son yedek bugün alındı' : days <= BACKUP_DAYS ? `Son yedek ${days} gün önce` : `Son yedek eski: ${formatDate(lastDate, { day: 'numeric', month: 'long', year: 'numeric' })}` };
}
