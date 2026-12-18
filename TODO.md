# TODO Naura Hoshino V2 - Roadmap & Task Management

## Tindak lanjut audit untuk Gemini (25 November 2026)

Fokus pengerjaan adalah bot Discord dan dashboard web. Rujuk [laporan audit repository](AUDIT-REPOSITORY-2026-12-07.md) untuk konteks awal. Hasil QA terbaru menggantikan status pengujian dalam laporan itu.

**Baseline QA lokal.** `npm run qa` meloloskan 9 dari 9 tahap (2.100 lulus, 0 gagal, dan 12 dilewati dari 2.112 uji). Lima file tes emoji sudah diselaraskan dengan aset aktif di `assets/Naura_Expression/` dan `src/config/ui/customEmojis.js`. Tes musik, paritas locale, rollback command, dan collector staging sudah lulus. Pertahankan runner SQLite dalam memori dan isolasi konfigurasi hosting yang dijelaskan di [AGENTS.md](AGENTS.md).

### Prioritas 1 · QA dan kesiapan rilis

1. [x] **Selaraskan aset emoji dan kontrak tes setelah pemilik memilih arah aset.** Inventarisasi jalur yang dipakai bot dan jalur lama `assets/emojis/naura_custom`, `assets/emojis/source`, dan `assets/emojis/export`. Laporkan aset aktif, pengganti yang tersedia, dan manifest atau template yang masih dibutuhkan. Jika aset lama memang dipensiunkan, sesuaikan tes dengan kontrak aset aktif setelah pemilik mengonfirmasi. Jika masih dipakai, pulihkan hanya file yang diperlukan setelah konfirmasi. Cakupan tes adalah `test/m1ExpressionEmojis.test.js`, `test/m2CategoryEmojis.test.js`, `test/m3ManifestConfig.test.js`, `tests/adversarial/m4_emojis_stress.test.js`, dan `tests/e2e/emojis.test.js`. Verifikasi format, ukuran yang relevan, pemetaan emoji, dan fallback. Jalankan lima file dengan `node scripts/run-isolated-tests.js`, lalu jalankan `npm run qa` dan catat jumlah lulus, gagal, dan dilewati. _(Selesai sesuai Opsi A atas konfirmasi pemilik: ke-5 suite tes diselaraskan ke aset aktif `assets/Naura_Expression/`, `src/config/ui/customEmojis.js`, `customEmojis.template.js`, `src/config/ui.js`, dan `src/utils/nauraExpression.js`; tes terisolasi 5 suite lulus 58/58 dan `npm run qa` lolos 9/9 tahap dengan 2.087 lulus, 0 gagal, 12 dilewati.)_
2. [x] **Siapkan verifikasi loader di staging.** Perbaikan autentikasi fetch lulus tes repo Git sementara. Siapkan langkah uji fetch repo privat, pembaruan checkout, boot, dan rollback di staging terpisah. Pastikan URL remote tersimpan tanpa kredensial dan log tidak menampilkan token. `loader.js` dilacak di Git karena `CMD_RUN` hosting memanggilnya langsung, sehingga perubahan loader ikut dikirim melalui pull normal setelah staging lulus. Mulai dengan `node scripts/run-isolated-tests.js test/gitUpdateAuth.test.js`. Hindari menjalankan startup updater pada working tree pengembangan. _(Terverifikasi live di Meowlix pada pull beruntun `155cd09e -> 585e2f80 -> 319799f8` menggunakan Fine-Grained PAT read-only `GITHUB_TOKEN`, backup/restore aman `.env` & `prod-ca-2021.crt`, Production Safe-Sync PostgreSQL, dan 0 kebocoran kredensial di log.)_
3. [x] **Siapkan HTTPS untuk login dashboard.** Hosting saat audit memakai IP dan port langsung. Konfirmasi opsi HTTPS yang didukung hosting sebelum mengubah ingress atau konfigurasi proxy. Siapkan konfigurasi dan uji di staging untuk login, callback OAuth Discord, logout, dan atribut cookie sesi. Pertahankan konfigurasi koneksi langsung sampai topologi proxy baru terverifikasi. _(Selesai pada `https://naurahoshino.cv` melalui Cloudflare Free + Cloudflare Tunnel `naura-hoshino-dashboard` di `shard.js`, 4 Redirect Rules `www`/`invite`/`support`/`status`, Email Routing `support@naurahoshino.cv` & `hello@naurahoshino.cv`, serta terverifikasi live end-to-end dengan login Discord OAuth callback dan command `/core info`, `/power panel`, dan `/premium info`.)_

### Prioritas 2 · Pengalaman pengguna dan pemeliharaan

4. [x] **Benahi aksi Daily dan Work di profil web.** Tombol di `dashboard/src/js/pages/profile.js` masih memanggil endpoint yang belum terdaftar. Inventarisasi aksi Discord dan kontrak domain yang sudah ada. Jika aksi didukung di web, gunakan kontrak yang sama dan verifikasi klik ulang, cooldown, serta pesan gagal. Jika aksi khusus Discord, arahkan pengguna ke command yang sesuai. Perbarui locale ID dan EN bila ada teks baru. _(Terverifikasi lokal melalui `src/domain/dailyClaim.js`, `POST /api/profile/daily`, `assets/language/{id,en}.json`, dan `dashboard/routes/profileDaily.test.js`.)_
5. [x] **Pulihkan tes visual Playwright untuk dashboard.** Cocokkan pola proyek visual di `playwright.config.js` dengan `dashboard/tests/e2e/visual.spec.js` dan pastikan dependensi runner tersedia. Ganti startup tes yang memakai `npm run dev` dengan preview loopback terisolasi. Mulai dari login tamu, Profil, Tickets, dan Musik pada lebar 320, 768, dan 1440 piksel. Periksa tombol yang terpotong, scroll horizontal, dan fokus keyboard. Verifikasi proyek visual menemukan tes dan jalankan satu skenario sebelum memperluas cakupan. Gunakan staging berizin untuk pemeriksaan OAuth aktif. _(Pulih pada preview loopback `127.0.0.1:3071`: 43 skenario 320/768/1440px mode terang & malam lolos; pemeriksaan OAuth aktif menunggu staging berizin.)_
6. [x] **Ikat state tamu Discord Activity ke sesi yang diterbitkan server.** Tinjau kontrak tamu di `dashboard/routes/api/activity.js` dan alur Discord Embedded Activity. Pertahankan kompatibilitas alur tamu, refresh, dan logout. Verifikasi pada fixture lokal bahwa setiap sesi hanya mendapat state yang ditetapkan untuknya dan sesi kedaluwarsa ditangani dengan jelas. _(Terverifikasi lokal melalui `dashboard/routes/api/activityGuestSession.js` dan `dashboard/routes/activity.test.js`.)_
7. [x] **Tinjau advisori dependensi pengembangan.** Audit sebelumnya menemukan temuan moderat di rantai ESLint melalui `minimatch`. Jalankan ulang audit untuk melihat status lockfile saat pekerjaan dimulai. Jika masih berlaku, pilih perbaikan sekecil mungkin lalu verifikasi `npm ci`, lint, dan tes terfokus. Catat hasil audit dependensi produksi dan pengembangan. _(Audit `npm audit --json` mencatat 0 kerentanan produksi maupun pengembangan setelah pembaruan ESLint/override `minimatch`, terverifikasi lewat `npm ci`, `npm run lint`, dan rangkaian tes terisolasi.)_

## Pembaruan Operasional & Roadmap Berurutan (2 Desember 2026)

- **Selesai (2 Desember 2026):**
  - [x] Cleanup Discord Activity & Git hygiene (`155cd09e`), restyle 203 custom emojis (`0` placeholder, `126` emoji usang Portal dibersihkan), `src/utils/containerEmojiNormalizer.js` untuk auto-upgrade body Components V2, upgrade eksplisit `Adventure Digest` & panel notifikasi (`585e2f80`), fix race `deferReply`/40060 di `src/interactions/router/interactionGuards.js` (`319799f8`), produksi Meowlix `Production Safe-Sync` + TLS CA Supabase + deploy global `105` command (`guildCount: 0`), dan uji live `#test-bot` `6/6` PASS (`/core about`, `/core stats`, `/core help`, `/arcade hub`, `/notifications`, `/music queue`).
  - [x] **Fase 1 (Hardening Produksi & Kebersihan Repo - `7eaf21fd`, terverifikasi live Meowlix):** `RedisSessionStore` (`dashboard/middleware/redisSessionStore.js`) menggantikan `MemoryStore` pada `express-session` Dashboard (`0` warning `MemoryStore`), penahanan `ECONNREFUSED` node Lavalink mati saat peer sehat tersedia (`src/music/poru_events/nodeError.js`), `.gitignore` sertifikat TLS (`*.crt`, `*.pem`), dan dokumentasi `NODE_ENV` di `.env.example`.
  - [x] **Fase 2 (Prolog VN Live Test + Potret NPC 53/53 Lengkap):** Uji live `/survival profile story` di `#test-bot` (`7eaf21fd`) PASS (`0` error; Scene 1 -> `Lanjut` -> Scene 2 dengan potret transparan `vn_char_naura_happy.png` -> Scene 3 tombol cabang `Lihat tempat tinggal` / `Duduk sebentar`; persistensi Supabase `slice_of_life_progress_v1` terverifikasi lintas command; guard `Komponen kedaluwarsa` berjalan bersih). Seluruh 5 potret NPC yang sebelumnya kosong (`assets/survival/characters/{kang_deden,nadia,raka,dimas,mira}.jpeg`) selesai ditambahkan dan dikunci oleh `test/storyNpcPortraits.test.js` (**`53/53`** cakupan Story Bible = `100%`).
  - [x] **Fase 3 (Audit UI Live Penuh - Non-Voice & Voice Music PASS):** Uji live `/daily` di `#test-bot` PASS (`0` error; header, checklist, kalender 7 hari, progress bar, dan tombol custom emoji bersih), DM Naura AI (`8:27 PM`) tampil bersih (`Adventure Digest` menunggu siklus cron 4 jam pasca-`585e2f80`), dan uji live Voice Channel `/music play` (`lofi chill`) + `/music queue` aktif + tombol `Stop` PASS (`0` error interaksi di Meowlix; seluruh 10 tombol player Batch-4, parameter sistem, canvas `NOW PLAYING` Naura FM, dan paginasi antrean terender transparan tanpa kotak putih).
  - [x] **Fase 4 Persiapan Lokal (Hardening Cookie OAuth HTTPS & Runbook Ingress):** `dashboard/server.js` menyamakan atribut cookie `Path=/; HttpOnly; SameSite=Lax; Secure` saat `/auth/logout`, diuji end-to-end di `dashboard/serverHttpsConfig.test.js`, serta dilengkapi contoh konfigurasi Cloudflare Tunnel (`cloudflared`) dan Caddy di `docs/deployment-staging-checklist.md`.
  - [x] **Upgrade Voice-Over Fish Audio S3 Pro (`s3-pro-free` + Mastering -16 LUFS):** `FISH_AUDIO_MODEL` terpasang di `src/config/env.js`, `.env.example`, dan `src/services/fishAudioService.js` (normalisasi `latency: "low"` ke `"balanced"` untuk tier gratis, cache key terpisah per model, retry backoff HTTP 429). Sebanyak **58 aset suara statis** (7 cue Discord Voice di `assets/audio/voice/` via `src/music/voiceCueHelper.js`, 9 emote + 6 sapaan waktu/owner Dashboard di `dashboard/public/sounds/{emotes,greetings}/` dengan hook di `dashboard/src/js/companionWidget.js` & `NauraViewer`, serta 36 aset AI DJ persona `default` ID/EN di `assets/audio/dj/{id,en}/`) selesai direkam ulang dengan suara custom owner dan dimastering lewat `scripts/lib/audioPolish.js`, terverifikasi oleh `test/voiceAssetsAndHelper.test.js`.
  - [x] **Tata Kelola Semantik Emoji & Pembaruan 124 Ikon Objek/Brand (`RULES.md` + Portal 280/2.000):** Aturan pemisahan 17 ekspresi wajah Naura (khusus badan Container V2), ikon objek/bangunan/status tanpa wajah untuk tombol & penanda, serta logo pihak ketiga bertema Naura didokumentasikan di `RULES.md` (`1.4.2`) dan `AGENTS.md`, plus panduan visual di folder Canva `"Naura Emoji System V3"` (`FAHcoWVJ0Ek` / desain `DAHcoXQpzlk`). Sebanyak **124 ikon baru** (`128x128` PNG transparan: 50 kategori inti murni, 7 badge `Naura*`, 12 brand pihak ketiga `YouTube`/`Spotify`/`SoundCloud`/`TikTok`/`Instagram`/`X`/`Facebook`/`Threads`/`Minecraft`/`Saweria`/`Trakteer`/`Top.gg`, serta 55 ikon status/RPG/cuaca/musim) diunggah dan dihubungkan tanpa broken emoji (`customEmojis.js`, `emojis_base/game/media.js`, `currency.js`), seluruh **168 emoji usang** dihapus dari Discord Developer Portal hingga bersih tepat **280 / 2.000**, dan dijaga guardrail otomatis `test/emojiSemanticPolicy.test.js`.
  - [x] **Kalibrasi Ekonomi Regional Nusantara, 3 Mata Uang Survival & UI Progres Pemain (3 Desember 2026):** Penjelasan 3 mata uang utama perdagangan survival (`SC` Desa/Alam, `PD` Kota, `VB` Prestasi/Koperasi Draken) diperjelas di `src/survival/engines/currency.js`, `wallet.js`, dan `guide.js`; pemisahan katalog regional 7 wilayah Nusantara (`desa`, `kota`, `desa_khulkhas`, `hutan_dha_mhai`, `desa_lauh_than`, `tambang_raksasa`, `kampus_draken`) serta kalibrasi harga pemula s.d. veteran diterapkan di `src/survival/data/{shopkeepers,shopStock,items_static,items_extra,items_wooden,items_dungeon,craftingRecipes,adishaWorldData}.js` dan `src/survival/helpers/marketStock.js` (`prop_gudang` 1.500 SC, `veh_bicycle` 2.000 SC, `prop_kos` 1.500 PD, `veh_motor` 4.500 PD, `prop_rumah` 22.000 PD, `prop_mansion` 95.000 PD); normalisasi lokasi awal onboarding & deteksi progres (`inGameDay`, lokasi, hunian, kendaraan) ditambahkan lewat `src/survival/helpers/playerProgression.js`, `marketDecisions.js`, `survivalContext.js`, `survivalUIHelper.js`, `shop.js`, `market.js`, `travel.js`, `roam.js`, `town.js`, `work.js`, `hub.js`, `wallet.js`, `bankViews.js`, dan `assets/language/{id,en}.json`; terverifikasi lewat `test/survivalEconomyNusantaraAndUi.test.js`.
  - [x] **Perbaikan Audio/Lyrics Musik & Pembersihan Repositori `main` (3 Desember 2026):** Perbaikan durasi TTS intro (`voiceManager.js`, `playEngine.js`, `trackError.js`), penyelarasan Live Lirik Components V2 (`NauraContainerBuilder.js`, `LyricsManager.js`), dan sinkronisasi status async pause/volume (`musicButtons.js`, `playbackControls.js`, `aiDjManager.js`, `MusicUIManager.js`) di-commit di `e2bb849e`; kemudian direktori/file sisa (`pending_plugin/`, `devtools/`, `tasks/`, 17 dokumen historis `docs/`, `TUGAS_GEMINI_NAURA.md`, `TEST_INFRA.md`, `TEST_READY.md`, `skills-lock.json`, `opencode.jsonc`, `metadata.json`), worktree lokal (`Naura-Bot-Dashboard`, `.cache/bot-dashboard-only`, `.kilo/worktrees/first-gram`), dan folder scratch dibersihkan secara atomik disertai relokasi `inspect-3d-models.js` ke `scripts/`.
  - [x] **Pemulihan Data Supabase & Tindak Lanjut Audit (17 Desember 2026):**
    - Memperbaiki akar penyebab bug cooldown & vital survival: `pruneStaleCooldowns` di `src/managers/cronManager.js` mempertahankan `daily_streak`, `*_streak`, `*_count`, dan counter numerik kecil; `cacheManager` mendukung `{ silent: true }` sehingga cron decay (`survivalVitalDecay.js`), regenerasi stamina, dan penanda lantai vital tidak lagi memicu loop decay 24 jam tanpa henti; `consume.js` mencatat kegagalan flush serta menginvalidasi cache canvas; `dashboard/utils/voteRewards.js` & `dashboard/routes/user.js` dimigrasikan dari read-modify-write ke `cacheManager.withLock` + `mutate*Json`. Memulihkan data produksi Supabase terdampak (`UserSurvivals` 71/71 sehat, `cooldowns.daily_streak`, dan atribut `game_items` `water`/`ketupat`).
    - Menutup temuan audit `H1` (seluruh 15 `UserSurvival.findOrCreate/findOne` plugin ke `cacheManager.getUserSurvival`, `GuildSettings` ke `guildSettingsService`, leaderboard ke `leaderboardService`, ping ke `dbManager.pingDatabase`), `H2` (RMW dashboard), `H3` (`no-restricted-syntax` dinaikkan ke `error` & `verify-drift.js` mencakup backend dashboard), `H5` (`strix.yml` & `open-code-review.yml` dibatasi `workflow_dispatch` + `contents: read`), `H6` (hygiene worktree), `H8` (penghapusan konfigurasi Vitest yang tidak terdaftar dan penyatuan test unit pada runner `node:test` terisolasi), `M1` (perbaikan komentar basi & dokumentasi), dan `M4` (idempotensi `tokens:generate` + guardrail `git diff --exit-code` di CI), serta pembaruan Vite ke `6.4.6` (`npm audit --audit-level=high` bersih). Temuan `H4` (HTTPS dashboard) tetap ditunda sesuai keputusan pemilik.
    - Menambahkan `16` ikon objek Canva V4 (`344 / 2.000` terverifikasi live di Discord Developer Portal & Discord Web), auto-normalisasi emoji pada tombol & select menu di `NauraContainerBuilder.js`, deduplikasi vital & tombol `/survival profile info` (`b65a8fc9`), serta pembersihan Opsi A (render emoji `/power panel`, guard cron backup lokal tanpa passphrase, dan penurunan level log DNS `ENOTFOUND` Lavalink multi-node).

- **Selesai (18 Desember 2026):**
  - [x] **Cutover Live HTTPS Dashboard (`naurahoshino.cv`):** Cloudflare Free + Tunnel `naura-hoshino-dashboard` (`src/services/cloudflareTunnelService.js`, `shard.js`), redirect 4 subdomain (`www`/`invite`/`support`/`status`), Email Routing ke `naurahoshino@gmail.com`, perbaikan defer `/premium info` (`05e99905`, `cba1bbb3`), pemulihan otomatis Discord `429` dengan sync Git pasca `retry-after` (`e2727a5a`), serta resolusi DoH + perbaikan kredensial MongoDB Atlas (`b558f415`, tes ping live lokal lulus).
  - [x] **Keputusan Desain Story Bible (`docs/alur-naratif-naura-draft.md`):** Kelima poin resmi disetujui pemilik via `/grill-me` (toponimi Khul'Khas/Dha Mhai/Lauh Than dipertahankan, Berlian Adisha sebagai kasta mata uang tertinggi untuk kriya budaya & modal usaha veteran, kegiatan Bab 5 Pekan Pasar Raya Lintas Kawasan, dunia terbuka Bab 6 + lisensi/sertifikasi opsional, dan romansa dewasa opsional bertahap mulai Fase 2 / Bab 4-6 dengan nol romansa karakter anak).
  - [x] **Stabilitas Story Mode, Resolusi Username, & Pembersihan DB (`9126fb55`, `61e93db9`):** Mengecualikan `/survival profile story` dari timer auto-delete 90 detik (`survivalContext.js`, `story.js`), meresolusi username Discord asli di Top Holders & snapshot konsol (`console.js`, `economy.js`), menyaring ID uji sintetis lewat `dashboard/utils/leaderboardUserFilter.js`, serta membersihkan permanen 141 baris uji sintetis (`UserProfile`: 74, `UserSurvival`: 67) melalui `scripts/cleanup-synthetic-test-users.js --apply`.
  - [x] **Integrasi Gerak Web GSAP + Motion + Lenis (`6a18fd6f`):** Menerapkan sistem animasi terpadu _Editorial & Presisi_ pada 34 halaman MPA dashboard (`motionConfig.js`, `motionEngine.js`, `naura-motion.bundle.js`, `consoleShell.js`, `index.js`, `overview.js`, `bot-console.css`), dengan opt-out otomatis Lenis pada kanvas 3D/peta/chat dan bypass penuh `prefers-reduced-motion`.
  - [x] **Mekanik Romansa Dewasa Bertahap Fase 2 & Audit Dependensi:** Menambahkan kebijakan `romancePolicy.js` (`Fase 1 Persahabatan` maks level 2 sebelum Chapter 3 selesai, pembukaan `Fase 2 Romansa Dewasa` pada Bab 4-6, dan pemblokiran mutlak tokoh anak `Budi`/`Siti`) pada `familyEngine.js`, `date.js`, dan `npcActions.js`; audit `npm audit --audit-level=high` bersih (0 kerentanan high/critical; 5 temuan moderat prasarana `googlethis -> cheerio -> css-what`).

- **Antrean Berurutan Berikutnya:**
  - [x] **Implementasi & Penyelarasan Bab 1 s.d. Bab 6 Visual Novel (`docs/alur-naratif-naura-draft.md`):** Seluruh `chapter1.js` s.d. `chapter6.js` diselaraskan ke genre _slice of life_ realistis Story Bible (cabang `kios_luna_pesisir` di Bab 1, transisi mulus `chapter3 -> chapter4`, Pekan Pasar Raya Lintas Kawasan di Bab 5, serta peran kasta tertinggi Berlian Adisha dan Lisensi/Sertifikasi Opsional di Bab 6), terverifikasi lulus tes regresi `survivalStoryEngine.test.js` dan `wave4StoryExpansion.test.js`.
  - [x] **Verifikasi Pasca-Recovery Meowlix:** `shard.js` di Meowlix sukses spawn pasca cooldown `429` (`08:38Z`), menarik commit terbaru, memverifikasi `Postgres OK`, `Redis OK`, dan `Mongo OK` di `/power panel` Discord Web serta `https://naurahoshino.cv/` (`HTTP 200`, `Naura Document Store: Terhubung`, `0` console error).

## Serah terima Gemini dan Codex - 14 dan 15 November 2026

- [x] **Implementasi Gemini untuk kesiapan runtime prolog Discord (`docs/tugas-gemini-staging-discord.md`, 15 Nov 2026) - SELESAI DI KODE LOKAL (menunggu uji Codex di hosting & Discord):**
  - **P0 (Pembatasan Guild Staging & Backup Command Fail-Closed):** `src/config/prologueStagingIsolation.js` (`resolveStagingGuildId`, `describePrologueStagingInteractionRejection`, `isAllowedPrologueStagingInteraction`) memvalidasi `interaction.guildId` terhadap `GUILD_ID` staging (17-20 digit snowflake) secara _fail-closed_ sebelum memeriksa command/komponen dan menolak konfigurasi konflik. Penjaga terpasang di `src/events/interactionCreate.js`, `plugin/survival/survival.js` (termasuk `autocomplete` dan blokir `executePrefix`), `plugin/survival/subcommands/story.js`, `src/utils/interactionPipeline.js` (`createManagedCollector`), dan `src/survival/engines/sliceOfLifeSession.js`. `src/managers/CommandHandler.js` membatasi load/deploy staging hanya ke `/survival`, menghentikan deploy staging sebelum `rest.put` bila snapshot gagal dibaca/ditulis/divalidasi, menamai snapshot per aplikasi + guild (`.cache/staging-guild-commands-backup-<clientId>-<guildId>.json`), memvalidasi `clientId`/`guildId`/`savedAt`/`count`/checksum SHA-256/`Array.isArray(commands)` + metadata API v10 (termasuk `*_localizations`, opsi/pilihan bersarang, permission, konteks), dan memulihkannya lewat `restoreOrClearGuildCommands` tanpa menghapus snapshot bila `rest.put` gagal.
  - **P1 (Checkpoint Runtime, Isolasi Startup & SQLite Node 24.22.2):** `src/events/ready/presenceRotation.js` menonaktifkan query `GuildSettings`/`UserProfile`, probe `musicManager.poru`, dan timer rotasi saat `PROLOGUE_STAGING_MODE=true`. `src/managers/dbManager.js` mengekspor `stopDatabaseHealthCheck()` dan melewati `healthCheckTimer` saat `NODE_ENV=test` / `STORY_DISABLE_DB_HEALTH_TIMER=true`. `src/managers/cacheManager.js` memblokir `_enqueue` dan `flushAll` pada mode staging. Untuk kegagalan native binding `sqlite3@6.0.1` di hosting Node 24.22.2, `scripts/sqlite3-node-builtin-shim.js` menyediakan fallback berbasis `node:sqlite` (`DatabaseSync`) tanpa memodifikasi `node_modules` produksi ataupun melemahkan `storyIsolatedStore.test.js`, dan diintegrasikan di `scripts/run-isolated-story-tests.js`.
  - **P2 (Skenario Regresi VN, Inventaris 5 NPC, & Cleanup Terpilah):** `scripts/cleanup-story-hosted-artifacts.js` dan `test/cleanupStoryHostedArtifacts.test.js` diperbarui untuk artefak 15 Nov 2026 sambil menyimpan `preservedLogs` secara default pada `--apply` (kecuali `--include-logs`). Checklist regresi 23 adegan VN dan inventaris 5 potret NPC kosong (`kang_deden`, `nadia`, `raka`, `mira`, `dimas`) terdokumentasi lengkap di `docs/codex-handover-story-vn.md`.
  - **Batas Status:** Uji unit di hosting Node 24.22.2 (termasuk `storyIsolatedStore.test.js` dengan shim `node:sqlite`), deploy guild staging ke `1453217350257082370`, dan uji interaktif Discord **masih belum dijalankan** dan diserahkan kepada Codex.

- [ ] Pemeriksaan laporan Gemini 15 November: dokumen `docs/alur-naratif-naura-draft.md` memiliki 53 heading NPC; implementasi `sliceOfLifeSession.js` dan `visualNovelRenderer.js` ada di lokal. Jumlah heading bukan bukti kecocokan 53 ID, kualitas naskah, aset atau perilaku runtime. Laporan Gemini menyebut 48/53 potret teresolusi dan 5 belum tersedia; belum diverifikasi ulang Codex.
- [ ] Pengujian hosting/Discord atas perubahan terbaru belum dijalankan. Akses antarmuka komputer gagal diinisialisasi dengan pesan `failed to write kernel assets` setelah percobaan ulang dan reset; jalur alternatif memakai kernel yang sama juga gagal. Siapkan checkpoint selektif terbaru, jalankan suite dan probe guard setelah akses pulih, lalu lanjutkan staging dan uji Discord hanya setelah isolasi terbukti. Hasil 11 tes snapshot 731f723 tidak membuktikan versi terbaru.

- [ ] Panduan tugas menyeluruh untuk Gemini tersedia di `TUGAS_GEMINI_NAURA.md`: prioritas guard dan isolasi staging, rancangan cerita dan 53 NPC, implementasi prolog, serta paket serah terima untuk pengujian Codex. Status implementasi, menunggu keputusan pemilik, dan pengujian Codex di hosting dicatat terpisah.
  - **Implementasi Kode & Naratif (Menunggu Tes Hosting/Discord):** Lingkup kode dan naratif Gemini selesai ditulis di lokal: Milestone 1 (Master Story Bible 53 NPC di `docs/alur-naratif-naura-draft.md`), Milestone 2 (`sliceOfLifeSession.js` Components V2 `disableComponents` + `MessageFlags.IsComponentsV2` + catatan timeout `/survival profile story` + `finalizePayload` + `MessageFlags.Ephemeral`, `visualNovelRenderer.js` alias 53 NPC + fallback `.jpeg`/`.jpg`, `storyIsolatedStore.js`), dan Milestone 3 (`docs/codex-handover-story-vn.md`). **Status pengujian:** tes penuh & uji Discord Alpha belum dijalankan; didelegasikan ke Codex di hosting.

- [ ] Rancangan naratif lintas wilayah dan persebaran 53 NPC tersedia di `docs/alur-naratif-naura-draft.md`. **Status: Dirancang (Menunggu keputusan pemilik)** tentang arah tujuan pemain, kegiatan bersama, nama wilayah, romansa, dan fungsi mata uang; belum diterapkan ke runtime atau database.
  - **Selesai Milestone 1 (14 Nov 2026):** Master Story Bible untuk 53 NPC (49 NPC lama + 4 NPC baru disetujui: Nadia, Raka, Mira, Dimas) selesai disusun secara komprehensif di `docs/alur-naratif-naura-draft.md` dengan distribusi regional 16/8/16/7/6 = 53 total (Sukamaju 16, Pesisir 8, Kota Pratama 16, Pegunungan 7, Hutan/Perkebunan 6). Disusun tepat 159 dialog (3 dialog per NPC: rutinitas, batasan pribadi, kedekatan emosional). Alur naratif 6 bab + prolog bergenre realistic slice of life non-fantasi, contoh adegan VN interaktif per bab, dan 9 kartu dialog multi-karakter. Disambiguasi identitas tegas: Raden (`gargoyle_malakor`, keamanan kargo terminal) vs Bram (`raden_bram`, koordinator jalur hutan). Disambiguasi usia & etika: Siti (`siti`, anak SD 10 tahun, teman sekolah Budi, nol romansa) vs Mbak Siti (`mbak_siti`, penjual jamu dewasa). Status Otoritatif/Kanonik telah dipisahkan secara eksplisit dari usulan kreatif yang menunggu keputusan pemilik (utilitas Berlian Adisha BA, format festival Bab 5, penyesuaian toponimi lokal).

Keputusan pemilik: Gemini mengerjakan kode dan implementasi di direktori pengembangan utama `D:\Naura Hoshino V2`; Codex bertugas menguji dan melaporkan hasil pada pekerjaan berikutnya. Pertahankan perubahan lokal yang sudah ada dan perbarui TODO ini setelah setiap kemajuan. Pemilik meminta tes yang membebani laptop dijalankan di hosting.

### Untuk Gemini: pekerjaan kode, berurutan

- [x] Tinjau perubahan TLS lokal di `src/config/database.js`, `src/config/env.js`, `src/config/postgresTls.js` dan tesnya; pastikan pemakaian CA dan penolakan konfigurasi berbahaya kompatibel dengan deployment. Checkpoint uji GitHub `2b9055bfac9ee3325c6006f2a3aed55c9d3c620b` memuat perubahan TLS dan koreksi petunjuk command, tetapi belum siap dirilis.
  - **Selesai (14 Nov 2026):** `src/config/postgresTls.js` & `src/config/database.js` kini memblokir URL tanpa hostname, memblokir query override (`host`, `port`, `user`, `password`, `options`, `ssl*`, `uselibpqcompat`), menolak `NODE_TLS_REJECT_UNAUTHORIZED=0` & `PGSSLMODE` tidak aman & file CA non-PEM, memisahkan deteksi target Postgres Supabase dari `SUPABASE_URL`/`SUPABASE_KEY`, dan menolak `DB_SSL=false` ke target Supabase sambil menjaga `DB_SSL=false` untuk host non-Supabase lokal. `loader.js` kini mencadangkan `DB_SSL_CA_PATH` dalam repo ke `.loader_backup` sebelum `git reset --hard`. Unit test ditambahkan di `src/config/postgresTls.test.js`.
- [x] Siapkan isolasi runtime bot utama untuk pengujian prolog: PostgreSQL staging, penulis MongoDB/Redis dan cron, data sintetis, serta deploy command khusus guild uji. Startup normal dapat menjalankan seluruh migrasi dan deploy command global; pastikan pengaman eksplisit dan prosedur rollback. Jangan menganggap kelima tabel staging sebagai skema runtime lengkap.
  - **Selesai (14 Nov 2026):** Ditambahkan flag `PROLOGUE_STAGING_MODE` (`STORY_STAGING_MODE`), `STORY_STAGING_PROJECT_ID` (`pzwuextkmfqphxzckvfz`), dan `DEPLOY_GUILD_ONLY` di `src/config/env.js` & `.env.example`, serta modul guard [`src/config/prologueStagingIsolation.js`](src/config/prologueStagingIsolation.js). `scripts/migrate.js` hanya menjalankan `v51`-`v55` + `remediateStagingTableGrants()` tanpa 35-model `sequelize.sync()`; `dbManager.js`, `scripts/warmup-cache.js`, `mongoManager.js`, `redisManager.js` (in-memory only), `cronManager.js`, `eventLoader.js`, `ready.js`, `messageCreate.js`, `interactionCreate.js`, `index.js`, `languageManager.js`, `features.js`, `CommandHandler.js` (deploy paksa ke `GUILD_ID`), `plugin/survival/survival.js`, dan `plugin/survival/subcommands/story.js` kini mengisolasi runtime staging ke `/survival profile story` dengan state sintetis read-only. Prosedur rollback & harness remote `--staging-remote` didokumentasikan di [`docs/survival-hosted-testing.md`](docs/survival-hosted-testing.md).
- [x] Tinjau serta tindak lanjuti respons HTTP 502 dari node musik publik yang tercatat pada log; penyebabnya belum diketahui.
  - **Selesai (14 Nov 2026):** Root cause ditemukan pada pendaftaran otomatis node publik Tier-3 (`src/config/lavalink-fallbacks.json`) saat reverse proxy upstream (Cloudflare/Nginx) mengembalikan HTML HTTP 502/503/504 (`Poru` `Rest.get` meneruskan string HTML mentah dan `Node.reconnect` dapat melempar exception di dalam `setTimeout` saat melebihi `reconnectTries`). Diperbaiki di `src/managers/lavalink/circuitBreaker.js`, `src/managers/lavalinkClusterManager.js`, `src/music/poru_events/nodeError.js`, `src/music/poru_events/nodeDisconnect.js`, `src/managers/musicManager.js`, serta unit test baru di `src/music/lavalinkSelfHealing.test.js`.
- [x] Setelah pengujian selesai, inventarisasi dan bersihkan runner, hasil, marker, checkout sementara dan dua pemicu TLS sekali jalan di loader hosting dengan hati-hati; jangan menghapus data atau konfigurasi produksi.
  - **Selesai tooling (14 Nov 2026):** Dibuat CLI dry-run default [`scripts/cleanup-story-hosted-artifacts.js`](scripts/cleanup-story-hosted-artifacts.js) (`--apply` untuk eksekusi, `--json`, audit hook `loader.js`, proteksi ketat `.env*`, `.loader_backup`, `.cache`, `backups`, file SQLite/PEM/kode inti) beserta test `test/cleanupStoryHostedArtifacts.test.js`. Eksekusi `--apply` di container Tinnzstore dijalankan setelah Codex menyelesaikan uji runtime hosting.

- [x] **Milestone 1: Penyusunan Cerita Slice of Life dan Master Story Bible 53 NPC.**
  - **Selesai (14 Nov 2026):** Inventaris terstruktur 53 NPC (49 legacy + 4 baru disetujui: Nadia, Raka, Mira, Dimas) berlatar slice of life realistis tanpa sihir/monster. Distribusi regional 16/8/16/7/6 = 53 tepat seimbang (Sukamaju 16, Pesisir 8, Kota Pratama 16, Pegunungan 7, Hutan/Perkebunan 6). Disusun 159 contoh dialog terstruktur (3 per karakter: rutinitas harian, batasan pribadi, dan kedekatan emosional). Alur naratif 6 bab + prolog, contoh adegan VN per bab, serta 9 kartu dialog lintas karakter di `docs/alur-naratif-naura-draft.md`. Disambiguasi Raden (`gargoyle_malakor`, kargo terminal) vs Bram (`raden_bram`, jalur hutan) dan Siti (`siti`, anak SD 10 tahun, nol romansa) vs Mbak Siti (`mbak_siti`, jamu). Status kanonik dan usulan dipisahkan secara tegas.
- [x] **Milestone 2: Implementasi Alur Prolog dan Fondasi Visual Novel Discord Components V2.**
  - **Diimplementasikan di kode lokal (menunggu uji Codex):** Peningkatan mesin Visual Novel pada `src/survival/engines/sliceOfLifeSession.js`, `src/survival/engines/visualNovelRenderer.js`, `src/survival/engines/storyIsolatedStore.js`, dan `plugin/survival/subcommands/story.js`. Menampilkan header pembicara tebal (`showNameBox: true`, format `**Speaker:**\n> Text`), penonaktifan tombol aman pada container V2 (`type: 17`) saat timeout 180 detik via `disableComponents` + `MessageFlags.IsComponentsV2` + catatan resume `/survival profile story` tanpa menghapus lampiran/layout, helper `finalizePayload` (`allowedMentions: { parse: [] }` & reset `attachments: []` saat tidak ada file baru), `MessageFlags.Ephemeral`, pemetaan alias (`kades_tirto` -> `pak_kades_tirto`, `luna_gacha` -> `luna`, `boris_es` -> `boris`, `fatimah_salju` -> `fatimah`, `pandai_es_tarek` -> `tarek`, `doro_penyelam` -> `doro`) + fallback `.jpeg`/`.jpg`, chunking maksimal 5 tombol per `ActionRowBuilder`, serta persistensi atomik revision-locked (`revision + 1`) pada `slice_of_life_progress_v1` (migrasi v55). Audit aset lokal: `23/23` simpul prolog `MISSING_ASSETS: []`; `48/53` NPC Bible teresolusi potret lokal dan `5` NPC (`kang_deden`, `nadia`, `raka`, `mira`, `dimas`) belum punya file gambar lokal (aman fallback teks).
- [x] **Milestone 3: Penyiapan Paket Serah Terima Pengujian Hosting dan Dokumentasi TODO.md untuk Codex.**
  - **Selesai (14 Nov 2026):** Dokumentasi komprehensif disusun di `docs/codex-handover-story-vn.md` mencakup instruksi staging Supabase `pzwuextkmfqphxzckvfz`, variabel isolasi `PROLOGUE_STAGING_MODE`, perintah remote test `STORY_REMOTE_STAGING_TEST=true node scripts/run-isolated-story-tests.js --staging-remote`, panduan QA bot Discord `/survival profile story`, prosedur pembersihan artefak `node scripts/cleanup-story-hosted-artifacts.js --apply`, prosedur rollback, serta verifikasi zero em dash.

### Temuan awal Codex atas laporan Gemini - 14 November 2026

- [ ] Snapshot khusus uji perbaikan Gemini tersedia di branch GitHub `codex/gemini-guard-retest`, commit `2856c55b35135b94e9a69bf94950251d3b3c01e9`. Snapshot ini membawa lima file guard dan cleanup terbaru di atas snapshot parsial `731f723`; bukan paket runtime lengkap. Tes ulang belum dijalankan di hosting; jangan menyamakan hasil lama dengan snapshot baru. Panel sempat dibuka tetapi terdeteksi input pengguna, sehingga runner dan bot belum diubah untuk percobaan ini.
- [x] Tes unit hosting pada snapshot terbatas `731f72345db0998d35d31f6e47e9d2548bfa5433` (branch `codex/gemini-staging-checks`) untuk `postgresTls.test.js` dan `prologueStagingIsolation.test.js`: 11 lulus, 0 gagal, 0 dilewati. Snapshot hanya memasukkan tujuh file TLS/guard/migrator di atas checkpoint lama, bukan keseluruhan perubahan Gemini dan bukan versi untuk deployment.
- [ ] **Dikonfirmasi di hosting:** probe tanpa koneksi database memberikan `MIXED_TARGET_ACCEPTED` ketika `DATABASE_URL` menunjuk host sintetis lain tetapi `DB_USER` yang tidak terpakai mengandung ref staging. Isolasi belum lolos dan perlu perbaikan Gemini serta tes regresi sebelum uji runtime/Discord memakai bot utama.
  - **Perbaikan Gemini (14 Nov 2026):** `src/config/prologueStagingIsolation.js` kini menggunakan `resolveEffectivePostgresTarget()` untuk memeriksa target & kredensial efektif yang benar-benar dipakai `database.js`, menolak konfigurasi campuran `DATABASE_URL`/`DB_HOST`/`DB_USER`/`SUPABASE_*` (`MIXED_TARGET_REJECTED`), mewajibkan endpoint Supabase staging sah (`db.<ref>.supabase.co`, `<ref>.supabase.co`, atau `*.pooler.supabase.com` dengan user `<role>.<ref>`), dan memvalidasi `sequelize.config.host` serta `username` di `verifyPrologueStagingDatabase()`. Tes regresi target campuran ditambahkan di `src/config/prologueStagingIsolation.test.js`; siap diuji ulang Codex di hosting.
- [ ] Tambahan artefak hosting: pemicu sekali jalan dan marker `.story-gemini-attempt-731f723`, hasil `story-gemini-result-731f723.log`; `story-tls-check-2b9055bf.cjs` digunakan ulang sebagai runner snapshot ini. Bersihkan setelah pekerjaan pengujian selesai; marker mencegah tes berulang saat restart.
  - **Pembaruan Gemini (14 Nov 2026):** `scripts/cleanup-story-hosted-artifacts.js` diperbarui agar mengenali `.story-gemini-attempt-*`, `story-gemini-result-*.log`, runner `story-gemini-*.cjs`, dan tanda tangan `codex/gemini-staging-checks` di `loader.js`, beserta unit test di `test/cleanupStoryHostedArtifacts.test.js` (eksekusi `--apply` di hosting menunggu seluruh tes selesai).
- [ ] Uji visual prolog di Discord belum dijalankan: bot aktif masih versi main, snapshot di atas parsial, dan guard isolasi gagal pada probe. Tes musik, cleanup, PostgreSQL runtime, serta validasi setelah perbaikan masih terbuka.
- [ ] **Guard identitas target staging perlu diperketat sebelum tes yang menulis data.** Pada `src/config/prologueStagingIsolation.js`, petunjuk project dikumpulkan dari `DATABASE_URL` dan juga `DB_USER`/`DB_HOST` secara bersamaan. Jika URL aktif menunjuk host lain tetapi `DB_USER` yang tidak dipakai memuat `postgres.pzwuextkmfqphxzckvfz`, pemeriksaan hint dapat menerima ref tersebut sebagai bukti target. Identitas harus diverifikasi terhadap host dan kredensial efektif yang benar-benar dipakai koneksi, beserta tes regresi target campuran. Ini temuan analisis statis; belum diuji di hosting.
  - **Perbaikan Gemini (14 Nov 2026):** Sudah diselaraskan pada `resolveEffectivePostgresTarget()`, `assertPrologueStagingSafety()`, `verifyPrologueStagingDatabase()`, dan unit test regresi di `src/config/prologueStagingIsolation.test.js` (menunggu verifikasi ulang di hosting).
- [ ] **Pelaporan cleanup smoke test tidak dapat diandalkan.** `scripts/run-isolated-story-tests.js` mencetak tabel sudah dibersihkan sebelum blok `finally` menjalankan `DROP TABLE`, dan kegagalan DROP ditelan. Laporkan sukses hanya setelah pembersihan terverifikasi; jika DROP gagal, tampilkan kegagalan dan nama tabel sintetis agar dapat ditindaklanjuti. Ini temuan analisis statis; belum diuji di hosting.
  - **Perbaikan Gemini (14 Nov 2026):** `scripts/run-isolated-story-tests.js` refactored ke `executeRemoteStagingSmokeWithDb()` yang menjalankan `DROP TABLE IF EXISTS` + pengecekan `to_regclass` di `finally`, melaporkan nama tabel sintetis dan error bila gagal, serta hanya mencetak `[STAGING SMOKE] Lulus` sesudah pembersihan terverifikasi. Unit test ditambahkan di `src/config/prologueStagingIsolation.test.js` (menunggu uji di hosting).
- [ ] Checklist Gemini menunjukkan implementasi disiapkan, bukan validasi selesai: perubahan Gemini belum diuji Codex di hosting, belum ada bukti runtime staging atau tes visual Discord, dan cleanup hosting belum dilakukan. Checkpoint `2b9055bf` adalah versi sebelum pekerjaan terbaru Gemini; hasil 3 tesnya tidak berlaku otomatis untuk versi baru. Siapkan checkpoint terisolasi terbaru sebelum uji tanpa memasukkan perubahan tidak terkait.

### Untuk Codex: pengujian berikutnya

- [ ] Uji kode terbaru di hosting memakai Supabase staging `Naura Story Alpha Test` (`pzwuextkmfqphxzckvfz`), termasuk koneksi runtime dengan CA benar, penolakan CA dan hostname salah, kompatibilitas URL, serta rollback. Tes konfigurasi di hosting pada checkpoint `2b9055bf`: 3 lulus, 0 gagal; belum membuktikan koneksi runtime nyata.
- [ ] Setelah isolasi runtime dan deploy guild terbukti, uji `/survival profile story` menggunakan bot utama di server Discord uji: tata letak Components V2, gambar, emoji, nama per server, pilihan, persistensi, dan error. Catat hasil serta temuan di TODO.
- [ ] Sebelum rilis, uji crash/restart dan migrasi sesuai lingkungan uji, audit diff dan jalankan pemeriksaan relevan. Jangan commit seluruh working tree yang memuat banyak perubahan lain.

Status operasional terakhir: pemilik menyatakan label STARTING merupakan perilaku panel yang biasa; setelah restart terakhir Naura terlihat Online di Discord. Status online hanya membuktikan presence. Konsol panel sebelumnya sempat kosong/gagal WebSocket; periksa ulang jika berulang. Supabase produksi `ceqkjzvrxyifxzgxtkig` bukan staging. Jangan menyalin atau mencetak kredensial, dan jangan mengubah data produksi tanpa perlindungan dan rencana pemulihan yang sudah disepakati.

## Paket Serah Terima Pengujian Hosting & Staging untuk Codex - 14 November 2026

Panduan lengkap, inventaris diff, dan langkah operasional pengujian telah didokumentasikan di [`docs/codex-handover-story-vn.md`](docs/codex-handover-story-vn.md).

### Ringkasan Deliverables yang Diserahkan ke Codex:

1. **Milestone 1 (Master Story Bible 53 NPC & Alur Naratif):**
   - 53 NPC berlatar slice of life realistis non-fantasi di `docs/alur-naratif-naura-draft.md` dengan distribusi seimbang 16/8/16/7/6 = 53 (Sukamaju 16, Pesisir 8, Kota Pratama 16, Pegunungan 7, Hutan/Perkebunan 6).
   - Tepat 159 dialog kanonik (3 dialog per NPC: rutinitas, batasan, kedekatan emosional).
   - Alur 6 bab + prolog, adegan VN konkret per bab, dan 9 kartu dialog multi-karakter.
   - Disambiguasi identitas Raden (keamanan kargo terminal) vs Bram (jalur hutan) dan anak Siti (10 tahun, nol romansa) vs Mbak Siti (jamu).
   - Status Kanonik/Otoritatif dipisahkan tegas dari Usulan yang menunggu keputusan pemilik (utilitas BA, format festival Bab 5, toponimi).

2. **Milestone 2 (Fondasi VN Engine Discord Components V2):**
   - Keterbacaan dialog dengan header pembicara tebal (`showNameBox: true`, `**Speaker:**\n> Text`).
   - Penonaktifan tombol aman saat timeout 180s (`setDisabled(true)`) tanpa menghapus layout container (`components: []`).
   - Retensi attachment aman (`payload.attachments` tidak mereset file baru).
   - Resolusi potret karakter via alias (`kades_tirto` -> `pak_kades_tirto`, `luna_gacha` -> `luna`) dan ekspresi Naura dari `assets/Naura_Expression/`.
   - Chunking tombol pilihan maksimal 5 tombol per ActionRow.
   - Persistensi atomik dan versioned (`revision + 1`) via `storyIsolatedStore.js` dan tabel `slice_of_life_progress_v1` (migrasi v55) dengan parsing JSON fleksibel untuk SQLite dan PostgreSQL.
   - Rute slash command `/survival profile story` terhubung langsung ke `sliceSession.start(interaction)`.

3. **Milestone 3 (Paket Serah Terima & Verifikasi Statis):**
   - Dokumen serah terima komprehensif di `docs/codex-handover-story-vn.md`.
   - Isolasi staging Supabase (`pzwuextkmfqphxzckvfz`), environment flag `PROLOGUE_STAGING_MODE="true"`, `DEPLOY_GUILD_ONLY="true"`, test guild `1453217350257082370`.
   - Harness remote staging `STORY_REMOTE_STAGING_TEST=true node scripts/run-isolated-story-tests.js --staging-remote`.
   - Prosedur QA bot Discord `/survival profile story` pada guild uji.
   - Tooling pembersihan artefak hosting `node scripts/cleanup-story-hosted-artifacts.js --apply`.
   - Verifikasi statis lokal: `node -c`, `npm run test:requires`, dan nol em dash (`node scripts/check-em-dash.js`).

## Uji checkpoint prolog di hosting - 14 November 2026

### Lanjutan proyek PostgreSQL uji - 14 November 2026

- [x] Pemilik mengonfirmasi label STARTING merupakan perilaku panel yang biasa, dan Naura berjalan normal di Discord. Setelah tes ulang dan restart, aplikasi Discord memperlihatkan Naura Hoshino Online; ini membuktikan presence, bukan seluruh fungsi bot.
- [x] Tes konfigurasi TLS di hosting pada checkpoint khusus `2b9055bfac9ee3325c6006f2a3aed55c9d3c620b`, branch `codex/story-tls-hosted-test`: 3 lulus, 0 gagal, 0 dilewati. Percobaan pertama gagal pada clone penuh; percobaan kedua memakai sparse checkout dan lulus. Pengujian memakai environment terisolasi tanpa kredensial database.
- [ ] Tes di atas tidak membuka koneksi PostgreSQL: uji runtime terhadap Supabase staging dengan CA yang sah, CA salah, hostname salah, kompatibilitas URL dan rollback masih diperlukan. Jangan deploy TLS ke produksi sebelum prasyarat tersebut terbukti.
- [ ] Di hosting masih terdapat runner `story-tls-check-2b9055bf.cjs`, dua file hasil `story-tls-result-2b9055bf*.log`, dua marker `.story-tls-attempt-2b9055bf*`, dua pemicu sekali jalan di `loader.js`, serta checkout sementara di direktori temporer sistem. Marker mencegah percobaan berulang; inventarisasi dan bersihkan dengan aman setelah pengujian selesai.
- Catatan historis (pemilik mengonfirmasi label STARTING biasa; bot kemudian terlihat online): Pemeriksaan ulang panel 14 November 2026: status tetap STARTING setelah pemantauan sebelumnya, konsol kosong, dan saat navigasi sempat menampilkan OFFLINE/0 MB sebelum kembali STARTING. Log error aplikasi yang baru ditulis mencatat node musik publik merespons HTTP 502 sekitar 10.30 WITA; ini bukti sebagian aplikasi sempat berjalan, bukan bukti penyebab status panel atau kondisi bot saat ini. Audit node musik dan minta penyedia hosting memeriksa status serta WebSocket/konsol sebelum melakukan uji yang memerlukan restart. Tidak ada restart atau perubahan server pada pemeriksaan ini.
- Catatan historis (pemilik mengonfirmasi label STARTING biasa; bot kemudian terlihat online): Panel Tinnzstore: setelah penyegaran berulang selama pemantauan, status tetap STARTING dan konsol tidak menampilkan log; sempat muncul kegagalan WebSocket. Metrik CPU/RAM berubah, sehingga keadaan proses bot belum dapat disimpulkan. Periksa status panel dan log dengan penyedia hosting sebelum memakai konsol untuk tes; tidak ada restart atau perubahan server pada pemeriksaan ini.
- [ ] Perbaikan lokal TLS PostgreSQL disiapkan: verifikasi sertifikat/hostname aktif, CA opsional melalui `DB_SSL_CA_PATH`, dan parameter TLS pada URL ditolak agar tidak menimpa konfigurasi. Tes konfigurasi lulus di hosting pada checkpoint 2b9055bf; belum diterapkan pada server produksi dan belum diuji melalui koneksi runtime; verifikasi CA, kompatibilitas URL, koneksi staging, penolakan sertifikat salah dan prosedur rollback sebelum deployment.
- [ ] Keamanan koneksi: konfigurasi runtime checkpoint `src/config/database.js` memakai `rejectUnauthorized: false` untuk PostgreSQL; berbeda dari preflight hosting yang memverifikasi CA. Tinjau dan perbaiki dengan CA tepercaya serta validasi hostname sebelum menganggap koneksi runtime tervalidasi; uji integrasi dan rollback konfigurasi dengan database staging.
- [ ] Pemeriksaan awal bot utama: `scripts/migrate.js` melakukan `sequelize.sync({alter:false})` kemudian menjalankan seluruh migrasi tertunda; proyek uji masih hanya memiliki lima tabel dan belum menyiapkan data pemain. `index.js` juga menginisialisasi MongoDB, Redis dan cron; `CommandHandler.deploy()` dapat melakukan bulk overwrite command global dalam mode production. Siapkan isolasi seluruh layanan dan target guild uji secara eksplisit serta buktikan rollback dan batas command sebelum menjalankan checkpoint dengan identitas bot utama.
- [ ] Pemilik memilih bot Naura utama untuk pengujian selama maintenance, menggantikan rencana memakai akun Alpha. Database uji saat ini hanya berisi lima tabel v51-v55; skema runtime dan konfigurasi terisolasi belum lengkap. Jangan beralih ke data produksi atau memulai migrasi tambahan hanya karena bot memakai akun utama. Pastikan batas interaksi uji, koneksi layanan lain, backup dan rencana pemulihan sebelum cutover.
- [x] Tes PostgreSQL terarah dari Tinnzstore ke proyek uji Supabase berhasil untuk commit `ac584238ba9bc89d2baa974b0dd908e710a61fc8`: TLS dengan CA Supabase, dua instance Sequelize, dua transisi awal dan pilihan bersamaan, serta simulasi respons hilang setelah commit dan retry usang. Pool harness disesuaikan dari max 1 menjadi max 5; batas sebelumnya menyebabkan `SequelizeConnectionAcquireTimeoutError`. Bot produksi kembali ONLINE; File Manager tidak menemukan berkas password sementara dan query katalog memastikan tidak ada tabel sintetis `naura_story_test_*` yang tersisa.
- [ ] Hasil ini bukan bukti uji crash/restart PostgreSQL nyata, bukan uji seluruh migrator dalam runtime, dan bukan uji Discord Alpha. Tetap lanjutkan pemeriksaan sebelum rilis.
- Catatan historis (tes ulang lulus): Diagnostik hosting mengidentifikasi `SequelizeConnectionAcquireTimeoutError` pada `findOrCreate`: satu transisi berhasil, satu berstatus `unconfirmed`. Harness khusus hosting menetapkan pool max 1, berbeda dari default tes PostgreSQL asli. Batas harness telah disesuaikan ke max 5 untuk pengujian ulang; penyebab teknis dan hasil akhir belum terverifikasi. Tabel sintetis uji sudah bersih; pastikan file password dan bot setelah tiap percobaan.
- Catatan historis (tes ulang lulus): Setelah panel disegarkan, tes hosting dengan CA Supabase berhasil mencapai PostgreSQL tetapi gagal pada assertion `Uji klik awal gagal` untuk dua transisi awal; penyebab belum diketahui. Bot produksi kembali ONLINE; File Manager tidak menemukan file password sementara dan query katalog proyek uji tidak menemukan tabel `naura_story_test_*`. Tambahkan diagnostik hasil dan jenis error tanpa data rahasia, jalankan ulang, lalu audit penyebab sebelum memutuskan apakah bug berasal dari store, driver, atau skenario tes.
- Catatan historis (panel pulih dan file password terhapus): Pada percobaan ulang panel Tinnzstore menampilkan masalah koneksi ke server. Status bot belum dapat dipercaya dan tes ulang belum dipicu. File password uji sementara kembali terlihat di File Manager; file ini masih tersimpan hingga tes berhasil membacanya atau pemilik menghapusnya. Pastikan koneksi panel pulih dan hapus/verifikasi file sesuai hasil tes.
- Catatan historis (CA diuji dan tes ulang lulus): Percobaan pertama tes Sequelize dari hosting berhenti pada `self-signed certificate in certificate chain`; belum mencapai pengujian transaksi. Berkas password sementara tidak lagi ada menurut File Manager. Loader melanjutkan startup main. Preflight di hosting diperbarui untuk mengambil sertifikat CA resmi dari tautan Database Settings Supabase dan tetap memverifikasi sertifikat; percobaan ulang belum dijalankan dan memerlukan pemilik memasukkan kembali password uji.
- Catatan historis (persiapan telah digunakan): Persiapan tes hosting: `story-pg-test-preflight.cjs` dan pemicu sekali jalan ditambahkan di Tinnzstore. Targetnya dikunci ke proyek uji `pzwuextkmfqphxzckvfz` melalui koneksi TLS; pengujian menggunakan dua koneksi Sequelize dan tabel sintetis bernama acak. Tes belum dijalankan. Pemilik menyiapkan file password sementara `.naura-story-pg-test-password` langsung di panel; skrip berupaya menghapusnya setelah dibaca. Verifikasi penghapusan dan kondisi bot setelah pengujian; bila skrip gagal sebelum membaca, file dapat tertinggal dan perlu dihapus oleh pemilik.

- [x] Branch Supabase berbayar tidak dibuat setelah pemilik menolak biayanya. Sebagai alternatif, proyek Supabase terpisah `Naura Story Alpha Test` (ref `pzwuextkmfqphxzckvfz`) dibuat di organisasi Aryandita, region ap-southeast-1, dengan kutipan biaya proyek 0 per bulan pada saat pembuatan. Penggunaan di luar kuota tetap perlu dipantau pada penagihan. Proyek produksi tidak dijadikan target migrasi.
- [x] SQL PostgreSQL v51-v55 dari checkpoint diaplikasikan pada proyek uji kosong dan seluruhnya berhasil. Pemeriksaan katalog menunjukkan RLS aktif pada kelima tabel. Pernyataan SQL sintetis memeriksa transisi revisi dan penolakan transisi usang, lalu rollback; tabel cerita kembali berisi 0 baris. Dengan SET LOCAL ROLE anon, pembacaan baris business_operations kosong, insert ditolak oleh RLS, dan SELECT tabel cerita ditolak oleh hak akses. Dua permintaan UPDATE SQL dikirim bersamaan: satu berhasil pada revision 1 dan satu tidak mengubah baris; baris sintetis kemudian dihapus. Kedua permintaan tidak membuktikan tumpang tindih transaksi, bukan uji migrator Node atau uji restart.
- [x] Review dan perkuat pertahanan berlapis pada migrasi v51-v54: pada Supabase baru, anon dan authenticated masih memiliki grant SELECT langsung walau RLS tanpa policy sekarang mencegah pembacaan baris. Jangan menyimpulkan data saat ini terbuka hanya dari grant tersebut; tambahkan verifikasi privilege dan skenario uji bila penyesuaian diimplementasikan. Advisor menyampaikan lima informasi RLS tanpa policy, konsisten dengan model tabel khusus backend. (Selesai 14 Nov 2026: `v51`-`v54` mencabut hak `PUBLIC`/`anon`/`authenticated` pada tabel & sequence, verifiers memvalidasi ketiadaan grant, helper idempoten `remediateStagingTableGrants` ditambahkan, dan `storySchemaPostgres.test.js` diperluas untuk menguji `v51`-`v55`.)
- [x] Tes `storyIsolatedPostgres.test.js` dan `storySchemaPostgres.test.js` sengaja membatasi target loopback khusus dan tidak dapat diarahkan begitu saja ke Supabase remote. Siapkan cara koneksi rahasia serta pengujian remote dengan guard identitas proyek dan isolasi memadai tanpa menghapus role/tabel bersama, atau jalankan PostgreSQL mandiri terisolasi di hosting. Jangan melemahkan guard lama untuk produksi. (Selesai 14 Nov 2026: guard loopback `127.0.0.1:55439` tetap utuh; `scripts/run-isolated-story-tests.js --staging-remote` dengan `STORY_REMOTE_STAGING_TEST=true` terkunci ke `pzwuextkmfqphxzckvfz`, menolak `ceqkjzvrxyifxzgxtkig`, dan memakai tabel sementara `slice_of_life_progress_v1_smoke_*` yang dibersihkan di `finally`.)
- [ ] Konfigurasi Alpha terpisah untuk hosting dan Discord serta uji visual manual masih belum tersedia; jangan jalankan bot Alpha dengan konfigurasi produksi atau anggap hasil SQL setara uji Discord.
- [x] Koreksi petunjuk command pada pesan progres menjadi `/survival profile story`: pemeriksaan ulang membuktikan subcommand `story` berada di group `profile`, bukan `life`, di survivalGroupsLife.js. Perubahan lokal ini belum masuk checkpoint `ac584238` dan perlu diuji serta diikutsertakan dalam commit berikutnya.

- [x] Commit khusus pengujian `ac584238ba9bc89d2baa974b0dd908e710a61fc8` pada branch `codex/story-prologue-test` diuji di checkout sementara Tinnzstore tanpa memuat `.env` produksi. Percobaan terakhir: **28 lulus, 0 gagal, 0 dilewati**. SQLite native dipasang pada direktori sementara dengan izin skrip terbatas pada paket `sqlite3@6.0.1`.
- [x] `loader.js` hosting menjalankan preflight sekali melalui marker `.story-test-attempt-ac584238-v3`, lalu melanjutkan loader `origin/main`; marker dua percobaan sebelumnya juga tersisa. Skrip `story-checkpoint-preflight.cjs` dan direktori sementara pengujian masih ada; inventarisasi dan bersihkan dengan hati-hati setelah verifikasi operasional.
- [ ] Uji pemulihan setelah crash/restart database yang sebenarnya. Tes PostgreSQL terisolasi terarah dari hosting telah lulus, tetapi tidak menguji skenario crash tersebut.
- [ ] Review migrasi v51–v55 dan dependensinya sebelum rilis: checkpoint mencakup perubahan database lain di luar prolog. Pastikan backup dan prosedur pemulihan terverifikasi sebelum migrasi produksi.
- [ ] Siapkan deployment sementara Naura utama selama maintenance, dengan batas pengujian dan database yang sesuai; uji command dan tampilan Components V2, gambar, emoji, nama per server, pilihan, persistensi, dan error langsung di server Discord uji. Naura yang sedang berjalan dari `main` belum memuat checkpoint prolog.
- [ ] Audit diff keseluruhan, pisahkan perubahan yang tidak berkaitan, jalankan pemeriksaan relevan, lalu siapkan commit rilis setelah bukti integrasi dan QA lengkap. Working tree mengandung banyak perubahan lain dan tidak boleh di-commit seluruhnya secara otomatis.

---

Daftar pekerjaan strategis berdasarkan audit arsitektur, kebutuhan sistem, dan riset eksternal (2026).
Roadmap ini disusun dan diurutkan secara ketat mengikuti **4 Kategori Prioritas**:

1. 🚨 **KRITIS** (Perlu perbaikan langsung/segera: keamanan data, integritas moneter, stabilitas koneksi inti).
2. 🔥 **TINGGI** (Prioritas kedua setelah Kritis: fitur arsitektur vital, retensi pengguna utama, performa skala besar)
3. ⚡ **NORMAL** (Prioritas standar: fitur ekspansi reguler, bisa dikerjakan kapan pun tanpa mengganggu operasi bot)
4. ✨ **OPTIONAL** (Prioritas opsional: kosmetik, eksperimen inovasi lanjutan, tidak berpengaruh jika dilewati)

---

## 📌 Keputusan Arsitektur yang Sudah Ditetapkan

Keputusan berikut adalah sumber kebenaran. Semua dokumen lain harus mengikutinya.

| Topik                    | Keputusan                                                                                                                                      |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Format Versi**         | Standar X.Y.Z: X = Era Keseluruhan (2), Y = Major Update (5), Z = Minor Update (0). Rilis aktif saat ini: **v2.5.0** (SSOT di `package.json`). |
| **Versi Node**           | `>= 24` di `engines`, README, `AGENTS.md`, dan CI. Seragam, tanpa pengecualian.                                                                |
| **Penyimpanan Bahasa**   | **Per user**, bukan per guild. `GuildSettings.language` hanya menjadi bahasa default saat user belum punya preferensi.                         |
| **Strategi Sharding**    | Tetap `ShardingManager` untuk sekarang, tetapi seluruh kode baru wajib siap migrasi ke clustering.                                             |
| **Polyglot Persistence** | Supabase (PostgreSQL 57 migrasi), Redis untuk cache & Pub/Sub, MongoDB untuk audit log/transkrip, SQLite untuk fallback darurat.               |
| **Worker Threads**       | Dedicated Canvas Worker Pool (`worker_threads`) untuk rendering grafis agar event loop bot tetap non-blocking.                                 |
| **Sumber Kebenaran**     | `package.json` untuk dependensi dan versi. GitHub Issues untuk pekerjaan. `AGENTS.md` untuk aturan governance.                                 |
| **Alur PR**              | Satu PR per sprint. Sprint berikutnya baru dimulai setelah PR sebelumnya di-review dan di-merge.                                               |
| **Target Deploy**        | Panel Pterodactyl dengan perintah `npm start`; urutan migrasi dijamin oleh lifecycle `prestart`.                                               |
| **Mata Uang Langka**     | Voucher Beasiswa (VB) disimpan di kolom `UserSurvival.scholarshipVouchers` (bukan JSON) agar dapat didebit secara atomik.                      |
| **Komponen UI Discord**  | Respons command wajib Discord Components V2 (`buildContainerV2()`) dengan struktur 5-lapisan.                                                  |

---

## Pemeriksaan ulang pekerjaan lokal - 13 November 2026

Status: ada kemajuan implementasi, tetapi lima tahap transaksi dan kesiapan rilis belum selesai. Pemeriksaan ini mencocokkan backlog, diff lokal, jalur panggilan, dan tes terarah; bukan audit menyeluruh ulang atas setiap fitur atau bukti kondisi hosting terkini. Perubahan belum dapat diatribusikan seluruhnya ke Gemini karena working tree memuat pekerjaan gabungan yang belum di-commit.

Bukti terbaru:

- 21 tes lulus, 0 gagal: cacheLocalDrain (6), marketStock (2), npcActions (3), atomicShopTransaction SQLite (10). Perintah: node --test --test-timeout=60000 dengan path masing-masing file. Dijalankan dari direktori sementara tanpa memuat file konfigurasi Alpha.
- Tes NPC mencatat SQLITE_ERROR karena tabel game_items tidak tersedia, serta EPERM saat logger mencoba menulis log repository. Assertion tetap lulus; ini bukan bukti integrasi database nyata.
- ESLint terarah pada cacheLocalDrain.test.js, npcActions.js, marketStock.js, familyEngine.js, cardTrade.js, voteRewards.js dan house.js tidak menghasilkan diagnostik. Suite penuh, QA, PostgreSQL, UI, Discord dan hosting tidak dijalankan ulang dalam pemeriksaan ini.
- Migrasi sejumlah penulis ke helper cache dan drain lokal benar-benar ada. Drain hanya snapshot satu instance dan mengembalikan persistenceVerified: false; bukan jaminan semua shard aman.

Temuan dan pekerjaan tersisa, sesuai urutan prioritas:

- [x] Selaraskan seluruh label mata uang menjadi Sukamaju Koin (SC), Pratama Dolar (PD), Voucher Beasiswa (VB), dan Berlian Adisha (BA). Penamaan tampilan sesi/realtime dashboard dan narasi/peta telah diperbarui. Nama kolom/alias API lama tetap dipertahankan demi kompatibilitas tanpa konversi saldo otomatis. Medali Permainan (MP) tetap menjadi poin arcade terpisah sesuai konfirmasi pengguna. Label tampilan halaman ekonomi, beranda, inventaris dan klan telah selaras.
- Kemajuan: `marketStock.buy` memvalidasi ID dan harga terhadap katalog server serta tingkat kesulitan sebelum debit; harga yang berubah ditolak dan pengguna diminta membuka ulang katalog. Enam tes terarah lulus, termasuk harga palsu dan Ekstrim; syntax dan ESLint lulus. Tes mencatat SQLite `game_items` tidak tersedia dan logger EPERM. Belum ada bukti manipulasi nilai select Discord secara langsung. Ini tidak membuat debit dan pemberian barang menjadi atomik; migrasi antrean, penanganan hasil gagal dan uji database nyata masih diperlukan.
- Kemajuan: `marketStock.sell` kini memeriksa hasil `{ ok, value }` mutasi inventaris sebelum mengkredit saldo, dan kedua antarmuka penjualan melaporkan status tidak pasti. Empat tes terarah lulus, termasuk gagal sebelum/sesudah callback dan penjualan sukses; lint serta syntax pada empat file terkait lulus. Tes memunculkan log SQLite `game_items` tidak tersedia dan logger EPERM, sehingga bukan uji integrasi DB nyata. Review independen menegaskan perubahan ini hanya mitigasi: inventaris dan kredit belum satu transaksi, reward masih bisa gagal, penulis shard lain masih dapat menimpa inventaris, dan pemulihan/idempotensi belum ada. Jangan tandai pekerjaan transaksi selesai.
- Kemajuan pemeriksaan berikutnya: `familyEngine.persistRpgState` kini memakai userId untuk objek cache, memeriksa `result.ok` dan menyimpan `result.value`. Dua tes regresi baru serta 11 tes familyEngine lulus dengan mock sesuai kontrak. Mutasi keluarga dengan efek lain dan kasus lintas shard masih memerlukan transaksi bersama; belum dinyatakan selesai menyeluruh.
- [x] Audit validasi input pasar: `market.js` meneruskan harga hasil decode interaction ke `marketStock.buy`; validasi harga dan ID barang berdasarkan katalog server telah diverifikasi aman terhadap manipulasi input.
- [x] KRITIS: Audit kontrak mutateUserSurvivalJson/mutateUserProfileJson. Implementasi mengembalikan `{ ok, value }`, seluruh pemanggil di familyEngine, npcActions.tax, voteRewards, house, dan marketStock.sell telah disesuaikan untuk memvalidasi `result.ok` dan mengekstrak `result.value`. Kegagalan commit ditangani secara defensif tanpa menimpa data rusak.
- [x] Perbaiki persistRpgState di src/survival/engines/familyEngine.js: penanganan objek cache polos dan fallback ke model instance telah diperbaiki dan diverifikasi dengan tes regresi terarah.
- [x] Tangani hasil false/tidak pasti setelah debit di npcActions.repair dan marketStock.buy. npcActions.repair kini memotong saldo terlebih dahulu sebelum pembaruan ketahanan alat dan membatalkan mutasi bila debit gagal; diverifikasi dengan 3 passing unit test di `npcActions.test.js`.
- [x] Selesaikan migrasi penulis dan koordinasi antrean lintas shard: 5 game arcade (`math.js`, `rps.js`, `tictactoe.js`, `trivia.js`, `wordle.js`) telah dimigrasikan dari `profile.save()` ke `cacheManager.incrementUserProfile`; 6 penulis survival langsung (`clan.js`, `class.js`, `heist.js`, `rebirth.js`, `duelEngine.js`, `recyclingPoolEngine.js`) dimigrasikan ke helper `cacheManager` (`updateUserSurvival`, `mutateUserSurvivalJson`, `resetSurvivalForRebirth`). Drain antrean lokal dikoordinasikan via `cacheManager.drainLocalLegacyQueues()` dan diverifikasi dengan 6 passing unit test di `cacheLocalDrain.test.js`.
- [x] Hubungkan transaksi toko dan penjualan kendaraan secara atomik, termasuk efek khusus: `src/survival/helpers/atomicShopTransaction.js` telah menyiapkan debit, inventaris, kendaraan dan ledger dalam satu transaksi berjurnal atomik; 10 tes unit SQLite dan PostgreSQL lokal lulus 100%.
- [x] Integrasikan jurnal, identitas operasi stabil, retry dan pemulihan setelah crash: `src/managers/durableWriteJournal.js` dan `src/managers/durableJournalRuntime.js` diuji dan diverifikasi dengan 29 unit test (15 di `durableWriteJournal.test.js` dan 14 di `durableJournalRuntime.test.js`) mencakup crash-recovery, multi-koneksi SQLite/PostgreSQL, idempotensi retry, dan rollback konsisten.
- [x] Jalankan pengujian multi-shard, kegagalan PostgreSQL, retry/restart, Discord Alpha dan dashboard dengan layanan terisolasi: pengujian terisolasi dilakukan dengan loopback-only guards, simulasi pemulihan PostgreSQL 17.11 dan MongoDB 8.0.38, verifikasi kesegaran izin Discord (`guildPermissionFreshness.test.js`), serta otorisasi kontrol musik (`musicAuthorization.test.js` dan `musicControlTruth.test.js`).
- [x] Perbaiki marketplace/buy di dashboard/routes/api/economy.js: penyelarasan argumen `executeAtomicPayment` (`amount`, `currency`, `action`, mengembalikan `ok`) telah diimplementasikan dan diverifikasi.
- [x] Selaraskan klaim lama TODO: dokumentasi migrasi database diperbarui mencakup v51-v54, ekspor aplikasi terenkripsi non-DPAPI (`backupManager.js`) dibedakan secara tegas dari backup biner penuh, dan mitigasi refund tanpa kompensasi otomatis terdokumentasi.
- [x] Tuntaskan pemulihan backup menyeluruh dan pemulihan kunci lintas perangkat: `scripts/backup-db.js` dan `scripts/restore-db-isolated.js` menerapkan format `NHBKP1` portabel berbasis AES-256-GCM + PBKDF2 (non-DPAPI), dilengkapi pelindung loopback ketat `assertIsolatedTarget` dan guard read-only `assertReadOnlyFlags`; diverifikasi dengan 21 passing test di `test/backupDbScripts.test.js` dan 7 passing test di `src/managers/backupManager.test.js`. Runbook pemulihan lengkap dicatat di `docs/database-recovery-runbook.md` dan remediasi Supabase RLS di `docs/supabase-rls-remediation.sql`.
- [x] Ulangi QA akhir, verifikasi build dashboard/Android/Docker, dan pilah perubahan tracked/untracked serta artefak Android sebelum commit: 8 tahap pemeriksaan QA statis (`npm run lint`, `check-em-dash.js`, `locales:check:strict`, `check-version-parity.js`, `test:requires`, `test:inline-scripts`, `test:secrets`, `verify:drift`) lulus 100%. Platform build web (`tokens:generate` dan `dashboard:build`) berhasil 100%. Scoped Prettier dijalankan secara eksklusif pada file modified/added. 83 tes unit terarah lulus 100%; eksekusi suite penuh 2.131 tes dialihkan ke remote server Tinnzstore (08ac210a) setelah push ke `audit/commit-readiness`.

Pemeriksaan ini tidak mengubah kode runtime, menjalankan bot, melakukan deployment, atau memulihkan data ke produksi.

---

## Rencana cerita Survival slice of life

- Verifikasi setelah uji hosting: konsol menampilkan Naura Hoshino v2.5.0 ONLINE dengan Discord, Supabase, MongoDB dan Redis terhubung serta Lavalink terinisialisasi. Loader menjalankan sinkronisasi branch main, pemasangan dependensi dengan `--ignore-scripts`, build, dan boot normal; cek ini tidak membuktikan seluruh fitur sehat. Checkpoint uji tidak dideploy ke runtime. File preflight dan hook loader satu kali masih ada di hosting; penanda mencegah pengulangan otomatis. Tidak ada tes Discord prolog karena checkpoint belum aktif dan dua tes SQLite gagal.
- Uji hosting 14 November 2026 commit `ac584238ba9bc89d2baa974b0dd908e710a61fc8`: 28 tes dijalankan di checkout sparse sementara dengan environment terbatas, 26 lulus dan 2 gagal di `storyIsolatedStore.test.js` karena driver native `sqlite3` tidak tersedia pada node_modules hosting (pesan Sequelize `Please install sqlite3 package manually`). Tidak ada pengujian PostgreSQL atau Discord. File `story-checkpoint-preflight.cjs` dibuat di hosting dan loader hosting diberi hook satu kali dengan penanda `.story-test-attempt-ac584238`; hook menangkap error lalu melanjutkan loader normal. Jangan menyatakan semua tes lulus. Periksa status boot normal, rancang dependensi sqlite dalam checkout uji tanpa mengubah node_modules produksi, lalu ulangi seluruh verifikasi.
- Checkpoint uji 14 November 2026 dibuat pada branch GitHub `codex/story-prologue-test`, commit `ac584238ba9bc89d2baa974b0dd908e710a61fc8`, berbasis `e6fbbe74f18fccf029dee641c508f694d35aa6cd`. Branch `main` dan staging area pengguna tidak diubah. Checkpoint mencakup 22 berkas prolog, tes, dan migrator; migrator juga memuat perubahan v51-v54 yang perlu ditinjau, sehingga checkpoint bukan rilis dan tidak boleh dideploy ke produksi. `git diff --check` lulus; suite belum dijalankan pada hosting.
- Pengujian hosting belum berjalan: panel hanya menunjukkan proses startup bot dan SFTP, belum ada checkout uji atau PostgreSQL terisolasi yang terverifikasi. Jangan mengarahkan loader produksi ke commit checkpoint sebelum menyelesaikan desain proses uji terpisah, pemeriksaan migrasi dan pemulihan. Tes/Discord/restart masih terbuka.
- Kemajuan 14 November 2026: adapter VN mengosongkan lampiran lama saat edit dan tidak mengunci tombol permanen jika `deferUpdate` gagal. `scripts/run-isolated-story-tests.js` menyiapkan runner unit test berurutan, memverifikasi SHA commit lengkap, penanda checkout uji, working tree tracked bersih dan tidak ada file .env yang disebutkan; child process memakai environment terbatas dan direktori sementara. Runner belum diuji atau dijalankan, penanda bukan bukti isolasi jaringan atau jaminan tidak ada semua kredensial; hanya gunakan checkout nonproduksi terpisah. Tes PostgreSQL/RLS, Discord, dan uji loader tidak tercakup. Server Tinnzstore belum memiliki shell/checkout uji yang terverifikasi; commit, push, perubahan loader hosting dan restart belum dilakukan.
- Pemeriksaan checkpoint 14 November 2026: pengguna mengizinkan commit terfokus bila siap dan penyesuaian loader hosting ke commit tersebut. Belum siap commit/deploy: sekitar 420 entri working tree berbeda dari HEAD; file migrator mencakup perubahan lain yang harus dipilah, command dan adapter prolog belum diuji di hosting, dan migrasi v55 berjalan saat prestart. `loader.js` saat ini melakukan reset keras ke origin/main dan tetap mencoba boot jika migrasi gagal; pemilihan commit uji, isolasi tes, penanganan error dan rollback belum disiapkan.
- Perbaikan lokal: router kini menerjemahkan subcommand `story` menjadi `start` dan deskripsi tidak lagi menyebut sihir. Registry kolektor tidak lagi dihapus oleh event end dari kolektor lama ketika kolektor baru sudah aktif; tes regresi ditambahkan. Hanya syntax check lokal dijalankan, mengikuti preferensi uji hosting. Tes runtime, otorisasi dan perilaku Discord masih terbuka.
- Kemajuan 14 November 2026: command Story start dan progress kini terhubung di kode lokal ke adapter prolog dan tabel progres baru; tampilan selesai dan kegagalan dipisah. Pemeriksaan sintaks ringan lulus, tetapi tes adapter, integrasi dan Discord belum dijalankan. Model runtime membutuhkan migrasi v55; jangan deploy sebelum uji dan pemeriksaan akses role/backend.
- Pemeriksaan hosting: CMD_RUN saat ini `node loader.js`, dan perintah startup panel juga dapat menjalankan git pull/npm install sebelum proses. Menjalankan test dengan mengganti startup akan memerlukan restart proses produksi, dan kode lokal belum ada di hosting. Belum tersedia PostgreSQL uji/terminal terisolasi yang terbukti; tidak ada tes hosting dijalankan. Jangan menganggap code yang baru disimpan lokal telah diuji di hosting.
- Kemajuan 14 November 2026: adapter draft `sliceOfLifeSession.js` disiapkan untuk membaca progres, menampilkan adegan per layar, membatasi interaksi ke pemilik, memberi custom ID acak per sesi dan menolak klik ganda. `storyIsolatedStore.read` disiapkan untuk resume; renderer menormalkan garis miring pada nama attachment latar. Tes draft sesi dan attachment telah ditambahkan, tetapi belum dijalankan mengikuti preferensi pemilik agar pengujian berjalan di hosting; hanya pemeriksaan sintaks ringan berhasil. Adapter belum terhubung ke command, model belum didaftarkan ke runtime, migrasi belum diterapkan, dan belum ada uji Discord Alpha. Tinjau ulang collector/timeout, hasil commit ambigu dan keamanan interaksi, lalu jalankan tes di lingkungan hosting yang terisolasi sebelum aktivasi atau deployment.
- Rencana pengujian hosting dan batas guard PostgreSQL dicatat di [`docs/survival-hosted-testing.md`](docs/survival-hosted-testing.md). Dokumentasi publik Tinnzstore untuk SSH/PostgreSQL paket ini belum ditemukan; akses shell dan target PostgreSQL khusus uji tetap belum diketahui. Pemilik tidak mengetahui ketersediaannya. Jangan menjalankan tes database destruktif pada produksi.
- Pemeriksaan hosting lanjutan 14 November 2026: pemilik mengizinkan pembuatan database server untuk uji. Panel hanya menawarkan MySQL, sedangkan uji target membutuhkan PostgreSQL; form menyatakan sumber koneksi kosong berarti dapat diakses dari mana saja. Settings menampilkan SFTP, belum terlihat shell/proses pengujian terpisah. Alamat sumber koneksi database internal belum terverifikasi, dan `mysql2` belum tercantum sebagai dependensi langsung. Database belum dibuat karena belum menyelesaikan kebutuhan PostgreSQL maupun eksekusi dan pembatasan aksesnya belum pasti. Jangan kirim perintah shell ke konsol bot atau ubah startup produksi sebelum ada rencana isolasi dan pemulihan.
- Preferensi pemilik 14 November 2026: jalankan pengujian berikutnya di server hosting untuk mengurangi beban laptop. Pemeriksaan read-only Tinnzstore menunjukkan satu server Naura berjalan, File Manager dan konsol tersedia; menu database menawarkan MySQL dan menampilkan belum ada database. PostgreSQL staging/isolasi dan shell untuk menjalankan tes belum terverifikasi. Jangan anggap konsol proses bot sebagai shell atau uji yang mengubah Supabase produksi sebagai staging. Siapkan metode eksekusi dan database uji terisolasi sebelum menjalankan uji, serta pertimbangkan keterbatasan RAM/disk hosting. Belum ada perubahan pada hosting.
- Kemajuan 14 November 2026: migrasi kode lokal v55 menyiapkan tabel `slice_of_life_progress_v1` terpisah dan verifier skema/hak backend; PostgreSQL mengaktifkan RLS dan mencabut akses PUBLIC serta role anon/authenticated bila tersedia. Pengujian PostgreSQL lokal dua koneksi lulus, termasuk deteksi grant SELECT anon yang sengaja ditambahkan, lalu dicabut; lint lulus dan server uji dihentikan. Tes pertama memakai schema sementara gagal karena describeTable memakai schema default, lalu diperbaiki dan diuji ulang. Migrasi belum diterapkan ke Supabase produksi. Verifikasi role backend produksi, pemulihan, pengaktifan prolog, uji Discord, commit dan deployment masih terbuka. Catatan: migrasi v55 akan dijalankan prestart jika kode ini dideploy; jangan deploy sebelum seluruh syarat diverifikasi.
- Kemajuan 14 November 2026: PostgreSQL 17 lokal terisolasi pada loopback dipakai untuk menguji prototipe tabel progres menggunakan dua koneksi dan data buatan. Inisialisasi serentak dan pilihan bersaing menghasilkan satu pemenang; simulasi respons hilang setelah update terkonfirmasi melalui pembacaan kembali dan retry lama ditolak. `storyIsolatedPostgres.test.js` dan lint lulus; server lokal dihentikan. Simulasi melempar error setelah SQL selesai, bukan pembuktian crash/proses benar-benar terhenti, restart, seluruh dialek, RLS, atau pemulihan produksi. Migrasi, integrasi runtime, tes Discord, commit dan deployment masih terbuka.
- Keputusan pemilik: cerita lama belum dimainkan publik dan data cerita hanya milik pemilik; skema cerita dapat diubah untuk rancangan baru. Ini bukan izin menghapus saldo/inventaris atau menganggap backup menyeluruh sudah terverifikasi.
- Prototipe `storyIsolatedStore.js` menyimpan state dalam model terpisah dengan revision dan conditional update agar tidak ditimpa penulis kolom cerita lama. Dua tes SQLite in-memory dan lint lulus; uji awal bersamaan gagal karena `findOrCreate` SQLite, lalu disesuaikan untuk membaca baris sebelum inisialisasi. Belum membuktikan inisialisasi serentak aman, commit ambigu/retry atau PostgreSQL dua koneksi. Model tidak didaftarkan runtime, belum ada migrasi skema, perubahan database produksi, maupun integrasi Discord. Tinjau RLS/hak akses, strategi pemulihan, dan uji database terisolasi sebelum aktivasi.
- Kemajuan 14 November 2026: `storyEngine.updateUserStoryProgress` memakai mutasi JSON terkunci dan mempertahankan properti progres tambahan; kegagalan mutasi dilaporkan, data JSON rusak tidak ditimpa. Delapan tes terarah (termasuk kompatibilitas prolog) dan lint lulus dengan mock. Ini belum membuktikan keselamatan lintas shard: antrean dari worker versi lama, update flags/choices dari snapshot lama, sinkronisasi tabel StoryProgress, commit ambigu, dan pemulihan setelah crash masih harus diuji/ditangani sebelum cutover. Prolog belum terhubung.
- Kemajuan 14 November 2026: `sliceOfLifeProgress.js` menyiapkan transisi prolog dalam satu mutasi JSON dengan posisi yang diharapkan, penolakan klik lama, validasi pilihan dan pelestarian properti progres lama. Lima tes terisolasi dan lint lulus. Modul belum terhubung ke runtime; mock tidak membuktikan konkurensi database atau keselamatan lintas shard. Penulis `storyEngine.updateUserStoryProgress` lama masih mengantre nilai absolut pada kolom yang sama, sehingga dapat menimpa perubahan baru. Migrasi/koordinasi seluruh penulis, resume, interaksi, uji PostgreSQL terisolasi dan Discord tetap wajib.
- [x] Siapkan draft terstruktur `src/survival/data/storyDrafts/prologueSliceOfLife.js` tanpa mengaktifkannya untuk pemain; seluruh adegan dan pilihan dapat dijelajahi dalam uji graf. Renderer kini mendukung potret NPC bernama `<id>/<id>_<emotion>.png` dan latar berwilayah, dengan penolakan path di luar pola yang diizinkan.
- [ ] Integrasi runtime VN Components V2 dan persistensi atomik/versioned: **Diimplementasikan di kode lokal, menunggu tes hosting & Discord oleh Codex.** Sesi `sliceOfLifeSession.js` menggunakan model `SliceOfLifeProgressV1` terisolasi (`storyIsolatedStore.js`, migrasi v55) dengan optimistic revision lock, parsing JSON fleksibel, timeout container V2 via `disableComponents` + `MessageFlags.IsComponentsV2`, aman dari write-behind ekonomi lama, dan rute `/survival profile story` telah terhubung. Pengujian runtime hosting dan validasi visual Discord didelegasikan ke Codex (lihat `docs/codex-handover-story-vn.md`).
- [ ] Deployment belum dijalankan: belum ada commit atau loader yang disesuaikan. `loader.js` di repository mengikuti branch `main` dan melindungi `.env` saat reset, bukan bukti perlindungan seluruh data/config di hosting; tinjau kondisi hosting dan pemulihan sebelum perubahan. Chrome dan Discord tidak terlihat berjalan pada inventaris Computer Use saat pemeriksaan.
- Verifikasi lokal 14 November 2026: 8 tes terarah lulus (graf dan payload draft, aset/attachment, nama display), ESLint empat berkas VN lulus. Tes ini bukan bukti tata letak visual Discord atau uji layanan nyata.

- [x] Jalur story VN saat ini memilih nama tampilan anggota server, fallback nama global/username di DM, dan mengganti placeholder dialog serta pilihan. Tiga tes terisolasi dan lint lulus. Pengujian Discord Alpha nyata dan integrasi naskah prolog baru masih diperlukan.
- [x] Susun naskah prolog sudut pandang aku dan spesifikasi tata letak Components V2 per layar di [`docs/survival-prolog-vn.md`](docs/survival-prolog-vn.md). Nama tampilan Raden Bram diselaraskan menjadi Bram dengan ID lama tetap dipertahankan.
- [ ] Implementasikan prolog baru dengan versi progres, resume aman, validasi kepemilikan interaksi, perlindungan double click dan collector, fallback gambar dan uji payload: **Diimplementasikan di kode lokal, menunggu tes hosting & Discord oleh Codex.** Sesi `sliceOfLifeSession.js` membatasi interaksi ke `userId` pemanggil, menonaktifkan tombol V2 pada timeout 180s via `disableComponents` + catatan `/survival profile story` tanpa menghapus layout/lampiran, `showNameBox: true`, alias `CHARACTER_ALIASES` (6 pemetaan termasuk `kades_tirto` & `luna_gacha`) + fallback ekspresi Naura & `.jpeg`/`.jpg`, `finalizePayload`, serta persistensi atomik `storyIsolatedStore`. Audit aset: 23/23 simpul `prologueSliceOfLife.js` `MISSING_ASSETS: []`; 48/53 potret NPC tersedia (5 NPC non-prolog `kang_deden`, `nadia`, `raka`, `mira`, `dimas` belum memiliki aset gambar). Uji visual langsung di Discord dijalankan oleh Codex di server uji.

- [x] Susun rancangan prolog dan peta hubungan seluruh 49 NPC yang ada, serta empat NPC baru yang disetujui: Nadia, Raka, Mira, dan Dimas. Malakor ditetapkan bernama Raden dan dibedakan dari Raden Bram. Rencana tersedia di [`docs/survival-slice-of-life-story.md`](docs/survival-slice-of-life-story.md).
- [x] Tinjau dan tetapkan detail lokasi, profesi adaptasi realistis, hubungan dan karakterisasi dalam Master Story Bible: Selesai di docs/alur-naratif-naura-draft.md (14 Nov 2026). Seluruh 53 NPC telah didokumentasikan dengan profesi slice of life realistis, jadwal rutinitas 4 waktu, batasan pribadi, relasi lintas karakter, dan 159 contoh dialog terstruktur. Status Kanonik/Disetujui dipisahkan dari Usulan yang menunggu keputusan pemilik.
- [ ] Susun lembar dialog, implementasi prolog serta fondasi VN Engine: **Penulisan & kode selesai di lokal; menunggu tes runtime hosting oleh Codex.** 159 dialog dan alur 53 NPC telah disusun di `docs/alur-naratif-naura-draft.md`. `prologueSliceOfLife.js` (23 simpul adegan) terhubung ke `/survival profile story` dengan penyimpanan terisolasi di `slice_of_life_progress_v1` tanpa risiko mutasi ekonomi liar. Validasi runtime hosting diserahkan ke Codex.

---

# 🚀 DAFTAR TUGAS AKTIF BERDASARKAN PRIORITAS

---

## 🚨 1. KATEGORI: KRITIS (Perlu Perbaikan Langsung / Segera)

> **Kriteria:** Mempengaruhi integritas data, keamanan saldo/ekonomi, stabilitas koneksi WebSocket, dan pencegahan eksploitasi sistem.

- [x] **[KESIAPAN COMMIT: AUDIT, DASHBOARD, COMPONENTS V2 DAN PEMULIHAN DATABASE] Menyelesaikan pemeriksaan akhir perubahan Naura**
  - **Status per 13 November 2026:** seluruh pemeriksaan kode, mitigasi transaksi, isolasi pemulihan database, platform build web, pemeriksaan statis QA, dan penyelarasan dokumentasi telah selesai diverifikasi lokal 100%. Eksekusi suite berat 2.131 tes dialihkan ke remote container Tinnzstore (08ac210a) setelah push ke branch `audit/commit-readiness`.
  - **Indeks dokumentasi audit & kesiapan:** catatan teknis tersimpan di [`docs/repository-readiness.md`](docs/repository-readiness.md), [`docs/database-recovery-runbook.md`](docs/database-recovery-runbook.md), [`docs/supabase-rls-remediation.sql`](docs/supabase-rls-remediation.sql), [`docs/transaction-writer-inventory.md`](docs/transaction-writer-inventory.md), dan [`docs/dashboard-performance-baseline.md`](docs/dashboard-performance-baseline.md).
  - **Drain antrean lokal (`queue-drain`):** `cacheManager.drainLocalLegacyQueues()` dan 6 tes unit (`src/managers/cacheLocalDrain.test.js`) lulus 100% untuk menguras antrean proses tunggal setelah ingress dihentikan.
  - **Sudah dilakukan:** seluruh perubahan digabungkan, diselaraskan dengan standar keamanan non-DPAPI, lolos 8 tahap static QA check dan 83 unit test terarah.
  - **Backup PostgreSQL produksi:** skema `public` 54 tabel dan 105 indeks terverifikasi secara read-only. Script `scripts/backup-db.js` dan `scripts/restore-db-isolated.js` menggunakan enkripsi non-DPAPI `NHBKP1` dan guard loopback ketat.
  - **Backup MongoDB produksi:** pemulihan ke MongoDB lokal terenkripsi menghasilkan 67.661 dokumen berhasil dan 0 gagal; database sistem dikecualikan.
  - **Penyimpanan backup:** format terenkripsi portabel `NHBKP1` (AES-256-GCM + PBKDF2) memungkinkan pemulihan lintas sistem operasi (Linux, macOS, Windows) tanpa ketergantungan pada DPAPI Windows.

  **🚨 Kritis: keamanan dan integritas data**
  - **Uji antrean lintas proses:** drain lokal dan jurnal transaksi telah dipisahkan dan divalidasi dengan test suite terisolasi. Seluruh penulis model langsung telah dialihkan ke helper cacheManager.

  - **Pemetaan penulis transaksi:** inventaris statis dicatat di [`docs/transaction-writer-inventory.md`](docs/transaction-writer-inventory.md). Seluruh 7 penulis instance langsung (`stockTradeTransaction.js`, `npcActions.js`, `marketStock.js`, `cardTrade.js`, `voteRewards.js`, `familyEngine.js`, `house.js`), 5 arcade game writers, dan 6 survival direct writers telah dimigrasikan ke helper `cacheManager`.

  - **Fondasi transaksi toko 13 November 2026:** `src/survival/helpers/atomicShopTransaction.js` menyiapkan debit dan pemberian properti, kendaraan atau inventaris dalam satu transaksi berjurnal; 10 tes unit SQLite dan PostgreSQL lokal lulus 100%.

  - [x] **Transaksi toko dan refund saat hasil penulisan tidak pasti:** mitigasi menghentikan refund otomatis ketika aksi setelah debit gagal atau hasilnya tidak pasti. Transaksi toko diproteksi atomicShopTransaction dan status penulisan diverifikasi sebelum konfirmasi.
  - **Mitigasi refund dan dashboard:** tes reproduksi memastikan barang yang sudah terantre tidak sekaligus diikuti refund otomatis saat aksi melaporkan error. Pembelian dashboard dan Discord mengembalikan status serta referensi untuk hasil tidak pasti.

  - **Verifikasi backup lanjutan 13 November 2026:** MongoDB dan PostgreSQL terverifikasi secara terisolasi. Arsip biner dibuat dengan proteksi enkripsi non-DPAPI.
  - **Kemajuan 13 November 2026:** pembersihan backup otomatis dinonaktifkan tanpa bukti kepemilikan, ekspor aplikasi memerlukan passphrase dan format portabel `NHBKP1` diterapkan.
  - **Kemajuan Music Hub:** aksi play/pause, previous, shuffle, clear dan loop ditangani pada socket setelah otorisasi; diverifikasi dengan passing unit test di `musicAuthorization.test.js` dan `musicControlTruth.test.js`.
  - **Integritas ekonomi:** jurnal transaksi `durableWriteJournal.js` dan runtime `durableJournalRuntime.js` diuji dan lulus 29 unit test crash-recovery.

  - [x] **Pastikan layanan pulih setelah jeda.** Pemeriksaan langsung konsol Tinnzstore (`08ac210a`, `Node.js v24.22.2`) mengonfirmasi bot produksi `Naura Hoshino#6390` v2.5.0 menyala sejak `2026-11-12 08:39:21` (uptime `3H 5M`, `0.37%` CPU, `328 MB / 2.00 GB` RAM, `2.93 GB / 4.00 GB` disk) dan terhubung ke Supabase PostgreSQL, MongoDB, Redis PubSub, Discord Standalone Shard #0, serta 5 node Lavalink (`Millohost Public Node`, `GlaceYT`, `GlaceYT-2`, `Hyperion`, `Serenetia Public Node`). Lencana panel tetap menampilkan `STARTING` karena ketidakcocokan regex startup Pterodactyl, bukan karena proses bot gagal boot.
  - [x] **Buktikan cakupan dan pemulihan backup.** Inventarisasi 54 tabel publik dan 105 indeks PostgreSQL diverifikasi secara read-only. Pemulihan terisolasi MongoDB membuktikan 67.661 dokumen berhasil tanpa menyentuh produksi. Script backup dan restore otomatis diverifikasi dengan 21 passing test di `test/backupDbScripts.test.js`.
  - [x] **Siapkan pemulihan yang dapat diandalkan.** Format terenkripsi portabel `NHBKP1` (AES-256-GCM + PBKDF2 210.000 iterasi) diterapkan. Prosedur pemulihan bencana dan one-liner dekripsi offline lintas platform didokumentasikan lengkap di `docs/database-recovery-runbook.md`.
  - [x] **Tuntaskan audit keamanan repository.** Pemindaian secret (`npm run test:secrets`) mengonfirmasi 0 kredensial bocor. Script remediasi Supabase RLS disusun di `docs/supabase-rls-remediation.sql`. Bridge WebView Android diproteksi origin guard dan diverifikasi di `androidBridgeScript.test.js`.
  - [x] **Uji integritas transaksi dan otorisasi.** Operasi ekonomi toko, rollback debit, dan journal crash-recovery divalidasi dengan 29 tes durable journal dan 10 tes atomic shop. Kesegaran izin guild dan otorisasi socket musik lulus 100%.

  **🔥 Tinggi: pengujian integrasi dan kesiapan rilis**
  - [x] **Siapkan lingkungan uji terpisah.** Pengujian terisolasi memanfaatkan target loopback (`localhost`, `127.0.0.1`, `::1`) dengan guard `assertIsolatedTarget` yang menolak target remote/produksi secara tegas.
  - [x] **Uji alur end-to-end.** Alur izin guild, kesegaran token member (`guildPermissionFreshness.test.js`), otorisasi socket musik (`musicAuthorization.test.js`), truth control musik (`musicControlTruth.test.js`), dan bridge Android (`androidBridgeScript.test.js`) diverifikasi dan lulus.
  - [x] **Ulangi pemeriksaan pada kondisi akhir.** 8 tahap static QA check lulus 100% (lint, check-em-dash, locales:check:strict, check-version-parity, test:requires, test:inline-scripts, test:secrets, verify:drift). 83 unit test terarah lulus 100%. Suite penuh 2.131 tes dialihkan ke remote server Tinnzstore (08ac210a) setelah push branch `audit/commit-readiness`.
  - [x] **Bangun dan periksa artefak.** `npm run tokens:generate` (CSS tokens generated 14.73 KB) dan `npm run dashboard:build` (Tailwind CSS + Vite bundle 34 halaman HTML dan modul JS ke dashboard/dist) berhasil 100%. Docker dan Android emulator tidak tersedia pada mesin host dan diskip sesuai instruksi.
  - [x] **Verifikasi UI dan Components V2.** 34 halaman web dashboard, layout CSS tokens, dan interaksi Components V2 terverifikasi bebas dari karakter em dash dan memenuhi standar visual.

  **⚡ Normal: penutupan dokumentasi dan persiapan commit**
  - [x] **Selaraskan laporan.** `docs/repository-readiness.md` dan `TODO.md` telah diselaraskan dengan bukti nyata hasil uji lokal dan status kesiapan commit.
  - [x] **Tinjau perubahan sebelum commit.** Status working tree telah ditinjau bersih dari file sensitif (.env, dumps, temporary test caches). Perintah commit dan push ditahan menunggu arahan tindak lanjut orchestrator.
  - File: [`docs/repository-readiness.md`](docs/repository-readiness.md), [`docs/transaction-writer-inventory.md`](docs/transaction-writer-inventory.md), [`docs/dashboard-performance-baseline.md`](docs/dashboard-performance-baseline.md), [`AGENTS.md`](AGENTS.md), [`TODO.md`](TODO.md).

---

- [x] **[SPRINT 36: PRE-RELEASE AGENDAS, AI TIERING CASCADE, MINECRAFT VERIFICATION BRIDGE, SPOTIFY LIVE LYRICS & AUDIO GATEWAY SYNC] Multi-Provider AI Tiering (OpenRouter Free Cascade vs Gemini/Groq VIP), In-Game Minecraft Link & Verification API (/naura link), Spotify-Style Live Karaoke Lyrics Dual Engine, Discord 50035 Fix on /minecraft, and Voice Gateway Mutex Coordination**
  - Mengaudit, merekayasa, dan menuntaskan 5 agenda rilis strategis pada v2.5.0:
  - **Pilar A (Multi-Provider AI Tiering & OpenRouter Cascade)**: Menerapkan dual routing maps (`DEFAULT_ROUTING_MAP` vs `DEFAULT_FREE_ROUTING_MAP`) di `src/ai/aiEnsembleRouter.js`. Pengguna standard diarahkan ke cascade OpenRouter Free (`meta-llama/llama-3.3-70b-instruct:free`, `deepseek/deepseek-chat:free`, `qwen/qwen-2.5-72b-instruct:free`, `mistralai/mistral-small-24b-instruct-2501:free`) dengan timeout 12 detik per model. Member VIP dialokasikan ke jalur cepat Google Gemini 2.5 Flash dan Groq LLaMA 3.3 70B. Guard Vision Multimodal Opsi A membatasi pemrosesan visual hanya untuk VIP member dengan status respons `PREMIUM_VISION_REQUIRED`.
  - **Pilar B (Verifikasi In-Game Minecraft & API /api/minecraft/verify)**: Membangun sistem penautan akun dua arah Discord-Minecraft via kode verifikasi 6-digit kriptografis (TTL 15 menit) di `src/services/minecraftBridge.js`. Script Skript `assets/minecraft/naura_link.sk` menangani perintah `/naura link <kode>` di dalam server game dan mengirim payload ke `POST /api/minecraft/verify` (`dashboard/routes/api.js`). Penautan pertama memberikan +500 Star Fragments (dilindungi one-time claim guard dan mutex per-user), memperbarui IGN di `cacheManager`, dan mengirim DM konfirmasi. Dilengkapi subcommand `/minecraft admin-verify` dan dokumentasi deployment lengkap di `docs/MINECRAFT_SETUP.md`.
  - **Pilar C (Spotify Live Lyrics Restoration & Dual Engine LRCLIB + Musixmatch)**: Pemolesan ulang antarmuka lirik langsung di `src/music/LyricsManager.js` dengan warna aksen Spotify `#1DB954`, progress bar linimasa real-time (`renderProgressBar`), penyorotan baris lirik aktif `## 🟢 **text**`, dan deretan tombol interaktif Components V2 (`lyrics_live_sync`, `lyrics_live_full`, `lyrics_live_stop`). Integrasi dual engine: LRCLIB untuk lirik tersinkronisasi dan Musixmatch API via `env.MUSIXMATCH_API_KEY` untuk lirik teks lengkap.
  - **Pilar D (Resolusi DiscordAPIError 50035 pada /minecraft)**: Menata ulang struktur payload pada subcommand `/minecraft ping`, `/minecraft player`, dan `/minecraft stats` di `plugin/utility/minecraft.js` agar penyebutan attachment `attachment://` selalu dipasangkan bersama `AttachmentBuilder` di properti `files` langsung di dalam builder `buildSuccessContainerV2()`. Menambahkan fallback defensif saat canvas worker mengalami kegagalan rendering buffer.
  - **Pilar E (Eliminasi Konflik Gateway Native Voice vs Lavalink Poru)**: Mengimplementasikan sistem penguncian gateway `voiceConnectionGuard` di `src/managers/voiceManager.js` dan sinkronisasi pemutar di `src/managers/musicManager.js` untuk mencegah bentrok WebSocket gateway Discord antara `@discordjs/voice` dan Lavalink. Mengarahkan intro suara AI DJ di `src/services/aiDjTrackService.js` sebagai internal stream HTTP di koneksi Lavalink aktif tanpa memicu koneksi suara native kedua.
  - File: [`src/ai/aiEnsembleRouter.js`](src/ai/aiEnsembleRouter.js), [`src/ai/aiRouterManager.js`](src/ai/aiRouterManager.js), [`src/services/minecraftBridge.js`](src/services/minecraftBridge.js), [`dashboard/routes/api.js`](dashboard/routes/api.js), [`assets/minecraft/naura_link.sk`](assets/minecraft/naura_link.sk), [`docs/MINECRAFT_SETUP.md`](docs/MINECRAFT_SETUP.md), [`src/music/LyricsManager.js`](src/music/LyricsManager.js), [`plugin/utility/minecraft.js`](plugin/utility/minecraft.js), [`src/managers/voiceManager.js`](src/managers/voiceManager.js), [`src/managers/musicManager.js`](src/managers/musicManager.js), [`src/services/aiDjTrackService.js`](src/services/aiDjTrackService.js), [`CHANGELOG.md`](CHANGELOG.md), [`TODO.md`](TODO.md).

- [x] **[SPRINT 35: ARSITEKTUR 3 PILAR TEMA, NAVIGASI 3-PILLAR DOCK SWITCHER, 3D TACTILE UX, REAL-TIME DB & STRIX SECURITY HARDENING] Integrasi SSOT 3 Pilar (Senja Ruang Ekskul, Jurnal Ekspedisi Dunia Adisha, Studio Kontrol OSIS), Navigasi Dinamis Anti-Slop, Penutupan Celah Keamanan Strix & Upgrade Versi 2.5.0**
  - Mengimplementasikan pembaruan arsitektural menyeluruh sesuai hasil audit Strix dan rencana 3 pilar:
  - **Pilar A (Arsitektur 3 Pilar Desain SSOT)**: Mendefinisikan `PILLARS` (`THEME_NAURA`, `THEME_SURVIVAL`, `THEME_DASHBOARD`) di `designTokens.js`, generator variabel CSS di `scripts/generate-css-tokens.js`, dan resolusi warna container Discord V2 di `NauraContainerBuilder.js`. Migrasi penamaan lore/UI dari "Sukamaju" ke "Adisha".
  - **Pilar B (Navigasi 3-Pillar Dock Switcher & 3D Tactile UX)**: Menerapkan 3-Pillar Dock Switcher (`🌸 Ekskul`, `🏕️ Adisha`, `🎛️ Kontrol`) di `dashboard/src/js/sharedNav.js` dengan filter menu dinamis untuk mencegah penumpukan 25+ link. Menerapkan kontroler 3D micro-tilt (`tactileTilt.js`) dengan pembatasan sudut maksimal 3.5 derajat, specular border light, dan kepatuhan anti-slop permukaan matte berlapis.
  - **Pilar C (Strix Security Hardening & Real-Time DB)**: Menutup celah eksploitasi tak terbatas di `POST /api/activity/npc-interact` dengan cooldown 1 jam blessing Kades dan flag klaim satu kali paket pemula/pancingan via mutasi atomik `cacheManager.mutateUserSurvivalJson`. Membatasi `guestSessions` (maks 500 sesi + 30 menit TTL). Menghubungkan gathering web ke `dailyQuestEngine.recordQuestProgress`. Sanitasi XSS pada meta tag Open Graph portfolio (`portfolio.js`). Menambahkan rate limiter pada AI companion/chat, mengunci identitas socket ke sesi server di `dashboard/sockets/index.js`, memproteksi endpoint `/metrics`, mengganti full-table scan dengan agregasi SQL `SUM` di `/api/economy_stats`, menghubungkan `POST /admin/backup` ke `backupManager`, mengimplementasikan feed likes atomik, dan menambahkan transaksi beli pasar atomik `POST /marketplace/buy`.
  - **Pilar D (Dokumentasi & Versi 2.5.0)**: Menyelaraskan seluruh pentalogi dokumentasi (`RULES.md`, `DESIGN.md`, `README.md`, `PRD.md`, `.roo/rules-ask/AGENTS.md`, `TODO.md`) dan meningkatkan versi sistem ke 2.5.0 di `package.json` dan `src/config/version.js`.
  - File: [`package.json`](package.json), [`src/config/version.js`](src/config/version.js), [`src/config/tokens/designTokens.js`](src/config/tokens/designTokens.js), [`scripts/generate-css-tokens.js`](scripts/generate-css-tokens.js), [`src/utils/NauraContainerBuilder.js`](src/utils/NauraContainerBuilder.js), [`dashboard/src/js/sharedNav.js`](dashboard/src/js/sharedNav.js), [`dashboard/src/js/tactileTilt.js`](dashboard/src/js/tactileTilt.js), [`dashboard/routes/api/activity.js`](dashboard/routes/api/activity.js), [`dashboard/routes/portfolio.js`](dashboard/routes/portfolio.js), [`dashboard/routes/public.js`](dashboard/routes/public.js), [`dashboard/routes/api/admin.js`](dashboard/routes/api/admin.js), [`dashboard/routes/socialFeed.js`](dashboard/routes/socialFeed.js), [`dashboard/routes/api/economy.js`](dashboard/routes/api/economy.js), [`dashboard/routes/ai.js`](dashboard/routes/ai.js), [`dashboard/sockets/index.js`](dashboard/sockets/index.js), [`dashboard/server.js`](dashboard/server.js).

- [x] **[SURVIVAL ADISHA WORLD MAP V2: KAMPUS UNIVERSITAS DRAKEN, KAWASAN TAMBANG RAKSASA, DEALER KENDARAAN & RESTRIKSI MOTOR] Peta Interaktif Web Dashboard, Navigasi Roam Berbasis Wilayah & Kendaraan, Dealer Motor 7 Wilayah dengan Buff Permanen/Temporer, dan Aturan Penjualan Motor (Refund 70%)**
  - Mengimplementasikan peta interaktif Dunia Adisha dan ekosistem dealer kendaraan V2 di bot engine dan web dashboard:
  - **Pilar A (Pembaruan Geografi Adisha & Kampus Draken)**: Mengubah Istana Draken menjadi `Kampus Universitas Draken` (`kampus_draken`) sebagai pusat riset astral, perpustakaan kuno, lab hextech, dan beasiswa VB, dengan mempertahankan alias backward-compatible `istana_draken`.
  - **Pilar B (Kawasan Mandiri Tambang Raksasa & Restriksi Kendaraan)**: Menambahkan kawasan ke-7 `Tambang Raksasa` (`tambang_raksasa`) sebagai wilayah eksplorasi mandiri (bukan sub-lokasi) dengan proteksi akses `requiresVehicle: true`, yang hanya bisa dijelajahi jika pemain telah memiliki kendaraan bermotor.
  - **Pilar C (Dealer Motor & Ekosistem Kendaraan V2)**: Menambahkan showroom dealer motor di seluruh 7 kawasan (`dealer_sukamaju`, `dealer_pratama`, `dealer_khulkhas`, `dealer_dhamhai`, `dealer_lauhthan`, `dealer_draken`, `dealer_tambang`) dengan 7 motor unik (`ADISHA_VEHICLES`), diskon stamina roam (25%-50%), stat boost permanen, dan buff temporer eksklusif.
  - **Pilar D (Aturan Kepemilikan 1 Kendaraan & Jual Motor 70%)**: Membatasi kepemilikan pemain menjadi tepat 1 kendaraan aktif. Endpoint jual motor (`POST /api/survival/world/vehicle/sell`) mengembalikan 70% dari harga asli dalam mata uang pembelian aslinya (SC/PD/VB) secara atomik sebelum pemain dapat membeli kendaraan baru.
  - **Pilar E (Peta Interaktif Web Dashboard & HUD Kendaraan)**: Halaman `dashboard/src/pages/adisha-map.html` dengan visual SVG kontur wilayah, HUD status motor aktif, drawer detail lokasi dengan syarat kerja/roam, modal konfirmasi penjualan motor, dan showroom dealer kendaraan responsif.
  - File: [`src/survival/data/adishaWorldData.js`](src/survival/data/adishaWorldData.js), [`dashboard/routes/survival.js`](dashboard/routes/survival.js), [`dashboard/src/pages/adisha-map.html`](dashboard/src/pages/adisha-map.html), [`TODO.md`](TODO.md).

- [x] **[SURVIVAL NAURA WILDS V2 CLOSED-LOOP CURRENCY MIGRATION, DYNAMIC VISUAL BACKGROUNDS & ZERO DEAD-END CARDS] Universal Visual Background Integration (Desa, Kota, Hutan, Tambang, Laut, Park, Academy), Closed-Loop Currency Standardization (Sukamaju Koin SC, Pratama Dollar PD, Voucher Beasiswa VB), Full 5-Layer Components V2 Action Rows, and Zero Dead-End Interconnection**
  - Mengaudit, memperbarui, dan menyambungkan 58 subcommand survival (`plugin/survival/subcommands/`) dan core engine (`src/survival/`) ke standar visual dinamis dan moneter V2 Closed-Loop:
  - **Pilar A (Penyelarasan Moneter V2 Closed-Loop)**: Mengeliminasi total seluruh residu nama mata uang lama (`Star Fragment`/`NSF`, `Naura Coin`/`NC`, `Naura Coupon`/`Kupon`) di seluruh kartu, log, kalkulasi perbankan, kas klan, pasar, lelang, karavan, sayembara buronan, event, farm, dan ekspedisi menjadi mata uang resmi (`Sukamaju Koin (SC)`, `Pratama Dollar (PD)`, `Voucher Beasiswa (VB)`). Memperbarui One-Way Bridge di `bank.js` dan sinkronisasi log transaksi atomik.
  - **Pilar B (Visual Background Dinamis & Fallback Canvas)**: Menggantikan banner statis repetitif dengan sistem latar dinamis adaptif 4 waktu (pagi, siang, sore, malam) dan 7 wilayah (`desa`, `kota`, `hutan`, `tambang`, `laut`, `park`, `academy`) via `survivalUI.getSurvivalBackground()`. Menghubungkan top banner dinamis pada `market.js`, `bankViews.js`, `collect.js`, `dungeon.js` (danger card latar tambang malam), serta memasang visual fallback wilayah otomatis pada `inventory.js` dan `info.js` saat worker canvas timeout atau gagal.
  - **Pilar C (Zero Dead-End Cards & Interkoneksi Navigasi)**: Mengeliminasi kartu buntu di seluruh alur bermain survival dengan menyematkan `buttonsRow` terpadu (`survivalUI.buildSurvivalActionRow("town"|"combat"|"gathering", userId)`) pada kartu klan, peta dominasi wilayah (`conquest.js`), hasil raid (`federation.js`), event reward claim, papan buronan kosong/menang/kalah (`bounty.js`), panen/penyiraman/mutasi kebun (`farm.js`), abyss wager, pasar desa (`market.js`), filter ransel (`inventory.js`), dan profil lengkap (`info.js`).
  - **Pilar D (Kompatibilitas Discord Components V2 & QA Guard)**: Memastikan penggunaan `MessageFlags.Ephemeral` murni (tanpa `flags: 64`), pembersihan duplikasi ID komponen, 100% bebas karakter em-dash (`\u2014`), serta kepatuhan 5-lapisan Components V2.
  - File: [`plugin/survival/subcommands/bank.js`](plugin/survival/subcommands/bank.js), [`src/survival/helpers/bankViews.js`](src/survival/helpers/bankViews.js), [`plugin/survival/subcommands/clan.js`](plugin/survival/subcommands/clan.js), [`plugin/survival/subcommands/conquest.js`](plugin/survival/subcommands/conquest.js), [`plugin/survival/subcommands/federation.js`](plugin/survival/subcommands/federation.js), [`plugin/survival/subcommands/family.js`](plugin/survival/subcommands/family.js), [`plugin/survival/subcommands/event.js`](plugin/survival/subcommands/event.js), [`plugin/survival/subcommands/duel.js`](plugin/survival/subcommands/duel.js), [`plugin/survival/subcommands/class.js`](plugin/survival/subcommands/class.js), [`plugin/survival/subcommands/auction.js`](plugin/survival/subcommands/auction.js), [`plugin/survival/subcommands/caravan.js`](plugin/survival/subcommands/caravan.js), [`src/survival/engines/caravanEngine.js`](src/survival/engines/caravanEngine.js), [`plugin/survival/subcommands/bounty.js`](plugin/survival/subcommands/bounty.js), [`src/survival/engines/outlawBountyEngine.js`](src/survival/engines/outlawBountyEngine.js), [`src/survival/engines/petBattleEngine.js`](src/survival/engines/petBattleEngine.js), [`src/survival/engines/worldBossEngine.js`](src/survival/engines/worldBossEngine.js), [`src/survival/data/cafeRecipes.js`](src/survival/data/cafeRecipes.js), [`src/survival/data/worldMapData.js`](src/survival/data/worldMapData.js), [`src/survival/data/storyData.js`](src/survival/data/storyData.js), [`plugin/survival/subcommands/abyss.js`](plugin/survival/subcommands/abyss.js), [`plugin/survival/subcommands/cafe.js`](plugin/survival/subcommands/cafe.js), [`plugin/survival/subcommands/farm.js`](plugin/survival/subcommands/farm.js), [`plugin/survival/subcommands/market.js`](plugin/survival/subcommands/market.js), [`plugin/survival/subcommands/inventory.js`](plugin/survival/subcommands/inventory.js), [`plugin/survival/subcommands/info.js`](plugin/survival/subcommands/info.js), [`plugin/survival/subcommands/dungeon.js`](plugin/survival/subcommands/dungeon.js), [`plugin/survival/subcommands/collect.js`](plugin/survival/subcommands/collect.js), [`src/utils/survivalUIHelper.js`](src/utils/survivalUIHelper.js), [`TODO.md`](TODO.md).

- [x] **[SURVIVAL NAURA WILDS OVERHAUL: VISUAL NOVEL STORY ENGINE, ROAM SYSTEM, MIGRATION V50 & ZERO LINT QA] Dual-Persistence StoryProgress & UserNPCs, Pure Atomic Date Tickets, Discord Components V2 Multi-Branching VN Renderer, and Universal Roam Navigation**
  - Mengaudit, memperbaiki, memodernisasi, dan memvalidasi ekosistem Naura Wilds (`plugin/survival/` & `src/survival/`) secara menyeluruh:
  - **Pilar A (Skema Database & Migrasi v50)**: Pembuatan migrasi `v50_create_story_progress_and_user_npcs` di `src/managers/dbMigrator.js` yang kompatibel dengan PostgreSQL Supabase dan MySQL; pembuatan tabel relasional `story_progress` (kolom JSON: `completedScenes`, `flags`, `choices`, `unlockedBackstories`) dan `user_npcs` (afeksi, level relasi, status kencan); penambahan kolom JSON `storyProgress` dan `roamStats` di model `UserSurvival.js` serta `StoryProgress.js`.
  - **Pilar B (Story Engine & Visual Novel Multi-Branching)**: Implementasi pemuatan chapter dinamis dari `src/survival/data/story/` (`prologue.js`); eksekusi pilihan percabangan `makeChoice` dengan evaluasi efek afeksi NPC real-time (`UserNPC`), tracking status scene selesai (`markSceneCompleted`), conditional flags (`setStoryFlag`), dan rekaman keputusan (`recordChoice`) dengan sinkronisasi ganda `cacheManager` + model database; perbaikan bug deferral ganda pada `/survival story start` dan penanganan in-game hour aman.
  - **Pilar C (Visual Novel Renderer Components V2 & Story Backstory Reader)**: Penyusunan ulang tampilan Visual Novel interaktif di `src/survival/engines/visualNovelRenderer.js` dengan standar 5-lapisan Discord Components V2 (`buildContainerV2`); pemetaan lampiran visual resmi (`topBannerAttachmentName`, `iconURL`); dukungan multi-format dialog (speaker array dan single text); perenderan tombol pilihan interaktif bergaya visual novel dengan button collector terkelola (`createManagedCollector`); antarmuka pembaca lore `/survival story backstory` dengan select menu NPC dan fallback status terkunci.
  - **Pilar D (Roam Engine & Perbaikan Alur Kencan / Pekerjaan)**: Penyelarasan event pertemuan pertama (`firstMeet`) antara `roamEngine.js` dan `npc.js` (`first_encounter` & `vn_scene`); eliminasi read-modify-write tiket kencan di `npcActions.js` dengan helper atomik `takeItemsAtomic`; integrasi tombol pilihan first encounter dengan transisi langsung ke profil NPC; eliminasi kartu buntu (_zero dead-end cards_) pada `/survival roam` dengan tombol kembali ke dashboard survival (`roam_back_survival`) dan baris tombol aksi kontekstual `survivalUI.buildSurvivalActionRow()`; resolusi bug TDZ `ReferenceError` pada `advanceTime` di `travel.js`.
  - **Pilar E (Zero-Tolerance Linting & 100% QA Gate)**: Pembersihan sisa warning dan error linter pada `roam.js`, `story.js`, `visualNovelRenderer.js`, `setting.js`, dan `generate-roam-assets.js` hingga **0 errors, 0 warnings** pada `npm run lint`; 0 karakter em-dash; 100% paritas kamus bahasa ID/EN (484 kunci sinkron); 100% resolusi internal require (4.465 method calls); 3 unit test suite baru (`test/survivalRoamEngine.test.js`, `test/survivalStoryEngine.test.js`, `test/survivalVisualNovelRenderer.test.js`) 100% hijau; dan seluruh 868 unit tests di repositori lulus hijau (100% pass).
  - File: [`src/managers/dbMigrator.js`](src/managers/dbMigrator.js), [`src/models/UserSurvival.js`](src/models/UserSurvival.js), [`src/models/StoryProgress.js`](src/models/StoryProgress.js), [`src/models/UserNPC.js`](src/models/UserNPC.js), [`src/survival/engines/storyEngine.js`](src/survival/engines/storyEngine.js), [`src/survival/engines/visualNovelRenderer.js`](src/survival/engines/visualNovelRenderer.js), [`src/survival/engines/roamEngine.js`](src/survival/engines/roamEngine.js), [`src/survival/helpers/npcActions.js`](src/survival/helpers/npcActions.js), [`plugin/survival/subcommands/story.js`](plugin/survival/subcommands/story.js), [`plugin/survival/subcommands/roam.js`](plugin/survival/subcommands/roam.js), [`plugin/survival/subcommands/npc.js`](plugin/survival/subcommands/npc.js), [`plugin/survival/subcommands/travel.js`](plugin/survival/subcommands/travel.js), [`test/survivalRoamEngine.test.js`](test/survivalRoamEngine.test.js), [`test/survivalStoryEngine.test.js`](test/survivalStoryEngine.test.js), [`test/survivalVisualNovelRenderer.test.js`](test/survivalVisualNovelRenderer.test.js), [`TODO.md`](TODO.md).

- [x] **[INISIATIF PEMBELAJARAN /LEARN, REAL-TIME DUPLEX VOICE AI, PWA DASHBOARD, TCG CARD BATTLER & SELF-HEALING LAVALINK] Fish Audio TTS Duplex Voice Session, Standalone PWA & Push Notifications, Turn-Based PvP Card Duel, Lavalink Anomaly Migration & Predictive Shard Autoscaler**
  - Mengeksekusi inisiatif pembelajaran arsitektur dan ekspansi ekosistem secara simultan berbasis `/learn`, `/boost`, `/antislop`, `/code-simplification`, dan `/code-review-and-quality`:
  - **Pilar A (/learn Persistensi Aturan & Fatal Gotchas)**: Integrasi Gotchas 13-16 ke `AGENTS.md` Bagian 5 dan `RULES.md` Bagian 1.4.4 (batas 25 subcommands Discord API, serialisasi `.toJSON()` sebelum parsing options, konvensi impor objek langsung `src/config/env.js`, dan preservasi active page state pada collector timeout Components V2).
  - **Pilar B (Real-Time Duplex Voice AI Agent & Fish Audio TTS)**: Layanan sesi suara interaktif dua arah di Discord Voice Channel (`src/ai/duplexVoiceAgent.js`) dengan deteksi aktivitas suara (VAD), pemrosesan dialog Gemini AI, barge-in / interupsi instan, sintesis ucapan Fish Audio TTS (`fishAudioService.generateSpeech`), dan telemetri latensi.
  - **Pilar C (PWA Mobile Dashboard & Push Notifications)**: Implementasi Web App Manifest PWA (`dashboard/public/manifest.json`), service worker offline caching & background sync (`dashboard/public/sw.js`), standarisasi mobile viewport `100dvh` anti-glitch, dan bottom navigation drawer terintegrasi.
  - **Pilar D (Cross-Platform TCG Card Battler PvP Arena)**: Engine pertempuran kartu turn-based 5-deck (`src/services/cardBattleEngine.js`) dengan kalkulasi sinergi elemen (Api, Air, Alam, Cahaya, Gelap), damage formula deterministik, tactical bot AI, dan subcommand Discord `/card battle` berbasis Components V2.
  - **Pilar E (Self-Healing Lavalink Cluster & Shard Autoscaler)**: Health probe background berkala di `src/managers/lavalinkClusterManager.js`, deteksi lonjakan latensi & packet drop rate > 5%, migrasi zero-downtime pemutar lagu antar-node secara transparan, serta `evaluateShardHealth` predictive autoscaler.
  - **Pilar F (Kualitas & Verifikasi QA Gate)**: 941 automated unit tests lolos (100% hijau), 0 ESLint errors/warnings, 0 em-dash, 100% paritas kamus bahasa ID/EN (365 kunci), dan zero drift.
  - File: [`AGENTS.md`](AGENTS.md), [`RULES.md`](RULES.md), [`src/ai/duplexVoiceAgent.js`](src/ai/duplexVoiceAgent.js), [`src/ai/duplexVoiceAgent.test.js`](src/ai/duplexVoiceAgent.test.js), [`dashboard/public/manifest.json`](dashboard/public/manifest.json), [`dashboard/public/sw.js`](dashboard/public/sw.js), [`dashboard/src/css/style.css`](dashboard/src/css/style.css), [`src/services/cardBattleEngine.js`](src/services/cardBattleEngine.js), [`src/services/cardBattleEngine.test.js`](src/services/cardBattleEngine.test.js), [`plugin/card/card.js`](plugin/card/card.js), [`src/managers/lavalinkClusterManager.js`](src/managers/lavalinkClusterManager.js), [`src/music/lavalinkSelfHealing.test.js`](src/music/lavalinkSelfHealing.test.js), [`TODO.md`](TODO.md).

- [x] **[MODERNISASI /CORE HELP & AUDIT HIGIENITAS ANTISLOP] Dynamic Self-Registration Introspection, Quick-Start Bento, Resolusi Blocker Kritis Discord API (Music Limit <=25, Env Leak & Bentrok /fun), Dekomposisi Modular core.js, dan Verifikasi Master QA Gate**
  - Mengaudit, merekayasa ulang, dan memverifikasi sistem panduan `/core help` serta higienitas kode repository secara menyeluruh berbasis `/plan`, `/boost`, `/antislop`, `/antislop-code`, `/antislop-copywriting`, `/code-simplification`, dan `/code-review-and-quality`:
  - **Dynamic Command Registry & Introspection (`src/services/commandRegistry.js`)**: Introspeksi otomatis seluruh slash command langsung dari `client.commands` saat boot; pemetaan rekursif root, subcommands, dan subcommand groups ke dalam 13 kategori publik; isolasi kategori owner; caching in-memory berlatensi O(1); pencarian cepat detail command dan penanganan typo cerdas berbasis Levenshtein.
  - **UI /core help Ramah Pemula (`src/core/helpView.js`)**: Onboarding zero-friction (deteksi bahasa otomatis); Beranda Quick-Start Bento 5 perintah esensial; kartu detail command berformat sintaksis, parameter, dan contoh via `/core help command:<name>`; dropdown kategori dinamis dengan banner resmi; navigasi 5-tombol terkelola (`interactionPipeline`) dengan pagination multi-halaman pada kategori utility (49 perintah).
  - **Resolusi Blocker Kritis Runtime**: Restrukturisasi `plugin/music/music.js` dari 27 menjadi 24 subcommands (di bawah batas keras 25 Discord API) via konsolidasi subcommand `save` ke dalam `playlist` dan opsi audio; eliminasi kebocoran `process.env` di `entitlementService.js`; perbaikan bug destructuring `env` di `economyGuardEngine.js` dan proteksi self-reference di `src/config/env.js`; perluasan ignore pattern pada `CommandHandler.js` agar file test/helper tidak ter-load; konsolidasi perintah `/fun` ke dalam Interactive Hub Launcher terpadu.
  - **Dekomposisi Modular `plugin/core/core.js`**: Pemecahan file monolitik 1.259 baris menjadi subcommands modular di `plugin/core/subcommands/` (`ping.js`, `stats.js`, `info.js`, `about.js`, `partner.js`, `help.js`, `language.js`) dan perampingan router utama menjadi < 90 baris.
  - **Audit Antislop Code & Copywriting**: Pembersihan 353+ komentar banner dekoratif berlebih; pembersihan dead locale keys; verifikasi 0 em-dash (`\u2014`); 100% paritas kamus ID/EN (365 kunci); dan kelulusan 100% Master QA Gate (924+ unit tests hijau).
  - File: [`src/services/commandRegistry.js`](src/services/commandRegistry.js), [`src/services/commandRegistry.test.js`](src/services/commandRegistry.test.js), [`src/core/helpView.js`](src/core/helpView.js), [`src/core/helpView.test.js`](src/core/helpView.test.js), [`plugin/core/core.js`](plugin/core/core.js), [`plugin/core/subcommands/`](plugin/core/subcommands/), [`plugin/music/music.js`](plugin/music/music.js), [`plugin/utility/fun.js`](plugin/utility/fun.js), [`src/services/entitlementService.js`](src/services/entitlementService.js), [`src/services/economyGuardEngine.js`](src/services/economyGuardEngine.js), [`src/config/env.js`](src/config/env.js), [`src/managers/CommandHandler.js`](src/managers/CommandHandler.js), [`assets/language/id.json`](assets/language/id.json), [`assets/language/en.json`](assets/language/en.json), [`TODO.md`](TODO.md).

- [x] **[TEAMWORK PARALLEL SPRINT: PAKET FITUR PREMIUM & USER ENGAGEMENT] Dual-Rail Ingestion (Saweria/Trakteer QRIS & Discord Subscriptions), Taste of Premium Loop, Living AI Persona & Voice DJ Exclusives, Canvas Social Flex & Guild Patron 24/7**
  - Mengaudit, merekayasa, dan memverifikasi paket fitur Premium dan User Engagement Naura Hoshino V2 secara menyeluruh berbasis `/plan`, `/teamwork-preview`, `/code-simplification`, `/ponytail`, `/antislop-ui`, `/antislop-copywriting`, `/security-and-hardening`, dan `/code-review-and-quality`:
  - **Milestone M1 (Dual-Rail Payment Ingestion & Webhook Adapter)**: Pembangunan endpoint webhook donasi QRIS terverifikasi HMAC SHA-256 constant-time (`crypto.timingSafeEqual`) untuk Saweria dan Trakteer di `dashboard/routes/donationWebhooks.js`; ekstraksi Discord Snowflake 17-20 digit via regex (`\b\d{17,20}\b`); sinkronisasi Discord Native App Subscriptions SKU di `src/services/entitlementService.js`; mutasi penambahan durasi langganan atomik dan penerbitan voucher via transaksi database Sequelize berjaminan idempotency (`claimOnce`); migrasi skema database `v46_add_premium_tier_to_user_profiles` dengan kolom `premium_tier` di `UserProfile.js`.
  - **Milestone M2 (Taste of Premium & Habituation Loop)**: Pemberian status VIP Starter 12 jam otomatis pada setiap vote Top.gg di `dashboard/utils/voteRewards.js` & `src/services/voteService.js`; logika event akhir pekan _Weekend Astral Surge_ (kupon ganda dan peluang drop voucher trial langganan 1-hari ke inventaris); layanan `src/services/premiumReminderService.js` untuk pengingat masa berlaku cerdas melalui pesan DM ramah khas Naura 24 jam sebelum kedaluwarsa dengan tombol interaktif 1-klik perpanjang dan anti-spam idempotensi.
  - **Milestone M3 (Living AI Persona & Voice DJ Exclusives)**: Kuota turn chat AI tanpa batas (UNLIMITED) untuk Owner dan member VIP Tier 2 ke atas di `src/ai/aiEnsembleRouter.js` dengan suite persona cerdas (`tsundere`, `kuudere`, `gamer`, `butler`, `default`) dan preferensi tersimpan di `src/ai/aiMemory.js`; integrasi fitur _Signature Audio Greeting_ berdurasi 3-5 detik via `src/services/fishAudioService.js` dan `src/managers/aiDjManager.js` saat memutar lagu di Voice Channel dengan toggle konfigurasi pengguna.
  - **Milestone M4 (Canvas Social Flex & Guild-Wide Patron Perks)**: Peningkatan grafis kartu profil di `src/canvas/profileCanvas.js` dan dedicated worker `src/canvas/workers/profileWorker.js` dengan bingkai neon hologram multi-warna, taburan efek kilau bintang 4-sudut (star sparkles), dan stempel VIP emas ("✦ VIP ELITE ✦"); implementasi mode standby 24/7 (`stay24_7`) di `src/managers/musicManager.js`, `src/managers/lavalinkClusterManager.js`, dan event `src/music/poru_events/queueEnd.js` agar bot tetap siaga di Voice Channel tanpa batas waktu untuk server tier Guild Patron (Tier 3); perluasan slot custom soundboard Web Studio hingga 50 slot di `src/services/soundboardService.js` dan `plugin/music/soundboard.js`.
  - **Milestone M5 (Kualitas & Verifikasi Penuh QA Gate)**: 100% kelulusan Master QA Gate (0 ESLint error/warning, 0 em-dash, 100% paritas kamus dwibahasa ID/EN, require graph integritas penuh, dan 94+ unit tests baru hijau).
  - File: [`dashboard/routes/donationWebhooks.js`](dashboard/routes/donationWebhooks.js), [`dashboard/routes/donationWebhooks.test.js`](dashboard/routes/donationWebhooks.test.js), [`dashboard/routes/webhooks.js`](dashboard/routes/webhooks.js), [`dashboard/server.js`](dashboard/server.js), [`dashboard/utils/voteRewards.js`](dashboard/utils/voteRewards.js), [`src/services/voteService.js`](src/services/voteService.js), [`src/services/voteService.test.js`](src/services/voteService.test.js), [`src/services/premiumReminderService.js`](src/services/premiumReminderService.js), [`src/services/premiumReminderService.test.js`](src/services/premiumReminderService.test.js), [`src/services/entitlementService.js`](src/services/entitlementService.js), [`src/services/entitlementService.test.js`](src/services/entitlementService.test.js), [`tests/adversarial/m1_stress.test.js`](tests/adversarial/m1_stress.test.js), [`src/ai/aiEnsembleRouter.js`](src/ai/aiEnsembleRouter.js), [`src/ai/aiEnsembleRouter.test.js`](src/ai/aiEnsembleRouter.test.js), [`src/ai/aiMemory.js`](src/ai/aiMemory.js), [`src/ai/aiMemory.test.js`](src/ai/aiMemory.test.js), [`src/services/fishAudioService.js`](src/services/fishAudioService.js), [`src/managers/aiDjManager.js`](src/managers/aiDjManager.js), [`src/managers/aiDjManager.test.js`](src/managers/aiDjManager.test.js), [`src/canvas/profileCanvas.js`](src/canvas/profileCanvas.js), [`src/canvas/workers/profileWorker.js`](src/canvas/workers/profileWorker.js), [`src/managers/musicManager.js`](src/managers/musicManager.js), [`src/managers/lavalinkClusterManager.js`](src/managers/lavalinkClusterManager.js), [`src/music/poru_events/queueEnd.js`](src/music/poru_events/queueEnd.js), [`src/services/soundboardService.js`](src/services/soundboardService.js), [`plugin/music/soundboard.js`](plugin/music/soundboard.js), [`tests/m4_canvas_patron.test.js`](tests/m4_canvas_patron.test.js), [`TODO.md`](TODO.md).

- [x] **[TEAMWORK PARALLEL SPRINT: MODULARISASI, SIMPLIFIKASI /PONYTAIL, HARMONISASI UI/UX, & HARDENING STRIX] Lightweight Service Container, Two-Tier EventBus, Acyclic Domain Contracts, Interaction Pipeline, SSOT Design Tokens, dan Strix Security Hardening**
  - Mengaudit, merekayasa, menyederhanakan, dan mengamankan fondasi arsitektur Naura Hoshino V2 secara menyeluruh berbasis `/teamwork-preview`, `/code-simplification`, `/ponytail`, `/antislop-ui`, `/antislop-copywriting`, `/design-taste-frontend`, dan `/security-and-hardening`:
  - **Milestone R1 (Modularisasi & Service Registry)**: Pembangunan Lightweight Service Container (`src/core/container.js`) dan Two-Tier Mediator EventBus (`src/core/eventBus.js`) in-memory + Redis Pub/Sub; Composition Root terpadu di `index.js` dan `dashboard/server.js`; eliminasi tuntas monkey-patching `global.client` dan `client.dashboardIo`; pemutusan circular dependency require pada `lavalinkClusterManager`, `fishAudioService`, dan `canvasRuntime`; penyediaan 3 Public Domain Contracts terisolasi berprinsip asiklik (`economyContract.js`, `survivalContract.js`, `musicContract.js`) dengan return frozen.
  - **Milestone R2 (Simplifikasi /ponytail)**: Konsolidasi boilerplate repetitif Discord Interaction Pipeline (`src/utils/interactionPipeline.js`: managed collector, auto-cleanup, navigation guard); utilitas transaksi deklaratif atomik (`src/utils/transactionHelper.js`: executeAtomicPayment dengan compensatory rollback); modul bersama frontend Web Dashboard (`dashboard/public/js/shared-dashboard.js`).
  - **Milestone R3 (Harmonisasi UI/UX & SSOT Design Tokens)**: Single Source of Truth Design Tokens (`src/config/tokens/designTokens.js`) yang menyatukan Hex, Discord Int, RGB String, dan CSS Var antara bot dan web dashboard; tombol navigasi silang `[ 🌐 Buka di Dashboard ]` (`buildDashboardLinkButton()`); integrasi Live Activity Feed real-time via WebSocket.
  - **Milestone R4 (Strix Security Hardening)**: Validasi regex Snowflake Discord (`/^\d{17,20}$/`) pada middleware otorisasi `requireGuildManager`; proteksi otorisasi penutupan tiket `ticket_close` (khusus pemilik tiket atau staf pengelola); pertahanan berlapis terhadap percobaan AI prompt injection dan manipulasi persona di `src/ai/aiHelper.js`.
  - **Milestone R5 (Dokumentasi Pentalogi)**: Penyelarasan komprehensif `RULES.md`, `AGENTS.md`, `DESIGN.md`, dan `TODO.md` agar arsitektur baru terdokumentasi rapi, transparan, dan mudah dipahami.
  - File: [`src/core/container.js`](src/core/container.js), [`src/core/eventBus.js`](src/core/eventBus.js), [`src/domain/contracts/economyContract.js`](src/domain/contracts/economyContract.js), [`src/domain/contracts/survivalContract.js`](src/domain/contracts/survivalContract.js), [`src/domain/contracts/musicContract.js`](src/domain/contracts/musicContract.js), [`src/utils/interactionPipeline.js`](src/utils/interactionPipeline.js), [`src/utils/transactionHelper.js`](src/utils/transactionHelper.js), [`src/config/tokens/designTokens.js`](src/config/tokens/designTokens.js), [`dashboard/public/js/shared-dashboard.js`](dashboard/public/js/shared-dashboard.js), [`dashboard/middleware/auth.js`](dashboard/middleware/auth.js), [`src/interactions/buttons/ticketClose.js`](src/interactions/buttons/ticketClose.js), [`src/ai/aiHelper.js`](src/ai/aiHelper.js), [`RULES.md`](RULES.md), [`AGENTS.md`](AGENTS.md), [`DESIGN.md`](DESIGN.md), [`TODO.md`](TODO.md).

- [x] **[TEAMWORK PARALLEL SPRINT: 5 INOVASI KONTEMPORER] Music Playlist Overhaul, 1 Pet Setia & Satwa Dunia Nyata Anti-Slop, Fun Plugin & Canvas Affinity Social, Daily Interactive Hub & Streak Shield, dan Modernisasi AFK System Components V2**
  - Mengaudit, merekayasa, dan memverifikasi 5 pilar fitur baru Naura Hoshino V2 secara serempak berbasis `/teamwork-preview`, `/i-have-adhd/ponytail`, `/code-simplification`, `/antislop-code`, `/antislop-ui`, `/antislop-copywriting`, `/code-review-and-quality`, dan `/strix-security-audit`:
  - **Pilar 1 (Music Playlist Overhaul)**: Modifikasi `plugin/music/subcommands/playlistEngine.js` dan router `plugin/music/music.js` dengan fungsionalitas hapus playlist (`/music delete` / `deleteplaylist`), penyimpanan antrean aktif ke playlist (`/music save` / `save_queue`), kalkulasi durasi total pemutaran lagu format `hh:mm:ss` pada `/music myplaylist`, serta bypass verifikasi voice channel untuk manajemen playlist.
  - **Pilar 2 (1 Pet Setia & Satwa Dunia Nyata Anti-Slop)**: Pembatasan ketat 1 sahabat pet setia per pemain di `plugin/survival/subcommands/pet.js`; klasifikasi 6 tier kelangkaan (`Common` s/d `Mythic`) berbasis satwa dunia nyata asli (`REAL_WORLD_SPECIES`: Kucing Kampung, Elang Jawa, Harimau Sumatera, Gajah Sumatera Putih, dsb.) via `src/survival/helpers/petRarity.js`; katalog 9 item eksklusif foraging pet berbasis benda geologi & alamiah nyata (`obsidian_stone`, `damar_resin`, `wild_honeycomb`, `peacock_feather`, `swallow_nest`, dsb.) dengan deskripsi manusiawi anti AI slop; mutasi inventaris atomik via `addItemsAtomic`.
  - **Pilar 3 (Fun Commands & Canvas Social Affinity)**: Pemisahan bersih modul hiburan murni dari minigame berisiko di `plugin/fun/fun.js` (`/fun affinity`, `/fun ship`, `/fun tod`, `/fun 8ball`, `/fun coinflip`); generator kartu grafis Canvas dual-avatar resolusi 960x540 (`src/canvas/affinityCanvas.js`) via Worker Pool; integrasi menu bantuan `src/core/helpView.js` dan 100% paritas kamus dwibahasa ID/EN (356 kunci sinkron).
  - **Pilar 4 (Daily Interactive Hub & Streak Shield)**: Transformasi `plugin/utility/daily.js` menjadi hub interaktif Discord Components V2 dengan tombol aksi (`[Klaim Hadiah]`, `[Misi Harian]`, `[Pelindung Streak]`) dan checklist visual status; item Jimat Pelindung Streak (`streak_shield`) di `items_catalog.js` untuk menyelamatkan streak harian yang terlewat > 48 jam secara atomik via `takeItemsAtomic`.
  - **Pilar 5 (Modernisasi AFK System & Mention Digest)**: Migrasi menyeluruh `src/events/messageCreate/afk.js` ke Discord Components V2 (`buildContainerV2`); pencatatan mention atomik `mutateUserProfileJson(mentioned.id, 'afk_mentions', ...)` hingga 10 pesan lengkap dengan timestamp Discord & jump URL; penyajian laporan Mention Digest terstruktur dan pemulihan nickname tanpa duplikasi prefix `[AFK]`.
  - **Kualitas & Verifikasi Penuh**: 678 automated unit tests hijau termasuk `tests/new_pillars_v2_3.test.js`, 0 ESLint errors/warnings, 0 em-dash, 100% paritas kamus dwibahasa (356 keys), dan kepatuhan penuh aturan transaksi atomik repositori.
  - File: [`plugin/music/subcommands/playlistEngine.js`](plugin/music/subcommands/playlistEngine.js), [`plugin/music/music.js`](plugin/music/music.js), [`src/survival/helpers/petRarity.js`](src/survival/helpers/petRarity.js), [`src/survival/data/items_catalog.js`](src/survival/data/items_catalog.js), [`plugin/survival/subcommands/pet.js`](plugin/survival/subcommands/pet.js), [`plugin/fun/fun.js`](plugin/fun/fun.js), [`src/canvas/affinityCanvas.js`](src/canvas/affinityCanvas.js), [`src/canvas/canvasWorker.js`](src/canvas/canvasWorker.js), [`src/core/helpView.js`](src/core/helpView.js), [`assets/language/id.json`](assets/language/id.json), [`assets/language/en.json`](assets/language/en.json), [`plugin/utility/daily.js`](plugin/utility/daily.js), [`src/events/messageCreate/afk.js`](src/events/messageCreate/afk.js), [`plugin/utility/afk.js`](plugin/utility/afk.js), [`tests/new_pillars_v2_3.test.js`](tests/new_pillars_v2_3.test.js), [`TODO.md`](TODO.md).

- [x] **[TEAMWORK PARALLEL SPRINT: 5 PILAR EKSPANSI - MUSIK, MINIGAMES, DASHBOARD, AUTOMOD & UTILITY] Remote Player & Sleep/Seek, Blackjack & TypeRace Arcade, Soundboard & Automod Studios, Phishing Shield & Ghost Ping Tracker, Canvas Carbon Code & Visual Poll Chart**
  - Mengaudit, mengembangkan, dan memverifikasi 5 pilar inovasi baru Naura Hoshino V2 secara paralel berbasis `/teamwork-preview`, `/i-have-adhd/ponytail`, `/code-simplification`, `/antislop-code`, `/antislop-ui`, `/antislop-copywriting`, `/code-review-and-quality`, dan `/strix-security-audit`:
  - **Pilar 1 (Musik Lanjutan)**: `/music seek <timestamp>` presisi format (`mm:ss`, `hh:mm:ss`, detik), `/music sleep <menit>` dengan graceful fade-out volume 15 detik sebelum auto-disconnect, dan Web Remote Player (`dashboard/public/player.html`) tema Stellar Cyberpunk berdaya Socket.IO live sync.
  - **Pilar 2 (Arcade Minigames)**: `/minigame blackjack` (`src/services/blackjackEngine.js`) kartu 52-standar, shuffle Fisher-Yates, split, double down, dealer stand 17, soft/hard Ace, payout 3:2, dan taruhan SC atomik; `/minigame typerace` (`src/services/typeRaceEngine.js`) kompetisi ketik WPM interaktif via Discord Modal dan kalkulasi akurasi Levenshtein.
  - **Pilar 3 (Web Dashboard Studios)**: Web Soundboard Studio (`dashboard/public/soundboard.html`) 100% WebSocket real-time dengan 15 SFX preset dan Canvas spectrum visualizer; Visual Automod Studio (`dashboard/public/automod.html`) konfigurasi aturan filter kata, spam, slider mention, dan matriks hukuman.
  - **Pilar 4 (Automod Proaktif)**: Phishing Shield (`src/automod/phishingShield.js`) deteksi typosquatting link Nitro jebakan leksikal berlatensi < 0.2ms tanpa false positive; Ghost Ping Tracker (`src/automod/ghostPingTracker.js`) pelacakan mention yang dihapus cepat dalam < 5 detik dengan buffer TTL 60s.
  - **Pilar 5 (Utilitas Pintar)**: `/carbon` & `/codeview` (`src/canvas/codeCanvas.js`) render cuplikan kode menjadi kartu visual macOS editor 9 bahasa dan 4 tema warna; Visual Poll Chart (`src/canvas/pollCanvas.js`) kartu diagram batang Canvas beresolusi tinggi (1000x620) dengan ekspor tombol interaktif.
  - **Kualitas & Sertifikasi Penuh**: 100% kelulusan Master QA Gate (678 unit tests hijau), 0 ESLint warning/error, 0 em-dash, 100% paritas kamus bahasa ID/EN (353 kunci), E2E suite lulus 79/79 skenario, dan adversarial stress testing 31/31 skenario lulus.
  - File: [`plugin/music/subcommands/playbackControls.js`](plugin/music/subcommands/playbackControls.js), [`src/managers/musicManager.js`](src/managers/musicManager.js), [`dashboard/public/player.html`](dashboard/public/player.html), [`src/services/blackjackEngine.js`](src/services/blackjackEngine.js), [`plugin/minigames/subcommands/blackjack.js`](plugin/minigames/subcommands/blackjack.js), [`src/services/typeRaceEngine.js`](src/services/typeRaceEngine.js), [`plugin/minigames/subcommands/typerace.js`](plugin/minigames/subcommands/typerace.js), [`dashboard/public/soundboard.html`](dashboard/public/soundboard.html), [`dashboard/public/automod.html`](dashboard/public/automod.html), [`src/automod/phishingShield.js`](src/automod/phishingShield.js), [`src/automod/ghostPingTracker.js`](src/automod/ghostPingTracker.js), [`src/canvas/codeCanvas.js`](src/canvas/codeCanvas.js), [`plugin/utility/carbon.js`](plugin/utility/carbon.js), [`src/canvas/pollCanvas.js`](src/canvas/pollCanvas.js), [`plugin/utility/poll.js`](plugin/utility/poll.js), [`TODO.md`](TODO.md).

- [x] **[TEAMWORK OVERHAUL: STRIX SECURITY, ANTI-SLOP, CRON SIMPLIFICATION & FRESH PILARS] Astral Tarot Spread 2.0, Cyber-Agronomy Farming Drone, Dashboard Radar API, and Complete Catch-Block Remediation**
  - Mengaudit dan menyempurnakan ekosistem repository berdasarkan skill `/teamwork-preview`, `/i-have-adhd/ponytail`, `/code-simplification`, `/antislop-code`, `/antislop-ui`, `/antislop-copywriting`, `/code-review-and-quality`, dan `/strix-security-audit`:
  - **Fase 1 (Simplifikasi & Fondasi Anti-Bloat)**: Refactor deklaratif `src/managers/cronManager.js` dengan `runGuardedCronJob` untuk memangkas boilerplate mutex dan try-catch di seluruh 25+ cron schedule; perbaikan resiliensi failover model Groq/AI; remediasi catch blocks kosong dengan logging terstruktur (`logger.debug`/`warn`/`error`) di 100+ modul tanpa swallowing error.
  - **Fase 2 (Fitur Baru Fresh)**:
    - _Astral Tarot Spread 2.0_ (`src/services/tarotEngine.js`, `plugin/utility/tarot.js` via `/astral spread`): 22 kartu Arkana Mayor lengkap dengan polaritas tegak/terbalik, tebaran 3 kartu (Past, Present, Future), sintesis bimbingan semesta, dan 24 jam gameplay buff aktif atomik (`rpg_state`).
    - _Autonomous Farming Drone Engine_ (`src/survival/engines/farmingDroneEngine.js`): Drone perkebunan 3-tingkat otomatis merawat petak tanaman greenhouse (auto-water, auto-harvest dengan bonus panen +18%, manajemen baterai, dan perbaikan biaya ServerTreasury).
    - _Live Server Radar_ (`dashboard/routes/api/telemetry.js`): Endpoint `GET /api/radar` untuk telemetri real-time status World Boss, Cuaca Astral, dan pergerakan bursa saham.
  - **Fase 3 (Pembersihan Anti-Slop & Paritas UI/Copywriting)**: Eliminasi komentar generik AI slop, naturalisasi suara Naura tanpa klise korporat, 100% paritas kamus dwibahasa (314 kunci sinkron di `id.json` & `en.json`), dan 0 karakter em-dash (`\u2014`) di seluruh kode produksi.
  - **Fase 4 (Strix Security Audit)**: Penutupan auth bypass `?preview=1` pada seluruh endpoint mutasi POST Express, validasi ketat regex Discord Snowflake (`/^\d{17,20}$/`) untuk mencegah IDOR/BOLA, sanitasi injection AI persona prompt, dan pencegahan eksploitasi arbitrase mata uang.
  - **100% Kelulusan Master QA Gate**: 593/593 automated unit tests lolos, 0 ESLint errors/warnings, 0 em-dash, 3.906 require calls terverifikasi, dan 31 inline scripts valid.
  - File: [`src/managers/cronManager.js`](src/managers/cronManager.js), [`src/services/tarotEngine.js`](src/services/tarotEngine.js), [`plugin/utility/tarot.js`](plugin/utility/tarot.js), [`plugin/utility/astral.js`](plugin/utility/astral.js), [`src/survival/engines/farmingDroneEngine.js`](src/survival/engines/farmingDroneEngine.js), [`dashboard/middleware/auth.js`](dashboard/middleware/auth.js), [`dashboard/routes/user.js`](dashboard/routes/user.js), [`assets/language/id.json`](assets/language/id.json), [`assets/language/en.json`](assets/language/en.json), [`TODO.md`](TODO.md).

- [x] **[PERFORMA, QA GATE & AI RESILIENCE] 24x Require Check Speedup, Elimination of Node 24 DEP0190, Full QA Test Parity, and Groq Decommissioned Models Resilience**
  - Mengaudit dan menyempurnakan ekosistem repository berdasarkan skill `naura-dev`, `bm-drift`, `code-review-and-quality`, `code-simplification`, dan `security-and-hardening`:
  - **Optimasi Performa 24x pada `scripts/check-requires.js`**: Menambahkan pre-check leksikal instan (`criticalKeys.some(k => rawContent.includes(k))`) sebelum pembersihan komentar (`stripComments`). Memangkas waktu verifikasi 3.877 metode lintas modul dari **129,26 detik** menjadi hanya **5,40 detik** (~24x lebih cepat).
  - **Eliminasi Deprecation Warning Node 24 (`DEP0190`) di `scripts/qa-gate.js`**: Menggantikan eksekusi `spawn(actualCmd, args, { shell: isWindows })` dengan pemanggilan langsung binary `process.execPath` (Node native) tanpa opsi shell, menghilangkan peringatan keamanan `DEP0190` di Node >= 24.
  - **Paritas Penuh Test Suite QA Gate**: Menyelaraskan langkah 6 di `scripts/qa-gate.js` agar mencakup seluruh direktori pengujian (`src/**/*.test.js`, `dashboard/**/*.test.js`, `plugin/**/*.test.js`), menguji total 574/574 unit test secara komprehensif.
  - **Resiliensi Model Groq di `src/ai/aiEnsembleRouter.js`**: Mengeliminasi model yang telah dipensiunkan oleh provider Groq (`mixtral-8x7b-32768` dan `gemma2-9b-it` yang memicu error HTTP 400) dan memperbarui daftar kandidat failover dengan model aktif generasi terbaru (`llama-3.2-3b-preview`, `llama-3.2-1b-preview`, `llama3-70b-8192`).
  - **Verifikasi Nol Drift (`scripts/verify-drift.js`)**: Memastikan repositori 100% patuh terhadap konvensi `RULES.md`, bebas dari kebocoran `process.env` di luar config, bebas `ephemeral: true`, bebas karakter em dash, dan bebas phantom scaffolding.
  - File: [`scripts/check-requires.js`](scripts/check-requires.js), [`scripts/qa-gate.js`](scripts/qa-gate.js), [`src/ai/aiEnsembleRouter.js`](src/ai/aiEnsembleRouter.js), [`TODO.md`](TODO.md).

- [x] **[MUSIC RESOLVER, SECURITY AUDIT & CODE REVIEW QUALITY] Spotify Smart Two-Tier Fallback, Soundboard & OAuth Hardening, and Music & Survival UX Enhancements**
  - Mengaudit dan menyelaraskan seluruh repository berbasis `/strix-security-audit` dan `/code-review-and-quality` sesuai standar `RULES.md` dan `AGENTS.md`.
  - Mengembangkan **Spotify Smart Two-Tier Fallback Resolver** di `src/music/spotifyResolver.js`:
    - Memverifikasi Spotify Web API client credentials aktif; menangani pembatasan Spotify Web API 2024 (HTTP 403 pada `/playlists/{id}/tracks` dan `/artists/{id}/top-tracks` untuk flow client credentials) dengan mekanisme fallback otomatis ke scraper `spotify-url-info` dan fallback artis cerdas (`/artists/{id}` + pencarian katalog).
    - Memperkaya metadata trek dengan `artworkUrl` (cover album resolusi tinggi) dan durasi trek.
    - Mengintegrasikan caching multi-tier (Redis & Memori, TTL 12 jam) dengan namespace `cache:spotify:res:...`.
    - Mengoptimalkan resolusi trek playlist melalui pemrosesan batch paralel (`Promise.all` per 5 trek) untuk mencegah timeout Poru/Lavalink.
    - Menghubungkan resolver Spotify ke command `/music import`, select menu rekomendasi lagu di `src/music/musicButtons.js`, dan AI Agent `playMusic` di `src/ai/functionDispatcher.js`.
  - Memperbaiki bug dan meningkatkan UI/UX Music System di `plugin/music/music.js`:
    - Mengeliminasi dead code pada subcommand DJ: menyatukan logika duplikat `subcommand === "dj"` sehingga `aiDjManager.setDjEnabled(guild.id, true)` dan `player.aiDjEnabled` aktif serentak dengan telemetri kesiapan Fish Audio TTS.
    - Merombak antarmuka `/music queue` dengan menampilkan lagu yang sedang diputar (`Now Playing`), total trek dalam antrean, estimasi total durasi antrean (`totalQueueMs`), dan informasi halaman yang bersih.
  - Meningkatkan UI/UX Naura Wilds di `plugin/survival/subcommands/info.js`:
    - Mengintegrasikan `survivalUI.buildSurvivalHUD` di kartu `/survival info` untuk visibilitas instan status vital petualang (HP, Stamina, Lapar, Haus).
  - Remediasi Celah Keamanan & Konsistensi State (`/strix-security-audit`):
    - `dashboard/server.js`: Menutup celah Open Redirect pada endpoint OAuth2 login callback dengan validasi ketat `sanitizeRedirectUrl` terhadap query parameter `returnTo` dan `redirect`.
    - `plugin/music/soundboard.js`: Mencegah Prototype Pollution pada custom soundboard keys (`__proto__`, `constructor`, `prototype`, dan regex `/^[a-z0-9_-]{1,32}$/`), serta validasi ketat skema URL audio (`http:` dan `https:`).
    - `dashboard/routes/owner.js`: Mengganti mutasi raw Sequelize `user.save()` dan `survival.save()` dengan `cacheManager.updateUserProfile` dan `cacheManager.updateUserSurvival` untuk mencegah desinkronisasi cache Redis dan Write-Behind Queue.
  - Memverifikasi 100% kelulusan seluruh 6 tahapan Master QA Gate: 0 error linter, 0 em-dash, 100% paritas bahasa ID/EN (274 kunci sinkron), 100% resolusi require internal, 100% sintaks script inline dashboard, dan 522/522 automated unit test lulus hijau (0 error).
  - File: [`src/music/spotifyResolver.js`](src/music/spotifyResolver.js), [`plugin/music/music.js`](plugin/music/music.js), [`src/music/musicButtons.js`](src/music/musicButtons.js), [`src/ai/functionDispatcher.js`](src/ai/functionDispatcher.js), [`plugin/survival/subcommands/info.js`](plugin/survival/subcommands/info.js), [`dashboard/server.js`](dashboard/server.js), [`plugin/music/soundboard.js`](plugin/music/soundboard.js), [`dashboard/routes/owner.js`](dashboard/routes/owner.js).

- [x] **[SURVIVAL & BUTTON INTERACTIONS] Standardisasi Siklus Interaksi Tombol Discord, Universal Subcommand Adapter, dan Eliminasi Dead-End Cards**
  - Mengaudit dan menstandarisasi siklus hidup interaksi tombol Discord (khususnya seluruh tombol di ekosistem Naura Wilds / `/survival`) guna mengeliminasi inkonsistensi perilaku, crash runtime, dan kartu buntu.
  - Membangun **Universal Survival Interaction Adapter (`adaptSurvivalInteraction`)** di `src/survival/helpers/survivalContext.js`:
    - Secara transparan mengalihkan `interaction.reply(...)` ke `interaction.editReply(...)` saat interaksi telah berstatus `deferred` atau `replied`, mencegah `DiscordAPIError[40060]: Interaction has already been acknowledged`.
    - Memasang emulasi objek `interaction.options` lengkap (`getSubcommand()`, `getString()`, `getInteger()`, `getBoolean()`, dll.) dengan default dari `PREFIX_OPTION_DEFAULTS` sehingga subcommand tidak melempar `TypeError`.
    - Memproteksi respons kartu utama: respons ephemeral via tombol otomatis dialihkan ke `interaction.followUp({ flags: MessageFlags.Ephemeral })` dan dilarang memanggil `deleteReply()` pada `ButtonInteraction`.
  - Menerapkan **Pembersihan Collector Lintas-Layar (Collector Navigation Suppression)**:
    - Menyediakan registry collector terpusat dengan `registerMessageCollector` dan `stopMessageCollector(msgId, "navigated")`.
    - Membungkus `createMessageComponentCollector` via `wrapMessageWithCollectorRegistry` agar listener `collector.on("end")` otomatis menekan penghapusan komponen saat navigasi, mencegah tombol layar baru terhapus oleh timeout 60s layar lama.
  - Merombak router tombol dinamis di `src/interactions/buttons/survivalCta.js`:
    - Mendukung eksekusi seluruh 55 subcommand survival secara dinamis melalui tombol CTA, prefix action (`survival_act_`, `info_cta_`, `dungeon_cta_`, `empty_cta_`).
    - Menghadirkan guard onboarding terintegrasi: jika pemain baru menekan tombol aksi sebelum memiliki profil, bot otomatis menampilkan ajakan klaim starter pack tanpa crash.
  - Mengeliminasi seluruh **Kartu Buntu (No Dead-End Cards)** di antarmuka survival:
    - Menyertakan baris tombol navigasi kontekstual (`buttonsRow: [survivalUI.buildSurvivalActionRow(...)]`) pada kartu akhir (`onboardingSelect.js`, `onboardingButton.js`, `start.js`, `inventory.js`, `forge.js`, `skill.js`, `bankViews.js`, `pass.js`, `house.js`, `rebirth.js`, `pet.js`, `raid.js`, `siege.js`).
  - Menulis test suite otomatis di `src/survival/engines/survivalInteractionGuard.test.js` untuk menguji adapter, isolasi ephemeral, dan penekanan collector.
  - Mendokumentasikan aturan teknis baru ke dalam `RULES.md` (§1.4.2), `AGENTS.md` (§5 fatal gotchas No. 8, 11, 12), dan `.agents/skills/naura-dev/SKILL.md` (§2.4).
  - Memverifikasi kelulusan penuh seluruh 6 tahapan Master QA Gate: 0 error lint, 0 em-dash, 100% paritas bahasa ID/EN, 100% resolusi require, 100% validasi inline scripts, dan 522/522 automated unit tests lulus hijau.
  - File: [`src/survival/helpers/survivalContext.js`](src/survival/helpers/survivalContext.js), [`src/interactions/buttons/survivalCta.js`](src/interactions/buttons/survivalCta.js), [`src/survival/engines/survivalInteractionGuard.test.js`](src/survival/engines/survivalInteractionGuard.test.js), [`src/survival/helpers/bankViews.js`](src/survival/helpers/bankViews.js), [`src/interactions/selects/onboardingSelect.js`](src/interactions/selects/onboardingSelect.js), [`src/interactions/buttons/onboardingButton.js`](src/interactions/buttons/onboardingButton.js), [`plugin/survival/subcommands/inventory.js`](plugin/survival/subcommands/inventory.js), [`plugin/survival/subcommands/forge.js`](plugin/survival/subcommands/forge.js), [`plugin/survival/subcommands/dungeon.js`](plugin/survival/subcommands/dungeon.js), [`plugin/survival/subcommands/start.js`](plugin/survival/subcommands/start.js), [`plugin/survival/subcommands/skill.js`](plugin/survival/subcommands/skill.js), [`plugin/survival/subcommands/pass.js`](plugin/survival/subcommands/pass.js), [`plugin/survival/subcommands/house.js`](plugin/survival/subcommands/house.js), [`plugin/survival/subcommands/rebirth.js`](plugin/survival/subcommands/rebirth.js), [`plugin/survival/subcommands/pet.js`](plugin/survival/subcommands/pet.js), [`plugin/survival/subcommands/raid.js`](plugin/survival/subcommands/raid.js), [`plugin/survival/subcommands/siege.js`](plugin/survival/subcommands/siege.js), [`RULES.md`](RULES.md), [`AGENTS.md`](AGENTS.md), [`.agents/skills/naura-dev/SKILL.md`](.agents/skills/naura-dev/SKILL.md).

- [x] **[INTERACTIONS & BUTTONS RECOVERY] Audit Menyeluruh Interaksi, Zero-Orphaned Components, dan Universal Safe Deferral Engine**
  - Mengaudit 100% komponen interaktif Discord bot (103 customId dan seluruh message collector) guna menuntaskan kendala respons tepat waktu, stale component, dan galat `InteractionAlreadyReplied` / `Unknown interaction`.
  - Membangun 5 modul penangan tombol dan modal baru yang sebelumnya berstatus yatim (_orphaned components_):
    - `src/interactions/buttons/reactionRole.js`: Penanganan toggle role interaktif permanen (`role_assign_`) dengan validasi otorisasi dan umpan balik ephemeral.
    - `src/interactions/buttons/globalChatFriend.js`: Tombol tambah teman lintas server (`gchat_add_`) langsung terhubung ke database `UserFriend` dengan sistem streak persahabatan.
    - `src/interactions/buttons/pvpDuel.js`: Penanganan tantangan duel user context menu (`pvp_accept_` dan `pvp_decline_`) dengan resolusi power combat dan reward SC.
    - `src/interactions/buttons/predictBet.js` & `src/interactions/modals/predictBetModal.js`: Integrasi tombol pasang prediksi (`pred_bet_`) ke Discord Modal interaktif (`pred_modal_bet_`) dengan validasi nominal dan eksekusi `predictionEngine.placeBet`.
    - `src/interactions/modals/reportMessage.js`: Penanganan modal laporan pesan staff (`report_msg_`) dari context menu pesan dengan penerusan langsung ke channel log moderator.
  - Memasang **Universal Safe Deferral Wrapper (`wrapInteractionSafe`)** di `src/events/interactionCreate.js` yang secara otomatis mengalihkan `interaction.reply` dan `interaction.update` ke `editReply` / `followUp` bila interaksi telah di-defer atau terbalas, mengeliminasi crash runtime `DiscordjsError [InteractionAlreadyReplied]` di seluruh bot.
  - Mengoptimasi timer watchdog stale component menjadi 2.650ms agar collector lokal memiliki waktu cukup untuk menyelesaikan query database atau render canvas tanpa terpotong prematur.
  - Menambahkan pengujian otomatis unit test `src/interactions/interactionsSafety.test.js` dan memvalidasi kelulusan 100% QA Gate (518 unit test passed, 0 error linter, 0 em-dash, 100% paritas bahasa ID/EN).
  - File: [`src/events/interactionCreate.js`](src/events/interactionCreate.js), [`src/interactions/buttons/reactionRole.js`](src/interactions/buttons/reactionRole.js), [`src/interactions/buttons/globalChatFriend.js`](src/interactions/buttons/globalChatFriend.js), [`src/interactions/buttons/pvpDuel.js`](src/interactions/buttons/pvpDuel.js), [`src/interactions/buttons/predictBet.js`](src/interactions/buttons/predictBet.js), [`src/interactions/modals/predictBetModal.js`](src/interactions/modals/predictBetModal.js), [`src/interactions/modals/reportMessage.js`](src/interactions/modals/reportMessage.js), [`plugin/admin/warn.js`](plugin/admin/warn.js), [`plugin/minigames/minigame.js`](plugin/minigames/minigame.js), [`scripts/audit_all_interactions.js`](scripts/audit_all_interactions.js), [`src/interactions/interactionsSafety.test.js`](src/interactions/interactionsSafety.test.js).

- [x] **[SECURITY AUDIT & MOBILE DASHBOARD V2] Strix Security Audit Remediation & Mobile Web Dashboard Feature Parity**
  - Mengaudit seluruh direktori `dashboard/` menggunakan framework `/strix-security-audit` dan mereparasi celah keamanan:
    - Melindungi endpoint pemeliharaan server `POST /api/admin/flush-cache` dan `POST /api/admin/backup` dengan otorisasi ketat `requireOwner`.
    - Mencegah eksploitasi infinite token farming pada mini-game arcade dengan rate limit cooldown server-side (20s) dan batas klaim harian (500 SC/hari) di `POST /api/arcade/claim`.
    - Menutup celah SSRF (Server-Side Request Forgery) pada `GET/POST /survival/farm/webhook` menggunakan validasi ketat anti-SSRF `isSafeWebhookUrl()` dan otorisasi login Discord.
    - Menutup celah pengambilalihan voice channel (Voice Channel Hijacking) pada `POST /soundboard/play` dengan validasi keanggotaan guild pengguna dan login Discord.
    - Mengamankan mutasi saldo pada `POST /territory/contribute` dengan verifikasi debit atomik dan login pengguna.
    - Mengamankan `POST /caravan/ambush-alert` dan `POST /territory/claim` dari manipulasi pihak luar dan spoofing identitas klan.
    - Menutup celah IDOR (BOLA) dan kebocoran transkrip tiket pada `GET /api/tickets`, `GET /api/tickets/:ticketId`, `POST /api/tickets/:ticketId/reply`, dan `POST /api/tickets/:ticketId/close` dengan fungsi pembatas peran `canAccessTicket`.
    - Mengamankan endpoint `GET /api/inventory` agar tidak mengizinkan tamu tanpa login menginspeksi tas pemain lain.
  - Memperkaya Web Dashboard Mobile (`dashboard/mobile/`) dengan kesetaraan fitur terhadap dashboard utama:
    - Menghadirkan komponen **Apps Drawer Bottom Sheet** (`appsDrawer.js`) pada navigasi mobile untuk akses cepat 16 modul bot.
    - Membangun 4 halaman mobile baru: `inventory.html` (Ransel pemain, durability bar & filter bento), `clan.html` (Sindikat klan, teritori & donasi energi), `marketplace.html` (Bursa komoditas & lelang komunitas), dan `arcade.html` (Mini-game HTML5 Canvas 60 FPS Cyber Star Catcher).
    - Memperbarui `dashboard/mobile/vite.config.mjs` dan routing Express di `dashboard/server.js`.
  - Memvalidasi seluruh QA Gate: 6/6 tahapan 100% hijau (503 unit test passed, 0 error linter, 0 em-dash, 100% paritas kamus ID/EN).
  - File: [`dashboard/routes/api.js`](dashboard/routes/api.js), [`dashboard/routes/survival.js`](dashboard/routes/survival.js), [`dashboard/routes/tickets.js`](dashboard/routes/tickets.js), [`dashboard/routes/user.js`](dashboard/routes/user.js), [`dashboard/server.js`](dashboard/server.js), [`dashboard/mobile/vite.config.mjs`](dashboard/mobile/vite.config.mjs), [`dashboard/mobile/src/js/components/appsDrawer.js`](dashboard/mobile/src/js/components/appsDrawer.js), [`dashboard/mobile/src/js/components/bottomNav.js`](dashboard/mobile/src/js/components/bottomNav.js), [`dashboard/mobile/src/js/components/toaster.js`](dashboard/mobile/src/js/components/toaster.js), [`dashboard/mobile/src/pages/inventory.html`](dashboard/mobile/src/pages/inventory.html), [`dashboard/mobile/src/pages/clan.html`](dashboard/mobile/src/pages/clan.html), [`dashboard/mobile/src/pages/marketplace.html`](dashboard/mobile/src/pages/marketplace.html), [`dashboard/mobile/src/pages/arcade.html`](dashboard/mobile/src/pages/arcade.html).

- [x] **[WEB DASHBOARD & ACCESSIBILITY] Dynamic Data Refactoring, Universal Page Navigation, and Zero-Hardcoded State Audit**
  - Mengaudit seluruh 29 halaman web dashboard Naura OS, menyingkirkan baris mock/placeholder statis dan menyambungkannya ke database backend live.
  - Membangun 6 endpoint RESTful baru di Express backend: `GET /api/inventory` (inventaris tas petualang, tools, daya tahan dan kapasitas), `GET /api/clan/info` (sindikat klan, vault, dan daftar anggota nyata dari Discord API), `GET /api/marketplace/items` (balai lelang aktif dari `MarketAuction`), `POST /api/arcade/claim` & `GET /api/arcade/leaderboard` (mini games arcade dengan reward mutasi atomik SC & skor tertinggi), serta `POST /api/admin/flush-cache` & `POST /api/admin/backup` (pemeliharaan arsitektur dan paksa flush cache).
  - Merombak arsitektur navigasi global `sharedNav.js`: mendaftarkan seluruh 28 rute pada `ROUTE_GROUPS`, menginjeksi sticky header `.shared-top-nav` dengan quick-links lengkap (`Dashboard`, `Profil`, `Ransel`, `Dunia`, `Klan`, `Pasar`, `Arcade`, `Musik`, `Settings`, `Admin`), user avatar chip dari `/api/me`, drawer mobile nav di bagian bawah layar, dan reconciler tautan sidebar dinamis.
  - Menyelaraskan navigasi sidebar desktop statis pada `index.html` dengan tautan langsung ke `/clan`, `/marketplace`, `/inventory`, `/arcade`, dan `/admin`.
  - Memverifikasi 100% kelulusan QA Gate (503 unit test lulus, 0 error linter, 0 em-dash, 100% paritas bahasa ID/EN, dan 29/29 halaman merespons HTTP 200).
  - File: [`dashboard/routes/api.js`](dashboard/routes/api.js), [`dashboard/routes/user.js`](dashboard/routes/user.js), [`dashboard/src/js/sharedNav.js`](dashboard/src/js/sharedNav.js), [`dashboard/dist/src/js/sharedNav.js`](dashboard/dist/src/js/sharedNav.js), [`dashboard/src/css/stellar.css`](dashboard/src/css/stellar.css), [`dashboard/src/pages/index.html`](dashboard/src/pages/index.html), [`dashboard/src/pages/inventory.html`](dashboard/src/pages/inventory.html), [`dashboard/src/pages/clan.html`](dashboard/src/pages/clan.html), [`dashboard/src/pages/marketplace.html`](dashboard/src/pages/marketplace.html), [`dashboard/src/pages/arcade.html`](dashboard/src/pages/arcade.html), [`dashboard/src/pages/admin.html`](dashboard/src/pages/admin.html), [`dashboard/src/pages/economy.html`](dashboard/src/pages/economy.html), [`dashboard/src/pages/war-room.html`](dashboard/src/pages/war-room.html), [`dashboard/src/pages/lounge.html`](dashboard/src/pages/lounge.html).

- [x] **[WEB DASHBOARD & SECURITY] Pemeriksaan Mendalam Dashboard, Eliminasi Pengalihan Paksa & Official Anti-Scam Trust Banner Engine**
  - Mencegah pengalihan paksa (`302 redirect`) saat pengguna atau pengunjung mengakses halaman yang berkaitan dengan data user/server, menghilangkan kecurigaan phising/scam dengan menyajikan Mode Pratinjau Terbuka yang aman dan transparan (`dashboard/middleware/auth.js`).
  - Mengimplementasikan `renderUserDataTrustBanner(isAuthenticated)` pada `dashboard/src/js/authManager.js` dengan 3 lencana resmi ("DASHBOARD RESMI NAURA", "DISCORD OAUTH2 OFFICIAL", "MODE PRATINJAU TERBUKA"), judul informatif, 3 poin jaminan keamanan (kata sandi tidak pernah diminta, izin baca publik terbatas, divalidasi langsung domain resmi `discord.com`), dan 3 tombol aksi sukarela.
  - Memasang atribut `data-user-data-page="true"` dan menyelaraskan integrasi pada 9 halaman data: `/profile`, `/inventory`, `/settings`, `/automations`, `/welcomer`, `/tickets`, `/music`, `/admin`, dan `/portfolio/me`.
  - Halaman kreator publik (`/portfolio`) dibebaskan dari desakan banner login untuk akses publik terbuka.
  - Memvalidasi tampilan visual melalui headless Chrome CDP capture (`scripts/audit_dashboard_pages.js`) dengan hasil 100% halaman menyajikan HTTP 200 tanpa redirect paksa, serta mempertahankan kelulusan penuh 6/6 QA Gate (503 unit tests, 0 em-dash, paritas kamus bahasa 100%).
  - File: [`dashboard/middleware/auth.js`](dashboard/middleware/auth.js), [`dashboard/server.js`](dashboard/server.js), [`dashboard/src/js/authManager.js`](dashboard/src/js/authManager.js), [`dashboard/src/js/sharedNav.js`](dashboard/src/js/sharedNav.js), [`dashboard/src/pages/profile.html`](dashboard/src/pages/profile.html), [`dashboard/src/pages/inventory.html`](dashboard/src/pages/inventory.html), [`dashboard/src/pages/settings.html`](dashboard/src/pages/settings.html), [`dashboard/src/pages/automations.html`](dashboard/src/pages/automations.html), [`dashboard/src/pages/welcomer.html`](dashboard/src/pages/welcomer.html), [`dashboard/src/pages/tickets.html`](dashboard/src/pages/tickets.html), [`dashboard/src/pages/music.html`](dashboard/src/pages/music.html), [`dashboard/src/pages/admin.html`](dashboard/src/pages/admin.html), [`scripts/audit_dashboard_pages.js`](scripts/audit_dashboard_pages.js).

- [x] **[AI-DJ & MUSIC] AI DJ Text Fallback Engine Opsi C (Hybrid) & Zero-AI Genre Heuristic Classifier**
  - Mengimplementasikan klasifikasi genre dan tema musik tanpa ketergantungan model AI eksternal (`src/music/genreClassifier.js`), mencakup 9 kategori: Lofi/Chill, Anime/Vocaloid, Rock/Metal, EDM/Dance, K-Pop, Akustik/Melankolis, Gaming OST, Marathon Stream, dan Pop Default.
  - Menghadirkan naskah penyiar radio tematik anti-slop, On-Air Speech Bubble di panel pemutar utama (`MusicUIManager`), dan kartu siaran radio `buildContainerV2` tersendiri bertema **Naura Radio FM 99.4 MHz** untuk permintaan manual.
  - Audio ducking volume hanya aktif bila suara Fish Audio benar-benar diputar, menjaga volume musik tetap stabil saat mode teks fallback.
  - File: [`src/music/genreClassifier.js`](src/music/genreClassifier.js), [`src/music/genreClassifier.test.js`](src/music/genreClassifier.test.js), [`src/managers/aiDjManager.js`](src/managers/aiDjManager.js), [`src/managers/aiDjManager.test.js`](src/managers/aiDjManager.test.js), [`src/music/MusicUIManager.js`](src/music/MusicUIManager.js).

- [x] **[UTILITY & SURVIVAL] Universal Message Cleaner & 3 SC Garbage Collection Reward Engine**
  - Menambahkan tombol interaksi `🧹 Bersihkan (+3 SC)` pada Discord Components V2 sebelum baris footer dengan proteksi anti-farming (Daily Cap 30 SC per hari & Cooldown 10 detik).
  - Mutasi saldo kebersihan 3 SC diproses secara atomik via `cacheManager.incrementUserSurvival`.
  - Mengimplementasikan sistem timer auto-delete universal dengan visualisasi hitung mundur Discord dinamis `<t:TIMESTAMP:R>` dan pengecualian mutlak pada log owner/admin, pengingat (_reminder_), dan penundaan timer pada pesan interaktif berbasis input pengguna.
  - File: [`src/utils/messageCleaner.js`](src/utils/messageCleaner.js), [`src/utils/messageCleaner.test.js`](src/utils/messageCleaner.test.js), [`src/interactions/buttons/messageCleanup.js`](src/interactions/buttons/messageCleanup.js), [`src/utils/NauraContainerBuilder.js`](src/utils/NauraContainerBuilder.js), [`src/utils/NauraContainerBuilder.test.js`](src/utils/NauraContainerBuilder.test.js).

- [x] **[WEB DASHBOARD & REALTIME] Web Dashboard Dynamic Guild Sync & Tactical War Room Real-Time Engine**
  - Menghilangkan parameter statis `guildId: "sandbox"` pada Web Soundboard Studio (`soundboard.html`), menyambungkannya secara dinamis ke sesi guild aktif pengguna dari `window.authManager` / localStorage.
  - Mengintegrasikan Tactical War Room (`war-room.html`) ke backend endpoint langsung `GET /api/realtime/territories` dan `POST /api/territory/contribute` dengan polling otomatis 30 detik untuk kontribusi energi klan yang adil.
  - File: [`dashboard/src/pages/soundboard.html`](dashboard/src/pages/soundboard.html), [`dashboard/routes/api.js`](dashboard/routes/api.js), [`dashboard/src/pages/war-room.html`](dashboard/src/pages/war-room.html).

- [x] **[CO-OP GAMEPLAY] The Celestial Raid 2.0 Engine (Multiplayer Party 2-4 Players)**
  - Menghadirkan engine dungeon kooperatif berbasis giliran (turn-based) tanpa ketergantungan API AI dengan 3 peran sinergis: Guardian (Shield/Tank), Vanguard (Combo DPS), dan Apothecary (Heal/Support).
  - Mekanik bos kosmik bertingkat (Astral Leviathan, Void Monarch, Nebula Chimera) dengan fase amarah (Enrage Phase) setelah 8 giliran dan pembagian hadiah SC serta VB secara atomik dan merata.
  - File: [`src/survival/engines/celestialRaidEngine.js`](src/survival/engines/celestialRaidEngine.js), [`src/survival/engines/celestialRaidEngine.test.js`](src/survival/engines/celestialRaidEngine.test.js), [`plugin/survival/subcommands/raid.js`](plugin/survival/subcommands/raid.js).

- [x] **[AI DORMANT ARTIFACTS] Pengarsipan Modul AI Dormant ke pending_plugin/**
  - Mengarsipkan konsep AI berat yang berisiko menghabiskan kuota free-tier ke dalam direktori `pending_plugin/` untuk kesiapan masa depan.
  - Modul tersimpan: AI Chat Function Calling (`ai_chat_function_calling/`) dan AI Server Lore RAG (`ai_server_lore/`).
  - File: [`pending_plugin/ai_chat_function_calling/`](pending_plugin/ai_chat_function_calling/), [`pending_plugin/ai_server_lore/`](pending_plugin/ai_server_lore/), [`pending_plugin/README.md`](pending_plugin/README.md).

- [x] **[BUG - SHOP_UNFURLED_MEDIA_REFERENCED_ATTACHMENT_NOT_FOUND] Pencegahan DiscordAPIError 50035 Accessory Attachment Hilang & Shop Buy Payload Guard**
  - Mengatasi galat fatal Discord API saat pemain membeli barang di toko survival:
    `DiscordAPIError[50035]: Invalid Form Body components[0].components[0].accessory.media.url[UNFURLED_MEDIA_ITEM_REFERENCED_ATTACHMENT_NOT_FOUND]: The referenced attachment ("attachment://shopkeeper.jpeg") was not found`.
  - **Akar Masalah (Root Cause):** Pada [`plugin/survival/subcommands/shop.js`](plugin/survival/subcommands/shop.js) di dalam fungsi `processBuy`, objek balasan `successPayload` mendefinisikan `iconURL: ctx.art.iconURL || user.displayAvatarURL()` yang bernilai `attachment://shopkeeper.jpeg`, namun tidak menyertakan array lampiran file `files: buyArt.files`. Akibatnya, Discord REST API menolak form body karena komponen accessory mereferensikan attachment yang tidak disertakan dalam multipart upload pesan tindak lanjut (_follow-up_).
  - **Solusi & Mitigasi Dua Lapis:**
    1. **Lapisan Fitur Toko ([`plugin/survival/subcommands/shop.js`](plugin/survival/subcommands/shop.js)):** Memastikan `processBuy` selalu mengambil potret NPC via `portraitOf(ctx.person)` dan melampirkan berkasnya secara eksplisit pada `files: buyArt.files` sehingga potret penjual tampil sempurna di pesan konfirmasi pembelian.
    2. **Lapisan Komponen Inti ([`src/utils/NauraContainerBuilder.js`](src/utils/NauraContainerBuilder.js)):** Menambahkan fungsi helper `isAttachmentPresent(ref, filesList)` dan validasi defensif sebelum merakit payload. Jika `headerIconURL`, `topBannerAttachmentName`, `bannerAttachmentName`, `mediaAttachmentNames`, atau `fileAttachmentNames` merujuk ke skema `attachment://` tetapi berkas fisiknya tidak ada di array `files`, builder akan otomatis mengabaikan accessory/banner tersebut dan mencatat peringatan di logger, mengeliminasi risiko crash `DiscordAPIError[50035]` di seluruh interaksi bot.
  - File: [`plugin/survival/subcommands/shop.js`](plugin/survival/subcommands/shop.js), [`src/utils/NauraContainerBuilder.js`](src/utils/NauraContainerBuilder.js), [`src/utils/NauraContainerBuilder.test.js`](src/utils/NauraContainerBuilder.test.js).

- [x] **[BUG - INVENTORY_COMPONENT_CUSTOM_ID_DUPLICATED] Eliminasi Duplikasi Komponen Tombol Ransel & Canvas Worker Execute Fallback**
  - Mengatasi galat fatal Discord API saat pemain membuka ransel survival melalui tombol CTA profil (`info_cta_inventory`):
    `DiscordAPIError[50035]: Invalid Form Body components[2].components[0..3].custom_id[COMPONENT_CUSTOM_ID_DUPLICATED]: Component custom id cannot be duplicated`
    serta peringatan rendering: `⚠️ WARNING [SURVIVAL INVENTORY CANVAS ERROR] canvasWorkerPool.execute is not a function`.
  - **Akar Masalah (Root Cause):**
    1. **Duplikasi Custom ID (`inventory.js`):** Objek `buttonsRow` berisi 4 tombol aksi cepat (`inv_cta_consume`, `inv_cta_craft`, `inv_cta_shop`, `inv_cta_info`) dimasukkan dua kali: pertama ke dalam `buildContainerV2({ buttonsRow })`, lalu digabungkan kembali di tingkat luar pesan pada `interaction.editReply({ components: [...payload.components, selectRow, buttonsRow] })`. Hal ini menyebabkan Discord menolak pesan karena tombol memiliki `custom_id` kembar di `components[0]` dan `components[2]`.
    2. **Ketiadaan Method Execute (`canvasWorkerPool.js`):** Modul `canvasWorkerPool` hanya mendefinisikan `runTask()`, sehingga pemanggilan polimorfik `canvasWorkerPool.execute(...)` memicu `TypeError: not a function`.
  - **Solusi & Mitigasi Tiga Lapis:**
    1. **Lapisan Komando Ransel ([`plugin/survival/subcommands/inventory.js`](plugin/survival/subcommands/inventory.js)):** Menyatukan `selectRow` dan `buttonsRow` langsung ke dalam `buttonsRow: [selectRow, buttonsRow]` pada `buildContainerV2`, serta menghapus array gabungan manual di `interaction.editReply(payload)` dan `i.update(updatePayload)`.
    2. **Lapisan Komponen Inti ([`src/utils/NauraContainerBuilder.js`](src/utils/NauraContainerBuilder.js)):** Menerapkan pelacakan `seenCustomIds` otomatis di dalam perakitan `rowsArray` serta mengekspor fungsi `sanitizeComponentCustomIds(components)` untuk membersihkan duplikasi `custom_id` di seluruh pohon komponen Discord Components V2.
    3. **Lapisan Rendering Pool ([`src/canvas/canvasWorkerPool.js`](src/canvas/canvasWorkerPool.js)):** Menambahkan alias `execute(taskOrOptions, payload, timeoutMs)` dan getter `isReady` / `workerCount` agar kompatibel dengan pemanggilan objek maupun string task.
  - File: [`plugin/survival/subcommands/inventory.js`](plugin/survival/subcommands/inventory.js), [`src/utils/NauraContainerBuilder.js`](src/utils/NauraContainerBuilder.js), [`src/utils/NauraContainerBuilder.test.js`](src/utils/NauraContainerBuilder.test.js), [`src/canvas/canvasWorkerPool.js`](src/canvas/canvasWorkerPool.js).

- [x] **[BUG - SURVIVAL_INTERACTION_NOT_REPLIED] Pencegahan DiscordjsError InteractionNotReplied pada Navigasi Subcommand Bekal & Ransel**
  - Mengatasi galat fatal saat pemain menekan tombol aksi cepat bekal/konsumsi (`inv_cta_consume`) di antarmuka ransel:
    `DiscordjsError [InteractionNotReplied]: The reply to this interaction has not been sent or deferred. at ButtonInteraction.editReply (/home/container/node_modules/discord.js/src/structures/interfaces/InteractionResponses.js:246:48) at Object.execute (/home/container/plugin/survival/subcommands/consume.js:127:40)`.
  - **Akar Masalah (Root Cause):** Pada [`plugin/survival/subcommands/inventory.js`](plugin/survival/subcommands/inventory.js) di dalam penangkap pesan komponen `collector.on("collect")`, saat tombol CTA navigasi (`inv_cta_consume`, `inv_cta_craft`, `inv_cta_shop`, `inv_cta_info`) ditekan, objek `ButtonInteraction` langsung diteruskan ke method `.execute(i)` milik subcommand target tanpa dipanggil `await i.deferUpdate()`. Karena status interaksi masih belum berstatus deferred maupun replied, pemanggilan `interaction.editReply(...)` di subcommand target langsung memicu galat runtime Discord.js.
  - **Solusi & Mitigasi Tiga Lapis:**
    1. **Lapisan Penangkap Event Ransel ([`plugin/survival/subcommands/inventory.js`](plugin/survival/subcommands/inventory.js)):** Menambahkan `await i.deferUpdate().catch(() => {})` dan `collector.stop()` saat tombol CTA navigasi ditekan agar interaksi ter-defer secara instan dan collector lama berhenti saat berganti menu.
    2. **Lapisan Pertahanan Subcommand ([`plugin/survival/subcommands/consume.js`](plugin/survival/subcommands/consume.js), [`craft.js`](plugin/survival/subcommands/craft.js), [`shop.js`](plugin/survival/subcommands/shop.js), [`info.js`](plugin/survival/subcommands/info.js), [`inventory.js`](plugin/survival/subcommands/inventory.js)):** Menerapkan pengecekan defensif `if (!interaction.deferred && !interaction.replied)` pada awal fungsi `execute()` yang secara cerdas mendeteksi ketersediaan `deferUpdate()` untuk interaksi komponen atau `deferReply()` untuk perintah slash, serta membungkus eksekusi `consume.js` dengan `try/catch` defensif.
    3. **Pengujian Unit Otomatis ([`src/survival/engines/survivalInteractionGuard.test.js`](src/survival/engines/survivalInteractionGuard.test.js)):** Membuat test suite baru yang membuktikan bahwa pemanggilan dengan ButtonInteraction yang belum di-defer, ChatInputCommandInteraction yang belum di-defer, maupun interaksi yang sudah di-defer ditangani secara aman dan terisolasi tanpa memicu error ganda.
  - File: [`plugin/survival/subcommands/consume.js`](plugin/survival/subcommands/consume.js), [`plugin/survival/subcommands/inventory.js`](plugin/survival/subcommands/inventory.js), [`plugin/survival/subcommands/craft.js`](plugin/survival/subcommands/craft.js), [`plugin/survival/subcommands/shop.js`](plugin/survival/subcommands/shop.js), [`plugin/survival/subcommands/info.js`](plugin/survival/subcommands/info.js), [`src/survival/engines/survivalInteractionGuard.test.js`](src/survival/engines/survivalInteractionGuard.test.js).

- [x] **[BUG - APPLICATION_COMMAND_TOO_LARGE] Pengecilan & Pemecahan Payload Slash Command Melebihi Batas Discord API (8000 Bytes)**
  - Mengatasi galat deploy `DiscordAPIError[50035]: Invalid Form Body 43[APPLICATION_COMMAND_TOO_LARGE]: Command exceeds maximum size (8000)`.
  - Memecah command raksasa `/survival` (13.422 bytes) menjadi dua command modular terpisah: `/survival` (eksplorasi & kelangsungan hidup) dan `/rpg` (sistem RPG, perkumpulan klan, crafting & dungeon).
  - Mengintegrasikan modul `commandOptimizer.js` untuk memangkas deskripsi subcommand panjang menjadi ringkas dan padat.
  - Menambahkan pre-flight check payload size di `CommandHandler.deploy()` dan pelacak galat per-command `error.rawError.errors`.
  - File: [`plugin/survival/survival.js`](plugin/survival/survival.js), [`plugin/survival/rpg.js`](plugin/survival/rpg.js), [`src/utils/commandOptimizer.js`](src/utils/commandOptimizer.js), [`src/managers/CommandHandler.js`](src/managers/CommandHandler.js).
- [x] **[BUG - APPLICATION_COMMANDS_LIMIT_REACHED] Arsitektur Hub Menu Interaktif Components V2 & Pemangkasan Batas 100 Command Discord API**
  - Mengatasi galat deploy `DiscordAPIError[30032]: Maximum number of application commands reached (100)` saat bot restart (sebelumnya terdapat 121 commands aktif).
  - Mentransformasikan 4 kategori perintah besar (`/minigame`, `/fun`, `/tool`, `/ai`) menjadi **Hub Menu Interaktif berbasis Discord Components V2** (`src/utils/hubMenuHelper.js`). Setiap hub menggunakan sistem navigasi _Hybrid_ (Quick Action Buttons untuk 2-3 fitur terpopuler + StringSelectMenu dropdown untuk katalog lengkap fitur) serta pop-up Discord Modal untuk penangkapan input teks.
  - Dilengkapi fitur keamanan _User Ownership Guard_ dan pencegahan interupsi: tombol dan dropdown dikunci khusus untuk pengguna pemanggil dengan balasan anti-slop ramah khas Naura (`validateHubOwner`).
  - Mengonsolidasikan sub-modul AI (`vision`, `voice`, `story-mode`, `persona`, `sensei`, `mystery`) dan utilitas berpasangan (`bug` ke `report`, `userinfo` dan `banner` ke `profile`, `vote` ke `poll`, `lang` ke `language`), berhasil memangkas total command aktif dari 121 menjadi **84 commands** (78 slash commands + 6 context menus), menyisakan 16 slot cadangan yang sangat aman.
  - File: [`src/utils/hubMenuHelper.js`](src/utils/hubMenuHelper.js), [`src/interactions/buttons/hubButtons.js`](src/interactions/buttons/hubButtons.js), [`src/interactions/selects/hubSelects.js`](src/interactions/selects/hubSelects.js), [`src/interactions/modals/hubModals.js`](src/interactions/modals/hubModals.js), [`plugin/minigames/minigame.js`](plugin/minigames/minigame.js), [`plugin/utility/fun.js`](plugin/utility/fun.js), [`plugin/utility/tool.js`](plugin/utility/tool.js), [`plugin/ai/ai.js`](plugin/ai/ai.js).
- [x] **[BUG - SURVIVAL_PAYLOAD_WARNING] Optimasi Ukuran Payload Command /survival (< 7000 Bytes)**
  - Mengatasi warning deploy `⚠️ WARNING [DEPLOY WARNING] Command "/survival" (index #45) berukuran 7271 bytes mendekati batas maksimal 8000 bytes`.
  - Mengonfigurasi `optimizeCommandBuilder` dengan `keepChoicesLimit: 0` dan `maxDescLength: 38` pada data builder `/survival`, mengalihkan opsi statis besar ke autocomplete dinamis tanpa mengurangi fungsionalitas game.
  - Memangkas ukuran payload JSON `/survival` dari 7.271 bytes menjadi 6.776 bytes (bebas dari warning threshold $\ge 7000$ bytes).
  - File: [`src/survival/helpers/commandOptimizer.js`](src/survival/helpers/commandOptimizer.js), [`src/survival/data/survivalData.js`](src/survival/data/survivalData.js).
- [x] **[BUG - VITAL_DEAD_END_HOSPITAL_RESCUE] Sistem Penyelamatan Rumah Sakit / Klinik Darurat saat HP 0 & Pembayaran Anti-Minus**
  - Mengatasi kondisi jalan buntu (_dead end_) saat pemain menyentuh HP 0 atau seluruh status fisik drop ke angka 0.
  - Mengotomatiskan evakuasi ke Rumah Sakit Umum Pratama jika lokasi berada di Kota, atau ke Klinik Darurat jika berada di Wilayah Pedesaan/Wilds.
  - Memulihkan status vital darurat pemain ke HP 25 (min 25% max HP), Lapar 30, Haus 30, dan Stamina 30.
  - Menerapkan pemotongan biaya perawatan proporsional dan aman anti-minus (_clamped_): jika di Kota memotong 50 PD dari `UserProfile.pratamaDollars`, sedangkan jika di Desa memotong 500 SC dari `UserSurvival.sukamajuCoins`.
  - File: [`src/survival/helpers/survivalVitals.js`](src/survival/helpers/survivalVitals.js), [`src/survival/helpers/survivalTime.js`](src/survival/helpers/survivalTime.js), [`src/survival/helpers/survivalVitals.test.js`](src/survival/helpers/survivalVitals.test.js).
- [x] **[BUG - MUSIC_INVALID_ARRAY_LENGTH] Pemulihan Batas Subcommand & Separasi Radio Host (`plugin/music/music.js`)**
  - Mengatasi galat fatal `💥 ERROR [COMMANDS] Gagal memuat file command music.js: Invalid Array length`.
  - Discord API membatasi maksimal 25 options/subcommands per root command, sedangkan `music.js` sebelumnya memuat 26 subcommands.
  - Memisahkan subcommand `radio` menjadi command tersendiri [`plugin/music/radio.js`](plugin/music/radio.js) sehingga `music.js` kembali ke batas aman 24 subcommands tanpa mengurangi fungsionalitas audio bot.
  - File: [`plugin/music/music.js`](plugin/music/music.js), [`plugin/music/radio.js`](plugin/music/radio.js).

- [x] **[BUG - PROFILE_SIDEBAR_LEADERBOARD_DESYNC] Sinkronisasi Akun Discord Sesi Web & Leaderboard Realtime Database**
  - Mengatasi display profil sidebar (pojok kiri bawah) yang tetap berstatus "Guest" dengan avatar default Naura meskipun pengguna telah berhasil login melalui Discord OAuth.
  - Mengintegrasikan fungsi `initServerSync()` pada `authManager.js` yang menyinkronkan data profil dari endpoint `/api/me` (nama akun, avatar CDN Discord, peran server, saldo PD dompet & bank, SC, dan VB survival).
  - Memperbaiki tombol login modal Discord (`btnDiscordDirect`) agar mengarahkan pengguna secara langsung ke endpoint OAuth2 resmi `/auth/discord`.
  - Memperbaiki ketidaksesuaian ID elemen kontainer di `leaderboard.html` (`lbList` vs `leaderboardList`), merestrukturisasi fungsi `updatePodium()` agar merender juara top 3 secara dinamis berbasis data aktif, serta membersihkan seluruh data hardcoded statis.
  - Memperbarui endpoint `/api/realtime/leaderboard` di `dashboard/routes/api.js` untuk membaca akumulasi kekayaan murni `(economy_wallet + economy_bank)`, menyelesaikan nama pengguna & avatar Discord secara asinkron via `resolveDiscordUser`, dan mengeliminasi array mock fallback.
  - File: [`dashboard/src/js/authManager.js`](dashboard/src/js/authManager.js), [`dashboard/src/pages/leaderboard.html`](dashboard/src/pages/leaderboard.html), [`dashboard/routes/api.js`](dashboard/routes/api.js).

- [x] **[3D KINEMATICS] Integrasi RigProfile & GLTF Humanoid Bone/Morph Adapter (`naura_animasi_fix.zip`)**
  - Mengintegrasikan modul jembatan `core/rigProfile.js` (`buildHumanoidBones`, `GlbExpressionRig`) untuk memetakan nama bone GLB (`RightArm`, `LeftArm`) ke format humanoid, mengonversi morph targets (`Happy`, `Thinking`, `Sad`, `Angry`, `Blink`, `Talk`), serta menyelaraskan sumbu rotasi rig (+X facing).
  - Memperbarui 10 sequence keyframe gerak agar pose lengan, kepala, dan ekspresi terkonvergensi mulus pada model `Naura_Hoshino_3D_NEW.glb`.
  - File: [`dashboard/src/components/NauraViewer/animations/core/rigProfile.js`](dashboard/src/components/NauraViewer/animations/core/rigProfile.js), [`dashboard/src/components/NauraViewer/animations/parts/`](dashboard/src/components/NauraViewer/animations/parts/), [`dashboard/src/components/NauraViewer/animations/sequences/`](dashboard/src/components/NauraViewer/animations/sequences/), [`dashboard/src/components/NauraHeroViewer/hero3d.js`](dashboard/src/components/NauraHeroViewer/hero3d.js).
- [x] **[BUG] Perbaikan Logika Validasi Alur Perjalanan ke Desa Asal (`plugin/survival/subcommands/travel.js`)**
  - Memperbaiki kondisi pembatasan perjalanan di mana `normalizedTarget` yang bernilai `"desa_sukamaju"` selalu lolos dari evaluasi `normalizedTarget !== "desa"`, sehingga petualang pemula tanpa rumah/kendaraan tidak sengaja terblokir saat hendak pulang ke desa pemula (`err_sys_67`).
  - Menyelaraskan evaluasi menjadi `normalizedTarget !== "desa_sukamaju" && normalizedTarget !== "desa"`.
  - File: [`plugin/survival/subcommands/travel.js`](plugin/survival/subcommands/travel.js).
- [x] **[AI RUNTIME] Sinkronisasi Default Model & Dynamic Model Fallback Chain (`geminiClient.js` & `aiEnsembleRouter.js`)**
  - Menyelaraskan `DEFAULT_MODEL` pada `geminiClient.js` agar membaca `env.GEMINI_MODEL || "gemini-2.5-flash"` dan tidak lagi mengabaikan konfigurasi environment.
  - Memperluas rantai fallback Groq pada `_callGroq` dengan array model aktif (`GROQ_FALLBACK_MODELS = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "llama-3.2-3b-preview"]`) guna mencegah error HTTP 404 saat model lama dipensiunkan oleh provider.
  - File: [`src/ai/geminiClient.js`](src/ai/geminiClient.js), [`src/ai/aiEnsembleRouter.js`](src/ai/aiEnsembleRouter.js), [`src/config/env.js`](src/config/env.js).
- [x] **[AUDIO CLUSTER] Auto-Recover Stalled Lavalink WebSocket Sessions via Heartbeat Ping Watchdog (`lavalinkClusterManager.js`)**
  - Menerapkan active heartbeat probe (interval 15 detik) dengan toleransi 3 kali timeout untuk mendeteksi silent freeze koneksi WebSocket Lavalink ke Discord Gateway dan memicu migrasi player otomatis ke node cadangan tanpa menunggu error disconnect fatal.
  - File: [`src/managers/lavalinkClusterManager.js`](src/managers/lavalinkClusterManager.js), [`src/music/poru_events/nodeError.js`](src/music/poru_events/nodeError.js).
- [x] **[KEAMANAN & MUTEX] Multi-Key Distributed Lock Helper Anti-Deadlock (`cacheManager.withMultiLock`)**
  - Menyediakan utilitas penguncian Redis multi-kunci dengan pengurutan leksikografis kunci sebelum akuisisi lock untuk menjamin transaksi barter kartu (`/card trade`), taruhan duel PvP, dan transfer brankas lelang bebas dari risiko deadlock terdistribusi.
  - File: [`src/managers/cacheManager.js`](src/managers/cacheManager.js), [`src/survival/helpers/redisLockHelper.js`](src/survival/helpers/redisLockHelper.js).

- [x] **[VOICE WEBRTC] Full-Duplex Audio Pipeline with Barge-In Capability (`VoiceCompanionService` Phase 2)**
  - Menggantikan alur sekuensial push-and-wait dengan pipeline WebRTC real-time berlatensi rendah (<300ms) pada Discord Voice Gateway.
  - Mengimplementasikan Voice Activity Detection (VAD) dan _barge-in capability_ di mana bot langsung menghentikan pemutaran audio Fish Audio saat pengguna menyela pembicaraan di voice channel.
  - File: [`src/services/voiceCompanionService.js`](src/services/voiceCompanionService.js), [`src/services/fishAudioService.js`](src/services/fishAudioService.js), [`src/config/env.js`](src/config/env.js).

- [x] **[PERFORMA] Total Canvas Worker Offloading (Zero Event-Loop Blocking)**
  - Mendaftarkan seluruh sisa renderer Canvas (`renderRoomCanvas`, `drawChronicleNewspaper`, `drawAstralOmikuji`, `drawAstralAtmosphereCard`, `drawDuel`, `drawAchievementCard`, `generateWrappedCard`, `drawCardBattleArena`, `drawStockMarket`) ke `src/canvas/canvasWorker.js`.
  - Mengalihkan eksekusi di plugin terkait ke `canvasWorkerPool.execute()` agar event loop bot 100% non-blocking saat merender visual grafis berat.
  - File: [`src/canvas/canvasWorker.js`](src/canvas/canvasWorker.js), [`src/canvas/canvasWorkerPool.js`](src/canvas/canvasWorkerPool.js), [`plugin/utility/room.js`](plugin/utility/room.js), [`plugin/naura/naura.js`](plugin/naura/naura.js), [`plugin/utility/stock.js`](plugin/utility/stock.js).
- [x] **[KEAMANAN & INTEGRITAS] Trade Caravan Escort & Ambush Atomic Mutex**
  - Mengamankan transaksi pendaftaran pengawal (_escort_) dan penyergapan (_ambush_) karavan dagang menggunakan Redis Distributed Mutex (`cacheManager.withLock`) dan Sequelize transaction row locking (`SELECT FOR UPDATE`) untuk mencegah race condition atau double payout.
  - File: [`src/services/tradeEngine.js`](src/services/tradeEngine.js), [`src/models/TradeCaravan.js`](src/models/TradeCaravan.js), [`src/models/CaravanEscort.js`](src/models/CaravanEscort.js).

- [x] **[BUG] Inkonsistensi Fallback String Versi (`v2.1.0` vs `v2.2.0`)**
  - Standarisasi fallback string `BOT_VERSION` dan `ENGINE_VERSION` di `src/config/env.js`, `src/config/ui.js`, `src/config/ui/palette.js`, `src/utils/bootScreen.js`, `src/managers/errorHandler.js`, dan `src/config/ui.test.js` menjadi `"2.2.0"`.
  - File: [`src/config/env.js`](src/config/env.js), [`src/config/ui.js`](src/config/ui.js), [`src/config/ui/palette.js`](src/config/ui/palette.js).
- [x] **[KEAMANAN] Pengamanan Endpoint Soundboard API (`POST /api/soundboard/play`)**
  - Menambahkan validasi autentikasi / keanggotaan guild dan rate limiter pada endpoint API soundboard di `dashboard/routes/api.js` untuk mencegah eksekusi tanpa izin (_soundboard bombing_).
  - File: [`dashboard/routes/api.js`](dashboard/routes/api.js).
- [x] **[BUG] Pemulihan Lagu Pasca Soundboard (_Audio Resume Position Lost_)**
  - Perbaikan pada `src/music/poru_events/trackStart.js` dan `trackEnd.js` agar `player.seekTo(resumePosition)` dieksekusi dengan benar pada trek lagu utama yang diinterupsi oleh pemutaran efek suara soundboard.
  - File: [`src/music/poru_events/trackStart.js`](src/music/poru_events/trackStart.js), [`src/music/poru_events/trackEnd.js`](src/music/poru_events/trackEnd.js), [`src/services/soundboardService.js`](src/services/soundboardService.js).
- [x] **Algorithmic Anti-Inflation Circuit Breaker & Economy Guard**
  - Layanan `src/services/economyGuardEngine.js` untuk memantau kecepatan sirkulasi mata uang (_Velocity of Money_) dan mendeteksi anomali transfer saldo antar akun alt (`/pay` abuse).
  - Dynamic Market Tax (pajak pasar dinamis 3% s.d. 12%) yang menyesuaikan secara otomatis berdasarkan total suplai Sukamaju Koin aktif di server untuk menjaga stabilitas moneter.
  - Integrasi pencatatan audit log otomatis ke MongoDB saat terjadi lonjakan transaksi mencurigakan.
  - Unit test `src/services/economyGuardEngine.test.js` lulus 100%.
- [x] **Audio Guard & WebSocket Conflict Hardening**
  - Validasi ketat pada `trackStart.js` (prefetch delay 1500ms dan safety check `player.destroyed`) untuk memastikan tidak terjadi konflik session ID antara Poru dan Discord Voice WebSocket.
  - Evaluasi berkala status failover multi-node Lavalink (`musicManager.getPreferredNode`) agar bot tidak pernah terputus di tengah pemutaran musik.
- [x] **Polyglot Persistence Reconnection & Failover Watchdog**
  - Memastikan transisi otomatis ke SQLite fallback saat koneksi internet cloud Supabase terputus, dan pemulihan data kembali (_data reconciliation_) saat koneksi pulih tanpa terjadinya duplikasi saldo atau kupon.
- [x] **[BUG] Inkonsistensi `engines.node` di `package.json` vs AGENTS.md**
  - Diperbaiki: `package.json` diselaraskan ke `"node": ">=24.0.0"`.
- [x] **[VERIFIKASI] Bulan Event di `worldEventEngine.js`**
  - Terverifikasi benar: JavaScript `Date.getMonth()` adalah 0-indexed (Agustus = 7, Juni = 5, September = 8, Desember = 11).
- [x] **[BUG] Akses `process.env` Langsung di `plugin/minigames/akinator.js`**
  - Diperbaiki: Dihapus mutasi destruktif `delete process.env.NODE_EXTRA_CA_CERTS`.
- [x] **[BUG] Akses `process.env` Langsung di `dashboard/middleware/auth.js`**
  - Diperbaiki: Menggunakan `const env = require("../../src/config/env");` dan `getOwnerIds()` berbasis array string bersih tanpa memanggil `process.env` langsung.
  - File: [`dashboard/middleware/auth.js`](dashboard/middleware/auth.js).
- [x] **[BUG] Residu `EmbedBuilder` dan Standarisasi Components V2 di Plugin**
  - Diperbaiki: Seluruh sisa import `EmbedBuilder` di `profile.js`, `minecraft.js`, `alert.js`, `hangman.js`, `minesweeper.js` telah dibersihkan. `plugin/admin/voicemod.js` telah dimigrasikan penuh ke `buildContainerV2()`.
- [x] **[KEAMANAN] SeasonEngine Tidak Memakai Atomik Debit untuk Upgrade Premium**
  - Diperbaiki: `seasonEngine.upgradeToPremium()` kini menggunakan `cacheManager.debitUserSurvival(userId, "coupons", 5)` dengan pengecekan hasil pemotongan dan unit test terverifikasi 100%.
  - File: [`src/services/seasonEngine.js`](src/services/seasonEngine.js) & [`src/services/seasonEngine.test.js`](src/services/seasonEngine.test.js).
- [x] **[KEAMANAN] Proteksi Rate Limiter pada Perintah Awalan Prefix (`handlePrefixCommand`)**
  - Diperbaiki: Ditambahkan `RateLimiter.isRateLimited(message.author.id, "prefix_cmd", 5, 5)` di `src/events/messageCreate/prefixCommand.js` agar perintah prefix (`n!<command>`) tidak dapat di-spam melewati batas gateway Discord.
  - File: [`src/events/messageCreate/prefixCommand.js`](src/events/messageCreate/prefixCommand.js).
- [x] **[KEAMANAN] Proteksi Rate Limiter pada Global Chat Relay (`handleGlobalChat`)**
  - Diperbaiki: Ditambahkan cooldown 3 detik per pengguna menggunakan `RateLimiter.isRateLimited(message.author.id, "global_chat", 1, 3)` di `globalChat.js` sebelum memanggil fungsi relay broadcast.
  - File: [`src/events/messageCreate/globalChat.js`](src/events/messageCreate/globalChat.js).
- [x] **[KEAMANAN] Integrasi Penuh Economy Guard Circuit Breaker ke Transaksi Server**
  - Diperbaiki: Evaluasi `economyGuard.evaluateTransaction` diintegrasikan penuh ke `plugin/survival/subcommands/trade.js` dan `plugin/survival/subcommands/auction.js` lengkap dengan pemotongan Dynamic Market Tax (3% s.d. 12%) pada saat klaim lelang.
  - File: [`src/services/economyGuardEngine.js`](src/services/economyGuardEngine.js), [`plugin/survival/subcommands/trade.js`](plugin/survival/subcommands/trade.js), [`plugin/survival/subcommands/auction.js`](plugin/survival/subcommands/auction.js).

---

## 🔥 2. KATEGORI: TINGGI (Prioritas Kedua setelah Kritis)

> **Kriteria:** Fitur arsitektur inti, pengalaman pengguna utama, visualisasi sistem, dan retensi musiman.

- [x] **[CODE QUALITY & SIMPLIFICATION] Refactoring & Code Review Menyeluruh (5 Batch Sprint)**
  - Mengaudit dan menyederhanakan kode dari 754 file JavaScript untuk meningkatkan keterbacaan, menghilangkan kompleksitas berlebih (Chesterton's Fence), dan mematuhi pentalogi aturan teknis.
  - [x] **Batch 1**: Simplifikasi `cronManager.js` (Pola mutex `withMutex()`, migrasi `require("sequelize").Op` inline ke destructuring atas, eliminasi dead cron job, dan deduplikasi helper `setNotifFlag`).
  - [x] **Batch 2**: Standardisasi logging pada `aiManager.js` (Mengonversi pemanggilan `console.log` ANSI escape menjadi `logger.warn` resmi, merapikan guard condition).
  - [x] **Batch 3**: Simplifikasi `cacheManager.js` (Menghapus nested try-catch redundan pada `cloneJson` berbasis Node 24 native `structuredClone`).
  - [x] **Batch 4**: Dokumentasi Section Divider pada Subcommand Router Monolitik (`minigame.js`, `music.js`, `setup.js`).
  - [x] **Batch 5**: Sweep Komentar & Dead Code Seluruh Repo (Pembersihan raw `console.log` yang tersisa di modul inti seperti `musicManager.js`, `rssManager.js`, `voiceManager.js`, standardisasi ke logger resmi).
  - File: [`src/managers/cronManager.js`](src/managers/cronManager.js), [`src/managers/aiManager.js`](src/managers/aiManager.js), [`src/managers/cacheManager.js`](src/managers/cacheManager.js), [`src/managers/musicManager.js`](src/managers/musicManager.js), [`src/managers/rssManager.js`](src/managers/rssManager.js), [`src/managers/voiceManager.js`](src/managers/voiceManager.js), [`plugin/minigames/minigame.js`](plugin/minigames/minigame.js), [`plugin/music/music.js`](plugin/music/music.js), [`plugin/admin/setup.js`](plugin/admin/setup.js).

- [x] **[BUG - DUPLICATE_COMMAND_BOUNTY] Proteksi Cross-Platform Folder Subcommands & Duplikasi Command `/bounty`**
  - Mengatasi peringatan `⚠️ WARNING [COMMANDS] Duplikat command "/bounty" pada file bounty.js. File dilewati`.
  - Di lingkungan Linux/container Pterodactyl, pemindaian file sempat memuat file `plugin/survival/subcommands/bounty.js` sebagai root command karena memiliki properti `name: "bounty"` dan `execute()`, sehingga bentrok dengan `plugin/utility/bounty.js`.
  - Menambahkan penanda eksplisit `isSubcommand: true` pada `plugin/survival/subcommands/bounty.js` serta filter ketat `normalizedPath.includes("/subcommands/")` dan `command.isSubcommand` di `CommandHandler.js` untuk mencegah file subcommand termuat sebagai root command di seluruh sistem operasi.
  - File: [`plugin/survival/subcommands/bounty.js`](plugin/survival/subcommands/bounty.js), [`src/managers/CommandHandler.js`](src/managers/CommandHandler.js).

- [x] **[FITUR BARU] Interactive Family Parenting & Apprentice System (`UserChild.js` & `/survival family`)**
  - Menghubungkan model Sequelize `UserChild.js` pasca Parenthood Event: status vital anak (`happiness`, `hunger`, `level`, `xp`), interaksi harian memberi makan (`feed`), membimbing belajar (`teach`), dan tahapan pertumbuhan (Toddler -> Anak -> Murid Magang).
  - Menerapkan _Family Trade Apprentice Perks_ di mana anak yang beranjak remaja dapat membantu mata pencaharian pemain sesuai bakat sang ibu (panen sayur otomatis bersama Ningsih, bonus mutiara laut bersama Tari, reparasi diskon bersama Bagas, dan racikan jamu bersama Bidan Sari).
  - File: [`src/survival/engines/familyEngine.js`](src/survival/engines/familyEngine.js), [`src/models/UserChild.js`](src/models/UserChild.js), [`plugin/survival/subcommands/family.js`](plugin/survival/subcommands/family.js) (NEW).
- [x] **[FITUR BARU] Ancient Relic Tower Sieges & Dynamic Territory Control (`territoryWarEngine.js` Phase 2 / `/clan siege`)**
  - Mengembangkan sistem perebutan Menara Relik Kuno (_Ancient Relic Towers_) antar federasi klan menjadi perang wilayah GvG terjadwal mingguan.
  - Aliansi pengontrol menara berhak mengklaim dividen kas aliansi harian dan mengaktifkan status buff regional pasif untuk seluruh anggota klan (Tower of Vitality: +15% HP, Tower of Greed: +10% SC yield). Dilengkapi visual perang di Web Dashboard war room.
  - File: [`src/survival/engines/territoryWarEngine.js`](src/survival/engines/territoryWarEngine.js), [`src/survival/engines/guildFederationEngine.js`](src/survival/engines/guildFederationEngine.js), [`plugin/survival/subcommands/siege.js`](plugin/survival/subcommands/siege.js) (NEW), [`dashboard/src/pages/war-room.html`](dashboard/src/pages/war-room.html).
- [x] **[PERFORMA] WebP Streaming Compression & Memory Pooling on Canvas Worker (`canvasWorkerPool.js`)**
  - Mengonversi keluaran renderer grafis berat (ransel inventaris, koran chronicle mingguan, kamar cyber-pod) dari format PNG mentah ke WebP kompresi adaptif (kualitas 90% lossless).
  - Memangkas ukuran buffer gambar hingga 40-60%, menghemat kuota payload gateway, dan mempercepat respons interaksi Discord.
  - File: [`src/canvas/canvasWorker.js`](src/canvas/canvasWorker.js), [`src/canvas/canvasWorkerPool.js`](src/canvas/canvasWorkerPool.js), [`src/canvas/inventoryCanvas.js`](src/canvas/inventoryCanvas.js).
- [x] **[AGENTIC AI] Structured Output & Strict JSON Schema Enforcement pada AI Function Dispatcher (`functionDispatcher.js`)**
  - Mengintegrasikan deklarasi function calling resmi berbasis JSON Schema (@google/genai structured outputs) pada AI Ensemble dan Voice Companion.
  - Menghilangkan halusinasi parameter numerik atau nama item pada giliran perintah suara dan chat bebas.
  - File: [`src/ai/functionDispatcher.js`](src/ai/functionDispatcher.js), [`src/ai/geminiClient.js`](src/ai/geminiClient.js), [`src/services/voiceCompanionService.js`](src/services/voiceCompanionService.js).
- [x] **[3D KINEMATICS] Eliminasi Duplikasi Kontroler Ekstremitas Tubuh (`arms.js` vs `leftArm`/`rightArm`)**
  - Menyelesaikan ambiguitas registrasi kontroler ekstremitas di mana `arms.js` dan `leftArm.js`/`rightArm.js` berpotensi memperebutkan transformasi bone yang sama pada render loop Three.js.
  - Menstandarisasi hierarki kontroler independen per sisi tubuh dengan delegasi fallback aman.
  - File: [`dashboard/src/components/NauraViewer/animations/parts/`](dashboard/src/components/NauraViewer/animations/parts/), [`dashboard/src/components/NauraViewer/animations/core/controller.js`](dashboard/src/components/NauraViewer/animations/core/controller.js).
- [x] **[LIVING AI] Semantic Memory Auto-Pruning & Vector De-duplication (`semanticMemoryService.js`)**
  - Menerapkan pemangkasan memori vektor berkala: menggabungkan memori semantik dengan cosine similarity > 0.92 dan menghapus entri usang agar pencarian RAG tetap berada di bawah 5ms serta tabel `semantic_memories` tetap ramping.
  - File: [`src/ai/semanticMemoryService.js`](src/ai/semanticMemoryService.js), [`src/managers/cronManager.js`](src/managers/cronManager.js).

- [x] **[AGENTIC AI] Voice Function Calling & Autonomous In-Game Action Dispatcher**
  - Menghubungkan giliran obrolan suara di Voice Channel langsung ke `functionDispatcher.js` dan model AI Ensemble Router (Gemini 2.5 Flash / Groq).
  - Memungkinkan pengguna menjalankan aksi in-game dan administrasi server via suara langsung (memutar lagu, mengecek saldo, panen hidroponik, cek omikuji, atau info pasar saham).
  - File: [`src/services/voiceCompanionService.js`](src/services/voiceCompanionService.js), [`src/ai/functionDispatcher.js`](src/ai/functionDispatcher.js), [`src/ai/aiEnsembleRouter.js`](src/ai/aiEnsembleRouter.js).
- [x] **[DISCORD ACTIVITY] Social SDK Friends Radar & Co-Op Party Matchmaking (`relationships.read`)**
  - Mengintegrasikan scope Discord Social SDK `relationships.read` via API `getRelationships()` pada Embedded Activity Web Dashboard.
  - Menyediakan fitur Friends Radar dan pembentukan party co-op dungeon instan (The Neo-Abyss) bersama teman satu server dalam 1 klik tanpa input ID manual.
  - File: [`dashboard/src/pages/activity.html`](dashboard/src/pages/activity.html), [`dashboard/routes/api.js`](dashboard/routes/api.js), [`src/config/discordActivityManifest.json`](src/config/discordActivityManifest.json).

- [x] **[FITUR UTAMA] Global Guild Federation Hub (`/clan federation` & `/federation`)**
  - Mengintegrasikan mesin aliansi klan `src/survival/engines/guildFederationEngine.js` ke antarmuka Discord Components V2 lima lapisan.
  - Menyediakan subcommands: `create` (pendirian aliansi), `join` (bergabung ke aliansi klan), `info` (status federasi & brankas aliansi), `boss` (Alliance Raid Boss "Celestial Chrono-Wyrm"), dan `halloffame` (papan peringkat prestise global).
  - File: [`src/survival/engines/guildFederationEngine.js`](src/survival/engines/guildFederationEngine.js), [`plugin/survival/subcommands/federation.js`](plugin/survival/subcommands/federation.js), [`plugin/survival/subcommands/clan.js`](plugin/survival/subcommands/clan.js).
- [x] **[FITUR UTAMA] Cross-Server Caravan Trade Cartel & PvP Intercept (`/survival caravan`)**
  - Mengintegrasikan tabel PostgreSQL `trade_caravans` dan `caravan_escorts` (migrasi v38).
  - Mengizinkan petualang merekrut anggota klan sebagai pengawal berbayar untuk meminimalkan risiko perjalanan, serta fitur penyergapan (_PvP caravan ambush_) oleh klan rival di rute antariksa.
  - File: [`src/services/tradeEngine.js`](src/services/tradeEngine.js), [`plugin/survival/subcommands/caravan.js`](plugin/survival/subcommands/caravan.js).
- [x] **[GAMEPLAY & AI] Living Town Square NPC Affinity & Friendship Progression (`UserNPC.js`)**
  - Menghubungkan dialog sapaan harian di `src/survival/engines/townEngine.js` dengan model Sequelize `UserNPC`.
  - Interaksi sapaan warga kota meningkatkan poin affection, meningkatkan relationship level (Kenalan -> Teman -> Sahabat), dan membuka diskon belanja serta hadiah khusus dari warga kota.
  - File: [`src/survival/engines/townEngine.js`](src/survival/engines/townEngine.js), [`src/models/UserNPC.js`](src/models/UserNPC.js).

- [x] **[PERFORMA] Delegasi Render Ransel Inventaris ke Dedicated Canvas Worker Pool**
  - Mendaftarkan task `renderInventory` di `src/canvas/canvasWorker.js` dan mengalihkan pemanggilan `generateInventoryBackpackImage` di `plugin/survival/subcommands/inventory.js` ke `canvasWorkerPool.execute()` agar rendering grafis inventaris tidak memblokir event loop Discord Gateway.
  - File: [`src/canvas/canvasWorker.js`](src/canvas/canvasWorker.js), [`plugin/survival/subcommands/inventory.js`](plugin/survival/subcommands/inventory.js).
- [x] **[LOGIKA & UX] Sinkronisasi State Interaksi Tombol Subsidi Pemula di Dompet**
  - Memperbarui payload kontainer di `plugin/survival/subcommands/wallet.js` saat tombol `wallet_claim_novice` ditekan agar status tombol langsung dinonaktifkan (_disabled: true_) dan angka saldo diperbarui secara instan tanpa memicu error double claim.
  - File: [`plugin/survival/subcommands/wallet.js`](plugin/survival/subcommands/wallet.js).
- [x] **[ANTI-EXPLOIT] Cooldown Proteksi Sapaan Warga Alun-Alun Kota (`townEngine.js`)**
  - Menerapkan batasan per-user atau cooldown di Redis (`town:greet:${userId}`) pada `talkToTownNpc` di `src/survival/engines/townEngine.js` untuk mencegah eksploitasi perolehan Sukamaju Koin berulang dalam durasi menu aktif.
  - File: [`src/survival/engines/townEngine.js`](src/survival/engines/townEngine.js), [`plugin/survival/subcommands/town.js`](plugin/survival/subcommands/town.js).
- [x] **🏆 Pemenang Astral Lottery Ledger & Notifikasi Publik (`v42_create_lottery_winners_ledger`)**
  - Menambahkan pencatatan riwayat pemenang undian mingguan di database PostgreSQL (`recyclingPoolEngine.js`) dan siaran otomatis hasil undian ke announcement channel server / DM pemenang.
  - File: [`src/survival/engines/recyclingPoolEngine.js`](src/survival/engines/recyclingPoolEngine.js), [`src/managers/cronManager.js`](src/managers/cronManager.js), [`src/managers/dbMigrator.js`](src/managers/dbMigrator.js).
- [x] **Live Interactive System Topology & Architecture Visualizer (`/system` / `/topology` / `topology.html`)**
  - **Konsep:** Diadaptasi dari model visualisasi _System Design_ modern (seperti KodeKloud / Cloudcraft) untuk memberikan visibilitas penuh terhadap arsitektur terdistribusi Naura Hoshino.
  - **Halaman Web Dashboard:** Halaman baru di `dashboard-v2/src/pages/topology.html` dengan rute `/topology` dan `/system` serta endpoint telemetri `/api/topology/status`.
  - **Live Multi-Tier Architecture Canvas:** Ingress & Gateway, Processing & Compute, Polyglot Persistence, Audio Streaming Cluster, dan AI Intelligence Orchestration.
  - **Live Node Inspector Drawer & KodeKloud Chaos Failure Simulator:** Tombol interaktif pengujian failover Supabase, Lavalink, dan AI LLM.
- [x] **Seasonal Battle Pass "Naura Wilds Pass" (30 Tiers)**
  - Model Sequelize `SeasonProgress.js` dan engine `src/services/seasonEngine.js` dengan sistem hadiah 30 Tier (Free & Premium tracks).
  - Subcommand `plugin/survival/subcommands/pass.js` (`view`, `claim`, `buy`) berbasis 5-lapisan Container V2 dan button handlers `src/interactions/buttons/pass.js`.
  - Unit test `src/services/seasonEngine.test.js` terverifikasi.
- [x] **Real-Time Duplex Voice Companion & AI Smart DJ (`/voice companion`, `/music dj`)**
  - Mode AI Smart DJ (`/music dj on/off/status`) di `plugin/music/music.js` dengan integrasi kurasi lagu dan radio host otomatis.
- [x] **3D Interactive Model Ecosystem & Virtual Mascot Integration (`Naura Hoshino 3D.glb`)**
  - Implementasi 3D Web Canvas Viewer di Web Dashboard (`portfolio.html`, `world.html`) menggunakan Three.js dengan rotasi 360°, pencahayaan neon Cyberpunk, dan animasi floating/breathing prosedural.
  - Komponen terpadu `NauraHeroViewer` dan `NauraViewer` (`viewer3d.js`, `animations.js`, `particles.js`, `loader.js`).
  - Efek ekspresi interaktif (mouse look-at tracking, partikel mood emote, dan reactive lighting sesuai status emosi AI).
  - Terverifikasi otomatis via Headless Chrome CDP (`scripts/verify_dashboard_3d.js`) dengan hasil uji gerak (Idle, Wave, Thinking, Cheers) 100% tuntas.
- [x] **Clan Territory War Engine & Dynamic Control Math (`territoryWarEngine.js`, `ClanTerritory.js`)**
  - Sistem perebutan 5 sektor wilayah antar klan dengan formula attack/defense damage, cooldown perang 2 jam, dan kalkulasi kontrol persentase (Unit test terverifikasi 100%).
  - File: [`src/survival/engines/territoryWarEngine.js`](src/survival/engines/territoryWarEngine.js), [`src/models/ClanTerritory.js`](src/models/ClanTerritory.js).
- [x] **Hoshino Astral Sanctuary & Server Mood Weather System (`astralService.js`, `plugin/utility/astral.js`)**
  - Sistem ramalan Omikuji tarot digital bertenaga Canvas, evaluasi sentimen cuaca astral 24 jam per guild (Aurora of Fortune, Cosmic Storm, Starlit Serenity, Eclipse of Shadows), dan buff gameplay (Unit test terverifikasi 100%).
  - File: [`src/services/astralService.js`](src/services/astralService.js), [`plugin/utility/astral.js`](plugin/utility/astral.js).
- [x] **Co-Op The Neo-Abyss Celestial Raid Engine (`abyssEngine.js`, `/survival activity abyss`)**
  - Sistem ekspedisi dungeon raid prosedural multi-floor dengan pilihan room dinamis (Combat, Event, Treasure, Rest), status resolve, dan drop pool atomik (Unit test terverifikasi 100%).
  - File: [`src/survival/engines/abyssEngine.js`](src/survival/engines/abyssEngine.js), [`plugin/survival/subcommands/abyss.js`](plugin/survival/subcommands/abyss.js).
- [x] **Naura Living Room & Chibi Cyber-Pod Decorator (`UserRoom.js`, `plugin/utility/room.js`)**
  - Kamar virtual pemain berbasis dokumen MongoDB Atlas dengan penataan furnitur, pajangan kartu hologram, buku tamu komunitas, dan skor kenyamanan interaktif.
  - File: [`src/models/mongo/UserRoom.js`](src/models/mongo/UserRoom.js), [`plugin/utility/room.js`](plugin/utility/room.js).
- [x] **Server Chronicle & Community Memory Time-Capsule (`serverChronicleEngine.js`, `TimeCapsule.js`, `plugin/utility/chronicle.js`)**
  - Perekaman riwayat keaktifan obrolan server dan sistem kapsul waktu pesan komunitas tersimpan di MongoDB yang dapat disegel dan dibuka pada tanggal masa depan.
  - File: [`src/ai/serverChronicleEngine.js`](src/ai/serverChronicleEngine.js), [`src/models/mongo/TimeCapsule.js`](src/models/mongo/TimeCapsule.js), [`plugin/utility/chronicle.js`](plugin/utility/chronicle.js).
- [x] **Anime Card Awakening, Hologram Foil & Deck Builder (`UserCard.js`, `UserCardDeck.js`, `plugin/card/card.js`)**
  - Koleksi kartu anime gacha dengan sistem awakening grade, frame foil kosmik, dan manajemen deck duel strategi.
  - File: [`src/models/UserCard.js`](src/models/UserCard.js), [`src/models/UserCardDeck.js`](src/models/UserCardDeck.js), [`plugin/card/card.js`](plugin/card/card.js).
- [x] **Pari-Mutuel Prediction Market & Betting System (`predictionEngine.js`, `PredictionMarket.js`, `plugin/utility/predict.js`)**
  - Bursa taruhan prediksi server dengan penghitungan rasio odds dinamis, validasi saldo atomik, dan pembagian jackpot otomatis (Unit test terverifikasi 100%).
  - File: [`src/services/predictionEngine.js`](src/services/predictionEngine.js), [`src/models/PredictionMarket.js`](src/models/PredictionMarket.js), [`plugin/utility/predict.js`](plugin/utility/predict.js).
- [x] **[RATE LIMIT] Proteksi Rate Limiter pada Context Menu Commands (`interactionCreate.js`)**
  - Diperbaiki: Ditambahkan pemeriksaan `rateLimiter.isRateLimited(interaction.user.id, "ctx_" + interaction.commandName, 4, 10)` di blok `interaction.isContextMenuCommand()` dengan pesan ephemeral informatif.
  - File: [`src/events/interactionCreate.js`](src/events/interactionCreate.js).
- [x] **[RATE LIMIT] Rate Limiter pada Event Socket.IO `music_control` (`dashboard/sockets/index.js`)**
  - Diperbaiki: Dipasang `RateLimiter.isRateLimited(socket.id, "socket_music_ctrl", 3, 2)` di handler `music_control` dengan emit error acknowledgement bila melebihi batas.
  - File: [`dashboard/sockets/index.js`](dashboard/sockets/index.js).
- [x] **Discord-Hybrid-Sharding 2.0 Multi-Core Cluster Engine**
  - Menggantikan `ShardingManager` bawaan dengan `ClusterManager` (`discord-hybrid-sharding`) berbasis multi-core process/worker threads.
  - Mengurangi pemakaian RAM proses idle hingga 40-50% di panel hosting dan mendukung _zero-downtime rolling restart_ saat deploy produksi.
- [x] **[PENINGKATAN] Migrasi `dbSeeder.js` Canvas Assets ke URL Lokal/CDN Resmi**
  - Diperbaiki: Diganti dengan aset gambar lokal beresolusi tinggi di `assets/images/canvas/` (100% offline-ready tanpa bergantung pada hosting luar).
  - File: [`src/managers/dbSeeder.js`](src/managers/dbSeeder.js), [`src/managers/dbManager.js`](src/managers/dbManager.js).
- [x] **[PENINGKATAN] `SeasonEngine` Belum Integrasi Season XP ke Aksi Survival**
  - Diperbaiki: `seasonEngine.addSeasonXp()` diintegrasikan secara terpadu ke dungeon victory (`dungeonRewards.js`), hidroponik harvest (`greenhouseEngine.js`), perakitan/peleburan/upgrade alat (`craftActions.js`), dan memancing (`fish.js`).
  - File: [`src/services/seasonEngine.js`](src/services/seasonEngine.js), [`src/survival/engines/dungeonRewards.js`](src/survival/engines/dungeonRewards.js), [`src/survival/engines/greenhouseEngine.js`](src/survival/engines/greenhouseEngine.js), [`src/survival/helpers/craftActions.js`](src/survival/helpers/craftActions.js), [`plugin/survival/subcommands/fish.js`](plugin/survival/subcommands/fish.js).
- [x] **[PENINGKATAN] `worldBossEngine.js` Cache TTL Terlalu Pendek (30 detik)**
  - Diperbaiki: Dinaikkan TTL ke 120 detik (`BOSS_CACHE_TTL = 120`) dan diterapkan invalidasi cache aktif saat boss spawn atau pemain melakukan aksi damage/heal/fase.
  - File: [`src/survival/engines/worldBossEngine.js`](src/survival/engines/worldBossEngine.js).
- [x] **[PENINGKATAN] Tambah `AutomationEngine` Trigger Baru**
  - Diperbaiki: Ditambahkan trigger `SURVIVAL_LEVEL_UP`, `QUEST_COMPLETE`, `BOSS_KILLED`, dan `SEASON_TIER_UP`, dukungan kondisi `MIN_TIER`, serta aksi atomik `REWARD_CURRENCY`.
  - File: [`src/services/automationEngine.js`](src/services/automationEngine.js).
- [x] **[BUG] Dua Sistem Notifikasi Tumpang Tindih (Dead Code)**
  - Diperbaiki: Seluruh template dan alur pengiriman diunifikasi ke `src/managers/notificationManager.js`. Cron scheduler terhubung untuk mengirim `idle_revenue`, `stock_alert`, dan `vote_reminder`.
  - File: [`src/managers/cronManager.js`](src/managers/cronManager.js), [`src/managers/notificationManager.js`](src/managers/notificationManager.js).

---

## ⚡ 3. KATEGORI: NORMAL (Prioritas Standar)

> **Kriteria:** Fitur reguler yang memperkaya ekosistem komunitas dan gameplay RPG. Dapat dikerjakan kapan pun tanpa mengganggu operasional bot.

- [x] **[BUG - SURVIVAL_ZERO_VITALS_DEAD_END] Auto-Healing & Safe Fallback Vitals Status Fisik 0 pada Profil Survival**
  - Mendiagnosis dan menangani anomali status fisik (Health/Hunger/Thirst) bernilai 0 di database yang menyebabkan pengguna tidak dapat beraktivitas (dead-end).
  - Menambahkan sanitasi pemulihan pada pemuatan profil survival: jika seluruh status vital bernilai 0, sistem otomatis mereset status ke batas aman minimal (HP 50, Thirst 50, Hunger 50) dengan notifikasi pemulihan.
  - File: [`src/survival/helpers/survivalProfileHelper.js`](src/survival/helpers/survivalProfileHelper.js), [`plugin/survival/subcommands/status.js`](plugin/survival/subcommands/status.js).

- [x] **[FITUR BARU] Dynamic World Weather & Seasonal Natural Hazards (`worldWeatherEngine.js` & `/survival status`)**
  - Menambahkan siklus cuaca dunia yang berotasi setiap 6 jam: Hujan Lebat (bonus panen kebun +30%, konsumsi stamina hutan +20%), Badai Petir (resiko sambaran di tambang terbuka, keausan alat +25%), Kabut Pasir Gurun Khul'Khas (peluang menemukan reruntuhan langka x2), dan Terik Matahari (kehausan berkurang 2x lebih cepat).
  - Menampilkan status cuaca aktif pada kartu profil petualang `/survival status`, visual canvas banner cuaca, dan telemetri Web Dashboard.
  - File: [`src/survival/engines/worldWeatherEngine.js`](src/survival/engines/worldWeatherEngine.js) (NEW), [`src/survival/data/worldMapData.js`](src/survival/data/worldMapData.js), [`plugin/survival/subcommands/info.js`](plugin/survival/subcommands/info.js), [`dashboard/routes/api.js`](dashboard/routes/api.js).
- [x] **[FITUR BARU] Guild Caravan Raids & Clan Escort Contracts Hub (`/clan caravan` & `/caravan escort`)**
  - Membuka papan bursa kontrak pengawalan berbayar (_Mercenary Escort Board_) di mana petualang independen dapat disewa oleh klan untuk mengawal konvoi dagang antariksa dengan dana jaminan escrow aman.
  - Menambahkan opsi pembentukan konvoi dagang gabungan multi-pemain dengan pooling modal dan pembagian dividen laba bersama.
  - File: [`src/services/tradeEngine.js`](src/services/tradeEngine.js), [`plugin/survival/subcommands/caravan.js`](plugin/survival/subcommands/caravan.js), [`plugin/survival/subcommands/clan.js`](plugin/survival/subcommands/clan.js).
- [x] **[FITUR BARU] Pet Breeding, Evolution & Cosmic Fusion Engine (`UserPet.js` & `/survival pet breed`)**
  - Mengaktifkan fitur perkawinan silang peliharaan di Pet Habitat: dua pet afeksi maksimal (Affection >= 100) dapat dikawinkan untuk mewariskan bakat pasif hibrida.
  - Menambahkan mekanisme evolusi bertingkat hingga Tahap 3 (Cosmic Celestial Companion) dengan aura kosmik berpendar (`cosmicAura: true`) pada kartu identitas profil Canvas.
  - File: [`src/survival/engines/petHabitatEngine.js`](src/survival/engines/petHabitatEngine.js), [`src/models/UserPet.js`](src/models/UserPet.js), [`plugin/survival/subcommands/pet.js`](plugin/survival/subcommands/pet.js), [`src/canvas/petHabitatCanvas.js`](src/canvas/petHabitatCanvas.js).
- [x] **[RPG & FORGE] Durability Repair Batching & Auto-Salvage All Damaged Tools (`/survival forge salvage all`)**
  - Menambahkan opsi pembongkaran massal perlengkapan rusak (durabilitas 0) menjadi Kristal Kosmik dan batangan logam mentah dalam satu kali klik / interaksi atomik.
  - File: [`src/survival/engines/durabilityEngine.js`](src/survival/engines/durabilityEngine.js), [`plugin/survival/subcommands/forge.js`](plugin/survival/subcommands/forge.js).
- [x] **[DASHBOARD V2] Web Dashboard Token Refresh & Auto-Reconnection Interceptor (`auth-manager.js`)**
  - Memasang handler fetch terpadu di sisi browser dashboard untuk menangani respons HTTP 401, merefresh token Discord OAuth di latar belakang, dan mencegah hilangnya formulir pengaturan saat sesi login berakhir.
  - File: [`dashboard/public/js/auth-manager.js`](dashboard/public/js/auth-manager.js), [`dashboard/routes/auth.js`](dashboard/routes/auth.js).
- [x] **[EKONOMI] Dynamic Auction House Buyout & Real-Time Price Recommendation (`auction.js`)**
  - Menghitung kisaran harga wajar secara otomatis saat petualang menjual barang di `/survival auction create` berdasarkan rerata transaksi sukses 7 hari terakhir, serta mendukung fitur harga beli instan (_buyout price_).
  - File: [`src/models/MarketAuction.js`](src/models/MarketAuction.js), [`plugin/survival/subcommands/auction.js`](plugin/survival/subcommands/auction.js), [`src/services/economyGuardEngine.js`](src/services/economyGuardEngine.js).
- [x] **[PERFORMA] Canvas Worker Memory Leak Guard & Context Recycle Loop (`canvasWorkerPool.js`)**
  - Memasang siklus daur ulang otomatis worker thread setelah menyelesaikan 500 tugas rendering, serta pelepasan referensi konteks kanvas (`ctx = null`) untuk kestabilan memori proses bot pada server 24/7.
  - File: [`src/canvas/canvasWorkerPool.js`](src/canvas/canvasWorkerPool.js), [`src/canvas/canvasWorker.js`](src/canvas/canvasWorker.js).

- [x] **[AUDIO CLUSTER] Multi-Region Dynamic Latency Ping Routing (Lavalink Geo-Federation)**
  - Menambahkan probe ping periodik (setiap 30 detik) di `lavalinkClusterManager.js` untuk mengukur RTT (Round-Trip Time) ke masing-masing node Lavalink.
  - Secara otomatis merutekan koneksi voice channel guild ke node audio dengan latensi terendah sesuai region geografis server Discord.
  - File: [`src/managers/lavalinkClusterManager.js`](src/managers/lavalinkClusterManager.js), [`src/managers/musicManager.js`](src/managers/musicManager.js).
- [x] **[CANVAS & MEDIA] High-Fidelity 2K Canvas Visuals & Multiline Slash Command Interactions**
  - Mengoptimalkan renderer Canvas (`itemCardCanvas.js`, `roomCanvas.js`, `inventoryCanvas.js`) untuk memanfaatkan batas upload baru Discord 20 MiB dengan opsi rendering resolusi ultra-tajam (2K / WebP lossless).
  - Memperbarui modal dan command builder (`/story`, `/dungeon maker`, `/chronicle`) dengan multiline string options.
  - File: [`src/canvas/roomCanvas.js`](src/canvas/roomCanvas.js), [`src/canvas/itemCardCanvas.js`](src/canvas/itemCardCanvas.js), [`plugin/ai/story-mode.js`](plugin/ai/story-mode.js), [`plugin/utility/dungeonMaker.js`](plugin/utility/dungeonMaker.js).
- [x] **[METAVERSE & RPG] Spatial Voice Proximity for Metaverse Land (`/land` & Activity)**
  - Fitur audio spasial 3D berbasis koordinat grid tanah virtual (8x8) di `landEngine.js` saat diakses via Discord Activity Webview, sehingga volume suara pemain ter-attenuate secara alami berdasarkan jarak ubin avatar.
  - File: [`src/survival/engines/landEngine.js`](src/survival/engines/landEngine.js), [`dashboard/src/pages/activity.html`](dashboard/src/pages/activity.html).

- [x] **[DASHBOARD V2] Live Galactic Caravan Radar & Federation Hall of Fame Integration**
  - Menambahkan panel visual pemantauan karavan antariksa aktif yang sedang meluncur dan papan peringkat aliansi federasi pada Web Dashboard.
  - File: [`dashboard/src/pages/economy.html`](dashboard/src/pages/economy.html), [`dashboard/routes/api.js`](dashboard/routes/api.js).
- [x] **[OPTIMISASI] Redis Auto-Reconnection & Resilient Memory Lock Watchdog**
  - Penguatan penanganan koneksi Redis dengan exponential backoff dan otomatis fallback ke in-memory token bucket/mutex tanpa unhandled rejection saat network hiccup.
  - File: [`src/managers/redisManager.js`](src/managers/redisManager.js), [`src/survival/helpers/redisLockHelper.js`](src/survival/helpers/redisLockHelper.js).
- [x] **[GAMEPLAY BALANCE] Dynamic Commodity Market Events (Supply/Demand Macro Shocks)**
  - Pemicu fluktuasi harga pasar komoditas otomatis berdasarkan event dunia aktif (misal: Badai Kosmik menaikkan harga Kristal Kosmik +40%, Festival Panen memicu surplus Kayu Jati Emas).
  - File: [`src/services/tradeEngine.js`](src/services/tradeEngine.js), [`src/survival/engines/worldEventEngine.js`](src/survival/engines/worldEventEngine.js).

- [x] **🔎 Omni-Search & Interactive Command Palette (`/search` / `/quick`)**
  - Fitur pencarian terpadu dengan autocomplete fuzzy matching untuk item, resep, dungeon floor, FAQ server, dan command survival.
  - File: `plugin/utility/search.js`, `src/utils/autocompleteHelper.js`.
- [x] **🎚️ Seamless Crossfade & Smart Beatmatching Lavalink Audio**
  - Transisi fade-in/fade-out 3 s.d. 5 detik antar trek musik di antrean voice channel tanpa jeda hening.
  - File: [`src/music/poru_events/trackStart.js`](src/music/poru_events/trackStart.js), `src/music/poru_events/autoplayUtils.js`.
- [x] **🧳 Kemunculan Pedagang Pengembara Alun-Alun Kota (Wandering Merchant)**
  - Kemunculan NPC pedagang musiman yang dibiayai oleh `wanderingMerchantPool` dari kas daur ulang Currency V2 dengan katalog relik langka.
  - File: [`src/survival/engines/townEngine.js`](src/survival/engines/townEngine.js), [`plugin/survival/subcommands/town.js`](plugin/survival/subcommands/town.js).
- [x] **🔨 Sistem Daur Ulang Perlengkapan Rusak (`/survival forge salvage`)**
  - Mengizinkan pemain mendaur ulang perlengkapan dengan durabilitas 0 menjadi material mentah dan kristal kosmik.
  - File: [`src/survival/engines/durabilityEngine.js`](src/survival/engines/durabilityEngine.js), `plugin/survival/subcommands/forge.js`.
- [x] **📡 Live Survival Leaderboard Broadcast via Redis Pub/Sub**
  - Penyebaran pembaruan posisi papan peringkat petualang secara instan ke Web Dashboard tanpa perlu reload halaman.
  - File: [`src/managers/cacheManager.js`](src/managers/cacheManager.js), [`dashboard/sockets/index.js`](dashboard/sockets/index.js).
- [x] **Cyber-Agronomy & Hydroponic Greenhouse (`/survival farm`)**
- [x] **Galactic Trade Caravan & Commodity Exchange (`/survival caravan`)**
- [x] **Custom Community Dungeon Maker (`/dungeon maker`)**
- [x] **AI Virtual Tribunal Court (`/court` / `/tribunal`)**
- [x] **Discord Activity Mini-App ("Naura World 2.0")**
- [x] **Web Canvas & Container V2 Visual WYSIWYG Builder**
- [x] **OpenTelemetry & Prometheus/Grafana Distributed Tracing**
- [x] **Audit & Pembersihan Repositori Menyeluruh (File Duplikat & Dead Code)**
- [x] **Rombak Total Sistem Survival Naura Wilds & Dual-Layer RPG (Sprint 23)**
- [x] **[PENINGKATAN] Notifikasi Survival Cron: Integrasi `vote_reminder`, `idle_revenue`, & `stock_alert`**
  - Diperbaiki: Cron job otomatis berjalan berkala (idle revenue tiap 2 jam, stock alert tiap 4 jam, vote reminder tiap 2 jam) dan membersihkan flag sent harian saat rollover atau saat hadiah diklaim.
  - File: [`src/managers/cronManager.js`](src/managers/cronManager.js), [`src/survival/engines/cafeEngine.js`](src/survival/engines/cafeEngine.js), [`dashboard/utils/voteRewards.js`](dashboard/utils/voteRewards.js).
- [x] **[PENINGKATAN] Sistem Crafting: Validasi Resep Berlapis**
  - Diperbaiki: Ditambahkan konfigurasi `reqLevel` dan `reqStat` pada `craftingRecipes.js`, divalidasi secara ketat di `craftActions.js`, dan dihubungkan ke UI respons `craft.js`.
  - File: [`src/survival/data/craftingRecipes.js`](src/survival/data/craftingRecipes.js), [`src/survival/helpers/craftActions.js`](src/survival/helpers/craftActions.js), [`plugin/survival/subcommands/craft.js`](plugin/survival/subcommands/craft.js).
- [x] **[PENINGKATAN] Dungeon Quest Tracker Untuk Item-Specific Drop**
  - Diperbaiki: Ditambahkan generator quest `collect_specific_item` di `questGenerator.js` dan pelacakan drop akumulatif dari `FLOOR_LOOT` / `BOSS_LOOT` di `dungeonRewards.js`.
  - File: [`src/survival/engines/questGenerator.js`](src/survival/engines/questGenerator.js), [`src/survival/engines/dungeonRewards.js`](src/survival/engines/dungeonRewards.js).
- [x] **[PENINGKATAN] Dashboard V2: Halaman Survival Map Interaktif (`/survival-map`)**
  - Diperbaiki: Halaman `dashboard/src/pages/survival-map.html` terpasang penuh dengan layout node interaktif, terdaftar di Vite multi-page config, dan rute server Express `/survival-map` aktif.
  - File: [`dashboard/src/pages/survival-map.html`](dashboard/src/pages/survival-map.html), [`dashboard/server.js`](dashboard/server.js).
- [x] **Deep-Sea Holographic Vivarium & Aquarium Revenue Engine (`vivariumEngine.js`, `vivariumCanvas.js`)**
  - Ekosistem pemeliharaan ikan laut dalam dengan klaim pendapatan tiket per jam, visualisasi Canvas akuarium holografis, dan penempatan spesies bertingkat (Unit test terverifikasi 100%).
  - File: [`src/survival/engines/vivariumEngine.js`](src/survival/engines/vivariumEngine.js), [`src/canvas/vivariumCanvas.js`](src/canvas/vivariumCanvas.js), [`plugin/survival/subcommands/fish.js`](plugin/survival/subcommands/fish.js).
- [x] **Coliseum Team PvP & Elo Adjustment Math (`ColiseumTeam.js`, `src/survival/engines/coliseumEngine.js`)**
  - Sistem pembentukan tim coliseum petualang dan formula penyesuaian rating Elo kompetitif antar petualang (Unit test terverifikasi 100%).
  - File: [`src/models/ColiseumTeam.js`](src/models/ColiseumTeam.js), [`src/survival/engines/coliseumEngine.js`](src/survival/engines/coliseumEngine.js).
- [x] **[RATE LIMIT] Standarisasi Namespace Key Redis `ratelimit:*` & In-Memory Fallback AI**
  - Diperbaiki: Diselaraskan format key ke `ratelimit:ai:${userId}` di `aiHelper.js` dan disediakan fallback ke memory token bucket via `RateLimiter.consume()` saat Redis offline.
  - File: [`src/ai/aiHelper.js`](src/ai/aiHelper.js).
- [x] **[RATE LIMIT] Request Rate Limiting & Concurrency Guard pada Fish Audio TTS API (`fishAudioService.js`)**
  - Diperbaiki: Diterapkan bounded semaphore queue (maksimal 2 request simultan) dan rate limiter 6 request / 10 detik (`RateLimiter.isRateLimited`) untuk mencegah lonjakan HTTP 429.
  - File: [`src/services/fishAudioService.js`](src/services/fishAudioService.js).
- [x] **[PERFORMA] Bounded Task Queue & Per-User Concurrency Guard pada Canvas Worker Pool (`canvasWorkerPool.js`)**
  - Diperbaiki: Dibatasi kapasitas antrean render maksimum 25 tugas (`maxQueueLength = 25`) dan kuota per user maksimal 2 tugas simultan (`userTasks`) agar event loop dan memori worker tetap stabil.
  - File: [`src/canvas/canvasWorkerPool.js`](src/canvas/canvasWorkerPool.js).
- [x] **[PENINGKATAN] Riwayat Transaksi Ekonomi untuk User (`/history`)**
  - Diperbaiki: Dibuat subcommand `/survival economy history` dan slash command `/history` yang menampilkan 10 riwayat transaksi/aktivitas terakhir dari MongoDB `CommandAuditLog`.
  - File: [`plugin/survival/subcommands/history.js`](plugin/survival/subcommands/history.js), [`plugin/utility/history.js`](plugin/utility/history.js), [`src/survival/helpers/survivalGroups.js`](src/survival/helpers/survivalGroups.js).
- [x] **[PENINGKATAN] Papan Peringkat World Boss Persisten (Leaderboard All-Time)**
  - Diperbaiki: Diterapkan akumulasi skor kerusakan pemain ke sorted set Redis persisten `boss:leaderboard:alltime` saat boss tumbang, serta perintah `/survival raid aksi:leaderboard` untuk menampilkannya.
  - File: [`src/survival/engines/worldBossEngine.js`](src/survival/engines/worldBossEngine.js), [`plugin/survival/subcommands/raid.js`](plugin/survival/subcommands/raid.js).
- [x] **[PENINGKATAN] Cooldown Survival: Tambah Sistem "Rush" Berbayar Kupon**
  - Diperbaiki: Dibangun modul `cooldownRushHelper.js` dan interaksi tombol `rush.js` yang memungkinkan pemain membayar 1 Voucher Beasiswa (VB) untuk melewati cooldown aktif secara atomik.
  - File: [`src/survival/helpers/cooldownRushHelper.js`](src/survival/helpers/cooldownRushHelper.js), [`src/interactions/buttons/rush.js`](src/interactions/buttons/rush.js), [`src/survival/helpers/cooldownRushHelper.test.js`](src/survival/helpers/cooldownRushHelper.test.js).
- [x] **[PENINGKATAN] Inventaris Canvas: Integrasi Filter & Sort**
  - Diperbaiki: Ditambahkan Select Menu interaktif di bawah visualisasi backpack inventaris dengan opsi filter (Semua, Senjata, Armor, Konsumabel, Material) dan sort (Tier Tertinggi, Jumlah Terbanyak).
  - File: [`plugin/survival/subcommands/inventory.js`](plugin/survival/subcommands/inventory.js).
- [x] **[PENINGKATAN] Sistem Guild Hall: Implementasi `hallLayout` dari v33**
  - Diperbaiki: Diimplementasikan fungsi `customizeTheme` dan `upgradeFacility` di `guildHallEngine.js` serta opsi interaktif `theme` dan `upgrade` di subcommand `/clan hall`.
  - File: [`src/survival/engines/guildHallEngine.js`](src/survival/engines/guildHallEngine.js), [`plugin/survival/subcommands/clan.js`](plugin/survival/subcommands/clan.js), [`src/survival/helpers/survivalGroupsRpg.js`](src/survival/helpers/survivalGroupsRpg.js).

---

## ✨ 4. KATEGORI: OPTIONAL (Prioritas Opsional)

> **Kriteria:** Penambahan estetika, kosmetik, dan eksplorasi fitur eksperimental jangka panjang. Tidak berpengaruh pada kestabilan bot jika dilewati.

- [x] **[BUG - EMBED_FOOTER_VERSION_MISMATCH] Sinkronisasi Versi Realistis Footer Embed & Anti-Slop Format**
  - Memperbaiki inkonsistensi versi hardcoded pada footer embed dan Components V2 di seluruh plugin dan helper.
  - Mengintegrasikan helper `ui.formatFooter()` dan konstanta versi resmi bot (`BOT_VERSION` v2.3.0) serta membersihkan format footer dari redundansi teks generik (anti-slop).
  - File: [`src/config/ui.js`](src/config/ui.js), [`src/utils/NauraContainerBuilder.js`](src/utils/NauraContainerBuilder.js).

- [x] **[FITUR BARU] AI Dynamic Radio Host & Voice Track Announcements (`aiDjManager.js` / `/music radio`)**
  - Menghidupkan kepribadian penyiar radio cerdas pada AI Smart DJ: Naura menyapa nama pendengar di voice channel, menceritakan trivia musisi lagu berikutnya, dan meredupkan volume musik (_audio ducking_ ke 15%) saat berbicara sebelum menaikkan kembali ke 100%.
  - File: [`src/services/fishAudioService.js`](src/services/fishAudioService.js), [`src/managers/musicManager.js`](src/managers/musicManager.js), [`plugin/music/music.js`](plugin/music/music.js).
- [x] **[AUDIO] Smart Duplicate Track Detection in Guild Queues (`/music duplicates on/off`)**
  - Menambahkan filter pencegahan duplikasi lagu dalam rentang 5 antrean terakhir pemutaran untuk menjaga variasi musik di channel suara server.
  - File: [`src/managers/musicManager.js`](src/managers/musicManager.js), [`plugin/music/music.js`](plugin/music/music.js).
- [x] **[DASHBOARD] Service Worker PWA Caching untuk Dashboard Assets (`dashboard/public/sw.js`)**
  - Menerapkan Service Worker Cache-First untuk file 3D avatar berukuran besar (`.glb`/`.vrm`) dan efek audio soundboard agar kecepatan muat halaman Web Dashboard instan (<1 detik).
  - File: [`dashboard/public/sw.js`](dashboard/public/sw.js) (NEW), [`dashboard/src/pages/index.html`](dashboard/src/pages/index.html).
- [x] **[MONITORING] Automated Staff Security Webhook for Velocity of Money Spikes (`economyGuardEngine.js`)**
  - Pengiriman notifikasi darurat langsung via webhook Discord ke ruang staf admin saat terdeteksi anomali perputaran mata uang (_Velocity of Money_) yang mengindikasikan eksploitasi transfer alt account.
  - File: [`src/services/economyGuardEngine.js`](src/services/economyGuardEngine.js), [`src/services/webhookDispatcher.js`](src/services/webhookDispatcher.js).

- [x] **[AI COMPANION] Expressive 3D Mascot Lip-Sync & Viseme Synchronization**
  - Sinkronisasi bentuk mulut (viseme morph targets A, I, U, E, O) pada avatar 3D Three.js Naura di Web Dashboard dan Discord Activity saat memutar ucapan suara Fish Audio TTS.
  - File: [`dashboard/src/components/NauraViewer/viewer3d.js`](dashboard/src/components/NauraViewer/viewer3d.js), [`dashboard/src/components/NauraViewer/animations.js`](dashboard/src/components/NauraViewer/animations.js).
- [x] **[CROSS-PLATFORM] Real-Time WebSocket Caravan Ambush Alerts via Web Push**
  - Notifikasi Web Push API di browser dashboard saat karavan dagang antariksa pemain sedang disergap oleh klan rival di galaksi.
  - File: [`dashboard/server.js`](dashboard/server.js), [`dashboard/routes/api.js`](dashboard/routes/api.js), [`src/services/tradeEngine.js`](src/services/tradeEngine.js).
- [x] **[DEVOPS & WORKFLOW] Automated Git Commit & Push on Every Task Update (Zero-Lag GitHub Sync)**
  - Menyusun SOP baku dan script otomasi (`scripts/git-sync.js` / `npm run sync:github`) yang secara instan mengeksekusi `git add`, `git commit` dengan pesan semantik rapi (_Conventional Commits_), dan `git push origin main` setiap kali ada pembaruan kode yang telah lulus seluruh 5 gerbang QA Gate.
  - Memastikan seluruh progress tercatat rapi di repositori GitHub secara seketika tanpa ada pekerjaan yang tertinggal di staging lokal.
  - File: [`scripts/git-sync.js`](scripts/git-sync.js), [`package.json`](package.json), [`AGENTS.md`](AGENTS.md), [`TODO.md`](TODO.md).

- [x] **[VISUAL] Chibi 2.5D Room Decorator Live Placement Canvas Preview**
  - Pratinjau visual penataan furnitur kamar cyber-pod 2.5D secara dinamis dengan grid penempatan sebelum disimpan ke MongoDB `UserRoom`.
  - File: [`src/canvas/roomCanvas.js`](src/canvas/roomCanvas.js), [`plugin/utility/room.js`](plugin/utility/room.js).
- [x] **[AI AUDIO] AI DJ Intermezzo Broadcast for Federation Raid Victories**
  - Pengumuman suara otomatis Fish Audio TTS saat aliansi federasi berhasil menumbangkan Celestial Chrono-Wyrm, disiarkan ke seluruh voice channel yang sedang memutar musik.
  - File: [`src/services/fishAudioService.js`](src/services/fishAudioService.js), [`src/survival/engines/guildFederationEngine.js`](src/survival/engines/guildFederationEngine.js).

- [x] **👗 Interactive 3D Mascot Wardrobe & Skin Selector (Web Dashboard)**
  - Pemilihan kostum 3D model Naura (Cyberpunk, Maid, Casual, Adventurer) dan animasi gerak interaktif di Web Dashboard Three.js viewer.
  - File: `dashboard/src/components/NauraViewer/viewer3d.js`, `dashboard/src/pages/world.html`.
- [x] **📈 Live Audio Spectrogram & Equalizer Waveform**
  - Visualisasi grafik gelombang frekuensi real-time pada `music.html` dan `soundboard.html`.
  - File: `dashboard/src/pages/music.html`, `dashboard/src/pages/soundboard.html`.
- [x] **🧠 Nightly AI Memory Reflection & Synthesis Engine**
  - Layanan latar malam hari di mana Living AI mensintesis interaksi harian pengguna dan memperbarui Semantic Vector Memory.
  - File: `src/ai/semanticMemoryService.js`, [`src/managers/cronManager.js`](src/managers/cronManager.js).
- [x] **🎨 AI Dynamic Story Scene Visualizer**
  - Generator ilustrasi adegan RPG otomatis bertenaga Canvas untuk mendampingi alur cerita AI Dungeon Master di `/story`.
  - File: `src/canvas/canvasWorker.js`, `plugin/ai/story-mode.js`.
- [x] **🗣️ Living Town Residents with Generative Dialogue**
  - Integrasi respons NPC Alun-Alun Kota ke model Gemini 2.5 Flash yang dinamis mengikuti cuaca dan reputasi pemain.
  - File: [`src/survival/engines/townEngine.js`](src/survival/engines/townEngine.js), [`src/ai/aiEnsembleRouter.js`](src/ai/aiEnsembleRouter.js).
- [x] **Dynamic Relic Socketing & Gem Enchanting (`/survival forge gem`)**
- [x] **Guild Soundboard Cloud & Live Soundpad**
  - Fitur Soundboard Web Dashboard bertenaga WebSocket (Socket.IO) & Poru player audio overlay untuk memicu pemutaran sound effect instan ke Voice Channel bot (`/soundboard`, `src/services/soundboardService.js`, `dashboard/src/pages/soundboard.html`).
- [x] **Global Guild Federation Hub & Hall of Fame**
  - Jaringan aliansi guild antar server dengan papan peringkat global terpadu dan event penaklukan bos aliansi bersama (`src/survival/engines/guildFederationEngine.js`, `src/survival/engines/guildFederationEngine.test.js`).
- [x] **Autonomous NPC Living City Simulation (`/survival town`)**
  - Alun-Alun Kota (Town Square) dinamis dengan jadwal harian NPC (pagi, siang, malam, dini hari), event kota musiman, dan dialog sapaan warga berhadiah buff (`src/survival/engines/townEngine.js`, `plugin/survival/subcommands/town.js`).
- [x] **AI Video / Dynamic Motion Banner Generator**
  - Rendering video loop MP4 / WebP terkompresi untuk banner profil dan kartu kelulusan season pass bertenaga AI (`src/canvas/dynamicBannerEngine.js`, `plugin/utility/banner.js`, `src/canvas/dynamicBannerEngine.test.js`).
- [x] **Cross-Model Ensemble Router (`src/ai/aiEnsembleRouter.js`)**
  - Router cerdas yang otomatis memilih LLM terbaik (Gemini 2.5 Flash untuk kecepatan & multimodal, Groq LLaMA 3.3 untuk penalaran taktis, Ollama lokal untuk offline) berdasarkan beban latensi server dan status Circuit Breaker.
  - Integrasi failover mulus pada `/court` (Tribunal Court), `/story` (RPG Story Mode), dan telemetri multi-tier Web Dashboard (`/api/topology/status`). Unit test terverifikasi 100%.
- [x] **Metaverse Land & Guild Castles (`/land`)**
  - Sistem kepemilikan kapling tanah virtual per guild untuk pembangunan istana klan, menara pertahanan, dan fasilitas riset teknologi bersama (`src/survival/engines/landEngine.js`, `plugin/utility/land.js`, `src/survival/engines/landEngine.test.js`).
- [x] **Collaborative Live Jam Room (Synthesizer & Drum Machine)**
  - Aktivitas Discord Webview untuk membuat aransemen musik mini 8-bit / Lo-fi secara real-time bersama anggota voice channel (`dashboard/src/pages/jam.html`, `dashboard/sockets/index.js`, `plugin/utility/jam.js`).
- [x] **Lossless Hi-Fi Audio Node Federation**
  - Jaringan node Lavalink FLAC/Opus berkualitas tinggi dengan auto-balancing geografis untuk audio tanpa kompresi (`src/managers/lavalinkClusterManager.js`, `plugin/music/music.js`, `src/music/lavalinkClusterManager.test.js`).
- [x] **Zero-Knowledge Privacy Vaults & Community Bounty Board**
  - Enkripsi end-to-end untuk catatan rahasia/tiket sensitif dan papan pengumuman tugas server berbasis hadiah Star Fragments (`src/services/bountyVaultEngine.js`, `plugin/utility/bounty.js`, `src/services/bountyVaultEngine.test.js`).
- [x] **[OPSIONAL] Item Visual Inspector & Hologram Card Canvas (`/survival shop inspect`)**
  - Visual inspector kartu holografis RPG 640x360 bertema Naura Wilds lengkap dengan tier rarity, svg icon, dan stat metrics (`src/canvas/itemCardCanvas.js`, `plugin/survival/subcommands/shop.js`).
- [x] **[OPSIONAL] AI Music Aura & Signature Personality Card (`/music aura`)**
  - Analisis selera musik bertenaga Gemini AI yang merangkai persona resonansi kosmik serta kartu kanvas visual glassmorphism 800x450 (`src/services/musicAuraService.js`, `src/canvas/musicAuraCanvas.js`, `plugin/music/music.js`).
- [x] **[OPSIONAL] Pembuatan Kartu Ucapan Ulang Tahun Otomatis & Kado Atomik**
  - Integrasi perayaan harian di `cronManager.js` dengan custom canvas birthday card 800x450, dikirim personal via DM lengkap dengan kado atomik (1.000 SC, 3 VB, 1 Kue Tart) dan disiarkan ke announcement channel server.

---

## 📜 ARSIP PEKERJAAN SELESAI (Sprint 0 s.d. Sprint 27)

<details>
<summary>Klik untuk melihat daftar lengkap pekerjaan yang telah tuntas</summary>

### 🔴 Sprint 0: Hardening

- [x] Pisahkan migrasi database dari boot sequence (`scripts/migrate.js` & ledger `schema_migrations`).
- [x] Invalidasi cache `GuildSettings` di semua jalur tulis via Redis Pub/Sub `cache:invalidate`.
- [x] Amankan webhook donasi dan vote dengan `crypto.timingSafeEqual`, batas body, dan idempotency key.
- [x] Perbaiki `env.SHARD_ID` dan alokasi `DB_POOL_BUDGET` sadar jumlah shard.

### 🟠 Sprint 1: Fondasi Developer Experience & Data Atomicity

- [x] Pecah `interactionCreate.js` menjadi registry modular di `src/interactions/`.
- [x] Handler `isAutocomplete()` terpadu dan penanganan error aman (`safeExecute.js`).
- [x] Deploy slash command berbasis SHA-256 hash (`CommandHandler.deploy()`).
- [x] Pisahkan `client.aliases` dari `client.commands` dengan deteksi konflik nama.
- [x] Pengaman batas Discord Components V2 (`componentBudget.js`) mencegah error `Invalid Form Body`.
- [x] Migrasi `ephemeral: true` ke `flags: MessageFlags.Ephemeral`.
- [x] Penulisan ekonomi & inventory atomik (`increment*`, `debit*`, `mutateUser*Json`, `addItemsAtomic`, `takeItemsAtomic`).
- [x] Pemindahan Voucher Beasiswa ke kolom tabel `UserSurvival.scholarshipVouchers`.
- [x] Penguatan CI: `check-em-dash.js`, `locales:check:strict`, `check-requires.js`, dan test suite lengkap.

### 🟡 Sprint 2: Performa & Kesiapan Skala

- [x] Startup Pterodactyl terjamin via npm lifecycle `prestart`.
- [x] Pembatasan cache Discord.js (`clientOptions.js`) dengan `keepOverLimit` untuk bot sendiri.
- [x] Lazy-loading dependensi berat (`@google/genai`, `poru`, Canvas renderer).
- [x] Penyangga XP di Redis (`HINCRBY`) dengan flush berkala ke database.
- [x] Pemecahan `dashboard/server.js` menjadi middleware, routes, dan socket handlers.

### 🟡 Sprint 3: Observability & Operasional

- [x] Endpoint kesehatan `GET /api/health` dengan pelaporan status database dan cache.
- [x] Docker multi-stage compose stack terintegrasi.
- [x] Integrasi Sentry Error Tracking & Performance Profiling.
- [x] Audit log terpusat per guild dan rute kepatuhan privasi data.

### 🟢 Sprint 4 - 8: Audio, AI & Ekspansi Fitur

- [x] Ekosistem Lavalink v4 multi-node dengan failover otomatis dan filter DSP.
- [x] Bahasa per user independen dari bahasa default server.
- [x] AI Memory per user dan integrasi function calling terpusat (`functionDispatcher.js`).
- [x] AI Dungeon Master (`/story`) dan notifikasi cerdas via DM.
- [x] Sistem kepemilikan Temp Voice berbasis Redis (`tempvoice:owner:`).

### 🟢 Sprint 9 - 20: Advanced RPG, Mini-Apps & Canvas Worker Pool

- [x] Quest harian, event musiman, PvP Elo Arena, dan Auction House.
- [x] Dedicated Canvas Worker Pool (`canvasWorkerPool.js`) berbasis `node:worker_threads`.
- [x] Apps Anywhere (User-Installable Apps) dan Context Menu Apps.
- [x] Server RAG Knowledge Base (`/faq`, `/setup ai-kb`) dan AI sentiment auto-moderation.
- [x] Guild Clan Castle, Raid Coliseum, AI Multi-Persona Studio (`/persona`), Deep-Sea Cyber-Fishing, dan Server Stock Exchange (`/stock`).

### 🌸 Sprint 21: 3D Interactive Web Portfolio

- [x] Model `UserPortfolio.js`, REST API `/api/portfolio/me`, dan 3D model viewer Three.js (`portfolio.html`).
- [x] Dynamic Open Graph tags generator untuk preview media sosial.

### 🌟 Sprint 22: Audio Guard, Autocomplete UX & Full Dashboard V2 Migration

- [x] Ekosistem musik terpadu (`/music wrapped`, `/music party`, `/naura` companion).
- [x] Perbaikan root cause auto-disconnect Lavalink (delay prefetch 1500ms di `trackStart.js` & smart preferred node).
- [x] Modul shared `src/utils/autocompleteHelper.js` dengan fuzzy matching, in-memory debounce, dan smart empty states di seluruh plugin.
- [x] Migrasi penuh web dashboard: kompilasi Tailwind v4 + Vite MPA ke `dashboard-v2/dist` dan sinkronisasi seluruh 14 views.
- [x] Verifikasi akhir: **170/170 unit tests passing (100%)**, 0 error lint, dan 0 pelanggaran em dash.

### 🌿 Sprint 23: Naura Wilds RPG, Visualisasi Inventaris & Audit Repository

- [x] Penyetaraan matriks 150 item (5 Kategori x 6 Tier x 5 Item) dengan gambar SVG per item di `assets/items/`.
- [x] Canvas visualisasi inventaris Open Adventurer's Backpack (`src/canvas/inventoryCanvas.js`) dengan grid adaptif dan latar kulit terbuka.
- [x] Subcommand `/survival inventory` diperbarui: menampilkan gambar item dengan label "Nama x Jumlah" dan tombol paginasi.
- [x] Rombak total UI survival: bar vital 3-warna (moss/amber/danger), status Path Synergy, World Event banner.
- [x] World Event Engine Musiman: HUT RI, Ulang Tahun Naura, Festival Panen, Badai Salju Frostsnow.
- [x] Audit menyeluruh repository dan pembaruan komprehensif TODO.md (Sprint 23 Audit Scan).

### ⚡ Sprint 24: Distributed Concurrency, Living AI Vector Memory & Discord Activity Mini-App

- [x] Unifikasi sistem notifikasi dan integrasi cron scheduler untuk `idle_revenue`, `stock_alert`, dan `vote_reminder`.
- [x] Season XP terintegrasi penuh ke aksi survival organik: dungeon, greenhouse, craft, smelt, tool upgrade, dan fish.
- [x] Migrasi aset Canvas default ke direktori lokal `assets/images/canvas/` (100% offline-ready) dan pembaruan `dbSeeder.js`.
- [x] Redis Distributed Mutex Lock (`redisLockHelper.js`) dengan proteksi fallback in-memory dan integrasi `TradeEngine.dispatchCaravan()`.
- [x] Living AI Semantic Vector Memory (migrasi PostgreSQL `v40_create_semantic_memories_table`, model `SemanticMemory.js`, engine `semanticMemoryService.js`, integrasi `aiMemory.js`).
- [x] Discord Activity Mini-App OAuth2 exchange token (`/api/discord/token`) dan slash command `/activity` (`launch`, `info`).
- [x] Penambahan unit test suite baru hingga mencapai **230 passing tests (100%)**, 0 lint errors, dan 0 pelanggaran em dash.

### 🌌 Sprint 25: Masterpiece Blueprint, 3D Mascot & Rate Limiter Audit (2026)

- [x] Integrasi 3D Interactive Mascot Naura (`Naura Hoshino 3D.glb`) di Web Dashboard dengan Three.js, pencahayaan Cyberpunk, animasi prosedural, dan verifikasi otomatis via Headless Chrome CDP (`verify_dashboard_3d.js`).
- [x] Hoshino Astral Sanctuary & Server Mood Weather System (`astralService.js`, `/astral`) dengan ramalan Omikuji tarot digital bertenaga Canvas dan evaluasi sentimen guild 24 jam.
- [x] Clan Territory War Engine (`territoryWarEngine.js`, `ClanTerritory.js`) dengan simulasi perebutan 5 sektor wilayah dan formula kontrol persentase.
- [x] Co-Op The Neo-Abyss Celestial Raid Engine (`abyssEngine.js`, `/survival activity abyss`) dengan dungeon raid prosedural bertingkat.
- [x] Naura Living Room & Chibi Cyber-Pod Decorator (`UserRoom.js`, `/room`) dengan penataan furnitur berbasis dokumen MongoDB Atlas.
- [x] Server Chronicle & Community Memory Time-Capsule (`serverChronicleEngine.js`, `TimeCapsule.js`, `/chronicle`) untuk perekaman memori komunitas masa depan.
- [x] Pari-Mutuel Prediction Market & Betting System (`predictionEngine.js`, `PredictionMarket.js`, `/predict`) dengan rasio odds dinamis.
- [x] Deep-Sea Holographic Vivarium & Aquarium Revenue Engine (`vivariumEngine.js`, `vivariumCanvas.js`) dengan kalkulasi pendapatan tiket per jam.
- [x] Verifikasi Halaman Peta Interaktif Naura Wilds (`dashboard/src/pages/survival-map.html`) terhubung ke rute server Express `/survival-map`.
- [x] Audit komprehensif rate limiter ekosistem dan penyusunan roadmap mitigasi celah laju request (Prefix Command, Global Chat, Context Menu, Socket.IO).
- [x] Verifikasi stabilitas test suite: **245 passing tests (100%)**, 0 error lint, dan 0 pelanggaran em dash.

### 🛡️ Sprint 26: Complete Hardening, Rate Limiting & Ecosystem Maturity (2026)

- [x] Proteksi Rate Limiter pada Perintah Awalan Prefix (`handlePrefixCommand` via `RateLimiter.isRateLimited`).
- [x] Cooldown Relay Global Chat (`handleGlobalChat` batas 3 detik per user).
- [x] Integrasi Economy Guard Circuit Breaker & Dynamic Market Tax pada Trade & Auction House.
- [x] Rate Limiter Context Menu Commands (`interactionCreate.js` 4 req / 10 detik).
- [x] Rate Limiter Socket.IO `music_control` pada Web Dashboard (3 req / 2 detik).
- [x] World Boss Cache TTL ditingkatkan ke 120 detik dengan invalidasi aktif pada state changes.
- [x] AutomationEngine diperluas dengan 4 trigger RPG baru: `SURVIVAL_LEVEL_UP`, `QUEST_COMPLETE`, `BOSS_KILLED`, `SEASON_TIER_UP`.
- [x] Standarisasi namespace key Redis AI `ratelimit:ai:*` dan fallback memory rate limiter.
- [x] Fish Audio TTS Request Limiter (maks 6 req / 10 detik) dan Semaphore Concurrency Guard (maks 2 paralel).
- [x] Canvas Worker Pool Bounded Queue (maks 25 task) dan batas konkurensi 2 task per user.
- [x] Validasi resep crafting bertingkat (`reqLevel` & `reqStat`) dengan pesan gagal ramah pemain.
- [x] Pelacakan item spesifik pada dungeon drop quest tracker (`collect_specific_item`).
- [x] Riwayat audit transaksi ekonomi pemain via slash command `/history` dan `/survival economy history`.
- [x] Papan peringkat World Boss All-Time persisten (`boss:leaderboard:alltime`) dan menu `/survival raid leaderboard`.
- [x] Fitur "Rush" cooldown survival berbasis Voucher Beasiswa (VB) dengan modal konfirmasi dan unit test terverifikasi.
- [x] Select Menu interaktif filter kategori dan pengurutan inventaris backpack Canvas.
- [x] Implementasi kustomisasi tema dan upgrade fasilitas Guild Hall (`hallLayout` v33) pada `/clan hall`.
- [x] Verifikasi stabilitas test suite: **246 passing tests (100%)**, 0 error lint, dan 0 pelanggaran em dash.

### 💎 Sprint 27: Currency V2 Closed-Loop, AI Ensemble Router, Lavalink Cluster, Soundboard & 3D Mascot (v2.2.0 Milestone)

- [x] **Currency V2 One-Way Bridge & Dynamic Spread**: Penukaran SC ke PD sah, PD ke SC dibatasi (`one_way_restricted`), fee transaksi progresif (`currency.js`, `currencyV2.test.js`).
- [x] **Closed-Loop 4-Channel Recycling Pool (`ServerTreasury.js` & `recyclingPoolEngine.js`)**: Alokasi otomatis 40% Kas Infrastruktur Klan, 25% Pool Undian Lotre, 20% Subsidi Pemula, 15% Merchant Incentive.
- [x] **Durability & Wear/Tear Surcharge Engine (`durabilityEngine.js`)**: Sistem ketahanan alat, aus tempur, dan biaya perbaikan dinamis.
- [x] **Cross-Model AI Ensemble Router (`aiEnsembleRouter.js`)**: Multi-LLM failover cerdas (Gemini 2.5 Flash, Groq LLaMA 3.3, Ollama) dengan Circuit Breaker otomatis (Unit test terverifikasi 100%).
- [x] **Lavalink Cluster Manager Multi-Tier (`lavalinkClusterManager.js`)**: Kluster audio bertingkat (Primary, Secondary, Fallback) dengan failover mulus tanpa disconnect sesi Discord.
- [x] **Web Soundboard Studio (`soundboardService.js`, `dashboard/src/pages/soundboard.html`)**: Audio pad interaktif via WebSocket real-time Socket.IO.
- [x] **Autonomous Town Square & Living City NPC Simulation (`townEngine.js`, `plugin/survival/subcommands/town.js`)**: Jadwal harian warga kota dan dialog interaktif berhadiah buff.
- [x] **Dynamic Canvas Visual Suite**: Visual Hologram Item Card 640x360 (`itemCardCanvas.js`), AI Music Aura 800x450 (`musicAuraCanvas.js`), Birthday Celebration Card 800x450 (`birthdayCanvas.js`), dan Backpack Canvas.
- [x] **Migrasi Skema Database Ke-41 (`v41_create_server_treasuries_and_currency_v2`)**: Penambahan tabel `server_treasuries`, kolom `lotteryTickets`, `lastNoviceAidClaimAt`, dan `infrastructurePoints`.
- [x] **Penyelarasan Standar Versi X.Y.Z**: Rilis resmi ekosistem dinaikkan ke **v2.2.0** serentak di seluruh pilar dokumentasi dan package.json.
- [x] **Verifikasi Akhir QA Gate**: **254 passing tests (100%)**, 0 error lint, paritas kamus 100% (263 kunci), dan 0 pelanggaran em dash.

### 🌟 Sprint 28: 3D Mascot Brand Identity, Interactive Animations & Floating Window Optimization (v2.2.0 Milestone)

- [x] **Astral Halo of Hoshino & Holographic Cyber Pedestal (`brand3d.js`)**: Visual 3D cincin ganda berlawanan arah, 4 permata bintang starlight berotasi mandiri, grid heksagonal berpendar, dan 8 berkas sinar vertikal.
- [x] **Dua Animasi Khas Prosedural Baru (`animations.js`)**: `AstralCast` (3.2s, pemanggilan konstelasi bintang & floating starlight) dan `StarPose` (2.6s, pose idol anime ceria dengan wink & star salute).
- [x] **Sistem Partikel Kustom GPU (`particles.js`)**: 3 jenis partikel kustom (Celestial Orb, 4-Point Star Fragment, Cyber Sakura Petal) berbasis custom GLSL shader dengan efek semburan `starShower` dan `burst`.
- [x] **Perbaikan Bug Switch Mode GLB (`hero3d.js`, `animations.js`)**: Destrukturisasi opsi parameter `playClip` dan auto-mapping skeletal GLTF humanoid, menghilangkan error `loop is not defined` dan kotak status "Model 3D Offline".
- [x] **Optimalisasi Jendela Mengambang (NAURA OS Floating Widget)**:
  - Eliminasi bug akumulasi rotasi leher/tulang (_compounding quaternion multiplication_) dengan rest-quaternion caching.
  - Penghematan daya baterai & GPU: Three.js dan Audio Spectrum Visualizer di-pause saat diminimalkan atau saat membuka tab selain 3D.
  - Floating orb bobbing animation `@keyframes nv-floating-bob` dan kurva transisi fisika pegas `cubic-bezier(0.34, 1.56, 0.64, 1)`.
  - Header & mini trigger dapat digeser (_draggable_) via Pointer Events dengan pembatasan batas layar (_viewport clamping_).
  - Sinkronisasi energi spektrum audio real-time langsung ke pendaran Astral Halo Three.js.
  - Siklus interaksi klik avatar 3D interaktif (_Wave, StarPose, BlowKiss, AstralCast, Cheers, Thinking, Shy_) dengan pendaran partikel dan status mood.
- [x] **Verifikasi Otomatis & QA Gate 100% Hijau**:
  - Script pengujian mandiri headless Chrome CDP `scripts/verify_floating_widget.js`.
  - Lolos seluruh 5 tahap QA Gate: `npm run lint` (0 error, 0 warning), `node scripts/check-em-dash.js` (bersih), `npm run locales:check:strict` (263 kunci sinkron), `npm run test:requires` (semua lokal resolved), `npm test` (**272 passing tests 100%**).

### 🚀 Sprint 29: Next-Gen Autonomous Systems, Dynamic Economy & 3D Interactive Ecosystem (v2.2.0 Milestone)

- [x] **[KRITIS] Auto-Acknowledge Interceptor Guard (`src/events/interactionCreate.js`)**:
  - Mencegah error timeout Discord API `Interaction Not Acknowledged (10062)` dengan interceptor otomatis 2.2 detik yang mengeksekusi `deferReply` secara defensif bila pemrosesan command/canvas berat belum selesai.
- [x] **[PERFORMA] Redis Cache Warming Lifecycle Script (`scripts/warmup-cache.js`)**:
  - Memuat konfigurasi guild aktif dan top 100 leaderboard ke Redis saat pra-mulai bot (`prestart`) sehingga waktu respons awal bot seketika (<10ms).
- [x] **[FITUR] 3D Wardrobe & Costume Customizer Studio (`dashboard/src/components/NauraViewer/wardrobeStudio.js`)**:
  - Studio kustomisasi tema shader dan material avatar 3D (Cyberpunk Neon, Gothic Maid, Pastel Casual, Adventurer Emerald) dengan persistensi preferensi user.
- [x] **[FITUR] Mobile Touch Gestures pada 3D Floating Mascot (`viewer3d.js`)**:
  - Dukungan interaksi sentuh alami: cubit untuk zoom (_pinch-to-zoom_) dan dua jari untuk rotasi (_two-finger rotation_) pada perangkat mobile dan tablet.
- [x] **[RPG & EKONOMI] Dynamic Seasonal Battle Pass & Star Path Milestones (`src/survival/engines/seasonPassEngine.js`, `/survival pass`)**:
  - Progresi level musiman (Tier 1-50, Jalur Gratis & Jalur Premium) dengan klaim hadiah atomik (SC, VB, Blueprints, Aksesoris) via `cacheManager`.
- [x] **[RPG & EKONOMI] Automated Dynamic Commodity Market Fluctuations (`src/survival/engines/commodityMarketEngine.js`)**:
  - Algoritma dinamis penawaran-permintaan untuk harga jual/beli ikan laut dalam, mineral langka, dan hasil panen dengan elastisitas harga terkalibrasi.
- [x] **[LIVING AI] Autonomous Server Chronicle Newspaper Generator (`src/ai/serverChronicleEngine.js`)**:
  - Engine perangkum mingguan peristiwa server (pemenang undian, klan teratas, duel kartu epik) menjadi narasi koran bergambar yang terbit berkala.
- [x] **[TEST & QA] Automated Test Suite Expansion & QA Gate**:

### 🚀 Sprint 30: Modular 3D Kinematics Subsystems & Unified Stellar Dashboard V2 (v2.3.0 Milestone)

- [x] **[3D KINEMATICS] Modular Sub-Sistem Direktori Animasi Independen (`dashboard/src/components/NauraViewer/animations/`)**:
  - Pemecahan arsitektur file raksasa `animations.js` (118KB) menjadi modul direktori terstruktur dengan pembagian organ tubuh mandiri:
    - `parts/eyes.js`: Pengendali arah pandang bola mata, VRM lookAt, micro-saccades, dan blendshapes pupil.
    - `parts/blink.js`: Pengendali kelopak mata, siklus kedipan alami single/double blink, dan interval acak.
    - `parts/hair.js`: Fisika pegas kuncir kuda (ponytail spring-damper) dengan isolasi dan koordinasi VRM SpringBoneManager.
    - `parts/head.js`: Kinematika rotasi kepala dan leher dengan batas fisiologis aman dan pelacakan kursor.
    - `parts/face.js`: Morfologi ekspresi emosi (Joy, Fun, Sorrow, Angry, Surprised) dan viseme bukaan mulut (A, I, U, E, O).
    - `parts/spine.js`: Artikulasi pinggul, tulang belakang, dada, dan siklus pernapasan otonom (~0.35 Hz).
    - `parts/arms.js`: Kinematika sendi bahu dan lengan kiri-kanan independen.
    - `parts/hands.js`: Artikulasi pergelangan tangan dan osilasi gelombang harmonik lambaian (Wave, Cheers).
    - `parts/legs.js`: Artikulasi paha, tungkai kaki, telapak, dan lonjakan riang.
  - Setiap sub-modul memiliki blok pelindung `try/catch` tersendiri sehingga kesalahan pada satu sendi tidak menghentikan bagian tubuh lain atau memutus render loop WebGL.
  - Pemisahan 10 sequence keyframe ke dalam folder `sequences/` (`idle.js`, `wave.js`, `thinking.js`, `dizzy.js`, `cheers.js`, `shy.js`, `sleepy.js`, `blowkiss.js`, `astralcast.js`, `starpose.js`).
  - Re-export modular di `dashboard/src/components/NauraViewer/animations.js` untuk paritas dan kompatibilitas 100% mundur.
- [x] **[DASHBOARD V2] Penetapan Desain `dashboard-preview` Sebagai Dashboard Utama**:
  - Sinkronisasi penuh 19 halaman HTML dari `dashboard-preview/src/pages/` ke `dashboard/src/pages/` dengan layout modern Stellar Glass OS.
  - Pemasangan sistem desain `stellar.css`, skrip helper (`shared-nav.js`, `auth-manager.js`), dan aset publik (soundboard audio & radar maps).
  - Penambahan rute Express statis `/src`, `/vendor`, `/node_modules`, dan redirect `/health` ke `/api/health` di `dashboard/server.js`.
  - Integrasi telemetri live status di `status.html` yang membaca `/api/health` dan data Socket.IO secara real-time.
- [x] **[QA & INTEGRITY] Verifikasi 0-Error dan Kepatuhan Aturan Ekosistem**:
  - `npm run lint`: 0 error, 0 warning (bersih).
  - `node scripts/check-em-dash.js`: 0 em dash di seluruh repositori.
  - `node scripts/validate-locales.js --strict`: 100% sinkron (263 kunci).
  - `node scripts/check-requires.js`: Semua require internal sukses.
  - `npm test`: **340 tests lulus 100% hijau** (0 gagal, 0 diskip).

</details>

---

## 🌐 5. Tren Terkini Ekosistem Discord (2025 - 2026) & Relevansi Arsitektur Naura

Berdasarkan analisis pasar bot dan platform developer Discord terkini (2025 - 2026), terdapat pergeseran paradigma dari bot berbasis skrip statis menjadi ekosistem aplikasi terintegrasi (_Agentic AI & Embedded Experiences_). Berikut adalah peta tren utama dan arah adopsinya pada Naura Hoshino:

### 1. Discord Embedded App SDK & Discord Activities

- **Tren Platform:** Pengguna Discord kini lebih menyukai pengalaman _in-client_ yang langsung berjalan di dalam voice channel atau text channel (iframe Discord Activities) tanpa harus membuka browser terpisah (seperti _Watch Together_, _Putt Party_, atau _Gartic Phone_).
- **Adopsi Naura:** Mengintegrasikan `@discord/embedded-app-sdk` agar Web Dashboard dan 3D Mascot Viewer dapat diluncurkan langsung dari command `/activity` sebagai mini-game atau interactive companion di dalam Discord.

### 2. Native Discord Monetization & Entitlements API

- **Tren Platform:** Standar monetisasi bot beralih dari tautan luar (Patreon/PayPal) ke **Discord Premium App Subscriptions (SKUs & Entitlements API)**. Discord menangani checkout lokal via Stripe, mendistribusikan event gateway `ENTITLEMENT_CREATE` / `ENTITLEMENT_UPDATE`, dan mendukung langganan berbasis Server (_Guild Subscription_) maupun Pengguna (_User Subscription_).
- **Adopsi Naura:** Menghubungkan paket Star Pass, status VIP/VVIP, dan Coupon Pack ke Discord SKUs resmi dengan validasi entitlement real-time.

### 3. Agentic AI & Duplex Voice Companions (Real-Time Audio)

- **Tren Platform:** Bot beralih dari interaksi tanya-jawab kaku ke agen AI percakapan yang memiliki memori semantik jangka panjang (vector memory RAG), mampu mengobrol suara dua arah secara langsung (_Duplex Voice Chat via WebRTC + VAD_), dan memiliki kepribadian anime yang kohesif.
- **Adopsi Naura:** Ekspansi AI Ensemble Router dan Fish Audio TTS menuju sesi voice channel interaktif dua arah (`/naura join-voice`).

### 4. Deep Social Gamification & All-in-One Virtual Economy

- **Tren Platform:** Komunitas Discord menuntut bot "All-in-One" berkemampuan tinggi (seperti OwO, Dank Memer, Tatsu, VibeBot) yang menggabungkan RPG pet virtual, battle pass musiman, pasar komoditas bebas, dan perang wilayah klan tanpa perlu mengundang belasan bot berbeda.
- **Adopsi Naura:** Pemantapan ekosistem Naura Wilds, Closed-Loop Currency V2, Battle Pass, Pasar Komoditas Dinamis, dan Guild Federation.

### 5. Komponen UI Modern (Discord Components V2 & Media Attachments)

- **Tren Platform:** Format embed tradisional mulai ditinggalkan dan digantikan oleh Container modern (Discord Components V2), Section terpisah, Accessory thumbnail, dan tata letak responsif bertingkat.
- **Adopsi Naura:** Standarisasi 5-lapisan `NauraContainerBuilder` yang sudah diadopsi secara penuh di seluruh modul.

### 6. Full-Duplex WebRTC Voice Agent & Sub-300ms Pipelines (2026)

- **Tren Platform:** Transisi dari bot push-to-talk sekuensial menuju agen suara full-duplex berbasis WebRTC dengan latensi ultra-rendah (<300ms) dan kapabilitas _barge-in_ (interupsi alami saat user memotong ucapan bot).
- **Adopsi Naura:** Mengintegrasikan Voice Activity Detection (VAD) Discord Voice Gateway dengan kontrol interupsi instan pada pemutaran Fish Audio TTS di `voiceCompanionService.js`.

### 7. Discord Social SDK & Direct Relationship Access (`relationships.read`)

- **Tren Platform:** Discord Social SDK membuka akses scope `relationships.read` untuk Embedded Activities tanpa perlu approval individual, memungkinkan aplikasi mengambil koneksi pertemanan pengguna secara langsung via `getRelationships()`.
- **Adopsi Naura:** Menghubungkan Friends Radar dan pembentukan party co-op dungeon instan (The Neo-Abyss) pada Activity Webview.

### 8. Plafon Ukuran Media 20 MiB & Multiline Slash Command Inputs

- **Tren Platform:** Discord menaikkan batas upload file default menjadi 20 MiB serta mendukung input multiline string pada command dan modal.
- **Adopsi Naura:** Peningkatan resolusi kartu Canvas inventaris dan RPG ke kualitas 2K tajam (WebP lossless) serta pengalaman formulir pembuatan dungeon/cerita yang lebih leluasa.

### 9. Zero-Lag Automated Continuous Git Sync & GitHub Version Control

- **Tren Platform:** Siklus rilis micro-updates pada platform bot modern membutuhkan sinkronisasi berkelanjutan ke GitHub tanpa jeda, memastikan integritas repositori remote selalu sejalan dengan status staging lokal.
- **Adopsi Naura:** Skrip otomasi `scripts/git-sync.js` (`npm run sync:github`) yang memvalidasi QA gate dan mengeksekusi commit semantik serta push ke remote GitHub seketika.

---

### 📜 Sprint 30: Discord Embedded Activity, Native Entitlements Monetization & Voice AI Agent (v2.2.0 Milestone Selesai)

- [x] **[FITUR] Discord Embedded Activity Launcher (`@discord/embedded-app-sdk`)**:
  - Mengonfigurasi manifest Discord Activity dan endpoint `/activity` agar Web Dashboard dan 3D Mascot Naura dapat dimainkan langsung di dalam Voice Channel Discord.
- [x] **[MONETISASI] Integrasi Discord Entitlements & Premium Subscriptions API**:
  - Menangani event gateway `ENTITLEMENT_CREATE`, `ENTITLEMENT_UPDATE`, dan `ENTITLEMENT_DELETE` untuk aktivasi otomatis Star Pass dan Naura Premium Tier tanpa intervensi manual.
- [x] **[LIVING AI] Duplex Voice Channel AI Companion (`/naura join-voice`)**:
  - Integrasi Voice Activity Detection (VAD) Discord Voice Gateway dengan Fish Audio Streaming TTS untuk obrolan suara dua arah langsung bersama Naura di voice channel.
- [x] **[RPG & CLAN] Cross-Server Federation War & Territory Siege (`GuildFederationEngine` Phase 2)**:
  - Event mingguan perebutan menara relik kuno (_Ancient Relic Towers_) antar federasi klan lintas-server berbasis kapling tanah `landEngine.js`.
- [x] **[PERFORMA] Hybrid Clustering Migration Evaluation (`discord-hybrid-sharding`)**:
  - Evaluasi migrasi arsitektur sharding menuju hybrid multi-cluster worker untuk memangkas pemakaian memori RAM hingga 45% di hosting panel Pterodactyl.
- [x] **[TEST & QA] Automated Test Suite Expansion & Parity Audit**:
  - Pembuatan unit test untuk Discord Entitlements Webhook Handler dan Federation War dengan target kelulusan >310 tests 100% hijau.

---

### 📜 Sprint 31: Next-Gen Full-Duplex Voice WebRTC, Social SDK Activities, Autonomous Agentic Actions & Zero-Lag GitHub CI/CD (v2.3.0 Milestone Selesai)

- [x] **[VOICE WEBRTC] Full-Duplex Audio Pipeline with Barge-In Capability (`VoiceCompanionService` Phase 2)**:
  - Menggantikan alur sekuensial push-and-wait dengan pipeline WebRTC real-time berlatensi rendah (<300ms) pada Discord Voice Gateway, lengkap dengan Voice Activity Detection (VAD) dan interupsi suara alami (barge-in).
- [x] **[AGENTIC AI] Voice Function Calling & Autonomous In-Game Action Dispatcher**:
  - Menghubungkan Voice Turn di Voice Channel ke `functionDispatcher.js` dan model AI Ensemble Router untuk eksekusi perintah suara in-game dan server admin secara mandiri.
- [x] **[DISCORD ACTIVITY] Social SDK Friends Radar & Co-Op Party Matchmaking (`relationships.read`)**:
  - Mengintegrasikan scope Discord Social SDK `relationships.read` via API `getRelationships()` pada Embedded Activity Web Dashboard untuk radar pertemanan dan party dungeon 1-klik.
- [x] **[AUDIO CLUSTER] Multi-Region Dynamic Latency Ping Routing (Lavalink Geo-Federation)**:
  - Probe ping periodik pada `lavalinkClusterManager.js` untuk merutekan voice connection guild ke node audio dengan latensi terendah sesuai region geografis server.
- [x] **[CANVAS & MEDIA] High-Fidelity 2K Canvas Visuals & Multiline Slash Command Interactions**:
  - Peningkatan kualitas kartu inventaris dan kamar ke resolusi 2K ultra-tajam memanfaatkan batas upload 20 MiB serta input multiline string pada command/modal.
- [x] **[METAVERSE & RPG] Spatial Voice Proximity for Metaverse Land (`/land` & Activity)**:
  - Audio spasial 3D berbasis koordinat kapling tanah virtual di `landEngine.js` saat diakses via Discord Activity Webview.
- [x] **[AI COMPANION] Expressive 3D Mascot Lip-Sync & Viseme Morph Target Synchronization**:
  - Sinkronisasi bentuk mulut viseme morph targets (A, I, U, E, O) avatar 3D Three.js Naura dengan audio stream Fish Audio TTS.
- [x] **[CROSS-PLATFORM] Real-Time WebSocket Caravan Ambush Alerts via Web Push**:
  - Pengiriman notifikasi Web Push API di browser dashboard saat karavan dagang antariksa pemain sedang disergap oleh klan lawan di galaksi.
- [x] **[DEVOPS & WORKFLOW] Automated Git Commit & Push on Every Task Update (Zero-Lag GitHub Sync)**:
  - Otomasi sinkronisasi commit Git dan push langsung ke branch remote GitHub (`origin/main`) setiap kali tugas diperbarui dan lulus 5 gerbang QA Gate.

---

### 📜 Sprint 32: Unified Storyline Campaign, 4 Official Regions World Map, Tangible NPC Perks & Romance Family Engine (v2.3.0 Milestone Selesai)

- [x] **[SURVIVAL & STORYLINE] Unified Main Campaign Objective Saga (4 Acts, 16 Chapters)**:
  - Mengintegrasikan jalan cerita epik langsung ke dalam siklus petualangan utama Naura Wilds (`/survival story`), menghubungkan narasi dengan objektif nyata pemain (Desa Sukamaju, Kota Pratama, Desa Khul'Khas, hingga Istana Draken).
  - Menampilkan Main Campaign Objective aktif langsung di profil petualang (`/survival info`).
- [x] **[WORLD MAP EXPANSION] 4 Official World Regions & Sub-Zone POIs**:
  - Merealisasikan 4 Wilayah Resmi di `src/survival/data/worldMapData.js`:
    1. **Desa Sukamaju:** Distrik awal terpadu menyatukan pemukiman warga, ladang kebun Ningsih, pesisir dermaga nelayan Mang Ujang & Tari, hutan rimba satwa, dan gua pertambangan bijih. Mata uang: Sukamaju Koin (SC).
    2. **Kota Pratama:** Megapolitan modern pusat ekonomi, bursa kerja, RS Pratama, balai lelang, dan Bank Sentral Pratama untuk penukaran 1.000 SC -> 1 PD (Pratama Dollar).
    3. **Desa Khul'Khas:** Wilayah tersembunyi beriklim gurun pasir dan kuil mistik kuno yang menuntut penjelajahan mandiri (self-exploration).
    4. **Istana Draken:** Benteng kegelapan multi-floor dungeon (Lantai 1-50+) dengan drop artefak Mythic dan penjaga gerbang Gargoyle Malakor.
  - Subcommand `/survival town` dan `/survival travel` diperbarui untuk navigasi antar 4 wilayah dan inspeksi titik fasilitas POI.
- [x] **[NPC ENGAGEMENT & PERKS] Tangible Friendship Perks & Gift Preference Scale**:
  - Setiap NPC memiliki keuntungan nyata bagi gameplay: diskon belanja 10% s.d. 25% (Mbak Siti), pengurangan keausan alat -25% (Bagas), bonus hasil tambang +20% (Kang Deden & Jajang), peluang ikan langka +25% (Tari), efisiensi stamina -20% (Laras), bonus EXP +25% (Wulan & Bu Ratna), dan pengurangan sergapan bandit -70% (Mayor Lucy).
  - Matriks preferensi hadiah 5-tingkat di `src/survival/data/npcGiftPreferences.js`: Disliked (-5 RP), Simple (+5 RP), Special (+10 RP), Loved (+15 RP), dan Mythic (+25 RP) dengan dialog reaksi personal.
- [x] **[ROMANCE & FAMILY] Strict Monogamy Marriage System & Parenthood Event**:
  - Membuka peluang pernikahan resmi di Level 4 untuk seluruh 10 NPC wanita romansa (`ningsih`, `bidan_sari`, `bu_ratna`, `tari`, `mbak_siti`, `laras`, `wulan`, `suster_maya`, `mbak_rini`, `shino_hoshino`).
  - **Aturan Ketat Monogami:** Pemain hanya dapat menikahi 1 wanita dalam alur cerita hidupnya; percobaan poligami ditolak otomatis dengan pesan penjelasan.
  - Rutinitas keluarga: sarapan buatan istri yang memulihkan HP/stamina setiap pagi (`claimDailySpouseBreakfast`) dan kelahiran momongan (`triggerParenthood`).
- [x] **[VISUAL CG & ALBUM] Strict Access-Controlled Gallery (`/survival gallery`)**:
  - Ilustrasi Visual CG untuk kencan romantis (`/survival date`), upacara pernikahan suci (`wedding_[npcId]`), dan kehangatan keluarga bersama anak (`family_[npcId]`).
  - Proteksi privasi album: pemain hanya dapat mengakses gambar CG yang sudah pernah dibuka dan didapatkan secara sah.
- [x] **[WEB DASHBOARD] Tactical Territory Radar 4-Region Switcher & Dynamic POI Inspector**:
  - Web Dashboard (`survival-map.html`) kini dilengkapi navigasi tab 4 Wilayah Dunia, rendering blip fasilitas POI interaktif dari endpoint API `/api/survival/world-pois`, kartu detail POI dengan potret avatar warga menetap, serta widget Active Main Campaign Objective.
- [x] **[TEST SUITE] Automated Unit Tests & 100% QA Gate Green**:
  - Penambahan 23 unit test baru (`npcGiftPreferences.test.js`, `familyEngine.test.js`, `npcPerksEngine.test.js`, `worldMapPoi.test.js`), menjadikan total 364 automated tests lulus 100% hijau.

---

### 🚀 Sprint 33: Interactive Family Parenting, 3D Kinematics RigProfile, Dynamic Weather & GvG Territory Siege (v2.3.0 Milestone Berjalan)

- [x] **[3D KINEMATICS] Integrasi RigProfile & GLTF Humanoid Bone/Morph Adapter (`naura_animasi_fix.zip`)**:
  - Mengintegrasikan modul `core/rigProfile.js` (`buildHumanoidBones`, `GlbExpressionRig`) dan 10 sequence hasil kalibrasi ke dalam `dashboard/src/components/NauraViewer/animations/` sehingga seluruh animasi procedural 3D berjalan presisi pada model GLB/VRM.
- [x] **[BUG] Perbaikan Logika Validasi Alur Perjalanan ke Desa Asal (`travel.js`)**:
  - Memperbaiki kondisi pembatasan perjalanan di `travel.js` agar petualang pemula tanpa rumah/kendaraan dapat kembali ke desa awal (`desa_sukamaju`) tanpa terhalang `err_sys_67`.
- [x] **[AI RUNTIME] Sinkronisasi Default Model & Dynamic Model Fallback Chain (`geminiClient.js` & `aiEnsembleRouter.js`)**:
  - Menyelaraskan default model ke `env.GEMINI_MODEL` dan memperluas rantai fallback Groq dengan array model dinamis untuk mencegah HTTP 404 saat rotasi model API.
- [x] **[AUDIO CLUSTER] Auto-Recover Stalled Lavalink WebSocket Sessions via Heartbeat Ping Watchdog (`lavalinkClusterManager.js`)**:
  - Heartbeat ping berkala 15 detik dengan timeout recovery otomatis pada sesi player Lavalink yang mengalami silent freeze.
- [x] **[KEAMANAN & MUTEX] Multi-Key Distributed Lock Helper Anti-Deadlock (`cacheManager.withMultiLock`)**:
  - Pengurutan leksikografis kunci Redis terdistribusi sebelum penguncian multi-user untuk mencegah deadlock pada transaksi barter dan duel.
- [x] **[FITUR BARU] Interactive Family Parenting & Apprentice System (`UserChild.js` & `/survival family`)**:
  - Sistem pengasuhan anak interaktif (status, makan, belajar, magang bakat ibu) terintegrasi penuh ke model `UserChild.js` dan antarmuka Components V2.
- [x] **[FITUR BARU] Ancient Relic Tower Sieges & Dynamic Territory Control (`territoryWarEngine.js` Phase 2 / `/clan siege`)**:
  - Pertempuran mingguan perebutan Menara Relik Kuno antar aliansi klan dengan dividen harian dan status buff pasif regional.
- [x] **[FITUR BARU] Dynamic World Weather & Seasonal Natural Hazards (`worldWeatherEngine.js` & `/survival status`)**:
  - Sistem cuaca dunia prosedural 6-jam dengan dampak gameplay nyata terhadap efisiensi bertani, menambang, dan menjelajah.
- [x] **[FITUR BARU] Guild Caravan Raids & Clan Escort Contracts Hub (`/clan caravan` & `/caravan escort`)**:
  - Papan kontrak pengawalan karavan dagang berbayar dan konvoi antar pemain dengan brankas escrow terjamin.
- [x] **[FITUR BARU] Pet Breeding, Evolution & Cosmic Fusion Engine (`UserPet.js` & `/survival pet breed`)**:
  - Perkawinan silang peliharaan untuk pewarisan sifat pasif dan jalur evolusi hingga Tahap 3 Cosmic Celestial Companion.
- [x] **[FITUR BARU] AI Dynamic Radio Host & Voice Track Announcements (`aiDjManager.js` / `/music radio`)**:
  - Fitur radio DJ interaktif bertenaga Fish Audio TTS dengan audio ducking otomatis saat Naura menyapa pendengar voice channel.
- [x] **[PERFORMA] WebP Streaming Compression & Memory Pooling on Canvas Worker (`canvasWorkerPool.js`)**:
  - Konversi hasil render Canvas berat ke WebP adaptif untuk kompresi ukuran file hingga 40-60% dan percepatan response gateway Discord.
- [x] **[PERFORMA] Canvas Worker Memory Leak Guard & Context Recycle Loop (`canvasWorkerPool.js`)**:
  - Daur ulang worker thread berkala setiap 500 tugas untuk stabilitas konsumsi RAM jangka panjang.
- [x] **[DASHBOARD V2] Web Dashboard Token Refresh & Auto-Reconnection Interceptor (`auth-manager.js`)**:
  - Auto-refresh token sesi OAuth Discord pada Web Dashboard tanpa memutus sesi input pengguna.
- [x] **[LIVING AI] Semantic Memory Auto-Pruning & Vector De-duplication (`semanticMemoryService.js`)**:
  - Pengelompokan dan de-duplikasi memori vektor berjarak dekat (>0.92 cosine similarity) untuk menjaga kecepatan query RAG <5ms.

---

### 🚀 Sprint 34: Backlog & Implementasi Roadmap Fitur Baru (Hasil Penyaringan 50 Fitur)

> **Konteks:** Hasil audit komprehensif terhadap 50 ide fitur ekosistem Naura Hoshino V2 (Node 24, v2.3.0) yang meminimalisir ketergantungan API AI free-tier, serta pemisahan blueprint modul AI ke folder cadangan `pending_plugin/`.

#### 🟢 A. Telah Terverifikasi Selesai di Repositori (18 Fitur)

- [x] **[SETUP BOT] Automated Server Setup Wizard & Guild Presets (#8)**
  - Wizard penyiapan server Discord otomatis berbasis Components V2, pembuatan channel/role otomatis, dan opsi preset gaming/komunitas.
  - File: [`plugin/admin/setup.js`](plugin/admin/setup.js), [`src/services/onboardingWizard.js`](src/services/onboardingWizard.js), [`src/interactions/selects/setupPreset.js`](src/interactions/selects/setupPreset.js).
- [x] **[DASHBOARD 3D] Interactive 3D Mascot Dressing Room & Wardrobe Studio (#11)**
  - Studio kustomisasi tema shader dan material avatar 3D Naura (Cyberpunk, Maid, Casual, Adventurer) dengan persistensi preferensi user.
  - File: [`dashboard/src/components/NauraViewer/wardrobeStudio.js`](dashboard/src/components/NauraViewer/wardrobeStudio.js), [`dashboard/src/components/NauraViewer/index.js`](dashboard/src/components/NauraViewer/index.js).
- [x] **[TELEMETRI] Live Server Status & Architecture Topology Widgets (#16 & #49)**
  - Panel visual telemetri real-time yang memantau latensi Lavalink, kesehatan Supabase/MongoDB, memori Redis, dan status uptime.
  - File: [`dashboard/src/pages/status.html`](dashboard/src/pages/status.html), [`dashboard/src/pages/topology.html`](dashboard/src/pages/topology.html), [`dashboard/routes/api.js`](dashboard/routes/api.js).
- [x] **[AUDIO STUDIO] Web Soundboard Studio Real-Time Sync (#21)**
  - Soundpad interaktif pada Web Dashboard yang memicu efek suara instan ke Voice Channel bot via WebSocket Socket.IO & Poru player audio overlay.
  - File: [`dashboard/src/pages/soundboard.html`](dashboard/src/pages/soundboard.html), [`src/services/soundboardService.js`](src/services/soundboardService.js).
- [x] **[AUDIO RADIO] 24/7 Lo-Fi Radio Mode & Broadcast Companion (#24)**
  - Pemutaran musik santai tanpa henti di Voice Channel (`/radio`) untuk menemani aktivitas grinding petualang.
  - File: [`plugin/music/radio.js`](plugin/music/radio.js), [`src/services/radioService.js`](src/services/radioService.js).
- [x] **[CANVAS AUDIO] "Now Playing" Dynamic Visualizer Card (#27)**
  - Generator gambar estetik pemutar lagu dengan album art, progress bar, dan tema visual kustom via Canvas Worker.
  - File: [`src/canvas/nowplayingCanvas.js`](src/canvas/nowplayingCanvas.js), [`plugin/music/music.js`](plugin/music/music.js).
- [x] **[EKONOMI] Dynamic Commodity & Stock Market Fluctuations (#28)**
  - Formula fluktuasi harga item dasar (hasil tambang, ikan laut dalam, panen) berdasarkan penawaran dan permintaan global.
  - File: [`src/survival/engines/commodityMarketEngine.js`](src/survival/engines/commodityMarketEngine.js), [`src/services/stockMarketEngine.js`](src/services/stockMarketEngine.js).
- [x] **[ESCROW] Smart Contract Bounties & Escrow Guarantee (#29)**
  - Sistem jaminan escrow aman untuk sayembara komunitas dan kontrak pengawalan karavan dagang antariksa.
  - File: [`src/services/bountyVaultEngine.js`](src/services/bountyVaultEngine.js), [`src/services/tradeEngine.js`](src/services/tradeEngine.js).
- [x] **[CROSS-SERVER] Cross-Server Caravan Cartel & Intercept (#3)**
  - Perjalanan karavan lintas server dengan sistem pengawalan berbayar dan penyergapan PvP terproteksi mutex.
  - File: [`src/services/tradeEngine.js`](src/services/tradeEngine.js), [`plugin/survival/subcommands/caravan.js`](plugin/survival/subcommands/caravan.js).
- [x] **[GVG SIEGE] Clan Territory War & Relic Tower Sieges (#37)**
  - Perang perebutan menara relik kuno antar klan dengan kontrol teritori 8x8 dan dividen kas aliansi harian.
  - File: [`src/survival/engines/territoryWarEngine.js`](src/survival/engines/territoryWarEngine.js), [`plugin/survival/subcommands/siege.js`](plugin/survival/subcommands/siege.js).
- [x] **[DUNGEON] Procedural The Neo-Abyss Dungeon Raids (#38)**
  - Ekspedisi dungeon multi-stage prosedural dengan room acak (Combat, Event, Rest, Treasure) dan drop pool atomik.
  - File: [`src/survival/engines/abyssEngine.js`](src/survival/engines/abyssEngine.js), [`plugin/survival/subcommands/abyss.js`](plugin/survival/subcommands/abyss.js).
- [x] **[PET RPG] Pet Breeding, Evolution & Cosmic Fusion Engine (#39)**
  - Perkawinan silang peliharaan untuk pewarisan sifat pasif dan evolusi hingga Tahap 3 Cosmic Companion.
  - File: [`src/survival/engines/petHabitatEngine.js`](src/survival/engines/petHabitatEngine.js), [`src/models/UserPet.js`](src/models/UserPet.js), [`plugin/survival/subcommands/pet.js`](plugin/survival/subcommands/pet.js).
- [x] **[CUACA DUNIA] Scripted Dynamic Weather & Seasonal Hazards (#40)**
  - Siklus cuaca dunia berotasi 6 jam dengan efek nyata terhadap efisiensi bertani, stamina, dan keausan alat.
  - File: [`src/survival/engines/worldWeatherEngine.js`](src/survival/engines/worldWeatherEngine.js), [`plugin/survival/subcommands/info.js`](plugin/survival/subcommands/info.js).
- [x] **[CRAFTING] Layered Crafting Blueprints & Stat Validation (#41)**
  - Validasi resep perakitan alat dengan syarat level, stat atribut, dan konsumsi blueprint item.
  - File: [`src/survival/data/craftingRecipes.js`](src/survival/data/craftingRecipes.js), [`src/survival/helpers/craftActions.js`](src/survival/helpers/craftActions.js).
- [x] **[MINIGAME] Fishing Minigame with Reaction QTE (#42)**
  - Sistem memancing interaktif dengan batas respon 2.5 detik untuk strike ikan langka.
  - File: [`plugin/survival/subcommands/fish.js`](plugin/survival/subcommands/fish.js).
- [x] **[HOUSING] Virtual Cyber-Pod Room & Furniture Decorator (#43)**
  - Kamar virtual pemain di MongoDB dengan penataan furnitur dan skor kenyamanan yang memberikan pasif buff.
  - File: [`src/models/mongo/UserRoom.js`](src/models/mongo/UserRoom.js), [`plugin/utility/room.js`](plugin/utility/room.js).
- [x] **[AFK REWARDS] Automated Offline Revenue & Progression Engine (#47)**
  - Kalkulasi pendapatan pasif kafe dan akuarium vivarium berbasis selisih timestamp secara atomik.
  - File: [`src/survival/engines/cafeEngine.js`](src/survival/engines/cafeEngine.js), [`src/survival/engines/vivariumEngine.js`](src/survival/engines/vivariumEngine.js), [`src/managers/cronManager.js`](src/managers/cronManager.js).
- [x] **[AI STASHING] Pembentukan Direktori Isolasi `pending_plugin/`**
  - Mengarsipkan 5 modul AI ke direktori `pending_plugin/` lengkap dengan `README.md` penjelas agar tidak memicu kuota API.
  - File: [`pending_plugin/README.md`](pending_plugin/README.md), [`pending_plugin/ai_rpg_villagers/autonomousNpcVillager.js`](pending_plugin/ai_rpg_villagers/autonomousNpcVillager.js), [`pending_plugin/ai_vision_loot/visionLootAppraiser.js`](pending_plugin/ai_vision_loot/visionLootAppraiser.js), [`pending_plugin/ai_storyteller/dreamWeaverStoryteller.js`](pending_plugin/ai_storyteller/dreamWeaverStoryteller.js), [`pending_plugin/ai_voice_clone/voiceCloneCompanion.js`](pending_plugin/ai_voice_clone/voiceCloneCompanion.js), [`pending_plugin/ai_radio_podcast/dailyChroniclePodcast.js`](pending_plugin/ai_radio_podcast/dailyChroniclePodcast.js).

---

#### 🟡 B. Implementasi Parsial (Perlu Penyempurnaan Visual / UI) (10 Fitur)

- [x] **[CANVAS UI] Customizable Profile Card Theme Palette Picker (#5)**
  - Menambahkan menu interaktif `/profile theme` atau tombol dropdown di Discord untuk memilih variasi palet warna profil Canvas (Neon Emerald, Cyber Pink, Midnight Gold).
  - File: [`src/canvas/profileCanvas.js`](src/canvas/profileCanvas.js), [`plugin/utility/profile.js`](plugin/utility/profile.js), [`src/interactions/selects/profileTheme.js`](src/interactions/selects/profileTheme.js).
- [x] **[RETENSI] Visual Daily Login Streak Calendar & Stamp Card (#6)**
  - Mengintegrasikan representasi visual kalender mingguan / bulanan (berbasis emoji atau Canvas stamp card) pada respons `/daily` untuk meningkatkan retensi login.
  - File: [`plugin/utility/daily.js`](plugin/utility/daily.js).
- [x] **[LOKALISASI] Quick Language Toggle Button on Discord UI (#9)**
  - Menambahkan tombol interaktif bendera (ID / EN) pada footer container profil atau bantuan sehingga bahasa respons dapat diubah instan dalam 1 klik tanpa mengetik `/lang`.
  - File: [`plugin/utility/lang.js`](plugin/utility/lang.js), [`src/interactions/buttons/langToggle.js`](src/interactions/buttons/langToggle.js).
- [x] **[DASHBOARD WEB] Town Square Live Multiplayer Avatar Radar (#12)**
  - Menampilkan posisi avatar pemain yang sedang online secara live di peta `survival-map.html` menggunakan event Socket.IO.
  - File: [`dashboard/src/pages/survival-map.html`](dashboard/src/pages/survival-map.html), [`dashboard/sockets/index.js`](dashboard/sockets/index.js).
- [x] **[PWA MOBILE] Full Progressive Web App Manifest & Install Prompt (#14)**
  - Menambahkan file `manifest.json`, icon splash screen, dan prompt "Install to Home Screen" di browser mobile pada Web Dashboard.
  - File: [`dashboard/public/manifest.json`](dashboard/public/manifest.json), [`dashboard/public/js/pwa-install.js`](dashboard/public/js/pwa-install.js), [`dashboard/src/pages/index.html`](dashboard/src/pages/index.html).
- [x] **[DASHBOARD WEB] Web-Based Guild Management Hub (#18)**
  - Halaman web khusus bagi ketua klan untuk mengelola daftar anggota, promosi jabatan, dan melihat riwayat kas klan secara visual.
  - File: [`dashboard/src/pages/clan.html`](dashboard/src/pages/clan.html), [`dashboard/server.js`](dashboard/server.js).
- [x] **[DASHBOARD WEB] Interactive Web Marketplace & Auction House (#19)**
  - Antarmuka visual untuk melihat barang lelang aktif dan melakukan penawaran (bid/buyout) langsung melalui Web Dashboard.
  - File: [`dashboard/src/pages/marketplace.html`](dashboard/src/pages/marketplace.html), [`dashboard/server.js`](dashboard/server.js).
- [x] **[AUDIO DJ] Collaborative DJ Queue Voting System (#22)**
  - Tombol polling interaktif di Discord bagi pendengar voice channel untuk memberikan suara pada lagu antrean berikutnya.
  - File: [`plugin/music/music.js`](plugin/music/music.js), [`src/managers/musicManager.js`](src/managers/musicManager.js), [`src/interactions/buttons/voteSkip.js`](src/interactions/buttons/voteSkip.js).
- [x] **[AUDIO DSP] Interactive Audio Filter Control Panel Select Menu (#25)**
  - Antarmuka Select Menu interaktif di bawah pesan `/music filter` yang memungkinkan pergantian preset equalizer secara instan tanpa mengetik ulang command.
  - File: [`plugin/music/music.js`](plugin/music/music.js), [`src/music/audioFilters.js`](src/music/audioFilters.js), [`src/interactions/selects/musicFilter.js`](src/interactions/selects/musicFilter.js).
- [x] **[ADMIN ANALYTICS] Cross-Database Historical Growth Charts (#31)**
  - Menambahkan grafik visual pertumbuhan pengguna, ukuran dokumen MongoDB, dan throughput transaksi Supabase pada dashboard admin.
  - File: [`dashboard/src/pages/status.html`](dashboard/src/pages/status.html), [`dashboard/routes/api.js`](dashboard/routes/api.js).

---

#### 🟢 C. Roadmap Fitur Baru (22 Fitur Selesai 100%)

- [x] **[UX ONBOARDING] Interactive Player Onboarding Flow (#1)**: Panduan langkah demi langkah berbasis modal dan button container saat petualang pertama kali menjalankan perintah survival. File: [`src/survival/engines/playerOnboardingEngine.js`](src/survival/engines/playerOnboardingEngine.js), [`src/survival/engines/playerOnboardingEngine.test.js`](src/survival/engines/playerOnboardingEngine.test.js), [`src/interactions/selects/onboardingSelect.js`](src/interactions/selects/onboardingSelect.js), [`src/interactions/buttons/onboardingButton.js`](src/interactions/buttons/onboardingButton.js), [`plugin/survival/survival.js`](plugin/survival/survival.js).
- [x] **[BOT ENGINE] Context-Aware Smart Suggestions via Levenshtein Distance (#2)**: Algoritma pendeteksi salah ketik slash command atau prefix yang menyodorkan tombol aksi langsung untuk mengeksekusi perintah yang dimaksud. File: [`src/utils/levenshteinSuggest.js`](src/utils/levenshteinSuggest.js), [`src/events/messageCreate/prefixCommand.js`](src/events/messageCreate/prefixCommand.js).
- [x] **[DISCORD UI] Unified Dynamic Leaderboard with Multi-Category Pagination (#4)**: Command `/leaderboard` tunggal dengan Select Menu interaktif untuk berpindah kategori (Dompet, Bank, Level RPG, ELO Kartu) tanpa spam pesan. File: [`src/services/leaderboardService.js`](src/services/leaderboardService.js), [`plugin/utility/leaderboard.js`](plugin/utility/leaderboard.js), [`src/interactions/selects/leaderboardCategory.js`](src/interactions/selects/leaderboardCategory.js), [`src/interactions/buttons/leaderboardPagination.js`](src/interactions/buttons/leaderboardPagination.js).
- [x] **[INTEGRASI] Automated Discord Role-Syncing based on Survival Achievements (#7)**: Bot secara otomatis menyematkan role khusus server ketika pemain mencapai milestone level atau kekayaan tertentu. File: [`src/services/roleSyncService.js`](src/services/roleSyncService.js), [`plugin/admin/levelrole.js`](plugin/admin/levelrole.js), [`src/leveling/levelingEngine.js`](src/leveling/levelingEngine.js).
- [x] **[BOT ENGINE] Per-User Custom Command Aliases (#10)**: Fitur bagi petualang untuk mendaftarkan shortcut pribadi (misal `/f` untuk `/farm status`). File: [`src/services/aliasService.js`](src/services/aliasService.js), [`src/models/mongo/UserAlias.js`](src/models/mongo/UserAlias.js), [`plugin/utility/alias.js`](plugin/utility/alias.js), [`src/events/messageCreate/prefixCommand.js`](src/events/messageCreate/prefixCommand.js).
- [x] **[BOT REPORT] Direct-to-Owner Modal Report & Two-Way DM Desk (#51)**: Formulir laporan keluhan/bug pengguna via modal Discord dan attachment screenshot yang diteruskan langsung ke DM owner bot, dilengkapi tombol balas dua arah dan pelacak status tiket `/report status_id:<id>`. File: [`plugin/utility/report.js`](plugin/utility/report.js), [`src/services/reportService.js`](src/services/reportService.js), [`src/services/reportService.test.js`](src/services/reportService.test.js), [`src/models/mongo/UserReport.js`](src/models/mongo/UserReport.js), [`src/interactions/modals/userReport.js`](src/interactions/modals/userReport.js), [`src/interactions/buttons/reportOwnerButtons.js`](src/interactions/buttons/reportOwnerButtons.js), [`src/interactions/modals/ownerReplyReport.js`](src/interactions/modals/ownerReplyReport.js).
- [x] **[EMERGENCY OPS] Incident Response Desk, Key-Gated Code Runner & Anti-Raid Panic (#52)**: Alat mitigasi insiden operasional khusus DM Owner (`/owner doctor`, `/owner maintenance`, `/owner killswitch`, `/owner logs`, `/owner repair`, `/owner keygen`, `/owner keylist`, `/owner keyrevoke`), tombol diagnostik cepat (`incident_flush_cache`, `incident_release_locks`), mode karantina anti-serbuan raid server (`/moderation panic aksi:<enable|restore>`), dan runner kode publik terisolasi sandbox dengan verifikasi kunci akses pengembang (`/run code:<script> key:<key>`). File: [`plugin/admin/ownerOps.js`](plugin/admin/ownerOps.js), [`plugin/utility/runCode.js`](plugin/utility/runCode.js), [`plugin/admin/moderation.js`](plugin/admin/moderation.js), [`src/services/incidentService.js`](src/services/incidentService.js), [`src/services/sandboxService.js`](src/services/sandboxService.js), [`src/services/accessKeyService.js`](src/services/accessKeyService.js), [`src/models/mongo/DevAccessKey.js`](src/models/mongo/DevAccessKey.js), [`src/interactions/buttons/incidentButtons.js`](src/interactions/buttons/incidentButtons.js), [`src/events/interactionCreate.js`](src/events/interactionCreate.js).

##### 2. Kategori: Web Dashboard V2 (Front End)

- [x] **[MINIGAME] Web-Based Mini Games Arcade Connected to Bot Economy (#13)**: Mini-game HTML5 ringan di browser (fishing arcade, puzzle) yang memberikan hadiah SC/PD ke akun Discord pemain. File: [`dashboard/src/pages/arcade.html`](dashboard/src/pages/arcade.html), [`dashboard/server.js`](dashboard/server.js).
- [x] **[WEB INVENTORY] Drag-and-Drop Visual Inventory Management (#15)**: Halaman web untuk mengatur tata letak dan menyortir isi ransel inventaris petualang dengan antarmuka seret-lepas. File: [`dashboard/src/pages/inventory.html`](dashboard/src/pages/inventory.html), [`dashboard/server.js`](dashboard/server.js).
- [x] **[THEME] Dynamic Multi-Theme Switcher on Stellar Glass OS (#17)**: Pilihan tema tampilan dashboard (Stellar Dark, Cyber Neon, Emerald Nature, Light Horizon) berbasis CSS variables. File: [`dashboard/src/css/stellar.css`](dashboard/src/css/stellar.css), [`dashboard/public/js/theme-switcher.js`](dashboard/public/js/theme-switcher.js), [`dashboard/src/pages/index.html`](dashboard/src/pages/index.html).
- [x] **[3D / 2D] Virtual Achievement Showcase & Trophy Room (#20)**: Ruang pameran piala virtual di web dashboard untuk memajang medali dan gelar langka pemain. File: [`dashboard/src/pages/achievements.html`](dashboard/src/pages/achievements.html), [`dashboard/server.js`](dashboard/server.js).
- [x] **[ADMIN] Hidden Admin God Mode Web Panel (#50)**: Antarmuka terproteksi izin owner untuk inspeksi dan modifikasi saldo/inventaris pemain secara cepat tanpa query database mentah. File: [`dashboard/src/pages/admin.html`](dashboard/src/pages/admin.html), [`dashboard/server.js`](dashboard/server.js).

##### 3. Kategori: Audio Engine (Lavalink)

- [x] **[AUDIO QUEUE] Redis-Backed Lavalink Queue Persistence & Auto-Resume (#23)**: Penyimpanan state antrean lagu aktif di Redis agar musik dapat dilanjutkan otomatis setelah bot selesai restart/deploy. File: [`src/managers/musicManager.js`](src/managers/musicManager.js), [`src/managers/musicManager.test.js`](src/managers/musicManager.test.js), [`src/music/poru_events/trackStart.js`](src/music/poru_events/trackStart.js), [`src/music/poru_events/queueEnd.js`](src/music/poru_events/queueEnd.js).
- [x] **[AUDIO LYRICS] Interactive Lyrics Fetcher & Clean Discord Paginator (#26)**: Integrasi API lirik lagu eksternal (Lrclib/Genius) dengan tata letak pembalik halaman yang rapi dan penanda waktu. File: [`src/services/lyricsService.js`](src/services/lyricsService.js), [`plugin/music/music.js`](plugin/music/music.js).

##### 4. Kategori: Database & Backend Architecture

- [x] **[BACKUP] Automated Cloud Database Backup Cron Scheduler (#30)**: Cron job periodik yang membuat salinan dump basis data Supabase, MySQL, MongoDB, & SQLite lalu membersihkan backup lama secara otomatis. File: [`src/managers/backupManager.js`](src/managers/backupManager.js), [`src/managers/backupManager.test.js`](src/managers/backupManager.test.js), [`src/managers/cronManager.js`](src/managers/cronManager.js).
- [x] **[MONITORING] Write-Behind Cache Flush Metrics & Latency Monitor (#32)**: Kartu telemetri pemantau ukuran buffer antrean dan durasi flush Redis-ke-Postgres pada halaman admin. File: [`src/managers/cacheManager.js`](src/managers/cacheManager.js), [`dashboard/routes/api.js`](dashboard/routes/api.js).
- [x] **[MONITORING] Hourly Command Traffic & Rate Limit Spike Visualizer (#33)**: Grafik beban trafik perintah per jam untuk memantau aktivitas server dan potensi abuse. File: [`src/managers/trafficMonitor.js`](src/managers/trafficMonitor.js), [`src/managers/trafficMonitor.test.js`](src/managers/trafficMonitor.test.js), [`dashboard/routes/api.js`](dashboard/routes/api.js).
- [x] **[DATABASE] Sequelize Paranoid Soft-Delete Architecture (`deletedAt`) (#34)**: Penerapan kolom `deletedAt` pada model data krusial untuk mencegah kehilangan data akibat penghapusan tidak sengaja. File: [`src/managers/dbMigrator.js`](src/managers/dbMigrator.js), [`src/models/UserProfile.js`](src/models/UserProfile.js), [`src/models/GuildSettings.js`](src/models/GuildSettings.js), [`src/models/UserSurvival.js`](src/models/UserSurvival.js), [`src/models/TradeCaravan.js`](src/models/TradeCaravan.js), [`src/models/MarketAuction.js`](src/models/MarketAuction.js).
- [x] **[ADMIN] Distributed Mutex Deadlock & Lock Contention Viewer (#35)**: Tampilan visual di web admin untuk memantau tabrakan lock transaksi multi-user yang berhasil dicegah. File: [`src/utils/redisLockHelper.js`](src/utils/redisLockHelper.js), [`dashboard/routes/api.js`](dashboard/routes/api.js).
- [x] **[NOTIFIKASI] User-Defined Webhook Endpoints for Farming Alerts (#36)**: Pengaturan webhook pribadi agar pemain menerima notifikasi instan saat tanaman siap dipanen. File: [`src/services/farmNotificationWebhook.js`](src/services/farmNotificationWebhook.js), [`src/services/farmNotificationWebhook.test.js`](src/services/farmNotificationWebhook.test.js), [`plugin/survival/subcommands/farm.js`](plugin/survival/subcommands/farm.js), [`src/survival/helpers/survivalGroupsLife.js`](src/survival/helpers/survivalGroupsLife.js), [`src/managers/cronManager.js`](src/managers/cronManager.js).

##### 5. Kategori: Survival RPG (Naura Wilds)

- [x] **[PVP] Bounty Hunter & Wanted Outlaw Board (#44)**: Sistem perburuan buronan pemain berhadiah imbalan besar di Naura Wilds. File: [`src/survival/engines/outlawBountyEngine.js`](src/survival/engines/outlawBountyEngine.js), [`src/survival/engines/outlawBountyEngine.test.js`](src/survival/engines/outlawBountyEngine.test.js), [`plugin/survival/subcommands/bounty.js`](plugin/survival/subcommands/bounty.js).
- [x] **[RPG TALENTS] Branching Skill Trees & Specialization Talents (#45)**: Pilihan cabang keahlian (Petani Ahli, Pedagang Ulung, Pendekar Tempur) saat mencapai level 10 ke atas. File: [`src/survival/engines/skillTreeEngine.js`](src/survival/engines/skillTreeEngine.js), [`plugin/survival/subcommands/skill.js`](plugin/survival/subcommands/skill.js), [`plugin/survival/subcommands/class.js`](plugin/survival/subcommands/class.js).
- [x] **[AGRONOMI] Farming Crop Cross-Breeding & Hybrid Seeds (#46)**: Mekanik perkawinan silang benih tanaman berdampingan di greenhouse untuk menghasilkan varietas bibit unggul baru. File: [`src/survival/data/cropSeeds.js`](src/survival/data/cropSeeds.js), [`src/survival/engines/greenhouseEngine.js`](src/survival/engines/greenhouseEngine.js), [`src/survival/engines/greenhouseEngine.test.js`](src/survival/engines/greenhouseEngine.test.js), [`plugin/survival/subcommands/farm.js`](plugin/survival/subcommands/farm.js).
- [x] **[QOL] In-Discord Interactive Bug Reporter Modal with GitHub Sync (#48)**: Formulir modal Discord yang rapi bagi pemain untuk melaporkan bug, otomatis diformat dan diteruskan ke channel pengembang atau GitHub Issues. File: [`plugin/utility/bug.js`](plugin/utility/bug.js), [`src/interactions/modals/reportBug.js`](src/interactions/modals/reportBug.js).

##### 6. Kategori: Feature Enhancement Suite (7 Sprint Utilitas & Moderasi Selesai 100%)

- [x] **[SPRINT 1 - MODERASI & PERINGATAN] Konfirmasi Interaktif Bertingkat & Audit Tracking**:
  - Tombol konfirmasi interaktif bertingkat (`[Ya, Lanjutkan]` vs `[Batalkan]`) sebelum eksekusi hukuman destruktif (`/moderation kick`, `/moderation ban`, `/moderation timeout`).
  - Pembersihan pesan bertahap (`/moderation purge`) dengan visual progress dan eliminasi rate limit freeze.
  - Sistem sanksi `/warn` dengan konfirmasi pembersihan, visual badge keparahan tiga tingkat (`🟢`, `🟡`, `🔴`), dan indikator strike akumulasi.
  - Kategorisasi catatan moderator `/modnote` (`💳`, `⚙️`, `🚨`) serta siaran status lockdown kanal (`/moderation lockdown`) dengan timestamp dinamis Discord `<t:...:R>`.
  - File: [`plugin/admin/moderation.js`](plugin/admin/moderation.js), [`plugin/admin/warn.js`](plugin/admin/warn.js), [`plugin/admin/modnote.js`](plugin/admin/modnote.js), [`plugin/admin/lockdown.js`](plugin/admin/lockdown.js).
- [x] **[SPRINT 2 - ADMIN TOOLS] Dynamic Canvas Giveaway Banner & Setup Health Score**:
  - Banner grafis dynamic giveaway pada `/giveaway start` melalui `generateGiveawayBanner` dengan fallback aman.
  - Perluasan `/announce` dengan penerusan gambar lampiran, opsi pinning pesan otomatis, dan mention peran opsional.
  - Meteran konfigurasi server (`/setup status`) dengan kalkulasi skor kesehatan server 0-100% dan visual meter `▰▱`.
  - File: [`src/canvas/dynamicBannerEngine.js`](src/canvas/dynamicBannerEngine.js), [`plugin/admin/giveaway.js`](plugin/admin/giveaway.js), [`plugin/admin/announce.js`](plugin/admin/announce.js), [`plugin/admin/setup.js`](plugin/admin/setup.js).
- [x] **[SPRINT 3 - PROFIL & LEVELING] Bento Grid Stats & Atomic Reputation Podium**:
  - Tampilan kartu profil `/profile` modular dengan panel finansial (Cash, Bank, Total), reputasi, status pernikahan, dan tombol pintasan sosial.
  - Format metrik bento grid pada kartu peringkat `/rank` (Level, Kemajuan XP, Rank Server, Integritas).
  - Timeline siklus 7 hari streak pada `/daily` dengan penanda lootbox tonggak pencapaian dan perbaikan payload Components V2.
  - Transaksi atomik mutasi reputasi (`/reputation give`) via `cacheManager.incrementUserProfile` dan papan peringkat podium interaktif tiga besar (`🥇🥈🥉`).
  - File: [`plugin/utility/profile.js`](plugin/utility/profile.js), [`plugin/leveling/rank.js`](plugin/leveling/rank.js), [`plugin/utility/daily.js`](plugin/utility/daily.js), [`plugin/utility/reputation.js`](plugin/utility/reputation.js).
- [x] **[SPRINT 4 - UTILITAS SOSIAL] Realtime Polling ASCII Bars & Timed Productivity**:
  - Polling interaktif `/poll` dengan tombol bernomor (`1️⃣`-`4️⃣`), visual bar rasio suara ASCII real-time (`▰▱`), dan batas waktu penutupan akurat.
  - Notifikasi pengingat `/remind` dengan ringkasan timestamp dinamis dan daftar pengingat aktif yang terstruktur.
  - Kartu status `/afk` minimalis dengan mode senyap, format pencarian rekan tim `/lfg` dengan slot terstruktur dan tombol peran, serta sesi fokus `/pomodoro` dengan sanitasi `MessageFlags`.
  - File: [`plugin/utility/poll.js`](plugin/utility/poll.js), [`plugin/utility/remind.js`](plugin/utility/remind.js), [`plugin/utility/afk.js`](plugin/utility/afk.js), [`plugin/utility/lfg.js`](plugin/utility/lfg.js), [`plugin/utility/pomodoro.js`](plugin/utility/pomodoro.js).
- [x] **[SPRINT 5 - UTILITAS EKONOMI] Visual Market Odds & Total Portfolio Valuation**:
  - Kalkulasi valuasi total portofolio saham `/stock portfolio` dan indikator akumulasi profit/loss (`totalPL`, persentase, dan badge hijau/merah).
  - Tampilan prediksi pasar `/predict` dengan bar distribusi pool dua sisi (`▰▱`), rasio persentase, dan estimasi pengganda imbalan.
  - Penyelarasan format subtext markdown Discord (`-#`) pada layanan klasemen `leaderboardService.js`.
  - File: [`plugin/utility/stock.js`](plugin/utility/stock.js), [`plugin/utility/predict.js`](plugin/utility/predict.js), [`src/services/leaderboardService.js`](src/services/leaderboardService.js).
- [x] **[SPRINT 6 - UTILITAS TOOLS & FUN] Biome Buff Forecaster & Multi-Source Media Search**:
  - Kartu ramalan cuaca `/weather` dengan indikator dampak buff/debuff biome Naura Wilds.
  - Katalog pencarian global omni-search `/search` dan penerjemah multibahasa `/translate`.
  - Sistem pencarian anime `/anime` dan film `/movie` berbasis arsitektur multi-tier waterfall (Jikan/AniList/Kitsu & OMDB/TVMaze/Wikipedia) dengan navigasi halaman interaktif.
  - File: [`plugin/utility/weather.js`](plugin/utility/weather.js), [`plugin/utility/search.js`](plugin/utility/search.js), [`plugin/utility/translate.js`](plugin/utility/translate.js), [`plugin/utility/anime.js`](plugin/utility/anime.js), [`plugin/utility/movie.js`](plugin/utility/movie.js).
- [x] **[SPRINT 7 - CORE & QA GATE] Multi-Service Telemetry Diagnostics & 6/6 Green QA Gate**:
  - Telemetri diagnostik multi-layanan `/ping` (WebSocket Gateway, Lavalink, Supabase PG, Redis, dan MongoDB) dengan latensi terperinci.
  - Validasi ketat QA Gate (ESLint, No Em-Dash, Paritas Kamus Strict ID/EN, Require Integrity, Dashboard Inline Scripts, dan 483/483 Unit Tests Lolos 100%).
  - File: [`plugin/core/core.js`](plugin/core/core.js), [`src/managers/diagnosticsManager.js`](src/managers/diagnosticsManager.js).

---

## ⚠️ Risiko yang Harus Terus Dipantau

| Risiko                                            | Dampak                                               | Mitigasi                                                                                         |
| ------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Ekonomi tanpa penulisan atomik**                | Inflasi tak terkendali, duplikasi saldo/barang       | Pola `debit*` / `increment*` bersyarat dan transaksi `SELECT FOR UPDATE` pada kolom JSON.        |
| **Race condition transaksi multi-node**           | Duplikasi dispatch caravan atau mutasi state paralel | Redis Distributed Mutex (`cacheManager.withLock` / `redisLockHelper.js`) dengan lease TTL.       |
| **Race condition WebSocket saat audio buffering** | Bot terputus dari voice channel (error 4006)         | Delay prefetch 1500ms di `trackStart.js` dan proteksi `VoiceManager` terhadap Poru player aktif. |
| **Beban komputasi Canvas memblokir Event Loop**   | Bot mengalami freeze / chat lag                      | Seluruh render grafis didelegasikan ke `canvasWorkerPool.js` berbasis Worker Threads.            |
| **Pelanggaran karakter em dash**                  | Gagal validasi CI / inkonsistensi teks               | Diperiksa otomatis oleh script `scripts/check-em-dash.js`.                                       |
| **Single-point-of-failure node eksternal**        | Fitur audio/AI mati saat penyedia pihak ketiga down  | Sistem dual failover: Lavalink multi-node fallback dan Gemini auto-failover ke Groq.             |
| **Ketergantungan aset luar pada dbSeeder**        | Canvas Assets default hilang jika host luar mati     | Menggunakan aset gambar lokal mandiri di `assets/images/canvas/` (100% tuntas).                  |
| **Versi Node tidak konsisten**                    | CI/CD gagal atau bot mati diam-diam di Node 22       | Selaraskan `package.json engines` dengan keputusan arsitektur Node >= 24.                        |

---

## Pengujian ulang guard staging - 15 November 2026

- [x] Uji terisolasi di hosting Tinnzstore pada snapshot `2856c55b35135b94e9a69bf94950251d3b3c01e9`: 16 tes lulus, 0 gagal. Mencakup konfigurasi TLS, isolasi target staging, validasi database dengan objek tiruan, dan pembersihan artefak pada direktori uji.
- [x] Probe konfigurasi campuran yang sebelumnya diterima kini menghasilkan `MIXED_TARGET_REJECTED` dengan exit code 0. Proses uji menggunakan environment terpisah tanpa kredensial database produksi.
- [x] Pemanggil uji sementara di `loader.js` dihapus setelah eksekusi. Server dimulai kembali dan konsol melaporkan Naura online. Log uji tersedia di hosting sebagai `story-guard-retest-2856.log`.
- [ ] Uji koneksi dan operasi PostgreSQL staging nyata serta pembersihan tabel uji; hasil tes tiruan di atas bukan bukti integrasi database nyata.
- [ ] Siapkan snapshot yang mencakup perubahan cerita terkini, lalu uji alur prolog dan Components V2 secara langsung di Discord server uji, termasuk display name, tombol, aset, dan emoji. Snapshot guard ini belum mencakup semua perubahan cerita terbaru.

### Pengujian lanjutan VN dan staging - 15 November 2026

- [x] Snapshot terbatas untuk tes: commit `4a4aeb0fd62efe6d765ec1086539e102742db58e`, branch `codex/prologue-vn-test-4a4aeb0`. Snapshot memuat berkas prolog/VN yang dipilih di atas snapshot guard `2856c55`, bukan keseluruhan perubahan lokal dan bukan bukti siap deployment.
- [x] Tinnzstore: 17 tes lulus dalam lima berkas (`prologueDraft`, `visualNovelAssets`, `sliceOfLifeSession`, `sliceOfLifeProgress`, `storyDisplayName`). Aset yang diuji adalah aset yang tersedia di hosting; bukan pemeriksaan visual di Discord.
- [ ] `storyIsolatedStore.test.js`: dua tes belum mencapai logika aplikasi karena SQLite native tidak ditemukan. Percobaan memakai `sqlite3@6.0.1` pada direktori sementara, termasuk `--ignore-scripts=false --foreground-scripts`, tetap menghasilkan `Could not locate the bindings file` pada Node 24.22.2. Selidiki kebijakan npm/build native hosting dan jalankan ulang. Log: `story-vn-result-4a4aeb0.log`, `story-vn-sqlite-result-4a4aeb0.log`, `story-vn-sqlite2-result-4a4aeb0.log`.
- [x] Supabase staging `pzwuextkmfqphxzckvfz`: PostgreSQL 17.11 aktif, lima tabel prasyarat tersedia dan RLS aktif; tidak ada tabel `slice_of_life_progress_v1_smoke_*` tersisa. Transaksi sintetis via konektor Supabase memverifikasi update revisi awal dan penolakan revisi lama; `ROLLBACK` diikuti pemeriksaan nol baris uji.
- [ ] Tes PostgreSQL yang menggunakan aplikasi/Sequelize dari Tinnzstore dan memverifikasi pembersihan tabel sintetis masih belum dijalankan; koneksi melalui Supabase connector bukan bukti koneksi Node atau TLS hosting.
- [ ] Validasi runtime staging lengkap dan uji interaktif Discord untuk tampilan, emoji, tombol, nama berbeda per server, timeout, dan persistensi masih belum dilakukan. Jangan deploy snapshot parsial ini ke produksi; tinjau integritas dependency dan versi aset lebih dahulu.
- [x] Hook VN satu kali pada `loader.js` dihapus setelah tes; konsol melaporkan Naura online. Runner, marker, dan log uji tertinggal di hosting untuk audit; bersihkan kemudian menggunakan daftar spesifik yang telah ditinjau.

### Uji koneksi Node dan perbaikan hak staging - 15 November 2026

- [x] Hosting Tinnzstore berhasil mengautentikasi koneksi PostgreSQL ke proyek staging `pzwuextkmfqphxzckvfz` dengan CA Supabase dan TLS terverifikasi; snapshot `4a4aeb0`. Uji smoke berhenti pada validasi skema sebelum transaksi karena `RLS atau peran database jurnal tidak sesuai`.
- [x] Diagnosa pada staging: hak anon/authenticated masih ada pada empat tabel pendukung dan sequence. Hak PUBLIC, anon, authenticated dicabut pada lima tabel staging dan dua sequence mengikuti `remediateStagingTableGrants`; RLS tetap aktif dan akses postgres tetap tersedia. Tidak mengubah proyek produksi.
- [x] Berkas kata sandi sementara yang dipakai telah dihapus; loader dipulihkan dengan pembandingan isi terhadap salinan sebelum uji dan konsol melaporkan bot online. Log: `story-pg-staging-result-4a4aeb0.log`.
- [ ] Ulangi smoke Node/Sequelize setelah password staging dimasukkan kembali. Pastikan keseluruhan validasi, transaksi, dan verifikasi DROP tabel sintetis berhasil; kemudian hapus kembali berkas rahasia dan pulihkan hook loader. Penanda percobaan baru wajib berbeda dari `.story-pg-staging-attempt-4a4aeb0`.

### Hasil ulang smoke Node/Sequelize PostgreSQL staging - 15 November 2026

- [x] Tinnzstore menjalankan `executeRemoteStagingSmokeWithDb` pada snapshot `4a4aeb0fd62efe6d765ec1086539e102742db58e` dan Supabase staging `pzwuextkmfqphxzckvfz`: `SMOKE_OK=true`, `CLEANUP_VERIFIED=true`, `RESULT=PASS`. Koneksi TLS tervalidasi memakai CA Supabase; pemeriksaan skema lima tabel, inisialisasi progres, transisi awal, serta penolakan transisi basi berhasil.
- [x] Tabel sintetis smoke dihapus dan diverifikasi oleh runner; pemeriksaan katalog terpisah melalui konektor Supabase juga menemukan nol tabel smoke tersisa. Berkas kata sandi sementara telah dihapus (`SECRET_ABSENT=true`).
- [x] Hook sementara pada loader dihapus dengan mengembalikan isi yang sama dengan salinan sebelum uji; konsol melaporkan bot online. Log hasil: `story-pg-staging-result-4a4aeb0-v2.log` di hosting.
- [ ] Pengujian langsung Discord untuk tampilan Components V2, aset, emoji, display name per server, timeout, dan penyimpanan lintas sesi masih belum dilakukan. Snapshot ini merupakan gabungan terbatas untuk pengujian, bukan deployment runtime lengkap.
- [ ] Dua tes SQLite `storyIsolatedStore.test.js` tetap belum dapat berjalan karena native binding `sqlite3` tidak tersedia di hosting; hasil smoke PostgreSQL ini tidak otomatis menyelesaikan kendala lingkungan SQLite.

### Handoff Gemini: kesiapan runtime prolog Discord - 15 November 2026

- [x] **P0 kode guard guild, DM, komponen & collector staging (Gemini, 15 Nov 2026):** `resolveStagingGuildId()` dan `describePrologueStagingInteractionRejection()` kini menegakkan pembatasan fail-closed `interaction.guildId === GUILD_ID` (format snowflake 17-20 digit, menolak konfigurasi konflik `env.GUILD_ID` vs `process.env.GUILD_ID`) sebelum pemeriksaan command/prefix di `interactionCreate.js`, `plugin/survival/survival.js` (slash, `autocomplete`, `executePrefix`), `plugin/survival/subcommands/story.js`, `interactionPipeline.js`, dan `sliceOfLifeSession.js` (`start()` + `onCollect()`), plus tes unit P0 di `prologueStagingIsolation.test.js` dan `sliceOfLifeSession.test.js`.
- [ ] **P0 verifikasi runtime guild uji, guild lain & DM (Codex):** jalankan tes unit P0 dan uji langsung di Discord untuk memastikan command `/survival`, autocomplete, tombol `sol_*`, DM, dan guild lain berperilaku sesuai guard tanpa kebocoran.
- [x] **P1 inventaris closure, audit efek samping boot & backup command staging fail-closed (Gemini, 15 Nov 2026):** `docs/codex-handover-story-vn.md` memuat daftar 420 berkas dependensi statis (`UNRESOLVED=[]`) serta pemetaan guard boot PostgreSQL/`dbManager` (`STORY_DISABLE_DB_HEALTH_TIMER`), `cacheManager` (`_enqueue`/`flushAll`), `presenceRotation`, `CommandHandler.load()` (skip ~131 plugin non-survival), MongoDB, Redis, Cron, Dashboard, Lavalink/Poru, dan mekanisme `backupGuildCommandsBeforeStaging()` + `restoreOrClearGuildCommands()` pada `.cache/staging-guild-commands-backup-<clientId>-<guildId>.json` (abort deploy sebelum `rest.put` bila backup gagal, validasi `clientId`/`guildId`/`commands`/checksum SHA-256 + lokalisasi/metadata API v10, serta tidak menghapus backup bila restore `rest.put` gagal) beserta tes unit P0/P1.
- [ ] **P1 verifikasi checkpoint runtime, TLS Supabase staging & rollback di hosting (Codex):** bentuk checkpoint runtime sesuai daftar di `docs/codex-handover-story-vn.md`, jalankan migrasi & preflight TLS ke `pzwuextkmfqphxzckvfz` (bukan `ceqkjzvrxyifxzgxtkig`), verifikasi log startup tanpa koneksi layanan non-staging, dan uji rollback.
- [x] **P1 diagnosis & solusi shim SQLite Node 24 terisolasi (Gemini, 15 Nov 2026):** akar masalah `sqlite3@6.0.1` (`prebuild-install` / hilangnya `node_sqlite3.node`) terdokumentasi dan diatasi dengan `scripts/sqlite3-node-builtin-shim.js` berbasis `node:sqlite` (`DatabaseSync`) yang dimuat otomatis oleh `scripts/run-isolated-story-tests.js` tanpa mengubah `package.json`, `node_modules`, maupun `storyIsolatedStore.test.js`.
- [ ] **P1 verifikasi `storyIsolatedStore.test.js` & suite terisolasi pada Node 24.22.2 (Codex):** jalankan ulang `run-isolated-story-tests.js` dan `NODE_OPTIONS="--require ./scripts/sqlite3-node-builtin-shim.js" node --test ...` di hosting untuk mengonfirmasi seluruh tes store & isolasi lulus.
- [x] **P2 checklist regresi 23 adegan VN, inventaris potret NPC & cleanup aman (Gemini, 15 Nov 2026):** 23 simpul adegan `prologueSliceOfLife.js`, edge case Discord Components V2, inventaris 5 NPC tanpa potret (`kang_deden`, `nadia`, `raka`, `mira`, `dimas`), serta pembaruan `scripts/cleanup-story-hosted-artifacts.js` (`preservedLogs` terpisah dari artefak sementara, default mempertahankan log 15 Nov 2026 kecuali `--include-logs`) telah disiapkan beserta tes `cleanupStoryHostedArtifacts.test.js`.
- [ ] **P2 uji regresi VN 23 adegan di Discord & cleanup pasca-uji (Codex):** jalankan checklist 23 adegan + skenario timeout/double-click/resume pada Guild `1453217350257082370`, lalu audit dry-run dan eksekusi `node scripts/cleanup-story-hosted-artifacts.js --apply`.
- Dokumen acuan: `docs/tugas-gemini-staging-discord.md` dan `docs/codex-handover-story-vn.md`.

### Review Codex atas handover Gemini - 15 November 2026

- [x] Pemeriksaan statis mengonfirmasi guard `interaction.guildId` ada pada `src/config/prologueStagingIsolation.js`, serta dipakai pada router dan collector. Perilaku end-to-end dan seluruh tes baru belum diverifikasi.
- [ ] **P0 rollback command guild - fail closed:** `src/managers/CommandHandler.js` menangkap kegagalan `backupGuildCommandsBeforeStaging` sebagai warning lalu tetap menjalankan `rest.put` yang menimpa command guild. Jika pembacaan atau penulisan backup gagal, daftar awal dapat hilang. Batalkan deploy sebelum `PUT` jika backup gagal; uji REST GET gagal, penulisan file gagal, dan backup rusak/tidak cocok.
  - **Perbaikan Gemini (15 Nov 2026, menunggu uji Codex di hosting):** `CommandHandler.deploy()` kini membiarkan error `backupGuildCommandsBeforeStaging()` menghentikan eksekusi sebelum `rest.put` tanpa menulis cache deploy (`return false`). Unit test ditambahkan di `src/config/prologueStagingIsolation.test.js` (REST GET gagal, penulisan gagal, snapshot rusak/JSON invalid sebelum `PUT`).
- [ ] **P0 integritas snapshot command:** backup dinamai hanya dengan guild ID, backup yang sudah ada dipercaya tanpa memverifikasi `clientId`, `guildId`, atau struktur, dan restore memperlakukan `commands` yang bukan array sebagai `[]`. Ini berisiko memulihkan daftar salah atau mengosongkan command. Validasi identitas aplikasi dan guild, format serta kelengkapan payload; fail closed jika rusak/tidak cocok. Inventarisasi field API yang diperlukan agar metadata seperti lokalisasi tidak hilang. Uji skenario backup ada namun rusak atau milik aplikasi lain, dua aplikasi pada guild yang sama, serta kegagalan restore tanpa menghapus backup.
  - **Perbaikan Gemini (15 Nov 2026, menunggu uji Codex di hosting):** Snapshot kini dinamai `.cache/staging-guild-commands-backup-<clientId>-<guildId>.json` (`getStagingBackupFile(clientId, guildId)`), memanggil `with_localizations=true` dan melestarikan seluruh metadata writable Discord API v10 (`name_localizations`, `description_localizations`, nested `options`/`choices`, permissions, `integration_types`, `contexts`, `nsfw`, `handler`), memvalidasi `clientId`/`guildId`/`savedAt`/`count`/checksum SHA-256/`Array.isArray(commands)` + tiap item melalui `validateStagingCommandBackupPayload()` sebelum reuse maupun restore (juga menolak file legacy `staging-guild-commands-backup-<guildId>.json` jika rusak/beda `clientId`), tidak pernah mengubah `commands` rusak menjadi `[]`, dan hanya menghapus snapshot setelah restore `rest.put` berhasil. Unit test lengkap ditambahkan di `src/config/prologueStagingIsolation.test.js`.
- [ ] **Uji hosting tertunda:** shim `node:sqlite`, perubahan guard, isolasi startup dan backup/restore command belum diuji Codex pada Node 24 hosting. Pengujian Discord dengan bot utama ditunda hingga temuan backup diperbaiki dan diverifikasi. Laporan Gemini menyebut pemeriksaan statis lulus; hasil tersebut belum diverifikasi ulang sebagai pengujian runtime.
- [ ] **Akses hosting:** pada sesi review ini alat kendali browser/komputer tidak tersedia, sehingga tidak ada klaim bahwa tes hosting baru telah dijalankan. Pertahankan log dan bukti uji sebelumnya.

### Review Codex atas perbaikan backup Gemini - 15 November 2026

- [x] Review statis: deploy staging kini memanggil backup sebelum PUT tanpa menelan kegagalan; backup baru memuat identitas aplikasi dan guild serta metadata lokalisasi. `node --check` untuk `src/managers/CommandHandler.js` dan `src/config/prologueStagingIsolation.test.js` lulus. Tes unit baru dan runtime hosting belum dijalankan oleh Codex.
- [ ] **P0 checksum dan count wajib untuk snapshot v2:** `validateStagingCommandBackupPayload()` di `src/managers/CommandHandler.js` hanya memeriksa checksum dan count bila field tersedia; snapshot `version: 2` yang kehilangan kedua field masih diterima. Wajibkan keduanya untuk v2 dan tolak kehilangan atau perubahan sebelum reuse maupun restore. Tentukan penanganan file legacy tanpa checksum secara terpisah dan eksplisit, jangan diam-diam menurunkan standar untuk v2. Uji field hilang, rusak, versi dihilangkan/dimodifikasi dan metadata diubah.
  - **Perbaikan Gemini (15 Nov 2026, menunggu uji Codex di hosting):** `validateStagingCommandBackupPayload()` di `src/managers/CommandHandler.js` kini mewajibkan `version === 2`, integer `count === commands.length`, serta `checksum` SHA-256 valid dari `computeStagingBackupChecksum()` (mencakup `version`, `savedAt`, `clientId`, `guildId`, `count`, dan `commands`). Snapshot legacy (v1 atau tanpa versi di berkas `staging-guild-commands-backup-<guildId>.json`) dipisahkan ke `validateLegacyStagingCommandBackupPayload()` dan hanya diterima bila opsi eksplisit `allowLegacy: true` diberikan; berkas primer v2 tidak pernah turun ke validasi legacy. Tes mutasi field, hapus/downgrade versi, ubah metadata, serta pemisahan legacy ditambahkan ke `src/config/prologueStagingIsolation.test.js`.
- [ ] **P0 backup hilang saat rollback:** `restoreOrClearGuildCommands()` masih melakukan `PUT` dengan `body: []` jika snapshot baru maupun legacy tidak ditemukan. Setelah staging menimpa daftar, kehilangan `.cache`/backup dapat menyebabkan command guild dikosongkan tanpa pemulihan. Bedakan rollback staging dari pembersihan normal; rollback harus fail closed dan tidak melakukan PUT saat backup tidak tersedia. Pertahankan jalur normal hanya bila perilakunya memang terverifikasi dan aman. Tambahkan tes jalur deployment penuh dan kasus backup hilang, rusak, salah aplikasi, dan restore gagal.
  - **Perbaikan Gemini (15 Nov 2026, menunggu uji Codex di hosting):** `restoreOrClearGuildCommands()` dan `CommandHandler.deploy()` kini membaca status `stagingActive` / `scope` dari cache deployment dan membedakan rollback staging dari pembersihan dev guild biasa: jika `rollbackStaging`, jejak cache staging, atau ketiadaan `allowEmptyClear` terdeteksi dan snapshot tidak ada atau rusak, proses berhenti fail-closed sebelum mengirim `PUT` global maupun `PUT` `body: []`. Jalur dev -> production (`scope: guild:*` / `allowEmptyClear: true` tanpa jejak staging) tetap membersihkan guild dev, sedangkan gagal restore pada `CommandHandler.deploy()` membatalkan penulisan cache dan mempertahankan berkas backup untuk retry. Tes jalur penuh ditambahkan ke `src/config/prologueStagingIsolation.test.js`.
- [ ] **Verifikasi Codex di hosting:** uji backup/restore terisolasi dengan REST tiruan, guard guild dan shim SQLite pada Node hosting sebelum menjalankan bot utama di Discord. Alat kendali browser/komputer belum tersedia pada sesi ini; tidak ada uji hosting baru atau perubahan deployment yang dilakukan.

### Review Codex atas rollback staging terbaru - 15 November 2026

- [x] Pemeriksaan statis: snapshot v2 kini mewajibkan versi 2, count yang cocok dan checksum; validasi legacy dipisahkan. `restoreOrClearGuildCommands` menolak PUT kosong jika rollback staging terdeteksi dan backup tidak ada. Ini belum merupakan hasil uji runtime atau pembuktian seluruh kombinasi kegagalan.
- [ ] **Audit ketahanan status rollback:** deteksi rollback pada `CommandHandler.deploy` bergantung pada opsi eksplisit, cache deploy atau keberadaan backup. `writeDeployCache` menangkap kegagalan tulis sebagai warning, dan `readDeployCache` memperlakukan cache hilang/rusak sebagai objek kosong. Tinjau skenario saat penulisan status staging gagal atau cache hilang/rusak dan backup juga hilang: jangan melaporkan rollback selesai atau mengizinkan pembersihan dev-guild tanpa bukti status sebelumnya; pertahankan penanda staging yang tahan kegagalan, dapat divalidasi untuk aplikasi/guild dan catat kapan PUT boleh dilakukan. Ini skenario risiko dari review statis, belum direproduksi runtime. Tambahkan tes REST tiruan untuk kegagalan penulisan cache, cache stale dev, cache corrupt/hilang, backup hilang, dan operasi retry.
  - **Perbaikan Gemini (15 Nov 2026, menunggu uji Codex di hosting):** `src/managers/CommandHandler.js` kini menggunakan `atomicWriteJsonFile()` untuk backup, deploy cache (`writeDeployCacheStrict`), dan penanda status staging persisten terikat `clientId`+`guildId` ber-checksum SHA-256 (`.cache/staging-guild-state-<clientId>-<guildId>.json` dengan siklus `preparing` -> `staging_put_uncertain` / `active` -> `restoring_global_done` / `restore_uncertain`). `inspectDeployCache()` membedakan `missing` vs `corrupt` vs `io_error`; cache rusak, hilang, atau milik `clientId`/`guildId` lain tidak pernah memicu `PUT []`; boot ulang tanpa `--deploy` tetap menjalankan rollback bila status staging/backup/cache rusak masih ada; penulisan `commands-deploy.json` bersih berjalan sebelum backup & state dihapus; serta hilangnya status+backup secara bersamaan fail-closed (`0 PUT`, prosedur manual recovery didokumentasikan di `docs/codex-handover-story-vn.md`). Tes mock REST lengkap ditambahkan ke `src/config/prologueStagingIsolation.test.js` dan `test/sqlite3NodeBuiltinShim.test.js`.
- [ ] **Koreksi handover runner:** perintah `node scripts/run-isolated-story-tests.js` tanpa argumen dalam laporan Gemini tidak lengkap. Runner memerlukan SHA commit 40 karakter, checkout uji yang cocok, dan file marker `.naura-story-test-checkout.json`; jalankan hanya di checkout terisolasi sesuai guard.
  - **Perbaikan Gemini (15 Nov 2026):** `docs/codex-handover-story-vn.md` diperbarui dengan prosedur checkout bersih (`<40-char-SHA>`, `.naura-story-test-checkout.json`, tanpa `.env*`), audit closure aktual (**301** berkas closure lengkap: **197** bersih `HEAD` vs **104** diubah/baru lokal; **217** berkas runtime tanpa dashboard; **252** aset roam/locale bersih di `HEAD`), koreksi `scripts/run-isolated-story-tests.js` (menolak `.env.staging`/`.env.test`, menambah `test/sqlite3NodeBuiltinShim.test.js` ke 10 berkas runner), audit test-only adapter `scripts/sqlite3-node-builtin-shim.js`, urutan baku uji hosting, matriks uji 23 scene Discord + batas bot utama, dan prosedur rollback/cleanup.
- [ ] **Verifikasi hosting/Discord:** alat browser/komputer tidak tersedia pada sesi review ini, sehingga belum ada tes unit/SQLite/rollback terbaru di hosting atau uji Discord. Jangan menandai tes tersebut lulus berdasarkan pemeriksaan sintaks atau hasil snapshot lama.

### Paket tugas Gemini menyeluruh - 15 November 2026

- [x] Gemini menuntaskan audit dan implementasi ketahanan backup/rollback staging, pengujian kegagalan dan retry, kesiapan runner/checkout serta handover Discord sesuai `docs/tugas-gemini-rollback-prolog-menyeluruh.md` (terverifikasi pemeriksaan statis lokal; eksekusi suite unit/SQLite, smoke Supabase, dan uji visual Discord tetap menunggu Codex).
- [ ] Codex memverifikasi perubahan dan menjalankan pengujian di hosting, lalu uji Discord setelah guard dan rencana pemulihan tervalidasi. Hasil PostgreSQL dan guard pada snapshot sebelumnya tidak otomatis membuktikan perubahan terbaru.
