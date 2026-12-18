"use strict";

module.exports = {
  chapterId: "chapter6",
  order: 6,
  arc: 4,
  arcName: "Tempat untuk Kembali",
  region: "Teras Balai Desa Sukamaju & Nusantara Terbuka",
  title: "Chapter 6: Tempat untuk Kembali & Lisensi Mandiri",
  summary:
    "Merayakan perjalanan di teras Balai Desa Sukamaju bersama Naura dan Kades Tirto, menyalurkan Berlian Adisha untuk karya abadi atau proyek warga, dan memilih Lisensi Komunitas sebagai tujuan akhir dunia terbuka.",
  startScene: "start",
  nextChapter: null,
  unlockRequirement: {
    completedChapters: ["chapter5"],
  },
  scenes: {
    start: {
      id: "start",
      title: "Teh Sore di Teras Balai Desa",
      location: "Teras Balai Desa Sukamaju",
      background: "desa_sore",
      character: "naura",
      emotion: "tender",
      stage: [
        { id: "naura", emotion: "tender", speaking: true, position: "left" },
        {
          id: "kades_tirto",
          emotion: "wise",
          speaking: false,
          position: "center",
        },
        { id: "ningsih", emotion: "happy", speaking: false, position: "right" },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Sore yang tenang menyelimuti perbukitan Sukamaju. Di teras kayu balai desa, teko teh melati dan kue hangat tersaji menemani obrolan santai setelah hiruk-pikuk Pekan Raya.",
        },
        {
          speaker: "Naura",
          text: "Matahari senja di Sukamaju masih sama hangatnya seperti hari pertamamu tiba di papan jalan desa, {player}. Kamu sudah melewati pelabuhan Lauh Than, ramainya Kota Pratama, dinginnya Khul'Khas, dan rimba Dha Mhai.",
        },
        {
          speaker: "Pak Kades Tirto",
          text: "Tidak ada kata tamat yang mengunci langkahmu di sini. Seluruh lima puluh tiga warga tetap menjalani kesibukan hariannya. Pertanyaannya sekarang: peran resmi apa yang ingin kamu sandang ke depan?",
        },
      ],
      branchOnSpouse: {
        requireMarriedAtStart: true,
        married: "teras_bersama_pasangan",
        single: "pameran_berlian_adisha",
      },
      nextScene: "pameran_berlian_adisha",
    },

    pameran_berlian_adisha: {
      id: "pameran_berlian_adisha",
      title: "Makna Berlian Adisha di Dunia Nyata",
      location: "Galeri & Balai Vokasi",
      background: "kota_pratama/perpustakaan_evening",
      character: "mbak_rini",
      emotion: "casual",
      stage: [
        {
          id: "mbak_rini",
          emotion: "casual",
          speaking: true,
          position: "left",
        },
        {
          id: "prof_habibie",
          emotion: "proud",
          speaking: false,
          position: "center",
        },
        {
          id: "elsa_frost",
          emotion: "warm",
          speaking: false,
          position: "right",
        },
      ],
      dialog: [
        {
          speaker: "Mbak Rini",
          text: "Berlian Adisha (BA) adalah mata uang kasta paling tinggi di seluruh dunia Naura Wilds, cadangan nilai sekaligus lambang kehormatan yang hanya bersumber dari kriya tambang Khul'Khas dan lelang resmi.",
        },
        {
          speaker: "Elsa Frost",
          text: "Selain untuk kurasi pameran kriya budaya dan cinderamata kehormatan, Berlian Adisha juga bisa menjadi komoditas ekspor bernilai tinggi dan modal pengembangan aset maupun properti tingkat veteran bersama Koperasi Mira serta Balai Lelang Mbak Rini.",
        },
        {
          speaker: "Prof. Habibie",
          text: "Dan jika kamu masih ingin menyimpan Berlian Adisha di dompetmu sebagai cadangan kasta tertinggi untuk proyek warga berikutnya di Hub Cerita, itu juga pilihan yang sangat bijaksana.",
        },
      ],
      choices: [
        {
          label: "Fokuskan arah ke Kurasi Galeri & Bingkai Kriya",
          nextScene: "pilih_lisensi_akhir",
          effects: {
            affection: { mbak_rini: 5, elsa_frost: 5, luna_gacha: 4 },
            pratamaDollars: 5,
            flags: { ba_vision_preference: "gallery_curation" },
          },
        },
        {
          label: "Fokuskan arah ke Patron Proyek Gotong Royong Warga",
          nextScene: "pilih_lisensi_akhir",
          effects: {
            affection: { kades_tirto: 5, raden_bram: 5, dara_rimba: 4 },
            sukamajuCoins: 500,
            flags: { ba_vision_preference: "civic_patronage" },
          },
        },
        {
          label: "Fokuskan arah ke Dana Abadi Beasiswa & Vokasi",
          nextScene: "pilih_lisensi_akhir",
          effects: {
            affection: { prof_habibie: 5, bu_ratna: 5, mira: 4 },
            scholarshipVouchers: 3,
            flags: { ba_vision_preference: "vocation_endowment" },
          },
        },
      ],
    },

    pilih_lisensi_akhir: {
      id: "pilih_lisensi_akhir",
      title: "Memilih Lisensi Pengabdian & Usaha Mandiri",
      location: "Balai Musyawarah Sukamaju",
      background: "desa_sukamaju/warung_evening",
      character: "kades_tirto",
      emotion: "official",
      stage: [
        {
          id: "kades_tirto",
          emotion: "official",
          speaking: true,
          position: "left",
        },
        { id: "mira", emotion: "happy", speaking: false, position: "center" },
        {
          id: "prof_habibie",
          emotion: "proud",
          speaking: false,
          position: "right",
        },
      ],
      dialog: [
        {
          speaker: "Pak Kades Tirto",
          text: "Untuk menjaga ritme kehidupan jangka panjang tanpa menutup dunia, Balai Desa dan Kabupaten Pratama menerbitkan tiga jalur Lisensi Mandiri bagi warga teladan.",
        },
        {
          speaker: "Mira",
          text: "Kamu bisa memilih satu lisensi utama sekarang sebagai identitas langkahmu, dan tetap bisa membuka jalur lisensi lainnya kapan saja seiring aktivitasmu!",
        },
      ],
      choices: [
        {
          label: "Lisensi Wirausaha & Koperasi Mandiri (Mira & Rahmat)",
          nextScene: "gate_syukuran_mandiri",
          effects: {
            licenseTrack: "wirausaha_koperasi",
            affection: { mira: 5, bupati_rahmat: 4 },
            pratamaDollars: 5,
          },
        },
        {
          label: "Lisensi Pembina & Relawan Komunitas (Tirto & Naura)",
          nextScene: "gate_syukuran_mandiri",
          effects: {
            licenseTrack: "pembina_komunitas",
            affection: { kades_tirto: 5, naura: 6 },
            sukamajuCoins: 500,
          },
        },
        {
          label: "Lisensi Ahli Kriya & Riset Wilayah (Habibie, Tarek & Elsa)",
          nextScene: "gate_syukuran_mandiri",
          effects: {
            licenseTrack: "ahli_kriya_regional",
            affection: { prof_habibie: 5, pandai_es_tarek: 4, elsa_frost: 4 },
            scholarshipVouchers: 3,
          },
        },
      ],
    },

    gate_syukuran_mandiri: {
      id: "gate_syukuran_mandiri",
      title: "Pengesahan Lisensi & Jamuan Penutup",
      location: "Teras Balai Desa Sukamaju",
      background: "desa_malam",
      character: "naura",
      emotion: "happy",
      stage: [
        { id: "naura", emotion: "happy", speaking: true, position: "left" },
        { id: "bagas", emotion: "proud", speaking: false, position: "right" },
      ],
      dialog: [
        {
          speaker: "Naura",
          text: "Cap lisensimu tinggal disahkan! Siapkan bekal ketangguhan minimal Level 6 dan bawa secangkir Kopi Cold Brew Arabika (`focus_capsule`) atau saldo komunitas 500 SC sebagai tanda perjamuan warga.",
        },
        {
          speaker: "Bagas",
          text: "Tidak perlu tergesa-gesa, kawan. Dunia Naura Wilds selalu terbuka menunggumu kapan saja kamu siap.",
        },
      ],
      objective: {
        id: "ch6_endgame_license_seal",
        title: "Pengesahan Lisensi Warga Mandiri",
        actionRowContext: "economy",
        minLevel: 6,
        minSukamajuCoins: 500,
        consumeItems: false,
        suggestedCommands: [
          "/survival gather collect",
          "/survival economy work",
          "/survival economy wallet",
        ],
        guidance:
          "Capai **Level 6** dan pastikan dompetmu memegang minimal **500 Sukamaju Koin (SC)** (tidak dipotong) untuk mengesahkan lisensi akhir bab.",
        submitLabel: "Sahkan Lisensi & Tutup Bab 6",
        nextScene: "complete",
      },
    },

    complete: {
      id: "complete",
      title: "Dunia Terbuka: Tempat untuk Kembali",
      location: "Teras Balai Desa Sukamaju",
      background: "desa_pagi",
      character: "naura",
      emotion: "happy",
      stage: [
        { id: "naura", emotion: "happy", speaking: true, position: "left" },
        {
          id: "kades_tirto",
          emotion: "happy",
          speaking: false,
          position: "center",
        },
        { id: "ningsih", emotion: "happy", speaking: false, position: "right" },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Sertifikat lisensi warga mandiri kini tersimpan rapi di dompet perjalananmu. Lentera balai desa padam berganti fajar baru yang cerah di Sukamaju.",
        },
        {
          speaker: "Naura",
          text: "Selamat menempuh hari-hari mandirimu di Naura Wilds, {player}! Seluruh 53 warga di Sukamaju, Lauh Than, Kota Pratama, Khul'Khas, dan Dha Mhai tetap menjalani rutinitasnya. Kapan pun kamu ingin mampir atau menyumbangkan Berlian Adisha untuk proyek komunitas, kami selalu ada di sini.",
        },
        {
          speaker: "System",
          text: "**BAB 1-6 SELESAI (ENDGAME DUNIA TERBUKA AKTIF)**\n\nGunakan fitur **Kurasi & Patron Berlian Adisha** di Hub Cerita untuk menukar Berlian Adisha menjadi proyek abadi komunitas, dan buka dua lisensi tambahan kapan saja!",
        },
      ],
      spouseVariant: {
        stage: [
          {
            id: "__spouse__",
            emotion: "happy",
            speaking: true,
            position: "left",
          },
          {
            id: "naura",
            emotion: "happy",
            speaking: false,
            position: "center",
          },
          {
            id: "kades_tirto",
            emotion: "happy",
            speaking: false,
            position: "right",
          },
        ],
        dialog: [
          {
            speaker: "Narrator",
            text: "Fajar baru menyapa Sukamaju. Di sampingmu, {spouseName} menggenggam tanganmu dengan tenang sementara Naura dan Pak Kades Tirto mengangkat cangkir teh hangat.",
          },
          {
            speaker: "__spouse__",
            text: "{spouseEpilogueVow}",
          },
          {
            speaker: "Naura",
            text: "Selamat menikmati babak kehidupan baru kalian berdua di Naura Wilds, {player} dan {spouseName}! Dunia ini selalu menjadi tempat hangat untuk kembali.",
          },
          {
            speaker: "System",
            text: "**BAB 1-6 SELESAI (ENDGAME DUNIA TERBUKA AKTIF)**\n\nGunakan fitur **Kurasi & Patron Berlian Adisha** di Hub Cerita untuk proyek abadi komunitas bersama pasanganmu!",
          },
        ],
        appendChildNote: true,
      },
      end: true,
      nextChapter: null,
      reward: {
        items: [
          { id: "focus_capsule", amount: 2 },
          { id: "premium_gacha_coupon", amount: 1 },
        ],
        sukamajuCoins: 1500,
        pratamaDollars: 25,
        scholarshipVouchers: 10,
        adishaDiamonds: 1,
        exp: 1000,
      },
      onComplete: {
        markCompleted: ["chapter6_complete"],
        setFlag: {
          completed_chapter6: true,
          completed_main_story: true,
          open_world_endgame_unlocked: true,
        },
        unlockNext: null,
      },
    },
  },

  spouseBranches: {
    teras_bersama_pasangan: {
      id: "teras_bersama_pasangan",
      title: "Senja di Teras Bersama {spouseName}",
      location: "Teras Balai Desa & Rumah Keluarga",
      background: "desa_sore",
      character: "__spouse__",
      emotion: "tender",
      stage: [
        {
          id: "__spouse__",
          emotion: "tender",
          speaking: true,
          position: "left",
        },
        { id: "naura", emotion: "tender", speaking: false, position: "center" },
        {
          id: "kades_tirto",
          emotion: "wise",
          speaking: false,
          position: "right",
        },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Sore itu di teras balai desa, kursi di sebelahmu sudah ditempati oleh {spouseName}. Obrolan tentang perjalanan lima wilayah mengalir hangat bersama Naura dan Pak Kades Tirto.",
        },
        {
          speaker: "__spouse__",
          text: "{spouseEpilogueVow}",
        },
        {
          speaker: "Pak Kades Tirto",
          text: "Melihat kalian berdua membangun kehidupan dari langkah kecil sampai hari ini adalah kebanggaan bagi seluruh warga desa.",
        },
      ],
      appendChildNote: true,
      choices: [
        {
          label: "Rencanakan masa depan bersama {spouseName} di balai",
          nextScene: "pameran_berlian_adisha",
          effects: {
            sukamajuCoins: 250,
            flags: { affirmed_future_with_spouse: true },
          },
        },
      ],
    },
  },
};
