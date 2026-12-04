# Checklist Deployment Staging, HTTPS & Loader Naura Hoshino V2

Panduan singkat ini menyiapkan uji terisolasi untuk `loader.js`, pengaktifan HTTPS reverse proxy untuk login Discord dashboard, dan pengujian runtime Prolog VN tanpa menyentuh database produksi.

## 1. Verifikasi Autentikasi Fetch & Loader Staging

- Jalankan verifikasi unit autentikasi remote Git di lingkungan terisolasi:
  ```bash
  node scripts/run-isolated-tests.js test/gitUpdateAuth.test.js
  ```
- Saat memperbarui `loader.js` (terkecuali di `.gitignore`) ke panel/staging:
  1. Salin `loader.js` baru secara terpisah ke direktori hosting uji (jangan langsung menimpa produksi sebelum uji boot lolos).
  2. Pastikan remote repository (`git remote -v`) tidak pernah menyimpan kredensial atau PAT pada URL.
  3. Verifikasi log startup tidak mencetak token saat `git fetch` berjalan.
  4. Uji siklus boot penuh lalu rollback commit sebelum kembali ke produksi.

## 2. Pengaktifan HTTPS Reverse Proxy Dashboard (OAuth Discord)

Dashboard saat ini mendukung mode HTTP langsung (`IP:port`) maupun reverse proxy TLS tanpa memutus konfigurasi yang sudah ada:

1. Siapkan terminasi TLS di reverse proxy pilihan (`Nginx`, `Caddy`, atau `Cloudflare Tunnel`) menuju `DASHBOARD_HOST:DASHBOARD_PORT`.
2. Pastikan proxy meneruskan header standar:
   - `X-Forwarded-Proto: https`
   - `X-Forwarded-For`
   - `Host`
3. Perbarui `.env` dashboard saat berpindah ke domain HTTPS:
   ```env
   TRUST_PROXY="1"
   HTTPS_REDIRECT="true"
   DASHBOARD_ORIGIN="https://domain-anda.example"
   DISCORD_CALLBACK_URL="https://domain-anda.example/auth/discord/callback"
   ```
   _(Di mode `NODE_ENV=production`, pastikan `SESSION_SECRET` terisi minimal 32 karakter; Express memakai `RedisSessionStore` dan cookie `naura.sid` otomatis memakai atribut `HttpOnly`, `SameSite=Lax`, serta `Secure` saat proxy mengirim `X-Forwarded-Proto: https`.)_
4. Daftarkan `DISCORD_CALLBACK_URL` baru di Discord Developer Portal (`OAuth2 -> Redirects`), misalnya `https://domain-anda.example/auth/discord/callback`.

### Contoh Konfigurasi Ingress (Pilih Salah Satu)

- **Opsi A: Cloudflare Tunnel (`cloudflared`, cocok untuk Pterodactyl/Meowlix tanpa membuka port ekstra)**
  1. Buat tunnel di Cloudflare Zero Trust (`cloudflared tunnel create naura-dashboard`), lalu buat `config.yml`:

     ```yaml
     tunnel: <TUNNEL_ID>
     credentials-file: /etc/cloudflared/<TUNNEL_ID>.json

     ingress:
       - hostname: dashboard.domain-anda.example
         service: http://127.0.0.1:3060
       - service: http_status:404
     ```

  2. Cloudflare Tunnel otomatis menyediakan terminasi HTTPS/WSS (Socket.IO) serta meneruskan `X-Forwarded-Proto: https` dan `Host` asli ke `127.0.0.1:3060`.

- **Opsi B: Caddy Reverse Proxy (VPS dengan TLS Let's Encrypt otomatis)**
  ```caddyfile
  dashboard.domain-anda.example {
      reverse_proxy 127.0.0.1:3060
  }
  ```
  Caddy otomatis mengurus sertifikat TLS, dukungan WebSocket (`/socket.io/`), serta header `X-Forwarded-Proto` dan `X-Forwarded-For`.

### Verifikasi Cepat Setelah Ingress Aktif

```bash
curl -I https://dashboard.domain-anda.example/api/health
curl -I https://dashboard.domain-anda.example/auth/discord
```

Pastikan `/api/health` mengembalikan `200 OK` dengan header `strict-transport-security`, dan `/auth/discord` mengembalikan `302` ke `https://discord.com/api/oauth2/authorize?...` disertai cookie `Set-Cookie: naura.sid=...; Path=/; HttpOnly; Secure; SameSite=Lax`.

5. Uji login Discord, `/auth/status`, WebSocket Socket.IO, dan `/auth/logout` (pastikan header `Set-Cookie` logout mempertahankan `HttpOnly; SameSite=Lax; Secure`).
6. Untuk kembali ke akses `IP:port` HTTP darurat, cukup set `TRUST_PROXY="false"` dan `HTTPS_REDIRECT="false"`.

## 3. Verifikasi Runtime Prolog VN & Rollback Staging

1. Gunakan proyek Supabase staging (`STORY_STAGING_PROJECT_ID="pzwuextkmfqphxzckvfz"`) dan **bukan** ID produksi (`ceqkjzvrxyifxzgxtkig`).
2. Aktifkan mode isolasi prolog:
   ```env
   PROLOGUE_STAGING_MODE="true"
   DEPLOY_GUILD_ONLY="true"
   ```
3. Jalankan smoke remote staging & verifikasi cleanup:
   ```bash
   STORY_REMOTE_STAGING_TEST=true node scripts/run-isolated-story-tests.js --staging-remote
   ```
4. Pada Node hosting yang tidak memiliki binary native `sqlite3`, verifikasi via shim bawaan:
   ```bash
   NODE_OPTIONS="--require ./scripts/sqlite3-node-builtin-shim.js" node scripts/run-isolated-story-tests.js
   ```
5. Uji visual `/survival profile story` di guild uji, verifikasi rollback command guild, lalu bersihkan artefak uji lewat `node scripts/cleanup-story-hosted-artifacts.js` (dry-run terlebih dahulu sebelum `--apply`).
