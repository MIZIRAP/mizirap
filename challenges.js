import { db } from "./firebase-config.js";
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, formatLocalDateYMD, settleSave } from "./utils.js";
import { showConfirm } from "./sheet.js";

// ==========================================
// 100 ŞINAV / 100 MEKİK / 50 BARFİKS MODÜLÜ
// ==========================================

export const CHALLENGE_CONFIGS = {
    pushup: {
        id: 'pushup',
        title: '100 Şınav',
        unit: 'şınav',
        target: 100,
        totalDays: 18,
        defaultRestSec: 75,
        icon: 'fitness_center',
        color: 'blue'
    },
    situp: {
        id: 'situp',
        title: '100 Mekik',
        unit: 'mekik',
        target: 100,
        totalDays: 18,
        defaultRestSec: 75,
        icon: 'self_improvement',
        color: 'green'
    },
    pullup: {
        id: 'pullup',
        title: '50 Barfiks',
        unit: 'barfiks',
        target: 50,
        totalDays: 18,
        defaultRestSec: 90,
        icon: 'bolt',
        color: 'purple'
    }
};

// Module State
let currentUid = null;
let activeType = 'pushup';
let challengeDataMap = {}; // { pushup: {...}, situp: {...}, pullup: {...} }
let onboardingMaxInput = 10;

// Active Workout Session State (5-set runner)
let session = null; // { sets: number[], currentSetIdx: number, remainingReps: number, completedReps: number[], skippedSets: boolean[], phase: 'reps'|'rest'|'done', restEndsAt: number, restLeftMs: number, restPaused: boolean }
let restInterval = null;
let saving = false;
let audioCtx = null;

// ==========================================
// 5 SETLİK PROGRESİF PROGRAM ÜRETİCİ
// ==========================================
export function generateDaySets(type, initialMax, dayNumber) {
    const cfg = CHALLENGE_CONFIGS[type] || CHALLENGE_CONFIGS.pushup;
    const safeMax = Math.max(1, Math.min(cfg.target * 2, Number(initialMax) || 1));
    const safeDay = Math.max(1, Math.min(cfg.totalDays, Number(dayNumber) || 1));

    // Gün 1 -> 18 arasında sürdürülebilir kademeli artış (~%65 toplam progresyon)
    const progress = (safeDay - 1) / Math.max(1, cfg.totalDays - 1);
    const effectiveBase = safeMax * (1 + 0.65 * progress);

    // Gerçekçi, yorgunluk dengeli 5 set dağılımı (toplam ~2.25x baz, 3-4. sette nefes payı)
    const multipliers = [0.45, 0.52, 0.42, 0.38, 0.48];
    return multipliers.map((m) => Math.max(1, Math.round(effectiveBase * m)));
}

function getLevelLabel(type, initialMax) {
    const cfg = CHALLENGE_CONFIGS[type] || CHALLENGE_CONFIGS.pushup;
    const ratio = (Number(initialMax) || 0) / cfg.target;
    if (ratio < 0.15) return 'Başlangıç';
    if (ratio < 0.35) return 'Orta';
    if (ratio < 0.65) return 'İleri';
    return 'Usta';
}

function playBeep() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        // iPhone aynı anda birkaç ses bağlamına izin verir; tek bağlam hep yeniden kullanılır
        audioCtx = audioCtx || new AudioCtx();
        const ctx = audioCtx;
        if (ctx.state === 'suspended') ctx.resume();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.26);
    } catch (e) {
        console.warn("Audio beep skipped:", e);
    }
}

function stopRestTimer() {
    if (restInterval) {
        clearInterval(restInterval);
        restInterval = null;
    }
}

// ==========================================
// FIRESTORE YÜKLEME & KAYIT
// ==========================================
async function loadChallengeDoc(uid, type) {
    if (!uid || !CHALLENGE_CONFIGS[type]) return null;
    try {
        const snap = await getDoc(doc(db, "users", uid, "challenges", type));
        if (snap.exists()) {
            challengeDataMap[type] = snap.data();
            return challengeDataMap[type];
        }
        challengeDataMap[type] = null;
        return null;
    } catch (err) {
        console.error(`Challenge load error (${type}):`, err);
        return challengeDataMap[type] || null;
    }
}

const defaultMax = () => activeType === 'pullup' ? 5 : 15;
const completedDayCount = (cfg, data) => Math.min(cfg.totalDays, new Set((data?.history || []).map(h => Number(h.day))).size);
export const isChallengeFinished = (cfg, data) => (data?.history || []).some(h => Number(h.day) >= cfg.totalDays);

// Tamamlanan günü ekler ve kaydedilecek belgeyi döndürür (asistan da bunu kullanır)
export function withCompletedDay(type, prev, sets, skippedSets = 0) {
    const cfg = CHALLENGE_CONFIGS[type];
    const day = Math.min(cfg.totalDays, Math.max(1, Number(prev.currentDay) || 1));
    const totalReps = sets.reduce((a, b) => a + b, 0);
    return {
        type,
        initialMax: prev.initialMax,
        currentDay: Math.min(cfg.totalDays, day + 1),
        totalReps: (Number(prev.totalReps) || 0) + totalReps,
        history: [...(Array.isArray(prev.history) ? prev.history : []), { day, dateStr: formatLocalDateYMD(), sets, totalReps, skippedSets }],
        updatedAt: serverTimestamp()
    };
}

export async function initChallengeView(uid, type = 'pushup') {
    const nextType = CHALLENGE_CONFIGS[type] ? type : 'pushup';
    // Başka ekrana bakıp aynı programa dönünce yarım kalan antrenman sürer
    const resume = session && session.phase !== 'done' && currentUid === uid && activeType === nextType;
    currentUid = uid;
    activeType = nextType;
    stopRestTimer();
    if (!resume) session = null;

    const cfg = CHALLENGE_CONFIGS[activeType];
    const titleEl = document.getElementById('challenge-view-title');
    if (titleEl) titleEl.textContent = cfg.title;

    if (resume) {
        renderChallengeView();
        return;
    }

    const bodyEl = document.getElementById('challenge-view-body');
    if (bodyEl) {
        bodyEl.innerHTML = `<div class="flex justify-center py-12"><div class="w-8 h-8 rounded-full border-4 border-sep border-t-blue animate-spin"></div></div>`;
    }

    await loadChallengeDoc(uid, nextType);
    if (currentUid !== uid || activeType !== nextType) return;
    onboardingMaxInput = defaultMax();
    renderChallengeView();
}

export function clearChallenges() {
    stopRestTimer();
    session = null;
    currentUid = null;
    challengeDataMap = {};
}

// Sayfadan çıkıldığında dinlenme sayacını güvenle durdur
document.addEventListener('viewChanged', (e) => {
    if (e.detail.viewId !== 'view-challenge') {
        if (session && session.phase === 'rest' && !session.restPaused) pauseRest();
    }
});

// ==========================================
// RENDER — 3 MODÜL İÇİN BİREBİR AYNI TASARIM
// ==========================================
function renderChallengeView() {
    const bodyEl = document.getElementById('challenge-view-body');
    const resetBtn = document.getElementById('challenge-reset-btn');
    if (!bodyEl) return;

    const cfg = CHALLENGE_CONFIGS[activeType];
    const data = challengeDataMap[activeType];

    if (resetBtn) {
        if (data) resetBtn.classList.remove('hidden');
        else resetBtn.classList.add('hidden');
    }

    if (session) {
        renderActiveSession(bodyEl, cfg, data);
        return;
    }

    if (!data || !data.initialMax) {
        renderOnboarding(bodyEl, cfg);
        return;
    }

    renderDashboard(bodyEl, cfg, data);
}

// 1. İLK GİRİŞ — MAKSİMUM TEKRAR TESTİ
function renderOnboarding(container, cfg) {
    const previewSets = generateDaySets(activeType, onboardingMaxInput, 1);
    const levelText = getLevelLabel(activeType, onboardingMaxInput);

    container.innerHTML = `
        <div class="rounded-[24px] p-6 bg-page flex flex-col items-center text-center gap-5" style="box-shadow: var(--raised);">
            <div class="w-14 h-14 rounded-full bg-page flex items-center justify-center" style="box-shadow: var(--inset);">
                <span class="material-symbols-rounded text-2xl text-${cfg.color}">${cfg.icon}</span>
            </div>

            <div class="flex flex-col gap-1">
                <span class="text-xs font-bold uppercase tracking-wider text-ink-2">Seviye Belirleme</span>
                <h2 class="text-lg font-bold text-ink">Tek seferde en fazla kaç ${cfg.unit} yapabiliyorsun?</h2>
                <p class="text-xs text-ink-2">Girdiğin değere göre sana özel 5 setlik progresif program hazırlanacak.</p>
            </div>

            <div class="flex items-center justify-between w-full px-2">
                <button type="button" onclick="window.adjustChallengeOnboarding(-1)" class="neo-button w-14 h-14 rounded-full flex items-center justify-center bg-page text-blue" aria-label="Azalt">
                    <span class="material-symbols-rounded text-2xl">remove</span>
                </button>
                <div class="flex flex-col items-center justify-center w-32 h-32 rounded-full bg-page" style="box-shadow: var(--inset);">
                    <input type="number" id="challenge-max-input" min="1" max="200" value="${onboardingMaxInput}" onchange="window.setChallengeOnboarding(this.value)" class="w-20 text-center bg-transparent border-none focus:ring-0 text-3xl font-extrabold text-ink p-0">
                    <span class="text-xs font-semibold text-ink-2">${cfg.unit}</span>
                </div>
                <button type="button" onclick="window.adjustChallengeOnboarding(1)" class="neo-button w-14 h-14 rounded-full flex items-center justify-center bg-page text-green" aria-label="Artır">
                    <span class="material-symbols-rounded text-2xl">add</span>
                </button>
            </div>

            <div class="w-full rounded-2xl p-4 bg-page flex flex-col gap-2" style="box-shadow: var(--inset);">
                <div class="flex items-center justify-between text-xs">
                    <span class="font-semibold text-ink-2">Başlangıç Seviyesi</span>
                    <span class="font-bold text-ink">${levelText}</span>
                </div>
                <div class="flex items-center justify-between text-xs">
                    <span class="font-semibold text-ink-2">1. Gün 5 Set Önizleme</span>
                    <span class="font-bold text-${cfg.color}">${previewSets.join(' · ')}</span>
                </div>
            </div>

            <button type="button" onclick="window.saveChallengeOnboarding()" class="w-full py-4 px-6 rounded-full font-bold text-base text-ink gradient-border shadow-md active:scale-[0.98] transition-transform flex items-center justify-center gap-2">
                <span class="material-symbols-rounded text-${cfg.color}">check_circle</span>
                <span>5 Setlik Programımı Oluştur</span>
            </button>
        </div>
    `;
}

// 2. PROGRAM ANA EKRANI — 5 SETLİK GÜN PLANI & GEÇMİŞ
function renderDashboard(container, cfg, data) {
    const currentDay = Math.min(cfg.totalDays, Math.max(1, Number(data.currentDay) || 1));
    const sets = generateDaySets(activeType, data.initialMax, currentDay);
    const totalDayReps = sets.reduce((a, b) => a + b, 0);
    const history = Array.isArray(data.history) ? data.history : [];
    const completedDays = completedDayCount(cfg, data);
    const finished = isChallengeFinished(cfg, data);
    const pct = Math.min(100, Math.round((completedDays / cfg.totalDays) * 100));

    const setsHtml = sets.map((reps, i) => `
        <div class="flex flex-col items-center justify-center py-3 px-2 rounded-xl bg-page" style="box-shadow: var(--inset);">
            <span class="text-[10px] font-bold text-ink-2 uppercase">Set ${i + 1}</span>
            <span class="text-lg font-extrabold text-ink mt-0.5">${reps}${i === 4 ? '+' : ''}</span>
        </div>
    `).join('');

    const historyHtml = history.length === 0
        ? `<div class="text-xs text-ink-2 italic px-2 py-3 text-center">Henüz tamamlanmış gün yok. İlk antrenmanına başla!</div>`
        : history.slice().reverse().slice(0, 15).map(h => `
            <div class="flex items-center justify-between py-2.5 px-3 rounded-xl bg-page" style="box-shadow: var(--raised-sm);">
                <div class="flex items-center gap-2.5 min-w-0">
                    <div class="rounded-lg flex items-center justify-center shrink-0 bg-green-soft" style="width: 30px; height: 30px;">
                        <span class="material-symbols-rounded text-[18px] text-green">check_circle</span>
                    </div>
                    <div class="flex flex-col min-w-0">
                        <span class="text-xs font-bold text-ink">Gün ${h.day} • ${escapeHtml(h.dateStr || '')}</span>
                        <span class="text-[10px] text-ink-2 truncate">Setler: ${(h.sets || []).join(' · ')}</span>
                    </div>
                </div>
                <span class="text-xs font-extrabold shrink-0 text-${cfg.color}">${h.totalReps || 0}</span>
            </div>
        `).join('');

    container.innerHTML = `
        <!-- Özet Kartı -->
        <div class="rounded-[24px] p-5 bg-page flex flex-col gap-4" style="box-shadow: var(--raised);">
            <div class="flex items-center justify-between">
                <div class="flex items-center gap-3">
                    <div class="w-11 h-11 rounded-full bg-page flex items-center justify-center shrink-0" style="box-shadow: var(--inset);">
                        <span class="material-symbols-rounded text-xl text-${cfg.color}">${cfg.icon}</span>
                    </div>
                    <div>
                        <span class="text-[10px] font-bold uppercase tracking-wider text-ink-2">Hedef: ${cfg.target} ${cfg.unit}</span>
                        <h2 class="text-lg font-bold text-ink">${finished ? 'Tamamlandı' : `Gün ${currentDay} / ${cfg.totalDays}`}</h2>
                    </div>
                </div>
                <div class="text-right">
                    <span class="text-[10px] font-bold uppercase text-ink-2">Başlangıç Maks.</span>
                    <div class="text-sm font-extrabold text-ink">${data.initialMax} ${cfg.unit}</div>
                </div>
            </div>

            <div class="flex flex-col gap-1.5">
                <div class="flex justify-between text-xs font-semibold text-ink-2">
                    <span>Program İlerlemesi (${completedDays}/${cfg.totalDays} gün)</span>
                    <span class="font-bold text-ink">%${pct}</span>
                </div>
                <div class="w-full h-2.5 rounded-full bg-track overflow-hidden">
                    <div class="h-full rounded-full transition-all duration-500 bg-${cfg.color}" style="width: ${pct}%;"></div>
                </div>
            </div>

            <div class="grid grid-cols-2 gap-3 pt-1">
                <div class="rounded-xl p-3 bg-page flex flex-col" style="box-shadow: var(--inset);">
                    <span class="text-[10px] font-bold text-ink-2 uppercase">Toplam Yapılan</span>
                    <span class="text-base font-extrabold text-ink">${data.totalReps || 0}</span>
                </div>
                <div class="rounded-xl p-3 bg-page flex flex-col" style="box-shadow: var(--inset);">
                    <span class="text-[10px] font-bold text-ink-2 uppercase">${finished ? 'Son Gün Hedefi' : 'Bugünkü Hedef'}</span>
                    <span class="text-base font-extrabold text-${cfg.color}">${totalDayReps} ${cfg.unit}</span>
                </div>
            </div>
        </div>

        <!-- Bugünün 5 Setlik Planı -->
        <div class="rounded-[24px] p-5 bg-page flex flex-col gap-4" style="box-shadow: var(--raised);">
            <div class="flex items-center justify-between">
                <h3 class="text-sm font-bold text-ink">${finished ? 'Son Günün 5 Seti' : 'Bugünün 5 Seti'}</h3>
                <span class="text-xs font-semibold text-ink-2">Dinlenme: ${cfg.defaultRestSec} sn</span>
            </div>
            <div class="grid grid-cols-5 gap-2">
                ${setsHtml}
            </div>
            <button type="button" onclick="window.startChallengeSession()" class="w-full py-4 px-6 rounded-full font-bold text-base text-ink gradient-border shadow-md active:scale-[0.98] transition-transform flex items-center justify-center gap-2">
                <span class="material-symbols-rounded text-${cfg.color}">play_arrow</span>
                <span>${finished ? 'Son Günü Tekrarla' : 'Antrenmana Başla'}</span>
            </button>
        </div>

        <!-- Geçmiş Kayıtlar -->
        <div class="flex flex-col gap-2.5">
            <div class="flex items-center justify-between px-1">
                <h3 class="text-xs font-bold text-ink-2 uppercase tracking-wider">Modül Geçmişi</h3>
                <span class="text-xs font-semibold text-ink-2">${history.length} kayıt</span>
            </div>
            <div class="flex flex-col gap-2">
                ${historyHtml}
            </div>
        </div>
    `;
}

// 3. CANLI 5 SETLİK ANTRENMAN AKIŞI (KALAN TEKRAR + SET ARASI SAYAÇ + DURDUR + GEÇ)
function renderActiveSession(container, cfg, data) {
    const s = session;
    const stepDots = s.sets.map((reps, i) => {
        const isDone = i < s.currentSetIdx || s.phase === 'done';
        const isCurrent = i === s.currentSetIdx && s.phase !== 'done';
        const isSkipped = s.skippedSets[i];
        const bg = isDone ? (isSkipped ? 'bg-fill' : 'bg-green') : isCurrent ? `bg-${cfg.color}` : 'bg-track';
        return `
            <div class="flex-1 flex flex-col items-center gap-1">
                <div class="w-full h-2 rounded-full transition-all ${bg}"></div>
                <span class="text-[10px] font-bold ${isCurrent ? `text-${cfg.color}` : 'text-ink-2'}">S${i + 1}: ${reps}</span>
            </div>
        `;
    }).join('');

    const overlayStyle = `position: fixed; top: 0; left: 0; right: 0; bottom: 84px; max-width: 420px; margin: 0 auto; z-index: 60; overflow: hidden; padding: calc(env(safe-area-inset-top, 12px) + 8px) 16px 8px 16px;`;

    if (s.phase === 'done') {
        const totalDone = s.completedReps.reduce((a, b) => a + b, 0);
        container.innerHTML = `
            <div class="challenge-active-overlay bg-page flex flex-col" style="${overlayStyle}">
                <div class="w-full flex-1 rounded-[28px] p-5 bg-page flex flex-col items-center justify-between text-center overflow-hidden" style="box-shadow: var(--raised);">
                    <div class="w-full flex flex-col items-center gap-2.5">
                        <span class="text-xs font-extrabold tracking-wide text-ink">${cfg.title}</span>
                        <div class="w-full flex items-center gap-2">${stepDots}</div>
                    </div>
                    <div class="flex flex-col items-center gap-3 w-full" style="margin-top: auto; margin-bottom: auto;">
                        <div class="w-16 h-16 rounded-full flex items-center justify-center bg-green-soft">
                            <span class="material-symbols-rounded text-4xl text-green">emoji_events</span>
                        </div>
                        <div>
                            <h2 class="text-xl font-extrabold text-ink">Tebrikler!</h2>
                            <p class="text-xs text-ink-2 mt-0.5">5 setlik ${cfg.title} antrenmanını tamamladın.</p>
                        </div>
                        <div class="w-full rounded-2xl p-4 bg-page flex flex-col gap-1" style="box-shadow: var(--inset);">
                            <span class="text-xs font-semibold text-ink-2">Toplam Tekrar</span>
                            <span class="text-3xl font-extrabold text-${cfg.color}">${totalDone} ${cfg.unit}</span>
                            <span class="text-[11px] text-ink-2 mt-0.5">Setler: ${s.completedReps.join(' · ')}</span>
                        </div>
                    </div>
                    <button type="button" onclick="window.exitChallengeSession()" class="w-full py-3.5 px-6 rounded-full font-bold text-sm text-ink gradient-border shadow-md active:scale-[0.98] transition-transform">
                        Program Ekranına Dön
                    </button>
                </div>
            </div>
        `;
        return;
    }

    if (s.phase === 'rest') {
        const timeStr = restText();
        const nextSetReps = s.sets[s.currentSetIdx];

        container.innerHTML = `
            <div class="challenge-active-overlay bg-page flex flex-col" style="${overlayStyle}">
                <div class="w-full flex-1 rounded-[28px] p-5 bg-page flex flex-col items-center justify-between text-center overflow-hidden" style="box-shadow: var(--raised);">
                    <div class="w-full flex flex-col items-center gap-2.5">
                        <span class="text-xs font-extrabold tracking-wide text-ink">${cfg.title}</span>
                        <div class="w-full flex items-center gap-2">${stepDots}</div>
                        <div class="pt-1">
                            <span class="text-[11px] font-bold uppercase tracking-wider text-ink-2">Set Arası Dinlenme</span>
                            <h2 class="text-base font-bold text-ink mt-0.5">Sıradaki: Set ${s.currentSetIdx + 1} (${nextSetReps} ${cfg.unit})</h2>
                        </div>
                    </div>

                    <!-- Dinlenme Sayacı Dairesi -->
                    <div class="flex flex-col items-center gap-4" style="margin-top: auto; margin-bottom: auto;">
                        <div class="rounded-full bg-page flex flex-col items-center justify-center" style="width: 164px; height: 164px; box-shadow: var(--inset);">
                            <span id="challenge-rest-display" class="text-4xl font-extrabold text-ink">${timeStr}</span>
                            <span class="text-xs font-semibold text-ink-2 mt-1">${s.restPaused ? 'Duraklatıldı' : 'Dinleniliyor'}</span>
                        </div>

                        <!-- Sayaç Kontrolleri: Durdur / +15sn -->
                        <div class="flex items-center justify-center gap-3">
                            <button type="button" onclick="window.toggleChallengeRestPause()" class="py-2.5 px-5 rounded-2xl bg-page text-xs font-bold text-ink flex items-center justify-center gap-1.5 active:scale-95 transition-transform" style="box-shadow: var(--raised);">
                                <span class="material-symbols-rounded text-[18px] text-${cfg.color}">${s.restPaused ? 'play_arrow' : 'pause'}</span>
                                <span>${s.restPaused ? 'Devam Et' : 'Durdur'}</span>
                            </button>
                            <button type="button" onclick="window.addChallengeRestSeconds(15)" class="py-2.5 px-5 rounded-2xl bg-page text-xs font-bold text-ink-2 active:scale-95 transition-transform" style="box-shadow: var(--raised);">
                                +15 sn
                            </button>
                        </div>
                    </div>

                    <div class="flex flex-col gap-2 w-full">
                        <button type="button" onclick="window.skipChallengeRest()" class="w-full py-3.5 px-5 rounded-full font-bold text-sm text-ink gradient-border shadow-md active:scale-[0.98] transition-transform flex items-center justify-center gap-2">
                            <span class="material-symbols-rounded text-[18px] text-${cfg.color}">skip_next</span>
                            <span>Dinlenmeyi Geç — Set ${s.currentSetIdx + 1}'e Başla</span>
                        </button>
                        <button type="button" onclick="window.exitChallengeSession()" class="text-xs font-semibold text-ink-2 py-1">
                            Antrenmandan Çık
                        </button>
                    </div>
                </div>
            </div>
        `;
        return;
    }

    // Aktif Set (Kalan Tekrar Sayacı)
    const targetReps = s.sets[s.currentSetIdx];
    const doneInSet = Math.max(0, targetReps - s.remainingReps);

    container.innerHTML = `
        <div class="challenge-active-overlay bg-page flex flex-col" style="${overlayStyle}">
            <div class="w-full flex-1 rounded-[28px] p-5 bg-page flex flex-col items-center justify-between text-center overflow-hidden" style="box-shadow: var(--raised);">
                <div class="w-full flex flex-col items-center gap-2.5">
                    <span class="text-xs font-extrabold tracking-wide text-ink">${cfg.title}</span>
                    <div class="w-full flex items-center gap-2">${stepDots}</div>
                    <div class="pt-1">
                        <span class="text-[11px] font-bold uppercase tracking-wider text-ink-2">Set ${s.currentSetIdx + 1} / 5 • Hedef ${targetReps} ${cfg.unit}</span>
                        <h2 class="text-base font-bold text-ink mt-0.5">Kalan Tekrar Sayacı</h2>
                    </div>
                </div>

                <!-- Dokunulabilir Büyük Kalan Tekrar Sayacı -->
                <div class="flex flex-col items-center gap-4" style="margin-top: auto; margin-bottom: auto;">
                    <button type="button" onclick="window.decrementChallengeRep()" class="rounded-full bg-page flex flex-col items-center justify-center active:scale-95 transition-transform select-none" style="width: 164px; height: 164px; box-shadow: var(--raised);">
                        <span class="text-5xl font-extrabold leading-none text-${cfg.color}">${s.remainingReps}</span>
                        <span class="text-xs font-bold text-ink-2 mt-2">kalan (${doneInSet}/${targetReps})</span>
                        <span class="text-[10px] font-semibold text-ink-2 mt-0.5">Her tekrarda dokun</span>
                    </button>

                    <!-- -1 / +1 İnce Ayar -->
                    <div class="flex items-center justify-center gap-4">
                        <button type="button" onclick="window.adjustChallengeRep(1)" class="neo-button w-11 h-11 rounded-full flex items-center justify-center bg-page text-ink-2" aria-label="Kalan tekrarı artır">
                            <span class="material-symbols-rounded text-xl">add</span>
                        </button>
                        <button type="button" onclick="window.decrementChallengeRep()" class="neo-button w-11 h-11 rounded-full flex items-center justify-center bg-page text-green" aria-label="1 tekrar yapıldı">
                            <span class="material-symbols-rounded text-xl">remove</span>
                        </button>
                    </div>
                </div>

                <!-- Seti Tamamla + Seti Geç -->
                <div class="flex flex-col gap-2.5 w-full">
                    <button type="button" onclick="window.completeChallengeSet()" class="w-full py-3.5 px-6 rounded-full font-bold text-sm text-ink gradient-border shadow-md active:scale-[0.98] transition-transform flex items-center justify-center gap-2">
                        <span class="material-symbols-rounded text-green text-[20px]">check_circle</span>
                        <span>Seti Tamamla</span>
                    </button>
                    <div class="flex items-center justify-between gap-2.5">
                        <button type="button" onclick="window.skipChallengeSet()" class="flex-1 py-2.5 px-4 rounded-2xl bg-page text-xs font-bold text-ink-2 flex items-center justify-center gap-1 active:scale-95 transition-transform" style="box-shadow: var(--raised);">
                            <span class="material-symbols-rounded text-[18px]">skip_next</span>
                            <span>Seti Geç</span>
                        </button>
                        <button type="button" onclick="window.exitChallengeSession()" class="py-2.5 px-5 rounded-2xl bg-page text-xs font-bold text-red active:scale-95 transition-transform" style="box-shadow: var(--raised);">
                            Çık
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// ==========================================
// DİNLENME SAYACI DÖNGÜSÜ
// ==========================================
// Bitiş anı saklanır: ekran kilitliyken sayaç geri kalmaz
const restLeftMs = () => session.restPaused ? session.restLeftMs : Math.max(0, session.restEndsAt - Date.now());
const restText = () => {
    const sec = Math.ceil(restLeftMs() / 1000);
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
};

function pauseRest() {
    session.restLeftMs = restLeftMs();
    session.restPaused = true;
    stopRestTimer();
}

function resumeRest() {
    session.restEndsAt = Date.now() + session.restLeftMs;
    session.restPaused = false;
    startRestTimerLoop();
}

function beginNextSet() {
    stopRestTimer();
    session.phase = 'reps';
    session.remainingReps = session.sets[session.currentSetIdx];
    renderChallengeView();
}

function startRestTimerLoop() {
    stopRestTimer();
    restInterval = setInterval(() => {
        if (!session || session.phase !== 'rest' || session.restPaused) return stopRestTimer();
        if (restLeftMs() <= 0) {
            playBeep();
            if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
            beginNextSet();
            return;
        }
        const disp = document.getElementById('challenge-rest-display');
        if (disp) disp.textContent = restText();
    }, 250);
}

async function finishWorkoutAndSave() {
    stopRestTimer();
    const type = activeType;
    const uid = currentUid;
    const prev = challengeDataMap[type];
    if (!uid || !prev || saving) return;
    if (session.completedReps.every(reps => reps === 0)) {
        session = null;
        renderChallengeView();
        alert('Hiç tekrar yapılmadığı için bu gün tamamlanmış sayılmadı.');
        return;
    }

    const finishedSession = session;
    const updated = withCompletedDay(type, prev, [...session.completedReps], session.skippedSets.filter(Boolean).length);
    challengeDataMap[type] = updated;
    session.phase = 'done';
    renderChallengeView();

    saving = true;
    try {
        await settleSave(setDoc(doc(db, "users", uid, "challenges", type), updated, { merge: true }));
    } catch (err) {
        console.error("Challenge save error:", err);
        // Kaydedilemeyen gün tamamlanmış görünmesin
        if (currentUid === uid) {
            challengeDataMap[type] = prev;
            if (session === finishedSession) session = null;
            if (activeType === type) renderChallengeView();
        }
        alert("Antrenman kaydedilemedi. Lütfen tekrar dene.");
    } finally {
        saving = false;
    }
}

function advanceAfterSet(doneReps, wasSkipped) {
    if (!session) return;
    const cfg = CHALLENGE_CONFIGS[activeType];
    session.completedReps[session.currentSetIdx] = doneReps;
    session.skippedSets[session.currentSetIdx] = wasSkipped;

    if (session.currentSetIdx >= session.sets.length - 1) {
        finishWorkoutAndSave();
        return;
    }

    session.currentSetIdx += 1;
    session.phase = 'rest';
    session.restLeftMs = cfg.defaultRestSec * 1000;
    resumeRest();
    renderChallengeView();
}

// ==========================================
// GLOBAL WINDOW HANDLERS
// ==========================================
window.adjustChallengeOnboarding = function(delta) {
    onboardingMaxInput = Math.max(1, Math.min(200, (Number(onboardingMaxInput) || 1) + delta));
    renderChallengeView();
};

window.setChallengeOnboarding = function(val) {
    const parsed = parseInt(val, 10);
    if (!isNaN(parsed)) {
        onboardingMaxInput = Math.max(1, Math.min(200, parsed));
    }
    renderChallengeView();
};

window.saveChallengeOnboarding = async function() {
    if (!currentUid) return;
    const inputEl = document.getElementById('challenge-max-input');
    if (inputEl) {
        const v = parseInt(inputEl.value, 10);
        if (!isNaN(v) && v >= 1) onboardingMaxInput = Math.min(200, v);
    }

    const newData = {
        type: activeType,
        initialMax: onboardingMaxInput,
        currentDay: 1,
        totalReps: 0,
        history: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    };

    try {
        await setDoc(doc(db, "users", currentUid, "challenges", activeType), newData);
        challengeDataMap[activeType] = newData;
        renderChallengeView();
    } catch (err) {
        console.error("Challenge onboarding save error:", err);
        alert("Program oluşturulurken hata oluştu.");
    }
};

window.startChallengeSession = function() {
    const data = challengeDataMap[activeType];
    if (!data) return;
    const sets = generateDaySets(activeType, data.initialMax, data.currentDay || 1);
    session = {
        sets,
        currentSetIdx: 0,
        remainingReps: sets[0],
        completedReps: [0, 0, 0, 0, 0],
        skippedSets: [false, false, false, false, false],
        phase: 'reps',
        restEndsAt: 0,
        restLeftMs: 0,
        restPaused: false
    };
    renderChallengeView();
};

window.decrementChallengeRep = function() {
    if (!session || session.phase !== 'reps') return;
    if (navigator.vibrate) navigator.vibrate(20);
    session.remainingReps = Math.max(0, session.remainingReps - 1);
    if (session.remainingReps === 0) {
        const target = session.sets[session.currentSetIdx];
        advanceAfterSet(target, false);
    } else {
        renderChallengeView();
    }
};

window.adjustChallengeRep = function(delta) {
    if (!session || session.phase !== 'reps') return;
    const target = session.sets[session.currentSetIdx];
    session.remainingReps = Math.max(0, Math.min(target + 50, session.remainingReps + delta));
    renderChallengeView();
};

window.completeChallengeSet = function() {
    if (!session || session.phase !== 'reps') return;
    const target = session.sets[session.currentSetIdx];
    advanceAfterSet(target, false);
};

window.skipChallengeSet = function() {
    if (!session || session.phase !== 'reps') return;
    const target = session.sets[session.currentSetIdx];
    const alreadyDone = Math.max(0, target - session.remainingReps);
    advanceAfterSet(alreadyDone, true);
};

window.toggleChallengeRestPause = function() {
    if (!session || session.phase !== 'rest') return;
    if (session.restPaused) resumeRest();
    else pauseRest();
    renderChallengeView();
};

window.addChallengeRestSeconds = function(sec) {
    if (!session || session.phase !== 'rest') return;
    if (session.restPaused) session.restLeftMs += sec * 1000;
    else session.restEndsAt += sec * 1000;
    renderChallengeView();
};

window.skipChallengeRest = function() {
    if (session && session.phase === 'rest') beginNextSet();
};

window.exitChallengeSession = async function() {
    const inProgress = session && session.phase !== 'done' && (session.currentSetIdx > 0 || session.remainingReps < session.sets[0]);
    if (inProgress && !await showConfirm('Yaptığın setler kaydedilmeyecek.', { title: 'Antrenmandan çık', ok: 'Çık' })) return;
    stopRestTimer();
    session = null;
    renderChallengeView();
};

window.resetChallengeHistory = async function() {
    if (!currentUid) return;
    const cfg = CHALLENGE_CONFIGS[activeType];
    if (!await showConfirm(`"${cfg.title}" modülündeki tüm geçmiş ve ilerleme sıfırlansın mı? Başlangıç testini yeniden yapacaksın.`, { title: 'Baştan başla', ok: 'Sıfırla' })) {
        return;
    }
    stopRestTimer();
    session = null;
    try {
        await deleteDoc(doc(db, "users", currentUid, "challenges", activeType));
        challengeDataMap[activeType] = null;
        onboardingMaxInput = defaultMax();
        renderChallengeView();
    } catch (err) {
        console.error("Challenge reset error:", err);
        alert("Geçmiş sıfırlanırken hata oluştu.");
    }
};

export async function refreshChallengeCardSubtitles(uid) {
    const targetUid = uid || currentUid;
    if (!targetUid) return;
    try {
        const snap = await getDocs(collection(db, "users", targetUid, "challenges"));
        const docsMap = {};
        snap.forEach(d => { docsMap[d.id] = d.data(); });
        Object.values(CHALLENGE_CONFIGS).forEach(cfg => {
            const el = document.getElementById(`challenge-sub-${cfg.id}`);
            if (!el) return;
            const d = docsMap[cfg.id];
            if (d) {
                challengeDataMap[cfg.id] = d;
                const day = Math.min(cfg.totalDays, Math.max(1, Number(d.currentDay) || 1));
                const reps = Number(d.totalReps) || 0;
                el.textContent = `${isChallengeFinished(cfg, d) ? 'Tamamlandı' : `Gün ${day}/${cfg.totalDays}`} • ${reps} ${cfg.unit}`;
            } else {
                el.textContent = `5 setlik kişisel ${cfg.unit} programı`;
            }
        });
    } catch (err) {
        console.warn("Challenge subtitles refresh skipped:", err);
    }
}
