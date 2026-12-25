# Changelog

All notable changes to Naura Hoshino V2 will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.13.1] - 2026-12-25

### Added

- **Cafe 2-Branch Progression (`desa_sukamaju` SC <-> `kota_pratama` PD)**:
  - Added `branch`, `pratamaUnlocked`, and `uncollectedPd` columns to `src/models/UserCafe.js`, migration `v60_cafe_branches_pratama` in `src/managers/dbMigrator.js` (`sql` + `pgSql`), and applied directly to live Supabase (`public.user_cafes`).
  - Added `unlockPratamaBranch` (Lv. 3+, 100 REP, atomic `3.000 SC` + `250 PD` with compensation rollback and SC auto-cashout), `switchCafeBranch` (with auto-cashout before switching), and `unlockPratamaRecipe` in `src/survival/engines/cafeEngine.js`.
- **4 Kota Pratama Specialty Recipes & `PD_YIELD` Buff (`cafeRecipes.js`, `currency.js`)**:
  - Added `kopi_arabika_pratama` (free on Pratama license unlock, `+12% PD` buff), `rawon_iga_pratama` (`80 PD` unlock, `+40 World Boss ATK`), `nasi_liwet_salmon_pratama` (`120 PD` unlock, `+25% Profession XP`), and `es_naga_draken_pratama` (`160 PD` unlock, `+20% Dungeon Key Drop`), plus calibrated `pdPrice` on all 6 base recipes.
  - Hooked `PD_YIELD` buff multiplier into `src/survival/engines/currency.js`.

### Changed

- **Anti-Inflation PD Idle & UI (`cafeEngine.js`, `cafe.js`, `cafeCanvas.js`, `notificationCenter.js`)**:
  - Enforced `8-25 PD/jam` (12h cap) requiring active showcase stock (`0 PD/jam` when empty) when operating in Kota Pratama.
  - Updated `/survival life cafe` with **Cabang & Tema** menu, license checklist, branch switcher, `[Pratama]` tags, **Buka Resep (X PD)** action, and `SC`/`PD` displays across cook/serve/collect/visit/order.
  - Updated `src/canvas/cafeCanvas.js` branch badge/currency and `src/services/notificationCenter.js` Adventure Digest PD readiness (`>= 20 PD`).
- **3D Map POI Synchronization (`src/survival/data/worldMapData.js`)**:
  - Added `kedai_sukamaju` (**Kedai Kopi & Warung Sukamaju**) POI to `desa_sukamaju` and updated `kafe_laras` in `kota_pratama` to **Kopitiam & Kafe Laras Pratama** (removing legacy `Neo-Cyber`/`neon` phrasing).

### Tests

- Expanded `test/auctionAndCafeOverhaul.test.js` covering 10 recipes + `items.js` ingredient verification, Pratama anti-inflation PD idle math, recipe gating, 3D map POI sync, and PD Adventure Digest readiness.

---

## [2.13.0] - 2026-12-25

### Added

- **TypeRacer Canvas Anti Copy-Paste (`src/canvas/typeRaceCanvas.js`)**:
  - Renders full target quotes as high-contrast dark slate Canvas cards registered in `src/canvas/canvasWorker.js` (`renderTypeRaceCard`) with anti-OCR diagonal grid pattern and chat-based input (`90s` timer).
- **Real PvP Modes for Tic-Tac-Toe & Batu Gunting Kertas**:
  - Added full PvP invitations (Terima/Tolak), safe escrow (opponent debited only upon acceptance), turn enforcement / secret picks, timeout WO/refund handling, and settlement across `tictactoe.js` and `rps.js`.
- **Global Arcade Replay & Daily Calendar Handlers**:
  - Added `buildArcadeEndRow(gameKey)` (`Main Lagi`, `Hub Arcade`, `Profil & Saldo`) across all 15 arcade minigames with global `arcade_replay_` handler in `src/interactions/buttons/arcade.js`.
  - Added global `daily_btn_calendar_full` button handler in `src/interactions/buttons/dailyButtons.js`.
- **Regression Tests (`test/dailyAndArcadeOverhaul.test.js`)**:
  - Added 11 unit tests covering 30-day Daily SSOT, `dailyReminder.js`, `notificationCenter.js`, TypeRace Canvas PNG rendering, Minesweeper clamping/flood-fill, anagram shuffle, expanded content banks, Memory Match non-face keys, RPS/TTT PvP logic, and `buildArcadeEndRow`.

### Changed

- **DM Daily 30-Day SSOT & Notification Unification (`dailyButtonsHelpers.js`, `dailyButtons.js`, `daily.js`, `notificationCenter.js`, `dailyReminder.js`, `dailyNotify.js`)**:
  - Removed stale 7-day duplicate reward table (`1.000-10.000 SC`, `Jackpot Kosmik`) and unified `/daily` plus DM claim buttons onto `src/domain/dailyClaim.js` (`CYCLE_DAYS = 30`).
  - Updated `notificationCenter.js` to 30-day cycle, default `Kedai Kopi Sukamaju`, `SC` currency, `/survival life cafe`, and `/survival profile quest`.
  - Replaced legacy `EmbedBuilder` hourly `work`/`mining` DM in `dailyReminder.js` with unified **Adventure Digest (Components V2)** and updated `dailyNotify.js` to Components V2 synced with `notification_prefs.daily_streak`.
- **TypeRacer Calibrated Rewards & Adisha Lore (`src/services/typeRaceEngine.js`, `plugin/arcade/subcommands/typerace.js`)**:
  - Replaced neon/cyberpunk quotes with Naura Wilds & Dunia Adisha quotes (ID & EN, 6 per tier), added `normalizeDifficulty()`, and calibrated MP rewards to `15-45 MP` (Easy 15-25, Medium 20-35, Hard 25-45, VIP +25%, bet 2x/2.2x).
- **Expanded Arcade Content Banks & Visual Polish**:
  - Expanded Wordle to 137 valid 5-letter KBBI words (removed typo `LEMAR`) with custom visual tiles (`greenping`, `yellowping`, `offline`), Tebak Gambar to 20 HTTP-200 verified Unsplash images with synonyms, TTS to 16 entries, Anagram to 53 words, Hangman to 34 words with categories, and Memory Match to 6 pure object custom emoji keys.

### Fixed

- **Minesweeper**: Clamped board size to Discord API limits (`3x3` to `5x5`, default `4x4` with 3 bombs and Gali/Bendera toggle + Menyerah row for size `<= 4`) and guarded `floodReveal` against bomb cells.
- **Tebak Gambar**: Rendered `gameData.url` directly in container via `topBannerAttachmentName`.
- **Duel PvP**: Fixed escrow so opponent MP is debited only after clicking **Terima**, with atomic challenger refund on decline/timeout/insufficient balance.
- **Tebak Kata (Anagram)**: Fixed shuffle comparison without spaces and normalized Indonesian difficulty names.
- **Legacy Cleanup**: Removed raw Unicode fallback emojis and outdated `NSF` comments in `src/arcade/arcadeEngine.js`, `src/arcade/arcadeShop.js`, `src/interactions/buttons/arcade.js`, `typeRaceButton.js`, and `typeRaceModal.js`.

---

## [2.12.0] - 2026-12-24

### Added

- **Real Active Cafe Buffs (`src/survival/helpers/cafeBuffHelper.js`)**:
  - Persists active culinary buffs in `survival.rpg_state.cafeBuff` and hooks them directly into `survivalLeveling` (`PROFESSION_XP`), `currency` (`FRAGMENT_YIELD`), `dungeonRewards` (`DUNGEON_PASS_DROP`), `worldBossEngine` (`RAID_DAMAGE`), and `/survival profile info`.
- **Database Migration `v59_retheme_user_cafes_nusantara` (`src/managers/dbMigrator.js`)**:
  - Migrated live Supabase `public.user_cafes` column defaults and existing row data to canonical Nusantara/Adisha recipe and theme IDs, mirrored in `dbMigrator.js` (`sql` + `pgSql`).
- **Regression Tests (`test/auctionAndCafeOverhaul.test.js`)**:
  - Added tests verifying canonical cafe theme/recipe alignment, buff expiration/multiplier math, 100%/25% idle revenue cap, Auction DB currency enum mapping, `takeItemsAtomic().ok` anti-duplication, and atomic dual-settlement on claim.

### Changed

- **Kedai & Kopitiam Adisha (`/survival life cafe`, `cafeRecipes.js`, `cafeEngine.js`, `cafeCanvas.js`)**:
  - Re-themed all 6 recipes (`kopi_gula_aren`, `soto_mie_pratama`, `es_dawet_rimba`, `nasi_bakar_adisha`, `es_campur_khulkhas`, `wedang_jahe_tambang`) and 3 unlockable interior themes (`KEDAI_SUKAMAJU`, `KOPITIAM_PRATAMA`, `SERAMBI_KHULKHAS`), updated Canvas card styling, added Daily Craving (`1.5x SC` & `2x REP`), daily 3-serve `+1 VB` milestone, 12-hour capped idle revenue (`100%` active showcase / `25%` resting), paginated Cook catalog, and P2P **Kunjungi Kedai Lain** directory.
- **Bursa Lelang & Transfer SC P2P Hub (`/survival economy auction`)**:
  - Rebuilt into a unified 4-tab paginated Components V2 hub (**Bursa Aktif**, **Pasang Lelang**, **Klaim & Lelangku**, **Transfer SC P2P**) with economy action-row shortcut in `src/utils/survivalUIHelper.js`.
- **Help & Survival Guide Synchronization (`helpView.js`, `guide.js`, `commandRegistry.js`, `id.json`, `en.json`)**:
  - Updated quick-start overview, all 5 Survival Academy chapters, and help dictionaries to accurately cover all 7 Benua Adisha regions, 5 currencies (`SC`, `PD`, `VB`, `BA`, `MP`), 30-day `/daily`, `/arcade shop`, Kedai Kopitiam, and Bursa Lelang P2P.

### Fixed

- **Auction Security & Schema Bugs (`plugin/survival/subcommands/auction.js`)**:
  - Fixed DB currency enum mapping (`SC`/`nsf`, `PD`/`coin`), `takeItemsAtomic().ok` anti-duplication check, atomic dual-settlement so winner items and seller payouts always complete regardless of claim order, and `auc.id` autocomplete lookup.
- **Legacy Cafe ID Removal (`STALE_CAFE_IDS=0`)**:
  - Removed all legacy cyber/neon/maid recipe and theme IDs across `cafeRecipes.js`, `UserCafe.js`, `cafeEngine.js`, `cafe.js`, `search.js`, and `itemEmojiResolver.js`.

---

## [2.11.0] - 2026-12-24

### Added

- **Kios Hadiah Arcade (MP) (`src/arcade/arcadeShop.js`, `/arcade shop`)**:
  - Added 14 anti-inflation MP prizes (`40 MP` to `1.800 MP`, including `1x VB` voucher exchange at `400 MP`, dungeon keys, dating tickets, streak shields, skill books, and 3 unique profile banners) with atomic `executeAtomicPayment` and duplicate banner protection.
  - Wired **Tukar Hadiah MP** buttons into `/arcade hub`, `/arcade profile`, and `src/interactions/buttons/arcade.js`.
- **30-Day Daily Login Calendar (`src/domain/dailyClaim.js`, `plugin/utility/daily.js`)**:
  - Expanded daily login rewards from 7 to 30 varied days (`SC`, `PD`, `VB`, `MP`, `BA` on Day 30, real items via `addItemsAtomic`, and `2x streak_shield`) with a 10-day active window, `Progres Bulanan` bar, and ephemeral `Kalender 30 Hari` full view.
- **4-Currency Gacha Banner (`src/survival/data/gachaBanners.js`, `plugin/survival/subcommands/gacha.js`)**:
  - Added `adisha` banner (`1 BA`, pity `5`, Legendary 65% / Mythic 35%) and ID/EN rarity alias pools so no rarity bucket is ever empty.
- **Regression Tests (`test/economyPriceCalibration.test.js`, `test/daily30Calendar.test.js`)**:
  - Added automated coverage for zero buy-to-sell arbitrage across all 7 regional shops and market (including Midas 1.5x), bulk market buy/sell, 4-currency gacha pools, atomic arcade shop redemption, and RoleShop currency normalization.

### Changed

- **Unified Paginated Catalog, Bulk Quantity & Confirmation UX (`src/survival/helpers/shopCatalogView.js`)**:
  - Upgraded `/survival consume`, `/survival shop`, `/survival market` (buy & sell), `/survival gacha`, `/arcade shop`, `/cosmetic shop`, `/roleshop buy`, and `/survival roam` shops to share numbered 6-item paginated catalogs with uncut descriptions, chat number/qty input (`1 5` / `1x5`), **Pilih Nomor** & **Atur Jumlah** modals, and confirmation screens before atomic execution.
- **Anti-Inflation 5-Currency Calibration & Zero Arbitrage (`src/survival/helpers/marketStock.js`, `src/survival/data/shopStock.js`, `src/survival/data/achievementsData.js`)**:
  - Eliminated all 113 buy-to-sell arbitrage loops in `marketStock.baseSellPrice()` against all 7 regional SC shops, Kota PD items, and VB coupon items (safe even with Midas Gloves 1.5x).
  - Added full uncut descriptions for all 4 Kota properties/vehicles and calibrated achievement `TIER_REWARDS` across all 5 currencies.
  - Added bulk quantity support in `marketStock.buy()`/`sell()`, `shopPurchase.buy()`, and `consumeItem()`.

### Fixed

- **RoleShop & Gacha Currency Bugs (`src/interactions/buttons/roleshop.js`, `src/survival/data/gachaBanners.js`)**:
  - Fixed RoleShop SC payment mismatch (`"nsf"` vs `"SC"`) via `normalizeRoleShopCurrency()` accepting `sc`/`nsf`, `coin`/`pd`, and `coupon`/`vb`.
  - Fixed Gacha `gold` banner currency key (`starFragments` -> `fragment`) and stray markdown asterisks on `/survival consume` stamina tier bonus.
- **Emoji Alignment & Missing Alias Cleanup (`src/config/ui/emojis_*.js`, `src/utils/containerEmojiNormalizer.js`)**:
  - Repaired all 38 missing `ui.getEmoji` aliases (`MISSING_GETEMOJI_COUNT=0`), expanded pure-object Unicode normalizer mappings (`371` active Discord emoji IDs intact), and aligned `Desa Sukamaju` naming in `shopkeepers.js` and `wallet.js`.

---

## [2.10.0] - 2026-12-23

### Added

- **Interactive 3D Continent Map of Benua Adisha (`dashboard/src/components/AdishaMap3D/`)**:
  - Added 7 full-quality headless Blender 4.2 full-island `.glb` dioramas (`assets/maps/adisha_3d/island_*.glb`, `1.54 MB` total) with beveled PBR materials and zero compression loss.
  - Implemented precision shore-to-shore architectural bridges (`BRIDGE_SHORE_FACTOR = 0.88`, `computeBridgeSpan`, `getRegionBridgeGates`) eliminating island-interior collisions and relocating Desa Lauh Than's lighthouse onto a dedicated Southwest coastal headland.
  - Added dynamic time-of-day lighting (`Pagi`/`Siang`/`Sore`/`Malam`) with soft radial-gradient particles, live Blender-pivoted node animations (windmill blades, bobbing sailboat, roundabout city cars, rotating lighthouse beam), category filter bar, 2-stage LOD collision-culled pins with auto-flipping tooltips, and 2.5D fallback toggle (`Mode Ringan (2.5D)`), shared across `/adisha-map` and `/survival-map`.
  - Added unit tests in `dashboard/tests/adishaMap3dData.test.js` verifying canonical `Desa Sukamaju` naming, non-overlapping unified catalog coordinates, shore-to-shore bridge geometry, and `.glb` asset integrity/budgets.

### Changed

- **Canonical Region Rename (`Desa Adisha` -> `Desa Sukamaju`) & Live API Sync**:
  - Renamed `Desa Adisha` and `Balai Desa Adisha` to **Desa Sukamaju** and **Balai Desa Sukamaju** across `src/survival/data/adishaWorldData.js`, `src/survival/data/worldMapData.js`, `dashboard/src/pages/adisha-map.html`, and `dashboard/src/pages/survival-map.html` while keeping `Adisha` as the continent name.
  - Enriched `GET /world/adisha-map` (`dashboard/routes/survival.js`) with `worldPois` and `weather`, and rebuilt production dashboard assets at `v2.10.0`.

---

## [2.9.0] - 2026-12-23

### Added

- **2.5D Isometric Continent Map of Benua Adisha (`assets/maps/adisha_isometric_25d.png`)**:
  - Added a text-free, zero-radar `1344x756` lossless PNG isometric diorama map served directly at `/assets/maps/adisha_isometric_25d.png`.
  - Aligned all 7 canonical regions across `src/survival/data/worldMapData.js` and `adishaWorldData.js`, updating `istana_draken` display to **Kampus Universitas Draken** (with alias support) and adding **Kawasan Tambang Raksasa** (`tambang_raksasa`).

### Changed

- **Radar-Free Map Pages & Route Cleanup (`dashboard/src/pages/survival-map.html`, `adisha-map.html`, `dashboard/server.js`)**:
  - Replaced legacy satellite/radar backgrounds, scanlines, rings, crosshairs, sweeps, and sonar pulses with clean isometric map framing across all 7 regions.
  - Fixed POI detail bindings, dynamic `maxHp`/`maxStamina` vital percentages, `hutan_dha_mhai`/`desa_lauh_than` typos, `#adishaZoomIndicator`, `.zoom-detailed`, and redirected obsolete `/room` and `/realm` routes to `/adisha-map`.
  - Rebuilt production dashboard bundle (`dashboard/dist` and `dashboard/public/vendor/tailwind-built.css`) at `v2.9.0`.

---

## [2.8.1] - 2026-12-23

### Fixed

- **Web Dashboard Multi-DB Sync (Supabase PostgreSQL / MongoDB / SQLite)**:
  - Fixed Supabase REST fallback queries (`console.js` paranoid `deletedAt IS NULL` filter and full-table `sumQuery`), dialect-aware `Op.iLike`/`Op.like` in `tickets.js`, and isolated `UserSurvival` read failures from corrupting `dbSumsOk` in `economy.js`.
  - Removed synthetic/hardcoded fallbacks across `analytics.js`, `ai.js`, `public.js` (real `selfRank` lookup), `portfolio.js`, and `activity.js` (real `arcadeContract` leaderboard, honest empty territory fallback, `inGameDay`, `?? 100` zero vitals, dynamic `maxHp`/`maxStamina`).
  - Fixed `sockets/index.js` virtual column ordering (`sukamajuCoins`), `survival.js` (`hp`, `inventory`, `mutateUserSurvivalJson`), and marketplace buyout PD vs SC debit/credit separation.
- **Frontend Contracts & 5 Official Currencies (`SC`, `PD`, `VB`, `BA`, `MP`)**:
  - Fixed `settings.js` POST payload (`JSON.stringify(updates)`), `feed.html` (`/api/feed`), `economy.js` (default Socket.IO namespace `io()`, transfer `target` + `requestId` UUID), and `leaderboard.js` (`io()`, `/u/${userId}`).
  - Replaced phantom currencies (`VP`, `BP`, `AC`, `Premium Tokens`) on `economy.html` and `leaderboard.html` with live `/api/user/economy` balances across all 5 official currencies, and updated legacy `Naura Coins` / `NC` / `NSF` / `Star Fragments` labels across dashboard pages and widgets.

---

## [2.8.0] - 2026-12-23

### Added

- **Achievement System V2 Overhaul (`src/survival/data/achievementsData.js`, `achievementEngine.js`, `achievementTracker.js`, `plugin/survival/subcommands/achievements.js`)**:
  - Rebuilt the single source of truth catalog to **32 achievements** across 4 balanced categories (`Survival & Adisha`, `Tempur & RPG`, `Ekonomi 5 Mata Uang`, `Arcade, Daily & Sosial`; 8 tiers per category) with pure-object icons and atomic one-time tier rewards.
  - Upgraded `/survival profile achievements` into an interactive Hall of Fame featuring Batch V7 seamless progress bars and category filters.
  - Updated Dashboard achievement surfaces (`achievements.html`, `profile.html`, `profile.js`, `dashboard/routes/public.js`, `dashboard/routes/user.js`) to read directly from the 32-item SSOT catalog with zero legacy ID drift.

### Fixed

- **Atomic Silent Unlock Guard (`achievementHelper.js`, `achievementTracker.js`)**:
  - Enforced `{ silent: true }` when awarding achievements from read/background paths so `UserSurvivals.updatedAt` stays accurate, and cleaned unused `achievementHelper` imports in `chop.js`, `fish.js`, and `mine.js`.

---

## [2.7.3] - 2026-12-23

### Added

- **Batch V7 Seamless Progress Bar Emojis (`assets/emojis/v7_progress/`, `src/config/ui/`)**:
  - Added and activated 13 full-bleed `0px`-gap custom progress bar emojis (`pbar_*`) uploaded to Discord Developer Portal (`371` active emojis: `67` core + `304` `unicodeReplacement`).
  - Added `ui.buildProgressEmojiBar()` and wired seamless bars into `/survival profile info` XP progression (8 segments Gold) and `/daily` streak tracker (7 segments Sakura to Gold).

### Changed

- **Emoji & Registry Guardrails (`test/emojiSemanticPolicy.test.js`, `test/m2Batch2RegistryAndSlashSafety.test.js`)**:
  - Updated registry parity checks to validate all `371` active Discord emoji IDs with zero placeholders.

---

## [2.7.2] - 2026-12-23

### Removed

- **Outdated Command Cleanup (`plugin/`, `test/plugin/ai_transcribe.test.js`)**:
  - Removed 17 dead, orphan, or duplicate command/helper modules (plus obsolete `ai_transcribe.test.js`), freeing slash command quota from `98/100` to `93/100`.
  - Consolidated `/faq` into `/knowledge`, `/admincosmetic` into `/owner cosmetic`, and `plugin/admin/report.js` into `reportMessage.js`.

### Fixed

- **Dead Buttons, Routing & Help Sync (`src/interactions/buttons/utilityQuickButtons.js`, `plugin/utility/`, `assets/language/{id,en}.json`)**:
  - Wired 8 previously dead utility quick buttons (registry `120 -> 128`), moved `tarot.js` to `plugin/utility/subcommands/tarot.js` with V2 image fix, and fixed `/rpg custom-dungeon` kebab-case routing.
  - Fixed `levelrole.js`, `sticky.js`, `room.js`, pruned stale references in `CommandHandler.js`, `prefixCommand.js`, and `features.js`, and synced `/core help` entries.

---

## [2.7.1] - 2026-12-23

### Fixed

- **Arcade Interpolation Bugs & Missing Locale Keys (`plugin/arcade/`, `assets/language/{id,en,es,ja}.json`)**:
  - Fixed uninterpolated `{amount}` and `{balance}` placeholders on Arcade daily claim and insufficient-balance notices.
  - Added 4 missing locale keys (`failed`, `invalid_user`, `claim_unavailable`, `no_data`) across all 4 language dictionaries.

### Changed

- **100% MP-Only Arcade Economy & V2 Container Polish (`src/arcade/arcadeEngine.js`, `plugin/arcade/`, `src/interactions/modals/typeRaceModal.js`)**:
  - Removed remaining `starFragments` / `SC` / `NSF` payouts across Arcade subcommands and modals so all Arcade rewards exclusively use Medali Permainan (`MP`).
  - Deduplicated educational quiz runners into `plugin/arcade/helpers/eduQuizRunner.js` and polished `claimDaily`, `showHub`, `showProfile`, and `showLeaderboard` Components V2 layouts.

---

## [2.7.0] - 2026-12-23

### Added

- **Survival Vitals Rebalance: Action-Only / Buff-First / Opt-In Difficulty (`difficultyHelper.js`, `survivalVitals.js`, `survivalVitalDecay.js`, `survivalTime.js`)**:
  - Updated 4 difficulty modes to balanced Risk-vs-Reward: `Mudah` (`1.0x` XP/SC/PD, `0` passive decay, no pass-out/block, `1.25x/1.5x` stamina at 0), `Normal` (`1.05x` XP/SC/PD, `0` passive decay, no pass-out/block, `1.5x/2.0x` stamina at 0), `Sulit` (`1.15x` XP/SC/PD, light decay floor `20`, `1.75x/2.25x` stamina at 0, clinic `250 SC / 25 PD`), and `Ekstrim` (`1.30x` XP / `1.25x` SC/PD, active decay floor `10`, `1.5x` shop prices, `2.0x/2.5x` stamina at 0, clinic `250 SC / 25 PD`).
  - Added `0` passive HP and stamina drain offline across all modes (including `Ekstrim`), plus tiered silent shelter recovery (`gudang`/`kos`: `+10 stamina / +5 HP`, `rumah`/`mansion`: `+15 stamina / +10 HP`).
  - Added Buff-First Well-Fed status helpers (`getWellFedStatus`, `calculateVitalRewardBonus`, `getEffectiveStaminaCost`, `applyWorkStudyZeroVitalStamina`): `Prima` (`>= 80`: `+15% XP`, `+10% SC/PD`), `Bugar` (`>= 50`: `+5% XP`, `+5% SC/PD`), `Normal`, and `Lelah` (`0`: no output penalty, scaled stamina cost).
  - Applied additive stacking (`1 + difficulty + wellFed`) with `Math.round` (min `+1` when `baseAmount >= 10` and bonus `> 0`) exclusively to `SC` and `PD` across active survival rewards (`VB`, `BA`, and `MP` remain untouched).
- **Difficulty Selector in Balai Desa & Onboarding (`plugin/survival/subcommands/town.js`, `playerOnboardingEngine.js`, `onboardingButton.js`)**:
  - Added `Mode Kesulitan` button and `town_set_difficulty` select menu in `/survival town` (`Mudah <-> Normal` free switch; `24h` cooldown for entering/leaving `Sulit`/`Ekstrim`, blocked in prison) and initial difficulty picker during `/survival start`.
- **Canva V6 Seamless Vital Bars & Status Badge Emojis (`assets/emojis/v6_canva/`, `src/config/ui/`, `src/utils/survivalUIHelper.js`)**:
  - Added and activated 15 pure-object custom emojis in Discord Developer Portal (`358` active IDs, `0` face icons on buttons/selects): 12 full-bleed `0px`-gap bar segments (`vbar_red_{l,m,r}`, `vbar_orange_{l,m,r}`, `vbar_green_{l,m,r}`, `vbar_empty_{l,m,r}`) and 3 Canva icons (`vital_prima`, `vital_bugar`, `vital_lelah`).
  - Added `buildSeamlessEmojiBar()` (`<= 30%` red, `31-74%` orange, `>= 75%` green) and updated `buildSurvivalHUD()` across `/survival info` and `/survival hub`.

### Fixed

- **Root Cause of Continuous Passive Vital Drain**:
  - Passed `{ silent: true }` in non-survival/read-side `UserSurvival` updates (`src/services/voiceRewards.js`, `src/domain/dailyClaim.js`, `src/interactions/buttons/dailyButtons.js`, `plugin/survival/subcommands/info.js`, and `checkAndRescueDeadEnd` in `src/survival/helpers/survivalVitals.js`) so `UserSurvivals.updatedAt` no longer self-feeds the 30-minute decay cron.
  - Tightened `ACTIVE_WINDOW_MS` to `1 hour` and lowered clinic rescue penalty from `500 SC / 50 PD` to `250 SC / 25 PD`.
  - Restored affected production survival row in Supabase and updated unit/guardrail tests across `test/emojiSemanticPolicy.test.js`, `test/survivalCronAndVoteFix.test.js`, `test/cronShutdownAndBatching.test.js`, `src/survival/helpers/survivalVitals.test.js`, `src/survival/engines/survivalLeveling.test.js`, and `src/utils/survivalUIHelper.test.js`.

---

## [2.6.2] - 2026-12-22

### Fixed

- **Canva V5 Currency & UI Emoji Refresh (`assets/emojis/v5_canva/`, `src/config/ui/`, `src/survival/engines/currency.js`)**:
  - Replaced legacy non-Canva currency emojis (`NauraStarFragment`, `NauraCoin`, `NauraCoupon`) and 2 blank/broken icons (`ui_wrench`, `ui_qr`) in the Discord Developer Portal (`343` active emojis, `1,657` slots available).
  - Generated and uploaded 4 crisp `128x128` RGBA Canva icons: `NauraSukamajuCoin` (`1584869499423957022`), `NauraPratamaDollar` (`1584869504402596013`), `ui_wrench` (`1584869510702178324`), and `ui_qr` (`1584869515936796773`).
  - Mapped Voucher Beasiswa (`VB`) / `coupon` to `shop_voucher` (`1578219594894680164`), preserving `NauraAdishaDiamond` (`BA`) and `NauraGameMedal` (`MP`).
- **Complete Removal of User-Facing `NSF` / `Star Fragments` Labels & Swapped Icons**:
  - Updated 34+ files across `plugin/`, `src/`, `src/canvas/`, and `assets/language/{id,en,ja,es}.json` to use `SC` / `Sukamaju Koin` and fixed misplaced diamond/star emojis in `roleShop.js`, `arcade.js`, `bossCanvas.js`, `premiumTrialView.js`, `card.js`, `predict.js`, `minecraft.js`, and `season.js`.
  - Preserved internal database column names (`starFragments`, `coupons`, `adishaDiamonds`) and API JSON fields for zero breaking changes.
- **Guardrail Tests (`test/emojiSemanticPolicy.test.js`)**:
  - Blocked all 5 deleted IDs, asserted all 5 currency emojis are unique and match their official Canva names, and guarded against future `NSF`/`Star Fragment` user-facing leaks in `plugin/` and locales.

---

## [2.6.1] - 2026-12-19

### Performance & Accessibility

- **Deferred Motion Bootstrap (`dashboard/src/js/consoleShell.js`)**:
  - Scheduled `/vendor/naura-motion.bundle.js` initialization after initial paint via `requestAnimationFrame` + `requestIdleCallback` (with `setTimeout` fallback) to avoid blocking First Contentful Paint across MPA pages.
- **Avatar Alt Text Accessibility (`dashboard/src/js/pages/index.js`, `dashboard/src/js/pages/profile.js`)**:
  - Updated `#sidebarAvatar` and `#profileAvatar` to use descriptive `Avatar <displayName>` text when authenticated and keep empty `alt=""` when displaying decorative guest placeholders.
- **Responsive Verification (`320px`, `768px`, `1440px`)**:
  - Verified zero horizontal overflow and zero console errors on `/`, `/profile`, `/economy`, and `/overview` against the local production build preview.

---

## [2.6.0] - 2026-12-19

### Added

- **Unified Story Bible Bab 5-6 Endgame Mechanics (`src/survival/helpers/storyEndgameMechanics.js`)**:
  - Consolidated `STORY_LICENSE_TRACKS` (Bab 6 optional licenses) and `STORY_BA_SINKS` (Berlian Adisha veteran craft & civic projects) as a single pure-function SSOT re-exported by `src/survival/engines/storyEngine.js` with zero duplication.
  - Added **Pekan Pasar Raya Lintas Kawasan (Bab 5)** cooperative contribution system with 4 roles (`pembukuan`, `logistik`, `promosi_kriya`, `jamuan_komunitas`), 12-hour cooldown stored atomically in `rpg_state`, `+350 SC` and `+75 PD` rewards, and `+1 Berlian Adisha (BA)` milestone reward every 5 contributions.
  - Extended Discord Story Hub endgame panel (`plugin/survival/subcommands/story.js`) and `/survival profile info` summary (`plugin/survival/subcommands/info.js`) without adding any root slash options to `/survival`.
- **Realtime Dashboard Integration (`/profile` & `/economy`)**:
  - Exposed `adishaDiamonds` and `storyEndgame` summary in `GET /api/profile` and `GET /api/user/economy` (`dashboard/routes/user.js`).
  - Added live community aggregates filtered by real Discord user IDs (`totalAdishaDiamonds`, `totalLicensesIssued`, `totalBaProjectsCompleted`, `totalPekanPasarContributions`) to `GET /api/realtime/economy` (`dashboard/routes/api/economy.js`) and console snapshot.
  - Added live endgame cards to `profile.html`/`profile.js` and `economy.html`/`economy.js`.
- **Tests**:
  - Added `test/storyEndgameMechanics.test.js` (including Discord API `<= 25` root option audit) and `dashboard/tests/storyEndgameDashboard.test.js`.

---

## [2.5.2] - 2026-12-19

### Changed

- **Repository Hygiene & TODO Archive**:
  - Archived legacy November 2026 handoff notes, sprint logs, and historical checklist items into `docs/archive/TODO-ARCHIVE-2026-11.md`, reducing `TODO.md` to the active roadmap.
  - Pruned stale non-main local and remote branches (`codex/*`, `jules-*`, `fix/audit-remediation`, and superseded `dependabot/*` branches) while keeping `main` history intact.
- **Safe Minor/Patch Dependency Updates**:
  - Updated `@supabase/supabase-js` (`^2.120.0`), `express-rate-limit` (`^8.7.5`), `officeparser` (`^8.9.0`), `pg` (`^8.23.1`), and `spotify-url-info` (`^3.3.3`) while keeping `socket.io` (`^4.8.4`) and skipping breaking major bumps (`redis` 6, `vite` 8, `msedge-tts` 2, `@sentry/profiling-node` 11).

---

## [2.5.1] - 2026-12-19

### Fixed

- **Auth Status Cache Fix (`dashboard/routes/auth.js`, `dashboard/src/js/pages/index.js`)**:
  - Always send `Cache-Control: private, no-store` on `GET /auth/status` and fetch with `cache: "no-store"` in `index.js` so the home sidebar and greeting reflect authenticated Discord sessions immediately after OAuth redirect.
- **Realtime Data Integrity (`dashboard/routes/api/telemetry.js`, `dashboard/routes/api/economy.js`, `dashboard/src/pages/index.html`)**:
  - Filtered synthetic test user IDs via `buildRealUserIdSequelizeWhere` across `telemetry.js` counts and sums (`/realtime/stream`, `/realtime/overview`, `/stats/live`, `/metrics/growth`).
  - Removed hardcoded strings in `telemetry.js` (`"3 node kluster siaga"`, `"Poru Audio Engine v4"`, `"v2.5.0"` fallback, static shard `"online"`, static `"healthy"` event loop) and hardcoded clan leader `contributionXp: 1000` / `isOnline: true` in `economy.js`.
  - Clarified the home KPI label to distinguish live guild members from real DB profiles (`#statUsersNote`).
- **SSOT Version Sync (`scripts/sync-version.js`)**:
  - Added `--from <oldVer>` flag and full parity file coverage including `package-lock.json`, `.env.example`, `LICENSE`, `PRD.md`, docs, scripts, and JSDoc `@version` headers.
- **Regression Tests**:
  - Added `dashboard/tests/realtimeDataIntegrity.test.js`.

---

## [2.5.0] - 2026-11-06

### 🚀 Added

- **AI Tiering Routing & OpenRouter Free Tier Cascade**:
  - Tiered routing engine in `src/ai/aiEnsembleRouter.js` and `src/ai/aiRouterManager.js` separating standard free users and VIP premium members.
  - OpenRouter Free Tier model cascade prioritizing `meta-llama/llama-3.3-70b-instruct:free`, with automated failover to `deepseek/deepseek-chat:free`, `qwen/qwen-2.5-72b-instruct:free`, and `mistralai/mistral-small-24b-instruct-2501:free`.
  - VIP Premium fast-track routing utilizing Google Gemini 2.5 Flash and Groq LLaMA 3.3 70B with sub-second response times.
  - Vision Multimodal Option A Guard restricting heavy image analysis to VIP members with graceful fallback guidance.
- **In-Game Minecraft Server Verification Bridge (`/naura link`)**:
  - Bi-directional verification system linking Discord accounts to Minecraft Java/Bedrock player identities.
  - Dedicated Skript script `assets/minecraft/naura_link.sk` exposing the in-game command `/naura link <kode>`.
  - Webhook backend endpoint `POST /api/minecraft/verify` in `dashboard/routes/api.js` validating 6-digit cryptographic codes with 15-minute TTL, optional `MINECRAFT_WEBHOOK_SECRET`, one-time +500 Star Fragments bonus rewards, and Discord confirmation DMs.
  - Administrator command `/minecraft admin-verify` for manual server verification.
  - Comprehensive deployment guide in `docs/MINECRAFT_SETUP.md` covering Paper, Purpur, Spigot, firewall configuration, and reverse proxy setup.
- **Spotify Live Lyrics Restoration & Dual Engine Integration**:
  - Complete visual overhaul of `src/music/LyricsManager.js` featuring Spotify design tokens (accent `#1DB954`, dynamic timeline progress bar, and bold active line highlighting).
  - Interactive Discord Components V2 control rows (`lyrics_live_sync`, `lyrics_live_full`, `lyrics_live_stop`).
  - Dual engine architecture integrating LRCLIB for real-time synchronized karaoke lyrics and official Musixmatch API for comprehensive plain lyrics coverage.
- **24/7 Zero-Resource Standby & Returning Listener Greeting (`src/music/standby247.js`)**:
  - Unifies `is247`, `is24_7`, and `isStay24_7` checks across `musicAutoDisconnect`, `queueEnd`, and `socketClosed`.
  - Prevents 3-minute idle disconnects when 24/7 mode is enabled; instead parks the player in 0kbps passive mode after 30s alone and plays `standby.mp3` greeting via Lavalink when a listener returns.

### 🛡️ Bug Fixes & Stabilities

- **DiscordAPIError 50035 Resolution on `/minecraft`**:
  - Resolved invalid form body errors on `/minecraft ping`, `/minecraft player`, and `/minecraft stats` by bundling `bannerAttachmentName` references and physical `AttachmentBuilder` buffers atomically inside `buildSuccessContainerV2`.
  - Added defensive guards for canvas worker timeouts and missing buffer fallbacks.
- **Audio Gateway Conflict Elimination (Native Voice vs Lavalink Poru)**:
  - Implemented `voiceConnectionGuard` mutex in `src/managers/voiceManager.js` and `src/managers/musicManager.js` to coordinate gateway access between `@discordjs/voice` and Poru.
  - Enhanced `src/services/aiDjTrackService.js` to resolve AI DJ voice intros as internal HTTP streams through Lavalink whenever a player is active, preventing session collisions and voice dropouts.

### 🚀 Core 2.5.0 Foundation (2026-11-04)

- **Layered 3-Pillar Design System**:
  - Pilar 1: THEME_NAURA (Senja Ruang Ekskul) - Nuansa Cherry Blossom, hangat, dan ramah untuk persona inti Discord & profil.
  - Pilar 2: THEME_SURVIVAL (Jurnal Ekspedisi Dunia Adisha) - Nuansa petualangan Adisha, moss green, parchment, dan RPG lore.
  - Pilar 3: THEME_DASHBOARD (Studio Kontrol OSIS) - Matte deep slate, cyberpunk accents, dan glassmorphism terukur untuk monitoring.
  - Single Source of Truth tokens di `src/config/tokens/designTokens.js` dan CSS generation via `scripts/generate-css-tokens.js`.
- **Anti-Slop 3D Tactile Micro-Tilt**:
  - `tactileTilt.js` engine dengan rAF pooling, max 3.5 derajat rotasi, specular highlight matte, dan `prefers-reduced-motion` safety.
- **3-Pillar Dock Switcher & Navigation Filtering**:
  - Komponen navigasi dinamis dengan filter menu per pilar (Ekskul, Adisha, Kontrol) di `sharedNav.js`.
- **Lore Modernization**:
  - Penyelarasan nama dunia survival dari Sukamaju menjadi Adisha di seluruh dialog NPC, catalog, story scene, dan 4 bahasa locale (id, en, es, ja).

### 🛡️ Security & Performance

- **Strix Security Hardening**:
  - Guest sessions capped ke 500 entri dengan TTL 30 menit.
  - Cooldown 1 jam pada berkat NPC Kades Tirto (`lastKadesBlessingAt`) via atomic mutation.
  - One-time claim guard untuk starter kit Bagas dan pancing Mang Ujang.
  - Daily quest auto-recording hook pada aktivitas gathering (`/activity/gather`).
  - Open Graph meta tag XSS sanitization di route portfolio (`/u/:userId`).
  - Proteksi rute `/metrics` terhadap akses eksternal tanpa otorisasi.
  - Optimasi query agregasi database `/api/economy_stats` menggunakan SQL SUM langsung alih-alih full table scan.
  - Pembelian marketplace atomik (`POST /marketplace/buy`) dengan kompensasi rollback.
  - Rate limiting AI companion chat dan TTS (20 request/menit).
  - Socket.IO session user binding untuk mencegah ID spoofing.

---

## [2.4.0] - 2026-10-25

### 🚀 Added

#### New Commands

- **`/survival chronicle`** - Generate narasi sinematik dari peristiwa server
  - 5 gaya narasi: epic, mysterious, cheerful, dramatic, poetic
  - 6 tipe event: boss_defeat, festival, trade_milestone, dungeon_clear, clan_war, generic
  - Template-based narration tanpa AI API dependency
- **`/survival raidplan`** - Analisis komposisi party dan strategi raid optimal
  - Party composition analysis dengan role balance scoring
  - Strategy recommendations (formation, approach, risk level)
  - Battle phase planning dan callout system
- **`/economy analyze`** - Analisis tren ekonomi server dan rekomendasi balancing
  - Currency health assessment (SC/PD/VB/BA)
  - Inflasi/deflasi detection dengan alerts
  - Balancing recommendations (money sink/faucet)

#### Features

- **3D Animation Sequences** untuk NauraViewer dashboard
  - 9 animation modules: cafe, dance, nod, rpg, sit, social, turn, type, walk
  - Procedural animation system untuk Three.js/VRM avatar
  - Dynamic emotion-driven gesture system
- **E2E Test Suite** dengan Playwright
  - command.spec.js untuk slash command testing
  - login.spec.js untuk authentication flow
  - transaction.spec.js untuk economy operations
  - Page object models untuk maintainable tests
- **Multilingual Support Expansion**
  - Spanish (es.json) dengan full translation coverage
  - Japanese (ja.json) dengan full translation coverage
  - Expand dari 2 bahasa ke 4 bahasa (ID/EN/ES/JA)
- **29 New Survival Game Engines**
  - achievementEngine, alchemyEngine, bulletinBoardEngine
  - craftingMasteryEngine, franchiseEngine, guildDemocracyEngine
  - guildReputationEngine, guildTaxEngine, homeDecorationEngine
  - idempotencyGuard, insuranceLoanEngine, inventoryCapacityEngine
  - itemDecayEngine, lootTableEngine, mentorEngine
  - neighborhoodEngine, npcBackstoryEngine, npcScheduleEngine
  - petBreedingEngine, prophecyEngine, resourceRespawnEngine
  - roamEngine, secretSocietyEngine, storyEngine
  - talentShowEngine, tournamentBracketEngine, tradeEscrowEngine
  - treasureHuntEngine, visualNovelRenderer

#### Documentation

- REPOSITORY_STRUCTURE.md - Complete repository map for AI agents
- AUDIT_REPORT.md - Comprehensive repository health analysis
- IMPROVEMENT_PLAN.md - Executable action items and roadmap
- docs/3D_MODEL_SPECIFICATION.md - GLB/VRM standards
- docs/API_PROTECTION_GUIDE.md - Security best practices
- docs/ROAM_ASSET_PROMPTS.md - Asset generation prompts
- docs/ROAM_NPC_PORTRAIT_PROMPTS.md - NPC portrait prompts
- docs/STORY_INTEGRATION_GUIDE.md - Narrative system guide
- docs/T5-OPTIMIZATION-SUMMARY.md - Performance tuning
- docs/VISUAL_NOVEL_SYSTEM.md - Interactive storytelling
- docs/database-indexes.md - Query optimization guide

#### Scripts

- `scripts/optimize-db-indexes.js` - Database index optimization
- `scripts/clean-mojibake.js` - Character encoding cleanup
- `scripts/bake-animations-glb.js` - Animation baking utility
- `scripts/generate-roam-assets.js` - Roam asset generator
- `scripts/verify-baked-glb.js` - GLB verification tool

### 🔧 Fixed

#### Performance

- **Database Query Optimization**
  - Add timeout protection di cacheManager.getUserProfile
  - Implement fire-and-forget caching pattern
  - Create index optimization script (target: 1640ms → <200ms)
- **AI Service Reliability**
  - Update Groq model fallback chain (llama-3.2-3b-preview → llama-3.2-1b-preview)
  - Add channel validation guard di aiDjTrackService
  - Improve error handling dan graceful degradation

#### Code Quality

- Fix ESLint prefer-const warning di clean-mojibake.js
- Remove deprecated naura_animated.glb model file
- Standardize error handling across 47 survival subcommands
- Optimize Components V2 layout patterns

### ⚡ Optimized

#### Testing

- QA gate test timeout configuration (30s default)
- Add 18 unit tests untuk 3 new commands (100% coverage)
- Expand E2E test suite dengan Playwright
- Improve test execution speed (~400ms untuk unit tests)

#### Architecture

- Refactor plugin structure untuk better modularity
- Create dedicated economy plugin directory
- Improve service layer organization
- Enhance utility function reusability

### 📊 Metrics

| Metric              | Before    | After           | Improvement |
| ------------------- | --------- | --------------- | ----------- |
| Uncommitted Files   | 345       | 0               | ✅ 100%     |
| Test Coverage       | ~75%      | ~85%            | 📈 +10%     |
| Unit Tests          | 1204      | 1222            | ➕ +18      |
| E2E Tests           | 4 specs   | 6 specs         | ➕ +50%     |
| Languages           | 2 (ID/EN) | 4 (ID/EN/ES/JA) | 🌐 +100%    |
| Survival Engines    | 16        | 45              | 🎮 +181%    |
| Documentation Files | 8         | 18              | 📚 +125%    |

### 🔒 Security

- No security vulnerabilities detected
- All webhook signatures validated
- SQL injection prevention maintained
- XSS protection active

### 🐛 Known Issues

- Database query time masih tinggi (1640ms) - requires index optimization script execution
- Beberapa E2E tests perlu expansion untuk full coverage
- AI model monitoring endpoint belum implemented

### 📝 Migration Notes

- Run `node scripts/optimize-db-indexes.js` untuk database performance improvement
- Update `.env` jika menggunakan Groq API (model changed)
- Clear Redis cache setelah deployment untuk ensure fresh data

---

## [2.3.0] - Previous Release

See [git history](https://github.com/Aryandita/Naura-Hoshino-V2/commits/main) for details.

---

## Version History

- **2.4.0** - Feature expansion & quality improvements (2026-10-25)
- **2.3.x** - Previous iterations

---

_This changelog is automatically updated with each release._
