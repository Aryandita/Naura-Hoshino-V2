"use strict";

const cacheManager = require("../../../src/managers/cacheManager");
const arcadeContract = require("../../../src/domain/contracts/arcadeContract");
const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const { wordleWords, buildArcadeEndRow } = require("../helpers/minigameShared");
const {
  genGameId,
  setState,
  States,
  rewardOnce,
  tryReset,
} = require("../../../src/arcade/arcadeSession");
const ArcadeEngine = require("../../../src/arcade/arcadeEngine");

function evaluateWordleGuess(targetWord, guessWord) {
  const targetArr = targetWord.split("");
  const guessArr = guessWord.split("");
  const states = ["miss", "miss", "miss", "miss", "miss"];

  for (let i = 0; i < 5; i++) {
    if (guessArr[i] === targetArr[i]) {
      states[i] = "exact";
      targetArr[i] = null;
      guessArr[i] = null;
    }
  }
  for (let i = 0; i < 5; i++) {
    if (guessArr[i] !== null && targetArr.includes(guessArr[i])) {
      states[i] = "present";
      targetArr[targetArr.indexOf(guessArr[i])] = null;
    }
  }
  return states;
}

function formatWordleRow(guessWord, states) {
  const iconMap = {
    exact: ui.getEmoji("greenping"),
    present: ui.getEmoji("yellowping"),
    miss: ui.getEmoji("offline"),
  };
  const dots = states.map((s) => iconMap[s]).join(" ");
  const spaced = guessWord.split("").join(" ");
  return `${dots}  \`${spaced}\``;
}

module.exports = {
  name: "wordle",
  evaluateWordleGuess,
  async execute(interaction, context) {
    const { user, profile, coinEmoji, mpEmoji, sendError } = context;
    const taruhan =
      context.taruhan || interaction.options?.getInteger?.("taruhan") || 0;
    const gameId = genGameId("wordle", user.id);
    setState(gameId, States.WAITING_INPUT);
    if (!interaction.channel) return sendError("Channel tidak tersedia.");

    const mpIcon = mpEmoji || ui.getEmoji("medali_permainan");
    const curMp = await arcadeContract.getBalance(user.id);
    if (taruhan > 0) {
      if (curMp < taruhan) {
        return sendError(
          `Saldo Medali Permainan (MP) tidak cukup untuk taruhan **${taruhan.toLocaleString("id-ID")}**! (Saldo: ${curMp.toLocaleString("id-ID")} ${mpIcon})`,
        );
      }
      const debitRes = await cacheManager.debitUserProfile(
        user.id,
        "medaliPermainan",
        taruhan,
      );
      if (!debitRes || !debitRes.ok) {
        return sendError("Gagal memotong taruhan MP di muka.");
      }
    }

    const targetWord =
      wordleWords[Math.floor(Math.random() * wordleWords.length)];
    let attempts = 0;
    const maxAttempts = 6;
    const gridHistory = [];
    const legend = `${ui.getEmoji("greenping")} Posisi tepat  |  ${ui.getEmoji("yellowping")} Salah posisi  |  ${ui.getEmoji("offline")} Tidak ada`;

    await interaction.editReply(
      buildContainerV2({
        accentColorHex: "#38BDF8",
        authorName: "Naura Arcade - Wordle",
        title: `${ui.getEmoji("book")} Naura Wordle (ID)`,
        description: [
          "Aku memikirkan **kata baku 5 huruf** Bahasa Indonesia.",
          "Ketik tebakan 5 huruf langsung di chat ini!",
          "",
          legend,
          "",
          `**Kesempatan:** \`${maxAttempts - attempts}/${maxAttempts}\``,
          taruhan > 0
            ? `**Taruhan:** **${taruhan.toLocaleString("id-ID")}** ${coinEmoji} *(Menang = ${profile?.isPremium ? "6x" : "3x"} Lipat)*`
            : `**Mode:** Standar Arcade (Hadiah **+25 ${mpIcon} MP**)`,
        ].join("\n"),
        footerText: "Ketik 5 huruf alfabet sekarang...",
      }),
    );

    const filter = (m) =>
      m.author.id === user.id && /^[a-zA-Z]{5}$/.test(m.content.trim());
    const collector = interaction.channel.createMessageCollector({
      filter,
      time: 90000,
    });

    let finished = false;
    collector.on("collect", async (m) => {
      if (finished) return;
      const guess = m.content.trim().toUpperCase();
      m.delete().catch(() => {});
      attempts++;

      const states = evaluateWordleGuess(targetWord, guess);
      gridHistory.push(formatWordleRow(guess, states));

      if (guess === targetWord) {
        finished = true;
        setState(gameId, States.FINISHED);
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "wordle", "win"),
        );
        let rewardDesc = `Hadiah Arcade: **+25 ${mpIcon} MP**`;
        if (profile) {
          profile.minigame_wordleWin = (profile.minigame_wordleWin || 0) + 1;
        }
        await cacheManager.incrementUserProfile(
          user.id,
          "minigame_wordleWin",
          1,
        );
        if (taruhan > 0) {
          const winMultiplier = profile?.isPremium ? 6 : 3;
          const winMp = taruhan * winMultiplier;
          await cacheManager.incrementUserProfile(user.id, {
            medaliPermainan: winMp,
          });
          rewardDesc += ` | Menang taruhan **+${winMp.toLocaleString("id-ID")}** ${coinEmoji}!`;
        }
        await interaction.editReply(
          buildContainerV2({
            accentColorHex: "#22C55E",
            authorName: "Naura Arcade - Wordle",
            expression: "cheers",
            title: `${ui.getEmoji("ui_party")} TEPAT SEKALI! (${attempts}/${maxAttempts})`,
            description: [
              `Target Kata: **\`${targetWord}\`**`,
              "",
              gridHistory.join("\n"),
              "",
              rewardDesc,
            ].join("\n"),
            buttonsRow: [buildArcadeEndRow("wordle")],
            footerText: ui.getFooter("core"),
          }),
        );
        collector.stop("win");
        return;
      }

      if (attempts >= maxAttempts) {
        finished = true;
        setState(gameId, States.FINISHED);
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "wordle", "loss"),
        );
        await interaction.editReply(
          buildContainerV2({
            accentColorHex: "#EF4444",
            authorName: "Naura Arcade - Wordle",
            expression: "sad",
            title: `${ui.getEmoji("ui_cross")} KESEMPATAN HABIS!`,
            description: [
              `Target Kata yang benar adalah: **\`${targetWord}\`**`,
              "",
              gridHistory.join("\n"),
              "",
              taruhan > 0
                ? "Kamu kehilangan taruhanmu."
                : "Coba lagi di ronde berikutnya!",
            ].join("\n"),
            buttonsRow: [buildArcadeEndRow("wordle")],
            footerText: ui.getFooter("core"),
          }),
        );
        collector.stop("lose");
        return;
      }

      await interaction.editReply(
        buildContainerV2({
          accentColorHex: "#38BDF8",
          authorName: "Naura Arcade - Wordle",
          title: `${ui.getEmoji("book")} Naura Wordle (ID)`,
          description: [
            legend,
            "",
            "**Riwayat Tebakan:**",
            gridHistory.join("\n"),
            "",
            `Sisa kesempatan: **${maxAttempts - attempts}/${maxAttempts}**`,
          ].join("\n"),
          footerText: ui.getFooter("core"),
        }),
      );
      if (attempts > 1) tryReset(collector, gameId);
    });

    collector.on("end", async (_collected, reason) => {
      if (reason === "time" && !finished) {
        finished = true;
        setState(gameId, States.EXPIRED);
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "wordle", "loss"),
        );
        await interaction
          .editReply(
            buildContainerV2({
              accentColorHex: "#F59E0B",
              authorName: "Naura Arcade - Wordle",
              title: `${ui.getEmoji("ui_alarm")} WAKTU MENEBAK HABIS!`,
              description:
                `Waktu bermain telah habis!\nTarget Kata yang benar adalah **\`${targetWord}\`**. ` +
                (taruhan > 0 ? "Taruhan hilang." : ""),
              buttonsRow: [buildArcadeEndRow("wordle")],
              footerText: ui.getFooter("core"),
            }),
          )
          .catch(() => {});
      }
    });
  },
};
