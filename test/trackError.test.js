"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { selectMatchingTrack } = require("../src/music/poru_events/trackError");
test("fallback memilih kandidat yang cocok dengan judul, artis, dan durasi", () => {
  const original = { info: { title: "Diri", author: "Tulus", length: 180000 } };
  const wrongArtist = {
    info: { title: "Diri", author: "Artis Lain", length: 180000 },
  };
  const wrongDuration = {
    info: { title: "Diri", author: "Tulus", length: 420000 },
  };
  const correct = { info: { title: "Diri", author: "Tulus", length: 181000 } };
  assert.equal(
    selectMatchingTrack(original, [wrongArtist, wrongDuration, correct]),
    correct,
  );
  assert.equal(
    selectMatchingTrack(original, [wrongArtist, wrongDuration]),
    null,
  );
});

test("fallback mencoba judul asli ketika hasil pertama tidak cocok", async () => {
  const handler = require("../src/music/poru_events/trackError");
  const calls = [];
  const queued = [];
  const track = { info: { title: "Diri", author: "Tulus", length: 180000 } };
  const manager = {
    client: { user: {}, channels: { cache: new Map() } },
    poru: {
      resolve: async ({ query }) => {
        calls.push(query);
        return {
          tracks: [
            {
              info: {
                title: "Diri",
                author: calls.length === 1 ? "Artis Lain" : "Tulus",
                length: 180000,
              },
            },
          ],
        };
      },
    },
  };
  const player = {
    textChannel: "test",
    queue: { unshift: (item) => queued.push(item) },
    isPlaying: false,
    play: async () => {},
  };
  await handler.execute(
    manager,
    player,
    track,
    new Error("All clients failed to load the item"),
  );
  assert.deepEqual(calls, ["scsearch:Tulus Diri", "scsearch:Diri"]);
  assert.equal(queued.length, 1);
  assert.equal(queued[0].info.author, "Tulus");
});

test("cocokkan judul video TULUS dengan track SoundCloud", () => {
  const original = {
    info: {
      title: "TULUS - Diri (Official Lyric Video)",
      author: "TULUS",
      length: 210000,
    },
  };
  const candidate = {
    info: { title: "Diri", author: "Tulus", length: 210000 },
  };
  assert.equal(selectMatchingTrack(original, [candidate]), candidate);
});
