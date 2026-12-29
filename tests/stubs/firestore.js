// Bellekte duran sahte Firestore: gerçek hesaba hiçbir istek gitmez. Kayıtlar globalThis.__STORE içindedir (yol → veri).
const S = globalThis.__STORE ||= new Map();
const listeners = new Set();
const pathOf = (...parts) => parts.map(p => p?.path ?? p).filter(p => typeof p === 'string' && p).join('/');
let auto = 0;

export class Timestamp {
    constructor(ms) { this.ms = ms; this.seconds = Math.floor(ms / 1000); this.nanoseconds = 0; }
    toDate() { return new Date(this.ms); }
    toMillis() { return this.ms; }
    static now() { return new Timestamp(Date.now()); }
    static fromDate(d) { return new Timestamp(+d); }
    static fromMillis(ms) { return new Timestamp(ms); }
}
export const initializeFirestore = () => ({ path: '' }), getFirestore = initializeFirestore, persistentLocalCache = () => ({}), persistentMultipleTabManager = () => ({});
export const collection = (...a) => { const path = pathOf(...a); return { type: 'collection', path, id: path.split('/').pop(), parts: [] }; };
export const doc = (a, ...rest) => {
    const path = pathOf(a, ...rest) + (a.type === 'collection' && !rest.length ? `/auto${++auto}` : '');
    return { type: 'document', path, id: path.split('/').pop(), get parent() { return collection(path.split('/').slice(0, -1).join('/')); } };
};
export const query = (c, ...parts) => ({ ...c, type: 'query', parts: [...(c.parts || []), ...parts] });
export const where = (field, op, value) => ({ kind: 'where', field, op, value }), orderBy = (field, dir = 'asc') => ({ kind: 'order', field, dir }), limit = (value) => ({ kind: 'limit', value });
export const documentId = () => '__id__';
export const increment = (n) => ({ $inc: n }), serverTimestamp = () => ({ $now: 1 }), deleteField = () => ({ $delete: 1 }), arrayUnion = (...a) => ({ $add: a }), arrayRemove = (...a) => ({ $remove: a });

const plain = (v) => v instanceof Timestamp ? v.ms : v instanceof Date ? +v : v;
const docSnap = (ref) => { const d = S.get(ref.path); return { id: ref.path.split('/').pop(), ref, exists: () => d !== undefined, data: () => d && { ...d }, get: (f) => d?.[f], metadata: { fromCache: false, hasPendingWrites: false } }; };
const OPS = { '==': (a, b) => a === b, '!=': (a, b) => a !== b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '<': (a, b) => a < b, in: (a, b) => b.includes(a), 'array-contains': (a, b) => Array.isArray(a) && a.includes(b) };
function querySnap(q) {
    const base = q.path + '/', read = (r, f) => plain(f === '__id__' ? r.id : f.split('.').reduce((o, k) => o?.[k], r.data));
    let rows = [...S].filter(([k]) => k.startsWith(base) && !k.slice(base.length).includes('/')).map(([k, data]) => ({ id: k.slice(base.length), path: k, data }));
    for (const p of q.parts || []) if (p.kind === 'where') rows = rows.filter(r => { const v = read(r, p.field); return v !== undefined && OPS[p.op](v, plain(p.value)); });
    for (const p of (q.parts || []).filter(x => x.kind === 'order').reverse()) rows.sort((a, b) => { const x = read(a, p.field), y = read(b, p.field); return (x < y ? -1 : x > y ? 1 : 0) * (p.dir === 'desc' ? -1 : 1); });
    const cap = (q.parts || []).find(p => p.kind === 'limit');
    const docs = (cap ? rows.slice(0, cap.value) : rows).map(r => docSnap({ type: 'document', path: r.path, id: r.id }));
    return { docs, size: docs.length, empty: !docs.length, forEach: (f) => docs.forEach(f), docChanges: () => docs.map(d => ({ type: 'added', doc: d })), metadata: { fromCache: false, hasPendingWrites: false } };
}
const snap = (ref) => ref.type === 'document' ? docSnap(ref) : querySnap(ref);
const soon = (f) => new Promise(done => setTimeout(() => done(f()), 5));
export const getDoc = (ref) => soon(() => docSnap(ref)), getDocs = (q) => soon(() => querySnap(q));
export { getDoc as getDocFromCache, getDoc as getDocFromServer, getDocs as getDocsFromServer };
export function onSnapshot(ref, ...args) {
    const entry = { ref, f: args.find(a => typeof a === 'function') || args[0]?.next };
    listeners.add(entry);
    setTimeout(() => listeners.has(entry) && entry.f(snap(ref)), 5);
    return () => listeners.delete(entry);
}
const fire = () => setTimeout(() => listeners.forEach(l => l.f(snap(l.ref))), 0);
const isMap = (v) => v?.constructor === Object;
function apply(target, data, where = '') {
    for (const [name, v] of Object.entries(data)) {
        if (v === undefined) throw new Error(`Firestore undefined kabul etmez: ${where}${name}`);
        const keys = name.split('.'), key = keys.pop(), o = keys.reduce((x, k) => x[k] ||= {}, target);
        if (v?.$inc !== undefined) o[key] = (Number(o[key]) || 0) + v.$inc;
        else if (v?.$now) o[key] = Timestamp.now();
        else if (v?.$delete) delete o[key];
        else if (v?.$add) o[key] = [...(o[key] || []), ...v.$add];
        else if (v?.$remove) o[key] = (o[key] || []).filter(x => !v.$remove.some(y => JSON.stringify(x) === JSON.stringify(y)));
        else if (isMap(v)) o[key] = apply(isMap(o[key]) ? { ...o[key] } : {}, v, `${where}${name}.`);
        else o[key] = v;
    }
    return target;
}
export const setDoc = async (ref, data, opt) => { S.set(ref.path, apply(opt?.merge ? { ...S.get(ref.path) } : {}, data)); fire(); };
export const updateDoc = async (ref, data) => { S.set(ref.path, apply({ ...S.get(ref.path) }, data)); fire(); };
export const addDoc = async (c, data) => { const ref = doc(c); await setDoc(ref, data); return ref; };
export const deleteDoc = async (ref) => { S.delete(ref.path); fire(); };
export const writeBatch = () => {
    const jobs = [];
    return { set: (...a) => jobs.push([setDoc, a]), update: (...a) => jobs.push([updateDoc, a]), delete: (...a) => jobs.push([deleteDoc, a]), commit: async () => { for (const [f, a] of jobs) await f(...a); } };
};
export const runTransaction = async (db, f) => f({ get: getDoc, set: setDoc, update: updateDoc });
export const waitForPendingWrites = async () => {}, enableNetwork = async () => {}, disableNetwork = async () => {};
