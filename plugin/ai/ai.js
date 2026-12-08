"use strict";

/**
 * 🤖 AI Command Router - Naura AI Suite - Naura Hoshino V2
 * ---------------------------------------------------------
 * Main router for Naura's artificial intelligence features.
 * Provides hub menu for AI capabilities and direct chat access.
 *
 * Features:
 * - Interactive hub menu with quick buttons and dropdown
 * - Direct chat via optional message parameter
 * - Premium user detection for feature gating
 * - Multiple AI subcommands: chat, story, voice, vision, sensei, mystery, persona
 *
 * Subcommands:
 * - /ai <pesan>           : Direct chat with Naura AI
 * - /ai (no args)         : Open AI hub menu
 * - /ai chat              : Dialog conversation
 * - /ai story             : Story Mode RPG adventure
 * - /ai voice             : Voice companion & DJ
 * - /ai vision            : Image analysis
 * - /ai sensei            : Bot tutor & guide
 * - /ai mystery           : Detective mystery game
 * - /ai persona           : Persona customization
 *
 * @module plugin/ai/ai
 */

const {
  SlashCommandBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require("discord.js");
const cacheManager = require("../../src/managers/cacheManager");
const ui = require("../../src/config/ui");
const chat = require("./subcommands/chat");

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Check if user has active premium status.
 * @param {object} profile - User profile object
 * @returns {boolean} True if premium is active
 */
function isPremium(profile) {
  return Boolean(
    profile.isPremium &&
    profile.premiumUntil &&
    new Date(profile.premiumUntil) > new Date(),
  );
}

// ============================================================================
// COMMAND DEFINITION
// ============================================================================

module.exports = {
  data: new SlashCommandBuilder()
    .setName("ai")
    .setDescription(
      "🤖 Pusat Kecerdasan Buatan Naura: chat, story RPG, voice DJ dan asisten pintar",
    )
    .addStringOption((opt) =>
      opt
        .setName("pesan")
        .setDescription("Tanyakan apa saja langsung ke Naura AI (opsional)")
        .setRequired(false),
    ),

  // ============================================================================
  // COMMAND EXECUTION
  // ============================================================================

  /**
   * Execute AI command.
   * Shows hub menu or handles direct chat message.
   * @param {object} interaction - Discord interaction
   * @param {object} client - Discord client
   * @returns {Promise<void>}
   */
  async execute(interaction, client) {
    const directMessage = interaction.options
      ? interaction.options.getString("pesan")
      : null;

    // Handle direct chat message
    if (directMessage) {
      await interaction.deferReply();

      // Create mock interaction with overridden options
      const mockInteraction = new Proxy(interaction, {
        get(target, prop) {
          if (prop === "options") {
            return {
              getString: () => directMessage,
              getAttachment: () => null,
            };
          }
          const val = target[prop];
          return typeof val === "function" ? val.bind(target) : val;
        },
      });

      const profile = await cacheManager.getUserProfile(interaction.user.id);
      return chat(mockInteraction, {
        profile,
        isPremiumUser: isPremium(profile),
      });
    }

    // Show AI hub menu
    const {
      buildInteractiveHubPayload,
    } = require("../../src/utils/hubMenuHelper");
    const aiBanner = ui.getBanner("ai");
    const files = aiBanner
      ? [new AttachmentBuilder(aiBanner, { name: "banner_ai.png" })]
      : [];
    const payload = buildInteractiveHubPayload({
      title: `${ui.getEmoji("ai_robot")} Naura Artificial Intelligence Suite`,
      authorName: "Naura Intelligent Core",
      description: [
        `Hai! Aku **Naura Hoshino**, asisten AI pribadimu di Discord! ${ui.getEmoji("ai_sparkle") || "✨"}`,
        "Pilih fitur kecerdasan buatan yang ingin kamu gunakan:",
        "Ngobrol santai, bertualang di Story Mode RPG, berbincang di Voice Channel, atau minta bantuan belajar bersama Naura Sensei!",
        "",
        `${ui.getEmoji("ui_idea")} *Pilih salah satu tombol cepat di bawah atau buka menu dropdown untuk melihat semua kapabilitas AI.*`,
      ].join("\n"),
      accentColorHex: "#38BDF8",
      bannerAttachmentName: aiBanner ? "banner_ai.png" : undefined,
      files,
      footerCategory: "ai",
      quickButtons: [
        {
          id: "chat",
          label: "Ngobrol AI",
          emoji: ui.parseEmoji(ui.getEmoji("npc_talk") || "💬"),
          style: ButtonStyle.Primary,
        },
        {
          id: "story",
          label: "Story Mode RPG",
          emoji: ui.parseEmoji(ui.getEmoji("edu_word") || "📖"),
          style: ButtonStyle.Success,
        },
        {
          id: "voice",
          label: "Voice Companion",
          emoji: ui.parseEmoji(ui.getEmoji("ai_voice") || "🎙️"),
          style: ButtonStyle.Secondary,
        },
      ],
      selectOptions: [
        {
          value: "chat",
          label: "Dialog Percakapan AI",
          emoji: ui.parseEmoji(ui.getEmoji("npc_talk") || "💬"),
          description:
            "Tanya jawab cerdas, diskusi santai, dan bantuan kreatif",
        },
        {
          value: "story",
          label: "Story Mode RPG",
          emoji: ui.parseEmoji(ui.getEmoji("edu_word") || "📖"),
          description:
            "Petualangan RPG naratif interaktif bersama AI Dungeon Master",
        },
        {
          value: "voice",
          label: "Voice Companion dan DJ",
          emoji: ui.parseEmoji(ui.getEmoji("ai_voice") || "🎙️"),
          description: "Bercakap dengan suara asli Naura di Voice Channel",
        },
        {
          value: "vision",
          label: "Analisis Gambar Multimodal",
          emoji: ui.parseEmoji(ui.getEmoji("ai_vision") || "👁️"),
          description: "Pahami konteks foto, screenshot, dan diagram visual",
        },
        {
          value: "sensei",
          label: "Naura Sensei",
          emoji: ui.parseEmoji(ui.getEmoji("edu_grad") || "🎓"),
          description: "Tutor dan pemandu sistem bot serta pembelajaran",
        },
        {
          value: "mystery",
          label: "Detektif Misteri AI",
          emoji: ui.parseEmoji(ui.getEmoji("eco_heist") || "🕵️"),
          description: "Game deduksi sosial dan pemecahan kasus pembunuhan",
        },
        {
          value: "persona",
          label: "Pengaturan Persona",
          emoji: ui.parseEmoji(ui.getEmoji("ui_mask") || "🎭"),
          description: "Kustomisasi gaya bicara dan sifat unik Naura AI",
        },
      ],
      category: "ai",
      userId: interaction.user.id,
      lang: interaction.localeLang,
    });

    return interaction.reply(payload);
  },
};
