// Okuyucu: kitap okuma ekranı ve pencereleri. İşleyişi reader.js dosyasındadır.
import { mountScreen } from "../screen.js";

const sheet = (id, title, foot = '') => `
    <div id="${id}" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="${id}-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="${id}-title">${title}</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div id="${id}-body" class="mzr-body"></div>${foot}
        </div>
    </div>`;
const btn = (id, icon, label) => `<button type="button" class="page-btn" id="${id}" aria-label="${label}" title="${label}"><span class="material-symbols-rounded" aria-hidden="true">${icon}</span></button>`;

mountScreen(/* html */`
    <section id="view-reader" class="view hidden">
        <div class="rb" id="reader" data-tone="app">
            <header class="rb-bar"><h1 id="reader-title"></h1>${btn('reader-list', 'menu_book', 'İçindekiler ve altını çizdiklerim')}${btn('reader-look', 'tune', 'Görünüm')}${btn('reader-exit', 'close', 'Kitaptan çık')}</header>
            <div class="rb-scroll" id="reader-scroll" tabindex="0"><div id="reader-body"></div></div>
            <div class="rb-pick hidden" id="reader-pick" role="toolbar" aria-label="Seçilen yazı">
                <button type="button" data-pick="mark"><span class="material-symbols-rounded" aria-hidden="true">edit</span>Altını çiz</button>
                <button type="button" data-pick="note"><span class="material-symbols-rounded" aria-hidden="true">edit_note</span>Not al</button>
                <button type="button" data-pick="word"><span class="material-symbols-rounded" aria-hidden="true">translate</span>Anlamı</button>
            </div>
            <footer class="rb-foot">
                <button type="button" class="page-btn" id="reader-prev" aria-label="Önceki"><span class="material-symbols-rounded" aria-hidden="true">chevron_left</span></button>
                <div><input type="range" id="reader-range" min="0" max="1000" value="0" aria-label="Kitaptaki yer"><span id="reader-place" aria-live="off"></span></div>
                <button type="button" class="page-btn" id="reader-next" aria-label="Sonraki"><span class="material-symbols-rounded" aria-hidden="true">chevron_right</span></button>
            </footer>
        </div>
    </section>
    ${sheet('reader-list-modal', 'Kitap')}
    ${sheet('reader-look-modal', 'Görünüm')}
    ${sheet('reader-mark-modal', 'Altını çizdiğin yer', '<div class="mzr-foot"><button type="button" class="mzr-btn mzr-danger-soft" id="reader-mark-delete">Sil</button><button type="button" class="mzr-btn mzr-primary" id="reader-mark-save">Kaydet</button></div>')}
    ${sheet('reader-word-modal', 'Kelime')}
`);
