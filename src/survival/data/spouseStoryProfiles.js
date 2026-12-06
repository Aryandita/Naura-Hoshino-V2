"use strict";

/**
 * Profil Naratif & Arketipe Kepribadian untuk 17 NPC Romansa Dewasa.
 * Dipakai oleh Story Mode (Prolog & Bab 4-6) agar dialog, adegan pasangan,
 * dan peran festival beradaptasi secara autentik sesuai pasangan pemain.
 */

const ARCHETYPES = Object.freeze({
  warm_caretaker: {
    id: "warm_caretaker",
    label: "Hangat & Penuh Perhatian",
    toneGuide:
      "Tutur kata lembut, memprioritaskan kesehatan dan asupan makan pemain, menenangkan saat lelah.",
  },
  shy_earnest: {
    id: "shy_earnest",
    label: "Pemalu, Tekun & Tulus",
    toneGuide:
      "Agak tersipu saat dipuji, berbicara jujur dan teliti, menunjukkan cinta lewat tindakan kecil yang konsisten.",
  },
  energetic_bold: {
    id: "energetic_bold",
    label: "Energik, Tangkas & Lugas",
    toneGuide:
      "Berani, spontan, langsung ke inti persoalan, mengajak melangkah bersama menghadapi medan baru.",
  },
  composed_mentor: {
    id: "composed_mentor",
    label: "Anggun, Berwibawa & Teliti",
    toneGuide:
      "Tenang, terstruktur, menjaga prinsip etika kerja, menghargai komitmen jangka panjang.",
  },
  tsundere_practical: {
    id: "tsundere_practical",
    label: "Disiplin, Tajam & Diam-Diam Peduli",
    toneGuide:
      "Tampak tegas atau perhitungan di permukaan, namun selalu menyiapkan cadangan terbaik untuk pasangannya.",
  },
  calm_listener: {
    id: "calm_listener",
    label: "Santai, Ramah & Pendengar Baik",
    toneGuide:
      "Mencairkan ketegangan, sabar mendengarkan cerita harian, memberi ruang istirahat tanpa tekanan.",
  },
});

const SPOUSE_PROFILES = Object.freeze({
  ningsih: {
    npcId: "ningsih",
    name: "Ningsih",
    archetype: "shy_earnest",
    homeRegion: "desa_sukamaju",
    endearment: "sayang",
    morningGreeting:
      "Selamat pagi... Aku baru saja memetik selada segar dan menyeduh madu bunga. Jangan lupa sarapan dulu sebelum berangkat, ya.",
    travelLine:
      "Hati-hati di perjalanan. Aku sudah menyelipkan sebungkus bibit dan bekal sayur kering di tasmu supaya tidak telat makan.",
    bab4HometownHook:
      "Ningsih sudah menyiapkan catatan mutu sayur Sukamaju agar bisa dibahas bersama jaringan pelabuhan dan pegunungan.",
    climaxBoothTitle: "Paviliun Pangan & Hortikultura Desa",
    climaxDialogue:
      "Melihat sayur kebun kita tersusun rapi di Alun-Alun Kota Pratama bersanding dengan hasil panen Dha Mhai rasanya seperti mimpi... terima kasih sudah menemaniku sejauh ini.",
    epilogueVow:
      "Mau di kebun desa atau saat singgah di kota, rumah kita akan selalu punya bunga yang mekar menunggumu pulang.",
    childMorningNote:
      "{childName} tadi ikut menyiram bedengan stroberi pagi-pagi sambil menanyakan kapan kita jalan bareng lagi.",
  },
  bidan_sari: {
    npcId: "bidan_sari",
    name: "Bidan Sari",
    archetype: "warm_caretaker",
    homeRegion: "desa_sukamaju",
    endearment: "sayang",
    morningGreeting:
      "Tensi dan napasmu pagi ini bagus, kan? Aku sudah siapkan sup ginseng hangat dan kotak P3K kecil di tasmu.",
    travelLine:
      "Ingat pesan ibu klinikmu ini: jangan memaksakan diri kalau cuaca memburuk. Istirahat begitu tubuh memberi sinyal lelah.",
    bab4HometownHook:
      "Bidan Sari menitipkan surat rujukan kesehatan kerja lapangan untuk pos pendakian Khul'Khas dan dermaga Lauh Than.",
    climaxBoothTitle: "Pos Layanan Sehat & Edukasi Gizi Pekan Raya",
    climaxDialogue:
      "Banyak warga yang datang ke pos kesehatan hari ini memuji bagaimana kita saling menjaga ritme kerja. Rasanya tenang sekali punya kamu di sampingku.",
    epilogueVow:
      "Selama kita masih bisa duduk minum teh hangat di teras rumah setiap sore, lelah sehebat apa pun selalu punya tempat pulang.",
    childMorningNote:
      "{childName} sudah sarapan bubur hangat dan belajar membalut boneka kain dengan rapi sekali hari ini.",
  },
  bu_ratna: {
    npcId: "bu_ratna",
    name: "Bu Ratna",
    archetype: "composed_mentor",
    homeRegion: "desa_sukamaju",
    endearment: "rekanku",
    morningGreeting:
      "Selamat pagi. Roti panggang madu dan teh melati sudah siap di meja, serta catatan rute perjalanan sudah kurapikan di sampingnya.",
    travelLine:
      "Setiap wilayah punya kearifan yang tidak tertulis di buku teks. Dengarkan warganya dengan hormat, dan catat hal baik yang kamu temui.",
    bab4HometownHook:
      "Bu Ratna menitipkan buku cerita bergambar karya Budi dan Siti untuk ditukar dengan catatan tradisi Khul'Khas dan Lauh Than.",
    climaxBoothTitle: "Pojok Literasi & Peta Lingkungan Warga",
    climaxDialogue:
      "Lihatlah anak-anak Sukamaju dan para peneliti kota berdiskusi di satu meja yang sama. Kehadiranmu di sisiku membuat semua jembatan itu terasa nyata.",
    epilogueVow:
      "Hidup bersama bukan soal berhenti belajar, melainkan terus membuka halaman baru berdampingan dengan penuh hormat.",
    childMorningNote:
      "{childName} sedang membaca dongeng fabel di teras sambil menunggu giliran bercerita padamu malam ini.",
  },
  tari: {
    npcId: "tari",
    name: "Tari",
    archetype: "energetic_bold",
    homeRegion: "desa_lauh_than",
    endearment: "partner",
    morningGreeting:
      "Pagi! Ikan bakar rempah dan air kelapa muda sudah siap. Angin pesisir hari ini cerah banget, pas buat mulai gerak!",
    travelLine:
      "Kalau ombak atau jalur berbatu lagi keras, pegang kendalimu baik-baik. Aku tahu kamu sanggup, dan kalau butuh bantuan kabari saja!",
    bab4HometownHook:
      "Karena kamu sudah menjadi bagian dari keluarga pesisir bersama Tari, Mang Ujang dan Kapten Reza langsung menyambutmu di dermaga seperti awak sendiri.",
    climaxBoothTitle: "Paviliun Maritim & Konservasi Terumbu Lauh Than",
    climaxDialogue:
      "Hah! Lihat tuh Mang Ujang, Dimas, dan orang-orang kota pada ngumpul di stan kita! Gila sih, rasanya bangga banget berdiri di sini bareng kamu.",
    epilogueVow:
      "Mau melaut jauh atau pulang menyandar ke dermaga Sukamaju, jangkar hatiku selalu tertambat padamu.",
    childMorningNote:
      "{childName} semangat banget mengumpulkan cangkang kerang rapi di ember kecil buat ditunjukkan padamu.",
  },
  mbak_siti: {
    npcId: "mbak_siti",
    name: "Mbak Siti",
    archetype: "warm_caretaker",
    homeRegion: "desa_sukamaju",
    endearment: "mas/kak",
    morningGreeting:
      "Sugeng enjang... Ini jamu beras kencur hangat dan nasi liwet gurihnya sudah matang. Diminum dulu biar badanmu enteng seharian.",
    travelLine:
      "Jangan lupa minum air yang cukup di jalan, ya. Kalau badan mulai pegal kena angin gunung atau laut, langsung seduh rimpang yang kubawakan.",
    bab4HometownHook:
      "Mbak Siti membekalimu racikan beras kencur dan kunyit asam khusus untuk dibagikan kepada pekerja bengkel dan pelaut di pesisir.",
    climaxBoothTitle: "Kedai Jamu Tradisional & Kebugaran Nusantara",
    climaxDialogue:
      "Alhamdulillah, bakul jamu sampai laris manis buat para relawan dan pengunjung kota. Senangnya lihat kamu ikut menata botol sambil tersenyum.",
    epilogueVow:
      "Rezeki dan langkah boleh sejauh angin bertiup, asal pulangnya tetap ke dapur hangat kita berdua.",
    childMorningNote:
      "{childName} ikut menumbuk kencur kecil-kecilan di lesung kayu sambil bersenandung riang.",
  },
  laras: {
    npcId: "laras",
    name: "Laras",
    archetype: "calm_listener",
    homeRegion: "kota_pratama",
    endearment: "sayang",
    morningGreeting:
      "Pagi... Kopi seduh dan croissant hangatnya baru keluar dari oven. Duduk lima menit dulu sebelum mengejar jadwal hari ini, ya.",
    travelLine:
      "Jangan bawa semua beban sendirian di perjalanan. Ceritakan semuanya nanti malam sambil kita putar piringan musik pelan di kafe.",
    bab4HometownHook:
      "Laras menitipkan biji kopi pilihan Koperasi Dha Mhai dan rekomendasi tempat singgah paling tenang di terminal serta dermaga.",
    climaxBoothTitle: "Kafe Teras Akustik & Ruang Singgah Kota",
    climaxDialogue:
      "Suara obrolan warga desa, nelayan, dan pendaki yang menyatu di meja kafe hari ini terdengar seperti lagu paling damai yang pernah kudengar.",
    epilogueVow:
      "Di sudut kafe yang ramai atau beranda desa yang hening, duduk berdua denganmu selalu menjadi jeda terbaikku.",
    childMorningNote:
      "{childName} menggambar cangkir kopi kecil di buku sketsa sambil menunggumu pulang sore nanti.",
  },
  wulan: {
    npcId: "wulan",
    name: "Wulan",
    archetype: "shy_earnest",
    homeRegion: "kota_pratama",
    endearment: "sahabat hidupku",
    morningGreeting:
      "Selamat pagi... Aku sudah menyeduh teh herbal pustaka dan menyelipkan catatan kecil di saku buku harianmu.",
    travelLine:
      "Kalau menemukan prasasti, cerita rakyat, atau resep kuno di jalan, catat saja sebisamu ya. Nanti kita arsipkan bersama di perpustakaan.",
    bab4HometownHook:
      "Wulan membekalimu salinan peta arsip lama tentang jalur pegunungan Khul'Khas dan pesisir Lauh Than.",
    climaxBoothTitle: "Pojok Arsip Sejarah & Cerita Warga",
    climaxDialogue:
      "Dulu aku selalu bersembunyi di balik rak buku karena canggung berbicara di keramaian. Tapi bersama kamu di stan arsip ini, aku berani menceritakan kisah semua warga.",
    epilogueVow:
      "Dari semua buku sejarah yang pernah kubaca, bab yang kutulis bersamamu tetap menjadi kisah paling berharga.",
    childMorningNote:
      "{childName} duduk tenang membolak-balik buku bergambar di pangkuan kursi baca.",
  },
  suster_maya: {
    npcId: "suster_maya",
    name: "Suster Maya",
    archetype: "tsundere_practical",
    homeRegion: "kota_pratama",
    endearment: "kamu",
    morningGreeting:
      "B-Bukan berarti aku bangun lebih awal cuma buat masak bubur nutrisi ini ya! Cepat habiskan sebelum dingin, jam kerjamu padat hari ini.",
    travelLine:
      "Jangan sampai aku dapat laporan dari pos medis wilayah lain kalau kamu ceroboh! Bawa perban cadangan ini dan kabari kalau sudah sampai.",
    bab4HometownHook:
      "Suster Maya memastikan perlengkapan medis daruratmu memenuhi standar RSUD Kota Pratama sebelum menembus jalur luar kota.",
    climaxBoothTitle: "Unit Siaga Medis & Kesehatan Pekerja Pekan Raya",
    climaxDialogue:
      "Hmph, tentu saja stan medis kita paling rapi se-alun-alun! Tapi... terima kasih sudah membantuku mengangkut peti logistik obat tadi tanpa mengeluh.",
    epilogueVow:
      "Dengar ya, tugas menjaga kesehatanmu itu sekarang kontrak seumur hidup. Jadi jangan pernah menghilang tanpa kabar!",
    childMorningNote:
      "{childName} rajin sekali mencuci tangan sebelum makan, persis meniru kebiasaan disiplin ibunya.",
  },
  mbak_rini: {
    npcId: "mbak_rini",
    name: "Mbak Rini",
    archetype: "tsundere_practical",
    homeRegion: "kota_pratama",
    endearment: "partnerku",
    morningGreeting:
      "Selamat pagi, partner. Sarapan sudah kusiapkan dan jadwal neraca pagi ini sudah beres, jadi kamu tinggal fokus pada rencana besarmu.",
    travelLine:
      "Jangan biarkan pedagang mana pun menipu timbangan atau harga bahanmu. Kalau butuh modal atau surat referensi dagang, namaku masih cukup berat di kota.",
    bab4HometownHook:
      "Mbak Rini memberimu surat pengantar kurator agar karya kaca Elsa Frost dan mutiara Lauh Than mendapat standar penilaian adil.",
    climaxBoothTitle: "Balai Lelang Karya Kriya & Bursa Mitra Usaha",
    climaxDialogue:
      "Margin keuntungan hari ini bagus, tapi melihat hasil kerajinan warga desa dan gunung dihargai setinggi ini di kota... itu investasi sosial paling memuaskan.",
    epilogueVow:
      "Dari seluruh aset yang pernah kulelang, keputusan mempercayakan hidupku padamu tetap menjadi kesepakatan paling menguntungkan.",
    childMorningNote:
      "{childName} sudah pandai menghitung koin mainan di meja ruang keluarga sambil tertawa senang.",
  },
  shino_hoshino: {
    npcId: "shino_hoshino",
    name: "Shino Hoshino",
    archetype: "energetic_bold",
    homeRegion: "kota_pratama",
    endearment: "partner terbaikku",
    morningGreeting:
      "Pagiii! Pancake stroberi dan minuman hangatnya sudah jadi nih! Hari ini kita bakal bikin catatan petualangan baru yang keren!",
    travelLine:
      "Jangan lupa kirim foto pemandangan atau oleh-oleh unik dari tiap wilayah ya! Naura juga nitip salam kalau mampir ke desa.",
    bab4HometownHook:
      "Shino membagikan tips busana tahan cuaca dingin dan catatan kontak komunitas kota untuk mempermudah perjalananmu.",
    climaxBoothTitle: "Panggung Busana Modern & Pojok Komunitas Kota",
    climaxDialogue:
      "Keren bangettt! Sepupuku Naura sama semua warga dari desa sampai gunung kumpul bareng di kota, dan kita berdua ada di tengah-tengahnya!",
    epilogueVow:
      "Dunia ini luas banget, tapi selama kita jalan berdua, ke mana pun kita melangkah pasti selalu seru!",
    childMorningNote:
      "{childName} sibuk memilih pita warna-warni untuk dipakai saat acara jalan-jalan sore nanti.",
  },
  nyai_bahari: {
    npcId: "nyai_bahari",
    name: "Nyai Bahari",
    archetype: "composed_mentor",
    homeRegion: "desa_lauh_than",
    endearment: "pendampingku",
    morningGreeting:
      "Selamat pagi, angin laut hari ini bertiup tenang. Minumlah rebusan daun kelor dan ikan panggang ini sebelum menjejak dermaga.",
    travelLine:
      "Hormati setiap wilayah seperti kamu menghormati pasang surut samudra. Jangan serakah, dan jangan pernah meninggalkan kawan di tengah badai.",
    bab4HometownHook:
      "Sebagai pasangan Nyai Bahari, para nelayan Lauh Than dan Laksamana Bayu menerimamu dengan penghormatan penuh di dermaga selatan.",
    climaxBoothTitle: "Serambi Kearifan Bahari & Anyaman Kerang Pesisir",
    climaxDialogue:
      "Laut, hutan, gunung, dan kota akhirnya duduk dalam satu lingkar rasa syukur yang sama. Kehadiranmu di sisiku membuat pesan adat pesisir sampai ke hati warga.",
    epilogueVow:
      "Sebagaimana arus laut yang selalu mengenal jalan pulang ke teluk, langkahku selalu kembali pada ketenanganmu.",
    childMorningNote:
      "{childName} mendengarkan kisah angin selatan dengan mata berbinar sebelum berangkat bermain di halaman.",
  },
  elsa_frost: {
    npcId: "elsa_frost",
    name: "Elsa Frost",
    archetype: "composed_mentor",
    homeRegion: "desa_khulkhas",
    endearment: "hangatku",
    morningGreeting:
      "Selamat pagi. Udara agak sejuk, jadi aku menyeduh teh kayu manis hangat sebelum tungku studio dinyalakan. Duduklah sebentar.",
    travelLine:
      "Di ketinggian Khul'Khas atau jalanan licin mana pun, jangan tergesa-gesa. Seperti mendinginkan kaca, ketenangan menjaga segalanya tetap utuh.",
    bab4HometownHook:
      "Karena kamu menikah dengan Elsa Frost, warga Khul'Khas termasuk Tarek dan Syeikh Malik langsung membuka pintu studio dan bengkel lereng untukmu.",
    climaxBoothTitle: "Galeri Kaca Kristal Dingin & Bingkai Tempa Khul'Khas",
    climaxDialogue:
      "Dulu aku mengira karya kaca terbaik hanya bisa dinikmati dalam hening lereng gunung. Melihatnya berkilau di pusat kota bersamamu terasa jauh lebih hangat.",
    epilogueVow:
      "Di tengah dinginnya kabut gunung sekali pun, menggenggam tanganmu selalu cukup untuk mencairkan seluruh beku.",
    childMorningNote:
      "{childName} mengagumi pantulan cahaya pagi yang menembus vas kaca kecil di atas meja jendela.",
  },
  fatimah_salju: {
    npcId: "fatimah_salju",
    name: "Fatimah",
    archetype: "warm_caretaker",
    homeRegion: "desa_khulkhas",
    endearment: "sayang",
    morningGreeting:
      "Assalamualaikum, selamat pagi. Teko teh kapulaga dan roti gandum hangat baru saja matang; minumlah dulu agar tanganmu tetap hangat.",
    travelLine:
      "Ayahku Syeikh Malik juga menitipkan doa keselamatan untukmu. Jika angin kabut turun tiba-tiba, jangan ragu singgah berteduh lebih dulu.",
    bab4HometownHook:
      "Sebagai menantu Syeikh Malik dan pasangan Fatimah, kamu disambut hangat di kedai teh lereng dan langsung dipercaya Boris serta Lama Norbu.",
    climaxBoothTitle: "Kedai Teh Rempah Hangat & Jamuan Lereng Kabut",
    climaxDialogue:
      "Aroma kapulaga dan kayu manis dari lereng gunung kini menghangatkan warga di alun-alun kota. Senang sekali melihatmu menyapa tamu-tamu kita dengan ramah.",
    epilogueVow:
      "Sejauh apa pun perjalananmu mendaki atau merantau, teko teh di rumah kita akan selalu mengepul hangat menantimu.",
    childMorningNote:
      "{childName} membantu menata cangkir kayu kecil dan menyapa tamu yang lewat di depan teras.",
  },
  dara_rimba: {
    npcId: "dara_rimba",
    name: "Dara Rimba",
    archetype: "energetic_bold",
    homeRegion: "hutan_dha_mhai",
    endearment: "kawan sejati",
    morningGreeting:
      "Pagi! Aku sudah mengecek jalur pagi dan membawa buah hutan segar serta madu murni untuk sarapan kita. Siap melangkah?",
    travelLine:
      "Jaga matamu tetap awas pada kondisi jalan dan cuaca. Kalau butuh rute pintas yang aman di rimba atau bukit, ikuti tanda pohon yang kubuat.",
    bab4HometownHook:
      "Ikatanmu dengan Dara Rimba membuat Pak Wojo dan tim relawan Bram mempercayakan koordinasi jalur lintas rimba langsung padamu.",
    climaxBoothTitle: "Pos Edukasi Satwa Dilindungi & Jalur Hijau Dha Mhai",
    climaxDialogue:
      "Ternyata orang kota juga peduli pada kelestarian koridor satwa kalau dijelaskan langsung seperti ini! Rasanya luar biasa bisa berjuang berdampingan denganmu.",
    epilogueVow:
      "Hutan punya seribu jalan setapak, tapi hanya satu tempat yang selalu kupilih untuk kembali bersandar: dirimu.",
    childMorningNote:
      "{childName} antusias mencatat suara burung pagi di halaman sambil menirukan langkah patroli ibunya.",
  },
  embun_puri: {
    npcId: "embun_puri",
    name: "Embun Puri",
    archetype: "shy_earnest",
    homeRegion: "hutan_dha_mhai",
    endearment: "sayang",
    morningGreeting:
      "Selamat pagi... Teh daun mint rimba dan roti madunya sudah siap. Aku juga menuliskan catatan kecil tanaman obat yang mungkin kamu temui.",
    travelLine:
      "Jangan sembarangan menyentuh getah asing di alam liar, ya. Ambil contoh fotonya saja kalau ragu, nanti kita teliti bersama sepulangmu.",
    bab4HometownHook:
      "Embun Puri menghubungkanmu dengan jaringan riset botani Prof. Habibie dan Ki Ageng Joyo sebelum kamu berangkat lintas wilayah.",
    climaxBoothTitle: "Herbarium Terbuka & Konservasi Flora Obat",
    climaxDialogue:
      "Lihat, Prof. Habibie dan Ki Ageng Joyo sedang membandingkan catatan herbarium kita! Terima kasih karena tidak pernah menganggap mimpiku membosankan.",
    epilogueVow:
      "Seperti tunas anggrek hutan yang butuh ketekunan bertahun-tahun untuk mekar, cintaku padamu tumbuh tenang dan abadi.",
    childMorningNote:
      "{childName} membawa kaca pembesar mainan untuk mengamati embun di daun halaman rumah.",
  },
  nadia: {
    npcId: "nadia",
    name: "Nadia",
    archetype: "calm_listener",
    homeRegion: "kota_pratama",
    endearment: "sayang",
    morningGreeting:
      "Selamat pagi! Jadwal bus dan kapal pagi ini sudah kuringkas rapi di kartu kecil untukmu, lengkap dengan bekal roti dan air dingin.",
    travelLine:
      "Jangan lupa antre yang tertib dan cek jadwal kepulangan terakhir, ya. Aku selalu menunggu kabar selamatmu begitu sampai tujuan.",
    bab4HometownHook:
      "Berkat koordinasi Nadia dan Raden di Terminal Kota Pratama, seluruh jadwal transitmu menuju pesisir dan pegunungan berjalan mulus.",
    climaxBoothTitle: "Pusat Informasi Tamu & Jalur Antarmoda Pekan Raya",
    climaxDialogue:
      "Biasanya aku cuma melihat orang-orang berlalu-lalang mengejar tiket mereka. Hari ini kita menyambut semua warga dari lima wilayah untuk merayakan kebersamaan!",
    epilogueVow:
      "Dari ribuan jadwal keberangkatan yang kucatat setiap minggu, kepulanganmu ke rumah tetap menjadi waktu tiba paling kunanti.",
    childMorningNote:
      "{childName} menyusun karcis kertas mainan rapi di meja ruang tamu sambil menunggumu pulang.",
  },
  mira: {
    npcId: "mira",
    name: "Mira",
    archetype: "composed_mentor",
    homeRegion: "hutan_dha_mhai",
    endearment: "mitra hidupku",
    morningGreeting:
      "Selamat pagi. Seduhan kopi robusta Dha Mhai dan sarapan hangatnya sudah siap; laporan panen pagi juga sudah kuberikan ke pengurus lain agar hari ini kita leluasa.",
    travelLine:
      "Perhatikan kualitas bahan dan kejujuran timbangan di setiap daerah yang kamu singgahi. Kerja sama yang sehat selalu dimulai dari rasa saling percaya.",
    bab4HometownHook:
      "Sebagai pasangan Ketua Koperasi Mira, jalur pengiriman logistik antara Sukamaju, Dha Mhai, dan penginapan Raka terbuka penuh untukmu.",
    climaxBoothTitle: "Bursa Koperasi Usaha Bersama & Hasil Bumi Adil",
    climaxDialogue:
      "Lihat sendiri bagaimana petani kecil, relawan jembatan, dan pemilik warung kota bertransaksi dengan senyum lega hari ini. Perjuangan kita benar-benar berbuah!",
    epilogueVow:
      "Koperasi mengajari kita menjaga keadilan untuk banyak orang, dan bersamamu aku belajar arti memiliki rumah yang utuh.",
    childMorningNote:
      "{childName} membantu menempelkan label nama lucu di keranjang anyaman kecil milik keluarga.",
  },
});

function getSpouseStoryProfile(npcId) {
  if (!npcId) return null;
  const key = String(npcId).toLowerCase();
  return SPOUSE_PROFILES[key] || null;
}

function getSpousePersonalityArchetype(npcId) {
  const profile = getSpouseStoryProfile(npcId);
  if (!profile) return null;
  return ARCHETYPES[profile.archetype] || null;
}

module.exports = {
  ARCHETYPES,
  SPOUSE_PROFILES,
  getSpouseStoryProfile,
  getSpousePersonalityArchetype,
};
