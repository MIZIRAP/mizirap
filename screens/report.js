// Aylık Karne: ekranın HTML'i. İşleyişi report.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-report" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar"><h1>Aylık Karne</h1></header>
        <div class="rp-month"><button type="button" class="mzr-round" id="report-prev" aria-label="Önceki ay"><span class="material-symbols-rounded">chevron_left</span></button><h2 id="report-title" aria-live="polite"></h2><button type="button" class="mzr-round" id="report-next" aria-label="Sonraki ay"><span class="material-symbols-rounded">chevron_right</span></button></div>
        <main class="lib rp-main" id="report-main"></main>
    </section>
`);
