"use strict";

module.exports = {
  chapterId: "chapter2",
  order: 2,
  arc: 1,
  arcName: "Ritme Harian Sukamaju",
  region: "Gerbang Tambang Gatot, Dermaga & Terowongan Timur",
  title: "Chapter 2: Jalan ke Kota Pratama & Ekspedisi Tambang",
  summary:
    "Memeriksa kelayakan jalur tambang bersama Gatot dan Ki Prawiro, memantau arus muara dermaga bersama Mang Ujang dan Tari, serta menyiapkan pasokan batu dan tembaga menuju Kota Pratama.",
  startScene: "start",
  nextChapter: "chapter3",
  unlockRequirement: {
    completedChapters: ["chapter1"],
  },
  scenes: {
    start: {
      id: "start",
      title: "Gerbang Gua Timur",
      background: "hutan_pagi",
      character: "gatot",
      emotion: "guarding",
      dialog: [
        {
          speaker: "Narrator",
          text: "Berbekal beliung besi tempa dan kunci logistik dari Pak Kades, kamu melangkah bersama Naura menuju pos pemeriksaan jalur tambang di kaki bukit timur.",
        },
        {
          speaker: "Gatot",
          text: "Berhenti sebentar. Beliungmu sudah kokoh, pendatang baru. Tapi keselamatan kerja di dalam terowongan tetap syarat utama sebelum kami izinkan melintas.",
        },
        {
          speaker: "Ki Prawiro",
          text: "Sabar, Gatot. Pagi ini burung hutan dan ternak sempat ramai karena getaran longsor kecil di tebing kapur semalam, bukan karena hal aneh. Tetap cek jalur airnya juga, ya.",
        },
      ],
      choices: [
        {
          label: '"Saya siap menjalani uji kesiapan kerja lapangan, Gatot!"',
          nextScene: "dermaga_karang",
          effects: { affection_gatot: 3, flag: "bold_at_cave_gate" },
        },
        {
          label:
            '"Ki Prawiro, bagian tebing mana yang sempat longsor semalam?"',
          nextScene: "dermaga_karang",
          effects: { affection_ki_prawiro: 3, flag: "asked_forest_omen" },
        },
      ],
    },

    dermaga_karang: {
      id: "dermaga_karang",
      title: "Pengecekan Muara Dermaga",
      background: "desa_sukamaju/sungai_morning",
      character: "tari",
      emotion: "excited",
      dialog: [
        {
          speaker: "Narrator",
          text: "Sebelum menuruni terowongan kerja, Ki Prawiro memintamu meninjau aliran sungai hulu yang bermuara ke dermaga Mang Ujang dan Tari.",
        },
        {
          speaker: "Mang Ujang",
          text: "Air pasang pagi ini membawa endapan lumpur mineral dari lereng bukit, nak. Arusnya agak keruh setelah hujan malam.",
        },
        {
          speaker: "Tari",
          text: "Betul banget, {player}! Pas aku mengecek tiang dermaga tadi, kelihatan bekas gerusan air dari parit pembuangan area tambang lama.",
        },
      ],
      choices: [
        {
          label: '"Ayo kita catat debit arus dan kondisi tiang dermaga, Tari."',
          nextScene: "lorong_tambang_gaston",
          effects: { affection_tari: 3, flag: "mapped_reef_rift" },
        },
        {
          label: '"Terima kasih catatan cuacanya, Mang Ujang."',
          nextScene: "lorong_tambang_gaston",
          effects: { affection_mang_ujang: 3, flag: "respected_ujang_advice" },
        },
      ],
    },

    lorong_tambang_gaston: {
      id: "lorong_tambang_gaston",
      title: "Lorong Tambang & Kesepakatan",
      background: "tambang_sore",
      character: "gaston",
      emotion: "neutral",
      dialog: [
        {
          speaker: "Narrator",
          text: "Di pelataran terowongan tambang yang temaram, Kang Jajang tampak memeriksa penyangga kayu sementara Gaston mencatat pasokan logam daur ulang di buku kasnya.",
        },
        {
          speaker: "Kang Jajang",
          text: "Batuan di sektor dalam memang padat, {player}! Kita perlu batu kali penahan dinding dan bijih tembaga buat mengganti sambungan pipa air bengkel.",
        },
        {
          speaker: "Gaston",
          text: "Hehe, kalau kamu berencana mengantar pesanan bahan ke bengkel suku cadang Kota Pratama setelah ini, aku tahu rute angkutnya. Pastikan saja fisikmu siap dan pasokan tembaganya lengkap.",
        },
      ],
      nextScene: "gate_ujian_gua",
      autoAdvance: true,
    },

    gate_ujian_gua: {
      id: "gate_ujian_gua",
      title: "Ujian Kesiapan Jalur & Pasokan",
      background: "tambang_malam",
      character: "gatot",
      emotion: "battle",
      dialog: [
        {
          speaker: "Gatot",
          text: "Ini syarat keselamatan sebelum kamu melintas jauh menuju jalan raya Kota Pratama: capai ketahanan Level 2, selesaikan ekspedisi lapangan sektor pertama, serta siapkan batu dan bijih tembaga.",
        },
        {
          speaker: "Naura",
          text: "Kita sudah punya kunci logistik dari Pak Kades tadi! Yuk selesaikan uji lapangan lewat `/survival rpg combat dungeon`, lalu kumpulkan bahannya bersama!",
        },
      ],
      objective: {
        id: "ch2_gate_trial",
        title: "Syarat Kesiapan Jalur Tambang & Kota",
        actionRowContext: "combat",
        minLevel: 2,
        minDungeonFloor: 2,
        consumeItems: true,
        items: [
          {
            id: "stone",
            aliases: ["stone", "stone_pebble"],
            amount: 5,
            label: "Batu",
            hint: "Dapatkan batu lewat `/survival gather mine` atau `/survival gather collect lokasi:tambang`.",
          },
          {
            id: "copper_ore",
            aliases: ["copper_ore"],
            amount: 2,
            label: "Bijih Tembaga",
            hint: "Diperoleh dari `/survival rpg combat dungeon` atau beli di `/survival economy market`.",
          },
        ],
        suggestedCommands: [
          "/survival rpg combat dungeon",
          "/survival gather mine",
          "/survival economy market",
        ],
        guidance:
          "Capai **Level 2**, selesaikan minimal **Sektor/Lantai 1** (`/survival rpg combat dungeon`), dan bawa **5 Batu** serta **2 Bijih Tembaga**.",
        submitLabel: "Serahkan Pasokan",
        nextScene: "complete",
      },
    },

    complete: {
      id: "complete",
      title: "Surat Jalan Menuju Kota Pratama",
      background: "desa_sore",
      character: "gatot",
      emotion: "respect",
      dialog: [
        {
          speaker: "Narrator",
          text: "Setelah batu penyangga terpasang rapi dan aliran parit aman kembali, Gatot memeriksa buku catatan K3 lalu mengangguk puas.",
        },
        {
          speaker: "Gatot",
          text: "Kerja yang solid dan teliti. Laporanmu bisa menjadi dasar perbaikan jalur angkut sebelum rombongan desa berangkat ke Kota Pratama.",
        },
        {
          speaker: "Ki Prawiro",
          text: "Ambillah batangan baja pesanan bengkel, ikan asap bekal perjalanan, dan surat akses sektor lanjutan ini. Jalan menuju perbatasan Kota Pratama sudah terbuka untukmu.",
        },
        {
          speaker: "System",
          text: "**CHAPTER 2 SELESAI**\n\nJalur menuju kota sudah siap! **Chapter 3: Kota Pratama & Riset Naura Academy** kini terbuka!",
        },
      ],
      end: true,
      nextChapter: "chapter3",
      reward: {
        items: [
          { id: "steel_ingot", amount: 1 },
          { id: "smoked_fish", amount: 2 },
          { id: "silver_dungeon_key", amount: 1 },
        ],
        sukamajuCoins: 300,
        exp: 250,
      },
      onComplete: {
        markCompleted: ["chapter2_complete"],
        setFlag: { completed_chapter2: true, completed_arc1: true },
        unlockNext: "chapter3",
      },
    },
  },
};
