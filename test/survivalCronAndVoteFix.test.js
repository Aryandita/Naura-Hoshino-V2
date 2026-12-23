"use strict";

const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const cronManager = require("../src/managers/cronManager");
const cacheManager = require("../src/managers/cacheManager");
const redisManager = require("../src/managers/redisManager");
const UserSurvival = require("../src/models/UserSurvival");
const { sequelize } = require("../src/managers/dbManager");
const survivalVitalDecay = require("../src/survival/helpers/survivalVitalDecay");
const voteRewards = require("../dashboard/utils/voteRewards");
const entitlementService = require("../src/services/entitlementService");
const currency = require("../src/survival/engines/currency");
const createUserRouter = require("../dashboard/routes/user");

function findRouteHandler(router, method, routePath) {
  const layer = router.stack.find(
    (entry) =>
      entry.route &&
      entry.route.path === routePath &&
      entry.route.methods[method.toLowerCase()],
  );
  return layer ? layer.route.stack.map((s) => s.handle) : null;
}

async function runHandlers(handlers, req, res) {
  let idx = 0;
  async function next(err) {
    if (err) throw err;
    const fn = handlers[idx++];
    if (!fn) return;
    await fn(req, res, next);
  }
  await next();
}

function createReqRes(options = {}) {
  let statusCode = 200;
  let jsonBody = null;
  const req = {
    method: "POST",
    body: options.body || {},
    query: options.query || {},
    params: options.params || {},
    user: options.user || null,
    isAuthenticated: () => Boolean(options.user),
  };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      jsonBody = data;
      return this;
    },
  };
  return {
    req,
    res,
    getStatus: () => statusCode,
    getJson: () => jsonBody,
  };
}

describe("Regresi: Cooldown Cleanup, Silent Decay, VoteRewards, & User Settings", () => {
  const restores = [];

  afterEach(() => {
    while (restores.length > 0) {
      const fn = restores.pop();
      fn();
    }
    cacheManager.writeQueue.clear();
    cacheManager.survivalQueue.clear();
  });

  it("pruneStaleCooldowns menjaga daily_streak dan metadata non-timestamp serta menghapus cooldown > 7 hari", () => {
    const now = Date.UTC(2026, 11, 17, 0, 0, 0);
    const eightDaysAgoIso = new Date(
      now - 8 * 24 * 60 * 60 * 1000,
    ).toISOString();
    const oneDayAgoIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const eightDaysAgoMs = now - 8 * 24 * 60 * 60 * 1000;

    const input = {
      daily: oneDayAgoIso,
      daily_streak: 5,
      work_streak: 3,
      mine_count: 12,
      small_counter: 42,
      stale_iso: eightDaysAgoIso,
      stale_epoch: eightDaysAgoMs,
      custom_flag: true,
    };

    const res = cronManager.pruneStaleCooldowns(input, now);
    assert.equal(res.modified, true);
    assert.equal(res.cooldowns.daily, oneDayAgoIso);
    assert.equal(res.cooldowns.daily_streak, 5);
    assert.equal(res.cooldowns.work_streak, 3);
    assert.equal(res.cooldowns.mine_count, 12);
    assert.equal(res.cooldowns.small_counter, 42);
    assert.equal(res.cooldowns.custom_flag, true);
    assert.equal(Object.hasOwn(res.cooldowns, "stale_iso"), false);
    assert.equal(Object.hasOwn(res.cooldowns, "stale_epoch"), false);

    const second = cronManager.pruneStaleCooldowns(res.cooldowns, now);
    assert.equal(second.modified, false);
  });

  it("cacheManager meneruskan silent: true untuk pembaruan cron dan silent: false jika bercampur aksi pemain", async () => {
    const origGetSurvival = cacheManager.getUserSurvival;
    const origSetCache = redisManager.setCache;
    const origTransaction = sequelize.transaction;
    const origUpdate = UserSurvival.update;
    const origIncrement = UserSurvival.increment;

    const recordedCalls = [];
    const userId = "101010101010101010";

    cacheManager.getUserSurvival = async () => ({
      userId,
      hp: 100,
      hunger: 80,
      thirst: 80,
      stamina: 50,
    });
    redisManager.setCache = async () => true;
    sequelize.transaction = async (_opts, cb) => cb({});
    UserSurvival.update = async (values, opts) => {
      recordedCalls.push({ op: "update", values, silent: opts?.silent });
      return [1];
    };
    UserSurvival.increment = async (values, opts) => {
      recordedCalls.push({ op: "increment", values, silent: opts?.silent });
      return [1];
    };

    restores.push(() => {
      cacheManager.getUserSurvival = origGetSurvival;
      redisManager.setCache = origSetCache;
      sequelize.transaction = origTransaction;
      UserSurvival.update = origUpdate;
      UserSurvival.increment = origIncrement;
    });

    await cacheManager.updateUserSurvival(
      userId,
      { stamina: 100 },
      { silent: true },
    );
    await cacheManager.incrementUserSurvival(
      userId,
      { hunger: -5 },
      { silent: true },
    );
    await cacheManager.flushUser(userId);

    assert.equal(recordedCalls.length, 2);
    assert.equal(recordedCalls[0].silent, true);
    assert.equal(recordedCalls[1].silent, true);

    recordedCalls.length = 0;
    await cacheManager.incrementUserSurvival(
      userId,
      { hunger: -5 },
      { silent: true },
    );
    await cacheManager.incrementUserSurvival(userId, { hunger: 25 });
    await cacheManager.flushUser(userId);

    assert.equal(recordedCalls.length, 1);
    assert.equal(recordedCalls[0].silent, false);
    assert.equal(recordedCalls[0].values.hunger, 20);
  });

  it("survivalVitalDecay melewati akun di lantai vital (hp=1, hunger=0, thirst=0) dan memakai silent: true untuk user aktif", async () => {
    const origUpdate = cacheManager.updateUserSurvival;
    const origIncrement = cacheManager.incrementUserSurvival;
    const origGetProfile = cacheManager.getUserProfile;

    const incCalls = [];
    const updateCalls = [];

    cacheManager.incrementUserSurvival = async (uid, deltas, opts) => {
      incCalls.push({ uid, deltas, opts });
      return true;
    };
    cacheManager.updateUserSurvival = async (uid, patch, opts) => {
      updateCalls.push({ uid, patch, opts });
      return true;
    };
    cacheManager.getUserProfile = async () => ({ isPremium: false });

    restores.push(() => {
      cacheManager.updateUserSurvival = origUpdate;
      cacheManager.incrementUserSurvival = origIncrement;
      cacheManager.getUserProfile = origGetProfile;
    });

    const floorRes = await survivalVitalDecay.processSingleUserDecay(
      {
        userId: "202020202020202020",
        hp: 1,
        hunger: 0,
        thirst: 0,
        stamina: 50,
        currentLocation: "desa",
        propertyId: "jalanan",
        rpg_state: { weather: "cerah", sick: false },
      },
      { isPremium: false },
    );
    assert.equal(floorRes.processed, false);
    assert.equal(incCalls.length, 0);
    assert.equal(updateCalls.length, 0);

    const activeRes = await survivalVitalDecay.processSingleUserDecay(
      {
        userId: "303030303030303030",
        hp: 100,
        hunger: 80,
        thirst: 80,
        stamina: 70,
        currentLocation: "desa",
        propertyId: "jalanan",
        rpg_state: {
          difficulty: "Sulit",
          weather: "cerah",
          sick: false,
          last_energy_reset: new Date().toISOString(),
        },
      },
      { isPremium: false },
    );
    assert.equal(activeRes.processed, true);
    assert.equal(incCalls.length, 1);
    assert.equal(incCalls[0].opts?.silent, true);
  });

  it("voteRewards menggunakan withLock + mutateUserSurvivalJson tanpa UserSurvival.findOrCreate dan menolak vote ganda", async () => {
    const origFindOrCreate = UserSurvival.findOrCreate;
    const origWithLock = cacheManager.withLock;
    const origMutateSurvival = cacheManager.mutateUserSurvivalJson;
    const origGetSurvival = cacheManager.getUserSurvival;
    const origExtend = entitlementService.extendUserPremium;
    const origReward = currency.reward;
    const origSmartInvalidate = cacheManager.smartInvalidateUserCanvas;
    const origInvProfile = cacheManager.invalidateUserProfile;
    const origInvSurvival = cacheManager.invalidateUserSurvival;
    const origMutateProfile = cacheManager.mutateUserProfileJson;

    const userId = "505050505050505050";
    let findOrCreateCalls = 0;
    let lockKeyUsed = null;
    const survivalState = {
      userId,
      rpg_state: {},
      coupons: 0,
      sukamajuCoins: 0,
    };

    UserSurvival.findOrCreate = async () => {
      findOrCreateCalls += 1;
      throw new Error("Bypass UserSurvival.findOrCreate dilarang");
    };
    cacheManager.withLock = async (key, _ttl, fn) => {
      lockKeyUsed = key;
      return fn();
    };
    cacheManager.mutateUserSurvivalJson = async (_uid, _field, mutator) => {
      const next = mutator(survivalState.rpg_state);
      if (!next) return { ok: false, reason: "aborted" };
      survivalState.rpg_state = next;
      return { ok: true, value: next };
    };
    cacheManager.getUserSurvival = async () => survivalState;
    entitlementService.extendUserPremium = async (_uid, ms) =>
      new Date(Date.now() + ms);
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
    cacheManager.mutateUserProfileJson = async () => ({ ok: true });

    restores.push(() => {
      UserSurvival.findOrCreate = origFindOrCreate;
      cacheManager.withLock = origWithLock;
      cacheManager.mutateUserSurvivalJson = origMutateSurvival;
      cacheManager.getUserSurvival = origGetSurvival;
      entitlementService.extendUserPremium = origExtend;
      currency.reward = origReward;
      cacheManager.smartInvalidateUserCanvas = origSmartInvalidate;
      cacheManager.invalidateUserProfile = origInvProfile;
      cacheManager.invalidateUserSurvival = origInvSurvival;
      cacheManager.mutateUserProfileJson = origMutateProfile;
    });

    const first = await voteRewards.grantVoteRewards(userId, {
      isWeekend: false,
      dropTrialVoucher: false,
    });
    assert.equal(first.ok, true);
    assert.equal(findOrCreateCalls, 0);
    assert.equal(lockKeyUsed, `vote:${userId}`);
    assert.equal(survivalState.rpg_state.vote_total, 1);

    const duplicate = await voteRewards.grantVoteRewards(userId, {
      isWeekend: false,
      dropTrialVoucher: false,
    });
    assert.equal(duplicate.ok, false);
    assert.equal(duplicate.reason, "cooldown");
    assert.equal(survivalState.rpg_state.vote_total, 1);
  });

  it("POST /api/user/settings memakai mutateUserProfileJson dan mempertahankan field notification_prefs lain", async () => {
    const origMutateProfile = cacheManager.mutateUserProfileJson;
    const origUpdateProfile = cacheManager.updateUserProfile;

    const userId = "606060606060606060";
    let persistedPrefs = {
      dm_authorized: false,
      stamina_full: true,
      quest_reset: true,
      event_news: true,
      last_digest_at: "2026-12-16T20:30:01.964Z",
      sent_vote_reminder: true,
    };
    let updateCalls = 0;

    cacheManager.mutateUserProfileJson = async (_uid, field, mutator) => {
      assert.equal(field, "notification_prefs");
      const next = mutator(persistedPrefs);
      if (!next) return { ok: false, reason: "aborted" };
      persistedPrefs = next;
      return { ok: true, value: next };
    };
    cacheManager.updateUserProfile = async () => {
      updateCalls += 1;
      return true;
    };

    restores.push(() => {
      cacheManager.mutateUserProfileJson = origMutateProfile;
      cacheManager.updateUserProfile = origUpdateProfile;
    });

    const router = createUserRouter({
      users: { cache: new Map(), fetch: async () => null },
      user: { displayAvatarURL: () => "" },
    });
    const handlers = findRouteHandler(router, "post", "/api/user/settings");
    assert.ok(handlers);

    const { req, res, getStatus, getJson } = createReqRes({
      user: { id: userId },
      body: { key: "aiChatEnabled", value: true },
    });
    await runHandlers(handlers, req, res);

    assert.equal(getStatus(), 200);
    assert.equal(getJson()?.success, true);
    assert.equal(updateCalls, 0);
    assert.equal(persistedPrefs.dm_authorized, true);
    assert.equal(persistedPrefs.last_digest_at, "2026-12-16T20:30:01.964Z");
    assert.equal(persistedPrefs.sent_vote_reminder, true);
  });

  it("survivalVitalDecay mematuhi mode kesulitan: Mudah/Normal 0 drain + shelter recovery, Sulit lantai 20, Ekstrim lantai 10, 0 HP drain", async () => {
    const origUpdate = cacheManager.updateUserSurvival;
    const origIncrement = cacheManager.incrementUserSurvival;
    const origGetProfile = cacheManager.getUserProfile;

    const incCalls = [];
    const updateCalls = [];

    cacheManager.incrementUserSurvival = async (uid, deltas, opts) => {
      incCalls.push({ uid, deltas, opts });
      return true;
    };
    cacheManager.updateUserSurvival = async (uid, patch, opts) => {
      updateCalls.push({ uid, patch, opts });
      return true;
    };
    cacheManager.getUserProfile = async () => ({ isPremium: false });

    restores.push(() => {
      cacheManager.updateUserSurvival = origUpdate;
      cacheManager.incrementUserSurvival = origIncrement;
      cacheManager.getUserProfile = origGetProfile;
    });

    const nowIso = new Date().toISOString();

    // Mudah/Normal di jalanan: 0 passive drain meski badai & sakit
    const normalRes = await survivalVitalDecay.processSingleUserDecay(
      {
        userId: "707070707070707070",
        hp: 100,
        hunger: 60,
        thirst: 60,
        stamina: 50,
        currentLocation: "tambang",
        propertyId: "jalanan",
        rpg_state: {
          difficulty: "Normal",
          weather: "badai",
          sick: true,
          last_energy_reset: nowIso,
        },
      },
      { isPremium: false },
    );
    assert.equal(normalRes.processed, false);
    assert.equal(incCalls.length, 0);

    // Normal di rumah: 0 drain + shelter recovery (+15 stamina, +10 hp)
    const homeRes = await survivalVitalDecay.processSingleUserDecay(
      {
        userId: "707070707070707071",
        hp: 80,
        hunger: 60,
        thirst: 60,
        stamina: 50,
        survival_level: 1,
        currentLocation: "desa",
        propertyId: "rumah",
        rpg_state: { difficulty: "Normal", last_energy_reset: nowIso },
      },
      { isPremium: false },
    );
    assert.equal(homeRes.processed, true);
    assert.deepEqual(incCalls[0].deltas, { stamina: 15, hp: 10 });
    assert.equal(incCalls[0].opts?.silent, true);

    // Sulit dekat lantai 20 -> clamp tepat di 20, 0 hp/stamina drain
    incCalls.length = 0;
    const hardClamp = await survivalVitalDecay.processSingleUserDecay(
      {
        userId: "717171717171717171",
        hp: 100,
        hunger: 21,
        thirst: 22,
        stamina: 60,
        currentLocation: "hutan",
        propertyId: "jalanan",
        rpg_state: {
          difficulty: "Sulit",
          weather: "badai",
          sick: true,
          last_energy_reset: nowIso,
        },
      },
      { isPremium: false },
    );
    assert.equal(hardClamp.processed, true);
    assert.deepEqual(incCalls[0].deltas, { hunger: -1, thirst: -2 });
    assert.equal(incCalls[0].opts?.silent, true);

    // Ekstrim di lantai 10 -> 0 drain lebih lanjut, 0 hp drain
    incCalls.length = 0;
    const extremeFloor = await survivalVitalDecay.processSingleUserDecay(
      {
        userId: "717171717171717172",
        hp: 50,
        hunger: 10,
        thirst: 10,
        stamina: 60,
        currentLocation: "tambang",
        propertyId: "jalanan",
        rpg_state: {
          difficulty: "Ekstrim",
          weather: "badai",
          sick: true,
          last_energy_reset: nowIso,
        },
      },
      { isPremium: false },
    );
    assert.equal(extremeFloor.processed, false);
    assert.equal(incCalls.length, 0);

    // Shelter gudang & kos di mode Sulit hanya drain -1 / -1 + recovery jika kurang
    incCalls.length = 0;
    for (const propertyId of ["gudang", "kos"]) {
      const shelterRes = await survivalVitalDecay.processSingleUserDecay(
        {
          userId: `7272727272727272${propertyId === "gudang" ? "01" : "02"}`,
          hp: 120,
          hunger: 80,
          thirst: 80,
          stamina: 100,
          survival_level: 1,
          currentLocation: "kota_pratama",
          propertyId,
          rpg_state: {
            difficulty: "Sulit",
            weather: "badai",
            sick: true,
            last_energy_reset: nowIso,
          },
        },
        { isPremium: false },
      );
      assert.equal(shelterRes.processed, true);
    }
    assert.equal(incCalls.length, 2);
    assert.deepEqual(incCalls[0].deltas, { hunger: -1, thirst: -1 });
    assert.deepEqual(incCalls[1].deltas, { hunger: -1, thirst: -1 });
    assert.equal(incCalls[0].opts?.silent, true);
    assert.equal(incCalls[1].opts?.silent, true);
  });

  it("canChangeDifficulty: Mudah<->Normal bebas, Sulit/Ekstrim cooldown 24 jam", () => {
    const {
      canChangeDifficulty,
      DIFFICULTY_SWITCH_COOLDOWN_MS,
    } = require("../src/survival/helpers/difficultyHelper");
    const now = Date.UTC(2026, 11, 23, 3, 0, 0);

    // Mudah <-> Normal bebas bahkan jika baru saja ganti
    const freeRes = canChangeDifficulty(
      {
        difficulty: "Mudah",
        last_difficulty_change_at: new Date(now - 60_000).toISOString(),
      },
      "Normal",
      now,
    );
    assert.equal(freeRes.ok, true);
    assert.equal(freeRes.requiresCooldown, false);

    // Masuk Sulit saat baru ganti 1 jam lalu -> ditolak cooldown
    const blockedRes = canChangeDifficulty(
      {
        difficulty: "Normal",
        last_difficulty_change_at: new Date(now - 3600_000).toISOString(),
      },
      "Sulit",
      now,
    );
    assert.equal(blockedRes.ok, false);
    assert.equal(blockedRes.reason, "cooldown");
    assert.ok(blockedRes.remainingMs > 0);

    // Keluar Ekstrim setelah >= 24 jam -> diizinkan
    const allowedRes = canChangeDifficulty(
      {
        difficulty: "Ekstrim",
        last_difficulty_change_at: new Date(
          now - DIFFICULTY_SWITCH_COOLDOWN_MS - 1000,
        ).toISOString(),
      },
      "Normal",
      now,
    );
    assert.equal(allowedRes.ok, true);
    assert.equal(allowedRes.requiresCooldown, true);
  });

  it("survivalVitalDecay meneruskan { silent: true } saat memicu checkAndRescueDeadEnd", async () => {
    const origUpdate = cacheManager.updateUserSurvival;
    const origDebitSurvival = cacheManager.debitUserSurvival;
    const origDebitProfile = cacheManager.debitUserProfile;

    const updateCalls = [];
    cacheManager.updateUserSurvival = async (uid, patch, opts) => {
      updateCalls.push({ uid, patch, opts });
      return true;
    };
    cacheManager.debitUserSurvival = async () => ({ ok: true, amount: 0 });
    cacheManager.debitUserProfile = async () => ({ ok: true, amount: 0 });

    restores.push(() => {
      cacheManager.updateUserSurvival = origUpdate;
      cacheManager.debitUserSurvival = origDebitSurvival;
      cacheManager.debitUserProfile = origDebitProfile;
    });

    const res = await survivalVitalDecay.processSingleUserDecay(
      {
        userId: "737373737373737373",
        hp: 0,
        hunger: 0,
        thirst: 0,
        stamina: 0,
        sukamajuCoins: 0,
        survival_level: 1,
        currentLocation: "desa",
        propertyId: "jalanan",
        rpg_state: { weather: "cerah", sick: false },
      },
      { isPremium: false, pratamaDollars: 0 },
    );

    assert.equal(res.processed, true);
    assert.equal(res.passedOut, true);
    assert.equal(updateCalls.length, 1);
    assert.equal(updateCalls[0].opts?.silent, true);
  });
});
