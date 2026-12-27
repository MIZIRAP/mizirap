// Alışveriş: ekranın ve pencerelerinin HTML'i. İşleyişi shopping.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-shopping" class="view hidden bg-page text-ink min-h-[100dvh] pb-[128px]">
<!-- Top App Bar -->
<header class="page-bar">
            <h1>Alışveriş Listesi</h1>
            <button type="button" class="page-btn nav-tab" data-target="view-market" aria-label="Market fiyatları ve kampanyalar" title="Market"><span class="material-symbols-rounded">storefront</span></button>
            <button type="button" class="page-btn" id="clear-shopping-btn" aria-label="Listeyi temizle"><span class="material-symbols-rounded">delete</span></button>
        </header>
<!-- Main Content Container -->
<main class="w-full max-w-md mx-auto px-6 flex flex-col gap-8 pt-4">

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
</main>
</section>
`);
