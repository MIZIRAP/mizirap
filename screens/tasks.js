// Ödevler: ekranın ve penceresinin HTML'i. İşleyişi tasks.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <section id="view-tasks" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar">
            <h1>Öğrenme</h1>
            <button type="button" class="page-btn is-wide" id="task-add"><span class="material-symbols-rounded">add</span><span>Ekle</span></button>
        </header>
        <div class="mzr-seg view-tabs"><button type="button" data-sibling="view-english" aria-pressed="false">İngilizce</button><button type="button" data-sibling="view-reading" aria-pressed="false">Hızlı Okuma</button><button type="button" data-sibling="view-tasks" class="is-on" aria-pressed="true">Ödevler</button></div>
        <div class="fo-open"><button type="button" class="mzr-group lib-row lib-main is-hit nav-tab" data-target="view-focus"><span class="mzr-icon text-red"><span class="material-symbols-rounded">timer</span></span><span class="lib-text"><b>Odak Sayacı</b><small>Ders ya da kitap seç, süreyi tut</small></span><span class="material-symbols-rounded text-ink-2">chevron_right</span></button></div>
        <main class="lib" id="tasks-main"></main>
    </section>

    <div id="task-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="task-modal-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="task-modal-title">Yeni Ödev</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body">
                <div class="mzr-field"><label class="mzr-label" for="task-title">Ödev</label><input id="task-title" class="mzr-input" maxlength="120" placeholder="Örn: Makale özeti" autocomplete="off"></div>
                <div class="mzr-field"><label class="mzr-label" for="task-course">Ders</label><input id="task-course" class="mzr-input" maxlength="80" placeholder="Örn: Araştırma Yöntemleri" autocomplete="off" list="task-courses"><datalist id="task-courses"></datalist></div>
                <div class="mzr-group">
                    <label class="mzr-row"><span class="mzr-row-label">Teslim tarihi</span><input id="task-date" type="date"></label>
                    <label class="mzr-row"><span class="mzr-row-label">Saat<small>İstersen boş bırak</small></span><input id="task-time" type="time"></label>
                    <label class="mzr-row"><span class="mzr-row-label">Hatırlat<small>Bir hafta ve bir gün kala, 10:00</small></span><input type="checkbox" role="switch" id="task-remind" class="mzr-switch"></label>
                </div>
                <div class="mzr-field">
                    <span class="mzr-label">Adımlar</span>
                    <div id="task-steps" class="task-steps"></div>
                    <div class="mzr-inline-add"><input id="task-step-new" class="mzr-input" maxlength="120" placeholder="Örn: Kaynakları topla" aria-label="Yeni adım" autocomplete="off" enterkeyhint="done"><button type="button" id="task-step-add" class="mzr-round" aria-label="Adımı ekle"><span class="material-symbols-rounded">add</span></button></div>
                </div>
                <div class="mzr-field"><label class="mzr-label" for="task-note">Not</label><textarea id="task-note" class="mzr-input mzr-area" rows="3" maxlength="1000"></textarea></div>
            </div>
            <div class="mzr-foot"><button type="button" id="task-save" class="mzr-btn mzr-primary">Kaydet</button></div>
        </div>
    </div>
`);
