"use strict";

/**
 * @module class
 * @description Subcommand /survival class - Sistem pemilihan dan perpindahan kelas RPG.
 *
 * Fitur Utama:
 * - 4 kelas tersedia: Warrior, Mage, Assassin, Ranger
 * - Bonus stat unik per kelas (HP, STR, AGI, INT, LUCK)
 * - Skill tempur khas per kelas dengan damage multiplier berbeda
 * - Biaya switch kelas: 10,000 PD (gratis untuk kelas pertama)
 * - Pencabutan bonus kelas lama saat berpindah (mencegah stacking exploit)
 * - Penyimpanan class_bonus di rpg_state untuk tracking akurat
 * - Validasi input nama kelas case-insensitive
 *
 * Kelas Tersedia:
 * - warrior: HP+50, STR+5, Iron Slash 1.8x damage
 * - mage: AGI+3, INT+8, Fireball 2.2x damage
 * - assassin: AGI+8, LUCK+5, Shadow Strike 2.5x damage (bisa miss)
 * - ranger: LUCK+8, AGI+5, Piercing Arrow 1.5x damage (high accuracy)
 */

const cacheManager = require("../../../src/managers/cacheManager");
const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");

// ============================================================================
// CONSTANTS
// ============================================================================

const SWITCH_FEE = 10000;

const CLASSES = {
  warrior: {
    emoji: "class_warrior",
    emojiFallback: "\uD83D\uDEE1\uFE0F",
    label: "Warrior (Fighter)",
    color: "#FF4D4D",
    tagline:
      "Petarung tangguh dengan HP besar dan tebasan pedang yang mematikan.",
    bonus: { hp: 50, strength: 5 },
    skill:
      "**Iron Slash** (15 stamina) - tebasan pedang murni, daya rusak **1.8x damage**.",
  },
  mage: {
    emoji: "class_mage",
    emojiFallback: "\uD83D\uDD2E",
    label: "Mage (Penyihir)",
    color: "#C084FC",
    tagline:
      "Penyihir agung yang menguasai sihir elemen dengan kecerdasan luar biasa.",
    bonus: { agility: 3, intelligence: 8 },
    skill:
      "**Fireball** (25 stamina) - sihir api membara, daya rusak **2.2x damage** berbasis kecerdasan.",
  },
  assassin: {
    emoji: "class_assassin",
    emojiFallback: "\uD83D\uDDE1\uFE0F",
    label: "Assassin (Pembunuh Bayangan)",
    color: "#93C5FD",
    tagline:
      "Eksekutor bayangan yang gerakannya cepat sekali dan sadis kalau kena kritikal.",
    bonus: { agility: 8, luck: 5 },
    skill:
      "**Shadow Strike** (20 stamina) - tebasan kritikal **2.5x damage**, tapi bisa meleset.",
  },
  ranger: {
    emoji: "class_ranger",
    emojiFallback: "\uD83C\uDFF9",
    label: "Ranger (Pemanah)",
    color: "#4ADE80",
    tagline:
      "Penjelajah alam liar yang jago memanah dan paling cepat mengumpulkan sumber daya.",
    bonus: { luck: 8, agility: 5 },
    skill:
      "**Piercing Arrow** (15 stamina) - panah penembus pertahanan, **1.5x damage** dengan akurasi tinggi.",
  },
};

const STAT_LABELS = {
  hp: "Max HP",
  strength: "STR",
  agility: "AGI",
  intelligence: "INT",
  luck: "LUCK",
};

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Mengambil emoji dari config atau fallback ke unicode
 * @param {string} name - Nama emoji di config
 * @param {string} fallback - Unicode emoji fallback
 * @returns {string} Emoji string
 */
function e(name, fallback) {
  return ui.getEmoji(name) || fallback;
}

/**
 * Format bonus stat menjadi string display
 * @param {object} bonus - Object bonus stat {stat: value}
 * @returns {string} Formatted bonus string
 */
function describeBonus(bonus) {
  return Object.entries(bonus)
    .map(([stat, value]) => `${STAT_LABELS[stat] || stat} **+${value}**`)
    .join(" \u2022 ");
}

/**
 * Terapkan atau cabut bonus stat ke survival object
 * @param {object} survival - UserSurvival instance
 * @param {object|null} bonus - Object bonus stat
 * @param {number} sign - 1 untuk apply, -1 untuk remove
 */
function applyBonus(survival, bonus, sign) {
  if (!bonus) return;
  for (const [stat, value] of Object.entries(bonus)) {
    const current = Number(survival[stat]) || 0;
    survival[stat] = Math.max(1, current + value * sign);
  }
}

/**
 * Ambil bonus kelas sebelumnya dari rpg_state atau fallback ke tabel
 * @param {object} rpgState - RPG state object
 * @param {string|null} currentClass - ID kelas saat ini
 * @returns {object|null} Bonus object atau null
 */
function previousBonusOf(rpgState, currentClass) {
  if (rpgState.class_bonus) return rpgState.class_bonus;
  if (currentClass && CLASSES[currentClass]) return CLASSES[currentClass].bonus;
  return null;
}

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  /**
   * Handler utama untuk command /survival class
   * @param {import('discord.js').ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const user = interaction.user;
    const requested = (
      interaction.options.getString("nama") || ""
    ).toLowerCase();
    const chosen = CLASSES[requested];

    if (!chosen) {
      const daftar = Object.keys(CLASSES)
        .map((key) => `\`${key}\``)
        .join(", ");
      return ui.sendError(
        interaction,
        `Naura belum kenal kelas itu. Kelas yang tersedia: ${daftar}.`,
        true,
      );
    }

    const survival = (await cacheManager.getUserSurvival(user.id)) || {};
    const profile = (await cacheManager.getUserProfile(user.id)) || {};

    const rpgState = survival.rpg_state || {};
    const currentClass = rpgState.class;

    if (currentClass === requested) {
      return ui.sendError(
        interaction,
        `Kamu sudah jadi **${chosen.label}**, kok. Nggak perlu daftar lagi yaa!`,
        true,
      );
    }

    const coinEmoji = e("coin", "\uD83E\uDE99");
    const isSwitching = Boolean(currentClass);

    if (isSwitching) {
      const debitSwitch = await cacheManager.debitUserProfile(
        user.id,
        "economy_wallet",
        SWITCH_FEE,
      );
      if (!debitSwitch?.ok) {
        const kurang = Math.max(1, SWITCH_FEE - (profile.economy_wallet || 0));
        return ui.sendError(
          interaction,
          `Pindah kelas butuh ${coinEmoji} **${SWITCH_FEE.toLocaleString("id-ID")} Pratama Dollar (PD)**, sedangkan kamu masih kurang **${kurang.toLocaleString("id-ID")}**. Kumpulkan dulu yaa, Naura dukung dari sini!`,
          true,
        );
      }
    }

    applyBonus(survival, previousBonusOf(rpgState, currentClass), -1);
    applyBonus(survival, chosen.bonus, 1);

    await cacheManager.mutateUserSurvivalJson(user.id, "rpg_state", (state) => {
      const stateObj = state || {};
      stateObj.class = requested;
      stateObj.class_bonus = { ...chosen.bonus };
      return stateObj;
    });

    await cacheManager.updateUserSurvival(user.id, {
      hp: survival.hp,
      strength: survival.strength,
      agility: survival.agility,
      intelligence: survival.intelligence,
      luck: survival.luck,
    });

    const biaya = isSwitching
      ? `*Biaya administrasi ganti kelas ${coinEmoji} **${SWITCH_FEE.toLocaleString("id-ID")} Coin** sudah Naura potong, dan bonus kelas lamamu Naura cabut biar adil.*`
      : "*Inisiasi kelas pertama ini gratis, hadiah kecil dari Naura!*";

    const payload = buildContainerV2({
      accentColorHex: chosen.color,
      authorName: "Naura Class Initiation",
      title: `${e("impressed", "\u2728")} Kelas barumu resmi!`,
      iconURL: user.displayAvatarURL(),
      description: [
        `Selamat, **${user.username}**! Naura ikut deg-degan lihat jiwamu terikat kekuatan baru.`,
        "",
        `**${e(chosen.emoji, chosen.emojiFallback)} ${chosen.label}**`,
        chosen.tagline,
        "",
        `> Bonus stat: ${describeBonus(chosen.bonus)}`,
        `> Skill tempur: ${chosen.skill}`,
        "",
        `Stat-mu sekarang: HP **${survival.hp}** \u2022 STR **${survival.strength}** \u2022 AGI **${survival.agility}** \u2022 INT **${survival.intelligence}** \u2022 LUCK **${survival.luck}**`,
        "",
        biaya,
      ].join("\n"),
      footerText: `Coba kelas barumu di Infinite Dungeon \u2022 ${ui.getFooter("survival")}`,
    });

    return interaction.reply(payload);
  },
};
