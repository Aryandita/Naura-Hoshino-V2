"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

function loadMarketStockWithMocks({
  profile,
  survival,
  liveInventory,
  balance = 5000,
  mutationFailure = "",
}) {
  const originalLoad = Module._load;
  const calls = {
    updateUserSurvival: [],
    rewards: [],
    charges: [],
    currentInventory: liveInventory,
    currentBalance: balance,
  };

  const mockCacheManager = {
    async getUserProfile() {
      return profile;
    },
    async getUserSurvival() {
      return survival;
    },
    async mutateUserProfileJson(_userId, field, mutator) {
      assert.equal(field, "inventory");
      if (mutationFailure === "before") return { ok: false, reason: "error" };
      const next = await mutator(calls.currentInventory);
      if (mutationFailure === "after") return { ok: false, reason: "error" };
      calls.currentInventory = next;
      return { ok: true, value: next };
    },
    async updateUserSurvival(userId, patch) {
      calls.updateUserSurvival.push({ userId, patch });
      return true;
    },
  };

  const mockCurrency = {
    FRAGMENT: "fragment",
    byKind(kind) {
      return kind;
    },
    balanceOf() {
      return calls.currentBalance;
    },
    async charge(_kind, _holders, amount) {
      if (calls.currentBalance < amount) return null;
      calls.currentBalance -= amount;
      calls.charges.push(amount);
      return calls.currentBalance;
    },
    async reward(_kind, _holders, amount) {
      calls.currentBalance += amount;
      calls.rewards.push(amount);
      return calls.currentBalance;
    },
  };

  const marketPath = require.resolve("./marketStock");
  delete require.cache[marketPath];
  try {
    Module._load = function (request, parent, isMain) {
      if (parent && parent.filename === marketPath) {
        if (request === "../../managers/cacheManager") return mockCacheManager;
        if (request === "../engines/currency") return mockCurrency;
      }
      return originalLoad.call(this, request, parent, isMain);
    };
    const marketStock = require("./marketStock");
    return { marketStock, calls };
  } finally {
    Module._load = originalLoad;
    delete require.cache[marketPath];
  }
}

test("marketStock.sell membaca inventaris terbaru di dalam mutateUserProfileJson dan menolak double-sell", async () => {
  // Simulasikan profile snapshot lama masih punya apple, tetapi inventaris live sudah kosong.
  const staleProfile = {
    inventory: [{ id: "apple", name: "Apel", amount: 1 }],
  };
  const survival = {
    userId: "u1",
    save() {
      throw new Error("survival.save langsung tidak boleh dipanggil");
    },
  };

  const { marketStock, calls } = loadMarketStockWithMocks({
    profile: staleProfile,
    survival,
    liveInventory: [],
  });

  const res = await marketStock.sell("u1", "apple", false);
  assert.equal(res.ok, false);
  assert.equal(res.reason, "not_owned");
  assert.equal(calls.rewards.length, 0);
});

test("marketStock.buy memakai updateUserSurvival dan mutator inventaris non-destruktif", async () => {
  const profile = { inventory: [] };
  const survival = {
    userId: "u2",
    save() {
      throw new Error("survival.save langsung tidak boleh dipanggil");
    },
  };

  const { marketStock, calls } = loadMarketStockWithMocks({
    profile,
    survival,
    liveInventory: [{ id: "wood", name: "Kayu", amount: 2 }],
    balance: 100000,
  });

  const propRes = await marketStock.buy("u2", "prop_gudang", 10000);
  assert.equal(propRes.ok, true);

  const vehRes = await marketStock.buy("u2", "veh_bicycle", 15000);
  assert.equal(vehRes.ok, true);

  assert.deepEqual(calls.updateUserSurvival, [
    { userId: "u2", patch: { propertyId: "gudang" } },
    { userId: "u2", patch: { vehicle: "bicycle" } },
  ]);

  const apple = marketStock
    .poolFor("consumable")
    .find((item) => item.id === "apple");
  const itemRes = await marketStock.buy("u2", "apple", apple.finalPrice);
  assert.equal(itemRes.ok, true);
  assert.equal(calls.currentInventory.length, 2);
  assert.equal(calls.currentInventory[0].id, "wood");
  assert.equal(calls.currentInventory[1].id, "apple");
});

test("sell tidak memberi saldo jika mutasi gagal sebelum atau setelah callback", async () => {
  for (const mutationFailure of ["before", "after"]) {
    const inventory = [{ id: "apple", name: "Apel", amount: 1 }];
    const { marketStock, calls } = loadMarketStockWithMocks({
      profile: { inventory },
      survival: { userId: "u1" },
      liveInventory: inventory,
      mutationFailure,
    });
    const result = await marketStock.sell("u1", "apple", false);
    assert.deepEqual(result, { ok: false, reason: "inventory_unconfirmed" });
    assert.equal(calls.rewards.length, 0);
  }
});

test("sell memberi saldo setelah mutasi inventaris berhasil", async () => {
  const inventory = [{ id: "apple", name: "Apel", amount: 1 }];
  const { marketStock, calls } = loadMarketStockWithMocks({
    profile: { inventory },
    survival: { userId: "u1" },
    liveInventory: inventory,
  });
  const result = await marketStock.sell("u1", "apple", false);
  assert.equal(result.ok, true);
  assert.equal(result.qty, 1);
  assert.equal(calls.currentInventory.length, 0);
  assert.equal(calls.rewards.length, 1);
});
test("buy menolak harga palsu dan barang di luar katalog sebelum debit", async () => {
  const { marketStock, calls } = loadMarketStockWithMocks({
    profile: {},
    survival: { userId: "u1" },
    liveInventory: [],
    balance: 100000,
  });
  for (const price of [0, -1, NaN, 1, 9999]) {
    assert.equal((await marketStock.buy("u1", "prop_gudang", price)).ok, false);
  }
  assert.equal(
    (await marketStock.buy("u1", "unknown_item", 1)).reason,
    "invalid_item",
  );
  assert.equal(calls.charges.length, 0);
  assert.equal(calls.updateUserSurvival.length, 0);
});

test("buy memvalidasi harga tingkat Ekstrim", async () => {
  const { marketStock, calls } = loadMarketStockWithMocks({
    profile: {},
    survival: { userId: "u1", rpg_state: { difficulty: "Ekstrim" } },
    liveInventory: [],
    balance: 100000,
  });
  assert.equal(
    (await marketStock.buy("u1", "prop_gudang", 10000)).reason,
    "price_changed",
  );
  assert.equal((await marketStock.buy("u1", "prop_gudang", 15000)).ok, true);
  assert.deepEqual(calls.charges, [15000]);
});
