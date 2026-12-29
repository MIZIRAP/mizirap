// Takım Koşusu bölümlerini ayarlar: her bölüm için beklenen donanımla, dikkatli oyuncunun geçtiği ve orta oyuncunun zorlandığı tohumu ve düşman kuvvetini arar.
// squad-core.js kuralları değişirse yeniden çalıştır: node scripts/squad-tune.mjs kolay orta zor usta > squad-levels.js satırları
import { buildLevel, simulate, expectedGear, TIERS, PER_TIER } from '../squad-core.js';
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
// Orta oyuncunun ilk denemede geçme oranı: ilk bölümler öğretir, sonra her dünya zorlaşır
const want = (world, s) => world === 0 && s <= 3 ? 0.95 : [0.82, 0.64, 0.54, 0.45][world] - [0.24, 0.14, 0.14, 0.15][world] * (s - 1) / (PER_TIER - 1);
for (const tier of process.argv.slice(2)) {
    const world = TIERS.indexOf(tier), out = [];
    for (let s = 1; s <= PER_TIER; s++) {
        const global = world * PER_TIER + s, gear = expectedGear(global), goal = want(world, s);
        let best = null;
        for (let k = 0; k < 4; k++) {
            const seed = (world + 1) * 10000 + s * 100 + k;
            let lo = 0.6, hi = 2.6;
            for (let step = 0; step < 6; step++) {
                const ease = (lo + hi) / 2, level = buildLevel(tier, s, seed, ease), mid = mean(Array.from({ length: 14 }, (_, n) => Number(simulate(level, 0.55, n + 1, gear).over === 'won')));
                const good = [1, 2, 3, 4, 5, 6].map(n => simulate(level, 1, n, gear)), wins = good.filter(r => r.over === 'won');
                if (wins.length >= 5) {
                    const off = Math.abs(mid - goal);
                    if (!best || off < best.off - 0.02) best = { off, seed, ease, mid, target: Math.max(4, Math.round(mean(wins.map(r => r.men)) * 0.85)), time: good[0].time };
                }
                if (mid > goal && wins.length >= 5) lo = ease; else hi = ease;
            }
        }
        if (!best) { console.error(tier, s, 'BULUNAMADI'); continue; }
        console.error(tier, s, 'hedef', goal.toFixed(2), 'orta', best.mid.toFixed(2), 'kuvvet', best.ease.toFixed(2), 'asker', best.target, best.time.toFixed(0) + ' sn');
        out.push(`${best.seed}:${Math.round(best.ease * 100)}:${best.target}`);
    }
    console.log(`    ${tier}: '${out.join(' ')}',`);
}
