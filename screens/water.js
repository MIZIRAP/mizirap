// Su: ekranın ve pencerelerinin HTML'i. İşleyişi water.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
<section id="view-water" class="view hidden">
    <!-- Top App Bar -->
    <header class="page-bar">
            <h1>Su Takibi</h1>
            <button type="button" class="page-btn" onclick="document.getElementById('btn-edit-water-goal')?.click()" title="Su Hedefi" aria-label="Su Hedefi"><span class="material-symbols-rounded">settings</span></button>
        </header>

    <!-- Main Content Container -->
    <main class="flex-1 w-full max-w-md mx-auto px-container-padding pb-32 flex flex-col gap-section-margin pt-4">
        <!-- Circular Progress Section -->
        <div class="flex flex-col items-center justify-center relative">
            <div class="relative w-64 h-64 flex items-center justify-center rounded-full bg-page" style="background-color: var(--bg); box-shadow: var(--raised);">
                <svg class="absolute inset-0 w-full h-full" viewBox="0 0 120 120">
                    <defs>
                        <linearGradient id="neonGradientWater" x1="0%" x2="100%" y1="0%" y2="100%">
                            <stop offset="0%" style="stop-color:var(--neon-purple)"></stop>
                            <stop offset="50%" style="stop-color:var(--neon-blue)"></stop>
                            <stop offset="100%" style="stop-color:var(--neon-green)"></stop>
                        </linearGradient>
                    </defs>
                    <circle cx="60" cy="60" fill="transparent" r="50" style="stroke:var(--track)" stroke-width="8"></circle>
                    <circle id="water-prog-circle" cx="60" cy="60" fill="transparent" r="50" stroke="url(#neonGradientWater)" stroke-dasharray="314.159" stroke-dashoffset="314.159" stroke-linecap="round" stroke-width="8" style="transition: stroke-dashoffset 1.5s cubic-bezier(0.25, 1, 0.5, 1); transform: rotate(-90deg); transform-origin: 50% 50%;"></circle>
                </svg>
                <div class="flex flex-col items-center z-10">
                    <h2 id="water-current-amount" class="text-4xl font-bold text-ink">0</h2>
                    <p id="water-goal-text" class="text-sm text-ink-2">/ 2000 ml</p>
                </div>
            </div>
            <button id="btn-edit-water-goal" class="mt-8 px-8 py-3 rounded-full bg-page text-ink font-bold text-sm" style="background-color: var(--bg); box-shadow: var(--raised);">Günlük Hedef</button>
        </div>

        <!-- Quick Add Section -->
        <div class="flex flex-col gap-card-gap">
            <div class="grid grid-cols-3 gap-6">
                <button id="btn-water-250" class="flex flex-col items-center justify-center gap-3 py-6 rounded-2xl bg-page active:scale-95 transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);">
                    <span class="material-symbols-rounded text-blue text-3xl">local_drink</span>
                    <span class="text-xs font-bold text-ink">+250ml</span>
                </button>
                <button id="btn-water-500" class="flex flex-col items-center justify-center gap-3 py-6 rounded-2xl bg-page active:scale-95 transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);">
                    <span class="material-symbols-rounded text-purple text-3xl">water_bottle</span>
                    <span class="text-xs font-bold text-ink">+500ml</span>
                </button>
                <button id="btn-water-custom" class="flex flex-col items-center justify-center gap-3 py-6 rounded-2xl bg-page active:scale-95 transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);">
                    <span class="material-symbols-rounded text-green text-3xl">add</span>
                    <span class="text-xs font-bold text-ink">Özel</span>
                </button>
            </div>
        </div>

        <!-- Weekly Chart Section -->
        <div class="bg-card shadow-sm rounded-2xl p-6 flex flex-col gap-4" style="background-color: var(--bg); box-shadow: var(--raised); border: none;">
            <div class="flex justify-between items-end mb-2">
                <h3 class="text-h2 font-bold text-ink">Bu Hafta</h3>
                <span id="water-avg-text" class="text-xs font-bold text-ink-2 uppercase tracking-wider">Ort. 0ml</span>
            </div>
            <div id="water-chart-wrapper" class="h-40 flex items-end justify-between pt-4 pb-2 border-b border-sep">
                <!-- CHART BARS WILL BE INJECTED HERE -->
            </div>
        </div>


    <!-- History Log -->
        <div class="flex flex-col gap-4">
            <h3 class="text-h2 font-bold text-ink">Bugünün Kayıtları</h3>
            <div id="water-history-list" class="flex flex-col gap-4 py-4 px-2 -mx-2">
                <!-- HISTORY LOGS WILL BE INJECTED HERE -->
            </div>
        </div>
    </main>
</section>

    <div id="water-goal-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="water-goal-modal-title">
        <div id="water-goal-backdrop" class="mzr-scrim"></div>
        <div id="water-goal-modal-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="water-goal-modal-title">Günlük Su Hedefi</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-dial">
                    <button type="button" id="water-goal-minus" class="mzr-round" aria-label="Azalt"><span class="material-symbols-rounded">remove</span></button>
                    <div class="mzr-dial-value">
                        <span id="water-goal-amount-display" class="mzr-num">2000</span>
                        <span class="mzr-unit">ml</span>
                    </div>
                    <button type="button" id="water-goal-plus" class="mzr-round" aria-label="Artır"><span class="material-symbols-rounded">add</span></button>
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" id="water-goal-save" class="mzr-btn mzr-primary">Kaydet</button>
            </div>
        </div>
    </div>

    <div id="water-custom-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="water-custom-modal-title">
        <div id="water-custom-backdrop" class="mzr-scrim"></div>
        <div id="water-custom-modal-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="water-custom-modal-title">Özel Miktar</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-dial">
                    <button type="button" id="water-custom-minus" class="mzr-round" aria-label="Azalt"><span class="material-symbols-rounded">remove</span></button>
                    <div class="mzr-dial-value">
                        <input type="number" inputmode="numeric" id="water-custom-amount-display" class="mzr-num" value="250" aria-label="Miktar">
                        <span class="mzr-unit">ml</span>
                    </div>
                    <button type="button" id="water-custom-plus" class="mzr-round" aria-label="Artır"><span class="material-symbols-rounded">add</span></button>
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" id="water-custom-save" class="mzr-btn mzr-primary">Ekle</button>
            </div>
        </div>
    </div>
`);
