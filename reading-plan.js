// Hızlı okuma programının hesapları (DOM'suz): sıradaki egzersiz, tempo, hız ve özet.
//
// Kayıt biçimi: sessions = { 'w01-1': { dateStr, wpm, correct, total, guess, felt } }
//   w01 hafta, 1-4 egzersiz sırası. Program bitince yapılan kitap okumaları 'k-<zaman>' anahtarını alır.

export const WEEKS = 12;
export const KINDS = [
    { id: 'olcum', name: 'Ölçümlü okuma', minutes: 4, icon: 'timer' },
    { id: 'tekrar', name: 'Tempolu tekrar', minutes: 5, icon: 'repeat' },
    { id: 'goz', name: 'Göz gezdirme', minutes: 3, icon: 'visibility' },
    { id: 'kitap', name: 'Kendi kitabın', minutes: 12, icon: 'menu_book' }
];
const PASS = 0.75;          // hız ancak soruların en az dörtte üçü bilinince artar
export const MAX_WPM = 900; // bunun üstü okuma değil, erken basılmış düğmedir

export const keyOf = (week, day) => `w${String(week).padStart(2, '0')}-${day}`;
export const countWords = (text) => text.trim().split(/\s+/).length;
export const wpmOf = (words, seconds) => Math.round(words / (seconds / 60));
export const passed = (s) => s.correct / s.total >= PASS;

// Yapılmamış ilk egzersiz; program bittiyse null
export function nextStep(sessions) {
    for (let week = 1; week <= WEEKS; week++) {
        for (let day = 1; day <= KINDS.length; day++) {
            if (!sessions[keyOf(week, day)]) return { week, day, kind: KINDS[day - 1] };
        }
    }
    return null;
}

// Haftalık ölçümler, sırayla
export function measures(sessions) {
    const out = [];
    for (let week = 1; week <= WEEKS; week++) {
        const s = sessions[keyOf(week, 1)];
        if (s) out.push({ week, ...s });
    }
    return out;
}

// Anlayarak okuma hızı: anlaması yeterli son iki ölçümün ortalaması. Hiç yoksa son ölçüm.
export function currentSpeed(sessions) {
    const all = measures(sessions);
    if (!all.length) return 0;
    const good = all.filter(passed).slice(-2);
    const use = good.length ? good : all.slice(-1);
    return Math.round(use.reduce((sum, s) => sum + s.wpm, 0) / use.length);
}

// Tempolu tekrarın iki turu. Son ölçümde anlama düşükse ya da geçen tur takip edilemediyse tempo hafifler.
export function paceFor(sessions, week) {
    const speed = currentSpeed(sessions);
    const last = measures(sessions).at(-1);
    const eased = Boolean(last && !passed(last)) || sessions[keyOf(week - 1, 2)]?.felt === 'az';
    return { eased, rounds: (eased ? [1, 1.1] : [1.1, 1.2]).map(k => Math.round(speed * k)) };
}

// Göz gezdirmede verilen süre: metnin yarısını okumaya yetecek kadar
export const skimSeconds = (words, speed) => {
    const rate = Number(speed) > 0 ? Number(speed) : 200;
    return Math.max(15, Math.round(words / (rate * 2) * 60));
};

export function comprehension(sessions, last = 3) {
    const use = measures(sessions).slice(-last);
    const total = use.reduce((sum, s) => sum + s.total, 0);
    return total ? Math.round(use.reduce((sum, s) => sum + s.correct, 0) / total * 100) : null;
}
