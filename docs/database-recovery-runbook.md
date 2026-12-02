# Panduan Pemulihan Bencana & Audit Keamanan Database (Database Disaster Recovery Runbook)

Dokumen ini merupakan panduan operasional standar (SOP) untuk pencadangan biner, pemulihan bencana terisolasi, pemulihan kunci non-DPAPI, dan audit keamanan skema database Naura Hoshino V2.

---

## 1. Prinsip Operasional & Batas Keamanan Terisolasi

Setiap pengujian pemulihan database wajib mematuhi tiga pilar keselamatan data:

1. **Strict Isolation Guard (Proteksi Isolasi Mutlak):**
   - Skrip pemulihan (`scripts/restore-db-isolated.js`) menolak secara mutlak target host yang mengarah ke luar mesin lokal.
   - Hanya alamat loopback yang diizinkan: `localhost`, `127.0.0.1`, dan `::1`.
   - Menghubungkan skrip pemulihan ke hostname cloud/produksi (seperti endpoint Supabase atau MongoDB Atlas) akan langsung menghentikan proses dengan kode error `REMOTE_TARGET_FORBIDDEN`.

2. **Read-Only Backup Guard (Proteksi Cadangan Tanpa Mutasi):**
   - Skrip pencadangan (`scripts/backup-db.js`) secara ketat menolak flag mutasi atau destruktif (seperti `--drop`, `--clean`, `--create-slot`, `--drop-slot`, `--if-exists`, `--delete`, `--eval`).
   - Operasi pencadangan terhadap database produksi murni bersifat read-only.

3. **Port Standar Lingkungan Uji Terisolasi:**
   - **PostgreSQL 17 Lokal:** `localhost:5433` (membedakan dari port default 5432 untuk mencegah benturan kluster).
   - **MongoDB 8 Lokal:** `localhost:27018` (membedakan dari port default 27017).

---

## 2. Arsitektur Kunci & Pemulihan Non-DPAPI Lintas Platform

### 2.1 Evaluasi Keterbatasan Windows DPAPI

Pada implementasi terdahulu, kunci enkripsi backup dilindungi oleh Windows Data Protection API (DPAPI). Meskipun aman di dalam satu mesin Windows yang sama, pendekatan ini memiliki kelemahan kritis:

- Kunci terikat langsung pada Windows Security Identifier (SID) dan kredensial login akun Windows pengguna.
- Jika terjadi kerusakan sistem operasi (OS crash), migrasi perangkat keras, atau pemulihan darurat pada server Linux (misalnya server bot Tinnzstore berbasis Ubuntu/Docker), arsip terenkripsi DPAPI tidak dapat didekripsi sama sekali.

### 2.2 Format Standar Enkripsi Portabel NHBKP1

Seluruh artefak pencadangan database Naura Hoshino V2 kini distandarisasi menggunakan format biner portabel `NHBKP1` yang dikelola oleh `src/managers/backupManager.js`. Format ini sepenuhnya independen dari sistem operasi:

```text
+-----------------------------------------------------------------------------------+
| Magic Header |   Salt    |    IV     | Auth Tag  |              Ciphertext            |
|   (6 Byte)   | (16 Byte) | (12 Byte) | (16 Byte) |               (N Byte)             |
|   "NHBKP1"   |  Random   |  Random   |  AES-GCM  |        AES-256-GCM Payload         |
+-----------------------------------------------------------------------------------+
```

- **Derivasi Kunci:** PBKDF2-HMAC-SHA256 dengan 210.000 iterasi dan salt acak 16 byte.
- **Cipher:** AES-256-GCM dengan Initialization Vector (IV) acak 12 byte dan Authentication Tag 16 byte.
- **Integritas:** Perubahan 1 bit saja pada ciphertext akan langsung ditolak oleh autentikasi AES-GCM (anti-tamper).
- **Persyaratan Passphrase:** Variabel lingkungan `BACKUP_PASSPHRASE` wajib memiliki panjang minimal 12 karakter.

### 2.3 Prosedur Manajemen Kunci Bencana

1. Simpan nilai `BACKUP_PASSPHRASE` di dalam brankas kata sandi terenkripsi (seperti Bitwarden, KeePassXC, atau AWS Secrets Manager / Vault) yang dapat diakses oleh minimal dua pengelola resmi repositori (dual-custody access).
2. Jangan pernah menyimpan passphrase dalam repositori git atau berkas tanpa enkripsi.

### 2.4 Perintah Satu Baris Dekripsi Lintas Platform (Offline Decrypt One-Liner)

Arsip biner terenkripsi (`*.dump.enc` atau `*.archive.gz.enc`) dapat didekripsi pada sistem operasi apa pun (Linux, macOS, Windows) yang memiliki Node.js (>= 18) tanpa perlu menginstal dependensi npm tambahan:

#### Opsi A: Menggunakan Node.js Mandiri (Tanpa Repositori)

Jalankan perintah satu baris berikut di terminal:

```bash
node -e "const crypto=require('crypto'),fs=require('fs');const b=fs.readFileSync(process.argv[1]),p=process.argv[2],o=process.argv[3];if(b.subarray(0,6).toString('utf8')!=='NHBKP1')throw new Error('Magic header NHBKP1 tidak valid');const salt=b.subarray(6,22),iv=b.subarray(22,34),tag=b.subarray(34,50),enc=b.subarray(50);const k=crypto.pbkdf2Sync(p,salt,210000,32,'sha256');const d=crypto.createDecipheriv('aes-256-gcm',k,iv);d.setAuthTag(tag);const r=Buffer.concat([d.update(enc),d.final()]);fs.writeFileSync(o,r);console.log('Dekripsi sukses: '+o+' ('+r.length+' bytes)');" <berkas_input.enc> <passphrase> <berkas_output_hasil>
```

#### Opsi B: Menggunakan Modul Repositori Naura Hoshino V2

Jika berada di direktori repositori:

```bash
node -e "const bm=require('./src/managers/backupManager');const fs=require('fs');const dec=bm.decryptBackupBuffer(fs.readFileSync(process.argv[1]),process.argv[2]);fs.writeFileSync(process.argv[3],dec);console.log('Dekripsi selesai: '+process.argv[3]);" <berkas_input.enc> <passphrase> <berkas_output_hasil>
```

---

## 3. Audit Skema Database PostgreSQL & Analisis Paparan PostgREST

### 3.1 Inventarisasi 54 Tabel Aplikasi di Skema Public

Berdasarkan pemeriksaan metadata live dan migrasi v1 hingga v54 pada `src/managers/dbMigrator.js`, seluruh 54 tabel aplikasi Naura Hoshino V2 berada di skema `public`:

1. `UserProfiles` (Profil ekonomi, saldo wallet/bank, metadata)
2. `UserSurvivals` (Status vitalitas, stats RPG, fragment)
3. `GuildSettings` (Konfigurasi guild, prefix, modul aktif)
4. `role_leases` (Sistem sewa peran berbatas waktu)
5. `duel_records` (Riwayat duel pemain)
6. `world_bosses` (State raid boss dunia)
7. `clan_territories` (Klaim teritori klan)
8. `user_cards` (Koleksi kartu pemain)
9. `user_card_decks` (Deck kombinasi kartu)
10. `minecraft_links` (Integrasi akun Minecraft)
11. `prediction_markets` (Pasar taruhan prediksi)
12. `prediction_bets` (Detail tiket taruhan)
13. `user_cafes` (Simulasi manajemen kafe)
14. `coliseum_teams` (Tim koloseum pertempuran)
15. `guild_personas` (Persona AI per server)
16. `server_stocks` (Katalog pasar saham)
17. `user_stock_holdings` (Portofolio kepemilikan saham)
18. `user_npcs` (Daftar NPC interaktif pengguna)
19. `story_progress` (Progres cerita visual novel)
20. `cache_write_journal` (Jurnal penulisan cache tahan crash)
21. `business_operations` (Operasional bisnis pemain)
22. `economy_transfer_taxes` (Pencatatan pajak transfer ekonomi)
23. `economy_event_outbox` (Outbox event ekonomi lintas shard)
24. Dan 31 tabel relasional/gameplay pendukung lainnya (total 54 tabel publik dan 105 indeks).

### 3.2 Analisis Skema Non-Public

Pemeriksaan katalog PostgreSQL membuktikan:

- Tidak ada skema kustom aplikasi selain `public` (tidak ada skema seperti `app`, `bot`, atau `naura_core`).
- Skema lain di Supabase merupakan skema internal platform: `auth`, `storage`, `realtime`, `extensions`, `graphql`, `vault`.
- Seluruh tabel bot yang perlu dicadangkan dan dipulihkan berada di dalam skema `public`.

### 3.3 Analisis Paparan PostgREST & Status Row Level Security (RLS)

1. **Mekanisme PostgREST:**
   - Secara bawaan, engine PostgREST di Supabase memaparkan seluruh tabel dalam skema `public` sebagai endpoint REST HTTP (`/rest/v1/*`).
   - Kunci API `anon` dan token JWT `authenticated` beroperasi menggunakan role database `anon` dan `authenticated`.

2. **Status RLS 50 Tabel Aplikasi Terdahulu (Default Deny):**
   - 50 tabel aplikasi mengaktifkan `ROW LEVEL SECURITY` tanpa adanya kebijakan (policy) permisif.
   - Di PostgreSQL, tabel yang mengaktifkan RLS tanpa policy berstatus **DEFAULT DENY**: semua operasi `SELECT`, `INSERT`, `UPDATE`, dan `DELETE` langsung ditolak untuk pengguna non-superuser/non-bypass.
   - Dengan demikian, meskipun diekspos oleh PostgREST, permintaan anonim tidak dapat membaca atau menulis data.

3. **Status RLS 4 Tabel Baru (v51 - v54):**
   - Tabel `cache_write_journal`, `business_operations`, `economy_transfer_taxes`, dan `economy_event_outbox` secara eksplisit menjalankan:
     ```sql
     ALTER TABLE "<table>" ENABLE ROW LEVEL SECURITY;
     REVOKE ALL ON TABLE "<table>" FROM PUBLIC;
     ```
   - Ini memberikan perlindungan lapis ganda: pencabutan hak akses di level tabel (DCL) dan penolakan baris di level RLS.

4. **Koneksi Bot Naura Hoshino V2:**
   - Bot terhubung langsung via TCP Connection Pool (Sequelize) menggunakan role `postgres`.
   - Role `postgres` di Supabase memiliki atribut `BYPASSRLS`, sehingga bot bebas dari hambatan RLS dan dapat membaca serta menulis data transaksional dengan performa penuh.

### 3.4 Remediasi Peringatan Supabase public.rls_auto_enable()

1. **Akar Masalah:**
   - Supabase menyediakan event trigger DDL `public.rls_auto_enable()` untuk otomatis menyalakan RLS pada tabel baru.
   - Karena dibuat di skema `public`, PostgreSQL memberikan izin default `GRANT EXECUTE ... TO PUBLIC`.
   - PostgREST mengekspos fungsi ini sebagai RPC endpoint `POST /rest/v1/rpc/rls_auto_enable`.
   - Supabase Advisor memunculkan dua peringatan:
     - `public_executable_function`: Fungsi skema public dapat dieksekusi oleh `anon` dan `authenticated`.
     - `function_search_path_mutable`: Fungsi trigger tidak mengunci `search_path`.

2. **Dampak Operasional:**
   - Bot Naura Hoshino V2 tidak pernah menggunakan PostgREST RPC untuk fungsi ini.
   - Mencabut izin dari `PUBLIC`, `anon`, dan `authenticated` 100% aman dan tidak memengaruhi kinerja bot.

3. **Langkah Eksekusi Remediasi:**
   - Buka SQL Editor di Dashboard Supabase.
   - Jalankan seluruh isi berkas `docs/supabase-rls-remediation.sql`.

---

## 4. Pencadangan Role Global & ACL (pg_dumpall --globals-only)

### 4.1 Mengapa pg_dump Saja Tidak Cukup?

Perintah `pg_dump` hanya mencadangkan satu basis data tertentu. Objek tingkat kluster tidak ikut tercadangkan, meliputi:

- Definisi pengguna/role (`anon`, `authenticated`, `service_role`, `authenticator`, `postgres`).
- Hash kata sandi pengguna.
- Hak akses global tabel dan skema.

Bila terjadi pemulihan dari nol (bare-metal disaster recovery), pemulihan biner `pg_dump` dapat gagal saat menetapkan izin atau mereferensikan role yang belum terdaftar di kluster baru.

### 4.2 Prosedur Ekspor Role Global

Jalankan perintah berikut menggunakan koneksi superuser:

```bash
pg_dumpall --globals-only --file=backups/postgres_globals_roles.sql "postgres://postgres:[PASSWORD]@[HOST]:[PORT]/postgres"
```

### 4.3 Rekonstruksi Role pada Lingkungan Terisolasi

Sebelum memulihkan skema publik ke instance PostgreSQL lokal terisolasi, buat role standar Supabase berikut:

```sql
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN
        CREATE ROLE service_role NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticator') THEN
        CREATE ROLE authenticator NOINHERIT LOGIN PASSWORD 'isolated_local_password';
        GRANT anon TO authenticator;
        GRANT authenticated TO authenticator;
        GRANT service_role TO authenticator;
    END IF;
END
$$;
```

---

## 5. Prosedur Operasional Pencadangan Biner Otomatis

Pencadangan database dilakukan menggunakan skrip `scripts/backup-db.js`.

### 5.1 Opsi Argumen CLI

- `--all`: Menjalankan pencadangan biner penuh PostgreSQL dan MongoDB sekaligus.
- `--pg`: Hanya menjalankan pencadangan biner PostgreSQL (`pg_dump -Fc`).
- `--mongo`: Hanya menjalankan pencadangan biner MongoDB (`mongodump --gzip --archive`).
- `--output-dir <path>`: Direktori penyimpanan arsip terenkripsi (default: `./backups`).
- `--passphrase <secret>`: Kunci enkripsi AES-256-GCM (default mengambil dari `env.BACKUP_PASSPHRASE`).
- `--dry-run`: Mode simulasi untuk pengujian pipeline tanpa memanggil binary database nyata.

### 5.2 Contoh Perintah Eksekusi

1. **Pencadangan Penuh Produksi (Terenkripsi):**

   ```bash
   node scripts/backup-db.js --all --output-dir ./backups --passphrase "SuperSecretPassphrase2026!"
   ```

2. **Pencadangan PostgreSQL Saja:**

   ```bash
   node scripts/backup-db.js --pg --output-dir ./backups
   ```

3. **Uji Coba Kesiapan (Dry-Run):**
   ```bash
   node scripts/backup-db.js --all --dry-run
   ```

---

## 6. Panduan Langkah demi Langkah Pemulihan Terisolasi

Pemulihan dan verifikasi integritas dilakukan menggunakan skrip `scripts/restore-db-isolated.js`.

### 6.1 Persiapan Layanan Terisolasi Lokal

Pastikan container atau service lokal berjalan pada port uji:

- **PostgreSQL 17 Lokal:** Berjalan pada port `5433` dengan database `naura_isolated_test`.
- **MongoDB 8 Lokal:** Berjalan pada port `27018` dengan database `naura_isolated_test`.

Contoh menjalankan instance terisolasi menggunakan Docker (jika tersedia):

```bash
# PostgreSQL terisolasi
docker run -d --name naura-pg-isolated -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=naura_isolated_test -p 5433:5432 postgres:17-alpine

# MongoDB terisolasi
docker run -d --name naura-mongo-isolated -p 27018:27017 mongo:8
```

### 6.2 Eksekusi Pemulihan Biner Terisolasi

1. **Pemulihan PostgreSQL Terisolasi:**

   ```bash
   node scripts/restore-db-isolated.js \
     --pg-file ./backups/postgres_backup_2026-11-13_065134Z.dump.enc \
     --pg-target-url postgres://postgres:postgres@localhost:5433/naura_isolated_test \
     --passphrase "SuperSecretPassphrase2026!" \
     --clean
   ```

2. **Pemulihan MongoDB Terisolasi:**

   ```bash
   node scripts/restore-db-isolated.js \
     --mongo-file ./backups/mongo_backup_2026-11-13_065135Z.archive.gz.enc \
     --mongo-target-uri mongodb://localhost:27018/naura_isolated_test \
     --passphrase "SuperSecretPassphrase2026!" \
     --drop
   ```

3. **Mode Simulasi Pemulihan (Dry-Run):**
   ```bash
   node scripts/restore-db-isolated.js --dry-run \
     --pg-file ./backups/postgres_backup_simulated.dump.enc \
     --pg-target-url postgres://postgres:postgres@localhost:5433/naura_isolated_test \
     --passphrase "SuperSecretPassphrase2026!"
   ```

### 6.3 Verifikasi Paritas Data Pasca Pemulihan

Skrip menyediakan helper otomatis `verifyPostgresParity` dan `verifyMongoParity` yang memeriksa:

- **PostgreSQL:**
  - Jumlah tabel pada skema `public` wajib tepat **54 tabel**.
  - Jumlah indeks terdaftar pada skema `public` wajib tepat **105 indeks**.
  - Tidak ada tabel yang tertinggal atau skema yang rusak.
- **MongoDB:**
  - Seluruh 17 koleksi aplikasi terdaftar lengkap.
  - Jumlah dokumen yang dipulihkan cocok dengan catatan backup (~67.661 dokumen pada pengujian dasar).
  - 0 kegagalan pembacaan BSON.

---

## 7. Matriks Troubleshooting & Penanganan Masalah

| Gejala / Error                                                        | Kemungkinan Penyebab                                       | Tindakan Solusi                                                                                                  |
| --------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `FATAL SECURITY GUARD: Target '...' BUKAN instance lokal terisolasi!` | Target URL mengarah ke hostname jarak jauh/produksi.       | Ubah host target menjadi `localhost`, `127.0.0.1`, atau `::1`. Pemulihan ke remote host dilarang keras.          |
| `FATAL SECURITY GUARD: Flag destruktif/mutasi '...' ditolak`          | Argumen backup mengandung flag `--drop` atau `--clean`.    | Hapus flag mutasi dari perintah backup. Backup wajib read-only.                                                  |
| `Unsupported state or unable to authenticate data`                    | Passphrase salah atau berkas `.enc` rusak/terpotong.       | Periksa kembali `BACKUP_PASSPHRASE`. Pastikan berkas arsip terunduh lengkap dan tidak termanipulasi.             |
| `Header NHBKP1 tidak valid`                                           | Berkas bukan merupakan arsip terenkripsi standar Naura V2. | Pastikan berkas dihasilkan oleh `scripts/backup-db.js` atau `src/managers/backupManager.js`.                     |
| `Perkakas 'pg_dump' tidak ditemukan dalam PATH`                       | Binary PostgreSQL belum ditambahkan ke PATH lokal.         | Tambahkan folder `bin` PostgreSQL ke PATH lingkungan, atau gunakan flag `--dry-run` untuk pengujian alur logika. |
| `tableCount mismatch: diharapkan 54`                                  | Pemulihan skema PostgreSQL tidak lengkap.                  | Periksa log `pg_restore` apakah terdapat error ketergantungan tipe data atau ekstensi.                           |
