---
description: MIZIRAP projesi çalışma kuralları, derleme, önbellek sürümleme ve veri güvenliği yönergeleri
---

# MIZIRAP — Proje Çalışma Kuralları

Bu proje tek kullanıcılı kişisel bir PWA uygulamasıdır ve **GitHub Pages** üzerinden `main` dalından yayındadır:
- **Canlı Adres:** https://mizirap.github.io/mizirap/
- **Mimari ve Modül Referansı:** [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md)

## 1. Git ve Yayın Akışı
1. **Her çalışmaya `git pull` ile başla** (`main` dalını güncel tut).
2. İstenen değişiklik tamamlanıp doğrulandıktan sonra, **kullanıcının localhost'ta test etmesini beklemeden**:
   - Gerekiyorsa CSS derlemesini ve önbellek sürüm güncellemelerini yap (Bölüm 3).
   - **Kısa ve anlaşılır bir Türkçe commit mesajıyla** commit oluştur.
   - Doğrudan `main` dalına `git push` et.
3. Yalnızca kullanıcının istediği kapsamdaki dosyaları değiştir; istenmedikçe site koduna dokunma.

## 2. Veri Güvenliği ve Onay Zorunluluğu
- **Kayıtlı kullanıcı verilerini silebilecek veya veri yapısını (Firestore koleksiyon/belge şeması, `localStorage` anahtar/formatı, `firestore.rules` vb.) değiştirebilecek herhangi bir işlemden önce mutlaka kullanıcıdan açık onay al.**
- API anahtarlarını veya gizli bilgileri (Gemini, Firebase özel anahtarları vb.) asla kaynak koda gömme; bunlar Firestore'dan okunur.

## 3. CSS Derleme (Tailwind CLI v3)
HTML veya JS dosyalarına yeni Tailwind utility sınıfları eklendiğinde ya da mevcut sınıflar değiştirildiğinde push öncesinde statik CSS dosyasını mutlaka yeniden derle:

```bat
.\tailwind3-cli.exe -i .\input.css -o .\tailwind-build.css --minify
```
(Veya `build-css.bat` çalıştır.)

- `tailwind3-cli.exe` (v3.x) repoda mevcuttur. Başka bir bilgisayarda bulunmazsa veya çalışmazsa, resmi kaynaktan aynı ana sürümü (v3) indirmeden önce kullanıcıdan onay iste.
- Tailwind CDN kullanma.

## 4. Önbellek Sürümleme (`index.html` ve `sw.js`)
[sw.js](./sw.js) dosyası sürümlü (`?v=...`) yerel JS ve CSS dosyalarını **cache-first** stratejisiyle önbelleğe alır. Bu nedenle site kodunda (`.js`, `.css`, `index.html`) değişiklik yapıldığında push öncesinde şu adımları uygula:
1. Değiştirilen her yerel `.js` modülü için [index.html](./index.html) içindeki `<script type="importmap">` (ve varsa `<link rel="modulepreload">` / `<script type="module" src="...">`) `?v=YYYYMMDD-N` sürüm parametresini artır.
2. Yeni bir yerel `.js` modülü eklendiyse, çift yüklemeyi önlemek için mutlaka [index.html](./index.html) içindeki `importmap`'e `./dosya.js` kaydını `?v=...` parametresiyle ekle.
3. [tailwind-build.css](./tailwind-build.css) veya [style.css](./style.css) değiştiyse [index.html](./index.html) içindeki ilgili `<link href="...?v=...">` sürüm parametresini artır.
4. PWA istemcilerinin yeni sürümü indirmesi için [sw.js](./sw.js) içindeki `CACHE_NAME` değerini bir artır (ör. `mizirap-static-v13` -> `mizirap-static-v14`). `VENDOR_CACHE` değerine dokunma.
5. `push-worker/` (bildirim servisi) kökteki `wrangler.jsonc` ile Cloudflare'e kendiliğinden kurulur; `wrangler.jsonc` içindeki `migrations` etiketlerini değiştirme.
5. Yeni bir Material simgesi kullanıldıysa adını [index.html](./index.html) içindeki `#icon-font` bağlantısının `icon_names` listesine alfabetik sırayla ekle; listede olmayan simge ekranda yazı olarak görünür. Push öncesinde `node scripts/check-icons.mjs` ile denetle.
6. Ekran HTML'i `screens/<modül>.js` dosyalarındadır; değişince diğer modüller gibi sürümünü artır. Yeni bir pencere ya da ekran eklerken `index.html`'de yerini tutan `<template data-part="öğe-kimliği"></template>` satırını da ekle.
7. `assets/exercises/muscle-map.js` değiştiyse [exercises.js](./exercises.js) içindeki `MUSCLE_MAP_URL` sürümünü artır.
8. Push öncesinde `npm install` (bir kez), `npm run lint` ve `npm test` çalıştır; ekran değiştiyse `npm run test:browser` de çalıştır. Aynı denetimler GitHub Actions `test.yml` ile her push'ta yapılır. Yeni hesap ekleyince `tests/units.test.mjs` dosyasına örneğini yaz.

## 5. Dosya Düzenleme ve Kodlama Kısıtlamaları
- **PowerShell ile dosya içeriği düzenleme yapma** (`Set-Content`, `Out-File`, `-replace` vb. yasak — UTF-8 ve Türkçe karakterleri bozar). Dosya düzenlemelerini her zaman UTF-8 güvenli editör/dosya araçlarıyla yap.
- Yeni özellik veya büyük mimari değişiklik sonrasında [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md) belgesini güncel tut.
