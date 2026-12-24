"use strict";

const { FRAGMENT, COIN, COUPON } = require("../engines/currency");

// Setiap toko dimiliki NPC/pengelola wilayah dengan karakter dan katalog regionalnya.
// Penanda dialog: {nama}, {barang}, {harga}, {saldo}, {kurang}

const SHOPS = {
  desa: {
    key: "desa",
    npcId: "pak_damar",
    shopName: "Warung & Koperasi Pak Damar (Desa Sukamaju)",
    currency: FRAGMENT,
    accentColorHex: "#A3E635",
    categories: {
      consumable: "Warung Pangan & Jamu Nusantara",
      material: "Bahan Baku, Umpan & Kompos",
      tools: "Perkakas & Senjata Pemula",
      seed: "Bibit Tani & Kebun Desa",
      pet_food: "Pakan Ternak & Sahabat Rimba",
    },
    dialog: {
      greet: [
        "Eh, {nama}! Mampir juga akhirnya. Gelar tikar dulu, kebutuhan harian desa hari ini lengkap, lho.",
        "Assalamualaikum, {nama}! Kebetulan gerobak Pak Damar baru kulakan dari petani desa. Lihat-lihat dulu saja!",
        "Wah, pelanggan setia datang! Duduk, {nama}. Kopi tubruk sama nasi bungkus baru matang, nih.",
      ],
      browse: [
        "Ini barang pilihan warga desa. Pak Damar ambil langsung dari kebun dan bengkel lokal biar harganya tetap bersahabat.",
        "Cek satu-satu, ya. Untuk kebutuhan pemula, cangkul, pancing bambu, dan nasi bungkus sudah paling pas.",
        "Kalau mau beli pondok atau sepeda untuk syarat merantau ke kota, mampir juga ke `/survival market`, ya!",
      ],
      bought: [
        "Mantap! **{barang}** jadi milikmu. Pak Damar bungkus pakai daun pisang biar awet!",
        "Sudah beres, **{barang}** aman masuk ranselmu. Semangat beraktivitas di desa, {nama}!",
        "Terima kasih, {nama}! Semoga berkah buat kerja kebun dan ekspedisimu hari ini.",
      ],
      broke: [
        "Aduh, {nama}... uangmu kurang **{kurang}**. Pak Damar juga butuh modal belanja besok, belum bisa utang ya.",
        "Kurang **{kurang}** lagi, Nak. Coba kumpulkan bahan dulu lewat `/survival collect` atau jual hasil alam di sini.",
        "Sabar, sabar. Kumpulkan **{kurang}** SC lagi, nanti barangnya Pak Damar siapkan.",
      ],
      farewell: [
        "Pak Damar mau lanjut keliling kampung dulu, ya. Sampai jumpa, {nama}!",
        "Gerobak sudah mau ditarik ke balai desa. Kalau perlu bekal lagi, cari Pak Damar saja!",
      ],
    },
  },
  kota: {
    key: "kota",
    npcId: "mbak_rini",
    shopName: "Butik & Pasar Modern Mbak Rini (Kota Pratama)",
    currency: COIN,
    accentColorHex: "#F472B6",
    categories: {
      consumable: "Kafe, Resto & Klinik Pratama",
      tools: "Perkakas Modern & Senjata Kota",
      booster: "Elektronik & Booster Karir",
      skill: "Buku Keahlian Profesi",
      decoration: "Furnitur & Interior Hunian",
      material: "Logam Industri & Material Langka",
      special: "Properti, Kendaraan & Lisensi Kota",
    },
    dialog: {
      greet: [
        "Selamat datang di Butik Pratama, {nama}~ Semua di sini standar kota modern, selaras sama gajimu di kantor atau klinik.",
        "Ooh, {nama}. Sudah gajian PD hari ini? Duduk santai dulu, Mbak Rini pilihkan perlengkapan terbaiknya.",
        "Selamat datang, {nama}! Mau upgrade dari kos ke rumah klaster, atau cari laptop kerja buat ngebut naik jabatan?",
      ],
      browse: [
        "Pilih dengan tenang, {nama}. Perlengkapan modern di sini membantu banget kalau kamu kerja atau masuk dungeon berat.",
        "Kualitas barang kota memang beda, tapi Mbak Rini jaga harganya tetap masuk akal buat pekerja Pratama.",
        "Butuh modal PD tambahan dari hasil desa? Tukarkan SC dulu di Bank Sentral lewat `/survival bank`, ya.",
      ],
      bought: [
        "Transaksi selesai. **{barang}** resmi milikmu, {nama}. Gunakan untuk naik kelas di Kota Pratama~",
        "Pilihan cerdas! **{barang}** sudah aktif untuk mendukung petualangan dan kariermu.",
        "Senang berbisnis denganmu, {nama}. Mbak Rini catat kamu di daftar pelanggan prioritas kota!",
      ],
      broke: [
        "Ish, {nama}~ Dompet PD-mu kurang **{kurang}**. Kerja dulu lewat `/survival work` atau tukar SC di Bank Sentral.",
        "Kurang **{kurang}**, sayang. Mbak Rini tunggu setelah shift kerja atau hasil jualanmu cair, ya.",
        "Belum cukup **{kurang}** PD nih. Ambil shift `/survival work` dulu di kota, nanti langsung kembali ke sini.",
      ],
      farewell: [
        "Butik kota mau tutup sebentar untuk rekap stok. Datang lagi habis gajian, {nama}~",
        "Sampai jumpa di distrik pusat Kota Pratama, {nama}!",
      ],
    },
  },
  desa_khulkhas: {
    key: "desa_khulkhas",
    npcId: "fatimah_salju",
    shopName: "Kedai Teh Hangat & Pos Pendaki Khul'Khas",
    currency: FRAGMENT,
    accentColorHex: "#38BDF8",
    categories: {
      consumable: "Minuman Hangat & Sup Gletser",
      tools: "Perlengkapan Dingin & Pendaki Es",
      material: "Kristal Salju & Buruan Gletser",
    },
    dialog: {
      greet: [
        "Masuk ke dekat perapian, {nama}! Udara Khul'Khas menggigit hari ini, teh rempah salju baru saja diseduh.",
        "Selamat datang di pos hangat Khul'Khas, {nama}. Siap melengkapi mantel dan beliung es sebelum naik puncak?",
      ],
      browse: [
        "Semua bekal di sini dibuat khusus untuk menahan hawa beku pegunungan Khul'Khas.",
        "Jangan nekat masuk gua gletser tanpa salep anti-dingin atau jaket bulu, ya!",
      ],
      bought: [
        "Ini **{barang}** pesananmu, {nama}. Jaga kehangatan tubuhmu selama menembus salju!",
        "Sudah dibungkus hangat-hangat, **{barang}** siap menemanimu menjelajah Khul'Khas.",
      ],
      broke: [
        "Maaf ya, {nama}, Koin SC-mu masih kurang **{kurang}** untuk barang ini.",
        "Kumpulkan **{kurang}** lagi dari berburu atau tugas pos, nanti Fatimah buatkan teh hangat gratis!",
      ],
      farewell: [
        "Hati-hati di jalur es Khul'Khas, {nama}!",
        "Kalau kedinginan, mampir lagi ke perapian kedai ya.",
      ],
    },
  },
  hutan_dha_mhai: {
    key: "hutan_dha_mhai",
    npcId: "embun_puri",
    shopName: "Pondok Herbal & Damar Rimba Dha Mhai",
    currency: FRAGMENT,
    accentColorHex: "#34D399",
    categories: {
      consumable: "Madu Hutan, Penawar & Jamu Rimba",
      tools: "Busur, Kamuflase & Peralatan Rimba",
      material: "Getah Damar, Spora & Kayu Purba",
    },
    dialog: {
      greet: [
        "Pelan-pelan langkahnya, {nama}. Selamat datang di Pondok Herbal Dha Mhai!",
        "Aroma damar dan madu hutan menyambutmu, {nama}. Cari penawar racun atau busur akar rimba?",
      ],
      browse: [
        "Semua ramuan diracik segar dari spora ungu, madu lebah rimba, dan getah damar purba.",
        "Di dalam kanopi lebat Dha Mhai, penawar racun jauh lebih berharga dari emas.",
      ],
      bought: [
        "**{barang}** sudah kurangkai dengan daun pembungkus alami, {nama}. Semoga alam melindungimu.",
        "Hati-hati memakai **{barang}**, energi rimba purba di dalamnya cukup kuat.",
      ],
      broke: [
        "Koinmu kurang **{kurang}** lagi, {nama}. Coba bantu penyadapan damar di sekitar pos dulu.",
        "Masih kurang **{kurang}** SC nih, {nama}. Kumpulkan dulu di rimba, pondok ini selalu terbuka.",
      ],
      farewell: [
        "Semoga langkahmu ringan di bawah kanopi Dha Mhai, {nama}.",
        "Jangan tersesat di kabut spora ya, sampai jumpa!",
      ],
    },
  },
  desa_lauh_than: {
    key: "desa_lauh_than",
    npcId: "mbok_darmi",
    shopName: "Pasar Ikan & Logistik Bahari Lauh Than",
    currency: FRAGMENT,
    accentColorHex: "#0EA5E9",
    categories: {
      consumable: "Ikan Bakar, Kelapa Muda & Bekal Laut",
      tools: "Joran Karang, Trisula & Alat Selam",
      material: "Rumput Laut, Sisik & Mutiara Karang",
    },
    dialog: {
      greet: [
        "Oalah, {nama} datang ke dermaga! Sini cicipi ikan bakar rempah segar baru turun dari perahu cadik.",
        "Angin selatan kencang hari ini, {nama}! Pastikan joran dan tabungan umpanmu aman sebelum melaut.",
      ],
      browse: [
        "Ikan bakar, kelapa muda, sampai alat selam palung semuanya ada di lapak pesisir Mbok Darmi!",
        "Kalau mau cari mutiara palung, minimal siapkan jangkar dan tombak trisula dulu biar aman.",
      ],
      bought: [
        "Sip! **{barang}** sudah Mbok serahkan, {nama}. Jangan lupa minum air biar tidak dehidrasi di laut!",
        "Mantap betul pilihanmu, {nama}! **{barang}** ini andalan para penyelam Lauh Than.",
      ],
      broke: [
        "Waduh, {nama}, duitmu masih kurang **{kurang}**. Mancing atau bantu nelayan dulu di dermaga, ya.",
        "Kurang **{kurang}** SC nih, Nak. Jual hasil tangkapan ikanmu dulu kalau ransel penuh!",
      ],
      farewell: [
        "Selamat berlayar dan hati-hati ombak tinggi, {nama}!",
        "Jangan lupa mampir ke dermaga lagi sore nanti!",
      ],
    },
  },
  tambang_raksasa: {
    key: "tambang_raksasa",
    npcId: "kang_deden",
    shopName: "Pos Logistik Pekerja Tambang Raksasa",
    currency: FRAGMENT,
    accentColorHex: "#F59E0B",
    categories: {
      consumable: "Ransum Pekerja & Tonik Tenaga",
      tools: "Helm Tambang, Lampu Karbit & Beliung",
      material: "Batu Bara, Bijih Logam & Obsidian",
    },
    dialog: {
      greet: [
        "Yo, {nama}! Debu tambang makin tebal hari ini. Cek lampu karbit sama beliungmu sebelum turun lubang!",
        "Selamat datang di pos logistik tambang, {nama}. Helm pengaman jangan sampai lepas ya.",
      ],
      browse: [
        "Kalau nambang batu keras di Tambang Raksasa, pakai minimal beliung besi atau beliung titanium sekalian.",
        "Ransum pekerja dan air pegunungan di sini harganya harga kawan sesama penambang.",
      ],
      bought: [
        "**{barang}** siap dipakai turun ke terowongan kristal, {nama}! Jaga stamina baik-baik.",
        "Mantap, {nama}! Semoga dapat banyak bijih berkilau pakai **{barang}**.",
      ],
      broke: [
        "Kurang **{kurang}** SC, kawan. Gali bijih dulu atau lembur sebentar di pabrik peleburan!",
        "Masih kurang **{kurang}** lagi. Setor batu bara atau bijih tembagamu dulu biar dompet terisi.",
      ],
      farewell: [
        "Hati-hati runtuhan batu di bawah, {nama}!",
        "Kalau beliungmu tumpul, balik lagi ke pos Kang Deden!",
      ],
    },
  },
  kampus_draken: {
    key: "kampus_draken",
    npcId: "koperasi_draken",
    shopName: "Koperasi Mahasiswa & Beasiswa Universitas Draken",
    currency: COUPON,
    accentColorHex: "#7C3AED",
    categories: {
      consumable: "Suplemen Fokus & Nektar Riset",
      skill: "Buku Keahlian Akademi",
      special: "Kartu Beasiswa, Undian & Akses Draken",
    },
    dialog: {
      greet: [
        "Selamat datang di Koperasi Akademi Draken, {nama}. Seluruh penukaran di sini memakai **Voucher Beasiswa (VB)**.",
        "Halo rekan akademisi {nama}! Punya tabungan VB dari riset, ujian, atau event? Silakan tukarkan di sini.",
      ],
      browse: [
        "Koperasi hanya melayani penukaran prestasi akademik dan akses riset bernilai tinggi.",
        "Kunci Kencana Draken dan Buku Keahlian bisa langsung ditebus pakai VB tanpa antre di kota.",
      ],
      bought: [
        "Penukaran berhasil! **{barang}** telah dicatat atas nama mahasiswa **{nama}**.",
        "**{barang}** resmi menjadi milikmu. Terus ukir prestasi di Draken, {nama}!",
      ],
      broke: [
        "Voucher Beasiswa (VB) kamu masih kurang **{kurang}**. Ikuti kerja lab, riset, atau daily challenge untuk meraih VB!",
        "Masih kurang **{kurang}** VB, {nama}. Selesaikan tugas akademi dulu lalu kembali ke loket koperasi.",
      ],
      farewell: [
        "Terus berkarya dan selamat melanjutkan riset di Draken, {nama}!",
        "Koperasi Universitas Draken siap melayani kembali kapan pun kamu berkunjung.",
      ],
    },
  },
};

// Alias lokasi ke kunci toko regionalnya masing-masing.
const LOCATION_ALIAS = {
  village: "desa",
  desa_sukamaju: "desa",
  sukamaju: "desa",
  desa_adisha: "desa",
  adisha: "desa",
  balai_desa: "desa",
  tambang_gua: "desa",
  hutan_pinus: "desa",
  jalanan: "desa",
  hutan: "desa",
  sawah: "desa",
  pantai: "desa",
  laut: "desa",
  tambang: "desa",
  city: "kota",
  kota_pratama: "kota",
  pratama: "kota",
  park: "kota",
  academy: "kota",
  khulkhas: "desa_khulkhas",
  dhamhai: "hutan_dha_mhai",
  lauhthan: "desa_lauh_than",
  draken: "kampus_draken",
  istana_draken: "kampus_draken",
};

function resolveShop(location) {
  const normalized = String(location || "desa")
    .trim()
    .toLowerCase();
  const key = SHOPS[normalized] ? normalized : LOCATION_ALIAS[normalized];
  return key ? SHOPS[key] : null;
}

/** Ambil satu baris dialog secara acak supaya percakapannya terasa hidup. */
function pickLine(lines) {
  if (!Array.isArray(lines) || lines.length === 0) return "";
  return lines[Math.floor(Math.random() * lines.length)];
}

/** Isi penanda di dalam dialog dengan nilai sebenarnya. */
function fill(line, vars = {}) {
  return String(line || "").replace(/\{(\w+)\}/g, (match, key) => {
    return Object.prototype.hasOwnProperty.call(vars, key)
      ? String(vars[key])
      : match;
  });
}

function say(lines, vars) {
  return fill(pickLine(lines), vars);
}

module.exports = { SHOPS, LOCATION_ALIAS, resolveShop, pickLine, fill, say };
