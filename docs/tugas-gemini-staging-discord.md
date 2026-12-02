# Tugas Gemini: kesiapan runtime prolog untuk uji Discord

Tanggal: 15 November 2026

Pemilik meminta Gemini mengerjakan kode, sedangkan Codex menguji di hosting dan Discord. Jangan menjalankan suite berat di laptop, jangan deploy bot, jangan membaca atau mencetak kredensial, dan jangan mengubah data produksi. Pertahankan seluruh perubahan lokal lain yang belum di-commit. Perbarui TODO.md dengan bukti dan batas status; jangan menandai uji hosting atau Discord selesai tanpa hasil Codex.

## P0: batasi interaksi staging ke guild uji

Temuan statis Codex: `isAllowedPrologueStagingInteraction` di `src/config/prologueStagingIsolation.js` memeriksa nama command, subcommand, dan prefix komponen, tetapi tidak memeriksa `interaction.guildId`. Filter ini dipakai oleh `src/events/interactionCreate.js` dan `plugin/survival/survival.js`. Pembatasan deploy guild di `src/managers/CommandHandler.js` sendiri tidak membatasi interaksi dengan command global yang sudah ada. Dengan bot utama dalam staging, interaksi cerita dari server lain atau DM berpotensi masuk ke alur staging. Ini bukti berdasarkan pembacaan kode, belum diuji end-to-end.

- Terapkan validasi fail-closed terhadap guild staging yang sudah dikonfigurasi, sebelum routing slash, autocomplete, komponen, dan jalur collector yang relevan. Gunakan konfigurasi yang sudah ada; jangan hardcode token, jangan mengandalkan custom ID sebagai bukti asal server.
- Izinkan hanya guild uji yang dikonfigurasi. Tolak guild lain, DM, dan ID kosong/tidak valid dengan respons defensif sesuai jenis interaksi. Pertahankan filter `/survival profile story` dan pemeriksaan kepemilikan sesi.
- Pastikan pengujian staging tidak melakukan bulk overwrite global. Audit juga apakah guild command saat ini ditimpa dan dokumentasikan cara memulihkannya tanpa menghapus command yang sebelumnya ada secara membabi buta.
- Tambahkan tes terfokus untuk slash, autocomplete, komponen, dan collector: guild uji, guild lain, DM, custom ID palsu, dan konfigurasi guild tidak valid. Pastikan mode normal tidak berubah. Jelaskan bukti setiap jalur yang terproteksi.

## P1: checkpoint runtime lengkap untuk uji hosting

Commit `4a4aeb0fd62efe6d765ec1086539e102742db58e` merupakan snapshot tes parsial, bukan runtime yang siap deploy. Tinjau seluruh perubahan yang diperlukan untuk menjalankan prolog: entrypoint, guard staging, deployment command, event loader, model dan migrasi, store, renderer, sesi, command survival, locale, utilitas, dependensi, dan aset. Telusuri efek samping saat import dan startup, termasuk MongoDB, Redis, cron, dashboard, webhook, musik, dan fitur lain. Jangan menyatakan terisolasi hanya berdasarkan flag; tunjukkan jalur kode dan tes/mock yang membuktikan layanan tersebut tidak diaktifkan atau menulis selama mode uji.

- Buat daftar eksplisit berkas dan dependency closure untuk snapshot uji, termasuk aset yang dibutuhkan serta kecocokan package-lock dan Node hosting. Hindari memasukkan perubahan tidak terkait atau file `.env*`.
- Susun rencana boot, validasi target dan TLS, pembatasan command, uji Discord, dan rollback. Jangan menjalankan deploy; Codex akan menyiapkan snapshot dan mengetes di hosting setelah review.
- Pastikan hak RLS/grant staging tetap sesuai. Catatan: staging telah diremediasi Codex dan remote PostgreSQL smoke telah lulus pada 4a4aeb0. Jangan mengubah produksi.

## P1: masalah pengujian SQLite di hosting

`storyIsolatedStore.test.js` gagal sebelum logika aplikasi: awalnya `Please install sqlite3 package manually`; setelah instalasi terisolasi `sqlite3@6.0.1` termasuk `--ignore-scripts=false --foreground-scripts`, `Could not locate the bindings file` pada Node 24.22.2. Penyebab pasti belum diketahui. Log hosting: `story-vn-result-4a4aeb0.log`, `story-vn-sqlite-result-4a4aeb0.log`, `story-vn-sqlite2-result-4a4aeb0.log`.

- Investigasi kebijakan npm, paket, platform dan native binding tanpa mengubah `node_modules` produksi; usulkan solusi reproducible dengan dependensi terkunci di checkout sementara.
- Jangan menghapus atau melemahkan tes. Pisahkan kegagalan lingkungan dari bug implementasi. Codex akan menjalankan uji ulang di hosting.

## P2: skenario regresi VN dan operasional

- Siapkan skenario yang dapat diuji Codex: 23 adegan dan cabang; serialisasi Components V2; batas dan keunikan custom ID; attachment yang diganti atau dihapus; timeout dan tombol nonaktif; klik lama/ganda; penyimpanan dan pemulihan setelah restart; display name guild/DM; serta emoji dan aset yang hilang dengan fallback aman.
- Tinjau apakah runner, marker, dan log hasil uji terbaru termasuk dalam inventaris cleanup. Dry-run harus melindungi `.env*`, backup, data dan kode; jangan mengeksekusi penghapusan saat implementasi. Pisahkan log bukti yang perlu disimpan dari artefak yang layak dibersihkan.
- Inventarisasi NPC yang tidak memiliki potret tanpa mengarang aset. Jangan ubah keputusan cerita atau mata uang yang sudah disepakati tanpa persetujuan pemilik.

## Hasil yang diminta kepada Codex

Berikan daftar file dan perubahan, temuan yang sudah diperbaiki atau masih terbuka, hasil pemeriksaan statis yang benar-benar dijalankan, daftar tes yang harus dijalankan Codex di hosting, prasyarat, serta batas snapshot/deployment. Tandai dengan jelas hal yang masih menunggu pengujian nyata. Jangan mengirim token, password, URL database lengkap, atau webhook di laporan.
