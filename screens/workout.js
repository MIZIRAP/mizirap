// Antrenman, programlar, ilerleme ve hareketler: ekranın ve pencerelerinin HTML'i. İşleyişi workout.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-workout" class="view hidden bg-page text-ink min-h-[100dvh] pb-32">
<!-- Top App Bar -->
<header class="page-bar">
            <h1>Spor</h1>
        </header>

<!-- Main Content Container -->
<main class="flex-1 w-full max-w-md mx-auto px-container-padding pb-32 flex flex-col gap-6 pt-4">

    <!-- Featured Workout Card -->
    <section class="flex flex-col gap-4">
        <div class="mzr-card">
            <div class="p-6 flex flex-col gap-4">

            <div class="flex justify-between items-start">
                <div>
                    <h2 class="text-xs font-bold text-ink-2 uppercase tracking-wider mb-1">Antrenman</h2>
                    <h3 class="text-2xl font-bold text-ink mb-2 sync-split-title" id="workout-split-title">Antrenman</h3>
                    <p class="text-sm font-medium text-ink-2 sync-split-desc" id="workout-split-desc"></p>
                    <div class="flex items-center gap-2 mt-4 sync-split-indicator" id="workout-day-indicator"></div>
                </div>
                <div class="w-12 h-12 rounded-full bg-page flex items-center justify-center shrink-0" style="background-color: var(--bg); box-shadow: var(--inset);">
                    <span class="material-symbols-rounded text-blue text-xl">fitness_center</span>
                </div>
            </div>

            <button type="button" data-action="startActiveSession" class="mzr-btn mzr-primary w-full mt-2">
                <span class="material-symbols-rounded" aria-hidden="true">play_arrow</span>
                <span>Antrenmanı Başlat</span>
            </button>

            <div class="text-center mt-2">
                <button type="button" onclick="history.pushState({view: 'view-my-splits'}, '', '?view=view-my-splits'); window.showView('view-my-splits');" class="mzr-hit-text text-xs font-medium text-ink-2 hover:text-ink transition-colors">Farklı bir program seç</button>
            </div>
            </div>
        </div>
    </section>


    <section>
        <div class="flex flex-col gap-4 mt-6">
            <a href="#" class="bg-page p-4 rounded-2xl flex items-center justify-between active:scale-[0.99] transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);" onclick="history.pushState({view: 'view-exercise-library'}, '', '?view=view-exercise-library'); window.showView('view-exercise-library'); return false;">
                <div class="flex items-center gap-4">
                    <div class="w-10 h-10 rounded-full bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                        <span class="material-symbols-rounded text-blue">book</span>
                    </div>
                    <div>
                        <h4 class="font-bold text-sm text-ink">Egzersiz Kütüphanesi</h4>
                        <p class="text-xs font-medium text-ink-2 mt-0.5">Tüm hareketler ve detayları</p>
                    </div>
                </div>
                <span class="material-symbols-rounded text-ink">chevron_right</span>
            </a>
            
            <a href="#" class="bg-page p-4 rounded-2xl flex items-center justify-between active:scale-[0.99] transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);" onclick="history.pushState({view: 'view-progress'}, '', '?view=view-progress'); window.showView('view-progress'); return false;">
                <div class="flex items-center gap-4">
                    <div class="w-10 h-10 rounded-full bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                        <span class="material-symbols-rounded text-blue">show_chart</span>
                    </div>
                    <div>
                        <h4 class="font-bold text-sm text-ink">İlerleme Takibi</h4>
                        <p class="text-xs font-medium text-ink-2 mt-0.5">Geçmiş performans ve PR özetleri</p>
                    </div>
                </div>
                <span class="material-symbols-rounded text-ink">chevron_right</span>
            </a>
            
            <a href="#" class="bg-page p-4 rounded-2xl flex items-center justify-between active:scale-[0.99] transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);" onclick="history.pushState({view: 'view-my-splits'}, '', '?view=view-my-splits'); window.showView('view-my-splits'); return false;">
                <div class="flex items-center gap-4">
                    <div class="w-10 h-10 rounded-full bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                        <span class="material-symbols-rounded text-blue">fitness_center</span>
                    </div>
                    <div>
                        <h4 class="font-bold text-sm text-ink">Split Programlarım</h4>
                        <p class="text-xs font-medium text-ink-2 mt-0.5">Oluşturduğun tüm antrenman şablonları</p>
                    </div>
                </div>
                <span class="material-symbols-rounded text-ink">chevron_right</span>
            </a>

            <a href="#" class="bg-page p-4 rounded-2xl flex items-center justify-between active:scale-[0.99] transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);" onclick="history.pushState({view: 'view-stretch'}, '', '?view=view-stretch'); window.showView('view-stretch'); return false;">
                <div class="flex items-center gap-4">
                    <div class="w-10 h-10 rounded-full bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                        <span class="material-symbols-rounded text-blue">accessibility_new</span>
                    </div>
                    <div>
                        <h4 class="font-bold text-sm text-ink">Esneme ve Fizyoterapi</h4>
                        <p class="text-xs font-medium text-ink-2 mt-0.5">Kendi seansların ve bölgesel programlar</p>
                    </div>
                </div>
                <span class="material-symbols-rounded text-ink">chevron_right</span>
            </a>

            <a href="#" class="bg-page p-4 rounded-2xl flex items-center justify-between active:scale-[0.99] transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);" onclick="history.pushState({view: 'view-body'}, '', '?view=view-body'); window.showView('view-body'); return false;">
                <div class="flex items-center gap-4">
                    <div class="w-10 h-10 rounded-full bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                        <span class="material-symbols-rounded text-blue">monitor_weight</span>
                    </div>
                    <div>
                        <h4 class="font-bold text-sm text-ink">Vücut ve Uyku</h4>
                        <p class="text-xs font-medium text-ink-2 mt-0.5">Kilo, ölçü ve uyku geçmişin</p>
                    </div>
                </div>
                <span class="material-symbols-rounded text-ink">chevron_right</span>
            </a>

            <a href="#" class="bg-page p-4 rounded-2xl flex items-center justify-between active:scale-[0.99] transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);" onclick="window.openChallenge('pushup'); return false;">
                <div class="flex items-center gap-4">
                    <div class="w-10 h-10 rounded-full bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                        <span class="material-symbols-rounded text-blue">sports_gymnastics</span>
                    </div>
                    <div>
                        <h4 class="font-bold text-sm text-ink">100 Şınav</h4>
                        <p id="challenge-sub-pushup" class="text-xs font-medium text-ink-2 mt-0.5">5 setlik kişisel şınav programı</p>
                    </div>
                </div>
                <span class="material-symbols-rounded text-ink">chevron_right</span>
            </a>

            <a href="#" class="bg-page p-4 rounded-2xl flex items-center justify-between active:scale-[0.99] transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);" onclick="window.openChallenge('situp'); return false;">
                <div class="flex items-center gap-4">
                    <div class="w-10 h-10 rounded-full bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                        <span class="material-symbols-rounded text-blue">self_improvement</span>
                    </div>
                    <div>
                        <h4 class="font-bold text-sm text-ink">100 Mekik</h4>
                        <p id="challenge-sub-situp" class="text-xs font-medium text-ink-2 mt-0.5">5 setlik kişisel mekik programı</p>
                    </div>
                </div>
                <span class="material-symbols-rounded text-ink">chevron_right</span>
            </a>

            <a href="#" class="bg-page p-4 rounded-2xl flex items-center justify-between active:scale-[0.99] transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);" onclick="window.openChallenge('pullup'); return false;">
                <div class="flex items-center gap-4">
                    <div class="w-10 h-10 rounded-full bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                        <span class="material-symbols-rounded text-blue">bolt</span>
                    </div>
                    <div>
                        <h4 class="font-bold text-sm text-ink">50 Barfiks</h4>
                        <p id="challenge-sub-pullup" class="text-xs font-medium text-ink-2 mt-0.5">5 setlik kişisel barfiks programı</p>
                    </div>
                </div>
                <span class="material-symbols-rounded text-ink">chevron_right</span>
            </a>
        </div>
    </section>
</main>
</section>

    <section id="view-my-splits" class="view hidden bg-page min-h-[100dvh] text-ink antialiased font-body-lg pb-[100px]">
        <div class="max-w-md mx-auto relative h-full flex flex-col">
            <!-- Header -->
            <header class="page-bar">
            <h1>Split Programlarım</h1>
            <button type="button" class="page-btn" onclick="if(window.openNewSplitModal) window.openNewSplitModal()" aria-label="Ekle"><span class="material-symbols-rounded">add</span></button>
        </header>

            <main class="flex-1 px-6 flex flex-col pt-4 gap-6 pb-24">
                <section class="flex flex-col gap-4">
                    <div class="mzr-card">
                        <div class="p-5 flex flex-col gap-5">
                            
                            <!-- Top Header (Badge & Actions) -->
                            <div class="flex items-center justify-between">
                                <!-- Status Icon -->
                                <div class="w-9 h-9 flex items-center justify-center rounded-2xl bg-page text-ink" style="box-shadow: var(--raised);" title="Aktif Program">
                                    <span class="material-symbols-rounded text-[18px]">check_circle</span>
                                </div>
                                <!-- Actions -->
                                <div class="flex items-center gap-3">
                                    <button id="active-split-edit-btn" aria-label="Programı düzenle" class="w-9 h-9 flex items-center justify-center rounded-2xl bg-page active:scale-95 transition-transform text-ink-2 hover:text-ink" style="box-shadow: var(--raised);">
                                        <span class="material-symbols-rounded text-[15px]">edit</span>
                                    </button>
                                </div>
                            </div>

                            <!-- Title & Subtitle -->
                            <div class="mt-1">
                                <h3 class="text-xl font-bold text-ink mb-1" id="edit-split-title">Program Adı</h3>
                                <p class="text-xs font-medium text-ink-2" id="edit-split-desc">Özel Antrenman Şablonu</p>
                            </div>

                            <!-- Stats (Days & Exercises) -->
                            <div class="grid grid-cols-2 gap-4">
                                <div class="bg-page rounded-2xl p-4 flex flex-col items-center justify-center gap-1" style="box-shadow: var(--inset);">
                                    <span class="text-[11px] font-medium text-ink-2">Haftalık</span>
                                    <span class="text-[15px] font-bold text-ink" id="edit-split-days-count">0 Gün</span>
                                </div>
                                <div class="bg-page rounded-2xl p-4 flex flex-col items-center justify-center gap-1" style="box-shadow: var(--inset);">
                                    <span class="text-[11px] font-medium text-ink-2">Egzersiz</span>
                                    <span class="text-[15px] font-bold text-ink" id="edit-split-exercises-count">0 Hareket</span>
                                </div>
                            </div>

                            <!-- Days Tabs -->
                            <div class="flex items-center gap-3 overflow-x-auto hide-scrollbar pt-2 pb-2" id="edit-split-days-tabs">
                                <!-- JS will populate this -->
                            </div>

                        </div>
                    </div>
                </section>

                <section class="flex flex-col gap-4 mt-2">
                    <div class="flex items-center justify-between">
                        <div class="flex items-center gap-2">
                            <h3 class="text-h2 font-bold text-ink" id="edit-split-day-title">Gün Egzersiz Akışı</h3>
                        </div>
                        <button class="mzr-hit-text flex items-center gap-1 text-blue active:scale-95 transition-transform font-bold" id="btn-add-exercise-to-day">
                            <span class="material-symbols-rounded text-[18px]">add_circle</span>
                            <span class="text-sm">Hareket Ekle</span>
                        </button>
                    </div>

                    <!-- Exercises List -->
                    <div class="flex flex-col gap-3" id="edit-split-exercises-list">
                        <!-- JS will populate exercises here -->
                    </div>
                </section>

                <!-- Diğer Programlar (Other Splits) -->
                <section class="flex flex-col gap-4 mt-8" id="other-splits-section">
                    <div class="flex items-center justify-between">
                        <h3 class="text-h2 font-bold text-ink">Diğer Programlar</h3>
                    </div>
                    <div class="flex flex-col gap-4" id="other-splits-list">
                        <!-- JS will populate other splits here -->
                    </div>
                </section>

                <!-- Yeni Program Oluştur Butonu -->
                <div class="mt-8 mb-6">
                    <button type="button" class="mzr-btn mzr-secondary w-full" onclick="if(window.openNewSplitModal) window.openNewSplitModal()">
                        <span class="material-symbols-rounded" aria-hidden="true">add</span>
                        <span>Yeni Program Oluştur</span>
                    </button>
                </div>
            </main>
        </div>
    </section>

    <section id="view-progress" class="view hidden bg-page min-h-[100dvh] text-ink antialiased font-body-lg pb-[100px]">
        <div class="max-w-md mx-auto relative h-full flex flex-col">
            <!-- Header -->
            <header class="page-bar">
            <h1>İlerleme</h1>
            <button type="button" class="page-btn" id="btn-delete-progress" aria-label="İlerleme Verimi Sil"><span class="material-symbols-rounded">delete_sweep</span></button>
        </header>

            <main class="flex-1 px-6 flex flex-col pt-4 gap-6 pb-24">
                
                <!-- Summary Cards -->
                <section class="grid grid-cols-3 gap-3">
                    <div class="neo-surface-small p-3 flex flex-col items-center justify-center gap-1 text-center" style="background-color: var(--bg); box-shadow: var(--raised); border-radius: 12px;">
                        <span class="text-[10px] font-bold text-ink-2 uppercase tracking-wider">Takip Edilen</span>
                        <span class="text-lg font-bold text-ink" id="prog-stat-tracked">0</span>
                    </div>
                    <div class="neo-surface-small p-3 flex flex-col items-center justify-center gap-1 text-center" style="background-color: var(--bg); box-shadow: var(--raised); border-radius: 12px;">
                        <span class="text-[10px] font-bold text-ink-2 uppercase tracking-wider">Toplam</span>
                        <span class="text-lg font-bold text-ink" id="prog-stat-sessions">0</span>
                    </div>
                    <div class="neo-surface-small p-3 flex flex-col items-center justify-center gap-1 text-center" style="background-color: var(--bg); box-shadow: var(--raised); border-radius: 12px;">
                        <span class="text-[10px] font-bold text-ink-2 uppercase tracking-wider">Hacim</span>
                        <span class="text-lg font-bold text-ink-2" id="prog-stat-volume">%0</span>
                    </div>
                </section>

                <!-- Search Box -->
                <section>
                    <div class="mzr-search">
                        <span class="material-symbols-rounded text-ink-2">search</span>
                        <input id="progress-search-input" class="bg-transparent border-none focus:ring-0 text-sm w-full p-0 text-ink" placeholder="Egzersiz ara" type="text" oninput="if(window.handleProgressSearch) window.handleProgressSearch(this.value)"/>
                    </div>
                </section>

                <!-- Filter Chips -->
                <section>
                    <div class="mzr-chips is-scroll" id="progress-filter-container">
                        <button onclick="if(window.filterProgress) window.filterProgress('Tümü', this)" class="mzr-chip is-on filter-chip">Tümü</button>
                        <button onclick="if(window.filterProgress) window.filterProgress('Göğüs', this)" class="mzr-chip filter-chip">Göğüs</button>
                        <button onclick="if(window.filterProgress) window.filterProgress('Sırt', this)" class="mzr-chip filter-chip">Sırt</button>
                        <button onclick="if(window.filterProgress) window.filterProgress('Omuz', this)" class="mzr-chip filter-chip">Omuz</button>
                        <button onclick="if(window.filterProgress) window.filterProgress('Biceps', this)" class="mzr-chip filter-chip">Biceps</button>
                        <button onclick="if(window.filterProgress) window.filterProgress('Triceps', this)" class="mzr-chip filter-chip">Triceps</button>
                        <button onclick="if(window.filterProgress) window.filterProgress('Bacak', this)" class="mzr-chip filter-chip">Bacak</button>
                        <button onclick="if(window.filterProgress) window.filterProgress('Karın', this)" class="mzr-chip filter-chip">Karın</button>
                        <button onclick="if(window.filterProgress) window.filterProgress('Kalça', this)" class="mzr-chip filter-chip">Kalça</button>
                    </div>
                </section>

                <!-- Exercise List Container -->
                <div id="progress-list-container" class="flex flex-col gap-4 flex-1 pb-32">
                    <div class="flex justify-center items-center py-8"><div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue"></div></div>
                </div>
                
                <!-- Info Note -->
                <p class="text-center text-xs text-ink-2 mt-4 px-4 leading-relaxed">Grafik metriği her seanstaki toplam hacmi (set × tekrar × ağırlık) gösterir.</p>
                
            </main>
        </div>
    </section>

    <section id="view-exercise-detail" class="view hidden fixed inset-0 z-[100] bg-page min-h-[100dvh] text-ink antialiased font-body-lg pb-[100px] overflow-y-auto w-full h-[100dvh]">
        <div class="max-w-md mx-auto relative min-h-full flex flex-col bg-page shadow-2xl">
            <!-- Header -->
            <header class="page-bar">
            <h1 id="ex-detail-name">Egzersiz Adı</h1>
        </header>

            <main class="flex-1 overflow-y-auto px-container-padding pb-6 space-y-6 mt-4">
                <div class="flex items-center gap-2">
                    <span id="ex-detail-cat" class="bg-track text-ink text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider">Kategori</span>
                    <span id="ex-detail-equip" class="bg-track text-ink text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider">Ekipman</span>
                </div>
                
                <!-- Summary 3-Grid -->
                <div class="grid grid-cols-3 gap-3">
                    <div class="bg-page p-3 rounded-2xl flex flex-col items-center justify-center text-center" style="box-shadow: var(--inset);">
                        <span class="text-[10px] font-bold text-ink-2 uppercase tracking-wider">PR</span>
                        <div id="ex-detail-pr" class="text-lg font-bold text-ink mt-1 leading-tight">-</div>
                    </div>
                    <div class="bg-page p-3 rounded-2xl flex flex-col items-center justify-center text-center" style="box-shadow: var(--inset);">
                        <span class="text-[10px] font-bold text-ink-2 uppercase tracking-wider">Max Hacim</span>
                        <div id="ex-detail-max-vol" class="text-lg font-bold text-ink mt-1 leading-tight">-</div>
                    </div>
                    <div class="bg-page p-3 rounded-2xl flex flex-col items-center justify-center text-center" style="box-shadow: var(--inset);">
                        <span class="text-[10px] font-bold text-ink-2 uppercase tracking-wider">Seanslar</span>
                        <div id="ex-detail-total-sessions" class="text-lg font-bold text-ink mt-1 leading-tight">0</div>
                    </div>
                </div>

                <!-- Chart Container -->
                <div class="bg-page p-4 rounded-[24px]" style="box-shadow: var(--raised);">
                    <div class="flex justify-between items-center mb-4">
                        <h3 class="text-h2 font-bold text-ink">Hacim Trendi</h3>
                        <div class="flex bg-page p-1 rounded-xl" style="box-shadow: var(--inset);">
                            <button id="ex-chart-filter-10" onclick="updateExChartFilter(10)" class="px-3 py-1 rounded-lg text-xs font-semibold text-ink bg-page transition" style="box-shadow: var(--raised-sm);">Son 10</button>
                            <button id="ex-chart-filter-20" onclick="updateExChartFilter(20)" class="px-3 py-1 rounded-lg text-xs font-semibold text-ink-2 transition">Son 20</button>
                            <button id="ex-chart-filter-all" onclick="updateExChartFilter('all')" class="px-3 py-1 rounded-lg text-xs font-semibold text-ink-2 transition">Tümü</button>
                        </div>
                    </div>
                    <div class="h-40 w-full relative">
                        <canvas id="ex-detail-chart"></canvas>
                    </div>
                </div>

                <!-- Session History List -->
                <div>
                    <h3 class="text-h2 font-bold text-ink mb-3">Seans Geçmişi</h3>
                    <div id="ex-detail-history-list" class="flex flex-col gap-4">
                        <!-- Items will be injected here -->
                    </div>
                    
                    <div class="w-full mt-6 text-center">
                        <button id="ex-detail-load-more" onclick="loadMoreExHistory()" class="hidden mx-auto bg-page px-6 py-2 rounded-full text-sm font-bold text-ink-2 active:scale-95 transition-transform" style="box-shadow: var(--raised);">
                            Daha Fazla Yükle
                        </button>
                    </div>
                </div>

            </main>
        </div>
    </section>

    <section id="view-exercise-library" class="view hidden bg-page min-h-[100dvh] text-ink antialiased font-body-lg pb-[100px]">
        <div class="max-w-md mx-auto relative h-full flex flex-col">
            <!-- Header -->
            <header class="page-bar">
            <h1>Egzersiz Kütüphanesi</h1>
            <button type="button" class="page-btn" onclick="openAddExerciseSheet()" aria-label="Ekle"><span class="material-symbols-rounded">add</span></button>
        </header>

            <main class="flex-1 px-6 flex flex-col pt-4 gap-6 pb-24">
                <!-- Search Box -->
                <section>
                    <div class="mzr-search">
                        <span class="material-symbols-rounded text-ink-2">search</span>
                        <input id="exercise-search-input" oninput="handleExerciseSearch(this.value)" class="bg-transparent border-none focus:ring-0 text-sm w-full p-0 text-ink" placeholder="Egzersiz ara" type="text"/>
                    </div>
                </section>

                <!-- Filter Chips -->
                <section>
                    <div class="mzr-chips is-scroll">
                        <button onclick="filterExercises('Tümü', this)" class="mzr-chip is-on filter-chip">Tümü</button>
                        <button onclick="filterExercises('Favoriler', this)" class="mzr-chip filter-chip">Favoriler</button>
                        <button onclick="filterExercises('Göğüs', this)" class="mzr-chip filter-chip">Göğüs</button>
                        <button onclick="filterExercises('Sırt', this)" class="mzr-chip filter-chip">Sırt</button>
                        <button onclick="filterExercises('Omuz', this)" class="mzr-chip filter-chip">Omuz</button>
                        <button onclick="filterExercises('Biceps', this)" class="mzr-chip filter-chip">Biceps</button>
                        <button onclick="filterExercises('Triceps', this)" class="mzr-chip filter-chip">Triceps</button>
                        <button onclick="filterExercises('Bacak', this)" class="mzr-chip filter-chip">Bacak</button>
                        <button onclick="filterExercises('Karın', this)" class="mzr-chip filter-chip">Karın</button>
                        <button onclick="filterExercises('Kalça', this)" class="mzr-chip filter-chip">Kalça</button>
                    </div>
                </section>

                <!-- Exercise List Container -->
                <div id="exercise-list-container" class="flex flex-col gap-6 flex-1 overflow-y-auto no-scrollbar pb-32"></div>
            </main>
        </div>

    </section>

    <section id="view-active-session" class="view hidden bg-page min-h-[100dvh] text-ink font-body-lg pb-[100px] overflow-y-auto">
        <h1 id="session-day-title" class="hidden">Antrenman</h1>
        <!-- 1. Top Bar -->
        <header class="page-bar is-fixed">
            <span class="material-symbols-rounded text-blue">timer</span>
            <h1 id="session-timer">00:00</h1>
            <button type="button" id="session-finish-btn" class="page-btn is-wide text-red"><span class="material-symbols-rounded">flag</span><span>Bitir</span></button>
        </header>

        <!-- Main Content Canvas -->
        <main class="flex-1 pt-24 pb-32 px-6 flex flex-col max-w-2xl mx-auto w-full gap-4" id="session-exercises-container">
            <!-- Populated by activeSession.js -->
        </main>

        <!-- Setler arası dinlenme -->
        <div id="session-rest" class="hidden" role="group" aria-label="Dinlenme sayacı">
            <button type="button" class="mzr-secondary" data-action="restAdjust" data-delta="-15" aria-label="15 saniye azalt">−15</button>
            <div class="session-rest-main">
                <span id="session-rest-label" role="status">Dinlenme</span>
                <strong id="session-rest-time">1:30</strong>
                <span class="session-rest-track"><span id="session-rest-fill"></span></span>
            </div>
            <button type="button" class="mzr-secondary" data-action="restAdjust" data-delta="15" aria-label="15 saniye ekle">+15</button>
            <button type="button" class="mzr-secondary" data-action="restSkip">Geç</button>
        </div>
    </section>

    <div id="modal-new-day" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="modal-new-day-title">
        <div id="new-day-backdrop" class="mzr-scrim" onclick="if(window.closeNewDayModal) window.closeNewDayModal()"></div>
        <div id="new-day-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="modal-new-day-title">Yeni Gün</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-field">
                    <label class="mzr-label" for="new-day-name-input">Gün Adı</label>
                    <input id="new-day-name-input" type="text" class="mzr-input" placeholder="Örn: Pazartesi veya İtme Günü">
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" class="mzr-btn mzr-primary" onclick="if(window.createNewDayFromPopup) window.createNewDayFromPopup()">Kaydet</button>
            </div>
        </div>
    </div>

    <div id="modal-new-split" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="modal-new-split-title">
        <div id="new-split-backdrop-empty" class="mzr-scrim" onclick="if(window.closeNewSplitModal) window.closeNewSplitModal()"></div>
        <div id="new-split-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="modal-new-split-title">Yeni Program Oluştur</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-field">
                    <span class="mzr-label">Hızlı şablon</span>
                    <div class="mzr-tiles">
                        <button type="button" onclick="if(window.fillSplitTemplate) window.fillSplitTemplate('ppl')"><span class="material-symbols-rounded">bolt</span>PPL</button>
                        <button type="button" onclick="if(window.fillSplitTemplate) window.fillSplitTemplate('upper_lower')"><span class="material-symbols-rounded">fitness_center</span>Upper / Lower</button>
                        <button type="button" onclick="if(window.fillSplitTemplate) window.fillSplitTemplate('full_body')"><span class="material-symbols-rounded">accessibility_new</span>Full Body</button>
                        <button type="button" onclick="if(window.fillSplitTemplate) window.fillSplitTemplate('split')"><span class="material-symbols-rounded">view_quilt</span>Split (Bölgesel)</button>
                    </div>
                </div>
                <div class="mzr-field">
                    <label class="mzr-label" for="new-split-name-input">Program Adı</label>
                    <input id="new-split-name-input" type="text" class="mzr-input" placeholder="Örn: Yaz Hedefi">
                </div>
                <div class="mzr-field">
                    <label class="mzr-label" for="new-split-note-input">Not / Odak Alanı</label>
                    <input id="new-split-note-input" type="text" class="mzr-input" placeholder="Örn: İtme ve çekme odaklı">
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" class="mzr-btn mzr-primary" onclick="if(window.createNewSplitFromPopup) window.createNewSplitFromPopup()">Kaydet</button>
            </div>
        </div>
    </div>

    <div id="modal-exercise-picker" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="modal-exercise-picker-title">
        <div id="exercise-picker-backdrop" class="mzr-scrim" onclick="closeExercisePickerModal()"></div>
        <div id="exercise-picker-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="modal-exercise-picker-title">Hareket Ekle</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-search"><span class="material-symbols-rounded">search</span><input id="exercise-picker-search" type="search" placeholder="Hareket ara" aria-label="Hareket ara"></div>
                <div id="exercise-picker-categories" class="mzr-chips is-scroll">
                    <button type="button" class="mzr-chip is-on" data-action="filterPickerCategory" data-category="Tümü">Tümü</button>
                    <button type="button" class="mzr-chip" data-action="filterPickerCategory" data-category="Göğüs">Göğüs</button>
                    <button type="button" class="mzr-chip" data-action="filterPickerCategory" data-category="Sırt">Sırt</button>
                    <button type="button" class="mzr-chip" data-action="filterPickerCategory" data-category="Omuz">Omuz</button>
                    <button type="button" class="mzr-chip" data-action="filterPickerCategory" data-category="Bacak">Bacak</button>
                    <button type="button" class="mzr-chip" data-action="filterPickerCategory" data-category="Biceps">Biceps</button>
                    <button type="button" class="mzr-chip" data-action="filterPickerCategory" data-category="Triceps">Triceps</button>
                    <button type="button" class="mzr-chip" data-action="filterPickerCategory" data-category="Karın">Karın</button>
                    <button type="button" class="mzr-chip" data-action="filterPickerCategory" data-category="Kalça">Kalça</button>
                </div>
                <div id="exercise-picker-list" class="mzr-group mzr-list"></div>
                <div class="mzr-group">
                    <div class="mzr-row">
                        <span class="mzr-row-label">Set sayısı</span>
                        <span class="mzr-row-value"><span id="picker-set-count">3</span></span>
                        <div class="mzr-step">
                            <button type="button" onclick="window.adjustPickerSets(-1)" aria-label="Set azalt"><span class="material-symbols-rounded">remove</span></button>
                            <button type="button" onclick="window.adjustPickerSets(1)" aria-label="Set artır"><span class="material-symbols-rounded">add</span></button>
                        </div>
                    </div>
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" class="mzr-btn mzr-primary" onclick="window.commitSelectedExercise()">Kaydet</button>
            </div>
        </div>
    </div>

    <div id="deleteProgressModal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="deleteProgressModal-title">
        <div id="delete-progress-backdrop" class="mzr-scrim"></div>
        <div id="deleteProgressModalContent" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="deleteProgressModal-title">İlerleme Verisi Sil</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-between"><span id="delete-progress-count" class="mzr-label">0 seçildi</span><button type="button" id="delete-progress-select-all" class="mzr-link">Tümünü Seç</button></div>
                <div id="delete-progress-list" class="mzr-group mzr-list"></div>
            </div>
            <div class="mzr-foot">
                <button type="button" id="delete-progress-submit" class="mzr-btn mzr-danger" disabled><span id="delete-progress-submit-text">Sil</span></button>
            </div>
        </div>
    </div>

    <div id="exercise-bottom-sheet" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="sheet-exercise-name">
        <div class="mzr-scrim" onclick="closeExerciseSheet()"></div>
        <div id="exercise-bottom-sheet-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="sheet-exercise-name">Egzersiz Adı</h2>
                <button type="button" id="sheet-delete-btn" class="mzr-x is-danger" onclick="deleteCurrentExercise()" aria-label="Hareketi sil"><span class="material-symbols-rounded">delete</span></button>
                <button type="button" id="sheet-fav-btn" class="mzr-x" onclick="toggleSheetFav()" aria-label="Favori"><span class="material-symbols-rounded">star</span></button>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div id="sheet-interactive-map-wrapper" class="mzr-map">
                    <div id="sheet-interactive-map" class="cursor-move"></div>
                    <div class="mzr-zoom">
                        <button type="button" id="zoom-in" aria-label="Yakınlaştır"><span class="material-symbols-rounded">add</span></button>
                        <button type="button" id="zoom-out" aria-label="Uzaklaştır"><span class="material-symbols-rounded">remove</span></button>
                        <button type="button" id="zoom-reset" aria-label="Sıfırla"><span class="material-symbols-rounded">restart_alt</span></button>
                    </div>
                </div>
                <div class="mzr-legend"><span><i></i>Ana kas</span><span class="is-second"><i></i>Yardımcı kas</span></div>
            </div>
        </div>
    </div>

    <div id="add-exercise-bottom-sheet" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="add-exercise-bottom-sheet-title">
        <div class="mzr-scrim" onclick="closeAddExerciseSheet()"></div>
        <div id="add-exercise-bottom-sheet-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="add-exercise-bottom-sheet-title">Hareket Ekle</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <form id="add-exercise-form" class="mzr-stack" onsubmit="event.preventDefault(); saveNewExercise();">
                    <div class="mzr-field">
                        <label class="mzr-label" for="newExerciseName">Hareket Adı</label>
                        <input id="newExerciseName" type="text" class="mzr-input" placeholder="Örn: Flat Barbell Bench Press" required>
                    </div>
                    <div class="mzr-field">
                        <span class="mzr-label">Ana kas grubu</span>
                        <div class="mzr-chips">
                            <label class="mzr-chip"><input type="radio" name="newExerciseMuscle" value="Göğüs" checked><span>Göğüs</span></label>
                            <label class="mzr-chip"><input type="radio" name="newExerciseMuscle" value="Sırt"><span>Sırt</span></label>
                            <label class="mzr-chip"><input type="radio" name="newExerciseMuscle" value="Omuz"><span>Omuz</span></label>
                            <label class="mzr-chip"><input type="radio" name="newExerciseMuscle" value="Bacak"><span>Bacak</span></label>
                            <label class="mzr-chip"><input type="radio" name="newExerciseMuscle" value="Biceps"><span>Biceps</span></label>
                            <label class="mzr-chip"><input type="radio" name="newExerciseMuscle" value="Triceps"><span>Triceps</span></label>
                            <label class="mzr-chip"><input type="radio" name="newExerciseMuscle" value="Karın"><span>Karın</span></label>
                            <label class="mzr-chip"><input type="radio" name="newExerciseMuscle" value="Kalça"><span>Kalça</span></label>
                        </div>
                    </div>
                </form>
            </div>
            <div class="mzr-foot">
                <button type="submit" form="add-exercise-form" class="mzr-btn mzr-primary">Kaydet</button>
            </div>
        </div>
    </div>
`);
