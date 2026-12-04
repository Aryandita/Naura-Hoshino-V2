"use strict";

/**
 * @module siege
 * @description Subcommand /survival siege - Siege warfare event dengan defensive dan offensive phases.
 *
 * Fitur Utama:
 * - Siege timer tracking
 * - Defense structure placement
 * - Wave-based enemy spawning
 * - Contribution scoring
 */

/**
 * plugin/survival/subcommands/siege.js
 * Subcommand /survival siege: Perang Wilayah GvG & Pengepungan Menara Relik Kuno.
 */

// ============================================================================
// CONSTANTS
// ============================================================================

const GuildClan = require("../../../src/models/GuildClan");
const UserSurvival = require("../../../src/models/UserSurvival");
const guildFederationEngine = require("../../../src/survival/engines/guildFederationEngine");
const ui = require("../../../src/config/ui");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  name: "siege",
  description: "Perang wilayah GvG & pengepungan Menara Relik Kuno",

  async execute(interaction, client) {
    const action = interaction.options.getString("aksi") || "status";
    const towerId =
      interaction.options.getString("tower_id") || "chrono_siphon";
    const user = interaction.user;

    const safeReply = (payload) =>
      interaction.deferred || interaction.replied
        ? interaction.editReply(payload)
        : interaction.reply(payload);

    const [survival] = await UserSurvival.findOrCreate({
      where: { userId: user.id },
    });

    if (!survival.clanId) {
      const payload = buildErrorContainerV2({
        title: "Perlu Bergabung Klan",
        description:
          "Kamu harus bergabung ke dalam klan terlebih dahulu untuk dapat berpartisipasi dalam perang wilayah dan pengepungan menara relik.",
        buttonsRow: [survivalUI.buildSurvivalActionRow("combat", user.id)],
        footerText: ui.getFooter("survival"),
      });
      return safeReply(payload);
    }

    const userClan = await GuildClan.findByPk(survival.clanId);
    if (!userClan) {
      const payload = buildErrorContainerV2({
        title: "Klan Tidak Ditemukan",
        description: "Data klanmu tidak valid di database.",
        buttonsRow: [survivalUI.buildSurvivalActionRow("combat", user.id)],
        footerText: ui.getFooter("survival"),
      });
      return safeReply(payload);
    }

    // 1. STATUS MENARA RELIK
    if (action === "status" || action === "info") {
      const towers = guildFederationEngine.getRelicTowers();
      const lines = towers.map((t) => {
        const controller = t.controllerFedTag
          ? `[${t.controllerFedTag}]`
          : "BELUM DIKONTROL";
        const hpBar = `Ketahanan: \`${t.defenseHp.toLocaleString("id-ID")} / ${t.maxHp.toLocaleString("id-ID")}\``;
        return `🗼 **${t.name}** (${t.zone})\n   ${ui.getEmoji("ui_crown")} Pengontrol: \`${controller}\` | ${hpBar}\n   ${ui.getEmoji("ai_sparkle") || "✨"} Buff Wilayah: *${t.buffDescription}*`;
      });

      const payload = buildContainerV2({
        accentColorHex: "#8B5CF6",
        authorName: "NAURA ANCIENT RELIC TOWERS",
        title: `${ui.getEmoji("arcade_duel") || `${ui.getEmoji("arcade_duel") || "⚔️"}`} Status Menara Relik Kuno & Wilayah Galaksi`,
        description: [
          "Daftar menara relik kuno yang diperebutkan oleh seluruh aliansi klan antar-server:\n",
          lines.join("\n\n"),
          "\n> *Gunakan `/survival siege aksi:attack tower_id:<id>` untuk melancarkan serangan pengepungan bersama aliansimu!*",
        ].join("\n"),
        buttonsRow: [survivalUI.buildSurvivalActionRow("combat", user.id)],
        footerText: ui.getFooter("survival"),
      });

      return safeReply(payload);
    }

    // 2. SERANGAN PENGEPUNGAN (ATTACK / SIEGE)
    if (action === "attack" || action === "siege") {
      const fedId = userClan.federationId || "fed_celestial";

      const siegeResult = await guildFederationEngine.siegeRelicTower({
        federationId: fedId,
        clanId: userClan.id,
        towerId,
        siegePower: 350,
      });

      if (!siegeResult.success) {
        const payload = buildErrorContainerV2({
          title: "Pengepungan Gagal",
          description:
            siegeResult.error || "Gagal melancarkan serangan ke menara relik.",
          buttonsRow: [survivalUI.buildSurvivalActionRow("combat", user.id)],
          footerText: ui.getFooter("survival"),
        });
        return safeReply(payload);
      }

      const isConquered = siegeResult.conquered;
      const payload = buildContainerV2({
        accentColorHex: isConquered ? "#10B981" : "#F59E0B",
        authorName: "GVG TERRITORY SIEGE OPERATION",
        title: isConquered
          ? `${ui.getEmoji("ui_trophy")} Menara Ditaklukkan: ${siegeResult.towerName}!`
          : `${ui.getEmoji("rpg_strike")} Serangan Berhasil ke ${siegeResult.towerName}`,
        description: isConquered
          ? [
              `Aliansimu berhasil menghancurkan pertahanan lawan dan merebut kendali penuh atas **${siegeResult.towerName}**!`,
              "",
              `• **Aliansi Pengontrol Baru:** \`[${siegeResult.controllerFedTag}]\``,
              `• **Prestise Aliansi:** \`+300 Poin\``,
              `• **Dividen Harian:** Kas klan berhak mengklaim dividen menara harian!`,
            ].join("\n")
          : [
              `Pasukan klan **${userClan.name}** berhasil menggempur barikade **${siegeResult.towerName}**!`,
              "",
              `• **Kerusakan Pengepungan:** \`-${siegeResult.damage} Defense HP\``,
              `• **Sisa Ketahanan:** \`${siegeResult.remainingHp.toLocaleString("id-ID")} / ${siegeResult.maxHp.toLocaleString("id-ID")}\``,
              `• **Pengontrol Saat Ini:** \`[${siegeResult.controllerFedTag || "BELUM DIKONTROL"}]\``,
            ].join("\n"),
        buttonsRow: [survivalUI.buildSurvivalActionRow("combat", user.id)],
        footerText: ui.getFooter("survival"),
      });

      return safeReply(payload);
    }

    // 3. KLAIM DIVIDEN MENARA (DIVIDENDS / CLAIM)
    if (action === "dividends" || action === "claim") {
      const fedId = userClan.federationId || "fed_celestial";
      const claimResult = await guildFederationEngine.claimTowerDividends({
        federationId: fedId,
        clanId: userClan.id,
        towerId,
      });

      if (!claimResult.success) {
        const payload = buildErrorContainerV2({
          title: "Klaim Dividen Gagal",
          description:
            claimResult.error || "Gagal mengklaim dividen kas menara.",
          buttonsRow: [survivalUI.buildSurvivalActionRow("combat", user.id)],
          footerText: ui.getFooter("survival"),
        });
        return safeReply(payload);
      }

      const payload = buildContainerV2({
        accentColorHex: "#10B981",
        authorName: "TERRITORY DIVIDEND VAULT",
        title: `${ui.getEmoji("rpg_moneybag")} Dividen Wilayah Berhasil Diklaim!`,
        description: [
          `Dividen penguasaan wilayah **${claimResult.towerName}** telah ditransfer ke brankas klan!`,
          "",
          `• **Hasil Dividen:** \`+${claimResult.dividends.toLocaleString("id-ID")} Sukamaju Koin (SC)\``,
          `• **Saldo Brankas Baru:** \`${claimResult.clanVault.toLocaleString("id-ID")} SC\``,
          `• **Jadwal Klaim Berikutnya:** Besok pukul 00:00 UTC`,
        ].join("\n"),
        buttonsRow: [survivalUI.buildSurvivalActionRow("combat", user.id)],
        footerText: ui.getFooter("survival"),
      });

      return safeReply(payload);
    }

    const payload = buildErrorContainerV2({
      title: "Aksi Tidak Dikenal",
      description:
        "Pilihlah aksi yang valid: `status`, `attack`, atau `dividends`.",
      buttonsRow: [survivalUI.buildSurvivalActionRow("combat", user.id)],
      footerText: ui.getFooter("survival"),
    });
    return safeReply(payload);
  },
};
