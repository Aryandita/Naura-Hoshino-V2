"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { authorizeSoundboard } = require("./music");

test("soundboard requires fresh membership and the correct voice channel", async () => {
  let member = {
    voice: { channelId: "voice-a" },
    permissions: { has: () => false },
  };
  const guild = {
    members: {
      fetch: async (options) => {
        assert.deepEqual(options, { user: "user", force: true });
        return member;
      },
    },
  };
  assert.equal(await authorizeSoundboard(guild, "user", null, "voice-a"), true);
  assert.equal(
    await authorizeSoundboard(guild, "user", null, "voice-b"),
    false,
  );
  assert.equal(
    await authorizeSoundboard(
      guild,
      "user",
      { voiceChannel: "voice-b" },
      "voice-a",
    ),
    false,
  );
  assert.equal(
    await authorizeSoundboard(
      guild,
      "user",
      { voiceChannel: "voice-a" },
      "voice-b",
    ),
    true,
  );
  member = {
    voice: { channelId: null },
    permissions: { has: (permission) => permission === 32n },
  };
  assert.equal(
    await authorizeSoundboard(guild, "user", { voiceChannel: "voice-b" }),
    true,
  );
  assert.equal(
    await authorizeSoundboard(guild, "user", null, "voice-b"),
    false,
  );
  guild.members.fetch = async () => {
    throw new Error("missing member");
  };
  assert.equal(
    await authorizeSoundboard(guild, "user", { voiceChannel: "voice-a" }),
    false,
  );
});
