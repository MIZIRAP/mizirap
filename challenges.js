import { db } from "./firebase-config.js";
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, formatLocalDateYMD } from "./utils.js";

// ==========================================
// 100 ŞINAV / 100 MEKİK / 50 BARFİKS MODÜLÜ
// ==========================================

const CHALLENGE_CONFIGS = {
    pushup: {
        id: 'pushup',
        title: '100 Şınav',
        unit: 'şınav',
        target: 100,
        totalDays: 18,
        defaultRestSec: 75,
        icon: 'fitness_center',
        accentColor: '#3B82F6'
    },
    situp: {
        id: 'situp',
        title: '100 Mekik',
        unit: 'mekik',
        target: 100,
        totalDays: 18,
        defaultRestSec: 75,
        icon: 'self_improvement',
        accentColor: '#22C55E'
    },
    pullup: {
        id: 'pullup',
        title: '50 Barfiks',
        unit: 'barfiks',
        target: 50,
        totalDays: 18,
        defaultRestSec: 90,
        icon: 'bolt',
        accentColor: '#A855F7'
    }
};

// Module State
let currentUid = null;
let activeType = 'pushup';
let challengeDataMap = {}; // { pushup: {...}, situp: {...}, pullup: {...} }
let onboardingMaxInput = 10;

// Active Workout Session State (5-set runner)
let session = null; // { sets: number[], currentSetIdx: number, remainingReps: number, completedReps: number[], skippedSets: boolean[], phase: 'reps'|'rest'|'done', restSecondsLeft: number, restTotalSeconds: number, restPaused: boolean }
let restInterval = null;

// ==========================================
// 5 SETLİK PROGRESİF PROGRAM ÜRETİCİ
// ==========================================
function generateDaySets(type, initialMax, dayNumber) {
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
        const ctx = new AudioCtx();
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

export async function initChallengeView(uid, type = 'pushup') {
    currentUid = uid;
    activeType = CHALLENGE_CONFIGS[type] ? type : 'pushup';
    stopRestTimer();
    session = null;

    const cfg = CHALLENGE_CONFIGS[activeType];
    const titleEl = document.getElementById('challenge-view-title');
    if (titleEl) titleEl.textContent = cfg.title;

    const bodyEl = document.getElementById('challenge-view-body');
    if (bodyEl) {
        bodyEl.innerHTML = `<div class="flex justify-center py-12"><div class="w-8 h-8 rounded-full border-4 border-[#D1D9E6] border-t-[#3B82F6] animate-spin"></div></div>`;
    }

    await loadChallengeDoc(uid, activeType);
    onboardingMaxInput = activeType === 'pullup' ? 5 : 15;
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
        if (session && session.phase === 'rest' && !session.restPaused) {
            session.restPaused = true;
            stopRestTimer();
        }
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
        <div class="rounded-[24px] p-6 bg-[#F0F2F8] flex flex-col items-center text-center gap-5" style="box-shadow: 6px 6px 12px #D1D9E6, -6px -6px 12px rgba(255, 255, 255, 0.7);">
            <div class="w-14 h-14 rounded-full bg-[#F0F2F8] flex items-center justify-center" style="box-shadow: inset 4px 4px 8px #D1D9E6, inset -4px -4px 8px rgba(255, 255, 255, 0.7);">
                <span class="material-symbols-rounded text-2xl" style="color: ${cfg.accentColor};">${cfg.icon}</span>
            </div>

            <div class="flex flex-col gap-1">
                <span class="text-xs font-bold uppercase tracking-wider text-[#64748B]">Seviye Belirleme</span>
                <h2 class="text-lg font-bold text-[#1E293B]">Tek seferde en fazla kaç ${cfg.unit} yapabiliyorsun?</h2>
                <p class="text-xs text-[#64748B]">Girdiğin değere göre sana özel 5 setlik progresif program hazırlanacak.</p>
            </div>

            <div class="flex items-center justify-between w-full px-2">
                <button type="button" onclick="window.adjustChallengeOnboarding(-1)" class="neo-button w-14 h-14 rounded-full flex items-center justify-center bg-[#F0F2F8] text-[#3B82F6]" aria-label="Azalt">
                    <span class="material-symbols-rounded text-2xl">remove</span>
                </button>
                <div class="flex flex-col items-center justify-center w-32 h-32 rounded-full bg-[#F0F2F8]" style="box-shadow: inset 4px 4px 8px #D1D9E6, inset -4px -4px 8px rgba(255, 255, 255, 0.7);">
                    <input type="number" id="challenge-max-input" min="1" max="200" value="${onboardingMaxInput}" onchange="window.setChallengeOnboarding(this.value)" class="w-20 text-center bg-transparent border-none focus:ring-0 text-3xl font-extrabold text-[#1E293B] p-0">
                    <span class="text-xs font-semibold text-[#64748B]">${cfg.unit}</span>
                </div>
                <button type="button" onclick="window.adjustChallengeOnboarding(1)" class="neo-button w-14 h-14 rounded-full flex items-center justify-center bg-[#F0F2F8] text-[#22C55E]" aria-label="Artır">
                    <span class="material-symbols-rounded text-2xl">add</span>
                </button>
            </div>

            <div class="w-full rounded-2xl p-4 bg-[#F0F2F8] flex flex-col gap-2" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px rgba(255, 255, 255, 0.8);">
                <div class="flex items-center justify-between text-xs">
                    <span class="font-semibold text-[#64748B]">Başlangıç Seviyesi</span>
                    <span class="font-bold text-[#1E293B]">${levelText}</span>
                </div>
                <div class="flex items-center justify-between text-xs">
                    <span class="font-semibold text-[#64748B]">1. Gün 5 Set Önizleme</span>
                    <span class="font-bold" style="color: ${cfg.accentColor};">${previewSets.join(' · ')}</span>
                </div>
            </div>

            <button type="button" onclick="window.saveChallengeOnboarding()" class="w-full py-4 px-6 rounded-full font-bold text-base text-[#1E293B] gradient-border shadow-md active:scale-[0.98] transition-transform flex items-center justify-center gap-2">
                <span class="material-symbols-rounded" style="color: ${cfg.accentColor};">check_circle</span>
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
    const completedDays = history.length;
    const pct = Math.min(100, Math.round((completedDays / cfg.totalDays) * 100));

    const setsHtml = sets.map((reps, i) => `
        <div class="flex flex-col items-center justify-center py-3 px-2 rounded-xl bg-[#F0F2F8]" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px rgba(255, 255, 255, 0.8);">
            <span class="text-[10px] font-bold text-[#64748B] uppercase">Set ${i + 1}</span>
            <span class="text-lg font-extrabold text-[#1E293B] mt-0.5">${reps}${i === 4 ? '+' : ''}</span>
        </div>
    `).join('');

    const historyHtml = history.length === 0
        ? `<div class="text-xs text-[#64748B] italic px-2 py-3 text-center">Henüz tamamlanmış gün yok. İlk antrenmanına başla!</div>`
        : history.slice().reverse().slice(0, 15).map(h => `
            <div class="flex items-center justify-between py-2.5 px-3 rounded-xl bg-[#F0F2F8]" style="box-shadow: 3px 3px 6px #D1D9E6, -3px -3px 6px rgba(255, 255, 255, 0.8);">
                <div class="flex items-center gap-2.5 min-w-0">
                    <div class="rounded-lg flex items-center justify-center shrink-0" style="width: 30px; height: 30px; background-color: #22C55E1A;">
                        <span class="material-symbols-rounded text-[18px] text-[#22C55E]">check_circle</span>
                    </div>
                    <div class="flex flex-col min-w-0">
                        <span class="text-xs font-bold text-[#1E293B]">Gün ${h.day} • ${escapeHtml(h.dateStr || '')}</span>
                        <span class="text-[10px] text-[#64748B] truncate">Setler: ${(h.sets || []).join(' · ')}</span>
                    </div>
                </div>
                <span class="text-xs font-extrabold shrink-0" style="color: ${cfg.accentColor};">${h.totalReps || 0}</span>
            </div>
        `).join('');

    container.innerHTML = `
        <!-- Özet Kartı -->
        <div class="rounded-[24px] p-5 bg-[#F0F2F8] flex flex-col gap-4" style="box-shadow: 6px 6px 12px #D1D9E6, -6px -6px 12px rgba(255, 255, 255, 0.7);">
            <div class="flex items-center justify-between">
                <div class="flex items-center gap-3">
                    <div class="w-11 h-11 rounded-full bg-[#F0F2F8] flex items-center justify-center shrink-0" style="box-shadow: inset 3px 3px 6px #D1D9E6, inset -3px -3px 6px rgba(255, 255, 255, 0.7);">
                        <span class="material-symbols-rounded text-xl" style="color: ${cfg.accentColor};">${cfg.icon}</span>
                    </div>
                    <div>
                        <span class="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Hedef: ${cfg.target} ${cfg.unit}</span>
                        <h2 class="text-lg font-bold text-[#1E293B]">Gün ${currentDay} / ${cfg.totalDays}</h2>
                    </div>
                </div>
                <div class="text-right">
                    <span class="text-[10px] font-bold uppercase text-[#64748B]">Başlangıç Maks.</span>
                    <div class="text-sm font-extrabold text-[#1E293B]">${data.initialMax} ${cfg.unit}</div>
                </div>
            </div>

            <div class="flex flex-col gap-1.5">
                <div class="flex justify-between text-xs font-semibold text-[#64748B]">
                    <span>Program İlerlemesi (${completedDays}/${cfg.totalDays} gün)</span>
                    <span class="font-bold text-[#1E293B]">%${pct}</span>
                </div>
                <div class="w-full h-2.5 rounded-full bg-[#E0E5EC] overflow-hidden">
                    <div class="h-full rounded-full transition-all duration-500" style="width: ${pct}%; background-color: ${cfg.accentColor};"></div>
                </div>
            </div>

            <div class="grid grid-cols-2 gap-3 pt-1">
                <div class="rounded-xl p-3 bg-[#F0F2F8] flex flex-col" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px rgba(255, 255, 255, 0.8);">
                    <span class="text-[10px] font-bold text-[#64748B] uppercase">Toplam Yapılan</span>
                    <span class="text-base font-extrabold text-[#1E293B]">${data.totalReps || 0}</span>
                </div>
                <div class="rounded-xl p-3 bg-[#F0F2F8] flex flex-col" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px rgba(255, 255, 255, 0.8);">
                    <span class="text-[10px] font-bold text-[#64748B] uppercase">Bugünkü Hedef</span>
                    <span class="text-base font-extrabold" style="color: ${cfg.accentColor};">${totalDayReps} ${cfg.unit}</span>
                </div>
            </div>
        </div>

        <!-- Bugünün 5 Setlik Planı -->
        <div class="rounded-[24px] p-5 bg-[#F0F2F8] flex flex-col gap-4" style="box-shadow: 6px 6px 12px #D1D9E6, -6px -6px 12px rgba(255, 255, 255, 0.7);">
            <div class="flex items-center justify-between">
                <h3 class="text-sm font-bold text-[#1E293B]">Bugünün 5 Seti</h3>
                <span class="text-xs font-semibold text-[#64748B]">Dinlenme: ${cfg.defaultRestSec} sn</span>
            </div>
            <div class="grid grid-cols-5 gap-2">
                ${setsHtml}
            </div>
            <button type="button" onclick="window.startChallengeSession()" class="w-full py-4 px-6 rounded-full font-bold text-base text-[#1E293B] gradient-border shadow-md active:scale-[0.98] transition-transform flex items-center justify-center gap-2">
                <span class="material-symbols-rounded" style="color: ${cfg.accentColor};">play_arrow</span>
                <span>Antrenmana Başla</span>
            </button>
        </div>

        <!-- Geçmiş Kayıtlar -->
        <div class="flex flex-col gap-2.5">
            <div class="flex items-center justify-between px-1">
                <h3 class="text-xs font-bold text-[#64748B] uppercase tracking-wider">Modül Geçmişi</h3>
                <span class="text-xs font-semibold text-[#64748B]">${history.length} kayıt</span>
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
        let bg = '#E0E5EC';
        let txt = '#64748B';
        if (isDone) {
            bg = isSkipped ? '#CBD5E1' : '#22C55E';
            txt = '#FFFFFF';
        } else if (isCurrent) {
            bg = cfg.accentColor;
            txt = '#FFFFFF';
        }
        return `
            <div class="flex-1 flex flex-col items-center gap-1">
                <div class="w-full h-2 rounded-full transition-all" style="background-color: ${bg};"></div>
                <span class="text-[10px] font-bold" style="color: ${isCurrent ? cfg.accentColor : '#64748B'};">S${i + 1}: ${reps}</span>
            </div>
        `;
    }).join('');

    const overlayStyle = `position: fixed; top: 0; left: 0; right: 0; bottom: 84px; max-width: 420px; margin: 0 auto; z-index: 60; overflow: hidden; padding: calc(env(safe-area-inset-top, 12px) + 8px) 16px 8px 16px;`;

    if (s.phase === 'done') {
        const totalDone = s.completedReps.reduce((a, b) => a + b, 0);
        container.innerHTML = `
            <div class="challenge-active-overlay bg-[#F0F2F8] flex flex-col" style="${overlayStyle}">
                <div class="w-full flex-1 rounded-[28px] p-5 bg-[#F0F2F8] flex flex-col items-center justify-between text-center overflow-hidden" style="box-shadow: 6px 6px 12px #D1D9E6, -6px -6px 12px rgba(255, 255, 255, 0.7);">
                    <div class="w-full flex flex-col items-center gap-2.5">
                        <span class="text-xs font-extrabold tracking-wide text-[#1E293B]">${cfg.title}</span>
                        <div class="w-full flex items-center gap-2">${stepDots}</div>
                    </div>
                    <div class="flex flex-col items-center gap-3 w-full" style="margin-top: auto; margin-bottom: auto;">
                        <div class="w-16 h-16 rounded-full flex items-center justify-center" style="background-color: #22C55E1A;">
                            <span class="material-symbols-rounded text-4xl text-[#22C55E]">emoji_events</span>
                        </div>
                        <div>
                            <h2 class="text-xl font-extrabold text-[#1E293B]">Tebrikler!</h2>
                            <p class="text-xs text-[#64748B] mt-0.5">5 setlik ${cfg.title} antrenmanını tamamladın.</p>
                        </div>
                        <div class="w-full rounded-2xl p-4 bg-[#F0F2F8] flex flex-col gap-1" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px rgba(255, 255, 255, 0.8);">
                            <span class="text-xs font-semibold text-[#64748B]">Toplam Tekrar</span>
                            <span class="text-3xl font-extrabold" style="color: ${cfg.accentColor};">${totalDone} ${cfg.unit}</span>
                            <span class="text-[11px] text-[#64748B] mt-0.5">Setler: ${s.completedReps.join(' · ')}</span>
                        </div>
                    </div>
                    <button type="button" onclick="window.exitChallengeSession()" class="w-full py-3.5 px-6 rounded-full font-bold text-sm text-[#1E293B] gradient-border shadow-md active:scale-[0.98] transition-transform">
                        Program Ekranına Dön
                    </button>
                </div>
            </div>
        `;
        return;
    }

    if (s.phase === 'rest') {
        const mins = Math.floor(s.restSecondsLeft / 60);
        const secs = s.restSecondsLeft % 60;
        const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        const nextSetReps = s.sets[s.currentSetIdx];

        container.innerHTML = `
            <div class="challenge-active-overlay bg-[#F0F2F8] flex flex-col" style="${overlayStyle}">
                <div class="w-full flex-1 rounded-[28px] p-5 bg-[#F0F2F8] flex flex-col items-center justify-between text-center overflow-hidden" style="box-shadow: 6px 6px 12px #D1D9E6, -6px -6px 12px rgba(255, 255, 255, 0.7);">
                    <div class="w-full flex flex-col items-center gap-2.5">
                        <span class="text-xs font-extrabold tracking-wide text-[#1E293B]">${cfg.title}</span>
                        <div class="w-full flex items-center gap-2">${stepDots}</div>
                        <div class="pt-1">
                            <span class="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Set Arası Dinlenme</span>
                            <h2 class="text-base font-bold text-[#1E293B] mt-0.5">Sıradaki: Set ${s.currentSetIdx + 1} (${nextSetReps} ${cfg.unit})</h2>
                        </div>
                    </div>

                    <!-- Dinlenme Sayacı Dairesi -->
                    <div class="flex flex-col items-center gap-4" style="margin-top: auto; margin-bottom: auto;">
                        <div class="rounded-full bg-[#F0F2F8] flex flex-col items-center justify-center" style="width: 164px; height: 164px; box-shadow: inset 6px 6px 12px #D1D9E6, inset -6px -6px 12px rgba(255, 255, 255, 0.8);">
                            <span id="challenge-rest-display" class="text-4xl font-extrabold text-[#1E293B]">${timeStr}</span>
                            <span class="text-xs font-semibold text-[#64748B] mt-1">${s.restPaused ? 'Duraklatıldı' : 'Dinleniliyor'}</span>
                        </div>

                        <!-- Sayaç Kontrolleri: Durdur / +15sn -->
                        <div class="flex items-center justify-center gap-3">
                            <button type="button" onclick="window.toggleChallengeRestPause()" class="py-2.5 px-5 rounded-2xl bg-[#F0F2F8] text-xs font-bold text-[#1E293B] flex items-center justify-center gap-1.5 active:scale-95 transition-transform" style="box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255, 255, 255, 0.7);">
                                <span class="material-symbols-rounded text-[18px]" style="color: ${cfg.accentColor};">${s.restPaused ? 'play_arrow' : 'pause'}</span>
                                <span>${s.restPaused ? 'Devam Et' : 'Durdur'}</span>
                            </button>
                            <button type="button" onclick="window.addChallengeRestSeconds(15)" class="py-2.5 px-5 rounded-2xl bg-[#F0F2F8] text-xs font-bold text-[#64748B] active:scale-95 transition-transform" style="box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255, 255, 255, 0.7);">
                                +15 sn
                            </button>
                        </div>
                    </div>

                    <div class="flex flex-col gap-2 w-full">
                        <button type="button" onclick="window.skipChallengeRest()" class="w-full py-3.5 px-5 rounded-full font-bold text-sm text-[#1E293B] gradient-border shadow-md active:scale-[0.98] transition-transform flex items-center justify-center gap-2">
                            <span class="material-symbols-rounded text-[18px]" style="color: ${cfg.accentColor};">skip_next</span>
                            <span>Dinlenmeyi Geç — Set ${s.currentSetIdx + 1}'e Başla</span>
                        </button>
                        <button type="button" onclick="window.exitChallengeSession()" class="text-xs font-semibold text-[#64748B] py-1">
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
        <div class="challenge-active-overlay bg-[#F0F2F8] flex flex-col" style="${overlayStyle}">
            <div class="w-full flex-1 rounded-[28px] p-5 bg-[#F0F2F8] flex flex-col items-center justify-between text-center overflow-hidden" style="box-shadow: 6px 6px 12px #D1D9E6, -6px -6px 12px rgba(255, 255, 255, 0.7);">
                <div class="w-full flex flex-col items-center gap-2.5">
                    <span class="text-xs font-extrabold tracking-wide text-[#1E293B]">${cfg.title}</span>
                    <div class="w-full flex items-center gap-2">${stepDots}</div>
                    <div class="pt-1">
                        <span class="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Set ${s.currentSetIdx + 1} / 5 • Hedef ${targetReps} ${cfg.unit}</span>
                        <h2 class="text-base font-bold text-[#1E293B] mt-0.5">Kalan Tekrar Sayacı</h2>
                    </div>
                </div>

                <!-- Dokunulabilir Büyük Kalan Tekrar Sayacı -->
                <div class="flex flex-col items-center gap-4" style="margin-top: auto; margin-bottom: auto;">
                    <button type="button" onclick="window.decrementChallengeRep()" class="rounded-full bg-[#F0F2F8] flex flex-col items-center justify-center active:scale-95 transition-transform select-none" style="width: 164px; height: 164px; box-shadow: 8px 8px 16px #D1D9E6, -8px -8px 16px rgba(255, 255, 255, 0.8);">
                        <span class="text-5xl font-extrabold leading-none" style="color: ${cfg.accentColor};">${s.remainingReps}</span>
                        <span class="text-xs font-bold text-[#64748B] mt-2">kalan (${doneInSet}/${targetReps})</span>
                        <span class="text-[10px] font-semibold text-[#64748B] mt-0.5">Her tekrarda dokun</span>
                    </button>

                    <!-- -1 / +1 İnce Ayar -->
                    <div class="flex items-center justify-center gap-4">
                        <button type="button" onclick="window.adjustChallengeRep(1)" class="neo-button w-11 h-11 rounded-full flex items-center justify-center bg-[#F0F2F8] text-[#64748B]" aria-label="Kalan tekrarı artır">
                            <span class="material-symbols-rounded text-xl">add</span>
                        </button>
                        <button type="button" onclick="window.decrementChallengeRep()" class="neo-button w-11 h-11 rounded-full flex items-center justify-center bg-[#F0F2F8] text-[#22C55E]" aria-label="1 tekrar yapıldı">
                            <span class="material-symbols-rounded text-xl">remove</span>
                        </button>
                    </div>
                </div>

                <!-- Seti Tamamla + Seti Geç -->
                <div class="flex flex-col gap-2.5 w-full">
                    <button type="button" onclick="window.completeChallengeSet()" class="w-full py-3.5 px-6 rounded-full font-bold text-sm text-[#1E293B] gradient-border shadow-md active:scale-[0.98] transition-transform flex items-center justify-center gap-2">
                        <span class="material-symbols-rounded text-[#22C55E] text-[20px]">check_circle</span>
                        <span>Seti Tamamla</span>
                    </button>
                    <div class="flex items-center justify-between gap-2.5">
                        <button type="button" onclick="window.skipChallengeSet()" class="flex-1 py-2.5 px-4 rounded-2xl bg-[#F0F2F8] text-xs font-bold text-[#64748B] flex items-center justify-center gap-1 active:scale-95 transition-transform" style="box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255, 255, 255, 0.7);">
                            <span class="material-symbols-rounded text-[18px]">skip_next</span>
                            <span>Seti Geç</span>
                        </button>
                        <button type="button" onclick="window.exitChallengeSession()" class="py-2.5 px-5 rounded-2xl bg-[#F0F2F8] text-xs font-bold text-red-500 active:scale-95 transition-transform" style="box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px rgba(255, 255, 255, 0.7);">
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
function startRestTimerLoop() {
    stopRestTimer();
    restInterval = setInterval(() => {
        if (!session || session.phase !== 'rest' || session.restPaused) return;
        session.restSecondsLeft -= 1;
        if (session.restSecondsLeft <= 0) {
            stopRestTimer();
            playBeep();
            if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
            session.phase = 'reps';
            session.remainingReps = session.sets[session.currentSetIdx];
            renderChallengeView();
        } else {
            const disp = document.getElementById('challenge-rest-display');
            if (disp) {
                const m = Math.floor(session.restSecondsLeft / 60);
                const s = session.restSecondsLeft % 60;
                disp.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
            }
        }
    }, 1000);
}

async function finishWorkoutAndSave() {
    stopRestTimer();
    const cfg = CHALLENGE_CONFIGS[activeType];
    const prev = challengeDataMap[activeType] || { initialMax: 10, currentDay: 1, totalReps: 0, history: [] };
    const dayCompleted = Math.min(cfg.totalDays, Math.max(1, Number(prev.currentDay) || 1));
    const totalDone = session.completedReps.reduce((a, b) => a + b, 0);

    const entry = {
        day: dayCompleted,
        dateStr: formatLocalDateYMD(),
        sets: [...session.completedReps],
        totalReps: totalDone,
        skippedSets: session.skippedSets.filter(Boolean).length
    };

    const nextHistory = [...(Array.isArray(prev.history) ? prev.history : []), entry];
    const updated = {
        type: activeType,
        initialMax: prev.initialMax,
        currentDay: Math.min(cfg.totalDays, dayCompleted + 1),
        totalReps: (Number(prev.totalReps) || 0) + totalDone,
        history: nextHistory,
        updatedAt: serverTimestamp()
    };

    challengeDataMap[activeType] = updated;
    session.phase = 'done';
    renderChallengeView();

    if (currentUid) {
        try {
            await setDoc(doc(db, "users", currentUid, "challenges", activeType), updated, { merge: true });
        } catch (err) {
            console.error("Challenge save error:", err);
            alert("Antrenman kaydedilirken hata oluştu.");
        }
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
    session.restTotalSeconds = cfg.defaultRestSec;
    session.restSecondsLeft = cfg.defaultRestSec;
    session.restPaused = false;
    renderChallengeView();
    startRestTimerLoop();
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
    const cfg = CHALLENGE_CONFIGS[activeType];
    const sets = generateDaySets(activeType, data.initialMax, data.currentDay || 1);
    session = {
        sets,
        currentSetIdx: 0,
        remainingReps: sets[0],
        completedReps: [0, 0, 0, 0, 0],
        skippedSets: [false, false, false, false, false],
        phase: 'reps',
        restSecondsLeft: cfg.defaultRestSec,
        restTotalSeconds: cfg.defaultRestSec,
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
    session.restPaused = !session.restPaused;
    if (session.restPaused) {
        stopRestTimer();
    } else {
        startRestTimerLoop();
    }
    renderChallengeView();
};

window.addChallengeRestSeconds = function(sec) {
    if (!session || session.phase !== 'rest') return;
    session.restSecondsLeft += sec;
    session.restTotalSeconds += sec;
    renderChallengeView();
};

window.skipChallengeRest = function() {
    if (!session || session.phase !== 'rest') return;
    stopRestTimer();
    session.phase = 'reps';
    session.remainingReps = session.sets[session.currentSetIdx];
    renderChallengeView();
};

window.exitChallengeSession = function() {
    stopRestTimer();
    session = null;
    renderChallengeView();
};

window.resetChallengeHistory = async function() {
    if (!currentUid) return;
    const cfg = CHALLENGE_CONFIGS[activeType];
    if (!confirm(`"${cfg.title}" modülündeki tüm geçmiş ve ilerleme sıfırlansın mı? Yeniden başlangıç testi yapacaksınız.`)) {
        return;
    }
    stopRestTimer();
    session = null;
    try {
        await deleteDoc(doc(db, "users", currentUid, "challenges", activeType));
        challengeDataMap[activeType] = null;
        onboardingMaxInput = activeType === 'pullup' ? 5 : 15;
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
                el.textContent = `Gün ${day}/${cfg.totalDays} • ${reps} ${cfg.unit}`;
            } else {
                el.textContent = `5 setlik kişisel ${cfg.unit} programı`;
            }
        });
    } catch (err) {
        console.warn("Challenge subtitles refresh skipped:", err);
    }
}
