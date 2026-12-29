// Takım Koşusu'nun kuralları: bölüm kurma ve oyunun işleyişi. DOM ve çizim yok; game-squad.js çizer, aynı dosya bölümleri sınamak için de çalışır.
// Yol x ekseninde -3..3, ileri yön +z. Takım kendi koşar, oyuncu yalnızca x'i belirler.

export const ROAD = 3;
export const RANGE = 13;
export const SPEED = 5.4;
export const STEP = 1 / 60;
export const PER_TIER = 30;
export const MAX_MEN = 999;
const STEER = 9;                // yana en çok hız
const SHOT_SPEED = 24;
const MAX_SHOTS = 12;           // bir yaylımdaki mermi; asker çoksa mermi başına hasar büyür
const BOSS_GAP = 11;

export const TIERS = ['kolay', 'orta', 'zor', 'usta'];
export const GUNS = [
    { name: 'Tabanca', rate: 3, power: 1 },
    { name: 'Tüfek', rate: 4.2, power: 1.25 },
    { name: 'Makineli', rate: 6, power: 1.5 },
    { name: 'Lazer', rate: 7, power: 2.2 },
    { name: 'Plazma', rate: 7.5, power: 3.1 }
];
// Düşmanlar: hız, yarıçap, can payı
export const FOES = {
    walker: { speed: 1.6, r: 0.3, share: 1, bite: 1 },
    runner: { speed: 3.6, r: 0.26, share: 0.6, bite: 1 },
    brute: { speed: 1.1, r: 0.55, share: 5, bite: 4 }
};
// Yenilikler teker teker tanıtılır: genel bölüm numarası
const FROM = { minus: 2, times: 3, crate: 4, gun: 6, saw: 8, shoot: 11, spikes: 14, runner: 17, brute: 21, wall: 24, slide: 31, divide: 33, power: 36, bad: 41 };
export const NEWS = {
    1: 'Parmağını sürükle, takımı yönlendir. Ateş kendiliğinden.',
    2: 'Kırmızı kapılar askerini azaltır.',
    3: '×2 her zaman daha iyi değil. Asker sayına bak!',
    4: 'Sandığı kırarsan içindeki takıma katılır.',
    5: 'Dev geliyor! Kırmızı yanan şeritten kaç.',
    6: 'Mor kapı silahını güçlendirir.',
    8: 'Testereye değme, yanından geç.',
    11: 'Hedefli kapıya ateş et, sayısı artsın.',
    14: 'Dikenler inince geç.',
    17: 'Kırmızı düşmanlar hızlı koşar.',
    21: 'İri düşmanlar çok dayanıklı.',
    24: 'Duvarda bir varil seç ve kır.',
    31: 'Kapılar artık yer değiştiriyor.',
    36: 'Güç kapısı mermileri kuvvetlendirir.',
    41: 'İki kapı da kötüyse az zararlı olanı seç.'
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
export const radiusOf = (n) => Math.min(1.25, 0.2 + 0.155 * Math.sqrt(n));

/** Kapıdan geçince asker sayısı */
export function through(n, side) {
    const v = Math.round(side.v);
    if (side.op === '+') return clamp(n + v, 0, MAX_MEN);
    if (side.op === '×') return Math.min(MAX_MEN, n * v);
    if (side.op === '÷') return Math.max(1, Math.floor(n / v));
    return n;
}

// Altınla alınan kalıcı geliştirmeler: düzey başına etki (fiyatlar games-coins.js)
export const PERK = { men: 0.12, power: 0.04, guard: 0.05 };

/** Bölümü kurar. ease: düşmanların kuvvet katsayısı (bölüm tablosundan). wave: sonsuz koşunun sıradaki parçası { men, gun, power, z, hard, boss } */
export function buildLevel(tier, section, seed, ease = 1, wave = null) {
    const world = wave ? Math.min(3, Math.floor(wave.hard)) : TIERS.indexOf(tier), rng = random(seed), global = wave ? 1000 : world * PER_TIER + section;
    const hard = wave ? wave.hard : world + (section - 1) / (PER_TIER - 1);
    const can = (what) => global >= FROM[what];
    const pick = (list) => list[Math.floor(rng() * list.length)];
    const boss = wave ? wave.boss : section % 5 === 0, decade = wave ? 0 : Math.floor((section - 1) / 10);
    const start = wave ? wave.men : [3, 5, 8, 12][world] + decade * (world + 1);
    let men = start, gun = wave ? wave.gun : [0, 0, 1, 1][world], power = wave ? wave.power : 1, guns = wave ? 1 : world > 1 ? 2 : 1;
    const firstGun = gun;
    const dps = () => men * GUNS[gun].rate * GUNS[gun].power * power;
    const items = [], count = wave ? 6 : 8 + world + decade;
    let z = wave ? wave.z + 8 : 15, lastGrow = '', lastThreat = '';

    const gate = () => {
        const grow = men < 30 ? 0.6 + rng() * 0.4 : men < 90 ? 0.38 + rng() * 0.25 : 0.2 + rng() * 0.15;
        const kinds = ['two'];
        if (can('minus')) kinds.push('minus', 'minus');
        if (can('times') && men < 80) kinds.push('times', 'times');
        if (can('gun') && guns > 0 && gun < GUNS.length - 1 && items.length > 1) kinds.push('gun', 'gun', 'gun');
        if (can('shoot')) kinds.push('shoot', 'shoot');
        if (can('power') && power < 1.5) kinds.push('power');
        if (can('bad') && men > 20 && lastGrow !== 'bad' && items.length > 2) kinds.push('bad');
        let kind = pick(kinds.filter(k => k !== lastGrow || k === 'two'));
        // Yeni gelen kapı kendi bölümünde mutlaka görünsün
        for (const k of ['minus', 'times', 'gun', 'shoot', 'power', 'bad']) if (global === FROM[k] && !items.some(i => i.kind === k) && kinds.includes(k)) kind = k;
        lastGrow = kind;
        const big = Math.max(2, Math.ceil(men * grow));
        const sides = {
            two: () => [{ op: '+', v: big }, { op: '+', v: Math.max(1, Math.ceil(big * (0.35 + rng() * 0.3))) }],
            minus: () => [{ op: '+', v: big }, can('divide') && rng() < 0.4 ? { op: '÷', v: 2 } : { op: '+', v: -Math.max(1, Math.ceil(men * 0.35)) }],
            times: () => [{ op: '×', v: 2 }, { op: '+', v: Math.max(2, Math.round(men * (0.55 + rng() * 0.95))) }],
            gun: () => [{ op: 'gun', v: 1 }, { op: '+', v: Math.max(1, Math.ceil(big * 0.5)) }],
            power: () => [{ op: 'power', v: 25 }, { op: '+', v: Math.max(1, Math.ceil(big * 0.4)) }],
            shoot: () => {
                const low = -Math.max(2, Math.ceil(men * 0.3)), top = Math.ceil(men * (grow + 0.15)) + 1;
                return [{ op: '+', v: low, shoot: true, top, per: dps() * 1.5 / (top - low) }, { op: '+', v: Math.max(1, Math.ceil(men * 0.15)) }];
            },
            bad: () => [{ op: '+', v: -Math.max(2, Math.ceil(men * (0.12 + rng() * 0.2))) }, { op: '÷', v: 2 }]
        }[kind]();
        const best = Math.max(...sides.filter(s => s.op === '+' || s.op === '×' || s.op === '÷').map(s => through(men, s.shoot ? { op: '+', v: s.top * 0.8 } : s)));
        if (rng() < 0.5) sides.reverse();
        items.push({ t: 'gate', kind, z, sides, slide: can('slide') && kind !== 'shoot' && rng() < 0.3 + world * 0.08 ? 0.8 + rng() * 0.5 : 0 });
        if (kind === 'gun') { gun++; guns--; } else if (kind === 'power') power *= 1.25; else men = Math.max(1, best);
    };
    const crates = () => {
        const hp = Math.max(3, Math.round(dps() * 1.45)), prize = Math.max(2, Math.ceil(men * (men < 60 ? 0.5 : 0.25)));
        const side = rng() < 0.5 ? -1 : 1;
        items.push({ t: 'crate', z, x: side * 1.5, w: 1.3, hp, max: hp, men: prize });
        if (rng() < 0.55) items.push({ t: 'crate', z, x: -side * 1.5, w: 1.3, hp: Math.max(2, Math.round(hp * 0.45)), max: Math.max(2, Math.round(hp * 0.45)), men: Math.max(1, Math.ceil(prize * 0.35)) });
        men += Math.round(prize * 0.9);
    };
    const horde = (load = 1) => {
        const n = Math.round(clamp(5 + hard * 4 + rng() * 6, 5, 28)), kinds = [];
        for (let i = 0; i < n; i++) kinds.push(can('runner') && rng() < 0.16 + world * 0.05 ? 'runner' : 'walker');
        if (can('brute') && (rng() < 0.45 || global === FROM.brute)) for (let i = 0; i < 1 + Math.floor(rng() * (world + 1)); i++) kinds[Math.floor(rng() * n)] = 'brute';
        if (global === FROM.runner) kinds[0] = kinds[1] = 'runner';
        const total = dps() * (RANGE - 1) / (SPEED + 1.8) * (0.34 + 0.075 * hard) * ease * load;
        const shares = kinds.reduce((s, k) => s + FOES[k].share, 0), bites = kinds.reduce((s, k) => s + FOES[k].bite, 0);
        const bite = men * (0.4 + 0.12 * hard) / bites, wide = 2.6 + rng() * 2, cols = Math.max(3, Math.round(wide / 0.85));
        const middle = (rng() - 0.5) * (5.2 - wide);
        const list = kinds.map((kind, i) => {
            const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols);
            return { kind, x: clamp(middle + ((i % cols) - (inRow - 1) / 2) * (wide / cols) + (rng() - 0.5) * 0.25, -2.7, 2.7), dz: row * 0.85 + rng() * 0.3,
                hp: Math.max(1, Math.round(total * FOES[kind].share / shares)), bite: Math.max(1, Math.round(bite * FOES[kind].bite)) };
        });
        items.push({ t: 'horde', z, list });
        men = Math.max(2, Math.round(men * (0.97 - 0.015 * hard)));
    };
    const saws = () => {
        const moving = global > FROM.saw + 2 && rng() < 0.65;
        if (moving) items.push({ t: 'saw', z, x: 0, r: 0.75, amp: 2.1, turn: 1.1 + hard * 0.16, phase: rng() * 6.28 });
        else {
            const gap = pick([-1, 1]);
            items.push({ t: 'saw', z, x: -gap * 2.1, r: 0.75, amp: 0, turn: 0, phase: 0 }, { t: 'saw', z: z + (hard > 1 ? 5 : 0), x: hard > 1 ? gap * 2.1 : -gap * 0.7, r: 0.75, amp: 0, turn: 0, phase: 0 });
        }
    };
    const spikes = () => items.push({ t: 'spikes', z, x: pick([-1.5, 1.5]), w: 1.5, len: 2.6, phase: rng() * 2.4 }, ...(hard > 1.5 ? [{ t: 'spikes', z: z + 5, x: pick([-1.5, 1.5]), w: 1.5, len: 2.6, phase: rng() * 2.4 }] : []));
    const wall = () => {
        const hp = Math.max(3, Math.round(dps() * (0.75 + 0.06 * hard) * ease)), lucky = Math.floor(rng() * 3);
        [-2, 0, 2].forEach((x, i) => { const h = Math.round(hp * (i === lucky ? 1.25 : 0.8 + rng() * 0.25)); items.push({ t: 'crate', wall: true, z, x, w: 0.98, hp: h, max: h, men: i === lucky ? Math.max(2, Math.ceil(men * 0.25)) : 0 }); });
        men += Math.ceil(men * 0.15);
    };

    for (let i = 0; i < count; i++) {
        if (i % 2 === 0) {
            if (can('crate') && lastGrow !== 'crate' && i > 0 && (rng() < 0.28 || global === FROM.crate)) { crates(); lastGrow = 'crate'; } else gate();
        } else {
            const kinds = ['horde', 'horde', 'horde'];
            if (can('saw')) kinds.push('saws');
            if (can('spikes')) kinds.push('spikes');
            if (can('wall')) kinds.push('wall');
            let kind = pick(kinds.filter(k => k === 'horde' || k !== lastThreat));
            if (i === 3) for (const [k, f] of [['saws', 'saw'], ['spikes', 'spikes'], ['wall', 'wall']]) if (global === FROM[f]) kind = k;
            lastThreat = kind;
            if (kind === 'horde') horde(); else if (kind === 'saws') saws(); else if (kind === 'spikes') spikes(); else wall();
            if ((kind === 'saws' || kind === 'spikes') && hard > 0.8) { z += 9; horde(0.7); }
        }
        z += 14;
    }
    if (!boss) { horde(1.12); z += 13; }
    const bossHp = Math.round(dps() * (9.5 + 1.1 * hard) * ease);
    return { tier, section, global, hard, start, gun: firstGun, items, end: z, boss: boss ? { hp: bossHp, max: bossHp, minions: Math.round(4 + hard * 2), lanes: hard > 2 ? 2 : 1 } : null, expect: men };
}

/** Sonsuz koşu: dalgalar koşarken kurulur, her dördüncüsünün sonunda dev vardır. Geçilen dalga sayısı rekordur. */
export const WAVE_BOSS = 4;
const waveHard = (n) => 0.3 + (n - 1) * 0.3;
export function endlessLevel(tier, seed) {
    const first = buildLevel(tier, 1, seed, 1, { men: 6, gun: 0, power: 1, z: 6, hard: waveHard(1), boss: false });
    return { ...first, seed, endless: true };
}

/** Oyunun durumu. step() her çağrıda STEP kadar ilerletir; events çizim için biriken olaylardır. */
export class Run {
    constructor(level, perks = {}) {
        if (level.endless) level = { ...level };       // parçalar eklendikçe değişir
        this.level = level;
        this.boost = 1 + PERK.power * (perks.power || 0);
        this.guard = PERK.guard * (perks.guard || 0);
        this.saved = 0;
        const men = level.start + (perks.men ? Math.max(perks.men, Math.round(level.start * PERK.men * perks.men)) : 0);
        Object.assign(this, { z: 0, x: 0, want: 0, men, gun: level.gun, power: this.boost, time: 0, over: null, best: men, wave: 1, built: 1, from: 0, goal: level.end, cool: 0, shots: [], foes: [], events: [], lost: 0 });
        this.items = level.items.map(i => ({ ...i, ...(i.sides && { sides: i.sides.map(s => ({ ...s })) }), done: false }));
        this.boss = null;
        this.nextId = 1;
        this.bleed = 0;
        this.rng = random(level.global * 7919 + 17);
    }
    get dps() { return this.men * GUNS[this.gun].rate * GUNS[this.gun].power * this.power; }
    get r() { return radiusOf(this.men); }
    say(type, data) { this.events.push({ type, ...data }); }
    lose(n, why, x = this.x) {
        n = Math.min(this.men, Math.ceil(n));
        // Zırh: kaybın bir payı birikir, tama ulaşınca asker kurtulur. Kapıda yazan sayı değişmez.
        if (this.guard && why !== 'gate' && n > 0) { this.saved += n * this.guard; const back = Math.min(n, Math.floor(this.saved)); this.saved -= back; n -= back; }
        if (n <= 0 || this.over) return;
        this.men -= n;
        this.lost += n;
        this.say('lose', { n, why, x });
        if (this.men <= 0) { this.over = 'lost'; this.say('over', { won: false }); }
    }
    gain(n, x = this.x) { this.men = Math.min(MAX_MEN, this.men + n); this.best = Math.max(this.best, this.men); this.say('gain', { n, x }); }
    // Kaybın kesirli kısmı birikir: testere altında her karede bir asker gitmez
    drain(perSecond, why, x) { this.bleed += perSecond * STEP; if (this.bleed >= 1) { const n = Math.floor(this.bleed); this.bleed -= n; this.lose(n, why, x); } }
    sawX(saw) { return saw.x + (saw.amp ? Math.sin(this.time * saw.turn + saw.phase) * saw.amp : 0); }
    slideX(gate) { return gate.slide ? Math.sin(this.time * gate.slide * 1.6 + gate.z) * 1.1 : 0; }
    spikesUp(s) { return (this.time + s.phase) % 2.6 < 1.25; }
    foe(kind, x, z, hp, bite) { this.foes.push({ id: this.nextId++, kind, x, z, hp, max: hp, bite, r: FOES[kind].r, awake: false }); }

    step() {
        if (this.over) return;
        const dt = STEP, level = this.level;
        this.time += dt;
        const room = ROAD - this.r * 0.8;
        this.want = clamp(this.want, -room, room);
        this.x += clamp(this.want - this.x, -STEER * dt, STEER * dt);
        this.x = clamp(this.x, -room, room);
        if (!this.boss) {
            this.z += SPEED * dt;
            if (level.boss && this.z >= level.end - BOSS_GAP) {
                this.boss = { ...level.boss, x: 0, z: level.end, clock: 2.2, warn: null, turn: 0, hit: 0 };
                this.say('boss', {});
            } else if (!level.boss && this.z >= level.end && !level.endless) { this.win(); return; }
            if (level.endless && !this.boss) this.travel();
        }
        this.shoot(dt);
        this.meet(dt);
        this.fight(dt);
        if (this.boss && !this.over) this.duel(dt);
    }
    travel() {
        const level = this.level;
        if (!level.boss && level.end - this.z < 45) {
            const n = ++this.built, next = buildLevel(level.tier, 1, level.seed + n * 101, 1, { men: Math.max(6, this.men), gun: this.gun, power: this.power / this.boost, z: level.end, hard: waveHard(n), boss: n % WAVE_BOSS === 0 });
            this.items = this.items.filter(i => i.z > this.z - 8).concat(next.items.map(i => ({ ...i, done: false })));
            Object.assign(level, { end: next.end, boss: next.boss, expect: next.expect });
            this.say('extend', {});
        }
        if (this.z >= this.goal) this.nextWave();
    }
    nextWave() { this.wave++; this.from = this.goal; this.goal = this.level.end; this.say('wave', { n: this.wave }); }
    win() { this.over = 'won'; this.say('over', { won: true }); }

    shoot(dt) {
        this.cool -= dt;
        const gun = GUNS[this.gun];
        if (this.cool <= 0 && this.men > 0) {
            this.cool += 1 / gun.rate;
            const n = Math.min(this.men, MAX_SHOTS), wide = this.r * 0.92, hit = this.men * gun.power * this.power / n;
            for (let i = 0; i < n; i++) {
                const side = n === 1 ? 0 : i / (n - 1) * 2 - 1;
                this.shots.push({ x: this.x + side * wide, z: this.z + 0.5 + (1 - side * side) * this.r * 0.5, vx: side * 0.35, hit, from: this.z });
            }
            this.say('fire', {});
        }
        const live = [];
        for (const s of this.shots) {
            s.z += SHOT_SPEED * dt;
            s.x += s.vx * dt;
            if (s.z - s.from > RANGE || Math.abs(s.x) > ROAD + 0.2) continue;
            if (this.strike(s)) live.push(s);
        }
        this.shots = live;
    }
    // Mermi değdiği hedefin canı kadarını harcar, artanla yoluna gider
    strike(s) {
        for (const i of this.items) {
            if (i.done || s.z < i.z || s.z > i.z + 0.7) continue;
            if (i.t === 'crate' && Math.abs(s.x - i.x) < i.w) {
                const d = Math.min(i.hp, s.hit);
                i.hp -= d; s.hit -= d;
                this.say('hit', { x: s.x, z: i.z, item: i });
                if (i.hp < 0.5) { i.done = true; this.say('break', { item: i }); if (i.men) this.gain(i.men, i.x); }
                if (s.hit < 0.01) return false;
            } else if (i.t === 'gate') {
                const off = this.slideX(i), k = s.x < off ? 0 : 1, side = i.sides[k];
                if (side.shoot && side.v < side.top) {
                    side.v = Math.min(side.top, side.v + s.hit / side.per);
                    this.say('hit', { x: s.x, z: i.z, item: i });
                    return false;
                }
            }
        }
        for (const f of this.foes) {
            if (f.hp <= 0 || Math.abs(s.z - f.z) > f.r + 0.25 || Math.abs(s.x - f.x) > f.r + 0.14) continue;
            const d = Math.min(f.hp, s.hit);
            f.hp -= d; s.hit -= d;
            this.say(f.hp < 0.5 ? 'kill' : 'hit', { x: f.x, z: f.z, foe: f });
            if (f.hp < 0.5) f.hp = 0;
            if (s.hit < 0.01) return false;
        }
        const b = this.boss;
        if (b && b.hp > 0 && s.z > b.z - 0.9 && Math.abs(s.x - b.x) < 1.35) {
            b.hp -= s.hit; b.hit = 0.12;
            this.say('hit', { x: s.x, z: b.z - 0.9 });
            if (b.hp < 0.5) { b.hp = 0; this.say('bossdown', { x: b.x, z: b.z }); if (this.level.endless) { this.boss = null; this.level.boss = null; this.foes = []; this.travel(); this.nextWave(); } else this.win(); }
            return false;
        }
        return true;
    }

    // Kapı, sandık, testere ve dikenlerle karşılaşma
    meet(dt) {
        for (const i of this.items) {
            if (this.over) return;
            const ahead = i.z - this.z;
            if (i.t === 'horde') {
                if (!i.done && ahead < 19) { i.done = true; i.list.forEach(f => this.foe(f.kind, f.x, i.z + f.dz, f.hp, f.bite)); }
            } else if (i.t === 'gate') {
                if (!i.done && ahead <= 0) {
                    i.done = true;
                    const k = this.x < this.slideX(i) ? 0 : 1, side = i.sides[k], before = this.men;
                    i.taken = k;
                    if (side.op === 'gun') { this.gun = Math.min(GUNS.length - 1, this.gun + side.v); this.say('gun', { x: this.x }); }
                    else if (side.op === 'power') { this.power *= 1 + side.v / 100; this.say('power', { x: this.x }); }
                    else {
                        const after = through(before, side);
                        if (after >= before) this.gain(after - before); else this.lose(before - after, 'gate');
                    }
                }
            } else if (i.t === 'crate') {
                if (!i.done && ahead <= this.r * 0.6 && ahead > -1 && Math.abs(this.x - i.x) < i.w + this.r * 0.35) {
                    i.done = true;
                    this.say('break', { item: i });
                    this.lose(Math.max(1, this.men * 0.3 * i.hp / i.max), 'crate', i.x);
                }
            } else if (i.t === 'saw') {
                if (Math.abs(ahead) < i.r + this.r) {
                    const x = this.sawX(i), far = Math.hypot(x - this.x, ahead), deep = i.r + this.r * 0.9 - far;
                    if (deep > 0) this.drain((2 + this.men * 1.1) * Math.min(1, deep / i.r), 'saw', x);
                }
            } else if (i.t === 'spikes') {
                if (this.z > i.z - this.r * 0.5 && this.z < i.z + i.len && this.spikesUp(i)) {
                    const deep = i.w + this.r * 0.7 - Math.abs(this.x - i.x);
                    if (deep > 0) this.drain((2 + this.men * 0.9) * Math.min(1, deep), 'spikes', this.x);
                }
            }
        }
    }
    fight(dt) {
        const live = [];
        for (const f of this.foes) {
            if (f.hp <= 0) continue;
            const far = f.z - this.z;
            if (far < -4) continue;
            if (far < 17) f.awake = true;
            if (f.awake) {
                f.z -= FOES[f.kind].speed * dt;
                if (far < 9 && far > -0.5) f.x += clamp(this.x - f.x, -1, 1) * (1.3 * dt);
            }
            if (Math.hypot(f.x - this.x, f.z - this.z) < this.r * 0.85 + f.r) {
                this.say('clash', { x: f.x, z: f.z, foe: f });
                this.lose(Math.max(1, f.bite * f.hp / f.max), 'foe', f.x);
                if (this.over) return;
                continue;
            }
            live.push(f);
        }
        this.foes = live;
    }
    // Dev: yavaşça yaklaşır, sırayla şeride vurur ve yardımcı çağırır
    duel(dt) {
        const b = this.boss;
        b.hit = Math.max(0, b.hit - dt);
        b.z -= 0.34 * dt;
        b.x += clamp(this.x * 0.5 - b.x, -0.5 * dt, 0.5 * dt);
        if (b.z - this.z < 2 + this.r) this.drain(4 + this.men * 0.5, 'boss', this.x);
        b.clock -= dt;
        if (b.warn && b.clock <= 0) {
            this.say('slam', { lanes: b.warn });
            for (const lane of b.warn) if (Math.abs(this.x - lane * 2) < 1 + this.r * 0.45) { this.lose(1 + this.men * 0.24, 'slam'); break; }
            b.warn = null;
            b.clock = 1.7;
        } else if (!b.warn && b.clock <= 0) {
            b.turn++;
            if (b.turn % 3 === 0) {
                for (let i = 0; i < b.minions; i++) this.foe('walker', -2.4 + 4.8 * i / (b.minions - 1), b.z - 1 - (i % 2) * 0.6, Math.max(1, this.level.boss.max / 13 * 0.05), Math.max(1, Math.round(this.level.expect * 0.02)));
                this.say('call', {});
                b.clock = 1.6;
            } else {
                // Takımın bulunduğu şerit hedef alınır; zorda ikinci şerit de yanar
                const own = clamp(Math.round(this.x / 2), -1, 1), rest = [-1, 0, 1].filter(l => l !== own);
                b.warn = b.lanes > 1 && b.turn % 2 ? [own, rest[Math.floor(this.rng() * 2)]] : [own];
                b.clock = 1.25;
                this.say('warn', { lanes: b.warn });
            }
        }
    }
}

export function starsFor(men, target) { return men >= target ? 3 : men >= target * 0.5 ? 2 : 1; }

/** Bölümleri sınayan oyuncu. skill 1: hep doğru karar; 0: kapıları rastgele seçer, tuzaktan kaçmaz */
export function autopilot(run, skill = 1, rng = random(5)) {
    let choice = null;
    return () => {
        const upcoming = run.items.filter(i => !i.done && i.t !== 'horde' && i.z + (i.len || 0.8) > run.z - run.r).sort((a, b) => a.z - b.z);
        const next = upcoming[0], foes = run.foes.filter(f => f.z - run.z < RANGE && f.z > run.z - 0.5).sort((a, b) => a.z - b.z);
        const near = foes[0], gap = next ? next.z - run.z : 99;
        const b = run.boss;
        if (b) {
            if (b.warn && skill > rng() * 0.3) { const free = [-1, 0, 1].filter(l => !b.warn.includes(l)).sort((p, q) => Math.abs(p * 2 - run.x) - Math.abs(q * 2 - run.x))[0]; run.want = free * 2.2; }
            else run.want = near && near.z - run.z < 6 ? near.x : clamp(run.x, b.x - 0.9, b.x + 0.9);
            return;
        }
        if (near && (near.z - run.z < gap || gap > 9)) { run.want = near.x; if (!next || gap > 4) return; }
        if (!next || gap > 13) return;
        if (next.t === 'gate') {
            if (choice?.item !== next) {
                const worth = (s) => s.op === 'gun' ? run.men * 1.6 : s.op === 'power' ? run.men * 1.3 : s.shoot ? through(run.men, { op: '+', v: s.top * 0.8 }) : through(run.men, s);
                const good = worth(next.sides[0]) >= worth(next.sides[1]) ? 0 : 1;
                choice = { item: next, side: rng() < 0.5 + skill * 0.5 ? good : 1 - good };
            }
            run.want = run.slideX(next) + (choice.side ? 1.5 : -1.5);
        } else if (next.t === 'crate') {
            const row = upcoming.filter(i => i.t === 'crate' && i.z === next.z), time = Math.max(0.1, (gap - 0.5) / SPEED);
            const open = row.filter(i => i.hp < run.dps * time * 0.95).sort((p, q) => q.men - p.men)[0];
            if (open && skill > 0.3) run.want = open.x;
            else run.want = next.wall ? [...row].sort((p, q) => p.hp - q.hp)[0].x : row.length > 1 ? [...row].sort((p, q) => p.hp - q.hp)[0].x : -next.x * 1.4;
        } else if (gap < 6 && skill > 0.3) {
            if (next.t === 'saw') { const at = run.sawX(next), later = next.amp ? next.x + Math.sin((run.time + gap / SPEED) * next.turn + next.phase) * next.amp : at; run.want = later > 0 ? -2.6 : 2.6; }
            else run.want = -next.x * 1.4;
        }
    };
}
export function simulate(level, skill, seed = 5, perks = {}) {
    const run = new Run(level, perks), pilot = autopilot(run, skill, random(seed));
    for (let i = 0; i < 60 * (level.endless ? 900 : 150) && !run.over; i++) { if (i % 6 === 0) pilot(); run.step(); run.events.length = 0; }
    return run;
}
