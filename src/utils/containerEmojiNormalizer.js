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
  "\uD83E\uDDED": "edu_map", // 🧭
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
  "\uD83C\uDFEA": "eco_shop", // 🏪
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
});

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const SORTED_UNICODE_ALTERNATIVES = Object.keys(UNICODE_TO_CUSTOM_KEY)
  .sort((a, b) => b.length - a.length)
  .map(escapeRegExp)
  .join("|");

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
  UNICODE_TO_CUSTOM_KEY,
};
