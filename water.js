import { db } from "./firebase-config.js";
import { collection, doc, onSnapshot, query, orderBy, limit, serverTimestamp, writeBatch, increment } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { registerFirestoreListener, unregisterFirestoreListener } from "./listenerManager.js";
import { setSharedState } from "./sharedState.js";
import { getDailySummaryRef } from "./dashboard.js";
import { escapeHtml } from "./utils.js";

let dailyGoal = 2000;
let waterLogs = [];
let currentUid = null;

export function initWater(uid) {
    currentUid = uid;
    startWaterListeners(uid);
    setupWaterUI(uid);
}

function startWaterListeners(uid) {
    if (!uid) return;

    // Settings listener for daily goal
    const settingsRef = doc(db, "users", uid, "settings", "water");
    registerFirestoreListener('water_settings', onSnapshot(settingsRef, (docSnap) => {
        if (docSnap.exists() && docSnap.data().dailyGoal) {
            dailyGoal = docSnap.data().dailyGoal;
        } else {
            dailyGoal = 2000; // default
        }
        document.getElementById("water-goal-text").textContent = dailyGoal;
        updateWaterUI();
    }));

    // Logs listener (last 7 days)
    const logsRef = query(collection(db, "users", uid, "waterLogs"), orderBy("createdAt", "desc"), limit(100));
    registerFirestoreListener('water_logs', onSnapshot(logsRef, (snap) => {
        // 'estimate': çevrimdışıyken sunucu saati bekleyen kayıtlar da bugüne sayılır
        waterLogs = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
        setSharedState('water', waterLogs);
        updateWaterUI();
    }));
}

function stopWaterListeners() {
    unregisterFirestoreListener('water_settings');
    unregisterFirestoreListener('water_logs');
}

document.addEventListener('viewChanged', (e) => {
    if (e.detail.viewId === 'view-water') {
        startWaterListeners(currentUid);
    } else {
        stopWaterListeners();
    }
});

// Close any open swipe card when touching outside its row (single delegated listener)
document.addEventListener('touchstart', (e) => {
    const logList = document.getElementById("water-history-list");
    if (!logList) return;
    logList.querySelectorAll('[data-water-swipe-item]').forEach(wrapper => {
        const card = wrapper.querySelector('[data-water-swipe-card]');
        if (card && !wrapper.contains(e.target) && card.style.transform === 'translateX(-72px)') {
            card.style.transform = `translateX(0px)`;
        }
    });
}, { passive: true });


function setupWaterUI(uid) {
    // New bindings for Silk Neon Water UI
    const btn250 = document.getElementById("btn-water-250");
    const btn500 = document.getElementById("btn-water-500");
    const btnCustom = document.getElementById("btn-water-custom");
    const btnEditGoal = document.getElementById("btn-edit-water-goal");

    let waterDebounceTimer = null;
    let pendingWaterAmount = 0;
    let pendingWaterType = "Water";
    let pendingWaterIcon = "local_drink";

    const addWaterLog = (amount, type, icon) => {
        // Optimistic UI Update
        waterLogs.unshift({ id: 'temp-' + Date.now(), amount, type, icon, createdAt: { toDate: () => new Date() } });
        updateWaterUI();

        pendingWaterAmount += amount;
        if (pendingWaterAmount >= 500) {
            pendingWaterType = "Water Bottle";
            pendingWaterIcon = "water_bottle";
        } else {
            pendingWaterType = type;
            pendingWaterIcon = icon;
        }

        if (waterDebounceTimer) clearTimeout(waterDebounceTimer);

        waterDebounceTimer = setTimeout(async () => {
            const amountToSave = pendingWaterAmount;
            const typeToSave = pendingWaterType;
            const iconToSave = pendingWaterIcon;
            
            pendingWaterAmount = 0;
            
            try {
                const batch = writeBatch(db);
                const logRef = doc(collection(db, "users", uid, "waterLogs"));
                batch.set(logRef, {
                    amount: amountToSave, 
                    type: typeToSave, 
                    icon: iconToSave, 
                    createdAt: serverTimestamp()
                });

                const today = new Date();
                today.setHours(0,0,0,0);
                const todaysLogs = waterLogs.filter(log => {
                    if (log.id && log.id.startsWith('temp-')) return false;
                    if(!log.createdAt || !log.createdAt.toDate) return false;
                    return log.createdAt.toDate() >= today;
                });
                const currentAmount = todaysLogs.reduce((sum, log) => sum + Number(log.amount), 0);

                batch.set(getDailySummaryRef(uid), {
                    waterAmount: currentAmount + amountToSave
                }, { merge: true });

                await batch.commit();
            } catch(err) {
                console.error("Firestore error:", err);
                waterLogs = waterLogs.filter(log => !(log.id && log.id.startsWith('temp-')));
                updateWaterUI();
                alert("Su eklenirken bir hata oluştu.");
            }
        }, 800);
    };

    if(btn250) btn250.onclick = () => addWaterLog(250, "Glass of Water", "local_drink");
    if(btn500) btn500.onclick = () => addWaterLog(500, "Water Bottle", "water_bottle");
    if(btnCustom) btnCustom.onclick = openCustomModal;
    if(btnEditGoal) btnEditGoal.onclick = openModal;


    // Event Listeners for Custom Add Modal
    const customModal = document.getElementById("water-custom-modal");
    const customModalContent = document.getElementById("water-custom-modal-content");
    const customBackdrop = document.getElementById("water-custom-backdrop");
    const customMinusBtn = document.getElementById("water-custom-minus");
    const customPlusBtn = document.getElementById("water-custom-plus");
    const customSaveBtn = document.getElementById("water-custom-save");
    const customAmountDisplay = document.getElementById("water-custom-amount-display");
    const customCloseHandle = document.getElementById("water-custom-close-handle");

    let tempCustomAmount = 250;

    function updateCustomModalUI() {
        if(customAmountDisplay) {
            if (customAmountDisplay.tagName === 'INPUT') {
                customAmountDisplay.value = tempCustomAmount;
            } else {
                customAmountDisplay.textContent = tempCustomAmount;
            }
            customAmountDisplay.style.transform = 'scale(1.1)';
            customAmountDisplay.style.transition = 'transform 0.15s ease-out';
            setTimeout(() => customAmountDisplay.style.transform = 'scale(1)', 150);
        }
    }

    function openCustomModal() {
        if(!customModal) return;
        const appContainer = document.getElementById('app-container');
        if(appContainer) appContainer.style.overflow = 'hidden';
        tempCustomAmount = 250;
        updateCustomModalUI();
        customModal.classList.remove("hidden");
        // Trigger reflow
        void customModal.offsetWidth;
        if(customModalContent) {
            customModalContent.classList.remove("translate-y-full");
            customModalContent.classList.add("translate-y-0");
        }
        if(customBackdrop) {
            customBackdrop.classList.remove("opacity-0");
            customBackdrop.classList.add("opacity-100");
        }
    }

    function closeCustomModal() {
        if(!customModal) return;
        const appContainer = document.getElementById('app-container');
        if(appContainer) appContainer.style.overflow = '';
        if(customModalContent) {
            customModalContent.classList.remove("translate-y-0");
            customModalContent.classList.add("translate-y-full");
        }
        if(customBackdrop) {
            customBackdrop.classList.remove("opacity-100");
            customBackdrop.classList.add("opacity-0");
        }
        setTimeout(() => {
            customModal.classList.add("hidden");
        }, 300);
    }

    if(customMinusBtn) {
        customMinusBtn.onclick = () => {
            if(tempCustomAmount > 50) {
                tempCustomAmount -= 50;
                updateCustomModalUI();
            }
        };
    }

    if(customPlusBtn) {
        customPlusBtn.onclick = () => {
            if(tempCustomAmount < 5000) {
                tempCustomAmount += 50;
                updateCustomModalUI();
            }
        };
    }

    if(customCloseHandle) customCloseHandle.onclick = closeCustomModal;
    if(customBackdrop) customBackdrop.onclick = closeCustomModal;

    if(customAmountDisplay && customAmountDisplay.tagName === 'INPUT') {
        customAmountDisplay.addEventListener('input', (e) => {
            let val = parseInt(e.target.value);
            if (isNaN(val)) val = 0;
            if (val > 5000) {
                val = 5000;
                e.target.value = val;
            }
            tempCustomAmount = val;
        });
        customAmountDisplay.addEventListener('blur', (e) => {
            if (!e.target.value || parseInt(e.target.value) <= 0) {
                tempCustomAmount = 250;
                updateCustomModalUI();
            }
        });
    }

    if(customSaveBtn) {
        customSaveBtn.onclick = () => {
            if(tempCustomAmount > 0) {
                try {
                    const batch = writeBatch(db);
                    const logRef = doc(collection(db, "users", uid, "waterLogs"));
                    batch.set(logRef, {
                        amount: tempCustomAmount, type: "Custom", icon: "add", createdAt: serverTimestamp()
                    });

                    const today = new Date();
                    today.setHours(0,0,0,0);
                    const todaysLogs = waterLogs.filter(log => {
                        if(!log.createdAt || !log.createdAt.toDate) return false;
                        return log.createdAt.toDate() >= today;
                    });
                    const currentAmount = todaysLogs.reduce((sum, log) => sum + Number(log.amount), 0);

                    batch.set(getDailySummaryRef(uid), {
                        waterAmount: currentAmount + tempCustomAmount
                    }, { merge: true });

                    // Beklenmez: çevrimdışıyken kayıt sıraya girer, pencere hemen kapanır
                    batch.commit().catch(err => {
                        console.error("Su kaydı hatası:", err);
                        alert("Su eklenirken bir hata oluştu.");
                    });
                } catch (err) {
                    console.error("Su kaydı hatası:", err);
                    alert("Su eklenirken bir hata oluştu.");
                }
            }
            closeCustomModal();
        };
    }

    // Event Listener for Daily Goal Modal
    const modal = document.getElementById("water-goal-modal");
    const modalContent = document.getElementById("water-goal-modal-content");
    const backdrop = document.getElementById("water-goal-backdrop");
    const minusBtn = document.getElementById("water-goal-minus");
    const plusBtn = document.getElementById("water-goal-plus");
    const cancelBtn = document.getElementById("water-goal-cancel");
    const saveBtn = document.getElementById("water-goal-save");
    const amountDisplay = document.getElementById("water-goal-amount-display");
    const closeHandle = document.getElementById("water-goal-close-handle");

    let tempGoal = dailyGoal;

    function updateModalUI() {
        if(amountDisplay) {
            amountDisplay.textContent = tempGoal;
            amountDisplay.style.transform = 'scale(1.1)';
            amountDisplay.style.transition = 'transform 0.15s ease-out';
            setTimeout(() => amountDisplay.style.transform = 'scale(1)', 150);
        }
    }

    function openModal() {
        if(!modal) return;
        const appContainer = document.getElementById('app-container');
        if(appContainer) appContainer.style.overflow = 'hidden';
        tempGoal = dailyGoal;
        updateModalUI();
        modal.classList.remove("hidden");
        // Trigger reflow
        void modal.offsetWidth;
        if(modalContent) {
            modalContent.classList.remove("translate-y-full");
            modalContent.classList.add("translate-y-0");
        }
        if(backdrop) {
            backdrop.classList.remove("opacity-0");
            backdrop.classList.add("opacity-100");
        }
    }

    function closeModal() {
        if(!modal) return;
        const appContainer = document.getElementById('app-container');
        if(appContainer) appContainer.style.overflow = '';
        modalContent.classList.remove("translate-y-0");
        modalContent.classList.add("translate-y-full");
        if(backdrop) {
            backdrop.classList.remove("opacity-100");
            backdrop.classList.add("opacity-0");
        }
        setTimeout(() => {
            modal.classList.add("hidden");
        }, 300);
    }

    if(minusBtn) {
        minusBtn.onclick = () => {
            if(tempGoal > 500) {
                tempGoal -= 250;
                updateModalUI();
            }
        };
    }

    if(plusBtn) {
        plusBtn.onclick = () => {
            if(tempGoal < 5000) {
                tempGoal += 250;
                updateModalUI();
            }
        };
    }

    if(cancelBtn) cancelBtn.onclick = closeModal;
    if(closeHandle) closeHandle.onclick = closeModal;
    if(backdrop) backdrop.onclick = closeModal;

    if(saveBtn) {
        saveBtn.onclick = () => {
            if(tempGoal > 0) {
                try {
                    const batch = writeBatch(db);
                    const settingsRef = doc(db, "users", uid, "settings", "water");
                    batch.set(settingsRef, { dailyGoal: tempGoal }, { merge: true });
                    batch.set(getDailySummaryRef(uid), { waterGoal: tempGoal }, { merge: true });
                    batch.commit().catch(err => {
                        console.error("Su hedefi kaydetme hatası:", err);
                        alert("Su hedefi kaydedilemedi.");
                    });
                } catch (err) {
                    console.error("Su hedefi kaydetme hatası:", err);
                    alert("Su hedefi kaydedilemedi.");
                }
            }
            closeModal();
        };
    }
}

export function clearWater() {
    stopWaterListeners();
    waterLogs = [];
}

function updateWaterUI() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 1. Hesaplama (Bugün)
    const todaysLogs = waterLogs.filter(log => {
        if(!log.createdAt || !log.createdAt.toDate) return false;
        return log.createdAt.toDate() >= today;
    });

    const currentAmount = todaysLogs.reduce((sum, log) => sum + log.amount, 0);
    const circle = document.getElementById("water-prog-circle");
    const currentText = document.getElementById("water-current-amount");
    const goalText = document.getElementById("water-goal-text");

    if(currentText) currentText.textContent = currentAmount;
    if(goalText) goalText.textContent = `/ ${dailyGoal} ml`;

    if(circle) {
        const radius = circle.r.baseVal.value; // 50
        const circumference = radius * 2 * Math.PI; // 314.159
        circle.style.strokeDasharray = `${circumference} ${circumference}`;

        let percent = currentAmount / dailyGoal;
        if (percent > 1) percent = 1;
        const offset = circumference - percent * circumference;
        circle.style.strokeDashoffset = offset;
    }


    // 2. Today's Log Render
    const logList = document.getElementById("water-history-list");
    if(logList) {
        logList.innerHTML = "";
        if(todaysLogs.length === 0) {
            logList.innerHTML = `<div class="p-4 text-center text-[#64748B] text-sm">Bugün henüz su içilmedi.</div>`;
        } else {
            todaysLogs.forEach(log => {
                const timeStr = log.createdAt?.toDate ? log.createdAt.toDate().toLocaleTimeString("tr-TR", {hour: '2-digit', minute:'2-digit'}) : "";

                const wrapper = document.createElement("div");
                wrapper.className = "relative w-full shrink-0";
                wrapper.dataset.waterSwipeItem = "1";

                const delBtn = document.createElement("button");
                delBtn.className = "absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 bg-red-500 rounded-2xl text-white flex items-center justify-center z-0 active:bg-red-600 transition-colors";
                delBtn.innerHTML = `<span class="material-symbols-rounded text-xl">delete</span>`;
                delBtn.onclick = async () => {
                    try {
                        const batch = writeBatch(db);
                        batch.delete(doc(db, "users", currentUid, "waterLogs", log.id));

                        batch.set(getDailySummaryRef(currentUid), {
                            waterAmount: increment(-Number(log.amount))
                        }, { merge: true });

                        await batch.commit();
                    } catch(err) {
                        console.error("Silme Hatası:", err);
                        // local update for test
                        waterLogs = waterLogs.filter(l => l.id !== log.id);
                        updateWaterUI();
                    }
                };

                const card = document.createElement("div");
                card.className = "relative z-10 flex items-center justify-between p-4 rounded-2xl bg-[#F7F9FF] w-full touch-pan-y";
                card.dataset.waterSwipeCard = "1";
                card.style.boxShadow = "4px 4px 8px #D1D9E6, -4px -4px 8px #FFFFFF";

                let iconClass = "text-[#3B82F6]";
                if(log.icon === "water_bottle") iconClass = "text-[#A855F7]";

                card.innerHTML = `
                    <div class="flex items-center gap-4 pointer-events-none">
                        <div class="w-10 h-10 rounded-full bg-[#F7F9FF] flex items-center justify-center" style="box-shadow: inset 2px 2px 5px #D1D9E6, inset -2px -2px 5px #FFFFFF;">
                            <span class="material-symbols-rounded ${iconClass}">${escapeHtml(log.icon || 'local_drink')}</span>
                        </div>
                        <div>
                            <p class="text-sm font-bold text-[#1E293B]">${escapeHtml(log.type)}</p>
                            <p class="text-xs text-[#64748B]">${timeStr}</p>
                        </div>
                    </div>
                    <span class="font-bold ${iconClass} pointer-events-none">+${log.amount}ml</span>
                `;

                // Swipe logic
                let startX = 0;
                let currentX = 0;
                let isSwiping = false;

                card.addEventListener('touchstart', (e) => {
                    startX = e.touches[0].clientX;
            currentX = startX;
                    isSwiping = true;
                    card.style.transition = 'none';
                }, {passive: true});

                card.addEventListener('touchmove', (e) => {
                    if(!isSwiping) return;
                    const deltaX = e.touches[0].clientX - startX;
                    if (deltaX < 0 && deltaX > -100) {
                        currentX = deltaX;
                        card.style.transform = `translateX(${currentX}px)`;
                    } else if (deltaX >= 0) {
                        currentX = 0;
                        card.style.transform = `translateX(0px)`;
                    }
                }, {passive: true});

                card.addEventListener('touchend', (e) => {
                    isSwiping = false;
                    card.style.transition = 'transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)';
                    if (currentX < -30) {
                        card.style.transform = `translateX(-72px)`; // Snap open
                    } else {
                        card.style.transform = `translateX(0px)`; // Snap close
                    }
                    currentX = 0;
                });

                wrapper.appendChild(delBtn);
                wrapper.appendChild(card);
                logList.appendChild(wrapper);
            });
        }
    }

    // 3. Weekly Chart Calculation
    const chartContainer = document.getElementById("water-chart-wrapper");
    const avgText = document.getElementById("water-avg-text");

    if(chartContainer && avgText) {
        chartContainer.innerHTML = "";

        let total7Days = 0;
        const days = [];
        const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]; // Changed to english based on user's HTML

        const currentDayOfWeek = today.getDay();
        const diffToMonday = currentDayOfWeek === 0 ? 6 : currentDayOfWeek - 1;

        const monday = new Date(today);
        monday.setDate(monday.getDate() - diffToMonday);

        for (let i = 0; i < 7; i++) {
            const d = new Date(monday);
            d.setDate(d.getDate() + i);
            days.push({
                date: d,
                name: dayNames[d.getDay()],
                amount: 0,
                isToday: d.getTime() === today.getTime()
            });
        }

        const endOfWeek = new Date(monday);
        endOfWeek.setDate(endOfWeek.getDate() + 6);
        endOfWeek.setHours(23,59,59,999);

        waterLogs.forEach(log => {
            if(!log.createdAt || !log.createdAt.toDate) return;
            const logDate = log.createdAt.toDate();
            if(logDate >= monday && logDate <= endOfWeek) {
                const matchingDay = days.find(day =>
                    logDate.getDate() === day.date.getDate() &&
                    logDate.getMonth() === day.date.getMonth()
                );
                if(matchingDay) {
                    matchingDay.amount += log.amount;
                    total7Days += log.amount;
                }
            }
        });

        avgText.textContent = `Avg: ${Math.round(total7Days / 7)}ml`;

        days.forEach(day => {
            let percent = day.amount / dailyGoal * 100;
            if(percent > 100) percent = 100;
            if(percent < 5 && day.amount > 0) percent = 5;

            const div = document.createElement("div");
            div.className = "flex flex-col items-center gap-2 w-1/7";

            let color = "#3B82F6"; // default blue
            let textClass = "text-[#64748B]";
            if(day.isToday) {
                textClass = "font-bold text-[#1E293B]";
                color = "#22C55E"; // green for today
            } else if (day.amount >= dailyGoal) {
                color = "#A855F7"; // purple for met goal
            }

            div.innerHTML = `
                <div class="w-4 h-32 bg-[#E0E5EC] rounded-full relative overflow-hidden">
                    <div class="absolute bottom-0 w-full rounded-full transition-all duration-500" style="background-color: ${color}; height: ${percent}%;"></div>
                </div>
                <span class="text-[10px] ${textClass}">${day.name}</span>
            `;

            chartContainer.appendChild(div);
        });
    }

}
