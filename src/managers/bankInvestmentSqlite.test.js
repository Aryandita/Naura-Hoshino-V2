"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Sequelize, DataTypes } = require("sequelize");
const cacheManager = require("./cacheManager");
const redisManager = require("./redisManager");
const { sequelize } = require("./dbManager");
const UserProfile = require("../models/UserProfile");
const UserSurvival = require("../models/UserSurvival");
const actions = require("../survival/helpers/bankActions");

test("valuasi menampilkan posisi lama dan nilai yang sama dengan pencairan", () => {
  const values = actions.valuate(
    { gold: 100, goldBuyDay: 1, capital: { principal: 100, buyDay: 1 } },
    8,
  );
  assert.equal(values.gold.principal, 100);
  assert.equal(values.gold.elapsed, 7);
  assert.equal(values.capital.value, 0);
});

test("jual dan beli investasi bersamaan hanya mengubah satu posisi dan saldo", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-investment-"));
  const filename = path.join(dir, "test.sqlite");
  const setup = () => {
    const db = new Sequelize({
      dialect: "sqlite",
      storage: filename,
      logging: false,
    });
    const Profile = db.define(
      "Profile",
      {
        userId: { type: DataTypes.STRING, primaryKey: true },
        economy_bank: DataTypes.INTEGER,
        economy_investments: DataTypes.JSON,
      },
      { timestamps: false },
    );
    const Survival = db.define(
      "Survival",
      {
        userId: { type: DataTypes.STRING, primaryKey: true },
        inGameDay: DataTypes.INTEGER,
      },
      { timestamps: false },
    );
    return { db, Profile, Survival };
  };
  const first = setup();
  const second = setup();
  t.after(async () => {
    await Promise.all([first.db.close(), second.db.close()]);
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(dir);
  });
  await first.db.sync();
  await first.Profile.create({
    userId: "user",
    economy_bank: 1000,
    economy_investments: {},
  });
  await first.Survival.create({ userId: "user", inGameDay: 10 });
  t.mock.method(cacheManager, "flushUser", async () => {});
  t.mock.method(cacheManager, "getUserProfile", async () => ({}));
  t.mock.method(redisManager, "deleteCache", async () => true);
  t.mock.method(sequelize, "getDialect", () => "sqlite");
  let next = 0;
  t.mock.method(sequelize, "transaction", (options, callback) =>
    (next++ % 2 ? second : first).db.transaction(options, callback),
  );
  const select = (options) =>
    options.transaction?.sequelize === second.db ? second : first;
  t.mock.method(UserProfile, "findOne", (options) =>
    select(options).Profile.findOne(options),
  );
  t.mock.method(UserSurvival, "findOne", (options) =>
    select(options).Survival.findOne(options),
  );

  const buys = await Promise.all([
    actions.buyInvestment("user", "gold", "100"),
    actions.buyInvestment("user", "gold", "100"),
  ]);
  assert.equal(buys.filter((item) => item.ok).length, 1);
  assert.equal(buys.find((item) => !item.ok).reason, "already_active");
  assert.equal((await first.Profile.findByPk("user")).economy_bank, 900);
  const sells = await Promise.all([
    actions.sellInvestment("user", "gold"),
    actions.sellInvestment("user", "gold"),
  ]);
  assert.equal(sells.filter((item) => item.ok).length, 1);
  assert.equal(sells.find((item) => !item.ok).reason, "no_asset");
  let row = await first.Profile.findByPk("user");
  assert.equal(row.economy_bank, 1000);
  assert.deepEqual(row.economy_investments, {});

  for (const instance of [first, second])
    instance.Profile.addHook("beforeUpdate", "failure", () => {
      throw new Error("simulated failure");
    });
  assert.equal(
    (await actions.buyInvestment("user", "gold", "100")).reason,
    "write_failed",
  );
  for (const instance of [first, second])
    instance.Profile.removeHook("beforeUpdate", "failure");
  row = await first.Profile.findByPk("user");
  assert.equal(row.economy_bank, 1000);
  assert.deepEqual(row.economy_investments, {});
  assert.equal((await actions.buyInvestment("user", "gold", "100")).ok, true);
  for (const instance of [first, second])
    instance.Profile.addHook("beforeUpdate", "failure", () => {
      throw new Error("simulated failure");
    });
  assert.equal(
    (await actions.sellInvestment("user", "gold")).reason,
    "write_failed",
  );
  for (const instance of [first, second])
    instance.Profile.removeHook("beforeUpdate", "failure");
  row = await first.Profile.findByPk("user");
  assert.equal(row.economy_bank, 900);
  assert.equal(row.economy_investments.gold.principal, 100);
  await row.update({ economy_bank: 1000 });
  await row.update({ economy_investments: { gold: 100, goldBuyDay: 1 } });
  const legacy = await actions.sellInvestment("user", "gold");
  assert.equal(legacy.ok, true);
  assert.equal(legacy.principal, 100);
  assert.equal(legacy.elapsed, 9);
  assert.deepEqual(
    (await first.Profile.findByPk("user")).economy_investments,
    {},
  );
});
