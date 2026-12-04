"use strict";

const { MessageFlags } = require("discord.js");
const cacheManager = require("../../managers/cacheManager");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const ui = require("../../config/ui");

const PALETTE_NAMES = {
  neon_pink: `${ui.getEmoji("life_sakura")} Cyber Neon Pink`,
  cyber_blue: `${ui.getEmoji("rpg_wave")} Stellar Cyber Blue`,
  emerald_nature: `${ui.getEmoji("rpg_fiber")} Naura Wilds Emerald`,
  sunset_gold: `${ui.getEmoji("ui_glow_star")} Cosmic Solar Gold`,
  dark_obsidian: "🌑 Midnight Obsidian",
};

module.exports = [
  {
    id: "sel_profile_theme",
    label: "profile-theme-select",
    onError: "Gagal memperbarui tema profil.",
    async handler(interaction) {
      const selectedPalette = interaction.values[0];
      const userId = interaction.user.id;

      await cacheManager.mutateUserProfileJson(
        userId,
        "activeBanners",
        (raw) => {
          const banners =
            typeof raw === "string"
              ? JSON.parse(raw || "{}")
              : { ...(raw || {}) };
          banners.profile_theme = selectedPalette;
          return banners;
        },
      );

      cacheManager.smartInvalidateUserCanvas(userId);

      const themeName = PALETTE_NAMES[selectedPalette] || selectedPalette;

      const payload = buildContainerV2({
        accentColorHex: ui.getColor("primary") || "#FFB6C1",
        authorName: "Naura Profile Studio",
        title: `${ui.getEmoji("ui_palette")} Tema Kartu Profil Diperbarui!`,
        description: [
          `Palet warna kartu profil kamu berhasil diubah ke: **${themeName}**!`,
          "",
          "Gunakan `/profile view` untuk melihat tampilan baru kartu profil Canvas kamu.",
        ].join("\n"),
        footerText: ui.getFooter("utility"),
      });

      return interaction.reply({
        ...payload,
        flags: MessageFlags.Ephemeral,
      });
    },
  },
];
