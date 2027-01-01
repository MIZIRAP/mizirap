// Asistan paneli: ekranın ve pencerelerinin HTML'i. İşleyişi ai-chat.js dosyasındadır.
import { mountScreen } from "../screen.js";

mountScreen(/* html */`
    <div id="ai-chat-panel" class="mzr-modal hidden" role="dialog" aria-modal="true" aria-labelledby="ai-chat-title">
        <div id="ai-chat-backdrop" class="mzr-scrim" onclick="window.toggleAiChatPanel()"></div>
        <div id="ai-chat-content" class="mzr-sheet is-idle">
            <div class="mzr-head ai-head">
                <button type="button" class="ai-round" data-sheet-close aria-label="Kapat"><span class="material-symbols-rounded">expand_more</span></button>
                <div class="mzr-titles"><h2 id="ai-chat-title">Tını</h2><p id="ai-tini-status" role="status"></p></div>
                <button type="button" id="ai-ideas-btn" class="ai-round" aria-pressed="false" aria-label="Örnek sorular" title="Örnek sorular"><span class="material-symbols-rounded">lightbulb</span></button>
                <button type="button" id="ai-chat-clear-btn" class="ai-round" onclick="window.clearAiChat()" aria-label="Sohbeti temizle" title="Sohbeti temizle"><span class="material-symbols-rounded">delete_sweep</span></button>
            </div>
            <p id="ai-voice-title" aria-hidden="true"></p>
            <div id="ai-voice-rings" aria-hidden="true"><i></i><i></i></div>

            <!-- Messages Area -->
            <div id="ai-chat-messages">
                <!-- Messages will be injected here -->
            </div>

            <!-- Hızlı sorular: dokununca gönderilir -->
            <div id="ai-quick-chips" class="hide-scrollbar">
                <button type="button" onclick="window.fillAiPrompt('Bugün nasıl gidiyorum? Kalan kalori, protein ve suyu söyle', true)" class="ai-idea">Bugün nasılım?</button>
                <button type="button" onclick="window.fillAiPrompt('Kalan kalorime ve proteinime göre akşama ne yesem?', true)" class="ai-idea">Akşama ne yesem?</button>
                <button type="button" onclick="window.fillAiPrompt('Her zamanki kahvaltımı yaptım', true)" class="ai-idea">Her zamanki kahvaltım</button>
                <button type="button" onclick="window.fillAiPrompt('250 ml su içtim', true)" class="ai-idea">250 ml su</button>
                <button type="button" onclick="window.fillAiPrompt('Alışveriş listemde ne var?', true)" class="ai-idea">Alışveriş listem</button>
                <button type="button" onclick="window.fillAiPrompt('Alışveriş listemdekiler en uygun hangi markette?', true)" class="ai-idea">En ucuz market</button>
                <button type="button" onclick="window.fillAiPrompt('İngilizce konuşma pratiği yapalım', true)" class="ai-idea">İngilizce konuşalım</button>
                <button type="button" onclick="window.fillAiPrompt('Okuma hızım nasıl gidiyor?', true)" class="ai-idea">Okuma hızım</button>
                <button type="button" onclick="window.fillAiPrompt('Bu ay en çok neye harcadım?', true)" class="ai-idea">Bu ay harcamam</button>
                <button type="button" onclick="window.fillAiPrompt('Bu haftam nasıl geçti?', true)" class="ai-idea">Haftam nasıldı?</button>
                <button type="button" onclick="window.fillAiPrompt('Bugünden başlayarak 7 günlük yemek planı hazırla, malzemeleri alışveriş listeme ekle', true)" class="ai-idea">Yemek planı</button>
                <button type="button" onclick="window.fillAiPrompt('Son iki ayıma bak: sporum, beslenmem, suyum ve harcamam arasında nasıl bir bağ var?', true)" class="ai-idea">Bağlantıları bul</button>
                <button type="button" onclick="window.fillAiPrompt('Bugünkü durumuma göre bana kısa bir esneme seansı öner', true)" class="ai-idea">Esneme öner</button>
                <button type="button" onclick="window.fillAiPrompt('Bana hatırlat: ', false)" class="ai-idea">Hatırlat</button>
                <button type="button" onclick="window.fillAiPrompt('Bana 3 günlük antrenman programı oluştur')" class="ai-idea">Program kur</button>
            </div>

            <!-- Tını bütün sohbetin önünde dolaşır; yerini ai-chat.js findSeat söyler -->
            <div id="ai-tini-big" class="tini-host" aria-hidden="true"></div>
            <button type="button" id="ai-tini-tap" aria-label="Tını'ya dokun"></button>
            <button type="button" id="ai-pal-tap" class="hidden" aria-label="Dostunu sev"></button>

            <!-- "Geri al" bildirimi sohbet açıkken burada durur (undo.js) -->
            <div id="ai-undo-slot"></div>

            <!-- Input Area -->
            <div id="ai-chat-input-area">
                <div id="ai-image-preview" class="hidden">
                    <img id="ai-image-preview-thumb" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" alt="Önizleme">
                    <span>Fotoğraf eklendi</span>
                    <button type="button" onclick="window.clearAiPendingImage()" aria-label="Fotoğrafı kaldır"><span class="material-symbols-rounded">close</span></button>
                </div>
                <div id="ai-voice-bar" class="hidden">
                    <button type="button" data-voice="type" aria-label="Yazarak sür" title="Yazarak sür"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8V5h14v3M12 5v14M9 19h6"/></svg></button>
                    <button type="button" data-voice="send" aria-label="Sesli mesajı gönder" title="Gönder"><span class="material-symbols-rounded">arrow_upward</span></button>
                    <button type="button" data-voice="cancel" aria-label="Kaydı iptal et" title="İptal"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
                </div>
                <form id="ai-chat-form" onsubmit="event.preventDefault(); window.sendAiMessage();">
                    <input type="file" id="ai-chat-image-input" accept="image/*" class="hidden">
                    <input type="text" id="ai-chat-input" placeholder="Tını'ya yaz" aria-label="Tını'ya yaz" autocomplete="off" enterkeyhint="send">
                    <button type="button" id="ai-chat-camera-btn" aria-label="Fotoğraf ekle" title="Yemek, fiş ya da etiket fotoğrafı"><span class="material-symbols-rounded">photo_camera</span></button>
                    <button type="button" id="ai-chat-mic-btn" class="hidden" aria-label="Sesli mesaj" title="Sesli mesaj"><svg class="mic-glyph" viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="2.75" width="7" height="12" rx="3.5"/><path d="M4.75 11.5a7.25 7.25 0 0 0 14.5 0M12 18.75v2.5"/></svg></button>
                    <button type="submit" id="ai-chat-send" aria-label="Gönder"><span class="material-symbols-rounded">arrow_upward</span></button>
                </form>
            </div>
        </div>
    </div>
`);
