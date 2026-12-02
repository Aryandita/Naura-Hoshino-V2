"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { dispatchFunction } = require("./functionDispatcher");

test("kontrol musik memakai instance client dan mewajibkan voice channel yang sama", async () => {
  const calls = [];
  const player = {
    voiceChannel: "vc-1",
    isPlaying: true,
    pause: (value) => calls.push(value),
  };
  const member = { voice: { channelId: "vc-1" } };
  const guild = {
    id: "guild",
    members: { cache: new Map([["user", member]]) },
  };
  const client = {
    musicManager: { poru: { players: new Map([["guild", player]]) } },
    guilds: { cache: new Map([["guild", guild]]) },
  };
  const message = { author: { id: "user" }, guild, client };
  assert.equal(
    (await dispatchFunction("play_music", { action: "pause" }, message)).status,
    "success",
  );
  assert.deepEqual(calls, [true]);
  member.voice.channelId = "vc-2";
  assert.match(
    (await dispatchFunction("play_music", { action: "pause" }, message)).error,
    /sama/,
  );
  assert.deepEqual(calls, [true]);
  assert.match(
    (
      await dispatchFunction(
        "play_music",
        { action: "pause" },
        { author: { id: "user" }, guild },
      )
    ).error,
    /tidak aktif/,
  );
});
