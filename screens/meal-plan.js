// Yemek planı: ekranın ve pencerelerinin HTML'i. İşleyişi meal-plan.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <div id="meal-plan-modal" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="meal-plan-title">
        <div class="mzr-scrim"></div>
        <div class="mzr-sheet">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <h2 id="meal-plan-title">Yemek Planı</h2>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>
            <div id="meal-plan-body" class="mzr-body"></div>
            <div class="mzr-foot">
                <button type="button" id="meal-plan-ask" class="mzr-btn mzr-primary">Plan hazırla</button>
            </div>
        </div>
    </div>
`);
