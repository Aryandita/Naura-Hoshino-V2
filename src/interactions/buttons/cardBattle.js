"use strict";

const { AttachmentBuilder, MessageFlags } = require("discord.js");
const redisManager = require("../../managers/redisManager");
const CardBattleV2Engine = require("../../card/cardBattleV2Engine");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const UserCardDeck = require("../../models/UserCardDeck");
const currency = require("../../survival/engines/currency");
const ui = require("../../config/ui");
const canvasWorkerPool = require("../../canvas/canvasWorkerPool");
const {
  buildMiniBattleState,
  syncCardFromFighter,
  applyPvpVictoryStats,
  buildCardBattleActionRow,
} = require("../helpers/cardBattleHelpers");

module.exports = [
  {
    prefix: "card_battle_",
    label: "card-battle",
    defer: false,
    async handler(interaction) {
      const parts = interaction.customId.split("_");
      const action = parts[2]; // atk, skill, def, burst, forfeit
      const sessionId = parts.slice(3).join("_");

      const sessionRaw = await redisManager.get(`card:battle:${sessionId}`);
      if (!sessionRaw) {
        return interaction.reply({
          content: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Sesi pertempuran kartu sudah berakhir atau kedaluwarsa.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const session = JSON.parse(sessionRaw);
      const isP1 = interaction.user.id === session.p1UserId;
      const isP2 = interaction.user.id === session.p2UserId;

      if (!isP1 && !isP2) {
        return interaction.reply({
          content: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Anda bukan peserta dalam pertempuran kartu ini.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const expectedUser =
        session.turn === 1 ? session.p1UserId : session.p2UserId;
      if (interaction.user.id !== expectedUser && action !== "forfeit") {
        return interaction.reply({
          content: `${ui.getEmoji("clock") || "⏳"} Tunggu giliran Anda!`,
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferUpdate();

      if (action === "forfeit") {
        await redisManager.del(`card:battle:${sessionId}`);
        const winnerName = isP1
          ? session.p2User.username
          : session.p1User.username;
        const winnerId = isP1 ? session.p2UserId : session.p1UserId;
        const loserId = isP1 ? session.p1UserId : session.p2UserId;

        if (!session.isPvE) {
          try {
            await applyPvpVictoryStats(winnerId, loserId, session.betAmount);
          } catch (e) {
            // Defensif: jangan biarkan error database menggagalkan pesan surrender
          }
        }

        const container = buildContainerV2({
          title: `${ui.getEmoji("flag_white") || "🏳️"} Pertempuran Kartu Berakhir (Menyerah)`,
          description: `${interaction.user.username} menyerah! **${winnerName}** memenangkan duel kartu ini!`,
          color: 0xffb6c1,
          authorName: "Naura Card TCG Arena",
          footerText: ui.getFooter("utility"),
        });

        return interaction.editReply(container);
      }

      const attacker = session.turn === 1 ? session.p1Card : session.p2Card;
      const defender = session.turn === 1 ? session.p2Card : session.p1Card;
      const attackerUser = session.turn === 1 ? session.p1User : session.p2User;
      const defenderUser = session.turn === 1 ? session.p2User : session.p1User;
      const oppId = session.turn === 1 ? session.p2UserId : session.p1UserId;

      let actionType = "ATTACK";
      if (action === "skill") actionType = "SKILL";
      if (action === "def") actionType = "GUARD";
      if (action === "burst") actionType = "BURST";

      const mockBattleState = buildMiniBattleState({
        roundNumber: session.roundNumber,
        activeUserId: interaction.user.id,
        activeUser: attackerUser,
        activeCard: attacker,
        opponentId: oppId,
        opponentUser: defenderUser,
        opponentCard: defender,
      });

      const turnRes = { log: "", isDefenderFainted: false };

      try {
        const afterActionState = CardBattleV2Engine.processAction(
          mockBattleState,
          interaction.user.id,
          actionType,
        );

        syncCardFromFighter(
          attacker,
          afterActionState.fighters[interaction.user.id],
          true,
        );
        syncCardFromFighter(defender, afterActionState.fighters[oppId], false);

        turnRes.log = afterActionState.combatLogs.join("\n");
        turnRes.isDefenderFainted = afterActionState.isFinished;
      } catch (err) {
        turnRes.log = `${ui.getEmoji("mod_warn")} ${err.message}`;
      }

      session.roundNumber = (session.roundNumber || 1) + 1;

      if (turnRes.isDefenderFainted || defender.currentHp <= 0) {
        await redisManager.del(`card:battle:${sessionId}`);
        const winnerId =
          session.turn === 1 ? session.p1UserId : session.p2UserId;
        const loserId =
          session.turn === 1 ? session.p2UserId : session.p1UserId;
        const winnerUser = session.turn === 1 ? session.p1User : session.p2User;
        const loserUser = session.turn === 1 ? session.p2User : session.p1User;

        let eloText = "Mendapatkan +25 ELO Points & Kebanggaan!";

        if (!session.isPvE) {
          ({ eloText } = await applyPvpVictoryStats(
            winnerId,
            loserId,
            session.betAmount,
          ));
        } else if (session.isTower) {
          const [deck] = await UserCardDeck.findOrCreate({
            where: { userId: winnerId },
          });
          deck.towerFloor += 1;
          if (deck.towerFloor > deck.highestFloor)
            deck.highestFloor = deck.towerFloor;
          await deck.save({ fields: ["towerFloor", "highestFloor"] });

          const frags = session.towerFloor * 50;
          await currency.reward("sukamajuCoins", { userId: winnerId }, frags);
        }

        const endBuffer = await canvasWorkerPool.runTask("renderCardBattle", {
          p1: session.p1Card,
          p2: session.p2Card,
          p1User: session.p1User,
          p2User: session.p2User,
          turnLog: `${turnRes.log}\n${ui.getEmoji("trophy") || "🏆"} **${winnerUser.username} KELUAR SEBAGAI PEMENANG!**`,
          roundNumber: session.roundNumber,
        });

        const attachment = new AttachmentBuilder(endBuffer, {
          name: "card-clash-victory.png",
        });
        const container = buildContainerV2({
          title: `${ui.getEmoji("trophy") || `${ui.getEmoji("badge_gold") || "🏆"}`} Victory in Card Clash!`,
          description: `Pertarungan sengit telah usai!\n\n${ui.getEmoji("crown") || `${ui.getEmoji("admin") || "👑"}`} **Pemenang:** <@${winnerId}>\n${ui.getEmoji("skull") || "💀"} **Gugur:** ${loserUser.username}\n${ui.getEmoji("book") || "📜"} **Prestasi:** ${session.isTower ? `Menaklukkan Lantai ${session.towerFloor} Tower of Babel!` : eloText}`,
          color: 0xffd700,
          authorName: "Naura TCG Arena Champion",
          bannerAttachmentName: attachment?.name,
          files: attachment ? [attachment] : [],
          footerText: ui.getFooter("utility"),
        });

        return interaction.editReply(container);
      }

      session.turn = session.turn === 1 ? 2 : 1;

      if (session.isPvE && session.turn === 2) {
        const aiAction =
          session.p2Card.energy >= 5
            ? "BURST"
            : session.p2Card.energy >= (session.p2Card.skill.energyCost || 3)
              ? "SKILL"
              : Math.random() < 0.25
                ? "GUARD"
                : "ATTACK";

        const mockAiState = buildMiniBattleState({
          roundNumber: session.roundNumber,
          activeUserId: session.p2UserId,
          activeUser: session.p2User,
          activeCard: session.p2Card,
          opponentId: session.p1UserId,
          opponentUser: session.p1User,
          opponentCard: session.p1Card,
        });

        const aiStateResult = CardBattleV2Engine.processAction(
          mockAiState,
          session.p2UserId,
          aiAction,
        );

        syncCardFromFighter(
          session.p2Card,
          aiStateResult.fighters[session.p2UserId],
          false,
        );
        syncCardFromFighter(
          session.p1Card,
          aiStateResult.fighters[session.p1UserId],
          false,
        );

        turnRes.log += `\n${ui.getEmoji("robot") || "🤖"} ${aiStateResult.combatLogs.join("\n")}`;

        if (aiStateResult.isFinished || session.p1Card.currentHp <= 0) {
          await redisManager.del(`card:battle:${sessionId}`);
          const endBuffer = await canvasWorkerPool.runTask("renderCardBattle", {
            p1: session.p1Card,
            p2: session.p2Card,
            p1User: session.p1User,
            p2User: session.p2User,
            turnLog: `${turnRes.log}\n${ui.getEmoji("skull") || "💀"} **${session.p1User.username} Telah Dikalahkan!**`,
            roundNumber: session.roundNumber,
          });

          const attachment = new AttachmentBuilder(endBuffer, {
            name: "card-clash-defeat.png",
          });
          const container = buildContainerV2({
            title: `${ui.getEmoji("skull") || "💀"} Defeat in Tower of Babel`,
            description: `Kartu Anda telah tumbang di Lantai ${session.towerFloor}.\nPerkuat deck dan tingkatkan kualitas kartu Anda untuk menantang kembali!`,
            color: 0xff0000,
            authorName: "Tower of Babel",
            bannerAttachmentName: attachment?.name,
            files: attachment ? [attachment] : [],
            footerText: ui.getFooter("utility"),
          });

          return interaction.editReply(container);
        }

        session.turn = 1;
      }

      await redisManager.set(
        `card:battle:${sessionId}`,
        JSON.stringify(session),
        "EX",
        600,
      );

      const arenaBuffer = await canvasWorkerPool.runTask("renderCardBattle", {
        p1: session.p1Card,
        p2: session.p2Card,
        p1User: session.p1User,
        p2User: session.p2User,
        turnLog: turnRes.log,
        roundNumber: session.roundNumber,
      });

      const attachment = new AttachmentBuilder(arenaBuffer, {
        name: "card-clash-live.png",
      });

      const nextUser = session.turn === 1 ? session.p1User : session.p2User;
      const nextCard = session.turn === 1 ? session.p1Card : session.p2Card;
      const actionRow = buildCardBattleActionRow(sessionId, nextCard);

      const container = buildContainerV2({
        title: `${ui.getEmoji("battle") || `${ui.getEmoji("arcade_duel") || "⚔️"}`} Giliran: ${nextUser.username}`,
        description: `Pilih aksi bertarung Anda untuk ronde ke-${session.roundNumber}!\n${ui.getEmoji("stamina") || "⚡"} **Energy:** ${nextCard.energy}/${nextCard.maxEnergy || 10} | ${ui.getEmoji("shield") || `${ui.getEmoji("mod_shield") || "🛡️"}`} **Shield:** ${nextCard.shield || 0}`,
        color: 0xffb6c1,
        authorName: "Naura TCG Card Clash V2",
        bannerAttachmentName: attachment?.name,
        files: attachment ? [attachment] : [],
        buttonsRow: actionRow,
        footerText: ui.getFooter("utility"),
      });

      return interaction.editReply(container);
    },
  },
];
