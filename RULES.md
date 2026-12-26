# 📜 NAURA HOSHINO, Repository Governance & Architecture Rules

> **Versi:** 2.13.1 · **Engine:** 2.13.1 · **Runtime:** Node.js ≥ 24 · **Framework:** discord.js v14  
> **Pentalogi Dokumentasi:** [`README.md`](README.md) (Portal) · [`PRD.md`](PRD.md) (Produk) · [`DESIGN.md`](DESIGN.md) (Desain) · [`RULES.md`](RULES.md) (Teknis) · [`AGENTS.md`](AGENTS.md) (SOP Agen AI)

> [!IMPORTANT]
> **Sumber Kebenaran & Ekosistem Tata Kelola:**
>
> - [`PRD.md`](PRD.md): Sumber kebenaran untuk visi produk, persona pengguna, dan spesifikasi fungsional 6 pilar (_What & Why_).
> - [`DESIGN.md`](DESIGN.md): Sumber kebenaran untuk token warna, tema glassmorphism, dan standar antarmuka UI (_Look & Feel_).
> - [`RULES.md`](RULES.md) (Dokumen ini): Sumber kebenaran untuk arsitektur teknis, hukum rekayasa kode, dan standar keamanan (_How & Governance_).
> - [`AGENTS.md`](AGENTS.md): Sumber kebenaran untuk navigasi repositori, alur eksekusi, dan SOP agen AI (_Workflow & Navigation_).
> - [`README.md`](README.md): Sumber kebenaran untuk gambaran umum publik dan panduan instalasi (_Portal & Quickstart_).
> - `package.json`: Sumber kebenaran mutlak versi ekosistem (`version: 2.13.1`) dan dependensi. `src/config/env.js`: Sumber kebenaran variabel environment. `TODO.md`: Sumber kebenaran prioritas sprint. [`SECURITY.md`](SECURITY.md): Kebijakan pelaporan kerentanan dan standar keamanan GitHub.

---

## ⚡ Quick Reference Aturan Wajib

| Topik                       | Aturan Pokok                                                                                        | Referensi / Lokasi   |
| --------------------------- | --------------------------------------------------------------------------------------------------- | -------------------- |
| **Format & SSOT Versi**     | Versi dipusatkan di `package.json`, format X.Y.Z (X=Era, Y=Major, Z=Patch)                          | Bagian 1.1           |
| **Gaya Kode**               | CommonJS, indentasi 4 spasi, semicolon wajib, tanpa em dash (`\u2014`)                              | Bagian 1.1           |
| **Commit & Branch**         | `<emoji> <tipe>: <deskripsi singkat>`, branch `main` (prod), `dev`, `feature/*`                     | Bagian 1.2           |
| **Keamanan**                | Jangan pernah commit `.env`, timingSafeEqual untuk webhook, batasi eval                             | Bagian 1.3           |
| **UI Discord**              | Wajib Components V2 via `buildContainerV2()` struktur 5-lapisan, flags `32768`                      | Bagian 1.4           |
| **Standar Anti-Slop**       | Filter desain & copy AI (R-01 s/d R-38), data jujur, tanpa gradien/orb generik, Delivery Gate       | Bagian 1.4.3         |
| **Desain Survival**         | Sub-brand Naura Wilds, token warna dari `src/utils/survivalUIHelper.js`                             | Bagian 1.5           |
| **Tulis Data User**         | HANYA via `cacheManager` (increment/debit/mutateJson), bukan model langsung                         | Bagian 1.6           |
| **Currency V2 Moneter**     | One-Way Bridge (1000 SC = 1 PD, Spread Fee 5-25%), 4-Channel Closed-Loop Pool                       | Bagian 1.6.3 & 1.6.4 |
| **Diskon & Modifier NPC**   | Single Modifier tertinggi, Hard Cap 50%, Pengecualian Mythic/Bursa, Floor Price 1                   | Bagian 1.6.5         |
| **Tulis GuildSettings**     | HANYA via `guildSettingsService.updateGuildSetting()`                                               | Bagian 1.8           |
| **Render Canvas**           | HANYA via `src/canvas/canvasRuntime.js` -> `canvasWorkerPool.js` (Worker Threads)                   | Bagian 1.9           |
| **AI Ensemble Router**      | Multi-LLM (Gemini 2.5 -> Groq LLaMA 3.3 -> Ollama) dengan Circuit Breaker otomatis                  | Bagian 1.11          |
| **Sistem Bantuan**          | Wajib sinkronkan `src/core/helpView.js` setiap menambah/mengubah fitur atau command                 | Bagian 1.12          |
| **Service Container**       | In-memory registry (`src/core/container.js`), larangan `global.client` / `client.dashboardIo`       | Bagian 1.13          |
| **Domain Contracts**        | Acyclic contracts (`economyContract`, `survivalContract`, `musicContract`), return frozen           | Bagian 1.14          |
| **Interaction Pipeline**    | Managed collector & pagination (`interactionPipeline.js`), atomic rollback (`transactionHelper.js`) | Bagian 1.15          |
| **SSOT Design Tokens**      | Unified tokens (`src/config/tokens/designTokens.js`) untuk Discord Int, Hex, RGB, dan CSS Var       | Bagian 1.16          |
| **Fitur Premium Non-P2W**   | Ingestion Dual-Rail (Saweria/Trakteer QRIS + Discord Native), constant-time HMAC, etika non-P2W     | Bagian 1.17          |
| **Polyglot DB & Live Data** | Supabase PG, MongoDB, Redis. Wajib data riil di dashboard produksi tanpa mock override              | Bagian 1.7           |
| **Migrasi Skema**           | Eksklusif di `dbMigrator.js` bernomor (57 migrasi) + ledger; DILARANG ALTER TABLE manual            | Bagian 1.7.1 & 3.2   |
| **Pterodactyl Panel**       | `CMD_RUN` tetap `npm start`, migrasi via `prestart` di `package.json`                               | Bagian 3.1           |
| **Senior Laws**             | 7 Coding Laws of Senior Developer (Clean Architecture & Flat Flow)                                  | Bagian 2.1           |

---

# 🏛️ BAGIAN 1, Aturan & Tata Kelola Pokok (Governance)

## 1.1 Bahasa, Format Versi, & Konvensi Kode

| Aturan                   | Penjelasan                                                                                                                                                                                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Standar Versi X.Y.Z**  | X = Generasi Platform (2), Y = Major Architecture Update, Z = Minor Update/Patch. Seragam di seluruh repo dan dokumen.                                                                                                                                    |
| **Pemusatan Versi SSOT** | `package.json` adalah Single Source of Truth mutlak untuk nomor versi rilis (`2.13.1`). Modul `src/config/version.js` dan `src/config/env.js` membaca versi secara dinamis dari `package.json`. Update versi berikutnya cukup dilakukan di `package.json`. |
| **Bahasa Kode**          | JavaScript (CommonJS `require` / `module.exports`). Tidak menggunakan TypeScript atau ESM pada bot runtime.                                                                                                                                               |
| **Dynamic Import**       | `await import()` diizinkan dan dianjurkan untuk lazy-load dependensi berat atau library ESM-only (seperti Three.js addons).                                                                                                                               |
| **Bahasa Komentar**      | Bahasa Indonesia untuk komentar inline, docstring, dan pesan log. Bahasa Inggris untuk nama variabel, fungsi, dan kelas.                                                                                                                                  |
| **Indentasi**            | 4 spasi seragam sesuai konfigurasi Prettier repo.                                                                                                                                                                                                         |
| **Linting & Formatting** | ESLint v10 + Prettier v3. Seluruh commit wajib bebas error linter (`npm run lint`).                                                                                                                                                                       |
| **Testing**              | Runner bawaan Node (`node:test`) colocated dengan source (`*.test.js`). Tidak menambah framework testing eksternal.                                                                                                                                       |
| **Semicolons**           | Wajib digunakan di setiap akhir statement.                                                                                                                                                                                                                |
| **String Literal**       | Single quotes (`'...'`) untuk string statis, backticks (`` `...` ``) untuk template string.                                                                                                                                                               |
| **Em Dash Terlarang**    | Karakter em dash (`\u2014`) dilarang di seluruh repo termasuk kamus i18n (`check-em-dash.js`). Gunakan tanda hubung `-` biasa.                                                                                                                            |

## 1.2 Aturan Penamaan & Struktur Berkas

| Elemen                        | Pola                          | Contoh                                             |
| ----------------------------- | ----------------------------- | -------------------------------------------------- |
| File command/plugin           | `kebab-case.js`               | `steal-emoji.js`, `warn.js`                        |
| File manager/utility          | `camelCase.js`                | `cronManager.js`, `bootScreen.js`                  |
| File model (Sequelize)        | `PascalCase.js`               | `UserProfile.js`, `GuildSettings.js`               |
| File model (Mongoose)         | `PascalCase.js`               | `AiChatHistory.js`, `CommandAuditLog.js`           |
| File builder/utility          | `PascalCase.js`               | `NauraContainerBuilder.js`, `NauraEmbedBuilder.js` |
| Variabel & fungsi             | `camelCase`                   | `cleanEnv()`, `buildContainerV2()`                 |
| Kelas & model                 | `PascalCase`                  | `CommandHandler`, `MusicManager`                   |
| Konstanta global              | `UPPER_SNAKE_CASE`            | `OWNER_IDS`, `LAVA_HOST`                           |
| Event handler files           | `camelCase.js` (nama event)   | `messageCreate.js`, `voiceStateUpdate.js`          |
| File unit test                | `<nama>.test.js` bersebelahan | `rateLimiter.test.js`, `inventoryHelper.test.js`   |
| Sub-helper plugin (14 berkas) | `camelCase.js` (pengecualian) | `adminCosmetic.js`, `ownerOps.js`, `roleShop.js`   |

> [!NOTE]
> **Pengecualian Berkas Sub-Helper/Sub-Engine Plugin**: Sebanyak 14 berkas sub-helper internal dan modul sub-engine di dalam direktori `plugin/` (seperti `adminCosmetic.js`, `ownerOps.js`, `roleShop.js`, `coreShared.js`, dll.) diperbolehkan dan dipertahankan menggunakan konvensi `camelCase.js` untuk membedakan perannya sebagai modul komputasi pendukung internal dari berkas command router (`kebab-case.js` atau root command).

## 1.3 Aturan Keamanan & Integritas Sistem

> [!CAUTION]
> Pelanggaran aturan keamanan bisa menyebabkan kebocoran kredensial, peretasan sesi, atau kerugian ekonomi virtual.

1. **Rahasia Lingkungan (.env)**:
   - DILARANG PERNAH meng-commit file `.env` ke git.
   - DILARANG PERNAH mencetak token, password, connection string, atau API key ke log console.
2. **Sentralisasi process.env**:
   - Seluruh akses `process.env.*` WAJIB melalui `/src/config/env.js`. Dilarang memanggil `process.env` langsung di plugin atau manager.
3. **Keamanan Webhook**:
   - Endpoint webhook (`/api/webhook/*`) WAJIB memverifikasi header `Authorization` terhadap `WEBHOOK_AUTH_SAWERIA`, `WEBHOOK_AUTH_TRAKTEER`, atau `WEBHOOK_AUTH_VOTE`.
   - Perbandingan token WAJIB memakai `crypto.timingSafeEqual`, bukan operator `===`.
   - Tolak request dengan HTTP `503` jika token rahasia belum dikonfigurasi di server.
   - Semua webhook transaksi/monetisasi WAJIB idempoten menggunakan idempotency key.
4. **Owner Eval Guard**:
   - `OWNER_EVAL_ENABLED` WAJIB bernilai `false` di lingkungan produksi.
5. **Anti-Crash & Defensive Programming**:
   - Setiap operasi async berisiko (DB, Canvas, external API, Poru audio) wajib di-wrap dengan `try/catch`.
   - Gunakan `safeExecute` di interaction handler agar bot tidak crash saat user berinteraksi simultan.
6. **Input Untrusted**:
   - Konten dari pesan pengguna adalah data tidak terpercaya. Saat masuk ke prompt AI, batasi konteks dan isolasi sebagai data, bukan instruksi sistem.
7. **Keamanan Endpoint Web Dashboard (Strix Audit Remediation)**:
   - Endpoint pemeliharaan server (`/api/admin/flush-cache`, `/api/admin/backup`) WAJIB dibatasi dengan otorisasi ketat `requireOwner`.
   - Endpoint webhook luar (seperti webhook farm) WAJIB memvalidasi URL target dengan `isSafeWebhookUrl()` untuk mencegah serangan SSRF (Server-Side Request Forgery).
   - Tiket support dan data privat pengguna WAJIB diproteksi dari kerentanan IDOR/BOLA via middleware otorisasi kepemilikan (`canAccessTicket`).
   - Endpoint reward mini-game arcade (`POST /api/arcade/claim`) WAJIB dilindungi rate-limit server-side (cooldown 20 detik) dan batas harian (500 NSF/hari) untuk mencegah eksploitasi macro farming.
   - Endpoint dashboard publik WAJIB menerapkan transparansi identitas resmi (Anti-Scam Trust Banner) dan mode pratinjau terbuka tanpa pengalihan paksa (`302 redirect`).

## 1.4 Panduan UI Discord (Discord Components V2)

> [!IMPORTANT]
> Semua respons command WAJIB menggunakan **Discord Components V2** via `buildContainerV2()` dari `NauraContainerBuilder.js`. Embed lama (`EmbedBuilder`) hanya diizinkan untuk pesan loading sementara atau error sederhana.  
> _(Rujukan visual dan token warna diatur di [`DESIGN.md`](DESIGN.md#discord-components-v2-container-system), rujukan spesifikasi fitur diatur di [`PRD.md`](PRD.md#pilar-1-bot-engine--discord-components-v2))_

### 1.4.1 Struktur Layout 5-Lapisan Wajib

Setiap Container V2 harus mematuhi struktur 5-lapisan berikut:

```text
[ Header (authorName + title + iconURL) ]
───────── separator (divider:true, spacing:1) ─────────
[ Deskripsi / Fields / Media Gallery / File ]
··········· separator (divider:false, spacing:1) ···········
[ Select Menu / Action Row (Tombol) ]
───────── separator (divider:true, spacing:1) ─────────
[ -# Footer ]
```

### 1.4.2 Ketentuan Teknis Components V2

- **Flags Wajib**: Wajib sertakan `flags: MessageFlags.IsComponentsV2` (nilai biner `32768`) pada payload.
- **Dilarang Dicampur**: Jangan pernah menyertakan properti `content`, `embeds`, `stickers`, atau `poll` bersamaan dengan Container V2 pada pesan baru.
- **Pembersihan Embed Lama**: Saat meng-edit pesan lama (embed) menjadi Container V2, sertakan `embeds: []` agar embed lama terhapus bersih oleh Discord PATCH API.
- **Ephemeral Standard**: Pesan ephemeral wajib memakai `MessageFlags.Ephemeral`, bukan format usang `ephemeral: true`.
- **Sanitasi Emoji di Header & Footer**: Custom emoji Discord (`<:name:id>`) TIDAK didukung pada `authorName` dan `footerText`. Gunakan `ui.stripCustomEmojis()` sebelum mengisinya.
- **Tombol dengan Custom Emoji**: Parsing emoji tombol via `ui.parseEmoji(ui.getEmoji('nama'))` untuk menghasilkan objek `{ id, name, animated }` yang valid.
- **Standar Semantik Emoji (Wajah Naura vs Objek vs Brand Pihak Ketiga)**:
  1. _Ekspresi Wajah Naura (Khusus Badan Container V2)_: Seluruh 17 emoji ekspresi wajah Naura (`naura_happy` sampai `naura_akward`) hanya boleh dipakai di dalam badan/deskripsi Container V2 untuk menegaskan ekspresi Naura secara visual; dilarang menaruh emoji wajah Naura pada tombol (`ButtonBuilder`) atau opsi menu (`StringSelectMenu`).
  2. _Ikon Objek, Bangunan, Status & Tombol (Tanpa Wajah)_: Seluruh tombol, select menu, indikator sistem/status (`naura_core`, `cpu`, `ram`, `shard`, `ping`, `uptime`, `lang`, `donate`, `success`, `error`, `loading`, `warning`, `music`, `game_medal`, dsb.), serta penanda benda/lingkungan wajib memakai ikon objek, bangunan, atau simbol murni yang sesuai dengan bentuknya untuk menjelaskan fungsi secara visual dan memberi ruang berpikir kepada pengguna.
  3. _Logo Brand Pihak Ketiga Bertema Naura_: Logo platform eksternal (`YouTube`, `Spotify`, `SoundCloud`, `TikTok`, `Instagram`, `X`, `Facebook`, `Threads`, `Minecraft`, `Saweria`, `Trakteer`, `Top.gg`) dibuat ulang selaras dengan palet/gaya Naura tanpa menghilangkan siluet dan identitas asli masing-masing aplikasi.
- **Batas Payload**: Maksimal 40 komponen per pesan dan total teks aman di bawah 3.500 karakter. `src/utils/componentBudget.js` memotong isi berlebih secara otomatis tanpa mengorbankan tombol atau footer.
- **Kewajiban Sinkronisasi Help Menu**: Setiap penambahan, modifikasi, atau penghapusan command/subcommand baru WAJIB memperbarui daftar pada menu bantuan (`plugin/core/core.js`) dan kamus bahasa (`assets/language/id.json` & `en.json`) agar direktori bantuan interaktif bot selalu 100% sinkron dengan fitur aktif repositori.
- **Validasi Lampiran Attachment Unfurling (Anti-50035)**: Dilarang mereferensikan skema `attachment://<nama_file>` pada `iconURL`, `topBannerAttachmentName`, atau `bannerAttachmentName` jika file tersebut tidak disertakan dalam array `files: [...]`. `NauraContainerBuilder.js` menyediakan fallback defensif otomatis via `isAttachmentPresent` untuk mencegah galat `UNFURLED_MEDIA_ITEM_REFERENCED_ATTACHMENT_NOT_FOUND`.
- **Keunikan ID Komponen (Anti-COMPONENT_CUSTOM_ID_DUPLICATED)**: Setiap tombol atau menu interaktif dalam hierarki pesan dilarang memiliki `custom_id` yang kembar. Hindari penggabungan manual row ke properti `components` di luar builder; gunakan `buttonsRow: [row1, row2]` dan builder akan membersihkan duplikasi melalui `sanitizeComponentCustomIds()`.
- **Auto-Deferral & Guard Navigasi Antar-Subcommand (Anti-InteractionNotReplied)**: Tombol aksi cepat yang meneruskan `ButtonInteraction` ke subcommand lain (misal: ransel ke bekal, craft, atau shop) WAJIB mendahului eksekusi dengan `await i.deferUpdate().catch(() => {})` dan memanggil `collector.stop("navigated")`. Subcommand target WAJIB membungkus eksekusi dengan guard `if (!interaction.deferred && !interaction.replied)` untuk menangani interaksi yang belum ter-defer.
- **Standar Adapter Interaksi Tombol (Anti-DiscordAPIError 40060)**: Semua tombol aksi cepat (CTA, navigation row, auto-action) yang memicu subcommand wajib dinormalisasi via `adaptSurvivalInteraction(interaction, actionName)`. Adapter ini menjamin:
  1. _Routing Otomatis:_ Mengalihkan pemanggilan `interaction.reply()` ke `interaction.editReply()` saat interaksi telah berstatus `deferred` atau `replied`.
  2. _Mock Options Aman:_ Mengisi objek `interaction.options` lengkap (`getSubcommand()`, `getString()`, `getInteger()`, `getBoolean()`) dengan nilai default aksi agar subcommand tidak crash saat membaca opsi slash command.
  3. _Proteksi Pesan Ephemeral:_ Respons ephemeral via tombol dialihkan ke `interaction.followUp({ flags: MessageFlags.Ephemeral })` dan dilarang memanggil `deleteReply()` yang dapat menghapus kartu pesan utama pengguna.
- **Pembersihan Collector Lintas-Layar (Collector Navigation Suppression)**: Navigasi layar pesan via tombol wajib memanggil `stopMessageCollector(messageId, "navigated")`. Seluruh listener `collector.on("end")` wajib mengabaikan penghapusan komponen jika `reason === "navigated"`, sehingga timeout layar sebelumnya tidak menghapus tombol layar baru.
- **Larangan Kartu Buntu (No Dead-End Cards)**: Setiap kartu pesan respons survival, baik onboarding, status sukses, empty state, klaim hadiah, maupun penolakan izin, WAJIB menyertakan baris tombol navigasi kontekstual (`buttonsRow: [survivalUI.buildSurvivalActionRow(...)]`) agar pemain selalu dapat melanjutkan siklus bermain tanpa terdampar di kartu buntu.

### 1.4.3 Standar Filter Anti-Slop (Web Dashboard & Antarmuka UI)

> [!IMPORTANT]
> Seluruh pembuatan atau modifikasi antarmuka UI (Web Dashboard, Canvas, dan Embed/Container Discord) serta penulisan copy WAJIB mematuhi sistem **Anti-Slop** ([`antislop.md`](antislop.md) dan `.agents/skills/antislop-*/`). Anti-Slop berfungsi sebagai **filter pencegah output AI murahan**, sedangkan [`DESIGN.md`](DESIGN.md) adalah sumber arah gaya dan jiwa visual proyek.

- **Modus Eksekusi Wajib**: Sebelum memulai tugas perancangan atau perubahan UI/copy, agen WAJIB mengonfirmasi mode kerja kepada pengguna:
  1. _DURING_: Diterapkan secara langsung saat penulisan kode berlangsung (mencegah slop sejak awal + penutupan dengan Delivery Gate).
  2. _AFTER_: Dilakukan melalui audit menyeluruh terhadap kode/tampilan yang sudah ada dengan daftar temuan bernomor (_findings list_) dan prioritas.
- **Larangan Gradien Default & Orb Buram (R-01, R-07)**: Dilarang menggunakan gradien ungu-biru/pelangi generik atau lingkaran cahaya buram (_blurred radial orbs_) di latar belakang tanpa fungsi struktural nyata.
- **Kejujuran Data & Telemetri Nyata (R-02, R-03, R-36)**: Seluruh angka, persentase, latensi, dan metrik server WAJIB diambil dari data nyata (Gateway WebSocket, memori Node.js, status PostgreSQL/MongoDB, cluster shard). Dilarang mengarang metrik vanity ("99.999% satisfaction", "10,000% synergy") atau widget terminal palsu dengan output buatan.
- **Copywriting Lugas Tanpa Buzzword AI (R-04)**: Dilarang menggunakan frasa klise AI seperti _"Unlock the power of..."_, _"Next-Gen 2.0 AI"_, atau _"Revolutionize your server"_. Gunakan teks bahasa manusia yang padat, jelas, dan berorientasi manfaat nyata.
- **Batas Dosis Glassmorphism (R-10)**: Efek blur/glassmorphism dibatasi maksimal 1-2 elemen utama per halaman (misalnya stage kanvas maskot 3D atau navbar utama). Kontainer data lainnya harus berupa permukaan solid matte dengan border 1px presisi.
- **Skala Radius Terarah (R-11)**: Dilarang menyeragamkan seluruh elemen menjadi bentuk pil (_pill-shaped_). Kartu data memakai sudut tegas (8-12px), tombol interaktif proporsional, dan badge status ringkas.
- **Pembatasan Palet Aktif (R-29)**: Maksimal 2-3 warna inti netral/gelap + 1 aksen terarah ([`DESIGN.md`](DESIGN.md): Sakura Pink `#FFC0CB` = identitas brand/karakter, Naura Rose `#F472B6` = chrome UI, dan Cyan `#22D3EE` untuk indikator koneksi aktif).
- **Liveliness Dials (Part 3)**: Desain antarmuka baru wajib menetapkan skala:
  - _ENERGY (1-3)_: Tingkat fokus fungsional dan karakter.
  - _RHYTHM (1-3)_: Variasi ukuran dan tata letak hierarki visual.
  - _MOTION (1-3)_: Responsivitas interaksi (klik maskot, micro-lift tombol, tanpa animasi berulang tak bermakna).
- **Delivery Gate Mandatori (R-38)**: Setiap pekerjaan UI sebelum dinyatakan selesai WAJIB melewati evaluasi 4 blok: _Honesty_, _Purpose_, _Liveliness_, dan _Accessibility_ (WCAG AA/AAA).

### 1.4.4 Batas Keras Struktur Slash Command Discord & Preservasi State Collector

- **Batas Keras 25 Subcommands per Root Command**: Discord REST API menetapkan batas mutlak maksimal 25 subcommands (atau subcommand groups) per slash command utama. Melebihi batas ini memicu error `ExpectedConstraintError: Expected at most 25 options, received X`. Desain command wajib mengelompokkan fitur ke dalam subcommand groups atau memisahkannya ke root command terpisah jika jumlah aksi melampaui batas tersebut.
- **Serialisasi `.toJSON()` Sebelum Inspeksi Options**: Ketika menginspeksi, menguji, atau mengaudit struktur opsi pada `SlashCommandBuilder`, jangan mengakses properti privat builder secara langsung. Wajib panggil `.toJSON()` terlebih dahulu agar struktur payload dinormalisasi sesuai skema payload Discord REST API.
- **Konvensi Impor Objek Langsung `src/config/env.js`**: `src/config/env.js` mengekspor objek konfigurasi secara langsung (`module.exports = env`). Seluruh modul diwajibkan menggunakan impor objek langsung: `const env = require("../../config/env.js")` (bukan destructuring `{ env }`) demi standardisasi namespace dan kejelasan referensi.
- **Preservasi Active Page State pada Collector Timeout**: Ketika collector interaksi Components V2 berakhir karena timeout (`reason === "time"`), sistem dilarang menghapus konten atau mereset active page state ke halaman awal. State tampilan aktif wajib dipertahankan utuh dan hanya komponen tombol yang dinonaktifkan (`disabled: true`) atau dihentikan secara graceful.

## 1.5 Panduan Desain Survival RPG (Naura Wilds)

> [!IMPORTANT]
> Sistem survival mengusung sub-brand **Naura Wilds** dengan gaya visual **Hybrid Nature-Tech**: fondasi Cyber-Anime Glassmorphism dipadukan dengan palet earth-tone.  
> _(Rujukan palet visual lengkap di [`DESIGN.md`](DESIGN.md#naura-wilds-survival-sub-brand), rujukan aturan gameplay di [`PRD.md`](PRD.md#pilar-5-survival-rpg-naura-wilds))_

- **Sumber Token**: Semua warna survival (emerald, moss, amber, bark, river, danger) wajib bersumber dari `src/utils/survivalUIHelper.js`.
- **Panel Khusus**: Panel survival memakai tinted glass hijau (`surface-glass-wilds`) dengan hairline hijau.
- **Bar Vital Otomatis**: Bar HP/Stamina/Hunger wajib menggunakan `buildVitalsBar()`:
  - `moss` (> 50% sehat)
  - `amber` (20% - 50% waspada)
  - `danger` (< 20% kritis)
- **Skala Rarity**: Pill rarity item, gacha, crafting, dan drop dungeon wajib memakai `getRarityColor()`:
  - Common: Abu-abu
  - Uncommon: Emerald
  - Rare: Biru
  - Epic: Ungu
  - Legendary: Gold
  - Mythic: Pink
- **Panel Pertarungan**: Dungeon, duel, world boss, dan coliseum memakai aksen `wilds-danger` (`#F87171`) dengan batas log maksimal 5 baris.
- **Footer Survival**: Seluruh respons modul survival wajib memakai `ui.getFooter('survival')`.

## 1.6 Konsistensi Data Ekonomi & Transaksi Atomik

> [!CAUTION]
> Kesalahan transaksi ekonomi (race condition, double spend) adalah bug paling merusak. Dilarang melakukan pola read-modify-write!  
> _(Spesifikasi mata uang NSF, NC, dan kupon diatur di [`PRD.md`](PRD.md#pilar-4-polyglot-database--arsitektur-atomik) dan [`PRD.md`](PRD.md#pilar-5-survival-rpg-naura-wilds))_

### 1.6.1 Nilai Numerik Saldo

- **DILARANG Read-Modify-Write**: Jangan membaca saldo lalu menulis ulang hasilnya (`balance = balance + 100`).
- **Gunakan Operasi Atomik**:
  - Menambah: `incrementUserProfile(userId, delta)` atau `incrementUserSurvival(userId, delta)`.
  - Mengurangi: `debitUserProfile(userId, amount)` atau `debitUserSurvival(userId, amount)`.
- **Validasi Debit**: Fungsi debit mengembalikan false / 0 rows jika saldo tidak mencukupi (menggunakan klausa `Op.gte`).
- **Mata Uang Langka**: Naura Coupons disimpan di kolom numerik `UserSurvival.coupons`, bukan di dalam JSON `rpg_state`.

### 1.6.2 Kolom JSON & Inventory

- **Mutasi JSON**: Kolom JSON (`inventory`, `rpg_state`, `cooldowns`, `economy_deposit`) WAJIB diubah melalui `cacheManager.mutateUserProfileJson()` atau `mutateUserSurvivalJson()` yang mengunci baris dengan `SELECT ... FOR UPDATE`.
- **Helper Inventory**: Gunakan `addItemsAtomic(userId, items)` dan `takeItemsAtomic(userId, requests)` di `plugin/survival/inventoryHelper.js`.
- **Penyimpanan Eksplisit**: Jika memanggil `row.save()`, WAJIB menyertakan opsi fields (contoh: `await row.save({ fields: ['rpg_state'] })`) agar tidak menimpa kolom saldo numerik yang sedang mengantre flush.
- **Urutan Transaksi**: Simpan item/hadiah terlebih dahulu sebelum memotong biaya/energi untuk mencegah pemain kehilangan aset saat terjadi error penulisan.

### 1.6.3 Sistem Moneter Currency V2 & Closed-Loop Recycling Pool

- **Closed-Loop 4-Channel Recycling Pool (`ServerTreasury`)**: Seluruh pajak lelang, denda, spread fee penukaran mata uang, dan biaya transaksi pasar dialirkan 100% secara tertutup ke dalam 4 alokasi kas server persisten:
  1. _40% Kas Infrastruktur:_ Upgrade fasilitas teritori klan dan maintenance node.
  2. _25% Pool Undian (Lottery):_ Jackpot berkala bagi pemain pemegang tiket lotre survival.
  3. _20% Subsidi Pemula (Novice Aid):_ Bantuan darurat pemain baru atau pemain yang bangkrut di Desa Sukamaju.
  4. _15% Insentif Pedagang (Merchant Pool):_ Bonus karavan dagang dan penjamin likuiditas pasar.
- **Durability & Wear/Tear Surcharge**: Setiap alat dan senjata tempur memiliki poin ketahanan (`durability`). Biaya perbaikan wajib dihitung via `durabilityEngine.js` dengan penambahan biaya keausan progresif.

### 1.6.4 Tata Kelola Multi-Mata Uang Regional & Bank Sentral Pratama

- **Pemisahan Sirkulasi Regional**:
  - _Sukamaju Koin (SC)_: Mata uang sirkulasi primer wilayah Desa Sukamaju untuk kebutuhan vital dasar (makanan warung, penginapan, perkakas dasar, bibit pertanian).
  - _Pratama Dollar (PD)_: Mata uang ekonomi makro Kota Pratama untuk transaksi bernilai tinggi (bursa karir, layanan medis rumah sakit, balai lelang, pasar saham server).
  - _Voucher Beasiswa (VB)_: Mata uang prestasi & festival langka untuk gacha kosmetik, battle pass premium, dan sertifikasi akademi.
  - _Berlian Adisha (BA)_: Mata uang legendaris endgame dari dunia Adisha, hanya didapatkan melalui World Boss Draken, Istana Draken L50+, Clan War, dan Achievement Mythic.
- **Jembatan Satu Arah Terkunci (_One-Way Bridge_)**:
  - _Penukaran Maju (SC -> PD)_: Pemain dapat menukarkan 1.000 SC menjadi 1 PD di Bank Sentral Pratama secara bebas sesuai kecukupan saldo grinding mereka dengan biaya spread fee dinamis (5% hingga 25%).
  - _Penukaran Balik Terkunci (PD -> SC)_: Ditolak secara permanen (`one_way_restricted`). Bank Sentral Pratama tidak melayani penukaran Pratama Dollar kembali ke Sukamaju Koin untuk menjaga integritas ekosistem bertahan hidup dan mencegah inflasi dari ekonomi makro server.
  - _VB & BA Non-Convertible_: Voucher Beasiswa dan Berlian Adisha tidak bisa dikonversi dari/ke mata uang lain.
  - _Alokasi Biaya_: 100% dari biaya spread fee penukaran mata uang wajib disalurkan langsung ke kas `ServerTreasury` (skema 4 alokasi pool).

### 1.6.5 Batas Pengubah Harga Ekonomi & Diskon Relasi NPC

- **Aturan Single Modifier Tertinggi**: Jika terdapat beberapa sumber diskon (tingkat persahabatan NPC, perk klan, atau event server), sistem HANYA menerapkan satu nilai diskon tunggal tertinggi. Dilarang melakukan penumpukan diskon aditif atau multiplikatif ganda yang tidak terkontrol.
- **Batas Maksimal Diskon (_Hard Cap 50%_)**: Total potongan diskon harga pada transaksi belanja apapun tidak boleh melampaui 50% dari harga dasar katalog.
- **Pengecualian Komoditas (_Exemptions_)**: Diskon ekonomi dilarang berlaku untuk:
  1. Layanan konversi mata uang di Bank Sentral Pratama.
  2. Transaksi bursa saham klan, pasar prediksi, dan balai lelang pemain.
  3. Pembelian item langka berkategori Mythic, Artifact, atau Relik Kuno.
- **Batas Lantai Harga (_Floor Price_)**: Harga akhir setelah pemotongan diskon wajib bernilai minimal **1 unit** mata uang (1 NSF atau 1 NC). Nilai transaksi dilarang bernilai nol (gratis) atau negatif akibat kalkulasi diskon.

### 1.6.6 Normalisasi Efek Konsumsi Bekal & Sinkronisasi Parsial Survival

- **Normalisasi Atribut Efek**: Efek pemulihan item konsumsi wajib mendukung alias katalog standar (`effects.hp || effects.health || 0`), dengan prioritas atribut eksplisit.
- **Batas Dinamis Vital**: Kapasitas HP maksimal pemain dihitung dinamis berbasis level survival dan atribut strength: `maxPlayerHP = 100 + Math.floor(level / 5) * 10 + activeStrength * 10` (dibatasi oleh `leveling.getMaxStatCap(level)`).
- **Penjepitan Nilai (Clamping)**: Seluruh statistik vital (HP, Lapar, Haus, Stamina) wajib dijepit di antara 0 dan nilai maksimumnya (`Math.min(max, Math.max(0, current + gain))`) agar terbebas dari angka minus atau overflow.
- **Pembaruan Parsial Atomik**: Dilarang menimpa seluruh objek state survival saat mengonsumsi item. Buat patch terisolasi (`const patch = {}`) yang hanya menyertakan kolom dengan perubahan nilai tidak nol (`gain !== 0`), lalu mutasikan via `cacheManager.updateUserSurvival(userId, patch)`.

## 1.7 Arsitektur Polyglot Database

### 1.7.1 Supabase & PostgreSQL (Relasional & Transaksional)

- **ALTER TABLE Terisolasi**: DILARANG menjalankan perintah `ALTER TABLE` di dalam `dbManager.js`. Semua migrasi struktur skema harus berada di `src/managers/dbMigrator.js` dengan versi bernomor dan tercatat di tabel `schema_migrations`.
- **Aturan Sync**: Produksi memakai `sync({ alter: false })`. Development memakai `sync({ alter: { drop: false } })`.
- **Pool Sizing**: Batas koneksi `DB_POOL_BUDGET` dibagi merata ke setiap shard agar tidak melebihi kapasitas PostgreSQL pooler.

### 1.7.2 MongoDB (Dokumen Terdistribusi & Log Skala Besar)

- Semua skema dokumen Mongoose wajib berada di `src/models/mongo/`.
- Penulisan log (`AiChatHistory`, `CommandAuditLog`, `TicketTranscript`) wajib dieksekusi secara asynchronous non-blocking agar tidak menunda respons Discord.
- Seluruh koneksi dikelola secara tersentralisasi via `mongoManager.js`.

### 1.7.3 Redis (Cache Cepat, Lock, & Pub/Sub)

- Semua key wajib memiliki namespace yang jelas: `cache:*`, `canvas:*`, `ratelimit:*`, `session:*`.
- Setiap key wajib memiliki TTL (Time to Live).
- Pembersihan cache lintas proses/shard wajib disiarkan melalui Pub/Sub channel `cache:invalidate`.

### 1.7.4 SQLite (Penyimpanan Darurat Offline)

- Menggunakan modul bawaan `node:sqlite` di Node 24.
- Dipakai secara otomatis jika Supabase dan Redis tidak dapat dijangkau. Data darurat disinkronkan kembali saat koneksi cloud pulih via `syncFallbackToMySQL()`.

### 1.7.5 Konektivitas Database Produksi & Zero-Mock Guarantee

- Seluruh endpoint API dashboard (`/api/realtime/*`, `/api/health`, `/api/economy/*`, `/api/stats/live`, dll.) WAJIB terhubung langsung dan menyajikan data riil hasil query database PostgreSQL (Supabase / Sequelize), MongoDB, dan Redis saat berjalan di lingkungan produksi (GitHub CI/CD, Pterodactyl VPS, atau cloud hosting).
- Dilarang menimpa hasil query database yang valid dengan data tiruan (mock) atau angka hardcoded statis.
- Nilai fallback tiruan hanya diizinkan bekerja secara defensif ketika database fisik dalam kondisi terputus (`!dbConnected`) atau saat isolasi pengujian sandbox lokal.

## 1.8 Caching & Akses Pengaturan Server

- **GuildSettings Cache**: `GuildSettings.findOne()` WAJIB melalui `cacheManager.getGuildSettings(guildId)` dengan TTL minimal 5 menit.
- **Tulis GuildSettings**: Seluruh modifikasi konfigurasi server WAJIB melalui `guildSettingsService.updateGuildSetting()` untuk menjamin cache di semua shard terinvalidasi.
- **UserProfile Cache**: Selalu gunakan `cacheManager.getUserProfile(userId)`.
- **Dilarang Query DB di Dalam Loop**: Gunakan operator `Op.in` untuk mengambil data batch.

## 1.9 Canvas Memory Safety & Worker Threads

- Render Canvas berat wajib didelegasikan ke `src/canvas/canvasWorkerPool.js` berbasis `node:worker_threads`.
- Buffer gambar setelah proses render wajib di-dispose untuk mencegah memory leak.
- Konkurensi render dibatasi maksimal 2-3 proses secara simultan.
- Cache hasil visual Canvas disimpan di Redis (`canvas:*`) dan diinvalidasi saat profil/level bermutasi melalui `smartInvalidateUserCanvas(userId)`.
- **Antarmuka Standar Canvas Worker Pool**: `canvasWorkerPool` wajib mendukung pemanggilan polimorfik via `execute(taskOrOptions, payload, timeoutMs)` dan `runTask(taskName, payload, options)` dengan status getter `isReady` dan `workerCount` agar integrasi rendering grafis tidak terputus runtime error.

## 1.10 Standar Commit & Branching Git

- **Branching**:
  - `main`: Branch produksi, wajib selalu stabil dan hijau.
  - `dev`: Branch integrasi pengembangan.
  - `feature/<nama>`: Branch fitur atau sprint baru.
- **Format Pesan Commit 3-Tingkat (Wajib)**:
  Setiap pesan commit wajib memiliki judul ringkas dengan emoji kontekstual, diikuti oleh 3 bagian pembaruan terstruktur:
  1. ⚙️ **[System Update]** : Fondasi arsitektur, konfigurasi engine bot, skema database, routing, infrastruktur, atau dependensi.
  2. 🚀 **[Major Update]** : Fitur utama baru, perombakan modul/pilar besar, implementasi halaman/UI baru, atau sistem game/ekonomi baru.
  3. 🔧 **[Minor Update]** : Perbaikan bug (bugfix), optimasi performa, refactoring, penyesuaian teks/styling, dan pembersihan file.

  **Struktur Format Baku Pesan Commit:**

  ```text
  <emoji> <tipe>: <ringkasan judul commit>

  ⚙️ [System Update]
  - <rincian perubahan level sistem / arsitektur>

  🚀 [Major Update]
  - <rincian fitur besar / modul baru>

  🔧 [Minor Update]
  - <rincian perbaikan bug / styling / pembersihan>
  ```

  _(Catatan: Pilih emoji pada judul dan setiap butir pembaruan yang selaras dengan isi perubahannya, misal 🛡️ untuk keamanan, 🎨 untuk visual/desain, 📦 untuk modul/dependensi, ⚡ untuk performa, 🩹 untuk bugfix)._

- **Satu PR Per Sprint**: Seluruh commit dikumpulkan dan direview dalam satu PR sprint sebelum digabung ke `main`.
- **CI Wajib Hijau**: Linting, pengecekan em dash, paritas bahasa, dan test suite wajib 100% lulus sebelum merge.

## 1.11 AI Ensemble Router & Audio Cluster Governance

### 1.11.1 Cross-Model AI Ensemble Router & Circuit Breaker

- Eksekusi inferensi AI menggunakan `src/ai/aiEnsembleRouter.js` yang secara dinamis memetakan tugas ke model terbaik:
  - _Tugas Cepat, Multimodal & Percakapan:_ Gemini 2.5 Flash (`@google/genai`).
  - _Penalaran Taktis & Tribunal Court:_ Groq LLaMA 3.3.
  - _Mode Offline Darurat:_ Ollama lokal.
- **Circuit Breaker Otomatis**: Jika provider mengalami rate limit (HTTP 429) atau error berulang, status sirkuit beralih ke `OPEN` dengan cooldown 60 detik dan otomatis melakukan failover mulus ke model alternatif tanpa mengganggu pengalaman pengguna.

### 1.11.2 Lavalink Cluster Manager & Soundboard Studio

- Manajemen node Lavalink dikendalikan secara bertingkat melalui `src/managers/lavalinkClusterManager.js` dengan evaluasi kesehatan otomatis dan failover antar tier (Primary -> Secondary -> Fallback) tanpa memutus sesi suara Discord.
- Fitur Soundboard Web Dashboard (`/soundboard`) menyiarkan audio instan melalui WebSocket Socket.IO yang diverifikasi oleh session rate limiter.

## 1.12 Sinkronisasi Sistem Bantuan (Core Help Sync Rule)

- **Wajib Sinkron Saat Menambah Fitur**: Setiap kali menambahkan command baru, subcommand baru, atau merombak alur interaksi pengguna, pengembang/agen AI WAJIB secara bersamaan memperbarui berkas sentral sistem bantuan di [`src/core/helpView.js`](src/core/helpView.js).
- **Paritas Kategori & Subcommand**: Pastikan setiap entri slash command tercatat pada kategori yang sesuai (`core`, `music`, `admin`, `survival`, `naura`, dll.) lengkap dengan deskripsi fungsional yang ringkas, parameter utama, dan bebas dari AI slop.
- **Kepatuhan QA Gate**: Kelalaian menyertakan atau memperbarui entri bantuan di `helpView.js` untuk fitur baru dianggap sebagai pekerjaan yang belum selesai (_incomplete task_) dan tidak diperkenankan lolos QA Gate maupun digabungkan (_merge_) ke branch utama.

## 1.13 Tata Kelola Modularisasi, Service Container, & EventBus

- **Service Container (`src/core/container.js`)**:
  - In-memory Dependency Injection & Service Registry tanpa dependensi pihak ketiga (mengikuti prinsip /ponytail).
  - Mendukung pendaftaran `value()`, `singleton()`, `transient()`, serta siklus hidup `init()` dan `dispose()`.
  - Dilengkapi deteksi dini circular dependency saat pemanggilan `resolve()`.
  - **LARANGAN KERAS**: Dilarang melakukan monkey-patching pada `global.client` maupun menempelkan objek socket sembarangan seperti `client.dashboardIo`. Dependensi antar modul wajib diperoleh via Container atau parameter fungsi.
- **Two-Tier Mediator EventBus (`src/core/eventBus.js`)**:
  - Tier 1: In-memory `node:events` EventEmitter lokal untuk komunikasi latensi nol antar-modul di dalam satu proses.
  - Tier 2: Distributed bridge via Redis Pub/Sub (`naura:events:bridge`) dengan filter origin pelindung echo loop untuk sinkronisasi lintas shard dan antar proses (Bot <-> Dashboard Web).
  - Penyiaran telemetri, log sistem, dan notifikasi musik wajib memancarkan event domain (`eventBus.emit("system:log", ...)`), bukan memanggil Socket.IO secara langsung.

## 1.14 Public Domain Contracts & Acyclic Dependencies

- **Kontrak Domain Publik (Economy, Survival, Music)**:
  - Seluruh komunikasi lintas ranah wajib melewati kontrak publik terisolasi:
    - `src/domain/contracts/economyContract.js`: Saldo wallet/bank NC, transfer, pajak, ServerTreasury.
    - `src/domain/contracts/survivalContract.js`: Vitals bar, inventaris atomik, Star Fragments (NSF), Naura Coupons.
    - `src/domain/contracts/musicContract.js`: Kontrol player audio Poru v5, antrean lagu, telemetri status.
  - **Prinsip Ketergantungan Asiklik (Acyclic Dependencies Principle)**:
    - Survival boleh memanggil Economy hanya melalui jembatan konversi satu arah (`bridgeFragmentsToCoins`).
    - Economy dilarang mengimpor atau memanggil Survival maupun Music.
    - Music dilarang mengimpor atau memanggil Economy maupun Survival.
  - Seluruh nilai kembalian fungsi kontrak wajib di-freeze (`Object.freeze()`) untuk mencegah mutasi state liar.

## 1.15 Interaksi Terkelola & Transaksi Atomik (/ponytail)

- **Interaction Pipeline (`src/utils/interactionPipeline.js`)**:
  - Gunakan `createManagedCollector` dan `createPaginationCollector` untuk menangani tombol interaksi dan pagination multi-halaman.
  - Kolektor otomatis terdaftar di registry `activeCollectors`, memvalidasi author-only check (pesan penolakan otomatis), dan membersihkan tombol (`components: []`) saat timeout.
  - Setiap pergantian layar (navigasi) WAJIB memanggil `stopCollector(messageId, "navigated")` untuk mencegah tombol layar baru tiba-tiba hilang.
- **Declarative Transaction Helper (`src/utils/transactionHelper.js`)**:
  - Gunakan `executeAtomicPayment` saat memotong saldo pengguna untuk pembelian atau aksi berisiko.
  - Dilengkapi rollback kompensasi otomatis: jika aksi pemrosesan berikutnya gagal atau melempar exception, saldo pengguna otomatis dikembalikan secara aman tanpa risiko exploit saldo ganda.

## 1.16 Single Source of Truth (SSOT) Design Tokens

- **Modul Token Terpadu (`src/config/tokens/designTokens.js`)**:
  - Menyediakan representasi terpadu nilai warna (Hex `#RRGGBB`, Discord Integer `0xRRGGBB`, RGB string `"R, G, B"`, dan variabel CSS `--naura-*`).
  - Menghilangkan color drift antara Discord (`#FFC0CB`) dan Web Dashboard CSS.
  - Dilengkapi helper `buildDashboardLinkButton(path, label)` pada `src/utils/NauraContainerBuilder.js` untuk menyediakan tautan navigasi silang instan `[ 🌐 Buka di Dashboard ]` pada ringkasan fitur utama bot.

## 1.17 Arsitektur Fitur Premium & Ingestion Dual-Rail (Non-P2W)

- **Etika & Kepatuhan Non-Pay-To-Win (Non-P2W)**:
  - Seluruh keuntungan premium (VIP Tier 1 Starter, Tier 2 Supporter, Tier 3 Guild Patron) DILARANG memberikan keunggulan statistik in-game (HP, Damage, Speed), bypass regulasi ekonomi, atau merusak keseimbangan permainan survival/RPG.
  - Keuntungan premium dibatasi secara eksklusif pada estetika (neon hologram frame, sparkle canvas, gold badge), kenyamanan sensorik (living AI persona, kuota chat unlimited, fish audio voice greeting), dan utilitas komunitas (24/7 standby voice channel, ekspansi slot custom soundboard hingga 50).
- **Dual-Rail Ingestion & Verifikasi Webhook**:
  - _Rail 1 (Lokal QRIS):_ Saweria & Trakteer webhook di `dashboard/routes/donationWebhooks.js`.
  - _Rail 2 (Global Discord):_ Discord Native App Subscriptions SKU sync di `src/services/entitlementService.js`.
  - Verifikasi signature wajib menggunakan `crypto.timingSafeEqual` untuk mencegah serangan timing side-channel.
  - Parsing Discord ID wajib mematuhi format Snowflake numerik 17-20 digit (`\b\d{17,20}\b`).
- **Idempotensi & Atomisitas Transaksi**:
  - Setiap event donasi wajib memiliki idempotency key (`claimOnce`) berbasis reference/order ID unik guna mencegah duplikasi klaim durasi VIP saat terjadi webhook ganda.
  - Perpanjangan masa aktif premium (`extendUserPremium`) bersifat non-downgrade (mempertahankan tier yang lebih tinggi jika user membeli tier lebih rendah saat tier tinggi masih aktif).
- **Taste of Premium & Habituation Loop**:
  - Vote reward di Top.gg memberikan akses VIP Starter 12 jam secara gratis tanpa diskriminasi.
  - Notifikasi perpanjangan 24 jam sebelum kedaluwarsa via DM ramah Discord Components V2 dengan tombol perpanjang 1-klik, dilindungi deduplikasi anti-spam (`last_expiring_reminder_sent`).

---

# 📐 BAGIAN 2, Standar Clean Architecture

## 2.1 The 7 Coding Laws of Senior Developer

Semua penulisan kode baru dan refaktorisasi wajib menerapkan 7 hukum arsitektur berikut:

1. **Law 1: Keep the main path easy to follow (Guard Clauses)**
   - Hindari nested if-else yang dalam (_arrow anti-pattern_).
   - Gunakan early return di awal fungsi untuk menangani edge case, pengecekan izin, cooldown, dan validasi gagal.
   - Happy path harus berada di indentasi terluar.

2. **Law 2: Name things by meaning (Domain Naming)**
   - Dilarang memakai nama variabel generik: `data`, `res`, `result`, `obj`, `temp`, `val`.
   - Gunakan nama eksplisit yang mencerminkan makna dan unit: `memberExperiencePoints`, `pendingTradeOffer`, `targetChannelId`.

3. **Law 3: Keep external systems behind a boundary (Adapters)**
   - Format data eksternal (Discord raw interactions, third-party API, database rows) tidak boleh bocor ke logika bisnis.
   - Bungkus sistem eksternal di folder `src/adapters/` (`interactionBoundaryAdapter.js`, `paymentBoundaryAdapter.js`).

4. **Law 4: Make invalid states harder to represent (State Enums)**
   - Dilarang memakai status string bebas yang rawan typo (`'done'`, `'fin'`).
   - Gunakan enum terpusat di `src/domain/DomainStates.js` dan validator transisi `canTransitionState()`.

5. **Law 5: Separate decisions from actions (Pure Engines vs I/O)**
   - Pisahkan logika perhitungan murni (_Pure Calculations_) dari operasi I/O dan mutasi state (_Side-Effects_).
   - Fungsi di `src/domain/decisions/` harus deterministik tanpa menyentuh database atau Discord API.

6. **Law 6: Make errors useful (Structured Domain Errors)**
   - Dilarang melempar `new Error('pesan')` biasa.
   - Gunakan `DomainError` dari `src/errors/DomainError.js` yang memuat `code`, `userMessage`, dan `context` diagnostik.

7. **Law 7: Keep changes focused (Single Responsibility)**
   - Satu berkas, satu tanggung jawab terisolasi. Hindari _god object_.

---

# 🚀 BAGIAN 3, Deployment & Konfigurasi Lingkungan

## 3.1 Panel Pterodactyl

- Variabel eksekusi terkunci: `CMD_RUN = npm start`.
- Token pertama wajib binary `/usr/local/bin/npm` atau `node`.
- Urutan restart dijamin otomatis:
  ```text
  npm start ──► prestart (node scripts/migrate.js) ──► start (node shard.js)
  ```
- Dilarang memindahkan script migrasi ke kolom panel. Jika migrasi gagal, proses berhenti sebelum bot online demi integritas database.

## 3.2 Daftar Migrasi Skema Bernomor (Ledger 57 Migrasi)

| ID Migrasi                                       | Deskripsi & Fungsi                                                                                                                                                        |
| :----------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `v1_add_mannersPoint`                            | Tambah kolom mannersPoint ke user_leveling                                                                                                                                |
| `v2_add_dailyNotify`                             | Tambah kolom dailyNotify ke user_profiles                                                                                                                                 |
| `v3_add_economy_deposit`                         | Tambah kolom economy_deposit ke user_profiles                                                                                                                             |
| `v4_add_economy_investments`                     | Tambah kolom economy_investments ke user_profiles                                                                                                                         |
| `v5_add_coupons`                                 | Tambah kolom coupons ke UserSurvivals (Naura Coupon jadi kolom sendiri)                                                                                                   |
| `v6_move_coupons_to_column`                      | Pindahkan saldo Naura Coupon dari rpg_state ke kolom coupons                                                                                                              |
| `v7_add_index_user_leveling`                     | Tambah composite index (guildId, userId) ke user_leveling                                                                                                                 |
| `v8_add_index_user_warns`                        | Tambah composite index (guildId, userId) ke user_warns                                                                                                                    |
| `v9_add_index_user_friends`                      | Tambah index pada user1Id dan user2Id di UserFriends                                                                                                                      |
| `v10_add_index_user_friends_2`                   | Tambah index pada user2Id di UserFriends                                                                                                                                  |
| `v11_add_index_user_cosmetics`                   | Tambah index pada userId di user_cosmetics                                                                                                                                |
| `v12_add_index_user_pets`                        | Tambah index pada userId di UserPets                                                                                                                                      |
| `v13_add_reputation`                             | Tambah kolom reputation ke user_profiles                                                                                                                                  |
| `v14_make_language_nullable`                     | Ubah kolom language agar DEFAULT NULL supaya fallback ke pengaturan Guild bekerja                                                                                         |
| `v15_add_aiPersona`                              | Tambah kolom aiPersona ke user_profiles                                                                                                                                   |
| `v16_add_activeBanners`                          | Tambah kolom activeBanners ke user_profiles                                                                                                                               |
| `v17_add_role_leases`                            | Buat tabel role_leases untuk sewa role berbayar                                                                                                                           |
| `v18_giveaway_participants`                      | Tambah kolom requirements, participants, dan winners ke giveaways                                                                                                         |
| `v19_add_clan_columns`                           | Tambah kolom clanId di UserSurvivals                                                                                                                                      |
| `v20_add_clan_quests`                            | Tambah kolom questsState di GuildClans                                                                                                                                    |
| `v21_create_duel_records`                        | Buat tabel duel_records untuk menyimpan PvP MMR dan statistik                                                                                                             |
| `v22_add_notification_prefs`                     | Tambah kolom notification_prefs ke user_profiles                                                                                                                          |
| `v23_upgrade_user_pets`                          | Sistem Pet Lanjutan: Tambah mood, evolutionStage, dan passiveSkill                                                                                                        |
| `v24_add_world_boss_and_clan_territory`          | Buat tabel world_bosses dan clan_territories untuk MMORPG Survival                                                                                                        |
| `v25_upgrade_user_cards_system`                  | Upgrade tabel user_cards dengan cardCode, printNumber, quality, frame, dan dyeColor                                                                                       |
| `v26_create_user_card_decks`                     | Buat tabel user_card_decks untuk TCG Battle Deck & Tower of Babel                                                                                                         |
| `v27_create_minecraft_links`                     | Buat tabel minecraft_links untuk penautan akun Minecraft & Discord                                                                                                        |
| `v28_create_prediction_markets_and_bets`         | Buat tabel prediction_markets dan prediction_bets untuk Pari-Mutuel Prediction Market                                                                                     |
| `v29_upgrade_world_boss_phases`                  | Tambah kolom phase, shieldHp, maxShieldHp, roleContributions, mvpUserId, dan lastHitUserId ke world_bosses                                                                |
| `v30_create_user_cafes`                          | Buat tabel user_cafes untuk Cozy Cyber-Cafe & Maid Lounge Sim                                                                                                             |
| `v31_upgrade_user_cards_fusion_inscription`      | Tambah kolom isAwakened, awakeningLevel, inscription, dan originalMinterId ke user_cards                                                                                  |
| `v32_upgrade_territories_and_pets`               | Tambah kolom defenseLevel, clanName, contributingClanIds ke clan_territories dan fusionCount, cosmicAura, habitatRoom ke UserPets                                         |
| `v33_create_sprint20_milestone_tables`           | Buat tabel coliseum_teams, guild_personas, server_stocks, user_stock_holdings, dan tambah kolom hallLayout di GuildClans                                                  |
| `v34_add_voiceMinutes_to_user_leveling`          | Tambah kolom voiceMinutes ke user_leveling untuk tracking Voice XP dan aktivitas voice                                                                                    |
| `v35_create_user_portfolios`                     | Buat tabel user_portfolios untuk sistem Member Portfolio publik (Sprint 21)                                                                                               |
| `v36_create_season_passes`                       | Buat tabel season_progress untuk sistem Musim & Battle Pass 30-Hari                                                                                                       |
| `v37_create_user_greenhouses`                    | Buat tabel user_greenhouses untuk sistem Cyber-Agronomy & Hidroponik                                                                                                      |
| `v38_create_cross_server_caravans`               | Buat tabel trade_caravans dan caravan_escorts untuk Karavan Dagang Lintas Server & PvP Ambush                                                                             |
| `v39_create_community_dungeons`                  | Buat tabel community_dungeons untuk Custom Community Dungeon Maker & Creator Royalty                                                                                      |
| `v40_create_semantic_memories_table`             | Buat tabel semantic_memories untuk Living AI Semantic Vector Memory & Server RAG                                                                                          |
| `v41_create_server_treasuries_and_currency_v2`   | Buat tabel server_treasuries dan tambah kolom lotteryTickets, lastNoviceAidClaimAt di UserSurvivals serta infrastructurePoints di clan_territories                        |
| `v42_create_lottery_winners_ledger`              | Buat tabel lottery_winners untuk mencatat riwayat pemenang undian mingguan Astral Lottery                                                                                 |
| `v43_add_buyout_to_market_auctions`              | Tambah kolom buyoutPrice ke market_auctions untuk fitur beli instan di bursa lelang                                                                                       |
| `v44_add_paranoid_deleted_at_to_critical_tables` | Tambah kolom deletedAt untuk Sequelize paranoid soft-delete architecture pada tabel-tabel krusial (UserProfile, GuildSettings, UserSurvival, TradeCaravan, MarketAuction) |
| `v45_repair_corrupt_vitals_dead_end`             | Perbaiki dan pulihkan data vitals (HP, hunger, thirst, stamina) pemain yang korup atau bernilai 0 ke kondisi aman (100)                                                   |
| `v46_add_premium_tier_to_user_profiles`          | Tambah kolom premium_tier ke user_profiles untuk sinkronisasi tingkatan VIP/Patron                                                                                        |
| `v47_rename_currencies_to_slice_of_life`         | Perbarui nama kolom mata uang ke era Slice of Life: sukamajuCoins, scholarshipVouchers, dan pratamaDollars                                                                |
| `v48_add_adisha_diamonds`                        | Tambah kolom adishaDiamonds ke UserSurvivals untuk mata uang premium Berlian Adisha (BA)                                                                                  |
| `v49_add_medali_permainan`                       | Tambah kolom medaliPermainan untuk reward dan progres permainan                                                                                                           |
| `v50_create_story_progress_and_user_npcs`        | Buat persistensi story progress dan relasi NPC pemain                                                                                                                     |

---

## 🔗 Peta Hubungan Dokumen Ekosistem (Pentalogi Dokumentasi)

Seluruh kontributor dan agen AI wajib memahami posisi dokumen ini dalam ekosistem tata kelola repositori:

| Dokumen                  | Sumber Kebenaran (_Source of Truth_) | Pertanyaan Utama yang Dijawab                                                              |
| :----------------------- | :----------------------------------- | :----------------------------------------------------------------------------------------- |
| [`README.md`](README.md) | **Portal & Instalasi Publik**        | "Bagaimana cara memasang, menjalankan, dan memahami arsitektur dasar bot?"                 |
| [`PRD.md`](PRD.md)       | **Kebutuhan Produk & Personas**      | "Fitur apa yang sedang dibangun, mengapa dibuat, untuk siapa, dan prioritasnya apa?"       |
| [`DESIGN.md`](DESIGN.md) | **Bahasa Desain & UI Tokens**        | "Bagaimana aturan warna, glassmorphism, 3D avatar viewer, dan Components V2?"              |
| [`RULES.md`](RULES.md)   | **Konstitusi & Standar Teknis**      | "Bagaimana aturan hukum kode, batas transaksi atomik DB, keamanan, dan anti-crash?"        |
| [`AGENTS.md`](AGENTS.md) | **Navigasi & SOP AI Agent**          | "Di mana letak file-nya, bagaimana alur data interaksi ke database, dan apa checklist QA?" |
| [`TODO.md`](TODO.md)     | **Roadmap & Sprint Backlog**         | "Pekerjaan apa yang sedang berlangsung dan apa prioritas berikutnya?"                      |
