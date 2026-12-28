// Alışveriş: liste, market fiyatları ve kampanyalar tek ekranda, üç sekmede. İşleyişi shopping.js (Listem) ve market.js (öbür ikisi) dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-shopping" class="view hidden bg-page text-ink min-h-[100dvh] pb-[128px]">
<!-- Top App Bar -->
<header class="page-bar">
            <h1>Alışveriş</h1>
            <button type="button" class="page-btn" id="clear-shopping-btn" aria-label="Listeyi temizle"><span class="material-symbols-rounded">delete</span></button>
        </header>
<!-- Main Content Container -->
<main class="w-full max-w-md mx-auto px-6 flex flex-col gap-6 pt-2">
    <div class="mzr-seg" id="shop-tabs">
        <button type="button" class="is-on" data-tab="list" aria-pressed="true">Listem</button>
        <button type="button" data-tab="prices" aria-pressed="false">Ürünler</button>
        <button type="button" data-tab="deals" aria-pressed="false">Kampanyalar</button>
    </div>

    <!-- Listem -->
    <div id="shop-list" class="flex flex-col gap-8">

    <!-- Quick Add Section -->
    <section class="flex flex-col gap-4">
        <form id="shopping-form" class="mzr-search is-add">
            <button type="submit" aria-label="Listeye ekle" class="flex items-center justify-center w-10 h-10 shrink-0 rounded-full bg-page active:scale-95 transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);">
                <span class="material-symbols-rounded text-green text-[16px]">add</span>
            </button>
            <input id="shopping-input" type="text" placeholder="Ürün ekle" class="bg-transparent border-none outline-none font-[400] text-[14px] leading-[18px] text-ink w-full focus:ring-0 px-3 h-[36px]">
        </form>
    </section>

    <!-- Empty Hint (Shown only after load when list is empty) -->
    <div id="shopping-empty-hint" class="hidden p-5 rounded-2xl bg-page text-center text-xs font-medium text-ink-2" style="box-shadow: var(--inset);">Alışveriş listen boş. Yukarıdan ilk ürününü ekle.</div>

    <!-- History Log -->
    <section class="flex flex-col gap-4">
        <h3 class="font-[700] text-[20px] leading-[28px] text-ink">Alınacaklar</h3>
        <div class="flex flex-col gap-4 w-full" id="active-shopping-list">
            <!-- Dynamic -->
            <div class="flex justify-center items-center py-8"><div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue"></div></div>
        </div>
    </section>

    <!-- Tamamlananlar -->
    <section class="flex flex-col gap-4 mt-4">
        <h3 class="font-[700] text-[20px] leading-[28px] text-ink">Tamamlananlar</h3>
        <div class="flex flex-col gap-4 w-full" id="completed-shopping-list">
            <!-- Dynamic -->
        </div>
    </section>
    </div>

    <!-- Ürünler ve Kampanyalar (market.js) -->
    <div id="shop-market" class="hidden">
        <label class="mzr-search"><span class="material-symbols-rounded" aria-hidden="true">search</span><input id="market-search" type="search" placeholder="Ürün ara" aria-label="Ürün ara" autocomplete="off"></label>
        <button type="button" id="market-place" class="mk-place"><span class="material-symbols-rounded" aria-hidden="true">location_on</span><span id="market-place-name">Şube konumu</span><b>Değiştir</b></button>
        <div class="mzr-chips is-scroll" id="market-filters"></div>
        <div id="market-list" aria-live="polite"><div class="mk-empty"><div class="mzr-spinner"></div></div></div>
        <p class="mzr-note" id="market-info"></p>
    </div>
</main>
</section>
`);
