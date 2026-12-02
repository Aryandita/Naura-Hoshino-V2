"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createRouter } = require("./music");

function response() {
  return {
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
}

test("music control reports absent players and rejects unsupported actions", async () => {
  let volume;
  const player = {
    isPlaying: true,
    setVolume(value) {
      volume = value;
    },
  };
  const router = createRouter({
    poru: { players: new Map([["123456789012345678", player]]) },
  });
  const handle = router.stack
    .find((layer) => layer.route?.path === "/music/control")
    .route.stack.at(-1).handle;
  let res = response();
  await handle({ guildId: "current", body: { action: "skip" } }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(res.body.success, false);
  res = response();
  await handle(
    { guildId: "123456789012345678", body: { action: "unknown" } },
    res,
  );
  assert.equal(res.statusCode, 400);
  res = response();
  await handle(
    { guildId: "123456789012345678", body: { action: "volume", value: 0 } },
    res,
  );
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(volume, 0);
});

test("music state, now-playing, queue, and guilds isolate guild players and reject current scope", async () => {
  const guildA = "111111111111111111";
  const guildB = "222222222222222222";
  const playerA = {
    isPlaying: true,
    isPaused: false,
    volume: 65,
    position: 12000,
    currentTrack: {
      info: {
        title: "Secret Guild A Song",
        author: "Artist A",
        length: 180000,
      },
    },
    queue: [
      { info: { title: "Queued Song A", author: "Artist A", length: 90000 } },
    ],
  };
  const router = createRouter({
    guilds: {
      cache: new Map([
        [guildA, { id: guildA, name: "Guild Alpha", memberCount: 42 }],
        [guildB, { id: guildB, name: "Guild Beta", memberCount: 15 }],
      ]),
    },
    poru: { players: new Map([[guildA, playerA]]) },
  });

  const getRouteHandler = (path) =>
    router.stack.find((layer) => layer.route?.path === path).route.stack.at(-1)
      .handle;

  const stateHandler = getRouteHandler("/music/state");
  const nowPlayingHandler = getRouteHandler("/music/now-playing");
  const queueHandler = getRouteHandler("/music/queue");
  const guildsHandler = getRouteHandler("/music/guilds");

  // Tanpa guildId tidak boleh membocorkan player pertama (guildA)
  let res = response();
  await stateHandler({ query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.currentTrack, null);
  assert.deepEqual(res.body.queue, []);

  res = response();
  await nowPlayingHandler({ query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.currentTrack, null);

  res = response();
  await queueHandler({ query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.queue, []);

  // guildId = "current" ditolak dengan HTTP 400
  res = response();
  await stateHandler({ query: { guildId: "current" } }, res);
  assert.equal(res.statusCode, 400);

  // User dari guildB tidak boleh melihat status musik guildA (HTTP 403)
  const userB = {
    id: "999999999999999999",
    guilds: [{ id: guildB, name: "Guild Beta", permissions: "32" }],
  };
  res = response();
  await stateHandler({ query: { guildId: guildA }, user: userB }, res);
  assert.equal(res.statusCode, 403);

  // User dari guildA dapat melihat status musik guildA
  const userA = {
    id: "888888888888888888",
    guilds: [{ id: guildA, name: "Guild Alpha", permissions: "0" }],
  };
  res = response();
  await stateHandler({ query: { guildId: guildA }, user: userA }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.currentTrack?.title, "Secret Guild A Song");
  assert.equal(res.body.queue.length, 1);

  // Daftar guild musik mengembalikan snowflake nyata, bukan "current"
  res = response();
  await guildsHandler({ query: {}, user: userA }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.current, guildA);
  assert.equal(res.body.guilds.length, 1);
  assert.equal(res.body.guilds[0].id, guildA);
});
