"use strict";

const { ApplicationCommandType, MessageFlags } = require("discord.js");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../utils/NauraContainerBuilder");
const aiEnsembleRouter = require("../../ai/aiEnsembleRouter");
const aiManager = require("../../managers/aiManager");
const ui = require("../../config/ui");

function extractTargetMessageText(targetMessage) {
  const direct = String(targetMessage?.content || "").trim();
  if (direct) return direct;
  const embeds = Array.isArray(targetMessage?.embeds)
    ? targetMessage.embeds
    : [];
  for (const emb of embeds) {
    const parts = [emb?.title, emb?.description].filter(
      (s) => typeof s === "string" && s.trim().length > 0,
    );
    if (parts.length > 0) return parts.join("\n").trim();
  }
  return "";
}

module.exports = {
  name: "💬 Tanya Naura AI",
  type: ApplicationCommandType.Message,
  integration_types: [0, 1],
  contexts: [0, 1, 2],

  async execute(interaction) {
    const targetMessage = interaction.targetMessage;
    const rawText = extractTargetMessageText(targetMessage);

    if (!rawText) {
      return interaction.reply({
        ...buildErrorContainerV2({
          title: "Pesan Kosong",
          errorMessage:
            "Pesan ini tidak berisi teks yang bisa ditanyakan ke Naura.",
        }),
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      const targetAuthor = targetMessage?.author?.id
        ? `<@${targetMessage.author.id}>`
        : "pengguna";
      const displayName =
        interaction.member?.displayName ||
        interaction.user?.globalName ||
        interaction.user?.username ||
        "Sahabat";

      const prompt =
        `Pengguna (${displayName}) menanyakan maksud atau tanggapan atas pesan berikut ini:\n\n` +
        `"${rawText.slice(0, 1800)}"\n\n` +
        "Berikan penjelasan atau jawaban yang hangat, jelas, dan membantu dalam bahasa yang sesuai.";

      let answer = "";
      try {
        const routed = await aiEnsembleRouter.generate({
          taskType: aiEnsembleRouter.TASK_TYPES.GENERAL_CHAT,
          prompt,
          userId: interaction.user?.id,
          message: interaction,
        });
        answer = String(routed?.text || "").trim();
      } catch (_) {}

      if (!answer) {
        answer = await aiManager.chat(interaction.user.id, prompt, {
          authorName: displayName,
          isVision: false,
        });
      }

      const container = buildContainerV2({
        title: `${ui.getEmoji("ai_sparkle") || "✨"} Tanggapan Naura AI`,
        description: `**Konteks pesan dari ${targetAuthor}:**\n> ${rawText.slice(0, 300)}${rawText.length > 300 ? "..." : ""}\n\n${String(answer || "").slice(0, 3200)}`,
        color: "#F9A8D4",
        footerText: ui.getFooter("core", interaction.localeLang),
      });

      await interaction.editReply(container);
    } catch (error) {
      await interaction.editReply(
        buildErrorContainerV2({
          title: "Gagal Memproses Pertanyaan",
          errorMessage:
            "AI sedang sibuk atau mengalami gangguan sementara. Silakan coba lagi sebentar.",
        }),
      );
    }
  },
};
