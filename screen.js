// Ekranların HTML'i screens/ klasöründedir ve modülü ilk kez yüklenince sayfaya girer.
// index.html'de her parçanın yerini <template data-part="öğe-kimliği"> tutar; böylece öğelerin sırası değişmez.
import { bindSheets } from "./fluid.js";
import { bindScrims } from "./sheet.js";

export function mountScreen(html) {
    const box = document.createElement('template');
    box.innerHTML = html;
    [...box.content.children].forEach(el => {
        const place = document.querySelector(`template[data-part="${el.id}"]`);
        if (!place) { console.error('Ekran parçasının yeri yok:', el.id); return; }
        bindSheets(el);
        bindScrims(el);
        place.replaceWith(el);
    });
}
