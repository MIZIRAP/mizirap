// Hatırlatıcılar: ekranın ve pencerelerinin HTML'i. İşleyişi reminders.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-reminders" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar">
            <h1>Hatırlatıcılar</h1>
            <button type="button" class="page-btn" id="reminders-add" aria-label="Yeni hatırlatıcı"><span class="material-symbols-rounded">add</span></button>
        </header>

        <main class="w-full max-w-md mx-auto px-6 pt-2 pb-32 st-main">
            <div id="reminders-list" class="st-list"></div>
            <div class="mzr-group">
                <label class="mzr-row"><span class="mzr-row-label">Arka planda bildirim göster</span><input type="checkbox" role="switch" id="reminders-notify" class="mzr-switch"></label>
            </div>
            <p class="mzr-note st-hint">Zamanı gelince uygulama açıksa ekranın üstünde çıkar. Uygulama kapalıysa, açtığında bekleyenleri gösterir.</p>
        </main>
    </section>

    <div id="reminder-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="reminder-modal-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="reminder-modal-title">Yeni Hatırlatıcı</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body mzr-stack">
                <div id="reminder-templates" class="mzr-chips is-scroll"></div>
                <div class="mzr-field"><label class="mzr-label" for="reminder-title">Ne hatırlatayım?</label><input id="reminder-title" class="mzr-input" maxlength="80" placeholder="Örn: Su iç" autocomplete="off"></div>
                <div class="mzr-seg"><label><input type="radio" name="reminder-repeat" value="once"><span>Bir kez</span></label><label><input type="radio" name="reminder-repeat" value="daily"><span>Her gün</span></label><label><input type="radio" name="reminder-repeat" value="days"><span>Günler</span></label></div>
                <div id="reminder-days" class="mzr-days"><label><input type="checkbox" value="1"><span>Pzt</span></label><label><input type="checkbox" value="2"><span>Sal</span></label><label><input type="checkbox" value="3"><span>Çar</span></label><label><input type="checkbox" value="4"><span>Per</span></label><label><input type="checkbox" value="5"><span>Cum</span></label><label><input type="checkbox" value="6"><span>Cmt</span></label><label><input type="checkbox" value="0"><span>Paz</span></label></div>
                <div class="mzr-group">
                    <label id="reminder-date-row" class="mzr-row"><span class="mzr-row-label">Tarih</span><input type="date" id="reminder-date"></label>
                    <label class="mzr-row"><span class="mzr-row-label">Saat</span><input type="time" id="reminder-time"></label>
                    <label class="mzr-row"><span class="mzr-row-label">Gün içinde tekrar</span><select id="reminder-every"><option value="">Yok</option><option value="0.5">Yarım saatte bir</option><option value="1">Saatte bir</option><option value="2">2 saatte bir</option><option value="3">3 saatte bir</option><option value="4">4 saatte bir</option></select></label>
                    <label id="reminder-until-row" class="mzr-row"><span class="mzr-row-label">Son saat</span><input type="time" id="reminder-until"></label>
                    <label class="mzr-row"><span class="mzr-row-label">Dokununca açılsın</span><select id="reminder-kind"></select></label>
                </div>
            </div>
            <div class="mzr-foot"><button type="button" id="reminder-save" class="mzr-btn mzr-primary">Kaydet</button></div>
        </div>
    </div>
`);
