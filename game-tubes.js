// Renk sıralama: tüplerdeki renkleri ayırma. Bölümler numaradan üretilir, aynı numara hep aynı bölümdür.
import { seededRandom, shuffle } from "./sudoku.js";
import { burst } from "./game-fx.js";
import { TUBE_DEALS } from "./tube-levels.js";
import { fx } from "./game-sound.js";

// Tüpün boyu zorluğa göre değişir; oyun açılırken ayarlanır
let CAP = 4;
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const NAMES = ['mavi', 'turuncu', 'yeşil', 'sarı', 'pembe', 'koyu yeşil', 'mor', 'kırmızı', 'gri', 'turkuaz', 'kahverengi'];
const COLORS = ['#2F86EE', '#FF7A1F', '#21C08B', '#FFC414', '#FF7DB8', '#0C7A22', '#8453F0', '#F0383F', '#9AA3B5', '#17C3D6', '#8B5528'];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Renkleri ayırt etmek zor gelirse diye her rengin bir de işareti var
const MARKS = ['●', '▲', '■', '◆', '✚', '▼', '◐', '✖', '○', '★', '♥'];

const breathe = () => new Promise(r => setTimeout(r));
export const capOf = (tubes) => { const balls = tubes.flat(); return balls.filter(c => c === balls[0]).length; };
const topRun = (tube) => { let k = 0; while (k < tube.length && tube[tube.length - 1 - k] === tube.at(-1)) k++; return k; };
const isDone = (tube, cap = CAP) => !tube.length || (tube.length === cap && topRun(tube) === cap);
const isWon = (tubes, cap = CAP) => tubes.every(t => isDone(t, cap));
const canPour = (a, b, cap = CAP) => a.length > 0 && b.length < cap && (!b.length || a.at(-1) === b.at(-1));
function pour(tubes, from, to, most = CAP, cap = CAP) {
    const next = tubes.map(t => [...t]);
    let k = Math.min(topRun(next[from]), cap - next[to].length, most);
    while (k--) next[to].push(next[from].pop());
    return next;
}

// Çözüm yolu arar; bulursa hamleler, bulamazsa null. Arada nefes verir ki arayüz donmasın.
export async function solveTubes(start, limit = 12000, { rest = breathe, cancel = () => false, cap = CAP } = {}) {
    const seen = new Set();
    const stack = [{ tubes: start, path: [] }];
    let steps = 0;
    while (stack.length) {
        if (cancel()) return null;
        const { tubes, path } = stack.pop();
        if (isWon(tubes, cap)) return path;
        const key = tubes.map(t => t.join(',')).sort().join('|');
        if (seen.has(key)) continue;
        if (++steps > limit) return null;
        seen.add(key);
        if (rest && steps % 200 === 0) {
            await rest();
            if (cancel()) return null;
        }
        const nextMoves = [];
        for (let a = 0; a < tubes.length; a++) {
            if (!tubes[a].length || isDone(tubes[a], cap)) continue;
            const single = topRun(tubes[a]) === tubes[a].length;
            let emptyTried = false;
            for (let b = 0; b < tubes.length; b++) {
                if (a === b || !canPour(tubes[a], tubes[b], cap)) continue;
                if (!tubes[b].length) { if (single || emptyTried) continue; emptyTried = true; }
                nextMoves.push({ tubes: pour(tubes, a, b, cap, cap), path: [...path, [a, b]] });
            }
        }
        for (let i = nextMoves.length - 1; i >= 0; i--) stack.push(nextMoves[i]);
    }
    return null;
}

/** Bölümün renkleri ve boyu numaradan bellidir. Hangi dağıtımın kullanılacağı (`salt`) zorluğu ölçülerek seçilmiştir: tube-levels.js */
export function dealTubes({ colors: [low, high], cap = 4 }, section, salt) {
    CAP = cap;
    const colors = Math.min(high, low + Math.floor((section - 1) / 6));
    const random = seededRandom(section * 7919 + low * 101 + cap * 13 + salt * 65537);
    const balls = shuffle(Array.from({ length: colors * cap }, (_, i) => Math.floor(i / cap)), random);
    const tubes = Array.from({ length: colors }, (_, i) => balls.slice(i * cap, i * cap + cap));
    tubes.push([], []);
    return tubes;
}
export async function createTubes(spec, section, opts = {}) {
    const cap = spec.cap || 4;
    for (let salt = TUBE_DEALS[spec.tier]?.[section - 1] ?? 0; ; salt++) {
        if (opts.cancel?.()) return null;
        const tubes = dealTubes(spec, section, salt);
        if (!tubes.some(t => t.length && isDone(t, cap)) && await solveTubes(tubes, 12000, { ...opts, cap })) return tubes;
    }
}

export function mount(root, { spec, state: saved, section, hint: hintCtl, onChange, onEnd }) {
    const cap = saved ? capOf(saved.tubes) : spec.cap || 4;
    if (saved) {
        saved.cap = cap;
        if (saved.initial && capOf(saved.initial) !== cap) delete saved.initial;
    }
    CAP = cap;
    let state = null;
    const history = [];
    let plan = null;            // { shape, path } son ipucunun kalan yolu
    let picked = -1, over = false, busy = false, hintCooling = false, stopped = false, token = 0, timer = null, sparkle = null, coolTimer = null, message = '';

    const setup = (readyState) => {
        if (stopped) return;
        state = readyState;
        state.dark ||= state.tubes.map(() => 0);
        const seenRun = (i) => Math.min(topRun(state.tubes[i]), state.tubes[i].length - state.dark[i]);
        const reveal = () => { state.dark = state.tubes.map((t, i) => !t.length || isDone(t, cap) ? 0 : Math.min(state.dark[i] || 0, t.length - 1)); };
        const shape = () => state.tubes.map(t => t.join()).join('|');

        root.innerHTML = `
        <div class="tb-rack"></div>
        <p class="gm-tip mzr-note" aria-live="polite"></p>
        <div class="gm-tools">
            <button type="button" data-key="undo">${icon('undo')}Geri al</button>
            <button type="button" data-key="restart">${icon('refresh')}Başa sar</button>
            <button type="button" data-key="extra">${icon('add')}Ek tüp</button>
            <button type="button" data-key="hint" aria-label="${hintCtl?.aria || 'İpucu'}">${hintCtl ? hintCtl.label : `${icon('lightbulb')}İpucu`}</button>
        </div>`;
        const rack = root.querySelector('.tb-rack');

        const paint = (fresh = []) => {
            if (stopped) return;
            const count = state.tubes.length, per = count > 6 ? Math.ceil(count / 2) : count;
            rack.style.setProperty('--per', per);
            rack.style.setProperty('--cap', cap);
            const drawn = state.tubes.map((t, i) => `<button type="button" class="tb-tube${i === picked ? ' is-picked' : ''}${t.length && isDone(t, cap) ? ` is-done${fresh[0] === i ? ' is-fresh' : ''}` : ''}" data-tube="${i}" style="--free:${cap - t.length}" aria-label="${i + 1}. tüp: ${t.length ? t.map((c, k) => k < state.dark[i] ? 'gizli' : NAMES[c]).reverse().join(', ') : 'boş'}">${t.map((c, k) => k < state.dark[i] ? '<i class="is-dark">?</i>' : `<i style="--ball:${COLORS[c]}"${i === picked && k === t.length - 1 ? ' class="is-up"' : ''}>${MARKS[c]}\uFE0E</i>`).join('')}</button>`);
            rack.innerHTML = Array.from({ length: Math.ceil(count / per) }, (_, r) => `<div class="tb-row">${drawn.slice(r * per, r * per + per).join('')}</div>`).join('');
            root.querySelector('[data-key="undo"]').disabled = !history.length || over;
            root.querySelector('[data-key="restart"]').disabled = (!history.length && !state.moves) || over;
            root.querySelector('[data-key="extra"]').disabled = state.extra || over;
            root.querySelector('[data-key="hint"]').disabled = busy || over;
            root.querySelector('.gm-tip').textContent = message || 'Bir tüpe dokun, sonra dökeceğin tüpe. Renk yalnızca aynı rengin üstüne ya da boş tüpe dökülür.';
            if (!busy) onChange(state, `${state.section}. bölüm · ${state.moves} hamle`);
        };
        const tubeAt = (i) => rack.querySelector(`[data-tube="${i}"]`);
        // Bilyeler eski tüpün ağzına çıkar, yeni tüpün ağzına geçer ve sırayla düşer. Alt sıraya giderken üst sıradaki tüpün içinden geçmez
        const fly = (from, a, b) => {
            const to = tubeAt(b), landed = [...to.children].slice(-from.length);
            if (calm.matches || !to.animate) return;
            const lift = from.spots[0].height + 6, out = from.mouth - lift, into = to.getBoundingClientRect().top - lift;
            to.classList.add('is-landing');
            landed.forEach((el, k) => {
                const now = el.getBoundingClientRect(), was = from.spots[k];
                const dx = was.left - now.left;
                el.animate([
                    { translate: `${dx}px ${was.top - now.top}px`, easing: 'ease-out' },
                    { translate: `${dx}px ${out - now.top}px`, offset: 0.3, easing: 'ease-in-out' },
                    { translate: `0 ${into - now.top}px`, offset: 0.62, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
                    { translate: '0 0', offset: 0.88, easing: 'ease-out' }, { translate: '0 -5px', offset: 0.94, easing: 'ease-in' }, { translate: '0 0' }
                ], { duration: 400, delay: k * 55, fill: 'backwards' });
            });
            setTimeout(() => to.classList.remove('is-landing'), 400 + landed.length * 55);
        };
        const move = (a, b) => {
            const source = tubeAt(a);
            const count = Math.min(seenRun(a), cap - state.tubes[b].length);
            // Üstteki bilye ilk kalkar, en alta o düşer
            const from = { length: count, mouth: source.getBoundingClientRect().top, spots: [...source.children].slice(-count).reverse().map(el => el.getBoundingClientRect()) };
            history.push({ tubes: state.tubes, moves: state.moves, extra: state.extra });
            const color = state.tubes[a].at(-1);
            state.tubes = pour(state.tubes, a, b, count, cap);
            reveal();
            state.moves++;
            picked = -1;
            const won = isWon(state.tubes, cap);
            const earnedStars = state.extra || state.hints > 1 ? 1 : state.hints ? 2 : 3;
            if (won) {
                over = true;
                state.pendingEnd = { won: true, record: state.section, stars: earnedStars };
            }
            paint([b, count]);
            fly(from, a, b);
            fx('drop');
            for (let k = 0; k < count; k++) fx('ball', k, (calm.matches ? 40 : 350) + k * 55);
            if (isDone(state.tubes[b], cap)) fx('match', 0, 560);
            if (isDone(state.tubes[b], cap)) sparkle = setTimeout(() => burst(tubeAt(b), [COLORS[color], '#fff', '#FFD23F'], 18, 90), 560);
            if (won) {
                timer = setTimeout(() => onEnd({ won: true, record: state.section, title: `${state.section}. bölüm bitti`, stars: earnedStars, text: `${state.moves} hamlede ayırdın.` }), 1300);
            }
        };
        const applyHint = (path) => {
            hintCooling = true;
            clearTimeout(coolTimer);
            coolTimer = setTimeout(() => { hintCooling = false; }, 450);
            state.hints++;
            const [from, to] = path[0], whole = seenRun(from) >= Math.min(topRun(state.tubes[from]), cap - state.tubes[to].length);
            move(from, to);
            plan = { shape: shape(), path: whole ? path.slice(1) : path };
        };
        const resetToInitial = (base) => {
            history.length = 0;
            plan = null;
            const tubes = base.map(t => [...t]);
            Object.assign(state, { tubes: state.extra ? [...tubes, []] : tubes, moves: 0 });
            reveal();       // görülen renkler başa sarınca da açık kalır
            picked = -1;
            paint();
        };

        root.onclick = async (e) => {
            if (over) return;
            const tube = e.target.closest('[data-tube]')?.dataset.tube;
            const key = e.target.closest('[data-key]')?.dataset.key;
            if (tube === undefined && !key) return;
            if (key === 'hint' && busy) return;
            if (!busy) message = '';
            if (tube !== undefined) {
                const i = Number(tube);
                if (picked === i) picked = -1;
                else if (picked >= 0 && canPour(state.tubes[picked], state.tubes[i], cap)) { token++; busy = false; message = ''; move(picked, i); return; }
                else picked = state.tubes[i].length && !isDone(state.tubes[i], cap) ? i : -1;
                fx(picked >= 0 ? 'pick' : 'drop');
                paint();
                return;
            }
            if (key === 'undo') {
                if (!history.length) return;
                token++; busy = false; message = '';
                // Ek tüp geri alınınca kaybolmaz
                const back = history.pop();
                const added = state.extra && !back.extra;
                Object.assign(state, { tubes: added ? [...back.tubes, []] : back.tubes, moves: back.moves });
                reveal();       // görülen renkler geri alınca da açık kalır
                picked = -1;
                paint();
            } else if (key === 'restart') {
                if (!history.length && !state.moves) return;
                const mine = ++token;
                busy = false; message = '';
                if (state.initial) { resetToInitial(state.initial); return; }
                // Eski yarıda kalmış kayıtta ilk dizilim yoksa bölümün başlangıcı yeniden hesaplanır
                busy = true;
                message = 'Başa sarılıyor…';
                paint();
                const base = await createTubes({ ...spec, cap }, state.section, { cancel: () => stopped || over || mine !== token });
                if (stopped || over || mine !== token || !base) return;
                busy = false;
                message = '';
                state.initial = base.map(t => [...t]);
                resetToInitial(state.initial);
            } else if (key === 'extra' && !state.extra) {
                token++; busy = false; message = '';
                state.extra = true;
                state.tubes = [...state.tubes, []];
                state.dark = [...state.dark, 0];
                paint();
            } else if (key === 'hint') {
                if (hintCooling) return;
                if (hintCtl) {
                    const chk = hintCtl.check();
                    if (!chk.ok) { message = chk.message; paint(); return; }
                }
                // Önceki ipucunun yolu hâlâ geçerliyse sürdürülür, her seferinde başka yola sapılmaz
                if (plan?.shape === shape() && plan.path?.length) {
                    if (hintCtl) {
                        const paid = hintCtl.charge();
                        if (!paid.ok) { message = paid.message; paint(); return; }
                    }
                    applyHint(plan.path);
                    return;
                }
                const mine = ++token;
                busy = true;
                message = 'Çözüm aranıyor…';
                paint();
                const path = await solveTubes(state.tubes, 30000, { cap, cancel: () => stopped || over || mine !== token });
                if (stopped || over || mine !== token) return;
                busy = false;
                message = '';
                if (path?.length) {
                    if (hintCtl) {
                        const paid = hintCtl.charge();
                        if (!paid.ok) { message = paid.message; paint(); return; }
                    }
                    applyHint(path);
                    return;
                }
                message = 'Buradan çözüm görünmüyor. Birkaç hamle geri al ya da ek tüp kullan.';
                paint();
            }
        };
        paint();
    };

    if (saved) {
        setup(saved);
    } else {
        root.innerHTML = '<div class="gm-wait"><div class="mzr-spinner"></div><p class="mzr-note">Hazırlanıyor…</p></div>';
        createTubes(spec, section, { cancel: () => stopped }).then((tubes) => {
            if (stopped || !tubes) return;
            // dark[i]: tüpün dibinden kaç bilyenin rengi henüz gizli (Usta); en üstteki hep görünür
            setup({ section, cap, tubes, initial: tubes.map(t => [...t]), dark: tubes.map(t => spec.hidden && t.length ? t.length - 1 : 0), moves: 0, extra: false, hints: 0 });
        });
    }
    return { stop: () => { stopped = true; token++; clearTimeout(timer); clearTimeout(sparkle); clearTimeout(coolTimer); } };
}
