"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Sequelize, DataTypes } = require("sequelize");
const cacheManager = require("./cacheManager");
const redisManager = require("./redisManager");
const { sequelize } = require("./dbManager");
const UserProfile = require("../models/UserProfile");
const UserSurvival = require("../models/UserSurvival");

test("SQLite terisolasi menyimpan pengosongan deposito dan kredit bersama", async (t) => {
  const database = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => database.close());
  const Profile = database.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      economy_deposit: DataTypes.JSON,
      economy_bank: DataTypes.INTEGER,
      pratamaDollars: DataTypes.INTEGER,
    },
    { timestamps: false },
  );
  const Survival = database.define(
    "Survival",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      inGameDay: DataTypes.INTEGER,
    },
    { timestamps: false },
  );
  await database.sync();
  await Profile.create({
    userId: "user",
    economy_deposit: { amount: 1000, interestRate: 0.1, unlockDay: 20 },
    economy_bank: 50,
    pratamaDollars: 300,
  });
  await Survival.create({ userId: "user", inGameDay: 10 });

  t.mock.method(cacheManager, "flushUser", async () => {});
  t.mock.method(redisManager, "deleteCache", async () => true);
  t.mock.method(sequelize, "getDialect", () => "sqlite");
  t.mock.method(sequelize, "transaction", database.transaction.bind(database));
  t.mock.method(UserProfile, "findOne", Profile.findOne.bind(Profile));
  t.mock.method(UserSurvival, "findOne", Survival.findOne.bind(Survival));

  assert.equal(
    (await cacheManager.claimBankDeposit("user", 10)).reason,
    "locked",
  );
  await Survival.update({ inGameDay: 20 }, { where: { userId: "user" } });
  Profile.addHook("beforeUpdate", "simulateWriteFailure", () => {
    throw new Error("simulated database error");
  });
  assert.equal(
    (await cacheManager.claimBankDeposit("user", 20)).reason,
    "write_failed",
  );
  Profile.removeHook("beforeUpdate", "simulateWriteFailure");
  const unchanged = await Profile.findByPk("user");
  assert.equal(unchanged.economy_bank, 50);
  assert.equal(unchanged.economy_deposit.amount, 1000);
  const payout = await cacheManager.claimBankDeposit("user", 20);
  assert.equal(payout.payout, 1100);
  assert.equal(
    (await cacheManager.claimBankDeposit("user", 20)).reason,
    "no_deposit",
  );
  const row = await Profile.findByPk("user");
  assert.equal(row.economy_bank, 1150);
  assert.deepEqual(row.economy_deposit, {});
  const term = { days: 30, rate: 0.1, name: "Test" };
  assert.deepEqual(await cacheManager.openBankDeposit("user", 1200, term, 20), {
    ok: false,
    reason: "insufficient",
    shortage: 50,
  });
  Profile.addHook("beforeUpdate", "simulateWriteFailure", () => {
    throw new Error("simulated database error");
  });
  assert.equal(
    (await cacheManager.openBankDeposit("user", 500, term, 20)).reason,
    "write_failed",
  );
  Profile.removeHook("beforeUpdate", "simulateWriteFailure");
  const afterFailure = await Profile.findByPk("user");
  assert.equal(afterFailure.economy_bank, 1150);
  assert.deepEqual(afterFailure.economy_deposit, {});
  assert.equal(
    (await cacheManager.openBankDeposit("user", 500, term, 20)).ok,
    true,
  );
  assert.equal(
    (await cacheManager.openBankDeposit("user", 500, term, 20)).reason,
    "already_active",
  );
  const opened = await Profile.findByPk("user");
  assert.equal(opened.economy_bank, 650);
  assert.equal(opened.economy_deposit.amount, 500);
  assert.deepEqual(await cacheManager.moveProfileSavings("user", 200, true), {
    ok: true,
    wallet: 100,
    bank: 850,
  });
  assert.deepEqual(await cacheManager.moveProfileSavings("user", 900, false), {
    ok: false,
    reason: "insufficient",
    shortage: 50,
  });
  Profile.addHook("beforeUpdate", "simulateWriteFailure", () => {
    throw new Error("simulated database error");
  });
  assert.equal(
    (await cacheManager.moveProfileSavings("user", 100, false)).reason,
    "error",
  );
  Profile.removeHook("beforeUpdate", "simulateWriteFailure");
  const unchangedTransfer = await Profile.findByPk("user");
  assert.equal(unchangedTransfer.pratamaDollars, 100);
  assert.equal(unchangedTransfer.economy_bank, 850);
  assert.deepEqual(await cacheManager.moveProfileSavings("user", 100, false), {
    ok: true,
    wallet: 200,
    bank: 750,
  });
});
