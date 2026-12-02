# Audit Naura Hoshino V2, 25 November 2026

Audit memakai working tree lokal beserta perubahan yang sudah ada. Cakupan kerja mencakup bot Discord, dashboard Express dan Socket.IO, kode frontend, dependensi, serta jalur pembaruan hosting. APK dikeluarkan dari pengerjaan setelah konfirmasi. Codex Security menyimpan temuan awal dalam pemindaian Standard dengan pemeriksaan statis terfokus, ID `fad1ad6f-da2f-4330-bfed-332a158f9741`. Temuan Android dalam laporan tersebut mendahului perubahan cakupan.

## Keamanan dan hosting

| Prioritas | Temuan | Status |
| --- | --- | --- |
| Tinggi jika dashboard dipakai untuk login melalui HTTP publik | Express melayani HTTP. Cookie sesi ikut melalui koneksi tanpa TLS jika URL hosting yang dipakai adalah `http://IP:port`. | Terbuka dan bergantung pada hosting. Gunakan HTTPS sebelum memakai login dan panel owner dari jaringan publik. [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#transport-layer-security) |
| Sedang | Konfigurasi sebelumnya mengasumsikan satu hop proxy meskipun hosting menerima koneksi langsung. IP dan protokol tersebut dipakai untuk pembatasan laju, cookie dan pemeriksaan telemetri. | Diperbaiki di `dashboard/server.js` dan `dashboard/routes/webhooks.js`. Pengambilan IP di Activity juga mengikuti koneksi server. [Panduan Express](https://expressjs.com/en/guide/behind-proxies/) |
| Sedang | Skrip updater dapat menyimpan URL dengan kredensial di konfigurasi remote Git. Loader lama juga menerima konfigurasi URL yang sebelumnya disarankan untuk memuat token. | Repo menyimpan URL bersih dan memakai autentikasi sementara khusus proses `git fetch`. Loader lokal diperbarui dengan perilaku yang sama dan tetap mandiri untuk bootstrap. Loader dikecualikan dari Git sehingga pembaruan salinannya di hosting memerlukan langkah terpisah. [Dokumentasi konfigurasi Git](https://git-scm.com/docs/git-config) |
| Sedang | Downloader Instagram menerima sertifikat TLS yang tidak valid. | Verifikasi sertifikat diaktifkan di `src/downloader/downloaderInstagram.js`. Koneksi live ke provider belum diuji. |
| Rendah | State game tamu memakai ID dari klien tanpa pengikatan kepemilikan terpisah. Dampak yang ditemukan terbatas pada state tamu sementara. | Terbuka. Perubahan model sesi perlu menjaga kompatibilitas dengan Discord Embedded Activity. Lokasi awal di `dashboard/routes/api/activity.js`. |

Audit npm menemukan satu advisori `minimatch` moderat yang berdampak pada tiga paket dalam rantai ESLint. Audit dengan `--omit=dev` melaporkan nol advisori. Pemindai rahasia repo lulus pada audit awal. [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)

## UI dan UX

- Pemeriksaan Chrome lokal mencakup 27 halaman publik dan delapan template halaman berizin. Template berizin dimuat dari build statis loopback tanpa sesi maupun data aktif. Cakupan ini menguji layout, tanpa memvalidasi alur login dan izin pada hosting.
- Ruang Trofi, Klan, Karaoke, Lounge, Musik, Player, Ekonomi, Profil, Portofolio, Admin, dan Tickets mendapat perbaikan susunan kolom, pembungkusan kontrol, atau batas lebar. Tabel anggota klan menampung scroll horizontal di bagian tabel. Patokan terendah adalah 320 piksel CSS. [WCAG 2.2 Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) [Chrome Device Mode](https://developer.chrome.com/docs/devtools/device-mode)
- Pemeriksaan ulang menemukan Admin dan Portfolio pas pada 320, 768, dan 1440 piksel. Pada pemeriksaan akhir Tickets di 320 piksel, kartu statistik dan tombol masuk berada di dalam viewport, kolom balasan tamu disembunyikan, dan tidak ada scroll horizontal pada halaman.
- Profil dapat menjalankan skrip lagi dan membaca identitas, level, pencapaian, serta saldo dari kontrak API yang ada. Aksi Daily dan Work di profil masih merujuk endpoint yang belum terdaftar. Pemakaian item yang sebelumnya hanya menampilkan konfirmasi dihapus dari tabel profil.
- World Map mendapat elemen kanvas yang sesuai dengan skripnya. Ekonomi dan Leaderboard tetap menjalankan inisialisasi HTTP saat pustaka Socket.IO tidak termuat.

## Kualitas kode dan verifikasi

- Error parsing di skrip halaman profil, entri override ganda di `package.json`, dan dua akses environment di luar konfigurasi telah diperbaiki.
- Build Vite berhasil dalam direktori sementara. Lint, pemeriksaan inline script, pemeriksaan drift, strict locale, paritas versi, require graph, dan secret scanner dijalankan. Lint dan pemeriksaan drift yang semula gagal telah diuji ulang setelah perubahan.
- Enam belas tes terfokus untuk dashboard dan konfigurasi lulus. Dua tes regresi Git menggunakan repo dan kredensial contoh lokal untuk memeriksa bahwa remote yang disimpan bersih dan header autentikasi hanya berlaku untuk URL yang dipilih.
- `npm run qa` belum hijau. Ditemukan kegagalan pada tes kontrol musik dan tes jumlah kunci locale yang menggunakan angka tetap. Suite dihentikan setelah tes berulang kali mencoba database yang terkonfigurasi dan menemui `self-signed certificate in certificate chain`.
- Proyek visual Playwright merujuk pola nama yang tidak mencocokkan `dashboard/tests/e2e/visual.spec.js`. Dependensi runner Playwright juga belum tercantum di `package.json`. Konfigurasi server tes masih memanggil `npm run dev`, yang dapat mengaktifkan updater di lingkungan hosting. Audit visual ini memakai Vite loopback dan Chrome lokal.

Tidak ada perubahan yang diterapkan ke hosting. Uji fetch privat pada hosting dan alur dashboard dengan OAuth aktif tetap belum diverifikasi.
