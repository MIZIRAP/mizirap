// Uygulama içi arama: ekranın HTML'i. İşleyişi search.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-search" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar"><h1>Ara</h1></header>
        <main class="lib">
            <div class="mzr-search"><span class="material-symbols-rounded" aria-hidden="true">search</span><input id="search-input" type="search" placeholder="Kitap, harcama, besin, not..." aria-label="Uygulamada ara" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" maxlength="60"></div>
            <div id="search-results" class="lib-lists" aria-live="polite"></div>
        </main>
    </section>
`);
