"use strict";

module.exports = {
  chapterId: "chapter2",
  order: 2,
  arc: 1,
  arcName: "Fajar di Lembah Permata",
  region: "Gerbang Gua Gatot, Dermaga & Tambang",
  title: "Chapter 2: Gerbang Gua & Ekspedisi Tambang",
  summary:
    "Menghadap Gatot dan Ki Prawiro di mulut gua, menyelidiki anomali karang bersama Mang Ujang dan Tari, serta menuntaskan uji lantai pertama dungeon.",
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
          text: "Berbekal beliung baru dan kunci perunggu, kamu melangkah bersama Naura menuju tebing batu tempat gerbang gua berdiri kokoh.",
        },
        {
          speaker: "Gatot",
          text: "Berhenti. Langkahmu mantap, pendatang baru. Tapi keberanian saja tidak cukup untuk melampaui mulut gua Adisha.",
        },
        {
          speaker: "Ki Prawiro",
          text: "Tenanglah, Gatot. Burung-burung hutan membisikkan bahwa anak muda ini membawa serpihan cahaya purba. Namun lorong bawah tanah memang mulai bergetar gelisah.",
        },
      ],
      choices: [
        {
          label: '"Saya siap diuji di dalam dungeon, Gatot!"',
          nextScene: "dermaga_karang",
          effects: { affection_gatot: 3, flag: "bold_at_cave_gate" },
        },
        {
          label: '"Ki Prawiro, apa yang membuat satwa hutan gelisah?"',
          nextScene: "dermaga_karang",
          effects: { affection_ki_prawiro: 3, flag: "asked_forest_omen" },
        },
      ],
    },

    dermaga_karang: {
      id: "dermaga_karang",
      title: "Anomali Dermaga & Karang",
      background: "desa_sukamaju/sungai_morning",
      character: "tari",
      emotion: "excited",
      dialog: [
        {
          speaker: "Narrator",
          text: "Sebelum masuk ke gua, Ki Prawiro memintamu mengecek aliran sungai yang bermuara ke dermaga Mang Ujang dan Tari.",
        },
        {
          speaker: "Mang Ujang",
          text: "Air pasang pagi ini membawa serbuk kristal ungu dari celah karang, nak. Ombaknya pun tidak setenang biasanya.",
        },
        {
          speaker: "Tari",
          text: "Serius nih, {player}! Pas aku menyelam tadi, pecahan batu di tasmu ikut berpendar dari tepi dermaga! Kayaknya sumber getarannya tersambung dari tambang tua ke bawah gua!",
        },
      ],
      choices: [
        {
          label: '"Ayo kita catat titik getarannya, Tari."',
          nextScene: "lorong_tambang_gaston",
          effects: { affection_tari: 3, flag: "mapped_reef_rift" },
        },
        {
          label: '"Terima kasih petunjuknya, Mang Ujang."',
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
          text: "Di pelataran terowongan tambang yang temaram, Kang Jajang tampak memeriksa dinding batu sementara sosok bertopi bundar memperhatikan dari balik tiang kayu.",
        },
        {
          speaker: "Kang Jajang",
          text: "Batu di sektor dalam makin keras dan berhawa dingin, {player}! Banyak urat tembaga ikut bergeser gara-gara retakan energi dari lantai bawah.",
        },
        {
          speaker: "Gaston",
          text: "Hehe, kalau kamu mau menembus jalur pos perbatasan menuju kota setelah menaklukkan gua, aku tahu jalurnya. Pastikan saja kemampuan tempur dan pasokan tembagamu tidak mengecewakan.",
        },
      ],
      nextScene: "gate_ujian_gua",
      autoAdvance: true,
    },

    gate_ujian_gua: {
      id: "gate_ujian_gua",
      title: "Ujian Penjaga Gua & Ekspedisi",
      background: "tambang_malam",
      character: "gatot",
      emotion: "battle",
      dialog: [
        {
          speaker: "Gatot",
          text: "Ini syarat resmiku sebelum membuka segel jalur luar lembah: capai ketangguhan Level 2, taklukkan minimal Lantai 1 Dungeon, dan bawa batu serta bijih tembaga untuk memperkuat segel gerbang.",
        },
        {
          speaker: "Naura",
          text: "Kita sudah punya Kunci Perunggu dari Pak Kades tadi! Ayo uji nyali di `/survival rpg combat dungeon`, lalu lengkapi materialnya bersama!",
        },
      ],
      objective: {
        id: "ch2_gate_trial",
        title: "Syarat Ekspedisi Gerbang Gua",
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
            hint: "Diperoleh dari jarahan `/survival rpg combat dungeon` atau beli di `/survival economy market`.",
          },
        ],
        suggestedCommands: [
          "/survival rpg combat dungeon",
          "/survival gather mine",
          "/survival economy market",
        ],
        guidance:
          "Capai **Level 2**, selesaikan minimal **Dungeon Lantai 1** (`/survival rpg combat dungeon`), dan bawa **5 Batu** serta **2 Bijih Tembaga**.",
        submitLabel: "Buktikan Ketangguhan",
        nextScene: "complete",
      },
    },

    complete: {
      id: "complete",
      title: "Jejak Cahaya di Dasar Gua",
      background: "desa_sore",
      character: "gatot",
      emotion: "respect",
      dialog: [
        {
          speaker: "Narrator",
          text: "Setelah segel batu terpasang, cahaya ungu dari kedalaman gua mereda. Gatot mengangguk hormat melihat hasil tempaan dan bukti pertarunganmu.",
        },
        {
          speaker: "Gatot",
          text: "Kamu bukan sekadar pendatang biasa. Batu di tanganmu beresonansi dengan Inti Astral di balik perbatasan Kota Pratama.",
        },
        {
          speaker: "Ki Prawiro",
          text: "Ambillah batangan baja, ikan asap bekal perjalanan, dan Kunci Perak ini. Jalan menuju perbatasan Kota Pratama kini menantimu.",
        },
        {
          speaker: "System",
          text: "**CHAPTER 2 SELESAI**\n\nArc I tuntas! **Chapter 3: Tabir Kota Pratama & Inti Astral** kini terbuka!",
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
