"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { emitGuildEvent } = require("./guildEvents");

test("event guild tanpa tujuan valid tidak disiarkan secara global", () => {
  const sent = [];
  const io = {
    to: (room) => ({ emit: (event, data) => sent.push({ room, event, data }) }),
    emit: () => {
      throw new Error("global broadcast forbidden");
    },
  };
  assert.equal(emitGuildEvent(io, "music_state", {}), false);
  assert.equal(
    emitGuildEvent(io, "soundboard_played", { guildId: "not-a-guild" }),
    false,
  );
  assert.equal(
    emitGuildEvent(io, "music_state", { guildId: "123456789012345678" }),
    true,
  );
  assert.equal(sent.length, 1);
  assert.equal(sent[0].room, "123456789012345678");
});
