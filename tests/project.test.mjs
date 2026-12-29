// Dosya düzeni: importmap, ekran parçaları, sürümler, yedek listesi. Yayına eksik dosya çıkmasını önler.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const html = read('index.html');
const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
const NOT_APP = /^(sw|push-worker|tailwind\.config|eslint\.config)\.js$/;
const files = [...readdirSync(ROOT).filter(f => f.endsWith('.js') && !NOT_APP.test(f)), ...readdirSync(join(ROOT, 'screens')).map(f => `screens/${f}`)];

test('importmap: her modül listede ve dosyası var', () => {
    for (const f of files) assert.ok(map[`./${f}`], `${f} importmap'te yok`);
    for (const [k, v] of Object.entries(map)) if (k.startsWith('./')) {
        assert.ok(existsSync(join(ROOT, k)), `${k} dosyası yok`);
        assert.ok(v.startsWith(`${k}?v=`), `${k} sürümsüz`);
    }
});
test('içe aktarılan yerel dosyalar var', () => {
    for (const f of files) for (const [, a, b] of read(f).matchAll(/(?:from|import)\s*["'](\.[^"']+)["']|import\(\s*["'](\.[^"']+)["']/g)) {
        const target = normalize(join(dirname(f), (a || b).split('?')[0]));
        assert.ok(existsSync(join(ROOT, target)), `${f}: ${target} yok`);
        if (!(a || b).includes('?')) assert.ok(map[`./${target}`], `${f}: ${target} importmap'te yok`);
    }
});
test('aynı dosya sayfada tek sürümle geçer', () => {
    const seen = new Map();
    for (const [, f, v] of html.matchAll(/["'](?:\.\/)?([\w./-]+\.(?:js|css))\?v=([\w-]+)["']/g)) {
        if (seen.has(f)) assert.equal(v, seen.get(f), `${f} iki ayrı sürümle yazılmış`);
        seen.set(f, v);
    }
});
test('ekran parçalarının yeri var, boş yer kalmıyor', () => {
    const places = [...html.matchAll(/<template data-part="([\w-]+)">/g)].map(m => m[1]), parts = new Set();
    for (const f of files.filter(x => x.startsWith('screens/'))) for (const m of read(f).matchAll(/id="([\w-]+)"|sheet\('([\w-]+)'/g)) parts.add(m[1] || m[2]);
    assert.equal(new Set(places).size, places.length, 'aynı parça iki kez');
    for (const p of places) assert.ok(parts.has(p), `${p} hiçbir ekranda yok`);
});
test('yeni sürümün önbellek adı belgede de yazıyor', () => {
    const name = read('sw.js').match(/mizirap-static-v\d+/)[0];
    assert.ok(read('PROJECT_CONTEXT.md').includes(name), `${name} PROJECT_CONTEXT.md içinde yok`);
});
test('yedeklenen her koleksiyon hesap silinince de siliniyor', () => {
    const src = read('profile.js'), list = (start) => { const i = src.indexOf(start); return [...src.slice(i, src.indexOf('];', i)).matchAll(/'(\w+)'/g)].map(m => m[1]); };
    const backup = list('const BACKUP_COLLECTIONS'), erase = list('const subcollections');
    assert.ok(backup.length > 20);
    assert.deepEqual(backup.filter(c => !erase.includes(c)), []);
});
test('kaynakta Gemini ya da CollectAPI anahtarı yok', () => {
    for (const f of files.filter(x => x !== 'firebase-config.js')) assert.doesNotMatch(read(f), /AIza[\w-]{30,}|apikey \w{10,}:\w{10,}/, f);
});
