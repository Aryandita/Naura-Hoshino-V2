"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Sequelize, DataTypes } = require("sequelize");
const {
  isSyntheticTestUserId,
  isRealDiscordUserId,
  buildRealUserIdSequelizeWhere,
} = require("../utils/leaderboardUserFilter");

test("isRealDiscordUserId menerima snowflake Discord valid dan menolak seluruh ID sintetis/test", () => {
  const realIds = [
    "795241173009825853",
    "838647607752392734",
    "1198328349290922169",
    "914026449273507840",
  ];
  for (const uid of realIds) {
    assert.equal(
      isRealDiscordUserId(uid),
      true,
      `${uid} harus dianggap ID asli`,
    );
    assert.equal(isSyntheticTestUserId(uid), false);
  }

  const fakeIds = [
    "",
    null,
    "998877665544332211",
    "112233445566778899",
    "123456789012345678",
    "987654321098765432",
    "111111111111111111",
    "999999999999999991",
    "mc_test_user_1793941668977",
    "mc_admin_user_1793942505185",
    "user_entitlement_test_03",
    "test-vip-user-999",
    "99999999999999999999", // timestamp jauh di masa depan
  ];
  for (const uid of fakeIds) {
    assert.equal(
      isRealDiscordUserId(uid),
      false,
      `${String(uid)} harus ditolak sebagai ID uji`,
    );
    assert.equal(isSyntheticTestUserId(uid), true);
  }
});

test("buildRealUserIdSequelizeWhere menyaring hanya baris pengguna Discord asli pada SQLite Sequelize", async () => {
  const seq = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });

  const TestProfile = seq.define(
    "TestProfile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      pratamaDollars: { type: DataTypes.INTEGER, defaultValue: 0 },
    },
    { tableName: "test_profiles", timestamps: false },
  );

  await seq.sync();
  await TestProfile.bulkCreate([
    { userId: "998877665544332211", pratamaDollars: 1500 },
    { userId: "795241173009825853", pratamaDollars: 875 },
    { userId: "mc_test_user_1793941668977", pratamaDollars: 500 },
    { userId: "user_entitlement_test_03", pratamaDollars: 300 },
    { userId: "914026449273507840", pratamaDollars: 250 },
  ]);

  const where = buildRealUserIdSequelizeWhere(seq, "userId");
  const rows = await TestProfile.findAll({
    where,
    order: [["pratamaDollars", "DESC"]],
    raw: true,
  });

  assert.deepEqual(
    rows.map((r) => r.userId),
    ["795241173009825853", "914026449273507840"],
  );
  await seq.close();
});
