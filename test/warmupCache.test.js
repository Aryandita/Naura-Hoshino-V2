"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { Sequelize } = require("sequelize");

const database = require("../src/config/database");
database.sequelize = new Sequelize({
  dialect: "sqlite",
  storage: ":memory:",
  logging: false,
});

const UserProfile = require("../src/models/UserProfile");
const UserSurvival = require("../src/models/UserSurvival");
const GuildSettings = require("../src/models/GuildSettings");
const redisManager = require("../src/managers/redisManager");
const { warmup } = require("../scripts/warmup-cache");

test.before(async () => {
  await database.sequelize.sync();
});

test.after(async () => {
  await database.sequelize.close();
});

test("warmup-cache memanaskan GuildSettings, UserSurvival, dan UserProfile tanpa error kolom", async () => {
  await GuildSettings.create({ guildId: "g-warmup-1" });
  await UserProfile.create({ userId: "u-warmup-1", pratamaDollars: 1500 });
  await UserSurvival.create({
    userId: "u-warmup-1",
    survival_level: 7,
    survival_xp: 240,
  });

  const origDesc = Object.getOwnPropertyDescriptor(redisManager, "isReady");
  const origConnect = redisManager.connect;
  const origSet = redisManager.set;
  const written = new Map();

  Object.defineProperty(redisManager, "isReady", {
    get: () => true,
    configurable: true,
  });
  redisManager.connect = async () => true;
  redisManager.set = async (key, val) => {
    written.set(key, JSON.parse(val));
    return true;
  };

  try {
    const ok = await warmup();
    assert.equal(ok, true, "warmup() harus mengembalikan true saat DB valid");
    assert.ok(
      written.has("guild:g-warmup-1"),
      "Harus memanaskan guild:g-warmup-1",
    );
    assert.ok(
      written.has("survival:leaderboard:top30"),
      "Harus memanaskan survival:leaderboard:top30",
    );
    assert.ok(
      written.has("economy:leaderboard:top30"),
      "Harus memanaskan economy:leaderboard:top30",
    );
    assert.equal(
      written.get("survival:leaderboard:top30")[0].survival_level,
      7,
    );
    assert.equal(
      written.get("economy:leaderboard:top30")[0].pratamaDollars,
      1500,
    );
  } finally {
    if (origDesc) {
      Object.defineProperty(redisManager, "isReady", origDesc);
    }
    redisManager.connect = origConnect;
    redisManager.set = origSet;
  }
});
