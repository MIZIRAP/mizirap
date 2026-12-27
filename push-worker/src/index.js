// MIZIRAP bildirim servisi (Cloudflare Workers).
// Yalnızca cihazın bildirim adresini ve bildirim SAATLERİNİ bilir; hatırlatıcı ya da ilaç adı buraya hiç gelmez.
// Saati gelince cihaza boş bir "uyan" iletisi gönderir, metni telefondaki servis çalışanı kendi kaydından yazar (sw.js).
import { DurableObject } from "cloudflare:workers";

const MAX_TIMES = 1000;
const HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];
const enc = new TextEncoder();
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const hex = (bytes) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");

export default {
    async fetch(request, env) {
        const cors = { "access-control-allow-origin": env.ORIGIN, "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, PUT, DELETE", "vary": "origin" };
        const reply = (body, status = 200) => Response.json(body, { status, headers: cors });
        if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
        try {
            const { pathname } = new URL(request.url);
            if (pathname === "/key" && request.method === "GET") return reply({ key: await keys(env).publicKey() });
            if (pathname !== "/device" || !["PUT", "DELETE"].includes(request.method)) return reply({ error: "Yok" }, 404);

            const uid = await userOf(request, env);
            if (!uid) return reply({ error: "Giriş gerekli" }, 401);
            const text = await request.text();
            if (text.length > 40_000) return reply({ error: "Çok büyük" }, 413);
            const { endpoint, times } = JSON.parse(text);
            if (!allowed(endpoint, env)) return reply({ error: "Bildirim adresi geçersiz" }, 400);
            // Aynı cihaz adresi hesaba bağlıdır; başkası onun planına dokunamaz
            const device = env.DEVICES.get(env.DEVICES.idFromName(hex(await crypto.subtle.digest("SHA-256", enc.encode(`${uid}|${endpoint}`)))));
            if (request.method === "DELETE") { await device.forget(); return reply({ ok: true }); }
            const now = Date.now();
            const list = [...new Set((Array.isArray(times) ? times : []).map(Number).filter(t => t > now && t < now + 40 * 86_400_000))].sort((a, b) => a - b).slice(0, MAX_TIMES);
            await device.plan(endpoint, list);
            return reply({ ok: true, count: list.length });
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
        return (url.protocol === "https:" && HOSTS.some(h => h.test(url.hostname))) || Boolean(env.TEST_PUSH && url.origin === env.TEST_PUSH);
    } catch { return false; }
}

// ---------- Firebase oturumu ----------
let certs = null;       // { at, keys }
async function userOf(request, env) {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
    if (env.TEST_TOKEN && token === env.TEST_TOKEN) return "test";
    const [head, body, sign] = token.split(".");
    if (!sign) return null;
    try {
        const { kid, alg } = JSON.parse(new TextDecoder().decode(fromB64url(head)));
        const claims = JSON.parse(new TextDecoder().decode(fromB64url(body)));
        const now = Date.now() / 1000;
        if (alg !== "RS256" || claims.aud !== env.PROJECT_ID || claims.iss !== `https://securetoken.google.com/${env.PROJECT_ID}` || !(claims.exp > now) || !(claims.iat <= now + 60) || !claims.sub) return null;
        if (claims.email_verified !== true && claims.firebase?.sign_in_provider !== "anonymous") return null;
        if (!certs || Date.now() - certs.at > 3_600_000 || !certs.keys.some(k => k.kid === kid)) {
            certs = { at: Date.now(), keys: (await (await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")).json()).keys };
        }
        const jwk = certs.keys.find(k => k.kid === kid);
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

// ---------- Cihaz: saatlerini tutar, sıradaki saatte uyanır ----------
export class Device extends DurableObject {
    async plan(endpoint, times) {
        await this.ctx.storage.put({ endpoint, times });
        if (times.length) await this.ctx.storage.setAlarm(times[0]);
        else await this.ctx.storage.deleteAlarm();
    }
    async forget() {
        await this.ctx.storage.deleteAlarm();
        await this.ctx.storage.deleteAll();
    }
    async alarm() {
        const { endpoint, times = [] } = Object.fromEntries(await this.ctx.storage.get(["endpoint", "times"]));
        if (!endpoint) return;
        const res = await fetch(endpoint, { method: "POST", headers: { authorization: await keys(this.env).authorization(new URL(endpoint).origin), ttl: "3600", urgency: "high" } });
        if (res.status === 404 || res.status === 410) return this.forget();       // cihaz aboneliği kapatmış
        if (!res.ok && (res.status === 429 || res.status >= 500)) throw new Error(`Gönderilemedi: ${res.status}`);     // Cloudflare yeniden dener
        if (!res.ok) console.error("Gönderilemedi", res.status, await res.text());
        const rest = times.filter(t => t > Date.now());
        await this.ctx.storage.put("times", rest);
        if (rest.length) await this.ctx.storage.setAlarm(rest[0]);
    }
}
