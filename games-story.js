// Kırlangıç Feneri: hikâyenin bölümleri ve aşamaları. Yalnızca metin ve oyun ayarı; yeni bölüm sona eklenir.
// Aşama kimlikleri kayıtlarda durur, değiştirme. level: sudoku düzeyi, seed: hep aynı sudoku gelsin diye tohum,
// size: mayın tarlası [genişlik, yükseklik, mayın].

export const CHAPTERS = [
    {
        id: 'b1', title: 'Sönmüş Fener', stages: [
            { id: 'b1-1', game: 'sudoku', level: 'kolay', seed: 11, title: 'Kilitli Kapı',
              intro: 'Dayın İlyas\'tan sana bir fener kaldı: Kırlangıç Adası\'nın otuz yıldır yanmayan feneri. Kapısında rakamlı bir kilit, kilidin üstünde yarım bırakılmış bir tablo var.',
              outro: 'Kilit açılıyor. İçerisi toz ve gaz yağı kokuyor. Merdivende gri bir kedi oturmuş sana bakıyor. Tasmasında "Pusula" yazıyor, tasma da yepyeni.' },
            { id: 'b1-2', game: 'mines', size: [9, 9, 8], title: 'İskele Önü',
              intro: 'Erzak teknesi iskeleye yanaşmıyor. Kaptan Nermin megafonla bağırıyor: "Koyda savaştan kalma mayınlar var, yolu açmadan gelemem!"',
              outro: 'Tekne yanaşıyor. Nermin Kaptan bir kasa konserveyle bir torba mama indiriyor. Pusula\'yı yıllardır o besliyormuş.' },
            { id: 'b1-3', game: 'sudoku', level: 'kolay', seed: 13, title: 'Seyir Defteri',
              intro: 'Dayının defterinde her tarihin yanında bir rakam tablosu duruyor. Tabloyu çözmeden altındaki satır okunmuyor.',
              outro: '"12 Kasım. Lodos sert. Koya yabancı bir şey girdi. Şamandıraya benziyor ama değil."' },
            { id: 'b1-4', game: 'mines', size: [9, 9, 10], title: 'Kuzey Kayalıkları',
              intro: 'Defterde kayalıklara saklanmış bir alet kutusundan söz ediliyor. Oraya giden su yolu hâlâ tehlikeli.',
              outro: 'Kutudan lambanın kayıp dişlisi çıkıyor. Yanında dayının notu: "Lambayı bozuk sanacaklar. Öyle sansınlar."' },
            { id: 'b1-5', game: 'sudoku', level: 'orta', seed: 15, title: 'Dişli Odası',
              intro: 'Lambanın mekanizması da rakamlı bir düzenle kilitlenmiş. Bunu dayın bilerek yapmış olmalı.',
              outro: 'Dişliler dönüyor, lamba otuz yıl sonra ilk kez göz kırpıyor. Karşı kıyıdaki köyde bir pencere açılıyor.' }
        ]
    },
    {
        id: 'b2', title: 'Kıyıdaki Köy', stages: [
            { id: 'b2-1', game: 'mines', size: [9, 10, 13], title: 'Köye Giden Yol',
              intro: 'Işığı görenler seninle konuşmak istiyormuş. Nermin Kaptan tekneyi veriyor ama rotayı sen açacaksın.',
              outro: 'İskelede kimse selam vermiyor. Yaşlı bir adam "İlyas\'ın yeğeni," deyip arkasını dönüyor.' },
            { id: 'b2-2', game: 'sudoku', level: 'orta', seed: 22, title: 'Kahvedeki Takvim',
              intro: 'Kahvenin duvarındaki takvim otuz yıl önceki 17 Kasım\'da kalmış. Birisi arkasına rakamlar karalamış.',
              outro: 'Rakamlardan bir tekne adı çıkıyor: Martı. O gece fener sönmüş, Martı da bir daha dönmemiş. Köy otuz yıldır dayını suçluyor.' },
            { id: 'b2-3', game: 'mines', size: [9, 11, 15], title: 'Balıkçı Ağları',
              intro: 'Genç bir balıkçının ağı mayınların arasında kalmış. Ağı kurtarırsan bildiğini anlatacak.',
              outro: '"Dedem o gece sahildeymiş," diyor. "Fener sönmeden önce üç kez yanıp sönmüş. Ona kimse inanmamış."' },
            { id: 'b2-4', game: 'sudoku', level: 'orta', seed: 24, title: 'Üç Kısa Işık',
              intro: 'Üç kısa ışık fenerci dilinde ne demek? Cevap, defterin birbirine yapışmış iki sayfasının arasında.',
              outro: '"Üç kısa: Koya girme." Dayın lambayı unutmamış. O gece birilerini uyarmış.' },
            { id: 'b2-5', game: 'mines', size: [9, 11, 16], title: 'Eski Telgrafhane',
              intro: 'Telgrafhane koyun öbür ucunda, yıllardır boş. Denizden başka yolu da yok.',
              outro: 'Rafta dayının yazdığı bir telgraf duruyor: "KOYDA MAYIN VAR. SEFERLERİ DURDURUN." Üstüne kırmızı kalemle tek kelime yazılmış: Gönderilmedi.' }
        ]
    },
    {
        id: 'b3', title: 'Martı\'nın İzi', stages: [
            { id: 'b3-1', game: 'sudoku', level: 'orta', seed: 31, title: 'Liman Kaydı',
              intro: 'Nermin Kaptan telgrafı uzun uzun okuyor. Martı\'nın kaptanı onun babasıymış. Sana şifreli liman kaydını uzatıyor.',
              outro: 'Martı o gece balığa çıkmamış. Kayıtta tek bir not var: "Karşılamaya gidiyorum."' },
            { id: 'b3-2', game: 'mines', size: [9, 12, 18], title: 'Dalgakıranın Ardı',
              intro: 'Martı\'yı son görenler dalgakıranın ardını gösteriyor. Eski haritalarda orası boş bırakılmış.',
              outro: 'Suyun dibinde bir çan parlıyor. Yosunun altından dört harf okunuyor: MART.' },
            { id: 'b3-3', game: 'sudoku', level: 'zor', seed: 33, title: 'Çanın İçi',
              intro: 'Çanın iç yüzüne ince ince rakamlar kazınmış. Nermin Kaptan babasının yazısını hemen tanıyor.',
              outro: '"İlyas\'la anlaştık. O ışığı kapatacak, ben açığa çıkıp vapuru geri çevireceğim."' },
            { id: 'b3-4', game: 'mines', size: [9, 12, 20], title: 'Vapurun Rotası',
              intro: 'Demek o gece koya bir yolcu vapuru yaklaşıyormuş. Eski rotasını izlersen nereden döndüğünü bulursun.',
              outro: 'Rota koyun tam ağzında keskin bir dönüş yapıyor. Vapur kıl payı kurtulmuş.' },
            { id: 'b3-5', game: 'sudoku', level: 'zor', seed: 35, title: 'Yolcu Listesi',
              intro: 'Vapur şirketi o seferin yolcu listesini gönderdi. Yarısı silinmiş, kalanı rakamlarla tutulmuş.',
              outro: 'Listede kırk üç isim var. Dokuzuncusu, kahvede sana sırtını dönen adamın kızı.' }
        ]
    },
    {
        id: 'b4', title: 'Batığın Kasası', stages: [
            { id: 'b4-1', game: 'mines', size: [9, 13, 21], title: 'Derin Su',
              intro: 'Martı\'nın kendisi nerede? Çanın bulunduğu yerden açığa gidildikçe mayınlar sıklaşıyor.',
              outro: 'İskandil bir gölgeye takılıyor. Küçük bir tekne, sanki demirlemiş gibi dimdik kumda duruyor.' },
            { id: 'b4-2', game: 'sudoku', level: 'zor', seed: 42, title: 'Kaptanın Kasası',
              intro: 'Batıktan çıkan kasa paslanmış ama kilidi sağlam. Dokuz sıra, dokuz sütun.',
              outro: 'Kasada mumla mühürlenmiş iki mektup var. Birinde "Nermin\'e", ötekinde "Fenere gelecek olana" yazıyor. İkincisi dayının el yazısı.' },
            { id: 'b4-3', game: 'mines', size: [9, 13, 22], title: 'Fırtına Öncesi',
              intro: 'Barometre hızla düşüyor. Fırtına gelmeden balıkçı teknelerine limana dönecek bir yol açman gerek.',
              outro: 'Son tekne de limana giriyor. Kahvedeki yaşlı adam ilk kez sana bir çay söylüyor.' },
            { id: 'b4-4', game: 'sudoku', level: 'uzman', seed: 5, title: 'Islak Mektup',
              intro: 'Dayının mektubunda mürekkep dağılmış. Okunabilen tek şey sayfanın altındaki tablo.',
              outro: '"Telgraf gitmedi. Kimin yüzünden olduğunu biliyorum ama söylemeyeceğim. Köye kızacak bir adam yeter."' },
            { id: 'b4-5', game: 'mines', size: [9, 13, 23], title: 'Mağara Ağzı',
              intro: 'Mektubun arkasına bir mağara çizilmiş. Girişinde hâlâ mayınlar var.',
              outro: 'İçeride ters çevrilmiş bir kayık, bir battaniye ve iki bardak duruyor. Duvara bir tarih kazınmış: 19 Kasım. Fenerin söndüğü geceden iki gün sonrası.' }
        ]
    },
    {
        id: 'b5', title: 'Işık', stages: [
            { id: 'b5-1', game: 'sudoku', level: 'uzman', seed: 91, title: 'İkinci Defter',
              intro: 'Kayığın altından ikinci bir defter çıkıyor. Bu kez yazı dayının değil.',
              outro: '"İlyas beni sudan çekti, iki gündür başımda bekliyor. Nermin\'ime söyleyin, vapur döndü." Nermin Kaptan defteri kapatıp uzun süre denize bakıyor.' },
            { id: 'b5-2', game: 'mines', size: [9, 14, 24], title: 'Hasan\'ın Evi',
              intro: 'Kahvedeki yaşlı adam, Hasan, seni evine çağırıyor. En kısa yol koyun en mayınlı yerinden geçiyor.',
              outro: 'Hasan o yılların telgrafçısıymış. "Hat kesikti, gönderemedim, kimseye de söyleyemedim," diyor. "Dayın bildi ve sustu. Kızımı o kurtardı."' },
            { id: 'b5-3', game: 'sudoku', level: 'uzman', seed: 142, title: 'Fenerin Kalbi',
              intro: 'Lambanın her gece yanması için son düzeni de kurman gerek. Dayının en zor tablosu bu.',
              outro: 'Mekanizma tutuyor. Lamba ısınıyor, cam bu kez titremeden parlıyor.' },
            { id: 'b5-4', game: 'mines', size: [9, 14, 26], title: 'Son Mayınlar',
              intro: 'Koyda temizlenmemiş tek bir bölge kaldı. Orası da açılırsa vapur otuz yıl sonra yeniden uğrayabilir.',
              outro: 'Liman reisi haritadaki son kırmızı çizgiyi siliyor. Kırlangıç Koyu artık açık.' },
            { id: 'b5-5', game: 'sudoku', level: 'uzman', seed: 168, title: 'Açılış Gecesi',
              intro: 'Bütün köy iskelede. Hasan sana son bir tablo uzatıyor: dayının hiç gönderilmemiş son telgrafı.',
              outro: '"IŞIĞI YAKAN KİŞİYE: HOŞ GELDİN." Fener dönüyor, vapur üç uzun düdük çalıyor. Pusula çoktan senin sandalyene yerleşmiş.' }
        ]
    }
];

export const STAGES = CHAPTERS.flatMap(c => c.stages.map(s => ({ ...s, chapter: c })));
