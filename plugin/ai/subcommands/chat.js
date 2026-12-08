"use strict";

/**
 * 💬 AI Chat Subcommand - Naura AI Conversation - Naura Hoshino V2
 * -----------------------------------------------------------------
 * Handles AI chat interactions via AI Ensemble Router (OpenRouter primary, Gemini & Groq fallback).
 * Supports document attachments, AI memory context, and custom personas.
 *
 * Features:
 * - OpenRouter-primary ensemble routing with Gemini & Groq fallback
 * - Document attachment parsing (PDF, text, etc.)
 * - AI Memory context injection (user preferences, facts)
 * - Server-specific custom persona support
 * - Automatic memory extraction in background
 * - Function calling support via tools
 *
 * @module plugin/ai/subcommands/chat
 */

const aiEnsembleRouter = require("../../../src/ai/aiEnsembleRouter");
const env = require("../../../src/config/env");
const { tools } = require("../../../src/ai/functionDispatcher");
const AIMemory = require("../../../src/ai/aiMemory");
const ui = require("../../../src/config/ui");
const GuildSettings = require("../../../src/models/GuildSettings");
const languageManager = require("../../../src/managers/languageManager");
const { logger } = require("../../../src/managers/logger");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Get emoji by name with fallback.
 * @param {string} name - Emoji key
 * @param {string} fallback - Fallback emoji
 * @returns {string} Resolved emoji
 */
function e(name, fallback) {
  return ui.getEmoji(name) || fallback;
}

/**
 * Build system instruction with user memory and server settings.
 * Combines base persona, user context, and server-specific customization.
 * @param {string} guildId - Guild ID for server settings
 * @param {string} userId - User ID for memory context
 * @param {string} username - Username for personalization
 * @returns {Promise<string>} Complete system instruction
 */
async function buildInstruction(guildId, userId, username) {
  let instruction =
    "Kamu adalah Naura Hoshino, gadis asisten virtual yang ceria, perhatian, suportif, dan murah senyum. " +
    "Bicaralah langsung kepada pengguna dengan hangat dan akrab, seperti sahabat dekat yang senang membantu. " +
    'Sebut dirimu "Naura", bukan "saya". Jika kamu menggunakan tools/function call untuk mengambil data, sampaikan hasilnya dengan gaya bahasa yang natural, santai, dan ramah.';

  // Add username context
  if (username) {
    instruction += ` Kamu saat ini sedang berbicara dengan ${username}.`;
  }

  // Inject AI Memory Context (nickname, music preferences, facts)
  if (userId) {
    try {
      const memoryContext = await AIMemory.getMemoryContext(userId);
      if (memoryContext) {
        instruction += `\n${memoryContext}`;
      }
    } catch (memErr) {
      logger.warn("[AI Chat] Failed to load AIMemory:", memErr.message);
    }
  }

  // Server-specific settings
  try {
    const [row] = await GuildSettings.findOrCreate({
      where: { guildId: guildId || "DM" },
    });
    const settings = row.settings || {};

    if (settings.ai?.customPersona) {
      instruction += ` Sifat khusus di server ini: ${settings.ai.customPersona}`;
    }
    if (settings.ai?.serverKnowledge) {
      instruction += ` Hal khusus yang perlu kamu tahu tentang server ini: ${settings.ai.serverKnowledge}`;
    }
  } catch (err) {
    logger.error(
      "[chat:buildInstruction] Database operation failed: " +
        (err?.message || err),
      err,
    );
  }

  return instruction;
}

// ============================================================================
// MAIN HANDLER
// ============================================================================

/**
 * Execute AI chat subcommand.
 * Processes user message with optional document attachment and returns AI response.
 * @param {object} interaction - Discord interaction
 * @param {object} [options] - Optional resolved user context
 * @param {object} [options.profile] - Cached user profile
 * @param {boolean} [options.isPremiumUser] - Pre-resolved premium status
 * @returns {Promise<void>}
 */
module.exports = async function chat(interaction, options = {}) {
  // Extract user input
  const basePrompt =
    interaction.options.getString("pesan") ||
    interaction.options.getString("prompt") ||
    "";
  const attachment = interaction.options.getAttachment
    ? interaction.options.getAttachment("lampiran")
    : null;
  let documentContext = "";

  // Parse document attachment if provided
  if (attachment) {
    try {
      const { parseDocument } = require("../../../src/ai/documentParser");
      const parsed = await parseDocument(attachment.url, {
        fileName: attachment.name,
      });
      const snippet = (parsed.text || "").slice(0, 4000);
      documentContext = `\n\n--- LAMPIRAN DOKUMEN (${attachment.name}) ---\n${snippet}\n--- AKHIR LAMPIRAN ---`;
    } catch (docErr) {
      documentContext = `\n\n[Gagal membaca lampiran ${attachment.name}: ${docErr.message}]`;
    }
  }

  // Build complete prompt with document context
  const prompt = `${basePrompt}${documentContext}`;
  const userId = interaction.user.id;
  const username = interaction.user.username;
  const isOwner =
    Array.isArray(env.OWNER_IDS) && env.OWNER_IDS.includes(String(userId));
  const resolvedIsPremium =
    typeof options.isPremiumUser === "boolean"
      ? Boolean(options.isPremiumUser || isOwner)
      : isOwner
        ? true
        : null;
  const userTier = isOwner
    ? "owner"
    : resolvedIsPremium === true
      ? options.profile?.premium_tier || "premium"
      : resolvedIsPremium === false
        ? "free"
        : null;
  const userLang = await languageManager
    .resolve(interaction)
    .catch(() => languageManager.default);

  // Build system instruction with memory and server settings
  const systemInstruction = await buildInstruction(
    interaction.guildId,
    userId,
    username,
  );

  // Create message proxy for function calling context
  const messageProxy = {
    author: interaction.user,
    user: interaction.user,
    member: interaction.member,
    guild: interaction.guild,
    channel: interaction.channel,
    client: interaction.client,
    locale: userLang,
  };

  // Generate AI response
  let replyText;
  try {
    const aiResult = await aiEnsembleRouter.generate({
      taskType: aiEnsembleRouter.TASK_TYPES.GENERAL_CHAT,
      prompt,
      systemInstruction,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: tools }],
      },
      message: messageProxy,
      userId,
      userTier,
      isPremium: resolvedIsPremium,
      lang: userLang,
    });

    if (aiResult && aiResult.fallbackQuotaExhausted) {
      return interaction.editReply(
        buildErrorContainerV2({
          title: `${e("clock", "⏱️")} Kuota Fallback AI Tercapai`,
          description: aiResult.text,
          footerText: ui.getFooter("ai"),
        }),
      );
    }

    if (
      !aiResult ||
      aiResult.provider === "fallback" ||
      !aiResult.text ||
      aiResult.text === "ai_fallback"
    ) {
      replyText =
        "Maaf yaa, pikiran Naura lagi tersendat sedikit. Coba tanya lagi sebentar lagi, ya?";
    } else {
      replyText = aiResult.text;

      // Run automatic memory extraction in background (non-blocking)
      AIMemory.extractAndSave(userId, prompt, replyText).catch((err) => {
        logger.warn(
          "[AI Chat] Background memory extraction error:",
          err.message,
        );
      });
    }
  } catch (error) {
    logger.error("[AI Chat] Ensemble router failed to respond:", error);
    replyText =
      "Maaf yaa, pikiran Naura lagi tersendat sedikit. Coba tanya lagi sebentar lagi, ya?";
  }

  // Build and send response
  const payload = buildContainerV2({
    accentColorHex: ui.getColor("primary") || "#FFB6C1",
    authorName: "Naura AI Chat",
    title: `${e("happy", "💬")} Naura menjawab`,
    iconURL: interaction.client.user.displayAvatarURL(),
    description: `**Kamu bertanya:**\n${prompt}\n\n**Naura:**\n${replyText}`,
    footerText: `Naura Intelligent System • Diminta oleh ${interaction.user.displayName || interaction.user.username}`,
  });

  return interaction.editReply(payload);
};
