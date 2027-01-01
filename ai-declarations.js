// Asistan araçlarının tanımları (ad, açıklama, alanlar). Çekirdek araçlar burada, ötekiler ai-tools.js içindedir; işleyişleri ai-actions.js ve ai-tools.js.
import { extraDeclarations } from "./ai-tools.js";

// Tool Declarations
export const aiTools = [{
    function_declarations: [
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
                    fromDate: { type: "STRING", description: "Tarih aralığının ilk günü YYYY-MM-DD ('geçen hafta', 'son 10 gün' gibi isteklerde aya bakma, bunu ver)" },
                    toDate: { type: "STRING", description: "Tarih aralığının son günü YYYY-MM-DD" },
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
                    paymentMethodId: { type: "STRING", description: "Kullanıcının seçtiği ödeme yönteminin FinPM listesindeki ID'si. Kullanıcı belirtmediyse önce sor." },
                    installments: { type: "NUMBER", description: "Taksitliyse kalan taksit sayısı (2-120); amount bir taksitin tutarıdır. Sürekli giderde gönderme." }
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
                    gender: { type: "STRING", enum: ["m", "f"], description: "Cinsiyet: 'm' (erkek) veya 'f' (kadın)" },
                    goal: { type: "STRING", enum: ["kilo_verme", "koruma", "kilo_alma"], description: "Hedef: 'kilo_verme', 'koruma' veya 'kilo_alma'" },
                    activity: { type: "STRING", enum: ["1.2", "1.375", "1.55", "1.725", "1.9"], description: "Aktivite katsayısı: 1.2 masa başı, 1.375 haftada 1-3 gün, 1.55 haftada 3-5 gün, 1.725 haftada 6-7 gün, 1.9 günde iki kez" },
                    name: { type: "STRING", description: "Ad soyad" },
                    dob: { type: "STRING", description: "Doğum tarihi (YYYY-MM-DD)" },
                    restingHr: { type: "NUMBER", description: "Dinlenik nabız (bpm)" },
                    waist: { type: "NUMBER", description: "Bel çevresi (cm)" },
                    neck: { type: "NUMBER", description: "Boyun çevresi (cm)" },
                    hip: { type: "NUMBER", description: "Kalça çevresi (cm)" },
                    wrist: { type: "NUMBER", description: "Bilek çevresi (cm)" }
                },
                required: []
            }
        },
        {
            name: "get_calorie_goal",
            description: "Kullanıcının güncel günlük kalori hedefini ve bugüne kadar tükettiği kaloriyi okuyup döndürür.",
            parameters: { type: "OBJECT", properties: {}, required: [] }
        },
        {
            name: "update_calorie_goal",
            description: "Kullanıcının günlük kalori ve/veya makro (protein/karbonhidrat/yağ) HEDEFİNİ günceller. Yalnızca makro (ör. protein) söylendiyse calories göndermeden sadece o makroyu güncelle. Kullanıcı 'kalori hedefimi X yap', 'protein hedefimi Y g yap' gibi ifadeler kullandığında BU araci kullan. Kullanıcının fiziksel bilgileri (boy/kilo/yaş) için bu araci KULLANMA — onlar için update_profile_data kullan.",
            parameters: {
                type: "OBJECT",
                properties: {
                    calories: { type: "NUMBER", description: "Opsiyonel günlük toplam kalori hedefi (kcal)" },
                    protein: { type: "NUMBER", description: "Günlük protein hedefi (gram)" },
                    carbs: { type: "NUMBER", description: "Günlük karbonhidrat hedefi (gram)" },
                    fat: { type: "NUMBER", description: "Günlük yağ hedefi (gram)" }
                },
                required: []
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
                    waterGoal: { type: "NUMBER", description: "Günlük su hedefi (ml cinsinden; litre söylenirse 1000 ile çarp, örn: 3 litre = 3000)" }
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
                required: ["title"]
            }
        },
        {
            name: "create_new_program",
            description: "Günleri olmayan BOŞ bir program açar. Hazır program isteğinde (PPL, Full Body...) bunu değil create_full_program kullan.",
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
                required: ["name", "category", "timing"]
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
            description: "Bir ilaç, takviye veya vitamin dozunu 'taken' (alındı), 'snoozed' (15 dk ertelendi) veya 'skipped' (atlandı) olarak işaretler, 'pending' ile yanlış işareti kaldırır. Alındı işaretlenince varsa stok otomatik 1 azalır.",
            parameters: {
                type: "OBJECT",
                properties: {
                    name: { type: "STRING", description: "Ürün adı (örn. 'D3 Vitamini', 'Magnezyum')" },
                    status: { type: "STRING", enum: ["taken", "snoozed", "skipped", "pending"], description: "Doz durumu: 'taken' (alındı), 'snoozed' (ertele), 'skipped' (atla), 'pending' (işareti kaldır)" },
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

aiTools[0].function_declarations.push(...extraDeclarations);
