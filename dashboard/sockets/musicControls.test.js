"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { applyMusicHubAction } = require("./musicControls");

test("Music Hub menjalankan tombol sesuai keadaan player", async () => {
  const calls = [];
  const player = {
    isPaused: false,
    loop: "none",
    pause: (value) => calls.push(["pause", value]),
    previousTrack: () => calls.push(["previous"]),
    queue: {
      shuffle: () => calls.push(["shuffle"]),
      clear: () => calls.push(["clear"]),
    },
    setLoop: (value) => calls.push(["loop", value]),
  };
  for (const action of ["playpause", "previous", "shuffle", "clear", "loop"]) {
    assert.equal(await applyMusicHubAction(player, action), true);
  }
  assert.deepEqual(calls, [
    ["pause", true],
    ["previous"],
    ["shuffle"],
    ["clear"],
    ["loop", "track"],
  ]);
  player.isPaused = true;
  player.loop = "track";
  await applyMusicHubAction(player, "playpause");
  await applyMusicHubAction(player, "loop");
  assert.deepEqual(calls.slice(-2), [
    ["pause", false],
    ["loop", "none"],
  ]);
  assert.equal(await applyMusicHubAction(player, "skip"), false);
});

test("tombol tanpa kemampuan player melaporkan error", async () => {
  await assert.rejects(
    applyMusicHubAction({ queue: [] }, "clear"),
    /tidak tersedia/,
  );
});
