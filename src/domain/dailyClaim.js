"use strict";

const cacheManager = require("../managers/cacheManager");
const {
  safeParseInventory,
  takeItemsAtomic,
  addItemsAtomic,
} = require("../survival/engines/inventoryHelper");

const COOLDOWN_MS = 24 * 60 * 60 * 1000;
const GRACE_PERIOD_MS = 48 * 60 * 60 * 1000;

function isOk(result) {
  return result === true || result?.ok === true;
}

const REWARD_TABLE = [
  { day: 1, sukamajuCoins: 1000, xp: 50, scholarshipVouchers: 0, bonus: null },
  { day: 2, sukamajuCoins: 1500, xp: 75, scholarshipVouchers: 0, bonus: null },
  {
    day: 3,
    sukamajuCoins: 2000,
    xp: 100,
    scholarshipVouchers: 0,
    bonus: "1x Mystery Lootbox",
  },
  { day: 4, sukamajuCoins: 2500, xp: 150, scholarshipVouchers: 0, bonus: null },
  {
    day: 5,
    sukamajuCoins: 3500,
    xp: 200,
    scholarshipVouchers: 1,
    bonus: "1x Voucher Beasiswa",
  },
  { day: 6, sukamajuCoins: 5000, xp: 250, scholarshipVouchers: 0, bonus: null },
  {
    day: 7,
    sukamajuCoins: 10000,
    xp: 500,
    scholarshipVouchers: 3,
    bonus: "3x Voucher Beasiswa + Rare Card Pack",
  },
];

function getRewardForStreak(streak) {
  const safeStreak = Math.max(1, Number(streak) || 1);
  const dayInCycle = ((safeStreak - 1) % 7) + 1;
  return {
    dayInCycle,
    reward: REWARD_TABLE[dayInCycle - 1],
  };
}

/**
 * Klaim hadiah harian global secara atomik dan terlindungi lock per user.
 * Dipakai bersama oleh slash command /daily dan endpoint dashboard web.
 */
async function claimGlobalDaily(userId, now = Date.now()) {
  if (!userId) {
    return { ok: false, reason: "INVALID_USER" };
  }

  return cacheManager.withLock(`daily:${userId}`, 10_000, async () => {
    const profile = await cacheManager.getUserProfile(userId);
    if (!profile) {
      return { ok: false, reason: "STORAGE_UNAVAILABLE" };
    }

    let cooldowns = profile.cooldowns;
    if (typeof cooldowns === "string") {
      try {
        cooldowns = JSON.parse(cooldowns);
      } catch {
        cooldowns = {};
      }
    }
    if (
      !cooldowns ||
      typeof cooldowns !== "object" ||
      Array.isArray(cooldowns)
    ) {
      cooldowns = {};
    }
    const parsedLastDaily = cooldowns.daily
      ? new Date(cooldowns.daily).getTime()
      : 0;
    const lastDaily = Number.isFinite(parsedLastDaily) ? parsedLastDaily : 0;
    const currentStreak = Number(cooldowns.daily_streak) || 0;
    const timeDiff = now - lastDaily;

    if (lastDaily > 0 && timeDiff < COOLDOWN_MS) {
      return {
        ok: false,
        reason: "COOLDOWN",
        remainingMs: COOLDOWN_MS - timeDiff,
        nextClaimAt: lastDaily + COOLDOWN_MS,
        streak: currentStreak,
      };
    }

    const inv = safeParseInventory(profile.inventory);
    let newStreak = 1;
    let streakStatus = "first";
    let shieldUsed = false;
    const shieldItem = inv.find((i) => i && i.id === "streak_shield");
    const initialShieldCount = shieldItem ? shieldItem.count || 1 : 0;

    if (lastDaily === 0) {
      newStreak = 1;
      streakStatus = "first";
    } else if (timeDiff <= GRACE_PERIOD_MS) {
      newStreak = currentStreak + 1;
      streakStatus = "continued";
    } else if (initialShieldCount > 0 && currentStreak > 1) {
      let taken = null;
      try {
        taken = await takeItemsAtomic(userId, [
          { id: "streak_shield", amount: 1 },
        ]);
      } catch {
        taken = null;
      }
      if (isOk(taken)) {
        newStreak = currentStreak + 1;
        streakStatus = "shielded";
        shieldUsed = true;
      } else {
        newStreak = 1;
        streakStatus = "reset";
      }
    } else {
      newStreak = 1;
      streakStatus = "reset";
    }

    const { dayInCycle, reward } = getRewardForStreak(newStreak);

    const refundShield = async () => {
      if (!shieldUsed) return;
      await addItemsAtomic(userId, [{ id: "streak_shield", amount: 1 }]).catch(
        () => null,
      );
    };

    let alreadyClaimedInTx = false;
    let claimResult = null;
    try {
      claimResult = await cacheManager.mutateUserProfileJson(
        userId,
        "cooldowns",
        (cd) => {
          let parsedCd = cd;
          if (typeof parsedCd === "string") {
            try {
              parsedCd = JSON.parse(parsedCd);
            } catch {
              parsedCd = {};
            }
          }
          const nextCd =
            parsedCd && typeof parsedCd === "object" && !Array.isArray(parsedCd)
              ? { ...parsedCd }
              : {};
          const txLastDaily = nextCd.daily
            ? new Date(nextCd.daily).getTime()
            : 0;
          if (
            Number.isFinite(txLastDaily) &&
            txLastDaily > 0 &&
            now - txLastDaily < COOLDOWN_MS
          ) {
            alreadyClaimedInTx = true;
            return null;
          }
          nextCd.daily = new Date(now).toISOString();
          nextCd.daily_streak = newStreak;
          return nextCd;
        },
      );
    } catch {
      claimResult = null;
    }
    if (!isOk(claimResult)) {
      await refundShield();
      if (alreadyClaimedInTx) {
        return {
          ok: false,
          reason: "COOLDOWN",
          remainingMs: COOLDOWN_MS,
          nextClaimAt: now + COOLDOWN_MS,
          streak: currentStreak,
        };
      }
      return { ok: false, reason: "STORAGE_UNAVAILABLE" };
    }

    const rewardSteps = [
      () =>
        cacheManager.incrementUserSurvival(
          userId,
          "sukamajuCoins",
          reward.sukamajuCoins,
          { silent: true },
        ),
      () => cacheManager.incrementUserProfile(userId, "leveling_xp", reward.xp),
    ];
    if (reward.scholarshipVouchers > 0) {
      rewardSteps.push(() =>
        cacheManager.incrementUserSurvival(
          userId,
          "scholarshipVouchers",
          reward.scholarshipVouchers,
          { silent: true },
        ),
      );
    }
    for (const step of rewardSteps) {
      let stepResult = false;
      try {
        stepResult = await step();
      } catch {
        stepResult = false;
      }
      if (stepResult === false || stepResult?.ok === false) {
        return { ok: false, reason: "STORAGE_UNAVAILABLE" };
      }
    }

    await cacheManager
      .updateUserProfile(userId, { dailyReminded: false })
      .catch(() => null);

    cacheManager.smartInvalidateUserCanvas(userId);

    return {
      ok: true,
      streak: newStreak,
      dayInCycle,
      reward,
      shieldUsed,
      remainingShieldCount: Math.max(
        0,
        initialShieldCount - (shieldUsed ? 1 : 0),
      ),
      streakStatus,
      nextClaimAt: now + COOLDOWN_MS,
    };
  });
}

module.exports = {
  COOLDOWN_MS,
  GRACE_PERIOD_MS,
  REWARD_TABLE,
  getRewardForStreak,
  claimGlobalDaily,
};
