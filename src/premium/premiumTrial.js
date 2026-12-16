"use strict";

const cacheManager = require("../managers/cacheManager");
const store = require("./premiumStore");

const TRIAL_DURATION_DAYS = 3;
const TRIAL_TIER = "friends";
const MIN_ACCOUNT_AGE_DAYS = 14;
const MIN_LEVEL_MILESTONE = 5;
const MIN_VOTES_MILESTONE = 3;
const MIN_DAILY_STREAK_MILESTONE = 3;

function parseJsonObject(raw) {
  if (!raw) return {};
  let parsed = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {};
  }
  return parsed;
}

function getTrialState(profile) {
  const prefs = parseJsonObject(profile?.notification_prefs);
  const trial = prefs.premium_trial;
  if (!trial || typeof trial !== "object" || Array.isArray(trial)) {
    return null;
  }
  return trial;
}

function isTrialActive(profile, now = Date.now()) {
  if (!store.isActive(profile, now)) return false;
  const trial = getTrialState(profile);
  if (!trial?.claimedAt || !trial?.expiresAt) return false;
  const expiresMs = new Date(trial.expiresAt).getTime();
  return Number.isFinite(expiresMs) && expiresMs > now;
}

function hasPrologueMilestone(survival) {
  if (!survival) return false;
  const sp = parseJsonObject(survival.storyProgress);
  if (sp.flags?.completed_prologue) return true;
  const scenes = Array.isArray(sp.completedScenes) ? sp.completedScenes : [];
  if (
    scenes.includes("chapter1_start") ||
    scenes.includes("end") ||
    scenes.includes("prologue_complete")
  ) {
    return true;
  }
  const rpgState = parseJsonObject(survival.rpg_state);
  if (rpgState.sliceOfLifePrologueV1?.completed) return true;
  if (rpgState.isolatedPrologueCompleted) return true;
  return false;
}

function evaluateTrialEligibility({
  userCreatedAt,
  profile,
  survival,
  now = Date.now(),
} = {}) {
  const trial = getTrialState(profile);
  if (trial?.claimedAt) {
    return {
      eligible: false,
      reason: "already_used",
      trial,
      milestone: null,
      requirements: null,
    };
  }

  if (store.isActive(profile, now)) {
    return {
      eligible: false,
      reason: "already_premium",
      trial: null,
      milestone: null,
      requirements: null,
    };
  }

  let accountAgeDays = null;
  if (userCreatedAt) {
    const createdMs =
      userCreatedAt instanceof Date
        ? userCreatedAt.getTime()
        : new Date(userCreatedAt).getTime();
    if (Number.isFinite(createdMs) && createdMs > 0) {
      accountAgeDays = Math.floor((now - createdMs) / store.DAY_MS);
      if (accountAgeDays < MIN_ACCOUNT_AGE_DAYS) {
        return {
          eligible: false,
          reason: "account_too_new",
          accountAgeDays,
          daysRemaining: Math.max(1, MIN_ACCOUNT_AGE_DAYS - accountAgeDays),
          milestone: null,
          requirements: {
            minAccountAgeDays: MIN_ACCOUNT_AGE_DAYS,
          },
        };
      }
    }
  }

  const rpgState = parseJsonObject(survival?.rpg_state);
  const cooldowns = parseJsonObject(profile?.cooldowns);
  const level = Math.max(
    Number(survival?.survival_level) || 1,
    Number(survival?.level) || 1,
    Number(profile?.leveling_level) || 1,
  );
  const votes = Number(rpgState.vote_total) || 0;
  const dailyStreak = Math.max(
    Number(cooldowns.daily_streak) || 0,
    Number(profile?.daily_streak) || 0,
  );
  const prologueDone = hasPrologueMilestone(survival);

  let milestone = null;
  if (prologueDone) {
    milestone = "story_prologue";
  } else if (level >= MIN_LEVEL_MILESTONE) {
    milestone = "level_5";
  } else if (votes >= MIN_VOTES_MILESTONE) {
    milestone = "vote_3";
  } else if (dailyStreak >= MIN_DAILY_STREAK_MILESTONE) {
    milestone = "daily_3";
  }

  const requirements = {
    prologueDone,
    level,
    minLevel: MIN_LEVEL_MILESTONE,
    votes,
    minVotes: MIN_VOTES_MILESTONE,
    dailyStreak,
    minDailyStreak: MIN_DAILY_STREAK_MILESTONE,
    accountAgeDays,
    minAccountAgeDays: MIN_ACCOUNT_AGE_DAYS,
  };

  if (!milestone) {
    return {
      eligible: false,
      reason: "milestone_not_met",
      milestone: null,
      requirements,
    };
  }

  return {
    eligible: true,
    reason: "eligible",
    milestone,
    requirements,
  };
}

async function claimMilestoneTrial(
  userId,
  { userCreatedAt, profile, survival, now = Date.now() } = {},
) {
  return cacheManager.withLock(
    `lock:premium:trial:${userId}`,
    10_000,
    async () => {
      if (typeof cacheManager.flushUser === "function") {
        await cacheManager.flushUser(userId);
      }

      const freshProfile =
        (await cacheManager.getUserProfile(userId)) || profile || {};
      const freshSurvival =
        (await cacheManager.getUserSurvival(userId)) || survival || {};

      const check = evaluateTrialEligibility({
        userCreatedAt,
        profile: freshProfile,
        survival: freshSurvival,
        now,
      });
      if (!check.eligible) {
        return { ok: false, ...check };
      }

      const expectedExpiryIso = new Date(
        now + TRIAL_DURATION_DAYS * store.DAY_MS,
      ).toISOString();
      const claimedIso = new Date(now).toISOString();

      let alreadyRaced = false;
      const mutated = await cacheManager.mutateUserProfileJson(
        userId,
        "notification_prefs",
        (cur) => {
          const base = parseJsonObject(cur);
          if (base.premium_trial?.claimedAt) {
            alreadyRaced = true;
            return null;
          }
          return {
            ...base,
            premium_trial: {
              claimedAt: claimedIso,
              expiresAt: expectedExpiryIso,
              tier: TRIAL_TIER,
              milestone: check.milestone,
              stats: {
                bonusCoins: 0,
                bonusXp: 0,
                worksCount: 0,
              },
            },
          };
        },
      );

      if (alreadyRaced || mutated === null) {
        return {
          ok: false,
          reason: "already_used",
          milestone: null,
        };
      }

      let grantedExpiry;
      try {
        grantedExpiry = await store.grantPremium(
          userId,
          freshProfile,
          TRIAL_DURATION_DAYS,
          { tier: TRIAL_TIER, now },
        );
      } catch (err) {
        await cacheManager
          .mutateUserProfileJson(userId, "notification_prefs", (cur) => {
            const base = parseJsonObject(cur);
            if (!base.premium_trial) return null;
            const next = { ...base };
            delete next.premium_trial;
            return next;
          })
          .catch(() => {});
        throw err;
      }

      return {
        ok: true,
        tier: TRIAL_TIER,
        days: TRIAL_DURATION_DAYS,
        expiresAt: grantedExpiry,
        milestone: check.milestone,
      };
    },
  );
}

async function recordTrialBonus(
  userId,
  { bonusCoins = 0, bonusXp = 0, worksCount = 0, now = Date.now() } = {},
) {
  if (!userId) return false;
  const effectiveNow = Number.isFinite(now) ? now : Date.now();
  const addCoins = Math.max(0, Math.floor(Number(bonusCoins) || 0));
  const addXp = Math.max(0, Math.floor(Number(bonusXp) || 0));
  const addWorks = Math.max(0, Math.floor(Number(worksCount) || 0));
  if (addCoins === 0 && addXp === 0 && addWorks === 0) return false;

  try {
    const res = await cacheManager.mutateUserProfileJson(
      userId,
      "notification_prefs",
      (cur) => {
        const base = parseJsonObject(cur);
        const trial = base.premium_trial;
        if (!trial?.claimedAt || !trial?.expiresAt) return null;
        if (new Date(trial.expiresAt).getTime() <= effectiveNow) return null;
        const stats = parseJsonObject(trial.stats);
        return {
          ...base,
          premium_trial: {
            ...trial,
            stats: {
              bonusCoins: (Number(stats.bonusCoins) || 0) + addCoins,
              bonusXp: (Number(stats.bonusXp) || 0) + addXp,
              worksCount: (Number(stats.worksCount) || 0) + addWorks,
            },
          },
        };
      },
    );
    return res !== null;
  } catch {
    return false;
  }
}

function buildMissedBonusHint(
  profile,
  {
    baseSalary = 0,
    extraPercent = 0.25,
    tierLabel = "Naura Supporter",
    now = Date.now(),
  } = {},
) {
  if (store.isActive(profile, now) || baseSalary <= 0) return null;
  const extraCoins = Math.floor(baseSalary * extraPercent);
  if (extraCoins <= 0) return null;
  const formatted = extraCoins.toLocaleString("id-ID");
  if (!getTrialState(profile)?.claimedAt) {
    return `-# Tip: Dengan **${tierLabel}**, shift ini memberi **+${formatted} Koin** ekstra. Coba gratis 3 hari via \`/premium trial\`.`;
  }
  return `-# Tip: Dengan **${tierLabel}**, shift ini memberi **+${formatted} Koin** ekstra (\`/premium buy\` via Kupon).`;
}

module.exports = {
  TRIAL_DURATION_DAYS,
  TRIAL_TIER,
  MIN_ACCOUNT_AGE_DAYS,
  MIN_LEVEL_MILESTONE,
  MIN_VOTES_MILESTONE,
  MIN_DAILY_STREAK_MILESTONE,
  parseJsonObject,
  getTrialState,
  isTrialActive,
  hasPrologueMilestone,
  evaluateTrialEligibility,
  claimMilestoneTrial,
  recordTrialBonus,
  buildMissedBonusHint,
};
