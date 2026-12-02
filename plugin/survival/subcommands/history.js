"use strict";

/**
 * @module history
 * @description Subcommand /survival history - Log aktivitas dan riwayat transaksi pemain.
 * 
 * Fitur Utama:
 * - Transaction history pagination
 * - Activity log filtering by type
 * - Timestamp formatting
 */


// ============================================================================
// CONSTANTS
// ============================================================================

const mongoManager = require("../../../src/managers/mongoManager");
const ui = require("../../../src/config/ui");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");

function e(name, fallback) {
  return ui.getEmoji(name) || fallback || "";
}

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  /**
   * Handler utama untuk command /survival history
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const user = interaction.user;

    try {
      let logs = [];
      if (mongoManager.isReady) {
        logs = await mongoManager.getCommandAuditLogs(
          { userId: user.id },
          10,
        );
      }

      if (!logs || logs.length === 0) {
        const emptyPayload = buildContainerV2({
          accentColorHex: survivalUI.getColor("river"),
          authorName: "Naura Transaction Ledger",
          title: `${e("book", "📜")} Riwayat Aktivitas & Transaksi`,
          description: [
            `Halo <@${user.id}>! Belum ada catatan transaksi atau aktivitas yang tersimpan di buku kas audit.`,
            "",
            `-# ${ui.getEmoji("ui_idea")} *Catatan audit akan otomatis terbentuk saat kamu melakukan perintah survival, pasar lelang, barter, atau transfer saldo.*`,
          ].join("\n"),
          footerText: ui.getFooter("survival"),
        });

        return interaction.editReply({ ...emptyPayload, embeds: [] });
      }

      const logLines = logs.map((log, index) => {
        const dateStr = log.createdAt
          ? new Date(log.createdAt).toLocaleString("id-ID", {
              timeZone: "Asia/Jakarta",
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "Waktu tidak diketahui";

        const statusEmoji =
          log.status === "SUCCESS"
            ? ui.getEmoji("ui_check")
            : log.status === "COOLDOWN"
              ? e("naura_uptime", "⏳")
              : ui.getEmoji("ui_cross");

        const cmd = log.commandName || "command";
        let detail = "";
        if (log.options && typeof log.options === "object") {
          const keys = Object.keys(log.options);
          if (keys.length > 0) {
            const entries = keys
              .slice(0, 3)
              .map((k) => `${k}: \`${log.options[k]}\``)
              .join(", ");
            detail = ` (${entries})`;
          }
        }

        return `**${index + 1}.** \`[${dateStr}]\` ${statusEmoji} **/${cmd}**${detail}`;
      });

      const payload = buildContainerV2({
        accentColorHex: survivalUI.getColor("moss"),
        authorName: "Naura Audit Ledger",
        title: `${e("coin", "🪙")} 10 Aktivitas & Transaksi Terakhir`,
        description: [
          `Berikut adalah jejak audit aktivitas dan transaksi ekonomi untuk <@${user.id}>:`,
          "",
          logLines.join("\n"),
          "",
          `-# ${e("mod_lock", `${ui.getEmoji("mod_lock") || "🔒"}`)} *Semua transaksi ekonomi dan perintah tercatat secara permanen untuk integritas data.*`,
        ].join("\n"),
        footerText: ui.getFooter("survival"),
      });

      return interaction.editReply({ ...payload, embeds: [] });
    } catch (err) {
      const errPayload = buildErrorContainerV2({
        title: "Gagal Mengambil Riwayat",
        errorMessage:
          "Terjadi kendala saat membaca buku kas arsip data Naura. Coba lagi nanti ya!",
      });
      return interaction.editReply({ ...errPayload, embeds: [] });
    }
  },
};
