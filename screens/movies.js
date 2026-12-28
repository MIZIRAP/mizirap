// Dizi ve film: ekranın ve pencerelerinin HTML'i. İşleyişi movies.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-movies" class="view hidden">
    <!-- Top App Bar -->
    <header class="page-bar">
            <h1>Kitap ve Dizi</h1>
            <button type="button" class="page-btn nav-tab" data-target="view-profile" title="Ayarlar" aria-label="Ayarlar"><span class="material-symbols-rounded">settings</span></button>
        </header>
    <div class="mzr-seg view-tabs"><button type="button" data-sibling="view-books" class="" aria-pressed="false">Kitaplar</button><button type="button" data-sibling="view-movies" class="is-on" aria-pressed="true">Film ve Dizi</button></div>
    <!-- Main Content Container -->
    <main class="flex-1 w-full max-w-md mx-auto px-container-padding pb-32 flex flex-col gap-section-margin pt-4">
        <!-- Search Box -->
        <section>
            <div class="mzr-search">
                <span class="material-symbols-rounded text-ink-2">search</span>
                <input id="movie-search-input" oninput="handleMovieSearch(this.value)" class="bg-transparent border-none focus:ring-0 text-sm w-full p-0 text-ink" placeholder="Film veya dizi ara" type="text"/>
            </div>
        </section>

        <!-- Filter Chips -->
        <section>
            <div class="mzr-chips is-scroll" id="movie-filter-chips">
                <button onclick="filterMovies('Tümü', this)" class="mzr-chip is-on movie-filter-chip">Tümü</button>
                <button onclick="filterMovies('İzlenenler', this)" class="mzr-chip movie-filter-chip">İzlenenler</button>
                <button onclick="filterMovies('İzlenecekler', this)" class="mzr-chip movie-filter-chip">İzlenecekler</button>
                <button onclick="filterMovies('Devam Edenler', this)" class="mzr-chip movie-filter-chip">Devam Edenler</button>
                <button onclick="filterMovies('Film', this)" class="mzr-chip movie-filter-chip">Film</button>
                <button onclick="filterMovies('Dizi', this)" class="mzr-chip movie-filter-chip">Dizi</button>
            </div>
        </section>

        <!-- Quick Add Section -->
        <section class="flex flex-col gap-4"><div class="grid grid-cols-2 gap-6"><button id="add-movie-btn-new" class="flex flex-col items-center justify-center gap-3 py-6 rounded-2xl bg-page col-span-2 active:scale-95 transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);"><span class="material-symbols-rounded text-blue text-3xl">movie</span><span class="text-xs font-bold text-ink">İçerik Ekle</span></button></div></section>


    <!-- History Log -->
        <section class="flex flex-col gap-4">
            <h3 class="text-h2 font-bold text-ink">İzleme Listem</h3>
            <div id="movies-all-list-new" class="flex flex-col gap-4">
                <!-- Items will be injected here -->
            </div>
        </section>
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
                        <label><input type="radio" name="movie-add-status" value="watchlist"><span>İstek</span></label>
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
                        <label><input type="radio" name="movie-edit-status" value="watchlist"><span>İstek</span></label>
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
