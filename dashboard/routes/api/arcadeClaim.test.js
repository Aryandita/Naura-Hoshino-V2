"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createRouter } = require("./activity");
const { arcadeState } = require("./helpers");
const cache = require("../../../src/managers/cacheManager");

test("klaim arcade bersamaan hanya memberikan satu hadiah dan menerapkan cooldown", async (t) => {
  let cooldown = 0;
  let daily = { date: new Date().toISOString().slice(0, 10), claimed: 0 };
  t.mock.method(arcadeState, "getCooldown", async () => cooldown);
  t.mock.method(arcadeState, "setCooldown", async (_id, value) => {
    cooldown = value;
  });
  t.mock.method(arcadeState, "getDaily", async () => ({ ...daily }));
  t.mock.method(arcadeState, "setDaily", async (_id, value) => {
    daily = value;
  });
  const increment = t.mock.method(
    cache,
    "incrementUserSurvival",
    async () => true,
  );
  const route = createRouter({}).stack.find(
    (layer) => layer.route?.path === "/arcade/claim",
  ).route.stack[0].handle;
  const request = () => ({
    body: { score: 200 },
    user: { id: "123" },
    isAuthenticated: () => true,
  });
  const response = () => ({
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    },
  });
  const first = response();
  const second = response();
  await Promise.all([route(request(), first), route(request(), second)]);
  assert.deepEqual([first.statusCode, second.statusCode].sort(), [200, 429]);
  assert.equal(increment.mock.calls.length, 1);
  assert.equal(daily.claimed, 300);
});

test("leaderboard arcade tidak menyajikan XP survival sebagai skor", async () => {
  const arcadeContract = require("../../../src/domain/contracts/arcadeContract");
  const orig = arcadeContract.getGlobalLeaderboard;
  arcadeContract.getGlobalLeaderboard = async () => {
    throw new Error("unavailable");
  };
  try {
    const route = createRouter({}).stack.find(
      (layer) => layer.route?.path === "/arcade/leaderboard",
    ).route.stack[0].handle;
    const response = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(value) {
        this.body = value;
        return this;
      },
    };
    await route({}, response);
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.success, false);
  } finally {
    arcadeContract.getGlobalLeaderboard = orig;
  }
});
