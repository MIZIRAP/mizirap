// Dostlar: ekranın ve penceresinin HTML'i. İşleyişi pals.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-pals" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar"><h1>Dostlar</h1></header>
        <main class="lib" id="pals-main">
            <section class="pal-stage" aria-label="Dostun">
                <div class="pal-head"><h2 id="pal-name"></h2><button type="button" id="pal-rename" aria-label="Adını değiştir"><span class="material-symbols-rounded">edit</span></button><p id="pal-mood" role="status"></p></div>
                <button type="button" id="pal-box" class="tini-host is-none" aria-label="Dostunu sev"></button>
                <div id="pal-hearts" aria-hidden="true"></div>
            </section>
            <section id="pal-panel"></section>
            <section id="pal-quests"></section>
            <section id="pal-list"></section>
        </main>
    </section>

    <div id="pal-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="pal-modal-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="pal-modal-title"></h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body" id="pal-form"></div>
            <div class="mzr-foot"><button type="button" id="pal-save" class="mzr-btn mzr-primary">Kaydet</button></div>
        </div>
    </div>
`);
