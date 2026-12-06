"use strict";

/**
 * Hadiah vote top.gg.
 *
 * Sengaja dipisah dari berkas webhook supaya aturan hadiahnya bisa dipakai
 * ulang (misalnya oleh perintah `/vote` di dalam bot) tanpa menyalin logika.
 */

const { logger } = require("../../src/managers/logger");
const UserSurvival = require("../../src/models/UserSurvival");
const cacheManager = require("../../src/managers/cacheManager");
const currency = require("../../src/survival/engines/currency");

const TRIAL_HOURS = 12;
const COUPON_PER_VOTE = 1;
const COUPON_WEEKEND = 2; // top.gg menghitung vote akhir pekan sebagai dua vote.

// top.gg membuka vote berikutnya setiap 12 jam. Ambangnya dipasang 11 jam agar
// selisih jam server tidak menolak vote yang sah.
const VOTE_COOLDOWN_MS = 11 * 60 * 60 * 1000;

const entitlementService = require("../../src/services/entitlementService");

async function extendPremium(userId, durationMs, tier = "vip_starter") {
  return entitlementService.extendUserPremium(userId, durationMs, tier);
}

/**
 * Berikan hadiah satu kali vote.
 *
 * @returns {Promise<{ok: boolean, reason?: string, expiry?: Date, coupons?: number, totalCoupons?: number, streak?: number}>}
 */
async function grantVoteRewards(
  userId,
  { isWeekend = false, force = false, dropTrialVoucher } = {},
) {
  const [survival] = await UserSurvival.findOrCreate({ where: { userId } });
  const state = survival.rpg_state || {};
  const lastVote = state.last_vote_at
    ? new Date(state.last_vote_at).getTime()
    : 0;

  // Penjaga anti-kirim-ulang: melindungi dari webhook ganda maupun percobaan
  // memanggil endpoint berkali-kali.
  if (!force && lastVote && Date.now() - lastVote < VOTE_COOLDOWN_MS) {
    return {
      ok: false,
      reason: "cooldown",
      nextAt: new Date(lastVote + VOTE_COOLDOWN_MS),
    };
  }

  // Periksa apakah streak masih berlanjut (toleransi jeda 36 jam antar vote)
  const MAX_STREAK_GAP_MS = 36 * 60 * 60 * 1000;
  let streak = 1;
  let daysStreak = Number(state.vote_days_streak) || 0;
  let weekStreakRewarded = Boolean(state.vote_streak_7d_rewarded);

  if (lastVote && Date.now() - lastVote <= MAX_STREAK_GAP_MS) {
    streak = (Number(state.vote_streak) || 0) + 1;
    // Periksa apakah hari ini berbeda dengan vote terakhir
    const lastDate = new Date(lastVote).toDateString();
    const currentDate = new Date().toDateString();
    if (lastDate !== currentDate) {
      daysStreak += 1;
    }
  } else {
    streak = 1;
    daysStreak = 1;
    weekStreakRewarded = false;
  }

  // Perpanjang status premium Voter (12 jam per vote)
  let expiry = await extendPremium(
    userId,
    TRIAL_HOURS * 60 * 60 * 1000,
    "vip_starter",
  );

  // Jembatan 7-Day Vote Streak: beri taste boost 24 jam Naura Friends + 2 Kupon ekstra
  let unlockedWeekStreak = false;
  let bonusCoupons = 0;
  if ((daysStreak >= 7 || streak >= 14) && !weekStreakRewarded) {
    weekStreakRewarded = true;
    unlockedWeekStreak = true;
    bonusCoupons = 2;
    expiry = await extendPremium(userId, 24 * 60 * 60 * 1000, "friends");
  }

  // Periksa pencapaian 30 hari vote berturut-turut
  let unlockedBiggestFan = false;
  if (daysStreak >= 30 || streak >= 60) {
    try {
      const UserAchievement = require("../../src/models/UserAchievement");
      const [userAch] = await UserAchievement.findOrCreate({
        where: { userId },
      });
      const unlocked = userAch.unlockedAchievements || [];

      if (!unlocked.includes("naura_biggest_fan")) {
        unlocked.push("naura_biggest_fan");
        userAch.unlockedAchievements = unlocked;
        userAch.changed("unlockedAchievements", true);
        await userAch.save({ fields: ["unlockedAchievements"] });
        unlockedBiggestFan = true;

        // Hadiahkan Starter Plan (7 Hari)
        const profile = await cacheManager.getUserProfile(userId);
        const store = require("../../src/premium/premiumStore");
        const newExpiry = await store.grantPremium(userId, profile, 7);

        // Notifikasi DM
        const { sendPremiumDM } = require("../../src/premium/premiumNotify");
        let client = null;
        try {
          const container = require("../../src/core/container");
          if (container && container.has("client")) {
            client = container.resolve("client");
          }
        } catch (_) {}
        if (client) {
          await sendPremiumDM(client, userId, "activated", {
            username: profile.username || "Voter Setia",
            tierName: "🌱 Naura Starter (Pencapaian 30 Hari Vote)",
            premiumUntil: newExpiry,
          }).catch(() => {});
        }
      }
    } catch (achErr) {
      logger.error("[VoteRewards Achievement Error]", achErr);
    }
  }

  // Catatan vote ditulis LEBIH DULU lewat mutateUserSurvivalJson, hanya kolom rpg_state.
  const votedAt = new Date().toISOString();
  const updatedState = await cacheManager.mutateUserSurvivalJson(
    userId,
    "rpg_state",
    (cur) => {
      const base = cur && typeof cur === "object" ? cur : {};
      return {
        ...base,
        last_vote_at: votedAt,
        vote_streak: streak,
        vote_days_streak: daysStreak,
        vote_streak_7d_rewarded: weekStreakRewarded,
        vote_total: (Number(base.vote_total ?? state.vote_total) || 0) + 1,
      };
    },
  );
  survival.rpg_state = updatedState || {
    ...(survival.rpg_state || {}),
    last_vote_at: votedAt,
    vote_streak: streak,
    vote_days_streak: daysStreak,
    vote_streak_7d_rewarded: weekStreakRewarded,
    vote_total: (Number(state.vote_total) || 0) + 1,
  };

  const baseCoupons = isWeekend ? COUPON_WEEKEND : COUPON_PER_VOTE;
  const coupons = baseCoupons + bonusCoupons;
  const totalCoupons = await currency.reward(
    currency.COUPON,
    { survival },
    coupons,
  );
  await currency.reward(currency.COIN, { survival }, 1500);

  // Weekend Astral Surge: Peluang drop acak voucher trial 1-hari saat akhir pekan
  let trialDropped = false;
  const shouldDropTrial =
    dropTrialVoucher !== undefined
      ? Boolean(dropTrialVoucher)
      : isWeekend && Math.random() < 0.25;

  if (shouldDropTrial) {
    try {
      const cacheManager = require("../../src/managers/cacheManager");
      await cacheManager.mutateUserProfileJson(userId, "inventory", (inv) => {
        inv = Array.isArray(inv) ? inv : [];
        const existing = inv.find((item) => item.id === "trial_voucher_1d");
        if (existing) {
          existing.amount = (existing.amount || 1) + 1;
        } else {
          inv.push({
            id: "trial_voucher_1d",
            name: "Voucher VIP 1 Hari (Astral Surge)",
            type: "VOUCHER",
            amount: 1,
            obtainedAt: new Date().toISOString(),
          });
        }
        return inv;
      });
      trialDropped = true;
    } catch (dropErr) {
      logger.error("[VoteRewards Voucher Drop Error]", dropErr);
    }
  }

  try {
    const cacheManager = require("../../src/managers/cacheManager");
    if (typeof cacheManager.smartInvalidateUserCanvas === "function") {
      cacheManager.smartInvalidateUserCanvas(userId);
    }
    if (typeof cacheManager.invalidateUserProfile === "function") {
      cacheManager.invalidateUserProfile(userId);
    }
    if (typeof cacheManager.invalidateUserSurvival === "function") {
      cacheManager.invalidateUserSurvival(userId);
    }
    await cacheManager.mutateUserProfileJson(
      userId,
      "notification_prefs",
      (cur) => {
        const obj = cur && typeof cur === "object" ? cur : {};
        obj.sent_vote_reminder = false;
        return obj;
      },
    );
  } catch {}

  logger.info(
    `[VOTE] ${userId} menerima ${coupons} Naura Coupon (total ${totalCoupons}) + 1.500 Coins, vote ke-${streak} (streak hari: ${daysStreak}).${trialDropped ? " Drop: Voucher VIP 1 Hari!" : ""}`,
  );

  return {
    ok: true,
    expiry,
    coupons,
    bonusCoupons,
    totalCoupons,
    coins: 1500,
    streak,
    daysStreak,
    isWeekend,
    trialDropped,
    unlockedWeekStreak,
    unlockedBiggestFan,
  };
}

module.exports = {
  TRIAL_HOURS,
  COUPON_PER_VOTE,
  COUPON_WEEKEND,
  VOTE_COOLDOWN_MS,
  grantVoteRewards,
  extendPremium,
};
