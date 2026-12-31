// Takım Koşusu'nun kuralları: bölüm kurma ve oyunun işleyişi. DOM ve çizim yok; game-squad.js çizer, aynı dosya bölümleri sınamak için de çalışır.
// Yol x ekseninde -3..3, ileri yön +z. Takım kendi koşar ve kendi ateş eder, oyuncu yalnızca x'i belirler ve kart seçer.

export const ROAD = 3;
export const SPEED = 5.2;
export const STEP = 1 / 60;
export const PER_TIER = 30;
export const MAX_MEN = 400;
export const TIERS = ['kolay', 'orta', 'zor', 'usta'];
export const STEER = 9;                // yana en çok hız
const VIEW = 17;                // düşmanın uyanma uzaklığı

// ---------- Silahlar ----------
// rate: saniyedeki yaylım, power: asker başına hasar, shots: yaylımdaki en çok mermi, against: kalkana karşı çarpan, at: açılması için geçilen toplam bölüm
export const WEAPONS = {
    bow: { name: 'Arbalet', hero: 'ranger', at: 0, rate: 2.7, power: 1, range: 14, speed: 24, shots: 10, size: 0.14, against: 1, about: 'Hızlı ve uzun menzilli. Devlere karşı en iyisi.' },
    axe: { name: 'Savaş Baltası', hero: 'barbarian', at: 4, rate: 1.15, power: 2.05, range: 11.5, speed: 14, shots: 7, size: 0.32, pierce: 2, against: 2.2, about: 'Üst üste üç düşmanı biçer, kalkanı kırar.' },
    blade: { name: 'Kılıç Dalgası', hero: 'knight', at: 9, rate: 1.5, power: 1.35, range: 7.5, speed: 17, shots: 3, size: 0.85, pierce: 5, against: 1, guard: 0.2, about: 'Yakına geniş dalga. Zırhıyla %20 daha az kayıp.' },
    fire: { name: 'Ateş Asası', hero: 'mage', at: 15, rate: 1.05, power: 1.45, range: 13, speed: 15, shots: 4, size: 0.24, blast: 1.35, against: 1.4, about: 'Patlar, yan yana duranları birlikte yakar.' },
    ice: { name: 'Buz Asası', hero: 'mage', at: 24, rate: 1.9, power: 0.72, range: 13, speed: 17, shots: 5, size: 0.24, blast: 0.75, slow: 1.8, against: 1, about: 'Düşmanı yarı hıza düşürür. Koşanlara birebir.' },
    storm: { name: 'Yıldırım Asası', hero: 'mage', at: 36, rate: 1.5, power: 1.15, range: 13, speed: 34, shots: 4, size: 0.2, chain: 3, against: 0, about: 'Üç düşmana sıçrar, kalkanı yok sayar.' }
};
export const WEAPON_MAX = 15;
export const weaponBoost = (level) => 1 + 0.12 * ((level || 1) - 1);
export const unlockedWeapons = (passed) => Object.keys(WEAPONS).filter(k => WEAPONS[k].at <= passed);

// Kalıcı geliştirmeler: düzey başına etki (fiyatlar games-coins.js)
export const PERK_MAX = 10;
export const PERK = { men: 0.12, power: 0.05, guard: 0.05, luck: 0.1 };
export const EMPTY_GEAR = { weapon: 'bow', weapons: {}, perks: {}, passed: 0 };
/** Ekranda görünen takım gücü; bölümün önerdiği güç aynı ölçekten hesaplanır */
export const gearPower = (g) => Math.round(100 * weaponBoost(g.weapons[g.weapon]) * (1 + PERK.power * (g.perks.power || 0)) * (1 + PERK.men * (g.perks.men || 0) * 0.35) * (1 + PERK.guard * (g.perks.guard || 0) * 0.5));
/** Bölümde beklenen donanım: ilk bölümler donanımsız geçilir, son dünya tam donanım ister */
export function expectedGear(global) {
    const p = Math.max(0, global - 2) / (TIERS.length * PER_TIER - 2);
    return { weapon: 'bow', weapons: { bow: 1 + (WEAPON_MAX - 1) * p ** 0.9 }, perks: { men: PERK_MAX * p, power: PERK_MAX * p, guard: PERK_MAX * p, luck: PERK_MAX * p }, passed: global };
}

// ---------- Kartlar: koşu içinde üçünden biri seçilir ----------
export const CARDS = {
    rate: { name: 'Seri Atış', icon: 'fast_forward', rare: 0, max: 4, about: 'Ateş hızı %18 artar' },
    power: { name: 'Keskin Uç', icon: 'bolt', rare: 0, max: 4, about: 'Hasar %22 artar' },
    many: { name: 'Çoğul Atış', icon: 'call_split', rare: 1, max: 2, about: 'Yaylıma üç mermi daha, hasar %15 artar' },
    pierce: { name: 'Delici', icon: 'arrow_upward', rare: 1, max: 2, about: 'Mermi bir düşman daha geçer' },
    crit: { name: 'Kritik Vuruş', icon: 'target', rare: 1, max: 3, about: 'Her altı mermiden biri üç kat vurur' },
    burn: { name: 'Yakıcı', icon: 'local_fire_department', rare: 1, max: 2, about: 'Vurulan düşman yanmayı sürdürür' },
    boom: { name: 'Patlayan Kemik', icon: 'flare', rare: 2, max: 2, about: 'Yıkılan iskelet yanındakilere zarar verir' },
    shield: { name: 'Kalkan Büyüsü', icon: 'security', rare: 0, max: 3, about: 'Sıradaki kayıpların bir bölümünü karşılar' },
    recruit: { name: 'Takviye', icon: 'group', rare: 0, max: 3, about: 'Hemen %20 asker, sonra 6 saniyede bir yeni asker' },
    revive: { name: 'Son Direniş', icon: 'favorite', rare: 2, max: 1, about: 'Takım dağılırsa bir kez yeniden toplanır' },
    loot: { name: 'Ganimetçi', icon: 'paid', rare: 0, max: 2, about: 'Bu koşuda ganimet %40 artar' }
};
const RARE = [1, 0.55, 0.28];

// ---------- Düşmanlar ----------
// share: can payı, bite: kayıp payı, loot: ganimet
export const FOES = {
    minion: { name: 'İskelet', speed: 1.7, r: 0.3, share: 1, bite: 1, loot: 1 },
    rogue: { name: 'Hançerci', speed: 3.7, r: 0.3, share: 0.75, bite: 1.4, loot: 2 },
    shield: { name: 'Kalkanlı', speed: 1.3, r: 0.42, share: 1.7, bite: 2, loot: 3 },
    bomber: { name: 'Fıçıcı', speed: 2.3, r: 0.34, share: 0.9, bite: 3.5, loot: 2 },
    sorcerer: { name: 'Büyücü', speed: 1.1, r: 0.34, share: 1.6, bite: 1, loot: 4 },
    brute: { name: 'Dev Savaşçı', speed: 1.05, r: 0.66, share: 6, bite: 6, loot: 8 },
    summoner: { name: 'Çağırıcı', speed: 0.8, r: 0.42, share: 3.5, bite: 2, loot: 8 },
    elite: { name: 'Altın Muhafız', speed: 1, r: 0.72, share: 9, bite: 8, loot: 30 }
};
export const BOSSES = {
    kolay: { name: 'Kemik Kral', body: 'warrior', moves: ['slam', 'slam', 'call', 'charge'], hp: 1 },
    orta: { name: 'Mezar Büyücüsü', body: 'sorcerer', moves: ['fan', 'slam', 'call', 'fan'], hp: 0.95 },
    zor: { name: 'Buz Lordu', body: 'warrior', moves: ['slam', 'sweep', 'charge', 'call', 'fan'], hp: 1 },
    usta: { name: 'Ateş İmparatoru', body: 'sorcerer', moves: ['fan', 'sweep', 'rain', 'call', 'slam'], hp: 1 }
};

// Yenilikler teker teker tanıtılır: genel bölüm numarası
const FROM = { minus: 2, altar: 2, crate: 3, rogue: 4, siege: 6, gift: 6, shoot: 7, shield: 8, times: 9, spikes: 11, bomber: 12, sorcerer: 14, saw: 16, guard: 17, brute: 18, roll: 19, divide: 21, elite: 22, summoner: 26, slide: 28, bad: 33 };
export const NEWS = {
    1: 'Parmağını sürükle, takımı yönlendir. Ateş kendiliğinden. Yoldaki altın paraları topla.',
    2: 'Kırmızı kapı askerini azaltır. Yol üstünde kart da seçeceksin.',
    3: 'Fıçıyı kırarsan içindeki askerler takıma katılır.',
    4: 'Kırmızı kapüşonlu hançerciler hızlı koşar.',
    5: 'Kemik Kral yolun sonunda. Kırmızı yanan şeritten kaç.',
    6: 'Pusu! Dalga bitene kadar yerinde savaşırsın. Sandıklardan silah çıkar.',
    7: 'Hedefli kapıya ateş et, sayısı artsın.',
    8: 'Kalkanlıların kalkanı önce kırılmalı. Balta kalkanı kolay kırar.',
    9: '×2 her zaman daha iyi değil. Asker sayına bak!',
    11: 'Dikenler inince geç.',
    12: 'Fıçıcıyı uzakta vur: patlar, yanındakileri de götürür.',
    14: 'Büyücüler uzaktan küre atar. Kürelerden kaç.',
    16: 'Testereye değme, yanından geç.',
    17: 'İyi kapıyı artık iskeletler koruyor. Değer mi, sen karar ver.',
    18: 'Dev savaşçı geliyor. Uzaktan erimezse ağır vurur.',
    19: 'Üstüne yuvarlanan fıçılardan kaç.',
    22: 'Altın Muhafız çok dayanıklı ama ganimeti büyük.',
    26: 'Çağırıcıyı önce indir, yoksa iskelet çıkarmayı sürdürür.',
    28: 'Kapılar artık yer değiştiriyor.',
    33: 'İki kapı da kötüyse az zararlı olanı seç.'
};

export function random(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const radiusOf = (n) => Math.min(1.35, 0.22 + 0.17 * Math.sqrt(n));

/** Kapıdan geçince asker sayısı */
export function through(n, side) {
    const v = Math.round(side.v);
    if (side.op === '+') return clamp(n + v, 0, MAX_MEN);
    if (side.op === '×') return Math.min(MAX_MEN, n * v);
    if (side.op === '÷') return Math.max(1, Math.floor(n / v));
    return n;
}

// ---------- Bölüm kurma ----------
/** ease: düşmanların kuvvet katsayısı (bölüm tablosundan). wave: sonsuz koşunun sıradaki parçası { men, boost, z, hard, boss, altar } */
export function buildLevel(tier, section, seed, ease = 1, wave = null) {
    const world = wave ? Math.min(3, Math.floor(wave.hard)) : TIERS.indexOf(tier), rng = random(seed), global = wave ? 1000 : world * PER_TIER + section;
    const hard = wave ? wave.hard : world + (section - 1) / (PER_TIER - 1), gear = expectedGear(global);
    const can = (what) => global >= FROM[what], fresh = (what) => global === FROM[what];
    const pick = (list) => list[Math.floor(rng() * list.length)];
    const boss = wave ? wave.boss : section % 5 === 0;
    const start = [6, 8, 10, 12][world];
    const strength = wave ? wave.boost : weaponBoost(gear.weapons.bow) * (1 + PERK.power * gear.perks.power);
    let men = wave ? wave.men : start * (1 + PERK.men * gear.perks.men), cards = 1;
    const base = WEAPONS.bow.rate * WEAPONS.bow.power, dps = () => men * base * strength * cards;
    const items = [], count = wave ? 6 : Math.min(11, 6 + Math.floor(section / 6) + world);
    let z = wave ? wave.z + 8 : 15, lastGrow = '', lastThreat = '';
    const unit = () => Math.max(1, Math.round(men));

    // Yoldaki altın paralar: bir şeritte dizi
    const coins = (at, x, n = 5) => items.push({ t: 'coins', z: at, x, n, got: 0 });
    const foe = (kind, x, dz, hp, bite) => ({ kind, x: clamp(x, -2.7, 2.7), dz, hp: Math.max(1, hp * FOES[kind].share), bite: Math.max(1, Math.round(bite * FOES[kind].bite)) });

    const gate = () => {
        const grow = men < 25 ? 0.4 + rng() * 0.3 : men < 60 ? 0.24 + rng() * 0.16 : 0.13 + rng() * 0.1;
        const kinds = ['two'];
        if (can('minus')) kinds.push('minus', 'minus');
        if (can('times') && men < 45) kinds.push('times', 'times');
        if (can('shoot')) kinds.push('shoot', 'shoot', 'shoot');
        if (can('bad') && men > 18 && lastGrow !== 'bad' && items.length > 2) kinds.push('bad');
        let kind = pick(kinds.filter(k => k !== lastGrow || k === 'two'));
        for (const k of ['minus', 'times', 'shoot', 'bad']) if (fresh(k) && !items.some(i => i.kind === k) && kinds.includes(k)) kind = k;
        lastGrow = kind;
        const n = unit(), big = Math.max(2, Math.ceil(n * grow));
        const sides = {
            two: () => [{ op: '+', v: big }, { op: '+', v: Math.max(1, Math.ceil(big * (0.3 + rng() * 0.25))) }],
            minus: () => [{ op: '+', v: big }, can('divide') && rng() < 0.4 ? { op: '÷', v: 2 } : { op: '+', v: -Math.max(1, Math.ceil(n * 0.4)) }],
            times: () => [{ op: '×', v: 2 }, { op: '+', v: Math.max(2, Math.round(n * (0.6 + rng() * 0.8))) }],
            shoot: () => {
                const low = -Math.max(2, Math.ceil(n * 0.35)), top = Math.ceil(n * (grow + 0.12)) + 1;
                return [{ op: '+', v: low, shoot: true, top, per: dps() * 1.7 / (top - low) }, { op: '+', v: Math.max(1, Math.ceil(n * 0.1)) }];
            },
            bad: () => [{ op: '+', v: -Math.max(2, Math.ceil(n * (0.12 + rng() * 0.16))) }, { op: '÷', v: 2 }]
        }[kind]();
        const good = kind === 'times' ? null : 0, best = Math.max(...sides.map(s => through(n, s.shoot ? { op: '+', v: s.top * 0.75 } : s)));
        const flip = rng() < 0.5;
        if (flip) sides.reverse();
        const side = flip ? 1 : -1;
        // İyi kapının önünde bekçiler: kestirme yol bedava değil
        const guarded = can('guard') && good !== null && kind !== 'shoot' && kind !== 'bad' && (fresh('guard') || rng() < 0.4 + world * 0.08);
        if (guarded) {
            const k = 3 + Math.floor(hard * 1.3), hp = dps() * (0.42 + 0.06 * hard) * ease / k;
            items.push({ t: 'horde', z: z - 3.6, list: Array.from({ length: k }, (_, i) => foe(can('shield') && i === 0 ? 'shield' : 'minion', side * 1.5 + ((i % 3) - 1) * 0.75, Math.floor(i / 3) * 0.9, hp, men * 0.3 / k)) });
        }
        items.push({ t: 'gate', kind, z, sides, slide: can('slide') && kind !== 'shoot' && !guarded && rng() < 0.25 + world * 0.08 ? 0.8 + rng() * 0.5 : 0 });
        if (!guarded && rng() < 0.45) coins(z + 3, pick([-1.9, 0, 1.9]));
        men = Math.max(1, men + (best - n) * 0.92);
    };
    const crates = () => {
        const hp = Math.max(3, dps() * 1.25), prize = Math.max(2, Math.ceil(men * (men < 40 ? 0.35 : 0.18))), side = pick([-1, 1]);
        items.push({ t: 'crate', z, x: side * 1.5, w: 1.1, hp, max: hp, men: prize });
        if (rng() < 0.55) coins(z - 1, -side * 1.7);
        men += prize * 0.85;
    };
    // Silah sandığı: içinden ne çıkacağı oyuncunun açtığı silahlara bağlıdır
    const gift = () => {
        const hp = Math.max(3, dps() * 1.05), side = pick([-1, 1]);
        items.push({ t: 'crate', gift: true, z, x: side * 1.5, w: 1.1, hp, max: hp, men: 0 });
        cards *= 1.1;
    };
    const mix = (n) => {
        const kinds = Array.from({ length: n }, () => can('rogue') && rng() < 0.15 + world * 0.05 ? 'rogue' : 'minion');
        const put = (kind, k) => { for (let i = 0; i < k; i++) kinds[Math.floor(rng() * n)] = kind; };
        if (can('shield') && (fresh('shield') || rng() < 0.55)) put('shield', 1 + Math.floor(rng() * (1.5 + hard)));
        if (can('bomber') && (fresh('bomber') || rng() < 0.4)) put('bomber', 1 + Math.floor(rng() * 1.8));
        if (can('sorcerer') && (fresh('sorcerer') || rng() < 0.42)) put('sorcerer', 1 + Math.floor(rng() * (0.8 + hard * 0.6)));
        if (can('brute') && (fresh('brute') || rng() < 0.32)) put('brute', 1 + Math.floor(rng() * (0.4 + hard * 0.5)));
        if (can('summoner') && (fresh('summoner') || rng() < 0.2)) put('summoner', 1);
        if (fresh('rogue')) kinds[0] = kinds[1] = kinds[2] = 'rogue';
        return kinds;
    };
    const group = (kinds, load, z0, wide = 2.8 + rng() * 2.2) => {
        const total = dps() * 1.72 * (0.5 + 0.09 * hard) * ease * load, shares = kinds.reduce((s, k) => s + FOES[k].share, 0), bites = kinds.reduce((s, k) => s + FOES[k].bite, 0);
        const bite = men * (0.55 + 0.14 * hard) * load / bites, cols = Math.max(3, Math.round(wide / 0.85)), middle = (rng() - 0.5) * (5.4 - wide);
        const back = { sorcerer: 2.6, summoner: 3 };
        return kinds.map((kind, i) => {
            const row = Math.floor(i / cols), inRow = Math.min(cols, kinds.length - row * cols);
            return foe(kind, middle + ((i % cols) - (inRow - 1) / 2) * (wide / cols) + (rng() - 0.5) * 0.25, z0 + row * 0.85 + rng() * 0.3 + (back[kind] || 0), total / shares, bite);
        });
    };
    const horde = (load = 1) => {
        items.push({ t: 'horde', z, list: group(mix(Math.round(clamp(6 + hard * 4 + rng() * 6, 6, 24))), load, 0) });
        men = Math.max(2, men * (0.94 - 0.02 * hard));
    };
    // Pusu: takım durur, dalgalar üst üste gelir
    const siege = () => {
        const waves = Math.min(4, 2 + Math.floor(hard * 0.8)), list = [];
        for (let w = 0; w < waves; w++) list.push({ after: w * (3.1 - 0.2 * hard), list: group(mix(Math.round(clamp(5 + hard * 3 + rng() * 5, 5, 18))), 0.72, 0, 4.6) });
        items.push({ t: 'siege', z, waves: list });
        men = Math.max(2, men * (0.92 - 0.02 * hard));
    };
    const elite = () => {
        const hp = dps() * 1.9 * (0.62 + 0.07 * hard) * ease / FOES.elite.share;
        items.push({ t: 'horde', z, list: [foe('elite', 0, 0, hp, men * 0.045)] });
    };
    const saws = () => {
        if (rng() < 0.65) items.push({ t: 'saw', z, x: 0, r: 0.8, amp: 2.1, turn: 1.2 + hard * 0.2, phase: rng() * 6.28 });
        else { const gap = pick([-1, 1]); items.push({ t: 'saw', z, x: -gap * 2, r: 0.8, amp: 0, turn: 0, phase: 0 }, { t: 'saw', z: z + (hard > 1 ? 5 : 0), x: hard > 1 ? gap * 2 : -gap * 0.6, r: 0.8, amp: 0, turn: 0, phase: 0 }); }
    };
    const spikes = () => { for (let i = 0; i < 1 + Math.floor(hard * 0.8); i++) items.push({ t: 'spikes', z: z + i * 5, x: pick([-1.5, 1.5]), w: 1.5, len: 3, phase: rng() * 2.4 }); };
    const rolls = () => { const free = Math.floor(rng() * 3); for (let k = 0; k < 2 + Math.floor(hard * 0.7); k++) { const lane = k ? (free + k) % 3 : (free + 1) % 3; items.push({ t: 'roll', z: z + 6 + k * 4.5, x: (lane - 1) * 2, r: 0.62, v: 3.4 + hard * 0.7 }); } };

    const altars = wave ? (wave.altar ? [1] : []) : !can('altar') ? [] : count < 7 ? [Math.floor(count / 2)] : [2, Math.floor(count * 0.66)];
    for (let i = 0; i < count; i++) {
        if (altars.includes(i)) { items.push({ t: 'altar', z: z - 6 }); cards *= 1.17; }
        if (i % 2 === 0) {
            if (can('gift') && !items.some(k => k.gift) && i > 1 && (fresh('gift') || rng() < 0.4)) { gift(); lastGrow = 'crate'; }
            else if (can('crate') && lastGrow !== 'crate' && i > 0 && (rng() < 0.28 || fresh('crate'))) { crates(); lastGrow = 'crate'; } else gate();
        } else {
            const kinds = ['horde', 'horde', 'horde'];
            if (can('siege') && !items.some(k => k.t === 'siege')) kinds.push('siege', 'siege');
            for (const k of ['saw', 'spikes', 'roll', 'elite']) if (can(k)) kinds.push(k);
            let kind = pick(kinds.filter(k => k === 'horde' || k !== lastThreat));
            if (i === 3) for (const k of ['siege', 'saw', 'spikes', 'roll', 'elite']) if (fresh(k)) kind = k;
            lastThreat = kind;
            ({ horde, siege, saw: saws, spikes, roll: rolls, elite })[kind]();
            // Tuzaktan sonra ya da ileri bölümlerde tuzakla birlikte düşman gelir
            if (['saw', 'spikes', 'roll'].includes(kind) && hard > 0.5) { z += hard > 1.6 ? 4 : 9; horde(0.75); }
            if (kind === 'elite') z += 3;
        }
        z += 13.5;
    }
    if (!boss) { horde(1.25); z += 14; }
    const lord = BOSSES[tier], bossHp = dps() * (10 + 1.6 * hard) * ease * lord.hp;
    return { tier, section, global, hard, start, items, end: z, boss: boss ? { hp: bossHp, max: bossHp, minions: Math.round(4 + hard * 1.5), hard, chip: men } : null, expect: Math.max(3, Math.round(men)) };
}

/** Sonsuz koşu: dalgalar koşarken kurulur, her dördüncüsünün sonunda dev vardır. Geçilen dalga sayısı rekordur. */
export const WAVE_BOSS = 4;
const waveHard = (n) => 0.35 + (n - 1) * 0.26;
export function endlessLevel(tier, seed, gear = EMPTY_GEAR) {
    const first = buildLevel(tier, 1, seed, 1, { men: 8 * (1 + PERK.men * (gear.perks.men || 0)), boost: 1, z: 6, hard: waveHard(1), boss: false, altar: true });
    return { ...first, start: 8, seed, endless: true, scale: (gearPower(gear) / 100) ** 0.6 };
}

// ---------- Oyunun durumu ----------
/** step() her çağrıda STEP kadar ilerletir; events çizim için biriken olaylardır. choice doluyken oyun kart seçimini bekler. */
export class Run {
    constructor(level, gear = EMPTY_GEAR, seed = 17) {
        if (level.endless) level = { ...level };       // parçalar eklendikçe değişir
        this.level = level;
        this.gear = gear;
        this.perk = (k) => PERK[k] * (gear.perks[k] || 0);
        this.saved = 0;
        const men = Math.max(level.start, Math.round(level.start * (1 + this.perk('men'))));
        Object.assign(this, { z: 0, x: 0, want: 0, men, time: 0, over: null, best: men, wave: 1, built: 1, from: 0, goal: level.end, cool: 0, shots: [], foes: [], orbs: [], events: [], lost: 0, kills: 0, loot: 0, still: 0, chill: 0, gifts: 0 });
        this.equip(gear.weapon, weaponBoost(gear.weapons[gear.weapon]));
        this.cards = {};
        this.choice = null;
        this.shield = 0;
        this.siege = null;
        this.items = level.items.map(i => ({ ...i, ...(i.sides && { sides: i.sides.map(s => ({ ...s })) }), done: false }));
        this.boss = null;
        this.nextId = 1;
        this.bleed = 0;
        this.rng = random(level.global * 7919 + seed);
    }
    equip(id, boost) { this.weapon = id; this.gun = WEAPONS[id]; this.boost = boost; }
    has(card) { return this.cards[card] || 0; }
    get rate() { return this.gun.rate * (1 + 0.18 * this.has('rate')); }
    get hit() { return this.gun.power * this.boost * (1 + this.perk('power')) * (1 + 0.22 * this.has('power')) * (1 + 0.15 * this.has('many')); }
    get dps() { return this.men * this.rate * this.hit * (1 + this.has('crit') / 3); }
    get r() { return radiusOf(this.men); }
    get lucky() { return (1 + this.perk('luck')) * (1 + 0.4 * this.has('loot')); }
    say(type, data) { this.events.push({ type, ...data }); }
    earn(n, x, z) { const v = n * this.lucky; this.loot += v; this.say('loot', { n: v, x, z }); }
    lose(n, why, x = this.x) {
        n = Math.min(this.men, Math.ceil(n));
        if (this.over || n <= 0) return;
        if (why !== 'gate') {
            // Zırhın payı birikir, tama ulaşınca asker kurtulur. Kapıda yazan sayı değişmez.
            this.saved += n * Math.min(0.75, this.perk('guard') + (this.gun.guard || 0));
            const back = Math.min(n, Math.floor(this.saved));
            this.saved -= back; n -= back;
            if (this.shield > 0 && n > 0) { const held = Math.min(this.shield, n); this.shield -= held; n -= held; this.say('shield', { left: this.shield }); }
        }
        if (n <= 0) return;
        this.men -= n;
        this.lost += n;
        this.say('lose', { n, why, x });
        if (this.men <= 0) {
            if (this.has('revive') && !this.revived) { this.revived = true; this.men = Math.max(3, Math.round(this.best * 0.35)); this.foes.forEach(f => { if (f.z - this.z < 6) f.z += 4; }); this.say('revive', {}); return; }
            this.over = 'lost';
            this.say('over', { won: false });
        }
    }
    gain(n, x = this.x) { this.men = Math.min(MAX_MEN, this.men + n); this.best = Math.max(this.best, this.men); this.say('gain', { n, x }); }
    // Kaybın kesirli kısmı birikir: testere altında her karede bir asker gitmez
    drain(perSecond, why, x) { this.bleed += perSecond * STEP; if (this.bleed >= 1) { const n = Math.floor(this.bleed); this.bleed -= n; this.lose(n, why, x); } }
    sawX(saw) { return saw.x + (saw.amp ? Math.sin(this.time * saw.turn + saw.phase) * saw.amp : 0); }
    slideX(gate) { return gate.slide ? Math.sin(this.time * gate.slide * 1.6 + gate.z) * 1.1 : 0; }
    spikesUp(s) { return (this.time + s.phase) % 2.6 < 1.3; }
    foe(kind, x, z, hp, bite, rise = false) {
        const guard = kind === 'shield' ? hp * 0.8 : 0;
        this.foes.push({ id: this.nextId++, kind, x, z, hp, max: hp, guard, wall: guard, bite, r: FOES[kind].r, awake: rise, clock: 1 + this.rng(), slow: 0, burn: 0, heat: 0, born: this.time, rise });
    }

    // ---------- Kart ----------
    offer() {
        const pool = Object.keys(CARDS).filter(k => this.has(k) < CARDS[k].max && !(k === 'pierce' && this.gun.blast)), out = [];
        while (out.length < 3 && pool.length) {
            const total = pool.reduce((s, k) => s + RARE[CARDS[k].rare], 0);
            let r = this.rng() * total, i = 0;
            while (i < pool.length - 1 && (r -= RARE[CARDS[pool[i]].rare]) > 0) i++;
            out.push(pool.splice(i, 1)[0]);
        }
        this.choice = out;
        this.say('altar', {});
    }
    choose(id) {
        if (!this.choice?.includes(id)) return;
        this.choice = null;
        this.cards[id] = this.has(id) + 1;
        if (id === 'shield') this.shield += Math.max(5, Math.ceil(this.men * 0.45));
        if (id === 'recruit') this.gain(Math.max(2, Math.ceil(this.men * 0.2)));
        this.say('card', { id });
    }

    step() {
        if (this.over || this.choice) return;
        const dt = STEP, level = this.level;
        this.time += dt;
        const room = ROAD - this.r * 0.75;
        this.want = clamp(this.want, -room, room);
        this.chill = Math.max(0, this.chill - dt);
        const steer = STEER * (this.chill > 0 ? 0.4 : 1);
        this.x = clamp(this.x + clamp(this.want - this.x, -steer * dt, steer * dt), -room, room);
        if (this.has('recruit') && Math.floor(this.time / 6 * this.has('recruit')) !== Math.floor((this.time - dt) / 6 * this.has('recruit'))) this.gain(Math.max(1, Math.round(this.men * 0.03)));
        const holding = this.boss || this.siege;
        this.still = holding ? this.still + dt : 0;
        if (!holding) {
            this.z += SPEED * dt;
            if (level.boss && this.z >= level.end - Math.min(10.5, this.gun.range * 0.82)) {
                this.boss = { ...level.boss, x: 0, z: level.end, clock: 2, warn: null, turn: 0, hit: 0, act: 'taunt', since: 0, rage: false };
                this.say('boss', {});
            } else if (!level.boss && this.z >= level.end && !level.endless) { this.win(); return; }
        }
        if (this.siege) this.hold(dt);
        this.shoot(dt);
        this.meet();
        this.fight(dt);
        this.fly(dt);
        if (this.boss && !this.over) this.duel(dt);
        if (level.endless && !this.boss && !this.over) this.travel();
    }
    travel() {
        const level = this.level;
        if (!level.boss && level.end - this.z < 45) {
            const n = ++this.built, next = buildLevel(level.tier, 1, level.seed + n * 101, 1, { men: Math.max(8, this.men), boost: level.scale * 1.1 ** (n + n * n / 22), z: level.end, hard: waveHard(n), boss: n % WAVE_BOSS === 0, altar: n % 2 === 1 });
            this.items = this.items.filter(i => i.z > this.z - 8).concat(next.items.map(i => ({ ...i, done: false })));
            Object.assign(level, { end: next.end, boss: next.boss });
            this.say('extend', {});
        }
        if (this.z >= this.goal) this.nextWave();
    }
    nextWave() { this.wave++; this.from = this.goal; this.goal = this.level.end; this.earn(12 + this.wave * 3, this.x, this.z); this.say('wave', { n: this.wave }); }
    win() { this.over = 'won'; this.say('over', { won: true }); }

    // ---------- Ateş ----------
    shoot(dt) {
        const gun = this.gun;
        this.cool -= dt;
        if (this.cool <= 0 && this.men > 0) {
            this.cool += 1 / this.rate;
            const n = Math.min(this.men, gun.shots + 3 * this.has('many')), wide = this.r * 0.92, hit = this.men * this.hit / n, crit = this.has('crit') / 6;
            for (let i = 0; i < n; i++) {
                const side = n === 1 ? 0 : i / (n - 1) * 2 - 1, big = crit && this.rng() < crit;
                this.shots.push({ x: this.x + side * wide, z: this.z + 0.5 + (1 - side * side) * this.r * 0.5, vx: side * 0.35, hit: hit * (big ? 3 : 1), full: hit, from: this.z, big, left: (gun.pierce || 0) + this.has('pierce'), seen: null, born: this.time });
            }
            this.say('fire', {});
        }
        const live = [];
        for (const s of this.shots) {
            s.z += gun.speed * dt;
            s.x += s.vx * dt;
            if (s.z - s.from > gun.range || Math.abs(s.x) > ROAD + 0.3) continue;
            if (this.strike(s)) live.push(s);
        }
        this.shots = live;
    }
    /** Düşmana hasar; kalkan önce kırılır. true: yıkıldı */
    hurt(f, amount, direct = true) {
        if (f.hp <= 0) return false;
        const gun = this.gun;
        if (f.guard > 0 && direct && gun.against) {
            f.guard -= amount * gun.against;
            this.say('hit', { x: f.x, z: f.z, foe: f, block: true });
            if (f.guard > 0) return false;
            f.guard = 0;
            this.say('crack', { x: f.x, z: f.z });
            return false;
        }
        f.hp -= amount;
        if (gun.slow) f.slow = gun.slow;
        if (this.has('burn') && direct) { f.burn = 2; f.heat = Math.max(f.heat, amount * 0.22 * this.has('burn')); }
        this.say('hit', { x: f.x, z: f.z, foe: f });
        if (f.hp >= 0.5) return false;
        this.fell(f);
        return true;
    }
    fell(f) {
        f.hp = 0;
        this.kills++;
        this.say('kill', { x: f.x, z: f.z, foe: f });
        this.earn(FOES[f.kind].loot * (0.3 + 0.1 * this.level.hard), f.x, f.z);
        if (f.kind === 'bomber') this.burst(f.x, f.z, 1.9, f.max * 2.2);
        else if (this.has('boom')) this.burst(f.x, f.z, 1.2, f.max * 0.4 * this.has('boom'), true);
        if (f.kind === 'elite') this.gain(Math.max(3, Math.ceil(this.men * 0.12)), f.x);
    }
    burst(x, z, r, amount, small = false) {
        this.say('blast', { x, z, r, small });
        for (const f of this.foes) if (f.hp > 0 && Math.hypot(f.x - x, f.z - z) < r + f.r) this.hurt(f, amount, false);
        const b = this.boss;
        if (b && b.hp > 0 && Math.hypot(b.x - x, b.z - z) < r + 1.2) this.wound(amount * 0.5);
    }
    wound(amount) {
        const b = this.boss;
        b.hp -= amount; b.hit = 0.12;
        if (!b.rage && b.hp < b.max * 0.5 && b.hp > 0) { b.rage = true; b.clock = Math.min(b.clock, 1.2); this.say('rage', {}); }
        if (b.hp < 0.5) {
            b.hp = 0;
            this.say('bossdown', { x: b.x, z: b.z });
            this.earn(30 + 14 * this.level.hard, b.x, b.z);
            if (this.level.endless) { this.boss = null; this.level.boss = null; this.foes = []; this.orbs = []; this.gain(Math.ceil(this.men * 0.25)); this.travel(); this.nextWave(); } else this.win();
        }
    }
    // Mermi değdiği yerde silahına göre davranır; false: mermi bitti
    strike(s) {
        const gun = this.gun;
        for (const i of this.items) {
            if (i.done || s.z < i.z || s.z > i.z + 0.7) continue;
            if (i.t === 'crate' && Math.abs(s.x - i.x) < i.w + gun.size) {
                i.hp -= s.hit;
                this.say('hit', { x: s.x, z: i.z, item: i });
                if (i.hp < 0.5) { i.done = true; this.say('break', { item: i }); if (i.gift) this.unpack(i); else { if (i.men) this.gain(i.men, i.x); this.earn(2, i.x, i.z); } }
                return false;
            }
            if (i.t === 'gate') {
                const off = this.slideX(i), side = i.sides[s.x < off ? 0 : 1];
                if (side.shoot && side.v < side.top) {
                    side.v = Math.min(side.top, side.v + s.hit / side.per);
                    this.say('hit', { x: s.x, z: i.z, item: i });
                    return false;
                }
            }
        }
        for (const f of this.foes) {
            if (f.hp <= 0 || Math.abs(s.z - f.z) > f.r + 0.25 || Math.abs(s.x - f.x) > f.r + gun.size || s.seen?.includes(f.id)) continue;
            if (gun.blast) {
                this.say('blast', { x: s.x, z: s.z, r: gun.blast, weapon: this.weapon });
                for (const o of this.foes) if (o.hp > 0 && (o === f || Math.hypot(o.x - s.x, o.z - s.z) < gun.blast + o.r * 0.5)) this.hurt(o, s.hit * (o === f ? 1 : 0.7));
                return false;
            }
            this.hurt(f, s.hit);
            if (gun.chain) {
                let from = f;
                const done = [f.id];
                for (let k = 0; k < gun.chain; k++) {
                    const to = this.foes.filter(o => o.hp > 0 && !done.includes(o.id) && Math.hypot(o.x - from.x, o.z - from.z) < 2.6).sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0];
                    if (!to) break;
                    this.say('chain', { a: [from.x, from.z], b: [to.x, to.z] });
                    done.push(to.id); this.hurt(to, s.hit * 0.6); from = to;
                }
            }
            if (s.left-- <= 0) return false;
            (s.seen ||= []).push(f.id);
        }
        const b = this.boss;
        if (b && b.hp > 0 && s.z > b.z - 0.9 && Math.abs(s.x - b.x) < 1.35 + gun.size) {
            this.say('hit', { x: s.x, z: b.z - 0.9, boss: true });
            if (gun.blast) this.say('blast', { x: s.x, z: b.z - 0.9, r: gun.blast, weapon: this.weapon });
            this.wound(s.hit * (gun.pierce ? 1.12 : 1) * (gun.chain ? 1.2 : 1) * (gun.blast ? 1.25 : 1));
            return false;
        }
        return true;
    }
    // Sandıktan açık silahlardan biri ya da sırada bekleyen silah (denemelik) çıkar; koşu boyunca %18 daha güçlüdür
    unpack(i) {
        const own = unlockedWeapons(this.gear.passed), next = Object.keys(WEAPONS)[own.length], pool = [...own, ...(next ? [next] : [])].filter(k => k !== this.weapon);
        const id = pool.length ? pool[Math.floor(this.rng() * pool.length)] : this.weapon, boost = Math.max(weaponBoost(this.gear.weapons[id]), weaponBoost(this.gear.weapons[this.gear.weapon]) * 0.95);
        this.gifts++;
        this.equip(id, boost * (1 + 0.18 * this.gifts));
        this.shots = [];
        this.cool = 0.2;
        this.earn(4, i.x, i.z);
        this.say('weapon', { id, x: i.x, trial: !own.includes(id) });
    }

    // ---------- Yoldaki şeyler ----------
    meet() {
        for (const i of this.items) {
            if (this.over || this.choice) return;
            const ahead = i.z - this.z;
            if (i.done && i.t !== 'coins') continue;
            if (i.t === 'horde') {
                if (ahead < 21) { i.done = true; i.list.forEach(f => this.foe(f.kind, f.x, i.z + f.dz, f.hp, f.bite)); }
            } else if (i.t === 'siege') {
                if (ahead <= 0) { i.done = true; this.siege = { item: i, time: 0, sent: 0 }; this.say('siege', { on: true }); }
            } else if (i.t === 'altar') {
                if (ahead <= 0) { i.done = true; this.offer(); }
            } else if (i.t === 'coins') {
                const k = i.got, at = i.z + k * 0.9;
                if (k < i.n && at <= this.z + 0.3) { i.got++; if (Math.abs(this.x - i.x) < this.r + 0.45) { i.mask = (i.mask || 0) | 1 << k; this.earn(1.2 + 0.4 * this.level.hard, i.x, at); this.say('coin', { x: i.x, z: at }); } }
            } else if (i.t === 'gate') {
                if (ahead <= 0) {
                    i.done = true;
                    const k = this.x < this.slideX(i) ? 0 : 1, side = i.sides[k], before = this.men, after = through(before, side);
                    i.taken = k;
                    if (after >= before) this.gain(after - before); else this.lose(before - after, 'gate');
                }
            } else if (i.t === 'crate') {
                if (ahead <= this.r * 0.6 && ahead > -1 && Math.abs(this.x - i.x) < i.w + this.r * 0.3) {
                    i.done = true;
                    this.say('break', { item: i });
                    this.lose(Math.max(1, this.men * 0.3 * Math.max(0.2, i.hp / i.max)), 'crate', i.x);
                }
            } else if (i.t === 'saw') {
                if (Math.abs(ahead) < i.r + this.r) {
                    const x = this.sawX(i), deep = i.r + this.r * 0.9 - Math.hypot(x - this.x, ahead);
                    if (deep > 0) this.drain((2 + this.men * 1.2) * Math.min(1, deep / i.r), 'saw', x);
                }
            } else if (i.t === 'spikes') {
                if (this.z > i.z - this.r * 0.5 && this.z < i.z + i.len && this.spikesUp(i)) {
                    const deep = i.w + this.r * 0.7 - Math.abs(this.x - i.x);
                    if (deep > 0) this.drain((2 + this.men * 1) * Math.min(1, deep), 'spikes', this.x);
                }
            } else if (i.t === 'roll') {
                if (ahead < VIEW + 3) i.z -= i.v * STEP;
                if (Math.hypot(i.x - this.x, i.z - this.z) < i.r + this.r * 0.8) { i.done = true; this.say('break', { item: i }); this.lose(1 + this.men * 0.2, 'roll', i.x); }
            }
        }
    }
    hold(dt) {
        const s = this.siege, waves = s.item.waves;
        s.time += dt;
        while (s.sent < waves.length && (s.time >= waves[s.sent].after || (!this.foes.some(f => f.hp > 0) && s.time > 0.4))) {
            waves[s.sent].list.forEach(f => this.foe(f.kind, f.x, this.z + 12.5 + f.dz, f.hp, f.bite, true));
            s.sent++;
        }
        const left = this.foes.some(f => f.hp > 0);
        if ((s.sent >= waves.length && !left) || s.time > 24) { this.siege = null; this.earn(8 + 4 * this.level.hard, this.x, this.z + 2); this.say('siege', { on: false }); }
    }
    fight(dt) {
        const live = [];
        for (const f of this.foes) {
            if (f.hp <= 0) continue;
            const far = f.z - this.z, kind = FOES[f.kind];
            if (far < -4) continue;
            if (far < VIEW) f.awake = true;
            if (f.burn > 0) { f.burn -= dt; f.hp -= f.heat * dt; if (f.hp < 0.5) { this.fell(f); continue; } }
            f.slow = Math.max(0, f.slow - dt);
            if (f.awake && !(f.rise && this.time - f.born < 0.7)) {
                const pace = f.slow > 0 ? 0.5 : 1, caster = f.kind === 'sorcerer' || f.kind === 'summoner', stay = caster && far < 10.5 && far > 1.5;
                if (!stay) f.z -= kind.speed * pace * dt;
                else f.z += (this.still ? 0 : SPEED * 0.72) * dt;             // büyücü geri çekilerek mesafesini korur
                if (f.kind === 'rogue') f.x = clamp(f.x + Math.sin(this.time * 4 + f.id) * 1.5 * dt, -2.75, 2.75);
                if (far < 9 && far > -0.5 && !caster) f.x += clamp(this.x - f.x, -1, 1) * 1.45 * pace * dt;
                if (caster && far < 14) {
                    f.clock -= dt * pace;
                    if (f.clock <= 0) {
                        if (f.kind === 'sorcerer') { f.clock = 2.6; this.orb(f.x, f.z - 0.4, this.x, 5.5 + this.level.hard * 0.5, 1 + this.men * 0.06); }
                        else { f.clock = 4.2; for (const dx of [-0.8, 0.8]) this.foe('minion', clamp(f.x + dx, -2.7, 2.7), f.z - 1.2, f.max * 0.16, Math.max(1, Math.round(f.bite * 0.4)), true); }
                        f.cast = this.time;
                        this.say('cast', { x: f.x, z: f.z, foe: f });
                    }
                }
            }
            if (Math.hypot(f.x - this.x, f.z - this.z) < this.r * 0.85 + f.r) {
                this.say('clash', { x: f.x, z: f.z, foe: f });
                if (f.kind === 'bomber') this.say('blast', { x: f.x, z: f.z, r: 1.6 });
                this.lose(Math.max(1, f.bite * Math.max(0.35, f.hp / f.max)), 'foe', f.x);
                if (this.over) return;
                continue;
            }
            live.push(f);
        }
        // hurt/fell sırasında eklenenler de kalsın
        this.foes = live.concat(this.foes.filter(f => f.hp > 0 && f.born === this.time && !live.includes(f)));
    }
    // ---------- Düşman küreleri ----------
    orb(x, z, tx, speed, bite, cold = false) { const t = Math.max(0.4, (z - this.z) / (speed + (this.still || this.boss ? 0 : SPEED))); this.orbs.push({ id: this.nextId++, x, z, vx: clamp((tx - x) / t, -4, 4), v: speed, bite, cold }); }
    fly(dt) {
        const live = [];
        for (const o of this.orbs) {
            o.z -= o.v * dt; o.x += o.vx * dt;
            if (o.z < this.z - 3 || Math.abs(o.x) > 5) continue;
            if (Math.hypot(o.x - this.x, o.z - this.z) < this.r * 0.8 + 0.26) {
                this.say('splash', { x: o.x, z: o.z, cold: o.cold });
                if (o.cold) this.chill = 1.4;
                this.lose(o.bite, 'orb', o.x);
                if (this.over) return;
                continue;
            }
            live.push(o);
        }
        this.orbs = live;
    }
    // ---------- Dev ----------
    duel(dt) {
        const b = this.boss, def = BOSSES[this.level.tier], hard = b.hard, quick = b.rage ? 0.72 : 1;
        b.hit = Math.max(0, b.hit - dt);
        b.since += dt;
        if (b.dash) {
            // Hücum: seçtiği şeritten takıma dalar, sonra yerine döner
            b.dash += dt;
            const p = b.dash / 0.95, reach = b.home - this.z - 0.6;
            b.z = b.home - Math.sin(Math.min(1, p) * Math.PI) * reach;
            b.x += clamp(b.lane * 2 - b.x, -7 * dt, 7 * dt);
            if (!b.bit && b.z - this.z < 1.6 && Math.abs(this.x - b.x) < 1.15 + this.r * 0.45) { b.bit = true; this.lose(2 + this.men * 0.28, 'slam', this.x); if (this.over) return; }
            if (p >= 1) { b.dash = 0; b.z = b.home; b.clock = 1.3 * quick; b.act = 'idle'; }
            return;
        }
        b.x += clamp(this.x * 0.45 - b.x, -0.6 * dt, 0.6 * dt);
        if (this.still > 40) this.drain(3 + this.men * 0.25, 'boss', this.x);     // çok uzarsa takım yorulur
        b.clock -= dt;
        if (b.clock > 0) return;
        if (b.warn) {
            const { move, lanes } = b.warn;
            b.warn = null;
            b.since = 0;
            if (move === 'charge') { Object.assign(b, { dash: 0.001, home: b.z, lane: lanes[0], bit: false, act: 'charge' }); this.say('charge', {}); return; }
            b.act = 'slam';
            this.say('slam', { lanes });
            for (const lane of lanes) if (Math.abs(this.x - lane * 2) < 1 + this.r * 0.4) { this.lose(1 + this.men * (0.24 + 0.02 * hard), 'slam'); break; }
            if (this.over) return;
            b.clock = (move === 'rain' && b.rain-- > 0 ? 0.25 : 1.35) * quick;
            if (move === 'rain' && b.rain >= 0) this.mark('slam', 0.85, 'rain');
            return;
        }
        const move = def.moves[b.turn++ % def.moves.length];
        b.since = 0;
        if (move === 'call') {
            const n = b.minions, hp = b.max / 160;
            for (let i = 0; i < n; i++) this.foe(b.rage && i % 3 === 0 ? 'rogue' : 'minion', -2.4 + 4.8 * i / Math.max(1, n - 1), this.z + 8.5 - (i % 2) * 0.7, hp, Math.max(1, Math.round(b.chip * 0.03)), true);
            b.act = 'call';
            this.say('call', {});
            b.clock = 1.9 * quick;
        } else if (move === 'fan') {
            const n = Math.min(7, 3 + Math.floor(hard) + (b.rage ? 1 : 0)), gap = Math.floor(this.rng() * n);
            for (let i = 0; i < n; i++) if (i !== gap || n < 4) this.orb(b.x, b.z - 0.8, -2.6 + 5.2 * i / (n - 1), 5.2 + hard * 0.4, 1 + this.men * 0.09, this.level.tier === 'zor');
            b.act = 'cast';
            this.say('cast', { x: b.x, z: b.z, boss: true });
            b.clock = 1.7 * quick;
        } else { if (move === 'rain') b.rain = 2; this.mark(move, (move === 'charge' ? 1.05 : 1.2) * (b.rage ? 0.85 : 1), move); }
    }
    // Vurulacak şeritleri kırmızı yakar: takımın bulunduğu şerit her zaman hedeftir
    mark(move, wait, kind) {
        const b = this.boss, own = clamp(Math.round(this.x / 2), -1, 1), rest = [-1, 0, 1].filter(l => l !== own);
        const lanes = move === 'sweep' || (b.hard > 1.2 && move === 'slam' && (b.rage || b.turn % 2)) ? [own, rest[Math.floor(this.rng() * 2)]] : [own];
        b.warn = { move: kind === 'rain' ? 'rain' : move, lanes };
        b.act = 'warn';
        b.since = 0;
        b.clock = wait;
        this.say('warn', { lanes });
    }
}

export function starsFor(men, target) { return men >= target ? 3 : men >= target * 0.5 ? 2 : 1; }
/** Bölüm sonu ganimeti: koşuda toplanan + bitirme payı; ilk geçişte iki katı daha */
export const winLoot = (global, first) => Math.round((22 + global * 1.1) * (first ? 3 : 1));

// ---------- Sınama oyuncusu ----------
/** skill 1: hep doğru karar; 0: kapıları rastgele seçer, tuzaktan kaçmaz */
export function autopilot(run, skill = 1, rng = random(5)) {
    let choice = null;
    const care = () => skill > rng() * 0.9 + 0.1;
    const like = { power: 9, rate: 8, many: 7, crit: 7, boom: 6, recruit: 6, shield: 6, burn: 5, revive: 6, pierce: 5, loot: 1 };
    return () => {
        if (run.choice) { run.choose(rng() < skill ? [...run.choice].sort((a, b) => like[b] - like[a])[0] : run.choice[Math.floor(rng() * run.choice.length)]); return; }
        const room = ROAD - run.r * 0.75;
        // Küre ve fıçıdan kaçış en önceliklidir
        const threat = [...run.orbs.map(o => ({ x: o.x + o.vx * Math.max(0, (o.z - run.z) / (o.v + (run.still ? 0 : SPEED))), z: o.z, r: 0.35 })), ...run.items.filter(i => i.t === 'roll' && !i.done).map(i => ({ x: i.x, z: i.z, r: i.r + 0.15 }))].filter(o => o.z - run.z < 5.5 && o.z > run.z - 0.5);
        const b = run.boss;
        const safe = (wish) => {
            if (!threat.length || !care()) return wish;
            const lanes = b?.warn ? [-2.2, 0, 2.2].filter((_, k) => !b.warn.lanes.includes(k - 1)) : [-room, -room / 2, 0, room / 2, room];
            const cost = (x) => threat.reduce((s, o) => s + Math.max(0, o.r + run.r * 0.85 + 0.1 - Math.abs(o.x - x)) * 6, 0) + Math.abs(x - wish) * 0.4 + Math.abs(x - run.x) * 0.2;
            return [...lanes, wish].filter(x => !b?.warn || lanes.includes(x)).sort((p, q) => cost(p) - cost(q))[0];
        };
        const upcoming = run.items.filter(i => !i.done && ['gate', 'crate', 'saw', 'spikes'].includes(i.t) && i.z + (i.len || 0.8) > run.z - run.r).sort((a, c) => a.z - c.z);
        const next = upcoming[0], foes = run.foes.filter(f => f.z - run.z < run.gun.range && f.z > run.z - 0.5).sort((a, c) => a.z - c.z), near = foes[0], gap = next && !run.siege ? next.z - run.z : 99;
        if (b) {
            if (b.warn && care()) { const free = [-1, 0, 1].filter(l => !b.warn.lanes.includes(l)).sort((p, q) => Math.abs(p * 2 - run.x) - Math.abs(q * 2 - run.x))[0]; run.want = safe(free * 2.2); }
            else run.want = safe(near && near.z - run.z < 6 ? near.x : clamp(run.x, b.x - 0.9, b.x + 0.9));
            return;
        }
        if (near && (near.z - run.z < gap || gap > 9)) { run.want = safe(near.x); if (!next || gap > 4) return; }
        if (!next || gap > 13) { run.want = safe(run.want); return; }
        if (next.t === 'gate') {
            if (choice?.item !== next) {
                const worth = (s) => s.shoot ? through(run.men, { op: '+', v: s.top * 0.75 }) : through(run.men, s), good = worth(next.sides[0]) >= worth(next.sides[1]) ? 0 : 1;
                choice = { item: next, side: rng() < 0.5 + skill * 0.5 ? good : 1 - good };
            }
            run.want = safe(run.slideX(next) + (choice.side ? 1.5 : -1.5));
        } else if (next.t === 'crate') {
            const time = Math.max(0.1, (gap - 0.5) / SPEED);
            run.want = safe(next.hp < run.dps * time * 0.8 && skill > 0.2 ? next.x : -next.x * 1.4);
        } else if (gap < 6 && care()) {
            if (next.t === 'saw') { const later = next.amp ? next.x + Math.sin((run.time + gap / SPEED) * next.turn + next.phase) * next.amp : run.sawX(next); run.want = safe(later > 0 ? -2.6 : 2.6); }
            else run.want = safe(-next.x * 1.4);
        }
    };
}
export function simulate(level, skill, seed = 5, gear = EMPTY_GEAR) {
    const run = new Run(level, gear, seed), pilot = autopilot(run, skill, random(seed));
    // Dikkatli oyuncu saniyede 10, dalgın oyuncu 4 kez karar değiştirir
    const every = Math.round(6 + (1 - skill) * 9);
    for (let i = 0; i < 60 * (level.endless ? 900 : 240) && !run.over; i++) { if (i % every === 0 || run.choice) pilot(); run.step(); run.events.length = 0; }
    return run;
}
