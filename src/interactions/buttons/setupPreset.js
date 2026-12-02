"use strict";

const { MessageFlags } = require("discord.js");
const { invalidateGuildSettings } = require("../../managers/cacheManager");
const GuildSettings = require("../../models/GuildSettings");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const ui = require("../../config/ui");

module.exports = [
  {
    prefix: "setup_preset_",
    label: "setup-preset",
    async handler(interaction) {
      // Hanya administrator (atau orang yg memiliki manage guild) yang bisa mengatur
      if (!interaction.member.permissions.has("ManageGuild")) {
        return interaction.reply({
          content:
            `${ui.getEmoji("ui_cross")} Maaf, hanya Admin server yang bisa menggunakan tombol setup ini.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const preset = interaction.customId.split("_")[2];
      const guildId = interaction.guild.id;

      try {
        const [guildData] = await GuildSettings.findOrCreate({
          where: { guildId },
        });

        // Setel fitur default berdasarkan preset
        const features = guildData.settings.features || {
          leveling: false,
          economy: false,
          music: true,
        };

        let description = "";

        if (preset === "community") {
          features.leveling = true;
          features.economy = true;
          features.music = true;
          description =
            "Semua fitur sosial (Leveling, Economy, Music) telah diaktifkan!";
        } else if (preset === "gaming") {
          features.leveling = true;
          features.economy = false;
          features.music = true;
          description =
            "Fitur Leveling dan Musik telah diaktifkan untuk pengalaman gaming yang asyik!";
        } else if (preset === "minimal") {
          features.leveling = false;
          features.economy = false;
          features.music = true;
          description =
            "Hanya fitur Musik inti yang aktif agar server tetap rapi dan tidak berisik.";
        }

        guildData.settings.features = features;
        guildData.changed("settings", true);
        await guildData.save({ fields: ["settings"] });
        invalidateGuildSettings(guildId);

        // Render container hasil
        const container = buildContainerV2({
          title: `${ui.getEmoji("ui_check")} Preset ${preset.toUpperCase()} Berhasil Diterapkan!`,
          description: `${description}\n\nTerima kasih! Naura sudah menyesuaikan fitur server sesuai pilihan kakak:\n\n**Status Fitur:**\n- ${ui.getEmoji("ui_glow_star")} Leveling: **${features.leveling ? "ON" : "OFF"}**\n- ${ui.getEmoji("rpg_moneybag")} Ekonomi: **${features.economy ? "ON" : "OFF"}**\n- ${ui.getEmoji("naura_chirping")} Musik: **${features.music ? "ON" : "OFF"}**\n\nUntuk pengaturan lebih detail, kakak bisa gunakan \`/setup\`.`,
          color: "#10B981",
          footerText: ui.getFooter("admin"),
        });

        return interaction.update(container);
      } catch (error) {
        return interaction.reply({
          content: `${ui.getEmoji("ui_cross")} Terjadi kesalahan saat menyimpan pengaturan preset.`,
          flags: MessageFlags.Ephemeral,
        });
      }
    },
  },
];
