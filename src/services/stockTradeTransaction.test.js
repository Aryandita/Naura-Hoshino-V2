"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Sequelize, DataTypes } = require("sequelize");
const { executeStockTrade } = require("./stockTradeTransaction");

function models(sequelize) {
  return {
    sequelize,
    ServerStock: sequelize.define("ServerStock", {
      ticker: { type: DataTypes.STRING, primaryKey: true },
      currentPrice: DataTypes.FLOAT,
      previousPrice: DataTypes.FLOAT,
    }),
    UserStockHolding: sequelize.define(
      "UserStockHolding",
      {
        userId: DataTypes.STRING,
        ticker: DataTypes.STRING,
        sharesOwned: DataTypes.INTEGER,
        avgBuyPrice: DataTypes.FLOAT,
      },
      { indexes: [{ fields: ["userId", "ticker"], unique: true }] },
    ),
    UserSurvival: sequelize.define("UserSurvival", {
      userId: { type: DataTypes.STRING, primaryKey: true },
      sukamajuCoins: DataTypes.INTEGER,
    }),
  };
}

test("jual saham bersamaan tidak dapat membayar lebih dari kepemilikan", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-stock-"));
  const filename = path.join(dir, "stock.sqlite");
  const first = models(
    new Sequelize({ dialect: "sqlite", storage: filename, logging: false }),
  );
  const second = models(
    new Sequelize({ dialect: "sqlite", storage: filename, logging: false }),
  );
  t.after(async () => {
    await first.sequelize.close();
    await second.sequelize.close();
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(dir);
  });
  await first.sequelize.sync();
  await first.ServerStock.create({
    ticker: "ABC",
    currentPrice: 100,
    previousPrice: 100,
  });
  await first.UserSurvival.create({ userId: "user", sukamajuCoins: 0 });
  await first.UserStockHolding.create({
    userId: "user",
    ticker: "ABC",
    sharesOwned: 10,
    avgBuyPrice: 100,
  });
  const request = {
    userId: "user",
    ticker: "ABC",
    action: "SELL",
    quantity: 6,
  };
  const results = await Promise.allSettled([
    executeStockTrade({ ...first, ...request }),
    executeStockTrade({ ...second, ...request }),
  ]);
  assert.equal(
    results.filter((item) => item.status === "fulfilled" && item.value.success)
      .length,
    1,
  );
  for (const result of results) {
    if (result.status === "rejected")
      assert.match(String(result.reason), /SQLITE_BUSY|database is locked/i);
    else if (!result.value.success)
      assert.equal(result.value.reason, "INSUFFICIENT_SHARES");
  }
  assert.equal((await first.UserSurvival.findByPk("user")).sukamajuCoins, 600);
  assert.equal(
    (
      await first.UserStockHolding.findOne({
        where: { userId: "user", ticker: "ABC" },
      })
    ).sharesOwned,
    4,
  );
});

test("kegagalan tulis saham mengembalikan saldo, kepemilikan dan harga", async (t) => {
  const db = models(
    new Sequelize({ dialect: "sqlite", storage: ":memory:", logging: false }),
  );
  t.after(() => db.sequelize.close());
  await db.sequelize.sync();
  await db.ServerStock.create({
    ticker: "ABC",
    currentPrice: 100,
    previousPrice: 100,
  });
  await db.UserSurvival.create({ userId: "user", sukamajuCoins: 1000 });
  await db.UserStockHolding.create({
    userId: "user",
    ticker: "ABC",
    sharesOwned: 10,
    avgBuyPrice: 100,
  });
  db.ServerStock.addHook("beforeUpdate", "fail", () => {
    throw new Error("simulated failure");
  });
  await assert.rejects(
    executeStockTrade({
      ...db,
      userId: "user",
      ticker: "ABC",
      action: "SELL",
      quantity: 6,
    }),
    /simulated failure/,
  );
  assert.equal((await db.UserSurvival.findByPk("user")).sukamajuCoins, 1000);
  assert.equal(
    (
      await db.UserStockHolding.findOne({
        where: { userId: "user", ticker: "ABC" },
      })
    ).sharesOwned,
    10,
  );
  assert.equal((await db.ServerStock.findByPk("ABC")).currentPrice, 100);
  db.ServerStock.removeHook("beforeUpdate", "fail");
  const buy = await executeStockTrade({
    ...db,
    userId: "user",
    ticker: "ABC",
    action: "BUY",
    quantity: 2,
  });
  assert.equal(buy.success, true);
  assert.equal((await db.UserSurvival.findByPk("user")).sukamajuCoins, 800);
  assert.equal(
    (
      await db.UserStockHolding.findOne({
        where: { userId: "user", ticker: "ABC" },
      })
    ).sharesOwned,
    12,
  );
  assert.equal(
    (
      await executeStockTrade({
        ...db,
        userId: "user",
        ticker: "ABC",
        action: "INVALID",
        quantity: 1,
      })
    ).reason,
    "INVALID_TRADE",
  );
});
