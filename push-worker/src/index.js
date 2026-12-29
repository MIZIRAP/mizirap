// MIZIRAP bildirim servisi (Cloudflare Workers).
// Yalnızca cihazın bildirim adresini ve bildirim SAATLERİNİ bilir; hatırlatıcı ya da ilaç adı buraya hiç gelmez.
// Saati gelince cihaza boş bir "uyan" iletisi gönderir, metni telefondaki servis çalışanı kendi kaydından yazar (sw.js).
import { DurableObject } from "cloudflare:workers";

const MAX_TIMES = 1000;
const MAX_DEVICES = 20;
const CERT_TTL_MS = 3_600_000;
const CERT_MISS_COOLDOWN_MS = 60_000;
const HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];
const enc = new TextEncoder();
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const hex = (bytes) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
const sha256Hex = async (text) => hex(await crypto.subtle.digest("SHA-256", enc.encode(text)));

function cleanTimes(times) {
    const now = Date.now();
    return [...new Set((Array.isArray(times) ? times : []).map(Number).filter(t => t > now && t < now + 40 * 86_400_000))]
        .sort((a, b) => a - b)
        .slice(0, MAX_TIMES);
}

function mergeDeviceTimes(prefs, reminderTimes, medTimes) {
    const list = [
        ...(prefs?.wantReminders ? (reminderTimes || []) : []),
        ...(prefs?.wantMeds ? (medTimes || []) : [])
    ];
    return cleanTimes(list);
}

export default {
    async fetch(request, env) {
        const cors = { "access-control-allow-origin": env.ORIGIN, "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, PUT, DELETE", "vary": "origin" };
        const reply = (body, status = 200) => Response.json(body, { status, headers: cors });
        if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
        try {
            const { pathname } = new URL(request.url);
            if (pathname === "/key" && request.method === "GET") return reply({ key: await keys(env).publicKey() });
            const isDevice = pathname === "/device" && ["PUT", "DELETE"].includes(request.method);
            const isPlan = pathname === "/plan" && request.method === "PUT";
            if (!isDevice && !isPlan) return reply({ error: "Yok" }, 404);

            const uid = await userOf(request, env);
            if (!uid) return reply({ error: "Giriş gerekli" }, 401);
            const declaredLen = Number(request.headers.get("content-length"));
            if (Number.isFinite(declaredLen) && declaredLen > 60_000) return reply({ error: "Çok büyük" }, 413);
            const text = await request.text();
            if (text.length > 60_000) return reply({ error: "Çok büyük" }, 413);
            const payload = JSON.parse(text || "{}");
            const userKey = `user:${await sha256Hex(uid)}`;
            const userStub = env.DEVICES.get(env.DEVICES.idFromName(userKey));

            if (isPlan) {
                const { reminderTimes, medTimes, baseRev } = payload;
                if (!Array.isArray(reminderTimes) && !Array.isArray(medTimes)) {
                    return reply({ error: "Plan gerekli" }, 400);
                }
                const res = await userStub.userPutPlan({
                    reminderTimes: Array.isArray(reminderTimes) ? reminderTimes : undefined,
                    medTimes: Array.isArray(medTimes) ? medTimes : undefined,
                    baseRev: typeof baseRev === "number" ? baseRev : undefined
                });
                if (res?.stale) return reply({ ok: false, stale: true, rev: res.rev }, 409);
                return reply(res);
            }

            const { endpoint } = payload;
            if (request.method === "DELETE" && payload.all === true) {
                const extraId = endpoint && allowed(endpoint, env) ? await sha256Hex(`${uid}|${endpoint}`) : null;
                await userStub.userClearAll(extraId);
                return reply({ ok: true });
            }

            if (!allowed(endpoint, env)) return reply({ error: "Bildirim adresi geçersiz" }, 400);
            // Aynı cihaz adresi hesaba bağlıdır; başkası onun planına dokunamaz
            const deviceId = await sha256Hex(`${uid}|${endpoint}`);
            if (request.method === "DELETE") {
                await userStub.userRemoveDevice(deviceId);
                return reply({ ok: true });
            }

            // Eski uygulama sürümüyle geriye dönük uyumluluk ({ endpoint, times })
            const isLegacy = payload.reminderTimes === undefined && payload.medTimes === undefined && payload.wantReminders === undefined && payload.wantMeds === undefined;
            if (isLegacy) {
                const list = cleanTimes(payload.times);
                const device = env.DEVICES.get(env.DEVICES.idFromName(deviceId));
                await device.plan(endpoint, list, Date.now(), null, null);
                return reply({ ok: true, count: list.length });
            }

            const res = await userStub.userPutDevice({
                userKey,
                deviceId,
                endpoint,
                wantReminders: Boolean(payload.wantReminders),
                wantMeds: Boolean(payload.wantMeds),
                reminderTimes: Array.isArray(payload.reminderTimes) ? payload.reminderTimes : undefined,
                medTimes: Array.isArray(payload.medTimes) ? payload.medTimes : undefined,
                baseRev: typeof payload.baseRev === "number" ? payload.baseRev : undefined
            });
            if (res?.stale) return reply({ ok: false, stale: true, rev: res.rev }, 409);
            if (res?.limitReached) return reply({ error: "Çok fazla cihaz kayıtlı" }, 429);
            return reply(res);
        } catch (err) {
            console.error(err);
            return reply({ error: "İşlenemedi" }, err instanceof SyntaxError ? 400 : 500);
        }
    }
};

const keys = (env) => env.KEYS.get(env.KEYS.idFromName("vapid"));
function allowed(endpoint, env) {
    try {
        const url = new URL(endpoint);
        if (env.TEST_PUSH && url.origin === env.TEST_PUSH) return true;
        return url.protocol === "https:" && !url.username && !url.password && !url.port && HOSTS.some(h => h.test(url.hostname));
    } catch { return false; }
}

// ---------- Firebase oturumu ----------
let certs = null;       // { at, keys }
async function userOf(request, env) {
    const authHeader = request.headers.get("authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return null;
    const token = authHeader.slice(7).trim();
    if (env.TEST_TOKEN && token === env.TEST_TOKEN) return "test";
    const [head, body, sign] = token.split(".");
    if (!sign) return null;
    try {
        const { kid, alg } = JSON.parse(new TextDecoder().decode(fromB64url(head)));
        const claims = JSON.parse(new TextDecoder().decode(fromB64url(body)));
        const now = Date.now() / 1000;
        if (alg !== "RS256" || claims.aud !== env.PROJECT_ID || claims.iss !== `https://securetoken.google.com/${env.PROJECT_ID}` || !(claims.exp > now) || !(claims.iat <= now + 60) || !claims.sub) return null;
        if (claims.email_verified !== true && claims.firebase?.sign_in_provider !== "anonymous") return null;
        const nowMs = Date.now();
        const expired = !certs || nowMs - certs.at > CERT_TTL_MS;
        const kidMissing = !certs?.keys?.some(k => k.kid === kid);
        if (expired || (kidMissing && nowMs - certs.at > CERT_MISS_COOLDOWN_MS)) {
            const res = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
            if (res.ok) {
                const jwks = await res.json();
                if (Array.isArray(jwks?.keys)) certs = { at: nowMs, keys: jwks.keys };
            }
        }
        const jwk = certs?.keys?.find(k => k.kid === kid);
        if (!jwk) return null;
        const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
        return await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromB64url(sign), enc.encode(`${head}.${body}`)) ? claims.sub : null;
    } catch { return null; }
}

// ---------- Gönderim anahtarı: ilk istekte kendiliğinden üretilir, dışarı yalnızca açık yarısı çıkar ----------
export class Keys extends DurableObject {
    async pair() {
        let pair = await this.ctx.storage.get("pair");
        if (!pair) {
            const made = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
            pair = { private: await crypto.subtle.exportKey("jwk", made.privateKey), public: b64url(await crypto.subtle.exportKey("raw", made.publicKey)) };
            await this.ctx.storage.put("pair", pair);
        }
        return pair;
    }
    async publicKey() { return (await this.pair()).public; }
    async authorization(audience) {
        const pair = await this.pair();
        const part = (o) => b64url(enc.encode(JSON.stringify(o)));
        const text = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: `${this.env.ORIGIN}/mizirap/` })}`;
        const key = await crypto.subtle.importKey("jwk", pair.private, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
        return `vapid t=${text}.${b64url(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(text)))}, k=${pair.public}`;
    }
}

// ---------- Cihaz (ve kullanıcı cihaz listesi): saatleri tutar, sıradaki saatte uyanır ----------
export class Device extends DurableObject {
    async plan(endpoint, times, planVersion = 1, userKey = null, deviceId = null) {
        const data = { endpoint, times, planVersion };
        if (userKey && deviceId) {
            data.userKey = userKey;
            data.deviceId = deviceId;
        }
        await this.ctx.storage.put(data);
        if (times.length) await this.ctx.storage.setAlarm(times[0]);
        else await this.ctx.storage.deleteAlarm();
    }

    async updateTimes(times, planVersion) {
        const { endpoint, planVersion: curVer } = Object.fromEntries(await this.ctx.storage.get(["endpoint", "planVersion"]));
        if (!endpoint) return { missing: true };
        if (typeof curVer === "number" && typeof planVersion === "number" && planVersion < curVer) return { skipped: true };
        await this.ctx.storage.put({ times, planVersion });
        if (times.length) await this.ctx.storage.setAlarm(times[0]);
        else await this.ctx.storage.deleteAlarm();
        return { ok: true };
    }

    async forget() {
        await this.ctx.storage.deleteAlarm();
        await this.ctx.storage.deleteAll();
    }

    async alarm() {
        const { endpoint, times = [], planVersion, userKey, deviceId } = Object.fromEntries(
            await this.ctx.storage.get(["endpoint", "times", "planVersion", "userKey", "deviceId"])
        );
        // planVersion olmayan eski/yetim sunucu kayıtları hayalet bildirim atmadan temizlenir
        if (!endpoint || typeof planVersion !== "number") return this.forget();
        const firedAt = Math.max(Date.now(), times[0] || 0);
        const res = await fetch(endpoint, { method: "POST", headers: { authorization: await keys(this.env).authorization(new URL(endpoint).origin), ttl: "3600", urgency: "high" } });
        if (res.status === 404 || res.status === 410) {
            await this.forget();
            if (userKey && deviceId) {
                await this.env.DEVICES.get(this.env.DEVICES.idFromName(userKey)).userDropMissing(deviceId).catch(() => {});
            }
            return;
        }
        if (!res.ok && (res.status === 429 || res.status >= 500)) throw new Error(`Gönderilemedi: ${res.status}`);     // Cloudflare yeniden dener
        if (!res.ok) console.error("Gönderilemedi", res.status, await res.text());
        // fetch sürerken yeni plan yazıldıysa eski listeyle üstüne yazma
        const { times: latestTimes = [], planVersion: latestVer } = Object.fromEntries(await this.ctx.storage.get(["times", "planVersion"]));
        if (latestVer !== planVersion) return;
        const rest = latestTimes.filter(t => t > Math.max(Date.now(), firedAt));
        await this.ctx.storage.put("times", rest);
        if (rest.length) await this.ctx.storage.setAlarm(rest[0]);
        else await this.ctx.storage.deleteAlarm();
    }

    // ---------- Kullanıcı cihaz listesi (user:<sha256(uid)>) ----------
    async userPutDevice({ userKey, deviceId, endpoint, wantReminders, wantMeds, reminderTimes, medTimes, baseRev }) {
        const stored = Object.fromEntries(await this.ctx.storage.get(["devices", "reminderTimes", "medTimes", "rev"]));
        const devices = { ...(stored.devices || {}) };
        if (!(deviceId in devices) && Object.keys(devices).length >= MAX_DEVICES) {
            return { ok: false, limitReached: true };
        }
        const rev = Number(stored.rev) || 0;
        const hasRem = Array.isArray(reminderTimes);
        const hasMed = Array.isArray(medTimes);
        if ((hasRem || hasMed) && typeof baseRev === "number" && baseRev !== rev) {
            return { stale: true, rev };
        }
        const nextRem = hasRem ? cleanTimes(reminderTimes) : cleanTimes(stored.reminderTimes);
        const nextMed = hasMed ? cleanTimes(medTimes) : cleanTimes(stored.medTimes);
        const nextRev = rev + 1;
        devices[deviceId] = { wantReminders: Boolean(wantReminders), wantMeds: Boolean(wantMeds) };
        await this.ctx.storage.put({ devices, reminderTimes: nextRem, medTimes: nextMed, rev: nextRev });

        const ownTimes = mergeDeviceTimes(devices[deviceId], nextRem, nextMed);
        await this.env.DEVICES.get(this.env.DEVICES.idFromName(deviceId)).plan(endpoint, ownTimes, nextRev, userKey, deviceId);

        let pruned = false;
        const others = Object.entries(devices).filter(([id]) => id !== deviceId);
        await Promise.all(others.map(async ([otherId, prefs]) => {
            const otherTimes = mergeDeviceTimes(prefs, nextRem, nextMed);
            const r = await this.env.DEVICES.get(this.env.DEVICES.idFromName(otherId)).updateTimes(otherTimes, nextRev).catch(() => null);
            if (r?.missing) {
                delete devices[otherId];
                pruned = true;
            }
        }));
        if (pruned) await this.ctx.storage.put("devices", devices);
        return { ok: true, rev: nextRev, count: ownTimes.length, devices: Object.keys(devices).length };
    }

    async userPutPlan({ reminderTimes, medTimes, baseRev }) {
        const stored = Object.fromEntries(await this.ctx.storage.get(["devices", "reminderTimes", "medTimes", "rev"]));
        const devices = { ...(stored.devices || {}) };
        const rev = Number(stored.rev) || 0;
        if (typeof baseRev === "number" && baseRev !== rev) {
            return { stale: true, rev };
        }
        const nextRem = Array.isArray(reminderTimes) ? cleanTimes(reminderTimes) : cleanTimes(stored.reminderTimes);
        const nextMed = Array.isArray(medTimes) ? cleanTimes(medTimes) : cleanTimes(stored.medTimes);
        const nextRev = rev + 1;
        await this.ctx.storage.put({ devices, reminderTimes: nextRem, medTimes: nextMed, rev: nextRev });

        let pruned = false;
        await Promise.all(Object.entries(devices).map(async ([devId, prefs]) => {
            const devTimes = mergeDeviceTimes(prefs, nextRem, nextMed);
            const r = await this.env.DEVICES.get(this.env.DEVICES.idFromName(devId)).updateTimes(devTimes, nextRev).catch(() => null);
            if (r?.missing) {
                delete devices[devId];
                pruned = true;
            }
        }));
        if (pruned) await this.ctx.storage.put("devices", devices);
        return { ok: true, rev: nextRev, devices: Object.keys(devices).length };
    }

    async userRemoveDevice(deviceId) {
        const devices = { ...((await this.ctx.storage.get("devices")) || {}) };
        if (deviceId in devices) {
            delete devices[deviceId];
            await this.ctx.storage.put("devices", devices);
        }
        await this.env.DEVICES.get(this.env.DEVICES.idFromName(deviceId)).forget();
    }

    async userDropMissing(deviceId) {
        const devices = { ...((await this.ctx.storage.get("devices")) || {}) };
        if (deviceId in devices) {
            delete devices[deviceId];
            await this.ctx.storage.put("devices", devices);
        }
    }

    async userClearAll(extraDeviceId) {
        const devices = (await this.ctx.storage.get("devices")) || {};
        const ids = new Set(Object.keys(devices));
        if (extraDeviceId) ids.add(extraDeviceId);
        await Promise.all([...ids].map(id => this.env.DEVICES.get(this.env.DEVICES.idFromName(id)).forget().catch(() => {})));
        await this.ctx.storage.deleteAll();
    }
}
