import { escapeHtml } from "./utils.js";

// Güvenli, hafif Markdown: önce bütün metin kaçırılır, sonra yalnızca bilinen biçimler eklenir
const inlineStyles = (text) => text
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/`([^`\n]+?)`/g, '<code class="px-1 py-0.5 rounded bg-track text-xs">$1</code>');

function inlineMarkdown(safe) {
    const links = [];
    const withTokens = safe.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
        const href = url.replace(/`/g, '%60');
        const idx = links.push(`<a href="${href}" target="_blank" rel="noopener noreferrer">${inlineStyles(label)}</a>`) - 1;
        return `\x00L${idx}\x00`;
    });
    return inlineStyles(withTokens).replace(/\x00L(\d+)\x00/g, (_, i) => links[Number(i)]);
}

const tableCells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map(c => inlineMarkdown(c.trim()));

export function formatAiMarkdown(rawText) {
    const lines = escapeHtml(String(rawText || '')).split('\n');
    let html = '';
    for (let i = 0; i < lines.length; i++) {
        const isTable = lines[i].includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/.test(lines[i + 1] || '');
        if (isTable) {
            const head = tableCells(lines[i]);
            let body = '';
            for (i += 2; i < lines.length && lines[i].includes('|'); i++) body += `<tr>${tableCells(lines[i]).map(c => `<td>${c}</td>`).join('')}</tr>`;
            i--;
            html += `<div class="ai-table"><table><thead><tr>${head.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
            continue;
        }
        const line = lines[i].replace(/^(\s*)[-*]\s+/, '$1• ').replace(/^#{1,4}\s+(.+)$/, '**$1**');
        html += inlineMarkdown(line) + (i < lines.length - 1 ? '<br>' : '');
    }
    return html;
}
