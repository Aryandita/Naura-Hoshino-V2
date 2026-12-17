# Ringkasan Audit Repository Naura Hoshino V2

Tanggal: 7 Desember 2026. HEAD saat audit: `6fcf7dc7` (`fix(core): avoid webhook fetch/defer stalls and pass banner files to ContainerV2`).
Metode: audit read-only statik (baca `AGENTS.md`, `RULES.md`, `PRD.md`, `package.json`, `TODO.md`, workflow CI, konfigurasi ESLint, skrip QA/drift/secret, serta grep pola terlarang di `src/`, `plugin/`, `dashboard/`). Tidak ada file kode yang diubah untuk audit ini, tidak ada test/lint yang dijalankan sebagai bagian audit, dan isi `.env`/`cookies.txt` tidak dibaca.
Plan detail: `.kilo/plans/1796605942435-repository-audit-findings.md`.

## Keputusan pemilik terkait audit ini

1. Scope sprint implementasi pertama: verifikasi dulu (Fase 0 + 1 di bawah), tanpa perubahan kode produksi.
2. HTTPS dashboard: ditunda, risiko dicatat diterima. Cookie sesi tetap `secure: "auto"` di atas HTTP sampai topologi dipilih pemilik. Item H4 tidak ditutup; dicatat sebagai risiko yang disadari.

## Batasan yang masih terbuka

- Runtime belum terverifikasi pada HEAD ini: `npm run lint`, `format:check`, `npm test`, `npm run qa`, `npm audit`, boot bot, dashboard live, Lavalink live. Klaim QA hijau di `TODO.md` (9/9 tahap, sekitar 2.100 tes lulus per 25 November 2026) belum diulang.
- Skill loader lokal gagal karena `rg.exe` tidak ditemukan, sehingga pencarian memakai tool grep bawaan.
- `git ls-files --others --cached` timeout 120 detik karena pohon `.agents/skills/video-demo/` berisi rantai `node_modules`/`video-demo` yang sangat dalam (peringatan Filename too long).

## Yang sudah sehat (terverifikasi statik)

1. Secret tidak ter-track: `.env`, `cookies.txt`, `data.db`, `naura_fallback.sqlite`, `prod-ca-2021.crt`, `message.txt` tidak masuk git; hanya `loader.js` yang ter-track dari daftar sensitif yang diperiksa. `.gitignore` menutup `.env*` (kecuali `.env.example`), `*.crt`, `*.pem`, `*.sqlite*`, cookies, `.cache/`, `backups/`.
2. `process.env.*` langsung terpusat di `src/config/env.js` dan `src/config/prologueStagingIsolation.js`; sisanya file test dan `dashboard/vite.config.mjs` (build tooling).
3. `ephemeral: true` dan `global.client` tidak ditemukan di kode produksi `src/`/`plugin/`; hanya sebagai larangan di README.
4. `UserProfile.update()` / `UserSurvival.update()` langsung hanya di `src/managers/cacheManager.js:1800` (gateway sah) plus komentar.
5. `require("@napi-rs/canvas")` hanya di `src/canvas/canvasRuntime.js:96`.
6. `.save()` Sequelize telanjang tidak ditemukan (hasil grep adalah `ctx.save()` Canvas). `eval`/`new Function` JS tidak ada di produksi; `client.eval` yang muncul adalah Redis Lua yang sah.
7. `rejectUnauthorized: false` tidak ditemukan di `src/`.
8. Webhook aman secara pola: `dashboard/routes/webhooks.js` menolak token kosong dengan HTTP 503 dan token salah dengan 401 lewat `passesToken` + `httpGuard.verifyToken` (hash + `timingSafeEqual`), termasuk `WEBHOOK_AUTH_VOTE`; `donationWebhooks.js` memverifikasi HMAC Saweria/Trakteer secara konstanta-waktu. Rate limit webhook 30/menit terpasang. Endpoint vote memvalidasi format user ID 17-20 digit dan mengabaikan `type: "test"`.
9. Domain contracts (`economyContract`, `survivalContract`, `musicContract`) memakai `Object.freeze` luas pada return publik.
10. Tidak ada `ALTER TABLE` atau `sync({alter})` di `src/models/`; migrasi terpusat di `src/managers/dbMigrator.js` (sampai v57 menurut `AGENTS.md`).
11. Sesi dashboard memakai `RedisSessionStore` sebagai default (`dashboard/server.js:447`), cookie `httpOnly`, `sameSite: lax`, `secure: "auto"`, CSRF untuk mutasi bercookie, dan rate limiting bertingkat. Endpoint sensitif umumnya memakai `requireApiLogin`/`requireOwner`.
12. CI `.github/workflows/ci.yml`: Node 24, `permissions: contents: read`, concurrency cancel-in-progress, job format+lint, QA 9 tahap, build dashboard, dan Playwright Chromium. Dependabot aktif mingguan untuk npm (dengan pengecualian `discord.js >= 15`) dan bulanan untuk GitHub Actions.
13. Versi SSOT konsisten: `package.json`, `RULES.md`, dan keputusan arsitektur di `TODO.md` sama-sama 2.5.0.

## Temuan prioritas tinggi

### H1. Plugin masih mengakses model langsung (bypass cacheManager)

Aturan: `plugin/` hanya memvalidasi input dan memanggil service/manager/contract. Kenyataan:

- `UserSurvival.findOrCreate` langsung di 14 titik subcommand survival/arcade, termasuk `plugin/survival/subcommands/start.js:52`, `rest.js:112`, `travel.js:440`, `study.js:69`, `siege.js:52`, `dungeon.js:75`, `duel.js:105,108`, `craft.js:301`, `collect.js:238`, `pet.js:145`, `npc.js:68`, `house.js:66`, `federation.js:48`, `plugin/arcade/subcommands/duel.js:36`.
- Query model lain: `plugin/card/card.js:1060` (`UserSurvival.findOne`), `plugin/arcade/subcommands/leaderboard.js:37` dan `plugin/utility/reputation.js:78,180` (`UserProfile.findAll`), `plugin/utility/cosmetic.js:230` (`UserCosmetic.update`), `plugin/utility/minecraft.js:899` dan `plugin/ai/subcommands/chat.js:84` (`GuildSettings.findOrCreate`).
- Raw SQL: `plugin/core/subcommands/ping.js:198` `sequelize.query("SELECT 1")`.

Risiko: baris dibuat di luar cache sehingga operasi cache berikutnya bisa bertabrakan atau menimpa. Perbaikan harus per domain dengan tes, bukan sapuan massal.

### H2. Dashboard: model langsung, pola campuran, dan read-modify-write

- Route meng-require model langsung: `dashboard/routes/webhooks.js:31` (`UserProfile`, hanya diekspor untuk REPL di baris 216, bukan dipakai rute), `warRoom.js:7` (`ClanTerritory`), `tickets.js:13` (`UserTicket` + `TicketTranscript`), `user.js` (`ServerTreasury`, `UserNPC`, `UserAchievement`, `GameItem`).
- `dashboard/routes/user.js:981,991,1012` menulis lewat `cacheManager.updateUserProfile` untuk field `language` dan `notification_prefs` (bukan kolom counter/JSON terlarang). Catatan: `notification_prefs` dibaca dari `getUserProfile` lalu ditulis kembali utuh (read-modify-write); dua perubahan pengaturan berurutan dari tab berbeda bisa saling menimpa. Risiko rendah-sedang, layak diganti `mutateUserProfileJson`.
- `dashboard/utils/voteRewards.js:38-39` membaca `rpg_state` dari instance model `findOrCreate` untuk menghitung cooldown/streak, baru kemudian menulis lewat `mutateUserSurvivalJson` (baris 137) dan `currency.reward` dengan objek `{ survival }` yang sama (baris 163-168). Bila cache memuat versi lebih baru, perhitungan cooldown/streak/vote_total bisa berbasis data basi dan dua webhook vote berurutan dapat menghitung dari state sama. Ini temuan read-modify-write nyata pada jalur ekonomi kecil.
- Positif: endpoint sensitif umumnya memakai `requireApiLogin`/`requireOwner` dari `dashboard/middleware/auth.js` (admin flush-cache dan backup sudah `requireOwner`).

### H3. Guardrail kritis masih level warn; drift scanner tidak menjangkau dashboard

- `eslint.config.js:82-98` sengaja menetapkan aturan data kritis (update kolom JSON/counter absolut, `UserProfile.update` langsung, `.save()` telanjang, `setBalance`, `global.client`, require canvas langsung, `ephemeral: true`) sebagai `warn` karena pemanggil lama belum diaudit. Lint hijau bukan bukti patuh.
- `scripts/verify-drift.js` hanya memindai `src` dan `plugin`; dashboard sengaja di luar cakupan (komentar baris 107-108), dan banyak aturan melewati file test. Scanner berbasis string per baris juga rawan false-negative.

### H4. HTTPS dashboard belum cutover - risiko diterima pemilik

Item di `TODO.md` baris 13 dan 37 masih terbuka. Cookie sesi memakai `secure: "auto"` (`dashboard/server.js:454`), sehingga di hosting HTTP langsung sesi berjalan tanpa flag Secure. Keputusan pemilik 7 Desember 2026: ditunda, risiko dicatat diterima. Plan tidak menutup item ini; sprint verifikasi tidak mengubah topologi. Ditinjau kembali bila pemilik memilih domain/tunnel dan mengizinkan Redirect URL Discord diubah.

### H5. Workflow AI eksternal tidak terpin dan berjalan pada PR dengan permission tulis

- `.github/workflows/strix.yml:33-39`: `strix-agent` dipasang versi terbaru dari PyPI dengan komentar TODO(pin). Trigger `pull_request` dengan permission `pull-requests: write` dan `security-events: write`.
- `.github/workflows/open-code-review.yml:27-32`: pola sama untuk `@alibaba-group/open-code-review@latest`, trigger `pull_request`, permission `pull-requests: write`, secret LLM bila terkonfigurasi.
- Keduanya keluar sukses (exit 0) bila secret kosong, sehingga pada PR fork tampak hijau tanpa audit. Dependabot tidak menjangkau kedua alat ini karena bukan dependensi `package.json`.
- Mitigasi yang sudah ada: GitHub Actions dipin ke major tag dan Dependabot bulanan memperbaruinya; pin SHA penuh belum diterapkan di workflow mana pun (`ci.yml` juga `@v4`).

### H6. Working tree kotor tanpa diff

`git status --short` menampilkan `M src/interactions/router/interactionGuards.js` dan `M src/interactions/wave4bGroupA.test.js`, tetapi `git diff --stat` dan `git diff --numstat` kosong. Dugaan line-ending/filemode. Harus diselesaikan sebelum sprint perbaikan pertama agar tidak membawa perubahan semu ke commit.

### H7. Artefak lokal sensitif dan pohon node_modules raksasa

- File lokal di root: `.env`, `.env ALPHA`, `cookies.txt`, `data.db`, `naura_fallback.sqlite`, `prod-ca-2021.crt`, `message.txt`. Sudah di-ignore dan tidak ter-track, tetap berisiko saat folder dibagikan manual.
- `.agents/skills/video-demo/` berisi rantai `node_modules`/`video-demo` sangat dalam yang membuat beberapa perintah git timeout dan ratusan peringatan Filename too long.
- `loader.js` (738 baris, ter-track) mengeksekusi operasi git. `PROTECTED_FILES` hanya `.env` plus path CA (baris 33, 64-71). Perilaku terhadap `cookies.txt`, sqlite fallback, dan `.env ALPHA` saat update hosting perlu dibuktikan.

### H8. Vitest tidak terdaftar sebagai dependensi

`package.json` devDependencies hanya berisi `@playwright/test`, `@vitejs/plugin-legacy`, `eslint`, `prettier`, `vite`. Tidak ada `vitest`, padahal script `test:watch` dan `test:coverage` memanggil `vitest`, dan `vitest.config.js` menargetkan `dashboard/tests/**` dengan jsdom. Akibatnya perintah tersebut gagal pada install bersih. Sementara `scripts/run-isolated-tests.js` juga menyertakan pola `dashboard/**/*.test.js`, sehingga file `dashboard/tests` berpotensi terambil runner Node sekaligus. CI tidak menjalankan job Vitest khusus. Perlu keputusan: daftarkan vitest dan jalankan di CI terpisah, atau nyatakan runner Node sebagai satu-satunya jalur dan rapikan konfigurasi.

## Temuan prioritas sedang

### M1. Drift dokumentasi dan backlog

- `TODO.md:5` merujuk `docs/repository-audit-2026-11-25.md` yang tidak lagi ditemukan (link rusak).
- `TODO.md` memuat belasan item November belum dicentang (antara lain baris 47, 48, 80, 84, 85, 87, 89, 93-95, 135-142) yang sebagian sudah tertimpa update Desember pada file yang sama.
- Kontradiksi `loader.js`: `TODO.md` menyebut loader dikecualikan dari Git, sedangkan `.gitignore:87` dan status ter-track menunjukkan loader memang dilacak karena CMD_RUN hosting memanggilnya.
- Komentar basi terkonfirmasi: `src/config/clientOptions.js:18-20` menyatakan `src/events/presenceUpdate.js` adalah dead code, tetapi direktori `src/events/` tidak memuat file tersebut dan grep tidak menemukan referensi handler presence. Intent `GuildPresences` memang nonaktif, jadi yang tersisa hanya komentar keliru untuk diluruskan.
- Komentar header `src/managers/dbMigrator.js:10-13` terduplikasi dan tidak selesai ("Tabel catatan migrasi." dua kali), tanda merge comment yang belum dirapikan.

### M2. Modul kritis besar tanpa anggaran ukuran

`src/managers/dbMigrator.js` 1319 baris, `dashboard/server.js` 1065 baris, `loader.js` 738 baris, `src/events/ready/presenceRotation.js` 423 baris. Aturan `max-lines` 400 di ESLint hanya berlaku untuk interaction router.

### M3. Freeze kontrak bersifat dangkal

`Object.freeze` di kontrak bersifat dangkal. Aman hanya bila objek/array bersarang disalin dulu (sebagian sudah, misalnya `Object.freeze([...inv])` di `survivalContract.js:346`). Return yang memuat referensi objek cache langsung perlu diaudit per fungsi.

### M4. Celah CI

- `test:visual` (Playwright proyek `visual-regression`) tidak ada job CI-nya; CI hanya menjalankan `--project=chromium`. Proyek Firefox, WebKit, Mobile Chrome, dan Mobile Safari juga tidak berjalan di CI.
- `dashboard/src/css/tokens.generated.css` hasil `tokens:generate` ter-track di git, tetapi CI menjalankan `npm run build` tanpa langkah perbandingan (`git diff --exit-code`). Token basi bisa lolos CI.
- QA tahap locale secara eksplisit membandingkan `id.json` vs `en.json`; `es.json` dan `ja.json` tidak ikut paritas strict.
- Job lint terpisah menduplikasi tahap 1 `npm run qa`. Bukan bug, hanya waktu CI.

### M5. Permukaan dependensi besar

52 dependensi produksi, termasuk tiga klien database (PostgreSQL/Sequelize/pg/Supabase, MongoDB/Mongoose, SQLite3), `mongoose` terpin eksak 9.13.2 saat mayoritas caret, `allowScripts` untuk delapan paket, dan banyak `overrides`. Konsisten dengan arsitektur polyglot yang didokumentasikan, tetapi pagar utamanya hanya `npm audit --audit-level=high` di CI dan Dependabot mingguan.

## Temuan prioritas rendah

- `plugin/core/subcommands/ping.js:198` raw SQL `SELECT 1` untuk ping DB. Dampak minimal; cukup dipindah ke health check manager.
- `src/config/clientOptions.js:48-49` mencatat `ReactionUserManager` belum dibatasi karena handler reaksi belum diaudit. Utang audit cache yang dinyatakan terbuka.
- Import `UserProfile` di `dashboard/routes/webhooks.js:31` hanya diekspor untuk REPL manual (baris 216). Bersih secara keamanan, tetapi menambah permukaan require model di file webhook.

## Keputusan pemilik yang masih dibutuhkan

1. Nasib Strix dan OpenCodeReview: dipin eksak dan tetap otomatis pada PR dengan permission tulis yang dibatasi, atau manual terjadwal saja.
2. Runner tes dashboard: daftarkan Vitest resmi di CI, atau satukan ke runner Node terisolasi.
3. `presenceUpdate`: cukup luruskan komentar (file sudah tidak ada), atau intent presence memang direncanakan diaktifkan kembali.
4. Lima keputusan desain Story Bible yang masih menggantung di `TODO.md:36` (peran BA, tujuan akhir pemain, format Bab 5, toponimi, aktivasi romansa dewasa). Di luar audit kode ini.

Sudah diputuskan: sprint pertama hanya Fase 0 + 1 (verifikasi); HTTPS dashboard ditunda sebagai risiko diterima.

## Rencana perbaikan sesudah audit

Keputusan pemilik: mulai dari verifikasi, bukan perubahan kode.

- Fase 0 (bekukan bukti): catat HEAD dan branch, selesaikan working tree kotor tanpa diff (H6), bersihkan pohon nested `.agents/skills/video-demo`, inventaris file sensitif lokal tanpa membaca isinya.
- Fase 1 (gerbang verifikasi berurutan): `format:check`, `lint` (hitung warning per aturan), em dash, locale strict, version parity, requires, inline scripts, secrets, drift, `npm test`, `npm run qa`, `npm audit --audit-level=high`. Laporkan per tahap; jangan klaim hijau bila timeout. Termasuk buktikan kegagalan Vitest tidak terdaftar (H8).
- Fase 2 (inventarisasi): daftar lengkap akses model di `plugin/` dan `dashboard/` per file/baris, klasifikasi sah vs bypass, audit return kontrak untuk referensi cache, audit alur `voteRewards` dan prefs.
- Fase 3 (migrasi per domain): vote rewards dashboard disatukan ke jalur cacheManager, survival dulu (`findOrCreate` ke jalur cacheManager/service), lalu leaderboard/reputation/card, `GuildSettings` ke `guildSettingsService`, ping ke health check manager, dashboard prefs ke `mutateUserProfileJson`. Naikkan aturan ESLint dari warn ke error per aturan setelah bersih.
- Fase 4 (keamanan): pin Strix/OpenCodeReview atau batasi triggernya (sesuai keputusan pemilik); buktikan perilaku loader terhadap file lokal; putuskan Vitest; HTTPS tetap ditunda sebagai risiko diterima sampai pemilik memilih topologi.
- Fase 5 (dokumentasi): perbaiki link audit lama, selaraskan status `loader.js`, luruskan komentar presence, tutup item TODO yang sudah tertimpa bukti, rapikan komentar `dbMigrator.js`.
- Fase 6 (CI): putuskan visual regression dan proyek browser non-Chromium di CI; tambahkan pemeriksaan drift `tokens.generated.css`; putuskan nasib Vitest (H8).

Validasi akhir: Fase 1 hijau penuh sebelum Fase 3; tiap domain yang dimigrasi punya tes terarah jalur cache/contract; warning `no-restricted-syntax` nol untuk aturan yang sudah dinaikkan; working tree bersih sebelum commit sprint perbaikan.

## Status Tindak Lanjut (17 Desember 2026)

- **Pemulihan Produksi & Bug Kritis:** Akar masalah `daily_streak` terhapus cron 04:00 (`pruneStaleCooldowns` di `src/managers/cronManager.js`), loop decay vital akibat pembaruan `updatedAt` cron (`silent: true` di `cacheManager.js` + `survivalVitalDecay.js` + `survivalVitals.js`), serta log/invalidasi `consume.js` selesai diperbaiki dan data Supabase produksi terdampak sudah dipulihkan.
- **H1 (Plugin Model Boundary): Selesai.** Seluruh 15 pemanggilan langsung `UserSurvival.findOrCreate`/`findOne` di `plugin/` dialihkan ke `cacheManager.getUserSurvival`; `GuildSettings` ke `guildSettingsService`; leaderboard & reputasi ke `leaderboardService`; `SELECT 1` ping ke `dbManager.pingDatabase`.
- **H2 (Dashboard RMW & Model Access): Selesai.** `dashboard/utils/voteRewards.js` dimigrasikan ke `cacheManager.withLock` + `mutateUserSurvivalJson` dan `dashboard/routes/user.js` ke `mutateUserProfileJson`.
- **H3 (Guardrail ESLint & Drift Dashboard): Selesai.** `no-restricted-syntax` pada `eslint.config.js` dinaikkan dari `warn` ke `error` dengan nol warning/error tersisa; `scripts/verify-drift.js` diperluas mencakup `dashboard/routes`, `dashboard/middleware`, `dashboard/utils`, `dashboard/services`, `dashboard/sockets`, dan `dashboard/server.js`.
- **H4 (HTTPS Dashboard): Ditunda.** Tetap dicatat sebagai risiko yang diterima pemilik hingga domain/tunnel dipilih.
- **H5 (Workflow AI Eksternal): Selesai.** `.github/workflows/strix.yml` dan `.github/workflows/open-code-review.yml` dibatasi hanya `workflow_dispatch` manual dengan `permissions: contents: read`.
- **H6 (Working Tree Kotor Tanpa Diff): Selesai.** Worktree dibersihkan dan perubahan yang tertunda dipisahkan ke commit atomik.
- **H8 (Vitest Tidak Terdaftar): Selesai.** Skrip/konfigurasi Vitest yang gagal di install bersih dihapus (`vitest.config.js`, `dashboard/tests/setup.js`, `dashboard/tests/components/naura-card.spec.js`), sehingga seluruh unit test terstandarisasi pada runner `node:test` terisolasi dan E2E pada Playwright.
- **M1 & M4 & Advisori Vite: Selesai.** Komentar basi di `src/config/clientOptions.js` dan `src/managers/dbMigrator.js` dibersihkan; tautan & catatan `TODO.md` diselaraskan; `scripts/generate-css-tokens.js` dibuat idempoten dengan Prettier dan dijaga via `git diff --exit-code` di `.github/workflows/ci.yml`; Vite diperbarui ke `6.4.6` (`npm audit --audit-level=high` exit 0).
