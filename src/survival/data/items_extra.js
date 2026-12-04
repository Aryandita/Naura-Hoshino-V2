"use strict";

// Katalog tambahan supaya barang di Shop/Market tidak itu-itu saja.
// Sengaja dipisah dari items_static.js agar berkasnya tetap kecil dan mudah
// dirawat. Semua entri memakai bentuk datar yang sama seperti hasil pemetaan
// GameItem, jadi bisa langsung dipakai subcommand tanpa penyesuaian.
//
// Rentang harga dijaga agar berjenjang dengan alat yang sudah ada:
// kayu (700-900) -> batu/tembaga (1.400-2.600) -> besi (3.000-5.000)
// -> perak/baja (8.000-15.000) -> titanium/diamond (25.000+)

module.exports = [
  // ===== ITEM EVENT MUSIMAN (SEASONAL) =====
  // ===== ITEM KOSMETIK (BANNER GACHA) =====
  {
    id: "banner_sakura",
    name: "Sakura Blossom Banner",
    description: "Banner kosmetik dengan nuansa bunga sakura yang gugur.",
    price: 0,
    sellPrice: 100,
    category: "cosmetic",
    rarity: "Langka",
  },
  {
    id: "banner_ocean",
    name: "Deep Ocean Banner",
    description: "Banner kosmetik dengan pemandangan bawah laut yang tenang.",
    price: 0,
    sellPrice: 100,
    category: "cosmetic",
    rarity: "Langka",
  },
  {
    id: "banner_cyber",
    name: "Cyberpunk City Banner",
    description: "Banner kosmetik dengan nuansa neon kota futuristik.",
    price: 0,
    sellPrice: 250,
    category: "cosmetic",
    rarity: "Epik",
  },
  {
    id: "banner_galaxy",
    name: "Galaxy Space Banner",
    description: "Banner kosmetik yang menampilkan keindahan luar angkasa.",
    price: 0,
    sellPrice: 500,
    category: "cosmetic",
    rarity: "Legendaris",
  },
  {
    id: "banner_naura_vip",
    name: "Naura VIP Gold Banner",
    description: "Banner kosmetik emas yang sangat langka dan mewah.",
    price: 0,
    sellPrice: 1500,
    category: "cosmetic",
    rarity: "Mythic",
  },
  {
    id: "bendera_merah_putih",
    name: "Bendera Merah Putih",
    description:
      "Kain dua warna yang berkibar gagah. Bisa ditukarkan ke NPC Spesial Kemerdekaan!",
    price: 0,
    sellPrice: 50,
    category: "materials",
    rarity: "Event",
  },
  {
    id: "ketupat",
    name: "Ketupat Lebaran",
    description:
      "Beras yang dibungkus anyaman daun kelapa. Kumpulkan untuk ditukar saat Lebaran tiba!",
    price: 0,
    sellPrice: 10,
    category: "consumable",
    effects: { hunger: 35, stamina: 15, hp: 10 },
    rarity: "Event",
  },
  {
    id: "opor_ayam",
    name: "Opor Ayam Spesial",
    description:
      "Makanan khas Idul Fitri yang sangat lezat. Memulihkan energi secara penuh!",
    price: 0,
    sellPrice: 500,
    category: "consumable",
    effects: { hunger: 100, stamina: 100 },
    rarity: "Event",
  },
  {
    id: "birthday_cake",
    name: "Kue Ulang Tahun",
    description:
      "Kue manis dengan lilin. Hadiah khusus di hari ulang tahun Naura!",
    price: 0,
    sellPrice: 200,
    category: "consumable",
    effects: { hunger: 50, stamina: 50 },
    rarity: "Event",
  },
  {
    id: "firework",
    name: "Kembang Api",
    description: "Benda yang akan meledak indah di langit malam Tahun Baru.",
    price: 0,
    sellPrice: 100,
    category: "materials",
    rarity: "Event",
  },

  // ===== ALAT MENEBANG =====
  {
    id: "stone_axe",
    name: "Kapak Batu (Lv. 2)",
    description:
      "Lebih berat dari kapak kayu, tapi jauh lebih awet. Hati-hati pegangnya yaa!",
    price: 1600,
    sellPrice: 640,
    category: "tools",
    upgrade_level: 2,
    base_efficiency: 16,
    rarity: "Biasa",
  },
  {
    id: "silver_axe",
    name: "Kapak Perak (Lv. 4)",
    description:
      "Mata kapaknya berkilau. Kayu keras pun rasanya seperti mentega.",
    price: 12000,
    sellPrice: 4800,
    category: "tools",
    upgrade_level: 4,
    base_efficiency: 48,
    rarity: "Langka",
  },

  // ===== ALAT MENAMBANG =====
  {
    id: "stone_pickaxe",
    name: "Beliung Batu (Lv. 2)",
    description:
      "Naik kelas dari kayu. Sudah sanggup memecah bijih besi tipis.",
    price: 1400,
    sellPrice: 560,
    category: "tools",
    upgrade_level: 2,
    base_efficiency: 15,
    rarity: "Biasa",
  },
  {
    id: "iron_pickaxe",
    name: "Beliung Besi (Lv. 3)",
    description: "Beliung andalan penambang desa. Kuat, murah, nggak rewel.",
    price: 4500,
    sellPrice: 1800,
    category: "tools",
    upgrade_level: 3,
    base_efficiency: 30,
    rarity: "Langka",
  },
  {
    id: "mythril_pickaxe",
    name: "Beliung Mythril (Lv. 5)",
    description:
      "Ringan seperti kapas tapi menembus batu apa saja. Naura sampai kagum.",
    price: 40000,
    sellPrice: 16000,
    category: "tools",
    upgrade_level: 5,
    base_efficiency: 85,
    rarity: "Epic",
  },

  // ===== SENJATA =====
  {
    id: "stone_sword",
    name: "Pedang Batu (Lv. 2)",
    description: "Tumpul tapi menyakitkan. Cukup buat slime dan goblin kecil.",
    price: 1800,
    sellPrice: 720,
    category: "tools",
    upgrade_level: 2,
    base_damage: 16,
    rarity: "Biasa",
  },
  {
    id: "silver_rapier",
    name: "Rapier Perak (Lv. 4)",
    description: "Tipis, cepat, dan sangat efektif melawan makhluk kutukan.",
    price: 22000,
    sellPrice: 8800,
    category: "tools",
    upgrade_level: 4,
    base_damage: 45,
    rarity: "Langka",
  },
  {
    id: "war_hammer",
    name: "Godam Perang",
    description:
      "Berat sekali! Tapi kalau kena, musuhnya langsung terpelanting.",
    price: 30000,
    sellPrice: 12000,
    category: "tools",
    upgrade_level: 4,
    base_damage: 55,
    rarity: "Langka",
  },
  {
    id: "hunting_bow",
    name: "Busur Pemburu",
    description:
      "Senjata pilihan para Ranger. Menyerang dari jauh itu lebih aman, kan?",
    price: 9000,
    sellPrice: 3600,
    category: "tools",
    upgrade_level: 3,
    base_damage: 28,
    rarity: "Langka",
  },
  {
    id: "apprentice_staff",
    name: "Tongkat Murid Sihir",
    description:
      "Tongkat pertama para Mage. Ujungnya kadang berpercik sendiri, hehe.",
    price: 8500,
    sellPrice: 3400,
    category: "tools",
    upgrade_level: 3,
    base_damage: 26,
    rarity: "Langka",
  },

  // ===== ALAT PENDUKUNG =====
  {
    id: "bamboo_rod",
    name: "Pancing Bambu",
    description:
      "Pancing sederhana buatan sendiri. Sabar sedikit, pasti dapat ikan.",
    price: 600,
    sellPrice: 240,
    category: "tools",
    upgrade_level: 1,
    base_efficiency: 6,
    rarity: "Biasa",
  },
  {
    id: "pro_fishing_rod",
    name: "Pancing Profesional (Lv. 3)",
    description:
      "Katrolnya halus banget. Ikan besar jadi lebih sering nyangkut.",
    price: 15000,
    sellPrice: 6000,
    category: "tools",
    upgrade_level: 3,
    base_efficiency: 40,
    rarity: "Langka",
  },
  {
    id: "watering_can",
    name: "Gembor Air",
    description: "Menyiram tanaman jadi lebih cepat. Ladangmu pasti senang.",
    price: 1200,
    sellPrice: 480,
    category: "tools",
    base_efficiency: 12,
    rarity: "Biasa",
  },
  {
    id: "sickle",
    name: "Arit Panen",
    description:
      "Memanen gandum tanpa pegal tangan. Naura sudah coba, enak dipakai!",
    price: 2200,
    sellPrice: 880,
    category: "tools",
    base_efficiency: 18,
    rarity: "Biasa",
  },

  // ===== BOOSTER =====
  {
    id: "sturdy_backpack",
    name: "Tas Gunung Kokoh",
    description:
      "Muat lebih banyak barang hasil jelajah. Talinya nyaman di pundak.",
    price: 6500,
    sellPrice: 2600,
    category: "booster",
    multiplier: 1.3,
    rarity: "Langka",
  },
  {
    id: "miners_lamp",
    name: "Lampu Karbit Penambang",
    description: "Gua gelap jadi terang. Naura nggak suka gelap-gelapan, sih.",
    price: 3500,
    sellPrice: 1400,
    category: "booster",
    multiplier: 1.25,
    rarity: "Langka",
  },
  {
    id: "leather_gloves",
    name: "Sarung Tangan Kulit",
    description:
      "Melindungi tangan dari lecet, sekalian bikin pegangan lebih kuat.",
    price: 2600,
    sellPrice: 1040,
    category: "booster",
    multiplier: 1.2,
    rarity: "Biasa",
  },
  {
    id: "rain_coat",
    name: "Mantel Hujan",
    description:
      "Biar tetap bisa kerja walau hujan deras. Jangan sampai masuk angin yaa!",
    price: 4200,
    sellPrice: 1680,
    category: "booster",
    multiplier: 1.15,
    rarity: "Biasa",
  },
  {
    id: "four_leaf_clover",
    name: "Klover Empat Daun",
    description:
      "Naura temukan ini di belakang rumah. Katanya bikin hoki, lho!",
    price: 18000,
    sellPrice: 7200,
    category: "booster",
    multiplier: 1.6,
    rarity: "Epic",
  },

  // ===== KONSUMSI =====
  {
    id: "coconut_water",
    name: "Air Kelapa Muda",
    description: "Segar banget diminum siang-siang. Dahaga langsung hilang.",
    price: 12,
    sellPrice: 6,
    category: "consumable",
    effects: { thirst: 40, stamina: 10 },
    rarity: "Biasa",
  },
  {
    id: "nasi_bungkus",
    name: "Nasi Bungkus Warung",
    description: "Porsinya banyak dan murah. Menu wajib petualang hemat.",
    price: 18,
    sellPrice: 9,
    category: "consumable",
    effects: { hunger: 45, stamina: 15 },
    rarity: "Biasa",
  },
  {
    id: "grilled_corn",
    name: "Jagung Bakar",
    description:
      "Manis dan sedikit gurih. Naura bakarkan khusus buat kamu, hehe.",
    price: 15,
    sellPrice: 7,
    category: "consumable",
    effects: { hunger: 30, stamina: 12 },
    rarity: "Biasa",
  },
  {
    id: "ginger_milk",
    name: "Susu Jahe Hangat",
    description:
      "Menghangatkan badan dan memulihkan tenaga. Minum pelan-pelan yaa.",
    price: 22,
    sellPrice: 11,
    category: "consumable",
    effects: { hunger: 15, thirst: 20, stamina: 30 },
    rarity: "Biasa",
  },
  {
    id: "stamina_tonic",
    name: "Tonik Stamina",
    description: "Rasanya agak aneh, tapi tenaganya balik penuh dalam sekejap.",
    price: 140,
    sellPrice: 70,
    category: "consumable",
    effects: { stamina: 70 },
    rarity: "Langka",
  },

  // ===== MATERIAL =====
  {
    id: "copper_ore",
    name: "Bijih Tembaga",
    description:
      "Bahan dasar peralatan tingkat awal. Sering ditemukan dekat permukaan.",
    price: 220,
    sellPrice: 110,
    category: "material",
    rarity: "Biasa",
  },
  {
    id: "coal",
    name: "Bongkahan Batu Bara",
    description:
      "Bahan bakar tungku pandai besi. Tangannya jadi hitam, tapi berguna!",
    price: 180,
    sellPrice: 90,
    category: "material",
    rarity: "Biasa",
  },
  {
    id: "leather",
    name: "Lembar Kulit",
    description: "Hasil olahan kulit binatang buruan. Lentur dan tahan lama.",
    price: 350,
    sellPrice: 175,
    category: "material",
    rarity: "Biasa",
  },
  {
    id: "glass_shard",
    name: "Pecahan Kaca Pantai",
    description:
      "Halus di ujungnya. Bisa dilebur jadi barang kerajinan cantik.",
    price: 300,
    sellPrice: 150,
    category: "material",
    rarity: "Biasa",
  },

  // ===== DEKORASI =====
  {
    id: "deco_potted_plant",
    name: "Tanaman Hias Pot",
    description: "Bikin rumah terasa lebih hidup. Jangan lupa disiram yaa!",
    price: 200,
    sellPrice: 80,
    category: "decoration",
    rarity: "Biasa",
  },
  {
    id: "deco_warm_lamp",
    name: "Lampu Tidur Hangat",
    description: "Cahayanya redup dan menenangkan. Tidurmu pasti lebih nyaman.",
    price: 550,
    sellPrice: 220,
    category: "decoration",
    rarity: "Langka",
  },
  {
    id: "deco_bath_tub",
    name: "Bak Mandi Berendam",
    description: "Berendam setelah menambang seharian itu nikmat banget, lho.",
    price: 2800,
    sellPrice: 1120,
    category: "decoration",
    rarity: "Langka",
  },

  // ===== ITEM WILAYAH: DESA KHUL'KHAS (Salju Abadi) =====
  {
    id: "kristal_es_abadi",
    name: "Kristal Es Abadi Khul'Khas",
    description:
      "Kristal es murni dari gletser purba Khul'Khas yang tidak pernah meleleh di suhu panas sekalipun.",
    price: 12000,
    sellPrice: 6000,
    category: "material",
    rarity: "Legendaris",
    emoji: "❄️",
  },
  {
    id: "bulu_serigala_gletser",
    name: "Mantel Bulu Serigala Salju",
    description:
      "Mantel bulu tebal penghangat tubuh penangkal efek hipotermia dan hawa dingin beku gletser.",
    price: 4500,
    sellPrice: 2250,
    category: "armor",
    rarity: "Langka",
    emoji: "🧥",
  },
  {
    id: "daging_beruang_salju",
    name: "Dendeng Beruang Kutub",
    description:
      "Daging berlemak gurih hasil buruan Boris, memulihkan 150 HP dan menahan rasa lapar selama berjam-jam.",
    price: 800,
    sellPrice: 400,
    category: "consumable",
    effects: { hp: 150, hunger: 65, stamina: 25 },
    rarity: "Langka",
    emoji: "🥩",
  },
  {
    id: "air_mata_gletser",
    name: "Tetesan Air Mata Gletser",
    description:
      "Esensi embun salju beku yang mencair lambat, bahan utama eliksir pertahanan magis tingkat tinggi.",
    price: 6500,
    sellPrice: 3250,
    category: "material",
    rarity: "Epik",
    emoji: "💧",
  },
  {
    id: "teh_hangat_kayu_manis_khulkhas",
    name: "Teh Hangat Rempah Salju",
    description:
      "Seduhan teh perapian racikan Fatimah yang menghangatkan tubuh seketika (+50 Stamina).",
    price: 350,
    sellPrice: 175,
    category: "consumable",
    effects: { thirst: 35, stamina: 50, hp: 10 },
    rarity: "Tidak Biasa",
    emoji: "☕",
  },
  {
    id: "belati_kristal_es",
    name: "Belati Beku Gletser",
    description:
      "Belati runcing tempaan Tarek dengan efek serangan memperlambat gerakan musuh.",
    price: 5200,
    sellPrice: 2600,
    category: "weapon",
    rarity: "Langka",
    emoji: "🗡️",
  },
  {
    id: "batu_api_perapian",
    name: "Batu Api Magma Portabel",
    description:
      "Batu pemantik hangat portabel untuk bertahan hidup di tengah badai salju Khul'Khas.",
    price: 400,
    sellPrice: 200,
    category: "tool",
    rarity: "Biasa",
    emoji: "🔥",
  },
  {
    id: "taring_serigala_salju",
    name: "Taring Serigala Gletser",
    description:
      "Taring tajam predator es puncak gunung, bahan kerajinan kalung pemburu nomad.",
    price: 600,
    sellPrice: 300,
    category: "material",
    rarity: "Tidak Biasa",
    emoji: "🦷",
  },
  {
    id: "salep_anti_radang_dingin",
    name: "Salep Minyak Lemak Kutub",
    description:
      "Salep pelindung kulit dari radang dingin dan luka beku saat menjelajahi lembah es.",
    price: 450,
    sellPrice: 225,
    category: "consumable",
    effects: { hp: 45, stamina: 15 },
    rarity: "Tidak Biasa",
    emoji: "🧴",
  },
  {
    id: "resep_sup_hangat_khulkhas",
    name: "Buku Resep Sup Hangat Malik",
    description:
      "Resep sup daging berkuah kaldu rempah rahasia para pengelana nomad padang salju.",
    price: 1200,
    sellPrice: 600,
    category: "consumable",
    effects: { hunger: 55, thirst: 25, hp: 30, stamina: 25 },
    rarity: "Langka",
    emoji: "📜",
  },

  // ===== ITEM WILAYAH: HUTAN DHA MHAI (Barat Laut) =====
  {
    id: "resin_dha_mhai",
    name: "Resin Damar Purba Dha Mhai",
    description:
      "Getah damar wangi mengkristal dari pohon kanopi tertua Hutan Dha Mhai, bahan crafting premium.",
    price: 5800,
    sellPrice: 2900,
    category: "material",
    rarity: "Epik",
    emoji: "🧪",
  },
  {
    id: "madu_lebah_raksasa",
    name: "Madu Ratu Lebah Rimba",
    description:
      "Madu kental berkhasiat tinggi yang memulihkan 120 HP dan 80 Stamina secara instan.",
    price: 950,
    sellPrice: 475,
    category: "consumable",
    effects: { hp: 120, stamina: 80, hunger: 30 },
    rarity: "Langka",
    emoji: "🍯",
  },
  {
    id: "kayu_akar_gelap",
    name: "Kayu Akar Gelap Dha Mhai",
    description:
      "Batang kayu keras berserat ungu gelap untuk tiang bangunan dan gagang senjata bermutu tinggi.",
    price: 650,
    sellPrice: 325,
    category: "material",
    rarity: "Tidak Biasa",
    emoji: "🪵",
  },
  {
    id: "jamur_spora_ungu",
    name: "Jamur Spora Violet",
    description:
      "Jamur berkhasiat obat yang berpendar di lantai hutan lembab, bahan dasar ramuan penawar racun.",
    price: 250,
    sellPrice: 125,
    category: "material",
    rarity: "Biasa",
    emoji: "🍄",
  },
  {
    id: "taring_babi_hutan_purba",
    name: "Taring Babi Hutan Purba",
    description:
      "Taring kokoh dan bergerigi dari monster taring rimba Dha Mhai, bahan mata panah tajam.",
    price: 700,
    sellPrice: 350,
    category: "material",
    rarity: "Tidak Biasa",
    emoji: "🐗",
  },
  {
    id: "busur_akar_dha_mhai",
    name: "Busur Akar Penjaga Rimba",
    description:
      "Busur fleksibel berdaya pegas tinggi berselimut sulur tanaman rambat purba karya Dara Rimba.",
    price: 4800,
    sellPrice: 2400,
    category: "weapon",
    rarity: "Langka",
    emoji: "🏹",
  },
  {
    id: "jubah_kamuflase_dha_mhai",
    name: "Jubah Daun Rimba",
    description:
      "Jubah tipis berkamuflase alami, meningkatkan kelincahan dan menurunkan deteksi monster sebesar 15%.",
    price: 4200,
    sellPrice: 2100,
    category: "armor",
    rarity: "Langka",
    emoji: "🍃",
  },
  {
    id: "eliksir_embun_rimba",
    name: "Eliksir Embun Purba",
    description:
      "Ramuan racikan Embun Puri yang menyembuhkan racun dan meningkatkan regenerasi vitalitas 20 menit.",
    price: 2400,
    sellPrice: 1200,
    category: "consumable",
    effects: { hp: 140, thirst: 40, stamina: 40 },
    rarity: "Epik",
    emoji: "🧪",
  },
  {
    id: "kristal_akar_bioluminesen",
    name: "Kristal Spora Aether",
    description:
      "Esensi kristal spora alam yang memancarkan aura magis penolak monster buas.",
    price: 6200,
    sellPrice: 3100,
    category: "material",
    rarity: "Epik",
    emoji: "💎",
  },
  {
    id: "resep_teh_akar_rimba",
    name: "Resep Teh Herbal Rimba Dha Mhai",
    description:
      "Buku panduan seduhan teh herbal penenang pikiran penambah +25% perolehan EXP gathering.",
    price: 1100,
    sellPrice: 550,
    category: "consumable",
    effects: { thirst: 30, stamina: 35, hp: 15 },
    rarity: "Langka",
    emoji: "📜",
  },

  // ===== ITEM WILAYAH: DESA LAUH THAN (Pesisir Selatan & Akses Bawah Laut) =====
  {
    id: "mutiara_palung_hitam",
    name: "Mutiara Palung Hitam",
    description:
      "Mutiara langka berkilau gelap yang diambil Doro dari kedalaman palung karang 200 meter.",
    price: 15000,
    sellPrice: 7500,
    category: "material",
    rarity: "Legendaris",
    emoji: "🦪",
  },
  {
    id: "ikan_naga_abyssal",
    name: "Ikan Naga Abyssal",
    description:
      "Ikan laut dalam bersisik perak yang meningkatkan daya serang ATK +20% selama 15 menit.",
    price: 2800,
    sellPrice: 1400,
    category: "consumable",
    effects: { hp: 80, hunger: 55, stamina: 35 },
    rarity: "Epik",
    emoji: "🐟",
  },
  {
    id: "jangkar_besi_lauh_than",
    name: "Jangkar Tempa Laut Selatan",
    description:
      "Alat tambat kapal kokoh dan senjata tumpul berkekuatan hantaman tinggi karya bengkel pesisir.",
    price: 3600,
    sellPrice: 1800,
    category: "tool",
    rarity: "Langka",
    emoji: "⚓",
  },
  {
    id: "rumput_laut_emas",
    name: "Rumput Laut Emas Pesisir",
    description:
      "Alga laut tropis bernutrisi tinggi untuk bahan konsumsi harian dan pakan budidaya ikan.",
    price: 220,
    sellPrice: 110,
    category: "material",
    rarity: "Biasa",
    emoji: "🌿",
  },
  {
    id: "sisik_monster_karang",
    name: "Sisik Predator Karang",
    description:
      "Sisik tajam tahan korosi air laut pekat untuk pelapis baju zirah penyelam dan pelindung perahu.",
    price: 750,
    sellPrice: 375,
    category: "material",
    rarity: "Tidak Biasa",
    emoji: "🛡️",
  },
  {
    id: "tombak_trisula_nelayan",
    name: "Trisula Karang Lauh Than",
    description:
      "Tombak bergigi tiga untuk perburuan ikan monster raksasa dan pertahanan patroli samudra.",
    price: 5400,
    sellPrice: 2700,
    category: "weapon",
    rarity: "Langka",
    emoji: "🔱",
  },
  {
    id: "jimat_ombak_nyai_bahari",
    name: "Jimat Penolak Ombak",
    description:
      "Jimat kerang berkah Nyai Bahari yang meredam guncangan kapal dan menangkal kutukan badai samudra.",
    price: 7000,
    sellPrice: 3500,
    category: "accessory",
    rarity: "Epik",
    emoji: "🧿",
  },
  {
    id: "ikan_bakar_rempah_mbok_darmi",
    name: "Ikan Bakar Rempah Pesisir",
    description:
      "Hidangan lezat olahan Mbok Darmi pemulih 100 HP dan memulihkan rasa kenyang secara penuh.",
    price: 480,
    sellPrice: 240,
    category: "consumable",
    effects: { hp: 100, hunger: 80, stamina: 25 },
    rarity: "Tidak Biasa",
    emoji: "🍲",
  },
  {
    id: "tabung_oksigen_penyelam",
    name: "Tabung Selam Aether Portabel",
    description:
      "Tabung portabel penyedia napas aether untuk eksplorasi penyelaman bawah laut selama 30 menit.",
    price: 8500,
    sellPrice: 4250,
    category: "tool",
    rarity: "Epik",
    emoji: "🤿",
  },
  {
    id: "peta_palung_bawah_laut",
    name: "Peta Rute Palung Bawah Laut",
    description:
      "Peta navigasi rahasia Kapten Reza menuju gerbang reruntuhan bawah laut purba di selatan benua.",
    price: 3200,
    sellPrice: 1600,
    category: "special",
    rarity: "Langka",
    emoji: "🗺️",
  },
];
