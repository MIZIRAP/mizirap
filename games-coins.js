// Oyunlar ortak altın kumbarası: bütün fiyatlar ve kazanç katsayıları yalnızca buradadır.
// Kumbara = START_COINS + progress.coins (Firestore'a başlangıç 30'u ayrıca yazılmaz).

export const START_COINS = 30;

export const HINT_COST = {
    kolay: 4,
    orta: 6,
    zor: 8,
    usta: 10,
    uzman: 10
};

export const STAR_SHARE = {
    1: 0.5,
    2: 1,
    3: 1.5
};

// Uzunluk katsayısı: varsayılan 1; oyun ya da oyun-seviye bazlı geçersiz kılınabilir
const LENGTH_BY_GAME = {
    sudoku: 3,
    batak: 3,
    n2048: 3,
    solitaire: 2
};

const LENGTH_BY_ID = {
    'kelime-gunluk': 2,
    'nonogram-orta': 2,
    'nonogram-zor': 2,
    'mines-orta': 2,
    'mines-zor': 2,
    'memory-kolay': 0.5
};

export const tierOf = (level) => level === 'gunluk' ? 'orta' : String(level || '').split('-').at(-1);

export const hintCost = (level) => HINT_COST[tierOf(level)] ?? HINT_COST.orta;

export const lengthFactor = (kind, level) => LENGTH_BY_ID[`${kind}-${level}`] ?? LENGTH_BY_GAME[kind] ?? 1;

export function winCoins(kind, level, stars) {
    const share = STAR_SHARE[stars];
    if (!share) return 0;
    return Math.round(hintCost(level) * share * lengthFactor(kind, level));
}

// Takım Koşusu'nun kalıcı geliştirmeleri: her düzey bir öncekinden pahalıdır (progress.squad = { men, power, guard })
export const PERK_COST = [10, 20, 35, 55, 80];
export const PERKS = {
    men: { name: 'Kalabalık takım', icon: 'group', about: 'Başlangıçta %12 fazla asker' },
    power: { name: 'Güçlü mermi', icon: 'bolt', about: 'Mermiler %4 daha etkili' },
    guard: { name: 'Zırh', icon: 'security', about: 'Kayıplar %5 daha az' }
};
export const perkLevel = (perks, kind) => Math.min(PERK_COST.length, Math.max(0, Math.floor(Number(perks?.[kind]) || 0)));

export const coinBalance = (delta) => Math.max(0, START_COINS + (Number(delta) || 0));

export const insufficientCoinsText = (cost, have) =>
    `İpucu ${cost} altın, kumbaranda ${have} var. Oyun kazanarak biriktirebilirsin.`;

export const hintButtonHtml = (cost) =>
    `<span class="gm-hint-top"><span class="material-symbols-rounded" aria-hidden="true">lightbulb</span><span class="gm-cost"><span class="material-symbols-rounded gm-coin-ic" aria-hidden="true">paid</span>${cost}</span></span><span>İpucu</span>`;
