"use strict";
const { MessageFlags } = require("discord.js");

const redisManager = require("../../managers/redisManager");
const currency = require("../../survival/engines/currency");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const { withDistributedLock } = require("../../utils/redisLockHelper");
const ui = require("../../config/ui");

module.exports = [
  {
    id: "arcade_daily",
    label: "arcade-daily",
    defer: "reply",
    flags: MessageFlags.Ephemeral,
    async handler(interaction) {
      const arcade = require("../../../plugin/arcade/arcade");
      const lang = interaction.localeLang || "id";
      return arcade.claimDaily(interaction, interaction.user, lang);
    },
  },
  {
    id: "redirect_arcade_daily",
    label: "arcade-redirect-daily",
    defer: "reply",
    flags: MessageFlags.Ephemeral,
    async handler(interaction) {
      const arcade = require("../../../plugin/arcade/arcade");
      const lang = interaction.localeLang || "id";
      return arcade.claimDaily(interaction, interaction.user, lang);
    },
  },
  {
    id: "arcade_hub",
    label: "arcade-hub",
    defer: "update",
    async handler(interaction) {
      const arcade = require("../../../plugin/arcade/arcade");
      const lang = interaction.localeLang || "id";
      return arcade.showHub(interaction, interaction.user, lang);
    },
  },
  {
    id: "redirect_arcade_hub",
    label: "arcade-redirect-hub",
    defer: "update",
    async handler(interaction) {
      const arcade = require("../../../plugin/arcade/arcade");
      const lang = interaction.localeLang || "id";
      return arcade.showHub(interaction, interaction.user, lang);
    },
  },
  {
    id: "arcade_profile",
    label: "arcade-profile",
    defer: "update",
    async handler(interaction) {
      const arcade = require("../../../plugin/arcade/arcade");
      const lang = interaction.localeLang || "id";
      return arcade.showProfile(interaction, interaction.user, lang);
    },
  },
  {
    id: "arcade_leaderboard",
    label: "arcade-leaderboard",
    defer: "update",
    async handler(interaction) {
      const arcade = require("../../../plugin/arcade/arcade");
      const lang = interaction.localeLang || "id";
      return arcade.showLeaderboard(interaction, interaction.user, lang);
    },
  },
  {
    id: "arcade_shop",
    label: "arcade-shop",
    defer: "update",
    async handler(interaction) {
      const arcade = require("../../../plugin/arcade/arcade");
      const lang = interaction.localeLang || "id";
      return arcade.showShop(interaction, interaction.user, lang);
    },
  },

  {
    prefix: "arcade_trivia_",
    label: "arcade-trivia",
    defer: false,
    async handler(interaction) {
      const parts = interaction.customId.split("_");
      const sessionId = parts[2];
      const selectedIndex = parseInt(parts[3], 10);

      return withDistributedLock(
        `lock:arcade:trivia:${sessionId}`,
        15000,
        async () => {
          const rawSession = await redisManager.get(
            `arcade:trivia:${sessionId}`,
          );
          if (!rawSession) {
            return interaction.reply({
              content: `${ui.getEmoji("ui_cross")} Waktu menjawab telah habis atau sesi sudah kedaluwarsa.`,
              flags: MessageFlags.Ephemeral,
            });
          }

          const session = JSON.parse(rawSession);
          if (interaction.user.id !== session.userId) {
            return interaction.reply({
              content: `${ui.getEmoji("ui_cross")} Anda bukan pemain yang memulai kuis ini.`,
              flags: MessageFlags.Ephemeral,
            });
          }

          await interaction.deferUpdate();
          await redisManager.del(`arcade:trivia:${sessionId}`);

          const isCorrect = selectedIndex === session.answerIndex;
          let rewardFrags = 50;
          if (session.bet > 0) {
            rewardFrags = isCorrect ? session.bet * 2 : 0;
          }

          if (isCorrect && rewardFrags > 0) {
            await currency.reward(
              currency.MEDAL,
              { userId: session.userId },
              rewardFrags,
            );
          }

          const resultPayload = buildContainerV2({
            accentColorHex: isCorrect ? "#86EFAC" : "#E74C3C",
            title: isCorrect
              ? `${ui.getEmoji("ui_party")} Jawaban Benar!`
              : `${ui.getEmoji("ui_cross")} Jawaban Salah!`,
            description: isCorrect
              ? `Luar biasa! Jawaban Anda tepat.\n🏅 Hadiah: **+${rewardFrags} MP**`
              : `Sayang sekali jawabanmu kurang tepat.\n${session.bet > 0 ? `Kehilangan **-${session.bet} MP**.` : "Coba lagi di pertanyaan lain!"}`,
            footerText: "Holo-Arcade Trivia Royale",
          });

          return interaction.editReply(resultPayload);
        },
      );
    },
  },
  {
    prefix: "arcade_rhythm_",
    label: "arcade-rhythm",
    defer: false,
    async handler(interaction) {
      const parts = interaction.customId.split("_");
      const sessionId = parts[2];
      const selectedColor = parts[3];

      return withDistributedLock(
        `lock:arcade:rhythm:${sessionId}`,
        15000,
        async () => {
          const rawSession = await redisManager.get(
            `arcade:rhythm:${sessionId}`,
          );
          if (!rawSession) {
            return interaction.reply({
              content: `${ui.getEmoji("ui_cross")} Waktu bermain telah habis atau sesi sudah kedaluwarsa.`,
              flags: MessageFlags.Ephemeral,
            });
          }

          const session = JSON.parse(rawSession);
          if (interaction.user.id !== session.userId) {
            return interaction.reply({
              content: `${ui.getEmoji("ui_cross")} Anda bukan pemain yang memulai game ini.`,
              flags: MessageFlags.Ephemeral,
            });
          }

          await interaction.deferUpdate();

          session.userInputs = session.userInputs || [];
          session.userInputs.push(selectedColor);

          const stepIndex = session.userInputs.length - 1;
          const expectedColor = session.targetSequence[stepIndex];

          if (selectedColor !== expectedColor) {
            await redisManager.del(`arcade:rhythm:${sessionId}`);
            const failPayload = buildContainerV2({
              accentColorHex: "#E74C3C",
              title: `${ui.getEmoji("rpg_strike")} Missed Rhythm!`,
              description: `Urutan tombol meleset di langkah ke-${stepIndex + 1}!\n${session.bet > 0 ? `Kehilangan **-${session.bet} MP**.` : ""}`,
              footerText: "Holo-Arcade Rhythm Tap",
            });
            return interaction.editReply(failPayload);
          }

          // Check if all steps completed
          if (session.userInputs.length === session.targetSequence.length) {
            await redisManager.del(`arcade:rhythm:${sessionId}`);
            const rewardFrags = session.bet > 0 ? session.bet * 2 : 100;
            await currency.reward(
              currency.MEDAL,
              { userId: session.userId },
              rewardFrags,
            );

            const winPayload = buildContainerV2({
              accentColorHex: "#FFD700",
              title: `${ui.getEmoji("ui_fire")} PERFECT COMBO!`,
              description: `Semua 4 urutan nada berhasil ditekan dengan sempurna!\n🏅 Payout: **+${rewardFrags} MP**`,
              footerText: "Holo-Arcade Rhythm Tap Master",
            });

            return interaction.editReply(winPayload);
          }

          // Save intermediate progress
          await redisManager.set(
            `arcade:rhythm:${sessionId}`,
            JSON.stringify(session),
            "EX",
            60,
          );
        },
      );
    },
  },
];
