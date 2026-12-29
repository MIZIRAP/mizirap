// Profil: ekranın ve pencerelerinin HTML'i. İşleyişi profile.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
<section id="view-profile" class="view hidden bg-page text-ink min-h-[100dvh] flex flex-col font-body-lg no-scrollbar">
        <!-- TopAppBar -->
        <header class="page-bar">
            <button type="button" class="page-btn hidden" id="profile-back-btn" aria-label="Geri" title="Geri"><span class="material-symbols-rounded">arrow_back</span></button>
            <h1 id="profile-header-title">Profil</h1>
        </header>

        <!-- Main Content Canvas -->
        <main class="flex-grow flex flex-col items-center px-container-padding py-section-margin w-full max-w-md mx-auto pb-36">

            <!-- ==========================================
                 1. ANA KATEGORİ LİSTESİ (#profile-home-screen)
                 ========================================== -->
            <div id="profile-home-screen" class="w-full flex flex-col gap-5">
                <!-- Kompakt Profil Başlığı (Fotoğraf + Ad + E-posta) -->
                <div class="w-full bg-page shadow-neo rounded-[28px] p-4 flex items-center gap-4">
                    <div class="relative w-16 h-16 shrink-0 group cursor-pointer" onclick="document.getElementById('profile-photo-input').click()">
                        <img id="profile-edit-photo" class="user-profile-img w-full h-full object-cover rounded-full shadow-sm ring-2 ring-page" width="64" height="64" alt="Profil Fotoğrafı" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="/>
                        <div class="absolute inset-0 mzr-photo-hover rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <span class="material-symbols-rounded text-white text-[18px]" style="font-variation-settings: 'FILL' 1;">photo_camera</span>
                        </div>
                        <button type="button" class="absolute -bottom-0.5 -right-0.5 bg-blue text-white w-7 h-7 rounded-full flex items-center justify-center shadow-md hover:scale-95 transition-transform duration-200 border-2 border-sep" aria-label="Fotoğrafı değiştir">
                            <span class="material-symbols-rounded text-[14px]" style="font-variation-settings: 'FILL' 1;">edit</span>
                        </button>
                        <input type="file" id="profile-photo-input" accept="image/*" class="hidden">
                    </div>
                    <div class="flex-1 min-w-0 flex flex-col">
                        <span id="profile-home-name" class="text-base font-bold text-ink truncate">Kullanıcı</span>
                        <span id="profile-home-email" class="text-xs text-ink-2 truncate"></span>
                        <span class="text-[11px] font-medium text-blue mt-0.5">Fotoğrafa dokunarak değiştirebilirsin</span>
                    </div>
                </div>

                <!-- Seri (Streak) Rozetleri Card -->
                <div id="profile-streaks-card" class="w-full bg-page shadow-neo rounded-[28px] p-container-padding flex flex-col gap-3">
                    <h3 class="text-h2 font-bold text-ink">Günlük Seriler</h3>
                    <div class="grid grid-cols-3 gap-3">
                        <div class="flex flex-col items-center justify-center gap-1 p-3 rounded-2xl bg-page" style="box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-[20px] text-amber" style="font-variation-settings: 'FILL' 1;">local_fire_department</span>
                            <span id="streak-calories-val" class="text-sm font-extrabold text-ink">...</span>
                            <span class="text-[10px] font-semibold text-ink-2">Kalori</span>
                        </div>
                        <div class="flex flex-col items-center justify-center gap-1 p-3 rounded-2xl bg-page" style="box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-[20px] text-blue" style="font-variation-settings: 'FILL' 1;">water_drop</span>
                            <span id="streak-water-val" class="text-sm font-extrabold text-ink">...</span>
                            <span class="text-[10px] font-semibold text-ink-2">Su</span>
                        </div>
                        <div class="flex flex-col items-center justify-center gap-1 p-3 rounded-2xl bg-page" style="box-shadow: var(--inset);">
                            <span class="material-symbols-rounded text-[20px] text-green" style="font-variation-settings: 'FILL' 1;">fitness_center</span>
                            <span id="streak-workout-val" class="text-sm font-extrabold text-ink">...</span>
                            <span class="text-[10px] font-semibold text-ink-2">Spor</span>
                        </div>
                    </div>
                </div>

                <!-- Kategori Listesi -->
                <div class="w-full bg-page shadow-neo rounded-[28px] p-2.5 flex flex-col gap-1.5">
                    <button type="button" data-profile-cat="personal" class="profile-cat-row w-full min-h-[56px] px-3.5 py-3 rounded-[22px] flex items-center gap-3.5 text-left active:scale-[0.99] transition-transform">
                        <span class="mzr-icon text-blue">
                            <span class="material-symbols-rounded text-[22px]">person</span>
                        </span>
                        <span class="flex-1 min-w-0 flex flex-col">
                            <span class="text-sm font-bold text-ink truncate">Kişisel Bilgiler</span>
                            <span id="profile-summary-personal" class="text-xs text-ink-2 truncate">Henüz eklenmedi</span>
                        </span>
                        <span class="material-symbols-rounded text-ink-2 shrink-0 text-[20px]">chevron_right</span>
                    </button>

                    <button type="button" data-profile-cat="body" class="profile-cat-row w-full min-h-[56px] px-3.5 py-3 rounded-[22px] flex items-center gap-3.5 text-left active:scale-[0.99] transition-transform">
                        <span class="mzr-icon text-green">
                            <span class="material-symbols-rounded text-[22px]">monitor_weight</span>
                        </span>
                        <span class="flex-1 min-w-0 flex flex-col">
                            <span class="text-sm font-bold text-ink truncate">Vücut Ölçüleri ve Hedefler</span>
                            <span id="profile-summary-body" class="text-xs text-ink-2 truncate">Henüz eklenmedi</span>
                        </span>
                        <span class="material-symbols-rounded text-ink-2 shrink-0 text-[20px]">chevron_right</span>
                    </button>

                    <button type="button" class="nav-tab profile-cat-row w-full min-h-[56px] px-3.5 py-3 rounded-[22px] flex items-center gap-3.5 text-left active:scale-[0.99] transition-transform" data-target="view-body">
                        <span class="mzr-icon text-blue">
                            <span class="material-symbols-rounded text-[22px]">show_chart</span>
                        </span>
                        <span class="flex-1 min-w-0 flex flex-col">
                            <span class="text-sm font-bold text-ink truncate">Vücut ve Uyku Geçmişi</span>
                            <span class="text-xs text-ink-2 truncate">Kilo, bel, boyun ve uyku grafikleri</span>
                        </span>
                        <span class="material-symbols-rounded text-ink-2 shrink-0 text-[20px]">chevron_right</span>
                    </button>

                    <button type="button" data-profile-cat="ai" class="profile-cat-row w-full min-h-[56px] px-3.5 py-3 rounded-[22px] flex items-center gap-3.5 text-left active:scale-[0.99] transition-transform">
                        <span class="mzr-icon text-purple">
                            <span class="material-symbols-rounded text-[22px]">smart_toy</span>
                        </span>
                        <span class="flex-1 min-w-0 flex flex-col">
                            <span class="text-sm font-bold text-ink truncate">AI Asistan (Gemini)</span>
                            <span id="profile-summary-ai" class="text-xs text-ink-2 truncate">Anahtar eklenmedi</span>
                        </span>
                        <span class="material-symbols-rounded text-ink-2 shrink-0 text-[20px]">chevron_right</span>
                    </button>

                    <button type="button" data-profile-cat="appearance" class="profile-cat-row w-full min-h-[56px] px-3.5 py-3 rounded-[22px] flex items-center gap-3.5 text-left active:scale-[0.99] transition-transform">
                        <span class="mzr-icon text-blue">
                            <span class="material-symbols-rounded text-[22px]">tune</span>
                        </span>
                        <span class="flex-1 min-w-0 flex flex-col">
                            <span class="text-sm font-bold text-ink truncate">Görünüm ve Rehber</span>
                            <span id="profile-summary-appearance" class="text-xs text-ink-2 truncate">Buz teması · Koyu mod kapalı</span>
                        </span>
                        <span class="material-symbols-rounded text-ink-2 shrink-0 text-[20px]">chevron_right</span>
                    </button>

                    <button type="button" data-profile-cat="backup" class="profile-cat-row w-full min-h-[56px] px-3.5 py-3 rounded-[22px] flex items-center gap-3.5 text-left active:scale-[0.99] transition-transform">
                        <span class="mzr-icon text-blue">
                            <span class="material-symbols-rounded text-[22px]">save</span>
                        </span>
                        <span class="flex-1 min-w-0 flex flex-col">
                            <span class="text-sm font-bold text-ink truncate">Veri Yedekleme</span>
                            <span id="profile-summary-backup" class="text-xs text-ink-2 truncate">JSON yedek indir / geri yükle</span>
                        </span>
                        <span class="material-symbols-rounded text-ink-2 shrink-0 text-[20px]">chevron_right</span>
                    </button>

                    <button type="button" data-profile-cat="security" class="profile-cat-row w-full min-h-[56px] px-3.5 py-3 rounded-[22px] flex items-center gap-3.5 text-left active:scale-[0.99] transition-transform">
                        <span class="mzr-icon text-amber">
                            <span class="material-symbols-rounded text-[22px]">lock</span>
                        </span>
                        <span class="flex-1 min-w-0 flex flex-col">
                            <span class="text-sm font-bold text-ink truncate">Güvenlik</span>
                            <span id="profile-summary-security" class="text-xs text-ink-2 truncate">Şifre değiştir</span>
                        </span>
                        <span class="material-symbols-rounded text-ink-2 shrink-0 text-[20px]">chevron_right</span>
                    </button>
                </div>

                <!-- Riskli ve Hesap İşlemleri (Ayrı Bölüm) -->
                <div class="w-full flex flex-col gap-3 pt-2">
                    <h3 class="text-h2 font-bold text-ink mt-2">Hesap İşlemleri</h3>
                    <button type="button" data-profile-cat="danger" class="profile-cat-row w-full min-h-[56px] bg-page shadow-neo rounded-[28px] px-4 py-3.5 flex items-center gap-3.5 text-left active:scale-[0.99] transition-transform">
                        <span class="mzr-icon text-red">
                            <span class="material-symbols-rounded text-[22px]">delete_forever</span>
                        </span>
                        <span class="flex-1 min-w-0 flex flex-col">
                            <span class="text-sm font-bold text-red truncate">Hesap ve Gizlilik</span>
                            <span id="profile-summary-danger" class="text-xs text-ink-2 truncate">Hesabı ve tüm verileri kalıcı sil</span>
                        </span>
                        <span class="material-symbols-rounded text-ink-2 shrink-0 text-[20px]">chevron_right</span>
                    </button>

                    <button type="button" class="logout-trigger w-full min-h-[52px] bg-red-soft text-red font-headline-sm text-body-lg py-3.5 rounded-[32px] transition active:scale-[0.98] hover:bg-red-soft hover:text-red flex items-center justify-center gap-2">
                        <span class="material-symbols-rounded" style="font-variation-settings: 'FILL' 0;">logout</span>
                        Çıkış Yap
                    </button>
                </div>
            </div>

            <!-- ==========================================
                 2. ALT EKRAN: KİŞİSEL BİLGİLER
                 ========================================== -->
            <div id="profile-section-personal" class="profile-sub-section hidden w-full flex flex-col gap-4">
                <div class="flex items-center justify-end min-h-[20px] px-2">
                    <button type="button" data-profile-save-status="personal" class="hidden text-xs font-semibold text-ink-2 items-center gap-1"></button>
                </div>

                <div class="w-full bg-page shadow-neo rounded-[28px] p-container-padding space-y-5">
                    <!-- Full Name -->
                    <div class="space-y-2">
                        <label for="profile-name" class="text-h2 font-bold text-ink">Ad Soyad</label>
                        <input id="profile-name" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] px-4 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none rounded-xl" placeholder="Adını gir" type="text" value=""/>
                    </div>

                    <!-- Email (Non-editable style) -->
                    <div class="space-y-2">
                        <label class="text-h2 font-bold text-ink">E-posta</label>
                        <div class="w-full bg-fill text-ink-2 font-body-lg text-body-lg rounded-[32px] px-4 py-3 border-0 flex items-center justify-between gap-2">
                            <span id="profile-email" class="truncate"></span>
                            <span class="material-symbols-rounded text-ink-3 text-sm shrink-0" style="font-variation-settings: 'FILL' 0;">lock</span>
                        </div>
                        <p class="font-label-sm text-label-sm text-ink-3 ml-1">E-posta adresi değiştirilemez.</p>
                    </div>

                    <!-- Date of Birth -->
                    <div class="space-y-2">
                        <label for="profile-dob" class="text-h2 font-bold text-ink">Doğum Tarihi</label>
                        <div class="relative">
                            <input id="profile-dob" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] pl-4 pr-10 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none rounded-xl" placeholder="GG.AA.YYYY" type="text" inputmode="numeric" autocomplete="bday" maxlength="10" value=""/>
                            <span class="material-symbols-rounded absolute right-3 top-1/2 -translate-y-1/2 text-ink-2" style="font-variation-settings: 'FILL' 0;">calendar_today</span>
                        </div>
                        <p id="profile-dob-error" class="hidden text-[11px] text-red mt-1 ml-2 font-medium">Tarihi GG.AA.YYYY biçiminde yaz</p>
                    </div>

                    <!-- Gender -->
                    <div class="space-y-2">
                        <label for="profile-gender" class="text-h2 font-bold text-ink">Cinsiyet</label>
                        <select id="profile-gender" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] px-4 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none appearance-none">
                            <option value="" disabled selected>Cinsiyetini Seç</option>
                            <option value="m">Erkek</option>
                            <option value="f">Kadın</option>
                        </select>
                    </div>
                </div>
            </div>

            <!-- ==========================================
                 3. ALT EKRAN: VÜCUT ÖLÇÜLERİ VE HEDEFLER
                 ========================================== -->
            <div id="profile-section-body" class="profile-sub-section hidden w-full flex flex-col gap-5">
                <div class="flex items-center justify-end min-h-[20px] px-2 -mb-2">
                    <button type="button" data-profile-save-status="body" class="hidden text-xs font-semibold text-ink-2 items-center gap-1"></button>
                </div>

                <!-- Sağlık Özeti Card -->
                <div id="profile-health-summary" class="w-full bg-page shadow-neo rounded-[28px] p-container-padding flex flex-col gap-4">
                    <h3 class="text-h2 font-bold text-ink">Sağlık Özeti</h3>
                    <div id="profile-health-summary-grid" class="flex flex-col gap-4">
                        <div class="grid grid-cols-2 gap-4">
                            <div class="flex flex-col gap-1 p-3 rounded-2xl bg-fill shadow-neo-inset">
                                <span class="text-xs text-ink-2 uppercase tracking-wider font-semibold">Hedef Kalori</span>
                                <span id="summary-calorie" class="text-lg font-bold text-blue">-- kcal</span>
                                <span id="summary-goal-text" class="text-[10px] text-ink-2 font-medium mt-auto"></span>
                            </div>
                            <div class="flex flex-col gap-1 p-3 rounded-2xl bg-fill shadow-neo-inset">
                                <span class="text-xs text-ink-2 uppercase tracking-wider font-semibold">Su İhtiyacı</span>
                                <span id="summary-water" class="text-lg font-bold text-blue">-- L</span>
                            </div>
                            <div class="flex flex-col gap-1 p-3 rounded-2xl bg-fill shadow-neo-inset">
                                <span class="text-xs text-ink-2 uppercase tracking-wider font-semibold">VKİ</span>
                                <span id="summary-bmi" class="text-lg font-bold text-ink">--</span>
                            </div>
                            <div class="flex flex-col gap-1 p-3 rounded-2xl bg-fill shadow-neo-inset">
                                <span class="text-xs text-ink-2 uppercase tracking-wider font-semibold">Vücut Tipi</span>
                                <span id="summary-bodytype" class="text-lg font-bold text-purple cursor-pointer transition-colors hover:text-blue" onclick="window.focusProfileField && window.focusProfileField('profile-wrist')">--</span>
                            </div>
                        </div>
                        <!-- Macros -->
                        <div class="flex flex-col gap-2 p-3 rounded-2xl bg-fill shadow-neo-inset">
                            <span class="text-xs text-ink-2 uppercase tracking-wider font-semibold">Günlük Makrolar</span>
                            <div class="flex items-center justify-between mt-1">
                                <div class="flex flex-col items-center flex-1">
                                    <span class="text-sm font-bold text-blue" id="summary-carb">-- g</span>
                                    <span class="text-[10px] text-ink-2 uppercase font-medium mt-1">Karb</span>
                                </div>
                                <div class="w-px h-6 bg-track"></div>
                                <div class="flex flex-col items-center flex-1">
                                    <span class="text-sm font-bold text-blue" id="summary-protein">-- g</span>
                                    <span class="text-[10px] text-ink-2 uppercase font-medium mt-1">Pro</span>
                                </div>
                                <div class="w-px h-6 bg-track"></div>
                                <div class="flex flex-col items-center flex-1">
                                    <span class="text-sm font-bold text-blue" id="summary-fat">-- g</span>
                                    <span class="text-[10px] text-ink-2 uppercase font-medium mt-1">Yağ</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Ölçüler ve Hedefler Form Card -->
                <div class="w-full bg-page shadow-neo rounded-[28px] p-container-padding space-y-5">
                    <div class="flex gap-4">
                        <div class="space-y-2 flex-1">
                            <label for="profile-height" class="text-h2 font-bold text-ink">Boy (cm)</label>
                            <input id="profile-height" type="number" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] px-4 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none" placeholder="170" />
                            <p id="profile-height-error" class="hidden text-[11px] text-red mt-1 ml-2 font-medium">Boy 100-250 cm olmalı</p>
                        </div>
                        <div class="space-y-2 flex-1">
                            <label for="profile-weight" class="text-h2 font-bold text-ink">Kilo (kg)</label>
                            <input id="profile-weight" type="number" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] px-4 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none" placeholder="70" />
                            <p id="profile-weight-error" class="hidden text-[11px] text-red mt-1 ml-2 font-medium">Kilo 30-300 kg olmalı</p>
                        </div>
                    </div>

                    <div class="space-y-2">
                        <label for="profile-activity" class="text-h2 font-bold text-ink">Aktivite Seviyesi</label>
                        <select id="profile-activity" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] px-4 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none appearance-none">
                            <option value="1.2">Masa Başı (Egzersiz Yok)</option>
                            <option value="1.375">Hafif Aktif (Haftada 1-3 Gün)</option>
                            <option value="1.55">Orta Aktif (Haftada 3-5 Gün)</option>
                            <option value="1.725">Çok Aktif (Haftada 6-7 Gün)</option>
                            <option value="1.9">Ekstra Aktif (Günde 2x / Fiziksel İş)</option>
                        </select>
                    </div>

                    <div class="space-y-2">
                        <label for="profile-goal" class="text-h2 font-bold text-ink">Hedefin Ne?</label>
                        <select id="profile-goal" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] px-4 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none appearance-none">
                            <option value="" disabled selected>Hedefini Seç</option>
                            <option value="kilo_verme">Kilo Vermek</option>
                            <option value="koruma">Kilonu Korumak</option>
                            <option value="kilo_alma">Kilo Almak</option>
                        </select>
                        <p id="profile-goal-error" class="hidden text-[11px] text-red mt-1 ml-2 font-medium">Hedef seçimi zorunludur</p>
                    </div>

                    <div class="space-y-4 pt-2 border-t border-sep">
                        <button type="button" id="profile-detailed-toggle" class="w-full min-h-[44px] flex items-center justify-between text-ink-2 hover:text-blue transition-colors outline-none" onclick="document.getElementById('profile-detailed-content').classList.toggle('hidden'); document.getElementById('profile-detailed-icon').innerText = document.getElementById('profile-detailed-content').classList.contains('hidden') ? 'expand_more' : 'expand_less';">
                            <span class="font-label-md text-label-md uppercase tracking-wider ml-1">Detaylı Ölçümler (Opsiyonel)</span>
                            <span id="profile-detailed-icon" class="material-symbols-rounded" style="font-variation-settings: 'FILL' 0;">expand_more</span>
                        </button>

                        <div id="profile-detailed-content" class="hidden space-y-4 pt-1">
                            <div class="flex gap-4">
                                <div class="space-y-2 flex-1">
                                    <label for="profile-neck" class="text-h2 font-bold text-ink">Boyun (cm)</label>
                                    <input id="profile-neck" type="number" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] px-4 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none" placeholder="Örn: 38" />
                                    <p id="profile-neck-error" class="hidden text-[11px] text-red mt-1 ml-2 font-medium">20-60 cm arası olmalı</p>
                                </div>
                                <div class="space-y-2 flex-1">
                                    <label for="profile-waist" class="text-h2 font-bold text-ink">Bel (cm)</label>
                                    <input id="profile-waist" type="number" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] px-4 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none" placeholder="Örn: 80" />
                                    <p id="profile-waist-error" class="hidden text-[11px] text-red mt-1 ml-2 font-medium">40-200 cm arası olmalı</p>
                                </div>
                            </div>
                            <div class="flex gap-4">
                                <div class="space-y-2 flex-1">
                                    <label for="profile-hip" class="text-h2 font-bold text-ink">Kalça (cm)</label>
                                    <input id="profile-hip" type="number" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] px-4 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none" placeholder="Örn: 100" />
                                    <p id="profile-hip-error" class="hidden text-[11px] text-red mt-1 ml-2 font-medium">40-200 cm arası olmalı</p>
                                </div>
                                <div class="space-y-2 flex-1">
                                    <label for="profile-wrist" class="text-h2 font-bold text-ink">Bilek (cm)</label>
                                    <input id="profile-wrist" type="number" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] px-4 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none" placeholder="Örn: 17" />
                                    <p id="profile-wrist-error" class="hidden text-[11px] text-red mt-1 ml-2 font-medium">10-25 cm arası olmalı</p>
                                </div>
                            </div>
                            <div class="space-y-2">
                                <label for="profile-resting-hr" class="text-h2 font-bold text-ink">Dinlenik Nabız</label>
                                <input id="profile-resting-hr" type="number" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] px-4 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none" placeholder="Örn: 60" />
                                <p id="profile-resting-hr-error" class="hidden text-[11px] text-red mt-1 ml-2 font-medium">30-200 bpm olmalı</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- ==========================================
                 4. ALT EKRAN: AI ASİSTAN (GEMINI)
                 ========================================== -->
            <div id="profile-section-ai" class="profile-sub-section hidden w-full flex flex-col gap-5">
                <div class="w-full bg-page shadow-neo rounded-[28px] p-container-padding flex flex-col gap-4">
                    <div class="flex items-center gap-3">
                        <span class="mzr-icon text-purple">
                            <span class="material-symbols-rounded text-[22px]">smart_toy</span>
                        </span>
                        <div class="flex flex-col min-w-0">
                            <span class="text-ink font-title-md text-title-md font-bold">Gemini API Anahtarı</span>
                            <span class="text-xs text-ink-2">Sohbet asistanı ve yemek fotoğrafı analizi için</span>
                        </div>
                    </div>

                    <div id="profile-ai-content" class="space-y-4">
                        <div class="flex items-center justify-between gap-2">
                            <p class="text-xs text-ink-2">Gemini API anahtarını Google AI Studio'dan oluşturabilirsin.</p>
                            <button type="button" onclick="window.openGeminiKeyHelp()" class="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold text-purple bg-page active:scale-95" style="box-shadow: var(--raised-sm);">Nasıl alırım?</button>
                        </div>

                        <div class="space-y-2">
                            <div class="relative flex items-center">
                                <input id="profile-gemini-apikey" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] pl-4 pr-10 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none rounded-xl" placeholder="Gemini API anahtarın" type="password" autocomplete="off"/>
                                <span class="material-symbols-rounded absolute right-3 text-ink-2 cursor-pointer select-none" onclick="const input = document.getElementById('profile-gemini-apikey'); input.type = input.type === 'password' ? 'text' : 'password'; this.innerText = input.type === 'password' ? 'visibility_off' : 'visibility';">visibility_off</span>
                            </div>
                        </div>

                        <button type="button" id="profile-save-ai-btn" class="w-full min-h-[48px] mzr-primary rounded-[32px] py-3 flex items-center justify-center gap-2 transition">
                            <span class="material-symbols-rounded text-sm">save</span>
                            Anahtarı Kaydet
                        </button>
                        <p id="profile-ai-msg" class="text-sm text-center min-h-[20px]"></p>
                    </div>
                </div>

                <!-- Asistanın hafızası (ai_notes) -->
                <div class="w-full flex flex-col gap-3">
                    <div class="flex items-center gap-3">
                        <span class="mzr-icon text-purple">
                            <span class="material-symbols-rounded text-[22px]">psychology</span>
                        </span>
                        <div class="flex flex-col min-w-0">
                            <span class="text-ink font-title-md text-title-md font-bold">Asistanın hatırladıkları</span>
                            <span class="text-xs text-ink-2">Silmek için sola kaydır</span>
                        </div>
                    </div>
                    <div id="profile-ai-notes" class="mzr-group"></div>
                </div>
            </div>

            <!-- ==========================================
                 5. ALT EKRAN: GÖRÜNÜM VE REHBER
                 ========================================== -->
            <div id="profile-section-appearance" class="profile-sub-section hidden w-full flex flex-col gap-4">
                <!-- Renk teması -->
                <div class="w-full bg-page shadow-neo rounded-[28px] p-container-padding flex flex-col gap-4">
                    <div class="flex items-center gap-3 min-w-0">
                        <span class="mzr-icon text-blue">
                            <span class="material-symbols-rounded text-[22px]">tune</span>
                        </span>
                        <div class="flex flex-col min-w-0">
                            <span id="theme-picker-title" class="text-ink font-title-md text-title-md font-bold">Tema</span>
                            <span class="text-xs text-ink-2">Uygulamanın renklerini seç</span>
                        </div>
                    </div>
                    <div id="theme-picker" class="mzr-themes" role="radiogroup" aria-labelledby="theme-picker-title">
                        <button type="button" role="radio" aria-checked="false" data-palette="buz"><i></i>Buz</button>
                        <button type="button" role="radio" aria-checked="false" data-palette="kum"><i></i>Kum</button>
                        <button type="button" role="radio" aria-checked="false" data-palette="adacayi"><i></i>Adaçayı</button>
                        <button type="button" role="radio" aria-checked="false" data-palette="gul"><i></i>Gül</button>
                        <button type="button" role="radio" aria-checked="false" data-palette="lavanta"><i></i>Lavanta</button>
                        <button type="button" role="radio" aria-checked="false" data-palette="grafit"><i></i>Grafit</button>
                    </div>
                </div>

                <!-- Appearance / Dark Mode Toggle -->
                <div class="w-full bg-page shadow-neo rounded-[28px] p-container-padding flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                        <span class="mzr-icon text-blue">
                            <span class="material-symbols-rounded text-[22px]">dark_mode</span>
                        </span>
                        <div class="flex flex-col min-w-0">
                            <span class="text-ink font-title-md text-title-md font-bold">Koyu Mod</span>
                            <span class="text-xs text-ink-2">Seçtiğin temanın gece görünümü</span>
                        </div>
                    </div>
                    <label class="relative inline-flex items-center cursor-pointer shrink-0" style="width: 42px; height: 24px;">
                        <input id="theme-toggle-checkbox" type="checkbox" class="sr-only" onchange="window.toggleDarkTheme(this.checked)">
                        <span id="theme-toggle-track" style="display: block; width: 42px; height: 24px; border-radius: 9999px; background-color: var(--track); transition: background-color 0.2s ease; position: relative;">
                            <span id="theme-toggle-knob" style="display: block; width: 18px; height: 18px; border-radius: 9999px; background-color: #fff; box-shadow: var(--raised-sm); position: absolute; top: 3px; left: 3px; transition: transform 0.2s ease;"></span>
                        </span>
                    </label>
                </div>

                <!-- Onboarding Guide Restore Row -->
                <button type="button" id="profile-reset-onboarding-btn" onclick="window.resetOnboardingGuide()" class="w-full min-h-[56px] bg-page shadow-neo rounded-[28px] p-container-padding flex items-center justify-between gap-3 active:scale-[0.99] transition-transform text-left">
                    <span class="flex items-center gap-3 min-w-0">
                        <span class="mzr-icon text-green">
                            <span class="material-symbols-rounded text-[22px]">checklist</span>
                        </span>
                        <span class="flex flex-col min-w-0">
                            <span class="text-ink font-title-md text-title-md font-bold">Başlangıç rehberini tekrar göster</span>
                            <span class="text-xs text-ink-2">Ana sayfadaki kurulum adımlarını yeniden aç</span>
                        </span>
                    </span>
                    <span class="material-symbols-rounded text-ink-2 shrink-0">chevron_right</span>
                </button>

                <!-- Guided Tour Manual Start Row -->
                <button type="button" id="profile-start-tour-btn" onclick="window.startAppTour()" class="w-full min-h-[56px] bg-page shadow-neo rounded-[28px] p-container-padding flex items-center justify-between gap-3 active:scale-[0.99] transition-transform text-left">
                    <span class="flex items-center gap-3 min-w-0">
                        <span class="mzr-icon text-purple">
                            <span class="material-symbols-rounded text-[22px]">tour</span>
                        </span>
                        <span class="flex flex-col min-w-0">
                            <span class="text-ink font-title-md text-title-md font-bold">Uygulama turunu başlat</span>
                            <span class="text-xs text-ink-2">Ekran üstü adım adım rehberi yeniden izle</span>
                        </span>
                    </span>
                    <span class="material-symbols-rounded text-ink-2 shrink-0">chevron_right</span>
                </button>
            </div>

            <!-- ==========================================
                 6. ALT EKRAN: VERİ YEDEKLEME
                 ========================================== -->
            <div id="profile-section-backup" class="profile-sub-section hidden w-full flex flex-col gap-5">
                <div class="w-full bg-page shadow-neo rounded-[28px] p-container-padding flex flex-col gap-4">
                    <div class="flex items-center gap-3">
                        <span class="mzr-icon text-blue">
                            <span class="material-symbols-rounded text-[22px]">save</span>
                        </span>
                        <div class="flex flex-col min-w-0">
                            <span class="text-ink font-title-md text-title-md font-bold">Veri Yedekleme (JSON)</span>
                            <span class="text-xs text-ink-2">Bütün kayıtların: finans, beslenme, spor, ilaç, listeler, hatırlatıcılar, İngilizce, okuma ve oyunlar</span>
                        </div>
                    </div>
                    <div class="grid grid-cols-2 gap-3 pt-1">
                        <button type="button" id="profile-export-json-btn" class="min-h-[48px] py-3 px-3 rounded-2xl bg-page text-xs font-bold text-ink flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform" style="box-shadow: var(--raised);">
                            <span class="material-symbols-rounded text-[18px] text-blue">download</span>
                            Yedek İndir
                        </button>
                        <button type="button" id="profile-import-json-btn" class="min-h-[48px] py-3 px-3 rounded-2xl bg-page text-xs font-bold text-ink flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform" style="box-shadow: var(--raised);">
                            <span class="material-symbols-rounded text-[18px] text-green">upload</span>
                            Geri Yükle
                        </button>
                        <input type="file" id="profile-import-json-input" accept="application/json,.json" class="hidden">
                    </div>
                    <p id="profile-backup-msg" class="text-xs text-center text-ink-2 min-h-[14px]"></p>
                </div>
            </div>

            <!-- ==========================================
                 7. ALT EKRAN: GÜVENLİK (ŞİFRE DEĞİŞTİR)
                 ========================================== -->
            <div id="profile-section-security" class="profile-sub-section hidden w-full flex flex-col gap-5">
                <div class="w-full bg-page shadow-neo rounded-[28px] p-container-padding flex flex-col gap-4">
                    <div class="flex items-center gap-3">
                        <span class="mzr-icon text-amber">
                            <span class="material-symbols-rounded text-[22px]">lock</span>
                        </span>
                        <div class="flex flex-col min-w-0">
                            <span class="text-ink font-title-md text-title-md font-bold">Şifre Değiştir</span>
                            <span class="text-xs text-ink-2">E-posta ile giriş yapan hesaplar için</span>
                        </div>
                    </div>

                    <form id="profile-password-content" class="space-y-4 pt-1" onsubmit="event.preventDefault();">
                        <input type="text" name="username" autocomplete="username" class="hidden" style="display:none;" aria-hidden="true">

                        <div class="relative">
                            <input id="profile-current-password" autocomplete="current-password" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] pl-4 pr-10 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none rounded-xl" placeholder="Mevcut Şifre" type="password"/>
                            <span class="material-symbols-rounded absolute right-3 top-1/2 -translate-y-1/2 text-ink-2" style="font-variation-settings: 'FILL' 0;">lock</span>
                        </div>

                        <div class="relative">
                            <input id="profile-new-password" autocomplete="new-password" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] pl-4 pr-10 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none rounded-xl" placeholder="Yeni Şifre" type="password"/>
                            <span class="material-symbols-rounded absolute right-3 top-1/2 -translate-y-1/2 text-ink-2" style="font-variation-settings: 'FILL' 0;">lock</span>
                        </div>

                        <div class="relative">
                            <input id="profile-confirm-password" autocomplete="new-password" class="w-full bg-fill text-ink font-body-lg text-body-lg rounded-[32px] pl-4 pr-10 py-3 border-0 focus:ring-2 focus:ring-blue transition-shadow placeholder-outline-variant shadow-neo-inset border-none rounded-xl" placeholder="Yeni Şifre (Tekrar)" type="password"/>
                            <span class="material-symbols-rounded absolute right-3 top-1/2 -translate-y-1/2 text-ink-2" style="font-variation-settings: 'FILL' 0;">lock</span>
                        </div>

                        <button type="button" id="profile-update-password-btn" class="w-full min-h-[48px] mzr-primary rounded-[32px] py-3 flex items-center justify-center gap-2 transition">
                            <span class="material-symbols-rounded text-sm" style="font-variation-settings: 'FILL' 0;">update</span>
                            Şifreyi Güncelle
                        </button>
                        <p id="profile-password-msg" class="text-sm text-center min-h-[20px]"></p>
                    </form>
                </div>
            </div>

            <!-- ==========================================
                 8. ALT EKRAN: HESAP VE GİZLİLİK (RİSKLİ İŞLEMLER)
                 ========================================== -->
            <div id="profile-section-danger" class="profile-sub-section hidden w-full flex flex-col gap-5">
                <div class="w-full bg-page shadow-neo rounded-[28px] p-container-padding flex flex-col gap-4">
                    <div class="flex items-center gap-3">
                        <span class="mzr-icon text-red">
                            <span class="material-symbols-rounded text-[22px]">delete_forever</span>
                        </span>
                        <div class="flex flex-col min-w-0">
                            <span class="text-ink font-title-md text-title-md font-bold">Hesap ve Gizlilik</span>
                            <span class="text-xs text-ink-2">Tüm verilerini ve hesabını kalıcı olarak sil</span>
                        </div>
                    </div>
                    <p class="text-xs text-ink-2 leading-relaxed">Bu işlem profil, finans, kalori, su, ilaç, antrenman, kitap ve film kayıtların dahil tüm kişisel verilerini ve hesabını geri alınamayacak şekilde siler.</p>
                    <button type="button" id="profile-delete-account-btn" class="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-page text-xs font-bold text-red flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform" style="box-shadow: var(--raised);">
                        <span class="material-symbols-rounded text-[18px]">person_remove</span>
                        Hesabımı ve Tüm Verilerimi Sil
                    </button>
                    <p id="profile-delete-msg" class="text-xs text-center text-ink-2 min-h-[14px]"></p>
                </div>
            </div>

        </main>
    </section>

    <div id="profile-unsaved-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="profile-unsaved-modal-title">
        <div id="profile-unsaved-backdrop" class="mzr-scrim"></div>
        <div id="profile-unsaved-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="profile-unsaved-modal-title">Kaydedilmemiş değişiklikler</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <p class="mzr-text">Kaydetmeden çıkarsan bu ekranda yaptığın değişiklikler silinecek.</p>
            </div>
            <div class="mzr-foot">
                <button type="button" id="profile-unsaved-leave-btn" class="mzr-btn mzr-danger-soft">Çık</button>
                <button type="button" id="profile-unsaved-stay-btn" class="mzr-btn mzr-primary">Burada Kal</button>
            </div>
        </div>
    </div>
`);
