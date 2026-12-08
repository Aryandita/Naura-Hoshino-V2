"use strict";

const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require("discord.js");
const designTokens = require("../../../src/config/tokens/designTokens");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const ui = require("../../../src/config/ui");
const cacheManager = require("../../../src/managers/cacheManager");
const currencyHelper = require("../../../src/survival/engines/currency");
const {
  safeParseInventory,
} = require("../../../src/survival/engines/inventoryHelper");
const {
  renderOnboardingPrompt,
} = require("../../../src/survival/engines/playerOnboardingEngine");
const {
  inspectPlayerProgression,
} = require("../../../src/survival/helpers/playerProgression");
const { logger } = require("../../../src/managers/logger");

module.exports = {
  async execute(interaction) {
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply().catch(() => {});
    }

    const user = interaction.user;
    const userId = user.id;

    try {
      // 1. Verifikasi registrasi pemain
      const profile = await cacheManager.getUserProfile(userId);
      const inv = safeParseInventory(profile?.inventory);
      const hasStarted = inv.some(
        (item) => item && item.id === "survival_started",
      );

      if (!hasStarted) {
        const lang =
          typeof interaction.fetchLang === "function"
            ? await interaction.fetchLang()
            : interaction.localeLang || "id";
        const onboardingPayload = renderOnboardingPrompt(user, lang);
        return interaction.editReply(onboardingPayload);
      }

      // 2. Ambil data survival, progres, & vitals
      const survival = (await cacheManager.getUserSurvival(userId)) || {};
      const prog = inspectPlayerProgression(survival, profile);
      const hp = Math.max(
        0,
        Math.min(100, survival.hp ?? survival.health ?? 100),
      );
      const stamina = Math.max(
        0,
        Math.min(100, survival.stamina ?? survival.energy ?? 100),
      );
      const hunger = Math.max(0, Math.min(100, survival.hunger ?? 100));
      const thirst = Math.max(0, Math.min(100, survival.thirst ?? 100));
      const holders = { profile, survival };
      const scBal = currencyHelper.balanceOf(currencyHelper.FRAGMENT, holders);
      const pdBal = currencyHelper.balanceOf(currencyHelper.COIN, holders);
      const vbBal = currencyHelper.balanceOf(currencyHelper.COUPON, holders);

      // 3. Bangun tombol navigasi interaktif sesuai lokasi & progres
      const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`survival_act_inventory:${userId}`)
          .setLabel("Inventaris")
          .setStyle(ButtonStyle.Primary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("rpg_backpack"))),
        new ButtonBuilder()
          .setCustomId(`survival_act_mine:${userId}`)
          .setLabel("Tambang")
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("mc_pickaxe") || "⛏️")),
        new ButtonBuilder()
          .setCustomId(`survival_act_chop:${userId}`)
          .setLabel("Tebang")
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("rpg_axe"))),
        new ButtonBuilder()
          .setCustomId(`survival_act_fish:${userId}`)
          .setLabel("Mancing")
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("rpg_fishing_net"))),
        new ButtonBuilder()
          .setCustomId(`survival_act_roam:${userId}`)
          .setLabel("Jelajah")
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("edu_map") || "🗺️")),
      );

      const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`survival_act_dungeon:${userId}`)
          .setLabel("Dungeon")
          .setStyle(ButtonStyle.Danger)
          .setEmoji(ui.parseEmoji(ui.getEmoji("arcade_duel") || "⚔️")),
        new ButtonBuilder()
          .setCustomId(
            `survival_act_${prog.isVillage ? "market" : "shop"}:${userId}`,
          )
          .setLabel("Toko")
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("eco_shop") || "🏪")),
        new ButtonBuilder()
          .setCustomId(`survival_act_craft:${userId}`)
          .setLabel("Tempa & Craft")
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("rpg_forge"))),
        new ButtonBuilder()
          .setCustomId(`survival_act_dailyquest:${userId}`)
          .setLabel("Quest")
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("rpg_scroll"))),
        new ButtonBuilder()
          .setCustomId(`survival_act_info:${userId}`)
          .setLabel("Status Lengkap")
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("ui_poll"))),
      );

      const survivalBanner = ui.getBanner("survival");
      const files = survivalBanner
        ? [
            new AttachmentBuilder(survivalBanner, {
              name: "banner_survival.png",
            }),
          ]
        : [];

      const payload = buildContainerV2({
        accentColorHex: designTokens.PILLARS.THEME_SURVIVAL.colors.vitals.hex,
        authorName: "Naura Wilds • Pusat Petualangan",
        title: `${ui.getEmoji("rpg_fiber")} Command Center Survival: ${user.username}`,
        iconURL: user.displayAvatarURL(),
        expression: "Cheers",
        description:
          `Selamat datang di **Naura Wilds**, Kak **${user.displayName || user.username}**! ${ui.getEmoji("ai_sparkle") || "✨"}\n` +
          `Pilih langsung aktivitas petualanganmu melalui tombol di bawah.\n\n` +
          `${prog.statusBannerLine}\n` +
          `${ui.getEmoji("health") || "❤️"} **HP**: \`${hp}/100\` • ${ui.getEmoji("ai_vip_fast")} **Stamina**: \`${stamina}/100\` • ${ui.getEmoji("hunger") || "🍖"} **Lapar**: \`${hunger}/100\` • ${ui.getEmoji("rpg_droplet")} **Haus**: \`${thirst}/100\`\n` +
          `${currencyHelper.emojiOf(currencyHelper.FRAGMENT)} \`${scBal.toLocaleString("id-ID")} SC\` • ${currencyHelper.emojiOf(currencyHelper.COIN)} \`${pdBal.toLocaleString("id-ID")} PD\` • ${currencyHelper.emojiOf(currencyHelper.COUPON)} \`${vbBal.toLocaleString("id-ID")} VB\`\n\n` +
          `*${prog.nextMilestoneHint}*`,
        bannerAttachmentName: survivalBanner
          ? "banner_survival.png"
          : undefined,
        files,
        buttonsRow: [row1, row2],
        footerCategory: "survival",
        footerText: survivalUI.getFooter(),
      });

      return await interaction.editReply(payload);
    } catch (err) {
      logger.error("[Survival Hub] Error rendering hub:", err);
      const errPayload = survivalUI.buildErrorContainer(
        "Gagal Membuka Command Center",
        "Maaf, Naura mengalami kendala saat memuat menu utama. Coba lagi dalam beberapa saat ya!",
      );
      return interaction.editReply(errPayload);
    }
  },
};
