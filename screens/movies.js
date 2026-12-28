// Dizi ve film: ekranın ve pencerelerinin HTML'i. İşleyişi movies.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-movies" class="view hidden">
    <!-- Top App Bar -->
    <header class="page-bar">
            <h1>Kitap ve Dizi</h1>
            <button type="button" id="movie-add-btn" class="page-btn is-wide"><span class="material-symbols-rounded">add</span><span>Ekle</span></button>
        </header>
    <div class="mzr-seg view-tabs"><button type="button" data-sibling="view-books" class="" aria-pressed="false">Kitaplar</button><button type="button" data-sibling="view-movies" class="is-on" aria-pressed="true">Film ve Dizi</button></div>
    <main class="lib">
        <section id="movie-tools" class="lib-tools hidden">
            <div id="movie-type" class="mzr-seg" role="group" aria-label="Tür"><button type="button" data-type="all" class="is-on" aria-pressed="true">Tümü</button><button type="button" data-type="series" aria-pressed="false">Dizi</button><button type="button" data-type="movie" aria-pressed="false">Film</button></div>
            <div id="movie-search-box" class="mzr-search"><span class="material-symbols-rounded">search</span><input id="movie-search-input" type="search" enterkeyhint="search" autocomplete="off" placeholder="Listende ara" aria-label="Film ve dizi ara"></div>
        </section>

        <section id="movie-empty" class="mzr-card lib-empty hidden">
            <span class="mzr-icon text-blue"><span class="material-symbols-rounded">movie</span></span>
            <p>Henüz film ya da dizi eklemedin. Dizide kaldığın bölümü tek dokunuşla ilerletebilirsin.</p>
            <button type="button" id="movie-empty-add" class="mzr-btn mzr-primary">İlkini ekle</button>
        </section>

        <div id="movies-list" class="lib-lists"></div>
    </main>

</section>

    <div id="movie-add-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="movie-add-modal-title">
        <div id="movie-add-backdrop" class="mzr-scrim"></div>
        <div id="movie-add-modal-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="movie-add-modal-title">Yeni İçerik</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-field">
                    <label class="mzr-label" for="movie-add-title">İçerik Adı</label>
                    <input id="movie-add-title" type="text" class="mzr-input" placeholder="Örn: Inception">
                </div>
                <div class="mzr-field">
                    <span class="mzr-label">Tür</span>
                    <div class="mzr-seg">
                        <label><input type="radio" name="movie-add-type-radio" value="movie" class="movie-add-type-radio" checked><span>Film</span></label>
                        <label><input type="radio" name="movie-add-type-radio" value="series" class="movie-add-type-radio"><span>Dizi</span></label>
                    </div>
                </div>
                <div id="movie-add-series-fields" class="mzr-stack" style="display: none;">
                    <div class="mzr-cols" style="--n:2">
                        <div class="mzr-field">
                            <label class="mzr-label" for="movie-add-total-season">Toplam Sezon</label>
                            <input id="movie-add-total-season" type="number" class="mzr-input" placeholder="1" inputmode="numeric" min="1" value="1">
                        </div>
                        <div class="mzr-field">
                            <label class="mzr-label" for="movie-add-total-episode">Toplam Bölüm</label>
                            <input id="movie-add-total-episode" type="number" class="mzr-input" placeholder="1" inputmode="numeric" min="1" value="10">
                        </div>
                    </div>
                    <div class="mzr-cols" style="--n:2">
                        <div class="mzr-field">
                            <label class="mzr-label" for="movie-add-season">Şu Anki Sezon</label>
                            <input id="movie-add-season" type="number" class="mzr-input" placeholder="1" inputmode="numeric" min="1" value="1">
                        </div>
                        <div class="mzr-field">
                            <label class="mzr-label" for="movie-add-episode">Şu Anki Bölüm</label>
                            <input id="movie-add-episode" type="number" class="mzr-input" placeholder="1" inputmode="numeric" min="1" value="1">
                        </div>
                    </div>
                </div>
                <div class="mzr-field">
                    <span class="mzr-label">Durum</span>
                    <div class="mzr-seg">
                        <label><input type="radio" name="movie-add-status" value="watchlist"><span>İzlenecek</span></label>
                        <label><input type="radio" name="movie-add-status" value="watching" checked><span>İzliyorum</span></label>
                        <label><input type="radio" name="movie-add-status" value="completed"><span>Bitti</span></label>
                    </div>
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" id="movie-add-save" class="mzr-btn mzr-primary">Kaydet</button>
            </div>
        </div>
    </div>

    <div id="movie-edit-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="movie-edit-modal-title">
        <div id="movie-edit-backdrop" class="mzr-scrim"></div>
        <div id="movie-edit-modal-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="movie-edit-modal-title">İçeriği Düzenle</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-field">
                    <label class="mzr-label" for="movie-edit-title">İçerik Adı</label>
                    <input id="movie-edit-title" type="text" class="mzr-input" placeholder="Örn: Inception">
                </div>
                <div class="mzr-field">
                    <span class="mzr-label">Tür</span>
                    <div class="mzr-seg">
                        <label><input type="radio" name="movie-edit-type-radio" value="movie" class="movie-edit-type-radio"><span>Film</span></label>
                        <label><input type="radio" name="movie-edit-type-radio" value="series" class="movie-edit-type-radio"><span>Dizi</span></label>
                    </div>
                </div>
                <div id="movie-edit-series-fields" class="mzr-stack" style="display: none;">
                    <div class="mzr-cols" style="--n:2">
                        <div class="mzr-field">
                            <label class="mzr-label" for="movie-edit-total-season">Toplam Sezon</label>
                            <input id="movie-edit-total-season" type="number" class="mzr-input" placeholder="1" inputmode="numeric" min="1" value="1">
                        </div>
                        <div class="mzr-field">
                            <label class="mzr-label" for="movie-edit-total-episode">Toplam Bölüm</label>
                            <input id="movie-edit-total-episode" type="number" class="mzr-input" placeholder="1" inputmode="numeric" min="1" value="10">
                        </div>
                    </div>
                    <div class="mzr-cols" style="--n:2">
                        <div class="mzr-field">
                            <label class="mzr-label" for="movie-edit-season">Şu Anki Sezon</label>
                            <input id="movie-edit-season" type="number" class="mzr-input" placeholder="1" inputmode="numeric" min="1" value="1">
                        </div>
                        <div class="mzr-field">
                            <label class="mzr-label" for="movie-edit-episode">Şu Anki Bölüm</label>
                            <input id="movie-edit-episode" type="number" class="mzr-input" placeholder="1" inputmode="numeric" min="1" value="1">
                        </div>
                    </div>
                </div>
                <div class="mzr-field">
                    <span class="mzr-label">Durum</span>
                    <div class="mzr-seg">
                        <label><input type="radio" name="movie-edit-status" value="watchlist"><span>İzlenecek</span></label>
                        <label><input type="radio" name="movie-edit-status" value="watching"><span>İzliyorum</span></label>
                        <label><input type="radio" name="movie-edit-status" value="completed"><span>Bitti</span></label>
                    </div>
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" id="movie-edit-delete" class="mzr-btn mzr-danger-soft">Sil</button>
                <button type="button" id="movie-edit-save" class="mzr-btn mzr-primary">Güncelle</button>
            </div>
        </div>
    </div>
`);
