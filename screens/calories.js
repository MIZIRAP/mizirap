// Kalori ve besinler: ekranın ve pencerelerinin HTML'i. İşleyişi calories.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
<section id="view-calories" class="view hidden">
<!-- Top App Bar -->
<header class="page-bar">
            <h1>Kalori Takibi</h1>
            <button type="button" class="page-btn" onclick="window.openMealPlan()" title="Yemek Planı" aria-label="Yemek Planı"><span class="material-symbols-rounded">calendar_today</span></button>
            <button type="button" class="page-btn" onclick="document.getElementById('calories-goal-btn')?.click()" title="Kalori Hedefi" aria-label="Kalori Hedefi"><span class="material-symbols-rounded">settings</span></button>
        </header>
<!-- Main Content Container -->
<main class="flex-1 w-full max-w-md mx-auto px-container-padding pb-32 flex flex-col gap-section-margin pt-4">
<!-- Circular Progress Section -->
<section class="flex flex-col items-center justify-center relative"><div class="relative w-64 h-64 flex items-center justify-center rounded-full bg-page" style="background-color: var(--bg); box-shadow: var(--raised);"><svg class="absolute inset-0 w-full h-full" viewBox="0 0 120 120"><defs><linearGradient id="neonGradientCal" x1="0%" x2="100%" y1="0%" y2="100%"><stop offset="0%" style="stop-color:var(--neon-purple)"></stop><stop offset="50%" style="stop-color:var(--neon-blue)"></stop><stop offset="100%" style="stop-color:var(--neon-green)"></stop></linearGradient></defs><circle cx="60" cy="60" fill="transparent" r="50" style="stroke:var(--track)" stroke-width="8"></circle><circle id="ui-calorie-circle" cx="60" cy="60" fill="transparent" r="50" stroke="url(#neonGradientCal)" stroke-dasharray="314.159" stroke-dashoffset="314.159" stroke-linecap="round" stroke-width="8" style="transition: stroke-dashoffset 0.5s ease-out; transform: rotate(-90deg); transform-origin: 50% 50%;"></circle></svg><div class="flex flex-col items-center z-10"><h2 id="ui-calorie-consumed" class="text-4xl font-bold text-ink">0</h2><p class="text-sm text-ink-2">/ <span id="ui-calorie-goal">2000</span> kcal</p><p id="ui-calorie-remaining" class="text-sm font-bold text-blue mt-2">Kalan: 2000 kcal</p></div></div><button id="calories-goal-btn" class="mt-8 px-8 py-3 rounded-full bg-page text-ink font-bold text-sm active:scale-95 transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);">Günlük Hedef</button></section>
<!-- Quick Add Section -->
<section class="flex flex-col gap-card-gap"><div class="grid grid-cols-2 gap-6"><button class="nav-tab flex flex-col items-center justify-center gap-3 py-6 rounded-2xl bg-page active:scale-95 transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);" data-target="view-foods"><span class="material-symbols-rounded text-blue text-3xl">restaurant</span><span class="text-xs font-bold text-ink">Öğün Ekle</span></button><button type="button" id="calories-photo-add-btn" class="flex flex-col items-center justify-center gap-3 py-6 rounded-2xl bg-page active:scale-95 transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);" aria-label="Fotoğraftan ekle"><span class="material-symbols-rounded text-purple text-3xl">photo_camera</span><span class="text-xs font-bold text-ink">Fotoğraftan Ekle</span></button></div><input type="file" id="calories-photo-input" accept="image/*" class="hidden"></section><section class="flex flex-col gap-4">
  <div class="grid grid-cols-3 gap-4">
    <!-- Protein Card -->
    <div class="flex flex-col gap-3 p-4 rounded-2xl bg-page" style="background-color: var(--bg); box-shadow: var(--raised);">
      <span class="text-[10px] font-bold text-ink-2 uppercase tracking-wider">Protein</span>
      <span class="text-xs font-bold text-ink"><span id="ui-protein-consumed">0</span>g / <span id="ui-protein-goal">150</span>g</span>
      <div class="w-full h-1.5 bg-track rounded-full overflow-hidden">
        <div id="ui-protein-bar" class="h-full bg-purple rounded-full transition-[width] duration-500 ease-out" style="width: 0%;"></div>
      </div>
    </div>
    <!-- Carbs Card -->
    <div class="flex flex-col gap-3 p-4 rounded-2xl bg-page" style="background-color: var(--bg); box-shadow: var(--raised);">
      <span class="text-[10px] font-bold text-ink-2 uppercase tracking-wider">Karb</span>
      <span class="text-xs font-bold text-ink"><span id="ui-karb-consumed">0</span>g / <span id="ui-karb-goal">250</span>g</span>
      <div class="w-full h-1.5 bg-track rounded-full overflow-hidden">
        <div id="ui-karb-bar" class="h-full bg-blue rounded-full transition-[width] duration-500 ease-out" style="width: 0%;"></div>
      </div>
    </div>
    <!-- Fat Card -->
    <div class="flex flex-col gap-3 p-4 rounded-2xl bg-page" style="background-color: var(--bg); box-shadow: var(--raised);">
      <span class="text-[10px] font-bold text-ink-2 uppercase tracking-wider">Yağ</span>
      <span class="text-xs font-bold text-ink"><span id="ui-yag-consumed">0</span>g / <span id="ui-yag-goal">70</span>g</span>
      <div class="w-full h-1.5 bg-track rounded-full overflow-hidden">
        <div id="ui-yag-bar" class="h-full bg-green rounded-full transition-[width] duration-500 ease-out" style="width: 0%;"></div>
      </div>
    </div>
  </div>
</section>
<!-- Weekly Chart Section -->
<section class="bg-card shadow-sm rounded-2xl p-6 flex flex-col gap-4" style="background-color: var(--bg); box-shadow: var(--raised); border: none;">
<div class="flex justify-between items-end mb-2"><h3 class="text-h2 font-bold text-ink">Bu Hafta</h3><span id="calories-avg-text" class="text-xs font-bold text-ink-2 uppercase tracking-wider">Avg: 0 kcal</span></div>
<div id="calories-chart-wrapper" class="h-40 flex items-end justify-between pt-4 pb-2 border-b border-sep">
<!-- Chart gets generated here -->
</div>
</section>
<!-- History Log -->
<section class="flex flex-col gap-4"><h3 class="text-h2 font-bold text-ink">Bugünün Kayıtları</h3><div class="flex flex-col gap-4 py-4 px-2 -mx-2" id="daily-log-list">
<!-- Logs injected here -->
</div></section>
</main>
</section>

    <section id="view-foods" class="view hidden">
<!-- Top App Bar -->
<header class="page-bar">
            <h1>Öğün Ekle</h1>
            <button type="button" class="page-btn nav-tab" data-target="view-profile" title="Ayarlar" aria-label="Ayarlar"><span class="material-symbols-rounded">settings</span></button>
        </header>
<!-- Main Content Container -->
<main class="flex-1 w-full max-w-md mx-auto px-container-padding pb-32 flex flex-col gap-section-margin pt-4">

<!-- Quick Add Section -->
<section class="grid grid-cols-2 gap-4"><button class="open-new-food-modal-btn flex flex-col items-center justify-center gap-3 py-6 rounded-2xl bg-page w-full active:scale-95 transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);"><span class="material-symbols-rounded text-blue text-3xl">add</span><span class="text-xs font-bold text-ink">Besin Ekle</span></button><button type="button" class="foods-barcode-btn flex flex-col items-center justify-center gap-3 py-6 rounded-2xl bg-page w-full active:scale-95 transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);"><span class="material-symbols-rounded text-blue text-3xl">barcode_scanner</span><span class="text-xs font-bold text-ink">Barkod Okut</span></button></section>

<!-- Search Section -->
<section class="flex flex-col gap-4">
  <div class="mzr-search"><span class="material-symbols-rounded text-ink-2">search</span><input type="text" id="food-search-input" placeholder="Besin ya da marka ara" class="bg-transparent border-none outline-none focus:ring-0 text-sm text-ink w-full"></div>
</section>

<!-- History Log -->
<section class="flex flex-col gap-4"><h3 class="text-h2 font-bold text-ink">Kayıtlı Besinler</h3>
<div class="flex flex-col gap-4 overflow-hidden -mx-4 px-4 py-2" id="library-food-list">
<!-- Foods injected here by calories.js -->
</div>
</section>

<!-- Hazır ürünler: yalnızca arama sırasında -->
<section id="catalog-section" class="hidden flex flex-col gap-4">
<div><h3 class="text-h2 font-bold text-ink">Hazır Ürünler</h3><p class="text-xs text-ink-2">100 gr ya da 100 ml için. ~ işaretli değerler doğrulanmadı, paketteki etikete bak. Çiğ ve toz ürünlerde pişmeden önceki miktarı gir.</p></div>
<div class="flex flex-col gap-4 overflow-hidden -mx-4 px-4 py-2" id="catalog-food-list"></div>
</section>
</main>
</section>

    <div id="calories-goal-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="calories-goal-modal-title">
        <div id="calories-goal-backdrop" class="mzr-scrim"></div>
        <div id="calories-goal-modal-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="calories-goal-modal-title">Günlük Hedefler</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-dial">
                    <button type="button" id="calories-goal-minus" class="mzr-round" aria-label="Azalt"><span class="material-symbols-rounded">remove</span></button>
                    <div class="mzr-dial-value">
                        <span id="calories-goal-display" class="mzr-num">2000</span>
                        <span class="mzr-unit">kcal</span>
                    </div>
                    <button type="button" id="calories-goal-plus" class="mzr-round" aria-label="Artır"><span class="material-symbols-rounded">add</span></button>
                </div>
                <div class="mzr-group">
                    <div class="mzr-row">
                        <span class="mzr-row-label">Protein</span>
                        <span class="mzr-row-value"><span id="calories-goal-protein-display">150</span> gr</span>
                        <div class="mzr-step">
                            <button type="button" id="calories-goal-protein-minus" aria-label="Protein azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" id="calories-goal-protein-plus" aria-label="Protein artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                    <div class="mzr-row">
                        <span class="mzr-row-label">Karbonhidrat</span>
                        <span class="mzr-row-value"><span id="calories-goal-karb-display">250</span> gr</span>
                        <div class="mzr-step">
                            <button type="button" id="calories-goal-karb-minus" aria-label="Karbonhidrat azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" id="calories-goal-karb-plus" aria-label="Karbonhidrat artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                    <div class="mzr-row">
                        <span class="mzr-row-label">Yağ</span>
                        <span class="mzr-row-value"><span id="calories-goal-yag-display">65</span> gr</span>
                        <div class="mzr-step">
                            <button type="button" id="calories-goal-yag-minus" aria-label="Yağ azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" id="calories-goal-yag-plus" aria-label="Yağ artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" id="save-calories-goal-btn" class="mzr-btn mzr-primary">Kaydet</button>
            </div>
        </div>
    </div>

    <div id="newFoodModal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="newFoodModal-title">
        <div id="new-food-backdrop" class="mzr-scrim"></div>
        <div id="newFoodModalContent" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="newFoodModal-title">Besin Ekle</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-field">
                    <label class="mzr-label" for="new-food-name">Besin Adı</label>
                    <input id="new-food-name" type="text" class="mzr-input" placeholder="Örn: Izgara Tavuk">
                </div>
                <p id="new-food-hint" class="mzr-note"></p>
                <div class="mzr-dial">
                    <button type="button" id="new-food-kcal-minus" class="mzr-round" aria-label="Azalt"><span class="material-symbols-rounded">remove</span></button>
                    <div class="mzr-dial-value">
                        <input type="number" inputmode="numeric" id="new-food-kcal-display" class="mzr-num" value="100" aria-label="Kalori">
                        <span class="mzr-unit">kcal</span>
                    </div>
                    <button type="button" id="new-food-kcal-plus" class="mzr-round" aria-label="Artır"><span class="material-symbols-rounded">add</span></button>
                </div>
                <div class="mzr-group">
                    <div class="mzr-row">
                        <span class="mzr-row-label">Protein</span>
                        <span class="mzr-row-value"><input type="number" inputmode="numeric" id="new-food-protein-display" value="0" aria-label="Protein"> gr</span>
                        <div class="mzr-step">
                            <button type="button" id="new-food-protein-minus" aria-label="Protein azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" id="new-food-protein-plus" aria-label="Protein artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                    <div class="mzr-row">
                        <span class="mzr-row-label">Karbonhidrat</span>
                        <span class="mzr-row-value"><input type="number" inputmode="numeric" id="new-food-karb-display" value="0" aria-label="Karbonhidrat"> gr</span>
                        <div class="mzr-step">
                            <button type="button" id="new-food-karb-minus" aria-label="Karbonhidrat azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" id="new-food-karb-plus" aria-label="Karbonhidrat artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                    <div class="mzr-row">
                        <span class="mzr-row-label">Yağ</span>
                        <span class="mzr-row-value"><input type="number" inputmode="numeric" id="new-food-yag-display" value="0" aria-label="Yağ"> gr</span>
                        <div class="mzr-step">
                            <button type="button" id="new-food-yag-minus" aria-label="Yağ azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" id="new-food-yag-plus" aria-label="Yağ artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" id="save-new-food-btn" class="mzr-btn mzr-primary">Kaydet</button>
            </div>
        </div>
    </div>

    <div id="addPortionModal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="portion-modal-title">
        <div id="add-portion-backdrop" class="mzr-scrim"></div>
        <div id="addPortionModalContent" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="portion-modal-title">Porsiyon Ekle</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-dial">
                    <button type="button" id="portion-minus-btn" class="mzr-round" aria-label="Azalt"><span class="material-symbols-rounded">remove</span></button>
                    <div class="mzr-dial-value">
                        <input type="number" inputmode="numeric" id="portion-gram-display" class="mzr-num" value="100" aria-label="Miktar">
                        <span id="portion-unit" class="mzr-unit">gr</span>
                        <span id="portion-kcal-display" class="mzr-note">150 kcal</span>
                    </div>
                    <button type="button" id="portion-plus-btn" class="mzr-round" aria-label="Artır"><span class="material-symbols-rounded">add</span></button>
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" id="add-food-to-log-btn" class="mzr-btn mzr-primary">Ekle</button>
            </div>
        </div>
    </div>

    <div id="barcode-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="barcode-modal-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="barcode-modal-title">Barkod Okut</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div id="barcode-cam" class="bar-cam"><video id="barcode-video" playsinline muted></video><i></i></div>
                <p id="barcode-status" class="mzr-text mzr-center" role="status"></p>
                <div id="barcode-missing" class="bar-acts hidden">
                    <button type="button" id="barcode-photo" class="mzr-btn mzr-primary">Fotoğraftan tahmin et</button>
                    <button type="button" id="barcode-manual" class="mzr-btn mzr-secondary">Elle gir</button>
                </div>
                <button type="button" id="barcode-again" class="mzr-link hidden">Yeniden okut</button>
                <div class="mzr-inline-add"><input id="barcode-number" class="mzr-input" type="text" inputmode="numeric" maxlength="13" placeholder="Barkod numarası" aria-label="Barkod numarası" autocomplete="off" enterkeyhint="search"><button type="button" id="barcode-find" class="mzr-round" aria-label="Numarayı ara"><span class="material-symbols-rounded">search</span></button></div>
                <p class="mzr-note">Ürün bilgileri Open Food Facts'ten (ODbL) gelir ve gönüllülerce girilir. Kaydetmeden önce paketle karşılaştır. Kamera görüntüsü telefonundan çıkmaz.</p>
            </div>
        </div>
    </div>

    <div id="photo-calories-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="photo-calories-modal-title">
        <div id="photo-cal-backdrop" class="mzr-scrim"></div>
        <div id="photo-cal-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="photo-calories-modal-title">Fotoğraftan Tahmin</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div id="photo-cal-loading" class="hidden mzr-state">
                    <div class="mzr-spinner"></div>
                    <p id="photo-cal-loading-text" class="mzr-text">Yemek analiz ediliyor...</p>
                </div>
                <div id="photo-cal-error" class="hidden mzr-state">
                    <span class="material-symbols-rounded">error_outline</span>
                    <p id="photo-cal-error-text" class="mzr-text"></p>
                    <div class="mzr-actions">
                        <button type="button" id="photo-cal-err-cancel-btn" class="mzr-btn mzr-secondary">Vazgeç</button>
                        <button type="button" id="photo-cal-retry-btn" class="mzr-btn mzr-primary">Tekrar Dene</button>
                    </div>
                </div>
                <div id="photo-cal-confirm" class="hidden mzr-stack">
                    <p class="mzr-text">Tahmini değerlerdir, gerçek değerlerden sapabilir. Kaydetmeden önce düzenleyebilirsin.</p>
                    <div id="photo-cal-notes" class="hidden mzr-tip"></div>
                    <div id="photo-cal-items-list" class="mzr-stack"></div>
                    <div class="mzr-group"><div class="mzr-row"><span class="mzr-row-label">Toplam<small id="photo-cal-total-macros">P: 0g · K: 0g · Y: 0g</small></span><span id="photo-cal-total-kcal" class="mzr-row-value">0 kcal</span></div></div>
                    <p class="mzr-note">Fotoğraf yalnızca analiz için Google Gemini'ye gönderilir, saklanmaz.</p>
                    <div class="mzr-actions">
                        <button type="button" id="photo-cal-cancel-btn" class="mzr-btn mzr-secondary">Vazgeç</button>
                        <button type="button" id="photo-cal-save-btn" class="mzr-btn mzr-primary">Kaydet</button>
                    </div>
                </div>
            </div>
        </div>
    </div>
`);
