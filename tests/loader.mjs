// Modüller Node içinde tarayıcı ve Firebase olmadan yüklensin diye: ?v= atılır, Firebase adresleri tests/stubs'a, ekran HTML'leri boş modüle döner.
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const stub = (name) => new URL(`./stubs/${name}.js`, import.meta.url).href;
const EMPTY = 'data:text/javascript,export{}';
registerHooks({
    resolve(specifier, context, next) {
        if (/gstatic\.com\/firebasejs/.test(specifier)) return { url: stub(/firestore/.test(specifier) ? 'firestore' : /auth/.test(specifier) ? 'auth' : 'app'), shortCircuit: true };
        if (/(^|\/)screens\//.test(specifier)) return { url: EMPTY, shortCircuit: true };
        return next(specifier.split('?')[0], context);
    },
    load(url, context, next) {
        if (url.startsWith('file:') && url.endsWith('.js')) return { format: 'module', source: readFileSync(fileURLToPath(url), 'utf8'), shortCircuit: true };
        return next(url, context);
    }
});

// Modüllerin yüklenirken dokunduğu en az tarayıcı nesneleri
const el = () => new Proxy(function () {}, { get: (t, k) => k === 'classList' ? { add() {}, remove() {}, toggle() {}, contains: () => false } : k === Symbol.toPrimitive ? () => '' : k === 'style' || k === 'dataset' ? {} : k in t ? t[k] : () => null, set: () => true });
const store = new Map();
Object.assign(globalThis, {
    document: { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, documentElement: el(), body: el(), head: el(), hidden: false, visibilityState: 'visible' },
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    alert() {}
});
globalThis.window = globalThis;
globalThis.addEventListener ??= () => {};
globalThis.removeEventListener ??= () => {};
