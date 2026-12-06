"use strict";

// Sapaan ditulis untuk identitas NPC, tanpa memanggil layanan AI.
const greetings = {
  luna_gacha: "Halo! Mau melihat koleksi kosmetik yang baru datang?",
  kades_tirto:
    "Selamat datang. Jika ada yang kamu perlukan di desa, sampaikan saja.",
  ningsih: "Halo. Bunga-bunga di sini sedang tumbuh bagus, mau lihat?",
  bidan_sari: "Bagaimana keadaanmu? Jangan lupa istirahat kalau tubuhmu lelah.",
  bu_ratna: "Senang bertemu lagi. Ada hal baru yang kamu pelajari hari ini?",
  tari: "Hei! Ombaknya bagus hari ini. Berani ikut ke pesisir?",
  bagas: "Peralatanmu masih kuat? Bawa kemari kalau perlu ditempa.",
  mang_ujang: "Duduklah sebentar. Memancing mengajarkan kita sabar menunggu.",
  kang_jajang: "Mau ke tambang? Periksa dulu bekal dan beliungmu.",
  ki_prawiro:
    "Tenang saja. Hewan bisa merasakan kalau kita datang sebagai teman.",
  gatot: "Gua itu berbahaya. Masuklah hanya setelah kamu siap.",
  budi: "Halo! Sudah menjelajahi tempat baru hari ini?",
  siti: "Hai! Kalau bertemu bunga cantik, ceritakan kepadaku ya.",
  naura: "Halo! Bagaimana petualanganmu? Aku senang kamu mampir.",
  pak_damar:
    "Selamat datang! Lihat-lihat dulu daganganku, siapa tahu ada yang kamu cari.",
  prof_habibie:
    "Selamat datang. Pertanyaan apa yang ingin kamu pelajari hari ini?",
  pak_anif: "Selamat datang. Ada urusan administrasi yang bisa saya bantu?",
  mbak_rini: "Mencari barang menarik? Coba lihat penawaran yang tersedia.",
  suster_maya: "Halo, apakah ada yang perlu diperiksa? Kesehatanmu penting.",
  laras: "Selamat datang di kafe. Mau istirahat sejenak?",
  wulan: "Silakan masuk. Ada buku atau cerita yang sedang kamu cari?",
  dokter_wira: "Selamat datang. Ceritakan keluhanmu agar aku bisa membantu.",
  bupati_rahmat:
    "Senang bertemu warga yang aktif. Bagaimana keadaan di sekitarmu?",
  bripka_agus: "Selamat beraktivitas. Tetap berhati-hati di jalan, ya.",
  pak_yanto: "Selamat datang. Ada keperluan yang bisa saya bantu?",
  asep: "Halo! Perjalanan jauh? Pastikan kendaraanmu siap sebelum berangkat.",
  shino_hoshino:
    "Hai! Sudah bertemu Naura hari ini? Ceritakan petualanganmu juga, dong.",
  mayor_lucy:
    "Perbatasan masih aman. Siapkan perlengkapan sebelum melanjutkan perjalanan.",
  ki_ageng_joyo:
    "Duduklah sejenak. Kadang tubuh dan pikiran sama-sama perlu ditenangkan.",
  gaston: "Kamu punya urusan di sini? Bicaralah pelan-pelan.",
  mbak_siti: "Jamu hangat, mau? Semoga badanmu tetap segar untuk beraktivitas.",
  kang_deden:
    "Di tambang, pengalaman penting. Tapi jangan pernah lupakan keselamatan.",
  syeikh_malik:
    "Selamat datang, pengelana. Beristirahatlah sebelum menempuh perjalanan lagi.",
  elsa_frost:
    "Kristal es ini rapuh. Perhatikan baik-baik cara aku memegangnya.",
  boris_es:
    "Salju bisa menyembunyikan jejak. Perhatikan langkahmu di luar sana.",
  fatimah_salju: "Tanganmu dingin? Duduklah, aku sedang menyeduh teh hangat.",
  pandai_es_tarek:
    "Kristal dingin perlu ditempa dengan sabar. Mau melihat hasilnya?",
  lama_norbu:
    "Selamat datang. Luangkan waktu untuk bernapas dan menenangkan pikiran.",
  dara_rimba:
    "Selamat datang di rimba. Kita boleh menjelajah, asal menjaga hutan ini.",
  pak_wojo:
    "Dengarkan suara hutan. Kadang itu peringatan terbaik bagi pemburu.",
  kakek_danu:
    "Getah damar perlu waktu untuk terkumpul. Duduklah, jangan tergesa-gesa.",
  embun_puri:
    "Aku sedang memilah tanaman obat. Jangan sentuh yang belum kamu kenal, ya.",
  raden_bram: "Salam, pengelana. Semoga jalanmu aman melewati rimba.",
  kapten_reza:
    "Selamat datang di dermaga! Periksa cuaca sebelum kita berlayar.",
  nyai_bahari: "Laut memberi banyak kepada kita. Jangan lupa menghormatinya.",
  doro_penyelam: "Kedalaman laut menyimpan banyak hal. Sudah siap menyelam?",
  mbok_darmi: "Ikan bakarnya masih hangat. Mampirlah kalau kamu lapar.",
  laksamana_bayu:
    "Patroli sedang berjalan. Laporkan jika melihat bahaya di laut.",
  gargoyle_malakor:
    "Selamat datang di Terminal Kargo Kota Pratama. Pastikan segel muatan dan dokumen perjalananmu lengkap.",
  koperasi_draken:
    "Stok logistik koperasi di tepi jurang selalu siap untuk penjelajah Neo-Abyss. Cek daftar sebelum turun.",
  nadia:
    "Selamat pagi di loket informasi! Mau cek jadwal bus ke Sukamaju atau kapal ke Lauh Than?",
  raka: "Halo... cahaya pegunungan Khul'Khas hari ini tenang sekali. Kalau butuh kamar hangat untuk beristirahat, penginapan kami selalu siap.",
  mira: "Selamat datang di Koperasi Dha Mhai! Kami baru saja menimbang hasil panen kopi dan sayur dari kebun warga.",
  dimas:
    "Hai! Mesin perahu di dermaga baru saja kubersihkan karburatornya. Mau ikut melihat persiapan pelayaran?",
};

function getGreeting(npcId, relationshipLevel = 0, hour = null) {
  const greeting = greetings[npcId];
  if (!greeting) return null;
  const closeness = relationshipLevel >= 2 ? " Senang bertemu lagi." : "";
  const time =
    Number.isInteger(hour) && (hour < 5 || hour >= 20)
      ? " Hati-hati kalau bepergian malam ini."
      : "";
  return `${greeting}${closeness}${time}`;
}

module.exports = { greetings, getGreeting };
