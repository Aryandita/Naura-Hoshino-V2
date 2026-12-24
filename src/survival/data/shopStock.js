"use strict";

// Sumber kebenaran komposisi stok toko per wilayah, harga kalibrasi regional,
// serta properti/kendaraan kota. Menjamin warung desa, butik kota, wilayah
// pedalaman, dan koperasi kampus tidak saling tumpang tindih atau memotong opsi
// Select Menu (>25).

const items = require("./items");
const { DUNGEON_PASS_ID, DUNGEON_SPECIAL_PASS_ID } = require("./items_dungeon");

const EXCLUDED_IDS = [
  "oak_wood",
  "stone_pebble",
  "beast_fur",
  "wood",
  "stone",
  "fiber",
  "trash",
  "survival_started",
  "prop_gudang",
  "veh_bicycle",
  DUNGEON_PASS_ID,
  DUNGEON_SPECIAL_PASS_ID,
];

// Harga properti & kendaraan kota diselaraskan dengan gaji /survival work (200 - 4.500 PD).
const PROPERTIES = [
  {
    id: "prop_kos",
    name: "Kamar Kos AC Pratama (Properti)",
    price: 1500,
    category: "special",
    description:
      "Hunian kamar kos ber-AC strategis di pusat Kota Pratama untuk istirahat hemat dan pemulihan stamina lebih baik.",
  },
  {
    id: "veh_motor",
    name: "Skutik Harian Kota (Kendaraan)",
    price: 4500,
    category: "special",
    description:
      "Sepeda motor skutik lincah untuk mobilitas cepat di Kota Pratama dan memangkas biaya perjalanan antarwilayah.",
  },
  {
    id: "prop_rumah",
    name: "Rumah Klaster Pratama (Properti)",
    price: 22000,
    category: "special",
    description:
      "Rumah klaster modern yang luas untuk menempatkan dekorasi interior, beristirahat maksimal, dan membangun keluarga.",
  },
  {
    id: "prop_mansion",
    name: "Mansion Kebayoran Pratama (Properti)",
    price: 95000,
    category: "special",
    description:
      "Kediaman mewah eksklusif di distrik elite Pratama dengan kapasitas dekorasi dan prestise tertinggi di Benua Adisha.",
  },
];

const EXTRA_CATEGORIES = {
  desa: { pass: "Kunci Dungeon Pemula" },
  kota: { pass: "Kunci Dungeon Kota" },
  desa_khulkhas: { pass: "Kunci Goa Es Khul'Khas" },
  hutan_dha_mhai: { pass: "Kunci Rimba Dha Mhai" },
  desa_lauh_than: { pass: "Peta & Kunci Palung Laut" },
  tambang_raksasa: { pass: "Akses Terowongan Tambang" },
  kampus_draken: {},
};

// Katalog terkurasi Nusantara per toko & kategori (maks 25 opsi per kategori).
// Harga di desa & wilayah alam memakai SC (1 SC ~= Rp 1.000 kebutuhan harian),
// harga kota memakai PD (selaras gaji 200-4.500 PD), kampus Draken memakai VB.
const REGIONAL_STOCK = {
  desa: {
    consumable: [
      { id: "purified_water", price: 10 },
      { id: "coconut_water", price: 12 },
      { id: "mineral_water", price: 10 },
      { id: "apple", price: 12 },
      { id: "potato", price: 10 },
      { id: "wild_berry", price: 12 },
      { id: "dried_mushroom", price: 14 },
      { id: "grilled_corn", price: 15 },
      { id: "village_coffee", price: 10 },
      { id: "nasi_bungkus", price: 18 },
      { id: "herb_tea", price: 20 },
      { id: "ginger_milk", price: 22 },
      { id: "herbal_salve", price: 25 },
      { id: "roasted_meat", price: 35 },
      { id: "bandaid", price: 15 },
      { id: "bandage", price: 35 },
    ],
    material: [
      { id: "worm_bait", price: 5 },
      { id: "wild_herbs", price: 20 },
      { id: "coal_lump", price: 25 },
      { id: "charcoal", price: 30 },
      { id: "copper_ore", price: 30 },
      { id: "whetstone", price: 45 },
      { id: "copper_ingot", price: 95 },
      { id: "tanned_leather", price: 120 },
    ],
    seed: [
      { id: "seed_wheat", price: 25 },
      { id: "seed_potato", price: 45 },
      { id: "seed_apple", price: 90 },
    ],
    tools: [
      { id: "stone_hoe", price: 120 },
      { id: "slingshot", price: 120 },
      { id: "bamboo_fishing_rod", price: 140 },
      { id: "wooden_axe", price: 150 },
      { id: "wooden_pickaxe", price: 150 },
      { id: "watering_can", price: 180 },
      { id: "wooden_sword", price: 180 },
      { id: "cloth_hood", price: 140 },
      { id: "wooden_buckler", price: 200 },
      { id: "sickle", price: 220 },
      { id: "rusty_machete", price: 240 },
      { id: "leather_tunic", price: 260 },
      { id: "iron_pickaxe", price: 650 },
      { id: "iron_hatchet", price: 650 },
      { id: "iron_broadsword", price: 850 },
    ],
    pet_food: [
      { id: "small_fish", price: 25 },
      { id: "bone", price: 35 },
    ],
    pass: [{ id: DUNGEON_PASS_ID, price: 400 }],
  },

  kota: {
    consumable: [
      { id: "mineral_water", price: 12 },
      { id: "boba_tea", price: 25 },
      { id: "energy_drink", price: 25 },
      { id: "focus_capsule", price: 30 },
      { id: "cyber_ration_pack", price: 40 },
      { id: "spicy_ramen_bowl", price: 45 },
      { id: "ramen_bowl", price: 55 },
      { id: "bandage", price: 20 },
      { id: "nano_healing_stim", price: 65 },
      { id: "health_potion", price: 120 },
      { id: "naura_elixir", price: 160 },
      { id: "stamina_tonic", price: 180 },
      { id: "mega_potion", price: 380 },
      { id: "phoenix_down", price: 1200 },
      { id: "trial_voucher_1d", price: 1500 },
    ],
    tools: [
      { id: "sprinkler_drone", price: 850 },
      { id: "steel_drill_pick", price: 900 },
      { id: "alloy_chainsaw", price: 950 },
      { id: "pro_fishing_rod", price: 1100 },
      { id: "maglev_boots", price: 1200 },
      { id: "silver_axe", price: 1300 },
      { id: "shock_baton", price: 1400 },
      { id: "carbon_exosuit", price: 1500 },
      { id: "plasma_aegis", price: 1550 },
      { id: "plasma_katana", price: 1600 },
      { id: "composite_recurve", price: 1700 },
      { id: "silver_rapier", price: 1800 },
      { id: "titanium_pickaxe", price: 2800 },
      { id: "diamond_sword", price: 4200 },
      { id: "aether_blade", price: 4800 },
      { id: "plasma_blade", price: 5500 },
    ],
    booster: [
      { id: "basic_shovel", price: 120 },
      { id: "leather_gloves", price: 250 },
      { id: "miners_lamp", price: 350 },
      { id: "rain_coat", price: 400 },
      { id: "steel_pickaxe", price: 500 },
      { id: "sturdy_backpack", price: 650 },
      { id: "enchanted_gloves", price: 1100 },
      { id: "lucky_charm", price: 1800 },
      { id: "laptop_gaming", price: 2800 },
      { id: "vip_card", price: 5000 },
      { id: "cyber_glasses", price: 6500 },
      { id: "golden_ticket", price: 11000 },
      { id: "nano_suit", price: 16000 },
    ],
    skill: [
      { id: "skill_book_str", price: 2000 },
      { id: "skill_book_agi", price: 2000 },
      { id: "skill_book_int", price: 2000 },
    ],
    decoration: [
      { id: "deco_potted_plant", price: 200 },
      { id: "deco_small_bed", price: 450 },
      { id: "deco_warm_lamp", price: 550 },
      { id: "deco_bookshelf", price: 850 },
      { id: "deco_neon_sign", price: 1200 },
      { id: "deco_kitchen_set", price: 1400 },
      { id: "deco_premium_bed", price: 2200 },
      { id: "deco_bath_tub", price: 2800 },
      { id: "deco_alchemy_table", price: 3500 },
      { id: "deco_tv_gaming", price: 4500 },
      { id: "deco_hologram_display", price: 7500 },
    ],
    material: [
      { id: "iron_ingot", price: 140 },
      { id: "steel_ingot", price: 280 },
      { id: "silver_ingot", price: 650 },
      { id: "carbon_fiber_sheet", price: 900 },
      { id: "forge_blueprint", price: 1200 },
      { id: "titanium_alloy", price: 1400 },
      { id: "refined_aetherium", price: 1800 },
      { id: "titanium_ingot", price: 2200 },
      { id: "mana_crystal", price: 2400 },
      { id: "polished_diamond", price: 5500 },
    ],
    special: [
      { id: "prop_kos", price: 1500 },
      { id: "veh_motor", price: 4500 },
      { id: "prop_rumah", price: 22000 },
      { id: "prop_mansion", price: 95000 },
      { id: "dating_ticket", price: 350 },
      { id: "streak_shield", price: 400 },
      { id: "gacha_ticket", price: 800 },
      { id: "pet_egg", price: 2500 },
      { id: "marriage_ring", price: 4500 },
      { id: "vip_pass_7d", price: 12000 },
    ],
    pass: [{ id: DUNGEON_SPECIAL_PASS_ID, price: 1200 }],
  },

  desa_khulkhas: {
    consumable: [
      { id: "teh_hangat_kayu_manis_khulkhas", price: 20 },
      { id: "salep_anti_radang_dingin", price: 30 },
      { id: "oxygenated_spring_water", price: 35 },
      { id: "daging_beruang_salju", price: 65 },
      { id: "resep_sup_hangat_khulkhas", price: 120 },
      { id: "starlight_brew", price: 250 },
    ],
    tools: [
      { id: "batu_api_perapian", price: 120 },
      { id: "tactical_visor", price: 850 },
      { id: "steel_drill_pick", price: 950 },
      { id: "bulu_serigala_gletser", price: 950 },
      { id: "tactical_halberd", price: 1100 },
      { id: "belati_kristal_es", price: 1200 },
      { id: "strider_greaves", price: 1600 },
    ],
    material: [
      { id: "taring_serigala_salju", price: 180 },
      { id: "quartz_crystal", price: 450 },
      { id: "air_mata_gletser", price: 1200 },
      { id: "kristal_es_abadi", price: 2500 },
    ],
    pass: [{ id: "silver_dungeon_key", price: 900 }],
  },

  hutan_dha_mhai: {
    consumable: [
      { id: "honeycomb_snack", price: 35 },
      { id: "antidote_vial", price: 40 },
      { id: "madu_lebah_raksasa", price: 45 },
      { id: "wild_honeycomb", price: 60 },
      { id: "resep_teh_akar_rimba", price: 110 },
      { id: "eliksir_embun_rimba", price: 150 },
    ],
    tools: [
      { id: "scout_treads", price: 480 },
      { id: "reinforced_shield", price: 550 },
      { id: "hunting_bow", price: 650 },
      { id: "jubah_kamuflase_dha_mhai", price: 950 },
      { id: "busur_akar_dha_mhai", price: 1150 },
      { id: "nanotech_scythe", price: 1800 },
    ],
    material: [
      { id: "jamur_spora_ungu", price: 85 },
      { id: "bioluminescent_spore", price: 220 },
      { id: "kayu_akar_gelap", price: 240 },
      { id: "taring_babi_hutan_purba", price: 260 },
      { id: "resin_dha_mhai", price: 850 },
      { id: "kristal_akar_bioluminesen", price: 1100 },
    ],
    pass: [{ id: DUNGEON_PASS_ID, price: 400 }],
  },

  desa_lauh_than: {
    consumable: [
      { id: "coconut_water", price: 12 },
      { id: "smoked_fish", price: 28 },
      { id: "ikan_bakar_rempah_mbok_darmi", price: 32 },
      { id: "cyber_ration_pack", price: 45 },
      { id: "ikan_naga_abyssal", price: 180 },
    ],
    tools: [
      { id: "scrap_dagger", price: 180 },
      { id: "fiberglass_rod", price: 480 },
      { id: "bronze_spear", price: 520 },
      { id: "jangkar_besi_lauh_than", price: 850 },
      { id: "carbon_reel_rod", price: 1100 },
      { id: "tombak_trisula_nelayan", price: 1300 },
      { id: "jimat_ombak_nyai_bahari", price: 1400 },
      { id: "tabung_oksigen_penyelam", price: 1600 },
    ],
    material: [
      { id: "worm_bait", price: 5 },
      { id: "rumput_laut_emas", price: 60 },
      { id: "glass_shard", price: 80 },
      { id: "monster_scale", price: 260 },
      { id: "sisik_monster_karang", price: 280 },
      { id: "freshwater_pearl", price: 650 },
      { id: "mutiara_palung_hitam", price: 2400 },
    ],
    pass: [
      { id: "peta_palung_bawah_laut", price: 750 },
      { id: "silver_dungeon_key", price: 900 },
    ],
  },

  tambang_raksasa: {
    consumable: [
      { id: "purified_water", price: 10 },
      { id: "nasi_bungkus", price: 18 },
      { id: "herbal_salve", price: 25 },
      { id: "energy_drink", price: 35 },
      { id: "hearty_stew", price: 50 },
      { id: "stamina_tonic", price: 140 },
    ],
    tools: [
      { id: "leather_gloves", price: 320 },
      { id: "stone_pickaxe", price: 350 },
      { id: "miners_lamp", price: 420 },
      { id: "steel_helmet", price: 480 },
      { id: "iron_pickaxe", price: 650 },
      { id: "war_hammer", price: 1600 },
      { id: "titanium_pickaxe", price: 2400 },
    ],
    material: [
      { id: "copper_ore", price: 30 },
      { id: "coal", price: 45 },
      { id: "iron_ore", price: 85 },
      { id: "obsidian_stone", price: 180 },
      { id: "silver_ore", price: 380 },
      { id: "mythril_ore", price: 950 },
      { id: "titanium_ingot", price: 2200 },
    ],
    pass: [{ id: "silver_dungeon_key", price: 900 }],
  },

  kampus_draken: {
    consumable: [
      { id: "focus_capsule", price: 1 },
      { id: "dragon_fruit_nectar", price: 2 },
      { id: "ambrosia_of_the_gods", price: 5 },
    ],
    skill: [
      { id: "skill_book_str", price: 4 },
      { id: "skill_book_agi", price: 4 },
      { id: "skill_book_int", price: 4 },
    ],
    special: [
      { id: "market_discount_voucher", price: 2 },
      { id: "standard_gacha_coupon", price: 3 },
      { id: "golden_dungeon_key", price: 3 },
      { id: "premium_gacha_coupon", price: 6 },
      { id: "celestial_gate_pass", price: 15 },
    ],
  },
};

function isExcluded(id) {
  return EXCLUDED_IDS.includes(id);
}

function extraCategories(shopKey) {
  return EXTRA_CATEGORIES[shopKey] || {};
}

function findItem(id) {
  return items.find((entry) => entry && entry.id === id) || null;
}

function propertyById(id) {
  return PROPERTIES.find((entry) => entry.id === id) || null;
}

function resolveCatalogEntry(id) {
  return findItem(id) || propertyById(id);
}

/** Mengambil daftar item terkurasi per toko & kategori dengan harga regional. */
function stockForShop(shopKey, category) {
  const shopCfg = REGIONAL_STOCK[shopKey];
  if (shopCfg) {
    const entries = shopCfg[category] || [];
    return entries
      .map((spec) => {
        const base = resolveCatalogEntry(spec.id);
        if (!base) return null;
        return {
          ...base,
          category,
          price: spec.price,
        };
      })
      .filter(Boolean)
      .slice(0, 25);
  }
  return exclusiveStock(shopKey, category);
}

/** Mencari harga kalibrasi toko untuk sebuah item bila tersedia di toko itu. */
function priceOverrideFor(shopKey, itemId) {
  const shopCfg = REGIONAL_STOCK[shopKey];
  if (!shopCfg) return null;
  for (const list of Object.values(shopCfg)) {
    const hit = list.find((spec) => spec.id === itemId);
    if (hit) return hit.price;
  }
  return null;
}

/** Cek apakah item resmi tersedia di etalase toko regional tertentu. */
function isAvailableInShop(shopKey, itemId, allowedCategories = null) {
  const shopCfg = REGIONAL_STOCK[shopKey];
  if (!shopCfg) return false;
  for (const [cat, list] of Object.entries(shopCfg)) {
    if (allowedCategories && !allowedCategories[cat]) continue;
    if (list.some((spec) => spec.id === itemId)) return true;
  }
  return false;
}

function exclusiveStock(shopKey, category) {
  if (REGIONAL_STOCK[shopKey]) {
    if (category === "special" && shopKey === "kota") {
      return PROPERTIES.map((p) => ({ ...p }));
    }
    if (category === "pass") {
      return stockForShop(shopKey, "pass");
    }
    return [];
  }

  if (category === "special" && shopKey === "kota") return [...PROPERTIES];

  if (category === "pass") {
    const item = findItem(
      shopKey === "kota" ? DUNGEON_SPECIAL_PASS_ID : DUNGEON_PASS_ID,
    );
    return item ? [item] : [];
  }

  return [];
}

module.exports = {
  EXCLUDED_IDS,
  PROPERTIES,
  EXTRA_CATEGORIES,
  REGIONAL_STOCK,
  isExcluded,
  extraCategories,
  exclusiveStock,
  stockForShop,
  priceOverrideFor,
  isAvailableInShop,
  propertyById,
  findItem,
};
