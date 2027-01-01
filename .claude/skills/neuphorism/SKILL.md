---
name: neuphorism
description: MIZIRAP'ın kabartmalı (neumorphism / soft UI) tasarım dili. Yeni ekran, kart, düğme, pencere, giriş alanı ya da grafik eklerken, stil değiştirirken veya görünümü gözden geçirirken kullan. "neuphorism", "neumorphism", "soft UI", "kabartma", "yumuşak gölge" geçen isteklerde de geçerlidir.
---

# Neuphorism

Sade ve yumuşak bir yüzey dili (30 Aralık 2026'da yenilendi; önceki sürüm iki yönlü kabartmaydı).
Öğeler zeminden hafifçe yükselir ya da zemine gömülür. Bunu **bir tonluk açıklık farkı ve
ince, yumuşak bir gölge** anlatır; kalın kabartma ve beyaz hale yoktur.

## 1. Üç kural

1. **İki ton.** Sayfa `--bg`, kart ve düğme ondan bir ton açık `--card`. İkisi de temadan türer;
   sabit beyaz yazma, kartı ayırmak için çizgi ekleme.
2. **Tek ışık.** Işık yukarıdan gelir, gölge aşağı düşer. Yönü tek bir öğe için bile değiştirme.
3. **Yükseklik anlam taşır.** Yukarıda duran şeye basılır ya da bakılır, gömük duran şeye
   yazı yazılır ya da o zaten seçilidir.

## 2. Yükseklikler

| Değişken | Ne için |
|---|---|
| `--raised` | Kart, büyük düğme, grup listesi |
| `--raised-sm` | Kart içindeki düğme, çip, simge düğmesi, bölümlü seçicinin seçili parçası |
| `--inset` | Giriş alanı, simge yuvası, seçili düğme, bölümlü seçicinin yatağı |
| `--inset-sm` | İlerleme çubuğu yatağı, küçük değer kutusu, anahtar (switch) |
| `--float` | Pencere, alt çubuk, bildirim: zeminden kopuk katman |

- Kart içinde kart olursa içteki `--raised-sm` alır. İki büyük kabartma iç içe girmez.
- En fazla iki düzey iç içe: kart > düğme ya da kart > yuva > düğme.
- Uzun listede her satırı ayrı kabartma; satırları tek bir `mzr-group` içine al.
- Basılan düğme `--raised`dan `--inset`e geçer (`fluid.js` `is-pressed` ekler).

## 3. Renk

- Yüzey nötrdür. Renk yalnızca **anlam** taşır: vurgu rengi (`text-blue`, tema başına değişir) eylem/seçim, yeşil olumlu/gelir,
  kırmızı silme/gider, amber uyarı/favori, mor asistan.
- Ekranda dolu renkli tek öğe ana eylem düğmesidir (`mzr-primary`).
- Seçili durum yalnızca gölgeyle anlatılmaz; yazı rengi de değişir. Seçili çip ve gün düğmesi
  basılı durur, mavi yazı ve hafif mavi zemin alır; dolu maviye boyanmaz (o yalnızca `mzr-primary`).
- Arama kutusu her yerde `mzr-search`, süzgeç şeridi `mzr-chips is-scroll` + `mzr-chip`, iki-üç
  bölümlü sekme `mzr-seg`. Simge yuvası yuvarlak kare; ekran kenar boşluğu 24px, bölüm başlığı `text-h2`.
- Üst çubuk her ekranda `<header class="page-bar"><h1>…</h1><button class="page-btn">…</button></header>`:
  düz sayfa zemini, solda başlık, sağda düğmeler. Cam, bulanıklık, parlak gölge ve ekrana özel stil yok.
- Yeni renk yazma. Bütün değerler `style.css` 1. bölümdeki değişkenlerdedir; HTML/JS'te
  palet sınıflarını (`text-ink-2`, `bg-card`, `text-blue` …) kullan.
- Neon çerçeve ve mor-mavi geçiş kaldırıldı, geri getirme. Ana ekran kutuları `dash-card`,
  halkalı olanlar `dash-tile`; her halkanın kendi rengi var (`--ring-water`, `--ring-food`,
  `--ring-meds`, `--ring-games`). Dolu renkli tek kutu antrenmandır (`dash-lead`).
- Büyük harfli küçük etiket yazma; etiketler cümle düzenindedir.
- Yazım: ekran ve pencere başlığı Her Sözcüğü Büyük; düğme, alan etiketi ve açıklama cümle düzeninde ("Ürün ekle").
  Örnek metin "Örn. " ile başlar. Sayı ile birim arasında boşluk olur, gram "g" yazılır ("250 ml", "0 / 110 g"). Düğmede emoji yok.
- Ay, gün ve süzgeç düğmeleri `mzr-chip` / `is-on`; satır sonundaki ok `text-ink-2`.

## 4. Biçim

- Köşeler yumuşaktır: kart 24–28px, düğme ve alan 16–18px, küçük kontrol 12px, simge düğmesi daire.
- Kartlar arasında en az 16px boşluk bırak; gölgeler birbirine değmesin.
- Yatay kayan şeritte ve `overflow: hidden` içinde gölge kesilir. Kapsayıcıya gölge kadar
  (en az 10px) iç boşluk ver, aynı kadar eksi dış boşlukla hizayı koru.
- Bulanık cam yalnızca üst/alt çubukta ve bildirimde, zemin renginin saydam hâliyle kullanılır.

## 5. Okunurluk (pazarlık yok)

Bu tarzın zayıf yanı düşük karşıtlıktır. Bu yüzden:

- Yazı zemine karşı en az 4.5:1, tek başına anlam taşıyan simge en az 3:1.
- Dokunma alanı en az 44px. Klavye odağı görünür mavi halkadır; gölgeyle gösterme.
- `prefers-contrast: more` açıkken yüzeylere çizgi eklenir. Yeni bir yüzey sınıfı eklersen
  onu 10. bölümdeki listeye de yaz.
- `prefers-reduced-motion` açıkken hareket durur, gölge değişimi kalır.
- Hareketler `motion.js`'ten gelir (300 ms altı, `--ease-out`). Yalnızca durum değişimini ya da
  yerini anlatan şey hareket eder; süs için dönen, sürekli oynayan öğe ekleme. Tek istisna maskot Tını'dır
  (`tini.js`); ekranda değilken ve `prefers-reduced-motion` açıkken durur.

## 6. Koyu tema

Siyah zemin kullanma: siyahta gölge görünmez. Zemin koyu gri-mavidir, ışık gölgesi çok hafif
beyaz bir üst çizgi, koyu gölge siyahtır. Açık temanın gölgesini kopyalama; `--hi` ve `--lo` değişkenleri
iki temada ayrı tanımlıdır, bileşik gölgeler kendiliğinden uyar.

## 6a. Temalar

Tema yalnızca renk değiştirir; biçim, gölge yönü ve ölçüler hepsinde aynıdır. Her temanın açık ve
koyu hâli vardır (`style.css`, "TEMALAR"). Yeni temada zemin (`--bg`), gölge tonu (`--tone`), vurgu
(`--blue`, `--blue-fill`), süs üçlüsü (`--neon-*`) ve koyu karşılıkları tanımlanır, gerisi türetilir.
Zeminin açıklığını Buz'a yakın tut; yeşil, kırmızı, amber ve mor yazılar da 4.5:1 kalmalı.
Bileşene belirli bir temanın rengini yazma.

## 7. Örnekler

```html
<!-- Kart + içinde yuva ve düğme -->
<section class="mzr-card">
  <span class="mzr-icon text-blue"><span class="material-symbols-rounded">water_drop</span></span>
  <input class="mzr-input" aria-label="Miktar">
  <button class="mzr-btn mzr-primary">Kaydet</button>
</section>
```

Yeni pencere için `sheet.js` kabuğunu (`mzr-modal > mzr-sheet`) kullan, pencereye özel görünüm yazma.

## Oyunlar istisnadır

`view-game` ve oyun kutuları bu dilin dışındadır: üç boyutlu sahneleri `games.css` tanımlar. Oyun pencereleri (zorluk, sonuç) yine `sheet.js` kabuğunu ve bu dili kullanır.
Her oyunda yerleşim aynıdır: üst satırda zorluk ve altında gidişat (`onChange` ikinci değeri kısa tutulur, 320px'te sığmalı), ortada tahta, ortalı ipucu yazısı (`gm-tip`), en altta düğmeler (`gm-tools`). Kutudaki beyaz yazı zemine karşı en az 4.5:1.

## 8. Bitirmeden önce

- [ ] Açık ve koyu temada ekran görüntüsüne bak: kesilen gölge, birbirine yapışan kart var mı?
- [ ] 320px genişlikte taşma yok.
- [ ] Hangi öğeye basılır, hangisine yazılır, hangisi seçili; ilk bakışta belli mi?
- [ ] Yazı karşıtlığı 4.5:1 üstünde.
- [ ] `?v=` ve `sw.js` `CACHE_NAME` artırıldı (AGENTS.md, bölüm 4).
