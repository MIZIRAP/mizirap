// Asistan paneli: ekranın ve pencerelerinin HTML'i. İşleyişi ai-chat.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <div id="ai-chat-panel" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="ai-chat-title">
        <div id="ai-chat-backdrop" class="mzr-scrim" onclick="window.toggleAiChatPanel()"></div>
        <div id="ai-chat-content" class="mzr-sheet" style="height: 600px;">
            <div class="mzr-grab"></div>
            <div class="mzr-head">
                <div class="mzr-titles"><h2 id="ai-chat-title">MIZIRAP Asistan</h2><p>Gemini 3.5 Flash-Lite ve 3.6 Flash</p></div>
                <button type="button" id="ai-chat-clear-btn" class="mzr-x" onclick="window.clearAiChat()" aria-label="Sohbeti temizle"><span class="material-symbols-rounded">delete_sweep</span></button>
                <button type="button" class="mzr-x" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">close</span></button>
            </div>

            <!-- Messages Area -->
            <div id="ai-chat-messages" class="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-4">
                <!-- Messages will be injected here -->
            </div>

            <!-- "Geri al" bildirimi sohbet açıkken burada durur (undo.js) -->
            <div id="ai-undo-slot"></div>

            <!-- Hızlı sorular: dokununca gönderilir -->
            <div id="ai-quick-chips" class="shrink-0 px-4 py-2 flex items-center gap-2 overflow-x-auto hide-scrollbar">
                <button type="button" onclick="window.fillAiPrompt('Bugün nasıl gidiyorum? Kalan kalori, protein ve suyu söyle', true)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">Bugün nasılım?</button>
                <button type="button" onclick="window.fillAiPrompt('Kalan kalorime ve proteinime göre akşama ne yesem?', true)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">Akşama ne yesem?</button>
                <button type="button" onclick="window.fillAiPrompt('Her zamanki kahvaltımı yaptım', true)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">Her zamanki kahvaltım</button>
                <button type="button" onclick="window.fillAiPrompt('250 ml su içtim', true)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">250 ml su</button>
                <button type="button" onclick="window.fillAiPrompt('Alışveriş listemde ne var?', true)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">Alışveriş listem</button>
                <button type="button" onclick="window.fillAiPrompt('Alışveriş listemdekiler en uygun hangi markette?', true)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">En ucuz market</button>
                <button type="button" onclick="window.fillAiPrompt('İngilizce konuşma pratiği yapalım', true)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">İngilizce konuşalım</button>
                <button type="button" onclick="window.fillAiPrompt('Okuma hızım nasıl gidiyor?', true)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">Okuma hızım</button>
                <button type="button" onclick="window.fillAiPrompt('Bu ay en çok neye harcadım?', true)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">Bu ay harcamam</button>
                <button type="button" onclick="window.fillAiPrompt('Bu haftam nasıl geçti?', true)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">Haftam nasıldı?</button>
                <button type="button" onclick="window.fillAiPrompt('Bugünden başlayarak 7 günlük yemek planı hazırla, malzemeleri alışveriş listeme ekle', true)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">Yemek planı</button>
                <button type="button" onclick="window.fillAiPrompt('Son iki ayıma bak: sporum, beslenmem, suyum ve harcamam arasında nasıl bir bağ var?', true)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">Bağlantıları bul</button>
                <button type="button" onclick="window.fillAiPrompt('Bugünkü durumuma göre bana kısa bir esneme seansı öner', true)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">🧘 Esneme öner</button>
                <button type="button" onclick="window.fillAiPrompt('Bana hatırlat: ', false)" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">⏰ Hatırlat</button>
                <button type="button" onclick="window.fillAiPrompt('Bana 3 günlük antrenman programı oluştur')" class="shrink-0 px-3 py-1.5 rounded-full bg-page text-xs font-semibold text-ink whitespace-nowrap active:scale-95 transition-transform" style="box-shadow: var(--raised-sm);">Program kur</button>
            </div>

            <!-- Input Area -->
            <div id="ai-chat-input-area" class="shrink-0 p-3 bg-page border-t border-sep rounded-t-[24px]">
                <div id="ai-image-preview" class="hidden mb-2 px-2 flex items-center justify-between bg-page rounded-xl py-1.5" style="box-shadow: var(--inset);">
                    <div class="flex items-center gap-2 min-w-0">
                        <img id="ai-image-preview-thumb" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" alt="Önizleme" class="w-10 h-10 rounded-lg object-cover shrink-0">
                        <span class="text-xs font-semibold text-ink truncate">Fotoğraf eklendi</span>
                    </div>
                    <button type="button" onclick="window.clearAiPendingImage()" class="w-8 h-8 rounded-full flex items-center justify-center text-ink-2" aria-label="Fotoğrafı kaldır">
                        <span class="material-symbols-rounded text-[18px]">close</span>
                    </button>
                </div>
                <div id="ai-voice-bar" class="hidden">
                    <button type="button" class="mzr-round" data-voice="cancel" aria-label="Kaydı iptal et"><span class="material-symbols-rounded">close</span></button>
                    <span id="ai-voice-status" role="status"></span>
                    <button type="button" class="mzr-round" data-voice="send" aria-label="Sesli mesajı gönder"><span class="material-symbols-rounded">send</span></button>
                </div>
                <form id="ai-chat-form" class="flex items-center gap-2 relative" onsubmit="event.preventDefault(); window.sendAiMessage();">
                    <input type="file" id="ai-chat-image-input" accept="image/*" class="hidden">
                    <button type="button" id="ai-chat-camera-btn" class="w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-ink-2 active:scale-95 transition-transform" aria-label="Fotoğraf ekle" title="Yemek, fiş ya da etiket fotoğrafı" style="background-color: var(--bg); box-shadow: var(--raised-sm);">
                        <span class="material-symbols-rounded text-[20px]">photo_camera</span>
                    </button>
                    <input type="text" id="ai-chat-input" class="flex-1 min-w-0 h-11 bg-fill text-ink text-sm rounded-full px-4 border-0 focus:ring-2 focus:ring-purple transition-shadow placeholder-outline-variant shadow-neo-inset border-none" placeholder="Bir şey sor..." autocomplete="off">
                    <button type="button" id="ai-chat-mic-btn" class="hidden w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-ink-2 active:scale-95 transition-transform" aria-label="Sesli mesaj" title="Sesli mesaj" style="background-color: var(--bg); box-shadow: var(--raised-sm);">
                        <span class="material-symbols-rounded text-[20px]">mic</span>
                    </button>
                    <button type="submit" id="ai-chat-send" aria-label="Gönder" class="w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-purple transition-transform active:scale-95 disabled:opacity-50 disabled:active:scale-100" style="background-color: var(--bg); box-shadow: var(--raised-sm);">
                        <span class="material-symbols-rounded text-[20px]">send</span>
                    </button>
                </form>
            </div>
        </div>
    </div>
`);
