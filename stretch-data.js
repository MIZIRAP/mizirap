// Esneme ve fizyoterapi içeriği: hareketler, hazır seanslar, bölge programları ve ağrı kuralı.
// Veri okumaz/yazmaz; ekran (stretch.js) ve asistan (ai-tools.js) ortak kullanır.
//
// Süre dayanakları: statik esnemede 10-30 sn tutuş ve kas başına toplam ~60 sn (ACSM); seans başına 4 dk'dan
// sonrası ek kazanç getirmiyor (Sports Med 2025;55:597). Programların kaynakları her programın `sources` alanında.
import { FIGS } from "./stretch-moves.js";

export const AREAS = ['Boyun', 'Omuz', 'Sırt', 'Bel', 'Kalça', 'Bacak', 'Ayak', 'El'];
export const KINDS = { esneme: 'Esneme', hareket: 'Hareketlilik', guc: 'Güçlendirme' };

// dose: { s } tutulan süre ya da { r, per } tekrar ve tekrar başına saniye; sets; sides: iki tarafa da yapılır
const MOVES = {};
const add = (id, name, area, kind, dose, steps, tip, stop, gear = '') => {
    MOVES[id] = { id, name, area, kind, sets: 1, ...dose, steps, tip, stop, gear, fig: FIGS[id] };
};
const T = { sides: true };

// ---------- Boyun ----------
add('boyun-yana', 'Boyun yana eğme', 'Boyun', 'esneme', { s: 20, sets: 2, ...T },
    ['Dik otur ya da ayakta dur, omuzlarını aşağıda bırak.', 'Kulağını omzuna doğru yavaşça eğ.', 'Aynı taraftaki elini başına koy; çekme, yalnızca ağırlığını bırak.'],
    'Esnediğin tarafın omzu yukarı kalkmasın.', 'Kola yayılan uyuşma ya da baş dönmesi olursa bırak.');
add('boyun-don', 'Boyun döndürme', 'Boyun', 'hareket', { r: 6, per: 6, ...T },
    ['Çeneni yere paralel tut.', 'Başını omzunun üstünden bakar gibi yavaşça çevir.', 'Sonda birkaç saniye bekle ve ortaya dön.'],
    'Rahat gittiğin yere kadar dön; her tekrarda biraz daha açılır.', 'Baş dönmesi ya da çift görme olursa bırak.');
add('boyun-capraz', 'Boyun çapraz esnetme', 'Boyun', 'esneme', { s: 20, sets: 2, ...T },
    ['Başını yarım çevir ve koltuk altına bakar gibi öne eğ.', 'Elini başının arkasına hafifçe koy.', 'Ense ile kürek kemiği arasındaki gerginliği nefesle bırak.'],
    'Kürek kemiği ile ense arasındaki kasa iyi gelir; masa başında en çok o gerilir.', 'Kola yayılan ağrı olursa bırak.');
add('boyun-direnc', 'Elle dirençli boyun', 'Boyun', 'guc', { r: 5, per: 8, ...T },
    ['Avucunu başının yanına koy.', 'Başınla eline hafifçe bastır, baş hiç kıpırdamasın.', 'Beş altı saniye tut, gevşe.'],
    'Gücünün üçte biri yeter. Nefesini tutma.', 'Bastırırken ağrı artıyorsa kuvveti azalt.');
add('cene-geri', 'Çeneyi geri çekme', 'Boyun', 'guc', { r: 10, per: 7 },
    ['Dik otur, karşıya bak.', 'Çeneni eğmeden düz geriye çek; ensen uzasın.', 'Beş saniye tut, bırak.'],
    'Gıdı yapar gibi. Göz hizan değişmesin.', 'Kola yayılan ağrı artarsa bırak.', 'Sandalye');

// ---------- Omuz ----------
add('kurek-sik', 'Kürek kemiklerini sıkma', 'Omuz', 'guc', { r: 10, per: 7 },
    ['Dik otur, kollar yanda.', 'Dirseklerini geriye çekip kürek kemiklerini birbirine yaklaştır.', 'Beş saniye tut, bırak.'],
    'Omuzlar kulağa değil, arkaya ve aşağıya gitsin.', 'Omuz önünde batma olursa hareketi küçült.', 'Sandalye');
add('sarkac', 'Kol sarkacı', 'Omuz', 'hareket', { s: 40, sets: 2, ...T },
    ['Bir elinle masaya yaslan, gövdeni öne eğ.', 'Diğer kolunu gevşekçe aşağı sarkıt.', 'Gövdeni sallayarak kolu öne arkaya ve küçük daireler hâlinde oynat.'],
    'Kolu omuz kasınla değil, gövdenin sallantısıyla oynat.', 'Omuz çıkığı geçirdiysen önce doktoruna sor.', 'Masa');
add('capraz-kol', 'Kolu göğse çekme', 'Omuz', 'esneme', { s: 30, sets: 2, ...T },
    ['Kolunu göğsünün önünden karşıya uzat.', 'Öbür kolunla dirseğin üstünden kendine çek.', 'Omzun arkasında gerginlik hissedince bekle.'],
    'Dirsekten değil, üst koldan çek. Omuz aşağıda kalsın.', 'Omzun önünde sıkışma ağrısı olursa kolu biraz indir.');
add('uyuyan', 'Yan yatarak omuz esnetme', 'Omuz', 'esneme', { s: 30, sets: 2, ...T },
    ['Esneteceğin omzun üstüne yan yat, dirsek omuz hizasında ve bükülü.', 'Öbür elinle ön kolunu yavaşça yere doğru it.', 'Omzun arkasında hafif gerginlikte dur.'],
    'Gövdeni çok az geriye devir; omuz sıkışmaz.', 'Omuz önünde ağrı varsa bu hareketi atla, kolu göğse çekmeyi yap.', 'Mat');
add('kapi-gogus', 'Kapı eşiğinde göğüs açma', 'Omuz', 'esneme', { s: 30, sets: 2 },
    ['Ön kollarını kapı kasasına daya, dirsekler omuz hizasında.', 'Bir adım öne geç.', 'Göğsün ve omuz önün açılana kadar gövdeni ilerlet.'],
    'Belini çukurlaştırma, karnın hafif sıkı olsun.', 'Omuz çıkığı geçirdiysen dirsekleri omuz hizasının altında tut.', 'Kapı');
add('duvar-tirman', 'Duvarda kol kaydırma', 'Omuz', 'hareket', { r: 10, per: 6 },
    ['Duvara dön, avuç kenarlarını duvara koy.', 'Kollarını duvar boyunca yukarı kaydır.', 'Rahat ettiğin yükseklikte bir an dur, yavaşça in.'],
    'Yükselirken omuzlarını kulağına çekme.', 'Belli bir açıda keskin ağrı varsa onun altında kal.', 'Duvar');
add('dis-rot', 'Lastikle kolu dışa açma', 'Omuz', 'guc', { r: 12, per: 4, sets: 3 },
    ['Lastiği iki elinle tut, dirsekler belinde ve 90 derece.', 'Dirseklerini belinden ayırmadan ellerini dışa aç.', 'İki saniyede aç, iki saniyede geri gel.'],
    'Dirseklerin altına küçük bir havlu sıkıştırmak formu korur.', 'Ağrı 10 üzerinden 5\'i geçerse daha hafif lastik kullan.', 'Lastik');
add('lastik-cekis', 'Lastikle kürek çekişi', 'Omuz', 'guc', { r: 12, per: 4, sets: 3 },
    ['Lastiği göğüs hizasında sabitle, iki ucundan tut.', 'Dirseklerini geriye çekip kürek kemiklerini sık.', 'Kontrollü şekilde ileri bırak.'],
    'Gövden sallanmasın, iş sırtta olsun.', 'Omuz önünde batma olursa çekişi kısalt.', 'Lastik');
add('kol-cevirme', 'Kol çevirme', 'Omuz', 'hareket', { s: 30, sets: 1 },
    ['Ayakta dik dur.', 'Kollarını önden yukarı, arkadan aşağı büyük daireler çizerek çevir.', 'Yarısında yönü değiştir.'],
    'Küçük daireyle başla, ısındıkça büyüt.', 'Takılma ya da batma olursa daireyi küçült.');

// ---------- Sırt ----------
add('kedi-deve', 'Kedi-deve', 'Sırt', 'hareket', { r: 8, per: 6 },
    ['Eller omuz, dizler kalça altında dur.', 'Nefes verirken sırtını tavana doğru yuvarla.', 'Nefes alırken belini yavaşça çukurlaştır, göğsünü aç.'],
    'Sona zorlama; amaç omurgayı oynatmak.', 'Bacağa yayılan ağrı artarsa hareketi küçült.', 'Mat');
add('kitap-acma', 'Kitap açma', 'Sırt', 'hareket', { r: 6, per: 8, ...T },
    ['Yan yat, dizlerini kalça hizasına kadar çek, kollar önde üst üste.', 'Üstteki kolunu kitap açar gibi arkaya aç.', 'Gözün elini izlesin, bir nefes bekle ve dön.'],
    'Dizler birbirinden ayrılmasın; dönüş sırttan gelsin.', 'Omuz ağrırsa kolu biraz aşağıdan aç.', 'Mat');
add('sirt-acma', 'Sandalyede sırt açma', 'Sırt', 'hareket', { r: 8, per: 6 },
    ['Sırtlığı kürek kemiğinin altına gelen sandalyede otur.', 'Ellerini ensende birleştir.', 'Göğsünü tavana çevirip sırtlığın üstünden geriye uzan.'],
    'Bükülme belden değil, sırtın üst kısmından olsun.', 'Baş dönmesi olursa bakışını karşıda tut.', 'Sandalye');
add('cocuk', 'Çocuk pozu', 'Sırt', 'esneme', { s: 30, sets: 2 },
    ['Dört ayak duruşundan kalçanı topuklarına götür.', 'Kollarını öne uzat, alnını yere yaklaştır.', 'Nefesi beline gönder.'],
    'Dizlerin rahatsızsa araya yastık koy.', 'Dizde ağrı varsa atla.', 'Mat');
add('igne-iplik', 'İğneden iplik geçirme', 'Sırt', 'esneme', { s: 20, sets: 2, ...T },
    ['Dört ayak dur.', 'Bir kolunu öbür kolunun altından karşıya uzat.', 'Omzunu ve şakağını yere bırak.'],
    'Kalçan dizlerinin üstünde kalsın.', 'Boynuna yük binerse yastık kullan.', 'Mat');

// ---------- Bel ----------
add('diz-gogse', 'Tek diz göğse', 'Bel', 'esneme', { s: 25, sets: 2, ...T },
    ['Sırtüstü yat, dizlerin bükülü.', 'Bir dizini iki elinle göğsüne çek.', 'Belini yere bastırıp bekle.'],
    'Öbür ayağın yerde kalsın; bele daha yumuşak gelir.', 'Öne eğilince bacağına vuran ağrı varsa atla.', 'Mat');
add('cift-diz', 'Çift diz göğse', 'Bel', 'esneme', { s: 25, sets: 2 },
    ['Sırtüstü yat.', 'İki dizini de göğsüne çek.', 'Belin yere yayılsın, nefes al.'],
    'Dizleri tek tek indir.', 'Öne eğilince bacağına vuran ağrı varsa atla.', 'Mat');
add('pelvik-tilt', 'Beli yere bastırma', 'Bel', 'hareket', { r: 10, per: 6 },
    ['Sırtüstü yat, dizlerin bükülü.', 'Karnını hafifçe sıkıp bel boşluğunu yere bastır.', 'Üç dört saniye tut, bırak.'],
    'Kalçan yerden kalkmasın, hareket küçüktür.', 'Ağrı artarsa kuvveti azalt.', 'Mat');
add('kopru', 'Köprü', 'Bel', 'guc', { r: 10, per: 6, sets: 2 },
    ['Sırtüstü yat, ayaklar kalça genişliğinde.', 'Kalçanı sıkıp gövdeni dizden omza düz çizgi olana kadar kaldır.', 'Üç saniye tut, yavaşça in.'],
    'İtişi topuklarından ver. Belini yukarı kırma.', 'Bel ağrırsa yüksekliği azalt.', 'Mat');
add('kus-kopek', 'Kuş-köpek', 'Bel', 'guc', { r: 6, per: 10, ...T },
    ['Dört ayak dur, karnın hafif sıkı.', 'Bir kolunu ve çapraz bacağını yere paralel uzat.', 'Sekiz saniye kadar tut, yer değiştirmeden tekrarla.'],
    'Belinde bir bardak su varmış gibi düşün; dökülmesin.', 'Bel çukurlaşıyorsa yalnızca bacağı uzat.', 'Mat');
add('olu-bocek', 'Ölü böcek', 'Bel', 'guc', { r: 8, per: 5, sets: 2, ...T },
    ['Sırtüstü yat, kollar tavanda, dizler 90 derece.', 'Bir kolunu ve çapraz bacağını yavaşça uzat.', 'Belin yerden ayrılmadan geri dön.'],
    'Bel boşluğu açılıyorsa bacağı daha az uzat.', 'Ağrı artarsa yalnızca kolla yap.', 'Mat');
add('curl-up', 'McGill yarım mekik', 'Bel', 'guc', { r: 5, per: 10, ...T },
    ['Sırtüstü yat, bir diz bükülü, öbürü düz. Ellerin bel boşluğunda.', 'Başını ve omuzlarını yerden çok az kaldır.', 'Sekiz on saniye tut, in.'],
    'Beli yere bastırma, doğal boşluğu koru. Boynunla çekme.', 'Boyun ağrırsa başını elinle destekle.', 'Mat');
add('yan-kopru', 'Yan köprü', 'Bel', 'guc', { r: 4, per: 10, ...T },
    ['Yan yat, dirseğin omzunun altında.', 'Kalçanı kaldırıp gövdeni düz çizgi yap.', 'Sekiz on saniye tut, in.'],
    'Zor gelirse dizlerini büküp dizden destek al.', 'Omuz ağrırsa süreyi kısalt.', 'Mat');
add('yuzustu-dogrul', 'Yüzüstü doğrulma', 'Bel', 'hareket', { r: 10, per: 4 },
    ['Yüzüstü yat, ellerin omuz hizasında.', 'Kalçanı yerde bırakıp kollarınla göğsünü kaldır.', 'Bir an dur, yavaşça in.'],
    'Kalça ve bacaklar gevşek kalsın. Önce dirseklerin üstünde başlayabilirsin.', 'Ağrı bacaktan bele toplanıyorsa devam; bacağa doğru iniyorsa bırak.', 'Mat');
add('bel-don', 'Yatarak bel döndürme', 'Bel', 'hareket', { r: 8, per: 6, ...T },
    ['Sırtüstü yat, kollar yana açık, dizler bükülü.', 'Dizlerini birlikte bir yana bırak.', 'Omuzların yerde kalsın, ortaya dön.'],
    'Yere değdirmek şart değil.', 'Bacağa yayılan ağrı artarsa açıyı küçült.', 'Mat');
add('geri-egil', 'Ayakta geriye esneme', 'Bel', 'hareket', { r: 8, per: 4 },
    ['Ayakta dur, ellerin belinde.', 'Dizlerini bükmeden gövdeni geriye ver.', 'Bir an dur, dik dur.'],
    'Uzun oturmadan kalkınca yapmak için ideal.', 'Bacağa yayılan ağrı artarsa bırak.');
add('yana-egil', 'Ayakta yana esneme', 'Bel', 'esneme', { s: 20, sets: 2, ...T },
    ['Ayaklarını omuz genişliğinde aç.', 'Bir kolunu başının üstünden karşıya uzat.', 'Gövdenin yanı uzarken nefes al.'],
    'Öne ya da arkaya dönme, tam yana eğil.', 'Belde keskin ağrı olursa bırak.');

// ---------- Kalça ----------
add('kalca-fleksor', 'Diz üstünde kalça önü esnetme', 'Kalça', 'esneme', { s: 30, sets: 2, ...T },
    ['Bir diz yerde, öbür ayak önde dur.', 'Kalçanı sıkıp leğen kemiğini hafif içeri al.', 'Gövden dikken öne doğru kay.'],
    'Belini çukurlaştırma; esneme arkadaki kalçanın önünde olmalı.', 'Diz ağrırsa altına yastık koy.', 'Mat');
add('figur-dort', 'Yatarak dört figürü', 'Kalça', 'esneme', { s: 30, sets: 2, ...T },
    ['Sırtüstü yat, bir ayak bileğini öbür dizinin üstüne koy.', 'Alttaki bacağı arkasından tutup kendine çek.', 'Kalçanın dışında gerginlikte dur.'],
    'Başın ve omuzların yerde gevşek kalsın.', 'Dizde burulma hissi olursa bırak.', 'Mat');
add('oturarak-dort', 'Oturarak dört figürü', 'Kalça', 'esneme', { s: 30, sets: 2, ...T },
    ['Sandalyede otur, ayak bileğini öbür dizinin üstüne koy.', 'Sırtın düz, kalçadan öne eğil.', 'Kalçanın dışında gerginlikte dur.'],
    'Ofiste de yapılır.', 'Dizde burulma hissi olursa bırak.', 'Sandalye');
add('kelebek', 'Kelebek', 'Kalça', 'esneme', { s: 30, sets: 2 },
    ['Yere otur, ayak tabanlarını birleştir.', 'Topuklarını rahat ettiğin kadar kendine çek.', 'Dik otur ve dizlerini yere doğru bırak.'],
    'Dizlerini elinle bastırma.', 'Kasıkta keskin ağrı olursa bırak.', 'Mat');
add('istiridye', 'İstiridye', 'Kalça', 'guc', { r: 15, per: 4, sets: 2, ...T },
    ['Yan yat, dizler bükülü, topuklar bitişik.', 'Topukları ayırmadan üstteki dizini aç.', 'Bir an tut, yavaşça kapat.'],
    'Kalçan geriye devrilmesin. Kolaylaşınca dizlerin üstüne lastik tak.', 'Kalça yanında ağrı artarsa açıyı küçült.', 'Mat');
add('yan-bacak', 'Yan yatarak bacak kaldırma', 'Kalça', 'guc', { r: 12, per: 4, sets: 2, ...T },
    ['Yan yat, alttaki bacağını biraz bük.', 'Üstteki bacağı düz ve hafif geride kaldır.', 'Yavaşça indir.'],
    'Ayak ucun karşıya baksın, yukarı değil.', 'Kalça yanında ağrı artarsa yüksekliği azalt.', 'Mat');
add('bacak-sallama', 'Bacak sallama', 'Kalça', 'hareket', { r: 12, per: 2, ...T },
    ['Duvara ya da sandalyeye tutun.', 'Bacağını öne ve arkaya rahatça salla.', 'Her sallayışta biraz daha aç.'],
    'Isınma için uygundur; belin sallanmasın.', 'Arka bacakta ani çekilme olursa küçült.', 'Destek');

// ---------- Bacak ----------
add('hamstring-havlu', 'Havluyla arka bacak esnetme', 'Bacak', 'esneme', { s: 30, sets: 2, ...T },
    ['Sırtüstü yat, ayak tabanına havlu ya da kemer geçir.', 'Dizini kilitlemeden bacağını yukarı çek.', 'Bacağın arkasında gerginlikte dur.'],
    'Diz hafif bükük kalabilir; önemli olan belin yerde olması.', 'Karıncalanma ya da elektrik hissi varsa bacağı indir.', 'Havlu');
add('one-uzan', 'Oturarak öne uzanma', 'Bacak', 'esneme', { s: 30, sets: 2 },
    ['Bacakların önde, yere otur.', 'Kalçadan öne eğil, göğsün ileri gitsin.', 'Ayak ucuna değmek şart değil.'],
    'Sırtını yuvarlama.', 'Bel fıtığın varsa bunun yerine havluyla yatarak yap.', 'Mat');
add('quad-ayakta', 'Ayakta ön bacak esnetme', 'Bacak', 'esneme', { s: 30, sets: 2, ...T },
    ['Bir elinle duvara tutun.', 'Öbür elinle ayak bileğini kalçana doğru çek.', 'Dizler yan yana, kalça önde dur.'],
    'Yetişemiyorsan bileğine havlu dola.', 'Diz kapağında ağrı artarsa topuğu daha az çek.', 'Duvar');
add('duz-bacak', 'Düz bacak kaldırma', 'Bacak', 'guc', { r: 10, per: 6, sets: 3, ...T },
    ['Sırtüstü yat, bir diz bükülü.', 'Öbür bacağın uyluğunu sıkıp dizi düzleştir.', 'Otuz santim kadar kaldır, üç saniye tut, in.'],
    'Kaldırmadan önce uyluğu sık; diz bükülmesin.', 'Bel ağrırsa öbür dizini daha çok bük.', 'Mat');
add('quad-sik', 'Diz altına bastırma', 'Bacak', 'guc', { r: 10, per: 7, sets: 2, ...T },
    ['Otur, bacağın düz, dizinin altında havlu rulosu.', 'Dizinle ruloyu ezer gibi uyluğunu sık.', 'Beş saniye tut, gevşe.'],
    'Diz kapağının yukarı kaydığını görmelisin.', 'Keskin ağrı olursa kuvveti azalt.', 'Havlu');
add('yarim-squat', 'Yarım çömelme', 'Bacak', 'guc', { r: 10, per: 5, sets: 3 },
    ['Ayaklar omuz genişliğinde.', 'Sandalyeye oturur gibi kalçanı geriye ver, yarıya kadar in.', 'Topuklarından itip kalk.'],
    'Dizler ayak ucuyla aynı yöne baksın.', 'Diz ağrısı 5\'i geçerse daha az in.');
add('basamak', 'Basamağa çıkma', 'Bacak', 'guc', { r: 10, per: 5, sets: 3, ...T },
    ['Bir ayağını alçak bir basamağa tam koy.', 'O bacağınla itip yüksel.', 'Yavaşça, üç saniyede in.'],
    'Alttaki ayakla zıplama. Diz içe düşmesin.', 'Diz ağrısı 5\'i geçerse daha alçak basamak kullan.', 'Basamak');
add('baldir-duvar', 'Duvarda baldır esnetme', 'Bacak', 'esneme', { s: 30, sets: 2, ...T },
    ['Ellerin duvarda, bir ayak geride.', 'Arka diz düz, topuk yerde kalsın.', 'Kalçanı duvara yaklaştır.'],
    'Arka ayağın ucu tam karşıya baksın.', 'Aşil tendonunda keskin ağrı olursa bırak.', 'Duvar');
add('baldir-bukuk', 'Dizi bükerek baldır esnetme', 'Bacak', 'esneme', { s: 30, sets: 2, ...T },
    ['Aynı duruşta arka ayağı biraz öne al.', 'Topuk yerdeyken arka dizini bük.', 'Baldırın alt kısmında gerginlikte dur.'],
    'Alt baldır kası ve bilek hareketi için.', 'Bileğin önünde sıkışma olursa azalt.', 'Duvar');
add('asagi-kopek', 'Aşağı bakan köpek', 'Bacak', 'esneme', { s: 25, sets: 2 },
    ['Dört ayak duruşundan kalçanı yukarı kaldır.', 'Ellerinle yeri it, sırtını uzat.', 'Topuklarını sırayla yere yaklaştır.'],
    'Dizler hafif bükük olabilir, önce sırt uzasın.', 'Bilek ağrısı ya da yüksek tansiyon varsa atla.', 'Mat');

// ---------- Ayak ----------
add('topuk-yukselt', 'Topuk yükseltme', 'Ayak', 'guc', { r: 12, per: 5, sets: 3 },
    ['Duvara hafifçe tutun.', 'İki saniyede parmak ucuna yüksel.', 'Bir an dur, yavaşça in.'],
    'Kolaylaşınca tek ayakla yap.', 'Topuk ya da aşil ağrısı 5\'i geçerse iki ayağa dön.', 'Duvar');
add('topuk-basamak', 'Havluyla tek ayak topuk yükseltme', 'Ayak', 'guc', { r: 12, per: 8, sets: 3, ...T },
    ['Parmaklarının altına rulo havlu koyup basamak kenarında dur.', 'Üç saniyede yüksel, iki saniye tepede kal.', 'Üç saniyede topuğunu basamağın altına indir.'],
    'Gün aşırı yap. On iki tekrar kolaylaşınca sırt çantasıyla ağırlık ekle.', 'Ertesi sabah ilk adım belirgin kötüyse seti azalt.', 'Basamak ve havlu');
add('tek-ayak', 'Tek ayak denge', 'Ayak', 'guc', { s: 30, sets: 3, ...T },
    ['Tek ayak üstünde dur, diz hafif bükük.', 'Ayak tabanının üç noktasına eşit bas.', 'Kolaylaşınca gözünü kapat ya da yastıkta dur.'],
    'Yanında tutunacak bir yer olsun.', 'Bilek boşalıyorsa duvara tutun.');
add('bilek-pompa', 'Ayak bileği pompası', 'Ayak', 'hareket', { r: 15, per: 3, sets: 2 },
    ['Otur ya da yat, ayak boşta kalsın.', 'Ayak ucunu kendine çek, sonra ileri uzat.', 'Arada bilekle harf çizer gibi daireler yap.'],
    'Ağrısız aralıkta kal.', 'Ağrı artarsa hareketi küçült.');
add('bilek-lastik', 'Lastikle bilek itme', 'Ayak', 'guc', { r: 12, per: 4, sets: 3, ...T },
    ['Lastiği ayak ucuna geçir, öbür ucunu sabitle.', 'Ayağını lastiğe karşı ileri ve dışa it.', 'Yavaşça geri bırak.'],
    'Dizin dönmesin, iş bilekte olsun.', 'Dış bilekte keskin ağrı olursa daha hafif lastik kullan.', 'Lastik');
add('taban-esnet', 'Ayak tabanı esnetme', 'Ayak', 'esneme', { r: 10, per: 12, ...T },
    ['Otur, ayağını öbür dizinin üstüne koy.', 'Ayak parmaklarını elinle kaval kemiğine doğru çek.', 'Tabandaki gergin bandı hisset, on saniye tut.'],
    'İlk seti sabah yataktan kalkmadan, ilk adımdan önce yap.', 'Topukta keskin ağrı olursa daha hafif çek.');
add('top-yuvarla', 'Topla taban masajı', 'Ayak', 'hareket', { s: 60, ...T },
    ['Ayağının altına tenis topu ya da donmuş su şişesi koy.', 'Topuktan parmaklara yavaşça yuvarla.', 'Hassas noktada birkaç saniye bekle.'],
    'Ağırlığını azar azar ver.', 'Uyuşma varsa buzlu şişe kullanma.', 'Top');
add('havlu-topla', 'Parmakla havlu toplama', 'Ayak', 'guc', { r: 15, per: 3, sets: 2, ...T },
    ['Yere havlu ser, ayağını üstüne koy.', 'Parmaklarınla havluyu kendine doğru topla.', 'Bırak ve tekrarla.'],
    'Topuğun yerde kalsın.', 'Kramp girerse ara ver.', 'Havlu');

// ---------- El ----------
add('el-ust', 'Bilek üstü esnetme', 'El', 'esneme', { s: 20, sets: 3, ...T },
    ['Kolunu düz uzat, avuç içi yere baksın.', 'Öbür elinle elini aşağı ve kendine doğru bük.', 'Ön kolun üstünde gerginlikte dur.'],
    'Dirsek düz ama kilitli olmasın.', 'Dirsek dışında keskin ağrı olursa azalt.');
add('el-alt', 'Bilek içi esnetme', 'El', 'esneme', { s: 15, sets: 3, ...T },
    ['Kolunu düz uzat, elini dur işareti gibi kaldır.', 'Öbür elinle parmaklarını kendine çek.', 'Ön kolun içinde gerginlikte dur.'],
    'Klavye başında saatte bir yapılabilir.', 'Parmaklarda karıncalanma artarsa bırak.');
add('tendon-kaydir', 'Tendon kaydırma', 'El', 'hareket', { r: 8, per: 6, ...T },
    ['Parmakların düz başla.', 'Sırayla kanca, düz yumruk ve tam yumruk yap.', 'Her duruşta üç dört saniye bekle, düzelt.'],
    'Sıkma, yalnızca kaydır.', 'Uyuşma artarsa bırak.');
add('sinir-kaydir', 'Median sinir kaydırma', 'El', 'hareket', { r: 5, per: 8, ...T },
    ['Yumruk yap, bileğin düz.', 'Parmaklarını aç, sonra bileğini geriye bük, başparmağını yana aç.', 'Sırayla geri dön.'],
    'Bu bir esneme değil; hafif ve akıcı yap.', 'Karıncalanma hareketten sonra da sürüyorsa bırak.');
add('agirlik-bilek', 'Ağırlıkla bilek indirme', 'El', 'guc', { r: 12, per: 5, sets: 3, ...T },
    ['Ön kolun masada, elin kenardan sarkık, avuç içi yere baksın.', 'Öbür elinle ağırlığı yukarı kaldır.', 'Üç dört saniyede yalnızca o elinle indir.'],
    'Yarım litrelik su şişesi başlangıç için yeter.', 'Ağrı 5\'i geçerse ağırlığı azalt.', 'Küçük ağırlık');

export { MOVES };
export const moveList = Object.values(MOVES);

// ---------- Süre hesabı ----------
export const isTimed = (move) => Boolean(move.s);
export const defaultItem = (id) => ({ id, amount: MOVES[id].s || MOVES[id].r, sets: MOVES[id].sets });
export const LIMITS = { s: [5, 300, 5], r: [1, 50, 1], sets: [1, 6, 1] };
const clamp = (value, [min, max], fallback) => Math.min(max, Math.max(min, Math.round(Number(value)) || fallback));

// Kayıttan ya da asistandan gelen listeyi geçerli hâle getirir
export function cleanItems(items) {
    return (Array.isArray(items) ? items : []).filter(i => MOVES[i?.id]).slice(0, 40).map(i => {
        const base = defaultItem(i.id);
        return { id: i.id, amount: clamp(i.amount, isTimed(MOVES[i.id]) ? LIMITS.s : LIMITS.r, base.amount), sets: clamp(i.sets, LIMITS.sets, base.sets) };
    });
}

export const PREP_SECONDS = 5;       // hareketler ve taraflar arasında hazırlanma
export const SET_REST_SECONDS = 20;  // güçlendirme setleri arasında dinlenme

// Seansı oynatılacak adımlara açar: her set ve her taraf ayrı adımdır
export function buildSteps(items) {
    return items.flatMap(({ id, amount, sets }) => {
        const move = MOVES[id];
        const sides = move.sides ? ['Sol taraf', 'Sağ taraf'] : [''];
        return Array.from({ length: sets }, (_, set) => sides.map((side, i) => ({
            id, side, set: set + 1, sets, amount,
            seconds: isTimed(move) ? amount : amount * move.per,
            prep: set > 0 && i === 0 && move.kind === 'guc' ? SET_REST_SECONDS : PREP_SECONDS
        }))).flat();
    });
}
export const totalSeconds = (items) => buildSteps(items).reduce((n, s) => n + s.seconds + s.prep, 0);
export const minutesText = (seconds) => `${Math.max(1, Math.round(seconds / 60))} dk`;
export const amountText = ({ id, amount, sets }) => {
    const m = MOVES[id];
    return `${sets > 1 ? `${sets} × ` : ''}${amount} ${isTimed(m) ? 'sn' : 'tekrar'}${m.sides ? ' (iki taraf)' : ''}`;
};

// ---------- Hazır seanslar ----------
const it = (id, amount, sets) => ({ ...defaultItem(id), ...(amount ? { amount } : {}), ...(sets ? { sets } : {}) });
export const PRESETS = [
    { id: 'sabah', name: 'Sabah açılışı', icon: 'wb_sunny', note: 'Yataktan kalkınca bütün vücut', items: [it('kedi-deve'), it('cocuk', 30, 1), it('kalca-fleksor', 25, 1), it('kitap-acma', 5), it('yana-egil', 15, 1), it('kol-cevirme')] },
    { id: 'masa', name: 'Masa başı molası', icon: 'desktop_windows', note: 'Sandalyeden kalkmadan boyun, sırt ve bilek', items: [it('cene-geri', 8), it('boyun-yana', 20, 1), it('kurek-sik', 8), it('sirt-acma', 6), it('oturarak-dort', 25, 1), it('el-alt', 15, 1)] },
    { id: 'antrenman', name: 'Antrenman sonrası', icon: 'fitness_center', note: 'Çalışan büyük kaslar için', items: [it('quad-ayakta', 30, 1), it('hamstring-havlu', 30, 1), it('kalca-fleksor', 30, 1), it('figur-dort', 30, 1), it('baldir-duvar', 30, 1), it('kapi-gogus', 30, 1), it('capraz-kol', 30, 1)] },
    { id: 'isinma', name: 'Antrenman öncesi ısınma', icon: 'local_fire_department', note: 'Tutmadan, hareketle ısınma', items: [it('kol-cevirme'), it('kedi-deve', 6), it('bacak-sallama'), it('kitap-acma', 5), it('yarim-squat', 10, 1), it('bilek-pompa', 12, 1)] },
    { id: 'uyku', name: 'Uyku öncesi', icon: 'bedtime', note: 'Yavaş ve uzun tutuşlar', items: [it('cocuk', 45, 1), it('cift-diz', 30, 1), it('figur-dort', 40, 1), it('bel-don', 5), it('kelebek', 45, 1)] },
    { id: 'kalca', name: 'Kalça açma', icon: 'self_improvement', note: 'Çok oturanlar için', items: [it('bacak-sallama'), it('kalca-fleksor'), it('figur-dort'), it('kelebek'), it('kopru', 10, 1)] }
];

// ---------- Fizyoterapi programları ----------
const COMMON_FLAGS = ['Ciddi bir düşme ya da darbe sonrası başlayan ağrı', 'Ateş, açıklanamayan kilo kaybı ya da geceleri uyandıran, dinlenince geçmeyen ağrı'];
const SOURCE = {
    pain: ['Ağrı izleme modeli (tendon çalışmaları)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7181519'],
    spine: ['AAOS omurga egzersiz programı', 'https://orthoinfo.aaos.org/en/recovery/spine-conditioning-program'],
    shoulder: ['AAOS omuz egzersiz programı', 'https://orthoinfo.aaos.org/link/ce5a7057057c4693a636d4c344a32b87.aspx'],
    knee: ['AAOS diz egzersiz programı', 'https://orthoinfo.aaos.org/en/recovery/knee-conditioning-program/'],
    hip: ['AAOS kalça egzersiz programı', 'https://www.orthoinfo.org/globalassets/pdfs/2017-rehab_hip.pdf']
};
const phase = (name, goal, often, next, items) => ({ name, goal, often, next, items });

export const PROGRAMS = [
    {
        id: 'boyun', name: 'Boyun ağrısı ve tutulması', area: 'Boyun', icon: 'person',
        about: 'Masa başı, telefon ya da ters yatma sonrası boyun ve ense ağrısı. Boynu hareketsiz tutmak yerine sık ve küçük hareketler iyileşmeyi hızlandırır.',
        flags: ['Kolda ya da bacakta güçsüzlük, yürürken dengesizlik', 'Baş dönmesi, çift görme, konuşma ya da yutma güçlüğü', 'Ateşle birlikte çeneni göğsüne değdirememe', ...COMMON_FLAGS],
        avoid: ['Boynu kütletmek ve hızlı daire çizmek', 'Çok yüksek yastık', 'Kırk beş dakikadan uzun aynı duruş'],
        phases: [
            phase('Rahatlat', 'Ağrıyı azalt, hareketi geri kazan', 'Günde 2-3 kez', 'Başını iki yana da rahat çevirebiliyorsan', [it('boyun-don', 5), it('cene-geri', 6), it('kurek-sik', 8), it('boyun-yana', 15, 1)]),
            phase('Hareketlen', 'Ense ve üst sırtı aç', 'Günde 1-2 kez', 'Günlük işlerde ağrı 3\'ün altındaysa', [it('boyun-don'), it('cene-geri'), it('boyun-capraz'), it('sirt-acma'), it('kapi-gogus')]),
            phase('Güçlen', 'Boyun ve kürek kaslarını dayanıklı yap', 'Haftada 3 gün', 'Altı hafta sonra haftada 2 günle koru', [it('cene-geri', 10, 2), it('boyun-direnc'), it('lastik-cekis'), it('kitap-acma'), it('boyun-capraz', 20, 1)])
        ],
        sources: [['Boyun ağrısı kılavuzu, JOSPT 2017', 'https://www.apta.org/patient-care/evidence-based-practice-resources/cpgs/neck-pain-revision-2017'], ['NHS Berkshire boyun ağrısı', 'https://www.berkshirehealthcare.nhs.uk/advice/neck-pain']]
    },
    {
        id: 'omuz', name: 'Omuz ağrısı', area: 'Omuz', icon: 'accessibility_new',
        about: 'Kolu yukarı kaldırınca ya da üstüne yatınca artan ağrı (rotator manşet, sıkışma). En iyi destekli yaklaşım haftalarca süren düzenli güçlendirmedir.',
        flags: ['Kolun biçiminin bozulması ya da darbe sonrası kolu hiç kaldıramama', 'Göğüs ağrısı, nefes darlığı ya da çeneye yayılan sol omuz ağrısı (112)', 'Omuzda kızarıklık, şişlik ve ateş', ...COMMON_FLAGS],
        avoid: ['Ağrıyan omzun üstüne yatmak', 'Ağrılı dönemde baş üstü ağır kaldırma', 'Enseye barfiks ve enseye pres'],
        phases: [
            phase('Rahatlat', 'Omzu zorlamadan oynat', 'Günde 2 kez', 'Gece ağrısı azaldıysa', [it('sarkac'), it('kurek-sik'), it('duvar-tirman', 8), it('capraz-kol', 20, 1)]),
            phase('Hareketlen', 'Hareket açıklığını tamamla', 'Günde 1 kez', 'Kolunu baş üstüne 3\'ün altında ağrıyla kaldırıyorsan', [it('duvar-tirman'), it('capraz-kol'), it('uyuyan', 30, 1), it('kapi-gogus', 20, 2), it('dis-rot', 10, 2)]),
            phase('Güçlen', 'Rotator manşet ve kürek kaslarını güçlendir', 'Haftada 3 gün', 'On iki hafta sürdür, sonra haftada 2 günle koru', [it('dis-rot', 15, 3), it('lastik-cekis', 15, 3), it('duvar-tirman'), it('capraz-kol'), it('sirt-acma')])
        ],
        sources: [SOURCE.shoulder, ['Subakromiyal ağrıda egzersiz dozu derlemesi', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6350670'], SOURCE.pain]
    },
    {
        id: 'bel', name: 'Bel ağrısı', area: 'Bel', icon: 'airline_seat_recline_normal',
        about: 'Belirli bir hastalığa bağlı olmayan bel ağrısı. Yatak istirahati yerine hareket önerilir; çoğu atak birkaç haftada geçer.',
        flags: ['Kasık, makat ya da cinsel organ çevresinde uyuşma (112)', 'İdrar ya da dışkıyı tutamama, idrar yapamama (112)', 'İki bacakta birden uyuşma ya da güçsüzlük (112)', ...COMMON_FLAGS],
        avoid: ['Sabah kalkar kalkmaz ağır kaldırmak ve öne eğilmek', 'Uzun yatak istirahati', 'Ağrılı dönemde tam mekik'],
        phases: [
            phase('Rahatlat', 'Kasılmayı çöz, hareketten korkma', 'Günde 2-3 kez', 'Yürümek ve oturmak rahatladıysa', [it('pelvik-tilt'), it('diz-gogse', 20, 1), it('bel-don', 6), it('kedi-deve', 6)]),
            phase('Hareketlen', 'Beli ve kalçayı iki yöne de aç', 'Günde 1-2 kez', 'Günlük işlerde ağrı 3\'ün altındaysa', [it('kedi-deve'), it('yuzustu-dogrul'), it('kopru', 10, 1), it('kalca-fleksor', 30, 1), it('hamstring-havlu', 30, 1)]),
            phase('Güçlen', 'Gövdeyi dayanıklı yap (McGill üçlüsü)', 'Haftada 3-5 gün', 'Altı hafta sonra haftada 2-3 günle koru', [it('kedi-deve', 6), it('curl-up'), it('yan-kopru'), it('kus-kopek'), it('kopru', 10, 2), it('figur-dort', 30, 1)])
        ],
        sources: [SOURCE.spine, ['McGill üçlüsü, Harvard Health', 'https://www.health.harvard.edu/pain/three-moves-for-better-spine-health'], ['Kauda ekuina uyarı işaretleri, NHS', 'https://www.worcsacute.nhs.uk/leaflets/cauda-equina-syndrome/']]
    },
    {
        id: 'durus', name: 'Kambur duruş ve üst sırt', area: 'Sırt', icon: 'chair_alt',
        about: 'Uzun oturma sonrası üst sırtta yanma ve öne düşen omuzlar. Kusursuz bir duruş yoktur; sık duruş değiştirmek ve sırtı güçlendirmek işe yarar.',
        flags: ['Göğüs ağrısı ya da nefes darlığıyla gelen sırt ağrısı (112)', 'Bacaklarda uyuşma ya da güçsüzlük', ...COMMON_FLAGS],
        avoid: ['Saatlerce aynı duruş', 'Ekranı göz hizasının çok altında kullanmak'],
        phases: [
            phase('Rahatlat', 'Sırtı ve göğsü aç', 'Günde 2 kez', 'Gün sonu yanma azaldıysa', [it('sirt-acma', 6), it('kurek-sik', 8), it('kedi-deve', 6), it('kapi-gogus', 20, 1)]),
            phase('Hareketlen', 'Üst sırt dönüşünü artır', 'Günde 1 kez', 'Bir saat rahat oturabiliyorsan', [it('kitap-acma'), it('igne-iplik'), it('sirt-acma'), it('kapi-gogus'), it('cene-geri', 8)]),
            phase('Güçlen', 'Sırt ve kürek dayanıklılığı', 'Haftada 3 gün', 'Haftada 2 günle koru', [it('lastik-cekis', 15, 3), it('dis-rot', 12, 2), it('kus-kopek'), it('duvar-tirman'), it('cene-geri')])
        ],
        sources: [SOURCE.spine, SOURCE.shoulder]
    },
    {
        id: 'kalca', name: 'Kalça ve derin kalça ağrısı', area: 'Kalça', icon: 'directions_walk',
        about: 'Oturunca artan derin kalça ağrısı (piriformis) ya da kalça yanında yan yatınca artan ağrı. Önce rahatlatılır, sonra yan kalça kasları güçlendirilir.',
        flags: ['Düşme sonrası bacağın üstüne basamama', 'Kasıkta ya da makatta uyuşma, idrar sorunu (112)', 'Bacakta giderek artan güçsüzlük', ...COMMON_FLAGS],
        avoid: ['Bacak bacak üstüne atarak uzun oturma', 'Ağrılı kalçanın üstüne yatmak', 'Kalça yanı ağrıyorsa sert esnetme'],
        phases: [
            phase('Rahatlat', 'Kalçanın dışındaki gerginliği çöz', 'Günde 2 kez', 'Yarım saat rahat oturabiliyorsan', [it('oturarak-dort', 20, 2), it('diz-gogse', 20, 1), it('bel-don', 6), it('pelvik-tilt', 8)]),
            phase('Hareketlen', 'Kalçayı her yöne aç', 'Günde 1 kez', 'Merdivende ağrı 3\'ün altındaysa', [it('figur-dort'), it('kalca-fleksor'), it('kopru', 10, 1), it('istiridye', 12, 1), it('bacak-sallama')]),
            phase('Güçlen', 'Yan kalçayı güçlendir', 'Haftada 3 gün', 'Altı hafta sonra haftada 2 günle koru', [it('istiridye', 15, 3), it('yan-bacak', 12, 3), it('kopru', 12, 3), it('basamak', 10, 2), it('figur-dort', 30, 1)])
        ],
        sources: [SOURCE.hip, SOURCE.pain]
    },
    {
        id: 'diz', name: 'Diz önü ağrısı', area: 'Bacak', icon: 'airline_seat_legroom_extra',
        about: 'Merdiven, çömelme ve uzun oturmada diz kapağı çevresinde ağrı. Kılavuzlar kalça ve diz güçlendirmesini birlikte önerir.',
        flags: ['Dizin kilitlenmesi ya da sık sık boşalması', 'Hızla şişen, sıcak ve kızarık diz', 'Baldırda tek taraflı şişlik, sıcaklık ve ağrı', 'Darbe sonrası dört adım basamama', ...COMMON_FLAGS],
        avoid: ['Ağrılı dönemde derin çömelme ve zıplama', 'Koşu mesafesini birden artırma'],
        phases: [
            phase('Rahatlat', 'Dizi zorlamadan kası uyandır', 'Günde 1-2 kez', 'Merdivende ağrı 5\'in altındaysa', [it('quad-sik'), it('duz-bacak', 10, 2), it('istiridye', 12, 2), it('hamstring-havlu', 30, 1)]),
            phase('Hareketlen', 'Kalça ve dizi birlikte çalıştır', 'Haftada 3-4 gün', 'Yarım çömelmede ağrı 3\'ün altındaysa', [it('duz-bacak'), it('yan-bacak', 15, 2), it('kopru', 12, 2), it('yarim-squat', 8, 2), it('quad-ayakta', 30, 1), it('baldir-duvar', 30, 1)]),
            phase('Güçlen', 'Merdiven ve spor için dayanıklılık', 'Haftada 3 gün', 'On iki hafta sürdür', [it('yarim-squat', 12, 3), it('basamak', 10, 3), it('yan-bacak', 15, 3), it('topuk-yukselt', 12, 2), it('quad-ayakta', 30, 1)])
        ],
        sources: [['Diz önü ağrısı kılavuzu, JOSPT 2019', 'https://www.pubmed.gov/31475628/'], SOURCE.knee]
    },
    {
        id: 'bilek', name: 'Ayak bileği burkulması sonrası', area: 'Ayak', icon: 'footprint',
        about: 'Hafif ve orta burkulmada ilk günlerden sonra kontrollü hareket ve denge çalışması. Denge çalışması yeniden burkulma riskini azaltır.',
        flags: ['Burkulmadan sonra dört adım basamama', 'Bilek kemiklerinin üstüne basınca belirgin ağrı', 'Biçim bozukluğu, ayakta soğukluk ya da uyuşma', ...COMMON_FLAGS],
        avoid: ['İlk 48 saatte sıcak uygulama ve sert masaj', 'Denge gelmeden zıplama ve yön değiştirme'],
        phases: [
            phase('Rahatlat', 'Şişliği azalt, hareketi koru', 'Günde 3 kez', 'Topallamadan yürüyorsan', [it('bilek-pompa'), it('havlu-topla', 12, 1), it('baldir-duvar', 15, 1)]),
            phase('Hareketlen', 'Açıklık ve ilk güç', 'Günde 1 kez', 'Tek ayakta 30 saniye durabiliyorsan', [it('bilek-pompa', 15, 1), it('baldir-duvar', 30, 1), it('baldir-bukuk'), it('bilek-lastik'), it('topuk-yukselt', 10, 2), it('tek-ayak', 20, 2)]),
            phase('Güçlen', 'Denge ve spora dönüş', 'Haftada 3-5 gün', 'Altı hafta sürdür', [it('tek-ayak'), it('bilek-lastik', 15, 3), it('topuk-yukselt', 15, 3), it('basamak', 10, 2), it('baldir-bukuk', 30, 1)])
        ],
        sources: [['Ayak bileği burkulması kılavuzu, JOSPT 2021', 'https://www.pubmed.gov/33789434/']]
    },
    {
        id: 'topuk', name: 'Topuk ağrısı (plantar fasiit)', area: 'Ayak', icon: 'steps',
        about: 'Sabah ilk adımda batan topuk ağrısı. Taban esnetme kısa vadede rahatlatır, ağır ve yavaş topuk yükseltme uzun vadede daha çok iyileştirir.',
        flags: ['Topuğa hiç basamama ya da ani kopma hissi', 'Ayakta uyuşma ve karıncalanma', 'Şeker hastalığında ayakta yara', ...COMMON_FLAGS],
        avoid: ['Sert zeminde çıplak ayak dolaşma', 'Yürüyüş ya da koşuyu birden artırma'],
        phases: [
            phase('Rahatlat', 'Sabah ağrısını azalt', 'Günde 3 kez, ilki ilk adımdan önce', 'Sabah ağrısı yarıya indiyse', [it('taban-esnet'), it('baldir-duvar', 30, 1), it('top-yuvarla')]),
            phase('Hareketlen', 'Ayak içini ve baldırı hazırla', 'Günde 1-2 kez', 'İki ayak topuk yükseltme rahatsa', [it('taban-esnet'), it('baldir-duvar'), it('baldir-bukuk', 30, 1), it('havlu-topla'), it('topuk-yukselt', 12, 2)]),
            phase('Güçlen', 'Yavaş ve ağır yüklenme', 'Gün aşırı', 'Üç ay sürdür', [it('topuk-basamak'), it('taban-esnet', 5), it('tek-ayak', 30, 2)])
        ],
        sources: [['Topuk ağrısı kılavuzu, 2023', 'https://pubmed.ncbi.nlm.nih.gov/38037331/'], ['Taban esnetme çalışması, DiGiovanni', 'https://pubmed.ncbi.nlm.nih.gov/16882901/'], ['Ağır yüklenme çalışması, Rathleff', 'https://www.physio-network.com/blog/plantar-fasciopathy-aka-plantar-fasciitis-important-research-by-michael-rathleff-2/']]
    },
    {
        id: 'dirsek', name: 'Tenisçi dirseği', area: 'El', icon: 'sports_tennis',
        about: 'Kavrama ve kaldırmada dirseğin dış yanında ağrı. Yavaş indirmeli bilek güçlendirme temel egzersizdir; haftalar ister.',
        flags: ['Dirsekte şişlik, kızarıklık ve ateş', 'Darbe sonrası dirseği açıp kapatamama', 'Elde kalıcı uyuşma ya da güç kaybı', ...COMMON_FLAGS],
        avoid: ['Avuç aşağı bakarken ağır kaldırma', 'Uzun süreli sıkı kavrama'],
        phases: [
            phase('Rahatlat', 'Tendonu dinlendirmeden yükü azalt', 'Günde 2-3 kez', 'Bardak tutmak rahatsa', [it('el-ust', 30, 2), it('el-alt', 15, 2), it('kurek-sik', 8)]),
            phase('Hareketlen', 'Hafif yükle başla', 'Günde 1 kez', 'Hafif ağırlıkta ağrı 3\'ün altındaysa', [it('agirlik-bilek', 10, 2), it('el-ust', 30, 2), it('dis-rot', 10, 2)]),
            phase('Güçlen', 'Yükü haftadan haftaya artır', 'Haftada 3-4 gün', 'Altı ila on iki hafta sürdür', [it('agirlik-bilek', 15, 3), it('lastik-cekis', 12, 3), it('dis-rot', 12, 2), it('el-ust', 30, 1)])
        ],
        sources: [['Eksantrik egzersiz derlemesi, 2021', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8432114'], ['Esneme ve eksantrik karşılaştırması', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3445220']]
    },
    {
        id: 'karpal', name: 'El bileği ve karpal tünel', area: 'El', icon: 'back_hand',
        about: 'Başparmak, işaret ve orta parmakta gece uyuşması, klavye sonrası bilek ağrısı. Hafif kaydırma hareketleri ve gece bileği düz tutan atel birlikte kullanılır.',
        flags: ['Sürekli uyuşma ya da başparmak dibinde erime', 'Elden sık sık eşya düşürme', 'Uyuşmanın yüze ya da bacağa da gelmesi (112)', ...COMMON_FLAGS],
        avoid: ['Bileği bükük tutarak uyumak', 'Uzun süreli titreşimli alet ve sıkı kavrama'],
        phases: [
            phase('Rahatlat', 'Sinire yer aç', 'Günde 2-3 kez', 'Gece uyanmaları azaldıysa', [it('tendon-kaydir', 5), it('sinir-kaydir'), it('el-alt', 15, 1)]),
            phase('Hareketlen', 'Bilek ve ön kolu esnet', 'Günde 2 kez', 'Klavye başında 45 dakika rahatsan', [it('el-alt', 15, 3), it('el-ust', 15, 3), it('tendon-kaydir'), it('sinir-kaydir'), it('boyun-yana', 20, 1)]),
            phase('Güçlen', 'Ön kol dayanıklılığı', 'Haftada 3 gün', 'Uyuşma dönerse ilk aşamaya in', [it('agirlik-bilek', 12, 2), it('tendon-kaydir'), it('el-alt', 15, 2), it('kurek-sik')])
        ],
        sources: [['AAOS karpal tünel egzersiz programı', 'https://orthoinfo.aaos.org/en/recovery/carpal-tunnel-syndrome-therapeutic-exercise-program/']]
    }
];
export const programById = (id) => PROGRAMS.find(p => p.id === id) || null;

// ---------- Ağrı kuralı ----------
// 0-10 ağrı. 0-3 rahat, 4-5 kabul edilebilir, 6 ve üstü fazla. Artan ağrı ertesi güne sarkmamalı.
export const PAIN_OK = 3;
export const PAIN_LIMIT = 5;
const ADVANCE_AFTER = 3;   // aşama atlamak için art arda rahat geçen gün sayısı

// sessions: bu programın seansları, en yeni önce. Öneri: { action: 'start'|'ease'|'back'|'stay'|'advance', phase, text }
export function physioAdvice(sessions, painNow = null) {
    const last = sessions[0];
    if (!last) return painNow > PAIN_LIMIT
        ? { action: 'start', phase: 0, text: 'Ağrın yüksek. İlk aşamadan, tekrarları yarıya indirerek başla.', scale: 0.5 }
        : { action: 'start', phase: 0, text: 'İlk aşamadan başla.' };
    const phase = Math.min(2, Math.max(0, Number(last.phase) || 0));
    const after = last.painAfter ?? null;
    const before = last.painBefore ?? null;
    const lower = Math.max(0, phase - 1);
    if (painNow !== null && painNow > PAIN_LIMIT) return {
        action: phase > 0 ? 'back' : 'ease', phase: lower, scale: phase > 0 ? undefined : 0.5,
        text: phase > 0 ? 'Bugün ağrın yüksek. Bir önceki aşamaya dön.' : 'Bugün ağrın yüksek. Aynı hareketleri yarı dozla yap.'
    };
    if (painNow !== null && before !== null && painNow >= before + 2) return { action: 'ease', phase, scale: 0.6, text: 'Ağrın geçen seansa göre artmış, yük fazla gelmiş olabilir. Bugün dozu azalt.' };
    if (after !== null && (after > PAIN_LIMIT || (before !== null && after >= before + 3))) return { action: 'ease', phase, scale: 0.6, text: 'Son seans ağrıyı artırmış. Bugün dozu azalt.' };
    const days = [];
    for (const s of sessions) {
        if ((Number(s.phase) || 0) !== phase || s.painAfter === null || s.painAfter === undefined || s.painAfter > PAIN_OK) break;
        if (!days.includes(s.dateStr)) days.push(s.dateStr);
    }
    if (phase < 2 && days.length >= ADVANCE_AFTER && (painNow === null || painNow <= PAIN_OK)) return { action: 'advance', phase: phase + 1, text: `${days.length} gündür rahat geçiyor. Sonraki aşamaya geçebilirsin.` };
    return { action: 'stay', phase, text: 'Aynı aşamayla devam et.' };
}

export const scaleItems = (items, scale = 1) => scale === 1 ? items : cleanItems(items.map(i => ({ ...i, amount: Math.max(1, Math.round(i.amount * scale)) })));
