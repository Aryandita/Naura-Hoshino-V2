# Rencana pengujian prolog di hosting

Status: persiapan, belum dijalankan di Tinnzstore. Pemilik meminta agar pengujian dijalankan di hosting dan mengizinkan pembuatan database uji. Panel yang telah diperiksa menyediakan MySQL dan SFTP; akses shell dan PostgreSQL terpisah belum terkonfirmasi. Dokumentasi publik yang relevan untuk paket ini belum ditemukan.

## Prasyarat sebelum menjalankan

- Identifikasi cara menjalankan proses tes terpisah tanpa mengubah startup bot atau menjalankan ulang loader yang dapat reset checkout. Konsol bot tidak otomatis merupakan shell. Jangan masukkan perintah shell ke stdin proses bot.
- Gunakan PostgreSQL khusus uji di hosting atau layanan staging yang terisolasi dari Supabase produksi. Uji PostgreSQL tidak dapat digantikan dengan MySQL.
- Pastikan bind, autentikasi, hak akses, batas CPU/RAM/disk, lifecycle, serta prosedur membersihkan data uji. Jangan membuka database untuk seluruh internet untuk kemudahan tes.
- Gunakan data sintetis; jangan gunakan file `.env`, token Discord, URL webhook, backup produksi, atau konfigurasi layanan produksi.
- Siapkan checkout/versi uji yang dapat ditinjau. Tidak menganggap perubahan lokal sudah ada di server. Jangan menjalankan `npm start` pada checkout produksi hanya untuk menjalankan tes karena lifecycle `prestart` menjalankan migrasi.

## Tes yang harus dijalankan

1. `src/survival/engines/storyIsolatedPostgres.test.js`: inisialisasi dua koneksi, persaingan pilihan dan respons hilang yang disimulasikan.
2. `src/managers/storySchemaPostgres.test.js`: migrasi, RLS, hak backend dan deteksi grant anon; tes ini membuat dan menghapus tabel serta role dalam database tes. Hanya jalankan pada instance PostgreSQL yang sepenuhnya khusus uji.
3. Tambahkan pengujian proses benar-benar mati dan restart, jalur integrasi Story Mode, serta uji Discord Alpha setelah implementasi siap. Tes di atas belum membuktikan hal tersebut.
4. Catat versi kode, tanggal, target lingkungan, hasil dan error tanpa kredensial; hentikan proses uji dan pastikan resource sementara dibersihkan.

## Guard yang ada

Kedua tes PostgreSQL sengaja hanya menerima endpoint loopback `127.0.0.1:55439`, database `postgres` dan user khusus `naura_story_test`. Jangan melemahkan guard agar tes dapat diarahkan ke Supabase produksi. Untuk host PostgreSQL yang berbeda, bangun isolasi dan guard baru sesuai lingkungan, termasuk bukti target sekali pakai, sebelum menjalankan tes destruktif.

MySQL yang ditawarkan panel dapat berguna untuk uji dialek tambahan setelah koneksi aman, driver dan metode eksekusi tersedia, tetapi bukan bukti lulus PostgreSQL. Mengosongkan sumber koneksi pada form panel mengizinkan koneksi dari mana saja menurut keterangan panel; sumber koneksi internal yang benar belum diketahui.
## Pembaruan persiapan bot utama - 14 November 2026

Pemilik memilih identitas bot Naura utama selama maintenance. Proyek PostgreSQL uji terpisah `Naura Story Alpha Test` (`pzwuextkmfqphxzckvfz`) telah digunakan untuk tes transaksi terarah dari Tinnzstore. Status awal pada bagian di atas adalah catatan historis; tes runtime menyeluruh dan tampilan Discord tetap belum dijalankan.

### Mode Isolasi Staging Prolog (`PROLOGUE_STAGING_MODE`)

Implementasi isolasi runtime bot utama kini tersedia melalui [`src/config/prologueStagingIsolation.js`](../src/config/prologueStagingIsolation.js) dan variabel environment di `src/config/env.js`:

- `PROLOGUE_STAGING_MODE="true"` (atau alias `STORY_STAGING_MODE="true"`) wajib menunjuk `STORY_STAGING_PROJECT_ID="pzwuextkmfqphxzckvfz"` dan selalu menolak proyek produksi Supabase (`ceqkjzvrxyifxzgxtkig`), fallback SQLite, serta `GUILD_ID` kosong/tidak valid. Guard `resolveEffectivePostgresTarget()` juga memverifikasi host + user efektif koneksi secara ketat dan menolak konfigurasi campuran (`MIXED_TARGET_REJECTED`, misalnya `DATABASE_URL` ke host lain walau `DB_USER` mencantumkan ref staging, host sintetis non-Supabase, atau pooler multi-tenant tanpa sufiks `.<ref>`). Untuk Postgres lokal pengujian, set `ALLOW_LOCAL_PROLOGUE_STAGING="true"`.
- `scripts/migrate.js` saat mode staging aktif tidak menjalankan `sequelize.sync()` (35 model penuh); skrip hanya menerapkan `v51`-`v55`, menjalankan `remediateStagingTableGrants()`, dan memverifikasi keutuhan kelima tabel staging via `verifyPrologueStagingDatabase()`.
- `scripts/warmup-cache.js`, `mongoManager`, `redisManager` (dipaksa in-memory fallback), `cronManager`, RSS, Web Dashboard, `apiHealthService`, `musicManager`, `clusterManager`, `messageCreate`, serta ready handlers selain `presenceRotation` otomatis dinonaktifkan saat mode staging aktif.
- `CommandHandler.deploy()` memaksa scope deploy per-guild (`staging-guild:<GUILD_ID>`) walau `NODE_ENV=production` dan tidak menyentuh bulk command global (`DEPLOY_GUILD_ONLY="true"` juga mendukung penguncian guild tanpa menonaktifkan layanan lain).
- Interaksi Discord disaring pada `src/events/interactionCreate.js` dan `/survival` sehingga hanya `/survival profile story` dan komponen prolog (`sol_*`, `vn_choice_*`, `survival_story_*`) yang diproses, memakai profil & status survival sintetis read-only agar tidak menyentuh `user_profiles`, `UserSurvivals`, atau `GuildSettings`.

### Prosedur Rollback Staging ke Produksi / Normal

1. Matikan `PROLOGUE_STAGING_MODE` (`false`) dan `DEPLOY_GUILD_ONLY` (`false`), lalu kembalikan `.env` & file CA (`DB_SSL_CA_PATH`) produksi sebelum restart. Pastikan `AUTO_UPDATE=0` selama periode uji bila tidak ingin `ensure-build.js` menarik ulang branch lain.
2. Pada server Discord uji `GUILD_ID`, bila bot kembali ke mode global produksi, deploy produksi otomatis membersihkan leftover guild command (`Routes.applicationGuildCommands(clientId, guildId)` dengan body `[]`) atau jalankan `npm run deploy`.
3. Pastikan `DATABASE_URL` / `DB_*` menunjuk kembali cluster target normal dan verifikasi koneksi TLS (`DB_SSL="true"` serta CA resmi provider) sebelum menyalakan shard produksi.

### Penanganan HTTP 502 Node Musik Publik

- Root cause: `NodeSelector.buildTieredNodeList()` selalu mendaftarkan node publik Tier-3 (`Millohost Public Node`, `Serenetia Public Node` di `src/config/lavalink-fallbacks.json`) saat boot. Saat reverse proxy node publik (Cloudflare/Nginx) mengembalikan HTTP 502/503/504, handshake WebSocket terus retry 5 detik sekali (`nodeError` error storm), `Rest.get()` Poru menerima string HTML mentah ketika `content-type !== "application/json"`, dan `Node.reconnect()` dapat melempar error di dalam `setTimeout` saat melewati `reconnectTries`.
- Mitigasi: `CircuitBreakerManager` menambahkan deteksi HTTP 502/503/504/52x (`isUpstreamGatewayError`) serta karantina langsung (`quarantineNode`, 10 menit untuk node publik Tier-3), `nodeError`/`nodeDisconnect` meredam spam log dan menghentikan `reconnectAttempt` bila node sehat lain tersedia, serta `MusicManager._guardPoruNode` menormalkan respons HTML 502 pada `/v4/loadtracks` menjadi payload error Poru terstruktur dan mencegah crash `reconnect()` melebihi `reconnectTries`.

### Harness Remote Staging & Pembersihan Artefak Hosting

- Uji skema & transaksi remote staging (opsional, terkunci ke `pzwuextkmfqphxzckvfz` dan menolak `ceqkjzvrxyifxzgxtkig`; laporan lulus hanya dicetak setelah `DROP TABLE` serta pemeriksaan katalog `to_regclass` terverifikasi bersih di blok `finally`):
  ```bash
  STORY_REMOTE_STAGING_TEST=true node scripts/run-isolated-story-tests.js --staging-remote
  ```
- Inventarisasi aman artefak uji hosting (mencakup runner, log `story-*-result*.log`, marker `.story-*-attempt-*` termasuk `.story-gemini-attempt-*` & `story-gemini-result-*.log`, serta audit branch/hook di `loader.js`; dry-run default, tidak menghapus data/konfigurasi produksi `.env*`, `.loader_backup`, `.cache`, `backups`):
  ```bash
  node scripts/cleanup-story-hosted-artifacts.js
  # Eksekusi pembersihan setelah meninjau daftar temuan:
  node scripts/cleanup-story-hosted-artifacts.js --apply
  ```
Sebelum menjalankan bot utama dengan checkpoint: 

1. Jalankan tes `src/config/postgresTls.test.js` pada checkout uji di hosting, kemudian uji koneksi runtime ke proyek uji dengan CA resmi dan nama host yang benar. Pastikan CA salah dan nama host salah ditolak. Jangan menyalin kata sandi ke log.
2. Simpan CA yang diperoleh dari sumber resmi di hosting dan atur `DB_SSL_CA_PATH` secara eksplisit jika rantai sertifikat provider memerlukannya. Periksa konfigurasi URL tanpa mencetak isinya: hapus parameter `ssl*` dan `uselibpqcompat` karena kini ditolak, dan pastikan protokol sesuai `DB_DIALECT`. Verifikasi juga rencana rollback konfigurasi sebelum deployment.
3. Inventarisasi seluruh model, migrasi, data pemain minimum dan layanan yang dibutuhkan startup. Siapkan target uji untuk masing-masing penulisan PostgreSQL, MongoDB dan Redis, atau nonaktifkan penulis dengan cara yang telah dibuktikan aman. Jangan arahkan proses uji ke data produksi tanpa pemulihan dan backup yang tervalidasi.
4. Buktikan melalui kode dan uji bahwa deploy command ditujukan ke guild uji, bukan bulk overwrite global. Pastikan fitur cron dan aktivitas lain tidak mengirim atau mengubah data publik selama uji.
5. Baru setelah guard di atas lolos, siapkan checkout/commit khusus dengan rollback, jalankan runtime pada hosting, dan uji `/survival profile story` di server Discord uji untuk tata letak, aset, emoji, nama per guild, pilihan dan persistensi. Catat error dan bukti pada TODO, lalu pulihkan konfigurasi.

TLS yang lolos pada harness sebelumnya bukan bukti runtime aplikasi memakai pengaturan yang sama. Perubahan TLS lokal dan tes barunya belum diuji maupun di-deploy.
