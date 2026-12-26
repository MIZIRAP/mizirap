// Esneme ve fizyoterapi: ekranın ve pencerelerinin HTML'i. İşleyişi stretch.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-stretch" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar">
            <h1>Esneme</h1>
            <button type="button" class="page-btn" id="stretch-add" aria-label="Yeni seans"><span class="material-symbols-rounded">add</span></button>
        </header>

        <main class="w-full max-w-md mx-auto px-6 pt-2 pb-32 st-main">
            <div id="stretch-tabs" class="mzr-seg" role="tablist" aria-label="Esneme bölümleri">
                <button type="button" role="tab" data-tab="routines">Seanslar</button>
                <button type="button" role="tab" data-tab="moves">Hareketler</button>
                <button type="button" role="tab" data-tab="physio">Fizyoterapi</button>
            </div>
            <div id="stretch-panel-routines" class="st-panel">
                <button type="button" id="stretch-resume" class="st-card st-resume hidden"><span class="mzr-icon text-green"><span class="material-symbols-rounded">play_arrow</span></span><span class="st-card-text"><strong></strong><small>Kaldığın yerden devam et</small></span></button>
                <div id="stretch-week" class="st-week" aria-label="Son 7 gün"></div>
                <h2 class="st-title">Seanslarım</h2>
                <div id="stretch-own" class="st-list"></div>
                <h2 class="st-title">Hazır seanslar</h2>
                <div id="stretch-presets" class="st-list"></div>
            </div>
            <div id="stretch-panel-moves" class="st-panel hidden">
                <div class="mzr-search"><span class="material-symbols-rounded">search</span><input type="search" id="stretch-search" placeholder="Hareket ara" aria-label="Hareket ara" autocomplete="off"></div>
                <div id="stretch-areas" class="mzr-chips is-scroll"></div>
                <div id="stretch-move-list" class="mzr-group"></div>
            </div>
            <div id="stretch-panel-physio" class="st-panel hidden">
                <p class="mzr-note st-hint">Bölgeni seç, ağrını puanla; aşamayı ve dozu ağrına göre öneririm. Her programın başında doktora gitmen gereken durumlar yazar.</p>
                <div id="stretch-programs" class="st-list"></div>
            </div>
        </main>
    </section>

    <section id="view-stretch-player" class="view hidden bg-page text-ink">
        <div class="st-player">
            <div class="st-player-top">
                <button type="button" id="st-play-close" class="mzr-round" aria-label="Seansı kapat"><span class="material-symbols-rounded">close</span></button>
                <strong id="st-play-count">1 / 1</strong>
                <button type="button" id="st-play-voice" class="mzr-round" aria-label="Sesli anlatım"><span class="material-symbols-rounded">volume_up</span></button>
            </div>
            <div class="st-dial">
                <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="st-ring-bed" cx="60" cy="60" r="54"/><circle id="st-play-ring" class="st-ring" cx="60" cy="60" r="54"/></svg>
                <div id="st-play-fig" class="st-dial-fig"></div>
            </div>
            <div class="st-player-text">
                <p id="st-play-side" class="mzr-note"></p>
                <h1 id="st-play-name"></h1>
                <p class="st-clock"><strong id="st-play-time">0</strong> <span id="st-play-unit"></span></p>
                <p id="st-play-tip" class="mzr-text"></p>
                <button type="button" id="st-play-info" class="mzr-link">Nasıl yapılır?</button>
            </div>
            <div class="st-player-acts">
                <button type="button" id="st-play-prev" class="mzr-round" aria-label="Önceki"><span class="material-symbols-rounded">skip_previous</span></button>
                <button type="button" id="st-play-toggle" class="mzr-primary st-toggle" aria-label="Duraklat"><span class="material-symbols-rounded">pause</span></button>
                <button type="button" id="st-play-skip" class="mzr-round" aria-label="Sonraki"><span class="material-symbols-rounded">skip_next</span></button>
            </div>
            <p id="st-play-next" class="mzr-note mzr-center"></p>
        </div>
    </section>

    <div id="stretch-detail-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="stretch-detail-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="stretch-detail-title"></h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body mzr-stack" id="stretch-detail-body"></div>
            <div class="mzr-foot" id="stretch-detail-foot"></div>
        </div>
    </div>

    <div id="stretch-edit-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="stretch-edit-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="stretch-edit-title">Yeni Seans</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body mzr-stack">
                <div class="mzr-field"><label class="mzr-label" for="stretch-edit-name">Seans adı</label><input id="stretch-edit-name" class="mzr-input" maxlength="60" placeholder="Örn: Akşam esnemesi" autocomplete="off"></div>
                <p id="stretch-edit-total" class="mzr-note"></p>
                <div id="stretch-edit-list" class="st-list"></div>
                <button type="button" id="stretch-edit-add" class="mzr-btn mzr-secondary st-wide"><span class="material-symbols-rounded">add</span> Hareket ekle</button>
            </div>
            <div class="mzr-foot"><button type="button" id="stretch-edit-save" class="mzr-btn mzr-primary">Kaydet</button></div>
        </div>
    </div>

    <div id="stretch-pick-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="stretch-pick-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="stretch-pick-title">Hareket Seç</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body mzr-stack">
                <div class="mzr-search"><span class="material-symbols-rounded">search</span><input type="search" id="stretch-pick-search" placeholder="Hareket ara" aria-label="Hareket ara" autocomplete="off"></div>
                <div id="stretch-pick-areas" class="mzr-chips is-scroll"></div>
                <div id="stretch-pick-list" class="mzr-group st-pick"></div>
            </div>
            <div class="mzr-foot"><button type="button" id="stretch-pick-done" class="mzr-btn mzr-primary">Tamam</button></div>
        </div>
    </div>

    <div id="stretch-info-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="stretch-info-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="stretch-info-title"></h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body mzr-stack" id="stretch-info-body"></div>
        </div>
    </div>

    <div id="stretch-done-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="stretch-done-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="stretch-done-title">Eline sağlık</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body mzr-stack" id="stretch-done-body"></div>
            <div class="mzr-foot"><button type="button" id="stretch-done-ok" class="mzr-btn mzr-primary">Bitti</button></div>
        </div>
    </div>
`);
