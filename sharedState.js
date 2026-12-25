// Profil belgesinin ortak önbelleği: modüller aynı belgeyi tekrar tekrar okumasın
import { db } from "./firebase-config.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let currentUid = null;
let cache = null;
let pending = null;     // süren okuma
let early = {};         // önbellek dolmadan yapılan değişiklikler; okuma bitince üstüne işlenir

export async function fetchSharedProfile(uid) {
    if (currentUid !== uid) {
        clearSharedState();
        currentUid = uid;
    }
    if (cache) return cache;
    pending ||= (async () => {
        try {
            const snap = await getDoc(doc(db, "users", uid, "profile", "data"));
            if (currentUid !== uid) return {};      // bu arada başka hesaba geçildi
            cache = { ...(snap.exists() ? snap.data() : {}), ...early };
            return cache;
        } finally {
            if (currentUid === uid) pending = null;
        }
    })();
    return pending;
}

// Eksik bir önbelleği tam profil sanmamak için, okuma yapılmadıysa değişiklik kenarda bekler
export function updateSharedProfile(changes) {
    if (cache) cache = { ...cache, ...changes };
    else early = { ...early, ...changes };
}

export function clearSharedState() {
    currentUid = null;
    cache = null;
    pending = null;
    early = {};
}
