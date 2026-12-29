// Otobüs Durağı ekranı: 3B sahne, dokunma kuyruğu, geri al, ek durak, ipucu ve kayıt.
// Kurallar bus-core.js, bölümler bus-levels.js, 3B sahne bus-scene.js dosyasındadır.
import {
    STATE_VERSION, COLORS, COLOR_NAMES, decodeLevel, createBusState,
    tapBus, addExtraStop, undoBus, restartBus, gameStatus, starsFor,
    solverKey, solveBus
} from "./bus-core.js";
import { BUS_LEVELS } from "./bus-levels.js";
import { createBusScene } from "./bus-scene.js";
import { burst } from "./game-fx.js";
import { fx } from "./game-sound.js";

const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const MAX_SHOWN_QUEUE = 14;
const DEFAULT_TIP = 'Önü boş bir otobüse dokun; durağa yanaşıp kendi rengindeki yolcuları alsın.';

export function readBusLevel(tier, section) {
    const list = BUS_LEVELS[tier] || BUS_LEVELS.kolay;
    const idx = (section - 1) % list.length;
    const cycle = Math.floor((section - 1) / list.length);
    const mirror = cycle % 2 === 1;
    const colorShift = cycle % COLORS.length;
    return decodeLevel(list[idx], { mirror, colorShift });
}

export function mount(root, { spec, state: saved, section, hint: hintCtl, onChange, onEnd }) {
    let stopped = false, scene = null, endTimer = null;
    const begun = saved?.v === STATE_VERSION ? saved : null;
    const at = begun?.section || section;
    const level = readBusLevel(spec.tier, at);
    let state = begun || createBusState(level, at);
    let over = false, message = '', activeAnims = 0, pendingResult = null;
    let hintBus = state.paidHint?.key === solverKey(state) ? state.paidHint.busId : -1;

    root.innerHTML = `
        <div class="bs-stage">
            <div class="bs-queue-badge hidden" aria-live="off"></div>
        </div>
        <p class="gm-tip mzr-note" aria-live="polite"></p>
        <div class="gm-tools">
            <button type="button" data-key="undo">${icon('undo')}Geri al</button>
            <button type="button" data-key="restart">${icon('refresh')}Başa sar</button>
            <button type="button" data-key="extra">${icon('add')}Ek durak</button>
            <button type="button" data-key="hint" aria-label="${hintCtl?.aria || 'İpucu'}">${hintCtl ? hintCtl.label : `${icon('lightbulb')}İpucu`}</button>
        </div>`;

    const stage = root.querySelector('.bs-stage');
    const badge = root.querySelector('.bs-queue-badge');
    const tip = root.querySelector('.gm-tip');
    const tool = (key) => root.querySelector(`[data-key="${key}"]`);

    const save = () => {
        const left = Math.max(0, state.queue.length - state.queueIdx);
        onChange(state, `${state.section}. bölüm · ${left} yolcu`);
    };

    const stuckMessage = (st) => {
        const hasUndo = Boolean(st.undo?.length);
        const hasExtra = !st.extra;
        if (hasUndo && hasExtra) return 'Duraklar doldu, öndeki yolcu binemiyor. Geri al ya da ek durak kullanabilirsin.';
        if (hasUndo) return 'Duraklar doldu, öndeki yolcu binemiyor. Geri al ile son hamleyi geri alabilirsin.';
        if (hasExtra) return 'Duraklar doldu, öndeki yolcu binemiyor. Ek durak açarak devam edebilirsin.';
        return 'Duraklar doldu ve öndeki yolcu hiçbirine binemiyor.';
    };

    const paint = () => {
        if (stopped) return;
        const status = gameStatus(state);
        const left = status.remainingPassengers;
        const hiddenQueue = Math.max(0, left - MAX_SHOWN_QUEUE);
        badge.classList.toggle('hidden', hiddenQueue === 0);
        if (hiddenQueue > 0) badge.textContent = `+${hiddenQueue} yolcu`;

        const nextColor = left > 0 ? COLOR_NAMES[state.queue[state.queueIdx]] : '';
        const idleTip = status.stuck && status.canRescue
            ? stuckMessage(state)
            : nextColor
                ? `Sıranın önünde ${nextColor} yolcu bekliyor.`
                : DEFAULT_TIP;
        tip.textContent = message || idleTip;

        tool('undo').disabled = !(state.undo && state.undo.length) || over;
        tool('restart').disabled = (!(state.undo && state.undo.length) && !state.moves) || over;
        tool('extra').disabled = Boolean(state.extra) || over;
        tool('hint').disabled = over;
    };

    const flushEnd = () => {
        if (!pendingResult || activeAnims > 0 || stopped) return;
        const res = pendingResult;
        pendingResult = null;
        clearTimeout(endTimer);
        endTimer = setTimeout(() => { if (!stopped) onEnd(res); }, 360);
    };

    const checkEndState = (delayReady) => {
        const status = gameStatus(state);
        if (status.won && !over) {
            over = true;
            const stars = starsFor(state);
            state.pendingEnd = { won: true, record: state.section, stars };
            message = 'Bütün yolcular yola çıktı!';
            save();
            pendingResult = {
                won: true,
                record: state.section,
                stars,
                title: `${state.section}. bölüm bitti`,
                text: `${state.moves} hamlede bütün yolcuları uğurladın.`
            };
            if (delayReady) flushEnd();
        } else if (status.over && !over) {
            over = true;
            message = stuckMessage(state);
            save();
            pendingResult = {
                won: false,
                title: 'Duraklar sıkıştı',
                text: 'Bütün duraklar doldu ve öndeki yolcu hiçbirine binemiyor.'
            };
            if (delayReady) flushEnd();
        } else if (status.stuck && status.canRescue) {
            message = stuckMessage(state);
            fx('no');
        }
    };

    const handleTapBus = (busId) => {
        if (over || stopped) return;
        const res = tapBus(state, busId);
        if (!res.ok) {
            if (res.reason === 'blocked') {
                message = 'Önü kapalı! Önce önündeki aracı çıkar.';
                fx('horn');
                scene?.animateBump(busId, res.steps);
            } else if (res.reason === 'full') {
                message = state.extra
                    ? 'Boş durak yok! Duraktaki bir otobüs dolmadan yeni otobüs çıkamaz.'
                    : 'Boş durak yok! Geri alabilir ya da ek durak açabilirsin.';
                fx('no');
            }
            paint();
            return;
        }

        state = res.state;
        hintBus = -1;
        scene?.setHint(-1);
        message = res.revealed?.length ? 'Gizli bir otobüsün rengi açıldı!' : '';
        fx('engine');
        activeAnims++;
        save();
        checkEndState(false);
        paint();

        scene?.animateMove(state, res, () => {
            activeAnims = Math.max(0, activeAnims - 1);
            flushEnd();
        });
    };

    const doUndo = () => {
        if (over || !state.undo?.length) return;
        const res = undoBus(state);
        if (!res.ok) return;
        state = res.state;
        hintBus = -1;
        activeAnims = 0;
        pendingResult = null;
        message = 'Son hamle geri alındı.';
        scene?.setHint(-1);
        scene?.sync(state);
        save();
        paint();
    };

    const doRestart = () => {
        if (over || (!state.undo?.length && !state.moves)) return;
        state = restartBus(state, level);
        hintBus = -1;
        activeAnims = 0;
        pendingResult = null;
        message = 'Bölüm başa sarıldı.';
        scene?.setHint(-1);
        scene?.sync(state);
        save();
        paint();
    };

    const doExtra = () => {
        if (over || state.extra) return;
        const res = addExtraStop(state);
        if (!res.ok) return;
        state = res.state;
        hintBus = -1;
        message = 'Ek durak açıldı.';
        fx('good');
        scene?.setHint(-1);
        scene?.addExtraBay(state.stops.length);
        save();
        paint();
    };

    const doHint = () => {
        if (over) return;
        const key = solverKey(state);
        if (state.paidHint?.key === key && state.buses[state.paidHint.busId] && !state.buses[state.paidHint.busId].out) {
            hintBus = state.paidHint.busId;
            scene?.setHint(hintBus);
            message = 'Parlayan otobüse dokun.';
            fx('hint');
            paint();
            return;
        }
        if (hintCtl) {
            const chk = hintCtl.check();
            if (!chk.ok) { message = chk.message; paint(); return; }
        }
        const path = solveBus(state, { limit: 22000 });
        if (!path || !path.length) {
            fx('no');
            message = state.extra
                ? 'Buradan çözüm görünmüyor. Birkaç hamle geri al ya da başa sar.'
                : 'Buradan çözüm görünmüyor. Birkaç hamle geri al ya da ek durak kullan.';
            paint();
            return;
        }
        if (hintCtl) {
            const paid = hintCtl.charge();
            if (!paid.ok) { message = paid.message; paint(); return; }
        } else {
            fx('hint');
        }
        state.helps++;
        state.paidHint = { key, busId: path[0] };
        hintBus = path[0];
        scene?.setHint(hintBus);
        message = 'Parlayan otobüse dokun.';
        save();
        paint();
    };

    root.addEventListener('click', (e) => {
        const key = e.target.closest('[data-key]')?.dataset.key;
        if (!key || over) return;
        if (key === 'undo') doUndo();
        else if (key === 'restart') doRestart();
        else if (key === 'extra') doExtra();
        else if (key === 'hint') doHint();
    });

    const play = () => {
        scene = createBusScene(stage, state, {
            onTapBus: handleTapBus,
            onBurst: (x, y, color) => {
                burst({ animate: true, getBoundingClientRect: () => ({ left: x, top: y, width: 0, height: 0 }) }, [color, '#FFFFFF', '#FFD23F'], 16, 80);
            },
            onEvent: (kind, val) => {
                if (kind === 'door') fx('door');
                else if (kind === 'board') fx('board', val);
                else if (kind === 'depart') fx('horn');
            }
        });
        if (hintBus >= 0) scene.setHint(hintBus);
        save();
        checkEndState(true);
        paint();
    };

    requestAnimationFrame(() => {
        if (stopped) return;
        try {
            play();
        } catch (err) {
            console.error('Otobüs Durağı açılamadı:', err);
            stage.innerHTML = '<div class="gm-wait"><p class="mzr-text">Üç boyutlu sahne açılamadı. Uygulamayı kapatıp yeniden aç, olmazsa tarayıcını güncelle.</p></div>';
        }
    });

    return {
        press(key) {
            if (over || stopped) return;
            if (key === 'z' || key === 'Z') doUndo();
            else if (key === 'Enter' && hintBus >= 0) handleTapBus(hintBus);
        },
        stop() {
            stopped = true;
            clearTimeout(endTimer);
            scene?.stop();
            scene = null;
        }
    };
}
