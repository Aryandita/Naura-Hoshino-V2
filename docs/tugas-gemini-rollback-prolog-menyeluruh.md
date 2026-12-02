# Tugas menyeluruh Gemini: ketahanan rollback dan kesiapan pengujian prolog

Tanggal: 15 November 2026

## Tujuan dan pembagian tugas

Selesaikan implementasi dan persiapan verifikasi agar Codex dapat menguji prolog Naura dari hosting sampai Discord secara berurutan. Kerjakan langsung di direktori pengembangan `D:\Naura Hoshino V2`, pertahankan seluruh perubahan lokal yang sudah ada, dan perbarui `TODO.md` beserta dokumen handover. Instruksi ini melanjutkan `docs/tugas-gemini-staging-discord.md` dan review terbaru Codex; jangan mengulang pekerjaan yang sudah benar tanpa alasan.

Pemilik telah menetapkan Gemini mengerjakan kode dan Codex menjalankan pengujian di hosting/Discord. Jangan menjalankan suite berat di laptop, deploy/restart hosting, mengubah database atau command Discord, mengirim pesan, atau membaca/mencetak kredensial. Boleh melakukan pemeriksaan sintaks dan statis ringan. Jika tidak dapat memverifikasi suatu hal, catat sebagai belum teruji; jangan menandainya lulus berdasarkan asumsi atau hasil tes versi lain.

## Status berdasarkan bukti yang sudah ada

- Guard staging terhadap guild lain dan DM serta checksum/count snapshot v2 sudah diimplementasikan menurut review statis, tetapi belum diverifikasi Codex lewat pengujian runtime terbaru.
- Smoke Node/Sequelize ke Supabase staging `pzwuextkmfqphxzckvfz` pada snapshot parsial `4a4aeb0fd62efe6d765ec1086539e102742db58e` lulus: inisialisasi, transisi awal, penolakan pilihan basi, dan pembersihan tabel sintetis. Hasil ini tidak membuktikan semua perubahan setelah snapshot tersebut.
- Dua tes SQLite belum berjalan akibat native binding `sqlite3` tidak tersedia pada Node 24.22.2 hosting. Shim `node:sqlite` telah dibuat Gemini, tetapi belum diuji Codex di hosting dan tidak otomatis identik dengan driver native.
- Kode terbaru mengandalkan opsi eksplisit, cache deploy, dan keberadaan backup untuk mengenali rollback staging. `writeDeployCache()` dapat menelan kegagalan penulisan dan `readDeployCache()` memperlakukan cache hilang/rusak sebagai kosong. Dampak skenario gabungan kehilangan status dan backup adalah risiko dari audit statis, belum direproduksi.
- Snapshot `4a4aeb0` bukan checkpoint runtime lengkap. Pengujian visual dan interaksi Discord belum dilakukan.

## P0: siklus hidup backup dan rollback command Discord

Audit keseluruhan jalur `CommandHandler.load()` / `deploy()`, cache, backup, legacy, pemulihan, restart dan retry. Identifikasi setiap `REST GET` dan `PUT` yang dapat mengubah command global maupun guild, termasuk jalur ketika cache deploy menyatakan tidak ada perubahan. Pertahankan perilaku mode normal sepanjang aman dan buktikan dengan pengujian.

1. Sebelum staging menimpa command guild, buat dan validasi snapshot yang terikat pada identitas aplikasi dan guild, termasuk metadata writable dan lokalisasi, serta catat status staging secara persisten. Jika snapshot atau penanda wajib gagal dibuat, dibaca ulang, atau divalidasi, gagalkan sebelum PUT staging. Pastikan cache lama tidak menjadi bukti palsu setelah kegagalan penulisan.
2. Buat desain pemulihan yang menangani kegagalan proses pada setiap langkah: sebelum/sesudah backup, sebelum/sesudah PUT staging, sebelum/sesudah pencatatan status, sebelum/sesudah PUT restore, dan sebelum/sesudah pembersihan penanda. Tetapkan status yang dapat dipulihkan, bagaimana retry bekerja, dan kapan backup boleh dihapus. Jangan menghapus backup bila restore gagal atau hasilnya belum pasti.
3. Tolak PUT destruktif dan jangan melaporkan rollback berhasil ketika data yang diperlukan hilang, rusak, tidak cocok dengan aplikasi/guild, atau status tidak dapat ditentukan. Jangan menyimpulkan bahwa situasi aman hanya karena cache hilang atau corrupt. Jika seluruh penanda dan backup hilang, nyatakan bahwa keadaan historis tidak dapat dibuktikan dan dokumentasikan prosedur pemulihan aman; tidak ada penanda lokal yang dapat membuktikan keadaan setelah semua salinannya hilang.
4. Cegah pembersihan dev-guild mengirim `body: []` berdasarkan cache lama, rusak atau milik aplikasi/guild lain. Pisahkan jalur cleanup normal yang benar-benar teridentifikasi dari rollback staging. Jangan menyentuh global command selama staging. Pastikan pemulihan staging tidak terlewati hanya karena signature cache identik.
5. Tegakkan snapshot v2: versi tepat, client/guild, timestamp, count dan checksum cocok serta command valid sebelum reuse/restore. Pisahkan legacy berdasarkan format/lokasi dengan mekanisme eksplisit; jangan mengubah backup rusak menjadi array kosong atau melakukan downgrade diam-diam. Pertimbangkan penyimpanan atomik, konkurensi proses, tabrakan file dan kegagalan I/O tanpa membuat klaim lebih kuat daripada jaminannya.
6. Catat keterbatasan checksum: ia mendeteksi perubahan tak disengaja, bukan membuktikan keaslian terhadap pihak yang dapat menulis ulang file dan checksum. Jangan mencantumkan data sensitif pada log atau backup.

## P0: siapkan tes untuk Codex

Buat atau perbaiki tes bermakna dengan REST tiruan dan direktori sementara, tanpa akun nyata. Cakup jalur deploy dan restore penuh, bukan hanya helper:

- GET gagal, respons GET invalid, penulisan/rename/baca ulang backup atau penanda gagal, cache tulis gagal, corrupt atau hilang, dan cache lama yang menunjukkan dev-guild.
- Backup hilang, corrupt, count/checksum hilang atau berubah, versi diubah/dihilangkan, metadata dimutasi, snapshot salah aplikasi/guild, dua aplikasi pada guild yang sama, serta status dan backup sama-sama hilang.
- Gangguan sebelum/sesudah PUT staging dan PUT restore, hasil jaringan yang tidak pasti, restart, dan retry. Periksa urutan GET/PUT, tidak ada PUT berbahaya pada jalur yang tidak pasti, snapshot tetap ada saat gagal, dan state akhir benar saat berhasil.
- Guard slash, autocomplete, komponen dan collector untuk guild uji, guild lain, DM, ID palsu dan mode normal; sertakan isolasi penulis startup yang relevan.
- Uji round-trip metadata/lokalisasi yang memang didukung API Discord, serta kompatibilitas legacy secara eksplisit. Tandai area yang memerlukan uji Discord nyata.

Jangan menghapus tes, memodifikasi assertion sekadar agar lolos, atau menggunakan mock sebagai bukti keberhasilan Discord atau PostgreSQL nyata. Nyatakan dengan tepat tes yang disiapkan versus yang benar-benar dijalankan.

## P1: siapkan checkout dan runner hosting yang reproducible

- Audit closure dependency runtime staging, termasuk entrypoint, environment, event/command loading, store, renderer, aset, locale, `package.json` dan lockfile. Bedakan berkas yang sama dengan commit dasar, berkas lokal berubah, serta aset yang harus tersedia. Jangan membuat commit/deploy yang mencampur pekerjaan lain atau file `.env*`, `.cache`, kredensial, backup dan data.
- Koreksi semua instruksi runner: `node scripts/run-isolated-story-tests.js <SHA-40-karakter>` memerlukan checkout terisolasi dengan HEAD sesuai SHA, marker `.naura-story-test-checkout.json` dan tanpa file konfigurasi rahasia. Cantumkan proses aman pembuatan marker sesuai validasi kode. Jangan menuliskan contoh tanpa argumen seolah valid.
- Audit shim `scripts/sqlite3-node-builtin-shim.js` sebagai adapter **khusus tes**: cakupan API, semantik transaksi/error/konkurensi dan perbedaan dengan `sqlite3` native. Sediakan uji yang relevan dan langkah menjalankan tes di hosting terisolasi. Jangan menganggap lolos shim sebagai bukti bahwa native binding telah diperbaiki atau seluruh perilakunya setara.
- Siapkan urutan tes hosting: validasi snapshot dan dependency, unit guard/rollback menggunakan REST tiruan, store SQLite beserta shim, lalu smoke PostgreSQL staging hanya jika relevan dengan perubahan terbaru. Catat log dan prosedur pembersihan, termasuk bila tes gagal.

## P1: kesiapan Discord dan rollback operasional

Dokumentasikan prosedur yang akan dilaksanakan Codex, tanpa menjalankannya sekarang:

- Pastikan satu proses bot aktif dan arah database staging `pzwuextkmfqphxzckvfz`, guild uji `1453217350257082370`, TLS tervalidasi, serta penonaktifan MongoDB produksi, Redis eksternal, cron, dashboard, webhook, musik dan layanan lain yang tidak diperlukan. Buktikan dengan titik kode dan tes yang disiapkan, bukan hanya daftar flag.
- Catat bagaimana command guild sebelum uji dicadangkan, divalidasi, diverifikasi setelah deploy dan dipulihkan, termasuk prosedur jika status/snapshot hilang atau hasil PUT tidak pasti. Jelaskan batas perubahan pada bot utama saat maintenance.
- Sediakan matriks untuk prolog dan Components V2: alur 23 adegan dan cabang yang dapat dicapai, posisi elemen, potret/latar, custom emoji, attachment berganti/hilang, tombol ganda/basi, penolakan pengguna lain, timeout, resume setelah restart, dan display name di guild berbeda. Hindari klaim validasi visual sebelum benar-benar diuji di Discord.
- Inventarisasi artefak tes, marker dan log; berikan dry-run yang aman serta rencana pembersihan yang mempertahankan `.env*`, backup dan log bukti. Jangan melakukan cleanup aktual.

## Hasil serah terima

Perbarui `TODO.md` dengan status implementasi dan verifikasi secara terpisah. Berikan Codex: daftar file dan ringkasan perubahan; model state/diagram singkat dan kebijakan setiap kegagalan; daftar tes beserta perintah lengkap dan prasyarat; hasil pemeriksaan yang benar-benar dijalankan; dependency dan aset yang diperlukan checkpoint; risiko dan hal yang masih harus diuji di hosting/Discord. Jangan menandai pekerjaan selesai bila terdapat kasus tak tertangani, dan jangan mengirim kata sandi, token, URL koneksi lengkap, atau webhook dalam laporan.
