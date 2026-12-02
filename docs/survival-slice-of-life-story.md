# Naura Wilds: Peta Hubungan dan Prolog Slice of Life

Status: rancangan naratif diperbarui November 2026. Untuk Master Story Bible 53 NPC lengkap, profil karakter, rutinitas, batasan, contoh 3 dialog per karakter, dan naskah 6 bab naratif, rujuk Single Source of Truth utama di `docs/alur-naratif-naura-draft.md`. Dunia dan kejadian mengikuti kehidupan sehari-hari, tanpa sihir, monster, takdir istimewa atau fenomena supranatural. Pekerjaan transaksi dan penyelarasan mata uang tetap terbuka di TODO.

## Keputusan yang telah disepakati

- Sukamaju adalah titik awal, bukan batas cerita. Pemain memiliki alasan personal untuk mengunjungi wilayah lain dan kembali.
- Pemain memulai kehidupan baru; alasan kepindahan dibiarkan terbuka. Naura adalah teman pertama, bukan pemandu yang selalu mendampingi.
- Semua 49 entri NPC dalam `src/survival/data/npcs.js` dipertahankan sebagai karakter dalam rencana; profesi dan unsur fantasi diadaptasi.
- Gargoyle Malakor diubah nama tampilannya menjadi **Raden**. Ia berbeda dari **Bram**, nama baru untuk Raden Bram. Nama internal `gargoyle_malakor` tetap sementara sebagai referensi data lama, bukan nama yang ditampilkan; migrasi dan kompatibilitas belum diputuskan.
- Empat NPC baru disetujui: Nadia, Raka, Mira dan Dimas. Profil dan hubungan rinci di bawah adalah rancangan yang bisa disesuaikan.
- Dialog utama ditulis dan bercabang terbatas; AI bukan prasyarat permainan. Adegan pertemanan tersedia tanpa romansa wajib. Budi dan Siti merupakan anak-anak dan hanya memiliki cerita yang sesuai usia.
- SC, PD, VB dan BA adalah mata uang yang ada; MP dipertahankan sebagai poin arcade terpisah. Penggunaan BA pada dunia realistis masih perlu desain dan tidak boleh mengubah saldo secara otomatis.

## Premis dan struktur

Pemain datang ke Sukamaju untuk membangun rutinitas baru. Dalam beberapa minggu, pekerjaan dan pertemanannya membuka perjalanan ke kota, pesisir, perbukitan dan kawasan perkebunan. Tema utamanya adalah bagaimana seseorang menemukan rasa memiliki di beberapa tempat sekaligus. Pilihan berbeda memperlihatkan sudut pandang berbeda, bukan jalur benar atau salah.

1. Kedatangan dan kehidupan sehari-hari di Sukamaju.
2. Mengenal kebutuhan dan impian warga melalui pekerjaan dan pertemanan.
3. Perjalanan pertama ke luar desa karena alasan nyata; perjalanan pulang memperlihatkan dampaknya.
4. Kesempatan pendidikan dan pekerjaan di wilayah lain, dengan pilihan sesuai minat pemain.
5. Pemain menentukan rutinitas dan hubungan yang ingin dijaga, tanpa menutup dunia setelah cerita utama.

## Peta hubungan lintas wilayah

Panah berarti hubungan naratif yang direncanakan, bukan hubungan keluarga yang sudah ditetapkan kode.

- Naura <-> Shino: sepupu; Shino tinggal di kota dan mengenalkan kehidupan di sana. Naura mengenal Tirto serta warga desa. Pemain berteman dengan keduanya secara bertahap.
- Tirto <-> Rahmat: kepala desa dan kepala daerah, membahas layanan dan kebutuhan warga; mereka dapat berbeda pendapat tanpa menjadi tokoh jahat.
- Ningsih <-> Mira <-> Raka: kebun desa, koperasi hasil kebun dan penginapan pegunungan terhubung lewat pasokan dan pelatihan. Ratna membantu informasi pendidikan; Joyo berbagi pengetahuan tanaman tradisional tanpa klaim medis ajaib.
- Bagas <-> Asep <-> Tarek: bengkel, pemasok suku cadang kota dan pengrajin logam bertukar pengalaman. Jajang dan Deden mengenal Bagas melalui perbaikan peralatan; Gatot bekerja pada keselamatan kawasan kerja.
- Tari <-> Mang Ujang <-> Dimas <-> Reza: kehidupan nelayan, perawatan perahu dan perjalanan pesisir. Doro dan Bayu mengenal mereka melalui kegiatan keselamatan. Bahari dan Darmi menyatukan warga lewat tradisi dan warung.
- Sari <-> Maya <-> Wira: layanan kesehatan desa dan kota; rujukan mengikuti kebutuhan cerita dan batas kewenangan tenaga kesehatan.
- Ratna <-> Wulan <-> Habibie: guru desa, pustakawati dan pengajar pelatihan berbagi sumber belajar; Budi dan Siti terlibat dalam kegiatan sekolah yang sesuai usia.
- Dara <-> Wojo <-> Danu <-> Embun <-> Bram <-> Mira: warga dan pekerja kawasan hutan/perkebunan bekerja sama pada kegiatan konservasi, hasil kebun dan jalur perjalanan.
- Luna <-> Damar <-> Rini: aksesori dan kerajinan, perdagangan antardaerah, dan barang bekas atau antik yang sah. Mereka dapat bersaing secara sehat.
- Nadia <-> Asep <-> Raden: informasi perjalanan, kendaraan dan keamanan terminal/kawasan distribusi kota; Nadia membantu pemain memahami perjalanan pertama.

Hubungan ini adalah kerangka awal: kedekatan, riwayat keluarga, romansa dan konflik tidak boleh diasumsikan sudah final tanpa cerita pendukung.

## Persebaran karakter dan fungsi cerita

Tempat berikut adalah lokasi utama yang direncanakan, bukan batas gerak. Nama dalam kurung adalah ID yang ada atau `baru` untuk usulan yang disetujui.

### Sukamaju: desa, kebun dan perbukitan

- Naura (`naura`): ramah, penasaran dan mendengarkan; mengenalkan pemain tanpa selalu menjawab semua masalah.
- Pak Kades Tirto (`kades_tirto`): kebapakan, kadang terlalu panjang memberi nasihat; memikirkan kebutuhan warga.
- Ningsih (`ningsih`): tekun dan pemalu saat dipuji; ingin mengembangkan kebun keluarganya.
- Bidan Sari (`bidan_sari`): lembut dan tegas soal kesehatan; mengunjungi warga yang membutuhkan.
- Bu Ratna (`bu_ratna`): sabar dan tegas; berupaya menjaga kegiatan belajar tetap menarik.
- Luna (`luna_gacha`): antusias dan ekspresif; toko aksesori dan kerajinan menggantikan tema gacha dalam cerita.
- Bagas (`bagas`): lugas, bangga pada hasil kerja dan peduli lewat tindakan; mengelola bengkel peralatan.
- Kang Jajang (`kang_jajang`): pekerja keras dan memperhatikan penghasilan; bekerja di kawasan perbukitan.
- Kang Deden (`kang_deden`): berpengalaman dan hati-hati; berbagi pengetahuan keselamatan kerja.
- Ki Prawiro (`ki_prawiro`): pendiam dan peka terhadap hewan; merawat hewan, tanpa kemampuan supranatural.
- Gatot (`gatot`): serius dan hemat bicara; usulan petugas keselamatan kawasan tambang.
- Ki Ageng Joyo (`ki_ageng_joyo`): tenang dan gemar tanaman; berkebun serta berbagi pengetahuan tradisional.
- Gaston (`gaston`): piawai bernegosiasi; usulan pedagang barang bekas/material yang sah.
- Mbak Siti (`mbak_siti`): hangat dan suka menyapa; menjual jamu dan mendengar kabar warga.
- Budi (`budi`): ingin tahu dan aktif; cerita sekolah dan persahabatan bersama Siti.
- Siti (`siti`): lembut tetapi punya pendapat sendiri; teman Budi, berbeda dari Mbak Siti.

### Pesisir Sukamaju dan Lauh Than

- Tari (`tari`): energik dan terus terang; menyukai laut dan mempertimbangkan kesempatan kerja.
- Mang Ujang (`mang_ujang`): santai dan suka bercanda; nelayan yang mengenal perairan setempat.
- Kapten Reza (`kapten_reza`): disiplin dan dapat diandalkan; nakhoda kapal antarpesisir.
- Nyai Bahari (`nyai_bahari`): tokoh masyarakat yang menjaga pengetahuan dan tradisi maritim tanpa jimat ajaib.
- Doro (`doro_penyelam`): berani namun bertanggung jawab; penyelam untuk pekerjaan dan konservasi.
- Mbok Darmi (`mbok_darmi`): gemar mengobrol; warungnya menjadi tempat warga bertemu.
- Laksamana Bayu (`laksamana_bayu`): usulan koordinator keselamatan pelabuhan, disiplin dan peduli awak.
- Dimas (`dimas`): mudah akrab dan humoris, kurang percaya diri; belajar merawat kapal bersama warga.

### Kota Pratama dan pendidikan

- Shino Hoshino (`shino_hoshino`): sepupu Naura yang ceria, menyukai mode dan kopi; mengenalkan kota.
- Pak Damar (`pak_damar`): pandai berdagang dan suka berkeliling antara desa dan kota.
- Pak Anif (`pak_anif`): tertib dan lugas; petugas administrasi yang belajar menjelaskan aturan dengan lebih ramah.
- Mbak Rini (`mbak_rini`): percaya diri dan perhitungan; usulan pengelola rumah lelang atau toko barang antik yang sah.
- Suster Maya (`suster_maya`): disiplin dan diam-diam perhatian; bekerja di rumah sakit.
- Laras (`laras`): tenang dan pendengar yang baik; pemilik kafe tempat pekerja bertemu.
- Wulan (`wulan`): pendiam dan menyukai novel; pustakawati yang pelan-pelan terbuka.
- Dokter Wira (`dokter_wira`): teliti dan sibuk; berupaya menjaga keseimbangan pekerjaan dan istirahat.
- Bupati Rahmat (`bupati_rahmat`): komunikatif dan ambisius; menghadapi prioritas kebutuhan warga yang berbeda.
- Bripka Agus (`bripka_agus`): menjaga aturan dan mengenal warga melalui patroli.
- Pak Yanto (`pak_yanto`): petugas keamanan yang menyukai sepak bola dan percakapan santai.
- Asep (`asep`): pegawai SPBU yang suka bernyanyi dan memahami kendaraan.
- Prof. Habibie (`prof_habibie`): pengajar teliti dengan standar tinggi; menawarkan pelatihan sesuai kapasitas.
- Mayor Lucy (`mayor_lucy`): usulan koordinator keselamatan atau tanggap darurat; tegas dan peduli tim.
- Raden (`gargoyle_malakor`): usulan petugas keamanan senior kawasan distribusi atau terminal; lugas dan adil. Bukan Bram.
- Nadia (`nadia`): cekatan dan ramah, sering lupa istirahat; petugas informasi perjalanan yang ingin melanjutkan pendidikan.

### Khul'Khas: wilayah pegunungan realistis

Nama wilayah masih dapat diputuskan kemudian; tidak memuat kristal ajaib atau fenomena supranatural.

- Syeikh Malik (`syeikh_malik`): tenang dan menghargai sejarah setempat.
- Elsa Frost (`elsa_frost`): teliti dan tenang; usulan pengrajin kaca atau pengelola kerajinan.
- Boris (`boris_es`): tangguh dan berhati-hati; pemandu pegunungan.
- Fatimah (`fatimah_salju`): ramah; mengelola kedai teh tempat warga berbincang.
- Tarek (`pandai_es_tarek`): fokus dan pendiam; pengrajin logam dan peralatan.
- Lama Norbu (`lama_norbu`): berbicara perlahan dan reflektif; latar budaya dan agama ditulis dengan hormat serta riset yang sesuai.
- Raka (`raka`): pendiam dan teliti; membantu penginapan keluarga dan belajar percaya diri dengan fotografinya.

### Dha Mhai: hutan dan perkebunan

- Dara Rimba (`dara_rimba`): waspada dan cekatan; petugas konservasi.
- Pak Wojo (`pak_wojo`): pemandu berpengalaman yang mengenal jalur dan warga.
- Kakek Danu (`kakek_danu`): penyadap getah yang sabar dan tekun.
- Embun Puri (`embun_puri`): ingin tahu dan lembut; peneliti tanaman atau pengelola kebun tanaman obat.
- Bram (`raden_bram`): usulan koordinator relawan atau petugas jalur; berbeda dari Raden di kota.
- Mira (`mira`): hangat dan terorganisasi; pengelola koperasi hasil kebun yang mempertemukan produsen dan pembeli.

## Prolog: Hari Pertama di Sukamaju

Target pengalaman: sekitar 10-15 menit, perlu diuji dengan pemain. Konfliknya sederhana: pemain perlu mengenal lingkungan dan memilih kegiatan pertama. Tidak ada amnesia, kristal, misi penyelamatan atau hadiah ekonomi yang dijanjikan tanpa desain transaksi aman.

### Adegan 1: Kedatangan

Pemain tiba di titik pemberhentian Sukamaju. Naura datang menjemput setelah diberi tahu akan ada pendatang baru. Ia memperkenalkan diri dan menanyakan apakah pemain ingin langsung melihat tempat tinggal atau beristirahat sebentar.

- Pilihan A: lihat tempat tinggal lebih dulu; pemain mengetahui ruang pribadi dan tempat menyimpan barang.
- Pilihan B: duduk sebentar; percakapan ringan memperlihatkan sifat Naura dan memperkenalkan suasana desa.
- Kedua pilihan bertemu kembali sebelum menemui Tirto. Tidak ada pilihan yang dianggap salah.

Contoh dialog:

Naura: "Halo, kamu yang baru tiba, ya? Aku Naura. Perjalanannya bagaimana?"
Pemain: "Lumayan panjang. Aku ingin duduk sebentar."
Naura: "Boleh. Di dekat sini ada warung kecil. Kita bisa berangkat setelah kamu siap."

### Adegan 2: Mengenal desa

Tirto menyambut pemain dan menjelaskan urusan dasar secukupnya. Naura menunjukkan balai desa dan papan kegiatan. Pemain boleh bertanya tentang tempat tinggal, pekerjaan atau warga; jawaban singkat masuk ke jurnal sebagai informasi, bukan tugas yang wajib langsung diselesaikan.

Tirto: "Tidak perlu mengenal semua orang hari ini. Kalau ada yang ingin kamu tanyakan, singgahlah ke balai."

### Adegan 3: Kegiatan pilihan

Pemain memilih satu kegiatan pengantar:

1. Kebun Ningsih: membantu menata bibit dan belajar menggunakan inventaris/peralatan dasar.
2. Bengkel Bagas: membantu memilah peralatan dan belajar kondisi alat.
3. Pasar Luna: membantu menyiapkan lapak dan mengenal harga serta mata uang.
4. Pesisir Tari dan Mang Ujang: membantu persiapan perahu dan mengenal lokasi serta jadwal.

Setiap pilihan memiliki dialog karakter, satu interaksi sederhana dan respons terhadap pilihan pemain. Kegiatan lain tetap tersedia kemudian. Hasil cerita harus dicatat hanya setelah langkah terkait benar-benar selesai; hadiah atau pengurangan barang tidak boleh dijanjikan sebelum transaksi aman tersedia.

Contoh Bagas: "Yang di sebelah kiri itu kunci pas. Bisa bantu pisahkan berdasarkan ukuran? Tidak usah terburu-buru."

### Adegan 4: Penutup hari

Pemain kembali dan memilih kesan pertama untuk dicatat dalam jurnal: suasana desa, orang yang ditemui atau kegiatan yang ingin dicoba. Naura menanyakan kabar tanpa mengharuskan pemain menceritakan segalanya. Jurnal menyimpan pilihan kegiatan dan petunjuk berikutnya, tanpa menetapkan sifat pemain secara permanen.

### Adegan 5: Undangan hari berikutnya

NPC dari kegiatan pertama menyapa kembali. Pemain menerima undangan yang dapat ditunda, dan papan kegiatan menawarkan jalur lain. Prolog selesai setelah progres tersimpan; pilihan tidak memaksa aktivitas berikutnya.

## Episode lanjutan: perjalanan pertama ke luar desa

Contoh jalur bengkel: Bagas membutuhkan suku cadang dan menawarkan pemain menemaninya ke Kota Pratama. Di terminal, Nadia menjelaskan perjalanan; Asep mengenalkan pemasok; pemain dapat bertemu Shino bila memilih mampir ke kafe Laras. Setelah kembali, Bagas memperbaiki peralatan. Pilihan mampir memengaruhi dialog dan waktu cerita, tidak membatalkan peluang mengenal karakter lain.

Alternatif jalur kebun dan pesisir harus mengantar ke wilayah lain dengan tujuan yang sama jelasnya. Jadwal, ongkos, durasi dan hadiah belum ditentukan dan harus disesuaikan dengan ekonomi serta aksesibilitas permainan.

## Aturan penulisan dialog dan implementasi

- Tiap NPC memiliki lembar profil berisi tujuan, hubungan, batas pribadi, kebiasaan bicara, contoh suara dan perubahan hubungan. Jangan menyimpulkan seluruh sifat hanya dari nama atau pekerjaan.
- Tulis adegan penting secara manual. Gunakan kumpulan dialog kondisional untuk waktu, lokasi, cuaca dan riwayat, dengan variasi secukupnya; AI opsional, tidak mengubah state secara langsung.
- Pisahkan dialog yang pernah ditampilkan, pilihan yang dibuat, konsekuensi dan hadiah. Adegan harus dapat dilanjutkan setelah gangguan; pengulangan tidak boleh menggandakan hadiah.
- Audit seluruh jalur cerita, lokasi dan jadwal yang ada sebelum implementasi. Nama ID, progress, relasi dan aset lama memerlukan strategi kompatibilitas; jangan langsung rename ID database atau menghapus data pemain.
- Audit ekspresi dan aset lokal, panjang teks Components V2, keunikan custom ID, navigasi, aksesibilitas dan perilaku Discord. Tidak semua ilustrasi perlu dipasang pada setiap adegan.
- Validasi pengalaman dengan pemain: pahami tujuan, durasi aktual, alasan keluar desa, pilihan dan apakah karakter terasa berbeda. Revisi sebelum memperluas cerita.
