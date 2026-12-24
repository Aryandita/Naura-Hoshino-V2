"use strict";

/**
 * cafeRecipes.js - Resep Kuliner & Tema Kedai Kopitiam Adisha (Naura Wilds)
 *
 * Seluruh ID resep dan tema menggunakan penamaan kanonikal Nusantara/Adisha
 * (sinkron dengan migrasi v59_retheme_user_cafes_nusantara). Bebas dari em-dash.
 */

const CAFE_RECIPES = [
  {
    id: "kopi_gula_aren",
    name: "Kopi Susu Gula Aren",
    emoji: "☕",
    emojiKey: "life_cafe",
    category: "DRINK",
    price: 180,
    requiredLevel: 1,
    description:
      "Racikan kopi tubruk hangat berpadu susu segar dan gula aren pilihan kebun Sukamaju.",
    ingredients: [
      { id: "wild_herbs", name: "Rerumputan Herbal Hijau", amount: 2 },
      { id: "purified_water", name: "Air Bersih Pegunungan", amount: 1 },
    ],
    buff: {
      type: "DUNGEON_PASS_DROP",
      value: 10,
      durationHours: 2,
      description: "+10% Peluang Jatuhan Kunci Dungeon",
    },
  },
  {
    id: "soto_mie_pratama",
    name: "Soto Mie Rempah Pratama",
    emoji: "🍜",
    emojiKey: "life_meal",
    category: "FOOD",
    price: 320,
    requiredLevel: 1,
    description:
      "Kuah kaldu bening sarat rempah Nusantara dengan suwiran ikan sungai segar dan mie kenyal.",
    ingredients: [
      { id: "wild_herbs", name: "Rerumputan Herbal Hijau", amount: 2 },
      { id: "freshwater_carp", name: "Ikan Mas Sungai", amount: 1 },
      { id: "purified_water", name: "Air Bersih Pegunungan", amount: 1 },
    ],
    buff: {
      type: "PROFESSION_XP",
      value: 15,
      durationHours: 3,
      description: "+15% Bonus XP Berkebun, Menambang & Memancing",
    },
  },
  {
    id: "es_dawet_rimba",
    name: "Es Dawet Beri Rimba",
    emoji: "🧋",
    emojiKey: "thirst",
    category: "DRINK",
    price: 220,
    requiredLevel: 2,
    description:
      "Minuman santan segar berisikan cendol lembut, sirup beri hutan, dan madu lebah rimba.",
    ingredients: [
      { id: "wild_berry", name: "Beri Liar Manis", amount: 2 },
      { id: "honeycomb_snack", name: "Camilan Sarang Lebah Madu", amount: 1 },
    ],
    buff: {
      type: "FRAGMENT_YIELD",
      value: 10,
      durationHours: 2,
      description: "+10% Bonus Perolehan Sukamaju Koin (SC)",
    },
  },
  {
    id: "nasi_bakar_adisha",
    name: "Nasi Bakar Pendekar Adisha",
    emoji: "🍱",
    emojiKey: "hunger",
    category: "FOOD",
    price: 420,
    requiredLevel: 3,
    description:
      "Nasi daun pisang panggang berisi daging asap dan ikan danau untuk bekal pemburu monster.",
    ingredients: [
      { id: "roasted_meat", name: "Daging Panggang Asap", amount: 2 },
      { id: "smoked_fish", name: "Ikan Asap Danau", amount: 1 },
    ],
    buff: {
      type: "RAID_DAMAGE",
      value: 25,
      durationHours: 4,
      description: "+25 Serangan Fisik di Pertarungan World Boss",
    },
  },
  {
    id: "es_campur_khulkhas",
    name: "Es Campur Madu Khul'Khas",
    emoji: "🍧",
    emojiKey: "season_winter",
    category: "DESSERT",
    price: 300,
    requiredLevel: 4,
    description:
      "Serutan es salju pegunungan dengan siraman madu hutan dan buah beri segar kesukaan pet.",
    ingredients: [
      { id: "wild_berry", name: "Beri Liar Manis", amount: 3 },
      { id: "honeycomb_snack", name: "Camilan Sarang Lebah Madu", amount: 2 },
    ],
    buff: {
      type: "PET_EXP",
      value: 20,
      durationHours: 2,
      description: "+20% Pertumbuhan XP Pet saat Ekspedisi",
    },
  },
  {
    id: "wedang_jahe_tambang",
    name: "Wedang Jahe Kristal Tambang",
    emoji: "🫖",
    emojiKey: "fire",
    category: "DRINK",
    price: 450,
    requiredLevel: 5,
    description:
      "Seduhan jahe merah pekat berpadu mineral hangat pegunungan yang memulihkan stamina seketika.",
    ingredients: [
      { id: "wild_herbs", name: "Rerumputan Herbal Hijau", amount: 3 },
      { id: "quartz_crystal", name: "Batu Kristal Kuarsa", amount: 1 },
    ],
    buff: {
      type: "ENERGY_RESTORE",
      value: 50,
      durationHours: 1,
      description: "Pemulihan Stamina Instan +50 Poin",
    },
  },
];

const CAFE_THEMES = {
  KEDAI_SUKAMAJU: {
    id: "KEDAI_SUKAMAJU",
    name: "Pendopo Kayu Sukamaju",
    description:
      "Nuansa bambu hangat, anyaman rotan, dan lentera minyak khas balai desa Sukamaju.",
    requiredLevel: 1,
    primary: "#D97706",
    secondary: "#3B2618",
    accent: "#A3E635",
  },
  KOPITIAM_PRATAMA: {
    id: "KOPITIAM_PRATAMA",
    name: "Kopitiam Klasik Pratama",
    description:
      "Interior kayu mahoni berkelas, meja marmer hangat, dan aroma kopi sangrai Kota Pratama.",
    requiredLevel: 3,
    primary: "#F59E0B",
    secondary: "#4A1D24",
    accent: "#FDE68A",
  },
  SERAMBI_KHULKHAS: {
    id: "SERAMBI_KHULKHAS",
    name: "Serambi Teh Pegunungan",
    description:
      "Pondok teh pinus yang tenang dengan perapian batu hangat dan pemandangan kabut pegunungan.",
    requiredLevel: 5,
    primary: "#38BDF8",
    secondary: "#0F2F2E",
    accent: "#86EFAC",
  },
};

function resolveCafeTheme(themeKey) {
  const normalized = String(themeKey || "KEDAI_SUKAMAJU").toUpperCase();
  return CAFE_THEMES[normalized] || CAFE_THEMES.KEDAI_SUKAMAJU;
}

/**
 * Menu favorit harian deterministik (berubah setiap 00:00 UTC).
 * Memberi bonus 1.5x SC dan +10 REP ekstra saat disajikan ke tamu.
 */
function getDailyCraving(nowMs = Date.now()) {
  const dayIndex = Math.floor(Number(nowMs) / 86400000);
  const idx =
    ((dayIndex % CAFE_RECIPES.length) + CAFE_RECIPES.length) %
    CAFE_RECIPES.length;
  return CAFE_RECIPES[idx];
}

module.exports = {
  CAFE_RECIPES,
  CAFE_THEMES,
  resolveCafeTheme,
  getDailyCraving,
  getRecipeById: (id) => CAFE_RECIPES.find((r) => r.id === id),
};
