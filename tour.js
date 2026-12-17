// Lazy-loaded Guided Tour UI & Firestore persistence layer
import { db } from "./firebase-config.js";
import { doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml } from "./utils.js";
import { TOUR_STEPS, filterVisibleTourSteps, computeTooltipPosition, createTourState } from "./tourCore.js";

let _activeCleanup = null;

function isElementVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
}

function measureSelector(selector) {
    const el = document.querySelector(selector);
    if (!el || !isElementVisible(el)) return { visible: false, rect: null };
    return { visible: true, rect: el.getBoundingClientRect() };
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

export async function startGuidedTour(uid, { manual = false } = {}) {
    stopGuidedTour();

    // Ensure Dashboard is active (without pushing history during tour steps)
    const dashView = document.getElementById('view-dashboard');
    if (dashView && dashView.classList.contains('hidden')) {
        if (typeof window.showView === 'function') {
            await window.showView('view-dashboard');
            await new Promise(r => setTimeout(r, 120));
        }
    }

    const activeSteps = filterVisibleTourSteps(TOUR_STEPS, measureSelector);
    if (activeSteps.length === 0) return false;

    const state = createTourState(activeSteps);
    const isDark = document.documentElement.classList.contains('dark-theme');

    // Create full-screen blocking overlay (z-index 300: above navbar 70, AI 150, modals 170, loader 200)
    const root = document.createElement('div');
    root.id = 'miz-tour-root';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Uygulama Rehberi');
    root.style.cssText = 'position:fixed;inset:0;z-index:300;pointer-events:auto;touch-action:none;';

    const backdrop = document.createElement('div');
    backdrop.id = 'miz-tour-backdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.58);transition:opacity 0.2s ease;';

    const spotlight = document.createElement('div');
    spotlight.id = 'miz-tour-spotlight';
    spotlight.style.cssText = 'position:fixed;pointer-events:none;border-radius:18px;box-shadow:0 0 0 9999px rgba(15,23,42,0.62), 0 0 0 2px rgba(59,130,246,0.9);transition:top 0.22s ease,left 0.22s ease,width 0.22s ease,height 0.22s ease;display:none;';

    const card = document.createElement('div');
    card.id = 'miz-tour-card';
    card.style.cssText = isDark
        ? 'position:fixed;z-index:302;border-radius:24px;padding:18px;background:#182032;color:#F1F5F9;box-shadow:0 16px 40px rgba(0,0,0,0.45);border:1px solid rgba(148,163,184,0.2);transition:top 0.22s ease,left 0.22s ease;'
        : 'position:fixed;z-index:302;border-radius:24px;padding:18px;background:#F0F2F8;color:#1E293B;box-shadow:0 16px 40px rgba(15,23,42,0.22), inset 1px 1px 0 rgba(255,255,255,0.8);transition:top 0.22s ease,left 0.22s ease;';

    root.appendChild(backdrop);
    root.appendChild(spotlight);
    root.appendChild(card);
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
        root.remove();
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
            const el = document.querySelector(step.selector);
            if (el && isElementVisible(el)) {
                const r = el.getBoundingClientRect();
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
                spotlight.style.display = 'block';
                spotlight.style.top = `${Math.round(targetRect.top)}px`;
                spotlight.style.left = `${Math.round(targetRect.left)}px`;
                spotlight.style.width = `${Math.round(targetRect.width)}px`;
                spotlight.style.height = `${Math.round(targetRect.height)}px`;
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

        const mutedColor = isDark ? '#94A3B8' : '#64748B';
        const btnBg = isDark ? '#243047' : '#F0F2F8';
        const btnShadow = isDark
            ? '3px 3px 6px rgba(0,0,0,0.45), -2px -2px 5px rgba(255,255,255,0.04)'
            : '3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF';

        card.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
                <span style="font-size:15px;font-weight:700;">${escapeHtml(step.title)}</span>
                <span style="font-size:11px;font-weight:700;color:#3B82F6;background:rgba(59,130,246,0.12);padding:3px 9px;border-radius:9999px;">${escapeHtml(state.getProgressText())}</span>
            </div>
            <p style="font-size:13px;line-height:1.45;color:${mutedColor};margin:0 0 14px 0;">${escapeHtml(step.text)}</p>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <button type="button" id="miz-tour-skip" style="min-height:44px;padding:0 14px;border-radius:9999px;font-size:12px;font-weight:700;color:${mutedColor};background:${btnBg};box-shadow:${btnShadow};">Atla</button>
                <div style="display:flex;align-items:center;gap:8px;">
                    ${!state.isFirst() ? `<button type="button" id="miz-tour-prev" style="min-height:44px;padding:0 16px;border-radius:9999px;font-size:12px;font-weight:700;color:${isDark ? '#E2E8F0' : '#1E293B'};background:${btnBg};box-shadow:${btnShadow};">Geri</button>` : ''}
                    <button type="button" id="miz-tour-next" style="min-height:44px;padding:0 18px;border-radius:9999px;font-size:12px;font-weight:700;color:#FFFFFF;background:linear-gradient(135deg,#3B82F6,#A855F7);box-shadow:0 4px 12px rgba(59,130,246,0.35);">${state.isLast() ? 'Bitir' : 'İleri'}</button>
                </div>
            </div>
        `;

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
            const el = document.querySelector(step.selector);
            if (el) {
                const r = el.getBoundingClientRect();
                const vpH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
                if (r.top < 60 || r.bottom > vpH - 90) {
                    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
                    setTimeout(repositionCurrent, 260);
                }
            }
        }
        requestAnimationFrame(repositionCurrent);
    }

    renderStep();
    return true;
}
