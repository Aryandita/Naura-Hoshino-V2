"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const originalLoad = Module._load;

let balance;
let debitCalls;
let refundCalls;
let debitBehavior;
let rows;
let lookupCount;
let createCount;
let uniqueRace;

function makeRow(data) {
  return {
    ...data,
    async update(patch) {
      Object.assign(this, patch);
      return this;
    },
  };
}

const Ledger = {
  async findOne({ where }) {
    lookupCount++;
    if (uniqueRace) {
      uniqueRace = false;
      return null;
    }
    const row = rows.get(where.operationId);
    return row || null;
  },
  async create(data) {
    createCount++;
    if (rows.has(data.operationId)) {
      const err = new Error("unique violation");
      err.name = "SequelizeUniqueConstraintError";
      throw err;
    }
    const row = makeRow({ ...data });
    rows.set(data.operationId, row);
    return row;
  },
  async update(patch, options) {
    const row = rows.get(options.where.operationId);
    if (row) Object.assign(row, patch);
    return [row ? 1 : 0];
  },
};

const cache = {
  async debitUserSurvival(_userId, _field, amount) {
    debitCalls++;
    if (debitBehavior === "throw") throw new Error("connection lost");
    if (debitBehavior === "insufficient")
      return { ok: false, reason: "insufficient" };
    balance -= amount;
    return { ok: true, amount };
  },
  async debitUserProfile(_userId, _field, amount) {
    debitCalls++;
    if (debitBehavior === "throw") throw new Error("connection lost");
    if (debitBehavior === "insufficient")
      return { ok: false, reason: "insufficient" };
    balance -= amount;
    return { ok: true, amount };
  },
  async incrementUserSurvival() {
    refundCalls++;
    return true;
  },
  async incrementUserProfile() {
    refundCalls++;
    return true;
  },
};

function resetState() {
  balance = 1000;
  debitCalls = 0;
  refundCalls = 0;
  debitBehavior = "ok";
  rows = new Map();
  lookupCount = 0;
  createCount = 0;
  uniqueRace = false;
}

let executeAtomicPayment;
try {
  Module._load = function (request, parent, isMain) {
    if (request === "../managers/cacheManager") return cache;
    if (request === "../managers/logger")
      return { logger: { info() {}, warn() {}, error() {} } };
    if (request === "../managers/dbManager")
      return { sequelize: { models: { PaymentIdempotency: Ledger } } };
    return originalLoad.call(this, request, parent, isMain);
  };
  ({ executeAtomicPayment } = require("./transactionHelper"));
} finally {
  Module._load = originalLoad;
}

const SNOW = "123456789012345678";
const UUID = "123e4567-e89b-42d3-a456-426614174000";

function strictCall(overrides = {}) {
  return executeAtomicPayment({
    userId: "user-1",
    amount: 40,
    currency: "sukamajuCoins",
    reason: "shop_buy_test",
    requestId: SNOW,
    idempotency: "required",
    action: async () => ({ bought: true }),
    ...overrides,
  });
}

test("strict: key sama sukses direplay, debit dan action tepat sekali", async () => {
  resetState();
  let actionCalls = 0;
  const call = () =>
    strictCall({
      action: async () => {
        actionCalls++;
        return { bought: true };
      },
    });
  const first = await call();
  assert.equal(first.ok, true);
  assert.equal(first.reference, SNOW);
  const second = await call();
  assert.equal(second.ok, true);
  assert.equal(second.replayed, true);
  assert.deepEqual(second.result, { bought: true });
  assert.equal(second.reference, SNOW);
  assert.equal(debitCalls, 1);
  assert.equal(actionCalls, 1);
  assert.equal(balance, 960);
  assert.equal(refundCalls, 0);
});

test("strict: fingerprint beda REQUEST_CONFLICT nol debit", async () => {
  resetState();
  const first = await strictCall();
  assert.equal(first.ok, true);
  const conflict = await strictCall({ amount: 41 });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.reason, "REQUEST_CONFLICT");
  assert.equal(conflict.reference, SNOW);
  assert.equal(debitCalls, 1);
  assert.equal(refundCalls, 0);
});

test("strict: action throw lalu retry ACTION_UNCONFIRMED, debit sekali, refund nol", async () => {
  resetState();
  let actionCalls = 0;
  const failing = () =>
    strictCall({
      action: async () => {
        actionCalls++;
        throw "boom";
      },
    });
  const first = await failing();
  assert.equal(first.ok, false);
  assert.equal(first.reason, "ACTION_UNCONFIRMED");
  assert.equal(first.reference, SNOW);
  const second = await failing();
  assert.equal(second.ok, false);
  assert.equal(second.reason, "ACTION_UNCONFIRMED");
  assert.equal(second.reference, SNOW);
  assert.equal(debitCalls, 1);
  assert.equal(actionCalls, 1);
  assert.equal(balance, 960);
  assert.equal(refundCalls, 0);
});

test("strict: insufficient ter-ledger lalu retry direplay tanpa debit kedua", async () => {
  resetState();
  debitBehavior = "insufficient";
  const first = await strictCall();
  assert.equal(first.ok, false);
  assert.equal(first.reason, "insufficient");
  const second = await strictCall();
  assert.equal(second.ok, false);
  assert.equal(second.reason, "insufficient");
  assert.equal(second.replayed, true);
  assert.equal(second.reference, SNOW);
  assert.equal(debitCalls, 1);
  assert.equal(refundCalls, 0);
});

test("strict: debit throw lalu retry tanpa debit kedua", async () => {
  resetState();
  debitBehavior = "throw";
  const first = await strictCall();
  assert.equal(first.ok, false);
  assert.equal(first.reason, "DEBIT_UNCONFIRMED");
  const second = await strictCall();
  assert.equal(second.ok, false);
  assert.equal(second.reason, "ACTION_UNCONFIRMED");
  assert.equal(second.reference, SNOW);
  assert.equal(debitCalls, 1);
  assert.equal(balance, 1000);
  assert.equal(refundCalls, 0);
});

test("strict: tanpa key valid MISSING_REQUEST_ID nol debit", async () => {
  resetState();
  for (const bad of [undefined, null, "", "bukan-id", "user_123"]) {
    const res = await strictCall({ requestId: bad });
    assert.equal(res.ok, false);
    assert.equal(res.reason, "MISSING_REQUEST_ID");
    assert.match(res.reference, /^[0-9a-f-]{36}$/);
  }
  assert.equal(debitCalls, 0);
  assert.equal(rows.size, 0);
  assert.equal(refundCalls, 0);
});

test("strict: dua panggilan paralel key sama satu debit satu action", async () => {
  resetState();
  let actionCalls = 0;
  const call = () =>
    strictCall({
      action: async () => {
        actionCalls++;
        await new Promise((resolve) => setTimeout(resolve, 15));
        return { bought: true };
      },
    });
  const results = await Promise.all([call(), call()]);
  // Panggilan paralel kedua membaca klaim yang belum final dan ditolak
  // sebagai ACTION_UNCONFIRMED tanpa debit; invarian paralelnya adalah
  // satu debit dan satu aksi, bukan dua sukses.
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal(
    results.filter((r) => !r.ok && r.reason === "ACTION_UNCONFIRMED").length,
    1,
  );
  assert.equal(debitCalls, 1);
  assert.equal(actionCalls, 1);
  assert.equal(balance, 960);
  assert.equal(refundCalls, 0);
});

test("strict: race unique constraint membaca ulang baris pemenang", async () => {
  resetState();
  const seeded = await strictCall();
  assert.equal(seeded.ok, true);
  debitCalls = 0;
  uniqueRace = true;
  const raced = await strictCall({
    action: async () => {
      throw new Error("tidak boleh jalan");
    },
  });
  assert.equal(raced.ok, true);
  assert.equal(raced.replayed, true);
  assert.equal(debitCalls, 0);
});

test("strict: UUIDv4 dinormalisasi lowercase sebagai reference dan kunci", async () => {
  resetState();
  const upper = await strictCall({
    requestId: UUID.toUpperCase(),
    action: async () => ({ via: "upper" }),
  });
  assert.equal(upper.ok, true);
  assert.equal(upper.reference, UUID);
  const lower = await strictCall({
    requestId: UUID,
    action: async () => ({ via: "lower" }),
  });
  assert.equal(lower.ok, true);
  assert.equal(lower.replayed, true);
  assert.deepEqual(lower.result, { via: "upper" });
  assert.equal(debitCalls, 1);
});

test("legacy: tanpa idempotency tidak menyentuh ledger", async () => {
  resetState();
  let actionCalls = 0;
  const res = await executeAtomicPayment({
    userId: "user-1",
    amount: 40,
    currency: "sukamajuCoins",
    reason: "legacy",
    requestId: SNOW,
    action: async () => {
      actionCalls++;
      return { ok: true };
    },
  });
  assert.equal(res.ok, true);
  assert.equal(actionCalls, 1);
  assert.equal(debitCalls, 1);
  assert.equal(lookupCount, 0);
  assert.equal(createCount, 0);
  assert.equal(rows.size, 0);
});
