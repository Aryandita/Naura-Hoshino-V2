"use strict";

const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const cron = require("node-cron");
const { Op } = require("sequelize");

const cronManager = require("../src/managers/cronManager");
const cacheManager = require("../src/managers/cacheManager");
const redisManager = require("../src/managers/redisManager");
const cacheInvalidator = require("../src/managers/cacheInvalidator");
const errorHandler = require("../src/managers/errorHandler");
const dbMigrator = require("../src/managers/dbMigrator");
const survivalVitals = require("../src/survival/helpers/survivalVitals");
const survivalVitalDecay = require("../src/survival/helpers/survivalVitalDecay");
const env = require("../src/config/env");

const UserProfile = require("../src/models/UserProfile");
const UserSurvival = require("../src/models/UserSurvival");
const UserReminder = require("../src/models/UserReminder");
const UserPet = require("../src/models/UserPet");
const GuildSettings = require("../src/models/GuildSettings");
const notificationManager = require("../src/managers/notificationManager");
const notificationCenter = require("../src/services/notificationCenter");

const REPO_ROOT = path.resolve(__dirname, "..");

describe("M4: Cron Lifecycle, Shutdown Guard, Batching, Caching & Schema v58", () => {
  afterEach(() => {
    cronManager.stopAll();
    cronManager.invalidateQotdCache();
    errorHandler.clearIncidents();
  });

  it("cronManager.init tracks ScheduledTasks and stopAll/stop halts and clears all tasks", () => {
    const fakeTasks = [];
    const origSchedule = cron.schedule;
    cron.schedule = (_expr, cb) => {
      const task = {
        stopped: false,
        destroyed: false,
        cb,
        stop() {
          this.stopped = true;
        },
        destroy() {
          this.destroyed = true;
        },
      };
      fakeTasks.push(task);
      return task;
    };

    try {
      const mockClient = {
        isShuttingDown: false,
        guilds: { cache: new Map() },
      };
      cronManager.init(mockClient);

      assert.ok(fakeTasks.length > 0, "Expected cron jobs to be registered");
      assert.equal(cronManager.getRegisteredTaskCount(), fakeTasks.length);
      assert.equal(cronManager.isStopped(), false);

      const stopRes = cronManager.stopAll();
      assert.equal(stopRes.stoppedCount, fakeTasks.length);
      assert.equal(cronManager.getRegisteredTaskCount(), 0);
      assert.equal(cronManager.isStopped(), true);
      assert.ok(fakeTasks.every((t) => t.stopped && t.destroyed));

      // Alias stop() also works cleanly
      assert.equal(typeof cronManager.stop, "function");
      assert.deepEqual(cronManager.stop(), { stoppedCount: 0 });
    } finally {
      cron.schedule = origSchedule;
    }
  });

  it("runGuardedCronJob skips execution when stopped or client.isShuttingDown is true", async () => {
    let scheduledCb = null;
    const origSchedule = cron.schedule;
    cron.schedule = (_expr, cb) => {
      scheduledCb = cb;
      return { stop() {}, destroy() {} };
    };

    try {
      let runs = 0;
      cronManager.init({ isShuttingDown: false, guilds: { cache: new Map() } });
      cronManager.stopAll();

      // Re-open with init on a shutting down client
      const client = { isShuttingDown: true, guilds: { cache: new Map() } };
      cronManager.init(client);
      cronManager.stopAll();

      cronManager.runGuardedCronJob("Test Guarded", "* * * * *", async () => {
        runs += 1;
      });

      // Because cronManager is stopped, callback must early-return
      await scheduledCb();
      assert.equal(runs, 0);
    } finally {
      cron.schedule = origSchedule;
    }
  });

  it("errorHandler.dispatchCrashAlert skips DM REST calls when client is destroyed or shutting down", async () => {
    const origOwnerIds = env.OWNER_IDS;
    const origWebhook = env.ERROR_WEBHOOK_URL;
    env.OWNER_IDS = ["123456789012345678"];
    env.ERROR_WEBHOOK_URL = null;

    let fetchCalls = 0;
    const baseClient = () => ({
      shard: { ids: [0] },
      users: {
        fetch: async () => {
          fetchCalls += 1;
          return { send: async () => {} };
        },
      },
    });

    try {
      const classification = errorHandler.classifyError(
        new Error("Shutdown error"),
      );

      await errorHandler.dispatchCrashAlert({
        err: new Error("destroyed client"),
        type: "Test",
        client: { ...baseClient(), destroyed: true },
        classification,
      });

      await errorHandler.dispatchCrashAlert({
        err: new Error("shutting down client"),
        type: "Test",
        client: { ...baseClient(), isShuttingDown: true },
        classification,
      });

      await errorHandler.dispatchCrashAlert({
        err: new Error("ws destroyed"),
        type: "Test",
        client: { ...baseClient(), ws: { destroyed: true } },
        classification,
      });

      await errorHandler.dispatchCrashAlert({
        err: new Error("rest destroyed"),
        type: "Test",
        client: {
          ...baseClient(),
          rest: { requestManager: { destroyed: true } },
        },
        classification,
      });

      assert.equal(
        fetchCalls,
        0,
        "client.users.fetch must never be called when client is destroyed or shutting down",
      );
    } finally {
      env.OWNER_IDS = origOwnerIds;
      env.ERROR_WEBHOOK_URL = origWebhook;
    }
  });

  it("lifecycleManager.gracefulTeardown stops cronManager before xpBuffer.flush and guards shutdown DMs", () => {
    const script = [
      "const path = require('path');",
      "const root = process.env.NAURA_TEST_ROOT;",
      "const J = (...p) => path.join(root, ...p);",
      "const order = [];",
      "const cronManager = require(J('src/managers/cronManager.js'));",
      "cronManager.stopAll = () => { order.push('cron.stopAll'); return { stoppedCount: 2 }; };",
      "const xpBuffer = require(J('src/leveling/xpBuffer.js'));",
      "xpBuffer.stop = () => { order.push('xp.stop'); };",
      "xpBuffer.flush = async () => { order.push('xp.flush'); return 0; };",
      "const cacheManager = require(J('src/managers/cacheManager.js'));",
      "cacheManager.flushAll = async () => { order.push('cache.flushAll'); };",
      "const dbm = require(J('src/managers/dbManager.js'));",
      "dbm.stopDatabaseHealthCheck = () => { order.push('db.stopHealth'); };",
      "dbm.sequelize.close = async () => { order.push('sequelize.close'); };",
      "const redis = require(J('src/managers/redisManager.js'));",
      "redis.client = { quit: async () => { order.push('redis.quit'); } };",
      "const env = require(J('src/config/env.js'));",
      "env.OWNER_IDS = ['123456789012345678'];",
      "env.ERROR_WEBHOOK_URL = null;",
      "const errorHandler = require(J('src/managers/errorHandler.js'));",
      "const lm = require(J('src/managers/lifecycleManager.js'));",
      "let dmFetchCalls = 0;",
      "const client = { destroy: () => { order.push('client.destroy'); }, users: { fetch: async () => { dmFetchCalls++; return null; } } };",
      "(async () => {",
      "  await lm.gracefulTeardown(client, { mode: 'shutdown', reason: 'm4test', user: 'test' });",
      "  await errorHandler.dispatchCrashAlert({ err: new Error('post teardown'), type: 'Test', client, classification: errorHandler.classifyError(new Error('x')) });",
      "  console.log('RESULT:' + JSON.stringify({ order, dmFetchCalls }));",
      "})().catch((err) => { console.error(err); process.exit(1); });",
    ].join("\n");

    const res = spawnSync(process.execPath, ["-e", script], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      timeout: 60000,
      env: { ...process.env, NAURA_TEST_ROOT: REPO_ROOT, NODE_ENV: "test" },
    });

    assert.equal(res.status, 0, res.stderr || res.stdout);
    const line = (res.stdout || "")
      .split(/\r?\n/)
      .find((l) => l.startsWith("RESULT:"));
    assert.ok(line, "Missing RESULT output");
    const { order, dmFetchCalls } = JSON.parse(line.slice(7));

    assert.equal(dmFetchCalls, 0);
    assert.ok(order.indexOf("cron.stopAll") !== -1);
    assert.ok(order.indexOf("cron.stopAll") < order.indexOf("xp.flush"));
    assert.ok(order.indexOf("xp.flush") < order.indexOf("cache.flushAll"));
    assert.ok(
      order.indexOf("client.destroy") < order.indexOf("sequelize.close"),
    );
  });

  it("survivalVitalDecay batches UserProfile reads into chunks of 25 and preserves cacheManager write-behind", async () => {
    const origSurvivalFindAll = UserSurvival.findAll;
    const origProfileFindAll = UserProfile.findAll;
    const origGetProfile = cacheManager.getUserProfile;
    const origGetSurvival = cacheManager.getUserSurvival;
    const origIncrement = cacheManager.incrementUserSurvival;
    const origUpdate = cacheManager.updateUserSurvival;

    const totalUsers = 30;
    const nowIso = new Date().toISOString();
    const fakeSurvivals = Array.from({ length: totalUsers }, (_, idx) => ({
      userId: `100000000000000${String(100 + idx)}`,
      currentLocation: idx % 2 === 0 ? "desa" : "hutan",
      propertyId: idx === 0 ? "rumah" : "jalanan",
      hunger: 80,
      thirst: 80,
      stamina: 60,
      hp: 100,
      sukamajuCoins: 500,
      survival_level: 1,
      rpg_state: JSON.stringify({
        difficulty: "Sulit",
        weather: "cerah",
        sick: false,
        last_energy_reset: nowIso,
      }),
    }));

    const profileBatchSizes = [];
    let getUserProfileCalls = 0;
    let getUserSurvivalCalls = 0;
    const incrementCalls = [];

    UserSurvival.findAll = async () => fakeSurvivals;
    UserProfile.findAll = async (opts) => {
      const ids = opts?.where?.userId?.[Op.in] || [];
      profileBatchSizes.push(ids.length);
      return ids.map((id) => ({
        userId: id,
        isPremium: false,
        premiumUntil: null,
        premium_tier: "none",
        pratamaDollars: 100,
      }));
    };
    cacheManager.getUserProfile = async () => {
      getUserProfileCalls += 1;
      return null;
    };
    cacheManager.getUserSurvival = async () => {
      getUserSurvivalCalls += 1;
      return null;
    };
    cacheManager.incrementUserSurvival = async (userId, deltas) => {
      incrementCalls.push({ userId, deltas });
      return true;
    };
    cacheManager.updateUserSurvival = async () => true;

    try {
      const res = await survivalVitalDecay.processVitalDecayCycle();
      assert.equal(res.processedCount, totalUsers);
      assert.deepEqual(profileBatchSizes, [25, 5]);
      assert.equal(getUserProfileCalls, 0);
      assert.equal(getUserSurvivalCalls, 0);
      assert.ok(incrementCalls.length >= totalUsers);
    } finally {
      UserSurvival.findAll = origSurvivalFindAll;
      UserProfile.findAll = origProfileFindAll;
      cacheManager.getUserProfile = origGetProfile;
      cacheManager.getUserSurvival = origGetSurvival;
      cacheManager.incrementUserSurvival = origIncrement;
      cacheManager.updateUserSurvival = origUpdate;
    }
  });

  it("survivalVitals functions accept optional { survivalRecord, profileRecord } without breaking defaults", async () => {
    const origGetProfile = cacheManager.getUserProfile;
    const origGetSurvival = cacheManager.getUserSurvival;
    const origIncrement = cacheManager.incrementUserSurvival;
    const origUpdate = cacheManager.updateUserSurvival;
    const origDebitProfile = cacheManager.debitUserProfile;

    let getProfileCalls = 0;
    let getSurvivalCalls = 0;
    const incLogs = [];
    const updateLogs = [];

    cacheManager.getUserProfile = async () => {
      getProfileCalls += 1;
      return { isPremium: false, pratamaDollars: 0 };
    };
    cacheManager.getUserSurvival = async () => {
      getSurvivalCalls += 1;
      return null;
    };
    cacheManager.incrementUserSurvival = async (uid, deltas) => {
      incLogs.push({ uid, deltas });
      return true;
    };
    cacheManager.updateUserSurvival = async (uid, patch) => {
      updateLogs.push({ uid, patch });
      return true;
    };
    cacheManager.debitUserProfile = async (_uid, _field, amt) => ({
      ok: true,
      amount: amt,
    });

    try {
      const survivalRecord = {
        userId: "123456789012345678",
        hp: 90,
        hunger: 80,
        thirst: 70,
        stamina: 50,
        survival_level: 1,
        currentLocation: "kota",
        rpg_state: { last_energy_reset: new Date().toISOString() },
      };
      const profileRecord = {
        userId: "123456789012345678",
        isPremium: true,
        premiumUntil: new Date(Date.now() + 86400000).toISOString(),
        premium_tier: "vip",
        pratamaDollars: 200,
      };

      const resetRes = await survivalVitals.checkAndApplyEnergyReset(
        "123456789012345678",
        survivalRecord,
        { profileRecord },
      );
      assert.equal(resetRes.reset, false);

      const recRes = await survivalVitals.recoverVitals(
        "123456789012345678",
        { stamina: 20 },
        null,
        { survivalRecord, profileRecord },
      );
      assert.equal(recRes.stamina, 70);

      const drainRes = await survivalVitals.drainVitals(
        "123456789012345678",
        { hunger: 10 },
        { survivalRecord, profileRecord },
      );
      assert.equal(drainRes.hunger, 70);

      const rescueRes = await survivalVitals.checkAndRescueDeadEnd(
        "123456789012345678",
        { ...survivalRecord, hp: 0 },
        { profileRecord },
      );
      assert.equal(rescueRes.rescued, true);
      assert.equal(rescueRes.penalty, 25);

      assert.equal(getProfileCalls, 0);
      assert.equal(getSurvivalCalls, 0);
      assert.equal(incLogs.length, 2);
      assert.equal(updateLogs.length, 1);
    } finally {
      cacheManager.getUserProfile = origGetProfile;
      cacheManager.getUserSurvival = origGetSurvival;
      cacheManager.incrementUserSurvival = origIncrement;
      cacheManager.updateUserSurvival = origUpdate;
      cacheManager.debitUserProfile = origDebitProfile;
    }
  });

  it("runCustomRemindersCheck queries notified=false, limit 200, and bulk destroys processed IDs", async () => {
    const origFindAll = UserReminder.findAll;
    const origDestroy = UserReminder.destroy;
    const origSendNotif = notificationManager.sendNotification;

    let capturedQuery = null;
    const destroyCalls = [];
    const sentUsers = [];

    UserReminder.findAll = async (opts) => {
      capturedQuery = opts;
      return [
        { id: 1, userId: "invalid", message: "bad", remindAt: new Date() },
        {
          id: 2,
          userId: "123456789012345678",
          message: "Drink water",
          remindAt: new Date(),
        },
        {
          id: 3,
          userId: "234567890123456789",
          message: "Claim daily",
          remindAt: new Date(),
        },
      ];
    };
    UserReminder.destroy = async (opts) => {
      destroyCalls.push(opts);
      return 3;
    };
    notificationManager.sendNotification = async (_client, userId) => {
      sentUsers.push(userId);
      return true;
    };

    try {
      const res = await cronManager.runCustomRemindersCheck({});
      assert.equal(capturedQuery.where.notified, false);
      assert.equal(capturedQuery.limit, 200);
      assert.deepEqual(capturedQuery.order, [["remindAt", "ASC"]]);
      assert.equal(sentUsers.length, 2);
      assert.equal(destroyCalls.length, 1);
      assert.deepEqual(destroyCalls[0].where.id[Op.in], [1, 2, 3]);
      assert.equal(res.processedCount, 3);
      assert.equal(res.deletedCount, 3);
    } finally {
      UserReminder.findAll = origFindAll;
      UserReminder.destroy = origDestroy;
      notificationManager.sendNotification = origSendNotif;
    }
  });

  it("runStaminaFullCheck avoids eager join, batches UserProfile lookups, and dispatches concurrently", async () => {
    const origSurvivalFindAll = UserSurvival.findAll;
    const origProfileFindAll = UserProfile.findAll;
    const origDispatch = notificationCenter.checkAndDispatchAdventureDigest;

    let survivalQueryOpts = null;
    const profileBatches = [];
    const dispatchedUsers = [];

    UserSurvival.findAll = async (opts) => {
      survivalQueryOpts = opts;
      return Array.from({ length: 28 }, (_, i) => ({
        userId: `300000000000000${String(100 + i)}`,
      }));
    };
    UserProfile.findAll = async (opts) => {
      const ids = opts?.where?.userId?.[Op.in] || [];
      profileBatches.push(ids.length);
      return ids.map((id, idx) => ({
        userId: id,
        notification_prefs:
          idx % 2 === 0
            ? JSON.stringify({ stamina_full: true, adventure_digest: true })
            : { stamina_full: false, adventure_digest: true },
      }));
    };
    notificationCenter.checkAndDispatchAdventureDigest = async (userId) => {
      dispatchedUsers.push(userId);
      return { sent: true };
    };

    try {
      const res = await cronManager.runStaminaFullCheck({});
      assert.equal(survivalQueryOpts.include, undefined);
      assert.deepEqual(profileBatches, [25, 3]);
      assert.equal(res.checkedCount, 28);
      assert.equal(dispatchedUsers.length, 15);
    } finally {
      UserSurvival.findAll = origSurvivalFindAll;
      UserProfile.findAll = origProfileFindAll;
      notificationCenter.checkAndDispatchAdventureDigest = origDispatch;
    }
  });

  it("QOTD Scheduler caches enabled guilds and invalidates via cacheInvalidator.invalidateGuild", async () => {
    const origGuildFindAll = GuildSettings.findAll;
    const origGuildFindOne = GuildSettings.findOne;
    const origGetCache = redisManager.getCache;
    const origSetCache = redisManager.setCache;
    const origDelCache = redisManager.deleteCache;
    const origPublish = redisManager.publish;

    let dbFindAllCalls = 0;
    const store = new Map();
    const deletedKeys = [];

    GuildSettings.findAll = async () => {
      dbFindAllCalls += 1;
      return [
        {
          guildId: "111111111111111111",
          settings: JSON.stringify({
            qotd: {
              enabled: true,
              time: "99:99",
              lastAsked: null,
              channelId: "ch1",
              questions: ["Q1"],
            },
          }),
        },
        {
          guildId: "222222222222222222",
          settings: { qotd: { enabled: false } },
        },
      ];
    };
    GuildSettings.findOne = async () => null;
    redisManager.getCache = async (key) =>
      store.has(key) ? store.get(key) : null;
    redisManager.setCache = async (key, val) => {
      store.set(key, val);
      return "OK";
    };
    redisManager.deleteCache = async (key) => {
      deletedKeys.push(key);
      store.delete(key);
    };
    redisManager.publish = async () => {};

    try {
      const mockClient = { channels: { cache: new Map() } };

      await cronManager.runQotdScheduler(mockClient);
      await cronManager.runQotdScheduler(mockClient);
      assert.equal(
        dbFindAllCalls,
        1,
        "Second QOTD tick must use L1/Redis cache without scanning GuildSettings",
      );
      assert.ok(store.has("qotd:enabled_guilds"));

      await cacheInvalidator.invalidateGuild("111111111111111111");
      assert.ok(deletedKeys.includes("qotd:enabled_guilds"));
      assert.ok(deletedKeys.includes("guild:settings:111111111111111111"));

      await cronManager.runQotdScheduler(mockClient);
      assert.equal(
        dbFindAllCalls,
        2,
        "QOTD cache must refresh from DB after guild invalidation",
      );
    } finally {
      GuildSettings.findAll = origGuildFindAll;
      GuildSettings.findOne = origGuildFindOne;
      redisManager.getCache = origGetCache;
      redisManager.setCache = origSetCache;
      redisManager.deleteCache = origDelCache;
      redisManager.publish = origPublish;
    }
  });

  it("runAnalyticsPrecomputation runs parallel aggregates with single UserProfile query and caches result", async () => {
    const origProfileCount = UserProfile.count;
    const origProfileFindAll = UserProfile.findAll;
    const origSurvivalFindAll = UserSurvival.findAll;
    const origPetCount = UserPet.count;
    const origSetCache = redisManager.setCache;

    let profileCountCalls = 0;
    let profileFindAllCalls = 0;
    const redisWrites = [];

    UserProfile.count = async () => {
      profileCountCalls += 1;
      return 0;
    };
    UserProfile.findAll = async () => {
      profileFindAllCalls += 1;
      return [{ totalUsers: 42, totalWallet: 1000, totalBank: 2500 }];
    };
    UserSurvival.findAll = async () => [
      { totalCoupons: 15, totalFragments: 9000 },
    ];
    UserPet.count = async () => 12;
    redisManager.setCache = async (key, val, ttl) => {
      redisWrites.push({ key, val, ttl });
      return "OK";
    };

    try {
      const overview = await cronManager.runAnalyticsPrecomputation({
        guilds: { cache: new Map([["g1", {}]]) },
      });

      assert.equal(profileCountCalls, 0);
      assert.equal(profileFindAllCalls, 1);
      assert.equal(overview.totalUsers, 42);
      assert.equal(overview.totalGuilds, 1);
      assert.equal(overview.totalPets, 12);
      assert.equal(overview.economy.totalWallet, 1000);
      assert.equal(overview.economy.totalBank, 2500);
      assert.equal(overview.economy.totalCoupons, 15);
      assert.equal(overview.economy.totalFragments, 9000);

      assert.equal(redisWrites.length, 1);
      assert.equal(redisWrites[0].key, "analytics:cache:overview");
      assert.equal(redisWrites[0].ttl, 1900);
      assert.deepEqual(cronManager.getCachedAnalyticsOverview(), overview);
    } finally {
      UserProfile.count = origProfileCount;
      UserProfile.findAll = origProfileFindAll;
      UserSurvival.findAll = origSurvivalFindAll;
      UserPet.count = origPetCount;
      redisManager.setCache = origSetCache;
    }
  });

  it("dbMigrator appends v58_cron_query_indexes with valid MySQL and guarded PostgreSQL SQL", () => {
    const migration = dbMigrator.MIGRATIONS.find(
      (entry) => entry.id === "v58_cron_query_indexes",
    );
    assert.ok(migration, "v58_cron_query_indexes must exist in MIGRATIONS");
    assert.ok(!migration.sql.includes("IF NOT EXISTS"));
    assert.ok(migration.sql.includes("idx_user_reminders_due"));
    assert.ok(migration.sql.includes("idx_user_survivals_updated_at"));
    assert.ok(migration.sql.includes("idx_user_survivals_stamina"));
    assert.ok(migration.pgSql.includes("to_regclass('public.user_reminders')"));
    assert.ok(
      migration.pgSql.includes("to_regclass('public.\"UserSurvivals\"')"),
    );
    assert.equal(dbMigrator.splitStatements(migration.pgSql).length, 1);
  });
});
