"use strict";

const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const {
  tebakGambarDB,
  buildArcadeEndRow,
} = require("../helpers/minigameShared");
const {
  genGameId,
  setState,
  States,
  rewardOnce,
} = require("../../../src/arcade/arcadeSession");
const ArcadeEngine = require("../../../src/arcade/arcadeEngine");

function normalizeAnswer(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

module.exports = {
  name: "tebakgambar",
  async execute(interaction, context) {
    const { user, coinEmoji, sendError } = context;
    const gameId = genGameId("tebakgambar", user.id);
    setState(gameId, States.WAITING_INPUT);
    if (!interaction.channel) return sendError("Channel tidak tersedia.");

    const gameData =
      tebakGambarDB[Math.floor(Math.random() * tebakGambarDB.length)];
    const accepted =
      Array.isArray(gameData.accept) && gameData.accept.length
        ? gameData.accept
        : [gameData.answer];
    const acceptedNorm = new Set(accepted.map(normalizeAnswer));

    const rewardMp = ArcadeEngine.getConfig("tebakgambar").win;
    let attemptsLeft = 3;
    let finished = false;

    await interaction.editReply(
      buildContainerV2({
        accentColorHex: ui.getColor ? ui.getColor("primary") : "#38BDF8",
        authorName: "Naura Arcade - Tebak Gambar",
        expression: "happy",
        title: `${ui.getEmoji("ui_search")} Tebak Gambar Objek`,
        description: [
          "Ketik nama objek yang ada pada gambar di atas!",
          "",
          `> ${ui.getEmoji("ui_idea")} **Petunjuk:** ${gameData.clue}`,
          `> ${ui.getEmoji("ui_stopwatch")} **Waktu:** \`25 detik\` | **Kesempatan:** \`3x\``,
          `> ${ui.getEmoji("ui_gift")} **Hadiah:** **+${rewardMp}** ${coinEmoji}`,
        ].join("\n"),
        topBannerAttachmentName: gameData.url,
        footerText: ui.getFooter("core"),
      }),
    );

    const gameStartTime = Date.now();
    const collector = interaction.channel.createMessageCollector({
      filter: (m) => m.author.id === user.id && m.content.trim().length > 0,
      time: 25000,
    });

    collector.on("collect", async (m) => {
      if (finished) return;
      attemptsLeft--;
      const userAns = normalizeAnswer(m.content);

      if (acceptedNorm.has(userAns)) {
        finished = true;
        setState(gameId, States.FINISHED);
        if (Date.now() - gameStartTime < 1000) {
          await rewardOnce(gameId, () =>
            ArcadeEngine.postGame(user.id, "tebakgambar", "loss"),
          );
          await m.reply(
            buildContainerV2({
              accentColorHex: "#EF4444",
              title: `${ui.getEmoji("mod_warn")} ANTI-CHEAT`,
              description:
                "Jawaban terlalu cepat (< 1 detik). Hadiah dibatalkan.",
              buttonsRow: [buildArcadeEndRow("tebakgambar")],
              footerText: ui.getFooter("core"),
            }),
          );
          return collector.stop("cheat");
        }
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "tebakgambar", "win"),
        );
        await m.reply(
          buildContainerV2({
            accentColorHex: "#22C55E",
            authorName: "Tebak Gambar Objek",
            iconURL: user.displayAvatarURL(),
            expression: "cheers",
            title: `${ui.getEmoji("ui_party")} TEBAKAN OBJEK BENAR!`,
            description:
              `Hebat! Objek pada gambar tersebut memang **${gameData.answer}**.\n\n` +
              `> ${ui.getEmoji("ui_gift")} **Hadiah:** **+${rewardMp}** ${coinEmoji}`,
            buttonsRow: [buildArcadeEndRow("tebakgambar")],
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
            title: `${ui.getEmoji("ui_cross")} Tebakan Kurang Tepat`,
            description: `Sisa kesempatan: **${attemptsLeft}**. Perhatikan gambarnya dan coba lagi!`,
            footerText: ui.getFooter("core"),
          }),
        );
        return;
      }

      finished = true;
      setState(gameId, States.FINISHED);
      await rewardOnce(gameId, () =>
        ArcadeEngine.postGame(user.id, "tebakgambar", "loss"),
      );
      await m.reply(
        buildContainerV2({
          accentColorHex: "#EF4444",
          authorName: "Tebak Gambar Objek",
          iconURL: user.displayAvatarURL(),
          expression: "sad",
          title: `${ui.getEmoji("ui_cross")} KESEMPATAN HABIS`,
          description: `Objek pada gambar tersebut adalah **${gameData.answer}**.`,
          buttonsRow: [buildArcadeEndRow("tebakgambar")],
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
          ArcadeEngine.postGame(user.id, "tebakgambar", "loss"),
        );
        await interaction
          .editReply(
            buildContainerV2({
              accentColorHex: "#F59E0B",
              authorName: "Tebak Gambar Objek",
              title: `${ui.getEmoji("ui_alarm")} WAKTU HABIS!`,
              description: `Waktu menebak gambar telah habis.\nJawaban yang benar adalah **${gameData.answer}**.`,
              buttonsRow: [buildArcadeEndRow("tebakgambar")],
              footerText: ui.getFooter("core"),
            }),
          )
          .catch(() => {});
      }
    });
  },
};
