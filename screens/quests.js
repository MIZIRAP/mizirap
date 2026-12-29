// Günlük Görevler: ekranın ve penceresinin HTML'i. İşleyişi quests.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-quests" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar">
            <h1>Günlük Görevler</h1>
            <button type="button" class="page-btn" id="quests-edit" aria-label="Görevleri seç" title="Görevleri seç"><span class="material-symbols-rounded">tune</span></button>
        </header>
        <main class="lib" id="quests-main"></main>
    </section>

    <div id="quests-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="quests-modal-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="quests-modal-title">Görevleri Seç</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body" id="quests-settings"></div>
            <div class="mzr-foot"><button type="button" id="quests-save" class="mzr-btn mzr-primary">Kaydet</button></div>
        </div>
    </div>
`);
