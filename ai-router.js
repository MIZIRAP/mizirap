// Asistanın yönlendiricisi: mesaja göre hangi araçların ve kuralların gönderileceğini, zor soruda güçlü modeli ve anında yapılacak basit kayıtları seçer.
// DOM ve Firestore yok; tests/ai-cases.mjs örnek cümleleri buradan geçirir. Yeni araç eklenince GROUPS içinde bir gruba yazılmalıdır (test denetler).
import { foldText } from "./utils.js";

/** Her istekte giden araçlar: en sık kayıtlar ve eksik aracı isteme yolu */
export const CORE_TOOLS = ['addWaterLog', 'addCalorieLog', 'get_day_details', 'get_usual_meals', 'addFinanceTransaction', 'addShoppingItems', 'add_reminder', 'add_task', 'update_profile_data', 'remember_note', 'forget_note', 'open_screen', 'get_calculation', 'search_records', 'undo_last', 'get_more_tools'];

// words: sadeleştirilmiş (küçük harf, Türkçe işaretsiz) metinde aranır. about: get_more_tools tarifinde modele gösterilir.
export const GROUPS = {
    food: {
        about: 'öğün, kalori, su, besin, yemek planı', words: /\b(ye|yi)(dim|di\b|mis|yec|yey|cem|sem|mek|yebil|r mi|medim|yor)|yedikler|yedigim|\b(ogun|kahvalti|ogle|aksam yeme|atistir|tarif|besin|beslen|gida|kalori|kcal|protein|karb|makro|lif\b|seker|tuz\b|sebze|islenmis|doymus|fast ?food|hamburger|yag\b|diyet|menu|yemek|yemeg|corba|tavuk|yumurta|ekmek|salata|meyve|kahve|cay\b|bira(lar\w*|m|yi|si|dan)?\b|tabag|kac kalori yak|kilo (ver|al)em|sarap|raki\b|viski|votka|kokteyl|kola\b|ayran|pizza|pide\b|lahmacun|doner\b|durum\b|kebap|kofte|pilav|makarna|borek|simit|peynir|cikolata|cips|baklava|dondurma|sut|yogurt|su\b|suyu|sudan|suyum|bardak|litre|ml\b|gram|porsiyon|ayni\w* (ye|kayd)|her zamanki|aksama ne|ne yesem|icti|iciyor|hedefim)/,
        tools: ['get_calorie_goal', 'update_calorie_goal', 'get_water_goal', 'update_water_goal', 'copy_meals', 'get_meal_plan', 'save_meal_plan', 'get_nutrition_trend', 'search_foods', 'save_food', 'delete_food', 'update_calorie_log', 'set_portion', 'get_portions', 'delete_portion', 'get_real_energy', 'get_suspect_meals', 'delete_calorie_log', 'delete_water_log'], rules: ['PORSİYON', 'GERÇEK HARCAMA', 'KAYIT DENETİMİ', 'BESLENME KALİTESİ', 'HER ZAMANKİ', 'YEMEK PLANI']
    },
    finance: {
        about: 'harcama, gelir, bütçe, sabit gider, taksit, birikim', words: /\b(harca|gider|gelir|para|maas|odeme|odedi|odey|kart|nakit|kira|fatura|abone|taksit|butce|sinir|limit|birikim|birikti|biriktir|ayirdim|tasarruf|bakiye|finans|kenara|kazan(di|c)|zamlan|kategori|harcama turu|iban|borc|tl\b|lira|euro|avro|dolar|sterlin|satin al|aldim|tuttu|netflix|spotify|islem)|₺|€|\$|\d+\s?(tl|lira)/,
        tools: ['get_finance_summary', 'get_finance_transactions', 'delete_finance_transaction', 'update_finance_transaction', 'list_finance_categories', 'add_finance_category', 'delete_finance_category', 'list_payment_methods', 'add_payment_method', 'delete_payment_method', 'list_subscriptions', 'add_subscription', 'toggle_subscription', 'delete_subscription', 'update_subscription', 'set_finance_currency', 'get_budgets', 'set_budget', 'delete_budget', 'set_savings_goal', 'delete_savings_goal', 'add_to_savings', 'get_savings_goals'], rules: ['FİNANS', 'TAKSİT VE BİRİKİM', 'BÜTÇE']
    },
    shop: {
        about: 'alışveriş listesi, market fiyatı, kampanya', words: /\b(liste|alisveris|market|fiyat|indirim|kampanya|ucuz|pahali|a101|bim\b|sok\b|migros|carrefour|semt|nere\w* (al|ucuz)|kac para|aldim|alinacak|ne kadar)/,
        tools: ['list_shopping_items', 'check_shopping_items', 'remove_shopping_items', 'get_market_deals', 'get_market_prices', 'get_price_drops', 'set_market_place', 'get_a101_bargains'], rules: ['MARKET']
    },
    workout: {
        about: 'antrenman, program, hareket, şınav/mekik/barfiks hedefi', words: /\b(antren|spor|idman|program|hareket|egzersiz|set\b|setl|tekrar|agirlik|bench|squat|deadlift|press|curl|row\b|gogus|sirt|bacak|omuz|biceps|triceps|kol gunu|ppl|full body|split|sinav (gun|hedef|seri|prog|cek)|sinavi (tamam|bitir)|\d+ sinav|100 sinav|mekik|barfiks|kosu|kostum|yurudum|1rm|kardiyo|gun(u|unu) (ekle|sil))/,
        tools: ['create_new_program', 'create_full_program', 'activate_program', 'delete_program', 'rename_program', 'add_day_to_program', 'add_exercise_to_day', 'delete_day', 'list_programs', 'get_user_workout_context', 'remove_exercise_from_day', 'update_exercise_sets', 'get_challenge_status', 'start_challenge', 'reset_challenge', 'delete_workout', 'delete_exercise_progress', 'log_challenge_day', 'get_workout_history', 'start_workout', 'log_workout', 'add_library_exercise', 'list_exercises'], rules: ['PROGRAM OLUŞTURMA', 'HEDEF PROGRAMLAR']
    },
    stretch: {
        about: 'esneme, fizyoterapi, ağrı', words: /\b(esne|rahatlat|gevset|fizyo|agri|agriyor|tutul|sakat|bel\b|boyun|boynum|belim|dizim|omzum|sirtim|gergin|postur|masaj|isinma|seans)/,
        tools: ['list_stretch_moves', 'create_stretch_routine', 'update_stretch_routine', 'delete_stretch_routine', 'start_stretch_session', 'log_stretch_session', 'get_stretch_history', 'get_physio_program'], rules: ['ESNEME VE FİZYOTERAPİ']
    },
    meds: {
        about: 'ilaç, takviye, vitamin, belirti', words: /\b(ilac|ilaci|takviye|vitamin|hap\b|hapi|doz|omega|magnezyum|demir|cinko|b12|d3|probiyotik|kreatin|kolajen|stok|recete|belirti|bas agri|basim|mide|yorgun|bulanti|halsiz|ates(im)?\b|semptom|parol|aspirin|antibiyotik|kutu)/,
        tools: ['get_meds_plan', 'list_meds_items', 'add_med_item', 'update_med_item', 'delete_med_item', 'log_med_dose', 'restock_med_item', 'add_med_symptom', 'list_med_symptoms', 'delete_med_symptom'], rules: ['İLAÇ & TAKVİYE']
    },
    body: {
        about: 'kilo ve ölçü geçmişi, uyku, VKİ gibi hesaplar', words: /\b(kilo|tarti|bel olcu|olcu|bel\b|kalca|boyun cev|uyku|uyudu|uyuyor|yatti|yatiyor|kalkti|uyandi|vki|bki|yag oran|ideal|bazal|metaboliz|kalori ihtiyac|1rm|nabiz|boyum|yasim)/,
        tools: ['log_body_measure', 'log_sleep', 'delete_body_record', 'get_body_history', 'get_health_summary'], rules: ['ÖLÇÜM', 'UYKU VE OKUMA']
    },
    study: {
        about: 'ödev, odak sayacı, günlük görevler', words: /\b(sayac|sayaci|mola|odev|teslim|sunum|makale|tez(i|in|im|imin|e)?\b|rapor|ders|sinav(im|a|i var| var| tarih)|vize|final|proje|odak|pomodoro|calis|dakika.*(say|baslat)|adim|gorev|seri(m|yi)?\b|ne yap(ay|sam|mali)|planla|gunum|elimde ne|yapilacak)/,
        tools: ['list_tasks', 'update_task', 'delete_task', 'get_daily_quests', 'set_daily_quests', 'start_focus', 'control_focus', 'get_focus_stats', 'delete_focus_session'], rules: ['ÖDEV', 'GÜN']
    },
    media: {
        about: 'kitap, film, dizi, okuma hızı', words: /\b(alti(ni)? ciz|kitap|kitab|sayfa|oku|roman|yazar|film|dizi|sezon|bolum|izle|seyret|hizli okuma|egzersiz)/,
        tools: ['add_book', 'update_book_progress', 'list_books', 'update_book', 'delete_book', 'get_reading_stats', 'add_media', 'update_media_status', 'list_media', 'delete_media', 'get_reading_progress', 'start_reading_exercise', 'set_book_goal', 'get_book_marks'], rules: ['HIZLI OKUMA', 'UYKU VE OKUMA']
    },
    english: {
        about: 'İngilizce dersi, kelime, konuşma pratiği', words: /\b(ingilizce|english|practice|speak|let'?s|kelime|yds|toefl|ielts|konusma pratig|pratik yap|cevir|ceviri|gramer|beni sina|telaffuz)/,
        tools: ['get_english_progress', 'start_english_lesson', 'set_english_plan', 'search_english_words', 'add_english_words'], rules: ['İNGİLİZCE']
    },
    remind: {
        about: 'hatırlatıcıları listeleme, değiştirme, silme', words: /\b(hatirlat|alarm|bildirim|uyar)/,
        tools: ['list_reminders', 'update_reminder', 'delete_reminder'], rules: []
    },
    stash: {
        about: 'sakladıkları: kısa not, bağlantı, kod, fikir', words: /\b(sakla\w*|not (al|et|dus)\w*|notlar\w*|notum\w*|wifi|link\w*|kargo|kenarda dursun|bir yere yaz)/,
        tools: ['save_stash', 'list_stash', 'update_stash', 'delete_stash'], rules: ['SAKLAMA']
    },
    review: {
        about: 'haftalık özet, aylık karne, alanlar arası bağlantı', words: /\b(hafta(m|yi|nin|lik)|son 7 gun|son yedi gun|bu ay|gecen ay|ayim|aylik|karne|ozet|degerlendir|analiz|nasil git|nasil gec|gidisat|iliski|baglanti|bag var|etkili|etkiliyor|karsilastir|kiyasla|son iki ay|trend|egilim|ortalama)/,
        tools: ['get_weekly_overview', 'get_monthly_report', 'get_connections'], rules: ['BESLENME KALİTESİ', 'HAFTALIK ÖZET', 'BAĞLANTI', 'KARNE']
    },
    pets: {
        about: 'evcil dostlar: besleme, sevme, sahiplenme', words: /\b(evcil|hayvan\w*|dost(um|lar|u|una|unu|larim|a)\w*|mama(si|m|yi|lar\w*)?\b|besle(r|yelim|yeyim|sene|di\w*)?\b|sahiplen\w*|cingir\w*|gumbur\w*|pufur\w*|zilo\w*|sikir\w*|tikir\w*|oksa\w*)/,
        tools: ['get_pals', 'care_pal', 'adopt_pal', 'update_pal'], rules: ['DOSTLAR']
    },
    play: {
        about: 'oyunlar, uygulama teması, ayar sayfaları', words: /\b(ayar|profil|sifre|parola|yedek|hesabim|gemini|anahtar|oyun|oyna|satranc|otobus|durak|sudoku|batak|solitaire|mayin|2048|nonogram|takim kosusu|kale nobeti|kule savunma|hafiza kart|ip cozme|rekor|altin(im)?\b|tema|gece mod|modu|koyu|acik mod|karanlik|palet|renk)/,
        tools: ['get_game_records', 'start_game', 'set_theme', 'open_profile_section'], rules: ['OYUN']
    }
};
const PHOTO_GROUPS = ['food', 'finance', 'shop', 'media', 'meds'];
const TOOL_GROUP = new Map(Object.entries(GROUPS).flatMap(([g, { tools }]) => tools.map(t => [t, g])));
export const groupOfTool = (name) => TOOL_GROUP.get(name) || null;
export const groupsIn = (text) => { const t = foldText(text); return Object.keys(GROUPS).filter(g => GROUPS[g].words.test(t)); };

const textOf = (m) => (m.parts || []).filter(p => typeof p.text === 'string' && !p.thought).map(p => p.text).join(' ');
const isAsk = (m) => m?.role === 'user' && !m.parts?.some(p => p.functionResponse);
/** Sohbetten gereken gruplar: son iki soru, açılmış araçlar ve modelin ayrıca istedikleri. İngilizce konuşması kelime geçmese de sürer. */
export function pickGroups(history) {
    const asks = history.filter(isAsk), found = new Set(asks.slice(-2).flatMap(m => groupsIn(textOf(m)))), lastAsk = asks.at(-1);
    // Kısa yanıtlar ('evet, onu sil') önceki yanıttaki konuyu da gerektirir
    if (lastAsk && textOf(lastAsk).length < 30) { const said = history.filter(m => m.role === 'model' && textOf(m)).at(-1); if (said) groupsIn(textOf(said).slice(-300)).forEach(g => found.add(g)); }
    if (lastAsk?.parts.some(p => p.inline_data)) PHOTO_GROUPS.forEach(g => found.add(g));
    if (asks.slice(-8).some(m => /ingilizce|pratik yap/.test(foldText(textOf(m))))) found.add('english');
    for (const m of history.slice(-10)) for (const { functionCall: c } of m.parts || []) {
        if (!c) continue;
        if (TOOL_GROUP.has(c.name)) found.add(TOOL_GROUP.get(c.name));
        if (c.name === 'get_more_tools') [].concat(c.args?.groups || []).filter(g => GROUPS[g]).forEach(g => found.add(g));
    }
    // Konusu belli olmayan istekte ('az önceki kaydı sil') en sık kullanılan bölümler gider; selamda yalnızca çekirdek
    if (!found.size && lastAsk && !/^(merhaba|selam|gunaydin|iyi (aksam|gece|gun)|nasilsin|tesekkur|sag ?ol|tamam|ok)/.test(foldText(textOf(lastAsk)).trim())) ['food', 'finance', 'study'].forEach(g => found.add(g));
    return Object.keys(GROUPS).filter(g => found.has(g));
}
export function pickTools(declarations, groups) {
    const names = new Set([...CORE_TOOLS, ...groups.flatMap(g => GROUPS[g].tools)]);
    return declarations.filter(d => names.has(d.name));
}
/** Kural metninden yalnızca gereken bölümler; grubu olmayan bölüm her zaman gider */
export function pickRules(text, groups) {
    const all = new Set(Object.values(GROUPS).flatMap(g => g.rules)), open = new Set(groups.flatMap(g => GROUPS[g].rules)), out = [];
    let keep = true;
    for (const line of text.split('\n')) {
        const head = /^([^-•\s][^:'"]*?)(?: \([^)]*\))? KURALI:/.exec(line)?.[1];
        if (head) { const name = [...all].find(r => head === r); keep = !name || open.has(name); }
        if (keep) out.push(line);
    }
    return out.join('\n');
}

// ---------- Güçlü model ----------
const HARD = /\b(degerlendir|analiz|karsilastir|strateji|detayli|ayrintili|karne|yorumla|tavsiye|onerir misin|hangisi daha|neden|niye|nasil bir bag|iliski|etkili|gunumu planla|yol haritasi)|\b(haftam|ayim|gidisatim|butcem|harcamalarim).*(nasil|kis|azalt|duzelt)|\b(program|plan|menu|liste)\w*\b.*\b(olustur|hazirla|kur|yaz|cikar|yap)|\b(olustur|hazirla|cikar)\w*\b.*\b(program|plan|menu)|tasarruf (et|yap|oner)/;
/** Düşünme isteyen iş mi; kısa kayıtlar ve sorular hızlı modelde kalır */
export function isHard(text) { const t = foldText(text); return HARD.test(t) || t.length > 280; }

// ---------- Yanıtın altındaki grafik kartı ----------
const CARD_TOPICS = {
    water: /\bsu(yu|yum|yumu|ya|dan)?\b/, food: /\b(kalori|kcal|protein|makro|beslen|yedikler)/, spend: /\b(harca|gider(im|ler)|para(m|mi|yi)?\b|masraf)/, sleep: /\b(uyku|uyudu|uyumus)/, weight: /\b(kilom|kilomu|kilo (ver|al|degis|grafi)|tarti)/,
    workout: /\b(antrenman|spor)/, reading: /\b(sayfa|okudum|okumus|okuma duzen)/
};
/** Durum sorusuna uyan kart (ai-cards.js) ya da null. Kayıt, plan, öneri ve kartın göstermediği dönem soruları kartsız kalır */
export function pickCard(text) {
    const t = foldText(text);
    if (t.length > 140 || /\b(ekle|kaydet|sil|hatirlat|planla|hazirla|olustur|degistir|duzelt|baslat|ac)\b|\b(dun|gecen|onceki|evvelki|yarin|gelecek|yillik|yil|son (iki|uc|alti|\d+) (ay|hafta)|ocak|subat|mart|nisan|mayis|haziran|temmuz|agustos|eylul|ekim|kasim|aralik)\b|liste|market|kitap oner|ne demek|neden|nicin|kac (kalori|kcal|protein) (var|eder|yakar)/.test(t)) return null;
    if (!/\?|\b(nasil\w*|ne kadar|kac|goster\w*|ozet\w*|grafi\w*|durum\w*|toplam\w*|en cok|neye|nereye|ortalama\w*|kaldi|kalan|ne yesem)\b/.test(t)) return null;
    const found = Object.keys(CARD_TOPICS).filter(k => CARD_TOPICS[k].test(t)), month = /\b(bu ay|ayin|aylik)\b/.test(t), all = /\bhafta(m|lik|mi|yi)?\b/.test(t);
    if (!found.length) return /\b(bugun nasil\w*|gunum nasil|nasil gidiyorum|bugunum nasil|bugunku durum\w*)/.test(t) ? 'today' : all && /nasil|ozet|goster|durum/.test(t) ? 'week' : null;
    if (found.every(k => k === 'water' || k === 'food') && (found.length > 1 || /ne yesem/.test(t))) return all || month ? null : 'today';
    if (found.length > 1) return null;
    // 'Muz kaç kalori?' besini sorar, günü değil
    if (found[0] === 'food' && /\bkac\b/.test(t) && !/(aldim|yedim|kaldi|kalorim|hedef)/.test(t)) return null;
    if (found[0] === 'spend') return all || /\bbugun\b/.test(t) ? 'spendweek' : 'spendmonth';
    return month && found[0] !== 'weight' ? null : found[0];
}

// ---------- Anında yapılan basit kayıtlar ----------
const number = (s) => Number(s.replace(',', '.'));
const clock = (s) => { const m = /^(\d{1,2})[:.](\d{2})$/.exec(s); return m && m[1] < 24 && m[2] < 60 ? `${m[1].padStart(2, '0')}:${m[2]}` : null; };
/** Tek ve kuşkusuz cümleyi araç çağrısına çevirir; en ufak belirsizlikte null döner ve modele gider. screens: { ad: ekran } */
export function quickCall(raw, screens = {}) {
    const clean = String(raw || '').trim().replace(/[.!]+$/, '').replace(/\s+/g, ' '), t = foldText(clean);
    if (!t || t.length > 120) return null;
    let m = /^(?:bugun |simdi |az once )?(\d{2,4}) ?(?:ml|mililitre) su(?:yu)?(?: (?:ictim|ekle|kaydet|daha ictim))?$/.exec(t) || /^su(?:yu)? (?:ekle )?(\d{2,4}) ?(?:ml|mililitre)(?: (?:ictim|ekle|kaydet))?$/.exec(t);
    if (m && number(m[1]) >= 50 && number(m[1]) <= 3000) return { name: 'addWaterLog', args: { amount: number(m[1]) } };
    m = /^(?:bugun |simdi )?(yarim|bir|1|1[,.]5|iki|2) (?:litre|lt) su(?: (?:ictim|ekle|kaydet))?$/.exec(t);
    if (m) return { name: 'addWaterLog', args: { amount: { yarim: 500, bir: 1000, 1: 1000, iki: 2000, 2: 2000 }[m[1]] || 1500 } };
    m = /^(?:bugun |simdi |az once )?(bir|1|iki|2|uc|3) bardak su(?: (?:ictim|ekle|kaydet))$/.exec(t);
    if (m) return { name: 'addWaterLog', args: { amount: 250 * ({ bir: 1, iki: 2, uc: 3 }[m[1]] || Number(m[1])) } };      // Su ekranındaki bardak 250 ml
    m = /^(?:bugun |bu sabah |sabah )?(?:kilom|tartildim|tarti) (\d{2,3}(?:[,.]\d{1,2})?)(?: ?(?:kg|kilo))?(?: (?:cikti|oldu|geldi))?$/.exec(t) || /^(?:bugun |bu sabah |su an )?(\d{2,3}(?:[,.]\d{1,2})?) ?(?:kg|kilo)yum$/.exec(t);
    if (m && number(m[1]) >= 30 && number(m[1]) <= 300) return { name: 'quick_weight', args: { weight: number(m[1]) } };
    m = /^(?:dun gece |gece |bu gece )?(\d{1,2}[:.]\d{2})(?:'?[dt][ea])? yattim,? (?:ve )?(?:sabah )?(\d{1,2}[:.]\d{2})(?:'?[dt][ea])? (?:kalktim|uyandim)$/.exec(t);
    if (m && clock(m[1]) && clock(m[2])) return { name: 'log_sleep', args: { from: clock(m[1]), to: clock(m[2]) } };
    // Ürün adı kullanıcının yazdığı gibi kalsın diye özgün metinden alınır
    m = /^(?:al[ıi][şs]veri[şs] )?listeme? (.{2,80}) ekle$/iu.exec(clean) || /^(?:al[ıi][şs]veri[şs] )?listesine (.{2,80}) ekle$/iu.exec(clean) || /^(.{2,80}?)(?:'?[yn]?[ıiuüIİ])? (?:al[ıi][şs]veri[şs] )?(?:listeme|listeye|listesine) ekle$/iu.exec(clean);
    if (m && !/\b(ve sonra|ayrica|bir de|hatirlat|ictim|yedim|malzeme|bunlar|onlar|sunlar|hepsi|eksik|olan|gerek)/.test(foldText(m[1]))) {
        const items = m[1].split(/\s*,\s*|\s+ve\s+/i).map(s => s.trim()).filter(Boolean);
        if (items.length && items.every(s => s.split(' ').length <= 4 && !/^(bunu|onu|sunu)$/i.test(s))) return { name: 'addShoppingItems', args: { items: items.map(s => s[0].toLocaleUpperCase('tr') + s.slice(1)) } };
    }
    m = /^(.{2,30}?)(?: (?:ekranini|sayfasini|ekrani))? ac$/.exec(t);
    if (m) { const id = Object.keys(screens).find(k => { const n = foldText(screens[k]); return m[1] === n || (m[1].startsWith(n) && /^'?[yn]?[iu]$/.test(m[1].slice(n.length))); }); if (id) return { name: 'open_screen', args: { screen: id } }; }
    return null;
}
