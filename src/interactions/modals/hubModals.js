"use strict";

const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const ui = require("../../config/ui");

function createMockInteraction(interaction, optionsMap = {}) {
  return new Proxy(interaction, {
    get(target, prop) {
      if (prop === "options") {
        return {
          getString: (name) =>
            typeof optionsMap[name] !== "undefined"
              ? optionsMap[name]
              : (optionsMap._default ?? null),
          getAttachment: () => null,
          getInteger: (name) => optionsMap[name] ?? null,
          getNumber: (name) => optionsMap[name] ?? null,
          getBoolean: (name) => optionsMap[name] ?? null,
          getUser: () => null,
        };
      }
      const val = target[prop];
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
}

module.exports = [
  {
    prefix: "modal_hub_8ball:",
    label: "hub-8ball-modal",
    async handler(interaction) {
      const question = interaction.fields.getTextInputValue("question");
      const answers = [
        "Pasti iya!",
        "Tentu saja tidak diragukan lagi.",
        "Sepertinya begitu deh~",
        "Tanda-tanda mengarah ke ya!",
        "Hmm, coba tanyakan lagi nanti ya.",
        "Lebih baik Naura tidak memberitahumu sekarang...",
        "Konsentrasi dan tanyakan lagi.",
        "Jangan terlalu berharap ya.",
        "Jawabanku adalah tidak.",
        "Sumber Naura bilang tidak.",
        "Sangat meragukan...",
      ];
      const randomAnswer = answers[Math.floor(Math.random() * answers.length)];

      const payload = buildContainerV2({
        authorName: "Naura Magic 8-Ball",
        title: "🎱 Ramalan Bola Ajaib",
        description: [
          `❓ **Pertanyaan:** *"${question}"*`,
          "",
          `${ui.getEmoji("naura_core")} **Jawaban Naura:** **${randomAnswer}**`,
        ].join("\n"),
        accentColorHex: "#9B59B6",
        lang: interaction.localeLang,
        footerText: ui.getFooter("utility", interaction.localeLang),
      });

      return interaction.reply(payload);
    },
  },
  {
    prefix: "modal_hub_ship:",
    label: "hub-ship-modal",
    async handler(interaction) {
      const target = interaction.fields.getTextInputValue("ship_target");
      const percentage = Math.floor(Math.random() * 101);

      let comment = "Hmm... butuh perjuangan ekstra nih!";
      if (percentage >= 80)
        comment = `Wah! Pasangan serasi yang ditakdirkan bersama! ${ui.getEmoji("ui_heart")}`;
      else if (percentage >= 50)
        comment = `Cocok kok! Ada chemistry manis di antara kalian~ ${ui.getEmoji("ai_sparkle")}`;
      else if (percentage >= 30)
        comment = `Bisa berteman baik dulu, siapa tahu jodoh! ${ui.getEmoji("naura_happy")}`;

      const payload = buildContainerV2({
        authorName: "Naura Love Calculator",
        title: `${ui.getEmoji("ui_heart_arrow")} Hasil Kecocokan Cinta`,
        description: [
          `${ui.getEmoji("ui_user")} **Kamu:** <@${interaction.user.id}>`,
          `${ui.getEmoji("arcade_target")} **Target:** **${target}**`,
          "",
          `${ui.getEmoji("ui_poll")} **Tingkat Kecocokan:** **${percentage}%**`,
          `${ui.getEmoji("npc_talk")} *${comment}*`,
        ].join("\n"),
        accentColorHex: "#FF69B4",
        lang: interaction.localeLang,
        footerText: ui.getFooter("utility", interaction.localeLang),
      });

      return interaction.reply(payload);
    },
  },
  {
    prefix: "modal_hub_qr:",
    label: "hub-qr-modal",
    async handler(interaction, client) {
      const text = interaction.fields.getTextInputValue("qr_text");
      const qrCmd = require("../../../plugin/utility/qr");
      const mockInteraction = createMockInteraction(interaction, {
        teks: text,
        _default: text,
      });
      return qrCmd.execute(mockInteraction, client);
    },
  },
  {
    prefix: "modal_hub_color:",
    label: "hub-color-modal",
    async handler(interaction, client) {
      const hex = interaction.fields.getTextInputValue("color_code");
      const colorCmd = require("../../../plugin/utility/color");
      const mockInteraction = createMockInteraction(interaction, {
        hex,
        _default: hex,
      });
      return colorCmd.execute(mockInteraction, client);
    },
  },
  {
    prefix: "modal_hub_shorten:",
    label: "hub-shorten-modal",
    async handler(interaction, client) {
      const url = interaction.fields.getTextInputValue("shorten_url");
      const shortenCmd = require("../../../plugin/utility/shorten");
      const mockInteraction = createMockInteraction(interaction, {
        url,
        _default: url,
      });
      return shortenCmd.execute(mockInteraction, client);
    },
  },
  {
    prefix: "modal_hub_download:",
    label: "hub-download-modal",
    async handler(interaction, client) {
      const url = interaction.fields.getTextInputValue("download_url");
      const dlCmd = require("../../../plugin/utility/downloader");
      const mockInteraction = createMockInteraction(interaction, {
        url,
        quality: "auto",
        _default: url,
      });
      return dlCmd.execute(mockInteraction, client);
    },
  },
  {
    prefix: "modal_hub_ai_chat:",
    label: "hub-ai-chat-modal",
    async handler(interaction) {
      const prompt = interaction.fields.getTextInputValue("chat_prompt");
      await interaction.deferReply();
      const cacheManager = require("../../managers/cacheManager");
      const profile = await cacheManager.getUserProfile(interaction.user.id);
      const isPremiumUser = Boolean(
        profile.isPremium &&
        profile.premiumUntil &&
        new Date(profile.premiumUntil) > new Date(),
      );
      const chatFn = require("../../../plugin/ai/subcommands/chat");
      const mockInteraction = createMockInteraction(interaction, {
        pesan: prompt,
        prompt,
        _default: prompt,
      });
      return chatFn(mockInteraction, { profile, isPremiumUser });
    },
  },
];
