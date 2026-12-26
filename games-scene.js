// Hikâyenin manzarası: ilerledikçe sis dağılır. Her sudoku köyde bir pencere yakar, her mayın tarlası koydan bir mayın eksiltir.
import { STAGES } from "./games-story.js";

const WINDOWS = [[37, 108], [46, 108], [66, 99], [75, 99], [66, 109], [94, 105], [103, 105], [52, 86], [22, 114], [86, 88], [118, 112], [127, 112], [109, 95]];
const HOUSES = [[31, 101, 21, 17], [60, 91, 21, 27], [89, 98, 20, 20], [47, 79, 15, 14], [16, 107, 13, 11], [81, 81, 14, 12], [113, 105, 20, 13], [104, 88, 13, 12]];
const MINES = [[150, 150], [196, 143], [120, 160], [226, 158], [172, 170], [92, 148], [208, 176], [136, 178], [64, 160], [248, 178], [100, 176], [180, 156]];
const STARS = [[24, 22], [58, 40], [92, 16], [128, 34], [168, 14], [198, 40], [150, 56], [304, 18], [328, 46], [12, 58]];
const MAX = { sudoku: STAGES.filter(s => s.game === 'sudoku').length, mines: STAGES.filter(s => s.game === 'mines').length };

// Aynı anda iki manzara sayfada olabilir (ekran ve bitiş penceresi); renk geçişlerinin kimlikleri karışmasın
let drawn = 0;

// done: biten aşama kimlikleri (Set)
export function sceneSvg(done) {
    const uid = `-gm${++drawn}`;
    const solved = STAGES.filter(s => done.has(s.id));
    const lit = solved.filter(s => s.game === 'sudoku').length;
    const cleared = solved.filter(s => s.game === 'mines').length;
    const lamp = done.has('b5-3') ? ' is-steady' : done.has('b1-5') ? ' is-blinking' : '';
    const fog = 1 - solved.length / STAGES.length;
    const label = `Fener ${lamp ? 'yanıyor' : 'sönük'}, köyde ${lit} pencere aydınlık, koyda ${MAX.mines - cleared} mayın var`;
    return `<svg viewBox="0 0 340 190" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label}">
        <defs>
            <linearGradient id="sky${uid}" x2="0" y2="1"><stop class="gm-sky-a"/><stop offset="1" class="gm-sky-b"/></linearGradient>
            <linearGradient id="sea${uid}" x2="0" y2="1"><stop class="gm-sea-a"/><stop offset="1" class="gm-sea-b"/></linearGradient>
            <linearGradient id="beam${uid}"><stop class="gm-glow" stop-opacity="0"/><stop offset="1" class="gm-glow" stop-opacity=".6"/></linearGradient>
            <radialGradient id="halo${uid}"><stop class="gm-glow" stop-opacity=".8"/><stop offset="1" class="gm-glow" stop-opacity="0"/></radialGradient>
            <radialGradient id="fog${uid}"><stop class="gm-mist" stop-opacity=".85"/><stop offset="1" class="gm-mist" stop-opacity="0"/></radialGradient>
        </defs>
        <rect width="340" height="190" fill="url(#sky${uid})"/>
        <g class="gm-star">${STARS.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 0.9 : 1.4}"/>`).join('')}</g>
        <circle class="gm-moon" cx="222" cy="34" r="11"/>
        <path class="gm-hill is-far" d="M0 92Q40 58 88 76T176 104L200 126H0Z"/>
        <path class="gm-hill" d="M0 110Q60 92 120 108T186 128H0Z"/>
        <g class="gm-house">${HOUSES.map(([x, y, w, h]) => `<path d="M${x} ${y}h${w}v${h}h${-w}zM${x - 2} ${y}l${w / 2 + 2} -8l${w / 2 + 2} 8z"/>`).join('')}</g>
        ${WINDOWS.slice(0, MAX.sudoku).map(([x, y], i) => `<rect class="gm-window${i < lit ? ' is-lit' : ''}" x="${x}" y="${y}" width="4" height="5" rx=".6"/>`).join('')}
        <rect y="124" width="340" height="66" fill="url(#sea${uid})"/>
        <g class="gm-wave"><path d="M20 138h26M112 134h18M190 132h22M44 172h30M150 184h24M222 146h14M14 154h16"/></g>
        ${lamp ? `<g class="gm-light${lamp}"><path d="M284 56L60 20V104L284 60Z" fill="url(#beam${uid})"/><circle cx="288" cy="58" r="30" fill="url(#halo${uid})"/></g>` : ''}
        <path class="gm-rock" d="M236 136Q250 116 272 114L306 112Q330 118 340 126V150Q290 158 236 136Z"/>
        <path class="gm-tower" d="M281 68h14l5 46h-24z"/><path class="gm-stripe" d="M279.8 80h16.4l1.2 11h-18.8zM277.5 102h21l1.2 11h-23.4z"/>
        <path class="gm-cap" d="M279 66h18v3h-18zM281 51l7-7 7 7z"/><rect class="gm-lamp${lamp ? ' is-lit' : ''}" x="283" y="52" width="10" height="14"/>
        ${done.has('b1-2') ? '<g class="gm-boat"><path d="M238 142h26l-5 7h-17z"/><path d="M247 134h9v8h-9z"/></g>' : ''}
        ${done.has('b5-5') ? '<g class="gm-boat is-ferry"><path d="M96 141h76l-7 11h-62z"/><path d="M108 132h48v9h-48zM120 125h26v7h-26zM128 114h7v11h-7z"/><path class="gm-window is-lit" d="M112 135h4v3h-4zM121 135h4v3h-4zM130 135h4v3h-4zM139 135h4v3h-4zM148 135h4v3h-4z"/></g>' : ''}
        ${MINES.slice(cleared, MAX.mines).map(([x, y]) => `<g class="gm-mine"><path d="M${x - 6} ${y}h12M${x} ${y - 6}v6M${x - 4} ${y - 4.5}l8 8M${x + 4} ${y - 4.5}l-8 8"/><circle cx="${x}" cy="${y}" r="4"/></g>`).join('')}
        <g opacity="${fog.toFixed(2)}"><ellipse cx="70" cy="112" rx="130" ry="34" fill="url(#fog${uid})"/><ellipse cx="190" cy="138" rx="150" ry="30" fill="url(#fog${uid})"/><ellipse cx="296" cy="96" rx="96" ry="38" fill="url(#fog${uid})"/><ellipse cx="60" cy="170" rx="140" ry="26" fill="url(#fog${uid})"/></g>
    </svg>`;
}
