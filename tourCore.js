// Pure, DOM-free & Firebase-free core for Guided Tour (Spotlight / Coach Marks)

export const TOUR_STEPS = [
    {
        id: 'welcome',
        selector: null,
        title: 'Hoş geldin!',
        text: "1 dakikada MIZIRAP'ta neyin nerede olduğunu gösterelim. İstediğin zaman Atla diyebilirsin.",
        placement: 'center',
        requireView: 'view-dashboard'
    },
    {
        id: 'dashboard-widgets',
        selector: '#dashboard-widgets-grid',
        title: 'Günlük Özet Kartların',
        text: 'Su, kalori, kitap, film ve ilaç özetlerini tek bakışta gör. Kartlara basılı tutup sürükleyerek yerini değiştirebilirsin.',
        placement: 'auto',
        requireView: 'view-dashboard'
    },
    {
        id: 'nav-workout',
        selector: '#main-bottom-navbar [data-target="view-workout"]',
        title: 'Antrenman',
        text: 'Programlarını (split) oluştur, aktif antrenman başlat ve hareket bazlı ilerlemeni takip et.',
        placement: 'top',
        requireView: 'view-dashboard'
    },
    {
        id: 'widget-calories',
        selector: '#dashboard-widgets-grid [data-widget-id="calories"]',
        title: 'Kalori Takibi',
        text: 'Öğünlerini besin kütüphanesinden ekle veya yemeğinin fotoğrafını çekerek AI ile kalori tahmini al.',
        placement: 'auto',
        requireView: 'view-dashboard'
    },
    {
        id: 'widget-water',
        selector: '#dashboard-widgets-grid [data-widget-id="water"]',
        title: 'Su Takibi',
        text: 'Tek dokunuşla içtiğin suyu ekle ve günlük hedefine ne kadar kaldığını halkadan izle.',
        placement: 'auto',
        requireView: 'view-dashboard'
    },
    {
        id: 'nav-finance',
        selector: '#main-bottom-navbar [data-target="view-finance"]',
        title: 'Finans',
        text: 'Gelir-giderlerini, aylık sabit giderlerini ve aylık analiz özetlerini buradan yönet.',
        placement: 'top',
        requireView: 'view-dashboard'
    },
    {
        id: 'nav-shopping',
        selector: '#main-bottom-navbar [data-target="view-shopping"]',
        title: 'Alışveriş Listesi',
        text: 'Alınacak ürünleri hızlıca ekle, aldıkça tek dokunuşla tamamlandı olarak işaretle.',
        placement: 'top',
        requireView: 'view-dashboard'
    },
    {
        id: 'ai-fab',
        selector: '#ai-chat-fab',
        title: 'AI Asistan',
        text: "Doğal dille kayıt yapabilirsin (örn. 'öğlen 2 yumurta yedim'). Kullanmak için önce Profil'den Gemini anahtarı eklemelisin.",
        placement: 'top',
        requireView: 'view-dashboard'
    },
    {
        id: 'header-tools',
        selector: '#view-dashboard header [data-target="view-tools"]',
        title: 'Araçlar & Geçmiş',
        text: 'Üst çubuktan sağlık hesaplayıcılarına (VKİ, kalori, yağ oranı) ve yanındaki simgeden tüm geçmiş kayıtlarına ulaş.',
        placement: 'bottom',
        requireView: 'view-dashboard'
    },
    {
        id: 'header-profile',
        selector: '#view-dashboard header [data-target="view-profile"]',
        title: 'Profil & Ayarlar',
        text: "Vücut bilgilerini, Gemini API anahtarını, veri yedeklemeyi ve bu turu / Başlangıç rehberini buradan yönetebilirsin.",
        placement: 'bottom',
        requireView: 'view-dashboard'
    },
    {
        id: 'onboarding-slot',
        selector: '#dashboard-onboarding-slot',
        title: 'Başlangıç Listesi',
        text: 'Hazırsın! İlk adımlarını bu Başlangıç listesinden sırayla tamamlayabilirsin.',
        placement: 'bottom',
        requireView: 'view-dashboard'
    }
];

export function shouldAutoStartTour({ onboardingDoc = null, isExistingUser = false, loadFailed = false } = {}) {
    if (loadFailed) return false;
    if (isExistingUser) return false;
    if (onboardingDoc && onboardingDoc.tourSeen === true) return false;
    return true;
}

export function filterVisibleTourSteps(steps, measureFn) {
    if (!Array.isArray(steps)) return [];
    const active = [];
    for (const step of steps) {
        if (!step || typeof step !== 'object') continue;
        if (!step.selector) {
            active.push(step);
            continue;
        }
        try {
            const info = typeof measureFn === 'function' ? measureFn(step.selector) : null;
            if (info && info.visible && info.rect && info.rect.width > 0 && info.rect.height > 0) {
                active.push(step);
            }
        } catch {
            // Skip broken selector safely
        }
    }
    return active;
}

export function computeTooltipPosition({
    targetRect = null,
    tooltipSize = { width: 310, height: 180 },
    viewport = { width: 390, height: 844 },
    safeArea = { top: 0, right: 0, bottom: 0, left: 0 },
    placement = 'auto',
    margin = 12,
    gap = 14
} = {}) {
    const vpW = Math.max(240, Number(viewport?.width) || 390);
    const vpH = Math.max(320, Number(viewport?.height) || 844);
    const sTop = Math.max(0, Number(safeArea?.top) || 0);
    const sRight = Math.max(0, Number(safeArea?.right) || 0);
    const sBottom = Math.max(0, Number(safeArea?.bottom) || 0);
    const sLeft = Math.max(0, Number(safeArea?.left) || 0);

    const maxW = Math.max(200, vpW - sLeft - sRight - margin * 2);
    const tipW = Math.min(Math.max(200, Number(tooltipSize?.width) || 310), maxW);
    const tipH = Math.min(Math.max(100, Number(tooltipSize?.height) || 180), vpH - sTop - sBottom - margin * 2);

    const minLeft = sLeft + margin;
    const maxLeft = Math.max(minLeft, vpW - sRight - tipW - margin);
    const minTop = sTop + margin;
    const maxTop = Math.max(minTop, vpH - sBottom - tipH - margin);

    if (!targetRect || placement === 'center') {
        return {
            top: Math.round(Math.min(maxTop, Math.max(minTop, (vpH - tipH) / 2))),
            left: Math.round(Math.min(maxLeft, Math.max(minLeft, (vpW - tipW) / 2))),
            width: Math.round(tipW),
            resolvedPlacement: 'center'
        };
    }

    const tTop = Number(targetRect.top) || 0;
    const tBottom = Number(targetRect.bottom) || (tTop + (Number(targetRect.height) || 0));
    const tLeft = Number(targetRect.left) || 0;
    const tWidth = Number(targetRect.width) || 0;

    const spaceAbove = tTop - minTop;
    const spaceBelow = (vpH - sBottom - margin) - tBottom;

    let resolved = placement;
    if (placement === 'auto') {
        if (spaceBelow >= tipH + gap) resolved = 'bottom';
        else if (spaceAbove >= tipH + gap) resolved = 'top';
        else resolved = spaceBelow >= spaceAbove ? 'bottom' : 'top';
    } else if (placement === 'top' && spaceAbove < tipH + gap && spaceBelow > spaceAbove) {
        resolved = 'bottom';
    } else if (placement === 'bottom' && spaceBelow < tipH + gap && spaceAbove > spaceBelow) {
        resolved = 'top';
    }

    const rawTop = resolved === 'top'
        ? (tTop - tipH - gap)
        : (tBottom + gap);

    const targetCenterX = tLeft + tWidth / 2;
    const rawLeft = targetCenterX - tipW / 2;

    return {
        top: Math.round(Math.min(maxTop, Math.max(minTop, rawTop))),
        left: Math.round(Math.min(maxLeft, Math.max(minLeft, rawLeft))),
        width: Math.round(tipW),
        resolvedPlacement: resolved
    };
}

export function createTourState(activeSteps) {
    const steps = Array.isArray(activeSteps) ? [...activeSteps] : [];
    let index = 0;
    let status = steps.length > 0 ? 'active' : 'empty'; // 'active' | 'completed' | 'skipped' | 'empty'

    return {
        getStatus: () => status,
        getIndex: () => index,
        getTotal: () => steps.length,
        getCurrent: () => (status === 'active' ? steps[index] || null : null),
        isFirst: () => index <= 0,
        isLast: () => index >= steps.length - 1,
        getProgressText: () => (steps.length > 0 ? `${index + 1}/${steps.length}` : '0/0'),
        next: () => {
            if (status !== 'active') return status;
            if (index < steps.length - 1) {
                index += 1;
                return status;
            }
            status = 'completed';
            return status;
        },
        prev: () => {
            if (status !== 'active') return status;
            if (index > 0) index -= 1;
            return status;
        },
        skip: () => {
            if (status === 'active') status = 'skipped';
            return status;
        },
        finish: () => {
            if (status === 'active') status = 'completed';
            return status;
        }
    };
}
