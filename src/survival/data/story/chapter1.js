"use strict";

module.exports = {
  chapterId: "chapter1",
  order: 1,
  arc: 1,
  arcName: "Fajar di Lembah Permata",
  region: "Desa Sukamaju & Lembah Adisha",
  title: "Chapter 1: Api Tempaan & Kebun Adisha",
  summary:
    "Mengenal Bengkel Tempa Bagas, kebun botani Ningsih, dan balai pengobatan Bidan Sari sambil mengumpulkan bekal pertamamu.",
  startScene: "start",
  nextChapter: "chapter2",
  unlockRequirement: {
    completedChapters: ["prologue"],
  },
  scenes: {
    start: {
      id: "start",
      title: "Pagi di Lembah Adisha",
      background: "desa_pagi",
      character: "naura",
      emotion: "happy",
      dialog: [
        {
          speaker: "Narrator",
          text: "Mentari pagi menyinari atap-atap kayu Desa Sukamaju di Lembah Adisha. Surat pendaftaran warga baru masih terasa hangat di sakumu.",
        },
        {
          speaker: "Naura",
          text: "{player}! Selamat pagi! Serpihan batu kristal yang kamu bawa semalam ternyata terus berdenyut pelan kalau dekat dengan bukit tambang.",
        },
        {
          speaker: "Naura",
          text: "Sebelum kita menyelidikinya lebih jauh, kamu butuh perkakas besi yang kokoh dan bekal obat dari warga desa. Ayo temui Bagas di bengkel tempa dulu!",
        },
      ],
      nextScene: "bengkel_bagas",
      autoAdvance: true,
    },

    bengkel_bagas: {
      id: "bengkel_bagas",
      title: "Bengkel Tempa Bagas",
      background: "tambang_pagi",
      character: "bagas",
      emotion: "working",
      dialog: [
        {
          speaker: "Narrator",
          text: "Dentingan palu dan bara tungku menyambut langkahmu di pelataran bengkel di kaki bukit tambang.",
        },
        {
          speaker: "Bagas",
          text: "Oi, {player}! Jadi kamu pendatang baru yang dibicarakan Pak Kades? Lihat perkakas kayumu itu, kalau dipakai menggali urat batu cadas, sebentar saja pasti retak!",
        },
        {
          speaker: "Bagas",
          text: "Bawa kayu bakar dan bijih besi mentah kemari. Aku akan mengajarimu menempa beliung besi sejati supaya kamu siap menembus gua tambang.",
        },
      ],
      choices: [
        {
          label: '"Ajari saya teknik menempa logam, Bang Bagas!"',
          nextScene: "kebun_ningsih_balai",
          effects: { affection_bagas: 3, flag: "asked_forge_technique" },
        },
        {
          label: '"Di celah mana bijih besi paling mudah digali?"',
          nextScene: "kebun_ningsih_balai",
          effects: { affection_bagas: 2, flag: "asked_ore_vein" },
        },
      ],
    },

    kebun_ningsih_balai: {
      id: "kebun_ningsih_balai",
      title: "Kebun Ningsih & Balai Bidan Sari",
      background: "desa_sukamaju/kebun_morning",
      character: "ningsih",
      emotion: "happy",
      dialog: [
        {
          speaker: "Ningsih",
          text: "Wah, {player} dan Naura mampir ke kebun! Lihat bibit stroberi dan daun sirih pagi ini, semuanya segar sekali.",
        },
        {
          speaker: "Bidan Sari",
          text: "Jangan lupa jaga tenaga, ya nak. Menebang pohon dan menambang menguras Stamina, Lapar, dan Haus. Kalau terluka di ladang atau gua, segera pakai salep atau perban.",
        },
        {
          speaker: "{player}",
          text: "Terima kasih, Ningsih dan Bidan Sari. Aku akan mengumpulkan bahan yang diminta Bagas sambil menjaga kondisiku.",
        },
      ],
      choices: [
        {
          label: '"Saya bantu rapikan bedengan dulu sebelum menambang."',
          nextScene: "gate_alat_tempa",
          effects: { affection_ningsih: 3, flag: "helped_garden_ch1" },
        },
        {
          label: '"Bu Sari, mohon ajari cara meracik salep darurat."',
          nextScene: "gate_alat_tempa",
          effects: { affection_bidan_sari: 3, flag: "learned_first_aid" },
        },
      ],
    },

    gate_alat_tempa: {
      id: "gate_alat_tempa",
      title: "Ujian Perkakas Pertama",
      background: "desa_sukamaju/warung_morning",
      character: "bagas",
      emotion: "proud",
      dialog: [
        {
          speaker: "Bagas",
          text: "Sudah siap, {player}? Tunjukkan hasil kerja kerasmu di hutan dan kaki bukit tambang. Serahkan kayu bakar untuk tungku dan bijih besi untuk bilah beliung.",
        },
        {
          speaker: "Bidan Sari",
          text: "Begitu tempaannya selesai, mampirlah ke balai sebentar. Ibu sudah menyiapkan salep penyembuh dan Pak Kades menitipkan kunci gerbang gua untukmu.",
        },
      ],
      objective: {
        id: "ch1_forge_materials",
        title: "Bekal Tempaan Bengkel Bagas",
        actionRowContext: "gathering",
        consumeItems: true,
        items: [
          {
            id: "wood",
            aliases: ["wood", "oak_wood"],
            amount: 3,
            label: "Kayu",
            hint: "Tebang pohon lewat `/survival gather chop` atau `/survival gather collect lokasi:hutan`.",
          },
          {
            id: "iron_ore",
            aliases: ["iron_ore"],
            amount: 2,
            label: "Bijih Besi",
            hint: "Gali bijih lewat `/survival gather mine` atau `/survival gather collect lokasi:tambang`.",
          },
        ],
        suggestedCommands: [
          "/survival gather chop",
          "/survival gather mine",
          "/survival gather collect",
        ],
        guidance:
          "Kumpulkan minimal **3 Kayu** dan **2 Bijih Besi** melalui aktivitas menebang/menambang, lalu klik tombol **Serahkan Bekal & Lanjut**.",
        submitLabel: "Serahkan Bekal & Tempa",
        nextScene: "complete",
      },
    },

    complete: {
      id: "complete",
      title: "Beliung Besi & Kunci Pertama",
      background: "desa_siang",
      character: "bidan_sari",
      emotion: "happy",
      dialog: [
        {
          speaker: "Narrator",
          text: "Tungku Bagas menyala terang. Dengan beberapa pukulan palu terukur, sebilah Beliung Besi Gua Tambang yang kokoh selesai ditempa untukmu.",
        },
        {
          speaker: "Bagas",
          text: "Mantap! Dengan beliung ini, dinding batu gua bukan lagi masalah. Rawat baik-baik alatmu, kawan!",
        },
        {
          speaker: "Bidan Sari",
          text: "Ini salep daun binahong untuk bekal lukamu. Pak Kades juga menitipkan Kunci Perunggu Candi Bawah Tanah. Katanya, Gatot menunggumu di gerbang gua!",
        },
        {
          speaker: "System",
          text: "**CHAPTER 1 SELESAI**\n\nHadiah diterima dan **Chapter 2: Gerbang Gua & Rahasia Tambang** kini terbuka!",
        },
      ],
      end: true,
      nextChapter: "chapter2",
      reward: {
        items: [
          { id: "iron_pickaxe", amount: 1 },
          { id: "herbal_salve", amount: 2 },
          { id: "bronze_dungeon_key", amount: 1 },
        ],
        sukamajuCoins: 150,
        exp: 110,
      },
      onComplete: {
        markCompleted: ["chapter1_complete"],
        setFlag: { completed_chapter1: true },
        unlockNext: "chapter2",
      },
    },
  },
};
