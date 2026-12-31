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
    petshop: {
        name: 'Pati Dükkânı', record: 'section', unit: 'gün', keys: /^(Arrow(Left|Right|Up|Down)|[wasdWASD]|Enter| )$/, next: 'Sıradaki gün', load: () => import('./game-petshop.js'),
        levels: { dukkan: { name: 'Dükkân', about: 'Kaldığın günden sürer', spec: {} } },
        help: 'Müşteriler hayvanlarını dükkânına getirir. Balonda ne istedikleri görünür: duş işareti yıkama, çatal bıçak mama, makas kuaför, kulaklık muayene, valiz pansiyon. Balonun çevresindeki halka sabırlarıdır.\n\nParmağını sürükleyerek yürü. Müşterinin yanına gelince hayvan peşine takılır. Küvete ya da mama köşesine götür, işi bitince sahibine geri ver. Bilgisayarda yön tuşları da olur.\n\nYıkarken parmağını hayvanın üstünde gezdir: ıslat, köpürt, durula, kurut. Mama verirken doğru paketi seç, düğmeyi basılı tut ve sarı aralıkta bırak. Fazla dökersen bahşiş azalır. Kuaförde tara, kes, sonra sahibinin istediği süsü tak.\n\nPara biriktirince sabah ekranından dükkânı büyütürsün: kuaför, mağaza, veteriner, pansiyon, yuva köşesi ve bahçe sırayla açılır. Mağazada depodan kutu alıp rafa dizersin; ürününü alan müşteri kasada seni bekler, arkasına geçince öder.\n\nMuayenede aleti hayvanın üstünde gezdir; ağrıyan yere yaklaşınca kalp sesi sıklaşır. Orada biraz bekle, doğru ilacı seç ve kırmızı yere uygula. Pansiyona bıraktığın misafir bir iki gece kalır, gündüz mama ve oyun ister. Sahibi gelince odasından alıp ona götür; gecelik ücreti o zaman ödenir. Oyun halısında topu atmak istediğin yere dokun.\n\nYuva köşesinde sahibi olmayan hayvanlar kalır. Her gün sevdikçe sana güvenleri artar. Aile gelince bölmelerin önüne git, isteğini oku ve huyu uyan hayvanı öner. Uygun biri yoksa aileyi bekletmeden uğurlayabilirsin. Yuva bulanların fotoğrafı, sabah ekranındaki hatıra defterine eklenir.\n\nBahçede çiftçiler kendi kapısında bekler: koyunu kırkma yerine, midilliyi ahıra götür. Toynağı önce kazı, sonra fırçala ve yağla. Kümeste tavuk otururken elini uzatırsan gagalar, kalkınca yumurtayı al. Bahçe açılınca rafa ve kasaya çırağın bakar.\n\nSabah ekranındaki boya rulosuyla dükkânını süsle: duvar, zemin, köşe, tavan ve önlük. Bir süse dokununca dükkânda denersin, bir daha dokununca alırsın. Her süs bahşişi yüzde bir artırır.\n\nÜçüncü günden sonra hayvanların huyu olur. Ürkek olanı bakımdan önce okşa. Obur daha çok mama ister. Uykucu ağır yürür. Oyuncu yerinde duramaz ama bahşişi boldur.\n\nNe kadar az bekletirsen o kadar çok bahşiş alırsın. Kazandığın para yalnızca bu dükkânda geçer; sabahları onunla geliştirme alırsın. Kimseyi kaçırmadan, müşterileri mutlu ederek bitirdiğin gün 3 yıldız kazandırır.\n\nDükkân her günün sonunda kaydedilir. Yarım bıraktığın gün baştan başlar. Oynamadığın günlerde hayvanlara bir şey olmaz.'
    },
    squad: {
        name: 'Takım Koşusu', record: 'section', unit: 'bölüm', keys: /^(Arrow(Left|Right)|Enter| |[123])$/, load: () => import('./game-squad.js'),
        levels: {
            kolay: { name: 'Yeşil Vadi', about: 'Kolay, 30 bölüm', total: 30, spec: { tier: 'kolay' } },
            orta: { name: 'Lanetli Mezarlık', about: 'Orta, 30 bölüm', total: 30, spec: { tier: 'orta' } },
            zor: { name: 'Buz Geçidi', about: 'Zor, 30 bölüm', total: 30, spec: { tier: 'zor' } },
            usta: { name: 'Ateş Dağı', about: 'Usta, 30 bölüm', total: 30, spec: { tier: 'usta' } },
            sonsuz: { name: 'Sonsuz Koşu', about: 'Dayandığın kadar', unit: 'dalga', spec: { endless: true } }
        },
        help: 'Takımın kendi koşar ve ateş eder. Parmağını sağa sola sürükleyerek yönlendir. Mavi kapı asker kazandırır, kırmızı azaltır. Hedef işaretli kapıya ateş ettikçe sayısı artar.\n\nMor kemerden geçince üç karttan birini seçersin; kartlar o koşu boyunca geçerlidir. Fıçıyı kırınca içindeki askerler, sandığı kırınca yeni bir silah sana katılır.\n\nDüşmanların huyu farklıdır: hançerci hızlı koşar, kalkanlının önce kalkanı kırılır, fıçıcı patlar, büyücü küre atar, çağırıcı iskelet çıkarır. Yer kırmızı yanınca o şeritten çık.\n\nHer koşuda ganimet toplarsın, kaybetsen de sende kalır. Cephanelikte silahlarını ve takımını geliştir. Bölüm geçtikçe yeni silahlar açılır: 4, 9, 15, 24 ve 36. bölümde.\n\nNe kadar çok askerle bitirirsen o kadar yıldız ve altın alırsın. Destek çağırmak altın ister ve en çok 2 yıldız verir.\n\nSonsuz Koşu her dalgada zorlaşır, her dördüncü dalganın sonunda dev çıkar. 2 dalga 1, 6 dalga 2, 12 dalga 3 yıldızdır.'
    },
    castle: {
        name: 'Kale Nöbeti', record: 'section', unit: 'bölüm', keys: /^(Arrow(Left|Right|Up|Down)|[wasdWASD]|Enter| )$/, load: () => import('./game-castle.js'),
        levels: {
            kolay: { name: 'Papatya Ovası', about: 'Kolay, 10 bölüm', total: 10, spec: { tier: 'kolay' } },
            orta: { name: 'Balkabağı Bayırı', about: 'Orta, 10 bölüm', total: 10, spec: { tier: 'orta' } },
            zor: { name: 'Ayaz Yaylası', about: 'Zor, 10 bölüm', total: 10, spec: { tier: 'zor' } },
            usta: { name: 'Kor Vadisi', about: 'Usta, 10 bölüm', total: 10, spec: { tier: 'usta' } }
        },
        help: 'İskeletler yoldan kaleye yürüyor, onları kapıya varmadan durdur. Parmağını ekranda sürükleyerek okçunu yürüt; menzilindeki en yakın düşmana kendisi ateş eder. Bilgisayarda yön tuşları da olur.\n\nDüşman sana da saldırır. Kızıl iskeletler peşine düşer, büyücüler ateş topu atar, devler yere vurur. Yerde kırmızı daire görünce içinden çık. Kalpli çubuk senin canın; bir süre darbe almayınca dolar, biterse dört saniye yerde kalırsın.\n\nYıkılan düşman akçe bırakır, yakınından geçince akçeler sana uçar. Kesik çizgili alanda durunca akçen oraya akar ve yapı dikilir. Aynı yerde yeniden durup düzeyini yükseltebilirsin. Sarı ok, akçenin yettiği yeri gösterir.\n\nOkçu Kulesi tek hedefi hızlı vurur. Topçu Kulesi kalabalığı birden vurur ve kalkanı deler. Buz Kulesi yavaşlatır, Yıldırım Kulesi düşmandan düşmana atlar. Kışla askerleri yolu keser, Değirmen önünde akçe biriktirir. Eğitim alanı okçunu güçlendirir.\n\nDalgalar arasında dokuz saniye var. "Dalgayı çağır" dersen kalan saniye kadar akçe kazanırsın. Kale bölümü en az 17 canla bitirirse 3, 10 canla 2 yıldız alırsın. Destek isteyince akçe gelir ve kale onarılır, ama o bölümde en çok 2 yıldız olur.'
    },
    batak: {
        name: 'Batak', record: 'score', load: () => import('./game-batak.js'),
        levels: { ...prefixed('tek', 'Tek başına', batak(false)), ...prefixed('esli', 'Eşli', batak(true)) },
        help: 'Beş el oynanır, puanı en yüksek olan kazanır. Herkes bir kez ihale söyler; en az 5, eşlide 8. En yükseği söyleyen kozu seçer ve ilk kartı atar. Kimse almazsa ihale ilk konuşana 4 ile, eşlide 7 ile kalır.\n\nYerdeki takıma uymak ve elinde varsa daha büyüğünü atmak zorunlu. O takımdan kartın yoksa koz çakarsın. Koz, çakılmadan önce açılamaz.\n\nİhaleyi alan tutarsa söylediği kadar puan alır, tutamazsa o kadar kaybeder. Ötekiler aldıkları el kadar puan alır, hiç el alamayan ihale kadar kaybeder. Eşlide karşında oturan Kemal ortağındır ve elleriniz birlikte sayılır.\n\nYıldızlar rakiplerin en yüksek puanıyla arandaki farka göre verilir: tek başına 5 ve üzeri fark 3 yıldız, 3-4 fark 2 yıldız; eşlide 15 ve üzeri 3 yıldız, 8-14 fark 2 yıldız, daha azı 1 yıldız.'
    },
    chess: {
        name: 'Satranç', record: 'time', load: () => import('./game-chess.js'),
        levels: {
            'tek-kolay': { name: 'Kolay', about: 'Bilgisayar rahat oynar', group: 'Bilgisayara karşı', spec: { mode: 'ai', level: 'kolay' } },
            'tek-orta': { name: 'Orta', about: 'Bilgisayar taktik arar', group: 'Bilgisayara karşı', spec: { mode: 'ai', level: 'orta' } },
            'tek-zor': { name: 'Zor', about: 'Bilgisayar derin hesaplar', group: 'Bilgisayara karşı', spec: { mode: 'ai', level: 'zor' } },
            iki: { name: 'İki kişilik', about: 'Aynı ekranda karşılıklı', group: 'Arkadaşınla', free: true, spec: { mode: 'pvp' } }
        },
        help: 'Beyaz başlar, oyuncular sırayla birer hamle yapar. Amaç rakip şahı kaçacak yeri kalmadan tehdit etmek, yani şah mat etmektir.\n\nTaşların hareketi: Piyon ileri bir kare gider (ilk hamlesinde iki kare), çapraz taş alır. Kale yatay ve dikey, Fil çapraz, Vezir her yöne düz gider. At L şeklinde sıçrar, diğer taşların üzerinden atlayabilir. Şah her yöne bir kare gider.\n\nÖzel kurallar ve yasaklı hamleler: Kendi şahını tehdit altında bırakan veya mevcut şah tehdidini kaldırmayan hiçbir hamle yapılamaz. Şah ve kale hiç oynamamış, araları boş ve geçilen kareler tehdit altında değilse rok yapılabilir. Piyon iki kare çıkıp rakip piyonun yanına gelirse hemen sonraki hamlede geçerken alma yapılabilir. Karşı son sıraya ulaşan piyon Vezir, Kale, Fil ya da Ata terfi eder.\n\nBeraberlik: Pat (hamle kalmaması), yetersiz materyal, aynı konumun üç kez tekrarı veya 50 hamle kuralıyla oyun berabere biter.\n\nBilgisayara karşı ipucu ve geri alma kullanmadan kazanırsan 3 yıldız, en çok 3 kullanımla 2 yıldız alırsın. İki kişilik modda tahtayı çevirebilir, karşılıklı oynayabilirsin.'
    },
    sudoku: {
        name: 'Sudoku', record: 'time', keys: /^([1-9]|Arrow(Left|Right|Up|Down)|erase)$/, load: board('mountSudoku'),
        levels: withSpec(SUDOKU_LEVELS, (level) => ({ level })), faultStars: 3,
        // Baştan başlayınca aynı sudoku boş hâline döner
        reset: (state) => ({ ...state, cells: [...state.given].map(Number), notes: Array(81).fill(0), mistakes: 0, hints: 0, paidHint: null }),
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
        help: 'Parmağını kaydırınca bütün sayılar o yöne gider, yan yana gelen aynı sayılar birleşip iki katı olur. Her hamlede yeni bir sayı eklenir.\n\nHedef sayıya ulaşınca kazanırsın, istersen puan için sürdürürsün. Yer kalmayınca oyun biter.\n\nHedefe geri alma kullanmadan ulaşırsan 3 yıldız, 1-5 geri almayla 2 yıldız, daha fazlasında 1 yıldız alırsın.'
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
            kolay: { name: 'Kolay', about: '7-8 renk', spec: { tier: 'kolay', colors: [7, 8] } },
            orta: { name: 'Orta', about: '9-10 renk', spec: { tier: 'orta', colors: [9, 10] } },
            zor: { name: 'Zor', about: '9-10 renk, uzun tüpler', spec: { tier: 'zor', colors: [9, 10], cap: 5 } },
            usta: { name: 'Usta', about: '10-11 renk, alttakiler gizli', spec: { tier: 'usta', colors: [10, 11], cap: 5, hidden: true } }
        },
        help: 'Bir tüpe, sonra dökmek istediğin tüpe dokun. En üstteki renk yalnızca aynı rengin üstüne ya da boş tüpe dökülür. Her tüpte tek renk kalınca bölüm biter.\n\nSıkışırsan geri al, başa sar ya da bir kez ek tüp iste. İpucu ve ek tüp kullanmazsan 3 yıldız alırsın.\n\nUsta\'da yalnızca en üstteki bilyenin rengi görünür. Üstü açılan bilyenin rengi ortaya çıkar ve geri alsan da açık kalır.'
    },
    rope: {
        name: 'İp Çözme', record: 'section', unit: 'bölüm', load: () => import('./game-rope.js'),
        levels: {
            kolay: { name: 'Kolay', about: '5 ip, 6-7 hamle', spec: { tier: 'kolay' } },
            orta: { name: 'Orta', about: '6 ip, 8-10 hamle', spec: { tier: 'orta' } },
            zor: { name: 'Zor', about: '7 ip, 11-13 hamle', spec: { tier: 'zor' } },
            usta: { name: 'Usta', about: '8 ip, en az 14 hamle', spec: { tier: 'usta' } }
        },
        help: 'İpler üstte çubuğa bağlı, alt uçları raya takılı ve yalnızca bir yer boş. Bir ucu tutup boş yere sürükle ya da önce uca, sonra boş yere dokun. Taşınan uç aradaki iplerin hep önünden geçer.\n\nHiçbir ipe dolanmayan ip kendiliğinden toplanır ve yeri boşalır. Bütün ipler toplanınca bölüm biter. İplerin hangisinin önde, hangisinin arkada olduğuna bak: öndeki ipi geldiği yöne geri götürmek dolanmayı açar.\n\nHer bölümün en az kaç hamlede bittiği yazar. İpucu kullanmadan, en çok 2 fazla hamleyle bitirirsen 3 yıldız alırsın.'
    },
    bus: {
        name: 'Otobüs Durağı', record: 'section', unit: 'bölüm', keys: /^(Enter|z|Z)$/, load: () => import('./game-bus.js'),
        levels: {
            kolay: { name: 'Kolay', about: '4 renk, 5 durak', spec: { tier: 'kolay' } },
            orta: { name: 'Orta', about: '5 renk, 5 durak', spec: { tier: 'orta' } },
            zor: { name: 'Zor', about: '6 renk, 4 durak', spec: { tier: 'zor' } },
            usta: { name: 'Usta', about: '7 renk, gizli otobüsler', spec: { tier: 'usta' } }
        },
        help: 'Otoparktaki sıkışık otobüsleri ok yönünde çıkarıp duraklara yanaştır. Önü boş olan otobüs çevre yolundan dolaşıp soldan ilk boş durağa geçer; önü kapalıysa öndeki araca hafifçe dokunup yerine döner.\n\nÜstte bekleyen sıranın yalnızca en önündeki yolcu binebilir. Rengi duraktaki bir otobüsle aynıysa yürüyüp biner; aynı renkten iki otobüs varsa önce gelene biner. Koltuklar dolunca otobüs kalkar ve durak boşalır. Her rengin tavanda ve yolcu üstünde kendine özgü işareti vardır.\n\n2 karelik otobüs 4, 3 karelik 6, 4 karelik 8 yolcu alır. Bütün duraklar dolup öndeki yolcu hiçbirine binemediğinde oyun sıkışır; geri al ya da bölüm başına bir kez ücretsiz ek durak kullanabilirsin.\n\nUsta zorluğunda bazı otobüsler gri ve "?" işaretlidir; önleri ilk kez açılınca renkleri görünür ve geri alsan da açık kalır.\n\nYardımsız bitirirsen 3 yıldız, 1-2 yardımla 2 yıldız, daha fazlasında 1 yıldız alırsın.'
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
