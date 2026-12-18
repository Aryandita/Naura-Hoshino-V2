"use strict";

module.exports = {
  chapterId: "chapter3",
  order: 3,
  arc: 2,
  arcName: "Jarak yang Mulai Terasa",
  region: "Jalur Hutan Pinus, Kota Pratama & Naura Academy",
  title: "Chapter 3: Kota Pratama & Riset Naura Academy",
  summary:
    "Menyusuri jalur botani bersama Ki Ageng Joyo, mengurus izin lintas terminal bersama Mayor Lucy, dan membantu kalibrasi instrumen geologi serta cuaca di Naura Academy bersama Wulan dan Prof. Habibie.",
  startScene: "start",
  nextChapter: "chapter4",
  unlockRequirement: {
    completedChapters: ["chapter2"],
  },
  scenes: {
    start: {
      id: "start",
      title: "Jalur Hutan Pinus Menuju Kota",
      background: "hutan_sore",
      character: "ki_ageng_joyo",
      emotion: "neutral",
      dialog: [
        {
          speaker: "Narrator",
          text: "Menuju perbatasan kota di arah utara, jalur berbatu membawamu melintasi tegakan hutan pinus yang teduh dan berkabut sejuk.",
        },
        {
          speaker: "Ki Ageng Joyo",
          text: "Angin pegunungan sore ini turun lebih cepat membawa hawa basah, nak. Aku sedang mencatat jenis lumut dan tanaman herbal di sisi jalan setapak.",
        },
        {
          speaker: "Ki Ageng Joyo",
          text: "Jika kamu membawa catatan sampel batuan dari tambang Sukamaju, Prof. Habibie di Naura Academy Kota Pratama pasti senang mempelajarinya untuk peta geologi daerah.",
        },
      ],
      choices: [
        {
          label: '"Sampel mineral ini untuk penelitian apa di kota, Ki?"',
          nextScene: "pos_mayor_lucy",
          effects: { affection_ki_ageng_joyo: 3, flag: "asked_astral_lore" },
        },
        {
          label: '"Terima kasih petunjuk jalurnya, Ki Ageng."',
          nextScene: "pos_mayor_lucy",
          effects: { affection_ki_ageng_joyo: 2, flag: "humble_traveler" },
        },
      ],
    },

    pos_mayor_lucy: {
      id: "pos_mayor_lucy",
      title: "Pos Lalu Lintas Perbatasan",
      background: "kota_pagi",
      character: "mayor_lucy",
      emotion: "neutral",
      dialog: [
        {
          speaker: "Narrator",
          text: "Di pos terpadu perbatasan kawasan Kota Pratama, Mayor Lucy berdiri memeriksa buku jadwal angkutan barang dan laporan kesiapsiagaan cuaca bersama petugas terminal.",
        },
        {
          speaker: "Mayor Lucy",
          text: "Pendatang dari Desa Sukamaju, ya? Pemeriksaan muatan sedang diperketat karena truk pengangkut bahan bangunan dan hasil panen mulai padat akhir pekan ini.",
        },
        {
          speaker: "Naura",
          text: "Mayor Lucy! {player} membantu pemeriksaan jalur di Sukamaju dan membawa surat pengantar bahan pengujian material untuk Prof. Habibie di Naura Academy!",
        },
        {
          speaker: "Mayor Lucy",
          text: "Bagus. Surat jalanmu lengkap dan rapi. Silakan lanjutkan menuju gedung perpustakaan dan laboratorium vokasi Naura Academy.",
        },
      ],
      nextScene: "perpustakaan_academy",
      autoAdvance: true,
    },

    perpustakaan_academy: {
      id: "perpustakaan_academy",
      title: "Ruang Arsip & Lab Naura Academy",
      background: "kota_pratama/perpustakaan_afternoon",
      character: "wulan",
      emotion: "surprised",
      dialog: [
        {
          speaker: "Narrator",
          text: "Di ruang arsip lantai atas Naura Academy, Wulan sang pustakawati dan Prof. Habibie meneliti peta topografi serta sampel mineral lokal di atas meja ukur.",
        },
        {
          speaker: "Wulan",
          text: "Catatan kadar mineral dari lereng tambangmu cocok sekali dengan arsip survei wilayah pesisir dan dataran tinggi Khul'Khas yang baru kurapikan!",
        },
        {
          speaker: "Prof. Habibie",
          text: "Tepat sekali, Wulan. Sebelum armada ekspedisi logistik berangkat ke Dermaga Lauh Than dan Pegunungan Khul'Khas, kita perlu mengkalibrasi alat ukur cuaca serta rangka instrumen pakai baja dan mineral perak murni.",
        },
      ],
      choices: [
        {
          label: '"Mari kita kalibrasi alat ukurnya, Prof. Habibie dan Wulan."',
          nextScene: "gate_kalibrasi_astral",
          effects: {
            affection_wulan: 3,
            affection_prof_habibie: 2,
            flag: "agreed_calibration",
          },
        },
        {
          label: '"Data jalur Khul\'Khas dan Lauh Than mana yang perlu dicek?"',
          nextScene: "gate_kalibrasi_astral",
          effects: {
            affection_prof_habibie: 3,
            affection_wulan: 2,
            flag: "investigated_draken_source",
          },
        },
      ],
    },

    gate_kalibrasi_astral: {
      id: "gate_kalibrasi_astral",
      title: "Kalibrasi Instrumen Vokasi Academy",
      background: "academy_siang",
      character: "prof_habibie",
      emotion: "lecturing",
      dialog: [
        {
          speaker: "Prof. Habibie",
          text: "Untuk menyempurnakan alat ukur rute lintas wilayah, pastikan ketahananmu di Level 3, tuntaskan uji sektor lapangan Lantai 2, lalu bawa 1 Batangan Baja dan 2 Mineral Langka sebagai bahan kalibrasi.",
        },
        {
          speaker: "Wulan",
          text: "Kalau batangan bajanya sudah kamu dapat dari Sukamaju, tinggal lengkapi mineral perak atau kuarsa dari tambang ya, {player}!",
        },
      ],
      objective: {
        id: "ch3_astral_calibration",
        title: "Kalibrasi Instrumen Lintas Wilayah",
        actionRowContext: "combat",
        minLevel: 3,
        minDungeonFloor: 3,
        consumeItems: true,
        items: [
          {
            id: "steel_ingot",
            aliases: ["steel_ingot"],
            amount: 1,
            label: "Batangan Baja",
            hint: "Didapat dari hadiah Chapter 2 atau dilebur di `/survival life craft` (Tungku Bagas).",
          },
          {
            id: "silver_ore",
            aliases: [
              "silver_ore",
              "diamond",
              "quartz_crystal",
              "naura_shard",
              "refined_aetherium",
              "mythril_ore",
            ],
            amount: 2,
            label: "Mineral Langka (Bijih Perak / Kuarsa / Kristal)",
            hint: "Gali di `/survival gather mine`, aktivitas `/survival rpg combat dungeon`, atau beli `refined_aetherium` di `/survival economy shop`.",
          },
        ],
        suggestedCommands: [
          "/survival rpg combat dungeon",
          "/survival gather mine",
          "/survival life craft",
        ],
        guidance:
          "Capai **Level 3**, capai **Lantai 3+** (`/survival rpg combat dungeon`), dan bawa **1 Batangan Baja** serta **2 Mineral Langka**.",
        submitLabel: "Kalibrasi Instrumen",
        nextScene: "complete",
      },
    },

    complete: {
      id: "complete",
      title: "Peta Logistik Lintas Wilayah Siap",
      background: "kota_pratama/perpustakaan_evening",
      character: "naura",
      emotion: "happy",
      dialog: [
        {
          speaker: "Narrator",
          text: "Setelah batangan baja penguat dan mineral konduktor dipasang pada meja uji, instrumen barometer serta peta kontur perjalanan menunjukkan pembacaan yang presisi.",
        },
        {
          speaker: "Prof. Habibie",
          text: "Berhasil! Data rute dan rekomendasi logistik menuju Dermaga Lauh Than serta lereng Pegunungan Khul'Khas kini siap digunakan.",
        },
        {
          speaker: "Naura",
          text: "Keren, {player}! Simpan cenderamata lencana Academy dan kunci peti logistik lintas wilayah ini. Besok kita siap mengantar suku cadang ke pesisir dan pegunungan bersama warga!",
        },
        {
          speaker: "System",
          text: "**CHAPTER 3 SELESAI**\n\nFase 1 (Prolog s.d. Bab 3) tuntas! **Chapter 4: Pesisir Lauh Than & Puncak Khul'Khas** kini terbuka!",
        },
      ],
      end: true,
      nextChapter: "chapter4",
      reward: {
        items: [
          { id: "naura_shard", amount: 1 },
          { id: "golden_dungeon_key", amount: 1 },
        ],
        sukamajuCoins: 500,
        pratamaDollars: 5,
        scholarshipVouchers: 10,
        exp: 400,
      },
      onComplete: {
        markCompleted: ["chapter3_complete"],
        setFlag: {
          completed_chapter3: true,
          completed_arc2: true,
          unlocked_astral_core_mystery: true,
        },
        unlockNext: "chapter4",
      },
    },
  },
};
