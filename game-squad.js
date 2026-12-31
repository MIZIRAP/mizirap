// Takım Koşusu'nun ekranı: hazırlık, göstergeler, kart seçimi, dokunma ve bölüm sonu. Kurallar squad-core.js, sahne squad-scene.js,
// kalıcı gelişim squad-gear.js, ayarlanmış bölümler squad-levels.js dosyasındadır.
import { BOSSES, CARDS, NEWS, PER_TIER, ROAD, Run, STEER, STEP, TIERS, WEAPONS, buildLevel, endlessLevel, expectedGear, gearPower, radiusOf, starsFor, winLoot } from "./squad-core.js";
import { affordable, nextWeapon } from "./squad-gear.js";
import { LEVELS } from "./squad-levels.js";
import { loadModels } from "./squad-models.js";
import { WORLDS, createScene } from "./squad-scene.js";
import { fx } from "./game-sound.js";

export const prepare = loadModels;      // modeller ilk açılışta iner
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
export const weaponImage = (id) => new URL(`./assets/squad/${id}.webp?v=1`, import.meta.url).href;
const wish = {};                // tier -> oynanacak bölüm (eski bölüm yeniden oynanırken)
const RARE = ['Sıradan', 'Nadir', 'Efsane'];

const LIST = Object.fromEntries(Object.entries(LEVELS).map(([tier, text]) => [tier, text.split(' ').map(x => x.split(':').map(Number))]));
export function levelOf(tier, section) {
    const [seed, ease, target] = LIST[tier][section - 1];
    return { ...buildLevel(tier, section, seed, ease / 100), target };
}

export function mount(root, { spec, section, best, hint: coins, shop, onChange, onEnd }) {
    // Sonsuz koşunun dünyası her gün değişir
    const endless = Boolean(spec.endless), tier = endless ? TIERS[Math.floor(Date.now() / 86_400_000) % TIERS.length] : spec.tier, open = Math.min(section, PER_TIER), finished = section > PER_TIER;
    let at = Math.min(open, wish[tier] || (finished ? 1 : open));
    let stopped = false, scene = null, run = null, level = null, gear = null, raf = 0, last = 0, stock = 0, slow = 0, frames = 0, mode = 'ready', helps = 0, endTimer = 0, party = false, banked = 0, cardAt = 0;
    root.innerHTML = `
        <div class="sq-stage" tabindex="-1">
            <div class="sq-hud">
                <div class="sq-top"><span class="sq-bar"><i></i></span><b class="sq-boss hidden"></b><b class="sq-loot">${icon('redeem')}<span>0</span></b></div>
                <div class="sq-kit"><b class="sq-gun"></b><span class="sq-cards"></span></div>
            </div>
            <b class="sq-men"><span></span><i class="hidden"></i></b>
            <div class="sq-pops" aria-hidden="true"></div>
            <p class="sq-banner" aria-live="polite"></p>
            <div class="sq-choice hidden" role="group" aria-label="Kart seç"><strong>Bir kart seç</strong><div></div></div>
            <div class="sq-start">
                <div class="sq-pick"><button type="button" data-step="-1" aria-label="Önceki bölüm">${icon('chevron_left')}</button><span><b></b><small></small></span><button type="button" data-step="1" aria-label="Sonraki bölüm">${icon('chevron_right')}</button></div>
                <div class="sq-foot">
                    <p class="sq-news" aria-live="polite"></p>
                    <div class="sq-power"><span></span><small></small></div>
                    <div class="sq-row"><button type="button" class="sq-up" data-key="shop"><img alt="" width="44" height="44"><span>Cephanelik<small></small></span></button><button type="button" class="sq-go" data-key="go">${icon('play_arrow')}<span></span></button></div>
                </div>
            </div>
        </div>
        <div class="gm-tools sq-tools">
            <button type="button" data-key="pause">${icon('pause')}<span>Durdur</span></button>
            <button type="button" data-key="help" aria-label="Destek askeri çağır, ${coins.cost} altın"><span class="gm-hint-top">${icon('group')}<span class="gm-cost"><span class="material-symbols-rounded gm-coin-ic" aria-hidden="true">paid</span>${coins.cost}</span></span><span>Destek çağır</span></button>
        </div>`;
    const $ = (s) => root.querySelector(s), stage = $('.sq-stage'), start = $('.sq-start'), badge = $('.sq-men'), count = $('.sq-men > span'), guard = $('.sq-men > i'), pops = $('.sq-pops');
    const bar = $('.sq-bar i'), bossBox = $('.sq-boss'), lootBox = $('.sq-loot'), lootText = $('.sq-loot > span:last-child'), banner = $('.sq-banner'), choice = $('.sq-choice');

    const float = (text, x, z, tone) => {
        if (pops.childElementCount > 7 || !scene) return;
        const [px, py] = scene.toScreen(x, 1.3, z), el = document.createElement('b');
        el.className = `is-${tone}`;
        el.textContent = text;
        pops.appendChild(el);
        el.style.left = `${Math.max(34, Math.min(stage.clientWidth - 34, px))}px`;
        el.style.top = `${Math.max(90, py)}px`;
        setTimeout(() => el.remove(), 850);
    };
    const announce = (text, tone = '') => { banner.className = 'sq-banner'; void banner.offsetWidth; banner.textContent = text; banner.className = `sq-banner is-on ${tone}`; };

    // ---------- Hazırlık ekranı ----------
    const showStart = (kind) => {
        mode = kind;
        letGo();
        start.classList.remove('hidden');
        start.dataset.kind = kind;
        const paused = kind === 'paused', need = gearPower(expectedGear(level.global)), have = gearPower(gear);
        $('.sq-pick').classList.toggle('is-endless', endless);
        $('.sq-pick b').textContent = !endless ? `${at}. bölüm` : paused ? `${run.wave}. dalga` : 'Sonsuz Koşu';
        $('.sq-pick small').textContent = endless ? `${WORLDS[tier].name}${best ? `, en iyi ${best} dalga` : ''}` : WORLDS[tier].name;
        $('[data-step="-1"]').disabled = at <= 1;
        $('[data-step="1"]').disabled = at >= open;
        $('.sq-up').classList.toggle('hidden', paused);
        $('.sq-power').classList.toggle('hidden', paused);
        $('.sq-news').textContent = paused ? 'Oyun durdu.' : endless ? 'Her dalga biraz daha zor. Dördüncü dalgalarda dev var.' : NEWS[level.global] || (level.boss ? `Yolun sonunda ${BOSSES[tier].name} bekliyor.` : finished && at === 1 ? 'Bu dünyayı bitirdin! Bölümleri yeniden oynayabilirsin.' : `3 yıldız için en az ${level.target} askerle bitir.`);
        $('.sq-power span').textContent = `Takım gücü ${have}`;
        $('.sq-power small').textContent = endless ? '' : `Önerilen ${need}`;
        $('.sq-power').classList.toggle('is-low', !endless && have < need * 0.93);
        const ready = affordable(gear, shop.loot()).length;
        $('.sq-up img').src = weaponImage(gear.weapon);
        $('.sq-up small').textContent = ready ? 'Geliştirme hazır' : `${shop.loot()} ganimet`;
        $('.sq-up').classList.toggle('is-ready', ready > 0);
        $('.sq-go > span:last-child').textContent = paused ? 'Sürdür' : 'Başla';
        paintTools();
    };
    const paintTools = () => {
        $('[data-key="pause"]').disabled = mode !== 'play';
        $('[data-key="help"]').disabled = mode !== 'play' || helps >= 2;
    };
    let shownLoot = -1, shownKit = '';
    const paintHud = () => {
        badge.classList.toggle('hidden', mode === 'ready' || mode === 'paused' || run.men <= 0);
        if (count.textContent !== String(run.men)) count.textContent = run.men;
        guard.classList.toggle('hidden', run.shield <= 0);
        if (run.shield > 0) guard.textContent = Math.ceil(run.shield);
        const [x, y] = scene.toScreen(run.x, 1.35, run.z + run.r * 0.4);
        badge.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
        const b = run.boss;
        bar.style.width = `${Math.max(0, Math.min(100, b ? b.hp / b.max * 100 : endless ? (run.z - run.from) / (run.goal - run.from) * 100 : run.z / level.end * 100))}%`;
        const loot = Math.floor(run.loot);
        if (loot !== shownLoot) { lootText.textContent = loot; if (loot > shownLoot && shownLoot >= 0) { lootBox.classList.remove('is-up'); void lootBox.offsetWidth; lootBox.classList.add('is-up'); } shownLoot = loot; }
        const kit = `${run.weapon}${Object.entries(run.cards).join()}`;
        if (kit !== shownKit) {
            shownKit = kit;
            $('.sq-gun').innerHTML = `<img src="${weaponImage(run.weapon)}" alt="" width="30" height="30">${WEAPONS[run.weapon].name}`;
            $('.sq-cards').innerHTML = Object.entries(run.cards).map(([id, n]) => `<span class="is-r${CARDS[id].rare}" role="img" aria-label="${CARDS[id].name}${n > 1 ? `, ${n} kez` : ''}">${icon(CARDS[id].icon)}${n > 1 ? `<b>${n}</b>` : ''}</span>`).join('');
        }
    };

    const load = () => {
        bank();
        scene?.dispose();
        gear = shop.gear();
        level = endless ? endlessLevel(tier, 1 + Math.floor(Math.random() * 1e6), gear) : levelOf(tier, at);
        run = new Run(level, gear, 1 + Math.floor(Math.random() * 1e6));
        banked = 0; shownLoot = -1; shownKit = '';
        scene = createScene(stage, level, gear);
        stage.prepend(scene.canvas);
        scene.build(run);
        scene.size();
        scene.warm();
        helps = 0; stock = 0; party = false;
        bossBox.classList.add('hidden');
        stage.classList.remove('is-boss');
        choice.classList.add('hidden');
        banner.className = 'sq-banner';
        onChange({ done: true, section: at }, endless ? '1. dalga' : `${at}. bölüm`);
        scene.draw(run, 0.016, 0, false);
        paintHud();
        showStart('ready');
    };
    /** Toplanan ganimet koşu nasıl biterse bitsin hesaba geçer; aynı koşu iki kez yazılmaz */
    function bank(extra = 0) {
        if (!run) return 0;
        const all = Math.round(run.loot) + extra, fresh = all - banked;
        if (fresh > 0) { shop.bank(fresh); banked = all; }
        return all;
    }

    // ---------- Kart ----------
    const offer = () => {
        mode = 'card';
        cardAt = performance.now();
        drag = null;
        choice.lastElementChild.innerHTML = run.choice.map((id, i) => { const c = CARDS[id], n = run.has(id); return `<button type="button" class="sq-card is-r${c.rare}" data-card="${id}" style="--i:${i}">${icon(c.icon)}<span><b>${c.name}${n ? ` ${n + 1}` : ''}</b><small>${c.about}</small></span><em>${RARE[c.rare]}</em></button>`; }).join('');
        choice.classList.remove('hidden');
        paintTools();
        fx('power');
    };
    const take = (id) => {
        // Kart açılırken süren parmak yanlış kartı seçmesin
        if (mode !== 'card' || performance.now() - cardAt < 350 || !run.choice?.includes(id)) return;
        run.choose(id);
        choice.classList.add('hidden');
        mode = 'play';
        stock = 0;
        last = performance.now();
        scene.cheer(run.x, run.z, [0x6FC3FF, 0xC084FF, 0xFFC93D][CARDS[id].rare]);
        fx('match');
        paintTools();
    };

    const events = () => {
        let blasts = 0;
        for (const e of run.events) {
            if (e.type === 'fire') fx('shot', run.weapon);
            else if (e.type === 'hit') { if (e.foe) { e.foe.flash = 1; if (e.block) scene.spark(e.x, e.z - 0.3, 0xFFFFFF); } else if (e.item) scene.pop(e.item); else if (e.boss) scene.spark(e.x, e.z); }
            else if (e.type === 'kill') { fx('kill'); scene.kill(e.foe); }
            else if (e.type === 'crack') { scene.crack(e.x, e.z); fx('crack'); }
            else if (e.type === 'blast') { if (++blasts < 7) scene.blast(e.x, e.z, e.r, e.weapon, e.small); if (e.weapon !== 'ice' && !e.small) fx(e.weapon ? 'blast' : 'boom'); if (!e.weapon && !e.small) scene.shake(0.5); }
            else if (e.type === 'chain') scene.chain(e.a, e.b);
            else if (e.type === 'clash') scene.spark(e.x, e.z - 0.2, 0xFFD0A0);
            else if (e.type === 'coin') { scene.coin(e.x, e.z); fx('coin'); }
            else if (e.type === 'break') { scene.smash(e.item); fx('crash'); }
            else if (e.type === 'weapon') { scene.weapon(e.id); scene.cheer(run.x, run.z, 0xFFC93D); announce(WEAPONS[e.id].name + (e.trial ? ', deneme' : ''), 'is-gold'); fx('power'); }
            else if (e.type === 'gain' && e.n > 0) { float(`+${e.n}`, e.x, run.z + 1, 'good'); if (e.n > 1) { scene.cheer(run.x, run.z, 0x6FC3FF); fx('good'); } }
            else if (e.type === 'lose') { float(`−${e.n}`, e.x, run.z + 0.8, 'bad'); scene.fallen(e.n, e.x, run.z); const hard = ['crate', 'gate', 'slam', 'roll'].includes(e.why); scene.shake(hard ? 0.8 : 0.2); if (e.why !== 'slam') fx(e.why === 'gate' ? 'bad' : 'hurt'); }
            else if (e.type === 'shield') { scene.spark(run.x, run.z + run.r, 0x6FC3FF); fx('crack'); }
            else if (e.type === 'revive') { announce('Son Direniş', 'is-gold'); scene.cheer(run.x, run.z, 0xFFC93D); scene.shake(1); fx('power'); }
            else if (e.type === 'splash') scene.blast(e.x, e.z, 0.8, e.cold ? 'ice' : 'storm', true);
            else if (e.type === 'siege') { announce(e.on ? 'Pusu!' : 'Pusu bitti', e.on ? 'is-red' : 'is-gold'); if (e.on) scene.shake(0.6); else scene.treasure(run.x, run.z + 2, 14); fx(e.on ? 'warn' : 'good'); }
            else if (e.type === 'boss') { bossBox.textContent = BOSSES[tier].name; bossBox.classList.remove('hidden'); stage.classList.add('is-boss'); announce(BOSSES[tier].name, 'is-red'); scene.shake(1); fx('roar'); }
            else if (e.type === 'call' || e.type === 'rage' || e.type === 'charge') { if (e.type === 'rage') announce('Öfkelendi!', 'is-red'); scene.shake(0.8); fx('roar'); }
            else if (e.type === 'warn') fx('warn');
            else if (e.type === 'cast' && e.boss) fx('blast');
            else if (e.type === 'extend') scene.extend(run);
            else if (e.type === 'wave') { onChange({ done: true, section: at }, `${e.n}. dalga`); announce(`${e.n}. dalga`, 'is-gold'); fx('good'); }
            else if (e.type === 'slam') { scene.shake(1.2); fx('slam'); e.lanes.forEach(l => scene.slam(l, run.z)); }
            else if (e.type === 'bossdown') { scene.bossdown(e.x, e.z); scene.shake(1.6); fx('boom'); bossBox.classList.add('hidden'); stage.classList.remove('is-boss'); }
            else if (e.type === 'over') finish(e.won);
        }
        run.events.length = 0;
        if (run.choice && mode === 'play') offer();
    };

    // ---------- Bitiş ----------
    /** Koşunun getirdiği: ganimet dökümü, yeni silah ve sıradaki hedef */
    const gains = (bonus, before) => {
        const total = bank(bonus), now = shop.gear(), fresh = Object.keys(now.weapons).find(k => !(k in before.weapons)), next = nextWeapon(now.passed), can = affordable(now, shop.loot());
        return `<div class="sq-gains">
            <div class="sq-gain-top">${icon('redeem')}<strong>+${total} ganimet</strong><small>Toplam ${shop.loot()}</small></div>
            <p>${run.kills} düşman yıkıldı${bonus ? `, bitirme ödülü ${bonus}` : ''}</p>
            ${fresh ? `<div class="sq-new"><img src="${weaponImage(fresh)}" alt="" width="64" height="64"><span><b>Yeni silah: ${WEAPONS[fresh].name}</b>${WEAPONS[fresh].about}</span></div>` : next ? `<div class="sq-next"><img src="${weaponImage(next.id)}" alt="" width="40" height="40"><span>${WEAPONS[next.id].name} için ${next.left} bölüm kaldı<i><u style="width:${Math.round(100 * (1 - next.left / (WEAPONS[next.id].at - Math.max(...Object.keys(now.weapons).map(k => WEAPONS[k].at)))))}%"></u></i></span></div>` : ''}
            ${can.length ? '<p class="sq-can">Cephanelikte yeni geliştirme alabilirsin.</p>' : ''}
        </div>`;
    };
    const finish = (won) => {
        if (endless) return finishEndless();
        mode = 'over';
        party = won;
        paintTools();
        const first = won && at >= section, stars = won ? Math.min(helps ? 2 : 3, starsFor(run.men, level.target)) : 0, record = Math.max(at, finished ? PER_TIER : 0), bonus = won ? Math.round(winLoot(level.global, first) * run.lucky) : 0;
        bank(bonus);
        if (won) { wish[tier] = at < open ? at + 1 : 0; scene.treasure(run.x, run.z + 1.5, 30); } else wish[tier] = at;
        // Kutlama sırasında çıkılırsa sonuç yine kaydedilir (games.js flushPendingEnds)
        if (won) onChange({ done: true, section: at, pendingEnd: { won: true, record, stars } }, `${at}. bölüm`);
        const percent = Math.min(99, Math.round(run.z / level.end * 100)), next = TIERS[TIERS.indexOf(tier) + 1], weak = !won && gearPower(gear) < gearPower(expectedGear(level.global)) * 0.93;
        const text = won
            ? `${run.men} askerle bitirdin.${helps ? ' Destek çağırınca en çok 2 yıldız alınır.' : stars < 3 ? ` 3 yıldız için ${level.target} asker gerek.` : ''}${at === PER_TIER && next ? ` ${WORLDS[tier].name} tamam, sırada ${WORLDS[next].name} var.` : ''}`
            : `${run.boss ? `${BOSSES[tier].name} %${Math.max(1, Math.round(run.boss.hp / run.boss.max * 100))} canla kaldı.` : `Yolun %${percent} kadarını geçtin.`}${weak ? ' Takımın bu bölüm için zayıf, Cephanelikte güçlendir.' : ''}`;
        // Yeni açılan silah sonuç penceresinde görünsün diye bu bölüm geçilmiş sayılır
        const before = gear;
        endTimer = setTimeout(() => { if (!stopped) onEnd({ won, record, stars, title: won ? `${at}. bölüm bitti` : 'Takım dağıldı', text, after: () => gains(bonus, before) }); }, won ? 2100 : 1100);
    };
    const finishEndless = () => {
        mode = 'over';
        paintTools();
        const waves = run.wave - 1, won = waves >= 2, stars = !won ? 0 : Math.min(helps ? 2 : 3, waves >= 12 ? 3 : waves >= 6 ? 2 : 1), next = waves < 2 ? 2 : waves < 6 ? 6 : 12, before = gear;
        bank();
        if (won) onChange({ done: true, section: at, pendingEnd: { won: true, record: waves, stars } }, `${run.wave}. dalga`);
        const text = `${best && waves > best ? 'Yeni rekorun! ' : ''}En kalabalık anında ${run.best} askerin vardı.${waves < 12 ? ` ${waves < 2 ? 1 : waves < 6 ? 2 : 3} yıldız için ${next} dalga geç.` : ''}`;
        endTimer = setTimeout(() => { if (!stopped) onEnd({ won, record: waves, stars, title: waves ? `${waves} dalga geçtin` : 'Takım dağıldı', text, after: () => gains(0, before) }); }, 1100);
    };

    // ---------- Döngü ----------
    const paused = () => document.hidden || document.body.classList.contains('mzr-sheet-open');
    const frame = (now) => {
        if (stopped) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
        last = now;
        if (mode === 'play' && paused()) showStart('paused');
        if (paused()) return;
        // Yavaş telefonda görüntü ayrıntısı adım adım düşürülür
        if (mode !== 'paused') { frames++; if (dt > 0.024) slow++; if (frames === 75) { if (slow > 34) scene.lower(); frames = slow = 0; } }
        if (mode === 'play') {
            if (held) run.want += held * STEER * 0.8 * dt;
            stock += dt;
            while (stock >= STEP && !run.over && !run.choice) { run.step(); stock -= STEP; }
            events();
        }
        scene.draw(run, mode === 'paused' || mode === 'card' ? 0 : dt, mode === 'play' ? stock : 0, party);
        paintHud();
    };

    // ---------- Dokunma ve düğmeler ----------
    let drag = null, held = 0;
    const onKeyUp = (e) => { if ({ ArrowLeft: -1, ArrowRight: 1 }[e.key] === held) held = 0; }, letGo = () => { held = 0; drag = null; };
    const begin = () => { start.classList.add('hidden'); scene.front(false); mode = 'play'; last = performance.now(); stock = 0; paintTools(); };
    stage.onpointerdown = (e) => {
        if (e.button || e.target.closest('button') || mode === 'card') return;
        if (mode === 'ready' || mode === 'paused') begin();
        if (mode !== 'play') return;
        drag = { id: e.pointerId, x: e.clientX, from: run.want };
        try { stage.setPointerCapture(e.pointerId); } catch { /* işaretçi bırakılmış olabilir */ }
    };
    stage.onpointermove = (e) => {
        if (!drag || e.pointerId !== drag.id || mode !== 'play') return;
        // Parmağın gittiği yol kadar: ekranın yarısı yolun bir ucundan ötekine götürür
        run.want = drag.from + (e.clientX - drag.x) / stage.clientWidth * ROAD * 3.4;
        const room = ROAD - radiusOf(run.men) * 0.75;
        if (Math.abs(run.want) > room) { run.want = Math.sign(run.want) * room; drag.from = run.want; drag.x = e.clientX; }
    };
    stage.onpointerup = stage.onpointercancel = stage.onlostpointercapture = (e) => { if (drag?.id === e.pointerId) drag = null; };
    root.onclick = (e) => {
        const step = Number(e.target.closest('[data-step]')?.dataset.step), key = e.target.closest('[data-key]')?.dataset.key, card = e.target.closest('[data-card]')?.dataset.card;
        if (card) take(card);
        else if (step && mode === 'ready') { at = Math.max(1, Math.min(open, at + step)); wish[tier] = at; fx('tap'); load(); }
        else if (key === 'go' && (mode === 'ready' || mode === 'paused')) { fx('start'); begin(); }
        else if (key === 'shop' && mode === 'ready') { fx('tap'); shop.open(() => { if (!stopped && mode === 'ready') load(); }); }
        else if (key === 'pause' && mode === 'play') showStart('paused');
        else if (key === 'help' && mode === 'play' && helps < 2) {
            const ok = coins.check(), paid = ok.ok ? coins.charge() : ok;
            if (!paid.ok) { showStart('paused'); $('.sq-news').textContent = paid.message.replace('İpucu', 'Destek'); return; }
            helps++;
            run.gain(Math.max(6, Math.ceil(run.men * 0.4)));
            paintTools();
        }
    };
    const watch = new ResizeObserver(() => { if (scene && !stopped) { scene.size(); scene.draw(run, 0, 0, party); paintHud(); } });

    load();
    watch.observe(stage);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', letGo);
    raf = requestAnimationFrame(frame);
    return {
        press(key) {
            if (mode === 'card') { if ('123'.includes(key)) take(run.choice[Number(key) - 1]); return; }
            if ('123'.includes(key)) return;
            const ready = mode === 'ready' || mode === 'paused';
            if (ready) begin();
            // Tuş basılı kaldıkça takım o yana gider; kısa dokunuş da boşa gitmez
            const way = { ArrowLeft: -1, ArrowRight: 1 }[key];
            if (way && mode === 'play' && held !== way) { held = way; run.want = run.x + way * 0.5; }
        },
        stop() {
            stopped = true;
            bank();
            cancelAnimationFrame(raf);
            clearTimeout(endTimer);
            watch.disconnect();
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('blur', letGo);
            scene?.dispose();
            scene = null;
        }
    };
}
