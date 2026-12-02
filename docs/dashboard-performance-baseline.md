# Pengukuran awal dashboard

Pengukuran ini untuk membandingkan perubahan lokal, bukan kapasitas produksi.
Tidak ada data produksi yang digunakan.

## Telemetry SSE

Sebelumnya setiap koneksi menjalankan satu pemeriksaan database dan empat kueri
untuk snapshot awal. Pengujian terisolasi dengan 10 koneksi yang dimulai
bersamaan sekarang mencatat satu pemeriksaan dan satu set kueri bersama. Cache
snapshot maksimum 4,5 detik dan hanya ada selama setidaknya satu koneksi terbuka.
Database nyata, latensi jaringan, dan beban server belum diukur.

Pengujian lanjutan menggunakan 30 koneksi HTTP lokal dan SQLite in-memory:
semua koneksi menerima snapshot yang sesuai, dengan satu autentikasi dan satu
pengambilan hitungan profil. Ini bukan uji kapasitas produksi atau PostgreSQL.

## Bundle viewer 3D

Build Vite lokal pada 12 November 2026 menghasilkan ukuran berikut:

| Berkas                     |                      Sebelum |                      Sesudah |
| -------------------------- | ---------------------------: | ---------------------------: |
| Bundle utama hero 3D       | 2.155,89 kB (gzip 510,71 kB) |    280,29 kB (gzip 68,65 kB) |
| Modul runtime fix terpisah |        Termasuk bundle utama | 1.876,89 kB (gzip 440,16 kB) |

Data fix tetap dibutuhkan saat model dimuat. Ini memindahkan waktu pemuatan,
bukan menghilangkan seluruh unduhan ketika viewer 3D dipakai.

## Prototipe Fastify

Prototipe menggunakan `scripts/benchmark-dashboard-http.js`, endpoint health
yang sama, 500 request per varian, 10 request bersamaan, Node.js 24 dan client
serta server pada mesin yang sama. Satu run awal menghasilkan:

| Varian                               | Request/detik |     p50 |      p95 |
| ------------------------------------ | ------------: | ------: | -------: |
| Express                              |         1.128 | 7,94 ms | 15,49 ms |
| Fastify + adapter Express            |         1.296 | 7,10 ms | 12,12 ms |
| Fastify + pembungkus handler Express |         2.105 | 4,23 ms |  6,93 ms |

Run lain saat build berjalan bersamaan menghasilkan angka lebih rendah; jangan
pakai hasil ini sebagai prediksi produksi atau bukti kompatibilitas autentikasi,
Socket.IO, webhook, SSE, dan seluruh endpoint. Server Express tetap aktif sebagai
implementasi dashboard; prototipe tidak menjadi dependensi proyek.

Untuk mengulang, pasang Fastify dan adapter dalam direktori sementara tanpa
mengubah `package.json` proyek, kemudian jalankan skrip dengan
`NAURA_FASTIFY_PREFIX` menunjuk direktori tersebut. Contoh PowerShell:

```powershell
npm install --prefix "$env:TEMP\naura-fastify-prototype" --ignore-scripts --no-save --no-package-lock fastify@5.12.8 @fastify/express@4.0.9
$env:NAURA_FASTIFY_PREFIX = Join-Path $env:TEMP 'naura-fastify-prototype'
node scripts/benchmark-dashboard-http.js
```

## Docker

Konteks build mengecualikan dependensi lokal, secret, log dan database lokal;
Dockerfile membangun dashboard dan menyalin direktori runtime yang dibutuhkan.
CLI Docker tidak tersedia pada mesin pengujian, jadi image dan ukuran akhirnya
belum diverifikasi. Dependensi development belum dipangkas karena startup masih
dapat memerlukan Vite untuk membangun ulang dashboard.

## Pemeriksaan sebelum penerapan

1. Di mesin dengan Docker, jalankan `docker build -t naura-validation .` dan
   catat ukuran dengan `docker image inspect naura-validation --format '{{.Size}}'`.
2. Siapkan environment dan database **staging yang terpisah**, termasuk kredensial
   Discord dan webhook uji. Jangan memakai akun pengguna atau database produksi:
   `npm start` menjalankan migrasi serta menyalakan bot.
3. Jalankan image dengan konfigurasi staging dan port yang sesuai. Periksa log,
   halaman desktop/mobile, aset, health, login Discord, SSE dan Socket.IO.
   Periksa pula notifikasi greenhouse menggunakan penerima webhook uji.
4. Ukur waktu respons, jumlah kueri dan memori dengan beberapa koneksi; catat
   durasi, jumlah pengguna serta konfigurasi agar pengujian bisa diulang. Uji
   sebelum dan sesudah pada lingkungan sebanding.
5. Jika semua lolos, tinjau perubahan dan siapkan deployment. Simpan image serta
   konfigurasi versi sebelumnya untuk rollback; perubahan skema/data tetap harus
   dinilai terpisah karena rollback image tidak membatalkan migrasi database.

SQLite dan webhook dispatcher yang disimulasikan sudah digunakan untuk memeriksa
pagination greenhouse, isi event, deduplikasi, dan percobaan ulang saat gagal.
PostgreSQL, webhook jaringan nyata dan seluruh alur OAuth belum diuji end-to-end.
