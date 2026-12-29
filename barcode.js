// Barkodla besin bulma: kameradan EAN/UPC okur (assets/vendor/ean.js), ürünü Open Food Facts'ten getirir.
// Görüntü cihazda işlenir, hiçbir yere gönderilmez; servise yalnızca barkod numarası gider.
import { closeSheet, isSheetOpen, openSheet } from "./sheet.js";

const API = 'https://world.openfoodfacts.org/api/v2/product/';
const FIELDS = 'code,product_name,product_name_tr,brands,quantity,nutriments';
const SCAN_MS = 140;
const WAIT_MS = 12_000;
const MODAL = 'barcode-modal';
const $ = (id) => document.getElementById(id);
let run = 0, stream = null, handlers = null, lastCode = '';

/** Barkod numarasının denetim basamağı doğru mu (EAN-8, UPC-A, EAN-13) */
export function validCode(raw) {
    const code = String(raw || '').replace(/\D/g, '');
    if (![8, 12, 13].includes(code.length)) return null;
    const d = [...code].map(Number), check = d.pop();
    const sum = d.reverse().reduce((n, x, i) => n + x * (i % 2 ? 1 : 3), 0);
    return (10 - sum % 10) % 10 === check ? code : null;
}
const n = (v) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? x : null; };
/** Servisin yanıtından 100 g/ml değerleri; ad ya da kalori yoksa eksik alan null kalır */
export function toFood(product, code) {
    const v = product?.nutriments || {}, brand = String(product?.brands || '').split(',')[0].trim(), title = String(product?.product_name_tr || product?.product_name || '').trim();
    const kcal = n(v['energy-kcal_100g']) ?? (n(v['energy_100g']) !== null ? n(v['energy_100g']) / 4.184 : null);
    const name = [brand && !title.toLocaleLowerCase('tr').includes(brand.toLocaleLowerCase('tr')) ? brand : '', title].filter(Boolean).join(' ').slice(0, 100);
    return {
        barcode: code, name, kcal: kcal === null || kcal > 900 ? null : Math.round(kcal),
        protein: Math.round(Math.min(100, n(v.proteins_100g) ?? 0)), karb: Math.round(Math.min(100, n(v.carbohydrates_100g) ?? 0)), yag: Math.round(Math.min(100, n(v.fat_100g) ?? 0)),
        unit: /\d\s*(ml|cl|l|lt|litre)\b/i.test(String(product?.quantity || '')) ? 'ml' : 'gr'
    };
}
async function lookup(code) {
    const res = await fetch(`${API}${code}.json?fields=${FIELDS}`, { signal: AbortSignal.timeout(WAIT_MS) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Open Food Facts ${res.status}`);
    const data = await res.json();
    return data.status === 1 && data.product ? toFood(data.product, code) : null;
}

// ---------- Kamera ----------
function stop() {
    run++;
    stream?.getTracks().forEach(t => t.stop());
    stream = null;
    const video = $('barcode-video');
    if (video) video.srcObject = null;
}
const say = (text) => { $('barcode-status').textContent = text; };
function show(state) {
    $('barcode-cam').classList.toggle('hidden', state !== 'scan');
    $('barcode-missing').classList.toggle('hidden', state !== 'missing');
    $('barcode-again').classList.toggle('hidden', state !== 'missing');
}
async function start() {
    stop();
    const mine = run;
    show('scan');
    say('Kamera açılıyor...');
    try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('kamera yok');
        const [{ readBarcode }, cam] = await Promise.all([import('./assets/vendor/ean.js?v=1'), navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } })]);
        if (mine !== run) return cam.getTracks().forEach(t => t.stop());
        stream = cam;
        const video = $('barcode-video'), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
        video.srcObject = cam;
        await video.play();
        if (mine !== run) return;
        say('Barkodu çerçevenin içine getir.');
        let turn = 0;
        const look = () => {
            if (mine !== run) return;
            if (!isSheetOpen(MODAL) || document.hidden) return stop();
            const vw = video.videoWidth, vh = video.videoHeight;
            if (vw) {
                // Bir karede orta şerit, birinde bütün görüntü: uzaktaki ve yan duran barkod da yakalanır
                const part = turn++ % 2 ? 1 : 0.45, h = Math.round(vh * part), scale = Math.min(1, 960 / vw);
                canvas.width = Math.round(vw * scale); canvas.height = Math.round(h * scale);
                ctx.drawImage(video, 0, (vh - h) / 2, vw, h, 0, 0, canvas.width, canvas.height);
                const code = validCode(readBarcode(ctx.getImageData(0, 0, canvas.width, canvas.height)));
                if (code) return found(code);
            }
            setTimeout(look, SCAN_MS);
        };
        look();
    } catch (err) {
        if (mine !== run) return;
        console.warn('Barkod okuyucu açılamadı:', err);
        stop();
        $('barcode-cam').classList.add('hidden');
        say(err?.name === 'NotAllowedError' ? 'Kameraya izin verilmedi. Numarayı elle yazabilirsin.' : 'Kamera açılamadı. Numarayı elle yazabilirsin.');
    }
}

async function found(code) {
    stop();
    const mine = run, own = handlers.own(code);
    navigator.vibrate?.(30);
    lastCode = code;
    if (own) { closeSheet(MODAL); return handlers.onOwn(own); }
    say(`${code} aranıyor...`);
    $('barcode-find').disabled = true;
    try {
        const food = await lookup(code);
        if (mine !== run || !isSheetOpen(MODAL)) return;
        if (food?.name && food.kcal !== null) { closeSheet(MODAL); return handlers.onFood(food); }
        lastFood = food?.name ? { ...food, kcal: 0 } : { barcode: code, name: '' };
        show('missing');
        say(food?.name ? `${food.name} bulundu ama kalorisi girilmemiş.` : `${code} numaralı ürün veri tabanında yok.`);
    } catch (err) {
        if (mine !== run) return;
        console.warn('Ürün aranamadı:', err);
        lastFood = { barcode: code, name: '' };
        show('missing');
        say(navigator.onLine ? 'Ürün servisine ulaşılamadı. Biraz sonra yeniden dene.' : 'İnternet yok. Ürünü elle girebilirsin.');
    } finally {
        $('barcode-find').disabled = false;
    }
}
let lastFood = null;

function typed() {
    const code = validCode($('barcode-number').value);
    if (!code) return alert('Barkodun altındaki 8, 12 ya da 13 haneli numarayı eksiksiz yaz.');
    return found(code);
}

/** handlers: { own(code), onOwn(food), onFood(food), onPhoto(), onManual(food) } */
export function openBarcode(next) {
    handlers = next;
    lastFood = null;
    $('barcode-number').value = '';
    const leave = () => { stop(); closeSheet(MODAL); };
    $(MODAL).querySelector('.mzr-scrim').onclick = leave;
    $('barcode-find').onclick = typed;
    $('barcode-number').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); typed(); } };
    $('barcode-photo').onclick = () => { leave(); handlers.onPhoto(); };
    $('barcode-manual').onclick = () => { leave(); handlers.onManual(lastFood || { barcode: lastCode, name: '' }); };
    $('barcode-again').onclick = start;
    openSheet(MODAL);
    start();
}
