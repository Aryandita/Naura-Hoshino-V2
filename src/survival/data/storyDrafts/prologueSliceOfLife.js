"use strict";

// Naskah versioned prolog slice-of-life dengan latar, stage multi-karakter, dan efek pilihan.
const scene = (speaker, text, nextScene, extra = {}) => ({
  speaker,
  text,
  nextScene,
  ...extra,
});
const choice = (label, nextScene, extra = {}) => ({
  label,
  nextScene,
  ...extra,
});

module.exports = {
  chapterId: "prologue_slice_of_life_v1",
  title: "Hari Pertama di Sukamaju",
  startScene: "start",
  scenes: {
    start: scene(
      "Aku",
      "Kendaraan yang kutumpangi berhenti di tepi jalan. Aku turun sambil membawa barang-barangku dan melihat papan bertuliskan Sukamaju.",
      "naura",
      {
        background: "desa_pagi",
        location: "Gerbang Desa Sukamaju",
        character: "naura",
        emotion: "happy",
        stage: [
          {
            id: "naura",
            name: "Naura",
            emotion: "happy",
            speaking: false,
            position: "right",
          },
        ],
      },
    ),
    naura: scene(
      "Naura",
      "Halo, kamu yang baru tiba, ya? Aku Naura. Perjalanannya bagaimana?",
      "first_choice",
      {
        background: "desa_pagi",
        location: "Jalan Utama Sukamaju",
        character: "naura",
        emotion: "happy",
        stage: [
          {
            id: "naura",
            name: "Naura",
            emotion: "happy",
            speaking: true,
            position: "center",
          },
        ],
      },
    ),
    first_choice: scene(
      "Aku",
      "Aku menyesuaikan letak tasku dan melihat ke arah jalan desa.",
      null,
      {
        background: "desa_pagi",
        location: "Jalan Utama Sukamaju",
        character: "naura",
        emotion: "neutral",
        stage: [
          {
            id: "naura",
            name: "Naura",
            emotion: "neutral",
            speaking: false,
            position: "center",
          },
        ],
        choices: [
          choice("Lihat tempat tinggal", "home", {
            effects: {
              affection: { naura: 1 },
              flags: { prologue_first_choice: "home" },
            },
          }),
          choice("Duduk sebentar", "rest", {
            effects: {
              affection: { naura: 1 },
              flags: { prologue_first_choice: "rest" },
            },
          }),
        ],
      },
    ),
    home: scene(
      "Naura",
      "Boleh. Tempatnya tidak jauh dari sini. Aku antar, ya.",
      "village_hall",
      {
        background: "desa_sukamaju/warung_morning",
        location: "Permukiman Sukamaju",
        character: "naura",
        emotion: "neutral",
        stage: [
          {
            id: "naura",
            name: "Naura",
            emotion: "neutral",
            speaking: true,
            position: "center",
          },
        ],
      },
    ),
    rest: scene(
      "Naura",
      "Tentu. Ada bangku di dekat warung. Kita bisa berangkat setelah kamu siap.",
      "village_hall",
      {
        background: "desa_sukamaju/warung_morning",
        location: "Bangku Dekat Warung",
        character: "naura",
        emotion: "tender",
        stage: [
          {
            id: "naura",
            name: "Naura",
            emotion: "tender",
            speaking: true,
            position: "center",
          },
        ],
      },
    ),
    village_hall: scene(
      "Aku",
      "Setelah itu, aku dan Naura mampir ke balai desa. Seorang pria menyambut kami dari balik meja.",
      "tirto",
      {
        background: "desa_sukamaju/warung_morning",
        location: "Balai Desa Sukamaju",
        character: "kades_tirto",
        emotion: "official",
        stage: [
          {
            id: "naura",
            name: "Naura",
            emotion: "neutral",
            speaking: false,
            position: "left",
          },
          {
            id: "kades_tirto",
            name: "Pak Kades Tirto",
            emotion: "official",
            speaking: false,
            position: "right",
          },
        ],
      },
    ),
    tirto: scene(
      "Pak Kades Tirto",
      "Selamat datang di Sukamaju. Tidak perlu mengenal semuanya hari ini. Kalau ada yang ingin ditanyakan, silakan mampir.",
      "activities",
      {
        background: "desa_sukamaju/warung_morning",
        location: "Balai Desa Sukamaju",
        character: "kades_tirto",
        emotion: "happy",
        stage: [
          {
            id: "naura",
            name: "Naura",
            emotion: "happy",
            speaking: false,
            position: "left",
          },
          {
            id: "kades_tirto",
            name: "Pak Kades Tirto",
            emotion: "happy",
            speaking: true,
            position: "right",
          },
        ],
      },
    ),
    activities: scene(
      "Aku",
      "Di dekat pintu, kulihat papan berisi catatan kegiatan warga. Aku memilih tempat yang ingin kukunjungi terlebih dahulu.",
      null,
      {
        background: "desa_siang",
        location: "Papan Kegiatan Warga",
        character: "naura",
        emotion: "neutral",
        stage: [
          {
            id: "naura",
            name: "Naura",
            emotion: "neutral",
            speaking: false,
            position: "left",
          },
          {
            id: "kades_tirto",
            name: "Pak Kades Tirto",
            emotion: "relaxed",
            speaking: false,
            position: "right",
          },
        ],
        choices: [
          choice("Kunjungi kebun", "garden", {
            effects: {
              affection: { ningsih: 2 },
              flags: { prologue_visited_area: "garden" },
            },
          }),
          choice("Kunjungi bengkel", "workshop", {
            effects: {
              affection: { bagas: 2 },
              flags: { prologue_visited_area: "workshop" },
            },
          }),
          choice("Kunjungi pasar", "market", {
            effects: {
              affection: { luna_gacha: 2 },
              flags: { prologue_visited_area: "market" },
            },
          }),
          choice("Kunjungi pesisir", "coast", {
            effects: {
              affection: { tari: 2 },
              flags: { prologue_visited_area: "coast" },
            },
          }),
        ],
      },
    ),
    garden: scene(
      "Ningsih",
      "Halo. Aku Ningsih. Aku sedang menata bibit, tapi masih ada beberapa yang harus kupindahkan. Kalau kamu ingin melihat-lihat, silakan.",
      "garden_self",
      {
        background: "desa_sukamaju/kebun_morning",
        location: "Kebun Sukamaju",
        character: "ningsih",
        emotion: "shy",
        stage: [
          {
            id: "ningsih",
            name: "Ningsih",
            emotion: "shy",
            speaking: true,
            position: "center",
          },
        ],
      },
    ),
    garden_self: scene(
      "Aku",
      "Aku melihat barisan pot kecil di sampingnya. Aku ingin mengenal kebun ini lebih jauh.",
      "return_home",
      {
        background: "desa_sukamaju/kebun_morning",
        location: "Kebun Sukamaju",
        character: "ningsih",
        emotion: "working",
        stage: [
          {
            id: "ningsih",
            name: "Ningsih",
            emotion: "working",
            speaking: false,
            position: "right",
          },
        ],
      },
    ),
    workshop: scene(
      "Bagas",
      "Aku Bagas. Kalau mau melihat bengkel, hati-hati dengan perkakas di dekat meja. Aku sedang membereskannya.",
      "workshop_self",
      {
        background: "tambang_pagi",
        location: "Bengkel Tempa Bagas",
        character: "bagas",
        emotion: "working",
        stage: [
          {
            id: "bagas",
            name: "Bagas",
            emotion: "working",
            speaking: true,
            position: "center",
          },
        ],
      },
    ),
    workshop_self: scene(
      "Aku",
      "Aku melihat beberapa perkakas tersusun di meja kerja. Sepertinya aku bisa belajar banyak di sini.",
      "return_home",
      {
        background: "tambang_pagi",
        location: "Bengkel Tempa Bagas",
        character: "bagas",
        emotion: "neutral",
        stage: [
          {
            id: "bagas",
            name: "Bagas",
            emotion: "neutral",
            speaking: false,
            position: "right",
          },
        ],
      },
    ),
    market: scene(
      "Luna",
      "Hai, aku Luna! Aku sedang menata aksesori untuk lapak. Kalau penasaran, kamu boleh melihat-lihat dulu.",
      "market_self",
      {
        background: "desa_siang",
        location: "Pasar Desa Sukamaju",
        character: "luna",
        emotion: "happy",
        stage: [
          {
            id: "luna",
            name: "Luna",
            emotion: "happy",
            speaking: true,
            position: "center",
          },
        ],
      },
    ),
    market_self: scene(
      "Aku",
      "Aku memperhatikan lapak-lapak yang mulai dibuka. Aku ingin kembali ketika pasar lebih ramai.",
      "return_home",
      {
        background: "desa_siang",
        location: "Pasar Desa Sukamaju",
        character: "luna",
        emotion: "working",
        stage: [
          {
            id: "luna",
            name: "Luna",
            emotion: "working",
            speaking: false,
            position: "right",
          },
        ],
      },
    ),
    coast: scene(
      "Tari",
      "Hai! Aku Tari. Mang Ujang sedang memeriksa perahunya. Kalau mau mendekat, hati-hati, papannya agak licin.",
      "coast_self",
      {
        background: "dermaga_mang_ujang",
        location: "Dermaga Pesisir",
        character: "tari",
        emotion: "happy",
        stage: [
          {
            id: "mang_ujang",
            name: "Mang Ujang",
            emotion: "working",
            speaking: false,
            position: "left",
          },
          {
            id: "tari",
            name: "Tari",
            emotion: "happy",
            speaking: true,
            position: "right",
          },
        ],
      },
    ),
    coast_self: scene(
      "Aku",
      "Aku berhenti di tepi dermaga dan melihat Mang Ujang bekerja. Aku ingin mengenal tempat ini lebih jauh.",
      "return_home",
      {
        background: "dermaga_mang_ujang",
        location: "Dermaga Pesisir",
        character: "mang_ujang",
        emotion: "working",
        stage: [
          {
            id: "mang_ujang",
            name: "Mang Ujang",
            emotion: "working",
            speaking: false,
            position: "left",
          },
          {
            id: "tari",
            name: "Tari",
            emotion: "casual",
            speaking: false,
            position: "right",
          },
        ],
      },
    ),
    return_home: scene(
      "Aku",
      "Hari mulai sore. Aku berjalan pulang dan bertemu Naura di jalan.",
      "evening_naura",
      {
        background: "desa_sore",
        location: "Jalan Pulang Sukamaju",
        character: "naura",
        emotion: "neutral",
        stage: [
          {
            id: "naura",
            name: "Naura",
            emotion: "neutral",
            speaking: false,
            position: "center",
          },
        ],
      },
    ),
    evening_naura: scene(
      "Naura",
      "Bagaimana hari pertamamu? Kalau belum ingin cerita sekarang juga tidak apa-apa.",
      "journal",
      {
        background: "desa_sore",
        location: "Jalan Pulang Sukamaju",
        character: "naura",
        emotion: "tender",
        stage: [
          {
            id: "naura",
            name: "Naura",
            emotion: "tender",
            speaking: true,
            position: "center",
          },
        ],
      },
    ),
    journal: scene(
      "Aku",
      "Sesampainya di tempat tinggal, aku membuka jurnal. Hal pertama yang ingin kucatat adalah...",
      null,
      {
        background: "desa_malam",
        location: "Kamar Singgah",
        character: "naura",
        emotion: "tender",
        stage: [],
        choices: [
          choice("Suasana desa", "journal_place", {
            effects: { flags: { prologue_journal_focus: "place" } },
          }),
          choice("Orang yang kutemui", "journal_people", {
            effects: { flags: { prologue_journal_focus: "people" } },
          }),
          choice("Kegiatan yang ingin kucoba", "journal_activity", {
            effects: { flags: { prologue_journal_focus: "activity" } },
          }),
        ],
      },
    ),
    journal_place: scene(
      "Aku",
      "Aku menulis beberapa baris tentang suasana desa.",
      "finish",
      {
        background: "desa_malam",
        location: "Kamar Singgah",
        character: "naura",
        emotion: "neutral",
        stage: [],
      },
    ),
    journal_people: scene(
      "Aku",
      "Aku menulis beberapa baris tentang orang yang kutemui.",
      "finish",
      {
        background: "desa_malam",
        location: "Kamar Singgah",
        character: "naura",
        emotion: "neutral",
        stage: [],
      },
    ),
    journal_activity: scene(
      "Aku",
      "Aku menulis kegiatan yang ingin kucoba nanti.",
      "finish",
      {
        background: "desa_malam",
        location: "Kamar Singgah",
        character: "naura",
        emotion: "neutral",
        stage: [],
      },
    ),
    finish: scene(
      "Aku",
      "Aku menutup jurnal dan meletakkannya di dekat barang-barangku. Besok, aku bisa melanjutkan mengenal Sukamaju.",
      null,
      {
        background: "desa_malam",
        location: "Malam Pertama di Sukamaju",
        character: "naura",
        emotion: "happy",
        stage: [
          {
            id: "naura",
            name: "Naura",
            emotion: "happy",
            speaking: false,
            position: "right",
          },
        ],
        end: true,
      },
    ),
  },
};
