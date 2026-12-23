"use strict";

/**
 * @module chop
 * @description Subcommand /survival chop - Mini-game tebang pohon dengan quick-time button clicking.
 *
 * Fitur Utama:
 * - Deteksi kapak terbaik dari inventory (obsidian > diamond > iron > stone > wooden)
 * - Quick-time event: tekan tombol CHOP! N kali dalam batas waktu
 * - Reward kayu dengan chance bonus fiber atau extra wood
 * - Seasonal event boost (drop multiplier + exclusive item 25% chance)
 * - Atomic inventory write untuk mencegah race condition
 * - Achievement unlock "forest_guardian" saat kumpul 500+ wood
 * - World Pulse flavor text dan background dinamis
 * - Quest progress increment untuk "collect" type
 * - Time advancement 2 jam setelah berhasil
 *
 * Mekanik Kapak:
 * - obsidian_axe: 1 klik
 * - diamond_axe: 2 klik
 * - iron_axe: 3 klik
 * - stone_axe/wooden_axe: 4 klik
 *
 * Reward Table:
 * - Base: 1-3 wood
 * - 10% chance bonus: 50% fiber (2x) atau 50% extra wood (+3)
 * - Seasonal: dropBoost multiplier + 25% exclusive item
 */

const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const cacheManager = require("../../../src/managers/cacheManager");
const {
  safeParseInventory,
  countStack,
  addItemsAtomic,
} = require("../../../src/survival/engines/inventoryHelper");
const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const questGen = require("../../../src/survival/engines/questGenerator");
const achievementHelper = require("../../../src/survival/helpers/achievementHelper");

// ============================================================================
// CONSTANTS
// ============================================================================

const STAMINA_COST = 15;
const TIME_LIMIT_MS = 15000;
const WOOD_TARGET = 500;
const BONUS_CHANCE_PERCENT = 90;
const SEASONAL_ITEM_CHANCE = 0.25;
const TIME_ADVANCE_HOURS = 2;
const BASE_REWARD_MIN = 1;
const BASE_REWARD_MAX = 3;
const FIBER_AMOUNT = 2;
const EXTRA_WOOD_BONUS = 3;

const AXES = [
  { id: "obsidian_axe", clicks: 1 },
  { id: "diamond_axe", clicks: 2 },
  { id: "iron_axe", clicks: 3 },
  { id: "stone_axe", clicks: 4 },
  { id: "wooden_axe", clicks: 4 },
];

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
 * Membangun payload UI untuk progres tebang
 * @param {number} progress - Jumlah klik saat ini
 * @param {number} clicksNeeded - Total klik yang dibutuhkan
 * @param {import('discord.js').User} user - User object
 * @param {ActionRowBuilder} row - Button row
 * @returns {object} Container V2 payload
 */
function buildChopPayload(progress, clicksNeeded, user, row) {
  return buildContainerV2({
    accentColorHex: "#22c55e",
    authorName: "Naura Forest",
    title: `${e("happy", "\uD83E\uDE93")} Ayo tebang pohonnya!`,
    iconURL: user.displayAvatarURL(),
    expression: "info",
    description: [
      "**Cepat tekan tombol CHOP!**",
      `Kamu harus menebas **${clicksNeeded} kali** dalam waktu santai ${TIME_LIMIT_MS / 1000} detik. Naura hitung dari sini, semangat!`,
      progress > 0
        ? `\nProgres: **${progress} / ${clicksNeeded}** tebasan`
        : "",
    ].join("\n"),
    buttonsRow: [row],
    footerText: ui.getFooter("survival"),
  });
}

/**
 * Menghitung reward berdasarkan RNG dan seasonal boost
 * @param {object|null} season - Season object dari getCurrentSeason()
 * @returns {{rewardId: string, rewardName: string, rewardEmoji: string, rewardAmount: number, bonusLine: string, seasonDrops: Array}}
 */
function calculateReward(season) {
  let rewardAmount =
    Math.floor(Math.random() * BASE_REWARD_MAX) + BASE_REWARD_MIN;
  let rewardId = "wood";
  let rewardName = "Kayu";
  let rewardEmoji = e("wood", "\uD83E\uDEB5");
  let bonusLine = "";
  const seasonDrops = [];

  if (Math.random() * 100 > BONUS_CHANCE_PERCENT) {
    if (Math.random() > 0.5) {
      rewardId = "fiber";
      rewardName = "Serat Tumbuhan";
      rewardEmoji = e("fiber", "\uD83C\uDF3F");
      rewardAmount = FIBER_AMOUNT;
      bonusLine = `${e("impressed", "\u2728")} Kamu juga menemukan serat tumbuhan yang jarang ada, lho!`;
    } else {
      rewardAmount += EXTRA_WOOD_BONUS;
      bonusLine = `${e("shocked", "\u2728")} Pohonnya besar sekali, kayunya jadi berlimpah!`;
    }
  }

  if (season) {
    rewardAmount = Math.max(1, Math.floor(rewardAmount * season.dropBoost));
    if (season.dropBoost > 1.0) {
      bonusLine += `\n${e("impressed", "\u2728")} **[${season.label}]** Hasil tebangan meningkat x${season.dropBoost}!`;
    }
    if (season.exclusiveItem && Math.random() < SEASONAL_ITEM_CHANCE) {
      seasonDrops.push({
        id: season.exclusiveItem,
        name: "Event Item",
        amount: 1,
        type: "material",
      });
      bonusLine += `\n${e("cheers", "\uD83C\uDF81")} **[${season.label}]** Kamu juga menemukan item eksklusif event!`;
    }
  }

  return {
    rewardId,
    rewardName,
    rewardEmoji,
    rewardAmount,
    bonusLine,
    seasonDrops,
  };
}

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  /**
   * Handler utama untuk command /survival chop
   * @param {import('discord.js').ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const user = interaction.user;
    const profile = await cacheManager.getUserProfile(user.id);

    const inventory = safeParseInventory(profile.inventory);
    const axe = AXES.find((a) => inventory.some((it) => it && it.id === a.id));

    if (!axe) return ui.sendError(interaction, "err_sys_35", true);

    const survivalVitals = require("../../../src/survival/helpers/survivalVitals");
    const energyRes = await survivalVitals.consumeEnergyOrVitals(
      user.id,
      STAMINA_COST,
    );
    if (!energyRes.ok) {
      return ui.sendError(interaction, energyRes.message || "err_sys_36", true);
    }

    const clicksNeeded = axe.clicks;

    const chopBtn = new ButtonBuilder()
      .setCustomId("chop_hit")
      .setLabel("CHOP!")
      .setStyle(ButtonStyle.Danger)
      .setEmoji(
        ui.parseEmoji(e("axe", "\uD83E\uDE93")) || { name: "\uD83E\uDE93" },
      );

    const row = new ActionRowBuilder().addComponents(chopBtn);

    const first = buildChopPayload(0, clicksNeeded, user, row);

    const message = await interaction.editReply({
      ...first,
      embeds: [],
    });

    const collector = message.createMessageComponentCollector({
      filter: (i) => i.user.id === user.id,
      time: TIME_LIMIT_MS,
    });

    let clicks = 0;

    collector.on("collect", async (i) => {
      clicks += 1;

      if (clicks >= clicksNeeded) {
        collector.stop("success");
        return i.deferUpdate().catch(() => {});
      }

      const progress = buildChopPayload(clicks, clicksNeeded, user, row);
      return i
        .update({
          ...progress,
          embeds: [],
        })
        .catch(() => {});
    });

    collector.on("end", async (collected, reason) => {
      if (reason !== "success") {
        const failPayload = buildContainerV2({
          accentColorHex: ui.getColor("warning") || "#FFB347",
          authorName: "Naura Forest",
          title: `${e("akward", "\uD83D\uDCA8")} Waktunya habis`,
          iconURL: user.displayAvatarURL(),
          expression: "fail",
          description: `Yah, kamu baru menebas **${clicks}** kali dan pohonnya masih kokoh berdiri. Nggak apa-apa, tangan kamu pasti pegal. Istirahat dulu, nanti Naura temani coba lagi ya!`,
          buttonsRow: [survivalUI.buildSurvivalActionRow("gathering", user.id)],
          footerText: ui.getFooter("survival"),
        });

        await interaction
          .editReply({ ...failPayload, embeds: [] })
          .catch(() => {});
        return;
      }

      const {
        getCurrentSeason,
        checkNauraBirthdayEncounter,
      } = require("../../../src/survival/helpers/survivalContext");
      const season = getCurrentSeason();

      const {
        rewardId,
        rewardName,
        rewardEmoji,
        rewardAmount,
        bonusLine,
        seasonDrops,
      } = calculateReward(season);

      const itemsToStore = [
        {
          id: rewardId,
          name: rewardName,
          amount: rewardAmount,
          type: "material",
        },
        ...seasonDrops,
      ];

      const stored = await addItemsAtomic(user.id, itemsToStore);

      if (!stored.ok) {
        const writeFailPayload = buildContainerV2({
          accentColorHex: ui.getColor("warning") || "#FFB347",
          authorName: "Naura Forest",
          title: `${e("akward", "\uD83D\uDCA8")} Hasilnya gagal dicatat`,
          iconURL: user.displayAvatarURL(),
          expression: "fail",
          description:
            "Pohonnya tumbang, tapi Naura gagal mencatat kayunya ke dalam tas kamu. Maaf ya, coba sebentar lagi.",
          footerText: ui.getFooter("survival"),
        });

        await interaction
          .editReply({ ...writeFailPayload, embeds: [] })
          .catch(() => {});
        return;
      }

      const worldPulseEngine = require("../../../src/survival/engines/worldPulseEngine");
      const pulse = worldPulseEngine.getWorldPulse({
        regionId: "hutan_lebat",
        action: "chop",
      });

      const descLines = [
        "Hebat banget! Pohonnya tumbang sekali jalan. Naura bangga sama kamu!",
        `-# 🍃 *${pulse.flavorText}*`,
      ];
      if (bonusLine) descLines.push("", bonusLine);

      const inGameHour = (new Date().getUTCHours() * 2) % 24;
      const bg = survivalUI.getSurvivalBackground("hutan", inGameHour);
      const files = bg ? [bg.attachment] : [];

      const chopWarning = [energyRes.staminaMultiplierNote, energyRes.warning]
        .filter(Boolean)
        .join("\n");
      const successPayload = survivalUI.buildActionResultCard({
        user,
        action: "chop",
        title: `${e("cheers", "\uD83C\uDF32")} Pohonnya tumbang!`,
        description: descLines.join("\n"),
        itemsGained: itemsToStore.map((it) => ({
          id: it.id,
          name: it.name,
          amount: it.amount,
          emoji: it.id === rewardId ? rewardEmoji : e("cheers", "\uD83C\uDF81"),
        })),
        weatherBonus: pulse.pulseHeader,
        warning: chopWarning,
        topBannerAttachmentName: bg?.attachmentName,
        files,
        buttonsRow: [survivalUI.buildSurvivalActionRow("gathering", user.id)],
      });

      await interaction
        .editReply({ ...successPayload, files, embeds: [] })
        .catch(() => {});

      await questGen
        .incrementQuestProgress(user.id, "collect", 1)
        .catch(() => {});

      const {
        advanceTime,
      } = require("../../../src/survival/helpers/survivalTime");
      await advanceTime(user.id, TIME_ADVANCE_HOURS).catch(() => {});

      if (
        rewardId === "wood" &&
        countStack(stored.inventory, "wood") >= WOOD_TARGET
      ) {
        await achievementHelper.unlockAchievement(
          interaction,
          "forest_guardian",
        );
      }

      await checkNauraBirthdayEncounter(interaction, user.id);
    });
  },
};
