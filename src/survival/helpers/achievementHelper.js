"use strict";

const { AttachmentBuilder, MessageFlags } = require("discord.js");
const UserAchievement = require("../../models/UserAchievement");
const cacheManager = require("../../managers/cacheManager");
const achievementsPool = require("../data/achievementsData");
const canvasWorkerPool = require("../../canvas/canvasWorkerPool");
const { logger } = require("../../managers/logger");
const ui = require("../../config/ui");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");

const IMAGE_NAME = "achievement.png";

function e(name, fallback) {
  return ui.getEmoji(name) || fallback;
}

const MYTHIC_IDS = new Set(
  achievementsPool.filter((a) => a.tier === "mythic").map((a) => a.id),
);
const GOLD_IDS = new Set(
  achievementsPool.filter((a) => a.tier === "gold").map((a) => a.id),
);

function tierSourceFor(achievementId) {
  if (MYTHIC_IDS.has(achievementId)) return "achievement_mythic";
  if (GOLD_IDS.has(achievementId)) return "achievement_gold";
  return null;
}

/**
 * Mencairkan hadiah one-time achievement secara atomik ke dompet user.
 * Penulisan survival memakai `{ silent: true }` agar tidak memicu decay updatedAt.
 *
 * @param {string} userId
 * @param {object} achievement
 * @returns {Promise<{ granted: boolean, rewards: object, label: string }>}
 */
async function grantAchievementRewards(userId, achievement) {
  const rewards = achievement?.rewards || {};
  if (!userId || Object.keys(rewards).length === 0) {
    return { granted: false, rewards: {}, label: "" };
  }

  try {
    const survivalIncrements = {};
    if (rewards.sc > 0) survivalIncrements.sukamajuCoins = Number(rewards.sc);
    if (rewards.vb > 0)
      survivalIncrements.scholarshipVouchers = Number(rewards.vb);
    if (rewards.ba > 0) survivalIncrements.adishaDiamonds = Number(rewards.ba);

    if (Object.keys(survivalIncrements).length > 0) {
      await cacheManager.incrementUserSurvival(userId, survivalIncrements, {
        silent: true,
      });
    }

    const profileIncrements = {};
    if (rewards.pd > 0) profileIncrements.pratamaDollars = Number(rewards.pd);
    if (rewards.mp > 0) profileIncrements.medaliPermainan = Number(rewards.mp);

    if (Object.keys(profileIncrements).length > 0) {
      await cacheManager.incrementUserProfile(userId, profileIncrements);
    }

    return {
      granted: true,
      rewards,
      label:
        achievement.rewardLabel || achievementsPool.formatRewardLabel(rewards),
    };
  } catch (err) {
    logger.error(
      `[AchievementHelper] Gagal mencairkan hadiah ${achievement?.id} untuk ${userId}:`,
      err?.message || err,
    );
    return { granted: false, rewards: {}, label: "" };
  }
}

/**
 * Membuka achievement untuk user, mencairkan hadiah atomik sekali-dapat,
 * dan mengirim notifikasi kartu Canvas Components V2.
 *
 * @param {Object} interaction - Discord Interaction object
 * @param {String} achievementId - ID achievement dari SSOT achievementsData
 */
async function unlockAchievement(interaction, achievementId) {
  try {
    const achievement = achievementsPool.getById(achievementId);
    if (!achievement) return;

    const [userAch] = await UserAchievement.findOrCreate({
      where: { userId: interaction.user.id },
    });

    const unlocked = Array.isArray(userAch.unlockedAchievements)
      ? [...userAch.unlockedAchievements]
      : [];
    if (unlocked.includes(achievementId)) {
      return;
    }

    unlocked.push(achievementId);
    userAch.unlockedAchievements = unlocked;
    if (!userAch.activeTitle) {
      userAch.activeTitle = achievementId;
    }
    userAch.changed?.("unlockedAchievements", true);
    await userAch.save({ fields: ["unlockedAchievements", "activeTitle"] });

    const rewardResult = await grantAchievementRewards(
      interaction.user.id,
      achievement,
    );

    const files = [];
    let bannerName;
    try {
      const buffer = await canvasWorkerPool.execute({
        task: "renderAchievement",
        payload: {
          user: interaction.user,
          title: achievement.title,
          subtitle: achievement.description,
          badgeColor: achievement.color,
        },
        userId: interaction.user.id,
      });
      files.push(new AttachmentBuilder(buffer, { name: IMAGE_NAME }));
      bannerName = IMAGE_NAME;
    } catch (err) {
      logger.error("[AchievementHelper] Gagal merender kartu pencapaian:", err);
    }

    const tierMeta =
      achievementsPool.TIERS[achievement.tier] || achievementsPool.TIERS.bronze;
    const lines = [
      `Selamat <@${interaction.user.id}>! Kamu berhasil membuka pencapaian baru.`,
      "",
      `${achievement.emoji || e("trophy", "🏆")} **${achievement.title}** (${tierMeta.label})`,
      `*${achievement.description}*`,
    ];

    if (rewardResult.label) {
      lines.push(
        "",
        `${e("gift", "🎁")} **Hadiah Dicairkan:** \`${rewardResult.label}\``,
      );
    }

    const payload = buildContainerV2({
      accentColorHex: achievement.color || ui.getColor("primary") || "#FFD700",
      authorName: "Naura Hall of Fame",
      title: `${e("trophy", "🏆")} Pencapaian Terbuka!`,
      iconURL: interaction.user.displayAvatarURL(),
      expression: "cheers",
      description: lines.join("\n"),
      bannerAttachmentName: bannerName,
      files,
      footerText: ui.getFooter("survival"),
    });

    const notice = {
      ...payload,
      flags: (payload.flags || 0) | MessageFlags.Ephemeral,
    };

    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(notice).catch(() => {});
    } else {
      await interaction.reply(notice).catch(() => {});
    }
  } catch (err) {
    logger.error("[AchievementHelper] Gagal memproses unlockAchievement:", err);
  }
}

module.exports = {
  unlockAchievement,
  grantAchievementRewards,
  couponSourceFor: tierSourceFor,
  tierSourceFor,
  MYTHIC_IDS,
  GOLD_IDS,
  RARE_IDS: GOLD_IDS,
};
