"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createRouter } = require("./economy");
const UserProfile = require("../../../src/models/UserProfile");
const UserSurvival = require("../../../src/models/UserSurvival");
const ServerTreasury = require("../../../src/models/ServerTreasury");
const ServerStock = require("../../../src/models/ServerStock");

test("ekonomi membaca kolom mata uang aktual dan tidak membuat saham contoh", async (t) => {
  const requested = [];
  t.mock.method(UserProfile, "sum", async (field) => {
    requested.push(field);
    return field === "pratamaDollars" ? 123 : 45;
  });
  t.mock.method(UserSurvival, "sum", async (field) => {
    requested.push(field);
    return 6;
  });
  t.mock.method(UserProfile, "findAll", async (options) => {
    assert.equal(options.order[0][0], "pratamaDollars");
    return [];
  });
  t.mock.method(ServerTreasury, "findOne", async () => null);
  t.mock.method(ServerStock, "findAll", async () => []);
  const route = createRouter({}).stack.find(
    (layer) => layer.route?.path === "/realtime/economy",
  ).route.stack[0].handle;
  const response = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
  await route({}, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(requested, [
    "pratamaDollars",
    "economy_bank",
    "scholarshipVouchers",
    "adishaDiamonds",
  ]);
  assert.equal(response.body.data.totalWallet, 123);
  assert.deepEqual(response.body.data.stocks, []);
  assert.equal(response.body.data.treasuryBalanceNsf, 0);
});
