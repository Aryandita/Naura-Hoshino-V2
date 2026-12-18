"use strict";

module.exports = {
  chapterId: "chapter5",
  order: 5,
  arc: 3,
  arcName: "Kolaborasi Hutan & Pekan Pasar Raya",
  region: "Hutan Dha Mhai & Alun-Alun Kota Pratama",
  title: "Chapter 5: Hutan Dha Mhai & Pekan Pasar Raya Lintas Kawasan",
  summary:
    "Memperkuat koperasi Mira, jembatan relawan Bram, dan konservasi Dara Rimba di Dha Mhai, lalu menyatukan seluruh 53 NPC dan warga server dalam Pekan Pasar Raya Lintas Kawasan lengkap dengan pameran kriya serta lelang Berlian Adisha.",
  startScene: "start",
  nextChapter: "chapter6",
  unlockRequirement: {
    completedChapters: ["chapter4"],
  },
  scenes: {
    start: {
      id: "start",
      title: "Gudang Koperasi Dha Mhai",
      location: "Koperasi Usaha Bersama Dha Mhai",
      background: "hutan_pagi",
      character: "mira",
      emotion: "happy",
      stage: [
        { id: "mira", emotion: "happy", speaking: true, position: "left" },
        {
          id: "raden_bram",
          emotion: "honorable",
          speaking: false,
          position: "center",
        },
        {
          id: "ningsih",
          emotion: "casual",
          speaking: false,
          position: "right",
        },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Cahaya pagi menembus kanopi hijau Dha Mhai. Di halaman koperasi, karung kopi berstempel mutu tersusun rapi di samping keranjang bambu anyaman Kakek Danu.",
        },
        {
          speaker: "Mira",
          text: "Selamat datang di Koperasi Dha Mhai, {player}! Pikap panen Ningsih dari Sukamaju baru saja masuk, dan Bupati Rahmat menyetujui usulan kita menggelar Pekan Pasar Raya Lintas Kawasan yang memadukan panen desa-hutan, kuliner Lauh Than, pameran kriya serta lelang Berlian Adisha Khul'Khas, dan stan kreatif Kota Pratama.",
        },
        {
          speaker: "Bram",
          text: "Jembatan kayu sungai tinggal butuh penguatan gelagar besi dan papan ulin agar rombongan lima wilayah bisa melintas dengan aman menuju kota.",
        },
      ],
      choices: [
        {
          label: "Bantu Mira memeriksa timbangan & mutu panen koperasi",
          nextScene: "rimba_konservasi_dara",
          effects: {
            affection: { mira: 6, ningsih: 4 },
            pratamaDollars: 3,
            flags: { assisted_mira_coop: true },
          },
        },
        {
          label: "Gabung regu relawan Bram memperbaiki bantalan jembatan",
          nextScene: "rimba_konservasi_dara",
          effects: {
            affection: { raden_bram: 6, bagas: 3 },
            sukamajuCoins: 250,
            flags: { assisted_bram_bridge: true },
          },
        },
      ],
    },

    rimba_konservasi_dara: {
      id: "rimba_konservasi_dara",
      title: "Koridor Satwa & Herbarium Dha Mhai",
      location: "Stasiun Riset & Menara Kanopi Dha Mhai",
      background: "hutan_siang",
      character: "dara_rimba",
      emotion: "alert",
      stage: [
        {
          id: "dara_rimba",
          emotion: "alert",
          speaking: true,
          position: "left",
        },
        {
          id: "embun_puri",
          emotion: "focused",
          speaking: false,
          position: "center",
        },
        {
          id: "pak_wojo",
          emotion: "storytelling",
          speaking: false,
          position: "right",
        },
      ],
      dialog: [
        {
          speaker: "Dara Rimba",
          text: "Jalur logistik panen tidak boleh memotong koridor satwa liar. Pak Wojo dan aku baru saja memindahkan rambu lintas di lereng barat supaya jalur aman bagi warga maupun hewan hutan.",
        },
        {
          speaker: "Embun Puri",
          text: "Kakek Danu juga sudah menyisihkan getah damar murni untuk perekat perahu dan kerajinan. Kita bisa memamerkan spesimen herbarium ini di pekan raya kota nanti.",
        },
        {
          speaker: "Pak Wojo",
          text: "Biar warga kota melihat sendiri bahwa hasil bumi yang baik selalu lahir dari hutan yang dijaga.",
        },
      ],
      choices: [
        {
          label: "Bantu Dara & Pak Wojo memasang patok batas koridor aman",
          nextScene: "gate_bahan_pekan_raya",
          effects: {
            affection: { dara_rimba: 6, pak_wojo: 5 },
            exp: 50,
            flags: { protected_wildlife_corridor: true },
          },
        },
        {
          label: "Bantu Embun Puri & Kakek Danu merapikan damar & herbarium",
          nextScene: "gate_bahan_pekan_raya",
          effects: {
            affection: { embun_puri: 6, kakek_danu: 5 },
            items: [{ id: "damar_resin", amount: 1 }],
            flags: { curated_dhamhai_herbarium: true },
          },
        },
      ],
    },

    gate_bahan_pekan_raya: {
      id: "gate_bahan_pekan_raya",
      title: "Pengiriman Material Panggung Pekan Raya",
      location: "Titik Kumpul Truk Pak Damar",
      background: "hutan_sore",
      character: "raden_bram",
      emotion: "protective",
      stage: [
        {
          id: "raden_bram",
          emotion: "protective",
          speaking: true,
          position: "left",
        },
        {
          id: "pak_damar",
          emotion: "selling",
          speaking: false,
          position: "right",
        },
      ],
      dialog: [
        {
          speaker: "Bram",
          text: "Truk Pak Damar dan Asep siap berangkat ke Alun-Alun Kota Pratama. Untuk membangun empat paviliun utama dari kayu tahan cuaca, kita butuh dua Papan Kayu Ulin dan satu Getah Damar.",
        },
        {
          speaker: "Pak Damar",
          text: "Tenang saja, surat jalan manifes sudah diteken Raden dan bebas pungli. Begitu material masuk bak truk, seluruh kota siap menyambut Pekan Raya!",
        },
      ],
      objective: {
        id: "ch5_festival_materials",
        title: "Material Konstruksi Pekan Raya",
        actionRowContext: "gathering",
        minLevel: 5,
        consumeItems: true,
        items: [
          {
            id: "ironwood_plank",
            aliases: ["ironwood_plank", "oak_wood", "pine_timber"],
            amount: 2,
            label: "Papan Kayu Ulin / Kayu Konstruksi",
            hint: "Tebang pohon lewat `/survival gather chop`, olah di `/survival life craft`, atau beli di `/survival economy shop`.",
          },
          {
            id: "damar_resin",
            aliases: ["damar_resin"],
            amount: 1,
            label: "Getah Damar Hutan",
            hint: "Didapat dari pilihan Embun Puri/Kakek Danu, `/survival gather collect`, atau pasar Dha Mhai.",
          },
        ],
        suggestedCommands: [
          "/survival gather chop",
          "/survival gather collect",
          "/survival economy shop",
        ],
        guidance:
          "Capai **Level 5**, lalu siapkan **2 Papan Kayu (`ironwood_plank` / `oak_wood`)** dan **1 Getah Damar (`damar_resin`)** untuk panggung Alun-Alun Kota Pratama.",
        submitLabel: "Berangkatkan Konvoi Pekan Raya",
        nextScene: "pekan_raya_pembukaan",
      },
    },

    pekan_raya_pembukaan: {
      id: "pekan_raya_pembukaan",
      title: "Pekan Raya Gotong Royong Nusantara",
      location: "Alun-Alun Pusat Kota Pratama",
      background: "kota_siang",
      character: "bupati_rahmat",
      emotion: "happy",
      stage: [
        {
          id: "bupati_rahmat",
          emotion: "happy",
          speaking: true,
          position: "left",
        },
        {
          id: "kades_tirto",
          emotion: "official",
          speaking: false,
          position: "center",
        },
        { id: "naura", emotion: "happy", speaking: false, position: "right" },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Alun-Alun Kota Pratama berubah meriah namun tertib. Empat paviliun besar berdiri mengelilingi air mancur pusat, menyatukan seluruh 53 warga dari Sukamaju, Lauh Than, Kota Pratama, Khul'Khas, dan Dha Mhai bersama para petualang server.",
        },
        {
          speaker: "Bupati Rahmat",
          text: "Terima kasih atas kerja nyata kalian semua! Hari ini Pak Anif membebaskan retribusi stan warga, sementara Mayor Lucy, Bripka Agus, Pak Yanto, dan Raden menjaga kenyamanan arus pengunjung.",
        },
        {
          speaker: "Pak Kades Tirto",
          text: "Lihatlah, dari anak-anak sekolah Bu Ratna yang memajang peta desa, klinik gabungan Dokter Wira dan Bidan Sari, hingga perajin kaca Elsa dan nelayan Reza, semuanya berdiri setara.",
        },
        {
          speaker: "Naura",
          text: "Sekarang giliranmu memilih peran sukarela di Pekan Raya, {player}! Setiap paviliun terbuka untuk kontribusimu.",
        },
      ],
      branchOnSpouse: {
        requireMarriedAtStart: true,
        married: "pekan_raya_cohost_pasangan",
        single: "pekan_raya_paviliun_kolaborasi",
      },
      nextScene: "pekan_raya_paviliun_kolaborasi",
    },

    pekan_raya_paviliun_kolaborasi: {
      id: "pekan_raya_paviliun_kolaborasi",
      title: "Empat Paviliun Gotong Royong",
      location: "Alun-Alun Kota Pratama",
      background: "kota_pratama/cafe_afternoon",
      character: "laras",
      emotion: "happy",
      stage: [
        { id: "laras", emotion: "happy", speaking: true, position: "left" },
        {
          id: "shino_hoshino",
          emotion: "happy",
          speaking: false,
          position: "center",
        },
        { id: "raka", emotion: "happy", speaking: false, position: "right" },
      ],
      dialog: [
        {
          speaker: "Laras",
          text: "Di Paviliun Budaya & Kafe, kopi Dha Mhai, teh rempah Fatimah, jamu Mbak Siti, dan ikan bakar Mbok Darmi disajikan berdampingan!",
        },
        {
          speaker: "Shino Hoshino",
          text: "Luna dan Mbak Rini juga memamerkan hasil anyaman serta karya kaca Elsa dan Tarek! Di sebelah sana, Prof. Habibie, Wulan, Bu Ratna, Budi, dan Siti sedang mengisi pojok literasi.",
        },
        {
          speaker: "Raka",
          text: "Pilih satu peran utama yang ingin kamu tangani di Pekan Raya hari ini supaya bisa aku abadikan di arsip foto komunitas.",
        },
      ],
      choices: [
        {
          label: "Paviliun Pangan & Koperasi (Mira, Ningsih, Mbok Darmi)",
          nextScene: "complete",
          effects: {
            affection: { mira: 5, ningsih: 4, mbok_darmi: 4, ki_ageng_joyo: 3 },
            sukamajuCoins: 400,
            flags: { festival_role: "pangan_koperasi" },
          },
        },
        {
          label: "Paviliun Kriya & Bengkel (Bagas, Tarek, Elsa, Luna, Gaston)",
          nextScene: "complete",
          effects: {
            affection: {
              bagas: 4,
              pandai_es_tarek: 5,
              elsa_frost: 4,
              luna_gacha: 4,
            },
            pratamaDollars: 5,
            flags: { festival_role: "kriya_bengkel" },
          },
        },
        {
          label: "Paviliun Layanan & Keamanan (Raden, Nadia, Lucy, Sari, Wira)",
          nextScene: "complete",
          effects: {
            affection: {
              gargoyle_malakor: 5,
              nadia: 5,
              mayor_lucy: 4,
              bidan_sari: 3,
              dokter_wira: 3,
            },
            scholarshipVouchers: 3,
            flags: { festival_role: "layanan_keamanan" },
          },
        },
        {
          label: "Paviliun Budaya & Dokumentasi (Laras, Shino, Raka, Wulan)",
          nextScene: "complete",
          effects: {
            affection: { laras: 5, shino_hoshino: 4, raka: 5, wulan: 4 },
            exp: 120,
            flags: { festival_role: "budaya_dokumentasi" },
          },
        },
      ],
    },

    complete: {
      id: "complete",
      title: "Pekan Raya Penuh Syukur",
      location: "Panggung Utama Alun-Alun Kota Pratama",
      background: "kota_sore",
      character: "naura",
      emotion: "happy",
      stage: [
        { id: "naura", emotion: "happy", speaking: true, position: "left" },
        {
          id: "kades_tirto",
          emotion: "wise",
          speaking: false,
          position: "center",
        },
        {
          id: "bupati_rahmat",
          emotion: "happy",
          speaking: false,
          position: "right",
        },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Senja keemasan memayungi Alun-Alun Kota Pratama. Hasil panen, karya kerajinan, dan catatan kebersamaan warga dari kelima kawasan tersusun sebagai bukti nyata gotong royong.",
        },
        {
          speaker: "Bupati Rahmat",
          text: "Sebagai penghargaan atas kontribusi warga dalam Pekan Raya Gotong Royong Nusantara, pemerintah daerah menganugerahkan Berlian Adisha kehormatan dan Lencana Jasa Balai Kota kepada para kontributor aktif.",
        },
        {
          speaker: "Naura",
          text: "Semua ini tidak selesai begitu saja, {player}. Besok kita berkumpul santai di teras balai desa untuk merayakan perjalananmu dan menentukan langkah mandirimu di dunia yang tetap terbuka.",
        },
        {
          speaker: "System",
          text: "**CHAPTER 5 SELESAI**\n\nHadiah diterima (termasuk **1x Berlian Adisha**)! **Chapter 6: Tempat untuk Kembali** kini terbuka!",
        },
      ],
      end: true,
      nextChapter: "chapter6",
      reward: {
        items: [
          { id: "feast_of_champions", amount: 1 },
          { id: "boss_bounty_token", amount: 1 },
          { id: "festival_lottery_ticket", amount: 2 },
        ],
        sukamajuCoins: 1000,
        pratamaDollars: 15,
        scholarshipVouchers: 5,
        adishaDiamonds: 1,
        exp: 600,
      },
      onComplete: {
        markCompleted: ["chapter5_complete"],
        setFlag: {
          completed_chapter5: true,
          pekan_raya_nusantara_completed: true,
        },
        unlockNext: "chapter6",
      },
    },
  },

  spouseBranches: {
    pekan_raya_cohost_pasangan: {
      id: "pekan_raya_cohost_pasangan",
      title: "Menjadi Tuan Rumah Bersama {spouseName}",
      location: "{spouseClimaxBooth}",
      background: "kota_pratama/cafe_afternoon",
      character: "__spouse__",
      emotion: "happy",
      stage: [
        {
          id: "__spouse__",
          emotion: "happy",
          speaking: true,
          position: "left",
        },
        { id: "naura", emotion: "happy", speaking: false, position: "center" },
        { id: "raka", emotion: "happy", speaking: false, position: "right" },
      ],
      dialog: [
        {
          speaker: "Narrator",
          text: "Sebagai pasangan {spouseName}, kamu tidak sekadar menjadi tamu di Pekan Raya. Kalian berdua dipercaya mendampingi {spouseClimaxBooth} di jantung Alun-Alun Kota Pratama.",
        },
        {
          speaker: "__spouse__",
          text: "{spouseClimaxDialogue}",
        },
        {
          speaker: "Raka",
          text: "Tahan senyumnya sebentar... klik! Foto kalian berdua di {spouseClimaxBooth} ini bakal jadi sampul kenangan Pekan Raya tahun ini.",
        },
      ],
      appendChildNote: true,
      choices: [
        {
          label: "Layani pengunjung paviliun bersama {spouseName}",
          nextScene: "pekan_raya_paviliun_kolaborasi",
          effects: {
            sukamajuCoins: 300,
            pratamaDollars: 5,
            flags: { cohosted_festival_with_spouse: true },
          },
        },
        {
          label: "Sapa warga lintas wilayah & bertukar cinderamata",
          nextScene: "pekan_raya_paviliun_kolaborasi",
          effects: {
            scholarshipVouchers: 2,
            exp: 100,
            flags: { networked_with_spouse_at_fair: true },
          },
        },
      ],
    },
  },
};
