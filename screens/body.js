// Vücut ve Uyku: ekranın ve pencerelerinin HTML'i. İşleyişi body.js dosyasındadır.
import { mountScreen } from "../screen.js";

const row = (id, label, unit) => `<label class="mzr-row"><span class="mzr-row-label">${label}</span><input id="body-${id}" type="text" inputmode="decimal" autocomplete="off" placeholder="Boş" class="body-num"><span class="mzr-row-value">${unit}</span></label>`;

mountScreen(/* html */`
    <section id="view-body" class="view hidden bg-page text-ink min-h-[100dvh]">
        <header class="page-bar">
            <h1>Vücut ve Uyku</h1>
            <button type="button" class="page-btn is-wide" id="body-add"><span class="material-symbols-rounded">add</span><span>Ekle</span></button>
        </header>
        <div class="mzr-seg view-tabs" id="body-tabs" role="group" aria-label="Bölüm"><button type="button" data-tab="body" class="is-on" aria-pressed="true">Kilo ve Ölçü</button><button type="button" data-tab="sleep" aria-pressed="false">Uyku</button></div>
        <main class="lib" id="body-main"></main>
    </section>

    <div id="body-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="body-modal-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="body-modal-title">Yeni Ölçü</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body">
                <div class="mzr-group">
                    <label class="mzr-row"><span class="mzr-row-label">Tarih</span><input id="body-date" type="date"></label>
                    ${row('weight', 'Kilo', 'kg')}${row('waist', 'Bel', 'cm')}${row('neck', 'Boyun', 'cm')}${row('hip', 'Kalça', 'cm')}
                </div>
                <p class="mzr-note">Yalnızca ölçtüklerini yaz. Kilo ve bel, boyun, kalça birlikte girilirse vücut yağın da izlenir.</p>
            </div>
            <div class="mzr-foot"><button type="button" id="body-save" class="mzr-btn mzr-primary">Kaydet</button></div>
        </div>
    </div>

    <div id="sleep-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="sleep-modal-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head"><h2 id="sleep-modal-title">Uyku Kaydı</h2><button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button></div>
            <div class="mzr-body">
                <div class="mzr-group">
                    <label class="mzr-row"><span class="mzr-row-label">Uyandığın gün</span><input id="sleep-date" type="date"></label>
                    <label class="mzr-row"><span class="mzr-row-label">Yatış</span><input id="sleep-from" type="time"></label>
                    <label class="mzr-row"><span class="mzr-row-label">Kalkış</span><input id="sleep-to" type="time"></label>
                </div>
                <div class="mzr-field"><span class="mzr-label">Nasıl uyudun?</span><div class="mzr-seg"><label><input type="radio" name="sleep-q" value="1"><span>Kötü</span></label><label><input type="radio" name="sleep-q" value="2"><span>Orta</span></label><label><input type="radio" name="sleep-q" value="3"><span>İyi</span></label></div></div>
                <p class="mzr-note" id="sleep-sum" aria-live="polite"></p>
            </div>
            <div class="mzr-foot"><button type="button" id="sleep-save" class="mzr-btn mzr-primary">Kaydet</button></div>
        </div>
    </div>
`);
