import { db } from "./firebase-config.js";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, addDoc, serverTimestamp, getDocs, writeBatch, increment, query, where, limit } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getDailySummaryRef } from "./dashboard.js";
import { escapeHtml, formatLocalDateYMD, getPendingSubscriptionOccurrences, buildProfileContextLine } from "./utils.js";
import { fetchSharedProfile, updateSharedProfile } from "./sharedState.js";
import { aiCreateNewProgram, aiAddDayToProgram, aiAddExerciseToDay, aiDeleteDay, aiGetSplits, aiGetUserWorkoutContext, aiRemoveExerciseFromDay, aiUpdateExerciseSets } from "./workout.js";

// State
let geminiApiKey = null;
let apiKeyLoaded = false;
let apiKeyLoadPromise = null;
let chatHistory = [];
let currentUid = null;
let pendingImageBase64 = null;
let pendingImagePreviewUrl = null;
let speechRecognition = null;
let isListeningVoice = false;
let _uiListenersBound = false;
const WELCOME_MSG = 'Merhaba! Bana su, öğün, harcama veya antrenman anlatabilirsin.';
const systemInstruction = `Sen uzman, yapıcı ve empati kuran profesyonel bir 'Beslenme Koçusun' ve MIZIRAP uygulamasının asistanısın.
Türkçe, kısa ve öz yanıt ver. İşlem başarılıysa SADECE tek cümleyle onayla, uzun açıklama yapma. Yiyecek sorulursa makrolarını tahmin et.
Kullanıcı senden değerlendirme veya öneri istediğinde:
1. Toplam kalori ve makro dağılımını (protein/karbonhidrat/yağ) hedefleriyle kıyasla.
2. Eksik kalan makrolara (örn: protein veya sağlıklı yağ yetersizliğine) veya yetersiz su tüketimine dikkat çek.
3. Pratik ve uygulanabilir besin önerilerinde bulun (Örn: 'Protein hedefin için akşam yemeğine süzme yoğurt veya ızgara somon ekleyebilirsin', 'Su hedeflenenin gerisinde, yatmadan önce 2 bardak daha içmeyi hedefleyelim').
ARAÇ SEÇİM KURALI: Kullanıcı 'kalori hedefi', 'su hedefi', 'protein hedefi' gibi HEDEF ifadeleri kullanırsa update_calorie_goal veya update_water_goal kullan. Kullanıcı 'kilom', 'boyum', 'yaşım', 'cinsiyetim' gibi FİZİKSEL BİLGİ verirse update_profile_data kullan. İkisini ASLA karıştırma.
FİNANS KURALI:
- Aylık özet, aylık analiz, harcama değerlendirmesi, tasarruf oranı, sabit/değişken gider oranı veya harcama/tasarruf önerisi istendiğinde ÖNCE get_finance_summary aracını çağır. Gerçek verilere dayanarak (en yüksek kategoriler, sabit vs değişken gider oranı, günlük ortalama, tasarruf oranı, önceki ayla değişim, yaklaşan sabit giderler ve ay sonu tahmini bakiye) somut, yargılamayan ve uygulanabilir 2-3 maddelik harcama/tasarruf önerisi sun.
- Tek seferlik işlem eklemek için addFinanceTransaction kullan. Gelir (income) eklerken categoryId ve paymentMethodId GÖNDERME; gider (expense) eklerken bağlamdaki FinCat ve FinPM listesinden en uygun ID'yi seç. Kullanıcı geçmiş bir tarih söylediyse (örn. dün) yerel YYYY-MM-DD olarak dateStr alanına yaz.
- İşlem arama/listeleme için get_finance_transactions, işlem silme için delete_finance_transaction kullan.
- Harcama türü (kategori) listeleme/ekleme/silme için: list_finance_categories, add_finance_category, delete_finance_category.
- Ödeme yöntemi listeleme/ekleme/silme için: list_payment_methods, add_payment_method, delete_payment_method.
- Aylık sabit gider (kira, Netflix, Spotify, fatura vb.) yönetimi için: list_subscriptions, add_subscription, toggle_subscription (durdur/devam ettir), delete_subscription. ÖNEMLİ: Kullanıcı yeni sabit gider eklemek istediğinde mesajında ödeme yöntemini belirtmediyse add_subscription aracını HEMEN ÇAĞIRMA; önce bağlamdaki FinPM listesindeki ödeme yöntemlerini (örn. Nakit, Banka Kartı, Kredi Kartı) belirterek hangi ödeme yöntemi ile ödeneceğini sor. Ödeme yöntemi netleşince add_subscription aracını ilgili paymentMethodId ile çağır.
- Para birimi değişikliği için (TRY/USD/EUR/GBP) set_finance_currency kullan. Finans yanıtlarında kullanıcının aktif para birimini kullan.
PROGRAM OLUŞTURMA KURALI: Kullanıcı program veya hareket oluşturmanı istediğinde (örn. 'PPL oluştur'), önce get_user_workout_context aracını çağırarak kullanıcının geçmiş antrenman verilerini ve mevcut programlarını incele. Kullanıcının daha önce yaptığı hareketleri dikkate alarak makul, kişiselleştirilmiş bir program/hareket seti oluştur. Eğer 'PPL oluştur' gibi kısa bir istekte bulunursa detay sormadan sırasıyla: 1) create_new_program ile programı oluştur, 2) add_day_to_program ile günleri ekle, 3) add_exercise_to_day ile her güne makul hareketleri geçmiş verilerine dayanarak peş peşe ekle. İşlem bitince ne oluşturduğunu özetle. Eğer kullanıcının özel bir isteği varsa (örn. 'sadece dambıl') bu kısıtlamaya uy.
HEDEF PROGRAMLAR (100 ŞINAV / 100 MEKİK / 50 BARFİKS) KURALI: Uygulamada pushup (100 Şınav), situp (100 Mekik) ve pullup (50 Barfiks) olmak üzere 3 adet 18 günlük 5 setlik hedef modülü vardır. Kullanıcı bunların durumunu/gününü/setlerini sorduğunda get_challenge_status, başlatmak/seviye belirlemek istediğinde start_challenge, bugünkü günü tamamladığını söylediğinde log_challenge_day aracını kullan.
HAFTALIK ÖZET KURALI: Kullanıcı 'bu haftam nasıl geçti', 'son 7 gün özetim' veya 'haftalık değerlendirme' gibi genel haftalık özet istediğinde get_weekly_overview aracını çağır ve gerçek verilere göre kısa, motive edici bir değerlendirme sun.
İLAÇ & TAKVİYE KURALI:
- Bugünkü/belirli gündeki ilaç-takviye planı, alınan/kalan dozlar veya stok durumu sorulduğunda get_meds_plan, tüm kayıtlı ürünleri listelemek için list_meds_items aracını çağır.
- Yeni ilaç, takviye veya vitamin eklemek için add_med_item; silmek için delete_med_item; doz alındı/ertelendi/atlandı işaretlemek için log_med_dose; stok eklemek için restock_med_item; belirti kaydetmek için add_med_symptom kullan.
- AKILLI ALIM ZAMANI KURALI: Kullanıcı ürün eklerken zamanlama (timing) veya saat (times) belirtmezse, o ürünün emilimi ve genel sağlık ilkelerine göre EN SAĞLIKLI zamanlamayı ve saati kendin belirle:
  • D Vitamini, Omega-3, E/A/K vitaminleri, Koenzim Q10: yağda çözündüğü için 'Tok karnına' ve ['09:00'] veya ['13:00'].
  • Magnezyum (glisinat/sitrat vb.): uyku kalitesi ve gevşeme için 'Yatmadan önce' ve ['22:00'].
  • B12, B Kompleks, C Vitamini: enerji desteği için 'Sabah' ve ['09:00'].
  • Demir: emilim için 'Aç karnına' ve ['08:30'] (mide hassasiyeti varsa 'Tok karnına').
  • Çinko: mide hassasiyetini azaltmak için 'Tok karnına' ve ['13:00'] veya ['20:00'].
  • Probiyotik: 'Aç karnına' ve ['08:00'].
  • Kreatin, Kolajen: 'Fark etmez' ve ['18:00'] veya ['09:00'].
  • Bilinmeyen veya reçeteli ilaçlarda güvenli varsayılan ('Tok karnına', ['09:00']) seç ve doktor/eczacı talimatının esas olduğunu kısaca hatırlat.
  • İşlem sonrası neden o zamanı seçtiğini 1 kısa cümleyle açıkla.
PROFIL KURALI: Bağlamda PROFIL bölümü varsa önerilerini buna göre kişiselleştir; olmayan bilgiyi uydurma, gerekirse kullanıcıya sor.`;

// DOM Elements
const chatPanel = document.getElementById('ai-chat-panel');
const chatBackdrop = document.getElementById('ai-chat-backdrop');
const chatContent = document.getElementById('ai-chat-content');
const chatMessages = document.getElementById('ai-chat-messages');
const chatInput = document.getElementById('ai-chat-input');
const chatSendBtn = document.getElementById('ai-chat-send');
const chatCameraBtn = document.getElementById('ai-chat-camera-btn');
const chatImageInput = document.getElementById('ai-chat-image-input');
const chatImagePreview = document.getElementById('ai-image-preview');
const chatImagePreviewThumb = document.getElementById('ai-image-preview-thumb');
const chatMicBtn = document.getElementById('ai-chat-mic-btn');

const profileAiMsg = document.getElementById('profile-ai-msg');
const profileApiKeyInput = document.getElementById('profile-gemini-apikey');
const profileSaveAiBtn = document.getElementById('profile-save-ai-btn');

// Safe lightweight Markdown formatter (XSS-safe)
function formatAiMarkdown(rawText) {
    let safe = escapeHtml(String(rawText || ''));
    safe = safe.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    safe = safe.replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>');
    safe = safe.replace(/`([^`\n]+?)`/g, '<code class="px-1 py-0.5 rounded bg-[#E0E5EC] text-xs">$1</code>');
    safe = safe.replace(/^(?:[-*])\s+/gm, '• ');
    return safe.replace(/\n/g, '<br>');
}

export function isReadOnlyAiToolCall(fc) {
    const name = fc && typeof fc.name === 'string' ? fc.name : '';
    return name.startsWith("get_") || name.startsWith("list_");
}

const AI_CURRENCY_SYMBOLS = { TRY: '₺', USD: '$', EUR: '€', GBP: '£' };

function getAiFinCurrency() {
    try {
        const saved = (currentUid && localStorage.getItem(`miz_fin_currency_${currentUid}`)) || localStorage.getItem('miz_fin_currency');
        return AI_CURRENCY_SYMBOLS[saved] ? saved : 'TRY';
    } catch {
        return 'TRY';
    }
}

function formatAiMoney(val) {
    const num = Number(val) || 0;
    const cur = getAiFinCurrency();
    const sym = AI_CURRENCY_SYMBOLS[cur] || '₺';
    const formatted = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(num);
    return `${formatted} ${sym}`;
}

function invalidateAiContextCache() {
    _cachedContext = null;
    _cachedContextAt = 0;
}

function extractCandidateText(candidate) {
    const parts = candidate?.content?.parts || [];
    const visible = parts
        .filter(p => typeof p.text === 'string' && !p.thought)
        .map(p => p.text)
        .join('');
    if (visible.trim()) return visible.trim();
    return parts
        .filter(p => typeof p.text === 'string')
        .map(p => p.text)
        .join('')
        .trim();
}

function getSafeTrimmedHistory(maxTurns = 10) {
    const sliced = chatHistory.slice(-maxTurns);
    while (sliced.length > 1) {
        const first = sliced[0];
        const isUserText = first?.role === 'user' && Array.isArray(first.parts) && !first.parts.some(p => p.functionResponse);
        if (isUserText) break;
        sliced.shift();
    }
    return sliced;
}

function _isAbnormalFinish(candidate, functionCallParts, modelText) {
    const fr = candidate?.finishReason;
    if (!fr || fr === 'STOP') return false;
    if (functionCallParts.length > 0) return false;
    if (fr === 'MALFORMED_FUNCTION_CALL' || fr === 'UNEXPECTED_TOOL_CALL' || fr === 'OTHER') return true;
    if (fr === 'MAX_TOKENS' && (!modelText || modelText.length < 40)) return true;
    return false;
}

function getChatStorageKey() {
    return currentUid ? `miz_ai_chat_${currentUid}` : null;
}

function saveChatHistory() {
    const key = getChatStorageKey();
    if (!key) return;
    try {
        const compact = chatHistory
            .filter(m => (m.role === 'user' || m.role === 'model') && Array.isArray(m.parts))
            .map(m => {
                const textPart = m.parts.find(p => typeof p.text === 'string' && p.text.trim());
                return textPart ? { role: m.role, text: textPart.text } : null;
            })
            .filter(Boolean)
            .slice(-20);
        localStorage.setItem(key, JSON.stringify(compact));
    } catch (e) {
        console.warn("AI chat history save skipped:", e);
    }
}

function loadChatHistory() {
    const key = getChatStorageKey();
    if (!key) return false;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return false;
        const saved = JSON.parse(raw);
        if (!Array.isArray(saved) || saved.length === 0) return false;
        chatHistory = [];
        saved.slice(-20).forEach(m => {
            if ((m.role === 'user' || m.role === 'model') && typeof m.text === 'string') {
                chatHistory.push({ role: m.role, parts: [{ text: m.text }] });
                appendMessage(m.role, m.text);
            }
        });
        return chatHistory.length > 0;
    } catch (e) {
        return false;
    }
}

function compressImageToJpegBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Fotoğraf okunamadı."));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error("Geçersiz görsel."));
            img.onload = () => {
                const MAX_DIM = 1024;
                let { width, height } = img;
                if (width > MAX_DIM || height > MAX_DIM) {
                    if (width >= height) {
                        height = Math.round((height * MAX_DIM) / width);
                        width = MAX_DIM;
                    } else {
                        width = Math.round((width * MAX_DIM) / height);
                        height = MAX_DIM;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
                const base64 = dataUrl.split(',')[1];
                resolve({ base64, dataUrl });
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}

window.clearAiPendingImage = function() {
    pendingImageBase64 = null;
    pendingImagePreviewUrl = null;
    if (chatImageInput) chatImageInput.value = '';
    if (chatImagePreviewThumb) chatImagePreviewThumb.src = '';
    if (chatImagePreview) chatImagePreview.classList.add('hidden');
};

window.clearAiChat = function() {
    chatHistory = [];
    pendingFunctionCalls = [];
    window.clearAiPendingImage();
    const key = getChatStorageKey();
    if (key) {
        try { localStorage.removeItem(key); } catch (e) { console.warn(e); }
    }
    if (chatMessages) chatMessages.innerHTML = '';
    if (geminiApiKey) {
        appendMessage('model', WELCOME_MSG);
    } else {
        appendMessage('model', "Önce Profil'den Gemini anahtarı ekle.", true);
    }
    syncAiQuickChipsVisibility();
};

function syncAiQuickChipsVisibility() {
    const chipsEl = document.getElementById('ai-quick-chips');
    if (!chipsEl) return;
    const show = chatHistory.length === 0 && Boolean(geminiApiKey);
    chipsEl.classList.toggle('hidden', !show);
}

window.fillAiPrompt = function(text) {
    if (!text || _isRequestInFlight) return;
    if (chatInput) {
        chatInput.value = text;
        _safeFocusChatInput();
    }
};

window.sendAiQuickPrompt = function(text) {
    if (!text || _isRequestInFlight) return;
    if (chatInput) chatInput.value = text;
    window.sendAiMessage();
};

// ==========================================
// Mobil Klavye / Visual Viewport Uyumu (iOS & Android, Tarayıcı & PWA)
// ==========================================
let _chatViewportBound = false;
let _chatBaselineHeight = 0;
let _chatKeyboardOpen = false;
let _chatSafeTop = null;
let _chatSyncRafId = 0;
let _chatSyncTimers = [];
let _chatCloseTimer = null;
let _chatFocusTimer = null;

function _safeFocusChatInput() {
    if (!chatInput || !chatPanel || chatPanel.classList.contains('hidden')) return;
    try {
        chatInput.focus({ preventScroll: true });
    } catch {
        chatInput.focus();
    }
}

function _readSafeAreaTop() {
    if (_chatSafeTop !== null) return _chatSafeTop;
    try {
        const probe = document.createElement('div');
        probe.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);';
        document.body.appendChild(probe);
        const top = parseFloat(getComputedStyle(probe).paddingTop) || 0;
        probe.remove();
        _chatSafeTop = top;
        return top;
    } catch {
        return 0;
    }
}

function _clearChatSyncTimers() {
    if (_chatSyncRafId) {
        cancelAnimationFrame(_chatSyncRafId);
        _chatSyncRafId = 0;
    }
    while (_chatSyncTimers.length) {
        clearTimeout(_chatSyncTimers.pop());
    }
}

function _resetChatPanelLayout() {
    _chatKeyboardOpen = false;
    if (chatPanel) {
        chatPanel.classList.remove('ai-keyboard-open');
        chatPanel.style.top = '';
        chatPanel.style.bottom = '';
        chatPanel.style.height = '';
    }
    if (chatContent) {
        chatContent.style.height = '600px';
        chatContent.style.maxHeight = '';
    }
}

function _syncAiChatViewport() {
    if (!chatPanel || !chatContent || chatPanel.classList.contains('hidden')) return;

    const vv = window.visualViewport;
    const innerH = window.innerHeight || document.documentElement.clientHeight || 0;
    const vvHeight = vv ? vv.height : innerH;
    const vvOffsetTop = vv ? Math.max(0, vv.offsetTop) : 0;

    // Viewport genişlediyse (örn. tarayıcı çubuğu gizlendi veya klavye kapandı) baseline'ı güncelle
    const fullCandidate = Math.max(innerH, vvHeight);
    if (!_chatBaselineHeight || fullCandidate > _chatBaselineHeight) {
        _chatBaselineHeight = fullCandidate;
    }

    // Klavye algılama:
    // - iOS Safari / iOS PWA / Android Chrome 108+ (resizes-visual): innerH sabit, vvHeight daralır
    // - Android Firefox / eski Android / resizes-content: hem innerH hem vvHeight baseline'dan daralır
    const dropFromBaseline = _chatBaselineHeight - vvHeight;
    const dropFromInner = innerH - vvHeight;
    const isKeyboardOpen = dropFromBaseline > 100 || dropFromInner > 100;

    const wasKeyboardOpen = _chatKeyboardOpen;
    _chatKeyboardOpen = isKeyboardOpen;

    if (isKeyboardOpen) {
        const roundedHeight = Math.max(140, Math.round(vvHeight));
        const roundedTop = Math.round(vvOffsetTop);

        chatPanel.classList.add('ai-keyboard-open');
        chatPanel.style.top = `${roundedTop}px`;
        chatPanel.style.bottom = 'auto';
        chatPanel.style.height = `${roundedHeight}px`;

        // Çentik / Dynamic Island payını koru (PWA standalone'da safeTop > 0, tarayıcıda genelde 0)
        const safeTop = _readSafeAreaTop();
        const remainingSafeTop = Math.max(0, Math.round(safeTop - roundedTop));
        const topGap = remainingSafeTop + 8;
        const maxContentH = Math.min(roundedHeight, Math.max(140, roundedHeight - topGap));

        chatContent.style.maxHeight = `${maxContentH}px`;
        chatContent.style.height = `${Math.min(600, maxContentH)}px`;

        // Klavye yeni açıldığında en son mesaj görünür kalsın (kullanıcı kaydırırken zorlama yapma)
        if (!wasKeyboardOpen && chatMessages) {
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }
    } else {
        _resetChatPanelLayout();
        if (wasKeyboardOpen && window.scrollY !== 0) {
            window.scrollTo(0, 0);
        }
    }
}

function _requestAiChatViewportSync() {
    if (_chatSyncRafId) return;
    _chatSyncRafId = requestAnimationFrame(() => {
        _chatSyncRafId = 0;
        _syncAiChatViewport();
    });
}

function _scheduleAiChatViewportSync(delays = [0]) {
    _clearChatSyncTimers();
    _requestAiChatViewportSync();
    for (const ms of delays) {
        if (ms > 0) {
            _chatSyncTimers.push(setTimeout(_syncAiChatViewport, ms));
        }
    }
}

function _onChatViewportChange() {
    _requestAiChatViewportSync();
}

function _onChatOrientationChange() {
    _chatBaselineHeight = 0;
    _chatSafeTop = null;
    _scheduleAiChatViewportSync([120, 300]);
}

function _attachChatViewportListeners() {
    if (_chatViewportBound) return;
    _chatViewportBound = true;
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', _onChatViewportChange, { passive: true });
        window.visualViewport.addEventListener('scroll', _onChatViewportChange, { passive: true });
    }
    window.addEventListener('resize', _onChatViewportChange, { passive: true });
    window.addEventListener('orientationchange', _onChatOrientationChange, { passive: true });
}

function _detachChatViewportListeners() {
    _clearChatSyncTimers();
    if (!_chatViewportBound) return;
    _chatViewportBound = false;
    if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', _onChatViewportChange);
        window.visualViewport.removeEventListener('scroll', _onChatViewportChange);
    }
    window.removeEventListener('resize', _onChatViewportChange);
    window.removeEventListener('orientationchange', _onChatOrientationChange);
}

function setupChatInputEnhancements() {
    if (_uiListenersBound) return;
    _uiListenersBound = true;

    // Mobil klavye açılma / kapanma senkronizasyonu (iOS Safari/PWA & Android)
    if (chatInput) {
        chatInput.addEventListener('focus', () => {
            _scheduleAiChatViewportSync([0, 80, 220, 420]);
        });
        chatInput.addEventListener('blur', () => {
            _scheduleAiChatViewportSync([50, 200, 400]);
        });
    }

    // Camera / Photo Upload (Gemini Vision)
    if (chatCameraBtn && chatImageInput) {
        chatCameraBtn.addEventListener('click', () => {
            if (_isRequestInFlight) return;
            chatImageInput.click();
        });
        chatImageInput.addEventListener('change', async (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            try {
                const { base64, dataUrl } = await compressImageToJpegBase64(file);
                pendingImageBase64 = base64;
                pendingImagePreviewUrl = dataUrl;
                if (chatImagePreviewThumb) chatImagePreviewThumb.src = dataUrl;
                if (chatImagePreview) chatImagePreview.classList.remove('hidden');
                _safeFocusChatInput();
            } catch (err) {
                console.error("Image compress error:", err);
                alert("Fotoğraf işlenemedi, lütfen başka bir görsel deneyin.");
                window.clearAiPendingImage();
            }
        });
    }

    // Voice Input (Web Speech API - tr-TR)
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec && chatMicBtn) {
        chatMicBtn.classList.remove('hidden');
        speechRecognition = new SpeechRec();
        speechRecognition.lang = 'tr-TR';
        speechRecognition.interimResults = true;
        speechRecognition.continuous = false;

        const setMicVisual = (active) => {
            isListeningVoice = active;
            chatMicBtn.style.color = active ? '#EF4444' : '';
            chatMicBtn.style.boxShadow = active
                ? 'inset 3px 3px 6px #D1D9E6, inset -3px -3px 6px rgba(255,255,255,0.8)'
                : '3px 3px 6px #D1D9E6, -3px -3px 6px rgba(255,255,255,0.8)';
        };

        speechRecognition.onresult = (event) => {
            let transcript = '';
            for (let i = 0; i < event.results.length; i++) {
                transcript += event.results[i][0].transcript;
            }
            if (chatInput) chatInput.value = transcript.trim();
        };
        speechRecognition.onerror = () => setMicVisual(false);
        speechRecognition.onend = () => {
            setMicVisual(false);
            _safeFocusChatInput();
        };

        chatMicBtn.addEventListener('click', () => {
            if (_isRequestInFlight) return;
            if (isListeningVoice) {
                try { speechRecognition.stop(); } catch (e) { setMicVisual(false); }
            } else {
                try {
                    setMicVisual(true);
                    speechRecognition.start();
                } catch (e) {
                    setMicVisual(false);
                }
            }
        });
    }
}

// Initialize AI Chat
export async function initAiChat(uid) {
    if (!uid) return;
    
    // Reset state on login
    currentUid = uid;
    chatHistory = [];
    geminiApiKey = null;
    apiKeyLoaded = false;
    window.clearAiPendingImage();
    setupChatInputEnhancements();
    chatMessages.innerHTML = ''; // clear old messages
    
    // Restore saved chat or show welcome message
    const restored = loadChatHistory();
    if (!restored) {
        appendMessage('model', WELCOME_MSG);
    }

    apiKeyLoadPromise = (async () => {
        try {
            const docRef = doc(db, "users", uid, "settings", "aiAssistant");
            const docSnap = await getDoc(docRef);
            
            if (docSnap.exists() && docSnap.data().geminiApiKey) {
                geminiApiKey = docSnap.data().geminiApiKey;
                if (profileApiKeyInput) profileApiKeyInput.value = geminiApiKey;
                const oldWarn = chatMessages.querySelector('[data-apikey-warning]');
                if (oldWarn) oldWarn.remove();
            } else {
                if (profileApiKeyInput) profileApiKeyInput.value = '';
                if (!restored && chatMessages) {
                    chatMessages.innerHTML = '';
                    appendMessage('model', "Önce Profil'den Gemini anahtarı ekle.", true);
                }
            }
        } catch (err) {
            console.error("AI Settings fetch error:", err);
        } finally {
            apiKeyLoaded = true;
            syncAiQuickChipsVisibility();
        }
    })();

    return apiKeyLoadPromise;
}

// Global UI toggle
window.toggleAiChatPanel = function() {
    if (chatPanel.classList.contains('hidden')) {
        if (_chatCloseTimer) {
            clearTimeout(_chatCloseTimer);
            _chatCloseTimer = null;
        }
        _chatBaselineHeight = Math.max(
            window.innerHeight || 0,
            window.visualViewport ? window.visualViewport.height : 0
        );
        _resetChatPanelLayout();

        chatPanel.classList.remove('hidden');
        // trigger reflow
        void chatPanel.offsetWidth;
        chatBackdrop.classList.remove('opacity-0');
        chatBackdrop.classList.add('opacity-100');
        chatContent.classList.remove('translate-y-full');

        _attachChatViewportListeners();
        _scheduleAiChatViewportSync([0, 320]);
        
        // Auto-focus input
        if (_chatFocusTimer) clearTimeout(_chatFocusTimer);
        _chatFocusTimer = setTimeout(() => {
            _chatFocusTimer = null;
            _safeFocusChatInput();
        }, 300);
        
        // Check API Key only after Firestore settings load finishes
        (async () => {
            if (!apiKeyLoaded && apiKeyLoadPromise) {
                await apiKeyLoadPromise;
            }
            if (!geminiApiKey && !chatPanel.classList.contains('hidden') && !chatMessages.querySelector('[data-apikey-warning]')) {
                if (chatHistory.length === 0) chatMessages.innerHTML = '';
                appendMessage('model', "Önce Profil'den Gemini anahtarı ekle.", true);
            }
            syncAiQuickChipsVisibility();
        })();
    } else {
        if (_chatFocusTimer) {
            clearTimeout(_chatFocusTimer);
            _chatFocusTimer = null;
        }
        if (chatInput) chatInput.blur();
        _detachChatViewportListeners();
        chatBackdrop.classList.remove('opacity-100');
        chatBackdrop.classList.add('opacity-0');
        chatContent.classList.add('translate-y-full');
        
        if (_chatCloseTimer) clearTimeout(_chatCloseTimer);
        _chatCloseTimer = setTimeout(() => {
            _chatCloseTimer = null;
            chatPanel.classList.add('hidden');
            _resetChatPanelLayout();
            if (window.scrollY !== 0) window.scrollTo(0, 0);
        }, 300);
    }
};

// Add message to UI
function appendMessage(role, text, isWarning = false, imageUrl = null) {
    const msgDiv = document.createElement('div');
    msgDiv.className = `flex items-start gap-2 max-w-[85%] ${role === 'user' ? 'ml-auto flex-row-reverse' : ''}`;
    
    let avatar = '';
    if (role === 'model') {
        avatar = `
            <div class="w-8 h-8 shrink-0 rounded-full flex items-center justify-center neo-surface-small mt-1" style="background-color: #F0F2F8; box-shadow: 2px 2px 4px #D1D9E6, -2px -2px 4px rgba(255,255,255,0.7);">
                <span class="material-symbols-rounded text-neon-purple text-sm">smart_toy</span>
            </div>
        `;
    }

    let bubbleClasses = `p-3 rounded-2xl text-sm ${role === 'user' ? 'bg-gradient-to-r from-neon-purple to-neon-blue text-white rounded-tr-sm shadow-sm font-medium' : 'bg-[#F0F2F8] text-on-surface rounded-tl-sm'}`;
    let bubbleStyle = role === 'model' ? `box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px rgba(255,255,255,0.7);` : '';

    if (isWarning) {
        msgDiv.setAttribute('data-apikey-warning', 'true');
        msgDiv.innerHTML = `
            ${avatar}
            <div class="${bubbleClasses}" style="${bubbleStyle}">
                <p class="mb-2">${escapeHtml(text)}</p>
                <div class="flex flex-wrap gap-2">
                    <button onclick="window.showView('view-profile'); setTimeout(() => { document.getElementById('profile-ai-content').classList.remove('hidden'); document.getElementById('profile-gemini-apikey').focus(); window.toggleAiChatPanel(); }, 300);" class="px-3 py-1 bg-background text-neon-blue rounded-full text-xs font-bold neo-surface-small">Ayarlar'a Git</button>
                    <button onclick="if(typeof window.openGeminiKeyHelp==='function') window.openGeminiKeyHelp();" class="px-3 py-1 bg-background text-neon-purple rounded-full text-xs font-bold neo-surface-small">Nasıl alırım?</button>
                </div>
            </div>
        `;
    } else {
        const safeImageUrl = (typeof imageUrl === 'string' && /^(data:image\/|blob:|https?:\/\/)/i.test(imageUrl))
            ? escapeHtml(imageUrl)
            : '';
        const imgHtml = safeImageUrl
            ? `<img src="${safeImageUrl}" alt="Yüklenen fotoğraf" class="rounded-xl mb-2 max-h-40 w-full object-cover">`
            : '';
        msgDiv.innerHTML = `
            ${avatar}
            <div class="${bubbleClasses}" style="${bubbleStyle}">
                ${imgHtml}${formatAiMarkdown(text)}
            </div>
        `;
    }

    chatMessages.appendChild(msgDiv);
    
    // Auto scroll to bottom
    setTimeout(() => {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }, 50);
}

// Add loading state
function appendLoading() {
    const msgDiv = document.createElement('div');
    msgDiv.id = 'ai-chat-loading';
    msgDiv.className = `flex items-start gap-2 max-w-[85%]`;
    msgDiv.innerHTML = `
        <div class="w-8 h-8 shrink-0 rounded-full flex items-center justify-center neo-surface-small mt-1" style="background-color: #F0F2F8; box-shadow: 2px 2px 4px #D1D9E6, -2px -2px 4px rgba(255,255,255,0.7);">
            <span class="material-symbols-rounded text-neon-purple text-sm">smart_toy</span>
        </div>
        <div class="bg-[#F0F2F8] p-3 rounded-2xl rounded-tl-sm text-sm text-on-surface flex items-center gap-1 h-[44px]" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px rgba(255,255,255,0.7);">
            <div class="w-2 h-2 bg-neon-purple rounded-full animate-bounce"></div>
            <div class="w-2 h-2 bg-neon-purple rounded-full animate-bounce" style="animation-delay: 0.2s"></div>
            <div class="w-2 h-2 bg-neon-purple rounded-full animate-bounce" style="animation-delay: 0.4s"></div>
        </div>
    `;
    chatMessages.appendChild(msgDiv);
    setTimeout(() => chatMessages.scrollTop = chatMessages.scrollHeight, 50);
}

function removeLoading() {
    const loading = document.getElementById('ai-chat-loading');
    if (loading) loading.remove();
}

// Generate Context — cached for 60s to avoid repeated Firestore reads on every message
let _cachedContext = null;
let _cachedContextAt = 0;

async function buildAiContext() {
    if (!currentUid) return systemInstruction;

    const now = Date.now();
    if (_cachedContext && (now - _cachedContextAt) < 60_000) {
        return _cachedContext;
    }

    let ctx = "CTX:\n";
    try {
        const todayStart = new Date();
        todayStart.setHours(0,0,0,0);
        
        const logsQ = query(collection(db, "users", currentUid, "calorieLogs"), where("createdAt", ">=", todayStart));
        const booksQ = query(collection(db, "users", currentUid, "books"), where("status", "==", "reading"));

        // Parallelize reads to reduce latency
        const [
            logsSnap,
            summarySnap,
            catSnap,
            pmSnap,
            booksSnap,
            challengesSnap,
            profileData,
            calSettingsSnap,
            waterSettingsSnap
        ] = await Promise.all([
            getDocs(logsQ).catch(e => { console.warn("logsQ error", e); return null; }),
            getDoc(getDailySummaryRef(currentUid)).catch(e => { console.warn("summary error", e); return null; }),
            getDocs(query(collection(db, "users", currentUid, "finance_categories"), limit(50))).catch(e => { console.warn("cat error", e); return null; }),
            getDocs(query(collection(db, "users", currentUid, "finance_payment_methods"), limit(50))).catch(e => { console.warn("pm error", e); return null; }),
            getDocs(booksQ).catch(e => { console.warn("books error", e); return null; }),
            getDocs(collection(db, "users", currentUid, "challenges")).catch(e => { console.warn("challenges error", e); return null; }),
            fetchSharedProfile(currentUid).catch(e => { console.warn("profile error", e); return null; }),
            getDoc(doc(db, "users", currentUid, "settings", "calories")).catch(e => { console.warn("calSettings error", e); return null; }),
            getDoc(doc(db, "users", currentUid, "settings", "water")).catch(e => { console.warn("waterSettings error", e); return null; })
        ]);
        
        let p = 0, c = 0, f = 0;
        let foods = [];
        
        if (logsSnap) {
            logsSnap.forEach(docSnap => {
                const data = docSnap.data();
                if (data.type === 'Food' || !data.type) {
                    p += Number(data.protein || 0);
                    c += Number(data.karb || data.carbs || 0);
                    f += Number(data.yag || data.fat || 0);
                    if (data.name) foods.push(data.name);
                }
            });
        }

        const summaryData = (summarySnap && summarySnap.exists()) ? summarySnap.data() : null;
        const profileLine = buildProfileContextLine({
            profile: profileData,
            calorieSettings: (calSettingsSnap && calSettingsSnap.exists()) ? calSettingsSnap.data() : null,
            waterSettings: (waterSettingsSnap && waterSettingsSnap.exists()) ? waterSettingsSnap.data() : null,
            summary: summaryData
        });
        if (profileLine) ctx += profileLine;

        if (summaryData) {
            const sum = summaryData;
            const cal = sum.caloriesConsumed || sum.consumedCalories || 0;
            const w = sum.waterAmount || 0;
            const mb = sum.monthlyBalance;
            ctx += `Today: ${cal}kcal, ${w}ml, P:${Math.round(p)}g C:${Math.round(c)}g F:${Math.round(f)}g\n`;
            if (foods.length > 0) ctx += `Food: [${foods.join(',')}]\n`;
            ctx += `FinCurrency: ${getAiFinCurrency()}${typeof mb === 'number' ? `, MonthlyBalance: ${formatAiMoney(mb)}` : ''}\n`;
        } else {
            ctx += `FinCurrency: ${getAiFinCurrency()}\n`;
        }

        if (catSnap && !catSnap.empty) {
            const catNames = catSnap.docs.map(d => `${d.data().name}(${d.id})`);
            ctx += `FinCat: ${catNames.join(',')}\n`;
        }

        if (pmSnap && !pmSnap.empty) {
            const pmNames = pmSnap.docs.map(d => `${d.data().name}(${d.id})`);
            ctx += `FinPM: ${pmNames.join(',')}\n`;
        }

        if (booksSnap && !booksSnap.empty) {
            const activeBooks = [];
            booksSnap.forEach(d => {
                const b = d.data();
                activeBooks.push(`${b.title}(${b.readPages || 0}/${b.totalPages || '?'})`);
            });
            if (activeBooks.length > 0) {
                ctx += `Books: ${activeBooks.join(',')}\n`;
            }
        }

        // Hedef Programlar (100 Şınav / 100 Mekik / 50 Barfiks)
        const challengeMeta = { pushup: '100 Şınav', situp: '100 Mekik', pullup: '50 Barfiks' };
        const challengeDocs = {};
        if (challengesSnap && !challengesSnap.empty) {
            challengesSnap.forEach(d => { challengeDocs[d.id] = d.data(); });
        }
        const challengeSummary = Object.entries(challengeMeta).map(([id, label]) => {
            const c = challengeDocs[id];
            if (!c) return `${label}[${id}](başlanmadı)`;
            return `${label}[${id}](Gün ${c.currentDay || 1}/18, max:${c.initialMax || '?'}, toplam:${c.totalReps || 0})`;
        });
        ctx += `Challenges: ${challengeSummary.join(', ')}\n`;
    } catch(err) {
        console.error("Context build error:", err);
    }

    _cachedContext = systemInstruction + "\n\n" + ctx;
    _cachedContextAt = now;
    return _cachedContext;
}

// Tool Declarations
const aiTools = [{
    function_declarations: [
        {
            name: "addShoppingItems",
            description: "Kullanıcının alışveriş/market listesine bir veya birden fazla öğe ekler. Kullanıcı birden fazla ürün söylerse, HER BİRİNİ items array'inde AYRI bir string elemanı olarak gönder, ASLA tek bir virgülle ayrılmış string gönderme.",
            parameters: {
                type: "OBJECT",
                properties: {
                    items: { 
                        type: "ARRAY", 
                        items: { type: "STRING" },
                        description: "Alınacak ürünlerin adları (örn. ['Süt', 'Ekmek'])" 
                    }
                },
                required: ["items"]
            }
        },
        {
            name: "addFinanceTransaction",
            description: "Kullanıcının finans tablosuna tek seferlik gelir veya gider işlemi ekler (örn. '50 TL market harcadım', 'dün 15000 TL maaş geldi'). Gelir (income) için categoryId ve paymentMethodId GÖNDERME.",
            parameters: {
                type: "OBJECT",
                properties: {
                    amount: { type: "NUMBER", description: "İşlem tutarı (pozitif sayı)" },
                    type: { type: "STRING", description: "İşlem türü. Yalnızca 'expense' (gider) veya 'income' (gelir)." },
                    categoryId: { type: "STRING", description: "Yalnızca gider (expense) için mevcut Finans Kategorileri listesindeki uygun kategorinin ID'si. Gelirde veya eşleşme yoksa boş bırakın." },
                    paymentMethodId: { type: "STRING", description: "Yalnızca gider (expense) için mevcut Ödeme Yöntemleri listesindeki uygun ID. Gelirde veya eşleşme yoksa boş bırakın." },
                    description: { type: "STRING", description: "İşlemin başlığı/açıklaması (örn. 'Market alışverişi', 'Maaş')" },
                    dateStr: { type: "STRING", description: "Opsiyonel tarih (YYYY-MM-DD yerel format). Belirtilmezse bugün kullanılır." },
                    note: { type: "STRING", description: "Opsiyonel ek not" }
                },
                required: ["amount", "type", "description"]
            }
        },
        {
            name: "get_finance_summary",
            description: "Belirtilen ay (veya mevcut ay) için detaylı aylık finans analizini okur: toplam gelir, toplam gider, net bakiye, tasarruf oranı, günlük ortalama harcama, sabit/değişken gider oranı, ay sonu tahmini bakiye, önceki ayla karşılaştırma, kategori ve ödeme yöntemi dağılımı, en yüksek 3 harcama, yaklaşan sabit giderler ve son işlemler. Kullanıcı aylık özet, analiz veya harcama önerisi istediğinde bunu çağır.",
            parameters: {
                type: "OBJECT",
                properties: {
                    month: { type: "STRING", description: "İsteğe bağlı ay (YYYY-MM formatında, örn. '2026-12'). Boş bırakılırsa içinde bulunulan ay kullanılır." }
                },
                required: []
            }
        },
        {
            name: "get_finance_transactions",
            description: "Kullanıcının finans işlemlerini arama, filtreleme ve listeleme aracı. Belirli bir kelime, kategori, tür (gelir/gider) veya aya göre işlemleri ve filtrelenmiş toplamı döndürür.",
            parameters: {
                type: "OBJECT",
                properties: {
                    queryText: { type: "STRING", description: "İşlem başlığı veya notunda aranacak kelime (opsiyonel, örn. 'kahve', 'Migros')" },
                    type: { type: "STRING", description: "Filtre: 'expense' (gider) veya 'income' (gelir). Boşsa hepsi." },
                    categoryName: { type: "STRING", description: "Kategori adına göre filtre (opsiyonel, örn. 'Market', 'Yemek')" },
                    month: { type: "STRING", description: "Ay filtresi YYYY-MM (opsiyonel; boş bırakılırsa mevcut ay, 'all' verilirse son işlemler içinde aranır)" },
                    maxResults: { type: "NUMBER", description: "Döndürülecek maksimum işlem sayısı (varsayılan 15, en fazla 30)" }
                },
                required: []
            }
        },
        {
            name: "delete_finance_transaction",
            description: "Kullanıcının belirttiği bir gelir veya gider işlemini siler ve mevcut aya aitse aylık bakiyeyi günceller.",
            parameters: {
                type: "OBJECT",
                properties: {
                    title: { type: "STRING", description: "Silinecek işlemin başlığı veya başlığından bir parça (örn. 'Kahve', 'Market')" },
                    amount: { type: "NUMBER", description: "Aynı başlıkta birden fazla işlem varsa ayırt etmek için tutar (opsiyonel)" },
                    dateStr: { type: "STRING", description: "Ayırt etmek için işlem tarihi YYYY-MM-DD (opsiyonel)" }
                },
                required: ["title"]
            }
        },
        {
            name: "list_finance_categories",
            description: "Kullanıcının tanımlı tüm harcama türlerini (kategorilerini) listeler.",
            parameters: { type: "OBJECT", properties: {}, required: [] }
        },
        {
            name: "add_finance_category",
            description: "Yeni bir harcama türü (kategori) ekler (örn. 'Kahve', 'Evcil Hayvan', 'Spor').",
            parameters: {
                type: "OBJECT",
                properties: {
                    name: { type: "STRING", description: "Yeni harcama türü adı" }
                },
                required: ["name"]
            }
        },
        {
            name: "delete_finance_category",
            description: "Mevcut bir harcama türünü (kategoriyi) adına göre siler.",
            parameters: {
                type: "OBJECT",
                properties: {
                    name: { type: "STRING", description: "Silinecek harcama türü adı" }
                },
                required: ["name"]
            }
        },
        {
            name: "list_payment_methods",
            description: "Kullanıcının tanımlı tüm ödeme yöntemlerini (Nakit, Banka Kartı, Kredi Kartı vb.) listeler.",
            parameters: { type: "OBJECT", properties: {}, required: [] }
        },
        {
            name: "add_payment_method",
            description: "Yeni bir ödeme yöntemi ekler (örn. 'Garanti Kredi Kartı', 'Papara', 'Yemek Kartı').",
            parameters: {
                type: "OBJECT",
                properties: {
                    name: { type: "STRING", description: "Ödeme yöntemi adı" },
                    type: { type: "STRING", description: "Ödeme türü: 'Nakit' veya 'Kart' (opsiyonel, varsayılan 'Kart')" }
                },
                required: ["name"]
            }
        },
        {
            name: "delete_payment_method",
            description: "Mevcut bir ödeme yöntemini adına göre siler.",
            parameters: {
                type: "OBJECT",
                properties: {
                    name: { type: "STRING", description: "Silinecek ödeme yöntemi adı" }
                },
                required: ["name"]
            }
        },
        {
            name: "list_subscriptions",
            description: "Kullanıcının tüm aylık sabit giderlerini (aboneliklerini), durumlarını (aktif/pasif), kesim günlerini ve toplam aktif aylık sabit gider tutarını listeler.",
            parameters: { type: "OBJECT", properties: {}, required: [] }
        },
        {
            name: "add_subscription",
            description: "Yeni bir aylık sabit gider (abonelik) oluşturur (örn. 'Her ayın 15'inde 250 TL Netflix ekle'). ÖNEMLİ: Kullanıcı hangi ödeme yöntemiyle ödeneceğini belirtmediyse bu aracı ÇAĞIRMA, önce kullanıcıya mevcut ödeme yöntemlerini sayarak hangi ödeme yöntemiyle ödeneceğini sor.",
            parameters: {
                type: "OBJECT",
                properties: {
                    title: { type: "STRING", description: "Sabit gider adı (örn. Netflix, Kira, Spotify)" },
                    amount: { type: "NUMBER", description: "Aylık tutar (pozitif sayı)" },
                    dayOfMonth: { type: "NUMBER", description: "Ödemenin yapıldığı ayın günü (1-31 arası). Belirtilmezse bugünün günü kullanılır." },
                    categoryId: { type: "STRING", description: "Mevcut Finans Kategorileri listesindeki uygun kategori ID'si (opsiyonel)" },
                    paymentMethodId: { type: "STRING", description: "Kullanıcının seçtiği ödeme yönteminin FinPM listesindeki ID'si. Kullanıcı belirtmediyse önce sor." }
                },
                required: ["title", "amount", "paymentMethodId"]
            }
        },
        {
            name: "toggle_subscription",
            description: "Mevcut bir aylık sabit gideri duraklatır (pasif yapar) veya tekrar devam ettirir (aktif yapar).",
            parameters: {
                type: "OBJECT",
                properties: {
                    title: { type: "STRING", description: "Sabit giderin adı (örn. 'Netflix')" },
                    active: { type: "BOOLEAN", description: "true = aktif/devam ettir, false = durdur/pasif yap" }
                },
                required: ["title", "active"]
            }
        },
        {
            name: "delete_subscription",
            description: "Mevcut bir aylık sabit gideri siler. İsteğe bağlı olarak geçmişte bu sabit giderden üretilmiş işlemleri de silebilir.",
            parameters: {
                type: "OBJECT",
                properties: {
                    title: { type: "STRING", description: "Silinecek sabit giderin adı (örn. 'Spotify')" },
                    deleteTransactions: { type: "BOOLEAN", description: "true ise geçmişte bu sabit giderden üretilmiş işlemler de silinir; false/boş ise sadece sabit gider kaydı silinir." }
                },
                required: ["title"]
            }
        },
        {
            name: "set_finance_currency",
            description: "Finans bölümünde kullanılan para birimini değiştirir (TRY, USD, EUR veya GBP).",
            parameters: {
                type: "OBJECT",
                properties: {
                    currency: { type: "STRING", description: "Para birimi kodu: 'TRY', 'USD', 'EUR' veya 'GBP'" }
                },
                required: ["currency"]
            }
        },
        {
            name: "update_profile_data",
            description: "Kullanıcının fiziksel profil bilgilerini (kilo, boy, yaş, cinsiyet, hedef, aktivite düzeyi, vücut ölçüleri) günceller. Yalnızca kullanıcının belirttiği alanları gönder.",
            parameters: {
                type: "OBJECT",
                properties: {
                    weight: { type: "NUMBER", description: "Kilo (kg)" },
                    height: { type: "NUMBER", description: "Boy (cm)" },
                    age: { type: "NUMBER", description: "Yaş" },
                    gender: { type: "STRING", description: "Cinsiyet: 'm' (erkek) veya 'f' (kadın)" },
                    goal: { type: "STRING", description: "Hedef: 'kilo_verme', 'koruma' veya 'kilo_alma'" },
                    activity: { type: "STRING", description: "Aktivite katsayısı: '1.2', '1.375', '1.55', '1.725' veya '1.9'" },
                    waist: { type: "NUMBER", description: "Bel çevresi (cm)" },
                    neck: { type: "NUMBER", description: "Boyun çevresi (cm)" },
                    hip: { type: "NUMBER", description: "Kalça çevresi (cm)" },
                    wrist: { type: "NUMBER", description: "Bilek çevresi (cm)" }
                },
                required: []
            }
        },
        {
            name: "addWaterLog",
            description: "Kullanıcının günlüğüne içtiği su miktarını (ml cinsinden) ekler.",
            parameters: {
                type: "OBJECT",
                properties: {
                    amount: { type: "NUMBER", description: "İçilen su miktarı (ml cinsinden, örn. 500)" }
                },
                required: ["amount"]
            }
        },
        {
            name: "addCalorieLog",
            description: "Kullanıcının günlüğüne yediği yemeği ve tahmini besin değerlerini ekler. Kullanıcı bir yiyecek söylediğinde (örn. '1 orta boy elma'), bilinen ortalama besin değerlerine göre tahmini makroları hesaplayıp bu fonksiyonu çağırın.",
            parameters: {
                type: "OBJECT",
                properties: {
                    foodName: { type: "STRING", description: "Yiyeceğin adı (örn. Orta Boy Nektarin)" },
                    kcal: { type: "NUMBER", description: "Tahmini toplam kalori (kcal)" },
                    grams: { type: "NUMBER", description: "Tahmini ağırlık (gram cinsinden)" },
                    protein: { type: "NUMBER", description: "Tahmini toplam protein (g)" },
                    carbs: { type: "NUMBER", description: "Tahmini toplam karbonhidrat (g)" },
                    fat: { type: "NUMBER", description: "Tahmini toplam yağ (g)" }
                },
                required: ["foodName", "kcal", "grams"]
            }
        },
        {
            name: "get_calorie_goal",
            description: "Kullanıcının güncel günlük kalori hedefini ve bugüne kadar tükettiği kaloriyi okuyup döndürür.",
            parameters: { type: "OBJECT", properties: {}, required: [] }
        },
        {
            name: "update_calorie_goal",
            description: "Kullanıcının günlük kalori ve/veya makro (protein/karbonhidrat/yağ) HEDİFİNİ günceller. Kullanıcı 'kalori hedefimi X yap', 'protein hedefimi Y g yap' gibi ifadeler kullandığında BU araci kullan. Kullanıcının fiziksel bilgileri (boy/kilo/yaş) için bu araci KULLANMA — onlar için update_profile_data kullan.",
            parameters: {
                type: "OBJECT",
                properties: {
                    calories: { type: "NUMBER", description: "Günlük toplam kalori hedefi (kcal)" },
                    protein: { type: "NUMBER", description: "Günlük protein hedefi (gram)" },
                    carbs: { type: "NUMBER", description: "Günlük karbonhidrat hedefi (gram)" },
                    fat: { type: "NUMBER", description: "Günlük yağ hedefi (gram)" }
                },
                required: ["calories"]
            }
        },
        {
            name: "get_water_goal",
            description: "Kullanıcının güncel günlük su hedefini ve bugün içtiği su miktarını okuyup döndürür.",
            parameters: { type: "OBJECT", properties: {}, required: [] }
        },
        {
            name: "update_water_goal",
            description: "Kullanıcının günlük su içme HEDİFİNİ günceller. Kullanıcı 'su hedefimi X yap', 'günde X litre su içmek istiyorum' gibi ifadeler kullandığında BU araci kullan. Fiziksel bilgiler için bu araci KULLANMA.",
            parameters: {
                type: "OBJECT",
                properties: {
                    waterGoal: { type: "NUMBER", description: "Günlük su hedefi (ml cinsinden, örn: 3000)" }
                },
                required: ["waterGoal"]
            }
        },

        {
            name: "add_book",
            description: "Kullanıcının kitap listesine yeni bir kitap ekler.",
            parameters: {
                type: "OBJECT",
                properties: {
                    title: { type: "STRING", description: "Kitabın adı" },
                    author: { type: "STRING", description: "Yazarı" },
                    totalPages: { type: "NUMBER", description: "Toplam sayfa sayısı" }
                },
                required: ["title"]
            }
        },
        {
            name: "update_book_progress",
            description: "Kullanıcının okuduğu bir kitabın kaldığı sayfasını günceller. Kullanıcı 'Şu kitapta X sayfaya geldim' veya 'kitapta 130. sayfadayım' dediğinde kullanılır.",
            parameters: {
                type: "OBJECT",
                properties: {
                    title: { type: "STRING", description: "Kitabın adı (eşleşme için). Kullanıcı belirtmediyse boş bırak." },
                    page: { type: "NUMBER", description: "Kaldığı sayfa" }
                },
                required: ["page"]
            }
        },
        {
            name: "add_media",
            description: "Kullanıcının listesine yeni bir film veya dizi ekler.",
            parameters: {
                type: "OBJECT",
                properties: {
                    title: { type: "STRING", description: "İçeriğin adı" },
                    type: { type: "STRING", description: "İçerik türü: 'movie' (film) veya 'series' (dizi)" },
                    status: { type: "STRING", description: "İzleme durumu: 'watchlist' (izlenecek), 'watching' (izliyorum), 'completed' (bitti)" }
                },
                required: ["title", "type", "status"]
            }
        },
        {
            name: "update_media_status",
            description: "Kullanıcının listesindeki bir film veya dizinin durumunu (veya bölümünü) günceller.",
            parameters: {
                type: "OBJECT",
                properties: {
                    title: { type: "STRING", description: "İçeriğin adı (eşleşme için)" },
                    status: { type: "STRING", description: "Yeni izleme durumu: 'watchlist', 'watching' veya 'completed'." },
                    season: { type: "NUMBER", description: "Şu anki sezon (dizi ise)" },
                    episode: { type: "NUMBER", description: "Şu anki bölüm (dizi ise)" }
                },
                required: ["title", "status"]
            }
        },
        {
            name: "create_new_program",
            description: "Yeni bir antrenman programı (split) oluşturur.",
            parameters: {
                type: "OBJECT",
                properties: {
                    name: { type: "STRING", description: "Program adı (örn: Push Pull Legs)" },
                    template: { type: "STRING", description: "Şablon tipi (opsiyonel: PPL / Upper-Lower / Full Body / Custom)" },
                    note: { type: "STRING", description: "Program için opsiyonel not" }
                },
                required: ["name"]
            }
        },
        {
            name: "add_day_to_program",
            description: "Mevcut bir antrenman programına yeni bir gün ekler.",
            parameters: {
                type: "OBJECT",
                properties: {
                    program_name: { type: "STRING", description: "Gün eklenecek programın adı (tam eşleşmesi gerekmez, yakın eşleşme aranır)" },
                    day_name: { type: "STRING", description: "Eklenecek günün adı (örn: İtiş Günü, Pazartesi)" }
                },
                required: ["program_name", "day_name"]
            }
        },
        {
            name: "add_exercise_to_day",
            description: "Bir programa ait spesifik bir güne yeni hareket (egzersiz) ekler.",
            parameters: {
                type: "OBJECT",
                properties: {
                    program_name: { type: "STRING", description: "Programın adı" },
                    day_name: { type: "STRING", description: "Hareketi ekleyeceğimiz günün adı" },
                    exercise_name: { type: "STRING", description: "Eklenecek hareketin tam adı (örn: Bench Press)" },
                    sets: { type: "NUMBER", description: "Kaç set yapılacağı (varsayılan: 3)" }
                },
                required: ["program_name", "day_name", "exercise_name"]
            }
        },
        {
            name: "delete_day",
            description: "Bir programdan belirli bir günü siler.",
            parameters: {
                type: "OBJECT",
                properties: {
                    program_name: { type: "STRING", description: "Programın adı" },
                    day_name: { type: "STRING", description: "Silinecek günün adı" }
                },
                required: ["program_name", "day_name"]
            }
        },
        {
            name: "list_programs",
            description: "Kullanıcının mevcut tüm programlarını ve içerdiği günleri listeler. Kullanıcı 'programlarımı göster' dediğinde bunu kullan.",
            parameters: { type: "OBJECT", properties: {}, required: [] }
        },
        {
            name: "get_user_workout_context",
            description: "Kullanıcının geçmiş antrenman verilerini (sık yaptığı hareketler) ve mevcut programlarını okur. Program veya hareket oluşturmadan/önermeden önce bu aracı çağır.",
            parameters: { type: "OBJECT", properties: {}, required: [] }
        },
        {
            name: "remove_exercise_from_day",
            description: "Bir güne ait bir hareketi siler.",
            parameters: {
                type: "OBJECT",
                properties: {
                    program_name: { type: "STRING", description: "Program adı" },
                    day_name: { type: "STRING", description: "Gün adı" },
                    exercise_name: { type: "STRING", description: "Silinecek hareket adı" }
                },
                required: ["program_name", "day_name", "exercise_name"]
            }
        },
        {
            name: "update_exercise_sets",
            description: "Bir hareketin set sayısını günceller.",
            parameters: {
                type: "OBJECT",
                properties: {
                    program_name: { type: "STRING", description: "Program adı" },
                    day_name: { type: "STRING", description: "Gün adı" },
                    exercise_name: { type: "STRING", description: "Hareket adı" },
                    new_sets: { type: "NUMBER", description: "Yeni set sayısı" }
                },
                required: ["program_name", "day_name", "exercise_name", "new_sets"]
            }
        },
        {
            name: "get_challenge_status",
            description: "100 Şınav (pushup), 100 Mekik (situp) ve 50 Barfiks (pullup) hedef modüllerinin güncel durumunu, gününü, toplam tekrarını ve sıradaki 5 set hedefini getirir.",
            parameters: {
                type: "OBJECT",
                properties: {
                    type: { type: "STRING", enum: ["pushup", "situp", "pullup", "all"], description: "Modül tipi (varsayılan: all)" }
                }
            }
        },
        {
            name: "start_challenge",
            description: "100 Şınav (pushup), 100 Mekik (situp) veya 50 Barfiks (pullup) hedef programını kullanıcının tek sette yapabildiği maksimum tekrar sayısıyla başlatır.",
            parameters: {
                type: "OBJECT",
                properties: {
                    type: { type: "STRING", enum: ["pushup", "situp", "pullup"], description: "Modül tipi: pushup (şınav), situp (mekik), pullup (barfiks)" },
                    initialMax: { type: "NUMBER", description: "Kullanıcının tek sette yapabildiği başlangıç maksimum tekrar sayısı (1-200)" }
                },
                required: ["type", "initialMax"]
            }
        },
        {
            name: "log_challenge_day",
            description: "100 Şınav (pushup), 100 Mekik (situp) veya 50 Barfiks (pullup) programında aktif günü tamamlandı olarak kaydeder.",
            parameters: {
                type: "OBJECT",
                properties: {
                    type: { type: "STRING", enum: ["pushup", "situp", "pullup"], description: "Modül tipi" },
                    sets: {
                        type: "ARRAY",
                        items: { type: "NUMBER" },
                        description: "Opsiyonel: yapılan 5 setin tekrar sayıları. Verilmezse o günün hedef 5 seti kullanılır."
                    }
                },
                required: ["type"]
            }
        },
        {
            name: "get_weekly_overview",
            description: "Son 7 günün özet verilerini (ortalama kalori/su, tamamlanan antrenmanlar, 100 Şınav/100 Mekik/50 Barfiks ilerlemesi ve haftalık finans gelir/gider toplamı) tek seferde getirir.",
            parameters: {
                type: "OBJECT",
                properties: {}
            }
        },
        {
            name: "get_meds_plan",
            description: "Belirtilen gün (varsayılan bugün) için kullanıcının planlı ilaç, takviye ve vitamin dozlarını, durumlarını (alındı/ertelendi/atlandı/bekliyor), kalan stoklarını ve az stok uyarılarını okur.",
            parameters: {
                type: "OBJECT",
                properties: {
                    dateStr: { type: "STRING", description: "Opsiyonel tarih (YYYY-MM-DD yerel format). Boşsa bugün kullanılır." }
                },
                required: []
            }
        },
        {
            name: "list_meds_items",
            description: "Kullanıcının takip ettiği tüm ilaç, takviye ve vitamin ürünlerini (tür, zamanlama, sıklık, saatler, stok) listeler.",
            parameters: { type: "OBJECT", properties: {}, required: [] }
        },
        {
            name: "add_med_item",
            description: "Yeni bir ilaç, takviye veya vitamin ekler. Kullanıcı zamanlama veya saat belirtmediyse ürünün emilimine ve genel sağlık kurallarına göre EN SAĞLIKLI timing ve times değerlerini kendin doldur.",
            parameters: {
                type: "OBJECT",
                properties: {
                    name: { type: "STRING", description: "Ürün adı (örn. 'D3 Vitamini', 'Magnezyum Glisinat', 'Omega-3')" },
                    category: { type: "STRING", enum: ["ilac", "takviye", "vitamin"], description: "Tür: 'ilac', 'takviye' veya 'vitamin'" },
                    timing: { type: "STRING", enum: ["Tok karnına", "Aç karnına", "Sabah", "Akşam", "Yatmadan önce", "Fark etmez"], description: "Alım zamanlaması (belirtilmediyse ürün için en sağlıklı olanı seç)" },
                    frequency: { type: "STRING", enum: ["daily", "weekly", "as_needed"], description: "Sıklık: 'daily' (her gün), 'weekly' (haftalık), 'as_needed' (ihtiyaç halinde). Varsayılan 'daily'." },
                    times: { type: "ARRAY", items: { type: "STRING" }, description: "HH:MM formatında saatler (örn. ['09:00'] veya ['09:00', '21:00']). Belirtilmediyse timing'e en uygun sağlıklı saati seç." },
                    weekDays: { type: "ARRAY", items: { type: "NUMBER" }, description: "Yalnızca frequency='weekly' ise gün indeksleri (0=Pazar..6=Cumartesi)" },
                    stockCount: { type: "NUMBER", description: "Opsiyonel kalan stok adedi" },
                    note: { type: "STRING", description: "Opsiyonel kısa not (örn. 'Yağlı öğünle alınması emilimi artırır')" }
                },
                required: ["name", "category", "timing", "times"]
            }
        },
        {
            name: "delete_med_item",
            description: "Kayıtlı bir ilaç, takviye veya vitamin ürününü adına göre siler.",
            parameters: {
                type: "OBJECT",
                properties: {
                    name: { type: "STRING", description: "Silinecek ürünün adı" }
                },
                required: ["name"]
            }
        },
        {
            name: "log_med_dose",
            description: "Bir ilaç, takviye veya vitamin dozunu 'taken' (alındı), 'snoozed' (15 dk ertelendi) veya 'skipped' (atlandı) olarak işaretler. Alındı işaretlenince varsa stok otomatik 1 azalır.",
            parameters: {
                type: "OBJECT",
                properties: {
                    name: { type: "STRING", description: "Ürün adı (örn. 'D3 Vitamini', 'Magnezyum')" },
                    status: { type: "STRING", enum: ["taken", "snoozed", "skipped"], description: "Doz durumu: 'taken' (alındı), 'snoozed' (ertele), 'skipped' (atla)" },
                    time: { type: "STRING", description: "Opsiyonel planlı saat (HH:MM). Birden fazla saati varsa ayırt etmek için." },
                    dateStr: { type: "STRING", description: "Opsiyonel tarih (YYYY-MM-DD). Varsayılan bugün." }
                },
                required: ["name", "status"]
            }
        },
        {
            name: "restock_med_item",
            description: "Kayıtlı bir ilaç/takviye ürününün stoğuna adet ekler (örn. 'Magnezyuma 30 kutu/adet stok ekle').",
            parameters: {
                type: "OBJECT",
                properties: {
                    name: { type: "STRING", description: "Ürün adı" },
                    amount: { type: "NUMBER", description: "Eklenecek stok miktarı (pozitif tam sayı)" }
                },
                required: ["name", "amount"]
            }
        },
        {
            name: "add_med_symptom",
            description: "Belirti günlüğüne yeni bir belirti (baş ağrısı, yorgunluk, mide bulantısı vb.), şiddet (1-5) ve not kaydeder.",
            parameters: {
                type: "OBJECT",
                properties: {
                    name: { type: "STRING", description: "Belirti adı (örn. 'Baş ağrısı', 'Yorgunluk')" },
                    severity: { type: "NUMBER", description: "Şiddet düzeyi 1 (çok hafif) ile 5 (şiddetli) arası" },
                    note: { type: "STRING", description: "Opsiyonel kısa not" }
                },
                required: ["name", "severity"]
            }
        }
    ]
}];

let pendingFunctionCalls = [];
let _isRequestInFlight = false;

// ─── Retry / Timeout / Fallback helper ────────────────────────────────────
const _PRIMARY_MODEL   = 'gemini-3.5-flash-lite';
const _FALLBACK_MODEL  = 'gemini-3.6-flash';
const _REQUEST_TIMEOUT_MS = 30_000; // 30 s per attempt (hard cap)
const _TOTAL_DEADLINE_MS  = 60_000; // 60 s toplam süre sınırı (tüm denemeler dahil)
const _MAX_RETRIES = 3;
const _RETRY_DELAYS = [1000, 2000, 4000]; // üstel bekleme (ms)

// Geçici hata mı? (yeniden denenebilir)
function _isTransientError(status, data) {
    if (!status) return true; // ağ hatası (fetch reject)
    if (status === 503 || status === 429) return true;
    const msg = (data?.error?.message || '').toLowerCase();
    if (msg.includes('high demand') || msg.includes('unavailable') ||
        msg.includes('resource_exhausted') || msg.includes('try again')) return true;
    return false;
}

// Kalıcı hata mı? (deneme yapma)
function _isPermanentError(status) {
    return status === 400 || status === 401 || status === 403 || status === 404;
}

// Tek fetch denemesi — dışarıdan gelen timeoutMs ile AbortController
async function _fetchOnce(modelId, payload, timeoutMs = _REQUEST_TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': geminiApiKey
            },
            body: JSON.stringify(payload),
            signal: controller.signal
        });
        const data = await res.json();
        return { res, data };
    } catch (err) {
        if (err.name === 'AbortError') {
            throw Object.assign(new Error('timeout'), { isTimeout: true });
        }
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

// Yeniden deneme mesajını UI'da göster (varsa öncekini güncelle)
function _showRetryToast(attempt) {
    let el = document.getElementById('ai-retry-toast');
    if (!el) {
        el = document.createElement('div');
        el.id = 'ai-retry-toast';
        el.className = 'text-xs text-center text-on-surface-variant py-1 italic';
        chatMessages.appendChild(el);
    }
    el.textContent = `Asistan şu an yoğun, tekrar deniyorum... (${attempt}/${_MAX_RETRIES})`;
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function _removeRetryToast() {
    const el = document.getElementById('ai-retry-toast');
    if (el) el.remove();
}

// Tüm denemeler tükendikten sonra kullanıcı dostu hata + Tekrar dene butonu
function _appendErrorWithRetry(onRetry) {
    const msgDiv = document.createElement('div');
    msgDiv.className = 'flex items-start gap-2 max-w-[85%]';
    msgDiv.innerHTML = `
        <div class="w-8 h-8 shrink-0 rounded-full flex items-center justify-center neo-surface-small mt-1" style="background-color: #F0F2F8; box-shadow: 2px 2px 4px #D1D9E6, -2px -2px 4px rgba(255,255,255,0.7);">
            <span class="material-symbols-rounded text-neon-purple text-sm">smart_toy</span>
        </div>
        <div class="bg-[#F0F2F8] p-3 rounded-2xl rounded-tl-sm text-sm text-on-surface" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px rgba(255,255,255,0.7);">
            <p class="mb-2">Asistan şu an yanıt veremiyor, biraz sonra tekrar dene.</p>
            <button id="ai-retry-btn" class="px-3 py-1 bg-background text-neon-purple rounded-full text-xs font-bold neo-surface-small">Tekrar dene</button>
        </div>
    `;
    chatMessages.appendChild(msgDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    const btn = document.getElementById('ai-retry-btn');
    if (btn) btn.addEventListener('click', () => { msgDiv.remove(); onRetry(); });
}

// Ana retry döngüsü: PRIMARY ile 3 deneme, sonra FALLBACK ile 1 deneme
// _TOTAL_DEADLINE_MS: tüm denemeleri (istek + backoff + fallback) kapsayan sert sınır
async function _geminiRequestWithRetry(payload) {
    let lastErr  = null;
    let lastData = null;

    const deadline = Date.now() + _TOTAL_DEADLINE_MS; // mutlak bitiş zamanı

    // Kalan süreyi ms olarak döndür; 0'ın altına düşmez
    const remaining = () => Math.max(0, deadline - Date.now());

    // Deadline'a göre kısaltılmış per-istek timeout
    const cappedTimeout = () => Math.min(_REQUEST_TIMEOUT_MS, remaining());

    for (let attempt = 1; attempt <= _MAX_RETRIES; attempt++) {
        // Deadline geçtiyse yeni deneme başlatma
        if (remaining() <= 0) break;

        try {
            const { res, data } = await _fetchOnce(_PRIMARY_MODEL, payload, cappedTimeout());
            if (res.ok) return data; // başarı

            lastData = data;

            // Kalıcı hata — doğrudan fırlat
            if (_isPermanentError(res.status)) {
                const err = new Error(data?.error?.message || 'Kalıcı API hatası');
                err.isPermanent  = true;
                err.status       = res.status;
                err.apiErrorData = data;
                throw err;
            }

            // Geçici hata — deadline kalıyorsa bekle ve tekrar dene
            if (_isTransientError(res.status, data) && attempt < _MAX_RETRIES) {
                _showRetryToast(attempt);
                const retryAfterHeader = res.headers?.get?.('Retry-After');
                const wantedDelay = retryAfterHeader
                    ? parseInt(retryAfterHeader, 10) * 1000
                    : _RETRY_DELAYS[attempt - 1] + Math.random() * 500;
                const actualDelay = Math.min(wantedDelay, remaining());
                if (actualDelay <= 0) break; // süre kalmadı, döngüden çık
                await new Promise(r => setTimeout(r, actualDelay));
                continue;
            }
        } catch (err) {
            if (err.isPermanent) throw err; // kalıcı — yukarı taşı
            lastErr = err;
            if (attempt < _MAX_RETRIES && remaining() > 0) {
                _showRetryToast(attempt);
                const wantedDelay = _RETRY_DELAYS[attempt - 1] + Math.random() * 500;
                const actualDelay = Math.min(wantedDelay, remaining());
                if (actualDelay <= 0) break;
                await new Promise(r => setTimeout(r, actualDelay));
            }
        }
    }

    // PRIMARY denemeleri tükendi — yeterli süre varsa FALLBACK modeli dene (tek)
    // Yeterli süre: en az 2 sn (bağlantı kurma payı)
    if (remaining() >= 2_000) {
        try {
            _showRetryToast('fallback');
            const { res: fbRes, data: fbData } = await _fetchOnce(_FALLBACK_MODEL, payload, cappedTimeout());
            if (fbRes.ok) return fbData;
            lastData = fbData;
        } catch (fbErr) {
            lastErr = fbErr;
        }
    }

    // Her şey başarısız — anlamlı hata fırlat
    const finalErr = lastErr || new Error('Tüm denemeler başarısız');
    finalErr.allRetriesExhausted = true;
    throw finalErr;
}
// ──────────────────────────────────────────────────────────────────────────

// Send Message logic
window.sendAiMessage = async function(isSystemResponse = false) {
    // Çift istek koruması: bir istek sürerken yenisini başlatma
    if (_isRequestInFlight) return;

    if (!isSystemResponse) {
        const rawText = chatInput.value.trim();
        const hasImage = Boolean(pendingImageBase64);
        if (!rawText && !hasImage) return;
        
        if (!apiKeyLoaded && apiKeyLoadPromise) {
            await apiKeyLoadPromise;
        }
        if (!geminiApiKey) {
            if (!chatMessages.querySelector('[data-apikey-warning]')) {
                appendMessage('model', 'Sohbeti kullanmak için önce Ayarlar\'dan bir Gemini API anahtarı ekleyin.', true);
            }
            return;
        }

        const displayText = rawText || 'Bu fotoğraftaki yemeğin kalori ve makrolarını tahmin et.';
        const promptText = hasImage && !rawText
            ? 'Bu fotoğraftaki yemeği tanı; yaklaşık gramaj, kalori, protein, karbonhidrat ve yağ değerlerini tahmin et ve kullanıcı onaylarsa kaydetmek için addCalorieLog aracını çağır.'
            : displayText;

        const imgBase64 = pendingImageBase64;
        const imgUrl = pendingImagePreviewUrl;

        // Add user message to UI
        appendMessage('user', displayText, false, imgUrl);
        chatInput.value = '';
        window.clearAiPendingImage();
        
        // Add to history
        if (hasImage) {
            chatHistory.push({
                role: "user",
                parts: [
                    { text: promptText },
                    { inline_data: { mime_type: "image/jpeg", data: imgBase64 } }
                ]
            });
        } else if (chatHistory.length > 0 && chatHistory[chatHistory.length - 1].role === "user" && !chatHistory[chatHistory.length - 1].parts[0].functionResponse && !chatHistory[chatHistory.length - 1].parts.some(p => p.inline_data)) {
            chatHistory[chatHistory.length - 1].parts[0].text += "\n" + promptText;
        } else {
            chatHistory.push({ role: "user", parts: [{ text: promptText }] });
        }
        saveChatHistory();
        syncAiQuickChipsVisibility();
    }

    // Show loading
    appendLoading();
    chatSendBtn.disabled = true;
    chatInput.disabled = true;
    _isRequestInFlight = true;

    try {
        const dynamicInstruction = await buildAiContext();
        
        // Truncate history safely so we never orphan a functionResponse turn
        const trimmedHistory = getSafeTrimmedHistory(10);

        const payload = {
            system_instruction: {
                parts: { text: dynamicInstruction }
            },
            contents: trimmedHistory,
            tools: aiTools,
            generationConfig: {
                maxOutputTokens: 2048,
                temperature: 0.7
            }
        };

        let data = await _geminiRequestWithRetry(payload);
        let candidate = data.candidates?.[0];
        let functionCallParts = candidate?.content?.parts?.filter(p => p.functionCall) || [];
        let modelText = extractCandidateText(candidate);

        if (_isAbnormalFinish(candidate, functionCallParts, modelText)) {
            console.warn("Gemini abnormal finishReason on primary, retrying fallback:", candidate?.finishReason, modelText);
            try {
                const fb = await _fetchOnce(_FALLBACK_MODEL, payload, _REQUEST_TIMEOUT_MS);
                if (fb.res.ok && fb.data?.candidates?.[0]) {
                    data = fb.data;
                    candidate = data.candidates[0];
                    functionCallParts = candidate?.content?.parts?.filter(p => p.functionCall) || [];
                    modelText = extractCandidateText(candidate);
                }
            } catch (fbErr) {
                console.warn("Fallback after abnormal finish failed:", fbErr);
            }
        }
        
        _removeRetryToast();
        removeLoading();

        if (functionCallParts.length > 0) {
            // Kaydet ki response dönebilelim
            pendingFunctionCalls = functionCallParts.map(p => p.functionCall);
            // Modele ait çağrıyı history'ye olduğu gibi ekle (Gemini şartı)
            chatHistory.push({ role: "model", parts: candidate.content.parts });
            
            const isReadOnly = pendingFunctionCalls.every(isReadOnlyAiToolCall);
            
            if (isReadOnly) {
                window.confirmFunctionCall(true);
            } else {
                showFunctionConfirmation(pendingFunctionCalls);
            }
        } else if (modelText) {
            appendMessage('model', modelText);
            chatHistory.push({ role: "model", parts: [{ text: modelText }] });
            saveChatHistory();
        } else {
            appendMessage('model', 'Üzgünüm, cevap oluşturulamadı.');
        }

    } catch (err) {
        _removeRetryToast();
        removeLoading();
        console.error("Gemini request failed:", err);

        // API anahtarı geçersiz (kalıcı 400)
        if (err.isPermanent && err.status === 400 &&
            (err.apiErrorData?.error?.message || '').includes('API key not valid')) {
            appendMessage('model', 'API anahtarınız geçersiz görünüyor, Ayarlar\'dan kontrol edin.', true);
        } else if (err.allRetriesExhausted || err.isPermanent) {
            // Tüm denemeler veya kalıcı hata — Tekrar dene butonu
            _appendErrorWithRetry(() => window.sendAiMessage(true));
        } else {
            _appendErrorWithRetry(() => window.sendAiMessage(true));
        }
    } finally {
        _isRequestInFlight = false;
        if (!pendingFunctionCalls || pendingFunctionCalls.length === 0) {
            chatSendBtn.disabled = false;
            chatInput.disabled = false;
            _safeFocusChatInput();
        }
    }
};

window.showFunctionConfirmation = function(funcCalls) {
    let combinedTitle = "Çoklu İşlem Onayı";
    if (funcCalls.length === 1) combinedTitle = "İşlem Onayı";
    let descriptions = [];
    
    funcCalls.forEach((funcCall, index) => {
        const args = funcCall.args;
        let desc = "";

        if (funcCall.name === "addShoppingItems") {
            const itemsList = args.items || [];
            let displayItems = itemsList;
            if (typeof itemsList === "string") displayItems = [itemsList];
            desc = `🛒 Alışveriş: ${displayItems.join(', ')}`;
        } else if (funcCall.name === "addFinanceTransaction") {
            const t = args.type === 'expense' ? 'Gider' : 'Gelir';
            const datePart = args.dateStr ? `, ${args.dateStr}` : '';
            const notePart = args.note ? ` [${args.note}]` : '';
            desc = `💰 Finans: ${formatAiMoney(args.amount)} ${t} (${args.description}${datePart})${notePart}`;
        } else if (funcCall.name === "delete_finance_transaction") {
            const amtPart = args.amount ? ` (${formatAiMoney(args.amount)})` : '';
            const datePart = args.dateStr ? ` [${args.dateStr}]` : '';
            desc = `🗑️ İşlem Sil: ${args.title || ''}${amtPart}${datePart}`;
        } else if (funcCall.name === "add_finance_category") {
            desc = `🏷️ Harcama Türü Ekle: ${args.name || ''}`;
        } else if (funcCall.name === "delete_finance_category") {
            desc = `🗑️ Harcama Türü Sil: ${args.name || ''}`;
        } else if (funcCall.name === "add_payment_method") {
            const pmType = args.type ? ` (${args.type})` : '';
            desc = `💳 Ödeme Yöntemi Ekle: ${args.name || ''}${pmType}`;
        } else if (funcCall.name === "delete_payment_method") {
            desc = `🗑️ Ödeme Yöntemi Sil: ${args.name || ''}`;
        } else if (funcCall.name === "addWaterLog") {
            desc = `💧 Su: ${args.amount} ml`;
        } else if (funcCall.name === "addCalorieLog") {
            desc = `🍎 Besin: ${args.foodName} (${args.kcal} kcal)`;
        } else if (funcCall.name === "get_calorie_goal" || funcCall.name === "get_water_goal") {
            desc = `🔍 Veri Okuma: ${funcCall.name}`;
        } else if (funcCall.name === "update_calorie_goal") {
            desc = `🎯 Kalori Hedefi: ${args.calories} kcal`;
        } else if (funcCall.name === "update_water_goal") {
            desc = `💧 Su Hedefi: ${args.waterGoal} ml`;
        } else if (funcCall.name === "add_book") {
            desc = `📚 Kitap Ekle: ${args.title}`;
        } else if (funcCall.name === "update_book_progress") {
            desc = `📖 Kitap İlerlemesi: ${args.title} (${args.page}. sayfa)`;
        } else if (funcCall.name === "add_media") {
            desc = `🎬 Medya Ekle: ${args.title}`;
        } else if (funcCall.name === "update_media_status") {
            desc = `📺 Medya Durumu: ${args.title} (${args.status})`;
        } else if (funcCall.name === "add_subscription") {
            const dayText = args.dayOfMonth ? `her ayın ${args.dayOfMonth}. günü` : 'bugünden itibaren';
            desc = `🔁 Sabit Gider Ekle: ${args.title} (${formatAiMoney(args.amount)}, ${dayText})`;
        } else if (funcCall.name === "toggle_subscription") {
            const actionText = args.active ? 'Aktif Et' : 'Durdur';
            desc = `🔁 Sabit Gider ${actionText}: ${args.title || ''}`;
        } else if (funcCall.name === "delete_subscription") {
            const extra = args.deleteTransactions ? ' (üretilen işlemler dahil)' : ' (sadece sabit gider)';
            desc = `🗑️ Sabit Gider Sil: ${args.title || ''}${extra}`;
        } else if (funcCall.name === "set_finance_currency") {
            desc = `💱 Para Birimi Değiştir: ${String(args.currency || '').toUpperCase()}`;
        } else if (funcCall.name === "update_profile_data") {
            const labels = { weight: 'Kilo', height: 'Boy', age: 'Yaş', gender: 'Cinsiyet', goal: 'Hedef', activity: 'Aktivite', waist: 'Bel', neck: 'Boyun', hip: 'Kalça', wrist: 'Bilek' };
            const parts = Object.entries(args || {})
                .filter(([k, v]) => labels[k] && v !== undefined && v !== null && v !== '')
                .map(([k, v]) => `${labels[k]}: ${v}`);
            desc = `👤 Profil Güncelle: ${parts.join(', ') || 'Bilgiler'}`;
        } else if (funcCall.name === "start_challenge") {
            const cNames = { pushup: '100 Şınav', situp: '100 Mekik', pullup: '50 Barfiks' };
            desc = `💪 Hedef Program Başlat: ${cNames[args.type] || args.type} (Başlangıç max: ${args.initialMax})`;
        } else if (funcCall.name === "log_challenge_day") {
            const cNames = { pushup: '100 Şınav', situp: '100 Mekik', pullup: '50 Barfiks' };
            const setsInfo = Array.isArray(args.sets) && args.sets.length ? ` (${args.sets.join('-')})` : ' (hedef setler)';
            desc = `✅ Hedef Gün Kaydet: ${cNames[args.type] || args.type}${setsInfo}`;
        } else if (funcCall.name === "create_new_program") {
            desc = `🏋️ Yeni Program: ${args.name || 'Program'}`;
        } else if (funcCall.name === "add_day_to_program") {
            desc = `📅 Gün Ekle: ${args.program_name || ''} → ${args.day_name || ''}`;
        } else if (funcCall.name === "add_exercise_to_day") {
            desc = `➕ Hareket Ekle: ${args.exercise_name || ''} (${args.program_name || ''} / ${args.day_name || ''})`;
        } else if (funcCall.name === "delete_day") {
            desc = `🗑️ Gün Sil: ${args.program_name || ''} → ${args.day_name || ''}`;
        } else if (funcCall.name === "remove_exercise_from_day") {
            desc = `🗑️ Hareket Sil: ${args.exercise_name || ''} (${args.program_name || ''} / ${args.day_name || ''})`;
        } else if (funcCall.name === "update_exercise_sets") {
            desc = `✏️ Set Güncelle: ${args.exercise_name || ''} → ${args.new_sets ?? args.sets ?? ''} set`;
        } else if (funcCall.name === "add_med_item") {
            const cLabels = { ilac: 'İlaç', takviye: 'Takviye', vitamin: 'Vitamin' };
            const tStr = Array.isArray(args.times) && args.times.length ? args.times.join(', ') : '';
            const stStr = args.stockCount !== undefined && args.stockCount !== null && args.stockCount !== '' ? `, Stok: ${args.stockCount}` : '';
            desc = `💊 ${cLabels[args.category] || 'Ürün'} Ekle: ${args.name || ''} (${args.timing || 'Fark etmez'}${tStr ? ', ' + tStr : ''}${stStr})`;
        } else if (funcCall.name === "delete_med_item") {
            desc = `🗑️ İlaç/Takviye Sil: ${args.name || ''}`;
        } else if (funcCall.name === "log_med_dose") {
            const sLabels = { taken: 'Alındı', snoozed: '15 dk Ertelendi', skipped: 'Atlandı' };
            desc = `✅ Doz İşaretle: ${args.name || ''} → ${sLabels[args.status] || args.status}${args.time ? ` (${args.time})` : ''}`;
        } else if (funcCall.name === "restock_med_item") {
            desc = `📦 Stok Ekle: ${args.name || ''} (+${args.amount || 0})`;
        } else if (funcCall.name === "add_med_symptom") {
            desc = `🩺 Belirti Kaydet: ${args.name || ''} (Şiddet ${args.severity || 3}/5)`;
        } else {
            desc = `⚙️ İşlem: ${funcCall.name}`;
        }
        descriptions.push(`${index + 1}) ${desc}`);
    });

    const msgDiv = document.createElement('div');
    msgDiv.id = "pending-func-card";
    msgDiv.className = `flex flex-col gap-2 p-4 rounded-2xl bg-[#F7F9FF] border border-outline-variant/30 w-[85%] mx-auto my-2`;
    msgDiv.style.boxShadow = "4px 4px 8px #D1D9E6, -4px -4px 8px #FFFFFF";
    
    msgDiv.innerHTML = `
        <div class="flex items-center gap-2 mb-1">
            <span class="material-symbols-rounded text-neon-purple text-lg">psychology</span>
            <span class="font-bold text-sm text-[#1E293B]">${combinedTitle}</span>
        </div>
        <p class="text-sm text-[#64748B] mb-2 whitespace-pre-wrap">Şunlar eklensin mi?\n${escapeHtml(descriptions.join('\n'))}</p>
        <div class="flex gap-3">
            <button onclick="window.confirmFunctionCall()" class="flex-1 py-2 rounded-xl bg-neon-purple text-white text-xs font-bold transition-transform active:scale-95" style="box-shadow: 2px 2px 5px #D1D9E6, -2px -2px 5px #FFFFFF;">Evet</button>
            <button onclick="window.rejectFunctionCall()" class="flex-1 py-2 rounded-xl bg-background text-[#64748B] text-xs font-bold transition-transform active:scale-95" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px #FFFFFF;">Hayır</button>
        </div>
    `;

    chatMessages.appendChild(msgDiv);
    setTimeout(() => { chatMessages.scrollTop = chatMessages.scrollHeight; }, 50);
};

window.confirmFunctionCall = async function(isSilent = false) {
    if (!isSilent) {
        const card = document.getElementById("pending-func-card");
        if (card) card.innerHTML = `<p class="text-xs text-neon-purple font-bold text-center py-2">Onaylandı, işleniyor...</p>`;
    }
    
    let allResponses = [];

    for (const funcCall of pendingFunctionCalls) {
        let status = "success";
        let message = "İşlem başarıyla tamamlandı.";

        try {
            if (funcCall.name === "addShoppingItems") {
                let items = funcCall.args.items || [];
                
                if (typeof items === "string") {
                    items = items.split(",").map(i => i.trim()).filter(i => i);
                }
                if (!Array.isArray(items) || items.length === 0) throw new Error("Eklenecek ürün bulunamadı.");
                
                let finalItems = [];
                items.forEach(i => {
                    if (typeof i === 'string' && i.includes(',')) {
                        finalItems.push(...i.split(",").map(x => x.trim()).filter(x => x));
                    } else if (typeof i === 'string') {
                        finalItems.push(i.trim());
                    }
                });
                
                const promises = finalItems.map(itemName => {
                    return addDoc(collection(db, "users", currentUid, "shoppingList"), {
                        title: itemName,
                        done: false,
                        createdAt: serverTimestamp()
                    });
                });
                await Promise.all(promises);
                
            } else if (funcCall.name === "addFinanceTransaction") {
                const amount = parseFloat(funcCall.args.amount);
                if (isNaN(amount) || amount <= 0) throw new Error("Geçersiz veya eksik işlem tutarı.");

                const txType = funcCall.args.type === 'expense' ? 'expense' : 'income';
                let categoryId = null;
                let pmId = null;

                if (txType === 'expense') {
                    categoryId = funcCall.args.categoryId || null;
                    pmId = funcCall.args.paymentMethodId || null;
                    if (!pmId) {
                        const pmSnap = await getDocs(query(collection(db, "users", currentUid, "finance_payment_methods"), limit(1)));
                        if (!pmSnap.empty) {
                            pmId = pmSnap.docs[0].id;
                        }
                    }
                }

                // Yerel tarih kullan (opsiyonel YYYY-MM-DD desteği)
                const now = new Date();
                const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                const reqDate = typeof funcCall.args.dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(funcCall.args.dateStr.trim())
                    ? funcCall.args.dateStr.trim()
                    : formatLocalDateYMD(now);
                const noteStr = typeof funcCall.args.note === 'string' ? funcCall.args.note.trim().slice(0, 200) : '';

                const txData = {
                    title: (funcCall.args.description || "AI İşlemi").trim(),
                    amount: amount,
                    type: txType,
                    categoryId,
                    paymentMethodId: pmId,
                    dateStr: reqDate,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                };
                if (noteStr) txData.note = noteStr;

                const batch = writeBatch(db);
                const newTxRef = doc(collection(db, "users", currentUid, "finance_transactions"));
                batch.set(newTxRef, txData);

                if (reqDate.startsWith(curYm)) {
                    const sumSnap = await getDoc(getDailySummaryRef(currentUid));
                    const currentBalance = sumSnap.exists() ? (sumSnap.data().monthlyBalance || 0) : 0;
                    const delta = txType === 'income' ? amount : -amount;
                    batch.set(getDailySummaryRef(currentUid), {
                        monthlyBalance: currentBalance + delta
                    }, { merge: true });
                }
                await batch.commit();
                invalidateAiContextCache();
                message = `${formatAiMoney(amount)} ${txType === 'income' ? 'gelir' : 'gider'} (${txData.title}, ${reqDate}) eklendi.`;

            } else if (funcCall.name === "get_finance_summary") {
                const now = new Date();
                const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                const reqMonth = (funcCall.args?.month && /^\d{4}-\d{2}$/.test(funcCall.args.month))
                    ? funcCall.args.month
                    : curYm;

                const [reqY, reqM] = reqMonth.split('-').map(Number);
                const prevDate = new Date(reqY, reqM - 2, 1);
                const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

                const [txSnap, prevTxSnap, catSnap, pmSnap, subsSnap] = await Promise.all([
                    getDocs(query(
                        collection(db, "users", currentUid, "finance_transactions"),
                        where("dateStr", ">=", `${reqMonth}-01`),
                        where("dateStr", "<=", `${reqMonth}-31`),
                        limit(500)
                    )),
                    getDocs(query(
                        collection(db, "users", currentUid, "finance_transactions"),
                        where("dateStr", ">=", `${prevMonth}-01`),
                        where("dateStr", "<=", `${prevMonth}-31`),
                        limit(500)
                    )).catch(() => null),
                    getDocs(query(collection(db, "users", currentUid, "finance_categories"), limit(50))),
                    getDocs(query(collection(db, "users", currentUid, "finance_payment_methods"), limit(50))),
                    getDocs(query(collection(db, "users", currentUid, "finance_subscriptions"), limit(50)))
                ]);

                const catMap = {};
                catSnap.forEach(d => { catMap[d.id] = d.data().name || 'Diğer'; });
                const pmMap = {};
                pmSnap.forEach(d => { pmMap[d.id] = d.data().name || 'Diğer'; });

                let totalIncome = 0;
                let totalExpense = 0;
                let fixedExpense = 0;
                let variableExpense = 0;
                const byCategory = {};
                const byPaymentMethod = {};
                const expenses = [];
                const recent = [];

                txSnap.forEach(d => {
                    const tx = d.data();
                    const amt = parseFloat(tx.amount) || 0;
                    if (tx.type === 'income') {
                        totalIncome += amt;
                    } else if (tx.type === 'expense') {
                        totalExpense += amt;
                        if (tx.subscriptionId) fixedExpense += amt;
                        else variableExpense += amt;
                        const cName = (tx.categoryId && catMap[tx.categoryId]) ? catMap[tx.categoryId] : 'Diğer';
                        byCategory[cName] = (byCategory[cName] || 0) + amt;
                        const pName = (tx.paymentMethodId && pmMap[tx.paymentMethodId]) ? pmMap[tx.paymentMethodId] : 'Belirtilmemiş';
                        byPaymentMethod[pName] = (byPaymentMethod[pName] || 0) + amt;
                        expenses.push({ title: tx.title || 'Gider', amount: amt, dateStr: tx.dateStr || '', category: cName });
                    }
                    recent.push({ dateStr: tx.dateStr || '', title: tx.title || '', type: tx.type, amount: amt });
                });

                const net = totalIncome - totalExpense;
                const savingsRate = totalIncome > 0 ? Math.round((net / totalIncome) * 100) : null;
                const daysInReqMonth = new Date(reqY, reqM, 0).getDate();
                const elapsedDays = reqMonth === curYm ? Math.max(1, now.getDate()) : daysInReqMonth;
                const dailyAvg = totalExpense / elapsedDays;

                let prevExpense = 0;
                let prevIncome = 0;
                if (prevTxSnap) {
                    prevTxSnap.forEach(d => {
                        const tx = d.data();
                        const amt = parseFloat(tx.amount) || 0;
                        if (tx.type === 'income') prevIncome += amt;
                        else if (tx.type === 'expense') prevExpense += amt;
                    });
                }

                let upcomingSubs = [];
                let upcomingTotal = 0;
                if (reqMonth === curYm) {
                    const todayDay = now.getDate();
                    subsSnap.forEach(d => {
                        const s = d.data();
                        const amt = parseFloat(s.amount) || 0;
                        if (s.active !== false && (s.dayOfMonth || 1) > todayDay) {
                            upcomingTotal += amt;
                            upcomingSubs.push(`${s.title || 'Sabit Gider'} (${formatAiMoney(amt)}, ayın ${s.dayOfMonth}. günü)`);
                        }
                    });
                }

                recent.sort((a, b) => (b.dateStr || '').localeCompare(a.dateStr || ''));
                expenses.sort((a, b) => b.amount - a.amount);

                const catBreakdown = Object.entries(byCategory)
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => `${k}: ${formatAiMoney(v)} (%${totalExpense > 0 ? Math.round((v / totalExpense) * 100) : 0})`)
                    .join(', ');
                const pmBreakdown = Object.entries(byPaymentMethod)
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => `${k}: ${formatAiMoney(v)}`)
                    .join(', ');
                const top3Str = expenses.slice(0, 3)
                    .map(e => `${e.title} (${formatAiMoney(e.amount)}, ${e.category}, ${e.dateStr})`)
                    .join(' | ');
                const recentStr = recent.slice(0, 5)
                    .map(r => `${r.dateStr} ${r.title} (${r.type === 'income' ? '+' : '-'}${formatAiMoney(r.amount)})`)
                    .join(' | ');

                const parts = [
                    `${reqMonth} Aylık Analiz (${getAiFinCurrency()}) -> Gelir: ${formatAiMoney(totalIncome)}, Gider: ${formatAiMoney(totalExpense)}, Net: ${formatAiMoney(net)} (${txSnap.size} işlem).`,
                    `Günlük Ort. Harcama: ${formatAiMoney(Math.round(dailyAvg))} (${elapsedDays} gün).`
                ];
                if (savingsRate !== null) parts.push(`Tasarruf Oranı: %${savingsRate}.`);
                if (totalExpense > 0) {
                    const fixedPct = Math.round((fixedExpense / totalExpense) * 100);
                    parts.push(`Sabit/Değişken Gider: Sabit ${formatAiMoney(fixedExpense)} (%${fixedPct}), Değişken ${formatAiMoney(variableExpense)} (%${100 - fixedPct}).`);
                }
                if (reqMonth === curYm) {
                    parts.push(`Ay Sonu Tahmini Bakiye: ${formatAiMoney(net - upcomingTotal)} (kalan ${upcomingSubs.length} sabit gider: ${formatAiMoney(upcomingTotal)}).`);
                }
                if (prevExpense > 0) {
                    const diffPct = Math.round(((totalExpense - prevExpense) / prevExpense) * 100);
                    parts.push(`Önceki Ay (${prevMonth}): Gider ${formatAiMoney(prevExpense)} (${diffPct >= 0 ? '+' : ''}%${diffPct} değişim), Gelir ${formatAiMoney(prevIncome)}.`);
                }
                if (catBreakdown) parts.push(`Kategori Dağılımı: ${catBreakdown}.`);
                if (pmBreakdown) parts.push(`Ödeme Yöntemi Dağılımı: ${pmBreakdown}.`);
                if (top3Str) parts.push(`En Yüksek 3 Harcama: ${top3Str}.`);
                if (upcomingSubs.length > 0) parts.push(`Yaklaşan Sabit Giderler: ${upcomingSubs.join(' | ')}.`);
                if (recentStr) parts.push(`Son 5 İşlem: ${recentStr}.`);

                message = parts.join(' ');

            } else if (funcCall.name === "get_finance_transactions") {
                const args = funcCall.args || {};
                const now = new Date();
                const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                const monthArg = typeof args.month === 'string' ? args.month.trim() : '';
                const maxRes = Math.min(30, Math.max(1, parseInt(args.maxResults, 10) || 15));

                let txQuery;
                if (monthArg === 'all') {
                    txQuery = query(collection(db, "users", currentUid, "finance_transactions"), limit(250));
                } else {
                    const targetMonth = /^\d{4}-\d{2}$/.test(monthArg) ? monthArg : curYm;
                    txQuery = query(
                        collection(db, "users", currentUid, "finance_transactions"),
                        where("dateStr", ">=", `${targetMonth}-01`),
                        where("dateStr", "<=", `${targetMonth}-31`),
                        limit(500)
                    );
                }

                const [txSnap, catSnap, pmSnap] = await Promise.all([
                    getDocs(txQuery),
                    getDocs(query(collection(db, "users", currentUid, "finance_categories"), limit(50))),
                    getDocs(query(collection(db, "users", currentUid, "finance_payment_methods"), limit(50)))
                ]);

                const catMap = {};
                catSnap.forEach(d => { catMap[d.id] = d.data().name || 'Diğer'; });
                const pmMap = {};
                pmSnap.forEach(d => { pmMap[d.id] = d.data().name || ''; });

                const qText = (args.queryText || '').trim().toLowerCase();
                const catFilter = (args.categoryName || '').trim().toLowerCase();
                const typeFilter = (args.type === 'expense' || args.type === 'income') ? args.type : '';

                const matched = [];
                let sumIncome = 0;
                let sumExpense = 0;

                txSnap.forEach(d => {
                    const tx = d.data();
                    if (typeFilter && tx.type !== typeFilter) return;
                    const cName = (tx.categoryId && catMap[tx.categoryId]) ? catMap[tx.categoryId] : '';
                    if (catFilter && !cName.toLowerCase().includes(catFilter)) return;
                    const hay = `${tx.title || ''} ${tx.note || ''}`.toLowerCase();
                    if (qText && !hay.includes(qText)) return;

                    const amt = parseFloat(tx.amount) || 0;
                    if (tx.type === 'income') sumIncome += amt;
                    else sumExpense += amt;

                    matched.push({
                        dateStr: tx.dateStr || '',
                        title: tx.title || 'İşlem',
                        type: tx.type,
                        amount: amt,
                        cat: cName,
                        pm: (tx.paymentMethodId && pmMap[tx.paymentMethodId]) ? pmMap[tx.paymentMethodId] : '',
                        note: tx.note || ''
                    });
                });

                matched.sort((a, b) => (b.dateStr || '').localeCompare(a.dateStr || ''));
                if (matched.length === 0) {
                    message = "Bu kriterlere uyan finans işlemi bulunamadı.";
                } else {
                    const lines = matched.slice(0, maxRes).map(m => {
                        const sign = m.type === 'income' ? '+' : '-';
                        const extra = [m.cat, m.pm, m.note].filter(Boolean).join(', ');
                        return `${m.dateStr} | ${m.title}: ${sign}${formatAiMoney(m.amount)}${extra ? ` (${extra})` : ''}`;
                    });
                    message = `${matched.length} işlem bulundu (Gelir: ${formatAiMoney(sumIncome)}, Gider: ${formatAiMoney(sumExpense)}). Liste: ${lines.join(' ; ')}`;
                }

            } else if (funcCall.name === "delete_finance_transaction") {
                const titleQuery = (funcCall.args?.title || '').trim().toLowerCase();
                if (!titleQuery) throw new Error("Silinecek işlem başlığı belirtilmedi.");
                const targetAmt = funcCall.args?.amount !== undefined && funcCall.args?.amount !== null && funcCall.args?.amount !== ''
                    ? parseFloat(funcCall.args.amount) : null;
                const targetDate = typeof funcCall.args?.dateStr === 'string' ? funcCall.args.dateStr.trim() : '';

                const txSnap = await getDocs(query(collection(db, "users", currentUid, "finance_transactions"), limit(200)));
                const candidates = [];
                txSnap.forEach(d => {
                    const data = d.data();
                    const t = (data.title || '').trim().toLowerCase();
                    if (!t.includes(titleQuery)) return;
                    if (targetDate && data.dateStr !== targetDate) return;
                    if (targetAmt !== null && !isNaN(targetAmt) && Math.abs((parseFloat(data.amount) || 0) - targetAmt) > 0.01) return;
                    candidates.push({ id: d.id, exact: t === titleQuery, ...data });
                });

                if (candidates.length === 0) throw new Error(`'${funcCall.args.title}' ile eşleşen bir işlem bulunamadı.`);
                candidates.sort((a, b) => {
                    if (a.exact !== b.exact) return a.exact ? -1 : 1;
                    return (b.dateStr || '').localeCompare(a.dateStr || '');
                });
                const chosen = candidates[0];
                const amt = parseFloat(chosen.amount) || 0;
                const now = new Date();
                const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

                const batch = writeBatch(db);
                batch.delete(doc(db, "users", currentUid, "finance_transactions", chosen.id));
                if (chosen.dateStr && chosen.dateStr.startsWith(curYm)) {
                    const sumSnap = await getDoc(getDailySummaryRef(currentUid));
                    const currentBalance = sumSnap.exists() ? (sumSnap.data().monthlyBalance || 0) : 0;
                    const reverseDelta = chosen.type === 'income' ? -amt : amt;
                    batch.set(getDailySummaryRef(currentUid), {
                        monthlyBalance: currentBalance + reverseDelta
                    }, { merge: true });
                }
                await batch.commit();
                invalidateAiContextCache();
                message = `'${chosen.title}' (${formatAiMoney(amt)}, ${chosen.dateStr || ''}) işlemi silindi.`;

            } else if (funcCall.name === "list_finance_categories") {
                const catSnap = await getDocs(query(collection(db, "users", currentUid, "finance_categories"), limit(50)));
                if (catSnap.empty) {
                    message = "Kayıtlı harcama türü bulunmuyor.";
                } else {
                    const names = catSnap.docs.map(d => d.data().name || 'İsimsiz');
                    message = `Harcama Türleri (${names.length} adet): ${names.join(', ')}`;
                }

            } else if (funcCall.name === "add_finance_category") {
                const name = (funcCall.args?.name || '').trim().slice(0, 40);
                if (!name) throw new Error("Harcama türü adı boş olamaz.");
                const catSnap = await getDocs(query(collection(db, "users", currentUid, "finance_categories"), limit(50)));
                const exists = catSnap.docs.some(d => (d.data().name || '').trim().toLowerCase() === name.toLowerCase());
                if (exists) {
                    message = `'${name}' harcama türü zaten mevcut.`;
                } else {
                    await addDoc(collection(db, "users", currentUid, "finance_categories"), {
                        name,
                        icon: 'category',
                        createdAt: serverTimestamp()
                    });
                    invalidateAiContextCache();
                    message = `'${name}' harcama türü eklendi.`;
                }

            } else if (funcCall.name === "delete_finance_category") {
                const nameQuery = (funcCall.args?.name || '').trim().toLowerCase();
                if (!nameQuery) throw new Error("Silinecek harcama türü adı belirtilmedi.");
                const catSnap = await getDocs(query(collection(db, "users", currentUid, "finance_categories"), limit(50)));
                const target = catSnap.docs.find(d => (d.data().name || '').trim().toLowerCase() === nameQuery)
                    || catSnap.docs.find(d => (d.data().name || '').trim().toLowerCase().includes(nameQuery));
                if (!target) throw new Error(`'${funcCall.args.name}' adlı harcama türü bulunamadı.`);
                const deletedName = target.data().name || funcCall.args.name;
                await deleteDoc(doc(db, "users", currentUid, "finance_categories", target.id));
                invalidateAiContextCache();
                message = `'${deletedName}' harcama türü silindi.`;

            } else if (funcCall.name === "list_payment_methods") {
                const pmSnap = await getDocs(query(collection(db, "users", currentUid, "finance_payment_methods"), limit(50)));
                if (pmSnap.empty) {
                    message = "Kayıtlı ödeme yöntemi bulunmuyor.";
                } else {
                    const list = pmSnap.docs.map(d => {
                        const p = d.data();
                        return `${p.name || 'İsimsiz'}${p.type ? ` (${p.type})` : ''}`;
                    });
                    message = `Ödeme Yöntemleri (${list.length} adet): ${list.join(', ')}`;
                }

            } else if (funcCall.name === "add_payment_method") {
                const name = (funcCall.args?.name || '').trim().slice(0, 40);
                if (!name) throw new Error("Ödeme yöntemi adı boş olamaz.");
                const rawType = (funcCall.args?.type || '').trim();
                const pmType = (rawType === 'Nakit' || rawType === 'Kart')
                    ? rawType
                    : (name.toLowerCase().includes('nakit') ? 'Nakit' : 'Kart');

                const pmSnap = await getDocs(query(collection(db, "users", currentUid, "finance_payment_methods"), limit(50)));
                const exists = pmSnap.docs.some(d => (d.data().name || '').trim().toLowerCase() === name.toLowerCase());
                if (exists) {
                    message = `'${name}' ödeme yöntemi zaten mevcut.`;
                } else {
                    await addDoc(collection(db, "users", currentUid, "finance_payment_methods"), {
                        name,
                        type: pmType,
                        icon: 'credit_card',
                        createdAt: serverTimestamp()
                    });
                    invalidateAiContextCache();
                    message = `'${name}' (${pmType}) ödeme yöntemi eklendi.`;
                }

            } else if (funcCall.name === "delete_payment_method") {
                const nameQuery = (funcCall.args?.name || '').trim().toLowerCase();
                if (!nameQuery) throw new Error("Silinecek ödeme yöntemi adı belirtilmedi.");
                const pmSnap = await getDocs(query(collection(db, "users", currentUid, "finance_payment_methods"), limit(50)));
                const target = pmSnap.docs.find(d => (d.data().name || '').trim().toLowerCase() === nameQuery)
                    || pmSnap.docs.find(d => (d.data().name || '').trim().toLowerCase().includes(nameQuery));
                if (!target) throw new Error(`'${funcCall.args.name}' adlı ödeme yöntemi bulunamadı.`);
                const deletedName = target.data().name || funcCall.args.name;
                await deleteDoc(doc(db, "users", currentUid, "finance_payment_methods", target.id));
                invalidateAiContextCache();
                message = `'${deletedName}' ödeme yöntemi silindi.`;

            } else if (funcCall.name === "list_subscriptions") {
                const [subsSnap, catSnap] = await Promise.all([
                    getDocs(query(collection(db, "users", currentUid, "finance_subscriptions"), limit(50))),
                    getDocs(query(collection(db, "users", currentUid, "finance_categories"), limit(50)))
                ]);
                const catMap = {};
                catSnap.forEach(d => { catMap[d.id] = d.data().name || ''; });

                if (subsSnap.empty) {
                    message = "Kayıtlı aylık sabit gider bulunmuyor.";
                } else {
                    let activeTotal = 0;
                    const lines = [];
                    subsSnap.forEach(d => {
                        const s = d.data();
                        const amt = parseFloat(s.amount) || 0;
                        const isActive = s.active !== false;
                        if (isActive) activeTotal += amt;
                        const catText = (s.categoryId && catMap[s.categoryId]) ? `, ${catMap[s.categoryId]}` : '';
                        lines.push(`${s.title || 'Sabit Gider'}: ${formatAiMoney(amt)} (Her ayın ${s.dayOfMonth || 1}. günü${catText}, ${isActive ? 'Aktif' : 'Pasif'})`);
                    });
                    message = `Aylık Sabit Giderler (${lines.length} adet, aktif toplam ${formatAiMoney(activeTotal)}/ay): ${lines.join(' | ')}`;
                }

            } else if (funcCall.name === "add_subscription") {
                const title = (funcCall.args?.title || '').trim();
                const amount = parseFloat(funcCall.args?.amount);
                if (!title) throw new Error("Sabit gider adı eksik.");
                if (isNaN(amount) || amount <= 0) throw new Error("Geçersiz tutar.");

                const now = new Date();
                const todayStr = formatLocalDateYMD(now);
                const parsedDay = parseInt(funcCall.args?.dayOfMonth, 10);
                const dayOfMonth = (!isNaN(parsedDay) && parsedDay >= 1 && parsedDay <= 31) ? parsedDay : now.getDate();

                let pmId = funcCall.args?.paymentMethodId || null;
                if (!pmId) {
                    const pmSnap = await getDocs(query(collection(db, "users", currentUid, "finance_payment_methods"), limit(1)));
                    if (!pmSnap.empty) pmId = pmSnap.docs[0].id;
                }
                const categoryId = funcCall.args?.categoryId || null;

                const subId = "sub_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
                const occurrences = getPendingSubscriptionOccurrences({
                    startDateStr: todayStr,
                    dayOfMonth,
                    lastGeneratedMonth: null,
                    todayDate: now
                });
                const lastGeneratedMonth = occurrences.length > 0 ? occurrences[occurrences.length - 1].monthKey : null;

                const batch = writeBatch(db);
                batch.set(doc(db, "users", currentUid, "finance_subscriptions", subId), {
                    title,
                    amount,
                    categoryId,
                    paymentMethodId: pmId,
                    dayOfMonth,
                    startDateStr: todayStr,
                    active: true,
                    lastGeneratedMonth,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                });

                let currentMonthAddedExpense = 0;
                const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                occurrences.forEach(occ => {
                    const txId = `sub_${subId}_${occ.monthKey}`;
                    batch.set(doc(db, "users", currentUid, "finance_transactions", txId), {
                        title,
                        amount,
                        type: 'expense',
                        categoryId,
                        paymentMethodId: pmId,
                        dateStr: occ.dateStr,
                        subscriptionId: subId,
                        subscriptionMonth: occ.monthKey,
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp()
                    });
                    if (occ.monthKey === curYm) currentMonthAddedExpense += amount;
                });

                if (currentMonthAddedExpense > 0) {
                    const sumSnap = await getDoc(getDailySummaryRef(currentUid));
                    const currentBalance = sumSnap.exists() ? (sumSnap.data().monthlyBalance || 0) : 0;
                    batch.set(getDailySummaryRef(currentUid), {
                        monthlyBalance: currentBalance - currentMonthAddedExpense
                    }, { merge: true });
                }

                await batch.commit();
                invalidateAiContextCache();
                message = `'${title}' (${formatAiMoney(amount)}, her ayın ${dayOfMonth}. günü) aylık sabit gider olarak eklendi.`;

            } else if (funcCall.name === "toggle_subscription") {
                const titleQuery = (funcCall.args?.title || '').trim().toLowerCase();
                if (!titleQuery) throw new Error("Sabit gider adı belirtilmedi.");
                const nextActive = Boolean(funcCall.args?.active);
                const subsSnap = await getDocs(query(collection(db, "users", currentUid, "finance_subscriptions"), limit(50)));
                const target = subsSnap.docs.find(d => (d.data().title || '').trim().toLowerCase() === titleQuery)
                    || subsSnap.docs.find(d => (d.data().title || '').trim().toLowerCase().includes(titleQuery));
                if (!target) throw new Error(`'${funcCall.args.title}' adlı sabit gider bulunamadı.`);
                const subTitle = target.data().title || funcCall.args.title;
                await updateDoc(doc(db, "users", currentUid, "finance_subscriptions", target.id), {
                    active: nextActive,
                    updatedAt: serverTimestamp()
                });
                invalidateAiContextCache();
                message = `'${subTitle}' sabit gideri ${nextActive ? 'aktif edildi' : 'durduruldu'}.`;

            } else if (funcCall.name === "delete_subscription") {
                const titleQuery = (funcCall.args?.title || '').trim().toLowerCase();
                if (!titleQuery) throw new Error("Silinecek sabit gider adı belirtilmedi.");
                const deleteTxs = Boolean(funcCall.args?.deleteTransactions);
                const subsSnap = await getDocs(query(collection(db, "users", currentUid, "finance_subscriptions"), limit(50)));
                const target = subsSnap.docs.find(d => (d.data().title || '').trim().toLowerCase() === titleQuery)
                    || subsSnap.docs.find(d => (d.data().title || '').trim().toLowerCase().includes(titleQuery));
                if (!target) throw new Error(`'${funcCall.args.title}' adlı sabit gider bulunamadı.`);
                const subTitle = target.data().title || funcCall.args.title;

                if (deleteTxs) {
                    const txSnap = await getDocs(query(
                        collection(db, "users", currentUid, "finance_transactions"),
                        where("subscriptionId", "==", target.id),
                        limit(350)
                    ));
                    const now = new Date();
                    const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                    let curMonthDeletedExpense = 0;

                    const batch = writeBatch(db);
                    batch.delete(doc(db, "users", currentUid, "finance_subscriptions", target.id));
                    txSnap.forEach(d => {
                        const tx = d.data();
                        if (tx.dateStr && tx.dateStr.startsWith(curYm) && tx.type === 'expense') {
                            curMonthDeletedExpense += parseFloat(tx.amount) || 0;
                        }
                        batch.delete(d.ref);
                    });
                    if (curMonthDeletedExpense > 0) {
                        const sumSnap = await getDoc(getDailySummaryRef(currentUid));
                        const currentBalance = sumSnap.exists() ? (sumSnap.data().monthlyBalance || 0) : 0;
                        batch.set(getDailySummaryRef(currentUid), {
                            monthlyBalance: currentBalance + curMonthDeletedExpense
                        }, { merge: true });
                    }
                    await batch.commit();
                    invalidateAiContextCache();
                    message = `'${subTitle}' sabit gideri ve ürettiği ${txSnap.size} işlem silindi.`;
                } else {
                    await deleteDoc(doc(db, "users", currentUid, "finance_subscriptions", target.id));
                    invalidateAiContextCache();
                    message = `'${subTitle}' sabit gideri silindi (geçmiş işlemleri korundu).`;
                }

            } else if (funcCall.name === "set_finance_currency") {
                const code = String(funcCall.args?.currency || '').trim().toUpperCase();
                if (!AI_CURRENCY_SYMBOLS[code]) throw new Error("Geçersiz para birimi. Yalnızca TRY, USD, EUR veya GBP seçilebilir.");
                try {
                    if (currentUid) localStorage.setItem(`miz_fin_currency_${currentUid}`, code);
                    localStorage.setItem('miz_fin_currency', code);
                } catch {}
                if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
                    window.dispatchEvent(new CustomEvent('financeCurrencyChanged', { detail: { currency: code } }));
                }
                invalidateAiContextCache();
                message = `Finans para birimi ${code} (${AI_CURRENCY_SYMBOLS[code]}) olarak güncellendi.`;

            } else if (funcCall.name === "update_profile_data") {
                const args = funcCall.args || {};
                const updates = {};
                const numFields = ['weight', 'height', 'age', 'waist', 'neck', 'hip', 'wrist'];
                numFields.forEach(f => {
                    if (args[f] !== undefined && args[f] !== null && args[f] !== '') {
                        const v = parseFloat(args[f]);
                        if (!isNaN(v) && v > 0) updates[f] = v;
                    }
                });
                if (args.gender === 'm' || args.gender === 'f') updates.gender = args.gender;
                if (['kilo_verme', 'koruma', 'kilo_alma'].includes(args.goal)) updates.goal = args.goal;
                if (['1.2', '1.375', '1.55', '1.725', '1.9'].includes(String(args.activity))) updates.activity = String(args.activity);

                if (Object.keys(updates).length === 0) throw new Error("Güncellenecek geçerli profil alanı bulunamadı.");

                await setDoc(doc(db, "users", currentUid, "profile", "data"), {
                    ...updates,
                    updatedAt: serverTimestamp()
                }, { merge: true });
                updateSharedProfile(updates);
                message = `Profil bilgileri güncellendi: ${Object.entries(updates).map(([k, v]) => `${k}=${v}`).join(', ')}.`;

            } else if (funcCall.name === "addWaterLog") {
                const amount = parseFloat(funcCall.args.amount);
                if (isNaN(amount) || amount <= 0) throw new Error("Geçersiz su miktarı.");
                
                const batch = writeBatch(db);
                const logRef = doc(collection(db, "users", currentUid, "waterLogs"));
                batch.set(logRef, {
                    amount: amount,
                    type: amount >= 500 ? "Water Bottle" : "Glass of Water",
                    icon: amount >= 500 ? "water_bottle" : "local_drink",
                    createdAt: serverTimestamp()
                });

                batch.set(getDailySummaryRef(currentUid), {
                    waterAmount: increment(amount)
                }, { merge: true });

                await batch.commit();
                
            } else if (funcCall.name === "addCalorieLog") {
                const args = funcCall.args;
                const name = args.foodName;
                const kcal = parseFloat(args.kcal) || 0;
                const amount = parseFloat(args.grams) || 100;
                const protein = parseFloat(args.protein) || 0;
                const karb = parseFloat(args.carbs) || 0;
                const yag = parseFloat(args.fat) || 0;

                if (!name || kcal <= 0) throw new Error("Geçersiz besin adı veya kalori.");
                
                const batch = writeBatch(db);
                const logRef = doc(collection(db, "users", currentUid, "calorieLogs"));
                const todayStr = formatLocalDateYMD();

                batch.set(logRef, {
                    name: name,
                    kcal: kcal,
                    protein: protein,
                    karb: karb,
                    yag: yag,
                    amount: amount,
                    createdAt: serverTimestamp(),
                    type: "Food",
                    dateStr: todayStr
                });
                
                batch.set(getDailySummaryRef(currentUid), {
                    caloriesConsumed: increment(kcal)
                }, { merge: true });

                await batch.commit();
            } else if (funcCall.name === "get_calorie_goal") {
                const settingsRef = doc(db, "users", currentUid, "settings", "calories");
                const docSnap = await getDoc(settingsRef);
                const sumSnap = await getDoc(getDailySummaryRef(currentUid));
                let goal = 2000, consumed = 0;
                if (docSnap.exists() && docSnap.data().dailyCalorieGoal) goal = docSnap.data().dailyCalorieGoal;
                if (sumSnap.exists() && sumSnap.data().caloriesConsumed) consumed = sumSnap.data().caloriesConsumed;
                message = JSON.stringify({ dailyCalorieGoal: goal, caloriesConsumedToday: consumed });
            } else if (funcCall.name === "update_calorie_goal") {
                const args = funcCall.args;
                const newGoal = Number(args.calories);
                if (!newGoal || newGoal <= 0) throw new Error("Geçersiz kalori hedefi.");
                
                const updates = { dailyCalorieGoal: newGoal, updatedAt: serverTimestamp() };
                if (args.protein != null) updates.proteinGoal = Number(args.protein);
                if (args.carbs != null) updates.karbGoal = Number(args.carbs);
                if (args.fat != null) updates.yagGoal = Number(args.fat);

                const batch = writeBatch(db);
                batch.set(doc(db, "users", currentUid, "settings", "calories"), updates, { merge: true });
                batch.set(getDailySummaryRef(currentUid), { caloriesGoal: newGoal }, { merge: true });
                await batch.commit();
                _cachedContext = null; _cachedContextAt = 0;
            } else if (funcCall.name === "get_water_goal") {
                const settingsRef = doc(db, "users", currentUid, "settings", "water");
                const docSnap = await getDoc(settingsRef);
                const sumSnap = await getDoc(getDailySummaryRef(currentUid));
                let goal = 2000, consumed = 0;
                if (docSnap.exists() && docSnap.data().dailyGoal) goal = docSnap.data().dailyGoal;
                if (sumSnap.exists() && sumSnap.data().waterAmount) consumed = sumSnap.data().waterAmount;
                message = JSON.stringify({ dailyWaterGoal: goal, waterConsumedToday: consumed });
            } else if (funcCall.name === "update_water_goal") {
                const newGoal = Number(funcCall.args.waterGoal);
                if (!newGoal || newGoal <= 0) throw new Error("Geçersiz su hedefi.");
                const batch = writeBatch(db);
                batch.set(doc(db, "users", currentUid, "settings", "water"), { dailyGoal: newGoal, updatedAt: serverTimestamp() }, { merge: true });
                batch.set(getDailySummaryRef(currentUid), { waterGoal: newGoal }, { merge: true });
                await batch.commit();
                _cachedContext = null; _cachedContextAt = 0;

            } else if (funcCall.name === "add_book") {
                const args = funcCall.args;
                if (!args.title) throw new Error("Kitap adı gerekli.");
                const data = {
                    title: args.title.trim(),
                    author: args.author ? args.author.trim() : "",
                    totalPages: args.totalPages ? Number(args.totalPages) : 0,
                    readPages: 0,
                    status: "to_read",
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                };
                await addDoc(collection(db, "users", currentUid, "books"), data);
            } else if (funcCall.name === "update_book_progress") {
                const args = funcCall.args;
                const targetTitle = (args.title || "").toLowerCase();
                const newPage = Number(args.page) || 0;
                if (newPage <= 0) throw new Error("Lütfen geçerli bir sayfa numarası girin.");
                
                const snap = await getDocs(query(collection(db, "users", currentUid, "books"), limit(100)));
                let matches = [];
                
                if (!targetTitle) {
                    snap.forEach(d => {
                        const b = d.data();
                        if (b.status === "reading") {
                            matches.push({ id: d.id, ...b });
                        }
                    });
                    if (matches.length > 1) throw new Error("Birden fazla aktif kitap okuyorsunuz, lütfen hangisi olduğunu belirtin.");
                    if (matches.length === 0) throw new Error("Şu an okuduğunuz bir kitap bulunmuyor.");
                } else {
                    snap.forEach(d => {
                        const b = d.data();
                        if (b.title && b.title.toLowerCase().includes(targetTitle)) {
                            matches.push({ id: d.id, ...b });
                        }
                    });
                    if (matches.length === 0) throw new Error("Eşleşen kitap bulunamadı.");
                    if (matches.length > 1) throw new Error(`Birden fazla kitap bulundu: ${matches.map(m=>m.title).join(', ')}. Lütfen daha spesifik olun.`);
                }
                
                const book = matches[0];
                let safeReadPages = newPage;
                let total = book.totalPages || 0;
                if (total > 0 && safeReadPages > total) safeReadPages = total;
                let status = "reading";
                if (total > 0 && safeReadPages >= total) status = "finished";
                
                const batch = writeBatch(db);
                batch.update(doc(db, "users", currentUid, "books", book.id), {
                    readPages: safeReadPages,
                    status: status,
                    updatedAt: serverTimestamp()
                });
                batch.set(getDailySummaryRef(currentUid), {
                    activeBookTotal: total,
                    activeBookRead: safeReadPages
                }, { merge: true });
                await batch.commit();
            } else if (funcCall.name === "add_media") {
                const args = funcCall.args;
                if (!args.title || !args.type || !args.status) throw new Error("Başlık, tür ve durum gerekli.");
                const data = {
                    title: args.title.trim(),
                    type: args.type === "series" ? "series" : "movie",
                    status: ["watchlist", "watching", "completed"].includes(args.status) ? args.status : "watchlist",
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                };
                if (data.type === "series") {
                    data.totalSeason = 1; data.totalEpisode = 1; data.season = 1; data.episode = 1;
                }
                const batch = writeBatch(db);
                const newRef = doc(collection(db, "users", currentUid, "movies"));
                batch.set(newRef, data);
                batch.set(getDailySummaryRef(currentUid), {
                    activeMovieTitle: data.title,
                    activeMovieType: data.type,
                    activeMovieSeason: data.season || null,
                    activeMovieEpisode: data.episode || null
                }, { merge: true });
                await batch.commit();
            } else if (funcCall.name === "update_media_status") {
                const args = funcCall.args;
                const targetTitle = (args.title || "").toLowerCase();
                if (!targetTitle) throw new Error("Medya adı gerekli.");
                const newStatus = ["watchlist", "watching", "completed"].includes(args.status) ? args.status : null;
                
                const snap = await getDocs(query(collection(db, "users", currentUid, "movies"), limit(100)));
                let matches = [];
                snap.forEach(d => {
                    const m = d.data();
                    if (m.title && m.title.toLowerCase().includes(targetTitle)) {
                        matches.push({ id: d.id, ...m });
                    }
                });
                if (matches.length === 0) throw new Error("Eşleşen film/dizi bulunamadı.");
                if (matches.length > 1) throw new Error(`Birden fazla eşleşme bulundu: ${matches.map(m=>m.title).join(', ')}.`);
                
                const media = matches[0];
                const updates = { updatedAt: serverTimestamp() };
                if (newStatus) updates.status = newStatus;
                if (media.type === "series") {
                    if (args.season) updates.season = Number(args.season);
                    if (args.episode) updates.episode = Number(args.episode);
                }
                
                const batch = writeBatch(db);
                batch.update(doc(db, "users", currentUid, "movies", media.id), updates);
                batch.set(getDailySummaryRef(currentUid), {
                    activeMovieTitle: media.title,
                    activeMovieType: media.type,
                    activeMovieSeason: updates.season || media.season || null,
                    activeMovieEpisode: updates.episode || media.episode || null
                }, { merge: true });
                await batch.commit();
            } else if (funcCall.name === "list_programs") {
                const splits = aiGetSplits();
                if(!splits || splits.length === 0) {
                    message = "Kayıtlı hiçbir program bulunamadı.";
                } else {
                    message = JSON.stringify(splits.map(s => ({
                        id: s.id,
                        name: s.name,
                        days: s.days.map(d => d.name)
                    })));
                }
            } else if (funcCall.name === "create_new_program") {
                const id = await aiCreateNewProgram(funcCall.args.name, funcCall.args.template, funcCall.args.note);
                message = `Program '${funcCall.args.name}' başarıyla oluşturuldu. ID: ${id}`;
            } else if (funcCall.name === "get_user_workout_context") {
                message = JSON.stringify(aiGetUserWorkoutContext());
            } else if (["add_day_to_program", "add_exercise_to_day", "delete_day", "remove_exercise_from_day", "update_exercise_sets"].includes(funcCall.name)) {
                const args = funcCall.args;
                const splits = aiGetSplits();
                const pname = (args.program_name || "").toLowerCase();
                const split = splits.find(s => s.name.toLowerCase().includes(pname));
                if (!split) {
                    status = "error";
                    message = `Böyle bir program bulunamadı. Mevcut programlar: ${splits.map(s => s.name).join(", ")}`;
                } else {
                    if (funcCall.name === "add_day_to_program") {
                        await aiAddDayToProgram(split.id, args.day_name);
                        message = `Program '${split.name}' içine '${args.day_name}' başarıyla eklendi.`;
                    } else {
                        const dname = (args.day_name || "").toLowerCase();
                        const dayIdx = split.days.findIndex(d => d.name.toLowerCase().includes(dname));
                        if (dayIdx === -1) {
                            status = "error";
                            message = `Programda '${args.day_name}' bulunamadı. Günler: ${split.days.map(d=>d.name).join(", ")}`;
                        } else {
                            if (funcCall.name === "add_exercise_to_day") {
                                await aiAddExerciseToDay(split.id, dayIdx, args.exercise_name, args.sets);
                                message = `'${args.exercise_name}' başarıyla eklendi.`;
                            } else if (funcCall.name === "delete_day") {
                                await aiDeleteDay(split.id, dayIdx);
                                message = `'${split.days[dayIdx].name}' başarıyla silindi.`;
                            } else if (funcCall.name === "remove_exercise_from_day") {
                                await aiRemoveExerciseFromDay(split.id, dayIdx, args.exercise_name);
                                message = `'${args.exercise_name}' başarıyla silindi.`;
                            } else if (funcCall.name === "update_exercise_sets") {
                                await aiUpdateExerciseSets(split.id, dayIdx, args.exercise_name, args.new_sets);
                                message = `'${args.exercise_name}' set sayısı ${args.new_sets} olarak güncellendi.`;
                            }
                        }
                    }
                }
            } else if (funcCall.name === "get_challenge_status") {
                const cCfg = {
                    pushup: { title: '100 Şınav', target: 100, totalDays: 18 },
                    situp: { title: '100 Mekik', target: 100, totalDays: 18 },
                    pullup: { title: '50 Barfiks', target: 50, totalDays: 18 }
                };
                const calcSets = (type, initialMax, dayNum) => {
                    const cfg = cCfg[type] || cCfg.pushup;
                    const safeMax = Math.max(1, Math.min(cfg.target * 2, Number(initialMax) || 1));
                    const safeDay = Math.max(1, Math.min(cfg.totalDays, Number(dayNum) || 1));
                    const progress = (safeDay - 1) / Math.max(1, cfg.totalDays - 1);
                    const effectiveBase = safeMax + (Math.max(safeMax, cfg.target * 0.72) - safeMax) * progress;
                    return [0.62, 0.78, 0.58, 0.58, 0.85].map((m, idx) => {
                        const minFloor = idx === 4 ? Math.max(2, Math.round(safeMax * 0.5)) : 1;
                        return Math.max(minFloor, Math.round(effectiveBase * m));
                    });
                };
                const reqType = funcCall.args?.type;
                const types = (reqType && cCfg[reqType]) ? [reqType] : ['pushup', 'situp', 'pullup'];
                const snaps = await Promise.all(types.map(t => getDoc(doc(db, "users", currentUid, "challenges", t))));
                const result = types.map((t, i) => {
                    const snap = snaps[i];
                    if (!snap.exists()) return { type: t, title: cCfg[t].title, started: false };
                    const d = snap.data();
                    const curDay = d.currentDay || 1;
                    const hist = Array.isArray(d.history) ? d.history : [];
                    return {
                        type: t,
                        title: cCfg[t].title,
                        started: true,
                        initialMax: d.initialMax,
                        currentDay: curDay,
                        totalDays: cCfg[t].totalDays,
                        totalReps: d.totalReps || 0,
                        completedDays: hist.length,
                        nextSets: calcSets(t, d.initialMax, curDay),
                        lastEntry: hist.length > 0 ? hist[hist.length - 1] : null
                    };
                });
                message = JSON.stringify(result);
            } else if (funcCall.name === "start_challenge") {
                const validTypes = { pushup: '100 Şınav', situp: '100 Mekik', pullup: '50 Barfiks' };
                const cType = funcCall.args?.type;
                if (!validTypes[cType]) throw new Error("Geçersiz hedef program tipi (pushup, situp veya pullup olmalı).");
                const initMax = Math.max(1, Math.min(200, Math.round(Number(funcCall.args?.initialMax) || 0)));
                if (!initMax) throw new Error("Geçerli bir başlangıç maksimum tekrar sayısı gerekli.");
                const newData = {
                    type: cType,
                    initialMax: initMax,
                    currentDay: 1,
                    totalReps: 0,
                    history: [],
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                };
                await setDoc(doc(db, "users", currentUid, "challenges", cType), newData);
                _cachedContext = null;
                message = `${validTypes[cType]} programı başlangıç max ${initMax} ile 1. günden başlatıldı.`;
            } else if (funcCall.name === "log_challenge_day") {
                const cCfg = {
                    pushup: { title: '100 Şınav', target: 100, totalDays: 18 },
                    situp: { title: '100 Mekik', target: 100, totalDays: 18 },
                    pullup: { title: '50 Barfiks', target: 50, totalDays: 18 }
                };
                const cType = funcCall.args?.type;
                if (!cCfg[cType]) throw new Error("Geçersiz hedef program tipi.");
                const ref = doc(db, "users", currentUid, "challenges", cType);
                const snap = await getDoc(ref);
                if (!snap.exists()) throw new Error(`${cCfg[cType].title} programı henüz başlatılmamış. Önce start_challenge ile başlatın.`);
                const prev = snap.data();
                const cfg = cCfg[cType];
                const dayCompleted = Math.min(cfg.totalDays, Math.max(1, Number(prev.currentDay) || 1));

                let doneSets = Array.isArray(funcCall.args?.sets) && funcCall.args.sets.length > 0
                    ? funcCall.args.sets.map(n => Math.max(0, Math.round(Number(n) || 0)))
                    : (() => {
                        const safeMax = Math.max(1, Math.min(cfg.target * 2, Number(prev.initialMax) || 1));
                        const progress = (dayCompleted - 1) / Math.max(1, cfg.totalDays - 1);
                        const effectiveBase = safeMax + (Math.max(safeMax, cfg.target * 0.72) - safeMax) * progress;
                        return [0.62, 0.78, 0.58, 0.58, 0.85].map((m, idx) => {
                            const minFloor = idx === 4 ? Math.max(2, Math.round(safeMax * 0.5)) : 1;
                            return Math.max(minFloor, Math.round(effectiveBase * m));
                        });
                    })();
                const totalDone = doneSets.reduce((a, b) => a + b, 0);
                const entry = {
                    day: dayCompleted,
                    dateStr: formatLocalDateYMD(),
                    sets: doneSets,
                    totalReps: totalDone,
                    skippedSets: 0
                };
                const nextHistory = [...(Array.isArray(prev.history) ? prev.history : []), entry];
                await setDoc(ref, {
                    type: cType,
                    initialMax: prev.initialMax,
                    currentDay: Math.min(cfg.totalDays, dayCompleted + 1),
                    totalReps: (Number(prev.totalReps) || 0) + totalDone,
                    history: nextHistory,
                    updatedAt: serverTimestamp()
                }, { merge: true });
                _cachedContext = null;
                message = `${cfg.title} ${dayCompleted}. gün (${totalDone} tekrar) kaydedildi.`;
            } else if (funcCall.name === "get_weekly_overview") {
                const now = new Date();
                const dayStrs = [];
                for (let i = 6; i >= 0; i--) {
                    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
                    dayStrs.push(formatLocalDateYMD(d));
                }
                const startDateStr = dayStrs[0];
                const [summarySnaps, workoutSnap, challengeSnap, financeSnap] = await Promise.all([
                    Promise.all(dayStrs.map(ds => getDoc(doc(db, "users", currentUid, "summary", `daily-${ds}`)).catch(() => null))),
                    getDocs(query(collection(db, "users", currentUid, "workout_logs"), where("dateStr", ">=", startDateStr))).catch(() => null),
                    getDocs(collection(db, "users", currentUid, "challenges")).catch(() => null),
                    getDocs(query(collection(db, "users", currentUid, "finance_transactions"), where("dateStr", ">=", startDateStr))).catch(() => null)
                ]);

                let calDays = 0, calSum = 0, waterDays = 0, waterSum = 0;
                let latestCalGoal = null, latestWaterGoal = null;
                summarySnaps.forEach(s => {
                    if (!s || !s.exists()) return;
                    const d = s.data();
                    const c = Number(d.caloriesConsumed || d.consumedCalories || 0);
                    const w = Number(d.waterAmount || 0);
                    if (c > 0) { calDays++; calSum += c; }
                    if (w > 0) { waterDays++; waterSum += w; }
                    if (Number(d.caloriesGoal) > 0) latestCalGoal = Number(d.caloriesGoal);
                    if (Number(d.waterGoal) > 0) latestWaterGoal = Number(d.waterGoal);
                });

                const workouts = [];
                if (workoutSnap) {
                    workoutSnap.forEach(d => {
                        const w = d.data();
                        workouts.push({ date: w.dateStr, name: w.dayName || w.splitName || 'Antrenman' });
                    });
                }

                const challenges = {};
                if (challengeSnap) {
                    challengeSnap.forEach(d => {
                        const c = d.data();
                        const weekEntries = (Array.isArray(c.history) ? c.history : []).filter(h => h.dateStr >= startDateStr);
                        challenges[d.id] = {
                            currentDay: c.currentDay || 1,
                            totalReps: c.totalReps || 0,
                            weekDaysDone: weekEntries.length,
                            weekReps: weekEntries.reduce((s, h) => s + Number(h.totalReps || 0), 0)
                        };
                    });
                }

                let weekIncome = 0, weekExpense = 0;
                if (financeSnap) {
                    financeSnap.forEach(d => {
                        const t = d.data();
                        const amt = Number(t.amount || 0);
                        if (t.type === 'income') weekIncome += amt;
                        else weekExpense += amt;
                    });
                }

                message = JSON.stringify({
                    period: `${startDateStr} .. ${dayStrs[dayStrs.length - 1]}`,
                    nutrition: {
                        loggedDays: calDays,
                        avgCalories: calDays ? Math.round(calSum / calDays) : 0,
                        calorieGoal: latestCalGoal
                    },
                    hydration: {
                        loggedDays: waterDays,
                        avgWaterMl: waterDays ? Math.round(waterSum / waterDays) : 0,
                        waterGoalMl: latestWaterGoal
                    },
                    workouts: { count: workouts.length, list: workouts.slice(0, 10) },
                    challenges,
                    finance: {
                        income: Math.round(weekIncome),
                        expense: Math.round(weekExpense),
                        net: Math.round(weekIncome - weekExpense)
                    }
                });
            } else if (funcCall.name === "get_meds_plan") {
                const reqDate = (typeof funcCall.args?.dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(funcCall.args.dateStr.trim()))
                    ? funcCall.args.dateStr.trim()
                    : formatLocalDateYMD();
                const [y, m, d] = reqDate.split('-').map(Number);
                const dayIdx = new Date(y, m - 1, d).getDay();

                const [itemsSnap, logsSnap] = await Promise.all([
                    getDocs(query(collection(db, "users", currentUid, "meds_items"), limit(150))),
                    getDocs(query(collection(db, "users", currentUid, "meds_logs"), where("dateStr", "==", reqDate), limit(200)))
                ]);
                const logMap = {};
                logsSnap.forEach(docSnap => { logMap[docSnap.id] = docSnap.data(); });

                const lines = [];
                const lowStocks = [];
                let totalPlanned = 0, takenCount = 0;

                itemsSnap.forEach(docSnap => {
                    const med = { id: docSnap.id, ...docSnap.data() };
                    if (med.active === false) return;
                    if (med.stockCount !== null && med.stockCount !== undefined && med.stockCount !== '' && Number(med.stockCount) <= Number(med.lowStockThreshold || 5)) {
                        lowStocks.push(`${med.name} (${med.stockCount} kaldı)`);
                    }
                    if (med.frequency === 'weekly' && !(Array.isArray(med.weekDays) && med.weekDays.includes(dayIdx))) return;
                    const times = med.frequency === 'as_needed' ? ['İhtiyaç'] : (Array.isArray(med.times) && med.times.length ? med.times : ['09:00']);
                    times.forEach(t => {
                        const cleanT = t === 'İhtiyaç' ? 'prn' : String(t).replace(/[^0-9a-zA-Z]/g, '');
                        const logId = `${reqDate}_${med.id}_${cleanT}`;
                        const log = logMap[logId];
                        const st = log?.status || 'pending';
                        if (med.frequency !== 'as_needed') {
                            totalPlanned++;
                            if (st === 'taken') takenCount++;
                        }
                        const stTr = st === 'taken' ? 'Alındı' : st === 'snoozed' ? `Ertelendi(${log?.snoozedUntil || ''})` : st === 'skipped' ? 'Atlandı' : 'Bekliyor';
                        const stockTxt = (med.stockCount !== null && med.stockCount !== undefined && med.stockCount !== '') ? `, stok:${med.stockCount}` : '';
                        lines.push(`${t} ${med.name} [${med.timing || 'Fark etmez'}${stockTxt}] -> ${stTr}`);
                    });
                });

                if (lines.length === 0) {
                    message = `${reqDate} için planlı ilaç/takviye bulunmuyor.`;
                } else {
                    message = `${reqDate} Planı (${takenCount}/${totalPlanned} alındı): ${lines.join(' | ')}` +
                        (lowStocks.length ? `. Az stok uyarıları: ${lowStocks.join(', ')}.` : '');
                }

            } else if (funcCall.name === "list_meds_items") {
                const itemsSnap = await getDocs(query(collection(db, "users", currentUid, "meds_items"), limit(150)));
                if (itemsSnap.empty) {
                    message = "Kayıtlı ilaç, takviye veya vitamin bulunmuyor.";
                } else {
                    const list = itemsSnap.docs.map(d => {
                        const m = d.data();
                        const times = Array.isArray(m.times) && m.times.length ? m.times.join(',') : (m.frequency === 'as_needed' ? 'İhtiyaç halinde' : '09:00');
                        const stock = (m.stockCount !== null && m.stockCount !== undefined && m.stockCount !== '') ? `, stok:${m.stockCount}` : '';
                        return `${m.name} (${m.category || 'ilac'}, ${m.timing || 'Fark etmez'}, ${times}${stock})`;
                    });
                    message = `Kayıtlı İlaç & Takviyeler (${list.length} adet): ${list.join(' | ')}`;
                }

            } else if (funcCall.name === "add_med_item") {
                const name = (funcCall.args?.name || '').trim().slice(0, 60);
                if (!name) throw new Error("Ürün adı boş olamaz.");
                const validCats = ['ilac', 'takviye', 'vitamin'];
                const category = validCats.includes(funcCall.args?.category) ? funcCall.args.category : 'takviye';
                const timing = (funcCall.args?.timing || 'Tok karnına').trim();
                const validFreqs = ['daily', 'weekly', 'as_needed'];
                const frequency = validFreqs.includes(funcCall.args?.frequency) ? funcCall.args.frequency : 'daily';
                const rawTimes = Array.isArray(funcCall.args?.times) ? funcCall.args.times : [];
                const times = frequency === 'as_needed'
                    ? []
                    : rawTimes.map(s => String(s || '').trim()).filter(s => /^\d{1,2}:\d{2}$/.test(s)).map(s => {
                        const [h, m] = s.split(':').map(Number);
                        return `${String(Math.min(23, Math.max(0, h))).padStart(2, '0')}:${String(Math.min(59, Math.max(0, m))).padStart(2, '0')}`;
                    });
                if (frequency !== 'as_needed' && times.length === 0) times.push('09:00');
                const weekDays = Array.isArray(funcCall.args?.weekDays)
                    ? funcCall.args.weekDays.map(Number).filter(n => n >= 0 && n <= 6)
                    : [];
                const stockVal = funcCall.args?.stockCount;
                const stockCount = (stockVal !== undefined && stockVal !== null && stockVal !== '' && !isNaN(Number(stockVal)))
                    ? Math.max(0, Math.round(Number(stockVal)))
                    : null;
                const note = typeof funcCall.args?.note === 'string' ? funcCall.args.note.trim().slice(0, 200) : '';

                const existingSnap = await getDocs(query(collection(db, "users", currentUid, "meds_items"), limit(150)));
                const dup = existingSnap.docs.find(d => (d.data().name || '').trim().toLowerCase() === name.toLowerCase());
                if (dup) {
                    message = `'${name}' zaten ilaç/takviye listenizde kayıtlı.`;
                } else {
                    await addDoc(collection(db, "users", currentUid, "meds_items"), {
                        name,
                        category,
                        timing,
                        frequency,
                        weekDays,
                        times,
                        stockCount,
                        lowStockThreshold: 5,
                        note,
                        active: true,
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp()
                    });
                    message = `'${name}' (${timing}${times.length ? ', ' + times.join(', ') : ''}${stockCount !== null ? ', stok: ' + stockCount : ''}) eklendi.`;
                }

            } else if (funcCall.name === "delete_med_item") {
                const qName = (funcCall.args?.name || '').trim().toLowerCase();
                if (!qName) throw new Error("Silinecek ürün adı belirtilmedi.");
                const itemsSnap = await getDocs(query(collection(db, "users", currentUid, "meds_items"), limit(150)));
                const target = itemsSnap.docs.find(d => (d.data().name || '').trim().toLowerCase() === qName)
                    || itemsSnap.docs.find(d => (d.data().name || '').trim().toLowerCase().includes(qName));
                if (!target) throw new Error(`'${funcCall.args.name}' adlı ilaç/takviye bulunamadı.`);
                const delName = target.data().name || funcCall.args.name;
                await deleteDoc(doc(db, "users", currentUid, "meds_items", target.id));
                message = `'${delName}' ilaç/takviye listesinden silindi.`;

            } else if (funcCall.name === "log_med_dose") {
                const qName = (funcCall.args?.name || '').trim().toLowerCase();
                const targetStatus = funcCall.args?.status;
                if (!qName) throw new Error("Ürün adı belirtilmedi.");
                if (!['taken', 'snoozed', 'skipped'].includes(targetStatus)) throw new Error("Geçersiz doz durumu.");

                const reqDate = (typeof funcCall.args?.dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(funcCall.args.dateStr.trim()))
                    ? funcCall.args.dateStr.trim()
                    : formatLocalDateYMD();

                const itemsSnap = await getDocs(query(collection(db, "users", currentUid, "meds_items"), limit(150)));
                const targetDoc = itemsSnap.docs.find(d => (d.data().name || '').trim().toLowerCase() === qName)
                    || itemsSnap.docs.find(d => (d.data().name || '').trim().toLowerCase().includes(qName));
                if (!targetDoc) throw new Error(`'${funcCall.args.name}' adlı ilaç/takviye bulunamadı.`);
                const med = { id: targetDoc.id, ...targetDoc.data() };

                const medTimes = med.frequency === 'as_needed' ? ['İhtiyaç'] : (Array.isArray(med.times) && med.times.length ? med.times : ['09:00']);
                const reqTime = typeof funcCall.args?.time === 'string' && funcCall.args.time.trim() ? funcCall.args.time.trim() : '';
                let chosenTime = medTimes[0];
                if (reqTime && medTimes.includes(reqTime)) {
                    chosenTime = reqTime;
                } else if (medTimes.length > 1) {
                    // Henüz alınmamış ilk saati seç
                    const logsSnap = await getDocs(query(collection(db, "users", currentUid, "meds_logs"), where("dateStr", "==", reqDate), limit(100)));
                    const takenSet = new Set();
                    logsSnap.forEach(d => { if (d.data().status === 'taken') takenSet.add(d.id); });
                    const firstPending = medTimes.find(t => !takenSet.has(`${reqDate}_${med.id}_${String(t).replace(/[^0-9a-zA-Z]/g, '')}`));
                    if (firstPending) chosenTime = firstPending;
                }

                const cleanT = chosenTime === 'İhtiyaç' ? 'prn' : String(chosenTime).replace(/[^0-9a-zA-Z]/g, '');
                const logId = `${reqDate}_${med.id}_${cleanT}`;
                const logRef = doc(db, "users", currentUid, "meds_logs", logId);
                const prevSnap = await getDoc(logRef);
                const prevStatus = prevSnap.exists() ? prevSnap.data().status : 'pending';

                let snoozedUntil = '';
                if (targetStatus === 'snoozed') {
                    const sn = new Date();
                    sn.setMinutes(sn.getMinutes() + 15);
                    snoozedUntil = `${String(sn.getHours()).padStart(2, '0')}:${String(sn.getMinutes()).padStart(2, '0')}`;
                }

                const batch = writeBatch(db);
                batch.set(logRef, {
                    medId: med.id,
                    medName: med.name || '',
                    category: med.category || 'ilac',
                    doseLabel: `${med.doseAmount || ''} ${med.doseUnit || ''}`.trim(),
                    dateStr: reqDate,
                    scheduledTime: chosenTime,
                    status: targetStatus,
                    snoozedUntil,
                    updatedAt: serverTimestamp()
                }, { merge: true });

                let stockNote = '';
                const hasStock = med.stockCount !== null && med.stockCount !== undefined && med.stockCount !== '';
                if (hasStock) {
                    const curStock = Number(med.stockCount) || 0;
                    let nextStock = curStock;
                    if (prevStatus !== 'taken' && targetStatus === 'taken') nextStock = Math.max(0, curStock - 1);
                    else if (prevStatus === 'taken' && targetStatus !== 'taken') nextStock = curStock + 1;
                    if (nextStock !== curStock) {
                        batch.update(doc(db, "users", currentUid, "meds_items", med.id), {
                            stockCount: nextStock,
                            updatedAt: serverTimestamp()
                        });
                        stockNote = ` (kalan stok: ${nextStock})`;
                    }
                }

                await batch.commit();
                const stLabel = targetStatus === 'taken' ? 'alındı' : targetStatus === 'snoozed' ? `15 dk ertelendi (${snoozedUntil})` : 'atlandı';
                message = `'${med.name}' (${chosenTime}, ${reqDate}) ${stLabel} olarak işaretlendi${stockNote}.`;

            } else if (funcCall.name === "restock_med_item") {
                const qName = (funcCall.args?.name || '').trim().toLowerCase();
                const addAmt = parseInt(funcCall.args?.amount, 10);
                if (!qName) throw new Error("Ürün adı belirtilmedi.");
                if (isNaN(addAmt) || addAmt <= 0) throw new Error("Eklenecek stok miktarı pozitif olmalıdır.");

                const itemsSnap = await getDocs(query(collection(db, "users", currentUid, "meds_items"), limit(150)));
                const targetDoc = itemsSnap.docs.find(d => (d.data().name || '').trim().toLowerCase() === qName)
                    || itemsSnap.docs.find(d => (d.data().name || '').trim().toLowerCase().includes(qName));
                if (!targetDoc) throw new Error(`'${funcCall.args.name}' adlı ürün bulunamadı.`);
                const med = targetDoc.data();
                const nextStock = (Number(med.stockCount) || 0) + addAmt;
                await updateDoc(doc(db, "users", currentUid, "meds_items", targetDoc.id), {
                    stockCount: nextStock,
                    updatedAt: serverTimestamp()
                });
                message = `'${med.name}' stoğuna +${addAmt} eklendi (güncel stok: ${nextStock}).`;

            } else if (funcCall.name === "add_med_symptom") {
                const name = (funcCall.args?.name || '').trim().slice(0, 60);
                if (!name) throw new Error("Belirti adı boş olamaz.");
                const severity = Math.min(5, Math.max(1, parseInt(funcCall.args?.severity, 10) || 3));
                const now = new Date();
                const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                const note = typeof funcCall.args?.note === 'string' ? funcCall.args.note.trim().slice(0, 200) : '';
                await addDoc(collection(db, "users", currentUid, "meds_symptoms"), {
                    dateStr: formatLocalDateYMD(now),
                    timeStr,
                    name,
                    severity,
                    note,
                    createdAt: serverTimestamp()
                });
                message = `Belirti kaydedildi: '${name}' (Şiddet ${severity}/5, ${timeStr}).`;
            }
        } catch(err) {
            console.error("Function exec error:", err);
            status = "error";
            message = err.message || "Bilinmeyen bir hata oluştu.";
        }
        
        if (status === "success" && !funcCall.name.startsWith("get_") && !funcCall.name.startsWith("list_")) {
            _cachedContext = null;
            _cachedContextAt = 0;
        }

        const responsePart = {
            functionResponse: {
                name: funcCall.name,
                response: { status, message }
            }
        };
        if (funcCall.id) responsePart.functionResponse.id = funcCall.id;
        if (funcCall.call_id) responsePart.functionResponse.call_id = funcCall.call_id;
        allResponses.push(responsePart);
    }
    
    sendFunctionResponses(allResponses);
};

window.rejectFunctionCall = function() {
    const card = document.getElementById("pending-func-card");
    if (card) card.innerHTML = `<p class="text-xs text-[#64748B] font-bold text-center py-2">İptal edildi.</p>`;
    
    let allResponses = [];
    for (const funcCall of pendingFunctionCalls) {
        const responsePart = {
            functionResponse: {
                name: funcCall.name,
                response: { status: "cancelled", message: "Kullanıcı işlemi reddetti." }
            }
        };
        if (funcCall.id) responsePart.functionResponse.id = funcCall.id;
        if (funcCall.call_id) responsePart.functionResponse.call_id = funcCall.call_id;
        allResponses.push(responsePart);
    }
    
    sendFunctionResponses(allResponses);
};

async function sendFunctionResponses(responsesPartArray) {
    if (!responsesPartArray || responsesPartArray.length === 0) return;

    const card = document.getElementById("pending-func-card");
    if (card) card.removeAttribute("id");

    const lastTurn = chatHistory[chatHistory.length - 1];
    const alreadyPushed = lastTurn?.role === "user" && lastTurn?.parts === responsesPartArray;
    if (!alreadyPushed) {
        chatHistory.push({ role: "user", parts: responsesPartArray });
    }
    
    pendingFunctionCalls = [];
    appendLoading();
    _isRequestInFlight = true;

    try {
        const dynamicInstruction = await buildAiContext();
        // Truncate history safely so we never orphan a functionResponse turn
        const trimmedHistory = getSafeTrimmedHistory(10);
        const payload = {
            system_instruction: { parts: { text: dynamicInstruction } },
            contents: trimmedHistory,
            tools: aiTools,
            generationConfig: {
                maxOutputTokens: 2048,
                temperature: 0.7
            }
        };

        let data = await _geminiRequestWithRetry(payload);
        let candidate = data.candidates?.[0];
        let functionCallParts = candidate?.content?.parts?.filter(p => p.functionCall) || [];
        let modelText = extractCandidateText(candidate);

        if (_isAbnormalFinish(candidate, functionCallParts, modelText)) {
            console.warn("Gemini abnormal finishReason after func, retrying fallback:", candidate?.finishReason, modelText);
            try {
                const fb = await _fetchOnce(_FALLBACK_MODEL, payload, _REQUEST_TIMEOUT_MS);
                if (fb.res.ok && fb.data?.candidates?.[0]) {
                    data = fb.data;
                    candidate = data.candidates[0];
                    functionCallParts = candidate?.content?.parts?.filter(p => p.functionCall) || [];
                    modelText = extractCandidateText(candidate);
                }
            } catch (fbErr) {
                console.warn("Fallback after func abnormal finish failed:", fbErr);
            }
        }

        _removeRetryToast();
        removeLoading();

        if (functionCallParts.length > 0) {
            pendingFunctionCalls = functionCallParts.map(p => p.functionCall);
            chatHistory.push({ role: "model", parts: candidate.content.parts });
            
            const isReadOnly = pendingFunctionCalls.every(isReadOnlyAiToolCall);
            
            if (isReadOnly) {
                window.confirmFunctionCall(true);
            } else {
                showFunctionConfirmation(pendingFunctionCalls);
            }
        } else if (modelText) {
            appendMessage('model', modelText);
            chatHistory.push({ role: "model", parts: [{ text: modelText }] });
            saveChatHistory();
        } else {
            appendMessage('model', 'İşlem tamamlandı.');
        }
    } catch (err) {
        _removeRetryToast();
        removeLoading();
        console.error("Gemini req failed after func:", err);
        _appendErrorWithRetry(() => sendFunctionResponses(responsesPartArray));
    } finally {
        _isRequestInFlight = false;
        chatInput.disabled = false;
        chatSendBtn.disabled = false;
        _safeFocusChatInput();
    }
}

// Profile settings listener
if (profileSaveAiBtn) {
    profileSaveAiBtn.addEventListener('click', async () => {
        const uid = localStorage.getItem('uid');
        if (!uid) {
            profileAiMsg.textContent = "Oturum açmadınız.";
            profileAiMsg.className = "text-sm text-center mt-2 text-error";
            return;
        }
        
        const newKey = profileApiKeyInput.value.trim();
        profileSaveAiBtn.disabled = true;
        profileSaveAiBtn.innerHTML = "Kaydediliyor...";
        profileAiMsg.textContent = "";

        try {
            await setDoc(doc(db, "users", uid, "settings", "aiAssistant"), {
                geminiApiKey: newKey,
                updatedAt: new Date()
            }, { merge: true });
            
            geminiApiKey = newKey; // update local state
            profileAiMsg.textContent = "API Anahtarı başarıyla kaydedildi.";
            profileAiMsg.className = "text-sm text-center mt-2 text-neon-blue";
        } catch (err) {
            console.error("Error saving API Key:", err);
            profileAiMsg.textContent = "Kaydedilirken hata oluştu: " + err.message;
            profileAiMsg.className = "text-sm text-center mt-2 text-error";
        } finally {
            profileSaveAiBtn.disabled = false;
            profileSaveAiBtn.innerHTML = `
                <span class="material-symbols-rounded text-sm">save</span>
                Anahtarı Kaydet
            `;
        }
    });
}
