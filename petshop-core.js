// Pati Dükkânı'nın kuralları: gün, müşteriler, hayvanların istekleri, bakım, kazanç ve geliştirmeler. DOM yok; ekran, sahne ve testler ortak kullanır.
// Kayıt: users/{uid}/games/progress içindeki petshop alanı { day, cash, up: { id: düzey }, rooms: { id: 0/1 }, book: { cins: bakım sayısı }, stay: [pansiyonda kalanlar], pups: [yuva arayanlar], album: [yuva bulanlar], homes: sayı, own: [alınan süsler], look: { bölüm: süs } }.

export const STEP = 1 / 30;
export const ROOM = { x: 4.1, top: -5.3 };
/** Dükkâna eklenen bölümler. Her biri odayı aşağı doğru uzatır; sırayla açılır. */
export const ROOMS = {
    kuafor: { name: 'Kuaför masası', about: 'Tarama, kesim ve süs, bir de yeni bekleme yeri', price: 260 },
    magaza: { name: 'Mağaza', about: 'Raf, depo ve kasa; alışverişe gelen müşteriler', price: 650 },
    veteriner: { name: 'Veteriner köşesi', about: 'Muayene ve tedavi, bir de yeni bekleme yeri', price: 950 },
    pansiyon: { name: 'Pansiyon', about: 'Üç oda; gece kalan hayvanlar mama ve oyun ister', price: 1500 },
    yuva: { name: 'Yuva köşesi', about: 'Yuva arayan hayvanları uygun ailelerle buluştur', price: 2200 },
    bahce: { name: 'Bahçe ve ahır', about: 'Koyun, midilli, kümes; bir de mağazaya bakan çırak', price: 3200 }
};
/** Kapalı alanın alt sınırı; bahçe bunun altında, açık havadadır */
export const indoorOf = (rooms) => rooms.yuva ? 18.4 : rooms.veteriner ? 14.8 : rooms.magaza ? 11.4 : rooms.kuafor ? 7.9 : 4.7;
export const bottomOf = (rooms) => rooms.bahce ? 27 : indoorOf(rooms);
export const DOOR = { x: 1.5, z: -6 };
/** Bekleme yerleri: sahibin durduğu yer; hayvanı hemen solunda oturur */
export const SEATS = [{ x: 3.35, z: -3.1 }, { x: 3.35, z: -0.6 }, { x: 3.35, z: 1.9 }, { x: 3.35, z: 4.4 }, { x: 3.35, z: 6.9 }];
/** Bakım yerleri: x, z gövde merkezi; w, d içinden geçilmeyen alan; stand bakıcının durduğu yer */
export const STATIONS = {
    yika: { x: -2.75, z: -1.7, w: 2.1, d: 1.5, stand: [-2.75, -0.45] },
    besle: { x: -2.85, z: 1.9, w: 1.9, d: 1.1, stand: [-2.85, 2.95] },
    tara: { x: -2.8, z: 5.3, w: 1.9, d: 1.1, stand: [-2.8, 6.35], room: 'kuafor' },
    bak: { x: -2.8, z: 8.7, w: 1.9, d: 1.1, stand: [-2.8, 9.75], room: 'veteriner' },
    oyna: { x: 0.55, z: 0.6, w: 0, d: 0, stand: [0.55, 1.9], room: 'pansiyon' },
    kirk: { x: -2.7, z: 21.6, w: 2, d: 1.3, stand: [-2.7, 22.8], room: 'bahce' },
    nal: { x: -2.7, z: 25.1, w: 2, d: 1.2, stand: [-2.7, 26.3], room: 'bahce' }
};
/** Çiftçilerin bahçe kapısı ve bekledikleri yerler */
export const GATE = { x: 4.9, z: 22 };
export const YARD = [{ x: 3.1, z: 20.5 }, { x: 3.1, z: 22.8 }];
/** Kümes: folluklar ikişerli iki sıra; tavuk kalkınca altındaki yumurta alınır */
export const COOP = { x: 2.6, z: 25.2, w: 2.5, d: 1, stand: [2.6, 26.4] };
export const NESTS = [[-0.52, 1.14], [0.52, 1.14], [-0.52, 0.5], [0.52, 0.5]];
export const HENS = 3, EGG = 12;
/** Pansiyonun üç odası; front önünde durulan yer */
export const NOOKS = [-3.7, -2.6, -1.5].map(x => ({ x, z: -4.95, front: [x, -3.75] }));
/** Mağaza: raf ve önü, depo, kasa; serve bakıcının, queue müşterinin yeri */
export const STORE = {
    raf: { x: -2.6, z: 8.6, w: 3, d: 1.2, front: [[-3.4, 9.75], [-2.1, 9.75]], fill: [-1.2, 9.75] },
    depo: { x: 3.75, z: 6.5, w: 0.9, d: 1.1 },
    kasa: { x: 3.1, z: 9.1, w: 1.9, d: 0.75, serve: [3.1, 8.25], queue: [[2.7, 10.05], [3.7, 10.15], [1.8, 10.3]] }
};
/** Yuva arayanların bölmeleri; MEET ailenin beklediği yer */
export const PENS = [-3.6, -2.3, -1].map(x => ({ x, z: 16.2, front: [x, 17.45] }));
export const MEET = { x: 1.7, z: 16.8 };
/** Veteriner açılınca mağaza aşağı kayar */
export const storeOf = (rooms) => {
    const by = rooms.veteriner ? 3.4 : 0, { raf, depo, kasa } = STORE, down = ([x, z]) => [x, z + by];
    return { raf: { ...raf, z: raf.z + by, front: raf.front.map(down), fill: down(raf.fill) }, depo: { ...depo, z: depo.z + by }, kasa: { ...kasa, z: kasa.z + by, serve: down(kasa.serve), queue: kasa.queue.map(down) } };
};
const FIXED = [{ x: -2.6, z: -4.9, w: 3.4, d: 1.2 }, { x: 4, z: -4.9, w: 0.9, d: 1 }];
export const blocksOf = (rooms) => [...FIXED, ...Object.values(STATIONS).filter(s => s.w && (!s.room || rooms[s.room])), ...(rooms.magaza ? Object.values(storeOf(rooms)) : []), ...(rooms.yuva ? [{ x: -2.3, z: 16.2, w: 4, d: 1.3 }] : []), ...(rooms.bahce ? [COOP, { x: -3.3, z: 19.3, w: 1.9, d: 0.4, gate: true }, { x: 3.3, z: 19.3, w: 1.9, d: 0.4, gate: true }] : [])];

export const NEEDS = {
    yika: { name: 'Yıkama', pay: 24 },
    besle: { name: 'Mama', pay: 12 },
    tara: { name: 'Kuaför', pay: 30 },
    bak: { name: 'Muayene', pay: 38 },
    oyna: { name: 'Oyun', pay: 10 },
    kal: { name: 'Pansiyon', pay: 20 },
    kirk: { name: 'Kırkma', pay: 78 },
    nal: { name: 'Toynak bakımı', pay: 74 }
};
export const NIGHT = 48;            // pansiyonda bir gecenin ücreti
/** Muayenede bulunanlar ve ilacı */
export const ACHES = {
    diken: { text: 'Patisine diken batmış', tool: 'cimbiz' }, siyrik: { text: 'Bacağı sıyrılmış', tool: 'bandaj' },
    kulak: { text: 'Kulağı kaşınıyor', tool: 'damla' }, nezle: { text: 'Burnu akıyor, üşütmüş', tool: 'surup' }
};
export const REMEDIES = { cimbiz: 'Cımbız', bandaj: 'Bandaj', damla: 'Kulak damlası', surup: 'Şurup' };
/** Huylar; sakin hayvanın belirgin huyu yoktur */
export const MOODS = {
    sakin: null,
    urkek: { name: 'Ürkek', about: 'önce sev, sakinleşsin' },
    oyuncu: { name: 'Oyuncu', about: 'yerinde duramaz, bahşişi çok' },
    obur: { name: 'Obur', about: 'mamayı fazla koy' },
    uykucu: { name: 'Uykucu', about: 'ağır yürür, sahibi sabırlıdır' }
};
export const THROWS = 3;
export const PET_NAMES = ['Boncuk', 'Zeytin', 'Pamuk', 'Karamel', 'Fındık', 'Limon', 'Tarçın', 'Köpük', 'Duman', 'Paşa', 'Çakıl', 'Leblebi', 'Şans', 'Bulut', 'Badem', 'Kestane'];
/** Ailelerin isteği: aradığı huy ve istemediği. Metni okuyan doğru hayvanı bulur */
export const WISHES = {
    sakin: { avoid: 'oyuncu', kopek: 'Apartmanda oturuyoruz, uslu bir köpek arıyoruz.', kedi: 'Evde bebek var, sakin bir kedi olsun.' },
    urkek: { avoid: null, kopek: 'Sessiz bir evimiz var, çekingen bir köpeğe zaman ayırabiliriz.', kedi: 'Sabırlıyızdır, çekingen bir kediye kucak açmak istiyoruz.' },
    oyuncu: { avoid: 'uykucu', kopek: 'Bahçemiz var, çocuklarla koşturacak bir köpek istiyoruz.', kedi: 'Çocuklar hep oyun istiyor, hareketli bir kedi arıyoruz.' },
    obur: { avoid: null, kopek: 'Bizde tencere hep kaynar, iştahlı bir köpek bize uyar.', kedi: 'Lokantamız var, boğazına düşkün bir kedi arıyoruz.' },
    uykucu: { avoid: 'oyuncu', kopek: 'Emekliyiz, yanımızda uyuklayacak bir köpek arıyoruz.', kedi: 'Akşamları kitap okuruz, kucakta uyuyan bir kedi olsun.' }
};
/** Eşleşme: tur (yanlış tür), huy (istenmeyen huy), iyi, harika */
export const judge = (f, pup) => GUESTS[pup.breed].kind !== f.kind ? 'tur' : pup.mood === WISHES[f.mood].avoid ? 'huy' : pup.mood === f.mood ? 'harika' : 'iyi';
export const TRUST = 3, ALBUM = 24;     // en çok güven; defterde tutulan son fotoğraf sayısı
/** Raftaki ürünler ve satış fiyatı */
export const GOODS = { mama: { name: 'Mama', price: 18 }, oyuncak: { name: 'Oyuncak', price: 24 }, tasma: { name: 'Tasma', price: 30 } };
export const CRATE = 6;             // depodan bir seferde taşınan ürün
export const shelfRoom = (shop) => 3 + shop.up.raf;
/** Yıkamanın adımları: hangi alet, ne yapıldığı, bitti sayılan pay */
export const WASH = [
    { id: 'su', name: 'Islat', text: 'Duşu üstünde gezdir', done: 0.9 },
    { id: 'kopuk', name: 'Köpürt', text: 'Süngerle her yerini ovala', done: 0.88 },
    { id: 'durula', name: 'Durula', text: 'Köpüğü ve çamuru akıt', done: 0.92 },
    { id: 'kurut', name: 'Kurut', text: 'Sıcak havayla kurut', done: 0.88 }
];
/** Kuaförün adımları; ardından süs takılır */
export const GROOM = [
    { id: 'tara', name: 'Tara', text: 'Dolaşan tüyleri tara', done: 0.88 },
    { id: 'kes', name: 'Kes', text: 'Uzayan tüyleri kısalt', done: 0.9 }
];
/** Koyun kırkma ve toynak temizliğinin adımları */
export const SHEAR = [
    { id: 'kirp', name: 'Kırk', text: 'Makineyi yünün üstünde gezdir', done: 0.9 },
    { id: 'firca', name: 'Fırçala', text: 'Kalan yünleri fırçala', done: 0.88 }
];
export const HOOF = [
    { id: 'kazi', name: 'Kazı', text: 'Toynağa sıkışan çamuru kazı', done: 0.92 },
    { id: 'sil', name: 'Fırçala', text: 'Kalan tozu fırçala', done: 0.92 },
    { id: 'yagla', name: 'Yağla', text: 'Toynağı yağla, parlasın', done: 0.92 }
];
export const STEPS = { yika: WASH, tara: GROOM, kirk: SHEAR, nal: HOOF };
export const WEARS = { kurdele: 'Kurdele', fular: 'Fular', cicek: 'Çiçek' };
export const FOODS = { kopek: 'Köpek maması', kedi: 'Kedi maması' };

/** Cinsin geldiği ilk gün ve kabına konacak mama (0..1) */
export const GUESTS = { golden: { from: 1, kind: 'kopek', meal: 0.74 }, tekir: { from: 1, kind: 'kedi', meal: 0.46 }, husky: { from: 2, kind: 'kopek', meal: 0.68 }, van: { from: 3, kind: 'kedi', meal: 0.52 },
    corgi: { from: 4, kind: 'kopek', meal: 0.56 }, siyam: { from: 5, kind: 'kedi', meal: 0.42 }, dalmacyali: { from: 7, kind: 'kopek', meal: 0.7 }, british: { from: 9, kind: 'kedi', meal: 0.56 }, pug: { from: 11, kind: 'kopek', meal: 0.48 }, ankara: { from: 13, kind: 'kedi', meal: 0.46 }, kanis: { from: 15, kind: 'kopek', meal: 0.54 }, iran: { from: 17, kind: 'kedi', meal: 0.5 }, kangal: { from: 20, kind: 'kopek', meal: 0.8 } };
/** Süsler: her bölümün ilki dükkânla gelir. Alınan her süs bahşişi yüzde bir artırır */
export const DECOR = {
    duvar: { name: 'Duvar', items: { pati: ['Pati', 0], cizgi: ['Nane çizgi', 260], cicek: ['Çiçekli', 420], gece: ['Yıldızlı', 680] } },
    zemin: { name: 'Zemin', items: { mese: ['Meşe', 0], ceviz: ['Ceviz', 300], nane: ['Nane dama', 480], seker: ['Şeker dama', 620] } },
    kose: { name: 'Köşe', items: { saksi: ['Saksı', 0], ayicik: ['Dev ayıcık', 360], akvaryum: ['Akvaryum', 750], papagan: ['Papağan', 980] } },
    isik: { name: 'Tavan', items: { flama: ['Flama', 0], ampul: ['Ampuller', 280], balon: ['Balonlar', 340], yildiz: ['Ay ve yıldız', 560] } },
    onluk: { name: 'Önlük', items: { yesil: ['Yeşil', 0], mercan: ['Mercan', 150], mavi: ['Mavi', 150], mor: ['Mor', 220] } }
};
const priceOf = (slot, id) => DECOR[slot]?.items[id]?.[1];
export const owns = (shop, slot, id) => priceOf(slot, id) === 0 || shop.own.includes(`${slot}.${id}`);
/** Süs alır ya da eldekini takar; parası yetmezse null */
export function decorate(shop, slot, id) {
    const price = priceOf(slot, id); if (price === undefined) return null;
    const mine = owns(shop, slot, id); if (!mine && shop.cash < price) return null;
    return { ...shop, cash: shop.cash - (mine ? 0 : price), own: mine ? shop.own : [...shop.own, `${slot}.${id}`], look: { ...shop.look, [slot]: id } };
}
export const charm = (shop) => 1 + shop.own.length * 0.01;
/** Bahçenin hayvanları; tavuklar dükkânındır */
export const FARM = { koyun: { need: 'kirk' }, midilli: { need: 'nal' }, tavuk: { need: 'yumurta' } };
export const FRIENDS = [...Object.keys(GUESTS), ...Object.keys(FARM)];
/** Kaba konacak miktar; obur olan daha çok ister */
export const mealOf = (g) => Math.min(0.86, GUESTS[g.pet.breed].meal + (g.mood === 'obur' ? 0.14 : 0));
export const MEAL_ROOM = 0.13;      // istenen miktardan bu kadar sapma kusursuz sayılmaya yakın

export const UPGRADES = {
    kuvet: { name: 'Geniş duş', about: 'Yıkama kısalır', prices: [120, 320, 700] },
    minder: { name: 'Rahat minder', about: 'Sabır artar', prices: [90, 260, 560] },
    ayakkabi: { name: 'Hafif ayakkabı', about: 'Hızlı yürürsün', prices: [80, 240, 520] },
    mama: { name: 'Taze mama', about: 'Mama kazancı artar', prices: [110, 300, 640] },
    tarak: { name: 'Usta tarak', about: 'Kuaför kısalır', prices: [130, 330, 680], room: 'kuafor' },
    raf: { name: 'Büyük raf', about: 'Rafa çok ürün sığar', prices: [120, 280, 560], room: 'magaza' },
    canta: { name: 'Hekim çantası', about: 'Muayene kısalır', prices: [150, 360, 720], room: 'veteriner' },
    yatak: { name: 'Rahat yatak', about: 'Geceler çok kazandırır', prices: [140, 340, 700], room: 'pansiyon' },
    makas: { name: 'Keskin alet', about: 'Kırkma ve toynak kısalır', prices: [160, 380, 760], room: 'bahce' }
};
const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));
/** Kayıttan okunan dükkân; eksik ya da bozuk alanlar başlangıç değerini alır */
export function shopOf(saved) {
    const own = [...new Set(Array.isArray(saved?.own) ? saved.own : [])].filter(k => typeof k === 'string' && priceOf(...k.split('.')) > 0);
    return {
        day: Math.max(1, whole(saved?.day)), cash: whole(saved?.cash),
        up: Object.fromEntries(Object.entries(UPGRADES).map(([id, u]) => [id, Math.min(u.prices.length, whole(saved?.up?.[id]))])),
        rooms: Object.fromEntries(Object.keys(ROOMS).map(id => [id, whole(saved?.rooms?.[id]) ? 1 : 0])),
        book: Object.fromEntries(FRIENDS.map(id => [id, whole(saved?.book?.[id])])),
        // Pansiyonda kalanlar: nights sahibinin gelmesine kalan gün, slept kaldığı gece, miss kaçırılan isteği
        stay: (Array.isArray(saved?.stay) ? saved.stay : []).filter(b => GUESTS[b?.breed]).slice(0, NOOKS.length).map(b => ({ breed: b.breed, mood: b.mood in MOODS ? b.mood : 'sakin', who: whole(b.who), tone: whole(b.tone) % 4, nights: Math.max(1, whole(b.nights)), slept: whole(b.slept), miss: whole(b.miss), pay: whole(b.pay) })),
        pups: (Array.isArray(saved?.pups) ? saved.pups : []).filter(p => GUESTS[p?.breed]).slice(0, PENS.length).map(p => ({ ...pupOf(p), trust: Math.min(TRUST, whole(p.trust)) })),
        album: (Array.isArray(saved?.album) ? saved.album : []).filter(p => GUESTS[p?.breed]).slice(-ALBUM).map(p => ({ ...pupOf(p), who: whole(p.who), day: whole(p.day), best: p.best ? 1 : 0 })),
        homes: whole(saved?.homes), own,
        look: Object.fromEntries(Object.entries(DECOR).map(([slot, d]) => { const id = saved?.look?.[slot]; return [slot, id in d.items && owns({ own }, slot, id) ? id : Object.keys(d.items)[0]]; }))
    };
}
const pupOf = (p) => ({ breed: p.breed, mood: p.mood in MOODS ? p.mood : 'sakin', name: PET_NAMES.includes(p.name) ? p.name : PET_NAMES[0], tone: whole(p.tone) % 4 });
/** Yuva arayan yeni hayvan; içeridekilerle adı ve mümkünse cinsi çakışmaz */
export function newPup(day, rnd, others) {
    const open = Object.keys(GUESTS).filter(b => GUESTS[b].from <= day), fresh = open.filter(b => !others.some(p => p.breed === b)), pool = fresh.length ? fresh : open, names = PET_NAMES.filter(n => !others.some(p => p.name === n)), moods = Object.keys(MOODS), any = (l) => l[Math.floor(rnd() * l.length)];
    return { breed: any(pool), mood: any(moods), name: any(names), tone: Math.floor(rnd() * 4), trust: 0 };
}
/** Alınabiliyorsa yeni dükkân, alınamıyorsa null */
export function buy(shop, id) {
    const level = shop.up[id], u = UPGRADES[id], price = u?.prices[level];
    return price === undefined || (u.room && !shop.rooms[u.room]) || shop.cash < price ? null : { ...shop, cash: shop.cash - price, up: { ...shop.up, [id]: level + 1 } };
}
export const nextRoom = (shop) => Object.keys(ROOMS).find(id => !shop.rooms[id]);
/** Bölümler sırayla açılır */
export function buyRoom(shop, id) {
    if (id !== nextRoom(shop) || shop.cash < ROOMS[id].price) return null;
    const next = { ...shop, cash: shop.cash - ROOMS[id].price, rooms: { ...shop.rooms, [id]: 1 } };
    // Yuva köşesi iki hayvanla açılır
    if (id === 'yuva') { const rnd = rng(shop.day * 97 + shop.cash), one = newPup(shop.day, rnd, []); next.pups = [one, newPup(shop.day, rnd, [one])]; }
    return next;
}
export const brush = (shop, need = 'yika') => 1 + shop.up[{ tara: 'tarak', kirk: 'makas', nal: 'makas' }[need] || 'kuvet'] * 0.22;

const dist = (a, b, c, d) => Math.hypot(a - c, b - d);
export function rng(seed) { let s = (seed % 2147483646 + 2147483646) % 2147483646 + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

/** Günün müşterileri: ne zaman, hangi cins, ne istiyor */
export function planDay(day, rnd, rooms = {}, stay = [], pups = []) {
    const count = Math.min(rooms.bahce ? 5 : rooms.yuva ? 6 : rooms.pansiyon ? 7 : rooms.magaza ? 8 : rooms.kuafor ? 9 : 10, 3 + Math.ceil(day * 0.7)), open = Object.keys(GUESTS).filter(b => GUESTS[b].from <= day), fresh = open.find(b => GUESTS[b].from === day && day > 1), list = [];
    let at = 1.2, last = null;
    for (let i = 0; i < count; i++) {
        let breed = i === 0 && fresh ? fresh : open[Math.floor(rnd() * open.length)];
        if (breed === last) breed = open[(open.indexOf(breed) + 1) % open.length];
        last = breed;
        const can = rooms.veteriner ? ['yika', 'bak', 'tara', 'besle', 'bak', 'yika'] : rooms.kuafor ? ['yika', 'tara', 'yika', 'besle', 'tara'] : ['yika', 'yika', 'besle'], first = day === 1 ? ['yika', 'besle'][i] : undefined;
        const needs = [first || can[Math.floor(rnd() * can.length)]];
        if (day > 1 && rnd() < Math.min(0.45, 0.12 + day * 0.05)) needs.push(can.find(n => n !== needs[0] && (n !== 'yika' || rnd() < 0.6)) || 'besle');
        const moods = Object.keys(MOODS).slice(1);
        list.push({ at, breed, needs, dirt: 0.75 + rnd() * 0.25, mood: day > 2 && rnd() < 0.55 ? moods[Math.floor(rnd() * moods.length)] : 'sakin' });
        at += (Math.max(13, 24 - day * 0.8) + (rooms.kuafor ? 2 : 0) + (rooms.magaza ? 4 : 0)) * (0.8 + rnd() * 0.4);
    }
    // Alışverişe gelenler hayvanlı müşterilerin arasına serpilir
    if (rooms.magaza) { const kinds = Object.keys(GOODS), n = Math.min(rooms.bahce ? 2 : rooms.pansiyon ? 3 : 5, 1 + Math.floor(day / 4)); for (let i = 0; i < n; i++) list.push({ at: 6 + (i + rnd() * 0.7) / n * at, buys: kinds[Math.floor(rnd() * kinds.length)] }); }
    if (rooms.pansiyon) {
        // Boş oda kadar yeni misafir; kalanların günde bir iki isteği, gidenlerin sahibi
        const free = NOOKS.length - stay.length, fresh = list.filter(p => p.needs);
        for (let i = 0; i < Math.min(free, 2); i++) fresh[1 + i * 2]?.needs.splice(0, 2, ...(rnd() < 0.3 ? ['yika', 'kal'] : ['kal']));
        stay.forEach((b, slot) => {
            if (b.nights <= 1) { list.push({ at: 10 + rnd() * at * 0.5, pickup: true, slot }); return; }
            const two = stay.length < 3;
            list.push({ at: 5 + rnd() * at * 0.3, wish: rnd() < 0.5 || two ? 'besle' : 'oyna', slot }); if (two) list.push({ at: at * (0.5 + rnd() * 0.3), wish: 'oyna', slot });
        });
    }
    if (rooms.yuva && pups.length) for (let i = 0; i < (pups.length > 2 && rnd() < 0.5 ? 2 : 1); i++) list.push({ at: at * (0.15 + i * 0.45 + rnd() * 0.25), family: true });
    // Çiftçiler: önce biri koyunla, biri midilliyle; günler ilerleyince üçüncüsü
    if (rooms.bahce) { const first = rnd() < 0.5 ? 0 : 1; for (let i = 0; i < (rnd() < 0.5 ? 3 : 2); i++) { const breed = ['koyun', 'midilli'][(first + i) % 2]; list.push({ at: 4 + at * (i * 0.34 + rnd() * 0.16), farm: true, breed, needs: [FARM[breed].need], dirt: 0, mood: ['sakin', 'sakin', 'urkek'][Math.floor(rnd() * 3)] }); } }
    return list.sort((a, b) => a.at - b.at);
}
export const starsFor = (happy, lost) => happy >= 0.72 && !lost ? 3 : happy >= 0.5 && lost < 3 ? 2 : 1;

export class Day {
    constructor(shop, seed = 1, people = 6) {
        this.shop = shop; this.rnd = rng(seed * 7919 + shop.day * 31); this.plan = planDay(shop.day, this.rnd, shop.rooms, shop.stay, shop.pups);
        this.seats = SEATS.slice(0, shop.rooms.veteriner ? 5 : shop.rooms.kuafor ? 4 : 3); this.store = storeOf(shop.rooms); this.blocks = blocksOf(shop.rooms); this.bottom = bottomOf(shop.rooms); this.open = Object.keys(STATIONS).filter(n => !STATIONS[n].room || shop.rooms[STATIONS[n].room]);
        // Raf her sabah yarı dolu açılır
        this.shoppers = []; this.stock = Object.fromEntries(Object.keys(GOODS).map(k => [k, Math.ceil(shelfRoom(shop) / 2)])); this.box = 0; this.sold = 0;
        this.total = this.plan.length; this.people = people;
        this.time = 0; this.ids = 0; this.guests = []; this.events = []; this.care = null; this.over = false;
        this.earned = 0; this.tips = 0; this.served = 0; this.lost = 0; this.joy = 0; this.book = {};
        this.me = { x: 0, z: 1, px: 0, pz: 1, dx: 0, dz: 1, vx: 0, vz: 0, ux: 0, uz: 0, pace: 0, lead: null };
        this.trail = []; this.missed = 0;
        // Dün geceden kalanlar odalarında uyanır; sahibi gelene kadar state 'oda'
        shop.stay.forEach((b, slot) => { const n = NOOKS[slot]; this.guests.push({ id: ++this.ids, slot, who: b.who % people, seat: null, state: 'oda', x: DOOR.x, z: DOOR.z, px: DOOR.x, pz: DOOR.z, dx: 0, dz: 1, pace: 0, left: 1, needs: [], quality: 1, mood: b.mood, stay: { ...b, nights: b.nights - 1, slept: b.slept + 1 }, pet: { breed: b.breed, dirt: 0, shag: 0, wear: null, tone: b.tone, x: n.x, z: n.z, px: n.x, pz: n.z, dx: 0, dz: 1, pace: 0, with: 'room' } }); });
        // Yuva arayanlar; her sabah bir kez sevilmek ister
        this.families = []; this.album = []; this.newcomers = 0;
        // Kümes: sabah yumurtalar hazırdır, toplandıktan sonra bir kez daha yumurtlarlar
        this.eggs = shop.rooms.bahce ? 5 : 0; this.lay = 0; this.laid = 1; this.picked = 0; this.coop = { id: 'kumes', pet: { breed: 'tavuk', tone: 0 }, mood: 'sakin', needs: [] };
        this.pups = (shop.rooms.yuva ? shop.pups : []).map((p, slot) => { const n = PENS[slot]; return { id: ++this.ids, slot, pup: { ...p }, mood: p.mood, state: 'yuva', needs: ['sevgi'], left: 1, pet: { breed: p.breed, dirt: 0, shag: 0, wear: null, tone: p.tone, x: n.x, z: n.z, px: n.x, pz: n.z, dx: 0.2, dz: 1, pace: 0, with: 'pen' } }; });
    }
    say(type, more) { this.events.push({ type, ...more }); }
    steer(x, z) { this.me.ux = x; this.me.uz = z; }
    get patience() { return (62 - Math.min(16, this.shop.day * 1.2) + (this.shop.rooms.magaza ? 8 : 0)) * (1 + this.shop.up.minder * 0.18); }
    get speed() { return 3.3 * (1 + this.shop.up.ayakkabi * 0.13); }
    step(dt = STEP) {
        if (this.over) return;
        // Bakım sırasında bekleyenlerin sabrı daha yavaş tükenir
        const slow = this.care ? 0.6 : 1;
        this.time += dt * slow;
        for (const o of [this.me, ...this.shoppers, ...this.families, ...this.guests, ...this.guests.map(g => g.pet)]) { o.px = o.x; o.pz = o.z; }
        this.stepMe(dt); this.arrive(); this.stepGuests(dt, slow); this.stepShoppers(dt, slow); this.stepFamilies(dt, slow); this.stepCoop(dt); if (this.shop.rooms.bahce) this.stepHelper(dt); this.touch();
        if (!this.plan.length && !this.shoppers.length && !this.families.length && this.guests.every(g => g.state === 'oda' && g.pet.with === 'room' && !g.needs.length)) { this.over = true; this.say('over', { won: this.served > 0 }); }
    }
    arrive() {
        // Yer yoksa hayvanlı müşteri bekler, arkasındaki alışverişçi yine girebilir
        const seat = this.seats.findIndex((_, i) => !this.guests.some(g => g.seat === i && g.state !== 'git')), room = this.shoppers.filter(s => s.state !== 'git').length < 3;
        const lodger = (p) => this.guests.find(g => g.slot === p.slot && g.stay);
        const bay = this.shop.rooms.bahce ? YARD.findIndex((_, i) => !this.guests.some(g => g.farm && g.bay === i && g.state !== 'git')) : -1;
        const next = this.plan.find(p => p.at <= this.time && (p.farm ? bay >= 0 : p.buys ? room : p.family ? !this.families.some(f => f.state !== 'git') : p.wish ? !lodger(p)?.needs.length && lodger(p)?.pet.with === 'room' : seat >= 0));
        if (!next) return;
        this.plan.splice(this.plan.indexOf(next), 1);
        if (next.wish) { const g = lodger(next); g.needs = [next.wish]; g.left = 1; g.quality = 1; this.say('wish', { guest: g }); return; }
        if (next.pickup) { const g = lodger(next); if (g.pet.with === 'room') g.needs = []; Object.assign(g, { state: 'gel', seat, x: DOOR.x, z: DOOR.z, px: DOOR.x, pz: DOOR.z, left: 1, pickup: true }); this.say('come', { guest: g }); return; }
        const { x, z } = next.farm ? GATE : DOOR, used = [...this.guests, ...this.shoppers, ...this.families].map(g => g.who); let who = Math.floor(this.rnd() * this.people);
        for (let i = 0; i < this.people && used.includes(who); i++) who = (who + 1) % this.people;
        if (next.family) {
            // İstek içerideki bir hayvana göre kurulur; uygun biri hep bulunur. Hepsi yuva bulduysa aile gelmez
            const goal = this.pups[Math.floor(this.rnd() * this.pups.length)]?.pup;
            if (!goal) { this.total--; return; }
            const f = { id: ++this.ids, who, kind: GUESTS[goal.breed].kind, mood: goal.mood, state: 'gel', x, z, px: x, pz: z, dx: 0, dz: 1, pace: 0, left: 1 };
            this.families.push(f); this.say('family', { family: f }); return;
        }
        if (next.buys) { const s = { id: ++this.ids, who, buys: next.buys, state: 'gel', x, z, px: x, pz: z, dx: 0, dz: 1, pace: 0, left: 1, has: false }; this.shoppers.push(s); this.say('shopper', { shopper: s }); return; }
        const wears = Object.keys(WEARS), g = { id: ++this.ids, who, seat, wish: wears[Math.floor(this.rnd() * wears.length)], state: 'gel', x, z, px: x, pz: z, dx: 0, dz: 1, pace: 0, left: 1, needs: [...next.needs], quality: 1, mood: next.mood, ache: next.needs.includes('bak') ? Object.keys(ACHES)[Math.floor(this.rnd() * 4)] : null };
        if (next.farm) Object.assign(g, { farm: true, seat: null, bay });
        g.pet = { id: g.id, breed: next.breed, dirt: next.needs.includes('yika') ? next.dirt : 0, shag: next.needs.includes('tara') || next.needs.includes('kirk') ? 1 : 0, wear: null, tone: Math.floor(this.rnd() * 4), x: x + (g.farm ? 0.8 : -0.6), z: z - (g.farm ? 0 : 0.5), dx: 0, dz: 1, pace: 0, with: 'owner' }; g.pet.px = g.pet.x; g.pet.pz = g.pet.z;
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
        h.x = Math.max(-ROOM.x, Math.min(ROOM.x, h.x + h.vx * dt)); h.z = Math.max(ROOM.top, Math.min(this.bottom, h.z + h.vz * dt));
        for (const b of this.blocks) this.push(h, b, 0.3);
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
            const s = g.farm ? YARD[g.bay] : this.seats[g.seat], p = g.pet;
            if (g.state === 'oda') {
                if (g.needs.length && p.with === 'room' && !(g.left = Math.max(0, g.left - dt * slow / this.patience * 0.6))) { g.needs = []; g.left = 1; g.stay.miss++; this.missed++; this.say('sulk', { guest: g }); }
            } else if (g.state === 'gel') {
                // Önce sıranın hizasına, sonra yerine yürür
                if (!g.farm && g.z < s.z - 0.05 && Math.abs(g.x - DOOR.x) < 0.6) this.go(g, DOOR.x + 0.1, s.z, 2.1, dt);
                else if (this.go(g, s.x, s.z, 2.1, dt)) { g.state = 'bekle'; g.pace = 0; g.dx = -1; g.dz = 0.25; this.say('wait', { guest: g }); }
            } else if (g.state === 'bekle') {
                g.pace = 0;
                if (p.with !== 'station') g.left -= dt * slow / this.patience * (p.with === 'me' ? 0.55 : 1) * (g.mood === 'uykucu' ? 0.75 : 1) * (g.farm ? 0.5 : 1);
                if (g.left <= 0 && p.with !== 'me') { g.left = 0; g.state = 'git'; this.lost++; this.say('lost', { guest: g }); }
                g.left = Math.max(0, g.left);
            } else if (g.state === 'git') {
                this.leave(g, dt);
            }
            this.stepPet(g, p, dt);
        }
        // Sahibi beklemekten sıkılıp giden misafir odasında bir gece daha kalır
        for (const g of this.guests) if (g.gone && g.pickup && g.pet.with === 'room') { g.gone = g.pickup = false; g.state = 'oda'; g.seat = null; g.stay.nights = 1; }
        this.guests = this.guests.filter(g => !g.gone);
    }
    leave(o, dt) { if (o.farm) { if (this.go(o, GATE.x, GATE.z, 2.2, dt)) o.gone = true; return; } if (Math.abs(o.x - DOOR.x) > 0.15 && o.z > DOOR.z + 0.7) this.go(o, DOOR.x, o.z, 2.4, dt); else if (this.go(o, DOOR.x, DOOR.z, 2.4, dt)) o.gone = true; }
    /** Kümes: toplanınca bir süre sonra yeniden yumurtlanır; folluktaki tavuk oturur, kalkar, yine oturur */
    stepCoop(dt) {
        if (this.lay > 0 && (this.lay -= dt) <= 0) { this.eggs = 4; this.laid++; this.say('laid', {}); }
        const c = this.care;
        if (c?.state !== 'topla') return;
        for (const n of c.nests) if (n.hen && (n.t -= dt) <= 0) { n.up = !n.up; n.t = n.up ? 1.5 + this.rnd() * 0.5 : 1 + this.rnd() * 1.1; if (n.up && n.eggs) this.say('stood', {}); }
    }
    /** Çırak kasada durur: ödemeyi alır, arada rafı tamamlar */
    stepHelper(dt) {
        const h = this.helper ||= { wait: 0, fill: 6 }, buyer = this.shoppers.find(s => s.state === 'kasa' && s.there);
        h.wait = buyer ? h.wait + dt : 0; if (h.wait > 1.6) { h.wait = 0; this.sell(buyer); }
        if (!this.missing) h.fill = 6; else if ((h.fill -= dt) <= 0) { h.fill = 5; const low = Object.keys(GOODS).sort((a, b) => this.stock[a] - this.stock[b])[0]; this.stock[low]++; this.say('stack', {}); }
    }
    gather() {
        this.stand(COOP.stand); const eggs = NESTS.map(() => 1), free = Math.floor(this.rnd() * NESTS.length); for (let i = NESTS.length; i < this.eggs; i++) eggs[(free + i) % NESTS.length]++;
        this.care = { need: 'yumurta', guest: this.coop, step: 0, state: 'topla', faults: 0, got: 0, all: this.eggs, nests: eggs.map((n, i) => ({ eggs: n, hen: i !== free, up: false, t: 0.6 + this.rnd() * 1.2 })) };
        this.say('care', { need: 'yumurta', guest: this.coop });
    }
    /** Folluğa uzanma: tavuk oturuyorsa gagalar, kalkmışsa bir yumurta alınır */
    grab(i) {
        const c = this.care, n = c?.nests?.[i];
        if (c?.state !== 'topla' || !n?.eggs) return null;
        if (n.hen && !n.up) { c.faults++; n.t += 0.25; this.say('peck', { nest: i }); return false; }
        n.eggs--; c.got++; this.say('egg', { nest: i });
        if (c.got === c.all) { c.state = 'poz'; c.left = 1.1; c.quality = 1; }
        return true;
    }
    /** Alışverişe gelenler: rafa gider, ürün varsa alır, kasada bekler */
    stepShoppers(dt, slow) {
        const { raf, kasa } = this.store, line = this.shoppers.filter(s => s.state === 'kasa');
        for (const s of this.shoppers) {
            if (s.state === 'gel') {
                const [x, z] = raf.front[s.id % 2];
                if (s.z < z - 0.05 && Math.abs(s.x - DOOR.x) < 0.6) this.go(s, DOOR.x, z, 2.3, dt); else if (this.go(s, x, z, 2.3, dt)) { s.state = 'raf'; s.pace = 0; s.dx = 0; s.dz = -1; s.look = 0.9; }
            } else if (s.state === 'raf') {
                s.pace = 0; s.look -= dt;
                if (s.look <= 0 && this.stock[s.buys] > 0) { this.stock[s.buys]--; s.has = true; s.state = 'kasa'; s.left = Math.min(1, s.left + 0.25); this.say('grab', { shopper: s }); }
            } else if (s.state === 'kasa') {
                const [x, z] = kasa.queue[Math.min(2, line.indexOf(s))];
                s.there = this.go(s, x, z, 2.3, dt); if (s.there) { s.pace = 0; s.dx = 0.1; s.dz = -1; }
            } else this.leave(s, dt);
            if (s.state === 'raf' || (s.state === 'kasa' && s.there)) {
                s.left = Math.max(0, s.left - dt * slow / this.patience * 0.6);
                if (!s.left) { if (s.has) { this.stock[s.buys] = Math.min(shelfRoom(this.shop), this.stock[s.buys] + 1); s.has = false; } s.state = 'git'; this.lost++; this.say('lost', { guest: s }); }
            }
        }
        this.shoppers = this.shoppers.filter(s => !s.gone);
    }
    stepFamilies(dt, slow) {
        for (const f of this.families) {
            if (f.state === 'gel') { if (f.z < MEET.z - 0.05 && Math.abs(f.x - DOOR.x) < 0.6) this.go(f, DOOR.x, MEET.z, 2.4, dt); else if (this.go(f, MEET.x, MEET.z, 2.4, dt)) { f.state = 'bekle'; f.pace = 0; f.dx = -1; f.dz = 0.15; } }
            else if (f.state === 'bekle') { if (this.care?.family !== f) f.left = Math.max(0, f.left - dt * slow / this.patience * 0.5); if (!f.left) { f.state = 'git'; this.lost++; this.say('lost', { guest: f }); } }
            else this.leave(f, dt);
        }
        this.families = this.families.filter(f => !f.gone);
    }
    get family() { return this.families.find(f => f.state === 'bekle'); }
    /** Bölmenin önünde sevgi bekleyeni okşama */
    cuddle(g) { this.stand(PENS[g.slot].front); this.care = { need: 'sevgi', guest: g, step: 0, state: 'sev', calm: 0, faults: 0 }; this.say('care', { need: 'sevgi', guest: g }); }
    /** Aileyle görüşme: hayvanlar arasında gezilir, biri önerilir */
    meet(f) { this.stand(PENS[1].front); this.care = { need: 'yuva', family: f, guest: this.pups[0], look: 0, step: 0, state: 'aile', faults: 0 }; this.say('care', { need: 'yuva', family: f }); }
    stand([x, z]) { Object.assign(this.me, { x, z, px: x, pz: z, dx: 0, dz: -1, pace: 0 }); }
    browse(by) { const c = this.care, n = this.pups.length; if (c?.state !== 'aile' || n < 2) return false; c.look = (c.look + by + n) % n; c.guest = this.pups[c.look]; this.say('browse', {}); return true; }
    offer() {
        const c = this.care;
        if (c?.state !== 'aile') return null;
        const g = c.guest, match = judge(c.family, g.pup);
        if (match === 'tur' || match === 'huy') { c.faults++; this.say('refuse', { why: match, guest: g }); return match; }
        c.state = 'poz'; c.left = 3.4; c.match = match; this.say('match', { match, guest: g, family: c.family });
        return match;
    }
    /** Bugün uygun hayvan yok: aile kırılmadan ayrılır */
    decline() { const c = this.care; if (c?.state !== 'aile') return; this.served++; this.joy += 0.55; c.family.state = 'git'; this.care = null; this.trail.length = 0; this.say('decline', { family: c.family }); }
    /** Hayvan yeni ailesiyle çıkar; aile gönlünden kopanı bağışlar */
    adopt() {
        const { guest: g, family: f, match, faults } = this.care, best = match === 'harika' && !faults, gift = 60 + g.pup.trust * 25 + (match === 'harika' ? 60 : 0);
        this.pups = this.pups.filter(p => p !== g); this.families = this.families.filter(o => o !== f);
        this.album.push({ breed: g.pup.breed, mood: g.pup.mood, name: g.pup.name, tone: g.pup.tone, who: f.who, day: this.shop.day, best: best ? 1 : 0 });
        this.served++; this.joy += Math.max(0.5, (match === 'harika' ? 1 : 0.8) - faults * 0.1); this.earned += gift;
        this.guests.push({ ...g, state: 'git', needs: [], who: f.who, kid: true, happy: 1, seat: null, x: f.x, z: f.z, px: f.x, pz: f.z, dx: 0, dz: -1, pace: 0, pet: { ...g.pet, with: 'owner' } });
        this.care = null; this.trail.length = 0; this.say('adopt', { guest: g, family: f, gift, best });
    }
    get missing() { const top = shelfRoom(this.shop); return Object.values(this.stock).reduce((n, v) => n + top - v, 0); }
    stepPet(g, p, dt) {
        if (p.with === 'station') { if (this.care?.need === 'oyna') this.stepPlay(p, dt); else p.pace = 0; return; }
        if (p.with === 'room') { const n = NOOKS[g.slot]; p.x = n.x; p.z = n.z; p.dx = 0.15; p.dz = 1; p.pace = 0; return; }
        if (p.with === 'me') {
            // Bakıcının geçtiği yerden peşinden gelir
            const h = this.me, d = dist(p.x, p.z, h.x, h.z);
            if (d < 0.85) { p.pace = 0; p.dx = (h.x - p.x) / (d || 1); p.dz = (h.z - p.z) / (d || 1); return; }
            const t = this.trail; while (t.length > 2 && dist(p.x, p.z, t[0][0], t[0][1]) < 0.25) t.shift();
            const [x, z] = t[0] || [h.x, h.z];
            this.go(p, x, z, Math.min(this.speed * 1.25, 1.2 + d * 2.4) * (g.mood === 'uykucu' ? 0.62 : 1), dt);
            return;
        }
        const wait = g.state === 'bekle', x = wait ? g.x - (g.farm ? 0.95 : 0.72) : g.x - g.dx * 0.75 - g.dz * 0.25, z = wait ? g.z + 0.25 : g.z - g.dz * 0.75;
        if (dist(p.x, p.z, x, z) > (wait ? 0.05 : 0.25)) this.go(p, x, z, 2.9, dt); else p.pace = 0;
        if (wait && !p.pace) { p.dx = -0.9; p.dz = 0.5; }
    }
    /** Yakınına gelince olanlar: hayvanı al, bakıma başla, sahibine ver */
    touch() {
        const h = this.me;
        if (this.care) return;
        if (h.lead) {
            const g = h.lead, home = NOOKS[g.slot];
            // Uykucu arkada kalır, gelmesi beklenir
            if (g.mood === 'uykucu' && dist(g.pet.x, g.pet.z, h.x, h.z) > 1.5) return;
            if (!g.needs.length && g.state === 'oda') { if (dist(h.x, h.z, ...home.front) < 0.95) this.settle(g); return; }
            if (g.needs[0] === 'kal') { const slot = this.freeNook(); if (slot >= 0 && h.z < -3 && h.x < -0.7) this.board(g, slot); return; }
            if (!g.needs.length) { if (dist(h.x, h.z, g.x, g.z) < 1.35) this.finish(g); return; }
            for (const need of g.needs) { if (need === 'kal') continue; const [x, z] = STATIONS[need].stand; if (dist(h.x, h.z, x, z) < 0.62) { this.begin(g, need); return; } }
            return;
        }
        if (this.shop.rooms.yuva && !this.box && h.z > PENS[0].z + 0.6 && h.z < 18.9 && h.x < 0) {
            if (this.family && this.pups.length) { this.meet(this.family); return; }
            const g = this.pups.filter(p => p.needs.length).find(p => dist(h.x, h.z, ...PENS[p.slot].front) < 0.6);
            if (g) { this.cuddle(g); return; }
        }
        if (this.eggs && !this.box && dist(h.x, h.z, ...COOP.stand) < 0.75) { this.gather(); return; }
        if (this.shop.rooms.magaza && !this.shop.rooms.bahce) {
            const { raf, depo, kasa } = this.store;
            if (this.box) {
                // Kutudaki ürünler en az olandan başlayarak rafa dizilir
                if (dist(h.x, h.z, ...raf.fill) < 0.75 || (h.z > raf.z && h.z < raf.z + 1.5 && h.x < raf.x + raf.w / 2)) { const top = shelfRoom(this.shop); let n = 0; while (this.box) { const low = Object.keys(GOODS).sort((a, b) => this.stock[a] - this.stock[b])[0]; if (this.stock[low] >= top) break; this.stock[low]++; this.box--; n++; } this.box = 0; this.say('fill', { n }); }
                return;
            }
            const buyer = this.shoppers.filter(s => s.state === 'kasa' && s.there)[0];
            if (buyer && dist(h.x, h.z, ...kasa.serve) < 0.8) { this.sell(buyer); return; }
            if (this.missing && dist(h.x, h.z, depo.x, depo.z) < 1.2) { this.box = Math.min(CRATE, this.missing); this.say('box', {}); return; }
        }
        // Odadaki misafir isteği varsa ya da sahibi geldiyse çıkar
        const near = this.guests.filter(g => this.waits(g)).map(g => [dist(h.x, h.z, ...this.spotOf(g)), g]).sort((a, b) => a[0] - b[0])[0];
        if (near && near[0] < 1.05) { const g = near[1]; g.pet.with = 'me'; h.lead = g; this.trail.length = 0; this.trail.push([h.x, h.z]); this.say('take', { guest: g }); }
    }
    /** Bu hayvan bakıcıyı bekliyor mu, nerede */
    waits(g) { return g.pet.with === 'room' ? (g.state === 'oda' ? g.needs.length > 0 : g.state === 'bekle') : g.state === 'bekle' && g.pet.with === 'owner'; }
    spotOf(g) { return g.pet.with === 'room' ? NOOKS[g.slot].front : [g.x - 0.4, g.z]; }
    freeNook() { return this.shop.rooms.pansiyon ? NOOKS.findIndex((_, i) => !this.guests.some(g => g.stay && g.slot === i)) : -1; }
    /** Yeni misafir odasına yerleşir, sahibi gider; asıl ücret dönüşte ödenir */
    board(g, slot) {
        const nights = this.rnd() < 0.55 ? 1 : 2, happy = Math.min(1, 0.3 + g.left * 0.85), pay = Math.round((g.pay || 0) + NEEDS.kal.pay);
        this.me.lead = null; this.served++; this.joy += happy; this.earned += pay;
        // Sahibi ayrı bir kişi olarak kapıya yürür
        this.guests.push({ id: ++this.ids, slot, who: g.who, seat: null, state: 'oda', x: DOOR.x, z: DOOR.z, px: DOOR.x, pz: DOOR.z, dx: 0, dz: 1, pace: 0, left: 1, needs: [], quality: 1, mood: g.mood, stay: { breed: g.pet.breed, mood: g.mood, who: g.who, tone: g.pet.tone, nights, slept: 0, miss: 0, pay: 0 }, pet: { ...g.pet, with: 'room' } });
        g.state = 'git'; g.happy = happy; g.pet.with = 'gone';
        this.say('board', { guest: g, lodger: this.guests.at(-1), pay });
    }
    /** İsteği yapılan misafir odasına döner */
    settle(g) {
        this.me.lead = null; g.pet.with = 'room'; this.served++; this.joy += Math.min(1, 0.3 + g.left * 0.85) * g.quality; g.stay.pay += Math.round(g.pay || 0); g.pay = 0; g.left = 1;
        this.say('settle', { guest: g });
    }
    begin(g, need) {
        const s = STATIONS[need], p = g.pet;
        p.with = 'station'; p.x = p.px = s.x; p.z = p.pz = s.z; p.pace = 0;
        // Oyunda bakıcı kenara çekilir, halı görünür
        [this.me.x, this.me.z] = need === 'oyna' ? [-0.85, 1.35] : s.stand; this.me.dx = 0; this.me.dz = -1; this.me.pace = 0;
        const state = { besle: 'sec', bak: 'ara', oyna: 'oyna' }[need] || 'firca', shy = g.mood === 'urkek' && !g.calm && need !== 'besle' && need !== 'oyna';
        this.care = { need, guest: g, step: 0, pour: 0, food: null, state: shy ? 'sev' : state, then: state, calm: 0, found: 0, heal: 0, throws: 0, phase: 'hazir', ball: null, faults: 0 };
        this.say('care', { need, guest: g });
    }
    /** Ürkek hayvan okşandıkça sakinleşir, sonra bakım başlar */
    soothe(dt) { const c = this.care; if (c?.state !== 'sev' || (c.calm += dt / 1.5) < 1) return false; if (c.need === 'sevgi') { c.state = 'poz'; c.left = 1; this.say('calm', { guest: c.guest }); return true; } c.guest.calm = true; c.state = c.then; this.say('calm', { guest: c.guest }); return true; }
    /** Dinleme: near 0..1, ağrıyan yere yakınlık. Yakında kısa süre durunca bulunur */
    listen(near, dt) {
        const c = this.care;
        if (c?.state !== 'ara') return false;
        c.found = Math.max(0, c.found + (near > 0.55 ? dt * (1 + this.shop.up.canta * 0.35) : -dt * 0.4));
        if (c.found < 0.9) return false;
        c.state = 'tani'; c.step = 1; this.say('found', { guest: c.guest });
        return true;
    }
    cure(tool) {
        const c = this.care;
        if (c?.state !== 'tani') return false;
        if (tool !== ACHES[c.guest.ache].tool) { c.faults++; this.say('wrong', { tried: tool }); return false; }
        c.tool = tool; c.state = 'uygula'; c.step = 2; this.say('pick', {});
        return true;
    }
    apply(near, dt) {
        const c = this.care;
        if (c?.state !== 'uygula') return false;
        if (near > 0.45) c.heal += dt * (1 + this.shop.up.canta * 0.35);
        if (c.heal < 1.3) return false;
        c.state = 'poz'; c.step = 3; c.left = 1.4; c.quality = Math.max(0.7, 1 - c.faults * 0.12); this.say('healed', { guest: c.guest });
        return true;
    }
    /** Topu halının çevresinde bir yere atar */
    toss(x, z) {
        const c = this.care, s = STATIONS.oyna;
        if (c?.state !== 'oyna' || c.phase !== 'hazir') return false;
        const d = dist(x, z, s.x, s.z) || 1, r = Math.max(1.1, Math.min(2.3, d)), o = { x: Math.max(-1.3, Math.min(2.3, s.x + (x - s.x) / d * r)), z: Math.max(-3, s.z + (z - s.z) / d * r) };
        c.ball = { ...o, t: 0 }; c.phase = 'uc'; this.say('toss', {});
        return true;
    }
    stepPlay(p, dt) {
        const c = this.care, s = STATIONS.oyna;
        if (c.ball) c.ball.t += dt;
        if (c.phase === 'uc') { if (c.ball.t > 0.2 && this.go(p, c.ball.x, c.ball.z, 4.4, dt) && c.ball.t > 0.75) { c.phase = 'don'; this.say('catch', { guest: c.guest }); } }
        else if (c.phase === 'don') { if (this.go(p, s.x, s.z, 3.4, dt)) { c.phase = 'hazir'; c.ball = null; p.pace = 0; p.dx = 0; p.dz = 1; this.say('fetch', { guest: c.guest }); if (++c.throws >= THROWS) { c.state = 'poz'; c.left = 0.9; c.quality = 1; } } }
        else p.pace = 0;
    }
    /** Ekran o adımda temizlenen payı (0..1) bildirir; adım bitince true */
    wash(part) {
        const c = this.care, steps = STEPS[c?.need];
        if (c?.state !== 'firca' || part < steps[c.step].done) return false;
        this.say('step', { need: c.need, step: c.step, id: c.guest.id });
        if (c.need === 'yika' && c.step === 2) c.guest.pet.dirt = 0;
        if (++c.step === steps.length) { if (c.need === 'yika') this.done(1); else { c.guest.pet.shag = 0; if (c.need === 'tara') c.state = 'sus'; else { c.state = 'poz'; c.left = 1.5; c.quality = 1; this.say('groomed', { guest: c.guest, need: c.need }); } } }
        return true;
    }
    /** Süs: sahibinin istediği takılınca bakım biter */
    dress(id) {
        const c = this.care;
        if (c?.state !== 'sus') return false;
        if (id !== c.guest.wish) { c.faults++; this.say('wrong', {}); return false; }
        // Bitince hayvan aynanın karşısında bir an poz verir
        c.guest.pet.wear = id; c.state = 'poz'; c.left = 1.5; c.quality = Math.max(0.7, 1 - c.faults * 0.12); this.say('wear', { guest: c.guest });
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
        const off = c.pour - mealOf(c.guest);
        if (off < -MEAL_ROOM) return null;
        const q = Math.max(0.4, 1 - Math.max(0, Math.abs(off) - 0.05) * 2.6) - Math.min(0.2, c.faults * 0.1);
        c.state = 'ye'; c.left = c.guest.mood === 'obur' ? 1.8 : 2.6; c.quality = q; this.say('serve', { q });
        return q;
    }
    /** Hayvan yerken ya da poz verirken geçen süre */
    eat(dt) { const c = this.care; if ((c?.state === 'ye' || c?.state === 'poz') && (c.left -= dt) <= 0) this.done(c.quality); }
    done(q) {
        if (this.care.need === 'yuva') { this.adopt(); return; }
        // Yumurtalar hemen satılır; bakım sayısı deftere tavuk olarak geçer
        if (this.care.need === 'yumurta') { const n = this.care.got, pay = n * EGG; this.earned += pay; this.picked += n; this.eggs = 0; this.lay = this.laid < 2 ? 50 : 0; this.book.tavuk = (this.book.tavuk || 0) + 1; this.care = null; this.trail.length = 0; this.say('eggs', { n, pay }); return; }
        // Sevgi günün puanına girmez, hayvanın güvenini artırır; güvenen hayvan yeni ailesine kolay alışır
        if (this.care.need === 'sevgi') { const g = this.care.guest; g.needs = []; g.pup.trust = Math.min(TRUST, g.pup.trust + 1); this.care = null; this.trail.length = 0; return; }
        const { guest: g, need } = this.care, s = STATIONS[need], p = g.pet;
        g.quality *= q; g.needs = g.needs.filter(n => n !== need);
        g.pay = (g.pay || 0) + NEEDS[need].pay * (need === 'besle' ? 1 + this.shop.up.mama * 0.25 : 1);
        g.left = Math.min(1, g.left + 0.12);
        if (need === 'bak') g.ache = null;
        this.care = null; this.trail.length = 0;
        p.with = 'me'; p.x = p.px = s.stand[0] + 0.7; p.z = p.pz = s.stand[1] + 0.1; this.trail.push([this.me.x, this.me.z]);
        this.say('ready', { guest: g, need, q });
    }
    finish(g) {
        // Pansiyondan dönenin gecelik ücreti; kaçırılan istekler mutluluğu düşürür
        if (g.stay) { g.pay = (g.pay || 0) + g.stay.pay + g.stay.slept * NIGHT * (1 + this.shop.up.yatak * 0.2); g.quality *= Math.max(0.6, 1 - g.stay.miss * 0.12); }
        const happy = Math.min(1, (0.3 + g.left * 0.85) * g.quality), tip = Math.round(g.pay * happy * (g.mood === 'oyuncu' ? 0.7 : 0.5) * charm(this.shop)), pay = Math.round(g.pay);
        g.pet.with = 'owner'; g.state = 'git'; g.stay = null; this.me.lead = null; g.happy = happy;
        this.earned += pay + tip; this.tips += tip; this.served++; this.joy += happy; this.book[g.pet.breed] = (this.book[g.pet.breed] || 0) + 1;
        this.say('paid', { guest: g, pay, tip, happy });
    }
    sell(s) {
        const happy = Math.min(1, 0.3 + s.left * 0.85), price = GOODS[s.buys].price, tip = Math.round(price * happy * 0.3 * charm(this.shop));
        s.state = 'git'; s.happy = happy; this.earned += price + tip; this.tips += tip; this.served++; this.sold++; this.joy += happy;
        this.say('sold', { shopper: s, pay: price, tip });
    }
    get happy() { return this.total ? this.joy / this.total : 0; }
    get stars() { return this.served ? starsFor(this.happy, this.lost) : 0; }
    /** Gün bitince kaydedilecek dükkân */
    result() {
        const s = this.shop, pups = this.pups.map(g => g.pup);
        // Boş bölmeye ertesi sabah yeni bir hayvan gelir
        if (s.rooms.yuva && pups.length < PENS.length) pups.push(newPup(s.day + 1, rng(s.day * 131 + this.earned), pups));
        return { ...s, pups, album: [...s.album, ...this.album].slice(-ALBUM), homes: s.homes + this.album.length, day: s.day + 1, cash: s.cash + this.earned, stay: this.guests.filter(g => g.stay).sort((a, b) => a.slot - b.slot).map(g => ({ ...g.stay, nights: Math.max(1, g.stay.nights) })), book: Object.fromEntries(Object.entries(s.book).map(([b, n]) => [b, n + (this.book[b] || 0)])) };
    }
    /** Sıradaki iş: nereye gidilmeli */
    advice() {
        const h = this.me;
        if (this.care) return null;
        if (h.lead) { const g = h.lead, home = g.needs[0] === 'kal' ? NOOKS[this.freeNook()] : !g.needs.length && g.state === 'oda' ? NOOKS[g.slot] : null; if (home) return { x: home.front[0], z: home.front[1], low: true }; if (!g.needs.length) return { x: g.x - 0.4, z: g.z }; const [x, z] = STATIONS[g.needs[0]].stand; return { x, z }; }
        const { raf, depo, kasa } = this.store;
        if (this.box) return { x: raf.fill[0], z: raf.fill[1], low: true };
        const jobs = this.guests.filter(q => this.waits(q)).map(g => { const [x, z] = this.spotOf(g); return { left: g.left + (g.state === 'oda' ? 0.15 : 0), x, z, low: g.pet.with === 'room' }; });
        if (this.family && this.pups.length) jobs.push({ left: this.family.left, x: PENS[1].front[0], z: PENS[1].front[1], low: true });
        if (this.shop.rooms.magaza && !this.shop.rooms.bahce) {
            for (const s of this.shoppers) { if (s.state === 'kasa' && s.there) jobs.push({ left: s.left - 0.1, x: kasa.serve[0], z: kasa.serve[1], low: true }); else if (s.state === 'raf' && !this.stock[s.buys]) jobs.push({ left: s.left, x: depo.x - 0.85, z: depo.z, low: true }); }
            if (!jobs.length && this.missing > 3) jobs.push({ left: 1, x: depo.x - 0.85, z: depo.z, low: true });
        }
        if (this.eggs && !jobs.some(j => j.left < 0.7)) jobs.push({ left: 0.9, x: COOP.stand[0], z: COOP.stand[1], low: true });
        const shy = !jobs.length && this.pups.find(p => p.needs.length);
        if (shy) jobs.push({ left: 1, x: PENS[shy.slot].front[0], z: PENS[shy.slot].front[1], low: true });
        return jobs.sort((a, b) => a.left - b.left)[0] || null;
    }
}

/** Deneme oyuncusu: öneriyi izler, bakımı ortalama bir hızla yapar */
export function simulate(shop, seed = 1, { washing = 17, lazy = 1 } = {}) {
    const d = new Day(shop, seed); let work = 0, limit = 30 * 60 * 15;
    while (!d.over && limit--) {
        const c = d.care;
        if (c) {
            work += STEP;
            if (c.state === 'firca' && work > washing * lazy / Math.max(3, STEPS[c.need].length) / brush(shop, c.need) ** 0.7) { work = 0; d.wash(1); }
            else if (c.state === 'sev') { if (work > 0.4 * lazy) d.soothe(STEP); }
            else if (c.state === 'aile') { if (work > 1.5 * lazy) { work = 0; const n = d.pups.length, best = d.pups.findIndex(p => judge(c.family, p.pup) === 'harika'); if (best < 0 && c.faults >= n) d.decline(); else if (best >= 0 && c.look !== best) d.browse(1); else if (judge(c.family, c.guest.pup).length === 3 && best < 0) { c.faults++; d.browse(1); } else d.offer(); } }
            else if (c.state === 'topla') { if (work > 0.55 * lazy) { const i = c.nests.findIndex(n => n.eggs && (!n.hen || (n.up && n.t > 0.3))); if (i >= 0) { work = 0; d.grab(i); } } }
            else if (c.state === 'ara') { if (work > 1.6 * lazy) d.listen(1, STEP); }
            else if (c.state === 'tani') { if (work > 3 * lazy) { work = 0; d.cure(ACHES[c.guest.ache].tool); } }
            else if (c.state === 'uygula') { if (work > 0.5 * lazy) d.apply(1, STEP); }
            else if (c.state === 'oyna') { if (c.phase === 'hazir' && work > 0.8 * lazy) { work = 0; d.toss(1.5 - c.throws, -2); } }
            else if (c.state === 'sus' && work > 1.4 * lazy) { work = 0; d.dress(c.guest.wish); }
            else if (c.state === 'sec' && work > 1.2 * lazy) { work = 0; d.pick(GUESTS[c.guest.pet.breed].kind); }
            else if (c.state === 'dok') { d.pour(STEP); if (c.pour >= mealOf(c.guest) - 0.04 + 0.08 * (lazy - 1)) d.serve(); }
            else d.eat(STEP);
        } else {
            work = 0;
            const g = d.advice(), h = d.me;
            if (g) { let x = g.x - h.x, z = g.z - h.z; const n = Math.hypot(x, z) || 1; if (n < 0.1) d.steer(0, 0); else { x /= n; z /= n; for (const b of d.blocks) { const bx = h.x - b.x, bz = h.z - b.z; if (Math.abs(bx) < b.w / 2 + 0.45 && Math.abs(bz) < b.d / 2 + 0.45 && n > 0.7) { if (b.gate || (d.shop.rooms.bahce && b.x > 0 && bz < 0 && g.z > b.z + 1)) x -= Math.sign(b.x) * 1.5; else if (b.x < 0) x += 0.9; else if (h.z > b.z && g.z < h.z) x -= 1.4; else z += b.z > h.z ? -0.9 : 0.9; } } const m = Math.hypot(x, z) || 1; d.steer(x / m / lazy, z / m / lazy); } } else d.steer(0, 0);
        }
        d.step(); d.events.length = 0;
    }
    return { time: d.time, served: d.served, lost: d.lost, total: d.total, happy: d.happy, stars: d.stars, earned: d.earned, sold: d.sold, stuck: limit < 0, shop: d.result() };
}
