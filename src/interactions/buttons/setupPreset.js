"use strict";

const { MessageFlags } = require("discord.js");
const { invalidateGuildSettings } = require("../../managers/cacheManager");
const GuildSettings = require("../../models/GuildSettings");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../utils/NauraContainerBuilder");
const ui = require("../../config/ui");

function normalizeSettingsObj(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  return { ...raw };
}

module.exports = [
  {
    prefix: "setup_preset_",
    label: "setup-preset",
    async handler(interaction) {
      if (!interaction.member?.permissions?.has("ManageGuild")) {
        return interaction.reply({
          ...buildErrorContainerV2({
            title: "Akses Ditolak",
            errorMessage: `${ui.getEmoji("error") || "❌"} Maaf, hanya Admin server yang bisa menggunakan tombol setup ini.`,
            footerText: ui.getFooter("admin"),
          }),
          flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
        });
      }

      const preset = interaction.customId.split("_")[2];
      const guildId = interaction.guild.id;

      try {
        const [guildData] = await GuildSettings.findOrCreate({
          where: { guildId },
        });

        const settings = normalizeSettingsObj(guildData.settings);
        const features = {
          leveling: false,
          economy: false,
          music: true,
          ...(settings.features && typeof settings.features === "object"
            ? settings.features
            : {}),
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
        } else {
          features.leveling = false;
          features.economy = false;
          features.music = true;
          description =
            "Hanya fitur Musik inti yang aktif agar server tetap rapi dan tidak berisik.";
        }

        guildData.settings = { ...settings, features };
        if (typeof guildData.changed === "function") {
          guildData.changed("settings", true);
        }
        await guildData.save({ fields: ["settings"] });
        await invalidateGuildSettings(guildId).catch(() => {});

        const container = buildContainerV2({
          title: `${ui.getEmoji("ui_check") || "✅"} Preset ${String(preset || "minimal").toUpperCase()} Berhasil Diterapkan!`,
          description: `${description}\n\nTerima kasih! Naura sudah menyesuaikan fitur server sesuai pilihan kakak:\n\n**Status Fitur:**\n- ${ui.getEmoji("ui_glow_star") || "⭐"} Leveling: **${features.leveling ? "ON" : "OFF"}**\n- ${ui.getEmoji("rpg_moneybag") || "💰"} Ekonomi: **${features.economy ? "ON" : "OFF"}**\n- ${ui.getEmoji("naura_chirping") || "🎵"} Musik: **${features.music ? "ON" : "OFF"}**\n\nUntuk pengaturan lebih detail, kakak bisa gunakan \`/setup\`.`,
          color: "#10B981",
          footerText: ui.getFooter("admin"),
        });

        return interaction.update(container);
      } catch (error) {
        return interaction.reply({
          ...buildErrorContainerV2({
            title: "Gagal Menyimpan Preset",
            errorMessage: `${ui.getEmoji("error") || "❌"} Terjadi kesalahan saat menyimpan pengaturan preset.`,
            footerText: ui.getFooter("admin"),
          }),
          flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
        });
      }
    },
  },
  {
    prefix: "setup_lang_",
    label: "setup-lang",
    async handler(interaction) {
      if (!interaction.member?.permissions?.has("ManageGuild")) {
        return interaction.reply({
          ...buildErrorContainerV2({
            title: "Akses Ditolak",
            errorMessage: `${ui.getEmoji("error") || "❌"} Maaf, hanya Admin server yang bisa mengubah bahasa default server.`,
            footerText: ui.getFooter("admin"),
          }),
          flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
        });
      }

      const rawLang = String(interaction.customId.split("_")[2] || "id")
        .toLowerCase()
        .trim();
      const targetLang = rawLang === "en" ? "en" : "id";
      const guildId = interaction.guild.id;

      try {
        const [guildData] = await GuildSettings.findOrCreate({
          where: { guildId },
        });
        const settings = normalizeSettingsObj(guildData.settings);
        guildData.settings = { ...settings, language: targetLang };
        if (typeof guildData.changed === "function") {
          guildData.changed("settings", true);
        }
        await guildData.save({ fields: ["settings"] });
        await invalidateGuildSettings(guildId).catch(() => {});

        const isEn = targetLang === "en";
        const container = buildContainerV2({
          title: `${ui.getEmoji("ui_check") || "✅"} ${isEn ? "Server Language Updated" : "Bahasa Server Diperbarui"}`,
          description: isEn
            ? "Naura's default language for this server is now set to **English (`en`)**."
            : "Bahasa default Naura untuk server ini kini disetel ke **Bahasa Indonesia (`id`)**.",
          color: "#10B981",
          footerText: ui.getFooter("admin"),
        });

        return interaction.reply({
          ...container,
          flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
        });
      } catch (error) {
        return interaction.reply({
          ...buildErrorContainerV2({
            title: "Gagal Mengubah Bahasa",
            errorMessage: `${ui.getEmoji("error") || "❌"} Terjadi kesalahan saat menyimpan bahasa server.`,
            footerText: ui.getFooter("admin"),
          }),
          flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
        });
      }
    },
  },
];
