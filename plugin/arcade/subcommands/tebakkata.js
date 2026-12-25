"use strict";

const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const cacheManager = require("../../../src/managers/cacheManager");
const {
  rewards,
  anagramDB,
  buildArcadeEndRow,
} = require("../helpers/minigameShared");
const {
  genGameId,
  setState,
  States,
  rewardOnce,
} = require("../../../src/arcade/arcadeSession");
const ArcadeEngine = require("../../../src/arcade/arcadeEngine");

function shuffleAnagram(targetWord) {
  const base = String(targetWord || "")
    .trim()
    .toUpperCase();
  if (base.length <= 1) return base;

  const letters = base.split("");
  let shuffled = base;
  for (let attempt = 0; attempt < 10 && shuffled === base; attempt++) {
    for (let i = letters.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = letters[i];
      letters[i] = letters[j];
      letters[j] = tmp;
    }
    shuffled = letters.join("");
  }
  if (shuffled === base) {
    letters.push(letters.shift());
  }
  return letters.join(" ");
}

function normalizeDiff(input) {
  const key = String(input || "")
    .trim()
    .toLowerCase();
  if (
    key === "sulit" ||
    key === "hard" ||
    key === "lanjut" ||
    key === "master" ||
    key === "grandmaster"
  ) {
    return "sulit";
  }
  return "mudah";
}

module.exports = {
  name: "tebakkata",
  shuffleAnagram,
  normalizeDiff,
  async execute(interaction, context) {
    const { user, coinEmoji, sendError } = context;
    const gameId = genGameId("tebakkata", user.id);
    setState(gameId, States.WAITING_INPUT);
    if (!interaction.channel) return sendError("Channel tidak tersedia.");

    const diff = normalizeDiff(context.kesulitan);
    const words = anagramDB[diff] || anagramDB.mudah;
    const targetWord = words[Math.floor(Math.random() * words.length)];
    const shuffledWord = shuffleAnagram(targetWord);

    const conf = diff === "mudah" ? rewards.pemula : rewards.lanjut;
    const rewardMp = conf.coin;
    let attemptsLeft = 3;
    let finished = false;

    await interaction.editReply(
      buildContainerV2({
        accentColorHex: conf.color,
        authorName: `Naura Arcade - Tebak Kata [${diff.toUpperCase()}]`,
        expression: "happy",
        title: `${ui.getEmoji("book")} Susun Kata Anagram`,
        description:
          "Susun kembali huruf-huruf berikut menjadi kata yang benar:\n\n" +
          `**\`${shuffledWord}\`**\n\n` +
          `Ketik jawabanmu dalam waktu **${conf.time / 1000} detik**! Kamu punya **3 kesempatan**.\n` +
          `> ${ui.getEmoji("ui_gift")} **Hadiah:** **+${rewardMp}** ${coinEmoji}`,
        footerText: ui.getFooter("core"),
      }),
    );

    const gameStartTime = Date.now();
    const collector = interaction.channel.createMessageCollector({
      filter: (m) => m.author.id === user.id && m.content.trim().length > 0,
      time: conf.time,
    });

    collector.on("collect", async (m) => {
      if (finished) return;
      attemptsLeft--;
      const userAns = String(m.content)
        .replace(/\s+/g, "")
        .trim()
        .toUpperCase();
      const targetAns = String(targetWord)
        .replace(/\s+/g, "")
        .trim()
        .toUpperCase();

      if (userAns === targetAns) {
        finished = true;
        setState(gameId, States.FINISHED);
        const timeTaken = Date.now() - gameStartTime;
        if (timeTaken < 1000) {
          await rewardOnce(gameId, () =>
            ArcadeEngine.postGame(user.id, "tebakkata", "loss"),
          );
          await m.reply(
            buildContainerV2({
              accentColorHex: "#EF4444",
              title: `${ui.getEmoji("mod_warn")} ANTI-CHEAT`,
              description:
                "Jawaban terlalu cepat (< 1 detik). Hadiah dibatalkan.",
              buttonsRow: [buildArcadeEndRow("tebakkata")],
              footerText: ui.getFooter("core"),
            }),
          );
          return collector.stop("cheat");
        }
        if (conf.mpBonus > 0) {
          await cacheManager.incrementUserProfile(user.id, {
            medaliPermainan: conf.mpBonus,
          });
        }
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "tebakkata", "win"),
        );
        await m.reply(
          buildContainerV2({
            accentColorHex: "#22C55E",
            authorName: `Tebak Kata [${diff.toUpperCase()}]`,
            iconURL: user.displayAvatarURL(),
            expression: "cheers",
            title: `${ui.getEmoji("ui_party")} TEBAKAN BENAR!`,
            description:
              `Hebat! Susunan kata yang benar adalah **${targetWord}**.\n\n` +
              `> ${ui.getEmoji("ui_gift")} **Hadiah:** **+${rewardMp}** ${coinEmoji}`,
            buttonsRow: [buildArcadeEndRow("tebakkata")],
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
            description: `Sisa kesempatan: **${attemptsLeft}**. Coba lagi!`,
            footerText: ui.getFooter("core"),
          }),
        );
        return;
      }

      finished = true;
      setState(gameId, States.FINISHED);
      await rewardOnce(gameId, () =>
        ArcadeEngine.postGame(user.id, "tebakkata", "loss"),
      );
      await m.reply(
        buildContainerV2({
          accentColorHex: "#EF4444",
          authorName: `Tebak Kata [${diff.toUpperCase()}]`,
          iconURL: user.displayAvatarURL(),
          expression: "sad",
          title: `${ui.getEmoji("ui_cross")} KESEMPATAN HABIS`,
          description: `Kata yang benar adalah **${targetWord}**.`,
          buttonsRow: [buildArcadeEndRow("tebakkata")],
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
          ArcadeEngine.postGame(user.id, "tebakkata", "loss"),
        );
        await interaction
          .editReply(
            buildContainerV2({
              accentColorHex: "#F59E0B",
              authorName: `Tebak Kata [${diff.toUpperCase()}]`,
              title: `${ui.getEmoji("ui_alarm")} WAKTU HABIS!`,
              description: `Waktu habis! Kata yang benar adalah **${targetWord}**.`,
              buttonsRow: [buildArcadeEndRow("tebakkata")],
              footerText: ui.getFooter("core"),
            }),
          )
          .catch(() => {});
      }
    });
  },
};
