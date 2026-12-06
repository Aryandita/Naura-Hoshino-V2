"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const cacheManager = require("./cacheManager");
const redisManager = require("./redisManager");
const UserProfile = require("../models/UserProfile");
const UserSurvival = require("../models/UserSurvival");

test("CacheManager - Signature Normalization & Write-Behind Safety", async (t) => {
  const userId = "test_user_cache_12345";

  // Mock loader dan Redis agar unit test sepenuhnya terisolasi dan tidak bergantung pada koneksi DB/Redis
  const origGetUserSurvival = cacheManager.getUserSurvival;
  const origGetUserProfile = cacheManager.getUserProfile;
  const origSetCache = redisManager.setCache;
  const origGetCache = redisManager.getCache;

  cacheManager.getUserSurvival = async () => ({
    userId,
    stamina: 100,
    starFragments: 500,
    coupons: 5,
  });
  cacheManager.getUserProfile = async () => ({
    userId,
    economy_wallet: 1000,
    economy_bank: 5000,
    dailyNotify: true,
  });
  redisManager.setCache = async () => true;
  redisManager.getCache = async () => null;

  t.after(() => {
    cacheManager.getUserSurvival = origGetUserSurvival;
    cacheManager.getUserProfile = origGetUserProfile;
    redisManager.setCache = origSetCache;
    redisManager.getCache = origGetCache;
    cacheManager.survivalQueue.delete(userId);
    cacheManager.writeQueue.delete(userId);
  });

  await t.test(
    "incrementUserSurvival normalizes string field and numeric value",
    async () => {
      // Clear write queue for this user
      cacheManager.survivalQueue.delete(userId);

      // Call with (userId, field, value)
      await cacheManager.incrementUserSurvival(userId, "starFragments", 250);

      const queued = cacheManager.survivalQueue.get(userId);
      assert.ok(queued, "Entry should exist in survivalQueue");
      assert.equal(queued.inc.sukamajuCoins ?? queued.inc.starFragments, 250);
      assert.equal(
        queued.inc["0"],
        undefined,
        "Must not contain indexed key '0'",
      );

      cacheManager.survivalQueue.delete(userId);
    },
  );

  await t.test(
    "incrementUserSurvival supports object delta format",
    async () => {
      cacheManager.survivalQueue.delete(userId);

      // Call with (userId, { starFragments: 100, coupons: 2 })
      await cacheManager.incrementUserSurvival(userId, {
        starFragments: 100,
        coupons: 2,
      });

      const queued = cacheManager.survivalQueue.get(userId);
      assert.ok(queued, "Entry should exist in survivalQueue");
      assert.equal(queued.inc.sukamajuCoins ?? queued.inc.starFragments, 100);
      assert.equal(queued.inc.scholarshipVouchers ?? queued.inc.coupons, 2);

      cacheManager.survivalQueue.delete(userId);
    },
  );

  await t.test(
    "incrementUserProfile normalizes string field and numeric value",
    async () => {
      cacheManager.writeQueue.delete(userId);

      await cacheManager.incrementUserProfile(userId, "economy_wallet", 500);

      const queued = cacheManager.writeQueue.get(userId);
      assert.ok(queued, "Entry should exist in writeQueue");
      assert.equal(queued.inc.pratamaDollars ?? queued.inc.economy_wallet, 500);
      assert.equal(
        queued.inc["0"],
        undefined,
        "Must not contain indexed key '0'",
      );

      cacheManager.writeQueue.delete(userId);
    },
  );

  await t.test(
    "updateUserSurvival normalizes string field and value",
    async () => {
      cacheManager.survivalQueue.delete(userId);

      await cacheManager.updateUserSurvival(userId, "stamina", 85);

      const queued = cacheManager.survivalQueue.get(userId);
      assert.ok(queued, "Entry should exist in survivalQueue");
      assert.equal(queued.set.stamina, 85);
      assert.equal(
        queued.set["0"],
        undefined,
        "Must not contain indexed key '0'",
      );

      cacheManager.survivalQueue.delete(userId);
    },
  );

  await t.test(
    "updateUserProfile normalizes string field and value",
    async () => {
      cacheManager.writeQueue.delete(userId);

      await cacheManager.updateUserProfile(userId, "dailyNotify", false);

      const queued = cacheManager.writeQueue.get(userId);
      assert.ok(queued, "Entry should exist in writeQueue");
      assert.equal(queued.set.dailyNotify, false);
      assert.equal(
        queued.set["0"],
        undefined,
        "Must not contain indexed key '0'",
      );

      cacheManager.writeQueue.delete(userId);
    },
  );

  await t.test(
    "_flushOne ignores non-attribute keys and does not invoke SQL with column '0'",
    async () => {
      // Inject corrupt entry into queue with numeric keys
      cacheManager.survivalQueue.set(userId, {
        set: { 0: "s", 1: "t", stamina: 90 },
        inc: { 0: 0, 1: 0, starFragments: 50 },
      });

      let capturedSet = null;
      let capturedInc = null;

      const originalUpdate = UserSurvival.update;
      const originalIncrement = UserSurvival.increment;

      UserSurvival.update = async (setObj) => {
        capturedSet = setObj;
        return [1];
      };
      UserSurvival.increment = async (incObj) => {
        capturedInc = incObj;
        return [1];
      };

      try {
        await cacheManager._flushOne(
          cacheManager.survivalQueue,
          UserSurvival,
          "UserSurvival",
          userId,
        );

        assert.ok(capturedSet, "update was called");
        assert.equal(capturedSet["0"], undefined, "column '0' was stripped");
        assert.equal(capturedSet.stamina, 90, "valid attribute retained");

        assert.ok(capturedInc, "increment was called");
        assert.equal(capturedInc["0"], undefined, "column '0' was stripped");
        assert.equal(capturedInc.starFragments, 50, "valid attribute retained");
      } finally {
        UserSurvival.update = originalUpdate;
        UserSurvival.increment = originalIncrement;
        cacheManager.survivalQueue.delete(userId);
      }
    },
  );

  await t.test(
    "_flushOne handles UserProfile attributes correctly",
    async () => {
      cacheManager.writeQueue.set(userId, {
        set: { dailyNotify: true },
        inc: { economy_wallet: 150 },
      });

      let capturedSet = null;
      let capturedInc = null;

      const originalUpdate = UserProfile.update;
      const originalIncrement = UserProfile.increment;

      UserProfile.update = async (setObj) => {
        capturedSet = setObj;
        return [1];
      };
      UserProfile.increment = async (incObj) => {
        capturedInc = incObj;
        return [1];
      };

      try {
        await cacheManager._flushOne(
          cacheManager.writeQueue,
          UserProfile,
          "UserProfile",
          userId,
        );

        assert.ok(capturedSet, "update was called");
        assert.equal(capturedSet.dailyNotify, true);
        assert.ok(capturedInc, "increment was called");
        assert.equal(capturedInc.economy_wallet, 150);
      } finally {
        UserProfile.update = originalUpdate;
        UserProfile.increment = originalIncrement;
        cacheManager.writeQueue.delete(userId);
      }
    },
  );
});

// DO_NOT_DUPLICATE_WAVE_1D_TESTS
test("CacheManager - guard saldo absolut menolak tanpa enqueue", async (t) => {
  const userId = "test_user_saldo_guard_1";
  const origGetUserSurvival = cacheManager.getUserSurvival;
  const origGetUserProfile = cacheManager.getUserProfile;
  const origSetCache = redisManager.setCache;
  const origGetCache = redisManager.getCache;
  t.after(() => {
    cacheManager.getUserSurvival = origGetUserSurvival;
    cacheManager.getUserProfile = origGetUserProfile;
    redisManager.setCache = origSetCache;
    redisManager.getCache = origGetCache;
    cacheManager.survivalQueue.delete(userId);
    cacheManager.writeQueue.delete(userId);
  });
  cacheManager.getUserSurvival = async () => ({
    userId,
    stamina: 100,
    sukamajuCoins: 500,
    scholarshipVouchers: 5,
    adishaDiamonds: 3,
    lotteryTickets: 2,
  });
  cacheManager.getUserProfile = async () => ({
    userId,
    pratamaDollars: 1000,
    economy_bank: 5000,
    medaliPermainan: 100,
    dailyNotify: true,
  });
  redisManager.setCache = async () => true;
  redisManager.getCache = async () => null;

  const profileFields = [
    "pratamaDollars",
    "economy_bank",
    "medaliPermainan",
    "economy_wallet",
  ];
  for (const field of profileFields) {
    cacheManager.writeQueue.delete(userId);
    const ok = await cacheManager.updateUserProfile(userId, { [field]: 999 });
    assert.equal(ok, false, field + " harus ditolak");
    assert.equal(
      cacheManager.writeQueue.has(userId),
      false,
      field + " tidak boleh enqueue",
    );
  }
  cacheManager.writeQueue.delete(userId);
  assert.equal(
    await cacheManager.updateUserProfile(userId, "economy_bank", 999),
    false,
    "bentuk string economy_bank harus ditolak",
  );
  assert.equal(cacheManager.writeQueue.has(userId), false);

  const survivalFields = [
    "sukamajuCoins",
    "scholarshipVouchers",
    "adishaDiamonds",
    "lotteryTickets",
    "starFragments",
    "coupons",
  ];
  for (const field of survivalFields) {
    cacheManager.survivalQueue.delete(userId);
    const ok = await cacheManager.updateUserSurvival(userId, { [field]: 999 });
    assert.equal(ok, false, field + " harus ditolak");
    assert.equal(
      cacheManager.survivalQueue.has(userId),
      false,
      field + " tidak boleh enqueue",
    );
  }
  cacheManager.survivalQueue.delete(userId);
  assert.equal(
    await cacheManager.updateUserSurvival(userId, "starFragments", 999),
    false,
    "alias starFragments bentuk string harus ditolak",
  );
  assert.equal(cacheManager.survivalQueue.has(userId), false);

  cacheManager.writeQueue.delete(userId);
  assert.equal(
    await cacheManager.updateUserProfile(userId, { dailyNotify: false }),
    true,
    "field non-saldo tetap bekerja",
  );
  assert.equal(cacheManager.writeQueue.get(userId).set.dailyNotify, false);
  cacheManager.writeQueue.delete(userId);
  cacheManager.survivalQueue.delete(userId);
  assert.equal(
    await cacheManager.updateUserSurvival(userId, { stamina: 85 }),
    true,
  );
  assert.equal(cacheManager.survivalQueue.get(userId).set.stamina, 85);

  cacheManager.writeQueue.delete(userId);
  const adminSetOk = await cacheManager.updateUserProfile(
    userId,
    // eslint-disable-next-line no-restricted-syntax -- jalur admin eksplisit, bukan mutasi pemain
    { economy_bank: 123 },
    { allowAbsoluteSaldo: true },
  );
  assert.equal(adminSetOk, true, "opsi admin eksplisit tetap bekerja");
  assert.equal(cacheManager.writeQueue.get(userId).set.economy_bank, 123);
});

test("CacheManager - resetProfileForRebirth tetap bekerja via Model.update", async (t) => {
  const userId = "test_user_rebirth_guard";
  const origUpdate = UserProfile.update;
  const origDeleteCache = redisManager.deleteCache;
  const origFlushUser = cacheManager.flushUser;
  let captured = null;
  UserProfile.update = async (data, opts) => {
    captured = { data, opts };
    return [1];
  };
  redisManager.deleteCache = async () => true;
  cacheManager.flushUser = async () => undefined;
  t.after(() => {
    UserProfile.update = origUpdate;
    redisManager.deleteCache = origDeleteCache;
    cacheManager.flushUser = origFlushUser;
  });
  assert.equal(await cacheManager.resetProfileForRebirth(userId), true);
  assert.ok(captured, "Model.update harus dipanggil");
  assert.equal(captured.data.economy_bank, 0);
  assert.equal(captured.data.economy_wallet, 0);
});

test("CacheManager - _mutateJson membaca raw getDataValue sehingga JSON korup dikarantina bukan ditimpa", async (t) => {
  const { sequelize } = require("./dbManager");
  const { addItemsAtomic } = require("../survival/engines/inventoryHelper");
  const userId = "test_user_corrupt_json_raw_1";
  const origDel = redisManager.deleteCache;
  redisManager.deleteCache = async () => true;
  t.after(async () => {
    redisManager.deleteCache = origDel;
    cacheManager.writeQueue.delete(userId);
    await UserProfile.destroy({ where: { userId }, force: true }).catch(
      () => {},
    );
  });

  await UserProfile.sync();
  await UserSurvival.sync();
  await UserProfile.destroy({ where: { userId }, force: true });
  await UserProfile.create({ userId, inventory: [] });
  await sequelize.query(
    'UPDATE user_profiles SET inventory = \'{"id":"wood"}\' WHERE userId = ?',
    { replacements: [userId] },
  );

  const res = await addItemsAtomic(userId, [{ id: "stone", amount: 1 }]);
  assert.equal(res.ok, false);
  assert.equal(res.reason, "corrupt_json");

  const reloaded = await UserProfile.findOne({ where: { userId } });
  assert.deepEqual(
    reloaded.getDataValue("inventory"),
    { id: "wood" },
    "Data korup di DB tidak boleh ditimpa menjadi []",
  );
});
