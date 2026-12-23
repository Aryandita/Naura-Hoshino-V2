"use strict";

const fs = require("node:fs");
const path = require("node:path");
const npcsData = require("../../src/survival/data/npcs");
const { greetings: npcGreetings } = require("../../src/survival/data/npcGreetings");
const { SHOPS } = require("../../src/survival/data/shopkeepers");
const { isChildNpc } = require("../../src/survival/helpers/romancePolicy");

const CHAR_PORTRAIT_DIR = path.join(
  __dirname,
  "../../assets/survival/characters",
);

const SHOP_BY_NPC_ID = Object.values(SHOPS).reduce((acc, shop) => {
  if (shop?.npcId) acc[shop.npcId] = shop;
  return acc;
}, {});

const RELATIONSHIP_TYPES = new Set(["teman", "romansa"]);

const CURATED_NPC_SPECS = Object.freeze([
  // Desa Sukamaju (4)
  {
    id: "kades_tirto",
    regionId: "desa_sukamaju",
    archetype: "villager",
    defaultAnim: "Idle",
    colors: {
      skin: "#f2cbb0",
      outfit: "#2b6cb0",
      accent: "#ecc94b",
      hair: "#cbd5e1",
      hat: "#5c4033",
    },
    extraGreetings: [
      "Desa Sukamaju hari ini terasa ramai sekali, ya.",
      "Kalau melewati jembatan menuju Kota Pratama, hati-hati di jalan.",
    ],
  },
  {
    id: "ningsih",
    regionId: "desa_sukamaju",
    archetype: "villager",
    defaultAnim: "Work",
    colors: {
      skin: "#f6d2b8",
      outfit: "#2f855a",
      accent: "#f6e05e",
      hair: "#3b2820",
      hat: "#4a3222",
    },
    extraGreetings: [
      "Tanaman pagi ini tumbuh subur sekali berkat embun desa.",
      "Coba mampir ke kebun kalau kamu butuh bahan herbal segar.",
    ],
  },
  {
    id: "bagas",
    regionId: "desa_sukamaju",
    archetype: "miner",
    defaultAnim: "Work",
    colors: {
      skin: "#e3b290",
      outfit: "#4a5568",
      accent: "#f97316",
      hair: "#1f2937",
      hat: "#7c2d12",
    },
    extraGreetings: [
      "Besi terbaik selalu ditempa dengan sabar di atas bara panas.",
      "Kalau alatmu mulai tumpul, mampir saja ke bengkelku.",
    ],
  },
  {
    id: "budi",
    regionId: "desa_sukamaju",
    archetype: "villager",
    defaultAnim: "Walk",
    colors: {
      skin: "#f5cfa8",
      outfit: "#0ea5e9",
      accent: "#fef08a",
      hair: "#2d1d17",
      hat: "#3b2f2f",
    },
    extraGreetings: [
      "Kincir angin desa berputar cepat banget hari ini!",
      "Aku sering dengar ada kucing bertopi penyihir muncul saat malam tiba.",
    ],
  },

  // Kota Pratama (4)
  {
    id: "bupati_rahmat",
    regionId: "kota_pratama",
    archetype: "scholar",
    defaultAnim: "Idle",
    colors: {
      skin: "#e8be9e",
      outfit: "#1e3a8a",
      accent: "#fbbf24",
      hair: "#94a3b8",
      hat: "#0f172a",
    },
    extraGreetings: [
      "Selamat menikmati gemerlap dan layanan modern Kota Pratama.",
      "Jembatan utama kota menghubungkan hampir seluruh penjuru Adisha.",
    ],
  },
  {
    id: "laras",
    regionId: "kota_pratama",
    archetype: "villager",
    defaultAnim: "Work",
    colors: {
      skin: "#f7d6be",
      outfit: "#be185d",
      accent: "#fde68a",
      hair: "#3f2722",
      hat: "#5b2138",
    },
    extraGreetings: [
      "Aroma kopi hangat selalu pas dinikmati sambil melihat kota.",
      "Shino sering banget nongkrong di sekitar alun-alun kota.",
    ],
  },
  {
    id: "bripka_agus",
    regionId: "kota_pratama",
    archetype: "guard",
    defaultAnim: "Walk",
    colors: {
      skin: "#dfa984",
      outfit: "#1e293b",
      accent: "#facc15",
      hair: "#1e1b18",
      hat: "#0f172a",
    },
    extraGreetings: [
      "Situasi Kota Pratama aman terkendali. Tetap patuhi rambu, ya.",
      "Patroli sore selalu ramai dengan pedagang lintas pulau.",
    ],
  },
  {
    id: "wulan",
    regionId: "kota_pratama",
    archetype: "scholar",
    defaultAnim: "Idle",
    colors: {
      skin: "#f6d4bc",
      outfit: "#4338ca",
      accent: "#c4b5fd",
      hair: "#1f2937",
      hat: "#312e81",
    },
    extraGreetings: [
      "Di arsip kota tertulis kisah roh rubah penjaga mata air hutan.",
      "Membaca peta sambil mendengarkan angin sore itu menenangkan.",
    ],
  },
  {
    id: "mbak_rini",
    regionId: "kota_pratama",
    archetype: "merchant",
    defaultAnim: "Idle",
    colors: {
      skin: "#f6d3bc",
      outfit: "#6b21a8",
      accent: "#f59e0b",
      hair: "#1f2937",
      hat: "#4c1d95",
    },
    extraGreetings: [
      "Selamat datang di Butik & Pasar Modern Pratama! Pilih barang standar kota terbaikmu.",
      "Kalau gaji PD sudah cair, mampir lagi buat upgrade perlengkapanmu, ya.",
    ],
  },

  // Hutan Dha Mhai (4)
  {
    id: "dara_rimba",
    regionId: "hutan_dha_mhai",
    archetype: "guard",
    defaultAnim: "Walk",
    colors: {
      skin: "#e9bf9c",
      outfit: "#166534",
      accent: "#5eead4",
      hair: "#1e293b",
      hat: "#14532d",
    },
    extraGreetings: [
      "Rimba purba ini menyimpan banyak misteri di balik kabutnya.",
      "Jika kamu melihat cahaya biru dekat gerbang Torii, dekati pelan-pelan.",
    ],
  },
  {
    id: "kakek_danu",
    regionId: "hutan_dha_mhai",
    archetype: "villager",
    defaultAnim: "Work",
    colors: {
      skin: "#dcb08d",
      outfit: "#5b4636",
      accent: "#a7f3d0",
      hair: "#cbd5e1",
      hat: "#3e2723",
    },
    extraGreetings: [
      "Getah damar terbaik hanya keluar saat hutan terasa tenang.",
      "Pepohonan di sini lebih tua dari desa mana pun di Adisha.",
    ],
  },
  {
    id: "embun_puri",
    regionId: "hutan_dha_mhai",
    archetype: "scholar",
    defaultAnim: "Idle",
    colors: {
      skin: "#f6d5bf",
      outfit: "#6d28d9",
      accent: "#2dd4bf",
      hair: "#312e81",
      hat: "#4c1d95",
    },
    extraGreetings: [
      "Ramuan cahaya hutan sangat peka terhadap pergantian waktu.",
      "Mata air mistis di sini bersinar lebih terang saat malam tiba.",
    ],
  },
  {
    id: "pak_wojo",
    regionId: "hutan_dha_mhai",
    archetype: "guard",
    defaultAnim: "Idle",
    colors: {
      skin: "#d8a47f",
      outfit: "#3f6212",
      accent: "#d97706",
      hair: "#334155",
      hat: "#365314",
    },
    extraGreetings: [
      "Jejak kaki di tepi kolam hutan sering kali bukan jejak biasa.",
      "Tetap waspada dan nikmati udara sejuk Dha Mhai.",
    ],
  },

  // Desa Lauh Than (4)
  {
    id: "kapten_reza",
    regionId: "desa_lauh_than",
    archetype: "guard",
    defaultAnim: "Idle",
    colors: {
      skin: "#dfa984",
      outfit: "#0369a1",
      accent: "#fde047",
      hair: "#1e293b",
      hat: "#0c4a6e",
    },
    extraGreetings: [
      "Mercusuar menyala terang untuk menuntun setiap kapal pulang.",
      "Ombak Lauh Than hari ini ramah untuk berlayar.",
    ],
  },
  {
    id: "nyai_bahari",
    regionId: "desa_lauh_than",
    archetype: "scholar",
    defaultAnim: "Idle",
    colors: {
      skin: "#e3b695",
      outfit: "#0f766e",
      accent: "#fcd34d",
      hair: "#e2e8f0",
      hat: "#115e59",
    },
    extraGreetings: [
      "Laut selatan selalu punya cerita bagi mereka yang mau mendengar.",
      "Dengar deburan ombak itu, tenangkan pikiran sejenak.",
    ],
  },
  {
    id: "mbok_darmi",
    regionId: "desa_lauh_than",
    archetype: "merchant",
    defaultAnim: "Work",
    colors: {
      skin: "#e8bb97",
      outfit: "#c2410c",
      accent: "#fde68a",
      hair: "#292524",
      hat: "#92400e",
    },
    extraGreetings: [
      "Ikan bakar rempah hangat baru saja turun dari bara!",
      "Paling nikmat disantap sambil menikmati senja di dermaga.",
    ],
  },
  {
    id: "doro_penyelam",
    regionId: "desa_lauh_than",
    archetype: "miner",
    defaultAnim: "Walk",
    colors: {
      skin: "#e0ae8b",
      outfit: "#0284c7",
      accent: "#38bdf8",
      hair: "#1e293b",
      hat: "#075985",
    },
    extraGreetings: [
      "Di bawah terumbu sana ada kilau biru yang tak pernah padam.",
      "Lampu selamku selalu siap sebelum menyelam ke palung.",
    ],
  },

  // Desa Khul'Khas (4)
  {
    id: "syeikh_malik",
    regionId: "desa_khulkhas",
    archetype: "scholar",
    defaultAnim: "Idle",
    colors: {
      skin: "#e5ba97",
      outfit: "#1e3a8a",
      accent: "#e2e8f0",
      hair: "#cbd5e1",
      hat: "#0f172a",
    },
    extraGreetings: [
      "Angin gunung es menguji keteguhan hati setiap pengembara.",
      "Hangatkan badan di dekat sumber air panas sebelum melanjutkan perjalanan.",
    ],
  },
  {
    id: "elsa_frost",
    regionId: "desa_khulkhas",
    archetype: "scholar",
    defaultAnim: "Idle",
    colors: {
      skin: "#fae0d0",
      outfit: "#38bdf8",
      accent: "#e0f2fe",
      hair: "#dbeafe",
      hat: "#0284c7",
    },
    extraGreetings: [
      "Kristal salju Khul'Khas memantulkan warna langit saat fajar.",
      "Hati-hati melangkah di jalur yang agak licin, ya.",
    ],
  },
  {
    id: "fatimah_salju",
    regionId: "desa_khulkhas",
    archetype: "merchant",
    defaultAnim: "Work",
    colors: {
      skin: "#f1c7aa",
      outfit: "#9d174d",
      accent: "#fde68a",
      hair: "#3b2318",
      hat: "#831843",
    },
    extraGreetings: [
      "Secangkir teh jahe gletser bisa langsung mengusir dingin.",
      "Semua pengembara selalu disambut hangat di tenda ini.",
    ],
  },
  {
    id: "lama_norbu",
    regionId: "desa_khulkhas",
    archetype: "villager",
    defaultAnim: "Idle",
    colors: {
      skin: "#e3b593",
      outfit: "#b45309",
      accent: "#fef08a",
      hair: "#475569",
      hat: "#78350f",
    },
    extraGreetings: [
      "Hening di puncak es mengajarkan kita menghargai setiap hembusan napas.",
      "Semoga langkahmu di benua Adisha selalu diberkahi ketenangan.",
    ],
  },

  // Kampus Universitas Draken (3)
  {
    id: "prof_habibie",
    regionId: "kampus_draken",
    archetype: "scholar",
    defaultAnim: "Idle",
    colors: {
      skin: "#e6ba98",
      outfit: "#3730a3",
      accent: "#fbbf24",
      hair: "#94a3b8",
      hat: "#1e1b4b",
    },
    extraGreetings: [
      "Rasa ingin tahu adalah bahan bakar terbesar dari setiap inovasi.",
      "Jam menara Draken menjadi penanda waktu belajar terbaik.",
    ],
  },
  {
    id: "koperasi_draken",
    regionId: "kampus_draken",
    archetype: "merchant",
    defaultAnim: "Work",
    colors: {
      skin: "#f0c7a8",
      outfit: "#7e22ce",
      accent: "#f59e0b",
      hair: "#27272a",
      hat: "#581c87",
    },
    extraGreetings: [
      "Butuh perlengkapan kuliah atau info beasiswa? Tanyakan saja padaku.",
      "Koperasi Draken selalu ramai saat pergantian jam kelas.",
    ],
  },
  {
    id: "gargoyle_malakor",
    regionId: "kampus_draken",
    archetype: "guard",
    defaultAnim: "Walk",
    colors: {
      skin: "#dfb08e",
      outfit: "#312e81",
      accent: "#f43f5e",
      hair: "#1e1b4b",
      hat: "#1e293b",
    },
    extraGreetings: [
      "Area kampus dan terminal kargo tetap tertib berkat patroli rutin.",
      "Jangan lupa menikmati sakura yang bermekaran di halaman utama.",
    ],
  },

  // Kawasan Tambang Raksasa (3)
  {
    id: "kang_jajang",
    regionId: "tambang_raksasa",
    archetype: "miner",
    defaultAnim: "Work",
    colors: {
      skin: "#dfa882",
      outfit: "#57534e",
      accent: "#f59e0b",
      hair: "#1c1917",
      hat: "#f59e0b",
    },
    extraGreetings: [
      "Lori tambang jalan terus hari ini, pastikan rel tetap lapang!",
      "Kalau dengar suara gemerincing di dekat kristal biru, coba tengok baik-baik.",
    ],
  },
  {
    id: "kang_deden",
    regionId: "tambang_raksasa",
    archetype: "miner",
    defaultAnim: "Walk",
    colors: {
      skin: "#d69e78",
      outfit: "#44403c",
      accent: "#38bdf8",
      hair: "#292524",
      hat: "#ca8a04",
    },
    extraGreetings: [
      "Terowongan baru di balik tebing sudah diperkuat balok kayu kokoh.",
      "Lampu helm adalah sahabat terbaik setiap penambang.",
    ],
  },
  {
    id: "gaston",
    regionId: "tambang_raksasa",
    archetype: "merchant",
    defaultAnim: "Idle",
    colors: {
      skin: "#e8bb99",
      outfit: "#7f1d1d",
      accent: "#eab308",
      hair: "#1c1917",
      hat: "#450a0a",
    },
    extraGreetings: [
      "Sttt... di dekat bongkahan kristal bersinar konon ada penjaga mungil tersembunyi.",
      "Semua bijih langka pasti punya harganya sendiri di pasar gelap.",
    ],
  },

  // 5 Secret Easter Egg NPCs
  {
    id: "pak_damar",
    regionId: "kota_pratama",
    archetype: "merchant",
    defaultAnim: "Walk",
    isEasterEgg: true,
    bridgeRoute: ["desa_sukamaju", "kota_pratama"],
    easterEggHint: "Menyeberangi jembatan antara Desa Sukamaju dan Kota Pratama",
    colors: {
      skin: "#ecc09d",
      outfit: "#b45309",
      accent: "#fde047",
      hair: "#292524",
      hat: "#78350f",
    },
    extraGreetings: [
      "Jembatan Sukamaju-Pratama adalah jalur dagang paling sibuk sekaligus paling penuh kejutan!",
      "Haha, kamu ketemu aku pas lagi bawa karung rahasia melintasi selat!",
    ],
  },
  {
    id: "hoshino_neko",
    name: "Hoshino Neko",
    title: "Kucing Penjaga Malam Atap",
    regionId: "desa_sukamaju",
    archetype: "neko",
    defaultAnim: "Idle",
    isEasterEgg: true,
    activeTime: "night",
    localPos: [-1.85, -1.35],
    useRoofSnap: true,
    personality:
      "Misterius, menggemaskan, sedikit jahil, suka atap tinggi dan ikan bakar malam, sesekali menyelipkan kata meow.",
    easterEggHint: "Muncul di atap rumah Desa Sukamaju saat sore atau malam",
    colors: {
      skin: "#f8fafc",
      outfit: "#1e1b4b",
      accent: "#f472b6",
      hair: "#312e81",
      hat: "#4c1d95",
    },
    extraGreetings: [
      "Meow... hanya petualang yang suka begadang yang bisa melihatku di atas atap!",
      "Topi penyihirku siap menjaga mimpi seluruh warga Desa Sukamaju malam ini.",
      "Sst, jangan bilang Naura aku suka mencuri ikan bakar dari Lauh Than!",
    ],
  },
  {
    id: "kitsune_roh",
    name: "Kitsune Roh",
    title: "Roh Rubah Mata Air Purba",
    regionId: "hutan_dha_mhai",
    archetype: "kitsune",
    defaultAnim: "Idle",
    isEasterEgg: true,
    localPos: [-1.75, 1.35],
    personality:
      "Anggun, tenang, bijaksana, berbicara puitis tentang keseimbangan alam dan mata air purba Hutan Dha Mhai.",
    easterEggHint: "Tersembunyi dekat gerbang Torii & kolam mistis Hutan Dha Mhai",
    colors: {
      skin: "#f0f9ff",
      outfit: "#7dd3fc",
      accent: "#fbbf24",
      hair: "#e0f2fe",
      hat: "#0284c7",
    },
    extraGreetings: [
      "Salam, pengembara. Jarang ada langkah manusia yang menemukan mata air ini.",
      "Cahaya di ekorku menyala ketika Hutan Dha Mhai merasa damai.",
      "Rawat keseimbangan alam di Adisha, dan jalanmu akan selalu bercahaya.",
    ],
  },
  {
    id: "shino_hoshino",
    regionId: "kota_pratama",
    archetype: "villager",
    defaultAnim: "Idle",
    isEasterEgg: true,
    localPos: [1.55, 1.25],
    easterEggHint: "Menunggu di dekat alun-alun Kota Pratama",
    colors: {
      skin: "#fde2d0",
      outfit: "#db2777",
      accent: "#f9a8d4",
      hair: "#ec4899",
      hat: "#831843",
    },
    extraGreetings: [
      "Hehe, Kak Naura lagi masuk studio maintenance 3D sementara, jadi aku yang jaga alun-alun!",
      "Model 3D Kak Naura nanti bakal balik jauh lebih kece, sabar ya sambil keliling Adisha.",
      "Kalau capek jalan-jalan di kota, ayo ngopi bareng di kafe Laras!",
    ],
  },
  {
    id: "golem_kristal",
    name: "Golem Kristal Mini",
    title: "Penjaga Rahasia Tambang Raksasa",
    regionId: "tambang_raksasa",
    archetype: "crystal_golem",
    defaultAnim: "Work",
    isEasterEgg: true,
    localPos: [1.85, -1.65],
    personality:
      "Polos, setia, sedikit kaku tapi hangat, suka bunyi gemerincing kristal, bangga menjaga tambang yang berkilau.",
    easterEggHint: "Bersembunyi di dekat kristal bercahaya Tambang Raksasa",
    colors: {
      skin: "#bae6fd",
      outfit: "#334155",
      accent: "#38bdf8",
      hair: "#0ea5e9",
      hat: "#1e293b",
    },
    extraGreetings: [
      "Clink... clonk... Aku penjaga mungil kristal paling bercahaya di Tambang Raksasa!",
      "Jangan takut, bongkahan batuku cuma terasa sedikit geli kalau disentuh.",
      "Kristal di punggungku menyala lebih terang saat senja turun di tambang.",
    ],
  },
]);

function resolvePortraitUrl(npcRow) {
  const filename = npcRow?.image;
  if (!filename || typeof filename !== "string") return null;
  const safeName = path.basename(filename);
  const fullPath = path.join(CHAR_PORTRAIT_DIR, safeName);
  if (!fs.existsSync(fullPath)) return null;
  return `/assets/survival/characters/${safeName}`;
}

function buildMapNpcs() {
  return CURATED_NPC_SPECS.map((spec) => {
    const src = npcsData[spec.id] || null;
    const shop = SHOP_BY_NPC_ID[spec.id] || null;
    const canBuildRelationship = Boolean(
      src && RELATIONSHIP_TYPES.has(src.type),
    );
    const baseGreeting =
      typeof npcGreetings[spec.id] === "string"
        ? npcGreetings[spec.id].trim()
        : null;
    const greetingsList = [
      ...(baseGreeting ? [baseGreeting] : []),
      ...(Array.isArray(spec.extraGreetings) ? spec.extraGreetings : []),
    ];

    return {
      id: spec.id,
      name: spec.name || src?.name || spec.id,
      title: spec.title || src?.title || "Warga Adisha",
      regionId: spec.regionId,
      archetype: spec.archetype,
      defaultAnim: spec.defaultAnim || "Idle",
      isEasterEgg: Boolean(spec.isEasterEgg),
      activeTime: spec.activeTime || "all",
      bridgeRoute: spec.bridgeRoute || null,
      localPos: spec.localPos || null,
      useRoofSnap: Boolean(spec.useRoofSnap),
      easterEggHint: spec.easterEggHint || null,
      npcType: src?.type || "easter_egg",
      canBuildRelationship,
      canGift: canBuildRelationship,
      canMarry: Boolean(src?.type === "romansa" && !isChildNpc(spec.id)),
      shopKey: shop?.key || null,
      shopName: shop?.shopName || null,
      personality: spec.personality || src?.personality || "",
      colors: spec.colors,
      greetings:
        greetingsList.length > 0
          ? greetingsList
          : ["Halo! Senang bertemu denganmu di Benua Adisha."],
      portraitUrl: resolvePortraitUrl(src),
    };
  });
}

function getMapNpcById(npcId) {
  const id = String(npcId || "").trim();
  if (!id) return null;
  return buildMapNpcs().find((n) => n.id === id) || null;
}

module.exports = {
  CURATED_NPC_SPECS,
  SHOP_BY_NPC_ID,
  buildMapNpcs,
  getMapNpcById,
};
