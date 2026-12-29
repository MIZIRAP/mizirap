// İngilizce: program ekranı, ders ekranı, ayarlar ve kelime penceresi. İşleyişi english.js dosyasındadır.
import { mountScreen } from "../screen.js";

const sheet = (id, title) => `
    <div id="${id}" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="${id}-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="${id}-title">${title}</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div id="${id}-body" class="mzr-body"></div>
        </div>
    </div>`;

mountScreen(/* html */`
    <section id="view-english" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar">
            <button type="button" class="page-btn hidden" id="english-back" aria-label="Geri" title="Geri"><span class="material-symbols-rounded">arrow_back</span></button>
            <h1 id="english-title">Öğrenme</h1>
            <button type="button" class="page-btn" id="english-settings" aria-label="Hedef ve düzey" title="Hedef ve düzey"><span class="material-symbols-rounded">tune</span></button>
        </header>
        <div class="mzr-seg view-tabs" id="english-tabs"><button type="button" data-sibling="view-english" class="is-on" aria-pressed="true">İngilizce</button><button type="button" data-sibling="view-reading" class="" aria-pressed="false">Hızlı Okuma</button><button type="button" data-sibling="view-tasks" aria-pressed="false">Ödevler</button></div>
        <main id="english-home" class="w-full max-w-md mx-auto px-6 pt-2 pb-32"></main>
    </section>

    <section id="view-english-play" class="view hidden bg-page text-ink">
        <div class="rd-play en-play">
            <header class="page-bar">
                <h1 id="english-play-title"></h1>
                <button type="button" class="page-btn" id="english-exit" aria-label="Dersten çık" title="Dersten çık"><span class="material-symbols-rounded">close</span></button>
            </header>
            <div class="en-bar"><i id="english-bar"></i></div>
            <div id="english-stage"></div>
        </div>
    </section>
    ${sheet('english-settings-modal', 'Hedef ve düzey')}
    ${sheet('english-word-modal', 'Kelime')}
`);
