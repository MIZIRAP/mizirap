# MIZIRAP bildirim servisi

Uygulama kapalıyken hatırlatıcı ve ilaç bildirimlerini gönderir. Cloudflare'in ücretsiz planında çalışır.

- Servis yalnızca cihazın bildirim adresini ve bildirim saatlerini saklar. Hatırlatıcı ve ilaç adları telefonda kalır.
- Gönderim anahtarını servis ilk istekte kendisi üretir; elle anahtar girmek gerekmez.

## Kurulum

1. [Cloudflare'e kur](https://deploy.workers.cloudflare.com/?url=https://github.com/MIZIRAP/mizirap/tree/main/push-worker)
2. Verilen `https://mizirap-push.<ad>.workers.dev` adresini `push.js` içindeki `PUSH_URL` değerine yaz.
