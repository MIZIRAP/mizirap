# MIZIRAP

Antrenman, kalori, su, finans (aylık sabit giderler dahil), kitap/film, alışveriş ve sağlık araçlarını tek çatı altında toplayan, mobil öncelikli bir PWA (Progressive Web App) yaşam/sağlık uygulamasıdır. Vanilla JavaScript (ES6 modülleri), statik Tailwind CSS v3 ve Firebase v10 (Auth + Firestore) üzerinde çalışır; Gemini API destekli yapay zeka asistanı içerir.

Ayrıntılı mimari, Firestore şeması, AI araç listesi ve geliştirici kuralları için [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) dosyasına bakın.

## Özellikler
- **Dashboard:** Günlük özet kartları ve uzun basarak (500ms) sürükle-bırak ile widget sıralama.
- **AI Asistan:** Doğal dille kalori, su, harcama, alışveriş, kitap/dizi ve antrenman programı yönetimi (Gemini API, 20 araç).
- **Antrenman (Workout):** Split/program yönetimi, etkileşimli SVG kas haritası, canlı antrenman oturumu ve ilerleme grafikleri.
- **Kalori & Su:** Günlük makro/kalori ve su hedefleri, Türkçe besin veritabanı (`assets/foods-tr.json`) ve hızlı kayıt.
- **Finans:** Gelir/gider takibi, aylık sabit gider (abonelik) otomatik dönem üretimi ve altın/gümüş kurları (CollectAPI).
- **Kitap / Film / Alışveriş / Araçlar / Profil:** Okuma-izleme arşivleri, alışveriş listesi, 14 anlık hesaplayıcı ve kullanıcı ayarları.

## Kurulum ve Çalıştırma
Proje derleme adımı gerektirmeyen Vanilla JS tabanlıdır (Node.js yalnızca Tailwind CSS yeniden derlenecekse veya sözdizimi kontrolü için gerekir).

1. Depoyu bilgisayarınıza klonlayın.
2. Proje klasörünü bir yerel statik HTTP sunucusu ile açın (ör. VS Code **Live Server**, `npx serve .` veya `python -m http.server 8000`).
3. Tarayıcıda mobil görünüm simülasyonu (≤420px genişlik) ile açın.

> **Not:** Uygulama ES modülleri ve `importmap` kullandığı için `file://` üzerinden doğrudan açılamaz; mutlaka bir HTTP sunucusu üzerinden servis edilmelidir.

## CSS Derleme (Tailwind CLI)
HTML veya JS dosyalarına yeni Tailwind utility sınıfları eklendiğinde statik CSS yeniden derlenmelidir:

```bat
build-css.bat
```
(Veya doğrudan: `.\tailwind3-cli.exe -i .\input.css -o .\tailwind-build.css --minify`)

Derleme sonrası `index.html` içindeki `tailwind-build.css?v=...` sürüm parametresini güncelleyin.

## Yapılandırma
- **Firebase:** Proje bağlantı ayarları `firebase-config.js` içindedir.
- **AI Asistan:** Uygulama içi **Profil -> Ayarlar** bölümünden kişisel Gemini API anahtarınızı girin (Firestore `users/{uid}/settings/aiAssistant` belgesinde saklanır).
- **Altın/Gümüş Kurları:** CollectAPI anahtarı Firestore üzerinden okunur; kaynak kodda sabit anahtar tutulmaz.

## Yayın (Deploy)
Depoda hem Firebase Hosting (`firebase.json`, `.firebaserc`) hem de eski belgelerde GitHub Pages referansları bulunmaktadır. Otomatik GitHub Actions iş akışları kaldırılmıştır (yalnızca manuel yayın). Aktif canlı yayın adresi (GitHub Pages vs. Firebase Hosting) kullanıcı tarafından teyit edilmelidir.
