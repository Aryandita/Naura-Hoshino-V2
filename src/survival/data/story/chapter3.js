"use strict";

module.exports = {
  chapterId: "chapter3",
  order: 3,
  arc: 2,
  arcName: "Jejak Inti Astral",
  region: "Perbatasan Hutan Pinus, Kota Pratama & Naura Academy",
  title: "Chapter 3: Tabir Kota Pratama & Misteri Inti Astral",
  summary:
    "Melintasi hutan mistis bersama Ki Ageng Joyo, menembus pos perbatasan Mayor Lucy, dan meneliti resonansi Inti Astral di Naura Academy bersama Wulan dan Prof. Habibie.",
  startScene: "start",
  nextChapter: null,
  unlockRequirement: {
    completedChapters: ["chapter2"],
  },
  scenes: {
    start: {
      id: "start",
      title: "Kabut Hutan Pinus",
      background: "hutan_sore",
      character: "ki_ageng_joyo",
      emotion: "neutral",
      dialog: [
        {
          speaker: "Narrator",
          text: "Meninggalkan Lembah Adisha ke arah utara, jalur berbatu membawamu memasuki hutan pinus purba yang diselimuti kabut tipis.",
        },
        {
          speaker: "Ki Ageng Joyo",
          text: "Angin timur sudah lebih dulu mengabarkan kedatangan pembawa pecahan Inti Astral. Kemarilah, anak muda.",
        },
        {
          speaker: "Ki Ageng Joyo",
          text: "Kabut ungu yang merembes dari reruntuhan tua mulai mengganggu keseimbangan alam. Jika kamu ingin mengetahui asal kristalmu, temui para peneliti di Kota Pratama.",
        },
      ],
      choices: [
        {
          label: '"Apa sebenarnya Inti Astral itu, Ki?"',
          nextScene: "pos_mayor_lucy",
          effects: { affection_ki_ageng_joyo: 3, flag: "asked_astral_lore" },
        },
        {
          label: '"Terima kasih atas petunjuknya, Ki Ageng."',
          nextScene: "pos_mayor_lucy",
          effects: { affection_ki_ageng_joyo: 2, flag: "humble_traveler" },
        },
      ],
    },

    pos_mayor_lucy: {
      id: "pos_mayor_lucy",
      title: "Barikade Pos Perbatasan",
      background: "kota_pagi",
      character: "mayor_lucy",
      emotion: "neutral",
      dialog: [
        {
          speaker: "Narrator",
          text: "Di gerbang perbatasan menuju kawasan metropolitan Kota Pratama, Mayor Lucy berdiri memeriksa laporan patroli bersama prajurit pos.",
        },
        {
          speaker: "Mayor Lucy",
          text: "Wajah baru dari Lembah Adisha? Pengawasan perbatasan sedang diperketat karena anomali energi di sektor gua dan akademi.",
        },
        {
          speaker: "Naura",
          text: "Mayor Lucy! {player} sudah melewati ujian Gatot di gerbang gua dan membawa bukti pecahan kristal yang sedang diselidiki Prof. Habibie!",
        },
        {
          speaker: "Mayor Lucy",
          text: "Baik. Jika kamu memang datang untuk membantu riset stabilitas kota, silakan langsung menuju perpustakaan Naura Academy.",
        },
      ],
      nextScene: "perpustakaan_academy",
      autoAdvance: true,
    },

    perpustakaan_academy: {
      id: "perpustakaan_academy",
      title: "Arsip Terlarang Naura Academy",
      background: "kota_pratama/perpustakaan_afternoon",
      character: "wulan",
      emotion: "surprised",
      dialog: [
        {
          speaker: "Narrator",
          text: "Di ruang arsip lantai atas Naura Academy, Wulan sang pustakawati dan Prof. Habibie meneliti serpihan kristalmu di atas meja pengukur resonansi.",
        },
        {
          speaker: "Wulan",
          text: "I-ini... pola getarannya sama persis dengan sketsa prasasti di naskah kuno Lembah Astral yang kusimpan di rak terlarang!",
        },
        {
          speaker: "Prof. Habibie",
          text: "Menarik sekali. Secara teoretis, serpihan ini adalah fragmen penstabil **Inti Astral**. Untuk menyelaraskan kompas resonansinya menuju ekspedisi Istana Draken, kita butuh pengantar logam baja dan kristal mineral murni.",
        },
      ],
      choices: [
        {
          label: '"Bantu saya kalibrasi alatnya, Prof. Habibie dan Wulan!"',
          nextScene: "gate_kalibrasi_astral",
          effects: {
            affection_wulan: 3,
            affection_prof_habibie: 2,
            flag: "agreed_calibration",
          },
        },
        {
          label: '"Apakah Istana Draken sumber kebocoran energi ini?"',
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
      title: "Kalibrasi Resonansi Inti Astral",
      background: "academy_siang",
      character: "prof_habibie",
      emotion: "lecturing",
      dialog: [
        {
          speaker: "Prof. Habibie",
          text: "Untuk menyalakan alat kalibrasi Inti Astral, persiapkan dirimu hingga Level 3, tembus Dungeon Lantai 2, lalu serahkan 1 Batangan Baja dan 2 Mineral/Kristal Langka sebagai konduktor.",
        },
        {
          speaker: "Wulan",
          text: "Kalau batangan bajanya sudah kamu dapat dari Gatot, tinggal cari mineral perak atau kristal dari tambang atau dungeon ya, {player}!",
        },
      ],
      objective: {
        id: "ch3_astral_calibration",
        title: "Kalibrasi Kompas Inti Astral",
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
            label: "Mineral/Kristal Langka (Bijih Perak / Kristal / Berlian)",
            hint: "Gali di `/survival gather mine`, jarahan `/survival rpg combat dungeon`, atau beli `refined_aetherium` di `/survival economy shop`.",
          },
        ],
        suggestedCommands: [
          "/survival rpg combat dungeon",
          "/survival gather mine",
          "/survival life craft",
        ],
        guidance:
          "Capai **Level 3**, capai **Dungeon Lantai 3+** (selesaikan lantai 2 via `/survival rpg combat dungeon`), dan bawa **1 Batangan Baja** serta **2 Mineral/Kristal Langka**.",
        submitLabel: "Kalibrasi Inti Astral",
        nextScene: "complete",
      },
    },

    complete: {
      id: "complete",
      title: "Resonansi Cahaya Terungkap",
      background: "kota_pratama/perpustakaan_evening",
      character: "naura",
      emotion: "magical",
      dialog: [
        {
          speaker: "Narrator",
          text: "Begitu batangan baja dan kristal konduktor dipasang pada meja resonansi, serpihan batu di tanganmu melayang lembut dan memancarkan peta cahaya menuju kawah Istana Draken.",
        },
        {
          speaker: "Prof. Habibie",
          text: "Berhasil! Koordinat sumber retakan Inti Astral telah terkunci di balik Gerbang Kencana Istana Draken.",
        },
        {
          speaker: "Naura",
          text: "Sekarang kita tahu tujuan kita sebenarnya, {player}! Simpan Serpih Naura dan Kunci Kencana ini baik-baik. Apa pun tantangan di depan nanti, kita akan menghadapinya bersama!",
        },
        {
          speaker: "System",
          text: "**CHAPTER 3 SELESAI**\n\nMisteri Inti Astral Arc II telah terbuka! Teruskan peningkatan kekuatanmu di Naura Wilds dengan `/survival` untuk ekspedisi berikutnya.",
        },
      ],
      end: true,
      nextChapter: null,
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
        unlockNext: null,
      },
    },
  },
};
