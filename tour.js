// Lazy-loaded Guided Tour UI & Firestore persistence layer
import { db } from "./firebase-config.js";
import { doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml } from "./utils.js";
import { grow, settle } from "./motion.js";
import { TOUR_STEPS, filterVisibleTourSteps, computeTooltipPosition, createTourState } from "./tourCore.js";

let _activeCleanup = null;

function isElementVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
}

// Seçicinin tuttuğu bütün görünür öğeleri saran kutu
function measureSelector(selector) {
    const rects = [...document.querySelectorAll(selector)].filter(isElementVisible).map(el => el.getBoundingClientRect());
    if (!rects.length) return { visible: false, rect: null };
    const top = Math.min(...rects.map(r => r.top)), left = Math.min(...rects.map(r => r.left));
    const bottom = Math.max(...rects.map(r => r.bottom)), right = Math.max(...rects.map(r => r.right));
    return { visible: true, rect: { top, left, bottom, right, width: right - left, height: bottom - top } };
}

// Görev satırı yeni hesapta biraz sonra gelir; en çok 1,2 sn beklenir
async function waitForQuests() {
    for (let i = 0; i < 12 && !measureSelector('#dashboard-quests').visible; i++) await new Promise(done => setTimeout(done, 100));
}

function readSafeAreaInsets() {
    try {
        const probe = document.createElement('div');
        probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);';
        document.body.appendChild(probe);
        const cs = getComputedStyle(probe);
        const insets = {
            top: parseFloat(cs.paddingTop) || 0,
            right: parseFloat(cs.paddingRight) || 0,
            bottom: parseFloat(cs.paddingBottom) || 0,
            left: parseFloat(cs.paddingLeft) || 0
        };
        probe.remove();
        return insets;
    } catch {
        return { top: 0, right: 0, bottom: 0, left: 0 };
    }
}

async function persistTourOutcome(uid, outcome) {
    if (!uid) return;
    const payload = {
        tourSeen: true,
        updatedAt: serverTimestamp()
    };
    if (outcome === 'completed') {
        payload.tourCompletedAt = serverTimestamp();
    } else {
        payload.tourSkippedAt = serverTimestamp();
    }
    try {
        await setDoc(doc(db, "users", uid, "settings", "onboarding"), payload, { merge: true });
    } catch (err) {
        console.warn("Tour outcome save skipped:", err);
    }
}

export function stopGuidedTour() {
    if (typeof _activeCleanup === 'function') {
        _activeCleanup();
        _activeCleanup = null;
    }
}

export async function startGuidedTour(uid) {
    stopGuidedTour();

    // Ensure Dashboard is active (without pushing history during tour steps)
    const dashView = document.getElementById('view-dashboard');
    if (dashView && dashView.classList.contains('hidden')) {
        if (typeof window.showView === 'function') {
            await window.showView('view-dashboard');
            await new Promise(r => setTimeout(r, 120));
        }
    }

    await waitForQuests();
    if (document.querySelector('#miz-tour-root:not(.is-leaving)') || dashView?.classList.contains('hidden')) return false;
    const scroller = document.getElementById('app-container');
    if (scroller) scroller.scrollTop = 0;

    const activeSteps = filterVisibleTourSteps(TOUR_STEPS, measureSelector);
    if (activeSteps.length === 0) return false;

    const state = createTourState(activeSteps);

    // Create full-screen blocking overlay (z-index 300: above navbar 70, AI 150, modals 170, loader 200)
    const root = document.createElement('div');
    root.id = 'miz-tour-root';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Uygulama Rehberi');

    const backdrop = document.createElement('div');
    backdrop.id = 'miz-tour-backdrop';

    const spotlight = document.createElement('div');
    spotlight.id = 'miz-tour-spotlight';

    const card = document.createElement('div');
    card.id = 'miz-tour-card';

    root.appendChild(backdrop);
    root.appendChild(spotlight);
    root.appendChild(card);
    let lastPart = 0;
    document.body.appendChild(root);

    // Block clicks/touch on background
    const blockEvent = (e) => {
        if (!card.contains(e.target)) {
            e.preventDefault();
            e.stopPropagation();
        }
    };
    root.addEventListener('click', blockEvent, true);
    root.addEventListener('touchstart', blockEvent, { passive: false, capture: true });

    let cleaned = false;
    const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        window.removeEventListener('resize', repositionCurrent);
        window.removeEventListener('orientationchange', handleOrientation);
        window.removeEventListener('popstate', handlePopState);
        if (window.visualViewport) {
            window.visualViewport.removeEventListener('resize', repositionCurrent);
        }
        root.classList.add('is-leaving');
        root.style.pointerEvents = 'none';
        setTimeout(() => root.remove(), 200);
        if (scroller) scroller.scrollTo({ top: 0, behavior: 'smooth' });
        _activeCleanup = null;
    };
    _activeCleanup = cleanup;

    const finishWith = (outcome) => {
        if (outcome === 'completed') state.finish();
        else state.skip();
        cleanup();
        persistTourOutcome(uid, outcome);
    };

    const handlePopState = () => {
        finishWith('skipped');
    };
    const handleOrientation = () => setTimeout(repositionCurrent, 150);

    window.addEventListener('resize', repositionCurrent, { passive: true });
    window.addEventListener('orientationchange', handleOrientation, { passive: true });
    window.addEventListener('popstate', handlePopState);
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', repositionCurrent, { passive: true });
    }

    function repositionCurrent() {
        const step = state.getCurrent();
        if (!step) return;

        const vv = window.visualViewport;
        const viewport = {
            width: vv ? vv.width : window.innerWidth,
            height: vv ? vv.height : window.innerHeight
        };
        const safeArea = readSafeAreaInsets();
        let targetRect = null;

        if (step.selector) {
            const r = measureSelector(step.selector).rect;
            if (r) {
                const pad = 6;
                targetRect = {
                    top: Math.max(0, r.top - pad),
                    left: Math.max(0, r.left - pad),
                    width: r.width + pad * 2,
                    height: r.height + pad * 2,
                    bottom: r.bottom + pad,
                    right: r.right + pad
                };
                backdrop.style.display = 'none';
                // İlk belirişte köşeden uçmasın: yerine geçişsiz konur
                const first = spotlight.style.display !== 'block';
                if (first) spotlight.style.transition = 'none';
                spotlight.style.display = 'block';
                spotlight.style.borderRadius = `${Math.min(30, targetRect.height / 2)}px`;
                spotlight.style.top = `${Math.round(targetRect.top)}px`;
                spotlight.style.left = `${Math.round(targetRect.left)}px`;
                spotlight.style.width = `${Math.round(targetRect.width)}px`;
                spotlight.style.height = `${Math.round(targetRect.height)}px`;
                if (first) { void spotlight.offsetWidth; spotlight.style.transition = ''; }
            } else {
                backdrop.style.display = 'block';
                spotlight.style.display = 'none';
            }
        } else {
            backdrop.style.display = 'block';
            spotlight.style.display = 'none';
        }

        const measuredH = card.offsetHeight || 180;
        const pos = computeTooltipPosition({
            targetRect,
            tooltipSize: { width: Math.min(320, viewport.width - 24), height: measuredH },
            viewport,
            safeArea,
            placement: step.placement || 'auto'
        });

        card.style.width = `${pos.width}px`;
        card.style.top = `${pos.top}px`;
        card.style.left = `${pos.left}px`;
    }

    function renderStep() {
        const step = state.getCurrent();
        if (!step) return;

        const part = (state.getIndex() + 1) / state.getTotal();
        card.innerHTML = `
            <span class="tour-bar"><i style="width:${part * 100}%"></i></span>
            <div class="tour-head">
                <span class="mzr-icon text-blue"><span class="material-symbols-rounded" aria-hidden="true">${escapeHtml(step.icon)}</span></span>
                <h2>${escapeHtml(step.title)}</h2>
                <span>${escapeHtml(state.getProgressText())}</span>
            </div>
            <p aria-live="polite">${escapeHtml(step.text)}</p>
            <div class="tour-acts">
                ${state.isLast() ? '<span class="mzr-link"></span>' : '<button type="button" id="miz-tour-skip" class="mzr-link">Atla</button>'}
                ${!state.isFirst() ? '<button type="button" id="miz-tour-prev" class="mzr-btn mzr-secondary">Geri</button>' : ''}
                <button type="button" id="miz-tour-next" class="mzr-btn mzr-primary">${state.isLast() ? 'Bitir' : 'İleri'}</button>
            </div>
        `;
        grow(card.querySelector('.tour-bar i'), { from: lastPart, to: part, axis: 'x' });
        lastPart = part;
        [card.querySelector('.tour-head'), card.querySelector('p')].forEach(settle);

        card.querySelector('#miz-tour-skip')?.addEventListener('click', () => finishWith('skipped'));
        card.querySelector('#miz-tour-prev')?.addEventListener('click', () => {
            state.prev();
            renderStep();
        });
        card.querySelector('#miz-tour-next')?.addEventListener('click', () => {
            if (state.isLast()) {
                finishWith('completed');
            } else {
                state.next();
                renderStep();
            }
        });

        // Scroll target into view if outside viewport (inside #app-container)
        if (step.selector) {
            const r = measureSelector(step.selector).rect;
            if (r) {
                const vpH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
                // Alt çubuktaki ve üstteki sabit düğmeler kaydırmayla oynamaz. Kaydırma anında, ışık yumuşak kayar
                const fixed = document.querySelector(step.selector).closest('#main-bottom-navbar, header');
                if (scroller && !fixed && (r.top < 70 || r.bottom > vpH - 90)) scroller.scrollTop += r.top - Math.max(80, (vpH - r.height) / 3);
            }
        }
        requestAnimationFrame(repositionCurrent);
    }

    renderStep();
    return true;
}
