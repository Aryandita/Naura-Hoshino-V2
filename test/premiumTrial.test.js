"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const cacheManager = require("../src/managers/cacheManager");
const store = require("../src/premium/premiumStore");
const {
  checkPremiumStatus,
  getUserPremiumTier,
} = require("../src/premium/premiumHelper");
const {
  TRIAL_DURATION_DAYS,
  TRIAL_TIER,
  evaluateTrialEligibility,
  claimMilestoneTrial,
  recordTrialBonus,
  buildMissedBonusHint,
  isTrialActive,
} = require("../src/premium/premiumTrial");
const premiumReminderService = require("../src/services/premiumReminderService");
const premiumCommand = require("../plugin/premium/premium");
const voteRewards = require("../dashboard/utils/voteRewards");
const entitlementService = require("../src/services/entitlementService");
const currency = require("../src/survival/engines/currency");

const DAY_MS = 24 * 60 * 60 * 1000;

test("evaluateTrialEligibility menegakkan guard anti-abuse dan 4 milestone", () => {
  const now = Date.UTC(2026, 11, 6, 12, 0, 0);
  const oldAccount = new Date(now - 20 * DAY_MS);
  const newAccount = new Date(now - 3 * DAY_MS);

  const alreadyUsed = evaluateTrialEligibility({
    userCreatedAt: oldAccount,
    profile: {
      notification_prefs: {
        premium_trial: { claimedAt: new Date(now - 10 * DAY_MS).toISOString() },
      },
    },
    survival: {},
    now,
  });
  assert.equal(alreadyUsed.eligible, false);
  assert.equal(alreadyUsed.reason, "already_used");

  const alreadyPremium = evaluateTrialEligibility({
    userCreatedAt: oldAccount,
    profile: {
      isPremium: true,
      premiumUntil: new Date(now + 2 * DAY_MS),
    },
    survival: {},
    now,
  });
  assert.equal(alreadyPremium.eligible, false);
  assert.equal(alreadyPremium.reason, "already_premium");

  const tooNew = evaluateTrialEligibility({
    userCreatedAt: newAccount,
    profile: {},
    survival: { storyProgress: { flags: { completed_prologue: true } } },
    now,
  });
  assert.equal(tooNew.eligible, false);
  assert.equal(tooNew.reason, "account_too_new");
  assert.equal(tooNew.daysRemaining, 11);

  const noMilestone = evaluateTrialEligibility({
    userCreatedAt: oldAccount,
    profile: { leveling_level: 2, cooldowns: { daily_streak: 1 } },
    survival: { survival_level: 2, rpg_state: { vote_total: 1 } },
    now,
  });
  assert.equal(noMilestone.eligible, false);
  assert.equal(noMilestone.reason, "milestone_not_met");

  assert.equal(
    evaluateTrialEligibility({
      userCreatedAt: oldAccount,
      profile: {},
      survival: { storyProgress: { flags: { completed_prologue: true } } },
      now,
    }).milestone,
    "story_prologue",
  );
  assert.equal(
    evaluateTrialEligibility({
      userCreatedAt: oldAccount,
      profile: {},
      survival: { survival_level: 5 },
      now,
    }).milestone,
    "level_5",
  );
  assert.equal(
    evaluateTrialEligibility({
      userCreatedAt: oldAccount,
      profile: {},
      survival: { rpg_state: { vote_total: 3 } },
      now,
    }).milestone,
    "vote_3",
  );
  assert.equal(
    evaluateTrialEligibility({
      userCreatedAt: oldAccount,
      profile: { cooldowns: { daily_streak: 3 } },
      survival: {},
      now,
    }).milestone,
    "daily_3",
  );
});

test("claimMilestoneTrial mengunci atomik, mencegah klaim ganda, dan rollback saat grantPremium gagal", async (t) => {
  const origWithLock = cacheManager.withLock;
  const origFlush = cacheManager.flushUser;
  const origGetProfile = cacheManager.getUserProfile;
  const origGetSurvival = cacheManager.getUserSurvival;
  const origMutate = cacheManager.mutateUserProfileJson;
  const origGrant = store.grantPremium;

  const userId = "222222222222222222";
  const now = Date.UTC(2026, 11, 6, 12, 0, 0);
  const oldAccount = new Date(now - 30 * DAY_MS);
  const profileState = {
    userId,
    isPremium: false,
    premiumUntil: null,
    premium_tier: "none",
    notification_prefs: {},
  };
  const survivalState = {
    userId,
    survival_level: 6,
    storyProgress: {},
    rpg_state: {},
  };

  cacheManager.withLock = async (_k, _ttl, fn) => fn();
  cacheManager.flushUser = async () => {};
  cacheManager.getUserProfile = async () => profileState;
  cacheManager.getUserSurvival = async () => survivalState;
  cacheManager.mutateUserProfileJson = async (_uid, field, mutator) => {
    const next = await mutator(profileState[field]);
    if (next === null) return null;
    profileState[field] = next;
    return next;
  };
  store.grantPremium = async (_uid, prof, days, opts) => {
    const expiry = new Date(now + days * DAY_MS);
    prof.isPremium = true;
    prof.premiumUntil = expiry;
    prof.premium_tier = opts?.tier || "none";
    return expiry;
  };

  t.after(() => {
    cacheManager.withLock = origWithLock;
    cacheManager.flushUser = origFlush;
    cacheManager.getUserProfile = origGetProfile;
    cacheManager.getUserSurvival = origGetSurvival;
    cacheManager.mutateUserProfileJson = origMutate;
    store.grantPremium = origGrant;
  });

  const first = await claimMilestoneTrial(userId, {
    userCreatedAt: oldAccount,
    now,
  });
  assert.equal(first.ok, true);
  assert.equal(first.days, TRIAL_DURATION_DAYS);
  assert.equal(first.tier, TRIAL_TIER);
  assert.equal(profileState.premium_tier, "friends");
  assert.equal(isTrialActive(profileState, now), true);

  const bonusOk = await recordTrialBonus(userId, {
    bonusCoins: 450,
    worksCount: 1,
    now,
  });
  assert.equal(bonusOk, true);
  assert.equal(
    profileState.notification_prefs.premium_trial.stats.bonusCoins,
    450,
  );
  assert.equal(
    profileState.notification_prefs.premium_trial.stats.worksCount,
    1,
  );

  const second = await claimMilestoneTrial(userId, {
    userCreatedAt: oldAccount,
    now: now + 1000,
  });
  assert.equal(second.ok, false);
  assert.equal(second.reason, "already_used");

  // Uji kompensasi bila store.grantPremium gagal
  profileState.isPremium = false;
  profileState.premiumUntil = null;
  profileState.premium_tier = "none";
  profileState.notification_prefs = {};
  store.grantPremium = async () => {
    throw new Error("db write failed");
  };

  await assert.rejects(
    () =>
      claimMilestoneTrial(userId, {
        userCreatedAt: oldAccount,
        now,
      }),
    /db write failed/,
  );
  assert.equal(profileState.notification_prefs.premium_trial, undefined);
});

test("expireIfNeeded, checkPremiumStatus, dan getUserPremiumTier membersihkan tier saat kedaluwarsa", async (t) => {
  const origGetProfile = cacheManager.getUserProfile;
  const origUpdateProfile = cacheManager.updateUserProfile;

  const updates = [];
  const expiredProfile = {
    userId: "333333333333333333",
    isPremium: true,
    premiumUntil: new Date(Date.now() - 60_000),
    premium_tier: "friends",
  };

  assert.equal(getUserPremiumTier(expiredProfile), "none");

  cacheManager.getUserProfile = async () => ({ ...expiredProfile });
  cacheManager.updateUserProfile = async (_uid, patch) => {
    updates.push(patch);
    return true;
  };
  t.after(() => {
    cacheManager.getUserProfile = origGetProfile;
    cacheManager.updateUserProfile = origUpdateProfile;
  });

  const active = await checkPremiumStatus("333333333333333333");
  assert.equal(active, false);
  assert.deepEqual(updates[0], {
    isPremium: false,
    premiumUntil: null,
    premium_tier: "none",
  });

  await store.expireIfNeeded("333333333333333333", expiredProfile);
  assert.equal(expiredProfile.isPremium, false);
  assert.equal(expiredProfile.premiumUntil, null);
  assert.equal(expiredProfile.premium_tier, "none");
});

test("buildMissedBonusHint dan premiumReminderService trial recap bekerja benar", () => {
  const neverTried = { isPremium: false, notification_prefs: {} };
  const hint1 = buildMissedBonusHint(neverTried, { baseSalary: 1000 });
  assert.match(hint1, /\+250 Koin/);
  assert.match(hint1, /\/premium trial/);

  const alreadyTried = {
    isPremium: false,
    notification_prefs: {
      premium_trial: { claimedAt: "2026-12-01T00:00:00.000Z" },
    },
  };
  const hint2 = buildMissedBonusHint(alreadyTried, { baseSalary: 1000 });
  assert.match(hint2, /\+250 Koin/);
  assert.match(hint2, /\/premium buy/);

  const activeVip = {
    isPremium: true,
    premiumUntil: new Date(Date.now() + DAY_MS),
  };
  assert.equal(buildMissedBonusHint(activeVip, { baseSalary: 1000 }), null);

  const payload = premiumReminderService.buildReminderPayload({
    username: "TestUser",
    expiryDate: new Date(Date.now() + 3600_000),
    tier: "friends",
    trialState: {
      claimedAt: "2026-12-03T00:00:00.000Z",
      stats: { bonusCoins: 1800, worksCount: 4 },
    },
  });
  const text = JSON.stringify(payload);
  assert.match(text, /Free Trial VIP Kamu Segera Berakhir/);
  assert.match(text, /1\.800 Koin/);
  assert.match(text, /4 shift/);
});

test("plugin/premium/premium.js mengekspor subcommand trial dengan jumlah opsi root <= 25", () => {
  const json = premiumCommand.data.toJSON();
  assert.ok(Array.isArray(json.options));
  assert.ok(json.options.length <= 25);
  assert.ok(json.options.some((opt) => opt.name === "trial"));
});

test("voteRewards memberi jembatan 7-day vote streak (24h friends + 2 kupon) tepat 1x per siklus", async (t) => {
  const origWithLock = cacheManager.withLock;
  const origGetSurvival = cacheManager.getUserSurvival;
  const origExtend = entitlementService.extendUserPremium;
  const origMutate = cacheManager.mutateUserSurvivalJson;
  const origReward = currency.reward;
  const origSmartInvalidate = cacheManager.smartInvalidateUserCanvas;
  const origInvProfile = cacheManager.invalidateUserProfile;
  const origInvSurvival = cacheManager.invalidateUserSurvival;
  const origMutateProfile = cacheManager.mutateUserProfileJson;

  const userId = "444444444444444444";
  const extendCalls = [];
  const survivalRecord = {
    userId,
    rpg_state: {
      last_vote_at: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
      vote_streak: 6,
      vote_days_streak: 6,
      vote_total: 6,
      vote_streak_7d_rewarded: false,
    },
    coupons: 0,
  };

  cacheManager.withLock = async (_key, _ttl, fn) => fn();
  cacheManager.getUserSurvival = async () => survivalRecord;
  entitlementService.extendUserPremium = async (_uid, ms, tier) => {
    extendCalls.push({ ms, tier });
    return new Date(Date.now() + ms);
  };
  cacheManager.mutateUserSurvivalJson = async (_uid, _field, mutator) => {
    const next = mutator(survivalRecord.rpg_state);
    if (!next) return { ok: false, reason: "aborted" };
    survivalRecord.rpg_state = next;
    return { ok: true, value: next };
  };
  currency.reward = async (_cur, ctx, amount) => {
    if (_cur === currency.COUPON) {
      ctx.survival.coupons += amount;
      return ctx.survival.coupons;
    }
    return amount;
  };
  cacheManager.smartInvalidateUserCanvas = () => {};
  cacheManager.invalidateUserProfile = async () => {};
  cacheManager.invalidateUserSurvival = async () => {};
  cacheManager.mutateUserProfileJson = async () => ({});

  t.after(() => {
    cacheManager.withLock = origWithLock;
    cacheManager.getUserSurvival = origGetSurvival;
    entitlementService.extendUserPremium = origExtend;
    cacheManager.mutateUserSurvivalJson = origMutate;
    currency.reward = origReward;
    cacheManager.smartInvalidateUserCanvas = origSmartInvalidate;
    cacheManager.invalidateUserProfile = origInvProfile;
    cacheManager.invalidateUserSurvival = origInvSurvival;
    cacheManager.mutateUserProfileJson = origMutateProfile;
  });

  const vote7 = await voteRewards.grantVoteRewards(userId, {
    isWeekend: false,
    force: true,
    dropTrialVoucher: false,
  });
  assert.equal(vote7.ok, true);
  assert.equal(vote7.daysStreak, 7);
  assert.equal(vote7.unlockedWeekStreak, true);
  assert.equal(vote7.bonusCoupons, 2);
  assert.equal(vote7.coupons, 3);
  assert.ok(extendCalls.some((c) => c.tier === "friends" && c.ms === DAY_MS));
  assert.equal(survivalRecord.rpg_state.vote_streak_7d_rewarded, true);

  // Vote berikutnya di siklus yang sama tidak mengulang bonus 7 hari
  extendCalls.length = 0;
  const vote8 = await voteRewards.grantVoteRewards(userId, {
    isWeekend: false,
    force: true,
    dropTrialVoucher: false,
  });
  assert.equal(vote8.unlockedWeekStreak, false);
  assert.equal(vote8.bonusCoupons, 0);
  assert.equal(vote8.coupons, 1);
});

test("claimMilestoneTrial meneruskan now ke store.grantPremium asli tanpa drift waktu", async (t) => {
  const origWithLock = cacheManager.withLock;
  const origFlush = cacheManager.flushUser;
  const origGetProfile = cacheManager.getUserProfile;
  const origGetSurvival = cacheManager.getUserSurvival;
  const origMutate = cacheManager.mutateUserProfileJson;
  const origUpdateProfile = cacheManager.updateUserProfile;

  t.after(() => {
    cacheManager.withLock = origWithLock;
    cacheManager.flushUser = origFlush;
    cacheManager.getUserProfile = origGetProfile;
    cacheManager.getUserSurvival = origGetSurvival;
    cacheManager.mutateUserProfileJson = origMutate;
    cacheManager.updateUserProfile = origUpdateProfile;
  });

  for (const injectedNow of [
    Date.UTC(2020, 0, 15, 8, 30, 0),
    Date.UTC(2032, 5, 20, 18, 45, 0),
  ]) {
    const userId = `55555555555555555_${injectedNow}`;
    const oldAccount = new Date(injectedNow - 30 * DAY_MS);
    const profileState = {
      userId,
      isPremium: false,
      premiumUntil: null,
      premium_tier: "none",
      notification_prefs: {},
    };
    const survivalState = {
      userId,
      survival_level: 6,
      storyProgress: {},
      rpg_state: {},
    };

    cacheManager.withLock = async (_k, _ttl, fn) => fn();
    cacheManager.flushUser = async () => {};
    cacheManager.getUserProfile = async () => profileState;
    cacheManager.getUserSurvival = async () => survivalState;
    cacheManager.mutateUserProfileJson = async (_uid, field, mutator) => {
      const next = await mutator(profileState[field]);
      if (next === null) return null;
      profileState[field] = next;
      return next;
    };
    cacheManager.updateUserProfile = async (_uid, patch) => {
      Object.assign(profileState, patch);
      return true;
    };

    const result = await claimMilestoneTrial(userId, {
      userCreatedAt: oldAccount,
      now: injectedNow,
    });

    const expectedExpiryMs = injectedNow + TRIAL_DURATION_DAYS * DAY_MS;
    assert.equal(result.ok, true);
    assert.equal(result.expiresAt.getTime(), expectedExpiryMs);
    assert.equal(profileState.premiumUntil.getTime(), expectedExpiryMs);
    assert.equal(
      profileState.notification_prefs.premium_trial.expiresAt,
      profileState.premiumUntil.toISOString(),
    );
  }
});

test("recordTrialBonus menghormati batas now terhadap expiresAt", async (t) => {
  const origMutate = cacheManager.mutateUserProfileJson;
  const userId = "666666666666666666";
  const claimedAt = Date.UTC(2030, 2, 10, 0, 0, 0);
  const expiresAt = claimedAt + TRIAL_DURATION_DAYS * DAY_MS;
  const profileState = {
    notification_prefs: {
      premium_trial: {
        claimedAt: new Date(claimedAt).toISOString(),
        expiresAt: new Date(expiresAt).toISOString(),
        stats: { bonusCoins: 0, bonusXp: 0, worksCount: 0 },
      },
    },
  };

  cacheManager.mutateUserProfileJson = async (_uid, field, mutator) => {
    const next = await mutator(profileState[field]);
    if (next === null) return null;
    profileState[field] = next;
    return next;
  };
  t.after(() => {
    cacheManager.mutateUserProfileJson = origMutate;
  });

  const beforeExpiry = await recordTrialBonus(userId, {
    bonusCoins: 100,
    bonusXp: 25,
    worksCount: 1,
    now: expiresAt - 1,
  });
  assert.equal(beforeExpiry, true);
  assert.equal(
    profileState.notification_prefs.premium_trial.stats.bonusCoins,
    100,
  );

  const atExpiry = await recordTrialBonus(userId, {
    bonusCoins: 100,
    worksCount: 1,
    now: expiresAt,
  });
  assert.equal(atExpiry, false);

  const afterExpiry = await recordTrialBonus(userId, {
    bonusCoins: 100,
    worksCount: 1,
    now: expiresAt + 60_000,
  });
  assert.equal(afterExpiry, false);
  assert.equal(
    profileState.notification_prefs.premium_trial.stats.bonusCoins,
    100,
  );
});

test("store.expireIfNeeded menghormati parameter now yang disuntikkan", async (t) => {
  const origUpdateProfile = cacheManager.updateUserProfile;
  const updates = [];
  cacheManager.updateUserProfile = async (_uid, patch) => {
    updates.push(patch);
    return true;
  };
  t.after(() => {
    cacheManager.updateUserProfile = origUpdateProfile;
  });

  const expiryMs = Date.UTC(2031, 6, 1, 12, 0, 0);
  const profile = {
    userId: "777777777777777777",
    isPremium: true,
    premiumUntil: new Date(expiryMs),
    premium_tier: "friends",
  };

  const expiredEarly = await store.expireIfNeeded(
    profile.userId,
    profile,
    expiryMs - 1000,
  );
  assert.equal(expiredEarly, false);
  assert.equal(profile.isPremium, true);
  assert.equal(updates.length, 0);

  const expiredAtBoundary = await store.expireIfNeeded(
    profile.userId,
    profile,
    expiryMs,
  );
  assert.equal(expiredAtBoundary, true);
  assert.equal(profile.isPremium, false);
  assert.equal(profile.premiumUntil, null);
  assert.equal(profile.premium_tier, "none");
  assert.equal(updates.length, 1);
});

test("buildMissedBonusHint menghormati parameter now yang disuntikkan", () => {
  const expiryMs = Date.UTC(2031, 6, 1, 12, 0, 0);
  const profile = {
    isPremium: true,
    premiumUntil: new Date(expiryMs),
    notification_prefs: {},
  };

  assert.equal(
    buildMissedBonusHint(profile, {
      baseSalary: 1000,
      now: expiryMs - 5000,
    }),
    null,
  );

  const hintAfterExpiry = buildMissedBonusHint(profile, {
    baseSalary: 1000,
    now: expiryMs,
  });
  assert.match(hintAfterExpiry, /\+250 Koin/);
  assert.match(hintAfterExpiry, /\/premium trial/);
});
