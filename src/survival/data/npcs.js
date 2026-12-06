module.exports = {
  // === DESA (Village) ===
  luna_gacha: {
    id: "luna_gacha",
    name: "Luna",
    title: "Penjaga Toko Gacha",
    location: "desa",
    type: "teman",
    personality:
      "Ceria, sangat antusias dengan pernak-pernik kosmetik, selalu mempromosikan banner terbarunya.",
    image: "luna_gacha.png",
  },
  kades_tirto: {
    id: "kades_tirto",
    name: "Pak Kades Tirto",
    title: "Kepala Desa",
    location: "desa",
    type: "teman", // 💙 Teman
    personality:
      "Bijaksana, kebapakan, suka memberi wejangan panjang lebar, ramah kepada pendatang baru.",
    image: "kades_tirto.png",
  },
  ningsih: {
    id: "ningsih",
    name: "Ningsih",
    title: "Ahli Botani & Petani",
    location: "desa",
    type: "romansa", // ❤️ Bisa dinikahi
    personality:
      "Polos, pekerja keras, sangat menyukai tanaman dan bunga, sedikit pemalu saat dipuji.",
    image: "ningsih_profile_v2.png",
  },
  bidan_sari: {
    id: "bidan_sari",
    name: "Bidan Sari",
    title: "Perawat Klinik Desa",
    location: "desa",
    type: "romansa",
    personality:
      "Keibuan, lembut, sangat peduli pada kesehatan warga, suka ngomel halus kalau melihat orang terluka.",
    image: "bidan_sari.png",
  },
  bu_ratna: {
    id: "bu_ratna",
    name: "Bu Ratna",
    title: "Guru SD",
    location: "desa",
    type: "romansa",
    personality:
      "Cerdas, sabar, anggun, sangat menghargai ilmu pengetahuan, kadang tegas saat mengajar.",
    image: "bu_ratna.png",
  },
  tari: {
    id: "tari",
    name: "Tari",
    title: "Penyelam / Anak Nelayan",
    location: "desa",
    type: "romansa",
    personality:
      "Tomboy, energik, ceplas-ceplos, sangat menyukai laut dan kebebasan.",
    image: "tari.png",
  },
  bagas: {
    id: "bagas",
    name: "Bagas",
    title: "Pandai Besi",
    location: "desa",
    type: "teman",
    personality:
      "Berotot, suaranya lantang, kasar di luar tapi sebenarnya berhati emas, bangga dengan hasil tempanya.",
    image: "bagas.png",
  },
  mang_ujang: {
    id: "mang_ujang",
    name: "Mang Ujang",
    title: "Nelayan",
    location: "desa",
    type: "teman",
    personality:
      "Santai, suka bercanda, sering memberikan filosofi hidup yang didapat dari memancing.",
    image: "mang_ujang.png",
  },
  kang_jajang: {
    id: "kang_jajang",
    name: "Kang Jajang",
    title: "Penambang",
    location: "desa",
    type: "teman",
    personality:
      "Pekerja keras, badannya kotor oleh debu batu bara, berani mengambil risiko, mata duitan sedikit.",
    image: "kang_jajang.png",
  },
  ki_prawiro: {
    id: "ki_prawiro",
    name: "Ki Prawiro",
    title: "Pawang Hewan (Beastmaster)",
    location: "desa",
    type: "teman",
    personality:
      "Misterius, sepuh, lebih suka berbicara dengan hewan peliharaannya daripada dengan manusia.",
    image: "ki_prawiro.png",
  },
  gatot: {
    id: "gatot",
    name: "Gatot",
    title: "Penjaga Gua (Dungeon)",
    location: "desa",
    type: "teman",
    personality:
      "Gahar, pendiam, penuh bekas luka, sangat serius dan menghormati kekuatan sejati.",
    image: "gatot_profile_v2.png",
  },
  budi: {
    id: "budi",
    name: "Budi",
    title: "Anak Desa",
    location: "desa",
    type: "teman",
    personality:
      "Lincah, nakal, suka tahu rahasia orang dewasa, gampang disogok pakai permen.",
    image: "budi.png",
  },
  siti: {
    id: "siti",
    name: "Siti",
    title: "Anak Desa",
    location: "desa",
    type: "teman",
    personality:
      "Manis, penurut tapi sering ikut-ikutan Budi, suka bermain boneka kayu.",
    image: "siti.png",
  },

  // === KOTA (City) ===

  // === NPC TAMBAHAN KHUSUS ===
  naura: {
    id: "naura",
    name: "Naura",
    title: "Pendamping Warga & Pengelola Ruang Baca",
    location: "desa", // Selalu mendampingi dari desa atau bisa diakses di manapun
    type: "teman", // Berstatus teman sejalan dengan alur cerita
    personality:
      "Ceria, ramah, pendengar yang tulus, penuh empati, dan tidak suka memaksakan kehendak.",
    image: "naura.png", // Pastikan gambar ini ada di assets jika ingin divisualisasikan
  },
  pak_damar: {
    id: "pak_damar",
    name: "Pak Damar",
    title: "Pedagang Keliling (Merchant)",
    location: "kota", // Akan berpindah-pindah dalam game
    type: "teman",
    personality:
      "Misterius, agak licik tapi ramah, mata duitan. Dia tahu barang-barang langka dan resep rahasia.",
    image: "pak_damar.png",
  },
  prof_habibie: {
    id: "prof_habibie",
    name: "Prof. Habibie",
    title: "Dosen Naura Academy",
    location: "academy",
    type: "teman",
    personality:
      "Jenius, sangat tegas, perfeksionis. Tidak mentolerir kemalasan murid-muridnya.",
    image: "prof_habibie.png",
  },
  pak_anif: {
    id: "pak_anif",
    name: "Pak Anif",
    title: "Petugas Pajak",
    location: "kota",
    type: "teman",
    personality:
      "Ketus, taat aturan, tidak kenal ampun kepada penunggak pajak. Uang adalah segalanya.",
    image: "pak_anif.png",
  },
  mbak_rini: {
    id: "mbak_rini",
    name: "Mbak Rini",
    title: "Bandar Lelang / Pasar Gelap",
    location: "kota",
    type: "romansa",
    personality:
      "Elegan, manipulatif, tajir melintir, suka menggoda pelanggannya, selalu menghitung untung rugi.",
    image: "mbak_rini.png",
  },
  suster_maya: {
    id: "suster_maya",
    name: "Suster Maya",
    title: "Perawat RS Kota",
    location: "kota",
    type: "romansa",
    personality:
      "Tegas, sangat disiplin soal jam malam, tsundere (terlihat galak tapi diam-diam peduli dan khawatir).",
    image: "suster_maya.png",
  },
  laras: {
    id: "laras",
    name: "Laras",
    title: "Pemilik Kafe",
    location: "kota",
    type: "romansa",
    personality:
      "Santai, aura menenangkan, pendengar yang baik untuk setiap curhatan pelanggan kafenya.",
    image: "laras.png",
  },
  wulan: {
    id: "wulan",
    name: "Wulan",
    title: "Pustakawati",
    location: "kota",
    type: "romansa",
    personality:
      "Pemalu, kutu buku, misterius, sering tersipu jika diajak ngobrol soal novel kesukaannya.",
    image: "wulan.png",
  },
  dokter_wira: {
    id: "dokter_wira",
    name: "Dokter Wira",
    title: "Dokter Spesialis",
    location: "kota",
    type: "teman",
    personality:
      "Cerdas, sibuk, selalu terlihat kurang tidur, menjunjung tinggi sumpah dokter.",
    image: "dokter_wira.png",
  },
  bupati_rahmat: {
    id: "bupati_rahmat",
    name: "Bupati Rahmat",
    title: "Kepala Daerah",
    location: "kota",
    type: "teman",
    personality:
      "Karismatik, ambisius namun peduli rakyat, sering menjanjikan proyek besar untuk Naura City.",
    image: "bupati_rahmat.png",
  },
  bripka_agus: {
    id: "bripka_agus",
    name: "Bripka Agus",
    title: "Polisi Patroli",
    location: "kota",
    type: "teman",
    personality:
      "Tegas soal aturan, suka minum kopi di warung, selalu curiga pada gerak-gerik aneh.",
    image: "bripka_agus.png",
  },
  pak_yanto: {
    id: "pak_yanto",
    name: "Pak Yanto",
    title: "Satpam VIP",
    location: "kota",
    type: "teman",
    personality:
      "Patuh aturan tapi mudah luluh kalau dikasih rokok atau diajak ngobrol soal bola.",
    image: "pak_yanto.png",
  },
  asep: {
    id: "asep",
    name: "Asep",
    title: "Pegawai Pom Bensin",
    location: "kota",
    type: "teman",
    personality:
      "Selo, kerjanya sering nyanyi-nyanyi sendiri, tahu banyak tentang kendaraan dan otomotif.",
    image: "asep.png",
  },
  shino_hoshino: {
    id: "shino_hoshino",
    name: "Shino Hoshino",
    title: "Adik Sepupu Naura",
    location: "kota",
    type: "romansa",
    personality:
      "Modis, suka kopi modern, periang, manja, dan tahu banyak tentang sistem Naura.",
    image: "shino_hoshino.png",
  },
  mayor_lucy: {
    id: "mayor_lucy",
    name: "Mayor Lucy",
    title: "Komandan Perbatasan",
    getLocation: (hour) => {
      if (hour >= 6 && hour < 16) return "desa";
      return "kota";
    },
    location: "desa",
    type: "teman",
    personality:
      "Tegas, disiplin, berwibawa, namun sangat peduli keselamatan perbatasan.",
    image: "mayor_lucy.png",
  },
  ki_ageng_joyo: {
    id: "ki_ageng_joyo",
    name: "Ki Ageng Joyo",
    title: "Tabib Mistis",
    getLocation: (hour) => {
      if (hour >= 11 && hour < 16) return "desa";
      return "hutan";
    },
    location: "hutan",
    type: "teman",
    personality: "Santai, penuh teka-teki, dan menyukai tanaman herbal.",
    image: "ki_ageng_joyo.png",
  },
  gaston: {
    id: "gaston",
    name: "Gaston",
    title: "Penyelundup Gelap",
    getLocation: (hour) => {
      if (hour >= 19 || hour < 6) return "kota";
      return "tambang";
    },
    location: "tambang",
    type: "teman",
    personality:
      "Licik, pandai bernegosiasi, bertransaksi di area tambang saat siang.",
    image: "gaston.png",
  },
  mbak_siti: {
    id: "mbak_siti",
    name: "Mbak Siti",
    title: "Penjual Jamu Gendong",
    getLocation: (hour) => "desa",
    location: "desa",
    type: "romansa",
    personality: "Manis, ramah, medok Jawa, menjual jamu penambah stamina.",
    image: "mbak_siti.png",
  },
  kang_deden: {
    id: "kang_deden",
    name: "Kang Deden",
    title: "Penambang Senior",
    getLocation: () => "desa",
    location: "desa",
    type: "teman",
    personality:
      "Berpengalaman, bijak soal batuan mineral, selalu membawa palu godam andalannya.",
    image: "penambang2.png",
  },
  syeikh_malik: {
    id: "syeikh_malik",
    name: "Syeikh Malik",
    title: "Tetua Nomad Khul'Khas",
    getLocation: () => "khulkhas",
    location: "khulkhas",
    type: "teman",
    personality:
      "Misterius, tenang bagai malam gurun, penjaga sejarah Altar Astral Kuno.",
    image: null,
  },
  elsa_frost: {
    id: "elsa_frost",
    name: "Elsa Frost",
    title: "Pawang Kristal Es",
    location: "khulkhas",
    type: "romansa",
    personality:
      "Anggun, tenang, memiliki mata sebiru gletser purba dan ahli menenun kristal es abadi.",
    image: null,
  },
  boris_es: {
    id: "boris_es",
    name: "Boris",
    title: "Pemburu Beruang Salju",
    location: "khulkhas",
    type: "teman",
    personality:
      "Berbadan tegap, berjaket bulu tebal, tangguh menghadapi badai salju dan ahli melacak jejak hewan kutub.",
    image: null,
    portraitStoryId: "boris",
  },
  fatimah_salju: {
    id: "fatimah_salju",
    name: "Fatimah",
    title: "Penyeduh Teh Hangat Gletser",
    location: "khulkhas",
    type: "romansa",
    personality:
      "Ramah, murah senyum, putri Syeikh Malik yang mengelola kedai perapian hangat bagi para pengelana.",
    image: null,
    portraitStoryId: "fatimah",
  },
  pandai_es_tarek: {
    id: "pandai_es_tarek",
    name: "Tarek",
    title: "Pandai Besi Kristal Dingin",
    location: "khulkhas",
    type: "teman",
    personality:
      "Fokus, pendiam, memiliki teknik rahasia menempa senjata dari bijih es beku tanpa melelehkannya.",
    image: null,
    portraitStoryId: "tarek",
  },
  lama_norbu: {
    id: "lama_norbu",
    name: "Lama Norbu",
    title: "Biksu Puncak Es Abadi",
    location: "khulkhas",
    type: "teman",
    personality:
      "Bijaksana, berbicara perlahan penuh perenungan, memahami siklus badai es dan aliran energi gunung.",
    image: null,
  },

  // === HUTAN DHA MHAI (Barat Laut) ===
  dara_rimba: {
    id: "dara_rimba",
    name: "Dara Rimba",
    title: "Penjaga Hutan Purba",
    location: "dha_mhai",
    type: "romansa",
    personality:
      "Lincah, waspada, menyatu dengan alam kanopi dan mahir membidik sasaran dengan busur akar kayu.",
    image: null,
  },
  pak_wojo: {
    id: "pak_wojo",
    name: "Pak Wojo",
    title: "Pemburu Rimba Veteran",
    location: "dha_mhai",
    type: "teman",
    personality:
      "Berpengalaman puluhan tahun, mengenali setiap suara dahan ranting dan bau jejak monster di Hutan Dha Mhai.",
    image: null,
  },
  kakek_danu: {
    id: "kakek_danu",
    name: "Kakek Danu",
    title: "Penyadap Getah Damar",
    location: "dha_mhai",
    type: "teman",
    personality:
      "Pekerja ulet yang sabar, hafal lokasi pohon-pohon tertua penghasil resin damar purba bernilai tinggi.",
    image: null,
  },
  embun_puri: {
    id: "embun_puri",
    name: "Embun Puri",
    title: "Alkimis Herbal Hutan",
    location: "dha_mhai",
    type: "romansa",
    personality:
      "Lembut, penuh rasa ingin tahu, menghabiskan hari meneliti jamur spora ungu dan khasiat tanaman langka.",
    image: null,
  },
  raden_bram: {
    id: "raden_bram",
    name: "Bram",
    title: "Koordinator Relawan Jalur Dha Mhai",
    location: "dha_mhai",
    type: "teman",
    personality:
      "Tegas, berjiwa pemimpin lapangan, pekerja keras, dan menjaga keselamatan jembatan serta jalur perkebunan warga.",
    image: null,
  },

  // === DESA LAUH THAN (Pesisir Selatan & Dermaga Bawah Laut) ===
  kapten_reza: {
    id: "kapten_reza",
    name: "Kapten Reza",
    title: "Nahkoda Dermaga Lauh Than",
    location: "lauh_than",
    type: "teman",
    personality:
      "Tegas, berwibawa, navigator ulung yang memimpin armada kapal layar dan perintis ekspedisi bawah laut.",
    image: null,
  },
  nyai_bahari: {
    id: "nyai_bahari",
    name: "Nyai Bahari",
    title: "Tetua Adat Laut Selatan",
    location: "lauh_than",
    type: "romansa",
    personality:
      "Anggun berkharisma, penjaga kearifan maritim, ahli membuat jimat kerang penolak amukan ombak samudra.",
    image: null,
  },
  doro_penyelam: {
    id: "doro_penyelam",
    name: "Doro",
    title: "Penyelam Palung Bebas",
    location: "lauh_than",
    type: "teman",
    personality:
      "Pemberani, bernapas panjang di dalam air, suka menyelam ke gua karang mencari mutiara palung hitam.",
    image: null,
    portraitStoryId: "doro",
  },
  mbok_darmi: {
    id: "mbok_darmi",
    name: "Mbok Darmi",
    title: "Penjual Ikan Bakar Rempah",
    location: "lauh_than",
    type: "teman",
    personality:
      "Ceria, suka mengobrol dengan nelayan, mengolah hasil tangkapan laut menjadi kuliner pemulih tenaga terlezat.",
    image: null,
  },
  laksamana_bayu: {
    id: "laksamana_bayu",
    name: "Laksamana Bayu",
    title: "Punggawa Patroli Samudra",
    location: "lauh_than",
    type: "teman",
    personality:
      "Disiplin, siaga menjaga dermaga dari serangan monster laut dalam dan menjaga ketertiban perdagangan.",
    image: null,
  },

  gargoyle_malakor: {
    id: "gargoyle_malakor",
    name: "Raden",
    title: "Koordinator Keamanan Terminal Kargo",
    getLocation: () => "kota",
    location: "kota",
    type: "teman",
    personality:
      "Tegap, bersuara berat, hemat bicara, adil, dan waspada terhadap penyelundupan muatan ilegal di terminal Kota Pratama.",
    image: null,
  },
  nadia: {
    id: "nadia",
    name: "Nadia",
    title: "Petugas Loket Informasi Terminal",
    getLocation: () => "kota",
    location: "kota",
    type: "romansa",
    personality:
      "Cekatan, ramah, tutur kata jernih, sabar menghadapi penumpang, dan tekun belajar mengejar cita-cita.",
    image: "nadia.png",
  },
  raka: {
    id: "raka",
    name: "Raka",
    title: "Pengelola Penginapan & Fotografer Lereng",
    getLocation: () => "khulkhas",
    location: "khulkhas",
    type: "teman",
    personality:
      "Pendiam, teliti, agak pemalu dalam basa-basi, setia kawan, dan tekun mengabadikan lanskap pegunungan.",
    image: "raka.png",
  },
  mira: {
    id: "mira",
    name: "Mira",
    title: "Ketua Pengurus Koperasi Perkebunan Dha Mhai",
    getLocation: () => "dha_mhai",
    location: "dha_mhai",
    type: "romansa",
    personality:
      "Hangat, cerdas mengatur distribusi panen, terorganisasi rapi, dan peka terhadap nasib petani kecil.",
    image: "mira.png",
  },
  dimas: {
    id: "dimas",
    name: "Dimas",
    title: "Teknisi Muda Mesin Kapal Lauh Than",
    getLocation: () => "lauh_than",
    location: "lauh_than",
    type: "teman",
    personality:
      "Sigap, penuh rasa ingin tahu teknis, jujur dalam bekerja, dan antusias belajar merawat mesin perahu.",
    image: "dimas.png",
  },
  koperasi_draken: {
    id: "koperasi_draken",
    name: "Kak Ardi",
    title: "Pengelola Koperasi Mahasiswa & Beasiswa Draken",
    getLocation: () => "draken",
    location: "draken",
    type: "teman",
    personality:
      "Ramah, teliti, dan siap melayani penukaran Voucher Beasiswa untuk perlengkapan riset akademi.",
    image: "koperasi_draken.png",
  },
};
