// Oyunlar: hikâye ekranı, oyun ekranı ve pencereleri. İşleyişi games.js ve games-play.js dosyalarındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-games" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar"><h1>Oyunlar</h1></header>
        <main class="w-full max-w-md mx-auto px-6 pt-2 pb-32 st-main">
            <section class="gm-story">
                <div id="games-scene" class="gm-scene"></div>
                <div class="gm-story-body">
                    <h2 class="text-h2">Kırlangıç Feneri</h2>
                    <p id="games-status" class="mzr-text"></p>
                    <div class="gm-bar"><i id="games-bar"></i></div>
                    <button type="button" id="games-continue" class="mzr-btn mzr-primary"></button>
                </div>
            </section>
            <div id="games-chapters" class="st-list"></div>
            <h2 class="text-h2">Serbest oyun</h2>
            <div class="mzr-group">
                <button type="button" class="mzr-row mzr-row-btn gm-stage" data-free="sudoku"><span class="mzr-icon text-blue"><span class="material-symbols-rounded">grid_on</span></span><span class="mzr-row-label">Sudoku<small id="games-free-sudoku"></small></span><span class="material-symbols-rounded gm-go">chevron_right</span></button>
                <button type="button" class="mzr-row mzr-row-btn gm-stage" data-free="mines"><span class="mzr-icon text-red"><span class="material-symbols-rounded">flag</span></span><span class="mzr-row-label">Mayın Tarlası<small id="games-free-mines"></small></span><span class="material-symbols-rounded gm-go">chevron_right</span></button>
            </div>
        </main>
    </section>

    <section id="view-game" class="view hidden bg-page text-ink">
        <div class="gm-play">
            <header class="page-bar">
                <h1 id="game-title"></h1>
                <button type="button" class="page-btn" id="game-help" aria-label="Nasıl oynanır?" title="Nasıl oynanır?"><span class="material-symbols-rounded">info</span></button>
                <button type="button" class="page-btn" id="game-restart" aria-label="Baştan başla" title="Baştan başla"><span class="material-symbols-rounded">restart_alt</span></button>
                <button type="button" class="page-btn" id="game-exit" aria-label="Oyundan çık" title="Oyundan çık"><span class="material-symbols-rounded">close</span></button>
            </header>
            <div class="gm-info"><span id="game-info"></span><span id="game-time"></span></div>
            <div id="game-board"></div>
        </div>
    </section>

    <div id="game-stage-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="game-stage-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><div class="mzr-titles"><h2 id="game-stage-title"></h2><p id="game-stage-sub"></p></div><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div id="game-stage-body" class="mzr-body"></div>
            <div class="mzr-foot"><button type="button" id="game-stage-start" class="mzr-btn mzr-primary"></button></div>
        </div>
    </div>

    <div id="game-level-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="game-level-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="game-level-title"></h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body"><div id="game-level-list" class="mzr-group"></div></div>
        </div>
    </div>

    <div id="game-end-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="game-end-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="game-end-title"></h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div id="game-end-body" class="mzr-body"></div>
            <div class="mzr-foot"><button type="button" id="game-end-back" class="mzr-btn mzr-secondary"></button><button type="button" id="game-end-next" class="mzr-btn mzr-primary"></button></div>
        </div>
    </div>
`);
