"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const original = Module._load;
let payment = { ok: false, reason: "error" },
  purchase;
const stubs = {
  "../../managers/cacheManager": {
    getUserProfile: async () => ({}),
    getUserSurvival: async () => ({}),
  },
  "../engines/currency": {
    resolve: () => ({ field: "sukamajuCoins" }),
    balanceOf: () => 100,
  },
  "../data/shopStock": { findItem: () => null, propertyById: () => null },
  "./shopCoupon": { getCouponItem: () => null },
  "../engines/inventoryHelper": {},
  "./specialEffects": {},
  "../../utils/transactionHelper": {
    executeAtomicPayment: async () => payment,
  },
};
try {
  Module._load = function (request, parent, isMain) {
    return Object.hasOwn(stubs, request)
      ? stubs[request]
      : original.call(this, request, parent, isMain);
  };
  purchase = require("./shopPurchase");
} finally {
  Module._load = original;
}

test("error debit dan status tidak dikenal tidak ditampilkan sebagai saldo kurang", async () => {
  for (const reason of ["error", "invalid", "unknown"]) {
    payment = { ok: false, reason };
    assert.equal(
      (
        await purchase.buy({
          userId: "user",
          value: "test_item|10|n",
          currency: "fragment",
        })
      ).reason,
      "transaction_unconfirmed",
    );
  }
  payment = { ok: false, reason: "insufficient" };
  assert.equal(
    (
      await purchase.buy({
        userId: "user",
        value: "test_item|10|n",
        currency: "fragment",
      })
    ).reason,
    "broke",
  );
});
