import "./screens/workout.js";
import { db } from "./firebase-config.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, formatDate } from "./utils.js";
import { ensureMuscleMap, exerciseRegion } from "./exercises.js";

let currentExerciseDetail = null;
let currentChart = null;
let visibleCount = 10;
let currentFilter = 10;
let openRequest = 0;

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const byDate = (a, b) => String(a.date).localeCompare(String(b.date));

function destroyChart() {
    currentChart?.destroy();
    currentChart = null;
}

export async function openProgressDetail(exerciseId, exerciseName, category) {
    const uid = localStorage.getItem('uid');
    if (!uid) return;

    // Önceki hareketin grafiği ve kayıtları ekranda kalmasın
    const request = ++openRequest;
    destroyChart();
    document.getElementById('ex-detail-load-more').classList.add('hidden');
    currentExerciseDetail = null;
    visibleCount = 10;
    currentFilter = 10;
    
    // Set basic info while loading
    document.getElementById('ex-detail-name').textContent = exerciseName;
    document.getElementById('ex-detail-cat').textContent = category || "Yükleniyor...";
    document.getElementById('ex-detail-equip').textContent = "-";
    document.getElementById('ex-detail-pr').textContent = "-";
    document.getElementById('ex-detail-max-vol').textContent = "-";
    document.getElementById('ex-detail-total-sessions').textContent = "-";
    document.getElementById('ex-detail-history-list').innerHTML = `<div class="flex justify-center py-8"><div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue"></div></div>`;
    
    window.showView('view-exercise-detail');
    history.pushState({view: 'view-exercise-detail'}, "", "?view=view-exercise-detail");
    window.scrollTo(0,0);

    // Default filters UI reset
    window.updateExChartFilter(10, true);

    try {
        const docRef = doc(db, 'users', uid, 'exerciseProgress', exerciseId);
        const [docSnap] = await Promise.all([getDoc(docRef), ensureMuscleMap().catch(() => {})]);
        if (request !== openRequest) return;

        if (docSnap.exists()) {
            currentExerciseDetail = docSnap.data();
            renderExerciseDetail();
        } else {
            document.getElementById('ex-detail-history-list').innerHTML = `<div class="text-center text-sm text-ink-2 py-8">Kayıt bulunamadı.</div>`;
        }
    } catch (e) {
        console.error("Detay yüklenemedi:", e);
        document.getElementById('ex-detail-history-list').innerHTML = `<div class="text-center text-sm text-red py-8">Hata oluştu.</div>`;
    }
};

function renderExerciseDetail() {
    if (!currentExerciseDetail) return;
    
    const data = currentExerciseDetail;
    
    // 1. Header
    // Eski kayıtlarda kategori ya metin ("Göğüs") ya da dizi olabilir
    const saved = Array.isArray(data.category) ? data.category[0] : data.category;
    document.getElementById('ex-detail-cat').textContent = exerciseRegion(data.exerciseName, saved || "Diğer");
    document.getElementById('ex-detail-equip').textContent = data.equipment || "Serbest Ağırlık";
    
    // 2. Stats
    const prWeight = Number(data.personalRecord?.weight);
    if (Number.isFinite(prWeight) && prWeight > 0) {
        document.getElementById('ex-detail-pr').innerHTML = `${prWeight}<span class="text-[10px]">kg</span> <span class="text-xs text-ink-2 font-normal ml-1">x${Number(data.personalRecord.reps) || 0}</span>`;
    } else {
        document.getElementById('ex-detail-pr').textContent = "-";
    }
    
    const maxVol = Number(data.maxVolume?.value);
    if (Number.isFinite(maxVol) && maxVol > 0) {
        document.getElementById('ex-detail-max-vol').innerHTML = `${maxVol}<span class="text-[10px]">kg</span>`;
    } else {
        document.getElementById('ex-detail-max-vol').textContent = "-";
    }
    
    const entries = data.entries || [];
    document.getElementById('ex-detail-total-sessions').textContent = entries.length;
    
    // 3. Chart
    renderChart();
    
    // 4. List
    renderHistoryList();
}

window.updateExChartFilter = function(filterVal, skipRender = false) {
    currentFilter = filterVal;
    // Update active button classes
    const btnIds = ['ex-chart-filter-10', 'ex-chart-filter-20', 'ex-chart-filter-all'];
    btnIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.className = "px-3 py-1 rounded-lg text-xs font-semibold text-ink-2 transition-all";
            el.style.boxShadow = "none";
        }
    });
    
    let activeId = 'ex-chart-filter-all';
    if (filterVal === 10) activeId = 'ex-chart-filter-10';
    if (filterVal === 20) activeId = 'ex-chart-filter-20';
    
    const activeEl = document.getElementById(activeId);
    if (activeEl) {
        activeEl.className = "px-3 py-1 rounded-lg text-xs font-semibold text-ink bg-page transition-all";
        activeEl.style.boxShadow = "var(--raised-sm)";
    }
    
    if (!skipRender) {
        renderChart();
    }
};

async function renderChart() {
    if (!currentExerciseDetail || !currentExerciseDetail.entries || currentExerciseDetail.entries.length === 0) return;
    if (!window.Chart && window.__loadScript) {
        try {
            await window.__loadScript('https://cdn.jsdelivr.net/npm/chart.js@4.6.3/dist/chart.umd.min.js');
        } catch (err) {
            console.warn("Chart.js could not be loaded:", err);
            return;
        }
    }
    
    // Sort chronological for chart
    const entries = [...currentExerciseDetail.entries].sort(byDate);
    
    let chartData = entries;
    if (currentFilter !== 'all') {
        chartData = entries.slice(-currentFilter);
    }
    
    const labels = chartData.map(e => formatDate(e.date, { day: 'numeric', month: 'short' }) || e.date);
    const values = chartData.map(e => e.totalVolume);
    const prPointRadius = chartData.map(e => e.isPR ? 6 : 0);
    const prPointColors = chartData.map(e => e.isPR ? css('--amber') : 'transparent');
    
    const ctx = document.getElementById('ex-detail-chart').getContext('2d');
    
    destroyChart();
    
    if (!window.Chart) {
        console.warn("Chart.js is not loaded yet.");
        return;
    }

    currentChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Toplam Hacim (kg)',
                data: values,
                borderColor: css('--blue'),
                borderWidth: 2,
                backgroundColor: `color-mix(in srgb, ${css('--blue')} 12%, transparent)`,
                fill: true,
                tension: 0.4,
                pointRadius: prPointRadius,
                pointBackgroundColor: prPointColors,
                pointBorderColor: prPointColors,
                pointHoverRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: { display: true, grid: { display: false }, ticks: { color: css('--label-2'), font: { size: 10 } } },
                y: { display: true, border: { display: false }, grid: { color: css('--sep') }, ticks: { color: css('--label-2'), font: { size: 10 }, maxTicksLimit: 5 } }
            },
            layout: {
                padding: { left: -5, right: 10, top: 10, bottom: 0 }
            }
        }
    });
}

function renderHistoryList() {
    const container = document.getElementById('ex-detail-history-list');
    const entries = currentExerciseDetail.entries || [];
    
    if (entries.length === 0) {
        container.innerHTML = `<div class="text-center text-sm text-ink-2 py-8">Kayıt bulunamadı.</div>`;
        document.getElementById('ex-detail-load-more').classList.add('hidden');
        return;
    }

    // Descending for list
    const sorted = [...entries].sort((a, b) => byDate(b, a));
    const visibleEntries = sorted.slice(0, visibleCount);
    
    let html = '';
    
    visibleEntries.forEach((entry, i) => {
        // Değişim, bir önceki antrenmanın hacmine göre
        const entryVol = Number(entry.totalVolume) || 0;
        const prevVolume = Number(sorted[i + 1]?.totalVolume) || 0;
        const change = prevVolume > 0 ? Math.round(((entryVol - prevVolume) / prevVolume) * 100) : null;
        const [chgColor, chgIcon] = change > 0 ? ['text-green', 'trending_up'] : change < 0 ? ['text-red', 'trending_down'] : ['text-ink-2', 'trending_flat'];
        const chgHtml = change === null ? '' : `<div class="${chgColor} text-xs font-bold flex items-center"><span class="material-symbols-rounded text-[14px]">${chgIcon}</span>%${Math.abs(change)}</div>`;

        const dateStr = formatDate(entry.date, { day: 'numeric', month: 'long', year: 'numeric' }) || entry.date;
        
        const splitText = entry.sessionName ? `<span class="bg-track text-ink-2 text-[10px] font-bold px-2 py-0.5 rounded-md">${escapeHtml(entry.sessionName)}</span>` : '';
        const prBadge = entry.isPR ? `<span class="text-amber material-symbols-rounded text-lg drop-shadow-md" title="Yeni PR!">workspace_premium</span>` : '';
        
        let setsHtml = '';
        if (Array.isArray(entry.sets) && entry.sets.length > 0) {
            setsHtml = `<div class="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3 pt-3 border-t border-sep">`;
            entry.sets.forEach((set, idx) => {
                const reps = Number(set?.reps) || 0;
                const weight = Number(set?.weight) || 0;
                setsHtml += `<div class="bg-page px-2 py-1.5 rounded-lg flex justify-between items-center text-xs" style="box-shadow: var(--inset);">
                    <span class="font-semibold text-ink-2">${idx+1}. Set</span>
                    <span class="font-bold text-ink">${reps} <span class="text-[10px] font-normal">x</span> ${weight}kg</span>
                </div>`;
            });
            setsHtml += `</div>`;
        }
        
        html += `
        <div class="bg-page p-4 rounded-2xl flex flex-col gap-2" style="box-shadow: var(--raised);">
            <div class="flex justify-between items-start">
                <div class="flex flex-col gap-1">
                    <span class="text-sm font-bold text-ink">${escapeHtml(dateStr)}</span>
                    <div class="flex gap-2">${splitText}</div>
                </div>
                <div class="flex items-center gap-2">
                    ${chgHtml}
                    ${prBadge}
                </div>
            </div>
            <div class="text-sm text-ink-2 mt-1">
                Toplam Hacim: <span class="font-bold text-ink">${entryVol} kg</span>
            </div>
            ${setsHtml}
        </div>
        `;
    });
    
    container.innerHTML = html;
    
    if (visibleCount < sorted.length) {
        document.getElementById('ex-detail-load-more').classList.remove('hidden');
    } else {
        document.getElementById('ex-detail-load-more').classList.add('hidden');
    }
}

window.loadMoreExHistory = function() {
    visibleCount += 10;
    renderHistoryList();
};

window.openProgressDetail = openProgressDetail;
