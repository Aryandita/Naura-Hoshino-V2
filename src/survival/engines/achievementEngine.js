"use strict";

const { logger } = require("../../managers/logger");
const achievementsPool = require("../data/achievementsData");

const TIER_COLORS = Object.freeze({
  bronze: 0xcd7f32,
  silver: 0xc0c0c0,
  gold: 0xffd700,
  mythic: 0xf472b6,
});

const ACHIEVEMENT_DEFINITIONS = achievementsPool;

class AchievementEngine {
  static getDefinitions() {
    return [...achievementsPool];
  }

  static getCategories() {
    return [...achievementsPool.CATEGORIES];
  }

  static getByCategory(category) {
    return achievementsPool.getByCategory(category);
  }

  static getById(id) {
    return achievementsPool.getById(id);
  }

  /**
   * Memeriksa achievement yang baru di-unlock memakai evaluator opsional atau daftar pool.
   */
  static checkNewAchievements(
    playerStats,
    unlockedIds = [],
    evaluatorMap = {},
  ) {
    const newlyUnlocked = [];
    const unlockedSet = new Set(unlockedIds);

    for (const def of achievementsPool) {
      if (unlockedSet.has(def.id)) continue;
      const fn = evaluatorMap[def.id];
      if (typeof fn !== "function") continue;
      try {
        if (fn(playerStats)) {
          newlyUnlocked.push({ ...def, unlockedAt: Date.now() });
        }
      } catch (err) {
        logger.error(`[AchievementEngine] Error checking ${def.id}:`, err);
      }
    }

    return newlyUnlocked;
  }

  /**
   * Membangun payload ringkas untuk notifikasi achievement unlock.
   */
  static buildUnlockNotification(achievement) {
    const tierMeta =
      achievementsPool.TIERS[achievement?.tier] ||
      achievementsPool.TIERS.bronze;
    const rewardText = achievement?.rewardLabel
      ? `\nHadiah: **${achievement.rewardLabel}**`
      : "";
    return {
      title: `${tierMeta.badgeFallback} Achievement Terbuka!`,
      description: `**${achievement.title}**\n${achievement.description}${rewardText}`,
      color: TIER_COLORS[achievement?.tier] || 0x5865f2,
      footer: `Tier: ${tierMeta.label} | Kategori: ${achievement.categoryLabel || achievement.category}`,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Menghitung persentase completion achievement secara keseluruhan.
   */
  static getProgress(unlockedIds = []) {
    const validSet = new Set(achievementsPool.map((a) => a.id));
    const uniqueUnlocked = [
      ...new Set((unlockedIds || []).filter((id) => validSet.has(id))),
    ];
    const total = achievementsPool.length;
    const unlocked = uniqueUnlocked.length;
    return {
      total,
      unlocked,
      percentage: total > 0 ? Math.round((unlocked / total) * 100) : 0,
    };
  }

  /**
   * Ringkasan progres per kategori.
   */
  static getCategoryProgress(unlockedIds = []) {
    const unlockedSet = new Set(unlockedIds || []);
    return achievementsPool.CATEGORIES.map((cat) => {
      const items = achievementsPool.getByCategory(cat.id);
      const unlocked = items.filter((a) => unlockedSet.has(a.id)).length;
      const total = items.length;
      return {
        id: cat.id,
        label: cat.label,
        shortLabel: cat.shortLabel,
        unlocked,
        total,
        percentage: total > 0 ? Math.round((unlocked / total) * 100) : 0,
      };
    });
  }
}

module.exports = { AchievementEngine, ACHIEVEMENT_DEFINITIONS, TIER_COLORS };
