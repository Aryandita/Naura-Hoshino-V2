"use strict";

const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const redisManager = require("../../managers/redisManager");
const CardBattleV2Engine = require("../../card/cardBattleV2Engine");
const UserCardDeck = require("../../models/UserCardDeck");
const currency = require("../../survival/engines/currency");
const ui = require("../../config/ui");

function ensureCardCombatDefaults(card) {
  if (card.shield === undefined) card.shield = 0;
  if (card.energy === undefined) card.energy = 2;
  if (card.maxEnergy === undefined) card.maxEnergy = 10;
}

function buildMiniBattleState({
  roundNumber,
  activeUserId,
  activeUser,
  activeCard,
  opponentId,
  opponentUser,
  opponentCard,
}) {
  ensureCardCombatDefaults(activeCard);
  ensureCardCombatDefaults(opponentCard);

  return {
    turn: roundNumber || 1,
    activeUserId,
    fighters: {
      [activeUserId]: {
        userId: activeUserId,
        username: activeUser.username,
        card: activeCard,
        currentHp: activeCard.currentHp,
        maxHp: activeCard.maxHp,
        shield: activeCard.shield || 0,
        energy: activeCard.energy || 2,
        maxEnergy: activeCard.maxEnergy || 10,
        comboHistory: activeCard.comboHistory || [],
      },
      [opponentId]: {
        userId: opponentId,
        username: opponentUser.username,
        card: opponentCard,
        currentHp: opponentCard.currentHp,
        maxHp: opponentCard.maxHp,
        shield: opponentCard.shield || 0,
        energy: opponentCard.energy || 2,
        maxEnergy: opponentCard.maxEnergy || 10,
        comboHistory: opponentCard.comboHistory || [],
      },
    },
    combatLogs: [],
    isFinished: false,
    winnerUserId: null,
  };
}

function syncCardFromFighter(card, fighter, includeCombo = false) {
  card.currentHp = fighter.currentHp;
  card.shield = fighter.shield;
  card.energy = fighter.energy;
  if (includeCombo) {
    card.comboHistory = fighter.comboHistory;
  }
}

async function applyPvpVictoryStats(winnerId, loserId, betAmount = 0) {
  const [wDeck] = await UserCardDeck.findOrCreate({
    where: { userId: winnerId },
  });
  const [lDeck] = await UserCardDeck.findOrCreate({
    where: { userId: loserId },
  });

  const currentWinnerElo = wDeck.eloRating || 1000;
  const currentLoserElo = lDeck.eloRating || 1000;
  const eloCalc = CardBattleV2Engine.calculateElo(
    currentWinnerElo,
    currentLoserElo,
  );

  wDeck.wins += 1;
  wDeck.eloRating = eloCalc.winnerNewElo;
  await wDeck.save({ fields: ["wins", "eloRating"] });

  lDeck.losses += 1;
  lDeck.eloRating = eloCalc.loserNewElo;
  await lDeck.save({ fields: ["losses", "eloRating"] });

  if (redisManager.isReady) {
    await redisManager.zAdd(
      "card:ranked:ladder",
      eloCalc.winnerNewElo,
      winnerId,
    );
    await redisManager.zAdd("card:ranked:ladder", eloCalc.loserNewElo, loserId);
  }

  if (betAmount > 0) {
    await currency.reward("sukamajuCoins", { userId: winnerId }, betAmount * 2);
  }

  const rankTier = CardBattleV2Engine.getRankTier(eloCalc.winnerNewElo);
  return {
    eloCalc,
    eloText: `Peringkat: ${rankTier.icon} **${rankTier.name}** (+${eloCalc.winnerDelta} Elo -> **${eloCalc.winnerNewElo}**)`,
  };
}

function buildCardBattleActionRow(sessionId, nextCard) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`card_battle_atk_${sessionId}`)
      .setLabel("Attack")
      .setEmoji(ui.parseEmoji(ui.getEmoji("battle")) || { name: "⚔️" })
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`card_battle_skill_${sessionId}`)
      .setLabel(`Skill (${nextCard.skill ? nextCard.skill.name : "Skill"})`)
      .setEmoji(ui.parseEmoji(ui.getEmoji("sparkles")) || { name: "✨" })
      .setStyle(ButtonStyle.Success)
      .setDisabled(
        nextCard.energy < (nextCard.skill ? nextCard.skill.energyCost || 3 : 3),
      ),
    new ButtonBuilder()
      .setCustomId(`card_battle_def_${sessionId}`)
      .setLabel("Guard")
      .setEmoji(ui.parseEmoji(ui.getEmoji("shield")) || { name: "🛡️" })
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`card_battle_burst_${sessionId}`)
      .setLabel("Burst")
      .setEmoji(ui.parseEmoji(ui.getEmoji("magic")) || { name: "🌌" })
      .setStyle(ButtonStyle.Primary)
      .setDisabled(nextCard.energy < 5),
    new ButtonBuilder()
      .setCustomId(`card_battle_forfeit_${sessionId}`)
      .setLabel("Forfeit")
      .setEmoji(ui.parseEmoji(ui.getEmoji("flag_white")) || { name: "🏳️" })
      .setStyle(ButtonStyle.Danger),
  );
}

module.exports = {
  buildMiniBattleState,
  syncCardFromFighter,
  applyPvpVictoryStats,
  buildCardBattleActionRow,
};
