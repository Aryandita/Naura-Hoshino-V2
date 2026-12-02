"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const CacheInvalidationService = require("./cacheInvalidation");
const redisManager = require("../../src/managers/redisManager");

test("invalidasi transfer strict menunggu kedua profil dan melaporkan kegagalan Redis", async (t) => {
  const service = Object.create(CacheInvalidationService.prototype);
  service.realtimeBridge = null;
  const calls = [];
  t.mock.method(redisManager, "deleteCacheStrict", async (key) => {
    calls.push(key);
  });
  t.mock.method(redisManager, "deleteByPrefixStrict", async () => {
    throw new Error("redis unavailable");
  });
  await assert.rejects(
    service._handleInvalidation(
      "economy:transaction",
      ["user:profile:*", "leaderboard:*"],
      { from: "a", to: "b" },
      { strict: true },
    ),
    /redis unavailable/,
  );
  assert.deepEqual(calls, ["user:profile:a", "user:profile:b"]);
});

test("invalidasi strict tidak mengakui Redis yang dikonfigurasi tetapi belum siap", async (t) => {
  const previous = redisManager.client;
  t.after(() => {
    redisManager.client = previous;
  });
  redisManager.client = { isReady: false };
  await assert.rejects(redisManager.deleteCacheStrict("key"), /belum siap/);
  await assert.rejects(
    redisManager.deleteByPrefixStrict("leaderboard:"),
    /belum siap/,
  );
});
