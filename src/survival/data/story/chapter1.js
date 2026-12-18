"use strict";

module.exports = {
  chapterId: "chapter1",
  order: 1,
  arc: 1,
  arcName: "Ritme Harian Sukamaju",
  region: "Desa Sukamaju",
  title: "Chapter 1: Mengenal Ritme Sukamaju",
  summary:
    "Membangun rutinitas mandiri bersama Bengkel Tempa Bagas, kebun botani Ningsih, balai pengobatan Bidan Sari, Kios Luna, dan Dermaga Tari.",
  startScene: "start",
  nextChapter: "chapter2",
  unlockRequirement: {
    completedChapters: ["prologue"],
  },
  scenes: {
    start: {
      id: "start",
      title: "Pagi di Balai Desa Sukamaju",
      background: "desa_pagi",
      character: "naura",
      emotion: "happy",
      dialog: [
        {
          speaker: "Narrator",
          text: "Mentari pagi menyinari atap-atap kayu Desa Sukamaju. Surat pendaftaran warga baru yang ditandatangani Pak Kades Tirto masih tersimpan rapi di sakumu.",
        },
        {
          speaker: "Naura",
          text: "{player}, selamat pagi! Setiap warga di Sukamaju punya ritme kerjanya sendiri sejak subuh: ada yang merawat kebun, menempa perkakas, menata kios, sampai memperbaiki jaring di dermaga.",
        },
        {
          speaker: "Naura",
          text: "Supaya aktivitasmu di desa berjalan lancar tanpa perkakas cepat rusak, ayo kita mampir dulu ke bengkel kerja Bagas di tepi jalan tambang.",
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
          text: "Dentingan palu dan hangatnya bara tungku menyambut langkahmu di pelataran bengkel di kaki bukit desa.",
        },
        {
          speaker: "Bagas",
          text: "Oi, {player}! Kamu pendatang baru yang diceritakan Pak Kades, ya? Perkakas kayu pemula itu mudah aus kalau dipakai membelah batu cadas setiap hari.",
        },
        {
          speaker: "Bagas",
          text: "Kalau kamu kumpulkan kayu bakar untuk tungku dan sedikit bijih besi mentah, nanti kuajari cara menempa beliung besi yang tahan lama untuk kerja harianmu.",
        },
      ],
      choices: [
        {
          label:
            "Ajari saya teknik merawat dan menempa alat logam, Bang Bagas.",
          nextScene: "kebun_ningsih_balai",
          effects: { affection_bagas: 3, flag: "asked_forge_technique" },
        },
        {
          label: "Di mana jalur aman untuk mencari kayu dan bijih besi?",
          nextScene: "kebun_ningsih_balai",
          effects: { affection_bagas: 2, flag: "asked_ore_vein" },
        },
        {
          label:
            "Siap! Aku mau menyapa Kios Luna dan Tari dulu sebelum bekerja.",
          nextScene: "kios_luna_pesisir",
          effects: { affection_bagas: 2, flag: "ch1_greeted_kios_pesisir" },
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
          text: "Wah, {player} mampir ke bedengan pagi! Bibit cabai rawit di bedengan tiga harus dipindah perlahan dari polybag supaya akar tunggangnya tidak putus.",
        },
        {
          speaker: "Bidan Sari",
          text: "Jangan lupa mengatur ritme istirahat, ya nak. Menebang kayu, mencangkul, dan menggali bahan menguras Stamina, Lapar, dan Haus. Sediakan selalu air minum dan kotak P3K.",
        },
        {
          speaker: "{player}",
          text: "Baik, Ningsih dan Bidan Sari. Aku jadi paham cara membagi tenaga sebelum mengumpulkan bahan untuk bengkel Bagas.",
        },
      ],
      choices: [
        {
          label: "Saya bantu rapikan bedengan dan siram bibit cabai dulu.",
          nextScene: "gate_alat_tempa",
          effects: { affection_ningsih: 3, flag: "helped_garden_ch1" },
        },
        {
          label: "Bu Sari, mohon ajari cara meracik salep P3K dasar.",
          nextScene: "gate_alat_tempa",
          effects: { affection_bidan_sari: 3, flag: "learned_first_aid" },
        },
        {
          label:
            "Boleh aku singgah sebentar melihat Kios Luna dan dermaga Tari?",
          nextScene: "kios_luna_pesisir",
          effects: { affection_ningsih: 2, flag: "ch1_explored_village_loop" },
        },
      ],
    },

    kios_luna_pesisir: {
      id: "kios_luna_pesisir",
      title: "Kios Suvenir Luna & Dermaga Tari",
      background: "desa_sukamaju/warung_morning",
      character: "luna",
      emotion: "happy",
      dialog: [
        {
          speaker: "Luna",
          character: "luna",
          emotion: "happy",
          text: "Selamat pagi, {player}! Aku baru selesai menata gantungan kayu dan suvenir kerang dari nelayan pesisir supaya kios tetap rapi menyambut tamu.",
        },
        {
          speaker: "Tari",
          character: "tari",
          emotion: "happy",
          text: "Sekalian lewat ke tepi air sini, kamu bisa melihat caraku memeriksa simpul jaring ikan sebelum pasang naik. Semua warga di sini saling bantu sesuai bidangnya!",
        },
        {
          speaker: "{player}",
          text: "Melihat kesibukan Kios Luna dan dermaga Tari membuat ritme harian Sukamaju terasa nyata dan hangat.",
        },
      ],
      choices: [
        {
          label: "Bantu Luna menata rak suvenir lalu kembali ke bengkel.",
          nextScene: "gate_alat_tempa",
          effects: { affection_luna: 3, flag: "ch1_helped_luna" },
        },
        {
          label: "Bantu Tari merapikan gulungan tali jaring sebelum ke Bagas.",
          nextScene: "gate_alat_tempa",
          effects: { affection_tari: 3, flag: "ch1_helped_tari" },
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
          text: "Sudah siap, {player}? Tunjukkan hasil kerja kerasmu di kebun tepi hutan dan kaki bukit tambang. Serahkan kayu bakar untuk tungku serta bijih besi untuk bilah beliung.",
        },
        {
          speaker: "Bidan Sari",
          text: "Begitu perkakasmu selesai ditempa, mampirlah ke balai. Ibu sudah menyiapkan salep penyembuh dan Pak Kades menitipkan kunci gerbang jalur tambang untukmu.",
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
          text: "Ini salep daun binahong untuk bekal kerjamu. Pak Kades juga menitipkan kunci akses logistik gerbang tambang. Katanya, Gatot menunggumu di pos penjagaan!",
        },
        {
          speaker: "System",
          text: "**CHAPTER 1 SELESAI**\n\nRitme dasar warga Sukamaju mulai terasa akrab. Hadiah diterima dan **Chapter 2** kini terbuka!",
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
