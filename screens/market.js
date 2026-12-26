// Market: kampanyalar, fiyat karşılaştırma ve karşılaştırma penceresi. İşleyişi market.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-market" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar"><h1>Market</h1></header>
        <main class="mk-main">
            <div class="mzr-seg" id="market-tabs">
                <button type="button" class="is-on" data-tab="deals" aria-pressed="true">Kampanyalar</button>
                <button type="button" data-tab="prices" aria-pressed="false">Fiyat karşılaştır</button>
            </div>
            <label class="mzr-search"><span class="material-symbols-rounded" aria-hidden="true">search</span><input id="market-search" type="search" placeholder="Ürün ara" aria-label="Ürün ara" autocomplete="off"></label>
            <div class="mzr-chips is-scroll" id="market-filters"></div>
            <div id="market-list" aria-live="polite"></div>
            <p class="mzr-note" id="market-info"></p>
        </main>
    </section>

    <div id="market-compare-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="market-compare-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="market-compare-title"></h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body" id="market-compare-body"></div>
        </div>
    </div>
`);
