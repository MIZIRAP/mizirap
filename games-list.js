// Oyunların listesi: ad, zorluklar, kurallar ve rekorun türü. Yeni oyun buraya eklenir, kutu çizimi game-fx.js TILES'a.
//
// load: oyunun dosyası ilk açılışta iner, { mount, prepare? } verir. mount(root, { spec, state, section, best, onChange, onEnd })
// { press?, stop, done? } döndürür. record: 'time' en kısa süre, 'score' en yüksek puan, 'tries' en az deneme, 'section' geçilen bölüm.
import { SUDOKU_LEVELS } from "./sudoku.js";
import { MINES_LEVELS } from "./mines.js";

const board = (fn) => () => import('./games-play.js').then(m => ({ mount: m[fn] }));
const withSpec = (levels, spec) => Object.fromEntries(Object.entries(levels).map(([k, l]) => [k, { ...l, spec: spec(k, l) }]));
const batak = (team) => ({
    kolay: { name: 'Kolay', about: 'Rakipler acemi', spec: { team, level: 'kolay' } },
    orta: { name: 'Orta', about: 'Rakipler dikkatli', spec: { team, level: 'orta' } },
    zor: { name: 'Zor', about: 'Rakipler çıkan kartları sayar', spec: { team, level: 'zor' } }
});
const prefixed = (prefix, group, levels) => Object.fromEntries(Object.entries(levels).map(([k, l]) => [`${prefix}-${k}`, { ...l, group }]));

export const GAMES = {
    batak: {
        name: 'Batak', record: 'score', load: () => import('./game-batak.js'),
        levels: { ...prefixed('tek', 'Tek başına', batak(false)), ...prefixed('esli', 'Eşli', batak(true)) },
        help: 'Beş el oynanır, puanı en yüksek olan kazanır. Herkes bir kez ihale söyler; en az 5, eşlide 8. En yükseği söyleyen kozu seçer ve ilk kartı atar. Kimse almazsa ihale ilk konuşana 4 ile, eşlide 7 ile kalır.\n\nYerdeki takıma uymak ve elinde varsa daha büyüğünü atmak zorunlu. O takımdan kartın yoksa koz çakarsın. Koz, çakılmadan önce açılamaz.\n\nİhaleyi alan tutarsa söylediği kadar puan alır, tutamazsa o kadar kaybeder. Ötekiler aldıkları el kadar puan alır, hiç el alamayan ihale kadar kaybeder. Eşlide karşında oturan Kemal ortağındır ve elleriniz birlikte sayılır.'
    },
    sudoku: {
        name: 'Sudoku', record: 'time', keys: /^([1-9]|Arrow(Left|Right|Up|Down)|erase)$/, load: board('mountSudoku'),
        levels: withSpec(SUDOKU_LEVELS, (level) => ({ level })), faultStars: 3,
        // Baştan başlayınca aynı sudoku boş hâline döner
        reset: (state) => ({ ...state, cells: [...state.given].map(Number), notes: Array(81).fill(0), mistakes: 0, hints: 0 }),
        help: 'Her satırda, her sütunda ve kalın çizgili her kutuda 1\'den 9\'a kadar rakamlar birer kez bulunur. Kare seç, sonra rakama dokun. Emin değilsen Not\'u açıp adayları yaz. Aynı rakama ikinci kez dokunursan silinir.\n\nHatasız ve ipuçsuz bitirirsen 3 yıldız, en çok 3 hata ya da ipucuyla 2 yıldız alırsın.'
    },
    mines: {
        name: 'Mayın Tarlası', record: 'time', load: board('mountMines'), faultStars: 1,
        levels: withSpec(MINES_LEVELS, (_, l) => ({ size: l.size })),
        help: 'Açılan sayı, çevresindeki sekiz karede kaç mayın olduğunu söyler. Mayın sandığın kareye basılı tutup bayrak koy. Bir sayının bayrakları tamamsa sayıya dokun, kalan komşuları birden açılır.\n\nTahtalar tahmin gerektirmez, hepsi mantıkla biter. İlk patlayan mayın yedek hakkını götürür, ikincisi oyunu bitirir. Patlatmadan ve ipucu almadan bitirirsen 3 yıldız alırsın.'
    },
    nonogram: {
        name: 'Nonogram', record: 'section', unit: 'resim', load: () => import('./game-nonogram.js'), faultStars: 3,
        levels: {
            kolay: { name: 'Kolay', about: '5×5', total: 20, spec: { size: 5, set: 'kolay' } },
            orta: { name: 'Orta', about: '10×10', total: 24, spec: { size: 10, set: 'orta' } },
            zor: { name: 'Zor', about: '15×15', total: 36, spec: { size: 15, set: 'zor' } }
        },
        help: 'Kenardaki sayılar o satırda ya da sütunda yan yana kaç dolu kare olduğunu sırayla söyler. "3 1" yan yana üç dolu kare, en az bir boşluk ve tek bir dolu kare demektir.\n\nDolu olduğundan emin olduğun kareleri doldur, boş olanlara çarpı koy. Parmağını sürükleyerek birkaç kareyi birden işaretleyebilirsin. Sonunda bir resim çıkar.'
    },
    n2048: {
        name: '2048', record: 'score', keys: /^Arrow(Left|Right|Up|Down)$/, load: () => import('./game-2048.js'),
        levels: {
            kolay: { name: 'Kolay', about: '5×5, hedef 2048', spec: { size: 5, target: 2048, undo: true } },
            orta: { name: 'Orta', about: '4×4, hedef 2048', spec: { size: 4, target: 2048, undo: true } },
            zor: { name: 'Zor', about: '4×4, hedef 4096, geri alma yok', spec: { size: 4, target: 4096, undo: false } }
        },
        help: 'Parmağını kaydırınca bütün sayılar o yöne gider, yan yana gelen aynı sayılar birleşip iki katı olur. Her hamlede yeni bir sayı eklenir.\n\nHedef sayıya ulaşınca kazanırsın, istersen puan için sürdürürsün. Yer kalmayınca oyun biter.'
    },
    kelime: {
        name: 'Kelime Tahmini', record: 'tries', keys: /^(Enter|erase|[a-zA-ZçğıöşüÇĞİÖŞÜ])$/, load: () => import('./game-word.js'),
        levels: {
            gunluk: { name: 'Günün kelimesi', about: '5 harf, her gün yeni', daily: true, spec: { length: 5, daily: true } },
            kolay: { name: 'Kolay', about: '4 harf', spec: { length: 4 } },
            orta: { name: 'Orta', about: '5 harf', spec: { length: 5 } },
            zor: { name: 'Zor', about: '6 harf', spec: { length: 6 } }
        },
        help: 'Gizli kelimeyi altı denemede bul. Her denemeden sonra harfler renklenir: yeşil harf doğru yerde, sarı harf kelimede var ama başka yerde, gri harf kelimede yok.'
    },
    tubes: {
        name: 'Renk Sıralama', record: 'section', unit: 'bölüm', load: () => import('./game-tubes.js'),
        levels: {
            kolay: { name: 'Kolay', about: '4-5 renk', spec: { colors: [4, 5] } },
            orta: { name: 'Orta', about: '6-7 renk', spec: { colors: [6, 7] } },
            zor: { name: 'Zor', about: '8-9 renk', spec: { colors: [8, 9] } }
        },
        help: 'Bir tüpe, sonra dökmek istediğin tüpe dokun. En üstteki renk yalnızca aynı rengin üstüne ya da boş tüpe dökülür. Her tüpte tek renk kalınca bölüm biter.\n\nSıkışırsan geri al, başa sar ya da bir kez ek tüp iste. İpucu ve ek tüp kullanmazsan 3 yıldız alırsın.'
    },
    rope: {
        name: 'İp Çözme', record: 'section', unit: 'bölüm', load: () => import('./game-rope.js'),
        levels: {
            kolay: { name: 'Kolay', about: '3-4 ip', spec: { ropes: [3, 4], spare: 3, tangle: 0.9 } },
            orta: { name: 'Orta', about: '5-6 ip', spec: { ropes: [5, 6], spare: 3, tangle: 1.1 } },
            zor: { name: 'Zor', about: '7-8 ip', spec: { ropes: [7, 8], spare: 3, tangle: 1.2 } }
        },
        help: 'İplerin uçları tahtanın kenarındaki deliklere takılı. Bir ucu tutup boş bir deliğe sürükle ya da önce uca, sonra deliğe dokun. Taşınan ip ötekilerin üstünden geçer.\n\nHiçbir ipe dolanmayan ip kendiliğinden toplanır ve delikleri boşalır. Bütün ipler toplanınca bölüm biter. En üstte duran iplerden başlamak işini kolaylaştırır.\n\nİpucu kullanmazsan 3 yıldız alırsın. Her bölümün çözümü vardır.'
    },
    solitaire: {
        name: 'Solitaire', record: 'time', load: () => import('./game-solitaire.js'),
        levels: {
            kolay: { name: 'Kolay', about: 'Desteden birer kart açılır', spec: { draw: 1 } },
            zor: { name: 'Zor', about: 'Desteden üçer kart açılır', spec: { draw: 3 } }
        },
        help: 'Kartları sütunlarda bir kırmızı bir siyah, büyükten küçüğe diz. Yukarıdaki dört yerde her takımı astan papaza kadar topla. Boş sütuna yalnızca papaz konur.\n\nKarta dokununca uygun yere kendiliğinden gider, istersen sürükle. Dağıtılan her elin bir çözümü vardır.'
    },
    memory: {
        name: 'Hafıza Kartları', record: 'time', load: () => import('./game-memory.js'),
        levels: {
            kolay: { name: 'Kolay', about: '6 çift', spec: { size: [3, 4] } },
            orta: { name: 'Orta', about: '10 çift', spec: { size: [4, 5] } },
            zor: { name: 'Zor', about: '15 çift', spec: { size: [5, 6] } }
        },
        help: 'Kapalı kartlardan ikisini aç. Aynıysa açık kalırlar, değilse geri kapanırlar. Yerlerini aklında tutup bütün çiftleri bul. Az denemede bitirirsen daha çok yıldız alırsın.'
    }
};
