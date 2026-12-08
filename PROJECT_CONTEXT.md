# MIZIRAP — Proje Hafızası (Project Context)

- **Son Güncelleme:** 2026-12-08
- **Referans Commit (Temizlik Dalı):** `020f5a7` (baz `main`: `f9a1796`)
- **Doğrulama:** Bu belge doğrudan kaynak kod taranarak güncellenmiştir. `MIZIRAP-context.md`, `MIZIRAP-firestore-baseline.md` ve `MIZIRAP-daily-goal-popup-tasarim-ozeti.md` belgelerindeki geçerli bilgiler bu dosyada birleştirilmiştir.

---

## 1. Projenin Amacı ve Kapsamı
MIZIRAP; antrenman, kalori, su, finans (aylık sabit gider/abonelik dahil), kitap/film, alışveriş ve sağlık araçlarını tek çatı altında toplayan mobil öncelikli bir PWA (Progressive Web App) uygulamasıdır. Gemini API destekli yapay zeka asistanı ile doğal dille kayıt ekleme, hedef güncelleme ve antrenman programı yönetimi yapılabilir.

---

## 2. Mimari Genel Bakış
- **SPA ve Yönlendirme (`app.js`):** Tek sayfa uygulamasıdır. Görünümler `index.html` içinde `<div class="view hidden" id="view-...">` bloklarıdır. `window.showView(viewId)` aktif görünümü açar, History API (`pushState` / `popstate`) ile cihaz geri tuşunu destekler ve `viewChanged` `CustomEvent` fırlatır.
- **Başlangıç vs Lazy Load:**
  - Oturum açıldığında statik olarak yüklenip başlatılan modüller: `dashboard.js`, `water.js`, `profile.js`, `calories.js`, `finance.js` (`auth.js`, `sharedState.js`, `listenerManager.js`, `firebase-config.js` ile birlikte).
  - İlgili sekmeye veya özelliğe ilk girildiğinde dinamik `import()` ile yüklenen modüller: `books.js`, `movies.js`, `shopping.js`, `history.js`, `tools.js`, `workout.js` (+ `activeSession.js`), `exerciseDetail.js`, `ai-chat.js`.
- **Veri Akışı ve Önbellek:** Firebase Firestore v10.14.1 (`persistentLocalCache` + `persistentMultipleTabManager`) ile çevrimdışı destek aktiftir. Dashboard (`users/{uid}/summary/daily-{YYYY-MM-DD}`) gerçek zamanlı `onSnapshot` ile dinlenir. Ortak profil/durum `sharedState.js`, dinleyici iptalleri `listenerManager.js` ile yönetilir.
- **PWA / Service Worker (`sw.js`):** `mizirap-static-v1` önbelleği ile Google Fonts, Firebase 10.14.1 SDK, sürümlü jsDelivr varlıkları ve yerel statik varlıklar (`css`, görseller) için **cache-first**; aynı kök HTML/JS için **network-first** (önbellek yedekli) strateji uygular. Firestore/Auth/Gemini isteklerine müdahale etmez.

---

## 3. Dosya Ağacı ve Satır Sayıları (Kod Tabanı)

| Dosya | Satır | Sorumluluk |
|---|---|---|
| `index.html` | 6054 | Tüm görünümler, modallar, `importmap`, `modulepreload`, inline `<style>` ve egzersiz kas haritası sheet betiği |
| `workout.js` | 4089 | Antrenman programı (split) yönetimi, egzersiz kütüphanesi, AI program yardımcıları |
| `finance.js` | 2048 | Gelir/gider, kategoriler, ödeme yöntemleri, CollectAPI altın/gümüş kurları, aylık sabit gider/abonelik motoru |
| `calories.js` | 1352 | Günlük kalori/makro takibi, besin kütüphanesi (`assets/foods-tr.json` + Firestore `foodLibrary`) |
| `ai-chat.js` | 1288 | Gemini sohbet paneli, bağlam toplama (`Promise.all`), 20 araçlı Function Calling ve dayanıklılık katmanı |
| `activeSession.js` | 1027 | Aktif antrenman oturumu sayacı, set/ağırlık/RPE kayıtları, e1RM hesabı |
| `tools.js` | 712 | 14 sağlık/performans hesaplayıcısı (anlık hesaplama, "Hesapla" düğmesi yok), sürükle-bırak sıralama |
| `books.js` | 585 | Kitap okuma listesi, sayfa ilerlemesi ve okuma kayıtları |
| `water.js` | 584 | Günlük su takibi, ilerleme halkası ve hedef modalı |
| `profile.js` | 574 | Profil bilgileri, şifre/ad güncelleme, sağlık özeti, Gemini API anahtarı ayarı |
| `movies.js` | 556 | Film/dizi izleme listesi, sezon/bölüm takibi |
| `dashboard.js` | 457 | Günlük özet ekranı, migration/auto-heal, gece yarısı yenileme, SortableJS widget sıralama |
| `app.js` | 301 | Giriş noktası, `onAuthStateChanged`, History API yönlendirme, lazy-load yöneticisi |
| `assets/exercises/muscle-map.js` | 296 | Etkileşimli SVG kas haritası verisi ve `renderMuscleMap()` |
| `exerciseDetail.js` | 272 | Egzersiz ilerleme detay modalı ve Chart.js grafiği |
| `shopping.js` | 266 | Alışveriş listesi yönetimi |
| `auth.js` | 233 | Giriş, kayıt, Google ile giriş, e-posta doğrulama ve şifre sıfırlama UI |
| `utils.js` | 228 | `formatCurrency`, `formatDate`, `escapeHtml`, `validatePositiveNumber`, `formatLocalDateYMD`, abonelik tarih motoru |
| `history.js` | 218 | Geçmiş özet görünümü (kalori, su, finans, kitap) |
| `sharedState.js` | 96 | Paylaşımlı profil önbelleği (`fetchSharedProfile`/`updateSharedProfile`) ve modüller arası state |
| `sw.js` | 78 | PWA Service Worker |
| `listenerManager.js` | 59 | `activeListeners` ve `firestoreListeners` (Map) merkezi dinleyici yönetimi |
| `firebase-config.js` | 18 | Firebase başlatma ve çoklu sekme kalıcı önbellek |
| `style.css` | 118 | Özel CSS (scroll gizleme, su halkası, widget sürükle-bırak, ghost sınıfları) |
| `tailwind.config.js` / `input.css` / `tailwind-build.css` | — | Statik Tailwind v3 derlemesi (`build-css.bat` / `tailwind3-cli.exe`) |
| `assets/foods-tr.json` | — | Yerel Türkçe besin veritabanı |
| `manifest.json`, `icon-192.png`, `icon-512.png` | — | PWA manifesti ve uygulama ikonları |

---

## 4. Teknoloji Yığını ve Harici Kütüphaneler (Gerçek Konumlar)
- **Frontend:** HTML5, Vanilla JS (ES6 Modülleri), Tailwind CSS v3 (offline CLI build), özel CSS.
- **Backend (BaaS):** Firebase v10.14.1 (`firebase-app.js`, `firebase-auth.js`, `firebase-firestore.js` — `gstatic.com`).
- **SortableJS (`1.15.6` sabitli):** `index.html` (`window.__SORTABLE_URL`) üzerinden talep üzerine yüklenir; `dashboard.js`, `tools.js` ve `app.js` (`view-workout`) tarafından kullanılır.
- **Chart.js (sürümsüz CDN — `https://cdn.jsdelivr.net/npm/chart.js`):** Yalnızca `exerciseDetail.js` içinde egzersiz ilerleme grafiği için talep üzerine yüklenir (finans grafiklerinde kullanılmaz).
- **Panzoom (sürümsüz CDN — `https://cdn.jsdelivr.net/npm/@panzoom/panzoom/dist/panzoom.min.js`):** Yalnızca `index.html` içindeki `openExerciseSheet` betiğinde `assets/exercises/muscle-map.js` ile birlikte talep üzerine yüklenir.
- **CollectAPI (`https://api.collectapi.com/economy/goldPrice`):** Yalnızca `finance.js` içinde altın/gümüş fiyatları için kullanılır; API anahtarı Firestore'dan okunur (kaynak kodda sabit değildir).
- **Fontlar:** Google Fonts — `Plus Jakarta Sans`, `Material Symbols Rounded`, `Material Symbols Outlined` (kısıtlı ikon alt kümesi) + FOUT önleme (`icons-ready` sınıfı).

---

## 5. Firestore Veri Şeması (`users/{uid}/...`)
- `summary/daily-{YYYY-MM-DD}`: Günlük özet (`waterAmount`, `waterGoal`, `caloriesConsumed`, `caloriesGoal`, `activeSplitName`, `monthlyBalance`, `activeBookRead`, `activeBookTotal`, `activeMovieTitle`, `activeMovieSeason`, `activeMovieEpisode`, `activeMovieType`).
- `summary/exerciseProgressIndex`: Egzersiz ilerleme dizini.
- `profile/data`: Kullanıcı fiziksel profili, hedefler, `widgetOrder`, `bottomWidgetOrder`, `toolsOrder`.
- `settings/aiAssistant`: `geminiApiKey` (istemci tarafı kullanım, serverless kısıtı).
- `settings/calories`, `settings/water`: Günlük kalori/makro ve su hedefleri.
- `calorieLogs`: `name`, `kcal`, `protein`, `karb`, `yag`, `amount`, `dateStr`, `createdAt`, `type` (`'Food'`).
- `foodLibrary`: Kullanıcının özel besin kütüphanesi.
- `waterLogs`: `amount`, `type`, `icon`, `createdAt`.
- `finance_transactions`: `title`, `amount`, `type` (`'income'|'expense'`), `categoryId`, `paymentMethodId`, `dateStr`, `createdAt`, isteğe bağlı `subscriptionId`, `subscriptionMonth`.
- `finance_categories`, `finance_payment_methods`: Kullanıcı finans tanımları.
- `finance_subscriptions`: Aylık sabit giderler (`title`, `amount`, `categoryId`, `paymentMethodId`, `dayOfMonth` [1-31], `startDateStr`, `active`, `lastGeneratedMonth`, `createdAt`). Deterministik işlem üretimi: `sub_{subId}_{YYYY-MM}` (en fazla 24 ay geriye, yerel tarih motoru `utils.js`).
- `shoppingList`: `title`/`name`, `done`, `createdAt`.
- `books`, `book_logs`: Kitap arşivi ve okuma geçmişi.
- `movies`: Film/dizi arşivi (`type`, `status`, `season`, `episode` vb.).
- `splits`, `workout_logs`, `exerciseProgress`: Antrenman programları, seans kayıtları ve hareket bazlı ilerleme.

---

## 6. AI Asistan (Gemini) Detayı (`ai-chat.js`)
- **Modeller:** Birincil `gemini-3.5-flash-lite`, yedek (fallback) `gemini-3.6-flash`.
- **Dayanıklılık Sabitleri:**
  - İstek başına zaman aşımı: `_REQUEST_TIMEOUT_MS = 30_000` (30 sn).
  - Maksimum tekrar deneme: `_MAX_RETRIES = 3`, üstel bekleme `_RETRY_DELAYS = [1000, 2000, 4000]` ms (+ rastgele jitter).
  - Toplam süre sınırı (tüm denemeler + yedek model dahil): `_TOTAL_DEADLINE_MS = 60_000` (60 sn).
- **Bağlam:** `buildAiContext()` içinde Firestore okumaları `Promise.all` ile paralelleştirilmiştir; sohbet geçmişi `slice(-10)` ile son 10 mesajla sınırlıdır.
- **Gerçek Araç Listesi (20 araç):**
  - Kayıt ekleme: `addShoppingItems`, `addFinanceTransaction`, `addWaterLog`, `addCalorieLog`
  - Hedefler: `get_calorie_goal`, `update_calorie_goal`, `get_water_goal`, `update_water_goal`
  - Kitap/Medya: `add_book`, `update_book_progress`, `add_media`, `update_media_status`
  - Antrenman: `create_new_program`, `add_day_to_program`, `add_exercise_to_day`, `delete_day`, `list_programs`, `get_user_workout_context`, `remove_exercise_from_day`, `update_exercise_sets`

---

## 7. `importmap` ve Sürümleme Kuralı
`index.html` içindeki `<script type="importmap">`, tüm yerel ES modüllerini (`./app.js` dahil 20 modül) aynı `?v=` sürüm parametresine eşler (güncel: `?v=20261208-1`).
- **Kural:** Yeni bir `.js` dosyası veya yerel `import` eklendiğinde, mutlaka `index.html` içindeki `importmap`'e `./dosya.js` anahtarı eklenmelidir (eksik anahtar aynı modülün hem sürümlü hem sürümsüz çift yüklenmesine yol açabilir).
- **Sürüm güncelleme:** Önbellek kırmak gerektiğinde `?v=` değeri `importmap`, `modulepreload`, `<script type="module" src="app.js?v=...">` ve (CSS değiştiyse) `tailwind-build.css?v=...` satırlarında **tek seferde ve tutarlı** güncellenmelidir.

---

## 8. Yayın (Hosting) Durumu
- Depoda hem **Firebase Hosting** yapılandırması (`firebase.json`, `.firebaserc` -> proje `mylife-bfacc`) hem de eski belgelerde **GitHub Pages** (`main` dalı) referansları bulunmaktadır. `.github/workflows/` dosyaları daha önce bilinçli olarak kaldırılmıştır (`0ff4d4c` — yalnızca manuel yayın).
- **Aktif canlı kullanım adresi:** `doğrulanamadı: kullanıcı teyit edecek` (GitHub Pages mi, Firebase Hosting mi).

---

## 9. Stil Sistemi, Yeniden Tasarım ve UI Notları
- **Mobil Odaklılık:** Masaüstü sürümü yoktur; arayüz mobil çerçeve (`max-w-[420px]`) içinde çalışır. Uygulama içi "Geri" düğmesi yerine History API + cihaz geri hareketi kullanılır.
- **Mevcut Stil ve Yeniden Tasarım (Stitch):** Mevcut sürümde `#F0F2F8` zemin ve neumorphism (`neo-surface`, `neo-inset`) gölgeleri kullanılmaktadır. Ancak **eski katı neumorphism kuralı bırakılmıştır**: önümüzdeki yeniden tasarım çalışması `STITCH_PAKETI.md` üzerinden planlanmaktadır.
- **Günlük Hedef (Daily Goal) Popup Referansı:** Su (`#water-goal-modal`) ve Kalori (`#calories-goal-modal`) hedef modalları bottom-sheet (`fixed inset-0 z-50 flex items-end justify-center`, 300ms `translate-y` + backdrop geçişi, üstte drag handle, ortada `-` / `+` kontrollü sayaç, altta tek birincil Kaydet düğmesi) yapısındadır. Yeni bir modal türetilecekse Tailwind sınıfları ve `aria-label` desteği nedeniyle `#calories-goal-modal` temel alınmalıdır.
- **Araçlar (`tools.js`):** 14 hesaplayıcı girdi değişiminde ve açılışta anlık hesaplar ("Hesapla" düğmesi kaldırılmıştır); `#tool-sheet` alt navbar üstünde açılır.
- **Finans Sabit Giderler:** Aylık abonelikler arayüzde "Aylık Sabit Gider" olarak adlandırılır, Aylık Analiz ekranında yönetilir, 1–31 gün seçici ve 2 seçenekli silme (yalnızca kuralı sil / üretilmiş işlemleri de sil) sunar.

---

## 10. Denenip Terk Edilen Yaklaşımlar (Yapılmayacaklar)
- **Tailwind CDN:** Performans ve çevrimdışı çalışma nedeniyle terk edildi; lokal `tailwind3-cli.exe` (`build-css.bat`) kullanılır.
- **Sınırsız AI Geçmişi:** Bağlam şişmesi nedeniyle terk edildi; `slice(-10)` uygulanır.
- **Sınırsız API Beklemesi:** 503/429 yoğunluk hatalarında arayüzün kilitlenmemesi için 30 sn istek / 60 sn toplam süre sınırı ve 3 tekrar deneme (fallback model dahil) uygulanır.
- **PowerShell ile Dosya Düzenleme:** Türkçe karakter/UTF-8 (mojibake) bozulması nedeniyle kesinlikle kullanılmaz.

---

## 11. Bilinen Sorunlar, Teknik Borç ve Açık TODO'lar
- **Firestore Okuma Verimliliği (Sınırsız `getDocs` ve Tekrarlı Dinleyiciler):**
  - `dashboard.js` (`runDashboardMigration`: `waterLogs`, `books`, `movies`, `finance_transactions`), `ai-chat.js` (`finance_categories`, `finance_payment_methods`, `books`, `movies`, `calorieLogs`), `finance.js` (`resetFinanceData`, abonelik sorguları) ve `workout.js` (`openExerciseHistory`: `workout_logs`) `limit()` olmadan `getDocs` çağırmaktadır.
  - `history.js`, `sharedState.js` kısmen kullansa da kendi `onSnapshot` dinleyicilerini açmaktadır; `calories.js` günlük ve haftalık loglar için iki ayrı `calorieLogs` dinleyicisi kullanır.
- **UTC Tarih Hatası (`calories.js`):** Haftalık kalori grafiğinde (`calories.js` satır ~1310) `toISOString().split('T')[0]` kullanılmaktadır; gece yarısına yakın saatlerde UTC kaymasına yol açabilir (`formatLocalDateYMD` ile değiştirilmesi önerilir).
- **Modül İçi Inline Handler Uyumsuzluğu:** `index.html`'de satır içi `onclick` ile çağrılan `applySplitSelection()`, `openNewFoodModal()` ve `renderFinanceDetail()` fonksiyonları ES modül kapsamında tanımlı olup `window.*` üzerine atanmamıştır (tıklandığında `ReferenceError` riski).
- **Çağrılmayan `clear*` Fonksiyonları:** `clearBooks`, `clearCalories`, `clearFinance`, `clearMovies`, `clearShopping`, `clearTools`, `clearWorkout` dışa aktarılmış ancak `app.js` çıkış akışında çağrılmamaktadır (`localStorage.uid` varken sayfa yenilendiği için mevcut durumda maskeleniyor).
- **Sürümsüz CDN'ler:** `exerciseDetail.js` (`chart.js`) ve `index.html` (`@panzoom/panzoom`) sürüm sabitlemesi olmadan yüklenmektedir.
- **Başlangıç Yükü:** `index.html` ~506 KB (6054 satır); `calories.js` ve `finance.js` ilk açılışta statik yüklenir (lazy-load adayları).
- **Eski `workout.js` Ölü Blokları:** Kullanılmayan eski esneme/core oynatıcı ve eski split modal fonksiyonları (`openEditTemplateView`, `openSplitSelectionModal`, `openExerciseHistory` vb.) ile HTML'de karşılığı olmayan 50+ `getElementById` çağrısı temizlenmeyi bekliyor.

---

## 12. Geliştirici Kısıtlamaları (BUNLARI ASLA YAPMA)
- **PowerShell ile dosya düzenleme yapma** (`Set-Content`, `-replace` vb. yasak — UTF-8/Türkçe karakterleri bozar).
- **API anahtarı veya sır bilgisini kaynak koda gömme** (Gemini ve CollectAPI anahtarları Firestore'dan okunur).
- **Kullanıcı verisine (Firestore) veya `firestore.rules` dosyasına izinsiz dokunma.**
- **Yeni modül/import eklerken `importmap`'i güncellemeyi unutma.**
