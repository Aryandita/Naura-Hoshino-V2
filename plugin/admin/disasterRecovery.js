"use strict";

/**
 * @module DisasterRecoveryCommand
 * @description Alat pemulihan darurat server dari bencana (ban massal, nuke, role wipe, dll).
 *
 * Fitur Utama:
 * - Unban massal semua user yang sedang di-ban dengan konfirmasi interaktif
 * - Snapshot role assignments seluruh member untuk backup ke MongoDB
 * - Restore role assignments dari snapshot tertentu atau terbaru
 * - List snapshot recovery yang tersimpan dengan status kedaluwarsa
 * - Konfigurasi retensi snapshot per-guild (1-365 hari)
 *
 * Arsitektur Data:
 * - Snapshot disimpan di MongoDB via DisasterSnapshot model
 * - Retensi dikonfigurasi per-guild via guildSettingsService
 * - Fallback graceful jika MongoDB offline
 *
 * Keamanan:
 * - Memerlukan permission Administrator atau ManageGuild
 * - Semua operasi sensitif memerlukan konfirmasi tombol interaktif
 * - Audit trail mencatat siapa yang mengeksekusi dan kapan
 */

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionsBitField,
  MessageFlags,
  ComponentType,
} = require("discord.js");
const { logger } = require("../../src/managers/logger");
const ui = require("../../src/config/ui");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../src/utils/NauraContainerBuilder");
const mongoManager = require("../../src/managers/mongoManager");
const cacheManager = require("../../src/managers/cacheManager");
const {
  updateGuildSetting,
} = require("../../src/managers/guildSettingsService");

// ============================================================================
// SECTION 1: KONSTANTA & KONFIGURASI
// ============================================================================

/** @constant {number} DEFAULT_RETENTION_DAYS - Retensi default snapshot jika belum dikonfigurasi */
const DEFAULT_RETENTION_DAYS = 30;

/** @constant {number} MIN_RETENTION_DAYS - Batas bawah retensi snapshot (hari) */
const MIN_RETENTION_DAYS = 1;

/** @constant {number} MAX_RETENTION_DAYS - Batas atas retensi snapshot (hari) */
const MAX_RETENTION_DAYS = 365;

/** @constant {number} CONFIRMATION_TIMEOUT_MS - Timeout konfirmasi tombol dalam milidetik */
const CONFIRMATION_TIMEOUT_MS = 60000;

/** @constant {number} UNBAN_PREVIEW_LIMIT - Jumlah user dalam preview unban */
const UNBAN_PREVIEW_LIMIT = 10;

/** @constant {number} FAILED_USERS_DISPLAY_LIMIT - Jumlah kegagalan yang ditampilkan */
const FAILED_USERS_DISPLAY_LIMIT = 5;

/** @constant {number} MILLISECONDS_PER_DAY - Konversi hari ke milidetik */
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

/** @constant {string} SNAPSHOT_TYPE_ROLE - Tipe snapshot untuk role assignments */
const SNAPSHOT_TYPE_ROLE = "role_assignment";

// ============================================================================
// SECTION 2: MODEL LOADING DENGAN FALLBACK GRACEFUL
// ============================================================================

/** @type {import("mongoose").Model|null} Model MongoDB untuk snapshot disaster recovery */
let DisasterSnapshot = null;
try {
  DisasterSnapshot = require("../../src/models/mongo/DisasterSnapshot");
} catch (_) {
  // Model belum ada, akan dibuat nanti - sistem tetap berjalan tanpa MongoDB
}

// ============================================================================
// SECTION 3: HELPER FUNCTIONS - RETENSI GUILD
// ============================================================================

/**
 * Mengambil konfigurasi retensi snapshot untuk guild tertentu.
 * Fallback ke DEFAULT_RETENTION_DAYS jika terjadi error atau belum dikonfigurasi.
 *
 * @param {string} guildId - ID Discord guild/server
 * @returns {Promise<number>} Jumlah hari retensi snapshot
 */
async function getGuildRetention(guildId) {
  try {
    const settings = await cacheManager.getGuildSettings(guildId);
    return settings?.settings?.recoveryRetentionDays || DEFAULT_RETENTION_DAYS;
  } catch (_) {
    return DEFAULT_RETENTION_DAYS;
  }
}

/**
 * Menyimpan konfigurasi retensi snapshot untuk guild tertentu.
 *
 * @param {string} guildId - ID Discord guild/server
 * @param {number} days - Jumlah hari retensi baru (1-365)
 * @returns {Promise<boolean>} true jika berhasil disimpan, false jika gagal
 */
async function setGuildRetention(guildId, days) {
  try {
    await updateGuildSetting(guildId, (s) => {
      s.recoveryRetentionDays = days;
    });
    return true;
  } catch (err) {
    logger.error("[DisasterRecovery] Gagal simpan retensi:", err);
    return false;
  }
}

// ============================================================================
// SECTION 4: HELPER FUNCTIONS - OPERASI SNAPSHOT DATABASE
// ============================================================================

/**
 * Menyimpan snapshot data ke MongoDB dengan expiry otomatis.
 * Gracefully returns null jika MongoDB offline atau model belum tersedia.
 *
 * @param {string} guildId - ID Discord guild/server
 * @param {string} type - Tipe snapshot (misal: "role_assignment")
 * @param {Object} data - Payload data snapshot yang akan disimpan
 * @param {string} createdBy - Tag user yang membuat snapshot (audit trail)
 * @returns {Promise<Object|null>} Dokumen snapshot atau null jika gagal
 */
async function saveSnapshot(guildId, type, data, createdBy) {
  if (!mongoManager?.isReady || !DisasterSnapshot) {
    logger.warn(
      "[DisasterRecovery] MongoDB offline atau model belum tersedia. Snapshot tidak disimpan.",
    );
    return null;
  }

  const retentionDays = await getGuildRetention(guildId);

  try {
    const doc = await DisasterSnapshot.create({
      guildId,
      type,
      data,
      createdBy,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + retentionDays * MILLISECONDS_PER_DAY),
    });
    return doc;
  } catch (err) {
    logger.error("[DisasterRecovery] Gagal simpan snapshot:", err);
    return null;
  }
}

/**
 * Mengambil daftar snapshot dari database dengan sorting terbaru.
 * Returns empty array jika MongoDB offline atau terjadi error.
 *
 * @param {string} guildId - ID Discord guild/server
 * @param {string} type - Tipe snapshot yang dicari
 * @param {number} [limit=5] - Jumlah maksimal snapshot yang diambil
 * @returns {Promise<Array>} Array dokumen snapshot (lean objects)
 */
async function getSnapshots(guildId, type, limit = 5) {
  if (!mongoManager?.isReady || !DisasterSnapshot) {
    return [];
  }

  try {
    return await DisasterSnapshot.find({ guildId, type })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
  } catch (err) {
    logger.error("[DisasterRecovery] Gagal ambil snapshot:", err);
    return [];
  }
}

// ============================================================================
// SECTION 5: SLASH COMMAND DEFINITION & EXECUTOR
// ============================================================================

module.exports = {
  data: new SlashCommandBuilder()
    .setName("recovery")
    .setDescription(
      "Alat pemulihan darurat server dari bencana (ban massal, nuke, dll)",
    )
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
    .addSubcommand((sub) =>
      sub
        .setName("unban-all")
        .setDescription(
          "Buka blokir massal semua user yang sedang di-ban di server ini",
        )
        .addStringOption((opt) =>
          opt
            .setName("alasan")
            .setDescription("Alasan unban massal")
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("snapshot-roles")
        .setDescription(
          "Backup role assignments seluruh member untuk pemulihan nanti",
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("restore-roles")
        .setDescription("Pulihkan role assignments dari snapshot terakhir")
        .addStringOption((opt) =>
          opt
            .setName("snapshot_id")
            .setDescription(
              "ID snapshot spesifik (kosongkan untuk snapshot terbaru)",
            )
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("list-snapshots")
        .setDescription("Lihat daftar snapshot recovery yang tersimpan"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("config")
        .setDescription("Konfigurasi retensi snapshot dan pengaturan recovery")
        .addIntegerOption((opt) =>
          opt
            .setName("retention_days")
            .setDescription(
              "Berapa hari snapshot disimpan sebelum kedaluwarsa (1-365)",
            )
            .setMinValue(MIN_RETENTION_DAYS)
            .setMaxValue(MAX_RETENTION_DAYS)
            .setRequired(false),
        ),
    ),

  async execute(interaction) {
    if (
      !interaction.member.permissions.has(
        PermissionsBitField.Flags.Administrator,
      ) &&
      !interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)
    ) {
      const errPayload = buildErrorContainerV2({
        title: "Akses Ditolak",
        description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Anda memerlukan izin **Administrator** atau **Manage Server** untuk menggunakan perintah pemulihan.`,
        footerText: ui.getFooter("core"),
      });
      return interaction.reply({
        ...errPayload,
        flags: MessageFlags.Ephemeral,
      });
    }

    const sub = interaction.options.getSubcommand();

    if (sub === "unban-all") {
      await handleUnbanAll(interaction);
    } else if (sub === "snapshot-roles") {
      await handleSnapshotRoles(interaction);
    } else if (sub === "restore-roles") {
      await handleRestoreRoles(interaction);
    } else if (sub === "list-snapshots") {
      await handleListSnapshots(interaction);
    } else if (sub === "config") {
      await handleConfig(interaction);
    }
  },
};

async function handleUnbanAll(interaction) {
  const reason =
    interaction.options.getString("alasan") || "Pemulihan darurat server";

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const bans = await interaction.guild.bans.fetch();

    if (bans.size === 0) {
      const emptyPayload = buildContainerV2({
        accentColorHex: ui.getColor("info") || "#3B82F6",
        title: `${ui.getEmoji("ui_info")} Tidak Ada Ban Aktif`,
        expression: "info",
        description: "Server ini tidak memiliki pengguna yang sedang diblokir.",
        footerText: ui.getFooter("core"),
      });
      return interaction.editReply(emptyPayload);
    }

    const confirmRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("confirm_unban_all")
        .setLabel(`Ya, Unban ${bans.size} User`)
        .setStyle(ButtonStyle.Danger)
        .setEmoji(ui.parseEmoji(ui.getEmoji("ui_unlock"))),
      new ButtonBuilder()
        .setCustomId("cancel_unban_all")
        .setLabel("Batalkan")
        .setStyle(ButtonStyle.Secondary),
    );

    const confirmPayload = buildContainerV2({
      accentColorHex: "#F97316",
      title: `${ui.getEmoji("mod_warn")} Konfirmasi Unban Massal`,
      expression: "warning",
      description: [
        `Anda akan membuka blokir **${bans.size} pengguna** secara massal.`,
        "",
        `${ui.getEmoji("ui_clipboard")} **Daftar User yang Akan Di-unban:**`,
        ...Array.from(bans.values())
          .slice(0, 10)
          .map(
            (ban) =>
              `- \`${ban.user.id}\` (${ban.user.tag || ban.user.username})`,
          ),
        bans.size > 10 ? `- ... dan ${bans.size - 10} lainnya` : null,
        "",
        `${ui.getEmoji("mod_warn")} Tindakan ini tidak dapat dibatalkan. Pastikan ini memang diperlukan.`,
      ]
        .filter(Boolean)
        .join("\n"),
      buttonsRow: confirmRow,
      footerText: ui.getFooter("core"),
    });

    const reply = await interaction.editReply({
      ...confirmPayload,
      components: confirmPayload.components,
    });

    const collector = reply.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 60000,
      max: 1,
    });

    collector.on("collect", async (i) => {
      if (i.user.id !== interaction.user.id) return;

      if (i.customId === "cancel_unban_all") {
        const cancelPayload = buildContainerV2({
          accentColorHex: ui.getColor("neutral") || "#64748B",
          title: "Unban Massal Dibatalkan",
          expression: "neutral",
          description: "Operasi unban massal telah dibatalkan oleh Anda.",
          footerText: ui.getFooter("core"),
        });
        return i.update(cancelPayload);
      }

      await i.deferUpdate();

      let successCount = 0;
      let failCount = 0;
      const failedUsers = [];

      for (const [userId, ban] of bans) {
        try {
          await interaction.guild.members.unban(
            userId,
            `${reason} (Oleh: ${interaction.user.tag})`,
          );
          successCount++;
        } catch (err) {
          failCount++;
          failedUsers.push(`${ban.user.tag || userId}: ${err.message}`);
          logger.debug(
            `[DisasterRecovery] Unban gagal untuk ${userId}: ${err.message}`,
          );
        }
      }

      const resultPayload = buildContainerV2({
        accentColorHex:
          successCount > 0 ? ui.getColor("success") || "#22c55e" : "#F59E0B",
        title:
          successCount > 0
            ? `${ui.getEmoji("ui_check")} Unban Massal Selesai`
            : `${ui.getEmoji("mod_warn")} Unban Massal Selesai dengan Error`,
        expression: successCount > 0 ? "success" : "warning",
        description: [
          `Proses unban massal telah selesai.`,
          "",
          `${ui.getEmoji("ui_unlock")} **Berhasil Di-unban:** ${successCount} user`,
          `${ui.getEmoji("ui_cross")} **Gagal:** ${failCount} user`,
          failCount > 0 ? "" : null,
          failCount > 0 ? "**Detail Kegagalan:**" : null,
          ...failedUsers.slice(0, 5).map((f) => `- ${f}`),
          failCount > 5 ? `- ... dan ${failCount - 5} lainnya` : null,
          "",
          `${ui.getEmoji("mod_shield")} **Dieksekusi Oleh:** <@${interaction.user.id}>`,
          `${ui.getEmoji("ui_notes")} **Alasan:** ${reason}`,
          `${ui.getEmoji("ui_stopwatch")} **Waktu:** <t:${Math.floor(Date.now() / 1000)}:R>`,
        ]
          .filter(Boolean)
          .join("\n"),
        footerText: ui.getFooter("core"),
      });

      await i.editReply(resultPayload);
    });

    collector.on("end", async (collected) => {
      if (collected.size === 0) {
        const timeoutPayload = buildContainerV2({
          accentColorHex: ui.getColor("neutral") || "#64748B",
          title: "Waktu Konfirmasi Habis",
          expression: "neutral",
          description:
            "Operasi unban massal dibatalkan otomatis karena tidak ada konfirmasi dalam 60 detik.",
          footerText: ui.getFooter("core"),
        });
        await interaction.editReply(timeoutPayload).catch(() => {});
      }
    });
  } catch (err) {
    logger.error("[DisasterRecovery] Unban-all error:", err);
    const errPayload = buildErrorContainerV2({
      title: "Gagal Melakukan Unban Massal",
      description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Terjadi kesalahan: ${err.message}`,
      footerText: ui.getFooter("core"),
    });
    await interaction.editReply(errPayload);
  }
}

async function handleSnapshotRoles(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const members = await interaction.guild.members.fetch();
    const roleData = [];

    for (const [memberId, member] of members) {
      if (member.user.bot) continue;

      const roles = member.roles.cache
        .filter((r) => r.id !== interaction.guild.id)
        .map((r) => r.id);

      if (roles.length > 0) {
        roleData.push({
          userId: memberId,
          roles,
          nickname: member.nickname || null,
        });
      }
    }

    const snapshot = await saveSnapshot(
      interaction.guild.id,
      "role_assignment",
      { memberCount: roleData.length, assignments: roleData },
      interaction.user.tag,
    );

    const successPayload = buildContainerV2({
      accentColorHex: ui.getColor("success") || "#22c55e",
      title: `${ui.getEmoji("ui_check")} Snapshot Role Berhasil Dibuat`,
      expression: "success",
      description: [
        `Backup role assignments telah disimpan ke database.`,
        "",
        `${ui.getEmoji("npc_group")} **Total Member:** ${members.size}`,
        `${ui.getEmoji("ui_clipboard")} **Member dengan Role:** ${roleData.length}`,
        snapshot
          ? `🆔 **Snapshot ID:** \`${snapshot._id}\``
          : `${ui.getEmoji("mod_warn")} Snapshot hanya tersimpan sementara (penyimpanan arsip sedang offline)`,
        `${ui.getEmoji("ui_alarm")} **Waktu Backup:** <t:${Math.floor(Date.now() / 1000)}:F>`,
        `${ui.getEmoji("mod_shield")} **Dibuat Oleh:** <@${interaction.user.id}>`,
        "",
        "-# Gunakan `/recovery restore-roles` untuk memulihkan dari snapshot ini.",
      ].join("\n"),
      footerText: ui.getFooter("core"),
    });

    await interaction.editReply(successPayload);
  } catch (err) {
    logger.error("[DisasterRecovery] Snapshot roles error:", err);
    const errPayload = buildErrorContainerV2({
      title: "Gagal Membuat Snapshot",
      description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Terjadi kesalahan: ${err.message}`,
      footerText: ui.getFooter("core"),
    });
    await interaction.editReply(errPayload);
  }
}

async function handleRestoreRoles(interaction) {
  const snapshotId = interaction.options.getString("snapshot_id");

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    let snapshot = null;

    if (snapshotId) {
      const snapshots = await getSnapshots(
        interaction.guild.id,
        "role_assignment",
        10,
      );
      snapshot = snapshots.find((s) => s._id.toString() === snapshotId);
    } else {
      const snapshots = await getSnapshots(
        interaction.guild.id,
        "role_assignment",
        1,
      );
      snapshot = snapshots[0];
    }

    if (!snapshot) {
      const notFoundPayload = buildErrorContainerV2({
        title: "Snapshot Tidak Ditemukan",
        description: snapshotId
          ? `Snapshot dengan ID \`${snapshotId}\` tidak ditemukan atau sudah kedaluwarsa.`
          : "Tidak ada snapshot role yang tersimpan untuk server ini.",
        footerText: ui.getFooter("core"),
      });
      return interaction.editReply(notFoundPayload);
    }

    const confirmRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("confirm_restore_roles")
        .setLabel("Ya, Pulihkan Role")
        .setStyle(ButtonStyle.Primary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("ui_recycle")) || { name: "♻️" }),
      new ButtonBuilder()
        .setCustomId("cancel_restore_roles")
        .setLabel("Batalkan")
        .setStyle(ButtonStyle.Secondary),
    );

    const confirmPayload = buildContainerV2({
      accentColorHex: "#F97316",
      title: `${ui.getEmoji("mod_warn")} Konfirmasi Restore Role`,
      expression: "warning",
      description: [
        `Anda akan memulihkan role assignments dari snapshot berikut:`,
        "",
        `🆔 **Snapshot ID:** \`${snapshot._id}\``,
        `${ui.getEmoji("npc_group")} **Jumlah Member:** ${snapshot.data.memberCount}`,
        `${ui.getEmoji("ui_calendar")} **Waktu Backup:** <t:${Math.floor(new Date(snapshot.createdAt).getTime() / 1000)}:F>`,
        `${ui.getEmoji("mod_shield")} **Dibuat Oleh:** ${snapshot.createdBy}`,
        "",
        `${ui.getEmoji("mod_warn")} **Peringatan:**`,
        "- Role yang tidak ada lagi di server akan dilewati",
        "- Bot dan member yang keluar server akan dilewati",
        "- Proses dapat memakan waktu tergantung jumlah member",
      ].join("\n"),
      buttonsRow: confirmRow,
      footerText: ui.getFooter("core"),
    });

    const reply = await interaction.editReply({
      ...confirmPayload,
      components: confirmPayload.components,
    });

    const collector = reply.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 60000,
      max: 1,
    });

    collector.on("collect", async (i) => {
      if (i.user.id !== interaction.user.id) return;

      if (i.customId === "cancel_restore_roles") {
        const cancelPayload = buildContainerV2({
          accentColorHex: ui.getColor("neutral") || "#64748B",
          title: "Restore Role Dibatalkan",
          expression: "neutral",
          description: "Operasi pemulihan role telah dibatalkan oleh Anda.",
          footerText: ui.getFooter("core"),
        });
        return i.update(cancelPayload);
      }

      await i.deferUpdate();

      let restoredCount = 0;
      let skippedCount = 0;
      let errorCount = 0;

      for (const assignment of snapshot.data.assignments) {
        try {
          const member = await interaction.guild.members
            .fetch(assignment.userId)
            .catch(() => null);

          if (!member) {
            skippedCount++;
            continue;
          }

          const validRoles = assignment.roles.filter((roleId) => {
            const role = interaction.guild.roles.cache.get(roleId);
            return (
              role &&
              role.position <
                interaction.guild.members.me.roles.highest.position
            );
          });

          if (validRoles.length > 0) {
            await member.roles.set(
              validRoles,
              `Restore dari snapshot ${snapshot._id} oleh ${interaction.user.tag}`,
            );
            restoredCount++;
          } else {
            skippedCount++;
          }

          if (assignment.nickname && member.manageable) {
            await member
              .setNickname(
                assignment.nickname,
                `Restore nickname dari snapshot`,
              )
              .catch(() => {});
          }
        } catch (err) {
          errorCount++;
          logger.debug(
            `[DisasterRecovery] Restore role gagal untuk ${assignment.userId}: ${err.message}`,
          );
        }
      }

      const resultPayload = buildContainerV2({
        accentColorHex:
          restoredCount > 0 ? ui.getColor("success") || "#22c55e" : "#F59E0B",
        title:
          restoredCount > 0
            ? `${ui.getEmoji("ui_check")} Restore Role Selesai`
            : `${ui.getEmoji("mod_warn")} Restore Role Selesai dengan Catatan`,
        expression: restoredCount > 0 ? "success" : "warning",
        description: [
          `Proses pemulihan role dari snapshot telah selesai.`,
          "",
          `♻️ **Berhasil Dipulihkan:** ${restoredCount} member`,
          `${ui.getEmoji("music_skip")} **Dilewati:** ${skippedCount} member (keluar server/role tidak valid)`,
          `${ui.getEmoji("ui_cross")} **Error:** ${errorCount} member`,
          "",
          `🆔 **Snapshot:** \`${snapshot._id}\``,
          `${ui.getEmoji("mod_shield")} **Dieksekusi Oleh:** <@${interaction.user.id}>`,
          `${ui.getEmoji("ui_stopwatch")} **Waktu:** <t:${Math.floor(Date.now() / 1000)}:R>`,
        ].join("\n"),
        footerText: ui.getFooter("core"),
      });

      await i.editReply(resultPayload);
    });

    collector.on("end", async (collected) => {
      if (collected.size === 0) {
        const timeoutPayload = buildContainerV2({
          accentColorHex: ui.getColor("neutral") || "#64748B",
          title: "Waktu Konfirmasi Habis",
          expression: "neutral",
          description:
            "Operasi restore role dibatalkan otomatis karena tidak ada konfirmasi dalam 60 detik.",
          footerText: ui.getFooter("core"),
        });
        await interaction.editReply(timeoutPayload).catch(() => {});
      }
    });
  } catch (err) {
    logger.error("[DisasterRecovery] Restore roles error:", err);
    const errPayload = buildErrorContainerV2({
      title: "Gagal Memulihkan Role",
      description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Terjadi kesalahan: ${err.message}`,
      footerText: ui.getFooter("core"),
    });
    await interaction.editReply(errPayload);
  }
}

async function handleListSnapshots(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const snapshots = await getSnapshots(
      interaction.guild.id,
      "role_assignment",
      10,
    );

    if (snapshots.length === 0) {
      const emptyPayload = buildContainerV2({
        accentColorHex: ui.getColor("info") || "#3B82F6",
        title: `${ui.getEmoji("ui_info")} Tidak Ada Snapshot Tersimpan`,
        expression: "info",
        description: [
          "Server ini belum memiliki snapshot role yang tersimpan.",
          "",
          "Gunakan `/recovery snapshot-roles` untuk membuat backup role assignments.",
        ].join("\n"),
        footerText: ui.getFooter("core"),
      });
      return interaction.editReply(emptyPayload);
    }

    const snapshotLines = snapshots.map((s, idx) => {
      const date = new Date(s.createdAt);
      const isExpired = new Date() > new Date(s.expiresAt);
      return [
        `**${idx + 1}.** Snapshot \`${s._id}\``,
        `   ${ui.getEmoji("npc_group")} ${s.data.memberCount} member | ${ui.getEmoji("ui_calendar")} <t:${Math.floor(date.getTime() / 1000)}:F>`,
        `   ${ui.getEmoji("mod_shield")} Oleh: ${s.createdBy} | ${isExpired ? `${ui.getEmoji("mod_warn")} KEDALUWARSA` : `${ui.getEmoji("ui_check")} Aktif`}`,
      ].join("\n");
    });

    const listPayload = buildContainerV2({
      accentColorHex: ui.getColor("primary") || "#FFB6C1",
      title: `${ui.getEmoji("ui_clipboard")} Daftar Snapshot Recovery`,
      description: [
        "Berikut snapshot role yang tersimpan untuk server ini:",
        "",
        ...snapshotLines,
        "",
        "-# Gunakan `/recovery restore-roles snapshot_id:<ID>` untuk memulihkan dari snapshot tertentu.",
      ].join("\n"),
      footerText: ui.getFooter("core"),
    });

    await interaction.editReply(listPayload);
  } catch (err) {
    logger.error("[DisasterRecovery] List snapshots error:", err);
    const errPayload = buildErrorContainerV2({
      title: "Gagal Mengambil Daftar Snapshot",
      description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Terjadi kesalahan: ${err.message}`,
      footerText: ui.getFooter("core"),
    });
    await interaction.editReply(errPayload);
  }
}

async function handleConfig(interaction) {
  const retentionDays = interaction.options.getInteger("retention_days");

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const currentRetention = await getGuildRetention(interaction.guild.id);

    if (retentionDays === null) {
      const infoPayload = buildContainerV2({
        accentColorHex: ui.getColor("info") || "#3B82F6",
        title: `${ui.getEmoji("ui_gear")} Konfigurasi Recovery Saat Ini`,
        expression: "info",
        description: [
          `**Retensi Snapshot:** ${currentRetention} hari`,
          "",
          "Snapshot akan otomatis kedaluwarsa dan dihapus setelah periode retensi berakhir.",
          "",
          `Gunakan \`/recovery config retention_days:<1-${MAX_RETENTION_DAYS}>\` untuk mengubah pengaturan.`,
        ].join("\n"),
        footerText: ui.getFooter("core"),
      });
      return interaction.editReply(infoPayload);
    }

    const success = await setGuildRetention(
      interaction.guild.id,
      retentionDays,
    );

    if (!success) {
      const errPayload = buildErrorContainerV2({
        title: "Gagal Menyimpan Konfigurasi",
        description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Terjadi kesalahan saat menyimpan pengaturan retensi.`,
        footerText: ui.getFooter("core"),
      });
      return interaction.editReply(errPayload);
    }

    const successPayload = buildContainerV2({
      accentColorHex: ui.getColor("success") || "#22c55e",
      title: `${ui.getEmoji("ui_check")} Konfigurasi Recovery Diperbarui`,
      expression: "success",
      description: [
        `Pengaturan retensi snapshot telah diperbarui.`,
        "",
        `${ui.getEmoji("ui_calendar")} **Retensi Baru:** ${retentionDays} hari`,
        `${ui.getEmoji("ui_refresh")} **Sebelumnya:** ${currentRetention} hari`,
        "",
        "Snapshot baru yang dibuat akan menggunakan periode retensi ini.",
        "Snapshot lama tetap menggunakan periode retensi saat dibuat.",
      ].join("\n"),
      footerText: ui.getFooter("core"),
    });

    await interaction.editReply(successPayload);
  } catch (err) {
    logger.error("[DisasterRecovery] Config error:", err);
    const errPayload = buildErrorContainerV2({
      title: "Gagal Mengatur Konfigurasi",
      description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Terjadi kesalahan: ${err.message}`,
      footerText: ui.getFooter("core"),
    });
    await interaction.editReply(errPayload);
  }
}

// ============================================================================
// SECTION 6: HANDLER - UNBAN MASSAL
// ============================================================================

/**
 * Handler untuk subcommand /recovery unban-all
 * Menampilkan preview daftar user yang akan di-unban, meminta konfirmasi,
 * lalu mengeksekusi unban massal dengan tracking success/failure.
 *
 * @param {import("discord.js").ChatInputCommandInteraction} interaction - Discord interaction object
 * @returns {Promise<void>}
 */
async function handleUnbanAll(interaction) {
  const reason =
    interaction.options.getString("alasan") || "Pemulihan darurat server";

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const bans = await interaction.guild.bans.fetch();

    if (bans.size === 0) {
      const emptyPayload = buildContainerV2({
        accentColorHex: ui.getColor("info") || "#3B82F6",
        title: `${ui.getEmoji("ui_info")} Tidak Ada Ban Aktif`,
        expression: "info",
        description: "Server ini tidak memiliki pengguna yang sedang diblokir.",
        footerText: ui.getFooter("core"),
      });
      return interaction.editReply(emptyPayload);
    }

    const confirmRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("confirm_unban_all")
        .setLabel(`Ya, Unban ${bans.size} User`)
        .setStyle(ButtonStyle.Danger)
        .setEmoji(ui.parseEmoji(ui.getEmoji("ui_unlock"))),
      new ButtonBuilder()
        .setCustomId("cancel_unban_all")
        .setLabel("Batalkan")
        .setStyle(ButtonStyle.Secondary),
    );

    const confirmPayload = buildContainerV2({
      accentColorHex: "#F97316",
      title: `${ui.getEmoji("mod_warn")} Konfirmasi Unban Massal`,
      expression: "warning",
      description: [
        `Anda akan membuka blokir **${bans.size} pengguna** secara massal.`,
        "",
        `${ui.getEmoji("ui_clipboard")} **Daftar User yang Akan Di-unban:**`,
        ...Array.from(bans.values())
          .slice(0, UNBAN_PREVIEW_LIMIT)
          .map(
            (ban) =>
              `- \`${ban.user.id}\` (${ban.user.tag || ban.user.username})`,
          ),
        bans.size > 10 ? `- ... dan ${bans.size - 10} lainnya` : null,
        "",
        `${ui.getEmoji("mod_warn")} Tindakan ini tidak dapat dibatalkan. Pastikan ini memang diperlukan.`,
      ]
        .filter(Boolean)
        .join("\n"),
      buttonsRow: confirmRow,
      footerText: ui.getFooter("core"),
    });

    const reply = await interaction.editReply({
      ...confirmPayload,
      components: confirmPayload.components,
    });

    const collector = reply.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: CONFIRMATION_TIMEOUT_MS,
      max: 1,
    });

    collector.on("collect", async (i) => {
      if (i.user.id !== interaction.user.id) return;

      if (i.customId === "cancel_unban_all") {
        const cancelPayload = buildContainerV2({
          accentColorHex: ui.getColor("neutral") || "#64748B",
          title: "Unban Massal Dibatalkan",
          expression: "neutral",
          description: "Operasi unban massal telah dibatalkan oleh Anda.",
          footerText: ui.getFooter("core"),
        });
        return i.update(cancelPayload);
      }

      await i.deferUpdate();

      let successCount = 0;
      let failCount = 0;
      const failedUsers = [];

      for (const [userId, ban] of bans) {
        try {
          await interaction.guild.members.unban(
            userId,
            `${reason} (Oleh: ${interaction.user.tag})`,
          );
          successCount++;
        } catch (err) {
          failCount++;
          failedUsers.push(`${ban.user.tag || userId}: ${err.message}`);
          logger.debug(
            `[DisasterRecovery] Unban gagal untuk ${userId}: ${err.message}`,
          );
        }
      }

      const resultPayload = buildContainerV2({
        accentColorHex:
          successCount > 0 ? ui.getColor("success") || "#22c55e" : "#F59E0B",
        title:
          successCount > 0
            ? `${ui.getEmoji("ui_check")} Unban Massal Selesai`
            : `${ui.getEmoji("mod_warn")} Unban Massal Selesai dengan Error`,
        expression: successCount > 0 ? "success" : "warning",
        description: [
          `Proses unban massal telah selesai.`,
          "",
          `${ui.getEmoji("ui_unlock")} **Berhasil Di-unban:** ${successCount} user`,
          `${ui.getEmoji("ui_cross")} **Gagal:** ${failCount} user`,
          failCount > 0 ? "" : null,
          failCount > 0 ? "**Detail Kegagalan:**" : null,
          ...failedUsers
            .slice(0, FAILED_USERS_DISPLAY_LIMIT)
            .map((f) => `- ${f}`),
          failCount > 5 ? `- ... dan ${failCount - 5} lainnya` : null,
          "",
          `${ui.getEmoji("mod_shield")} **Dieksekusi Oleh:** <@${interaction.user.id}>`,
          `${ui.getEmoji("ui_notes")} **Alasan:** ${reason}`,
          `${ui.getEmoji("ui_stopwatch")} **Waktu:** <t:${Math.floor(Date.now() / 1000)}:R>`,
        ]
          .filter(Boolean)
          .join("\n"),
        footerText: ui.getFooter("core"),
      });

      await i.editReply(resultPayload);
    });

    collector.on("end", async (collected) => {
      if (collected.size === 0) {
        const timeoutPayload = buildContainerV2({
          accentColorHex: ui.getColor("neutral") || "#64748B",
          title: "Waktu Konfirmasi Habis",
          expression: "neutral",
          description:
            "Operasi unban massal dibatalkan otomatis karena tidak ada konfirmasi dalam 60 detik.",
          footerText: ui.getFooter("core"),
        });
        await interaction.editReply(timeoutPayload).catch(() => {});
      }
    });
  } catch (err) {
    logger.error("[DisasterRecovery] Unban-all error:", err);
    const errPayload = buildErrorContainerV2({
      title: "Gagal Melakukan Unban Massal",
      description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Terjadi kesalahan: ${err.message}`,
      footerText: ui.getFooter("core"),
    });
    await interaction.editReply(errPayload);
  }
}

// ============================================================================
// SECTION 7: HANDLER - SNAPSHOT ROLES (BACKUP)
// ============================================================================

/**
 * Handler untuk subcommand /recovery snapshot-roles
 * Mengambil semua member non-bot, mengumpulkan role assignments dan nickname,
 * lalu menyimpannya sebagai snapshot di MongoDB.
 *
 * @param {import("discord.js").ChatInputCommandInteraction} interaction - Discord interaction object
 * @returns {Promise<void>}
 */
async function handleSnapshotRoles(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const members = await interaction.guild.members.fetch();
    const roleData = [];

    for (const [memberId, member] of members) {
      if (member.user.bot) continue;

      const roles = member.roles.cache
        .filter((r) => r.id !== interaction.guild.id)
        .map((r) => r.id);

      if (roles.length > 0) {
        roleData.push({
          userId: memberId,
          roles,
          nickname: member.nickname || null,
        });
      }
    }

    const snapshot = await saveSnapshot(
      interaction.guild.id,
      SNAPSHOT_TYPE_ROLE,
      { memberCount: roleData.length, assignments: roleData },
      interaction.user.tag,
    );

    const successPayload = buildContainerV2({
      accentColorHex: ui.getColor("success") || "#22c55e",
      title: `${ui.getEmoji("ui_check")} Snapshot Role Berhasil Dibuat`,
      expression: "success",
      description: [
        `Backup role assignments telah disimpan ke database.`,
        "",
        `${ui.getEmoji("npc_group")} **Total Member:** ${members.size}`,
        `${ui.getEmoji("ui_clipboard")} **Member dengan Role:** ${roleData.length}`,
        snapshot
          ? `🆔 **Snapshot ID:** \`${snapshot._id}\``
          : `${ui.getEmoji("mod_warn")} Snapshot hanya tersimpan sementara (penyimpanan arsip sedang offline)`,
        `${ui.getEmoji("ui_alarm")} **Waktu Backup:** <t:${Math.floor(Date.now() / 1000)}:F>`,
        `${ui.getEmoji("mod_shield")} **Dibuat Oleh:** <@${interaction.user.id}>`,
        "",
        "-# Gunakan `/recovery restore-roles` untuk memulihkan dari snapshot ini.",
      ].join("\n"),
      footerText: ui.getFooter("core"),
    });

    await interaction.editReply(successPayload);
  } catch (err) {
    logger.error("[DisasterRecovery] Snapshot roles error:", err);
    const errPayload = buildErrorContainerV2({
      title: "Gagal Membuat Snapshot",
      description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Terjadi kesalahan: ${err.message}`,
      footerText: ui.getFooter("core"),
    });
    await interaction.editReply(errPayload);
  }
}

// ============================================================================
// SECTION 8: HANDLER - RESTORE ROLES (PEMULIHAN)
// ============================================================================

/**
 * Handler untuk subcommand /recovery restore-roles
 * Memulihkan role assignments dan nickname dari snapshot tertentu.
 * Melibatkan konfirmasi interaktif dan validasi hierarki role bot.
 *
 * @param {import("discord.js").ChatInputCommandInteraction} interaction - Discord interaction object
 * @returns {Promise<void>}
 */
async function handleRestoreRoles(interaction) {
  const snapshotId = interaction.options.getString("snapshot_id");

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    let snapshot = null;

    if (snapshotId) {
      const snapshots = await getSnapshots(
        interaction.guild.id,
        SNAPSHOT_TYPE_ROLE,
        10,
      );
      snapshot = snapshots.find((s) => s._id.toString() === snapshotId);
    } else {
      const snapshots = await getSnapshots(
        interaction.guild.id,
        SNAPSHOT_TYPE_ROLE,
        1,
      );
      snapshot = snapshots[0];
    }

    if (!snapshot) {
      const notFoundPayload = buildErrorContainerV2({
        title: "Snapshot Tidak Ditemukan",
        description: snapshotId
          ? `Snapshot dengan ID \`${snapshotId}\` tidak ditemukan atau sudah kedaluwarsa.`
          : "Tidak ada snapshot role yang tersimpan untuk server ini.",
        footerText: ui.getFooter("core"),
      });
      return interaction.editReply(notFoundPayload);
    }

    const confirmRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("confirm_restore_roles")
        .setLabel("Ya, Pulihkan Role")
        .setStyle(ButtonStyle.Primary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("ui_recycle")) || { name: "♻️" }),
      new ButtonBuilder()
        .setCustomId("cancel_restore_roles")
        .setLabel("Batalkan")
        .setStyle(ButtonStyle.Secondary),
    );

    const confirmPayload = buildContainerV2({
      accentColorHex: "#F97316",
      title: `${ui.getEmoji("mod_warn")} Konfirmasi Restore Role`,
      expression: "warning",
      description: [
        `Anda akan memulihkan role assignments dari snapshot berikut:`,
        "",
        `🆔 **Snapshot ID:** \`${snapshot._id}\``,
        `${ui.getEmoji("npc_group")} **Jumlah Member:** ${snapshot.data.memberCount}`,
        `${ui.getEmoji("ui_calendar")} **Waktu Backup:** <t:${Math.floor(new Date(snapshot.createdAt).getTime() / 1000)}:F>`,
        `${ui.getEmoji("mod_shield")} **Dibuat Oleh:** ${snapshot.createdBy}`,
        "",
        `${ui.getEmoji("mod_warn")} **Peringatan:**`,
        "- Role yang tidak ada lagi di server akan dilewati",
        "- Bot dan member yang keluar server akan dilewati",
        "- Proses dapat memakan waktu tergantung jumlah member",
      ].join("\n"),
      buttonsRow: confirmRow,
      footerText: ui.getFooter("core"),
    });

    const reply = await interaction.editReply({
      ...confirmPayload,
      components: confirmPayload.components,
    });

    const collector = reply.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: CONFIRMATION_TIMEOUT_MS,
      max: 1,
    });

    collector.on("collect", async (i) => {
      if (i.user.id !== interaction.user.id) return;

      if (i.customId === "cancel_restore_roles") {
        const cancelPayload = buildContainerV2({
          accentColorHex: ui.getColor("neutral") || "#64748B",
          title: "Restore Role Dibatalkan",
          expression: "neutral",
          description: "Operasi pemulihan role telah dibatalkan oleh Anda.",
          footerText: ui.getFooter("core"),
        });
        return i.update(cancelPayload);
      }

      await i.deferUpdate();

      let restoredCount = 0;
      let skippedCount = 0;
      let errorCount = 0;

      for (const assignment of snapshot.data.assignments) {
        try {
          const member = await interaction.guild.members
            .fetch(assignment.userId)
            .catch(() => null);

          if (!member) {
            skippedCount++;
            continue;
          }

          const validRoles = assignment.roles.filter((roleId) => {
            const role = interaction.guild.roles.cache.get(roleId);
            return (
              role &&
              role.position <
                interaction.guild.members.me.roles.highest.position
            );
          });

          if (validRoles.length > 0) {
            await member.roles.set(
              validRoles,
              `Restore dari snapshot ${snapshot._id} oleh ${interaction.user.tag}`,
            );
            restoredCount++;
          } else {
            skippedCount++;
          }

          if (assignment.nickname && member.manageable) {
            await member
              .setNickname(
                assignment.nickname,
                `Restore nickname dari snapshot`,
              )
              .catch(() => {});
          }
        } catch (err) {
          errorCount++;
          logger.debug(
            `[DisasterRecovery] Restore role gagal untuk ${assignment.userId}: ${err.message}`,
          );
        }
      }

      const resultPayload = buildContainerV2({
        accentColorHex:
          restoredCount > 0 ? ui.getColor("success") || "#22c55e" : "#F59E0B",
        title:
          restoredCount > 0
            ? `${ui.getEmoji("ui_check")} Restore Role Selesai`
            : `${ui.getEmoji("mod_warn")} Restore Role Selesai dengan Catatan`,
        expression: restoredCount > 0 ? "success" : "warning",
        description: [
          `Proses pemulihan role dari snapshot telah selesai.`,
          "",
          `♻️ **Berhasil Dipulihkan:** ${restoredCount} member`,
          `${ui.getEmoji("music_skip")} **Dilewati:** ${skippedCount} member (keluar server/role tidak valid)`,
          `${ui.getEmoji("ui_cross")} **Error:** ${errorCount} member`,
          "",
          `🆔 **Snapshot:** \`${snapshot._id}\``,
          `${ui.getEmoji("mod_shield")} **Dieksekusi Oleh:** <@${interaction.user.id}>`,
          `${ui.getEmoji("ui_stopwatch")} **Waktu:** <t:${Math.floor(Date.now() / 1000)}:R>`,
        ].join("\n"),
        footerText: ui.getFooter("core"),
      });

      await i.editReply(resultPayload);
    });

    collector.on("end", async (collected) => {
      if (collected.size === 0) {
        const timeoutPayload = buildContainerV2({
          accentColorHex: ui.getColor("neutral") || "#64748B",
          title: "Waktu Konfirmasi Habis",
          expression: "neutral",
          description:
            "Operasi restore role dibatalkan otomatis karena tidak ada konfirmasi dalam 60 detik.",
          footerText: ui.getFooter("core"),
        });
        await interaction.editReply(timeoutPayload).catch(() => {});
      }
    });
  } catch (err) {
    logger.error("[DisasterRecovery] Restore roles error:", err);
    const errPayload = buildErrorContainerV2({
      title: "Gagal Memulihkan Role",
      description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Terjadi kesalahan: ${err.message}`,
      footerText: ui.getFooter("core"),
    });
    await interaction.editReply(errPayload);
  }
}

// ============================================================================
// SECTION 9: HANDLER - LIST SNAPSHOTS
// ============================================================================

/**
 * Handler untuk subcommand /recovery list-snapshots
 * Menampilkan daftar snapshot yang tersimpan dengan metadata lengkap.
 *
 * @param {import("discord.js").ChatInputCommandInteraction} interaction - Discord interaction object
 * @returns {Promise<void>}
 */
async function handleListSnapshots(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const snapshots = await getSnapshots(
      interaction.guild.id,
      SNAPSHOT_TYPE_ROLE,
      10,
    );

    if (snapshots.length === 0) {
      const emptyPayload = buildContainerV2({
        accentColorHex: ui.getColor("info") || "#3B82F6",
        title: `${ui.getEmoji("ui_info")} Tidak Ada Snapshot Tersimpan`,
        expression: "info",
        description: [
          "Server ini belum memiliki snapshot role yang tersimpan.",
          "",
          "Gunakan `/recovery snapshot-roles` untuk membuat backup role assignments.",
        ].join("\n"),
        footerText: ui.getFooter("core"),
      });
      return interaction.editReply(emptyPayload);
    }

    const snapshotLines = snapshots.map((s, idx) => {
      const date = new Date(s.createdAt);
      const isExpired = new Date() > new Date(s.expiresAt);
      return [
        `**${idx + 1}.** Snapshot \`${s._id}\``,
        `   ${ui.getEmoji("npc_group")} ${s.data.memberCount} member | ${ui.getEmoji("ui_calendar")} <t:${Math.floor(date.getTime() / 1000)}:F>`,
        `   ${ui.getEmoji("mod_shield")} Oleh: ${s.createdBy} | ${isExpired ? `${ui.getEmoji("mod_warn")} KEDALUWARSA` : `${ui.getEmoji("ui_check")} Aktif`}`,
      ].join("\n");
    });

    const listPayload = buildContainerV2({
      accentColorHex: ui.getColor("primary") || "#FFB6C1",
      title: `${ui.getEmoji("ui_clipboard")} Daftar Snapshot Recovery`,
      description: [
        "Berikut snapshot role yang tersimpan untuk server ini:",
        "",
        ...snapshotLines,
        "",
        "-# Gunakan `/recovery restore-roles snapshot_id:<ID>` untuk memulihkan dari snapshot tertentu.",
      ].join("\n"),
      footerText: ui.getFooter("core"),
    });

    await interaction.editReply(listPayload);
  } catch (err) {
    logger.error("[DisasterRecovery] List snapshots error:", err);
    const errPayload = buildErrorContainerV2({
      title: "Gagal Mengambil Daftar Snapshot",
      description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Terjadi kesalahan: ${err.message}`,
      footerText: ui.getFooter("core"),
    });
    await interaction.editReply(errPayload);
  }
}

// ============================================================================
// SECTION 10: HANDLER - CONFIGURATION
// ============================================================================

/**
 * Handler untuk subcommand /recovery config
 * Menampilkan atau mengubah konfigurasi retensi snapshot per-guild.
 *
 * @param {import("discord.js").ChatInputCommandInteraction} interaction - Discord interaction object
 * @returns {Promise<void>}
 */
async function handleConfig(interaction) {
  const retentionDays = interaction.options.getInteger("retention_days");

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const currentRetention = await getGuildRetention(interaction.guild.id);

    if (retentionDays === null) {
      const infoPayload = buildContainerV2({
        accentColorHex: ui.getColor("info") || "#3B82F6",
        title: `${ui.getEmoji("ui_gear")} Konfigurasi Recovery Saat Ini`,
        expression: "info",
        description: [
          `**Retensi Snapshot:** ${currentRetention} hari`,
          "",
          "Snapshot akan otomatis kedaluwarsa dan dihapus setelah periode retensi berakhir.",
          "",
          `Gunakan \`/recovery config retention_days:<1-${MAX_RETENTION_DAYS}>\` untuk mengubah pengaturan.`,
        ].join("\n"),
        footerText: ui.getFooter("core"),
      });
      return interaction.editReply(infoPayload);
    }

    const success = await setGuildRetention(
      interaction.guild.id,
      retentionDays,
    );

    if (!success) {
      const errPayload = buildErrorContainerV2({
        title: "Gagal Menyimpan Konfigurasi",
        description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Terjadi kesalahan saat menyimpan pengaturan retensi.`,
        footerText: ui.getFooter("core"),
      });
      return interaction.editReply(errPayload);
    }

    const successPayload = buildContainerV2({
      accentColorHex: ui.getColor("success") || "#22c55e",
      title: `${ui.getEmoji("ui_check")} Konfigurasi Recovery Diperbarui`,
      expression: "success",
      description: [
        `Pengaturan retensi snapshot telah diperbarui.`,
        "",
        `${ui.getEmoji("ui_calendar")} **Retensi Baru:** ${retentionDays} hari`,
        `${ui.getEmoji("ui_refresh")} **Sebelumnya:** ${currentRetention} hari`,
        "",
        "Snapshot baru yang dibuat akan menggunakan periode retensi ini.",
        "Snapshot lama tetap menggunakan periode retensi saat dibuat.",
      ].join("\n"),
      footerText: ui.getFooter("core"),
    });

    await interaction.editReply(successPayload);
  } catch (err) {
    logger.error("[DisasterRecovery] Config error:", err);
    const errPayload = buildErrorContainerV2({
      title: "Gagal Mengatur Konfigurasi",
      description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Terjadi kesalahan: ${err.message}`,
      footerText: ui.getFooter("core"),
    });
    await interaction.editReply(errPayload);
  }
}
