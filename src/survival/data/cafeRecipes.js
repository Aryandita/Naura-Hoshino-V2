"use strict";

/**
 * cafeRecipes.js - Resep Kuliner, Cabang Lokasi & Tema Kedai Kopitiam Adisha (Naura Wilds)
 *
 * Seluruh ID resep, cabang, dan tema menggunakan penamaan kanonikal Nusantara/Adisha
 * (sinkron dengan migrasi v59_retheme_user_cafes_nusantara & v60_cafe_branches_pratama).
 * Bebas dari em-dash.
 */

const CAFE_BRANCHES = Object.freeze({
  desa_sukamaju: Object.freeze({
    id: "desa_sukamaju",
    name: "Kedai Kopi & Warung Sukamaju",
    regionLabel: "Desa Sukamaju",
    currencyCode: "SC",
    currencyKind: "fragment",
    requiredLevel: 1,
    requiredReputation: 0,
    unlockCostSc: 0,
    unlockCostPd: 0,
  }),
  kota_pratama: Object.freeze({
    id: "kota_pratama",
    name: "Kopitiam & Kafe Kota Pratama",
    regionLabel: "Kota Pratama",
    currencyCode: "PD",
    currencyKind: "coin",
    requiredLevel: 3,
    requiredReputation: 100,
    unlockCostSc: 3000,
    unlockCostPd: 250,
  }),
});

const CAFE_RECIPES = [
  {
    id: "kopi_gula_aren",
    name: "Kopi Susu Gula Aren",
    emoji: "\u2615",
    emojiKey: "life_cafe",
    category: "DRINK",
    price: 180,
    pdPrice: 10,
    requiredLevel: 1,
    branchExclusive: null,
    unlockCostPd: 0,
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
    emoji: "\uD83C\uDF5C",
    emojiKey: "life_meal",
    category: "FOOD",
    price: 320,
    pdPrice: 18,
    requiredLevel: 1,
    branchExclusive: null,
    unlockCostPd: 0,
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
    emoji: "\uD83E\uDDCB",
    emojiKey: "thirst",
    category: "DRINK",
    price: 220,
    pdPrice: 13,
    requiredLevel: 2,
    branchExclusive: null,
    unlockCostPd: 0,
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
    emoji: "\uD83C\uDF71",
    emojiKey: "hunger",
    category: "FOOD",
    price: 420,
    pdPrice: 24,
    requiredLevel: 3,
    branchExclusive: null,
    unlockCostPd: 0,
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
    emoji: "\uD83C\uDF67",
    emojiKey: "season_winter",
    category: "DESSERT",
    price: 300,
    pdPrice: 17,
    requiredLevel: 4,
    branchExclusive: null,
    unlockCostPd: 0,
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
    emoji: "\uD83E\uDED6",
    emojiKey: "fire",
    category: "DRINK",
    price: 450,
    pdPrice: 26,
    requiredLevel: 5,
    branchExclusive: null,
    unlockCostPd: 0,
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
  // === 4 Menu Spesial Eksklusif Cabang Kota Pratama ===
  {
    id: "kopi_arabika_pratama",
    name: "Kopi Susu Arabika Pratama",
    emoji: "\u2615",
    emojiKey: "life_cafe",
    category: "DRINK",
    price: 480,
    pdPrice: 28,
    requiredLevel: 3,
    branchExclusive: "kota_pratama",
    unlockCostPd: 0,
    description:
      "Seduhan Arabika sangrai khas Kopitiam Kota Pratama berpadu susu jahe hangat dan air pegunungan.",
    ingredients: [
      { id: "village_coffee", name: "Kopi Tubruk Desa", amount: 2 },
      { id: "ginger_milk", name: "Susu Jahe Hangat", amount: 1 },
      {
        id: "purified_water",
        name: "Bumbung Air Mata Air Adisha",
        amount: 1,
      },
    ],
    buff: {
      type: "PD_YIELD",
      value: 12,
      durationHours: 2,
      description: "+12% Bonus Perolehan Pratama Dollar (PD)",
    },
  },
  {
    id: "rawon_iga_pratama",
    name: "Rawon Iga Rempah Pratama",
    emoji: "\uD83C\uDF5C",
    emojiKey: "life_meal",
    category: "FOOD",
    price: 560,
    pdPrice: 35,
    requiredLevel: 4,
    branchExclusive: "kota_pratama",
    unlockCostPd: 80,
    description:
      "Kuah kluwek pekat berempah pilihan dengan daging asap empuk kesukaan para pendekar Kota Pratama.",
    ingredients: [
      { id: "roasted_meat", name: "Sate Daging Rempah Asap", amount: 2 },
      { id: "wild_herbs", name: "Daun Sirih & Rimpang Liar", amount: 2 },
      {
        id: "oxygenated_spring_water",
        name: "Air Embun Gletser Khul'Khas",
        amount: 1,
      },
    ],
    buff: {
      type: "RAID_DAMAGE",
      value: 40,
      durationHours: 4,
      description: "+40 Serangan Fisik di Pertarungan World Boss",
    },
  },
  {
    id: "nasi_liwet_salmon_pratama",
    name: "Nasi Liwet Salmon Adisha",
    emoji: "\uD83C\uDF71",
    emojiKey: "hunger",
    category: "FOOD",
    price: 680,
    pdPrice: 44,
    requiredLevel: 5,
    branchExclusive: "kota_pratama",
    unlockCostPd: 120,
    description:
      "Hidangan prestisius nasi liwet gurih dengan potongan salmon dan cakalang asap pesisir selatan.",
    ingredients: [
      { id: "salmon", name: "Ikan Salmon", amount: 2 },
      {
        id: "smoked_fish",
        name: "Ikan Asap Cakalang Lauh Than",
        amount: 1,
      },
      { id: "wild_herbs", name: "Daun Sirih & Rimpang Liar", amount: 2 },
    ],
    buff: {
      type: "PROFESSION_XP",
      value: 25,
      durationHours: 4,
      description: "+25% Bonus XP Profesi (Berkebun, Menambang & Memancing)",
    },
  },
  {
    id: "es_naga_draken_pratama",
    name: "Es Sari Buah Naga Draken",
    emoji: "\uD83C\uDF67",
    emojiKey: "thirst",
    category: "DESSERT",
    price: 820,
    pdPrice: 55,
    requiredLevel: 6,
    branchExclusive: "kota_pratama",
    unlockCostPd: 160,
    description:
      "Dessert dingin mewah dari sari buah lereng Draken, air kelapa muda, dan madu ratu lebah.",
    ingredients: [
      {
        id: "dragon_fruit_nectar",
        name: "Sari Buah Lereng Lahar Draken",
        amount: 1,
      },
      { id: "coconut_water", name: "Air Kelapa Muda", amount: 2 },
      {
        id: "honeycomb_snack",
        name: "Madu Murni Ratu Lebah Dha Mhal",
        amount: 1,
      },
    ],
    buff: {
      type: "DUNGEON_PASS_DROP",
      value: 20,
      durationHours: 3,
      description: "+20% Peluang Jatuhan Kunci Dungeon",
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

function resolveCafeBranch(branchKey) {
  const normalized = String(branchKey || "desa_sukamaju").toLowerCase();
  return CAFE_BRANCHES[normalized] || CAFE_BRANCHES.desa_sukamaju;
}

function getEffectiveBranchId(cafe) {
  if (cafe && cafe.branch === "kota_pratama" && Boolean(cafe.pratamaUnlocked)) {
    return "kota_pratama";
  }
  return "desa_sukamaju";
}

function getRecipePrice(recipe, branchId = "desa_sukamaju") {
  if (!recipe) return 0;
  if (branchId === "kota_pratama") {
    return Math.max(1, Number(recipe.pdPrice) || Math.round(recipe.price / 18));
  }
  return Math.max(1, Number(recipe.price) || 180);
}

/**
 * Periksa status akses resep berdasarkan cabang aktif, lisensi Pratama, level, dan pembelian PD.
 * @returns {{ allowed: boolean, reason: string|null, requiredLevel?: number, unlockCostPd?: number }}
 */
function checkRecipeAccess(cafe, recipe) {
  if (!recipe) return { allowed: false, reason: "RECIPE_NOT_FOUND" };
  const unlockedList = Array.isArray(cafe?.unlockedRecipes)
    ? cafe.unlockedRecipes
    : ["kopi_gula_aren", "soto_mie_pratama"];
  const level = Number(cafe?.level) || 1;
  const pratamaUnlocked = Boolean(cafe?.pratamaUnlocked);
  const effectiveBranch = getEffectiveBranchId(cafe);

  if (recipe.branchExclusive === "kota_pratama") {
    if (!pratamaUnlocked) {
      return { allowed: false, reason: "PRATAMA_LOCKED" };
    }
    if (effectiveBranch !== "kota_pratama") {
      return {
        allowed: false,
        reason: "WRONG_BRANCH",
        requiredBranch: "kota_pratama",
      };
    }
  }

  if (level < (Number(recipe.requiredLevel) || 1)) {
    return {
      allowed: false,
      reason: "RECIPE_LOCKED",
      requiredLevel: recipe.requiredLevel,
    };
  }

  if (Number(recipe.unlockCostPd) > 0 && !unlockedList.includes(recipe.id)) {
    return {
      allowed: false,
      reason: "RECIPE_PURCHASE_REQUIRED",
      unlockCostPd: recipe.unlockCostPd,
    };
  }

  return { allowed: true, reason: null };
}

function isRecipeUnlockedForCafe(cafe, recipe) {
  return checkRecipeAccess(cafe, recipe).allowed;
}

/**
 * Menu favorit harian deterministik (berubah setiap 00:00 UTC).
 * Default mengambil dari 6 resep dasar agar seluruh pemain bisa berpartisipasi.
 * Saat di cabang Kota Pratama, dapat menyertakan resep eksklusif Pratama.
 */
function getDailyCraving(nowMs = Date.now(), branchId = "desa_sukamaju") {
  const pool =
    branchId === "kota_pratama"
      ? CAFE_RECIPES
      : CAFE_RECIPES.filter((r) => !r.branchExclusive);
  const dayIndex = Math.floor(Number(nowMs) / 86400000);
  const idx = ((dayIndex % pool.length) + pool.length) % pool.length;
  return pool[idx];
}

module.exports = {
  CAFE_BRANCHES,
  CAFE_RECIPES,
  CAFE_THEMES,
  resolveCafeTheme,
  resolveCafeBranch,
  getEffectiveBranchId,
  getRecipePrice,
  checkRecipeAccess,
  isRecipeUnlockedForCafe,
  getDailyCraving,
  getRecipeById: (id) => CAFE_RECIPES.find((r) => r.id === id),
};
