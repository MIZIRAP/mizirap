// Takım Koşusu bölümlerini ayarlar: her bölüm için denenen tohumlardan, dikkatli oyuncunun geçtiği ve zorluğu hedefe en yakın olanı seçer.
// squad-core.js kuralları değişirse yeniden çalıştır: node scripts/squad-tune.mjs kolay orta zor usta > squad-levels.js satırları
import { buildLevel, simulate, TIERS, PER_TIER } from '../squad-core.js';
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
for (const tier of process.argv.slice(2)) {
    const world = TIERS.indexOf(tier), out = [];
    for (let s = 1; s <= PER_TIER; s++) {
        const p = (s - 1) / (PER_TIER - 1), wantMid = [0.97, 0.88, 0.78, 0.66][world] - 0.1 * p, wantBad = Math.max(0.05, [0.7, 0.4, 0.25, 0.15][world] - 0.2 * p);
        let best = null;
        for (let k = 0; k < 9; k++) {
            const seed = (world + 1) * 10000 + s * 100 + k, ease = [1, 0.92, 1.08][k % 3], level = buildLevel(tier, s, seed, ease);
            const good = [[1, 1], [0.95, 2], [0.95, 3]].map(([skill, n]) => simulate(level, skill, n));
            if (good.some(r => r.over !== 'won') || good[0].men < level.expect * 0.55 || good[0].men < 8) continue;
            const mid = mean([1, 2, 3, 4, 5, 6].map(n => Number(simulate(level, 0.6, n).over === 'won'))), bad = mean([1, 2, 3, 4, 5].map(n => Number(simulate(level, 0, n).over === 'won')));
            const off = Math.abs(mid - wantMid) * 2 + Math.abs(bad - wantBad);
            if (!best || off < best.off) best = { off, seed, ease, mid, bad, target: Math.max(5, Math.round(mean(good.map(r => r.men)) * 0.78)), time: good[0].time };
        }
        if (!best) { console.error(tier, s, 'BULUNAMADI'); continue; }
        console.error(tier, s, best.mid.toFixed(2), best.bad.toFixed(2), best.target, best.time.toFixed(0));
        out.push(`${best.seed}:${Math.round(best.ease * 100)}:${best.target}`);
    }
    console.log(`    ${tier}: '${out.join(' ')}',`);
}
