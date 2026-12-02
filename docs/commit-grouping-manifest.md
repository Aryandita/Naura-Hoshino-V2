# Manifest Pengelompokan Commit Naura Hoshino V2

Dokumen ini mengelompokkan **100% perubahan working tree** pasca pembersihan Milestone M4 menjadi **5 commit tematik yang saling eksklusif (mutually exclusive)** siap untuk staging bertahap dan review PR. Working tree sengaja **dibiarkan belum di-commit** untuk peninjauan pengguna.

- **Tanggal Pembuatan:** 2026-12-01
- **Status Working Tree (`git status --short`):** `1,204` entri (`653 M`, `341 D`, `210 ??` termasuk berkas ini)
- **Status Terperinci (`git status --short -uall`):** `1,371` berkas (`653 M`, `341 D`, `377 ??` termasuk berkas ini)
- **Aturan Dasar:** Tidak ada berkas yang muncul di lebih dari satu kelompok; gabungan kelima kelompok mencakup seluruh entri `git status --short` tepat 1:1.

> [!WARNING]
> **Blocker Aktif M2-Assets (Canva MCP Auth):**
> Ekspor aset dari desain Canva `DAHcJpxH6Og` (`https://www.canva.com/d/UtMQBxBpzf6BZvG`) saat ini tertunda menunggu autentikasi/sign-in plugin Canva MCP. Aset berikut belum tersedia di working tree dan perlu ditambahkan pada tindak lanjut Commit 2 setelah Canva MCP aktif:
>
> - **18 Ikon Batch-2 (`u12` & `u13`):** master `512x512` di `assets/emojis/PNG/<key>.png` dan ikon Discord `128x128` (`< 256 KB`) di `assets/emojis/naura_custom/<key>.png` (`ui_party`, `rpg_castle`, `ui_user`, `rpg_scroll`, `ui_palette`, `ui_location`, `ui_crown`, `ui_cart`, `ui_alarm`, `ui_search`, `arcade_hanafuda`, `ui_calendar`, `ui_gear`, `ui_trash`, `rpg_droplet`, `ui_info`, `ui_rocket`, `ui_link`).
> - **5 Potret NPC Story (`1024x1024` transparan RGBA):** `assets/survival/roam/npcs/<id>/<id>_neutral.png` untuk `kang_deden`, `dimas`, `nadia`, `raka`, dan `mira`.
> - **Keamanan Runtime:** Seluruh 18 kunci baru pada `src/config/ui/customEmojis.js` dan `src/config/ui/customEmojis.template.js` (`158 -> 176` total, `91 -> 109` blok Unicode replacement) memakai `:ID_PLACEHOLDER>` yang otomatis jatuh kembali ke Unicode di `ui.getEmoji(...)` hingga PNG diekspor dan diunggah ke Discord.

---

## Ringkasan 5 Commit Tematik

| #         | Slug Commit                      | Fokus Utama                                                                                               | `git status --short` (`M` / `D` / `??`) | `-uall` Berkas (`M` / `D` / `??`) |
| --------- | -------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------- |
| 1         | `visual-assets-restyle`          | Aset visual, token desain, UI frontend dashboard M1 & test visual Playwright                              | **167** (`119` / `6` / `42`)            | **169** (`119` / `6` / `44`)      |
| 2         | `emoji-wiring-and-npc-portraits` | Registrasi custom emoji (`158->176`), ekspresi Naura, potret NPC & wiring `ui.getEmoji()` aman            | **735** (`372` / `335` / `28`)          | **892** (`372` / `335` / `185`)   |
| 3         | `security-and-dashboard-https`   | Proxy HTTPS, perbaikan port `0`, teardown server bersih, keamanan Android WebView, TLS & transaksi atomik | **213** (`112` / `0` / `101`)           | **213** (`112` / `0` / `101`)     |
| 4         | `prologue-vn-and-staging`        | Engine Prolog VN slice-of-life, data 53 NPC & isolasi staging terhost                                     | **55** (`22` / `0` / `33`)              | **55** (`22` / `0` / `33`)        |
| 5         | `ci-hygiene-and-cleanup`         | Kebersihan repo M4, ESLint 0 warning, tooling QA/build, suite E2E acceptance & manifest ini               | **34** (`28` / `0` / `6`)               | **42** (`28` / `0` / `14`)        |
| **Total** | **5 Commit**                     | **100% Working Tree Tercakup (0 duplikat, 0 terlewat)**                                                   | **1,204** (`653` / `341` / `210`)       | **1,371** (`653` / `341` / `377`) |

---

## Target Terproteksi & Kebersihan Disk

Seluruh target preservasi berikut terverifikasi utuh setelah pembersihan M4:

- `assets/naura_gallery/`: seluruh **36** foto original `*20260725*` utuh (ditambah 2 berkas kurasi baru `Naura_Hoshino_Gift_Atelier_2026.jpeg` dan `Naura_Hoshino_Stage_Performance_2026.jpeg`).
- `assets/general/qris.jpg` dan `assets/general/MC_Logo.jpg`: utuh.
- `android/`: `android/.gitignore` dan `android/app/src/main/java/com/naura/dashboard/MainActivity.kt` dipertahankan di Commit 3 & Commit 5; seluruh **63** berkas tracked di `android/app/src/main/assets/` utuh (`0 M`, `0 D`); **93** entri build Vite tak terlacak di `android/app/src/main/assets/` telah dibersihkan via `git clean -fd android/app/src/main/assets/`.
- `.kilo/worktrees/first-gram/`: utuh (`0` entri pada `git status`).
- `src/downloader/ffmpeg-test-aQOcBG/`: tidak ada di pohon kerja.
- `tests/e2e_acceptance/`: tidak dimodifikasi oleh M4 (read-only accounting pada Commit 5).

---

## Rincian Tiap Commit & Perintah Staging

Catatan PowerShell / POSIX: gunakan `git add -A -- ...` agar berkas bertanda `M`, `D`, dan `??` ikut ter-stage sesuai daftar path masing-masing commit.

### Commit 1: `visual-assets-restyle` (167 entri `--short` / 169 berkas `-uall`)

**Cakupan path:**

- Root & konfigurasi desain: `DESIGN.md`, `playwright.config.js`, `src/config/tokens/designTokens.js`, `src/config/ui/assets.js`, `src/config/discordActivityManifest.json`
- Aset visual: `assets/core/**`, `assets/dashboard/**`, `assets/discord_profile/**`, `assets/economy/**`, `assets/fonts/**`, `assets/general/**`, `assets/images/**`, `assets/maps/**`, `assets/music/**`, `assets/naura_gallery/**`
- Frontend dashboard & build Vite: `dashboard/public/**` (termasuk penghapusan `dashboard/public/assets/core/avatar.png`), `dashboard/src/**` (termasuk perbaikan tag `portfolio.html` & formatting Prettier), `dashboard/tests/**` (termasuk `e2e/visual.spec.js`), `dashboard/vite.config.mjs`, `dashboard/vite.trivia.config.mjs`, `dashboard/trivia-pilot.js`
- Canvas & utilitas tampilan: `src/canvas/**`, `src/utils/heroViewerBoot.test.js`, `src/utils/dashboardRouting.test.js`
- Skrip & dokumentasi frontend: `scripts/build-dashboard.js`, `scripts/build_m3_assets.js`, `scripts/package-trivia-pilot.js`, `scripts/start-dashboard-preview.js`, `scripts/benchmark-dashboard-http.js`, `docs/dashboard-performance-baseline.md`, `docs/gemini-discord-activity-minigames.md`

```bash
git add -A -- \
  DESIGN.md playwright.config.js \
  src/config/tokens/designTokens.js src/config/ui/assets.js src/config/discordActivityManifest.json \
  assets/core assets/dashboard assets/discord_profile assets/economy assets/fonts \
  assets/general assets/images assets/maps assets/music assets/naura_gallery \
  dashboard/public dashboard/src dashboard/tests \
  dashboard/vite.config.mjs dashboard/vite.trivia.config.mjs dashboard/trivia-pilot.js \
  src/canvas src/utils/heroViewerBoot.test.js src/utils/dashboardRouting.test.js \
  scripts/build-dashboard.js scripts/build_m3_assets.js scripts/package-trivia-pilot.js \
  scripts/start-dashboard-preview.js scripts/benchmark-dashboard-http.js \
  docs/dashboard-performance-baseline.md docs/gemini-discord-activity-minigames.md
```

---

### Commit 2: `emoji-wiring-and-npc-portraits` (735 entri `--short` / 892 berkas `-uall`)

**Cakupan path:**

- Aset emoji & ekspresi: `assets/emojis/**` (`Container/`, `PNG/`, `naura_custom/`, serta penghapusan `export/`, `naura_art_128/`, `source/`, `spritesheets/`), `assets/Naura_Expression/**`
- Potret karakter survival: `assets/survival/characters/gatot_profile_v2.png`, `assets/survival/characters/ningsih_profile_v2.png`
- Registrasi emoji & dokumentasi (`158 -> 176`): `src/config/ui.js`, `src/config/ui/customEmojis.js`, `src/config/ui/customEmojis.template.js`, `src/config/ui/emojis_base.js`, `src/config/ui/emojis_game.js`, `src/config/ui/emojis_media.js`, `src/utils/nauraExpression.js`, `docs/CUSTOM_EMOJI_LIST.md`, `scripts/verify-custom-emojis.js`
- Konsumen UI Discord: `src/interactions/**`, `plugin/admin/**`, `plugin/ai/**`, `plugin/card/**`, `plugin/core/**`, `plugin/economy/**`, `plugin/minigames/**`, `plugin/music/**`, `plugin/naura/**`, `plugin/owner/**`, `plugin/premium/**`, `plugin/utility/**`, `plugin/arcade/arcade.js`, `plugin/arcade/arcade.test.js`, `plugin/arcade/helpers/minigameShared.js`, `plugin/arcade/subcommands/{math,rps,tictactoe,trivia,wordle}.js`, dan seluruh `plugin/survival/subcommands/*.js` **kecuali** `plugin/survival/subcommands/story.js` (Commit 4)
- Pengujian emoji: `test/m1ExpressionEmojis.test.js`, `test/m2CategoryEmojis.test.js`, `test/m3ManifestConfig.test.js`, `test/m2Batch2RegistryAndSlashSafety.test.js`, `tests/adversarial/m4_emojis_stress.test.js`, `tests/e2e/emojis.test.js`, `src/survival/engines/currencyEmoji.test.js`

```bash
git add -A -- \
  assets/emojis assets/Naura_Expression \
  assets/survival/characters/gatot_profile_v2.png assets/survival/characters/ningsih_profile_v2.png \
  src/config/ui.js src/config/ui/customEmojis.js src/config/ui/customEmojis.template.js \
  src/config/ui/emojis_base.js src/config/ui/emojis_game.js src/config/ui/emojis_media.js \
  src/utils/nauraExpression.js docs/CUSTOM_EMOJI_LIST.md scripts/verify-custom-emojis.js \
  src/interactions plugin/admin plugin/ai plugin/card plugin/core plugin/economy \
  plugin/minigames plugin/music plugin/naura plugin/owner plugin/premium plugin/utility \
  plugin/arcade/arcade.js plugin/arcade/arcade.test.js plugin/arcade/helpers/minigameShared.js \
  plugin/arcade/subcommands/math.js plugin/arcade/subcommands/rps.js \
  plugin/arcade/subcommands/tictactoe.js plugin/arcade/subcommands/trivia.js \
  plugin/arcade/subcommands/wordle.js \
  "plugin/survival/subcommands/*.js" ":(exclude)plugin/survival/subcommands/story.js" \
  test/m1ExpressionEmojis.test.js test/m2CategoryEmojis.test.js \
  test/m3ManifestConfig.test.js test/m2Batch2RegistryAndSlashSafety.test.js \
  tests/adversarial/m4_emojis_stress.test.js tests/e2e/emojis.test.js \
  src/survival/engines/currencyEmoji.test.js
```

---

### Commit 3: `security-and-dashboard-https` (213 entri `--short` / 213 berkas `-uall`)

**Cakupan path:**

- Runtime inti, konfigurasi & bahasa: `index.js`, `shard.js`, `.env.example`, `assets/language/{en,id}.json`, `src/config/{env,database,postgresTls,postgresTls.test,gitUpdate}.js`, `src/core/eventBus.js`
- Keamanan Android WebView bridge: `android/app/src/main/java/com/naura/dashboard/MainActivity.kt`, `src/utils/androidBridgeScript.test.js`
- Server dashboard, HTTPS reverse proxy & API: `dashboard/server.js`, `dashboard/serverHttpsConfig.test.js`, `dashboard/openapi.yaml`, `dashboard/middleware/**`, `dashboard/routes/**`, `dashboard/services/**`, `dashboard/sockets/**`, `dashboard/utils/**`
- Domain, model, AI, audio, downloader & services: `src/domain/**`, `src/models/**`, `src/ai/**`, `src/arcade/{arcadeEngine,triviaQuestions}.js`, `src/downloader/**`, `src/music/**`, `src/services/**`
- Managers (kecuali berkas Commit 4): seluruh `src/managers/**` **kecuali** `CommandHandler.js`, `dbMigrator.js`, `dbMigrator.test.js`, `eventLoader.js`, `languageManager.js`, `storySchemaPostgres.test.js`
- Utilitas keamanan, lock & transaksi atomik: seluruh `src/utils/**` **kecuali** berkas Commit 1 (`heroViewerBoot.test.js`, `dashboardRouting.test.js`), Commit 2 (`nauraExpression.js`), dan Commit 4 (`interactionPipeline.js`, `interactionPipeline.test.js`)
- Ekonomi survival & transaksi atomik: `src/survival/data/{adishaWorldData,bankConfig,worldMapData}.js`, `src/survival/engines/{currency,duelEngine,familyEngine,familyEngine.test,familyPersistence.test,landEngine,recyclingPoolEngine}.js`, `src/survival/helpers/{atomicShopPostgres.test,atomicShopTransaction,atomicShopTransaction.test,bankActions,commandOptimizer,infoStats,infoStats.test,marketStock,marketStock.test,npcActions,npcActions.test,shopPurchase,shopPurchaseFailure.test,shopRefundSafety.test,shopTransactionUncertain.test,specialEffects}.js`
- Skrip operasi, runbook & pengujian M3/keamanan: `scripts/{auto-update,backup-db,ensure-build,migrate,restore-db-isolated,start-dashboard,warmup-cache}.js`, `docs/{database-recovery-runbook,deployment-staging-checklist,repository-audit-2026-11-25,transaction-writer-inventory}.md`, `docs/supabase-rls-remediation.sql`, `test/{adversarial_challenge_m1_it2_2,aiOpenRouterTiering,audioPipelineCookies,backupDbScripts,envPortZero,gitUpdateAuth,minecraftVerification,playbackAndIntro,transcriptCompatibility}.test.js`, `test/survival/f04_adisha_empirical_stress.test.js`, `tests/adversarial/{m1_lavalink_reconnect_stress,m2_cookies_stress}.test.js`, `tests/e2e/{lavalink_cookies.e2e,project_audit,r1_music.e2e,r3_dashboard.e2e}.test.js`

```bash
git add -A -- \
  index.js shard.js .env.example assets/language/en.json assets/language/id.json \
  android/app/src/main/java/com/naura/dashboard/MainActivity.kt \
  src/utils/androidBridgeScript.test.js \
  dashboard/server.js dashboard/serverHttpsConfig.test.js dashboard/openapi.yaml \
  dashboard/middleware dashboard/routes dashboard/services dashboard/sockets dashboard/utils \
  src/config/env.js src/config/database.js src/config/postgresTls.js src/config/postgresTls.test.js src/config/gitUpdate.js \
  src/core/eventBus.js src/domain src/models src/ai src/arcade/arcadeEngine.js src/arcade/triviaQuestions.js \
  src/downloader src/music src/services \
  src/managers \
  ":(exclude)src/managers/CommandHandler.js" ":(exclude)src/managers/dbMigrator.js" \
  ":(exclude)src/managers/dbMigrator.test.js" ":(exclude)src/managers/eventLoader.js" \
  ":(exclude)src/managers/languageManager.js" ":(exclude)src/managers/storySchemaPostgres.test.js" \
  src/utils \
  ":(exclude)src/utils/heroViewerBoot.test.js" ":(exclude)src/utils/dashboardRouting.test.js" \
  ":(exclude)src/utils/nauraExpression.js" ":(exclude)src/utils/interactionPipeline.js" \
  ":(exclude)src/utils/interactionPipeline.test.js" \
  src/survival/data/adishaWorldData.js src/survival/data/bankConfig.js src/survival/data/worldMapData.js \
  src/survival/engines/currency.js src/survival/engines/duelEngine.js \
  src/survival/engines/familyEngine.js src/survival/engines/familyEngine.test.js \
  src/survival/engines/familyPersistence.test.js src/survival/engines/landEngine.js \
  src/survival/engines/recyclingPoolEngine.js \
  src/survival/helpers/atomicShopPostgres.test.js src/survival/helpers/atomicShopTransaction.js \
  src/survival/helpers/atomicShopTransaction.test.js src/survival/helpers/bankActions.js \
  src/survival/helpers/commandOptimizer.js src/survival/helpers/infoStats.js \
  src/survival/helpers/infoStats.test.js src/survival/helpers/marketStock.js \
  src/survival/helpers/marketStock.test.js src/survival/helpers/npcActions.js \
  src/survival/helpers/npcActions.test.js src/survival/helpers/shopPurchase.js \
  src/survival/helpers/shopPurchaseFailure.test.js src/survival/helpers/shopRefundSafety.test.js \
  src/survival/helpers/shopTransactionUncertain.test.js src/survival/helpers/specialEffects.js \
  scripts/auto-update.js scripts/backup-db.js scripts/ensure-build.js scripts/migrate.js \
  scripts/restore-db-isolated.js scripts/start-dashboard.js scripts/warmup-cache.js \
  docs/database-recovery-runbook.md docs/deployment-staging-checklist.md \
  docs/repository-audit-2026-11-25.md docs/transaction-writer-inventory.md docs/supabase-rls-remediation.sql \
  test/adversarial_challenge_m1_it2_2.test.js test/aiOpenRouterTiering.test.js \
  test/audioPipelineCookies.test.js test/backupDbScripts.test.js test/envPortZero.test.js \
  test/gitUpdateAuth.test.js test/minecraftVerification.test.js test/playbackAndIntro.test.js \
  test/transcriptCompatibility.test.js test/survival/f04_adisha_empirical_stress.test.js \
  tests/adversarial/m1_lavalink_reconnect_stress.test.js tests/adversarial/m2_cookies_stress.test.js \
  tests/e2e/lavalink_cookies.e2e.test.js tests/e2e/project_audit.test.js \
  tests/e2e/r1_music.e2e.test.js tests/e2e/r3_dashboard.e2e.test.js
```

---

### Commit 4: `prologue-vn-and-staging` (55 entri `--short` / 55 berkas `-uall`)

**Cakupan path:**

- Dokumentasi naratif & staging prolog: `TUGAS_GEMINI_NAURA.md`, `docs/alur-naratif-naura-draft.md`, `docs/codex-handover-story-vn.md`, `docs/survival-hosted-testing.md`, `docs/survival-prolog-vn.md`, `docs/survival-slice-of-life-story.md`, `docs/tugas-gemini-rollback-prolog-menyeluruh.md`, `docs/tugas-gemini-staging-discord.md`
- Fitur, isolasi staging & event loader: `src/config/{features,prologueStagingIsolation,prologueStagingIsolation.test}.js`, `src/events/**`, `src/managers/{CommandHandler,dbMigrator,dbMigrator.test,eventLoader,languageManager,storySchemaPostgres.test}.js`, `src/utils/interactionPipeline{,.test}.js`
- Plugin & engine VN story/slice-of-life: `plugin/survival/survival.js`, `plugin/survival/subcommands/story.js`, `src/survival/data/{npcs,npcGreetings,npcGreetings.test,storyData}.js`, `src/survival/data/storyDrafts/**`, `src/survival/engines/{prologueDraft.test,sliceOfLifeProgress,sliceOfLifeProgress.test,sliceOfLifeSession,sliceOfLifeSession.test,storyEngine,storyIsolatedPostgres.test,storyIsolatedStore,storyIsolatedStore.test,storyProgressCompatibility.test,visualNovelAssets.test,visualNovelRenderer}.js`, `src/survival/helpers/{npcHelpers,storyDisplayName,storyDisplayName.test,storyIntegration,survivalGroupsLife}.js`
- Skrip & pengujian staging/shim SQLite: `scripts/{cleanup-story-hosted-artifacts,run-isolated-story-tests,sqlite3-node-builtin-shim}.js`, `test/{cleanupStoryHostedArtifacts,commandHandlerEntryPoint,sqlite3NodeBuiltinShim}.test.js`

```bash
git add -A -- \
  TUGAS_GEMINI_NAURA.md \
  docs/alur-naratif-naura-draft.md docs/codex-handover-story-vn.md \
  docs/survival-hosted-testing.md docs/survival-prolog-vn.md \
  docs/survival-slice-of-life-story.md docs/tugas-gemini-rollback-prolog-menyeluruh.md \
  docs/tugas-gemini-staging-discord.md \
  src/config/features.js src/config/prologueStagingIsolation.js src/config/prologueStagingIsolation.test.js \
  src/events \
  src/managers/CommandHandler.js src/managers/dbMigrator.js src/managers/dbMigrator.test.js \
  src/managers/eventLoader.js src/managers/languageManager.js src/managers/storySchemaPostgres.test.js \
  src/utils/interactionPipeline.js src/utils/interactionPipeline.test.js \
  plugin/survival/survival.js plugin/survival/subcommands/story.js \
  src/survival/data/npcs.js src/survival/data/npcGreetings.js src/survival/data/npcGreetings.test.js \
  src/survival/data/storyData.js src/survival/data/storyDrafts \
  src/survival/engines/prologueDraft.test.js src/survival/engines/sliceOfLifeProgress.js \
  src/survival/engines/sliceOfLifeProgress.test.js src/survival/engines/sliceOfLifeSession.js \
  src/survival/engines/sliceOfLifeSession.test.js src/survival/engines/storyEngine.js \
  src/survival/engines/storyIsolatedPostgres.test.js src/survival/engines/storyIsolatedStore.js \
  src/survival/engines/storyIsolatedStore.test.js src/survival/engines/storyProgressCompatibility.test.js \
  src/survival/engines/visualNovelAssets.test.js src/survival/engines/visualNovelRenderer.js \
  src/survival/helpers/npcHelpers.js src/survival/helpers/storyDisplayName.js \
  src/survival/helpers/storyDisplayName.test.js src/survival/helpers/storyIntegration.js \
  src/survival/helpers/survivalGroupsLife.js \
  scripts/cleanup-story-hosted-artifacts.js scripts/run-isolated-story-tests.js \
  scripts/sqlite3-node-builtin-shim.js \
  test/cleanupStoryHostedArtifacts.test.js test/commandHandlerEntryPoint.test.js \
  test/sqlite3NodeBuiltinShim.test.js
```

---

### Commit 5: `ci-hygiene-and-cleanup` (34 entri `--short` / 42 berkas `-uall`)

**Cakupan path:**

- Kebijakan repo, build & lint: `.gitignore`, `.dockerignore`, `Dockerfile`, `package.json`, `package-lock.json`, `AGENTS.md`, `PRD.md`, `TODO.md`, `eslint.config.js`, `android/.gitignore`, `docs/repository-readiness.md`, `docs/commit-grouping-manifest.md`
- Tooling QA & aset: `scripts/check-em-dash.js`, `scripts/make-assets-transparent.js`, `scripts/qa-gate.js`, `scripts/run-isolated-tests.js`, `scripts/validate-locales.js`
- Pembersihan ESLint 0-warning M4 (non-story): `plugin/arcade/subcommands/{duel,edu_belanja,edu_flagrush,edu_peta,edu_sukukata,minesweeper,tod,typerace}.js`, `src/arcade/arcadeSession.test.js`, `test/{adventureDigest,adversarial_challenge_m1,arcadeGameLoops,errorHandlerThrottling,isolatedQa}.test.js`, `tests/dashboard/{dashboardPages,m2_navigation_tactile}.test.js`
- Suite E2E acceptance (read-only): `tests/e2e_acceptance/**`

```bash
git add -A -- \
  .gitignore .dockerignore Dockerfile package.json package-lock.json \
  AGENTS.md PRD.md TODO.md eslint.config.js android/.gitignore \
  docs/repository-readiness.md docs/commit-grouping-manifest.md \
  scripts/check-em-dash.js scripts/make-assets-transparent.js scripts/qa-gate.js \
  scripts/run-isolated-tests.js scripts/validate-locales.js \
  plugin/arcade/subcommands/duel.js plugin/arcade/subcommands/edu_belanja.js \
  plugin/arcade/subcommands/edu_flagrush.js plugin/arcade/subcommands/edu_peta.js \
  plugin/arcade/subcommands/edu_sukukata.js plugin/arcade/subcommands/minesweeper.js \
  plugin/arcade/subcommands/tod.js plugin/arcade/subcommands/typerace.js \
  src/arcade/arcadeSession.test.js test/adventureDigest.test.js \
  test/adversarial_challenge_m1.test.js test/arcadeGameLoops.test.js \
  test/errorHandlerThrottling.test.js test/isolatedQa.test.js \
  tests/dashboard/dashboardPages.test.js tests/dashboard/m2_navigation_tactile.test.js \
  tests/e2e_acceptance
```

---

## Verifikasi Kelengkapan Set-Partition

Untuk memverifikasi secara programatik sebelum eksekusi commit bahwa gabungan 5 kelompok di atas sama persis dengan `git status --short`:

1. Pastikan `git status --short` menampilkan `1,204` entri (`1,371` berkas pada `-uall`).
2. Pastikan setiap entri `git status --short` terpetakan ke tepat satu commit (`167 + 735 + 213 + 55 + 34 = 1,204`, dan `169 + 892 + 213 + 55 + 42 = 1,371` pada `-uall`).
3. Jalankan `node scripts/check-em-dash.js` untuk memastikan tidak ada karakter em dash (`\u2014`) di berkas manifest maupun dokumentasi lainnya.
