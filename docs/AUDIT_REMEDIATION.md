# Remediasi Audit Naura Hoshino V2

## 1. Ringkasan eksekutif

Dokumen ini mencatat remediasi audit menyeluruh pada repositori Naura Hoshino V2.
Tujuan awal audit adalah menemukan celah error, bug, dan ancaman keamanan, lalu
menerapkan semua perbaikan yang disarankan sampai tuntas dengan pola kecil per
wave dan commit atomik.

Hasil akhir rangkaian perbaikan berada pada commit
`6c3b9396f0b53f6c0e2921d71570f3c1389c63d1` (hash pendek `6c3b9396`), yang saat
dokumen ini ditulis menjadi HEAD branch `main` dan juga HEAD branch sumber
`fix/audit-remediation`. Perbaikan dikelompokkan dalam lima wave: uang dan data,
dashboard, deploy/CI/secret, runtime, dan governance.

Verifikasi akhir bersifat per tahap yang benar-benar dijalankan: tahap 1 sampai
8 pass, dan tahap 9 dijalankan ulang sebagai isolated tests dengan hasil
2264 tests, 2252 pass, 0 fail, dan 12 skipped. Satu invocation tunggal
`npm run qa` melewati timeout tool pada tahap 9, sehingga dokumen ini tidak
mengklaim satu proses `npm run qa` tunggal selesai tanpa timeout. Rincian
verifikasi ada di bagian 9.

## 2. Konteks dan keputusan

Keputusan yang memandu remediasi:

- Reuse pola internal repo yang sudah ada sebelum menambah mekanisme baru,
  termasuk container, contract, cache manager, dan helper transaksi yang sudah
  menjadi konvensi proyek.
- Fail-closed untuk jalur yang sebelumnya fail-open, terutama jalur yang
  menyentuh uang, data, sesi dashboard, secret, dan migrasi database.
- Commit kecil per wave dan per sub-bagian, supaya setiap perubahan dapat
  ditelusur, diuji, dan dibatalkan secara terpisah.
- Tidak rewrite total. Perubahan diarahkan pada titik kegagalan yang terukur,
  bukan mengganti subsistem secara menyeluruh.
- Tidak push ke `main` sebelum QA tahap berjalan hijau untuk wave yang
  bersangkutan.
- Merge ke `main` dilakukan fast-forward, tanpa konflik, dan tanpa force-push.

## 3. Wave 1: uang dan data

### 3.1 Wave 1A

- Gacha: debit terkunci dan terverifikasi sebelum hasil diberikan, sehingga
  saldo tidak dapat dipakai dua kali secara bersamaan.
- Daily claim: claim-first dengan perilaku fail-closed, sehingga kegagalan
  pencatatan klaim tidak menghasilkan hadiah ganda.
- Leaderboard guild: perhitungan guild diperbaiki agar tidak tercampur dengan
  agregasi yang salah.

### 3.2 Wave 1B

- Marketplace: claim-before-pay yang kondisional, sehingga pembayaran tidak
  terjadi sebelum klaim item terkonfirmasi pada jalur yang memerlukannya.
- Territory: increment atomik plus kompensasi bila langkah lanjutan gagal.
- Voucher: atomic claim plus unburn dan `grantConfirmed`, sehingga voucher
  yang gagal diberikan dapat dikembalikan dan grant yang terkonfirmasi
  tercatat dengan benar.

### 3.3 Wave 1C

- Migrasi v56 memperbaiki v47 dengan guard yang aman dijalankan ulang.
- Boot guard migrasi bersifat fail-closed: kegagalan migrasi menghentikan boot
  daripada melanjutkan di atas skema yang tidak konsisten.
- Fallback versi gagal keras saat `package.json` sebagai SSOT versi tidak
  termuat, daripada menebak versi dari sumber lain.

### 3.4 Wave 1D

- Flush write-behind dilakukan dalam satu transaksi dengan snapshot dan
  uncertain semantics, sehingga status kegagalan tulis tidak disamarkan
  sebagai sukses.
- Guard saldo absolut diterapkan pada `updateUser*`: nilai saldo absolut hanya
  boleh melalui `allowAbsoluteSaldo` untuk owner admin. Jalur normal tetap
  memakai operasi increment/debit atomik.
- Vitals dan craft memakai debit dan draft mutation dengan kompensasi.
- JSON corrupt dikarantina sebagai `corrupt_json`, bukan ditimpa diam-diam.
- Payment idempotency strict diterapkan melalui ledger `payment_idempotency`
  pada migrasi v57.

Verifikasi Wave 1D: 135/135.

## 4. Wave 2: dashboard

### 4.1 Wave 2A

- CSRF ditegakkan melalui Origin dan Fetch Metadata.
- Logout bersifat POST-only.
- Gerbang analytics, AI, dan socket identity dipindahkan ke sesi server,
  bukan kepercayaan terhadap data dari klien.

### 4.2 Wave 2B

- Cache leaderboard publik dipisahkan dari data personal.
- CSP memakai nonce dan `connectSrc` terbatas.
- HSTS untuk HTTPS diterapkan.
- CORS memakai allowlist yang fail-closed.
- Akses statis `/src` dan `/shared` dibatasi.
- Cache-Control private diterapkan untuk API login.

### 4.3 Wave 2C

- Metrics token bersifat fail-closed.
- Verifikasi Minecraft melalui dashboard bersifat fail-closed.
- Akses map-data IDOR dipaksa ke sesi sendiri kecuali untuk owner.
- SSE wildcard dihapus.

### 4.4 Wave 2D

- Sink HTML terverifikasi lolos escape, dan kepercayaan terhadap tier/owner
  dari `sessionStorage` dihapus.

### 4.5 Wave 2E

- Verifikasi Wave 2: 72/72.

## 5. Wave 3: deploy, CI, dan secret

- Auto-update destruktif dicabut dari `prestart` dan `dev`. `ensure-build`
  hanya melakukan build yang aman.
- `loader.js` dilacak dan bersifat fail-closed. Keputusan ini didasarkan pada
  temuan Wave 3 dengan bukti `CMD_RUN node loader.js` sebagai dasar keputusan.
- `migrate`, `warmup`, dan install-start lebih fail-closed tanpa melemahkan
  `SKIP_DB_MIGRATE` sebagai pintu darurat yang disengaja.
- CI setara QA ditambah dashboard build dan smoke, dengan permissions
  `contents: read`.
- `package-deploy` memakai allowlist tanpa `.env`. `create-clean-backup` tetap
  berbasis allowlist.
- Dependabot diarahkan ke discord.js untuk jalur keamanan.
- `.gitignore` dan check-secrets diperkuat, dengan placeholder `CHANGE_ME`.
- Workflow dipinning tanpa SHA karangan. Catatan keterbatasannya: verifikasi
  SHA pin workflow tidak dapat diasumsikan lengkap dari sesi ini bila registry
  atau sumber pin tidak tersedia untuk diperiksa.

## 6. Wave 4: runtime

### 6.1 Wave 4A

- Timeout AI per provider diterapkan.
- Deadline cascade memakai default 30000ms.
- Circuit breaker memakai single-probe.
- Kuota atomik memakai Redis INCR dengan fallback lokal.
- Gemini `systemInstruction` diteruskan melalui jalur SDK.

### 6.2 Wave 4B Grup A

- Stale component dibersihkan.
- `respondError` dipakai sebagai jalur respons error yang konsisten.
- Autocomplete memiliki timeout 2500ms.
- Attachment gallery yang yatim dibuang.

### 6.3 Wave 4B Grup B

- Pomodoro cleanup dilakukan dan XP diberikan satu kali.
- Weather memakai `activeDay`.
- `survivalContext` identity dibersihkan.
- `interactionPipeline`: status navigated tidak delete.

### 6.4 Wave 4B Grup C

- `cleanupGuildState` untuk musik diterapkan.
- Handler `playerDestroy` ditambahkan.
- `renderPanel` memakai satu interval.
- `savedQueues` memiliki TTL.

### 6.5 Wave 4B Grup D

- Canvas worker di-recycle saat timeout.
- Antrean basi tidak di-dispatch.
- Shutdown menolak task pending.
- Exit dan error worker bersifat idempotent.
- `timeoutMs` memakai operator `??` agar nilai 0 yang sah tidak tertimpa
  default.

### 6.6 Wave 4C

- `errorHandler` memakai bounded exit untuk uncaught dan `FATAL_CRASH` saja.
- Guard duplikasi listener diterapkan.
- Startup fatal untuk login, DB, dan command kosong ditangani.
- `SIGHUP` ditangani.
- Lifecycle flush melaporkan kegagalan dengan benar dan exit 1 bila flush
  gagal.
- Flush kedua dilakukan setelah `client.destroy`.
- `dashboard.close` di-await.
- Flush `xpBuffer` me-reject dengan `AggregateError`.
- `logWriter` melakukan redaksi secret sempit.

Verifikasi Wave 4 terpadu: 142/142.

## 7. Wave 5: governance

- Uptime memakai `container.resolve`, menggantikan `global.client`.
- Owner `eco_reset` melakukan hard-delete dengan `force: true` pada kedua
  profil, plus purge antrean dan invalidasi Redis agar data tidak resurrect.
- Expedition memakai `cacheManager.incrementUserSurvival`.
- Bare save pada services memakai `fields` eksplisit, dengan catatan capsule
  adalah Mongoose sehingga tidak dipaksakan `fields` Sequelize.
- Selector ESLint dan cek drift baru diterapkan bertahap untuk `global.client`,
  bare save, dan canvas require. Counter dan JSON massal tetap pada level warn.
- Crypto dipakai untuk password dan ID auction/guildBoard/typerace pada titik
  yang terverifikasi.
- Shim `src/survival/engines/arcadeEngine.js` melakukan re-export ke engine
  hidup `src/arcade/arcadeEngine.js`.
- Timestamp pada generator token dihapus agar hasil deterministik.
- Docs diperbarui: migrasi sampai v57, QA 9 tahap, mobile belum ada dan tidak
  ada script `mobile:build`.
- `index.js`: registrasi phantom trio contract economy/survival/music dicabut,
  dan `arcadeContract` didaftarkan secara lazy. Singleton dari resolve identik
  dengan require langsung.

## 8. Tabel commit

Hash pendek berurutan dari baseline sampai HEAD sebelum commit dokumentasi ini:

| Hash pendek | Peran                                              |
| ----------- | -------------------------------------------------- |
| `14e3ef71`  | Baseline WIP                                       |
| `551e7fc9`  | Wave 1A                                            |
| `bfed3b56`  | Marketplace (Wave 1B)                              |
| `e1fc4db0`  | Territory (Wave 1B)                                |
| `6148b463`  | Voucher (Wave 1B)                                  |
| `75ce78e0`  | Migrasi v56 perbaikan v47 guarded (Wave 1C)        |
| `4b03862d`  | Boot guard migrasi fail-closed (Wave 1C)           |
| `7d34ee74`  | Fallback versi gagal keras (Wave 1C)               |
| `7d8c4dc3`  | Cache flush satu transaksi (Wave 1D)               |
| `39373283`  | Guard saldo absolut dan JSON (Wave 1D)             |
| `e687156e`  | Payment idempotency ledger v57 (Wave 1D)           |
| `a4a20952`  | Wave 2A: CSRF, sesi server, logout POST-only       |
| `6777071b`  | Wave 2B: cache, CSP, CORS, header                  |
| `addb7790`  | Wave 2C: metrics, Minecraft verify, IDOR, SSE      |
| `e7d4e70d`  | Wave 2D: escape sink HTML                          |
| `f8686c18`  | Wave 2E closure: verifikasi Wave 2                 |
| `089fba0d`  | Wave 3: deploy, CI, secret                         |
| `febf55db`  | Wave 4A: AI timeout, deadline, breaker, kuota      |
| `8633f5fc`  | Wave 4B Grup A                                     |
| `11bf90b3`  | Wave 4B Grup B                                     |
| `a63fbdb6`  | Wave 4B Grup C                                     |
| `8e99c169`  | Wave 4B Grup D: canvas worker                      |
| `7f9a4ae7`  | Wave 4C: lifecycle dan errorHandler                |
| `6ebba3bc`  | Container arcade contract                          |
| `6c3b9396`  | Governance Wave 5 dan HEAD sebelum dokumentasi ini |

## 9. Verifikasi akhir

Angka verifikasi yang benar-benar dijalankan:

- Wave 1D: 135/135.
- Wave 2: 72/72.
- Wave 4 terpadu: 142/142.
- QA tahap 1 sampai 8: pass.
- QA tahap 9 rerun isolated tests: 2264 tests, 2252 pass, 0 fail, 12 skipped.
- Drift: bersih.
- Em dash: bersih.

Caveat wajib: satu invocation tunggal `npm run qa` melewati timeout tool pada
tahap 9. Klaim yang sahih adalah QA hijau per tahap yang dijalankan, dengan
tahap 9 dibuktikan melalui rerun isolated tests di atas. Dokumen ini tidak
mengklaim satu proses `npm run qa` tunggal selesai tanpa timeout.

## 10. Keterbatasan dan follow-up terukur

Berikut ini sengaja belum diklaim selesai:

- Status ledger produksi v47 adalah UNKNOWN dari sesi ini. Migrasi v56 guarded
  dimaksudkan aman dijalankan operator, tetapi verifikasi live tetap perlu
  query produksi.
- `unsafe-inline` pada CSP dan handler atribut inline massal belum dimigrasi
  penuh. Kompensasi saat ini adalah escape pada sink HTML yang terverifikasi.
- Swap SSOT token penuh antara `tokens.css` dan `tokens.generated.css` belum
  dilakukan. Yang selesai adalah timestamp deterministik pada generator token.
- Sapuan `Math.random` untuk ekonomi secara luas belum dilakukan massal. Yang
  selesai adalah password dan ID pada titik yang terverifikasi.
- Promosi ESLint untuk counter/JSON `update*` ke error massal belum dilakukan.
- Perilaku live tertentu Discord, Lavalink, dan provider AI, transport cluster,
  zombie aktual, dan boot end-to-end tidak dibuktikan oleh sesi statis dan
  isolated ini.
- 12 skipped pada rerun test tahap 9 adalah skip mode isolasi sesuai AGENTS.md,
  bukan pass live.

## 11. Cara verifikasi ulang untuk pembaca

Jalankan dari root repositori:

```bash
npm run qa
```

Catatan: bila satu invocation tunggal `npm run qa` terlalu lama dan melewati
timeout tool atau terminal, jalankan tahap QA secara per tahap sebagaimana
yang dilakukan pada remediasi ini, termasuk rerun isolated tests untuk tahap 9
dengan runner isolasi repo (`scripts/run-isolated-tests.js`).

Pemeriksaan terkait:

```bash
node scripts/check-em-dash.js
npm run verify:drift
```

## 12. Status rilis

Sebelum commit dokumentasi ini, branch `main` dan branch
`fix/audit-remediation` sama-sama berada di
`6c3b9396f0b53f6c0e2921d71570f3c1389c63d1`. Setelah commit dokumentasi ini,
hash HEAD akan maju satu commit docs dari `6c3b9396`. Karena itu hash
`6c3b9396` pada dokumen ini merujuk pada posisi HEAD sebelum commit dokumentasi
ditambahkan, bukan hash final setelah commit dokumentasi.

## 13. Verifikasi & Remediasi Lanjutan

Review ulang atas commit `d6f0f7a2..193cfbbc` menemukan beberapa regresi P0
dan celah P1/Wave 1-5 serta dua kegagalan CI (`Lint & Format Check` dan
`Playwright Smoke`). Seluruh temuan diperbaiki tanpa melemahkan guard keamanan:

- **P0 (Core & Interaksi)**:
  - `componentRouter.js` & `interactionGuards.js`: memulihkan penolakan
    komponen yang sudah dibalas/di-defer secara nyata sambil tetap
    mengizinkan auto-defer guard (`_autoDeferredByGuard`), serta memberi
    `.unref()` pada stale timer.
  - `errorHandler.js`: mengenali `err.cause.code`, `EHOSTUNREACH`,
    `ECONNABORTED`, `UND_ERR_*`, dan `TypeError: fetch failed` sebagai galat
    jaringan yang dapat dipulihkan sebelum fallback ke fatal exit.
  - `dailyButtons.js` & `dailyClaim.js`: menyelaraskan kunci terdistribusi ke
    `daily:<userId>`, memverifikasi ulang `cooldowns.daily` di dalam mutator
    atomik, dan menghentikan pengembalian shield setelah klaim tercatat.
  - `cacheManager.js`: membaca `row.getDataValue(field)` sebelum `cloneJson`
    agar JSON korup di `UserProfile.inventory` tidak tertutupi getter model.
- **Wave 1 (Ekonomi, Vital, Migrasi & Cache)**:
  - `economy.js` & `activity.js`: membatasi rollback status lelang hanya untuk
    penolakan pra-debit dan menghindari auto-refund saat hasil transaksi belum
    pasti; menegakkan batas `maxControlPoints` di SQL serta rollback aman saat
    teritori tidak ditemukan (`404`).
  - `survivalVitals.js` & `gacha.js`: fail-closed saat total debit vital nol,
    parsing `rpg_state` string secara aman saat rollback gacha, dan melacak
    status `refundDebit`.
  - `cacheManager.js`, `premiumStore.js`, `transactionHelper.js`,
    `idempotentBusinessTransaction.js`, & `dbMigrator.js`: memisahkan kegagalan
    pra-transaksi vs pasca-commit via `enteredCallback`, melakukan `flushUser`
    setelah `grantPremium`, menambahkan `medaliPermainan` ke
    `PROFILE_CURRENCIES`, indeks `payment_idempotency_pending`, pembatasan
    `current_schema()` + `has_table_privilege(..., 'UPDATE')`, serta guard
    kolom hilang yang spesifik untuk migrasi `v56`.
- **Wave 2 (Keamanan Dashboard, CSP, CSRF, Socket & E2E)**:
  - `server.js`: menambahkan `style-src-attr` dan `style-src-elem` agar
    komponen UI & Shadow DOM tetap tampil sesuai CSP, menata ulang mapping
    aset `/src/{js,css,components,lib}`, dan merutekan `/index.html` melalui
    `view("index.html")` beserta pengecualian `.html` pada `serveDist`.
  - `csrf.js`: memperbaiki `hasSessionCookie` untuk request tanpa cookie sesi,
    memvalidasi kecocokan skema origin bila HTTPS/forwarded-proto tersedia,
    dan menempatkan pemeriksaan `Sec-Fetch-Site` sebelum `isSameHostOrigin`.
  - `companionWidget.js`, `chatPage.js`, & `automod.html`: memperbarui tautan
    `/chat`, menambahkan pesan 401 ramah login Discord, serta mengganti
    interpolasi `innerHTML` di halaman automod dengan node DOM `textContent`.
  - `routes/api/activity.js`, `routes/api.js`, `minecraftBridge.js`, &
    `sockets/index.js`: mewajibkan `requireApiLogin` pada `/api/chat`, menutup
    endpoint Minecraft verify non-owner bila secret kosong, mengecek
    `expectedUserId` sebelum mutasi, memuat ulang sesi socket di
    `chat_message`, dan memperbaiki properti `socket.townUser.userId`.
  - `command.spec.js`: mengganti `page.request.get("/api/me")` ke `fetch` di
    konteks halaman agar melewati `page.route` mock Playwright secara konsisten.
- **Wave 3-5 & CI Hygiene**:
  - `warmup-cache.js`, `redisManager.js`, `logWriter.js`,
    `canvasWorkerPool.js`, `autocomplete.js`, `aiEnsembleRouter.js`,
    `pomodoro.js`, `owner.js` (`eco_reset`), `predictionEngine.js`,
    `lifecycleManager.js`, `check-secrets.js`, & `.github/workflows/strix.yml`.
