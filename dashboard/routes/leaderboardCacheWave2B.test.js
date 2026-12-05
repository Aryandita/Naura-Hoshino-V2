"use strict";

const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const publicRouterFactory = require("./public");

function listen(t, app) {
  const server = app.listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return once(server, "listening").then(
    () => "http://127.0.0.1:" + server.address().port,
  );
}

function makeClient() {
  return {
    user: {
      username: "Naura",
      displayAvatarURL: () => "https://cdn.discordapp.com/avatars/bot/bot.png",
    },
    guilds: { cache: new Map() },
    ws: { ping: 1 },
    uptime: 1000,
    users: {
      cache: new Map([
        [
          "111111111111111111",
          {
            username: "Alice",
            displayAvatarURL: () =>
              "https://cdn.discordapp.com/avatars/a/a.png",
          },
        ],
      ]),
      fetch: async () => null,
    },
  };
}

test("leaderboard cache stores only public payload without caller fields", async (t) => {
  const store = new Map();
  const redisFake = {
    client: { isReady: true },
    isReady: true,
    getCache: async (key) => store.get(key) || null,
    setCache: async (key, value) => {
      store.set(key, value);
      return true;
    },
  };
  const redisManagerPath = require.resolve("../../src/managers/redisManager");
  const original = require.cache[redisManagerPath];
  require.cache[redisManagerPath] = {
    id: redisManagerPath,
    filename: redisManagerPath,
    loaded: true,
    exports: redisFake,
  };
  t.after(() => {
    if (original) require.cache[redisManagerPath] = original;
    else delete require.cache[redisManagerPath];
  });

  const UserSurvival = require("../../src/models/UserSurvival");
  const UserProfile = require("../../src/models/UserProfile");
  await UserSurvival.sync({ force: true });
  await UserProfile.sync({ force: true });
  await UserSurvival.create({
    userId: "111111111111111111",
    sukamajuCoins: 500,
  });
  await UserProfile.create({ userId: "111111111111111111" });

  const app = express();
  app.use((req, _res, next) => {
    req.user = { id: "111111111111111111", username: "Alice" };
    req.session = { passport: { user: { id: "111111111111111111" } } };
    req.isAuthenticated = () => true;
    next();
  });
  app.use(publicRouterFactory(makeClient()));
  const base = await listen(t, app);

  const res = await fetch(base + "/api/leaderboard?type=wealth&limit=1");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.selfRank, 1);

  assert.equal(store.size, 1);
  const [key, stored] = [...store.entries()][0];
  assert.ok(
    key.startsWith("leaderboard_public:v2_"),
    "key harus v2 publik: " + key,
  );
  assert.ok(
    stored && stored.publicPayload,
    "cache harus membungkus publicPayload",
  );
  assert.equal(stored.publicPayload.selfRank, null);
  assert.equal(stored.publicPayload.selfEntry, null);
  assert.ok(Array.isArray(stored.publicPayload.entries));
});
