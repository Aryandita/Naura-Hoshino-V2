"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const cacheManager = require("./cacheManager");
const redisManager = require("./redisManager");
const { sequelize } = require("./dbManager");
const UserProfile = require("../models/UserProfile");
const UserSurvival = require("../models/UserSurvival");

test("pencairan deposito memakai nilai terkunci dan satu kredit atomik", async (t) => {
  let state = {
    economy_deposit: {
      amount: 1000,
      interestRate: 0.1,
      unlockDay: 20,
      termName: "Test",
    },
    economy_bank: 50,
    pratamaDollars: 300,
  };
  let transactionTail = Promise.resolve();
  let failWrite = false;
  let day = 10;
  t.mock.method(cacheManager, "flushUser", async () => {});
  t.mock.method(redisManager, "deleteCache", async () => {
    throw new Error("redis unavailable");
  });
  t.mock.method(sequelize, "getDialect", () => "postgres");
  t.mock.method(UserSurvival, "findOne", async () => ({ inGameDay: day }));
  t.mock.method(sequelize, "transaction", async (_options, callback) => {
    const previous = transactionTail;
    let release;
    transactionTail = new Promise((resolve) => {
      release = resolve;
    });
    await previous;
    const working = structuredClone(state);
    try {
      const outcome = await callback({ working });
      state = working;
      return outcome;
    } finally {
      release();
    }
  });
  t.mock.method(UserProfile, "findOne", async ({ transaction, lock }) => {
    assert.equal(lock, true);
    const row = structuredClone(transaction.working);
    row.set = (key, value) => {
      row[key] = value;
    };
    row.changed = () => {};
    row.save = async () => {
      if (failWrite) throw new Error("write failed");
      transaction.working.economy_deposit = row.economy_deposit;
      transaction.working.economy_bank = row.economy_bank;
      transaction.working.pratamaDollars = row.pratamaDollars;
    };
    return row;
  });

  assert.deepEqual(await cacheManager.claimBankDeposit("user", 10), {
    ok: false,
    reason: "locked",
    daysLeft: 10,
  });
  day = 20;
  failWrite = true;
  assert.equal(
    (await cacheManager.claimBankDeposit("user", 20)).reason,
    "write_failed",
  );
  assert.equal(state.economy_deposit.amount, 1000);
  assert.equal(state.economy_bank, 50);
  failWrite = false;
  const results = await Promise.all([
    cacheManager.claimBankDeposit("user", 20),
    cacheManager.claimBankDeposit("user", 20),
  ]);
  assert.equal(results.filter((result) => result.ok).length, 1);
  assert.equal(results.find((result) => result.ok).payout, 1100);
  assert.equal(results.find((result) => !result.ok).reason, "no_deposit");
  assert.deepEqual(state.economy_deposit, {});
  assert.equal(state.economy_bank, 1150);
  const term = { days: 30, rate: 0.1, name: "Test" };
  const opened = await Promise.all([
    cacheManager.openBankDeposit("user", 500, term, 20),
    cacheManager.openBankDeposit("user", 500, term, 20),
  ]);
  assert.equal(opened.filter((result) => result.ok).length, 1);
  assert.equal(opened.find((result) => !result.ok).reason, "already_active");
  assert.equal(state.economy_bank, 650);
  assert.equal(state.economy_deposit.amount, 500);
  assert.equal(state.economy_deposit.unlockDay, 50);
  const withdrawals = await Promise.all([
    cacheManager.moveProfileSavings("user", 500, false),
    cacheManager.moveProfileSavings("user", 500, false),
  ]);
  assert.equal(withdrawals.filter((result) => result.ok).length, 1);
  assert.equal(withdrawals.find((result) => !result.ok).reason, "insufficient");
  assert.equal(state.economy_bank, 150);
  assert.equal(state.pratamaDollars, 800);
});
