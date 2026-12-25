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
  tryReset,
} = require("../../../src/arcade/arcadeSession");
const ArcadeEngine = require("../../../src/arcade/arcadeEngine");

function checkWin(b) {
  const wins = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];
  for (const w of wins) {
    if (b[w[0]] === b[w[1]] && b[w[1]] === b[w[2]]) return b[w[0]];
  }
  if (b.every((c) => c === "X" || c === "O")) return "DRAW";
  return null;
}

function buildBoardUI(gameId, b, disabled) {
  const rows = [];
  for (let i = 0; i < 3; i++) {
    const row = new ActionRowBuilder();
    for (let j = 0; j < 3; j++) {
      const idx = i * 3 + j;
      const val = b[idx];
      const btn = new ButtonBuilder()
        .setCustomId(cid(gameId, `ttt_${idx}`))
        .setDisabled(disabled || val === "X" || val === "O");
      if (val === "X") btn.setLabel("X").setStyle(ButtonStyle.Primary);
      else if (val === "O") btn.setLabel("O").setStyle(ButtonStyle.Danger);
      else btn.setLabel("-").setStyle(ButtonStyle.Secondary);
      row.addComponents(btn);
    }
    rows.push(row);
  }
  return rows;
}

module.exports = {
  name: "tictactoe",
  checkWin,
  async execute(interaction, context) {
    const { user, profile, coinEmoji, mpEmoji, sendError } = context;
    const taruhan =
      context.taruhan || interaction.options?.getInteger?.("taruhan") || 0;
    const opponent =
      context.lawan || interaction.options?.getUser?.("lawan") || null;
    const isPvp = Boolean(opponent && !opponent.bot && opponent.id !== user.id);
    const mpIcon = mpEmoji || ui.getEmoji("medali_permainan");

    const gameId = genGameId("tictactoe", user.id);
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

    const board = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const renderTtt = (desc, disabled, includeEndRow = false, color = null) => {
      const rows = buildBoardUI(gameId, board, disabled);
      if (includeEndRow) rows.push(buildArcadeEndRow("tictactoe"));
      return buildContainerV2({
        accentColorHex: color || ui.getColor("primary") || "#38BDF8",
        authorName: isPvp
          ? "Naura Arcade - Tic-Tac-Toe PvP"
          : "Naura Arcade - Tic-Tac-Toe",
        title: `${ui.getEmoji("arcade")} Tic-Tac-Toe`,
        description: desc,
        buttonsRow: rows,
        footerText: ui.getFooter("core"),
      });
    };

    // === MODE PvP ===
    if (isPvp) {
      const inviteRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(cid(gameId, "ttt_accept"))
          .setLabel("Terima")
          .setEmoji(ui.parseEmoji(ui.getEmoji("ui_check")))
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(cid(gameId, "ttt_decline"))
          .setLabel("Tolak")
          .setEmoji(ui.parseEmoji(ui.getEmoji("ui_cross")))
          .setStyle(ButtonStyle.Danger),
      );

      await interaction.editReply(
        buildContainerV2({
          accentColorHex: "#38BDF8",
          authorName: "Naura Arcade - Tic-Tac-Toe PvP",
          title: `${ui.getEmoji("sword")} Tantangan Tic-Tac-Toe`,
          description:
            `<@${user.id}> (**X**) menantang <@${opponent.id}> (**O**)!\n\n` +
            `**Taruhan:** ${taruhan > 0 ? `${taruhan.toLocaleString("id-ID")} ${coinEmoji} *(saldo lawan dipotong saat menerima)*` : "Tanpa taruhan tambahan"}\n\n` +
            "Klik **Terima** untuk memulai pertandingan dalam 30 detik.",
          buttonsRow: [inviteRow],
          footerText: ui.getFooter("core"),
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

        if (parsed.action === "ttt_decline") {
          inviteResolved = true;
          inviteCollector.stop("declined");
          await refundChallenger();
          await i.update(
            buildContainerV2({
              accentColorHex: "#F59E0B",
              authorName: "Naura Arcade - Tic-Tac-Toe PvP",
              title: `${ui.getEmoji("ui_cross")} Tantangan Ditolak`,
              description:
                `<@${opponent.id}> menolak tantangan.` +
                (taruhan > 0 ? " Taruhan penantang dikembalikan." : ""),
              buttonsRow: [buildArcadeEndRow("tictactoe")],
              footerText: ui.getFooter("core"),
            }),
          );
          return;
        }

        if (parsed.action !== "ttt_accept") return;
        inviteResolved = true;

        if (taruhan > 0) {
          const oppMp = await arcadeContract.getBalance(opponent.id);
          if (oppMp < taruhan) {
            inviteCollector.stop("insufficient");
            await refundChallenger();
            await i.update(
              buildContainerV2({
                accentColorHex: "#EF4444",
                authorName: "Naura Arcade - Tic-Tac-Toe PvP",
                title: `${ui.getEmoji("mod_warn")} Saldo Lawan Kurang`,
                description: `<@${opponent.id}> tidak memiliki cukup MP (**${oppMp.toLocaleString("id-ID")} / ${taruhan.toLocaleString("id-ID")} MP**). Taruhan penantang dikembalikan.`,
                buttonsRow: [buildArcadeEndRow("tictactoe")],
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
                authorName: "Naura Arcade - Tic-Tac-Toe PvP",
                title: `${ui.getEmoji("mod_warn")} Gagal Mengunci Taruhan`,
                description:
                  "Gagal memotong saldo lawan. Taruhan penantang dikembalikan.",
                buttonsRow: [buildArcadeEndRow("tictactoe")],
                footerText: ui.getFooter("core"),
              }),
            );
            return;
          }
        }

        inviteCollector.stop("accepted");

        let currentTurnId = user.id;
        let movesMade = 0;
        let matchFinished = false;

        await i.update(
          renderTtt(
            `<@${user.id}> (**X**) vs <@${opponent.id}> (**O**)\n` +
              (taruhan > 0
                ? `Total Pot: **${(taruhan * 2).toLocaleString("id-ID")}** ${coinEmoji}\n`
                : "") +
              `Giliran pertama: <@${currentTurnId}> (**X**)`,
            false,
          ),
        );

        const matchCollector = message.createMessageComponentCollector({
          componentType: ComponentType.Button,
          time: 60000,
        });

        matchCollector.on("collect", async (mi) => {
          if (matchFinished) return;
          const p = parseCid(mi.customId);
          if (!p || p.gameId !== gameId || !p.action.startsWith("ttt_")) return;
          if (mi.user.id !== user.id && mi.user.id !== opponent.id) {
            return ui.sendError(mi, "err_sys_7", true);
          }
          if (mi.user.id !== currentTurnId) {
            return mi.reply({
              content: `${ui.getEmoji("ui_alarm")} Sekarang giliran <@${currentTurnId}>!`,
              flags: MessageFlags.Ephemeral,
            });
          }

          const pos = parseInt(p.action.split("_")[1], 10);
          if (Number.isNaN(pos) || board[pos] === "X" || board[pos] === "O") {
            return mi.deferUpdate().catch(() => {});
          }

          const symbol = currentTurnId === user.id ? "X" : "O";
          board[pos] = symbol;
          movesMade++;
          tryReset(matchCollector, gameId);

          const status = checkWin(board);
          if (status) {
            matchFinished = true;
            setState(gameId, States.FINISHED);
            matchCollector.stop("finished");

            if (status === "DRAW") {
              await rewardOnce(gameId, () =>
                ArcadeEngine.postGame(user.id, "tictactoe", "draw"),
              );
              await ArcadeEngine.postGame(opponent.id, "tictactoe", "draw");
              await refundBoth();
              await mi.update(
                renderTtt(
                  `**SERI!** <@${user.id}> vs <@${opponent.id}> imbang (+5 MP masing-masing)` +
                    (taruhan > 0 ? "\nTaruhan dikembalikan." : ""),
                  true,
                  true,
                  "#EAB308",
                ),
              );
              return;
            }

            const winner = status === "X" ? user : opponent;
            const loser = status === "X" ? opponent : user;
            await rewardOnce(gameId, () =>
              ArcadeEngine.postGame(winner.id, "tictactoe", "win"),
            );
            await cacheManager.incrementUserProfile(
              winner.id,
              "minigame_tttWin",
              1,
            );
            if (taruhan > 0) {
              await cacheManager.incrementUserProfile(winner.id, {
                medaliPermainan: taruhan * 2,
              });
            }
            await mi.update(
              renderTtt(
                `${ui.getEmoji("ui_party")} **PEMENANG:** <@${winner.id}> (**${status}**)\n` +
                  `Lawan: <@${loser.id}>\n` +
                  `Hadiah Arcade: **+25 ${mpIcon} MP**` +
                  (taruhan > 0
                    ? `\nMenang Taruhan: **+${(taruhan * 2).toLocaleString("id-ID")} ${coinEmoji}**`
                    : ""),
                true,
                true,
                "#22C55E",
              ),
            );
            return;
          }

          currentTurnId = currentTurnId === user.id ? opponent.id : user.id;
          const nextSym = currentTurnId === user.id ? "X" : "O";
          await mi.update(
            renderTtt(
              `<@${user.id}> (**X**) vs <@${opponent.id}> (**O**)\nGiliran: <@${currentTurnId}> (**${nextSym}**)`,
              false,
            ),
          );
        });

        matchCollector.on("end", async (_collected, reason) => {
          if (!matchFinished && reason === "time") {
            matchFinished = true;
            setState(gameId, States.EXPIRED);
            if (movesMade === 0) {
              await refundBoth();
              await interaction
                .editReply(
                  renderTtt(
                    "Waktu habis sebelum ada langkah. Taruhan dikembalikan.",
                    true,
                    true,
                    "#F59E0B",
                  ),
                )
                .catch(() => {});
              return;
            }
            const winner = currentTurnId === user.id ? opponent : user;
            const loser = currentTurnId === user.id ? user : opponent;
            await rewardOnce(gameId, () =>
              ArcadeEngine.postGame(winner.id, "tictactoe", "win"),
            );
            if (taruhan > 0) {
              await cacheManager.incrementUserProfile(winner.id, {
                medaliPermainan: taruhan * 2,
              });
            }
            await interaction
              .editReply(
                renderTtt(
                  `${ui.getEmoji("ui_alarm")} <@${loser.id}> kehabisan waktu! <@${winner.id}> menang WO.` +
                    (taruhan > 0
                      ? ` Pot **+${(taruhan * 2).toLocaleString("id-ID")} ${coinEmoji}** diberikan.`
                      : ""),
                  true,
                  true,
                  "#F59E0B",
                ),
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
                authorName: "Naura Arcade - Tic-Tac-Toe PvP",
                title: `${ui.getEmoji("ui_alarm")} Tantangan Kedaluwarsa`,
                description:
                  `<@${opponent.id}> tidak merespons tepat waktu.` +
                  (taruhan > 0 ? " Taruhan penantang dikembalikan." : ""),
                buttonsRow: [buildArcadeEndRow("tictactoe")],
                footerText: ui.getFooter("core"),
              }),
            )
            .catch(() => {});
        }
      });
      return;
    }

    // === MODE SOLO VS AI ===
    await interaction.editReply(
      renderTtt(
        `Taruhan: **${taruhan.toLocaleString("id-ID")}** ${coinEmoji}\nKamu adalah **X**. Lawan AI bot **O**!`,
        false,
      ),
    );

    const message = await interaction.fetchReply();
    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 60000,
    });
    let validAnswers = 0;

    collector.on("collect", async (i) => {
      if (i.user.id !== user.id) return ui.sendError(i, "err_sys_7", true);
      const parsed = parseCid(i.customId);
      if (!parsed || parsed.gameId !== gameId) {
        return ui.sendError(i, "err_sys_7", true);
      }
      validAnswers++;
      if (validAnswers > 1) tryReset(collector, gameId);
      const pos = parseInt(parsed.action.split("_")[1], 10);
      if (board[pos] === "X" || board[pos] === "O") return;
      board[pos] = "X";
      let status = checkWin(board);
      if (!status) {
        const emptySpots = board.filter((s) => s !== "X" && s !== "O");
        if (emptySpots.length > 0) {
          const botMove =
            emptySpots[Math.floor(Math.random() * emptySpots.length)];
          board[botMove] = "O";
          status = checkWin(board);
        }
      }
      if (status) {
        setState(gameId, States.FINISHED);
        let msg = "";
        let color = "#22C55E";
        if (status === "X") {
          await rewardOnce(gameId, () =>
            ArcadeEngine.postGame(user.id, "tictactoe", "win"),
          );
          if (profile)
            profile.minigame_tttWin = (profile.minigame_tttWin || 0) + 1;
          await cacheManager.incrementUserProfile(
            user.id,
            "minigame_tttWin",
            1,
          );
          if (taruhan > 0) {
            await cacheManager.incrementUserProfile(user.id, {
              medaliPermainan: taruhan * 2,
            });
          }
          msg =
            `${ui.getEmoji("ui_party")} **KAMU MENANG!** +25 ${mpIcon} MP` +
            (taruhan > 0
              ? ` | Menang taruhan **+${(taruhan * 2).toLocaleString("id-ID")}** ${coinEmoji}`
              : "");
        } else if (status === "O") {
          color = "#EF4444";
          await rewardOnce(gameId, () =>
            ArcadeEngine.postGame(user.id, "tictactoe", "loss"),
          );
          msg =
            `${ui.getEmoji("ui_cross")} **KAMU KALAH!** Bot AI memenangkan ronde ini.` +
            (taruhan > 0
              ? ` Kehilangan taruhan **${taruhan.toLocaleString("id-ID")}** ${coinEmoji}.`
              : "");
        } else {
          color = "#EAB308";
          await rewardOnce(gameId, () =>
            ArcadeEngine.postGame(user.id, "tictactoe", "draw"),
          );
          await refundChallenger();
          msg =
            `${ui.getEmoji("eco_trade")} **SERI!** Permainan imbang, +5 ${mpIcon} MP` +
            (taruhan > 0 ? ", modal taruhan dikembalikan." : ".");
        }
        await i.update(renderTtt(msg, true, true, color));
        collector.stop("finished");
      } else {
        await i.update(
          renderTtt(
            taruhan > 0
              ? `Taruhan: **${taruhan.toLocaleString("id-ID")}** ${coinEmoji}\nGiliran berikutnya! Kamu **X** vs AI **O**.`
              : "Giliran berikutnya! Kamu **X** vs AI **O**.",
            false,
          ),
        );
      }
    });

    collector.on("end", async (_collected, reason) => {
      if (checkWin(board) === null && reason === "time") {
        setState(gameId, States.EXPIRED);
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "tictactoe", "loss"),
        );
        await interaction
          .editReply(
            renderTtt(
              "WAKTU HABIS! Kamu dianggap WO dan kehilangan taruhan.",
              true,
              true,
              "#F59E0B",
            ),
          )
          .catch(() => {});
      }
    });
  },
};
