// Kullanıcının kendi porsiyonları: users/{uid}/food_portions { name, unit, grams }. Asistan düzeltmeden öğrenir, sonraki kayıtta kullanır.
import { db } from "./firebase-config.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export const PORTIONS = "food_portions";
let cache = { uid: null, list: [] };

export async function loadPortions(uid) {
    const list = (await getDocs(collection(db, 'users', uid, PORTIONS))).docs.map(d => ({ id: d.id, ...d.data() })).filter(p => p.name && Number(p.grams) > 0);
    cache = { uid, list };
    return list;
}
/** Son okunan porsiyonlar (asistan her mesajda bağlamla birlikte yeniler) */
export const portionsOf = (uid) => cache.uid === uid ? cache.list : [];
