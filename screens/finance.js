// Finans ve Aylık Analiz: ekranın ve pencerelerinin HTML'i. İşleyişi finance.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
<section id="view-finance" class="view hidden bg-page text-ink min-h-[100dvh] flex flex-col font-inter">
<header class="page-bar">
            <h1>Finans</h1>
            <button type="button" class="page-btn" data-action="openFinanceSettingsModal" title="Ayarlar" aria-label="Ayarlar"><span class="material-symbols-rounded">settings</span></button>
        </header>
<main class="flex-1 w-full max-w-md mx-auto px-container-padding pb-32 flex flex-col gap-section-margin pt-4">

<!-- Circular Progress Section -->
<div class="w-full pb-2 relative">
    <div class="flex w-full snap-x snap-mandatory overflow-x-auto hide-scrollbar scroll-smooth" id="finance-month-carousel" style="scroll-behavior: smooth;">
        <!-- Months injected dynamically -->
    </div>
</div>

<section class="flex flex-col items-center justify-center relative"><div class="relative w-64 h-64 flex items-center justify-center rounded-full bg-page" style="background-color: var(--bg); box-shadow: var(--raised);"><svg class="absolute inset-0 w-full h-full" viewbox="0 0 120 120"><circle cx="60" cy="60" fill="transparent" r="50" style="stroke:var(--track)" stroke-width="8"></circle><circle cx="60" cy="60" fill="transparent" r="50" stroke-dasharray="314.159" stroke-dashoffset="117.8" stroke-linecap="round" stroke-width="8" style="transition: stroke-dashoffset 1s ease-in-out;" id="finance-balance-ring"></circle></svg><div class="flex flex-col items-center z-10"><p class="text-[10px] font-bold uppercase tracking-wider text-ink-2 mb-1">Toplam bakiye</p><h2 class="text-3xl font-bold text-ink" id="finance-total-balance">₺0,00</h2><div class="mt-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-soft"><span class="text-[10px] font-bold text-green" id="finance-monthly-trend">▲ +₺0 Bu Ay</span></div></div></div><button class="mt-8 px-8 py-3 rounded-full bg-page text-ink font-bold text-sm active:scale-[0.98] transition-transform flex items-center gap-2" style="background-color: var(--bg); box-shadow: var(--raised);" data-action="openAddTransactionModal"><span class="material-symbols-rounded text-lg">add_circle</span> İşlem ekle</button></section>

<!-- Upcoming Fixed Expenses (Auto-hidden when empty) -->
<section id="finance-upcoming-subs-card" class="hidden rounded-2xl bg-page p-4 flex flex-col gap-2.5" style="background-color: var(--bg); box-shadow: var(--raised);">
    <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
            <span class="material-symbols-rounded text-purple text-[18px]">event_repeat</span>
            <span class="text-xs font-bold text-ink">Yaklaşan Sabit Giderler</span>
        </div>
        <span id="finance-upcoming-subs-total" class="text-xs font-bold text-purple">₺0</span>
    </div>
    <div id="finance-upcoming-subs-list" class="flex flex-col gap-1.5"></div>
</section>

<!-- Weekly Chart Section -->
<section class="flex flex-col gap-card-gap">
    <button class="w-full py-4 rounded-2xl bg-page flex justify-between items-center px-6 active:scale-[0.98] transition-transform" style="background-color: var(--bg); box-shadow: var(--raised);" onclick="history.pushState({view: 'view-finance-detail'}, '', '?view=view-finance-detail'); window.showView('view-finance-detail');">
        <span class="flex items-center gap-3">
            <span class="w-10 h-10 rounded-full bg-page flex items-center justify-center" style="background-color: var(--bg); box-shadow: var(--inset);">
                <span class="material-symbols-rounded text-blue">analytics</span>
            </span>
            <span class="font-bold text-ink text-lg">Aylık Analiz</span>
        </span>
        <span class="material-symbols-rounded text-ink-2">chevron_right</span>
    </button>
</section>

<!-- History Log (Sadece Son 5 İşlem) -->
<section class="flex flex-col gap-3">
    <h3 class="text-h2 font-bold text-ink">Son İşlemler</h3>
    <div class="flex flex-col gap-3" id="finance-recent-transactions">
        <div class="flex justify-center items-center py-8"><div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue"></div></div>
    </div>
</section>
</main>
</section>

<section id="view-finance-detail" class="view hidden bg-page text-ink min-h-[100dvh] pb-32">
<!-- Top App Bar -->
<header class="page-bar">
            <h1>Aylık Analiz</h1>
            <button type="button" class="page-btn" onclick="window.exportFinanceCsv && window.exportFinanceCsv()" title="CSV Dışa Aktar" aria-label="CSV Dışa Aktar"><span class="material-symbols-rounded">download</span></button>
        </header>
<!-- Main Content Container -->
<main class="fin-main w-full max-w-md mx-auto px-container-padding pb-32 pt-4">
    <div id="fd-month-selector" class="fin-month"></div>
    <section id="fd-monthly-status" class="fin-card fin-hero" aria-label="Aylık durum"></section>
    <div id="fd-summary-cards" class="fin-groups" aria-label="Aylık analiz bölümleri"></div>
</main>
</section>

    <div id="finance-detail-sheet" class="mzr-modal fin-drawer-modal hidden" role="dialog" aria-modal="true" aria-labelledby="fd-sheet-title">
        <div id="finance-detail-backdrop" class="mzr-scrim"></div>
        <div id="finance-detail-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="fd-sheet-title">Detay</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div id="fd-sheet-month" class="fin-drawer-month"></div>
            <div class="mzr-body fin-drawer-body">
                <div class="fin-panel hidden" data-panel="flow">
                    <div class="fin-panel-bar"><span class="fin-caption">Gün gün toplanan gider</span><span id="fd-flow-delta" class="fin-chip hidden"></span></div>
                    <div class="fin-card"><div id="fd-flow"></div></div>
                </div>
                <div class="fin-panel hidden" data-panel="kpis">
                    <section id="fd-kpi-grid" class="fin-kpis" aria-label="Göstergeler"></section>
                </div>
                <div class="fin-panel hidden" data-panel="categories">
                    <div class="fin-card"><div id="fd-category-distribution" class="fin-dist"></div></div>
                    <div id="fd-category-changes" class="fin-stack"></div>
                </div>
                <div class="fin-panel hidden" data-panel="methods">
                    <div class="fin-card"><div id="fd-payment-methods" class="fin-bars"></div></div>
                </div>
                <div class="fin-panel hidden" data-panel="top">
                    <div id="fd-top-expenses" class="fin-stack"></div>
                </div>
                <div class="fin-panel hidden" data-panel="budgets">
                    <div class="fin-panel-bar"><span class="fin-caption">Kategori ve toplam sınırlar</span><button type="button" id="fd-budget-add" class="mzr-round" aria-label="Bütçe ekle"><span class="material-symbols-rounded">add</span></button></div>
                    <div class="fin-card"><div id="fd-budgets" class="fin-bars"></div></div>
                </div>
                <div class="fin-panel hidden" data-panel="goals">
                    <div class="fin-panel-bar"><span class="fin-caption">Birikim hedeflerin</span><button type="button" id="fd-goal-add" class="mzr-round" aria-label="Hedef ekle"><span class="material-symbols-rounded">add</span></button></div>
                    <div class="fin-card"><div id="fd-goals" class="fin-bars"></div></div>
                </div>
                <div class="fin-panel hidden" data-panel="coming">
                    <div class="fin-panel-bar"><span class="fin-caption">Önümüzdeki 6 ayın bilinen giderleri</span></div>
                    <div id="fd-coming-card" class="fin-card"><div id="fd-coming" class="fin-bars"></div></div>
                </div>
                <div class="fin-panel hidden" data-panel="subs">
                    <div id="finance-subscriptions-section" class="fin-stack">
                        <div class="fin-panel-bar"><span class="fin-caption">Aktif sabit giderler</span><span id="finance-subs-count" class="fin-chip">0</span></div>
                        <div id="finance-subscriptions-list" class="fin-stack"></div>
                        <p class="mzr-note">Sabit gideri silerken, daha önce ürettiği işlemleri saklamayı seçebilirsin.</p>
                    </div>
                </div>
                <div class="fin-panel hidden" data-panel="txs">
                    <div class="fin-stack">
                        <div class="fin-panel-bar"><span class="fin-caption">Ayın hareketleri</span><span id="finance-tx-filter-summary" class="fin-caption"></span></div>
                        <div class="mzr-search">
                            <span class="material-symbols-rounded">search</span>
                            <input id="finance-tx-search" type="search" placeholder="İşlem veya not ara" aria-label="İşlem veya not ara" autocomplete="off">
                        </div>
                        <div class="fin-filters">
                            <div id="finance-tx-type-filters" class="mzr-seg">
                                <button type="button" data-tx-filter="all" class="finance-filter-pill is-on" aria-pressed="true">Tümü</button>
                                <button type="button" data-tx-filter="expense" class="finance-filter-pill" aria-pressed="false">Gider</button>
                                <button type="button" data-tx-filter="income" class="finance-filter-pill" aria-pressed="false">Gelir</button>
                            </div>
                            <select id="finance-tx-cat-filter" aria-label="Harcama türü"><option value="all">Tüm türler</option></select>
                        </div>
                        <div id="fd-tx-list" class="fin-days"></div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <div id="finance-budget-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="finance-budget-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="finance-budget-title">Aylık Bütçe</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body mzr-stack">
                <label class="mzr-field"><span class="mzr-label">Neyin bütçesi</span><select id="budget-category" class="mzr-input"></select></label>
                <label class="mzr-field"><span class="mzr-label">Aylık sınır</span><input id="budget-limit" type="number" inputmode="decimal" min="1" class="mzr-input" placeholder="Örn. 8000" autocomplete="off"></label>
                <p class="mzr-note">Harcama sınırın %80'ine gelince ve sınırı geçince uyarılırsın.</p>
            </div>
            <div class="mzr-foot">
                <button type="button" id="budget-delete" class="mzr-btn mzr-danger-soft">Sil</button>
                <button type="button" id="budget-save" class="mzr-btn mzr-primary">Kaydet</button>
            </div>
        </div>
    </div>

    <div id="finance-goal-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="finance-goal-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="finance-goal-title">Yeni Hedef</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body mzr-stack">
                <label class="mzr-field"><span class="mzr-label">Ne için</span><input id="goal-name" class="mzr-input" maxlength="60" placeholder="Örn. Tatil" autocomplete="off"></label>
                <div class="mzr-group">
                    <label class="mzr-row"><span class="mzr-row-label">Hedef tutar</span><input id="goal-target" type="number" inputmode="decimal" min="1" placeholder="0" class="body-num" autocomplete="off"></label>
                    <label class="mzr-row"><span class="mzr-row-label">Biriken</span><input id="goal-saved" type="number" inputmode="decimal" min="0" placeholder="0" class="body-num" autocomplete="off"></label>
                    <label id="goal-add-row" class="mzr-row hidden"><span class="mzr-row-label">Şimdi ekle<small>Birikene eklenir</small></span><input id="goal-add" type="number" inputmode="decimal" placeholder="0" class="body-num" autocomplete="off"></label>
                    <label class="mzr-row"><span class="mzr-row-label">Ne zamana<small>İstersen boş bırak</small></span><input id="goal-date" type="date"></label>
                </div>
                <p class="mzr-note">Buraya yazdıkların harcama sayılmaz, bakiyeni değiştirmez.</p>
            </div>
            <div class="mzr-foot">
                <button type="button" id="goal-delete" class="mzr-btn mzr-danger-soft">Sil</button>
                <button type="button" id="goal-save" class="mzr-btn mzr-primary">Kaydet</button>
            </div>
        </div>
    </div>

    <div id="finance-add-tx-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="finance-add-tx-modal-title">
        <div id="finance-add-tx-backdrop" class="mzr-scrim" data-action="closeAddTransactionModal"></div>
        <div id="finance-add-tx-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="finance-add-tx-modal-title">İşlem Gir</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-seg" id="tx-type-seg">
                    <label><input type="radio" name="tx-type" value="expense" checked><span>Gider</span></label>
                    <label><input type="radio" name="tx-type" value="income"><span>Gelir</span></label>
                </div>
                <div>
                    <label id="tx-amount-currency-label" class="mzr-label mzr-center" for="tx-amount">Tutar (₺)</label>
                    <div class="mzr-dial">
                        <button type="button" id="tx-amount-minus" class="mzr-round" aria-label="Azalt"><span class="material-symbols-rounded">remove</span></button>
                        <div class="mzr-dial-value">
                            <input id="tx-amount" class="mzr-num" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0">
                        </div>
                        <button type="button" id="tx-amount-plus" class="mzr-round" aria-label="Artır"><span class="material-symbols-rounded">add</span></button>
                    </div>
                </div>
                <div class="mzr-field">
                    <label class="mzr-label" for="tx-title">Açıklama</label>
                    <input id="tx-title" type="text" class="mzr-input" placeholder="Örn. Market, Kahve">
                </div>
                <div id="tx-income-quick-row" class="mzr-field hidden">
                    <span class="mzr-label">Hızlı gelir kaynağı</span>
                    <div class="mzr-chips">
                        <button type="button" class="tx-income-chip mzr-chip" data-income-preset="Maaş">Maaş</button>
                        <button type="button" class="tx-income-chip mzr-chip" data-income-preset="Ek Gelir">Ek Gelir</button>
                        <button type="button" class="tx-income-chip mzr-chip" data-income-preset="Freelance">Freelance</button>
                        <button type="button" class="tx-income-chip mzr-chip" data-income-preset="Yatırım">Yatırım</button>
                        <button type="button" class="tx-income-chip mzr-chip" data-income-preset="Hediye">Hediye</button>
                        <button type="button" class="tx-income-chip mzr-chip" data-income-preset="İade">İade</button>
                    </div>
                </div>
                <div id="tx-category-row" class="mzr-field">
                    <span class="mzr-label">Harcama türü <span id="tx-cat-suggest-hint" class="mzr-hint"></span></span>
                    <div id="tx-category-container" class="mzr-chips"></div>
                </div>
                <div id="tx-payment-row" class="mzr-field">
                    <span class="mzr-label">Ödeme yöntemi</span>
                    <div id="tx-payment-container" class="mzr-chips"></div>
                </div>
                <div class="mzr-group">
                    <div class="mzr-row">
                        <span class="mzr-row-label">Tarih</span>
                        <span class="mzr-row-value"><span id="tx-date-display">Bugün</span></span>
                        <input id="tx-date" type="date" class="mzr-cover" aria-label="Tarih" onchange="if(typeof updateFinanceDateDisplay === 'function') updateFinanceDateDisplay()" onclick="try { this.showPicker() } catch (e) {}">
                    </div>
                    <div class="mzr-row">
                        <span class="mzr-row-label">Not</span>
                        <input id="tx-note" type="text" placeholder="Örn. Haftalık alışveriş" aria-label="Not">
                    </div>
                    <label id="tx-subscription-row" class="mzr-row">
                        <span class="mzr-row-label">Aylık sabit gider<small id="tx-subscription-hint">Kapalı</small></span>
                        <input type="checkbox" role="switch" id="tx-is-subscription" class="mzr-switch">
                    </label>
                    <div id="tx-subscription-day-row" class="mzr-row hidden">
                        <label class="mzr-row-label" for="tx-subscription-day">Her ayın günü<small>31 gibi günler kısa aylarda ayın son gününe düşer.</small></label>
                        <select id="tx-subscription-day"></select>
                    </div>
                    <div id="tx-installment-row" class="mzr-row hidden">
                        <label class="mzr-row-label" for="tx-installments">Kaç taksit<small id="tx-installment-hint">Boş bırakırsan her ay sürer</small></label>
                        <input id="tx-installments" type="number" inputmode="numeric" min="2" max="120" placeholder="Sürekli" class="body-num" autocomplete="off">
                    </div>
                </div>
            </div>
            <div class="mzr-foot">
                <button type="button" id="finance-save-tx-btn" class="mzr-btn mzr-primary">Kaydet</button>
            </div>
        </div>
    </div>

    <div id="finance-sub-delete-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="finance-sub-delete-modal-title">
        <div id="finance-sub-delete-backdrop" class="mzr-scrim"></div>
        <div id="finance-sub-delete-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="finance-sub-delete-modal-title">Sabit Gideri Sil</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <p id="finance-sub-delete-desc" class="mzr-text">Bu sabit gideri nasıl silmek istersin?</p>
            </div>
            <div class="mzr-foot is-stack">
                <button type="button" id="finance-sub-del-all-btn" class="mzr-btn mzr-danger">Ürettiği işlemlerle birlikte sil</button>
                <button type="button" id="finance-sub-del-only-btn" class="mzr-btn mzr-danger-soft">Yalnızca sabit gideri sil</button>
                <button type="button" id="finance-sub-del-cancel-btn" class="mzr-btn mzr-secondary">Vazgeç</button>
            </div>
        </div>
    </div>

    <div id="finance-settings-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="finance-settings-modal-title">
        <div id="finance-settings-backdrop" class="mzr-scrim" data-action="closeFinanceSettingsModal"></div>
        <div id="finance-settings-content" class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="finance-settings-modal-title">Finans Ayarları</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div class="mzr-body">
                <div class="mzr-field">
                    <span class="mzr-label">Para birimi</span>
                    <div id="settings-currency-selector" class="mzr-seg">
                        <button type="button" data-currency="TRY" class="fin-currency-btn">₺ TRY</button>
                        <button type="button" data-currency="USD" class="fin-currency-btn">$ USD</button>
                        <button type="button" data-currency="EUR" class="fin-currency-btn">€ EUR</button>
                        <button type="button" data-currency="GBP" class="fin-currency-btn">£ GBP</button>
                    </div>
                </div>
                <div class="mzr-field">
                    <span class="mzr-label">Harcama türleri</span>
                    <div class="mzr-inline-add">
                        <input id="settings-new-cat-input" aria-label="Yeni harcama türü" type="text" class="mzr-input" placeholder="Yeni tür (Örn. Kahve)">
                        <button type="button" id="settings-add-cat-btn" class="mzr-round" aria-label="Ekle"><span class="material-symbols-rounded">add</span></button>
                    </div>
                    <div id="settings-category-list" class="mzr-chips"></div>
                </div>
                <div class="mzr-field">
                    <span class="mzr-label">Ödeme yöntemleri</span>
                    <div class="mzr-inline-add">
                        <input id="settings-new-pm-input" aria-label="Yeni ödeme yöntemi" type="text" class="mzr-input" placeholder="Yeni yöntem (Örn. Kart)">
                        <button type="button" id="settings-add-pm-btn" class="mzr-round" aria-label="Ekle"><span class="material-symbols-rounded">add</span></button>
                    </div>
                    <div id="settings-payment-list" class="mzr-chips"></div>
                </div>
                <div class="mzr-field">
                    <span class="mzr-label">Veri</span>
                    <div class="mzr-group">
                        <button type="button" id="settings-restore-defaults-btn" class="mzr-row mzr-row-btn"><span class="material-symbols-rounded">restart_alt</span><span class="mzr-row-label">Varsayılan türleri geri yükle</span></button>
                        <button type="button" class="mzr-row mzr-row-btn" onclick="window.exportFinanceCsv && window.exportFinanceCsv()"><span class="material-symbols-rounded">download</span><span class="mzr-row-label">Ayı CSV olarak indir</span></button>
                        <button type="button" class="mzr-row mzr-row-btn is-danger" data-action="resetFinanceData"><span class="material-symbols-rounded">delete_forever</span><span class="mzr-row-label">Tüm finans verilerini sıfırla</span></button>
                    </div>
                </div>
            </div>
        </div>
    </div>
`);
