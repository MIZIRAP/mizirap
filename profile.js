import "./screens/profile.js";
import { db, auth } from "./firebase-config.js";
import { doc, setDoc, getDoc, getDocs, getDocFromServer, getDocsFromServer, collection, query, where, documentId, writeBatch, onSnapshot, Timestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { updatePassword, EmailAuthProvider, GoogleAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup, deleteUser } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { CalculatorEngine } from './tools.js';
import { fetchSharedProfile, updateSharedProfile } from './sharedState.js';
import { formatLocalDateYMD, calculateAgeFromDob, settleSave, toMillisSafe, isSafeImageUrl } from './utils.js';
import { rebuildTodaySummary } from './dashboard.js';
import { backupExercises, restoreExercises } from './exercises.js';
import { openSheet, closeSheet, showConfirm, showPrompt } from "./sheet.js";
import { logMeasures } from "./body-log.js";
import { backupAge } from "./backup-age.js";
import { swipeRow } from "./swipe.js";
import { deleteWithUndo } from "./undo.js";

let currentUid = null;
let currentPhotoUrl = null;
let _activeProfileSection = null;
let _profileListScrollTop = 0;
let _savedGeminiApiKey = '';
let _profileHasSavedGender = false;
let _profileLoaded = false;
let _lastSavedProfile = {};
let _pendingAutoSave = false;
let _pendingAutoSaveSection = null;
let _autoSaveTimeout = null;
let _inFlightSavePromise = null;
let _goalTouched = false;
let _profileEventsBound = false;
let _pendingLeaveConfirmCb = null;

const PROFILE_SECTION_TITLES = {
    personal: 'Kişisel Bilgiler',
    body: 'Ölçü ve Hedefler',
    ai: 'AI Asistan',
    appearance: 'Görünüm',
    backup: 'Veri Yedekleme',
    security: 'Güvenlik',
    danger: 'Hesap ve Gizlilik'
};

const FIELD_SECTION_MAP = {
    'profile-name': 'personal',
    'profile-dob': 'personal',
    'profile-gender': 'personal',
    'profile-height': 'body',
    'profile-weight': 'body',
    'profile-activity': 'body',
    'profile-goal': 'body',
    'profile-neck': 'body',
    'profile-waist': 'body',
    'profile-hip': 'body',
    'profile-wrist': 'body',
    'profile-resting-hr': 'body',
    'profile-gemini-apikey': 'ai',
    'profile-current-password': 'security',
    'profile-new-password': 'security',
    'profile-confirm-password': 'security'
};

const DETAILED_BODY_FIELDS = new Set([
    'profile-neck', 'profile-waist', 'profile-hip', 'profile-wrist', 'profile-resting-hr'
]);

export function initProfile(uid) {
    currentUid = uid;
    setupProfileEvents();
    window.syncThemeUI?.();
    loadProfile();
    loadGeminiApiKeySetting(uid);
    setupBackupEvents();
    refreshProfileCategorySummaries();
}

function getAppScrollContainer() {
    return document.getElementById('app-container');
}

function setSaveStatus(section, state) {
    if (!section) return;
    const el = document.querySelector(`[data-profile-save-status="${section}"]`);
    if (!el) return;
    el.onclick = null;
    if (state === 'saving') {
        el.textContent = 'Kaydediliyor';
        el.className = 'flex text-xs font-semibold text-ink-2 items-center gap-1';
    } else if (state === 'saved') {
        el.textContent = 'Kaydedildi';
        el.className = 'flex text-xs font-semibold text-green items-center gap-1';
    } else if (state === 'error') {
        el.textContent = 'Kaydedilemedi, tekrar dene';
        el.className = 'flex text-xs font-semibold text-red underline cursor-pointer items-center gap-1';
        el.onclick = () => { autoSaveProfile({ section }); };
    } else {
        el.textContent = '';
        el.className = 'hidden text-xs font-semibold text-ink-2 items-center gap-1';
    }
}

export function refreshProfileCategorySummaries() {
    const nameVal = (document.getElementById('profile-name')?.value || '').trim();
    const dobVal = (document.getElementById('profile-dob')?.value || '').trim();
    const genderVal = document.getElementById('profile-gender')?.value || '';
    const heightVal = Number(document.getElementById('profile-height')?.value) || 0;
    const weightVal = Number(document.getElementById('profile-weight')?.value) || 0;
    const goalVal = document.getElementById('profile-goal')?.value || '';

    const emailText = auth.currentUser
        ? (auth.currentUser.email || 'Anonim (E-posta yok)')
        : (document.getElementById('profile-email')?.textContent || '');

    const homeNameEl = document.getElementById('profile-home-name');
    const homeEmailEl = document.getElementById('profile-home-email');
    if (homeNameEl) {
        homeNameEl.textContent = nameVal || (auth.currentUser?.displayName) || (auth.currentUser?.email ? auth.currentUser.email.split('@')[0] : 'Kullanıcı');
    }
    if (homeEmailEl) {
        homeEmailEl.textContent = emailText;
    }

    // 1. Kişisel Bilgiler
    const personalEl = document.getElementById('profile-summary-personal');
    if (personalEl) {
        const parts = [];
        if (nameVal) parts.push(nameVal);
        if (dobVal) parts.push(dobVal);
        if (_profileHasSavedGender && genderVal) {
            parts.push(genderVal === 'f' ? 'Kadın' : 'Erkek');
        }
        personalEl.textContent = parts.length ? parts.join(' · ') : 'Henüz eklenmedi';
    }

    // 2. Vücut Ölçüleri ve Hedefler
    const bodyEl = document.getElementById('profile-summary-body');
    if (bodyEl) {
        const hw = [];
        if (heightVal > 0) hw.push(`${heightVal} cm`);
        if (weightVal > 0) hw.push(`${weightVal} kg`);
        const goalLabels = {
            kilo_verme: 'Kilo Vermek',
            koruma: 'Kilonu Korumak',
            kilo_alma: 'Kilo Almak',
            lose: 'Kilo Vermek',
            maintain: 'Kilonu Korumak',
            gain: 'Kilo Almak'
        };
        const parts = [];
        if (hw.length) parts.push(hw.join(', '));
        if (goalLabels[goalVal]) parts.push(goalLabels[goalVal]);
        bodyEl.textContent = parts.length ? parts.join(' · ') : 'Henüz eklenmedi';
    }

    // 3. AI Asistan (Gemini) — anahtarın hiçbir bölümü özette görünmez
    const aiEl = document.getElementById('profile-summary-ai');
    if (aiEl) {
        aiEl.textContent = _savedGeminiApiKey ? 'Anahtar kayıtlı' : 'Anahtar eklenmedi';
    }

    // 4. Görünüm ve Rehber
    const appEl = document.getElementById('profile-summary-appearance');
    if (appEl) {
        const isDark = document.documentElement.classList.contains('dark-theme');
        const theme = document.querySelector('#theme-picker [aria-checked="true"]')?.textContent.trim() || 'Buz';
        appEl.textContent = `${theme} teması · Koyu mod ${isDark ? 'açık' : 'kapalı'}`;
    }
}

async function loadGeminiApiKeySetting(uid) {
    if (!uid) return;
    loadBackupAge(uid);
    if (_activeProfileSection === 'ai') watchAiNotes(true);   // ekran oturumdan önce açılmış olabilir
    try {
        const snap = await getDoc(doc(db, 'users', uid, 'settings', 'aiAssistant'));
        const key = (snap.exists() && typeof snap.data().geminiApiKey === 'string') ? snap.data().geminiApiKey.trim() : '';
        _savedGeminiApiKey = key;
        const input = document.getElementById('profile-gemini-apikey');
        if (input) input.value = key;
    } catch (err) {
        console.warn('Gemini key load skipped:', err);
    } finally {
        refreshProfileCategorySummaries();
    }
}

// Son yedeğin yaşı; ana sayfadaki özet de aynı kaydı okur (brief.js)
let _lastBackup = null;
function paintBackupAge() {
    const el = document.getElementById('profile-summary-backup');
    if (!el) return;
    const { text, old } = backupAge(_lastBackup);
    el.textContent = text;
    el.classList.toggle('text-amber', old);
    el.classList.toggle('text-ink-2', !old);
}
async function loadBackupAge(uid) {
    try {
        const snap = await getDoc(doc(db, 'users', uid, 'settings', 'backup'));
        if (uid !== currentUid) return;
        _lastBackup = snap.data()?.lastDate || null;
        paintBackupAge();
    } catch (err) {
        console.warn('Yedek tarihi okunamadı:', err);
    }
}

// Asistanın hatırladıkları: yalnızca AI ekranı açıkken dinlenir
let _stopAiNotes = null;
function watchAiNotes(on) {
    _stopAiNotes?.();
    _stopAiNotes = null;
    const box = document.getElementById('profile-ai-notes');
    if (!on || !box || !currentUid) return;
    const message = (text) => {
        const p = document.createElement('p');
        p.className = 'mzr-note';
        p.textContent = text;
        box.replaceChildren(p);
    };
    _stopAiNotes = onSnapshot(collection(db, 'users', currentUid, 'ai_notes'), snap => {
        document.dispatchEvent(new CustomEvent('mizirap:aiNotesChanged'));
        if (snap.empty) return message('Henüz bir şey yok. Asistana "laktozsuz beslendiğimi unutma" gibi yazabilirsin.');
        const timeOf = (d) => d.data({ serverTimestamps: 'estimate' }).createdAt?.toMillis?.() || 0;
        box.replaceChildren();
        [...snap.docs].sort((a, b) => timeOf(b) - timeOf(a)).forEach(d => {
            const card = document.createElement('div');
            card.className = 'mzr-row ai-note';
            const label = document.createElement('span');
            label.className = 'mzr-row-label';
            label.textContent = d.data().text || '';
            card.appendChild(label);
            box.appendChild(swipeRow(card, {
                onDelete: () => deleteWithUndo([d.ref], { label: 'Bilgi unutuldu', errorText: 'Silinemedi.' })
            }));
        });
    }, err => {
        console.warn('AI notes load failed:', err);
        message('Liste yüklenemedi. Bağlantını kontrol et.');
    });
}

export function getActiveProfileSection() {
    return _activeProfileSection;
}

export function hasProfileUnsavedChanges() {
    if (_activeProfileSection === 'ai') {
        const cur = (document.getElementById('profile-gemini-apikey')?.value || '').trim();
        return cur !== _savedGeminiApiKey;
    }
    if (_activeProfileSection === 'security') {
        const cur = document.getElementById('profile-current-password')?.value || '';
        const nw = document.getElementById('profile-new-password')?.value || '';
        const cf = document.getElementById('profile-confirm-password')?.value || '';
        return Boolean(cur || nw || cf);
    }
    return false;
}

function discardProfileUnsavedChanges() {
    if (_activeProfileSection === 'ai') {
        const input = document.getElementById('profile-gemini-apikey');
        const msg = document.getElementById('profile-ai-msg');
        if (input) input.value = _savedGeminiApiKey;
        if (msg) msg.textContent = '';
    } else if (_activeProfileSection === 'security') {
        const ids = ['profile-current-password', 'profile-new-password', 'profile-confirm-password'];
        ids.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        const msg = document.getElementById('profile-password-msg');
        if (msg) msg.textContent = '';
    }
}

export function confirmLeaveProfileSection(onConfirmLeave) {
    const modal = document.getElementById('profile-unsaved-modal');
    if (!modal) {
        discardProfileUnsavedChanges();
        if (typeof onConfirmLeave === 'function') onConfirmLeave();
        return;
    }
    _pendingLeaveConfirmCb = typeof onConfirmLeave === 'function' ? onConfirmLeave : null;
    openSheet(modal);
}

function hideProfileUnsavedModal() {
    closeSheet('profile-unsaved-modal');
    _pendingLeaveConfirmCb = null;
}

function focusFieldElement(fieldId) {
    if (!fieldId) return;
    if (DETAILED_BODY_FIELDS.has(fieldId)) {
        const det = document.getElementById('profile-detailed-content');
        const icon = document.getElementById('profile-detailed-icon');
        if (det) det.classList.remove('hidden');
        if (icon) icon.innerText = 'expand_less';
    }
    setTimeout(() => {
        const el = document.getElementById(fieldId);
        if (!el) return;
        try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
        try { el.focus({ preventScroll: false }); } catch { el.focus(); }
    }, 60);
}

export function openProfileSection(sectionId, options = {}) {
    if (!PROFILE_SECTION_TITLES[sectionId]) return;
    const { pushHistory = true, replaceHistory = false, focusField = null } = options;

    const appContainer = getAppScrollContainer();
    if (!_activeProfileSection) {
        _profileListScrollTop = appContainer ? appContainer.scrollTop : (window.scrollY || 0);
    }

    const homeEl = document.getElementById('profile-home-screen');
    if (homeEl) homeEl.classList.add('hidden');

    document.querySelectorAll('.profile-sub-section').forEach(sec => sec.classList.add('hidden'));
    const targetSec = document.getElementById(`profile-section-${sectionId}`);
    if (targetSec) targetSec.classList.remove('hidden');

    const titleEl = document.getElementById('profile-header-title');
    if (titleEl) titleEl.textContent = PROFILE_SECTION_TITLES[sectionId];
    document.getElementById('profile-back-btn')?.classList.remove('hidden');

    const alreadySame = _activeProfileSection === sectionId;
    _activeProfileSection = sectionId;
    watchAiNotes(sectionId === 'ai');

    if (sectionId === 'personal' || sectionId === 'body') {
        setSaveStatus(sectionId, 'idle');
    }

    if (replaceHistory) {
        history.replaceState({ view: 'view-profile', profileSection: sectionId }, '', '?view=view-profile&section=' + encodeURIComponent(sectionId));
    } else if (pushHistory && !alreadySame) {
        history.pushState({ view: 'view-profile', profileSection: sectionId }, '', '?view=view-profile&section=' + encodeURIComponent(sectionId));
    }

    // Alt ekran her zaman en üstten açılır
    if (appContainer) appContainer.scrollTop = 0;
    window.scrollTo(0, 0);

    if (focusField) {
        focusFieldElement(focusField);
    }
}

export function closeProfileSectionToList({ restoreScroll = true } = {}) {
    document.querySelectorAll('.profile-sub-section').forEach(sec => sec.classList.add('hidden'));
    const homeEl = document.getElementById('profile-home-screen');
    if (homeEl) homeEl.classList.remove('hidden');

    const titleEl = document.getElementById('profile-header-title');
    if (titleEl) titleEl.textContent = 'Profil';
    document.getElementById('profile-back-btn')?.classList.add('hidden');

    _activeProfileSection = null;
    watchAiNotes(false);
    refreshProfileCategorySummaries();

    if (restoreScroll) {
        const savedTop = _profileListScrollTop;
        requestAnimationFrame(() => {
            const appContainer = getAppScrollContainer();
            if (appContainer) appContainer.scrollTop = savedTop;
            else window.scrollTo(0, savedTop);
        });
    }
}

function exitActiveSectionToList() {
    if (history.state && history.state.view === 'view-profile' && history.state.profileSection) {
        window.__bypassProfilePopGuard = true;
        history.back();
    } else {
        closeProfileSectionToList({ restoreScroll: true });
    }
}

export async function handleProfileBack() {
    if (!_activeProfileSection) {
        if (history.length > 1) {
            history.back();
        } else if (typeof window.showView === 'function') {
            window.showView('view-dashboard');
        }
        return;
    }

    if ((_activeProfileSection === 'ai' || _activeProfileSection === 'security') && hasProfileUnsavedChanges()) {
        confirmLeaveProfileSection(() => {
            exitActiveSectionToList();
        });
        return;
    }

    if (_activeProfileSection === 'personal' || _activeProfileSection === 'body') {
        const res = await flushProfileAutoSave();
        if (res && res.invalid) {
            return;
        }
    }

    exitActiveSectionToList();
}

export async function focusProfileField(fieldId) {
    if (!fieldId) return;
    const targetSec = FIELD_SECTION_MAP[fieldId];
    if (!targetSec) return;

    if (_activeProfileSection && _activeProfileSection !== targetSec) {
        if (_activeProfileSection === 'personal' || _activeProfileSection === 'body') {
            const res = await flushProfileAutoSave();
            if (res && res.invalid) return;
        }
        openProfileSection(targetSec, { replaceHistory: true, focusField: fieldId });
    } else if (!_activeProfileSection) {
        openProfileSection(targetSec, { pushHistory: true, focusField: fieldId });
    } else {
        focusFieldElement(fieldId);
    }
}

const pendingProfileKey = (uid) => uid ? `miz_profile_pending_${uid}` : '';
function readPendingProfile(uid) {
    try {
        const raw = localStorage.getItem(pendingProfileKey(uid));
        const parsed = raw ? JSON.parse(raw) : null;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
        if (parsed.updates && typeof parsed.updates === 'object' && !Array.isArray(parsed.updates)) {
            return { updates: parsed.updates, at: Number(parsed.at) || 0 };
        }
        return { updates: parsed, at: 0 };
    } catch { return null; }
}
function clearPendingProfile(uid, expectedAt = null) {
    try {
        if (!uid) return;
        if (expectedAt !== null) {
            const cur = readPendingProfile(uid);
            if (cur && cur.at !== expectedAt) return;
        }
        localStorage.removeItem(pendingProfileKey(uid));
    } catch {}
}

async function loadProfile() {
    const uid = currentUid;
    if (!uid) return;
    _profileLoaded = false;

    const nameEl = document.getElementById('profile-name');
    const emailEl = document.getElementById('profile-email');
    const dobEl = document.getElementById('profile-dob');

    // Set email from Auth
    if (auth.currentUser && emailEl) {
        emailEl.textContent = auth.currentUser.email || "Anonim (E-posta yok)";
    }

    try {
        let remote = await fetchSharedProfile(uid).catch(e => { console.error('DB Error:', e); alert('Veritabanı işlemi sırasında bir hata oluştu.'); throw e; });
        if (currentUid !== uid) return;
        const pending = readPendingProfile(uid);
        let data = remote;
        if (pending && Object.keys(pending.updates).length > 0) {
            // Başka cihazda daha yeni bir kayıt yapılmış olabilir: sunucudan güncel belgeyi oku
            const freshSnap = await getDocFromServer(doc(db, "users", uid, "profile", "data"))
                .catch(() => getDoc(doc(db, "users", uid, "profile", "data")))
                .catch(() => null);
            if (currentUid !== uid) return;
            if (freshSnap?.exists()) {
                remote = freshSnap.data();
                data = remote;
                updateSharedProfile(remote);
            }
            const remoteUpdatedMs = toMillisSafe(remote?.updatedAt);
            if (remoteUpdatedMs > 0 && pending.at > 0 && pending.at <= remoteUpdatedMs) {
                clearPendingProfile(uid, pending.at);
            } else {
                data = { ...(remote || {}), ...pending.updates };
                updateSharedProfile(pending.updates);
                const writtenAt = pending.at || Date.now();
                const writing = setDoc(doc(db, "users", uid, "profile", "data"), { ...pending.updates, updatedAt: new Date(writtenAt) }, { merge: true });
                writing.then(() => clearPendingProfile(uid, pending.at))
                    .catch(err => console.warn('Bekleyen profil değişikliği yazılamadı:', err));
            }
        }

        if (data && Object.keys(data).length > 0) {
            const resolvedName = data.name || (auth.currentUser ? auth.currentUser.displayName : "") || "";
            if (nameEl) nameEl.value = resolvedName;
            // Asistanın kaydettiği YYYY-AA-GG tarih de GG.AA.YYYY görünür
            const dob = String(data.dob || "").trim().replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3.$2.$1');
            if (dobEl) dobEl.value = dob;

            // Fiziksel Bilgiler
            if (document.getElementById('profile-height')) document.getElementById('profile-height').value = data.height || "";
            if (document.getElementById('profile-weight')) document.getElementById('profile-weight').value = data.weight || "";
            _profileHasSavedGender = Boolean(data.gender);
            if (document.getElementById('profile-gender')) document.getElementById('profile-gender').value = data.gender || "";
            if (document.getElementById('profile-activity')) document.getElementById('profile-activity').value = data.activity || "1.2";
            let loadGoal = data.goal || "";
            if (loadGoal === 'lose') loadGoal = 'kilo_verme';
            if (loadGoal === 'maintain') loadGoal = 'koruma';
            if (loadGoal === 'gain') loadGoal = 'kilo_alma';
            if (document.getElementById('profile-goal')) {
                document.getElementById('profile-goal').value = loadGoal;
            }
            if (document.getElementById('profile-neck')) document.getElementById('profile-neck').value = data.neck || "";
            if (document.getElementById('profile-waist')) document.getElementById('profile-waist').value = data.waist || "";
            if (document.getElementById('profile-hip')) document.getElementById('profile-hip').value = data.hip || "";
            if (document.getElementById('profile-wrist')) document.getElementById('profile-wrist').value = data.wrist || "";
            if (document.getElementById('profile-resting-hr')) document.getElementById('profile-resting-hr').value = data.restingHr || "";

            _lastSavedProfile = {
                name: resolvedName,
                dob,
                gender: data.gender || "",
                height: Number(data.height) || 0,
                weight: Number(data.weight) || 0,
                activity: String(data.activity || "1.2"),
                goal: loadGoal,
                neck: Number(data.neck) || 0,
                waist: Number(data.waist) || 0,
                hip: Number(data.hip) || 0,
                wrist: Number(data.wrist) || 0,
                restingHr: Number(data.restingHr) || 0
            };

            generateHealthSummary({ ...data, goal: loadGoal });

            if (data.photoUrl) {
                currentPhotoUrl = data.photoUrl;
                updateAllProfileImages(currentPhotoUrl);
            } else if (auth.currentUser && auth.currentUser.photoURL) {
                currentPhotoUrl = auth.currentUser.photoURL;
                updateAllProfileImages(currentPhotoUrl);
            }
        } else {
            // Default to Auth display name if profile doc doesn't exist
            const fallbackName = (auth.currentUser ? auth.currentUser.displayName : "") || "";
            if (nameEl) nameEl.value = fallbackName;
            _profileHasSavedGender = false;
            _lastSavedProfile = {
                name: fallbackName,
                dob: "",
                gender: "",
                height: 0,
                weight: 0,
                activity: "1.2",
                goal: "",
                neck: 0,
                waist: 0,
                hip: 0,
                wrist: 0,
                restingHr: 0
            };
            if (auth.currentUser && auth.currentUser.photoURL) {
                currentPhotoUrl = auth.currentUser.photoURL;
                updateAllProfileImages(currentPhotoUrl);
            }
            generateHealthSummary({});
        }
        _profileLoaded = true;
        refreshProfileCategorySummaries();
    } catch (err) {
        console.error("Error loading profile:", err);
    }
}


function updateAllProfileImages(url) {
    const defaultUrl = "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";
    const safeUrl = isSafeImageUrl(url) ? url.trim() : defaultUrl;
    document.querySelectorAll('.user-profile-img').forEach(img => {
        img.src = safeUrl;
    });
}

function validateProfileField(id, val, min, max) {
    const inputEl = document.getElementById(id);
    const errorEl = document.getElementById(`${id}-error`);
    const rawStr = inputEl ? String(inputEl.value).trim() : '';
    if (rawStr === '') {
        if (errorEl) errorEl.classList.add('hidden');
        return true;
    }
    if (isNaN(val) || val < min || val > max) {
        if (errorEl) errorEl.classList.remove('hidden');
        return false;
    }
    if (errorEl) errorEl.classList.add('hidden');
    return true;
}

function validateProfileGoal(val, showErrorIfEmpty = false) {
    const errorEl = document.getElementById('profile-goal-error');
    if (!val) {
        if (errorEl) errorEl.classList.toggle('hidden', !showErrorIfEmpty);
        return false;
    }
    if (errorEl) errorEl.classList.add('hidden');
    return true;
}

function readCurrentProfileFormValues() {
    return {
        name: (document.getElementById('profile-name')?.value || '').trim(),
        dob: (document.getElementById('profile-dob')?.value || '').trim(),
        gender: document.getElementById('profile-gender')?.value || '',
        height: Number(document.getElementById('profile-height')?.value) || 0,
        weight: Number(document.getElementById('profile-weight')?.value) || 0,
        activity: String(document.getElementById('profile-activity')?.value || '1.2'),
        goal: document.getElementById('profile-goal')?.value || '',
        neck: Number(document.getElementById('profile-neck')?.value) || 0,
        waist: Number(document.getElementById('profile-waist')?.value) || 0,
        hip: Number(document.getElementById('profile-hip')?.value) || 0,
        wrist: Number(document.getElementById('profile-wrist')?.value) || 0,
        restingHr: Number(document.getElementById('profile-resting-hr')?.value) || 0
    };
}

// Yalnızca değişen alanlar kaydedilir: dokunulmayan alan (ör. seçilmemiş cinsiyet) yazılmaz,
// profil yüklenemediyse boş form eski kayıtları silmez
const SECTION_FIELDS = {
    personal: { name: '', dob: '', gender: '' },
    body: { height: 0, weight: 0, activity: '1.2', goal: '', neck: 0, waist: 0, hip: 0, wrist: 0, restingHr: 0 }
};

function changedFields(section, cur) {
    const defaults = SECTION_FIELDS[section] || {};
    return Object.fromEntries(Object.keys(defaults)
        .filter(key => cur[key] !== (_lastSavedProfile[key] ?? defaults[key]))
        .map(key => [key, cur[key]]));
}

const hasSectionPendingDiff = (section) => Object.keys(changedFields(section, readCurrentProfileFormValues())).length > 0;

function validateBodySection(cur) {
    const checks = [
        ['profile-height', cur.height, 100, 250],
        ['profile-weight', cur.weight, 30, 300],
        ['profile-neck', cur.neck, 20, 60],
        ['profile-waist', cur.waist, 40, 200],
        ['profile-hip', cur.hip, 40, 200],
        ['profile-wrist', cur.wrist, 10, 25],
        ['profile-resting-hr', cur.restingHr, 30, 200]
    ];
    let firstInvalidId = null;
    const validMap = {};
    for (const [id, val, min, max] of checks) {
        const ok = validateProfileField(id, val, min, max);
        validMap[id] = ok;
        if (!ok && !firstInvalidId) firstInvalidId = id;
    }
    const vGoal = validateProfileGoal(cur.goal, _goalTouched);
    return {
        allNumericValid: !firstInvalidId,
        firstInvalidId,
        validMap,
        vGoal
    };
}

async function autoSaveProfile({ section = null } = {}) {
    clearTimeout(_autoSaveTimeout);
    _autoSaveTimeout = null;

    if (!currentUid || !_profileLoaded) return { ok: true };
    const targetSection = section || _pendingAutoSaveSection || (_activeProfileSection === 'personal' || _activeProfileSection === 'body' ? _activeProfileSection : 'body');
    const cur = readCurrentProfileFormValues();

    if (targetSection === 'personal') {
        const ageOk = !cur.dob || cur.dob === (_lastSavedProfile.dob ?? '') || calculateAgeFromDob(cur.dob) !== null;
        document.getElementById('profile-dob-error')?.classList.toggle('hidden', ageOk);
        if (!ageOk) {
            _pendingAutoSave = false;
            setSaveStatus('personal', 'idle');
            return { ok: false, invalid: true, firstInvalidId: 'profile-dob' };
        }
    } else {
        const validation = validateBodySection(cur);
        generateHealthSummary({
            height: validation.validMap['profile-height'] ? cur.height : 0,
            weight: validation.validMap['profile-weight'] ? cur.weight : 0,
            gender: _profileHasSavedGender ? cur.gender : '',
            activity: cur.activity,
            goal: validation.vGoal ? cur.goal : '',
            neck: validation.validMap['profile-neck'] ? cur.neck : 0,
            waist: validation.validMap['profile-waist'] ? cur.waist : 0,
            hip: validation.validMap['profile-hip'] ? cur.hip : 0,
            wrist: validation.validMap['profile-wrist'] ? cur.wrist : 0,
            restingHr: validation.validMap['profile-resting-hr'] ? cur.restingHr : 0,
            dob: cur.dob
        });

        if (!validation.allNumericValid) {
            _pendingAutoSave = false;
            setSaveStatus('body', 'idle');
            return { ok: false, invalid: true, firstInvalidId: validation.firstInvalidId };
        }

    }

    const updates = changedFields(targetSection, cur);
    if (Object.keys(updates).length === 0) {
        _pendingAutoSave = false;
        setSaveStatus(targetSection, 'idle');
        return { ok: true };
    }

    setSaveStatus(targetSection, 'saving');
    _pendingAutoSave = false;
    _pendingAutoSaveSection = null;

    const savePromise = (async () => {
        try {
            const uid = currentUid;
            const stashedAt = readPendingProfile(uid)?.at ?? null;
            const writing = setDoc(doc(db, "users", uid, "profile", "data"), { ...updates, updatedAt: new Date() }, { merge: true });
            writing.then(() => { clearPendingProfile(uid, stashedAt); }).catch(() => {});
            await settleSave(writing);
            if (currentUid !== uid) return { ok: true };
            updateSharedProfile(updates);
            _lastSavedProfile = { ..._lastSavedProfile, ...updates };
            if (updates.gender) _profileHasSavedGender = true;
            // Kilo ve ölçüler geçmişe de yazılır (Vücut ve Uyku ekranı)
            logMeasures(uid, updates).catch(err => console.error('Ölçü geçmişi yazılamadı:', err));

            generateHealthSummary({
                ...cur,
                gender: _profileHasSavedGender ? cur.gender : ''
            });
            refreshProfileCategorySummaries();
            setSaveStatus(targetSection, 'saved');
            return { ok: true };
        } catch (err) {
            console.error("Auto-save failed:", err);
            setSaveStatus(targetSection, 'error');
            return { ok: false, networkError: true };
        } finally {
            if (_inFlightSavePromise === savePromise) {
                _inFlightSavePromise = null;
            }
        }
    })();

    _inFlightSavePromise = savePromise;
    return savePromise;
}

export async function flushProfileAutoSave() {
    clearTimeout(_autoSaveTimeout);
    _autoSaveTimeout = null;

    if (!currentUid || !_profileLoaded) return { ok: true };

    if (_activeProfileSection !== 'personal' && _activeProfileSection !== 'body') {
        if (_inFlightSavePromise) {
            await _inFlightSavePromise;
        }
        return { ok: true };
    }

    const sec = _activeProfileSection;
    if (_inFlightSavePromise) {
        await _inFlightSavePromise;
    }

    if (_pendingAutoSave || hasSectionPendingDiff(sec)) {
        const res = await autoSaveProfile({ section: sec });
        if (res && res.invalid && res.firstInvalidId) {
            focusFieldElement(res.firstInvalidId);
        }
        return res;
    }

    return { ok: true };
}

function setupProfileEvents() {
    if (_profileEventsBound) return;
    _profileEventsBound = true;

    // Geri düğmesi
    const backBtn = document.getElementById('profile-back-btn');
    if (backBtn) {
        backBtn.addEventListener('click', () => { handleProfileBack(); });
    }

    // Kategori satırlarına tıklama
    document.querySelectorAll('.profile-cat-row[data-profile-cat]').forEach(row => {
        row.addEventListener('click', () => {
            const cat = row.dataset.profileCat;
            if (cat) openProfileSection(cat, { pushHistory: true });
        });
    });

    // Vücut ekranında girilen ölçü, açık formda eski hâliyle kalmasın
    document.addEventListener('mizirap:profileFields', (e) => {
        Object.entries(e.detail || {}).forEach(([k, v]) => { const el = document.getElementById(`profile-${k}`); if (el) el.value = v; });
        if (_lastSavedProfile) _lastSavedProfile = { ..._lastSavedProfile, ...e.detail };
        refreshProfileCategorySummaries();
    });

    // Kaydedilmemiş değişiklikler modal butonları
    const stayBtn = document.getElementById('profile-unsaved-stay-btn');
    const leaveBtn = document.getElementById('profile-unsaved-leave-btn');
    const unsavedBackdrop = document.getElementById('profile-unsaved-backdrop');
    if (stayBtn) stayBtn.addEventListener('click', hideProfileUnsavedModal);
    if (unsavedBackdrop) unsavedBackdrop.addEventListener('click', hideProfileUnsavedModal);
    if (leaveBtn) {
        leaveBtn.addEventListener('click', () => {
            const cb = _pendingLeaveConfirmCb;
            hideProfileUnsavedModal();
            discardProfileUnsavedChanges();
            if (typeof cb === 'function') cb();
        });
    }

    // Koyu tema değişince kategori özetini anlık güncelle
    const themePicker = document.getElementById('theme-picker');
    themePicker?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-palette]');
        if (btn) window.setPalette(btn.dataset.palette);
    });
    themePicker?.addEventListener('keydown', (e) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const all = [...themePicker.querySelectorAll('[data-palette]')];
        const next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length];
        next.focus();
        window.setPalette(next.dataset.palette);
    });
    document.addEventListener('mizirap:themeChanged', () => {
        refreshProfileCategorySummaries();
    });

    const photoInput = document.getElementById('profile-photo-input');
    if (photoInput) {
        photoInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;

            // 1. Validation (size & type)
            if (!file.type.startsWith('image/')) {
                alert('Lütfen bir resim dosyası seç.');
                return;
            }
            if (file.size > 5 * 1024 * 1024) { // 5MB
                alert('Dosya boyutu 5MB\'dan küçük olmalıdır.');
                return;
            }

            if (!currentUid) {
                alert('Oturumun açık değil.');
                return;
            }

            // 2. Loading UI
            const loadingOverlay = document.createElement('div');
            loadingOverlay.className = "absolute inset-0 bg-page flex flex-col items-center justify-center z-10 backdrop-blur-sm rounded-full";
            loadingOverlay.innerHTML = `
                <div class="animate-spin rounded-full h-5 w-5 border-2 border-blue border-t-transparent"></div>
            `;
            const wrapper = photoInput.closest('.relative') || photoInput.parentElement;
            if (wrapper) wrapper.appendChild(loadingOverlay);

            try {
                // 3. Process Image and Convert to Base64
                const base64Url = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = function(event) {
                        const img = new Image();
                        img.onload = function() {
                            const canvas = document.createElement('canvas');
                            const MAX_WIDTH = 400;
                            const MAX_HEIGHT = 400;
                            let width = img.width;
                            let height = img.height;

                            if (width > height) {
                                if (width > MAX_WIDTH) {
                                    height *= MAX_WIDTH / width;
                                    width = MAX_WIDTH;
                                }
                            } else {
                                if (height > MAX_HEIGHT) {
                                    width *= MAX_HEIGHT / height;
                                    height = MAX_HEIGHT;
                                }
                            }

                            canvas.width = width;
                            canvas.height = height;
                            const ctx = canvas.getContext('2d');
                            ctx.drawImage(img, 0, 0, width, height);

                            // 0.7 quality to keep size small enough for Firestore
                            resolve(canvas.toDataURL('image/jpeg', 0.7));
                        };
                        img.onerror = () => reject(new Error("Görsel okunamadı"));
                        img.src = event.target.result;
                    };
                    reader.onerror = () => reject(new Error("Dosya okunamadı"));
                    reader.readAsDataURL(file);
                });

                const updates = { photoUrl: base64Url, updatedAt: new Date() };
                await settleSave(setDoc(doc(db, "users", currentUid, "profile", "data"), updates, { merge: true }));
                currentPhotoUrl = base64Url;
                updateSharedProfile(updates);
                updateAllProfileImages(currentPhotoUrl);
            } catch (err) {
                console.error('Fotoğraf yükleme hatası:', err);
                alert('Fotoğraf yüklenemedi: ' + err.message);
            } finally {
                if (wrapper && loadingOverlay.parentNode === wrapper) {
                    wrapper.removeChild(loadingOverlay);
                }
                // Reset input
                photoInput.value = '';
            }
        });
    }

    // Autosave Setup (Kişisel Bilgiler & Vücut Ölçüleri ve Hedefler)
    const personalFields = ['profile-name', 'profile-dob', 'profile-gender'];
    const bodyFields = ['profile-height', 'profile-weight', 'profile-activity', 'profile-goal', 'profile-neck', 'profile-waist', 'profile-hip', 'profile-wrist', 'profile-resting-hr'];

    const bindAutoSaveField = (id, section) => {
        const el = document.getElementById(id);
        if (!el) return;
        const schedule = () => {
            if (id === 'profile-goal') _goalTouched = true;
            _pendingAutoSave = true;
            _pendingAutoSaveSection = section;

            if (section === 'body') {
                const cur = readCurrentProfileFormValues();
                const valRes = validateBodySection(cur);
                if (!valRes.allNumericValid) {
                    setSaveStatus('body', 'idle');
                    clearTimeout(_autoSaveTimeout);
                    _autoSaveTimeout = null;
                    return;
                }
            }

            setSaveStatus(section, 'saving');
            clearTimeout(_autoSaveTimeout);
            _autoSaveTimeout = setTimeout(() => {
                autoSaveProfile({ section });
            }, 800);
        };

        el.addEventListener('change', () => {
            if (id === 'profile-goal') _goalTouched = true;
            _pendingAutoSave = true;
            _pendingAutoSaveSection = section;
            autoSaveProfile({ section });
        });

        if (el.tagName === 'INPUT') {
            el.addEventListener('input', schedule);
            el.addEventListener('blur', () => {
                if (_pendingAutoSave || (!_inFlightSavePromise && hasSectionPendingDiff(section))) {
                    autoSaveProfile({ section });
                }
            });
        }
    };

    // Rakam yazıldıkça noktalar kendiliğinden gelir: 05031998 → 05.03.1998
    const dobInput = document.getElementById('profile-dob');
    dobInput?.addEventListener('input', (e) => {
        if (e.inputType?.startsWith('delete')) return;
        const d = dobInput.value.replace(/\D/g, '').slice(0, 8);
        dobInput.value = [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('.');
    });

    personalFields.forEach(id => bindAutoSaveField(id, 'personal'));
    bodyFields.forEach(id => bindAutoSaveField(id, 'body'));

    // Uygulama arka plana alınır veya kapatılırsa bekleyen profil değişikliğini kaybetme
    const stashPendingSync = () => {
        if (!currentUid || !_profileLoaded) return;
        const section = _pendingAutoSaveSection || (_activeProfileSection === 'personal' || _activeProfileSection === 'body' ? _activeProfileSection : null);
        if (!section) return;
        const cur = readCurrentProfileFormValues();
        if (section === 'personal') {
            if (cur.dob && cur.dob !== (_lastSavedProfile.dob ?? '') && calculateAgeFromDob(cur.dob) === null) return;
        } else if (!validateBodySection(cur).allNumericValid) {
            return;
        }
        const updates = changedFields(section, cur);
        if (Object.keys(updates).length > 0) {
            try { localStorage.setItem(pendingProfileKey(currentUid), JSON.stringify({ updates, at: Date.now() })); } catch {}
        }
    };
    const flushIfPending = () => {
        if (currentUid && _profileLoaded && (_pendingAutoSave || _autoSaveTimeout)) {
            stashPendingSync();
            flushProfileAutoSave();
        }
    };
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushIfPending();
    });
    window.addEventListener('pagehide', flushIfPending);

    // Gemini API Anahtarı Kaydetme (AI Asistan alt ekranı)
    const saveAiBtn = document.getElementById('profile-save-ai-btn');
    const apiKeyInput = document.getElementById('profile-gemini-apikey');
    const aiMsg = document.getElementById('profile-ai-msg');
    if (saveAiBtn && apiKeyInput) {
        saveAiBtn.addEventListener('click', async () => {
            const uid = currentUid || localStorage.getItem('uid');
            if (!uid) {
                if (aiMsg) {
                    aiMsg.textContent = "Oturumun açık değil.";
                    aiMsg.className = "text-sm text-center min-h-[20px] text-red";
                }
                return;
            }

            const newKey = apiKeyInput.value.trim();
            saveAiBtn.disabled = true;
            saveAiBtn.innerHTML = "Kaydediliyor...";
            if (aiMsg) aiMsg.textContent = "";

            try {
                await setDoc(doc(db, "users", uid, "settings", "aiAssistant"), {
                    geminiApiKey: newKey,
                    updatedAt: new Date()
                }, { merge: true });

                _savedGeminiApiKey = newKey;
                refreshProfileCategorySummaries();
                document.dispatchEvent(new CustomEvent('mizirap:geminiKeyUpdated', { detail: { apiKey: newKey } }));

                if (aiMsg) {
                    aiMsg.textContent = newKey ? "API Anahtarı başarıyla kaydedildi." : "API Anahtarı kaldırıldı.";
                    aiMsg.className = "text-sm text-center min-h-[20px] text-blue";
                }
            } catch (err) {
                console.error("Error saving API Key:", err);
                if (aiMsg) {
                    aiMsg.textContent = "Kaydedilirken hata oluştu: " + err.message;
                    aiMsg.className = "text-sm text-center min-h-[20px] text-red";
                }
            } finally {
                saveAiBtn.disabled = false;
                saveAiBtn.innerHTML = `
                    <span class="material-symbols-rounded text-sm">save</span>
                    Anahtarı Kaydet
                `;
            }
        });
    }

    const updatePasswordBtn = document.getElementById('profile-update-password-btn');
    if (updatePasswordBtn) {
        updatePasswordBtn.addEventListener('click', async () => {
            const currentPassword = document.getElementById('profile-current-password').value;
            const newPassword = document.getElementById('profile-new-password').value;
            const confirmPassword = document.getElementById('profile-confirm-password').value;
            const msgEl = document.getElementById('profile-password-msg');

            msgEl.textContent = "";
            msgEl.className = "text-sm text-center mt-2";

            if (!currentPassword || !newPassword || !confirmPassword) {
                msgEl.textContent = "Lütfen tüm alanları doldur.";
                msgEl.classList.add("text-red");
                return;
            }

            if (newPassword !== confirmPassword) {
                msgEl.textContent = "Yeni şifreler eşleşmiyor.";
                msgEl.classList.add("text-red");
                return;
            }

            if (newPassword.length < 6) {
                msgEl.textContent = "Şifre en az 6 karakter olmalıdır.";
                msgEl.classList.add("text-red");
                return;
            }

            const user = auth.currentUser;
            if (!user) return;

            updatePasswordBtn.disabled = true;
            updatePasswordBtn.innerHTML = "Güncelleniyor...";

            try {
                // Re-authenticate first
                const credential = EmailAuthProvider.credential(user.email, currentPassword);
                await reauthenticateWithCredential(user, credential);

                // Update password
                await updatePassword(user, newPassword);

                msgEl.textContent = "Şifren güncellendi.";
                msgEl.classList.add("text-blue");

                // Clear fields
                document.getElementById('profile-current-password').value = "";
                document.getElementById('profile-new-password').value = "";
                document.getElementById('profile-confirm-password').value = "";

            } catch (err) {
                console.error("Password update error:", err);
                msgEl.classList.add("text-red");
                if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
                    msgEl.textContent = "Mevcut şifre hatalı.";
                } else if (err.code === 'auth/too-many-requests') {
                    msgEl.textContent = "Çok fazla deneme yaptın, lütfen daha sonra tekrar dene.";
                } else {
                    msgEl.textContent = "Bir hata oluştu: " + err.message;
                }
            } finally {
                updatePasswordBtn.disabled = false;
                updatePasswordBtn.innerHTML = `
                    <span class="material-symbols-rounded text-sm" style="font-variation-settings: 'FILL' 0;">update</span>
                    Şifreyi Güncelle
                `;
            }
        });
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupProfileEvents);
} else {
    setupProfileEvents();
}

export function clearProfile() {
    currentUid = null;
    currentPhotoUrl = null;
    _activeProfileSection = null;
    watchAiNotes(false);
    _profileListScrollTop = 0;
    _savedGeminiApiKey = '';
    _profileHasSavedGender = false;
    _profileLoaded = false;
    _lastSavedProfile = {};
    _pendingAutoSave = false;
    _pendingAutoSaveSection = null;
    _goalTouched = false;
    clearTimeout(_autoSaveTimeout);
    _autoSaveTimeout = null;
    hideProfileUnsavedModal();
    closeProfileSectionToList({ restoreScroll: false });
    
    updateAllProfileImages(null);
    
    const nameEl = document.getElementById('profile-name');
    const emailEl = document.getElementById('profile-email');
    const dobEl = document.getElementById('profile-dob');
    const apiKeyEl = document.getElementById('profile-gemini-apikey');
    
    if (nameEl) nameEl.value = "";
    if (emailEl) emailEl.textContent = "";
    if (dobEl) dobEl.value = "";
    if (apiKeyEl) apiKeyEl.value = "";
    
    if (document.getElementById('profile-height')) document.getElementById('profile-height').value = "";
    if (document.getElementById('profile-weight')) document.getElementById('profile-weight').value = "";
    if (document.getElementById('profile-gender')) document.getElementById('profile-gender').value = "";
    if (document.getElementById('profile-activity')) document.getElementById('profile-activity').value = "1.2";
    if (document.getElementById('profile-goal')) document.getElementById('profile-goal').value = "";
    if (document.getElementById('profile-neck')) document.getElementById('profile-neck').value = "";
    if (document.getElementById('profile-waist')) document.getElementById('profile-waist').value = "";
    if (document.getElementById('profile-hip')) document.getElementById('profile-hip').value = "";
    if (document.getElementById('profile-wrist')) document.getElementById('profile-wrist').value = "";
    if (document.getElementById('profile-resting-hr')) document.getElementById('profile-resting-hr').value = "";

    setSaveStatus('personal', 'idle');
    setSaveStatus('body', 'idle');
    generateHealthSummary({});
    refreshProfileCategorySummaries();
    
}

export function generateHealthSummary(data) {
    const gridEl = document.getElementById('profile-health-summary-grid');
    
    const weightNum = Number(data.weight) || 0;
    const heightNum = Number(data.height) || 0;
    const wristNum = Number(data.wrist) || 0;
    if (!weightNum || !heightNum || !data.goal) {
        if (gridEl) {
            const firstMissing = !heightNum ? 'profile-height' : (!weightNum ? 'profile-weight' : 'profile-goal');
            gridEl.innerHTML = `<div class="col-span-2 text-center p-4 bg-fill shadow-neo-inset rounded-2xl cursor-pointer hover:bg-fill transition-colors" onclick="window.focusProfileField && window.focusProfileField('${firstMissing}')"><span class="text-sm font-semibold text-blue">Sağlık özetini görmek için Boy, Kilo ve Hedefini gir →</span></div>`;
        }
        return;
    }

    if (gridEl && !document.getElementById('summary-calorie')) {
        gridEl.innerHTML = `
            <div class="grid grid-cols-2 gap-4">
                <div class="flex flex-col gap-1 p-3 rounded-2xl bg-fill shadow-neo-inset">
                    <span class="text-xs text-ink-2 uppercase tracking-wider font-semibold">Hedef Kalori</span>
                    <span id="summary-calorie" class="text-lg font-bold text-blue">-- kcal</span>
                    <span id="summary-goal-text" class="text-[10px] text-ink-2 font-medium mt-auto"></span>
                </div>
                <div class="flex flex-col gap-1 p-3 rounded-2xl bg-fill shadow-neo-inset">
                    <span class="text-xs text-ink-2 uppercase tracking-wider font-semibold">Su İhtiyacı</span>
                    <span id="summary-water" class="text-lg font-bold text-blue">-- L</span>
                </div>
                <div class="flex flex-col gap-1 p-3 rounded-2xl bg-fill shadow-neo-inset">
                    <span class="text-xs text-ink-2 uppercase tracking-wider font-semibold">VKİ</span>
                    <span id="summary-bmi" class="text-lg font-bold text-ink">--</span>
                </div>
                <div class="flex flex-col gap-1 p-3 rounded-2xl bg-fill shadow-neo-inset">
                    <span class="text-xs text-ink-2 uppercase tracking-wider font-semibold">Vücut Tipi</span>
                    <span id="summary-bodytype" class="text-lg font-bold text-purple cursor-pointer transition-colors hover:text-blue" onclick="window.focusProfileField && window.focusProfileField('profile-wrist')">--</span>
                </div>
            </div>
            <div class="flex flex-col gap-2 p-3 rounded-2xl bg-fill shadow-neo-inset">
                <span class="text-xs text-ink-2 uppercase tracking-wider font-semibold">Günlük Makrolar</span>
                <div class="flex items-center justify-between mt-1">
                    <div class="flex flex-col items-center flex-1">
                        <span class="text-sm font-bold text-blue" id="summary-carb">-- g</span>
                        <span class="text-[10px] text-ink-2 uppercase font-medium mt-1">Karb</span>
                    </div>
                    <div class="w-px h-6 bg-track"></div>
                    <div class="flex flex-col items-center flex-1">
                        <span class="text-sm font-bold text-blue" id="summary-protein">-- g</span>
                        <span class="text-[10px] text-ink-2 uppercase font-medium mt-1">Pro</span>
                    </div>
                    <div class="w-px h-6 bg-track"></div>
                    <div class="flex flex-col items-center flex-1">
                        <span class="text-sm font-bold text-blue" id="summary-fat">-- g</span>
                        <span class="text-[10px] text-ink-2 uppercase font-medium mt-1">Yağ</span>
                    </div>
                </div>
            </div>
        `;
    }

    const age = calculateAgeFromDob(data.dob) ?? (Number(data.age) || 25);
    const activityNum = parseFloat(data.activity || "1.2") || 1.2;

    // TDEE & Hedef Kalori
    const tdeeResult = CalculatorEngine.calculateTDEE(weightNum, heightNum, age, data.gender || 'm', activityNum);
    const calResult = CalculatorEngine.calculateCalorie(tdeeResult.value, data.goal, data.gender || 'm');
    
    if (document.getElementById('summary-calorie')) document.getElementById('summary-calorie').textContent = `${calResult.value} kcal`;
    if (document.getElementById('summary-goal-text')) {
        let goalText = calResult.floored
            ? calResult.text
            : (data.goal === 'kilo_verme' || data.goal === 'lose') ? '(Kilo Verme Hedefi)' : ((data.goal === 'kilo_alma' || data.goal === 'gain') ? '(Kilo Alma Hedefi)' : '(Koruma Hedefi)');
        document.getElementById('summary-goal-text').textContent = goalText;
    }
    
    // Su & BMI & Body Type
    const waterResult = CalculatorEngine.calculateWater(weightNum, 0);
    if (document.getElementById('summary-water')) document.getElementById('summary-water').textContent = `${waterResult.value} L`;
    
    const bmiResult = CalculatorEngine.calculateBMI(weightNum, heightNum);
    if (document.getElementById('summary-bmi')) document.getElementById('summary-bmi').textContent = `${bmiResult.value} (${bmiResult.text})`;

    if (!wristNum) {
        if (document.getElementById('summary-bodytype')) {
            document.getElementById('summary-bodytype').innerHTML = `<span class="text-sm text-ink-3 cursor-pointer hover:text-blue transition-colors" onclick="window.focusProfileField && window.focusProfileField('profile-wrist')">Bilek ölçünü gir →</span>`;
        }
    } else {
        const bodyTypeResult = CalculatorEngine.calculateBodyType(wristNum, heightNum, data.gender || 'm');
        if (document.getElementById('summary-bodytype')) document.getElementById('summary-bodytype').textContent = bodyTypeResult.value;
    }

    // Makrolar
    const proteinGrams = CalculatorEngine.calculateProtein(weightNum, data.goal, activityNum).value;
    const macroResult = CalculatorEngine.calculateMacro(calResult.value, proteinGrams);
    
    if (macroResult.raw) {
        if (document.getElementById('summary-carb')) document.getElementById('summary-carb').textContent = `${macroResult.raw.c} g`;
        if (document.getElementById('summary-protein')) document.getElementById('summary-protein').textContent = `${macroResult.raw.p} g`;
        if (document.getElementById('summary-fat')) document.getElementById('summary-fat').textContent = `${macroResult.raw.f} g`;
    }

    // Başka kategorideki (Kişisel Bilgiler) eksik doğum tarihi / cinsiyet için doğrudan yönlendirme
    if (gridEl) {
        const oldHint = document.getElementById('summary-missing-personal-hint');
        if (oldHint) oldHint.remove();
        const missingDob = calculateAgeFromDob(data.dob) === null;
        const missingGender = !data.gender;
        if (missingDob || missingGender) {
            const targetField = missingDob ? 'profile-dob' : 'profile-gender';
            const label = missingDob
                ? 'Daha doğru hesaplama için Doğum Tarihini gir →'
                : 'Daha doğru hesaplama için Cinsiyetini seç →';
            const hintBtn = document.createElement('button');
            hintBtn.type = 'button';
            hintBtn.id = 'summary-missing-personal-hint';
            hintBtn.className = 'w-full text-center px-3 py-2.5 rounded-2xl bg-fill shadow-neo-inset text-xs font-semibold text-blue active:scale-[0.99] transition-transform';
            hintBtn.textContent = label;
            hintBtn.addEventListener('click', () => { focusProfileField(targetField); });
            gridEl.appendChild(hintBtn);
        }
    }
}

// Global köprüler (app.js, ai-chat.js, dashboard.js ve inline bağlantılar için)
window.getActiveProfileSection = getActiveProfileSection;
window.hasProfileUnsavedChanges = hasProfileUnsavedChanges;
window.confirmLeaveProfileSection = confirmLeaveProfileSection;
window.flushProfileAutoSave = flushProfileAutoSave;
window.openProfileSectionImpl = openProfileSection;
window.closeProfileSectionToList = closeProfileSectionToList;
window.focusProfileField = focusProfileField;
window.handleProfileBack = handleProfileBack;
window.refreshProfileCategorySummaries = refreshProfileCategorySummaries;

// ==========================================
// GÜNLÜK SERİ (STREAK) ROZETLERİ
// ==========================================
let _lastStreakLoadAt = 0;

function countConsecutiveDays(dayFlags) {
    // dayFlags: [bugün, dün, 2 gün önce, ...] (boolean dizisi)
    if (!dayFlags || dayFlags.length === 0) return 0;
    let idx = dayFlags[0] ? 0 : 1; // Bugün henüz bitmediyse dünden geriye say
    let streak = 0;
    while (idx < dayFlags.length && dayFlags[idx]) {
        streak++;
        idx++;
    }
    return streak;
}

async function loadProfileStreaks(uid, force = false) {
    if (!uid) return;
    const nowMs = Date.now();
    if (!force && (nowMs - _lastStreakLoadAt) < 60_000) return;
    _lastStreakLoadAt = nowMs;

    const calEl = document.getElementById('streak-calories-val');
    const waterEl = document.getElementById('streak-water-val');
    const workoutEl = document.getElementById('streak-workout-val');
    if (!calEl && !waterEl && !workoutEl) return;

    try {
        const now = new Date();
        const dayAgo = (n) => formatLocalDateYMD(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
        const challengeDates = new Set();
        const [challengeSnap, calSetSnap, waterSetSnap] = await Promise.all([
            getDocs(collection(db, "users", uid, "challenges")).catch(() => null),
            getDoc(doc(db, "users", uid, "settings", "calories")).catch(() => null),
            getDoc(doc(db, "users", uid, "settings", "water")).catch(() => null)
        ]);
        challengeSnap?.forEach(d => (d.data().history || []).forEach(h => { if (h?.dateStr) challengeDates.add(h.dateStr); }));
        const fallbackCalGoal = Number(calSetSnap?.data()?.dailyCalorieGoal) || 2000;
        const fallbackWaterGoal = Number(waterSetSnap?.data()?.dailyGoal) || 2000;

        const calFlags = [], waterFlags = [], workoutFlags = [];
        const unbroken = (flags) => countConsecutiveDays(flags) >= flags.length - 1;
        // Seri pencerenin sonuna dayanıyorsa bir önceki 30 gün de okunur
        const WINDOW = 30;
        for (let start = 0; start < 730; start += WINDOW) {
            const newest = dayAgo(start);
            const oldest = dayAgo(start + WINDOW - 1);
            const [summarySnap, workoutSnap] = await Promise.all([
                getDocs(query(collection(db, "users", uid, "summary"), where(documentId(), ">=", `daily-${oldest}`), where(documentId(), "<=", `daily-${newest}`))),
                getDocs(query(collection(db, "users", uid, "workout_logs"), where("dateStr", ">=", oldest), where("dateStr", "<=", newest)))
            ]);
            const summaries = new Map(summarySnap.docs.map(d => [d.id, d.data()]));
            const workoutDates = new Set(workoutSnap.docs.map(d => d.data()).filter(w => w.status === 'completed').map(w => w.dateStr));
            for (let i = start; i < start + WINDOW; i++) {
                const ds = dayAgo(i);
                const d = summaries.get(`daily-${ds}`) || {};
                const cal = Number(d.caloriesConsumed || d.consumedCalories || 0);
                const calGoal = Number(d.caloriesGoal) || fallbackCalGoal;
                const water = Number(d.waterAmount || 0);
                const waterGoal = Number(d.waterGoal) || fallbackWaterGoal;
                calFlags.push(cal > 0 && cal >= calGoal * 0.70 && cal <= calGoal * 1.15);
                waterFlags.push(water > 0 && water >= waterGoal * 0.90);
                workoutFlags.push(workoutDates.has(ds) || challengeDates.has(ds));
            }
            if (![calFlags, waterFlags, workoutFlags].some(unbroken)) break;
        }
        if (currentUid !== uid) return;

        const calStreak = countConsecutiveDays(calFlags);
        const waterStreak = countConsecutiveDays(waterFlags);
        const workoutStreak = countConsecutiveDays(workoutFlags);

        if (calEl) calEl.textContent = `${calStreak} gün`;
        if (waterEl) waterEl.textContent = `${waterStreak} gün`;
        if (workoutEl) workoutEl.textContent = `${workoutStreak} gün`;
    } catch (err) {
        console.warn("Streaks load error:", err);
        if (calEl && calEl.textContent === '...') calEl.textContent = '—';
        if (waterEl && waterEl.textContent === '...') waterEl.textContent = '—';
        if (workoutEl && workoutEl.textContent === '...') workoutEl.textContent = '—';
    }
}

document.addEventListener('viewChanged', (e) => {
    if (e.detail && e.detail.viewId === 'view-profile' && currentUid) {
        loadProfileStreaks(currentUid, true);
        // Asistan ya da başka bir ekran profili değiştirmiş olabilir; yazılmakta olan alan bozulmaz
        if (!_pendingAutoSave && !_inFlightSavePromise) loadProfile();
        refreshProfileCategorySummaries();
    }
});

// ==========================================
// VERİ YEDEKLEME & GERİ YÜKLEME (JSON)
// ==========================================
let _backupEventsBound = false;

function serializeDocData(obj) {
    if (obj === null || obj === undefined) return obj;
    if (typeof obj.toDate === 'function') return obj.toDate().toISOString();
    if (Array.isArray(obj)) return obj.map(serializeDocData);
    if (typeof obj === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(obj)) {
            if (k === 'geminiApiKey' || k === 'collectApiKey') continue; // API anahtarlarını dışa aktarma
            out[k] = serializeDocData(v);
        }
        return out;
    }
    return obj;
}

// Yedeğe giren koleksiyonlar (dışa ve içe aktarma aynı listeyi kullanır)
const BACKUP_COLLECTIONS = [
    'splits', 'challenges', 'books', 'movies', 'shoppingList',
    'finance_categories', 'finance_payment_methods', 'finance_subscriptions', 'finance_transactions', 'finance_budgets',
    'calorieLogs', 'foodLibrary', 'waterLogs', 'workout_logs', 'exerciseProgress', 'summary',
    'meds_items', 'meds_logs', 'meds_symptoms', 'ai_notes', 'reminders', 'stretch_routines', 'stretch_sessions', 'games', 'reading', 'english',
    'body_logs', 'tasks', 'reading_days', 'finance_goals', 'quests', 'focus_sessions', 'food_portions', 'stash'
];
const BACKUP_MAX_FILE_BYTES = 100 * 1024 * 1024;

// Yedekteki createdAt/updatedAt gibi "...At" alanlarını ISO metninden Firestore zamanına geri çevirir
const ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const FORBIDDEN_RESTORE_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'geminiApiKey', 'collectApiKey']);
const isSafeDocId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 200 && id !== '.' && id !== '..' && !/[/\\]/.test(id);
const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
function restoreDocData(value, key = '') {
    if (typeof value === 'string') {
        return /At$/.test(key) && ISO_TIMESTAMP_RE.test(value) ? Timestamp.fromDate(new Date(value)) : value;
    }
    if (Array.isArray(value)) return value.map(v => restoreDocData(v));
    if (value && typeof value === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(value)) {
            if (FORBIDDEN_RESTORE_KEYS.has(k)) continue;
            out[k] = restoreDocData(v, k);
        }
        return out;
    }
    return value;
}

function setupBackupEvents() {
    if (_backupEventsBound) return;
    _backupEventsBound = true;

    const exportBtn = document.getElementById('profile-export-json-btn');
    const importBtn = document.getElementById('profile-import-json-btn');
    const importInput = document.getElementById('profile-import-json-input');
    const deleteAccBtn = document.getElementById('profile-delete-account-btn');

    if (exportBtn) exportBtn.addEventListener('click', exportUserDataJson);
    if (importBtn && importInput) {
        importBtn.addEventListener('click', () => importInput.click());
        importInput.addEventListener('change', async (e) => {
            const file = e.target.files && e.target.files[0];
            e.target.value = '';
            if (file) await importUserDataJson(file);
        });
    }
    if (deleteAccBtn) deleteAccBtn.addEventListener('click', deleteAccountAndAllData);
}

async function exportUserDataJson() {
    if (!currentUid) return;
    const msgEl = document.getElementById('profile-backup-msg');
    const exportBtn = document.getElementById('profile-export-json-btn');
    if (msgEl) msgEl.textContent = 'Yedek hazırlanıyor...';
    if (exportBtn) exportBtn.disabled = true;

    try {
        // Sunucudan okunur ve hata yutulmaz: eksik yedek sessizce "başarılı" görünmesin
        const [profileSnap, waterSetSnap, calSetSnap, mealPlanSnap, exercisesSnap, marketSnap, ...colSnaps] = await Promise.all([
            getDocFromServer(doc(db, 'users', currentUid, 'profile', 'data')),
            getDocFromServer(doc(db, 'users', currentUid, 'settings', 'water')),
            getDocFromServer(doc(db, 'users', currentUid, 'settings', 'calories')),
            getDocFromServer(doc(db, 'users', currentUid, 'settings', 'mealPlan')),
            getDocFromServer(doc(db, 'users', currentUid, 'settings', 'exercises')),
            getDocFromServer(doc(db, 'users', currentUid, 'settings', 'market')),
            ...BACKUP_COLLECTIONS.map(c => getDocsFromServer(collection(db, 'users', currentUid, c)))
        ]);

        const payload = {
            app: 'MIZIRAP',
            version: 1,
            exportedAt: new Date().toISOString(),
            docs: {
                'profile/data': profileSnap && profileSnap.exists() ? serializeDocData(profileSnap.data()) : null,
                'settings/water': waterSetSnap && waterSetSnap.exists() ? serializeDocData(waterSetSnap.data()) : null,
                'settings/calories': calSetSnap && calSetSnap.exists() ? serializeDocData(calSetSnap.data()) : null,
                'settings/mealPlan': mealPlanSnap && mealPlanSnap.exists() ? serializeDocData(mealPlanSnap.data()) : null,
                'settings/exercises': exercisesSnap.exists() ? serializeDocData(exercisesSnap.data()) : null,
                'settings/market': marketSnap.exists() ? serializeDocData(marketSnap.data()) : null
            },
            collections: {},
            exercises: backupExercises(currentUid)   // hesaba henüz taşınmamış cihaz kayıtları da girsin
        };

        BACKUP_COLLECTIONS.forEach((name, idx) => {
            payload.collections[name] = {};
            colSnaps[idx].forEach(d => { payload.collections[name][d.id] = serializeDocData(d.data()); });
        });

        const jsonStr = JSON.stringify(payload, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `mizirap-yedek-${formatLocalDateYMD()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);

        if (msgEl) msgEl.textContent = 'Yedek dosyası indirildi (API anahtarları güvenlik için hariç tutuldu).';
        _lastBackup = formatLocalDateYMD();
        paintBackupAge();
        setDoc(doc(db, 'users', currentUid, 'settings', 'backup'), { lastDate: _lastBackup, updatedAt: new Date() }, { merge: true }).catch(err => console.warn('Yedek tarihi yazılamadı:', err));
    } catch (err) {
        console.error('JSON export error:', err);
        if (msgEl) msgEl.textContent = 'Yedek oluşturulamadı. İnternet bağlantını kontrol edip tekrar dene.';
    } finally {
        if (exportBtn) exportBtn.disabled = false;
    }
}

async function importUserDataJson(file) {
    if (!currentUid || !file) return;
    const msgEl = document.getElementById('profile-backup-msg');
    if (file.size > BACKUP_MAX_FILE_BYTES) {
        alert('Dosya boyutu 100MB sınırını aşıyor.');
        return;
    }

    let parsed = null;
    try {
        const text = await file.text();
        parsed = JSON.parse(text);
    } catch {
        alert('Geçersiz JSON dosyası.');
        return;
    }

    if (!parsed || parsed.app !== 'MIZIRAP' || !parsed.collections || typeof parsed.collections !== 'object') {
        alert('Bu dosya geçerli bir MIZIRAP yedeği değil.');
        return;
    }

    if (!await showConfirm('Yedekteki veriler hesabındaki kayıtlarla birleştirilecek. Yedekte de bulunan kayıtlar yedekteki hâline döner. Devam edilsin mi?', { title: 'Yedeği geri yükle', ok: 'Geri Yükle', danger: false })) {
        return;
    }

    const allowedCols = new Set(BACKUP_COLLECTIONS);
    const todaySummaryId = `daily-${formatLocalDateYMD()}`;

    const ops = [];
    if (isPlainObject(parsed.docs)) {
        ['profile/data', 'settings/water', 'settings/calories', 'settings/mealPlan', 'settings/exercises', 'settings/market'].forEach(pathKey => {
            const val = parsed.docs[pathKey];
            if (isPlainObject(val)) {
                const [colName, docId] = pathKey.split('/');
                const clean = restoreDocData(val);
                ops.push({ ref: doc(db, 'users', currentUid, colName, docId), data: clean });
            }
        });
    }

    for (const [colName, docsObj] of Object.entries(parsed.collections)) {
        if (!allowedCols.has(colName) || !isPlainObject(docsObj)) continue;
        for (const [docId, docData] of Object.entries(docsObj)) {
            if (!isSafeDocId(docId) || !isPlainObject(docData)) continue;
            // Bugünün özeti aşağıda kayıtlardan yeniden hesaplanır
            if (colName === 'summary' && docId === todaySummaryId) continue;
            ops.push({ ref: doc(db, 'users', currentUid, colName, docId), data: restoreDocData(docData) });
        }
    }

    const hasExercises = ['custom', 'favorites'].some(k => parsed.exercises?.[k]?.length > 0);
    if (ops.length === 0 && !hasExercises) {
        if (msgEl) msgEl.textContent = 'Yedekte geri yüklenecek kayıt bulunamadı.';
        return;
    }

    if (msgEl) msgEl.textContent = `Geri yükleniyor (${ops.length} kayıt)...`;
    try {
        // Firestore tek istekte ~10MB kabul eder; hem kayıt sayısı hem boyuta göre böl
        const MAX_OPS = 400;
        const MAX_CHARS = 3 * 1024 * 1024;
        let batch = writeBatch(db);
        let count = 0;
        let chars = 0;
        for (const op of ops) {
            const size = JSON.stringify(op.data).length;
            if (count > 0 && (count >= MAX_OPS || chars + size > MAX_CHARS)) {
                await batch.commit();
                batch = writeBatch(db);
                count = 0;
                chars = 0;
            }
            batch.set(op.ref, op.data, { merge: true });
            count++;
            chars += size;
        }
        if (count > 0) await batch.commit();
        const total = ops.length + restoreExercises(currentUid, parsed.exercises);
        await rebuildTodaySummary(currentUid).catch(err => console.warn('Günlük özet yenilenemedi:', err));
        if (msgEl) msgEl.textContent = `${total} kayıt başarıyla geri yüklendi. Sayfayı yenileyebilirsin.`;
        loadProfile();
    } catch (err) {
        console.error('JSON import error:', err);
        if (msgEl) msgEl.textContent = 'Geri yükleme sırasında bir hata oluştu.';
    }
}

// ==========================================
// HESAP VE TÜM VERİLERİ KALICI SİLME
// ==========================================
async function deleteAccountAndAllData() {
    const user = auth.currentUser;
    if (!user || !currentUid) return;

    const msgEl = document.getElementById('profile-delete-msg');
    const btn = document.getElementById('profile-delete-account-btn');

    if (!await showConfirm('Hesabın ve tüm kişisel verilerin (profil, finans, kalori, su, antrenman, ilaç, kitap, film) KALICI olarak silinecek. Bu işlem geri alınamaz. Devam etmek istiyor musun?', { title: 'Hesabı sil', ok: 'Devam' })) {
        return;
    }

    const confirmText = await showPrompt('Onaylamak için büyük harfle SİL yaz.', { title: 'Hesabı sil', ok: 'Hesabı Sil', danger: true });
    if (!confirmText || confirmText.trim().toLocaleUpperCase('tr-TR') !== 'SİL') {
        if (msgEl) msgEl.textContent = 'Hesap silme işlemi iptal edildi.';
        return;
    }

    if (btn) btn.disabled = true;
    if (msgEl) msgEl.textContent = 'Kimlik doğrulanıyor...';

    try {
        // 1. Re-authenticate first so deleteUser won't fail after data wipe
        const providers = (user.providerData || []).map(p => p.providerId);
        if (providers.includes('password') && user.email) {
            const pwd = await showPrompt('Güvenlik doğrulaması için mevcut şifreni gir.', { title: 'Şifreni doğrula', type: 'password' });
            if (!pwd) {
                if (msgEl) msgEl.textContent = 'Doğrulama iptal edildi.';
                return;
            }
            const cred = EmailAuthProvider.credential(user.email, pwd);
            await reauthenticateWithCredential(user, cred);
        } else if (providers.includes('google.com')) {
            await reauthenticateWithPopup(user, new GoogleAuthProvider());
        }

        // 2. Delete all user Firestore subcollections + root doc in 400-op batches
        if (msgEl) msgEl.textContent = 'Verilerin siliniyor...';
        const subcollections = [
            'profile', 'settings', 'summary', 'calorieLogs', 'foodLibrary', 'waterLogs',
            'finance_categories', 'finance_payment_methods', 'finance_transactions', 'finance_subscriptions', 'finance_budgets',
            'books', 'movies', 'shoppingList', 'splits', 'workout_logs',
            'stretch_sessions', 'exercise_progress', 'exerciseProgress', 'challenges',
            'meds_items', 'meds_logs', 'meds_symptoms', 'ai_notes', 'reminders', 'stretch_routines', 'games', 'reading', 'english',
            'body_logs', 'tasks', 'reading_days', 'finance_goals', 'quests', 'focus_sessions', 'food_portions', 'stash'
        ];

        const refsToDelete = [];
        const colSnaps = await Promise.all(
            subcollections.map(colName => getDocsFromServer(collection(db, 'users', currentUid, colName)))
        );
        colSnaps.forEach(snap => {
            snap.forEach(d => refsToDelete.push(d.ref));
        });
        refsToDelete.push(doc(db, 'users', currentUid));

        const CHUNK = 400;
        for (let i = 0; i < refsToDelete.length; i += CHUNK) {
            const batch = writeBatch(db);
            refsToDelete.slice(i, i + CHUNK).forEach(r => batch.delete(r));
            await batch.commit();
        }

        // 3. Clear push registrations on server (all devices of this user) & user-scoped localStorage entries
        await Promise.race([
            import('./push.js').then(m => m.unregisterAllPushOnDelete()).catch(() => {}),
            new Promise(done => setTimeout(done, 2000))
        ]);
        const uid = currentUid;
        await import('./reader-files.js').then(m => m.removeAllFiles(uid)).catch(() => {});     // bu cihazdaki kitap dosyaları
        // "uid" anahtarı kalır: çıkış algılanınca app.js sayfayı yenileyip onu da siler
        Object.keys(localStorage)
            .filter(k => (k.startsWith('miz_') || k.startsWith('lastActiveBookId_')) && k.includes(uid))
            .forEach(k => { try { localStorage.removeItem(k); } catch {} });

        // 4. Delete Firebase Auth account
        if (msgEl) msgEl.textContent = 'Hesap kapatılıyor...';
        await deleteUser(user);
    } catch (err) {
        console.error('Account deletion error:', err);
        if (err && (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential')) {
            if (msgEl) msgEl.textContent = 'Şifre hatalı. Hesap silinmedi.';
        } else if (err && err.code === 'auth/requires-recent-login') {
            if (msgEl) msgEl.textContent = 'Lütfen çıkış yapıp tekrar giriş yaptıktan sonra dene.';
        } else if (err && err.code === 'auth/popup-closed-by-user') {
            if (msgEl) msgEl.textContent = 'Google doğrulaması iptal edildi.';
        } else {
            if (msgEl) msgEl.textContent = 'Hesap silinirken bir hata oluştu.';
        }
    } finally {
        if (btn) btn.disabled = false;
    }
}
