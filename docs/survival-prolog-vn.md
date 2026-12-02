# Prolog VN: Hari Pertama di Sukamaju

Status: naskah dan spesifikasi Components V2 untuk ditinjau. Belum terhubung ke runtime, belum menyimpan progres, dan belum diuji dalam Discord. Tidak mengganti chapter lama atau mengubah progres pemain.

## Sudut pandang dan nada

Pemain adalah tokoh utama. Narasi menggunakan orang pertama: "aku", "ku-" dan "-ku". Teks narasi menggambarkan apa yang bisa dilihat atau didengar pemain, tanpa menetapkan nama, gender, alasan pindah, riwayat pribadi, atau perasaan yang seharusnya dipilih pemain. Dialog NPC ditampilkan dengan nama pembicara; narasi tetap memakai kata "aku", sementara label pembicara pemain memakai nama tampilan di server; di DM gunakan nama global lalu username. Pilihan adalah ucapan atau tindakan pemain, bukan respons orang lain. Nada sehari-hari, realistis, hangat dan tidak berlebihan.

## Anatomi satu layar Discord Components V2

1. Header ringkas: `Prolog · Hari Pertama` dan label lokasi, misalnya `Pemberhentian Sukamaju`.
2. Gambar latar lokasi opsional sebagai media gallery. Gunakan hanya aset yang sesuai adegan dan tersedia, dengan attachment yang benar; jangan tampilkan gambar stok yang tidak sesuai hanya untuk mengisi ruang.
3. Area dialog: nama pembicara **Naura**, **Pak Tirto**, atau nama tampilan pemain; di bawahnya satu potongan dialog/narasi, maksimal sekitar 1-3 kalimat pendek. Gunakan pemisah dan jarak seperlunya. Isi tetap lengkap jika tidak ada gambar.
4. Potret NPC opsional sebagai thumbnail kecil di kanan atas; gunakan ekspresi sesuai adegan, fallback ke potret netral atau tanpa gambar. Narasi `Aku` tidak mengasumsikan wajah atau penampilan pemain. Asset NPC bukan ekspresi Naura secara otomatis.
5. Baris tombol: `Lanjut` untuk alur linear; pada pilihan, maksimal empat pilihan singkat dan deskriptif. Tombol tidak menggabungkan pilihan dengan tombol lanjut. Custom ID unik per sesi/adegan, dibatasi oleh Discord, diverifikasi terhadap pemilik interaksi dan adegan aktif; cegah double click dan collector lama. Emoji custom hanya bila tersedia dan valid; teks tombol tetap mudah dipahami.
6. Informasi ringkas seperti `Prolog` atau `Pilihan tersimpan` hanya bila benar. Jangan menampilkan indikator penyimpanan berhasil sebelum hasil penyimpanan terkonfirmasi.

Warna ambil token proyek. Komponen tidak mencampur content/embed dengan pesan Components V2. Periksa serialization, limits, attachment, timeout, edit interaction, akses keyboard, layar mobile dan fallback gambar di Discord Alpha. Setelah timeout tampilkan cara melanjutkan. Tidak menjanjikan ukuran piksel, posisi pasti, autoplay atau animasi yang tidak didukung klien Discord.

## Diagram alur

```text
01 Kedatangan → 02 Naura → 03 Pilihan awal
   ├─ 04a Lihat rumah ─┐
   └─ 04b Istirahat ───┴→ 05 Balai desa → 06 Papan kegiatan
      ├─ 07a Kebun Ningsih ─┐
      ├─ 07b Bengkel Bagas ─┤
      ├─ 07c Lapak Luna ────┤→ 08 Pulang → 09 Catatan → 10 Esok hari
      └─ 07d Pesisir Tari ──┘
```

Cabang adalah perbedaan dialog dan pengenalan, bukan hadiah berbeda atau kunci permanen. Pilihan lain dapat dicoba nanti. Detail durasi, inventaris, kegiatan dan biaya masih perlu implementasi yang aman.

## Naskah per layar

### 01 · Pemberhentian

- Pembicara: Aku. Latar: pemberhentian desa, hanya jika aset cocok tersedia. Potret: tidak ada.
- Teks: "Kendaraan yang kutumpangi berhenti di tepi jalan. Aku turun sambil membawa barang-barangku dan melihat papan bertuliskan Sukamaju."
- Tombol: `Lanjut` → 02.

### 02 · Pertemuan

- Pembicara: Naura. Latar: sama. Potret: Naura, ekspresi ramah bila tersedia.
- Teks: "Halo, kamu yang baru tiba, ya? Aku Naura. Perjalanannya bagaimana?"
- Tombol: `Lanjut` → 03.

### 03 · Setelah perjalanan

- Pembicara: Aku. Potret: tidak ada.
- Narasi: "Aku menyesuaikan letak tasku dan melihat ke arah jalan desa."
- Pilihan `Aku ingin melihat tempat tinggal` → 04a.
- Pilihan `Aku ingin duduk sebentar` → 04b.

### 04a · Menuju tempat tinggal

- Pembicara: Naura. Potret: Naura.
- Teks: "Boleh. Tempatnya tidak jauh dari sini. Aku antar, ya."
- Tombol: `Lanjut` → 05.

### 04b · Istirahat sebentar

- Pembicara: Naura. Potret: Naura.
- Teks: "Tentu. Ada bangku di dekat warung. Kita bisa berangkat setelah kamu siap."
- Tombol: `Lanjut` → 05.

### 05 · Balai desa

- Pembicara: Aku. Latar: balai desa bila tersedia.
- Teks: "Setelah itu, aku dan Naura mampir ke balai desa. Seorang pria menyambut kami dari balik meja."
- Tombol: `Lanjut` → 05_tirto.

### 05_tirto · Sambutan

- Pembicara: Pak Kades Tirto. Potret netral bila tersedia.
- Teks: "Selamat datang di Sukamaju. Tidak perlu mengenal semuanya hari ini. Kalau ada yang ingin ditanyakan, silakan mampir."
- Tombol: `Lanjut` → 06.

### 06 · Papan kegiatan

- Pembicara: Aku. Latar: balai desa. Potret: tidak ada.
- Teks: "Di dekat pintu, kulihat papan berisi catatan kegiatan warga. Aku memilih tempat yang ingin kukunjungi terlebih dahulu."
- Pilihan `Kunjungi kebun` → 07a.
- Pilihan `Kunjungi bengkel` → 07b.
- Pilihan `Kunjungi pasar` → 07c.
- Pilihan `Kunjungi pesisir` → 07d.

### 07a · Kebun

- Pembicara: Ningsih. Potret dan latar kebun bila tersedia.
- Teks: "Halo. Aku Ningsih. Aku sedang menata bibit, tapi masih ada beberapa yang harus kupindahkan. Kalau kamu ingin melihat-lihat, silakan."
- Tombol: `Lanjut` → 07a_aku.

### 07a_aku

- Pembicara: Aku. Teks: "Aku melihat barisan pot kecil di sampingnya. Aku ingin mengenal kebun ini lebih jauh."
- Tombol: `Lanjut` → 08.

### 07b · Bengkel

- Pembicara: Bagas. Potret dan latar bengkel bila tersedia.
- Teks: "Aku Bagas. Kalau mau melihat bengkel, hati-hati dengan perkakas di dekat meja. Aku sedang membereskannya."
- Tombol: `Lanjut` → 07b_aku.

### 07b_aku

- Pembicara: Aku. Teks: "Aku melihat beberapa perkakas tersusun di meja kerja. Sepertinya aku bisa belajar banyak di sini."
- Tombol: `Lanjut` → 08.

### 07c · Pasar

- Pembicara: Luna. Potret dan latar pasar bila tersedia.
- Teks: "Hai, aku Luna! Aku sedang menata aksesori untuk lapak. Kalau penasaran, kamu boleh melihat-lihat dulu."
- Tombol: `Lanjut` → 07c_aku.

### 07c_aku

- Pembicara: Aku. Teks: "Aku memperhatikan lapak-lapak yang mulai dibuka. Aku ingin kembali ketika pasar lebih ramai."
- Tombol: `Lanjut` → 08.

### 07d · Pesisir

- Pembicara: Tari. Potret dan latar pesisir bila tersedia.
- Teks: "Hai! Aku Tari. Mang Ujang sedang memeriksa perahunya. Kalau mau mendekat, hati-hati, papannya agak licin."
- Tombol: `Lanjut` → 07d_aku.

### 07d_aku

- Pembicara: Aku. Teks: "Aku berhenti di tepi dermaga dan melihat Mang Ujang bekerja. Aku ingin mengenal tempat ini lebih jauh."
- Tombol: `Lanjut` → 08.

### 08 · Menjelang pulang

- Pembicara: Aku. Latar: jalan desa bila tersedia.
- Teks: "Hari mulai sore. Aku berjalan pulang dan bertemu Naura di jalan."
- Tombol: `Lanjut` → 08_naura.

### 08_naura

- Pembicara: Naura. Teks: "Bagaimana hari pertamamu? Kalau belum ingin cerita sekarang juga tidak apa-apa."
- Tombol: `Lanjut` → 09.

### 09 · Catatan pertama

- Pembicara: Aku. Teks: "Sesampainya di tempat tinggal, aku membuka jurnal. Hal pertama yang ingin kucatat adalah..."
- Pilihan `Suasana desa` → 09_suasana.
- Pilihan `Orang yang kutemui` → 09_orang.
- Pilihan `Kegiatan yang ingin kucoba` → 09_kegiatan.
- Catat hanya pilihan yang benar-benar dipilih, tanpa menebak emosi atau latar pemain.

### 09_suasana / 09_orang / 09_kegiatan

- Pembicara: Aku. Teks sesuai pilihan: "Aku menulis beberapa baris tentang suasana desa." / "Aku menulis beberapa baris tentang orang yang kutemui." / "Aku menulis kegiatan yang ingin kucoba nanti."
- Tombol: `Lanjut` → 10.

### 10 · Esok hari

- Pembicara: Aku. Teks: "Aku menutup jurnal dan meletakkannya di dekat barang-barangku. Besok, aku bisa melanjutkan mengenal Sukamaju."
- Tombol: `Selesai` → tandai prolog selesai hanya setelah progres berhasil disimpan. Jika gagal, tampilkan kesalahan dan cara mencoba kembali tanpa mengaku selesai.

## Integrasi yang masih diperlukan

Renderer saat ini dapat menyusun beberapa dialog dalam satu layar. Adaptasi per layar memerlukan perubahan handler dan collector agar pilihan sesuai scene aktual, tombol tidak dapat diproses dua kali, dan sesi hanya dapat diakses pemiliknya. Story engine saat ini memakai struktur dan progres lama: perlukan strategi versi chapter, resume, migrasi/fallback dan uji crash/idempotensi sebelum memasukkan naskah ini ke runtime. Jangan menimpa prolog lama atau progres pemain hanya dengan menyalin data ini.
