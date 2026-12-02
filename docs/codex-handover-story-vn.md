# Paket Serah Terima Pengujian Hosting & Staging: Slice of Life Story & VN Engine

**Tanggal:** 15 November 2026  
**Penyusun:** Gemini  
**Penerima Tugas Pengujian:** Codex  
**Target Lingkungan Pengujian:** Hosting Tinnzstore (`Node v24.22.2`) & Supabase Staging (`pzwuextkmfqphxzckvfz`)  
**Server Discord Uji:** Guild ID `1453217350257082370`  
**Status Implementasi:** Ketahanan penuh backup/staging-state/rollback `CommandHandler`, pengujian mock REST (cache write failure, corrupt/missing/stale dev-guild, uncertain network, retry tanpa `--deploy`, `load(true)` staging), audit & unit test adapter uji SQLite (`test/sqlite3NodeBuiltinShim.test.js`), serta dokumentasi handover selesai di repositori lokal (terverifikasi pemeriksaan statis ringan); pengujian runtime suite, SQLite hosting, smoke Supabase, dan uji visual Discord menunggu eksekusi Codex.

---

## 1. Ringkasan Eksekutif

Dokumen ini merupakan panduan lengkap serah terima (handover package) bagi Codex untuk melanjutkan pengujian runtime, validasi staging, pengujian interaktif Discord, serta pembersihan artefak pada infrastruktur hosting.

Sesuai arahan pemilik proyek:

1. Semua implementasi kode dan penulisan konten naratif telah diselesaikan oleh Gemini di repositori lokal.
2. Pengujian berat yang membebani laptop dialihkan sepenuhnya ke hosting untuk dieksekusi oleh Codex.
3. Lingkungan lokal hanya menjalankan verifikasi statis dan sintaks ringan (`node -c`, `check-em-dash.js`, `test:requires`).

### Cakupan Milestone yang Diserahkan

- **Milestone 1 (Master Story Bible 53 NPC & Alur Naratif):**
  - Inventaris terstruktur 53 NPC (49 NPC lama + 4 NPC baru: Nadia, Raka, Mira, Dimas) berlatar _realistic slice of life_ tanpa sihir/fantasi di `docs/alur-naratif-naura-draft.md`.
  - Distribusi regional seimbang: Sukamaju (16), Pesisir (8), Kota Pratama (16), Pegunungan (7), Hutan & Perkebunan (6) = 53 total.
  - Tepat 3 contoh dialog terstruktur per karakter (rutinitas, batasan pribadi, kedekatan emosional) = 159 dialog kanonik.
  - Alur cerita 6 bab + prolog, contoh adegan Visual Novel konkret per bab, dan 9 kartu dialog lintas karakter.
  - Disambiguasi identitas tegas: Raden (`gargoyle_malakor`, keamanan kargo terminal) vs Bram (`raden_bram`, koordinator jalur hutan).
  - Disambiguasi usia & etika: Siti (`siti`, anak SD usia 10 tahun, teman sekolah Budi, nol romansa) vs Mbak Siti (`mbak_siti`, penjual jamu dewasa).
  - Pembedaan eksplisit antara status Kanonik/Otoritatif vs Usulan Kreatif yang menunggu keputusan pemilik (utilitas Berlian Adisha BA, format festival Bab 5, penyesuaian toponimi Khul'Khas dan Dha Mhai).

- **Milestone 2 (Fondasi Visual Novel Engine & Discord Components V2):**
  - Keterbacaan dialog: `showNameBox: true` aktif secara default pada `sliceOfLifeSession.js`, menampilkan header pembicara terstruktur (`**Speaker:**\n> Text`) melalui `visualNovelRenderer.js`.
  - Siklus hidup timeout kolektor: saat timeout 180 detik, `buildTimedOutEditPayload()` memakai `disableComponents()` dari `NauraContainerBuilder.js` untuk menonaktifkan tombol secara rekursif di dalam container Components V2 (`type: 17`, `disabled: true`), mempertahankan `flags: MessageFlags.IsComponentsV2` serta lampiran gambar yang sudah ada, dan menambahkan catatan cara melanjutkan via `/survival profile story`.
  - Perlindungan lampiran & sanitasi payload: helper `finalizePayload()` di `sliceOfLifeSession.js` menerapkan `allowedMentions: { parse: [] }` dan membersihkan `attachments: []` saat tidak ada `files` pada `start()`, `show()`, `buildError`, serta `buildComplete` agar gambar adegan sebelumnya tidak tertinggal pada layar error/selesai.
  - Resolusi aset visual: pemetaan `CHARACTER_ALIASES` (`kades_tirto` -> `pak_kades_tirto`, `luna_gacha` -> `luna`, `boris_es` -> `boris`, `fatimah_salju` -> `fatimah`, `pandai_es_tarek` -> `tarek`, `doro_penyelam` -> `doro`), dukungan ekstensi `.jpeg`/`.jpg` untuk aset di `assets/survival/characters/`, serta fallback ekspresi Naura ke `assets/Naura_Expression/`.
  - Proteksi batasan tombol & interaksi Discord: pembagian pilihan adegan (_chunking_) maksimal 5 tombol per `ActionRowBuilder` dan balasan penolakan tombol tidak valid memakai `MessageFlags.Ephemeral` (bukan `flags: 64` mentah).
  - Persistensi atomik & aman: modul `storyIsolatedStore.js` dengan penguncian revisi optimistik (`revision: current.revision + 1`), penanganan parsing JSON fleksibel untuk SQLite dan PostgreSQL, penanganan error transisi defensif, serta integrasi rute slash command `/survival profile story`.

- **Milestone 3 (Paket Serah Terima & Dokumentasi Roadmap):**
  - Penyusunan dokumen serah terima ini (`docs/codex-handover-story-vn.md`).
  - Pembaruan menyeluruh `TODO.md` yang mencerminkan status terkini implementasi vs pengujian.
  - Verifikasi kepatuhan zero em dash (`\u2014`) pada seluruh dokumen dan kode.

---

## 2. Inventaris Berkas dan Perubahan

Tabel berikut merangkum seluruh berkas yang dibuat, dimodifikasi, dan diverifikasi dalam rangkaian pengerjaan ini:

| Berkas                                                 | Status              | Komponen / Peran                     | Ringkasan Perubahan                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------ | ------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/alur-naratif-naura-draft.md`                     | Dibuat / Diperbarui | Master Story Bible 53 NPC            | Single Source of Truth naratif 53 NPC, kuota regional 16/8/16/7/6, 159 dialog, alur 6 bab, kartu dialog, status kanonik vs usulan.                                                                                                                                                                                                                                                                                                                                                             |
| `docs/survival-slice-of-life-story.md`                 | Diperbarui          | Dokumentasi Story Lama               | Penyelarasan header referensi ke Master Story Bible dan perbaruan ID NPC baru (`dimas`, `nadia`, `raka`, `mira`).                                                                                                                                                                                                                                                                                                                                                                              |
| `src/survival/engines/sliceOfLifeSession.js`           | Diperbarui          | Sesi Interaktif VN                   | Mengaktifkan `showNameBox: true`, helper `finalizePayload()` untuk `allowedMentions` dan `attachments`, penonaktifan rekursif Components V2 via `disableComponents()` + `MessageFlags.IsComponentsV2` + `TIMEOUT_NOTICE` saat timeout 180s, serta `MessageFlags.Ephemeral`.                                                                                                                                                                                                                    |
| `src/survival/engines/visualNovelRenderer.js`          | Diperbarui          | Renderer Components V2               | Memperluas `CHARACTER_ALIASES` (`kades_tirto`, `luna_gacha`, `boris_es`, `fatimah_salju`, `pandai_es_tarek`, `doro_penyelam`), fallback `.jpeg`/`.jpg` di `assets/survival/characters/`, fallback ekspresi Naura ke `assets/Naura_Expression/`, dan chunking tombol per 5 item.                                                                                                                                                                                                                |
| `src/survival/engines/storyIsolatedStore.js`           | Diperbarui          | Adapter Persistensi Atomik           | Menambahkan helper `parseChoices` untuk parsing aman objek/string JSON, mempertahankan penguncian versi optimistik (`revision + 1`).                                                                                                                                                                                                                                                                                                                                                           |
| `src/survival/data/storyDrafts/prologueSliceOfLife.js` | Diverifikasi        | Naskah Prolog                        | 23 simpul adegan (node) dalam 5 babak prolog slice of life realistis dari `start` hingga `finish`.                                                                                                                                                                                                                                                                                                                                                                                             |
| `plugin/survival/subcommands/story.js`                 | Diverifikasi        | Router Slash Command                 | Rute `/survival profile story` memanggil `sliceSession.start(interaction)` secara terisolasi.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/config/prologueStagingIsolation.js`               | Diperbarui (P0)     | Guard Isolasi Staging & Guild        | Mengunci target runtime ke Supabase staging `pzwuextkmfqphxzckvfz`, menolak target campuran (`MIXED_TARGET_REJECTED`), serta menambah `resolveStagingGuildId` + `describePrologueStagingInteractionRejection` agar seluruh interaksi slash, autocomplete, dan komponen fail-closed hanya untuk `GUILD_ID` uji.                                                                                                                                                                                 |
| `src/events/interactionCreate.js`                      | Diperbarui (P0)     | Router Event Interaksi               | Menolak slash, komponen, modal, dan autocomplete (`[]`) dari guild lain, DM, atau config `GUILD_ID` invalid secara defensif sebelum routing.                                                                                                                                                                                                                                                                                                                                                   |
| `plugin/survival/survival.js`                          | Diperbarui (P0)     | Router Command Survival              | Menjaga `execute`, `autocomplete` (`[]`), dan memblokir `executePrefix` saat `PROLOGUE_STAGING_MODE=true`.                                                                                                                                                                                                                                                                                                                                                                                     |
| `plugin/survival/subcommands/story.js`                 | Diperbarui (P0)     | Subcommand `/survival profile story` | Menambah guard `isAllowedPrologueStagingInteraction` di awal `execute` sebelum `sliceSession.start(interaction)`.                                                                                                                                                                                                                                                                                                                                                                              |
| `src/utils/interactionPipeline.js`                     | Diperbarui (P0)     | Collector Terkelola                  | Menambah penjagaan `isAllowedPrologueStagingInteraction` dan konsistensi `guildId` di `createManagedCollector` sebelum callback `onCollect`.                                                                                                                                                                                                                                                                                                                                                   |
| `src/survival/engines/sliceOfLifeSession.js`           | Diperbarui (P0/P2)  | Sesi Interaktif VN                   | Guard `isAllowedPrologueStagingInteraction` pada `start()` dan `onCollect`, `showNameBox: true`, helper `finalizePayload()`, `disableComponents()` + `MessageFlags.IsComponentsV2` + `TIMEOUT_NOTICE` saat timeout 180s, dan bitmask `toEphemeralPayload`.                                                                                                                                                                                                                                     |
| `src/managers/CommandHandler.js`                       | Diperbarui (P0/P1)  | Loader & Deployer Command            | Memuat & men-deploy hanya `/survival` saat `PROLOGUE_STAGING_MODE=true`; mengunci snapshot v2 (wajib `version: 2`, `count`, `checksum` SHA-256 via `computeStagingBackupChecksum()`, identitas `clientId`/`guildId`, dan lokalisasi API v10), memisahkan jalur `validateLegacyStagingCommandBackupPayload()` (`allowLegacy: true`), menambah penanda status staging persisten atomik (`.cache/staging-guild-state-<clientId>-<guildId>.json` ber-checksum), membedakan `inspectDeployCache()` (`missing` vs `corrupt` vs `io_error`), menolak dev-guild cleanup untuk `clientId`/`guildId` berbeda atau cache rusak, melewati short-circuit `signature` jika penanda/backup/cache rusak masih aktif, serta menunda hapus backup sampai `writeDeployCacheStrict()` selesai. |
| `src/events/ready/presenceRotation.js`                 | Diperbarui (P1)     | Handler Ready Presence               | Menetapkan presence statis ringan saat `PROLOGUE_STAGING_MODE=true` dan langsung kembali tanpa query `GuildSettings`/`UserProfile`, timer interval, atau probe `musicManager.poru`.                                                                                                                                                                                                                                                                                                            |
| `src/managers/dbManager.js`                            | Diperbarui (P1)     | Manajer Koneksi SQL                  | Melewati pembuatan `healthCheckTimer` saat import bila `NODE_ENV=test` / `STORY_DISABLE_DB_HEALTH_TIMER=true`, serta mengekspor `stopDatabaseHealthCheck()`.                                                                                                                                                                                                                                                                                                                                   |
| `src/managers/cacheManager.js`                         | Diperbarui (P1)     | Layer Write-Behind Cache             | Memblokir `_enqueue` dan `flushAll` saat `PROLOGUE_STAGING_MODE=true` agar antrean write-behind produksi tidak aktif di staging.                                                                                                                                                                                                                                                                                                                                                               |
| `scripts/sqlite3-node-builtin-shim.js`                 | Diperbarui (P1)     | Test-Only Adapter SQLite Node 24     | Adapter khusus pengujian (dilarang untuk produksi) berbasis `node:sqlite` (`DatabaseSync`) yang aktif hanya pada pola galat hilangnya binary native `sqlite3`; memakai tokenizer `isMultiStatementSql` agar statement tunggal bertitik-koma tetap menjaga `lastID`/`changes`, memetakan `SQLITE_CONSTRAINT_*` / `SQLITE_BUSY`, mendukung `configure("busyTimeout")`, dan menolak operasi setelah `close()`.                                                                                 |
| `scripts/run-isolated-story-tests.js`                  | Diperbarui (P1)     | Runner Terisolasi & Smoke PG         | Memuat `--require scripts/sqlite3-node-builtin-shim.js`, menolak `.env.staging`/`.env.test` selain `.env*` utama di checkout uji, menyertakan `test/sqlite3NodeBuiltinShim.test.js` ke daftar 10 berkas uji (`git cat-file -e HEAD:<file>`), serta memverifikasi `DROP TABLE` + `to_regclass` pada `--staging-remote`.                                                                                                                                                                      |
| `scripts/cleanup-story-hosted-artifacts.js`            | Diperbarui (P2)     | Tooling Cleanup Hosting              | Mengenali artefak/log/marker terbaru 15 Nov 2026 (`story-guard-retest-*`, `story-vn-*result-*`, `story-pg-staging-*`, `.story-pg-staging-attempt-*`), mempertahankan `preservedLogs` secara default kecuali `--include-logs`.                                                                                                                                                                                                                                                                  |
| `src/config/prologueStagingIsolation.test.js`          | Diperbarui (P0/P1)  | Uji Unit Isolasi Staging             | Matriks uji P0 guild/DM/wrong-guild/forged-customId/invalid-guild + uji P0 backup v2 (`count`/checksum/legacy) + uji ketahanan cache write failure (pre/post-PUT staging & post-restore), cache corrupt/missing/stale dev-guild, uncertain network retry tanpa `--deploy`, `CommandHandler.load(true)` bebas global PUT, guard `languageManager`/`features`, serta bukti isolasi P1.                                                                                                             |
| `test/sqlite3NodeBuiltinShim.test.js`                  | Dibuat (P1)         | Uji Unit Adapter SQLite              | Menguji `isMissingSqliteNativeError`, `isMultiStatementSql`, normalisasi parameter, `mapSqliteError`, CRUD + `lastID`/`changes` + `OPEN_READONLY` + penolakan handle tertutup pada `DatabaseSync`, serta hook fallback `Module._load`.                                                                                                                                                                                                                                                       |
| `src/survival/engines/sliceOfLifeSession.test.js`      | Diperbarui (P0)     | Uji Unit Sesi VN                     | Uji penolakan `start()` dan `onCollect` lintas guild / DM pada `PROLOGUE_STAGING_MODE=true` serta verifikasi mode normal tidak berubah.                                                                                                                                                                                                                                                                                                                                                        |
| `test/cleanupStoryHostedArtifacts.test.js`             | Diperbarui (P2)     | Uji Unit Cleanup Hosting             | Menguji pola artefak 15 Nov 2026 dan pemisahan `preservedLogs` vs target yang dihapus pada mode default vs `--include-logs`.                                                                                                                                                                                                                                                                                                                                                                   |
| `TODO.md`                                              | Diperbarui          | Roadmap & Backlog Proyek             | Pemisahan tegas status implementasi lokal vs menunggu pengujian hosting/Discord oleh Codex serta status menunggu keputusan pemilik.                                                                                                                                                                                                                                                                                                                                                            |
| `docs/codex-handover-story-vn.md`                      | Diperbarui          | Dokumentasi Serah Terima             | Panduan eksekusi P0/P1/P2, dependency closure runtime, analisis & shim SQLite Node 24.22.2, checklist 23 scene, inventaris 5 NPC, dan prosedur backup/cleanup/rollback.                                                                                                                                                                                                                                                                                                                        |

### 2.1. Audit Aset Visual, Emoji Kustom, dan Batas Checkpoint Git

1. **Audit Naskah Prolog (`prologueSliceOfLife.js`):**
   - Total **23 simpul adegan** (`start` hingga `finish`) diperiksa melalui `visualNovelRenderer.renderScene()`.
   - Seluruh 23 simpul menghasilkan payload Components V2 (`type: 17`, `flags: 32768`, jumlah komponen per container `7-9`, jauh di bawah batas `40`) dengan `MISSING_ASSETS: []`.
   - Potret & latar prolog yang teresolusi: `naura_happy.png`, `naura_neutral.png`, `naura_tender.png`, `pak_kades_tirto_neutral.png`, `ningsih_shy.png`, `bagas_neutral.png`, `luna_neutral.png`, `tari_neutral.png`, dan latar `desa_sukamaju/kebun_morning.png`.
2. **Audit Potret 53 NPC & Emoji Ekspresi:**
   - **48 dari 53 NPC** pada Master Story Bible teresolusi ke berkas potret lokal (`assets/survival/roam/npcs/` atau `assets/survival/characters/` setelah penambahan alias `boris_es`, `fatimah_salju`, `pandai_es_tarek`, `doro_penyelam` serta fallback `.jpeg`/`.jpg`).
   - **5 NPC Tanpa Potret Lokal (Inventaris Lengkap Tanpa Mengarang Aset):**
     1. `kang_deden` (Kamus NPC Sukamaju)
     2. `nadia` (NPC baru Kota Pratama)
     3. `raka` (NPC baru Kota Pratama)
     4. `mira` (NPC baru Pesisir)
     5. `dimas` (NPC baru Hutan/Perkebunan)
        Saat dipanggil oleh `visualNovelRenderer.getCharacterPortrait(characterId, emotion)`, kelima ID tersebut menghasilkan `null`, lalu `renderScene()` membuang field thumbnail/attachment rusak dan tetap mengirim container dialog Components V2 secara aman tanpa Discord error `50035`. Tidak satu pun dari kelima ID ini dipakai di naskah prolog v1 (`prologueSliceOfLife.js`).
   - `assets/Naura_Expression/` berisi 88 aset dan `src/config/ui/emojis_base.js` menyediakan 15 emoji kustom ekspresi Naura (`naura_akward` hingga `naura_thinking`, `angry`, `confused`).
3. **Batas Checkpoint Git untuk Codex:**
   - Working tree lokal masih memiliki banyak perubahan proyek lain di luar cakupan Story/Staging. Saat membentuk branch/commit checkpoint uji runtime di hosting, pilih **hanya** daftar file pada Bagian 2.2 (jangan pernah menyertakan `.env*`, `.cache/`, file SQLite lokal, atau modul fitur lain).

### 2.2. Daftar Lengkap Berkas Runtime Checkpoint (Dependency Closure)

Berikut daftar eksplisit berkas yang diperlukan agar checkpoint runtime staging prolog dapat boot dan menjalankan `/survival profile story` secara penuh tanpa membawa perubahan tidak terkait maupun file rahasia:

1. **Entrypoint, Boot, Migrasi & Konfigurasi Core:**
   - `package.json`, `package-lock.json`
   - `shard.js`, `index.js`, `scripts/migrate.js`, `scripts/warmup-cache.js`, `scripts/ensure-build.js`
   - `src/config/env.js`, `src/config/clientOptions.js`, `src/config/postgresTls.js`, `src/config/database.js`, `src/config/prologueStagingIsolation.js`, `src/config/features.js`, `src/config/bot-activity.js`
   - `src/config/ui.js` dan modul di `src/config/ui/**` (khususnya `emojis_base.js`, warna/footer tokens di `src/config/tokens/**`)
   - `src/core/container.js`, `src/core/eventBus.js`, `src/errors/DomainError.js`
2. **Manajer Runtime & Migrasi Database Staging:**
   - `src/managers/logger.js`, `src/managers/errorHandler.js`, `src/managers/lifecycleManager.js`, `src/managers/clusterManager.js`
   - `src/managers/dbManager.js`, `src/managers/dbMigrator.js`, `src/managers/dbSeeder.js`
   - `src/managers/redisManager.js`, `src/managers/mongoManager.js`, `src/managers/cacheManager.js`, `src/managers/languageManager.js`
   - `src/managers/CommandHandler.js`, `src/managers/eventLoader.js`, `src/managers/musicManager.js`, `src/managers/lavalinkClusterManager.js`, `src/managers/lavalink/**`, `src/managers/voiceManager.js`, `src/managers/rssManager.js`
   - `src/managers/metricsManager.js`, `src/managers/trafficMonitor.js`, `src/services/incidentService.js`, `src/services/commandRegistry.js`
   - `src/models/**` (diperlukan oleh inisialisasi Sequelize & `setupAssociations()` pada `dbManager.js`, meski migrasi staging membatasi eksekusi DDL hanya ke `v51`-`v55`)
3. **Events & Pipeline Interaksi:**
   - `src/events/ready.js`, `src/events/ready/presenceRotation.js`, `src/events/interactionCreate.js`
   - `src/interactions/safeExecute.js`, `src/interactions/registry.js`
   - `src/interactions/router/interactionGuards.js`, `src/interactions/router/maintenanceGuard.js`, `src/interactions/router/slashRouter.js`, `src/interactions/router/componentRouter.js`, `src/interactions/router/autocompleteRouter.js`, `src/interactions/router/contextMenuRouter.js`
   - `src/interactions/autocomplete.js`, `src/interactions/contextMenus.js`
   - `src/utils/NauraContainerBuilder.js`, `src/utils/interactionPipeline.js`, `src/utils/localePatch.js`, `src/utils/bootScreen.js`, `src/utils/childLifecycle.js`, `src/utils/commandCharacterCount.js`, `src/utils/messageHelper.js`, `src/utils/nauraExpression.js`, `src/utils/rateLimiter.js`, `src/utils/survivalUIHelper.js`
4. **Domain Survival, Prolog Slice of Life, & Renderer VN:**
   - `plugin/survival/survival.js` dan `plugin/survival/subcommands/*.js` (dimuat oleh `survival.js`, termasuk `story.js`)
   - `src/survival/data/survivalData.js`, `src/survival/data/storyDrafts/prologueSliceOfLife.js`
   - `src/survival/helpers/storyDisplayName.js`, `src/survival/helpers/survivalContext.js`
   - `src/survival/engines/sliceOfLifeSession.js`, `src/survival/engines/visualNovelRenderer.js`, `src/survival/engines/storyIsolatedStore.js`, `src/survival/engines/inventoryHelper.js`, `src/survival/engines/storyEngine.js`, `src/survival/engines/npcBackstoryEngine.js`, `src/survival/engines/npcScheduleEngine.js`
5. **Aset, Locale, Skrip Uji & Pembersihan:**
   - Locale: `assets/language/id.json`, `assets/language/en.json`, `assets/language/es.json`, `assets/language/ja.json`
   - Aset visual prolog/VN: `assets/survival/backgrounds/**`, `assets/survival/roam/npcs/**`, `assets/survival/characters/**`, `assets/Naura_Expression/**` (**252** file di `assets/survival/roam` dan `assets/language` berstatus `tracked` bersih di git `HEAD`, `0` untracked).
   - Skrip & tes: `scripts/sqlite3-node-builtin-shim.js`, `scripts/run-isolated-story-tests.js`, `scripts/cleanup-story-hosted-artifacts.js`, serta `*.test.js` terkait (`src/config/prologueStagingIsolation.test.js`, `src/config/postgresTls.test.js`, `src/survival/engines/*.test.js`, `src/survival/helpers/storyDisplayName.test.js`, `src/utils/interactionPipeline.test.js`, `test/cleanupStoryHostedArtifacts.test.js`, `test/sqlite3NodeBuiltinShim.test.js`).
   - **Ringkasan Audit Closure Statis Lokal (15 Nov 2026):**
     - Closure penuh (`shard.js`, `index.js`, migrasi/warmup, event & interaksi, `/survival profile story`, skrip runner/cleanup, + 10 berkas tes runner): **301 berkas modul lokal** (**197 bersih** di `HEAD` vs **104 dimodifikasi / baru secara lokal** dengan status `M` / `??`).
     - Closure runtime staging tanpa `dashboard/server.js` (dilewati saat `PROLOGUE_STAGING_MODE=true`): **217 berkas modul lokal** (0 `require()` lokal yang belum teresolusi; path `/vendor/three` di `dashboard/server.js` adalah mount HTTP statis dashboard non-staging).
     - _Kesesuaian Node & lockfile:_ `package.json` (`2.5.0`) dan `package-lock.json` (`2.5.0`) sinkron, seluruh dependensi ada di lockfile, dan `engines.node` mensyaratkan `>=24.0.0` (cocok dengan `Node v24.22.2` di hosting). **Peringatan boot:** jangan menjalankan `npm start` atau `npm run dev` ketika `AUTO_UPDATE=1` pada working tree development karena `scripts/ensure-build.js` dapat melakukan fetch dan `git checkout -f -B`. Untuk staging proses tunggal gunakan `node shard.js` setelah verifikasi migrasi.

### 2.3. Bukti Audit Efek Samping Import & Startup (`PROLOGUE_STAGING_MODE=true`)

| Layanan / Subsistem                        | Mekanisme Guard di Kode (Bukan Hanya Flag Pasif)                                                                                                                                                                                                                                                                                                                           | Bukti Jalur Non-Aktif / Tidak Menulis                                                                                                                                                                                                                                           |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Interaksi Guild & DM**                   | `resolveStagingGuildId()` + `describePrologueStagingInteractionRejection()` di `src/config/prologueStagingIsolation.js`; dipanggil di `interactionCreate.js`, `plugin/survival/survival.js`, `plugin/survival/subcommands/story.js`, `interactionPipeline.js`, `sliceOfLifeSession.js`.                                                                                    | Interaksi dari guild lain, DM (`!guildId`), `GUILD_ID` tidak valid, atau `executePrefix()` langsung ditolak sebelum router/collector/store tanpa memanggil DB atau memutasi progres. Teruji oleh tes P0 di `prologueStagingIsolation.test.js` dan `sliceOfLifeSession.test.js`. |
| **PostgreSQL & Migrasi**                   | `scripts/migrate.js` mengeksekusi `onlyIds: STAGING_MIGRATION_IDS` (`v51`-`v55`) + `remediateStagingTableGrants`; `dbManager.js` memanggil `verifyPrologueStagingDatabase()` dan tidak menjalankan `sequelize.sync()` seluruh 35 model; `NODE_ENV=test` / `STORY_DISABLE_DB_HEALTH_TIMER=true` melewati `healthCheckTimer`.                                                | Hanya 5 tabel staging yang diverifikasi; target ke `ceqkjzvrxyifxzgxtkig` atau konfigurasi campuran memicu `MIXED_TARGET_REJECTED` sebelum query transaksi.                                                                                                                     |
| **CacheManager Write-Behind**              | `src/managers/cacheManager.js`: `_enqueue()` dan `flushAll()` langsung `return` saat `isPrologueStagingMode()` bernilai `true`.                                                                                                                                                                                                                                            | Tidak ada `flushTimer` (5s write-behind) maupun batch update ke `UserProfile` / `UserSurvival` yang berjalan saat staging. Dibuktikan oleh tes unit P1 di `prologueStagingIsolation.test.js`.                                                                                   |
| **MongoDB**                                | `src/managers/mongoManager.js`: `connect()` mengembalikan `false` lebih awal; `index.js` melewati `mongoManager.connect()` dengan `if (!stagingMode && env.MONGODB_URI)`.                                                                                                                                                                                                  | Socket MongoDB tidak pernah dibuka saat `PROLOGUE_STAGING_MODE=true`; impor modul hanya mendaftarkan schema Mongoose di memori.                                                                                                                                                 |
| **Redis**                                  | `src/managers/redisManager.js`: constructor memaksa `redisUrl = ""` saat `isPrologueStagingMode(env)`, menyimpan `this.client = null`, sehingga jatuh ke Map in-memory tanpa koneksi jaringan dan tanpa `_cleanupTimer` Redis; `index.js` juga melewati `redisManager.connect()`.                                                                                          | Rate limiter memakai Map memori lokal; nol paket atau koneksi keluar ke Redis.                                                                                                                                                                                                  |
| **Cron Jobs**                              | `src/managers/cronManager.js`: `init()` langsung `return` di baris 68 saat `isPrologueStagingMode()`; `index.js` melewati `cronManager.init(client)` dengan `if (!stagingMode)`.                                                                                                                                                                                           | Tidak ada `node-cron` task (backup, giveaway, ulang tahun, XP) yang terdaftar atau berjalan. Dibuktikan oleh tes unit P1 di `prologueStagingIsolation.test.js`.                                                                                                                 |
| **Web Dashboard & Webhook**                | `index.js` baris 236: `if (!stagingMode && isPrimaryShard)` meloncati `require("./dashboard/server.js")`. `shard.js` memeriksa token dulu sebelum memanggil `index.js`.                                                                                                                                                                                                    | Server Express, Socket.IO, dan route webhook/OAuth dashboard tidak pernah di-load maupun mengikat port di mode staging.                                                                                                                                                         |
| **Musik / Lavalink / Poru / RSS**          | `index.js`: `MusicManager` hanya inisialisasi lazy (`_poru = null`), `client.musicManager.initialize()` & `client.rssManager.init()` dilewati saat `stagingMode`; `presenceRotation.js` juga kembali lebih awal sebelum mengakses `client.musicManager.poru`.                                                                                                              | `ensurePoru()` dan socket Lavalink/RSS HTTP poll tidak pernah dipanggil di mode staging.                                                                                                                                                                                        |
| **Event Loader, Ready Handlers & Plugins** | `eventLoader.js` membatasi hanya `ready.js` + `interactionCreate.js` (`messageCreate.js` tidak dimuat); `ready.js` membatasi hanya `presenceRotation.js`; `presenceRotation.js` kini memasang presence statis dan langsung `return` sebelum query `GuildSettings`/`UserProfile`; `CommandHandler.load()` melewati `require()` plugin selain `plugin/survival/survival.js`. | `GuildSettings.findAll()`, `UserProfile.count()`, XP/automod message handlers, dan ~131 plugin non-story tidak pernah diimpor maupun dieksekusi.                                                                                                                                |
| **Guard Bahasa & Fitur Interaksi**         | `languageManager.getUserLanguage()` dan `features.isFeatureEnabled()` melakukan bypass langsung saat `isPrologueStagingMode()` aktif (`locale "id"`, hanya fitur `"survival"` aktif).                                                                                                                                                                                    | Perintah atau komponen staging tidak meng-query `UserProfile` / `GuildSettings` yang sengaja tidak dimigrasikan ke DB staging.                                                                                                                                                  |

### 2.4. Perlindungan, Ketahanan Status, dan Pemulihan Guild Commands (`GUILD_ID=1453217350257082370`)

Alur penuh command backup/staging/rollback di `src/managers/CommandHandler.js` kini memakai **penanda status staging persisten** terikat `clientId` + `guildId` dan penulisan file atomik (`atomicWriteJsonFile` -> temp file + `renameSync` + read-back verification):

1. **Tiga Berkas Persisten yang Saling Menguatkan:**
   - **Snapshot backup v2:** `.cache/staging-guild-commands-backup-<clientId>-<guildId>.json` (`getStagingBackupFile(clientId, guildId)`), memanggil `rest.get(..., { with_localizations: "true" })` dan melestarikan metadata API v10 penuh melalui `sanitizeCommandForBackup()`. Wajib berversi `2`, `count === commands.length`, serta `checksum` SHA-256 valid dari `computeStagingBackupChecksum()`. Jalur legacy (`staging-guild-commands-backup-<guildId>.json`) terpisah eksplisit di `validateLegacyStagingCommandBackupPayload()` dan **hanya** diterima bila `allowLegacy: true`.
   - **Penanda status staging persisten (baru):** `.cache/staging-guild-state-<clientId>-<guildId>.json` (`getStagingStateFile(clientId, guildId)`), berversi `1`, ber-checksum SHA-256 (`computeStagingStateChecksum`), melacak tahap `preparing` -> `staging_put_uncertain` / `active` -> `restoring_global_done` -> `restore_uncertain` -> dihapus saat `clean`.
   - **Deploy cache:** `.cache/commands-deploy.json` diperiksa melalui `inspectDeployCache()` yang membedakan `"missing"`, `"corrupt"`, `"io_error"`, dan `"ok"`, serta ditulis dengan `writeDeployCacheStrict()` (gagal tulis menghentikan proses secara deterministik).
2. **Alur Deploy Staging (`PROLOGUE_STAGING_MODE=true`):**
   - `CommandHandler.load(true)` memakai `this.env` sehingga di mode staging hanya memuat `plugin/survival/survival.js` (tidak meng-require ~131 plugin lain) dan tidak pernah memanggil `Routes.applicationCommands(clientId)`.
   - Sebelum `PUT` guild staging: ambil/verifikasi snapshot v2 (`backupGuildCommandsBeforeStaging`) -> tulis status persisten `stage: "preparing"` -> catat pre-PUT `stagingActive: true` di `commands-deploy.json` (tanpa signature bersih agar cache global lama tidak menutupi jejak staging). Jika salah satu gagal, hentikan **sebelum** mengirim `rest.put`.
   - Jika `rest.put` guild staging gagal atau timeout (`uncertain`), penanda status bergeser ke `staging_put_uncertain` dengan `lastError` dan `deploy()` mengembalikan `false` tanpa menghapus backup. Pada retry staging (termasuk tanpa `--deploy`), status non-`active` memaksa ulang `PUT` staging sambil memakai backup awal yang sudah ada (`alreadyExists: true`).
   - Jika `rest.put` berhasil lalu penulisan `commands-deploy.json` akhir gagal, status persisten tetap `"active"`, backup tetap utuh, dan `deploy()` mengembalikan `false` (tidak pernah diam-diam meloloskan status bersih).
3. **Alur Rollback / Kembali ke Produksi (`PROLOGUE_STAGING_MODE=false`, `DEPLOY_GUILD_ONLY=false`):**
   - `CommandHandler.deploy()` memeriksa keberadaan penanda `staging-guild-state`, berkas backup (`clientId` + `guildId`), status `inspectDeployCache()`, dan opsi `rollbackStaging`.
   - **Larangan short-circuit `signature`:** apabila penanda status staging masih ada, file backup masih ada, cache berstatus `"corrupt"`/`"io_error"`, atau `isRollbackMode` aktif, boot ulang biasa (`--no-force` / tanpa `--deploy`) **dilarang** melewati deploy via `cache.signature === signature` dan wajib masuk ke pemulihan.
   - Pre-flight `inspectExistingBackupFile()` berjalan **sebelum** `PUT` global: bila backup hilang atau rusak, proses berhenti fail-closed (`0 PUT`).
   - Setelah `PUT` global sukses (status -> `restoring_global_done`), `restoreOrClearGuildCommands(..., { deferArtifactCleanup: true })` mengirim `PUT` restore ke guild. Bila `PUT` restore gagal/uncertain, status -> `restore_uncertain` dan backup tetap disimpan.
   - **Urutan aman penghapusan artefak:** `writeDeployCacheStrict` (menandai `stagingActive: false`, `scope: "global"`, `stage: "clean"`) wajib berhasil **sebelum** berkas backup dan `staging-guild-state` dihapus, sehingga kegagalan penulisan cache pasca-restore tidak pernah menghilangkan bukti rollback.
   - **Pembatasan pembersihan dev-guild (`PUT body: []`):** hanya diizinkan jika `inspectDeployCache()` berstatus `"ok"`, `cache.clientId === clientId`, `cache.guildId === guildId`, `cache.stagingActive !== true`, `scope` tepat `guild:<guildId>` / `guild-only:<guildId>`, serta tidak ada penanda staging maupun berkas backup. Cache rusak, hilang, atau milik `clientId`/`guildId` lain tidak pernah memicu `PUT []`.

### 2.5. Diagram Status, Matriks Kegagalan, dan Kebijakan Pemulihan Manual

```text
[clean] --(backup v2 OK + state:preparing + pre-PUT cache OK)--> [PUT staging guild]
   ^                                                                |           |
   |                                                          (PUT OK)     (PUT error/uncertain)
   |                                                                v           v
   |                                                            [active]  [staging_put_uncertain]
   |                                                                |           |
   |                                    (Rollback tanpa --deploy tetap masuk karena state/backup ada)
   |                                                                v
   |                                                     [Pre-flight Backup OK?]
   |                                                        |               |
   |                                                  (Missing/Rusak)   (Valid v2)
   |                                                        v               v
   |                                                [FAIL-CLOSED 0 PUT]  [PUT global] -> (Global err: stay active/uncertain)
   |                                                                        |
   |                                                             (Global OK -> state:restoring_global_done)
   |                                                                        v
   |                                                                [PUT restore guild] -> (PUT err: state:restore_uncertain, backup utuh)
   |                                                                        |
   |                                                                   (Restore OK)
   |                                                                        v
   +---(Unlink backup & state) <---(Write cache clean OK) <--- [deferArtifactCleanup]
```

| Titik Kegagalan / Anomali | Perilaku Kode | Aksi Retry / Pemulihan |
| --- | --- | --- |
| `GET` guild commands gagal / bukan array | Fail-closed sebelum `PUT`; 0 `PUT`; tidak ada backup/state palsu | Perbaiki jaringan/token lalu ulangi deploy staging |
| Backup write/verify gagal | Fail-closed sebelum `PUT`; temp file dihapus | Perbaiki permission/disk `.cache/`, ulangi deploy staging |
| Pre-PUT `staging-guild-state` atau cache write gagal | Fail-closed sebelum `PUT`; cache global lama tidak ditimpa `PUT` | Periksa `.cache/`, ulangi deploy staging |
| `PUT` staging network error / timeout (`uncertain`) | State -> `staging_put_uncertain`; backup awal tetap utuh | Ulangi deploy staging (atau langsung rollback ke prod); tidak butuh `--deploy` |
| Post-PUT staging `commands-deploy.json` write gagal | State = `active`; backup utuh; `deploy()` return `false` | Perbaiki `.cache/`, jalankan rollback atau ulangi staging |
| `commands-deploy.json` hilang atau JSON `corrupt` | `inspectDeployCache()` -> `missing`/`corrupt`; `PUT []` diblokir | Deploy global biasa memperbaiki cache tanpa menyentuh guild; bila ada state/backup tetap memulihkan guild |
| Cache stale dev-guild (`clientId`/`guildId` berbeda) | Ditolak sebagai bukti cleanup guild target (`PUT []` = 0) | Aman; tidak menimpa guild server lain |
| `PUT` global saat rollback gagal / timeout | State & backup tetap utuh; guild belum di-rollback | Jalankan ulang boot/deploy produksi (tanpa `--deploy` pun tetap terdeteksi) |
| `PUT` restore guild saat rollback gagal / timeout | State -> `restore_uncertain`; backup & global cache aman | Jalankan ulang boot/deploy produksi untuk menuntaskan restore guild |
| Post-restore `commands-deploy.json` write gagal | Backup & `staging-guild-state` **tidak** dihapus | Perbaiki `.cache/`, ulangi deploy produksi agar restore + cache sinkron bersih |
| **Keduanya hilang/rusak:** status staging (`missing`/`invalid`) **dan** backup hilang/rusak (dengan `rollbackStaging: true` atau penanda rusak) | **Fail-closed (`0 PUT`, `PUT []` dilarang).** Pesan galat menyatakan secara eksplisit bahwa **keadaan historis guild command pra-staging tidak dapat direkonstruksi otomatis; pemulihan manual diperlukan** | Operator melakukan pemulihan manual (lihat prosedur di bawah) sebelum mengizinkan deploy ulang |

**Batas Keamanan Checksum (`computeStagingBackupChecksum` & `computeStagingStateChecksum`):**
- Checksum SHA-256 melindungi integritas terhadap korupsi berkas tidak disengaja, penulisan terpotong (_partial write_), atau ketidaksinkronan metadata/payload.
- Karena dihitung tanpa secret HMAC eksternal di host yang sama, checksum **bukan** mekanisme autentikasi kriptografis terhadap penyerang yang sudah memiliki akses tulis lokal ke direktori `.cache/`. Jaga hak akses direktori `.cache/` pada host (`chmod 700`).

**Prosedur Pemulihan Manual Jika Penanda & Snapshot Backup Sama-Sama Hilang/Rusak:**
1. Jangan memaksa `allowEmptyClear: true` sebelum memeriksa isi guild commands di Discord.
2. Periksa daftar guild command aktual pada server `1453217350257082370` melalui endpoint Discord `GET /applications/{CLIENT_ID}/guilds/1453217350257082370/commands` (atau Discord Server Settings -> Integrations).
3. Catat apakah sebelum staging guild tersebut hanya memakai global commands (daftar sebelum staging kosong) atau memiliki guild commands khusus per-server.
4. Jika ada salinan backup valid di direktori arsip/backup host, salin kembali ke `.cache/staging-guild-commands-backup-<clientId>-1453217350257082370.json` lalu jalankan `restoreOrClearGuildCommands(...)`.
5. Jika sudah diverifikasi secara manual bahwa guild seharusnya tidak memiliki guild commands khusus (hanya sisa `/survival` staging) sementara global commands sudah terdeploy, barulah bersihkan guild secara eksplisit dengan skrip admin satu kali yang menyertakan `allowEmptyClear: true` dan `rollbackStaging: false`.

---

## 3. Matriks Status Implementasi vs Pengujian

Untuk menjaga kejelasan batas tanggung jawab, status setiap item dipisahkan antara implementasi kode lokal dan pengujian runtime hosting:

| Komponen / Fitur                       | Status Implementasi | Status Pengujian Lokal           | Status Pengujian Hosting (Tugas Codex) | Catatan Status                       |
| -------------------------------------- | ------------------- | -------------------------------- | -------------------------------------- | ------------------------------------ |
| Master Story Bible 53 NPC              | Selesai (100%)      | Lolos verifikasi sintaks & kuota | N/A (Dokumentasi naratif)              | Kanonik (Keputusan desain disetujui) |
| Distribusi 16/8/16/7/6                 | Selesai (100%)      | Lolos audit matematis (53 NPC)   | N/A                                    | Kanonik                              |
| 159 Dialog Terstruktur                 | Selesai (100%)      | Lolos audit regex (53x3)         | N/A                                    | Kanonik                              |
| Disambiguasi Raden vs Bram             | Selesai (100%)      | Lolos audit identitas            | N/A                                    | Kanonik                              |
| Perlindungan Anak Budi & Siti          | Selesai (100%)      | Lolos audit usia & relasi        | N/A                                    | Kanonik                              |
| Usulan Fitur (BA, Festival Bab 5)      | Terdokumentasi      | N/A                              | N/A                                    | Menunggu Keputusan Pemilik           |
| VN Name Box (`showNameBox: true`)      | Selesai             | Lolos `node -c` & require check  | Menunggu uji visual Discord            | Kanonik                              |
| Timeout Button Disabling               | Selesai             | Lolos `node -c` & require check  | Menunggu uji interaktif Discord        | Kanonik                              |
| Attachment Retention Guard             | Selesai             | Lolos `node -c`                  | Menunggu uji visual Discord            | Kanonik                              |
| Portrait Alias & Naura Expressions     | Selesai             | Lolos uji resolusi path lokal    | Menunggu uji visual Discord            | Kanonik                              |
| Button Row Chunking (Max 5/row)        | Selesai             | Lolos `node -c`                  | Menunggu uji adegan banyak pilihan     | Kanonik                              |
| Safe JSON Parse (`storyIsolatedStore`) | Selesai             | Lolos `node -c`                  | Menunggu uji remote Supabase           | Kanonik                              |
| Remote Staging Test Harness            | Selesai             | Lolos sintaks ringan             | Menunggu eksekusi Codex di hosting     | Alat bantu pengujian                 |
| `CommandHandler` Staging State/Rollback | Selesai            | Lolos `node -c`, `eslint`, static check | Menunggu uji mock REST & runtime hosting | Penanda persisten, cache write fail, retry tanpa `--deploy` |
| Adapter Uji SQLite (`node:sqlite`)     | Selesai (Test-Only) | Lolos `node -c` & `eslint`       | Menunggu eksekusi di Node 24.22.2 hosting | `test/sqlite3NodeBuiltinShim.test.js` |
| Cleanup Script (`--apply`)             | Selesai             | Lolos sintaks ringan             | Menunggu eksekusi pasca pengujian      | Alat bantu operasional               |

---

## 4. Panduan Eksekusi untuk Codex di Lingkungan Hosting

Bagian ini memuat instruksi lengkap dan berurutan bagi Codex saat menjalankan pengujian pada server hosting Tinnzstore (`Node v24.22.2`).

### 4.1. Isolasi Lingkungan Staging

Pengujian runtime bot dan transaksi database **wajib** menggunakan proyek Supabase staging dan **dilarang keras** menyentuh proyek produksi:

- **Proyek Supabase Staging:** `pzwuextkmfqphxzckvfz` (Project Name: _Naura Story Alpha Test_, Region: ap-southeast-1).
- **Proyek Supabase Produksi:** `ceqkjzvrxyifxzgxtkig` (Ditolak keras oleh guard `prologueStagingIsolation.js`).
- **Server Discord Pengujian:** Guild ID `1453217350257082370`.

### 4.2. Variabel Lingkungan dan Flag Pengaman

Sebelum menjalankan bot staging atau smoke test remote di hosting, siapkan variabel environment pada sesi staging terisolasi:

```env
# Mode Isolasi Staging Prolog
PROLOGUE_STAGING_MODE="true"
STORY_STAGING_PROJECT_ID="pzwuextkmfqphxzckvfz"

# Pembatasan Deploy Command ke Guild Uji Sahaja
DEPLOY_GUILD_ONLY="true"
GUILD_ID="1453217350257082370"

# Konfigurasi Database Staging (pakai CA sertifikat staging, jangan arahkan ke prod)
DATABASE_URL="postgresql://postgres.pzwuextkmfqphxzckvfz:[STAGING_PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres"
DB_DIALECT="postgres"
DB_SSL="true"
DB_SSL_CA_PATH="<path_ke_ca_supabase_staging.crt>"

# Pengaman Ekstra: Jangan matikan verifikasi TLS!
NODE_TLS_REJECT_UNAUTHORIZED="1"
```

_Catatan Keamanan TLS:_

- Jangan menambahkan parameter `sslmode`, `sslrootcert`, atau `uselibpqcompat` pada query string `DATABASE_URL` karena `postgresTls.js` akan menolaknya.
- Guard `resolveEffectivePostgresTarget()` akan menolak konfigurasi jika terdapat ketidaksesuaian antara `DATABASE_URL` dan `DB_USER` (`MIXED_TARGET_REJECTED`).

### 4.2b. Prosedur Validasi Runner Terisolasi (`run-isolated-story-tests.js`) & Audit Adapter SQLite

Runner `scripts/run-isolated-story-tests.js` memiliki mekanisme fail-closed ketat dan **tidak boleh** dijalankan di working tree kotor atau repo yang memuat `.env*`:

1. **Prasyarat Wajib Checkout Sekali Pakai (_Disposable Test Checkout_):**
   - Bentuk checkout/worktree bersih dari commit snapshot lengkap yang memuat seluruh berkas penyesuaian (pastikan 104 berkas lokal di closure ikut di-commit ke branch snapshot uji; snapshot parsial akan gagal `git cat-file -e HEAD:<file>` atau menguji kode lama).
   - Pastikan `git status --porcelain --untracked-files=no` kosong dan tidak ada berkas `.env`, `.env ALPHA`, `.env.local`, `.env.production`, `.env.staging`, atau `.env.test` pada root checkout uji.
   - Ambil SHA-1 commit 40 karakter penuh:
     ```bash
     TEST_SHA="$(git rev-parse HEAD)"
     ```
   - Buat file penanda `.naura-story-test-checkout.json` di root checkout uji:
     ```json
     {
       "purpose": "disposable-story-test",
       "commit": "<40-char-SHA-1>"
     }
     ```
2. **Eksekusi Runner:**
   ```bash
   node scripts/run-isolated-story-tests.js "$TEST_SHA"
   ```
   Runner akan memverifikasi 10 berkas tes langsung di `HEAD` (`src/config/prologueStagingIsolation.test.js`, `src/survival/helpers/storyDisplayName.test.js`, `src/survival/engines/prologueDraft.test.js`, `src/survival/engines/visualNovelAssets.test.js`, `src/survival/engines/sliceOfLifeSession.test.js`, `src/survival/engines/sliceOfLifeProgress.test.js`, `src/survival/engines/storyIsolatedStore.test.js`, `src/survival/engines/storyProgressCompatibility.test.js`, `src/utils/interactionPipeline.test.js`, dan `test/sqlite3NodeBuiltinShim.test.js`), lalu menjalankannya secara berurutan (`--test-concurrency=1`, `--test-timeout=30000`) dari direktori `os.tmpdir()` dengan `--require scripts/sqlite3-node-builtin-shim.js`.

3. **Audit `scripts/sqlite3-node-builtin-shim.js` sebagai Test-Only Adapter (BUKAN Pengganti Native Produksi):**
   - **Kapan Aktif:** Hanya membajak `Module._load("sqlite3")` bila native addon (`node_sqlite3.node`) gagal dimuat dengan 3 pesan error spesifik (`Cannot find module 'sqlite3'`, `Could not locate the bindings file`, `Please install sqlite3 package manually`). Bila native `sqlite3` terpasang normal, `require("sqlite3")` diteruskan apa adanya tanpa menyentuh `node_modules`.
   - **Permukaan API yang Disediakan:** `Database`, `Statement` (`lastID`, `changes`), flag `OPEN_READONLY` / `OPEN_READWRITE` / `OPEN_CREATE`, `serialize()`, `parallelize()`, `configure("busyTimeout", ms)`, `run()`, `all()`, `get()`, `exec()`, `close()`, `verbose()`, normalisasi nilai (`undefined` -> `null`, boolean -> `0/1`, `Date` -> ISO, object -> JSON), pemetaan kode error (`SQLITE_CONSTRAINT_UNIQUE`, `SQLITE_CONSTRAINT_PRIMARYKEY`, `SQLITE_CONSTRAINT_FOREIGNKEY`, `SQLITE_CONSTRAINT`, `SQLITE_BUSY`), serta tokenizer `isMultiStatementSql(sql)` sehingga statement tunggal berakhiran/berisi `;` di string literal tetap memakai `prepare().run()` dan mengembalikan `lastID`/`changes`.
   - **Perbedaan Semantik vs Native `sqlite3` (Alasan Wajib `--test-concurrency=1` & Larangan Produksi):**
     - `node:sqlite` `DatabaseSync` bersifat **sinkron di main thread JS** (tanpa worker threadpool libuv); callback dipanggil asinkron via `process.nextTick`, sehingga operasi DB berat pada runtime bot produksi dapat memblokir event loop Discord.
     - Tidak menyediakan `loadExtension()`, statement cache persistent untuk cursor streaming `each()`, atau antrean konkurensi paralel lintas worker thread selain file lock SQLite (`PRAGMA busy_timeout`).
     - Wajib diuji lewat `test/sqlite3NodeBuiltinShim.test.js` dan tidak boleh dipakai pada bot produksi live.

### 4.3. Urutan Baku Pengujian Hosting & Smoke Supabase Staging

Jalankan tahap berikut secara berurutan di hosting Tinnzstore:

1. **Tahap 1 - Verifikasi Snapshot & Aset Lokal:**
   Pastikan `node -v` >= `24.0.0`, seluruh file closure sudah masuk commit snapshot checkout uji, serta pemeriksaan ringan lolos:
   ```bash
   node scripts/check-requires.js && node scripts/check-em-dash.js && node scripts/check-secrets.js
   ```
2. **Tahap 2 - Uji Unit Isolasi, CommandHandler Rollback, dan Adapter SQLite:**
   Jalankan runner terisolasi pada checkout bersih (memakai `.naura-story-test-checkout.json` + `<40-char-SHA>`), plus uji skrip cleanup:
   ```bash
   node scripts/run-isolated-story-tests.js "$TEST_SHA"
   node --test --test-timeout=30000 test/cleanupStoryHostedArtifacts.test.js
   ```
3. **Tahap 3 - Smoke Test PostgreSQL Staging Remote:**
   ```bash
   STORY_REMOTE_STAGING_TEST=true node scripts/run-isolated-story-tests.js --staging-remote
   ```
   Verifikasi log menampilkan proyek `pzwuextkmfqphxzckvfz`, validasi TLS CA Supabase, migrasi `v51`-`v55`, RLS + revoke grant `PUBLIC`/`anon`/`authenticated`, lalu `[STAGING SMOKE] Lulus ... cleanupVerified=true`. Hapus berkas rahasia sementara staging smoke segera setelah tahap ini selesai.
4. **Tahap 4 - Boot Bot Staging Proses Tunggal (Bukan `npm start` + `AUTO_UPDATE`):**
   Di environment staging proses tunggal (`SHARD_ID=0`, `TOTAL_SHARDS=1`), pastikan migrasi `v51`-`v55` sudah dijalankan (`node scripts/migrate.js`) lalu jalankan langsung proses node tanpa `AUTO_UPDATE`:
   ```bash
   node shard.js
   ```
   Periksa log startup:
   - `[BOOT] PROLOGUE_STAGING_MODE aktif (project=pzwuextkmfqphxzckvfz, guild=1453217350257082370)`
   - Status layanan non-staging skipped (MongoDB, Redis, Cron, Dashboard, Lavalink/Poru, RSS)
   - `[DEPLOY] Snapshot ... guild command pra-staging disimpan ke staging-guild-commands-backup-<clientId>-1453217350257082370.json`
   - Deploy hanya ke guild `1453217350257082370` (`1` command `survival`; `0` global `PUT`).
   - Pastikan `.cache/staging-guild-commands-backup-<clientId>-1453217350257082370.json` dan `.cache/staging-guild-state-<clientId>-1453217350257082370.json` (`stage: "active"`) ada sebelum pengujian Discord.

### 4.4. Matriks Verifikasi Visual & Interaktif Discord (23 Scene + Guard)

Jalankan pengujian langsung di Discord dengan akun penguji pada server uji (`1453217350257082370`) dan server lain/DM:

| Skenario Uji Discord | Langkah Uji | Kriteria Lulus |
| --- | --- | --- |
| **Guard DM & Guild Lain** | Kirim `/survival`, autocomplete, atau tombol `sol_*` di DM maupun guild selain `1453217350257082370` | Ditolak ephemeral fail-closed; autocomplete mengembalikan `[]`; prefix command diblokir; nol write ke DB staging |
| **Registrasi Command Staging** | Cek menu slash command di Guild `1453217350257082370` vs guild lain | Hanya `/survival` staging tampil di `1453217350257082370`; global command bot utama tidak tertimpa |
| **Inisiasi & Display Name Server** | Jalankan `/survival profile story` pada dua server/nick berbeda (atau ubah server nickname penguji di guild uji) | Nama pembicara pemain menggunakan `member.displayName` guild aktif yang tervalidasi |
| **23 Simpul Adegan Prolog (`start` -> `finish`)** | Telusuri seluruh percabangan prolog (`prologueSliceOfLife.js`: babak pembuka, balai desa / Kades Tirto, cabang kebun / Ningsih, cabang Bagas / Luna / Tari, hingga simpul `finish`) | Semua 23 simpul render bersih di Components V2 (`type: 17`, max 5 tombol/baris), tidak ada Discord API error `50035` |
| **Name Box & Format Kutipan** | Periksa setiap adegan berdialog dan narasi | Header pembicara (`**Speaker:**\n> ...`) tampil konsisten |
| **Potret NPC, Fallback Naura & Latar** | Verifikasi `tirto` (`pak_kades_tirto_*.png`), `ningsih`, `bagas`, `luna`, `tari`, `naura`, dan latar `desa_sukamaju/kebun_morning.png` serta layar selesai/error | Potret & latar cocok; `attachments: []` bersih pada layar tanpa gambar (tidak ada thumbnail lama tertinggal) |
| **Emoji Kustom Ekspresi** | Periksa adegan yang menyertakan ekspresi Naura | Emoji kustom merender normal atau fallback aman di server uji |
| **In-Place Edit, Klik Ganda & Salah Pengguna** | Klik tombol pilihan normal, klik cepat 2x (`rapid double click`), dan minta user lain menekan tombol sesi aktif | Transisi mulus satu pesan (tidak spam pesan baru); klik ke-2 dan klik user lain ditolak ephemeral aman tanpa duplikasi `revision` DB |
| **Timeout 180 Detik** | Diamkan adegan berpilihan > 180 detik | Tombol berubah nonaktif (`disabled: true`), gambar & teks utuh, footer `-# Sesi cerita berhenti karena jeda waktu...` muncul |
| **Persistensi Lintas Restart** | Restart bot staging saat user di tengah prolog, lalu jalankan lagi `/survival profile story` | Sesi melanjutkan tepat dari simpul & `revision` terakhir di `slice_of_life_progress_v1` |

### 4.5. Batas Pemeliharaan Bot Utama & Pembersihan Artefak Hosting

**Batas Pemeliharaan Bot Utama Selama Masa Uji Staging:**

- Bot produksi utama tetap beroperasi normal pada cluster produksinya (`ceqkjzvrxyifxzgxtkig`), **dilarang** berbagi direktori `.cache/` yang sama dengan proses staging apabila menggunakan `CLIENT_ID` yang sama, dan **dilarang** menimpa/menghapus `.cache/staging-guild-commands-backup-<clientId>-1453217350257082370.json` atau `.cache/staging-guild-state-<clientId>-1453217350257082370.json` sebelum rollback selesai.
- Jangan men-deploy command global dari token/app ID yang sedang staging sampai sesi uji Discord selesai dan siap rollback terkoordinasi.

**Prosedur Pembersihan Artefak Uji Hosting:**

1. **Audit Dry-Run (Wajib Sebelum Hapus):**
   ```bash
   node scripts/cleanup-story-hosted-artifacts.js
   ```
   Tinjau daftar `removableFiles`, `preservedLogs`, serta daftar proteksi (`.env*`, `.cache/`, `.loader_backup/`, `certs/*.pem`, database lokal SQLite).
2. **Eksekusi Cleanup Terkontrol:**
   ```bash
   node scripts/cleanup-story-hosted-artifacts.js --apply
   ```
   Mode default mempertahankan berkas bukti log (`story-guard-retest-*`, `story-vn-*result-*`, `story-pg-staging-result-*`) agar jejak audit tidak hilang; hanya tambahkan `--include-logs` jika log sudah diarsipkan dan pemilik meminta penghapusan log.

### 4.6. Prosedur Rollback Terverifikasi Pasca-Staging

1. **Verifikasi Ketersediaan Snapshot Sebelum Mematikan Staging:**
   Pastikan `.cache/staging-guild-commands-backup-<clientId>-1453217350257082370.json` (v2 + checksum valid) dan `.cache/staging-guild-state-<clientId>-1453217350257082370.json` masih ada dan terbaca.
2. **Kembalikan Environment ke Produksi:**
   Setel `PROLOGUE_STAGING_MODE="false"`, `DEPLOY_GUILD_ONLY="false"`, arahkan kembali `DATABASE_URL` / `DB_*` ke cluster produksi `ceqkjzvrxyifxzgxtkig` dengan `DB_SSL="true"` dan CA valid.
3. **Jalankan Deploy / Rollback Produksi:**
   ```bash
   npm run deploy
   ```
   `CommandHandler.deploy()` akan menjalankan pre-flight backup -> `PUT` global -> `PUT` restore guild -> `writeDeployCacheStrict()` -> menghapus backup & `staging-guild-state`. Jika tahap mana pun gagal/timeout, backup dan status tetap aman; jalankan ulang `npm run deploy` atau boot ulang shard (bahkan tanpa `--deploy`, karena adanya penanda/backup memblokir signature skip).
   Jika dibutuhkan rollback manual cepat untuk berkas snapshot v2 maupun legacy v1 yang terpisah, gunakan `restoreOrClearGuildCommands(rest, clientId, "1453217350257082370", { rollbackStaging: true })` (tambahkan `allowLegacy: true` hanya bila memang memulihkan file legacy v1).
4. **Restart Bot Produksi & Verifikasi Log:**
   Jalankan bot produksi (hindari `AUTO_UPDATE=1` bila memakai working tree non-clean) dan pastikan log menampilkan `ONLINE`, slash command guild kembali ke daftar pra-staging, serta berkas backup/state staging sudah bersih terhapus.

---

## 5. Matriks Verifikasi Statis Lokal

Pemeriksaan ringan lokal dilakukan pada repositori kerja setelah perubahan akhir (tanpa menjalankan suite berat `npm test`, Vitest, Playwright, atau `npm run qa` di laptop):

1. **Pemeriksaan Sintaks V8 (`node --check`):** dijalankan pada seluruh modul `.js` yang dimodifikasi dan ditambahkan (`CommandHandler.js`, `scripts/sqlite3-node-builtin-shim.js`, `scripts/run-isolated-story-tests.js`, `src/config/prologueStagingIsolation.test.js`, `test/sqlite3NodeBuiltinShim.test.js`).
2. **Pemeriksaan Linter & Hygiene (`npx eslint`, `check-requires.js`, `check-em-dash.js`, `check-secrets.js`):** memeriksa tidak adanya error ESLint, keutuhan grafik `require()`, larangan karakter em dash (`\u2014`), dan bebas kebocoran rahasia.
3. **Catatan Ruang Lingkup Uji:** eksekusi unit test runtime (`node --test`), `node scripts/run-isolated-story-tests.js <SHA>`, smoke PostgreSQL terbaru, serta verifikasi Discord langsung sepenuhnya didelegasikan ke Codex di lingkungan hosting dan guild uji.

---

## 6. Risiko Terbuka dan Koordinasi Lanjutan

- **Risiko 1 (Snapshot Parsial Saat Checkout Uji):** Terdapat **104** berkas berstatus lokal (`M` / `??`) di dalam closure penuh (dan **10** berkas uji di runner). Membentuk commit uji yang hanya menyertakan sebagian berkas dapat menyebabkan mismatch atau `git cat-file -e` gagal pada runner. Pastikan seluruh daftar perubahan staging+test di closure masuk ke branch snapshot terisolasi sebelum menguji.
- **Risiko 2 (Adapter SQLite Test-Only):** `scripts/sqlite3-node-builtin-shim.js` menggunakan `DatabaseSync` (`node:sqlite`) secara sinkron dan wajib memakai `--test-concurrency=1`; jangan pernah men-deploy shim ini sebagai solusi database produksi apabila native `sqlite3` belum terpasang di server.
- **Risiko 3 (Penanda + Backup Hilang Bersamaan):** Apabila operator atau proses eksternal secara manual menghapus folder `.cache/` saat staging masih aktif, status historis pra-staging tidak dapat direkonstruksi otomatis dan deploy akan berhenti fail-closed (`0 PUT`) sampai operator memeriksa guild commands secara manual.
- **Koordinasi:** Dokumentasikan seluruh keluaran eksekusi tahap 1-4 dan hasil checklist Discord pada `TODO.md` (jangan mencentang kotak pengujian sebelum perintah terkait benar-benar lulus di hosting/Discord).
