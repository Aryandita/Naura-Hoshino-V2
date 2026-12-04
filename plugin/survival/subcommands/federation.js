"use strict";

/**
 * @module federation
 * @description Subcommand /survival federation - Sistem federasi antar server dan aliansi lintas wilayah.
 *
 * Fitur Utama:
 * - Federation alliance management
 * - Cross-server diplomacy system
 * - Resource sharing dan tribute
 * - Federation rank dan benefits
 */

const { MessageFlags } = require("discord.js");
// ============================================================================
// CONSTANTS
// ============================================================================

const guildFederationEngine = require("../../../src/survival/engines/guildFederationEngine");
const GuildClan = require("../../../src/models/GuildClan");
const UserSurvival = require("../../../src/models/UserSurvival");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const ui = require("../../../src/config/ui");
const survivalUI = require("../../../src/utils/survivalUIHelper");

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  name: "federation",
  description: `${ui.getEmoji("naura_lang")} Hub Federasi Aliansi Klan Lintas-Server & Global Hall of Fame`,

  /**
   * Handler utama untuk command /survival federation
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const action = interaction.options.getString("aksi") || "status";
    const user = interaction.user;
    const guild = interaction.guild;
    const displayName =
      interaction.member?.displayName || user.displayName || user.username;

    const [survival] = await UserSurvival.findOrCreate({
      where: { userId: user.id },
    });

    // 1. HALL OF FAME (Global Leaderboard Aliansi)
    if (action === "halloffame") {
      const hall = await guildFederationEngine.getHallOfFame(10);
      const lines = hall.map((fed, idx) => {
        const medal =
          idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : "🎖️";
        const memberCount = fed.memberClans?.length || 1;
        return `${medal} **#${idx + 1} [${fed.tag}] ${fed.name}**\n   ${ui.getEmoji("ui_star")} Prestise: \`${fed.prestige}\` | 🐉 Kemenangan Boss: \`${fed.bossVictories || 0}\` | ${ui.getEmoji("rpg_castle")} \`${memberCount} Klan Tergabung\``;
      });

      const payload = buildContainerV2({
        accentColorHex: "#38BDF8",
        authorName: "GLOBAL CLAN FEDERATION",
        title: `${ui.getEmoji("ui_trophy")} Global Hall of Fame: Aliansi Klan Antar-Server`,
        description: [
          `Papan peringkat kehormatan aliansi klan terbesar di seluruh galaksi Naura Wilds:\n`,
          lines.join("\n\n"),
          `\n> *Gunakan \`/survival federation aksi:create\` untuk mendirikan aliansi klanmu sendiri!*`,
        ].join("\n"),
        footerText: ui.getFooter("survival"),
      });

      return interaction.reply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    }

    // Pengecekan keanggotaan klan untuk aksi klan spesifik
    if (!survival.clanId) {
      const payload = buildErrorContainerV2({
        title: "Belum Memiliki Klan",
        description:
          "Kamu harus bergabung atau mendirikan klan terlebih dahulu sebelum dapat mengakses fitur Aliansi Federasi!\n\n> *Gunakan `/survival clan aksi:create` atau `/survival clan aksi:join`.*",
        footerText: ui.getFooter("survival"),
      });
      return interaction.reply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    }

    const userClan = await GuildClan.findByPk(survival.clanId);
    if (!userClan) {
      const payload = buildErrorContainerV2({
        title: "Klan Tidak Ditemukan",
        description: "Data klanmu tidak ditemukan di database server.",
        footerText: ui.getFooter("survival"),
      });
      return interaction.reply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    }

    // 2. STATUS ALLIANCE RAID BOSS
    if (action === "boss") {
      const boss = guildFederationEngine.getAllianceBoss();
      const hpPercent = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));

      const payload = buildContainerV2({
        accentColorHex: "#F43F5E",
        authorName: "ALLIANCE RAID COMBAT",
        title: `🐉 Alliance Raid Boss: ${boss.name} (Fase ${boss.phase})`,
        description: [
          `Bos kuno antar-dimensi sedang mengancam stabilitas galaksi! Seluruh klan anggota aliansi wajib bersatu mengerahkan kekuatan tempur.\n`,
          `❤️ **Status HP Bos:** \`${boss.hp.toLocaleString("id-ID")} / ${boss.maxHp.toLocaleString("id-ID")}\` (\`${hpPercent}%\`)`,
          `🌀 **Fase Tempur:** \`Fase ${boss.phase}\``,
          `${ui.getEmoji("rpg_castle")} **Klan Penantang:** **${userClan.name}**`,
          `\n*Serangan kolektif akan mendistribusikan hadiah dividen Sukamaju Koin (SC) ke brankas klan anggota saat bos tumbang!*`,
        ].join("\n"),
        buttonsRow: [survivalUI.buildSurvivalActionRow("town", user.id)],
        footerText: ui.getFooter("survival"),
      });

      return interaction.reply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    }

    // 2b. STATUS FEDERATION WAR: ANCIENT RELIC TOWERS
    if (action === "war") {
      const towers = guildFederationEngine.getRelicTowers();
      const lines = towers.map((t) => {
        const controller = t.controllerFedTag
          ? `[${t.controllerFedTag}]`
          : "UNCLAIMED";
        const hpBar = `HP: \`${t.defenseHp.toLocaleString("id-ID")} / ${t.maxHp.toLocaleString("id-ID")}\``;
        return `🗼 **${t.name}** (${t.zone})\n   ${ui.getEmoji("ui_crown")} Pengontrol: \`${controller}\` | ${hpBar}\n   ${ui.getEmoji("ai_sparkle") || "✨"} Buff Wilayah: *${t.buffDescription}*`;
      });

      const payload = buildContainerV2({
        accentColorHex: "#8B5CF6",
        authorName: "CROSS-SERVER FEDERATION WAR",
        title: `${ui.getEmoji("arcade_duel") || `${ui.getEmoji("arcade_duel") || "⚔️"}`} Menara Relik Kuno & Peta Pengepungan`,
        description: [
          `Event mingguan perebutan Menara Relik Kuno antar federasi aliansi galaksi Naura Wilds:\n`,
          lines.join("\n\n"),
          `\n> *Gunakan \`/survival federation aksi:siege tower_id:<chrono_siphon|nebula_bastion|void_citadel>\` untuk mengerahkan pasukan pengepungan!*`,
        ].join("\n"),
        footerText: ui.getFooter("survival"),
      });

      return interaction.reply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    }

    // 2c. FEDERATION WAR: SIEGE TOWER
    if (action === "siege") {
      const towerId =
        interaction.options.getString("tower_id") || "chrono_siphon";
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
            siegeResult.error ||
            "Gagal meluncurkan pengepungan ke menara relik.",
          footerText: ui.getFooter("survival"),
        });
        return interaction.reply({
          ...payload,
          flags: MessageFlags.IsComponentsV2,
        });
      }

      const isConquered = siegeResult.conquered;
      const payload = buildContainerV2({
        accentColorHex: isConquered ? "#10B981" : "#F59E0B",
        authorName: "CROSS-SERVER FEDERATION SIEGE",
        title: isConquered
          ? `${ui.getEmoji("ui_trophy")} Menara Ditaklukkan: ${siegeResult.towerName}!`
          : `${ui.getEmoji("rpg_strike")} Serangan Pengepungan ke ${siegeResult.towerName}`,
        description: isConquered
          ? [
              `Luar biasa! Serangan aliansi berhasil meruntuhkan pertahanan lawan dan merebut kendali penuh **${siegeResult.towerName}**!`,
              "",
              `• **Aliansi Pengontrol Baru:** \`[${siegeResult.controllerFedTag}]\``,
              `• **Bonus Prestise Aliansi:** \`+300 Poin\``,
              `• **Hadiah Wilayah:** Dividen brankas klan mingguan aktif!`,
            ].join("\n")
          : [
              `Pasukan klan **${userClan.name}** berhasil menembus barikade pertahanan **${siegeResult.towerName}**!`,
              "",
              `• **Kerusakan Diberikan:** \`-${siegeResult.damage} Defense HP\``,
              `• **Sisa Ketahanan Menara:** \`${siegeResult.remainingHp.toLocaleString("id-ID")} / ${siegeResult.maxHp.toLocaleString("id-ID")}\``,
              `• **Pengontrol Saat Ini:** \`[${siegeResult.controllerFedTag || "UNKNOWN"}]\``,
            ].join("\n"),
        footerText: ui.getFooter("survival"),
      });

      return interaction.reply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    }

    // 3. CREATE FEDERATION (Hanya Pemimpin Klan)
    if (action === "create") {
      if (userClan.leaderId !== user.id) {
        const payload = buildErrorContainerV2({
          title: "Izin Ditolak",
          description:
            "Hanya Ketua Pemimpin Klan yang memiliki wewenang untuk mendirikan Aliansi Federasi baru!",
          footerText: ui.getFooter("survival"),
        });
        return interaction.reply({
          ...payload,
          flags: MessageFlags.IsComponentsV2,
        });
      }

      const fedName = interaction.options.getString("nama");
      const fedTag = interaction.options.getString("tag");

      if (!fedName || !fedTag) {
        const payload = buildErrorContainerV2({
          title: "Input Belum Lengkap",
          description:
            "Silakan masukkan parameter `nama` dan `tag` (maksimal 5 karakter) untuk aliansi federasi barumu!",
          footerText: ui.getFooter("survival"),
        });
        return interaction.reply({
          ...payload,
          flags: MessageFlags.IsComponentsV2,
        });
      }

      const createRes = await guildFederationEngine.createFederation({
        name: fedName,
        tag: fedTag,
        leaderClanId: userClan.id,
        guildId: guild.id,
      });

      if (!createRes.success) {
        const payload = buildErrorContainerV2({
          title: "Gagal Mendirikan Aliansi",
          description:
            createRes.error || "Terjadi kesalahan saat mendirikan federasi.",
          footerText: ui.getFooter("survival"),
        });
        return interaction.reply({
          ...payload,
          flags: MessageFlags.IsComponentsV2,
        });
      }

      const fed = createRes.federation;
      const payload = buildContainerV2({
        accentColorHex: "#10B981",
        authorName: "GLOBAL CLAN FEDERATION",
        title: `${ui.getEmoji("ui_party")} Aliansi Federasi Berhasil Didirikan!`,
        description: [
          `Selamat kepada Pemimpin **${displayName}** dan Klan **${userClan.name}**!`,
          `Aliansi federasi klan antar-server resmi berdiri di jaringan galaksi Naura Wilds.\n`,
          `${ui.getEmoji("naura_lang")} **Nama Aliansi:** **${fed.name}**`,
          `🏷️ **Tag Aliansi:** \`[${fed.tag}]\``,
          `🆔 **Federation ID:** \`${fed.id}\``,
          `${ui.getEmoji("ui_star")} **Prestise Awal:** \`${fed.prestige} Poin\``,
          `\n> *Bagikan Federation ID di atas kepada klan lain agar mereka dapat bergabung via \`/survival federation aksi:join\`!*`,
        ].join("\n"),
        footerText: ui.getFooter("survival"),
      });

      return interaction.reply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    }

    // 4. JOIN FEDERATION
    if (action === "join") {
      if (userClan.leaderId !== user.id) {
        const payload = buildErrorContainerV2({
          title: "Izin Ditolak",
          description:
            "Hanya Pemimpin Klan yang dapat mendaftarkan klan ke dalam aliansi federasi!",
          footerText: ui.getFooter("survival"),
        });
        return interaction.reply({
          ...payload,
          flags: MessageFlags.IsComponentsV2,
        });
      }

      const fedId = interaction.options.getString("federation_id");
      if (!fedId) {
        const payload = buildErrorContainerV2({
          title: "ID Federasi Diperlukan",
          description:
            "Silakan masukkan `federation_id` aliansi yang ingin kamu ikuti!",
          footerText: ui.getFooter("survival"),
        });
        return interaction.reply({
          ...payload,
          flags: MessageFlags.IsComponentsV2,
        });
      }

      const joinRes = await guildFederationEngine.joinFederation(
        fedId.trim(),
        userClan.id,
        guild.id,
      );

      if (!joinRes.success) {
        const payload = buildErrorContainerV2({
          title: "Gagal Bergabung ke Aliansi",
          description:
            joinRes.error || "Federasi tidak ditemukan atau sudah penuh.",
          footerText: ui.getFooter("survival"),
        });
        return interaction.reply({
          ...payload,
          flags: MessageFlags.IsComponentsV2,
        });
      }

      const fed = joinRes.federation;
      const payload = buildContainerV2({
        accentColorHex: "#38BDF8",
        authorName: "GLOBAL CLAN FEDERATION",
        title: `${ui.getEmoji("eco_trade")} Sukses Bergabung ke Aliansi Federasi!`,
        description: [
          `Klan **${userClan.name}** resmi menjadi anggota aliansi **${fed.name}** [${fed.tag}]!`,
          `Kontribusi kekuatan klanmu menambah prestise aliansi sebesar **+50 Poin**.\n`,
          `${ui.getEmoji("npc_group")} **Total Klan Anggota:** \`${fed.memberClans.length} / 10 Klan\``,
          `${ui.getEmoji("ui_star")} **Total Prestise Aliansi:** \`${fed.prestige} Poin\``,
          `\n> *Ayo bersama-sama tantang Alliance Raid Boss via \`/survival federation aksi:boss\`!*`,
        ].join("\n"),
        footerText: ui.getFooter("survival"),
      });

      return interaction.reply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    }

    // 5. STATUS DEFAULT
    const payload = buildContainerV2({
      accentColorHex: "#6366F1",
      authorName: "GLOBAL CLAN FEDERATION",
      title: `${ui.getEmoji("naura_lang")} Hub Federasi Aliansi Antar-Server`,
      description: [
        `Halo, **${displayName}**! Hub Federasi Aliansi memungkinkan klan-klan dari berbagai server berkolaborasi membentuk aliansi pertahanan dan raid bersama.\n`,
        `${ui.getEmoji("rpg_castle")} **Klan Kamu Saat Ini:** **${userClan.name}** (Level ${userClan.level})`,
        `${ui.getEmoji("rpg_moneybag")} **Kas Klan:** \`${(userClan.vault || 0).toLocaleString("id-ID")} Sukamaju Koin (SC)\``,
        `\n**Pilihan Perintah Aliansi:**`,
        `• \`/survival federation aksi:halloffame\` - Papan peringkat prestise aliansi global.`,
        `• \`/survival federation aksi:boss\` - Status pertempuran Alliance Raid Boss kolektif.`,
        `• \`/survival federation aksi:create nama:<...> tag:<...>\` - Dirikan federasi baru (Ketua Klan).`,
        `• \`/survival federation aksi:join federation_id:<...>\` - Bergabung ke federasi yang ada.`,
      ].join("\n"),
      buttonsRow: [survivalUI.buildSurvivalActionRow("town", user.id)],
      footerText: ui.getFooter("survival"),
    });

    return interaction.reply({
      ...payload,
      flags: MessageFlags.IsComponentsV2,
    });
  },
};
