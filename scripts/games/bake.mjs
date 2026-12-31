// Düz oyunların parçalarını three.js ile gerçek ışık altında çizip assets/games/*.webp olarak kaydeder.
// Oyunlar bu resimleri kullanır; telefonda 3B çalışmaz. Çalıştırma ("npm i three@0.188 esbuild sharp playwright" kurulu klasörde):
//   node <proje>/scripts/games/bake.mjs <proje> [ad,ad]
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const need = createRequire(process.cwd() + '/x.js'), root = process.argv[2], only = process.argv[3]?.split(',');
const { build } = need('esbuild'), sharp = need('sharp'), { chromium } = createRequire(root + '/package.json')('playwright');
const script = (await build({ entryPoints: [new URL('./parts.js', import.meta.url).pathname], bundle: true, format: 'iife', write: false, nodePaths: [process.cwd() + '/node_modules'] })).outputFiles[0].text;
const server = createServer((q, s) => s.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><body></body>')).listen(0);
await new Promise(r => server.on('listening', r));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', e => console.log(e.stack)); page.on('console', m => m.type() === 'error' && console.log(m.text()));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.addScriptTag({ content: script });
mkdirSync(root + '/assets/games', { recursive: true });
let total = 0;
for (const name of await page.evaluate(() => Object.keys(window.PARTS))) {
    if (only && !only.includes(name)) continue;
    const { url, quality } = await page.evaluate(n => window.PARTS[n](), name), png = Buffer.from(url.split(',')[1], 'base64');
    // Çizim iki kat boyda yapılır, küçültülünce kenarlar pürüzsüz olur
    const { width } = await sharp(png).metadata(), out = await sharp(png).resize({ width: Math.round(width / 2), kernel: 'lanczos3' }).webp({ quality: quality || 82, alphaQuality: 90, effort: 6 }).toBuffer();
    writeFileSync(`${root}/assets/games/${name}.webp`, out);
    total += out.length;
    console.log(name, Math.round(width / 2) + ' px', (out.length / 1024).toFixed(1) + ' KB');
}
console.log('toplam', (total / 1024).toFixed(0) + ' KB');
await browser.close(); server.close();
