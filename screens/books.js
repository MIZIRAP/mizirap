// Kitaplar: ekranın ve pencerelerinin HTML'i. İşleyişi books.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-books" class="view hidden">
        <!-- Top App Bar -->
        <header class="page-bar">
            <h1>Kitap ve Dizi</h1>
            <button type="button" class="page-btn nav-tab" data-target="view-profile" title="Ayarlar" aria-label="Ayarlar"><span class="material-symbols-rounded">settings</span></button>
        </header>

        <div class="mzr-seg view-tabs"><button type="button" data-sibling="view-books" class="is-on" aria-pressed="true">Kitaplar</button><button type="button" data-sibling="view-movies" class="" aria-pressed="false">Film ve Dizi</button></div>
        <!-- Main Content Container -->
        <main class="flex-1 w-full max-w-md mx-auto px-container-padding pb-32 flex flex-col gap-section-margin pt-4">
            <!-- Circular Progress Section -->
            <section class="flex flex-col items-center justify-center relative">
                <div class="relative w-64 h-64 flex items-center justify-center rounded-full bg-page" style="background-color: var(--bg); box-shadow: var(--raised);">
                    <svg class="absolute inset-0 w-full h-full" viewBox="0 0 120 120">
                        <defs>
                            <linearGradient id="neonGradientBooks" x1="0%" x2="100%" y1="0%" y2="100%">
                                <stop offset="0%" style="stop-color:var(--neon-purple)"></stop>
                                <stop offset="50%" style="stop-color:var(--neon-blue)"></stop>
                                <stop offset="100%" style="stop-color:var(--neon-green)"></stop>
                            </linearGradient>
                        </defs>
                        <circle cx="60" cy="60" fill="transparent" r="50" style="stroke:var(--track)" stroke-width="8"></circle>
                        <circle id="book-progress-circle" cx="60" cy="60" fill="transparent" r="50" stroke="url(#neonGradientBooks)" stroke-dasharray="314.159" stroke-dashoffset="314.159" stroke-linecap="round" stroke-width="8" style="transition: stroke-dashoffset 0.5s ease;"></circle>
                    </svg>
                    <div class="flex flex-col items-center z-10">
                        <input id="book-active-pages" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" maxlength="5" value="0" disabled aria-label="Kaldığın sayfa">
                        <p class="text-sm text-ink-2 mt-2" id="book-active-total">/ 0 sayfa</p>
                    </div>
                </div>
                <div class="flex gap-6 mt-8">
                    <button id="book-active-minus" aria-label="Sayfayı azalt" class="w-12 h-12 flex items-center justify-center rounded-2xl bg-page text-ink font-bold text-xl active:scale-95 transition-transform focus:outline-none" style="background-color: var(--bg); box-shadow: var(--raised);">
                        <span class="material-symbols-rounded">remove</span>
                    </button>
                    <button id="book-active-plus" aria-label="Sayfayı artır" class="w-12 h-12 flex items-center justify-center rounded-2xl bg-page text-ink font-bold text-xl active:scale-95 transition-transform focus:outline-none" style="background-color: var(--bg); box-shadow: var(--raised);">
                        <span class="material-symbols-rounded">add</span>
                    </button>
                </div>
                <button id="book-active-title" class="px-8 py-3 rounded-full bg-page text-ink font-bold text-sm mt-4 truncate max-w-full focus:outline-none" style="background-color: var(--bg); box-shadow: var(--raised);">
                    Aktif Kitap Yok
                </button>
                <button type="button" id="book-read-btn" class="mzr-btn mzr-primary hidden"></button>
            </section>

            <!-- Quick Add Section -->
            <section class="flex flex-col gap-4">
                <div class="grid grid-cols-2 gap-6">
                    <button id="add-book-btn-new" class="flex flex-col items-center justify-center gap-3 py-6 rounded-2xl bg-page active:scale-95 transition-transform focus:outline-none" style="background-color: var(--bg); box-shadow: var(--raised);">
                        <span class="material-symbols-rounded text-blue text-3xl">auto_stories</span>
                        <span class="text-xs font-bold text-ink">Kitap Ekle</span>
                    </button>
                    <button id="book-upload-btn" class="flex flex-col items-center justify-center gap-3 py-6 rounded-2xl bg-page active:scale-95 transition-transform focus:outline-none" style="background-color: var(--bg); box-shadow: var(--raised);">
                        <span class="material-symbols-rounded text-blue text-3xl">upload</span>
                        <span class="text-xs font-bold text-ink">PDF, EPUB Yükle</span>
                    </button>
                </div>
            </section>


    <!-- History Log -->
            <section class="flex flex-col gap-4">
                <h3 class="text-h2 font-bold text-ink">Kitaplarım</h3>
                <div id="books-all-list-new" class="flex flex-col gap-4">
                </div>
            </section>

            <!-- Okuyucuda altı çizilenler (seçili kitap) -->
            <section id="book-marks" class="hidden flex-col gap-4">
                <h3 class="text-h2 font-bold text-ink">Altını Çizdiklerim</h3>
                <div id="book-marks-list" class="mzr-group"></div>
                <button type="button" id="book-marks-more" class="mzr-btn mzr-secondary hidden"></button>
            </section>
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
                <p id="book-add-file" class="mzr-note hidden"></p>
                <div class="mzr-field">
                    <label class="mzr-label" for="book-add-title">Kitap Adı</label>
                    <input id="book-add-title" type="text" class="mzr-input" placeholder="Örn: Suç ve Ceza">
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
                    <label class="mzr-label" for="book-edit-title">Kitap Adı</label>
                    <input id="book-edit-title" type="text" class="mzr-input" placeholder="Örn: Suç ve Ceza">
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
                <button type="button" id="book-edit-file" class="mzr-btn mzr-secondary hidden">Dosyayı bu cihazdan kaldır</button>
            </div>
            <div class="mzr-foot">
                <button type="button" id="book-edit-delete" class="mzr-btn mzr-danger-soft">Sil</button>
                <button type="button" id="book-edit-save" class="mzr-btn mzr-primary">Güncelle</button>
            </div>
        </div>
    </div>
`);
