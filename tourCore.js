// Pure, DOM-free & Firebase-free core for Guided Tour (Spotlight / Coach Marks)

// selector birden çok öğeyi tutarsa hepsi birlikte aydınlatılır. Ekranda olmayan adım atlanır.
export const TOUR_STEPS = [
    { id: 'welcome', icon: 'waving_hand', selector: null, placement: 'center',
        title: 'Hoş geldin!', text: "MIZIRAP'ta neyin nerede olduğunu kısaca gösterelim. İstediğin an Atla'ya dokunabilirsin." },
    { id: 'quests', icon: 'flag', selector: '#dashboard-quests', placement: 'auto',
        title: 'Günlük Görevler', text: 'Her gün en çok 5 küçük görev seçilir. Kaydını girince görev kendiliğinden tamamlanır, altın kazanırsın ve serin uzar.' },
    { id: 'workout', icon: 'fitness_center', selector: '#view-dashboard .dash-lead', placement: 'auto',
        title: 'Spor', text: 'Programını kur, antrenmanı başlat. Hareket ilerlemen, esneme ve fizyoterapi, vücut ve uyku kayıtların da burada.' },
    { id: 'rings', icon: 'water_drop', selector: '#dashboard-widgets-grid :is([data-widget-id="water"], [data-widget-id="calories"])', placement: 'auto',
        title: 'Su ve Kalori', text: 'Halka doldukça hedefine yaklaşırsın, ilaç kutusu da böyle çalışır. Öğünü listeden, barkoddan ya da fotoğraftan ekle. Kutuları basılı tutup sürükleyerek taşı.' },
    { id: 'games', icon: 'sports_esports', selector: '#dashboard-widgets-grid [data-widget-id="games"]', placement: 'auto',
        title: 'Oyunlar', text: 'Satranç, sudoku, batak ve daha fazlası. Kazandığın altınla oyunlarda ipucu alırsın.' },
    { id: 'library', icon: 'menu_book', selector: '#dashboard-widgets-grid [data-widget-id="library"]', placement: 'auto',
        title: 'Kitap ve Dizi', text: 'PDF ya da EPUB kitabını yükle, burada oku ve altını çiz. Dizi ve filmlerde kaldığın yeri de tutar.' },
    { id: 'learn', icon: 'school', selector: '#dashboard-widgets-grid [data-widget-id="learn"]', placement: 'auto',
        title: 'Öğrenme', text: "A1'den C2'ye İngilizce, hızlı okuma programı, ödevlerin ve odak sayacın bir arada." },
    { id: 'nav-finance', icon: 'account_balance_wallet', selector: '#main-bottom-navbar [data-target="view-finance"]', placement: 'top',
        title: 'Finans', text: 'Gelir ve giderini yaz. Bütçe ve birikim hedefi koy, taksitlerini ve gelecek ayların giderini gör.' },
    { id: 'nav-shopping', icon: 'shopping_cart', selector: '#main-bottom-navbar [data-target="view-shopping"]', placement: 'top',
        title: 'Alışveriş', text: 'Listeni tut, market fiyatlarını karşılaştır, kampanyalara bak. Listendeki ürün ucuzlarsa haber verir.' },
    { id: 'tini', icon: 'smart_toy', selector: '#view-dashboard .hero-bar', placement: 'auto',
        title: 'Tını, asistanın', text: "Yazarak ya da sesle kayıt ekle: \"Öğlen 2 yumurta yedim\". Önce Profil'den Gemini anahtarını eklemen gerekir." },
    { id: 'header', icon: 'search', selector: '#view-dashboard header .page-btn:not(#dashboard-photo)', placement: 'bottom',
        title: 'Arama ve kısayollar', text: 'Büyüteç bütün kayıtlarında arar. Saat geçmişini ve aylık karneni, zil hatırlatıcılarını, anahtar hesaplayıcıları açar.' },
    { id: 'header-profile', icon: 'tune', selector: '#dashboard-photo', placement: 'bottom',
        title: 'Profil ve Ayarlar', text: 'Tema, koyu mod, hedefler, yedekleme ve asistan anahtarı burada. Bu tanıtımı da istediğinde yeniden açabilirsin.' },
    { id: 'onboarding-slot', icon: 'checklist', selector: '#dashboard-onboarding-slot', placement: 'bottom',
        title: 'Hazırsın!', text: 'İlk adımlarını bu Başlangıç listesinden sırayla tamamla.' }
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
