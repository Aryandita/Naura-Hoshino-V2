"use strict";

const { ApplicationCommandType, MessageFlags } = require("discord.js");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../utils/NauraContainerBuilder");
const aiEnsembleRouter = require("../../ai/aiEnsembleRouter");
const aiManager = require("../../managers/aiManager");
const ui = require("../../config/ui");

async function fetchRecentThreadContext(channel, targetMessage) {
  if (!channel || typeof channel.messages?.fetch !== "function") return "";
  try {
    const fetched = await channel.messages
      .fetch(
        targetMessage?.id
          ? { limit: 30, around: targetMessage.id }
          : { limit: 30 },
      )
      .catch(() => null);
    if (!fetched || typeof fetched.values !== "function") return "";
    const lines = [...fetched.values()]
      .filter((m) => m && !m.author?.bot && String(m.content || "").trim())
      .sort((a, b) => (a.createdTimestamp || 0) - (b.createdTimestamp || 0))
      .slice(-30)
      .map((m) => {
        const who = m.member?.displayName || m.author?.username || "User";
        const content = String(m.content)
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 260);
        return `- ${who}: ${content}`;
      });
    return lines.length >= 2 ? lines.join("\n") : "";
  } catch (_) {
    return "";
  }
}

module.exports = {
  name: "🤖 Ringkas AI (TL;DR)",
  type: ApplicationCommandType.Message,
  integration_types: [0, 1],
  contexts: [0, 1, 2],

  async execute(interaction) {
    const targetMessage = interaction.targetMessage;
    const directText = String(targetMessage?.content || "").trim();
    const isShortSingleMessage = !directText || directText.length < 20;

    if (
      isShortSingleMessage &&
      typeof interaction.channel?.messages?.fetch !== "function"
    ) {
      return interaction.reply({
        ...buildErrorContainerV2({
          title: "Teks Terlalu Pendek",
          errorMessage:
            "Pesan minimal harus memiliki 20 karakter agar dapat diringkas oleh AI.",
        }),
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      let prompt;
      let headerLabel;

      if (!isShortSingleMessage) {
        prompt = `Tolong berikan ringkasan poin-poin penting (TL;DR) yang padat, jelas, dan ramah dalam 2-4 poin dari teks berikut:\n\n"${directText.slice(0, 3500)}"`;
        headerLabel = targetMessage?.author?.id
          ? `**Pesan dari:** <@${targetMessage.author.id}>`
          : "**Pesan terpilih**";
      } else {
        const transcript = await fetchRecentThreadContext(
          interaction.channel,
          targetMessage,
        );
        if (!transcript) {
          return interaction.editReply(
            buildErrorContainerV2({
              title: "Teks Terlalu Pendek",
              errorMessage:
                "Pesan minimal harus memiliki 20 karakter dan tidak ada konteks obrolan sekitar yang bisa diringkas.",
            }),
          );
        }
        prompt =
          "Tolong berikan ringkasan poin-poin penting (topik utama, keputusan, dan mention penting bila ada) secara padat dalam 3-5 poin dari potongan obrolan Discord berikut:\n\n" +
          transcript;
        headerLabel = "**Ringkasan Percakapan Channel Terbaru**";
      }

      const taskType = isShortSingleMessage
        ? aiEnsembleRouter.TASK_TYPES.LONG_CONTEXT_DIGEST ||
          aiEnsembleRouter.TASK_TYPES.GENERAL_CHAT
        : aiEnsembleRouter.TASK_TYPES.GENERAL_CHAT;

      let summary = "";
      try {
        const routed = await aiEnsembleRouter.generate({
          taskType,
          prompt,
          userId: interaction.user?.id,
          message: interaction,
        });
        summary = String(routed?.text || "").trim();
      } catch (_) {}

      if (!summary) {
        summary = await aiManager.chat(interaction.user.id, prompt, {
          authorName: interaction.user?.username || "Sahabat",
          isVision: false,
        });
      }

      const container = buildContainerV2({
        title: `${ui.getEmoji("ai_sparkle") || "✨"} Ringkas AI Naura (TL;DR)`,
        description: `${headerLabel}\n\n${String(summary || "").slice(0, 3200)}`,
        color: "#F9A8D4",
        footerText: ui.getFooter("core", interaction.localeLang),
      });

      await interaction.editReply(container);
    } catch (error) {
      await interaction.editReply(
        buildErrorContainerV2({
          title: "Gagal Meringkas",
          errorMessage:
            "AI sedang sibuk atau mengalami gangguan saat meringkas teks.",
        }),
      );
    }
  },
};
