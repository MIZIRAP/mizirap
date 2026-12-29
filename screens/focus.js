// Odak Sayacı: ekranın HTML'i. İşleyişi focus.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-focus" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar"><h1>Odak Sayacı</h1></header>
        <main class="lib" id="focus-main"></main>
    </section>
`);
