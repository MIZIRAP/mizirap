import { db, auth } from "./firebase-config.js";
import { doc, setDoc, getDoc, getDocs, collection, query, orderBy, limit, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { updatePassword, EmailAuthProvider, GoogleAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup, updateProfile, deleteUser } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { CalculatorEngine } from './tools.js';
import { fetchSharedProfile, updateSharedProfile } from './sharedState.js';
import { formatLocalDateYMD } from './utils.js';

let currentUid = null;
let currentPhotoUrl = null;

export function initProfile(uid) {
    currentUid = uid;
    loadProfile();
    setupBackupEvents();
    loadProfileStreaks(uid);
}

async function loadProfile() {
    if (!currentUid) return;

    const nameEl = document.getElementById('profile-name');
    const emailEl = document.getElementById('profile-email');
    const dobEl = document.getElementById('profile-dob');

    // Set email from Auth
    if (auth.currentUser) {
        emailEl.textContent = auth.currentUser.email || "Anonim (E-posta yok)";
    }

    try {
        const data = await fetchSharedProfile(currentUid).catch(e => { console.error('DB Error:', e); alert('Veritabanı işlemi sırasında bir hata oluştu.'); throw e; });

        if (data && Object.keys(data).length > 0) {
            if (nameEl) nameEl.value = data.name || (auth.currentUser ? auth.currentUser.displayName : "") || "";
            if (dobEl) dobEl.value = data.dob || "";
            
            // Fiziksel Bilgiler
            if (document.getElementById('profile-height')) document.getElementById('profile-height').value = data.height || "";
            if (document.getElementById('profile-weight')) document.getElementById('profile-weight').value = data.weight || "";
            if (document.getElementById('profile-gender')) document.getElementById('profile-gender').value = data.gender || "m";
            if (document.getElementById('profile-activity')) document.getElementById('profile-activity').value = data.activity || "1.2";
            if (document.getElementById('profile-goal')) {
                let loadGoal = data.goal || "";
                if (loadGoal === 'lose') loadGoal = 'kilo_verme';
                if (loadGoal === 'maintain') loadGoal = 'koruma';
                if (loadGoal === 'gain') loadGoal = 'kilo_alma';
                document.getElementById('profile-goal').value = loadGoal;
            }
            if (document.getElementById('profile-neck')) document.getElementById('profile-neck').value = data.neck || "";
            if (document.getElementById('profile-waist')) document.getElementById('profile-waist').value = data.waist || "";
            if (document.getElementById('profile-hip')) document.getElementById('profile-hip').value = data.hip || "";
            if (document.getElementById('profile-wrist')) document.getElementById('profile-wrist').value = data.wrist || "";
            if (document.getElementById('profile-resting-hr')) document.getElementById('profile-resting-hr').value = data.restingHr || "";
            
            generateHealthSummary(data);

            if (data.photoUrl) {
                currentPhotoUrl = data.photoUrl;
                updateAllProfileImages(currentPhotoUrl);
            } else if (auth.currentUser && auth.currentUser.photoURL) {
                currentPhotoUrl = auth.currentUser.photoURL;
                updateAllProfileImages(currentPhotoUrl);
            }
        } else {
            // Default to Auth display name if profile doc doesn't exist
            if (nameEl) nameEl.value = (auth.currentUser ? auth.currentUser.displayName : "") || "";
            if (auth.currentUser && auth.currentUser.photoURL) {
                currentPhotoUrl = auth.currentUser.photoURL;
                updateAllProfileImages(currentPhotoUrl);
            }
        }
    } catch (err) {
        console.error("Error loading profile:", err);
    }
}


function updateAllProfileImages(url) {
    const defaultUrl = "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";
    document.querySelectorAll('.user-profile-img').forEach(img => {
        img.src = url || defaultUrl;
    });
}

function setupProfileEvents() {
    const photoInput = document.getElementById('profile-photo-input');
    if (photoInput) {
        photoInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;

            // 1. Validation (size & type)
            if (!file.type.startsWith('image/')) {
                alert('Lütfen geçerli bir resim dosyası seçin.');
                return;
            }
            if (file.size > 5 * 1024 * 1024) { // 5MB
                alert('Dosya boyutu 5MB\'dan küçük olmalıdır.');
                return;
            }

            if (!currentUid) {
                alert('Oturum açmadınız.');
                return;
            }

            // 2. Loading UI
            const loadingOverlay = document.createElement('div');
            loadingOverlay.className = "absolute inset-0 bg-background shadow-neo/70 flex flex-col items-center justify-center z-10 backdrop-blur-sm rounded-full";
            loadingOverlay.innerHTML = `
                <div class="animate-spin rounded-full h-6 w-6 border-2 border-primary border-t-transparent mb-1"></div>
                <span class="text-label-sm font-medium text-neon-blue">Yükleniyor</span>
            `;
            const wrapper = photoInput.closest('.relative') || photoInput.parentElement;
            if(wrapper) wrapper.appendChild(loadingOverlay);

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

                currentPhotoUrl = base64Url;

                const updates = { photoUrl: currentPhotoUrl, updatedAt: new Date() };
                await setDoc(doc(db, "users", currentUid, "profile", "data"), updates, { merge: true });
                updateSharedProfile(updates);

                // 5. Update Auth
                if (auth.currentUser) {
                    await updateProfile(auth.currentUser, {
                        photoURL: currentPhotoUrl
                    });
                }

                // 6. Update UI
                updateAllProfileImages(currentPhotoUrl);

            } catch (err) {
                console.error('Fotoğraf yükleme hatası:', err);
                alert('Fotoğraf yüklenirken bir hata oluştu: ' + err.message);
            } finally {
                if(wrapper && loadingOverlay.parentNode === wrapper) {
                    wrapper.removeChild(loadingOverlay);
                }
                // Reset input
                photoInput.value = '';
            }
        });
    }

    const saveBtn = document.getElementById('profile-save-btn');

    if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
            if (!currentUid) return;

            const nameEl = document.getElementById('profile-name');
            const bioEl = document.getElementById('profile-bio');
            const dobEl = document.getElementById('profile-dob');

            const originalText = saveBtn.innerHTML;
            saveBtn.innerHTML = 'Kaydediliyor...';
            saveBtn.disabled = true;

            try {

                const updates = {
                    name: nameEl.value.trim(),
                    bio: bioEl.value.trim(),
                    dob: dobEl.value.trim(),
                    height: Number(document.getElementById('profile-height').value) || 0,
                    weight: Number(document.getElementById('profile-weight').value) || 0,
                    gender: document.getElementById('profile-gender').value,
                    activity: document.getElementById('profile-activity').value,
                    neck: Number(document.getElementById('profile-neck').value) || 0,
                    waist: Number(document.getElementById('profile-waist').value) || 0,
                    hip: Number(document.getElementById('profile-hip').value) || 0,
                    wrist: Number(document.getElementById('profile-wrist').value) || 0,
                    restingHr: Number(document.getElementById('profile-resting-hr').value) || 0,
                    photoUrl: currentPhotoUrl,
                    updatedAt: new Date()
                };
                await setDoc(doc(db, "users", currentUid, "profile", "data"), updates, { merge: true });
                updateSharedProfile(updates);

                generateHealthSummary({
                    height: Number(document.getElementById('profile-height').value) || 0,
                    weight: Number(document.getElementById('profile-weight').value) || 0,
                    gender: document.getElementById('profile-gender').value,
                    activity: document.getElementById('profile-activity').value,
                    neck: Number(document.getElementById('profile-neck').value) || 0,
                    waist: Number(document.getElementById('profile-waist').value) || 0,
                    hip: Number(document.getElementById('profile-hip').value) || 0,
                    wrist: Number(document.getElementById('profile-wrist').value) || 0,
                    restingHr: Number(document.getElementById('profile-resting-hr').value) || 0,
                    dob: dobEl.value.trim()
                });

                saveBtn.innerHTML = `<span class="material-symbols-rounded" style="font-variation-settings: 'FILL' 1;">check_circle</span> Kaydedildi!`;
                saveBtn.classList.add("bg-gradient-to-r from-neon-purple to-neon-blue-container", "text-white-container");

                setTimeout(() => {
                    saveBtn.innerHTML = originalText;
                    saveBtn.classList.remove("bg-gradient-to-r from-neon-purple to-neon-blue-container", "text-white-container");
                    saveBtn.disabled = false;
                }, 2000);
            } catch (err) {
                console.error("Error saving profile:", err);
                alert("Kaydedilirken hata oluştu.");
                saveBtn.innerHTML = originalText;
                saveBtn.disabled = false;
            }
        });
    }

    // Autosave Setup
    const fields = ['profile-name', 'profile-dob', 'profile-height', 'profile-weight', 'profile-gender', 'profile-activity', 'profile-goal', 'profile-neck', 'profile-waist', 'profile-hip', 'profile-wrist', 'profile-resting-hr'];
    
    let autoSaveTimeout = null;

    fields.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('change', autoSaveProfile);
            if(el.tagName === 'INPUT') {
                el.addEventListener('blur', autoSaveProfile);
                el.addEventListener('input', () => {
                    clearTimeout(autoSaveTimeout);
                    autoSaveTimeout = setTimeout(() => {
                        autoSaveProfile();
                    }, 1000); // 1 saniye bekle ve kaydet
                });
            }
        }
    });

    function validateProfileField(id, val, min, max) {
        const errorEl = document.getElementById(`${id}-error`);
        if (val === 0) { 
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

    function validateProfileGoal(val) {
        const errorEl = document.getElementById('profile-goal-error');
        if (!val) { // Boş bırakıldı veya geçersiz
            if (errorEl) errorEl.classList.remove('hidden');
            return false;
        }
        if (errorEl) errorEl.classList.add('hidden');
        return true;
    }

    async function autoSaveProfile() {
        if (!currentUid) return;
        const nameEl = document.getElementById('profile-name');
        const dobEl = document.getElementById('profile-dob');
        
        const h = Number(document.getElementById('profile-height')?.value) || 0;
        const w = Number(document.getElementById('profile-weight')?.value) || 0;
        const n = Number(document.getElementById('profile-neck')?.value) || 0;
        const wa = Number(document.getElementById('profile-waist')?.value) || 0;
        const hi = Number(document.getElementById('profile-hip')?.value) || 0;
        const wr = Number(document.getElementById('profile-wrist')?.value) || 0;
        const rhr = Number(document.getElementById('profile-resting-hr')?.value) || 0;

        const vH = validateProfileField('profile-height', h, 100, 250);
        const vW = validateProfileField('profile-weight', w, 30, 300);
        const vN = validateProfileField('profile-neck', n, 20, 60);
        const vWa = validateProfileField('profile-waist', wa, 40, 200);
        const vHi = validateProfileField('profile-hip', hi, 40, 200);
        const vWr = validateProfileField('profile-wrist', wr, 10, 25);
        const vRhr = validateProfileField('profile-resting-hr', rhr, 30, 200);

        const goalVal = document.getElementById('profile-goal')?.value || '';
        const vGoal = validateProfileGoal(goalVal);

        const allValid = vH && vW && vN && vWa && vHi && vWr && vRhr && vGoal;

        try {
            if (allValid) {
                const updates = {
                    name: nameEl ? nameEl.value.trim() : '',
                    dob: dobEl ? dobEl.value.trim() : '',
                    height: h,
                    weight: w,
                    gender: document.getElementById('profile-gender')?.value || 'm',
                    activity: document.getElementById('profile-activity')?.value || '1.2',
                    goal: goalVal,
                    neck: n,
                    waist: wa,
                    hip: hi,
                    wrist: wr,
                    restingHr: rhr,
                    photoUrl: currentPhotoUrl,
                    updatedAt: new Date()
                };
                await setDoc(doc(db, "users", currentUid, "profile", "data"), updates, { merge: true });
                updateSharedProfile(updates);
            }

            generateHealthSummary({
                height: vH ? h : 0,
                weight: vW ? w : 0,
                gender: document.getElementById('profile-gender')?.value || 'm',
                activity: document.getElementById('profile-activity')?.value || '1.2',
                goal: vGoal ? goalVal : '',
                neck: vN ? n : 0,
                waist: vWa ? wa : 0,
                hip: vHi ? hi : 0,
                wrist: vWr ? wr : 0,
                restingHr: vRhr ? rhr : 0,
                dob: dobEl ? dobEl.value.trim() : ''
            });
        } catch (err) {
            console.error("Auto-save failed:", err);
        }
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
                msgEl.textContent = "Lütfen tüm alanları doldurun.";
                msgEl.classList.add("text-error");
                return;
            }

            if (newPassword !== confirmPassword) {
                msgEl.textContent = "Yeni şifreler eşleşmiyor.";
                msgEl.classList.add("text-error");
                return;
            }

            if (newPassword.length < 6) {
                msgEl.textContent = "Şifre en az 6 karakter olmalıdır.";
                msgEl.classList.add("text-error");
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

                msgEl.textContent = "Şifreniz başarıyla güncellendi.";
                msgEl.classList.add("text-neon-blue");

                // Clear fields
                document.getElementById('profile-current-password').value = "";
                document.getElementById('profile-new-password').value = "";
                document.getElementById('profile-confirm-password').value = "";

            } catch (err) {
                console.error("Password update error:", err);
                msgEl.classList.add("text-error");
                if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
                    msgEl.textContent = "Mevcut şifre hatalı.";
                } else if (err.code === 'auth/too-many-requests') {
                    msgEl.textContent = "Çok fazla deneme yaptınız, lütfen daha sonra tekrar deneyin.";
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
    
    updateAllProfileImages(null);
    
    const nameEl = document.getElementById('profile-name');
    const emailEl = document.getElementById('profile-email');
    const bioEl = document.getElementById('profile-bio');
    const dobEl = document.getElementById('profile-dob');
    
    if (nameEl) nameEl.value = "";
    if (emailEl) emailEl.textContent = "";
    if (bioEl) bioEl.value = "";
    if (dobEl) dobEl.value = "";
    
    if (document.getElementById('profile-height')) document.getElementById('profile-height').value = "";
    if (document.getElementById('profile-weight')) document.getElementById('profile-weight').value = "";
    if (document.getElementById('profile-gender')) document.getElementById('profile-gender').value = "m";
    if (document.getElementById('profile-activity')) document.getElementById('profile-activity').value = "1.2";
    if (document.getElementById('profile-goal')) document.getElementById('profile-goal').value = "kilo_verme";
    if (document.getElementById('profile-neck')) document.getElementById('profile-neck').value = "";
    if (document.getElementById('profile-waist')) document.getElementById('profile-waist').value = "";
    if (document.getElementById('profile-hip')) document.getElementById('profile-hip').value = "";
    if (document.getElementById('profile-wrist')) document.getElementById('profile-wrist').value = "";
    if (document.getElementById('profile-resting-hr')) document.getElementById('profile-resting-hr').value = "";

    generateHealthSummary({});
    
    const dsName = document.getElementById("dashboard-user-name");
    if(dsName) dsName.textContent = "";
}

export function generateHealthSummary(data) {
    const gridEl = document.getElementById('profile-health-summary-grid');
    
    if (!data.weight || !data.height || !data.goal) {
        if (gridEl) {
            gridEl.innerHTML = `<div class="col-span-2 text-center p-4 bg-surface-variant/20 shadow-neo-inset rounded-2xl cursor-pointer hover:bg-surface-variant/30 transition-colors" onclick="document.getElementById('profile-height').scrollIntoView({behavior: 'smooth', block: 'center'}); setTimeout(() => { const h = document.getElementById('profile-height'); const w = document.getElementById('profile-weight'); const g = document.getElementById('profile-goal'); if (!h.value) h.focus(); else if (!w.value) w.focus(); else if (!g.value) g.focus(); }, 300);"><span class="text-sm font-semibold text-neon-blue">Sağlık özetini görmek için Boy, Kilo ve Hedefini gir →</span></div>`;
        }
        return;
    }

    if (gridEl && gridEl.children.length === 1) {
        gridEl.innerHTML = `
            <div class="grid grid-cols-2 gap-4">
                <div class="flex flex-col gap-1 p-3 rounded-2xl bg-surface-variant/20 shadow-neo-inset">
                    <span class="text-xs text-on-surface-variant uppercase tracking-wider font-semibold">Hedef Kalori</span>
                    <span id="summary-calorie" class="text-lg font-bold text-neon-blue">-- kcal</span>
                    <span id="summary-goal-text" class="text-[10px] text-on-surface-variant font-medium mt-auto"></span>
                </div>
                <div class="flex flex-col gap-1 p-3 rounded-2xl bg-surface-variant/20 shadow-neo-inset">
                    <span class="text-xs text-on-surface-variant uppercase tracking-wider font-semibold">Su İhtiyacı</span>
                    <span id="summary-water" class="text-lg font-bold text-neon-blue">-- L</span>
                </div>
                <div class="flex flex-col gap-1 p-3 rounded-2xl bg-surface-variant/20 shadow-neo-inset">
                    <span class="text-xs text-on-surface-variant uppercase tracking-wider font-semibold">VKİ</span>
                    <span id="summary-bmi" class="text-lg font-bold text-on-surface">--</span>
                </div>
                <div class="flex flex-col gap-1 p-3 rounded-2xl bg-surface-variant/20 shadow-neo-inset">
                    <span class="text-xs text-on-surface-variant uppercase tracking-wider font-semibold">Vücut Tipi</span>
                    <span id="summary-bodytype" class="text-lg font-bold text-neon-purple cursor-pointer transition-colors hover:text-neon-blue" onclick="document.getElementById('profile-detailed-content').classList.remove('hidden'); document.getElementById('profile-detailed-icon').innerText='expand_less'; document.getElementById('profile-wrist').focus();">--</span>
                </div>
            </div>
            <div class="flex flex-col gap-2 p-3 rounded-2xl bg-surface-variant/20 shadow-neo-inset">
                <span class="text-xs text-on-surface-variant uppercase tracking-wider font-semibold">Günlük Makrolar</span>
                <div class="flex items-center justify-between mt-1">
                    <div class="flex flex-col items-center flex-1">
                        <span class="text-sm font-bold text-neon-blue" id="summary-carb">-- g</span>
                        <span class="text-[10px] text-on-surface-variant uppercase font-medium mt-1">Karb</span>
                    </div>
                    <div class="w-px h-6 bg-outline-variant/30"></div>
                    <div class="flex flex-col items-center flex-1">
                        <span class="text-sm font-bold text-neon-blue" id="summary-protein">-- g</span>
                        <span class="text-[10px] text-on-surface-variant uppercase font-medium mt-1">Pro</span>
                    </div>
                    <div class="w-px h-6 bg-outline-variant/30"></div>
                    <div class="flex flex-col items-center flex-1">
                        <span class="text-sm font-bold text-neon-blue" id="summary-fat">-- g</span>
                        <span class="text-[10px] text-on-surface-variant uppercase font-medium mt-1">Yağ</span>
                    </div>
                </div>
            </div>
        `;
    }

    const defaultAge = 25;
    let age = defaultAge;
    if (data.dob) {
        const parts = data.dob.split('.');
        if (parts.length === 3) {
            age = new Date().getFullYear() - parseInt(parts[2], 10);
            if(isNaN(age)) age = defaultAge;
        } else {
            const dateObj = new Date(data.dob);
            if(!isNaN(dateObj.getTime())) {
                 age = new Date().getFullYear() - dateObj.getFullYear();
            }
        }
    }
    
    // TDEE & Hedef Kalori
    const tdeeResult = CalculatorEngine.calculateTDEE(data.weight, data.height, age, data.gender, parseFloat(data.activity || "1.2"));
    const calResult = CalculatorEngine.calculateCalorie(tdeeResult.value, data.goal);
    
    if (document.getElementById('summary-calorie')) document.getElementById('summary-calorie').textContent = `${calResult.value} kcal`;
    if (document.getElementById('summary-goal-text')) {
        let goalText = (data.goal === 'kilo_verme' || data.goal === 'lose') ? '(Kilo Verme Hedefi)' : ((data.goal === 'kilo_alma' || data.goal === 'gain') ? '(Kilo Alma Hedefi)' : '(Koruma Hedefi)');
        document.getElementById('summary-goal-text').textContent = goalText;
    }
    
    // Su & BMI & Body Type
    const waterResult = CalculatorEngine.calculateWater(data.weight, 0);
    if (document.getElementById('summary-water')) document.getElementById('summary-water').textContent = `${waterResult.value} L`;
    
    const bmiResult = CalculatorEngine.calculateBMI(data.weight, data.height);
    if (document.getElementById('summary-bmi')) document.getElementById('summary-bmi').textContent = `${bmiResult.value} (${bmiResult.text})`;

    if (!data.wrist) {
        if (document.getElementById('summary-bodytype')) {
            document.getElementById('summary-bodytype').innerHTML = `<span class="text-sm text-outline cursor-pointer hover:text-neon-blue transition-colors" onclick="document.getElementById('profile-detailed-content').classList.remove('hidden'); document.getElementById('profile-detailed-icon').innerText='expand_less'; document.getElementById('profile-wrist').focus();">Bilek ölçünü gir →</span>`;
        }
    } else {
        const bodyTypeResult = CalculatorEngine.calculateBodyType(data.wrist, data.height, data.gender);
        if (document.getElementById('summary-bodytype')) document.getElementById('summary-bodytype').textContent = bodyTypeResult.value;
    }

    // Makrolar
    CalculatorEngine.calculateProtein(data.weight, data.goal, parseFloat(data.activity || "1.2")); // internal state'i günceller
    const macroResult = CalculatorEngine.calculateMacro(calResult.value, data.weight);
    
    if (macroResult.raw) {
        if (document.getElementById('summary-carb')) document.getElementById('summary-carb').textContent = `${macroResult.raw.c}g`;
        if (document.getElementById('summary-protein')) document.getElementById('summary-protein').textContent = `${macroResult.raw.p}g`;
        if (document.getElementById('summary-fat')) document.getElementById('summary-fat').textContent = `${macroResult.raw.f}g`;
    }
}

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
        const dayStrs = [];
        for (let i = 0; i < 14; i++) {
            const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
            dayStrs.push(formatLocalDateYMD(d));
        }

        const [summarySnaps, workoutSnap, challengeSnap] = await Promise.all([
            Promise.all(dayStrs.map(ds => getDoc(doc(db, "users", uid, "summary", `daily-${ds}`)).catch(() => null))),
            getDocs(query(collection(db, "users", uid, "workout_logs"), orderBy("dateStr", "desc"), limit(20))).catch(() => null),
            getDocs(collection(db, "users", uid, "challenges")).catch(() => null)
        ]);

        const calFlags = [];
        const waterFlags = [];
        summarySnaps.forEach(snap => {
            if (!snap || !snap.exists()) {
                calFlags.push(false);
                waterFlags.push(false);
                return;
            }
            const d = snap.data();
            const cal = Number(d.caloriesConsumed || d.consumedCalories || 0);
            const calGoal = Number(d.caloriesGoal || 2000);
            const w = Number(d.waterAmount || 0);
            const wGoal = Number(d.waterGoal || 2000);

            calFlags.push(cal > 0 && calGoal > 0 && cal >= calGoal * 0.70 && cal <= calGoal * 1.15);
            waterFlags.push(w > 0 && wGoal > 0 && w >= wGoal * 0.90);
        });

        const workoutDates = new Set();
        if (workoutSnap) {
            workoutSnap.forEach(d => {
                const ds = d.data().dateStr;
                if (ds) workoutDates.add(ds);
            });
        }
        if (challengeSnap) {
            challengeSnap.forEach(d => {
                const hist = d.data().history;
                if (Array.isArray(hist)) {
                    hist.forEach(h => { if (h && h.dateStr) workoutDates.add(h.dateStr); });
                }
            });
        }
        const workoutFlags = dayStrs.map(ds => workoutDates.has(ds));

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
        const collectionNames = [
            'splits', 'challenges', 'books', 'movies', 'shoppingList',
            'finance_categories', 'finance_payment_methods', 'finance_subscriptions'
        ];
        const [profileSnap, waterSetSnap, calSetSnap, txSnap, ...colSnaps] = await Promise.all([
            getDoc(doc(db, 'users', currentUid, 'profile', 'data')).catch(() => null),
            getDoc(doc(db, 'users', currentUid, 'settings', 'water')).catch(() => null),
            getDoc(doc(db, 'users', currentUid, 'settings', 'calories')).catch(() => null),
            getDocs(query(collection(db, 'users', currentUid, 'finance_transactions'), orderBy('dateStr', 'desc'), limit(500))).catch(() => null),
            ...collectionNames.map(c => getDocs(collection(db, 'users', currentUid, c)).catch(() => null))
        ]);

        const payload = {
            app: 'MIZIRAP',
            version: 1,
            exportedAt: new Date().toISOString(),
            docs: {
                'profile/data': profileSnap && profileSnap.exists() ? serializeDocData(profileSnap.data()) : null,
                'settings/water': waterSetSnap && waterSetSnap.exists() ? serializeDocData(waterSetSnap.data()) : null,
                'settings/calories': calSetSnap && calSetSnap.exists() ? serializeDocData(calSetSnap.data()) : null
            },
            collections: {}
        };

        collectionNames.forEach((name, idx) => {
            const snap = colSnaps[idx];
            payload.collections[name] = {};
            if (snap) {
                snap.forEach(d => { payload.collections[name][d.id] = serializeDocData(d.data()); });
            }
        });

        payload.collections.finance_transactions = {};
        if (txSnap) {
            txSnap.forEach(d => { payload.collections.finance_transactions[d.id] = serializeDocData(d.data()); });
        }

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
    } catch (err) {
        console.error('JSON export error:', err);
        if (msgEl) msgEl.textContent = 'Yedek oluşturulurken hata oluştu.';
    } finally {
        if (exportBtn) exportBtn.disabled = false;
    }
}

async function importUserDataJson(file) {
    if (!currentUid || !file) return;
    const msgEl = document.getElementById('profile-backup-msg');
    if (file.size > 10 * 1024 * 1024) {
        alert('Dosya boyutu 10MB sınırını aşıyor.');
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

    if (!confirm('Yedekteki veriler hesabınıza birleştirilerek (merge) geri yüklenecek. Devam edilsin mi?')) {
        return;
    }

    const allowedCols = new Set([
        'splits', 'challenges', 'books', 'movies', 'shoppingList',
        'finance_categories', 'finance_payment_methods', 'finance_subscriptions', 'finance_transactions'
    ]);

    const ops = [];
    if (parsed.docs && typeof parsed.docs === 'object') {
        ['profile/data', 'settings/water', 'settings/calories'].forEach(pathKey => {
            const val = parsed.docs[pathKey];
            if (val && typeof val === 'object') {
                const [colName, docId] = pathKey.split('/');
                const clean = { ...val };
                delete clean.geminiApiKey;
                delete clean.collectApiKey;
                ops.push({ ref: doc(db, 'users', currentUid, colName, docId), data: clean });
            }
        });
    }

    for (const [colName, docsObj] of Object.entries(parsed.collections)) {
        if (!allowedCols.has(colName) || !docsObj || typeof docsObj !== 'object') continue;
        for (const [docId, docData] of Object.entries(docsObj)) {
            if (!docId || !docData || typeof docData !== 'object') continue;
            ops.push({ ref: doc(db, 'users', currentUid, colName, docId), data: docData });
        }
    }

    if (ops.length === 0) {
        if (msgEl) msgEl.textContent = 'Yedekte geri yüklenecek kayıt bulunamadı.';
        return;
    }

    if (msgEl) msgEl.textContent = `Geri yükleniyor (${ops.length} kayıt)...`;
    try {
        const CHUNK = 400;
        for (let i = 0; i < ops.length; i += CHUNK) {
            const batch = writeBatch(db);
            ops.slice(i, i + CHUNK).forEach(op => batch.set(op.ref, op.data, { merge: true }));
            await batch.commit();
        }
        if (msgEl) msgEl.textContent = `${ops.length} kayıt başarıyla geri yüklendi. Sayfayı yenileyebilirsiniz.`;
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

    if (!confirm('Hesabınız ve tüm kişisel verileriniz (profil, finans, kalori, su, antrenman, kitap, film) KALICI olarak silinecek. Bu işlem geri alınamaz. Devam etmek istiyor musunuz?')) {
        return;
    }

    const confirmText = prompt('Onaylamak için büyük harfle SİL yazın:');
    if (!confirmText || confirmText.trim().toUpperCase() !== 'SİL') {
        if (msgEl) msgEl.textContent = 'Hesap silme işlemi iptal edildi.';
        return;
    }

    if (btn) btn.disabled = true;
    if (msgEl) msgEl.textContent = 'Kimlik doğrulanıyor...';

    try {
        // 1. Re-authenticate first so deleteUser won't fail after data wipe
        const providers = (user.providerData || []).map(p => p.providerId);
        if (providers.includes('password') && user.email) {
            const pwd = prompt('Güvenlik doğrulaması için mevcut şifrenizi girin:');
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
        if (msgEl) msgEl.textContent = 'Verileriniz siliniyor...';
        const subcollections = [
            'profile', 'settings', 'summary', 'calorieLogs', 'foodLibrary', 'waterLogs',
            'finance_categories', 'finance_payment_methods', 'finance_transactions', 'finance_subscriptions',
            'books', 'movies', 'shoppingList', 'splits', 'workout_logs',
            'stretch_sessions', 'exercise_progress', 'challenges'
        ];

        const refsToDelete = [];
        const colSnaps = await Promise.all(
            subcollections.map(colName => getDocs(collection(db, 'users', currentUid, colName)).catch(() => null))
        );
        colSnaps.forEach(snap => {
            if (snap) snap.forEach(d => refsToDelete.push(d.ref));
        });
        refsToDelete.push(doc(db, 'users', currentUid));

        const CHUNK = 400;
        for (let i = 0; i < refsToDelete.length; i += CHUNK) {
            const batch = writeBatch(db);
            refsToDelete.slice(i, i + CHUNK).forEach(r => batch.delete(r));
            await batch.commit();
        }

        // 3. Clear user-scoped localStorage entries
        const uid = currentUid;
        ['uid', `miz_ai_chat_${uid}`, `miz_activeSplit_${uid}`, `miz_activeDay_${uid}`, `miz_fav_exercises_${uid}`, `lastActiveBookId_${uid}`]
            .forEach(k => { try { localStorage.removeItem(k); } catch {} });

        // 4. Delete Firebase Auth account
        if (msgEl) msgEl.textContent = 'Hesap kapatılıyor...';
        await deleteUser(user);
    } catch (err) {
        console.error('Account deletion error:', err);
        if (err && (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential')) {
            if (msgEl) msgEl.textContent = 'Şifre hatalı. Hesap silinmedi.';
        } else if (err && err.code === 'auth/requires-recent-login') {
            if (msgEl) msgEl.textContent = 'Lütfen çıkış yapıp tekrar giriş yaptıktan sonra deneyin.';
        } else if (err && err.code === 'auth/popup-closed-by-user') {
            if (msgEl) msgEl.textContent = 'Google doğrulaması iptal edildi.';
        } else {
            if (msgEl) msgEl.textContent = 'Hesap silinirken bir hata oluştu.';
        }
    } finally {
        if (btn) btn.disabled = false;
    }
}
