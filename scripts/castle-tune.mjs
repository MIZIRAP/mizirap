// Kale Nöbeti bölümlerinin zorluğunu ayarlar: deneme oyuncusunun kaleyi hâlâ sağlam bıraktığı en yüksek düşman canını bulur,
// insana pay bırakacak kadar düşürür ve castle-levels.js dosyasını yazar. Kurallar değişince: node scripts/castle-tune.mjs
import { writeFileSync } from 'node:fs';
import { TIERS, PER_TIER, buildLevel, simulate } from '../castle-core.js';

const SEEDS = [3, 11, 27, 58], EASE = { kolay: [0.55, 0.74], orta: [0.7, 0.8], zor: [0.8, 0.88], usta: [0.86, 0.94] };
const good = (level, hard) => { level.hard = hard; return SEEDS.filter(seed => simulate(level, seed).hp >= 17).length >= 3; };
const lines = [];
for (const tier of TIERS) {
    const list = [];
    for (let section = 1; section <= PER_TIER; section++) {
        const level = buildLevel(tier, section);
        let low = 0.1, high = 3;
        for (let i = 0; i < 8; i++) { const mid = Math.sqrt(low * high); if (good(level, mid)) low = mid; else high = mid; }
        const [a, b] = EASE[tier]; let hard = low * (a + (b - a) * (section - 1) / (PER_TIER - 1));
        // Seçilen zorlukta her deneme kazanılmalı
        while (!SEEDS.every(seed => { level.hard = hard; return simulate(level, seed).won; })) hard *= 0.95;
        level.hard = hard;
        const slow = simulate(level, 5, { slow: 1.1 });
        console.log(tier, section, 'sınır', low.toFixed(2), 'seçilen', hard.toFixed(2), 'ağır oyuncu', slow.won ? 'kazandı' : 'kaybetti', slow.hp, 'düşüş', slow.falls, Math.round(slow.time) + ' sn');
        list.push(Math.round(hard * 100));
    }
    lines.push(`    ${tier}: '${list.join(' ')}'`);
}
writeFileSync(new URL('../castle-levels.js', import.meta.url), `// Kale Nöbeti bölümlerinin düşman canı çarpanı (yüzde). scripts/castle-tune.mjs üretir, elle değiştirme.\nexport const LEVELS = {\n${lines.join(',\n')}\n};\n`);
