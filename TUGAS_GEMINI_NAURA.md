# Tugas Gemini: Cerita Slice of Life dan Persiapan Pengujian Naura

Status: instruksi kerja dan serah terima, bukan bukti implementasi atau hasil tes. Pemilik meminta Gemini mengerjakan kode di `D:\Naura Hoshino V2`, kemudian Codex melakukan pengujian di hosting dan Discord. Perbarui `TODO.md` setiap kemajuan dan tulis laporan akhir dengan bukti yang dapat diperiksa. Jangan menandai pengujian Codex sebagai lulus sebelum benar-benar dijalankan.

## 1. Sumber kebenaran dan batas kerja

1. Baca `AGENTS.md`, `RULES.md`, `DESIGN.md`, bagian awal `TODO.md`, `docs/alur-naratif-naura-draft.md`, `docs/survival-slice-of-life-story.md`, `docs/survival-prolog-vn.md` dan `docs/survival-hosted-testing.md`. Periksa kode aktual karena status pada dokumen lama mungkin sudah kedaluwarsa.
2. Periksa `git status`, perubahan lokal yang ada, dan perubahan terbaru agen lain sebelum mengedit. Working tree berisi banyak pekerjaan: jangan reset, menimpa, menghapus, atau memasukkan semuanya ke commit. Jangan mengubah direktori pusat menjadi checkout lain. Susun daftar file yang disentuh dan alasan.
3. Lakukan implementasi di direktori utama tersebut. Pemilik meminta tes yang membebani laptop dijalankan di hosting. Pemeriksaan sintaks/statis ringan boleh dilakukan bila diperlukan; siapkan tes yang bermakna untuk dijalankan Codex di hosting. Jangan mengklaim tes lulus jika tidak dijalankan, gagal atau dilewati.
4. Jangan membaca/menampilkan token, password, URL webhook atau isi `.env` dalam laporan. Jangan commit rahasia. Jangan menjalankan `npm start`, migrasi, perubahan skema, deploy command, reset loader atau uji yang menulis data pada layanan produksi. Proyek Supabase `ceqkjzvrxyifxzgxtkig` adalah produksi; `pzwuextkmfqphxzckvfz` adalah proyek uji terpisah. Server Discord `1453217350257082370` adalah server uji yang diizinkan, tetapi bot utamanya tetap memiliki identitas dan command global yang nyata.
5. Pemilik pernah mengizinkan penggunaan database produksi dengan backup dan pemulihan, tetapi karena staging sudah tersedia tetap gunakan staging untuk tugas ini. Jangan menganggap maintenance menggantikan isolasi atau backup. Jangan membuat resource berbayar; pemilik menolak branch Supabase berbayar.
6. Jangan membuat atau mempublikasikan commit deployment secara otomatis. Jika checkpoint diperlukan untuk Codex menguji di hosting, siapkan daftar file/diff dan prosedur checkout yang dapat direview; pisahkan perubahan tidak terkait. Tanyakan keputusan kreatif hanya ketika benar-benar diperlukan, sambil melanjutkan bagian yang tidak bergantung padanya.

## 2. Keputusan kreatif yang sudah disetujui

- Genre murni slice of life realistis. Tidak ada sihir, makhluk supranatural, monster, ramalan, misi penyelamatan fantastis, atau teknologi mustahil. Adaptasi profesi/latar fantasi ke pekerjaan dan peristiwa yang masuk akal.
- Pemain adalah MC. Narasi memakai orang pertama (`aku`, `ku-`, `-ku`). Jangan menetapkan gender, wajah, riwayat, alasan pindah, trauma atau kepribadian pemain. Pilihan menggambarkan perkataan atau tindakan pemain, bukan memaksa emosi.
- Label dialog pemain memakai guild display name saat tersedia, dengan fallback global display name lalu username untuk DM; hindari menyimpan nama per server sebagai identitas permanen. Narasi tetap orang pertama. Gunakan ID Discord yang stabil untuk identitas dan penyimpanan.
- Sukamaju adalah awal cerita, bukan batas dunia. Perjalanan ke kota dan wilayah lain harus memiliki tujuan realistis dan dapat mengarah kembali ke desa. Pemain tidak harus memilih romansa; cerita Budi dan Siti sesuai usia.
- Nama tampilan karakter bekas Gargoyle Malakor adalah **Raden**. Karakter bekas Raden Bram bernama **Bram**; keduanya berbeda. Pertahankan kompatibilitas ID internal lama kecuali migrasi dan semua referensi telah diaudit dan rencananya diuji.
- Semua **49 NPC yang sudah ada** harus diaudit dan dimasukkan dalam rencana; **Nadia, Raka, Mira, Dimas** telah disetujui sebagai empat NPC tambahan. `docs/alur-naratif-naura-draft.md` memuat rancangan lokasi 16/8/16/7/6. Verifikasi kembali daftar dan jumlah terhadap kode, bukan hanya dokumen. Jangan menyamakan dua Siti atau membuat ID duplikat.
- Gunakan SC, PD, VB, BA sebagai empat mata uang yang ditetapkan. MP tetap poin arcade terpisah. Jangan menciptakan mata uang atau mengubah saldo secara implisit. Fungsi naratif spesifik BA dan rincian ekonomi yang belum diputuskan tetap terbuka.
- Adegan penting dan variasi dialog disusun manual atau berdasarkan kondisi; AI bukan prasyarat untuk percakapan NPC. Jika ada fitur AI opsional, jangan membuatnya memodifikasi state cerita atau mengasumsikan biaya tanpa persetujuan.

## 3. Pekerjaan wajib, secara berurutan

### A. Audit dan siapkan pengujian yang aman

1. Baca catatan `Temuan awal Codex atas laporan Gemini` di `TODO.md`. Probe hosting pada snapshot `731f723` membuktikan `MIXED_TARGET_ACCEPTED`; Gemini kemudian membuat perbaikan di `resolveEffectivePostgresTarget`, tetapi versi perbaikan **belum diverifikasi di hosting**. Snapshot parsial `2856c55b35135b94e9a69bf94950251d3b3c01e9` tersedia di branch `codex/gemini-guard-retest`; itu bukan paket runtime lengkap.
2. Review guard terhadap target yang benar-benar dipakai Sequelize: URL vs host/user diskret, beberapa alias yang bertentangan, host sintetis/spoofing, Supabase direct dan pooler, port/username, loopback opt-in, project produksi dan env default. Pastikan uji gagal-tertutup dan tidak ada akses DB sebelum validasi. Pertahankan regresi `MIXED_TARGET_ACCEPTED` agar ekspektasinya menjadi ditolak. Dokumentasikan semua keterbatasan, tanpa menganggap hasil statis setara uji koneksi.
3. Review smoke test: sukses baru setelah `DROP TABLE` dan verifikasi `to_regclass` berhasil; kegagalan cleanup harus terlihat dan menyebut nama tabel sintetis tanpa rahasia. Pastikan error awal dan error cleanup tidak tersamarkan. Jangan melemahkan guard tes PostgreSQL loopback yang sudah ada.
4. Audit TLS aplikasi: validasi sertifikat dan hostname tetap aktif, sumber CA dapat dikonfigurasi dengan aman, URL tidak mengesampingkan opsi aman dan konfigurasi lokal yang sah tetap kompatibel. Tinjau pemulihan CA pada loader dan dokumentasikan perubahan konfigurasi yang mungkin diperlukan. Uji positif dan negatif disiapkan untuk hosting, termasuk CA salah dan hostname salah. Jangan mematikan verifikasi untuk membuat tes lulus.
5. Pastikan mode uji bot utama benar-benar mengisolasi PostgreSQL, MongoDB, Redis, cron, job, webhook, dashboard dan layanan lain; command Discord hanya scope guild uji dan tidak melakukan bulk overwrite global. Audit semua jalur startup, fallback, event dan side effect, termasuk `prestart` dan migrasi. Siapkan data sintetis serta rencana rollback yang dapat dibuktikan. Jangan menganggap lima tabel staging saat ini cukup untuk semua model runtime.
6. Siapkan verifikasi model, migrasi dan privilege untuk staging, termasuk v51-v55 bila relevan, RLS dan hak backend. Migrasi produksi jangan dieksekusi. Buat rencana perubahan data yang eksplisit dan aman; pemilik mengatakan cerita lama belum dimainkan publik dan hanya ID miliknya tersimpan, tetapi itu bukan izin untuk menghapus data ekonomi atau tabel yang tidak terkait.
7. Inventarisasi skrip, marker, log dan pemicu sementara di hosting dalam dokumentasi. Cleanup hanya setelah tes selesai, hasil diverifikasi dan konsekuensi direview; jangan menghapus file sensitif, database, `.env*`, `.cache` atau backup. Jika cleanup gagal, laporkan item yang tertinggal.

### B. Susun cerita dan seluruh NPC

1. Buat inventaris terstruktur seluruh NPC dari sumber kode, peta, jadwal, dialog, hubungan dan aset. Sertakan ID saat ini, nama tampilan, lokasi utama, peran nyata, sumber kode dan status adaptasi. Buat pencocokan satu-ke-satu untuk 49 entri lama plus 4 tambahan; tandai konflik/duplikasi secara eksplisit dan pertahankan kompatibilitas referensi lama. Jangan menghapus karakter yang belum terpetakan.
2. Kembangkan story bible untuk 53 NPC: kepribadian, tujuan dan kebutuhan pribadi, latar singkat, kebiasaan bicara, batas pribadi, hubungan, rutinitas, perkenalan, perkembangan, tiga contoh dialog dan kesesuaian usia. Porsi cerita boleh berbeda; tidak semua NPC perlu menjadi tokoh utama. Tandai secara jelas hal yang masih usulan dan membutuhkan keputusan pemilik.
3. Susun peta hubungan antarkarakter dan persebaran wilayah berdasarkan keputusan pada dokumen. Hindari memusatkan semua NPC pada satu tempat atau memperkenalkan puluhan orang pada hari pertama. Tentukan kapan pemain bertemu masing-masing karakter dan setidaknya satu alasan wajar untuk datang ke tiap wilayah.
4. Kembangkan outline prolog dan enam bab yang ada pada `docs/alur-naratif-naura-draft.md`: premis, tujuan, peristiwa, pilihan, konsekuensi, alur alternatif, kaitan antarwilayah dan transisi ke bab berikut. Buat perjalanan pertama ke kota organik untuk beberapa jalur, tanpa mengunci NPC atau wilayah secara permanen. Konsekuensi harus proporsional dan tidak menghukum pemain yang jarang bermain.
5. Tulis contoh adegan VN konkret untuk setiap bab dan kartu dialog lintas NPC yang memperlihatkan perbedaan suara serta sudut pandang orang pertama. Alur keseluruhan dan karakter boleh dikembangkan sebagai rancangan; jangan memaksakan jadi kanon detail yang belum disetujui. Biarkan nama wilayah pegunungan/hutan, tujuan utama yang lebih spesifik, kegiatan bersama, romansa dewasa dan rincian penggunaan mata uang sebagai keputusan terbuka sampai pemilik menetapkannya.
6. Perbarui dokumentasi agar status jelas: mana disepakati, mana usulan, mana diterapkan, dan mana belum diuji. Jangan menyatakan semua NPC atau bab sudah dapat dimainkan hanya karena data atau outline sudah disiapkan.

### C. Implementasi prolog dan fondasi VN

1. Audit implementasi aktual: `src/survival/data/storyDrafts/prologueSliceOfLife.js`, `sliceOfLifeSession`, `storyIsolatedStore`, renderer, router/collector, `plugin/survival/subcommands/story.js` dan group command. Command yang sudah diidentifikasi adalah `/survival profile story`. Periksa apakah kode sudah terhubung sebelum membuat ulang atau menyatakan belum terhubung.
2. Implementasikan atau lengkapi prolog yang telah disetujui: kedatangan, pertemuan Naura, pilihan awal, sambutan Tirto, empat kegiatan, jurnal dan penutup; pastikan pilihan lain tersedia lagi. Pertahankan alur yang ada jika sudah benar. Bab selanjutnya dan karakter yang detailnya belum ditetapkan disiapkan sebagai struktur/data atau naskah draf, bukan dipublikasikan sebagai keputusan final.
3. Gunakan Discord Components V2 sesuai batas dan arsitektur repository: satu potongan adegan mudah dibaca; nama pembicara jelas; tombol lanjut dan pilihan ringkas; ID unik dan diverifikasi pemilik/sesi/adegan; update respons tanpa mencampur `content` atau embed; timeout memberi cara melanjutkan. Pertimbangkan mobile, akses keyboard dan fallback bila emoji/aset gagal.
4. Gunakan emoji custom yang tersedia dan sesuai konteks; jangan mengarang ID atau memaksa emoji pada semua elemen jika mengurangi keterbacaan. Audit aset `assets/Naura_Expression` dan sumber aset aktual: ekspresi Naura hanya untuk Naura, thumbnail NPC harus sesuai tokoh, latar opsional dan attachment valid. Laporkan aset atau ID yang belum tersedia untuk diverifikasi Codex di Discord Developer Portal.
5. Progres tersimpan atomik dan versioned, dapat dilanjutkan setelah restart, aman terhadap double click, retry, interaksi usang dan user lain, serta tidak mengumumkan sukses sebelum commit terkonfirmasi. Hindari hadiah ganda dan perubahan ekonomi yang belum disetujui. Kode harus siap migrasi secara aman tanpa menimpa data lain.
6. Siapkan tes bermakna untuk cabang prolog, identitas display name antar guild/DM, renderer dan payload Discord, emoji/aset, akses sesi, persistensi, kegagalan penyimpanan, retry dan resume. Pisahkan tes murni, tes database terisolasi dan tes manual Discord. Tes disiapkan untuk hosting; jangan menggantikan bukti integrasi nyata dengan mock.

### D. Evaluasi temuan lain yang terkait

1. Review temuan `HTTP 502` node musik dan mitigasi yang dilaporkan Gemini: bedakan respons upstream dari akar penyebab yang telah benar-benar dibuktikan. Siapkan tes karantina, fallback, retry dan pemulihan tanpa mengganggu playback produksi. Jangan mengklaim masalah upstream sudah hilang jika belum diuji.
2. Pastikan tidak ada perubahan yang tidak disengaja pada dashboard atau fitur ekonomi lain. Catat temuan relevan sebagai backlog dengan bukti dan prioritas, bukan memperluas scope diam-diam.

## 4. Paket serah terima untuk Codex

Berikan laporan akhir dalam `TODO.md` dan respons kepada pemilik yang memuat:

- Ringkasan perubahan aktual, file penting, daftar NPC/ID dan keputusan kreatif yang masih terbuka.
- Status tiap item: **diimplementasikan**, **dirancang**, **menunggu keputusan**, **menunggu tes**, atau **terblokir**. Jangan mencampur penyelesaian coding dengan keberhasilan pengujian.
- Diff/daftar file persis untuk checkpoint uji lengkap, asal commit, dependensi dan cara menjalankannya tanpa menarik working tree yang berisi perubahan tidak terkait. Jangan menyertakan kredensial.
- Nama proyek/target uji, guard dan langkah untuk menyiapkan tes TLS/DB, isolasi semua layanan, guild-only command dan rollback. Jika password staging dibutuhkan, minta pemilik memasukkannya langsung melalui panel saat dibutuhkan; jangan minta dikirim lewat chat.
- Perintah setiap tes, prasyarat, perubahan data yang diharapkan, cara memverifikasi cleanup, hasil pemeriksaan yang benar-benar dijalankan dan error yang belum terselesaikan. Jelaskan apakah hasil berasal dari unit, integrasi atau uji visual.
- Rencana QA Discord: `/survival profile story`, tiap cabang, penempatan elemen, gambar dan custom emoji, nama berbeda per server, tombol/timeout, persistensi, restart, error dan pemulihan. Catat bukti dan error di TODO.
- Risiko yang memblokir uji, termasuk guard staging yang belum lolos tes ulang, perubahan global Discord, otomatisasi migrasi, kompatibilitas CA, backup dan artefak hosting.

## 5. Kriteria selesai pekerjaan Gemini

- Seluruh 53 NPC terinventarisasi dan rencana lokasi, hubungan serta profil dapat diperiksa; setiap ketidakpastian disebutkan.
- Outline lintas wilayah dan adegan contoh lengkap, dengan keputusan yang belum disetujui tetap diberi label usulan.
- Prolog dan fondasi VN yang sudah disetujui siap untuk diuji, atau hambatan spesifik dijelaskan dengan bukti; tidak ada klaim fitur berfungsi tanpa verifikasi.
- Guard, isolasi, migrasi staging, rollback, unit/integrasi dan QA Discord memiliki prosedur yang konkret serta tidak menggunakan kredensial produksi untuk tes.
- `TODO.md` terkini, seluruh pekerjaan lain pengguna tetap ada, dan Codex menerima instruksi untuk menguji versi yang tepat di hosting dan Discord.
