"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createRouter } = require("./telemetry");
const UserProfile = require("../../../src/models/UserProfile");
const UserSurvival = require("../../../src/models/UserSurvival");
const ServerTreasury = require("../../../src/models/ServerTreasury");
const GuildSettings = require("../../../src/models/GuildSettings");
const { sequelize } = require("../../../src/managers/dbManager");

test("status database tidak mengaku terhubung ketika koneksi tidak tersedia", async (t) => {
  const dbManager = require("../../../src/managers/dbManager");
  const original = dbManager.sequelize;
  t.after(() => {
    dbManager.sequelize = original;
  });
  dbManager.sequelize = null;
  const route = createRouter({})
    .stack.find((layer) => layer.route?.path === "/supabase/status")
    .route.stack.at(-1).handle;
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  await route({}, res);
  assert.equal(res.statusCode, 500);
  assert.equal(res.body.supabase.connected, false);
  assert.equal(res.body.supabase.latencyMs, null);
});

test("overview menolak data tak tersedia dan mempertahankan nilai nol yang sah", async (t) => {
  t.mock.method(sequelize, "authenticate", async () => {});
  const profileCount = t.mock.method(UserProfile, "count", async () => {
    throw new Error("offline");
  });
  t.mock.method(UserSurvival, "count", async () => 0);
  t.mock.method(UserProfile, "sum", async () => 0);
  t.mock.method(ServerTreasury, "findOne", async () => null);
  const route = createRouter({
    uptime: 0,
    guilds: { cache: { size: 0 } },
    ws: { ping: 0 },
  })
    .stack.find((layer) => layer.route?.path === "/realtime/overview")
    .route.stack.at(-1).handle;
  const response = () => ({
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  });
  const unavailable = response();
  await route({}, unavailable);
  assert.equal(unavailable.statusCode, 503);
  assert.equal(unavailable.body.success, false);
  profileCount.mock.mockImplementation(async () => 0);
  const empty = response();
  await route({}, empty);
  assert.equal(empty.statusCode, 200);
  assert.equal(empty.body.data.registeredUsers, 0);
  assert.equal(empty.body.data.activeSurvivalPlayers, 0);
  assert.equal(empty.body.data.activeGuilds, 0);
  assert.equal(empty.body.data.treasuryPoolNsf, 0);
});

test("riwayat status tidak diisi insiden buatan dan pertumbuhan tidak diestimasi", async (t) => {
  t.mock.method(UserProfile, "count", async () => 0);
  t.mock.method(GuildSettings, "count", async () => 0);
  const router = createRouter({});
  const route = (path) =>
    router.stack.find((layer) => layer.route?.path === path).route.stack.at(-1)
      .handle;
  const response = () => ({
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  });
  const history = response();
  await route("/status/history")({}, history);
  assert.equal(history.statusCode, 503);
  assert.equal(history.body.success, false);
  const feed = response();
  await route("/realtime/feed")({}, feed);
  assert.equal(feed.statusCode, 503);
  assert.equal(feed.body.success, false);
  const growth = response();
  await route("/metrics/growth")({}, growth);
  assert.deepEqual(growth.body.growth.current, { users: 0, guilds: 0 });
  assert.deepEqual(growth.body.growth.trend, []);
});

test("SSE mempertahankan nol yang sah dan menandai database tidak tersedia", async (t) => {
  const auth = t.mock.method(sequelize, "authenticate", async () => {});
  t.mock.method(UserProfile, "count", async () => 0);
  t.mock.method(UserSurvival, "count", async () => 0);
  t.mock.method(UserProfile, "sum", async () => 0);
  t.mock.method(ServerTreasury, "findOne", async () => null);
  const router = createRouter({
    guilds: { cache: { size: 3, reduce: () => 900 } },
  });
  const route = router.stack
    .find((layer) => layer.route?.path === "/realtime/stream")
    .route.stack.at(-1).handle;
  const run = async () => {
    const writes = [];
    let close;
    await route(
      {
        on(event, callback) {
          if (event === "close") close = callback;
        },
      },
      {
        writeHead() {},
        write(value) {
          writes.push(value);
        },
        end() {},
      },
    );
    close();
    return writes.join("");
  };
  const snapshot = await run();
  assert.match(snapshot, /"registeredUsers":0/);
  assert.match(snapshot, /"treasuryPoolNsf":0/);
  auth.mock.mockImplementation(async () => {
    throw new Error("offline");
  });
  assert.match(await run(), /event: unavailable/);
});

test("beberapa koneksi SSE berbagi satu pengambilan dan berhenti saat koneksi ditutup", async (t) => {
  let finish;
  const gate = new Promise((resolve) => {
    finish = resolve;
  });
  const auth = t.mock.method(sequelize, "authenticate", async () => {
    await gate;
  });
  const count = t.mock.method(UserProfile, "count", async () => 7);
  t.mock.method(UserSurvival, "count", async () => 3);
  t.mock.method(UserProfile, "sum", async () => 10);
  t.mock.method(ServerTreasury, "findOne", async () => null);
  const router = createRouter({ guilds: { cache: { size: 2 } } });
  const route = router.stack
    .find((layer) => layer.route?.path === "/realtime/stream")
    .route.stack.at(-1).handle;
  const connections = Array.from({ length: 10 }, () => {
    const entry = { writes: [], close: null };
    const request = {
      on(event, callback) {
        if (event === "close") entry.close = callback;
      },
    };
    const response = {
      writeHead() {},
      write(value) {
        entry.writes.push(value);
      },
      end() {},
    };
    entry.promise = route(request, response);
    return entry;
  });
  connections[0].close();
  finish();
  await Promise.all(connections.map((item) => item.promise));
  assert.equal(auth.mock.callCount(), 1);
  assert.equal(count.mock.callCount(), 1);
  assert.equal(connections[0].writes.length, 0);
  for (const connection of connections.slice(1)) {
    assert.match(connection.writes[0], /"registeredUsers":7/);
    connection.close();
  }
});
