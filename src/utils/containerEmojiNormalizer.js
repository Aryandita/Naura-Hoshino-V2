"use strict";

const {
  getCustomEmoji,
  isCustomEmojiConfigured,
} = require("../config/ui/customEmojis");

/**
 * Pemetaan Unicode emoji ke key custom emoji resmi di `customEmojis.js`.
 * Varian `\uFE0F` dan bare codepoint dipetakan eksplisit agar pencocokan deterministik.
 * Tidak memetakan kotak/titik papan game (`🟢`, `🔴`, dst.) atau keycap angka (`1️⃣`, dst.).
 */
const UNICODE_TO_CUSTOM_KEY = Object.freeze({
  // Komposit multi-codepoint (harus menang lebih dulu lewat pengurutan panjang)
  "\u2764\uFE0F\u200D\uD83E\uDE79": "ui_heart_mending", // ❤️‍🩹

  // Core, Nav & UI
  "\uD83D\uDDFA\uFE0F": "edu_map", // 🗺️
  "\uD83D\uDDFA": "edu_map", // 🗺
  "\uD83E\uDDED": "ui_compass", // 🧭
  "\u26A1": "ai_vip_fast", // ⚡
  "\uD83D\uDCDC": "rpg_scroll", // 📜
  "\uD83C\uDF1F": "ui_glow_star", // 🌟
  "\u2B50": "ui_star", // ⭐
  "\u2728": "ai_sparkle", // ✨
  "\uD83C\uDF81": "ui_gift", // 🎁
  "\u2694\uFE0F": "arcade_duel", // ⚔️
  "\u2694": "arcade_duel", // ⚔
  "\u2705": "ui_check", // ✅
  "\u274C": "ui_cross", // ❌
  "\u26A0\uFE0F": "mod_warn", // ⚠️
  "\u26A0": "mod_warn", // ⚠
  "\uD83E\uDE99": "eco_cash", // 🪙
  "\uD83D\uDCB0": "rpg_moneybag", // 💰
  "\u2615": "life_cafe", // ☕
  "\uD83C\uDF72": "life_cafe", // 🍲
  "\uD83C\uDF7D\uFE0F": "life_meal", // 🍽️
  "\uD83C\uDF7D": "life_meal", // 🍽
  "\uD83C\uDFAA": "eco_shop", // 🎪
  "\uD83D\uDD25": "ui_fire", // 🔥
  "\uD83D\uDD14": "ui_bell", // 🔔
  "\u2699\uFE0F": "ui_gear", // ⚙️
  "\u2699": "ui_gear", // ⚙
  "\uD83C\uDFC6": "ui_trophy", // 🏆
  "\uD83C\uDFAF": "arcade_target", // 🎯
  "\uD83D\uDCA1": "ui_idea", // 💡
  "\u23F1\uFE0F": "ui_stopwatch", // ⏱️
  "\u23F1": "ui_stopwatch", // ⏱
  "\uD83D\uDCCB": "ui_clipboard", // 📋
  "\uD83D\uDEE1\uFE0F": "mod_shield", // 🛡️
  "\uD83D\uDEE1": "mod_shield", // 🛡
  "\uD83D\uDD12": "mod_lock", // 🔒
  "\uD83D\uDD13": "ui_unlock", // 🔓
  "\uD83D\uDCCC": "ui_pin", // 📌
  "\uD83D\uDCDD": "ui_notes", // 📝
  "\u2709\uFE0F": "ui_envelope", // ✉️
  "\u2709": "ui_envelope", // ✉
  "\uD83D\uDCE9": "ui_envelope", // 📩
  "\uD83D\uDCEC": "ui_mailbox_open", // 📬
  "\uD83D\uDCEB": "ui_mailbox", // 📫
  "\uD83D\uDCC8": "ui_chart_up", // 📈
  "\uD83D\uDCC9": "ui_chart_down", // 📉
  "\uD83D\uDCCA": "ui_poll", // 📊
  "\uD83C\uDF89": "ui_party", // 🎉
  "\uD83D\uDC51": "ui_crown", // 👑
  "\uD83D\uDED2": "ui_cart", // 🛒
  "\u23F0": "ui_alarm", // ⏰
  "\uD83D\uDD0D": "ui_search", // 🔍
  "\uD83D\uDCC5": "ui_calendar", // 📅
  "\uD83D\uDDD1\uFE0F": "ui_trash", // 🗑️
  "\uD83D\uDDD1": "ui_trash", // 🗑
  "\u2139\uFE0F": "ui_info", // ℹ️
  "\u2139": "ui_info", // ℹ
  "\uD83D\uDE80": "ui_rocket", // 🚀
  "\uD83D\uDD17": "ui_link", // 🔗
  "\uD83E\uDDF9": "ui_broom", // 🧹
  "\uD83C\uDFE0": "ui_home", // 🏠
  "\u267B\uFE0F": "ui_recycle", // ♻️
  "\u267B": "ui_recycle", // ♻
  "\uD83D\uDCE6": "ui_box", // 📦
  "\uD83D\uDCE5": "ui_inbox", // 📥
  "\uD83D\uDDBC\uFE0F": "ui_gallery", // 🖼️
  "\uD83D\uDDBC": "ui_gallery", // 🖼
  "\u2764\uFE0F": "ui_heart", // ❤️
  "\u2764": "ui_heart", // ❤
  "\uD83D\uDC94": "ui_heart_broken", // 💔
  "\uD83D\uDC98": "ui_heart_arrow", // 💘
  "\uD83C\uDFA8": "ui_palette", // 🎨
  "\uD83D\uDCCD": "ui_location", // 📍
  "\uD83D\uDC64": "ui_user", // 👤
  "\uD83D\uDD04": "ui_refresh", // 🔄
  "\uD83E\uDD47": "ui_medal_gold", // 🥇
  "\uD83E\uDD48": "ui_medal_silver", // 🥈
  "\uD83E\uDD49": "ui_medal_bronze", // 🥉
  "\u23F3": "naura_uptime", // ⏳
  "\uD83D\uDCBB": "naura_cpu", // 💻
  "\uD83D\uDCBE": "naura_ram", // 💾
  "\uD83C\uDF10": "naura_lang", // 🌐
  "\uD83D\uDD2E": "naura_core", // 🔮
  "\uD83E\uDDE0": "ai_thinking", // 🧠
  "\uD83E\uDD16": "ai_robot", // 🤖
  "\uD83C\uDF99\uFE0F": "ai_voice", // 🎙️
  "\uD83C\uDF99": "ai_voice", // 🎙
  "\uD83D\uDEE0\uFE0F": "rpg_tools", // 🛠️
  "\uD83D\uDEE0": "rpg_tools", // 🛠
  "\uD83D\uDD27": "ui_wrench", // 🔧
  "\uD83E\uDDEE": "ui_calculator", // 🧮
  "\uD83D\uDCF1": "ui_qr", // 📱
  "\uD83D\uDD10": "ui_password", // 🔐
  "\uD83D\uDE02": "ui_meme", // 😂

  // RPG, Life, Arcade, Music, Media & Moderasi
  "\uD83D\uDC8E": "rpg_gem", // 💎
  "\uD83E\uDDEA": "rpg_potion", // 🧪
  "\uD83D\uDC80": "rpg_skull", // 💀
  "\uD83D\uDCA3": "rpg_bomb", // 💣
  "\uD83C\uDF92": "rpg_backpack", // 🎒
  "\uD83C\uDFF0": "rpg_castle", // 🏰
  "\uD83D\uDC3E": "rpg_paw", // 🐾
  "\uD83C\uDF9F\uFE0F": "rpg_ticket_vip", // 🎟️
  "\uD83C\uDF9F": "rpg_ticket_vip", // 🎟
  "\uD83C\uDFAB": "mod_ticket", // 🎫
  "\uD83D\uDCA7": "rpg_droplet", // 💧
  "\uD83E\uDD5A": "rpg_pet_egg", // 🥚
  "\uD83C\uDF0A": "rpg_wave", // 🌊
  "\uD83E\uDE93": "rpg_axe", // 🪓
  "\uD83D\uDDE1\uFE0F": "rpg_dagger", // 🗡️
  "\uD83D\uDDE1": "rpg_dagger", // 🗡
  "\uD83E\uDE79": "rpg_bandage", // 🩹
  "\uD83D\uDC8A": "rpg_medicine", // 💊
  "\u26FD": "rpg_fuel", // ⛽
  "\uD83C\uDF32": "rpg_pine", // 🌲
  "\uD83D\uDC1F": "rpg_fish", // 🐟
  "\uD83D\uDC20": "rpg_goldfish", // 🐠
  "\uD83D\uDC21": "rpg_fish_rare", // 🐡
  "\uD83E\uDD88": "rpg_fish_legendary", // 🦈
  "\uD83C\uDFA3": "rpg_fishing_net", // 🎣
  "\uD83C\uDF38": "life_sakura", // 🌸
  "\uD83C\uDFE1": "life_habitat", // 🏡
  "\uD83D\uDC8D": "life_ring", // 💍
  "\uD83D\uDECB\uFE0F": "life_sofa", // 🛋️
  "\uD83D\uDECB": "life_sofa", // 🛋
  "\uD83D\uDC65": "npc_group", // 👥
  "\uD83D\uDCAC": "npc_talk", // 💬
  "\uD83C\uDFEB": "edu_school", // 🏫
  "\uD83C\uDF93": "edu_grad", // 🎓
  "\uD83D\uDCD8": "edu_book_blue", // 📘
  "\uD83C\uDF42": "season_autumn", // 🍂
  "\uD83C\uDFA7": "music_headphones", // 🎧
  "\uD83C\uDFB5": "naura_chirping", // 🎵
  "\uD83D\uDCBF": "music_disc", // 💿
  "\uD83D\uDD79\uFE0F": "arcade_hub", // 🕹️
  "\uD83D\uDD79": "arcade_hub", // 🕹
  "\uD83C\uDFB2": "arcade_dice", // 🎲
  "\uD83C\uDFB1": "arcade_8ball", // 🎱
  "\uD83C\uDFA1": "arcade_roulette", // 🎡
  "\uD83C\uDFB4": "arcade_hanafuda", // 🎴
  "\uD83C\uDFE6": "eco_bank", // 🏦
  "\uD83C\uDFEA": "rpg_market_stall", // 🏪
  "\uD83D\uDCBC": "eco_work", // 💼
  "\uD83E\uDD1D": "eco_trade", // 🤝
  "\u26CF\uFE0F": "mc_pickaxe", // ⛏️
  "\u26CF": "mc_pickaxe", // ⛏
  "\uD83D\uDCE1": "mc_ping", // 📡
  "\u2600\uFE0F": "weather_sun", // ☀️
  "\u2600": "weather_sun", // ☀
  "\uD83C\uDF27\uFE0F": "weather_rain", // 🌧️
  "\uD83C\uDF27": "weather_rain", // 🌧
  "\uD83C\uDFAC": "media_movie", // 🎬
  "\uD83C\uDF7F": "media_anime", // 🍿
  "\uD83D\uDCF8": "media_camera", // 📸
  "\uD83D\uDCFA": "media_tv", // 📺
  "\uD83E\uDDF5": "media_thread", // 🧵
  "\uD83D\uDC26": "media_bird", // 🐦
  "\uD83D\uDD07": "mod_mute", // 🔇
  "\uD83D\uDD28": "mod_ban", // 🔨
  "\uD83D\uDC62": "mod_kick", // 👢

  // Tambahan pemetaan ke custom emoji portal aktif
  "\uD83C\uDF3E": "rpg_plant", // 🌾
  "\uD83C\uDF31": "shop_seed_bag", // 🌱
  "\uD83C\uDFAE": "arcade_hub", // 🎮
  "\u2744\uFE0F": "weather_snow", // ❄️
  "\u2744": "weather_snow", // ❄
  "\uD83E\uDEB5": "rpg_log", // 🪵
  "\uD83D\uDCD6": "edu_book_blue", // 📖
  "\uD83D\uDCDA": "edu_book_blue", // 📚
  "\uD83D\uDC96": "ui_heart", // 💖
  "\uD83D\uDC9A": "ui_heart", // 💚
  "\uD83E\uDE77": "ui_heart", // 🩷
  "\uD83C\uDFDB\uFE0F": "eco_bank", // 🏛️
  "\uD83C\uDFDB": "eco_bank", // 🏛
  "\uD83C\uDFAD": "ui_mask", // 🎭
  "\u25B6\uFE0F": "music_play", // ▶️
  "\u25B6": "music_play", // ▶
  "\u25C0\uFE0F": "nav_prev", // ◀️
  "\u25C0": "nav_prev", // ◀
  "\u23F9\uFE0F": "music_stop", // ⏹️
  "\u23F9": "music_stop", // ⏹
  "\u23ED\uFE0F": "music_skip", // ⏭️
  "\u23ED": "music_skip", // ⏭
  "\uD83E\uDEA8": "rpg_stone", // 🪨
  "\uD83C\uDF3F": "rpg_fiber", // 🌿
  "\uD83C\uDF43": "rpg_fiber", // 🍃
  "\uD83D\uDDD3\uFE0F": "ui_calendar", // 🗓️
  "\uD83D\uDDD3": "ui_calendar", // 🗓
  "\uD83C\uDFF9": "rpg_bow_rifle", // 🏹
  "\uD83C\uDF19": "time_moon", // 🌙
  "\u26C8\uFE0F": "weather_thunder", // ⛈️
  "\u26C8": "weather_thunder", // ⛈
  "\uD83E\uDE84": "rpg_wand", // 🪄
  "\uD83C\uDCCF": "arcade_card", // 🃏
  "\uD83C\uDF9B\uFE0F": "music_filter", // 🎛️
  "\uD83C\uDF9B": "music_filter", // 🎛
  "\uD83D\uDD0A": "music_vol_up", // 🔊
  "\uD83C\uDF56": "rpg_hunger", // 🍖
  "\uD83C\uDF57": "rpg_hunger", // 🍗
  "\uD83D\uDCB5": "eco_cash", // 💵
  "\uD83C\uDFCD\uFE0F": "rpg_vehicle", // 🏍️
  "\uD83C\uDFCD": "rpg_vehicle", // 🏍
  "\uD83D\uDEB2": "rpg_vehicle", // 🚲
  "\uD83D\uDE97": "rpg_vehicle", // 🚗
  "\uD83C\uDF6F": "shop_honey", // 🍯
  "\uD83C\uDF75": "shop_herbal_tea", // 🍵
  "\uD83D\uDD11": "shop_golden_key", // 🔑
  "\uD83C\uDF71": "shop_nasi_bungkus", // 🍱
  "\uD83D\uDD31": "shop_trident", // 🔱
  "\uD83E\uDDAA": "shop_pearl", // 🦪
  "\uD83D\uDC4B": "ui_wave", // 👋
  "\uD83C\uDFEE": "shop_lantern", // 🏮
  "\uD83C\uDF5C": "shop_ramen", // 🍜
  "\uD83E\uDD54": "shop_potato", // 🥔
  "\uD83C\uDF3D": "shop_grilled_corn", // 🌽
  "\uD83E\uDD65": "shop_coconut_water", // 🥥
  "\uD83E\uDDCB": "shop_boba_tea", // 🧋
  "\uD83C\uDF53": "shop_wild_berry", // 🍓
  "\uD83E\uDDFC": "ui_broom", // 🧹 fallback alt

  // Batch V4 Canva Pure-Object Icons (16 ikon baru)
  "\uD83E\uDDFA": "rpg_basket", // 🧺
  "\uD83D\uDCA4": "rpg_rest", // 💤
  "\uD83D\uDE34": "rpg_rest", // 😴
  "\uD83D\uDDF3\uFE0F": "ui_vote", // 🗳️
  "\uD83D\uDDF3": "ui_vote", // 🗳
  "\uD83D\uDEAA": "ui_door", // 🚪
  "\uD83D\uDCC1": "ui_folder", // 📁
  "\uD83D\uDCC2": "ui_folder", // 📂
  "\uD83C\uDFF7\uFE0F": "ui_tag", // 🏷️
  "\uD83C\uDFF7": "ui_tag", // 🏷
  "\uD83D\uDED1": "ui_stop_sign", // 🛑
  "\uD83D\uDE91": "rpg_clinic", // 🚑
  "\uD83C\uDFE5": "rpg_clinic", // 🏥
  "\u2693": "rpg_anchor", // ⚓
  "\uD83D\uDC09": "rpg_dragon", // 🐉
  "\uD83C\uDF44": "rpg_mushroom", // 🍄
  "\uD83C\uDF0C": "ui_galaxy", // 🌌
  "\uD83C\uDF82": "life_cake", // 🎂
  "\uD83D\uDCFB": "ui_radio", // 📻

  // Unmapped survival, weather, gear & UI pure-object emojis
  "\uD83C\uDF54": "rpg_hunger", // 🍔
  "\uD83D\uDC5B": "rpg_wallet", // 👛
  "\uD83D\uDC5D": "rpg_wallet", // 👝
  "\uD83D\uDCB3": "rpg_wallet", // 💳
  "\uD83D\uDCB8": "eco_cash", // 💸
  "\uD83E\uDD64": "rpg_thirst", // 🥤
  "\uD83C\uDF05": "weather_sun", // 🌅
  "\uD83C\uDF07": "weather_sun", // 🌇
  "\uD83C\uDF24\uFE0F": "weather_sun", // 🌤️
  "\uD83C\uDF24": "weather_sun", // 🌤
  "\uD83C\uDF26\uFE0F": "weather_rain", // 🌦️
  "\uD83C\uDF26": "weather_rain", // 🌦
  "\u2601\uFE0F": "weather_wind", // ☁️
  "\u2601": "weather_wind", // ☁
  "\uD83D\uDECF\uFE0F": "rpg_bed", // 🛏️
  "\uD83D\uDECF": "rpg_bed", // 🛏
  "\uD83C\uDF4E": "rpg_apple", // 🍎
  "\uD83E\uDDE5": "rpg_coat", // 🧥
  "\uD83D\uDCA5": "rpg_strike", // 💥
  "\uD83D\uDCA8": "rpg_dodge", // 💨
  "\u2620\uFE0F": "rpg_skull", // ☠️
  "\u2620": "rpg_skull", // ☠
  "\u2692\uFE0F": "shop_hoe", // ⚒️
  "\u2692": "shop_hoe", // ⚒
  "\uD83D\uDDDD\uFE0F": "shop_golden_key", // 🗝️
  "\uD83D\uDDDD": "shop_golden_key", // 🗝
  "\uD83E\uDD7E": "shop_boots", // 🥾
  "\uD83E\uDDBA": "shop_armor", // 🦺
  "\uD83E\uDE96": "shop_helmet", // 🪖
  "\uD83E\uDDE4": "shop_gloves", // 🧤
  "\uD83E\uDDF1": "mc_steve", // 🧱
  "\uD83C\uDFC1": "ui_trophy", // 🏁
  "\uD83C\uDFC5": "ui_medal_gold", // 🏅
  "\uD83D\uDEA9": "edu_flag", // 🚩
  "\u2716\uFE0F": "ui_cross", // ✖️
  "\u2716": "ui_cross", // ✖
  "\uD83C\uDFD8\uFE0F": "ui_home", // 🏘️
  "\uD83C\uDFD8": "ui_home", // 🏘
  "\uD83C\uDFD5\uFE0F": "life_habitat", // 🏕️
  "\uD83C\uDFD5": "life_habitat", // 🏕
  "\uD83C\uDFB0": "arcade_hub", // 🎰
  "\uD83E\uDD69": "shop_roasted_meat", // 🥩
  "\uD83C\uDF73": "life_meal", // 🍳
  "\uD83D\uDC99": "ui_heart", // 💙
  "\uD83C\uDFE2": "eco_bank", // 🏢
});

// Emoji ekspresi wajah Naura dilarang pada tombol / opsi select menu (RULES.md 1.4.2).
const COMPONENT_ONLY_FACE_EXCLUSIONS = new Set([
  "naura_happy",
  "naura_thinking",
  "naura_cry",
  "naura_angry",
  "naura_shy",
  "naura_sleepy",
  "naura_shocked",
  "naura_eat",
  "naura_cheers",
  "naura_chirping",
  "naura_annoy",
  "naura_blow_kiss",
  "naura_blowkiss",
  "naura_akward",
  "naura_confused",
  "naura_hmph",
  "naura_impressed",
  "naura_read",
  "akward",
  "annoy",
  "blowkiss",
  "cry",
  "cute",
  "eat",
  "hmph",
  "read",
  "shocked",
]);

// Override khusus komponen interaktif agar tidak memakai key wajah Naura.
const COMPONENT_UNICODE_OVERRIDES = Object.freeze({
  "\uD83C\uDFB5": "naura_music", // 🎵
});

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const SORTED_UNICODE_LIST = Object.keys(UNICODE_TO_CUSTOM_KEY).sort(
  (a, b) => b.length - a.length,
);
const SORTED_UNICODE_ALTERNATIVES =
  SORTED_UNICODE_LIST.map(escapeRegExp).join("|");

const LEADING_COMPONENT_UNICODE_REGEX = new RegExp(
  `^(?:${SORTED_UNICODE_ALTERNATIVES})\\s+`,
);

function parseCustomEmojiTag(tag) {
  if (typeof tag !== "string") return null;
  const match = tag.match(/^<(a)?:([a-zA-Z0-9_]+):(\d+)>$/);
  if (!match) return null;
  return {
    animated: Boolean(match[1]),
    name: match[2],
    id: match[3],
  };
}

/**
 * Meng-upgrade nama Unicode emoji pada komponen (Button / Select Option) menjadi
 * objek custom emoji `{ id, name, animated }`, tanpa pernah mengembalikan emoji wajah Naura.
 *
 * @param {string} unicodeName
 * @returns {{ id: string, name: string, animated: boolean } | null}
 */
function resolveComponentCustomEmoji(unicodeName) {
  if (typeof unicodeName !== "string" || unicodeName.length === 0) return null;
  const trimmed = unicodeName.trim();
  const bare = trimmed.replace(/\uFE0F/g, "");
  const key =
    COMPONENT_UNICODE_OVERRIDES[trimmed] ||
    COMPONENT_UNICODE_OVERRIDES[bare] ||
    UNICODE_TO_CUSTOM_KEY[trimmed] ||
    UNICODE_TO_CUSTOM_KEY[bare];
  if (!key || COMPONENT_ONLY_FACE_EXCLUSIONS.has(key)) {
    return null;
  }
  const tag = getCustomEmoji(key);
  if (!isCustomEmojiConfigured(tag)) return null;
  return parseCustomEmojiTag(tag);
}

/**
 * Menormalkan emoji pada ActionRow JSON (tombol tipe 2 & opsi select menu tipe 3).
 * Sekaligus mengekstrak awalan Unicode emoji dari label tombol bila slot emoji belum diset.
 *
 * @param {object} rowJson
 * @returns {object}
 */
function normalizeComponentRowEmojis(rowJson) {
  if (!rowJson || !Array.isArray(rowJson.components)) return rowJson;
  let rowChanged = false;

  const normalizedComponents = rowJson.components.map((comp) => {
    if (!comp || typeof comp !== "object") return comp;

    // Button (type 2)
    if (comp.type === 2) {
      let nextComp = comp;
      let changed = false;

      if (comp.emoji && !comp.emoji.id && typeof comp.emoji.name === "string") {
        const customEmoji = resolveComponentCustomEmoji(comp.emoji.name);
        if (customEmoji) {
          nextComp = { ...nextComp, emoji: customEmoji };
          changed = true;
        }
      } else if (!comp.emoji && typeof comp.label === "string") {
        const prefixMatch = comp.label.match(LEADING_COMPONENT_UNICODE_REGEX);
        if (prefixMatch) {
          const restLabel = comp.label.slice(prefixMatch[0].length).trimStart();
          const leadingEmoji = prefixMatch[0].trim();
          const customEmoji = resolveComponentCustomEmoji(leadingEmoji);
          if (restLabel.length > 0 && customEmoji) {
            nextComp = {
              ...nextComp,
              label: restLabel,
              emoji: customEmoji,
            };
            changed = true;
          }
        }
      }

      if (changed) rowChanged = true;
      return nextComp;
    }

    // StringSelectMenu (type 3)
    if (comp.type === 3 && Array.isArray(comp.options)) {
      let optsChanged = false;
      const nextOptions = comp.options.map((opt) => {
        if (
          opt &&
          opt.emoji &&
          !opt.emoji.id &&
          typeof opt.emoji.name === "string"
        ) {
          const customEmoji = resolveComponentCustomEmoji(opt.emoji.name);
          if (customEmoji) {
            optsChanged = true;
            return { ...opt, emoji: customEmoji };
          }
        }
        return opt;
      });
      if (optsChanged) {
        rowChanged = true;
        return { ...comp, options: nextOptions };
      }
    }

    return comp;
  });

  return rowChanged
    ? { ...rowJson, components: normalizedComponents }
    : rowJson;
}

const CONTAINER_EMOJI_SCAN_REGEX = new RegExp(
  "(```[\\s\\S]*?```)|(`[^`\\n]+`)|(<a?:[a-zA-Z0-9_]{2,32}:\\d+>|<[@#t][^>\\n]{0,64}>)|(" +
    SORTED_UNICODE_ALTERNATIVES +
    ")",
  "g",
);

/**
 * Meng-upgrade Unicode emoji pada teks isi container menjadi custom emoji Naura,
 * sambil melewati code block, inline code, tag emoji Discord, dan mention/timestamp.
 *
 * @param {string} text
 * @returns {string}
 */
function replaceContainerUnicodeEmojis(text) {
  if (typeof text !== "string" || text.length === 0) {
    return text;
  }

  return text.replace(
    CONTAINER_EMOJI_SCAN_REGEX,
    (fullMatch, fencedCode, inlineCode, discordTag, unicodeEmoji) => {
      if (fencedCode || inlineCode || discordTag || !unicodeEmoji) {
        return fullMatch;
      }

      const key = UNICODE_TO_CUSTOM_KEY[unicodeEmoji];
      if (!key) {
        return fullMatch;
      }

      const custom = getCustomEmoji(key);
      return isCustomEmojiConfigured(custom) ? custom : fullMatch;
    },
  );
}

module.exports = {
  replaceContainerUnicodeEmojis,
  resolveComponentCustomEmoji,
  normalizeComponentRowEmojis,
  UNICODE_TO_CUSTOM_KEY,
};
