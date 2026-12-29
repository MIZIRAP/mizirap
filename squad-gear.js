// Takım Koşusu'nun kalıcı gelişimi: Cephanelik fiyatları, ganimet ve kayıt biçimi. DOM ve Firestore yok; testler de bunu kullanır.
// Kayıt: progress.squad = { men, power, guard, luck, w: { bow: 1, … }, use: 'bow', loot }
import { PERK_MAX, PER_TIER, TIERS, WEAPONS, WEAPON_MAX, gearPower, unlockedWeapons } from "./squad-core.js";

export const PERKS = {
    men: { name: 'Kalabalık takım', icon: 'group', about: 'Başlangıçta %12 fazla asker' },
    power: { name: 'Bilek gücü', icon: 'bolt', about: 'Bütün silahlar %5 daha güçlü' },
    guard: { name: 'Zırh', icon: 'security', about: 'Kayıplar %5 daha az' },
    luck: { name: 'Hazine avcısı', icon: 'paid', about: 'Ganimet %10 daha fazla' }
};
const five = (v) => Math.round(v / 5) * 5;
const whole = (v, max) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));
/** Düzeyi bir artırmanın ganimet bedeli; en üst düzeyde undefined */
export const weaponCost = (level) => level >= WEAPON_MAX ? undefined : five(60 * level ** 1.55);
export const perkCost = (level) => level >= PERK_MAX ? undefined : five(70 * (level + 1) ** 1.5);

export const passedSections = (best) => TIERS.reduce((sum, t) => sum + whole(best?.[`squad-${t}`], PER_TIER), 0);
/** Kayıttan donanım: açılmamış silah kuşanılamaz, eksik alanlar başlangıç değeridir */
export function gearOf(squad, best) {
    const passed = passedSections(best), open = unlockedWeapons(passed), weapon = open.includes(squad?.use) ? squad.use : 'bow';
    return {
        weapon, passed,
        weapons: Object.fromEntries(open.map(k => [k, Math.max(1, whole(squad?.w?.[k], WEAPON_MAX))])),
        perks: Object.fromEntries(Object.keys(PERKS).map(k => [k, whole(squad?.[k], PERK_MAX)]))
    };
}
const earlier = (n) => 60 + Math.round(55 * n + 4.2 * n * n);     // o kadar bölümde birikecek ganimet
/** Cephanelik gelmeden önce geçilmiş bölümlerin ganimeti ilk açılışta verilir */
export const lootOf = (squad, best) => Number.isFinite(squad?.loot) ? Math.max(0, Math.floor(squad.loot)) : earlier(passedSections(best));
/** Sıradaki silah: { id, left } */
export function nextWeapon(passed) {
    const id = Object.keys(WEAPONS).find(k => WEAPONS[k].at > passed);
    return id ? { id, left: WEAPONS[id].at - passed } : null;
}
/** Ganimetin yettiği geliştirmeler: kuşanılan silah ve takım */
export function affordable(gear, loot) {
    const list = Object.entries(gear.perks).map(([id, l]) => ({ id, cost: perkCost(l) }));
    list.push({ id: gear.weapon, weapon: true, cost: weaponCost(gear.weapons[gear.weapon]) });
    return list.filter(x => x.cost !== undefined && x.cost <= loot);
}
export { gearPower };
