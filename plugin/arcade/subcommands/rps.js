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
const { buildArcadeEndRow } = require("../helpers/minigameShared");
const {
  genGameId,
  cid,
  parseCid,
  setState,
  States,
  rewardOnce,
} = require("../../../src/arcade/arcadeSession");
const ArcadeEngine = require("../../../src/arcade/arcadeEngine");

function decideRpsWinner(choiceA, choiceB) {
  if (choiceA === choiceB) return "DRAW";
  if (
    (choiceA === "batu" && choiceB === "gunting") ||
    (choiceA === "gunting" && choiceB === "kertas") ||
    (choiceA === "kertas" && choiceB === "batu")
  ) {
    return "A";
  }
  return "B";
}

function buildChoiceRow(gameId, disabled = false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(cid(gameId, "rps_batu"))
      .setLabel("Batu")
      .setStyle(ButtonStyle.Primary)
      .setDisabled(disabled),
    new ButtonBuilder()
      .setCustomId(cid(gameId, "rps_gunting"))
      .setLabel("Gunting")
      .setStyle(ButtonStyle.Primary)
      .setDisabled(disabled),
    new ButtonBuilder()
      .setCustomId(cid(gameId, "rps_kertas"))
      .setLabel("Kertas")
      .setStyle(ButtonStyle.Primary)
      .setDisabled(disabled),
  );
}

module.exports = {
  name: "rps",
  decideRpsWinner,
  async execute(interaction, context) {
    const { user, profile, coinEmoji, mpEmoji, sendError } = context;
    const taruhan =
      context.taruhan || interaction.options?.getInteger?.("taruhan") || 0;
    const opponent =
      context.lawan || interaction.options?.getUser?.("lawan") || null;
    const isPvp = Boolean(opponent && !opponent.bot && opponent.id !== user.id);
    const mpIcon = mpEmoji || ui.getEmoji("medali_permainan");

    const gameId = genGameId("rps", user.id);
    setState(gameId, States.WAITING_INPUT);

    if (taruhan > 0) {
      const curMp = await arcadeContract.getBalance(user.id);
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

    const refundChallenger = async () => {
      if (taruhan > 0) {
        await cacheManager.incrementUserProfile(user.id, {
          medaliPermainan: taruhan,
        });
      }
    };

    const refundBoth = async () => {
      if (taruhan > 0) {
        await cacheManager.incrementUserProfile(user.id, {
          medaliPermainan: taruhan,
        });
        await cacheManager.incrementUserProfile(opponent.id, {
          medaliPermainan: taruhan,
        });
      }
    };

    // === MODE PvP ===
    if (isPvp) {
      const inviteRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(cid(gameId, "rps_accept"))
          .setLabel("Terima")
          .setEmoji(ui.parseEmoji(ui.getEmoji("ui_check")))
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(cid(gameId, "rps_decline"))
          .setLabel("Tolak")
          .setEmoji(ui.parseEmoji(ui.getEmoji("ui_cross")))
          .setStyle(ButtonStyle.Danger),
      );

      await interaction.editReply(
        buildContainerV2({
          accentColorHex: "#38BDF8",
          authorName: "Naura Arcade - Batu Gunting Kertas PvP",
          title: `${ui.getEmoji("sword")} Tantangan Suit PvP`,
          description:
            `<@${user.id}> menantang <@${opponent.id}> bermain **Batu Gunting Kertas**!\n\n` +
            `**Taruhan:** ${taruhan > 0 ? `${taruhan.toLocaleString("id-ID")} ${coinEmoji} *(saldo lawan dipotong saat menerima)*` : "Tanpa taruhan tambahan"}\n\n` +
            "Klik **Terima** untuk memulai (kedua pemain memilih secara rahasia!).",
          buttonsRow: [inviteRow],
          footerText: "Tantangan kedaluwarsa dalam 30 detik.",
        }),
      );

      const message = await interaction.fetchReply();
      let inviteResolved = false;

      const inviteCollector = message.createMessageComponentCollector({
        componentType: ComponentType.Button,
        filter: (i) => {
          const p = parseCid(i.customId);
          return i.user.id === opponent.id && p && p.gameId === gameId;
        },
        time: 30000,
      });

      inviteCollector.on("collect", async (i) => {
        if (inviteResolved) return;
        const parsed = parseCid(i.customId);
        if (!parsed) return;

        if (parsed.action === "rps_decline") {
          inviteResolved = true;
          inviteCollector.stop("declined");
          await refundChallenger();
          await i.update(
            buildContainerV2({
              accentColorHex: "#F59E0B",
              authorName: "Naura Arcade - Batu Gunting Kertas PvP",
              title: `${ui.getEmoji("ui_cross")} Tantangan Ditolak`,
              description:
                `<@${opponent.id}> menolak tantangan suit.` +
                (taruhan > 0 ? " Taruhan penantang dikembalikan." : ""),
              buttonsRow: [buildArcadeEndRow("rps")],
              footerText: ui.getFooter("core"),
            }),
          );
          return;
        }

        if (parsed.action !== "rps_accept") return;
        inviteResolved = true;

        if (taruhan > 0) {
          const oppMp = await arcadeContract.getBalance(opponent.id);
          if (oppMp < taruhan) {
            inviteCollector.stop("insufficient");
            await refundChallenger();
            await i.update(
              buildContainerV2({
                accentColorHex: "#EF4444",
                authorName: "Naura Arcade - Batu Gunting Kertas PvP",
                title: `${ui.getEmoji("mod_warn")} Saldo Lawan Kurang`,
                description: `<@${opponent.id}> tidak memiliki cukup MP (**${oppMp.toLocaleString("id-ID")} / ${taruhan.toLocaleString("id-ID")} MP**). Taruhan penantang dikembalikan.`,
                buttonsRow: [buildArcadeEndRow("rps")],
                footerText: ui.getFooter("core"),
              }),
            );
            return;
          }
          const oppDebit = await cacheManager.debitUserProfile(
            opponent.id,
            "medaliPermainan",
            taruhan,
          );
          if (!oppDebit || !oppDebit.ok) {
            inviteCollector.stop("escrow_fail");
            await refundChallenger();
            await i.update(
              buildContainerV2({
                accentColorHex: "#EF4444",
                authorName: "Naura Arcade - Batu Gunting Kertas PvP",
                title: `${ui.getEmoji("mod_warn")} Gagal Mengunci Taruhan`,
                description:
                  "Gagal memotong saldo lawan. Taruhan penantang dikembalikan.",
                buttonsRow: [buildArcadeEndRow("rps")],
                footerText: ui.getFooter("core"),
              }),
            );
            return;
          }
        }

        inviteCollector.stop("accepted");

        const picks = {};
        let matchFinished = false;
        const statusDesc = () => {
          const p1 = picks[user.id]
            ? `${ui.getEmoji("ui_check")} Terkunci`
            : `${ui.getEmoji("naura_uptime")} Memilih...`;
          const p2 = picks[opponent.id]
            ? `${ui.getEmoji("ui_check")} Terkunci`
            : `${ui.getEmoji("naura_uptime")} Memilih...`;
          return [
            "Pilih gerakanmu! Pilihanmu dirahasiakan sampai kedua pemain selesai memilih.",
            "",
            `> <@${user.id}>: ${p1}`,
            `> <@${opponent.id}>: ${p2}`,
            taruhan > 0
              ? `\nTotal Pot: **${(taruhan * 2).toLocaleString("id-ID")}** ${coinEmoji}`
              : "",
          ]
            .filter(Boolean)
            .join("\n");
        };

        await i.update(
          buildContainerV2({
            accentColorHex: "#38BDF8",
            authorName: "Naura Arcade - Batu Gunting Kertas PvP",
            title: `${ui.getEmoji("sword")} Tentukan Pilihan Rahasiamu!`,
            description: statusDesc(),
            buttonsRow: [buildChoiceRow(gameId, false)],
            footerText: "Waktu memilih: 30 detik",
          }),
        );

        const matchCollector = message.createMessageComponentCollector({
          componentType: ComponentType.Button,
          time: 30000,
        });

        matchCollector.on("collect", async (mi) => {
          if (matchFinished) return;
          const p = parseCid(mi.customId);
          if (!p || p.gameId !== gameId || !p.action.startsWith("rps_")) return;
          if (mi.user.id !== user.id && mi.user.id !== opponent.id) {
            return ui.sendError(mi, "err_sys_6", true);
          }

          const choice = p.action.split("_")[1];
          if (!["batu", "gunting", "kertas"].includes(choice)) return;

          if (picks[mi.user.id]) {
            return mi.reply({
              content: `${ui.getEmoji("ui_check")} Pilihanmu sudah terkunci! Menunggu lawan...`,
              flags: MessageFlags.Ephemeral,
            });
          }

          picks[mi.user.id] = choice;

          if (!(picks[user.id] && picks[opponent.id])) {
            await mi.reply({
              content: `${ui.getEmoji("ui_check")} Kamu memilih **${choice.toUpperCase()}** (rahasia). Menunggu lawan...`,
              flags: MessageFlags.Ephemeral,
            });
            await interaction
              .editReply(
                buildContainerV2({
                  accentColorHex: "#38BDF8",
                  authorName: "Naura Arcade - Batu Gunting Kertas PvP",
                  title: `${ui.getEmoji("sword")} Tentukan Pilihan Rahasiamu!`,
                  description: statusDesc(),
                  buttonsRow: [buildChoiceRow(gameId, false)],
                  footerText: "Waktu memilih: 30 detik",
                }),
              )
              .catch(() => {});
            return;
          }

          matchFinished = true;
          setState(gameId, States.FINISHED);
          matchCollector.stop("finished");

          const outcome = decideRpsWinner(picks[user.id], picks[opponent.id]);
          let title = `${ui.getEmoji("eco_trade")} HASIL SERI!`;
          let color = "#EAB308";
          let resultLine = "";

          if (outcome === "DRAW") {
            await rewardOnce(gameId, () =>
              ArcadeEngine.postGame(user.id, "rps", "draw"),
            );
            await ArcadeEngine.postGame(opponent.id, "rps", "draw");
            await refundBoth();
            resultLine = `Keduanya memilih **${picks[user.id].toUpperCase()}**! Hadiah seri **+5 ${mpIcon} MP**${taruhan > 0 ? " & taruhan dikembalikan." : "."}`;
          } else {
            const winner = outcome === "A" ? user : opponent;
            title = `${ui.getEmoji("ui_party")} PEMENANG: ${winner.username}`;
            color = "#22C55E";
            await rewardOnce(gameId, () =>
              ArcadeEngine.postGame(winner.id, "rps", "win"),
            );
            await cacheManager.incrementUserProfile(
              winner.id,
              "minigame_rpsWin",
              1,
            );
            if (taruhan > 0) {
              await cacheManager.incrementUserProfile(winner.id, {
                medaliPermainan: taruhan * 2,
              });
            }
            resultLine =
              `<@${winner.id}> memenangkan pertandingan!\n` +
              `Hadiah Arcade: **+25 ${mpIcon} MP**` +
              (taruhan > 0
                ? `\nMenang Taruhan: **+${(taruhan * 2).toLocaleString("id-ID")} ${coinEmoji}**`
                : "");
          }

          await mi.update(
            buildContainerV2({
              accentColorHex: color,
              authorName: "Naura Arcade - Batu Gunting Kertas PvP",
              title,
              description: [
                `> <@${user.id}>: **${picks[user.id].toUpperCase()}**`,
                `> <@${opponent.id}>: **${picks[opponent.id].toUpperCase()}**`,
                "",
                resultLine,
              ].join("\n"),
              buttonsRow: [buildArcadeEndRow("rps")],
              footerText: ui.getFooter("core"),
            }),
          );
        });

        matchCollector.on("end", async (_collected, reason) => {
          if (!matchFinished && reason === "time") {
            matchFinished = true;
            setState(gameId, States.EXPIRED);
            const p1Picked = Boolean(picks[user.id]);
            const p2Picked = Boolean(picks[opponent.id]);
            if (p1Picked === p2Picked) {
              await refundBoth();
              await interaction
                .editReply(
                  buildContainerV2({
                    accentColorHex: "#F59E0B",
                    authorName: "Naura Arcade - Batu Gunting Kertas PvP",
                    title: `${ui.getEmoji("ui_alarm")} Waktu Memilih Habis`,
                    description:
                      "Kedua pemain tidak menyelesaikan pilihan. Taruhan dikembalikan.",
                    buttonsRow: [buildArcadeEndRow("rps")],
                    footerText: ui.getFooter("core"),
                  }),
                )
                .catch(() => {});
              return;
            }
            const winner = p1Picked ? user : opponent;
            const loser = p1Picked ? opponent : user;
            await rewardOnce(gameId, () =>
              ArcadeEngine.postGame(winner.id, "rps", "win"),
            );
            if (taruhan > 0) {
              await cacheManager.incrementUserProfile(winner.id, {
                medaliPermainan: taruhan * 2,
              });
            }
            await interaction
              .editReply(
                buildContainerV2({
                  accentColorHex: "#F59E0B",
                  authorName: "Naura Arcade - Batu Gunting Kertas PvP",
                  title: `${ui.getEmoji("ui_alarm")} Lawan Kehabisan Waktu`,
                  description:
                    `<@${loser.id}> tidak memilih tepat waktu. <@${winner.id}> menang WO!` +
                    (taruhan > 0
                      ? ` Pot **+${(taruhan * 2).toLocaleString("id-ID")} ${coinEmoji}** diberikan.`
                      : ""),
                  buttonsRow: [buildArcadeEndRow("rps")],
                  footerText: ui.getFooter("core"),
                }),
              )
              .catch(() => {});
          }
        });
      });

      inviteCollector.on("end", async (_collected, reason) => {
        if (reason === "time" && !inviteResolved) {
          inviteResolved = true;
          await refundChallenger();
          await interaction
            .editReply(
              buildContainerV2({
                accentColorHex: "#F59E0B",
                authorName: "Naura Arcade - Batu Gunting Kertas PvP",
                title: `${ui.getEmoji("ui_alarm")} Tantangan Kedaluwarsa`,
                description:
                  `<@${opponent.id}> tidak merespons tepat waktu.` +
                  (taruhan > 0 ? " Taruhan penantang dikembalikan." : ""),
                buttonsRow: [buildArcadeEndRow("rps")],
                footerText: ui.getFooter("core"),
              }),
            )
            .catch(() => {});
        }
      });
      return;
    }

    // === MODE SOLO VS AI ===
    const payload = buildContainerV2({
      accentColorHex: ui.colors.primary || "#38BDF8",
      authorName: "Batu Gunting Kertas",
      iconURL: user.displayAvatarURL(),
      title: `${ui.getEmoji("arcade")} Batu Gunting Kertas`,
      description:
        `Kamu mempertaruhkan **${taruhan.toLocaleString("id-ID")}** ${coinEmoji}.\n` +
        "Silakan pilih gerakanmu dalam **15 detik**!",
      buttonsRow: [buildChoiceRow(gameId, false)],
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
      if (!parsed || parsed.gameId !== gameId) {
        return ui.sendError(i, "err_sys_6", true);
      }
      finished = true;
      setState(gameId, States.RESOLVING);
      const userChoice = parsed.action.split("_")[1];
      const choices = ["batu", "gunting", "kertas"];
      const botChoice = choices[Math.floor(Math.random() * choices.length)];
      const outcome = decideRpsWinner(userChoice, botChoice);

      let result = "";
      let color = "#EAB308";
      if (outcome === "DRAW") {
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "rps", "draw"),
        );
        await refundChallenger();
        result = `**SERI!** Kalian berdua memilih **${userChoice}**.\nHadiah Arcade: +5 ${mpIcon} MP (Seri)`;
      } else if (outcome === "A") {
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
          `**MENANG!** Bot memilih **${botChoice}**.\nHadiah Arcade: +25 ${mpIcon} MP` +
          (taruhan > 0
            ? ` | Menang taruhan **+${(taruhan * 2).toLocaleString("id-ID")}** ${coinEmoji}`
            : "");
        color = "#22C55E";
      } else {
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "rps", "loss"),
        );
        result =
          `**KALAH!** Bot memilih **${botChoice}**.\n` +
          (taruhan > 0
            ? `Kehilangan taruhan **-${taruhan.toLocaleString("id-ID")}** ${coinEmoji}. `
            : "") +
          "Coba lagi untuk menang MP!";
        color = "#EF4444";
      }

      setState(gameId, States.FINISHED);
      await i.update(
        buildContainerV2({
          accentColorHex: color,
          authorName: "Batu Gunting Kertas",
          title: `Pilihanmu: ${userChoice.toUpperCase()} | Bot: ${botChoice.toUpperCase()}`,
          description: result,
          buttonsRow: [buildArcadeEndRow("rps")],
          footerText: ui.getFooter("core"),
        }),
      );
      collector.stop("answered");
    });

    collector.on("end", async (_collected, reason) => {
      if (reason === "time" && !finished) {
        setState(gameId, States.EXPIRED);
        await refundChallenger();
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "rps", "loss"),
        );
        await interaction
          .editReply(
            buildContainerV2({
              accentColorHex: "#F59E0B",
              authorName: "Naura Arcade - Batu Gunting Kertas",
              title: `${ui.getEmoji("ui_alarm")} Waktu Memilih Habis`,
              expression: "sad",
              description:
                "Waktu memilih habis!" +
                (taruhan > 0 ? " Taruhan MP dikembalikan." : ""),
              buttonsRow: [buildArcadeEndRow("rps")],
              footerText: ui.getFooter("core"),
            }),
          )
          .catch(() => {});
      }
    });
  },
};
