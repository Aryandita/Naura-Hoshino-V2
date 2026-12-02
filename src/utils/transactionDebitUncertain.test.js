"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const original = Module._load;
const cache = {};
let executeAtomicPayment;
try {
  Module._load = function (request, parent, isMain) {
    if (request === "../managers/cacheManager") return cache;
    if (request === "../managers/logger")
      return { logger: { info() {}, warn() {}, error() {} } };
    return original.call(this, request, parent, isMain);
  };
  ({ executeAtomicPayment } = require("./transactionHelper"));
} finally {
  Module._load = original;
}

test("debit error atau hasil kosong tidak disamakan dengan saldo kurang", async () => {
  for (const result of [
    undefined,
    null,
    { ok: false },
    { ok: false, reason: "error" },
  ]) {
    cache.debitUserSurvival = async () => result;
    const outcome = await executeAtomicPayment({ userId: "user", amount: 10 });
    assert.equal(outcome.ok, false);
    assert.notEqual(outcome.reason, "INSUFFICIENT_FUNDS");
    assert.notEqual(outcome.reason, "insufficient");
  }
  cache.debitUserSurvival = async () => {
    throw Error("connection lost");
  };
  assert.equal(
    (await executeAtomicPayment({ userId: "user", amount: 10 })).reason,
    "DEBIT_UNCONFIRMED",
  );
  cache.debitUserProfile = async () => {
    throw null;
  };
  assert.equal(
    (
      await executeAtomicPayment({
        userId: "user",
        amount: 10,
        currency: "economy_bank",
      })
    ).reason,
    "DEBIT_UNCONFIRMED",
  );
  cache.debitUserSurvival = async () => ({ ok: false, reason: "insufficient" });
  assert.equal(
    (await executeAtomicPayment({ userId: "user", amount: 10 })).reason,
    "insufficient",
  );
});
