// Hızlı okuma: program ekranı, egzersiz ekranı ve teknikler penceresi. İşleyişi reading.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-reading" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar">
            <h1>Hızlı Okuma</h1>
            <button type="button" class="page-btn" id="reading-info" aria-label="Teknikler ve kaynaklar" title="Teknikler ve kaynaklar"><span class="material-symbols-rounded">info</span></button>
        </header>
        <main id="reading-home" class="w-full max-w-md mx-auto px-6 pt-2 pb-32"></main>
    </section>

    <section id="view-reading-session" class="view hidden bg-page text-ink">
        <div class="rd-play">
            <header class="page-bar">
                <h1 id="reading-title"></h1>
                <button type="button" class="page-btn" id="reading-exit" aria-label="Egzersizden çık" title="Egzersizden çık"><span class="material-symbols-rounded">close</span></button>
            </header>
            <div id="reading-stage"></div>
        </div>
    </section>

    <div id="reading-info-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="reading-info-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="reading-info-title">Teknikler ve kaynaklar</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div id="reading-info-body" class="mzr-body"></div>
        </div>
    </div>
`);
