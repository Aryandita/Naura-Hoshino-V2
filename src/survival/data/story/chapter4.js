"use strict";

module.exports = {
  chapterId: "chapter4",
  order: 4,
  arc: 3,
  arcName: "Lintas Pesisir & Pegunungan",
  region: "Dermaga Lauh Than & Pegunungan Khul'Khas",
  title: "Chapter 4: Pesisir Lauh Than & Puncak Khul'Khas",
  summary:
    "Mengantar suku cadang kapal ke Dermaga Lauh Than bersama Dimas, Tari, dan Kapten Reza, lalu mendaki Pegunungan Khul'Khas menemui Tarek, Elsa Frost, Fatimah, Boris, dan Raka.",
  startScene: "start",
  nextChapter: "chapter5",
  unlockRequirement: {
    completedChapters: ["chapter3"],
  },
  scenes: {
    start: {
      id: "start",
      title: "Pagi Keberangkatan Lintas Wilayah",
      location: "Balai Warga Sukamaju",
      background: "desa_pagi",
      character: "naura",
      emotion: "happy",
      stage: [
        { id: "naura", emotion: "happy", speaking: true, position: "left" },
        { id: "bagas", emotion: "working", speaking: false, position: "right" },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Surya pagi menyinari pelataran Sukamaju. Bagas sudah mengikat peti besi tempa di atas gerobak pikap, sementara Naura membawa daftar kontak warga lintas wilayah.",
        },
        {
          speaker: "Naura",
          text: "Selamat pagi, {player}! Hari ini jalur selatan menuju Dermaga Lauh Than dan tanjakan utara menuju Pegunungan Khul'Khas dibuka bersamaan untuk pengiriman logistik.",
        },
        {
          speaker: "Bagas",
          text: "Suku cadang baut baja ini ditunggu Dimas di dermaga, dan Tarek di Khul'Khas sudah memesan contoh pelat karbon. Jangan lupa jaga stamina dan cuaca di jalan.",
        },
      ],
      spouseVariant: {
        location: "Beranda Rumah & Sukamaju",
        stage: [
          {
            id: "__spouse__",
            emotion: "happy",
            speaking: true,
            position: "left",
          },
          { id: "naura", emotion: "happy", speaking: false, position: "right" },
        ],
        dialog: [
          {
            speaker: "Narrator",
            text: "Sebelum melangkah menuju titik kumpul pikap logistik, {spouseName} sudah berdiri di depan pintu rumah sambil menata tas bekalmu.",
          },
          {
            speaker: "__spouse__",
            text: "{spouseMorningGreeting}",
          },
          {
            speaker: "__spouse__",
            text: "{spouseTravelLine}",
          },
          {
            speaker: "Naura",
            text: "Wah, beruntung sekali kamu, {player}, selalu ada {spouseName} yang memastikan bekalmu lengkap sebelum perjalanan jauh ke Lauh Than dan Khul'Khas!",
          },
        ],
        appendChildNote: true,
      },
      branchOnSpouse: {
        requireMarriedAtStart: true,
        married: "married_departure_brief",
        single: "dermaga_lauh_than",
      },
      nextScene: "dermaga_lauh_than",
    },

    dermaga_lauh_than: {
      id: "dermaga_lauh_than",
      title: "Bengkel Dermaga Lauh Than",
      location: "Dermaga Kayu Lauh Than",
      background: "dermaga_mang_ujang",
      character: "dimas",
      emotion: "neutral",
      stage: [
        { id: "dimas", emotion: "neutral", speaking: true, position: "left" },
        { id: "tari", emotion: "working", speaking: false, position: "center" },
        {
          id: "mang_ujang",
          emotion: "casual",
          speaking: false,
          position: "right",
        },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Angin asin berembus di sepanjang papan dermaga Lauh Than. Dimas tampak berjongkok membersihkan karburator mesin tempel perahu karet bersama Tari dan Mang Ujang.",
        },
        {
          speaker: "Dimas",
          text: "Wah, kamu {player} yang membawa kiriman baut dari Bang Bagas ya? Pas banget! Jarum pelampung mesin perahu patroli baru saja selesai kubersihkan dari kerak garam.",
        },
        {
          speaker: "Tari",
          text: "Hebat kan anak magang kita? Kalau mesin perahu beres, siang ini kita bisa mengantar pasokan ikan asap ke pos kargo tanpa hambatan pasang surut.",
        },
        {
          speaker: "Mang Ujang",
          text: "Di laut itu bukan soal siapa paling cepat, nak, tapi siapa paling sabar membaca arah angin dan merawat perahunya.",
        },
      ],
      branchOnSpouse: {
        requireMarriedAtStart: true,
        byHomeRegion: {
          desa_lauh_than: "insider_lauh_than",
        },
      },
      choices: [
        {
          label: "Bantu Dimas mengencangkan dudukan mesin perahu",
          nextScene: "pesisir_reza_bahari",
          effects: {
            affection: { dimas: 6, tari: 3 },
            sukamajuCoins: 150,
            exp: 40,
            flags: { helped_dimas_engine: true },
          },
        },
        {
          label: "Dengarkan nasihat Mang Ujang tentang pasang surut",
          nextScene: "pesisir_reza_bahari",
          effects: {
            affection: { mang_ujang: 6, tari: 2 },
            items: [{ id: "smoked_fish", amount: 1 }],
            exp: 35,
            flags: { learned_tide_reading: true },
          },
        },
      ],
    },

    pesisir_reza_bahari: {
      id: "pesisir_reza_bahari",
      title: "Koordinasi Pelabuhan & Warung Mbok Darmi",
      location: "Pelabuhan Selatan Lauh Than",
      background: "laut_pagi",
      character: "kapten_reza",
      emotion: "commanding",
      stage: [
        {
          id: "kapten_reza",
          emotion: "commanding",
          speaking: true,
          position: "left",
        },
        {
          id: "nyai_bahari",
          emotion: "gentle",
          speaking: false,
          position: "center",
        },
        {
          id: "mbok_darmi",
          emotion: "generous",
          speaking: false,
          position: "right",
        },
      ],
      dialog: [
        {
          speaker: "Kapten Reza",
          text: "Manifest muatan kapal ke Kota Pratama sudah rapi. Doro dan Laksamana Bayu juga melaporkan jalur teluk aman dari karang dangkal.",
        },
        {
          speaker: "Nyai Bahari",
          text: "Jangan lupa membawa bekal ikan bakar dan doa syukur sebelum naik ke pegunungan utara, nak. Setiap daerah saling menghidupi jika warganya saling menghormati.",
        },
        {
          speaker: "Mbok Darmi",
          text: "Nah, ini nasi bungkus ikan asap buat di jalan nanti! Dari pantai dingin ke kabut Khul'Khas itu butuh tenaga penuh.",
        },
      ],
      choices: [
        {
          label: "Catat jadwal bongkar muat kargo bersama Kapten Reza",
          nextScene: "khulkhas_pos_boris",
          effects: {
            affection: { kapten_reza: 5, laksamana_bayu: 3, doro_penyelam: 2 },
            pratamaDollars: 2,
            flags: { logged_harbor_manifest: true },
          },
        },
        {
          label: "Bantu Mbok Darmi dan Nyai Bahari menyiapkan bingkisan",
          nextScene: "khulkhas_pos_boris",
          effects: {
            affection: { mbok_darmi: 5, nyai_bahari: 5 },
            items: [{ id: "smoked_fish", amount: 2 }],
            flags: { honored_coastal_tradition: true },
          },
        },
      ],
    },

    khulkhas_pos_boris: {
      id: "khulkhas_pos_boris",
      title: "Tanjakan Kabut Khul'Khas",
      location: "Pos Pendakian Lereng Khul'Khas",
      background: "frostsnow",
      character: "boris_es",
      emotion: "friendly",
      stage: [
        {
          id: "boris_es",
          emotion: "friendly",
          speaking: true,
          position: "left",
        },
        { id: "raka", emotion: "neutral", speaking: false, position: "center" },
        {
          id: "fatimah_salju",
          emotion: "serving",
          speaking: false,
          position: "right",
        },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Udara berubah sejuk menusuk kulit begitu truk logistik tiba di lereng Pegunungan Khul'Khas. Kabut tipis menggantung di antara deretan pohon pinus dan atap kayu penginapan.",
        },
        {
          speaker: "Boris",
          text: "Angin kabut hari ini turun cepat di punggung bukit. Sebelum melangkah lebih jauh, kencangkan tali sepatu dan pakai jaket tebalmu.",
        },
        {
          speaker: "Raka",
          text: "S-selamat datang di Khul'Khas, {player}. Cahaya pagi tadi bagus sekali untuk foto jalur pasokan, dan kamar hangat di penginapan keluarga selalu siap kalau butuh istirahat.",
        },
        {
          speaker: "Fatimah",
          text: "Ayo pegang cangkir teh kapulaga dan kayu manis ini dulu supaya jarimu tidak kaku terkena hawa dingin.",
        },
      ],
      branchOnSpouse: {
        requireMarriedAtStart: true,
        byHomeRegion: {
          desa_khulkhas: "insider_khulkhas",
        },
      },
      choices: [
        {
          label: "Ikuti briefing keselamatan jalur lereng bersama Boris",
          nextScene: "khulkhas_bengkel_elsa_tarek",
          effects: {
            affection: { boris_es: 6, raka: 3 },
            exp: 45,
            flags: { mastered_mountain_safety: true },
          },
        },
        {
          label: "Nikmati teh rempah Fatimah & lihat album foto Raka",
          nextScene: "khulkhas_bengkel_elsa_tarek",
          effects: {
            affection: { fatimah_salju: 5, raka: 6 },
            items: [{ id: "starlight_brew", amount: 1 }],
            flags: { admired_raka_gallery: true },
          },
        },
      ],
    },

    khulkhas_bengkel_elsa_tarek: {
      id: "khulkhas_bengkel_elsa_tarek",
      title: "Studio Kaca & Paron Baja Khul'Khas",
      location: "Studio Elsa & Bengkel Tarek Khul'Khas",
      background: "tambang_pagi",
      character: "elsa_frost",
      emotion: "gentle",
      stage: [
        {
          id: "elsa_frost",
          emotion: "gentle",
          speaking: true,
          position: "left",
        },
        {
          id: "pandai_es_tarek",
          emotion: "forging",
          speaking: false,
          position: "center",
        },
        {
          id: "syeikh_malik",
          emotion: "wise",
          speaking: false,
          position: "right",
        },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Di bengkel lereng, Tarek menempa dudukan besi berkaki tiga sementara Elsa Frost memasukkan vas kaca kuarsa bening ke ruang pendinginan bertahap.",
        },
        {
          speaker: "Elsa Frost",
          text: "Kaca silika tidak boleh didinginkan secara mendadak agar tidak retak oleh kejut suhu. Syeikh Malik dan Lama Norbu selalu mengingatkan kami tentang kesabaran ritme alam.",
        },
        {
          speaker: "Tarek",
          text: "Pelat baja karbon dari Bagas dan Gaston mutunya bagus. Rangka penyangga karya kaca Elsa sudah jadi. Tinggal siapkan bekal untuk perjalanan lintas rimba berikutnya.",
        },
        {
          speaker: "Syeikh Malik",
          text: "Apa pun keahlian yang kamu pelajari di pesisir dan pegunungan ini, gunakan untuk mempererat persaudaraan antarwarga, Anak Muda.",
        },
      ],
      choices: [
        {
          label: "Pelajari teknik penyepuhan baja dingin dari Tarek",
          nextScene: "gate_ekspedisi_wilayah",
          effects: {
            affection: { pandai_es_tarek: 6, elsa_frost: 3 },
            items: [{ id: "steel_ingot", amount: 1 }],
            flags: { learned_tarek_tempering: true },
          },
        },
        {
          label: "Bantu Elsa & dengarkan petuah sejarah Syeikh Malik & Norbu",
          nextScene: "gate_ekspedisi_wilayah",
          effects: {
            affection: { elsa_frost: 5, syeikh_malik: 5, lama_norbu: 4 },
            scholarshipVouchers: 2,
            flags: { honored_khulkhas_elders: true },
          },
        },
      ],
    },

    gate_ekspedisi_wilayah: {
      id: "gate_ekspedisi_wilayah",
      title: "Uji Kesiapan Logistik Lintas Wilayah",
      location: "Pos Transit Khul'Khas",
      background: "laut_sore",
      character: "pandai_es_tarek",
      emotion: "proud",
      stage: [
        {
          id: "pandai_es_tarek",
          emotion: "proud",
          speaking: true,
          position: "left",
        },
        { id: "dimas", emotion: "happy", speaking: false, position: "right" },
      ],
      dialog: [
        {
          speaker: "Tarek",
          text: "Sebelum rombongan koperasi Dha Mhai dan warga kota menggelar kerja sama besar di Kota Pratama, pastikan logistik dari pesisir dan gunung lengkap.",
        },
        {
          speaker: "Dimas",
          text: "Kami butuh contoh Ikan Asap Lauh Than untuk dapur relawan dan Batangan Baja Pamor untuk perbaikan jembatan kayu Bram di hutan!",
        },
      ],
      objective: {
        id: "ch4_regional_logistics",
        title: "Paket Logistik Pesisir & Gunung",
        actionRowContext: "gathering",
        minLevel: 4,
        consumeItems: true,
        items: [
          {
            id: "smoked_fish",
            aliases: ["smoked_fish"],
            amount: 2,
            label: "Ikan Asap Cakalang Lauh Than",
            hint: "Diperoleh dari hadiah pilihan bab ini, memancing + memasak (`/survival gather fish` / `/survival life craft`), atau toko pesisir `/survival economy shop`.",
          },
          {
            id: "steel_ingot",
            aliases: ["steel_ingot"],
            amount: 1,
            label: "Batangan Baja Pamor Tempa",
            hint: "Ditempa di `/survival life craft` atau dibeli di `/survival economy shop`.",
          },
        ],
        suggestedCommands: [
          "/survival gather fish",
          "/survival life craft",
          "/survival economy shop",
        ],
        guidance:
          "Capai **Level 4**, lalu serahkan **2 Ikan Asap (`smoked_fish`)** dan **1 Batangan Baja (`steel_ingot`)** untuk logistik lintas wilayah.",
        submitLabel: "Kirim Paket Logistik",
        nextScene: "complete",
      },
    },

    complete: {
      id: "complete",
      title: "Jalur Pesisir dan Pegunungan Tersambung",
      location: "Terminal Transit Kota Pratama",
      background: "kota_sore",
      character: "naura",
      emotion: "happy",
      stage: [
        { id: "naura", emotion: "happy", speaking: true, position: "left" },
        { id: "nadia", emotion: "happy", speaking: false, position: "right" },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Muatan ikan asap, sampel kaca dingin, dan baut baja tiba tepat waktu di pos transit. Di balik loket informasi, Nadia tersenyum mencatat tibanya kiriman lintas wilayah.",
        },
        {
          speaker: "Nadia",
          text: "Jadwal bus dari Sukamaju, dermaga Lauh Than, hingga pegunungan Khul'Khas kini tersambung penuh! Mira dan Bram di hutan Dha Mhai baru saja mengirim kabar tentang kegiatan besar di alun-alun kota.",
        },
        {
          speaker: "Naura",
          text: "Kamu sudah mengenal irama pesisir maupun sejuknya pegunungan, {player}. Mari bersiap menuju Bab 5 bersama seluruh warga!",
        },
        {
          speaker: "System",
          text: "**CHAPTER 4 SELESAI**\n\nHadiah diterima dan **Chapter 5: Hutan Dha Mhai & Pekan Raya Gotong Royong** kini terbuka!",
        },
      ],
      spouseVariant: {
        dialog: [
          {
            speaker: "Narrator",
            text: "Muatan lintas wilayah tiba dengan selamat. Saat kamu melangkah keluar dari pos transit, {spouseName} sudah menunggumu dengan senyum lega.",
          },
          {
            speaker: "__spouse__",
            text: "{spouseHometownHook}",
          },
          {
            speaker: "Naura",
            text: "Pasangan yang kompak sekali! Kalian berdua siap sekali menyambut kolaborasi besar Bab 5 di pusat Kota Pratama.",
          },
          {
            speaker: "System",
            text: "**CHAPTER 4 SELESAI**\n\nHadiah diterima dan **Chapter 5: Hutan Dha Mhai & Pekan Raya Gotong Royong** kini terbuka!",
          },
        ],
      },
      end: true,
      nextChapter: "chapter5",
      reward: {
        items: [
          { id: "quartz_crystal", amount: 1 },
          { id: "starlight_brew", amount: 2 },
        ],
        sukamajuCoins: 750,
        pratamaDollars: 10,
        scholarshipVouchers: 5,
        exp: 450,
      },
      onComplete: {
        markCompleted: ["chapter4_complete"],
        setFlag: { completed_chapter4: true, unlocked_khulkhas_lauhthan: true },
        unlockNext: "chapter5",
      },
    },
  },

  spouseBranches: {
    married_departure_brief: {
      id: "married_departure_brief",
      title: "Pesan Pagi dari Pasanganmu",
      location: "Halaman Rumah Keluarga",
      background: "desa_sukamaju/kebun_morning",
      character: "__spouse__",
      emotion: "happy",
      stage: [
        {
          id: "__spouse__",
          emotion: "happy",
          speaking: true,
          position: "left",
        },
        { id: "naura", emotion: "happy", speaking: false, position: "right" },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Sebagai pasangan {spouseName}, pagi keberangkatanmu terasa jauh lebih terarah. Kalian mengecek daftar titipan untuk pesisir dan pegunungan bersama-sama.",
        },
        {
          speaker: "__spouse__",
          text: "{spouseMorningGreeting}",
        },
        {
          speaker: "__spouse__",
          text: "{spouseTravelLine}",
        },
      ],
      appendChildNote: true,
      choices: [
        {
          label: "Ucapkan terima kasih pada {spouseName} & bawa bekal ekstra",
          nextScene: "dermaga_lauh_than",
          effects: {
            sukamajuCoins: 100,
            flags: { spouse_blessed_ch4_trip: true },
          },
        },
        {
          label: "Janji membawakan oleh-oleh khas pesisir dan pegunungan",
          nextScene: "dermaga_lauh_than",
          effects: {
            scholarshipVouchers: 1,
            flags: { promised_spouse_souvenir: true },
          },
        },
      ],
    },

    insider_lauh_than: {
      id: "insider_lauh_than",
      title: "Sambutan Keluarga Besar Lauh Than",
      location: "Dermaga Selatan Lauh Than",
      background: "dermaga_mang_ujang",
      character: "__spouse__",
      emotion: "happy",
      stage: [
        {
          id: "__spouse__",
          emotion: "happy",
          speaking: true,
          position: "left",
        },
        {
          id: "kapten_reza",
          emotion: "friendly",
          speaking: false,
          position: "center",
        },
        { id: "dimas", emotion: "happy", speaking: false, position: "right" },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Kabar bahwa kamu pasangan {spouseName} sudah lebih dulu dikenal di seluruh dermaga. Kapten Reza dan Dimas langsung mengajakmu masuk ke ruang kendali pelabuhan.",
        },
        {
          speaker: "__spouse__",
          text: "{spouseHometownHook}",
        },
        {
          speaker: "Kapten Reza",
          text: "Kalau pasangan {spouseName} yang ikut turun tangan mengecek manifes, seluruh awak kapal percaya penuh pada ketelitianmu!",
        },
      ],
      choices: [
        {
          label: "Ikut rapat navigasi akrab bersama keluarga Lauh Than",
          nextScene: "pesisir_reza_bahari",
          effects: {
            affection: { kapten_reza: 5, dimas: 5, mang_ujang: 4 },
            items: [{ id: "freshwater_pearl", amount: 1 }],
            flags: { lauhthan_family_insider: true },
          },
        },
      ],
    },

    insider_khulkhas: {
      id: "insider_khulkhas",
      title: "Jamuan Hangat Keluarga Lereng Khul'Khas",
      location: "Rumah Teh & Studio Lereng Khul'Khas",
      background: "frostsnow",
      character: "__spouse__",
      emotion: "tender",
      stage: [
        {
          id: "__spouse__",
          emotion: "tender",
          speaking: true,
          position: "left",
        },
        {
          id: "syeikh_malik",
          emotion: "kind",
          speaking: false,
          position: "center",
        },
        {
          id: "boris_es",
          emotion: "friendly",
          speaking: false,
          position: "right",
        },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Di Khul'Khas, ikatanmu dengan {spouseName} membuatmu disambut sebagai warga keluarga sendiri. Syeikh Malik mempersilakanmu duduk di dekat perapian batu.",
        },
        {
          speaker: "__spouse__",
          text: "{spouseHometownHook}",
        },
        {
          speaker: "Syeikh Malik",
          text: "Selamat datang kembali ke dataran tinggi, Nak. Jaga selalu ketenangan hati sebagaimana kamu menjaga pasanganmu.",
        },
      ],
      choices: [
        {
          label: "Terima kehangatan keluarga lereng & cicipi teh spesial",
          nextScene: "khulkhas_bengkel_elsa_tarek",
          effects: {
            affection: { syeikh_malik: 6, boris_es: 4, raka: 4 },
            items: [{ id: "starlight_brew", amount: 2 }],
            flags: { khulkhas_family_insider: true },
          },
        },
      ],
    },
  },
};
