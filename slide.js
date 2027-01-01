// Kaydırarak onay: parmak topuzu sağa götürür, bırakınca yeterince ilerlediyse onaylanır.
// Klavye ve ekran okuyucu için sıradan bir düğmedir (Enter, Boşluk ya da çift dokunuş onaylar).
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const GAP = 4;

/** button: <button class="slide-ok"><i class="slide-fill"></i><span>Yazı</span><b class="slide-knob">simge</b></button> */
export function slideToConfirm(button, onConfirm) {
    const knob = button.querySelector('.slide-knob');
    let start = null, x = 0, done = false, points = [];
    const room = () => Math.max(1, button.clientWidth - knob.offsetWidth - GAP * 2);
    const put = (v) => { x = v; button.style.setProperty('--slide', `${v}px`); button.style.setProperty('--part', String(v / room())); say(); };
    // Yol aldıkça yazı değişir: data-going, bitince data-done
    const label = button.querySelector(':scope > span'), first = label.textContent;
    const say = () => {
        const far = x / room() > 0.3, text = done ? button.dataset.done || first : far ? button.dataset.going || first : first;
        button.classList.toggle('is-far', far || done);
        if (label.textContent !== text) label.textContent = text;
    };
    const finish = () => {
        if (done || button.disabled) return;
        done = true;
        button.classList.add('is-done');
        put(room());
        navigator.vibrate?.(12);
        setTimeout(onConfirm, calm.matches ? 0 : 420);
    };
    const back = () => { button.classList.remove('is-sliding'); put(0); };
    button.addEventListener('pointerdown', (e) => {
        if (done || button.disabled || e.button > 0) return;
        start = e.clientX - x;
        points = [[e.clientX, e.timeStamp]];
        button.setPointerCapture(e.pointerId);
        button.classList.add('is-sliding');
    });
    button.addEventListener('pointermove', (e) => {
        if (start === null || done) return;
        points.push([e.clientX, e.timeStamp]);
        points = points.slice(-5);
        put(Math.max(0, Math.min(room(), e.clientX - start)));
    });
    button.addEventListener('pointerup', () => {
        if (start === null || done) return;
        start = null;
        // Hızlı savurmada varacağı yer sayılır
        const [a, b] = [points[0], points.at(-1)], speed = b[1] > a[1] ? (b[0] - a[0]) / (b[1] - a[1]) * 1000 : 0, all = room();
        button.classList.remove('is-sliding');
        if (x > all * 0.35 && x + speed * 0.18 > all * 0.8) return finish();
        const tapped = x < 4;
        back();
        // Yalnızca dokunulduysa topuz ne yapılacağını gösterir
        if (tapped && !calm.matches) knob.animate([{ translate: '0 0' }, { translate: '26px 0', offset: 0.45 }, { translate: '0 0' }], { duration: 520, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    });
    button.addEventListener('pointercancel', () => { start = null; if (!done) back(); });
    // detail 0: klavye ya da ekran okuyucu
    button.addEventListener('click', (e) => { if (e.detail === 0) finish(); });
}
