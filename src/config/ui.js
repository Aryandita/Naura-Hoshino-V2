"use strict";

// ==========================================
// PUSAT KONFIGURASI TAMPILAN NAURA
// ==========================================
// Berkas ini dulunya menampung semuanya dan sudah melewati 33 KB, jadi setiap
// penambahan satu emoji berarti mengirim ulang seluruh berkas. Sekarang isinya
// dipecah ke src/config/ui/ dan berkas ini hanya merakitnya kembali.
//
// API publik TIDAK berubah: ui.colors, ui.emojis, ui.banners, ui.footers,
// ui.getEmoji(), ui.getColor(), ui.sendError(), dan seterusnya tetap sama.
//
// Ingin mengubah emoji? Sunting berkas kecil di src/config/ui/emojis_*.js.

const { colors, monsters, dividers, links, footers } = require("./ui/palette");
const {
  banners,
  characters,
  backgrounds,
  survivalBackgrounds,
} = require("./ui/assets");
const emojisBase = require("./ui/emojis_base");
const emojisGame = require("./ui/emojis_game");
const emojisMedia = require("./ui/emojis_media");
const customEmojis = require("./ui/customEmojis");
const helpers = require("./ui/helpers");
const { logger } = require("../managers/logger");
const { LRUCache } = require("./uiCache");

const DEFAULT_SURVIVAL_BG = "./assets/survival/background/desa_siang.jpeg";
const DEFAULT_MONSTER = "./assets/survival/monsters/slime.png";
const DEFAULT_DUNGEON_BG = "./assets/survival/background/tambang_malam.jpeg";

// LRU Cache instances for hotspot functions (TTL: 5 minutes)
const footerCache = new LRUCache(100, 300000);
const emojiCache = new LRUCache(100, 300000);
const colorCache = new LRUCache(100, 300000);

module.exports = {
  // --- Data tampilan ---
  colors,
  banners,
  characters,
  backgrounds,
  survivalBackgrounds,
  monsters,
  dividers,
  footers,

  // --- Tautan resmi (tetap di level atas seperti sebelumnya) ---
  ...links,

  // --- UX Psychology & Emotional Persona Helper ---
  ux: require("../utils/uxHelper"),

  // --- Emoji: dasar, permainan, lalu media.
  // Urutan penggabungan menentukan siapa yang menang bila ada kunci kembar.
  emojis: {
    ...emojisBase,
    ...emojisGame,
    ...emojisMedia,
  },

  // ==========================================
  // SMART SYSTEM GETTERS (ANTI-CRASH)
  // ==========================================

  getFooter(category = "core", lang = null) {
    const cacheKey = category + ":" + (lang || "");
    const cached = footerCache.get(cacheKey);
    if (cached !== undefined) return cached;

    const env = require("./env");
    const { BOT_VERSION } = require("./version");
    const ver = env.BOT_VERSION || BOT_VERSION;
    let result;

    if (lang) {
      const languageManager = require("../managers/languageManager");
      const key = `container.footers.${category}`;
      if (languageManager.has(lang, key)) {
        result = languageManager.translateSync(lang, key, { version: ver });
      }
    }

    if (result === undefined) {
      const template = this.footers[category] || this.footers.core;
      if (typeof template === "string") {
        result = template.replace(/v\d+\.\d+\.\d+/g, `v${ver}`);
      } else {
        result = template;
      }
    }

    footerCache.set(cacheKey, result);
    return result;
  },

  getPremiumColor(tier) {
    const map = {
      voter: this.colors.premium_voter || "#F43F5E",
      starter: this.colors.premium_starter || "#38bdf8",
      supporter: this.colors.premium_supporter,
      friends: this.colors.premium_friends,
      vip: this.colors.premium_vip,
      0: this.colors.premium_starter || "#38bdf8",
      1: this.colors.premium_supporter,
      2: this.colors.premium_friends,
      3: this.colors.premium_vip,
    };
    return map[tier] || this.colors.premium_vip;
  },

  getPremiumEmoji(tier) {
    const map = {
      voter: this.emojis.premium_voter || "🗳️",
      starter: this.emojis.premium_starter || "🌱",
      supporter: this.emojis.premium_supporter || "🌟",
      friends: this.emojis.premium_friends || "💫",
      vip: this.emojis.premium_vip || "👑",
      none: this.emojis.vip,
    };
    return map[tier] || this.emojis.premium_badge;
  },

  // Voter: <= 1 hari (trial/vote), Starter: 2-7 hari, Supporter: 8-30 hari, Friends: 31-90 hari, VIP: > 90 hari
  getPremiumTier(daysLeft, isPremium) {
    if (!isPremium || daysLeft <= 0) return "none";
    if (daysLeft > 90) return "vip";
    if (daysLeft > 30) return "friends";
    if (daysLeft > 7) return "supporter";
    if (daysLeft > 1) return "starter";
    return "voter";
  },

  stripCustomEmojis(text) {
    return helpers.stripCustomEmojis(text);
  },

  parseEmoji(emojiStr) {
    return helpers.parseEmoji(emojiStr);
  },

  // Mengembalikan null bila tidak ada, supaya pola fallback tetap jalan.
  getEmoji(name) {
    const cached = emojiCache.get(name);
    if (cached !== undefined) return cached;

    // ID Discord baru (customEmojis.js) menang atas peta legacy;
    // nilai belum terkonfigurasi otomatis jatuh ke fallback Unicode.
    const custom = customEmojis.getCustomEmoji(name);
    if (custom && customEmojis.isCustomEmojiConfigured(custom)) {
      emojiCache.set(name, custom);
      return custom;
    }

    const result =
      this.emojis[name] ||
      customEmojis.fallbackEmojis?.[name] ||
      customEmojis.unicodeReplacementFallbacks?.[name] ||
      null;
    emojiCache.set(name, result);
    return result;
  },

  // Emoji ekspresi Naura berdasarkan nama ekspresi atau mood.
  // Menerima 'Cheers', 'success', 'error', 'loading', 'afk', dan seterusnya.
  getExpressionEmoji(nameOrMood) {
    try {
      const nauraExpression = require("../utils/nauraExpression");
      return nauraExpression.getEmoji(nameOrMood);
    } catch (e) {
      logger.warn("[UI getExpressionEmoji]", e.message);
      return null;
    }
  },

  getColor(name) {
    const cached = colorCache.get(name);
    if (cached !== undefined) return cached;

    const result = this.colors[name] || this.colors.primary;
    colorCache.set(name, result);
    return result;
  },

  getBrandColor(type = "primary") {
    return this.colors[type] || this.colors.primary || "#ffb6c1";
  },

  getBanner(name) {
    return helpers.existingPath(this.banners[name]);
  },

  getBackground(name) {
    return helpers.existingPath(this.backgrounds[name]);
  },

  // Latar survival dinamis mengikuti lokasi dan jam dalam game.
  getSurvivalBackground(lokasi, hour) {
    const { key, fallbackKey } = helpers.survivalBackgroundKey(lokasi, hour);
    const candidate =
      this.survivalBackgrounds[key] ||
      this.survivalBackgrounds[fallbackKey] ||
      this.survivalBackgrounds.desa_siang;
    return helpers.existingPath(candidate) || DEFAULT_SURVIVAL_BG;
  },

  getMonsterSprite(monsterName) {
    const candidate = this.monsters[monsterName] || this.monsters.slime;
    return helpers.existingPath(candidate) || DEFAULT_MONSTER;
  },

  getDungeonBackground() {
    return (
      helpers.existingPath(this.survivalBackgrounds.tambang_malam) ||
      DEFAULT_DUNGEON_BG
    );
  },

  createProgressBar(current, max, length = 10) {
    return helpers.progressBar(
      current,
      max,
      length,
      this.emojis.bar_filled,
      this.emojis.bar_empty,
    );
  },

  buildProgressEmojiBar(options = {}) {
    return helpers.buildProgressEmojiBar(options, (key) => this.getEmoji(key));
  },

  createProgressEmojiBar(options = {}) {
    return this.buildProgressEmojiBar(options);
  },

  async sendError(interaction, errorMessage, ephemeral = false, opts = {}) {
    return helpers.sendError(interaction, errorMessage, ephemeral, opts);
  },

  async sendMaintenance(
    interaction,
    maintenanceMessage,
    ephemeral = false,
    opts = {},
  ) {
    return helpers.sendMaintenance(
      interaction,
      maintenanceMessage,
      ephemeral,
      opts,
    );
  },

  async sendLoading(interaction, loadingMessage, ephemeral = false, opts = {}) {
    return helpers.sendLoading(interaction, loadingMessage, ephemeral, opts);
  },

  hybrid(idText, enText) {
    return helpers.hybrid(idText, enText);
  },

  getLangText(interaction, idText, enText) {
    return helpers.getLangText(interaction, idText, enText);
  },

  getCharacterImagePath(imageFileName) {
    return helpers.characterImagePath(imageFileName);
  },

  // ==========================================
  // CACHE MANAGEMENT FUNCTIONS
  // ==========================================

  /**
   * Clear all UI caches
   */
  clearUICache() {
    footerCache.clear();
    emojiCache.clear();
    colorCache.clear();
  },

  /**
   * Get cache statistics for all hotspot functions
   * @returns {{footer: object, emoji: object, color: object}}
   */
  getUICacheStats() {
    return {
      footer: footerCache.getStats(),
      emoji: emojiCache.getStats(),
      color: colorCache.getStats(),
    };
  },

  /**
   * Destroy all cache intervals (for graceful shutdown)
   */
  destroyUICache() {
    footerCache.destroy();
    emojiCache.destroy();
    colorCache.destroy();
  },
};
