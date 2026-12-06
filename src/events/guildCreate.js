"use strict";

const {
  Events,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require("discord.js");
const fs = require("fs");
const path = require("path");
const { buildContainerV2 } = require("../utils/NauraContainerBuilder");
const { logger } = require("../managers/logger");
const ui = require("../config/ui");
const env = require("../config/env");

const PRIMARY_BANNER_PATH = path.join(
  process.cwd(),
  "assets",
  "naura_gallery",
  "Girl_wearing_school_uniform_glasses_202607251632.jpeg",
);
const FALLBACK_BANNER_PATH = path.join(
  process.cwd(),
  "assets",
  "general",
  "banner_sakura.jpeg",
);

function resolveOnboardingBanner() {
  if (fs.existsSync(PRIMARY_BANNER_PATH)) {
    return {
      path: PRIMARY_BANNER_PATH,
      name: "naura_onboarding.jpeg",
    };
  }
  if (fs.existsSync(FALLBACK_BANNER_PATH)) {
    return {
      path: FALLBACK_BANNER_PATH,
      name: "naura_onboarding.jpeg",
    };
  }
  return null;
}

module.exports = {
  name: Events.GuildCreate,
  resolveOnboardingBanner,
  async execute(guild, client) {
    logger.info(
      `[GUILD JOIN] Joined ${guild.name} (${guild.id}). Members: ${guild.memberCount}`,
    );

    try {
      const me = guild.members?.me;
      const canSendIn = (c) =>
        Boolean(
          c &&
          typeof c.isTextBased === "function" &&
          c.isTextBased() &&
          (!me || c.permissionsFor(me)?.has("SendMessages")),
        );

      const channel = canSendIn(guild.systemChannel)
        ? guild.systemChannel
        : guild.channels?.cache?.find(canSendIn);

      if (!channel) return;

      const presetRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("setup_preset_community")
          .setLabel("Preset Komunitas")
          .setEmoji(ui.parseEmoji(ui.getEmoji("member")) || { name: "👥" })
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("setup_preset_gaming")
          .setLabel("Preset Gaming")
          .setEmoji(ui.parseEmoji(ui.getEmoji("arcade")) || { name: "🎮" })
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId("setup_preset_minimal")
          .setLabel("Preset Minimalis")
          .setEmoji(ui.parseEmoji(ui.getEmoji("leaf")) || { name: "🍃" })
          .setStyle(ButtonStyle.Success),
      );

      const quickActionRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("setup_lang_id")
          .setLabel("Bahasa Indonesia")
          .setEmoji({ name: "🇮🇩" })
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("setup_lang_en")
          .setLabel("English")
          .setEmoji({ name: "🇬🇧" })
          .setStyle(ButtonStyle.Secondary),
      );

      if (
        env.DASHBOARD_ORIGIN &&
        /^https?:\/\//i.test(String(env.DASHBOARD_ORIGIN).trim())
      ) {
        quickActionRow.addComponents(
          new ButtonBuilder()
            .setLabel("Web Dashboard")
            .setURL(String(env.DASHBOARD_ORIGIN).trim())
            .setStyle(ButtonStyle.Link),
        );
      }

      const bannerInfo = resolveOnboardingBanner();
      const files = bannerInfo
        ? [new AttachmentBuilder(bannerInfo.path, { name: bannerInfo.name })]
        : [];

      const container = buildContainerV2({
        title: `${ui.getEmoji("sparkles") || "✨"} Terima Kasih Telah Mengundang Naura!`,
        description: `Halo semuanya! Namaku **Naura Hoshino** (≧▽≦)\n\nTerima kasih ya sudah memberikan Naura tempat di server **${guild.name}**. Naura siap membantu kakak mengatur server ini menjadi jauh lebih seru dan rapi!\n\nUntuk memulai, silakan pilih **Preset Setup Cepat** atau **Bahasa Server** di bawah ini agar Naura bisa menyesuaikan fitur dengan kebutuhan server kakak.`,
        color: "#FFB6C1",
        buttonsRow: [presetRow, quickActionRow],
        bannerAttachmentName: bannerInfo ? bannerInfo.name : undefined,
        files,
        footerText: ui.getFooter("core"),
      });

      await channel.send(container);
    } catch (error) {
      logger.error(
        `[GUILD CREATE] Error sending onboarding wizard: ${error.message}`,
      );
    }
  },
};
