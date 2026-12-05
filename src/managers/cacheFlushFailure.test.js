"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const cacheManager = require("./cacheManager");
const UserProfile = require("../models/UserProfile");

test("flush gagal menyimpan batch tidak pasti dan menolak retry otomatis serta debit", async (t) => {
  const userId = "flush-failure-test";
  const queue = cacheManager.writeQueue;
  const uncertain = cacheManager._uncertainWrites.get(queue);
  t.after(() => {
    queue.delete(userId);
    uncertain.delete(userId);
  });
  let increments = 0;
  t.mock.method(UserProfile, "increment", async () => {
    increments++;
    return [1];
  });
  const { sequelize } = require("./dbManager");
  t.mock.method(sequelize, "transaction", async (_options, callback) => {
    await callback({});
    throw new Error("connection lost after write");
  });
  queue.set(userId, { set: {}, inc: { economy_bank: 100 } });
  await assert.rejects(cacheManager.flushUser(userId), /connection lost/);
  assert.equal(uncertain.get(userId).entry.inc.economy_bank, 100);
  assert.equal(uncertain.get(userId).phase, "increment");
  queue.set(userId, { set: {}, inc: { economy_bank: 50 } });
  await assert.rejects(cacheManager.flushUser(userId), /belum pasti/);
  assert.equal(increments, 1);
  assert.equal(queue.get(userId).inc.economy_bank, 50);
  assert.equal(
    (
      await cacheManager.openBankDeposit(userId, 100, {
        days: 30,
        rate: 0,
        name: "Test",
      })
    ).reason,
    "write_failed",
  );
  let debitCalls = 0;
  t.mock.method(UserProfile, "update", async () => {
    debitCalls++;
    return [1];
  });
  assert.equal(
    (await cacheManager.debitUserProfile(userId, "economy_bank", 50)).reason,
    "error",
  );
  assert.equal(debitCalls, 0);
  assert.equal(await cacheManager.resetProfileForRebirth(userId), false);
  await assert.rejects(cacheManager.flushAll(), /Flush cache belum selesai/);
  assert.equal(queue.get(userId).inc.economy_bank, 50);
  assert.equal(increments, 1);
});

test("kegagalan pra-commit di-retry dari queue tanpa uncertain", async (t) => {
  const userId = "flush-pracommit-test";
  const queue = cacheManager.writeQueue;
  const uncertain = cacheManager._uncertainWrites.get(queue);
  t.after(() => {
    queue.delete(userId);
    uncertain.delete(userId);
  });
  let increments = 0;
  let failFirst = true;
  t.mock.method(UserProfile, "increment", async () => {
    increments++;
    if (failFirst) {
      failFirst = false;
      throw new Error("connection lost after write");
    }
    return [1];
  });
  queue.set(userId, { set: {}, inc: { economy_bank: 100 } });
  await assert.rejects(cacheManager.flushUser(userId), /connection lost/);
  assert.equal(uncertain.has(userId), false);
  assert.equal(queue.get(userId).inc.economy_bank, 100);
  await cacheManager.flushUser(userId);
  assert.equal(increments, 2);
  assert.equal(queue.has(userId), false);
  assert.equal(uncertain.has(userId), false);
});

test("kegagalan fase commit masuk uncertain dan tidak diulang", async (t) => {
  const userId = "flush-commitfail-test";
  const queue = cacheManager.writeQueue;
  const uncertain = cacheManager._uncertainWrites.get(queue);
  t.after(() => {
    queue.delete(userId);
    uncertain.delete(userId);
  });
  let increments = 0;
  t.mock.method(UserProfile, "increment", async () => {
    increments++;
    return [1];
  });
  const { sequelize } = require("./dbManager");
  const originalTransaction = sequelize.transaction;
  t.mock.method(sequelize, "transaction", async (_options, callback) => {
    await callback({});
    throw new Error("commit ack lost");
  });
  queue.set(userId, { set: {}, inc: { economy_bank: 100 } });
  await assert.rejects(cacheManager.flushUser(userId), /commit ack lost/);
  assert.equal(uncertain.get(userId).entry.inc.economy_bank, 100);
  assert.equal(uncertain.get(userId).phase, "increment");
  assert.equal(queue.has(userId), false);
  await assert.rejects(cacheManager.flushUser(userId), /belum pasti/);
  assert.equal(increments, 1);
  sequelize.transaction = originalTransaction;
});
