// Takım Koşusu'nun Cephaneliği: silahlar ve takım geliştirmeleri. Fiyat ve kayıt biçimi squad-gear.js, yazma işi games.js içindedir.
import { WEAPONS, WEAPON_MAX, PERK_MAX, gearPower } from "./squad-core.js";
import { PERKS, perkCost, weaponCost } from "./squad-gear.js";
import { weaponImage } from "./game-squad.js";

const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const level = (now, max) => `<span class="sq-lv" role="img" aria-label="Düzey ${now} / ${max}"><i style="width:${now / max * 100}%"></i></span>`;
const buy = (attr, id, cost, loot, name) => cost === undefined ? '<b class="gm-perk-full">Tamam</b>' : `<button type="button" class="mzr-btn mzr-secondary gm-perk-buy" data-${attr}="${id}" ${loot < cost ? 'disabled' : ''} aria-label="${name} geliştir, ${cost} ganimet">${icon('redeem')}${cost}</button>`;

export function armoryHtml(gear, loot) {
    const weapons = Object.entries(WEAPONS).map(([id, w]) => {
        const l = gear.weapons[id], on = gear.weapon === id;
        if (!l) return `<div class="mzr-row sq-arm is-locked"><img src="${weaponImage(id)}" alt="" width="60" height="60"><span class="mzr-row-label">${w.name}<small>${w.about}</small></span><span class="sq-lock">${icon('lock')}${w.at - gear.passed} bölüm</span></div>`;
        return `<div class="mzr-row sq-arm${on ? ' is-on' : ''}"><button type="button" class="sq-wear" data-wear="${id}" aria-pressed="${on}" aria-label="${w.name}, ${on ? 'kuşanıldı' : 'kuşan'}"><img src="${weaponImage(id)}" alt="" width="60" height="60"><b>${on ? 'Kuşanıldı' : 'Kuşan'}</b></button><span class="mzr-row-label">${w.name}<small>${w.about}</small><span class="sq-lvl">Düzey ${l}${level(l, WEAPON_MAX)}</span></span>${buy('weapon', id, weaponCost(l), loot, w.name)}</div>`;
    }).join('');
    const perks = Object.entries(PERKS).map(([id, p]) => `<div class="mzr-row gm-perk"><span class="mzr-icon text-purple">${icon(p.icon)}</span><span class="mzr-row-label">${p.name}<small>${p.about}</small><span class="sq-lvl">Düzey ${gear.perks[id]}${level(gear.perks[id], PERK_MAX)}</span></span>${buy('perk', id, perkCost(gear.perks[id]), loot, p.name)}</div>`).join('');
    return `<div class="sq-purse"><span>${icon('redeem')}<b>${loot}</b> ganimet</span><span>Takım gücü <b>${gearPower(gear)}</b></span></div>
        <p class="gm-group">Silahlar</p>${weapons}<p class="gm-group">Takım</p>${perks}
        <p class="mzr-text gm-help">Ganimet her koşuda birikir, kaybetsen de sende kalır. Silahın 5, 10 ve 15. düzeyde takımın kıyafeti değişir.</p>`;
}
