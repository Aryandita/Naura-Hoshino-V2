"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const originalLoad = Module._load;
const ledgerRows = new Map();
const LedgerStub = {
  async findOne({ where }) {
    return ledgerRows.get(where.operationId) || null;
  },
  async create(data) {
    if (ledgerRows.has(data.operationId)) {
      const err = new Error("unique violation");
      err.name = "SequelizeUniqueConstraintError";
      throw err;
    }
    const row = {
      ...data,
      async update(patch) {
        Object.assign(this, patch);
        return this;
      },
    };
    ledgerRows.set(data.operationId, row);
    return row;
  },
  async update(patch, options) {
    const row = ledgerRows.get(options.where.operationId);
    if (row) Object.assign(row, patch);
    return [row ? 1 : 0];
  },
};
const cacheManager = require("../../managers/cacheManager");
let purchase;
try {
  Module._load = function (request, parent, isMain) {
    if (
      request === "../../managers/dbManager" ||
      request === "../managers/dbManager"
    )
      return { sequelize: { models: { PaymentIdempotency: LedgerStub } } };
    return originalLoad.call(this, request, parent, isMain);
  };
  purchase = require("./shopPurchase");
} finally {
  Module._load = originalLoad;
}

test("toko tidak mengaku berhasil saat penyimpanan barang ditolak", async (t) => {
  t.mock.method(cacheManager, "getUserProfile", async () => ({
    inventory: [],
  }));
  t.mock.method(cacheManager, "getUserSurvival", async () => ({
    sukamajuCoins: 500,
  }));
  t.mock.method(cacheManager, "debitUserSurvival", async () => ({ ok: true }));
  t.mock.method(cacheManager, "mutateUserProfileJson", async () => ({
    ok: false,
    reason: "write_failed",
  }));
  const refund = t.mock.method(
    cacheManager,
    "incrementUserSurvival",
    async () => true,
  );
  const result = await purchase.buy({
    userId: "user",
    value: "test_item|100|n",
    currency: "fragment",
    requestId: "123456789012345670",
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "transaction_unconfirmed");
  assert.equal(refund.mock.callCount(), 0);
  assert.equal(result.reference, "123456789012345670");
});

test("toko menolak barang tak tersedia dan menghitung ulang harga dari katalog", () => {
  const options = {
    categories: { special: "Special" },
    shopKey: "kota",
    gastonOpen: true,
    priceOf: (item) => item.price,
  };
  const forged = purchase.verifyChoice({
    ...options,
    value: "prop_kos|1|n",
    isCoupon: false,
  });
  assert.equal(forged.price, 1500);
  assert.equal(forged.value, "prop_kos|1500|n");
  assert.equal(
    purchase.verifyChoice({
      ...options,
      value: "barang_palsu|1|n",
      isCoupon: false,
    }),
    null,
  );
  assert.equal(
    purchase.verifyChoice({
      ...options,
      value: "obsidian_shard|1|c",
      isCoupon: false,
    }),
    null,
  );
  assert.equal(
    purchase.verifyChoice({
      ...options,
      value: "obsidian_shard|1|c",
      isCoupon: true,
    }).price,
    2,
  );
  assert.equal(
    purchase.verifyChoice({
      ...options,
      gastonOpen: false,
      value: "obsidian_shard|1|c",
      isCoupon: true,
    }),
    null,
  );
});

test("pembelian kupon berkhasiat menandai hasil tidak pasti tanpa refund otomatis saat gagal", async (t) => {
  const survivalState = { scholarshipVouchers: 50, luck: 10, rpg_state: {} };
  t.mock.method(cacheManager, "getUserProfile", async () => ({
    inventory: [],
  }));
  t.mock.method(cacheManager, "getUserSurvival", async () => survivalState);
  t.mock.method(cacheManager, "debitUserSurvival", async () => ({ ok: true }));

  const mutatedCalls = [];
  t.mock.method(
    cacheManager,
    "mutateUserSurvivalJson",
    async (userId, field, mutator) => {
      const next = await mutator(survivalState[field]);
      if (!next) return { ok: false, reason: "aborted" };
      survivalState[field] = next;
      mutatedCalls.push({ userId, field, next });
      return { ok: true, value: next };
    },
  );
  const incSurvival = t.mock.method(
    cacheManager,
    "incrementUserSurvival",
    async () => true,
  );

  const okRes = await purchase.buy({
    userId: "user-1",
    value: "luck_crown|10|c",
    currency: "coupon",
    requestId: "123456789012345678",
  });
  assert.equal(okRes.ok, true);
  assert.equal(mutatedCalls.length, 1);
  assert.equal(mutatedCalls[0].field, "rpg_state");
  assert.ok(survivalState.rpg_state.perks?.luck_crown);
  assert.equal(incSurvival.mock.callCount(), 1);
  assert.deepEqual(incSurvival.mock.calls[0].arguments, ["user-1", "luck", 8]);

  // Kegagalan penulisan state tidak membuktikan bahwa efek belum diterapkan.
  t.mock.method(cacheManager, "mutateUserSurvivalJson", async () => ({
    ok: false,
    reason: "db_error",
  }));
  const refundCalls = [];
  t.mock.method(cacheManager, "incrementUserSurvival", async (...args) => {
    refundCalls.push(args);
    return true;
  });

  const failRes = await purchase.buy({
    userId: "user-1",
    value: "midas_gloves|15|c",
    currency: "coupon",
    requestId: "123456789012345679",
  });
  assert.equal(failRes.ok, false);
  assert.equal(failRes.reason, "transaction_unconfirmed");
  assert.equal(refundCalls.length, 0);
});
