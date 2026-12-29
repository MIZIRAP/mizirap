// Geçmiş: ekranın ve pencerelerinin HTML'i. İşleyişi history.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-history" class="view hidden bg-page text-ink font-sans antialiased min-h-[100dvh] pb-32">
        <!-- Top App Bar -->
        <header class="page-bar">
            <h1>Geçmiş</h1>
        </header>

        <main class="px-6 flex flex-col gap-4 max-w-md mx-auto mt-4">

            <button type="button" class="mzr-group lib-row lib-main is-hit nav-tab" data-target="view-report"><span class="mzr-icon text-purple"><span class="material-symbols-rounded">monitoring</span></span><span class="lib-text"><b>Aylık Karne</b><small>Bu ayı geçen ayla karşılaştır</small></span><span class="material-symbols-rounded text-ink-2">chevron_right</span></button>

            <!-- Dinamik İçerik Buraya Gelecek -->
            <div id="history-cards-container" class="flex flex-col gap-4">
                <div class="text-center text-ink-2 mt-10">Yükleniyor...</div>
            </div>
        </main>
    </section>
`);
