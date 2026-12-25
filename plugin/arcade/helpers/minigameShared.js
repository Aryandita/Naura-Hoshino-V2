"use strict";

const fs = require("node:fs");
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require("discord.js");
const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");

const rewards = {
  pemula: { coin: 25, mpBonus: 0, score: 10, time: 20000, color: "#22C55E" },
  lanjut: { coin: 35, mpBonus: 10, score: 30, time: 15000, color: "#06B6D4" },
  master: { coin: 50, mpBonus: 25, score: 50, time: 10000, color: "#A855F7" },
  grandmaster: {
    coin: 75,
    mpBonus: 50,
    score: 100,
    time: 15000,
    color: "#FFD700",
  },
};

const triviaDBFallback = require("../../../src/arcade/triviaQuestions");

function generateMath(difficulty) {
  let num1, num2, num3, question, answer;
  switch (difficulty) {
    case "pemula":
      num1 = Math.floor(Math.random() * 50) + 1;
      num2 = Math.floor(Math.random() * 50) + 1;
      if (Math.random() > 0.5) {
        question = `${num1} + ${num2}`;
        answer = num1 + num2;
      } else {
        question = `${num1} + ${num2} - ${Math.floor(num1 / 2)}`;
        answer = num1 + num2 - Math.floor(num1 / 2);
      }
      break;
    case "lanjut":
      num1 = Math.floor(Math.random() * 20) + 1;
      num2 = Math.floor(Math.random() * 15) + 1;
      question = `${num1} x ${num2}`;
      answer = num1 * num2;
      break;
    case "master":
      num1 = Math.floor(Math.random() * 20) + 10;
      num2 = Math.floor(Math.random() * 10) + 2;
      num3 = Math.floor(Math.random() * 50) + 10;
      question = `(${num1} x ${num2}) + ${num3}`;
      answer = num1 * num2 + num3;
      break;
    case "grandmaster":
      num1 = Math.floor(Math.random() * 50) + 20;
      num2 = Math.floor(Math.random() * 30) + 10;
      num3 = Math.floor(Math.random() * 100) + 50;
      question = `${num1} x ${num2} - ${num3} + 125`;
      answer = num1 * num2 - num3 + 125;
      break;
  }
  return { question, answer: answer.toString() };
}

const wordleWords = [
  "MOBIL",
  "MOTOR",
  "LAMPU",
  "BUNGA",
  "PINTU",
  "KAPAL",
  "PESAN",
  "SURAT",
  "BULAN",
  "KASUR",
  "KURSI",
  "HUTAN",
  "POHON",
  "PASIR",
  "SINGA",
  "MACAN",
  "ELANG",
  "BEBEK",
  "KATAK",
  "BADAK",
  "KAMAR",
  "KASIR",
  "PAGAR",
  "DAPUR",
  "GURUN",
  "DANAU",
  "PULAU",
  "OMBAK",
  "ANGIN",
  "HUJAN",
  "SENJA",
  "FAJAR",
  "MALAM",
  "SIANG",
  "SABUN",
  "SIKAT",
  "GARPU",
  "GELAS",
  "BAHAN",
  "TANAH",
  "TIMUR",
  "BARAT",
  "UTARA",
  "MERAH",
  "HIJAU",
  "HITAM",
  "PUTIH",
  "WARNA",
  "SUARA",
  "MUSIK",
  "RUMAH",
  "PASAR",
  "TAMAN",
  "KEBUN",
  "SAWAH",
  "GARAM",
  "CABAI",
  "BUMBU",
  "BERAS",
  "KETAN",
  "PISAU",
  "EMBER",
  "KASIH",
  "RINDU",
  "MIMPI",
  "CERIA",
  "DAMAI",
  "TEGUH",
  "BIJAK",
  "RAJIN",
  "SABAR",
  "CEPAT",
  "TEPAT",
  "HEBAT",
  "MULIA",
  "BUKIT",
  "GAJAH",
  "PANDA",
  "SEMUT",
  "LEBAH",
  "LALAT",
  "SIPUT",
  "UDANG",
  "KEONG",
  "PENYU",
  "BALON",
  "TIKET",
  "KUNCI",
  "JARUM",
  "KAWAT",
  "BALOK",
  "PAPAN",
  "KOLAM",
  "KABUT",
  "KILAT",
  "PETIR",
  "BADAI",
  "PANAS",
  "BASAH",
  "MANIS",
  "PAHIT",
  "PEDAS",
  "GURIH",
  "SEGAR",
  "HARUM",
  "WANGI",
  "INDAH",
  "BAGUS",
  "LURUS",
  "TAJAM",
  "BESAR",
  "KECIL",
  "DEKAT",
  "LEMAH",
  "SEHAT",
  "LOMBA",
  "JALAN",
  "LAMAN",
  "LAPIS",
  "LIPAT",
  "MASAK",
  "MAKAN",
  "MINUM",
  "TIDUR",
  "DUDUK",
  "TARIK",
  "AMBIL",
  "BAYAR",
  "KIRIM",
  "LIHAT",
  "TULIS",
  "BAKAR",
  "REBUS",
  "TUMIS",
  "SIRAM",
  "TANAM",
  "PANEN",
];

const anagramDB = {
  mudah: [
    "PINTU",
    "MEJA",
    "KASUR",
    "MOBIL",
    "MOTOR",
    "BOTOL",
    "KIPAS",
    "KAPAL",
    "BUKU",
    "PENA",
    "SABUN",
    "AYAM",
    "SAPI",
    "KUDA",
    "GAJAH",
    "SINGA",
    "KURSI",
    "LAMPU",
    "GELAS",
    "GARPU",
    "DANAU",
    "PULAU",
    "HUJAN",
    "ANGIN",
    "PASAR",
    "TAMAN",
    "KEBUN",
    "RUMAH",
  ],
  sulit: [
    "ASTRONOT",
    "KOMPUTER",
    "TELEVISI",
    "MIKROSKOP",
    "HELIKOPTER",
    "METEOROLOGI",
    "KONSTITUSI",
    "UNIVERSITAS",
    "PERPUSTAKAAN",
    "LABORATORIUM",
    "PELABUHAN",
    "PEGUNUNGAN",
    "PERSAHABATAN",
    "NUSANTARA",
    "PENDIDIKAN",
    "PENGEMBARA",
    "KESEMPATAN",
    "KEBIJAKSANAAN",
    "TRANSPORTASI",
    "KESEIMBANGAN",
    "PERDAGANGAN",
    "ASTRONOMI",
    "ARSITEKTUR",
    "TELEKOMUNIKASI",
    "KEBERSAMAAN",
  ],
};

const tebakGambarDB = [
  {
    url: "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=640&q=75",
    clue: "Hewan peliharaan yang mengeong",
    answer: "kucing",
    accept: ["kucing", "cat", "anak kucing"],
  },
  {
    url: "https://images.unsplash.com/photo-1494976388531-d1058494cdd8?auto=format&fit=crop&w=640&q=75",
    clue: "Kendaraan roda empat di jalan raya",
    answer: "mobil",
    accept: ["mobil", "car", "sedan"],
  },
  {
    url: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=640&q=75",
    clue: "Perangkat elektronik lipat untuk bekerja dan belajar",
    answer: "laptop",
    accept: ["laptop", "notebook", "komputer jinjing"],
  },
  {
    url: "https://images.unsplash.com/photo-1549488344-1f9b8d2bd1f3?auto=format&fit=crop&w=640&q=75",
    clue: "Mamalia darat dengan leher paling panjang",
    answer: "jerapah",
    accept: ["jerapah", "giraffe"],
  },
  {
    url: "https://images.unsplash.com/photo-1557050543-4d5f4e07ef46?auto=format&fit=crop&w=640&q=75",
    clue: "Mamalia darat terbesar yang punya belalai",
    answer: "gajah",
    accept: ["gajah", "elephant"],
  },
  {
    url: "https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&w=640&q=75",
    clue: "Hewan setia sahabat manusia yang menggonggong",
    answer: "anjing",
    accept: ["anjing", "dog", "gukguk"],
  },
  {
    url: "https://images.unsplash.com/photo-1546182990-dffeafbe841d?auto=format&fit=crop&w=640&q=75",
    clue: "Dijuluki raja hutan dengan surai lebat",
    answer: "singa",
    accept: ["singa", "lion"],
  },
  {
    url: "https://images.unsplash.com/photo-1551986782-d0169b3f8fa7?auto=format&fit=crop&w=640&q=75",
    clue: "Burung hitam putih yang tidak bisa terbang tapi jago berenang",
    answer: "penguin",
    accept: ["penguin", "pinguin"],
  },
  {
    url: "https://images.unsplash.com/photo-1564349683136-77e08dba1ef7?auto=format&fit=crop&w=640&q=75",
    clue: "Beruang hitam putih yang gemar makan bambu",
    answer: "panda",
    accept: ["panda", "beruang panda"],
  },
  {
    url: "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=640&q=75",
    clue: "Transportasi udara bersayap untuk perjalanan jauh",
    answer: "pesawat",
    accept: ["pesawat", "pesawat terbang", "kapal terbang"],
  },
  {
    url: "https://images.unsplash.com/photo-1474487548417-781cb71495f3?auto=format&fit=crop&w=640&q=75",
    clue: "Transportasi darat panjang yang berjalan di atas rel",
    answer: "kereta",
    accept: ["kereta", "kereta api", "train"],
  },
  {
    url: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=640&q=75",
    clue: "Alat berlensa untuk memotret momen berharga",
    answer: "kamera",
    accept: ["kamera", "camera", "dslr"],
  },
  {
    url: "https://images.unsplash.com/photo-1510915361894-db8b60106cb1?auto=format&fit=crop&w=640&q=75",
    clue: "Alat musik petik berdawai enam",
    answer: "gitar",
    accept: ["gitar", "guitar"],
  },
  {
    url: "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=640&q=75",
    clue: "Makanan bundar panggang asal Italia bertopping keju",
    answer: "pizza",
    accept: ["pizza", "piza"],
  },
  {
    url: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=640&q=75",
    clue: "Minuman hangat berwarna gelap dari biji sangrai",
    answer: "kopi",
    accept: ["kopi", "coffee", "cangkir kopi"],
  },
  {
    url: "https://images.unsplash.com/photo-1485965120184-e220f721d03e?auto=format&fit=crop&w=640&q=75",
    clue: "Kendaraan roda dua yang digerakkan dengan pedal",
    answer: "sepeda",
    accept: ["sepeda", "bicycle", "gowes"],
  },
  {
    url: "https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=640&q=75",
    clue: "Bagian tanaman berwarna indah yang sering mekar di taman",
    answer: "bunga",
    accept: ["bunga", "flower", "kembang"],
  },
  {
    url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=640&q=75",
    clue: "Bentang alam menjulang tinggi dengan puncak sejuk",
    answer: "gunung",
    accept: ["gunung", "mountain", "pegunungan"],
  },
  {
    url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=640&q=75",
    clue: "Tempat berpasir di tepi laut dengan ombak tenang",
    answer: "pantai",
    accept: ["pantai", "beach", "laut"],
  },
  {
    url: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=640&q=75",
    clue: "Penunjuk waktu yang dipakai di pergelangan",
    answer: "jam tangan",
    accept: ["jam tangan", "jam", "arloji", "watch"],
  },
];

const ttsDB = [
  {
    clue: "**1 Mendatar:** Ibukota negara Jepang\n**1 Menurun:** Alat untuk menulis dengan tinta",
    answer: "tokyo pena",
    id: 1,
  },
  {
    clue: "**1 Mendatar:** Mamalia darat terbesar yang punya belalai\n**1 Menurun:** Buah berduri yang di dalamnya kuning dan wangi",
    answer: "gajah durian",
    id: 2,
  },
  {
    clue: "**1 Mendatar:** Planet merah di tata surya kita\n**1 Menurun:** Makanan pokok orang Indonesia",
    answer: "mars nasi",
    id: 3,
  },
  {
    clue: "**1 Mendatar:** Minuman pagi dari biji sangrai yang populer di Kopitiam\n**1 Menurun:** Alat makan untuk menyendok kuah",
    answer: "kopi sendok",
    id: 4,
  },
  {
    clue: "**1 Mendatar:** Ibukota negara Indonesia saat ini\n**1 Menurun:** Hewan berkaki delapan yang membuat jaring",
    answer: "jakarta labalaba",
    id: 5,
  },
  {
    clue: "**1 Mendatar:** Arah terbitnya matahari di pagi hari\n**1 Menurun:** Benda langit yang bersinar di malam hari",
    answer: "timur bulan",
    id: 6,
  },
  {
    clue: "**1 Mendatar:** Alat musik tiup berlubang dari bambu\n**1 Menurun:** Wadah air hangat atau dingin untuk minum",
    answer: "suling gelas",
    id: 7,
  },
  {
    clue: "**1 Mendatar:** Tempat kapal berlabuh dan bongkar muat\n**1 Menurun:** Cahaya besar yang muncul sebelum bunyi guntur",
    answer: "pelabuhan kilat",
    id: 8,
  },
  {
    clue: "**1 Mendatar:** Buah berwarna kuning melengkung favorit monyet\n**1 Menurun:** Tempat menyimpan buku dalam jumlah sangat banyak",
    answer: "pisang perpustakaan",
    id: 9,
  },
  {
    clue: "**1 Mendatar:** Satuan waktu berisi 60 detik\n**1 Menurun:** Warna langit saat cerah di siang hari",
    answer: "menit biru",
    id: 10,
  },
  {
    clue: "**1 Mendatar:** Organ tubuh untuk memompa darah\n**1 Menurun:** Butiran halus putih di tepi pantai",
    answer: "jantung pasir",
    id: 11,
  },
  {
    clue: "**1 Mendatar:** Pakaian tradisional Indonesia bercorak khas\n**1 Menurun:** Hewan melata panjang tanpa kaki",
    answer: "batik ular",
    id: 12,
  },
  {
    clue: "**1 Mendatar:** Sumber panas alami dari dalam bumi berupa lelehan batu\n**1 Menurun:** Alat untuk melihat benda jauh di langit",
    answer: "magma teleskop",
    id: 13,
  },
  {
    clue: "**1 Mendatar:** Nama benua terbesar di dunia\n**1 Menurun:** Hewan laut bertentakel yang menyemprotkan tinta",
    answer: "asia cumi",
    id: 14,
  },
  {
    clue: "**1 Mendatar:** Rempah dapur yang membuat masakan terasa asin\n**1 Menurun:** Buah merah kecut atau manis yang sering dijadikan jus",
    answer: "garam tomat",
    id: 15,
  },
  {
    clue: "**1 Mendatar:** Benda di rumah untuk duduk santai\n**1 Menurun:** Titik tertinggi dari sebuah gunung",
    answer: "kursi puncak",
    id: 16,
  },
];

const MINIGAME_INFOS = {
  math: {
    title: "Kuis Matematika Kecepatan",
    emoji: ui.getEmoji("edu_math") || "🧮",
    description:
      "Uji seberapa cepat otakmu berhitung di bawah tekanan waktu!\n\n" +
      "**Cara Bermain:**\n" +
      "> 1. Jawab soal hitungan yang Naura berikan secepat mungkin.\n" +
      "> 2. Semakin tinggi tingkat kesulitan, semakin besar hadiah MP yang bisa kamu raih!\n" +
      "> 3. Hati-hati, jika waktu habis kamu dianggap salah lho ya~",
    tip: "Fokus dan jangan panik ya! Naura yakin kamu jago berhitung!",
  },
  trivia: {
    title: "Kuis Pengetahuan Umum AI",
    emoji: ui.getEmoji("ai_thinking") || "🧠",
    description:
      "Tantang wawasan dan pengetahuanmu bersama AI Naura!\n\n" +
      "**Cara Bermain:**\n" +
      "> 1. Naura akan memberikan pertanyaan pilihan ganda dari berbagai topik dunia.\n" +
      "> 2. Pilih salah satu tombol opsi jawaban yang menurutmu paling tepat.\n" +
      "> 3. Jawaban benar akan memberimu hadiah MP dan tambahan skor!",
    tip: "Baca soalnya pelan-pelan yaa, jangan sampai terjebak opsi tipuan!",
  },
  rps: {
    title: "Batu Gunting Kertas",
    emoji: ui.getEmoji("arcade_duel") || "✂️",
    description:
      "Permainan klasik adu insting dan keberuntungan!\n\n" +
      "**Cara Bermain:**\n" +
      "> 1. Pasang taruhan MP dan pilih lawan bermain (AI Naura atau temanmu).\n" +
      "> 2. Pilih antara Batu 🪨, Gunting ✂️, atau Kertas 📄.\n" +
      "> 3. Pemenang berhak membawa pulang seluruh taruhan MP!",
    tip: "Batu mengalahkan gunting, gunting memotong kertas, kertas membungkus batu!",
  },
  tictactoe: {
    title: "Tic-Tac-Toe Arena",
    emoji: ui.getEmoji("arcade_target") || "⭕",
    description:
      "Adu strategi kotak 3x3 klasik yang legendaris!\n\n" +
      "**Cara Bermain:**\n" +
      "> 1. Pilih kotak grid 3x3 secara bergantian dengan lawanmu.\n" +
      "> 2. Buat garis lurus 3 simbol (horizontal, vertikal, atau diagonal) untuk menang.\n" +
      "> 3. Pemain yang berhasil membuat garis lurus pertama adalah pemenangnya!",
    tip: "Kuasai kotak tengah grid terlebih dahulu untuk membuka peluang menang terbesar!",
  },
  wordle: {
    title: "Wordle 5 Huruf",
    emoji: ui.getEmoji("edu_word") || "🟩",
    description:
      "Tebak kata rahasia 5 huruf dalam 6 kesempatan!\n\n" +
      "**Arti Warna Kotak:**\n" +
      "> 🟩 Hijau: Huruf tepat di posisi yang benar\n" +
      "> 🟨 Kuning: Huruf ada di dalam kata tapi posisinya salah\n" +
      "> ⬛ Abu-abu: Huruf tidak ada di dalam kata",
    tip: "Gunakan kata pertama yang mengandung banyak vokal (A, I, U, E, O)!",
  },
  akinator: {
    title: "Akinator AI Tebak Karakter",
    emoji: ui.getEmoji("rpg_magic") || "🧞",
    description:
      "Pikirkan satu karakter anime, game, atau tokoh nyata, dan biarkan Naura menebaknya!\n\n" +
      "**Cara Bermain:**\n" +
      "> 1. Simpan satu nama tokoh di pikiranmu.\n" +
      "> 2. Jawab serangkaian pertanyaan dari Naura dengan jujur.\n" +
      "> 3. Naura akan menebak siapa tokoh yang kamu maksud!",
    tip: "Jawablah dengan yakin sesuai fakta karakter tersebut agar tebakan Naura akurat!",
  },
  hangman: {
    title: "Hangman Klasik",
    emoji: ui.getEmoji("rpg_flee") || "🪢",
    description:
      "Tebak huruf demi huruf untuk melengkapi kata rahasia!\n\n" +
      "**Cara Bermain:**\n" +
      "> 1. Tebak huruf yang ada pada kata rahasia.\n" +
      "> 2. Setiap tebakan salah akan menambah satu bagian tali gantungan.\n" +
      "> 3. Lengkapi seluruh kata sebelum kesempatan habis!",
    tip: "Tebak huruf vokal terlebih dahulu sebelum mencoba konsonan langka!",
  },
  memory: {
    title: "Memory Match Emoji",
    emoji: ui.getEmoji("hanafuda") || "🎴",
    description:
      "Uji daya ingat visualmu dengan mencocokkan pasangan kartu!\n\n" +
      "**Cara Bermain:**\n" +
      "> 1. Buka dua kartu pada grid yang disediakan.\n" +
      "> 2. Ingat posisi simbol emoji yang muncul di balik kartu.\n" +
      "> 3. Cocokkan semua pasangan kartu secepat mungkin!",
    tip: "Konsentrasi penuh dan simpan koordinat kartu di memorimu!",
  },
  tebakkata: {
    title: "Tebak Kata Anagram",
    emoji: ui.getEmoji("edu_word") || "🔠",
    description:
      "Susun huruf-huruf yang berantakan menjadi kata yang bermakna!\n\n" +
      "**Cara Bermain:**\n" +
      "> 1. Perhatikan susunan huruf yang diacak oleh Naura.\n" +
      "> 2. Ketik kata asli yang benar sebelum batas waktu habis.\n" +
      "> 3. Raih hadiah MP dan kebanggaan jika tebakanmu tepat!",
    tip: "Coba bunyikan rangkaian hurufnya di dalam hati untuk menemukan polanya!",
  },
  tebakgambar: {
    title: "Tebak Gambar Misteri",
    emoji: ui.getEmoji("ui_gallery") || "🖼️",
    description:
      "Tebak objek atau makna tersembunyi dari gambar petunjuk!\n\n" +
      "**Cara Bermain:**\n" +
      "> 1. Perhatikan gambar petunjuk yang Naura kirimkan.\n" +
      "> 2. Ketik jawaban tebakanmu di chat.\n" +
      "> 3. Siapa cepat dan tepat, dia yang menang!",
    tip: "Perhatikan detail-detail kecil pada gambar yaa!",
  },
  tts: {
    title: "Teka-Teki Silang Mini",
    emoji: ui.getEmoji("ui_notes") || "📝",
    description:
      "Isi kotak mendatar dan menurun dengan jawaban cerdasmu!\n\n" +
      "**Cara Bermain:**\n" +
      "> 1. Baca petunjuk soal mendatar dan menurun.\n" +
      "> 2. Tuliskan jawaban yang sesuai dengan jumlah huruf.\n" +
      "> 3. Lengkapi semua kotak untuk menyelesaikan TTS!",
    tip: "Kerjakan petunjuk yang paling kamu yakin terlebih dahulu!",
  },
  tod: {
    title: "Truth or Dare Party",
    emoji: ui.getEmoji("ui_mask") || "🎭",
    description:
      "Game seru penguji kejujuran dan keberanian bersama teman!\n\n" +
      "**Cara Bermain:**\n" +
      "> 1. Pilih antara **Jujur (Truth)** atau **Tantangan (Dare)**.\n" +
      "> 2. Jawab pertanyaan rahasia atau lakukan tantangan seru dari Naura.\n" +
      "> 3. Bersenang-senanglah bersama teman-teman servermu!",
    tip: "Jangan curang ya, lakukan tantangan dengan penuh percaya diri!",
  },
  blackjack: {
    title: "Blackjack 21 Kasino",
    emoji: ui.getEmoji("arcade_card") || "🃏",
    description:
      "Tantang dealer Naura dalam permainan kartu Blackjack 21 standar!\n\n" +
      "**Cara Bermain:**\n" +
      "> 1. Pasang taruhan Medali Permainan (MP) dan dapatkan 2 kartu awal.\n" +
      "> 2. Pilih **Hit** untuk menambah kartu, **Stand** untuk bertahan, **Double** untuk menggandakan taruhan, atau **Split** jika kartumu kembar.\n" +
      "> 3. Dapatkan nilai sedekat mungkin dengan 21 tanpa melebihi 21 (Bust)!\n" +
      "> 4. Dealer wajib stand pada semua nilai 17 (Hard & Soft). Natural Blackjack membayar 3:2!",
    tip: "Perhatikan kartu terbuka dealer! Jika kartu dealer bernilai 4, 5, atau 6, dealer memiliki risiko bust yang tinggi.",
  },
  typerace: {
    title: "TypeRacer Kecepatan Ketik",
    emoji: ui.getEmoji("arcade_hub") || "⌨️",
    description:
      "Uji kecepatan jari dan ketelitian mengetikmu dalam arena TypeRacer!\n\n" +
      "**Cara Bermain:**\n" +
      "> 1. Pilih tingkat kesulitan (Mudah, Sedang, Sulit) dan pasang taruhan opsional.\n" +
      "> 2. Baca teks kutipan target yang diberikan.\n" +
      "> 3. Tekan tombol **Mulai Ketik 🏁** untuk membuka jendela modal input.\n" +
      "> 4. Ketik teks secepat dan seakurat mungkin sebelum batas waktu 90 detik habis!",
    tip: "Akurasi minimal 85% wajib dipenuhi agar kecepatan WPM menghasilkan hadiah Medali Permainan (MP)!",
  },
};

async function showMinigameIntro(interaction, subcommand, onStart) {
  const info = MINIGAME_INFOS[subcommand];
  if (!info) return onStart();

  const bannerPath =
    ui.getBanner("minigame") ||
    "./assets/general/Minigame & Arcade Banner.jpeg";
  const bannerName = "minigame-banner.jpeg";
  const files = [];
  let bannerAttachmentName = null;

  if (fs.existsSync(bannerPath)) {
    files.push(new AttachmentBuilder(bannerPath, { name: bannerName }));
    bannerAttachmentName = bannerName;
  }

  const rowIntro = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`mg_intro_start_${interaction.user.id}`)
      .setLabel("Lanjutkan Bermain")
      .setEmoji(ui.parseEmoji(ui.getEmoji("arcade_hub")) || { name: "🚀" })
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`mg_intro_cancel_${interaction.user.id}`)
      .setLabel("Batal")
      .setEmoji(ui.parseEmoji(ui.getEmoji("ui_cross")) || { name: "❌" })
      .setStyle(ButtonStyle.Secondary),
  );

  const introPayload = buildContainerV2({
    accentColorHex: ui.getColor("primary") || "#FFB6C1",
    authorName: "Naura Minigames & Arcade Hub",
    title: `${info.emoji} ${info.title}`,
    iconURL: interaction.user.displayAvatarURL(),
    expression: "cheers",
    description:
      `${info.description}\n\n` +
      `${ui.getEmoji("ui_idea") || "💡"} **Tips Naura:** *${info.tip}*\n\n` +
      `Tekan tombol **Lanjutkan Bermain** di bawah jika kamu sudah siap!`,
    bannerAttachmentName,
    bannerPosition: "bottom",
    files,
    buttonsRow: rowIntro,
    footerText: ui.getFooter("core"),
  });

  const replyMsg = await interaction.editReply(introPayload);

  try {
    const confirmation = await replyMsg.awaitMessageComponent({
      filter: (i) =>
        i.user.id === interaction.user.id &&
        (i.customId === `mg_intro_start_${interaction.user.id}` ||
          i.customId === `mg_intro_cancel_${interaction.user.id}`),
      time: 60000,
    });

    if (confirmation.customId === `mg_intro_cancel_${interaction.user.id}`) {
      await confirmation.update(
        buildContainerV2({
          accentColorHex: "#EF4444",
          authorName: "Naura Minigames",
          title: "Permainan Dibatalkan",
          description:
            "Permainan dibatalkan. Panggil Naura lagi jika kamu sudah siap bermain ya!",
          footerText: ui.getFooter("core"),
        }),
      );
      return;
    }

    await confirmation.deferUpdate();
    return onStart();
  } catch (e) {
    await interaction
      .editReply(
        buildContainerV2({
          accentColorHex: "#F59E0B",
          authorName: "Naura Minigames",
          title: "Waktu Habis",
          description: "Waktu konfirmasi habis. Permainan dibatalkan otomatis.",
          footerText: ui.getFooter("core"),
        }),
      )
      .catch(() => {});
  }
}

/**
 * Baris navigasi akhir game standar Arcade (Main Lagi, Hub Arcade, Profil & Saldo).
 * @param {string} gameKey
 * @returns {ActionRowBuilder}
 */
function buildArcadeEndRow(gameKey) {
  const row = new ActionRowBuilder();
  if (gameKey && gameKey !== "duel") {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`arcade_replay_${gameKey}`)
        .setLabel("Main Lagi")
        .setStyle(ButtonStyle.Primary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("arcade"))),
    );
  }
  row.addComponents(
    new ButtonBuilder()
      .setCustomId("arcade_hub")
      .setLabel("Hub Arcade")
      .setStyle(ButtonStyle.Secondary)
      .setEmoji(ui.parseEmoji(ui.getEmoji("ui_home"))),
    new ButtonBuilder()
      .setCustomId("arcade_profile")
      .setLabel("Profil & Saldo")
      .setStyle(ButtonStyle.Secondary)
      .setEmoji(ui.parseEmoji(ui.getEmoji("users"))),
  );
  return row;
}

module.exports = {
  rewards,
  triviaDBFallback,
  generateMath,
  wordleWords,
  anagramDB,
  tebakGambarDB,
  ttsDB,
  MINIGAME_INFOS,
  showMinigameIntro,
  buildArcadeEndRow,
};
