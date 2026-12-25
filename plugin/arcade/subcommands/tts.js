"use strict";

const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const { ttsDB, buildArcadeEndRow } = require("../helpers/minigameShared");
const {
  genGameId,
  setState,
  States,
  rewardOnce,
} = require("../../../src/arcade/arcadeSession");
const ArcadeEngine = require("../../../src/arcade/arcadeEngine");

module.exports = {
  name: "tts",
  async execute(interaction, context) {
    const { user, coinEmoji, sendError } = context;
    const gameId = genGameId("tts", user.id);
    setState(gameId, States.WAITING_INPUT);
    if (!interaction.channel) return sendError("Channel tidak tersedia.");

    const gameData = ttsDB[Math.floor(Math.random() * ttsDB.length)];
    const rewardMp = ArcadeEngine.getConfig("tts").win;
    let attemptsLeft = 3;
    let finished = false;

    await interaction.editReply(
      buildContainerV2({
        accentColorHex: "#A855F7",
        authorName: "Naura Arcade - TTS Mini",
        expression: "happy",
        title: `${ui.getEmoji("book")} Teka Teki Silang Mini`,
        description:
          "Jawablah kedua klu di bawah ini secara berurutan, pisahkan dengan **spasi**.\n(Contoh jawaban: `buku pensil`)\n\n" +
          gameData.clue +
          `\n\n> ${ui.getEmoji("ui_stopwatch")} **Waktu:** \`30 detik\` | **Kesempatan:** \`3x\`\n> ${ui.getEmoji("ui_gift")} **Hadiah:** **+${rewardMp}** ${coinEmoji}`,
        footerText: ui.getFooter("core"),
      }),
    );

    const gameStartTime = Date.now();
    const collector = interaction.channel.createMessageCollector({
      filter: (m) => m.author.id === user.id && m.content.trim().length > 0,
      time: 30000,
    });

    collector.on("collect", async (m) => {
      if (finished) return;
      attemptsLeft--;
      const userAns = String(m.content)
        .replace(/[\s-]+/g, "")
        .trim()
        .toLowerCase();
      const targetAns = String(gameData.answer)
        .replace(/[\s-]+/g, "")
        .trim()
        .toLowerCase();

      if (userAns === targetAns) {
        finished = true;
        setState(gameId, States.FINISHED);
        if (Date.now() - gameStartTime < 1000) {
          await rewardOnce(gameId, () =>
            ArcadeEngine.postGame(user.id, "tts", "loss"),
          );
          await m.reply(
            buildContainerV2({
              accentColorHex: "#EF4444",
              title: `${ui.getEmoji("mod_warn")} ANTI-CHEAT`,
              description:
                "Jawaban terlalu cepat (< 1 detik). Hadiah dibatalkan.",
              buttonsRow: [buildArcadeEndRow("tts")],
              footerText: ui.getFooter("core"),
            }),
          );
          return collector.stop("cheat");
        }
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "tts", "win"),
        );
        await m.reply(
          buildContainerV2({
            accentColorHex: "#22C55E",
            authorName: "Teka Teki Silang Mini",
            iconURL: user.displayAvatarURL(),
            expression: "cheers",
            title: `${ui.getEmoji("ui_party")} JAWABAN TTS TEPAT!`,
            description:
              "Luar biasa! Kamu berhasil memecahkan TTS ini dengan sempurna.\n\n" +
              `> Kunci: \`${gameData.answer}\`\n> ${ui.getEmoji("ui_gift")} **Hadiah:** **+${rewardMp}** ${coinEmoji}`,
            buttonsRow: [buildArcadeEndRow("tts")],
            footerText: ui.getFooter("core"),
          }),
        );
        collector.stop("win");
        return;
      }

      if (attemptsLeft > 0) {
        await m.reply(
          buildContainerV2({
            accentColorHex: "#F59E0B",
            title: `${ui.getEmoji("ui_cross")} Jawaban Belum Tepat`,
            description: `Sisa kesempatan: **${attemptsLeft}**. Coba lagi!`,
            footerText: ui.getFooter("core"),
          }),
        );
        return;
      }

      finished = true;
      setState(gameId, States.FINISHED);
      await rewardOnce(gameId, () =>
        ArcadeEngine.postGame(user.id, "tts", "loss"),
      );
      await m.reply(
        buildContainerV2({
          accentColorHex: "#EF4444",
          authorName: "Teka Teki Silang Mini",
          iconURL: user.displayAvatarURL(),
          expression: "sad",
          title: `${ui.getEmoji("ui_cross")} JAWABAN TTS SALAH`,
          description: `Jawabanmu belum sesuai dengan kedua klu.\nJawaban yang tepat adalah: **${gameData.answer}**`,
          buttonsRow: [buildArcadeEndRow("tts")],
          footerText: ui.getFooter("core"),
        }),
      );
      collector.stop("lose");
    });

    collector.on("end", async (_collected, reason) => {
      if (reason === "time" && !finished) {
        finished = true;
        setState(gameId, States.EXPIRED);
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "tts", "loss"),
        );
        await interaction
          .editReply(
            buildContainerV2({
              accentColorHex: "#F59E0B",
              authorName: "Teka Teki Silang Mini",
              iconURL: user.displayAvatarURL(),
              title: `${ui.getEmoji("ui_alarm")} WAKTU HABIS!`,
              description: `Waktu menyelesaikan TTS telah habis!\nJawaban yang benar adalah **${gameData.answer}**.`,
              buttonsRow: [buildArcadeEndRow("tts")],
              footerText: ui.getFooter("core"),
            }),
          )
          .catch(() => {});
      }
    });
  },
};
