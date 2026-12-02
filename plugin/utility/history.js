"use strict";

const { SlashCommandBuilder } = require("discord.js");
const mongoManager = require("../../src/managers/mongoManager");
const ui = require("../../src/config/ui");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../src/utils/NauraContainerBuilder");

function e(name, fallback) {
  return ui.getEmoji(name) || fallback || "";
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("history")
    .setDescription("📜 Lihat 10 riwayat aktivitas & transaksi akun terakhir"),

  async execute(interaction) {
    await interaction.deferReply();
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
          accentColorHex: ui.getColor("info") || "#38BDF8",
          authorName: "Naura Transaction Ledger",
          title: `${e("book", "📜")} Riwayat Aktivitas & Transaksi`,
          description: [
            `Halo <@${user.id}>! Belum ada catatan transaksi atau aktivitas yang tersimpan di buku kas audit.`,
            "",
            `-# ${ui.getEmoji("ui_idea")} *Catatan audit akan otomatis terbentuk saat kamu melakukan aktivitas ekonomi, transfer saldo, atau minigame.*`,
          ].join("\n"),
          footerText: ui.getFooter("core"),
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
        accentColorHex: ui.getColor("primary") || "#8B5CF6",
        authorName: "Naura Audit Ledger",
        title: `${e("coin", "🪙")} 10 Aktivitas & Transaksi Terakhir`,
        description: [
          `Berikut adalah jejak audit aktivitas dan transaksi ekonomi untuk <@${user.id}>:`,
          "",
          logLines.join("\n"),
          "",
          `-# ${e("mod_lock", `${ui.getEmoji("mod_lock") || "🔒"}`)} *Semua transaksi dan perintah dicatat permanen demi keamanan dan transparansi.*`,
        ].join("\n"),
        footerText: ui.getFooter("core"),
      });

      return interaction.editReply({ ...payload, embeds: [] });
    } catch (err) {
      const errPayload = buildErrorContainerV2({
        title: "Gagal Membaca Riwayat",
        errorMessage:
          "Terjadi kendala saat membaca arsip data Naura. Mohon coba beberapa saat lagi ya!",
      });
      return interaction.editReply({ ...errPayload, embeds: [] });
    }
  },
};
