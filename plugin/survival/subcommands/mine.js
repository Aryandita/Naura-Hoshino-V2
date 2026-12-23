"use strict";

/**
 * @module mine
 * @description Subcommand /survival mine - Mini-game menambang dengan QTE dan reward bijih mineral.
 *
 * Fitur Utama:
 * - Pickaxe tier detection dari inventory
 * - Quick-time event button clicking
 * - Ore reward table dengan rarity tiers
 * - Seasonal event boost multiplier
 * - Achievement tracking untuk mining milestones
 */

const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
// ============================================================================
// CONSTANTS
// ============================================================================

const cacheManager = require("../../../src/managers/cacheManager");
const {
  safeParseInventory,
  countStack,
  addItemsAtomic,
} = require("../../../src/survival/engines/inventoryHelper");
const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
  disableContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const questGen = require("../../../src/survival/engines/questGenerator");
const achievementHelper = require("../../../src/survival/helpers/achievementHelper");

const STAMINA_COST = 20;
const REACTION_MS = 6000;
const DIAMOND_TARGET = 100;

// Beliung dari yang paling sakti. `bonus` menaikkan peluang bijih bagus.
const PICKAXES = [
  { id: "obsidian_pickaxe", bonus: 20 },
  { id: "titanium_pickaxe", bonus: 14 },
  { id: "steel_pickaxe", bonus: 8 },
  { id: "iron_pickaxe", bonus: 6 },
  { id: "stone_pickaxe", bonus: 3 },
  { id: "wooden_pickaxe", bonus: 0 },
  { id: "basic_shovel", bonus: 0 },
];

const STONES = [
  { id: "red", emoji: ui.getEmoji("tier_red_dot"), label: "Batu Merah" },
  { id: "blue", emoji: "\uD83D\uDD35", label: "Batu Biru" },
  { id: "green", emoji: ui.getEmoji("tier_uncommon"), label: "Batu Hijau" },
];

function e(name, fallback) {
  return ui.getEmoji(name) || fallback;
}

// Tabel hasil tambang. Diamond sekarang benar-benar bisa keluar, supaya
// pencapaian Kurcaci Penambang tidak lagi mustahil diraih.
function rollOre(bonus) {
  const rand = Math.random() * 100 + bonus;

  if (rand > 98)
    return {
      id: "diamond",
      name: "Diamond",
      emoji: e("gem", "\uD83D\uDC8E"),
      amount: 1,
      mood: "reward",
    };
  if (rand > 94)
    return {
      id: "mythril_ore",
      name: "Bijih Mythril",
      emoji: e("impressed", "\u2728"),
      amount: 1,
      mood: "reward",
    };
  if (rand > 80)
    return {
      id: "silver_ore",
      name: "Bijih Perak",
      emoji: e("coin", "\uD83E\uDE99"),
      amount: 1,
      mood: "success",
    };
  if (rand > 50)
    return {
      id: "iron_ore",
      name: "Bijih Besi",
      emoji: e("iron", "\u26D3\uFE0F"),
      amount: 1,
      mood: "success",
    };

  return {
    id: "stone",
    name: "Batu",
    emoji: e("stone", "\uD83E\uDEA8"),
    amount: Math.floor(Math.random() * 2) + 2,
    mood: "success",
  };
}

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  /**
   * Handler utama untuk command /survival mine
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const user = interaction.user;
    const profile = await cacheManager.getUserProfile(user.id);

    const inventory = safeParseInventory(profile.inventory);
    const pickaxe = PICKAXES.find((p) =>
      inventory.some((it) => it && it.id === p.id),
    );

    if (!pickaxe) return ui.sendError(interaction, "err_sys_53", true);

    const survivalVitals = require("../../../src/survival/helpers/survivalVitals");
    const energyRes = await survivalVitals.consumeEnergyOrVitals(
      user.id,
      STAMINA_COST,
    );
    if (!energyRes.ok) {
      return ui.sendError(interaction, energyRes.message || "err_sys_54", true);
    }

    const target = STONES[Math.floor(Math.random() * STONES.length)];

    const row = new ActionRowBuilder();
    for (const stone of STONES) {
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`mine_${stone.id}`)
          .setEmoji(ui.parseEmoji(stone.emoji || "🪨"))
          .setStyle(ButtonStyle.Secondary),
      );
    }

    const inGameHour = (new Date().getUTCHours() * 2) % 24;
    const bg = survivalUI.getSurvivalBackground("tambang", inGameHour);
    const files = bg ? [bg.attachment] : [];

    const minePayload = buildContainerV2({
      accentColorHex: survivalUI.getColor("amber"),
      authorName: "Naura Ancient Cave",
      title: `${e("thinking", "\u26CF\uFE0F")} Menambang di Gua Kuno`,
      iconURL: user.displayAvatarURL(),
      expression: "info",
      topBannerAttachmentName: bg?.attachmentName,
      files,
      description: [
        "Ada kilau aneh dari bebatuan di depanmu. Naura ikut menahan napas...",
        "",
        `Cepat pukul **${target.label}** sebelum cahayanya hilang!`,
      ].join("\n"),
      buttonsRow: [row],
      footerText: ui.getFooter("survival"),
    });

    // Orkestrator survival sudah memanggil deferReply, jadi harus editReply.
    const message = await interaction.editReply({
      ...minePayload,
      files,
      embeds: [],
    });

    const collector = message.createMessageComponentCollector({
      filter: (i) => i.user.id === user.id,
      time: REACTION_MS,
    });

    let answered = false;

    collector.on("collect", async (i) => {
      answered = true;
      collector.stop("answered");
      await i.deferUpdate().catch(() => {});

      const chosen = i.customId.replace("mine_", "");

      if (chosen !== target.id) {
        const failPayload = buildContainerV2({
          accentColorHex: survivalUI.getColor("amber"),
          authorName: "Naura Ancient Cave",
          title: `${e("akward", "\uD83D\uDCA5")} Salah batu`,
          iconURL: user.displayAvatarURL(),
          expression: "fail",
          description:
            "Aduh, batu yang itu kosong dan beliungmu memantul keras. Tangannya nggak sakit, kan? Coba lagi ya, Naura yakin kamu bisa!",
          footerText: ui.getFooter("survival"),
        });

        await interaction
          .editReply({ ...failPayload, embeds: [] })
          .catch(() => {});
        return;
      }

      const ore = rollOre(pickaxe.bonus);

      // === SEASONAL EVENT BOOST ===
      const {
        getCurrentSeason,
        checkNauraBirthdayEncounter,
      } = require("../../../src/survival/helpers/survivalContext");
      const season = getCurrentSeason();
      const seasonDrops = [];
      if (season) {
        ore.amount = Math.max(1, Math.floor(ore.amount * season.dropBoost));
        if (season.exclusiveItem && Math.random() < 0.25) {
          seasonDrops.push({
            id: season.exclusiveItem,
            name: "Event Item",
            amount: 1,
            type: "material",
          });
        }
      }

      // Tidak perlu lagi membaca profil segar lalu menulis ulang seluruh tas.
      // Transaksi terkunci di dalam helper yang mengerjakan keduanya sekaligus.
      const itemsToStore = [
        { id: ore.id, name: ore.name, amount: ore.amount, type: "material" },
        ...seasonDrops,
      ];
      const stored = await addItemsAtomic(user.id, itemsToStore);

      if (!stored.ok) {
        const writeFailPayload = buildContainerV2({
          accentColorHex: survivalUI.getColor("amber"),
          authorName: "Naura Ancient Cave",
          title: `${e("akward", "\uD83D\uDCA5")} Hasilnya gagal dicatat`,
          iconURL: user.displayAvatarURL(),
          expression: "fail",
          description:
            "Batunya pecah dan isinya kelihatan, tapi Naura gagal memasukkannya ke tas kamu. Maaf ya, coba sebentar lagi.",
          footerText: ui.getFooter("survival"),
        });

        await interaction
          .editReply({ ...writeFailPayload, embeds: [] })
          .catch(() => {});
        return;
      }

      const lines = [
        "Hebat! Instingmu tajam banget, batunya benar dan isinya berharga. Naura bangga!",
        "",
        `**${e("cheers", "\uD83C\uDF81")} Hasil tambanganmu**`,
        `> ${ore.emoji} **${ore.amount}x ${ore.name}**`,
      ];

      if (ore.id === "diamond") {
        lines.push(
          "",
          `${e("shocked", "\uD83D\uDC8E")} Diamond asli! Ini benar-benar langka, Naura sampai melompat kegirangan.`,
        );
      } else if (ore.id === "mythril_ore") {
        lines.push(
          "",
          `${e("impressed", "\u2728")} Bijih Mythril! Bagas pasti senang kalau kamu bawa ini ke tungkunya.`,
        );
      }

      const worldPulseEngine = require("../../../src/survival/engines/worldPulseEngine");
      const pulse = worldPulseEngine.getWorldPulse({
        regionId: "desa_khulkhas",
        action: "mine",
      });

      const descLines = [
        "Tebasan beliungmu membelah batu dengan telak!",
        `-# ${e("mc_pickaxe", "⛏️")} *${pulse.flavorText}*`,
      ];

      if (season) {
        if (season.dropBoost > 1.0) {
          descLines.push(
            `\n${e("impressed", "\u2728")} **[${season.label}]** Hasil tambang meningkat x${season.dropBoost}!`,
          );
        }
        if (seasonDrops.length > 0) {
          descLines.push(
            `${e("cheers", "\uD83C\uDF81")} **[${season.label}]** Kamu juga menemukan item eksklusif event!`,
          );
        }
      }

      const mineWarning = [energyRes.staminaMultiplierNote, energyRes.warning]
        .filter(Boolean)
        .join("\n");
      const successPayload = survivalUI.buildActionResultCard({
        user,
        action: "mine",
        title: `${e("cheers", "\uD83D\uDC8E")} Tambangnya berhasil!`,
        description: descLines.join("\n"),
        itemsGained: itemsToStore.map((it) => ({
          id: it.id,
          name: it.name,
          amount: it.amount,
          emoji: it.id === ore.id ? ore.emoji : e("cheers", "\uD83C\uDF81"),
        })),
        weatherBonus: pulse.pulseHeader,
        warning: mineWarning,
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
      await advanceTime(user.id, 3).catch(() => {});

      if (
        ore.id === "diamond" &&
        countStack(stored.inventory, "diamond") >= DIAMOND_TARGET
      ) {
        await achievementHelper.unlockAchievement(interaction, "miner_dwarf");
      }

      await checkNauraBirthdayEncounter(interaction, user.id);
    });

    collector.on("end", async (collected, reason) => {
      if (answered || reason === "navigated") return;

      await interaction
        .editReply({ ...disableContainerV2(minePayload), embeds: [] })
        .catch(() => {});
    });
  },
};
