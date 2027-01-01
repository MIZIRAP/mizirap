// Sakladıkların: ekranın ve penceresinin HTML'i. İşleyişi stash.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-stash" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar"><h1>Sakladıkların</h1><button type="button" class="page-btn" id="stash-add" aria-label="Yeni kayıt" title="Yeni kayıt"><span class="material-symbols-rounded">add</span></button></header>
        <main class="day" id="stash-main">
            <section class="day-stage stash-stage"><p id="stash-count" aria-hidden="true"></p><p id="stash-line" aria-live="polite"></p></section>
            <div class="day-sheet">
                <div id="stash-tini" class="tini-host is-none" aria-hidden="true"></div>
                <button type="button" id="stash-tap" aria-label="Tını'ya dokun"></button>
                <div id="stash-find" class="hidden">
                    <div class="mzr-search"><span class="material-symbols-rounded" aria-hidden="true">search</span><input id="stash-search" type="search" placeholder="Sakladıklarında ara" aria-label="Sakladıklarında ara" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" maxlength="60"></div>
                    <div id="stash-filters" class="mzr-chips is-scroll"><button type="button" class="mzr-chip" data-filter="all">Tümü</button><button type="button" class="mzr-chip" data-filter="note">Notlar</button><button type="button" class="mzr-chip" data-filter="link">Bağlantılar</button><button type="button" class="mzr-chip" data-filter="secret">Gizliler</button></div>
                </div>
                <div id="stash-board"></div>
            </div>
        </main>
    </section>

    <div id="stash-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="stash-modal-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="stash-modal-title">Yeni Kayıt</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body mzr-stack">
                <div class="mzr-field"><label class="mzr-label" for="stash-text">Ne saklayayım?</label><textarea id="stash-text" class="mzr-input mzr-area" rows="4" maxlength="4000" placeholder="Örn. Kütüphane wifi adı, bir bağlantı, bir fikir"></textarea></div>
                <div class="mzr-field"><label class="mzr-label" for="stash-title">Başlık (istersen)</label><input id="stash-title" class="mzr-input" maxlength="80" placeholder="Örn. Kütüphane wifi" autocomplete="off"></div>
                <div class="mzr-group"><label class="mzr-row"><span class="mzr-row-label">Gizli<small>Kapalı görünür, asistan okuyamaz. Ayrıca şifrelenmez, banka şifresi yazma</small></span><input type="checkbox" role="switch" id="stash-secret" class="mzr-switch"></label></div>
            </div>
            <div class="mzr-foot"><button type="button" id="stash-delete" class="mzr-btn mzr-danger-soft hidden">Sil</button><button type="button" id="stash-save" class="mzr-btn mzr-primary">Kaydet</button></div>
        </div>
    </div>
`);
