"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { canControlGuild, broadcastAuthorizedMusicState } = require("./index");

test("kontrol musik socket memeriksa sesi, keanggotaan dan voice channel terkini", async () => {
  const guildId = "123456789012345678";
  const userId = "111111111111111111";
  const member = {
    permissions: { has: () => false },
    voice: { channelId: "vc-1" },
  };
  const calls = [];
  const guild = {
    members: {
      fetch: async (options) => {
        calls.push(options);
        return member;
      },
    },
  };
  const client = {
    guilds: { cache: new Map([[guildId, guild]]) },
    musicManager: {
      poru: { players: new Map([[guildId, { voiceChannel: "vc-1" }]]) },
    },
  };
  const session = {
    passport: { user: { id: userId } },
    reload: (callback) => callback(null),
  };
  const socket = { request: { session } };
  assert.equal(
    await canControlGuild(client, socket, guildId, { requireControl: true }),
    true,
  );
  assert.deepEqual(calls[0], { user: userId, force: true });
  member.voice.channelId = "vc-2";
  assert.equal(
    await canControlGuild(client, socket, guildId, { requireControl: true }),
    false,
  );
  assert.equal(await canControlGuild(client, socket, guildId), true);
  member.permissions.has = (permission) => permission === 32n;
  assert.equal(
    await canControlGuild(client, socket, guildId, { requireControl: true }),
    true,
  );
  session.reload = (callback) => callback(new Error("session expired"));
  assert.equal(await canControlGuild(client, socket, guildId), false);
});

test("siaran music_state mencabut socket dari room bila sesi kedaluwarsa atau keluar dari guild", async () => {
  const guildId = "123456789012345678";
  const activeUserId = "111111111111111111";
  const expiredUserId = "222222222222222222";
  const kickedUserId = "333333333333333333";

  const guild = {
    members: {
      fetch: async ({ user }) => {
        if (user === activeUserId) {
          return {
            permissions: { has: () => false },
            voice: { channelId: "vc-1" },
          };
        }
        return null;
      },
    },
  };
  const player = {
    guildId,
    voiceChannel: "vc-1",
    queue: [],
    currentTrack: null,
    isPlaying: true,
    isPaused: false,
    position: 0,
    volume: 80,
  };
  const client = {
    channels: { cache: new Map() },
    guilds: { cache: new Map([[guildId, guild]]) },
    musicManager: { poru: { players: new Map([[guildId, player]]) } },
  };

  const emitted = [];
  const left = [];
  const makeSocket = (id, userId, validSession) => ({
    id,
    request: {
      session: {
        passport: { user: { id: userId } },
        reload: (cb) => cb(validSession ? null : new Error("expired")),
      },
    },
    emit: (event, payload) => emitted.push({ id, event, payload }),
    leave: (room) => left.push({ id, room }),
  });

  const sActive = makeSocket("s-active", activeUserId, true);
  const sExpired = makeSocket("s-expired", expiredUserId, false);
  const sKicked = makeSocket("s-kicked", kickedUserId, true);

  const io = {
    in: () => ({
      fetchSockets: async () => [sActive, sExpired, sKicked],
    }),
  };

  await broadcastAuthorizedMusicState(client, io, player);

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].id, "s-active");
  assert.equal(emitted[0].event, "music_state");
  assert.deepEqual(left, [
    { id: "s-expired", room: guildId },
    { id: "s-kicked", room: guildId },
  ]);
});
