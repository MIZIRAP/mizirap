// Oyunların görsel ekleri: kutulardaki üç boyutlu çizimler, patlama ve konfeti parçacıkları. Görünüm kuralları games.css dosyasındadır.

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const CONFETTI = ['#FFC21A', '#FF5F7E', '#3ED598', '#4DA3FF', '#B57BFF', '#FF934F'];

function layer(ms) {
    const el = document.createElement('div');
    el.className = 'fx-layer';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ms);
    return el;
}
const between = (a, b) => a + Math.random() * (b - a);

/** Bir öğenin ortasından saçılan parçacıklar */
export function burst(target, colors, count = 14, reach = 70) {
    if (calm.matches || !target?.getBoundingClientRect || !target.animate) return;
    const r = target.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const root = layer(900);
    for (let k = 0; k < count; k++) {
        const el = document.createElement('i'), size = between(5, 11), turn = Math.PI * 2 * k / count + between(-0.3, 0.3), far = between(0.45, 1) * reach;
        el.style.cssText = `width:${size}px;height:${size}px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,${colors[k % colors.length]} 45%)`;
        root.appendChild(el);
        el.animate([
            { transform: `translate(${x}px,${y}px) scale(1)`, opacity: 1 },
            { transform: `translate(${x + Math.cos(turn) * far}px,${y + Math.sin(turn) * far + 26}px) scale(0.2)`, opacity: 0 }
        ], { duration: between(480, 820), easing: 'cubic-bezier(0.15, 0.8, 0.4, 1)', fill: 'both' });
    }
}

/** Oyun kazanılınca yukarıdan yağan konfeti */
export function confetti(count = 70) {
    if (calm.matches || !document.body.animate) return;
    const root = layer(3600), w = innerWidth, h = innerHeight;
    for (let k = 0; k < count; k++) {
        const el = document.createElement('i'), x = between(0, w), size = between(7, 13);
        el.style.cssText = `width:${size}px;height:${size * between(0.4, 1)}px;border-radius:${k % 3 ? 2 : 50}${k % 3 ? 'px' : '%'};background:${CONFETTI[k % CONFETTI.length]}`;
        root.appendChild(el);
        el.animate([
            { transform: `translate3d(${x}px,-30px,0) rotate3d(1,1,0,0deg)`, opacity: 1 },
            { opacity: 1, offset: 0.8 },
            { transform: `translate3d(${x + between(-90, 90)}px,${h + 30}px,0) rotate3d(${between(0, 1)},1,${between(0, 1)},${between(540, 1400)}deg)`, opacity: 0.6 }
        ], { duration: between(1700, 3100), delay: between(0, 450), easing: 'cubic-bezier(0.3, 0.5, 0.6, 1)', fill: 'both' });
    }
}

// ---------- Kutu çizimleri ----------
const ball = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${r}" fill="#000" opacity=".16"/><circle cx="${x - r * 0.12}" cy="${y - r * 0.14}" r="${r * 0.84}" fill="${c}"/><ellipse cx="${x - r * 0.32}" cy="${y - r * 0.4}" rx="${r * 0.3}" ry="${r * 0.2}" fill="#fff" opacity=".85"/>`;
const block = (x, y, s, c, edge, text = '', ink = '#fff') => `<rect x="${x}" y="${y + s * 0.13}" width="${s}" height="${s}" rx="${s * 0.2}" fill="${edge}"/><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * 0.2}" fill="${c}"/><rect x="${x + s * 0.09}" y="${y + s * 0.07}" width="${s * 0.82}" height="${s * 0.34}" rx="${s * 0.15}" fill="#fff" opacity=".3"/>${text !== '' ? `<text x="${x + s / 2}" y="${y + s * 0.53}" font-size="${s * (String(text).length > 2 ? 0.38 : 0.58)}" fill="${ink}">${text}</text>` : ''}`;
const tube = (x, colors) => `<rect x="${x}" y="10" width="24" height="72" rx="12" fill="#fff" opacity=".28"/>${colors.map((c, i) => ball(x + 12, 70 - i * 19, 9.5, c)).join('')}<rect x="${x + 3}" y="16" width="3.5" height="50" rx="2" fill="#fff" opacity=".7"/><ellipse cx="${x + 12}" cy="11" rx="14.5" ry="4" fill="none" stroke="#fff" stroke-width="2.4" opacity=".9"/>`;
const card = (x, y, turn, mark, red) => `<g transform="rotate(${turn} ${x + 19} ${y + 60})"><rect x="${x}" y="${y + 3}" width="38" height="54" rx="6" fill="#B9B4A6"/><rect x="${x}" y="${y}" width="38" height="54" rx="6" fill="#FFFDF7"/><text x="${x + 19}" y="${y + 29}" font-size="27" fill="${red ? '#C8172E' : '#1E222B'}">${mark}\uFE0E</text></g>`;
const art = (inner) => `<svg viewBox="0 0 128 88" aria-hidden="true">${inner}</svg>`;

/** Oyun kutusunun renkleri (üst, alt, kenar) ve çizimi */
const hero = (id, x, y, size) => `<image href="${new URL(`./assets/squad/${id}.webp?v=1`, import.meta.url)}" x="${x}" y="${y}" width="${size}" height="${size}"/>`;
export const TILES = {
    squad: ['#58C2F0', '#1F6FB8', '#124A80', art(`<path d="M46 0h36l38 88H8z" fill="#E9E2CF"/><path d="M64 4v14M64 30v16M64 60v22" stroke="#C9BFA4" stroke-width="4" stroke-linecap="round"/><rect x="33" y="8" width="29" height="26" rx="3" fill="#2D8CFF" opacity=".88"/><rect x="66" y="8" width="29" height="26" rx="3" fill="#E8434D" opacity=".88"/><text x="47.500" y="22" font-size="17" fill="#fff">×2</text><text x="80.500" y="22" font-size="17" fill="#fff">−9</text>${hero('blade', 14, 34, 54)}${hero('fire', 62, 34, 54)}${hero('bow', 36, 36, 58)}`)],
    castle: ['#8FCB5A', '#3F8A3C', '#26591F', art(`<path d="M0 88c30-30 62-4 128-34v34z" fill="#E0C08F"/><path d="M34 82V40h42v42z" fill="#B4BBC3"/><path d="M34 40v-8h8v5h9v-5h8v5h9v-5h8v8z" fill="#8B939C"/><path d="M47 82V66a8 8 0 0 1 16 0v16z" fill="#5A3A20"/><path d="M20 82V34h18v48zM72 82V34h18v48z" fill="#C6CCD3"/><path d="M16 35L29 12l13 23zM68 35l13-23 13 23z" fill="#D9533B"/><path d="M29 12l13 23H29zM81 12l13 23H81z" fill="#A93A28"/><path d="M26 44h6v10h-6zM78 44h6v10h-6z" fill="#33404E"/><path d="M55 32V14" stroke="#8A5A34" stroke-width="2.4"/><path d="M55 14h17l-4 5 4 5H55z" fill="#F2B632"/>${hero('bow', 76, 38, 50)}<circle cx="14" cy="74" r="6.500" fill="#A86A00"/><circle cx="14" cy="72" r="6.500" fill="#FFC93D"/><circle cx="14" cy="72" r="3.600" fill="none" stroke="#FFE896" stroke-width="1.600"/>`)],
    batak: ['#2FA36D', '#0E5437', '#083A25', art(card(18, 17, -16, '♠') + card(45, 11, 0, '♥', true) + card(72, 17, 16, '♣'))],
    chess: ['#2E8B7D', '#104942', '#082E29', art('<rect x="16" y="13" width="96" height="68" rx="10" fill="#5A371C"/><rect x="16" y="10" width="96" height="66" rx="10" fill="#7D4F2A"/><rect x="22" y="16" width="84" height="54" rx="5" fill="#F2E2C2"/>' + [0, 1, 2, 3, 4, 5].map(i => `<rect x="${22 + (i % 4) * 21}" y="${16 + Math.floor(i / 4) * 18}" width="21" height="18" fill="${((i % 4) + Math.floor(i / 4)) % 2 ? '#B58052' : '#F2E2C2'}"/>`).join('') + [6, 7, 8, 9, 10, 11].map(i => `<rect x="${22 + (i % 4) * 21}" y="${16 + Math.floor(i / 4) * 18}" width="21" height="18" fill="${((i % 4) + Math.floor(i / 4)) % 2 ? '#B58052' : '#F2E2C2'}"/>`).join('') + '<g transform="translate(26 11) scale(1.22)"><path d="M22.5 6.5v6.5M19.5 9.5h6" stroke="#241E1B" stroke-width="2.4" stroke-linecap="round"/><path d="M22.5 13.5c-3.5 0-6.2 2.4-6.2 5.6 0 1.7.7 3.2 1.8 4.4-3.7-1.5-7.6.6-7.6 4.7 0 2.6 1.6 4.9 4 5.9v4.4h16v-4.4c2.4-1 4-3.3 4-5.9 0-4.1-3.9-6.2-7.6-4.7 1.1-1.2 1.8-2.7 1.8-4.4 0-3.2-2.7-5.6-6.2-5.6z" fill="#FFFDF7" stroke="#241E1B" stroke-width="2.1" stroke-linejoin="round"/></g><g transform="translate(59 19) scale(1.12)"><path d="M12.5 38.5h21.5v-3.2c0-4.2-2.2-8.4-2.2-13.2 0-5.8-2.2-10.7-7.2-12.5L22 7.5l-1.8 2.8c-2.6.6-4.7 2-6.2 4.2l-3 5.8c-.7 1.3.2 2.9 1.7 2.9 1.2 0 2.6-.7 3.8-1.5l1.6-1.1c.6 2.2-.4 4.6-2.4 6.5-2 1.9-3.2 4.6-3.2 8.2v3.2z" fill="#2A262E" stroke="#110F14" stroke-width="2.1" stroke-linejoin="round"/><circle cx="18.2" cy="15.8" r="1.5" fill="#EFE4CE"/></g>')],
    sudoku: ['#C98A4E', '#7A4A22', '#4F2D11', art([[28, 5, 5], [53, 5, ''], [78, 5, 9], [28, 31, ''], [53, 31, 1], [78, 31, ''], [28, 57, 7], [53, 57, ''], [78, 57, 3]].map(([x, y, t]) => block(x, y, 23, t === '' ? '#E9D6B4' : '#FFF6E2', '#A8763F', t, '#33210F')).join(''))],
    mines: ['#4BA6E8', '#17649F', '#0E4570', art([0, 1, 2, 3, 4, 5].map(i => block(22 + (i % 3) * 29, 14 + Math.floor(i / 3) * 31, 27, i % 2 ? '#79C23C' : '#8AD04B', '#4C8A22')).join('') + '<path d="M62 12v30" stroke="#5B3414" stroke-width="3.4" stroke-linecap="round"/><path d="M63 11l21 8-21 9z" fill="#E3262B"/><path d="M63 11l21 8-21 3z" fill="#fff" opacity=".28"/><circle cx="93" cy="61" r="11" fill="#23262D"/><path d="M93 46v30M78 61h30M83 51l20 20M103 51l-20 20" stroke="#23262D" stroke-width="3" stroke-linecap="round"/><circle cx="89" cy="57" r="3" fill="#fff"/>')],
    nonogram: ['#5B7FD0', '#25407F', '#182C5C', art(['01010', '11111', '11111', '01110', '00100'].flatMap((row, y) => [...row].map((on, x) => block(25 + x * 16, 3 + y * 16, 14.5, on === '1' ? '#FF6B8B' : '#3C5AA0', on === '1' ? '#B02C52' : '#2B4279'))).join(''))],
    n2048: ['#C64FA0', '#6A1F60', '#471240', art(block(16, 8, 34, '#FFBE5C', '#B87416', 8, '#4C2A12') + block(56, 8, 34, '#E5533D', '#962A1A', 32) + block(36, 47, 34, '#6B4DF0', '#3E27A8', 256) + block(76, 47, 34, '#FFC21A', '#B57F00', 2048, '#5A3200'))],
    kelime: ['#5C86E8', '#23409A', '#172C6E', art(block(8, 26, 34, '#1E8E3E', '#0F5723', 'O') + block(47, 26, 34, '#B26A00', '#6E4100', 'Y') + block(86, 26, 34, '#F7F2E6', '#A9AFC4', 'U', '#23304F'))],
    tubes: ['#8A66F0', '#43289E', '#2C1872', art(tube(16, ['#2F86EE', '#FF5F57', '#2F86EE']) + tube(52, ['#FFB31A', '#FFB31A', '#FFB31A', '#FFB31A']) + tube(88, ['#21C08B', '#FF5F57']) + '<rect x="8" y="80" width="112" height="7" rx="3" fill="#C98A4C"/>')],
    rope: ['#F2925E', '#A8412F', '#6E2418', art('<path d="M64 12C62 34 58 52 66 76" fill="none" stroke="#A87A00" stroke-width="13" stroke-linecap="round"/><path d="M64 12C62 34 58 52 66 76" fill="none" stroke="#FFC414" stroke-width="10" stroke-linecap="round"/><path d="M64 12C62 34 58 52 66 76" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="3" stroke-linecap="round" stroke-dasharray="3 7"/><path d="M20 20C50 22 66 60 106 66" fill="none" stroke="#17509B" stroke-width="13" stroke-linecap="round"/><path d="M20 20C50 22 66 60 106 66" fill="none" stroke="#2F86EE" stroke-width="10" stroke-linecap="round"/><path d="M20 20C50 22 66 60 106 66" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="3" stroke-linecap="round" stroke-dasharray="3 7"/><path d="M22 66C52 66 74 30 106 22" fill="none" stroke="#8E1419" stroke-width="13" stroke-linecap="round"/><path d="M22 66C52 66 74 30 106 22" fill="none" stroke="#F0383F" stroke-width="10" stroke-linecap="round"/><path d="M22 66C52 66 74 30 106 22" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="3" stroke-linecap="round" stroke-dasharray="3 7"/><circle cx="20" cy="23" r="11" fill="#17509B"/><circle cx="20" cy="20" r="11" fill="#2F86EE"/><ellipse cx="17" cy="16" rx="4" ry="2.6" fill="#fff" opacity=".8"/><circle cx="106" cy="69" r="11" fill="#17509B"/><circle cx="106" cy="66" r="11" fill="#2F86EE"/><ellipse cx="103" cy="62" rx="4" ry="2.6" fill="#fff" opacity=".8"/><circle cx="22" cy="69" r="11" fill="#8E1419"/><circle cx="22" cy="66" r="11" fill="#F0383F"/><ellipse cx="19" cy="62" rx="4" ry="2.6" fill="#fff" opacity=".8"/><circle cx="106" cy="25" r="11" fill="#8E1419"/><circle cx="106" cy="22" r="11" fill="#F0383F"/><ellipse cx="103" cy="18" rx="4" ry="2.6" fill="#fff" opacity=".8"/><circle cx="64" cy="15" r="11" fill="#A87A00"/><circle cx="64" cy="12" r="11" fill="#FFC414"/><ellipse cx="61" cy="8" rx="4" ry="2.6" fill="#fff" opacity=".8"/><circle cx="66" cy="77" r="11" fill="#A87A00"/><circle cx="66" cy="74" r="11" fill="#FFC414"/><ellipse cx="63" cy="70" rx="4" ry="2.6" fill="#fff" opacity=".8"/>')],
    bus: ['#58965A', '#214E28', '#143319', art('<rect x="8" y="67" width="112" height="12" rx="6" fill="#2B343E"/><path d="M18 73h14M44 73h14M70 73h14M96 73h14" stroke="#F4D36E" stroke-width="2.6" stroke-linecap="round"/><rect x="101" y="25" width="4" height="44" rx="2" fill="#DCE4EC"/><rect x="93" y="18" width="20" height="14" rx="4" fill="#2F86EE" stroke="#fff" stroke-width="2"/><rect x="16" y="28" width="70" height="39" rx="11" fill="#C4870A"/><rect x="16" y="24" width="70" height="38" rx="11" fill="#FFC414"/><rect x="22" y="28" width="58" height="11" rx="5" fill="#fff" opacity=".32"/><rect x="23" y="34" width="16" height="14" rx="3.5" fill="#1F3247"/><rect x="43" y="34" width="16" height="14" rx="3.5" fill="#1F3247"/><rect x="63" y="34" width="18" height="14" rx="3.5" fill="#1F3247"/><path d="M40 20h14l7 5-7 5H40z" fill="#fff"/><circle cx="80" cy="54" r="3.4" fill="#FFF7C2"/><circle cx="21" cy="54" r="2.8" fill="#F0383F"/><circle cx="32" cy="65" r="8.5" fill="#1E232A"/><circle cx="32" cy="65" r="3.8" fill="#E4ECF2"/><circle cx="71" cy="65" r="8.5" fill="#1E232A"/><circle cx="71" cy="65" r="3.8" fill="#E4ECF2"/>')],
    solitaire: ['#3C9FC4', '#12536F', '#0B394E', art(card(24, 6, -10, 'K') + card(45, 14, 0, 'Q', true) + card(66, 22, 10, 'J'))],
    memory: ['#FF9A5C', '#C2366C', '#8A2049', art(`<g transform="rotate(-9 44 48)"><rect x="20" y="16" width="44" height="56" rx="9" fill="#0C6370"/><rect x="20" y="12" width="44" height="56" rx="9" fill="#1E9FAE"/><rect x="24.500" y="16.500" width="35" height="47" rx="6" fill="none" stroke="#fff" stroke-width="2" opacity=".8"/><rect x="35" y="33" width="14" height="14" rx="3" transform="rotate(45 42 40)" fill="#FFD23F"/></g><g transform="rotate(9 86 48)"><rect x="64" y="20" width="44" height="56" rx="9" fill="#C4B8A0"/><rect x="64" y="16" width="44" height="56" rx="9" fill="#FFFDF7"/><path d="M86 58c-15-10-16-24-7-25 4 0 6 3 7 5 1-2 3-5 7-5 9 1 8 15-7 25z" fill="#E8365D"/><ellipse cx="79" cy="39" rx="3" ry="2" fill="#fff" opacity=".8"/></g>`)]
};
