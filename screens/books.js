// Kitaplar: ekranın ve pencerelerinin HTML'i. İşleyişi books.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-books" class="view hidden">
        <!-- Top App Bar -->
        <header class="page-bar">
            <h1>Kitap ve Dizi</h1>
            <button type="button" id="book-add-btn" class="page-btn is-wide"><span class="material-symbols-rounded">add</span><span>Ekle</span></button>
        </header>

        <div class="mzr-seg view-tabs"><button type="button" data-sibling="view-books" class="is-on" aria-pressed="true">Kitaplar</button><button type="button" data-sibling="view-movies" class="" aria-pressed="false">Film ve Dizi</button></div>
        <main class="lib">
            <!-- Okuduğum kitap -->
            <section id="book-active" class="mzr-card lib-now hidden" aria-labelledby="book-active-title">
                <div class="lib-top">
                    <div class="lib-ring" aria-hidden="true">
                        <svg viewBox="0 0 120 120"><circle class="lib-ring-bed" cx="60" cy="60" r="50"></circle><circle id="book-progress-circle" cx="60" cy="60" r="50" stroke-dasharray="314.159" stroke-dashoffset="314.159"></circle></svg>
                        <b id="book-active-percent"></b>
                    </div>
                    <div class="lib-text"><h2 id="book-active-title"></h2><p id="book-active-author"></p></div>
                    <button type="button" id="book-active-edit" class="page-btn" aria-label="Kitabı düzenle"><span class="material-symbols-rounded">edit</span></button>
                </div>
                <div class="lib-pages">
                    <button type="button" id="book-active-minus" class="mzr-round" aria-label="Sayfayı azalt"><span class="material-symbols-rounded">remove</span></button>
                    <div><input id="book-active-pages" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" maxlength="5" value="0" aria-label="Kaldığın sayfa"><span id="book-active-total"></span></div>
                    <button type="button" id="book-active-plus" class="mzr-round" aria-label="Sayfayı artır"><span class="material-symbols-rounded">add</span></button>
                </div>
                <button type="button" id="book-read-btn" class="mzr-btn mzr-primary hidden"></button>
                <div id="book-card-file" class="lib-file hidden"></div>
            </section>

            <section id="book-empty" class="mzr-card lib-empty hidden">
                <span class="mzr-icon text-blue"><span class="material-symbols-rounded">auto_stories</span></span>
                <p>Henüz kitap eklemedin. Bir PDF ya da EPUB seçip burada okuyabilir, basılı kitabının sayfasını da takip edebilirsin.</p>
                <button type="button" id="book-empty-add" class="mzr-btn mzr-primary">İlk kitabını ekle</button>
            </section>

            <section id="book-stats" class="hidden"></section>

            <!-- Okuyucuda altı çizilenler (karttaki kitap) -->
            <section id="book-marks" class="hidden">
                <h2>Altını Çizdiklerim</h2>
                <div id="book-marks-list" class="mzr-group"></div>
                <button type="button" id="book-marks-more" class="mzr-link hidden"></button>
            </section>

            <div id="books-list" class="lib-lists"></div>
            <input id="book-file-input" type="file" accept=".pdf,.epub,application/pdf,application/epub+zip" class="hidden" aria-hidden="true" tabindex="-1">
        </main>
    </section>

    <div id="book-add-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="book-add-modal-title">
        <div id="book-add-backdrop" class="mzr-scrim"></div>
        <div id="book-add-modal-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="book-add-modal-title">Yeni Kitap</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div id="book-add-file" class="lib-file is-field"></div>
                <div class="mzr-field">
                    <label class="mzr-label" for="book-add-title">Kitap adı</label>
                    <input id="book-add-title" type="text" class="mzr-input" placeholder="Örn. Suç ve Ceza">
                </div>
                <div class="mzr-cols" style="grid-template-columns: 2fr 1fr">
                    <div class="mzr-field">
                        <label class="mzr-label" for="book-add-author">Yazar</label>
                        <input id="book-add-author" type="text" class="mzr-input" placeholder="Dostoyevski">
                    </div>
                    <div class="mzr-field">
                        <label class="mzr-label" for="book-add-pages">Sayfa</label>
                        <input id="book-add-pages" type="number" class="mzr-input" placeholder="350" inputmode="numeric">
                    </div>
                </div>
                <div class="mzr-field">
                    <span class="mzr-label">Durum</span>
                    <div class="mzr-seg">
                        <label><input type="radio" name="book-add-status" value="to_read" class="book-add-status-radio" checked><span>Okunacak</span></label>
                        <label><input type="radio" name="book-add-status" value="reading" class="book-add-status-radio"><span>Okuyorum</span></label>
                        <label><input type="radio" name="book-add-status" value="finished" class="book-add-status-radio"><span>Bitti</span></label>
                    </div>
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" id="book-add-save" class="mzr-btn mzr-primary">Kaydet</button>
            </div>
        </div>
    </div>

    <div id="book-edit-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="book-edit-modal-title">
        <div id="book-edit-backdrop" class="mzr-scrim"></div>
        <div id="book-edit-modal-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="book-edit-modal-title">Kitabı Düzenle</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-field">
                    <label class="mzr-label" for="book-edit-title">Kitap adı</label>
                    <input id="book-edit-title" type="text" class="mzr-input" placeholder="Örn. Suç ve Ceza">
                </div>
                <div class="mzr-cols" style="grid-template-columns: 2fr 1fr">
                    <div class="mzr-field">
                        <label class="mzr-label" for="book-edit-author">Yazar</label>
                        <input id="book-edit-author" type="text" class="mzr-input" placeholder="Dostoyevski">
                    </div>
                    <div class="mzr-field">
                        <label class="mzr-label" for="book-edit-pages">Sayfa</label>
                        <input id="book-edit-pages" type="number" class="mzr-input" placeholder="350" inputmode="numeric">
                    </div>
                </div>
                <div class="mzr-field">
                    <span class="mzr-label">Durum</span>
                    <div class="mzr-seg">
                        <label><input type="radio" name="book-edit-status" value="to_read" class="book-edit-status-radio"><span>Okunacak</span></label>
                        <label><input type="radio" name="book-edit-status" value="reading" class="book-edit-status-radio"><span>Okuyorum</span></label>
                        <label><input type="radio" name="book-edit-status" value="finished" class="book-edit-status-radio"><span>Bitti</span></label>
                    </div>
                </div>
                <div class="mzr-field">
                    <span class="mzr-label">Kitap dosyası</span>
                    <div id="book-edit-file" class="lib-file is-field"></div>
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" id="book-edit-delete" class="mzr-btn mzr-danger-soft">Kitabı sil</button>
                <button type="button" id="book-edit-save" class="mzr-btn mzr-primary">Güncelle</button>
            </div>
        </div>
    </div>
`);
