"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

test("kontrol Music Hub melewati otorisasi socket sebelum mengubah player", async () => {
  const original = Module._load;
  const logger = { info() {}, warn() {}, error() {} };
  const stubs = {
    "../../src/managers/logger": { logger },
    "../../src/managers/dbManager": { getDbStatus() {} },
    "../../src/utils/rateLimiter": { isRateLimited: async () => false },
    "../../src/managers/redisManager": {},
    "../../src/managers/mongoManager": {},
    "../../src/config/env": {},
    "../utils/systemMetrics": { getSystemMetrics() {} },
  };
  let register;
  try {
    Module._load = function (request, parent, isMain) {
      return Object.hasOwn(stubs, request)
        ? stubs[request]
        : original.call(this, request, parent, isMain);
    };
    register = require("./index");
  } finally {
    Module._load = original;
  }
  const guildId = "123456789012345678",
    userId = "111111111111111111";
  const calls = [],
    handlers = {},
    events = [];
  const player = {
    guildId,
    voiceChannel: "vc",
    queue: [],
    currentTrack: null,
    isPaused: false,
    pause: (v) => calls.push(v),
  };
  const client = {
    isReady: () => false,
    channels: { cache: new Map() },
    guilds: {
      cache: new Map([
        [
          guildId,
          {
            members: {
              fetch: async () => ({
                voice: { channelId: "vc" },
                permissions: { has: () => false },
              }),
            },
          },
        ],
      ]),
    },
    musicManager: { poru: { players: new Map([[guildId, player]]) } },
  };
  let connect;
  const io = {
    on: (event, cb) => {
      if (event === "connection") connect = cb;
    },
    in: () => ({ fetchSockets: async () => [] }),
  };
  const session = {
    passport: { user: { id: userId } },
    reload: (cb) => cb(null),
  };
  const socket = {
    id: "test",
    request: { session },
    on: (name, cb) => {
      handlers[name] = cb;
    },
    emit: (name, value) => events.push([name, value]),
  };
  register(client, io);
  connect(socket);
  await handlers.music_control({ guildId, action: "playpause" });
  assert.deepEqual(calls, [true]);
  session.reload = (cb) => cb(new Error("expired"));
  await handlers.music_control({ guildId, action: "playpause" });
  assert.deepEqual(calls, [true]);
  assert.equal(events.at(-1)[0], "music_error");
});
