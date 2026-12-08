import { db } from "./firebase-config.js";
import { collection, doc, getDoc, getDocs, query, orderBy, where, limit } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, formatCurrency } from "./utils.js";
import { fetchSharedProfile } from "./sharedState.js";

// ==========================================
// YEREL TARİH YARDIMCILARI (ASLA UTC/toISOString KULLANMA)
// ==========================================
export function toLocalDateStr(date = new Date()) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

export function getOffsetLocalDateStr(daysOffset, baseDate = new Date()) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + daysOffset);
    return toLocalDateStr(d);
}

function formatTimeHHMM(date = new Date()) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function formatLiters(ml) {
    if (ml == null || isNaN(ml)) return '—';
    return `${(Number(ml) / 1000).toFixed(1)} L`;
}

function formatBalanceSafe(val) {
    if (val == null || isNaN(val)) return '';
    try {
        return formatCurrency(val);
    } catch {
        return `${Number(val).toLocaleString('tr-TR')} ₺`;
    }
}

// ==========================================
// SAF BRİFİNG MOTORU (DOM'SUZ, FİREBASE'SİZ — NODE'DA TEST EDİLEBİLİR)
// ==========================================
/**
 * Başarı Yüzdesi Formülü:
 * - Yalnızca hedef + veri bulunan bileşenler hesaba katılır; en az 2 bileşen yoksa score = null döner.
 * 1) Kalori uyumu (caloriesGoal > 0 ve caloriesConsumed > 0):
 *      ratio = caloriesConsumed / caloriesGoal
 *      |ratio - 1| <= 0.10 => 1.0 (tam puan)
 *      aksi halde => max(0, 1 - (|ratio - 1| - 0.10) / 0.50) (uzaklaştıkça doğrusal düşüş)
 * 2) Su oranı (waterGoal > 0 ve waterAmount > 0):
 *      min(1, waterAmount / waterGoal)
 * 3) Planlı antrenman (plannedYesterday === true):
 *      yapıldıysa 1, yapılmadıysa 0 (dinlenme günüyse hesaba katılmaz)
 * Sonuç: Math.round((bileşenToplamı / bileşenSayısı) * 100)
 */
export function buildBrief(input = {}) {
    const now = input.now instanceof Date ? input.now : (input.now ? new Date(input.now) : new Date());
    const hour = now.getHours();
    const dayOfWeek = now.getDay(); // 0=Paz, 1=Pzt, ..., 6=Cmt
    const dayOfMonth = now.getDate();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const isMonday = dayOfWeek === 1;
    const isFirstOfMonth = dayOfMonth === 1;

    const badge = hour < 12 ? 'SABAH BRİFİNGİ' : 'GÜNÜN BRİFİNGİ';
    const timeText = formatTimeHHMM(now);

    const rawName = (input.userName || '').trim();
    const firstName = rawName ? rawName.split(/\s+/)[0] : '';
    let baseGreeting = 'İyi akşamlar';
    if (hour >= 5 && hour < 12) baseGreeting = 'Günaydın';
    else if (hour >= 12 && hour < 18) baseGreeting = 'İyi günler';
    const greeting = firstName ? `${baseGreeting}, ${firstName}` : baseGreeting;

    const goals = input.goals || {};
    const calGoal = Number(goals.caloriesGoal) > 0 ? Number(goals.caloriesGoal) : null;
    const waterGoal = Number(goals.waterGoal) > 0 ? Number(goals.waterGoal) : null;

    const daysSinceLastActive = Number(input.daysSinceLastActive || 0);
    const isLongAbsence = daysSinceLastActive >= 3;
    const isEstimated = Boolean(input.yesterdayEstimated);

    // Dün veya 3+ gün yoksa son kayıtlı gün özeti
    const refSummary = isLongAbsence && input.lastRecordedDay ? input.lastRecordedDay : (input.yesterday || null);
    const calConsumed = refSummary && refSummary.caloriesConsumed != null && Number(refSummary.caloriesConsumed) > 0
        ? Number(refSummary.caloriesConsumed) : null;
    const waterAmt = refSummary && refSummary.waterAmount != null && Number(refSummary.waterAmount) > 0
        ? Number(refSummary.waterAmount) : null;
    const refWorkout = refSummary && refSummary.workout ? refSummary.workout : null;
    const plannedYesterday = Boolean(refSummary && refSummary.plannedWorkout);
    const yesterdayHasAnyData = Boolean(calConsumed !== null || waterAmt !== null || refWorkout);

    const hasSplit = Boolean(input.hasSplit);
    const todayWorkout = input.todayWorkout || null; // { name, isRestDay }
    const workoutStreak = Number(input.workoutStreak || 0);
    const isNewUser = Boolean(input.isNewUser) || (!yesterdayHasAnyData && !isLongAbsence && !hasSplit && !calGoal && !waterGoal && !(input.todayLive && (input.todayLive.waterAmount > 0 || input.todayLive.caloriesConsumed > 0)));

    // --- 1. Dünün Karnesi Kartları ---
    let caloriesCard = { valueText: 'Kayıt yok', subText: calGoal ? `Hedef ${calGoal} kcal` : 'Hedef tanımsız', status: 'muted' };
    if (calConsumed !== null) {
        caloriesCard.valueText = `${Math.round(calConsumed)} kcal`;
        if (!calGoal) {
            caloriesCard.subText = 'Hedef tanımsız';
            caloriesCard.status = 'muted';
        } else {
            const ratio = calConsumed / calGoal;
            if (ratio >= 0.90 && ratio <= 1.10) {
                caloriesCard.subText = 'Hedefle dengeli';
                caloriesCard.status = 'good';
            } else if (ratio > 1.10) {
                caloriesCard.subText = 'Hedefin üzerinde';
                caloriesCard.status = 'warn';
            } else if (ratio < 0.70) {
                caloriesCard.subText = 'Hedefin altında';
                caloriesCard.status = 'low';
            } else {
                caloriesCard.subText = 'Hedefe yakın';
                caloriesCard.status = 'warn';
            }
        }
    }

    let waterCard = { valueText: 'Kayıt yok', subText: waterGoal ? `Hedef ${formatLiters(waterGoal)}` : 'Hedef tanımsız', status: 'muted' };
    if (waterAmt !== null) {
        waterCard.valueText = formatLiters(waterAmt);
        if (!waterGoal) {
            waterCard.subText = 'Hedef tanımsız';
            waterCard.status = 'muted';
        } else {
            const wRatio = waterAmt / waterGoal;
            if (wRatio >= 0.90) {
                waterCard.subText = 'Harika hidrasyon';
                waterCard.status = 'good';
            } else if (wRatio >= 0.50) {
                waterCard.subText = 'Hedefe yakındı';
                waterCard.status = 'warn';
            } else {
                waterCard.subText = 'Suya öncelik ver';
                waterCard.status = 'low';
            }
        }
    }

    let workoutCard = { valueText: 'Dinlenme', subText: 'Planlı seans yoktu', status: 'muted' };
    if (refWorkout && refWorkout.done) {
        workoutCard.valueText = refWorkout.name || 'Tamamlandı';
        workoutCard.subText = refWorkout.durationMin ? `${Math.round(refWorkout.durationMin)} dk • Yapıldı` : 'Tamamlandı';
        workoutCard.status = 'good';
    } else if (plannedYesterday) {
        workoutCard.valueText = 'Yapılmadı';
        workoutCard.subText = 'Sorun değil, bugün devam';
        workoutCard.status = 'warn';
    } else if (!hasSplit) {
        workoutCard.valueText = 'Program yok';
        workoutCard.subText = 'Plan oluşturabilirsin';
        workoutCard.status = 'muted';
    }

    // --- 2. Başarı Yüzdesi (en az 2 geçerli bileşen) ---
    const scoreParts = [];
    if (calGoal && calConsumed !== null) {
        const ratio = calConsumed / calGoal;
        const diff = Math.abs(ratio - 1);
        const calScore = diff <= 0.10 ? 1 : Math.max(0, 1 - (diff - 0.10) / 0.50);
        scoreParts.push(calScore);
    }
    if (waterGoal && waterAmt !== null) {
        scoreParts.push(Math.min(1, waterAmt / waterGoal));
    }
    if (plannedYesterday) {
        scoreParts.push(refWorkout && refWorkout.done ? 1 : 0);
    }
    const score = (!isNewUser && scoreParts.length >= 2)
        ? Math.round((scoreParts.reduce((a, b) => a + b, 0) / scoreParts.length) * 100)
        : null;

    // --- 3. Başlık (headline) ve Karne Başlığı ---
    let reportTitle = 'Dünün Karnesi';
    if (isLongAbsence && input.lastRecordedDay) {
        reportTitle = input.lastRecordedDay.dateLabel ? `Son Kayıt (${input.lastRecordedDay.dateLabel})` : 'Son Kayıtlı Gün';
    } else if (isEstimated) {
        reportTitle = 'Dünün Karnesi (Tahmini)';
    }

    let headline = '';
    if (isNewUser) {
        headline = 'Hoş geldin! İlk öğününü veya bir bardak suyunu ekleyerek takibe başlayabilirsin.';
    } else if (isLongAbsence) {
        headline = `Tekrar hoş geldin! ${daysSinceLastActive} gün aradan sonra sakin bir ritimle devam edelim.`;
    } else if (workoutStreak >= 3) {
        headline = `${workoutStreak} günlük antrenman serisi yakaladın, ritmin çok iyi.`;
    } else if (!yesterdayHasAnyData) {
        headline = isWeekend
            ? 'Hafta sonuna rahat bir başlangıç; dün kayıt yoktu, bugün dilediğin gibi başlayabilirsin.'
            : 'Dün kayıt alınmamış; bugün temiz bir sayfayla başlayabilirsin.';
    } else if (score !== null && score >= 85) {
        headline = isWeekend
            ? 'Dün dengeli geçti, hafta sonu temposunu keyifle koruyabilirsin.'
            : 'Dün hedeflerinle oldukça dengeli bir gün geçirdin.';
    } else if (waterAmt !== null && waterGoal && (waterAmt / waterGoal) < 0.50) {
        headline = 'Dün su tüketimi düşük kalmış, güne bir bardak suyla başlamak iyi gelebilir.';
    } else if (calConsumed !== null && calGoal && (calConsumed / calGoal) > 1.10) {
        headline = 'Dün kalori hedefin biraz üzerinde kapandı; bugün dengeli öğünlerle devam edebilirsin.';
    } else if (calConsumed !== null && calGoal && (calConsumed / calGoal) < 0.70) {
        headline = 'Dün kalori alımı hedefin altında kalmış; bugün düzenli öğünlere yer açabilirsin.';
    } else if (isWeekend) {
        headline = 'Hafta sonu temposu: kendini yormadan temel alışkanlıklarını koru.';
    } else {
        headline = 'Günün özeti hazır; küçük ve istikrarlı adımlarla ilerleyelim.';
    }

    // --- 4. Bugünün Odağı ---
    let focus = { title: 'Günlük Ritim', note: 'Su ve öğün kayıtlarını gün içine yayarak takibini kolaylaştırabilirsin.' };
    let quickActionWorkoutLabel = 'Antrenmana Başla';

    if (isNewUser) {
        focus = {
            title: 'İlk Kaydını Oluştur',
            note: 'Aşağıdaki +250ml Su düğmesiyle hemen ilk kaydını ekleyebilir veya öğün girebilirsin.'
        };
        quickActionWorkoutLabel = 'Program Oluştur';
    } else if (!hasSplit) {
        focus = {
            title: 'Antrenman Programı Oluştur',
            note: 'Henüz aktif bir split programın yok; Antrenman sekmesinden veya AI asistandan program kurabilirsin.'
        };
        quickActionWorkoutLabel = 'Program Oluştur';
    } else if (todayWorkout && todayWorkout.isRestDay) {
        focus = {
            title: 'Dinlenme Günü',
            note: isWeekend
                ? 'Bugün planlı seans yok; hafif yürüyüş, esneme ve su takibiyle hafta sonunun tadını çıkar.'
                : 'Bugün planlı antrenman yok; toparlanma, esneme ve su tüketimine odaklanabilirsin.'
        };
        quickActionWorkoutLabel = 'Antrenmanlara Git';
    } else if (todayWorkout && todayWorkout.name) {
        focus = {
            title: `Sıradaki Seans: ${todayWorkout.name}`,
            note: workoutStreak >= 3
                ? `${workoutStreak} günlük serini sürdürmek için hazırsın.`
                : (isWeekend ? 'Hafta sonu seansını kendi temponda tamamlayabilirsin.' : 'Hazır olduğunda tek dokunuşla seansı başlatabilirsin.')
        };
        quickActionWorkoutLabel = 'Antrenmana Başla';
    }

    // Pazartesi geçen hafta özeti
    if (isMonday && input.lastWeekSummary) {
        const lw = input.lastWeekSummary;
        const parts = [];
        if (lw.avgCalories > 0) parts.push(`ort. ${Math.round(lw.avgCalories)} kcal`);
        if (lw.avgWaterMl > 0) parts.push(`${formatLiters(lw.avgWaterMl)} su`);
        if (lw.workoutCount != null) parts.push(`${lw.workoutCount} seans`);
        if (parts.length > 0) {
            focus.note = `Geçen hafta: ${parts.join(' • ')}. ${focus.note}`;
        }
    }

    // --- 5. Ek Çipler (EN FAZLA 2 ÇİP) ---
    const chips = [];
    const pushChip = (chip) => {
        if (chips.length < 2 && chip && chip.text) chips.push(chip);
    };

    if (!calGoal && !waterGoal && !isNewUser) {
        pushChip({ icon: 'flag', text: 'Günlük hedeflerini belirle', action: 'view-profile' });
    }
    if (isFirstOfMonth && input.lastMonthBalance != null && !isNaN(input.lastMonthBalance)) {
        pushChip({ icon: 'account_balance_wallet', text: `Geçen ay bakiye: ${formatBalanceSafe(input.lastMonthBalance)}`, action: 'view-finance' });
    }
    if (input.activeBook && input.activeBook.total > 0 && input.activeBook.read < input.activeBook.total) {
        const pct = Math.round((input.activeBook.read / input.activeBook.total) * 100);
        const titlePart = input.activeBook.title ? `${input.activeBook.title} ` : 'Kitap ';
        pushChip({ icon: 'auto_stories', text: `${titlePart}%${pct} (${input.activeBook.read}/${input.activeBook.total})`, action: 'view-books' });
    } else if (input.activeMovie && input.activeMovie.title && input.activeMovie.title !== 'YOK') {
        const m = input.activeMovie;
        const epText = (m.type === 'series' && m.season && m.episode) ? ` S${m.season}B${m.episode}` : '';
        pushChip({ icon: 'movie', text: `${m.title}${epText}`, action: 'view-movies' });
    }
    if (Number(input.pendingShoppingCount) > 0) {
        pushChip({ icon: 'shopping_cart', text: `Alışverişte ${Number(input.pendingShoppingCount)} ürün bekliyor`, action: 'view-shopping' });
    }

    // --- 6. Alt Satır (Bugünün seansı • Canlı su durumu) ---
    const liveWater = input.todayLive && input.todayLive.waterAmount != null ? Number(input.todayLive.waterAmount) : 0;
    const liveWaterGoal = (input.todayLive && Number(input.todayLive.waterGoal) > 0) ? Number(input.todayLive.waterGoal) : waterGoal;
    const waterFooter = liveWaterGoal
        ? `Su: ${formatLiters(liveWater)} / ${formatLiters(liveWaterGoal)}`
        : `Su: ${formatLiters(liveWater)}`;
    const sessionFooter = todayWorkout && todayWorkout.name
        ? todayWorkout.name
        : (todayWorkout && todayWorkout.isRestDay ? 'Dinlenme Günü' : (hasSplit ? 'Antrenman' : 'Program yok'));
    const footer = `${sessionFooter} • ${waterFooter}`;

    return {
        badge,
        timeText,
        greeting,
        headline,
        score,
        showReportCard: !isNewUser,
        reportTitle,
        isEstimated,
        yesterday: {
            calories: caloriesCard,
            water: waterCard,
            workout: workoutCard
        },
        focus,
        chips,
        footer,
        quickActionWorkoutLabel
    };
}

// ==========================================
// YEREL GELİŞTİRME DEMO SENARYOLARI (?briefDemo=1..25)
// Yalnızca localhost / 127.0.0.1 üzerinde etkindir.
// ==========================================
export const DEMO_SCENARIOS = {
    1: { name: 'Yeni kullanıcı / hiç veri', input: { now: new Date(2026, 11, 8, 8, 30), userName: 'Bora', isNewUser: true, goals: {}, yesterday: null, hasSplit: false, todayLive: { waterAmount: 0 } } },
    2: { name: 'Dün hiç kayıt yok', input: { now: new Date(2026, 11, 8, 8, 30), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: null, hasSplit: true, todayWorkout: { name: 'Üst Vücut' }, todayLive: { waterAmount: 0, waterGoal: 2500 } } },
    3: { name: 'Dün kısmi kayıt (yalnız su)', input: { now: new Date(2026, 11, 8, 8, 30), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { waterAmount: 2000, caloriesConsumed: null }, hasSplit: true, todayWorkout: { name: 'Bacak' }, todayLive: { waterAmount: 250, waterGoal: 2500 } } },
    4: { name: 'Hedefler tanımsız', input: { now: new Date(2026, 11, 8, 9, 0), userName: 'Bora', goals: {}, yesterday: { caloriesConsumed: 1850, waterAmount: 1500 }, hasSplit: true, todayWorkout: { name: 'Push' }, todayLive: { waterAmount: 500 } } },
    5: { name: '3+ gün uygulama açılmadı', input: { now: new Date(2026, 11, 8, 9, 15), userName: 'Bora', daysSinceLastActive: 5, goals: { caloriesGoal: 2200, waterGoal: 2500 }, lastRecordedDay: { dateLabel: '3 Ara', caloriesConsumed: 2100, waterAmount: 2200 }, hasSplit: true, todayWorkout: { name: 'Pull' }, todayLive: { waterAmount: 0, waterGoal: 2500 } } },
    6: { name: 'Dünün özeti yok ama log var (tahmini)', input: { now: new Date(2026, 11, 8, 8, 45), userName: 'Bora', yesterdayEstimated: true, goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2050, waterAmount: 2300 }, hasSplit: true, todayWorkout: { name: 'Legs' }, todayLive: { waterAmount: 250, waterGoal: 2500 } } },
    7: { name: 'Kalori ±%10 dengeli', input: { now: new Date(2026, 11, 8, 8, 0), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2180, waterAmount: 2400 }, hasSplit: true, todayWorkout: { name: 'Push' }, todayLive: { waterAmount: 500, waterGoal: 2500 } } },
    8: { name: 'Kalori >%110', input: { now: new Date(2026, 11, 8, 8, 0), userName: 'Bora', goals: { caloriesGoal: 2000, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2550, waterAmount: 2200 }, hasSplit: true, todayWorkout: { name: 'Pull' }, todayLive: { waterAmount: 250, waterGoal: 2500 } } },
    9: { name: 'Kalori <%70', input: { now: new Date(2026, 11, 8, 8, 0), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 1200, waterAmount: 2300 }, hasSplit: true, todayWorkout: { name: 'Legs' }, todayLive: { waterAmount: 250, waterGoal: 2500 } } },
    10: { name: 'Kalori hedefi tanımsız', input: { now: new Date(2026, 11, 8, 8, 0), userName: 'Bora', goals: { waterGoal: 2500 }, yesterday: { caloriesConsumed: 1900, waterAmount: 2400 }, hasSplit: true, todayWorkout: { name: 'Upper' }, todayLive: { waterAmount: 500, waterGoal: 2500 } } },
    11: { name: 'Su >=%90', input: { now: new Date(2026, 11, 8, 8, 0), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2150, waterAmount: 2400 }, hasSplit: true, todayWorkout: { name: 'Push' }, todayLive: { waterAmount: 500, waterGoal: 2500 } } },
    12: { name: 'Su %50-90', input: { now: new Date(2026, 11, 8, 8, 0), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2150, waterAmount: 1750 }, hasSplit: true, todayWorkout: { name: 'Push' }, todayLive: { waterAmount: 250, waterGoal: 2500 } } },
    13: { name: 'Su <%50', input: { now: new Date(2026, 11, 8, 8, 0), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2150, waterAmount: 900 }, hasSplit: true, todayWorkout: { name: 'Push' }, todayLive: { waterAmount: 0, waterGoal: 2500 } } },
    14: { name: 'Dün antrenman yapıldı (ad+süre)', input: { now: new Date(2026, 11, 8, 8, 0), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2200, waterAmount: 2500, plannedWorkout: true, workout: { done: true, name: 'Göğüs & Triceps', durationMin: 52 } }, hasSplit: true, todayWorkout: { name: 'Sırt & Biceps' }, todayLive: { waterAmount: 500, waterGoal: 2500 } } },
    15: { name: 'Dün planlıydı ama yapılmadı', input: { now: new Date(2026, 11, 8, 8, 0), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2100, waterAmount: 2200, plannedWorkout: true, workout: null }, hasSplit: true, todayWorkout: { name: 'Göğüs & Triceps' }, todayLive: { waterAmount: 250, waterGoal: 2500 } } },
    16: { name: 'Bugün dinlenme günü', input: { now: new Date(2026, 11, 8, 8, 0), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2150, waterAmount: 2500, plannedWorkout: true, workout: { done: true, name: 'Bacak', durationMin: 48 } }, hasSplit: true, todayWorkout: { isRestDay: true }, todayLive: { waterAmount: 500, waterGoal: 2500 } } },
    17: { name: 'Bugün planlı seans var', input: { now: new Date(2026, 11, 8, 8, 0), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2100, waterAmount: 2300 }, hasSplit: true, todayWorkout: { name: 'Omuz & Kol' }, todayLive: { waterAmount: 500, waterGoal: 2500 } } },
    18: { name: 'Hiç program yok', input: { now: new Date(2026, 11, 8, 8, 0), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2100, waterAmount: 2300 }, hasSplit: false, todayLive: { waterAmount: 500, waterGoal: 2500 } } },
    19: { name: '3+ günlük antrenman serisi', input: { now: new Date(2026, 11, 8, 8, 0), userName: 'Bora', workoutStreak: 4, goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2200, waterAmount: 2500, plannedWorkout: true, workout: { done: true, name: 'Pull', durationMin: 55 } }, hasSplit: true, todayWorkout: { name: 'Legs' }, todayLive: { waterAmount: 500, waterGoal: 2500 } } },
    20: { name: 'Pazartesi + geçen hafta özeti', input: { now: new Date(2026, 11, 7, 8, 30), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2150, waterAmount: 2400 }, hasSplit: true, todayWorkout: { name: 'Push' }, lastWeekSummary: { avgCalories: 2140, avgWaterMl: 2350, workoutCount: 4 }, todayLive: { waterAmount: 250, waterGoal: 2500 } } },
    21: { name: 'Ayın ilk günü + geçen ay finans', input: { now: new Date(2026, 11, 1, 9, 0), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2100, waterAmount: 2400 }, hasSplit: true, todayWorkout: { name: 'Full Body' }, lastMonthBalance: 14250, todayLive: { waterAmount: 500, waterGoal: 2500 } } },
    22: { name: 'Hafta sonu + 12:00 sonrası başlık', input: { now: new Date(2026, 11, 6, 13, 30), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2100, waterAmount: 2300 }, hasSplit: true, todayWorkout: { isRestDay: true }, todayLive: { waterAmount: 750, waterGoal: 2500 } } },
    23: { name: 'Devam eden kitap/dizi çipi', input: { now: new Date(2026, 11, 8, 8, 30), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2150, waterAmount: 2400 }, hasSplit: true, todayWorkout: { name: 'Push' }, activeBook: { title: 'Atomik Alışkanlıklar', read: 140, total: 280 }, todayLive: { waterAmount: 250, waterGoal: 2500 } } },
    24: { name: 'Alışveriş listesi bekleyen çipi', input: { now: new Date(2026, 11, 8, 8, 30), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2150, waterAmount: 2400 }, hasSplit: true, todayWorkout: { name: 'Push' }, pendingShoppingCount: 5, todayLive: { waterAmount: 250, waterGoal: 2500 } } },
    25: { name: 'Hepsi boş -> çipsiz (akşam saati)', input: { now: new Date(2026, 11, 8, 19, 15), userName: 'Bora', goals: { caloriesGoal: 2200, waterGoal: 2500 }, yesterday: { caloriesConsumed: 2180, waterAmount: 2450 }, hasSplit: true, todayWorkout: { name: 'Pull' }, pendingShoppingCount: 0, activeBook: null, activeMovie: null, todayLive: { waterAmount: 2000, waterGoal: 2500 } } }
};

// ==========================================
// DURUM & FİRESTORE VERİ TOPLAMA (EN AZ OKUMA)
// ==========================================
let _uid = null;
let _lastBriefInput = null;
let _lastBrief = null;
let _activeSplitObj = null;
let _nextDayObj = null;
let _lastEvaluatedDate = null;
let _listenersBound = false;

function getStateKey(uid, dateStr = toLocalDateStr()) {
    return `brief-${uid}-${dateStr}`;
}

function getBriefState(uid, dateStr = toLocalDateStr()) {
    try {
        return localStorage.getItem(getStateKey(uid, dateStr)) || null;
    } catch {
        return null;
    }
}

function setBriefState(uid, state, dateStr = toLocalDateStr()) {
    try {
        localStorage.setItem(getStateKey(uid, dateStr), state);
    } catch {}
}

function isLocalhost() {
    if (typeof location === 'undefined') return false;
    return location.hostname === 'localhost' || location.hostname === '127.0.0.1';
}

function getDemoScenarioParam() {
    if (!isLocalhost()) return null;
    try {
        const p = new URLSearchParams(location.search).get('briefDemo');
        const num = parseInt(p, 10);
        if (num >= 1 && num <= 25 && DEMO_SCENARIOS[num]) return num;
    } catch {}
    return null;
}

function withTimeout(promise, ms = 3000) {
    return Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))
    ]);
}

function calcWorkoutStreak(logs, todayStr) {
    if (!logs || logs.length === 0) return 0;
    const dates = new Set(logs.map(l => l.dateStr).filter(Boolean));
    let streak = 0;
    const base = new Date();
    // Dünden (veya bugün yapıldıysa bugünden) geriye say
    let offset = dates.has(todayStr) ? 0 : -1;
    while (streak < 14) {
        const ds = getOffsetLocalDateStr(offset, base);
        if (dates.has(ds)) {
            streak++;
            offset--;
        } else {
            break;
        }
    }
    return streak;
}

async function fetchMorningBriefData(uid, liveDashData) {
    const now = new Date();
    const todayStr = toLocalDateStr(now);
    const yesterdayStr = getOffsetLocalDateStr(-1, now);
    const isMonday = now.getDay() === 1;
    const isFirstOfMonth = now.getDate() === 1;

    // 1) Dünün özet belgesi (1 okuma)
    const yesterdaySummaryP = withTimeout(
        getDoc(doc(db, 'users', uid, 'summary', `daily-${yesterdayStr}`))
    ).then(s => (s.exists() ? s.data() : null)).catch(() => null);

    // 2) Profil (bellek önbellekli sharedState — 0 veya 1 okuma)
    const profileP = withTimeout(fetchSharedProfile(uid)).catch(() => ({}));

    // 3) Son 10 antrenman seansı (limit 10)
    const workoutLogsP = withTimeout(
        getDocs(query(collection(db, 'users', uid, 'workout_logs'), orderBy('dateStr', 'desc'), limit(10)))
    ).then(s => s.docs.map(d => ({ id: d.id, ...d.data() }))).catch(() => []);

    // 4) Aktif splitler (küçük koleksiyon)
    const splitsP = withTimeout(
        getDocs(query(collection(db, 'users', uid, 'splits'), limit(10)))
    ).then(s => s.docs.map(d => ({ id: d.id, ...d.data() }))).catch(() => []);

    // 5) Alışveriş listesi bekleyenler (limit 20)
    const shoppingP = withTimeout(
        getDocs(query(collection(db, 'users', uid, 'shoppingList'), where('done', '==', false), limit(20)))
    ).then(s => s.size).catch(() => 0);

    const [yesterdaySummary, profile, workoutLogs, splits, pendingShoppingCount] = await Promise.all([
        yesterdaySummaryP, profileP, workoutLogsP, splitsP, shoppingP
    ]);

    // Dünün özeti yoksa yalnızca dün için log'lardan tahmini hesapla
    let yesterdayData = yesterdaySummary ? { ...yesterdaySummary } : null;
    let yesterdayEstimated = false;
    if (!yesterdayData) {
        const yStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0);
        const yEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
        const [yCalLogs, yWaterLogs] = await Promise.all([
            withTimeout(getDocs(query(collection(db, 'users', uid, 'calorieLogs'), orderBy('createdAt', 'desc'), limit(30))))
                .then(s => s.docs.map(d => d.data())).catch(() => []),
            withTimeout(getDocs(query(collection(db, 'users', uid, 'waterLogs'), orderBy('createdAt', 'desc'), limit(30))))
                .then(s => s.docs.map(d => d.data())).catch(() => [])
        ]);
        let yCals = 0;
        yCalLogs.forEach(item => {
            const dt = item.createdAt && item.createdAt.toDate ? item.createdAt.toDate() : null;
            if (dt && dt >= yStart && dt < yEnd) yCals += Number(item.kcal || 0);
        });
        let yWater = 0;
        yWaterLogs.forEach(item => {
            const dt = item.createdAt && item.createdAt.toDate ? item.createdAt.toDate() : null;
            if (dt && dt >= yStart && dt < yEnd) yWater += Number(item.amount || 0);
        });
        if (yCals > 0 || yWater > 0) {
            yesterdayData = { caloriesConsumed: yCals || null, waterAmount: yWater || null };
            yesterdayEstimated = true;
        }
    }

    // Aktif split ve sıradaki gün
    const savedSplitId = (() => { try { return localStorage.getItem(`miz_activeSplit_${uid}`); } catch { return null; } })();
    const activeSplit = (savedSplitId && splits.find(s => s.id === savedSplitId)) || splits[0] || null;
    _activeSplitObj = activeSplit;

    let todayWorkout = null;
    _nextDayObj = null;
    if (activeSplit && Array.isArray(activeSplit.days) && activeSplit.days.length > 0) {
        const lastLogForSplit = workoutLogs.find(l => l.splitId === activeSplit.id);
        let nextIdx = 0;
        if (lastLogForSplit) {
            const prevIdx = activeSplit.days.findIndex(d => d.id === lastLogForSplit.dayId);
            if (prevIdx >= 0) nextIdx = (prevIdx + 1) % activeSplit.days.length;
        }
        const candidate = activeSplit.days[nextIdx];
        if (candidate && Array.isArray(candidate.exercises) && candidate.exercises.length > 0) {
            _nextDayObj = candidate;
            todayWorkout = { name: candidate.name || activeSplit.name, isRestDay: false };
        } else {
            todayWorkout = { isRestDay: true };
        }
    }

    // Dünkü antrenman kaydı
    const yWorkoutLog = workoutLogs.find(l => l.dateStr === yesterdayStr);
    if (yWorkoutLog) {
        const dayObj = activeSplit && Array.isArray(activeSplit.days)
            ? activeSplit.days.find(d => d.id === yWorkoutLog.dayId) : null;
        if (!yesterdayData) yesterdayData = {};
        yesterdayData.plannedWorkout = true;
        yesterdayData.workout = {
            done: true,
            name: yWorkoutLog.dayName || (dayObj && dayObj.name) || (activeSplit && activeSplit.name) || 'Antrenman',
            durationMin: yWorkoutLog.durationSeconds ? Math.round(yWorkoutLog.durationSeconds / 60) : null
        };
    }

    // Son aktif günden bu yana geçen gün (localStorage son ziyaret tarihi ile)
    let daysSinceLastActive = 0;
    let lastRecordedDay = null;
    try {
        const lastVisitKey = `brief-last-visit-${uid}`;
        const prevVisit = localStorage.getItem(lastVisitKey);
        if (prevVisit && prevVisit !== todayStr) {
            const pParts = prevVisit.split('-').map(Number);
            if (pParts.length === 3) {
                const prevDate = new Date(pParts[0], pParts[1] - 1, pParts[2]);
                const curDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                daysSinceLastActive = Math.round((curDate - prevDate) / 86400000);
                if (daysSinceLastActive >= 3) {
                    const lastSnap = await withTimeout(getDoc(doc(db, 'users', uid, 'summary', `daily-${prevVisit}`))).catch(() => null);
                    if (lastSnap && lastSnap.exists()) {
                        lastRecordedDay = { ...lastSnap.data(), dateLabel: prevVisit };
                    }
                }
            }
        }
        localStorage.setItem(lastVisitKey, todayStr);
    } catch {}

    // Pazartesi geçen hafta özeti (son 7 günün workout_logs sayısı; ek koleksiyon taraması yapmadan)
    let lastWeekSummary = null;
    if (isMonday && workoutLogs.length > 0) {
        const weekAgoStr = getOffsetLocalDateStr(-7, now);
        const weekWorkouts = workoutLogs.filter(l => l.dateStr && l.dateStr >= weekAgoStr && l.dateStr < todayStr).length;
        if (weekWorkouts > 0) {
            lastWeekSummary = { workoutCount: weekWorkouts };
        }
    }

    // Ayın 1'inde geçen ay finans bakiyesi (dünün özetinde varsa kullan — ekstra okuma yok)
    let lastMonthBalance = null;
    if (isFirstOfMonth && yesterdaySummary && yesterdaySummary.monthlyBalance != null) {
        lastMonthBalance = Number(yesterdaySummary.monthlyBalance);
    }

    const dash = liveDashData || {};
    const goals = {
        caloriesGoal: Number(dash.caloriesGoal) > 0 ? Number(dash.caloriesGoal) : (Number(profile && profile.caloriesGoal) > 0 ? Number(profile.caloriesGoal) : null),
        waterGoal: Number(dash.waterGoal) > 0 ? Number(dash.waterGoal) : (Number(profile && profile.waterGoal) > 0 ? Number(profile.waterGoal) : null)
    };

    const activeBook = (dash.activeBookTotal > 0)
        ? { read: Number(dash.activeBookRead || 0), total: Number(dash.activeBookTotal || 0) }
        : null;
    const activeMovie = (dash.activeMovieTitle && dash.activeMovieTitle !== 'YOK')
        ? { title: dash.activeMovieTitle, type: dash.activeMovieType, season: dash.activeMovieSeason, episode: dash.activeMovieEpisode }
        : null;

    const userName = (profile && (profile.name || profile.displayName))
        || (document.getElementById('dashboard-user-name') ? document.getElementById('dashboard-user-name').textContent : '');

    return {
        now,
        userName: userName === 'Kullanıcı' ? '' : userName,
        goals,
        yesterday: yesterdayData,
        yesterdayEstimated,
        daysSinceLastActive,
        lastRecordedDay,
        hasSplit: Boolean(activeSplit),
        todayWorkout,
        workoutStreak: calcWorkoutStreak(workoutLogs, todayStr),
        lastWeekSummary,
        lastMonthBalance,
        activeBook,
        activeMovie,
        pendingShoppingCount,
        todayLive: {
            waterAmount: Number(dash.waterAmount || 0),
            waterGoal: goals.waterGoal,
            caloriesConsumed: Number(dash.caloriesConsumed || 0)
        }
    };
}

// ==========================================
// UI RENDER (NEUMORPHISM MODAL + KOMPAKT KART)
// ==========================================
function statusBadgeColor(status) {
    if (status === 'good') return '#22C55E';
    if (status === 'warn') return '#F59E0B';
    if (status === 'low') return '#3B82F6';
    return '#64748B';
}

function renderSkeletonModal() {
    const body = document.getElementById('morning-brief-body');
    if (!body) return;
    body.innerHTML = `
        <div class="w-full flex flex-col gap-4 animate-pulse">
            <div class="h-5 w-36 rounded-full bg-[#E2E8F0]"></div>
            <div class="h-7 w-52 rounded-xl bg-[#E2E8F0]"></div>
            <div class="h-4 w-full rounded-lg bg-[#E2E8F0]"></div>
            <div class="grid grid-cols-3 gap-3 mt-1">
                <div class="h-20 rounded-2xl bg-[#E2E8F0]"></div>
                <div class="h-20 rounded-2xl bg-[#E2E8F0]"></div>
                <div class="h-20 rounded-2xl bg-[#E2E8F0]"></div>
            </div>
            <div class="h-20 w-full rounded-2xl bg-[#E2E8F0]"></div>
        </div>
    `;
}

function renderBriefModalContent(brief) {
    const body = document.getElementById('morning-brief-body');
    if (!body || !brief) return;

    const scoreChipHtml = brief.score !== null
        ? `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold" style="background-color:#22C55E1A; color:#16A34A;">%${brief.score}</span>`
        : '';

    const reportHtml = brief.showReportCard ? `
        <div class="w-full rounded-[20px] p-4" style="background-color:#F0F2F8; box-shadow: inset 4px 4px 8px #D1D9E6, inset -4px -4px 8px #FFFFFF;">
            <div class="flex items-center justify-between mb-3">
                <span class="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">${escapeHtml(brief.reportTitle)}</span>
                ${scoreChipHtml}
            </div>
            <div class="grid grid-cols-3 gap-2.5">
                <div class="rounded-2xl p-2.5 flex flex-col gap-0.5" style="background-color:#F0F2F8; box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px #FFFFFF;">
                    <span class="material-symbols-rounded text-[18px]" style="color:${statusBadgeColor(brief.yesterday.calories.status)};">local_dining</span>
                    <span class="text-[12px] font-bold text-[#1E293B] truncate">${escapeHtml(brief.yesterday.calories.valueText)}</span>
                    <span class="text-[10px] font-medium text-[#64748B] leading-tight">${escapeHtml(brief.yesterday.calories.subText)}</span>
                </div>
                <div class="rounded-2xl p-2.5 flex flex-col gap-0.5" style="background-color:#F0F2F8; box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px #FFFFFF;">
                    <span class="material-symbols-rounded text-[18px]" style="color:${statusBadgeColor(brief.yesterday.water.status)};">water_drop</span>
                    <span class="text-[12px] font-bold text-[#1E293B] truncate">${escapeHtml(brief.yesterday.water.valueText)}</span>
                    <span class="text-[10px] font-medium text-[#64748B] leading-tight">${escapeHtml(brief.yesterday.water.subText)}</span>
                </div>
                <div class="rounded-2xl p-2.5 flex flex-col gap-0.5" style="background-color:#F0F2F8; box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px #FFFFFF;">
                    <span class="material-symbols-rounded text-[18px]" style="color:${statusBadgeColor(brief.yesterday.workout.status)};">fitness_center</span>
                    <span class="text-[12px] font-bold text-[#1E293B] truncate">${escapeHtml(brief.yesterday.workout.valueText)}</span>
                    <span class="text-[10px] font-medium text-[#64748B] leading-tight">${escapeHtml(brief.yesterday.workout.subText)}</span>
                </div>
            </div>
        </div>
    ` : '';

    const chipsHtml = brief.chips && brief.chips.length > 0 ? `
        <div class="flex flex-wrap gap-2 w-full">
            ${brief.chips.map(ch => `
                <button type="button" data-brief-nav="${escapeHtml(ch.action || '')}" class="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold text-[#1E293B] active:scale-95 transition-transform" style="background-color:#F0F2F8; box-shadow: 3px 3px 6px #D1D9E6, -3px -3px 6px #FFFFFF;">
                    <span class="material-symbols-rounded text-[15px] text-[#3B82F6]">${escapeHtml(ch.icon)}</span>
                    <span>${escapeHtml(ch.text)}</span>
                </button>
            `).join('')}
        </div>
    ` : '';

    body.innerHTML = `
        <div class="w-full flex flex-col gap-4">
            <div class="flex items-center justify-between w-full">
                <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full" style="background-color:#3B82F61A;">
                    <span class="text-[10px] font-bold uppercase tracking-wider text-[#3B82F6]">${escapeHtml(brief.badge)}</span>
                    <span class="text-[10px] font-semibold text-[#64748B]">• ${escapeHtml(brief.timeText)}</span>
                </div>
                <button type="button" id="morning-brief-close-btn" aria-label="Kapat" class="w-8 h-8 rounded-full flex items-center justify-center text-[#64748B] active:scale-95 transition-transform" style="background-color:#F0F2F8; box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px #FFFFFF;">
                    <span class="material-symbols-rounded text-[18px]">close</span>
                </button>
            </div>

            <div class="flex flex-col gap-1">
                <h2 class="text-[22px] font-extrabold text-[#1E293B] leading-tight">${escapeHtml(brief.greeting)}</h2>
                <p class="text-[13px] font-medium text-[#475569] leading-relaxed">${escapeHtml(brief.headline)}</p>
            </div>

            ${reportHtml}

            <div class="w-full rounded-[20px] p-4 flex flex-col gap-1" style="background-color:#F0F2F8; box-shadow: 5px 5px 10px #D1D9E6, -5px -5px 10px #FFFFFF;">
                <span class="text-[10px] font-bold uppercase tracking-wider text-[#A855F7]">BUGÜNÜN ODAĞI</span>
                <h3 class="text-[15px] font-bold text-[#1E293B]">${escapeHtml(brief.focus.title)}</h3>
                <p class="text-[12px] font-medium text-[#64748B] leading-relaxed">${escapeHtml(brief.focus.note)}</p>
            </div>

            ${chipsHtml}

            <div class="grid grid-cols-2 gap-3 w-full">
                <button type="button" id="morning-brief-action-workout" class="py-3 px-3 rounded-2xl flex items-center justify-center gap-1.5 text-[12px] font-bold text-[#1E293B] active:scale-95 transition-transform" style="background-color:#F0F2F8; box-shadow: 5px 5px 10px #D1D9E6, -5px -5px 10px #FFFFFF;">
                    <span class="material-symbols-rounded text-[18px] text-[#A855F7]">fitness_center</span>
                    <span class="truncate">${escapeHtml(brief.quickActionWorkoutLabel)}</span>
                </button>
                <button type="button" id="morning-brief-action-water" class="py-3 px-3 rounded-2xl flex items-center justify-center gap-1.5 text-[12px] font-bold text-[#1E293B] active:scale-95 transition-transform" style="background-color:#F0F2F8; box-shadow: 5px 5px 10px #D1D9E6, -5px -5px 10px #FFFFFF;">
                    <span class="material-symbols-rounded text-[18px] text-[#3B82F6]">water_drop</span>
                    <span>+250ml Su</span>
                </button>
            </div>

            <div class="flex items-center justify-between pt-2 border-t border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                <span id="morning-brief-footer-text" class="truncate">${escapeHtml(brief.footer)}</span>
                <button type="button" id="morning-brief-compact-btn" class="shrink-0 ml-2 text-[#3B82F6] font-bold">Kompakt Görünüm</button>
            </div>
        </div>
    `;

    bindModalActionButtons();
}

function renderCompactCard(brief) {
    const slot = document.getElementById('morning-brief-compact-slot');
    if (!slot || !brief) return;

    const scoreHtml = brief.score !== null
        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold" style="background-color:#22C55E1A; color:#16A34A;">%${brief.score}</span>`
        : '';

    slot.innerHTML = `
        <div class="w-full rounded-[22px] p-4 flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-transform" id="morning-brief-compact-card" style="background-color:#F0F2F8; box-shadow: 6px 6px 12px rgba(0, 0, 0, 0.08), -6px -6px 12px rgba(255, 255, 255, 0.8);">
            <div class="flex flex-col gap-0.5 min-w-0">
                <div class="flex items-center gap-2">
                    <span class="text-[10px] font-bold uppercase tracking-wider text-[#3B82F6]">${escapeHtml(brief.badge)}</span>
                    ${scoreHtml}
                </div>
                <span class="text-[14px] font-bold text-[#1E293B] truncate">${escapeHtml(brief.focus.title)}</span>
                <span id="morning-brief-compact-footer" class="text-[11px] font-medium text-[#64748B] truncate">${escapeHtml(brief.footer)}</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" id="morning-brief-compact-water" aria-label="+250ml Su" class="w-9 h-9 rounded-full flex items-center justify-center text-[#3B82F6] active:scale-95 transition-transform" style="background-color:#F0F2F8; box-shadow: 4px 4px 8px #D1D9E6, -4px -4px 8px #FFFFFF;">
                    <span class="material-symbols-rounded text-[18px]">water_drop</span>
                </button>
                <span class="material-symbols-rounded text-[20px] text-[#64748B]">expand_more</span>
            </div>
        </div>
    `;
    slot.classList.remove('hidden');

    const card = document.getElementById('morning-brief-compact-card');
    const waterBtn = document.getElementById('morning-brief-compact-water');
    if (waterBtn) {
        waterBtn.onclick = (e) => {
            e.stopPropagation();
            triggerQuickWaterAdd();
        };
    }
    if (card) {
        card.onclick = () => openBriefModal();
    }
}

function openBriefModal() {
    const modal = document.getElementById('morning-brief-modal');
    const backdrop = document.getElementById('morning-brief-backdrop');
    const content = document.getElementById('morning-brief-content');
    const slot = document.getElementById('morning-brief-compact-slot');
    if (!modal || !content) return;

    if (slot) slot.classList.add('hidden');
    if (_uid && !getDemoScenarioParam()) setBriefState(_uid, 'tam');

    modal.classList.remove('hidden');
    void modal.offsetWidth;
    if (backdrop) {
        backdrop.classList.remove('opacity-0');
        backdrop.classList.add('opacity-100');
    }
    content.classList.remove('translate-y-full');
    content.classList.add('translate-y-0');
}

function closeBriefModalToCompact() {
    const modal = document.getElementById('morning-brief-modal');
    const backdrop = document.getElementById('morning-brief-backdrop');
    const content = document.getElementById('morning-brief-content');
    if (!modal || !content) return;

    if (backdrop) {
        backdrop.classList.remove('opacity-100');
        backdrop.classList.add('opacity-0');
    }
    content.classList.remove('translate-y-0');
    content.classList.add('translate-y-full');
    setTimeout(() => {
        modal.classList.add('hidden');
    }, 300);

    if (_uid && !getDemoScenarioParam()) setBriefState(_uid, 'kompakt');
    if (_lastBrief) renderCompactCard(_lastBrief);
}

function triggerQuickWaterAdd() {
    // Mevcut water.js ekleme yolunu tetikle (yeni Firestore yazma kodu yazma)
    const btn250 = document.getElementById('btn-water-250');
    if (btn250) {
        btn250.click();
        // Optimistik footer güncellemesi (Firestore onSnapshot gelene kadar anlık geri bildirim)
        if (_lastBriefInput && _lastBriefInput.todayLive) {
            _lastBriefInput.todayLive.waterAmount = Number(_lastBriefInput.todayLive.waterAmount || 0) + 250;
            _lastBrief = buildBrief(_lastBriefInput);
            const f1 = document.getElementById('morning-brief-footer-text');
            const f2 = document.getElementById('morning-brief-compact-footer');
            if (f1) f1.textContent = _lastBrief.footer;
            if (f2) f2.textContent = _lastBrief.footer;
        }
    }
}

async function triggerQuickWorkoutStart() {
    closeBriefModalToCompact();
    if (_uid && _activeSplitObj && _nextDayObj && Array.isArray(_nextDayObj.exercises) && _nextDayObj.exercises.length > 0) {
        try {
            const { openActiveSession } = await import('./activeSession.js');
            if (typeof openActiveSession === 'function') {
                openActiveSession(_uid, _activeSplitObj.id, _nextDayObj.id, _nextDayObj);
                return;
            }
        } catch (err) {
            console.warn('openActiveSession yüklenemedi, Antrenman sekmesine yönlendiriliyor:', err);
        }
    }
    if (typeof window.showView === 'function') {
        window.showView('view-workout');
    }
}

function bindModalActionButtons() {
    const closeBtn = document.getElementById('morning-brief-close-btn');
    const compactBtn = document.getElementById('morning-brief-compact-btn');
    const workoutBtn = document.getElementById('morning-brief-action-workout');
    const waterBtn = document.getElementById('morning-brief-action-water');

    if (closeBtn) closeBtn.onclick = closeBriefModalToCompact;
    if (compactBtn) compactBtn.onclick = closeBriefModalToCompact;
    if (workoutBtn) workoutBtn.onclick = triggerQuickWorkoutStart;
    if (waterBtn) waterBtn.onclick = triggerQuickWaterAdd;

    document.querySelectorAll('#morning-brief-body [data-brief-nav]').forEach(btn => {
        btn.onclick = () => {
            const target = btn.getAttribute('data-brief-nav');
            if (!target) return;
            closeBriefModalToCompact();
            if (target === 'ai-chat' && typeof window.toggleAiChatPanel === 'function') {
                window.toggleAiChatPanel();
            } else if (typeof window.showView === 'function') {
                window.showView(target);
            }
        };
    });
}

// ==========================================
// BAŞLATMA VE YAŞAM DÖNGÜSÜ
// ==========================================
export async function initMorningBrief(uid, liveDashData) {
    if (!uid) return;
    _uid = uid;

    const backdrop = document.getElementById('morning-brief-backdrop');
    const handle = document.getElementById('morning-brief-handle');
    if (backdrop) backdrop.onclick = closeBriefModalToCompact;
    if (handle) handle.onclick = closeBriefModalToCompact;

    if (!_listenersBound) {
        _listenersBound = true;
        document.addEventListener('dashboardDataUpdated', (e) => {
            if (!e.detail || !_lastBriefInput) return;
            _lastBriefInput.todayLive = {
                ...(_lastBriefInput.todayLive || {}),
                waterAmount: Number(e.detail.waterAmount || 0),
                waterGoal: Number(e.detail.waterGoal || _lastBriefInput.goals?.waterGoal || 0) || null,
                caloriesConsumed: Number(e.detail.caloriesConsumed || 0)
            };
            _lastBrief = buildBrief(_lastBriefInput);
            const f1 = document.getElementById('morning-brief-footer-text');
            const f2 = document.getElementById('morning-brief-compact-footer');
            if (f1) f1.textContent = _lastBrief.footer;
            if (f2) f2.textContent = _lastBrief.footer;
        });

        const recheckDay = () => {
            if (!_uid) return;
            const dashView = document.getElementById('view-dashboard');
            if (!dashView || dashView.classList.contains('hidden')) return;
            const todayStr = toLocalDateStr();
            if (_lastEvaluatedDate && _lastEvaluatedDate !== todayStr) {
                evaluateAndShowBrief(_uid, null);
            }
        };
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') recheckDay();
        });
        document.addEventListener('viewChanged', (e) => {
            if (e.detail && e.detail.viewId === 'view-dashboard') recheckDay();
        });
    }

    await evaluateAndShowBrief(uid, liveDashData);
}

async function evaluateAndShowBrief(uid, liveDashData) {
    const now = new Date();
    const todayStr = toLocalDateStr(now);
    _lastEvaluatedDate = todayStr;

    // Yerel geliştirme demo kancası (?briefDemo=1..25)
    const demoId = getDemoScenarioParam();
    if (demoId) {
        _lastBriefInput = JSON.parse(JSON.stringify(DEMO_SCENARIOS[demoId].input));
        _lastBriefInput.now = new Date(DEMO_SCENARIOS[demoId].input.now);
        _lastBrief = buildBrief(_lastBriefInput);
        renderBriefModalContent(_lastBrief);
        openBriefModal();
        return;
    }

    // Yerel 05:00'dan önce otomatik tam modal açma
    const savedState = getBriefState(uid, todayStr);
    if (savedState === 'kapalı') return;

    const shouldAutoOpenModal = (!savedState && now.getHours() >= 5) || savedState === 'tam';
    if (shouldAutoOpenModal) {
        renderSkeletonModal();
        openBriefModal();
    }

    try {
        _lastBriefInput = await fetchMorningBriefData(uid, liveDashData);
        _lastBrief = buildBrief(_lastBriefInput);
        renderBriefModalContent(_lastBrief);
        if (!shouldAutoOpenModal) {
            renderCompactCard(_lastBrief);
        }
    } catch (err) {
        console.warn('Sabah brifingi hazırlanamadı:', err);
        closeBriefModalToCompact();
    }
}

export function clearMorningBrief() {
    _uid = null;
    _lastBriefInput = null;
    _lastBrief = null;
    _activeSplitObj = null;
    _nextDayObj = null;
    const slot = document.getElementById('morning-brief-compact-slot');
    if (slot) {
        slot.innerHTML = '';
        slot.classList.add('hidden');
    }
    const modal = document.getElementById('morning-brief-modal');
    if (modal) modal.classList.add('hidden');
}
