// Market pencereleri: fiyat karşılaştırma ve şube konumu. Sekmelerin HTML'i screens/shopping.js, işleyişi market.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <div id="market-compare-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="market-compare-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="market-compare-title"></h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body" id="market-compare-body"></div>
        </div>
    </div>
    <div id="market-place-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="market-place-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="market-place-title">Hangi şubelerin fiyatı?</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <label class="mzr-search"><span class="material-symbols-rounded" aria-hidden="true">search</span><input id="market-place-search" type="search" placeholder="Mahalle, semt ya da ilçe" aria-label="Yer ara" autocomplete="off"></label>
            <div class="mzr-body" id="market-place-body" aria-live="polite"></div>
        </div>
    </div>
`);
