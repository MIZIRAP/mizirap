# MIZIRAP bildirim servisi

Uygulama kapalıyken hatırlatıcı ve ilaç bildirimlerini gönderir. Cloudflare'in ücretsiz planında çalışır.

- Servis yalnızca cihazın bildirim adresini ve bildirim saatlerini saklar. Hatırlatıcı ve ilaç adları telefonda kalır.
- Gönderim anahtarını servis ilk istekte kendisi üretir; elle anahtar girmek gerekmez.

## Kurulum

Ayar dosyası depo kökündeki `wrangler.jsonc`'dir; site dosyaları Cloudflare'e yüklenmez. Depo Cloudflare Workers'a bağlıdır,
`main` dalına gönderilen her değişiklikte servis yeniden kurulur (bildirim anahtarı ve planlar korunur).

Servisin `https://mizirap.<ad>.workers.dev` adresi `push.js` içindeki `PUSH_URL` değeridir.
