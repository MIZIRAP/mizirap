# MIZIRAP — Proje Hafızası (Project Context)

- **Son Güncelleme:** 2026-12-30
- **Doğrulama:** Bu belge doğrudan kaynak kod taranarak güncellenmiştir. Çalışma kuralları, derleme ve önbellek sürümleme adımları [AGENTS.md](./AGENTS.md) dosyasında tanımlıdır.

---

## 1. Projenin Amacı ve Kapsamı
MIZIRAP; antrenman (split + 100 Şınav/100 Mekik/50 Barfiks hedef modülleri), kalori (fotoğraftan Gemini Vision kalori tahmini dahil), su, ilaç/takviye/vitamin takibi, finans (aylık sabit gider/abonelik ve CSV dışa aktarma dahil), kitap/film, alışveriş ve sağlık araçlarını tek çatı altında toplayan mobil öncelikli bir PWA (Progressive Web App) uygulamasıdır. Gemini API destekli yapay zeka asistanı ile doğal dille, sesli komutla veya görselle kayıt ekleme, hedef güncelleme, analiz ve program yönetimi yapılabilir.

---

## 2. Mimari Genel Bakış
- **SPA ve Yönlendirme (`app.js`):** Tek sayfa uygulamasıdır. Görünümler `<section class="view hidden" id="view-...">` bloklarıdır; ana ekran, giriş ve hedef modülü `index.html`'de, ötekiler `screens/` klasöründedir ve ilk açılışta sayfaya girer (`screen.js`). `window.showView(viewId)` aktif görünümü açar, History API (`pushState` / `popstate`) ile cihaz geri tuşunu destekler, sayfa geçişinde `#app-container` scroll konumunu sıfırlar ve `viewChanged` `CustomEvent` fırlatır. Alt navbar sırası `Dashboard -> Spor -> Finans -> Market` şeklindedir; Araçlar butonu Dashboard üst başlığındadır.
- **Başlangıç vs Lazy Load (Performans Optimizasyonu):**
  - Oturum açıldığında statik olarak yüklenen çekirdek modüller: `app.js`, `dashboard.js`, `auth.js`, `sharedState.js`, `listenerManager.js`, `firebase-config.js`. (İlaç widgetı önbelleği `localStorage` üzerinden anında doldurulur; sabah/akşam özeti `brief.js` yalnızca 05–12 ve 18–24 saatleri arasında yüklenir; `dashboard.js` kalori auto-heal okuması yalnızca `caloriesConsumed` alanı eksik veya negatifse çalışır.)
  - İlgili sekmeye veya özelliğe ilk girildiğinde dinamik `import()` ile yüklenen modüller: `water.js`, `profile.js`, `calories.js` (+ `photoCaloriesCore.js`), `finance.js`, `books.js`, `movies.js`, `shopping.js`, `history.js`, `tools.js`, `meds.js`, `workout.js` (+ `activeSession.js`), `challenges.js`, `exerciseDetail.js`, `ai-chat.js`, `tour.js` (+ `tourCore.js`), `games.js` (+ `app.js` `ensureGamesCss()` ile `games.css` ekran görünmeden önce yüklenir). `meds_symptoms` ve `exercises` dinleyicileri yalnızca ilgili ekrandayken açık tutulur.
  - Çıkış (logout) akışında tüm dinleyiciler temizlenir ve yüklenmiş modüllerin `_clearHooks` temizleyicileri çalıştırılır.
- **Veri Akışı ve Önbellek:** Firebase Firestore v10.14.1 (`persistentLocalCache` + `persistentMultipleTabManager`) ile çevrimdışı destek aktiftir. Dashboard (`users/{uid}/summary/daily-{YYYY-MM-DD}`) gerçek zamanlı `onSnapshot` ile dinlenir. Ortak profil/durum `sharedState.js`, dinleyici iptalleri `listenerManager.js` ile yönetilir.
- **PWA / Service Worker (`sw.js`):** `mizirap-static-v129` (çekirdek yerel dosyalar ve küçük veri dosyaları), `mizirap-lazy-v1` (ilk kullanımda inen ağır dosyalar: `three-lite.js`, `english/*`, `games.css`; uygulama güncellenince silinmez, daha önce inmiş olanların sürümleri yenilenir) ve `mizirap-vendor-v1` (yazı tipleri, Firebase, jsDelivr; yeni yayında silinmez) önbellekleri ile Google Fonts, Firebase 10.14.1 SDK, sürümlü jsDelivr varlıkları, yerel statik varlıklar (`css`, görseller) **ve `?v=` parametreli yerel JS modülleri** için **cache-first**; sürümsüz aynı kök HTML/JS için **network-first** (önbellek yedekli; 5xx yanıtlarında veya yanıt 1,5 sn'yi aşarsa kayıtlı sayfa açılır) strateji uygular. Kurulurken çekirdek `?v=` dosyaları ile `assets/foods-tr.json`, `assets/words-tr.json`, `muscle-map.js`, `manifest.json` ve `icon-192.png` önbelleğe alınır; ağır dosyalar ilk kullanımda iner, henüz inmemiş bir bölüm çevrimdışı açılırsa kısa uyarı gösterilir. Firestore/Auth/Gemini isteklerine müdahale etmez.
- **Koyu Tema & iOS PWA Uyumluluğu:** `index.html` içinde `window.toggleDarkTheme` ile açık/koyu tema geçişi ve çift `theme-color` desteği bulunur. Bütün ekranların üst çubuğu ortak `.page-bar` / `.page-btn` bileşenidir (style.css bölüm 6). `app.js` iOS Safari/PWA için `--app-vh` viewport senkronizasyonu, ilk açılış sticky/navbar repaint düzeltmesi ve `?debug=1` ölçüm paneli içerir. Durum çubuğu stili `default` (simge eklenirken okunur, değişirse simge yeniden eklenmeli); `black-translucent` iOS 26'da başlığı bulanıklaştırır ve altta boşluk bırakır. `#status-edge` durum çubuğuna tema rengini verir; iOS bunu yalnızca sabit öğe eklenip çıkınca okuduğu için `scheduleStatusEdge` (app.js) açılışta, öne dönünce ve tema değişince şeridi söküp takar; `html, body` yüksekliği ölçülen `--app-vh` değil tam ekran boyudur, yoksa iOS kısa açılan pencereyi uzatmaz.

---

## 3. Dosya Ağacı ve Satır Sayıları (Kod Tabanı)

| Dosya | Satır | Sorumluluk |
|---|---|---|
| `index.html` | 691 | Giriş, ana ekran, alt çubuk, birkaç ortak pencere, sonradan gelen parçaların yerleri (`<template data-part="id">`), `importmap`, `modulepreload`, SRI script yükleyici, koyu tema geçişi |
| `workout.js` | 1035 | Antrenman programı (split) yönetimi, ilerleme ekranı, AI program yardımcıları |
| `ai-chat.js` | 2630 | Gemini sohbet paneli, mobil `visualViewport` klavye uyumu, bağlam toplama (`buildAiContext`), 154 araçlı Function Calling, kaydırarak onay kartı, Tını'nın durumları (`setMood`), Vision, sesli komut, Markdown ve kalıcı sohbet geçmişi |
| `ai-prompt.js`, `ai-declarations.js`, `ai-actions.js`, `ai-confirm.js`, `ai-context.js`, `ai-markdown.js` | — | Asistanın parçaları (29 Aralık 2026'da `ai-chat.js`'ten ayrıldı): sistem metni, araç tanımları, çekirdek araçların işleyişi ve ortak yardımcılar, onay kartı, her isteğe eklenen güncel durum, yanıt biçimi. `ai-chat.js` yalnızca sohbet paneli ve Gemini isteğidir |
| `tests/` | — | `units.test.mjs` (hesaplar), `project.test.mjs` (importmap, ekran parçaları, sürüm, yedek listesi), `browser.mjs` (bütün ekran ve pencereler, sahte Firestore ile). GitHub Actions `test.yml` her push'ta çalıştırır |
| `ai-tools.js` | 887 | Asistanın ek araçları (tanım + onay metni + çalıştırma tek yerde). Yeni araç buraya eklenir; `ai-chat.js` kendiliğinden görür |
| `finance.js` | 1698 | Gelir/gider, kategoriler, ödeme yöntemleri, para birimi/varsayılan ayarları, aylık sabit gider/abonelik motoru, Aylık Analiz arama/filtre/KPI ve CSV dışa aktarma |
| `calories.js` | 678 | Günlük kalori/makro takibi, besin kütüphanesi (Firestore `foodLibrary`), fotoğraftan kalori akışı ve düzenlenebilir onay kartı |
| `profile.js` | 1579 | Kategorili profil ana ekranı ve 7 alt ekran (`personal`, `body`, `ai`, `appearance`, `backup`, `security`, `danger`), anlık özetler, otomatik kaydetme durumu ve geri dönüşte flush, AI/Güvenlik kaydedilmemiş değişiklik uyarısı, seri rozetleri, JSON yedekleme/geri yükleme ve yeniden doğrulamalı hesap/veri silme akışı |
| `meds.js` | 1043 | İlaç, takviye ve vitamin takibi (Plan / Ürünler / Raporlar), 3 günlük yatay şerit, yuvarlak uyum barı, stok/belirti kaydı, bildirim/gizlilik/büyük yazı ayarları ve ana sayfa widgetı |
| `activeSession.js` | 1169 | Aktif antrenman oturumu sayacı, set/ağırlık/RPE kayıtları (kilo ve tekrar elle de yazılır), setler arası dinlenme sayacı (süre `localStorage` `miz_rest_seconds`), e1RM hesabı. İlerleme, rekor ve ay toplamı `progressBatch` ile yazılır; asistanın `logWorkout` kaydı da aynı yolu kullanır |
| `challenges.js` | 773 | 100 Şınav, 100 Mekik ve 50 Barfiks için 18 günlük 5 setlik progresif program ve tam ekran aktif seans yürütücüsü |
| `tools.js` | 622 | 14 sağlık/performans hesaplayıcısı (anlık hesaplama, "Hesapla" düğmesi yok), sürükle-bırak sıralama |
| `dashboard.js` | 540 | Günlük özet ekranı, migration/auto-heal, gece yarısı yenileme, SortableJS widget sıralama (ilaç widgetı dahil), başlangıç (onboarding) rehberi ve rehber tur tetikleyici |
| `app.js` | 647 | Giriş noktası, `onAuthStateChanged`, History API yönlendirme (profil alt ekranları ve geri tuşu koruması dahil), merkezi lazy-load ve logout temizlik yöneticisi, iOS viewport senkronizasyonu |
| `books.js` | — | Kitap listesi, sayfa ilerlemesi, PDF/EPUB yükleme, "Altını Çizdiklerim" listesi |
| `reader.js` | — | Kitap okuyucu (`view-reader`): sayfa/yazı görünümü, kalınan yer, çizme ve not, kelime anlamı, ilerlemeyi kitaba işleme |
| `reader-files.js` | — | Kitap dosyaları: IndexedDB (`mizirap-books`), EPUB (fflate) ve PDF (pdf.js) açma; EPUB içeriği yalnızca izinli etiketlerle yeniden kurulur |
| `read-log.js` | — | Okuma günlüğü: günlük sayfa, son 7 gün, bitiş tahmini, `finishedAt`; kitaplar, okuyucu ve asistan ortak kullanır |
| `body.js`, `body-log.js` | — | Vücut ve Uyku ekranı (`view-body`); kilo/ölçü geçmişi, uyku; kayıt biçimi ve uyku/yağ hesabı `body-log.js` içinde |
| `tasks.js`, `task-log.js` | — | Ödevler ekranı (`view-tasks`, Öğrenme'nin üçüncü sekmesi); kayıt biçimi ve `reminders` eşlemesi `task-log.js` içinde |
| `trend.js` | — | Uygulamanın ortak grafikleri: `trendHtml` (eğri; dokununca o günün değeri, `star` ile rekor noktası) ve `barsHtml` (günlük çubuk, hedef çizgisi, `color`). Su, kalori, vücut, uyku, okuma, odak ve egzersiz ilerlemesi bunu kullanır; Chart.js kaldırıldı |
| `backup-age.js` | — | Son yedeğin yaşı (30 günden eskiyse uyarı) |
| `installments.js`, `goals.js` | — | Taksitli sabit gider ve gelecek ayların bilinen giderleri; birikim hedefi hesabı (finans ve asistan ortak kullanır) |
| `barcode.js` | — | Barkodla besin: kamera + `assets/vendor/ean.js` (ZXing'in yalnız EAN/UPC okuyucusu, 57 KB), Open Food Facts v2; görüntü cihazdan çıkmaz |
| `search.js` | — | Uygulama içi arama (`view-search`, ana sayfa üst çubuğu): kayıtlar açılınca bir kez okunur, 2 dk bellekte kalır; `openItem(id)` veren modüllerde kaydın kendisi açılır |
| `reader-words.js` | — | Dokunulan kelimenin anlamı (program sözlüğü, yoksa Gemini) ve tekrar listesine ekleme |
| `water.js` | 196 | Günlük su takibi, ilerleme halkası ve hedef modalı |
| `movies.js` | — | Film/dizi listesi: duruma göre gruplar, tür seçimi ve arama; satırdan Başla / +1 bölüm / İzledim |
| `style.css` | 1168 | Tasarım katmanı: renk/gölge değişkenleri (açık ve koyu), yazı ölçeği, kart/kontrol yüzeyleri, üst-alt çubuk, pencereler, erişilebilirlik tercihleri |
| `fluid.js` | 281 | Akıcı etkileşim: elle sürüklenebilen pencereler, basma tepkisi, kaydırınca küçülen başlık, alt çubuk göstergesi, ekran geçişleri |
| `motion.js` | — | Ortak küçük hareketler: ekranın ilk açılışında kutuların sırayla oturması (`enter`), bölümlü seçicinin kayan parçası (`slideTab`), büyüyen çubuklar (`grow`), onay vuruşu (`pop`, `setValue`), yerinde değişen içerik (`settle`), sekme yönüne göre gelen içerik. Azaltılmış harekette çalışmaz |
| `sheet.js` | 197 | Ortak pencere motoru: `openSheet`/`closeSheet`, üst üste pencere sırası, Escape, klavye boşluğu, `showAlert`/`showConfirm`/`showPrompt` |
| `screens/*.js` | — | Ekranların ve pencerelerinin HTML'i; dosya adı işleyen modülle aynıdır (`screens/water.js` ↔ `water.js`). Modül kendi dosyasını ilk satırda `import` eder |
| `screen.js` | 16 | `mountScreen`: `screens/` parçalarını `index.html`'deki yerlerine koyar, pencere sürükleme ve karartmayı bağlar |
| `exercise-list.js` | 123 | 104 hazır hareketin adı ve ana kası (yalnızca veri; `exercises.js` çizer) |
| `exercises.js` | 348 | Egzersiz kütüphanesi: süzme, favori, özel hareket ekleme/silme, kas haritası penceresi, kas grubu eşlemesi, seçili süzgeç görünümü (`markChip`) |
| `games.css` | — | Oyun sahneleri: `#view-game[data-kind]` ortam renkleri, üç boyutlu parçalar, oyun kutuları. Neumorphism dilinin bilerek dışındadır, renkleri açık ve koyu temada aynıdır. Yerleşim `style.css`'tedir |
| `game-fx.js` | — | Oyun kutusu çizimleri (`TILES`), parçacık patlaması (`burst`) ve konfeti. Az hareket tercihine uyar |
| `swipe.js` | 315 | Sola kaydırılan satır (`swipeRow(kart, { onCopy, onEdit, onDelete })`) ve sağa sola kaydırarak sekme değiştirme (`swipeTabs`, `tabSwipeDir`; Alışveriş, Kitaplar, Film ve Dizi, İlaç ve Takviye, Öğrenme ekranları). Düğme yeri ve boyu `style.css` `.swipe-*` |
| `undo.js` | 101 | Silme + silik "Geri al" düğmesi: `deleteWithUndo` (belgeler), `offerUndo` (program parçası, `localStorage`). Yeni silme eklenirse bunlardan biri kullanılır |
| `daily-ui.js` | 96 | Su ve kalori ekranlarının ortak halka, haftalık çubuk ve gün parçaları |
| `finance-charts.js` | 224 | Aylık Analiz grafikleri ve satırları (harcama akışı, halka, çubuklar, özet kutuları, en çok değişen türler); veri okumaz, yalnızca çizer |
| `utils.js` | 445 | `formatMoney`, `formatDate`, `foldText` (Türkçe arama), `escapeHtml`, `validatePositiveNumber`, `formatLocalDateYMD`, abonelik tarih motoru, AI profil/hedef bağlam ve onboarding yardımcıları |
| `photoCaloriesCore.js` | 331 | Fotoğraftan kalori tahmini (Gemini Vision) için DOM/Firebase bağımsız istek, şema doğrulama, retry/fallback ve ayrıştırma çekirdeği |
| `assets/exercises/muscle-map.js` | 289 | Etkileşimli SVG kas haritası verisi ve `renderMuscleMap()` |
| `exerciseDetail.js` | 268 | Egzersiz ilerleme ekranı; grafiği `trend.js` çizer |
| `shopping.js` | 93 | Alışveriş ekranı (`view-shopping`): Listem, Ürünler ve Kampanyalar sekmeleri (`openTab`), liste yönetimi. Son iki sekmede `market.js` ilk kez açılınca iner (`window.loadMarket`). Eski `view-market` bağlantıları `app.js` `showView` içinde Ürünler sekmesine yönlenir |
| `market.js` | — | Alışveriş ekranının Ürünler ve Kampanyalar sekmeleri (`showMarket`, `setList`, `hideMarket`); listeyi `shopping.js` verir: kampanyalar, fiyat karşılaştırma, listeye ekleme ve `market-compare-modal` penceresi (`window.openMarketCompare`) |
| `market-data.js` | — | `market-data` dalındaki `deals.json` ve `prices.json` dosyalarını okur (yalnızca bellekte tutar), dört marketin raf fiyatını marketfiyati.org.tr'den canlı sorar (GitHub sunucularından erişilemiyor). `storeUrl(market, ürün)` ürün sayfasını, bilinmiyorsa marketin aramasını verir; Şube konumu `settings/market`'te durur (`loadPlace`, `savePlace`, `searchPlaces`; yaklaşık 1 km). Migros adresi ürün numarasının onaltılık yazımıdır, BİM'in raf ürünleri sitesinde yoktur |
| `market-match.js` | — | DOM'suz ürün eşleştirme: Türkçe ek atma, ambalaj ölçüsü, birim fiyat, liste adı ile market ürünü eşleme. Elle arama `searchProducts` ile puanlanır: adında geçen önce gelir, 15 bin ürün `prepareSearch` ile ekranı kilitlemeden parça parça hazırlanır; yalnızca rafı tutanlar ayrı döner (raf adları birleşiktir: "Mantı Makarna ve Erişte"). Veri toplayıcı da kullanır |
| `price-watch.js` | — | Fiyat takibi: listedeki en çok 20 ürünün en uygun canlı fiyatına günde bir kez bakar, birim fiyat en az %5 düşerse üç gün haber verir (sabah/akşam özeti, alışveriş listesindeki satır). Kayıt `settings/priceWatch`; konum değişirse baştan başlar |
| `weekly.js` | — | Pazar günü ana ekranda haftalık özet kartı (`dashboard-week-slot`); kart çizimi `brief.js` `fillCard` |
| `push.js` | — | Uygulama kapalıyken bildirim planı: 30 günlük saat + metin IndexedDB `mizirap-push`'a, yalnızca saatler `PUSH_URL` servisine (`PUT /device` ve bildirimsiz cihazlardan `PUT /plan`). `getDocsFromServer` + `waitForPendingWrites` ile boş/önbellek planı koruması, `baseRev`/`409` ile saat bağımsız çakışma önleme, 150 ms birleştirme, `keepalive` + `pagehide`/`visibilitychange` anında gönderim, `online` yeniden deneme, çıkış/hesap silme temizliği (`miz_push_sent_<uid>` içinde `v2\|rev=<N>\|...`). Durumu `mizirap:pushState` olayıyla bildirir |
| `push-worker/` | — | Cloudflare Workers bildirim servisi (siteye dahil değildir). `Device` Durable Object içinde cihaz kayıtları (`SHA-256(uid\|endpoint)`, `planVersion` alanıyla yarış koruması ve eski/yetim kayıtların otomatik temizlenmesi) ile kullanıcı cihaz listesi (`user:<sha256(uid)>`, çoklu cihaz dağıtımı ve cihaz bazlı tercihler); yalnızca saat ve cihaz adresi tutar, metin bilmez. Kurulum `push-worker/README.md` |
| `scripts/market/` | — | Veri toplayıcı (Node 22). `.github/workflows/market.yml` günde iki kez çalıştırır ve sonucu tek commit'lik `market-data` dalına yazar. Kaynaklar: Migros (fiyat ve Migroskop), BİM aktüel, ŞOK Haftanın Fırsatları. A101 kampanya sayfası otomatik okunamıyor; uygulama raf fiyatlarını kıyaslayıp A101'in en az %10 ucuz olduğu ürünleri gösterir (`bargainsOf`). Yeni market `collect.mjs` içindeki `SOURCES` tablosuna eklenir |
| `tour.js` | 257 | Yeni kullanıcılar için ekran üstü rehber tur (spotlight) arayüzü ve Firestore kalıcılığı (`settings/onboarding`) |
| `auth.js` | 211 | Giriş, kayıt, Google ile giriş, e-posta doğrulama ve şifre sıfırlama UI |
| `tourCore.js` | 226 | Rehber tur adım tanımları, görünürlük filtresi, tooltip konum hesaplama ve durum makinesi (DOM-bağımsız çekirdek) |
| `history.js` | 137 | Geçmiş özet görünümü (kalori, su, finans, kitap) |
| `stretch.js` | 670 | Esneme ve Fizyoterapi ekranı (`view-stretch`: Seanslar / Hareketler / Fizyoterapi), seans düzenleyici ve oynatıcı (`view-stretch-player`, süre bitiş anına göre) |
| `stretch-data.js` | 433 | 61 hareketin adım/doz/uyarıları, hazır seanslar, 10 bölge programı (kaynaklarıyla) ve ağrıya göre aşama önerisi (`physioAdvice`). Veri okumaz |
| `stretch-moves.js` | 71 | Hareketlerin çizim duruşları (`FIGS`) |
| `stretch-figure.js` | 443 | Eklem açılarından gölgeli, giysili insan modeli çizer. `figureSvg` durağan çizim (önbellekli), `playFigure` canlandırma: saniyede en çok 30 kare, yalnızca görünürken, parçaların `transform` değeri değişir; oynatıcıda sayaçla aynı tempoda. Azaltılmış harekette durur |
| `reminders.js` | 424 | Uygulama içi hatırlatıcılar: ekran, ekleme penceresi, üstte çıkan kart, 10 dk erteleme. Girişten 1,5 sn sonra her ekranda çalışır; uygulama kapalıyken bildirimi `push.js` sağlar. Kart 10 sn sonra ya da yukarı kaydırınca gizlenir ama kayıt bekler (zil noktası); `QUIET_VIEWS` ekranlarında (oyun, antrenman, esneme oynatıcısı, okuma, İngilizce alıştırma) çıkmaz |
| `brief.js` | 173 | Ana ekrandaki sabah (05-12) ve akşam (18-24) özeti. Kayıtlardan hesaplanır, Gemini kullanmaz; kapatma `localStorage` `miz_brief_closed_{uid}`; bir kez kapatılınca o gün ikisi de çıkmaz (`closedToday`), `settings/cards` { brief, week } ile öteki cihazlarda da kapanır |
| `meal-plan.js` | 148 | Haftalık yemek planı penceresi (Kalori ekranı takvim düğmesi), "Yedim" ile günlüğe ekleme |
| `budget.js` | 36 | Aylık bütçe hesabı ve uyarı metni (finans, asistan, özet ortak kullanır); %80 ve aşım uyarısı |
| `pal-sound.js` | — | Dostların sesi: her tür kendi çalgısını çalar (`palSound`), Web Audio ile üretilir; yalnızca dokununca. Ses kapısı Tını ile ortaktır (`soundContext`) |
| `day.js` | — | Gün ekranı ve ana sayfadaki gün şeridi: ilaç, hatırlatıcı, ödev, öğün planı, ödeme ve antrenmanı saat sırasıyla gösterir. Yalnızca okur; tek yazdığı ilaç dozudur (`meds.writeDose`) |
| `day-core.js` | — | Gün çizelgesinin saf kuralları (`dayItems`, `dayPlan`, `dayLine`): sıralama, 2 saatten uzun boşluklar ve önerileri |
| `stash.js`, `stash-core.js` | — | Sakladıkların ekranı (`view-stash`): not, bağlantı ve gizli kayıt panosu. Türü metinden çıkar (`kindOf`). Gizli kaydın içeriği asistana verilmez (`openOnly`, `searchRecords`), 20 sn sonra kapanır |
| `cling.js` | — | Tını açılan pencerenin üst kenarına tutunur (`cling` duruşu); `sheet.js`'in `mizirap:sheet` olayını dinler. Üstte 104px yer yoksa, sohbette ve oyunlarda çıkmaz; şifre alanında gözünü kapatır |
| `tini-day.js` | — | Tını'nın güne göre hâli (`dayLook`): görevler bitince taç, antrenman yapılınca ya da hareket görevi varken saç bandı, su hedefi dolunca damla, 23-05 arası uyku. `hero.js` hesaplar, `tini.js` `dressTini` bütün ekranlarda uygular |
| `ai-cards.js` | — | Sohbette yanıtın altındaki grafik kartları (bugün, su, kalori, harcama, uyku, kilo, antrenman, okuma, son 7 gün). Sayılar kayıtlardan gelir, modelden değil; hangi soruda hangisinin çıkacağı `ai-router.js` `pickCard`. Kart saklanmaz, sohbet yeniden açılınca yalnızca yazı kalır |
| `ai-motion.js` | — | Sohbetin hareketleri: çubuktan yükselen söz (`rise`), kelime kelime yanıt (`reveal`), Tını'nın elinden çıkan kayıt fişi (`slip`, `throwSlip`; her türün hareketi `style.css` `data-kind`), yumuşak kaydırma (`glide`) |
| `tini.js` | 500 | Maskot Tını: tek çizici ve tek tuval, ekranlar arasında taşınır. `mount(kutu, { pose })` → `pose`, `state`, `level`, `hop`, `spot` (piksel olarak yeri; uzaksa zıplayarak gider), `look`, `pluck`, `notes`, `release`. Sohbetteki yerini ve duruşunu `ai-chat.js` `findSeat` seçer: ana sayfadaki soru çubuğundan açılınca karşılama kartı aşağı uzayarak sohbete dönüşür (`growOpen`, `hero.js` `heroSpot`), kapanınca karta toplanır; başka yerden açılınca alttan yükselir. Yerler: boşken teknesi, konuşurken çubuğun üstü, onay kartının köşesi, seste önde, yer yoksa başlık. Boş kalınca kendi kendine kıpırdar. 3B açılamazsa `assets/tini/*.webp` görünür kalır; ekranda değilken durur |
| `hero.js` | 100 | Ana sayfanın üstü (selam, günün kalanı, soru çubuğu) ve giriş ekranındaki Tını |
| `friends.js` | — | Altı kurgu dostun üç boyutlu çizimi (`buildFriend`); Tını ile aynı sahnede, `mount(...).friend(...)` ile gösterilir. `assets/pals/<tür>.webp` durağan resimleridir |
| `pals-core.js` | — | Dostların kuralları (DOM'suz): görev ödülü, büyüme, hâl, sahiplenme koşulu |
| `pals.js`, `screens/pals.js` | — | `view-pals`: besleme, sevme, sahiplenme, ad ve ana sayfa seçimi; asistan araçları da buradan geçer |
| `slide.js` | 60 | `slideToConfirm`: kaydırarak onay. Tek dokunuş onaylamaz; klavye ve ekran okuyucu düğme gibi kullanır |
| `voice.js` | 85 | Sesli mesaj kaydı, 16 kHz WAV. Asistan yazıya döktürüp mesaj olarak gönderir; ses saklanmaz |
| `games.js` | — | Oyunlar ekranı (`view-games`) ve oyun ekranı (`view-game`): oyun kutuları, zorluk seçimi (3 yıldız altın kazancı dahil), süre, rekor, ortak altın kumbarası (`30 + coins`, `increment`), ipucu ücretlendirme ve kayıt. Oyunun kendi dosyası ilk açılışta iner |
| `games-coins.js` | — | Oyunlar ortak altın kumbarası: başlangıç bakiyesi (`30`), zorluklara göre ipucu fiyatları (`4/6/8/10`), yıldız payları (`0,5/1/1,5`), uzunluk katsayıları ve ipucu düğmesi biçimi (tek kaynak) |
| `games-list.js` | — | `GAMES` tablosu: oyunların adı, simgesi, zorlukları, kuralları ve rekor türü. Yeni oyun buraya eklenir |
| `game-*.js` | — | Satranç, Batak, Nonogram, 2048, Kelime Tahmini, Renk Sıralama, Solitaire ve Hafıza Kartları tahtaları; hepsi `mount(root, …)` verir, veri okumaz |
| `chess.js` / `batak.js` / `solitaire.js` / `nonogram.js` | — | Bu oyunların kuralları ve bilgisayar oyuncuları (DOM'suz). `cards.js` iskambil kartını çizer |
| `nonogram-pictures.js` | — | 80 nonogram resmi; büyükler Material Symbols simgelerinden (Apache 2.0) üretildi, hepsi mantıkla çözülür |
| `game-rope.js` | — | İp Çözme (3B): çubuğa bağlı ipler, altta tek boş yer. three.js sahnesi, sürükleme/dokunma, geri al, ipucu, kayıt (`v: 2`). Hareket yokken çizim durur |
| `rope-braid.js` | — | İp Çözme'nin mantığı: durum kesişme listesidir, ipin kurtulduğu örgü kuramıyla (Artin gösterimi) kesin hesaplanır. `solve` en kısa çözüm, `findPath` telefonda da hızlı arama |
| `rope-levels.js` | — | Her zorlukta 60 ip bölümü, en az hamlesine göre seçildi (kolay 6-7, orta 8-10, zor 11-13, usta 14+); 60'tan sonra ayna görüntüsüyle sürer |
| `rope-sim.js` | — | İp Çözme'nin yalnızca görünen fiziği; mantıkla uyuşmazsa (`matches`) ipler yeniden dizilir |
| `game-bus.js` / `bus-scene.js` | — | Otobüs Durağı (3B): sıkışık otopark, duraklar, InstancedMesh yolcular, dokunma kuyruğu, geri al, ek durak, ipucu, kayıt (`v: 1`). Hareket yokken çizim durur |
| `bus-core.js` / `bus-levels.js` | — | Otobüs Durağı kuralları, çözücü (DOM'suz) ve dört zorlukta kolaydan zora sıralı 160 bölüm (`scripts/bus-tune.mjs` üretir, 40'tan sonra ayna görüntüsüyle sürer) |
| `tube-levels.js` | — | Renk Sıralama bölümlerinin dağıtım numaraları (rastgele oynayanın bitirme oranına göre seçildi). Tüp boyu, gizli bilye ve renk sayısı `games-list.js` `spec`'te |
| `games-locks.js` | — | Zorluk kilitleri (DOM'suz): `NEED` öncekinde gereken bölüm ya da kazanma sayısı; daha önce oynanmış zorluk kilitlenmez |
| `game-sound.js` | — | Oyun sesleri (Web Audio ile üretilir, dosya yok) ve titreşim: `fx(ad, değer, gecikme)`. Tercih `miz_games_fx` (cihazda) |
| `game-petshop.js` | — | Pati Dükkânı ekranı (hayvan bakımı, 3B): yürüme, istek balonları, parmakla yıkama, mama dökme, tarama/kesim/süs, sabah ekranında geliştirme ve bölüm açma, gün sonu, muayene, okşama, top oyunu, aileye hayvan önerme ve hatıra defteri (`showBook`: Dostlar, Yuvalar). süsleme (`showDecor`: ilk dokunuş dener, ikincisi alır). Altı aşamanın hepsi bitti |
| `petshop-core.js` | — | Pati Dükkânı kuralları (DOM'suz): gün planı, sabır, bakım adımları (`STEPS`), mağaza (`STORE`, `storeOf`, `GOODS`, `stepShoppers`), muayene (`ACHES`, `listen`, `cure`, `apply`), pansiyon (`NOOKS`, `board`, `settle`; kalan misafir `state: 'oda'`), huylar (`MOODS`), yuva köşesi (`PENS`, `WISHES`, `judge`, `meet`, `offer`, `decline`, `adopt`, `cuddle`), bahçe (`FARM`, `YARD`, `GATE`, kırkma `SHEAR`, toynak `HOOF`, kümes `COOP`, `NESTS`, `gather`, `grab`, `stepCoop`; çırak `stepHelper` rafa ve kasaya bakar), süsler (`DECOR`, `decorate`, `owns`, `charm`), büyüyen oda (`ROOMS`, `bottomOf`), kazanç, `shopOf` (kaydı okur), `buy`, `buyRoom`, `simulate`. Yeni cins `GUESTS`, yeni hizmet `NEEDS` ve `STATIONS`a eklenir |
| `petshop-sculpt.js` / `petshop-pets.js` | — | Hayvan ve insanlar hazır model değildir: ölçülerden yontulur (yumuşak birleşen parçalar, surface nets), kemiklerle oynatılır. `BREEDS`teki ölçü ve `paint` cinsi belirler; `aCare` köşe verisi çamur, köpük, ıslaklık ve uzamış tüydür; süsleri `wearShape`, belirtileri `acheShape` kurar, ikisi de `Pet.pin` ile kemiğe takılır. Koyunun yünü `aCare`deki uzamış tüydür (`wool`), midillinin toynağı `Pet.hoof` ve `sole`, tavuk ayrı iskelettir (`Hen`); hepsi `makePet` ile kurulur |
| `petshop-scene.js` | — | Pati Dükkânı sahnesi: oda, küvet, mama köşesi, bakım kamerası, fırça (`rub`), parçacıklar; `photo({ breed, who, tone })` defterdeki fotoğrafı çeker (kaydedilmez, her açılışta yeniden çizilir); `style(look)` süsleri takar, `sculptLater` günün cinslerini sabah ekranında yontar. Bakım kamerasının önüne gelebilecek yüksek eşya `mayHide(z, ...parçalar)` ile kaydedilir ve kamera ardındayken gizlenir; yeni bölüm eklerken unutma. Yakın çekimde kedi ve köpeğe tüy katmanı (`Pet.coat`, `Rig.coat`) açılır, sayısı görüntü düzeyine göredir (`COAT`) |
| `game-castle.js` | — | Kale Nöbeti ekranı (kule savunma, 3B): sürükleyerek yürüyen okçu, kale ve okçu canı göstergeleri, ağır vuruşta kısa duraklama, dalga çağırma, destek, bölüm sonu. Yarım bölüm kaydedilmez, geçilen bölüm `progress.best`te durur |
| `castle-core.js` / `castle-levels.js` | — | Kale Nöbeti kuralları (DOM'suz): 20 yol haritası (21. bölümden sonra aynadaki hali), dalgalar, altı yapı, göletler, düşmanlar ve okçuya saldırıları (`stepFoes`, `stepThreats`, `bite`: peşine düşen kızıllar, ateş topu, yerde beliren darbe), `simulate` deneme oyuncusu. Dört diyarda 40 bölümün zorluğunu `scripts/castle-tune.mjs` ayarlar; kurallar değişince yeniden çalıştır |
| `castle-scene.js` | — | Kale Nöbeti sahnesi: kale ve kuleler kodla kurulur (`Kit`), karakterler `squad-models.js`ten gelir; zemin yükseltisi, göletler, kapılar, bayraklar ve yer izleri buradadır; `squad-scene.js`in çizicisi ve doku yardımcıları ortaktır |
| `game-squad.js` | — | Takım Koşusu ekranı: hazırlık, göstergeler, kart seçimi, dokunma, bölüm sonu, ganimetin hesaba geçmesi |
| `squad-scene.js` | — | Takım Koşusu sahnesi: dört dünya, ışık/gölge, kalabalıklar, mermiler, patlamalar, kamera; yavaş telefonda ayrıntı düşer (`lower`) |
| `squad-models.js` | — | `assets/squad/models.bin` okuyucusu ve `Crowd` (kemik animasyonlu kalabalığı tek çizimde çizer), `Motion` (klipler arası yumuşak geçiş), `gaitOf` (hıza uyan adım; `STRIDE` kliplerden ölçüldü) |
| `squad-gear.js` | — | Takım Koşusu'nun kalıcı gelişimi (DOM'suz): fiyatlar, ganimet, kayıttan donanım |
| `squad-armory.js` | — | Cephanelik penceresinin içeriği (silahlar ve takım geliştirmeleri) |
| `assets/squad/` | — | KayKit karakter ve dekorları (Kay Lousberg, CC0); `scripts/squad/pack.mjs` paketler. Silah resimleri `<silah>.webp` |
| `squad-core.js` | — | Takım Koşusu kuralları (DOM'suz): bölüm kurma, sabit adımlı işleyiş, sınama oyuncusu |
| `ai-math.js` | — | Asistanın hesapları: güvenli dört işlem (`get_calculation`), gün farkı, kilo ve uyku özeti. Su ve kalori ortalaması için tek kural `utils.js` içindeki `dayAverage`, varsayılan hedefler `DEFAULT_GOALS`. |
| `food-portions.js` | — | Kullanıcının kendi porsiyonları: `food_portions` { name, unit, grams }. Asistan "33'lük" düzeltmesinden ya da `set_portion` ile öğrenir. |
| `energy.js` | — | Son 42 günün öğün ve kilo kaydından gerçek günlük harcama (`estimateEnergy`); en az 5 tartı, 21 gün ve %70 öğün kaydı ister. Kalori hedefi penceresi ve `get_real_energy` kullanır. |
| `food-ref.js` | — | Sık yenen besinlerin ortalama 100 g değerleri ve porsiyonları (`FOODS`); asistanın `addCalorieLog` çağrısını ve fotoğraf tahminini kayıttan önce denetler (`checkFoodArgs`). Kaynağı kullanıcı, etiket ya da kayıt olan değere dokunmaz. Yeni besin bu tabloya eklenir. |
| `ai-router.js` | — | Asistan yönlendirmesi (DOM'suz): mesaja göre araç ve kural grupları (`GROUPS`), zor soru seçimi (`isHard`), modelsiz yapılan basit kayıtlar (`quickCall`). Yeni araç bir gruba yazılmalı; `tests/ai-cases.mjs` örnek cümlelerle denetler |
| `ai-stream.js` | — | Gemini'nin parça parça gelen yanıtını (SSE) okur, araç çağrılarının imzasını korur |
| `ai-habits.js` | — | Kayıtlardan alışkanlık bulur (öğün, ödeme yöntemi, antrenman günü); günde en çok bir kez sorulur, onaysız kaydedilmez |
| `quest-core.js` | — | Günlük Görevler kuralları (DOM'suz): görev seçimi, tamamlanma, altın, seri, takvim |
| `quests.js`, `screens/quests.js` | — | Ana sayfadaki "Bugün 3/5" satırı ve `view-quests`: görevler kayıtlardan tamamlanır, altın `runTransaction` ile bir kez ödenir |
| `focus-log.js` | — | Odak sayacının kaydı ve süre hesabı; süren sayaç `miz_focus_<uid>` (cihazda), uygulama kapalıyken dolarsa açılışta kaydedilir |
| `focus.js`, `screens/focus.js` | — | `view-focus`: ödev ya da kitap seçimi, sayaç, mola, derslere göre süre |
| `report-core.js` | — | Aylık karnenin hesabı (DOM'suz); süren ay geçen ayın aynı günleriyle karşılaştırılır |
| `report.js`, `screens/report.js` | — | `view-report`: Geçmiş ekranından açılır, iki ayın kayıtlarını okur |
| `squad-levels.js` | — | 120 ayarlanmış bölüm (tohum:düşman kuvveti:3 yıldız askeri). `scripts/squad-tune.mjs` üretir |
| `game-light.js` | — | 3B oyunların ortak ışığı ve malzemeleri: yansıma veren stüdyo ortamı (`studio`), ahşap/asfalt/ot dokuları, temas gölgesi, hava parçacıkları (`weather`), parçadan model (`Kit`) |
| `assets/games/` | — | Düz oyunların parçaları (satranç taşları, bilye, mayın, bayrak, çim, kart sırtı, ahşap, çuha). `scripts/games/bake.mjs` three.js ile çizer (`parts.js`); `tile`, `block`, `ball` renksizdir, `hard-light` ile her rengin üstüne biner. `game-fx.js` `loadArt` indirir, inince `#view-game.has-art` sınıfı gelir; inmezse eski düz çizim kalır. Resim değişince `?v=` artırılır |
| `assets/vendor/three-lite.js` | — | three.js r0.188'in yalnızca kullanılan parçaları (esbuild ile paketlendi, MIT). Yeni sınıf gerekirse `scripts/games/three-lite.mjs` ile yeniden paketlenir |
| `scripts/check-icons.mjs` | — | Kodda geçen simgelerin `#icon-font` listesinde olduğunu denetler |
| `assets/words-tr.json` | — | Kelime Tahmini listesi, npm `dictionary-tr` (MIT) sözlüğünden |
| `games-play.js` | — | Sudoku ve Mayın Tarlası tahtalarının çizimi ve dokunuşları (`mountSudoku`, `mountMines`); veri okumaz |
| `sudoku.js` / `mines.js` | — | Oyun motorları (DOM'suz): yalnızca mantıkla çözülen tahta üretimi, zorluk ölçme, ipucu |
| `reading.js` | — | Hızlı okuma programı (`view-reading`) ve egzersiz ekranı (`view-reading-session`): ölçümlü okuma, tempolu tekrar, göz gezdirme, kendi kitabın; kayıt, grafik, kaynaklar penceresi |
| `reading-plan.js` | — | Programın DOM'suz hesapları: sıradaki egzersiz, tempo (anlama %75 altındaysa artmaz), hız ve anlama özeti |
| `reading-data.js` | — | 12 öykü ve 12 bilgi metni (sorularıyla), dayanılan bilimsel çalışmalar. Metinler hafta sırasındadır; sıraları değişirse eski ölçümler başka metne denk gelir |
| `english.js` | — | İngilizce ekranları (`view-english`, alt sayfa `history.state.en` içinde: `level:a1`, `unit:a1-3`, `exam:yds`, `words`) ve ders ekranı (`view-english-play`): günlük plan, ders akışı, düzey testi, denemeler, kayıt |
| `english-core.js` | — | DOM'suz çekirdek: içerik okuyucular (`parseLevel`, `parseExam`; biçim dosyanın başında anlatılır), aralıklı tekrar (1, 3, 7, 16, 35, 90 gün), cevap denetimi, soru üretimi, çengel bulmaca kurucu, sözlük, düzey testi (`placementRound`, `placementVerdict`: düzey başına 12 soru, 7'si yazarak; geçmek için 10 doğru, sınırda ikinci tur) |
| `english-play.js` | — | Soru oynatıcısı: ders (`play`, yanlışlar sonda yeniden sorulur), test ve süreli sınav (`playExam`); soru türleri `KINDS` tablosundadır |
| `english-puzzle.js` / `english-write.js` / `english-speech.js` | — | Çengel bulmaca ekranı / yazma ve konuşma görevleri, Gemini değerlendirmesi, IELTS grafiği / cihazın sesiyle okuma (`speechSynthesis`) |
| `english/` | — | İçerik: `a1.js` … `c2.js` (düzey başına 12 ünite), `yds.js`, `toefl.js`, `ielts.js`, `sozluk.js` (okuma sözlüğü). Kelimenin kendisi tekrar kaydının anahtarıdır; ünite sırası ya da kelime yazımı değişirse eski kayıt eşleşmez |
| `sharedState.js` | 40 | Paylaşımlı profil önbelleği (`fetchSharedProfile`/`updateSharedProfile`) ve modüller arası state |
| `sw.js` | 234 | PWA Service Worker (`mizirap-static-v129`, `mizirap-lazy-v1`, `mizirap-vendor-v1`) |
| `listenerManager.js` | 58 | `activeListeners` ve `firestoreListeners` (Map) merkezi dinleyici yönetimi |
| `firebase-config.js` | 17 | Firebase başlatma ve çoklu sekme kalıcı önbellek |
| `tailwind.config.js` / `input.css` / `tailwind-build.css` | — | Statik Tailwind v3 derlemesi (`build-css.bat` / `tailwind3-cli.exe` v3.4.1) |
| `assets/foods-tr.json` | — | 163 hazır ürün (100 gr/ml değerleri; `status` kaynakla karşılaştırıldı mı, `state` çiğ/toz); Öğün Ekle aramasında gösterilir, Firestore'a kopyalanmaz |
| `manifest.json`, `icon-192.png`, `icon-512.png` | — | PWA manifesti ve uygulama ikonları |
| `AGENTS.md` | — | Proje çalışma kuralları, derleme, önbellek sürümleme ve veri güvenliği yönergeleri |

---

## 4. Teknoloji Yığını, Harici Kütüphaneler ve Güvenlik
- **Frontend:** HTML5, Vanilla JS (ES6 Modülleri), Tailwind CSS v3 (offline CLI `tailwind3-cli.exe` v3.4.1), özel CSS (`style.css`).
- **Backend (BaaS):** Firebase v10.14.1 (`firebase-app.js`, `firebase-auth.js`, `firebase-firestore.js` — `gstatic.com`).
- **Sürüm Sabitli & SHA-384 SRI Doğrulamalı CDN Kütüphaneleri (`index.html` `window.__loadScript`):**
  - **SortableJS (`1.15.6`):** `dashboard.js`, `tools.js` ve `app.js` (`view-workout`) için talep üzerine yüklenir.
  - **Chart.js (`4.6.3`):** Yalnızca `exerciseDetail.js` içinde egzersiz ilerleme grafiği için talep üzerine yüklenir.
  - **Panzoom (`4.6.2`):** Yalnızca `exercises.js` içindeki hareket penceresinde `assets/exercises/muscle-map.js` ile birlikte talep üzerine yüklenir.
- **Fontlar:** Google Fonts — `Plus Jakarta Sans`, `Material Symbols Rounded` (yalnızca `index.html` `#icon-font` bağlantısının `icon_names` listesindeki simgeler; kayıttan gelen adlar `utils.js` `safeIcon` ile süzülür) + FOUT önleme (`icons-ready` sınıfı).
- **Güvenlik Sertleştirmeleri:**
  - Gemini API anahtarı URL sorgu parametresi yerine `x-goog-api-key` HTTP başlığında gönderilir.
  - Riskli `innerHTML` ve nitelik değerlerinde `escapeHtml` uygulanır.
  - `firestore.rules`: Kullanıcı verileri yalnızca doğrulanmış e-posta veya anonim oturum sahibine açıktır (`isVerifiedUser()`); `app_config` istemciye tamamen kapalıdır.
  - `index.html` (GitHub Pages yayını için `<meta http-equiv="Content-Security-Policy">` ve `<meta name="referrer" content="strict-origin-when-cross-origin">`) ve `firebase.json`: CSP (`connect-src` içinde Firebase, Gemini, `mizirap.sboratektas.workers.dev`, `api.marketfiyati.org.tr`, `harita.marketfiyati.org.tr`, `raw.githubusercontent.com`, `world.openfoodfacts.org`, `cdn.jsdelivr.net`, `gstatic.com` ve Google Fonts izinleri; `worker-src`, `media-src`, `frame-src` ve `object-src 'none'` dahil), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` ve `Permissions-Policy` başlıkları tanımlıdır.
  - Profil ayarlarında JSON yedekleme/geri yükleme (`BACKUP_COLLECTIONS`: finans, kalori, su, antrenman, ilaç, kitap, film vb. tüm koleksiyonlar; cihazda duran özel ve favori hareketler `exercises` alanında, bu alanı olmayan eski yedekler de yüklenir; `...At` alanları geri yüklemede Timestamp'e çevrilir, API anahtarları dışa aktarılmaz) ve yeniden doğrulamalı hesap/veri silme akışı bulunur.

---

## 5. Firestore Veri Şeması (`users/{uid}/...`)
- `summary/daily-{YYYY-MM-DD}`: Günlük özet (`waterAmount`, `waterGoal`, `caloriesConsumed`, `caloriesGoal`, `activeSplitName`, `monthlyBalance`, `activeBookRead`, `activeBookTotal`, `activeMovieTitle`, `activeMovieSeason`, `activeMovieEpisode`, `activeMovieType`).
- `summary/exerciseProgressIndex`: Egzersiz ilerleme dizini.
- `profile/data`: Kullanıcı fiziksel profili, hedefler, `widgetOrder`, `bottomWidgetOrder`, `toolsOrder`. Sayfa kapanırken tamamlanamayan profil değişiklikleri cihazda geçici olarak `localStorage` `miz_profile_pending_<uid>` (`{ updates, at }`) anahtarında tutulur ve bir sonraki açılışta yalnızca sunucu belgesinden daha yeniyse yazılır.
- `settings/aiAssistant`: `geminiApiKey` (istemci tarafı kullanım, serverless kısıtı).
- `settings/calories`, `settings/water`: Günlük kalori/makro ve su hedefleri.
- `settings/onboarding`: Başlangıç rehberi durumu ve ekran üstü rehber tur kayıtları (`tourSeen`, `tourCompletedAt`, `tourSkippedAt`, `updatedAt`).
- `calorieLogs`: `name`, `kcal`, `protein`, `karb`, `yag`, `amount`, `dateStr`, `createdAt`, `type` (`'Food'`).
- `foodLibrary`: Kullanıcının özel besin kütüphanesi.
- `waterLogs`: `amount`, `type`, `icon`, `createdAt`.
- `meds_items`: İlaç, takviye ve vitamin tanımları (kategori, doz, saat/sıklık, stok vb.).
- `meds_logs`: Günlük alınan/atlanan/ertelenen doz kayıtları (gece yarısını geçen ertelemeler için tam zaman damgası `snoozedAtMs`, eski kayıtlar için `snoozedUntil` geri uyumludur).
- `meds_symptoms`: Belirti/yan etki notları.
- `challenges`: Hedef modülleri (`pushup`, `situp`, `pullup` belge kimlikleri; başlangıç maksimumu, aktif gün, tamamlanan gün geçmişi).
- `finance_transactions`: `title`, `amount`, `type` (`'income'|'expense'`), `categoryId`, `paymentMethodId`, `dateStr`, `createdAt`, isteğe bağlı `subscriptionId`, `subscriptionMonth`.
- `finance_categories`, `finance_payment_methods`: Kullanıcı finans tanımları.
- `finance_budgets`: Aylık bütçe sınırları. Belge kimliği harcama türünün kimliği ya da `total`; alanlar `limit`, `updatedAt`.
- `settings/mealPlan`: `days: [{ dateStr, meals: [{ meal, name, kcal, protein, karb, yag, grams, logged }] }]`; geçmiş günler 7 gün sonra düşer.
- `finance_subscriptions`: Aylık sabit giderler (`title`, `amount`, `categoryId`, `paymentMethodId`, `dayOfMonth` [1-31], `startDateStr`, `active`, `lastGeneratedMonth`, `createdAt`). Deterministik işlem üretimi: `sub_{subId}_{YYYY-MM}` (en fazla 24 ay geriye, yerel tarih motoru `utils.js`).
- `stretch_routines`: Kullanıcının esneme seansları (`name`, `items: [{ id, amount, sets }]`, `createdAt`, `updatedAt`). `amount` tutulan harekette saniye, tekrarlıda tekrar sayısıdır; `id` `stretch-data.js` hareketidir.
- `stretch_sessions`: Yapılan seanslar (`kind`: routine/preset/program/move/manual, `refId`, `name`, `phase` 0-2, `painBefore`, `painAfter`, `dateStr`, `durationSeconds`, `stepsDone`, `stepsTotal`, `createdAt`). Fizyoterapi aşaması buradan türetilir, ayrıca saklanmaz.
- `reminders`: Hatırlatıcılar (`title`, `kind`, `times[]`, `days[]` 0=Pazar ve boşsa her gün, `dateStr` bir kezlikse, `active`, `done: { dateStr, time }`, `snooze`, `routineId`). Üçü de yedeğe ve hesap silmeye dahildir.
- `games/progress`: Oyun sonuçları (tek belge): `best.{oyun-zorluk}` (türü `games-list.js` `record` belirler: saniye, puan, deneme ya da bölüm), `wins.{oyun}`, `coins` (kazanılan eksi harcanan altın; kumbara = `max(0, 30 + coins)`, başlangıçtaki 30 ayrıca yazılmaz, artış/azalış `increment` ile), `updatedAt`. Yedeğe ve hesap silmeye dahildir. Yarım kalan oyunlar yalnızca cihazda: `localStorage` `miz_games_{uid}` (Renk Sıralama'da `initial`, 2048'de geri alma sayısı `undos`, ipuçlu oyunlarda ücreti ödenmiş son ipucu `paidHint` ve bitiş animasyonu sırasında sayfa yenilenirse sonucun ve altının bir kez yazılmasını sağlayan `pendingEnd` alanı bulunur).
- `reading/progress`: Hızlı okuma (tek belge): `sessions.{w01-1 … w12-4 | k-zaman}` = `{ dateStr, wpm, correct, total, guess, felt, seconds, pages, minutes }` (egzersize göre), `wordsPerPage`, `updatedAt`. Yedeğe ve hesap silmeye dahildir.
- `english/progress`: İngilizce ilerlemesi: `level`, `goal` (dakika), `steps.{a1-1 … c2-12 | a1-final | yds-1}.{w1,w2,gr,pz,sp,rd,ls,wr,ts}` = en iyi yüzde (`ts` ≥ 80 ünite geçildi), `days.{YYYY-MM-DD}` = dakika, `exams.{anahtar}` = `{ best, last, count, dateStr, log[], right?, total?, seconds? }`, `updatedAt`.
- `english/words`: Kelime tekrarı: `units.{ünite}` = `kelime:kutu:gün;…` metni (kutu 1–6, gün 1970'ten beri gün sayısı; metin 1500 baytı geçmez). `english/write-{ünite ya da sınav görevi}`: `{ text, feedback, updatedAt }`. `english/draft`: süren denemenin cevapları, bitince silinir. Hepsi yedeğe ve hesap silmeye dahildir.
- `body_logs/{YYYY-MM-DD}`: `{ dateStr, weight, waist, neck, hip, sleepFrom, sleepTo, sleepMin, sleepQ }`. Ölçü ve uyku aynı belgede, hep `merge` ile yazılır. Uykunun günü uyanılan gündür. Profil ve asistan ölçüyü değiştirince bugünün belgesi de yazılır.
- `tasks/{id}`: Ödev `{ title, course, dueDate, dueTime, steps: [{ t, done }], note, remind, done, doneAt }`. Hatırlatmaları `reminders/task_{id}_7` ve `reminders/task_{id}_1`.
- `reading_days/{YYYY-MM}`: `{ days: { GG: sayfa } }` (increment); `reading_days/goal`: `{ books }`. Kitapta `finishedAt` (YYYY-MM-DD) bitince yazılır, yeniden açılınca `null` olur.
- `settings/backup`: `{ lastDate }`.
- `finance_subscriptions.installments`: Taksit sayısı (yoksa sürekli). Üretim başlangıçtan itibaren o kadar ay sonra durur (`installmentEnd`, utils.js).
- `finance_goals/{id}`: `{ name, target, saved, dateStr }`. İşlemlere ve bakiyeye karışmaz.
- `quests/{YYYY-MM}`: `{ days: { GG: { ids[], done[], coins } } }`, `quests/settings`: `{ off[], pages, focus }`. Biten görev geri alınmaz; altın `games/progress.coins` alanına aynı işlemde eklenir. İlaç görevi yalnızca gösterilir, altın vermez.
- `games/pals` (1 Ocak 2027): Dostlar `{ food, love, quests, active, list: { <tür>: { name, points, fed, loved, born } }, updatedAt }`. Mama ve sevgi, görev altınıyla aynı işlemde eklenir.
- `focus_sessions/{f_başlangıçMs}`: `{ dateStr, minutes, type (task/book/free), targetId, label, course, createdAt }`. Üçü de yedeğe ve hesap silmeye dahildir.
- `stash/{id}`: Sakladıkların `{ title, text, secret, createdAt, updatedAt }` (1 Ocak 2027). Gizliler ayrıca şifrelenmez, yalnızca ekranda kapalı durur ve Gemini'ye gitmez. Yedeğe ve hesap silmeye dahildir.
- `tasks.workedAt`: Ödevde son adımın bitirildiği gün (Günlük Görevler için).
- `games/progress.levelWins.{oyun-zorluk}`: Bölümsüz oyunlarda o zorluktaki kazanma sayısı (zorluk kilidi için).
- `games/progress.petshop` (31 Aralık 2026, kullanıcı onayıyla eklendi): Pati Dükkânı `{ day, cash, up: { kuvet, minder, ayakkabi, mama, tarak, raf, canta, yatak, makas (0–3) }, rooms: { kuafor, magaza, veteriner, pansiyon, yuva, bahce (0/1) }, stay: [{ breed, mood, who, tone, nights, slept, miss, pay }] (pansiyonda kalanlar, en çok 3), pups: [{ breed, mood, name, tone, trust (0–3) }] (yuva arayanlar, en çok 3), album: [{ breed, mood, name, tone, who, day, best }] (yuva bulan son 24 hayvan), homes: toplam yuva bulan, own: ['duvar.cizgi', …] (alınan süsler), look: { duvar, zemin, kose, isik, onluk } (takılı süsler), book: { cins: bakım sayısı; koyun, midilli, tavuk dahil } }`. Gün bitince ve geliştirme alınınca yazılır; eksik alanları `petshop-core.js` `shopOf` tamamlar. Dükkân, kayıt okunmadan açılmaz (`games.js` `waitSaves`).
- `games/progress.squad`: Takım Koşusu gelişimi `{ men, power, guard, luck (0–10), w: { bow, axe, blade, fire, ice, storm } (1–15), use, loot }`. Fiyatlar ve okuma `squad-gear.js`, etkiler `squad-core.js`. `loot` (ganimet) yoksa geçilen bölümlere göre başlangıç verilir. `best['squad-sonsuz']`: Sonsuz Koşu'da geçilen dalga.
- `foodLibrary.barcode`, `foodLibrary.unit`: Barkodla eklenen besinde; aynı barkod yeniden okununca servise sorulmaz.
- `ai_notes`: Asistanın hatırladıkları (`text`, `createdAt`; en çok 40). Bağlama `HATIRLANANLAR` olarak eklenir, Profil > AI Asistan ekranında listelenir ve silinir; yedeğe ve hesap silmeye dahildir.
- `shoppingList`: `title`/`name`, `done`, `createdAt`.
- `books`, `book_logs`: Kitap arşivi ve okuma geçmişi.
- `movies`: Film/dizi arşivi (`type`, `status`, `season`, `episode` vb.).
- `splits`, `workout_logs`, `exerciseProgress`: Antrenman programları, seans kayıtları ve hareket bazlı ilerleme. `workout_logs.exercises.{id}.completedCount` tamamlanan set sayısıdır; yarım kalan seans bununla devam eder.

---

## 6. AI Asistan (Gemini) ve Fotoğraftan Kalori Detayı
- **Modeller:** Sohbet `gemini-3.5-flash-lite` (yedek `gemini-3.6-flash`). Fotoğraf ve tabloda olmayan yemekte önce `gemini-3.6-flash` denenir, 429 gelirse bir saat hızlı modelde kalınır.
- **Dayanıklılık Sabitleri:**
  - İstek başına zaman aşımı: `_REQUEST_TIMEOUT_MS = 30_000` (30 sn).
  - Maksimum tekrar deneme: `_MAX_RETRIES = 3`, üstel bekleme `_RETRY_DELAYS = [1000, 2000, 4000]` ms (+ rastgele jitter).
  - Toplam süre sınırı (tüm denemeler + yedek model dahil): `_TOTAL_DEADLINE_MS = 60_000` (60 sn).
  - Çok parçalı Gemini yanıt birleştirme, `maxOutputTokens` ve kesik yanıt fallback desteği.
- **İstek akışı (29 Aralık 2026):** Araçların ve kuralların tamamı değil, `pickGroups` ile seçilen bölümü gider; eksik kalanı model `get_more_tools` ile ister. Yanıt `streamGenerateContent` ile yazıldıkça gösterilir. Zor sorular önce `gemini-3.6-flash` ile denenir, 429 gelirse bir saat hızlı modelde kalınır. 16 mesajdan eskiler özetlenip (`miz_ai_chat_<uid>_sum`, cihazda) sistem metnine eklenir. Bağlamdaki `BUGÜN:` bölümü ödev, doz, görev ve uykuyu taşır; panel açılırken önceden okunur.
- **Sohbet Özellikleri (`ai-chat.js`):**
  - `buildAiContext()` içinde Firestore okumaları `Promise.all` ile paralelleştirilmiştir; kullanıcı profili ve günlük hedefler bağlama dahildir.
  - Hızlı öneri çipleri, yemek fotoğrafı (Vision), sesli komut, Markdown biçimlendirme, boş durum rehberi ve kalıcı sohbet geçmişi (bağlam son 16 mesajdır, çok adımlı iş ortasından kesilmez; eski fotoğraflar yeniden gönderilmez; bir soruda en çok 12 araç turu).
  - Onay kartında `EDIT_FIELDS` (`ai-chat.js`) alanları düzeltilebilir; gram değişince kalori ve makrolar oranlanır. "Geri al" bildirimi sohbet açıkken `#ai-undo-slot` içinde durur.
  - **Güvenli Araç Çalıştırma:** Salt-okunur araçlar ve `instant` işaretli küçük kayıtlar (su, öğün, alışveriş; "Geri al" ile) ile ekran/tema değişikliği onaysız çalışır. Finans, silme, program ve fotoğraftan çıkan kayıtlar onay kartı gösterir.
- **Fotoğraftan Kalori Tahmini (`photoCaloriesCore.js` + `calories.js`):**
  - Yemek fotoğrafını (maks. ~2 MB base64) yapılandırılmış JSON şeması ile analiz eder, görsel içi prompt injection talimatlarını yok sayar ve kullanıcıya düzenlenebilir onay kartı sunar.
- **Gerçek Araç Listesi (150 araç):**
  - **1 Ocak 2027'de eklenenler:** `search_records` (bütün kayıtlarda arar), `undo_last` (son iki dakikadaki son silme ya da hızlı kayıt), `delete_savings_goal`, `delete_workout`, `delete_exercise_progress`, `reset_challenge`, `delete_body_record`, `set_book_goal`, `get_book_marks`, `set_daily_quests`, `control_focus`, `delete_focus_session`, `open_profile_section`. Şifre değiştirme, yedekten geri yükleme ve hesap silme bilerek araç değildir; asistan yalnızca sayfasını açar.
  - **`ai-tools.js` (107):** `set_portion`, `get_portions`, `delete_portion`, `get_real_energy`, `update_calorie_log`, `get_suspect_meals`, `get_calculation`, `get_more_tools`, `get_daily_quests`, `start_focus`, `get_focus_stats`, `get_monthly_report`, `get_price_drops`, `set_market_place`, `start_workout` (canlı antrenmanı açar), `log_workout` (yapılmış antrenmanı ilerlemesiyle kaydeder), `rename_program`, `add_library_exercise`, `save_food`, `delete_food`, `update_subscription`, `delete_med_symptom`, `get_health_summary` (Araçlar ekranının hesapları), `get_a101_bargains`, `add_reminder`, `update_reminder`, `list_reminders`, `delete_reminder`, `list_stretch_moves`, `create_stretch_routine`, `update_stretch_routine`, `delete_stretch_routine`, `start_stretch_session` (oynatıcıyı açar), `log_stretch_session`, `get_stretch_history`, `get_physio_program`, `addWaterLog`, `addCalorieLog` (geçmiş tarihli de olur), `get_day_details`, `get_usual_meals`, `copy_meals`, `get_meal_plan`, `save_meal_plan`, `get_connections`, `get_budgets`, `set_budget`, `delete_budget`, `get_nutrition_trend`, `search_foods`, `delete_calorie_log`, `delete_water_log`, `addShoppingItems`, `list_shopping_items`, `check_shopping_items`, `remove_shopping_items`, `update_finance_transaction`, `list_books`, `update_book`, `delete_book`, `list_media`, `delete_media`, `get_workout_history`, `list_exercises`, `create_full_program`, `activate_program`, `delete_program`, `update_med_item`, `list_med_symptoms`, `remember_note`, `forget_note`, `get_market_deals`, `get_market_prices`, `get_reading_progress`, `start_reading_exercise`, `get_english_progress`, `start_english_lesson`, `set_english_plan`, `search_english_words`, `add_english_words`, `get_game_records`, `start_game`, `open_screen`, `set_theme`
  - Ders, egzersiz ve oyun açan araçlar ilgili ekranı açar, sonra modülün `startFromAssistant` işlevini çağırır. Konuşma pratiği araç değildir, `systemInstruction` içindeki İNGİLİZCE KURALI ile yürür.
  - **Hedefler, Profil & Özet (6):** `get_calorie_goal`, `update_calorie_goal`, `get_water_goal`, `update_water_goal`, `update_profile_data`, `get_weekly_overview`
  - **Finans (15):** `addFinanceTransaction`, `get_finance_summary`, `get_finance_transactions`, `delete_finance_transaction`, `list_finance_categories`, `add_finance_category`, `delete_finance_category`, `list_payment_methods`, `add_payment_method`, `delete_payment_method`, `list_subscriptions`, `add_subscription`, `toggle_subscription`, `delete_subscription`, `set_finance_currency`
  - **Kitap & Medya (4):** `add_book`, `update_book_progress`, `add_media`, `update_media_status`
  - **Antrenman (8):** `create_new_program`, `add_day_to_program`, `add_exercise_to_day`, `delete_day`, `list_programs`, `get_user_workout_context`, `remove_exercise_from_day`, `update_exercise_sets`
  - **Meydan Okumalar (3):** `get_challenge_status`, `start_challenge`, `log_challenge_day`
  - **İlaç & Takviye (7):** `get_meds_plan`, `list_meds_items`, `add_med_item`, `delete_med_item`, `log_med_dose`, `restock_med_item`, `add_med_symptom`

---

## 7. `importmap` ve Sürümleme Kuralı
`index.html` içindeki `<script type="importmap">`, tüm yerel ES modüllerini (`./app.js` dahil 186 modül) `?v=YYYYMMDD-N` sürüm parametresine eşler.
- **Kural:** Yeni bir `.js` dosyası veya yerel `import` eklendiğinde, mutlaka `index.html` içindeki `importmap`'e `./dosya.js` anahtarı eklenmelidir (eksik anahtar aynı modülün hem sürümlü hem sürümsüz çift yüklenmesine yol açabilir).
- **Kitap Okuyucu ve Birleşen Bölümler (28 Aralık 2026):** Ana sayfada `library` (Kitap + Film/Dizi) ve `learn` (İngilizce + Hızlı Okuma) kutuları vardır; eski `books/movies/english/reading` sıraları `dashboard.js` içinde bunlara çevrilir. İki kardeş ekran `.view-tabs` / `data-sibling` ile geçişir, geçmişe kayıt eklenmez. PDF/EPUB dosyası sunucuya gönderilmez, yalnızca o cihazın IndexedDB'sinde durur. Kitap belgesindeki ek alanlar: `file {name,kind,size}`, `pos {sec,at}`, `marks [{id,sec,start,end,text,note,at}]` (`start/end` = bölümdeki boşluk dışı karakter sırası). Günlük özette `activeBookTitle`. Programda olmayan kelimeler `english/mine` belgesinde, tekrar kaydı `english/words` içinde `my` ünitesindedir. Kitaplar ile Film ve Dizi ekranları ortak `.lib-*` düzenini kullanır; ekleme yalnızca başlıktaki "Ekle" düğmesindendir, dosya karttan ya da düzenleme penceresinden silinir (`file` alanı da silinir, `pos` ve `marks` kalır). Yanlış kitaba bağlanan dosya `splitFile` ile kendi kitabı olur; `file.own` dosyanın bilerek bu kitap için seçildiğini gösterir. Yazar zorunlu değildir. Silinen kitabın dosyası, "Geri al" çalışsın diye sonraki açılışta temizlenir. `assets/vendor/` (pdf.js, unzip) ilk kullanımda iner.
- **Tını (1 Ocak 2027):** Asistanın adı ve maskotu. Ana sayfanın üstünde, giriş ekranında ve sohbettedir; alt menüde değildir, sohbet ana sayfadaki soru çubuğundan açılır. Sohbet tam ekrandır: Tını'nın yanıtı balonsuz yazılır, düşünme adımları cevapla birlikte "N adım" satırına katlanır, onay "Kaydedeyim mi?" kartıyla alınır, yazı Tını'nın yerine ulaşınca Tını gizlenir (`no-room`), sesli modda zemin koyulaşır. Renkler etkin paletten gelir (`--sky`), Tını'nın kendi rengi sabittir. Yeni bir yerde gösterirken `tini.js` `mount` kullan, ikinci çizici açma.
- **Dostlar (1 Ocak 2027):** Tını'nın yanındaki altı kurgu hayvan, her biri bir çalgıdan esinlenir. Mama ve sevgi yalnızca biten günlük görevlerden gelir (görev başına 1 + 1, hepsi bitince 2 mama daha); beslemek 10, sevmek 5 puan büyütür. Dost ölmez, küçülmez; ihmal edilince yalnızca acıkır. Seçili dost ana sayfada Tını'nın solunda durur. `friends.js` görünüşü değişirse `assets/pals/*.webp` resimleri yeniden çekilmelidir.
- **Ana Sayfa Düzeni (29 Aralık 2026):** Başlıkta yazı yoktur: solda profil, sağda geçmiş, hatırlatıcılar ve araçlar. Su, kalori, ilaç ve oyunlar aynı halkalı kutudur (`paintRingBox`, `dashboard.js`); ilaç halkası bugünkü dozlar, oyun halkası en az bir kez kazanılan oyunlardır (yazı: kumbaradaki altın, `miz_games_dash_<uid>`). `tools` içeren eski `widgetOrder` kayıtları açılışta yeni düzene çevrilir.
- **Takım Koşusu (29 Aralık 2026, yenilendi):** 4 dünya × 30 bölüm, her 5. bölümde dev; 6 silah, 8 düşman, koşu içinde kart seçimi, kalıcı gelişim için Cephanelik. Rekor öteki bölümlü oyunlarla aynıdır (`games/progress.best["squad-<zorluk>"]`). Ganimet yalnızca bu oyunda geçer ve kaybedilen koşuda da kalır; altın ortak kumbaradır. `squad-core.js` içindeki hız, hasar ya da bölüm kurma kuralı değişirse `scripts/squad-tune.mjs` yeniden çalıştırılıp `squad-levels.js` yenilenmelidir (bölümler `expectedGear` donanımına göre ayarlanır). Üç boyutlu çizici bölümler arasında paylaşılır (telefon bağlam sınırı).
- **Oyun Sesi ve Titreşim (29 Aralık 2026):** Oyunlar `navigator.vibrate` çağırmaz, `game-sound.js` içindeki `fx()` kullanılır; yeni ses `SOUNDS` tablosuna eklenir. Kazanma, kaybetme, altın, ipucu ve ortak düğme sesleri `games.js` içindedir. iPhone web uygulamasında titreşim yoktur (iOS 26.5 gizli anahtar yolunu da kapattı).
- **Görünüm Ölçüleri (29 Aralık 2026):** Bölüm başlığı `text-h2` (20px), büyük kart 28px, liste satırı ve küçük kutu 22px, en küçük yazı 11px, dokunma alanı 44px. Ana eylem `mzr-btn mzr-primary`. Uzun satır başlığı kesilmez, `mzr-two` ile iki satıra iner. Metinde ayırıcı `·`, "&" yerine "ve". Finans listelerinde gelir yeşil, gider nötr.
- **Önbellek Kırma:** `sw.js` sürümlü (`?v=...`) JS/CSS dosyalarını cache-first tuttuğu için, değişen her dosya için `index.html`'deki `?v=` değeri (`importmap`, `modulepreload`, `<script type="module">`, `tailwind-build.css?v=...`, `style.css?v=...`) ve `sw.js` içindeki `CACHE_NAME` tutarlı biçimde artırılmalıdır.

---

## 8. Yayın (Hosting) Durumu
- **Aktif Canlı Yayın:** **GitHub Pages** (`https://mizirap.github.io/mizirap/`) — `main` dalına yapılan push doğrudan yayına yansır.
- Depoda ayrıca yedek/referans olarak Firebase Hosting yapılandırması (`firebase.json`, `.firebaserc` -> proje `mylife-bfacc`) bulunmaktadır. `.github/workflows/` iş akışları bilinçli olarak kaldırılmıştır.

---

## 9. Stil Sistemi ve UI Notları
- **Mobil Odaklılık:** Masaüstü sürümü yoktur; arayüz mobil çerçeve (`max-w-[420px]`) içinde çalışır. Uygulama içi "Geri" düğmesi yerine History API + cihaz geri hareketi kullanılır.
- **Tasarım Dili (neuphorism):** Kabartmalı yumuşak yüzeyler. Kurallar ve bitirme listesi [.claude/skills/neuphorism/SKILL.md](./.claude/skills/neuphorism/SKILL.md) dosyasındadır; arayüz değişikliğinden önce oku. Sayfa, kart ve düğme aynı renktedir; yüksekliği `--raised`, `--raised-sm`, `--inset`, `--inset-sm`, `--float` gölgeleri anlatır, ışık hep sol üstten gelir (`--hi` / `--lo`). Ana eylem düğmesi `mzr-primary`, düz kart `mzr-card`.
- **Renk Paleti (tek kaynak):** Bütün renkler `style.css` 1. bölümdeki değişkenlerden gelir; HTML/JS'e sabit renk yazılmaz. Koyu temada değişkenler kendiliğinden değişir.
  - Yazı `text-ink`, `text-ink-2`, `text-ink-3`; zemin `bg-page`, `bg-card`, `bg-fill`, `bg-track`; çizgi `border-sep`.
  - Anlamlı renkler: mavi = ana eylem/seçim, yeşil = olumlu/gelir, kırmızı = silme/gider, amber = uyarı/favori, mor = asistan ve ikincil vurgu. Yazı `text-<renk>`, dolu zemin `bg-<renk>`, açık ton `bg-<renk>-soft`. Simge yuvası: `mzr-icon text-<renk>`.
  - `--neon-purple/blue/green` yalnızca süs içindir (ana ekran çerçevesi, ilerleme halkaları, asistan düğmesi). Grafik renkleri `--c1`..`--c8`.
  - Aynı palet `tailwind.config.js` içinde de tanımlıdır; Tailwind yeniden derlenirse sınıflar değişmez.
- **Temalar:** Buz (varsayılan), Kum, Adaçayı, Gül, Lavanta, Grafit. Tema yalnızca renk değiştirir: `<html data-palette="...">` + `style.css` "TEMALAR" bölümü (açık ve koyu satırı). Koyu mod her temada ayrıca açılır (`html.dark-theme`). Seçim cihazda saklanır: `localStorage` `mizirap-palette` (tema) ve `mizirap-theme` (`dark`/`light`). Arayüz: Profil > Görünüm ve Rehber, `window.setPalette(ad)` / `window.toggleDarkTheme()`. `--blue` / `text-blue` seçili temanın vurgu rengidir, her zaman mavi değildir.
- **Neon Çerçeve:** Ana ekran kutuları `neon-box` sınıfını kullanır; yalnızca antrenman kutusununki döner (9 saniyede bir tur), ötekiler sabit ve soluktur (göz yormasın diye). "Hareketi azalt" ayarında o da durur.
- **Pencereler (tek kabuk):** Pencereler ait oldukları ekranın `screens/` dosyasındadır (ortak olanlar `index.html` sonundaki "PENCERELER" bloğunda) ve aynı yapıyı kullanır: `.mzr-modal.hidden > .mzr-scrim + .mzr-sheet > .mzr-grab, .mzr-head, .mzr-body, .mzr-foot`. Açma/kapama yalnızca `sheet.js` `openSheet(id)` / `closeSheet(id)` ile yapılır. Kapatma her pencerede aynıdır: `[data-sheet-close]` ✕ düğmesi, karartma, Escape veya aşağı sürükleme; dördü de karartma tıklamasına gider, pencereye özel temizlik oraya yazılır. Tarayıcının `confirm`/`prompt` pencereleri yerine `await showConfirm()` / `await showPrompt()` kullan; `alert()` aynı görünüme yönlendirilir. İç öğeler: `.mzr-field`, `.mzr-inline-add` (tek satır ekleme + yuvarlak düğme), `.mzr-group > .mzr-row`, `.mzr-seg`, `.mzr-chip`, `.mzr-step`, `.mzr-btn` (`mzr-primary`, `mzr-secondary`, `mzr-danger`); seçili durum `is-on`.
- **Erişilebilirlik, Dokunma Alanları ve Hata Durumları:** Alt gezinme çubuğu `<nav>` içinde `<button>` sekmelerle, Ana Ekran ve Araçlar kartları ise `role="button" tabindex="0"` + Enter/Boşluk klavye desteğiyle çalışır (SortableJS sürükleme korunur). Küçük düğmelerde görünüm büyütülmeden `.mzr-hit-sm` ve `::after` genişletmeleriyle en az 44×44 px dokunma alanı sağlanır. Alışveriş, Finans, Spor, Hatırlatıcılar ve Geçmiş ekranlarında veri yükleme hatası oluşursa kısa hata mesajı ile "Yeniden dene" düğmesi gösterilir. Kitap Takibi ekranında aktif kitap başlığına dokunmak o kitabın düzenleme penceresini açar. Finans Detay, Esneme, Kalori, İngilizce ve Spor aramalarında 130 ms bekleme (debounce) uygulanır; Finans Detay araması yalnızca işlem listesini yeniler.
- **Günlük Hedef Pencereleri:** Su (`#water-goal-modal`) ve Kalori (`#calories-goal-modal`) ortak kabuğu kullanır. Yeni pencere için bu ikisinden biri kopyalanabilir.
- **Kalori Ekranı:** "Hızlı Ekle" kaldırılmış; "Öğün Ekle" ve "Fotoğraftan Ekle" 2 sütunlu olarak konumlandırılmıştır.
- **Araçlar (`tools.js`):** 14 hesaplayıcı girdi değişiminde ve açılışta anlık hesaplar ("Hesapla" düğmesi kaldırılmıştır); `#tool-modal` ortak pencere kabuğunda açılır.
- **Finans:** Altın/Gümüş ekranı kaldırılmıştır; birikim hedefi 29 Aralık 2026'da Finans Detayı içinde kart olarak geri geldi; Finans Ayarları para birimi, varsayılanlar ve tek satır ekleme ile yenilenmiştir. Aylık Analiz (`#view-finance-detail`): net durum, dokunarak okunan harcama akışı ve geçen ay karşılaştırması, özet kutuları, harcama halkası, ödeme yöntemleri, en yüksek harcamalar, sabit giderler ve günlere ayrılmış işlem listesi (arama/filtre burada); ana finans ekranında son 5 işlem ve yaklaşan sabit giderler gösterilir. Sabit giderler 1–31 gün seçici, doğrudan işlem ekle popupından düzenleme ve 2 seçenekli silme sunar.
- **İlaç & Takviye (`meds.js`):** Hatırlatma açıksa ya da ana ekran kutusunda bugünün bilgisi yoksa modül girişten 3 sn sonra arka planda yüklenir (`startMedsInBackground`, app.js). Plan / Ürünler / Raporlar sekmeleri, 3 günlük yatay şerit, yuvarlak uyum barı, bottom-sheet ürün ekleme ve ana sayfada sürükle-bırak widget. Doz satırları ve kayıt kuralı `buildDoses` / `writeDose` ile asistanla ortaktır; ihtiyaç halinde kullanılan ilaç günde birden çok kez işaretlenebilir.
- **Onboarding & Rehber Tur:** Yeni kullanıcılar için başlangıç rehberi (`dashboard.js`), Gemini anahtar yardımı, AI boş durum, alışveriş boş ipucu ve ekran üstü spotlight tur (`tour.js` / `tourCore.js`).
- **Profil Ekranı (`profile.js`):** Ana ekranda kompakt profil başlığı, Günlük Seriler, 6 kategorilik liste (*Kişisel Bilgiler*, *Vücut Ölçüleri ve Hedefler* [Sağlık Özeti dahil], *AI Asistan (Gemini)*, *Görünüm ve Rehber*, *Veri Yedekleme*, *Güvenlik*) ve altta ayrı *Hesap ve Gizlilik* / *Çıkış Yap* bölümü bulunur. Alt ekranlar `window.openProfileSection(sectionId, opts)` ile açılır; `personal` ve `body` ekranlarında canlı durum göstergeli otomatik kaydetme + geri dönüşte bekleyen kaydı tamamlama, `ai` ve `security` ekranlarında ise "Çık" / "Düzenlemeye dön" kaydedilmemiş değişiklik uyarısı çalışır.

---

## 10. Denenip Terk Edilen Yaklaşımlar (Yapılmayacaklar)
- **Tailwind CDN:** Performans ve çevrimdışı çalışma nedeniyle terk edildi; lokal `tailwind3-cli.exe` (`build-css.bat`) kullanılır.
- **Sınırsız AI Geçmişi:** Bağlam şişmesi nedeniyle terk edildi; `slice(-10)` uygulanır.
- **Sınırsız API Beklemesi:** 503/429 yoğunluk hatalarında arayüzün kilitlenmemesi için 30 sn istek / 60 sn toplam süre sınırı ve 3 tekrar deneme (fallback model dahil) uygulanır.
- **PowerShell ile Dosya Düzenleme:** Türkçe karakter/UTF-8 (mojibake) bozulması nedeniyle kesinlikle kullanılmaz.

---

## 11. Bilinen Sorunlar, Teknik Borç ve Açık TODO'lar
- **Firestore Okuma Verimliliği (Sınırsız `getDocs` ve Tekrarlı Dinleyiciler):**
  - `dashboard.js` (`runDashboardMigration`: `books`, `movies`; su, kalori ve finans tarih süzgeciyle okunur), `ai-chat.js` (`finance_categories`, `finance_payment_methods`, `books`, `movies`, `calorieLogs`), `finance.js` (`resetFinanceData`, günde bir abonelik sorgusu) `limit()` olmadan `getDocs` çağırmaktadır.
  - `history.js` son 60 gün için kendi `onSnapshot` dinleyicilerini açar (`sharedState.js` kullanmaz).
  - `workout.js` dinleyicileri asistan ve yazma işlevlerinin güncel `splits` görmesi için oturum boyunca açık tutulur; `meds_symptoms` ve `exercises` dinleyicileri ekran dışındayken kapatılır.
  - Ekran dinleyicileri yalnızca `viewChanged` olayında başlar; `init...` içinde de başlatılırsa ilk açılışta her kayıt iki kez okunur.
- **Ekran HTML'i:** Bir ekranın öğeleri, modülü yüklenmeden sayfada yoktur. Açılışta çalışan kod (`app.js`, `dashboard.js`, `auth.js`) bunları doğrudan aramamalı; tıklama için `document` üzerinden dinlemeli.

---

## 12. Geliştirici Kısıtlamaları (BUNLARI ASLA YAPMA)
- **PowerShell ile dosya düzenleme yapma** (`Set-Content`, `-replace` vb. yasak — UTF-8/Türkçe karakterleri bozar).
- **API anahtarı veya sır bilgisini kaynak koda gömme** (Gemini anahtarı Firestore'dan okunur).
- **Kullanıcı verisine (Firestore) veya `firestore.rules` dosyasına izinsiz dokunma.**
- **Yeni modül/import eklerken `importmap`'i ve `sw.js` önbellek sürümünü güncellemeyi unutma.**
