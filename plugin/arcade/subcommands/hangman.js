"use strict";

const { MessageFlags } = require("discord.js");
const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const { buildArcadeEndRow } = require("../helpers/minigameShared");
const {
  genGameId,
  setState,
  States,
  rewardOnce,
  tryReset,
} = require("../../../src/arcade/arcadeSession");
const ArcadeEngine = require("../../../src/arcade/arcadeEngine");

const HANGMAN_WORDS = [
  { word: "ASTRONOT", category: "Profesi" },
  { word: "KOMPUTER", category: "Teknologi" },
  { word: "TELEVISI", category: "Elektronik" },
  { word: "MIKROSKOP", category: "Sains" },
  { word: "HELIKOPTER", category: "Transportasi" },
  { word: "METEOROLOGI", category: "Sains" },
  { word: "KONSTITUSI", category: "Hukum" },
  { word: "UNIVERSITAS", category: "Pendidikan" },
  { word: "SUKAMAJU", category: "Dunia Adisha" },
  { word: "PRATAMA", category: "Dunia Adisha" },
  { word: "KHULKHAS", category: "Dunia Adisha" },
  { word: "LAUTHAN", category: "Dunia Adisha" },
  { word: "DRAKEN", category: "Dunia Adisha" },
  { word: "KOPITIAM", category: "Kuliner" },
  { word: "RENDANG", category: "Kuliner" },
  { word: "MARTABAK", category: "Kuliner" },
  { word: "SERABI", category: "Kuliner" },
  { word: "GUNUNG", category: "Alam" },
  { word: "SAMUDRA", category: "Alam" },
  { word: "CAKRAWALA", category: "Alam" },
  { word: "PELANGI", category: "Alam" },
  { word: "GERHANA", category: "Alam" },
  { word: "PERPUSTAKAAN", category: "Tempat" },
  { word: "PELABUHAN", category: "Tempat" },
  { word: "MERCUSUAR", category: "Tempat" },
  { word: "BANDARA", category: "Tempat" },
  { word: "STASIUN", category: "Tempat" },
  { word: "ARSITEK", category: "Profesi" },
  { word: "NAHKODA", category: "Profesi" },
  { word: "DOKTER", category: "Profesi" },
  { word: "KOMPAS", category: "Peralatan" },
  { word: "TELESKOP", category: "Peralatan" },
  { word: "LANTERA", category: "Peralatan" },
  { word: "ALGORITMA", category: "Teknologi" },
];

module.exports = {
  name: "hangman",
  HANGMAN_WORDS,
  async execute(interaction, context) {
    const { user, coinEmoji, sendError } = context;
    const gameId = genGameId("hangman", user.id);
    setState(gameId, States.WAITING_INPUT);
    if (!interaction.channel) return sendError("Channel tidak tersedia.");

    const picked =
      HANGMAN_WORDS[Math.floor(Math.random() * HANGMAN_WORDS.length)];
    const word = picked.word;
    const category = picked.category;
    const guessed = [];
    let wrongAttempts = 0;
    const maxAttempts = 6;
    let finished = false;
    const rewardMp = ArcadeEngine.getConfig("hangman").win;

    const buildHangmanString = () =>
      word
        .split("")
        .map((char) => (guessed.includes(char) ? char : "_"))
        .join(" ");

    const renderHangmanStage = (attempts) => {
      const stages = [
        "\n\n\n\n\n\n=========",
        "\n      |\n      |\n      |\n      |\n      |\n=========",
        "  +---+\n      |\n      |\n      |\n      |\n      |\n=========",
        "  +---+\n  O   |\n      |\n      |\n      |\n      |\n=========",
        "  +---+\n  O   |\n  |   |\n      |\n      |\n      |\n=========",
        "  +---+\n  O   |\n /|\\  |\n      |\n      |\n      |\n=========",
        "  +---+\n  O   |\n /|\\  |\n / \\  |\n      |\n      |\n=========",
      ];
      return stages[attempts];
    };

    await interaction.editReply(
      buildContainerV2({
        accentColorHex: ui.colors ? ui.colors.primary : "#38BDF8",
        authorName: "Naura Arcade - Hangman",
        title: `${ui.getEmoji("book")} Hangman (${category})`,
        description:
          "Ketik **satu huruf** untuk menebak kata berikut!\n\n" +
          `**\`${buildHangmanString()}\`**\n\n` +
          `\`\`\`${renderHangmanStage(wrongAttempts)}\`\`\`\n` +
          `Kesempatan tersisa: **${maxAttempts - wrongAttempts}/${maxAttempts}** | Hadiah: **+${rewardMp}** ${coinEmoji}`,
        footerText: ui.getFooter("core"),
      }),
    );

    const filter = (m) =>
      m.author.id === user.id &&
      m.content.trim().length === 1 &&
      /[a-zA-Z]/.test(m.content.trim());
    const collector = interaction.channel.createMessageCollector({
      filter,
      time: 60000,
    });

    collector.on("collect", async (m) => {
      if (finished) return;
      const char = m.content.trim().toUpperCase();
      m.delete().catch(() => {});

      if (guessed.includes(char)) {
        return interaction.followUp({
          content: "Kamu sudah menebak huruf itu!",
          flags: MessageFlags.Ephemeral,
        });
      }
      guessed.push(char);
      if (!word.includes(char)) wrongAttempts++;

      const isWin = word.split("").every((c) => guessed.includes(c));
      if (isWin) {
        finished = true;
        setState(gameId, States.FINISHED);
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "hangman", "win"),
        );
        await interaction.editReply(
          buildContainerV2({
            accentColorHex: "#22C55E",
            authorName: "Naura Arcade - Hangman",
            expression: "cheers",
            title: `${ui.getEmoji("ui_party")} TEPAT SEKALI!`,
            description:
              `Kata yang benar adalah: **${word}** *(${category})*\n\n` +
              `> ${ui.getEmoji("ui_gift")} **Hadiah:** **+${rewardMp}** ${coinEmoji}`,
            buttonsRow: [buildArcadeEndRow("hangman")],
            footerText: ui.getFooter("core"),
          }),
        );
        collector.stop("win");
        return;
      }

      if (wrongAttempts >= maxAttempts) {
        finished = true;
        setState(gameId, States.FINISHED);
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "hangman", "loss"),
        );
        await interaction.editReply(
          buildContainerV2({
            accentColorHex: "#EF4444",
            authorName: "Naura Arcade - Hangman",
            expression: "sad",
            title: `${ui.getEmoji("ui_cross")} GAME OVER`,
            description:
              `Kata yang benar adalah: **${word}** *(${category})*\n\n` +
              `\`\`\`${renderHangmanStage(wrongAttempts)}\`\`\``,
            buttonsRow: [buildArcadeEndRow("hangman")],
            footerText: ui.getFooter("core"),
          }),
        );
        collector.stop("lose");
        return;
      }

      await interaction.editReply(
        buildContainerV2({
          accentColorHex: ui.colors ? ui.colors.primary : "#38BDF8",
          authorName: "Naura Arcade - Hangman",
          title: `${ui.getEmoji("book")} Hangman (${category})`,
          description:
            `Huruf tertebak: \`${guessed.join(", ")}\`\n\n` +
            `**\`${buildHangmanString()}\`**\n\n` +
            `\`\`\`${renderHangmanStage(wrongAttempts)}\`\`\`\n` +
            `Kesempatan tersisa: **${maxAttempts - wrongAttempts}/${maxAttempts}**`,
          footerText: ui.getFooter("core"),
        }),
      );
      tryReset(collector, gameId);
    });

    collector.on("end", async (_collected, reason) => {
      if (reason === "time" && !finished) {
        finished = true;
        setState(gameId, States.EXPIRED);
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "hangman", "loss"),
        );
        await interaction
          .editReply(
            buildContainerV2({
              accentColorHex: "#F59E0B",
              authorName: "Naura Arcade - Hangman",
              title: `${ui.getEmoji("ui_alarm")} WAKTU HABIS!`,
              description: `Waktu bermain telah habis!\nKata yang benar adalah **${word}** *(${category})*.`,
              buttonsRow: [buildArcadeEndRow("hangman")],
              footerText: ui.getFooter("core"),
            }),
          )
          .catch(() => {});
      }
    });
  },
};
