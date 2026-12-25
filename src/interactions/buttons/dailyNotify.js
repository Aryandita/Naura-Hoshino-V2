"use strict";
const { MessageFlags } = require("discord.js");
const cacheManager = require("../../managers/cacheManager");
const notificationCenter = require("../../services/notificationCenter");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const ui = require("../../config/ui");

module.exports = [
  {
    prefix: "daily_notify_off_",
    label: "daily-notify-off",
    onError: "Terjadi kesalahan saat mematikan notifikasi.",
    async handler(interaction) {
      const targetUserId = interaction.customId.split("_")[3];

      if (interaction.user.id !== targetUserId) {
        return interaction.reply({
          ...buildContainerV2({
            accentColorHex: "#EF4444",
            title: `${ui.getEmoji("ui_cross")} Akses Ditolak`,
            description: "Tombol ini bukan untukmu.",
            footerText: ui.getFooter("utility"),
          }),
          flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
        });
      }

      await cacheManager.updateUserProfile(targetUserId, "dailyNotify", false);
      await notificationCenter
        .setUserPreference(targetUserId, "daily_streak", false)
        .catch(() => null);

      return interaction.reply({
        ...buildContainerV2({
          accentColorHex: "#10B981",
          title: `${ui.getEmoji("bell")} Notifikasi Daily Dimatikan`,
          description:
            "Pengingat Daily Reminder telah dinonaktifkan. Kamu bisa mengaktifkannya kembali kapan saja melalui `/notifications`.",
          footerText: ui.getFooter("utility"),
        }),
        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
      });
    },
  },
];
