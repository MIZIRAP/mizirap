// Gün: ekranın HTML'i. İşleyişi day.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-day" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar"><h1>Gün</h1><button type="button" class="page-btn" id="day-add" aria-label="Bu güne hatırlatıcı ekle" title="Hatırlatıcı ekle"><span class="material-symbols-rounded">add</span></button></header>
        <main class="day" id="day-main">
            <section class="day-stage" aria-live="polite">
                <p id="day-number" aria-hidden="true"></p>
                <p id="day-name"></p>
                <p id="day-line"></p>
            </section>
            <div class="day-sheet">
                <div id="day-tini" class="tini-host is-none" aria-hidden="true"></div>
                <button type="button" id="day-tap" aria-label="Tını'ya dokun"></button>
                <nav class="day-week" aria-label="Haftanın günleri">
                    <button type="button" data-shift="-7" aria-label="Önceki hafta"><span class="material-symbols-rounded">chevron_left</span></button>
                    <div id="day-days"></div>
                    <button type="button" data-shift="7" aria-label="Sonraki hafta"><span class="material-symbols-rounded">chevron_right</span></button>
                </nav>
                <div id="day-list"></div>
            </div>
        </main>
    </section>
`);
