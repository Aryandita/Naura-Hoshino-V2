"use strict";

// Pemetaan emoji objek kustom (tanpa emoji wajah Naura) untuk seluruh item toko,
// pasar, dan inventaris agar tampilan katalog seragam serta bebas ikon kotak generik.

const ui = require("../../config/ui");

function isConfiguredTag(str) {
  return (
    typeof str === "string" &&
    /^<(a)?:[a-zA-Z0-9_]{2,32}:(\d+)>$/.test(str.trim())
  );
}

// Prioritas 1: key ikon Canva 32-item baru (dipakai otomatis bila ID portal terpasang)
// Prioritas 2: key ikon objek kustom naura_custom yang sudah aktif di portal
// Prioritas 3: Unicode objek yang rapi (hanya jika portal slot belum diunggah)
const ITEM_VISUAL_MAP = {
  // Consumables & Drinks
  mineral_water: { custom: "rpg_waterbottle", unicode: "💧" },
  water: { custom: "rpg_waterbottle", unicode: "💧" },
  purified_water: { custom: "rpg_waterbottle", unicode: "🎋" },
  oxygenated_spring_water: { custom: "rpg_droplet", unicode: "💧" },
  coconut_water: {
    custom: "shop_coconut_water",
    fallbackKey: "rpg_droplet",
    unicode: "🥥",
  },
  apple: { custom: "rpg_apple", unicode: "🍎" },
  golden_apple_deluxe: { custom: "rpg_apple", unicode: "🍏" },
  potato: { custom: "shop_potato", fallbackKey: "life_meal", unicode: "🥔" },
  wild_berry: {
    custom: "shop_wild_berry",
    fallbackKey: "rpg_flower",
    unicode: "🫐",
  },
  berry: {
    custom: "shop_wild_berry",
    fallbackKey: "rpg_flower",
    unicode: "🫐",
  },
  dried_mushroom: {
    custom: "shop_wild_berry",
    fallbackKey: "rpg_fiber",
    unicode: "🍄",
  },
  grilled_corn: {
    custom: "shop_grilled_corn",
    fallbackKey: "life_meal",
    unicode: "🌽",
  },
  village_coffee: { custom: "life_cafe", unicode: "☕" },
  focus_capsule: { custom: "life_cafe", unicode: "☕" },
  starlight_brew: {
    custom: "shop_ginger_milk",
    fallbackKey: "life_cafe",
    unicode: "☕",
  },
  nasi_bungkus: {
    custom: "shop_nasi_bungkus",
    fallbackKey: "life_meal",
    unicode: "🍙",
  },
  cyber_ration_pack: {
    custom: "shop_nasi_bungkus",
    fallbackKey: "life_meal",
    unicode: "🍙",
  },
  cosmic_bento_box: {
    custom: "shop_nasi_bungkus",
    fallbackKey: "life_meal",
    unicode: "🍱",
  },
  herb_tea: {
    custom: "shop_herbal_tea",
    fallbackKey: "life_cafe",
    unicode: "🍵",
  },
  energy_tea: {
    custom: "shop_herbal_tea",
    fallbackKey: "life_cafe",
    unicode: "🍵",
  },
  energy_drink: {
    custom: "shop_herbal_tea",
    fallbackKey: "rpg_potion",
    unicode: "🍵",
  },
  stamina_drink: {
    custom: "shop_herbal_tea",
    fallbackKey: "rpg_potion",
    unicode: "⚡",
  },
  teh_hangat_kayu_manis_khulkhas: {
    custom: "shop_herbal_tea",
    fallbackKey: "life_cafe",
    unicode: "🍵",
  },
  resep_teh_akar_rimba: {
    custom: "shop_herbal_tea",
    fallbackKey: "rpg_scroll",
    unicode: "📜",
  },
  ginger_milk: {
    custom: "shop_ginger_milk",
    fallbackKey: "life_cafe",
    unicode: "☕",
  },
  kopi_gula_aren: {
    custom: "shop_ginger_milk",
    fallbackKey: "life_cafe",
    unicode: "☕",
  },
  es_dawet_rimba: {
    custom: "shop_boba_tea",
    fallbackKey: "thirst",
    unicode: "🧋",
  },
  nasi_bakar_adisha: {
    custom: "shop_roasted_meat",
    fallbackKey: "hunger",
    unicode: "🍱",
  },
  es_campur_khulkhas: {
    custom: "shop_ice",
    fallbackKey: "season_winter",
    unicode: "🍧",
  },
  wedang_jahe_tambang: {
    custom: "shop_ginger_milk",
    fallbackKey: "fire",
    unicode: "🫖",
  },
  herbal_salve: {
    custom: "shop_herbal_salve",
    fallbackKey: "rpg_potion",
    unicode: "🧴",
  },
  salep_anti_radang_dingin: {
    custom: "shop_herbal_salve",
    fallbackKey: "rpg_potion",
    unicode: "🧴",
  },
  roasted_meat: {
    custom: "shop_roasted_meat",
    fallbackKey: "rpg_hunger",
    unicode: "🍢",
  },
  cooked_meat: {
    custom: "shop_roasted_meat",
    fallbackKey: "rpg_hunger",
    unicode: "🍖",
  },
  giant_rabbit_satay: {
    custom: "shop_roasted_meat",
    fallbackKey: "rpg_hunger",
    unicode: "🍢",
  },
  daging_beruang_salju: {
    custom: "shop_roasted_meat",
    fallbackKey: "rpg_hunger",
    unicode: "🥩",
  },
  bandaid: { custom: "rpg_bandage", unicode: "🩹" },
  bandage: { custom: "rpg_bandage", unicode: "🩹" },
  boba_tea: {
    custom: "shop_boba_tea",
    fallbackKey: "life_cafe",
    unicode: "🧋",
  },
  starlight_boba: {
    custom: "shop_boba_tea",
    fallbackKey: "life_cafe",
    unicode: "🧋",
  },
  spicy_ramen_bowl: {
    custom: "shop_ramen",
    fallbackKey: "life_meal",
    unicode: "🍜",
  },
  ramen_bowl: { custom: "shop_ramen", fallbackKey: "life_meal", unicode: "🍜" },
  soto_mie_pratama: {
    custom: "shop_ramen",
    fallbackKey: "life_meal",
    unicode: "🍜",
  },
  instant_noodles: {
    custom: "shop_ramen",
    fallbackKey: "life_meal",
    unicode: "🍜",
  },
  hearty_stew: { custom: "shop_stew", fallbackKey: "life_meal", unicode: "🍲" },
  ikan_bakar_rempah_mbok_darmi: {
    custom: "shop_stew",
    fallbackKey: "rpg_fish",
    unicode: "🍲",
  },
  resep_sup_hangat_khulkhas: {
    custom: "shop_stew",
    fallbackKey: "rpg_scroll",
    unicode: "🍲",
  },
  opor_ayam: { custom: "shop_stew", fallbackKey: "life_meal", unicode: "🍲" },
  ketupat: {
    custom: "shop_nasi_bungkus",
    fallbackKey: "life_meal",
    unicode: "🍙",
  },
  wild_honeycomb: {
    custom: "shop_honey",
    fallbackKey: "rpg_hunger",
    unicode: "🍯",
  },
  honeycomb_snack: {
    custom: "shop_honey",
    fallbackKey: "rpg_hunger",
    unicode: "🍯",
  },
  madu_lebah_raksasa: {
    custom: "shop_honey",
    fallbackKey: "rpg_hunger",
    unicode: "🍯",
  },
  honey_toast: {
    custom: "shop_honey",
    fallbackKey: "life_meal",
    unicode: "🍯",
  },
  naura_elixir: {
    custom: "shop_elixir",
    fallbackKey: "rpg_potion",
    unicode: "🧪",
  },
  eliksir_embun_rimba: {
    custom: "shop_elixir",
    fallbackKey: "rpg_potion",
    unicode: "🧪",
  },
  elixir_of_life: {
    custom: "shop_elixir",
    fallbackKey: "rpg_potion",
    unicode: "🧪",
  },
  health_potion: { custom: "rpg_potion", unicode: "🧪" },
  healing_potion_small: { custom: "rpg_potion", unicode: "🧪" },
  healing_potion_medium: { custom: "rpg_potion", unicode: "🧪" },
  healing_potion_large: { custom: "rpg_potion", unicode: "🧪" },
  mega_potion: { custom: "rpg_potion", unicode: "🧪" },
  stamina_tonic: {
    custom: "shop_elixir",
    fallbackKey: "rpg_potion",
    unicode: "⚡",
  },
  nano_healing_stim: { custom: "rpg_medicine", unicode: "💊" },
  antidote_vial: { custom: "rpg_medicine", unicode: "🧪" },
  phoenix_down: { custom: "ui_fire", unicode: "🔥" },
  phoenix_elixir: { custom: "ui_fire", unicode: "🔥" },
  dragon_fruit_nectar: {
    custom: "shop_elixir",
    fallbackKey: "rpg_potion",
    unicode: "🍹",
  },
  ambrosia_of_the_gods: { custom: "ui_trophy", unicode: "🏆" },
  smoked_fish: { custom: "rpg_fish", unicode: "🐟" },
  cooked_fish: { custom: "rpg_fish", unicode: "🐟" },
  salmon: { custom: "rpg_salmon", unicode: "🍣" },
  small_fish: { custom: "rpg_fish", unicode: "🐟" },
  ikan_naga_abyssal: { custom: "rpg_fish_legendary", unicode: "🐟" },
  bone: { custom: "shop_pet_bone", fallbackKey: "rpg_paw", unicode: "🦴" },
  worm_bait: {
    custom: "shop_pet_bone",
    fallbackKey: "rpg_fishingrod",
    unicode: "🪱",
  },

  // Materials & Ores
  wood: { custom: "rpg_log", unicode: "🪵" },
  kayu_akar_gelap: { custom: "rpg_log", unicode: "🪵" },
  stone: { custom: "rpg_stone", unicode: "🪨" },
  obsidian_stone: { custom: "rpg_stone", unicode: "🪨" },
  fiber: { custom: "rpg_fiber", unicode: "🌿" },
  wild_herbs: { custom: "rpg_flower", unicode: "🌿" },
  rumput_laut_emas: { custom: "rpg_fiber", unicode: "🌿" },
  dried_herb: { custom: "rpg_fiber", unicode: "🌿" },
  jamur_spora_ungu: {
    custom: "shop_wild_berry",
    fallbackKey: "rpg_fiber",
    unicode: "🍄",
  },
  bioluminescent_spore: { custom: "ai_sparkle", unicode: "✨" },
  coal: { custom: "shop_coal", fallbackKey: "rpg_stone", unicode: "🪨" },
  coal_lump: { custom: "shop_coal", fallbackKey: "rpg_stone", unicode: "🪨" },
  charcoal: { custom: "shop_coal", fallbackKey: "rpg_stone", unicode: "🪨" },
  whetstone: { custom: "shop_coal", fallbackKey: "rpg_stone", unicode: "🪨" },
  copper_ore: {
    custom: "shop_copper_ore",
    fallbackKey: "rpg_iron",
    unicode: "🪨",
  },
  iron_ore: { custom: "rpg_iron", unicode: "⛓️" },
  silver_ore: {
    custom: "shop_copper_ore",
    fallbackKey: "rpg_iron",
    unicode: "🪨",
  },
  mythril_ore: {
    custom: "shop_crystal",
    fallbackKey: "rpg_diamond_ore",
    unicode: "💎",
  },
  copper_ingot: {
    custom: "shop_metal_ingot",
    fallbackKey: "rpg_iron",
    unicode: "🧱",
  },
  iron_ingot: {
    custom: "shop_metal_ingot",
    fallbackKey: "rpg_iron",
    unicode: "🧱",
  },
  steel_ingot: {
    custom: "shop_metal_ingot",
    fallbackKey: "rpg_iron",
    unicode: "🔩",
  },
  silver_ingot: {
    custom: "shop_metal_ingot",
    fallbackKey: "rpg_iron",
    unicode: "🧱",
  },
  titanium_alloy: {
    custom: "shop_metal_ingot",
    fallbackKey: "rpg_iron",
    unicode: "⚙️",
  },
  titanium_ingot: {
    custom: "shop_metal_ingot",
    fallbackKey: "rpg_iron",
    unicode: "🧱",
  },
  refined_aetherium: {
    custom: "shop_crystal",
    fallbackKey: "rpg_diamond_ore",
    unicode: "🔷",
  },
  mana_crystal: {
    custom: "shop_crystal",
    fallbackKey: "rpg_orb",
    unicode: "🔮",
  },
  quartz_crystal: {
    custom: "shop_crystal",
    fallbackKey: "rpg_diamond_ore",
    unicode: "💎",
  },
  kristal_es_abadi: {
    custom: "shop_crystal",
    fallbackKey: "rpg_diamond_ore",
    unicode: "❄️",
  },
  kristal_akar_bioluminesen: {
    custom: "shop_crystal",
    fallbackKey: "rpg_orb",
    unicode: "💎",
  },
  polished_diamond: { custom: "rpg_diamond_ore", unicode: "💎" },
  tanned_leather: {
    custom: "shop_leather",
    fallbackKey: "rpg_armor",
    unicode: "🟫",
  },
  carbon_fiber_sheet: {
    custom: "shop_leather",
    fallbackKey: "rpg_scroll",
    unicode: "📜",
  },
  forge_blueprint: { custom: "rpg_scroll", unicode: "📜" },
  freshwater_pearl: {
    custom: "shop_pearl",
    fallbackKey: "rpg_gem",
    unicode: "🦪",
  },
  mutiara_palung_hitam: {
    custom: "shop_pearl",
    fallbackKey: "rpg_gem",
    unicode: "🦪",
  },
  resin_dha_mhai: { custom: "rpg_potion", unicode: "🧪" },
  air_mata_gletser: { custom: "rpg_droplet", unicode: "💧" },
  monster_scale: { custom: "mod_shield", unicode: "🛡️" },
  sisik_monster_karang: { custom: "mod_shield", unicode: "🛡️" },
  taring_serigala_salju: { custom: "rpg_dagger", unicode: "🦷" },
  taring_babi_hutan_purba: { custom: "rpg_dagger", unicode: "🐗" },
  glass_shard: {
    custom: "shop_crystal",
    fallbackKey: "rpg_gem",
    unicode: "🔷",
  },

  // Seeds & Farming Tools
  seed_wheat: {
    custom: "shop_seed_bag",
    fallbackKey: "rpg_plant",
    unicode: "🌾",
  },
  seed_potato: {
    custom: "shop_seed_bag",
    fallbackKey: "rpg_plant",
    unicode: "🥔",
  },
  seed_apple: {
    custom: "shop_seed_bag",
    fallbackKey: "rpg_plant",
    unicode: "🌱",
  },
  stone_hoe: { custom: "shop_hoe", fallbackKey: "rpg_tools", unicode: "⚒️" },
  sickle: { custom: "shop_hoe", fallbackKey: "rpg_tools", unicode: "⚒️" },
  watering_can: {
    custom: "shop_watering_can",
    fallbackKey: "rpg_droplet",
    unicode: "🚿",
  },
  sprinkler_drone: {
    custom: "shop_watering_can",
    fallbackKey: "ui_rocket",
    unicode: "🛸",
  },

  // Tools, Boosters, Weapons, Armor
  basic_shovel: { custom: "rpg_tools", unicode: "⛏️" },
  wooden_pickaxe: { custom: "mc_pickaxe", unicode: "⛏️" },
  stone_pickaxe: { custom: "mc_pickaxe", unicode: "⛏️" },
  iron_pickaxe: { custom: "mc_pickaxe", unicode: "⛏️" },
  steel_pickaxe: { custom: "mc_pickaxe", unicode: "⛏️" },
  titanium_pickaxe: { custom: "mc_pickaxe", unicode: "⛏️" },
  steel_drill_pick: { custom: "mc_pickaxe", unicode: "⛏️" },
  wooden_axe: { custom: "rpg_axe", unicode: "🪓" },
  iron_hatchet: { custom: "rpg_axe", unicode: "🪓" },
  silver_axe: { custom: "rpg_axe", unicode: "🪓" },
  alloy_chainsaw: { custom: "rpg_axe", unicode: "🪚" },
  war_hammer: { custom: "rpg_forge", unicode: "🔨" },
  fishing_rod: { custom: "rpg_fishingrod", unicode: "🎣" },
  bamboo_fishing_rod: { custom: "rpg_fishingrod", unicode: "🎣" },
  bamboo_rod: { custom: "rpg_fishingrod", unicode: "🎣" },
  fiberglass_rod: { custom: "rpg_fishingrod", unicode: "🎣" },
  carbon_reel_rod: { custom: "rpg_fishingrod", unicode: "🎣" },
  pro_fishing_rod: { custom: "rpg_fishingrod", unicode: "🎣" },
  slingshot: { custom: "arcade_target", unicode: "🎯" },
  wooden_sword: { custom: "rpg_sword", unicode: "🗡️" },
  iron_broadsword: { custom: "rpg_sword", unicode: "⚔️" },
  silver_rapier: { custom: "rpg_sword", unicode: "🗡️" },
  diamond_sword: { custom: "rpg_sword", unicode: "⚔️" },
  plasma_blade: { custom: "rpg_sword", unicode: "⚡" },
  plasma_katana: { custom: "rpg_sword", unicode: "⚡" },
  aether_blade: { custom: "rpg_sword", unicode: "🗡️" },
  shock_baton: { custom: "rpg_wand", unicode: "🪄" },
  rusty_machete: { custom: "rpg_dagger", unicode: "🗡️" },
  belati_kristal_es: { custom: "rpg_dagger", unicode: "🗡️" },
  scrap_dagger: { custom: "rpg_dagger", unicode: "🗡️" },
  composite_recurve: { custom: "rpg_bow_rifle", unicode: "🏹" },
  hunting_bow: { custom: "rpg_bow_rifle", unicode: "🏹" },
  busur_akar_dha_mhai: { custom: "rpg_bow_rifle", unicode: "🏹" },
  nanotech_scythe: {
    custom: "shop_hoe",
    fallbackKey: "rpg_sword",
    unicode: "🌙",
  },
  bronze_spear: {
    custom: "shop_trident",
    fallbackKey: "rpg_sword",
    unicode: "🔱",
  },
  tombak_trisula_nelayan: {
    custom: "shop_trident",
    fallbackKey: "rpg_sword",
    unicode: "🔱",
  },
  tactical_halberd: {
    custom: "shop_trident",
    fallbackKey: "rpg_axe",
    unicode: "🪓",
  },
  jangkar_besi_lauh_than: { custom: "rpg_tools", unicode: "⚓" },
  tabung_oksigen_penyelam: { custom: "rpg_wave", unicode: "🤿" },
  cloth_hood: {
    custom: "shop_helmet",
    fallbackKey: "mod_shield",
    unicode: "🧢",
  },
  steel_helmet: {
    custom: "shop_helmet",
    fallbackKey: "mod_shield",
    unicode: "🪖",
  },
  tactical_visor: {
    custom: "shop_helmet",
    fallbackKey: "ai_vision",
    unicode: "🥽",
  },
  wooden_buckler: { custom: "mod_shield", unicode: "🛡️" },
  plasma_aegis: { custom: "mod_shield", unicode: "🛡️" },
  reinforced_shield: { custom: "mod_shield", unicode: "🛡️" },
  streak_shield: { custom: "mod_shield", unicode: "🛡️" },
  leather_tunic: {
    custom: "shop_armor",
    fallbackKey: "mod_shield",
    unicode: "🦺",
  },
  carbon_exosuit: {
    custom: "shop_armor",
    fallbackKey: "mod_shield",
    unicode: "🦺",
  },
  nano_suit: {
    custom: "shop_armor",
    fallbackKey: "sys_booster",
    unicode: "🦺",
  },
  rain_coat: { custom: "rpg_coat", unicode: "🧥" },
  bulu_serigala_gletser: { custom: "rpg_coat", unicode: "🧥" },
  jubah_kamuflase_dha_mhai: { custom: "rpg_coat", unicode: "🍃" },
  maglev_boots: {
    custom: "shop_boots",
    fallbackKey: "rpg_flee",
    unicode: "🥾",
  },
  strider_greaves: {
    custom: "shop_boots",
    fallbackKey: "rpg_flee",
    unicode: "🥾",
  },
  scout_treads: {
    custom: "shop_boots",
    fallbackKey: "rpg_flee",
    unicode: "🥾",
  },
  leather_gloves: {
    custom: "shop_gloves",
    fallbackKey: "rpg_tools",
    unicode: "🧤",
  },
  enchanted_gloves: {
    custom: "shop_gloves",
    fallbackKey: "ai_sparkle",
    unicode: "🧤",
  },
  miners_lamp: {
    custom: "shop_lantern",
    fallbackKey: "ui_idea",
    unicode: "🏮",
  },
  batu_api_perapian: { custom: "ui_fire", unicode: "🔥" },
  sturdy_backpack: { custom: "rpg_backpack", unicode: "🎒" },
  laptop_gaming: { custom: "naura_cpu", unicode: "💻" },
  cyber_glasses: { custom: "ai_vision", unicode: "👓" },
  jimat_ombak_nyai_bahari: { custom: "rpg_orb", unicode: "🧿" },

  // Keys, Books, Vouchers, Special, Properties, Vehicles, Decor
  bronze_dungeon_key: {
    custom: "shop_golden_key",
    fallbackKey: "ui_unlock",
    unicode: "🗝️",
  },
  silver_dungeon_key: {
    custom: "shop_golden_key",
    fallbackKey: "ui_unlock",
    unicode: "🗝️",
  },
  golden_dungeon_key: {
    custom: "shop_golden_key",
    fallbackKey: "ui_unlock",
    unicode: "🔑",
  },
  peta_palung_bawah_laut: { custom: "edu_map", unicode: "🗺️" },
  skill_book_str: { custom: "edu_book_blue", unicode: "📕" },
  skill_book_agi: { custom: "edu_book_blue", unicode: "📗" },
  skill_book_int: { custom: "edu_book_blue", unicode: "📘" },
  market_discount_voucher: {
    custom: "shop_voucher",
    fallbackKey: "rpg_ticket_vip",
    unicode: "🎟️",
  },
  standard_gacha_coupon: { custom: "mod_ticket", unicode: "🎫" },
  premium_gacha_coupon: { custom: "rpg_ticket_vip", unicode: "🎫" },
  gacha_ticket: { custom: "rpg_ticket_vip", unicode: "🎟️" },
  dating_ticket: { custom: "mod_ticket", unicode: "🎟️" },
  golden_ticket: {
    custom: "shop_voucher",
    fallbackKey: "rpg_ticket_vip",
    unicode: "🎫",
  },
  vip_card: {
    custom: "shop_voucher",
    fallbackKey: "rpg_ticket_vip",
    unicode: "💳",
  },
  vip_pass_7d: { custom: "rpg_ticket_vip", unicode: "🎟️" },
  trial_voucher_1d: { custom: "rpg_ticket_vip", unicode: "🎟️" },
  lucky_charm: { custom: "rpg_luck", unicode: "🍀" },
  marriage_ring: { custom: "life_ring", unicode: "💍" },
  celestial_gate_pass: { custom: "rpg_castle", unicode: "⛩️" },
  pet_egg: { custom: "rpg_pet_egg", unicode: "🥚" },
  prop_gudang: { custom: "ui_home", unicode: "🛖" },
  prop_kos: { custom: "ui_home", unicode: "🏠" },
  prop_rumah: { custom: "ui_home", unicode: "🏡" },
  prop_mansion: { custom: "rpg_castle", unicode: "🏰" },
  veh_bicycle: { custom: "rpg_vehicle", unicode: "🚲" },
  veh_motor: { custom: "rpg_vehicle", unicode: "🛵" },
  deco_potted_plant: { custom: "life_sakura", unicode: "🪴" },
  deco_small_bed: { custom: "rpg_bed", unicode: "🛏️" },
  deco_premium_bed: { custom: "rpg_bed", unicode: "🛏️" },
  deco_warm_lamp: {
    custom: "shop_lantern",
    fallbackKey: "ui_idea",
    unicode: "💡",
  },
  deco_bookshelf: { custom: "edu_word", unicode: "📚" },
  deco_neon_sign: { custom: "ai_sparkle", unicode: "✨" },
  deco_kitchen_set: { custom: "life_meal", unicode: "🍳" },
  deco_bath_tub: { custom: "rpg_wave", unicode: "🛁" },
  deco_alchemy_table: { custom: "rpg_potion", unicode: "⚗️" },
  deco_tv_gaming: { custom: "media_tv", unicode: "📺" },
  deco_hologram_display: { custom: "naura_core", unicode: "🔮" },
};

const CATEGORY_FALLBACK_KEY = {
  consumable: { key: "life_meal", unicode: "🍽️" },
  material: { key: "rpg_stone", unicode: "🪨" },
  seed: { key: "rpg_plant", unicode: "🌱" },
  tool: { key: "rpg_tools", unicode: "🛠️" },
  tools: { key: "rpg_tools", unicode: "🛠️" },
  weapon: { key: "rpg_sword", unicode: "⚔️" },
  armor: { key: "mod_shield", unicode: "🛡️" },
  pet_food: { key: "rpg_paw", unicode: "🦴" },
  pet_egg: { key: "rpg_pet_egg", unicode: "🥚" },
  special: { key: "rpg_ticket_vip", unicode: "✨" },
  booster: { key: "sys_booster", unicode: "💎" },
  skill: { key: "edu_book_blue", unicode: "📘" },
  decoration: { key: "life_sofa", unicode: "🛋️" },
  accessory: { key: "rpg_orb", unicode: "🧿" },
};

function resolveItemEmoji(itemOrId) {
  const id =
    typeof itemOrId === "string"
      ? itemOrId
      : itemOrId && typeof itemOrId.id === "string"
        ? itemOrId.id
        : "";
  const category =
    itemOrId && typeof itemOrId === "object" ? itemOrId.category : "";
  const rawItemEmoji =
    itemOrId && typeof itemOrId === "object" ? itemOrId.emoji : "";

  const mapped = ITEM_VISUAL_MAP[id];
  if (mapped) {
    const primary = ui.getEmoji(mapped.custom);
    if (isConfiguredTag(primary)) return primary;
    if (mapped.fallbackKey) {
      const secondary = ui.getEmoji(mapped.fallbackKey);
      if (isConfiguredTag(secondary)) return secondary;
    }
    return mapped.unicode;
  }

  // Cek langsung ke registry global bila key item cocok dengan nama emoji
  if (id) {
    const direct = ui.getEmoji(id);
    if (isConfiguredTag(direct)) return direct;
  }

  if (rawItemEmoji && rawItemEmoji !== "📦") {
    return rawItemEmoji;
  }

  const catFb = CATEGORY_FALLBACK_KEY[category];
  if (catFb) {
    const catEmoji = ui.getEmoji(catFb.key);
    if (isConfiguredTag(catEmoji)) return catEmoji;
    return catFb.unicode;
  }

  const box = ui.getEmoji("ui_box");
  return isConfiguredTag(box) ? box : "📦";
}

module.exports = {
  ITEM_VISUAL_MAP,
  CATEGORY_FALLBACK_KEY,
  resolveItemEmoji,
};
