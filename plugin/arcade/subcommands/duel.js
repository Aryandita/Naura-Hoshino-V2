"use strict";

const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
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

module.exports = {
  name: "duel",
  async execute(interaction, context) {
    const { user, coinEmoji, mpEmoji, sendError } = context;
    const opponent =
      context.lawan || interaction.options?.getUser?.("lawan") || null;
    const taruhan =
      context.taruhan || interaction.options?.getInteger?.("taruhan") || 0;
    const gameId = genGameId("duel", user.id);
    setState(gameId, States.WAITING_INPUT);

    if (!opponent) {
      return sendError(
        "Harap tentukan pemain yang ingin kamu tantang duel! Contoh: `/arcade play game:duel lawan:@user`",
      );
    }
    if (opponent.bot) return sendError("Kamu tidak bisa menantang mesin/bot!");
    if (opponent.id === user.id) {
      return sendError("Kamu tidak bisa menantang dirimu sendiri!");
    }

    const mpIcon = mpEmoji || ui.getEmoji("medali_permainan");

    // Safe escrow: debit ONLY challenger upfront. Opponent is debited ONLY upon clicking Terima!
    if (taruhan > 0) {
      const userMp = await arcadeContract.getBalance(user.id);
      if (userMp < taruhan) {
        return sendError(
          `Saldo Medali Permainan (MP) kamu tidak cukup untuk bertaruh sebesar **${taruhan.toLocaleString("id-ID")}** ${coinEmoji}! (Saldo: ${userMp.toLocaleString("id-ID")} ${mpIcon})`,
        );
      }
      const debitRes = await cacheManager.debitUserProfile(
        user.id,
        "medaliPermainan",
        taruhan,
      );
      if (!debitRes || !debitRes.ok) {
        return sendError("Gagal memotong taruhan MP penantang di muka.");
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

    const rowInvite = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(cid(gameId, "duel_accept"))
        .setLabel("Terima")
        .setEmoji(ui.parseEmoji(ui.getEmoji("ui_check")))
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(cid(gameId, "duel_decline"))
        .setLabel("Tolak")
        .setEmoji(ui.parseEmoji(ui.getEmoji("ui_cross")))
        .setStyle(ButtonStyle.Danger),
    );

    const invitePayload = buildContainerV2({
      accentColorHex: ui.colors.primary || "#38BDF8",
      authorName: "Naura Arcade - Duel PvP",
      title: `${ui.getEmoji("sword")} TANTANGAN DUEL`,
      description:
        `<@${user.id}> menantang <@${opponent.id}> untuk duel matematika kecepatan!\n\n` +
        `**Taruhan:** ${taruhan > 0 ? `${taruhan.toLocaleString("id-ID")} ${coinEmoji} *(saldo lawan baru dipotong saat menerima)*` : "Tanpa taruhan tambahan"}\n\n` +
        "Apakah kamu berani menerima tantangan ini?",
      buttonsRow: rowInvite,
      footerText: "Tantangan ini akan kedaluwarsa dalam 30 detik.",
    });

    const response = await interaction.editReply({
      ...invitePayload,
      fetchReply: true,
    });

    const collectorInvite = response.createMessageComponentCollector({
      filter: (i) => {
        const p = parseCid(i.customId);
        return i.user.id === opponent.id && p && p.gameId === gameId;
      },
      time: 30000,
    });

    let invited = false;
    collectorInvite.on("collect", async (i) => {
      if (invited) return;
      const parsed = parseCid(i.customId);
      if (!parsed) return;

      if (parsed.action === "duel_decline") {
        invited = true;
        await refundChallenger();
        await i.update(
          buildContainerV2({
            accentColorHex: "#F59E0B",
            authorName: "Naura Arcade - Duel PvP",
            title: `${ui.getEmoji("ui_cross")} Tantangan Duel Ditolak`,
            expression: "sad",
            description:
              `<@${opponent.id}> menolak tantangan duel.` +
              (taruhan > 0
                ? ` Taruhan penantang **${taruhan.toLocaleString("id-ID")} ${mpIcon} MP** telah dikembalikan.`
                : ""),
            buttonsRow: [buildArcadeEndRow("duel")],
            footerText: ui.getFooter("core"),
          }),
        );
        collectorInvite.stop("declined");
        return;
      }

      if (parsed.action !== "duel_accept") return;
      invited = true;

      // Debit opponent atomically ONLY upon acceptance
      if (taruhan > 0) {
        const oppMp = await arcadeContract.getBalance(opponent.id);
        if (oppMp < taruhan) {
          await refundChallenger();
          await i.update(
            buildContainerV2({
              accentColorHex: "#EF4444",
              authorName: "Naura Arcade - Duel PvP",
              title: `${ui.getEmoji("mod_warn")} Saldo Lawan Tidak Cukup`,
              description:
                `<@${opponent.id}> tidak memiliki cukup MP (**${oppMp.toLocaleString("id-ID")} / ${taruhan.toLocaleString("id-ID")} MP**). ` +
                "Taruhan penantang telah dikembalikan.",
              buttonsRow: [buildArcadeEndRow("duel")],
              footerText: ui.getFooter("core"),
            }),
          );
          collectorInvite.stop("insufficient");
          return;
        }
        const oppDebit = await cacheManager.debitUserProfile(
          opponent.id,
          "medaliPermainan",
          taruhan,
        );
        if (!oppDebit || !oppDebit.ok) {
          await refundChallenger();
          await i.update(
            buildContainerV2({
              accentColorHex: "#EF4444",
              authorName: "Naura Arcade - Duel PvP",
              title: `${ui.getEmoji("mod_warn")} Gagal Mengunci Taruhan`,
              description:
                "Gagal memotong saldo taruhan lawan. Taruhan penantang telah dikembalikan.",
              buttonsRow: [buildArcadeEndRow("duel")],
              footerText: ui.getFooter("core"),
            }),
          );
          collectorInvite.stop("escrow_fail");
          return;
        }
      }

      await i.deferUpdate();
      collectorInvite.stop("accepted");

      const num1 = Math.floor(Math.random() * 50) + 10;
      const num2 = Math.floor(Math.random() * 50) + 10;
      const answer = num1 + num2;
      const opts = [
        ...new Set([
          answer,
          answer + Math.floor(Math.random() * 5) + 1,
          answer - Math.floor(Math.random() * 5) - 1,
          answer + 10,
        ]),
      ];
      while (opts.length < 4) opts.push(answer + opts.length * 3 + 2);
      opts.sort(() => Math.random() - 0.5);

      const rowGame = new ActionRowBuilder().addComponents(
        opts.map((opt) =>
          new ButtonBuilder()
            .setCustomId(cid(gameId, `duel_${opt}`))
            .setLabel(opt.toString())
            .setStyle(ButtonStyle.Primary),
        ),
      );

      await interaction.editReply(
        buildContainerV2({
          accentColorHex: "#EF4444",
          authorName: "Naura Arcade - Duel PvP",
          title: `${ui.getEmoji("sword")} DUEL DIMULAI: SIAPA CEPAT DIA DAPAT!`,
          description:
            `Berapa hasil dari: **${num1} + ${num2}** ?\n\n` +
            "Siapa pun yang menekan jawaban benar lebih dulu akan menang!",
          buttonsRow: rowGame,
          footerText: "Waktu menjawab: 15 detik",
        }),
      );

      const gameCollector = response.createMessageComponentCollector({
        filter: (gi) => {
          const p = parseCid(gi.customId);
          return (
            (gi.user.id === user.id || gi.user.id === opponent.id) &&
            p &&
            p.gameId === gameId
          );
        },
        time: 15000,
      });

      let gameDone = false;
      gameCollector.on("collect", async (gi) => {
        if (gameDone) return;
        const p = parseCid(gi.customId);
        if (!p) return;
        const chosen = parseInt(p.action.split("_")[1], 10);
        const winner = gi.user;

        if (chosen === answer) {
          gameDone = true;
          setState(gameId, States.FINISHED);
          gameCollector.stop("win");
          await gi.deferUpdate().catch(() => {});
          await cacheManager.incrementUserProfile(winner.id, {
            minigame_duelScore: 10,
          });
          await rewardOnce(gameId, () =>
            ArcadeEngine.postGame(winner.id, "duel", "win"),
          );
          if (taruhan > 0) {
            await cacheManager.incrementUserProfile(winner.id, {
              medaliPermainan: taruhan * 2,
            });
          }
          await interaction.editReply(
            buildContainerV2({
              accentColorHex: "#22C55E",
              authorName: "Naura Arcade - Duel PvP",
              expression: "cheers",
              title: `${ui.getEmoji("ui_party")} PEMENANG DUEL`,
              description:
                `Tembakan cepat dari <@${winner.id}> tepat sasaran!\n\n` +
                `**Jawaban Benar:** ${answer}\n\n` +
                "**Hadiah Pemenang:**\n" +
                "> +10 Poin Duel\n" +
                `> +${ArcadeEngine.getConfig("duel").win} ${mpIcon} MP (Arcade)\n` +
                (taruhan > 0
                  ? `> +${(taruhan * 2).toLocaleString("id-ID")} ${coinEmoji} (Taruhan)`
                  : "> Tidak ada taruhan tambahan"),
              buttonsRow: [buildArcadeEndRow("duel")],
              footerText: ui.getFooter("core"),
            }),
          );
        } else {
          await ui.sendError(gi, "err_sys_4", true);
        }
      });

      gameCollector.on("end", async (_collected, reason) => {
        if (reason === "time" && !gameDone) {
          setState(gameId, States.EXPIRED);
          await refundBoth();
          await rewardOnce(gameId, () =>
            ArcadeEngine.postGame(user.id, "duel", "loss"),
          );
          await interaction
            .editReply(
              buildContainerV2({
                accentColorHex: "#F59E0B",
                authorName: "Naura Arcade - Duel PvP",
                title: `${ui.getEmoji("ui_alarm")} Pertandingan Dibatalkan`,
                expression: "sad",
                description:
                  "Pertandingan dibatalkan karena waktu habis, tidak ada yang menjawab." +
                  (taruhan > 0 ? " Taruhan MP kedua pemain dikembalikan." : ""),
                buttonsRow: [buildArcadeEndRow("duel")],
                footerText: ui.getFooter("core"),
              }),
            )
            .catch(() => {});
        }
      });
    });

    collectorInvite.on("end", async (_collected, reason) => {
      if (reason === "time" && !invited) {
        await refundChallenger();
        await interaction
          .editReply(
            buildContainerV2({
              accentColorHex: "#F59E0B",
              authorName: "Naura Arcade - Duel PvP",
              title: `${ui.getEmoji("ui_alarm")} Tantangan Kedaluwarsa`,
              expression: "sad",
              description:
                `<@${opponent.id}> terlalu lama merespons. Tantangan dibatalkan.` +
                (taruhan > 0
                  ? ` Taruhan penantang **${taruhan.toLocaleString("id-ID")} ${mpIcon} MP** dikembalikan.`
                  : ""),
              buttonsRow: [buildArcadeEndRow("duel")],
              footerText: ui.getFooter("core"),
            }),
          )
          .catch(() => {});
      }
    });
  },
};
