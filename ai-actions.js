// Asistanın çekirdek araçlarının işleyişi ve araçların ortak yardımcıları. Ek araçlar ai-tools.js dosyasındadır.
import { db } from "./firebase-config.js";
import { addDoc, collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { CURRENCY_SYMBOLS, DEFAULT_GOALS, bookSummary, calculateAgeFromDob, dayAverage, foldText, formatLocalDateYMD, formatMoney, getFinanceCurrency, getLastActiveBookId, getPendingSubscriptionOccurrences, getUpcomingSubscriptions, movieSummary, parseLocalDate, pickActiveBook, pickActiveMovie, resumedGeneratedMonth, sumMoney, toWaterGoalMl } from "./utils.js";
import { extraTools, goalsOf, learningWeek, libraryName, monthBudgets } from "./ai-tools.js";
import { logMeasures } from "./body-log.js";
import { budgetText } from "./budget.js";
import { CHALLENGE_CONFIGS, generateDaySets, isChallengeFinished, withCompletedDay } from "./challenges.js";
import { getDailySummaryRef } from "./dashboard.js";
import { cleanInstallments, installmentInfo } from "./installments.js";
import { buildDoses, hasStock, isLowStock, normalizeTimes, refreshDashboardMedsWidget, writeDose } from "./meds.js";
import { finishMark, logPages } from "./read-log.js";
import { fetchSharedProfile, updateSharedProfile } from "./sharedState.js";
import { isSheetOpen } from "./sheet.js";
import { deleteWithUndo } from "./undo.js";
import { aiAddDayToProgram, aiAddExerciseToDay, aiCreateNewProgram, aiDeleteDay, aiEnsureWorkoutLoaded, aiGetSplits, aiGetUserWorkoutContext, aiRemoveExerciseFromDay, aiUpdateExerciseSets } from "./workout.js";

let currentUid = null;
export const setAiUser = (uid) => { currentUid = uid; };

export const formatAiMoney = (val) => formatMoney(val, getFinanceCurrency(currentUid));
export const userCol = (name) => collection(db, "users", currentUid, name);
const monthKey = (date = new Date()) => formatLocalDateYMD(date).slice(0, 7);
export const readAll = async (name) => (await getDocs(userCol(name))).docs.map(d => ({ id: d.id, ...d.data() }));
const readMonthTxs = async (ym) => (await getDocs(query(userCol("finance_transactions"),
    where("dateStr", ">=", `${ym}-01`), where("dateStr", "<=", `${ym}-31`)))).docs.map(d => ({ id: d.id, ...d.data() }));

// Asistanın verdiği tarih gerçek bir gün değilse (ör. 2026-02-31) kullanılmaz
function validDateStr(value) {
    const text = typeof value === 'string' ? value.trim() : '';
    const d = /^\d{4}-\d{2}-\d{2}$/.test(text) ? parseLocalDate(text) : null;
    return d && formatLocalDateYMD(d) === text ? text : null;
}

// Ada göre tek kayıt bulur: önce birebir ad, sonra içinde geçen. Belirsizse yanlış kaydı seçmek yerine sorar.
function findByName(list, name, what, field = 'name') {
    const q = foldText(String(name || '').trim());
    if (!q) throw new Error(`${what} adı belirtilmedi.`);
    const nameOf = (item) => foldText(String(item[field] || '').trim());
    const exact = list.filter(item => nameOf(item) === q);
    const found = exact.length ? exact : list.filter(item => nameOf(item).includes(q));
    if (found.length === 0) {
        const names = list.map(item => item[field]).filter(Boolean).slice(0, 15).join(', ');
        throw new Error(`'${name}' adlı ${what} bulunamadı.${names ? ` Mevcut olanlar: ${names}` : ''}`);
    }
    if (found.length > 1 && !exact.length) throw new Error(`Birden fazla ${what} eşleşti: ${found.map(item => item[field]).join(', ')}. Hangisi olduğunu sor.`);
    return found[0];
}

// Model kimlik yerine ad gönderebilir ya da uydurabilir; bulunamayan değer yazılmaz
async function checkedId(col, value) {
    if (!value) return null;
    const list = await readAll(col), q = foldText(String(value));
    return (list.find(x => x.id === value) || list.find(x => foldText(x.name || '') === q))?.id || null;
}
const nameExists = (list, name) => list.some(item => foldText(String(item.name || '').trim()) === foldText(name));

// Bakiye her zaman ayın kayıtlarından yeniden hesaplanır
async function refreshBalance() {
    const { refreshMonthlyBalance } = await import('./finance.js');
    await refreshMonthlyBalance(currentUid);
}

const describeTx = (tx) => `${tx.title} (${formatAiMoney(tx.amount)}, ${tx.dateStr || ''})`;

// Başlık, tutar ve tarihe göre tek işlem bulur. Yanlış kayda dokunmaktansa hangisi olduğu sorulur.
async function findTransaction(args) {
    const title = foldText(String(args.title || '').trim());
    if (!title) throw new Error("İşlem başlığı belirtilmedi.");
    const amount = parseFloat(args.amount);
    const date = validDateStr(args.dateStr);
    const snap = await getDocs(date
        ? query(userCol("finance_transactions"), where("dateStr", "==", date))
        : query(userCol("finance_transactions"), orderBy("dateStr", "desc"), limit(1000)));
    const titleOf = (tx) => foldText(String(tx.title || '').trim());
    const similar = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        .filter(tx => titleOf(tx).includes(title) && (!(amount > 0) || Math.abs((parseFloat(tx.amount) || 0) - amount) <= 0.01));
    const exact = similar.filter(tx => titleOf(tx) === title);
    const candidates = exact.length ? exact : similar;
    if (candidates.length === 0) throw new Error(`'${args.title}' ile eşleşen bir işlem bulunamadı.`);
    const different = [...new Set(candidates.map(describeTx))];
    if (different.length > 1) throw new Error(`Birden fazla işlem eşleşti: ${different.slice(0, 6).join(' | ')}. Hangisi olduğunu tutar ve tarihiyle sor.`);
    return candidates[0];
}

// ai-tools.js araçlarının kullandığı ortak işlevler
export const toolContext = () => ({
    uid: currentUid, userCol, readAll, findByName, validDateStr, findTransaction, refreshBalance,
    money: formatAiMoney, contextChanged: () => document.dispatchEvent(new CustomEvent('mizirap:aiNotesChanged')),
    quietly: (promise) => promise.catch(err => {
        console.error("Geri alınamadı:", err);
        alert("Geri alınamadı. Bağlantını kontrol et.");
    }),
    closePanel: () => { if (isSheetOpen(document.getElementById('ai-chat-panel'))) window.toggleAiChatPanel(); }
});

export const MED_TIMINGS = ['Tok karnına', 'Aç karnına', 'Sabah', 'Akşam', 'Yatmadan önce', 'Fark etmez'];

export const isBlank = (v) => v === undefined || v === null || v === '';

export const isValidDayOfMonth = (v) => {
    const raw = String(v ?? '').trim();
    if (!/^\d+$/.test(raw)) return false;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 1 && n <= 31;
};

export const normalizeMedTiming = (v) => {
    const q = foldText(String(v ?? '').trim());
    return q ? (MED_TIMINGS.find(t => foldText(t) === q) || null) : 'Tok karnına';
};

export function isReadOnlyAiToolCall(fc) {
    const name = fc && typeof fc.name === 'string' ? fc.name : '';
    return /^(get|list|search)_/.test(name);
}

export async function executeAiTool(funcCall) {
    let message = "İşlem başarıyla tamamlandı.";
    funcCall.args = funcCall.args || {};
    if (extraTools[funcCall.name]) {
        return extraTools[funcCall.name].run(funcCall.args, toolContext());
    }
    if (funcCall.name === "addFinanceTransaction") {
                const amount = parseFloat(funcCall.args.amount);
                if (isNaN(amount) || amount <= 0) throw new Error("Geçersiz veya eksik işlem tutarı.");

                const txType = funcCall.args.type === 'expense' ? 'expense' : 'income';
                let categoryId = null;
                let pmId = null;

                if (txType === 'expense') {
                    categoryId = await checkedId("finance_categories", funcCall.args.categoryId);
                    pmId = await checkedId("finance_payment_methods", funcCall.args.paymentMethodId);
                    if (!pmId) {
                        const pmSnap = await getDocs(query(collection(db, "users", currentUid, "finance_payment_methods"), limit(1)));
                        if (!pmSnap.empty) {
                            pmId = pmSnap.docs[0].id;
                        }
                    }
                }

                const reqDate = validDateStr(funcCall.args.dateStr) || formatLocalDateYMD();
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

                await addDoc(userCol("finance_transactions"), txData);
                await refreshBalance();
                message = `${formatAiMoney(amount)} ${txType === 'income' ? 'gelir' : 'gider'} (${txData.title}, ${reqDate}) eklendi.`;
                if (txType === 'expense' && reqDate.startsWith(monthKey())) {
                    // Kayıt yapıldı; bütçe okunamazsa işlem başarısız sayılmaz
                    const tight = (await monthBudgets(toolContext()).catch(() => [])).filter(b => b.state !== 'ok' && (b.id === categoryId || b.id === 'total'));
                    if (tight.length) message += ` BÜTÇE: ${tight.map(b => budgetText(b, formatAiMoney)).join('. ')}.`;
                }

            } else if (funcCall.name === "get_finance_summary") {
                const now = new Date();
                const curYm = monthKey(now);
                const reqMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(funcCall.args.month || '') ? funcCall.args.month : curYm;
                const [reqY, reqM] = reqMonth.split('-').map(Number);
                const prevMonth = monthKey(new Date(reqY, reqM - 2, 1));

                const [txs, prevTxs, categories, methods, subs] = await Promise.all([
                    readMonthTxs(reqMonth), readMonthTxs(prevMonth),
                    readAll("finance_categories"), readAll("finance_payment_methods"), readAll("finance_subscriptions")
                ]);
                const catNames = new Map(categories.map(c => [c.id, c.name]));
                const pmNames = new Map(methods.map(m => [m.id, m.name]));
                const amountOf = (tx) => parseFloat(tx.amount) || 0;
                const total = (list) => sumMoney(list.map(tx => tx.amount));
                const breakdown = (list, nameOf) => {
                    const sums = {};
                    list.forEach(tx => { sums[nameOf(tx)] = sumMoney([sums[nameOf(tx)] || 0, amountOf(tx)]); });
                    return Object.entries(sums).sort((a, b) => b[1] - a[1]);
                };
                const catOf = (tx) => catNames.get(tx.categoryId) || 'Diğer';

                const expenses = txs.filter(tx => tx.type === 'expense');
                const totalIncome = total(txs.filter(tx => tx.type === 'income'));
                const totalExpense = total(expenses);
                const fixedExpense = total(expenses.filter(tx => tx.subscriptionId));
                const net = totalIncome - totalExpense;
                const elapsedDays = reqMonth === curYm ? now.getDate() : new Date(reqY, reqM, 0).getDate();
                const pct = (part, whole) => Math.round((part / whole) * 100);

                const parts = [
                    `${reqMonth} Aylık Analiz (${getFinanceCurrency(currentUid)}) -> Gelir: ${formatAiMoney(totalIncome)}, Gider: ${formatAiMoney(totalExpense)}, Net: ${formatAiMoney(net)} (${txs.length} işlem).`,
                    `Günlük Ort. Harcama: ${formatAiMoney(Math.round(totalExpense / elapsedDays))} (${elapsedDays} gün).`
                ];
                if (totalIncome > 0) parts.push(`Tasarruf Oranı: %${pct(net, totalIncome)}.`);
                if (totalExpense > 0) {
                    const fixedPct = pct(fixedExpense, totalExpense);
                    parts.push(`Sabit/Değişken Gider: Sabit ${formatAiMoney(fixedExpense)} (%${fixedPct}), Değişken ${formatAiMoney(totalExpense - fixedExpense)} (%${100 - fixedPct}).`);
                }
                if (reqMonth === curYm) {
                    const upcoming = getUpcomingSubscriptions(subs, now);
                    parts.push(`Ay Sonu Tahmini Bakiye: ${formatAiMoney(net - total(upcoming))} (kalan ${upcoming.length} sabit gider: ${formatAiMoney(total(upcoming))}).`);
                    if (upcoming.length) parts.push(`Yaklaşan Sabit Giderler: ${upcoming.map(sub => `${sub.title || 'Sabit Gider'} (${formatAiMoney(sub.amount)}, ${sub.dateStr})`).join(' | ')}.`);
                }
                const prevExpense = total(prevTxs.filter(tx => tx.type === 'expense'));
                if (prevExpense > 0) {
                    // Süren ay, geçen ayın aynı günlerine kadar olan kısmıyla karşılaştırılır (Finans ekranı ve aylık karne gibi)
                    const running = reqMonth === curYm, same = running ? total(prevTxs.filter(tx => tx.type === 'expense' && Number(String(tx.dateStr).slice(8, 10)) <= elapsedDays)) : prevExpense;
                    const diff = same > 0 ? pct(totalExpense - same, same) : null;
                    parts.push(`Önceki Ay (${prevMonth}): Gider ${formatAiMoney(prevExpense)}${running ? `, ilk ${elapsedDays} günde ${formatAiMoney(same)}` : ''}${diff === null ? '' : ` (bu ay ${running ? 'aynı günlere' : 'ona'} göre ${diff >= 0 ? '+' : '-'}%${Math.abs(diff)})`}, Gelir ${formatAiMoney(total(prevTxs.filter(tx => tx.type === 'income')))}.`);
                }
                if (totalExpense > 0) {
                    parts.push(`Kategori Dağılımı: ${breakdown(expenses, catOf).map(([k, v]) => `${k}: ${formatAiMoney(v)} (%${pct(v, totalExpense)})`).join(', ')}.`);
                    parts.push(`Ödeme Yöntemi Dağılımı: ${breakdown(expenses, tx => pmNames.get(tx.paymentMethodId) || 'Belirtilmemiş').map(([k, v]) => `${k}: ${formatAiMoney(v)}`).join(', ')}.`);
                    parts.push(`En Yüksek 3 Harcama: ${[...expenses].sort((a, b) => amountOf(b) - amountOf(a)).slice(0, 3).map(tx => `${tx.title || 'Gider'} (${formatAiMoney(tx.amount)}, ${catOf(tx)}, ${tx.dateStr})`).join(' | ')}.`);
                }
                if (txs.length) {
                    const recent = [...txs].sort((a, b) => String(b.dateStr).localeCompare(String(a.dateStr))).slice(0, 5);
                    parts.push(`Son 5 İşlem: ${recent.map(tx => `${tx.dateStr} ${tx.title || ''} (${tx.type === 'income' ? '+' : '-'}${formatAiMoney(tx.amount)})`).join(' | ')}.`);
                }
                message = parts.join(' ');

            } else if (funcCall.name === "get_finance_transactions") {
                const args = funcCall.args;
                const monthArg = typeof args.month === 'string' ? args.month.trim() : '';
                const fromDate = validDateStr(args.fromDate), toDate = validDateStr(args.toDate);
                const maxRes = Math.min(30, Math.max(1, parseInt(args.maxResults, 10) || 15));
                const [txs, categories, methods] = await Promise.all([
                    monthArg === 'all'
                        ? getDocs(query(userCol("finance_transactions"), orderBy("dateStr", "desc"), limit(1000))).then(snap => snap.docs.map(d => d.data()))
                        : fromDate || toDate ? getDocs(query(userCol("finance_transactions"), where("dateStr", ">=", fromDate || '2000-01-01'), where("dateStr", "<=", toDate || formatLocalDateYMD()))).then(snap => snap.docs.map(d => d.data()))
                        : readMonthTxs(/^\d{4}-\d{2}$/.test(monthArg) ? monthArg : monthKey()),
                    readAll("finance_categories"),
                    readAll("finance_payment_methods")
                ]);
                const catNames = new Map(categories.map(c => [c.id, c.name]));
                const pmNames = new Map(methods.map(m => [m.id, m.name]));
                const text = foldText(String(args.queryText || '').trim());
                const catFilter = foldText(String(args.categoryName || '').trim());

                const matched = txs.filter(tx =>
                    (!['expense', 'income'].includes(args.type) || tx.type === args.type) &&
                    (!catFilter || foldText(catNames.get(tx.categoryId) || '').includes(catFilter)) &&
                    (!text || foldText(`${tx.title || ''} ${tx.note || ''}`).includes(text))
                ).sort((a, b) => String(b.dateStr).localeCompare(String(a.dateStr)));
                const total = (type) => sumMoney(matched.filter(tx => tx.type === type).map(tx => tx.amount));

                if (matched.length === 0) {
                    message = "Bu kriterlere uyan finans işlemi bulunamadı.";
                } else {
                    const lines = matched.slice(0, maxRes).map(tx => {
                        const extra = [catNames.get(tx.categoryId), pmNames.get(tx.paymentMethodId), tx.note].filter(Boolean).join(', ');
                        return `${tx.dateStr} | ${tx.title || 'İşlem'}: ${tx.type === 'income' ? '+' : '-'}${formatAiMoney(tx.amount)}${extra ? ` (${extra})` : ''}`;
                    });
                    message = `${matched.length} işlem bulundu (Gelir: ${formatAiMoney(total('income'))}, Gider: ${formatAiMoney(total('expense'))}). Liste: ${lines.join(' ; ')}`;
                }

            } else if (funcCall.name === "delete_finance_transaction") {
                const tx = await findTransaction(funcCall.args);
                await deleteWithUndo([doc(userCol("finance_transactions"), tx.id)], { label: 'İşlem silindi', onUndo: () => refreshBalance() });
                await refreshBalance();
                message = `${describeTx(tx)} işlemi silindi.`;

            } else if (funcCall.name === "list_finance_categories") {
                const names = (await readAll("finance_categories")).map(c => c.name || 'İsimsiz');
                message = names.length ? `Harcama Türleri (${names.length} adet): ${names.join(', ')}` : "Kayıtlı harcama türü bulunmuyor.";

            } else if (funcCall.name === "add_finance_category") {
                const name = String(funcCall.args.name || '').trim().slice(0, 40);
                if (!name) throw new Error("Harcama türü adı boş olamaz.");
                if (nameExists(await readAll("finance_categories"), name)) {
                    message = `'${name}' harcama türü zaten mevcut.`;
                } else {
                    await addDoc(userCol("finance_categories"), { name, icon: 'category', createdAt: serverTimestamp() });
                    message = `'${name}' harcama türü eklendi.`;
                }

            } else if (funcCall.name === "delete_finance_category") {
                const target = findByName(await readAll("finance_categories"), funcCall.args.name, 'harcama türü');
                await deleteWithUndo([doc(userCol("finance_categories"), target.id)], { label: 'Harcama türü silindi' });
                message = `'${target.name}' harcama türü silindi.`;

            } else if (funcCall.name === "list_payment_methods") {
                const list = (await readAll("finance_payment_methods")).map(p => `${p.name || 'İsimsiz'}${p.type ? ` (${p.type})` : ''}`);
                message = list.length ? `Ödeme Yöntemleri (${list.length} adet): ${list.join(', ')}` : "Kayıtlı ödeme yöntemi bulunmuyor.";

            } else if (funcCall.name === "add_payment_method") {
                const name = String(funcCall.args.name || '').trim().slice(0, 40);
                if (!name) throw new Error("Ödeme yöntemi adı boş olamaz.");
                const pmType = ['Nakit', 'Kart'].includes(funcCall.args.type) ? funcCall.args.type : foldText(name).includes('nakit') ? 'Nakit' : 'Kart';
                if (nameExists(await readAll("finance_payment_methods"), name)) {
                    message = `'${name}' ödeme yöntemi zaten mevcut.`;
                } else {
                    await addDoc(userCol("finance_payment_methods"), { name, type: pmType, icon: 'credit_card', createdAt: serverTimestamp() });
                    message = `'${name}' (${pmType}) ödeme yöntemi eklendi.`;
                }

            } else if (funcCall.name === "delete_payment_method") {
                const target = findByName(await readAll("finance_payment_methods"), funcCall.args.name, 'ödeme yöntemi');
                await deleteWithUndo([doc(userCol("finance_payment_methods"), target.id)], { label: 'Ödeme yöntemi silindi' });
                message = `'${target.name}' ödeme yöntemi silindi.`;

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
                        const parts = installmentInfo(s), isActive = s.active !== false && parts?.left !== 0;
                        if (isActive) activeTotal += amt;
                        const catText = (s.categoryId && catMap[s.categoryId]) ? `, ${catMap[s.categoryId]}` : '';
                        lines.push(`${s.title || 'Sabit Gider'}: ${formatAiMoney(amt)} (Her ayın ${s.dayOfMonth || 1}. günü${catText}, ${parts ? `taksit ${parts.paid}/${parts.total}, kalan ${formatAiMoney(parts.leftAmount)}, ` : ''}${isActive ? 'Aktif' : 'Pasif'})`);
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
                const rawDay = funcCall.args?.dayOfMonth;
                let dayOfMonth = now.getDate();
                if (!isBlank(rawDay)) {
                    if (!isValidDayOfMonth(rawDay)) throw new Error("Sabit giderin günü 1 ile 31 arasında bir tam sayı olmalı.");
                    dayOfMonth = Number(rawDay);
                }

                let pmId = await checkedId("finance_payment_methods", funcCall.args?.paymentMethodId);
                if (!pmId) {
                    const pmSnap = await getDocs(query(collection(db, "users", currentUid, "finance_payment_methods"), limit(1)));
                    if (!pmSnap.empty) pmId = pmSnap.docs[0].id;
                }
                const categoryId = await checkedId("finance_categories", funcCall.args?.categoryId);

                const installments = cleanInstallments(funcCall.args?.installments);
                const subId = "sub_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
                const occurrences = getPendingSubscriptionOccurrences({
                    startDateStr: todayStr,
                    dayOfMonth,
                    lastGeneratedMonth: null,
                    todayDate: now,
                    installments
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
                    installments,
                    active: true,
                    lastGeneratedMonth,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                });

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
                });

                await batch.commit();
                await refreshBalance();
                message = `'${title}' (${formatAiMoney(amount)}, her ayın ${dayOfMonth}. günü) aylık sabit gider olarak eklendi.`;

            } else if (funcCall.name === "toggle_subscription") {
                const target = findByName(await readAll("finance_subscriptions"), funcCall.args.title, 'sabit gider', 'title');
                const nextActive = Boolean(funcCall.args.active);
                const resumed = nextActive && target.active === false;
                const now = new Date();
                let lastGeneratedMonth = target.lastGeneratedMonth || null;
                let occurrences = [];
                if (resumed) {
                    lastGeneratedMonth = resumedGeneratedMonth(target, now);
                    occurrences = getPendingSubscriptionOccurrences({
                        startDateStr: target.startDateStr || formatLocalDateYMD(now),
                        dayOfMonth: target.dayOfMonth,
                        lastGeneratedMonth,
                        todayDate: now,
                        installments: target.installments
                    });
                    if (occurrences.length > 0) {
                        lastGeneratedMonth = occurrences[occurrences.length - 1].monthKey;
                    }
                }
                const batch = writeBatch(db);
                batch.update(doc(userCol("finance_subscriptions"), target.id), {
                    active: nextActive,
                    ...(resumed ? { lastGeneratedMonth } : {}),
                    updatedAt: serverTimestamp()
                });
                occurrences.forEach(occ => {
                    const txId = `sub_${target.id}_${occ.monthKey}`;
                    batch.set(doc(userCol("finance_transactions"), txId), {
                        title: target.title,
                        amount: Number(target.amount) || 0,
                        type: 'expense',
                        categoryId: target.categoryId || null,
                        paymentMethodId: target.paymentMethodId || null,
                        dateStr: occ.dateStr,
                        note: target.note || '',
                        subscriptionId: target.id,
                        subscriptionMonth: occ.monthKey,
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp()
                    }, { merge: true });
                });
                await batch.commit();
                if (occurrences.length > 0) await refreshBalance();
                message = `'${target.title}' sabit gideri ${nextActive ? 'aktif edildi' : 'durduruldu'}${occurrences.length > 0 ? ' ve bugüne denk gelen gider oluşturuldu' : ''}.`;

            } else if (funcCall.name === "delete_subscription") {
                const target = findByName(await readAll("finance_subscriptions"), funcCall.args.title, 'sabit gider', 'title');
                const refs = [doc(userCol("finance_subscriptions"), target.id)];
                if (funcCall.args.deleteTransactions) {
                    const txSnap = await getDocs(query(userCol("finance_transactions"), where("subscriptionId", "==", target.id)));
                    refs.push(...txSnap.docs.map(d => d.ref));
                }
                await deleteWithUndo(refs, { label: 'Sabit gider silindi', onUndo: () => { if (refs.length > 1) refreshBalance(); } });
                if (refs.length > 1) await refreshBalance();
                message = refs.length > 1
                    ? `'${target.title}' sabit gideri ve ürettiği ${refs.length - 1} işlem silindi.`
                    : `'${target.title}' sabit gideri silindi.`;

            } else if (funcCall.name === "set_finance_currency") {
                const code = String(funcCall.args?.currency || '').trim().toUpperCase();
                if (!CURRENCY_SYMBOLS[code]) throw new Error("Geçersiz para birimi. Yalnızca TRY, USD, EUR veya GBP seçilebilir.");
                try {
                    if (currentUid) localStorage.setItem(`miz_fin_currency_${currentUid}`, code);
                    localStorage.setItem('miz_fin_currency', code);
                } catch {}
                if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
                    window.dispatchEvent(new CustomEvent('financeCurrencyChanged', { detail: { currency: code } }));
                }
                message = `Finans para birimi ${code} (${CURRENCY_SYMBOLS[code]}) olarak güncellendi.`;

            } else if (funcCall.name === "update_profile_data") {
                const args = funcCall.args || {};
                const updates = {};
                // Profil ekranındaki sınırlarla aynı
                const limits = { weight: [30, 300], height: [100, 250], age: [1, 120], waist: [40, 200], neck: [20, 60], hip: [40, 200], wrist: [10, 25], restingHr: [30, 200] };
                Object.entries(limits).forEach(([field, [min, max]]) => {
                    if (args[field] === undefined || args[field] === null || args[field] === '') return;
                    const v = parseFloat(args[field]);
                    if (!(v >= min && v <= max)) throw new Error(`${field} için geçerli aralık ${min}-${max}.`);
                    updates[field] = v;
                });
                if (args.gender === 'm' || args.gender === 'f') updates.gender = args.gender;
                if (['kilo_verme', 'koruma', 'kilo_alma'].includes(args.goal)) updates.goal = args.goal;
                if (['1.2', '1.375', '1.55', '1.725', '1.9'].includes(String(args.activity))) updates.activity = String(args.activity);

                if (typeof args.name === 'string' && args.name.trim()) updates.name = args.name.trim().slice(0, 80);
                if (args.dob) {
                    const dob = validDateStr(args.dob);
                    if (!dob || dob > formatLocalDateYMD()) throw new Error("Doğum tarihi YYYY-MM-DD biçiminde ve geçmişte olmalı.");
                    updates.dob = dob;
                    delete updates.age;
                }
                const ignored = ['gender', 'goal', 'activity'].filter(k => args[k] && updates[k] === undefined);
                if (ignored.length) throw new Error(`Geçersiz değer: ${ignored.map(k => `${k}=${args[k]}`).join(', ')}.`);

                let ageNote = '';
                if (updates.age) {
                    const profile = await fetchSharedProfile(currentUid);
                    const dobAge = calculateAgeFromDob(profile?.dob);
                    if (dobAge !== null) {
                        delete updates.age;
                        ageNote = ` Yaş, profildeki doğum tarihinden hesaplanıyor (${dobAge}); değiştirmek için Profil > Kişisel Bilgiler'de doğum tarihi düzeltilmeli.`;
                    }
                }
                if (Object.keys(updates).length === 0) throw new Error(ageNote.trim() || "Güncellenecek geçerli profil alanı bulunamadı.");

                await setDoc(doc(db, "users", currentUid, "profile", "data"), {
                    ...updates,
                    updatedAt: serverTimestamp()
                }, { merge: true });
                updateSharedProfile(updates);
                logMeasures(currentUid, updates).catch(err => console.error('Ölçü geçmişi yazılamadı:', err));
                message = `Profil bilgileri güncellendi: ${Object.entries(updates).map(([k, v]) => `${k}=${v}`).join(', ')}.${ageNote}`;

            } else if (funcCall.name === "get_calorie_goal") {
                const settingsRef = doc(db, "users", currentUid, "settings", "calories");
                const docSnap = await getDoc(settingsRef);
                const sumSnap = await getDoc(getDailySummaryRef(currentUid));
                let goal = DEFAULT_GOALS.kcal, consumed = 0;
                if (docSnap.exists() && docSnap.data().dailyCalorieGoal) goal = docSnap.data().dailyCalorieGoal;
                if (sumSnap.exists() && sumSnap.data().caloriesConsumed) consumed = sumSnap.data().caloriesConsumed;
                message = JSON.stringify({ dailyCalorieGoal: goal, caloriesConsumedToday: consumed, remaining: goal - consumed });
            } else if (funcCall.name === "update_calorie_goal") {
                const args = funcCall.args;
                const updates = {};
                let newGoal = null;
                if (!isBlank(args.calories)) {
                    newGoal = Math.round(Number(args.calories));
                    if (!(newGoal > 0)) throw new Error("Geçersiz kalori hedefi.");
                    updates.dailyCalorieGoal = newGoal;
                }
                if (Number(args.protein) > 0) updates.proteinGoal = Math.round(Number(args.protein));
                if (Number(args.carbs) > 0) updates.karbGoal = Math.round(Number(args.carbs));
                if (Number(args.fat) > 0) updates.yagGoal = Math.round(Number(args.fat));
                if (Object.keys(updates).length === 0) throw new Error("En az bir kalori veya makro hedefi belirtilmedi.");
                updates.updatedAt = serverTimestamp();

                const batch = writeBatch(db);
                batch.set(doc(db, "users", currentUid, "settings", "calories"), updates, { merge: true });
                if (newGoal !== null) {
                    batch.set(getDailySummaryRef(currentUid), { caloriesGoal: newGoal }, { merge: true });
                }
                await batch.commit();
                const parts = [
                    newGoal !== null && `Kalori ${newGoal} kcal`,
                    updates.proteinGoal && `Protein ${updates.proteinGoal} g`,
                    updates.karbGoal && `Karb ${updates.karbGoal} g`,
                    updates.yagGoal && `Yağ ${updates.yagGoal} g`
                ].filter(Boolean);
                message = `Beslenme hedefi güncellendi: ${parts.join(', ')}.`;
                const g = await goalsOf(toolContext()).catch(() => null), macroKcal = g ? g.protein * 4 + g.carbs * 4 + g.fat * 9 : 0;
                if (g && Math.abs(macroKcal - g.kcal) > g.kcal * 0.1) {
                    const fat = Math.round(g.kcal * 0.25 / 9), carbs = Math.max(0, Math.round((g.kcal - fat * 9 - g.protein * 4) / 4));
                    message += ` Uyarı: makro hedefleri (P${g.protein} K${g.carbs} Y${g.fat}) ${macroKcal} kcal ediyor, kalori hedefi ${g.kcal} kcal. Kısaca söyle ve P${g.protein} K${carbs} Y${fat} yapmayı öner.`;
                }
            } else if (funcCall.name === "get_water_goal") {
                const settingsRef = doc(db, "users", currentUid, "settings", "water");
                const docSnap = await getDoc(settingsRef);
                const sumSnap = await getDoc(getDailySummaryRef(currentUid));
                let goal = DEFAULT_GOALS.water, consumed = 0;
                if (docSnap.exists() && docSnap.data().dailyGoal) goal = docSnap.data().dailyGoal;
                if (sumSnap.exists() && sumSnap.data().waterAmount) consumed = sumSnap.data().waterAmount;
                message = JSON.stringify({ dailyWaterGoal: goal, waterConsumedToday: consumed, remaining: goal - consumed });
            } else if (funcCall.name === "update_water_goal") {
                const newGoal = toWaterGoalMl(funcCall.args.waterGoal);
                if (!newGoal) throw new Error("Su hedefi 500-10000 ml arasında olmalı (litre söylendiyse ml'ye çevir).");
                const batch = writeBatch(db);
                batch.set(doc(db, "users", currentUid, "settings", "water"), { dailyGoal: newGoal, updatedAt: serverTimestamp() }, { merge: true });
                batch.set(getDailySummaryRef(currentUid), { waterGoal: newGoal }, { merge: true });
                await batch.commit();

            } else if (funcCall.name === "add_book") {
                const args = funcCall.args;
                if (!String(args.title || '').trim()) throw new Error("Kitap adı gerekli.");
                const data = {
                    title: args.title.trim(),
                    author: args.author ? args.author.trim() : "",
                    totalPages: Math.max(0, Math.round(Number(args.totalPages)) || 0),
                    readPages: 0,
                    status: "to_read",
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                };
                const books = await readAll("books");
                const newRef = doc(userCol("books"));
                const batch = writeBatch(db);
                batch.set(newRef, data);
                batch.set(getDailySummaryRef(currentUid), bookSummary(pickActiveBook([...books, { ...data, id: newRef.id, updatedAt: new Date() }], getLastActiveBookId(currentUid))), { merge: true });
                await batch.commit();
            } else if (funcCall.name === "update_book_progress") {
                const newPage = Math.round(Number(funcCall.args.page));
                if (!(newPage > 0)) throw new Error("Geçerli bir sayfa numarası gerekli.");
                const books = await readAll("books");
                const lastId = getLastActiveBookId(currentUid);
                const book = String(funcCall.args.title || '').trim() ? findByName(books, funcCall.args.title, 'kitap', 'title') : pickActiveBook(books, lastId);
                if (!book) throw new Error("Şu an okunan bir kitap yok.");

                const total = Number(book.totalPages) || 0;
                const readPages = total > 0 ? Math.min(newPage, total) : newPage;
                const status = total > 0 && readPages >= total ? "finished" : "reading";
                const done = finishMark(book.status, status);
                const next = { ...book, readPages, status, ...done, updatedAt: new Date() };
                try { localStorage.setItem('lastActiveBookId_' + currentUid, book.id); } catch {}
                const batch = writeBatch(db);
                batch.update(doc(userCol("books"), book.id), { readPages, status, ...done, updatedAt: serverTimestamp() });
                logPages(batch, currentUid, book.readPages, readPages);
                batch.set(getDailySummaryRef(currentUid), bookSummary(pickActiveBook(books.map(b => b.id === book.id ? next : b), book.id)), { merge: true });
                await batch.commit();
                message = `'${book.title}' ${status === 'finished' ? 'bitti olarak işaretlendi' : `${readPages}. sayfaya güncellendi`}.`;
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
                const movies = await readAll("movies");
                const newRef = doc(userCol("movies"));
                const batch = writeBatch(db);
                batch.set(newRef, data);
                batch.set(getDailySummaryRef(currentUid), movieSummary(pickActiveMovie([...movies, { ...data, id: newRef.id, updatedAt: new Date() }])), { merge: true });
                await batch.commit();
            } else if (funcCall.name === "update_media_status") {
                const args = funcCall.args;
                const movies = await readAll("movies");
                const media = findByName(movies, args.title, 'film/dizi', 'title');
                const updates = {};
                if (["watchlist", "watching", "completed"].includes(args.status)) updates.status = args.status;
                if (media.type !== "movie") {
                    if (Number(args.season) > 0) {
                        const s = Math.round(Number(args.season));
                        updates.season = s;
                        if (s > (Number(media.totalSeason) || 0)) updates.totalSeason = s;
                    }
                    if (Number(args.episode) > 0) {
                        const ep = Math.round(Number(args.episode));
                        updates.episode = ep;
                        if (ep > (Number(media.totalEpisode) || 0)) updates.totalEpisode = ep;
                    }
                }
                if (Object.keys(updates).length === 0) throw new Error("Güncellenecek durum, sezon ya da bölüm belirtilmedi.");
                const next = { ...media, ...updates, updatedAt: new Date() };
                const batch = writeBatch(db);
                batch.update(doc(userCol("movies"), media.id), { ...updates, updatedAt: serverTimestamp() });
                batch.set(getDailySummaryRef(currentUid), movieSummary(pickActiveMovie(movies.map(m => m.id === media.id ? next : m))), { merge: true });
                await batch.commit();
                message = `'${media.title}' güncellendi.`;
            } else if (funcCall.name === "list_programs") {
                await aiEnsureWorkoutLoaded();
                const splits = aiGetSplits();
                if(!splits || splits.length === 0) {
                    message = "Kayıtlı hiçbir program bulunamadı.";
                } else {
                    message = JSON.stringify(splits.map(s => ({
                        id: s.id,
                        name: s.name,
                        days: (s.days || []).map(d => d.name)
                    })));
                }
            } else if (funcCall.name === "create_new_program") {
                await aiEnsureWorkoutLoaded();
                const id = await aiCreateNewProgram(funcCall.args.name, funcCall.args.template, funcCall.args.note);
                message = `Program '${aiGetSplits().find(p => p.id === id)?.name || funcCall.args.name}' oluşturuldu.`;
            } else if (funcCall.name === "get_user_workout_context") {
                await aiEnsureWorkoutLoaded();
                message = JSON.stringify(aiGetUserWorkoutContext());
            } else if (["add_day_to_program", "add_exercise_to_day", "delete_day", "remove_exercise_from_day", "update_exercise_sets"].includes(funcCall.name)) {
                await aiEnsureWorkoutLoaded();
                const args = funcCall.args;
                const split = findByName(aiGetSplits(), args.program_name, 'program');
                if (funcCall.name === "add_day_to_program") {
                    message = `'${split.name}' programına '${await aiAddDayToProgram(split.id, args.day_name)}' eklendi.`;
                } else {
                    const days = split.days || [];
                    const day = findByName(days, args.day_name, 'gün');
                    const dayIdx = days.indexOf(day);
                    if (funcCall.name === "add_exercise_to_day") {
                        const resolvedName = await libraryName(args.exercise_name);
                        await aiAddExerciseToDay(split.id, dayIdx, resolvedName, args.sets);
                        message = `'${resolvedName}' ${day.name} gününe eklendi.`;
                    } else if (funcCall.name === "delete_day") {
                        message = `'${await aiDeleteDay(split.id, dayIdx)}' günü silindi.`;
                    } else if (funcCall.name === "remove_exercise_from_day") {
                        message = `'${await aiRemoveExerciseFromDay(split.id, dayIdx, args.exercise_name)}' ${day.name} gününden silindi.`;
                    } else {
                        const newSets = args.new_sets ?? args.sets;
                        if (!(Number(newSets) > 0)) throw new Error("Yeni set sayısı gerekli.");
                        message = `'${await aiUpdateExerciseSets(split.id, dayIdx, args.exercise_name, newSets)}' ${Math.round(Number(newSets))} set oldu.`;
                    }
                }
            } else if (funcCall.name === "get_challenge_status") {
                const saved = new Map((await readAll("challenges")).map(c => [c.id, c]));
                const reqType = funcCall.args.type;
                const configs = CHALLENGE_CONFIGS[reqType] ? [CHALLENGE_CONFIGS[reqType]] : Object.values(CHALLENGE_CONFIGS);
                message = JSON.stringify(configs.map(cfg => {
                    const c = saved.get(cfg.id);
                    if (!c) return { type: cfg.id, title: cfg.title, started: false };
                    const history = c.history || [];
                    return {
                        type: cfg.id,
                        title: cfg.title,
                        started: true,
                        finished: isChallengeFinished(cfg, c),
                        initialMax: c.initialMax,
                        currentDay: c.currentDay || 1,
                        totalDays: cfg.totalDays,
                        totalReps: c.totalReps || 0,
                        completedDays: new Set(history.map(h => h.day)).size,
                        nextSets: generateDaySets(cfg.id, c.initialMax, c.currentDay),
                        lastEntry: history[history.length - 1] || null
                    };
                }));
            } else if (funcCall.name === "start_challenge") {
                const cfg = CHALLENGE_CONFIGS[funcCall.args.type];
                if (!cfg) throw new Error("Geçersiz hedef program tipi (pushup, situp veya pullup olmalı).");
                const initialMax = Math.min(200, Math.round(Number(funcCall.args.initialMax)));
                if (!(initialMax >= 1)) throw new Error("Geçerli bir başlangıç maksimum tekrar sayısı gerekli.");
                const ref = doc(userCol("challenges"), cfg.id);
                const existing = await getDoc(ref);
                if (existing.exists() && existing.data().history?.length) {
                    throw new Error(`${cfg.title} programı zaten sürüyor (Gün ${existing.data().currentDay}). Baştan başlamak ilerlemeyi siler; kullanıcı bunu istiyorsa önce reset_challenge kullan.`);
                }
                await setDoc(ref, { type: cfg.id, initialMax, currentDay: 1, totalReps: 0, history: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
                message = `${cfg.title} programı başlangıç max ${initialMax} ile 1. günden başlatıldı.`;
            } else if (funcCall.name === "log_challenge_day") {
                const cfg = CHALLENGE_CONFIGS[funcCall.args.type];
                if (!cfg) throw new Error("Geçersiz hedef program tipi.");
                const ref = doc(userCol("challenges"), cfg.id);
                const snap = await getDoc(ref);
                if (!snap.exists()) throw new Error(`${cfg.title} programı henüz başlatılmamış. Önce start_challenge ile başlat.`);
                const prev = snap.data();
                if (isChallengeFinished(cfg, prev)) throw new Error(`${cfg.title} programının ${cfg.totalDays} günü de tamamlanmış.`);
                const sets = funcCall.args.sets?.length
                    ? funcCall.args.sets.map(n => Math.max(0, Math.round(Number(n)) || 0))
                    : generateDaySets(cfg.id, prev.initialMax, prev.currentDay);
                if (sets.every(n => n === 0)) throw new Error("Hiç tekrar yapılmayan gün tamamlanmış sayılmaz.");
                const next = withCompletedDay(cfg.id, prev, sets);
                await setDoc(ref, next, { merge: true });
                const entry = next.history[next.history.length - 1];
                message = `${cfg.title} ${entry.day}. gün (${entry.totalReps} tekrar) kaydedildi.`;
            } else if (funcCall.name === "get_weekly_overview") {
                const now = new Date();
                const dayStrs = [];
                for (let i = 6; i >= 0; i--) {
                    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
                    dayStrs.push(formatLocalDateYMD(d));
                }
                const startDateStr = dayStrs[0];
                const [summarySnaps, workoutSnap, challengeSnap, financeSnap, stretchSnap, learning, goals, card] = await Promise.all([
                    Promise.all(dayStrs.map(ds => getDoc(doc(db, "users", currentUid, "summary", `daily-${ds}`)).catch(() => null))),
                    getDocs(query(collection(db, "users", currentUid, "workout_logs"), where("dateStr", ">=", startDateStr))).catch(() => null),
                    getDocs(collection(db, "users", currentUid, "challenges")).catch(() => null),
                    getDocs(query(collection(db, "users", currentUid, "finance_transactions"), where("dateStr", ">=", startDateStr), where("dateStr", "<=", dayStrs[6]))).catch(() => null),
                    getDocs(query(userCol("stretch_sessions"), where("dateStr", ">=", startDateStr))).catch(() => null),
                    learningWeek(toolContext(), startDateStr).catch(() => null),
                    goalsOf(toolContext()),
                    // Ana ekrandaki haftalık kartla aynı satırlar: uyku, kilo, okuma ve geçen haftayla fark
                    import('./weekly.js').then(async W => W.composeWeek(await W.readWeek(currentUid, now), now, formatAiMoney)).catch(err => { console.warn('Haftalık kart okunamadı:', err); return null; }),
                    aiEnsureWorkoutLoaded().catch(() => null)
                ]);

                const daily = (valueOf) => dayAverage(summarySnaps.map((s, i) => [dayStrs[i], s?.exists() ? valueOf(s.data()) : 0]), dayStrs[6]);
                const kcal = daily(d => d.caloriesConsumed || d.consumedCalories), water = daily(d => d.waterAmount);

                const splits = aiGetSplits() || [];
                const workouts = (workoutSnap?.docs || []).map(d => d.data()).filter(w => w.status === 'completed').map(w => {
                    const split = splits.find(p => p.id === w.splitId);
                    const day = split?.days?.find(x => x.id === w.dayId);
                    return { date: w.dateStr, name: [split?.name, day?.name].filter(Boolean).join(' / ') || 'Antrenman' };
                });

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

                const weekTxs = (financeSnap?.docs || []).map(d => d.data());
                const [weekIncome, weekExpense] = ['income', 'expense'].map(type => sumMoney(weekTxs.filter(t => t.type === type).map(t => t.amount)));

                message = JSON.stringify({
                    period: `${startDateStr} .. ${dayStrs[dayStrs.length - 1]}`,
                    note: "Ortalamalar kayıt girilen bitmiş günlerden; bugün sayılmaz",
                    summary: card?.rows.map(r => r.text) || [],
                    nutrition: {
                        loggedDays: kcal.days,
                        avgCalories: Math.round(kcal.mean),
                        calorieGoal: goals.kcal
                    },
                    hydration: {
                        loggedDays: water.days,
                        avgWaterMl: Math.round(water.mean),
                        waterGoalMl: goals.waterMl
                    },
                    workouts: { count: workouts.length, list: workouts.slice(0, 10) },
                    stretching: { count: stretchSnap?.size || 0, minutes: Math.round((stretchSnap?.docs || []).reduce((n, d) => n + Number(d.data().durationSeconds || 0), 0) / 60) },
                    challenges,
                    learning,
                    finance: {
                        income: Math.round(weekIncome),
                        expense: Math.round(weekExpense),
                        net: Math.round(sumMoney([weekIncome, -weekExpense]))
                    }
                });
            } else if (funcCall.name === "get_meds_plan") {
                const reqDate = validDateStr(funcCall.args.dateStr) || formatLocalDateYMD();
                const [items, logsSnap] = await Promise.all([
                    readAll("meds_items"),
                    getDocs(query(userCol("meds_logs"), where("dateStr", "==", reqDate)))
                ]);
                const doses = buildDoses(items, logsSnap.docs.map(d => ({ id: d.id, ...d.data() })), reqDate);
                const planned = doses.filter(d => d.med.frequency !== 'as_needed');
                const lowStocks = items.filter(m => m.active !== false && isLowStock(m)).map(m => `${m.name} (${m.stockCount} kaldı)`);
                const lines = doses.map(d => {
                    const state = d.status === 'taken' ? 'Alındı' : d.status === 'snoozed' ? `Ertelendi(${d.snoozedUntil})` : d.status === 'skipped' ? 'Atlandı'
                        : d.med.frequency === 'as_needed' ? 'Gerekirse alınır' : 'Bekliyor';
                    return `${d.time} ${d.med.name} [${d.med.timing || 'Fark etmez'}${hasStock(d.med) ? `, stok:${d.med.stockCount}` : ''}] -> ${state}`;
                });
                message = lines.length === 0
                    ? `${reqDate} için planlı ilaç/takviye bulunmuyor.`
                    : `${reqDate} Planı (${planned.filter(d => d.status === 'taken').length}/${planned.length} alındı): ${lines.join(' | ')}`;
                if (lowStocks.length) message += ` Az stok uyarıları: ${lowStocks.join(', ')}.`;

            } else if (funcCall.name === "list_meds_items") {
                const list = (await readAll("meds_items")).map(m => {
                    const times = m.frequency === 'as_needed' ? 'İhtiyaç halinde' : (m.times?.length ? m.times.join(',') : '09:00');
                    return `${m.name} (${m.category || 'ilac'}, ${m.timing || 'Fark etmez'}, ${times}${hasStock(m) ? `, stok:${m.stockCount}` : ''}${m.active === false ? ', pasif' : ''})`;
                });
                message = list.length ? `Kayıtlı İlaç & Takviyeler (${list.length} adet): ${list.join(' | ')}` : "Kayıtlı ilaç, takviye veya vitamin bulunmuyor.";

            } else if (funcCall.name === "add_med_item") {
                const name = (funcCall.args?.name || '').trim().slice(0, 60);
                if (!name) throw new Error("Ürün adı boş olamaz.");
                const validCats = ['ilac', 'takviye', 'vitamin'];
                const category = validCats.includes(funcCall.args?.category) ? funcCall.args.category : 'takviye';
                const timing = normalizeMedTiming(funcCall.args?.timing);
                if (!timing) throw new Error(`Geçersiz alım zamanı. Seçenekler: ${MED_TIMINGS.join(', ')}.`);
                const validFreqs = ['daily', 'weekly', 'as_needed'];
                const frequency = validFreqs.includes(funcCall.args?.frequency) ? funcCall.args.frequency : 'daily';
                const rawTimes = Array.isArray(funcCall.args.times) ? funcCall.args.times.filter(Boolean) : [];
                const times = frequency === 'as_needed' ? [] : normalizeTimes(rawTimes.length ? rawTimes : ['09:00']);
                if (!times) throw new Error("Saatler SS:DD biçiminde olmalı (örn. 09:00).");
                const weekDays = Array.isArray(funcCall.args.weekDays)
                    ? [...new Set(funcCall.args.weekDays.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))]
                    : [];
                if (frequency === 'weekly' && weekDays.length === 0) throw new Error("Haftalık ürün için en az bir gün gerekli.");
                const stockVal = funcCall.args?.stockCount;
                const stockCount = (stockVal !== undefined && stockVal !== null && stockVal !== '' && !isNaN(Number(stockVal)))
                    ? Math.max(0, Math.round(Number(stockVal)))
                    : null;
                const note = typeof funcCall.args?.note === 'string' ? funcCall.args.note.trim().slice(0, 200) : '';

                const dup = nameExists(await readAll("meds_items"), name);
                if (dup) {
                    message = `'${name}' zaten ilaç/takviye listesinde kayıtlı.`;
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
                    await refreshDashboardMedsWidget(currentUid).catch(() => {});
                    document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'meds', mutated: true } }));
                    message = `'${name}' (${timing}${times.length ? ', ' + times.join(', ') : ''}${stockCount !== null ? ', stok: ' + stockCount : ''}) eklendi.`;
                }

            } else if (funcCall.name === "delete_med_item") {
                const target = findByName(await readAll("meds_items"), funcCall.args.name, 'ilaç/takviye');
                const uid = currentUid;
                await deleteWithUndo([doc(userCol("meds_items"), target.id)], {
                    label: 'Kayıt silindi',
                    onUndo: () => {
                        refreshDashboardMedsWidget(uid).catch(() => {});
                        document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'meds', mutated: true } }));
                    }
                });
                await refreshDashboardMedsWidget(uid).catch(() => {});
                document.dispatchEvent(new CustomEvent('mizirap:planChanged', { detail: { scope: 'meds', mutated: true } }));
                message = `'${target.name}' ilaç/takviye listesinden silindi.`;

            } else if (funcCall.name === "log_med_dose") {
                const targetStatus = funcCall.args.status;
                if (!['taken', 'snoozed', 'skipped', 'pending'].includes(targetStatus)) throw new Error("Geçersiz doz durumu.");
                const reqDate = validDateStr(funcCall.args.dateStr) || formatLocalDateYMD();
                const med = findByName((await readAll("meds_items")).filter(m => m.active !== false), funcCall.args.name, 'ilaç/takviye');
                const logsSnap = await getDocs(query(userCol("meds_logs"), where("dateStr", "==", reqDate)));
                const doses = buildDoses([med], logsSnap.docs.map(d => ({ id: d.id, ...d.data() })), reqDate);
                if (doses.length === 0) throw new Error(`'${med.name}' ${reqDate} günü için planlı değil.`);

                const [reqTime] = normalizeTimes([funcCall.args.time || '']) || [];
                const dose = doses.find(d => d.time === reqTime)
                    || (targetStatus === 'pending' && doses.filter(d => d.status !== 'pending').pop())
                    || doses.find(d => d.status === 'pending' || d.status === 'snoozed')
                    || (doses.length === 1 ? doses[0] : null);
                if (!dose) throw new Error(`'${med.name}' için ${reqDate} günündeki bütün dozlar zaten işaretli. Hangi saatin değişeceğini sor: ${doses.map(d => d.time).join(', ')}`);

                const { snoozedUntil, stock } = await writeDose(currentUid, dose, targetStatus);
                await refreshDashboardMedsWidget(currentUid).catch(() => {});
                const stLabel = targetStatus === 'taken' ? 'alındı' : targetStatus === 'snoozed' ? `15 dk ertelendi (${snoozedUntil})` : targetStatus === 'pending' ? 'alınmadı' : 'atlandı';
                message = `'${med.name}' (${dose.time}, ${reqDate}) ${stLabel} olarak işaretlendi${stock !== null ? ` (kalan stok: ${stock})` : ''}.`;

            } else if (funcCall.name === "restock_med_item") {
                const addAmt = parseInt(funcCall.args.amount, 10);
                if (!(addAmt > 0)) throw new Error("Eklenecek stok miktarı pozitif olmalıdır.");
                const med = findByName(await readAll("meds_items"), funcCall.args.name, 'ilaç/takviye');
                const nextStock = (Number(med.stockCount) || 0) + addAmt;
                await updateDoc(doc(userCol("meds_items"), med.id), { stockCount: nextStock, updatedAt: serverTimestamp() });
                await refreshDashboardMedsWidget(currentUid).catch(() => {});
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
    } else {
        throw new Error("Bu işlem desteklenmiyor.");
    }
    return message;
}
