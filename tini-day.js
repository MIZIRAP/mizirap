// Tını'nın güne göre hâli: ne takar, uykulu mu, ne söyler. Yalnızca o günün kayıtlarına bakar; DOM ve Firestore yok.
/** quests: bugünün görevleri [{ id, done }]. wear: crown, band, drop ya da boş; warm: ısınıyor */
export function dayLook({ hour = 12, water = 0, waterGoal = 0, trained = false, quests = [] } = {}) {
    const sleepy = hour >= 23 || hour < 5;
    if (quests.length >= 3 && quests.every(q => q.done)) return { wear: 'crown', sleepy, warm: false, line: 'Bütün görevler bitti, taç bugün bende.' };
    if (trained) return { wear: 'band', sleepy, warm: false, line: 'Antrenmanın tamam, eline sağlık.' };
    if (waterGoal > 0 && water >= waterGoal) return { wear: 'drop', sleepy, warm: false, line: 'Su hedefin doldu.' };
    if (!sleepy && quests.some(q => q.id === 'move' && !q.done)) return { wear: 'band', sleepy, warm: true, line: 'Ben ısınıyorum, hareket görevin var.' };
    return { wear: '', sleepy, warm: false, line: '' };
}
