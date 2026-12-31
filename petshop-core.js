// Pati Dükkânı'nın kuralları: gün, müşteriler, hayvanların istekleri, bakım, kazanç ve geliştirmeler. DOM yok; ekran, sahne ve testler ortak kullanır.
// Kayıt: users/{uid}/games/progress içindeki petshop alanı { day, cash, up: { id: düzey }, book: { cins: bakım sayısı } }.

export const STEP = 1 / 30;
export const ROOM = { x: 4.1, top: -5.3, bottom: 4.7 };
export const DOOR = { x: 1.5, z: -6 };
/** Bekleme yerleri: sahibin durduğu yer; hayvanı hemen solunda oturur */
export const SEATS = [{ x: 3.35, z: -3.1 }, { x: 3.35, z: -0.6 }, { x: 3.35, z: 1.9 }];
/** Bakım yerleri: x, z gövde merkezi; w, d içinden geçilmeyen alan; stand bakıcının durduğu yer */
export const STATIONS = {
    yika: { x: -2.75, z: -1.7, w: 2.1, d: 1.5, stand: [-2.75, -0.45] },
    besle: { x: -2.85, z: 1.9, w: 1.9, d: 1.1, stand: [-2.85, 2.95] }
};
export const BLOCKS = [...Object.values(STATIONS), { x: -2.6, z: -4.9, w: 3.2, d: 0.9 }, { x: 4, z: -4.9, w: 0.9, d: 1 }];

export const NEEDS = {
    yika: { name: 'Yıkama', pay: 24 },
    besle: { name: 'Mama', pay: 12 }
};
/** Yıkamanın adımları: hangi alet, ne yapıldığı, bitti sayılan pay */
export const WASH = [
    { id: 'su', name: 'Islat', text: 'Duşu üstünde gezdir', done: 0.9 },
    { id: 'kopuk', name: 'Köpürt', text: 'Süngerle her yerini ovala', done: 0.88 },
    { id: 'durula', name: 'Durula', text: 'Köpüğü ve çamuru akıt', done: 0.92 },
    { id: 'kurut', name: 'Kurut', text: 'Sıcak havayla kurut', done: 0.88 }
];
export const FOODS = { kopek: 'Köpek maması', kedi: 'Kedi maması' };

/** Cinsin geldiği ilk gün ve kabına konacak mama (0..1) */
export const GUESTS = { golden: { from: 1, kind: 'kopek', meal: 0.74 }, tekir: { from: 1, kind: 'kedi', meal: 0.46 }, husky: { from: 2, kind: 'kopek', meal: 0.68 }, van: { from: 3, kind: 'kedi', meal: 0.52 } };
export const MEAL_ROOM = 0.13;      // istenen miktardan bu kadar sapma kusursuz sayılmaya yakın

export const UPGRADES = {
    kuvet: { name: 'Geniş duş', about: 'Yıkarken daha geniş alan temizlenir', prices: [120, 320, 700] },
    minder: { name: 'Rahat minder', about: 'Müşteriler daha sabırlı bekler', prices: [90, 260, 560] },
    ayakkabi: { name: 'Hafif ayakkabı', about: 'Dükkânda daha hızlı yürürsün', prices: [80, 240, 520] },
    mama: { name: 'Taze mama', about: 'Mama verdiğin her hayvan için kazancın artar', prices: [110, 300, 640] }
};
const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));
/** Kayıttan okunan dükkân; eksik ya da bozuk alanlar başlangıç değerini alır */
export function shopOf(saved) {
    return {
        day: Math.max(1, whole(saved?.day)), cash: whole(saved?.cash),
        up: Object.fromEntries(Object.entries(UPGRADES).map(([id, u]) => [id, Math.min(u.prices.length, whole(saved?.up?.[id]))])),
        book: Object.fromEntries(Object.keys(GUESTS).map(id => [id, whole(saved?.book?.[id])]))
    };
}
/** Alınabiliyorsa yeni dükkân, alınamıyorsa null */
export function buy(shop, id) {
    const level = shop.up[id], price = UPGRADES[id]?.prices[level];
    return price === undefined || shop.cash < price ? null : { ...shop, cash: shop.cash - price, up: { ...shop.up, [id]: level + 1 } };
}
export const brush = (shop) => 1 + shop.up.kuvet * 0.22;

const dist = (a, b, c, d) => Math.hypot(a - c, b - d);
export function rng(seed) { let s = (seed % 2147483646 + 2147483646) % 2147483646 + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

/** Günün müşterileri: ne zaman, hangi cins, ne istiyor */
export function planDay(day, rnd) {
    const count = Math.min(12, 3 + Math.ceil(day * 0.7)), open = Object.keys(GUESTS).filter(b => GUESTS[b].from <= day), fresh = open.find(b => GUESTS[b].from === day && day > 1), list = [];
    let at = 1.2, last = null;
    for (let i = 0; i < count; i++) {
        let breed = i === 0 && fresh ? fresh : open[Math.floor(rnd() * open.length)];
        if (breed === last) breed = open[(open.indexOf(breed) + 1) % open.length];
        last = breed;
        const r = rnd(), both = day > 1 && r < Math.min(0.45, 0.12 + day * 0.05), needs = both ? ['yika', 'besle'] : i === 0 && day === 1 ? ['yika'] : i === 1 && day === 1 ? ['besle'] : r < 0.68 ? ['yika'] : ['besle'];
        list.push({ at, breed, needs, dirt: 0.75 + rnd() * 0.25 });
        at += Math.max(9, 24 - day * 1.15) * (0.8 + rnd() * 0.4);
    }
    return list;
}
export const starsFor = (happy, lost) => happy >= 0.72 && !lost ? 3 : happy >= 0.5 && lost < 2 ? 2 : 1;

export class Day {
    constructor(shop, seed = 1, people = 6) {
        this.shop = shop; this.rnd = rng(seed * 7919 + shop.day * 31); this.plan = planDay(shop.day, this.rnd); this.total = this.plan.length; this.people = people;
        this.time = 0; this.ids = 0; this.guests = []; this.events = []; this.care = null; this.over = false;
        this.earned = 0; this.tips = 0; this.served = 0; this.lost = 0; this.joy = 0; this.book = {};
        this.me = { x: 0, z: 1, px: 0, pz: 1, dx: 0, dz: 1, vx: 0, vz: 0, ux: 0, uz: 0, pace: 0, lead: null };
        this.trail = [];
    }
    say(type, more) { this.events.push({ type, ...more }); }
    steer(x, z) { this.me.ux = x; this.me.uz = z; }
    get patience() { return (58 - Math.min(24, this.shop.day * 1.6)) * (1 + this.shop.up.minder * 0.18); }
    get speed() { return 3.3 * (1 + this.shop.up.ayakkabi * 0.13); }
    step(dt = STEP) {
        if (this.over) return;
        // Bakım sırasında bekleyenlerin sabrı daha yavaş tükenir
        const slow = this.care ? 0.6 : 1;
        this.time += dt * slow;
        for (const o of [this.me, ...this.guests, ...this.guests.map(g => g.pet)]) { o.px = o.x; o.pz = o.z; }
        this.stepMe(dt); this.arrive(); this.stepGuests(dt, slow); this.touch();
        if (!this.plan.length && !this.guests.length) { this.over = true; this.say('over', { won: this.served > 0 }); }
    }
    arrive() {
        const next = this.plan[0], seat = SEATS.findIndex((_, i) => !this.guests.some(g => g.seat === i && g.state !== 'git'));
        if (!next || next.at > this.time || seat < 0) return;
        this.plan.shift();
        const { x, z } = DOOR, used = this.guests.map(g => g.who); let who = Math.floor(this.rnd() * this.people);
        while (used.includes(who)) who = (who + 1) % this.people;
        const g = { id: ++this.ids, who, seat, state: 'gel', x, z, px: x, pz: z, dx: 0, dz: 1, pace: 0, left: 1, needs: [...next.needs], asked: next.needs.length, quality: 1 };
        g.pet = { id: g.id, breed: next.breed, dirt: next.needs.includes('yika') ? next.dirt : 0, x: x - 0.6, z: z - 0.5, px: x - 0.6, pz: z - 0.5, dx: 0, dz: 1, pace: 0, with: 'owner' };
        this.guests.push(g);
        this.say('come', { guest: g });
    }
    stepMe(dt) {
        const h = this.me;
        if (this.care) { h.vx = h.vz = h.pace = 0; return; }
        const k = Math.min(1, dt * 15), top = this.speed;
        h.vx += (h.ux * top - h.vx) * k; h.vz += (h.uz * top - h.vz) * k; h.pace = Math.hypot(h.vx, h.vz);
        if (h.pace < 0.05) { h.pace = 0; return; }
        h.dx = h.vx / h.pace; h.dz = h.vz / h.pace;
        h.x = Math.max(-ROOM.x, Math.min(ROOM.x, h.x + h.vx * dt)); h.z = Math.max(ROOM.top, Math.min(ROOM.bottom, h.z + h.vz * dt));
        for (const b of BLOCKS) this.push(h, b, 0.3);
        for (const g of this.guests) if (g.state === 'bekle') { const d = dist(h.x, h.z, g.x, g.z) || 0.01; if (d < 0.6) { h.x = g.x + (h.x - g.x) / d * 0.6; h.z = g.z + (h.z - g.z) / d * 0.6; } }
        const last = this.trail.at(-1);
        if (!last || dist(last[0], last[1], h.x, h.z) > 0.12) { this.trail.push([h.x, h.z]); if (this.trail.length > 60) this.trail.shift(); }
    }
    /** Eşyanın içine gireni en yakın kenardan çıkarır */
    push(o, b, r) {
        const x = o.x - b.x, z = o.z - b.z, ox = b.w / 2 + r - Math.abs(x), oz = b.d / 2 + r - Math.abs(z);
        if (ox <= 0 || oz <= 0) return;
        if (ox < oz) o.x += ox * (x < 0 ? -1 : 1); else o.z += oz * (z < 0 ? -1 : 1);
    }
    go(o, x, z, speed, dt) {
        const d = dist(o.x, o.z, x, z), m = Math.min(d, speed * dt);
        if (d < 0.02) { o.pace = 0; return true; }
        o.dx = (x - o.x) / d; o.dz = (z - o.z) / d; o.x += o.dx * m; o.z += o.dz * m; o.pace = m / dt;
        return d - m < 0.02;
    }
    stepGuests(dt, slow) {
        for (const g of this.guests) {
            const s = SEATS[g.seat], p = g.pet;
            if (g.state === 'gel') {
                // Önce sıranın hizasına, sonra yerine yürür
                if (g.z < s.z - 0.05 && Math.abs(g.x - DOOR.x) < 0.6) this.go(g, DOOR.x + 0.1, s.z, 2.1, dt);
                else if (this.go(g, s.x, s.z, 2.1, dt)) { g.state = 'bekle'; g.pace = 0; g.dx = -1; g.dz = 0.25; this.say('wait', { guest: g }); }
            } else if (g.state === 'bekle') {
                g.pace = 0;
                if (p.with === 'owner' || p.with === 'me') g.left -= dt * slow / this.patience * (p.with === 'me' ? 0.55 : 1);
                if (g.left <= 0 && p.with === 'owner') { g.left = 0; g.state = 'git'; this.lost++; this.say('lost', { guest: g }); }
                g.left = Math.max(0, g.left);
            } else if (g.state === 'git') {
                if (Math.abs(g.x - DOOR.x) > 0.15 && g.z > DOOR.z + 0.7) this.go(g, DOOR.x, g.z, 2.4, dt); else if (this.go(g, DOOR.x, DOOR.z, 2.4, dt)) g.gone = true;
            }
            this.stepPet(g, p, dt);
        }
        this.guests = this.guests.filter(g => !g.gone);
    }
    stepPet(g, p, dt) {
        if (p.with === 'station') { p.pace = 0; return; }
        if (p.with === 'me') {
            // Bakıcının geçtiği yerden peşinden gelir
            const h = this.me, d = dist(p.x, p.z, h.x, h.z);
            if (d < 0.85) { p.pace = 0; p.dx = (h.x - p.x) / (d || 1); p.dz = (h.z - p.z) / (d || 1); return; }
            const t = this.trail; while (t.length > 2 && dist(p.x, p.z, t[0][0], t[0][1]) < 0.25) t.shift();
            const [x, z] = t[0] || [h.x, h.z];
            this.go(p, x, z, Math.min(this.speed * 1.25, 1.2 + d * 2.4), dt);
            return;
        }
        const wait = g.state === 'bekle', x = wait ? g.x - 0.72 : g.x - g.dx * 0.75 - g.dz * 0.25, z = wait ? g.z + 0.25 : g.z - g.dz * 0.75;
        if (dist(p.x, p.z, x, z) > (wait ? 0.05 : 0.25)) this.go(p, x, z, 2.9, dt); else p.pace = 0;
        if (wait && !p.pace) { p.dx = -0.9; p.dz = 0.5; }
    }
    /** Yakınına gelince olanlar: hayvanı al, bakıma başla, sahibine ver */
    touch() {
        const h = this.me;
        if (this.care) return;
        if (h.lead) {
            const g = h.lead;
            if (!g.needs.length) { if (dist(h.x, h.z, g.x, g.z) < 1.35) this.finish(g); return; }
            for (const need of g.needs) { const [x, z] = STATIONS[need].stand; if (dist(h.x, h.z, x, z) < 0.62) { this.begin(g, need); return; } }
            return;
        }
        const near = this.guests.filter(g => g.state === 'bekle' && g.pet.with === 'owner').map(g => [dist(h.x, h.z, g.x - 0.4, g.z), g]).sort((a, b) => a[0] - b[0])[0];
        if (near && near[0] < 1.05) { const g = near[1]; g.pet.with = 'me'; h.lead = g; this.trail.length = 0; this.trail.push([h.x, h.z]); this.say('take', { guest: g }); }
    }
    begin(g, need) {
        const s = STATIONS[need], p = g.pet;
        p.with = 'station'; p.x = p.px = s.x; p.z = p.pz = s.z; p.pace = 0;
        [this.me.x, this.me.z] = s.stand; this.me.dx = 0; this.me.dz = -1; this.me.pace = 0;
        this.care = { need, guest: g, step: 0, pour: 0, food: null, state: need === 'yika' ? 'yika' : 'sec', faults: 0 };
        this.say('care', { need, guest: g });
    }
    /** Ekran o adımda temizlenen payı (0..1) bildirir; adım bitince true */
    wash(part) {
        const c = this.care;
        if (c?.state !== 'yika' || part < WASH[c.step].done) return false;
        this.say('step', { step: c.step });
        if (c.step === 2) c.guest.pet.dirt = 0;
        if (++c.step === WASH.length) this.done(1);
        return true;
    }
    pick(food) {
        const c = this.care;
        if (c?.state !== 'sec') return false;
        if (food !== GUESTS[c.guest.pet.breed].kind) { c.faults++; this.say('wrong', {}); return false; }
        c.food = food; c.state = 'dok'; this.say('pick', {});
        return true;
    }
    pour(dt) { const c = this.care; if (c?.state === 'dok') c.pour = Math.min(1, c.pour + dt * 0.42); }
    /** Dökmeyi bırakınca: miktar tutmuşsa kusursuz, uzaklaştıkça düşer. Az konduysa dökmeye devam edilir. */
    serve() {
        const c = this.care;
        if (c?.state !== 'dok') return null;
        const off = c.pour - GUESTS[c.guest.pet.breed].meal;
        if (off < -MEAL_ROOM) return null;
        const q = Math.max(0.4, 1 - Math.max(0, Math.abs(off) - 0.05) * 2.6) - Math.min(0.2, c.faults * 0.1);
        c.state = 'ye'; c.left = 2.6; c.quality = q; this.say('serve', { q });
        return q;
    }
    /** Hayvan yerken geçen süre */
    eat(dt) { const c = this.care; if (c?.state === 'ye' && (c.left -= dt) <= 0) this.done(c.quality); }
    done(q) {
        const { guest: g, need } = this.care, s = STATIONS[need], p = g.pet;
        g.quality *= q; g.needs = g.needs.filter(n => n !== need);
        g.pay = (g.pay || 0) + NEEDS[need].pay * (need === 'besle' ? 1 + this.shop.up.mama * 0.25 : 1);
        g.left = Math.min(1, g.left + 0.12);
        this.care = null; this.trail.length = 0;
        p.with = 'me'; p.x = p.px = s.stand[0] + 0.7; p.z = p.pz = s.stand[1] + 0.1; this.trail.push([this.me.x, this.me.z]);
        this.say('ready', { guest: g, need, q });
    }
    finish(g) {
        const happy = Math.min(1, (0.3 + g.left * 0.85) * g.quality), tip = Math.round(g.pay * happy * 0.5), pay = Math.round(g.pay);
        g.pet.with = 'owner'; g.state = 'git'; this.me.lead = null; g.happy = happy;
        this.earned += pay + tip; this.tips += tip; this.served++; this.joy += happy; this.book[g.pet.breed] = (this.book[g.pet.breed] || 0) + 1;
        this.say('paid', { guest: g, pay, tip, happy });
    }
    get happy() { return this.total ? this.joy / this.total : 0; }
    get stars() { return this.served ? starsFor(this.happy, this.lost) : 0; }
    /** Gün bitince kaydedilecek dükkân */
    result() { const s = this.shop; return { ...s, day: s.day + 1, cash: s.cash + this.earned, book: Object.fromEntries(Object.entries(s.book).map(([b, n]) => [b, n + (this.book[b] || 0)])) }; }
    /** Sıradaki iş: nereye gidilmeli */
    advice() {
        const h = this.me;
        if (this.care) return null;
        if (h.lead) { const g = h.lead; if (!g.needs.length) return { x: g.x - 0.4, z: g.z }; const [x, z] = STATIONS[g.needs[0]].stand; return { x, z }; }
        const g = this.guests.filter(q => q.state === 'bekle' && q.pet.with === 'owner').sort((a, b) => a.left - b.left)[0];
        return g ? { x: g.x - 0.4, z: g.z } : null;
    }
}

/** Deneme oyuncusu: öneriyi izler, bakımı ortalama bir hızla yapar */
export function simulate(shop, seed = 1, { washing = 17, lazy = 1 } = {}) {
    const d = new Day(shop, seed); let work = 0, limit = 30 * 60 * 15;
    while (!d.over && limit--) {
        const c = d.care;
        if (c) {
            work += STEP;
            if (c.state === 'yika' && work > washing * lazy / WASH.length / brush(shop) ** 0.7) { work = 0; d.wash(1); }
            else if (c.state === 'sec' && work > 1.2 * lazy) { work = 0; d.pick(GUESTS[c.guest.pet.breed].kind); }
            else if (c.state === 'dok') { d.pour(STEP); if (c.pour >= GUESTS[c.guest.pet.breed].meal - 0.04 + 0.08 * (lazy - 1)) d.serve(); }
            else if (c.state === 'ye') d.eat(STEP);
        } else {
            work = 0;
            const g = d.advice(), h = d.me;
            if (g) { let x = g.x - h.x, z = g.z - h.z; const n = Math.hypot(x, z) || 1; if (n < 0.1) d.steer(0, 0); else { x /= n; z /= n; for (const b of BLOCKS) { const bx = h.x - b.x, bz = h.z - b.z; if (Math.abs(bx) < b.w / 2 + 0.45 && Math.abs(bz) < b.d / 2 + 0.45 && n > 0.7) x += 0.9; } const m = Math.hypot(x, z) || 1; d.steer(x / m / lazy, z / m / lazy); } } else d.steer(0, 0);
        }
        d.step(); d.events.length = 0;
    }
    return { time: d.time, served: d.served, lost: d.lost, total: d.total, happy: d.happy, stars: d.stars, earned: d.earned, stuck: limit < 0, shop: d.result() };
}
