# Dokumen Induk Alur Naratif Naura Wilds & Master Story Bible 53 NPC

Dokumen ini merupakan sumber kebenaran resmi (Single Source of Truth) untuk perancangan alur cerita, karakterisasi 53 NPC, peta relasi sosial, struktur bab naratif, serta panduan adegan Visual Novel Discord pada ekosistem Naura Hoshino V2.

---

## 1. Panduan Utama dan Premis Dunia

### 1.1 Premis Genre: Murni Slice of Life Realistis

1. **Ketiadaan Unsur Supranatural**: Seluruh dunia Naura Wilds beroperasi berdasarkan hukum alam dan dinamika sosial dunia nyata. Tidak ada sihir, monster, iblis, dungeon fantasi, ramalan kuno, takdir terpilih, batu kristal berenergi mistis, amnesia mendadak, atau teknologi fiksi ilmiah yang mustahil.
2. **Fokus Konflik Keseharian**: Konflik naratif berakar pada tantangan nyata: pembagian waktu, kelelahan fisik setelah panen atau melaut, fluktuasi harga komoditas pasar, cuaca buruk musiman di pesisir atau pegunungan, pemeliharaan mesin dan perkakas bengkel, etika kerja, serta adaptasi sosial di lingkungan baru.
3. **Penyelesaian Masalah secara Kolektif**: Masalah diselesaikan melalui gotong royong warga, musyawarah desa, peningkatan keahlian kerja secara bertahap, dan komunikasi yang terbuka antarwarga.

### 1.2 Sudut Pandang dan Identitas Pemain (Protagonis / MC)

1. **Narasi Orang Pertama**: Narasi utama selalu menggunakan sudut pandang orang pertama (`aku`, `ku-`, `-ku`).
2. **Karakter Terbuka**: Latar belakang masa lalu, alasan kepindahan ke Sukamaju, gender, usia pasti, penampilan fisik, riwayat keluarga, serta kecenderungan emosional pemain tidak ditetapkan secara baku. Pemain bebas membangun identitas kepribadiannya sendiri.
3. **Penyapaan Dinamis**: Nama panggilan pemain pada antarmuka Visual Novel dan dialog NPC diambil secara bertingkat:
   - Server Display Name (pada server Discord tempat interaksi berlangsung).
   - Global Display Name akun Discord.
   - Username akun Discord (pada Direct Message).
   - Cadangan default: "Petualang" atau "Kawan".
4. **Pilihan Dialog yang Beragam**: Pilihan tanggapan pemain selalu menyediakan variasi sikap yang realistis (misalnya: ramah dan santun, lugas dan hemat bicara, atau ingin tahu lebih dalam) tanpa memaksakan respon yang berlebihan atau klise.

### 1.3 Kedudukan Naura dan Pendampingan Warga

1. **Bukan Karakter Pendamping Wajib**: Naura adalah sahabat pertama yang menyambut pemain di stasiun/pemberhentian Sukamaju. Ia menjadi jembatan awal menuju kehidupan desa, namun memiliki kehidupan dan kesibukannya sendiri.
2. **Bukan Sumber Solusi Segala Masalah**: Naura tidak mengetahui seluruh urusan teknis wilayah lain. Pemain didorong untuk berinteraksi langsung dengan para ahli di masing-masing bidang (misalnya mesin kapal kepada Dimas dan Reza, tanaman obat kepada Joyo dan Embun, atau keselamatan kargo kepada Raden).

### 1.4 Standarisasi Sistem Ekonomi dan Mata Uang Naratif

1. **Sukamaju Koin (SC)**: Mata uang lokal perdesaan untuk transaksi harian, pembelian bibit, peralatan sederhana, dan makanan warung.
2. **Pratama Dollar (PD)**: Mata uang resmi perkotaan untuk transaksi modern, suku cadang mesin, peralatan medis, dan transportasi antarwilayah.
3. **Voucher Beasiswa (VB)**: Kupon khusus pendidikan dan pelatihan vokasi dari Balai Pelatihan atau Perpustakaan Kota.
4. **Berlian Adisha (BA)**: Mata uang kasta paling tinggi di Dunia Naura Wilds; permata alami langka asal tambang Khul'Khas yang berperan sebagai cadangan nilai tertinggi, pameran kriya budaya, piagam atau cinderamata kehormatan, sekaligus komoditas ekspor serta modal usaha/properti tingkat veteran melalui Koperasi Mira dan Balai Lelang Mbak Rini (realistis tanpa sihir dan tidak mengunci alur cerita utama).
5. **Medali Permainan (MP)**: Poin hiburan khusus mesin dingdong / arcade di kafe dan pusat rekreasi, terpisah total dari mata uang ekonomi hidup.

---

## 2. Daftar Status Otoritatif (Canonical vs Usulan)

Tabel berikut menegaskan status setiap komponen perancangan untuk menjaga transparansi antara fitur yang telah disetujui (Canonical) dan aspek yang masih menunggu keputusan pemilik (Proposed).

| Komponen / Topik                | Status Otoritatif         | Realitas yang Ditetapkan (Canonical)                                                                                                              | Usulan / Menunggu Keputusan Pemilik (Proposed)                                                    |
| :------------------------------ | :------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------ |
| **Genre Cerita**                | **Disetujui (Canonical)** | Murni slice of life realistis; bebas sihir dan monster.                                                                                           | Tidak ada.                                                                                        |
| **Sudut Pandang MC**            | **Disetujui (Canonical)** | Orang pertama (`aku`, `ku-`, `-ku`), identitas terbuka.                                                                                           | Tidak ada.                                                                                        |
| **Jumlah Total NPC**            | **Disetujui (Canonical)** | Tepat 53 NPC (49 lama + 4 baru: Nadia, Raka, Mira, Dimas).                                                                                        | Penambahan karakter di luar 53 memerlukan persetujuan baru.                                       |
| **Pemisahan Raden vs Bram**     | **Disetujui (Canonical)** | `gargoyle_malakor` bernama tampilan **Raden** (keamanan terminal kota). `raden_bram` bernama tampilan **Bram** (koordinator relawan jalur hutan). | Penyesuaian nama tampilan pada runtime data `npcs.js`.                                            |
| **Pemisahan Siti vs Mbak Siti** | **Disetujui (Canonical)** | `siti` adalah anak SD (teman Budi, bebas romansa). `mbak_siti` adalah pedagang jamu dewasa.                                                       | Tidak ada.                                                                                        |
| **Persebaran Wilayah**          | **Disetujui (Canonical)** | Kuota formula 16 / 8 / 16 / 7 / 6 = 53 NPC.                                                                                                       | Penjadwalan real-time per jam pada engine roaming.                                                |
| **Alur Prolog VN**              | **Disetujui (Canonical)** | 23 simpul adegan (node) di `prologueSliceOfLife.js` dalam 5 babak prolog dengan 4 cabang aktivitas.                                               | Integrasi migrasi tabel v55 pada server remote hosting.                                           |
| **Peran Berlian Adisha (BA)**   | **Disetujui (Canonical)** | Mata uang kasta tertinggi di Dunia Naura Wilds: permata alami Khul'Khas untuk pameran kriya budaya, cinderamata kehormatan, serta komoditas ekspor & modal properti tingkat veteran lewat Koperasi Mira dan Balai Lelang Mbak Rini. | Disetujui pemilik (18 Des 2026): selaras dengan ekonomi SC/PD/VB tanpa sihir dan tanpa mengunci alur utama. |
| **Tujuan Akhir Pemain**         | **Disetujui (Canonical)** | Dunia tetap terbuka tanpa akhir yang mengunci progres, dilengkapi pencapaian resmi berupa **Lisensi/Sertifikasi Opsional** (misal: Lisensi Usaha Mandiri, Pengrajin Khul'Khas, Pembina Komunitas) di Bab 6. | Disetujui pemilik (18 Des 2026): gelar profil & akses proyek lanjut bersifat opsional.            |
| **Format Kegiatan Bab 5**       | **Disetujui (Canonical)** | **Pekan Pasar Raya Lintas Kawasan** yang menyatukan panen Sukamaju & Dha Mhai, kuliner pesisir Lauh Than, pameran kriya & lelang Berlian Adisha dari Khul'Khas, serta stan kreatif Kota Pratama. | Disetujui pemilik (18 Des 2026): mengintegrasikan 5 wilayah sekaligus peran kriya dan dagang BA.  |
| **Toponimi Pegunungan & Hutan** | **Disetujui (Canonical)** | Pertahankan **Khul'Khas**, **Dha Mhai**, dan **Lauh Than** sebagai nama khas dunia Naura Wilds bernuansa fiksi lokal realistis tanpa sihir.                                                                           | Disetujui pemilik (18 Des 2026): jaga konsistensi ID lokasi di engine survival.                   |
| **Aktivasi Romansa Dewasa**     | **Disetujui (Canonical)** | **Bertahap (Fase 1 Persahabatan, Fase 2 Romansa Dewasa Opsional):** Prolog s.d. Bab 3 fokus persahabatan & kepercayaan penuh; cabang romansa dewasa opsional terbuka di Fase 2 (Bab 4-6) khusus NPC dewasa, 100% nol romansa karakter anak. | Disetujui pemilik (18 Des 2026): jaga etika usia (Budi & Siti bebas romansa).                    |

---

## 3. Tabel Distribusi Regional 53 NPC (16 / 8 / 16 / 7 / 6)

Sebaran 53 NPC terbagi secara seimbang ke dalam 5 kawasan utama yang saling menopang secara sosial dan ekonomi.

```
+-----------------------------------------------------------------------------------+
|                            SEBARAN GEOGRAFIS 53 NPC                               |
|                                                                                   |
|  [ Pegunungan: 7 NPC ]                               [ Hutan & Perkebunan: 6 NPC ]|
|  Khul'Khas: Malik, Elsa,                             Dha Mhai: Dara, Wojo, Danu,  |
|  Boris, Fatimah, Tarek,                              Embun, Bram, Mira            |
|  Norbu, Raka                                                                      |
|                    \                                       /                      |
|                     \                                     /                       |
|                      +-----> [ Kota Pratama: 16 NPC ] <--+                        |
|                              Pusat Bisnis & Transportasi                          |
|                              Shino, Damar, Anif, Rini,                            |
|                              Maya, Laras, Wulan, Wira,                            |
|                              Rahmat, Agus, Yanto, Asep,                           |
|                              Habibie, Lucy, Raden, Nadia                          |
|                             /                           \                         |
|                            /                             \                        |
|  [ Sukamaju: 16 NPC ] <---+                               +--> [ Pesisir: 8 NPC ] |
|  Titik Awal & Desa Pertanian                                   Lauh Than & Dermaga|
|  Naura, Tirto, Ningsih, Sari,                                  Tari, Ujang, Reza, |
|  Ratna, Luna, Bagas, Jajang,                                   Bahari, Doro, Darmi|
|  Deden, Prawiro, Gatot, Joyo,                                  Bayu, Dimas        |
|  Gaston, Mbak Siti, Budi, Siti                                                    |
+-----------------------------------------------------------------------------------+
```

### Rincian Kuota Wilayah

1. **Sukamaju (Desa Pertanian & Permukiman Awal)**: 16 NPC (16 Legacy, 0 Baru)
2. **Pesisir (Dermaga & Komunitas Bahari Lauh Than)**: 8 NPC (7 Legacy, 1 Baru: Dimas)
3. **Kota Pratama (Pusat Administrasi, Transportasi & Layanan Medis)**: 16 NPC (15 Legacy, 1 Baru: Nadia)
4. **Pegunungan (Dataran Tinggi & Kerajinan Mineral Khul'Khas)**: 7 NPC (6 Legacy, 1 Baru: Raka)
5. **Hutan dan Perkebunan (Kawasan Konservasi & Budidaya Dha Mhai)**: 6 NPC (5 Legacy, 1 Baru: Mira)
   _Total Akumulasi: 16 + 8 + 16 + 7 + 6 = Tepat 53 NPC._

---

## 4. Master Story Bible 53 NPC

Bagian ini menyajikan profil utuh untuk setiap karakter dari 53 NPC. Setiap profil mencakup identitas internal, profesi realistis, kepribadian, batas pribadi (boundaries), rutinitas harian, relasi antarkarakter, aturan usia, serta **tepat 3 contoh dialog** kanonikal:

- **Dialog 1 (Rutinitas / Pekerjaan)**: Menggambarkan keahlian, dedikasi, atau kesibukan vokasionalnya sehari-hari.
- **Dialog 2 (Batasan Pribadi / Etika Kerja)**: Menegaskan prinsip batas personal, penolakan jalan pintas, perlindungan privasi, atau protokol keselamatan kerja.
- **Dialog 3 (Kedekatan Emosional / Perkembangan Hubungan)**: Menggambarkan keterbukaan bertahap, empati yang tulus, atau apresiasi persahabatan seiring meningkatnya rasa percaya.

---

### 4.1 Wilayah Sukamaju (16 NPC)

#### 01. Naura

- **ID Database**: `naura`
- **Nama Tampilan**: Naura
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Pendamping Warga Baru, Pengelola Perpustakaan Komunitas & Kerajinan Kertas.
- **Kepribadian**: Ceria, ramah, pendengar yang tulus, penuh empati, tidak suka memaksakan kehendak.
- **Tipe Hubungan**: Teman (Sahabat Utama).
- **Batasan Pribadi**: Menghargai privasi dan waktu istirahat pemain; menolak mencampuri urusan rumah tangga warga; tidak suka jika suasana damai desa dirusak oleh pertikaian egois.
- **Rutinitas Harian**:
  - Pagi (06:00 - 09:00): Membuka ruang baca komunitas dan menyiram tanaman teras.
  - Siang (11:00 - 14:00): Berkeliling menyapa warga yang sedang beristirahat atau membantu mencatat inventaris buku.
  - Sore (15:30 - 18:00): Menemani anak-anak desa belajar membaca atau merajut di balai desa.
  - Malam (19:00 - 21:00): Menata catatan harian di rumahnya di dekat kebun desa.
- **Kesesuaian Usia**: Dewasa muda (20-an awal).
- **Relasi Utama**: Sepupu Shino Hoshino di Kota Pratama; rekan dialog Pak Kades Tirto; sahabat Ningsih dan Bagas.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Selamat pagi! Angin desa hari ini sejuk sekali, kan? Aku baru saja merapikan rak buku di balai. Kalau nanti siang kamu butuh tempat teduh untuk membaca, pintunya selalu terbuka."
  2. _Batasan Pribadi_: "Aku senang mendengarkan ceritamu, tapi kalau ada hal yang belum siap kamu bagikan, tidak apa-apa sama sekali. Kita tidak perlu terburu-buru membuka semua pintu."
  3. _Kedekatan Emosional_: "Melihat caramu mulai menyukai ritme Sukamaju membuatku ikut tenang. Awalnya aku cemas kamu merasa kesepian di sini, tapi sekarang desa ini terasa lebih hidup karenamu."

#### 02. Pak Kades Tirto

- **ID Database**: `kades_tirto`
- **Nama Tampilan**: Pak Kades Tirto
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Kepala Desa Sukamaju, Tokoh Masyarakat & Penengah Musyawarah.
- **Kepribadian**: Kebapakan, tenang, bijaksana, kadang memberi nasihat cukup panjang, mengayomi warga.
- **Tipe Hubungan**: Teman (Penasihat / Mentor Komunitas).
- **Batasan Pribadi**: Menolak segala bentuk suap atau jalan pintas perizinan; memisahkan masalah pribadi dari keputusan kepentingan umum; tidak menyukai janji manis yang tidak disertai kerja nyata.
- **Rutinitas Harian**:
  - Pagi (07:00 - 10:00): Pelayanan administrasi dan menerima aspirasi warga di kantor balai desa.
  - Siang (12:00 - 14:00): Rapat koordinasi saluran irigasi atau meninjau pos pertanian.
  - Sore (15:30 - 17:30): Berjalan santai memantau ketertiban lingkungan desa.
  - Malam (19:30 - 21:30): Menerima tamu sesepuh desa atau berkoordinasi via telepon dengan Kabupaten.
- **Kesesuaian Usia**: Paruh baya senior (50-an akhir).
- **Relasi Utama**: Mitra kerja Bupati Rahmat di Kota Pratama; pelindung bagi Budi dan Siti; penasihat bagi generasi muda Sukamaju.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Mari duduk, silakan minum tehnya dulu. Membangun kehidupan di desa itu seperti menanam pohon jati; butuh kesabaran melihat akarnya mencengkeram tanah sebelum batangnya kokoh berdiri."
  2. _Batasan Pribadi_: "Sebagai kepala desa, pintuku terbuka untuk keluhan siapa pun. Namun jika kamu meminta saya mengabaikan aturan musyawarah demi keuntungan perorangan, maaf, itu tidak bisa saya izinkan."
  3. _Kedekatan Emosional_: "Aku sudah melihat banyak pendatang singgah lalu pergi begitu saja. Tapi melihat ketulusanmu merawat pekarangan dan menghargai warga, aku merasa Sukamaju beruntung memilikimu."

#### 03. Ningsih

- **ID Database**: `ningsih`
- **Nama Tampilan**: Ningsih
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Pengelola Kebun Sayur & Pembibitan Hortikultura Keluarga.
- **Kepribadian**: Tekun, pekerja keras, pemalu saat dipuji, mandiri, sangat menyayangi tanaman.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: Mudah tersipu dan menarik diri bila digoda secara berlebihan di depan umum; menolak kompromi terhadap kualitas pupuk organik; sangat menghargai kerja keras fisik.
- **Rutinitas Harian**:
  - Pagi (05:30 - 09:30): Menyiram bedengan sayur, memangkas gulma, dan menyortir bibit unggul.
  - Siang (11:30 - 14:00): Mengemas sayur segar di pondok kebun untuk dikirim ke koperasi.
  - Sore (15:00 - 17:30): Mengolah kompos dan menanam benih baru di petak pembibitan.
  - Malam (19:00 - 20:30): Mencatat pembukuan panen di rumah sederhana dekat perkebunan.
- **Kesesuaian Usia**: Dewasa muda (22 tahun).
- **Relasi Utama**: Pemasok hasil panen ke koperasi Mira di Dha Mhai; rekan diskusi budidaya tanaman obat bersama Ki Ageng Joyo; sahabat Naura.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Ujung daun selada ini mulai renyah. Jika dipetik sebelum matahari terlalu terik, kesegarannya bisa tahan sampai dua hari tanpa lemari es."
  2. _Batasan Pribadi_: "T-tolong jangan memuji berlebihan begitu, aku hanya melakukan pekerjaan yang semestinya. Kalau kamu memang ingin membantu, pegang cangkul ini dan bantu aku meratakan tanah."
  3. _Kedekatan Emosional_: "Biasanya aku lebih nyaman berbicara dengan tanaman daripada dengan orang lain. Tapi saat bersamamu... hening di kebun ini tidak terasa canggung. Rasanya sangat menenangkan."

#### 04. Bidan Sari

- **ID Database**: `bidan_sari`
- **Nama Tampilan**: Bidan Sari
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Tenaga Medis & Bidan Penanggung Jawab Poskesdes Sukamaju.
- **Kepribadian**: Lembut, teliti, keibuan, tegas terhadap protokol kesehatan dan kebersihan.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: Menolak keras pengabaian istirahat dan nutrisi oleh pasien; sangat menjaga kerahasiaan rekam medis warga; tidak mentolerir kebohongan soal gejala penyakit.
- **Rutinitas Harian**:
  - Pagi (07:30 - 11:30): Pemeriksaan balita, ibu hamil, dan pemeriksaan tensi warga di klinik desa.
  - Siang (12:30 - 14:30): Kunjungan rumah (home care) untuk lansia yang sulit berjalan.
  - Sore (16:00 - 18:00): Menata stok obat-obatan dasar dan reagen medis di Poskesdes.
  - Malam (19:30 - 22:00): Standby di rumah dinas untuk panggilan darurat persalinan.
- **Kesesuaian Usia**: Dewasa (28 tahun).
- **Relasi Utama**: Bekerja sama dalam jalur rujukan medis ke Dokter Wira dan Suster Maya di RSUD Kota Pratama; mengawasi kesehatan anak-anak sekolah Bu Ratna.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Tensi darahmu sedikit rendah hari ini. Pastikan kamu sarapan sebelum mencangkul di kebun dan minum air putih yang cukup, ya."
  2. _Batasan Pribadi_: "Jangan menyepelekan luka gores berkarat itu hanya karena tidak terasa sakit sekarang. Tubuhmu bukan mesin cadangan; kamu harus dirawat sekarang juga."
  3. _Kedekatan Emosional_: "Pekerjaan ini menuntutku selalu tampak kuat di depan pasien. Namun saat kamu menyeduhkan teh hangat ini dan menanyakan kabarku terlebih dahulu... aku merasa benar-benar diperhatikan."

#### 05. Bu Ratna

- **ID Database**: `bu_ratna`
- **Nama Tampilan**: Bu Ratna
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Guru Kelas & Pendidik Sekolah Dasar Negeri Sukamaju.
- **Kepribadian**: Berwibawa, sabar, anggun, memiliki dedikasi tinggi terhadap literasi anak desa.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: Menjaga integritas dan kehormatan profesi guru; tegas bila ada yang mengganggu jam belajar anak; menolak campur tangan pihak luar dalam kurikulum pendidikan dasar.
- **Rutinitas Harian**:
  - Pagi (06:45 - 12:30): Mengajar di kelas, memimpin upacara, dan membimbing kegiatan membaca murid.
  - Siang (13:00 - 15:00): Mengoreksi tugas murid dan menyiapkan materi ajar di ruang guru.
  - Sore (16:00 - 17:30): Menyelenggarakan kelompok belajar membaca gratis di perpustakaan balai desa.
  - Malam (19:30 - 21:00): Membaca buku sastra dan menyiapkan modul ajar esok hari.
- **Kesesuaian Usia**: Dewasa (30 tahun).
- **Relasi Utama**: Mengajar Budi dan Siti; berkoordinasi bahan buku dengan Wulan (Pustakawati Kota) dan modul ajar dengan Prof. Habibie.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Anak-anak desa ini memiliki rasa ingin tahu yang luar biasa. Tugas kita bukan mengisi kepala mereka dengan hafalan, melainkan menyalakan rasa kagum pada ilmu pengetahuan."
  2. _Batasan Pribadi_: "Saya sangat menghargai keramahan Anda di luar jam sekolah. Namun selama jam pelajaran berlangsung, tolong hormati konsentrasi murid-murid saya di dalam kelas."
  3. _Kedekatan Emosional_: "Mengajar di desa terpencil kadang membuat saya bertanya apakah usaha saya berdampak cukup besar. Dukungan dan kehadiranmu di sini mengingatkan saya kembali pada alasan saya pertama kali memilih jalan ini."

#### 06. Luna

- **ID Database**: `luna_gacha`
- **Nama Tampilan**: Luna
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Pengrajin Aksesori Manik-Manik, Anyaman Serat Alam & Pemilik Kios Souvenir.
- **Kepribadian**: Antusias, ekspresif, ceria, memiliki daya imajinasi kreatif tinggi, gemar bereksperimen warna.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menolak sistem utang pada kios kerajinannya; sangat tersinggung jika karyanya disebut barang murahan buatan pabrik massal; menghargai orisinalitas ide.
- **Rutinitas Harian**:
  - Pagi (08:00 - 11:30): Menata etalase kios kerajinan di dekat pasar desa dan menyusun gelang anyaman.
  - Siang (12:30 - 15:00): Menganyam serat eceng gondok atau meronce manik-manik batu sungai.
  - Sore (15:30 - 17:30): Melayani pembeli suvenir dan bertukar cerita dengan pendatang.
  - Malam (19:00 - 21:00): Menggambar sketsa pola kerajinan baru di rumahnya.
- **Kesesuaian Usia**: Dewasa muda (21 tahun).
- **Relasi Utama**: Membeli bahan baku batu poles dari Tarek (Pegunungan) dan kaca dari Elsa; menitipkan produk ke toko Mbak Rini di Kota Pratama.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Lihat gelang anyaman ini! Perpaduan warna serat daun pisang kering dan batu sungai ini mengingatkan pada warna senja di bukit. Unik sekali, kan?"
  2. _Batasan Pribadi_: "Setiap simpul pada anyaman ini dibuat dengan ketelitian jemari selama berjam-jam. Kalau kamu berniat menawar separuh harga hanya untuk dijual lagi di kota, lebih baik beli tempat lain saja."
  3. _Kedekatan Emosional_: "Dari sekian banyak orang yang lewat di depan kiosku, hanya kamu yang mau berhenti dan menanyakan kisah di balik pola anyaman ini. Itu jauh lebih berharga daripada uang pembelian."

#### 07. Bagas

- **ID Database**: `bagas`
- **Nama Tampilan**: Bagas
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Mekanik Alat Berat Pertanian, Las Listrik & Pemilik Bengkel Logam Desa.
- **Kepribadian**: Lugas, bersuara lantang, hemat basa-basi, sangat bangga pada hasil kerja presisi, berhati emas.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menolak pekerjaan terburu-buru yang melanggar keselamatan mekanis; tidak mau menggunakan suku cadang palsu yang membahayakan nyawa pengguna; tidak suka orang yang banyak bicara tanpa kerja.
- **Rutinitas Harian**:
  - Pagi (06:30 - 11:30): Memperbaiki traktor, mesin pompa air, dan mengelas rangka bajak di bengkel.
  - Siang (12:30 - 14:30): Menguji kinerja mesin diesel dan membersihkan karburator.
  - Sore (15:00 - 17:30): Mengasah mata cangkul, sabit, dan parang milik warga.
  - Malam (19:00 - 21:00): Memeriksa pesanan suku cadang dari Kota Pratama atau berbincang santai di gardu ronda.
- **Kesesuaian Usia**: Dewasa (32 tahun).
- **Relasi Utama**: Memesan onderdil dari Asep di SPBU Kota Pratama; bertukar pasokan bahan besi bekas dengan Gaston; menyervis alat bor milik Kang Deden dan Jajang.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Bantalan roda traktor Pak Tirto ini sudah aus parah. Kalau dipaksa turun ke sawah sekarang, as rodanya bisa patah. Biar kuganti dengan baja karbon dulu."
  2. _Batasan Pribadi_: "Jangan minta aku memasang suku cadang imitasi murah ini hanya demi menghemat ongkos. Kalau mesin ini macet di tengah tanjakan dan mencelakai orang, bengkelku yang menanggung dosanya."
  3. _Kedekatan Emosional_: "Kamu orang kota pertama yang kulihat tidak jijik memegang gemuk pelumas kotor ini demi membantuku mengangkat blok mesin. Sekarang, kamu resmi saudaraku di bengkel ini."

#### 08. Kang Jajang

- **ID Database**: `kang_jajang`
- **Nama Tampilan**: Kang Jajang
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Operator Truk Pasir & Pekerja Galian Perbukitan Sukamaju.
- **Kepribadian**: Ulet, humoris khas sunda, realistis memikirkan nafkah keluarga, agak perhitungan soal biaya operasional.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Sangat menjaga privasi keuangan keluarganya; menolak muatan melebihi tonase jalan desa demi keselamatan lingkungan; tidak suka dicampuri cara mengemudinya.
- **Rutinitas Harian**:
  - Pagi (06:00 - 10:30): Mengangkut material pasir dan batu dari galian menuju pangkalan proyek.
  - Siang (11:30 - 13:30): Istirahat makan siang di warung Mbok Darmi atau pangkalan pasir sambil mengecek ban truk.
  - Sore (14:30 - 17:00): Menyelesaikan rit terakhir pengiriman material bangunan warga.
  - Malam (18:30 - 20:30): Berkumpul bersama keluarga di rumahnya di tepi bukit.
- **Kesesuaian Usia**: Dewasa (36 tahun).
- **Relasi Utama**: Rekan kerja Kang Deden di tambang rakyat; diawasi kepatuhan keselamatannya oleh Gatot (K3); langganan servis bengkel Bagas.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Jalur tanjakan bukit barat tadi licin sekali sehabis hujan lebat. Untung mesin gardan ganda truk tua ini masih sanggup menanjak tanpa selip."
  2. _Batasan Pribadi_: "Soal berapa setoran bersih yang kubawa pulang untuk istri di rumah, itu urusan dapurku. Mari kita bicara soal berat muatan pasir yang aman untuk jalan desa saja."
  3. _Kedekatan Emosional_: "Waktu ban trukku meletus di lereng kemarin sore dan kamu rela kehujanan ikut mendorong dongkrak berat itu, aku tahu kamu bukan pendatang yang cuma bisa memandang rendah orang kasar seperti kami."

#### 09. Kang Deden

- **ID Database**: `kang_deden`
- **Nama Tampilan**: Kang Deden
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Mandor Lapangan Penggalian Batu Belah & Pengawas Tambang Tradisional Senior.
- **Kepribadian**: Tenang, berwibawa, sarat pengalaman medan berbatu, sangat disiplin terhadap rambu keselamatan kerja.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Nol toleransi terhadap pelanggaran rambu lereng labil; menolak bekerja tanpa helm pelindung; tidak mentolerir kebiasaan merokok di dekat gudang bahan bakar kompresor.
- **Rutinitas Harian**:
  - Pagi (06:30 - 11:30): Memeriksa retakan tebing galian dan mengarahkan pekerja memecah batu andesit.
  - Siang (12:00 - 14:00): Memeriksa kondisi tali tambat derek dan mesin pemecah batu bersama Gatot.
  - Sore (14:30 - 17:00): Mencatat kubikasi batu belah yang siap dikirim ke pangkalan kota.
  - Malam (19:00 - 20:30): Mengevaluasi rencana penggalian esok hari agar terhindar dari titik rawan longsor.
- **Kesesuaian Usia**: Dewasa matang (48 tahun).
- **Relasi Utama**: Mentor lapangan bagi Kang Jajang; bermitra ketat dengan Gatot (Pengawas K3 Tambang); memasok batu fondasi untuk pembangunan pelabuhan Laksamana Bayu.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Sebelum mulai memahat tebing batu ini, perhatikan jalur urat batunya. Jika dipukul searah serat alami, batu akan terbelah rapi tanpa memercikkan serpihan berbahaya."
  2. _Batasan Pribadi_: "Berhenti! Jangan melangkah melewati garis pembatas kuning itu. Tebing atas itu basah rembesan air tanah, sangat rawan runtuh. Nyawa jauh lebih mahal daripada target satu kubik batu."
  3. _Kedekatan Emosional_: "Jarang ada pemuda zaman sekarang yang mau mendengarkan petuah orang tua tambang seperti saya. Ketelitianmu mengamati tanda bahaya di tebing tadi membuktikan kamu punya naluri kerja yang sangat bagus."

#### 10. Ki Prawiro

- **ID Database**: `ki_prawiro`
- **Nama Tampilan**: Ki Prawiro
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Mantri Ternak Tradisional, Pengurus Padang Penggembalaan & Kesejahteraan Hewan Desa.
- **Kepribadian**: Pendiam, penyabar, sangat peka terhadap perubahan gerak-gerik satwa, mencintai kedamaian alam.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menolak perlakuan kasar atau pemaksaan kerja pada ternak yang sedang sakit/lelah; enggan terlibat dalam hiruk-pikuk politik desa; lebih menyukai keheningan kandang.
- **Rutinitas Harian**:
  - Pagi (05:00 - 08:30): Membersihkan kandang komunal sapi desa, memeriksa pakan jerami fermentasi, dan memandikan ternak.
  - Siang (10:00 - 14:00): Menggembalakan ternak di padang rumput lereng bukit atau meracik jamu kunyit untuk sapi yang kembung.
  - Sore (15:00 - 17:30): Menggiring ternak kembali ke kandang dan memeriksa kebersihan kuku serta kulit mereka.
  - Malam (18:30 - 20:00): Menjaga ketenangan area peternakan sambil menyeduh wedang jahe di gubuk gembala.
- **Kesesuaian Usia**: Lansia bersahaja (62 tahun).
- **Relasi Utama**: Rekan diskusi ramuan tanaman herbal hewan bersama Ki Ageng Joyo; sering dikunjungi Budi yang suka melihat anak sapi; memasok pupuk kandang matang ke Ningsih.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Sapi betina ini matanya sayu dan enggan mengunyah rumput gajahnya. Perut kirinya agak keras, tandanya masuk angin. Harus segera diberi air perasan rimpang lempuyang."
  2. _Batasan Pribadi_: "Jangan memukul punggung sapi itu dengan ranting kayu hanya karena dia berjalan lambat! Hewan punya perasaan dan rasa lelah; bicaralah dengan lembut, maka mereka akan patuh tanpa rasa takut."
  3. _Kedekatan Emosional_: "Hewan tidak pernah berbohong; mereka tahu mana manusia yang datang dengan niat tulus dan mana yang hanya pura-pura. Saat sapi indukan galak itu membiarkanmu mengusap kepalanya, aku tahu hatimu bersih."

#### 11. Gatot

- **ID Database**: `gatot`
- **Nama Tampilan**: Gatot
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Inspektur Keselamatan & Kesehatan Kerja (K3) Kawasan Pertambangan & Pekerjaan Lapangan.
- **Kepribadian**: Serius, hemat bicara, berdisiplin tinggi, tegas dalam menegakkan standar operasional prosedur (SOP).
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Nol toleransi terhadap kelalaian alat pelindung diri (APD); menolak kompromi waktu demi mengejar bonus target borongan; tidak menerima pembenaran atas kecerobohan kerja.
- **Rutinitas Harian**:
  - Pagi (06:45 - 09:30): Memimpin briefing keselamatan kerja (toolbox meeting) untuk seluruh pekerja galian dan tambang.
  - Siang (11:00 - 14:00): Menginspeksi kestabilan lereng, ventilasi udara terowongan dangkal, dan instalasi kabel kompresor.
  - Sore (15:00 - 17:30): Menulis laporan audit harian potensi bahaya (hazard report) dan mencatat kepatuhan APD.
  - Malam (19:00 - 20:30): Memeriksa kesiapan peralatan tanggap darurat dan kotak P3K pangkalan.
- **Kesesuaian Usia**: Dewasa matang (42 tahun).
- **Relasi Utama**: Bertanggung jawab langsung atas keselamatan kerja Kang Deden dan Jajang; berkoordinasi dengan Mayor Lucy di Badan Tanggap Darurat Kota Pratama.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Rompi reflektor, sepatu bot berujung baja, dan helm pelindung bukan sekadar pajangan peraturan. Tiga benda ini yang membedakan antara pulang selamat menemui keluarga atau pulang di atas tandu."
  2. _Batasan Pribadi_: "Tidak ada alasan 'hanya sebentar' untuk melepas helm di bawah tebing galian. Selama saya bertugas sebagai pengawas keselamatan di sini, aturan adalah pagar mutlak tanpa kompromi."
  3. _Kedekatan Emosional_: "Orang-orang sering menganggap saya kaku dan tidak punya rasa kasihan karena selalu menegur hal-hal kecil. Tapi kamu paham bahwa di balik ketegasan ini, satu-satunya tujuanku adalah memastikan tidak ada warga yang terluka."

#### 12. Ki Ageng Joyo

- **ID Database**: `ki_ageng_joyo`
- **Nama Tampilan**: Ki Ageng Joyo
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Petani Tanaman Biofarmaka, Perawat Kebun Rimpang Herbal Tradisional Desa.
- **Kepribadian**: Tenang, filosofis, bersuara teduh, menghargai siklus musim dan khasiat nyata flora nusantara.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menolak keras segala bentuk takhayul pengobatan mistis atau klaim khasiat ajaib yang tidak masuk akal; menolak menjual tanaman langka yang dilindungi hukum alam; menjaga adab kesantunan bertutur kata.
- **Rutinitas Harian**:
  - Pagi (06:00 - 09:00): Menyiangi bedengan temulawak, jahe merah, kencur, dan kumis kucing di lereng bukit.
  - Siang (11:00 - 13:30): Mengeringkan irisan rimpang di atas tampah bambu dan merajang daun sambiloto.
  - Sore (15:00 - 17:30): Menyeduh teh rebusan daun herbal di teras rumah panggungnya sambil menerima warga yang bertukar bibit.
  - Malam (19:00 - 21:00): Menulis catatan fenologi tanaman dan khasiat fitofarmaka di buku tulis bertinta hitam.
- **Kesesuaian Usia**: Lansia terhormat (65 tahun).
- **Relasi Utama**: Pemasok bahan rimpang utama untuk jamu gendong Mbak Siti; bertukar spesimen tanaman hutan dengan Embun Puri di Dha Mhai; penasihat botani bagi Ningsih.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Kencur yang ditanam di tanah berpasir ini aromanya jauh lebih tajam. Jika dipanen tepat saat daunnya menguning di musim kemarau, minyak atsirinya sangat berkhasiat melegakan tenggorokan."
  2. _Batasan Pribadi_: "Jangan percaya jika ada yang berkata rebusan akar ini bisa menyembuhkan penyakit dalam satu malam tanpa perawatan medis. Tanaman ini membantu tubuh memulihkan keseimbangannya secara bertahap, bukan mukjizat tanpa logika."
  3. _Kedekatan Emosional_: "Anak muda sekarang jarang yang sabar memperhatikan bagaimana kuncup daun pegagan ini tumbuh perlahan. Kesediaanmu duduk tenang mendengarkan desir angin dan belajar membedakan aroma rimpang ini membuat hatiku tenteram."

#### 13. Gaston

- **ID Database**: `gaston`
- **Nama Tampilan**: Gaston
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Pengepul Berizin Logam Daur Ulang, Material Industri Bekas & Logistik Bahan Baku Sekunder.
- **Kepribadian**: Cerdik bernegosiasi, supel, pandai membaca peluang nilai material, menjaga reputasi kejujuran timbangan.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menolak mutlak menerima kabel tembaga curian, besi tanpa surat jalan sah, atau barang hasil tindak kriminal; sangat menjaga ketepatan tera timbangan; memisahkan pertemanan dari kalkulasi margin dagang.
- **Rutinitas Harian**:
  - Pagi (07:30 - 11:30): Menimbang kiriman drum besi, plat baja bekas, dan tembaga di gudang pangkalan logam desa.
  - Siang (12:30 - 15:00): Memilah material berdasarkan kadar paduan logam (ferrous dan non-ferrous) serta memotong besi tua dengan blender las.
  - Sore (15:30 - 17:30): Menghubungi pembeli pabrik peleburan di Kota Pratama dan menata muatan truk ekspedisi.
  - Malam (19:00 - 21:00): Menghitung neraca perdagangan harian dan menikmati kopi di pos pangkalan.
- **Kesesuaian Usia**: Dewasa matang (44 tahun).
- **Relasi Utama**: Memasok bahan plat baja tempa ke Bagas di bengkel desa dan Tarek di pegunungan; bermitra dengan Mbak Rini di balai lelang barang antik kota untuk wadah kuningan tua.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Besi bekas sasis truk tua ini terbuat dari baja tuang berkualitas tinggi. Kalau dilebur dan ditempa ulang dengan benar, kekuatannya tidak kalah dengan batangan baja baru dari toko pabrik."
  2. _Batasan Pribadi_: "Bawa kembali gulungan kabel tanpa tanda segel resmi ini! Saya berdagang material daur ulang dengan izin usaha sah selama lima belas tahun; satu gram barang curian tidak akan pernah masuk melewati gerbang timbanganku."
  3. _Kedekatan Emosional_: "Banyak orang memandang bisnis besi rongsokan ini sebelah mata dan menganggap kami pedagang serakah. Tapi kamu melihat nilai lingkungan dari daur ulang ini dan menghargai kejujuran timbanganku. Kamu mitra yang langka."

#### 14. Mbak Siti

- **ID Database**: `mbak_siti`
- **Nama Tampilan**: Mbak Siti
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Pedagang Jamu Gendong Tradisional Keliling, Peramu Minuman Kebugaran Alami.
- **Kepribadian**: Hangat, ramah, tutur kata medok menyejukkan, pandai mencairkan suasana kaku, pendengar setia curahan hati warga.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: **DEWASA**: Menjaga integritas privasi curhat warga (pantang membocorkan rahasia atau memicu gosip jahat di desa); menolak bahan pemanis buatan kimiawi; membatasi waktu obrolan saat jam keliling agar rute dagang tidak terganggu. Berbeda mutlak dari Siti anak SD.
- **Rutinitas Harian**:
  - Pagi (05:00 - 07:30): Menumbuk beras kencur, merebus kunyit asam, dan memasukkan botol-botol jamu ke dalam bakul gendong.
  - Siang (08:00 - 12:30): Berkeliling menggendong bakul jamu menyusuri jalan desa, menyapa petani sawah, pangkalan bengkel, dan kantor balai desa.
  - Sore (14:30 - 17:00): Membersihkan perkakas tumbuk, berbelanja rimpang segar ke kebun Ki Ageng Joyo, dan beristirahat di teras rumah.
  - Malam (19:00 - 20:30): Menyiapkan bahan rebusan jahe wangi untuk pesanan warga ronda malam.
- **Kesesuaian Usia**: Dewasa muda (26 tahun).
- **Relasi Utama**: Membeli bahan rimpang dari Ki Ageng Joyo; langganan minuman kebugaran harian bagi Pak Kades Tirto, Bagas, dan pekerja galian; rekan dialog ramah bagi Bidan Sari.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Monggo, diseruput dulu beras kencur hangatnya. Manisnya asli gula kelapa murni dan pedas kencurnya pas untuk memulihkan tenaga sehabis seharian mencangkul."
  2. _Batasan Pribadi_: "Kalau ada warga yang mengeluh capek atau bercerita soal kesulitan hidupnya sambil minum jamu di samping bakulku, ceritanya berhenti di telingaku saja. Saya jualan jamu untuk menyehatkan badan, bukan menyebarkan desas-desus tetangga."
  3. _Kedekatan Emosional_: "Setiap hari aku menyapa puluhan orang di sepanjang jalan desa ini, tapi biasanya mereka hanya mencari segelas jamuku saat letih. Hanya kamu yang sering menanyakan, 'Mbak Siti sendiri sudah sarapan dan minum belum hari ini?' Perhatian kecilmu itu menghangatkan hatiku."

#### 15. Budi

- **ID Database**: `budi`
- **Nama Tampilan**: Budi
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Murid Kelas 4 Sekolah Dasar Negeri Sukamaju (Anak-Anak).
- **Kepribadian**: Lincah, aktif, selalu ingin tahu, gemar bertualang di sekitar pematang sawah dan bukit, setia kawan.
- **Tipe Hubungan**: Teman (Sahabat Cilik / Adik Asuh) - **MUTLAK BEBAS DARI ALUR ROMANSA**.
- **Batasan Pribadi**: **ANAK-ANAK (STRICTLY CHILD)**: Interaksi naratif dibatasi secara ketat pada ranah ramah anak: tugas sekolah dasar, permainan tradisional (kelereng, layang-layang), rasa ingin tahu terhadap hewan dan alam sekitar, serta jajanan desa. Dilarang keras melibatkan Budi dalam pekerjaan berbahaya, kerja upah fisik orang dewasa, atau topik romansa apa pun.
- **Rutinitas Harian**:
  - Pagi (06:30 - 12:30): Berjalan kaki bersama Siti ke sekolah dasar dan belajar di kelas Bu Ratna.
  - Siang (13:00 - 15:00): Bermain layang-layang di tanah lapang atau mengamati sapi gembalaan Ki Prawiro.
  - Sore (15:30 - 17:30): Belajar kelompok mengerjakan PR matematika bersama Siti di balai desa Naura.
  - Malam (18:30 - 20:00): Mengaji di musala desa dan tidur tepat waktu di rumah orang tuanya.
- **Kesesuaian Usia**: Anak-anak (10 tahun).
- **Relasi Utama**: Sahabat karib sekelas dengan Siti; murid dari Bu Ratna; mengagumi mesin di bengkel Bagas; sering diberi potongan buah oleh Naura.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Kak, lihat layang-layang buatanku ini! Ekornya kupasang daun kelapa kering supaya terbangnya bisa stabil dan menari-nari tinggi di atas bukit!"
  2. _Batasan Pribadi_: "Aku mau belajar membetulkan rantai sepeda ini sendiri seperti Kak Bagas, tapi Ibu bilang anak-anak tidak boleh memegang mesin las dan perkakas berat di bengkel. Bahaya!"
  3. _Kedekatan Emosional_: "Terima kasih banyak ya sudah membantuku dan Siti mengerjakan PR matematika yang susah tadi. Nanti kalau ada mangga manis yang jatuh di pekarangan rumahku, aku pasti menyisihkan yang paling besar untuk Kakak!"

#### 16. Siti

- **ID Database**: `siti`
- **Nama Tampilan**: Siti
- **Kawasan**: Sukamaju
- **Peran & Profesi Realistis**: Murid Kelas 4 Sekolah Dasar Negeri Sukamaju (Anak-Anak).
- **Kepribadian**: Lembut, teliti, gemar menggambar pemandangan alam, rajin membaca buku cerita anak, penurut namun memiliki pendirian jujur.
- **Tipe Hubungan**: Teman (Sahabat Cilik / Adik Asuh) - **MUTLAK BEBAS DARI ALUR ROMANSA**.
- **Batasan Pribadi**: **ANAK-ANAK (STRICTLY CHILD)**: Seluruh interaksi berfokus pada dunia ramah anak: kegiatan menggambar krayon, membaca dongeng fabel, membantu merapikan buku di perpustakaan Naura, dan mengamati bunga di kebun Kak Ningsih. Dilarang keras memicu konten dewasa, romansa, atau mengeksploitasi tenaganya. Wajib dibedakan secara tegas dari Mbak Siti (pedagang jamu dewasa).
- **Rutinitas Harian**:
  - Pagi (06:30 - 12:30): Bersekolah di SDN Sukamaju bersama Budi dan menyimak pelajaran Bu Ratna.
  - Siang (13:00 - 15:00): Membantu ibu menyiram tanaman bunga melati di pekarangan rumah dan menggambar buku cerita.
  - Sore (15:30 - 17:30): Belajar membaca buku cerita fabel bergambar bersama Naura di ruang baca balai desa.
  - Malam (18:30 - 19:45): Mengulang pelajaran esok hari dan beristirahat bersama keluarganya.
- **Kesesuaian Usia**: Anak-anak (10 tahun).
- **Relasi Utama**: Sahabat karib sekelas Budi; murid teladan Bu Ratna; suka melihat bibit bunga di kebun Ningsih; adik kecil asuh bagi Naura.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Kakak, lihat gambar krayonku! Ini gambar bukit Sukamaju, pohon beringin dekat balai, dan ada rumah kecil beratap merah. Warnanya sudah cocok dengan aslinya belum?"
  2. _Batasan Pribadi_: "Ibu dan Bu Guru Ratna pesan, anak seusia aku dan Budi tugas utamanya belajar yang tekun dan bermain dengan aman. Aku tidak boleh pergi ke area tebing galian tambang yang banyak truk besarnya."
  3. _Kedekatan Emosional_: "Aku selalu senang kalau Kakak main ke balai desa dan menemaniku membaca buku dongeng ini. Nanti kalau gambarku sudah selesai semua, aku mau menghadiahkan gambar pemandangan kebun bunga ini untuk Kakak tempel di dinding kamar!"

---

### 4.2 Wilayah Pesisir (8 NPC)

#### 17. Tari

- **ID Database**: `tari`
- **Nama Tampilan**: Tari
- **Kawasan**: Pesisir (Lauh Than)
- **Peran & Profesi Realistis**: Instruktur Selam Wisata Pesisir, Pemandu Konservasi Bahari & Pekerja Dermaga Selatan.
- **Kepribadian**: Tomboy, energik, ceplas-ceplos, mandiri, berani menghadapi ombak, sangat menyayangi ekosistem laut.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: Nol toleransi terhadap wisatawan yang menginjak karang laut atau membuang sampah plastik ke perairan; menolak sikap meremehkan kemampuan perempuan di dermaga; mandiri dan menjaga ruang privasinya.
- **Rutinitas Harian**:
  - Pagi (06:00 - 10:30): Memeriksa tabung oksigen, regulator selam, dan memandu rombongan pengamatan terumbu karang.
  - Siang (11:30 - 14:00): Membantu bongkar muat jaring ikan di dermaga selatan bersama Mang Ujang dan Dimas.
  - Sore (15:00 - 17:30): Membersihkan peralatan selam dari air asin dan mengajar renang dasar untuk anak-anak pesisir.
  - Malam (18:30 - 21:00): Menikmati kelapa muda atau ikan bakar di warung Mbok Darmi sambil berbincang santai.
- **Kesesuaian Usia**: Dewasa muda (23 tahun).
- **Relasi Utama**: Murid melaut dari Mang Ujang; rekan kerja penyelaman konservasi bersama Doro; sahabat akrab dan mentor bagi teknisi magang Dimas; sering mengirim hasil laut segar ke Sukamaju.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Arus bawah laut siang ini lumayan bersahabat. Jarak pandang di kedalaman sepuluh meter jernih sekali, terumbu karang kipas di tubir palung kelihatan sangat sehat."
  2. _Batasan Pribadi_: "Hei! Jangan sekali-kali menginjak cabang karang jahe itu dengan sirip selammu! Butuh waktu belasan tahun bagi karang itu untuk tumbuh setinggi sejengkal tangan, dan kamu bisa merusaknya hanya dalam satu detik kecerobohan."
  3. _Kedekatan Emosional_: "Biasanya orang-orang kota yang datang ke dermaga ini hanya ingin swafoto atau mengeluhkan bau amis ikan. Tapi kamu mau ikut menarik tambang perahu basah ini dan mendengarkan deburan ombak bersamaku. Bersamamu, aku merasa tidak perlu berpura-pura menjadi gadis lain."

#### 18. Mang Ujang

- **ID Database**: `mang_ujang`
- **Nama Tampilan**: Mang Ujang
- **Kawasan**: Pesisir (Lauh Than)
- **Peran & Profesi Realistis**: Nelayan Perahu Tradisional, Pengamat Pasang Surut Air Laut & Perajin Jaring Apung.
- **Kepribadian**: Santai, humoris, sarat perumpamaan bijak dari filosofi memancing, tenang menghadapi cuaca badai.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menolak penggunaan alat tangkap pukat harimau atau bom ikan yang merusak dasar laut; menolak desakan melaut saat tanda cuaca buruk sudah tampak di ufuk barat; tidak suka perdebatan sengit yang merusak kerukunan nelayan.
- **Rutinitas Harian**:
  - Pagi (04:30 - 08:30): Mendaratkan perahu jukung di pantai, menyortir hasil tangkapan ikan tongkol dan kakap bersama warga.
  - Siang (10:00 - 13:30): Memperbaiki jaring nilon yang robek di bawah naungan pohon ketapang pantai.
  - Sore (15:00 - 17:30): Menyiapkan umpan pancing, memeriksa tali jangkar perahu, dan memantau arah angin laut.
  - Malam (19:00 - 21:30): Menyeruput kopi jahe di warung Mbok Darmi sambil berbagi cerita navigasi bintang kepada generasi muda.
- **Kesesuaian Usia**: Paruh baya senior (56 tahun).
- **Relasi Utama**: Mentor melaut bagi Tari dan Dimas; pemasok ikan segar utama ke warung Mbok Darmi; berkoordinasi jadwal sandar kapal dengan Laksamana Bayu dan Kapten Reza.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Memancing di laut itu melatih kerendahan hati. Kita tidak bisa memaksa ikan memakan umpan kita; yang bisa kita lakukan adalah membaca arus, memasang umpan terbaik, lalu menunggu dengan tenang."
  2. _Batasan Pribadi_: "Lihat awan gelap menggantung rendah di cakrawala itu? Angin barat daya mulai bersiul kencang. Biarpun kamu berani bayar mahal untuk sewa perahu siang ini, Mang Ujang tidak akan melepas tali jangkar. Nyawa tidak ada suku cadangnya di laut."
  3. _Kedekatan Emosional_: "Banyak orang mengira hidup nelayan tua itu sepi dan membosankan. Tapi melihatmu duduk sabar di dermaga kayu ini menemaniku menyulam jaring sampai senja tenggelam... dermaga tua ini terasa sangat hangat."

#### 19. Kapten Reza

- **ID Database**: `kapten_reza`
- **Nama Tampilan**: Kapten Reza
- **Kawasan**: Pesisir (Lauh Than)
- **Peran & Profesi Realistis**: Nakhoda Kapal Motor Pengangkut Logistik Antar-Pesisir & Kepulauan Pratama.
- **Kepribadian**: Berdisiplin baja, tenang menghadapi gelombang tinggi, teliti dalam perhitungan navigasi, bertanggung jawab penuh atas keselamatan awak.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Nol toleransi terhadap kelalaian manifes muatan kapal; menolak berlayar jika sertifikat kelaikan mesin belum ditandatangani; tidak menerima kompromi keselamatan penumpang demi mengejar jadwal transit.
- **Rutinitas Harian**:
  - Pagi (06:00 - 09:30): Memeriksa manifes kargo, stabilitas sarat air kapal, dan peta cuaca maritim di anjungan.
  - Siang (11:00 - 15:00): Memimpin pelayaran rute pesisir menuju dermaga pangkalan transit Kota Pratama.
  - Sore (15:30 - 18:00): Mengawasi proses bongkar muat peti kemas dan mengarahkan teknisi mesin memeriksa oli kapal.
  - Malam (19:30 - 21:30): Mengevaluasi buku harian kapal (logbook) dan berkoordinasi dengan otoritas Syahbandar.
- **Kesesuaian Usia**: Dewasa matang (45 tahun).
- **Relasi Utama**: Bekerja sama erat dengan Laksamana Bayu di otoritas pelabuhan; membimbing teknisi magang Dimas dalam perawatan mesin tempel kapal; membawa kiriman dagang Pak Damar.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Mesin kembar diesel kapal ini menghasilkan tenaga enam ratus tenaga kuda. Namun di tengah samudra lepas, yang menentukan kita sampai tujuan dengan selamat adalah perhitungan kompas, penghormatan pada arus, dan kedisiplinan awak anjungan."
  2. _Batasan Pribadi_: "Jangan pernah meminta saya menambah satu kuintal muatan lagi ke atas geladak ini. Garis batas muat lambung kapal sudah sejajar dengan permukaan air; keselamatan pelayaran adalah hukum mutlak yang tidak bisa ditawar."
  3. _Kedekatan Emosional_: "Sebagai nakhoda, saya terbiasa memikul tanggung jawab sendirian tanpa menunjukkan keraguan pada awak kapal. Tapi kemampuanmu membaca ketegangan di wajah saya dan menawarkan bantuan tanpa banyak bertanya... itu kualitas seorang perwira laut sejati."

#### 20. Nyai Bahari

- **ID Database**: `nyai_bahari`
- **Nama Tampilan**: Nyai Bahari
- **Kawasan**: Pesisir (Lauh Than)
- **Peran & Profesi Realistis**: Tokoh Kasepuhan Adat Pesisir, Pelestari Kearifan Maritim Tradisional & Pengrajin Tenun Serat Laut.
- **Kepribadian**: Berwibawa tinggi, bertutur kata anggun dan puitis, penjaga nilai-nilai luhur keharmonisan manusia dengan samudra.
- **Tipe Hubungan**: Romansa (Opsional Dewasa Dewasa) / Teman.
- **Batasan Pribadi**: Menolak eksploitasi berlebihan terhadap sumber daya laut; menentang pencemaran pesisir oleh limbah industri kota; mengharuskan sikap santun dan adab luhur bagi siapa pun yang memasuki kampung adat pesisir.
- **Rutinitas Harian**:
  - Pagi (06:30 - 09:30): Menerima sesepuh nelayan untuk membicarakan kalender musim penangkapan ikan di balai adat.
  - Siang (11:00 - 14:00): Menenun kain adat bermotif gelombang laut dan mengeringkan garam kristal pesisir tradisional.
  - Sore (15:30 - 17:30): Berjalan menyusuri pantai memantau kebersihan muara sungai bersama para pemuda.
  - Malam (19:00 - 21:00): Mengajarkan tembang-tembang kidung pelaut kuno kepada anak-anak pesisir di serambi rumah adatnya.
- **Kesesuaian Usia**: Paruh baya terhormat (52 tahun).
- **Relasi Utama**: Penasihat spiritual dan moral bagi komunitas nelayan Lauh Than; sangat dihormati oleh Laksamana Bayu dan Kapten Reza; sahabat berbincang bagi Syeikh Malik di pegunungan.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Laut ini adalah cermin hidup kita. Jika kita memperlakukannya dengan rasa hormat dan menjaga kebersihannya, ia akan memberi makan anak cucu kita dari generasi ke generasi."
  2. _Batasan Pribadi_: "Jangan bawa kesombongan kota dan uangmu ke pantai adat ini untuk membeli tanah sempadan yang disakralkan warga. Laut ini milik bersama untuk dijaga kelestariannya, bukan komoditas untuk dirusak demi keuntungan segelintir orang."
  3. _Kedekatan Emosional_: "Banyak orang memandangku dengan rasa segan yang berlebihan dan menjaga jarak. Namun caramu mendengarkan petuah kuno ini dengan tatapan mata yang tulus dan bersahaja... membuatku merasa dihargai sebagai manusia seutuhnya."

#### 21. Doro

- **ID Database**: `doro_penyelam`
- **Nama Tampilan**: Doro
- **Kawasan**: Pesisir (Lauh Than)
- **Peran & Profesi Realistis**: Teknisi Penyelaman Komersial Bawah Air, Perawat Pondasi Dermaga & Konservator Terumbu Buatan.
- **Kepribadian**: Bertubuh kekar, tenang dalam situasi krisis bawah air, sangat bertanggung jawab, berhati lembut terhadap alam.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Patuh mutlak pada tabel batas dekompresi penyelaman; menolak menyelam tanpa didampingi rekan selam (buddy system); menolak penggunaan peralatan selam yang tidak terkalibrasi resmi.
- **Rutinitas Harian**:
  - Pagi (07:00 - 11:00): Menyelam memeriksa korosi tiang pancang dermaga dan mengelas sambungan baja di bawah air.
  - Siang (12:30 - 14:30): Menata struktur terumbu karang buatan (biorock) di area konservasi teluk dangkal.
  - Sore (15:00 - 17:30): Merawat kompresor udara selam, mencatat profil penyelaman di buku log, dan membilas pakaian selam.
  - Malam (19:00 - 21:00): Melakukan latihan kebugaran fisik dan menikmati kopi hitam bersama Tari dan Dimas.
- **Kesesuaian Usia**: Dewasa (34 tahun).
- **Relasi Utama**: Rekan satu tim penyelaman dengan Tari; berkoordinasi dengan Laksamana Bayu untuk pemeliharaan alur pelabuhan; berkolaborasi dengan Dara Rimba dalam perlindungan biota pesisir.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Tekanan hidrostatis di kedalaman dua puluh meter menuntut pikiran yang tenang dan napas yang teratur. Sedikit saja panik timbul, konsumsi oksigen akan melonjak drastis."
  2. _Batasan Pribadi_: "Saya tidak peduli seberapa mendesaknya perbaikan baling-baling kapal itu; waktu penyelaman harian saya sudah mencapai batas aman nitrogen tubuh. Kita lanjutkan penyelaman besok pagi setelah tubuh saya terbebas dari risiko dekompresi."
  3. _Kedekatan Emosional_: "Di bawah laut yang gelap dan sunyi, nyawa kita berada di tangan orang yang menjaga tali tambat di permukaan. Melihat caramu berjaga di atas perahu tanpa melepaskan pandangan dari gelembung udaraku, aku tahu aku bisa mempercayakan hidupku padamu."

#### 22. Mbok Darmi

- **ID Database**: `mbok_darmi`
- **Nama Tampilan**: Mbok Darmi
- **Kawasan**: Pesisir (Lauh Than)
- **Peran & Profesi Realistis**: Pemilik & Pengelola Warung Makan Ikan Bakar Tradisional Dermaga Nelayan.
- **Kepribadian**: Hangat, ramah, suka bercanda gurau, murah senyum, masakannya menjadi pelipur lara warga dermaga.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menolak pelanggan yang berbuat onar, meminum minuman keras, atau melecehkan ketertiban warung; tidak suka pembeli yang meremehkan pekerjaan nelayan; menuntut pembayaran tunai tertib.
- **Rutinitas Harian**:
  - Pagi (05:30 - 08:30): Belanja ikan segar langsung di bibir pantai dari perahu Mang Ujang dan menyiapkan bumbu rempah bakar.
  - Siang (10:30 - 15:00): Membakar ikan kakap, baronang, dan cumi-cumi serta melayani makan siang para pekerja dermaga.
  - Sore (16:00 - 18:30): Menyajikan kelapa muda dan gorengan hangat untuk wisatawan dan warga yang menikmati senja.
  - Malam (19:00 - 21:30): Membersihkan meja piring warung dan berbincang hangat dengan para nelayan ronda laut.
- **Kesesuaian Usia**: Paruh baya bersahaja (54 tahun).
- **Relasi Utama**: Pembeli setia hasil tangkapan Mang Ujang dan Tari; tempat berkumpul santai bagi Dimas, Doro, dan Reza; sering bertukar resep bumbu dengan Mbak Siti di Sukamaju.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Kunci ikan bakar sedap itu ada pada kesegaran ikannya dan bara tempurung kelapa yang menyala rata. Sambal dabu-dabu ini diracik dari cabai rawit pedas asli dan perasan jeruk limau segar!"
  2. _Batasan Pribadi_: "Heh, anak muda! Kalau mau mabuk-mabukan atau bikin ribut, angkat kaki dari warungku sekarang juga! Di sini tempat orang mencari nafkah halal dan makan dengan tenang sehabis capek memeras keringat di laut."
  3. _Kedekatan Emosional_: "Melihat caramu menghabiskan sepiring nasi hangat dan ikan bakar ini dengan lahap membuat lelah di tanganku hilang seketika. Bagi orang tua seperti Mbok, melihat anak muda seperti kamu makan kenyang dan tersenyum tulus itu kebahagiaan terbesar."

#### 23. Laksamana Bayu

- **ID Database**: `laksamana_bayu`
- **Nama Tampilan**: Laksamana Bayu
- **Kawasan**: Pesisir (Lauh Than)
- **Peran & Profesi Realistis**: Kepala Otoritas Syahbandar & Koordinator Keselamatan Operasional Pelabuhan Pesisir.
- **Kepribadian**: Berwibawa tinggi, bertindak cepat dan tegas, disiplin militer matang, berdedikasi menjaga kedaulatan dan ketertiban perairan.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Nol kompromi terhadap penyelundupan barang tanpa dokumen karantina resmi; menolak segala bentuk uang pelicin perizinan sandar; menegakkan aturan keselamatan pelabuhan tanpa pandang bulu.
- **Rutinitas Harian**:
  - Pagi (07:00 - 10:00): Memimpin apel kesiapsiagaan patroli syahbandar dan memeriksa kelancaran arus alur pelayaran.
  - Siang (11:00 - 14:30): Menginspeksi kelaikan fasilitas dermaga bongkar muat dan berkoordinasi dengan Kapten Reza.
  - Sore (15:00 - 17:30): Meninjau kesiapan armada kapal patroli cepat dan memantau menara suar pemandu navigasi.
  - Malam (19:00 - 21:00): Memeriksa laporan keamanan pos terpadu pelabuhan bersama Bripka Agus via sambungan radio.
- **Kesesuaian Usia**: Dewasa senior matang (50 tahun).
- **Relasi Utama**: Berkoordinasi taktis keamanan maritim dengan Bripka Agus di kepolisian dan Mayor Lucy di tanggap darurat; mengawasi perizinan kapal Kapten Reza; menjaga kelestarian kawasan adat Nyai Bahari.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Pelabuhan ini adalah urat nadi perekonomian yang menghubungkan desa pesisir dengan kota besar. Setiap perahu yang masuk dan keluar dermaga wajib mematuhi zonasi alur laut agar tidak terjadi tabrakan navigasi."
  2. _Batasan Pribadi_: "Jangan mencoba meletakkan amplop tebal ini di atas meja dinas saya. Selama saya mengemban amanah di pos syahbandar ini, hukum perairan ditegakkan lurus tanpa kompromi rupiah!"
  3. _Kedekatan Emosional_: "Menjadi pimpinan operasional di perairan terbuka sering kali menempatkan saya pada posisi yang sepi dan harus selalu curiga pada risiko. Sikapmu yang berintegritas dan mau memahami beratnya menjaga keselamatan perairan ini sungguh melegakan hati seorang prajurit tua."

#### 24. Dimas

- **ID Database**: `dimas`
- **Nama Tampilan**: Dimas
- **Kawasan**: Pesisir (Lauh Than)
- **Peran & Profesi Realistis**: Calon Teknisi Perawatan Mesin Tempel Kapal & Mekanik Magang Bengkel Maritim Pesisir (NPC Baru).
- **Kepribadian**: Humoris, mudah akrab, agak canggung dan kurang percaya diri pada awalnya, namun sangat tekun belajar jika diberi arahan.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: **NPC BARU**: Sangat sensitif jika kemampuannya diremehkan sebagai anak magang yang tidak berguna; menolak mencuri suku cadang bengkel; membutuhkan dorongan semangat moral saat melakukan perbaikan rumit.
- **Rutinitas Harian**:
  - Pagi (06:30 - 10:30): Membantu membongkar karburator mesin tempel perahu nelayan, membersihkan kerak busi, dan mengganti oli gardan.
  - Siang (11:30 - 14:00): Mempelajari skema kelistrikan motor kapal dari buku manual tua di bawah bimbingan Kapten Reza dan Tari.
  - Sore (14:30 - 17:30): Menguji coba putaran baling-baling mesin di bak air uji bengkel dan mengencangkan baut sasis perahu.
  - Malam (19:00 - 21:00): Nongkrong di warung Mbok Darmi, menikmati es teh sambil mendengarkan pengalaman melaut para sesepuh.
- **Kesesuaian Usia**: Dewasa muda (20 tahun).
- **Relasi Utama**: Murid magang binaan Mang Ujang dan Kapten Reza; kawan akrab sebaya Tari; bertukar pengalaman teknis onderdil dengan Asep di pangkalan kota.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Tuh kan, benar dugaanku! Mesin tempel dua tak ini brebet karena spuyer bahan bakarnya tersumbat butiran garam laut. Setelah kusemprot pembersih karburator, tarikan gasnya langsung responsif lagi!"
  2. _Batasan Pribadi_: "Tolong jangan menertawakanku hanya karena tanganku gemetar saat menyetel celah platina tadi. Aku memang masih magang dan belajar, tapi aku tidak pernah asal-asalan memasang baut pengaman mesin!"
  3. _Kedekatan Emosional_: "Biasanya para nelayan tua di dermaga ini selalu menganggapku bocah ingusan yang cuma bikin repot. Tapi kamu mau berdiri di sampingku, memegangkan senter, dan menyemangatiku sampai mesin perahu ini menyala kembali. Terima kasih banyak, Kawan!"

---

### 4.3 Wilayah Kota Pratama (16 NPC)

#### 25. Shino Hoshino

- **ID Database**: `shino_hoshino`
- **Nama Tampilan**: Shino Hoshino
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Perancang Busana Modern, Penata Gaya Kreatif & Barista Kafe Trendi Kota Pratama.
- **Kepribadian**: Ceria, ekspresif, modis, manja namun berwawasan bisnis modern tajam, sangat mencintai racikan kopi espresso.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: Menghargai gaya hidup perkotaan yang dinamis; tidak suka dipaksa hidup lambat tanpa ambisi; sangat menentang pembajakan desain busana orisinal; menuntut kebersihan ruang kerja studio kafenya.
- **Rutinitas Harian**:
  - Pagi (08:30 - 11:30): Meracik menu kopi spesial di kafe modern dan menyapa pelanggan kreatif kota.
  - Siang (12:30 - 15:30): Mengerjakan pola jahitan busana modern berpadu motif tenun di studio desain lantai dua.
  - Sore (16:00 - 18:30): Memilih bahan kain tekstil di pasar modern atau bertemu klien pemotretan busana.
  - Malam (19:30 - 22:00): Berbincang santai di kafe Laras sambil mencicipi kopi seduh manual bersama kawan-kawan kota.
- **Kesesuaian Usia**: Dewasa muda (22 tahun).
- **Relasi Utama**: Sepupu dari Naura di Sukamaju; sahabat akrab pemilik kafe Laras; langganan bensin di SPBU Asep; bermitra peragaan busana dengan Mbak Rini.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Espresso single-origin ini punya notes citrus dan karamel yang lembut. Kalau dipadukan dengan desain kemeja berkerah terbuka ini, aura percaya dirimu di tengah rapat kota langsung terpancar sempurna!"
  2. _Batasan Pribadi_: "Aku sayang sekali dengan sepupuku Naura dan suasana tenang desa Sukamaju. Tapi tolong jangan menuntutku untuk meninggalkan mimpiku di kota dan menetap di desa; duniaku ada di panggung kreativitas modern ini."
  3. _Kedekatan Emosional_: "Di balik keceriaanku dan pakaian modis yang kupakai setiap hari, banyak orang mengira hidupku serba gampang. Hanya kamu yang mengerti betapa kerasnya aku begadang memotong pola kain dan meracik kopi demi membuktikan kemampuanku sendiri."

#### 26. Pak Damar

- **ID Database**: `pak_damar`
- **Nama Tampilan**: Pak Damar
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Saudagar Komoditas Antarwilayah, Pengelola Truk Distribusi Hasil Bumi Desa-Kota.
- **Kepribadian**: Supel, pandai membaca tren pasar, ramah, perhitungan matang soal logistik, menjunjung tinggi kesepakatan dagang.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menolak spekulasi penimbunan bahan pangan demi mempermainkan harga pasar; menjaga batas keuntungan wajar yang tidak mencekik petani produsen; menuntut ketepatan waktu pengiriman barang.
- **Rutinitas Harian**:
  - Pagi (05:00 - 08:30): Memantau harga komoditas di pasar induk perkotaan dan memeriksa muatan truk pasokan dari desa.
  - Siang (10:00 - 14:00): Berkeliling menemui pedagang grosir, pemilik restoran, dan koperasi untuk mendistribusikan sayur segar.
  - Sore (15:00 - 18:00): Bertemu dengan pengelola koperasi perkebunan Mira dan pangkalan Gaston untuk kontrak muatan balik.
  - Malam (19:00 - 21:00): Menginap di pangkalan ekspedisi terminal atau menghitung neraca margin laba transportasi.
- **Kesesuaian Usia**: Paruh baya matang (49 tahun).
- **Relasi Utama**: Penghubung ekonomi vital yang mengangkut panen Ningsih dan Mira ke pasar kota; mitra bisnis Bagas dan Gaston; sering berkoordinasi arus kargo dengan Raden di terminal.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Perdagangan yang sehat itu bukan soal siapa yang memeras margin paling tebal, melainkan bagaimana sayur segar Ningsih dari desa bisa sampai di meja makan warga kota tepat waktu dengan harga yang adil bagi kedua pihak."
  2. _Batasan Pribadi_: "Jangan tawarkan saya menimbun beras atau cabai di gudang ini saat musim paceklik tiba. Keuntungan berlipat di atas penderitaan perut orang lapar adalah uang haram yang tidak akan pernah saya sentuh."
  3. _Kedekatan Emosional_: "Saya sudah melintasi ribuan kilometer jalan berliku antara bukit dan kota, bertemu ratusan pedagang yang bermuka dua. Sikapmu yang jujur apa adanya dalam berniaga membuat saya selalu rindu singgah dan bertukar kabar denganmu."

#### 27. Pak Anif

- **ID Database**: `pak_anif`
- **Nama Tampilan**: Pak Anif
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Pejabat Pelaksana Kantor Administrasi Pajak Daerah & Pengelolaan Aset Publik Kota.
- **Kepribadian**: Ketus di awal, kaku memegang regulasi tertulis, rapi dalam pemberkasan, berintegritas tanpa cela, penyabar setelah dipahami.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Nol kompromi terhadap pungutan liar atau jalan pintas uang pelicin; menolak memproses formulir yang tidak lengkap persyaratannya; memisahkan hubungan personal dari prosedur resmi dinas perpajakan.
- **Rutinitas Harian**:
  - Pagi (07:45 - 11:30): Melayani wajib pajak di loket pelayanan terpadu kantor dinas dan memverifikasi berkas perizinan usaha.
  - Siang (12:30 - 14:30): Mengaudit buku laporan pembukuan retribusi daerah dan memeriksa keabsahan stempel dokumen.
  - Sore (15:00 - 17:00): Mengarsipkan berkas pajak secara digital dan memastikan tidak ada denda salah hitung bagi warga.
  - Malam (18:30 - 20:00): Berjalan kaki pulang ke rumah dinasnya dan menikmati ketenangan di ruang kerja pribadinya.
- **Kesesuaian Usia**: Dewasa matang senior (51 tahun).
- **Relasi Utama**: Staf administrasi langsung di bawah arahan Bupati Rahmat; berkoordinasi regulasi retribusi desa dengan Pak Kades Tirto; rekan minum teh di dekat kantor bersama Bripka Agus.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Nomor Pokok Wajib Pajak daerah Anda sudah terverifikasi dengan benar. Pastikan laporan omzet kuartal ini dilampiri kuitansi sah agar tidak timbul selisih perhitungan saat audit BPK."
  2. _Batasan Pribadi_: "Tarik kembali tangan Anda yang menyelipkan amplop di bawah map berkas ini! Pelayanan administrasi publik ini berlandaskan undang-undang resmi negara. Sekali lagi Anda mencoba menyuap petugas, berkas izin usaha Anda saya tolak selamanya."
  3. _Kedekatan Emosional_: "Banyak orang mengeluh dan memusuhi saya di loket karena saya menolak kompromi satu milimeter pun dari aturan. Hanya Anda yang mau mendengarkan penjelasan saya dengan kepala dingin dan melengkapi dokumen dengan tertib. Saya sangat mengapresiasi integritas Anda."

#### 28. Mbak Rini

- **ID Database**: `mbak_rini`
- **Nama Tampilan**: Mbak Rini
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Pengelola Balai Lelang Resmi, Kurator Barang Antik Bersejarah & Pengusaha Galeri Seni Kriya.
- **Kepribadian**: Elegan, tajir, teliti menguji keaslian material berharga, berwawasan luas soal sejarah benda, cermat berhitung.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: Menolak keras memperjualbelikan cagar budaya curian atau artefak terlarang; memisahkan urusan bisnis bernilai miliaran dari hubungan asmara; menuntut etika kesantunan dalam ruang galeri lelangnya.
- **Rutinitas Harian**:
  - Pagi (09:00 - 12:00): Mengamati benda antik menggunakan kaca pembesar dan spektrometer logam di ruang kurasi tertutup.
  - Siang (13:00 - 16:00): Memimpin sesi lelang resmi lukisan, keramik dinasti kuno, dan kriya permata untuk kolektor kota.
  - Sore (16:30 - 18:30): Menerima pendaftaran benda lelang baru dari mitra daerah seperti Luna, Gaston, dan Elsa Frost.
  - Malam (19:30 - 21:30): Menghadiri jamuan peresmian pameran budaya bersama para pemangku kebijakan daerah.
- **Kesesuaian Usia**: Dewasa mandiri (33 tahun).
- **Relasi Utama**: Menilai keaslian barang kuno temuan Gaston; bermitra dengan Shino dalam pameran mode klasik; pelanggan khusus karya kaca dingin Elsa Frost; penasihat nilai komoditas bagi Pak Damar.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Perhatikan patina pada permukaan guci keramik seladon abad ketujuh belas ini. Pola retakan alaminya tidak bisa dipalsukan oleh teknik pemanasan oven kimiawi zaman sekarang."
  2. _Batasan Pribadi_: "Galeri lelang saya memegang reputasi internasional selama belasan tahun. Jika Anda membawa permata atau emas tanpa sertifikat asal-usul yang jelas, silakan keluar dari pintu depan sekarang juga."
  3. _Kedekatan Emosional_: "Dunia bisnis lelang ini penuh dengan orang-orang yang hanya menilai segala sesuatu dari label harga dan gengsi pamer kekayaan. Bersamamu, aku merasa bisa membicarakan keindahan sebuah benda seni tanpa harus mengaitkannya dengan uang."

#### 29. Suster Maya

- **ID Database**: `suster_maya`
- **Nama Tampilan**: Suster Maya
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Perawat Senior Kepala Ruang Rawat Inap & Unit Perawatan Intensif RSUD Kota Pratama.
- **Kepribadian**: Berdisiplin ketat, cekatan, tampak galak dan dingin di luar, namun menyimpan rasa kepedulian mendalam terhadap keselamatan pasien.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: Nol toleransi terhadap pelanggaran jam besuk rumah sakit; menolak siapa pun yang masuk ke ruang isolasi tanpa sterilisasi; sangat marah jika instruksi infus atau obat diabaikan; menjaga jarak profesional.
- **Rutinitas Harian**:
  - Pagi (06:30 - 11:30): Memimpin operan jaga perawat (handover shift), membagikan obat injeksi, dan memeriksa tanda vital pasien rawat inap.
  - Siang (12:00 - 15:30): Mendampingi visitasi dokter spesialis, mengganti balutan luka pascaoperasi, dan menata rekam medis.
  - Sore (16:00 - 18:30): Memeriksa kebersihan ruang rawat, mengontrol suplai tabung oksigen, dan menegakkan jam kunjung keluarga.
  - Malam (19:30 - 21:30): Menyelesaikan administrasi logistik farmasi dan beristirahat sejenak di ruang perawat jaga.
- **Kesesuaian Usia**: Dewasa (29 tahun).
- **Relasi Utama**: Mitra kerja terdekat Dokter Wira di rumah sakit kota; mengoordinasikan rujukan pasien gawat darurat dari Bidan Sari di Sukamaju; sahabat mengobrol bagi Laras sehabis dinas malam.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Infus ringer laktat pasien kamar 302 harus diatur tepat dua puluh tetes per menit. Jangan sampai terlambat mengganti kantong sebelum udara masuk ke selang jarum."
  2. _Batasan Pribadi_: "Jam besuk siang sudah berakhir tepat pukul dua siang. Tidak peduli Anda kerabat dekat pejabat atau siapa pun, pasien butuh istirahat total untuk memulihkan imunitas tubuhnya. Silakan tunggu di luar."
  3. _Kedekatan Emosional_: "Di rumah sakit ini, tugasku adalah memastikan orang lain tetap hidup sampai aku sering lupa merawat diriku sendiri. Terima kasih sudah mengantarkan kotak bekal hangat ini dan mengingatkanku untuk makan sebelum melanjutkan dinas malam."

#### 30. Laras

- **ID Database**: `laras`
- **Nama Tampilan**: Laras
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Pemilik, Pengelola & Barista Kafe Tenang 'Sudut Kota' Pratama.
- **Kepribadian**: Tenang, menyejukkan, bersuara lembut, pendengar yang luar biasa bagi para pekerja kota yang lelah, menjaga harmoni.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: Menjaga kafenya tetap menjadi tempat perlindungan yang tenang (bebas dari keributan politik atau pertengkaran kasar); menolak pelanggan yang memaksakan musik bising; membatasi ruang pribadinya di luar kafe.
- **Rutinitas Harian**:
  - Pagi (08:00 - 11:00): Membuka pintu kafe, menyalakan pemutar piringan hitam beraliran jazz lembut, dan memanggang roti kayu manis.
  - Siang (11:30 - 15:00): Menyeduh kopi tetes manual (V60), menyajikan teh bunga kamomil, dan mendengarkan obrolan santai pelanggan.
  - Sore (15:30 - 18:30): Merawat tanaman hias di sudut kafe dan menyiapkan ruang baca pojok untuk pengunjung seperti Wulan.
  - Malam (19:00 - 22:00): Menemani pekerja kota yang menikmati secangkir cokelat hangat sehabis lembur hingga waktu tutup kafe.
- **Kesesuaian Usia**: Dewasa (27 tahun).
- **Relasi Utama**: Sahabat akrab Shino Hoshino; tempat persinggahan pelepas lelah bagi Dokter Wira dan Suster Maya; ruang membaca favorit pustakawati Wulan; rekan dialog ramah bagi Nadia.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Biarkan air seduhan bersuhu sembilan puluh derajat ini menetes perlahan mengekstraksi bubuk kopi Flores ini. Kopi yang nikmat tidak bisa dipaksa terburu-buru, sama seperti menenangkan pikiran yang penat."
  2. _Batasan Pribadi_: "Kafe kecil ini saya bangun sebagai ruang jeda bagi siapa pun yang ingin melepas beban berat hiruk-pikuk kota. Jika Anda berniat berteriak-teriak memperdebatkan urusan kantor di sini, mohon selesaikan di luar saja."
  3. _Kedekatan Emosional_: "Setiap hari ada puluhan orang yang datang ke kafe ini untuk menceritakan masalah mereka, dan aku terbiasa menjadi pendengar yang pasif. Tapi saat kamu duduk di seberang meja dan tulus bertanya bagaimana perasaanku hari ini... hatiku terasa begitu hangat."

#### 31. Wulan

- **ID Database**: `wulan`
- **Nama Tampilan**: Wulan
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Kepala Pustakawati & Pengarsip Manuskrip Perpustakaan Umum Daerah Kota Pratama.
- **Kepribadian**: Pemalu, kutu buku, tutur kata lembut dan tertata rapi, mudah tersipu jika diajak bicara novel roman, sangat mencintai buku.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: Menuntut keheningan mutlak di ruang baca perpustakaan; sangat marah bila ada halaman buku yang dilipat ujungnya atau dicoret pulpen; menolak kontak fisik yang mendadak karena sifat pemalunya.
- **Rutinitas Harian**:
  - Pagi (08:00 - 11:30): Menyortir buku pengembalian, mencatat katalog sistem desimal Dewey, dan mengelap debu rak buku sastra.
  - Siang (12:00 - 14:30): Membantu pelajar, mahasiswa vokasi, dan peneliti menemukan referensi buku sejarah daerah.
  - Sore (15:00 - 17:30): Merestorasi sampul buku tua yang robek dengan lem khusus bebas asam di ruang arsip.
  - Malam (18:30 - 20:30): Membaca novel sastra klasik di sudut kafe Laras sambil menikmati secangkir teh melati hangat.
- **Kesesuaian Usia**: Dewasa muda (24 tahun).
- **Relasi Utama**: Bekerja sama dengan Bu Ratna di Sukamaju dalam pengadaan buku ajar SD; bertukar referensi riset dengan Prof. Habibie; pelanggan setia kafe Laras.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Harap kecilkan volume suara, ya. Di lorong sejarah ini, kita sedang dikelilingi oleh ribuan pemikiran orang-orang hebat dari masa lalu yang terikat rapi dalam lembaran kertas berharga ini."
  2. _Batasan Pribadi_: "Tolong gunakan pembatas buku kain ini, jangan pernah melipat ujung halaman kertas buku langka ini! Kertas tua ini rapuh; lipatan kasar itu bisa mematahkan serat serat kertas dan merusak nilai arsipnya."
  3. _Kedekatan Emosional_: "S-sebenarnya... aku selalu canggung berbicara berhadapan dengan orang lain karena aku lebih terbiasa hidup di dalam dunia buku. Tapi saat kamu merekomendasikan novel kesukaanmu kemarin dan kita mendiskusikan bab akhirnya... aku merasa ada seseorang yang mengerti duniaku."

#### 32. Dokter Wira

- **ID Database**: `dokter_wira`
- **Nama Tampilan**: Dokter Wira
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Dokter Spesialis Penyakit Dalam & Konsultan Pelayanan Medis RSUD Kota Pratama.
- **Kepribadian**: Cerdas, berdedikasi luar biasa pada kesembuhan pasien, pendiam, sering kurang tidur karena jam kerja panjang, penuh rasa empati kemanusiaan.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menjaga ketat sumpah etika kedokteran; menolak intervensi keluarga pasien yang menuntut resep obat berbahaya tanpa indikasi klinis; berusaha menjaga batas istirahat di luar jam darurat rumah sakit.
- **Rutinitas Harian**:
  - Pagi (07:30 - 12:00): Pemeriksaan pasien poliklinik penyakit dalam dan konsultasi diagnosis lanjutan.
  - Siang (12:30 - 15:30): Memeriksa pasien bangsal gawat darurat dan memimpin diskusi kasus bersama dokter muda.
  - Sore (16:00 - 18:30): Menganalisis hasil laboratorium darah dan radiologi rontgen di ruang kerjanya.
  - Malam (19:30 - 21:30): Mengajar seminar daring kedokteran atau beristirahat memulihkan tenaga di kafe Laras.
- **Kesesuaian Usia**: Dewasa matang (37 tahun).
- **Relasi Utama**: Rekan sejawat Suster Maya di RSUD Kota Pratama; konsultan supervisi medis rujukan dari Bidan Sari di desa; mitra penanganan darurat bersama Mayor Lucy.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Hasil laboratorium darah ini menunjukkan kadar asam urat dan kolesterol Anda melampaui batas normal. Selain obat penurun lipid ini, kurangi konsumsi jeroan dan mulailah berjalan kaki tiga puluh menit setiap pagi."
  2. _Batasan Pribadi_: "Sebagai dokter, saya tidak akan pernah meresepkan antibiotik berdosis keras ini hanya untuk batuk pilek biasa akibat infeksi virus ringan. Resistensi bakteri adalah ancaman nyata bagi masa depan kesehatan masyarakat."
  3. _Kedekatan Emosional_: "Profesi ini sering membuat saya melihat batas tipis antara hidup dan mati, dan beban pikiran itu kadang terasa sangat berat saat malam tiba. Secangkir kopi hangat dan percakapan santaimu yang tidak membahas penyakit sama sekali ini benar-benar menyelamatkan kewarasanku."

#### 33. Bupati Rahmat

- **ID Database**: `bupati_rahmat`
- **Nama Tampilan**: Bupati Rahmat
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Kepala Daerah Kabupaten Pratama, Pengambil Kebijakan Pembangunan Wilayah.
- **Kepribadian**: Karismatik, komunikatif, visioner memajukan daerah, realistis menimbang neraca anggaran, terbuka terhadap kritik membangun.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menolak campur tangan kepentingan oligarki bisnis yang merusak lingkungan daerah; menjaga wibawa etika jabatan publik; tidak menyukai laporan asal bapak senang (ABS) dari bawahannya.
- **Rutinitas Harian**:
  - Pagi (08:00 - 11:30): Memimpin rapat koordinasi dinas daerah, menandatangani surat keputusan pembangunan, dan menyimak paparan Bappeda.
  - Siang (12:30 - 15:00): Meninjau proyek perbaikan jembatan penghubung desa-kota atau fasilitas layanan umum.
  - Sore (15:30 - 18:00): Bertemu dengan tokoh masyarakat adat, perwakilan serikat pekerja, dan delegasi pelaku usaha UMKM.
  - Malam (19:30 - 21:30): Membaca telaah kebijakan strategis daerah dan berkoordinasi darurat dengan Mayor Lucy dan Bripka Agus.
- **Kesesuaian Usia**: Paruh baya matang (53 tahun).
- **Relasi Utama**: Mitra dialog Pak Kades Tirto terkait anggaran dana desa; atasan administratif Pak Anif; pengarah komando tanggap darurat Mayor Lucy dan Bripka Agus.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Membangun kabupaten ini bukan cuma soal memadatkan aspal jalan di pusat kota. Jika jalan logistik dari kebun desa Sukamaju dan pelabuhan pesisir terhambat, denyut nadi perekonomian daerah kita akan lumpuh."
  2. _Batasan Pribadi_: "Jangan coba-coba memangkas alokasi dana bantuan sekolah dasar atau posyandu desa demi membangun monumen proyek mercusuar yang tidak ada manfaat langsungnya bagi rakyat banyak. Selama saya memimpin kabupaten ini, kesejahteraan warga adalah prioritas utama."
  3. _Kedekatan Emosional_: "Di kursi jabatan kepala daerah ini, semua orang yang datang menghadap selalu membawa kepentingan atau permintaan bantuan. Hanya kamu yang datang membawa data lapangan apa adanya dan tulus mengajak berdiskusi demi kemajuan bersama tanpa meminta imbalan proyek."

#### 34. Bripka Agus

- **ID Database**: `bripka_agus`
- **Nama Tampilan**: Bripka Agus
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Petugas Kepolisian Samapta Patroli Lingkungan & Bhabinkamtibmas Kota Pratama.
- **Kepribadian**: Santun, tegas, ramah menyapa warga di pos ronda, suka menyeruput kopi sambil mendengar keluhan keamanan lingkungan.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menegakkan hukum pidana tanpa pandang bulu; mengutamakan jalur mediasi kekeluargaan untuk perselisihan perdata kecil warga; menolak keras sogokan atau titipan kasus.
- **Rutinitas Harian**:
  - Pagi (07:00 - 10:30): Mengatur kelancaran lalu lintas di persimpangan padat jam masuk sekolah dan pasar kota.
  - Siang (11:30 - 14:30): Berkeliling dengan sepeda motor dinas patroli menyambangi pos satpam terminal, kantor bank, dan pertokoan.
  - Sore (15:30 - 18:00): Menengahi musyawarah warga terkait perselisihan batas pekarangan atau ketertiban lingkungan.
  - Malam (20:00 - 23:00): Melaksanakan patroli dialogis malam hari menyusuri lorong pemukiman demi mencegah aksi kriminal jalanan.
- **Kesesuaian Usia**: Dewasa matang (39 tahun).
- **Relasi Utama**: Berkoordinasi keamanan pos penjagaan bersama Pak Yanto dan Raden di terminal kargo; bersinergi penanganan krisis bersama Mayor Lucy dan Laksamana Bayu.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Patroli keliling ini bukan untuk menakut-nakuti warga, melainkan untuk memastikan anak-anak bisa pulang sekolah dengan aman dan para pedagang pasar bisa menghitung hasil jualannya tanpa waswas."
  2. _Batasan Pribadi_: "Helm dan kaca spion lengkap itu bukan buat polisi, tapi buat keselamatan kepala Anda sendiri di jalan raya! Simpan kembali dompet Anda; tanda tilang ini adalah pembelajaran agar Anda tertib berlalu lintas."
  3. _Kedekatan Emosional_: "Seragam cokelat ini sering membuat sebagian orang menjaga jarak dan merasa canggung saat berbicara denganku. Caramu mengajakku duduk makan gorengan bersama di pos jaga ini mengingatkanku bahwa di balik lencana tugas ini, aku adalah bagian dari warga."

#### 35. Pak Yanto

- **ID Database**: `pak_yanto`
- **Nama Tampilan**: Pak Yanto
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Petugas Keamanan (Satpam) Kompleks Perkantoran Pemerintah & Terminal Kota Pratama.
- **Kepribadian**: Loyal, taat aturan gerbang, ramah, gemar sepak bola dan mengobrol santai seputar hasil pertandingan liga.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Tegas menutup gerbang pada jam malam operasional gedung; menolak tamu yang tidak mau memakai kartu tanda pengenal pengunjung (visitor badge); tidak menyukai tamu yang bertindak arogan.
- **Rutinitas Harian**:
  - Pagi (06:30 - 11:30): Menjaga pos palang pintu gerbang utama, memeriksa bagasi kendaraan masuk, dan mengarahkan parkir dinas.
  - Siang (12:30 - 15:00): Mengawasi monitor CCTV ruang kontrol dan mencatat surat masuk kurir ekspedisi.
  - Sore (15:30 - 18:30): Membantu penyeberangan pegawai yang pulang kerja dan memeriksa kunci pintu kantor.
  - Malam (19:30 - 22:30): Mengitari koridor gedung dengan senter dinas untuk memastikan jendela dan saluran air aman.
- **Kesesuaian Usia**: Paruh baya bersahaja (47 tahun).
- **Relasi Utama**: Rekan kerja satu shift pengawasan gerbang bersama Raden di kawasan terminal kargo; kawan minum kopi bagi Bripka Agus saat patroli sambang.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Selamat siang! Mohon izin memeriksa bagasi belakang kendaraannya sebentar, Pak/Bu. Sesuai SOP pos, silakan isi buku tamu dan kenakan kartu tanda pengenal ini selama di lingkungan kantor."
  2. _Batasan Pribadi_: "Meskipun Anda kenal dekat dengan pejabat di lantai tiga, aturan pintu masuk tetap berlaku sama untuk semua orang. Tanpa surat izin resmi di luar jam kantor, pintu gerbang ini tidak boleh dibuka."
  3. _Kedekatan Emosional_: "Menjadi satpam jaga sering kali membuat kami merasa tidak terlihat, orang hanya lewat begitu saja tanpa menyapa. Kebaikanmu menyapa dan menanyakan kabar keluargaku di desa tadi membuat tugas jagaku hari ini terasa sangat berharga."

#### 36. Asep

- **ID Database**: `asep`
- **Nama Tampilan**: Asep
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Operator Pengisian Bahan Bakar SPBU Sentral & Teknisi Tune-Up Ringan Sepeda Motor.
- **Kepribadian**: Selo, santai, suka bersenandung lagu pop sunda sambil mengelap kaca mobil, paham seluk-beluk performa mesin.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Nol kompromi terhadap aturan mematikan rokok dan ponsel saat pengisian bensin; tidak suka diganggu saat sedang melakukan penyetelan karburator atau injeksi mesin yang butuh presisi.
- **Rutinitas Harian**:
  - Pagi (07:00 - 11:30): Melayani antrean pengisian bensin kendaraan di pompa pulau satu SPBU kota.
  - Siang (12:30 - 15:00): Membantu pelanggan di sudut bengkel cepat SPBU memeriksa tekanan angin ban, mengganti busi, dan menguras oli.
  - Sore (15:30 - 18:00): Memeriksa stok cadangan tangki pendam bahan bakar bersama petugas truk tangki Pertamina.
  - Malam (19:00 - 21:00): Bersantai di pangkalan ojek dekat SPBU sambil bermain gitar akustik dan mengobrol bersama kawan-kawan.
- **Kesesuaian Usia**: Dewasa muda (25 tahun).
- **Relasi Utama**: Sering memasok pelumas dan filter cadangan ke bengkel Bagas di desa; rekan bertegur sapa harian dengan Shino dan Raden di jalur terminal; sahabat akrab Dimas.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Mulai dari nol ya, Kang! Wah, suara klep motornya agak berisik sedikit nih, sepertinya olinya sudah mengering minta diganti pelumas baru biar tarikan pistonnya enteng lagi."
  2. _Batasan Pribadi_: "Eits, punten pisan! Matikan dulu rokok yang menyala itu sebelum masuk ke area dispenser bensin ini! Uap bahan bakar ini gampang tersulut api; kalau SPBU ini terbakar, bisa celaka sekeliling terminal."
  3. _Kedekatan Emosional_: "Banyak pengendara mobil mewah yang menganggap operator pompa bensin cuma tukang pencet nosel doang. Tapi kamu mau mendengarkan lagu gitarku dan menghargai saran teknis mesin dariku. Kamu kawan yang asyik banget!"

#### 37. Prof. Habibie

- **ID Database**: `prof_habibie`
- **Nama Tampilan**: Prof. Habibie
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Direktur Akademik Balai Pelatihan Vokasi Teknik Manufaktur & Konsultan Litbang Industri Daerah.
- **Kepribadian**: Perfeksionis, bertutur kata ilmiah presisi, menuntut kedisiplinan tinggi, tidak menyukai jalan pintas tanpa dasar perhitungan matang.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Nol toleransi terhadap plagiarisme data atau rekayasa laporan hasil uji lab teknis; menolak meluluskan peserta vokasi yang malas dan tidak menguasai keterampilan mesin; sangat menghargai pembuktian empiris.
- **Rutinitas Harian**:
  - Pagi (08:00 - 11:30): Membimbing praktik permesinan bubut presisi dan kalibrasi mikrometer sekrup di laboratorium vokasi.
  - Siang (12:30 - 15:00): Mengoreksi laporan desain manufaktur peserta pelatihan dan menguji prototipe pompa air tenaga surya.
  - Sore (15:30 - 18:00): Menulis modul pelatihan vokasi terapan untuk masyarakat perdesaan dan berdiskusi dengan Wulan di perpustakaan.
  - Malam (19:30 - 21:30): Menelaah jurnal ilmiah internasional di ruang riset pribadinya sambil menikmati teh hitam pekat.
- **Kesesuaian Usia**: Senior terpelajar (58 tahun).
- **Relasi Utama**: Pembimbing akademik bagi riset botani Embun Puri; mitra pengembangan modul literasi teknologi bersama Bu Ratna dan Wulan; penasihat teknis mesin bagi bengkel Bagas.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Toleransi kesalahan pada pembubutan poros as turbin ini adalah sepersepuluh milimeter. Di dunia rekayasa mesin, ketelitian mikro ini yang membedakan efisiensi daya optimal dari kegagalan material yang fatal."
  2. _Batasan Pribadi_: "Jangan tunjukkan grafik hasil pengujian yang dibuat-buat hanya agar terlihat bagus di atas kertas seminar! Kejujuran data adalah fondasi moral tertinggi seorang ilmuwan; jika rancangannya gagal, katakan gagal dan cari tahu penyebab fisiknya."
  3. _Kedekatan Emosional_: "Banyak murid muda yang lekas putus asa dan menganggap standar yang kuterapkan terlalu keras menekan mereka. Namun kegigihanmu mengulang pengukuran dari awal sampai mendapatkan hasil yang presisi membuktikan kamu memiliki karakter baja seorang insinyur sejati."

#### 38. Mayor Lucy

- **ID Database**: `mayor_lucy`
- **Nama Tampilan**: Mayor Lucy
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Koordinator Badan Penanggulangan Bencana & Tanggap Darurat Daerah (BPBD) Kota Pratama.
- **Kepribadian**: Berwibawa kepemimpinan kuat, berbicara lugas dan tegas, memiliki disiplin taktis tinggi, sangat protektif terhadap keselamatan anggotanya di lapangan.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Mengambil alih komando tunggal saat status evakuasi bencana aktif; menolak siapa pun yang menyebarkan berita panik hoaks di tengah warga; tidak mentolerir kelemahan rantai komando.
- **Rutinitas Harian**:
  - Pagi (07:00 - 09:30): Memimpin apel kesiapsiagaan personel SAR, memeriksa kelayakan perahu karet, tenda darurat, dan logistik obat.
  - Siang (11:00 - 14:00): Menggelar simulasi gladi evakuasi gempa dan banjir di sekolah dan pangkalan terminal kargo.
  - Sore (15:00 - 17:30): Menganalisis peta kerawanan longsor lereng bukit bersama Dara Rimba dan Gatot.
  - Malam (19:00 - 21:00): Memantau pusat kendali operasi (Pusdalops) radar cuaca hidrometeorologi daerah.
- **Kesesuaian Usia**: Dewasa matang (41 tahun).
- **Relasi Utama**: Berkoordinasi taktis penanganan darurat dengan Bupati Rahmat dan Bripka Agus; bersinergi keselamatan pelabuhan dengan Laksamana Bayu; mitra evaluasi keselamatan tambang bersama Gatot.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Dalam situasi tanggap darurat, waktu lima menit pertama menentukan ratusan nyawa. Pastikan seluruh radio komunikasi HT terhubung pada frekuensi taktis utama dan tim penyelamat sudah bergerak sesuai koordinat."
  2. _Batasan Pribadi_: "Ketika sirene bahaya berbunyi, tidak ada tempat untuk perdebatan ego pribadi di ruang pos komando ini! Seluruh instruksi evakuasi berjalan satu komando; yang membangkang dan membahayakan tim akan saya tarik dari garis depan."
  3. _Kedekatan Emosional_: "Orang-orang melihat seragam tempur dan wajah tegasku, mengira aku tidak pernah merasakan rasa cemas saat melepas anggota regu ke zona reruntuhan. Kehadiranmu yang tenang dan mau membantu menyiapkan dapur umum tanpa banyak mengeluh memberi kekuatan moril besar bagi kami."

#### 39. Raden

- **ID Database**: `gargoyle_malakor`
- **Nama Tampilan**: **Raden**
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Koordinator Keamanan Senior & Pengawas Pergudangan Terminal Logistik Kargo Kota Pratama.
- **Kepribadian**: Berbadan tegap tinggi, bersuara berat, hemat bicara, berwibawa adil, waspada terhadap potensi penyelundupan muatan ilegal.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: **STRICT DISAMBIGUATION (BUKAN BRAM!)**: Menjaga integritas segel kontainer kargo; nol toleransi terhadap pencurian barang muatan ekspedisi; menolak segala bentuk suap jalan tol/terminal; menjalankan aturan shift malam secara ketat. Karakter ini merupakan adaptasi realistis dari ID warisan `gargoyle_malakor` dan berbeda mutlak dari Bram (`raden_bram`) di hutan Dha Mhai.
- **Rutinitas Harian**:
  - Pagi (06:00 - 10:00): Mengawasi pergantian gerbang masuk truk kontainer logistik ekspedisi antardaerah.
  - Siang (11:30 - 14:30): Memeriksa keutuhan segel timah peti kemas dan surat jalan manifes kargo bersama Nadia.
  - Sore (15:00 - 18:00): Mengontrol keamanan lorong pergudangan barang pangkalan dan berkoordinasi dengan Pak Yanto.
  - Malam (20:00 - 02:00): Memimpin patroli malam area transit kargo gelap bersama anjing pelacak pangkalan.
- **Kesesuaian Usia**: Dewasa senior matang (46 tahun).
- **Relasi Utama**: Bekerja sama setiap hari dengan petugas loket informasi Nadia; mengawasi armada truk ekspedisi Pak Damar dan pengisian BBM Asep; berkoordinasi dengan Bripka Agus.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Setiap truk kontainer yang masuk ke terminal logistik ini wajib menunjukkan nomor seri segel manifes yang cocok dengan dokumen timbang. Keselamatan barang kiriman warga bergantung pada ketelitian pemeriksaan di gerbang kargo ini."
  2. _Batasan Pribadi_: "Jangan pernah berpikir untuk menyelundupkan kotak tanpa label resmi ini lewat pintu samping dermaga rel. Saya menjaga terminal ini selama dua dekade; tidak ada satu pun muatan ilegal yang lolos melewati pengawasanku."
  3. _Kedekatan Emosional_: "Perawakanku yang besar dan wajahku yang keras sering kali membuat orang-orang menyingkir ketakutan sebelum mengajakku bicara. Sikapmu yang tenang, ramah, dan mengajakku ngobrol sambil membagikan roti hangat di pos jaga ini membuatku merasa dihormati sebagai sesama manusia."

#### 40. Nadia

- **ID Database**: `nadia`
- **Nama Tampilan**: Nadia
- **Kawasan**: Kota Pratama
- **Peran & Profesi Realistis**: Petugas Loket Informasi Perjalanan, Tiket Antarmoda & Layanan Penumpang Terminal Kota Pratama (NPC Baru).
- **Kepribadian**: Cekatan, ramah, tutur kata jernih, sabar menghadapi penumpang yang bingung rute, memiliki impian melanjutkan pendidikan tinggi.
- **Tipe Hubungan**: Teman / Romansa (Opsional Dewasa) - **NPC BARU**.
- **Batasan Pribadi**: Menolak calo tiket liar di area terminal; sangat lelah jika jam istirahatnya dipotong terus-menerus; menghargai calon penumpang yang mengantre tertib sesuai nomor giliran.
- **Rutinitas Harian**:
  - Pagi (06:30 - 11:30): Melayani antrean pemesanan tiket bus antarkota, menjelaskan jadwal keberangkatan kapal pesisir, dan mengumumkan informasi peron.
  - Siang (12:30 - 15:00): Menangani klaim barang tertinggal di terminal dan membantu penumpang lansia menemukan jadwal rute transit.
  - Sore (15:30 - 18:30): Menginput rekonsiliasi data penjualan tiket harian pada sistem terminal terpadu.
  - Malam (19:30 - 21:30): Belajar membaca buku persiapan tes seleksi masuk perguruan tinggi di sudut kafe Laras atau perpustakaan kota.
- **Kesesuaian Usia**: Dewasa muda (21 tahun).
- **Relasi Utama**: Membantu perjalanan pertama pemain saat keluar dari Sukamaju menuju kota; rekan kerja operasional Raden dan Pak Yanto di terminal; sahabat mengobrol Laras dan Shino.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Selamat pagi! Jika Anda ingin menuju pelabuhan Lauh Than, bus ekspres nomor tiga akan berangkat dari peron empat sepuluh menit lagi. Tiket ini sudah termasuk asuransi perjalanan resmi."
  2. _Batasan Pribadi_: "Pak/Bu, tolong jangan menyerobot antrean orang lain yang sudah menunggu tertib di belakang garis kuning! Kita semua ingin segera sampai di tujuan, dan keadilan dimulai dari menghargai giliran orang lain."
  3. _Kedekatan Emosional_: "Seharian di loket ini aku menjawab pertanyaan ratusan orang yang terburu-buru mengejar perjalanan mereka tanpa ada yang peduli apakah aku sudah minum atau belum. Terima kasih banyak sudah membawakanku sebotol air dingin dan menyemangati impian kuliahku."

---

### 4.4 Wilayah Pegunungan / Khul'Khas (7 NPC)

#### 41. Syeikh Malik

- **ID Database**: `syeikh_malik`
- **Nama Tampilan**: Syeikh Malik
- **Kawasan**: Pegunungan (Khul'Khas)
- **Peran & Profesi Realistis**: Tetua Kasepuhan Budaya Dataran Tinggi, Pengarsip Silsilah Sejarah Pegunungan & Pembimbing Adat Luhur.
- **Kepribadian**: Teduh, bersuara dalam dan perlahan, tenang menghadapi pergantian zaman, sarat petuah kebajikan hidup bersahaja.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menolak komersialisasi situs cagar budaya leluhur pegunungan; menolak perilaku pongah wisatawan yang merusak kelestarian sumber mata air; sangat menghormati adab tata krama bertamu.
- **Rutinitas Harian**:
  - Pagi (05:30 - 08:30): Berjalan menyusuri kebun teh kabut dingin sambil memeriksa saluran air bersih mata air pegunungan.
  - Siang (10:30 - 13:30): Menerima kunjungan warga lereng di serambi surau kayu untuk menengahi urusan hak guna lahan rumput.
  - Sore (15:00 - 17:30): Membaca kitab naskah kuno catatan silsilah marga pegunungan dan merajut peci rotan halus.
  - Malam (18:30 - 20:30): Menyeduh teh herbal bersama putrinya Fatimah dan berbincang dengan tetua Lama Norbu.
- **Kesesuaian Usia**: Kakek sepuh terhormat (68 tahun).
- **Relasi Utama**: Ayah kandung dari Fatimah; kawan dialog reflektif bagi Lama Norbu; penasihat kearifan lereng bagi pemandu Boris; sahabat jarak jauh Nyai Bahari di pesisir.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Kabut tebal yang turun menyelimuti lembah ini bukan untuk menghalangi langkah kita, melainkan mengingatkan agar manusia berjalan lebih perlahan dan berhati-hati menjejak bumi."
  2. _Batasan Pribadi_: "Jangan mendirikan bangunan beton komersial di atas sempadan mata air suci lereng ini! Air bersih ini adalah anugerah bumi untuk seluruh makhluk hidup, bukan komoditas bisnis swasta yang bisa dimonopoli."
  3. _Kedekatan Emosional_: "Banyak orang mendaki puncak gunung ini hanya untuk memamerkan foto penaklukan ketinggian pada dunia. Namun kamu datang duduk bersila di tikar pandan ini dengan kerendahan hati untuk mendengarkan hikmah masa lalu. Pintu rumahku selalu terbuka untukmu, Anak Muda."

#### 42. Elsa Frost

- **ID Database**: `elsa_frost`
- **Nama Tampilan**: Elsa Frost
- **Kawasan**: Pegunungan (Khul'Khas)
- **Peran & Profesi Realistis**: Seniman Tiup Kaca Kristal Dingin, Pengrajin Dekorasi Mineral Kuarsa & Pemilik Studio Gelas Lereng.
- **Kepribadian**: Anggun, teliti, bersikap tenang, sangat fokus saat bekerja di depan tungku pemanas, menghargai keindahan bentuk bening.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: Menolak keras gangguan bicara atau suara gaduh saat sedang meniup kaca bersuhu ribuan derajat; menolak produksi kaca murahan tanpa uji ketahanan termal; menjaga batas jarak personal.
- **Rutinitas Harian**:
  - Pagi (07:30 - 11:30): Menyalakan tungku pelebur pasir silika dan meniup pipa baja membentuk vas kaca kristal es.
  - Siang (12:30 - 15:00): Memasukkan karya kaca ke dalam ruang anil pendinginan bertahap agar kaca tidak pecah akibat kejut termal.
  - Sore (15:30 - 18:00): Memoles permukaan kristal kuarsa bening dan menata pajangan studio seni bersama Luna atau Mbak Rini.
  - Malam (19:00 - 21:00): Menikmati teh kayu manis di kedai Fatimah sambil membuat sketsa desain ornamen beku esok hari.
- **Kesesuaian Usia**: Dewasa mandiri (28 tahun).
- **Relasi Utama**: Memasok perhiasan kristal kaca ke kios suvenir Luna di Sukamaju dan galeri lelang Mbak Rini di kota; bermitra dengan pandai besi Tarek untuk rangka dudukan logam; langganan teh Fatimah.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Kaca cair ini sangat sensitif terhadap tarikan napas kita. Sedikit saja embusan napasmu tidak beraturan melalui pipa tiup ini, gelembung udaranya akan menjadi asimetris dan kehilangan kejernihannya."
  2. _Batasan Pribadi_: "Tolong mundur tiga langkah di belakang garis aman lantai studio ini! Pipa tiup ini bersuhu seribu derajat Celsius; satu gerakan ceroboh bisa melukai kulitmu secara fatal."
  3. _Kedekatan Emosional_: "Banyak orang menganggap sifatku sedingin es di puncak gunung ini karena aku jarang tersenyum di hadapan orang asing. Namun kesabaranmu menungguku menyelesaikan proses pendinginan kaca ini tanpa mengeluh membuat hatiku luluh."

#### 43. Boris

- **ID Database**: `boris_es`
- **Nama Tampilan**: Boris
- **Kawasan**: Pegunungan (Khul'Khas)
- **Peran & Profesi Realistis**: Pemandu Senior Ekspedisi Pendakian, Koordinator SAR Lereng Terjal & Pengamat Tanda Cuaca Dingin.
- **Kepribadian**: Tangguh, berbadan tegap kekar, berhati-hati dalam kalkulasi medan curam, mengutamakan keselamatan tim di atas target puncak.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menolak memandu pendaki yang tidak disiplin memakai pakaian hangat standar, sepatu gunung, dan jas hujan; membatalkan pendakian jika badai es sudah mendekat tanpa negosiasi; tidak suka kepongahan fisik.
- **Rutinitas Harian**:
  - Pagi (05:30 - 09:30): Memeriksa kelayakan tali tambat karabiner, tongkat pendaki, dan pasak tenda dome di pos perizinan pendakian.
  - Siang (11:00 - 15:00): Memandu rombongan ekspedisi melintasi punggungan jurang batu andesit menuju shelter dataran tinggi.
  - Sore (15:30 - 18:00): Memeriksa kesiapan kayu bakar dan pasokan obat hipotermia di pos penyelamatan jalur barat.
  - Malam (19:00 - 21:30): Menikmati sup kentang daging hangat di kedai Fatimah sambil berkoordinasi rute dengan Raka.
- **Kesesuaian Usia**: Dewasa matang (38 tahun).
- **Relasi Utama**: Sahabat akrab pengelola penginapan Raka; berkoordinasi jalur lintas hutan dengan Pak Wojo di Dha Mhai; rekan tempa alat daki Tarek; langganan setia kedai teh Fatimah.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Suhu di pos empat sudah turun mendekati lima derajat Celsius menjelang senja. Pasang tali tenda ini kencang-kencang menahan angin lembah dan pastikan matras insulasi terpasang ganda sebelum kantong tidur digelar."
  2. _Batasan Pribadi_: "Saya tidak peduli seberapa mahalnya kamera atau tiket pendakianmu; jika kamu nekat naik menuju tebing puncak saat kabut es tebal ini turun, saya sendiri yang akan menyita ranselmu demi menyelamatkan nyawamu."
  3. _Kedekatan Emosional_: "Di medan gunung yang dingin dan ekstrem ini, kata-kata manis tidak ada artinya; yang terpenting adalah apakah rekan seperjalananmu bisa diandalkan saat kakimu terkilir di jurang. Melihat keteguhanmu memegang tali pengaman kemarin sore, aku bangga berjalan di sisimu."

#### 44. Fatimah

- **ID Database**: `fatimah_salju`
- **Nama Tampilan**: Fatimah
- **Kawasan**: Pegunungan (Khul'Khas)
- **Peran & Profesi Realistis**: Pemilik, Peramu & Pengelola Kedai Teh Rempah Hangat Lereng Kabut Khul'Khas.
- **Kepribadian**: Ramah, murah senyum, lembut, telaten menyeduh rempah penghangat tubuh, menjadi pelindung kehangatan bagi para pendaki.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: Menjaga kedai tehnya tetap bersih, sopan, dan terbebas dari alkohol atau keributan kasar; tidak suka bila ada yang mempermainkan adat kesantunan pegunungan; patuh dan berbakti kepada ayahnya Syeikh Malik.
- **Rutinitas Harian**:
  - Pagi (06:00 - 09:00): Merebus air mata air pegunungan di teko tembaga besar, menumbuk kapulaga, cengkeh, dan kayu manis.
  - Siang (11:00 - 14:30): Menyajikan teh kashmir rempah hangat, sup kacang merah, dan roti gandum bakar bagi para pendaki dan warga lereng.
  - Sore (15:00 - 18:00): Mengeringkan bunga kamomil dan daun mint lereng di atas para-para dapur kedai.
  - Malam (18:30 - 21:00): Menutup jendela kayu kedai dari hawa dingin malam dan berbincang hangat bersama Raka, Boris, dan ayahnya.
- **Kesesuaian Usia**: Dewasa muda (23 tahun).
- **Relasi Utama**: Putri dari Syeikh Malik; tempat rehat utama bagi penginapan Raka dan pemandu Boris; langganan cangkir kaca dingin Elsa Frost dan sendok tempa Tarek.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Pegang cangkir tembaga ini dengan kedua telapak tanganmu agar kehangatan rebusan teh jahe kayu manis ini meresap ke jemarimu yang kaku sehabis menembus angin kabut luar."
  2. _Batasan Pribadi_: "Kedai teh ini didirikan ayahku sebagai tempat persinggahan berteduh yang damai bagi siapa pun yang lelah. Jangan bawa minuman keras beralkohol atau obrolan tak senonoh ke dalam ruangan hangat ini."
  3. _Kedekatan Emosional_: "Setiap hari ada banyak orang singgah ke kedai ini hanya untuk menghangatkan badan sebentar lalu bergegas pergi begitu badai reda. Tapi kamu mau duduk menemaniku meracik rempah dan menatap kabut senja bersama... kehangatan itu tinggal di hatiku."

#### 45. Tarek

- **ID Database**: `pandai_es_tarek`
- **Nama Tampilan**: Tarek
- **Kawasan**: Pegunungan (Khul'Khas)
- **Peran & Profesi Realistis**: Pandai Besi Logam Karbon Dingin, Pembuat Perkakas Pendaki & Pengrajin Mata Kapak Tahan Beku.
- **Kepribadian**: Sangat pendiam, hemat bicara, berotot liat, sangat teliti menakar kekerasan baja, berdedikasi tinggi pada kekuatan alat.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menolak menggunakan bijih besi campuran berkualitas rendah; tidak mau diganggu saat proses sepuh air pendingin baja berlangsung; menolak memproduksi senjata tajam untuk tindak kekerasan.
- **Rutinitas Harian**:
  - Pagi (06:30 - 10:30): Membakar arang batu di paron tempa, memanaskan batangan baja karbon, dan menempa mata kapak es dengan palu berat.
  - Siang (11:30 - 14:30): Menempa pasak gunung (piton), karabiner baja tempa, dan mengasah mata pisau perambah semak.
  - Sore (15:00 - 17:30): Menyelaraskan proses pendinginan termal baja dan memasang gagang kayu ulin pada perkakas.
  - Malam (19:00 - 20:30): Beristirahat di serambi bengkelnya sambil membersihkan jelaga arang dan menikmati sup teh Fatimah.
- **Kesesuaian Usia**: Dewasa (35 tahun).
- **Relasi Utama**: Bertukar teknik sepuh logam dan suku cadang dengan Bagas di Sukamaju; membeli material plat baja dari Gaston; memasok perkakas keselamatan Boris; membuat bingkai logam untuk karya Elsa Frost.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Baja yang baik untuk daerah dingin harus ditempa pada suhu kuning merata lalu disepuh pada suhu air mineral pegunungan yang tepat agar tidak getas saat terbentur batu es beku."
  2. _Batasan Pribadi_: "Aku bekerja menempa perkakas untuk menolong orang memanjat tebing dan mencari kayu bakar di lereng. Jika kamu datang ke bengkelku meminta dibuatkan belati tersembunyi untuk melukai orang lain, keluar sekarang juga."
  3. _Kedekatan Emosional_: "Aku orang kasar yang tidak pandai merangkai kata-kata manis seperti orang kota. Namun kapak es tempaan khusus yang kubuatkan untukmu ini memiliki keseimbangan terbaik yang pernah kuhasilkan; rawatlah ini sebagai lambang persaudaraan kita."

#### 46. Lama Norbu

- **ID Database**: `lama_norbu`
- **Nama Tampilan**: Lama Norbu
- **Kawasan**: Pegunungan (Khul'Khas)
- **Peran & Profesi Realistis**: Tokoh Reflektif Meditasi Dataran Tinggi, Perawat Biara Pertapaan Batu & Pelestari Seni Thangka Kuno.
- **Kepribadian**: Sangat bijak, bertutur kata perlahan dengan jeda mendalam, memiliki ketenangan batin luar biasa, hidup dalam kesahajaan total.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menjaga kehormatan spiritual dan tradisi sakral biara pertapaan; menolak dokumentasi video atau pemotretan komersial di ruang meditasi; menuntut ketenangan pikiran tanpa kemelekatan materi.
- **Rutinitas Harian**:
  - Pagi (05:00 - 08:00): Duduk hening bermeditasi menyongsong fajar dingin dan menyalakan dupa cendana alami di selasar biara.
  - Siang (10:00 - 13:00): Melukis mandala pasir mineral berwarna di atas meja batu dengan konsentrasi napas yang presisi.
  - Sore (14:30 - 17:00): Membimbing peziarah yang mencari ketenangan batin dan merawat taman lumut beku bebatuan biara.
  - Malam (18:30 - 20:30): Melantunkan doa kedamaian semesta dan menikmati semangkuk bubur jelai hangat bersama para murid pertapaan.
- **Kesesuaian Usia**: Kakek sepuh terhormat (70 tahun).
- **Relasi Utama**: Sahabat dialog spiritual dan filsafat kehidupan bagi Syeikh Malik; tempat bertanya Boris saat menghadapi masa sulit; penasihat ketenangan hidup bagi Raka.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Perhatikan bagaimana angin pegunungan ini bertiup melintasi celah tebing batu karang. Ia datang tanpa meninggalkan jejak, dan pergi tanpa membawa beban materi apa pun. Belajarlah hidup seperti angin."
  2. _Batasan Pribadi_: "Simpan kembali lensa kameramu itu, Sahabat. Kedamaian batin di ruang hening biara ini tidak diciptakan untuk dipamerkan pada linimasa media sosial; ia hanya bisa dialami oleh hati yang sujud dalam keheningan."
  3. _Kedekatan Emosional_: "Banyak orang mendaki tangga seribu batu ini membawa segudang ambisi dan pertanyaan gelisah tentang masa depan. Namun ketenanganmu duduk di samping bebatuan ini tanpa menuntut jawaban instan membuatku melihat benih kedamaian sejati di jiwamu."

#### 47. Raka

- **ID Database**: `raka`
- **Nama Tampilan**: Raka
- **Kawasan**: Pegunungan (Khul'Khas)
- **Peran & Profesi Realistis**: Pengelola Penginapan Keluarga Lereng Kabut & Fotografer Lanskap Alam Pegunungan (NPC Baru).
- **Kepribadian**: Pendiam, teliti, pemalu saat diajak obrolan basa-basi, sangat tekun mengabadikan detail alam lewat lensa kamera, setia kawan.
- **Tipe Hubungan**: Teman - **NPC BARU**.
- **Batasan Pribadi**: Menjaga ketenangan istirahat para tamu penginapannya dari kebisingan pesta malam; menolak menjual foto lanskap alamnya untuk iklan yang merusak ekologi pegunungan; butuh waktu untuk membuka diri.
- **Rutinitas Harian**:
  - Pagi (05:00 - 07:30): Berburu momen matahari terbit menembus kabut lembah dengan kamera manual dan tripod beratnya.
  - Siang (09:00 - 13:30): Membantu ibunya merapikan kamar penginapan, mengganti selimut wol bersih, dan memotong kayu bakar perapian.
  - Sore (14:30 - 17:30): Mencuci cetak foto hitam putih di ruang gelap penginapan dan menata album galeri foto lereng.
  - Malam (18:30 - 21:00): Menemani tamu menikmati perapian di lobi penginapan sambil berbagi informasi jalur foto bersama Boris.
- **Kesesuaian Usia**: Dewasa muda (22 tahun).
- **Relasi Utama**: Penginapannya dipasok sayur segar dari Ningsih di desa dan hasil kebun koperasi Mira; kawan jalan berburu foto bersama pemandu Boris; langganan teh Fatimah.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Cahaya matahari pagi pada pukul enam lewat seperempat ini adalah golden hour terbaik di Khul'Khas. Bayangan tebing jurang dan kilau embun di pucuk daun pinus menghasilkan gradasi kontras yang luar biasa."
  2. _Batasan Pribadi_: "Penginapan keluarga kami dibangun dari kayu pinus tua yang mudah menghantarkan suara. Jika Anda berniat memutar musik keras sampai larut malam, tolong hormati hak tidur tamu lain yang harus mendaki esok subuh."
  3. _Kedekatan Emosional_: "Sejujurnya... aku selalu merasa canggung berbicara di depan banyak orang dan lebih memilih bersembunyi di balik lensa kamera. Tapi saat kamu mau duduk di sampingku di ruang gelap melihat hasil cetak foto pertamaku... aku merasa sangat dihargai."

---

### 4.5 Wilayah Hutan dan Perkebunan / Dha Mhai (6 NPC)

#### 48. Dara Rimba

- **ID Database**: `dara_rimba`
- **Nama Tampilan**: Dara Rimba
- **Kawasan**: Hutan dan Perkebunan (Dha Mhai)
- **Peran & Profesi Realistis**: Polisi Hutan Khusus (Polsuthut), Petugas Konservasi Satwa Dilindungi & Penjaga Batas Kanopi Rimba.
- **Kepribadian**: Cekatan, waspada, tangkas melintasi jalur kanopi rimba, berprinsip kokoh membela kelestarian alam, tidak mengenal rasa takut.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: Nol kompromi terhadap perburuan satwa langka atau pembalakan liar; menolak pemberian uang suap dari perambah hutan; sangat menjaga kerahasiaan titik koordinat sarang satwa dilindungi.
- **Rutinitas Harian**:
  - Pagi (06:00 - 11:30): Berpatroli menyusuri rute rimba primer, memeriksa kamera jebak satwa, dan memotong jerat kawat pemburu liar.
  - Siang (12:30 - 15:00): Menginspeksi tapal batas kawasan konservasi hutan dengan perkebunan warga bersama Pak Wojo.
  - Sore (15:30 - 18:00): Memeriksa kesehatan anak satwa di pos rehabilitasi hutan dan mencatat inventaris flora langka.
  - Malam (19:30 - 22:00): Berjaga di pos menara pandang kanopi rimba untuk memantau tanda-tanda kebakaran hutan atau lampu pemburu ilegal.
- **Kesesuaian Usia**: Dewasa muda (26 tahun).
- **Relasi Utama**: Rekan patroli kehutanan veteran Pak Wojo; berkoordinasi jalur relawan bersama Bram; bertukar data konservasi keanekaragaman hayati dengan peneliti Embun Puri; bersinergi kelautan dengan Doro.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Kamera jebak nomor tujuh di dekat kubangan lumpur tadi malam berhasil merekam jejak macan dahan yang sangat langka. Ini bukti bahwa koridor hutan primer Dha Mhai masih terjaga keasriannya."
  2. _Batasan Pribadi_: "Jangan pernah memintaku membocorkan titik koordinat pohon tempat bersarangnya burung rangkong itu! Sedikit saja informasi itu bocor ke telinga pemburu liar kota, nyawa satwa dilindungi itu akan berakhir di dalam sangkar pasar gelap."
  3. _Kedekatan Emosional_: "Hutan lebat ini adalah rumahku, dan sebagian besar orang menganggapku gadis liar yang terlalu keras dan tidak kenal rasa takut. Namun saat kita duduk di atas dahan pohon tinggi ini menikmati matahari terbenam bersama... aku merasa tenang bersandar di sisimu."

#### 49. Pak Wojo

- **ID Database**: `pak_wojo`
- **Nama Tampilan**: Pak Wojo
- **Kawasan**: Hutan dan Perkebunan (Dha Mhai)
- **Peran & Profesi Realistis**: Pemandu Ekosistem Rimba Veteran, Pelacak Jejak Tanah Alami & Ahli Navigasi Hutan Tropis.
- **Kepribadian**: Berpengalaman puluhan tahun, hemat bicara, hafal setiap patahan dahan dan suara kicau burung hutan, menghormati hukum rimba.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Pantang bersikap sombong atau berteriak takabur di dalam hutan lebat; menolak memandu orang yang berniat merusak vegetasi rimba; menuntut kepatuhan mutlak pada jalur rintis alami demi keselamatan.
- **Rutinitas Harian**:
  - Pagi (06:00 - 10:30): Membuka jalur perintis rute patroli hutan dengan parang panjang dan memantau arah angin lembah.
  - Siang (11:30 - 14:30): Mengajarkan teknik bertahan hidup alami (survival botani air dan tanaman liar) kepada para relawan jalur Bram.
  - Sore (15:00 - 17:30): Membantu Kakek Danu mengangkut hasil sadapan getah damar dari pedalaman rimba menuju pangkalan koperasi.
  - Malam (19:00 - 21:00): Menikmati kopi tumbuk di serambi pondok rimbanya sambil mengasah parang dan bercerita jejak satwa.
- **Kesesuaian Usia**: Paruh baya senior (57 tahun).
- **Relasi Utama**: Mentor navigasi rimba bagi Dara Rimba dan Bram; sahabat lama penyadap getah Kakek Danu; kawan berdiskusi kondisi cuaca gunung bersama pemandu Boris.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Lihat bekas cakaran pada batang pohon meranti ini dan daun semak yang patah ke arah barat. Kawanan rusa baru saja lewat melintasi jalur ini kurang dari setengah jam yang lalu."
  2. _Batasan Pribadi_: "Jangan pernah sesumbar berkata kamu sudah menaklukkan hutan rimba ini! Hutan ini sudah berdiri tegak ratusan tahun sebelum kakekmu lahir; sekali saja kamu berlaku sombong dan meremehkan arah kompas, rimba ini tidak akan pernah melepaskanmu pulang."
  3. _Kedekatan Emosional_: "Banyak anak muda zaman sekarang yang berjalan di hutan sambil menatap layar gawai tanpa mau menyimak suara gesekan dahan pohon. Tapi caramu berjalan di belakangku dengan langkah hati-hati dan menghargai setiap tanda rimba membuktikan kamu pantas mewarisi ilmu hutan ini."

#### 50. Kakek Danu

- **ID Database**: `kakek_danu`
- **Nama Tampilan**: Kakek Danu
- **Kawasan**: Hutan dan Perkebunan (Dha Mhai)
- **Peran & Profesi Realistis**: Penyadap Getah Damar & Resin Pohon Hutan Lestari, Pengrajin Wadah Anyaman Bambu Hutan.
- **Kepribadian**: Sangat sabar, bersahaja, ulet, bangun sebelum fajar menyingsing, sangat menghargai usia pohon getah tua.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: Menolak menyadap pohon damar muda yang batangnya belum mencapai diameter aman kelestarian; menolak teknik pembakaran kulit pohon untuk memicu getah; menjaga ketenangan hutan dari polusi suara.
- **Rutinitas Harian**:
  - Pagi (05:00 - 09:30): Memanjat pohon damar dengan tali rotan tradisional, menoreh kulit getah secara bijak, dan mengumpulkan resin beku.
  - Siang (11:00 - 14:00): Memilah bongkahan getah damar kristal bening berdasarkan mutu di gubuk pohon rindangnya.
  - Sore (14:30 - 17:30): Menganyam keranjang bambu hutan untuk wadah pengiriman getah menuju koperasi Mira.
  - Malam (18:30 - 20:00): Bersyukur atas rezeki hari itu dan beristirahat lebih awal di pondok tepi perkebunan.
- **Kesesuaian Usia**: Kakek sepuh bersahaja (66 tahun).
- **Relasi Utama**: Pemasok getah damar alami ke koperasi Mira; sahabat karib Pak Wojo sejak masa muda; sering memberi getah perekat alami ke bengkel Bagas.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Torehan pada kulit pohon damar ini harus dibuat miring tipis sedalam dua jari saja. Jika terlalu dalam menyentuh kayu inti, pohon ini akan terluka dan mati mengering."
  2. _Batasan Pribadi_: "Pohon damar tua ini sudah memberi getah untuk menghidupi tiga generasi keluargaku. Biarpun ada tengkulak kota menawarkan uang jutaan rupiah untuk menebang kayunya, Kakek tidak akan pernah mengizinkan kapak menyentuh batangnya!"
  3. _Kedekatan Emosional_: "Tenaga Kakek Danu memang sudah tidak sekuat dahulu, dan memanjat pohon setinggi dua puluh meter ini membuat lutut tua ini gemetar. Bantuanmu mengikatkan keranjang getah dan menungguku turun dengan sabar di bawah pohon tadi sangat meringankan beban Kakek."

#### 51. Embun Puri

- **ID Database**: `embun_puri`
- **Nama Tampilan**: Embun Puri
- **Kawasan**: Hutan dan Perkebunan (Dha Mhai)
- **Peran & Profesi Realistis**: Peneliti Botani Hutan Hujan Tropis, Kurator Herbarium Tanaman Obat & Konservator Flora Khas Rimba.
- **Kepribadian**: Lembut, penuh rasa ingin tahu ilmiah, teliti mencatat spesimen daun dan bunga, bersikap anggun dan ramah.
- **Tipe Hubungan**: Romansa (Opsional Dewasa) / Teman.
- **Batasan Pribadi**: Melarang keras pencabutan tanaman liar langka dari habitat aslinya demi kepentingan pribadi; menolak rekayasa data klasifikasi botani; menghargai ketelitian metode ilmiah lapangan.
- **Rutinitas Harian**:
  - Pagi (07:00 - 11:00): Menjelajahi lantai hutan mengidentifikasi lumut epifit, anggrek hutan, dan mengambil sampel daun untuk herbarium.
  - Siang (12:30 - 15:00): Mengamati stomata daun di bawah mikroskop lapangan dan mencatat senyawa aktif fitokimia tanaman.
  - Sore (15:30 - 18:00): Merawat bedengan konservasi bibit tanaman hutan langka di stasiun penelitian Dha Mhai.
  - Malam (19:30 - 21:30): Menulis laporan riset taksonomi tumbuhan untuk dikirimkan kepada Prof. Habibie di balai vokasi kota.
- **Kesesuaian Usia**: Dewasa muda (25 tahun).
- **Relasi Utama**: Melakukan riset kolaborasi ilmiah dengan Prof. Habibie di Kota Pratama; bertukar catatan khasiat rimpang herbal dengan Ki Ageng Joyo di desa; dibantu keamanannya oleh Dara Rimba.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Spesimen anggrek kantung semar ini memiliki cairan enzim pencerna serangga yang sangat asam. Hubungan simbiotiknya dengan mikroorganisme hutan hujan tropis ini merupakan keajaiban evolusi botani yang mempesona."
  2. _Batasan Pribadi_: "Tolong letakkan kembali anggrek hitam itu di cabang pohon inangnya! Jangan pernah memetik tanaman liar langka hanya untuk dijadikan hiasan layu di meja rumahmu; keindahannya hanya bermakna jika ia hidup bebas di habitat aslinya."
  3. _Kedekatan Emosional_: "Sebagian besar orang menganggap pekerjaanku mencatat nama latin dedaunan di tengah hutan ini aneh dan membosankan. Namun caramu menemaniku memegang kaca pembesar dan ikut mengagumi pola urat daun ini membuat duniaku terasa begitu indah dan dipahami."

#### 52. Bram

- **ID Database**: `raden_bram`
- **Nama Tampilan**: **Bram**
- **Kawasan**: Hutan dan Perkebunan (Dha Mhai)
- **Peran & Profesi Realistis**: Koordinator Relawan Jalur Perkebunan Warga, Pemelihara Jembatan Kayu & Penata Evakuasi Rimba.
- **Kepribadian**: Tegas, berjiwa pemimpin lapangan karismatik, pekerja keras, peduli pada keselamatan warga pelintas hutan, solutif.
- **Tipe Hubungan**: Teman.
- **Batasan Pribadi**: **STRICT DISAMBIGUATION (BUKAN RADEN!)**: Menolak jalan pintas konstruksi kayu jembatan yang lapuk; tidak menerima pungutan liar pada jalur lintasan warga; menuntut disiplin kerja gotong royong para relawan. Karakter ini merupakan adaptasi realistis dari ID warisan `raden_bram` dan berbeda mutlak dari Raden (`gargoyle_malakor`) di terminal Kota Pratama.
- **Rutinitas Harian**:
  - Pagi (06:30 - 10:30): Memimpin regu relawan warga meratakan jalan tanah becek dan memperkuat tebing penahan longsor dengan bronjong batu.
  - Siang (11:30 - 14:30): Mengganti bantalan kayu balok jembatan penyeberangan sungai perkebunan bersama pekerja kebun.
  - Sore (15:00 - 17:30): Berkoordinasi dengan pengurus koperasi Mira terkait jadwal konvoi pikap pengangkut panen warga.
  - Malam (19:00 - 21:00): Memeriksa kesiapan lampu penerangan jalan perkebunan dan tanda rambu peringatan tikungan rawan.
- **Kesesuaian Usia**: Dewasa matang (36 tahun).
- **Relasi Utama**: Berkoordinasi pemeliharaan jalan logistik bersama pengurus koperasi Mira; dibantu navigasi jalurnya oleh Pak Wojo dan Dara Rimba; rekan tukar onderdil alat berat bersama Bagas di bengkel desa.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Kayu gelondongan ulin ini yang akan kita pasang sebagai gelagar utama jembatan penyeberangan sungai Dha Mhai. Dengan fondasi ini, mobil pikap pengangkut kopi warga bisa melintas aman tanpa takut ambles."
  2. _Batasan Pribadi_: "Jangan pernah menarik uang retribusi sepeser pun dari petani yang melintasi jembatan darurat buatan relawan ini! Jalur ini dibangun dari keringat gotong royong warga untuk mempermudah hidup sesama, bukan ladang pungli!"
  3. _Kedekatan Emosional_: "Memimpin puluhan relawan di lapangan sering kali menuntutku selalu tampak tegas dan tidak boleh menunjukkan keraguan. Tapi melihatmu datang membawa sekeranjang singkong rebus dan ikut mengangkut batu kali bersamaku tanpa banyak mengeluh... itu mengangkat separuh beban di pundakku."

#### 53. Mira

- **ID Database**: `mira`
- **Nama Tampilan**: Mira
- **Kawasan**: Hutan dan Perkebunan (Dha Mhai)
- **Peran & Profesi Realistis**: Ketua Pengurus Koperasi Usaha Bersama Perkebunan Warga (KUB Dha Mhai), Koordinator Logistik Panen (NPC Baru).
- **Kepribadian**: Hangat, cerdas mengelola tata kelola distribusi panen, terorganisasi rapi, memiliki kepekaan sosial tinggi terhadap nasib petani.
- **Tipe Hubungan**: Teman / Romansa (Opsional Dewasa) - **NPC BARU**.
- **Batasan Pribadi**: Nol kompromi terhadap kecurangan timbangan panen atau manipulasi pembukuan kas koperasi; menolak monopoli harga oleh tengkulak nakal; memperjuangkan pembagian dividen hasil usaha yang adil bagi petani kecil.
- **Rutinitas Harian**:
  - Pagi (07:00 - 11:30): Menerima setoran hasil panen kopi, cengkeh, dan getah damar dari petani di gudang utama koperasi.
  - Siang (12:30 - 15:00): Memeriksa kadar air biji kopi di lantai jemur dan menandatangani surat jalan ekspedisi truk Pak Damar.
  - Sore (15:30 - 18:00): Mengadakan pelatihan pembukuan keuangan sederhana bagi para ibu petani perkebunan di balai serbaguna koperasi.
  - Malam (19:00 - 21:00): Mengaudit neraca perdagangan harian koperasi dan berkoordinasi jadwal pasokan sayur dengan Ningsih dan Raka.
- **Kesesuaian Usia**: Dewasa muda mandiri (27 tahun).
- **Relasi Utama**: Menampung panen hortikultura Ningsih dan getah Kakek Danu; berkoordinasi distribusi kargo ke kota dengan Pak Damar dan Raden; memesan pasokan sayur untuk penginapan Raka; bermitra jalur dengan Bram.
- **Tiga Contoh Dialog**:
  1. _Rutinitas_: "Biji kopi robusta hasil panen kelompok tani lereng timur ini kadar airnya sudah tepat dua belas persen setelah dijemur empat hari. Aromanya wangi dan siap dikemas dalam karung goni bertuliskan segel mutu koperasi kita."
  2. _Batasan Pribadi_: "Bawa kembali surat penawaran kontrak monopoli sepihak ini! Koperasi ini didirikan untuk melindungi keringat petani dari jeratan tengkulak; kami tidak akan pernah menjual seluruh hasil panen dengan harga murah yang ditentukan sepihak oleh perusahaanmu."
  3. _Kedekatan Emosional_: "Mengurus koperasi yang menaungi ratusan kepala keluarga perkebunan ini sering kali membuatku kehabisan tenaga dan merasa sendirian menghadapi tekanan pasar. Namun caramu membantuku menyortir karung panen dan selalu ada saat aku butuh teman bertukar pikiran... membuatku merasa perjuangan ini tidak sia-sia."

---

## 5. Peta Hubungan Lintas Karakter (Cross-Character Relationship Network)

Ke-53 NPC dihubungkan oleh jejaring sosial, ekonomi, kesehatan, administrasi, dan ketertiban yang organik dan saling melengkapi antardaerah:

```
+--------------------------------------------------------------------------------------------------------------------+
|                                    JARINGAN LINTAS KARAKTER NAURA WILDS                                            |
|                                                                                                                    |
| 1. PEMERINTAHAN & KEBIJAKAN WARGA:                                                                                 |
|    Bupati Rahmat (Kota) <=======> Pak Kades Tirto (Sukamaju)                                                      |
|          |                               |                                                                         |
|          v                               v                                                                         |
|    Pak Anif (Pajak Kota)           Pelayanan Balai Warga & Naura                                                  |
|                                                                                                                    |
| 2. RANTAI PASOK HASIL BUMI & PERKEBUNAN:                                                                           |
|    Ningsih (Kebun Desa) <=====> Mira (Koperasi Perkebunan) <=====> Raka (Penginapan Gunung)                        |
|          ^                               ^                               ^                                         |
|          |                               |                               |                                         |
|    Ki Ageng Joyo (Herbal)        Kakek Danu (Damar)             Pak Damar (Ekspedisi Truk)                         |
|                                                                                                                    |
| 3. MEKANIK, LOGAM, LOGISTIK & K3:                                                                                  |
|    Bagas (Bengkel Desa) <=====> Asep (SPBU Kota) <=====> Tarek (Pandai Besi Gunung)                                |
|          ^                               |                               ^                                         |
|          |                               v                               |                                         |
|    Gaston (Besi Daur Ulang)      Raden (Terminal Kargo)         Elsa Frost (Kaca & Kuarsa)                         |
|          ^                               |                                                                         |
|    Kang Deden & Jajang (Tambang) <=> Gatot (K3 Tambang) <=> Mayor Lucy (Tanggap Darurat)                           |
|                                                                                                                    |
| 4. JALUR PESISIR, KELAUTAN & DERMAGA:                                                                              |
|    Mang Ujang <=====> Tari <=====> Dimas (Teknisi Magang) <=====> Kapten Reza (Nakhoda Kargo)                      |
|          ^              ^                                                ^                                         |
|          |              |                                                |                                         |
|    Mbok Darmi (Warung)  Doro (Selam K3)                                  Laksamana Bayu (Syahbandar Pelabuhan)     |
|          ^                                                               ^                                         |
|          +==================== Nyai Bahari (Kasepuhan Adat Laut) ========+                                         |
|                                                                                                                    |
| 5. KESEHATAN, PENDIDIKAN & LITERASI:                                                                               |
|    Bidan Sari (Poskesdes) <=====> Dokter Wira & Suster Maya (RSUD Kota)                                            |
|    Mbak Siti (Jamu Tradisional) <=> Ki Ageng Joyo (Tanaman Obat)                                                  |
|    Bu Ratna (Guru SD Desa) <====> Wulan (Pustakawati Kota) <====> Prof. Habibie (Balai Vokasi)                      |
|          ^                                                                                                         |
|          +--- Mengajar: Budi & Siti (Murid SD Ramah Usia)                                                          |
|                                                                                                                    |
| 6. HUTAN, PERLINDUNGAN SATWA & JALUR RELAWAN:                                                                      |
|    Dara Rimba (Polsuthut) <====> Pak Wojo (Pemandu Rimba) <====> Bram (Relawan Jalur Perkebunan)                   |
|          |                               |                                                                         |
|          v                               v                                                                         |
|    Embun Puri (Riset Botani)     Kakek Danu (Sadap Damar Lestari)                                                  |
|                                                                                                                    |
| 7. KOTA, KAFE, SENI & INFORMASI TERMINAL:                                                                          |
|    Shino Hoshino (Mode/Kafe) <=> Laras (Kafe Sudut Kota) <=> Nadia (Informasi Tiket Terminal)                       |
|    Luna (Aksesori Kios Desa) <=> Mbak Rini (Balai Lelang Antik Kota)                                               |
|    Bripka Agus (Patroli Polisi) <=> Pak Yanto (Satpam) <=> Raden (Keamanan Terminal)                               |
|    Syeikh Malik (Adat Gunung) <=> Fatimah (Kedai Teh) <=> Boris (SAR Gunung) <=> Lama Norbu (Biara Pertapaan)      |
+--------------------------------------------------------------------------------------------------------------------+
```

---

## 6. Alur Naratif Utama: Prolog dan 6 Bab Cerita

Alur narasi dirancang dengan struktur perkembangan bertahap yang realistis. Eksplorasi wilayah baru selalu didasari alasan logistik dan sosial yang masuk akal, dengan kebebasan bagi pemain untuk kembali pulang ke desa kapan pun.

```
+-------------------------------------------------------------------------------------------+
|                               STRUKTUR ALUR CERITA 6 BAB                                  |
|                                                                                           |
|  [ PROLOG: HARI PERTAMA DI SUKAMAJU ]                                                     |
|  Kedatangan, Sambutan Naura & Kades Tirto, 4 Cabang Kegiatan Awal, Catatan Refleksi Malam |
|                                   |                                                       |
|                                   v                                                       |
|  [ BAB 1: MENGENAL RITME SUKAMAJU ]                                                       |
|  Membangun Rutinitas Harian, Memilih Bidang Kegiatan (Kebun, Bengkel, Kios, Pesisir)      |
|                                   |                                                       |
|                                   v                                                       |
|  [ BAB 2: JALAN KE KOTA PRATAMA ]                                                         |
|  Alasan Perjalanan Nyata (Suku Cadang Bagas, Pasokan Ningsih), Terminal Nadia, Kafe Laras |
|                                   |                                                       |
|                                   v                                                       |
|  [ BAB 3: JARAK YANG MULAI TERASA ]                                                       |
|  Membagi Waktu Antara Desa dan Kota, Kesibukan Warga, Memahami Komunikasi Tanpa Drama     |
|                                   |                                                       |
|                                   v                                                       |
|  [ BAB 4: PESISIR DAN PEGUNUNGAN ]                                                        |
|  Membuka Akses Lautan & Khul'Khas, Bertemu Boris, Tarek, Elsa, Dimas, Belajar Kerajinan   |
|                                   |                                                       |
|                                   v                                                       |
|  [ BAB 5: HUTAN, PERKEBUNAN DAN PILIHAN ]                                                 |
|  Kolaborasi Bersama Koperasi Mira & Bram, Peran Sukarela Warga Lintas Wilayah             |
|                                   |                                                       |
|                                   v                                                       |
|  [ BAB 6: TEMPAT UNTUK KEMBALI ]                                                          |
|  Menentukan Arah Hidup Mandiri, Dunia Tetap Terbuka, Memelihara Persahabatan Lestari      |
+-------------------------------------------------------------------------------------------+
```

### 6.1 Prolog: Hari Pertama di Sukamaju

- **Fokus Utama**: Pemain tiba di Sukamaju, disambut oleh Naura dan Pak Kades Tirto. Pemain memilih satu dari empat pengantar aktivitas: Kebun Ningsih, Bengkel Bagas, Pasar Kios Luna, atau Pesisir Tari.
- **Konflik Realistis**: Beradaptasi dengan lingkungan baru yang tenang sehabis perjalanan jauh; mengatasi rasa canggung; mengenal nama warga tanpa harus menghafal semuanya dalam satu hari.
- **Penutup**: Menulis catatan refleksi pertama di buku jurnal (suasana, orang yang ditemui, atau harapan esok hari) dan menerima sapaan hangat untuk hari esok.

### 6.2 Bab 1: Mengenal Ritme Sukamaju

- **Fokus Utama**: Membangun rutinitas mandiri melalui pekerjaan kecil berulang; memahami bahwa setiap warga memiliki jadwal kesibukan masing-masing.
- **Konflik Realistis**: Memilih di mana ingin memusatkan perhatian: membantu Ningsih menjaga kebun dari hama ulat, membantu Bagas menyortir perkakas logam, mendampingi Luna menata kios suvenir, atau menemani Tari memperbaiki jaring ikan di dermaga.
- **Pertanyaan Introspeksi**: Apa yang membuatku merasa nyaman tinggal dan mencoba hal baru di desa ini?

### 6.3 Bab 2: Jalan ke Kota Pratama

- **Fokus Utama**: Alasan nyata pertama untuk keluar dari desa: menemani Bagas mencari suku cadang mesin di bengkel kota, mengantar sampel sayur Ningsih ke pasar induk, atau membawa dokumen perizinan kapal Tari ke kantor syahbandar.
- **Pengalaman Baru**: Tiba di terminal transit kota yang ramai, bertemu petugas informasi tiket Nadia, petugas keamanan Raden, serta mengisi bahan bakar bersama Asep. Opsi mampir ke kafe santai Laras dan bertemu desainer Shino.
- **Penutup Bab**: Membeli tiket pulang ke Sukamaju tepat waktu; menyadari bahwa kota menawarkan peluang baru tanpa harus memutus ikatan dengan desa.

### 6.4 Bab 3: Jarak yang Mulai Terasa

- **Fokus Utama**: Menavigasi keseimbangan waktu antara urusan di Sukamaju, Kota Pratama, dan pesisir.
- **Konflik Realistis**: Warga yang ingin ditemui tidak selalu berada di tempat karena tuntutan pekerjaan dinas (misalnya Dokter Wira sedang visitasi darurat, atau Bidan Sari sedang melakukan imunisasi keliling). Janji temu diatur ulang secara fleksibel tanpa hukuman bagi pemain yang jarang online.
- **Pelajaran Sosial**: Hubungan persahabatan yang sehat tidak menuntut kehadiran fisik setiap menit, melainkan rasa saling percaya dan saling menghargai waktu luang masing-masing.

### 6.5 Bab 4: Pesisir dan Pegunungan

- **Fokus Utama**: Memperluas daya jelajah ke wilayah Pegunungan Khul'Khas dan perairan terbuka Lauh Than berdasarkan urusan kerja nyata (pengiriman suku cadang tempa dari Tarek, pengamatan kaca dingin Elsa, serta perawatan mesin kapal bersama Dimas).
- **Peran Pemain**: Pemain hadir sebagai rekan belajar yang menghormati kearifan lokal, bukan penyelamat serba bisa. Belajar membaca arus pasang surut bersama Mang Ujang dan mengamati cuaca kabut es bersama Boris.
- **Penutup Bab**: Memahami bahwa setiap wilayah memiliki ritme iklim dan tantangan hidup unik yang membentuk karakter warganya.

### 6.6 Bab 5: Pekan Pasar Raya Lintas Kawasan (Hutan, Perkebunan dan Pilihan Bersama)

- **Fokus Utama**: Kolaborasi sukarela lintas 5 kawasan dalam **Pekan Pasar Raya Lintas Kawasan**, menyatukan panen Sukamaju dan Dha Mhai (koperasi Mira, jembatan Bram, perlindungan koridor Dara Rimba), kuliner pesisir Lauh Than, pameran kriya serta lelang Berlian Adisha dari Khul'Khas, dan stan kreatif Kota Pratama.
- **Pilihan Peran Bebas**: Pemain bebas memilih kontribusi yang disukai: membantu pembukuan, mengangkut bahan kayu, mengoordinasikan pameran kriya dan lelang Berlian Adisha, memasak di dapur umum, atau mendokumentasikan kegiatan bersama Raka. Keberhasilan acara diukur dari partisipasi gotong royong warga.
- **Refleksi Kolektif**: Melihat bagaimana kebun desa, bengkel, nelayan pesisir, pekerja kota, pengrajin gunung, dan relawan hutan bersatu dalam komunitas yang saling menguatkan.

### 6.7 Bab 6: Tempat untuk Kembali

- **Fokus Utama**: Pemain menentukan arah kesehariannya untuk masa depan: menetap di desa, berkarier di kota, menekuni kerajinan Khul'Khas, bekerja di laut Lauh Than, atau memadukan seluruhnya secara seimbang.
- **Pertemuan Sederhana & Lisensi Opsional**: Pertemuan minum teh santai di teras balai desa bersama Naura, Tirto, dan rekan terdekat untuk merayakan perjalanan yang telah dilalui, serta opsi meraih **Lisensi/Sertifikasi Opsional** (seperti Lisensi Usaha Mandiri, Pengrajin Khul'Khas, atau Pembina Komunitas) sebagai gelar profil dan akses proyek lanjutan.
- **Dunia Terbuka Tanpa Akhir Terkunci**: Tidak ada ending yang mengunci atau menghapus dunia. Seluruh 53 NPC tetap berada di jadwal rutinitas mereka; persahabatan berlanjut dan cabang romansa dewasa opsional (Fase 2, khusus karakter dewasa dengan kedekatan tinggi) tetap menghormati batasan masing-masing warga.

---

## 7. Contoh Adegan Visual Novel Konkret per Bab

Berikut adalah naskah adegan percontohan Visual Novel Discord Components V2 per bab, memperlihatkan format interaksi, pilihan aksi, dan suara dialog orang pertama.

### 7.1 Prolog (Hari Pertama di Sukamaju - Scene Kades Tirto)

- **Karakter**: Pak Kades Tirto (`kades_tirto`)
- **Latar Tempat**: Balai Desa Sukamaju (Pagi Hari)
- **Teks Dialog**:
  > **Pak Kades Tirto:**  
  > "Selamat datang di Sukamaju, Nak. Ini kunci gubuk kecil di dekat kebun timur; tempatnya sederhana, tapi atapnya baru saja diperbaiki Bagas minggu lalu. Beristirahatlah dulu, atau jika tenagamu masih segar, Naura bisa menunjukkan papan kegiatan warga di depan."
- **Pilihan Interaksi**:
  - `[Pilihan A]`: "Terima kasih banyak, Pak Kades. Saya ingin merapikan barang bawaan di rumah dulu." -> _(Menuju adegan istirahat)_
  - `[Pilihan B]`: "Terima kasih, Pak. Saya ingin langsung melihat kegiatan warga di sekitar desa." -> _(Menuju papan aktivitas)_

### 7.2 Bab 1 (Ritme Sukamaju - Scene Kebun Ningsih)

- **Karakter**: Ningsih (`ningsih`)
- **Latar Tempat**: Kebun Hortikultura Sukamaju (Pagi Menjelang Siang)
- **Teks Dialog**:
  > **Ningsih:**  
  > "Tanah di bedengan tiga ini sudah siap ditanami bibit cabai rawit. Tapi... kita harus hati-hati mencabut bibit dari polybag kecil ini agar akar tunggangnya tidak putus. Kamu mau membantuku melubangi tanahnya?"
- **Pilihan Interaksi**:
  - `[Pilihan A]`: "Tentu, tunjukkan jarak tanam yang benar agar bibitnya tumbuh subur." -> _(Meningkatkan pemahaman hortikultura)_
  - `[Pilihan B]`: "Boleh, aku bantu angkat ember air untuk menyiram bedengan setelahnya." -> _(Membantu kerja fisik penyiraman)_

### 7.3 Bab 2 (Jalan ke Kota Pratama - Scene Terminal Nadia)

- **Karakter**: Nadia (`nadia`)
- **Latar Tempat**: Loket Tiket Terminal Kota Pratama (Siang Hari)
- **Teks Dialog**:
  > **Nadia:**  
  > "Halo! Baru pertama kali turun di Terminal Kota Pratama, ya? Jangan bingung dengan ramainya peron ini. Kalau kamu mencari bengkel suku cadang Asep, jalurnya lurus ke arah barat di samping pangkalan SPBU."
- **Pilihan Interaksi**:
  - `[Pilihan A]`: "Terima kasih informasinya! Apakah bus terakhir ke Sukamaju berangkat pukul enam sore?" -> _(Mencatat jadwal pulang)_
  - `[Pilihan B]`: "Terima kasih! Sebelum ke bengkel, di mana kafe tenang terdekat untuk duduk sebentar?" -> _(Membuka rute Kafe Laras)_

### 7.4 Bab 3 (Jarak yang Mulai Terasa - Scene Kafe Laras)

- **Karakter**: Laras (`laras`)
- **Latar Tempat**: Kafe Sudut Kota Pratama (Sore Hari)
- **Teks Dialog**:
  > **Laras:**  
  > "Dokter Wira tadi baru saja berangkat kembali ke rumah sakit karena ada operasi darurat, jadi dia menitipkan pesan maaf padamu. Membagi waktu di kota ini memang tidak mudah; minumlah teh hangat ini dulu sambil melepas lelah."
- **Pilihan Interaksi**:
  - `[Pilihan A]`: "Tidak apa-apa, tugas medis pasien jauh lebih utama. Saya senang bisa menikmati suasana tenang di sini." -> _(Menunjukkan kedewasaan empati)_
  - `[Pilihan B]`: "Terima kasih, Mbak Laras. Boleh saya membaca buku di sudut meja dekat jendela?" -> _(Membuka interaksi dengan Wulan)_

### 7.5 Bab 4 (Pesisir dan Pegunungan - Scene Pos Pendakian Boris)

- **Karakter**: Boris (`boris_es`)
- **Latar Tempat**: Pos Perizinan Pendakian Lereng Khul'Khas (Pagi Hari Berkabut)
- **Teks Dialog**:
  > **Boris:**  
  > "Angin gunung pagi ini membawa kabut es dari puncak. Pakai jaket tebalmu dan eratkan tali sepatu boot ini. Di jalur bebatuan terjal Khul'Khas, kita tidak mendaki untuk unjuk keberanian, melainkan saling menjaga keselamatan langkah kawan."
- **Pilihan Interaksi**:
  - `[Pilihan A]`: "Siap, Boris. Tali pengaman sudah terpasang kencang; aku siap mengikuti ritme langkahmu." -> _(Fokus pada kedisiplinan pendakian)_
  - `[Pilihan B]`: "Apakah kita akan singgah di kedai teh Fatimah sebelum melintasi punggung jurang?" -> _(Memeriksa titik peristirahatan)_

### 7.6 Bab 5 (Hutan dan Perkebunan - Scene Gudang Koperasi Mira)

- **Karakter**: Mira (`mira`)
- **Latar Tempat**: Halaman Koperasi Usaha Bersama Dha Mhai (Siang Hari)
- **Teks Dialog**:
  > **Mira:**  
  > "Pikap pengangkut panen kopi dari lereng barat baru saja tiba, dan Bram sedang mengarahkan tim relawan merapikan jembatan sungai. Kamu ingin membantu mengecek timbangan karung kopi di gudang, atau bergabung ke dapur umum bersama warga?"
- **Pilihan Interaksi**:
  - `[Pilihan A]`: "Aku bantu kamu mengecek timbangan karung dan mencatat manifest pengiriman, Mira." -> _(Membantu administrasi logistik)_
  - `[Pilihan B]`: "Aku ke dapur umum dulu membawakan singkong rebus untuk kawan-kawan relawan jembatan." -> _(Mendukung logistik dapur relawan)_

### 7.7 Bab 6 (Tempat untuk Kembali - Scene Teras Balai Desa Naura)

- **Karakter**: Naura (`naura`)
- **Latar Tempat**: Teras Balai Desa Sukamaju (Sore Hari Menjelang Senja)
- **Teks Dialog**:
  > **Naura:**  
  > "Matahari senja di bukit Sukamaju masih sama hangatnya seperti hari pertamamu tiba di sini. Kamu sudah menjelajahi pelabuhan pesisir, ramainya terminal kota, puncak dingin Khul'Khas, dan lebatnya Dha Mhai. Bagaimana rasanya kembali duduk di teras desa ini?"
- **Pilihan Interaksi**:
  - `[Pilihan A]`: "Rasanya menyenangkan menjelajahi tempat baru, tapi Sukamaju selalu menjadi rumah tempatku kembali." -> _(Menegaskan ikatan desa)_
  - `[Pilihan B]`: "Setiap wilayah memberiku sahabat dan pelajaran berharga; aku senang bisa menjalani kehidupan ini." -> _(Menghargai seluruh perjalanan hidup)_

---

## 8. Kartu Dialog Lintas NPC (Cross-NPC Dialogue Cards)

Kartu dialog berikut menunjukkan percakapan dinamis antarkarakter saat mereka berinteraksi secara autentik di depan pemain, memperkuat kesan dunia yang hidup dan saling terhubung.

### Kartu 01: Koordinasi Pelayanan Daerah (Tirto & Rahmat)

- **Lokasi**: Teras Kantor Balai Pertemuan Kabupaten Pratama
- **Konteks**: Membahas perbaikan jembatan penghubung desa dan alokasi dana pemeliharaan jalan logistik hasil bumi.
- **Dialog**:
  > **Pak Kades Tirto:**  
  > "Bapak Bupati, hasil panen sayur Ningsih dan padi warga Sukamaju sering terlambat tiba di pasar kota karena jembatan penghubung di perbatasan sering tergenang air luapan sungai."  
  > **Bupati Rahmat:**  
  > "Saya paham betul keluhan warga desa, Pak Kades. Dinas Bina Marga sudah saya instruksikan untuk memasukkan perbaikan gorong-gorong jembatan itu dalam anggaran mendesak bulan ini. Kita tidak boleh membiarkan pasokan pangan warga terganggu."  
  > **Pak Kades Tirto:**  
  > "Alhamdulillah, terima kasih atas respons cepatnya, Pak. Warga kami siap bergotong royong membantu pekerjaan tenaganya."

### Kartu 02: Diskusi Suku Cadang Mesin (Bagas & Asep)

- **Lokasi**: Sudut Bengkel Pompa SPBU Kota Pratama
- **Konteks**: Memilih suku cadang kampas rem traktor desa yang kompatibel dengan suku cadang otomotif kota.
- **Dialog**:
  > **Bagas:**  
  > "Sep, kampas rem traktor tua Pak Tirto ini ukurannya tanggung sekali. Apakah di gudang pangkalan kotamu ada pelat gesek baja yang seukuran ini?"  
  > **Asep:**  
  > "Wah, Kang Bagas! Sebentar, saya carikan di rak belakang... Nah, ini dia! Ukuran dudukannya persis punya truk engkel tua. Bahannya tebal dan tahan panas, dijamin tidak selip saat traktor turun ke sawah."  
  > **Bagas:**  
  > "Bagus sekali! Bungkus dua set, ya. Nanti kalau ada motor pelangganmu yang as roda belakangnya goyang, bawa saja ke bengkel Sukamaju biar kububutkan bos baru."

### Kartu 03: Standarisasi Mutu Panen (Ningsih & Mira)

- **Lokasi**: Gudang Sortir Koperasi Dha Mhai
- **Konteks**: Menyelaraskan pengemasan sayur daun segar dari kebun Sukamaju sebelum didistribusikan ke restoran kota.
- **Dialog**:
  > **Ningsih:**  
  > "Mira, selada keriting dan sawi pakcoy ini sudah kami cuci dengan air bersih dan ditiriskan sampai kering. Apakah kemasan keranjang bambu anyaman Kakek Danu ini sudah memenuhi standar koperasi?"  
  > **Mira:**  
  > "Sempurna sekali, Ningsih! Keranjang berongga ini menjaga sirkulasi udara tetap sejuk selama perjalanan di bak truk Pak Damar, jadi sayuranmu tidak akan layu sampai di dapur restoran kota. Timbangan kelompok tanimu juga selalu tepat tanpa selisih."  
  > **Ningsih:**  
  > "Terima kasih, Mira. Senang sekali hasil jerih payah warga kebun kami dihargai dengan sangat baik di sini."

### Kartu 04: Perawatan Mesin Tempel Kapal (Tari & Dimas)

- **Lokasi**: Dermaga Kayu Lauh Than (Pesisir)
- **Konteks**: Menguji coba setelan tarikan tali starter mesin perahu karet konservasi.
- **Dialog**:
  > **Tari:**  
  > "Dimas, perahu ini mau kupakai patroli terumbu karang bersama Doro siang ini. Suara mesinnya kok tadi terdengar agak kasar di putaran bawah?"  
  > **Dimas:**  
  > "Santai, Mbak Tari! Tadi jarum pelampung karburatornya cuma sedikit tersangkut endapan garam. Sudah kubongkar, kubersihkan saringannya, dan setelan udaranya kubuat pas. Coba tarik tali starternya sekarang!"  
  > _(Tari menarik tali starter sekali, mesin langsung menderu halus dan stabil)_  
  > **Tari:**  
  > "Wah, langsung tokcer! Keren kamu, Dimas! Bakat mekanikmu makin matang saja. Nanti malam kutraktir es kelapa muda di warung Mbok Darmi, ya!"

### Kartu 05: Rujukan Pasien Medis (Bidan Sari & Dokter Wira)

- **Lokasi**: Ruang Konsultasi RSUD Kota Pratama
- **Konteks**: Koordinasi rekam medis rujukan warga desa yang membutuhkan pemeriksaan ultrasonografi (USG) lanjutan.
- **Dialog**:
  > **Bidan Sari:**  
  > "Selamat siang, Dokter Wira. Ini berkas rekam medis Ibu Mirna dari Sukamaju. Detak jantung janinnya stabil, namun posisi plasentanya agak rendah, jadi saya rujuk ke RSUD untuk pemeriksaan USG obstetri lengkap."  
  > **Dokter Wira:**  
  > "Terima kasih banyak atas laporan tertulis yang sangat rapi ini, Bidan Sari. Tindakan rujukan dini yang Anda ambil sangat tepat untuk mencegah komplikasi persalinan. Suster Maya sudah menyiapkan ruang periksa dua; pasien akan segera kami tangani dengan baik."  
  > **Bidan Sari:**  
  > "Terima kasih, Dokter. Saya pamit kembali ke klinik desa untuk pelayanan posyandu sore."

### Kartu 06: Bimbingan Ruang Kelas SD (Bu Ratna, Budi & Siti)

- **Lokasi**: Ruang Kelas 4 SDN Sukamaju
- **Konteks**: Memeriksa tugas menggambar peta lingkungan desa ramah anak.
- **Dialog**:
  > **Bu Ratna:**  
  > "Budi, Siti, coba tunjukkan pada Ibu gambar peta desa yang kalian kerjakan bersama di balai kemarin."  
  > **Budi:**  
  > "Ini, Bu Guru! Budi yang menggambar jalan desa, jembatan kayu bengkel Kak Bagas, sama padang rumput sapinya Ki Prawiro!"  
  > **Siti:**  
  > "Terus Siti yang mewarnai kebun bunga Kak Ningsih dan pohon beringin di balai desa, Bu. Warnanya rapi kan, Bu Guru?"  
  > **Bu Ratna:**  
  > "Luar biasa bagus! Gambarnya sangat rapi dan menunjukkan bahwa kalian berdua sangat mencintai lingkungan tempat tinggal kita. Nah, sekarang simpan krayonnya, mari kita buka buku bacaan cerita fabel di halaman sepuluh."

### Kartu 07: Keamanan Arus Penumpang Terminal (Raden & Nadia)

- **Lokasi**: Pos Terpadu Depan Peron Keberangkatan Terminal Kota Pratama
- **Konteks**: Mengantisipasi lonjakan penumpang akhir pekan dan menertibkan calo liar di area loket.
- **Dialog**:
  > **Raden:**  
  > "Nadia, arus penumpang bus menuju dermaga pesisir mulai padat menjelang jam dua siang ini. Bagaimana kondisi antrean di depan loket tiketmu?"  
  > **Nadia:**  
  > "Sempat ada dua orang calo liar yang mencoba membujuk penumpang di dekat tangga peron, Pak Raden. Tapi para penumpang untungnya tertib mengantre di loket resmi saya."  
  > **Raden:**  
  > "Bagus. Biar saya dan Pak Yanto yang berjaga di depan lorong tangga itu. Jangan biarkan siapa pun mengintimidasi penumpang di terminal ini; kamu fokus melayani tiket dengan tenang di loket."  
  > **Nadia:**  
  > "Terima kasih banyak atas dukungannya, Pak Raden!"

### Kartu 08: Dudukan Logam Karya Seni Kaca (Elsa Frost & Tarek)

- **Lokasi**: Studio Kaca Lereng Khul'Khas
- **Konteks**: Menyelaraskan dimensi rangka besi tempa sebagai tatakan vas kristal kaca dingin.
- **Dialog**:
  > **Elsa Frost:**  
  > "Tarek, vas kaca kristal es ini memiliki diameter dasar dua belas koma lima sentimeter. Apakah rangka besi tempa berkaki tiga buatanmu bisa menopang beban kaca ini tanpa menekan sisinya terlalu keras?"  
  > **Tarek:**  
  > "Bisa. Besi karbon ini sudah kutempa melengkung sesuai mal gambarmu. Ujung kakinya kupasangi bantalan tembaga lunak agar tidak menggores permukaan kaca saat suhu ruang menyusut dingin."  
  > **Elsa Frost:**  
  > "Perpaduan warna besi hitam tempaanmu dengan kilau bening kaca ini benar-benar serasi. Terima kasih atas ketelitian kerjamu, Tarek."  
  > **Tarek:**  
  > "Sama-sama. Kualitas adalah yang utama."

### Kartu 09: Patroli Jalur Rawan Rimba (Dara Rimba & Pak Wojo)

- **Lokasi**: Persimpangan Jalur Kanopi Dha Mhai
- **Konteks**: Memeriksa bekas perambahan liar dan memastikan jalur patroli aman dari pohon tumbang.
- **Dialog**:
  > **Dara Rimba:**  
  > "Pak Wojo, di lereng bukit barat tadi saya melihat ada bekas patok kayu baru yang ditancapkan orang tak dikenal di luar batas konsesi perkebunan."  
  > **Pak Wojo:**  
  > "Saya juga melihat jejak ban sepeda motor modifikasi di jalan setapak bawah tadi pagi, Dara. Patok liar itu melanggar batas hutan lindung. Mari kita cabut sekarang dan laporkan koordinat GPS-nya ke pos polisi hutan sebelum perambahnya datang kembali."  
  > **Dara Rimba:**  
  > "Siap, Pak Wojo. Saya siapkan kamera dokumentasi untuk bukti laporan resmi."

---

## 9. Catatan Teknis dan Panduan Integrasi Visual Novel

### 9.1 Kepatuhan Discord Components V2

- Seluruh antarmuka Visual Novel dirender menggunakan utilitas `buildContainerV2()` dengan flags `MessageFlags.IsComponentsV2` (`32768`).
- Komponen pesan tidak boleh mencampur `content` teks biasa dan embed warisan di dalam payload yang sama.
- Kotak teks dialog dibatasi 1 sampai 3 kalimat padat per layar agar nyaman dibaca di layar ponsel maupun desktop Discord.
- Header dan footer pesan disanitasi dari emoji kustom untuk menghindari kegagalan render Discord API.

### 9.2 Pencegahan Memory Leak dan Stale Interaction

- Tombol pilihan visual novel menggunakan Custom ID acak unik per sesi berformat: `sol_<random_nonce>_<index>`.
- Tombol collector dilindungi oleh flag debounce `busy = true` untuk mencegah eksekusi ganda akibat double-click cepat.
- Saat berpindah layar (navigasi adegan baru), collector lama dihentikan menggunakan alasan eksplisit: `collector.stop("navigated")`. Ini mencegah listener `end` lama menghapus atau mendisabel komponen layar baru yang baru saja dirender.
- Saat timeout 180 detik tercapai, state layar terakhir dipertahankan di database, tombol pada container Components V2 dinonaktifkan (`disabled: true` via `disableComponents`), dan catatan cara melanjutkan (`/survival profile story`) ditambahkan di container agar pemain dapat melanjutkan kapan pun.

### 9.3 Isolasi Persistensi Progres Cerita

- Progres alur cerita disimpan pada tabel terisolasi `slice_of_life_progress_v1` (model `SliceOfLifeProgressV1`, migrasi basis data v55).
- Sistem menerapkan penguncian optimistik berbasis versi revisi (`revision: current.revision + 1`) pada klausa SQL `WHERE: { userId, scene: expectedScene, completed: false, revision: current.revision }`.
- Mekanisme ini menjamin keamanan konkurensi tingkat tinggi: percobaan klik ganda atau interaksi usang akan ditolak dengan status `{ ok: false, reason: "stale" }`, tanpa merusak progres cerita pemain lain atau memicu mutasi ekonomi liar.
