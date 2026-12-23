"use strict";
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  MessageFlags,
} = require("discord.js");
const cacheManager = require("../../../src/managers/cacheManager");
const arcadeContract = require("../../../src/domain/contracts/arcadeContract");
const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const {
  genGameId,
  cid,
  parseCid,
  setState,
  States,
  rewardOnce,
} = require("../../../src/arcade/arcadeSession");
const ArcadeEngine = require("../../../src/arcade/arcadeEngine");

module.exports = {
  name: "rps",
  async execute(interaction, context) {
    const { user, profile, coinEmoji, mpEmoji, sendError } = context;
    const taruhan =
      context.taruhan || interaction.options?.getInteger?.("taruhan") || 0;
    const opponent =
      context.lawan || interaction.options?.getUser?.("lawan") || null;
    const gameId = genGameId("rps", user.id);
    setState(gameId, States.WAITING_INPUT);
    const curMp = await arcadeContract.getBalance(user.id);
    if (taruhan > 0 && curMp < taruhan)
      return sendError(
        "Saldo Medali Permainan (MP) tidak cukup untuk taruhan **" +
          taruhan.toLocaleString() +
          "**! (Saldo: " +
          curMp.toLocaleString() +
          " " +
          (mpEmoji || coinEmoji) +
          ")",
      );
    if (taruhan > 0) {
      const debitRes = await cacheManager.debitUserProfile(
        user.id,
        "medaliPermainan",
        taruhan,
      );
      if (!debitRes || !debitRes.ok)
        return sendError("Gagal memotong taruhan MP di muka.");
    }
    if (opponent && !opponent.bot && opponent.id !== user.id) {
      if (taruhan > 0)
        await cacheManager.incrementUserProfile(user.id, {
          medaliPermainan: taruhan,
        });
      return interaction.editReply({
        ...buildContainerV2({
          accentColorHex: "#F59E0B",
          authorName: "Naura Arcade - Batu Gunting Kertas",
          title: "Mode PvP Belum Tersedia",
          expression: "happy",
          description:
            "Fitur PvP RPS melawan pemain nyata sedang dalam pengembangan! Untuk sementara, silakan bermain melawan AI." +
            (taruhan > 0 ? " Taruhan MP dikembalikan." : ""),
          footerText: ui.getFooter("core"),
        }),
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      });
    }
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(cid(gameId, "rps_batu"))
        .setLabel("Batu")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(cid(gameId, "rps_gunting"))
        .setLabel("Gunting")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(cid(gameId, "rps_kertas"))
        .setLabel("Kertas")
        .setStyle(ButtonStyle.Primary),
    );
    const payload = buildContainerV2({
      accentColorHex: ui.colors.primary || "#00FFFF",
      authorName: "Batu Gunting Kertas",
      iconURL: user.displayAvatarURL(),
      description:
        "Kamu mempertaruhkan **" +
        taruhan.toLocaleString() +
        "** " +
        coinEmoji +
        ".\nSilakan pilih gerakanmu dalam **15 detik**!",
      buttonsRow: row,
      footerText: ui.getFooter("core"),
    });
    await interaction.editReply(payload);
    const message = await interaction.fetchReply();
    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 15000,
    });
    let finished = false;
    collector.on("collect", async (i) => {
      if (finished) return;
      if (i.user.id !== user.id) return ui.sendError(i, "err_sys_6", true);
      const parsed = parseCid(i.customId);
      if (!parsed || parsed.gameId !== gameId)
        return ui.sendError(i, "err_sys_6", true);
      finished = true;
      setState(gameId, States.RESOLVING);
      const userChoice = parsed.action.split("_")[1];
      const choices = ["batu", "gunting", "kertas"];
      const botChoice = choices[Math.floor(Math.random() * choices.length)];
      let result = "";
      let color = "#FFD700";
      if (userChoice === botChoice) {
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "rps", "draw"),
        );
        if (taruhan > 0)
          await cacheManager.incrementUserProfile(user.id, {
            medaliPermainan: taruhan,
          });
        result =
          "SERI! Kalian berdua memilih **" +
          userChoice +
          "**.\nHadiah Arcade: +5 MP (Seri)";
        color = "#FFFF00";
      } else if (
        (userChoice === "batu" && botChoice === "gunting") ||
        (userChoice === "gunting" && botChoice === "kertas") ||
        (userChoice === "kertas" && botChoice === "batu")
      ) {
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "rps", "win"),
        );
        if (profile)
          profile.minigame_rpsWin = (profile.minigame_rpsWin || 0) + 1;
        await cacheManager.incrementUserProfile(user.id, "minigame_rpsWin", 1);
        if (taruhan > 0) {
          await cacheManager.incrementUserProfile(user.id, {
            medaliPermainan: taruhan * 2,
          });
        }
        result =
          "MENANG! Bot memilih **" +
          botChoice +
          "**.\nHadiah Arcade: +25 MP" +
          (taruhan > 0
            ? " | Menang taruhan **+" +
              (taruhan * 2).toLocaleString() +
              "** " +
              coinEmoji
            : "");
        color = "#00FF00";
      } else {
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "rps", "loss"),
        );
        result =
          "KALAH! Bot memilih **" +
          botChoice +
          "**.\n" +
          (taruhan > 0
            ? "Kehilangan taruhan **-" +
              taruhan.toLocaleString() +
              "** " +
              coinEmoji +
              ". "
            : "") +
          "Coba lagi untuk menang MP!";
        color = "#FF0000";
      }
      setState(gameId, States.FINISHED);
      const resPayload = buildContainerV2({
        accentColorHex: color,
        title:
          "Pilihanmu: " +
          userChoice.toUpperCase() +
          " | Pilihan Bot: " +
          botChoice.toUpperCase(),
        description: result,
        footerText: ui.getFooter("core"),
      });
      await i.update(resPayload);
      collector.stop("answered");
    });
    collector.on("end", async (collected, reason) => {
      if (reason === "time" && !finished) {
        setState(gameId, States.EXPIRED);
        if (taruhan > 0)
          await cacheManager.incrementUserProfile(user.id, {
            medaliPermainan: taruhan,
          });
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "rps", "loss"),
        );
        try {
          await interaction.editReply(
            buildContainerV2({
              accentColorHex: "#F59E0B",
              authorName: "Naura Arcade - Batu Gunting Kertas",
              title: "Waktu Memilih Habis",
              expression: "sad",
              description:
                "Waktu memilih habis!" +
                (taruhan > 0 ? " Taruhan MP dikembalikan." : ""),
              footerText: ui.getFooter("core"),
            }),
          );
        } catch (e) {}
      }
    });
  },
};
