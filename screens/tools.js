// Araçlar: ekranın ve pencerelerinin HTML'i. İşleyişi tools.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-tools" class="view hidden bg-page text-ink min-h-[100dvh] pb-[128px]">
        <!-- Top App Bar -->
        <header class="page-bar">
            <h1>Araçlar</h1>
            <button type="button" class="page-btn nav-tab" data-target="view-profile" title="Ayarlar" aria-label="Ayarlar"><span class="material-symbols-rounded">settings</span></button>
        </header>

        <main class="w-full max-w-md mx-auto px-6 mt-4 flex flex-col gap-6">
            <!-- Araçlar Arama Çubuğu -->
            <div class="mzr-search">
                <span class="material-symbols-rounded text-ink-2">search</span>
                <input type="text" id="tools-search-input" aria-label="Araç ara" placeholder="Araç ara" class="bg-transparent border-none outline-none focus:ring-0 text-sm text-ink w-full">
            </div>

            <!-- Araç Bulunamadı Mesajı (Varsayılan Gizli) -->
            <div id="tools-empty-state" class="hidden flex-col items-center justify-center py-10 opacity-70">
                <span class="material-symbols-rounded text-4xl text-ink-2 mb-2">search_off</span>
                <p class="text-ink-2 text-sm font-medium">Araç bulunamadı</p>
            </div>

            <div id="tools-grid" class="grid grid-cols-2 gap-4 w-full">
            <!-- Araç Kartı 1: Vücut Kitle İndeksi -->
            <div class="tool-card-item cursor-pointer" data-tool-id="vki" role="button" tabindex="0" aria-label="Vücut Kitle İndeksi" onclick="if(!window.isEditMode) window.openTool('vki')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">monitor_weight</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--blue) 12%, transparent);">
                                <span class="text-blue font-[600] text-[10px] uppercase tracking-[0.5px]">Sağlık</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">Vücut Kitle İndeksi</h3>
                    </div>
                    <!-- Arama filtresi için gizli etiketler -->
                    <span class="hidden">Genel sağlık durumunu VKİ değeri ile analiz et. SAĞLIK</span>
                </div>
            </div>

            <!-- Araç Kartı 2: Boy Kilo Endeksi -->
            <div class="tool-card-item cursor-pointer" data-tool-id="broca" role="button" tabindex="0" aria-label="Boy Kilo Endeksi" onclick="if(!window.isEditMode) window.openTool('broca')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">height</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--blue) 12%, transparent);">
                                <span class="text-blue font-[600] text-[10px] uppercase tracking-[0.5px]">Sağlık</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">Boy Kilo Endeksi</h3>
                        </div>
                        <span class="hidden">Boyuna göre ideal kilonda olup olmadığını öğren. SAĞLIK</span>
                </div>
            </div>

            <!-- Araç Kartı 3: İdeal Kilo -->
            <div class="tool-card-item cursor-pointer" data-tool-id="ideal" role="button" tabindex="0" aria-label="İdeal Kilo" onclick="if(!window.isEditMode) window.openTool('ideal')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">accessibility_new</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--purple) 12%, transparent);">
                                <span class="text-purple font-[600] text-[10px] uppercase tracking-[0.5px]">Hedef</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">İdeal Kilo</h3>
                        </div>
                        <span class="hidden">Boy ve cinsiyetinize göre olman gereken sağlıklı kilo. HEDEF</span>
                </div>
            </div>

            <!-- Araç Kartı 4: Bel-Kalça Oranı -->
            <div class="tool-card-item cursor-pointer" data-tool-id="whr" role="button" tabindex="0" aria-label="Bel-Kalça Oranı" onclick="if(!window.isEditMode) window.openTool('whr')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">straighten</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--blue) 12%, transparent);">
                                <span class="text-blue font-[600] text-[10px] uppercase tracking-[0.5px]">Sağlık</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">Bel-Kalça Oranı</h3>
                        </div>
                        <span class="hidden">Vücut tipinize göre sağlık riskinizi değerlendirin. SAĞLIK</span>
                </div>
            </div>

            <!-- Araç Kartı 5: Su İhtiyacı -->
            <div class="tool-card-item cursor-pointer" data-tool-id="water" role="button" tabindex="0" aria-label="Su İhtiyacı" onclick="if(!window.isEditMode) window.openTool('water')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">water_drop</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--purple) 12%, transparent);">
                                <span class="text-purple font-[600] text-[10px] uppercase tracking-[0.5px]">Hedef</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">Su İhtiyacı</h3>
                        </div>
                        <span class="hidden">Kilonuz ve antrenmanınıza göre günlük sıvı ihtiyacı. HEDEF</span>
                </div>
            </div>
            
            <!-- Araç Kartı 6: TDEE (Faz 2) -->
            <div class="tool-card-item cursor-pointer" data-tool-id="tdee" role="button" tabindex="0" aria-label="TDEE Hesaplama" onclick="if(!window.isEditMode) window.openTool('tdee')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">local_fire_department</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--green) 12%, transparent);">
                                <span class="text-green font-[600] text-[10px] uppercase tracking-[0.5px]">Enerji</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">TDEE Hesaplama</h3>
                        </div>
                        <span class="hidden">Toplam günlük enerji harcamanı (TDEE) öğren. ENERJİ</span>
                </div>
            </div>

            <!-- Araç Kartı 7: Kalp Hızı Bölgeleri -->
            <div class="tool-card-item cursor-pointer" data-tool-id="heartrate" role="button" tabindex="0" aria-label="Kalp Hızı Bölgeleri" onclick="if(!window.isEditMode) window.openTool('heartrate')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">favorite</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--blue) 12%, transparent);">
                                <span class="text-blue font-[600] text-[10px] uppercase tracking-[0.5px]">Performans</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">Kalp Hızı Bölgeleri</h3>
                        </div>
                        <span class="hidden">Antrenman hedefine göre nabız aralığını bul. PERFORMANS</span>
                </div>
            </div>

            <!-- Araç Kartı 8: Vücut Yağı Oranı -->
            <div class="tool-card-item cursor-pointer" data-tool-id="bodyfat" role="button" tabindex="0" aria-label="Vücut Yağı Oranı" onclick="if(!window.isEditMode) window.openTool('bodyfat')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">percent</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--blue) 12%, transparent);">
                                <span class="text-blue font-[600] text-[10px] uppercase tracking-[0.5px]">Sağlık</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">Vücut Yağı Oranı</h3>
                        </div>
                        <span class="hidden">US Navy metodu ile yaklaşık yağ oranını hesapla. SAĞLIK</span>
                </div>
            </div>

            <!-- Araç Kartı 9: Kalori Hesaplama -->
            <div class="tool-card-item cursor-pointer" data-tool-id="calorie" role="button" tabindex="0" aria-label="Kalori Hesaplama" onclick="if(!window.isEditMode) window.openTool('calorie')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">local_dining</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--purple) 12%, transparent);">
                                <span class="text-purple font-[600] text-[10px] uppercase tracking-[0.5px]">Hedef</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">Kalori Hesaplama</h3>
                        </div>
                        <span class="hidden">Hedefine ulaşmak için günlük alman gereken kalori. HEDEF</span>
                </div>
            </div>

            <!-- Araç Kartı 10: Protein İhtiyacı -->
            <div class="tool-card-item cursor-pointer" data-tool-id="protein" role="button" tabindex="0" aria-label="Protein İhtiyacı" onclick="if(!window.isEditMode) window.openTool('protein')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">egg_alt</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--green) 12%, transparent);">
                                <span class="text-green font-[600] text-[10px] uppercase tracking-[0.5px]">Beslenme</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">Protein İhtiyacı</h3>
                        </div>
                        <span class="hidden">Kas gelişimi ve hedefin için günlük alman gereken protein. BESLENME</span>
                </div>
            </div>

            <!-- Araç Kartı 11: Makro Hesaplama -->
            <div class="tool-card-item cursor-pointer" data-tool-id="macro" role="button" tabindex="0" aria-label="Makro Hesaplama" onclick="if(!window.isEditMode) window.openTool('macro')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">pie_chart</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--green) 12%, transparent);">
                                <span class="text-green font-[600] text-[10px] uppercase tracking-[0.5px]">Beslenme</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">Makro Hesaplama</h3>
                        </div>
                        <span class="hidden">Hedef kalorine uygun dengeli makro dağılımı. BESLENME</span>
                </div>
            </div>

            <!-- Araç Kartı 12: Dinlenme Süresi -->
            <div class="tool-card-item cursor-pointer" data-tool-id="rest_time" role="button" tabindex="0" aria-label="Dinlenme Süresi" onclick="if(!window.isEditMode) window.openTool('rest_time')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">timer</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--blue) 12%, transparent);">
                                <span class="text-blue font-[600] text-[10px] uppercase tracking-[0.5px]">Performans</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">Dinlenme Süresi</h3>
                        </div>
                        <span class="hidden">Antrenman hedefine göre set arası ideal dinlenme. PERFORMANS</span>
                </div>
            </div>

            <!-- Araç Kartı 13: 1RM (Maksimum Güç) -->
            <div class="tool-card-item cursor-pointer" data-tool-id="onerm" role="button" tabindex="0" aria-label="1RM Hesaplama" onclick="if(!window.isEditMode) window.openTool('onerm')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">fitness_center</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--blue) 12%, transparent);">
                                <span class="text-blue font-[600] text-[10px] uppercase tracking-[0.5px]">Performans</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">1RM Hesaplama</h3>
                        </div>
                        <span class="hidden">Tek tekrarda kaldırabileceğin maksimum ağırlık. PERFORMANS</span>
                </div>
            </div>

            <!-- Araç Kartı 14: Vücut Tipi Analizi -->
            <div class="tool-card-item cursor-pointer" data-tool-id="bodytype" role="button" tabindex="0" aria-label="Vücut Tipi Analizi" onclick="if(!window.isEditMode) window.openTool('bodytype')">
                <div class="bg-page rounded-[23px] p-5 flex flex-col justify-between aspect-square h-full relative">
                    <div class="flex justify-between items-start w-full relative z-10">
                        <div class="w-10 h-10 rounded-[16px] bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-blue text-[20px]">boy</span>
                        </div>
                    </div>
                    <div class="mt-auto relative z-10 flex flex-col">
                            <div class="inline-flex items-center justify-center rounded-[8px] px-2 py-0.5 mb-1.5 self-start" style="background-color: color-mix(in srgb, var(--blue) 12%, transparent);">
                                <span class="text-blue font-[600] text-[10px] uppercase tracking-[0.5px]">Sağlık</span>
                            </div>
                            <h3 class="text-ink font-[600] text-[14px] leading-[20px]">Vücut Tipi Analizi</h3>
                        </div>
                        <span class="hidden">Genetik vücut tipini (Ektomorf vb.) öğren. SAĞLIK</span>
                </div>
            </div>
            </div>
        </main>

    </section>

    <div id="tool-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="tool-sheet-title">
        <div id="tool-sheet-overlay" class="mzr-scrim" onclick="window.closeTool()"></div>
        <div id="tool-sheet" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="tool-sheet-title">Hesaplayıcı</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-result">
                    <div><span id="tool-result-value" class="mzr-num">--</span> <span id="tool-result-unit" class="mzr-unit"></span></div>
                    <span id="tool-result-text" class="mzr-note">Bekleniyor</span>
                </div>
                <div id="input-row-gender" class="mzr-seg hidden">
                    <button type="button" id="tool-gender-m" class="is-on" onclick="window.setToolGender('m')">Erkek</button>
                    <button type="button" id="tool-gender-f" onclick="window.setToolGender('f')">Kadın</button>
                </div>
                <div id="tool-inputs-container" class="mzr-group">
                    <div id="input-row-height" class="mzr-row hidden">
                        <span class="mzr-row-label">Boy</span>
                        <span class="mzr-row-value"><span id="tool-height-display">170</span> cm</span>
                        <div class="mzr-step">
                            <button type="button" onclick="window.adjustToolInput('height', -1)" aria-label="Boy azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" onclick="window.adjustToolInput('height', 1)" aria-label="Boy artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                    <div id="input-row-weight" class="mzr-row hidden">
                        <span class="mzr-row-label">Kilo</span>
                        <span class="mzr-row-value"><span id="tool-weight-display">70</span> kg</span>
                        <div class="mzr-step">
                            <button type="button" onclick="window.adjustToolInput('weight', -1)" aria-label="Kilo azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" onclick="window.adjustToolInput('weight', 1)" aria-label="Kilo artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                    <div id="input-row-waist" class="mzr-row hidden">
                        <span class="mzr-row-label">Bel çevresi</span>
                        <span class="mzr-row-value"><span id="tool-waist-display">80</span> cm</span>
                        <div class="mzr-step">
                            <button type="button" onclick="window.adjustToolInput('waist', -1)" aria-label="Bel çevresi azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" onclick="window.adjustToolInput('waist', 1)" aria-label="Bel çevresi artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                    <div id="input-row-hip" class="mzr-row hidden">
                        <span class="mzr-row-label">Kalça çevresi</span>
                        <span class="mzr-row-value"><span id="tool-hip-display">100</span> cm</span>
                        <div class="mzr-step">
                            <button type="button" onclick="window.adjustToolInput('hip', -1)" aria-label="Kalça çevresi azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" onclick="window.adjustToolInput('hip', 1)" aria-label="Kalça çevresi artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                    <div id="input-row-age" class="mzr-row hidden">
                        <span class="mzr-row-label">Yaş</span>
                        <span class="mzr-row-value"><span id="tool-age-display">25</span> yaş</span>
                        <div class="mzr-step">
                            <button type="button" onclick="window.adjustToolInput('age', -1)" aria-label="Yaş azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" onclick="window.adjustToolInput('age', 1)" aria-label="Yaş artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                    <div id="input-row-neck" class="mzr-row hidden">
                        <span class="mzr-row-label">Boyun çevresi</span>
                        <span class="mzr-row-value"><span id="tool-neck-display">40</span> cm</span>
                        <div class="mzr-step">
                            <button type="button" onclick="window.adjustToolInput('neck', -1)" aria-label="Boyun çevresi azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" onclick="window.adjustToolInput('neck', 1)" aria-label="Boyun çevresi artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                    <div id="input-row-weight_lifted" class="mzr-row hidden">
                        <span class="mzr-row-label">Ağırlık</span>
                        <span class="mzr-row-value"><span id="tool-weight_lifted-display">60</span> kg</span>
                        <div class="mzr-step">
                            <button type="button" onclick="window.adjustToolInput('weight_lifted', -2.5)" aria-label="Ağırlık azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" onclick="window.adjustToolInput('weight_lifted', 2.5)" aria-label="Ağırlık artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                    <div id="input-row-reps" class="mzr-row hidden">
                        <span class="mzr-row-label">Tekrar</span>
                        <span class="mzr-row-value"><span id="tool-reps-display">8</span> tekrar</span>
                        <div class="mzr-step">
                            <button type="button" onclick="window.adjustToolInput('reps', -1)" aria-label="Tekrar azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" onclick="window.adjustToolInput('reps', 1)" aria-label="Tekrar artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                    <div id="input-row-wrist" class="mzr-row hidden">
                        <span class="mzr-row-label">Bilek çevresi</span>
                        <span class="mzr-row-value"><span id="tool-wrist-display">17</span> cm</span>
                        <div class="mzr-step">
                            <button type="button" onclick="window.adjustToolInput('wrist', -0.5)" aria-label="Bilek çevresi azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" onclick="window.adjustToolInput('wrist', 0.5)" aria-label="Bilek çevresi artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                    <div id="input-row-training_time" class="mzr-row hidden">
                        <span class="mzr-row-label">Antrenman süresi</span>
                        <span class="mzr-row-value"><span id="tool-training_time-display">0</span> dk</span>
                        <div class="mzr-step">
                            <button type="button" onclick="window.adjustToolInput('training_time', -15)" aria-label="Antrenman süresi azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" onclick="window.adjustToolInput('training_time', 15)" aria-label="Antrenman süresi artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                </div>
                <div class="mzr-group">
                    <div id="input-row-activity_level" class="mzr-row hidden">
                        <span class="mzr-row-label">Aktivite</span>
                        <select id="tool-activity-select" class="" onchange="window.setToolActivity(this.value)" aria-label="Aktivite">
                            <option value="1.2">Masa başı</option>
                            <option value="1.375">Hafif (haftada 1-3)</option>
                            <option value="1.55">Orta (haftada 3-5)</option>
                            <option value="1.725">Çok (haftada 6-7)</option>
                            <option value="1.9">Ekstra (günde 2x)</option>
                        </select>
                    </div>
                    <div id="input-row-workout_type" class="mzr-row hidden">
                        <span class="mzr-row-label">Antrenman türü</span>
                        <select id="tool-workout-select" class="" onchange="window.setToolWorkoutType(this.value)" aria-label="Antrenman türü">
                            <option value="hypertrophy" selected>Kas gelişimi</option>
                            <option value="strength">Maksimum güç</option>
                            <option value="endurance">Dayanıklılık</option>
                        </select>
                    </div>
                    <div id="input-row-goal" class="mzr-row hidden">
                        <span class="mzr-row-label">Hedef</span>
                        <select id="tool-goal-select" class="" onchange="window.setToolGoal(this.value)" aria-label="Hedef">
                            <option value="kilo_verme">Kilo verme (-500 kcal)</option>
                            <option value="koruma" selected>Kilo koruma</option>
                            <option value="kilo_alma">Kilo alma (+500 kcal)</option>
                        </select>
                    </div>
                </div>
            </div>
        </div>
    </div>
`);
