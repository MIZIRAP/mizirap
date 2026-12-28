// Oyunlar: oyun kutuları, oyun ekranı ve pencereleri. İşleyişi games.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-games" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar">
            <h1>Oyunlar</h1>
            <button type="button" class="page-btn" id="games-fx" aria-label="Ses ve titreşim" title="Ses ve titreşim"><span class="material-symbols-rounded">volume_up</span></button>
            <button type="button" class="page-btn is-wide gm-bank" id="games-bank" aria-label="Kumbara yükleniyor">
                <span class="material-symbols-rounded gm-coin-ic" aria-hidden="true">paid</span>
                <span class="gm-bank-val">…</span>
            </button>
        </header>
        <main class="w-full max-w-md mx-auto px-6 pt-2 pb-32">
            <div id="games-grid" class="grid grid-cols-2 gap-4 w-full gm-cards"></div>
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
            <div class="gm-info">
                <span id="game-info"></span>
                <span class="gm-info-right">
                    <button type="button" class="gm-bank-inline" id="game-bank" aria-label="Kumbara yükleniyor">
                        <span class="material-symbols-rounded gm-coin-ic" aria-hidden="true">paid</span>
                        <span class="gm-bank-val">…</span>
                    </button>
                    <span id="game-time"></span>
                    <button type="button" class="gm-bank-inline gm-fx-btn" id="game-fx" aria-label="Ses ve titreşim"><span class="material-symbols-rounded" aria-hidden="true">volume_up</span></button>
                </span>
            </div>
            <div id="game-board"></div>
        </div>
    </section>

    <div id="game-level-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="game-level-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="game-level-title"></h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body"><div id="game-level-list" class="mzr-group"></div></div>
        </div>
    </div>

    <div id="game-fx-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="game-fx-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="game-fx-title">Ses ve titreşim</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body">
                <div class="mzr-group">
                    <label class="mzr-row"><span class="mzr-row-label">Oyun sesleri</span><input type="checkbox" role="switch" id="fx-sound" class="mzr-switch"></label>
                    <label class="mzr-row"><span class="mzr-row-label">Titreşim</span><input type="checkbox" role="switch" id="fx-haptic" class="mzr-switch"></label>
                </div>
                <div id="fx-level" class="mzr-field"><span class="mzr-label">Ses düzeyi</span><div class="mzr-seg" role="group" aria-label="Ses düzeyi"><button type="button" data-volume="low">Kısık</button><button type="button" data-volume="mid">Normal</button><button type="button" data-volume="high">Yüksek</button></div></div>
                <p id="fx-note" class="mzr-note"></p>
            </div>
        </div>
    </div>

    <div id="game-end-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="game-end-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="game-end-title"></h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div id="game-end-body" class="mzr-body"></div>
            <div class="mzr-foot"><button type="button" id="game-end-back" class="mzr-btn mzr-secondary">Oyunlara dön</button><button type="button" id="game-end-next" class="mzr-btn mzr-primary"></button></div>
        </div>
    </div>
`);
