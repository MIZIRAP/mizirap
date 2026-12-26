// Hızlı okuma: 12 haftalık programın metinleri, soruları ve dayandığı çalışmalar (yalnızca veri).
//
// STORIES: ölçümlü okuma metinleri. Hepsi aynı türde (kısa öykü) ve yakın uzunlukta; haftalar karşılaştırılabilsin.
// ARTICLES: göz gezdirme metinleri. Her paragrafın ilk cümlesi o paragrafın ana fikridir.
// Soru biçimi: [soru, doğru, yanlış, yanlış]. Seçeneklerin sırası ekranda karıştırılır.

export const STORIES = [
    {
        title: 'Son vapur',
        text: `Nermin iskeleye vardığında saat on biri dört geçiyordu. Gişedeki adam başını kaldırmadan "Son vapur," dedi, "acele et." Nermin turnikeden geçti, tahta köprüde ayakkabısının topuğu iki kalasın arasına sıkıştı. Çekti, çıkmadı. Ayakkabıyı orada bırakıp tek ayağı çorapla vapura atladı.

İçeride altı yolcu vardı. Pencere kenarındaki yaşlı kadın onun ayağına baktı, sonra çantasından bir çift örgü patik çıkardı. "Torunuma götürüyordum," dedi, "ayağı seninki kadar." Nermin almak istemedi. Kadın patikleri dizine koyup camdan dışarı bakmaya devam etti. Biraz sonra Nermin birini giydi. Patik mor yünden örülmüştü, burnunda sarı bir düğme vardı.

Vapur karşı kıyıya yanaşırken çaycı yanlarına geldi. Elinde bir telsiz tutuyordu. "Karşıdan sordular," dedi, "köprüde topuklu bir ayakkabı bulmuşlar. Sabah ilk seferle gönderecekler." Yaşlı kadın güldü. Nermin çantasını açıp cüzdanını çıkardı, kadın eliyle durdurdu. "Para olmaz. Sabah ayakkabını almaya gelince patikleri çaycıya bırakırsın. Ben cuma günleri geçerim, ondan alırım."

Nermin ertesi sabah yediye çeyrek kala iskeledeydi. Ayakkabısı bir gazete kâğıdına sarılmıştı, topuğu da yapıştırılmıştı. Patikleri çaycıya uzattı. Çaycı onları aldı, tezgâhın altından bir kutu çıkardı. Kutuda üç çift patik daha vardı, hepsinin burnunda sarı düğme duruyordu. "Teyzenin torunu yok," dedi çaycı. "Her kış birkaç kişi böyle ayakkabısız kalıyor. O da örüyor."

Nermin işe geç kaldı. Öğle arasında yüncüye uğrayıp iki yumak mor yün aldı. Örgü bilmiyordu ama cuma gününe daha dört gün vardı.`,
        questions: [
            ['Nermin ayakkabısını neden bıraktı?', 'Topuğu kalasların arasına sıkıştı', 'Koşarken denize düşürdü', 'Turnikeye takıldı'],
            ['Yaşlı kadın patikleri kime götürdüğünü söyledi?', 'Torununa', 'Çaycıya', 'Kız kardeşine'],
            ['Kutudaki patiklerin ortak özelliği neydi?', 'Burunlarında sarı düğme olması', 'Hepsinin aynı boyda olması', 'Kurdeleyle bağlanmış olmaları'],
            ['Nermin öğle arasında ne aldı?', 'Mor yün', 'Yeni bir ayakkabı', 'Yaşlı kadına çiçek']
        ]
    },
    {
        title: 'Saatçinin defteri',
        text: `Halil Usta dükkânı kapatmaya karar verdiğinde tamir bekleyen on yedi saat vardı. Her birinin sahibini aradı. On dört kişi geldi, saatini aldı. İki kişi taşınmıştı, onlara kargoyla yolladı. Geriye tek bir cep saati kaldı. Defterde karşısında yalnızca "Cevdet Bey, 1998" yazıyordu, telefon numarası yoktu.

Saat gümüştü, kapağının içine küçük bir gemi kazınmıştı. Halil Usta yayını değiştirip kurdu, çalışıyordu. Yirmi yılı aşkın süredir rafta durduğuna göre sahibinin onu unuttuğunu düşündü. Yine de vitrine bir kâğıt astı: "Gemili saatin sahibi aranıyor."

İlk hafta üç kişi geldi. Birincisi geminin yelkenli olduğunu söyledi, oysa kapaktaki gemi bacalıydı. İkincisi saatin altın olduğunu iddia etti. Üçüncüsü hiçbir şey söylemeden saati uzun uzun seyretti, teşekkür edip gitti.

Dükkânın son günü, öğleye doğru genç bir kadın girdi. Kâğıdı görmemişti, yol sormak için uğramıştı. Halil Usta ona tarif ederken kadının gözü tezgâha kaydı. "Bu gemi," dedi, "dedemin kolundaki dövmenin aynısı." Dedesi yıllarca Karadeniz hattında ateşçilik yapmıştı. Adı Cevdet değildi, Rıfat'tı. Cevdet onun kaptanıydı.

Kadın telefonunu çıkarıp dedesini aradı. Hoparlörden kısık bir ses geldi: "Kaptan o saati bana bırakacaktı. Tamirciye verdim dedi, hangisine verdiğini söyleyemeden öldü. Şehirdeki bütün saatçileri gezdim." Halil Usta takvime baktı, sonra defteri açtı. 1998 yazının ağustos ayında dükkânı bir ay kapalı tutmuştu, annesi hastaydı.

Saati bir kutuya koydu. Defterde Cevdet Bey'in adının yanına bir çizgi çekti ve yazdı: "Teslim edildi." O gün kapıyı erken kapattı.`,
        questions: [
            ['Defterde cep saatinin karşısında ne eksikti?', 'Telefon numarası', 'Tarih', 'Sahibinin adı'],
            ['Saatin kapağındaki gemi nasıldı?', 'Bacalıydı', 'Yelkenliydi', 'Yarısı silinmişti'],
            ['Genç kadın dükkâna neden girdi?', 'Yol sormak için', 'Vitrindeki kâğıdı gördüğü için', 'Kendi saatini almak için'],
            ['Rıfat saati ararken Halil Usta\'yı neden bulamadı?', 'Dükkân o ay kapalıydı', 'Dükkân başka şehre taşınmıştı', 'Halil Usta saati tanımadığını söyledi']
        ]
    },
    {
        title: 'Yanlış numara',
        text: `Telefon her salı akşamı sekizde çalıyordu. Arayan yaşlı bir adamdı ve hep aynı şeyi soruyordu: "Lale, ilacını içtin mi?" Serkan ilk seferinde yanlış numara olduğunu söyledi. Adam özür dileyip kapattı. Ertesi salı yine aradı.

Üçüncü haftada Serkan numarayı engellemeyi düşündü. Sonra vazgeçti, çünkü adamın sesi rahmetli dayısına benziyordu. "İçtim," dedi bu defa. Karşı tarafta kısa bir sessizlik oldu. "İyi," dedi adam, "üstünü de ört, hava soğuyacak." O gece gerçekten kar yağdı.

Konuşmalar kış boyunca uzadı. Adamın adı Muammer'di, emekli bir meteoroloji memuruydu. Barometresinden okuduğu değerleri söylüyor, ertesi günün havasını tahmin ediyordu. Serkan bir kurye olduğu için bu işine yarıyordu. Muammer Bey televizyondaki hava durumundan daha az yanılıyordu.

Mart ayında bir salı telefon çalmadı. Serkan dokuza kadar bekledi, sonra numarayı kendisi aradı. Telefonu bir kadın açtı. "Ben Lale," dedi. Serkan ne diyeceğini bilemedi. Kadın babasının hastanede olduğunu, kalçasını kırdığını anlattı. "Siz salı günkü beysiniz," dedi sonra. "Babam numaramın son hanesini hep karıştırır. İlk hafta fark ettim, düzeltecektim. Ama telefonu kapatınca o kadar keyifli oluyordu ki."

Serkan ertesi gün paketlerini erken bitirip hastaneye gitti. Muammer Bey onu hiç görmemişti ama sesinden tanıdı. Komodinin üstünde küçük bir barometre duruyordu. İbre düşüktü. "Yarın yağmur var," dedi yaşlı adam, "motorla çıkma." Serkan ertesi gün servisi arabayla yaptı. Saat üçte sağanak başladı.`,
        questions: [
            ['Yaşlı adam aradığında hangi soruyu soruyordu?', 'İlacın içilip içilmediğini', 'Yemeğin yenip yenmediğini', 'Kapının kilitlenip kilitlenmediğini'],
            ['Serkan numarayı neden engellemedi?', 'Adamın sesi dayısına benziyordu', 'Numarayı bulamadı', 'Lale rica etti'],
            ['Muammer Bey emekli olmadan önce ne iş yapıyordu?', 'Meteoroloji memuruydu', 'Kuryeydi', 'Eczacıydı'],
            ['Lale yanlış numarayı neden düzeltmedi?', 'Babası konuşmalardan sonra keyifleniyordu', 'Babası onu dinlemiyordu', 'Hatayı mart ayında öğrendi']
        ]
    },
    {
        title: 'Köyün tek limonu',
        text: `Köyde limon yetişmezdi. Rakım yüksekti, kış uzun sürerdi. Emine Hanım yine de bir limon fidanı getirtti ve onu evin güney duvarına, sobanın bacasının geçtiği yere dikti. Komşular gülüştü. Muhtar fidana iki ay ömür biçti.

Fidan ilk kışı çuval bezine sarılı geçirdi. İkinci kış Emine Hanım çevresine eski pencerelerden bir kulübe yaptı. Camlar farklı boylardaydı, birinin üzerinde hâlâ okulun numarası duruyordu. Güneş vurunca içerisi ısınıyor, gece de duvarın taşı gündüz aldığı sıcaklığı geri veriyordu. Dördüncü yıl ağaç çiçek açtı. Yedi çiçekten yalnızca biri meyveye döndü.

Limon sararınca köyde bir telaş başladı. Herkes gelip bakıyor, kimse dokunmuyordu. Öğretmen çocukları sınıfça getirdi. Muhtar limonun köy şenliğinde açık artırmayla satılmasını, parayla çeşmenin onarılmasını önerdi. Emine Hanım düşüneceğini söyledi.

Şenlikten iki gün önce komşunun küçük oğlu Yusuf ateşlendi. Boğazı şişmişti, bir şey yutamıyordu. Annesi ıhlamur kaynattı ama çocuk içmedi. Emine Hanım makası aldı, limonu dalından kesti. Yarısını ıhlamura sıktı, kabuğunu da içine rendeledi. Koku bütün eve yayıldı. Yusuf bardağı bitirdi.

Şenlik günü muhtar kürsüye çıkıp limonun artık olmadığını açıkladı. Kalabalıkta bir uğultu koptu. O sırada Yusuf, avucunda bir şeyle öne yürüdü. Limonun dokuz çekirdeğini saklamıştı. Açık artırma çekirdeklerle yapıldı. Çeşmenin parası çıktı.

Bugün köyde dört limon ağacı var. Hepsi güney duvarlarında ve hepsinin çevresinde eski pencereler dizili. Muhtarınki en küçüğü.`,
        questions: [
            ['Emine Hanım fidanı nereye dikti?', 'Baca geçen güney duvarının dibine', 'Okulun bahçesine', 'Çeşmenin yanına'],
            ['Fidanın çevresindeki kulübe neyden yapılmıştı?', 'Eski pencerelerden', 'Naylon örtüden', 'Çam tahtasından'],
            ['Limon ne için kullanıldı?', 'Hasta çocuğun ıhlamuruna sıkıldı', 'Şenlikte satıldı', 'Muhtara armağan edildi'],
            ['Açık artırmada ne satıldı?', 'Limonun çekirdekleri', 'Ağacın dalları', 'Emine Hanım\'ın reçeli']
        ]
    },
    {
        title: 'Asansördeki satranç',
        text: `Dokuz katlı binanın asansöründe, aynanın altındaki küçük rafa biri bir satranç tahtası koymuştu. Yanında bir not vardı: "Beyaz oynadı. Sıra siyahta. Binen herkes tek hamle yapabilir."

Üçüncü kattaki Dilek ilk gün yalnızca baktı. İkinci gün siyah atı sürdü. Akşam dönünce beyaz bir fil yer değiştirmişti. Kimin oynadığını bilmiyordu. Bir hafta içinde oyuna bütün bina karıştı. Çocuklar piyonları gizlice iki kare ilerletiyor, altıncı kattaki emekli hâkim de onları yerine koyup rafa uyarı notları bırakıyordu.

Yönetici tahtayı kaldırmak istedi, yangın yönetmeliğini gösterdi. Toplantıya normalde beş kişi gelirdi, o akşam yirmi üç kişi geldi. Oylama yapıldı. Tahta kaldı, ama taşların altına mıknatıs yapıştırılacaktı, çünkü asansör beşinci katta hep sarsılıyordu.

Oyun kırk bir gün sürdü. Son hamleye yaklaşılırken siyah zor durumdaydı. Dilek tahtanın fotoğrafını çekip gece boyunca çalıştı, bir çıkış bulamadı. Sabah asansöre bindiğinde siyah filin beyazın son piyonunu aldığını gördü. Tahtada iki şahla iki fil kalmıştı, artık kimse kazanamazdı. Rafa yeni bir not iliştirilmişti: "Teşekkür ederim. Yeni oyunda siyahı ben alıyorum."

Yazı titrekti. Dilek yazıyı hâkimin notlarıyla karşılaştırdı, benzemiyordu. Kapıcıya sordu. Kapıcı biraz düşündü ve dokuzuncu kattaki Sabiha Hanım'ı söyledi. Kadın iki yıldır evden çıkmıyordu. Yalnızca geceleri, herkes uyuyunca asansörle bir kat iner, bir kat çıkarmış.

Dilek o akşam dokuzuncu kata çıktı, zili çaldı. Elinde beyaz taşların kutusu vardı.`,
        questions: [
            ['Nottaki kural neydi?', 'Binen herkes tek hamle yapabilir', 'Yalnızca çocuklar oynayabilir', 'Her gün bir hamle yapılır'],
            ['Taşların altına neden mıknatıs yapıştırıldı?', 'Asansör beşinci katta sarsılıyordu', 'Çocuklar taşları çalıyordu', 'Yangın yönetmeliği istiyordu'],
            ['Oyun nasıl bitti?', 'Berabere', 'Beyaz kazandı', 'Yönetici tahtayı kaldırdı'],
            ['Son notu kim yazmıştı?', 'Dokuzuncu kattaki Sabiha Hanım', 'Emekli hâkim', 'Kapıcı']
        ]
    },
    {
        title: 'Otuz yedi anahtar',
        text: `Büyük babası öldüğünde Kerem'e bir ev değil, bir halka anahtar kaldı. Halkada otuz yedi anahtar vardı ve hiçbirinin üzerinde etiket yoktu. Vasiyette tek cümle yazıyordu: "Biri işine yarar."

Büyük babası kırk yıl çilingirlik yapmıştı. Kerem önce evdeki kilitleri denedi. Altı anahtar altı kapıya uydu: sokak kapısı, bodrum, kömürlük, iki oda ve tavan arası. Sonra kasabaya çıktı. Fırıncı bir anahtarı tanıdı, eski dükkânının kepengiydi. Eczanenin arka kapısını, okulun kantinini, sinemanın makine dairesini açanlar da vardı. Büyük babası yaptığı her kilidin bir yedeğini saklamıştı, çünkü insanlar anahtarlarını kaybedip gece yarısı onun kapısını çalardı.

Bir ay sonra otuz altı anahtarın yeri belli olmuştu. Kerem her birini sahibine geri verdi. Kimisi teşekkür etti, kimisi bir komşusunun yıllarca evinin anahtarını taşıdığını öğrenince bozuldu. Kasap kilidini hemen değiştirdi.

Son anahtar küçük ve pirinçtendi. Kapı anahtarına benzemiyordu. Kerem onu bir süre cebinde taşıdı. Bir akşam büyük babasının çalışma tezgâhını temizlerken çekmecenin arkasında ikinci bir bölme olduğunu fark etti. Anahtar kilide girdi ve döndü.

Bölmede para yoktu. İçinde bir deste kart vardı, her birinin üzerinde bir isim ve bir tarih yazıyordu. Kartların arkasında kısa notlar vardı: "Ücret alınmadı, bebek içeride kalmış." "Ücret alınmadı, yağmur vardı." Kerem saydı, iki yüz on iki karttı.

Ertesi hafta dükkânın kepengini açtı. Tezgâha büyük babasının fotoğrafını koymadı. Kartlardan birini çerçeveletip astı.`,
        questions: [
            ['Vasiyette ne yazıyordu?', 'Biri işine yarar', 'Hepsini sahiplerine ver', 'Dükkânı kapatma'],
            ['Büyük baba yedek anahtarları neden saklıyordu?', 'İnsanlar anahtarını kaybedip kapısını çalıyordu', 'Koleksiyon yapıyordu', 'Belediye öyle istiyordu'],
            ['Anahtarını geri alınca kilidini değiştiren kimdi?', 'Kasap', 'Fırıncı', 'Eczacı'],
            ['Gizli bölmede ne vardı?', 'İsim ve tarih yazılı kartlar', 'Birikmiş para', 'Bir anahtar daha']
        ]
    },
    {
        title: 'Rüzgâr ölçen kız',
        text: `Defne'nin defteri 3 Nisan'da başlıyordu. Her sabah okula gitmeden önce çatıya çıkıyor, bir ipin ucuna bağladığı kurdelenin ne kadar kalktığına bakıyor ve bir sayı yazıyordu. Sıfır, kurdele hiç kıpırdamıyor demekti. Beş, kurdele yere paralel demekti.

Abisi bunun bilim olmadığını söyledi, çünkü alet yoktu. Defne aldırmadı. Haziran sonunda defterde seksen sekiz sayı vardı. Sayıları bir kâğıda noktalar hâlinde dizince bir şey gördü. Perşembe günleri rüzgâr hep daha düşüktü.

Rüzgârın haftanın gününü bilmesine imkân yoktu. Defne bunu fen öğretmenine sordu. Öğretmen sayıların yanlış olabileceğini söylemedi, "Perşembe günleri farklı ne yapıyorsun?" diye sordu. Defne iki gün düşündü. Perşembe sabahları annesi pazara erken gittiği için onu daha erken uyandırıyordu. Çatıya yedide değil, altıda çıkıyordu.

Temmuzda deneyi değiştirdi. Her gün hem altıda hem yedide ölçtü. Sonuç perşembeyle ilgili değildi. Kasabada rüzgâr, güneş karayı ısıtmaya başladıktan sonra denizden esiyordu. Altıda hava daha durgundu.

Balıkçı Rasim bunu duyunca güldü. "Bunu babam da bilirdi," dedi. Sonra deftere uzun uzun baktı. "Ama kaçta başladığını kimse yazmamıştı." Defne'nin ölçümlerine göre rüzgâr nisanda yedi buçukta, temmuzda altı kırkta çıkıyordu. Rasim o yaz ağlarını sayılara göre topladı.

Eylülde okul bir ölçüm aleti aldı. Defne onu çatıya, kurdelenin yanına bağladı. İlk hafta ikisini karşılaştırdı. Kurdelenin beşi, aletin saniyede sekiz metresine denk geliyordu. Defterin ilk sayfasına bunu yazdı ve eski sayıların yanına yenilerini ekledi.`,
        questions: [
            ['Defne rüzgârı başta neyle ölçüyordu?', 'İpe bağlı bir kurdeleyle', 'Okulun aletiyle', 'Bir uçurtmayla'],
            ['Perşembe ölçümleri neden düşük çıkıyordu?', 'Çatıya bir saat erken çıkıyordu', 'O gün pazar kuruluyordu', 'Kurdele o gün ıslaktı'],
            ['Öğretmen ne yaptı?', 'Perşembe günü neyi farklı yaptığını sordu', 'Sayıların yanlış olduğunu söyledi', 'Deneyi kendisi tekrarladı'],
            ['Defterde balıkçının işine yarayan bilgi neydi?', 'Rüzgârın kaçta başladığı', 'Rüzgârın hangi gün durduğu', 'Balığın hangi ayda geldiği']
        ]
    },
    {
        title: 'Kütüphane cezası',
        text: `Kütüphaneye gelen paketin üzerinde gönderen adı yoktu. İçinden 1974'te ödünç alınmış bir roman, bir de zarf çıktı. Zarfta beş yüz lira vardı. Yanındaki kâğıtta "Gecikme cezası" yazıyordu.

Memur Aysun hesapladı. O yılların tarifesiyle ceza bugün bir çay parası bile tutmuyordu. Bugünkü tarifeyle ise beş yüz lira çok az kalıyordu. Müdür parayı bağış olarak yazmasını söyledi. Aysun önce kitabın kartına baktı. Kartta son okuyucu olarak "F. Tuna" adı vardı, adres satırı silinmişti.

Kitabın sayfalarını çevirince kenarlarda kurşun kalemle yazılmış küçük notlar buldu. Biri bir tren saatini, biri bir kapı numarasını gösteriyordu. Yüz on ikinci sayfada bir cümlenin altı çizilmişti: "Gitmek kolaydı, haber vermek zordu." Aysun notlardaki kapı numarasını denedi. Sokak hâlâ duruyordu, ev de.

Kapıyı yetmiş yaşlarında bir adam açtı. Fikret Tuna onun kız kardeşiydi, Fikret'i erkek adı sanırlardı hep. 1974 sonbaharında bir sabah evden çıkmış, geride yalnızca eksik bir kitap bırakmıştı. Aile onu yıllarca aramıştı. Aysun paketi masaya koydu. Adam yazıyı görür görmez tanıdı.

Paketin üzerindeki damga İzmir'dendi. Aysun posta merkezini aradı, bilgi vermediler. Bunun üzerine kütüphanenin panosuna ve internet sayfasına bir duyuru koydu: "1974'te alınan romanı getiren okuyucumuza: cezanız fazla ödenmiştir. Para üstünü almak için kütüphaneye uğrayınız. Ağabeyiniz de bekliyor."

Üç hafta boyunca kimse gelmedi. Dördüncü haftanın pazartesi günü kapıda gri mantolu bir kadın durdu. Elinde ikinci bir kitap vardı. "Bunu da 1974'te almıştım," dedi.`,
        questions: [
            ['Paketten kitapla birlikte ne çıktı?', 'İçinde para olan bir zarf', 'Eski bir fotoğraf', 'Bir tren bileti'],
            ['Aysun evi nasıl buldu?', 'Kitabın kenarındaki kapı numarasından', 'Kütüphane kartındaki adresten', 'Posta merkezinden öğrendi'],
            ['Kapıyı açan adam kimdi?', 'Fikret\'in ağabeyi', 'Fikret\'in kendisi', 'Fikret\'in kocası'],
            ['Duyuruda okuyucu neden çağrılıyordu?', 'Para üstünü alması için', 'Cezayı tamamlaması için', 'Kitabı imzalaması için']
        ]
    },
    {
        title: 'Tuzcunun hesabı',
        text: `Tuz gölünün kıyısında iki kardeş yaşardı. Büyüğü İdris hesap tutar, küçüğü Veli kürek çekerdi. Her yaz sonunda kazancı yarı yarıya bölüşürlerdi. Bir yıl İdris, hesabın daha zor iş olduğunu söyleyip payının artmasını istedi. Veli itiraz etmedi. "Olur," dedi, "ama bir hafta yer değiştirelim."

İlk gün İdris'in elleri su topladı. İkinci gün sırtını doğrultamadı. Üçüncü gün, tuzun sabah serinliğinde kolay kalktığını, öğleden sonra taş gibi olduğunu öğrendi. Veli bunu ona hiç söylememişti, çünkü İdris hiç sormamıştı.

Veli de masada zorlandı. Alıcıların üçü borcunu geç ödüyordu, biri her seferinde çuvalları eksik saydığını iddia ediyordu. Veli bu adamın çuvallarını ayrı bir köşeye dizdi ve üzerlerine kireçle numara yazdı. Adam geldiğinde saymasını istedi. Altmış çuval vardı, adam altmış dedi ve bir daha şikâyet etmedi.

Haftanın sonunda iki kardeş aynı masaya oturdu. İdris payından söz etmedi. Kürek işinin sabah dörtte başlamasını önerdi, böylece öğle sıcağına kalmadan bitecekti. Veli de borçlular için bir tarih listesi yaptı ve listeyi depo kapısına astı. Adı listede duran ilk alıcı ertesi gün ödedi.

O yıl göl erken kurudu, tuz azdı. Yine de önceki yıldan fazla kazandılar. İdris defterin sonuna toplamı yazdı, altına iki eşit çizgi çekti. Veli çizgilere baktı ve sordu: "Hesap zor muydu?" İdris nasır tutmuş avucunu gösterdi. "Senin hesabın daha zormuş," dedi.`,
        questions: [
            ['İdris payının neden artmasını istedi?', 'Hesabın daha zor iş olduğunu düşündü', 'Göl onun adına kayıtlıydı', 'Daha çok kürek çekiyordu'],
            ['Tuz ne zaman kolay kalkıyordu?', 'Sabah serinliğinde', 'Öğleden sonra', 'Yağmurdan sonra'],
            ['Veli eksik saydığını söyleyen alıcıyı nasıl susturdu?', 'Çuvalları numaralayıp ona saydırdı', 'Ona indirim yaptı', 'Bir daha tuz satmadı'],
            ['Borçluların ödemesini ne sağladı?', 'Depo kapısına asılan liste', 'İdris\'in mektupları', 'Köy meclisinin kararı']
        ]
    },
    {
        title: 'Kayıp bavul',
        text: `Bavul bandından inen son parça Tarık'ın değildi. Rengi aynıydı, siyahtı, tekerleği de aynı yerden çatlaktı. Eve gidip açana kadar fark etmedi. İçinden kendi gömlekleri yerine kırk kadar tahta kukla çıktı.

Kuklaların her biri beze sarılmıştı. Bezlerin üzerine sahne sıraları yazılmıştı: "Kral, birinci perde." "Tilki, ikinci perde." Bir de program kâğıdı vardı. Gösteri ertesi gün saat ikide, çocuk hastanesinde yapılacaktı. Tarık havayolunu aradı, hat meşguldü. Yarım saat sonra bir görevli kayıt açtı ve üç iş günü içinde dönüleceğini söyledi.

Tarık'ın kendi bavulunda da önemli bir şey vardı. Pazartesi günkü iş görüşmesi için aldığı takım elbise içindeydi. Yine de o akşam takım elbiseyi değil, tilkinin kopmuş ipini düşündü. İp yerinden çıkmıştı. Dikiş kutusunu bulup bağladı.

Ertesi gün bir buçukta hastanenin kapısındaydı. Danışmada bir kadın telaşla telefonla konuşuyordu, ayağının dibinde siyah bir bavul duruyordu. Tarık onu tekerleğinden tanıdı. Kadın da onun elindekine baktı ve telefonu kapattı. Adı Meltem'di. Bütün gece havaalanında beklemişti.

Gösteri on dakika geç başladı. Meltem'in yardımcısı gelememişti, tilkiyi oynatacak kimse yoktu. Tarık daha önce kukla tutmamıştı. Perdenin arkasına geçti, ipleri karıştırdı, tilki sahneye ters girdi. Çocuklar en çok ona güldü.

Pazartesi görüşmesinde Tarık'a baskı altında nasıl çalıştığını sordular. Takım elbisesi biraz buruşuktu. Ceketinin cebinde unuttuğu küçük tahta tilkiyi çıkarıp masaya koydu ve anlatmaya başladı.`,
        questions: [
            ['Tarık bavulların karıştığını ne zaman anladı?', 'Evde bavulu açınca', 'Bandın başında', 'Havayolu arayınca'],
            ['Kendi bavulunda hangi önemli eşya vardı?', 'Görüşme için takım elbise', 'Pasaportu', 'Bilgisayarı'],
            ['Tarık akşam neyi onardı?', 'Tilkinin kopmuş ipini', 'Bavulun tekerleğini', 'Kralın tacını'],
            ['Tarık gösteride neden rol aldı?', 'Meltem\'in yardımcısı gelememişti', 'Çocuklar onu istedi', 'Kukla oynatmayı biliyordu']
        ]
    },
    {
        title: 'Göldeki fener',
        text: `Gölün ortasındaki kayalığa kurulan fener otuz yıldır yanmıyordu. Artık tekneler yönlerini telefondan buluyordu. Belediye feneri yıktırmaya karar verince Hatice itiraz dilekçesi yazdı. Dilekçesine tek gerekçe koydu: "Turnalar."

Belediyeden gelen mühendis bunu anlamadı. Hatice onu eylül sonunda kıyıya çağırdı. Güneş batarken gökyüzünde uzun bir çizgi belirdi. Turnalar gölün üzerine gelince alçaldı, fenerin çevresinde bir tur attı ve sazlığa indi. Hatice bunu çocukluğundan beri izliyordu. Kuşlar her yıl aynı turu atıyordu.

Mühendis ikna olmadı ama merak etti. Bir hafta sonra yanında bir kuş bilimciyle döndü. Kuş bilimci fenerin turnalar için bir işaret olabileceğini, bunu kanıtlamanın kolay olmadığını söyledi. Fener yıkılırsa ne olacağını görmek için feneri yıkmak gerekirdi. Bunu yapmak istemiyorlardı.

Hatice başka bir yol önerdi. Fenerin üstüne iki gün boyunca büyük bir gri örtü gerdiler, uzaktan kayalıktan ayırt edilmiyordu. İlk akşam sürü gölün üzerinden geçti, dönmedi, inmedi. İkinci akşam başka bir sürü geldi, o da durmadan güneye uçtu. Üçüncü gün örtüyü kaldırdılar. O akşam gelen sürü fenerin çevresinde döndü ve sazlığa kondu.

Üç akşam kesin bir kanıt sayılmazdı. Kuş bilimci bunu raporuna da yazdı. Belediye yine de yıkımı beş yıl erteledi ve her sonbahar sayım yapılmasını istedi. Sayımı Hatice yönetiyor. Mühendis de her eylülde izin alıp geliyor. Bu yıl fenerin paslı kapısını boyadı. Rengini Hatice seçti, gri olmamasını özellikle istedi.`,
        questions: [
            ['Hatice\'nin dilekçesindeki gerekçe neydi?', 'Turnalar', 'Teknelerin güvenliği', 'Fenerin yaşı'],
            ['Fenerin etkisini nasıl denediler?', 'Üstünü iki gün gri örtüyle kapattılar', 'Işığını yeniden yaktılar', 'Yanına ikinci bir fener kurdular'],
            ['Örtülüyken sürüler ne yaptı?', 'Durmadan geçip gitti', 'Kayalığa kondu', 'Göl üzerinde iki tur attı'],
            ['Belediye sonunda ne karar verdi?', 'Yıkımı beş yıl erteledi', 'Feneri hemen yıktırdı', 'Feneri müze yaptı']
        ]
    },
    {
        title: 'On ikinci mektup',
        text: `Postacı Cemal emekli olacağı gün çantasında on iki mektup buldu. On birinin adresi vardı. On ikincisinin üzerinde yalnızca "Mavi kapılı eve" yazıyordu.

Dağıtım bölgesinde otuz yıldır yürüyordu, mavi kapılı ev bilmiyordu. Önce on bir mektubu dağıttı. Son mektubu bıraktığı kadına mavi bir kapı görüp görmediğini sordu. Kadın düşündü. "Eskiden değirmenin oradaki ev maviydi," dedi, "sonra boyadılar." Cemal değirmene yürüdü. Kapı yeşildi. Tırnağıyla bir köşeyi kazıyınca altından mavi çıktı.

Kapıyı açan çocuk evde kimsenin mektup beklemediğini söyledi. Babaannesi içeriden seslendi. Kadın mektubu aldı, zarfı koklayıp güldü. "Bunu ben yazdım," dedi. Cemal şaşırdı. Kadın anlattı: Gençliğinde bu eve gelin gelmiş, uzaktaki annesine mektup yazmış, cevabı hep mavi kapılı eve gelmiş. Annesi okuma yazma bilmediği için zarfın üstünü köyün çocukları yazarmış. Kadın geçen hafta o günleri özleyip kendine bir mektup yollamış. Bakalım bulan olur mu diye merak etmiş.

"Bulunmasaydı ne olacaktı?" diye sordu Cemal. Kadın omuz silkti. "O zaman postanın değiştiğini anlardım."

Cemal çantasını eve boş götürdü. Ertesi sabah alışkanlıkla altıda uyandı, yapacak işi yoktu. Öğleye doğru bir kâğıt aldı, değirmendeki kadına nasıl bulduğunu anlattı: yeşil boyayı, tırnağını, altındaki maviyi. Zarfın üzerine yalnızca "Eskiden mavi olan kapıya" yazdı ve mektubu yeni postacının kutusuna attı.

Mektup dört gün sonra yerine ulaştı. Yeni postacının tırnağında yeşil boya vardı.`,
        questions: [
            ['On ikinci mektubun üzerinde ne yazıyordu?', 'Mavi kapılı eve', 'Değirmendeki kadına', 'Postacı Cemal\'e'],
            ['Cemal doğru evi nasıl anladı?', 'Yeşil boyayı kazıyınca altından mavi çıktı', 'Çocuk ona söyledi', 'Eski defterinde adresi buldu'],
            ['Mektubu kim yazmıştı?', 'Alan kadının kendisi', 'Kadının annesi', 'Köyün çocukları'],
            ['Cemal kadına mektubu nasıl yolladı?', 'Eksik adresle, yeni postacıyla', 'Kendi eliyle götürerek', 'Torunuyla']
        ]
    }
];

export const ARTICLES = [
    {
        title: 'Arılar yolu nasıl tarif eder?',
        text: `Bal arıları buldukları çiçeğin yerini kovandakilere hareketle anlatır. Kovana dönen arı peteğin üzerinde sekize benzeyen bir yol çizer. Bu yolun ortasındaki düz bölümde karnını iki yana sallar.

Düz bölümün yönü, çiçeğin güneşe göre yönünü verir. Kovanın içi karanlıktır ve petek dik durur. Arı bu yüzden yukarıyı güneşin yönü sayar. Çiçek güneşin otuz derece sağındaysa, sallanma da dikey çizginin otuz derece sağına doğru yapılır.

Sallanmanın süresi uzaklığı anlatır. Çiçek ne kadar uzaktaysa arı o kadar uzun sallanır. Çevresindeki arılar dansçıya antenleriyle dokunur, karanlıkta hareketi böyle izler. Dansçı ara sıra durup getirdiği nektardan tattırır, üzerindeki koku da hangi çiçeği aramaları gerektiğini belli eder.

Tarif kusursuz değildir, arının son metrelerde kokuya ihtiyacı vardır. Aynı yeri anlatan iki dans arasında birkaç derecelik fark olabilir. İzleyen arılar doğru bölgeye uçar, çiçeği orada koklayarak ve bakarak bulur.

Bu dili çözen kişi Avusturyalı bilim insanı Karl von Frisch oldu. Arıları boyayla işaretledi, yemleri farklı uzaklıklara koydu ve dansları tek tek kaydetti. Çalışması ona 1973'te Nobel Ödülü getirdi. O yıl ödülü hayvan davranışı üzerine çalışan iki araştırmacıyla paylaştı.`,
        questions: [
            ['Metnin ana konusu ne?', 'Arıların çiçeğin yerini dansla anlatması', 'Arıların bal yapma aşamaları', 'Arı sayısının neden azaldığı'],
            ['Düz bölümün yönü neyi verir?', 'Çiçeğin güneşe göre yönünü', 'Kovanın girişini', 'Nektarın miktarını'],
            ['Uzaklık nasıl anlatılır?', 'Sallanmanın süresiyle', 'Dansçı arının rengiyle', 'Dansın yapıldığı petekle']
        ]
    },
    {
        title: 'Bir gecede neler olur?',
        text: `Uyku tek parça değildir, birbirini izleyen evrelerden oluşur. Hafif uykuyla başlar, derin uykuya iner, sonra rüyaların en canlı olduğu REM evresine geçer. Bir döngü yaklaşık doksan dakika sürer ve gece boyunca dört ile altı kez tekrarlanır.

Derin uyku gecenin ilk yarısında yoğundur. Bu evrede kalp yavaşlar, tansiyon düşer ve uyandırmak zorlaşır. Büyüme hormonunun büyük bölümü de bu saatlerde salınır.

REM uykusu sabaha doğru uzar. Gecenin ilk REM evresi birkaç dakika sürerken sonuncusu yarım saati geçebilir. Bu evrede gözler kapakların altında hızla hareket eder, kol ve bacak kasları ise gevşek kalır. Uykusunu iki saat erken bölen biri bu yüzden en çok REM kaybeder.

Uykunun zamanını iki şey belirler. Biri uyanık geçirilen süre uzadıkça artan uyku baskısıdır. Öteki, ışığa göre ayarlanan vücut saatidir. Kahve birincisini gizler, çünkü kafein uyku baskısını bildiren adenozinin bağlandığı yerleri tutar.

Vücut saatini en kolay ayarlayan şey sabah ışığıdır. Uyandıktan sonra gün ışığı görmek saati öne çeker, gece geç saatte parlak ışığa bakmak geri atar. Her gün aynı saatte kalkmak bu yüzden yatış saatini zorlamaktan daha kolay sonuç verir.`,
        questions: [
            ['Metin temelde neyi anlatıyor?', 'Uykunun evrelerini ve zamanını neyin belirlediğini', 'Rüyaların ne anlama geldiğini', 'Uykusuzluğun ilaçla tedavisini'],
            ['REM uykusu gecenin hangi bölümünde uzar?', 'Sabaha doğru', 'İlk yarısında', 'Her saatte eşit kalır'],
            ['Vücut saatini en kolay ne ayarlar?', 'Sabah ışığı', 'Akşam yemeği', 'Oda sıcaklığı']
        ]
    },
    {
        title: 'Hamur neden kabarır?',
        text: `Ekmeği kabartan şey mayanın çıkardığı gazdır. Maya tek hücreli bir mantardır. Undaki nişastadan açığa çıkan şekerleri yer, karşılığında karbondioksit ve az miktarda alkol üretir. Alkolün çoğu fırında uçar.

Gazı içeride tutan ise glütendir. Una su eklenip yoğrulduğunda iki protein birbirine bağlanır ve esnek bir ağ kurar. Bu ağ balon gibi şişer. Mısır ununda aynı proteinler bulunmadığı için mısır ekmeği yoğun kalır.

Sıcaklık mayanın hızını belirler. Yirmi beş ile otuz derece arasında maya rahat çalışır. Buzdolabında iyice yavaşlar, elli beş derecenin üstünde ölür. Fırıncılar hamuru bazen bilerek soğukta bekletir, çünkü yavaş mayalanan hamurda daha çok tat oluşur.

Ekşi maya, un ve suda kendiliğinden çoğalan canlılarla yapılır. İçinde yabani mayalarla birlikte laktik asit bakterileri de yaşar. Ekşi tadı bu bakteriler verir. Asit, ekmeğin küflenmesini de geciktirir.

Kabuk ve iç, fırında ayrı yollardan pişer. Dış yüzey kuruyup yüz kırk dereceyi geçince şekerlerle proteinler tepkimeye girer, renk koyulaşır, o tanıdık koku çıkar. İç kısım ise suyunu koruduğu için yüz derecenin üstüne çıkmaz ve beyaz kalır.`,
        questions: [
            ['Metnin ana konusu ne?', 'Ekmek yapılırken hamurda ve fırında olanlar', 'Glütensiz beslenmenin yararları', 'Ekmeğin tarihi'],
            ['Gazı hamurun içinde ne tutar?', 'Glüten ağı', 'Alkol', 'Kabuk'],
            ['Ekşi mayadaki ekşi tat nereden gelir?', 'Laktik asit bakterilerinden', 'Eklenen sirkeden', 'Uzun pişirmeden']
        ]
    },
    {
        title: 'Deniz neden çekilir?',
        text: `Gelgitin asıl nedeni Ay'ın çekim gücüdür. Ay, Dünya'nın kendisine bakan yüzündeki suyu biraz daha güçlü çeker ve su orada kabarır. Dünya'nın öteki yüzünde çekim daha zayıf olduğu için orada da ikinci bir kabarma oluşur.

Kıyıların çoğunda deniz günde iki kez yükselir. Dünya dönerken her kıyı iki kabarmanın altından da geçer. Bu sırada Ay da yörüngesinde ilerlediği için iki yükselme arasında on iki saat değil, yaklaşık on iki saat yirmi beş dakika vardır.

Güneş de etki eder, ama daha az. Kütlesi çok büyüktür, buna karşılık çok uzaktadır. Yeni ay ve dolunayda Güneş ile Ay aynı doğrultuda çeker, gelgit büyür. Yarım ay zamanında birbirlerini zayıflatırlar ve fark azalır.

Kıyının biçimi yüksekliği çok değiştirir. Kanada'daki Fundy Körfezi giderek daralır ve sığlaşır, su orada on beş metreyi aşan farklarla yükselip alçalır. Akdeniz ise okyanusa dar bir boğazla bağlıdır. Türkiye kıyılarında gelgitin zor fark edilmesinin nedeni budur.

Gelgitten elektrik de üretilir. Fransa'daki Rance santrali 1966'dan beri çalışır. Suyun ne zaman yükseleceği yıllar öncesinden hesaplanabildiği için üretim rüzgâra göre daha öngörülebilirdir. Uygun kıyı sayısının azlığı bu santrallerin yayılmasını sınırlar.`,
        questions: [
            ['Metnin ana konusu ne?', 'Gelgitin nasıl oluştuğu ve neden yer yer değiştiği', 'Deniz seviyesinin yıllar içinde yükselmesi', 'Ay\'ın nasıl oluştuğu'],
            ['Güneşin gelgite etkisi nasıldır?', 'Vardır ama Ay\'ınkinden azdır', 'Ay\'ınkinden büyüktür', 'Hiç yoktur'],
            ['Türkiye kıyılarında gelgit neden zor fark edilir?', 'Akdeniz okyanusa dar bir boğazla bağlıdır', 'Kıyılar çok sığdır', 'Ay buradan uzak geçer']
        ]
    },
    {
        title: 'Haritalar neden yanıltır?',
        text: `Küre biçimindeki Dünya, bozulmadan düz bir kâğıda geçirilemez. Bir portakalın kabuğunu soyup masaya bastırdığında yırtılması gibi, haritada da bir şeyin feda edilmesi gerekir. Alan, biçim, uzaklık ve yönün hepsi birden doğru kalamaz.

En tanınan harita denizciler için çizildi. Gerardus Mercator 1569'da yaptığı haritada pusula yönlerini düz çizgi hâline getirdi. Kaptan iki liman arasına bir çizgi çekiyor, çizginin açısını izleyerek yol alıyordu.

Bu haritanın bedeli alanların bozulmasıdır. Kutuplara yaklaştıkça her şey büyür. Grönland, Afrika kadar görünür. Oysa Afrika yaklaşık on dört kat büyüktür. Ekvator çevresindeki ülkeler de olduğundan küçük durur.

Alanı doğru gösteren haritalar da vardır. Onlarda bu kez kıtaların biçimi bozulur, uzamış ya da eğilmiş görünürler. Atlas hazırlayanlar çoğu zaman ikisinin arasında bir yol seçer, alanı da biçimi de azar azar bozar.

Doğru harita, sorulan soruya göre değişir. Telefonundaki harita sokak köşelerini doğru açıyla göstermek için Mercator'un yöntemine dayanır. Orman kaybını ya da nüfus yoğunluğunu karşılaştıran biri ise eşit alanlı bir harita seçmelidir, yoksa kuzey ülkeleri olduğundan fazla yer kaplar.`,
        questions: [
            ['Metnin ana fikri ne?', 'Her düz harita bir şeyi bozar, seçim amaca bağlıdır', 'Eski haritalar bilgisizlikten yanlıştır', 'Dijital haritalar bütün hataları giderdi'],
            ['Mercator haritası kimler için çizildi?', 'Denizciler için', 'Vergi memurları için', 'Öğrenciler için'],
            ['Bu haritada en çok ne bozulur?', 'Kutuplara yakın yerlerin alanı', 'Pusula yönleri', 'Ekvatorun yeri']
        ]
    },
    {
        title: 'Dünyayı küçülten kutu',
        text: `Bugünkü ticaretin temelinde sıradan bir çelik kutu var. Konteyner yaygınlaşmadan önce gemiler elle yükleniyordu. Çuval, fıçı ve sandıklar tek tek taşınıyor, bir gemi limanda günlerce bekliyordu.

Fikri işe dönüştüren kişi kamyoncu Malcom McLean oldu. Yükün kamyondan gemiye parça parça aktarılmasını zaman kaybı olarak görüyordu. 26 Nisan 1956'da Ideal X adlı gemi, New Jersey'deki Newark'tan Houston'a elli sekiz konteynerle yola çıktı.

Asıl kazanç kutunun her yerde aynı ölçüde olmasından geldi. 1960'ların sonunda uluslararası ölçüler belirlendi. Böylece aynı kutu bir ülkede trene, ötekinde kamyona, limanda her vince uydu. Kutunun içi yolda hiç açılmadığı için hırsızlık ve hasar da azaldı.

Limanlar ve şehirler bundan etkilendi. Konteyner geniş alan istediği için eski şehir içi limanlar boşaldı, yenileri kentlerin dışında kuruldu. On binlerce liman işçisi işini kaybetti. Londra'nın eski rıhtımları kapandı, yerlerine yıllar sonra iş merkezleri ve konutlar yapıldı.

Taşıma ucuzlayınca üretim dünyaya dağıldı. Bir gömleğin pamuğu bir ülkede yetişip kumaşı ikincisinde dokunabiliyor, dikişi üçüncüsünde yapılabiliyor. Bugünün en büyük gemileri yirmi binden fazla konteyner taşır.`,
        questions: [
            ['Metnin ana konusu ne?', 'Konteynerin taşımacılığı ve üretimi değiştirmesi', 'Gemi yapımının tarihi', 'Liman işçilerinin grevleri'],
            ['Asıl kazanç nereden geldi?', 'Kutunun her yerde aynı ölçüde olmasından', 'Çeliğin ucuzlamasından', 'Gemilerin hızlanmasından'],
            ['Eski şehir limanlarına ne oldu?', 'Boşaldı, yenileri kent dışında kuruldu', 'Büyütülüp yenilendi', 'Yalnızca yolcuya ayrıldı']
        ]
    },
    {
        title: 'Sekiz kollu bir zekâ',
        text: `Ahtapotun sinir sistemi bizimkinden çok farklı kurulmuştur. Yaklaşık beş yüz milyon sinir hücresinin üçte ikisi kollarındadır. Her kol dokunduğu şeyi kendi başına yoklayabilir, beyin ayrıntıya karışmadan genel yönü belirler.

Vücudu da alışılmadık parçalardan oluşur. Üç kalbi vardır: ikisi kanı solungaçlara, biri vücuda pompalar. Kanı mavidir, çünkü oksijeni demir yerine bakır içeren bir proteinle taşır.

Kemiği olmadığı için şaşırtıcı yerlerden geçer. Vücudundaki en sert parça papağan gagasına benzeyen ağzıdır. Gaganın sığdığı delikten hayvanın kalanı da geçer. Akvaryumlardan kaçma öykülerinin çoğu buna dayanır.

Ahtapot saklanmak için derisini kullanır. Derideki küçük renk keseleri kaslarla açılıp kapanır ve renk bir saniyeden kısa sürede değişir. Hayvan yüzeyini de pürüzlendirip yosuna ya da kayaya benzeyebilir. Gözünde tek tip renk hücresi bulunduğu için renkleri bizim gibi görmediği düşünülür. Çevresine nasıl bu kadar iyi uyduğu hâlâ araştırılıyor.

Bu yetenekli hayvanların ömrü kısadır. Türlerin çoğu bir ile birkaç yıl arasında yaşar. Dişi yumurtlayınca beslenmeyi bırakır, yumurtaları temizler ve havalandırır. Yavrular çıktığında genellikle ölür. Yavru ahtapot bildiklerini annesinden öğrenemez, her şeyi kendisi dener.`,
        questions: [
            ['Metnin ana konusu ne?', 'Ahtapotun vücudu ve davranışındaki sıra dışı özellikler', 'Ahtapot avcılığının etkileri', 'Akvaryumda ahtapot bakımı'],
            ['Sinir hücrelerinin çoğu nerededir?', 'Kollarında', 'Beyninde', 'Gözlerinin çevresinde'],
            ['Yavrular neden annelerinden öğrenemez?', 'Anne genellikle yavrular çıkınca ölür', 'Anne yumurtaları terk edip gider', 'Yavrular başka denize sürüklenir']
        ]
    },
    {
        title: 'Küften gelen ilaç',
        text: `Penisilinin öyküsü kirlenmiş bir kapla başladı. Alexander Fleming 1928 eylülünde tatilden döndüğünde bakteri kaplarından birinde küf gördü. Küfün çevresindeki bakteriler ölmüştü. Fleming bakterileri öldüren maddeye penisilin adını verdi.

Buluş on yıl kadar rafta kaldı. Fleming maddeyi saflaştırmayı başaramadı, elde ettiği karışım çabuk bozuluyordu. Makalesi yayımlandı ama pek ilgi görmedi.

İlacı kullanılır hâle getiren ekip Oxford'daydı. Howard Florey, Ernst Chain ve arkadaşları 1940'ta maddeyi yeterince saflaştırıp fareler üzerinde denedi. Ertesi yıl Albert Alexander adlı bir polise verdiler. Hasta toparlandı, ama eldeki penisilin bitince enfeksiyon geri döndü ve adam öldü. Ekip, idrarından penisilin geri kazanmaya bile çalışmıştı.

Sorun artık üretimin azlığıydı. Araştırmacılar Amerika'ya gitti. Orada küf büyük tanklarda yetiştirildi ve pazarda bulunan küflü bir kavundan çok daha verimli bir tür elde edildi. 1944'te Normandiya çıkarması sırasında askerler için milyonlarca doz hazırdı.

Direnç konusundaki uyarı da en baştan yapıldı. Fleming, Florey ve Chain 1945'te Nobel aldı. Fleming ödül konuşmasında az doz kullanan birinin bakterileri dirençli hâle getirebileceğini söyledi. Bugün dirençli enfeksiyonlar dünyanın her yerinde görülüyor.`,
        questions: [
            ['Metnin ana konusu ne?', 'Penisilinin bulunuşundan yaygın ilaca dönüşmesi', 'Bakterilerin sınıflandırılması', 'Fleming\'in çocukluğu ve eğitimi'],
            ['İlacı kullanılır hâle kim getirdi?', 'Oxford\'daki Florey ve Chain\'in ekibi', 'Fleming tek başına', 'Amerikan ordusu'],
            ['Amerika\'da hangi sorun çözüldü?', 'Üretimin azlığı', 'İlacın yan etkileri', 'Patent anlaşmazlığı']
        ]
    },
    {
        title: 'Şehir geceleri neden sıcak?',
        text: `Büyük şehirler çevrelerindeki kırsal alandan daha sıcaktır. Fark en çok gece belirginleşir, açık ve rüzgârsız bir gecede birkaç dereceyi bulur. Buna kentsel ısı adası denir.

Nedenlerin başında yüzeyler gelir. Asfalt ve beton gün boyunca güneş ısısını biriktirir, güneş battıktan sonra yavaş yavaş geri verir. Yüksek binaların arasındaki dar sokaklarda bu ısı duvarlar arasında dolaşır, gökyüzüne kolay çıkamaz.

Bitki azlığı farkı büyütür. Ağaçlar gölge yapar, yapraklarından su buharlaştırarak havayı serinletir. Toprağın yerini kaplama aldığında yağmur kanalizasyona akar, buharlaşacak su kalmaz.

Şehrin kendi ürettiği ısı da eklenir. Motorlar, fabrikalar ve klimalar çalışırken dışarı sıcak hava verir. Klima odayı serinletirken sokağı ısıtır, sokak ısındıkça daha çok klima çalışır.

Çözümlerin çoğu basittir. Ağaç dikmek, çatıları açık renge boyamak ve geçirgen zemin kullanmak sıcaklığı düşürür. Açık renkli çatı güneşin büyük bölümünü geri yansıtır. Rüzgârın girebileceği koridorlar bırakmak da işe yarar, bunu planlama aşamasında düşünmek gerekir.

Sıcak geceler sağlığı doğrudan etkiler. Vücut gündüz sıcağının yükünü gece atar. Gece serinlemediğinde en çok yaşlılar ve üst katlarda oturanlar zorlanır.`,
        questions: [
            ['Metnin ana konusu ne?', 'Şehirlerin neden daha sıcak olduğu ve ne yapılabileceği', 'Klima seçerken bakılacaklar', 'Küresel ısınmanın kutuplara etkisi'],
            ['Isıyı gün boyu biriktiren nedir?', 'Asfalt ve beton', 'Ağaç yaprakları', 'Yağmur suyu'],
            ['Çatılar için önerilen nedir?', 'Açık renge boyamak', 'Yükseltmek', 'Metalle kaplamak']
        ]
    },
    {
        title: 'Neden unuturuz?',
        text: `Öğrenilen bilginin çoğu ilk günlerde kaybolur. Hermann Ebbinghaus bunu 1885'te kendi üzerinde ölçtü. Anlamsız heceler ezberledi, belirli aralıklarla ne kadarını yeniden öğrenmesi gerektiğine baktı. Kayıp ilk saatlerde hızlıydı, sonra yavaşlıyordu.

Tekrarı aralıklara yaymak unutmayı azaltır. Aynı süreyi tek oturumda harcamak yerine birkaç güne bölen kişi daha çok şey hatırlar. 2006'da yayımlanan ve 184 makaleyi bir araya getiren bir inceleme, bilginin ne kadar uzun süre hatırlanması isteniyorsa aralıkların da o kadar açılması gerektiğini buldu.

Kendini sınamak yeniden okumaktan iyidir. Kitabı kapatıp ne hatırladığını söylemek zor gelir, ama bilgiyi geri çağırmak onu güçlendirir. Aynı sayfayı ikinci kez okumak ise tanıdıklık hissi verir ve kişi bildiğini sanır.

Anlam, hatırlamayı kolaylaştırır. Ebbinghaus'un heceleri anlamsız olduğu için çabuk siliniyordu. Yeni bilgi önceden bilinen bir şeye bağlandığında tutunacak yer bulur. Satranç ustaları gerçek bir oyundaki taşların yerini bir bakışta hatırlar, taşlar rastgele dizilince üstünlükleri neredeyse yok olur.

Unutmanın yararı da vardır. Dün arabayı nereye bıraktığını hatırlamak, bugünkü yerini bulmayı zorlaştırır. Bellek, artık kullanılmayan ayrıntıları geride bırakarak işe yarayanı bulmayı kolaylaştırır.`,
        questions: [
            ['Metnin ana konusu ne?', 'Unutmanın nasıl işlediği ve hatırlamayı neyin artırdığı', 'Hafıza hastalıklarının tedavisi', 'Satrançta ustalaşma yolları'],
            ['Tekrar nasıl yapılırsa daha iyi sonuç verir?', 'Aralıklara yayılınca', 'Tek uzun oturumda', 'Yalnızca gece yapılınca'],
            ['Yeniden okumaktan iyi olan yöntem hangisi?', 'Kendini sınamak', 'Altını çizmek', 'Yüksek sesle okumak']
        ]
    },
    {
        title: 'Pusulasız yolcular',
        text: `Göçmen kuşlar binlerce kilometrelik yolu birden çok işarete bakarak bulur. Gündüz güneşin konumunu, gece yıldızları kullanırlar. Hava kapalıyken Dünya'nın manyetik alanından yararlandıkları da deneylerle gösterildi.

Yolun bir bölümü doğuştan bilinir, bir bölümü öğrenilir. Genç guguk kuşları anne babalarını hiç görmeden Afrika'ya gider. Turnalar ve leylekler ise yolu daha çok yaşlılarla uçarak öğrenir.

Göçün rekorları inanılması güç sayılara ulaşır. Kutup sumrusu her yıl Kuzey Kutbu çevresinden Antarktika'ya gidip döner. 2022'de verici takılan genç bir kıyı çamurçulluğu, Alaska'dan Tazmanya'ya on bir günde, hiç konmadan on üç bin beş yüz kilometreden fazla uçtu.

Kuşlar bu yolculuğa vücutlarını hazırlar. Yola çıkmadan önce çok yer, ağırlıklarının önemli bölümü kadar yağ biriktirirler. Bazı türlerde uçuşta işe yaramayan sindirim organları küçülür, varınca yeniden büyür.

Türkiye büyük göç yollarından birinin üzerindedir. Leylek ve kartal gibi büyük kuşlar sıcak hava akımlarına binerek süzülür. Denizin üzerinde bu akımlar zayıf olduğu için dar boğazları seçerler. İstanbul Boğazı ve Hatay, sonbaharda bu yüzden yüz binlerce kuşun geçişine sahne olur.

Yolculuğun tehlikeleri artıyor. Işıklı binalar geceleri uçanların yönünü şaşırtır. Kuruyan sulak alanlar da mola yerlerini azaltır.`,
        questions: [
            ['Metnin ana konusu ne?', 'Göçmen kuşların yolu nasıl bulup tamamladığı', 'Kuşların yuva yapma biçimleri', 'Evde kuş beslemenin kuralları'],
            ['Büyük kuşlar neden boğazları seçer?', 'Denizin üstünde sıcak hava akımları zayıftır', 'Boğazlarda yiyecek çoktur', 'Rüzgâr orada hiç esmez'],
            ['Kuşlar yola nasıl hazırlanır?', 'Yağ biriktirerek', 'Tüylerini dökerek', 'Günlerce uyuyarak']
        ]
    },
    {
        title: 'Sıfırın yolculuğu',
        text: `Sıfır, sayıların en geç kabul edilenlerinden biridir. İnsanlar koyunlarını ve çuvallarını sayarken "hiç"i yazmaya gerek duymadı. Romalıların rakamlarında sıfır için bir işaret yoktu.

İlk sıfırlar yalnızca boş yer gösteriyordu. Babilliler büyük sayıları yazarken eksik basamağa bir işaret koyuyordu. Bu işaret 204 ile 24'ü ayırmaya yarayan türden bir yer tutucuydu, kendi başına sayı sayılmıyordu. Mayalar da bağımsız olarak benzer bir işaret geliştirdi.

Sıfırla hesap yapmanın kuralları Hindistan'da yazıldı. Brahmagupta 628'de tamamladığı kitapta bir sayıya sıfır eklemenin onu değiştirmeyeceğini, bir sayıyı sıfırla çarpmanın sıfır vereceğini yazdı. Sıfıra bölmeyi de tanımlamaya çalıştı, bunda başarılı olamadı.

Bilgi Bağdat üzerinden Avrupa'ya geçti. Harezmi 9. yüzyılda Hint rakamlarıyla hesabı anlatan bir kitap yazdı. Kitabın Latince çevirisi yayıldı, "algoritma" sözcüğü onun adından geldi. Pisalı Fibonacci 1202'de yazdığı kitapta bu rakamları tüccarlara tanıttı.

Yeni rakamlar başta kuşkuyla karşılandı. Floransa'da 1299'da bankerlerin defterlerinde bu rakamları kullanması yasaklandı. Gerekçelerden biri, sıfırın kolayca altı ya da dokuza çevrilebilmesiydi. Hesabı kolaylaştırdıkları için sonunda yine de yerleştiler.

Bugün bilgisayarlar bütün bilgiyi iki işaretle saklar. Bunlardan biri sıfırdır.`,
        questions: [
            ['Metnin ana konusu ne?', 'Sıfırın sayı olarak kabul edilmesinin öyküsü', 'Roma rakamlarının kullanımı', 'Bilgisayarın icadı'],
            ['İlk sıfırlar ne işe yarıyordu?', 'Boş basamağı gösteriyordu', 'Borcu gösteriyordu', 'Bölme işlemi içindi'],
            ['Hesap kuralları nerede yazıldı?', 'Hindistan\'da', 'Floransa\'da', 'Babil\'de']
        ]
    }
];

// Teknikler penceresi. Yalnızca okunan kaynakların bulguları yazılır.
export const FINDINGS = [
    ['Hızın bir bedeli var', 'Hız iki ya da üç katına çıkınca anlama düşer. Bu yüzden hedef hızın ancak soruların en az dörtte üçünü bildiğinde artar.', 'rayner'],
    ['Gerçekçi kazanç', '30 üniversite öğrencisiyle yapılan bir denemede hem hızlı okuma uygulaması hem de okurken kendini izleme eğitimi hızı dakikada yaklaşık 35 kelime artırdı, anlama değişmedi. Grup küçüktü, kazancın ne kadar sürdüğü ölçülmedi.', 'klimovich'],
    ['Çok okumak', 'Hızı en güvenli artıran şey bol ve çeşitli okumak. Bir kelimeyle ne kadar sık karşılaşırsan onu o kadar çabuk tanırsın. Buradaki egzersizler haftada yaklaşık 25 dakika tutar, asıl payı kitabın taşır.', 'rayner'],
    ['Süreli okuma', '13 hafta boyunca süre tutup soru çözerek okuyan 18 yetişkin dakikada 102 kelimeden 152\'ye çıktı, anlamaları da arttı. Karşılaştırma için eğitim almayan bir grup yoktu ve bu kişiler yabancı dilde okuyordu, ana dilde artış daha küçük olabilir.', 'chang'],
    ['Aralıklı çalışma', '184 makalelik bir inceleme, tekrarı günlere yaymanın hatırlamayı artırdığını buldu. Program bu yüzden haftada dört kısa egzersizden oluşuyor.', 'cepeda'],
    ['Göz gezdirme', 'Süre yetmediğinde paragrafların başına ağırlık verenler önemli fikirleri daha iyi hatırladı. Ayrıntılarda böyle bir kazanç olmadı.', 'duggan']
];
export const MYTHS = [
    ['Tek tek akan kelimeler', 'Kelimeleri ekranda birer birer gösteren uygulamalar geri dönmeyi engeller. Geri dönemeyen okurların anlaması düştü.', 'schotter'],
    ['İç sesi susturmak', 'İç ses kötü bir alışkanlık sayılmıyor. Bastırılınca zor metinleri anlamak güçleşiyor.', 'rayner'],
    ['Satırı bir bakışta görmek', 'Göz her durakta birkaç harflik bir alanı net seçer. Hızlı okuma eğitiminin bu alanı genişlettiğine dair kanıt bulunmadı.', 'klimovich']
];
export const SOURCES = {
    rayner: ['Rayner ve ark., 2016', 'https://journals.sagepub.com/doi/pdf/10.1177/1529100615623267'],
    klimovich: ['Klimovich ve ark., 2023', 'https://eric.ed.gov/?id=EJ1372398'],
    chang: ['Chang, süreli okuma çalışması', 'https://core.ac.uk/download/323110037.pdf'],
    cepeda: ['Cepeda ve ark., 2006', 'https://pubmed.ncbi.nlm.nih.gov/16719566/'],
    duggan: ['Duggan ve Payne, 2009', 'https://eric.ed.gov/?id=EJ859956'],
    schotter: ['Schotter ve ark., 2014', 'https://journals.sagepub.com/doi/abs/10.1177/0956797614531148'],
    brysbaert: ['Brysbaert, 2019', 'https://www.bps.org.uk/research-digest/most-comprehensive-review-date-finds-average-persons-reading-speed-slower']
};
