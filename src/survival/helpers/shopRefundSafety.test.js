"use strict";
const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  Module = require("node:module");
const original = Module._load,
  queue = [],
  logs = [];
let balance = 100,
  property = "jalanan",
  refundCalls = 0;
const cache = {
  getUserProfile: async () => ({ inventory: [] }),
  getUserSurvival: async () => ({
    sukamajuCoins: balance,
    propertyId: property,
  }),
  debitUserSurvival: async (_user, _field, amount) => {
    balance -= amount;
    return { ok: true };
  },
  updateUserSurvival: async (_user, patch) => {
    queue.push(() => {
      property = patch.propertyId;
    });
    return false;
  },
  incrementUserSurvival: async (_user, deltas) => {
    refundCalls++;
    queue.push(() => {
      balance += deltas.sukamajuCoins;
    });
    return true;
  },
};
const logger = {
  info: (...args) => logs.push(args),
  error: (...args) => logs.push(args),
  warn: (...args) => logs.push(args),
};
const ledgerRows = new Map();
const DbLedgerStub = {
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
const stubs = {
  "../../managers/cacheManager": cache,
  "../managers/cacheManager": cache,
  "../managers/logger": { logger },
  "../engines/currency": {
    resolve: () => ({ field: "sukamajuCoins" }),
    balanceOf: (_c, holders) => holders.survival.sukamajuCoins,
  },
  "../data/shopStock": {
    findItem: () => null,
    propertyById: () => ({ name: "Kos" }),
  },
  "./shopCoupon": { getCouponItem: () => null },
  "../engines/inventoryHelper": {},
  "./specialEffects": {},
  "../managers/dbManager": {
    sequelize: {
      models: {
        PaymentIdempotency: DbLedgerStub,
      },
    },
  },
};
let purchase, executeAtomicPayment;
try {
  Module._load = function (request, parent, isMain) {
    return Object.hasOwn(stubs, request)
      ? stubs[request]
      : original.call(this, request, parent, isMain);
  };
  purchase = require("./shopPurchase");
  ({ executeAtomicPayment } = require("../../utils/transactionHelper"));
} finally {
  Module._load = original;
}

test("gagal setelah set diantrekan tidak memberikan barang sekaligus refund", async () => {
  const reference = "123456789012345678";
  const outcome = await purchase.buy({
    userId: "user",
    value: "prop_kos|40|n",
    currency: "fragment",
    requestId: reference,
  });
  assert.equal(outcome.reason, "transaction_unconfirmed");
  assert.equal(outcome.reference, reference);
  for (const write of queue.splice(0)) write();
  assert.equal(property, "kos");
  assert.equal(balance, 60);
  // Retry dengan requestId yang sama tidak boleh debit atau refund kedua.
  const retry = await purchase.buy({
    userId: "user",
    value: "prop_kos|40|n",
    currency: "fragment",
    requestId: reference,
  });
  assert.equal(retry.reason, "transaction_unconfirmed");
  assert.equal(retry.reference, reference);
  assert.equal(balance, 60);
  assert.equal(refundCalls, 0);
  assert.equal(refundCalls, 0);
  assert.ok(logs.some((entry) => String(entry[0]).includes(reference)));
});

test("aksi yang melempar nilai non-Error setelah debit tetap tidak direfund", async () => {
  const result = await executeAtomicPayment({
    userId: "user",
    amount: 1,
    action: async () => {
      throw null;
    },
  });
  assert.equal(result.reason, "ACTION_UNCONFIRMED");
  assert.match(result.reference, /^[a-f0-9-]{36}$/);
  assert.equal(refundCalls, 0);
});

test("kegagalan pada saldo profil juga tidak memicu refund otomatis", async () => {
  let profileRefunds = 0;
  cache.debitUserProfile = async () => ({ ok: true });
  cache.incrementUserProfile = async () => {
    profileRefunds++;
    return true;
  };
  const result = await executeAtomicPayment({
    userId: "user",
    amount: 1,
    currency: "pratamaDollars",
    action: async () => {
      throw Error("uncertain write");
    },
  });
  assert.equal(result.reason, "ACTION_UNCONFIRMED");
  assert.equal(profileRefunds, 0);
});
