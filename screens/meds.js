// İlaç ve takviye: ekranın ve pencerelerinin HTML'i. İşleyişi meds.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-meds" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar">
            <h1>İlaç &amp; Takviye</h1>
            <button type="button" class="page-btn" id="meds-privacy-btn" aria-label="Gizlilik modu" title="Gizlilik modu"><span class="material-symbols-rounded">visibility</span></button>
            <button type="button" class="page-btn" id="meds-settings-btn" aria-label="Ayarlar ve yedekleme" title="Ayarlar, erişilebilirlik ve yedekleme"><span class="material-symbols-rounded">tune</span></button>
        </header>

        <main class="w-full max-w-md mx-auto px-6 pt-2 pb-32 flex flex-col gap-5">
            <!-- Alt Sekme Çubuğu -->
            <div id="meds-subtabs" class="mzr-seg" role="tablist" aria-label="İlaç takip bölümleri">
                <button type="button" data-tab="plan" role="tab" class="meds-subtab-btn is-on">Plan</button>
                <button type="button" data-tab="items" role="tab" class="meds-subtab-btn">Ürünler</button>
                <button type="button" data-tab="reports" role="tab" class="meds-subtab-btn">Rapor</button>
            </div>

            <!-- 1. PLAN PANELİ -->
            <div id="meds-panel-plan" class="flex flex-col gap-5">
                <!-- 3 Günlük Yatay Gün Şeridi (Finans Ay Şeridi Tasarımı) -->
                <div class="relative w-full">
                    <div id="meds-calendar-strip" class="flex items-center justify-center gap-3 py-2 px-4 w-full"></div>
                </div>

                <!-- Yuvarlak İlerleme Barı (Su / Kalori / Finans Tasarımı) -->
                <section class="flex flex-col items-center justify-center relative">
                    <div class="relative w-64 h-64 flex items-center justify-center rounded-full bg-page" style="background-color: var(--bg); box-shadow: var(--raised);">
                        <svg class="absolute inset-0 w-full h-full" viewBox="0 0 120 120">
                            <defs>
                                <linearGradient id="neonMedsGradient" x1="0%" x2="100%" y1="0%" y2="100%">
                                    <stop offset="0%" style="stop-color:var(--neon-purple)"></stop>
                                    <stop offset="50%" style="stop-color:var(--neon-blue)"></stop>
                                    <stop offset="100%" style="stop-color:var(--neon-green)"></stop>
                                </linearGradient>
                            </defs>
                            <circle cx="60" cy="60" fill="transparent" r="50" style="stroke:var(--track)" stroke-width="8"></circle>
                            <circle id="meds-progress-ring" cx="60" cy="60" fill="transparent" r="50" stroke="url(#neonMedsGradient)" stroke-dasharray="314.159" stroke-dashoffset="314.159" stroke-linecap="round" stroke-width="8" style="transition: stroke-dashoffset 0.6s ease-out; transform: rotate(-90deg); transform-origin: 50% 50%;"></circle>
                        </svg>
                        <div class="flex flex-col items-center z-10 text-center px-4">
                            <p class="text-[10px] font-bold uppercase tracking-wider text-ink-2 mb-1">GÜNLÜK UYUM</p>
                            <h2 id="meds-day-rate" class="text-4xl font-bold text-ink">—</h2>
                            <p id="meds-day-sub-count" class="text-xs font-semibold text-ink-2 mt-1">0 / 0 doz alındı</p>
                            <div class="mt-2 px-2.5 py-0.5 rounded-full bg-blue-soft">
                                <span id="meds-day-meta" class="text-[10px] font-bold text-blue">Ertelenen: 0 • Atlanan: 0</span>
                            </div>
                        </div>
                    </div>
                    <button type="button" id="meds-add-btn" class="mt-6 px-8 py-3 rounded-full bg-page text-ink font-bold text-sm active:scale-[0.98] transition-transform flex items-center gap-2" style="background-color: var(--bg); box-shadow: var(--raised);" aria-label="Yeni ilaç veya takviye ekle">
                        <span class="material-symbols-rounded text-lg">add_circle</span> Ürün Ekle
                    </button>
                </section>

                <!-- Az Stok Uyarı Bandı -->
                <div id="meds-low-stock-banner" class="hidden flex flex-col gap-2"></div>

                <!-- Doz Listesi -->
                <div id="meds-doses-list" class="flex flex-col gap-3"></div>
            </div>

            <!-- 2. ÜRÜNLER & STOK PANELİ -->
            <div id="meds-panel-items" class="hidden flex flex-col gap-4">
                <div class="flex items-center justify-between gap-2">
                    <div id="meds-items-filter" class="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
                        <button type="button" data-filter="all" class="meds-filter-btn px-3 py-1.5 rounded-full text-[11px] font-bold text-blue bg-page whitespace-nowrap" style="box-shadow: var(--inset);">Tümü</button>
                        <button type="button" data-filter="ilac" class="meds-filter-btn px-3 py-1.5 rounded-full text-[11px] font-bold text-ink-2 bg-page whitespace-nowrap" style="box-shadow: var(--raised-sm);">İlaç</button>
                        <button type="button" data-filter="takviye" class="meds-filter-btn px-3 py-1.5 rounded-full text-[11px] font-bold text-ink-2 bg-page whitespace-nowrap" style="box-shadow: var(--raised-sm);">Takviye</button>
                        <button type="button" data-filter="vitamin" class="meds-filter-btn px-3 py-1.5 rounded-full text-[11px] font-bold text-ink-2 bg-page whitespace-nowrap" style="box-shadow: var(--raised-sm);">Vitamin</button>
                    </div>
                    <button type="button" id="meds-add-btn-items" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-bold text-green flex items-center gap-1 active:scale-95" style="box-shadow: var(--raised-sm);">
                        <span class="material-symbols-rounded text-[16px]">add</span>Yeni
                    </button>
                </div>
                <div id="meds-items-list" class="flex flex-col gap-3"></div>
            </div>

            <!-- 3. BELİRTİ GÜNLÜĞÜ & RAPORLAR PANELİ -->
            <div id="meds-panel-reports" class="hidden flex flex-col gap-5">
                <!-- Tarih Seçici (Rapor & Geçmiş) -->
                <div class="flex items-center justify-between gap-2">
                    <input type="date" id="meds-date-picker" aria-label="Rapor tarihi seç" class="flex-1 px-3 py-2 rounded-2xl bg-page text-xs font-bold text-ink border-none outline-none" style="box-shadow: var(--inset);">
                    <button type="button" id="meds-today-btn" class="px-4 py-2 rounded-2xl bg-page text-xs font-bold text-blue active:scale-95 shrink-0" style="box-shadow: var(--raised-sm);">Bugün</button>
                </div>

                <!-- Son 7 Gün Kullanım Raporu -->
                <div class="p-4 rounded-2xl bg-page flex flex-col gap-3" style="box-shadow: var(--raised);">
                    <div class="flex items-center justify-between">
                        <h3 class="text-sm font-bold text-ink">Son 7 Gün Raporu</h3>
                        <span id="meds-rep-adherence" class="text-sm font-extrabold text-blue">—</span>
                    </div>
                    <div class="grid grid-cols-3 gap-2 text-center py-2 rounded-xl bg-page" style="box-shadow: var(--inset);">
                        <div><span class="text-[10px] font-bold text-ink-2 block">Alınan</span><span id="meds-rep-taken" class="text-base font-extrabold text-green">0</span></div>
                        <div><span class="text-[10px] font-bold text-ink-2 block">Ertelenen</span><span id="meds-rep-snoozed" class="text-base font-extrabold text-amber">0</span></div>
                        <div><span class="text-[10px] font-bold text-ink-2 block">Atlanan</span><span id="meds-rep-skipped" class="text-base font-extrabold text-red">0</span></div>
                    </div>
                    <div id="meds-rep-daily-list" class="flex flex-col gap-1"></div>
                </div>

                <!-- Belirti Günlüğü -->
                <div class="p-4 rounded-2xl bg-page flex flex-col gap-3" style="box-shadow: var(--raised);">
                    <h3 class="text-sm font-bold text-ink">Belirti Günlüğü</h3>
                    <div class="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-1">
                        <button type="button" data-name="Baş ağrısı" class="med-symp-chip shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold text-ink-2 bg-page" style="box-shadow: var(--raised-sm);">Baş ağrısı</button>
                        <button type="button" data-name="Yorgunluk" class="med-symp-chip shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold text-ink-2 bg-page" style="box-shadow: var(--raised-sm);">Yorgunluk</button>
                        <button type="button" data-name="Mide bulantısı" class="med-symp-chip shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold text-ink-2 bg-page" style="box-shadow: var(--raised-sm);">Mide bulantısı</button>
                        <button type="button" data-name="Baş dönmesi" class="med-symp-chip shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold text-ink-2 bg-page" style="box-shadow: var(--raised-sm);">Baş dönmesi</button>
                        <button type="button" data-name="Uykusuzluk" class="med-symp-chip shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold text-ink-2 bg-page" style="box-shadow: var(--raised-sm);">Uykusuzluk</button>
                    </div>
                    <input type="text" id="med-symp-name" placeholder="Belirti adı" class="w-full px-3 py-2 rounded-xl bg-page text-xs font-semibold text-ink border-none outline-none" style="box-shadow: var(--inset);">
                    <div class="grid grid-cols-2 gap-2">
                        <select id="med-symp-severity" class="px-3 py-2 rounded-xl bg-page text-xs font-semibold text-ink border-none outline-none" style="box-shadow: var(--inset);">
                            <option value="1">Şiddet: 1 (Çok hafif)</option>
                            <option value="2">Şiddet: 2 (Hafif)</option>
                            <option value="3" selected>Şiddet: 3 (Orta)</option>
                            <option value="4">Şiddet: 4 (Yüksek)</option>
                            <option value="5">Şiddet: 5 (Şiddetli)</option>
                        </select>
                        <input type="time" id="med-symp-time" aria-label="Belirti saati" class="px-3 py-2 rounded-xl bg-page text-xs font-semibold text-ink border-none outline-none" style="box-shadow: var(--inset);">
                    </div>
                    <input type="text" id="med-symp-note" placeholder="Kısa not (opsiyonel)" class="w-full px-3 py-2 rounded-xl bg-page text-xs font-medium text-ink border-none outline-none" style="box-shadow: var(--inset);">
                    <button type="button" id="med-symp-save-btn" class="w-full py-2.5 rounded-2xl text-xs font-bold text-blue bg-page active:scale-[0.98]" style="box-shadow: var(--raised);">Belirti Kaydet</button>
                </div>

                <div id="meds-symptoms-list" class="flex flex-col gap-2"></div>
            </div>

            <p class="text-[11px] text-ink-2 text-center px-2">Bu ekran kişisel takip içindir; tıbbi tavsiye veya doz değişikliği yerine geçmez.</p>
        </main>
    </section>

    <div id="meds-item-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="meds-item-modal-title">
        <div id="meds-item-backdrop" class="mzr-scrim"></div>
        <div id="meds-item-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="meds-item-modal-title">İlaç / Takviye Ekle</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div id="med-form-cat-pills" class="mzr-seg">
                    <button type="button" data-cat="ilac" class="med-cat-pill">İlaç</button>
                    <button type="button" data-cat="takviye" class="med-cat-pill">Takviye</button>
                    <button type="button" data-cat="vitamin" class="med-cat-pill">Vitamin</button>
                </div>
                <input type="hidden" id="med-form-category" value="ilac">
                <div class="mzr-field">
                    <label class="mzr-label" for="med-form-name">Ürün Adı</label>
                    <input id="med-form-name" type="text" class="mzr-input" placeholder="Örn. D3 Vitamini">
                </div>
                <div class="mzr-cols" style="--n:2">
                    <div class="mzr-field">
                        <label class="mzr-label" for="med-form-frequency">Sıklık</label>
                        <select id="med-form-frequency" class="mzr-input">
                            <option value="daily">Her gün</option>
                            <option value="weekly">Haftalık</option>
                            <option value="as_needed">İhtiyaç halinde</option>
                        </select>
                    </div>
                    <div id="med-form-times-row" class="mzr-field">
                        <label class="mzr-label" for="med-form-times">Saat</label>
                        <input id="med-form-times" type="text" class="mzr-input" placeholder="09:00, 21:00">
                    </div>
                </div>
                <div id="med-form-weekdays-row" class="mzr-field hidden">
                    <span class="mzr-label">Günler</span>
                    <div id="med-form-weekdays" class="mzr-days"><label><input type="checkbox" value="1"><span>Pzt</span></label><label><input type="checkbox" value="2"><span>Sal</span></label><label><input type="checkbox" value="3"><span>Çar</span></label><label><input type="checkbox" value="4"><span>Per</span></label><label><input type="checkbox" value="5"><span>Cum</span></label><label><input type="checkbox" value="6"><span>Cmt</span></label><label><input type="checkbox" value="0"><span>Paz</span></label></div>
                </div>
                <div class="mzr-cols" style="--n:2">
                    <div class="mzr-field">
                        <label class="mzr-label" for="med-form-timing">Zamanlama</label>
                        <select id="med-form-timing" class="mzr-input">
                            <option value="Tok karnına">Tok karnına</option>
                            <option value="Aç karnına">Aç karnına</option>
                            <option value="Sabah">Sabah</option>
                            <option value="Akşam">Akşam</option>
                            <option value="Yatmadan önce">Yatmadan önce</option>
                            <option value="Fark etmez">Fark etmez</option>
                        </select>
                    </div>
                    <div class="mzr-field">
                        <label class="mzr-label" for="med-form-stock">Stok (isteğe bağlı)</label>
                        <input id="med-form-stock" type="number" class="mzr-input" placeholder="Örn. 30" inputmode="decimal" min="0">
                    </div>
                </div>
                <div class="mzr-field">
                    <label class="mzr-label" for="med-form-note">Not (isteğe bağlı)</label>
                    <input id="med-form-note" type="text" class="mzr-input" placeholder="Örn. Bol suyla">
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" id="meds-item-save-btn" class="mzr-btn mzr-primary">Kaydet</button>
            </div>
        </div>
    </div>

    <div id="meds-settings-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="meds-settings-modal-title">
        <div id="meds-settings-backdrop" class="mzr-scrim"></div>
        <div id="meds-settings-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="meds-settings-modal-title">İlaç Ayarları</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-group">
                    <label class="mzr-row">
                        <span class="mzr-row-label">Gizlilik modu (adları gizle)</span>
                        <input type="checkbox" role="switch" id="meds-pref-privacy" class="mzr-switch">
                    </label>
                    <label class="mzr-row">
                        <span class="mzr-row-label">Büyük yazı</span>
                        <input type="checkbox" role="switch" id="meds-pref-large-text" class="mzr-switch">
                    </label>
                    <label class="mzr-row">
                        <span class="mzr-row-label">Hatırlatma bildirimleri<small>Uygulama kapalıyken de gelir</small></span>
                        <input type="checkbox" role="switch" id="meds-pref-notify" class="mzr-switch">
                    </label>
                </div>
                <div class="mzr-group">
                    <button type="button" id="meds-export-btn" class="mzr-row mzr-row-btn"><span class="material-symbols-rounded">download</span><span class="mzr-row-label">Yerel yedek indir (JSON)</span></button>
                    <button type="button" id="meds-import-btn" class="mzr-row mzr-row-btn"><span class="material-symbols-rounded">upload</span><span class="mzr-row-label">Yedekten geri yükle (JSON)</span></button>
                </div>
                <input type="file" id="meds-import-input" accept="application/json,.json" class="hidden">
            </div>
        </div>
    </div>
`);
